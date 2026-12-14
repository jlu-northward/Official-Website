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
		["/rating/"],
		0,
	],
	["接口拒绝时回退网页", true, async () => false, ["/rating/"], 1],
	[
		"接口异常时回退网页",
		true,
		async () => {
			throw Error("failed");
		},
		["/rating/"],
		1,
	],
]) {
	test(name, async () => {
		const original = globalThis.window;
		const destinations = [];
		let calls = 0;
		globalThis.window = {
			northwardCapabilities: supported ? { squareSections: true } : undefined,
			flutter_inappwebview: {
				callHandler: (...args) => {
					calls++;
					return handler(...args);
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
