import { memo, useEffect, useMemo, useState } from "react";
import { FiAlertCircle, FiLoader, FiRotateCcw } from "react-icons/fi";
import EmojiText from "../../components/ui/EmojiText";
import { openAppPage, supportsAppPage } from "../../lib/host-bridge";
import { isServerMessageId } from "./storage";
import type { PublicChatRoomMessage } from "./types";

const TWO_MINUTES_MS = 2 * 60 * 1000;

export function parseServerDate(iso: string): Date {
	if (!iso) return new Date(Number.NaN);
	const normalized = iso.includes("T") ? iso : iso.replace(" ", "T");
	return new Date(normalized);
}

function formatClock(iso: string): string {
	const d = parseServerDate(iso);
	if (Number.isNaN(d.getTime())) return "";
	return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatDayDivider(iso: string): string {
	const d = parseServerDate(iso);
	if (Number.isNaN(d.getTime())) return "";
	const now = new Date();
	const sameDay =
		d.getFullYear() === now.getFullYear() &&
		d.getMonth() === now.getMonth() &&
		d.getDate() === now.getDate();
	if (sameDay) return "今天";
	const yesterday = new Date(now);
	yesterday.setDate(now.getDate() - 1);
	if (
		d.getFullYear() === yesterday.getFullYear() &&
		d.getMonth() === yesterday.getMonth() &&
		d.getDate() === yesterday.getDate()
	) {
		return "昨天";
	}
	return `${d.getMonth() + 1}月${d.getDate()}日`;
}

interface MessageRowProps {
	message: PublicChatRoomMessage;
	showTimeHeader: boolean;
	recalling: boolean;
	onPreviewImage: (url: string) => void;
	onImageLoad: () => void;
	onRecall: (messageId: string) => void;
	onRetry: (message: PublicChatRoomMessage) => void;
}

const MessageRow = memo(
	function MessageRow({
		message,
		showTimeHeader,
		recalling,
		onPreviewImage,
		onImageLoad,
		onRecall,
		onRetry,
	}: MessageRowProps) {
		const timeLabel = useMemo(
			() => formatClock(message.createTime),
			[message.createTime],
		);

		const canSelfRecall = useMemo(() => {
			if (
				!message.mine ||
				message.recalled ||
				message.localState ||
				!isServerMessageId(message.messageId)
			) {
				return false;
			}
			const created = parseServerDate(message.createTime).getTime();
			if (Number.isNaN(created)) return false;
			return Date.now() - created <= TWO_MINUTES_MS;
		}, [
			message.createTime,
			message.localState,
			message.messageId,
			message.mine,
			message.recalled,
		]);

		const handleOpenProfile = () => {
			if (!message.senderId || message.senderId <= 0) return;
			if (supportsAppPage("userProfile")) {
				void openAppPage("userProfile", { uid: message.senderId });
			}
		};

		const [showSlowSending, setShowSlowSending] = useState(false);

		useEffect(() => {
			if (message.localState !== "sending") {
				setShowSlowSending(false);
				return;
			}
			const timer = window.setTimeout(() => setShowSlowSending(true), 400);
			return () => window.clearTimeout(timer);
		}, [message.localState]);

		const initial = (message.senderNickname || "向").slice(0, 1).toUpperCase();

		return (
			<div className="chatroom-row" style={{ contain: "layout style" }}>
				{showTimeHeader && (
					<div className="my-3 flex justify-center">
						<span className="rounded-full bg-muted/75 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
							{formatDayDivider(message.createTime)} {timeLabel}
						</span>
					</div>
				)}

				{message.recalled ? (
					<div className="my-2 flex justify-center">
						<span className="rounded-full bg-muted/65 px-3 py-1 text-[11.5px] text-muted-foreground">
							{message.mine ? "你" : message.senderNickname} 撤回了一条消息
						</span>
					</div>
				) : (
					<div
						className={`group flex items-start gap-2.5 px-3.5 py-1.5 sm:px-5 ${
							message.mine ? "flex-row-reverse" : "flex-row"
						}`}
					>
						<button
							type="button"
							onClick={handleOpenProfile}
							aria-label={`查看 ${message.senderNickname} 主页`}
							className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/70 bg-muted text-xs font-semibold text-foreground/80 outline-none transition-transform active:scale-95"
						>
							{message.senderAvatar ? (
								<img
									src={message.senderAvatar}
									alt={message.senderNickname}
									width={36}
									height={36}
									loading="lazy"
									decoding="async"
									className="h-full w-full object-cover"
								/>
							) : (
								<span>{initial}</span>
							)}
						</button>

						<div
							className={`flex min-w-0 max-w-[78%] flex-col sm:max-w-[70%] ${
								message.mine ? "items-end" : "items-start"
							}`}
						>
							<div
								className={`mb-1 flex min-h-[20px] items-center gap-1.5 text-[11.5px] leading-5 text-muted-foreground ${
									message.mine ? "flex-row-reverse" : "flex-row"
								}`}
							>
								<span className="max-w-[140px] truncate font-medium text-foreground/75">
									{message.senderNickname}
								</span>
								<span className="tabular-nums opacity-70">{timeLabel}</span>
								{canSelfRecall && (
									<button
										type="button"
										disabled={recalling}
										onClick={() => onRecall(message.messageId)}
										className="ml-1 rounded px-1.5 text-[11px] leading-5 text-muted-foreground/80 opacity-90 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 sm:opacity-0 sm:group-hover:opacity-100"
									>
										{recalling ? "撤回中" : "撤回"}
									</button>
								)}
							</div>

							<div
								className={`flex items-end gap-1.5 ${
									message.mine ? "flex-row-reverse" : "flex-row"
								}`}
							>
								{message.type === "image" ? (
									<button
										type="button"
										onClick={() => onPreviewImage(message.content)}
										className={`block overflow-hidden rounded-2xl border border-border/70 bg-muted/60 outline-none transition-[opacity,transform] duration-200 active:scale-[0.99] ${
											message.localState === "sending" ? "opacity-80" : "opacity-100"
										}`}
									>
										<img
											src={message.content}
											alt="聊天室图片"
											loading="lazy"
											decoding="async"
											onLoad={onImageLoad}
											className="max-h-60 min-h-[96px] min-w-[96px] max-w-[230px] object-cover sm:max-w-[280px]"
										/>
									</button>
								) : (
									<div
										className={`break-words whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-opacity duration-200 ${
											message.mine
												? "rounded-tr-md bg-primary text-primary-foreground"
												: "rounded-tl-md border border-border/70 bg-card text-foreground"
										} ${
											message.localState === "sending" ? "opacity-80" : "opacity-100"
										}`}
									>
										<EmojiText text={message.content} />
									</div>
								)}

								{showSlowSending && message.localState === "sending" && (
									<FiLoader
										aria-label="发送中"
										className="mb-1 h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground/75"
									/>
								)}

								{message.localState === "failed" && (
									<button
										type="button"
										onClick={() => onRetry(message)}
										className="inline-flex shrink-0 items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/15"
									>
										<FiAlertCircle className="h-3.5 w-3.5" />
										<FiRotateCcw className="h-3 w-3" />
										重试
									</button>
								)}
							</div>
						</div>
					</div>
				)}
			</div>
		);
	},
	(prev, next) =>
		prev.showTimeHeader === next.showTimeHeader &&
		prev.recalling === next.recalling &&
		prev.message.messageId === next.message.messageId &&
		prev.message.clientMsgId === next.message.clientMsgId &&
		prev.message.status === next.message.status &&
		prev.message.recalled === next.message.recalled &&
		prev.message.localState === next.message.localState &&
		prev.message.content === next.message.content &&
		prev.message.mine === next.message.mine &&
		prev.message.senderNickname === next.message.senderNickname &&
		prev.message.senderAvatar === next.message.senderAvatar &&
		prev.message.createTime === next.message.createTime,
);

export default MessageRow;
