import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

const server = await createServer({
	configFile: false,
	cacheDir: "node_modules/.vite-edge-swipe-tests",
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});
after(() => server.close());

const { shouldTriggerEdgeSwipeBack } = await server.ssrLoadModule(
	"/src/features/EdgeSwipeBack.tsx",
);

test("边缘右滑返回按拖动距离或快速轻扫触发，误触短滑不触发", () => {
	assert.equal(shouldTriggerEdgeSwipeBack(56, 400), true);
	assert.equal(shouldTriggerEdgeSwipeBack(80, 600), true);
	assert.equal(shouldTriggerEdgeSwipeBack(32, 80), true);
	assert.equal(shouldTriggerEdgeSwipeBack(20, 40), false);
	assert.equal(shouldTriggerEdgeSwipeBack(40, 300), false);
	assert.equal(shouldTriggerEdgeSwipeBack(0, 10), false);
});
