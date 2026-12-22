import type { PublicChatRoomMessage, ReportReasonType } from "./types";

export const MAX_REPORT_REASON_LENGTH = 500;
const SERVER_ID_PATTERN = /^[1-9]\d*$/;

function isServerMessageId(id: string | null | undefined): boolean {
	return typeof id === "string" && SERVER_ID_PATTERN.test(id);
}

export interface ChatRoomReportReasonOption {
	value: ReportReasonType;
	label: string;
	severity: "info" | "warning" | "danger";
}

export const CHATROOM_REPORT_REASON_OPTIONS: readonly ChatRoomReportReasonOption[] =
	[
		{ value: "spam", label: "垃圾信息", severity: "info" },
		{ value: "ad", label: "广告营销", severity: "info" },
		{ value: "inappropriate", label: "不当言论", severity: "danger" },
		{ value: "cyberbullying", label: "网络暴力", severity: "danger" },
		{ value: "adult", label: "色情内容", severity: "danger" },
		{ value: "political", label: "政治敏感", severity: "danger" },
		{ value: "illegal", label: "违法犯罪", severity: "danger" },
		{ value: "misinformation", label: "不实信息", severity: "warning" },
		{ value: "copyright", label: "侵权内容", severity: "warning" },
		{ value: "other", label: "其他", severity: "warning" },
	] as const;

export interface PublicRoomReportPayload {
	target_id: string;
	target_type: "public_room_message";
	reason_type: ReportReasonType;
	reason?: string;
}

export function canReportChatRoomMessage(
	message: Pick<
		PublicChatRoomMessage,
		"mine" | "recalled" | "localState" | "messageId"
	>,
): boolean {
	if (message.mine || message.recalled || message.localState) {
		return false;
	}
	return isServerMessageId(message.messageId);
}

export function buildPublicRoomReportPayload(
	messageId: string,
	reasonType: ReportReasonType,
	reason?: string,
): PublicRoomReportPayload {
	if (!isServerMessageId(messageId)) {
		throw new Error("无效的消息 ID");
	}
	const validReason = CHATROOM_REPORT_REASON_OPTIONS.some(
		(option) => option.value === reasonType,
	);
	if (!validReason) {
		throw new Error("请选择有效的举报原因");
	}
	const trimmed = reason?.trim() ?? "";
	if (trimmed.length > MAX_REPORT_REASON_LENGTH) {
		throw new Error(`补充说明不能超过 ${MAX_REPORT_REASON_LENGTH} 字`);
	}
	return {
		// 保持 64 位雪花 ID 为字符串，避免 JS Number 精度丢失
		target_id: messageId,
		target_type: "public_room_message",
		reason_type: reasonType,
		...(trimmed ? { reason: trimmed } : {}),
	};
}
