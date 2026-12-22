import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
	FiChevronRight,
	FiList,
	FiPlus,
	FiRotateCcw,
	FiSearch,
	FiX,
} from "react-icons/fi";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "../../components/ui/sheet";
import { cn } from "../../lib/utils";
import { readWebCacheEntry, writeWebCache, type CacheEntry } from "../web-cache";
import { getRatingDataEpoch, isPreview, request } from "./api";
import { ratingCopy, ratingImages } from "./content";
import {
	navigate,
	safeImage,
	typeTags,
	type Page,
	type Params,
	type Rank,
	type Subject,
} from "./types";
import {
	Cover,
	ErrorMessage,
	Loading,
	RouteLink,
	SubjectRow,
	rankStyle,
	useInfiniteLoad,
} from "./ui";

function FilterIndicator({
	id,
	className,
}: {
	id: string;
	className?: string;
}) {
	const reduceMotion = useReducedMotion();
	return (
		<motion.span
			aria-hidden="true"
			layoutId={reduceMotion ? undefined : id}
			initial={false}
			transition={{ type: "spring", bounce: 0, duration: 0.28 }}
			className={cn(
				"pointer-events-none absolute inset-0 -z-10 rounded-full bg-card shadow-sm ring-1 ring-border/70",
				className,
			)}
		/>
	);
}

const RANK_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;
const RANK_PREVIEW_FRESH_MS = 60_000;
const RANK_LIST_FRESH_MS = 60_000;
const MAX_RANK_LIST_SNAPSHOTS = 12;

interface RankPreviewCache {
	records: Subject[];
	total: number;
}

interface RankListSnapshot {
	items: Subject[];
	page: number;
	pages: number;
	total: number;
	savedAt: number;
	epoch: number;
}

let overviewVisibleCount = 4;
const rankListSnapshots = new Map<string, RankListSnapshot>();

function saveRankListSnapshot(key: string, snapshot: RankListSnapshot) {
	if (rankListSnapshots.has(key)) rankListSnapshots.delete(key);
	rankListSnapshots.set(key, snapshot);
	if (rankListSnapshots.size > MAX_RANK_LIST_SNAPSHOTS) {
		const oldest = rankListSnapshots.keys().next().value;
		if (oldest !== undefined) rankListSnapshots.delete(oldest);
	}
}

export function clearRankViewMemoryCache() {
	overviewVisibleCount = 4;
	rankListSnapshots.clear();
}

function readRankPreviewCacheEntry(
	rankId: number,
): CacheEntry<RankPreviewCache> | null {
	if (isPreview()) return null;
	const entry = readWebCacheEntry<RankPreviewCache>(
		`rating.preview.${rankId}`,
		RANK_PREVIEW_TTL_MS,
	);
	if (
		!entry ||
		!Array.isArray(entry.data.records) ||
		typeof entry.data.total !== "number"
	)
		return null;
	return entry;
}

function RankPreview({ rank, campuses }: { rank: Rank; campuses: string[] }) {
	const initialCache = useRef<CacheEntry<RankPreviewCache> | null | undefined>(
		undefined,
	);
	if (initialCache.current === undefined) {
		initialCache.current = readRankPreviewCacheEntry(rank.id);
	}
	const [items, setItems] = useState<Subject[] | null>(
		() => initialCache.current?.data.records ?? null,
	);
	const itemsRef = useRef(items);
	itemsRef.current = items;
	const [total, setTotal] = useState<number | null>(
		() => initialCache.current?.data.total ?? null,
	);
	const [error, setError] = useState("");
	const [retry, setRetry] = useState(0);
	const [failedCover, setFailedCover] = useState("");
	const cardRef = useRef<HTMLDivElement>(null);
	const [inViewport, setInViewport] = useState(
		() => typeof IntersectionObserver === "undefined",
	);
	const cover = safeImage(rank.coverUrl);
	const hasCover = Boolean(cover && cover !== failedCover);

	useEffect(() => {
		if (inViewport) return;
		const node = cardRef.current;
		if (!node || typeof IntersectionObserver === "undefined") {
			setInViewport(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting) {
					setInViewport(true);
					observer.disconnect();
				}
			},
			{ rootMargin: "240px" },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [inViewport]);

	useEffect(() => {
		if (!inViewport && retry === 0) return;
		const previewMode = isPreview();
		if (!previewMode && retry === 0) {
			const freshEntry = readRankPreviewCacheEntry(rank.id);
			if (freshEntry && freshEntry.ageMs < RANK_PREVIEW_FRESH_MS) {
				return;
			}
		}
		let active = true;
		setError("");
		request<Page<Subject>>(
			`rate/subjects/${rank.id}`,
			{
				page: 1,
				size: 3,
				sortType: 0,
			},
			"GET",
			10000,
			retry > 0,
		)
			.then((data) => {
				if (active) {
					setItems(data.records);
					setTotal(data.total);
					if (!previewMode) {
						writeWebCache(`rating.preview.${rank.id}`, {
							records: data.records,
							total: data.total,
						});
					}
				}
			})
			.catch((e) => {
				if (active && itemsRef.current === null) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, [rank.id, retry, inViewport]);

	return (
		<Card
			ref={cardRef}
			className="rate-rank-card-perf overflow-hidden rounded-2xl border-border/70 bg-card shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
			style={rankStyle(rank.id)}
		>
			<RouteLink
				to={`/ranks/${rank.id}`}
				className={cn(
					"group relative isolate flex min-h-[96px] flex-col justify-end overflow-hidden p-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
					hasCover ? "min-h-[118px] text-white" : "rate-rank-banner--tonal",
				)}
			>
				{hasCover ? (
					<>
						<img
							className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
							src={cover}
							alt={`${rank.title}封面`}
							loading="lazy"
							decoding="async"
							onError={() => setFailedCover(cover)}
						/>
						<span
							aria-hidden="true"
							className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-black/25 via-black/45 to-black/75"
						/>
					</>
				) : (
					<span
						aria-hidden="true"
						className="pointer-events-none absolute -right-10 -top-10 -z-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.34)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(255,255,255,0.08)_0%,transparent_70%)]"
					/>
				)}

				<div className="flex items-start justify-between gap-3">
					<h2 className="min-w-0 text-[19px] font-bold leading-snug tracking-tight">
						{rank.title}
					</h2>
					<span
						className={cn(
							"inline-flex shrink-0 items-center gap-0.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums",
							hasCover
								? "bg-black/35 text-white ring-1 ring-white/25"
								: "bg-background/85 text-foreground/85 ring-1 ring-border/40 dark:bg-black/35 dark:text-white/90",
						)}
					>
						{total != null ? `${total} 项` : "进入"}
						<FiChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
					</span>
				</div>
				<p
					className={cn(
						"mt-1 line-clamp-2 text-[12.5px] leading-relaxed",
						hasCover ? "text-white/85" : "opacity-80",
					)}
				>
					{rank.description || ratingCopy.rankFallback}
				</p>
			</RouteLink>

			<div className="divide-y divide-border/50 bg-card">
				{error ? (
					<div className="p-3.5">
						<ErrorMessage error={error} retry={() => setRetry((n) => n + 1)} />
					</div>
				) : items === null ? (
					<div className="px-3.5 py-2">
						<Loading rows={3} />
					</div>
				) : items.length ? (
					items.map((subject, index) => (
						<SubjectRow
							key={subject.id}
							subject={subject}
							campuses={campuses}
							index={index}
							preview
						/>
					))
				) : (
					<p className="py-7 text-center text-xs text-muted-foreground">
						还没有评分对象，来推荐第一个吧
					</p>
				)}
			</div>

			{items && items.length > 0 && (
				<RouteLink
					to={`/ranks/${rank.id}`}
					className="flex items-center justify-center gap-1 border-t border-border/50 bg-muted/25 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-primary active:bg-muted/70"
				>
					<span>查看全部{total != null ? ` ${total} 个` : ""}评分对象</span>
					<FiChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
				</RouteLink>
			)}
		</Card>
	);
}

export function Overview({
	ranks,
	campuses,
}: {
	ranks: Rank[];
	campuses: string[];
}) {
	const [visible, setVisible] = useState(() =>
		Math.max(4, Math.min(overviewVisibleCount, Math.max(4, ranks.length))),
	);
	const [directoryOpen, setDirectoryOpen] = useState(false);
	const load = useCallback(
		() =>
			setVisible((value) => {
				const next = Math.min(value + 4, ranks.length);
				overviewVisibleCount = Math.max(overviewVisibleCount, next);
				return next;
			}),
		[ranks.length],
	);
	const sentinel = useInfiniteLoad(load, visible < ranks.length);

	return (
		<div className="space-y-4 pt-3.5">
			{/* Overview Header */}
			<div className="flex items-center justify-between gap-3">
				<p className="text-[13.5px] font-medium text-muted-foreground">
					真实体验，从夯到拉锐评
				</p>
				<div className="flex shrink-0 items-center gap-1.5">
					<Badge
						variant="secondary"
						className="rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums"
					>
						共 {ranks.length} 个榜单
					</Badge>
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="h-8 w-8 rounded-full border-border/70 bg-card shadow-none"
						aria-label="打开全部榜单"
						aria-haspopup="dialog"
						aria-expanded={directoryOpen}
						onClick={() => setDirectoryOpen(true)}
					>
						<FiList className="h-4 w-4" aria-hidden="true" />
					</Button>
				</div>
			</div>

			{/* Quick-Jump Horizontal Rank Pills */}
			{ranks.length > 1 && (
				<nav
					aria-label="快速切换榜单"
					className="rate-scroll-fade scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pr-8 sm:-mx-6 sm:px-6"
				>
					{ranks.map((rank) => (
						<RouteLink
							key={rank.id}
							to={`/ranks/${rank.id}`}
							className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/70 bg-card px-3.5 py-1.5 text-xs font-medium text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-primary/40 hover:text-primary active:scale-95"
						>
							{rank.title}
						</RouteLink>
					))}
				</nav>
			)}

			{/* Directory Sheet */}
			<Sheet open={directoryOpen} onOpenChange={setDirectoryOpen}>
				<SheetContent side="right" className="p-0">
					<SheetHeader>
						<SheetTitle>{ratingCopy.directoryLabel}</SheetTitle>
						<SheetDescription>共 {ranks.length} 个评分榜单</SheetDescription>
					</SheetHeader>
					<nav
						className="flex-1 overflow-y-auto px-2 py-2 pb-[calc(1rem+env(safe-area-inset-bottom))]"
						aria-label={ratingCopy.directoryLabel}
					>
						{ranks.map((rank) => (
							<RouteLink
								key={rank.id}
								to={`/ranks/${rank.id}`}
								onClick={() => setDirectoryOpen(false)}
								className="flex items-center justify-between gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/70 active:bg-muted"
							>
								<div className="min-w-0">
									<span className="block truncate">{rank.title}</span>
									{rank.description && (
										<span className="mt-0.5 block truncate text-[11.5px] font-normal text-muted-foreground">
											{rank.description}
										</span>
									)}
								</div>
								<FiChevronRight
									className="h-4 w-4 shrink-0 text-muted-foreground/70"
									aria-hidden="true"
								/>
							</RouteLink>
						))}
						{!ranks.length && (
							<p className="py-8 text-center text-xs text-muted-foreground">
								暂时还没有榜单
							</p>
						)}
					</nav>
				</SheetContent>
			</Sheet>

			{/* Rank Cards */}
			<div className="space-y-4">
				{ranks.slice(0, visible).map((rank) => (
					<RankPreview key={rank.id} rank={rank} campuses={campuses} />
				))}
			</div>

			{!ranks.length && (
				<Card className="border-dashed py-12 text-center text-sm text-muted-foreground shadow-none">
					暂时还没有榜单
				</Card>
			)}

			<div
				ref={sentinel}
				className="py-4 text-center text-xs text-muted-foreground"
			>
				{visible < ranks.length ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="rounded-full px-5"
						onClick={load}
					>
						加载更多榜单
					</Button>
				) : (
					ranks.length > 0 && "已加载全部榜单"
				)}
			</div>
		</div>
	);
}

export function RankView({
	rank,
	campuses,
	query,
}: {
	rank: Rank;
	campuses: string[];
	query: string;
}) {
	const values = new URLSearchParams(query);
	const campus = values.get("campusCode") || "";
	const sort = values.get("sortType") || "0";
	const keyword = values.get("keyword") || "";
	const tag = values.get("tag") || "";
	const month = values.get("month") || "";
	const [search, setSearch] = useState(keyword);
	const searchInput = useRef<HTMLInputElement>(null);
	const filterScope = useId();
	const filters: Params = {
		sortType: Number(sort),
		...(campus !== "" ? { campusCode: Number(campus) } : {}),
		...(keyword ? { keyword } : {}),
		...(tag ? { tag } : {}),
		...(month ? { month: Number(month) } : {}),
	};
	const filterKey = JSON.stringify(filters);
	const snapshotKey = `${rank.id}:${filterKey}`;
	const initialSnapshot = isPreview()
		? undefined
		: rankListSnapshots.get(snapshotKey);
	const [items, setItems] = useState<Subject[]>(
		() => initialSnapshot?.items ?? [],
	);
	const [page, setPage] = useState(() => initialSnapshot?.page ?? 0);
	const itemsRef = useRef(items);
	const pageRef = useRef(page);
	const [pages, setPages] = useState(() => initialSnapshot?.pages ?? 1);
	const [total, setTotal] = useState(() => initialSnapshot?.total ?? 0);
	const [loading, setLoading] = useState(() => !initialSnapshot);
	const [error, setError] = useState("");
	const [failedCover, setFailedCover] = useState("");
	const cover = safeImage(rank.coverUrl);
	const hasCover = Boolean(cover && cover !== failedCover);
	const campusTabs = useRef<HTMLDivElement>(null);
	const busy = useRef(false);
	const version = useRef(0);

	const load = useCallback(
		async (next: number, reset = false, silent = false, force = false) => {
			if (busy.current && !reset) return;
			const generation = version.current;
			busy.current = true;
			if (!silent) {
				setLoading(true);
				setError("");
			}
			try {
				const data = await request<Page<Subject>>(
					`rate/subjects/${rank.id}`,
					{
						...JSON.parse(filterKey),
						page: next,
						size: 20,
					},
					"GET",
					10000,
					force,
				);
				if (generation !== version.current) return;
				const previousItems = itemsRef.current;
				const previousPage = pageRef.current;
				let nextItems: Subject[];
				if (reset && silent && previousItems.length > data.records.length) {
					const freshIds = new Set(data.records.map((item) => item.id));
					nextItems = [
						...data.records,
						...previousItems.filter((old) => !freshIds.has(old.id)),
					];
				} else {
					nextItems = reset
						? data.records
						: [
								...previousItems,
								...data.records.filter(
									(item) => !previousItems.some((old) => old.id === item.id),
								),
							];
				}
				const nextPage =
					reset && silent && previousPage > data.current
						? previousPage
						: data.current;
				itemsRef.current = nextItems;
				pageRef.current = nextPage;
				setItems(nextItems);
				setPage(nextPage);
				setPages(data.pages);
				setTotal(data.total);
				if (!isPreview()) {
					saveRankListSnapshot(snapshotKey, {
						items: nextItems,
						page: nextPage,
						pages: data.pages,
						total: data.total,
						savedAt: Date.now(),
						epoch: getRatingDataEpoch(),
					});
				}
			} catch (e) {
				if (generation === version.current && !silent) {
					setError((e as Error).message);
					if (reset) {
						itemsRef.current = [];
						setItems([]);
					}
				}
			} finally {
				if (generation === version.current) {
					busy.current = false;
					if (!silent) setLoading(false);
				}
			}
		},
		[rank.id, filterKey, snapshotKey],
	);

	useEffect(() => {
		version.current++;
		busy.current = false;
		setSearch(keyword);
		const cached = isPreview() ? undefined : rankListSnapshots.get(snapshotKey);
		if (cached) {
			itemsRef.current = cached.items;
			pageRef.current = cached.page;
			setItems(cached.items);
			setPage(cached.page);
			setPages(cached.pages);
			setTotal(cached.total);
			setLoading(false);
			setError("");
			const isStale =
				cached.epoch !== getRatingDataEpoch() ||
				Date.now() - cached.savedAt >= RANK_LIST_FRESH_MS;
			if (isStale) {
				void load(1, true, true);
			}
		} else {
			itemsRef.current = [];
			pageRef.current = 0;
			setPage(0);
			setPages(1);
			void load(1, true, false);
		}
		return () => {
			version.current++;
		};
	}, [load, snapshotKey]);

	const loadMore = useCallback(() => {
		if (page < pages) void load(page + 1);
	}, [page, pages, load]);

	const sentinel = useInfiniteLoad(
		loadMore,
		!loading && !error && page > 0 && page < pages,
	);

	function update(changes: Record<string, string>) {
		const params = new URLSearchParams(query);
		params.delete("building");
		for (const [key, value] of Object.entries(changes)) {
			if (value === "") params.delete(key);
			else params.set(key, value);
		}
		navigate(`/ranks/${rank.id}${params.size ? `?${params}` : ""}`, true);
	}

	const hasLocation = Boolean(
		rank.subjectType && rank.subjectType !== "general",
	);
	const hasActiveFilters = Boolean(campus || keyword || tag || month);

	useEffect(() => {
		const tabs = campusTabs.current;
		const selected = tabs?.querySelector<HTMLButtonElement>(
			'[aria-pressed="true"]',
		);
		if (!tabs || !selected) return;
		const bounds = tabs.getBoundingClientRect();
		const item = selected.getBoundingClientRect();
		if (item.left < bounds.left + 16) {
			tabs.scrollLeft += item.left - bounds.left - 16;
		} else if (item.right > bounds.right - 32) {
			tabs.scrollLeft += item.right - bounds.right + 32;
		}
	}, [campus, campuses.length, rank.id, hasLocation]);

	return (
		<LayoutGroup id={filterScope}>
			{/* Rank Hero Card */}
			<section
				style={rankStyle(rank.id)}
				className={cn(
					"relative isolate mt-4 overflow-hidden rounded-2xl border border-border/60 p-4 shadow-sm sm:p-5",
					hasCover ? "text-white" : "rate-rank-banner--tonal",
				)}
			>
				{hasCover && (
					<>
						<img
							src={cover}
							alt=""
							className="absolute inset-0 -z-20 h-full w-full object-cover"
							onError={() => setFailedCover(cover)}
						/>
						<span
							aria-hidden="true"
							className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/55 to-black/40"
						/>
					</>
				)}
				<div className="flex items-center gap-3.5">
					{hasCover && (
						<Cover
							src={cover}
							title={rank.title}
							onError={() => setFailedCover(cover)}
							className="h-14 w-14 rounded-xl ring-2 ring-white/25"
						/>
					)}
					<div className="min-w-0 flex-1">
						<div className="flex items-center justify-between gap-2">
							<h2 className="truncate text-[20px] font-bold leading-snug tracking-tight">
								{rank.title}
							</h2>
							<span
								className={cn(
									"inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
									hasCover
										? "bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm"
										: "bg-background/70 text-foreground/85 ring-1 ring-border/40 dark:bg-black/25 dark:text-white/90",
								)}
							>
								<strong>{loading && page === 0 ? "…" : total}</strong>
								{ratingCopy.resultsUnit}
								{ratingCopy.resultsLabel}
							</span>
						</div>
						<p
							className={cn(
								"mt-1 text-[13px] leading-relaxed",
								hasCover ? "text-white/85" : "opacity-80",
							)}
						>
							{rank.description || ratingCopy.rankFallback}
						</p>
					</div>
				</div>
			</section>

			{/* Filter Controls */}
			<div className="mt-3.5 space-y-2.5 pb-3">
				<div className="flex items-center gap-2">
					<form
						className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border/70 bg-card pl-3 pr-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20"
						onSubmit={(event) => {
							event.preventDefault();
							searchInput.current?.blur();
							update({ keyword: search.trim() });
						}}
					>
						<FiSearch
							className="h-4 w-4 shrink-0 text-muted-foreground"
							aria-hidden="true"
						/>
						<input
							ref={searchInput}
							type="search"
							aria-label="搜索评分对象"
							placeholder={ratingCopy.searchPlaceholder}
							enterKeyHint="search"
							autoComplete="off"
							maxLength={60}
							value={search}
							onChange={(event) => setSearch(event.target.value)}
							className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
						/>
						{search && (
							<button
								type="button"
								aria-label="清空搜索"
								onClick={() => {
									setSearch("");
									if (keyword) update({ keyword: "" });
									searchInput.current?.focus();
								}}
								className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
							>
								<FiX className="h-3.5 w-3.5" aria-hidden="true" />
							</button>
						)}
						<button
							type="submit"
							className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
						>
							搜索
						</button>
					</form>

					{/* Segmented Sort Control */}
					<div
						className="inline-flex h-10 shrink-0 items-center rounded-xl bg-muted/80 p-1"
						role="group"
						aria-label="排序"
					>
						{ratingCopy.sortOptions.map((option) => {
							const active = sort === option.value;
							return (
								<button
									key={option.value}
									type="button"
									aria-pressed={active}
									aria-label={option.accessibleLabel}
									onClick={() => update({ sortType: option.value })}
									className={cn(
										"relative isolate h-8 rounded-lg px-2.5 text-xs font-medium transition-colors",
										active
											? "font-semibold text-foreground"
											: "text-muted-foreground hover:text-foreground",
									)}
								>
									{active && (
										<FilterIndicator id="sort" className="rounded-lg" />
									)}
									{option.label}
								</button>
							);
						})}
					</div>
				</div>

				{/* Campus Filter Tabs */}
				{hasLocation && (
					<motion.div
						ref={campusTabs}
						layoutScroll
						className="rate-scroll-fade scrollbar-hide -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-0.5 pr-8 sm:-mx-6 sm:px-6"
						role="group"
						aria-label="校区筛选"
					>
						<button
							type="button"
							aria-pressed={!campus}
							onClick={() => update({ campusCode: "" })}
							className={cn(
								"relative isolate shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
								!campus
									? "font-semibold text-primary"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{!campus && <FilterIndicator id="campus" />}
							全部校区
						</button>
						{campuses.map((name, code) => {
							const active = campus === String(code);
							return (
								<button
									key={code}
									type="button"
									aria-pressed={active}
									onClick={() => update({ campusCode: String(code) })}
									className={cn(
										"relative isolate shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
										active
											? "font-semibold text-primary"
											: "text-muted-foreground hover:text-foreground",
									)}
								>
									{active && <FilterIndicator id="campus" />}
									{name}
								</button>
							);
						})}
					</motion.div>
				)}

				{/* Photography Month Filter */}
				{rank.subjectType === "photography" && (
					<div
						className="rate-scroll-fade scrollbar-hide -mx-4 flex gap-1.5 overflow-x-auto px-4 pr-8 sm:-mx-6 sm:px-6"
						role="group"
						aria-label="拍摄月份"
					>
						<button
							type="button"
							aria-pressed={!month}
							onClick={() => update({ month: "" })}
							className={cn(
								"shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors",
								!month
									? "bg-primary/12 font-semibold text-primary ring-1 ring-primary/25"
									: "bg-muted/70 text-muted-foreground hover:text-foreground",
							)}
						>
							全年
						</button>
						{Array.from({ length: 12 }, (_, i) => String(i + 1)).map(
							(value) => (
								<button
									key={value}
									type="button"
									aria-pressed={month === value}
									onClick={() => update({ month: value })}
									className={cn(
										"shrink-0 rounded-full px-3 py-1 text-xs font-medium tabular-nums transition-colors",
										month === value
											? "bg-primary/12 font-semibold text-primary ring-1 ring-primary/25"
											: "bg-muted/70 text-muted-foreground hover:text-foreground",
									)}
								>
									{value}月
								</button>
							),
						)}
					</div>
				)}

				{/* Type Tag Filter */}
				{(typeTags[rank.subjectType || "general"] || []).length > 0 && (
					<div className="flex flex-wrap gap-1.5" aria-label="类型筛选">
						<button
							type="button"
							aria-pressed={!tag}
							onClick={() => update({ tag: "" })}
							className={cn(
								"rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
								!tag
									? "bg-primary/12 font-semibold text-primary ring-1 ring-primary/25"
									: "bg-muted/70 text-muted-foreground hover:text-foreground",
							)}
						>
							全部类型
						</button>
						{typeTags[rank.subjectType || "general"]?.map((value) => (
							<button
								key={value}
								type="button"
								aria-pressed={value === tag}
								onClick={() => update({ tag: value })}
								className={cn(
									"rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
									value === tag
										? "bg-primary/12 font-semibold text-primary ring-1 ring-primary/25"
										: "bg-muted/70 text-muted-foreground hover:text-foreground",
								)}
							>
								{value}
							</button>
						))}
					</div>
				)}

				{hasActiveFilters && (
					<div className="flex justify-end">
						<button
							type="button"
							aria-label="清除筛选"
							onClick={() => {
								campusTabs.current?.scrollTo({ left: 0 });
								navigate(`/ranks/${rank.id}`, true);
							}}
							className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
						>
							<FiRotateCcw className="h-3 w-3" />
							重置筛选
						</button>
					</div>
				)}
			</div>

			{/* Subject List */}
			{items.length > 0 && (
				<Card className="overflow-hidden border-border/70">
					<section
						className="rate-full-list divide-y divide-border/50"
						aria-busy={loading}
						inert={loading && page === 0 ? true : undefined}
					>
						{items.map((subject, index) => (
							<SubjectRow
								key={subject.id}
								subject={subject}
								campuses={campuses}
								index={index}
							/>
						))}
					</section>
				</Card>
			)}

			{error && (
				<div className="mt-3">
					<ErrorMessage
						error={error}
						retry={() => void load(page ? page + 1 : 1, page === 0, false, true)}
					/>
				</div>
			)}

			{loading && (
				<Card className="mt-3 px-3.5 py-2">
					<Loading rows={items.length ? 2 : 5} />
				</Card>
			)}

			{!loading && !error && !items.length && (
				<Card className="mt-3 border-dashed py-12 text-center shadow-none">
					<img
						className="mx-auto mb-3 h-24 w-24 object-contain opacity-90"
						src={ratingImages.empty}
						alt=""
						width={96}
						height={96}
					/>
					<p className="text-sm font-medium text-muted-foreground">
						没有符合条件的对象，试试其他筛选
					</p>
				</Card>
			)}

			<div
				ref={sentinel}
				className="py-5 text-center text-xs text-muted-foreground"
			>
				{!loading &&
					!error &&
					items.length > 0 &&
					(page < pages ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="rounded-full px-5"
							onClick={loadMore}
						>
							加载更多
						</Button>
					) : (
						"每一份体验，都让榜单更有参考"
					))}
			</div>

			{rank.status === 1 && (
				<div className="fixed bottom-0 left-1/2 z-20 w-full max-w-[680px] -translate-x-1/2 border-t border-border/60 bg-background/85 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md">
					<Button
						type="button"
						className="h-11 w-full rounded-xl text-[14.5px] font-semibold shadow-sm"
						onClick={() => navigate(`/create?rankId=${rank.id}`)}
					>
						<FiPlus className="h-4 w-4" />
						添加评分对象
					</Button>
				</div>
			)}
		</LayoutGroup>
	);
}
