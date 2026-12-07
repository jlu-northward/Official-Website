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
	providedToken?: string,
): Promise<T> {
	const session = await waitForWebSession();
	const version = currentSession();
	const controller = new AbortController();
	const stopWatching = watchWebSession(() => {
		if (currentSession() !== version) controller.abort();
	});
	try {
		const url = new URL(
			`${backendBase}/api/${path.replace(/^\/?api\//, "")}`,
			window.location.origin,
		);
		const headers: Record<string, string> = { Accept: "application/json" };
		const token = providedToken || session.accessToken;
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
		const body = (await response.json()) as ApiEnvelope<T>;
		requireSession(version);
		if (!response.ok || body.success !== true)
			throw new Error(body.message || `请求失败（${response.status}）`);
		return body.data;
	} catch (error) {
		if (controller.signal.aborted && currentSession() !== version)
			throw new Error("登录状态已变化，请重试");
		throw error;
	} finally {
		stopWatching();
	}
}
