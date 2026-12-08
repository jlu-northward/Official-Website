import {
	useEffect,
	useRef,
	useState,
	type CSSProperties,
	type ReactNode,
} from "react";
import { FiArrowLeft, FiImage, FiMapPin, FiX } from "react-icons/fi";
import {
	navigateBack,
	safeImage,
	scoreText,
	locationText,
	type Subject,
	type Upload,
} from "./types";
import { uploadImages } from "./upload";

export function ErrorMessage({
	error,
	retry,
}: {
	error: string;
	retry?: () => void;
}) {
	return (
		<div className="rate-error" role="alert">
			<p>{error}</p>
			{retry && (
				<button type="button" onClick={retry}>
					重新加载
				</button>
			)}
		</div>
	);
}
export function Loading() {
	return (
		<div className="rate-loading" role="status">
			正在加载…
		</div>
	);
}
export function PageHeader({
	title,
	back = "/",
	children,
}: {
	title: string;
	back?: string;
	children?: ReactNode;
}) {
	return (
		<header className="rate-header">
			<button
				className="rate-icon"
				aria-label="返回"
				onClick={() => navigateBack(back)}
			>
				<FiArrowLeft />
			</button>
			<h1>{title}</h1>
			{children}
		</header>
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
	return safeImage(src) && !failed ? (
		<img
			className={`rate-cover ${className}`}
			src={safeImage(src)}
			alt={title}
			loading="lazy"
			onError={() => {
				setFailed(true);
				onError?.();
			}}
		/>
	) : fallbackSrc ? (
		<img
			className={`rate-cover ${className}`}
			src={fallbackSrc}
			alt={title}
			loading="lazy"
		/>
	) : (
		<span
			className={`rate-cover rate-cover-empty ${className}`}
			aria-label={title}
		>
			<span aria-hidden="true">{title.replace(/\s/g, "").slice(0, 2)}</span>
		</span>
	);
}
function PositionLabel({
	index,
	preview,
}: {
	index: number;
	preview: boolean;
}) {
	const medal = ["gold", "silver", "bronze"][index];
	return (
		<span
			className={`rate-position ${medal ? `rate-position--${medal}` : ""}`}
			aria-label={`第${index + 1}名`}
		>
			{preview ? "No." : ""}
			{index + 1}
		</span>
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
	return (
		<a
			href={`#/subjects/${subject.id}`}
			className={`rate-subject-row ${preview ? "is-preview" : ""}`}
		>
			<span className="rate-subject-thumb">
				<Cover src={subject.coverUrl} title={subject.title} />
			</span>
			<span className="rate-subject-copy">
				<span className="rate-subject-title">
					{index != null && <PositionLabel index={index} preview={preview} />}
					<strong>
						{index != null && (preview ? "\u00a0" : "\u2060")}
						{subject.title}
					</strong>
				</span>
				{preview && (
					<span className="rate-summary">
						“{subject.description || "来写下你的体验"}
					</span>
				)}
				{!preview && subject.description && (
					<span className="rate-summary">{subject.description}</span>
				)}
				{locationText(subject, campuses) && (
					<span className="rate-muted rate-small">
						{locationText(subject, campuses)}
					</span>
				)}
			</span>
			<span className="rate-score">
				<b>{subject.totalCount > 0 ? scoreText(subject.avgScore) : "—"}</b>
				{subject.totalCount > 0 && <Stars score={subject.avgScore} />}
				<small>
					{subject.totalCount > 0 ? `${subject.totalCount}人评分` : "暂无评分"}
				</small>
			</span>
		</a>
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
		<p className="rate-location">
			<FiMapPin />
			{value}
		</p>
	) : null;
}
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
			!window.matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
			await dialog
				.animate(
					[
						{ opacity: 1, transform: "translateY(0)" },
						{
							opacity: 0,
							transform:
								side === "right" ? "translateX(100%)" : "translateY(32px)",
						},
					],
					{ duration: 180, easing: "ease-in", fill: "forwards" },
				)
				.finished.catch(() => {});
		}
		onClose();
	}
	useEffect(() => {
		ref.current?.showModal();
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
			className={`rate-dialog ${className}`}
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
				<header>
					<h2>{title}</h2>
					<button
						className="rate-icon"
						aria-label="关闭"
						disabled={busy}
						onClick={() => void close()}
					>
						<FiX />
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
}: {
	images: Upload[];
	onChange(images: Upload[]): void;
	max?: number;
	disabled?: boolean;
	onBusy?(value: boolean): void;
	toolbar?: (picker: ReactNode) => ReactNode;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const active = useRef(true);
	useEffect(() => {
		active.current = true;
		return () => {
			active.current = false;
		};
	}, []);
	async function pick() {
		if (busy || disabled || images.length >= max) return;
		setBusy(true);
		onBusy?.(true);
		setError("");
		try {
			const input = document.createElement("input");
			input.type = "file";
			input.accept = "image/*";
			input.multiple = max - images.length > 1;
			const next = await new Promise<Upload[]>((resolve, reject) => {
				input.oncancel = () => resolve([]);
				input.onchange = () => {
					const files = Array.from(input.files || []).slice(
						0,
						max - images.length,
					);
					uploadImages(files, new AbortController().signal)
						.then(resolve)
						.catch(reject);
				};
				input.click();
			});
			if (active.current) onChange([...images, ...next].slice(0, max));
		} catch (error) {
			setError((error as Error).message);
		} finally {
			setBusy(false);
			onBusy?.(false);
		}
	}
	const picker =
		images.length < max ? (
			<button
				type="button"
				className={toolbar ? "rate-composer-tool" : "rate-image-add"}
				aria-label="添加图片"
				title="添加图片"
				disabled={busy || disabled}
				onClick={pick}
			>
				<FiImage />
				{!toolbar && (busy ? "上传中…" : "添加图片")}
			</button>
		) : null;
	return (
		<div>
			<div className="rate-image-input">
				{images.map((item, index) => (
					<div key={`${item.objectKey}-${index}`}>
						<Cover src={item.url} title={`图片 ${index + 1}`} />
						<button
							type="button"
							aria-label={`删除图片 ${index + 1}`}
							disabled={disabled || busy}
							onClick={() => onChange(images.filter((_, i) => i !== index))}
						>
							<FiX />
						</button>
					</div>
				))}
				{!toolbar && picker}
			</div>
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
export function Stars({ score }: { score: number }) {
	const percent = Math.max(0, Math.min(100, (Number(score) || 0) * 10));
	return (
		<span className="rate-stars" aria-hidden="true">
			<span>★★★★★</span>
			<span style={{ width: `${percent}%` }}>★★★★★</span>
		</span>
	);
}

// 与原 App 保持一致，同一榜单 ID 的颜色固定。
export function rankStyle(id: number): CSSProperties {
	return {
		"--rank-hue": [200, 258, 318, 22, 70, 155][Math.abs(id) % 6],
	} as CSSProperties;
}
