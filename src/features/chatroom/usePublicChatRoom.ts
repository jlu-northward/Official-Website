import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { fetchCurrentUserProfile } from "../web-api";
import { watchWebSession } from "../web-auth";
import {
	fetchPublicChatRoomMessages,
	issueChatWsTicket,
	recallPublicChatRoomMessage,
	resolveChatWsUrl,
	sendPublicChatRoomMessage,
	uploadChatRoomImage,
} from "./api";
import {
	formatLocalIsoDate,
	isServerMessageId,
	mergeMessagesAscending,
	normalizeMessageId,
	normalizeServerMessage,
	readStoredChatRoomPreview,
	writeLastSeenMessageId,
	writeStoredChatRoomPreview,
} from "./storage";
import type {
	ChatRoomMessageType,
	ConnectionState,
	PublicChatRoomMessage,
	PublicChatRoomQuotedMessage,
} from "./types";

const MAX_MEMORY_MESSAGES = 200;
const HEARTBEAT_INTERVAL_MS = 25_000;
const BACKGROUND_DISCONNECT_DELAY_MS = 30_000;
const PREVIEW_SAVE_DEBOUNCE_MS = 1800;

function isBusinessRejectError(message: string): boolean {
	return /429|频繁|禁言|不能超过|不能为空|不支持|无效|登录|封禁|权限/.test(
		message,
	);
}

function normalizeSendError(err: unknown): Error & { restoreDraft?: boolean } {
	const rawMessage =
		err instanceof Error && err.message ? err.message : "发送失败，请稍后重试";
	const rateLimited = /429|频繁/.test(rawMessage);
	const formatted = new Error(
		rateLimited ? "发言太快啦，稍微歇一下再发" : rawMessage,
	) as Error & { restoreDraft?: boolean };
	formatted.restoreDraft = isBusinessRejectError(rawMessage);
	return formatted;
}

function markRecalledInList(
	list: PublicChatRoomMessage[],
	recalledId: string,
): PublicChatRoomMessage[] {
	let touched = false;
	const next = list.map((m) => {
		const isSelf = m.messageId === recalledId;
		const quotesTarget =
			m.replyTo?.messageId === recalledId && !m.replyTo.recalled;
		if (!isSelf && !quotesTarget) return m;
		touched = true;
		return {
			...m,
			...(isSelf ? { status: 2, recalled: true, content: "" } : {}),
			...(quotesTarget && m.replyTo
				? { replyTo: { ...m.replyTo, recalled: true, content: "" } }
				: {}),
		};
	});
	return touched ? next : list;
}

function extractCachedSelfProfile(
	messages: PublicChatRoomMessage[] | undefined,
): {
	nickname: string;
	avatar: string | null;
} {
	if (messages?.length) {
		for (let i = messages.length - 1; i >= 0; i--) {
			const msg = messages[i];
			if (msg.mine && msg.senderNickname) {
				return {
					nickname: msg.senderNickname,
					avatar: msg.senderAvatar ?? null,
				};
			}
		}
	}
	return { nickname: "我", avatar: null };
}

function makeClientMsgId(): string {
	if (
		typeof crypto !== "undefined" &&
		typeof crypto.randomUUID === "function"
	) {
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
	loadUntilMessage: (
		targetId: string,
	) => Promise<"found" | "not_found" | "busy">;
	sendMessage: (
		type: ChatRoomMessageType,
		content: string,
		previewContent?: string,
		replyTo?: PublicChatRoomQuotedMessage | null,
	) => Promise<void>;
	sendImageMessage: (
		file: File,
		replyTo?: PublicChatRoomQuotedMessage | null,
	) => Promise<void>;
	retryMessage: (failed: PublicChatRoomMessage) => Promise<void>;
	recallMessage: (messageId: string) => Promise<void>;
	reload: () => Promise<void>;
}

const useIsomorphicLayoutEffect =
	typeof document !== "undefined" ? useLayoutEffect : useEffect;

export function usePublicChatRoom(): UsePublicChatRoomResult {
	const [conversationId, setConversationId] = useState<number | null>(null);
	const [currentUid, setCurrentUid] = useState<number | null>(null);
	const [messages, setMessages] = useState<PublicChatRoomMessage[]>([]);
	const [onlineCount, setOnlineCount] = useState<number>(0);
	const [muted, setMuted] = useState<boolean>(false);
	const [connectionState, setConnectionState] =
		useState<ConnectionState>("idle");
	const [loadingInitial, setLoadingInitial] = useState<boolean>(true);
	const [loadingMore, setLoadingMore] = useState<boolean>(false);
	const [hasMore, setHasMore] = useState<boolean>(true);
	const [resetNotice, setResetNotice] = useState<boolean>(false);
	const [error, setError] = useState<string | null>(null);
	const [unreadBelowCount, setUnreadBelowCount] = useState<number>(0);

	const pinnedRef = useRef<boolean>(true);
	const currentUidRef = useRef<number | null>(null);
	const currentUserProfileRef = useRef<{
		nickname: string;
		avatar: string | null;
	}>({ nickname: "我", avatar: null });
	const conversationIdRef = useRef<number | null>(conversationId);
	const messagesRef = useRef<PublicChatRoomMessage[]>(messages);
	const mutedRef = useRef<boolean>(muted);
	const mountedRef = useRef<boolean>(true);
	const loadingMoreRef = useRef<boolean>(false);

	// 水合完成后在首帧绘制前同步回填本地缓存消息，保证构建期静态骨架与水合 DOM 100% 一致
	useIsomorphicLayoutEffect(() => {
		const stored = readStoredChatRoomPreview();
		if (!stored) return;
		conversationIdRef.current = stored.conversationId;
		mutedRef.current = stored.muted;
		setConversationId(stored.conversationId);
		setMuted(stored.muted);
		if (stored.messages.length > 0) {
			messagesRef.current = stored.messages;
			currentUserProfileRef.current = extractCachedSelfProfile(stored.messages);
			setMessages(stored.messages);
			setLoadingInitial(false);
		}
	}, []);
	const hasMoreRef = useRef<boolean>(hasMore);
	hasMoreRef.current = hasMore;

	// 追踪本地图片预览 Blob URL，消息确认后延迟安全释放，彻底杜绝裂图与内存泄漏
	const blobUrlsRef = useRef<Set<string>>(new Set());
	const blobTimersRef = useRef<Set<number>>(new Set());

	// rAF 批处理队列：高频刷屏时每帧只合并触发一次 React 渲染
	const incomingQueueRef = useRef<PublicChatRoomMessage[]>([]);
	const rafIdRef = useRef<number | null>(null);

	// WS 生命周期句柄
	const wsRef = useRef<WebSocket | null>(null);
	const subscribedRoomIdRef = useRef<number | null>(null);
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

	const scheduleRevokeBlobUrl = useCallback((url: string, delayMs = 3000) => {
		if (!blobUrlsRef.current.has(url)) return;
		const timer = window.setTimeout(() => {
			blobTimersRef.current.delete(timer);
			if (blobUrlsRef.current.delete(url)) {
				URL.revokeObjectURL(url);
			}
		}, delayMs);
		blobTimersRef.current.add(timer);
	}, []);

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

	const ensureWsSubscribed = useCallback((roomId: number | null) => {
		if (!roomId || roomId <= 0) return;
		const ws = wsRef.current;
		if (!ws || ws.readyState !== WebSocket.OPEN) return;
		if (subscribedRoomIdRef.current === roomId) return;
		subscribedRoomIdRef.current = roomId;
		ws.send(JSON.stringify({ type: "subscribe", conversationId: roomId }));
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
			if (isServerMessageId(existing.messageId)) {
				existingMineIds.add(existing.messageId);
			}
			if (existing.clientMsgId) existingMineClientIds.add(existing.clientMsgId);
		}
		const normalized = batch.map((raw) => {
			const msg = normalizeServerMessage(raw);
			return {
				...msg,
				mine:
					(myUid !== null && msg.senderId === myUid) ||
					(isServerMessageId(msg.messageId) &&
						existingMineIds.has(msg.messageId)) ||
					Boolean(
						msg.clientMsgId && existingMineClientIds.has(msg.clientMsgId),
					),
				localState: undefined,
				retryContent: undefined,
				retryFile: undefined,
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

		let trimmedOldest = false;
		setMessages((prev) => {
			let merged = mergeMessagesAscending(prev, normalized);
			if (pinnedRef.current && merged.length > MAX_MEMORY_MESSAGES) {
				merged = merged.slice(merged.length - MAX_MEMORY_MESSAGES);
				trimmedOldest = true;
			}
			messagesRef.current = merged;
			return merged;
		});
		if (trimmedOldest) {
			setHasMore(true);
		}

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
			subscribedRoomIdRef.current = null;
			if (ws) {
				try {
					if (ws.readyState === WebSocket.OPEN && conversationIdRef.current) {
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
			for (let i = records.length - 1; i >= 0; i--) {
				if (records[i].mine && records[i].senderNickname) {
					currentUserProfileRef.current = {
						nickname: records[i].senderNickname,
						avatar:
							records[i].senderAvatar ?? currentUserProfileRef.current.avatar,
					};
					break;
				}
			}
			setConversationId(resp.conversationId);
			conversationIdRef.current = resp.conversationId;
			setMuted(resp.muted);
			mutedRef.current = resp.muted;
			setOnlineCount(resp.onlineCount);
			setError(null);

			// 若并发建连的 WebSocket 已经处于 OPEN 状态，拿到 roomId 瞬间即可订阅
			ensureWsSubscribed(resp.conversationId);

			if (resp.reset || !afterId) {
				setMessages((prev) => {
					const recordClientIds = new Set(
						records
							.map((r) => r.clientMsgId)
							.filter((id): id is string => Boolean(id)),
					);
					const pendingLocal = prev.filter(
						(m) =>
							(m.localState === "sending" || m.localState === "failed") &&
							!(m.clientMsgId && recordClientIds.has(m.clientMsgId)),
					);
					const next = pendingLocal.length
						? mergeMessagesAscending(records, pendingLocal)
						: records;
					messagesRef.current = next;
					return next;
				});
				setHasMore(resp.hasMore);
				if (resp.reset) {
					setResetNotice(true);
				}
			} else if (records.length > 0) {
				let trimmedOldest = false;
				setMessages((prev) => {
					let merged = mergeMessagesAscending(prev, records);
					if (pinnedRef.current && merged.length > MAX_MEMORY_MESSAGES) {
						merged = merged.slice(merged.length - MAX_MEMORY_MESSAGES);
						trimmedOldest = true;
					}
					messagesRef.current = merged;
					return merged;
				});
				if (trimmedOldest) {
					setHasMore(true);
				}
			}

			const latest = records[records.length - 1];
			if (latest && isServerMessageId(latest.messageId)) {
				writeLastSeenMessageId(latest.messageId);
			}
			schedulePreviewSave();
			return resp.conversationId;
		},
		[ensureWsSubscribed, getLatestServerMessageId, schedulePreviewSave],
	);

	const connectWs = useCallback(async () => {
		if (!mountedRef.current || connectingRef.current) return;
		if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
			ensureWsSubscribed(conversationIdRef.current);
			return;
		}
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
			subscribedRoomIdRef.current = null;

			ws.onopen = () => {
				connectingRef.current = false;
				if (!mountedRef.current || wsRef.current !== ws) {
					ws.close(1000);
					return;
				}
				const wasReconnect = reconnectAttemptRef.current > 0;
				reconnectAttemptRef.current = 0;
				setConnectionState("connected");

				ensureWsSubscribed(conversationIdRef.current);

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
								const next = markRecalledInList(prev, recalledId);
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
					subscribedRoomIdRef.current = null;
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
		ensureWsSubscribed,
		schedulePreviewSave,
		stopWsTimers,
		syncLatestOrIncremental,
	]);

	const bootstrap = useCallback(
		async (forceFull = false) => {
			setError(null);
			if (!messagesRef.current.length) {
				setLoadingInitial(true);
			}
			// 三路并发：拉取当前用户信息 + 拉取最新消息 + 提前申请 ws-ticket 握手建连，消除串行等待
			void connectWs();
			try {
				const [profile, roomId] = await Promise.all([
					fetchCurrentUserProfile().catch(() => null),
					syncLatestOrIncremental(forceFull),
				]);
				if (!mountedRef.current) return;
				if (profile) {
					setCurrentUid(profile.uid);
					currentUidRef.current = profile.uid;
					currentUserProfileRef.current = {
						nickname:
							profile.nickname || currentUserProfileRef.current.nickname,
						avatar: profile.avatar ?? currentUserProfileRef.current.avatar,
					};
				}
				if (roomId) {
					if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
						ensureWsSubscribed(roomId);
					} else if (!connectingRef.current) {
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
		[connectWs, ensureWsSubscribed, syncLatestOrIncremental],
	);

	useEffect(() => {
		mountedRef.current = true;
		// 首屏先用 localStorage 0ms 渲染预览，再并发拉取最新 30 条权威数据与 WebSocket 建连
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
				if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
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
			for (const timer of blobTimersRef.current) {
				window.clearTimeout(timer);
			}
			blobTimersRef.current.clear();
			for (const url of blobUrlsRef.current) {
				URL.revokeObjectURL(url);
			}
			blobUrlsRef.current.clear();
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
		if (loadingMoreRef.current || !hasMoreRef.current) return;
		const oldest = messagesRef.current.find((m) =>
			isServerMessageId(m.messageId),
		);
		if (!oldest) return;
		loadingMoreRef.current = true;
		setLoadingMore(true);
		try {
			const resp = await fetchPublicChatRoomMessages({
				beforeId: oldest.messageId,
				limit: 30,
			});
			if (!mountedRef.current) return;
			hasMoreRef.current = resp.hasMore;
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
			throw new Error(
				err instanceof Error ? err.message : "加载更早消息失败，请稍后重试",
			);
		} finally {
			loadingMoreRef.current = false;
			if (mountedRef.current) {
				setLoadingMore(false);
			}
		}
	}, []);

	/** 点击较早引用消息时自动按需向前拉取历史分页（最多 6 页 / 300 条），定位到目标消息即停 */
	const loadUntilMessage = useCallback(
		async (targetId: string): Promise<"found" | "not_found" | "busy"> => {
			if (!targetId) return "not_found";
			if (messagesRef.current.some((m) => m.messageId === targetId)) {
				return "found";
			}
			if (!isServerMessageId(targetId) || !hasMoreRef.current) {
				return "not_found";
			}
			if (loadingMoreRef.current) {
				return "busy";
			}

			let targetNumeric: bigint | null = null;
			try {
				targetNumeric = BigInt(targetId);
			} catch {
				targetNumeric = null;
			}

			const MAX_PAGES = 6;
			loadingMoreRef.current = true;
			setLoadingMore(true);
			try {
				for (let page = 0; page < MAX_PAGES; page++) {
					if (!mountedRef.current || !hasMoreRef.current) break;
					const oldest = messagesRef.current.find((m) =>
						isServerMessageId(m.messageId),
					);
					if (!oldest) break;

					if (targetNumeric !== null) {
						try {
							if (BigInt(oldest.messageId) <= targetNumeric) {
								break;
							}
						} catch {
							// ignore
						}
					}

					const resp = await fetchPublicChatRoomMessages({
						beforeId: oldest.messageId,
						limit: 50,
					});
					if (!mountedRef.current) return "not_found";

					hasMoreRef.current = resp.hasMore;
					setHasMore(resp.hasMore);

					if (resp.records.length === 0) break;
					const records = resp.records.map(normalizeServerMessage);
					const nextMerged = mergeMessagesAscending(
						messagesRef.current,
						records,
					);
					messagesRef.current = nextMerged;
					setMessages(nextMerged);

					if (nextMerged.some((m) => m.messageId === targetId)) {
						return "found";
					}
					if (!resp.hasMore) break;
				}
				return messagesRef.current.some((m) => m.messageId === targetId)
					? "found"
					: "not_found";
			} finally {
				loadingMoreRef.current = false;
				if (mountedRef.current) {
					setLoadingMore(false);
				}
			}
		},
		[],
	);

	const commitOptimisticMessage = useCallback(
		(optimistic: PublicChatRoomMessage) => {
			setMessages((prev) => {
				const next = mergeMessagesAscending(prev, [optimistic]);
				messagesRef.current = next;
				return next;
			});
		},
		[],
	);

	const finalizeServerMessage = useCallback(
		(saved: PublicChatRoomMessage) => {
			if (!currentUidRef.current && saved.senderId > 0) {
				currentUidRef.current = saved.senderId;
				setCurrentUid(saved.senderId);
			}
			if (saved.senderNickname) {
				currentUserProfileRef.current = {
					nickname: saved.senderNickname,
					avatar: saved.senderAvatar ?? currentUserProfileRef.current.avatar,
				};
			}
			let trimmedOldest = false;
			setMessages((prev) => {
				let next = mergeMessagesAscending(prev, [
					{
						...saved,
						mine: true,
						localState: undefined,
						retryContent: undefined,
						retryFile: undefined,
					},
				]);
				if (pinnedRef.current && next.length > MAX_MEMORY_MESSAGES) {
					next = next.slice(next.length - MAX_MEMORY_MESSAGES);
					trimmedOldest = true;
				}
				messagesRef.current = next;
				return next;
			});
			if (trimmedOldest) {
				setHasMore(true);
			}
			if (isServerMessageId(saved.messageId)) {
				writeLastSeenMessageId(saved.messageId);
			}
			schedulePreviewSave();
		},
		[schedulePreviewSave],
	);

	const handleOptimisticFailure = useCallback(
		(clientMsgId: string, err: unknown, blobUrlToCleanup?: string) => {
			const sendError = normalizeSendError(err);
			if (!mountedRef.current) throw sendError;
			if (sendError.restoreDraft) {
				setMessages((prev) => {
					const next = prev.filter((m) => m.clientMsgId !== clientMsgId);
					messagesRef.current = next;
					return next;
				});
				if (blobUrlToCleanup) {
					scheduleRevokeBlobUrl(blobUrlToCleanup, 0);
				}
			} else {
				setMessages((prev) => {
					const next = prev.map((m) =>
						m.clientMsgId === clientMsgId
							? { ...m, localState: "failed" as const }
							: m,
					);
					messagesRef.current = next;
					return next;
				});
			}
			throw sendError;
		},
		[scheduleRevokeBlobUrl],
	);

	const sendMessage = useCallback(
		async (
			type: ChatRoomMessageType,
			content: string,
			previewContent?: string,
			replyTo?: PublicChatRoomQuotedMessage | null,
		) => {
			const trimmed = content.trim();
			if (!trimmed) return;
			const clientMsgId = makeClientMsgId();
			const optimistic: PublicChatRoomMessage = {
				messageId: `local-${clientMsgId}`,
				conversationId: conversationIdRef.current ?? 0,
				senderId: currentUidRef.current ?? 0,
				senderNickname: currentUserProfileRef.current.nickname,
				senderAvatar: currentUserProfileRef.current.avatar,
				type,
				content: previewContent || trimmed,
				clientMsgId,
				status: 1,
				recalled: false,
				createTime: formatLocalIsoDate(),
				mine: true,
				replyTo: replyTo ?? null,
				localState: "sending",
				retryContent: trimmed,
			};

			commitOptimisticMessage(optimistic);

			try {
				const saved = normalizeServerMessage(
					await sendPublicChatRoomMessage({
						type,
						content: trimmed,
						clientMsgId,
						...(replyTo && isServerMessageId(replyTo.messageId)
							? { replyToMessageId: replyTo.messageId }
							: {}),
					}),
				);
				if (!mountedRef.current) return;
				finalizeServerMessage(saved);
				if (previewContent && previewContent.startsWith("blob:")) {
					scheduleRevokeBlobUrl(previewContent, 3000);
				}
			} catch (err) {
				handleOptimisticFailure(
					clientMsgId,
					err,
					previewContent && previewContent.startsWith("blob:")
						? previewContent
						: undefined,
				);
			}
		},
		[
			commitOptimisticMessage,
			finalizeServerMessage,
			handleOptimisticFailure,
			scheduleRevokeBlobUrl,
		],
	);

	/** 图片 0ms 本地缩略图乐观上屏，后台压缩上传，成功后无缝替换并延迟释放 Blob URL */
	const sendImageMessage = useCallback(
		async (file: File, replyTo?: PublicChatRoomQuotedMessage | null) => {
			const clientMsgId = makeClientMsgId();
			const localPreview = URL.createObjectURL(file);
			blobUrlsRef.current.add(localPreview);

			const optimistic: PublicChatRoomMessage = {
				messageId: `local-${clientMsgId}`,
				conversationId: conversationIdRef.current ?? 0,
				senderId: currentUidRef.current ?? 0,
				senderNickname: currentUserProfileRef.current.nickname,
				senderAvatar: currentUserProfileRef.current.avatar,
				type: "image",
				content: localPreview,
				clientMsgId,
				status: 1,
				recalled: false,
				createTime: formatLocalIsoDate(),
				mine: true,
				replyTo: replyTo ?? null,
				localState: "sending",
				retryFile: file,
			};

			commitOptimisticMessage(optimistic);

			try {
				const uploaded = await uploadChatRoomImage(file);
				const target = uploaded[0];
				if (!target?.objectKey) {
					throw new Error("图片上传失败，请稍后重试");
				}
				if (!mountedRef.current) return;
				// 记录已上传成功的 objectKey，万一下一步发消息接口超时，重试时无需二次上传
				setMessages((prev) => {
					const next = prev.map((m) =>
						m.clientMsgId === clientMsgId
							? { ...m, retryContent: target.objectKey }
							: m,
					);
					messagesRef.current = next;
					return next;
				});

				const saved = normalizeServerMessage(
					await sendPublicChatRoomMessage({
						type: "image",
						content: target.objectKey,
						clientMsgId,
						...(replyTo && isServerMessageId(replyTo.messageId)
							? { replyToMessageId: replyTo.messageId }
							: {}),
					}),
				);
				if (!mountedRef.current) return;
				finalizeServerMessage(saved);
				scheduleRevokeBlobUrl(localPreview, 3000);
			} catch (err) {
				handleOptimisticFailure(clientMsgId, err, localPreview);
			}
		},
		[
			commitOptimisticMessage,
			finalizeServerMessage,
			handleOptimisticFailure,
			scheduleRevokeBlobUrl,
		],
	);

	const retryMessage = useCallback(
		async (failed: PublicChatRoomMessage) => {
			if (failed.localState !== "failed") return;
			setMessages((prev) => {
				const next = prev.filter((m) => m.clientMsgId !== failed.clientMsgId);
				messagesRef.current = next;
				return next;
			});
			if (failed.type === "image" && !failed.retryContent && failed.retryFile) {
				if (failed.content.startsWith("blob:")) {
					scheduleRevokeBlobUrl(failed.content, 500);
				}
				await sendImageMessage(failed.retryFile, failed.replyTo ?? null);
				return;
			}
			await sendMessage(
				failed.type,
				failed.retryContent || failed.content,
				failed.content,
				failed.replyTo ?? null,
			);
		},
		[scheduleRevokeBlobUrl, sendImageMessage, sendMessage],
	);

	const recallMessage = useCallback(
		async (messageId: string) => {
			await recallPublicChatRoomMessage(messageId);
			if (!mountedRef.current) return;
			setMessages((prev) => {
				const next = markRecalledInList(prev, messageId);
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
				setHasMore(true);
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
		loadUntilMessage,
		sendMessage,
		sendImageMessage,
		retryMessage,
		recallMessage,
		reload,
	};
}
