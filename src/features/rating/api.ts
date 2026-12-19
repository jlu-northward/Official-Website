import type { Params } from "./types";
import { currentSession, requireSession, waitForWebSession } from "../web-auth";
import { webRequest } from "../web-api";
type PreviewTransport = (action: string, args: Params) => Promise<unknown>;
let preview: PreviewTransport | undefined;

export function routeChanged() {}
export const isPreview = () =>
	import.meta.env.DEV &&
	new URLSearchParams(location.search).get("preview") === "1";
export { currentSession, requireSession };

export async function connect(): Promise<{ uid: number | null }> {
	if (
		import.meta.env.DEV &&
		new URLSearchParams(location.search).get("preview") === "1"
	) {
		preview ??= (await import("./preview")).createPreviewTransport();
		return { uid: 42 };
	}
	const session = await waitForWebSession();
	const profile = await request<{ uid: number }>(
		"users/me",
		{},
		"GET",
		session.accessToken!,
	);
	return { uid: profile.uid };
}

export async function request<T>(
	path: string,
	params: Params = {},
	method = "GET",
	providedToken?: string,
	timeoutMs = 10000,
): Promise<T> {
	if (preview)
		return preview("request", { path, params, method }) as Promise<T>;
	return webRequest<T>(path, params, method, providedToken, timeoutMs);
}
