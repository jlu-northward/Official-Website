import type { PublicChatRoomMessage } from "./types";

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
				return { ...(item as PublicChatRoomMessage), messageId: id };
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
