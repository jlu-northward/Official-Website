import type { PreviewImage } from "./ImagePreview";

export async function downloadPreviewImage(image: PreviewImage) {
	if (window.flutter_inappwebview) {
		await window.flutter_inappwebview.callHandler(
			"saveWebImage",
			new URL(image.src, window.location.href).href,
			image.name || image.src.split("/").pop() || "northward.jpg",
		);
		return;
	}
	const response = await fetch(image.src);
	if (!response.ok) throw new Error("图片下载失败");
	const url = URL.createObjectURL(await response.blob());
	const link = document.createElement("a");
	link.href = url;
	link.download = image.name || image.src.split("/").pop() || "northward.jpg";
	link.rel = "noopener";
	link.style.display = "none";
	document.body.appendChild(link);
	link.click();
	window.setTimeout(() => {
		link.remove();
		URL.revokeObjectURL(url);
	}, 1000);
}
