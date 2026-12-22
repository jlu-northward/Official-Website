import { currentSession, requireSession } from "./web-auth";

export interface UploadedImage {
	objectKey: string;
	url: string | null;
}

export interface UploadIntent {
	bucket: string;
	endpoint: string;
	expiresAt: string;
	credentials: {
		accessKeyId: string;
		accessKeySecret: string;
		securityToken: string;
	};
	targets: { objectKey: string; cdnUrl: string }[];
}

export type IntentRequest = <T>(
	path: string,
	params: Record<string, unknown>,
	method: string,
) => Promise<T>;

export interface ImageCompressionOptions {
	/** 长边最大像素（默认 2048，聊天室等高频场景可传 1600） */
	maxSide?: number;
	/** 压缩质量 0~1（默认 0.82） */
	quality?: number;
	/** 小于该体积且未超分辨率的图片跳过重编码（默认 300 KB） */
	skipBelowBytes?: number;
	/** 优先输出 WebP（不支持 WebP 编码的浏览器自动回退 JPEG） */
	preferWebp?: boolean;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_SIDE = 2048;
const DEFAULT_QUALITY = 0.82;
const DEFAULT_SKIP_BELOW_BYTES = 300 * 1024;

const allowedImages = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
	"image/bmp",
]);

const extensionMimeMap: Record<string, string> = {
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
	gif: "image/gif",
	bmp: "image/bmp",
	heic: "image/heic",
	heif: "image/heif",
};

const transcodableMimes = new Set(["image/heic", "image/heif"]);

function resolveImageMime(file: File): string {
	const raw = (file.type || "").split(";", 1)[0].trim().toLowerCase();
	if (raw === "image/jpg") return "image/jpeg";
	if (raw && raw !== "application/octet-stream") return raw;
	const ext = file.name.split(".").pop()?.trim().toLowerCase() || "";
	return extensionMimeMap[ext] || "";
}

async function encodeCanvasBlob(
	canvas: HTMLCanvasElement,
	mime: string,
	quality: number,
): Promise<Blob | null> {
	return new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, mime, quality),
	);
}

async function decodeImageElement(file: File): Promise<HTMLImageElement> {
	if (typeof document === "undefined" || typeof URL === "undefined") {
		throw new Error("暂不支持该图片格式，请转换为 JPG 或 PNG 后重试");
	}
	const objectUrl = URL.createObjectURL(file);
	try {
		return await new Promise<HTMLImageElement>((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = () =>
				reject(new Error("当前浏览器无法解析该图片格式，请改用 JPG 或 PNG"));
			img.src = objectUrl;
		});
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}

async function compressImageFile(
	file: File,
	originalMime: string,
	options: ImageCompressionOptions = {},
): Promise<{ file: File; contentType: string }> {
	const maxSide = Math.max(320, options.maxSide ?? DEFAULT_MAX_SIDE);
	const quality = Math.min(0.95, Math.max(0.4, options.quality ?? DEFAULT_QUALITY));
	const skipBelowBytes = Math.max(0, options.skipBelowBytes ?? DEFAULT_SKIP_BELOW_BYTES);
	const preferWebp = options.preferWebp ?? true;
	const mustTranscode =
		transcodableMimes.has(originalMime) ||
		originalMime === "image/bmp" ||
		file.size > MAX_IMAGE_BYTES;

	if (typeof document === "undefined" || typeof URL === "undefined") {
		if (mustTranscode) {
			throw new Error("暂不支持该图片格式，请转换为 JPG 或 PNG 后重试");
		}
		return { file, contentType: originalMime };
	}

	let image: HTMLImageElement;
	try {
		image = await decodeImageElement(file);
	} catch (error) {
		if (mustTranscode) throw error;
		return { file, contentType: originalMime };
	}

	const naturalWidth = image.naturalWidth || 1;
	const naturalHeight = image.naturalHeight || 1;
	const longestSide = Math.max(naturalWidth, naturalHeight);
	const needsResize = longestSide > maxSide;

	if (!mustTranscode && !needsResize && file.size <= skipBelowBytes) {
		return { file, contentType: originalMime };
	}

	const scale = needsResize ? maxSide / longestSide : 1;
	const width = Math.max(1, Math.round(naturalWidth * scale));
	const height = Math.max(1, Math.round(naturalHeight * scale));
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		if (mustTranscode) {
			throw new Error("图片转换失败，请改用 JPG 或 PNG 后重试");
		}
		return { file, contentType: originalMime };
	}

	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";

	// 先尝试 WebP（保留 PNG 透明通道且压缩率高）；不支持编码时回退 JPEG（白底防透明变黑）
	let blob: Blob | null = null;
	let outMime = "image/jpeg";
	let outExt = "jpg";

	if (preferWebp) {
		ctx.drawImage(image, 0, 0, width, height);
		const webpBlob = await encodeCanvasBlob(canvas, "image/webp", quality);
		if (webpBlob && webpBlob.size > 0 && webpBlob.type === "image/webp") {
			blob = webpBlob;
			outMime = "image/webp";
			outExt = "webp";
		}
	}

	if (!blob) {
		ctx.clearRect(0, 0, width, height);
		if (originalMime === "image/png") {
			ctx.fillStyle = "#ffffff";
			ctx.fillRect(0, 0, width, height);
		}
		ctx.drawImage(image, 0, 0, width, height);
		blob = await encodeCanvasBlob(canvas, "image/jpeg", quality);
		outMime = "image/jpeg";
		outExt = "jpg";
	}

	if (blob && blob.size > MAX_IMAGE_BYTES) {
		blob = await encodeCanvasBlob(canvas, outMime, 0.65);
	}

	if (!blob || !blob.size) {
		if (mustTranscode) {
			throw new Error("图片转换失败，请改用 JPG 或 PNG 后重试");
		}
		return { file, contentType: originalMime };
	}

	// 兜底：若无需转码/缩放且压缩反而变大，保留原图避免负优化
	if (!mustTranscode && !needsResize && blob.size >= file.size) {
		return { file, contentType: originalMime };
	}

	if (blob.size > MAX_IMAGE_BYTES) {
		throw new Error("每张图片需小于 10 MB，请压缩后重试");
	}

	const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
	return {
		file: new File([blob], `${baseName}.${outExt}`, { type: outMime }),
		contentType: outMime,
	};
}

async function prepareImageFile(
	file: File,
	compression?: ImageCompressionOptions,
): Promise<{ file: File; contentType: string }> {
	if (!file.size) throw new Error("所选图片为空，请重新选择");
	const mime = resolveImageMime(file);
	if (!transcodableMimes.has(mime) && !allowedImages.has(mime)) {
		throw new Error("请选择 JPG、PNG、WebP、GIF、BMP 或 HEIC 图片");
	}
	// GIF 动图不走 canvas 重编码，避免丢失动画帧
	if (mime === "image/gif") {
		if (file.size > MAX_IMAGE_BYTES) {
			throw new Error("GIF 动图需小于 10 MB");
		}
		return { file, contentType: mime };
	}
	return compressImageFile(file, mime, compression);
}

async function readOssError(response: Response): Promise<string> {
	try {
		const text =
			typeof response.text === "function" ? await response.text() : "";
		const code = text.match(/<Code>([^<]+)<\/Code>/)?.[1]?.trim();
		const message = text.match(/<Message>([^<]+)<\/Message>/)?.[1]?.trim();
		if (code) {
			return `图片上传失败（${response.status} ${code}${message ? `：${message}` : ""}）`;
		}
	} catch {
		// 忽略解析失败，退回状态码提示。
	}
	return response.status
		? `图片上传失败（HTTP ${response.status}），请重试`
		: "图片上传失败，请重试";
}

export async function uploadImages(
	files: File[],
	scene: string,
	request: IntentRequest,
	options: {
		businessId?: number;
		variants?: (string | undefined)[];
		signal?: AbortSignal;
		compression?: ImageCompressionOptions;
	} = {},
): Promise<UploadedImage[]> {
	const signal = options.signal;
	signal?.throwIfAborted();
	if (!files.length) return [];
	if (files.length > 9) throw new Error("一次最多添加 9 张图片");

	const prepared = await Promise.all(
		files.map((file) => prepareImageFile(file, options.compression)),
	);
	signal?.throwIfAborted();

	const session = currentSession();
	const intent = await request<UploadIntent>(
		"files/upload-intents",
		{
			scene,
			businessId: options.businessId,
			files: prepared.map(({ file, contentType }, index) => ({
				fileName: file.name,
				contentType,
				size: file.size,
				variant: options.variants?.[index],
			})),
		},
		"POST",
	);
	requireSession(session);
	signal?.throwIfAborted();
	if (intent.targets.length !== prepared.length)
		throw new Error("上传目标数量不匹配");
	const endpoint = new URL(
		/^https?:\/\//.test(intent.endpoint)
			? intent.endpoint
			: `https://${intent.endpoint}`,
	);
	const host = `${intent.bucket}.${endpoint.hostname}`;
	if (
		endpoint.protocol !== "https:" ||
		!/^[a-z0-9-]+\.oss-[a-z0-9-]+\.aliyuncs\.com$/.test(host)
	)
		throw new Error("上传地址无效");
	if (!globalThis.crypto?.subtle) {
		throw new Error(
			"当前非 HTTPS 环境，浏览器禁止加密签名，请使用 HTTPS 或 localhost 访问",
		);
	}
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(intent.credentials.accessKeySecret),
		{ name: "HMAC", hash: "SHA-1" },
		false,
		["sign"],
	);
	const results: UploadedImage[] = [];
	for (const [index, { file, contentType }] of prepared.entries()) {
		requireSession(session);
		signal?.throwIfAborted();
		const target = intent.targets[index];
		const policy = btoa(
			JSON.stringify({
				expiration: intent.expiresAt,
				conditions: [
					["eq", "$key", target.objectKey],
					["content-length-range", 1, file.size],
					["eq", "$Content-Type", contentType],
					["eq", "$x-oss-security-token", intent.credentials.securityToken],
				],
			}),
		);
		const signature = btoa(
			String.fromCharCode(
				...new Uint8Array(
					await crypto.subtle.sign(
						"HMAC",
						key,
						new TextEncoder().encode(policy),
					),
				),
			),
		);
		const form = new FormData();
		for (const [name, value] of Object.entries({
			key: target.objectKey,
			policy,
			OSSAccessKeyId: intent.credentials.accessKeyId,
			signature,
			"x-oss-security-token": intent.credentials.securityToken,
			"Content-Type": contentType,
			success_action_status: "204",
		}))
			form.append(name, value);
		form.append("file", file);
		let response: Response;
		try {
			response = await fetch(`https://${host}/`, {
				method: "POST",
				body: form,
				credentials: "omit",
				signal,
			});
		} catch (error) {
			if (signal?.aborted) throw error;
			throw new Error("图片上传失败，请检查网络连接或 OSS 跨域（CORS）配置");
		}
		requireSession(session);
		if (!response.ok) throw new Error(await readOssError(response));
		results.push({ objectKey: target.objectKey, url: target.cdnUrl });
	}
	return results;
}
