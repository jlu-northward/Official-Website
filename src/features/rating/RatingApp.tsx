import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FiArrowLeft } from "react-icons/fi";
import FailurePage from "../../components/ui/FailurePage";
import PageErrorBoundary from "../../components/ui/PageErrorBoundary";
import { RatingOverviewSkeleton } from "../../components/ui/PageSkeletons";
import ThemeButton from "../../components/ui/ThemeButton";
import { readHostAccessToken } from "../../lib/host-bridge";
import EdgeSwipeBack from "../EdgeSwipeBack";
import { waitForWebSession } from "../web-auth";
import {
	clearWebCache,
	readWebCacheEntry,
	writeWebCache,
	type CacheEntry,
} from "../web-cache";
import { CreateSubject } from "./CreateSubject";
import { Overview, RankView, clearRankViewMemoryCache } from "./RankViews";
import { SubjectView } from "./SubjectView";
import { clearRatingRequestCache, connect, isPreview, request } from "./api";
import "./rating.css";
import { navigateBack, readRoute, type Rank } from "./types";
import { BackToTopButton, ErrorMessage } from "./ui";

const RATING_BOOTSTRAP_CACHE_KEY = "rating.bootstrap";
const RATING_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const RATING_BOOTSTRAP_FRESH_MS = 2 * 60 * 1000;

interface RatingBootstrapCache {
	ranks: Rank[];
	campuses: string[];
}

function readBootstrapCacheEntry(): CacheEntry<RatingBootstrapCache> | null {
	if (isPreview() || !readHostAccessToken()) return null;
	const entry = readWebCacheEntry<RatingBootstrapCache>(
		RATING_BOOTSTRAP_CACHE_KEY,
		RATING_CACHE_TTL_MS,
	);
	if (
		!entry ||
		!Array.isArray(entry.data.ranks) ||
		!Array.isArray(entry.data.campuses)
	)
		return null;
	return entry;
}

const useIsomorphicLayoutEffect =
	typeof document !== "undefined" ? useLayoutEffect : useEffect;

function RatingAppContent() {
	const [route, setRoute] = useState(readRoute);
	const scrollPositions = useRef(new Map<number, number>());
	const currentDepthRef = useRef(0);
	const pendingScrollRef = useRef<number | null>(null);
	const [ready, setReady] = useState(false);
	const readyRef = useRef(ready);
	readyRef.current = ready;
	const [error, setError] = useState("");
	const [sessionChanged, setSessionChanged] = useState(false);
	const [retry, setRetry] = useState(0);
	const [ranks, setRanks] = useState<Rank[]>([]);
	const [campuses, setCampuses] = useState<string[]>([]);

	// 水合完成后在首帧绘制前同步回填本地缓存，确保构建期静态骨架与水合 DOM 100% 一致无闪烁
	useIsomorphicLayoutEffect(() => {
		const cached = readBootstrapCacheEntry();
		if (!cached) return;
		readyRef.current = true;
		setRanks(cached.data.ranks);
		setCampuses(cached.data.campuses);
		setReady(true);
	}, []);

	useEffect(() => {
		const previousRestoration = window.history.scrollRestoration;
		if ("scrollRestoration" in window.history) {
			window.history.scrollRestoration = "manual";
		}
		let depth = Number(window.history.state?.ratingDepth) || 0;
		currentDepthRef.current = depth;
		let previousPath = readRoute().split("?")[0];
		window.history.replaceState(
			{ ...window.history.state, ratingDepth: depth },
			"",
		);
		const onScroll = () => {
			if (pendingScrollRef.current === null) {
				scrollPositions.current.set(currentDepthRef.current, window.scrollY);
			}
		};
		const change = () => {
			const previousDepth = depth;
			const nextDepth = window.history.state?.ratingDepth ?? previousDepth + 1;
			depth = nextDepth;
			currentDepthRef.current = nextDepth;
			window.history.replaceState(
				{ ...window.history.state, ratingDepth: nextDepth },
				"",
			);
			const nextRoute = readRoute();
			const nextPath = nextRoute.split("?")[0];
			if (nextPath !== previousPath) {
				pendingScrollRef.current =
					nextDepth < previousDepth
						? (scrollPositions.current.get(nextDepth) ?? 0)
						: 0;
			}
			previousPath = nextPath;
			setRoute(nextRoute);
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("hashchange", change);
		return () => {
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("hashchange", change);
			if ("scrollRestoration" in window.history && previousRestoration) {
				window.history.scrollRestoration = previousRestoration;
			}
		};
	}, []);

	useIsomorphicLayoutEffect(() => {
		if (!ready || pendingScrollRef.current === null) return;
		const target = pendingScrollRef.current;
		pendingScrollRef.current = null;
		window.scrollTo({ top: target, behavior: "instant" });
	}, [route, ready]);

	useEffect(() => {
		const changed = () => {
			clearWebCache("rating.");
			clearRankViewMemoryCache();
			clearRatingRequestCache();
			setSessionChanged(true);
		};
		const authRequired = () => {
			clearWebCache("rating.");
			clearRankViewMemoryCache();
			clearRatingRequestCache();
		};
		window.addEventListener("rating-session-changed", changed);
		window.addEventListener("web-auth-required", authRequired);
		return () => {
			window.removeEventListener("rating-session-changed", changed);
			window.removeEventListener("web-auth-required", authRequired);
		};
	}, []);

	useEffect(() => {
		let active = true;
		const previewMode = isPreview();
		if (!readyRef.current) setError("");
		const loadAll = async () => {
			if (previewMode) {
				const session = await connect();
				if (!session.uid) throw new Error("请先登录向北，再打开评分榜");
				const [previewRanks, previewCampuses] = await Promise.all([
					request<Rank[]>("rate/ranks"),
					request<string[]>("users/campus"),
				]);
				return [previewRanks, previewCampuses, false] as const;
			}
			await waitForWebSession();
			const cachedEntry = readBootstrapCacheEntry();
			if (active && !readyRef.current && cachedEntry) {
				setRanks(cachedEntry.data.ranks);
				setCampuses(cachedEntry.data.campuses);
				setReady(true);
			}
			// 2 分钟内重复进入评分页只校验会话，复用新鲜的榜单与校区缓存，避免连续进入触发 429。
			if (
				retry === 0 &&
				cachedEntry &&
				cachedEntry.ageMs < RATING_BOOTSTRAP_FRESH_MS
			) {
				const session = await connect();
				if (!session.uid) {
					clearWebCache("rating.");
					clearRankViewMemoryCache();
					clearRatingRequestCache();
					throw new Error("请先登录向北，再打开评分榜");
				}
				return [cachedEntry.data.ranks, cachedEntry.data.campuses, false] as const;
			}
			const [session, nextRanks, nextCampuses] = await Promise.all([
				connect(),
				request<Rank[]>("rate/ranks", {}, "GET", 10000, retry > 0),
				request<string[]>("users/campus", {}, "GET", 10000, retry > 0),
			]);
			if (!session.uid) {
				clearWebCache("rating.");
				clearRankViewMemoryCache();
				clearRatingRequestCache();
				throw new Error("请先登录向北，再打开评分榜");
			}
			return [nextRanks, nextCampuses, true] as const;
		};
		loadAll()
			.then(([nextRanks, nextCampuses, shouldWriteCache = true]) => {
				if (active) {
					setRanks(nextRanks);
					setCampuses(nextCampuses);
					setReady(true);
					setError("");
					if (!previewMode && shouldWriteCache) {
						writeWebCache(RATING_BOOTSTRAP_CACHE_KEY, {
							ranks: nextRanks,
							campuses: nextCampuses,
						});
					}
				}
			})
			.catch((e) => {
				if (!active) return;
				const message = e instanceof Error ? e.message : "加载失败，请重试";
				const authFailure =
					message.includes("登录") || (!previewMode && !readHostAccessToken());
				if (authFailure || !readyRef.current) {
					if (authFailure) {
						clearWebCache("rating.");
						clearRankViewMemoryCache();
						clearRatingRequestCache();
					}
					setReady(false);
					setError(message);
				}
			});
		return () => {
			active = false;
		};
	}, [retry]);

	const [path, query = ""] = route.split("?");
	const parts = path.split("/").filter(Boolean);
	const id = Number(parts[1]);
	const isInitialLoading = !ready && !error && !sessionChanged;
	const isOverview = (ready || isInitialLoading) && !sessionChanged && !parts.length;
	const showBackToTop =
		ready &&
		!sessionChanged &&
		(!parts.length || parts[0] === "ranks" || parts[0] === "subjects");
	const hasBottomBar = parts[0] === "ranks" || parts[0] === "subjects";

	let view;
	if (sessionChanged)
		view = (
			<div className="pt-4">
				<ErrorMessage
					error="登录状态已变化，请刷新后继续"
					retry={() => window.location.reload()}
				/>
			</div>
		);
	else if (isInitialLoading) view = <RatingOverviewSkeleton />;
	else if (!ready)
		view = (
			<FailurePage
				title="向北评分榜"
				error={error}
				retry={() => setRetry((value) => value + 1)}
				busy={!error}
			/>
		);
	else if (!parts.length) view = <Overview ranks={ranks} campuses={campuses} />;
	else if (parts[0] === "ranks") {
		const rank = ranks.find((rank) => rank.id === id);
		view = rank ? (
			<RankView key={id} rank={rank} campuses={campuses} query={query} />
		) : (
			<div className="pt-4">
				<ErrorMessage error="榜单不存在或暂不可见" />
			</div>
		);
	} else if (parts[0] === "subjects" && Number.isSafeInteger(id) && id > 0)
		view = (
			<SubjectView
				key={path}
				id={id}
				ranks={ranks}
				campuses={campuses}
				replyRoot={
					parts[2] === "replies" && Number(parts[3]) > 0
						? Number(parts[3])
						: undefined
				}
			/>
		);
	else if (parts[0] === "create")
		view = (
			<CreateSubject
				ranks={ranks}
				campuses={campuses}
				initialRankId={Number(new URLSearchParams(query).get("rankId"))}
			/>
		);
	else
		view = (
			<div className="pt-4">
				<ErrorMessage error="页面不存在，请返回评分榜首页" />
			</div>
		);

	return (
		<div className="flex min-h-svh flex-col bg-background text-foreground">
			<EdgeSwipeBack
				enabled={ready && !sessionChanged && parts.length > 0}
				onBack={() => navigateBack("/")}
			/>
			{isOverview && (
				<header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md embedded:hidden">
					<div className="mx-auto flex h-14 max-w-[960px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
						<a
							href={isPreview() ? "/square/?preview=1" : "/square/"}
							className="inline-flex items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
							aria-label="返回广场"
						>
							<FiArrowLeft className="h-4 w-4" />
							<span>广场</span>
						</a>
						<strong className="text-[15px] font-semibold tracking-tight">
							向北评分榜
						</strong>
						<ThemeButton />
					</div>
				</header>
			)}
			<main className="rating-app mx-auto w-full max-w-[680px] flex-1 px-4 pb-24 sm:px-6">
				{import.meta.env.DEV &&
					typeof window !== "undefined" &&
					new URLSearchParams(window.location.search).get("preview") ===
						"1" && (
						<div className="flex items-center justify-between border-b border-border/60 py-1.5 text-[11px] text-muted-foreground">
							<span>开发预览 · 演示数据</span>
							<button
								type="button"
								className="font-medium text-primary hover:underline"
								onClick={() =>
									document.documentElement.classList.toggle("dark")
								}
							>
								切换明暗
							</button>
						</div>
					)}
				{view}
			</main>
			{showBackToTop && (
				<BackToTopButton elevated={hasBottomBar} routeKey={path} />
			)}
		</div>
	);
}

export default function RatingApp() {
	return (
		<PageErrorBoundary title="向北评分榜">
			<RatingAppContent />
		</PageErrorBoundary>
	);
}
