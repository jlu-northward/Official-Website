const CACHE_PREFIX = "northward.web.cache.v1.";

interface CacheEnvelope<T> {
	savedAt: number;
	data: T;
}

export interface CacheEntry<T> {
	savedAt: number;
	ageMs: number;
	data: T;
}

export function readWebCacheEntry<T>(
	key: string,
	maxAgeMs: number,
): CacheEntry<T> | null {
	if (typeof window === "undefined") return null;
	try {
		const raw = window.localStorage.getItem(CACHE_PREFIX + key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<CacheEnvelope<T>> | null;
		if (!parsed || typeof parsed.savedAt !== "number" || !("data" in parsed)) {
			window.localStorage.removeItem(CACHE_PREFIX + key);
			return null;
		}
		const ageMs = Date.now() - parsed.savedAt;
		if (ageMs < -60_000 || ageMs > maxAgeMs) {
			window.localStorage.removeItem(CACHE_PREFIX + key);
			return null;
		}
		return {
			savedAt: parsed.savedAt,
			ageMs: Math.max(0, ageMs),
			data: parsed.data as T,
		};
	} catch {
		return null;
	}
}

export function readWebCache<T>(key: string, maxAgeMs: number): T | null {
	return readWebCacheEntry<T>(key, maxAgeMs)?.data ?? null;
}

export function writeWebCache<T>(key: string, data: T): void {
	if (typeof window === "undefined") return;
	try {
		const payload: CacheEnvelope<T> = { savedAt: Date.now(), data };
		window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(payload));
	} catch {
		// 隐私模式或配额不足时静默降级为无本地缓存。
	}
}

export function removeWebCache(key: string): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.removeItem(CACHE_PREFIX + key);
	} catch {}
}

export function clearWebCache(keyPrefix = ""): void {
	if (typeof window === "undefined") return;
	try {
		const fullPrefix = CACHE_PREFIX + keyPrefix;
		const keys: string[] = [];
		for (let i = 0; i < window.localStorage.length; i++) {
			const k = window.localStorage.key(i);
			if (k && k.startsWith(fullPrefix)) keys.push(k);
		}
		for (const k of keys) window.localStorage.removeItem(k);
	} catch {}
}
