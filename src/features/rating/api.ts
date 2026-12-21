import type { Params } from "./types";
import { currentSession, requireSession } from "../web-auth";
import { fetchCurrentUserUid, webRequest } from "../web-api";
import { clearWebCache } from "../web-cache";

type PreviewTransport = (action: string, args: Params) => Promise<unknown>;
let preview: PreviewTransport | undefined;

interface GetCacheEntry {
	data: unknown;
	savedAt: number;
}

const MAX_GET_CACHE_ENTRIES = 120;
const getCache = new Map<string, GetCacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();
let cacheWriteEpoch = 0;
let rankMutationEpoch = 0;

function normalizePath(path: string): string {
	return path.replace(/^\/?api\//, "");
}

function getFreshTtlMs(path: string): number {
	const normalized = normalizePath(path);
	if (normalized === "users/campus") return 30 * 60_000;
	if (normalized === "rate/ranks") return 2 * 60_000;
	if (normalized.startsWith("rate/subjects/")) return 60_000;
	if (normalized.startsWith("rate/subject/")) return 45_000;
	if (normalized.startsWith("rate/comments/")) return 30_000;
	return 0;
}

function buildCacheKey(session: number, path: string, params: Params): string {
	const normalized = normalizePath(path);
	const entries = Object.entries(params)
		.filter(([, value]) => value != null)
		.sort(([a], [b]) => a.localeCompare(b));
	return `${session}:${normalized}?${JSON.stringify(entries)}`;
}

function writeGetCache(key: string, data: unknown) {
	if (getCache.has(key)) getCache.delete(key);
	getCache.set(key, { data, savedAt: Date.now() });
	if (getCache.size > MAX_GET_CACHE_ENTRIES) {
		const oldest = getCache.keys().next().value;
		if (oldest !== undefined) getCache.delete(oldest);
	}
}

function invalidateByPrefixes(prefixes: string[]) {
	for (const map of [getCache, inFlight]) {
		for (const key of Array.from(map.keys())) {
			const colon = key.indexOf(":");
			const pathPart = colon >= 0 ? key.slice(colon + 1) : key;
			if (prefixes.some((prefix) => pathPart.startsWith(prefix))) {
				map.delete(key);
			}
		}
	}
}

function invalidateAfterMutation(path: string) {
	const normalized = normalizePath(path);
	cacheWriteEpoch++;
	if (/^rate\/comments\/[^/]+\/[^/]+\/like$/.test(normalized)) {
		invalidateByPrefixes(["rate/comments/"]);
		return;
	}
	rankMutationEpoch++;
	if (normalized === "rate/subject/create") {
		invalidateByPrefixes(["rate/subjects/", "rate/ranks"]);
		clearWebCache("rating.preview.");
		return;
	}
	invalidateByPrefixes(["rate/subject/", "rate/comments/", "rate/subjects/"]);
	clearWebCache("rating.preview.");
}

export function getRatingDataEpoch(): number {
	return rankMutationEpoch;
}

export function clearRatingRequestCache(): void {
	getCache.clear();
	inFlight.clear();
	cacheWriteEpoch++;
	rankMutationEpoch++;
}

export function peekRatingCache<T>(
	path: string,
	params: Params = {},
): T | null {
	if (preview) return null;
	const ttlMs = getFreshTtlMs(path);
	if (ttlMs <= 0) return null;
	const key = buildCacheKey(currentSession(), path, params);
	const entry = getCache.get(key);
	if (!entry) return null;
	if (Date.now() - entry.savedAt >= ttlMs) {
		getCache.delete(key);
		return null;
	}
	return entry.data as T;
}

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
	force = false,
): Promise<T> {
	if (preview) {
		const envelope = (await preview("request", { path, params, method })) as {
			data: T;
		};
		return envelope.data;
	}
	const upperMethod = method.toUpperCase();
	const ttlMs = upperMethod === "GET" ? getFreshTtlMs(path) : 0;
	if (upperMethod === "GET" && ttlMs > 0) {
		const session = currentSession();
		const key = buildCacheKey(session, path, params);
		if (!force) {
			const cached = getCache.get(key);
			if (cached) {
				if (Date.now() - cached.savedAt < ttlMs) {
					return cached.data as T;
				}
				getCache.delete(key);
			}
			const pending = inFlight.get(key);
			if (pending) return pending as Promise<T>;
		}
		const epochAtStart = cacheWriteEpoch;
		const promise = webRequest<T>(path, params, upperMethod, timeoutMs)
			.then((data) => {
				if (currentSession() === session && cacheWriteEpoch === epochAtStart) {
					writeGetCache(key, data);
				}
				return data;
			})
			.finally(() => {
				if (inFlight.get(key) === promise) inFlight.delete(key);
			});
		inFlight.set(key, promise);
		return promise;
	}
	const data = await webRequest<T>(path, params, upperMethod, timeoutMs);
	if (upperMethod !== "GET") {
		invalidateAfterMutation(path);
	}
	return data;
}
