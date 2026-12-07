import { currentSession, isPreview, request, requireSession } from "./api";
import type { Upload } from "./types";

interface UploadIntent {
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
const allowedImages = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
	"image/bmp",
]);

export async function uploadImages(
	files: File[],
	signal: AbortSignal,
): Promise<Upload[]> {
	signal.throwIfAborted();
	if (!files.length) return [];
	if (files.length > 9) throw new Error("一次最多添加 9 张图片");
	for (const file of files) {
		if (!allowedImages.has(file.type))
			throw new Error("请选择 JPG、PNG、WebP、GIF 或 BMP 图片");
		if (!file.size || file.size > 10 * 1024 * 1024)
			throw new Error("每张图片需小于 10 MB");
	}
	if (isPreview())
		return files.map((_, index) => ({
			objectKey: `preview-${index}`,
			url: new URL("/brand/logo.png", location.origin).href,
		}));
	const session = currentSession();
	const intent = await request<UploadIntent>(
		"files/upload-intents",
		{
			scene: "rate_image",
			files: files.map((file) => ({
				fileName: file.name,
				contentType: file.type,
				size: file.size,
			})),
		},
		"POST",
	);
	requireSession(session);
	signal.throwIfAborted();
	if (intent.targets.length !== files.length)
		throw new Error("上传目标数量不匹配");
	const endpoint = new URL(
		/^https?:\/\//.test(intent.endpoint)
			? intent.endpoint
			: `https://${intent.endpoint}`,
	);
	const host = `${intent.bucket}.${endpoint.hostname}`;
	// 临时权限只允许服务端签发的对象。使用 OSS 标准表单上传，无 App 代理。
	if (
		endpoint.protocol !== "https:" ||
		!/^[a-z0-9-]+\.oss-[a-z0-9-]+\.aliyuncs\.com$/.test(host)
	)
		throw new Error("上传地址无效");
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(intent.credentials.accessKeySecret),
		{ name: "HMAC", hash: "SHA-1" },
		false,
		["sign"],
	);
	const result: Upload[] = [];
	for (const [index, file] of files.entries()) {
		requireSession(session);
		signal.throwIfAborted();
		const target = intent.targets[index];
		const policy = btoa(
			JSON.stringify({
				expiration: intent.expiresAt,
				conditions: [
					["eq", "$key", target.objectKey],
					["content-length-range", 1, file.size],
					["eq", "$Content-Type", file.type],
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
			"Content-Type": file.type,
			success_action_status: "204",
		}))
			form.append(name, value);
		form.append("file", file);
		const response = await fetch(`https://${host}/`, {
			method: "POST",
			body: form,
			credentials: "omit",
			signal,
		});
		requireSession(session);
		if (!response.ok) throw new Error("图片上传失败，请重试");
		result.push({ objectKey: target.objectKey, url: target.cdnUrl });
	}
	return result;
}
