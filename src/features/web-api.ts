import {
	currentSession,
	requireSession,
	waitForWebSession,
	watchWebSession,
} from "./web-auth";

interface ApiEnvelope<T> {
	success: boolean;
	message?: string;
	data: T;
}

const configuredBackendBase = import.meta.env.DEV
	? "/"
	: import.meta.env.PUBLIC_BACKEND_BASE_URL;
const backendBase =
	configuredBackendBase === "/"
		? ""
		: (configuredBackendBase || "https://api.northward.zone").replace(
				/\/$/,
				"",
			);

export async function webRequest<T>(
	path: string,
	params: Record<string, unknown> = {},
	method = "GET",
	timeoutMs = 10000,
): Promise<T> {
	const session = await waitForWebSession();
	const version = currentSession();
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), timeoutMs);
	const stopWatching = watchWebSession(() => {
		if (currentSession() !== version) controller.abort();
	});
	try {
		const url = new URL(
			`${backendBase}/api/${path.replace(/^\/?api\//, "")}`,
			window.location.origin,
		);
		const headers: Record<string, string> = { Accept: "application/json" };
		const token = session.accessToken;
		if (token) headers.Authorization = `Bearer ${token}`;
		const init: RequestInit = {
			method,
			headers,
			credentials: "omit",
			cache: "no-store",
			signal: controller.signal,
		};
		if (method === "GET") {
			for (const [key, value] of Object.entries(params))
				if (value != null) url.searchParams.set(key, String(value));
		} else {
			headers["Content-Type"] = "application/json";
			init.body = JSON.stringify(params);
		}
		const response = await fetch(url, init);
		requireSession(version);
		if (response.status === 401) {
			window.dispatchEvent(new Event("web-auth-required"));
			throw new Error("登录已过期，请返回向北 App 重新登录");
		}
		if (response.status === 429)
			throw new Error("请求过于频繁，请稍后再试（429）");
		if (
			!response.ok &&
			!response.headers?.get("content-type")?.includes("application/json")
		)
			throw new Error(`服务暂时不可用（${response.status}），请稍后重试`);
		const body = (await response.json()) as ApiEnvelope<T>;
		requireSession(version);
		if (!response.ok || body.success !== true)
			throw new Error(body.message || `请求失败（${response.status}）`);
		return body.data;
	} catch (error) {
		if (controller.signal.aborted && currentSession() !== version)
			throw new Error("登录状态已变化，请重试");
		if (controller.signal.aborted)
			throw new Error("请求超时，请检查网络后重试");
		throw error;
	} finally {
		clearTimeout(timeout);
		stopWatching();
	}
}

export interface CurrentUserProfile {
	uid: number;
	nickname: string | null;
	avatar: string | null;
}

export async function fetchCurrentUserProfile(): Promise<CurrentUserProfile | null> {
	const profile = await webRequest<{
		uid?: number | null;
		nickname?: string | null;
		avatar?: string | null;
	}>("users/me");
	if (typeof profile?.uid !== "number" || profile.uid <= 0) {
		return null;
	}
	return {
		uid: profile.uid,
		nickname:
			typeof profile.nickname === "string" && profile.nickname.trim()
				? profile.nickname.trim()
				: null,
		avatar:
			typeof profile.avatar === "string" && profile.avatar.trim()
				? profile.avatar.trim()
				: null,
	};
}

export async function fetchCurrentUserUid(): Promise<number | null> {
	const profile = await fetchCurrentUserProfile();
	return profile?.uid ?? null;
}
