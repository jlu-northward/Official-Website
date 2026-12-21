import { useRef, useState } from "react";
import { FiDownload, FiLayers } from "react-icons/fi";
import type { PreviewImage } from "./ImagePreview";
import { downloadImageUrl } from "./image-download";
import {
	isEmbeddedEnvironment,
	requestHostImageSave,
	supportsHostCapability,
} from "../../lib/host-bridge";

type Variant = "sheet" | "icon" | "community" | "viewer";

export default function ImageSaveButton({
	image,
	variant = "sheet",
	images,
	label,
	onSaved,
}: {
	image: PreviewImage;
	variant?: Variant;
	images?: PreviewImage[];
	label?: string;
	onSaved?: () => void;
}) {
	const [notice, setNotice] = useState("");
	const busy = useRef(false);
	const [saving, setSaving] = useState(false);
	const isMulti = Boolean(images && images.length > 1);
	const resolvedLabel =
		label ||
		(isMulti ? `保存全部图片（${images!.length}张）` : "保存图片");

	const save = async () => {
		if (busy.current) return;
		setNotice("");
		if (isEmbeddedEnvironment()) {
			if (!supportsHostCapability("imageSave")) {
				setNotice("当前版本暂不支持保存图片");
				return;
			}
			busy.current = true;
			setSaving(true);
			try {
				await requestHostImageSave((images || [image]).map((item) => item.src));
				onSaved?.();
			} finally {
				busy.current = false;
				setSaving(false);
			}
			return;
		}
		try {
			for (const item of images || [image]) downloadImageUrl(item);
			onSaved?.();
		} catch {
			setNotice("保存失败，请重试");
		}
	};

	const buttonClass =
		variant === "icon"
			? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/75 bg-card text-foreground transition-colors hover:border-primary/40 hover:text-primary active:scale-95 disabled:opacity-50"
			: variant === "community"
				? "inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
				: variant === "viewer"
					? "image-viewer-glass-btn"
					: "image-sheet-row";

	const isIconOnly = variant === "icon" || variant === "viewer";
	const Icon = isMulti ? FiLayers : FiDownload;

	return (
		<div className={`image-save-control image-save-control--${variant}`}>
			<button
				type="button"
				className={buttonClass}
				aria-label={isIconOnly ? resolvedLabel : undefined}
				title={isIconOnly ? resolvedLabel : undefined}
				disabled={saving}
				onClick={(event) => {
					event.stopPropagation();
					void save();
				}}
				onPointerDown={(event) => event.stopPropagation()}
				onContextMenu={(event) => event.stopPropagation()}
			>
				<Icon
					className={
						variant === "sheet"
							? "h-[19px] w-[19px] shrink-0 text-foreground/85"
							: variant === "viewer"
								? "h-[18px] w-[18px] shrink-0"
								: "h-4 w-4 shrink-0"
					}
					aria-hidden="true"
				/>
				{!isIconOnly && (
					<span>{saving ? "正在保存…" : resolvedLabel}</span>
				)}
			</button>
			{notice && (
				<p
					role="status"
					className="image-save-notice mt-1.5 text-center text-xs text-muted-foreground"
				>
					{notice}
				</p>
			)}
		</div>
	);
}
