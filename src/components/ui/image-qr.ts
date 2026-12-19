import type { PreviewImage } from "./ImagePreview";
import { fetchPreviewImage } from "./image-download";

type BarcodeDetectorLike = {
	detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
};
type BarcodeDetectorConstructor = {
	new (options?: { formats?: string[] }): BarcodeDetectorLike;
	getSupportedFormats?: () => Promise<string[]>;
};

async function detectWithNative(
	element: HTMLImageElement,
	signal: AbortSignal,
): Promise<string[] | null> {
	const Detector = (
		globalThis as { BarcodeDetector?: BarcodeDetectorConstructor }
	).BarcodeDetector;
	if (!Detector) return null;
	try {
		if (Detector.getSupportedFormats) {
			const formats = await Detector.getSupportedFormats();
			if (!formats.includes("qr_code")) return null;
		}
		signal.throwIfAborted();
		const detected = await new Detector({ formats: ["qr_code"] }).detect(
			element,
		);
		signal.throwIfAborted();
		const codes: string[] = [];
		for (const item of detected) {
			const text = item.rawValue?.trim();
			if (text && !codes.includes(text)) codes.push(text);
		}
		return codes;
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError")
			throw error;
		return null;
	}
}

function maskQrBoxInPlace(
	data: Uint8ClampedArray,
	width: number,
	height: number,
	corners: Array<{ x: number; y: number }>,
) {
	let minX = width;
	let minY = height;
	let maxX = 0;
	let maxY = 0;
	for (const point of corners) {
		if (point.x < minX) minX = point.x;
		if (point.y < minY) minY = point.y;
		if (point.x > maxX) maxX = point.x;
		if (point.y > maxY) maxY = point.y;
	}
	const startX = Math.max(0, Math.floor(minX) - 2);
	const startY = Math.max(0, Math.floor(minY) - 2);
	const endX = Math.min(width - 1, Math.ceil(maxX) + 2);
	const endY = Math.min(height - 1, Math.ceil(maxY) + 2);
	for (let y = startY; y <= endY; y++) {
		let offset = (y * width + startX) * 4;
		for (let x = startX; x <= endX; x++) {
			data[offset] = 255;
			data[offset + 1] = 255;
			data[offset + 2] = 255;
			data[offset + 3] = 255;
			offset += 4;
		}
	}
}

/** 优先使用原生 BarcodeDetector，不支持时降级到离屏降采样后的 jsQR。 */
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
		const nativeCodes = await detectWithNative(element, signal);
		if (nativeCodes) return nativeCodes;

		const scale = Math.min(
			1,
			1024 / Math.max(element.naturalWidth, element.naturalHeight),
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
		// 仅读取一次 ImageData，并在同一份 Uint8ClampedArray 上原地擦除已识别区域。
		for (let i = 0; i < 8; i++) {
			const result = decode(pixels.data, pixels.width, pixels.height);
			if (!result) break;
			const text = result.data.trim();
			if (text && !codes.includes(text)) codes.push(text);
			maskQrBoxInPlace(pixels.data, pixels.width, pixels.height, [
				result.location.topLeftCorner,
				result.location.topRightCorner,
				result.location.bottomRightCorner,
				result.location.bottomLeftCorner,
			]);
			if (i < 7) {
				await new Promise((resolve) => setTimeout(resolve, 0));
				signal.throwIfAborted();
			}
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
