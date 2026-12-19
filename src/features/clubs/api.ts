import { webRequest } from "../web-api";
import { uploadImages } from "../web-upload";
import type { ClubUpload } from "./types";

export async function connect(): Promise<{ uid: number | null }> {
	const response = await request<{ uid: number }>("api/users/me");
	return { uid: response.uid };
}

export async function request<T>(
	path: string,
	params: Record<string, unknown> = {},
	method = "GET",
	timeoutMs = 10000,
): Promise<T> {
	return webRequest<T>(path, params, method, undefined, timeoutMs);
}

export async function upload(
	file: File,
	scene: "club_avatar" | "club_background",
	businessId?: number,
): Promise<ClubUpload> {
	const uploaded = await uploadImages(
		[file],
		scene,
		(requestPath, params, method) => request(requestPath, params, method),
		{ businessId },
	);
	if (!uploaded[0]) throw new Error("图片上传失败");
	return uploaded[0];
}
