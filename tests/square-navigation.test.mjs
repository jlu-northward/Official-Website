import assert from "node:assert/strict";
import { test, after } from "node:test";
import { createServer } from "vite";
const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});
after(() => server.close());
const { openSquareSection } = await server.ssrLoadModule(
	"/src/features/square/navigation.ts",
);

for (const [name, supported, handler, expected, expectedCalls] of [
	["新客户端切换 tab", true, async () => true, [], 1],
	[
		"老客户端直接回退且不调用未知接口",
		false,
		() => new Promise(() => {}),
		[],
		0,
	],
	["接口拒绝时静默", true, async () => false, [], 1],
	[
		"接口异常时静默",
		true,
		async () => {
			throw Error("failed");
		},
		[],
		1,
	],
]) {
	test(name, async () => {
		const original = globalThis.window;
		const destinations = [];
		let calls = 0;
		globalThis.window = {
			northwardTheme: { mode: "light" },
			northwardWebsiteTheme: { isEmbedded: () => true },
			northwardCapabilities: supported
				? { appNavigation: { version: 1, pages: ["squareSection"] } }
				: undefined,
			flutter_inappwebview: {
				callHandler: (...args) => {
					calls++;
					return Promise.resolve(handler(...args)).then((ok) => ({ ok }));
				},
			},
			location: { assign: (href) => destinations.push(href) },
		};
		try {
			await openSquareSection("rating", "/rating/");
			assert.deepEqual(destinations, expected);
			assert.equal(calls, expectedCalls);
		} finally {
			globalThis.window = original;
		}
	});
}

test("工具箱入口使用官网协议中的 tools 分区名", async () => {
	const original = globalThis.window;
	const calls = [];
	globalThis.window = {
		northwardTheme: { mode: "light" },
		northwardWebsiteTheme: { isEmbedded: () => true },
		northwardCapabilities: {
			appNavigation: { version: 1, pages: ["squareSection"] },
		},
		flutter_inappwebview: {
			callHandler: async (...args) => {
				calls.push(args);
				return { ok: true };
			},
		},
		location: { assign() { assert.fail("内嵌端不应跳网页"); } },
	};
	try {
		await openSquareSection("tools", "/tools/");
		assert.deepEqual(calls, [
			[
				"openAppPage",
				{ version: 1, page: "squareSection", params: { section: "tools" } },
			],
		]);
	} finally {
		globalThis.window = original;
	}
});
