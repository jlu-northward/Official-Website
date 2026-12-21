import {
	memo,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import {
	FiEdit2,
	FiMessageCircle,
	FiSmile,
	FiStar,
	FiTrash2,
} from "react-icons/fi";
import { MdKeyboard, MdThumbUp, MdThumbUpOffAlt } from "react-icons/md";
import EmojiText from "../../components/ui/EmojiText";
import ImagePreview from "../../components/ui/ImagePreview";
import PublishTime from "../../components/ui/PublishTime";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { cn } from "../../lib/utils";
import { EMOJI_MAP } from "../share/emojis";
import UserProfileLink from "../user-profile";
import { currentSession } from "../web-auth";
import { peekRatingCache, request } from "./api";
import { buildCommentBody } from "./comment-form";
import { ratingCopy, ratingImages, scoreOptions } from "./content";
import { type Comment, type CursorPage, type Upload } from "./types";
import {
	Cover,
	ErrorMessage,
	ImagesInput,
	Loading,
	Modal,
	Stars,
	useInfiniteLoad,
} from "./ui";

export interface ComposeTarget {
	editing?: Comment;
	reply?: Comment;
	score?: number;
}

const useIsomorphicLayoutEffect =
	typeof document !== "undefined" ? useLayoutEffect : useEffect;

// 仅在当前网页会话暂存，不落盘；按登录会话、评分对象和回复/编辑目标隔离。
const composerDrafts = new Map<
	string,
	{ content: string; score: number; anonymous: boolean; images: Upload[] }
>();

// 与 App 端 AnonymousGlyphPainter 一致的匿名图标：开启时主题色并划入带底色切口的斜线。
function AnonymousGlyph({ active }: { active: boolean }) {
	return (
		<svg
			viewBox="0 0 22 22"
			aria-hidden="true"
			className="rate-anon-glyph block h-[22px] w-[22px] shrink-0"
			data-active={active ? "true" : "false"}
			fill="none"
		>
			<circle
				cx="11"
				cy="11"
				r="8.2"
				stroke="currentColor"
				strokeWidth="1.65"
				strokeLinecap="round"
				strokeLinejoin="round"
				className="rate-anon-outer"
			/>
			<circle
				cx="11"
				cy="8.15"
				r="2.5"
				stroke="currentColor"
				strokeWidth="1.65"
				strokeLinecap="round"
				strokeLinejoin="round"
				className="rate-anon-identity"
			/>
			<path
				d="M5.7 16.8 C6.3 13.8 8.1 12.8 11 12.8 C13.9 12.8 15.7 13.8 16.3 16.8"
				stroke="currentColor"
				strokeWidth="1.65"
				strokeLinecap="round"
				strokeLinejoin="round"
				className="rate-anon-identity"
			/>
			<path
				d="M4.1 3.9 L17.9 18.1"
				pathLength={1}
				stroke="hsl(var(--card))"
				strokeWidth="4.1"
				strokeLinecap="round"
				className="rate-anon-slash"
			/>
			<path
				d="M4.1 3.9 L17.9 18.1"
				pathLength={1}
				stroke="currentColor"
				strokeWidth="1.85"
				strokeLinecap="round"
				className="rate-anon-slash"
			/>
		</svg>
	);
}

// 评论工具栏里的匿名开关：对齐 App 端 AnonymousChip，无边框背景且切换不抢占输入焦点。
function AnonymousChip({
	anonymous,
	disabled = false,
	onPointerDown,
	onMouseDown,
	onToggle,
}: {
	anonymous: boolean;
	disabled?: boolean;
	onPointerDown?: React.PointerEventHandler<HTMLButtonElement>;
	onMouseDown?: React.MouseEventHandler<HTMLButtonElement>;
	onToggle(): void;
}) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={anonymous}
			aria-label={anonymous ? "已开启匿名评论" : "开启匿名评论"}
			disabled={disabled}
			onPointerDown={onPointerDown}
			onMouseDown={onMouseDown}
			onClick={onToggle}
			className={cn(
				"rate-anon-chip inline-flex h-9 shrink-0 select-none items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 text-[14px] font-medium leading-none transition-[transform,color] duration-200 ease-out active:scale-[0.94] disabled:pointer-events-none disabled:opacity-50",
				anonymous
					? "text-primary"
					: "text-muted-foreground hover:text-foreground",
			)}
		>
			<AnonymousGlyph active={anonymous} />
			<span className="leading-none">{anonymous ? "已匿名" : "未匿名"}</span>
		</button>
	);
}

export function Composer({
	subjectId,
	subjectTitle,
	subjectCover,
	target,
	onClose,
	onSaved,
}: {
	subjectId: number;
	subjectTitle?: string;
	subjectCover?: string | null;
	target: ComposeTarget;
	onClose(): void;
	onSaved(): void;
}) {
	const editing = target.editing;
	const reply = target.reply;
	const isReply = Boolean(reply || editing?.parentId);
	const draftKey = `${typeof window === "undefined" ? 0 : currentSession()}:${subjectId}:${editing ? `edit-${editing.rateId}` : reply ? `reply-${reply.rateId}` : "new"}`;
	const [draft] = useState(() => composerDrafts.get(draftKey));
	const sent = useRef(false);
	const [score, setScore] = useState(
		draft?.score ?? editing?.score ?? target.score ?? 0,
	);
	const [content, setContent] = useState(
		draft?.content ?? editing?.content ?? "",
	);
	const [anonymous, setAnonymous] = useState(
		draft?.anonymous ?? editing?.is_anonymous === 1,
	);
	const [images, setImages] = useState<Upload[]>(
		draft?.images ??
			(editing?.image_url || []).map((url) => ({ objectKey: url, url })),
	);
	useEffect(() => {
		if (!sent.current && typeof window !== "undefined")
			composerDrafts.set(draftKey, { content, score, anonymous, images });
	}, [draftKey, content, score, anonymous, images]);
	const [busy, setBusy] = useState(false);
	const [uploading, setUploading] = useState(false);
	const [error, setError] = useState("");
	const [emojiOpen, setEmojiOpen] = useState(false);
	const sheetRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLTextAreaElement>(null);
	const selection = useRef({ start: content.length, end: content.length });
	const inputFocusedOnPress = useRef(false);
	const closing = useRef(false);
	const replyName = reply
		? reply.is_anonymous
			? "匿名同学"
			: reply.authorName || "同学"
		: editing?.reply_to_anonymous
			? "匿名同学"
			: editing?.replyToName || "同学";
	const canSend =
		!busy &&
		!uploading &&
		(isReply || score > 0) &&
		Boolean(content.trim() || images.length);
	const sheetTitle = editing
		? "编辑评价"
		: reply
			? `回复 ${reply.is_anonymous ? "匿名同学" : reply.authorName || "同学"}`
			: "写下你的评价";

	const dismiss = useCallback(() => {
		if (busy || uploading || closing.current) return;
		closing.current = true;
		const sheet = sheetRef.current;
		if (
			sheet &&
			document.activeElement instanceof HTMLElement &&
			sheet.contains(document.activeElement)
		) {
			document.activeElement.blur();
		}
		onClose();
	}, [busy, uploading, onClose]);

	// 在点击手势触发的同步挂载帧内聚焦输入框，直接拉起移动端软键盘。
	useIsomorphicLayoutEffect(() => {
		const el = inputRef.current;
		if (!el) return;
		el.focus({ preventScroll: true });
		const end = el.value.length;
		if (end > 0) el.setSelectionRange(end, end);
	}, []);

	// 仅在独立移动浏览器（非 App WebView）下同步 visualViewport 键盘偏移，避免与 Flutter Scaffold 缩放打架导致弹跳。
	useIsomorphicLayoutEffect(() => {
		if (typeof window === "undefined") return;
		const sheet = sheetRef.current;
		const vv = window.visualViewport;
		const inAppWebView =
			document.documentElement.hasAttribute("data-embedded") ||
			"flutter_inappwebview" in window ||
			"northwardCapabilities" in window;
		if (!sheet || !vv || inAppWebView) return;
		let baselineHeight = Math.max(window.innerHeight, vv.height);
		let rafId = 0;
		let lastOffset = -1;
		let lastVh = -1;

		const sync = () => {
			rafId = 0;
			const layoutHeight = window.innerHeight;
			const visualHeight = Math.round(vv.height);
			if (layoutHeight > baselineHeight) baselineHeight = layoutHeight;
			if (visualHeight > baselineHeight) baselineHeight = visualHeight;

			const layoutResized = baselineHeight - layoutHeight > 80;
			const offset = layoutResized
				? 0
				: Math.max(0, Math.round(layoutHeight - vv.height - vv.offsetTop));

			if (offset !== lastOffset) {
				lastOffset = offset;
				sheet.style.setProperty("--rate-keyboard-offset", `${offset}px`);
			}
			if (visualHeight !== lastVh) {
				lastVh = visualHeight;
				sheet.style.setProperty("--rate-visual-vh", `${visualHeight}px`);
			}
		};

		const scheduleSync = () => {
			if (!rafId) rafId = requestAnimationFrame(sync);
		};
		const resetBaseline = () => {
			baselineHeight = Math.max(window.innerHeight, vv.height);
			scheduleSync();
		};

		sync();
		vv.addEventListener("resize", scheduleSync);
		vv.addEventListener("scroll", scheduleSync);
		window.addEventListener("orientationchange", resetBaseline);
		return () => {
			if (rafId) cancelAnimationFrame(rafId);
			vv.removeEventListener("resize", scheduleSync);
			vv.removeEventListener("scroll", scheduleSync);
			window.removeEventListener("orientationchange", resetBaseline);
		};
	}, []);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				dismiss();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [dismiss]);

	function captureInputFocus() {
		inputFocusedOnPress.current = document.activeElement === inputRef.current;
	}

	function restoreInputFocusIfNeeded() {
		const el = inputRef.current;
		if (
			inputFocusedOnPress.current &&
			el &&
			!emojiOpen &&
			document.activeElement !== el
		) {
			el.focus({ preventScroll: true });
			const { start, end } = selection.current;
			el.setSelectionRange(start, end);
		}
		inputFocusedOnPress.current = false;
	}

	function insertEmoji(code: string) {
		const { start, end } = selection.current;
		if (content.length - (end - start) + code.length > 500) return;
		const next = content.slice(0, start) + code + content.slice(end);
		const caret = start + code.length;
		selection.current = { start: caret, end: caret };
		setContent(next);
		requestAnimationFrame(() => {
			const el = inputRef.current;
			if (el && document.activeElement === el) {
				el.setSelectionRange(caret, caret);
			}
		});
	}

	const submitting = useRef(false);
	async function submit(event: React.FormEvent) {
		event.preventDefault();
		if (submitting.current || uploading) return;
		if (!isReply && !score) {
			setError("请先点亮星星打分");
			return;
		}
		if (!content.trim() && !images.length) {
			setError("请写下体验或添加图片");
			return;
		}
		submitting.current = true;
		setBusy(true);
		setError("");
		const body = buildCommentBody({
			content,
			score,
			anonymous,
			images,
			editing,
			isReply,
		});
		try {
			if (editing)
				await request(
					`rate/comments/${editing.parentId ? 2 : 1}/${editing.rateId}`,
					body,
					"PUT",
				);
			else if (reply)
				await request(`rate/comments/${reply.rateId}/replies`, body, "POST");
			else await request("rate/submit", { ...body, subjectId }, "POST");
			sent.current = true;
			composerDrafts.delete(draftKey);
			onSaved();
		} catch (e) {
			setError((e as Error).message);
		} finally {
			submitting.current = false;
			setBusy(false);
		}
	}

	return (
		<div className="rate-composer-overlay fixed inset-0 z-50">
			<div
				className="rate-composer-backdrop fixed inset-0"
				aria-hidden="true"
				onClick={dismiss}
			/>
			<div
				ref={sheetRef}
				role="dialog"
				aria-modal="true"
				aria-label={sheetTitle}
				className="rate-dialog rate-composer-sheet"
			>
				<form className="space-y-2.5" onSubmit={submit}>
				{/* Sheet Handle Indicator */}
				<div className="mx-auto h-1 w-9 rounded-full bg-border" />

				{subjectTitle && !isReply && (
					<div className="flex items-center gap-2.5 rounded-xl bg-muted/60 px-2.5 py-2">
						<Cover
							src={subjectCover}
							title={subjectTitle}
							className="h-8 w-8 rounded-lg"
						/>
						<div className="min-w-0">
							<small className="block text-[10.5px] leading-tight text-muted-foreground">
								正在评价
							</small>
							<strong className="block truncate text-[13.5px] font-semibold leading-snug text-foreground">
								{subjectTitle}
							</strong>
						</div>
					</div>
				)}

				{!isReply && (
					<div
						className="flex items-center justify-center gap-1.5"
						aria-label="选择评分"
					>
						{scoreOptions.map((option) => {
							const lit = score >= option.score;
							const selected = score === option.score;
							return (
								<button
									key={option.score}
									type="button"
									disabled={busy}
									aria-label={`${option.score}分`}
									aria-pressed={selected}
									onPointerDown={captureInputFocus}
									onMouseDown={(event) => event.preventDefault()}
									onClick={() => {
										setScore(option.score);
										restoreInputFocusIfNeeded();
									}}
									className={cn(
										"flex min-h-[52px] w-12 flex-col items-center justify-center gap-0.5 rounded-xl transition-all active:scale-90",
										selected
											? "bg-amber-500/12 ring-1 ring-amber-500/30"
											: "hover:bg-muted/60",
									)}
								>
									<FiStar
										aria-hidden="true"
										className={cn(
											"h-6 w-6 stroke-[1.5]",
											lit
												? "fill-amber-500 text-amber-500"
												: "text-muted-foreground/45",
										)}
									/>
									<small
										className={cn(
											"text-[11px]",
											selected
												? "font-semibold text-foreground"
												: "text-muted-foreground",
										)}
									>
										{option.label}
									</small>
								</button>
							);
						})}
					</div>
				)}

				<div className="relative rounded-2xl border border-border/70 bg-muted/50 transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20">
					<textarea
						ref={inputRef}
						onPointerDown={() => setEmojiOpen(false)}
						onFocus={() => setEmojiOpen(false)}
						onSelect={(event) => {
							selection.current = {
								start: event.currentTarget.selectionStart,
								end: event.currentTarget.selectionEnd,
							};
						}}
						aria-label="评价内容"
						placeholder={
							isReply ? `回复 ${replyName}：` : "良言结善缘，恶语伤人心"
						}
						enterKeyHint="enter"
						value={content}
						onChange={(event) => {
							setContent(event.target.value);
							selection.current = {
								start: event.currentTarget.selectionStart,
								end: event.currentTarget.selectionEnd,
							};
						}}
						maxLength={500}
						rows={3}
						disabled={busy}
						className="max-h-[144px] min-h-[84px] w-full resize-none rounded-2xl bg-transparent px-3.5 pb-6 pt-2.5 text-base leading-relaxed text-foreground outline-none placeholder:text-muted-foreground sm:text-[15px]"
					/>
					<p className="pointer-events-none absolute bottom-1.5 right-3 text-[11px] tabular-nums text-muted-foreground">
						{content.length}/500
					</p>
				</div>

				<ImagesInput
					images={images}
					onChange={setImages}
					disabled={busy}
					onBusy={setUploading}
					toolbar={(picker) => (
						<div className="rate-composer-toolbar flex items-center justify-between gap-2 pt-0.5">
							<div className="scrollbar-hide -ml-1.5 flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
								<button
									type="button"
									className={cn(
										"inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors active:scale-95",
										emojiOpen
											? "bg-primary/15 text-primary"
											: "text-primary hover:bg-primary/10",
									)}
									aria-label={emojiOpen ? "切换键盘" : "表情"}
									aria-expanded={emojiOpen}
									disabled={busy}
									onMouseDown={(event) => event.preventDefault()}
									onClick={() => {
										if (emojiOpen) {
											setEmojiOpen(false);
											const el = inputRef.current;
											if (el) {
												el.focus({ preventScroll: true });
												const { start, end } = selection.current;
												el.setSelectionRange(start, end);
											}
										} else {
											inputRef.current?.blur();
											setEmojiOpen(true);
										}
									}}
								>
									{emojiOpen ? (
										<MdKeyboard className="block h-[22px] w-[22px] shrink-0" />
									) : (
										<FiSmile className="block h-5 w-5 shrink-0" />
									)}
								</button>
								{picker}
								<AnonymousChip
									anonymous={anonymous}
									disabled={busy}
									onPointerDown={captureInputFocus}
									onMouseDown={(event) => event.preventDefault()}
									onToggle={() => {
										setAnonymous((value) => !value);
										restoreInputFocusIfNeeded();
									}}
								/>
							</div>
							<Button
								type="submit"
								size="sm"
								disabled={!canSend}
								className="h-9 shrink-0 rounded-full px-5 text-sm font-semibold"
							>
								{busy ? "发送中…" : editing ? "保存修改" : "发送"}
							</Button>
						</div>
					)}
				/>

				{error && <ErrorMessage error={error} />}

				{emojiOpen && (
					<div
						className="rate-composer-emojis grid max-h-[210px] grid-cols-7 gap-1 overflow-y-auto rounded-xl border border-border/60 bg-muted/35 p-2"
						aria-label="选择表情"
					>
						{Object.keys(EMOJI_MAP).map((code) => (
							<button
								type="button"
								key={code}
								aria-label={code}
								disabled={busy}
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => insertEmoji(code)}
								className="grid h-11 place-items-center rounded-lg transition-colors hover:bg-muted active:scale-90"
							>
								<EmojiText text={code} />
							</button>
						))}
					</div>
				)}
			</form>
			</div>
		</div>
	);
}

export const CommentCard = memo(function CommentCard({
	comment,
	onReply,
	onEdit,
	onChanged,
	readOnly = false,
	compact = false,
	hidePreview = false,
	highlighted = false,
	onViewReplies,
}: {
	comment: Comment;
	onReply(comment: Comment): void;
	onEdit(comment: Comment): void;
	onChanged(): void;
	readOnly?: boolean;
	compact?: boolean;
	hidePreview?: boolean;
	highlighted?: boolean;
	onViewReplies?(comment: Comment): void;
}) {
	const [liked, setLiked] = useState(comment.liked);
	const [count, setCount] = useState(comment.likeCount || 0);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [remove, setRemove] = useState(false);
	const inFlight = useRef(false);

	useEffect(() => {
		setLiked(comment.liked);
		setCount(comment.likeCount || 0);
	}, [comment.liked, comment.likeCount]);

	async function like() {
		if (inFlight.current) return;
		inFlight.current = true;
		setBusy(true);
		setError("");
		try {
			const next = await request<{ liked: boolean; likeCount: number }>(
				`rate/comments/${comment.parentId ? 2 : 1}/${comment.rateId}/like`,
				{},
				liked ? "DELETE" : "POST",
			);
			setLiked(next.liked);
			setCount(next.likeCount);
		} catch (e) {
			setError((e as Error).message);
		} finally {
			inFlight.current = false;
			setBusy(false);
		}
	}

	async function deleteComment() {
		if (inFlight.current) return;
		inFlight.current = true;
		setBusy(true);
		setError("");
		try {
			await request(`rate/comments/${comment.rateId}`, {}, "DELETE");
			setRemove(false);
			onChanged();
		} catch (e) {
			setError((e as Error).message);
		} finally {
			inFlight.current = false;
			setBusy(false);
		}
	}

	const name = comment.is_anonymous
		? "匿名同学"
		: comment.authorName || "向北同学";
	// 与原生页一致：匿名根评分与实名回复不能通过分数关联。
	const displayScore =
		comment.show_rate_badge === false
			? null
			: (comment.user_score ?? comment.score);

	return (
		<article
			className={cn(
				"flex gap-3 border-b border-border/50 py-4 last:border-b-0",
				compact && "py-3",
			)}
		>
			<UserProfileLink
				className="shrink-0 self-start rounded-full transition-transform active:scale-95"
				uid={comment.is_anonymous ? null : comment.userId}
				name={name}
			>
				<Cover
					src={comment.is_anonymous ? null : comment.authorAvatar}
					fallbackSrc={
						comment.is_anonymous
							? ratingImages.anonymousAvatar
							: ratingImages.defaultAvatar
					}
					title={name}
					className="h-9 w-9 rounded-full ring-1 ring-border/60"
				/>
			</UserProfileLink>

			<div
				className="min-w-0 flex-1"
				onClick={(event) => {
					if (
						readOnly ||
						!(event.target instanceof Element) ||
						event.target.closest("button, a, input, textarea, select")
					)
						return;
					onReply(comment);
				}}
			>
				<div className="rate-comment-heading flex items-start justify-between gap-2">
					<div className="rate-comment-identity min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-1.5">
							<b className="truncate text-[14px] font-semibold text-foreground">
								{name}
							</b>
							{comment.is_owner && (
								<Badge
									variant="soft"
									className="rounded-md px-1.5 py-0 text-[10px] font-semibold"
								>
									我
								</Badge>
							)}
							{highlighted && count > 0 && (
								<span className="inline-flex items-center rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
									高赞评价
								</span>
							)}
						</div>
						<div className="rate-comment-rating mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
							<small className="text-[11.5px]">
								<PublishTime value={comment.createTime} />
								{comment.isEdited ? " · 已编辑" : ""}
							</small>
							{displayScore ? (
								<span
									className="rate-comment-stars"
									role="img"
									aria-label={`${displayScore}分`}
								>
									<Stars score={displayScore} className="text-[11.5px]" />
								</span>
							) : null}
						</div>
					</div>

					<div className="flex shrink-0 items-center gap-0.5">
						{comment.is_owner && !readOnly && (
							<>
								<button
									type="button"
									className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
									aria-label="编辑评价"
									title="编辑"
									onClick={() => onEdit(comment)}
								>
									<FiEdit2 className="h-3.5 w-3.5" />
								</button>
								<button
									type="button"
									className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
									aria-label="删除评价"
									title="删除"
									onClick={() => setRemove(true)}
								>
									<FiTrash2 className="h-3.5 w-3.5" />
								</button>
							</>
						)}
						<button
							type="button"
							aria-label={liked ? "取消点赞" : "点赞"}
							aria-pressed={Boolean(liked)}
							className={cn(
								"rate-comment-like inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-full px-2 text-xs font-medium tabular-nums transition-colors active:scale-95",
								liked
									? "liked bg-primary/10 text-primary"
									: "text-muted-foreground hover:bg-muted hover:text-foreground",
							)}
							disabled={busy || readOnly}
							onClick={like}
						>
							{liked ? (
								<MdThumbUp className="h-4 w-4" />
							) : (
								<MdThumbUpOffAlt className="h-4 w-4" />
							)}
							{count || ""}
						</button>
					</div>
				</div>

				{(comment.content || comment.replyToName) && (
					<p
						className={cn(
							"mt-2 whitespace-pre-wrap text-[14.5px] leading-[1.7] text-foreground/95",
							!readOnly && "cursor-pointer",
						)}
						role={!readOnly ? "button" : undefined}
						tabIndex={!readOnly ? 0 : undefined}
						aria-label={
							!readOnly ? `回复 ${name}：${comment.content}` : undefined
						}
						onKeyDown={(event) => {
							if (!readOnly && (event.key === "Enter" || event.key === " ")) {
								event.preventDefault();
								onReply(comment);
							}
						}}
					>
						{comment.replyToName && (
							<span className="mr-1 text-xs font-medium text-muted-foreground">
								回复{" "}
								{comment.reply_to_anonymous ? "匿名同学" : comment.replyToName}
								：
							</span>
						)}
						<EmojiText text={comment.content || ""} />
					</p>
				)}

				{!!comment.image_url?.length && (
					<div className="mt-2.5 flex flex-wrap gap-1.5">
						<ImagePreview
							images={comment.image_url.map((src, index) => ({
								src,
								alt: `配图 ${index + 1}`,
							}))}
						>
							{comment.image_url.map((url, index) => (
								<button
									key={`${url}-${index}`}
									data-image-index={index}
									type="button"
									aria-label={`查看配图 ${index + 1}`}
									className="overflow-hidden rounded-xl ring-1 ring-border/60 transition-transform active:scale-95"
								>
									<Cover
										src={url}
										title={`配图 ${index + 1}`}
										className="h-20 w-20 rounded-xl"
									/>
								</button>
							))}
						</ImagePreview>
					</div>
				)}

				{error && (
					<div className="mt-2">
						<ErrorMessage error={error} />
					</div>
				)}

				{!hidePreview &&
					(comment.replyCount > 0 || Boolean(comment.replies?.length)) && (
						<button
							type="button"
							className="rate-reply-preview mt-2.5 block w-full rounded-xl bg-muted/60 px-3 py-2.5 text-left text-xs leading-relaxed transition-colors hover:bg-muted active:bg-muted/80"
							onClick={(event) => {
								event.stopPropagation();
								onViewReplies?.(comment);
							}}
						>
							{comment.replies?.slice(0, 1).map((reply) => (
								<span
									className="block truncate text-foreground/85"
									key={reply.rateId}
								>
									<b className="font-semibold">
										{reply.is_anonymous ? "匿名同学" : reply.authorName}：
									</b>
									<EmojiText text={reply.content || "[图片]"} />
								</span>
							))}
							<span className="mt-1 block font-semibold text-primary">
								查看全部 {comment.replyCount || ""} 条回复 ›
							</span>
						</button>
					)}
			</div>

			{remove && (
				<Modal
					title="删除这条评价？"
					onClose={() => setRemove(false)}
					busy={busy}
				>
					<p className="pb-4 text-sm leading-relaxed text-muted-foreground">
						删除后将移除这条内容，相关评分统计会随之更新。
					</p>
					<div className="flex justify-end gap-2.5">
						<Button
							type="button"
							variant="outline"
							className="rounded-xl"
							disabled={busy}
							onClick={() => setRemove(false)}
						>
							取消
						</Button>
						<Button
							type="button"
							variant="destructive"
							className="rounded-xl"
							disabled={busy}
							onClick={deleteComment}
						>
							{busy ? "删除中…" : "确认删除"}
						</Button>
					</div>
					{error && (
						<div className="mt-3">
							<ErrorMessage error={error} />
						</div>
					)}
				</Modal>
			)}
		</article>
	);
});

export const Comments = memo(function Comments({
	subjectId,
	replyRoot,
	onCompose,
	onMutated,
	revision,
	readOnly = false,
}: {
	subjectId: number;
	replyRoot?: number;
	onCompose(target: ComposeTarget): void;
	onMutated(): void;
	revision: number;
	readOnly?: boolean;
}) {
	const [thread, setThread] = useState<Comment | null>(null);
	const [threadCompose, setThreadCompose] = useState<ComposeTarget | null>(
		null,
	);
	const openThreadCompose = useCallback((target: ComposeTarget) => {
		flushSync(() => {
			setThreadCompose(target);
		});
	}, []);
	const handleReply = useCallback(
		(reply: Comment) => onCompose({ reply }),
		[onCompose],
	);
	const handleEdit = useCallback(
		(editing: Comment) => onCompose({ editing }),
		[onCompose],
	);
	const handleThreadReply = useCallback(
		(reply: Comment) => openThreadCompose({ reply }),
		[openThreadCompose],
	);
	const handleThreadEdit = useCallback(
		(editing: Comment) => openThreadCompose({ editing }),
		[openThreadCompose],
	);
	const [threadRevision, setThreadRevision] = useState(0);
	const changedThread = useCallback(() => {
		setThreadCompose(null);
		setThreadRevision((value) => value + 1);
		onMutated();
	}, [onMutated]);
	const [sort, setSort] = useState("likeCount");
	const [items, setItems] = useState<Comment[]>([]);
	const [cursor, setCursor] = useState<string | null>(null);
	const [hasMore, setHasMore] = useState(false);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [total, setTotal] = useState(0);
	const generation = useRef(0);
	const busy = useRef(false);
	const endpoint = replyRoot
		? `rate/comments/${replyRoot}/replies`
		: `rate/comments/${subjectId}`;

	const load = useCallback(
		async (after: string | null, reset: boolean, force = false) => {
			if (busy.current && !reset) return;
			busy.current = true;
			const version = generation.current;
			setLoading(true);
			setError("");
			try {
				const data = await request<CursorPage>(
					endpoint,
					{
						size: 20,
						sortBy: sort,
						...(after ? { cursor: after } : {}),
					},
					"GET",
					10000,
					force,
				);
				if (version !== generation.current) return;
				if (data.items.some((item) => item.subjectId !== subjectId))
					throw new Error("回复不属于当前评分对象，请返回后重试");
				setItems((previous) =>
					reset
						? data.items
						: [
								...previous,
								...data.items.filter(
									(item) => !previous.some((old) => old.rateId === item.rateId),
								),
							],
				);
				setCursor(data.nextCursor);
				setHasMore(data.hasMore && Boolean(data.nextCursor));
				setTotal(data.totalCommentCount || 0);
			} catch (e) {
				if (version === generation.current) setError((e as Error).message);
			} finally {
				if (version === generation.current) {
					busy.current = false;
					setLoading(false);
				}
			}
		},
		[endpoint, sort],
	);

	useEffect(() => {
		generation.current++;
		busy.current = false;
		const cached = peekRatingCache<CursorPage>(endpoint, {
			size: 20,
			sortBy: sort,
		});
		if (cached && !cached.items.some((item) => item.subjectId !== subjectId)) {
			setItems(cached.items);
			setCursor(cached.nextCursor);
			setHasMore(cached.hasMore && Boolean(cached.nextCursor));
			setTotal(cached.totalCommentCount || 0);
			setLoading(false);
			setError("");
			return () => {
				generation.current++;
			};
		}
		setItems([]);
		setCursor(null);
		setHasMore(false);
		void load(null, true);
		return () => {
			generation.current++;
		};
	}, [load, revision, endpoint, sort, subjectId]);

	const more = useCallback(() => {
		if (hasMore) void load(cursor, false);
	}, [hasMore, cursor, load]);

	const sentinel = useInfiniteLoad(more, !loading && !error && hasMore);

	const inner = (
		<section
			id={replyRoot ? undefined : "rating-discussion"}
			aria-label={replyRoot ? "全部回复" : "同学评价"}
			className="scroll-mt-16"
		>
			<div className="flex items-center justify-between gap-2 pb-1">
				<div className="flex items-baseline gap-1.5">
					<h2 className="text-[15.5px] font-semibold tracking-tight text-foreground">
						{replyRoot ? "全部回复" : "同学评价"}
					</h2>
					{total > 0 && (
						<span className="text-xs font-medium tabular-nums text-muted-foreground">
							({total})
						</span>
					)}
				</div>
				<div
					className="inline-flex items-center rounded-lg bg-muted/80 p-0.5"
					role="group"
					aria-label="评论排序"
				>
					{ratingCopy.commentSortOptions.map((option) => {
						const active = sort === option.value;
						return (
							<button
								key={option.value}
								type="button"
								aria-pressed={active}
								aria-label={option.accessibleLabel}
								onClick={() => setSort(option.value)}
								className={cn(
									"rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
									active
										? "bg-card font-semibold text-foreground shadow-sm"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								{option.label}
							</button>
						);
					})}
				</div>
			</div>

			{!replyRoot && (
				<p className="pb-2 text-[11.5px] text-muted-foreground">
					{sort === "likeCount" ? "先看看大家赞同的体验" : "看看同学们的新体验"}
				</p>
			)}

			<div>
				{items.map((comment, index) => (
					<CommentCard
						key={comment.rateId}
						comment={comment}
						onViewReplies={setThread}
						onReply={handleReply}
						onEdit={handleEdit}
						onChanged={onMutated}
						readOnly={readOnly}
						hidePreview={Boolean(replyRoot)}
						highlighted={!replyRoot && sort === "likeCount" && index === 0}
					/>
				))}
			</div>

			{error && (
				<div className="py-3">
					<ErrorMessage
						error={error}
						retry={() => void load(cursor, !items.length, true)}
					/>
				</div>
			)}

			{loading && <Loading rows={2} />}

			{!loading && !error && !items.length && (
				<div className="py-10 text-center">
					<div className="mx-auto mb-2.5 grid h-11 w-11 place-items-center rounded-2xl bg-muted text-muted-foreground">
						<FiMessageCircle className="h-5 w-5" aria-hidden="true" />
					</div>
					<p className="text-sm font-medium text-muted-foreground">
						{replyRoot ? "还没有回复" : "这里还缺你的真实体验"}
					</p>
					{!replyRoot && !readOnly && (
						<Button
							type="button"
							variant="secondary"
							size="sm"
							className="mt-3 rounded-full bg-primary/10 px-4 text-xs font-semibold text-primary hover:bg-primary/15"
							onClick={() => onCompose({})}
						>
							写下第一条评价
						</Button>
					)}
				</div>
			)}

			<div
				ref={sentinel}
				className="py-4 text-center text-xs text-muted-foreground"
			>
				{!loading &&
					!error &&
					items.length > 0 &&
					(hasMore ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="rounded-full px-5"
							onClick={more}
						>
							加载更多
						</Button>
					) : (
						"已经到底了"
					))}
			</div>

			{thread && (
				<Modal
					title="全部回复"
					className="rate-replies-sheet"
					onClose={() => {
						setThread(null);
						setThreadCompose(null);
					}}
				>
					<div className="-mx-4 mb-3 border-b-4 border-muted px-4">
						<CommentCard
							comment={
								items.find((item) => item.rateId === thread.rateId) || thread
							}
							hidePreview
							readOnly={readOnly}
							onReply={handleThreadReply}
							onEdit={handleThreadEdit}
							onChanged={changedThread}
						/>
					</div>
					<Comments
						subjectId={subjectId}
						replyRoot={thread.rootId || thread.rateId}
						revision={revision + threadRevision}
						readOnly={readOnly}
						onCompose={openThreadCompose}
						onMutated={changedThread}
					/>
					{threadCompose && (
						<Composer
							subjectId={subjectId}
							target={threadCompose}
							onClose={() => setThreadCompose(null)}
							onSaved={changedThread}
						/>
					)}
				</Modal>
			)}
		</section>
	);

	if (replyRoot) return inner;

	return <Card className="border-border/70 px-4 pt-4 sm:px-5">{inner}</Card>;
});
