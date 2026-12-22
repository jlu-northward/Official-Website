import assert from "node:assert/strict";
import { test, after } from "node:test";
import { createServer } from "vite";

const original = globalThis.window;
const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});
after(async () => {
	globalThis.window = original;
	await server.close();
});
const {
	openAppPage,
	supportsAppPage,
	navigate,
	requestHostImageSave,
	requestHostImageDataSave,
	readHostAccessToken,
	subscribeHostAuth,
	isEmbeddedEnvironment,
	supportsHostKeyboardInset,
	readHostKeyboardInset,
	subscribeHostKeyboardInset,
	notifyHostKeyboardInsetAdopted,
} = await server.ssrLoadModule("/src/lib/host-bridge/index.ts");

test("统一导航在内嵌 WebView 中用客户端页面，在官网 Web 中使用网页地址", async () => {
	const calls = [];
	globalThis.window = {
		northwardWebsiteTheme: { isEmbedded: () => true },
		northwardCapabilities: {
			appNavigation: { version: 1, pages: ["userProfile"] },
		},
		flutter_inappwebview: {
			callHandler: async (...args) => {
				calls.push(args);
				return { ok: true };
			},
		},
		location: { assign: () => assert.fail("内嵌端不应打开网页") },
	};
	assert.equal(
		await navigate({
			target: "auto",
			page: "userProfile",
			params: { uid: 42 },
		}),
		true,
	);
	assert.deepEqual(calls, [
		["openAppPage", { version: 1, page: "userProfile", params: { uid: 42 } }],
	]);
	globalThis.window = {
		northwardWebsiteTheme: { isEmbedded: () => false },
		location: { assign: (href) => calls.push([href]) },
	};
	assert.equal(await navigate({ target: "auto", href: "/users/42" }), true);
	assert.deepEqual(calls.at(-1), ["/users/42"]);
});

test("旧客户端存在 Flutter 对象但未声明能力时不调用接口", async () => {
	globalThis.window = {
		flutter_inappwebview: {
			callHandler() {
				assert.fail("不应调用");
			},
		},
	};
	assert.equal(await openAppPage("userProfile", { uid: 42 }), false);
});

test("appNavigation 协议版本不是 1 时不宣告支持也不调用接口", async () => {
	globalThis.window = {
		northwardCapabilities: {
			appNavigation: { pages: ["userProfile"] },
		},
		flutter_inappwebview: {
			callHandler() {
				assert.fail("缺少版本号时不应调用");
			},
		},
	};
	assert.equal(supportsAppPage("userProfile"), false);
	assert.equal(await openAppPage("userProfile", { uid: 42 }), false);

	window.northwardCapabilities.appNavigation = {
		version: 2,
		pages: ["userProfile"],
	};
	assert.equal(supportsAppPage("userProfile"), false);
	assert.equal(await openAppPage("userProfile", { uid: 42 }), false);
});

test("导航超时和非布尔响应返回失败，不阻塞网页", async () => {
	globalThis.window = {
		northwardCapabilities: {
			appNavigation: { version: 1, pages: ["userProfile"] },
		},
		flutter_inappwebview: { callHandler: () => new Promise(() => {}) },
	};
	assert.equal(await openAppPage("userProfile", { uid: 42 }, 10), false);
	window.flutter_inappwebview.callHandler = async () => "true";
	assert.equal(await openAppPage("userProfile", { uid: 42 }), false);
	window.flutter_inappwebview.callHandler = async () => {
		throw Error("missing");
	};
	assert.equal(await openAppPage("userProfile", { uid: 42 }), false);
});

test("登录读取及订阅在适配层处理且可取消", () => {
	globalThis.window = Object.assign(new EventTarget(), {
		northwardAuth: { accessToken: " token " },
	});
	assert.equal(readHostAccessToken(), "token");
	let events = 0;
	const stop = subscribeHostAuth(() => events++);
	window.northwardAuth.accessToken = "next-token";
	window.dispatchEvent(new Event("northwardAuthChanged"));
	stop();
	window.dispatchEvent(new Event("northwardAuthChanged"));
	assert.equal(events, 1);
});

test("保存仅调用声明支持的宿主，并传入受信图片列表", async () => {
	const calls = [];
	globalThis.window = {
		location: {
			href: "https://northward.zone/official/",
			origin: "https://northward.zone",
		},
		northwardCapabilities: {},
		flutter_inappwebview: {
			callHandler: async (...args) => {
				calls.push(args);
				return true;
			},
		},
	};
	assert.equal(await requestHostImageSave(["/community/a.jpg"]), false);
	window.northwardCapabilities.imageSave = true;
	assert.equal(await requestHostImageSave(["https://evil.test/a.jpg"]), false);
	assert.equal(await requestHostImageSave(["/community/a.jpg"]), true);
	assert.deepEqual(calls, [
		["saveWebImage", ["https://northward.zone/community/a.jpg"]],
	]);
	window.flutter_inappwebview.callHandler = () => new Promise(() => {});
	assert.equal(await requestHostImageSave(["/community/a.jpg"], 10), false);
});

test("本地图片 Data URL 保存仅调用声明 imageDataSave 的宿主并校验格式", async () => {
	const calls = [];
	const pngDataUrl = "data:image/png;base64,iVBORw0KGgo=";
	globalThis.window = {
		northwardCapabilities: {},
		flutter_inappwebview: {
			callHandler: async (...args) => {
				calls.push(args);
				return true;
			},
		},
	};
	assert.equal(await requestHostImageDataSave(pngDataUrl), false);
	window.northwardCapabilities.imageDataSave = true;
	assert.equal(
		await requestHostImageDataSave("data:text/html;base64,PGI+eDwvYj4="),
		false,
	);
	assert.equal(
		await requestHostImageDataSave("https://northward.zone/a.png"),
		false,
	);
	assert.equal(await requestHostImageDataSave(pngDataUrl), true);
	assert.deepEqual(calls, [["saveWebImageData", pngDataUrl]]);
	window.flutter_inappwebview.callHandler = () => new Promise(() => {});
	assert.equal(await requestHostImageDataSave(pngDataUrl, 10), false);
});

test("缺少主题脚本时仍能通过宿主注入对象识别 App 内嵌环境", () => {
	globalThis.window = {
		northwardCapabilities: { imageDataSave: true },
	};
	assert.equal(isEmbeddedEnvironment(), true);

	globalThis.window = {
		northwardTheme: { mode: "dark" },
	};
	assert.equal(isEmbeddedEnvironment(), true);

	globalThis.window = {
		northwardWebsiteTheme: { isEmbedded: () => false },
	};
	assert.equal(isEmbeddedEnvironment(), false);
});

test("keyboardInset 能力探测、握手接管与宿主键盘高度订阅可正常触发与退订", () => {
	const handlerCalls = [];
	globalThis.window = Object.assign(new EventTarget(), {
		northwardCapabilities: { keyboardInset: true },
		northwardKeyboardInset: 312,
		flutter_inappwebview: {
			callHandler: (name, ...args) => {
				handlerCalls.push([name, ...args]);
				return Promise.resolve(true);
			},
		},
	});
	assert.equal(supportsHostKeyboardInset(), true);
	assert.equal(readHostKeyboardInset(), 312);

	notifyHostKeyboardInsetAdopted(true);
	notifyHostKeyboardInsetAdopted(false);
	assert.deepEqual(handlerCalls, [
		["adoptHostKeyboardInset", true],
		["adoptHostKeyboardInset", false],
	]);

	const received = [];
	const stop = subscribeHostKeyboardInset((px) => received.push(px));
	window.dispatchEvent(
		new CustomEvent("northwardKeyboardInset", { detail: { inset: 280 } }),
	);
	window.dispatchEvent(
		new CustomEvent("northwardKeyboardInset", { detail: { inset: 0 } }),
	);
	stop();
	window.dispatchEvent(
		new CustomEvent("northwardKeyboardInset", { detail: { inset: 300 } }),
	);
	assert.deepEqual(received, [280, 0]);
});
