export interface WebSession {
	accessToken: string | null;
	uid: number | null;
}

export interface WebAuthProvider {
	readAccessToken(): string | null;
	subscribe?(listener: () => void): () => void;
}

let pending: Promise<WebSession> | undefined;
let sessionVersion = 0;
let observedToken: string | null | undefined;
let provider: WebAuthProvider = {
	readAccessToken: () => window.northwardAuth?.accessToken?.trim() || null,
	subscribe: (listener) => {
		window.addEventListener("northwardAuthChanged", listener);
		return () => window.removeEventListener("northwardAuthChanged", listener);
	},
};

declare global {
	interface Window {
		northwardAuth?: { accessToken?: string | null };
	}
}

export function setWebAuthProvider(next: WebAuthProvider) {
	provider = next;
	observedToken = undefined;
	syncSession();
}

function syncSession() {
	const next = provider.readAccessToken();
	if (next !== observedToken) {
		observedToken = next;
		sessionVersion++;
		pending = undefined;
	}
	return observedToken;
}

export function currentSession() {
	syncSession();
	return sessionVersion;
}

export function requireSession(version: number) {
	syncSession();
	if (version !== sessionVersion) throw new Error("登录状态已变化，请重试");
}

export function watchWebSession(onChange: () => void) {
	const apply = () => {
		const before = sessionVersion;
		syncSession();
		if (sessionVersion !== before) onChange();
	};
	const stop = provider.subscribe?.(apply) || (() => {});
	apply();
	return stop;
}

export function waitForWebSession(timeoutMs = 8000): Promise<WebSession> {
	if (pending) return pending;
	pending = new Promise<WebSession>((resolve, reject) => {
		const current = syncSession();
		if (current) return resolve({ accessToken: current, uid: null });
		let unsubscribe = () => {};
		const timer = window.setTimeout(() => {
			unsubscribe();
			reject(new Error("请在已登录的向北 App 中打开此页面"));
		}, timeoutMs);
		const changed = () => {
			const accessToken = syncSession();
			if (!accessToken) return;
			window.clearTimeout(timer);
			unsubscribe();
			resolve({ accessToken, uid: null });
		};
		unsubscribe = provider.subscribe?.(changed) || (() => {});
		changed();
	});
	return pending.finally(() => {
		pending = undefined;
	});
}
