import { AnimatePresence, motion } from "framer-motion";
import {
	memo,
	useCallback,
	useEffect,
	useRef,
	useState,
	type PointerEvent as ReactPointerEvent,
	type TouchEvent as ReactTouchEvent,
} from "react";
import { createPortal } from "react-dom";
import {
	FiChevronLeft,
	FiChevronRight,
	FiRotateCcw,
	FiX,
	FiZoomIn,
	FiZoomOut,
} from "react-icons/fi";
import { fadeTransition, springSnappy } from "config/motion";

interface ZoomableImageItem {
	src: string;
	alt: string;
	caption?: string;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.5;

function clampScale(value: number) {
	return Math.min(
		MAX_SCALE,
		Math.max(MIN_SCALE, Math.round(value * 100) / 100),
	);
}

function getCaptionForImage(img: HTMLImageElement): string | undefined {
	const figure = img.closest("figure");
	if (figure) {
		const figcaption = figure.querySelector("figcaption");
		const text = figcaption?.textContent?.trim();
		if (text) return text;
	}

	const parentP = img.closest("p");
	if (parentP && parentP.nextElementSibling?.tagName === "P") {
		const nextP = parentP.nextElementSibling;
		if (
			nextP.childElementCount === 1 &&
			nextP.firstElementChild?.tagName === "EM"
		) {
			const text = nextP.textContent?.trim();
			if (text) return text;
		}
	}

	return img.alt.trim() || undefined;
}

function getTouchDistance(touches: React.TouchList) {
	const dx = touches[0].clientX - touches[1].clientX;
	const dy = touches[0].clientY - touches[1].clientY;
	return Math.hypot(dx, dy);
}

function collectZoomableImages(container: Element) {
	return Array.from(
		container.querySelectorAll<HTMLImageElement>(
			"[data-article-zoomable] img, .article-prose img",
		),
	).filter((img) => !img.hasAttribute("data-no-zoom"));
}

const ArticleImageLightbox = () => {
	const [items, setItems] = useState<ZoomableImageItem[]>([]);
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const [scale, setScale] = useState(1);
	const [offset, setOffset] = useState({ x: 0, y: 0 });
	const [isDragging, setIsDragging] = useState(false);

	const stageRef = useRef<HTMLDivElement>(null);
	const dragStateRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		originX: number;
		originY: number;
	} | null>(null);
	const pinchRef = useRef<{
		initialDistance: number;
		initialScale: number;
	} | null>(null);

	const isOpen = activeIndex !== null && items[activeIndex] !== undefined;
	const currentItem = isOpen ? items[activeIndex] : null;

	const resetTransform = useCallback(() => {
		setScale(1);
		setOffset({ x: 0, y: 0 });
		setIsDragging(false);
		dragStateRef.current = null;
	}, []);

	const close = useCallback(() => {
		setActiveIndex(null);
		resetTransform();
	}, [resetTransform]);

	const goTo = useCallback(
		(nextIndex: number) => {
			if (items.length === 0) return;
			const wrapped = (nextIndex + items.length) % items.length;
			setActiveIndex(wrapped);
			resetTransform();
		},
		[items.length, resetTransform],
	);

	const handlePrev = useCallback(() => {
		if (activeIndex === null) return;
		goTo(activeIndex - 1);
	}, [activeIndex, goTo]);

	const handleNext = useCallback(() => {
		if (activeIndex === null) return;
		goTo(activeIndex + 1);
	}, [activeIndex, goTo]);

	const applyScale = useCallback((nextValue: number) => {
		const clamped = clampScale(nextValue);
		setScale(clamped);
		if (clamped <= 1) {
			setOffset({ x: 0, y: 0 });
		}
	}, []);

	useEffect(() => {
		const container = document.querySelector("[data-article-content]");
		if (!container) return;

		const syncAccessibilityAttrs = () => {
			for (const img of collectZoomableImages(container)) {
				if (!img.hasAttribute("tabindex")) {
					img.setAttribute("tabindex", "0");
					img.setAttribute("role", "button");
					img.setAttribute(
						"aria-label",
						`放大查看图片：${img.alt || "文章插图"}`,
					);
				}
			}
		};

		syncAccessibilityAttrs();

		const openFromImage = (targetImg: HTMLImageElement) => {
			const imgs = collectZoomableImages(container);
			const idx = imgs.indexOf(targetImg);
			if (idx === -1) return;
			setItems(
				imgs.map((img) => ({
					src: img.currentSrc || img.src,
					alt: img.alt || "",
					caption: getCaptionForImage(img),
				})),
			);
			setActiveIndex(idx);
			resetTransform();
		};

		const onClick = (event: Event) => {
			const target = event.target as HTMLElement | null;
			const img = target?.closest<HTMLImageElement>(
				"[data-article-zoomable] img, .article-prose img",
			);
			if (
				!img ||
				img.hasAttribute("data-no-zoom") ||
				!container.contains(img)
			) {
				return;
			}
			event.preventDefault();
			openFromImage(img);
		};

		const onKeyDown = (event: Event) => {
			const kbEvent = event as KeyboardEvent;
			if (kbEvent.key !== "Enter" && kbEvent.key !== " ") return;
			const target = kbEvent.target as HTMLElement | null;
			if (
				!(target instanceof HTMLImageElement) ||
				target.hasAttribute("data-no-zoom") ||
				!target.matches("[data-article-zoomable] img, .article-prose img")
			) {
				return;
			}
			kbEvent.preventDefault();
			openFromImage(target);
		};

		container.addEventListener("click", onClick);
		container.addEventListener("keydown", onKeyDown);
		return () => {
			container.removeEventListener("click", onClick);
			container.removeEventListener("keydown", onKeyDown);
		};
	}, [resetTransform]);

	useEffect(() => {
		if (!isOpen) return;
		const prevOverflow = document.documentElement.style.overflow;
		document.documentElement.style.overflow = "hidden";
		return () => {
			document.documentElement.style.overflow = prevOverflow;
		};
	}, [isOpen]);

	useEffect(() => {
		if (!isOpen) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				close();
			} else if (event.key === "ArrowLeft" && items.length > 1) {
				handlePrev();
			} else if (event.key === "ArrowRight" && items.length > 1) {
				handleNext();
			} else if (event.key === "+" || event.key === "=") {
				applyScale(scale + ZOOM_STEP);
			} else if (event.key === "-") {
				applyScale(scale - ZOOM_STEP);
			} else if (event.key === "0") {
				resetTransform();
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [
		applyScale,
		close,
		handleNext,
		handlePrev,
		isOpen,
		items.length,
		resetTransform,
		scale,
	]);

	useEffect(() => {
		const stage = stageRef.current;
		if (!isOpen || !stage) return;

		const onWheel = (event: WheelEvent) => {
			event.preventDefault();
			const factor = event.deltaY < 0 ? 0.16 : -0.16;
			setScale((prev) => {
				const next = clampScale(prev * (1 + factor));
				if (next <= 1) {
					setOffset({ x: 0, y: 0 });
				}
				return next;
			});
		};

		stage.addEventListener("wheel", onWheel, { passive: false });
		return () => stage.removeEventListener("wheel", onWheel);
	}, [isOpen]);

	const handlePointerDown = (event: ReactPointerEvent<HTMLImageElement>) => {
		if (scale <= 1 || event.pointerType === "touch") return;
		event.preventDefault();
		event.currentTarget.setPointerCapture(event.pointerId);
		dragStateRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			originX: offset.x,
			originY: offset.y,
		};
		setIsDragging(true);
	};

	const handlePointerMove = (event: ReactPointerEvent<HTMLImageElement>) => {
		const drag = dragStateRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		setOffset({
			x: drag.originX + (event.clientX - drag.startX),
			y: drag.originY + (event.clientY - drag.startY),
		});
	};

	const handlePointerUp = (event: ReactPointerEvent<HTMLImageElement>) => {
		if (dragStateRef.current?.pointerId === event.pointerId) {
			dragStateRef.current = null;
			setIsDragging(false);
		}
	};

	const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
		if (event.touches.length === 2) {
			pinchRef.current = {
				initialDistance: getTouchDistance(event.touches),
				initialScale: scale,
			};
			dragStateRef.current = null;
			setIsDragging(false);
		} else if (event.touches.length === 1 && scale > 1) {
			const touch = event.touches[0];
			dragStateRef.current = {
				pointerId: -1,
				startX: touch.clientX,
				startY: touch.clientY,
				originX: offset.x,
				originY: offset.y,
			};
			setIsDragging(true);
		}
	};

	const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
		if (event.touches.length === 2 && pinchRef.current) {
			const dist = getTouchDistance(event.touches);
			const ratio = dist / pinchRef.current.initialDistance;
			applyScale(pinchRef.current.initialScale * ratio);
		} else if (
			event.touches.length === 1 &&
			dragStateRef.current &&
			scale > 1
		) {
			const touch = event.touches[0];
			const drag = dragStateRef.current;
			setOffset({
				x: drag.originX + (touch.clientX - drag.startX),
				y: drag.originY + (touch.clientY - drag.startY),
			});
		}
	};

	const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
		if (event.touches.length < 2) {
			pinchRef.current = null;
		}
		if (event.touches.length === 0) {
			dragStateRef.current = null;
			setIsDragging(false);
		}
	};

	if (typeof document === "undefined") return null;

	return createPortal(
		<AnimatePresence>
			{isOpen && currentItem && (
				<motion.div
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={fadeTransition}
					role="dialog"
					aria-modal="true"
					aria-label="图片放大预览"
					className="fixed inset-0 z-[9999] flex select-none flex-col bg-black/85 text-white backdrop-blur-xl"
					onClick={close}
				>
					<div
						className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4"
						onClick={(event) => event.stopPropagation()}
					>
						<div className="text-xs font-medium tabular-nums text-white/75 sm:text-sm">
							{(activeIndex ?? 0) + 1} / {items.length}
						</div>

						<div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 p-1 backdrop-blur-md">
							<button
								type="button"
								onClick={() => applyScale(scale - ZOOM_STEP)}
								disabled={scale <= MIN_SCALE}
								className="rounded-full p-2 text-white/90 transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
								aria-label="缩小"
							>
								<FiZoomOut className="h-4 w-4" />
							</button>
							<button
								type="button"
								onClick={resetTransform}
								className="inline-flex min-w-[3.5rem] items-center justify-center gap-1 rounded-full px-2 py-1 text-xs font-medium tabular-nums text-white/90 transition-colors hover:bg-white/15"
								aria-label="重置缩放"
								title="点击重置为 100%"
							>
								<span>{Math.round(scale * 100)}%</span>
								{scale > 1 && <FiRotateCcw className="h-3 w-3 opacity-75" />}
							</button>
							<button
								type="button"
								onClick={() => applyScale(scale + ZOOM_STEP)}
								disabled={scale >= MAX_SCALE}
								className="rounded-full p-2 text-white/90 transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
								aria-label="放大"
							>
								<FiZoomIn className="h-4 w-4" />
							</button>
							<span
								className="mx-0.5 h-4 w-px bg-white/15"
								aria-hidden="true"
							/>
							<button
								type="button"
								onClick={close}
								className="rounded-full p-2 text-white/90 transition-colors hover:bg-white/15"
								aria-label="关闭预览"
							>
								<FiX className="h-4 w-4" />
							</button>
						</div>
					</div>

					<div
						ref={stageRef}
						onTouchStart={handleTouchStart}
						onTouchMove={handleTouchMove}
						onTouchEnd={handleTouchEnd}
						className="relative flex flex-1 touch-none items-center justify-center overflow-hidden px-4 sm:px-14"
					>
						{items.length > 1 && (
							<button
								type="button"
								onClick={(event) => {
									event.stopPropagation();
									handlePrev();
								}}
								className="absolute left-3 z-20 rounded-full border border-white/15 bg-black/45 p-2.5 text-white/90 backdrop-blur-md transition-colors hover:bg-black/70 sm:left-5 sm:p-3"
								aria-label="上一张图片"
							>
								<FiChevronLeft className="h-5 w-5" />
							</button>
						)}

						<motion.div
							key={currentItem.src}
							initial={{ opacity: 0, scale: 0.96 }}
							animate={{ opacity: 1, scale: 1 }}
							transition={springSnappy}
							className="flex items-center justify-center"
						>
							<img
								src={currentItem.src}
								alt={currentItem.alt}
								draggable={false}
								onClick={(event) => event.stopPropagation()}
								onDoubleClick={(event) => {
									event.stopPropagation();
									if (scale > 1) {
										resetTransform();
									} else {
										applyScale(2);
									}
								}}
								onPointerDown={handlePointerDown}
								onPointerMove={handlePointerMove}
								onPointerUp={handlePointerUp}
								onPointerCancel={handlePointerUp}
								style={{
									transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
									transformOrigin: "center center",
									transition: isDragging
										? "none"
										: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
								}}
								className={`max-h-[78vh] max-w-[92vw] rounded-lg object-contain shadow-2xl ${
									scale > 1
										? isDragging
											? "cursor-grabbing"
											: "cursor-grab"
										: "cursor-zoom-in"
								}`}
							/>
						</motion.div>

						{items.length > 1 && (
							<button
								type="button"
								onClick={(event) => {
									event.stopPropagation();
									handleNext();
								}}
								className="absolute right-3 z-20 rounded-full border border-white/15 bg-black/45 p-2.5 text-white/90 backdrop-blur-md transition-colors hover:bg-black/70 sm:right-5 sm:p-3"
								aria-label="下一张图片"
							>
								<FiChevronRight className="h-5 w-5" />
							</button>
						)}
					</div>

					<div
						className="px-4 pb-5 pt-2 text-center sm:px-8"
						onClick={(event) => event.stopPropagation()}
					>
						{currentItem.caption && (
							<p className="mx-auto max-w-2xl text-xs leading-5 text-white/85 sm:text-sm">
								{currentItem.caption}
							</p>
						)}
						<p className="mt-1 text-[11px] text-white/50">
							滚轮或双指可缩放 · 双击图片快速放大/还原 · ESC 关闭
						</p>
					</div>
				</motion.div>
			)}
		</AnimatePresence>,
		document.body,
	);
};

export default memo(ArticleImageLightbox);
