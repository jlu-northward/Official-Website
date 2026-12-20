import { useRef, useState } from "react";
import { FiDownload } from "react-icons/fi";
import type { PreviewImage } from "./ImagePreview";
import { downloadImageUrl } from "./image-download";
import {
	isEmbeddedEnvironment,
	requestHostImageSave,
	supportsHostCapability,
} from "../../lib/host-bridge";

type Variant = "sheet" | "icon" | "community";

export default function ImageSaveButton({
	image,
	variant = "sheet",
	images,
}: {
	image: PreviewImage;
	variant?: Variant;
	images?: PreviewImage[];
}) {
	const [notice, setNotice] = useState("");
	const busy = useRef(false);
	const [saving, setSaving] = useState(false);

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
			} finally {
				busy.current = false;
				setSaving(false);
			}
			return;
		}
		try {
			for (const item of images || [image]) downloadImageUrl(item);
		} catch {
			setNotice("保存失败，请重试");
		}
	};

	const buttonClass =
		variant === "icon"
			? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/75 bg-card text-foreground transition-colors hover:border-primary/40 hover:text-primary active:scale-95 disabled:opacity-50"
			: variant === "community"
				? "inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
				: "image-preview-save";

	return (
		<div className={`image-save-control image-save-control--${variant}`}>
			<button
				type="button"
				className={buttonClass}
				aria-label={variant === "icon" ? "保存图片" : undefined}
				disabled={saving}
				onClick={(event) => {
					event.stopPropagation();
					void save();
				}}
				onPointerDown={(event) => event.stopPropagation()}
				onContextMenu={(event) => event.stopPropagation()}
			>
				<FiDownload className="h-4 w-4" aria-hidden="true" />
				{variant !== "icon" &&
					(images ? `保存所有图片（${images.length}张）` : "保存二维码到相册")}
			</button>
			{notice && (
				<p
					role="status"
					className="mt-2 text-center text-xs text-muted-foreground"
				>
					{notice}
				</p>
			)}
		</div>
	);
}
