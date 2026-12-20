import { fetchCurrentUserUid, webRequest } from "../web-api";
import { uploadImages } from "../web-upload";
import type { ClubUpload } from "./types";

type PreviewTransport = (
	path: string,
	params?: Record<string, unknown>,
	method?: string,
) => Promise<unknown>;

let preview: PreviewTransport | undefined;

export const isPreview = () =>
	import.meta.env.DEV &&
	typeof location !== "undefined" &&
	new URLSearchParams(location.search).get("preview") === "1";

export async function connect(): Promise<{ uid: number | null }> {
	if (isPreview()) {
		preview ??= (await import("./preview")).createClubsPreviewTransport();
		return { uid: 42 };
	}
	return { uid: await fetchCurrentUserUid() };
}

export async function request<T>(
	path: string,
	params: Record<string, unknown> = {},
	method = "GET",
	timeoutMs = 10000,
): Promise<T> {
	if (isPreview()) {
		preview ??= (await import("./preview")).createClubsPreviewTransport();
		return preview(path, params, method) as Promise<T>;
	}
	return webRequest<T>(path, params, method, timeoutMs);
}

export async function upload(
	file: File,
	scene: "club_avatar" | "club_background",
	businessId?: number,
): Promise<ClubUpload> {
	if (isPreview()) {
		const url = URL.createObjectURL(file);
		return { objectKey: url, url };
	}
	const uploaded = await uploadImages(
		[file],
		scene,
		(requestPath, params, method) => request(requestPath, params, method),
		{ businessId },
	);
	if (!uploaded[0]) throw new Error("图片上传失败");
	return uploaded[0];
}
