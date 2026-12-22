import {
	forwardRef,
	memo,
	useCallback,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import {
	FiArrowUp,
	FiDelete,
	FiImage,
	FiLoader,
	FiLock,
	FiSmile,
	FiX,
} from "react-icons/fi";
import EmojiText from "../../components/ui/EmojiText";
import { EMOJI_MAP } from "../share/emojis";
import { uploadChatRoomImage } from "./api";
import type {
	ChatRoomMessageType,
	PublicChatRoomMessage,
	PublicChatRoomQuotedMessage,
} from "./types";

export interface ChatComposerHandle {
	dismissInput: () => void;
	focusInput: () => void;
}

interface ChatComposerProps {
	muted: boolean;
	disabled: boolean;
	replyTarget: PublicChatRoomMessage | null;
	onClearReply: () => void;
	onBeforeFocus?: () => void;
	onSend: (
		type: ChatRoomMessageType,
		content: string,
		previewContent?: string,
		replyTo?: PublicChatRoomQuotedMessage | null,
	) => Promise<void>;
	onError: (message: string) => void;
}

const MAX_TEXT_LENGTH = 500;
const EMOJI_ENTRIES = Object.entries(EMOJI_MAP);

function toQuotedSnapshot(
	target: PublicChatRoomMessage | null,
): PublicChatRoomQuotedMessage | null {
	if (!target) return null;
	return {
		messageId: target.messageId,
		senderId: target.senderId,
		senderNickname: target.senderNickname,
		type: target.type,
		content: target.content,
		recalled: target.recalled,
	};
}

const ChatComposer = memo(
	forwardRef<ChatComposerHandle, ChatComposerProps>(function ChatComposer(
		{
			muted,
			disabled,
			replyTarget,
			onClearReply,
			onBeforeFocus,
			onSend,
			onError,
		},
		ref,
	) {
		const [text, setText] = useState("");
		const [uploadingImage, setUploadingImage] = useState(false);
		const [emojiOpen, setEmojiOpen] = useState(false);

		const textareaRef = useRef<HTMLTextAreaElement | null>(null);
		const fileInputRef = useRef<HTMLInputElement | null>(null);
		const resizeRafRef = useRef<number | null>(null);
		const focusResetTimerRef = useRef<number | null>(null);
		const textareaTouchStartRef = useRef<{ x: number; y: number } | null>(null);
		const caretPosRef = useRef<number | null>(null);
		const lastSendAtRef = useRef<number>(0);
		const sendTouchHandledRef = useRef<boolean>(false);
		const emojiOpenRef = useRef<boolean>(false);
		emojiOpenRef.current = emojiOpen;

		const blocked = muted || disabled;
		const canSendText = !blocked && !uploadingImage && text.trim().length > 0;

		useImperativeHandle(
			ref,
			() => ({
				dismissInput() {
					if (
						textareaRef.current &&
						document.activeElement === textareaRef.current
					) {
						textareaRef.current.blur();
					}
					if (emojiOpenRef.current) {
						setEmojiOpen(false);
					}
				},
				focusInput() {
					if (blocked) return;
					onBeforeFocus?.();
					if (emojiOpenRef.current) {
						setEmojiOpen(false);
					}
					textareaRef.current?.focus({ preventScroll: true });
				},
			}),
			[blocked, onBeforeFocus],
		);

	const scheduleTextareaResize = useCallback(
		(el: HTMLTextAreaElement | null, value: string) => {
			if (!el) return;
			// 单行短文本直接固定单行高度，避免每次按键都触发强制同步回流
			if (!value.includes("\n") && value.length <= 16) {
				if (el.style.height && el.style.height !== "36px") {
					el.style.height = "36px";
				}
				return;
			}
			if (resizeRafRef.current !== null) {
				window.cancelAnimationFrame(resizeRafRef.current);
			}
			resizeRafRef.current = window.requestAnimationFrame(() => {
				resizeRafRef.current = null;
				el.style.height = "36px";
				el.style.height = `${Math.min(Math.max(el.scrollHeight, 36), 108)}px`;
			});
		},
		[],
	);

	useEffect(() => {
		return () => {
			if (resizeRafRef.current !== null) {
				window.cancelAnimationFrame(resizeRafRef.current);
			}
			if (focusResetTimerRef.current !== null) {
				window.clearTimeout(focusResetTimerRef.current);
			}
		};
	}, []);

	const insertEmoji = useCallback(
		(code: string) => {
			if (blocked) return;
			const el = textareaRef.current;
			const isFocused = Boolean(el && document.activeElement === el);
			setText((prev) => {
				const start = isFocused
					? (el?.selectionStart ?? prev.length)
					: (caretPosRef.current ?? prev.length);
				const end = isFocused
					? (el?.selectionEnd ?? prev.length)
					: (caretPosRef.current ?? prev.length);
				const safeStart = Math.max(0, Math.min(start, prev.length));
				const safeEnd = Math.max(safeStart, Math.min(end, prev.length));
				const next = `${prev.slice(0, safeStart)}${code}${prev.slice(safeEnd)}`;
				if (next.length > MAX_TEXT_LENGTH) return prev;
				const caret = safeStart + code.length;
				caretPosRef.current = caret;
				requestAnimationFrame(() => {
					if (!el) return;
					// 仅在输入框已获焦时更新选区；未获焦（表情面板展开）时严禁调用 setSelectionRange，
					// 否则 iOS WebKit 会隐式拉起聚焦/视口滚动，破坏外层滚动位置。
					if (document.activeElement === el) {
						el.setSelectionRange(caret, caret);
					}
					scheduleTextareaResize(el, next);
				});
				return next;
			});
		},
		[blocked, scheduleTextareaResize],
	);

	const backspaceEmojiOrChar = useCallback(() => {
		setText((prev) => {
			if (!prev) return prev;
			const match = /\[[^\]\r\n]+\]$/.exec(prev);
			const next =
				match && Object.prototype.hasOwnProperty.call(EMOJI_MAP, match[0])
					? prev.slice(0, prev.length - match[0].length)
					: prev.slice(0, -1);
			caretPosRef.current = next.length;
			scheduleTextareaResize(textareaRef.current, next);
			return next;
		});
	}, [scheduleTextareaResize]);

	const handleSubmit = useCallback(async () => {
		const trimmed = text.trim();
		if (!trimmed || blocked || uploadingImage) return;
		const now = Date.now();
		if (now - lastSendAtRef.current < 120) return;
		lastSendAtRef.current = now;

		if (trimmed.length > MAX_TEXT_LENGTH) {
			onError(`单条消息不能超过 ${MAX_TEXT_LENGTH} 字`);
			return;
		}
		const quotedSnapshot = toQuotedSnapshot(replyTarget);
		setEmojiOpen(false);
		setText("");
		caretPosRef.current = 0;
		if (replyTarget) {
			onClearReply();
		}
		if (textareaRef.current) {
			textareaRef.current.style.height = "36px";
		}
		try {
			await onSend("text", trimmed, undefined, quotedSnapshot);
		} catch (err) {
			if ((err as { restoreDraft?: boolean } | null)?.restoreDraft) {
				setText((curr) => (curr ? curr : trimmed));
				caretPosRef.current = trimmed.length;
				scheduleTextareaResize(textareaRef.current, trimmed);
			}
			onError(err instanceof Error ? err.message : "发送失败，请稍后重试");
		}
	}, [
		blocked,
		onClearReply,
		onError,
		onSend,
		replyTarget,
		scheduleTextareaResize,
		text,
		uploadingImage,
	]);

	const handleImagePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file || blocked || uploadingImage) return;

		const quotedSnapshot = toQuotedSnapshot(replyTarget);
		setEmojiOpen(false);
		setUploadingImage(true);
		const localPreview = URL.createObjectURL(file);
		try {
			const uploaded = await uploadChatRoomImage(file);
			const target = uploaded[0];
			if (!target?.objectKey) {
				throw new Error("图片上传失败，请稍后重试");
			}
			if (replyTarget) {
				onClearReply();
			}
			await onSend(
				"image",
				target.objectKey,
				target.url || localPreview,
				quotedSnapshot,
			);
		} catch (err) {
			onError(err instanceof Error ? err.message : "图片发送失败，请稍后重试");
		} finally {
			URL.revokeObjectURL(localPreview);
			setUploadingImage(false);
		}
	};

	const toggleEmojiPanel = () => {
		if (blocked) return;
		const next = !emojiOpenRef.current;
		if (next) {
			if (textareaRef.current) {
				caretPosRef.current =
					textareaRef.current.selectionStart ?? textareaRef.current.value.length;
				textareaRef.current.blur();
			}
			setEmojiOpen(true);
		} else {
			onBeforeFocus?.();
			setEmojiOpen(false);
			textareaRef.current?.focus({ preventScroll: true });
		}
	};

	return (
		<div className="chatroom-composer shrink-0 border-t border-border/60 bg-card px-3 pt-2 dark:bg-background sm:px-4">
			{muted ? (
				<div className="flex items-center justify-center gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-[13px] font-medium text-amber-700 dark:text-amber-300">
					<FiLock className="h-4 w-4 shrink-0" />
					<span>当前公共聊天室已开启全员禁言</span>
				</div>
			) : (
				<>
					<input
						ref={fileInputRef}
						type="file"
						accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
						onChange={handleImagePick}
						className="hidden"
					/>

					{/* 引用回复预览条 */}
					{replyTarget && (
						<div className="mb-2 flex items-center gap-2 rounded-xl border border-border/70 bg-muted/60 px-3 py-1.5 text-xs">
							<span className="h-4 w-0.5 shrink-0 rounded-full bg-primary" />
							<div className="min-w-0 flex-1">
								<span className="font-semibold text-foreground/85">
									回复 {replyTarget.senderNickname}：
								</span>
								<span className="truncate text-muted-foreground">
									{replyTarget.type === "image" ? (
										"[图片]"
									) : (
										<EmojiText text={replyTarget.content} />
									)}
								</span>
							</div>
							{replyTarget.type === "image" && replyTarget.content && (
								<img
									src={replyTarget.content}
									alt="引用图片"
									width={24}
									height={24}
									className="h-6 w-6 shrink-0 rounded object-cover"
								/>
							)}
							<button
								type="button"
								onClick={onClearReply}
								aria-label="取消引用"
								className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
							>
								<FiX className="h-3.5 w-3.5" />
							</button>
						</div>
					)}

					{/* 现代一体胶囊输入栏 */}
					<div className="flex items-end gap-1.5 rounded-[24px] border border-border/75 bg-muted/70 p-1.5 pl-2 transition-colors focus-within:border-primary/60 dark:bg-card">
						<button
							type="button"
							disabled={blocked}
							onClick={toggleEmojiPanel}
							aria-label={emojiOpen ? "收起表情面板" : "打开表情面板"}
							aria-expanded={emojiOpen}
							className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 disabled:opacity-40 ${
								emojiOpen
									? "bg-primary/12 text-primary"
									: "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
							}`}
						>
							{emojiOpen ? (
								<FiX className="h-[18px] w-[18px]" />
							) : (
								<FiSmile className="h-[19px] w-[19px]" />
							)}
						</button>

						<button
							type="button"
							disabled={blocked || uploadingImage}
							onClick={() => fileInputRef.current?.click()}
							aria-label="发送图片"
							className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95 disabled:opacity-40"
						>
							{uploadingImage ? (
								<FiLoader className="h-[18px] w-[18px] animate-spin text-primary" />
							) : (
								<FiImage className="h-[18px] w-[18px]" />
							)}
						</button>

						<textarea
							ref={textareaRef}
							rows={1}
							value={text}
							maxLength={MAX_TEXT_LENGTH}
							disabled={blocked}
							placeholder={replyTarget ? `回复 ${replyTarget.senderNickname}…` : "聊点什么…"}
							onTouchStart={(e) => {
								const el = textareaRef.current;
								if (blocked || !el || document.activeElement === el) {
									textareaTouchStartRef.current = null;
									return;
								}
								const touch = e.touches[0];
								textareaTouchStartRef.current = touch
									? { x: touch.clientX, y: touch.clientY }
									: null;
							}}
							onTouchEnd={(e) => {
								const start = textareaTouchStartRef.current;
								textareaTouchStartRef.current = null;
								const el = textareaRef.current;
								if (!start || blocked || !el || document.activeElement === el) {
									return;
								}
								const touch = e.changedTouches[0];
								if (!touch) return;
								if (
									Math.abs(touch.clientX - start.x) > 8 ||
									Math.abs(touch.clientY - start.y) > 8
								) {
									return;
								}
								// iOS 15.5+ 下 preventScroll 仅对程序化 focus 生效，原生点击会触发 scrollToReveal；
								// 未获焦轻点时在同手势内改走 focus({ preventScroll: true })，已获焦则完全放行原生选字与光标。
								e.preventDefault();
								onBeforeFocus?.();
								setEmojiOpen(false);
								el.focus({ preventScroll: true });
								const targetCaret = caretPosRef.current ?? el.value.length;
								const clamped = Math.max(0, Math.min(targetCaret, el.value.length));
								if (el.value.length > 0) {
									el.setSelectionRange(clamped, clamped);
								}
							}}
							onTouchCancel={() => {
								textareaTouchStartRef.current = null;
							}}
							onBlur={(e) => {
								caretPosRef.current = e.target.selectionStart ?? e.target.value.length;
							}}
							onFocus={() => {
								onBeforeFocus?.();
								setEmojiOpen(false);
								const resetViewportScroll = () => {
									const offsetTop = window.visualViewport?.offsetTop ?? 0;
									if (
										window.scrollY !== 0 ||
										document.documentElement.scrollTop !== 0 ||
										offsetTop > 0
									) {
										window.scrollTo(0, 0);
									}
								};
								resetViewportScroll();
								requestAnimationFrame(resetViewportScroll);
								if (focusResetTimerRef.current !== null) {
									window.clearTimeout(focusResetTimerRef.current);
								}
								focusResetTimerRef.current = window.setTimeout(() => {
									focusResetTimerRef.current = null;
									resetViewportScroll();
								}, 50);
							}}
							onChange={(e) => {
								const val = e.target.value;
								caretPosRef.current = e.target.selectionStart ?? val.length;
								setText(val);
								scheduleTextareaResize(e.target, val);
							}}
							onKeyDown={(e) => {
								if (
									e.key === "Enter" &&
									!e.shiftKey &&
									!e.nativeEvent.isComposing
								) {
									e.preventDefault();
									void handleSubmit();
								}
							}}
							style={{ height: "36px" }}
							className="max-h-[108px] min-h-[36px] flex-1 resize-none bg-transparent py-1.5 pl-1 pr-1.5 text-[16px] leading-6 text-foreground placeholder:text-muted-foreground/65 focus:outline-none disabled:opacity-50 sm:text-[14.5px]"
						/>

						<button
							type="button"
							disabled={!canSendText}
							onMouseDown={(e) => {
								// 防止点击发送按钮导致 textarea 失焦引起键盘闪烁弹跳
								e.preventDefault();
							}}
							onTouchStart={(e) => {
								if (!canSendText) return;
								e.preventDefault();
								sendTouchHandledRef.current = true;
							}}
							onTouchEnd={(e) => {
								if (!sendTouchHandledRef.current) return;
								e.preventDefault();
								sendTouchHandledRef.current = false;
								void handleSubmit();
							}}
							onClick={() => {
								if (sendTouchHandledRef.current) {
									sendTouchHandledRef.current = false;
									return;
								}
								void handleSubmit();
							}}
							aria-label="发送消息"
							className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,color,opacity] active:scale-90 ${
								canSendText
									? "bg-primary text-primary-foreground shadow-sm"
									: "bg-border/65 text-muted-foreground/70 dark:bg-muted dark:text-muted-foreground/60"
							}`}
						>
							<FiArrowUp className="h-[18px] w-[18px] stroke-[2.5]" />
						</button>
					</div>

					{/* 向北自定义表情面板 */}
					{emojiOpen && (
						<div
							aria-label="向北表情面板"
							style={{ contain: "layout style paint" }}
							className="mt-2.5 overflow-hidden rounded-2xl border border-border/75 bg-card"
						>
							<div className="grid max-h-[212px] grid-cols-7 gap-1 overflow-y-auto p-2 scrollbar-hide sm:grid-cols-9">
								{EMOJI_ENTRIES.map(([code, name]) => (
									<button
										key={code}
										type="button"
										title={code}
										aria-label={code}
										onClick={() => insertEmoji(code)}
										className="flex aspect-square items-center justify-center rounded-xl transition-[transform,background-color] hover:bg-muted/80 active:scale-90"
									>
										<img
											src={`/emojis/${name}.png`}
											alt={code}
											width={30}
											height={30}
											loading="lazy"
											decoding="async"
											draggable={false}
											className="h-[30px] w-[30px] object-contain"
										/>
									</button>
								))}
							</div>
							<div className="flex items-center justify-between border-t border-border/60 bg-muted/35 px-3 py-1.5 text-[11.5px] text-muted-foreground">
								<span>向北表情 · {EMOJI_ENTRIES.length} 个</span>
								<button
									type="button"
									disabled={!text.length}
									onClick={backspaceEmojiOrChar}
									aria-label="删除上一个表情或字符"
									className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-medium text-foreground/80 transition-colors hover:bg-muted disabled:opacity-35"
								>
									<FiDelete className="h-3.5 w-3.5" />
									退格
								</button>
							</div>
						</div>
					)}
				</>
			)}
		</div>
	);
	}),
);

export default ChatComposer;
