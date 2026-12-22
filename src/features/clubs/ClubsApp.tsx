import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
	FiAlertCircle,
	FiArrowLeft,
	FiChevronRight,
	FiEdit2,
	FiImage,
	FiList,
	FiPlus,
	FiSearch,
	FiTrash2,
	FiUsers,
	FiX,
} from "react-icons/fi";
import FailurePage from "../../components/ui/FailurePage";
import ImagePreview from "../../components/ui/ImagePreview";
import PageErrorBoundary from "../../components/ui/PageErrorBoundary";
import RequestError from "../../components/ui/RequestError";
import ThemeButton from "../../components/ui/ThemeButton";
import { Button } from "../../components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "../../components/ui/sheet";
import { Skeleton } from "../../components/ui/skeleton";
import { Textarea } from "../../components/ui/textarea";
import {
	isEmbeddedEnvironment,
	subscribeHostAuth,
} from "../../lib/host-bridge";
import { cn } from "../../lib/utils";
import EdgeSwipeBack from "../EdgeSwipeBack";
import UserProfileLink from "../user-profile";
import { readWebCache, removeWebCache, writeWebCache } from "../web-cache";
import { connect, isPreview, request, upload } from "./api";
import type { Club, ClubPage } from "./types";

const CLUBS_LIST_CACHE_KEY = "clubs.list.page1";
const CLUBS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface ClubsListCache {
	records: Club[];
	total: number;
	pages: number;
}

function readClubsCache(): ClubsListCache | null {
	if (isPreview()) return null;
	const cached = readWebCache<ClubsListCache>(
		CLUBS_LIST_CACHE_KEY,
		CLUBS_CACHE_TTL_MS,
	);
	if (
		!cached ||
		!Array.isArray(cached.records) ||
		typeof cached.total !== "number" ||
		typeof cached.pages !== "number"
	)
		return null;
	return cached;
}

type ClubsView = "list" | "detail" | "create" | "edit";
type ClubSort = "default" | "members" | "newest";
const DEFAULT_CLUB_BACKGROUND = "/community/default-club-background.svg";
const DEFAULT_CLUB_LOGO = "/community/default-club-logo.svg";

const fallbackCoverPalettes = [
	"bg-gradient-to-br from-slate-100 to-zinc-200/80 text-slate-700 dark:from-slate-800/90 dark:to-zinc-900 dark:text-slate-200",
	"bg-gradient-to-br from-sky-50 to-blue-100/80 text-sky-800 dark:from-sky-950/90 dark:to-slate-900 dark:text-sky-200",
	"bg-gradient-to-br from-emerald-50 to-teal-100/75 text-emerald-800 dark:from-emerald-950/90 dark:to-slate-900 dark:text-emerald-200",
	"bg-gradient-to-br from-amber-50 to-orange-100/70 text-amber-800 dark:from-amber-950/80 dark:to-zinc-900 dark:text-amber-200",
];

function isDefaultClubBackground(url?: string | null) {
	return !url || url.split(/[?#]/, 1)[0].endsWith(DEFAULT_CLUB_BACKGROUND);
}

function clubMonogram(name: string) {
	return name.replace(/\s+/g, "").slice(0, 2) || "社团";
}

function fallbackPalette(id: number) {
	return fallbackCoverPalettes[Math.abs(id) % fallbackCoverPalettes.length];
}

function Shell({
	children,
	mainClassName = "",
	showHeader = true,
}: {
	children: ReactNode;
	mainClassName?: string;
	showHeader?: boolean;
}) {
	const squareHref = isPreview() ? "/square/?preview=1" : "/square/";
	return (
		<div className="flex min-h-svh flex-col bg-background text-foreground">
			{showHeader && (
				<header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md embedded:hidden">
					<div className="mx-auto flex h-14 max-w-[960px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
						<a
							href={squareHref}
							className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
							aria-label="返回广场"
						>
							<FiArrowLeft className="h-4 w-4" />
							<span>广场</span>
						</a>
						<strong className="text-[15px] font-semibold tracking-tight">
							社团大厅
						</strong>
						<ThemeButton />
					</div>
				</header>
			)}
			<main
				className={cn(
					"mx-auto w-full max-w-[680px] flex-1 px-4 pb-28 pt-5 sm:px-6",
					mainClassName,
				)}
			>
				{children}
			</main>
		</div>
	);
}

function ClubLogoMark({
	logoUrl,
	name,
	size = "sm",
	className,
}: {
	logoUrl?: string | null;
	name: string;
	size?: "xs" | "sm" | "lg";
	className?: string;
}) {
	const sizeClasses = {
		xs: "h-6 w-6 rounded-full text-[9px]",
		sm: "h-9 w-9 rounded-lg text-xs",
		lg: "h-16 w-16 rounded-xl text-lg",
	}[size];

	if (logoUrl) {
		return (
			<span
				className={cn(
					"block shrink-0 overflow-hidden border border-border/60 bg-card",
					sizeClasses,
					className,
				)}
			>
				<img
					src={logoUrl}
					alt=""
					loading="lazy"
					decoding="async"
					className="h-full w-full object-cover"
				/>
			</span>
		);
	}

	return (
		<span
			className={cn(
				"grid shrink-0 place-items-center overflow-hidden border border-border/70 bg-card font-semibold tracking-tight text-foreground/85",
				sizeClasses,
				className,
			)}
		>
			{size === "xs" ? (
				<img
					src={DEFAULT_CLUB_LOGO}
					alt=""
					loading="lazy"
					className="h-full w-full bg-white object-contain p-0.5"
				/>
			) : (
				<span>{clubMonogram(name)}</span>
			)}
		</span>
	);
}

function ClubGridSkeleton() {
	return (
		<div
			className="grid grid-cols-2 gap-x-3.5 gap-y-6 sm:gap-x-4"
			role="status"
			aria-busy="true"
			aria-label="正在加载社团列表"
		>
			{Array.from({ length: 6 }).map((_, index) => (
				<div key={index} className="space-y-2.5" aria-hidden="true">
					<Skeleton className="aspect-[4/3] w-full rounded-xl bg-muted/70 ring-1 ring-black/[0.04] dark:ring-white/[0.06]" />
					<div className="space-y-1.5 px-0.5">
						<Skeleton className="h-4 w-3/4 rounded-md bg-muted/75" />
						<Skeleton className="h-3 w-full rounded-md bg-muted/60" />
						<Skeleton className="h-3 w-1/2 rounded-md bg-muted/55" />
					</div>
				</div>
			))}
		</div>
	);
}

function ClubForm({ club, onDone }: { club?: Club; onDone: () => void }) {
	const [form, setForm] = useState({
		name: club?.name ?? "",
		description: club?.description ?? "",
		memberCount: String(club?.memberCount ?? 50),
		logoUrl: club?.logoUrl ?? null,
		profileBackgroundUrl: club?.profileBackgroundUrl ?? null,
	});
	const [previews, setPreviews] = useState<{
		logo: string | null;
		background: string | null;
	}>({
		logo: club?.logoUrl ?? null,
		background: club?.profileBackgroundUrl ?? null,
	});
	const [busy, setBusy] = useState(false);
	const [uploadingScene, setUploadingScene] = useState<
		"club_avatar" | "club_background" | null
	>(null);
	const [formError, setFormError] = useState("");
	const fileInputRef = useRef<HTMLInputElement>(null);
	const pendingSceneRef = useRef<"club_avatar" | "club_background">(
		"club_avatar",
	);

	const patch = (key: string, value: unknown) =>
		setForm((current) => ({ ...current, [key]: value }));

	const choose = (scene: "club_avatar" | "club_background") => {
		if (busy || uploadingScene) return;
		pendingSceneRef.current = scene;
		setFormError("");
		const input = fileInputRef.current;
		if (!input) return;
		input.value = "";
		input.click();
	};

	const handleFileChange = async (file: File | null) => {
		if (!file || busy || uploadingScene) return;
		const scene = pendingSceneRef.current;
		setUploadingScene(scene);
		setFormError("");
		try {
			const result = await upload(file, scene, club?.clubId);
			if (result) {
				if (scene === "club_avatar") {
					patch("logoUrl", result.objectKey);
					setPreviews((current) => ({
						...current,
						logo: result.url || URL.createObjectURL(file),
					}));
				} else {
					patch("profileBackgroundUrl", result.objectKey);
					setPreviews((current) => ({
						...current,
						background: result.url || URL.createObjectURL(file),
					}));
				}
			}
		} catch (error) {
			setFormError(
				error instanceof Error ? error.message : "图片上传失败，请重试",
			);
		} finally {
			setUploadingScene(null);
		}
	};

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		if (busy || uploadingScene) return;
		const memberCount = Number(form.memberCount);
		if (
			!form.memberCount.trim() ||
			!Number.isInteger(memberCount) ||
			memberCount < 1 ||
			memberCount > 9999
		) {
			setFormError("成员规模请填写 1 到 9999 之间的整数");
			return;
		}
		setFormError("");
		setBusy(true);
		try {
			await request(
				"clubs",
				{ ...(club ? { clubId: club.clubId } : {}), ...form, memberCount },
				club ? "PUT" : "POST",
			);
			onDone();
		} catch (error) {
			setFormError(
				error instanceof Error ? error.message : "提交失败，请稍后重试",
			);
		} finally {
			setBusy(false);
		}
	};

	return (
		<form className="pb-24 pt-4" onSubmit={submit}>
			<p className="pb-5 text-xs leading-relaxed text-muted-foreground">
				{club
					? "更新社团公开资料，保存后将立即同步到社团主页。"
					: "填写社团基本信息并提交审核，通过后将在社团大厅展示。"}
			</p>

			<fieldset
				className="divide-y divide-border/65 border-t border-border/65 p-0"
				disabled={busy || Boolean(uploadingScene)}
			>
				<section className="space-y-4 py-5">
					<p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
						01 · 基础档案
					</p>
					<div className="space-y-1.5">
						<div className="flex items-center justify-between">
							<label
								htmlFor="club-name"
								className="text-sm font-medium text-foreground"
							>
								社团名称
							</label>
							<span className="font-mono text-[11px] tabular-nums text-muted-foreground">
								{form.name.length}/50
							</span>
						</div>
						<Input
							id="club-name"
							required
							minLength={2}
							maxLength={50}
							enterKeyHint="next"
							autoComplete="off"
							placeholder="输入社团全称（2-50字）"
							className="h-11 rounded-lg border-border/80 bg-card shadow-none"
							value={form.name}
							onChange={(e) => patch("name", e.target.value)}
						/>
					</div>

					<div className="space-y-1.5">
						<label
							htmlFor="club-member-count"
							className="block text-sm font-medium text-foreground"
						>
							成员规模（人）
						</label>
						<Input
							id="club-member-count"
							required
							type="text"
							inputMode="numeric"
							pattern="[0-9]*"
							enterKeyHint="next"
							autoComplete="off"
							maxLength={4}
							placeholder="1-9999"
							className="h-11 rounded-lg border-border/80 bg-card tabular-nums shadow-none"
							value={form.memberCount}
							onChange={(e) =>
								patch(
									"memberCount",
									e.target.value.replace(/\D/g, "").slice(0, 4),
								)
							}
						/>
					</div>
				</section>

				<section className="space-y-2 py-5">
					<div className="flex items-center justify-between">
						<label
							htmlFor="club-description"
							className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary"
						>
							02 · 社团简介
						</label>
						<span className="font-mono text-[11px] tabular-nums text-muted-foreground">
							{form.description.length}/500
						</span>
					</div>
					<Textarea
						id="club-description"
						required
						maxLength={500}
						rows={5}
						placeholder="介绍一下社团的特色活动、日常氛围与招新方式…"
						className="rounded-lg border-border/80 bg-card leading-relaxed shadow-none"
						value={form.description}
						onChange={(e) => patch("description", e.target.value)}
					/>
				</section>

				<section className="space-y-3 py-5">
					<input
						ref={fileInputRef}
						type="file"
						accept="image/*"
						className="sr-only"
						tabIndex={-1}
						aria-hidden="true"
						onChange={(event) =>
							void handleFileChange(event.target.files?.[0] || null)
						}
					/>
					<p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
						03 · 形象视觉（选填）
					</p>
					<div className="grid grid-cols-2 gap-3">
						<button
							type="button"
							onClick={() => choose("club_avatar")}
							className="group relative flex h-28 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-border bg-card text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground active:scale-[0.985]"
						>
							{previews.logo ? (
								<>
									<img
										src={previews.logo}
										alt="社团 Logo 预览"
										className="absolute inset-0 h-full w-full object-cover"
									/>
									<span className="relative z-10 rounded-md bg-black/65 px-2.5 py-1 text-[11px] text-white backdrop-blur-sm">
										{uploadingScene === "club_avatar" ? "上传中…" : "更换 Logo"}
									</span>
								</>
							) : (
								<>
									<FiImage className="h-5 w-5 text-primary/80" />
									<span>
										{uploadingScene === "club_avatar" ? "上传中…" : "上传 Logo"}
									</span>
								</>
							)}
						</button>

						<button
							type="button"
							onClick={() => choose("club_background")}
							className="group relative flex h-28 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-border bg-card text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground active:scale-[0.985]"
						>
							{previews.background ? (
								<>
									<img
										src={previews.background}
										alt="社团背景预览"
										className="absolute inset-0 h-full w-full object-cover"
									/>
									<span className="relative z-10 rounded-md bg-black/65 px-2.5 py-1 text-[11px] text-white backdrop-blur-sm">
										{uploadingScene === "club_background"
											? "上传中…"
											: "更换封面"}
									</span>
								</>
							) : (
								<>
									<FiImage className="h-5 w-5 text-primary/80" />
									<span>
										{uploadingScene === "club_background"
											? "上传中…"
											: "上传封面图"}
									</span>
								</>
							)}
						</button>
					</div>
				</section>
			</fieldset>

			{formError && (
				<div
					role="alert"
					className="mt-2 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
				>
					<FiAlertCircle className="h-4 w-4 shrink-0" />
					<span>{formError}</span>
				</div>
			)}

			<div className="fixed bottom-0 left-1/2 z-20 w-full max-w-[680px] -translate-x-1/2 border-t border-border/60 bg-background/85 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md">
				<Button
					type="submit"
					className="h-11 w-full rounded-lg text-[14.5px] font-semibold shadow-sm"
					disabled={busy || Boolean(uploadingScene)}
				>
					{busy
						? "提交中…"
						: uploadingScene
							? "图片上传中…"
							: club
								? "保存修改"
								: "提交审核"}
				</Button>
			</div>
		</form>
	);
}

const useIsomorphicLayoutEffect =
	typeof document !== "undefined" ? useLayoutEffect : useEffect;

function ClubsAppContent() {
	const scrollPositions = useRef(new Map<number, number>());
	const currentDepthRef = useRef(0);
	const pendingScrollRef = useRef<number | null>(null);
	const [directoryOpen, setDirectoryOpen] = useState(false);
	const [directorySearch, setDirectorySearch] = useState("");
	const [searchQuery, setSearchQuery] = useState("");
	const [sortBy, setSortBy] = useState<ClubSort>("default");
	const [createHidden, setCreateHidden] = useState(false);
	const [refreshingDetail, setRefreshingDetail] = useState(false);
	const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const detailRequest = useRef(false);
	const [clubs, setClubs] = useState<Club[]>([]);
	const clubsRef = useRef(clubs);
	clubsRef.current = clubs;
	const [selected, setSelected] = useState<Club | null>(null);
	const [editing, setEditing] = useState<Club>();
	const [currentUid, setCurrentUid] = useState<number | null>(null);
	const [error, setError] = useState("");
	const [retry, setRetry] = useState(0);
	const [page, setPage] = useState(0);
	const [pages, setPages] = useState(1);
	const [total, setTotal] = useState(0);
	const [hasLoaded, setHasLoaded] = useState(false);
	const [loading, setLoading] = useState(true);
	const pendingReload = useRef(false);
	const [view, setView] = useState<ClubsView>(() => {
		const route = typeof window !== "undefined" ? window.location.hash : "";
		return /^#clubs-detail\/[1-9]\d*$/.test(route) ? "detail" : "list";
	});

	// 水合完成后在首帧绘制前同步回填本地缓存，确保构建期静态骨架与水合 DOM 100% 一致
	useIsomorphicLayoutEffect(() => {
		const cached = readClubsCache();
		if (!cached) return;
		clubsRef.current = cached.records;
		setClubs(cached.records);
		setPage(1);
		setPages(cached.pages);
		setTotal(cached.total);
		setHasLoaded(true);
		setLoading(false);
	}, []);
	const [detailLoading, setDetailLoading] = useState(false);
	const [detailError, setDetailError] = useState("");
	const [detailRetry, setDetailRetry] = useState(0);

	useEffect(() => {
		if (view !== "detail" || selected) return;
		const id = Number(window.location.hash.split("/")[1]);
		if (!Number.isSafeInteger(id) || id <= 0) return;
		let active = true;
		setDetailLoading(true);
		request<Club>(`clubs/${id}`)
			.then((club) => {
				if (active) setSelected(club);
			})
			.catch((error) => {
				if (active)
					setDetailError(
						error instanceof Error ? error.message : "社团加载失败",
					);
			})
			.finally(() => {
				if (active) setDetailLoading(false);
			});
		return () => {
			active = false;
		};
	}, [view, selected, detailRetry]);

	const busy = useRef(false);
	const listGeneration = useRef(0);
	const lastListRequest = useRef({ next: 1, reset: true });

	useEffect(() => {
		setCreateHidden(false);
		if (view !== "list") return;
		let previousY = Math.max(0, window.scrollY);
		let idleTimer: ReturnType<typeof setTimeout> | undefined;
		const onScroll = () => {
			const currentY = Math.max(0, window.scrollY);
			if (currentY > previousY + 4) setCreateHidden(true);
			else if (currentY < previousY - 4) setCreateHidden(false);
			previousY = currentY;
			clearTimeout(idleTimer);
			idleTimer = setTimeout(() => setCreateHidden(false), 220);
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			window.removeEventListener("scroll", onScroll);
			clearTimeout(idleTimer);
		};
	}, [view]);

	const selectedImageIsDefault = isDefaultClubBackground(
		selected?.profileBackgroundUrl,
	);
	const selectedImage = selectedImageIsDefault
		? DEFAULT_CLUB_BACKGROUND
		: selected?.profileBackgroundUrl || DEFAULT_CLUB_BACKGROUND;

	const visibleClubs = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		const filtered = q
			? clubs.filter(
					(club) =>
						club.name.toLowerCase().includes(q) ||
						club.description?.toLowerCase().includes(q) ||
						club.ownerNickname?.toLowerCase().includes(q),
				)
			: clubs;
		if (sortBy === "members") {
			return [...filtered].sort((a, b) => b.memberCount - a.memberCount);
		}
		if (sortBy === "newest") {
			return [...filtered].sort((a, b) => b.clubId - a.clubId);
		}
		return filtered;
	}, [clubs, searchQuery, sortBy]);

	const filteredDirectoryClubs = useMemo(() => {
		const q = directorySearch.trim().toLowerCase();
		if (!q) return clubs;
		return clubs.filter((club) => club.name.toLowerCase().includes(q));
	}, [clubs, directorySearch]);

	const load = async (
		next = 1,
		reset = true,
		generation = listGeneration.current,
	) => {
		if (!reset && busy.current) return;
		busy.current = true;
		lastListRequest.current = { next, reset };
		setLoading(true);
		try {
			const result = await request<ClubPage<Club>>("clubs", {
				page: next,
				size: 20,
			});
			if (generation !== listGeneration.current) return;
			setClubs((current) =>
				reset
					? result.records
					: [
							...current,
							...result.records.filter(
								(club) => !current.some((item) => item.clubId === club.clubId),
							),
						],
			);
			setPage(result.current);
			setPages(result.pages);
			setTotal(result.total);
			setError("");
			if (reset && next === 1 && !isPreview()) {
				writeWebCache(CLUBS_LIST_CACHE_KEY, {
					records: result.records,
					total: result.total,
					pages: result.pages,
				});
			}
		} catch (e) {
			if (generation === listGeneration.current)
				setError(
					e instanceof Error && e.message === "Failed to fetch"
						? "网络连接失败，请检查 API 服务后重试"
						: e instanceof Error
							? e.message
							: "加载失败",
				);
		} finally {
			if (generation === listGeneration.current) {
				busy.current = false;
				setLoading(false);
				setHasLoaded(true);
			}
		}
	};

	useEffect(() => {
		let active = true;
		const previousRestoration = window.history.scrollRestoration;
		if ("scrollRestoration" in window.history) {
			window.history.scrollRestoration = "manual";
		}
		const initialDepth = Number(window.history.state?.clubsDepth) || 0;
		currentDepthRef.current = initialDepth;
		if (window.history.state?.clubsDepth == null) {
			window.history.replaceState(
				{ ...window.history.state, clubsView: view, clubsDepth: initialDepth },
				"",
			);
		}
		const onScroll = () => {
			if (pendingScrollRef.current === null) {
				scrollPositions.current.set(currentDepthRef.current, window.scrollY);
			}
		};
		const onPopState = (event: PopStateEvent) => {
			const next = (event.state?.clubsView as ClubsView | undefined) || "list";
			const nextDepth = Number(event.state?.clubsDepth) || 0;
			currentDepthRef.current = nextDepth;
			const shouldReload = next === "list" && pendingReload.current;
			pendingScrollRef.current = shouldReload
				? 0
				: (scrollPositions.current.get(nextDepth) ?? 0);
			setView(next);
			if (next === "list") {
				setSelected(null);
				setEditing(undefined);
				if (shouldReload) {
					pendingReload.current = false;
					void load(1, true);
				}
			} else if (next === "detail" && typeof event.state?.clubId === "number") {
				const matched = clubsRef.current.find(
					(item) => item.clubId === event.state.clubId,
				);
				if (matched) setSelected(matched);
			}
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("popstate", onPopState);
		const initialize = () => {
			const generation = ++listGeneration.current;
			setCurrentUid(null);
			if (!clubsRef.current.length) {
				setTotal(0);
				setHasLoaded(false);
				setLoading(true);
			}
			void connect()
				.then((session) => {
					if (active && generation === listGeneration.current) {
						setCurrentUid(session.uid);
					}
				})
				.catch(() => {});
			void load(1, true, generation);
		};
		const onAuthChanged = () => initialize();
		const stopAuth = subscribeHostAuth(onAuthChanged);
		initialize();
		return () => {
			active = false;
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("popstate", onPopState);
			if ("scrollRestoration" in window.history && previousRestoration) {
				window.history.scrollRestoration = previousRestoration;
			}
			stopAuth();
		};
	}, [retry]);

	useIsomorphicLayoutEffect(() => {
		if (pendingScrollRef.current === null) return;
		const target = pendingScrollRef.current;
		pendingScrollRef.current = null;
		window.scrollTo({ top: target, behavior: "instant" });
	}, [view, selected?.clubId]);

	const refreshDetail = async () => {
		if (!selected || detailRequest.current) return;
		const id = selected.clubId;
		detailRequest.current = true;
		setRefreshingDetail(true);
		try {
			const club = await request<Club>(`clubs/${id}`);
			setSelected((current) => (current?.clubId === id ? club : current));
			setClubs((current) =>
				current.map((item) => (item.clubId === id ? club : item)),
			);
			setError("");
		} catch (error) {
			setError(error instanceof Error ? error.message : "刷新失败，请重试");
		} finally {
			detailRequest.current = false;
			setRefreshingDetail(false);
		}
	};

	const enterView = (next: ClubsView, club?: Club) => {
		const currentDepth = Number(window.history.state?.clubsDepth) || 0;
		scrollPositions.current.set(currentDepth, window.scrollY);
		const nextDepth = currentDepth + 1;
		currentDepthRef.current = nextDepth;
		pendingScrollRef.current = 0;
		window.history.pushState(
			{
				clubsView: next,
				clubId: club?.clubId || selected?.clubId,
				clubsDepth: nextDepth,
			},
			"",
			`#clubs-${next}${club?.clubId || selected?.clubId ? `/${club?.clubId || selected?.clubId}` : ""}`,
		);
		if (club) setSelected(club);
		setError("");
		setDirectoryOpen(false);
		setView(next);
	};

	const leaveView = () => {
		if (view === "list") return;
		if (!(Number(window.history.state?.clubsDepth) > 0)) {
			window.history.replaceState(
				{ clubsView: "list", clubsDepth: 0 },
				"",
				window.location.pathname + window.location.search,
			);
			setView("list");
			setSelected(null);
			return;
		}
		window.history.back();
	};

	const refresh = () => {
		removeWebCache(CLUBS_LIST_CACHE_KEY);
		setDeleteDialogOpen(false);
		const depth = Number(window.history.state?.clubsDepth) || 0;
		if (depth > 0) {
			pendingReload.current = true;
			window.history.go(-depth);
			return;
		}
		setSelected(null);
		setEditing(undefined);
		setView("list");
		window.history.replaceState(
			{ clubsView: "list", clubsDepth: 0 },
			"",
			window.location.pathname + window.location.search,
		);
		void load(1, true);
	};

	const confirmDissolve = async () => {
		if (!selected || deleting) return;
		setDeleting(true);
		try {
			await request(`clubs/delete/${selected.clubId}`, {}, "DELETE");
			refresh();
		} catch (err) {
			setError(err instanceof Error ? err.message : "解散社团失败，请重试");
			setDeleteDialogOpen(false);
		} finally {
			setDeleting(false);
		}
	};

	if (view === "list" && error && !clubs.length)
		return (
			<FailurePage
				title="社团大厅"
				error={error}
				retry={() => setRetry((value) => value + 1)}
				busy={loading}
			/>
		);

	if (view === "detail" && !selected)
		return (
			<FailurePage
				title="社团详情"
				error={detailError}
				loadingText="正在加载社团详情…"
				retry={() => setDetailRetry((value) => value + 1)}
				busy={detailLoading || !detailError}
				onBack={leaveView}
			/>
		);

	if (view === "create" || view === "edit")
		return (
			<Shell mainClassName="pt-5" showHeader={false}>
				<EdgeSwipeBack enabled onBack={leaveView} />
				<div className="club-view-panel" key={view}>
					<h1 className="text-[22px] font-bold leading-tight tracking-[-0.03em] text-foreground">
						{view === "create" ? "注册社团" : "编辑社团"}
					</h1>
					<ClubForm
						club={view === "edit" ? editing : undefined}
						onDone={refresh}
					/>
				</div>
			</Shell>
		);

	if (view === "detail" && selected)
		return (
			<Shell mainClassName="pt-0 pb-16" showHeader={false}>
				<EdgeSwipeBack enabled onBack={leaveView} />
				<div className="club-view-panel" key={`detail-${selected.clubId}`}>
					{/* Full-Bleed Magazine Cover */}
					<div className="-mx-4 sm:-mx-6">
						{selectedImageIsDefault ? (
							<div
								className={cn(
									"relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden sm:aspect-[21/9]",
									fallbackPalette(selected.clubId),
								)}
							>
								<span
									aria-hidden="true"
									className="pointer-events-none absolute inset-0 opacity-20 [background-image:repeating-linear-gradient(-45deg,currentColor_0,currentColor_1px,transparent_1px,transparent_16px)]"
								/>
								<span className="relative text-5xl font-bold tracking-[0.22em] opacity-20">
									{clubMonogram(selected.name)}
								</span>
							</div>
						) : (
							<ImagePreview
								images={[{ src: selectedImage, alt: `${selected.name}背景` }]}
							>
								<button
									type="button"
									aria-label={`查看${selected.name}图片`}
									className="relative block aspect-[16/9] w-full overflow-hidden bg-muted text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:aspect-[21/9]"
								>
									<img
										src={selectedImage}
										alt={selected.name}
										className="h-full w-full object-cover"
									/>
									<span
										aria-hidden="true"
										className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent"
									/>
								</button>
							</ImagePreview>
						)}
					</div>

					{/* Borderless Editorial Profile Content */}
					{error && (
						<div className="pt-4">
							<RequestError
								error={error}
								retry={() => void refreshDetail()}
								busy={refreshingDetail}
							/>
						</div>
					)}

					<div className="flex items-center gap-3.5 py-5">
						<div className="shrink-0">
							{selected.logoUrl ? (
								<ImagePreview
									images={[
										{ src: selected.logoUrl, alt: `${selected.name}头像` },
									]}
								>
									<span className="block h-16 w-16 overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm">
										<img
											src={selected.logoUrl}
											alt=""
											className="h-full w-full object-cover"
										/>
									</span>
								</ImagePreview>
							) : (
								<span className="grid h-16 w-16 place-items-center rounded-xl border border-border/75 bg-card text-lg font-bold tracking-tight text-foreground shadow-sm">
									{clubMonogram(selected.name)}
								</span>
							)}
						</div>
						<div className="min-w-0 flex-1">
							<h1 className="text-[21px] font-bold leading-snug tracking-[-0.025em] text-foreground sm:text-[23px]">
								{selected.name}
							</h1>
							<div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
								<span className="inline-flex items-center gap-1 font-semibold tabular-nums text-foreground">
									<FiUsers className="h-3.5 w-3.5 text-primary" />
									{selected.memberCount} 位成员
								</span>
								<span className="text-border">·</span>
								<span className="inline-flex items-center gap-1">
									<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
									吉大校园社团
								</span>
							</div>
						</div>
					</div>

					{/* Section 01: About */}
					<section className="border-t border-border/65 py-5">
						<h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
							01 · 社团简介
						</h3>
						<p className="mt-3 whitespace-pre-wrap border-l-2 border-primary/60 pl-3.5 text-[14.5px] leading-[1.85] text-foreground/90">
							{selected.description}
						</p>
					</section>

					{/* Section 02: Leadership */}
					<section className="border-t border-border/65 py-5">
						<h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
							02 · 主要成员
						</h3>
						<div className="mt-3.5 flex items-center gap-3.5">
							<UserProfileLink
								uid={selected.ownerUid}
								name={selected.ownerNickname || "社长"}
								className="shrink-0 overflow-hidden rounded-full ring-1 ring-border/80 transition-transform active:scale-95"
							>
								<img
									src={selected.ownerAvatar || "/community/default-avatar.svg"}
									alt=""
									className="h-11 w-11 rounded-full bg-muted object-cover"
								/>
							</UserProfileLink>
							<div className="min-w-0 flex-1">
								<div className="flex items-center gap-2">
									<strong className="truncate text-[15px] font-semibold text-foreground">
										{selected.ownerNickname || "未知"}
									</strong>
									<span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-primary">
										社长
									</span>
								</div>
								{isEmbeddedEnvironment() && (
									<p className="mt-0.5 text-xs text-muted-foreground">
										轻点头像查看个人主页
									</p>
								)}
							</div>
						</div>
					</section>

					{/* Owner Management */}
					{currentUid === selected.ownerUid && (
						<div className="grid grid-cols-2 gap-3 border-t border-border/65 pt-5">
							<Button
								variant="outline"
								className="h-11 rounded-lg border-border/80 bg-card font-semibold shadow-none hover:bg-muted/60"
								onClick={() => {
									setEditing(selected);
									enterView("edit");
								}}
							>
								<FiEdit2 className="h-4 w-4" />
								编辑资料
							</Button>
							<Button
								variant="outline"
								className="h-11 rounded-lg border-destructive/30 bg-card font-semibold text-destructive shadow-none hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
								onClick={() => setDeleteDialogOpen(true)}
							>
								<FiTrash2 className="h-4 w-4" />
								解散社团
							</Button>
						</div>
					)}
				</div>

				<Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
					<DialogContent className="max-w-sm rounded-xl">
						<DialogHeader>
							<DialogTitle>确定解散该社团吗？</DialogTitle>
							<DialogDescription>
								解散后「{selected.name}」的展示页面将被移除，该操作无法撤销。
							</DialogDescription>
						</DialogHeader>
						<DialogFooter className="gap-2 sm:gap-0">
							<Button
								variant="outline"
								className="rounded-lg"
								disabled={deleting}
								onClick={() => setDeleteDialogOpen(false)}
							>
								取消
							</Button>
							<Button
								variant="destructive"
								className="rounded-lg"
								disabled={deleting}
								onClick={() => void confirmDissolve()}
							>
								{deleting ? "解散中…" : "确认解散"}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</Shell>
		);

	return (
		<Shell>
			{/* Directory Sheet */}
			<Sheet open={directoryOpen} onOpenChange={setDirectoryOpen}>
				<SheetContent side="right" className="p-0">
					<SheetHeader>
						<SheetTitle>全部社团</SheetTitle>
						<SheetDescription>
							共 {hasLoaded ? total : "…"} 个吉大校园社团
						</SheetDescription>
					</SheetHeader>
					<div className="border-b border-border/60 px-4 py-3">
						<form
							className="relative"
							onSubmit={(e) => {
								e.preventDefault();
								(document.activeElement as HTMLElement | null)?.blur();
							}}
						>
							<FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
							<Input
								type="search"
								enterKeyHint="search"
								autoComplete="off"
								aria-label="快速查找社团"
								value={directorySearch}
								onChange={(e) => setDirectorySearch(e.target.value)}
								placeholder="快速查找社团…"
								className="h-9 rounded-lg border-transparent bg-muted/60 pl-9 pr-8 text-base shadow-none focus-visible:border-border focus-visible:bg-card sm:text-sm"
							/>
							{directorySearch && (
								<button
									type="button"
									aria-label="清空目录搜索"
									onClick={() => setDirectorySearch("")}
									className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
								>
									<FiX className="h-3.5 w-3.5" />
								</button>
							)}
						</form>
					</div>
					<nav
						className="flex-1 overflow-y-auto px-2 py-2 pb-[calc(1rem+env(safe-area-inset-bottom))]"
						aria-label="全部社团"
					>
						{filteredDirectoryClubs.map((club) => (
							<button
								key={club.clubId}
								type="button"
								onClick={() => enterView("detail", club)}
								className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted/70 active:bg-muted"
							>
								<ClubLogoMark
									logoUrl={club.logoUrl}
									name={club.name}
									size="sm"
								/>
								<div className="min-w-0 flex-1">
									<span className="block truncate text-sm font-semibold text-foreground">
										{club.name}
									</span>
									<span className="block text-[11px] tabular-nums text-muted-foreground">
										{club.memberCount} 位成员
									</span>
								</div>
								<FiChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
							</button>
						))}
						{loading && (
							<p className="py-4 text-center text-xs text-muted-foreground">
								正在加载社团…
							</p>
						)}
						{error && (
							<p role="alert" className="p-3 text-xs text-destructive">
								{error}
							</p>
						)}
						{!loading && !filteredDirectoryClubs.length && (
							<p className="py-8 text-center text-xs text-muted-foreground">
								{directorySearch ? "未找到匹配的社团" : "暂无社团"}
							</p>
						)}
						{!loading && page < pages && (
							<div className="p-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="w-full rounded-lg"
									onClick={() => void load(page + 1, false)}
								>
									加载更多社团
								</Button>
							</div>
						)}
					</nav>
				</SheetContent>
			</Sheet>

			{/* Editorial Hall Header */}
			<section className="space-y-4 pb-4">
				<div className="flex items-end justify-between gap-3">
					<div className="min-w-0">
						<h1 className="text-[26px] font-bold leading-none tracking-[-0.035em] text-foreground">
							社团大厅
						</h1>
						<p className="mt-1.5 text-[13px] text-muted-foreground">
							来这里，发现志趣相投的同学
						</p>
					</div>
					<div className="flex shrink-0 items-center gap-2">
						{hasLoaded ? (
							<span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
								{`${String(total).padStart(2, "0")} 社团`}
							</span>
						) : (
							<Skeleton
								className="h-3.5 w-12 rounded-md bg-muted/70"
								aria-hidden="true"
							/>
						)}
						<Button
							type="button"
							variant="outline"
							size="icon"
							className="h-8 w-8 rounded-lg border-border/75 bg-card shadow-none"
							aria-label="打开全部社团"
							aria-haspopup="dialog"
							aria-expanded={directoryOpen}
							onClick={() => setDirectoryOpen(true)}
						>
							<FiList className="h-4 w-4" />
						</Button>
					</div>
				</div>

				{/* Compact Search + Hairline Sort Tabs */}
				<div className="space-y-3">
					<form
						role="search"
						className="relative"
						onSubmit={(e) => {
							e.preventDefault();
							(document.activeElement as HTMLElement | null)?.blur();
						}}
					>
						<FiSearch
							aria-hidden="true"
							className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
						/>
						<Input
							type="search"
							enterKeyHint="search"
							autoComplete="off"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							placeholder="搜索社团名称、简介或社长…"
							aria-label="搜索社团"
							className="h-10 rounded-lg border-border/65 bg-card pl-9 pr-8 text-base shadow-none focus-visible:border-primary/60 focus-visible:ring-0 sm:text-sm"
						/>
						{searchQuery && (
							<button
								type="button"
								aria-label="清空搜索"
								onClick={() => setSearchQuery("")}
								className="absolute right-2.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
							>
								<FiX className="h-3 w-3" />
							</button>
						)}
					</form>

					<div
						className="flex items-center gap-5 border-b border-border/65"
						role="group"
						aria-label="排序方式"
					>
						{(
							[
								["default", "综合推荐"],
								["members", "人气优先"],
								["newest", "最新加入"],
							] as const
						).map(([key, label]) => {
							const active = sortBy === key;
							return (
								<button
									key={key}
									type="button"
									aria-pressed={active}
									onClick={() => setSortBy(key)}
									className={cn(
										"relative pb-2.5 text-[13px] font-medium transition-colors",
										active
											? "font-semibold text-foreground"
											: "text-muted-foreground hover:text-foreground",
									)}
								>
									{label}
									{active && (
										<span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-primary" />
									)}
								</button>
							);
						})}
					</div>
				</div>
			</section>

			{/* Borderless Magazine Gallery Grid */}
			<div className="club-view-panel club-view-panel--list pt-1" key="list">
				{error && (
					<div className="mb-4">
						<RequestError
							error={error}
							retry={() =>
								void load(
									lastListRequest.current.next,
									lastListRequest.current.reset,
								)
							}
							busy={loading}
						/>
					</div>
				)}

				{loading && clubs.length === 0 ? (
					<ClubGridSkeleton />
				) : visibleClubs.length === 0 ? (
					<div className="border-y border-dashed border-border py-14 text-center">
						<FiUsers className="mx-auto mb-2.5 h-6 w-6 text-muted-foreground/70" />
						<p className="text-sm font-semibold text-foreground">
							{searchQuery ? "没有找到匹配的社团" : "暂时还没有社团"}
						</p>
						<p className="mt-1 text-xs text-muted-foreground">
							{searchQuery
								? "试试换个关键词，或清除搜索条件"
								: "欢迎注册第一个吉大校园社团"}
						</p>
						{searchQuery && (
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="mt-4 rounded-lg"
								onClick={() => setSearchQuery("")}
							>
								清除搜索
							</Button>
						)}
					</div>
				) : (
					<div className="grid grid-cols-2 gap-x-3.5 gap-y-6 sm:gap-x-4">
						{visibleClubs.map((club) => {
							const isDefaultBg = isDefaultClubBackground(
								club.profileBackgroundUrl,
							);
							return (
								<button
									key={club.clubId}
									type="button"
									onClick={() => enterView("detail", club)}
									className="group flex flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 active:opacity-85"
								>
									{/* Crisp Framed Cover (No Outer Card Box) */}
									<div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
										{isDefaultBg ? (
											<div
												className={cn(
													"relative flex h-full w-full items-center justify-center",
													fallbackPalette(club.clubId),
												)}
											>
												<span
													aria-hidden="true"
													className="pointer-events-none absolute inset-0 opacity-20 [background-image:repeating-linear-gradient(-45deg,currentColor_0,currentColor_1px,transparent_1px,transparent_14px)]"
												/>
												<span className="relative text-2xl font-bold tracking-[0.14em] opacity-80">
													{clubMonogram(club.name)}
												</span>
											</div>
										) : (
											<>
												<img
													src={club.profileBackgroundUrl ?? undefined}
													alt=""
													loading="lazy"
													decoding="async"
													className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
												/>
												<span
													aria-hidden="true"
													className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 to-transparent"
												/>
											</>
										)}

										{/* Overlapping Bottom-Left Logo + Bottom-Right Count */}
										<div className="absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
											<ClubLogoMark
												logoUrl={club.logoUrl}
												name={club.name}
												size="xs"
												className="border-white/80 shadow-sm"
											/>
											<span
												className={cn(
													"rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums",
													isDefaultBg
														? "bg-background/90 text-foreground"
														: "bg-black/70 text-white",
												)}
											>
												{club.memberCount}人
											</span>
										</div>
									</div>

									{/* Direct Canvas Typography */}
									<div className="px-0.5 pt-2.5">
										<strong className="line-clamp-1 text-[14.5px] font-semibold leading-snug tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
											{club.name}
										</strong>
										{club.description && (
											<p className="mt-0.5 line-clamp-1 text-[12px] text-muted-foreground">
												{club.description}
											</p>
										)}
										<p className="mt-1 text-[11px] text-muted-foreground/75">
											社长 · {club.ownerNickname || "未知"}
										</p>
									</div>
								</button>
							);
						})}
					</div>
				)}

				{loading && clubs.length > 0 && !error && (
					<p className="py-5 text-center text-xs text-muted-foreground">
						正在加载更多社团…
					</p>
				)}

				{!error && clubs.length > 0 && page < pages && (
					<div className="mt-6 flex justify-center">
						<Button
							type="button"
							variant="outline"
							className="h-10 min-w-[152px] rounded-lg border-border/80 bg-card px-6 text-sm font-medium shadow-none"
							disabled={loading}
							onClick={() => void load(page + 1, false)}
						>
							{loading ? "加载中…" : "加载更多社团"}
						</Button>
					</div>
				)}
			</div>

			{/* Crisp Floating Create Button */}
			{currentUid != null && !error && (
				<button
					type="button"
					onClick={() => enterView("create")}
					aria-hidden={createHidden}
					tabIndex={createHidden ? -1 : 0}
					className={cn(
						"fixed bottom-[calc(22px+env(safe-area-inset-bottom))] left-1/2 z-20 inline-flex h-11 min-w-[144px] -translate-x-1/2 items-center justify-center gap-1.5 rounded-full bg-zinc-950 px-5 text-sm font-semibold text-white shadow-[0_10px_28px_-6px_rgba(0,0,0,0.35)] transition-[transform,opacity] duration-200 hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95 dark:bg-white dark:text-zinc-950",
						createHidden &&
							"pointer-events-none translate-y-[calc(100%+40px+env(safe-area-inset-bottom))] opacity-0",
					)}
				>
					<FiPlus className="h-4 w-4" />
					<span>注册社团</span>
				</button>
			)}
		</Shell>
	);
}

export default function ClubsApp() {
	return (
		<PageErrorBoundary title="社团大厅">
			<ClubsAppContent />
		</PageErrorBoundary>
	);
}
