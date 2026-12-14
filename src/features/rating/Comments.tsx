import { useCallback, useEffect, useRef, useState } from "react";
import {
	FiMessageCircle,
	FiStar,
	FiSmile,
	FiUser,
	FiEdit2,
	FiTrash2,
} from "react-icons/fi";
import { MdThumbUp, MdThumbUpOffAlt } from "react-icons/md";
import { EMOJI_MAP } from "../share/emojis";
import EmojiText from "../../components/ui/EmojiText";
import PublishTime from "../../components/ui/PublishTime";
import ImagePreview from "../../components/ui/ImagePreview";
import { currentSession } from "../web-auth";
import UserProfileLink from "../user-profile";
import { request } from "./api";
import { ratingCopy, ratingImages, scoreOptions } from "./content";
import { buildCommentBody } from "./comment-form";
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
// 仅在当前网页会话暂存，不落盘；按登录会话、评分对象和回复/编辑目标隔离。
const composerDrafts = new Map<
	string,
	{ content: string; score: number; anonymous: boolean; images: Upload[] }
>();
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
	const inputRef = useRef<HTMLTextAreaElement>(null);
	const selection = useRef({ start: content.length, end: content.length });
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
	function insertEmoji(code: string) {
		const { start, end } = selection.current;
		if (content.length - (end - start) + code.length > 500) return;
		const next = content.slice(0, start) + code + content.slice(end);
		const caret = start + code.length;
		selection.current = { start: caret, end: caret };
		setContent(next);
		requestAnimationFrame(() =>
			inputRef.current?.setSelectionRange(caret, caret),
		);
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
		<Modal
			title={
				editing
					? "编辑评价"
					: reply
						? `回复 ${reply.is_anonymous ? "匿名同学" : reply.authorName || "同学"}`
						: "写下你的评价"
			}
			onClose={onClose}
			busy={busy || uploading}
			className="rate-composer-sheet"
			hideHeader
		>
			<form className="rate-composer" onSubmit={submit}>
				{subjectTitle && !isReply && (
					<div className="rate-composer-subject">
						<Cover src={subjectCover} title={subjectTitle} />
						<div>
							<small>正在评价</small>
							<strong>{subjectTitle}</strong>
						</div>
					</div>
				)}
				{!isReply && (
					<div className="rate-star-picker" aria-label="选择评分">
						{scoreOptions.map((option) => (
							<button
								key={option.score}
								type="button"
								disabled={busy}
								aria-label={`${option.score}分`}
								aria-pressed={score === option.score}
								onClick={() => setScore(option.score)}
								className={score >= option.score ? "lit" : ""}
							>
								<FiStar aria-hidden="true" />
								<small>{option.label}</small>
							</button>
						))}
					</div>
				)}
				<div className="rate-composer-field">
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
						value={content}
						onChange={(event) => setContent(event.target.value)}
						maxLength={500}
						rows={3}
						disabled={busy}
					/>
					<p className="rate-counter">{content.length}/500</p>
				</div>
				<ImagesInput
					images={images}
					onChange={setImages}
					disabled={busy}
					onBusy={setUploading}
					toolbar={(picker) => (
						<div className="rate-composer-toolbar">
							<div className="rate-composer-tools">
								<button
									type="button"
									className="rate-composer-tool"
									aria-label="表情"
									aria-expanded={emojiOpen}
									disabled={busy}
									onClick={() => {
										if (!emojiOpen) inputRef.current?.blur();
										setEmojiOpen((value) => !value);
									}}
								>
									<FiSmile />
								</button>
								{picker}
								<label className="rate-composer-anonymous">
									<input
										type="checkbox"
										checked={anonymous}
										disabled={busy}
										onChange={(event) => setAnonymous(event.target.checked)}
									/>
									<FiUser />
									<span>{anonymous ? "已匿名" : "未匿名"}</span>
								</label>
							</div>
							<button
								type="submit"
								className="rate-composer-send"
								disabled={!canSend}
							>
								{busy ? "发送中…" : editing ? "保存修改" : "发送"}
							</button>
						</div>
					)}
				/>
				{error && <ErrorMessage error={error} />}
				{emojiOpen && (
					<div className="rate-composer-emojis" aria-label="选择表情">
						{Object.keys(EMOJI_MAP).map((code) => (
							<button
								type="button"
								key={code}
								aria-label={code}
								disabled={busy}
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => insertEmoji(code)}
							>
								<EmojiText text={code} />
							</button>
						))}
					</div>
				)}
			</form>
		</Modal>
	);
}

export function CommentCard({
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
		<article className={`rate-comment ${compact ? "compact" : ""}`}>
			<UserProfileLink
				className="rate-avatar-button"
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
				/>
			</UserProfileLink>
			<div
				className="rate-comment-body"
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
				<div className="rate-comment-heading">
					<div className="rate-comment-identity">
						<div className="rate-comment-meta">
							<b>{name}</b>
							{comment.is_owner && <small>我</small>}

							{highlighted && count > 0 && (
								<span className="rate-highlight-badge">高赞评价</span>
							)}
						</div>
						<div className="rate-comment-rating">
							<small>
								<PublishTime value={comment.createTime} />
								{comment.isEdited ? " · 已编辑" : ""}
							</small>
							{displayScore ? (
								<span
									className="rate-comment-stars"
									role="img"
									aria-label={`${displayScore}分`}
								>
									<Stars score={displayScore} />
								</span>
							) : null}
						</div>
					</div>
					<div className="rate-comment-controls">
						{comment.is_owner && !readOnly && (
							<>
								<button
									type="button"
									className="rate-comment-icon"
									aria-label="编辑评价"
									title="编辑"
									onClick={() => onEdit(comment)}
								>
									<FiEdit2 />
								</button>
								<button
									type="button"
									className="rate-comment-icon"
									aria-label="删除评价"
									title="删除"
									onClick={() => setRemove(true)}
								>
									<FiTrash2 />
								</button>
							</>
						)}
						<button
							type="button"
							aria-label={liked ? "取消点赞" : "点赞"}
							aria-pressed={Boolean(liked)}
							className={`rate-comment-like ${liked ? "liked" : ""}`}
							disabled={busy || readOnly}
							onClick={like}
						>
							{liked ? <MdThumbUp /> : <MdThumbUpOffAlt />}
							{count || ""}
						</button>
					</div>
				</div>
				{(comment.content || comment.replyToName) && (
					<p
						className="rate-comment-text"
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
							<span className="rate-reply-to">
								回复{" "}
								{comment.reply_to_anonymous ? "匿名同学" : comment.replyToName}
								：
							</span>
						)}
						<EmojiText text={comment.content || ""} />
					</p>
				)}
				{!!comment.image_url?.length && (
					<div className="rate-comment-images">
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
								>
									<Cover src={url} title={`配图 ${index + 1}`} />
								</button>
							))}
						</ImagePreview>
					</div>
				)}
				{error && <ErrorMessage error={error} />}
				{!hidePreview &&
					(comment.replyCount > 0 || Boolean(comment.replies?.length)) && (
						<button
							type="button"
							className="rate-reply-preview"
							onClick={(event) => {
								event.stopPropagation();
								onViewReplies?.(comment);
							}}
						>
							{comment.replies?.slice(0, 1).map((reply) => (
								<span className="rate-reply-snippet" key={reply.rateId}>
									<b>{reply.is_anonymous ? "匿名同学" : reply.authorName}：</b>
									<EmojiText text={reply.content || "[图片]"} />
								</span>
							))}
							<span className="rate-reply-more">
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
					<p className="rate-dialog-copy">
						删除后将移除这条内容，相关评分统计会随之更新。
					</p>
					<div className="rate-dialog-actions">
						<button disabled={busy} onClick={() => setRemove(false)}>
							取消
						</button>
						<button
							className="rate-danger"
							disabled={busy}
							onClick={deleteComment}
						>
							{busy ? "删除中…" : "确认删除"}
						</button>
					</div>
					{error && <ErrorMessage error={error} />}
				</Modal>
			)}
		</article>
	);
}

export function Comments({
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
	const [threadRevision, setThreadRevision] = useState(0);
	const changedThread = () => {
		setThreadCompose(null);
		setThreadRevision((value) => value + 1);
		onMutated();
	};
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
		async (after: string | null, reset: boolean) => {
			if (busy.current && !reset) return;
			busy.current = true;
			const version = generation.current;
			setLoading(true);
			setError("");
			try {
				const data = await request<CursorPage>(endpoint, {
					size: 20,
					sortBy: sort,
					...(after ? { cursor: after } : {}),
				});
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
		setItems([]);
		setCursor(null);
		setHasMore(false);
		void load(null, true);
		return () => {
			generation.current++;
		};
	}, [load, revision]);
	const more = useCallback(() => {
		if (hasMore) void load(cursor, false);
	}, [hasMore, cursor, load]);
	const sentinel = useInfiniteLoad(more, !loading && !error && hasMore);
	return (
		<section
			className="rate-comments"
			id={replyRoot ? undefined : "rating-discussion"}
			aria-label={replyRoot ? "全部回复" : "同学评价"}
		>
			<div className="rate-section-heading">
				<h2>
					{replyRoot ? "全部回复" : "同学评价"}
					{total > 0 && <span className="rate-comment-count">（{total}）</span>}
				</h2>
				<div className="rate-sort-options" role="group" aria-label="评论排序">
					{ratingCopy.commentSortOptions.map((option) => (
						<button
							key={option.value}
							className={sort === option.value ? "selected" : ""}
							aria-pressed={sort === option.value}
							aria-label={option.accessibleLabel}
							onClick={() => setSort(option.value)}
						>
							{option.label}
						</button>
					))}
				</div>
			</div>
			{!replyRoot && (
				<p className="rate-discussion-hint">
					{sort === "likeCount" ? "先看看大家赞同的体验" : "看看同学们的新体验"}
				</p>
			)}
			{items.map((comment, index) => (
				<CommentCard
					key={comment.rateId}
					comment={comment}
					onViewReplies={setThread}
					onReply={(reply) => onCompose({ reply })}
					onEdit={(editing) => onCompose({ editing })}
					onChanged={onMutated}
					readOnly={readOnly}
					hidePreview={Boolean(replyRoot)}
					highlighted={!replyRoot && sort === "likeCount" && index === 0}
				/>
			))}
			{error && (
				<ErrorMessage
					error={error}
					retry={() => void load(cursor, !items.length)}
				/>
			)}
			{loading && <Loading />}
			{!loading && !error && !items.length && (
				<div className="rate-empty">
					<FiMessageCircle
						className="rate-empty-discussion"
						aria-hidden="true"
					/>
					<p>{replyRoot ? "还没有回复" : "这里还缺你的真实体验"}</p>
					{!replyRoot && !readOnly && (
						<button className="rate-empty-cta" onClick={() => onCompose({})}>
							写下第一条评价
						</button>
					)}
				</div>
			)}
			<div ref={sentinel} className="rate-footer">
				{!loading &&
					!error &&
					items.length > 0 &&
					(hasMore ? <button onClick={more}>加载更多</button> : "已经到底了")}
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
					<div className="rate-thread-root">
						<CommentCard
							comment={
								items.find((item) => item.rateId === thread.rateId) || thread
							}
							hidePreview
							readOnly={readOnly}
							onReply={(reply) => setThreadCompose({ reply })}
							onEdit={(editing) => setThreadCompose({ editing })}
							onChanged={changedThread}
						/>
					</div>
					<Comments
						subjectId={subjectId}
						replyRoot={thread.rootId || thread.rateId}
						revision={revision + threadRevision}
						readOnly={readOnly}
						onCompose={setThreadCompose}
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
}
