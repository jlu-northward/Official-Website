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

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_TRANSCODE_SIDE = 2560;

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

async function transcodeToJpeg(file: File): Promise<File> {
	if (typeof document === "undefined" || typeof URL === "undefined") {
		throw new Error("暂不支持该图片格式，请转换为 JPG 或 PNG 后重试");
	}
	const objectUrl = URL.createObjectURL(file);
	try {
		const image = await new Promise<HTMLImageElement>((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = () =>
				reject(new Error("当前浏览器无法解析该图片格式，请改用 JPG 或 PNG"));
			img.src = objectUrl;
		});
		const scale = Math.min(
			1,
			MAX_TRANSCODE_SIDE /
				Math.max(image.naturalWidth || 1, image.naturalHeight || 1),
		);
		const width = Math.max(1, Math.round(image.naturalWidth * scale));
		const height = Math.max(1, Math.round(image.naturalHeight * scale));
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("图片转换失败，请改用 JPG 或 PNG 后重试");
		ctx.drawImage(image, 0, 0, width, height);
		const blob = await new Promise<Blob | null>((resolve) =>
			canvas.toBlob(resolve, "image/jpeg", 0.88),
		);
		if (!blob || !blob.size) {
			throw new Error("图片转换失败，请改用 JPG 或 PNG 后重试");
		}
		const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
		return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}

async function prepareImageFile(
	file: File,
): Promise<{ file: File; contentType: string }> {
	if (!file.size) throw new Error("所选图片为空，请重新选择");
	const mime = resolveImageMime(file);
	if (transcodableMimes.has(mime)) {
		const converted = await transcodeToJpeg(file);
		if (converted.size > MAX_IMAGE_BYTES) {
			throw new Error("转换后的图片仍超过 10 MB，请压缩后重试");
		}
		return { file: converted, contentType: "image/jpeg" };
	}
	if (!allowedImages.has(mime)) {
		throw new Error("请选择 JPG、PNG、WebP、GIF、BMP 或 HEIC 图片");
	}
	if (file.size > MAX_IMAGE_BYTES) {
		if (mime === "image/gif") {
			throw new Error("GIF 动图需小于 10 MB");
		}
		const compressed = await transcodeToJpeg(file);
		if (compressed.size > MAX_IMAGE_BYTES) {
			throw new Error("每张图片需小于 10 MB");
		}
		return { file: compressed, contentType: "image/jpeg" };
	}
	return { file, contentType: mime };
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
	} = {},
): Promise<UploadedImage[]> {
	const signal = options.signal;
	signal?.throwIfAborted();
	if (!files.length) return [];
	if (files.length > 9) throw new Error("一次最多添加 9 张图片");

	const prepared = await Promise.all(files.map(prepareImageFile));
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
