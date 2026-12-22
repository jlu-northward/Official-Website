import { memo, useCallback, useRef, useState } from "react";
import {
	FiArrowUp,
	FiDelete,
	FiImage,
	FiLoader,
	FiLock,
	FiSmile,
	FiX,
} from "react-icons/fi";
import { EMOJI_MAP } from "../share/emojis";
import { uploadChatRoomImage } from "./api";
import type { ChatRoomMessageType } from "./types";

interface ChatComposerProps {
	muted: boolean;
	disabled: boolean;
	onSend: (
		type: ChatRoomMessageType,
		content: string,
		previewContent?: string,
	) => Promise<void>;
	onError: (message: string) => void;
}

const MAX_TEXT_LENGTH = 500;
const EMOJI_ENTRIES = Object.entries(EMOJI_MAP);

const ChatComposer = memo(function ChatComposer({
	muted,
	disabled,
	onSend,
	onError,
}: ChatComposerProps) {
	const [text, setText] = useState("");
	const [sending, setSending] = useState(false);
	const [uploadingImage, setUploadingImage] = useState(false);
	const [emojiOpen, setEmojiOpen] = useState(false);

	const textareaRef = useRef<HTMLTextAreaElement | null>(null);
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	const blocked = muted || disabled;
	const canSendText =
		!blocked && !sending && !uploadingImage && text.trim().length > 0;

	const resizeTextarea = useCallback((el: HTMLTextAreaElement | null) => {
		if (!el) return;
		el.style.height = "auto";
		el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
	}, []);

	const insertEmoji = useCallback(
		(code: string) => {
			if (blocked) return;
			const el = textareaRef.current;
			setText((prev) => {
				const start = el?.selectionStart ?? prev.length;
				const end = el?.selectionEnd ?? prev.length;
				const next = `${prev.slice(0, start)}${code}${prev.slice(end)}`;
				if (next.length > MAX_TEXT_LENGTH) return prev;
				const caret = start + code.length;
				requestAnimationFrame(() => {
					if (!el) return;
					el.setSelectionRange(caret, caret);
					resizeTextarea(el);
				});
				return next;
			});
		},
		[blocked, resizeTextarea],
	);

	const backspaceEmojiOrChar = useCallback(() => {
		setText((prev) => {
			if (!prev) return prev;
			const match = /\[[^\]\r\n]+\]$/.exec(prev);
			const next =
				match && Object.prototype.hasOwnProperty.call(EMOJI_MAP, match[0])
					? prev.slice(0, prev.length - match[0].length)
					: prev.slice(0, -1);
			requestAnimationFrame(() => resizeTextarea(textareaRef.current));
			return next;
		});
	}, [resizeTextarea]);

	const handleSubmit = async () => {
		const trimmed = text.trim();
		if (!trimmed || blocked || sending) return;
		if (trimmed.length > MAX_TEXT_LENGTH) {
			onError(`单条消息不能超过 ${MAX_TEXT_LENGTH} 字`);
			return;
		}
		setSending(true);
		setEmojiOpen(false);
		setText("");
		if (textareaRef.current) {
			textareaRef.current.style.height = "auto";
		}
		try {
			await onSend("text", trimmed);
		} catch (err) {
			if ((err as { restoreDraft?: boolean } | null)?.restoreDraft) {
				setText(trimmed);
				requestAnimationFrame(() => resizeTextarea(textareaRef.current));
			}
			onError(err instanceof Error ? err.message : "发送失败，请稍后重试");
		} finally {
			setSending(false);
		}
	};

	const handleImagePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file || blocked || uploadingImage) return;

		setEmojiOpen(false);
		setUploadingImage(true);
		const localPreview = URL.createObjectURL(file);
		try {
			const uploaded = await uploadChatRoomImage(file);
			const target = uploaded[0];
			if (!target?.objectKey) {
				throw new Error("图片上传失败，请稍后重试");
			}
			await onSend("image", target.objectKey, target.url || localPreview);
		} catch (err) {
			onError(err instanceof Error ? err.message : "图片发送失败，请稍后重试");
		} finally {
			URL.revokeObjectURL(localPreview);
			setUploadingImage(false);
		}
	};

	const toggleEmojiPanel = () => {
		if (blocked) return;
		setEmojiOpen((open) => {
			const next = !open;
			if (next) {
				textareaRef.current?.blur();
			} else {
				requestAnimationFrame(() => textareaRef.current?.focus());
			}
			return next;
		});
	};

	return (
		<div className="shrink-0 border-t border-border/60 bg-background/90 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl sm:px-4">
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

					{/* 现代一体胶囊输入栏 */}
					<div className="flex items-end gap-1.5 rounded-[24px] border border-border/80 bg-card/95 p-1.5 pl-2 shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] focus-within:border-primary/50 focus-within:shadow-[0_2px_16px_rgba(0,0,0,0.06)] focus-within:ring-2 focus-within:ring-primary/15 dark:bg-card/85">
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
							placeholder="聊点什么…"
							onFocus={() => setEmojiOpen(false)}
							onChange={(e) => {
								setText(e.target.value);
								resizeTextarea(e.target);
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
							className="max-h-[108px] min-h-[36px] flex-1 resize-none bg-transparent py-1.5 pl-1 pr-1.5 text-[14.5px] leading-6 text-foreground placeholder:text-muted-foreground/65 focus:outline-none disabled:opacity-50"
						/>

						<button
							type="button"
							disabled={!canSendText}
							onClick={() => void handleSubmit()}
							aria-label="发送消息"
							className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,color,opacity] active:scale-90 ${
								canSendText
									? "bg-primary text-primary-foreground shadow-sm"
									: "bg-muted text-muted-foreground/60"
							}`}
						>
							{sending ? (
								<FiLoader className="h-4 w-4 animate-spin" />
							) : (
								<FiArrowUp className="h-[18px] w-[18px] stroke-[2.5]" />
							)}
						</button>
					</div>

					{/* 向北自定义表情面板 */}
					{emojiOpen && (
						<div
							aria-label="向北表情面板"
							className="mt-2.5 overflow-hidden rounded-2xl border border-border/75 bg-card/95 shadow-sm"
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
});

export default ChatComposer;
