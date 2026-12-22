import {
	forwardRef,
	memo,
	useCallback,
	useEffect,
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
	FiFlag,
	FiLoader,
	FiLock,
	FiRefreshCw,
	FiRotateCcw,
	FiX,
} from "react-icons/fi";
import { ChatRoomMessagesSkeleton } from "../../components/ui/PageSkeletons";
import ThemeButton from "../../components/ui/ThemeButton";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Separator } from "../../components/ui/separator";
import { Skeleton } from "../../components/ui/skeleton";
import {
	isEmbeddedEnvironment,
	notifyHostKeyboardInsetAdopted,
	readHostKeyboardInset,
	requestHostImageSave,
	subscribeHostKeyboardInset,
	subscribeHostReady,
	supportsHostCapability,
	supportsHostKeyboardInset,
} from "../../lib/host-bridge";
import ChatComposer, { type ChatComposerHandle } from "./ChatComposer";
import MessageRow, {
	type BubbleAnchorRect,
	isWithinSelfRecallWindow,
	parseServerDate,
} from "./MessageRow";
import ReportMessageDialog from "./ReportMessageDialog";
import { canReportChatRoomMessage } from "./report";
import { getMessageRenderKey } from "./storage";
import type {
	ConnectionState,
	PublicChatRoomMessage,
	PublicChatRoomQuotedMessage,
} from "./types";
import { usePublicChatRoom } from "./usePublicChatRoom";
import {
	VIRTUALIZE_THRESHOLD,
	computeChatWindow,
	computeMessageCenterDistanceFromBottom,
} from "./virtualWindow";

const FIVE_MINUTES_MS = 5 * 60 * 1000;
// 320ms 弹出长按菜单，让用户在 iOS WKWebView 500ms 原生长按识别器触发前自然抬手，避免首点被原生手势吞掉
const LONG_PRESS_MS = 320;
const LONG_PRESS_MOVE_LIMIT_PX = 10;
const DEFAULT_KEYBOARD_HEIGHT = 248;

interface FloatingMenuLayout {
	left: number;
	width: number;
	arrowLeft: number;
	placement: "above" | "below";
	top?: number;
	bottom?: number;
	hasCopy: boolean;
}

interface FloatingMenuState {
	message: PublicChatRoomMessage;
	canRecall: boolean;
	canReport: boolean;
	openedAt: number;
	layout: FloatingMenuLayout;
}

function computeFloatingMenuLayout(
	message: PublicChatRoomMessage,
	rect: BubbleAnchorRect,
	canRecall: boolean,
	canReport: boolean,
	rootRect: DOMRect,
	headerHeight: number,
): FloatingMenuLayout {
	const relTop = rect.top - rootRect.top;
	const relBottom = rect.bottom - rootRect.top;
	const relCenterX = rect.left - rootRect.left + rect.width / 2;

	const hasCopy = message.type === "text";
	const actionCount =
		1 + (hasCopy ? 1 : 0) + (canRecall ? 1 : 0) + (canReport ? 1 : 0);
	const menuWidth = actionCount * 74 + 6;
	const padding = 10;
	const left = Math.min(
		Math.max(padding, relCenterX - menuWidth / 2),
		Math.max(padding, rootRect.width - menuWidth - padding),
	);
	const arrowLeft = Math.min(Math.max(18, relCenterX - left), menuWidth - 18);
	const placement: "above" | "below" =
		relTop - 58 >= headerHeight + 4 ? "above" : "below";

	const maxBelowTop = Math.max(headerHeight + 8, rootRect.height - 64);

	return {
		left,
		width: menuWidth,
		arrowLeft,
		placement,
		top:
			placement === "below"
				? Math.min(Math.max(headerHeight + 8, relBottom + 10), maxBelowTop)
				: undefined,
		bottom:
			placement === "above"
				? Math.max(12, rootRect.height - relTop + 10)
				: undefined,
		hasCopy,
	};
}

interface ChatRoomHeaderProps {
	onlineCount: number;
	muted: boolean;
	connectionState: ConnectionState;
	onReload: () => void;
}

/** 独立 memo 顶部栏：在线人数每 5s 推送仅更新此轻组件，不触发消息列表重渲染 */
const ChatRoomHeader = memo(
	forwardRef<HTMLElement, ChatRoomHeaderProps>(function ChatRoomHeader(
		{ onlineCount, muted, connectionState, onReload },
		ref,
	) {
		const statusDotClass =
			connectionState === "connected"
				? "bg-emerald-500"
				: connectionState === "reconnecting" || connectionState === "connecting"
					? "bg-amber-500 animate-pulse"
					: "bg-muted-foreground/50";

		return (
			<header
				ref={ref}
				className="relative z-20 flex h-14 shrink-0 touch-none items-center justify-between gap-3 border-b border-border/70 bg-background px-3.5 embedded:h-10 sm:px-5"
			>
				<div className="flex min-w-0 items-center gap-2.5">
					<Button
						asChild
						variant="ghost"
						size="icon"
						className="h-8 w-8 shrink-0 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground embedded:hidden"
					>
						<a href="/square/" aria-label="返回广场">
							<FiArrowLeft className="h-4 w-4" />
						</a>
					</Button>
					<div className="min-w-0 embedded:flex embedded:items-center embedded:gap-2">
						<div className="flex items-center gap-2 embedded:hidden">
							<h1 className="truncate text-[16px] font-bold tracking-tight text-foreground">
								公共聊天室
							</h1>
							{muted && (
								<Badge
									variant="secondary"
									className="shrink-0 gap-1 border-transparent bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
								>
									<FiLock className="h-3 w-3" />
									全员禁言
								</Badge>
							)}
						</div>
						<div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground embedded:mt-0 embedded:text-xs">
							<span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
							{connectionState === "idle" && onlineCount === 0 ? (
								<Skeleton
									className="h-3.5 w-20 rounded-md bg-muted/70"
									aria-label="正在获取在线人数"
								/>
							) : (
								<span className="tabular-nums">
									当前在线{" "}
									{connectionState === "connected"
										? Math.max(1, onlineCount)
										: Math.max(0, onlineCount)}{" "}
									人
								</span>
							)}
							{muted && (
								<Badge
									variant="secondary"
									className="hidden shrink-0 gap-1 border-transparent bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 embedded:inline-flex dark:text-amber-300"
								>
									<FiLock className="h-2.5 w-2.5" />
									全员禁言
								</Badge>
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

				<div className="flex shrink-0 items-center gap-1.5 embedded:hidden">
					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={onReload}
						aria-label="刷新消息"
						className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
					>
						<FiRefreshCw className="h-4 w-4" />
					</Button>
					<ThemeButton />
				</div>
			</header>
		);
	}),
);

interface MessageListContentProps {
	messages: PublicChatRoomMessage[];
	timeHeaderFlags: boolean[];
	startIndex: number;
	endIndex: number;
	topSpacerHeight: number;
	bottomSpacerHeight: number;
	loadingInitial: boolean;
	loadingMore: boolean;
	hasMore: boolean;
	error: string | null;
	selectedMessageId: string | null;
	highlightedId: string | null;
	freshEnterKeys: ReadonlySet<string>;
	onLoadOlder: () => void;
	onReload: () => void;
	onPreviewImage: (url: string) => void;
	onJumpToMessage: (messageId: string) => void;
	onRetry: (message: PublicChatRoomMessage) => void;
}

/** 独立 memo 消息窗口列表：与 Header 在线人数、Toast、引用回复条完全解耦 */
const MessageListContent = memo(function MessageListContent({
	messages,
	timeHeaderFlags,
	startIndex,
	endIndex,
	topSpacerHeight,
	bottomSpacerHeight,
	loadingInitial,
	loadingMore,
	hasMore,
	error,
	selectedMessageId,
	highlightedId,
	freshEnterKeys,
	onLoadOlder,
	onReload,
	onPreviewImage,
	onJumpToMessage,
	onRetry,
}: MessageListContentProps) {
	if (loadingInitial) {
		return <ChatRoomMessagesSkeleton />;
	}

	if (error && messages.length === 0) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
				<p className="text-sm text-muted-foreground">{error}</p>
				<Button
					type="button"
					size="sm"
					onClick={onReload}
					className="gap-1.5 rounded-xl px-4 text-xs font-semibold"
				>
					<FiRefreshCw className="h-3.5 w-3.5" />
					重新加载
				</Button>
			</div>
		);
	}

	const slice =
		messages.length > 0 && endIndex >= startIndex
			? messages.slice(startIndex, endIndex + 1)
			: [];

	return (
		<>
			<div className="mb-2 flex justify-center">
				{loadingMore ? (
					<span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
						<FiLoader className="h-3.5 w-3.5 animate-spin" />
						加载更早消息…
					</span>
				) : hasMore ? (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={onLoadOlder}
						className="h-7 rounded-full px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
					>
						加载更早消息
					</Button>
				) : messages.length > 0 ? (
					<span className="text-[11.5px] text-muted-foreground/70">
						已经到顶啦
					</span>
				) : null}
			</div>

			{messages.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-6 text-center text-muted-foreground">
					<p className="text-sm font-medium text-foreground/80">还没有人发言</p>
					<p className="text-xs">发一条消息，开启今天的校园闲聊吧</p>
				</div>
			) : (
				<>
					{topSpacerHeight > 0 && (
						<div
							aria-hidden="true"
							style={{ height: `${topSpacerHeight}px` }}
							className="shrink-0"
						/>
					)}
					{slice.map((msg, offset) => {
						const idx = startIndex + offset;
						const rowKey = getMessageRenderKey(msg, idx);
						return (
							<MessageRow
								key={rowKey}
								rowKey={rowKey}
								message={msg}
								showTimeHeader={timeHeaderFlags[idx]}
								selected={selectedMessageId === msg.messageId}
								highlighted={highlightedId === msg.messageId}
								animateEnter={freshEnterKeys.has(rowKey)}
								onPreviewImage={onPreviewImage}
								onJumpToMessage={onJumpToMessage}
								onRetry={onRetry}
							/>
						);
					})}
					{bottomSpacerHeight > 0 && (
						<div
							aria-hidden="true"
							style={{ height: `${bottomSpacerHeight}px` }}
							className="shrink-0"
						/>
					)}
				</>
			)}
		</>
	);
});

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
		loadUntilMessage,
		sendMessage,
		sendImageMessage,
		retryMessage,
		recallMessage,
		reload,
	} = usePublicChatRoom();

	const rootRef = useRef<HTMLDivElement | null>(null);
	const headerRef = useRef<HTMLElement | null>(null);
	const listRef = useRef<HTMLDivElement | null>(null);
	const composerRef = useRef<ChatComposerHandle | null>(null);
	const kbSpacerRef = useRef<HTMLDivElement | null>(null);
	const hostKbInsetRef = useRef<number>(0);
	const panelOverlapRef = useRef<number>(0);

	const pinnedRef = useRef<boolean>(true);
	const highlightTimerRef = useRef<number | null>(null);
	const scrollRafRef = useRef<number | null>(null);
	const listTouchStartYRef = useRef<number | null>(null);
	const didDismissOnDragRef = useRef<boolean>(false);
	const lastScrollAtRef = useRef<number>(0);
	const menuOpenRef = useRef<boolean>(false);

	// 虚拟窗口与行高缓存
	const heightCacheRef = useRef<Map<string, number>>(new Map());
	const windowRangeRef = useRef<{
		startIndex: number;
		endIndex: number;
		len: number;
	} | null>(null);
	const distanceToBottomRef = useRef<number>(0);
	const prevDistanceToBottomRef = useRef<number>(0);
	const lastLoadOlderFinishedAtRef = useRef<number>(0);
	const viewportHeightRef = useRef<number>(700);
	const pinnedJumpIndexRef = useRef<number | null>(null);
	const jumpRequestIdRef = useRef<number>(0);
	const closedSafePadRef = useRef<number>(10);

	// 容器级单一长按委托状态（替代 250+ 行级独立 touch 监听器，零阻塞合成器滚动）
	const longPressTimerRef = useRef<number | null>(null);
	const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
	const longPressTriggeredRef = useRef<boolean>(false);
	const suppressClickUntilRef = useRef<number>(0);
	const menuTouchStartRef = useRef<{
		id: number;
		x: number;
		y: number;
		action: "reply" | "copy" | "recall" | "report" | "backdrop";
	} | null>(null);
	const menuTouchHandledAtRef = useRef<number>(0);

	// 追踪已展示过的消息 key（在 effect 中更新，不在 render 期改 ref）
	const knownKeysRef = useRef<Set<string>>(new Set());
	const hasBaselineRef = useRef<boolean>(false);
	const prevTailKeyRef = useRef<string | null>(null);
	const messagesRef = useRef<PublicChatRoomMessage[]>(messages);
	messagesRef.current = messages;
	const timeHeaderFlagsRef = useRef<boolean[]>([]);

	const [windowTick, setWindowTick] = useState(0);
	const [keyboardHeight, setKeyboardHeight] = useState<number>(
		DEFAULT_KEYBOARD_HEIGHT,
	);
	const [menuState, setMenuState] = useState<FloatingMenuState | null>(null);
	const [reportTarget, setReportTarget] =
		useState<PublicChatRoomMessage | null>(null);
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

	const handleReload = useCallback(() => {
		void reload();
	}, [reload]);

	const handleLoadOlder = useCallback(() => {
		const container = listRef.current;
		if (container) {
			const cache = heightCacheRef.current;
			const rows = container.querySelectorAll<HTMLElement>("[data-row-key]");
			for (let i = 0; i < rows.length; i++) {
				const row = rows[i];
				const key = row.dataset.rowKey;
				if (!key) continue;
				const h = row.offsetHeight;
				if (h > 0) cache.set(key, h);
			}
		}
		void loadOlderMessages()
			.catch((err) => {
				showToast(
					err instanceof Error ? err.message : "加载更早消息失败，请稍后重试",
				);
			})
			.finally(() => {
				lastLoadOlderFinishedAtRef.current = Date.now();
			});
	}, [loadOlderMessages, showToast]);

	useEffect(() => {
		if (!toast) return;
		const timer = window.setTimeout(() => setToast(null), 2400);
		return () => window.clearTimeout(timer);
	}, [toast]);

	const clearLongPress = useCallback(() => {
		if (longPressTimerRef.current !== null) {
			window.clearTimeout(longPressTimerRef.current);
			longPressTimerRef.current = null;
		}
		longPressStartRef.current = null;
	}, []);

	useEffect(() => {
		return () => {
			clearLongPress();
			if (highlightTimerRef.current !== null) {
				window.clearTimeout(highlightTimerRef.current);
			}
			if (scrollRafRef.current !== null) {
				window.cancelAnimationFrame(scrollRafRef.current);
			}
		};
	}, [clearLongPress]);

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
		const onSelectStart = (e: Event) => {
			e.preventDefault();
		};
		const onContextMenuCapture = (e: Event) => {
			e.preventDefault();
		};
		window.addEventListener("keydown", onKeyDown);
		document.addEventListener("selectstart", onSelectStart, true);
		document.addEventListener("contextmenu", onContextMenuCapture, true);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			document.removeEventListener("selectstart", onSelectStart, true);
			document.removeEventListener("contextmenu", onContextMenuCapture, true);
		};
	}, [menuState]);

	// 直接更新单个叶子 spacer 高度，彻底避免在 <html> 或根容器写 CSS 自定义变量引发 500+ 节点样式重算
	const syncKeyboardSpacer = useCallback(() => {
		const spacer = kbSpacerRef.current;
		if (!spacer) return;
		const effective = Math.max(
			0,
			hostKbInsetRef.current - panelOverlapRef.current,
		);
		spacer.style.height = effective > 0 ? `${effective}px` : "0px";
	}, []);

	// 三端统一键盘与视口管理：
	// 1. 新版 App 宿主（supportsHostKeyboardInset）：WebView 尺寸固定，宿主直接回调键盘高度写入独立叶子 spacer，零整树重算；
	// 2. 旧版 App 宿主：主动清除历史 1px minHeight 溢出，仅在视口真实收缩 >100px 时标记键盘弹起，杜绝提前下沉；
	// 3. 外部独立浏览器（如外部 iOS Safari）：使用 visualViewport 同步高度与键盘态。
	useEffect(() => {
		const root = rootRef.current;
		if (!root || typeof window === "undefined") return;
		const html = document.documentElement;
		const vv = window.visualViewport;

		// 兜底清除旧版 App 注入的 1px min-height 溢出
		if (html.style.minHeight) html.style.minHeight = "";
		if (document.body.style.minHeight) document.body.style.minHeight = "";

		let kbMeasureTimer: number | null = null;
		const applyKbState = (
			open: boolean,
			measuredHeight?: number,
			options?: { toggleAttr?: boolean },
		) => {
			if (options?.toggleAttr !== false) {
				composerRef.current?.setKeyboardOpen(open);
			}
			if (kbMeasureTimer !== null) {
				window.clearTimeout(kbMeasureTimer);
				kbMeasureTimer = null;
			}
			// 仅在键盘高度静止 120ms 后记录最终展开高度，避免键盘收起动画中间帧覆盖真实高度
			if (open && measuredHeight && measuredHeight >= 180) {
				const rawSafeBottom = Number.parseFloat(
					window.getComputedStyle(html).getPropertyValue("--nw-safe-bottom"),
				);
				const closedPadB = Math.max(
					10,
					closedSafePadRef.current,
					composerRef.current?.getClosedPadBottom() ?? 10,
					Number.isFinite(rawSafeBottom) ? rawSafeBottom : 0,
				);
				const targetH = Math.max(
					212,
					Math.min(316, Math.round(measuredHeight - 2 - closedPadB)),
				);
				kbMeasureTimer = window.setTimeout(() => {
					kbMeasureTimer = null;
					setKeyboardHeight((prev) =>
						Math.abs(prev - targetH) >= 8 ? targetH : prev,
					);
				}, 120);
			}
			if (open && menuOpenRef.current) {
				setMenuState(null);
			}
		};

		const resetOuterScroll = () => {
			const offsetTop = vv ? vv.offsetTop : 0;
			if (window.scrollY !== 0 || html.scrollTop !== 0 || offsetTop > 0) {
				window.scrollTo(0, 0);
			}
		};

		const applyHeaderPin = () => {
			const header = headerRef.current;
			if (!header) return;
			const remaining = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
			if (remaining > 0) {
				header.style.transform = `translate3d(0, ${remaining}px, 0)`;
			} else if (header.style.transform) {
				header.style.transform = "";
			}
		};

		// 路径 1：新版 App 宿主直接通告 keyboardInset（零 Surface Resize + 严格单调安全区承接）
		if (supportsHostKeyboardInset()) {
			const adoptHostInset = () => notifyHostKeyboardInsetAdopted(true);
			adoptHostInset();
			const unsubscribeHostReady = subscribeHostReady(adoptHostInset);

			composerRef.current?.setHostInsetMode(true);
			const spacer = kbSpacerRef.current;
			if (spacer) {
				spacer.dataset.hostInset = "true";
			}

			let pinRafId: number | null = null;
			const scheduleHeaderPin = () => {
				if (pinRafId === null) {
					pinRafId = window.requestAnimationFrame(() => {
						pinRafId = null;
						applyHeaderPin();
					});
				}
			};
			const onHostShift = () => {
				resetOuterScroll();
				scheduleHeaderPin();
			};
			const onInset = (insetPx: number) => {
				hostKbInsetRef.current = insetPx;
				syncKeyboardSpacer();
				if (insetPx <= 0 && kbSpacerRef.current) {
					const extra = kbSpacerRef.current.offsetHeight;
					if (extra >= 0) {
						closedSafePadRef.current = Math.max(10, 8 + extra);
					}
				}
				applyKbState(insetPx > 20, insetPx, { toggleAttr: false });
				onHostShift();
			};
			onInset(readHostKeyboardInset());
			const unsubscribe = subscribeHostKeyboardInset(onInset);
			window.addEventListener("scroll", onHostShift, { passive: true });
			vv?.addEventListener("scroll", onHostShift);
			vv?.addEventListener("resize", onHostShift);
			return () => {
				unsubscribe();
				unsubscribeHostReady();
				notifyHostKeyboardInsetAdopted(false);
				if (pinRafId !== null) window.cancelAnimationFrame(pinRafId);
				if (kbMeasureTimer !== null) window.clearTimeout(kbMeasureTimer);
				window.removeEventListener("scroll", onHostShift);
				vv?.removeEventListener("scroll", onHostShift);
				vv?.removeEventListener("resize", onHostShift);
				if (headerRef.current) headerRef.current.style.transform = "";
				if (kbSpacerRef.current) delete kbSpacerRef.current.dataset.hostInset;
				composerRef.current?.setHostInsetMode(false);
				hostKbInsetRef.current = 0;
				syncKeyboardSpacer();
				composerRef.current?.setKeyboardOpen(false);
			};
		}

		let baselineHeight = window.innerHeight;

		// 路径 2：旧版 App 宿主（Scaffold resizeToAvoidBottomInset: true）
		if (isEmbeddedEnvironment()) {
			let pinRafId: number | null = null;
			const syncEmbeddedViewport = () => {
				pinRafId = null;
				// 严格以 window.innerHeight（WKWebView 真实帧高度）计算收缩量，
				// 避免 visualViewport.height 提前/滞后 50ms 导致键盘升降出现安全区反跳。
				const curH = Math.round(window.innerHeight);
				if (curH > baselineHeight) {
					baselineHeight = curH;
				}
				const shrink = Math.max(0, baselineHeight - curH);
				composerRef.current?.setKeyboardShrink(shrink);
				if (shrink === 0) {
					closedSafePadRef.current = Math.max(
						10,
						composerRef.current?.getClosedPadBottom() ?? 10,
					);
				}
				applyKbState(shrink > 20, shrink, { toggleAttr: false });
				applyHeaderPin();
			};
			const onShift = () => {
				resetOuterScroll();
				if (pinRafId === null) {
					pinRafId = window.requestAnimationFrame(syncEmbeddedViewport);
				}
			};
			window.addEventListener("resize", onShift, { passive: true });
			window.addEventListener("scroll", onShift, { passive: true });
			vv?.addEventListener("scroll", onShift);
			vv?.addEventListener("resize", onShift);
			return () => {
				if (pinRafId !== null) window.cancelAnimationFrame(pinRafId);
				if (kbMeasureTimer !== null) window.clearTimeout(kbMeasureTimer);
				window.removeEventListener("resize", onShift);
				window.removeEventListener("scroll", onShift);
				vv?.removeEventListener("scroll", onShift);
				vv?.removeEventListener("resize", onShift);
				if (headerRef.current) headerRef.current.style.transform = "";
				composerRef.current?.setKeyboardShrink(0);
				composerRef.current?.setKeyboardOpen(false);
			};
		}

		// 路径 3：外部独立浏览器（iOS Safari / Android Chrome / 桌面）
		if (!vv) return;
		let rafId: number | null = null;
		const applyViewport = () => {
			rafId = null;
			const height = Math.round(vv.height);
			const offsetTop = Math.max(0, Math.round(vv.offsetTop));
			if (window.innerHeight > baselineHeight) {
				baselineHeight = window.innerHeight;
			}
			const shrink = Math.max(
				window.innerHeight - height,
				baselineHeight - height,
			);
			applyKbState(shrink > 80, shrink);

			if (window.innerHeight - height > 40) {
				root.style.height = `${height}px`;
				root.style.transform =
					offsetTop > 0 ? `translate3d(0, ${offsetTop}px, 0)` : "";
			} else {
				if (root.style.height) root.style.height = "";
				if (root.style.transform) root.style.transform = "";
				resetOuterScroll();
			}
		};
		const scheduleApply = () => {
			if (rafId !== null) return;
			rafId = window.requestAnimationFrame(applyViewport);
		};
		vv.addEventListener("resize", scheduleApply);
		vv.addEventListener("scroll", scheduleApply);
		window.addEventListener("resize", scheduleApply, { passive: true });
		return () => {
			if (rafId !== null) window.cancelAnimationFrame(rafId);
			if (kbMeasureTimer !== null) window.clearTimeout(kbMeasureTimer);
			vv.removeEventListener("resize", scheduleApply);
			vv.removeEventListener("scroll", scheduleApply);
			window.removeEventListener("resize", scheduleApply);
			root.style.height = "";
			root.style.transform = "";
			composerRef.current?.setKeyboardOpen(false);
		};
	}, [syncKeyboardSpacer]);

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
	timeHeaderFlagsRef.current = timeHeaderFlags;

	// 纯计算：仅标记首屏之后新追加到尾部的消息播放轻柔渐入动画（严禁在 useMemo 中修改 ref）
	const freshEnterKeys = useMemo(() => {
		const fresh = new Set<string>();
		const known = knownKeysRef.current;
		const hasBaseline = hasBaselineRef.current && known.size > 0;
		const prevTailKey = prevTailKeyRef.current;
		const nextTailMsg =
			messages.length > 0 ? messages[messages.length - 1] : null;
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
		return fresh;
	}, [messages]);

	// 副作用：渲染提交后同步已见 key 集合（React 19 严格模式完全安全）
	useEffect(() => {
		const known = knownKeysRef.current;
		for (let i = 0; i < messages.length; i++) {
			known.add(getMessageRenderKey(messages[i], i));
		}
		if (messages.length > 0) {
			hasBaselineRef.current = true;
			prevTailKeyRef.current = getMessageRenderKey(
				messages[messages.length - 1],
				messages.length - 1,
			);
		} else {
			prevTailKeyRef.current = null;
		}
	}, [messages]);

	// 三段式流式虚拟窗口：常驻底部时零底垫、历史回溯时卸载离屏 DOM 与大图位图
	const windowRange = useMemo(() => {
		void windowTick;
		return computeChatWindow({
			messages,
			timeHeaderFlags,
			heightCache: heightCacheRef.current,
			distanceToBottom: distanceToBottomRef.current,
			viewportHeight: viewportHeightRef.current,
			pinnedIndex: pinnedJumpIndexRef.current,
			prevRange: windowRangeRef.current,
		});
	}, [messages, timeHeaderFlags, windowTick]);

	windowRangeRef.current =
		windowRange.endIndex >= windowRange.startIndex
			? {
					startIndex: windowRange.startIndex,
					endIndex: windowRange.endIndex,
					len: messages.length,
				}
			: null;

	// 批量采集已渲染行的真实高度存入缓存（单次只读，不穿插 DOM 写，零 layout thrashing）
	const sampleRenderedRowHeights = useCallback(() => {
		const container = listRef.current;
		if (!container) return;
		const cache = heightCacheRef.current;
		const rows = container.querySelectorAll<HTMLElement>("[data-row-key]");
		for (let i = 0; i < rows.length; i++) {
			const row = rows[i];
			const key = row.dataset.rowKey;
			if (!key) continue;
			const h = row.offsetHeight;
			if (h > 0) {
				cache.set(key, h);
			}
		}
	}, []);

	useEffect(() => {
		const raf = window.requestAnimationFrame(sampleRenderedRowHeights);
		return () => window.cancelAnimationFrame(raf);
	}, [
		messages.length,
		windowRange.startIndex,
		windowRange.endIndex,
		sampleRenderedRowHeights,
	]);

	const scrollToBottom = useCallback(
		(smooth = false) => {
			const el = listRef.current;
			if (!el) return;
			const currentDist = Math.abs(el.scrollTop);
			const farJump =
				messagesRef.current.length > VIRTUALIZE_THRESHOLD &&
				currentDist > Math.max(900, (el.clientHeight || 700) * 1.2);
			pinnedJumpIndexRef.current = null;
			if (!smooth || farJump) {
				distanceToBottomRef.current = 0;
				prevDistanceToBottomRef.current = 0;
				setWindowTick((t) => t + 1);
				el.scrollTo({
					top: 0,
					behavior: "auto",
				});
			} else {
				el.scrollTo({
					top: 0,
					behavior: "smooth",
				});
			}
			pinnedRef.current = true;
			setPinnedToBottom(true);
			clearUnreadBelow();
		},
		[clearUnreadBelow, setPinnedToBottom],
	);

	const handleScroll = useCallback(() => {
		lastScrollAtRef.current = Date.now();
		if (menuOpenRef.current) {
			setMenuState(null);
		}
		if (scrollRafRef.current !== null) return;
		scrollRafRef.current = window.requestAnimationFrame(() => {
			scrollRafRef.current = null;
			const el = listRef.current;
			if (!el) return;
			const distanceToBottom = Math.abs(el.scrollTop);
			const clientHeight = el.clientHeight;
			const maxScroll = Math.max(0, el.scrollHeight - clientHeight);

			const prevDistanceToBottom = prevDistanceToBottomRef.current;
			prevDistanceToBottomRef.current = distanceToBottom;
			distanceToBottomRef.current = distanceToBottom;
			if (clientHeight > 0) {
				viewportHeightRef.current = clientHeight;
			}

			const isPinned = distanceToBottom < 80;
			if (isPinned !== pinnedRef.current) {
				pinnedRef.current = isPinned;
				setPinnedToBottom(isPinned);
			}

			// 仅当启用虚拟化且窗口确实需要移动时才触发一次轻量 state 更新
			if (messagesRef.current.length > VIRTUALIZE_THRESHOLD) {
				sampleRenderedRowHeights();
				const prev = windowRangeRef.current;
				const next = computeChatWindow({
					messages: messagesRef.current,
					timeHeaderFlags: timeHeaderFlagsRef.current,
					heightCache: heightCacheRef.current,
					distanceToBottom,
					viewportHeight: viewportHeightRef.current,
					pinnedIndex: pinnedJumpIndexRef.current,
					prevRange: prev,
				});
				if (
					!prev ||
					prev.len !== messagesRef.current.length ||
					next.startIndex !== prev.startIndex ||
					next.endIndex !== prev.endIndex
				) {
					setWindowTick((t) => t + 1);
				}
			}

			const distanceToTop = maxScroll - distanceToBottom;
			const scrollingUpward = distanceToBottom >= prevDistanceToBottom - 2;
			const cooldownPassed =
				Date.now() - lastLoadOlderFinishedAtRef.current >= 350;
			if (
				maxScroll > 0 &&
				distanceToTop < 120 &&
				scrollingUpward &&
				cooldownPassed &&
				hasMore &&
				!loadingMore &&
				!loadingInitial
			) {
				handleLoadOlder();
			}
		});
	}, [
		handleLoadOlder,
		hasMore,
		loadingInitial,
		loadingMore,
		sampleRenderedRowHeights,
		setPinnedToBottom,
	]);

	// 容器级单一气泡长按/右键菜单触发（彻底移除 250+ 行级独立事件监听与 touchend preventDefault）
	const openMenuForBubbleElement = useCallback((bubbleEl: HTMLElement) => {
		const msgId = bubbleEl.dataset.bubbleMsgId;
		if (!msgId) return;
		const msg = messagesRef.current.find((m) => m.messageId === msgId);
		if (!msg || msg.recalled || msg.localState) return;
		const root = rootRef.current;
		if (!root) return;

		const rect = bubbleEl.getBoundingClientRect();
		const rootRect = root.getBoundingClientRect();
		const headerHeight = headerRef.current?.offsetHeight ?? 56;
		const canRecall = isWithinSelfRecallWindow(msg);
		const canReport = canReportChatRoomMessage(msg);
		const layout = computeFloatingMenuLayout(
			msg,
			{
				top: rect.top,
				bottom: rect.bottom,
				left: rect.left,
				right: rect.right,
				width: rect.width,
				height: rect.height,
			},
			canRecall,
			canReport,
			rootRect,
			headerHeight,
		);
		menuTouchStartRef.current = null;
		try {
			window.getSelection()?.removeAllRanges();
		} catch {
			// ignore
		}
		setMenuState({
			message: msg,
			canRecall,
			canReport,
			openedAt: Date.now(),
			layout,
		});
	}, []);

	const handleListTouchStart = useCallback(
		(e: React.TouchEvent<HTMLDivElement>) => {
			didDismissOnDragRef.current = false;
			clearLongPress();
			if (e.touches.length !== 1) {
				listTouchStartYRef.current = null;
				return;
			}
			const touch = e.touches[0];
			listTouchStartYRef.current = touch.clientY;

			const bubbleEl = (e.target as HTMLElement | null)?.closest<HTMLElement>(
				"[data-bubble-msg-id]",
			);
			longPressTriggeredRef.current = false;
			if (bubbleEl) {
				longPressStartRef.current = { x: touch.clientX, y: touch.clientY };
				longPressTimerRef.current = window.setTimeout(() => {
					longPressTimerRef.current = null;
					longPressTriggeredRef.current = true;
					suppressClickUntilRef.current = Date.now() + 450;
					if (typeof navigator !== "undefined" && "vibrate" in navigator) {
						try {
							navigator.vibrate(12);
						} catch {
							// ignore
						}
					}
					openMenuForBubbleElement(bubbleEl);
				}, LONG_PRESS_MS);
			}
		},
		[clearLongPress, openMenuForBubbleElement],
	);

	const handleListTouchMove = useCallback(
		(e: React.TouchEvent<HTMLDivElement>) => {
			if (e.touches.length !== 1) {
				clearLongPress();
				return;
			}
			const touch = e.touches[0];
			const lpStart = longPressStartRef.current;
			if (
				lpStart &&
				(Math.abs(touch.clientX - lpStart.x) > LONG_PRESS_MOVE_LIMIT_PX ||
					Math.abs(touch.clientY - lpStart.y) > LONG_PRESS_MOVE_LIMIT_PX)
			) {
				clearLongPress();
			}
			if (
				!didDismissOnDragRef.current &&
				listTouchStartYRef.current !== null &&
				Math.abs(touch.clientY - listTouchStartYRef.current) > 10
			) {
				didDismissOnDragRef.current = true;
				composerRef.current?.dismissInput();
			}
		},
		[clearLongPress],
	);

	const handleListTouchEnd = useCallback(
		(e: React.TouchEvent<HTMLDivElement>) => {
			clearLongPress();
			if (longPressTriggeredRef.current) {
				longPressTriggeredRef.current = false;
				suppressClickUntilRef.current = Date.now() + 450;
				// 仅在长按已触发后的抬手阶段阻断默认行为，告知 iOS WebKit 不再为此次触控开启合成 click / 双击消歧窗口
				if (e.type === "touchend" && e.cancelable) {
					e.preventDefault();
				}
				try {
					window.getSelection()?.removeAllRanges();
				} catch {
					// ignore
				}
			}
			listTouchStartYRef.current = null;
			didDismissOnDragRef.current = false;
		},
		[clearLongPress],
	);

	const handleListContextMenu = useCallback(
		(e: React.MouseEvent<HTMLDivElement>) => {
			const bubbleEl = (e.target as HTMLElement | null)?.closest<HTMLElement>(
				"[data-bubble-msg-id]",
			);
			if (!bubbleEl) return;
			e.preventDefault();
			if (
				longPressTriggeredRef.current ||
				Date.now() < suppressClickUntilRef.current
			) {
				return;
			}
			openMenuForBubbleElement(bubbleEl);
		},
		[openMenuForBubbleElement],
	);

	// 拦截长按松手后派发的幽灵 click，替代气泡上的 touchend preventDefault，不阻塞滚动合成器
	const handleListClickCapture = useCallback(
		(e: React.MouseEvent<HTMLDivElement>) => {
			if (Date.now() < suppressClickUntilRef.current) {
				e.preventDefault();
				e.stopPropagation();
			}
		},
		[],
	);

	const handleListClick = useCallback((e: React.MouseEvent) => {
		const target = e.target as HTMLElement | null;
		if (target?.closest("button, a, img, [role='menu']")) return;
		composerRef.current?.dismissInput();
	}, []);

	const handleBeforeComposerFocus = useCallback(() => {
		if (Date.now() - lastScrollAtRef.current >= 400) return;
		lastScrollAtRef.current = 0;
		const el = listRef.current;
		if (!el) return;
		el.scrollTo({ top: el.scrollTop, behavior: "auto" });
	}, []);

	const handleSendText = useCallback(
		async (content: string, replyTo?: PublicChatRoomQuotedMessage | null) => {
			const el = listRef.current;
			if (el && Math.abs(el.scrollTop) > 4) {
				distanceToBottomRef.current = 0;
				pinnedJumpIndexRef.current = null;
				setWindowTick((t) => t + 1);
				el.scrollTo({ top: 0, behavior: "smooth" });
			}
			pinnedRef.current = true;
			setPinnedToBottom(true);
			await sendMessage("text", content, undefined, replyTo);
		},
		[sendMessage, setPinnedToBottom],
	);

	const handleSendImage = useCallback(
		async (file: File, replyTo?: PublicChatRoomQuotedMessage | null) => {
			const el = listRef.current;
			if (el && Math.abs(el.scrollTop) > 4) {
				distanceToBottomRef.current = 0;
				pinnedJumpIndexRef.current = null;
				setWindowTick((t) => t + 1);
				el.scrollTo({ top: 0, behavior: "smooth" });
			}
			pinnedRef.current = true;
			setPinnedToBottom(true);
			await sendImageMessage(file, replyTo);
		},
		[sendImageMessage, setPinnedToBottom],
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

	const handleReportAction = useCallback(() => {
		if (!menuState || !menuState.canReport) return;
		const target = menuState.message;
		setMenuState(null);
		composerRef.current?.dismissInput();
		setReportTarget(target);
	}, [menuState]);

	const startMenuItemTouch = useCallback(
		(
			action: "reply" | "copy" | "recall" | "report",
			e: React.TouchEvent<HTMLButtonElement>,
		) => {
			e.stopPropagation();
			// 取 changedTouches[0] 并按 identifier 追踪，兼容长按手指尚未完全抬起时的双手快点
			const touch = e.changedTouches[0];
			if (!touch) return;
			menuTouchStartRef.current = {
				id: touch.identifier,
				x: touch.clientX,
				y: touch.clientY,
				action,
			};
		},
		[],
	);

	const endMenuItemTouch = useCallback(
		(
			action: "reply" | "copy" | "recall" | "report",
			handler: () => void,
			e: React.TouchEvent<HTMLButtonElement>,
		) => {
			e.stopPropagation();
			const start = menuTouchStartRef.current;
			if (!start || start.action !== action || recallingId !== null) return;
			let touch: React.Touch | null = null;
			for (let i = 0; i < e.changedTouches.length; i++) {
				const candidate = e.changedTouches[i];
				if (candidate.identifier === start.id) {
					touch = candidate;
					break;
				}
			}
			if (!touch) return;
			menuTouchStartRef.current = null;
			const moved =
				Math.abs(touch.clientX - start.x) > 24 ||
				Math.abs(touch.clientY - start.y) > 24;
			if (moved) return;
			// 移动端在 touchend 立即响应并拦截后续延迟 click，避免长按残留态吞点击或点击穿透到新弹窗
			e.preventDefault();
			menuTouchHandledAtRef.current = Date.now();
			handler();
		},
		[recallingId],
	);

	const cancelMenuTouch = useCallback(() => {
		menuTouchStartRef.current = null;
	}, []);

	const runMenuClickAction = useCallback((handler: () => void) => {
		if (Date.now() - menuTouchHandledAtRef.current < 450) return;
		handler();
	}, []);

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
				area.readOnly = true;
				area.style.cssText =
					"position:fixed;top:0;left:0;opacity:0;font-size:16px;pointer-events:none;";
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

	const triggerHighlight = useCallback((targetId: string) => {
		setHighlightedId(targetId);
		if (highlightTimerRef.current !== null) {
			window.clearTimeout(highlightTimerRef.current);
		}
		highlightTimerRef.current = window.setTimeout(() => {
			highlightTimerRef.current = null;
			pinnedJumpIndexRef.current = null;
			setHighlightedId(null);
		}, 1400);
	}, []);

	const handleJumpToMessage = useCallback(
		(targetId: string) => {
			const container = listRef.current;
			if (!container || !targetId) return;

			const reqId = ++jumpRequestIdRef.current;
			const escaped =
				typeof CSS !== "undefined" && typeof CSS.escape === "function"
					? CSS.escape(targetId)
					: targetId;

			const scrollElToCenter = (targetEl: HTMLElement, smooth: boolean) => {
				const el = listRef.current;
				if (!el) return;
				const containerRect = el.getBoundingClientRect();
				const targetRect = targetEl.getBoundingClientRect();
				const deltaY =
					targetRect.top +
					targetRect.height / 2 -
					(containerRect.top + containerRect.height / 2);
				el.scrollBy({
					top: deltaY,
					behavior: smooth ? "smooth" : "auto",
				});
			};

			const scrollToLoadedIndex = (targetIndex: number) => {
				const el = listRef.current;
				if (!el) return;
				const currentList = messagesRef.current;
				const flags = currentList.map((msg, i) => {
					if (i === 0) return true;
					const prev = parseServerDate(currentList[i - 1].createTime).getTime();
					const curr = parseServerDate(msg.createTime).getTime();
					if (Number.isNaN(prev) || Number.isNaN(curr)) return false;
					return curr - prev >= FIVE_MINUTES_MS;
				});
				const estDist = computeMessageCenterDistanceFromBottom(
					currentList,
					flags,
					heightCacheRef.current,
					targetIndex,
					el.clientHeight || viewportHeightRef.current,
				);
				pinnedRef.current = false;
				setPinnedToBottom(false);
				pinnedJumpIndexRef.current = targetIndex;
				distanceToBottomRef.current = estDist;
				prevDistanceToBottomRef.current = estDist;
				setWindowTick((t) => t + 1);
				requestAnimationFrame(() => {
					if (jumpRequestIdRef.current !== reqId) return;
					const activeEl = listRef.current;
					if (!activeEl) return;
					activeEl.scrollTop = -estDist;
					requestAnimationFrame(() => {
						if (jumpRequestIdRef.current !== reqId) return;
						const activeContainer = listRef.current;
						if (!activeContainer) return;
						const node = activeContainer.querySelector<HTMLElement>(
							`[data-msg-id="${escaped}"]`,
						);
						if (node) {
							scrollElToCenter(node, false);
						}
						triggerHighlight(targetId);
					});
				});
			};

			const existingEl = container.querySelector<HTMLElement>(
				`[data-msg-id="${escaped}"]`,
			);
			if (existingEl) {
				scrollElToCenter(existingEl, true);
				triggerHighlight(targetId);
				return;
			}

			// 1. 目标消息已在内存中（被虚拟窗口折叠在屏幕外）：直接切窗口并居中定位
			const localIndex = messagesRef.current.findIndex(
				(m) => m.messageId === targetId,
			);
			if (localIndex >= 0) {
				scrollToLoadedIndex(localIndex);
				return;
			}

			// 2. 目标消息在更早历史分页：自动向前按需加载并跳转定位，不再让用户手动上滑翻找
			showToast("正在定位原消息…");
			void loadUntilMessage(targetId)
				.then((result) => {
					if (jumpRequestIdRef.current !== reqId) return;
					if (result === "busy") {
						showToast("正在加载历史消息，请稍后再试");
						return;
					}
					if (result !== "found") {
						showToast("原消息过早或已不存在");
						return;
					}
					setToast(null);
					const fetchedIndex = messagesRef.current.findIndex(
						(m) => m.messageId === targetId,
					);
					if (fetchedIndex >= 0) {
						scrollToLoadedIndex(fetchedIndex);
					}
				})
				.catch(() => {
					if (jumpRequestIdRef.current !== reqId) return;
					showToast("定位原消息失败，请稍后重试");
				});
		},
		[loadUntilMessage, setPinnedToBottom, showToast, triggerHighlight],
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

	const handlePanelHeightChange = useCallback(
		(activeHeight: number) => {
			panelOverlapRef.current = activeHeight;
			syncKeyboardSpacer();
		},
		[syncKeyboardSpacer],
	);

	const floatingMenuLayout = menuState?.layout ?? null;
	const seamlessPanelSwap = supportsHostKeyboardInset();

	return (
		<div
			ref={rootRef}
			className="chatroom-root relative mx-auto flex h-full w-full max-w-[760px] flex-col overflow-hidden bg-background text-foreground sm:border-x sm:border-border/60"
		>
			<ChatRoomHeader
				ref={headerRef}
				onlineCount={onlineCount}
				muted={muted}
				connectionState={connectionState}
				onReload={handleReload}
			/>

			{/* 离开过久断层提示 */}
			{resetNotice && (
				<div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-muted/50 px-4 py-1 text-xs text-muted-foreground">
					<span>离开期间新消息较多，已为你定位至最新消息</span>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={dismissResetNotice}
						className="h-6 px-2 text-xs text-foreground/80 hover:text-foreground"
					>
						知道了
					</Button>
				</div>
			)}

			{/* 消息流区域：采用 flex-col-reverse 原生底部零点锚定 + 三段式虚拟窗口 + 单一事件委托 */}
			<div className="relative min-h-0 flex-1">
				<div
					ref={listRef}
					onScroll={handleScroll}
					onTouchStart={handleListTouchStart}
					onTouchMove={handleListTouchMove}
					onTouchEnd={handleListTouchEnd}
					onTouchCancel={handleListTouchEnd}
					onContextMenu={handleListContextMenu}
					onClickCapture={handleListClickCapture}
					onClick={handleListClick}
					className="chatroom-scroll-area scrollbar-hide flex h-full flex-col-reverse overflow-y-auto overflow-x-hidden overscroll-contain"
				>
					<div className="flex min-h-full w-full min-w-0 shrink-0 flex-col justify-start pb-4 pt-3">
						<MessageListContent
							messages={messages}
							timeHeaderFlags={timeHeaderFlags}
							startIndex={windowRange.startIndex}
							endIndex={windowRange.endIndex}
							topSpacerHeight={windowRange.topSpacerHeight}
							bottomSpacerHeight={windowRange.bottomSpacerHeight}
							loadingInitial={loadingInitial}
							loadingMore={loadingMore}
							hasMore={hasMore}
							error={error}
							selectedMessageId={menuState?.message.messageId ?? null}
							highlightedId={highlightedId}
							freshEnterKeys={freshEnterKeys}
							onLoadOlder={handleLoadOlder}
							onReload={handleReload}
							onPreviewImage={setPreviewImageUrl}
							onJumpToMessage={handleJumpToMessage}
							onRetry={handleRetry}
						/>
					</div>
				</div>

				{/* 悬浮未读新消息胶囊 */}
				{unreadBelowCount > 0 && (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => scrollToBottom(true)}
						className="absolute bottom-3 right-4 z-10 h-8 gap-1 rounded-full border-primary/25 bg-background px-3 text-xs font-semibold text-primary shadow-md hover:bg-accent hover:text-primary active:scale-95"
					>
						<FiArrowDown className="h-3.5 w-3.5" />
						<span>{unreadBelowCount} 条新消息</span>
					</Button>
				)}

				{/* 轻量提示条：基于 shadcn 语义反色令牌，日间/夜间模式均保持高对比度清晰可读 */}
				{toast && (
					<div
						role="status"
						aria-live="polite"
						className="pointer-events-none absolute left-1/2 top-3 z-20 max-w-[85%] -translate-x-1/2 truncate rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium text-background shadow-lg ring-1 ring-border/20"
					>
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
				keyboardHeight={keyboardHeight}
				supportsSeamlessPanelSwap={seamlessPanelSwap}
				onPanelHeightChange={handlePanelHeightChange}
				onClearReply={handleClearReply}
				onBeforeFocus={handleBeforeComposerFocus}
				onSendText={handleSendText}
				onSendImage={handleSendImage}
				onError={showToast}
			/>

			{/* 独立叶子节点键盘占位：只改单节点 height，零继承样式重算 */}
			<div
				ref={kbSpacerRef}
				aria-hidden="true"
				style={{ height: "0px" }}
				className="chatroom-kb-spacer shrink-0 bg-card dark:bg-background"
			/>

			{/* 气泡上方悬浮操作菜单：使用纯原生 button + @media (hover: hover) 隔离悬停，杜绝 iOS WKWebView 首点仅触发 hover */}
			{menuState && floatingMenuLayout && (
				<div
					role="presentation"
					onContextMenu={(e) => e.preventDefault()}
					onClick={() => {
						if (recallingId !== null) return;
						if (Date.now() - menuTouchHandledAtRef.current < 450) return;
						if (Date.now() - menuState.openedAt < 350) return;
						setMenuState(null);
					}}
					onTouchStart={(e) => {
						if (recallingId !== null) return;
						const touch = e.changedTouches[0];
						if (!touch) return;
						menuTouchStartRef.current = {
							id: touch.identifier,
							x: touch.clientX,
							y: touch.clientY,
							action: "backdrop",
						};
					}}
					onTouchEnd={(e) => {
						const start = menuTouchStartRef.current;
						if (recallingId !== null || start?.action !== "backdrop") return;
						let matched = false;
						for (let i = 0; i < e.changedTouches.length; i++) {
							if (e.changedTouches[i].identifier === start.id) {
								matched = true;
								break;
							}
						}
						if (!matched) return;
						menuTouchStartRef.current = null;
						if (Date.now() - menuState.openedAt < 200) return;
						e.preventDefault();
						e.stopPropagation();
						menuTouchHandledAtRef.current = Date.now();
						setMenuState(null);
					}}
					onTouchCancel={cancelMenuTouch}
					className="chatroom-floating-menu-backdrop absolute inset-0 z-40"
				>
					<div
						role="menu"
						aria-label="消息操作"
						onContextMenu={(e) => e.preventDefault()}
						onClick={(e) => e.stopPropagation()}
						onTouchStart={(e) => e.stopPropagation()}
						onTouchEnd={(e) => e.stopPropagation()}
						onTouchCancel={(e) => {
							e.stopPropagation();
							cancelMenuTouch();
						}}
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
						className="absolute flex items-center justify-center rounded-xl border border-border bg-popover p-0.5 text-popover-foreground shadow-lg"
					>
						<span
							aria-hidden="true"
							style={{ left: `${floatingMenuLayout.arrowLeft - 5}px` }}
							className={`pointer-events-none absolute h-2.5 w-2.5 rotate-45 border-border bg-popover ${
								floatingMenuLayout.placement === "above"
									? "-bottom-[5px] border-b border-r"
									: "-top-[5px] border-l border-t"
							}`}
						/>

						<button
							type="button"
							role="menuitem"
							disabled={recallingId !== null}
							onTouchStart={(e) => startMenuItemTouch("reply", e)}
							onTouchEnd={(e) =>
								endMenuItemTouch("reply", handleReplyAction, e)
							}
							onTouchCancel={cancelMenuTouch}
							onClick={() => runMenuClickAction(handleReplyAction)}
							className="chatroom-menu-btn relative z-10 inline-flex h-10 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium text-popover-foreground transition-colors active:bg-accent/80 disabled:pointer-events-none disabled:opacity-50"
						>
							<FiCornerUpLeft className="pointer-events-none h-3.5 w-3.5 shrink-0" />
							<span>引用</span>
						</button>

						{floatingMenuLayout.hasCopy && (
							<>
								<Separator
									orientation="vertical"
									className="pointer-events-none h-4"
								/>
								<button
									type="button"
									role="menuitem"
									disabled={recallingId !== null}
									onTouchStart={(e) => startMenuItemTouch("copy", e)}
									onTouchEnd={(e) =>
										endMenuItemTouch(
											"copy",
											() => {
												void handleCopyAction();
											},
											e,
										)
									}
									onTouchCancel={cancelMenuTouch}
									onClick={() =>
										runMenuClickAction(() => {
											void handleCopyAction();
										})
									}
									className="chatroom-menu-btn relative z-10 inline-flex h-10 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium text-popover-foreground transition-colors active:bg-accent/80 disabled:pointer-events-none disabled:opacity-50"
								>
									<FiCopy className="pointer-events-none h-3.5 w-3.5 shrink-0" />
									<span>复制</span>
								</button>
							</>
						)}

						{menuState.canRecall && (
							<>
								<Separator
									orientation="vertical"
									className="pointer-events-none h-4"
								/>
								<button
									type="button"
									role="menuitem"
									disabled={recallingId !== null}
									onTouchStart={(e) => startMenuItemTouch("recall", e)}
									onTouchEnd={(e) =>
										endMenuItemTouch(
											"recall",
											() => {
												void handleConfirmRecall();
											},
											e,
										)
									}
									onTouchCancel={cancelMenuTouch}
									onClick={() =>
										runMenuClickAction(() => {
											void handleConfirmRecall();
										})
									}
									className="chatroom-menu-btn chatroom-menu-btn-danger relative z-10 inline-flex h-10 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium text-destructive transition-colors active:bg-destructive/15 disabled:pointer-events-none disabled:opacity-50"
								>
									{recallingId !== null ? (
										<FiLoader className="pointer-events-none h-3.5 w-3.5 shrink-0 animate-spin" />
									) : (
										<FiRotateCcw className="pointer-events-none h-3.5 w-3.5 shrink-0" />
									)}
									<span>{recallingId !== null ? "撤回中" : "撤回"}</span>
								</button>
							</>
						)}

						{menuState.canReport && (
							<>
								<Separator
									orientation="vertical"
									className="pointer-events-none h-4"
								/>
								<button
									type="button"
									role="menuitem"
									disabled={recallingId !== null}
									onTouchStart={(e) => startMenuItemTouch("report", e)}
									onTouchEnd={(e) =>
										endMenuItemTouch("report", handleReportAction, e)
									}
									onTouchCancel={cancelMenuTouch}
									onClick={() => runMenuClickAction(handleReportAction)}
									className="chatroom-menu-btn chatroom-menu-btn-danger relative z-10 inline-flex h-10 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium text-destructive transition-colors active:bg-destructive/15 disabled:pointer-events-none disabled:opacity-50"
								>
									<FiFlag className="pointer-events-none h-3.5 w-3.5 shrink-0" />
									<span>举报</span>
								</button>
							</>
						)}
					</div>
				</div>
			)}

			<ReportMessageDialog
				message={reportTarget}
				onClose={() => setReportTarget(null)}
				onSubmitted={() => {
					setReportTarget(null);
					showToast("已提交举报，审核员将尽快处理");
				}}
			/>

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
