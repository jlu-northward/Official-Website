import type { Envelope, Params } from "./types";

declare global {
	interface Window {
		northwardAuth?: { accessToken: string | null };
	}
}

const apiBase = (
	import.meta.env.PUBLIC_API_BASE_URL || "https://api.northward.zone/api"
).replace(/\/$/, "");
let accessToken: string | null = null;
let sessionVersion = 0;
const activeRequests = new Set<AbortController>();
type Preview = (action: string, args: Params) => Promise<unknown>;
let preview: Preview | undefined;
let previewReady: Promise<void> | undefined;

export class LoginRequired extends Error {}

export function setAccessToken(value: string | null) {
	if (value === accessToken) return;
	accessToken = value;
	sessionVersion++;
	for (const controller of activeRequests) controller.abort();
	activeRequests.clear();
}

// 与广场使用同一契约：先监听事件，再读取已注入的值。不保存到 URL 或浏览器存储。
export function watchAuth(onChange: () => void) {
	const apply = () => {
		const token = window.northwardAuth?.accessToken || null;
		if (token !== accessToken) {
			setAccessToken(token);
			onChange();
		}
	};
	window.addEventListener("northwardAuthChanged", apply);
	apply();
	return () => window.removeEventListener("northwardAuthChanged", apply);
}

export function isPreview() {
	return (
		import.meta.env.DEV &&
		new URLSearchParams(location.search).get("preview") === "1"
	);
}

export async function connect(): Promise<{ uid: number | null }> {
	if (isPreview()) {
		previewReady ??= import("./preview").then((module) => {
			preview = module.createPreviewTransport();
		});
		await previewReady;
		return preview!("session", {}) as Promise<{ uid: number }>;
	}
	if (!accessToken) throw new LoginRequired("登录后查看校园评分");
	return request<{ uid: number }>("users/me");
}

export async function login(target: string, password: string) {
	const auth = await request<{ accessToken: string }>(
		"auth/login",
		{
			type: target.includes("@") ? "email" : "phone",
			target: target.trim(),
			password,
		},
		"POST",
		false,
	);
	setAccessToken(auth.accessToken);
}

export function logout() {
	setAccessToken(null);
}
export function currentSession() {
	return sessionVersion;
}
export function requireSession(version: number) {
	if (version !== sessionVersion) throw new Error("登录状态已变化，请重试");
}

export async function request<T>(
	path: string,
	params: Params = {},
	method = "GET",
	authenticated = true,
): Promise<T> {
	if (preview) {
		const response = (await preview("request", {
			path: `api/${path}`,
			params,
			method,
		})) as Envelope<T>;
		if (!response.success) throw new Error(response.message || "操作失败");
		return response.data;
	}
	if (authenticated && !accessToken) throw new LoginRequired("请先登录");
	const version = sessionVersion;
	const controller = new AbortController();
	activeRequests.add(controller);
	const timeout = setTimeout(() => controller.abort(), 45000);
	try {
		const url = new URL(`${apiBase}/${path}`);
		const headers: Record<string, string> = {};
		if (authenticated) headers.Authorization = `Bearer ${accessToken}`;
		if (method === "GET") {
			for (const [key, value] of Object.entries(params))
				if (value != null) url.searchParams.set(key, String(value));
		} else headers["Content-Type"] = "application/json";
		const response = await fetch(url, {
			method,
			headers,
			credentials: "omit",
			cache: "no-store",
			signal: controller.signal,
			...(method === "GET" ? {} : { body: JSON.stringify(params) }),
		});
		requireSession(version);
		if (authenticated && response.status === 401) {
			setAccessToken(null);
			window.dispatchEvent(new Event("rating-auth-required"));
			throw new LoginRequired("登录已过期，请重新登录或重新加载页面");
		}
		const body = (await response.json()) as Envelope<T>;
		requireSession(version);
		if (!response.ok || body.success !== true)
			throw new Error(body.message || `请求失败（${response.status}）`);
		return body.data;
	} catch (error) {
		if (error instanceof LoginRequired) throw error;
		if (controller.signal.aborted)
			throw new Error(
				version !== sessionVersion
					? "登录状态已变化，请重试"
					: "请求超时，请检查结果后重试",
			);
		throw error;
	} finally {
		clearTimeout(timeout);
		activeRequests.delete(controller);
	}
}
