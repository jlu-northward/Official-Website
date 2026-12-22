import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
	FiArrowDown,
	FiArrowLeft,
	FiDownload,
	FiLoader,
	FiLock,
	FiRefreshCw,
	FiRotateCcw,
	FiX,
} from "react-icons/fi";
import ThemeButton from "../../components/ui/ThemeButton";
import {
	requestHostImageSave,
	supportsHostCapability,
} from "../../lib/host-bridge";
import ChatComposer from "./ChatComposer";
import MessageRow, {
	isWithinSelfRecallWindow,
	parseServerDate,
} from "./MessageRow";
import { getMessageRenderKey } from "./storage";
import type { ChatRoomMessageType, PublicChatRoomMessage } from "./types";
import { usePublicChatRoom } from "./usePublicChatRoom";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

function shouldShowTimeHeader(
	list: PublicChatRoomMessage[],
	index: number,
): boolean {
	if (index === 0) return true;
	const prev = parseServerDate(list[index - 1].createTime).getTime();
	const cur = parseServerDate(list[index].createTime).getTime();
	if (Number.isNaN(prev) || Number.isNaN(cur)) return false;
	return cur - prev >= FIVE_MINUTES_MS;
}

export default function PublicChatRoomApp() {
	const {
		messages,
		onlineCount,
		muted,
		connectionState,
		loadingInitial,
		loadingMore,
		hasMore,
		resetNotice,
		error,
		unreadBelowCount,
		setPinnedToBottom,
		clearUnreadBelow,
		dismissResetNotice,
		loadOlderMessages,
		sendMessage,
		retryMessage,
		recallMessage,
		reload,
	} = usePublicChatRoom();

	const listRef = useRef<HTMLDivElement | null>(null);
	const pinnedRef = useRef<boolean>(true);
	const prevScrollHeightRef = useRef<number | null>(null);
	const didInitialScrollRef = useRef<boolean>(false);

	const [actionTarget, setActionTarget] = useState<PublicChatRoomMessage | null>(
		null,
	);
	const [recallingId, setRecallingId] = useState<string | null>(null);
	const [toast, setToast] = useState<string | null>(null);
	const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
	const [savingImage, setSavingImage] = useState(false);

	useEffect(() => {
		if (!actionTarget) return;
		const current = messages.find(
			(m) => m.messageId === actionTarget.messageId,
		);
		if (!current || current.recalled) {
			setActionTarget(null);
		}
	}, [actionTarget, messages]);

	useEffect(() => {
		if (!actionTarget) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") setActionTarget(null);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [actionTarget]);

	const showToast = useCallback((msg: string) => {
		setToast(msg);
	}, []);

	useEffect(() => {
		if (!toast) return;
		const timer = window.setTimeout(() => setToast(null), 2600);
		return () => window.clearTimeout(timer);
	}, [toast]);

	const scrollToBottom = useCallback((smooth = false) => {
		const el = listRef.current;
		if (!el) return;
		el.scrollTo({
			top: el.scrollHeight,
			behavior: smooth ? "smooth" : "auto",
		});
		pinnedRef.current = true;
		setPinnedToBottom(true);
		clearUnreadBelow();
	}, [clearUnreadBelow, setPinnedToBottom]);

	// 向上翻页保持视觉锚点不跳动；位于底部时自动吸底
	useLayoutEffect(() => {
		const el = listRef.current;
		if (!el) return;

		if (prevScrollHeightRef.current !== null) {
			const delta = el.scrollHeight - prevScrollHeightRef.current;
			el.scrollTop += Math.max(0, delta);
			prevScrollHeightRef.current = null;
			return;
		}

		if (!didInitialScrollRef.current && messages.length > 0) {
			el.scrollTop = el.scrollHeight;
			didInitialScrollRef.current = true;
			return;
		}

		if (pinnedRef.current) {
			el.scrollTop = el.scrollHeight;
		}
	}, [messages]);

	// 表情面板展开或移动端软键盘弹出导致消息容器缩小时，若当前吸底则保持贴底不遮挡最新消息
	useEffect(() => {
		const el = listRef.current;
		if (!el || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() => {
			if (pinnedRef.current) {
				el.scrollTop = el.scrollHeight;
			}
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	const handleScroll = useCallback(() => {
		const el = listRef.current;
		if (!el) return;
		const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
		const isPinned = distanceToBottom < 80;
		if (isPinned !== pinnedRef.current) {
			pinnedRef.current = isPinned;
			setPinnedToBottom(isPinned);
		}
		if (el.scrollTop < 72 && hasMore && !loadingMore && !loadingInitial) {
			prevScrollHeightRef.current = el.scrollHeight;
			void loadOlderMessages();
		}
	}, [hasMore, loadOlderMessages, loadingInitial, loadingMore, setPinnedToBottom]);

	const handleImageLoad = useCallback(() => {
		const el = listRef.current;
		if (!el || !pinnedRef.current) return;
		el.scrollTop = el.scrollHeight;
	}, []);

	const handleSend = useCallback(
		async (
			type: ChatRoomMessageType,
			content: string,
			previewContent?: string,
		) => {
			pinnedRef.current = true;
			setPinnedToBottom(true);
			await sendMessage(type, content, previewContent);
		},
		[sendMessage, setPinnedToBottom],
	);

	const handleLongPressMine = useCallback(
		(msg: PublicChatRoomMessage) => {
			if (!isWithinSelfRecallWindow(msg)) {
				showToast("发送超过 2 分钟的消息无法撤回");
				return;
			}
			setActionTarget(msg);
		},
		[showToast],
	);

	const handleConfirmRecall = useCallback(async () => {
		if (!actionTarget || recallingId !== null) return;
		const targetId = actionTarget.messageId;
		setRecallingId(targetId);
		try {
			await recallMessage(targetId);
			setActionTarget(null);
		} catch (err) {
			setActionTarget(null);
			showToast(err instanceof Error ? err.message : "撤回失败");
		} finally {
			setRecallingId(null);
		}
	}, [actionTarget, recallMessage, recallingId, showToast]);

	const handleRetry = useCallback(
		async (failed: PublicChatRoomMessage) => {
			try {
				await retryMessage(failed);
			} catch (err) {
				showToast(err instanceof Error ? err.message : "重发失败");
			}
		},
		[retryMessage, showToast],
	);

	const handleSavePreviewImage = async () => {
		if (!previewImageUrl || savingImage) return;
		setSavingImage(true);
		try {
			const ok = await requestHostImageSave([previewImageUrl]);
			if (!ok) {
				window.open(previewImageUrl, "_blank", "noopener,noreferrer");
			}
		} finally {
			setSavingImage(false);
		}
	};

	const statusDotClass =
		connectionState === "connected"
			? "bg-emerald-500"
			: connectionState === "reconnecting" || connectionState === "connecting"
				? "bg-amber-500 animate-pulse"
				: "bg-muted-foreground/50";

	return (
		<div className="mx-auto flex h-[100dvh] w-full max-w-[760px] flex-col overflow-hidden bg-background text-foreground sm:border-x sm:border-border/60">
			{/* 顶部信息栏：外部浏览器展示完整标题栏，App 内嵌 WebView 下收起重复标题仅保留紧凑状态条 */}
			<header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background/90 px-3.5 backdrop-blur-md embedded:h-10 sm:px-5">
				<div className="flex min-w-0 items-center gap-2.5">
					<a
						href="/square/"
						aria-label="返回广场"
						className="embedded:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
					>
						<FiArrowLeft className="h-4 w-4" />
					</a>
					<div className="min-w-0 embedded:flex embedded:items-center embedded:gap-2">
						<div className="flex items-center gap-2 embedded:hidden">
							<h1 className="truncate text-[16px] font-bold tracking-tight text-foreground">
								公共聊天室
							</h1>
							{muted && (
								<span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
									<FiLock className="h-3 w-3" />
									全员禁言
								</span>
							)}
						</div>
						<div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground embedded:mt-0 embedded:text-xs">
							<span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
							<span className="tabular-nums">
								当前在线{" "}
								{connectionState === "connected"
									? Math.max(1, onlineCount)
									: Math.max(0, onlineCount)}{" "}
								人
							</span>
							{muted && (
								<span className="hidden items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 embedded:inline-flex">
									<FiLock className="h-2.5 w-2.5" />
									全员禁言
								</span>
							)}
							{connectionState === "reconnecting" && (
								<span className="text-amber-600 dark:text-amber-400">
									· 重连中…
								</span>
							)}
							{connectionState === "offline" && (
								<span className="text-destructive">· 连接已断开</span>
							)}
						</div>
					</div>
				</div>

				<div className="flex shrink-0 items-center gap-1.5">
					<button
						type="button"
						onClick={() => void reload()}
						aria-label="刷新消息"
						className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
					>
						<FiRefreshCw className="h-4 w-4" />
					</button>
					<div className="embedded:hidden">
						<ThemeButton />
					</div>
				</div>
			</header>

			{/* 离开过久断层提示 */}
			{resetNotice && (
				<div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-muted/50 px-4 py-1.5 text-xs text-muted-foreground">
					<span>离开期间新消息较多，已为你定位至最新消息</span>
					<button
						type="button"
						onClick={dismissResetNotice}
						className="text-foreground/75 hover:text-foreground"
					>
						知道了
					</button>
				</div>
			)}

			{/* 消息流区域 */}
			<div className="relative min-h-0 flex-1">
				<div
					ref={listRef}
					onScroll={handleScroll}
					className="h-full overflow-y-auto overscroll-contain pb-4 pt-3 scrollbar-hide"
				>
					{loadingInitial ? (
						<div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
							<FiLoader className="h-5 w-5 animate-spin" />
							<span>正在进入公共聊天室…</span>
						</div>
					) : error && messages.length === 0 ? (
						<div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
							<p className="text-sm text-muted-foreground">{error}</p>
							<button
								type="button"
								onClick={() => void reload()}
								className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
							>
								<FiRefreshCw className="h-3.5 w-3.5" />
								重新加载
							</button>
						</div>
					) : (
						<>
							<div className="mb-2 flex justify-center">
								{loadingMore ? (
									<span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
										<FiLoader className="h-3.5 w-3.5 animate-spin" />
										加载更早消息…
									</span>
								) : hasMore ? (
									<button
										type="button"
										onClick={() => {
											if (listRef.current) {
												prevScrollHeightRef.current =
													listRef.current.scrollHeight;
											}
											void loadOlderMessages();
										}}
										className="rounded-full px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
									>
										加载更早消息
									</button>
								) : messages.length > 0 ? (
									<span className="text-[11.5px] text-muted-foreground/70">
										已经到顶啦
									</span>
								) : null}
							</div>

							{messages.length === 0 ? (
								<div className="flex h-[60%] flex-col items-center justify-center gap-1.5 px-6 text-center text-muted-foreground">
									<p className="text-sm font-medium text-foreground/80">
										还没有人发言
									</p>
									<p className="text-xs">发一条消息，开启今天的校园闲聊吧</p>
								</div>
							) : (
								messages.map((msg, idx) => (
									<MessageRow
										key={getMessageRenderKey(msg, idx)}
										message={msg}
										showTimeHeader={shouldShowTimeHeader(messages, idx)}
										selected={actionTarget?.messageId === msg.messageId}
										onPreviewImage={setPreviewImageUrl}
										onImageLoad={handleImageLoad}
										onLongPressMine={handleLongPressMine}
										onRetry={handleRetry}
									/>
								))
							)}
						</>
					)}
				</div>

				{/* 悬浮未读新消息胶囊 */}
				{unreadBelowCount > 0 && (
					<button
						type="button"
						onClick={() => scrollToBottom(true)}
						className="absolute bottom-3 right-4 z-10 inline-flex items-center gap-1 rounded-full border border-primary/25 bg-background/95 px-3 py-1.5 text-xs font-semibold text-primary shadow-md backdrop-blur-sm transition-transform active:scale-95"
					>
						<FiArrowDown className="h-3.5 w-3.5" />
						<span>{unreadBelowCount} 条新消息</span>
					</button>
				)}

				{/* 轻量提示条 */}
				{toast && (
					<div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-zinc-900/90 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
						{toast}
					</div>
				)}
			</div>

			{/* 独立输入区（打字不触发消息列表重渲染） */}
			<ChatComposer
				muted={muted}
				disabled={Boolean(error && messages.length === 0)}
				onSend={handleSend}
				onError={showToast}
			/>

			{/* 长按 / 右键消息操作菜单 */}
			{actionTarget && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="消息操作"
					onClick={() => {
						if (recallingId === null) setActionTarget(null);
					}}
					className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center"
				>
					<div
						onClick={(e) => e.stopPropagation()}
						className="w-full max-w-[340px] overflow-hidden rounded-2xl border border-border/70 bg-background/95 shadow-2xl backdrop-blur-xl"
					>
						<div className="border-b border-border/60 px-4 py-3 text-center">
							<p className="truncate text-xs text-muted-foreground">
								{actionTarget.type === "image"
									? "[图片消息]"
									: actionTarget.content}
							</p>
						</div>
						<button
							type="button"
							disabled={recallingId !== null}
							onClick={() => void handleConfirmRecall()}
							className="flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[14.5px] font-medium text-destructive transition-colors hover:bg-muted/60 active:bg-muted disabled:opacity-50"
						>
							{recallingId !== null ? (
								<FiLoader className="h-4 w-4 animate-spin" />
							) : (
								<FiRotateCcw className="h-4 w-4" />
							)}
							<span>{recallingId !== null ? "撤回中…" : "撤回消息"}</span>
						</button>
						<div className="h-1.5 bg-muted/60" />
						<button
							type="button"
							disabled={recallingId !== null}
							onClick={() => setActionTarget(null)}
							className="w-full px-4 py-3 text-[14.5px] font-medium text-foreground/85 transition-colors hover:bg-muted/60 active:bg-muted disabled:opacity-50"
						>
							取消
						</button>
					</div>
				</div>
			)}

			{/* 图片大图查看器 */}
			{previewImageUrl && (
				<div
					role="dialog"
					aria-modal="true"
					onClick={() => setPreviewImageUrl(null)}
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-xs"
				>
					<div className="absolute right-4 top-4 flex items-center gap-2">
						{supportsHostCapability("imageSave") && (
							<button
								type="button"
								disabled={savingImage}
								onClick={(e) => {
									e.stopPropagation();
									void handleSavePreviewImage();
								}}
								className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-white/25"
							>
								<FiDownload className="h-3.5 w-3.5" />
								{savingImage ? "保存中…" : "保存图片"}
							</button>
						)}
						<button
							type="button"
							onClick={() => setPreviewImageUrl(null)}
							aria-label="关闭预览"
							className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
						>
							<FiX className="h-5 w-5" />
						</button>
					</div>
					<img
						src={previewImageUrl}
						alt="图片预览"
						onClick={(e) => e.stopPropagation()}
						className="max-h-[86dvh] max-w-[94vw] rounded-xl object-contain"
					/>
				</div>
			)}
		</div>
	);
}
