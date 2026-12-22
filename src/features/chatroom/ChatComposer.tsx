import {
	forwardRef,
	memo,
	useCallback,
	useEffect,
	useImperativeHandle,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { FiArrowUp, FiImage, FiLock, FiSmile, FiX } from "react-icons/fi";
import EmojiText from "../../components/ui/EmojiText";
import { Button } from "../../components/ui/button";
import { EMOJI_MAP } from "../share/emojis";
import ChatEmojiPanel from "./ChatEmojiPanel";
import { formatQuotePreviewText } from "./storage";
import type {
	PublicChatRoomMessage,
	PublicChatRoomQuotedMessage,
} from "./types";

export interface ChatComposerHandle {
	dismissInput: () => void;
	focusInput: () => void;
	setKeyboardOpen: (open: boolean) => void;
	setHostInsetMode: (enabled: boolean) => void;
	setKeyboardShrink: (shrinkPx: number) => void;
	getClosedPadBottom: () => number;
}

interface ChatComposerProps {
	muted: boolean;
	disabled: boolean;
	replyTarget: PublicChatRoomMessage | null;
	keyboardHeight: number;
	supportsSeamlessPanelSwap?: boolean;
	onPanelHeightChange?: (activeHeight: number) => void;
	onClearReply: () => void;
	onBeforeFocus?: () => void;
	onSendText: (
		content: string,
		replyTo?: PublicChatRoomQuotedMessage | null,
	) => Promise<void>;
	onSendImage: (
		file: File,
		replyTo?: PublicChatRoomQuotedMessage | null,
	) => Promise<void>;
	onError: (message: string) => void;
}

const MAX_TEXT_LENGTH = 500;

/** 仅 iOS/iPadOS WKWebView 需要未获焦轻点时在 touchend 内走 focus({ preventScroll: true })，
 *  以阻止 WebKit 原生 scrollToRevealSelection 把整页与顶部横幅顶出视口；
 *  Android WebView 必须完全放行原生触摸链路，避免首次点击不弹软键盘。 */
function isIosTouchDevice(): boolean {
	if (typeof navigator === "undefined") return false;
	const ua = navigator.userAgent || "";
	return (
		/iPhone|iPad|iPod/i.test(ua) ||
		(/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
	);
}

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
			keyboardHeight,
			supportsSeamlessPanelSwap = false,
			onPanelHeightChange,
			onClearReply,
			onBeforeFocus,
			onSendText,
			onSendImage,
			onError,
		},
		ref,
	) {
		const [text, setText] = useState("");
		const [emojiOpen, setEmojiOpen] = useState(false);

		const containerRef = useRef<HTMLDivElement | null>(null);
		const textareaRef = useRef<HTMLTextAreaElement | null>(null);
		const fileInputRef = useRef<HTMLInputElement | null>(null);
		const sendBtnRef = useRef<HTMLButtonElement | null>(null);
		const focusResetTimerRef = useRef<number | null>(null);
		const emojiCloseTimerRef = useRef<number | null>(null);
		const emojiOpenCleanupRef = useRef<(() => void) | null>(null);
		const closedPadBRef = useRef<number>(10);
		const textareaTouchStartRef = useRef<{ x: number; y: number } | null>(null);
		const caretPosRef = useRef<number | null>(null);
		const lastSendAtRef = useRef<number>(0);
		const sendTouchActiveRef = useRef<boolean>(false);
		const emojiOpenRef = useRef<boolean>(false);
		emojiOpenRef.current = emojiOpen;
		const textRef = useRef<string>(text);
		textRef.current = text;

		const blocked = muted || disabled;
		const hasText = text.length > 0;
		const canSendText = !blocked && text.trim().length > 0;

		const cancelPendingEmojiOpen = useCallback(() => {
			if (emojiOpenCleanupRef.current) {
				emojiOpenCleanupRef.current();
				emojiOpenCleanupRef.current = null;
			}
		}, []);

		useImperativeHandle(
			ref,
			() => ({
				dismissInput() {
					cancelPendingEmojiOpen();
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
					cancelPendingEmojiOpen();
					onBeforeFocus?.();
					if (emojiOpenRef.current) {
						setEmojiOpen(false);
					}
					textareaRef.current?.focus({ preventScroll: true });
				},
				setKeyboardOpen(open: boolean) {
					const el = containerRef.current;
					if (!el) return;
					const nextVal = open ? "true" : "false";
					if (el.dataset.kbOpen !== nextVal) {
						el.dataset.kbOpen = nextVal;
					}
				},
				setHostInsetMode(enabled: boolean) {
					const el = containerRef.current;
					if (!el) return;
					if (enabled) {
						el.dataset.hostInset = "true";
						delete el.dataset.kbOpen;
						el.style.paddingBottom = "";
					} else {
						delete el.dataset.hostInset;
					}
				},
				setKeyboardShrink(shrinkPx: number) {
					const el = containerRef.current;
					if (!el || el.dataset.hostInset === "true") return;
					if (shrinkPx <= 0) {
						if (el.style.paddingBottom) {
							el.style.paddingBottom = "";
						}
						delete el.dataset.kbOpen;
						const measured = Number.parseFloat(
							window.getComputedStyle(el).paddingBottom,
						);
						if (Number.isFinite(measured) && measured >= 10) {
							closedPadBRef.current = measured;
						}
						return;
					}
					// 旧版 App（resizeToAvoidBottomInset: true）下随 WebView 真实缩放连续消化底部安全区，
					// 消除键盘落底最后 1 帧 +26px 上弹。
					if (closedPadBRef.current <= 10 && !el.style.paddingBottom) {
						const measured = Number.parseFloat(
							window.getComputedStyle(el).paddingBottom,
						);
						if (Number.isFinite(measured) && measured >= 10) {
							closedPadBRef.current = measured;
						}
					}
					const nextPad = Math.max(
						8,
						Math.round(closedPadBRef.current - shrinkPx),
					);
					const nextCss = `${nextPad}px`;
					if (el.style.paddingBottom !== nextCss) {
						el.style.paddingBottom = nextCss;
					}
				},
				getClosedPadBottom() {
					const el = containerRef.current;
					if (
						el &&
						el.dataset.hostInset !== "true" &&
						!el.style.paddingBottom &&
						el.dataset.kbOpen !== "true"
					) {
						const measured = Number.parseFloat(
							window.getComputedStyle(el).paddingBottom,
						);
						if (Number.isFinite(measured) && measured >= 10) {
							closedPadBRef.current = measured;
						}
					}
					return closedPadBRef.current;
				},
			}),
			[blocked, cancelPendingEmojiOpen, onBeforeFocus],
		);

		useEffect(() => {
			if (blocked) {
				cancelPendingEmojiOpen();
				if (emojiOpen) {
					setEmojiOpen(false);
				}
			}
		}, [blocked, cancelPendingEmojiOpen, emojiOpen]);

		useLayoutEffect(() => {
			const effectiveHeight =
				emojiOpen && !blocked
					? Math.max(212, Math.min(316, Math.round(keyboardHeight))) + 10
					: 0;
			onPanelHeightChange?.(effectiveHeight);
		}, [blocked, emojiOpen, keyboardHeight, onPanelHeightChange]);

		useEffect(() => {
			return () => {
				cancelPendingEmojiOpen();
				if (focusResetTimerRef.current !== null) {
					window.clearTimeout(focusResetTimerRef.current);
				}
				if (emojiCloseTimerRef.current !== null) {
					window.clearTimeout(emojiCloseTimerRef.current);
				}
			};
		}, [cancelPendingEmojiOpen]);

		const insertEmoji = useCallback(
			(code: string) => {
				if (blocked) return;
				const el = textareaRef.current;
				const isFocused = Boolean(el && document.activeElement === el);
				const prev = textRef.current;
				const start = isFocused
					? (el?.selectionStart ?? prev.length)
					: (caretPosRef.current ?? prev.length);
				const end = isFocused
					? (el?.selectionEnd ?? prev.length)
					: (caretPosRef.current ?? prev.length);
				const safeStart = Math.max(0, Math.min(start, prev.length));
				const safeEnd = Math.max(safeStart, Math.min(end, prev.length));
				const next = `${prev.slice(0, safeStart)}${code}${prev.slice(safeEnd)}`;
				if (next.length > MAX_TEXT_LENGTH) return;
				const caret = safeStart + code.length;
				textRef.current = next;
				caretPosRef.current = caret;
				setText(next);
				if (isFocused && el) {
					requestAnimationFrame(() => {
						if (document.activeElement === el) {
							el.setSelectionRange(caret, caret);
						}
					});
				}
			},
			[blocked],
		);

		const backspaceEmojiOrChar = useCallback(() => {
			const prev = textRef.current;
			if (!prev) return;
			const el = textareaRef.current;
			const isFocused = Boolean(el && document.activeElement === el);
			const pos = isFocused
				? (el?.selectionStart ?? prev.length)
				: (caretPosRef.current ?? prev.length);
			const endPos = isFocused ? (el?.selectionEnd ?? pos) : pos;
			const safeStart = Math.max(0, Math.min(pos, prev.length));
			const safeEnd = Math.max(safeStart, Math.min(endPos, prev.length));

			let next: string;
			let nextCaret: number;
			if (safeEnd > safeStart) {
				next = `${prev.slice(0, safeStart)}${prev.slice(safeEnd)}`;
				nextCaret = safeStart;
			} else if (safeStart === 0) {
				return;
			} else {
				const before = prev.slice(0, safeStart);
				const after = prev.slice(safeStart);
				const match = /\[[^\]\r\n]+\]$/.exec(before);
				if (
					match &&
					Object.prototype.hasOwnProperty.call(EMOJI_MAP, match[0])
				) {
					const cut = before.slice(0, before.length - match[0].length);
					next = `${cut}${after}`;
					nextCaret = cut.length;
				} else {
					const chars = Array.from(before);
					chars.pop();
					const cut = chars.join("");
					next = `${cut}${after}`;
					nextCaret = cut.length;
				}
			}

			textRef.current = next;
			caretPosRef.current = nextCaret;
			setText(next);
			if (isFocused && el) {
				requestAnimationFrame(() => {
					if (document.activeElement === el) {
						el.setSelectionRange(nextCaret, nextCaret);
					}
				});
			}
		}, []);

		const handleSubmit = useCallback(async () => {
			const trimmed = text.trim();
			if (!trimmed || blocked) return;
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
			try {
				await onSendText(trimmed, quotedSnapshot);
			} catch (err) {
				if ((err as { restoreDraft?: boolean } | null)?.restoreDraft) {
					setText((curr) => (curr ? curr : trimmed));
					caretPosRef.current = trimmed.length;
				}
				onError(err instanceof Error ? err.message : "发送失败，请稍后重试");
			}
		}, [blocked, onClearReply, onError, onSendText, replyTarget, text]);

		const handleImagePick = useCallback(
			async (event: React.ChangeEvent<HTMLInputElement>) => {
				const file = event.target.files?.[0];
				event.target.value = "";
				if (!file || blocked) return;

				const quotedSnapshot = toQuotedSnapshot(replyTarget);
				setEmojiOpen(false);
				if (replyTarget) {
					onClearReply();
				}
				try {
					await onSendImage(file, quotedSnapshot);
				} catch (err) {
					onError(
						err instanceof Error ? err.message : "图片发送失败，请稍后重试",
					);
				}
			},
			[blocked, onClearReply, onError, onSendImage, replyTarget],
		);

		const closeEmojiSmoothlyForKeyboard = useCallback(() => {
			if (!emojiOpenRef.current) return;
			if (!supportsSeamlessPanelSwap) {
				setEmojiOpen(false);
				return;
			}
			// 宿主提供 keyboardInset 时，保持表情面板占位直到键盘滑上来完全覆盖后再隐式收起，
			// 配合根容器 max(0, kbInset - panelOverlap)，实现微信/Telegram 级零上下跳闪切换。
			if (emojiCloseTimerRef.current !== null) {
				window.clearTimeout(emojiCloseTimerRef.current);
			}
			emojiCloseTimerRef.current = window.setTimeout(() => {
				emojiCloseTimerRef.current = null;
				setEmojiOpen(false);
			}, 260);
		}, [supportsSeamlessPanelSwap]);

		const toggleEmojiPanel = useCallback(() => {
			if (blocked) return;
			if (emojiCloseTimerRef.current !== null) {
				window.clearTimeout(emojiCloseTimerRef.current);
				emojiCloseTimerRef.current = null;
			}
			// 若上次正在等待旧版键盘回落后再展开表情，再次点击视为取消展开
			if (emojiOpenCleanupRef.current) {
				cancelPendingEmojiOpen();
				return;
			}
			const next = !emojiOpenRef.current;
			if (next) {
				const el = textareaRef.current;
				const wasFocused = Boolean(el && document.activeElement === el);
				if (el) {
					caretPosRef.current = el.selectionStart ?? el.value.length;
					el.blur();
				}
				// 旧版 App / 外部浏览器在键盘展开态时窗口已被压扁，先等键盘回落再展开表情面板，
				// 避免在半屏窗口内硬塞面板导致“先顶飞再摔落”的剧烈晃动；
				// 新版 App 支持无缝互换（supportsSeamlessPanelSwap），直接 0ms 同步切换。
				if (wasFocused && !supportsSeamlessPanelSwap) {
					const startHeight = window.innerHeight;
					let done = false;
					const finish = () => {
						if (done) return;
						done = true;
						cleanup();
						emojiOpenCleanupRef.current = null;
						setEmojiOpen(true);
					};
					const onResize = () => {
						if (window.innerHeight >= startHeight + 140) {
							finish();
						}
					};
					const timer = window.setTimeout(finish, 180);
					const cleanup = () => {
						window.clearTimeout(timer);
						window.removeEventListener("resize", onResize);
					};
					emojiOpenCleanupRef.current = cleanup;
					window.addEventListener("resize", onResize, { passive: true });
					return;
				}
				setEmojiOpen(true);
			} else {
				onBeforeFocus?.();
				textareaRef.current?.focus({ preventScroll: true });
				closeEmojiSmoothlyForKeyboard();
			}
		}, [
			blocked,
			cancelPendingEmojiOpen,
			closeEmojiSmoothlyForKeyboard,
			onBeforeFocus,
			supportsSeamlessPanelSwap,
		]);

		const handleCapsuleClick = useCallback(
			(event: React.MouseEvent<HTMLDivElement>) => {
				if (blocked) return;
				const target = event.target as HTMLElement | null;
				if (target?.closest("button, textarea")) return;
				onBeforeFocus?.();
				textareaRef.current?.focus({ preventScroll: true });
			},
			[blocked, onBeforeFocus],
		);

		return (
			<div
				ref={containerRef}
				className="chatroom-composer shrink-0 border-t border-border/60 bg-card px-3 pt-2 sm:px-4 dark:bg-background"
			>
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
							onChange={(e) => void handleImagePick(e)}
							className="hidden"
						/>

						{/* 引用回复预览条 */}
						{replyTarget && (
							<div className="mb-2 flex min-w-0 max-w-full items-center gap-2 overflow-hidden rounded-xl border border-border/70 bg-muted/60 px-3 py-1.5 text-xs leading-5">
								<span className="h-4 w-0.5 shrink-0 rounded-full bg-primary" />
								<div className="flex min-w-0 flex-1 items-center overflow-hidden">
									<span className="max-w-[45%] shrink-0 truncate font-semibold text-foreground/85">
										回复 {replyTarget.senderNickname}
									</span>
									<span className="shrink-0 font-semibold text-foreground/85">
										：
									</span>
									<span className="min-w-0 flex-1 truncate text-muted-foreground">
										{replyTarget.type === "image" ? (
											"[图片]"
										) : (
											<EmojiText
												text={formatQuotePreviewText(replyTarget.content)}
											/>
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
								<Button
									type="button"
									variant="ghost"
									size="icon"
									onClick={onClearReply}
									aria-label="取消引用"
									className="h-6 w-6 shrink-0 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-3.5"
								>
									<FiX />
								</Button>
							</div>
						)}

						{/* 现代一体胶囊输入栏 */}
						<div
							onClick={handleCapsuleClick}
							className="flex min-w-0 max-w-full items-end gap-1.5 rounded-[24px] border border-border/75 bg-muted/70 p-1.5 pl-2 transition-colors focus-within:border-primary/60 dark:bg-card"
						>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								disabled={blocked}
								onMouseDown={(e) => e.preventDefault()}
								onClick={toggleEmojiPanel}
								aria-label={emojiOpen ? "收起表情面板" : "打开表情面板"}
								aria-expanded={emojiOpen}
								className={`h-9 w-9 shrink-0 rounded-full transition-colors active:scale-95 disabled:opacity-40 [&_svg]:size-[18px] ${
									emojiOpen
										? "bg-primary/15 text-primary hover:bg-primary/20 hover:text-primary"
										: "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
								}`}
							>
								{emojiOpen ? <FiX /> : <FiSmile />}
							</Button>

							<Button
								type="button"
								variant="ghost"
								size="icon"
								disabled={blocked}
								onClick={() => fileInputRef.current?.click()}
								aria-label="发送图片"
								className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:bg-muted/80 hover:text-foreground active:scale-95 disabled:opacity-40 [&_svg]:size-[18px]"
							>
								<FiImage />
							</Button>

							{/* CSS Grid 零回流自动撑高输入框：完全放行原生点击与 IME 唤起链路 */}
							<div
								data-replicated-value={text}
								className="chatroom-autogrow min-w-0 flex-1 text-[16px] sm:text-[14.5px]"
							>
								<textarea
									ref={textareaRef}
									rows={1}
									value={text}
									maxLength={MAX_TEXT_LENGTH}
									disabled={blocked}
									placeholder={
										replyTarget
											? `回复 ${replyTarget.senderNickname}…`
											: "聊点什么…"
									}
									onTouchStart={(e) => {
										if (!isIosTouchDevice()) return;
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
										if (!isIosTouchDevice()) return;
										const start = textareaTouchStartRef.current;
										textareaTouchStartRef.current = null;
										const el = textareaRef.current;
										if (
											!start ||
											blocked ||
											!el ||
											document.activeElement === el
										) {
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
										// iOS 15.5+ 下 preventScroll 仅对程序化 focus 生效，原生点击会触发 scrollToReveal
										// 把顶部在线人数横幅顶出屏幕并引起剧烈晃动；未获焦轻点时在同手势内改走
										// focus({ preventScroll: true })，已获焦则完全放行原生选字与光标。
										e.preventDefault();
										onBeforeFocus?.();
										el.focus({ preventScroll: true });
										const targetCaret = caretPosRef.current ?? el.value.length;
										const clamped = Math.max(
											0,
											Math.min(targetCaret, el.value.length),
										);
										if (el.value.length > 0) {
											el.setSelectionRange(clamped, clamped);
										}
									}}
									onTouchCancel={() => {
										textareaTouchStartRef.current = null;
									}}
									onBlur={(e) => {
										caretPosRef.current =
											e.target.selectionStart ?? e.target.value.length;
									}}
									onFocus={() => {
										cancelPendingEmojiOpen();
										onBeforeFocus?.();
										closeEmojiSmoothlyForKeyboard();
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
										}, 60);
									}}
									onChange={(e) => {
										const val = e.target.value;
										caretPosRef.current = e.target.selectionStart ?? val.length;
										setText(val);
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
									className="w-full min-w-0 resize-none break-words [overflow-wrap:anywhere] bg-transparent text-foreground placeholder:text-muted-foreground/65 focus:outline-none disabled:opacity-50"
								/>
							</div>

							<button
								ref={sendBtnRef}
								type="button"
								disabled={!canSendText}
								onMouseDown={(e) => {
									// 防止点击发送按钮导致 textarea 失焦引起键盘闪烁
									e.preventDefault();
								}}
								onTouchStart={(e) => {
									if (!canSendText) return;
									e.preventDefault();
									sendTouchActiveRef.current = true;
								}}
								onTouchCancel={() => {
									sendTouchActiveRef.current = false;
								}}
								onTouchEnd={(e) => {
									if (!sendTouchActiveRef.current) return;
									sendTouchActiveRef.current = false;
									e.preventDefault();
									const touch = e.changedTouches[0];
									const rect = sendBtnRef.current?.getBoundingClientRect();
									if (
										touch &&
										rect &&
										(touch.clientX < rect.left - 12 ||
											touch.clientX > rect.right + 12 ||
											touch.clientY < rect.top - 12 ||
											touch.clientY > rect.bottom + 12)
									) {
										return;
									}
									void handleSubmit();
								}}
								onClick={() => {
									if (sendTouchActiveRef.current) {
										sendTouchActiveRef.current = false;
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

						{/* 独立 memo 表情面板：首次打开后保留挂载复用，零重建、零解码冻帧 */}
						<ChatEmojiPanel
							open={emojiOpen}
							hasText={hasText}
							panelHeight={keyboardHeight}
							onSelect={insertEmoji}
							onBackspace={backspaceEmojiOrChar}
						/>
					</>
				)}
			</div>
		);
	}),
);

export default ChatComposer;
