/** 宿主协议入口：业务组件不直接接触 Flutter 通道或注入字段。 */
type Capability = "imageSave" | "imageDataSave" | "keyboardInset";
export type AppPage =
	| "userProfile"
	| "postDetail"
	| "home"
	| "schedule"
	| "messages"
	| "profile"
	| "squareSection"
	| "settings"
	| "about"
	| "search"
	| "newPost"
	| "chat";
export type NavigationTarget = "app" | "web" | "auto";
export type NavigationRequest = {
	target: NavigationTarget;
	href?: string;
	page?: AppPage;
	params?: Record<string, unknown>;
};
type WebsiteThemePreference = "light" | "dark" | "system";

declare global {
	interface Window {
		flutter_inappwebview?: {
			callHandler(name: string, ...args: unknown[]): Promise<unknown>;
		};
		northwardCapabilities?: Partial<Record<Capability, boolean>> & {
			appNavigation?: { version?: number; pages?: string[] };
		};
		northwardAuth?: { accessToken?: string | null };
		northwardTheme?: { readonly mode: "light" | "dark" };
		northwardKeyboardInset?: number;
		northwardWebsiteTheme?: {
			getPreference(): WebsiteThemePreference;
			isEmbedded(): boolean;
			setPreference(value: WebsiteThemePreference): void;
		};
	}
}

export function supportsHostCapability(capability: Capability): boolean {
	return (
		typeof window !== "undefined" &&
		window.northwardCapabilities?.[capability] === true &&
		typeof window.flutter_inappwebview?.callHandler === "function"
	);
}

/** 宿主是否接管了键盘高度通告（WebView 尺寸固定，避免键盘动画期间逐帧重排与 Surface 重分配）。 */
export function supportsHostKeyboardInset(): boolean {
	return (
		typeof window !== "undefined" &&
		window.northwardCapabilities?.keyboardInset === true
	);
}

export function readHostKeyboardInset(): number {
	if (typeof window === "undefined") return 0;
	const value = window.northwardKeyboardInset;
	return typeof value === "number" && Number.isFinite(value) && value > 0
		? value
		: 0;
}

export function subscribeHostKeyboardInset(
	listener: (insetPx: number) => void,
): () => void {
	if (typeof window === "undefined") return () => {};
	const onChange = (event: Event) => {
		const detail = (event as CustomEvent<{ inset?: unknown }>).detail;
		const raw =
			typeof detail?.inset === "number"
				? detail.inset
				: readHostKeyboardInset();
		listener(Number.isFinite(raw) && raw > 0 ? raw : 0);
	};
	window.addEventListener("northwardKeyboardInset", onChange);
	return () => window.removeEventListener("northwardKeyboardInset", onChange);
}

/** 显式向宿主握手确认网页已接管 keyboardInset 避让，防止新 App 加载旧版/缓存网页时误关 resizeToAvoidBottomInset 导致输入框被键盘遮挡。 */
export function notifyHostKeyboardInsetAdopted(adopted: boolean): void {
	if (!supportsHostKeyboardInset()) return;
	const callHandler = window.flutter_inappwebview?.callHandler;
	if (typeof callHandler !== "function") return;
	try {
		void Promise.resolve(callHandler("adoptHostKeyboardInset", adopted)).catch(
			() => {},
		);
	} catch {
		// 旧宿主未注册握手处理器时静默忽略
	}
}

export function supportsAppPage(page: AppPage): boolean {
	const nav =
		typeof window === "undefined"
			? undefined
			: window.northwardCapabilities?.appNavigation;
	return (
		nav?.version === 1 &&
		nav.pages?.includes(page) === true &&
		typeof window.flutter_inappwebview?.callHandler === "function"
	);
}

export async function openAppPage(
	page: AppPage,
	params: Record<string, unknown> = {},
	timeoutMs = 3000,
): Promise<boolean> {
	if (!supportsAppPage(page)) return false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const result = await Promise.race([
			window.flutter_inappwebview!.callHandler("openAppPage", {
				version: 1,
				page,
				params,
			}),
			new Promise<unknown>((resolve) => {
				timer = setTimeout(() => resolve(null), timeoutMs);
			}),
		]);
		return (
			typeof result === "object" &&
			result !== null &&
			(result as { ok?: unknown }).ok === true
		);
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

function pageFromHref(href: string): {
	page: AppPage;
	params: Record<string, unknown>;
} | null {
	const value = href.trim();
	const post = /^p([1-9]\d*)$/.exec(value);
	if (post) return { page: "postDetail", params: { postId: Number(post[1]) } };
	const user = /^u([1-9]\d*)$/.exec(value);
	if (user) return { page: "userProfile", params: { uid: Number(user[1]) } };
	try {
		const url = new URL(value, "https://northward.zone/");
		const isApp = url.protocol === "northward:" && url.hostname === "app";
		const isWebsite =
			(url.protocol === "https:" || url.protocol === "http:") &&
			url.hostname === "northward.zone";
		if ((isApp || isWebsite) && url.pathname === "/") {
			const postId = Number(url.searchParams.get("postId"));
			if (Number.isSafeInteger(postId) && postId > 0)
				return { page: "postDetail", params: { postId } };
			const uid = Number(url.searchParams.get("uid"));
			if (Number.isSafeInteger(uid) && uid > 0)
				return { page: "userProfile", params: { uid } };
		}
		if (isApp && url.pathname === "/home") {
			const tab = url.searchParams.get("tab") ?? "home";
			const section = url.searchParams.get("section");
			if (
				tab === "square" &&
				section &&
				["square", "rating", "clubs"].includes(section)
			)
				return { page: "squareSection", params: { section } };
			if (
				["home", "square", "schedule", "messages", "profile"].includes(tab) &&
				!section
			)
				return { page: "home", params: { tab } };
		}
	} catch {
		return null;
	}
	return null;
}

/** 统一导航入口。调用方必须明确指定 target，page 优先于 href。 */
export async function navigate(request: NavigationRequest): Promise<boolean> {
	if (!request || !["app", "web", "auto"].includes(request.target))
		return false;
	const embedded = isEmbeddedEnvironment();
	const target =
		request.target === "auto" ? (embedded ? "app" : "web") : request.target;
	const resolved = request.page
		? { page: request.page, params: request.params ?? {} }
		: request.href
			? pageFromHref(request.href)
			: null;
	if (target === "app") {
		if (!resolved) return false;
		return openAppPage(resolved.page, resolved.params);
	}
	if (!request.href || typeof window === "undefined") return false;
	window.location.assign(request.href);
	return true;
}

/** 将受信图片 URL 交给宿主保存到相册；权限、进度和结果由宿主展示。 */
export async function requestHostImageSave(
	urls: string[],
	timeoutMs = 600000,
): Promise<boolean> {
	if (!supportsHostCapability("imageSave")) return false;
	let parsed: URL[];
	try {
		parsed = urls.map((url) => new URL(url, window.location.href));
	} catch {
		return false;
	}
	if (
		!parsed.length ||
		parsed.length > 20 ||
		parsed.some(
			(url) =>
				url.username ||
				url.password ||
				url.hash ||
				(url.origin !== window.location.origin &&
					(url.protocol !== "https:" ||
						url.port ||
						!/^cdn(?:-dev|-beijing-0)?\.northward\.zone$/i.test(url.hostname))),
		)
	)
		return false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return (
			(await Promise.race([
				window.flutter_inappwebview!.callHandler(
					"saveWebImage",
					parsed.map((url) => url.href),
				),
				new Promise<boolean>((resolve) => {
					timer = setTimeout(() => resolve(false), timeoutMs);
				}),
			])) === true
		);
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

/** 将网页本地生成的图片 Data URL（如成绩单 PNG）交给宿主保存到相册。 */
export async function requestHostImageDataSave(
	dataUrl: string,
	timeoutMs = 600000,
): Promise<boolean> {
	if (!supportsHostCapability("imageDataSave")) return false;
	if (
		!dataUrl ||
		dataUrl.length > 42_000_000 ||
		!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(dataUrl)
	)
		return false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return (
			(await Promise.race([
				window.flutter_inappwebview!.callHandler("saveWebImageData", dataUrl),
				new Promise<boolean>((resolve) => {
					timer = setTimeout(() => resolve(false), timeoutMs);
				}),
			])) === true
		);
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

export function readHostAccessToken(): string | null {
	return typeof window === "undefined"
		? null
		: window.northwardAuth?.accessToken?.trim() || null;
}

export function subscribeHostAuth(listener: () => void): () => void {
	let previousToken = readHostAccessToken();
	const onAuthChanged = () => {
		const nextToken = readHostAccessToken();
		if (nextToken === previousToken) return;
		previousToken = nextToken;
		listener();
	};
	window.addEventListener("northwardAuthChanged", onAuthChanged);
	return () =>
		window.removeEventListener("northwardAuthChanged", onAuthChanged);
}

export function subscribeHostReady(listener: () => void): () => void {
	window.addEventListener("flutterInAppWebViewPlatformReady", listener);
	return () =>
		window.removeEventListener("flutterInAppWebViewPlatformReady", listener);
}

export function getThemePreference(): WebsiteThemePreference {
	return window.northwardWebsiteTheme?.getPreference() ?? "system";
}

export function isEmbeddedEnvironment(): boolean {
	if (typeof window === "undefined") return false;
	if (window.northwardWebsiteTheme?.isEmbedded()) return true;
	const mode = window.northwardTheme?.mode;
	return Boolean(
		mode === "light" ||
		mode === "dark" ||
		window.northwardCapabilities ||
		window.flutter_inappwebview ||
		(typeof document !== "undefined" &&
			document.documentElement.hasAttribute("data-embedded")),
	);
}

export function setThemePreference(value: WebsiteThemePreference): void {
	window.northwardWebsiteTheme?.setPreference(value);
}

export function subscribeThemeChanges(listener: () => void): () => void {
	window.addEventListener("websiteThemeChanged", listener);
	return () => window.removeEventListener("websiteThemeChanged", listener);
}
