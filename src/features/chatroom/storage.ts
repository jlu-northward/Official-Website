import type {
	PublicChatRoomMessage,
	PublicChatRoomPreview,
	PublicChatRoomQuotedMessage,
} from "./types";

const PREVIEW_STORAGE_KEY = "northward_public_chatroom_preview_v1";
const LAST_SEEN_STORAGE_KEY = "northward_public_chatroom_last_seen_v1";
export const MAX_LOCAL_PREVIEW_MESSAGES = 30;

const SERVER_ID_PATTERN = /^[1-9]\d*$/;

export function normalizeMessageId(raw: unknown): string {
	if (typeof raw === "string") return raw.trim();
	if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
		return String(Math.trunc(raw));
	}
	return "";
}

export function isServerMessageId(id: string | null | undefined): id is string {
	return typeof id === "string" && SERVER_ID_PATTERN.test(id);
}

/** 任意精度正整数十进制字符串比较，完全避免 64 位雪花 ID 的 JS Number 精度丢失。 */
export function compareNumericId(a: string, b: string): number {
	if (a.length !== b.length) return a.length - b.length;
	return a < b ? -1 : a > b ? 1 : 0;
}

/** 生成与后端 LocalDateTime 同格式的本地时间字符串（YYYY-MM-DDTHH:mm:ss），避免 UTC 字符串导致的排序跳动与时间头闪烁。 */
export function formatLocalIsoDate(date = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * 稳定的 React 渲染 key：优先使用 clientMsgId，确保乐观消息从 local-* 转为服务端雪花 ID 时
 * 复用同一个 DOM 节点，零卸载重建、零图片闪烁。
 */
export function getMessageRenderKey(
	msg: Pick<PublicChatRoomMessage, "messageId" | "clientMsgId">,
	fallbackIndex = 0,
): string {
	if (msg.clientMsgId) return `c-${msg.clientMsgId}`;
	if (isServerMessageId(msg.messageId)) return `m-${msg.messageId}`;
	return `tmp-${msg.messageId || fallbackIndex}`;
}

function normalizeQuotedMessage(
	raw: PublicChatRoomQuotedMessage | null | undefined,
): PublicChatRoomQuotedMessage | null {
	if (!raw || typeof raw !== "object") return null;
	const id = normalizeMessageId((raw as { messageId?: unknown }).messageId);
	if (!isServerMessageId(id)) return null;
	return {
		...raw,
		messageId: id,
		recalled: Boolean(raw.recalled),
		content: typeof raw.content === "string" ? raw.content : "",
		senderNickname:
			typeof raw.senderNickname === "string" && raw.senderNickname
				? raw.senderNickname
				: "向北用户",
	};
}

export function normalizeServerMessage(
	msg: PublicChatRoomMessage,
): PublicChatRoomMessage {
	return {
		...msg,
		messageId: normalizeMessageId(msg.messageId),
		replyTo: normalizeQuotedMessage(msg.replyTo),
	};
}

function isSameMessageState(
	a: PublicChatRoomMessage,
	b: PublicChatRoomMessage,
): boolean {
	return (
		a.messageId === b.messageId &&
		a.clientMsgId === b.clientMsgId &&
		a.status === b.status &&
		a.recalled === b.recalled &&
		a.content === b.content &&
		a.mine === b.mine &&
		a.localState === b.localState &&
		a.senderNickname === b.senderNickname &&
		a.senderAvatar === b.senderAvatar &&
		a.createTime === b.createTime &&
		(a.replyTo?.messageId ?? null) === (b.replyTo?.messageId ?? null) &&
		Boolean(a.replyTo?.recalled) === Boolean(b.replyTo?.recalled) &&
		(a.replyTo?.content ?? "") === (b.replyTo?.content ?? "")
	);
}

/**
 * 升序合并消息列表（服务端雪花 ID 严格升序；本地乐观发送中的消息始终保持在已确认消息之后，
 * 彻底避免客户端时钟偏差或时区差异导致刚发出的消息插入历史消息上方引起列表抖动）。
 * 若所有到达消息均已在列表中且状态完全一致，直接返回原数组引用以跳过无意义的 React 重渲染。
 */
export function mergeMessagesAscending(
	existing: PublicChatRoomMessage[],
	incoming: PublicChatRoomMessage[],
): PublicChatRoomMessage[] {
	if (!incoming.length) return existing;

	// 高频单条新消息追加快路径（零 Map 分配、零全量排序）
	if (incoming.length === 1 && existing.length > 0) {
		const raw = incoming[0];
		const msg = raw.localState ? raw : normalizeServerMessage(raw);
		const hasServerId = isServerMessageId(msg.messageId);
		const last = existing[existing.length - 1];
		if (!hasServerId) {
			const hasCollision =
				Boolean(msg.clientMsgId) &&
				existing.some((item) => item.clientMsgId === msg.clientMsgId);
			if (!hasCollision) {
				return [...existing, msg];
			}
		} else if (
			isServerMessageId(last.messageId) &&
			compareNumericId(msg.messageId, last.messageId) > 0
		) {
			const hasClientCollision =
				Boolean(msg.clientMsgId) &&
				existing.some((item) => item.clientMsgId === msg.clientMsgId);
			if (!hasClientCollision) {
				return [...existing, msg];
			}
		}
	}

	const next = existing.slice();
	const byId = new Map<string, number>();
	const byClientId = new Map<string, number>();

	for (let i = 0; i < next.length; i++) {
		const item = next[i];
		if (isServerMessageId(item.messageId)) byId.set(item.messageId, i);
		if (item.clientMsgId) byClientId.set(item.clientMsgId, i);
	}

	let changed = false;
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
			changed = true;
		} else {
			const prevItem = next[targetIdx];
			if (!isSameMessageState(prevItem, msg)) {
				next[targetIdx] = msg;
				changed = true;
			}
			if (idIdx !== undefined && clientIdx !== undefined && idIdx !== clientIdx) {
				dropped ??= new Set<number>();
				dropped.add(clientIdx);
				changed = true;
			}
			if (hasServerId) byId.set(msg.messageId, targetIdx);
			if (msg.clientMsgId) byClientId.set(msg.clientMsgId, targetIdx);
		}
	}

	if (!changed) {
		return existing;
	}

	const filtered = dropped
		? next.filter((_, index) => !dropped!.has(index))
		: next;

	const orderMap = new Map<PublicChatRoomMessage, number>();
	for (let i = 0; i < filtered.length; i++) {
		orderMap.set(filtered[i], i);
	}

	filtered.sort((a, b) => {
		const aServer = isServerMessageId(a.messageId);
		const bServer = isServerMessageId(b.messageId);
		if (aServer && bServer) {
			if (a.messageId !== b.messageId) {
				return compareNumericId(a.messageId, b.messageId);
			}
			return (orderMap.get(a) ?? 0) - (orderMap.get(b) ?? 0);
		}
		if (aServer !== bServer) {
			return aServer ? -1 : 1;
		}
		return (orderMap.get(a) ?? 0) - (orderMap.get(b) ?? 0);
	});
	return filtered;
}

interface StoredPreviewPayload {
	conversationId: number;
	muted: boolean;
	messages: PublicChatRoomMessage[];
	savedAt: number;
}

export function readStoredChatRoomPreview(): StoredPreviewPayload | null {
	if (typeof window === "undefined") return null;
	try {
		const raw = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<StoredPreviewPayload>;
		if (
			typeof parsed.conversationId !== "number" ||
			!Array.isArray(parsed.messages)
		) {
			return null;
		}
		const clean = parsed.messages
			.map((item) => {
				if (!item || typeof item !== "object") return null;
				const id = normalizeMessageId((item as { messageId?: unknown }).messageId);
				if (!isServerMessageId(id)) return null;
				return normalizeServerMessage({
					...(item as PublicChatRoomMessage),
					messageId: id,
				});
			})
			.filter((item): item is PublicChatRoomMessage => item !== null)
			.slice(-MAX_LOCAL_PREVIEW_MESSAGES);
		return {
			conversationId: parsed.conversationId,
			muted: Boolean(parsed.muted),
			messages: clean,
			savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
		};
	} catch {
		return null;
	}
}

export function writeStoredChatRoomPreview(
	conversationId: number,
	muted: boolean,
	messages: PublicChatRoomMessage[],
): void {
	if (typeof window === "undefined" || conversationId <= 0) return;
	try {
		const persisted = messages
			.filter((m) => isServerMessageId(m.messageId) && !m.localState)
			.slice(-MAX_LOCAL_PREVIEW_MESSAGES);
		const payload: StoredPreviewPayload = {
			conversationId,
			muted,
			messages: persisted,
			savedAt: Date.now(),
		};
		window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(payload));
		const newest = persisted[persisted.length - 1];
		if (newest && isServerMessageId(newest.messageId)) {
			writeLastSeenMessageId(newest.messageId);
		}
	} catch {
		// 隐私模式或存储配额不足时静默降级
	}
}

export function readLastSeenMessageId(): string {
	if (typeof window === "undefined") return "";
	try {
		const raw = window.localStorage.getItem(LAST_SEEN_STORAGE_KEY)?.trim() ?? "";
		return isServerMessageId(raw) ? raw : "";
	} catch {
		return "";
	}
}

export function writeLastSeenMessageId(messageId: string): void {
	if (typeof window === "undefined" || !isServerMessageId(messageId)) {
		return;
	}
	try {
		const prev = readLastSeenMessageId();
		if (!prev || compareNumericId(messageId, prev) > 0) {
			window.localStorage.setItem(LAST_SEEN_STORAGE_KEY, messageId);
		}
	} catch {
		// ignore
	}
}

export function formatPreviewUnreadBadge(
	preview: Pick<PublicChatRoomPreview, "lastMessage" | "unreadCount"> | null | undefined,
	seenId: string | null | undefined,
): string | null {
	const lastId = normalizeMessageId(preview?.lastMessage?.messageId);
	if (!isServerMessageId(lastId)) return null;
	const normalizedSeenId = normalizeMessageId(seenId);
	if (!isServerMessageId(normalizedSeenId)) {
		// 首次从未进过聊天室（本地尚无游标），温和展示 [新消息]
		return "[新消息]";
	}
	if (compareNumericId(lastId, normalizedSeenId) <= 0) {
		return null;
	}
	const count = preview?.unreadCount;
	if (typeof count === "number" && Number.isFinite(count)) {
		const safeCount = Math.max(0, Math.trunc(count));
		if (safeCount === 0) return null;
		return safeCount > 99 ? "[99+条新消息]" : `[${safeCount}条新消息]`;
	}
	// 兼容旧后端尚未返回 unreadCount 的过渡窗口
	return "[新消息]";
}

/** 将引用预览文本中的换行折叠为空格，避免多行长消息在有限预览行内被空白撑掉有效内容 */
export function formatQuotePreviewText(text: string): string {
	if (!text) return "";
	return text.replace(/\s*[\r\n]+\s*/g, " ").trim();
}
