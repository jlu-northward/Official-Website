import { webRequest } from "../web-api";
import { uploadImages as uploadWithIntent, type UploadedImage } from "../web-upload";
import type { PublicRoomReportPayload } from "./report";
import { isServerMessageId, normalizeMessageId } from "./storage";
import type {
	ChatRoomMessageType,
	ChatWsTicketResponse,
	PublicChatRoomMessage,
	PublicChatRoomMessagesResponse,
	PublicChatRoomPreview,
} from "./types";

const configuredBackendBase = import.meta.env.DEV
	? "/"
	: import.meta.env.PUBLIC_BACKEND_BASE_URL;

export function resolveChatWsUrl(ticket: string): string {
	const base =
		configuredBackendBase && configuredBackendBase !== "/"
			? configuredBackendBase.replace(/\/$/, "")
			: import.meta.env.DEV
				? window.location.origin
				: "https://api.northward.zone";
	const url = new URL(`${base}/ws/chat`, window.location.origin);
	url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
	url.searchParams.set("ticket", ticket);
	return url.toString();
}

export function fetchPublicChatRoomPreview(
	afterId?: string | null,
): Promise<PublicChatRoomPreview> {
	const normalizedAfterId = normalizeMessageId(afterId);
	const params = isServerMessageId(normalizedAfterId)
		? { afterId: normalizedAfterId }
		: {};
	return webRequest<PublicChatRoomPreview>(
		"chat/public-room/preview",
		params,
		"GET",
		8000,
	);
}

export function fetchPublicChatRoomMessages(params: {
	beforeId?: string;
	afterId?: string;
	limit?: number;
}): Promise<PublicChatRoomMessagesResponse> {
	return webRequest<PublicChatRoomMessagesResponse>(
		"chat/public-room/messages",
		params,
		"GET",
		10000,
	);
}

export function sendPublicChatRoomMessage(payload: {
	type: ChatRoomMessageType;
	content: string;
	clientMsgId: string;
	replyToMessageId?: string;
}): Promise<PublicChatRoomMessage> {
	return webRequest<PublicChatRoomMessage>(
		"chat/public-room/messages",
		payload,
		"POST",
		12000,
	);
}

export function recallPublicChatRoomMessage(messageId: string): Promise<boolean> {
	return webRequest<boolean>(
		`chat/public-room/messages/${messageId}/recall`,
		{},
		"POST",
		10000,
	);
}

export function reportPublicChatRoomMessage(
	payload: PublicRoomReportPayload,
): Promise<unknown> {
	return webRequest<unknown>(
		"reports",
		payload as unknown as Record<string, unknown>,
		"POST",
		10000,
	);
}

export function issueChatWsTicket(): Promise<ChatWsTicketResponse> {
	return webRequest<ChatWsTicketResponse>("chat/ws-ticket", {}, "POST", 8000);
}

export function uploadChatRoomImage(
	file: File,
	signal?: AbortSignal,
): Promise<UploadedImage[]> {
	return uploadWithIntent([file], "chat_image", webRequest, {
		signal,
		compression: {
			maxSide: 1600,
			quality: 0.8,
			skipBelowBytes: 250 * 1024,
			preferWebp: true,
		},
	});
}
