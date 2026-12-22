import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCurrentUserUid } from "../web-api";
import { watchWebSession } from "../web-auth";
import {
	fetchPublicChatRoomMessages,
	issueChatWsTicket,
	recallPublicChatRoomMessage,
	resolveChatWsUrl,
	sendPublicChatRoomMessage,
} from "./api";
import {
	compareNumericId,
	isServerMessageId,
	normalizeMessageId,
	readStoredChatRoomPreview,
	writeLastSeenMessageId,
	writeStoredChatRoomPreview,
} from "./storage";
import type {
	ChatRoomMessageType,
	ConnectionState,
	PublicChatRoomMessage,
} from "./types";

const MAX_MEMORY_MESSAGES = 200;
const HEARTBEAT_INTERVAL_MS = 25_000;
const BACKGROUND_DISCONNECT_DELAY_MS = 30_000;
const PREVIEW_SAVE_DEBOUNCE_MS = 1800;

function normalizeServerMessage(
	msg: PublicChatRoomMessage,
): PublicChatRoomMessage {
	return {
		...msg,
		messageId: normalizeMessageId(msg.messageId),
	};
}

function mergeMessagesAscending(
	existing: PublicChatRoomMessage[],
	incoming: PublicChatRoomMessage[],
): PublicChatRoomMessage[] {
	if (!incoming.length) return existing;
	const next = existing.slice();
	const byId = new Map<string, number>();
	const byClientId = new Map<string, number>();

	for (let i = 0; i < next.length; i++) {
		const item = next[i];
		if (isServerMessageId(item.messageId)) byId.set(item.messageId, i);
		if (item.clientMsgId) byClientId.set(item.clientMsgId, i);
	}

	let dropped: Set<number> | null = null;
	for (const rawMsg of incoming) {
		const msg = rawMsg.localState ? rawMsg : normalizeServerMessage(rawMsg);
		const hasServerId = isServerMessageId(msg.messageId);
		const idIdx = hasServerId ? byId.get(msg.messageId) : undefined;
		const clientIdx = msg.clientMsgId ? byClientId.get(msg.clientMsgId) : undefined;
		const targetIdx = idIdx ?? clientIdx;
		if (targetIdx === undefined) {
			const idx = next.length;
			next.push(msg);
			if (hasServerId) byId.set(msg.messageId, idx);
			if (msg.clientMsgId) byClientId.set(msg.clientMsgId, idx);
		} else {
			next[targetIdx] = msg;
			if (idIdx !== undefined && clientIdx !== undefined && idIdx !== clientIdx) {
				dropped ??= new Set<number>();
				dropped.add(clientIdx);
			}
			if (hasServerId) byId.set(msg.messageId, targetIdx);
			if (msg.clientMsgId) byClientId.set(msg.clientMsgId, targetIdx);
		}
	}

	const result = dropped
		? next.filter((_, index) => !dropped!.has(index))
		: next;

	result.sort((a, b) => {
		const aServer = isServerMessageId(a.messageId);
		const bServer = isServerMessageId(b.messageId);
		if (aServer && bServer && a.messageId !== b.messageId) {
			return compareNumericId(a.messageId, b.messageId);
		}
		return a.createTime.localeCompare(b.createTime);
	});
	return result;
}

function makeClientMsgId(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	return `room-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface UsePublicChatRoomResult {
	conversationId: number | null;
	currentUid: number | null;
	messages: PublicChatRoomMessage[];
	onlineCount: number;
	muted: boolean;
	connectionState: ConnectionState;
	loadingInitial: boolean;
	loadingMore: boolean;
	hasMore: boolean;
	resetNotice: boolean;
	error: string | null;
	unreadBelowCount: number;
	setPinnedToBottom: (pinned: boolean) => void;
	clearUnreadBelow: () => void;
	dismissResetNotice: () => void;
	loadOlderMessages: () => Promise<void>;
	sendMessage: (
		type: ChatRoomMessageType,
		content: string,
		previewContent?: string,
	) => Promise<void>;
	retryMessage: (failed: PublicChatRoomMessage) => Promise<void>;
	recallMessage: (messageId: string) => Promise<void>;
	reload: () => Promise<void>;
}

export function usePublicChatRoom(): UsePublicChatRoomResult {
	const initialStored = useRef(readStoredChatRoomPreview());
	const [conversationId, setConversationId] = useState<number | null>(
		initialStored.current?.conversationId ?? null,
	);
	const [currentUid, setCurrentUid] = useState<number | null>(null);
	const [messages, setMessages] = useState<PublicChatRoomMessage[]>(
		() => initialStored.current?.messages ?? [],
	);
	const [onlineCount, setOnlineCount] = useState<number>(0);
	const [muted, setMuted] = useState<boolean>(
		initialStored.current?.muted ?? false,
	);
	const [connectionState, setConnectionState] =
		useState<ConnectionState>("idle");
	const [loadingInitial, setLoadingInitial] = useState<boolean>(
		!(initialStored.current?.messages.length),
	);
	const [loadingMore, setLoadingMore] = useState<boolean>(false);
	const [hasMore, setHasMore] = useState<boolean>(true);
	const [resetNotice, setResetNotice] = useState<boolean>(false);
	const [error, setError] = useState<string | null>(null);
	const [unreadBelowCount, setUnreadBelowCount] = useState<number>(0);

	const pinnedRef = useRef<boolean>(true);
	const currentUidRef = useRef<number | null>(null);
	const conversationIdRef = useRef<number | null>(conversationId);
	const messagesRef = useRef<PublicChatRoomMessage[]>(messages);
	const mutedRef = useRef<boolean>(muted);
	const mountedRef = useRef<boolean>(true);

	// rAF 批处理队列：高频刷屏时每帧只合并触发一次 React 渲染
	const incomingQueueRef = useRef<PublicChatRoomMessage[]>([]);
	const rafIdRef = useRef<number | null>(null);

	// WS 生命周期句柄
	const wsRef = useRef<WebSocket | null>(null);
	const heartbeatRef = useRef<number | null>(null);
	const reconnectTimerRef = useRef<number | null>(null);
	const backgroundDisconnectTimerRef = useRef<number | null>(null);
	const reconnectAttemptRef = useRef<number>(0);
	const manualClosedRef = useRef<boolean>(false);
	const connectingRef = useRef<boolean>(false);
	const previewSaveTimerRef = useRef<number | null>(null);

	conversationIdRef.current = conversationId;
	messagesRef.current = messages;
	mutedRef.current = muted;
	currentUidRef.current = currentUid;

	const schedulePreviewSave = useCallback(() => {
		if (previewSaveTimerRef.current !== null) return;
		previewSaveTimerRef.current = window.setTimeout(() => {
			previewSaveTimerRef.current = null;
			const id = conversationIdRef.current;
			if (id) {
				writeStoredChatRoomPreview(id, mutedRef.current, messagesRef.current);
			}
		}, PREVIEW_SAVE_DEBOUNCE_MS);
	}, []);

	const flushPreviewSaveNow = useCallback(() => {
		if (previewSaveTimerRef.current !== null) {
			window.clearTimeout(previewSaveTimerRef.current);
			previewSaveTimerRef.current = null;
		}
		const id = conversationIdRef.current;
		if (id) {
			writeStoredChatRoomPreview(id, mutedRef.current, messagesRef.current);
		}
	}, []);

	const applyIncomingBatch = useCallback(() => {
		rafIdRef.current = null;
		const batch = incomingQueueRef.current;
		if (!batch.length || !mountedRef.current) return;
		incomingQueueRef.current = [];

		const myUid = currentUidRef.current;
		const existingMineIds = new Set<string>();
		const existingMineClientIds = new Set<string>();
		for (const existing of messagesRef.current) {
			if (!existing.mine) continue;
			if (isServerMessageId(existing.messageId)) existingMineIds.add(existing.messageId);
			if (existing.clientMsgId) existingMineClientIds.add(existing.clientMsgId);
		}
		const normalized = batch.map((raw) => {
			const msg = normalizeServerMessage(raw);
			return {
				...msg,
				mine:
					(myUid !== null && msg.senderId === myUid) ||
					(isServerMessageId(msg.messageId) && existingMineIds.has(msg.messageId)) ||
					Boolean(msg.clientMsgId && existingMineClientIds.has(msg.clientMsgId)),
				localState: undefined,
				retryContent: undefined,
			};
		});

		let addedOtherCount = 0;
		const existingIds = new Set(
			messagesRef.current
				.map((m) => m.messageId)
				.filter((id) => isServerMessageId(id)),
		);
		for (const m of normalized) {
			if (!existingIds.has(m.messageId) && !m.mine) {
				addedOtherCount++;
			}
		}

		setMessages((prev) => {
			let merged = mergeMessagesAscending(prev, normalized);
			if (pinnedRef.current && merged.length > MAX_MEMORY_MESSAGES) {
				merged = merged.slice(merged.length - MAX_MEMORY_MESSAGES);
			}
			messagesRef.current = merged;
			return merged;
		});

		const newest = normalized[normalized.length - 1];
		if (newest && isServerMessageId(newest.messageId)) {
			writeLastSeenMessageId(newest.messageId);
		}
		if (!pinnedRef.current && addedOtherCount > 0) {
			setUnreadBelowCount((c) => c + addedOtherCount);
		}
		schedulePreviewSave();
	}, [schedulePreviewSave]);

	const enqueueIncoming = useCallback(
		(msg: PublicChatRoomMessage) => {
			incomingQueueRef.current.push(msg);
			if (rafIdRef.current === null) {
				rafIdRef.current = window.requestAnimationFrame(applyIncomingBatch);
			}
		},
		[applyIncomingBatch],
	);

	const stopWsTimers = useCallback(() => {
		if (heartbeatRef.current !== null) {
			window.clearInterval(heartbeatRef.current);
			heartbeatRef.current = null;
		}
		if (reconnectTimerRef.current !== null) {
			window.clearTimeout(reconnectTimerRef.current);
			reconnectTimerRef.current = null;
		}
	}, []);

	const disconnectWs = useCallback(
		(manual = true) => {
			manualClosedRef.current = manual;
			stopWsTimers();
			connectingRef.current = false;
			const ws = wsRef.current;
			wsRef.current = null;
			if (ws) {
				try {
					if (
						ws.readyState === WebSocket.OPEN &&
						conversationIdRef.current
					) {
						ws.send(
							JSON.stringify({
								type: "unsubscribe",
								conversationId: conversationIdRef.current,
							}),
						);
					}
					ws.onopen = null;
					ws.onmessage = null;
					ws.onerror = null;
					ws.onclose = null;
					ws.close(1000, "client_leave");
				} catch {
					// ignore
				}
			}
			if (mountedRef.current && manual) {
				setConnectionState("idle");
			}
		},
		[stopWsTimers],
	);

	const getLatestServerMessageId = useCallback((): string | undefined => {
		const list = messagesRef.current;
		for (let i = list.length - 1; i >= 0; i--) {
			if (isServerMessageId(list[i].messageId) && !list[i].localState) {
				return list[i].messageId;
			}
		}
		return undefined;
	}, []);

	const syncLatestOrIncremental = useCallback(
		async (forceFull = false): Promise<number | null> => {
			const afterId = forceFull ? undefined : getLatestServerMessageId();
			const resp = await fetchPublicChatRoomMessages({
				afterId,
				limit: afterId ? 50 : 30,
			});
			if (!mountedRef.current) return null;

			const records = resp.records.map(normalizeServerMessage);
			setConversationId(resp.conversationId);
			conversationIdRef.current = resp.conversationId;
			setMuted(resp.muted);
			mutedRef.current = resp.muted;
			setOnlineCount(resp.onlineCount);
			setError(null);

			if (resp.reset || !afterId) {
				setMessages(records);
				messagesRef.current = records;
				setHasMore(resp.hasMore);
				if (resp.reset) {
					setResetNotice(true);
				}
			} else if (records.length > 0) {
				setMessages((prev) => {
					let merged = mergeMessagesAscending(prev, records);
					if (pinnedRef.current && merged.length > MAX_MEMORY_MESSAGES) {
						merged = merged.slice(merged.length - MAX_MEMORY_MESSAGES);
					}
					messagesRef.current = merged;
					return merged;
				});
			}

			const latest = records[records.length - 1];
			if (latest && isServerMessageId(latest.messageId)) {
				writeLastSeenMessageId(latest.messageId);
			}
			schedulePreviewSave();
			return resp.conversationId;
		},
		[getLatestServerMessageId, schedulePreviewSave],
	);

	const connectWs = useCallback(async () => {
		if (!mountedRef.current || connectingRef.current) return;
		if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
		if (typeof document !== "undefined" && document.hidden) return;

		manualClosedRef.current = false;
		connectingRef.current = true;
		setConnectionState(
			reconnectAttemptRef.current > 0 ? "reconnecting" : "connecting",
		);

		try {
			const ticketResp = await issueChatWsTicket();
			if (!mountedRef.current || manualClosedRef.current) {
				connectingRef.current = false;
				return;
			}
			const wsUrl = resolveChatWsUrl(ticketResp.ticket);
			const ws = new WebSocket(wsUrl);
			wsRef.current = ws;

			ws.onopen = () => {
				connectingRef.current = false;
				if (!mountedRef.current || wsRef.current !== ws) {
					ws.close(1000);
					return;
				}
				const wasReconnect = reconnectAttemptRef.current > 0;
				reconnectAttemptRef.current = 0;
				setConnectionState("connected");

				if (conversationIdRef.current) {
					ws.send(
						JSON.stringify({
							type: "subscribe",
							conversationId: conversationIdRef.current,
						}),
					);
				}

				if (heartbeatRef.current !== null) {
					window.clearInterval(heartbeatRef.current);
				}
				heartbeatRef.current = window.setInterval(() => {
					if (ws.readyState === WebSocket.OPEN) {
						ws.send("ping");
					}
				}, HEARTBEAT_INTERVAL_MS);

				if (wasReconnect) {
					void syncLatestOrIncremental(false).catch(() => {});
				}
			};

			ws.onmessage = (event) => {
				if (!mountedRef.current || typeof event.data !== "string") return;
				try {
					const envelope = JSON.parse(event.data) as {
						event?: string;
						data?: unknown;
					};
					if (!envelope || !envelope.event) return;
					if (envelope.event === "pong") return;

					if (envelope.event === "room_message") {
						const msg = envelope.data as PublicChatRoomMessage;
						if (
							msg &&
							(!conversationIdRef.current ||
								msg.conversationId === conversationIdRef.current)
						) {
							enqueueIncoming(msg);
						}
						return;
					}

					if (envelope.event === "room_message_recalled") {
						const data = envelope.data as {
							conversationId?: number;
							messageId?: string | number;
						};
						const recalledId = normalizeMessageId(data?.messageId);
						if (
							recalledId &&
							(!conversationIdRef.current ||
								data.conversationId === conversationIdRef.current)
						) {
							setMessages((prev) => {
								const next = prev.map((m) =>
									m.messageId === recalledId
										? { ...m, status: 2, recalled: true, content: "" }
										: m,
								);
								messagesRef.current = next;
								return next;
							});
							schedulePreviewSave();
						}
						return;
					}

					if (envelope.event === "room_state_changed") {
						const data = envelope.data as {
							conversationId?: number;
							muted?: boolean;
						};
						if (
							typeof data?.muted === "boolean" &&
							(!conversationIdRef.current ||
								data.conversationId === conversationIdRef.current)
						) {
							setMuted(data.muted);
							mutedRef.current = data.muted;
							schedulePreviewSave();
						}
						return;
					}

					if (envelope.event === "room_online_count") {
						const data = envelope.data as {
							conversationId?: number;
							onlineCount?: number;
						};
						if (
							typeof data?.onlineCount === "number" &&
							(!conversationIdRef.current ||
								data.conversationId === conversationIdRef.current)
						) {
							setOnlineCount(data.onlineCount);
						}
					}
				} catch {
					// ignore malformed frame
				}
			};

			ws.onerror = () => {
				// 交由 onclose 统一触发退避重连
			};

			ws.onclose = () => {
				connectingRef.current = false;
				if (wsRef.current === ws) {
					wsRef.current = null;
				}
				stopWsTimers();
				if (!mountedRef.current || manualClosedRef.current) return;
				if (typeof document !== "undefined" && document.hidden) return;

				reconnectAttemptRef.current += 1;
				const delay = Math.min(
					15_000,
					1000 * Math.pow(2, Math.min(reconnectAttemptRef.current - 1, 4)),
				);
				setConnectionState("reconnecting");
				reconnectTimerRef.current = window.setTimeout(() => {
					reconnectTimerRef.current = null;
					void connectWs();
				}, delay);
			};
		} catch {
			connectingRef.current = false;
			if (!mountedRef.current || manualClosedRef.current) return;
			reconnectAttemptRef.current += 1;
			const delay = Math.min(
				15_000,
				1500 * Math.pow(2, Math.min(reconnectAttemptRef.current - 1, 4)),
			);
			setConnectionState("offline");
			reconnectTimerRef.current = window.setTimeout(() => {
				reconnectTimerRef.current = null;
				void connectWs();
			}, delay);
		}
	}, [
		enqueueIncoming,
		schedulePreviewSave,
		stopWsTimers,
		syncLatestOrIncremental,
	]);

	const bootstrap = useCallback(
		async (forceFull = false) => {
			setError(null);
			if (forceFull || !messagesRef.current.length) {
				setLoadingInitial(true);
			}
			try {
				const [uid, roomId] = await Promise.all([
					fetchCurrentUserUid().catch(() => null),
					syncLatestOrIncremental(forceFull),
				]);
				if (!mountedRef.current) return;
				if (uid) {
					setCurrentUid(uid);
					currentUidRef.current = uid;
				}
				if (roomId) {
					if (
						wsRef.current &&
						wsRef.current.readyState === WebSocket.OPEN
					) {
						wsRef.current.send(
							JSON.stringify({ type: "subscribe", conversationId: roomId }),
						);
					} else {
						void connectWs();
					}
				}
			} catch (err) {
				if (!mountedRef.current) return;
				setError(
					err instanceof Error ? err.message : "加载聊天室失败，请稍后重试",
				);
			} finally {
				if (mountedRef.current) {
					setLoadingInitial(false);
				}
			}
		},
		[connectWs, syncLatestOrIncremental],
	);

	useEffect(() => {
		mountedRef.current = true;
		// 首屏先用 localStorage 0ms 渲染预览，再并发拉取最新 30 条权威数据，
		// 避免用户离开期间被撤回的消息残留在本地预览中。
		void bootstrap(true);

		const stopAuthWatch = watchWebSession(() => {
			disconnectWs(true);
			void bootstrap(true);
		});

		const onVisibilityChange = () => {
			if (document.hidden) {
				flushPreviewSaveNow();
				if (backgroundDisconnectTimerRef.current === null) {
					backgroundDisconnectTimerRef.current = window.setTimeout(() => {
						backgroundDisconnectTimerRef.current = null;
						if (document.hidden) {
							disconnectWs(true);
						}
					}, BACKGROUND_DISCONNECT_DELAY_MS);
				}
			} else {
				if (backgroundDisconnectTimerRef.current !== null) {
					window.clearTimeout(backgroundDisconnectTimerRef.current);
					backgroundDisconnectTimerRef.current = null;
				}
				if (
					!wsRef.current ||
					wsRef.current.readyState !== WebSocket.OPEN
				) {
					void syncLatestOrIncremental(false)
						.then(() => connectWs())
						.catch(() => connectWs());
				}
			}
		};

		const onOnline = () => {
			if (!document.hidden) {
				reconnectAttemptRef.current = 0;
				void syncLatestOrIncremental(false)
					.then(() => connectWs())
					.catch(() => connectWs());
			}
		};

		const onPageHide = () => {
			flushPreviewSaveNow();
			disconnectWs(true);
		};

		document.addEventListener("visibilitychange", onVisibilityChange);
		window.addEventListener("online", onOnline);
		window.addEventListener("pagehide", onPageHide);

		return () => {
			mountedRef.current = false;
			stopAuthWatch();
			document.removeEventListener("visibilitychange", onVisibilityChange);
			window.removeEventListener("online", onOnline);
			window.removeEventListener("pagehide", onPageHide);
			if (backgroundDisconnectTimerRef.current !== null) {
				window.clearTimeout(backgroundDisconnectTimerRef.current);
				backgroundDisconnectTimerRef.current = null;
			}
			if (rafIdRef.current !== null) {
				window.cancelAnimationFrame(rafIdRef.current);
				rafIdRef.current = null;
			}
			flushPreviewSaveNow();
			disconnectWs(true);
		};
	}, [
		bootstrap,
		connectWs,
		disconnectWs,
		flushPreviewSaveNow,
		syncLatestOrIncremental,
	]);

	const loadOlderMessages = useCallback(async () => {
		if (loadingMore || !hasMore) return;
		const oldest = messagesRef.current.find((m) => isServerMessageId(m.messageId));
		if (!oldest) return;
		setLoadingMore(true);
		try {
			const resp = await fetchPublicChatRoomMessages({
				beforeId: oldest.messageId,
				limit: 30,
			});
			if (!mountedRef.current) return;
			setHasMore(resp.hasMore);
			if (resp.records.length > 0) {
				const records = resp.records.map(normalizeServerMessage);
				setMessages((prev) => {
					const merged = mergeMessagesAscending(prev, records);
					messagesRef.current = merged;
					return merged;
				});
			}
		} catch (err) {
			if (mountedRef.current) {
				setError(
					err instanceof Error ? err.message : "加载更早消息失败，请稍后重试",
				);
			}
		} finally {
			if (mountedRef.current) {
				setLoadingMore(false);
			}
		}
	}, [hasMore, loadingMore]);

	const sendMessage = useCallback(
		async (
			type: ChatRoomMessageType,
			content: string,
			previewContent?: string,
		) => {
			const trimmed = content.trim();
			if (!trimmed) return;
			const clientMsgId = makeClientMsgId();
			const optimistic: PublicChatRoomMessage = {
				messageId: `local-${clientMsgId}`,
				conversationId: conversationIdRef.current ?? 0,
				senderId: currentUidRef.current ?? 0,
				senderNickname: "我",
				senderAvatar: null,
				type,
				content: previewContent || trimmed,
				clientMsgId,
				status: 1,
				recalled: false,
				createTime: new Date().toISOString(),
				mine: true,
				localState: "sending",
				retryContent: trimmed,
			};

			setMessages((prev) => {
				const next = mergeMessagesAscending(prev, [optimistic]);
				messagesRef.current = next;
				return next;
			});

			try {
				const saved = normalizeServerMessage(
					await sendPublicChatRoomMessage({
						type,
						content: trimmed,
						clientMsgId,
					}),
				);
				if (!mountedRef.current) return;
				if (!currentUidRef.current && saved.senderId > 0) {
					currentUidRef.current = saved.senderId;
					setCurrentUid(saved.senderId);
				}
				setMessages((prev) => {
					let next = mergeMessagesAscending(prev, [
						{ ...saved, mine: true, localState: undefined, retryContent: undefined },
					]);
					if (pinnedRef.current && next.length > MAX_MEMORY_MESSAGES) {
						next = next.slice(next.length - MAX_MEMORY_MESSAGES);
					}
					messagesRef.current = next;
					return next;
				});
				if (isServerMessageId(saved.messageId)) {
					writeLastSeenMessageId(saved.messageId);
				}
				schedulePreviewSave();
			} catch (err) {
				if (!mountedRef.current) return;
				setMessages((prev) => {
					const next = prev.map((m) =>
						m.clientMsgId === clientMsgId
							? { ...m, localState: "failed" as const }
							: m,
					);
					messagesRef.current = next;
					return next;
				});
				throw err;
			}
		},
		[schedulePreviewSave],
	);

	const retryMessage = useCallback(
		async (failed: PublicChatRoomMessage) => {
			if (failed.localState !== "failed") return;
			setMessages((prev) => {
				const next = prev.filter((m) => m.clientMsgId !== failed.clientMsgId);
				messagesRef.current = next;
				return next;
			});
			await sendMessage(
				failed.type,
				failed.retryContent || failed.content,
				failed.content,
			);
		},
		[sendMessage],
	);

	const recallMessage = useCallback(
		async (messageId: string) => {
			await recallPublicChatRoomMessage(messageId);
			if (!mountedRef.current) return;
			setMessages((prev) => {
				const next = prev.map((m) =>
					m.messageId === messageId
						? { ...m, status: 2, recalled: true, content: "" }
						: m,
				);
				messagesRef.current = next;
				return next;
			});
			schedulePreviewSave();
		},
		[schedulePreviewSave],
	);

	const setPinnedToBottom = useCallback((pinned: boolean) => {
		pinnedRef.current = pinned;
		if (pinned) {
			setUnreadBelowCount(0);
			if (messagesRef.current.length > MAX_MEMORY_MESSAGES) {
				setMessages((prev) => {
					const trimmed = prev.slice(prev.length - MAX_MEMORY_MESSAGES);
					messagesRef.current = trimmed;
					return trimmed;
				});
			}
		}
	}, []);

	const clearUnreadBelow = useCallback(() => {
		setUnreadBelowCount(0);
	}, []);

	const dismissResetNotice = useCallback(() => {
		setResetNotice(false);
	}, []);

	const reload = useCallback(() => bootstrap(true), [bootstrap]);

	return {
		conversationId,
		currentUid,
		messages,
		onlineCount,
		muted,
		connectionState,
		loadingInitial,
		loadingMore,
		hasMore,
		resetNotice,
		error,
		unreadBelowCount,
		setPinnedToBottom,
		clearUnreadBelow,
		dismissResetNotice,
		loadOlderMessages,
		sendMessage,
		retryMessage,
		recallMessage,
		reload,
	};
}
