import type { Params } from "./types";
import { currentSession, requireSession } from "../web-auth";
import { fetchCurrentUserUid, webRequest } from "../web-api";

type PreviewTransport = (action: string, args: Params) => Promise<unknown>;
let preview: PreviewTransport | undefined;

export const isPreview = () =>
	import.meta.env.DEV &&
	typeof location !== "undefined" &&
	new URLSearchParams(location.search).get("preview") === "1";
export { currentSession, requireSession };

export async function connect(): Promise<{ uid: number | null }> {
	if (isPreview()) {
		preview ??= (await import("./preview")).createPreviewTransport();
		return { uid: 42 };
	}
	return { uid: await fetchCurrentUserUid() };
}

export async function request<T>(
	path: string,
	params: Params = {},
	method = "GET",
	timeoutMs = 10000,
): Promise<T> {
	if (preview) {
		const envelope = (await preview("request", { path, params, method })) as {
			data: T;
		};
		return envelope.data;
	}
	return webRequest<T>(path, params, method, timeoutMs);
}
