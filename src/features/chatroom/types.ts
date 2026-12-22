export type ChatRoomMessageType = "text" | "image";

export type ReportReasonType =
	| "spam"
	| "ad"
	| "copyright"
	| "misinformation"
	| "other"
	| "inappropriate"
	| "political"
	| "illegal"
	| "cyberbullying"
	| "adult";

export interface UserThemeItem {
	id?: number;
	type?: string;
	name?: string;
	value?: string;
	color?: string;
}

export interface PublicChatRoomQuotedMessage {
	/** 被引用消息的 64 位雪花 ID 字符串 */
	messageId: string;
	senderId: number;
	senderNickname: string;
	type: ChatRoomMessageType;
	content: string;
	recalled: boolean;
}

export interface PublicChatRoomMessage {
	/** 服务端 64 位雪花 ID 字符串（避免 JS 53 位浮点精度丢失）；本地发送中消息以 "local-" 开头 */
	messageId: string;
	conversationId: number;
	senderId: number;
	senderNickname: string;
	senderAvatar: string | null;
	senderThemes?: UserThemeItem[];
	type: ChatRoomMessageType;
	content: string;
	clientMsgId?: string | null;
	status: number;
	recalled: boolean;
	createTime: string;
	mine: boolean;
	replyTo?: PublicChatRoomQuotedMessage | null;
	/** 本地乐观发送状态，服务端消息不带此字段 */
	localState?: "sending" | "failed";
	/** 失败重发时保留原始上传内容（如图片 objectKey） */
	retryContent?: string;
	/** 图片消息上传失败时保留本地文件引用以支持一键重试（不持久化到 localStorage） */
	retryFile?: File;
}

export interface PublicChatRoomPreview {
	conversationId: number;
	status: "normal" | "muted";
	muted: boolean;
	onlineCount: number;
	unreadCount?: number;
	lastMessage: PublicChatRoomMessage | null;
}

export interface PublicChatRoomMessagesResponse {
	conversationId: number;
	status: "normal" | "muted";
	muted: boolean;
	onlineCount: number;
	reset: boolean;
	hasMore: boolean;
	records: PublicChatRoomMessage[];
}

export interface ChatWsTicketResponse {
	ticket: string;
	expiresInSeconds: number;
}

export type ConnectionState =
	"idle" | "connecting" | "connected" | "reconnecting" | "offline";
