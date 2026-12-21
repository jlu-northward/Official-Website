import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FiChevronRight, FiCopy, FiExternalLink } from "react-icons/fi";
import type { PreviewImage } from "./ImagePreview";
import ImageSaveButton from "./ImageSaveButton";
import { qrWebUrl, scanPreviewImage } from "./image-qr";

export interface ImageActionSheetProps {
	image: PreviewImage;
	images: PreviewImage[];
	saveLabel?: string;
	onClose: () => void;
}

/**
 * 公共图片操作底部抽屉（对齐原生 App ImageActionSheet）：
 * - 分组圆角卡片 + 细分割线，无突兀色块；
 * - 默认文案为“保存图片 / 保存全部图片”；
 * - 延迟 260ms 后台静默扫描二维码，仅识别到时平滑浮现操作卡片。
 */
export default function ImageActionSheet({
	image,
	images,
	saveLabel,
	onClose,
}: ImageActionSheetProps) {
	const [codes, setCodes] = useState<string[]>([]);
	const [notice, setNotice] = useState("");

	useEffect(() => {
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		document.addEventListener("keydown", closeOnEscape);
		return () => document.removeEventListener("keydown", closeOnEscape);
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
		}, 260);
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

	if (typeof document === "undefined") return null;

	return createPortal(
		<AnimatePresence>
			<motion.div
				className="image-preview-sheet"
				role="dialog"
				aria-modal="true"
				aria-label="图片操作"
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				exit={{ opacity: 0 }}
				transition={{ duration: 0.16, ease: "easeOut" }}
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
					transition={{ type: "spring", damping: 32, stiffness: 360 }}
					onClick={(event) => event.stopPropagation()}
				>
					<div className="image-preview-handle" aria-hidden="true" />
					<div className="image-preview-actions">
						{codes.length > 0 && (
							<div className="image-sheet-group">
								{codes.map((code) => {
									const isUrl = Boolean(qrWebUrl(code));
									return (
										<button
											type="button"
											className="image-preview-qr"
											key={code}
											onClick={() => void useCode(code)}
										>
											<span className="image-preview-qr-badge" aria-hidden="true">
												{isUrl ? (
													<FiExternalLink className="h-[18px] w-[18px]" />
												) : (
													<FiCopy className="h-[18px] w-[18px]" />
												)}
											</span>
											<span className="image-preview-qr-text">
												<strong>
													{isUrl ? "打开图中二维码链接" : "复制图中二维码内容"}
												</strong>
												<small>{code}</small>
											</span>
											<FiChevronRight
												className="h-4 w-4 shrink-0 text-muted-foreground/70"
												aria-hidden="true"
											/>
										</button>
									);
								})}
							</div>
						)}

						<div className="image-sheet-group">
							<ImageSaveButton
								image={image}
								variant="sheet"
								label={saveLabel}
								onSaved={onClose}
							/>
							{images.length > 1 && (
								<ImageSaveButton
									image={image}
									images={images}
									variant="sheet"
									onSaved={onClose}
								/>
							)}
						</div>

						<div className="image-sheet-group">
							<button
								type="button"
								className="image-preview-cancel"
								onClick={onClose}
							>
								取消
							</button>
						</div>

						{notice && (
							<p role="status" className="image-sheet-notice">
								{notice}
							</p>
						)}
					</div>
				</motion.div>
			</motion.div>
		</AnimatePresence>,
		document.body,
	);
}
