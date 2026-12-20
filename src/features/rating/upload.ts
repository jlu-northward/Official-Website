import { uploadImages as uploadWithIntent } from "../web-upload";
import { isPreview, request } from "./api";
import type { Upload } from "./types";

export async function uploadImages(
	files: File[],
	signal: AbortSignal,
): Promise<Upload[]> {
	if (isPreview()) {
		return files.map((file, index) => ({
			objectKey: `preview-${Date.now()}-${index}`,
			url: URL.createObjectURL(file),
		}));
	}
	return uploadWithIntent(files, "rate_image", request, { signal });
}
