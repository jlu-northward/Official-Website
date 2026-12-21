import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
	type ReactNode,
} from "react";
import { FiArrowUp, FiImage, FiMapPin, FiX } from "react-icons/fi";
import AppLink from "../../components/ui/AppLink";
import ErrorMessage from "../../components/ui/RequestError";
import { Skeleton } from "../../components/ui/skeleton";
import { cn } from "../../lib/utils";
import {
	locationText,
	navigate,
	safeImage,
	scoreText,
	type Subject,
	type Upload,
} from "./types";
import { uploadImages } from "./upload";

export { ErrorMessage };

export function Loading({ rows = 3 }: { rows?: number }) {
	return (
		<div className="space-y-3 py-2" role="status" aria-label="正在加载">
			{Array.from({ length: rows }).map((_, index) => (
				<div key={index} className="flex items-center gap-3 px-1 py-1.5">
					<Skeleton className="h-14 w-14 shrink-0 rounded-xl" />
					<div className="min-w-0 flex-1 space-y-2">
						<Skeleton className="h-4 w-3/5 rounded-md" />
						<Skeleton className="h-3 w-4/5 rounded-md" />
					</div>
					<div className="flex flex-col items-end gap-1.5">
						<Skeleton className="h-6 w-10 rounded-md" />
						<Skeleton className="h-2.5 w-12 rounded-md" />
					</div>
				</div>
			))}
		</div>
	);
}

export function Cover({
	src,
	title,
	className = "",
	fallbackSrc,
	onError,
}: {
	src?: string | null;
	title: string;
	className?: string;
	fallbackSrc?: string;
	onError?(): void;
}) {
	const [failed, setFailed] = useState(false);
	useEffect(() => setFailed(false), [src]);
	const safeSrc = safeImage(src);
	return safeSrc && !failed ? (
		<img
			className={cn(
				"rate-cover block h-14 w-14 shrink-0 rounded-xl bg-muted object-cover",
				className,
			)}
			src={safeSrc}
			alt={title}
			loading="lazy"
			decoding="async"
			onError={() => {
				setFailed(true);
				onError?.();
			}}
		/>
	) : fallbackSrc ? (
		<img
			className={cn(
				"rate-cover block h-14 w-14 shrink-0 rounded-xl bg-muted object-cover",
				className,
			)}
			src={fallbackSrc}
			alt={title}
			loading="lazy"
			decoding="async"
		/>
	) : (
		<span
			className={cn(
				"rate-cover rate-cover-empty grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-muted text-sm font-semibold text-muted-foreground",
				className,
			)}
			aria-label={title}
		>
			<span aria-hidden="true">{title.replace(/\s/g, "").slice(0, 2)}</span>
		</span>
	);
}

function PositionLabel({ index }: { index: number }) {
	const styles = [
		"bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300",
		"bg-slate-400/15 text-slate-600 ring-1 ring-slate-400/30 dark:text-slate-300",
		"bg-orange-500/15 text-orange-700 ring-1 ring-orange-500/30 dark:text-orange-300",
	][index];
	return (
		<span
			className={cn(
				"inline-flex h-[19px] min-w-[20px] shrink-0 items-center justify-center rounded-md px-1 text-[11px] font-bold tabular-nums",
				styles || "bg-muted text-muted-foreground",
			)}
			aria-label={`第${index + 1}名`}
		>
			{index + 1}
		</span>
	);
}

// App 内嵌态下用无 href 的语义链接节点执行同页导航，彻底杜绝 iOS WKWebView 长按弹出“打开网站”预览。
export function RouteLink({
	to,
	className,
	onClick,
	children,
}: {
	to: string;
	className?: string;
	onClick?(): void;
	children: ReactNode;
}) {
	return (
		<AppLink
			href={`#${to}`}
			className={className}
			onClick={onClick}
			onNavigate={() => navigate(to)}
		>
			{children}
		</AppLink>
	);
}

export function SubjectRow({
	subject,
	campuses,
	index,
	preview = false,
}: {
	subject: Subject;
	campuses: string[];
	index?: number;
	preview?: boolean;
}) {
	const loc = locationText(subject, campuses);
	const rated = (subject.totalCount ?? 0) > 0;
	return (
		<RouteLink
			to={`/subjects/${subject.id}`}
			className={cn(
				"group flex items-center gap-3 outline-none transition-colors hover:bg-muted/35 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-muted/60",
				preview ? "px-3.5 py-3" : "px-3.5 py-3.5 sm:px-4",
			)}
		>
			<Cover
				src={subject.coverUrl}
				title={subject.title}
				className={cn(
					"ring-1 ring-border/50 transition-transform duration-200 group-hover:scale-[1.02]",
					preview ? "h-[52px] w-[52px] rounded-xl" : "h-16 w-16 rounded-xl",
				)}
			/>
			<span className="min-w-0 flex-1 space-y-1">
				<span className="flex items-center gap-1.5">
					{index != null && <PositionLabel index={index} />}
					<strong className="truncate text-[15px] font-semibold leading-snug text-foreground">
						{subject.title}
					</strong>
				</span>
				{subject.description ? (
					<span className="block truncate text-[12.5px] leading-snug text-muted-foreground">
						{subject.description}
					</span>
				) : preview ? (
					<span className="block truncate text-[12.5px] leading-snug text-muted-foreground/80">
						来写下你的真实体验
					</span>
				) : null}
				{loc && (
					<span className="inline-flex max-w-full items-center gap-1 text-[11px] text-muted-foreground/85">
						<FiMapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
						<span className="truncate">{loc}</span>
					</span>
				)}
			</span>
			<span className="flex shrink-0 flex-col items-end justify-center gap-0.5 pl-1">
				<b
					className={cn(
						"font-bold tabular-nums leading-none tracking-tight",
						rated
							? "text-[22px] text-primary"
							: "text-[18px] text-muted-foreground/60",
					)}
				>
					{rated ? scoreText(subject.avgScore) : "—"}
				</b>
				{rated && (
					<Stars
						score={subject.avgScore ?? 0}
						className="text-[9.5px] tracking-normal"
					/>
				)}
				<small className="whitespace-nowrap text-[10.5px] tabular-nums text-muted-foreground">
					{rated ? `${subject.totalCount}人评分` : "暂无评分"}
				</small>
			</span>
		</RouteLink>
	);
}

export function LocationLine({
	subject,
	campuses,
}: {
	subject: Subject;
	campuses: string[];
}) {
	const value = locationText(subject, campuses);
	return value ? (
		<p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
			<FiMapPin className="h-3.5 w-3.5 shrink-0 text-primary/80" />
			<span className="truncate">{value}</span>
		</p>
	) : null;
}

const useIsomorphicLayoutEffect =
	typeof document !== "undefined" ? useLayoutEffect : useEffect;

export function Modal({
	title,
	children,
	onClose,
	busy = false,
	className = "",
	side = "bottom",
	hideHeader = false,
}: {
	title: string;
	children: ReactNode;
	onClose(): void;
	busy?: boolean;
	className?: string;
	side?: "bottom" | "right";
	hideHeader?: boolean;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	const closing = useRef(false);
	async function close() {
		if (busy || closing.current) return;
		closing.current = true;
		const dialog = ref.current;
		if (
			dialog &&
			document.activeElement instanceof HTMLElement &&
			dialog.contains(document.activeElement)
		) {
			document.activeElement.blur();
		}
		if (
			dialog &&
			!window.matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
			await dialog
				.animate(
					[
						{ opacity: 1, transform: "translateY(0)" },
						{
							opacity: 0,
							transform:
								side === "right" ? "translateX(100%)" : "translateY(28px)",
						},
					],
					{ duration: 180, easing: "ease-in", fill: "forwards" },
				)
				.finished.catch(() => {});
		}
		onClose();
	}
	useIsomorphicLayoutEffect(() => {
		const dialog = ref.current;
		if (dialog && !dialog.open) {
			dialog.showModal();
			dialog.scrollTop = 0;
		}
		const old = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = old;
		};
	}, []);

	return (
		<dialog
			ref={ref}
			aria-label={title}
			className={cn("rate-dialog", className)}
			onClick={(event) => {
				if (event.target === event.currentTarget) {
					const bounds = event.currentTarget.getBoundingClientRect();
					if (
						event.clientX < bounds.left ||
						event.clientX > bounds.right ||
						event.clientY < bounds.top ||
						event.clientY > bounds.bottom
					)
						void close();
				}
			}}
			onCancel={(event) => {
				event.preventDefault();
				void close();
			}}
		>
			{!hideHeader && (
				<header className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between border-b border-border/60 bg-card/95 px-4 py-3 backdrop-blur-sm">
					<h2 className="text-[16px] font-semibold tracking-tight text-foreground">
						{title}
					</h2>
					<button
						type="button"
						className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
						aria-label="关闭"
						disabled={busy}
						onClick={() => void close()}
					>
						<FiX className="h-4 w-4" />
					</button>
				</header>
			)}
			{children}
		</dialog>
	);
}

export function ImagesInput({
	images,
	onChange,
	max = 9,
	disabled = false,
	onBusy,
	toolbar,
	variant = "grid",
}: {
	images: Upload[];
	onChange(images: Upload[]): void;
	max?: number;
	disabled?: boolean;
	onBusy?(value: boolean): void;
	toolbar?: (picker: ReactNode) => ReactNode;
	variant?: "grid" | "cover";
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const active = useRef(true);
	const fileInputRef = useRef<HTMLInputElement>(null);
	useEffect(() => {
		active.current = true;
		return () => {
			active.current = false;
		};
	}, []);
	function pick() {
		if (busy || disabled || images.length >= max) return;
		const input = fileInputRef.current;
		if (!input) return;
		input.value = "";
		input.click();
	}
	async function handleFilesSelected(fileList: FileList | null) {
		const files = Array.from(fileList || []).slice(0, max - images.length);
		if (!files.length || busy || disabled) return;
		setBusy(true);
		onBusy?.(true);
		setError("");
		try {
			const next = await uploadImages(files, new AbortController().signal);
			if (active.current) onChange([...images, ...next].slice(0, max));
		} catch (error) {
			if (active.current) setError((error as Error).message);
		} finally {
			if (active.current) {
				setBusy(false);
				onBusy?.(false);
			}
		}
	}
	const hiddenInput = (
		<input
			ref={fileInputRef}
			type="file"
			accept="image/*"
			multiple={max - images.length > 1}
			className="sr-only"
			tabIndex={-1}
			aria-hidden="true"
			onChange={(event) => void handleFilesSelected(event.target.files)}
		/>
	);
	if (variant === "cover" && !toolbar) {
		const cover = images[0];
		return (
			<div className="space-y-2">
				{hiddenInput}
				{cover ? (
					<div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border/75 bg-muted">
						<Cover
							src={cover.url}
							title="封面预览"
							className="h-full w-full rounded-none"
						/>
						<button
							type="button"
							aria-label="删除图片 1"
							disabled={disabled || busy}
							onClick={() => onChange([])}
							className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md transition-opacity hover:bg-black/80 active:scale-95"
						>
							<FiX className="h-3.5 w-3.5" />
							移除
						</button>
					</div>
				) : (
					<button
						type="button"
						disabled={busy || disabled}
						onClick={pick}
						className="group flex h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card px-4 text-center transition-colors hover:border-primary/50 hover:bg-primary/[0.03] active:scale-[0.99] disabled:opacity-50"
					>
						<span className="grid h-10 w-10 place-items-center rounded-xl bg-card text-foreground shadow-sm ring-1 ring-border/60 transition-transform group-hover:scale-105">
							<FiImage className="h-5 w-5" />
						</span>
						<div className="space-y-0.5">
							<span className="block text-sm font-semibold text-foreground">
								{busy ? "正在上传封面…" : "轻点上传封面图"}
							</span>
							<span className="block text-[11.5px] text-muted-foreground">
								建议使用清晰实拍照片，便于同学辨识
							</span>
						</div>
					</button>
				)}
				{error && <ErrorMessage error={error} />}
			</div>
		);
	}

	const picker =
		images.length < max ? (
			<button
				type="button"
				className={
					toolbar
						? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10 active:scale-95 disabled:opacity-40"
						: "flex h-[74px] w-[78px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-muted/40 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/70 active:scale-95"
				}
				aria-label="添加图片"
				title="添加图片"
				disabled={busy || disabled}
				onMouseDown={toolbar ? (event) => event.preventDefault() : undefined}
				onClick={pick}
			>
				<FiImage
					className={
						toolbar ? "block h-5 w-5 shrink-0" : "h-5 w-5 text-primary/80"
					}
				/>
				{!toolbar && (busy ? "上传中…" : "添加图片")}
			</button>
		) : null;
	return (
		<div className="space-y-2">
			{hiddenInput}
			{(images.length > 0 || !toolbar) && (
				<div className="flex flex-wrap gap-2">
					{images.map((item, index) => (
						<div key={`${item.objectKey}-${index}`} className="relative">
							<Cover
								src={item.url}
								title={`图片 ${index + 1}`}
								className="h-[74px] w-[74px] rounded-xl ring-1 ring-border/60"
							/>
							<button
								type="button"
								aria-label={`删除图片 ${index + 1}`}
								disabled={disabled || busy}
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => onChange(images.filter((_, i) => i !== index))}
								className="absolute -right-1.5 -top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-transform active:scale-90"
							>
								<FiX className="h-3 w-3" />
							</button>
						</div>
					))}
					{!toolbar && picker}
				</div>
			)}
			{toolbar?.(picker)}
			{error && <ErrorMessage error={error} />}
		</div>
	);
}

export function useInfiniteLoad(load: () => void, enabled: boolean) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const node = ref.current;
		if (!node || !enabled) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting) load();
			},
			{ rootMargin: "160px" },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [load, enabled]);
	return ref;
}

export function Stars({
	score,
	className,
}: {
	score: number;
	className?: string;
}) {
	const percent = Math.max(0, Math.min(100, (Number(score) || 0) * 10));
	return (
		<span className={cn("rate-stars", className)} aria-hidden="true">
			<span>★★★★★</span>
			<span style={{ width: `${percent}%` }}>★★★★★</span>
		</span>
	);
}

// 与原 App 保持一致，同一榜单 ID 的颜色固定。
export function rankStyle(id: number): CSSProperties {
	return {
		"--rank-hue": [206, 258, 326, 24, 158, 42][Math.abs(id) % 6],
	} as CSSProperties;
}

export function BackToTopButton({
	elevated = false,
	routeKey,
}: {
	elevated?: boolean;
	routeKey: string;
}) {
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		if (typeof window === "undefined") return;
		const sync = () => {
			setVisible(window.scrollY > 480);
		};
		sync();
		window.addEventListener("scroll", sync, { passive: true });
		return () => window.removeEventListener("scroll", sync);
	}, [routeKey]);

	return (
		<div
			className={cn(
				"pointer-events-none fixed inset-x-0 z-20 mx-auto flex max-w-[680px] justify-end px-4 sm:px-6",
				elevated
					? "bottom-[calc(80px+env(safe-area-inset-bottom))]"
					: "bottom-[calc(24px+env(safe-area-inset-bottom))]",
			)}
		>
			<button
				type="button"
				aria-label="回到顶部"
				title="回到顶部"
				tabIndex={visible ? 0 : -1}
				aria-hidden={!visible}
				onClick={() => {
					const reduceMotion = window.matchMedia?.(
						"(prefers-reduced-motion: reduce)",
					).matches;
					window.scrollTo({
						top: 0,
						behavior: reduceMotion ? "auto" : "smooth",
					});
				}}
				className={cn(
					"inline-flex h-11 w-11 items-center justify-center rounded-full border border-border/80 bg-card/95 text-foreground shadow-[0_6px_20px_-4px_rgba(15,23,42,0.22)] backdrop-blur-sm transition-[opacity,transform] duration-200 ease-out active:scale-95",
					visible
						? "pointer-events-auto translate-y-0 opacity-100"
						: "pointer-events-none translate-y-2 opacity-0",
				)}
			>
				<FiArrowUp className="h-5 w-5" aria-hidden="true" />
			</button>
		</div>
	);
}
