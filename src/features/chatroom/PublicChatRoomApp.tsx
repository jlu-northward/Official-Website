import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	FiArrowDown,
	FiArrowLeft,
	FiCopy,
	FiCornerUpLeft,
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
import ChatComposer, { type ChatComposerHandle } from "./ChatComposer";
import MessageRow, {
	type BubbleAnchorRect,
	isWithinSelfRecallWindow,
	parseServerDate,
} from "./MessageRow";
import { getMessageRenderKey } from "./storage";
import type {
	ChatRoomMessageType,
	PublicChatRoomMessage,
	PublicChatRoomQuotedMessage,
} from "./types";
import { usePublicChatRoom } from "./usePublicChatRoom";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

interface FloatingMenuState {
	message: PublicChatRoomMessage;
	rect: BubbleAnchorRect;
	canRecall: boolean;
	openedAt: number;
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

	const rootRef = useRef<HTMLDivElement | null>(null);
	const headerRef = useRef<HTMLElement | null>(null);
	const listRef = useRef<HTMLDivElement | null>(null);
	const composerRef = useRef<ChatComposerHandle | null>(null);
	const pinnedRef = useRef<boolean>(true);
	const prevScrollHeightRef = useRef<number | null>(null);
	const didInitialScrollRef = useRef<boolean>(false);
	const highlightTimerRef = useRef<number | null>(null);
	const pinRafRef = useRef<number | null>(null);
	const scrollRafRef = useRef<number | null>(null);
	const isTouchingListRef = useRef<boolean>(false);
	const listTouchStartYRef = useRef<number | null>(null);
	const didDismissOnDragRef = useRef<boolean>(false);
	const programmaticScrollUntilRef = useRef<number>(0);
	const lastSmoothScrollAtRef = useRef<number>(0);
	const lastTailKeyRef = useRef<string | null>(null);
	const knownKeysRef = useRef<Set<string>>(new Set());
	const menuOpenRef = useRef<boolean>(false);
	const lastListHeightRef = useRef<number>(0);

	const [menuState, setMenuState] = useState<FloatingMenuState | null>(null);
	const [replyTarget, setReplyTarget] = useState<PublicChatRoomMessage | null>(
		null,
	);
	const [highlightedId, setHighlightedId] = useState<string | null>(null);
	const [recallingId, setRecallingId] = useState<string | null>(null);
	const [toast, setToast] = useState<string | null>(null);
	const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
	const [savingImage, setSavingImage] = useState(false);

	menuOpenRef.current = Boolean(menuState);

	const showToast = useCallback((msg: string) => {
		setToast(msg);
	}, []);

	useEffect(() => {
		if (!toast) return;
		const timer = window.setTimeout(() => setToast(null), 2400);
		return () => window.clearTimeout(timer);
	}, [toast]);

	useEffect(() => {
		return () => {
			if (highlightTimerRef.current !== null) {
				window.clearTimeout(highlightTimerRef.current);
			}
			if (pinRafRef.current !== null) {
				window.cancelAnimationFrame(pinRafRef.current);
			}
			if (scrollRafRef.current !== null) {
				window.cancelAnimationFrame(scrollRafRef.current);
			}
		};
	}, []);

	const schedulePinToBottom = useCallback(() => {
		if (!pinnedRef.current || pinRafRef.current !== null) return;
		pinRafRef.current = window.requestAnimationFrame(() => {
			pinRafRef.current = null;
			const el = listRef.current;
			if (el && pinnedRef.current) {
				el.scrollTop = el.scrollHeight;
			}
		});
	}, []);

	// 若弹窗或引用目标对应的消息被撤回，自动清理
	useEffect(() => {
		if (menuState) {
			const current = messages.find(
				(m) => m.messageId === menuState.message.messageId,
			);
			if (!current || current.recalled) {
				setMenuState(null);
			}
		}
		if (replyTarget) {
			const current = messages.find(
				(m) => m.messageId === replyTarget.messageId,
			);
			if (current?.recalled) {
				setReplyTarget(null);
			}
		}
	}, [menuState, messages, replyTarget]);

	useEffect(() => {
		if (!menuState) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") setMenuState(null);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [menuState]);

	// 仅在独立外部浏览器（如独立 iOS Safari，系统未缩小 window.innerHeight）时才由 visualViewport 同步高度与 offsetTop；
	// App 内嵌（Flutter Scaffold resizeToAvoidBottomInset: true）、Android Chrome 与桌面端中
	// window.innerHeight 与 vv.height 一致，全程零 DOM 写入，纯 CSS height: 100% 单次原生排版。
	useEffect(() => {
		const root = rootRef.current;
		if (!root || typeof window === "undefined") return;
		const vv = window.visualViewport;
		if (!vv) return;

		let rafId: number | null = null;
		const applyViewport = () => {
			rafId = null;
			const height = Math.round(vv.height);
			const offsetTop = Math.max(0, Math.round(vv.offsetTop));
			if (window.innerHeight - height > 40) {
				root.style.height = `${height}px`;
				root.style.transform =
					offsetTop > 0 ? `translate3d(0, ${offsetTop}px, 0)` : "";
				if (menuOpenRef.current) setMenuState(null);
			} else {
				if (root.style.height) root.style.height = "";
				if (root.style.transform) root.style.transform = "";
				if (window.scrollY !== 0) window.scrollTo(0, 0);
			}
		};
		const scheduleApply = () => {
			if (rafId !== null) return;
			rafId = window.requestAnimationFrame(applyViewport);
		};
		vv.addEventListener("resize", scheduleApply);
		vv.addEventListener("scroll", scheduleApply);
		return () => {
			if (rafId !== null) window.cancelAnimationFrame(rafId);
			vv.removeEventListener("resize", scheduleApply);
			vv.removeEventListener("scroll", scheduleApply);
			root.style.height = "";
			root.style.transform = "";
		};
	}, []);

	// 预先按消息列表缓存居中时间头布尔数组，避免每次状态更新重复 new Date()
	const timeHeaderFlags = useMemo(() => {
		const flags = new Array<boolean>(messages.length);
		let prevTs = Number.NaN;
		for (let i = 0; i < messages.length; i++) {
			const curTs = parseServerDate(messages[i].createTime).getTime();
			if (i === 0) {
				flags[i] = true;
			} else if (Number.isNaN(prevTs) || Number.isNaN(curTs)) {
				flags[i] = false;
			} else {
				flags[i] = curTs - prevTs >= FIVE_MINUTES_MS;
			}
			prevTs = curTs;
		}
		return flags;
	}, [messages]);

	// 仅标记首屏之后新追加到尾部的消息播放轻柔渐入动画，历史加载与翻页绝不触发
	const freshEnterKeys = useMemo(() => {
		const fresh = new Set<string>();
		const known = knownKeysRef.current;
		const hasBaseline = didInitialScrollRef.current && known.size > 0;
		const prevTailKey = lastTailKeyRef.current;
		const nextTailMsg = messages.length > 0 ? messages[messages.length - 1] : null;
		const nextTailKey = nextTailMsg
			? getMessageRenderKey(nextTailMsg, messages.length - 1)
			: null;

		if (hasBaseline && nextTailKey && nextTailKey !== prevTailKey) {
			for (let i = messages.length - 1; i >= 0; i--) {
				const k = getMessageRenderKey(messages[i], i);
				if (known.has(k)) break;
				fresh.add(k);
				if (fresh.size >= 3) break;
			}
		}
		for (let i = 0; i < messages.length; i++) {
			known.add(getMessageRenderKey(messages[i], i));
		}
		return fresh;
	}, [messages]);

	const scrollToBottom = useCallback(
		(smooth = false) => {
			const el = listRef.current;
			if (!el) return;
			if (smooth) {
				programmaticScrollUntilRef.current = performance.now() + 380;
			}
			el.scrollTo({
				top: el.scrollHeight,
				behavior: smooth ? "smooth" : "auto",
			});
			pinnedRef.current = true;
			setPinnedToBottom(true);
			clearUnreadBelow();
		},
		[clearUnreadBelow, setPinnedToBottom],
	);

	// 向上翻页保持视觉锚点不跳动；新消息到达且位于底部时轻柔平滑滚到底部
	useLayoutEffect(() => {
		const el = listRef.current;
		if (!el) return;

		const nextTailMsg = messages.length > 0 ? messages[messages.length - 1] : null;
		const nextTailKey = nextTailMsg
			? getMessageRenderKey(nextTailMsg, messages.length - 1)
			: null;
		const tailAppended =
			didInitialScrollRef.current &&
			nextTailKey !== null &&
			nextTailKey !== lastTailKeyRef.current;
		lastTailKeyRef.current = nextTailKey;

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
			const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
			const now = performance.now();
			const shouldSmooth =
				tailAppended &&
				!isTouchingListRef.current &&
				gap > 4 &&
				gap < 320 &&
				now - lastSmoothScrollAtRef.current > 180;
			if (shouldSmooth) {
				lastSmoothScrollAtRef.current = now;
				programmaticScrollUntilRef.current = now + 380;
				el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
			} else {
				el.scrollTop = el.scrollHeight;
			}
		}
	}, [messages]);

	// 统一零回流高度差补偿：
	// 1. 键盘/表情面板弹出（容器变矮 delta > 0）：直接 el.scrollTop += delta（不读 scrollHeight），
	//    无论原本在底部还是在中间看历史消息，当前底沿消息都稳稳贴在输入框正上方，绝不会跳去前面旧对话；
	// 2. 键盘收起（容器变高 delta < 0）：吸底或手指拖拽时零操作交给浏览器原生顺滑展开；
	//    若原本停在历史位置且非拖拽态，按 delta 精准回退恢复原视角。
	const syncListHeightDelta = useCallback((el: HTMLDivElement, nextHeight: number) => {
		if (nextHeight <= 0) return false;
		const prevHeight = lastListHeightRef.current;
		if (prevHeight <= 0) {
			lastListHeightRef.current = nextHeight;
			return false;
		}
		const delta = prevHeight - nextHeight;
		if (delta === 0) return false;
		lastListHeightRef.current = nextHeight;
		if (Math.abs(delta) > 8 && menuOpenRef.current) {
			setMenuState(null);
		}
		if (isTouchingListRef.current) {
			return true;
		}
		if (delta > 0) {
			el.scrollTop += delta;
		} else if (!pinnedRef.current) {
			el.scrollTop = Math.max(0, el.scrollTop + delta);
		}
		return true;
	}, []);

	useEffect(() => {
		const el = listRef.current;
		if (!el || typeof ResizeObserver === "undefined") return;
		lastListHeightRef.current = el.clientHeight;
		const observer = new ResizeObserver(() => {
			syncListHeightDelta(el, el.clientHeight);
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [syncListHeightDelta]);

	const handleScroll = useCallback(() => {
		if (menuOpenRef.current) {
			setMenuState(null);
		}
		if (scrollRafRef.current !== null) return;
		scrollRafRef.current = window.requestAnimationFrame(() => {
			scrollRafRef.current = null;
			const el = listRef.current;
			if (!el) return;
			// 若此次 scroll 由键盘/表情面板改变容器高度触发，先做无回流差值补偿并跳过失锚判定，
			// 彻底根除「键盘一弹起 pinnedRef 就被误判为 false 导致视角停在前面旧消息」的问题。
			if (syncListHeightDelta(el, el.clientHeight)) {
				return;
			}
			const distanceToBottom =
				el.scrollHeight - el.scrollTop - el.clientHeight;
			const inProgrammaticGlide =
				performance.now() < programmaticScrollUntilRef.current &&
				!isTouchingListRef.current;
			if (!inProgrammaticGlide) {
				const isPinned = distanceToBottom < 80;
				if (isPinned !== pinnedRef.current) {
					pinnedRef.current = isPinned;
					setPinnedToBottom(isPinned);
				}
			}
			if (el.scrollTop < 72 && hasMore && !loadingMore && !loadingInitial) {
				prevScrollHeightRef.current = el.scrollHeight;
				void loadOlderMessages();
			}
		});
	}, [
		hasMore,
		loadOlderMessages,
		loadingInitial,
		loadingMore,
		setPinnedToBottom,
		syncListHeightDelta,
	]);

	const handleListTouchStart = useCallback((e: React.TouchEvent) => {
		isTouchingListRef.current = true;
		programmaticScrollUntilRef.current = 0;
		didDismissOnDragRef.current = false;
		listTouchStartYRef.current =
			e.touches.length === 1 ? e.touches[0].clientY : null;
	}, []);

	const handleListTouchMove = useCallback((e: React.TouchEvent) => {
		if (didDismissOnDragRef.current || listTouchStartYRef.current === null) {
			return;
		}
		if (e.touches.length !== 1) return;
		if (Math.abs(e.touches[0].clientY - listTouchStartYRef.current) > 10) {
			didDismissOnDragRef.current = true;
			composerRef.current?.dismissInput();
		}
	}, []);

	const handleListTouchEnd = useCallback(() => {
		isTouchingListRef.current = false;
		listTouchStartYRef.current = null;
		didDismissOnDragRef.current = false;
	}, []);

	const handleListClick = useCallback((e: React.MouseEvent) => {
		const target = e.target as HTMLElement | null;
		if (target?.closest("button, a, img, [role='menu']")) return;
		composerRef.current?.dismissInput();
	}, []);

	const handleImageLoad = useCallback(() => {
		schedulePinToBottom();
	}, [schedulePinToBottom]);

	const handleSend = useCallback(
		async (
			type: ChatRoomMessageType,
			content: string,
			previewContent?: string,
			replyTo?: PublicChatRoomQuotedMessage | null,
		) => {
			pinnedRef.current = true;
			setPinnedToBottom(true);
			await sendMessage(type, content, previewContent, replyTo);
		},
		[sendMessage, setPinnedToBottom],
	);

	const handleOpenMenu = useCallback(
		(msg: PublicChatRoomMessage, rect: BubbleAnchorRect) => {
			setMenuState({
				message: msg,
				rect,
				canRecall: isWithinSelfRecallWindow(msg),
				openedAt: Date.now(),
			});
		},
		[],
	);

	const handleReplyAction = useCallback(() => {
		if (!menuState) return;
		if (muted) {
			setMenuState(null);
			showToast("当前公共聊天室已开启全员禁言");
			return;
		}
		setReplyTarget(menuState.message);
		setMenuState(null);
		composerRef.current?.focusInput();
	}, [menuState, muted, showToast]);

	const handleCopyAction = useCallback(async () => {
		if (!menuState || menuState.message.type !== "text") return;
		const text = menuState.message.content;
		setMenuState(null);
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(text);
			} else {
				const area = document.createElement("textarea");
				area.value = text;
				area.style.position = "fixed";
				area.style.opacity = "0";
				document.body.appendChild(area);
				area.select();
				document.execCommand("copy");
				document.body.removeChild(area);
			}
			showToast("已复制");
		} catch {
			showToast("复制失败");
		}
	}, [menuState, showToast]);

	const handleConfirmRecall = useCallback(async () => {
		if (!menuState || recallingId !== null) return;
		if (!isWithinSelfRecallWindow(menuState.message)) {
			setMenuState(null);
			showToast("发送超过 2 分钟的消息无法撤回");
			return;
		}
		const targetId = menuState.message.messageId;
		setRecallingId(targetId);
		try {
			await recallMessage(targetId);
			setMenuState(null);
		} catch (err) {
			setMenuState(null);
			showToast(err instanceof Error ? err.message : "撤回失败");
		} finally {
			setRecallingId(null);
		}
	}, [menuState, recallMessage, recallingId, showToast]);

	const handleJumpToMessage = useCallback(
		(targetId: string) => {
			const container = listRef.current;
			if (!container) return;
			const targetEl = container.querySelector<HTMLElement>(
				`[data-msg-id="${CSS.escape ? CSS.escape(targetId) : targetId}"]`,
			);
			if (!targetEl) {
				showToast("原消息较早，可向上滑动加载查看");
				return;
			}
			targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
			setHighlightedId(targetId);
			if (highlightTimerRef.current !== null) {
				window.clearTimeout(highlightTimerRef.current);
			}
			highlightTimerRef.current = window.setTimeout(() => {
				highlightTimerRef.current = null;
				setHighlightedId(null);
			}, 1400);
		},
		[showToast],
	);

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

	const handleClearReply = useCallback(() => {
		setReplyTarget(null);
	}, []);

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

	// 计算气泡上方悬浮操作菜单的精准坐标（相对 rootRef，自动适配 iOS 软键盘与边界翻转）
	const floatingMenuLayout = useMemo(() => {
		if (!menuState || !rootRef.current) return null;
		const rootRect = rootRef.current.getBoundingClientRect();
		const headerHeight = headerRef.current?.offsetHeight ?? 56;
		const relTop = menuState.rect.top - rootRect.top;
		const relBottom = menuState.rect.bottom - rootRect.top;
		const relCenterX =
			menuState.rect.left - rootRect.left + menuState.rect.width / 2;

		const hasCopy = menuState.message.type === "text";
		const actionCount = 1 + (hasCopy ? 1 : 0) + (menuState.canRecall ? 1 : 0);
		const menuWidth = actionCount * 66 + 8;
		const padding = 12;
		const left = Math.min(
			Math.max(padding, relCenterX - menuWidth / 2),
			Math.max(padding, rootRect.width - menuWidth - padding),
		);
		const arrowLeft = Math.min(
			Math.max(18, relCenterX - left),
			menuWidth - 18,
		);
		const placement: "above" | "below" =
			relTop - 52 >= headerHeight + 4 ? "above" : "below";

		return {
			left,
			width: menuWidth,
			arrowLeft,
			placement,
			top: placement === "below" ? relBottom + 10 : undefined,
			bottom:
				placement === "above"
					? Math.max(12, rootRect.height - relTop + 10)
					: undefined,
			hasCopy,
		};
	}, [menuState]);

	const statusDotClass =
		connectionState === "connected"
			? "bg-emerald-500"
			: connectionState === "reconnecting" || connectionState === "connecting"
				? "bg-amber-500 animate-pulse"
				: "bg-muted-foreground/50";

	return (
		<div
			ref={rootRef}
			className="relative mx-auto flex h-full w-full max-w-[760px] flex-col overflow-hidden bg-background text-foreground sm:border-x sm:border-border/60"
		>
			{/* 顶部信息栏：外部浏览器展示完整标题栏，App 内嵌 WebView 下收起重复标题仅保留紧凑状态条 */}
			<header
				ref={headerRef}
				className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background px-3.5 embedded:h-10 sm:px-5"
			>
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
					onTouchStart={handleListTouchStart}
					onTouchMove={handleListTouchMove}
					onTouchEnd={handleListTouchEnd}
					onTouchCancel={handleListTouchEnd}
					onClick={handleListClick}
					className="chatroom-scroll-area h-full overflow-y-auto overscroll-contain pb-4 pt-3 scrollbar-hide"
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
								messages.map((msg, idx) => {
									const rowKey = getMessageRenderKey(msg, idx);
									return (
										<MessageRow
											key={rowKey}
											message={msg}
											showTimeHeader={timeHeaderFlags[idx]}
											selected={menuState?.message.messageId === msg.messageId}
											highlighted={highlightedId === msg.messageId}
											animateEnter={freshEnterKeys.has(rowKey)}
											onPreviewImage={setPreviewImageUrl}
											onImageLoad={handleImageLoad}
											onOpenMenu={handleOpenMenu}
											onJumpToMessage={handleJumpToMessage}
											onRetry={handleRetry}
										/>
									);
								})
							)}
						</>
					)}
				</div>

				{/* 悬浮未读新消息胶囊 */}
				{unreadBelowCount > 0 && (
					<button
						type="button"
						onClick={() => scrollToBottom(true)}
						className="absolute bottom-3 right-4 z-10 inline-flex items-center gap-1 rounded-full border border-primary/25 bg-background px-3 py-1.5 text-xs font-semibold text-primary shadow-md transition-transform active:scale-95"
					>
						<FiArrowDown className="h-3.5 w-3.5" />
						<span>{unreadBelowCount} 条新消息</span>
					</button>
				)}

				{/* 轻量提示条 */}
				{toast && (
					<div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-zinc-900/92 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
						{toast}
					</div>
				)}
			</div>

			{/* 独立输入区（打字不触发消息列表重渲染） */}
			<ChatComposer
				ref={composerRef}
				muted={muted}
				disabled={Boolean(error && messages.length === 0)}
				replyTarget={replyTarget}
				onClearReply={handleClearReply}
				onSend={handleSend}
				onError={showToast}
			/>

			{/* 气泡上方悬浮操作菜单（仿微信/Telegram，精准锚定在按压气泡正上方，完美适配 iOS/Android 软键盘） */}
			{menuState && floatingMenuLayout && (
				<div
					role="presentation"
					onClick={() => {
						if (recallingId !== null) return;
						if (Date.now() - menuState.openedAt < 350) return;
						setMenuState(null);
					}}
					onTouchStart={() => {
						if (recallingId === null) setMenuState(null);
					}}
					className="absolute inset-0 z-40"
				>
					<div
						role="menu"
						aria-label="消息操作"
						onClick={(e) => e.stopPropagation()}
						onTouchStart={(e) => e.stopPropagation()}
						style={{
							left: `${floatingMenuLayout.left}px`,
							width: `${floatingMenuLayout.width}px`,
							top:
								floatingMenuLayout.top !== undefined
									? `${floatingMenuLayout.top}px`
									: undefined,
							bottom:
								floatingMenuLayout.bottom !== undefined
									? `${floatingMenuLayout.bottom}px`
									: undefined,
						}}
						className="absolute flex items-center justify-center rounded-xl bg-zinc-900/95 p-1 text-white shadow-[0_8px_28px_rgba(0,0,0,0.28)] dark:bg-zinc-100 dark:text-zinc-900"
					>
						{/* 指向气泡中心的小三角 */}
						<span
							aria-hidden="true"
							style={{ left: `${floatingMenuLayout.arrowLeft - 5}px` }}
							className={`absolute h-2.5 w-2.5 rotate-45 bg-zinc-900/95 dark:bg-zinc-100 ${
								floatingMenuLayout.placement === "above"
									? "-bottom-1"
									: "-top-1"
							}`}
						/>

						<button
							type="button"
							role="menuitem"
							disabled={recallingId !== null}
							onClick={handleReplyAction}
							className="relative z-10 inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors hover:bg-white/12 active:bg-white/20 dark:hover:bg-black/10 dark:active:bg-black/15"
						>
							<FiCornerUpLeft className="h-3.5 w-3.5 shrink-0" />
							<span>引用</span>
						</button>

						{floatingMenuLayout.hasCopy && (
							<>
								<span className="h-3.5 w-px bg-white/15 dark:bg-black/15" />
								<button
									type="button"
									role="menuitem"
									disabled={recallingId !== null}
									onClick={() => void handleCopyAction()}
									className="relative z-10 inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors hover:bg-white/12 active:bg-white/20 dark:hover:bg-black/10 dark:active:bg-black/15"
								>
									<FiCopy className="h-3.5 w-3.5 shrink-0" />
									<span>复制</span>
								</button>
							</>
						)}

						{menuState.canRecall && (
							<>
								<span className="h-3.5 w-px bg-white/15 dark:bg-black/15" />
								<button
									type="button"
									role="menuitem"
									disabled={recallingId !== null}
									onClick={() => void handleConfirmRecall()}
									className="relative z-10 inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] font-medium whitespace-nowrap text-rose-300 transition-colors hover:bg-white/12 active:bg-white/20 disabled:opacity-50 dark:text-rose-600 dark:hover:bg-black/10 dark:active:bg-black/15"
								>
									{recallingId !== null ? (
										<FiLoader className="h-3.5 w-3.5 shrink-0 animate-spin" />
									) : (
										<FiRotateCcw className="h-3.5 w-3.5 shrink-0" />
									)}
									<span>{recallingId !== null ? "撤回中" : "撤回"}</span>
								</button>
							</>
						)}
					</div>
				</div>
			)}

			{/* 图片大图查看器 */}
			{previewImageUrl && (
				<div
					role="dialog"
					aria-modal="true"
					onClick={() => setPreviewImageUrl(null)}
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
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
								className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25"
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
