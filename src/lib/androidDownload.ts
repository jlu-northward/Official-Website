import type { AndroidStore } from "../config/types";

export type AndroidChannel = "release" | "test";

/** 按配置顺序匹配已上架的商店；没有可靠设备信息时保留 APK 下载。 */
export function resolveAndroidDownload(
	userAgent: string,
	stores: readonly AndroidStore[],
	deviceModel = "",
) {
	const isWeChat = /MicroMessenger/i.test(userAgent);
	const device = `${userAgent} ${deviceModel}`;
	const store = /Android/i.test(userAgent)
		? stores.find((candidate) =>
				candidate.userAgentPatterns.some((pattern) => pattern.test(device)),
			)
		: undefined;

	return { store, isWeChat };
}

/** 从 URL query 解析下载通道；支持 ?channel=test / ?channel=beta / ?beta=1。 */
export function parseAndroidChannel(search: string): AndroidChannel {
	const params = new URLSearchParams(search);
	const channel = params.get("channel")?.trim().toLowerCase();
	if (channel === "test" || channel === "beta") return "test";
	const beta = params.get("beta")?.trim().toLowerCase();
	if (beta === "1" || beta === "true") return "test";
	return "release";
}

/** 根据所选通道生成规范化的下载页地址，便于“在浏览器打开”和复制分享保持所选版本。 */
export function buildAndroidDownloadUrl(
	currentHref: string,
	channel: AndroidChannel,
): string {
	const url = new URL(currentHref, "https://northward.zone");
	url.searchParams.delete("beta");
	if (channel === "test") {
		url.searchParams.set("channel", "test");
	} else {
		url.searchParams.delete("channel");
	}
	return url.toString();
}

export interface ResolveAndroidTargetOptions {
	channel: AndroidChannel;
	userAgent: string;
	stores: readonly AndroidStore[];
	deviceModel?: string;
	releaseApkUrl: string;
	testApkUrl: string;
}

/** 结合下载通道与设备 UA 解析最终跳转目标；测试版始终直连测试 APK，不进正式商店。 */
export function resolveAndroidTarget({
	channel,
	userAgent,
	stores,
	deviceModel = "",
	releaseApkUrl,
	testApkUrl,
}: ResolveAndroidTargetOptions) {
	const { store, isWeChat } = resolveAndroidDownload(
		userAgent,
		stores,
		deviceModel,
	);
	if (channel === "test") {
		return {
			channel,
			store: undefined,
			targetUrl: testApkUrl,
			isWeChat,
		};
	}
	return {
		channel,
		store,
		targetUrl: store?.url ?? releaseApkUrl,
		isWeChat,
	};
}
