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
			? "community-icon-button"
			: variant === "community"
				? "community-button tutoring-save"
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
				<FiDownload aria-hidden="true" />
				{variant !== "icon" &&
					(images ? `保存所有图片（${images.length}张）` : "保存图片")}
			</button>
			{notice && <p role="status">{notice}</p>}
		</div>
	);
}
