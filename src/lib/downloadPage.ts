import { isEmbeddedEnvironment } from "./host-bridge";

/** 是否处于微信内置浏览器。 */
export function isWeChatUserAgent(userAgent: string): boolean {
	return /MicroMessenger/i.test(userAgent);
}

/** 向北 App 内嵌 WebView 或微信内置浏览器中禁止自动跳转商店/下载流。 */
export function shouldSkipAutoRedirect(
	userAgent: string,
	embedded = isEmbeddedEnvironment(),
): boolean {
	return embedded || isWeChatUserAgent(userAgent);
}

/** 订阅宿主内嵌态就绪事件，避免极端情况下注入晚于脚本启动而漏判。 */
export function subscribeEmbeddedChange(onEmbedded: () => void): () => void {
	if (typeof window === "undefined") return () => {};
	const check = () => {
		if (isEmbeddedEnvironment()) onEmbedded();
	};
	window.addEventListener("websiteThemeChanged", check);
	window.addEventListener("northwardThemeChanged", check);
	window.addEventListener("flutterInAppWebViewPlatformReady", check);
	return () => {
		window.removeEventListener("websiteThemeChanged", check);
		window.removeEventListener("northwardThemeChanged", check);
		window.removeEventListener("flutterInAppWebViewPlatformReady", check);
	};
}

/** 复制链接到剪贴板，兼容 WebView 中 Clipboard API 受限的场景。 */
export async function copyDownloadLink(text: string): Promise<boolean> {
	if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			// 回退到 execCommand 兜底
		}
	}
	if (typeof document === "undefined" || !document.body) return false;
	const textarea = document.createElement("textarea");
	textarea.value = text;
	textarea.setAttribute("readonly", "");
	textarea.style.position = "fixed";
	textarea.style.opacity = "0";
	textarea.style.pointerEvents = "none";
	document.body.appendChild(textarea);
	textarea.focus();
	textarea.select();
	try {
		return document.execCommand("copy");
	} catch {
		return false;
	} finally {
		textarea.remove();
	}
}
