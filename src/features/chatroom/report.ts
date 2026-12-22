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

export interface ReportDialogViewport {
	top: number;
	height: number;
	keyboardOpen: boolean;
}

/**
 * 计算举报弹窗在软键盘上方可用的视口区域：
 * - 新版 App 宿主接管 keyboardInset 时，WebView 高度固定，需从 innerHeight 减去宿主的 keyboardInset；
 * - 旧版 App / 外部移动浏览器则取 visualViewport 可视高度与顶部偏移。
 */
export function computeReportDialogViewport(params: {
	innerHeight: number;
	usesHostKeyboardInset: boolean;
	hostKeyboardInset: number;
	visualViewportHeight?: number | null;
	visualViewportOffsetTop?: number | null;
}): ReportDialogViewport {
	const baseHeight = Math.max(240, Math.round(params.innerHeight || 0));
	if (params.usesHostKeyboardInset) {
		const inset = Math.max(0, Math.round(params.hostKeyboardInset || 0));
		return {
			top: 0,
			height: Math.max(220, baseHeight - inset),
			keyboardOpen: inset > 20,
		};
	}

	const vvHeight =
		typeof params.visualViewportHeight === "number" &&
		Number.isFinite(params.visualViewportHeight) &&
		params.visualViewportHeight > 0
			? Math.round(params.visualViewportHeight)
			: baseHeight;
	const vvTop =
		typeof params.visualViewportOffsetTop === "number" &&
		Number.isFinite(params.visualViewportOffsetTop) &&
		params.visualViewportOffsetTop > 0
			? Math.round(params.visualViewportOffsetTop)
			: 0;
	const shrink = Math.max(0, baseHeight - vvHeight);
	return {
		top: vvTop,
		height: Math.max(220, vvHeight),
		keyboardOpen: shrink > 80,
	};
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
