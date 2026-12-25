import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

const originalWindow = globalThis.window;
const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});
after(async () => {
	globalThis.window = originalWindow;
	await server.close();
});

const { appInfo } = await server.ssrLoadModule("/src/config/appInfo.ts");
const { androidStores } = await server.ssrLoadModule(
	"/src/config/androidStores.ts",
);
const { buildAndroidDownloadUrl, parseAndroidChannel, resolveAndroidTarget } =
	await server.ssrLoadModule("/src/lib/androidDownload.ts");
const { shouldSkipAutoRedirect } = await server.ssrLoadModule(
	"/src/lib/downloadPage.ts",
);

test("parseAndroidChannel 默认正式版，支持 channel=test/beta 与 beta=1/true", () => {
	assert.equal(parseAndroidChannel(""), "release");
	assert.equal(parseAndroidChannel("?channel=release"), "release");
	assert.equal(parseAndroidChannel("?channel=unknown"), "release");
	assert.equal(parseAndroidChannel("?channel=test"), "test");
	assert.equal(parseAndroidChannel("?channel=BETA"), "test");
	assert.equal(parseAndroidChannel("?beta=1"), "test");
	assert.equal(parseAndroidChannel("?beta=true"), "test");
});

test("buildAndroidDownloadUrl 在正式版与测试版之间规范化 URL 且保留其他参数", () => {
	assert.equal(
		buildAndroidDownloadUrl(
			"https://northward.zone/download-android/?from=app",
			"test",
		),
		"https://northward.zone/download-android/?from=app&channel=test",
	);
	assert.equal(
		buildAndroidDownloadUrl(
			"https://northward.zone/download-android/?beta=1&from=app",
			"test",
		),
		"https://northward.zone/download-android/?from=app&channel=test",
	);
	assert.equal(
		buildAndroidDownloadUrl(
			"https://northward.zone/download-android/?channel=test&beta=1&from=app",
			"release",
		),
		"https://northward.zone/download-android/?from=app",
	);
});

test("resolveAndroidTarget 正式版优先匹配厂商商店，测试版始终直连测试 APK", () => {
	const oppoUa =
		"Mozilla/5.0 (Linux; Android 14; OPPO Find X7) AppleWebKit/537.36";
	const vivoUa =
		"Mozilla/5.0 (Linux; Android 14; V2324A) AppleWebKit/537.36 Chrome/120.0";
	const pixelUa =
		"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0";

	const oppoRelease = resolveAndroidTarget({
		channel: "release",
		userAgent: oppoUa,
		stores: androidStores,
		releaseApkUrl: appInfo.storeLinks.google,
		testApkUrl: appInfo.storeLinks.googleTest,
	});
	assert.equal(oppoRelease.store?.id, "oppo");
	assert.equal(
		oppoRelease.targetUrl,
		"oppomarket://details?packagename=zone.northward.app",
	);

	const vivoRelease = resolveAndroidTarget({
		channel: "release",
		userAgent: vivoUa,
		stores: androidStores,
		releaseApkUrl: appInfo.storeLinks.google,
		testApkUrl: appInfo.storeLinks.googleTest,
	});
	assert.equal(vivoRelease.store?.id, "vivo");

	const pixelRelease = resolveAndroidTarget({
		channel: "release",
		userAgent: pixelUa,
		stores: androidStores,
		releaseApkUrl: appInfo.storeLinks.google,
		testApkUrl: appInfo.storeLinks.googleTest,
	});
	assert.equal(pixelRelease.store, undefined);
	assert.equal(
		pixelRelease.targetUrl,
		"https://northward.nohup.life/northward-release.apk",
	);

	// 即使在 OPPO/vivo 手机上，选择测试版也绝不跳正式商店
	for (const ua of [oppoUa, vivoUa, pixelUa]) {
		const testResult = resolveAndroidTarget({
			channel: "test",
			userAgent: ua,
			stores: androidStores,
			releaseApkUrl: appInfo.storeLinks.google,
			testApkUrl: appInfo.storeLinks.googleTest,
		});
		assert.equal(testResult.store, undefined);
		assert.equal(
			testResult.targetUrl,
			"https://northward.nohup.life/northward-test.apk",
		);
	}
});

test("shouldSkipAutoRedirect 仅在向北 App 内嵌或微信内跳过自动跳转，不影响正常浏览器", () => {
	const safariUa =
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
	const chromeAndroidUa =
		"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36";
	const wechatUa = `${chromeAndroidUa} MicroMessenger/8.0.48`;

	globalThis.window = {};
	assert.equal(shouldSkipAutoRedirect(safariUa), false);
	assert.equal(shouldSkipAutoRedirect(chromeAndroidUa), false);
	assert.equal(shouldSkipAutoRedirect(wechatUa), true);

	globalThis.window = {
		northwardWebsiteTheme: { isEmbedded: () => true },
	};
	assert.equal(shouldSkipAutoRedirect(safariUa), true);
	assert.equal(shouldSkipAutoRedirect(chromeAndroidUa), true);
});
