import { uploadImages as uploadWithIntent } from "../web-upload";
import { isPreview, request } from "./api";
import type { Upload } from "./types";

export async function uploadImages(
	files: File[],
	signal: AbortSignal,
): Promise<Upload[]> {
	if (isPreview()) {
		return files.map((_, index) => ({
			objectKey: `preview-${index}`,
			url: new URL("/brand/logo.png", location.origin).href,
		}));
	}
	return uploadWithIntent(files, "rate_image", request, { signal });
}
