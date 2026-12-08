import {
	useEffect,
	useRef,
	useState,
	type MouseEvent,
	type PointerEvent,
	type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FiCopy, FiDownload, FiZoomIn, FiZoomOut } from "react-icons/fi";
import Lightbox from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "./image-preview.css";
import { downloadPreviewImage } from "./image-download";
import { createPortal } from "react-dom";

export interface PreviewImage {
	src: string;
	alt?: string;
	name?: string;
}

declare global {
	interface Window {
		flutter_inappwebview?: {
			callHandler(name: string, ...args: unknown[]): Promise<unknown>;
		};
		BarcodeDetector?: new (options: { formats: string[] }) => {
			detect(source: ImageBitmap): Promise<Array<{ rawValue?: string }>>;
		};
	}
}

async function scanImage(image: PreviewImage): Promise<string[]> {
	if (window.flutter_inappwebview) {
		const value = await window.flutter_inappwebview.callHandler(
			"scanWebImageQr",
			new URL(image.src, window.location.href).href,
		);
		return Array.isArray(value)
			? value.filter((item): item is string => typeof item === "string")
			: [];
	}
	if (!window.BarcodeDetector)
		throw new Error("当前浏览器不支持图片二维码识别");
	const response = await fetch(image.src);
	const bitmap = await createImageBitmap(await response.blob());
	try {
		const result = await new window.BarcodeDetector({
			formats: ["qr_code"],
		}).detect(bitmap);
		return [
			...new Set(
				result
					.map((item) => item.rawValue?.trim())
					.filter((item): item is string => Boolean(item)),
			),
		];
	} finally {
		bitmap.close();
	}
}

function ActionSheet({
	image,
	onClose,
}: {
	image: PreviewImage;
	onClose: () => void;
}) {
	const [codes, setCodes] = useState<string[]>([]);
	const [state, setState] = useState<"loading" | "done" | "error">("loading");
	const [saving, setSaving] = useState(false);
	const [notice, setNotice] = useState("");
	useEffect(() => {
		let alive = true;
		const timer = window.setTimeout(() => {
			void scanImage(image)
				.then((value) => {
					if (alive) {
						setCodes(value);
						setState("done");
					}
				})
				.catch(() => {
					if (alive) setState("error");
				});
		}, 280);
		return () => {
			alive = false;
			window.clearTimeout(timer);
		};
	}, [image]);
	const save = async () => {
		setSaving(true);
		try {
			await downloadPreviewImage(image);
			setNotice("图片已保存到相册");
		} catch (error) {
			setNotice(error instanceof Error ? error.message : "保存失败");
		} finally {
			setSaving(false);
		}
	};
	const useCode = async (code: string) => {
		if (window.flutter_inappwebview)
			await window.flutter_inappwebview.callHandler("handleWebQr", [code]);
		else if (/^https?:\/\//i.test(code))
			window.open(code, "_blank", "noopener,noreferrer");
		else await navigator.clipboard?.writeText(code);
	};
	return typeof document !== "undefined"
		? createPortal(
				<AnimatePresence>
					<motion.div
						className="image-preview-sheet"
						role="dialog"
						aria-modal="true"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						onClick={onClose}
					>
						<motion.div
							className="image-preview-sheet-panel"
							initial={{ y: "100%" }}
							animate={{ y: 0 }}
							exit={{ y: "100%" }}
							transition={{ type: "spring", damping: 30, stiffness: 340 }}
							onClick={(event) => event.stopPropagation()}
						>
							<div className="image-preview-handle" />
							<div className="image-preview-actions">
								{state === "loading" && <p>正在识别二维码…</p>}
								{state === "error" && <p>二维码识别暂不可用</p>}
								{state === "done" && !codes.length && <p>未识别到二维码</p>}
								{codes.map((code) => (
									<button
										className="image-preview-qr"
										key={code}
										onClick={() => void useCode(code)}
									>
										<FiCopy />
										<span>
											<strong>扫一扫图中二维码</strong>
											<small>{code}</small>
										</span>
									</button>
								))}
								<button
									className="image-preview-save"
									disabled={saving}
									onClick={() => void save()}
								>
									<FiDownload /> {saving ? "保存中…" : "保存图片"}
								</button>
								{notice && <p role="status">{notice}</p>}
							</div>
						</motion.div>
					</motion.div>
				</AnimatePresence>,
				document.body,
			)
		: null;
}

export default function ImagePreview({
	images,
	initialIndex = 0,
	children,
	triggerClassName,
}: {
	images: PreviewImage[];
	initialIndex?: number;
	children: ReactNode;
	triggerClassName?: string;
}) {
	const [open, setOpen] = useState(false);
	const [actions, setActions] = useState(false);
	const [index, setIndex] = useState(initialIndex);
	const timer = useRef<number | undefined>(undefined);
	const longPressed = useRef(false);
	useEffect(
		() => () => {
			if (timer.current) window.clearTimeout(timer.current);
		},
		[],
	);
	const image = images[index] || images[0];
	if (!image) return <>{children}</>;
	const getEventIndex = (
		event: MouseEvent | PointerEvent | undefined,
		fallback = index,
	) => {
		const value =
			event?.target instanceof Element
				? event.target.closest<HTMLElement>("[data-image-index]")?.dataset
						.imageIndex
				: undefined;
		const next = value == null ? fallback : Number(value);
		return Number.isFinite(next) ? next : fallback;
	};
	const startLongPress = (event: PointerEvent) => {
		const pressedIndex = getEventIndex(event);
		longPressed.current = false;
		timer.current = window.setTimeout(() => {
			longPressed.current = true;
			setIndex(pressedIndex);
			setActions(true);
		}, 520);
	};
	const endLongPress = () => {
		if (timer.current) window.clearTimeout(timer.current);
	};
	const openViewer = (event?: MouseEvent) => {
		if (!longPressed.current) {
			setIndex(getEventIndex(event, initialIndex));
			setOpen(true);
		}
		longPressed.current = false;
	};
	return (
		<>
			<span
				className={`image-preview-trigger ${triggerClassName || ""}`}
				onClick={openViewer}
				onPointerDown={startLongPress}
				onPointerUp={endLongPress}
				onPointerCancel={endLongPress}
				onContextMenu={(event) => {
					event.preventDefault();
					setIndex(getEventIndex(event));
					setActions(true);
				}}
			>
				{children}
			</span>
			<Lightbox
				open={open}
				close={() => setOpen(false)}
				index={index}
				slides={images}
				plugins={[Counter, Zoom]}
				toolbar={{ buttons: ["close", "zoom"] }}
				animation={{ fade: 250, swipe: 420 }}
				zoom={{ maxZoomPixelRatio: 3 }}
				counter={{ container: { style: { top: 20, bottom: "auto" } } }}
				on={{ view: ({ index: next }) => setIndex(next) }}
				controller={{ disableSwipeNavigation: images.length < 2 }}
				render={{
					buttonZoom: (zoom: {
						disabled: boolean;
						zoom: number;
						maxZoom: number;
						minZoom: number;
						zoomIn(): void;
						zoomOut(): void;
					}) => (
						<span className="image-preview-zoom-controls">
							<button
								type="button"
								className="yarl__button"
								disabled={zoom.disabled || zoom.zoom >= zoom.maxZoom}
								aria-label="放大"
								onClick={() => zoom.zoomIn()}
							>
								<FiZoomIn />
							</button>
							<button
								type="button"
								className="yarl__button"
								disabled={zoom.disabled || zoom.zoom <= zoom.minZoom}
								aria-label="缩小"
								onClick={() => zoom.zoomOut()}
							>
								<FiZoomOut />
							</button>
						</span>
					),
					...(images.length < 2
						? { buttonPrev: () => null, buttonNext: () => null }
						: {}),
				}}
				carousel={{
					finite: true,
					imageFit: "contain",
					imageProps: () => ({
						className: "image-preview-slide",
						onPointerDown: startLongPress,
						onPointerUp: endLongPress,
						onPointerCancel: endLongPress,
						onContextMenu: (event) => {
							event.preventDefault();
							setActions(true);
						},
					}),
				}}
			/>
			{actions && (
				<ActionSheet image={image} onClose={() => setActions(false)} />
			)}
		</>
	);
}
