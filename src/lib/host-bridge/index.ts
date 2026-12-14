/** 宿主协议入口：业务组件不直接接触 Flutter 通道或注入字段。 */
type Capability = "userProfile" | "squareSections" | "imageSave";
type WebsiteThemePreference = "light" | "dark" | "system";

declare global {
	interface Window {
		flutter_inappwebview?: {
			callHandler(name: string, ...args: unknown[]): Promise<unknown>;
		};
		northwardCapabilities?: Partial<Record<Capability, boolean>>;
		northwardAuth?: { accessToken?: string | null };
		northwardTheme?: { readonly mode: "light" | "dark" };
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

export async function requestHostNavigation(
	capability: "userProfile" | "squareSections",
	value: number | string,
	timeoutMs = 3000,
): Promise<boolean> {
	if (!supportsHostCapability(capability)) return false;
	if (
		capability === "userProfile" &&
		(typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0)
	)
		return false;
	if (
		capability === "squareSections" &&
		(typeof value !== "string" ||
			!["square", "tools", "rating", "clubs", "official", "tutoring"].includes(
				value,
			))
	)
		return false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return (
			(await Promise.race([
				window.flutter_inappwebview!.callHandler(
					capability === "userProfile"
						? "openUserProfile"
						: "openSquareSection",
					value,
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

export function readHostAccessToken(): string | null {
	return typeof window === "undefined"
		? null
		: window.northwardAuth?.accessToken?.trim() || null;
}

export function subscribeHostAuth(listener: () => void): () => void {
	window.addEventListener("northwardAuthChanged", listener);
	return () => window.removeEventListener("northwardAuthChanged", listener);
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
	return window.northwardWebsiteTheme?.isEmbedded() ?? false;
}

export function setThemePreference(value: WebsiteThemePreference): void {
	window.northwardWebsiteTheme?.setPreference(value);
}

export function subscribeThemeChanges(listener: () => void): () => void {
	window.addEventListener("websiteThemeChanged", listener);
	return () => window.removeEventListener("websiteThemeChanged", listener);
}
