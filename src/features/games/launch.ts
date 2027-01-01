const targets: Record<string, string> = {
	hockey: "https://games.northward.zone/hockey/",
	"perfect-match": "https://games.northward.zone/perfect-match/",
};

type AppAuth = { accessToken?: string | null };
declare global {
	interface Window {
		northwardAuth?: AppAuth;
	}
}

function readAuth(): Promise<AppAuth> {
	if (window.northwardAuth) return Promise.resolve(window.northwardAuth);
	// 原生在文档启动时注入主题标记；普通浏览器没有 App 登录态，直接走游客。
	if (
		!("northwardTheme" in window) &&
		!("flutter_inappwebview" in window) &&
		!("northwardCapabilities" in window)
	) {
		return Promise.resolve({});
	}
	return new Promise((resolve, reject) => {
		// 包含原生请求、刷新凭据及重试的时间；超时不能静默改成游客记分。
		const timer = window.setTimeout(() => {
			window.removeEventListener("northwardAuthChanged", changed);
			reject(new Error("登录信息加载超时，请重试"));
		}, 45000);
		function finish(auth: AppAuth) {
			clearTimeout(timer);
			window.removeEventListener("northwardAuthChanged", changed);
			resolve(auth);
		}
		function changed(event: Event) {
			finish((event as CustomEvent<AppAuth>).detail ?? {});
		}
		window.addEventListener("northwardAuthChanged", changed);
	});
}

function updateSession(endpoint: URL, accessToken?: string | null) {
	return fetch(endpoint, {
		method: accessToken ? "POST" : "DELETE",
		credentials: "include",
		cache: "no-store",
		redirect: "error",
		referrerPolicy: "no-referrer",
		signal: AbortSignal.timeout(10000),
		headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
	});
}

export async function launchGame() {
	const params = new URLSearchParams(location.search);
	const game = params.get("game") ?? "";
	if (
		window.top !== window ||
		location.origin !== "https://northward.zone" ||
		!Object.hasOwn(targets, game)
	) {
		throw new Error("无效游戏入口");
	}
	const target = new URL(targets[game]);
	const endpoint = new URL("northward/session", target);
	const { accessToken } = await readAuth();
	const response = await updateSession(endpoint, accessToken);
	if (response.status === 401)
		throw new Error("登录已过期，请回到向北恢复登录后再进入游戏");
	if (!response.ok) throw new Error("账号交接暂不可用，请重试");
	const body = await response.json();
	if (window.northwardAuth?.accessToken !== accessToken) {
		if (accessToken) await updateSession(endpoint);
		throw new Error("账号已变化，请重新进入游戏");
	}
	if (
		accessToken
			? !body.user || !/^[a-f0-9]{16}$/.test(body.tag)
			: body.user !== null
	) {
		throw new Error("无法确认游戏身份");
	}
	// 仅转交玩法参数，不接受外部回调地址、服务器地址或任意查询串。
	for (const key of ["room", "match", "r"]) {
		const value = params.get(key);
		if (value && /^[\w-]{1,128}$/.test(value))
			target.searchParams.set(key, value);
	}
	target.hash = `nw=${accessToken ? body.tag : "guest"}`;
	location.replace(target.href);
}
