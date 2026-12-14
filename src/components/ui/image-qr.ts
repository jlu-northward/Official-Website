import type { PreviewImage } from "./ImagePreview";
import { fetchPreviewImage } from "./image-download";

/** 在网页内解码，不依赖宿主扫码器或浏览器 BarcodeDetector。 */
export async function scanPreviewImage(
	image: PreviewImage,
	signal: AbortSignal,
): Promise<string[]> {
	const blob = await fetchPreviewImage(image, { signal });
	const url = URL.createObjectURL(blob);
	try {
		const element = new Image();
		element.src = url;
		await element.decode();
		signal.throwIfAborted();
		const scale = Math.min(
			1,
			1600 / Math.max(element.naturalWidth, element.naturalHeight),
		);
		const canvas = document.createElement("canvas");
		canvas.width = Math.max(1, Math.round(element.naturalWidth * scale));
		canvas.height = Math.max(1, Math.round(element.naturalHeight * scale));
		const context = canvas.getContext("2d", { willReadFrequently: true });
		if (!context) throw new Error("当前环境无法识别图片");
		context.drawImage(element, 0, 0, canvas.width, canvas.height);
		const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
		const { default: decode } = await import("jsqr");
		signal.throwIfAborted();
		const codes: string[] = [];
		// 擦除已识别区域后继续查找，支持一张图片中的多个二维码。
		for (let i = 0; i < 8; i++) {
			const result = decode(pixels.data, pixels.width, pixels.height);
			if (!result) break;
			if (result.data.trim() && !codes.includes(result.data.trim()))
				codes.push(result.data.trim());
			const points = [
				result.location.topLeftCorner,
				result.location.topRightCorner,
				result.location.bottomRightCorner,
				result.location.bottomLeftCorner,
			];
			context.beginPath();
			points.forEach((point, index) =>
				index
					? context.lineTo(point.x, point.y)
					: context.moveTo(point.x, point.y),
			);
			context.closePath();
			context.fillStyle = "white";
			context.fill();
			pixels.data.set(
				context.getImageData(0, 0, canvas.width, canvas.height).data,
			);
		}
		return codes;
	} finally {
		URL.revokeObjectURL(url);
	}
}

export function qrWebUrl(code: string): string | null {
	try {
		const url = new URL(code);
		return ["http:", "https:"].includes(url.protocol) ? url.href : null;
	} catch {
		return null;
	}
}
