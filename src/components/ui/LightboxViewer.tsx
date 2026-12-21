import { useRef, useState, type PointerEvent } from "react";
import {
	FiChevronLeft,
	FiChevronRight,
	FiMinus,
	FiMoreHorizontal,
	FiPlus,
	FiX,
} from "react-icons/fi";
import Lightbox, { type ZoomRef } from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import ImageActionSheet from "./ImageActionSheet";
import type { PreviewImage } from "./ImagePreview";
import ImageSaveButton from "./ImageSaveButton";

export default function LightboxViewer({
	open,
	actions,
	index,
	image,
	images,
	saveLabel,
	onCloseViewer,
	onOpenActions,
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
	saveLabel?: string;
	onCloseViewer: () => void;
	onOpenActions: () => void;
	onCloseActions: () => void;
	onViewIndex: (next: number) => void;
	onSlidePointerDown: (event: PointerEvent) => void;
	onSlidePointerEnd: () => void;
	onSlidePointerMove: (event: PointerEvent) => void;
	onSlideContextMenu: (event: React.MouseEvent) => void;
}) {
	const zoomRef = useRef<ZoomRef>(null);
	const [zoomLevel, setZoomLevel] = useState(1);

	const canZoomOut = zoomLevel > 1.01;
	const maxZoom = zoomRef.current?.maxZoom ?? 3;
	const canZoomIn = zoomLevel < maxZoom - 0.01;

	return (
		<>
			<Lightbox
				open={open}
				close={onCloseViewer}
				index={index}
				slides={images}
				plugins={[Zoom]}
				toolbar={{ buttons: [] }}
				animation={{ fade: 200, swipe: 320 }}
				zoom={{
					ref: zoomRef,
					maxZoomPixelRatio: 3,
					scrollToZoom: true,
				}}
				on={{
					view: ({ index: next }) => {
						onViewIndex(next);
						setZoomLevel(1);
					},
					zoom: ({ zoom }) => setZoomLevel(zoom),
				}}
				controller={{
					closeOnBackdropClick: true,
					closeOnPullDown: true,
					disableSwipeNavigation: images.length < 2,
				}}
				render={{
					buttonClose: () => null,
					buttonZoom: () => null,
					iconPrev: () => <FiChevronLeft className="h-5 w-5" />,
					iconNext: () => <FiChevronRight className="h-5 w-5" />,
					...(images.length < 2
						? { buttonPrev: () => null, buttonNext: () => null }
						: {}),
					controls: () => (
						<>
							{/* 顶部悬浮操作栏：左上关闭、居中页码（多图）、右上更多 */}
							<div className="image-viewer-topbar">
								<button
									type="button"
									className="image-viewer-glass-btn"
									aria-label="关闭预览"
									onClick={onCloseViewer}
								>
									<FiX className="h-[19px] w-[19px]" aria-hidden="true" />
								</button>

								{images.length > 1 ? (
									<div className="image-viewer-counter" aria-live="polite">
										{index + 1} / {images.length}
									</div>
								) : (
									<span />
								)}

								<button
									type="button"
									className="image-viewer-glass-btn"
									aria-label="更多图片操作"
									onClick={onOpenActions}
								>
									<FiMoreHorizontal
										className="h-[19px] w-[19px]"
										aria-hidden="true"
									/>
								</button>
							</div>

							{/* 底部悬浮操作坞：磨砂玻璃缩放胶囊 + 一键保存 */}
							<div className="image-viewer-dock">
								<div
									className="image-viewer-zoom-pill"
									role="group"
									aria-label="图片缩放"
								>
									<button
										type="button"
										className="image-viewer-zoom-btn"
										aria-label="缩小"
										disabled={!canZoomOut}
										onClick={() => zoomRef.current?.zoomOut()}
									>
										<FiMinus className="h-[17px] w-[17px]" aria-hidden="true" />
									</button>
									<button
										type="button"
										className="image-viewer-zoom-label"
										aria-label="重置缩放"
										disabled={!canZoomOut}
										onClick={() => zoomRef.current?.changeZoom(1)}
									>
										{Math.round(zoomLevel * 100)}%
									</button>
									<button
										type="button"
										className="image-viewer-zoom-btn"
										aria-label="放大"
										disabled={!canZoomIn}
										onClick={() => zoomRef.current?.zoomIn()}
									>
										<FiPlus className="h-[17px] w-[17px]" aria-hidden="true" />
									</button>
								</div>

								<ImageSaveButton
									image={image}
									variant="viewer"
									label={saveLabel}
								/>
							</div>
						</>
					),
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
				<ImageActionSheet
					image={image}
					images={images}
					saveLabel={saveLabel}
					onClose={onCloseActions}
				/>
			)}
		</>
	);
}
