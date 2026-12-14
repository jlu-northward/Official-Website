import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
	esbuild: { jsx: "automatic" },
});
const originalWindow = globalThis.window;
after(async () => {
	globalThis.window = originalWindow;
	await server.close();
});
const {
	default: UserProfileLink,
	canOpenUserProfile,
	openUserProfile,
} = await server.ssrLoadModule("/src/features/user-profile.tsx");

test("浏览器及旧客户端不调用未知接口，头像没有可点击语义", async () => {
	for (const window of [
		undefined,
		{},
		{
			flutter_inappwebview: {
				callHandler: () => assert.fail("不应调用旧客户端接口"),
			},
		},
	]) {
		globalThis.window = window;
		assert.equal(canOpenUserProfile(1001), false);
		assert.equal(await openUserProfile(1001), false);
		const html = renderToStaticMarkup(
			createElement(UserProfileLink, { uid: 1001, name: "同学" }, "头像"),
		);
		assert.equal(html, "<span>头像</span>");
	}
});

test("新版客户端仅接受有效 UID，透传目标并处理客户端拒绝", async () => {
	const calls = [];
	globalThis.window = {
		northwardCapabilities: {
			appNavigation: { version: 1, pages: ["userProfile"] },
		},
		flutter_inappwebview: {
			callHandler: async (...args) => {
				calls.push(args);
				return { ok: calls.length === 1 };
			},
		},
	};
	for (const uid of [null, undefined, 0, -1, 1.5, "1001", NaN]) {
		assert.equal(canOpenUserProfile(uid), false);
		assert.equal(await openUserProfile(uid), false);
	}
	assert.equal(await openUserProfile(1001), true);
	assert.equal(await openUserProfile(1002), false);
	assert.deepEqual(calls, [
		["openAppPage", { version: 1, page: "userProfile", params: { uid: 1001 } }],
		["openAppPage", { version: 1, page: "userProfile", params: { uid: 1002 } }],
	]);
});
