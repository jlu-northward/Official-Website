import type { PreviewImage } from "./ImagePreview";

export async function fetchPreviewImage(
	image: PreviewImage,
	options: {
		signal?: AbortSignal;
	} = {},
): Promise<Blob> {
	const controller = new AbortController();
	const abort = () => controller.abort();
	options.signal?.throwIfAborted();
	options.signal?.addEventListener("abort", abort, { once: true });
	const timer = setTimeout(abort, 15000);
	try {
		const response = await fetch(image.src, { signal: controller.signal });
		if (!response.ok) throw new Error("图片下载失败，请重试");
		const type = response.headers.get("content-type")?.split(";")[0] || "";
		if (!type.startsWith("image/")) throw new Error("返回的内容不是图片");
		const reader = response.body?.getReader();
		if (!reader) return await response.blob();
		const chunks: Uint8Array<ArrayBuffer>[] = [];
		let received = 0;
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			received += value.byteLength;
			if (received > 30 * 1024 * 1024) {
				await reader.cancel();
				throw new Error("图片过大，无法下载");
			}
			chunks.push(value as Uint8Array<ArrayBuffer>);
		}
		if (!received) throw new Error("图片内容为空");
		return new Blob(chunks, { type });
	} catch (error) {
		if (options.signal?.aborted) throw error;
		if (controller.signal.aborted) throw new Error("图片下载超时，请重试");
		throw error instanceof Error ? error : new Error("图片下载失败，请重试");
	} finally {
		clearTimeout(timer);
		options.signal?.removeEventListener("abort", abort);
	}
}

/** 浏览器环境下将图片交给下载行为；App 内改由宿主保存到系统相册。 */
export function downloadImageUrl(image: PreviewImage): void {
	const url = new URL(image.src, window.location.href);
	const sameOrigin = url.origin === window.location.origin;
	const link = document.createElement("a");
	link.href = url.href;
	if (sameOrigin) {
		link.download =
			image.name || url.pathname.split("/").pop() || "northward-image";
	}
	document.body.appendChild(link);
	link.click();
	link.remove();
}
