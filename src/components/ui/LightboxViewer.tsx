import { useEffect, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FiCopy, FiExternalLink, FiX, FiZoomIn, FiZoomOut } from "react-icons/fi";
import Lightbox from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import type { PreviewImage } from "./ImagePreview";
import ImageSaveButton from "./ImageSaveButton";
import { qrWebUrl, scanPreviewImage } from "./image-qr";

function ActionSheet({
	image,
	images,
	onClose,
}: {
	image: PreviewImage;
	images: PreviewImage[];
	onClose: () => void;
}) {
	const [codes, setCodes] = useState<string[]>([]);
	const [notice, setNotice] = useState("");
	useEffect(() => {
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		document.addEventListener("keydown", closeOnEscape);
		return () => {
			document.body.style.overflow = previousOverflow;
			document.removeEventListener("keydown", closeOnEscape);
		};
	}, [onClose]);
	useEffect(() => {
		let alive = true;
		setCodes([]);
		const controller = new AbortController();
		const timer = window.setTimeout(() => {
			void scanPreviewImage(image, controller.signal)
				.then((value) => {
					if (alive && value.length) setCodes(value);
				})
				.catch(() => {});
		}, 280);
		return () => {
			alive = false;
			controller.abort();
			window.clearTimeout(timer);
		};
	}, [image]);
	const useCode = async (code: string) => {
		const url = qrWebUrl(code);
		if (url) {
			window.location.assign(url);
			return;
		}
		try {
			if (!navigator.clipboard?.writeText)
				throw new Error("当前环境无法复制，请手动选择二维码内容");
			await navigator.clipboard.writeText(code);
			setNotice("二维码内容已复制");
		} catch (error) {
			setNotice(
				error instanceof Error ? error.message : "复制失败，请手动选择内容",
			);
		}
	};
	return typeof document !== "undefined"
		? createPortal(
				<AnimatePresence>
					<motion.div
						className="image-preview-sheet"
						role="dialog"
						aria-modal="true"
						aria-label="图片操作"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
					>
						<button
							type="button"
							className="image-preview-backdrop"
							aria-label="关闭图片操作"
							onPointerDown={(event) => {
								event.preventDefault();
								event.stopPropagation();
								onClose();
							}}
							onClick={onClose}
						/>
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
								{codes.map((code) => (
									<button
										className="image-preview-qr"
										key={code}
										onClick={() => void useCode(code)}
									>
										{qrWebUrl(code) ? <FiExternalLink /> : <FiCopy />}
										<span>
											<strong>
												{qrWebUrl(code) ? "打开二维码链接" : "复制二维码内容"}
											</strong>
											<small>{code}</small>
										</span>
									</button>
								))}
								<ImageSaveButton image={image} />
								{images.length > 1 && (
									<ImageSaveButton image={image} images={images} />
								)}
								<button
									type="button"
									className="image-preview-cancel"
									onClick={onClose}
								>
									<FiX />
									取消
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

export default function LightboxViewer({
	open,
	actions,
	index,
	image,
	images,
	onCloseViewer,
	onCloseActions,
	onViewIndex,
	onSlidePointerDown,
	onSlidePointerEnd,
	onSlidePointerMove,
	onSlideContextMenu,
}: {
	open: boolean;
	actions: boolean;
	index: number;
	image: PreviewImage;
	images: PreviewImage[];
	onCloseViewer: () => void;
	onCloseActions: () => void;
	onViewIndex: (next: number) => void;
	onSlidePointerDown: (event: PointerEvent) => void;
	onSlidePointerEnd: () => void;
	onSlidePointerMove: (event: PointerEvent) => void;
	onSlideContextMenu: (event: React.MouseEvent) => void;
}) {
	return (
		<>
			<Lightbox
				open={open}
				close={onCloseViewer}
				index={index}
				slides={images}
				plugins={[Counter, Zoom]}
				toolbar={{ buttons: ["close", "zoom"] }}
				animation={{ fade: 250, swipe: 420 }}
				zoom={{ maxZoomPixelRatio: 3 }}
				counter={{ container: { style: { top: 20, bottom: "auto" } } }}
				on={{ view: ({ index: next }) => onViewIndex(next) }}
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
						draggable: false,
						onPointerDown: onSlidePointerDown,
						onPointerUp: onSlidePointerEnd,
						onPointerCancel: onSlidePointerEnd,
						onPointerMove: onSlidePointerMove,
						onPointerLeave: onSlidePointerEnd,
						onContextMenu: onSlideContextMenu,
					}),
				}}
			/>
			{actions && (
				<ActionSheet
					image={image}
					images={images}
					onClose={onCloseActions}
				/>
			)}
		</>
	);
}
