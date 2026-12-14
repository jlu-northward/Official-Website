declare global {
	interface Window {
		northwardCapabilities?: { squareSections?: boolean; userProfile?: boolean };
	}
}

/** 仅声明支持的客户端调用切换接口；老客户端立即使用网页导航。 */
export async function openSquareSection(section: string, href: string) {
	const bridge = window.flutter_inappwebview;
	if (window.northwardCapabilities?.squareSections && bridge) {
		try {
			if ((await bridge.callHandler("openSquareSection", section)) === true)
				return;
		} catch {
			// 支持接口但执行失败时仍允许打开网页。
		}
	}
	window.location.assign(href);
}
