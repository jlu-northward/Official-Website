import assert from "node:assert/strict";
import { test, after } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
const server = await createServer({
	configFile: false,
	cacheDir: "node_modules/.vite-club-tests",
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
	esbuild: { jsx: "automatic" },
});
after(() => server.close());
const { default: ClubsApp } = await server.ssrLoadModule(
	"/src/features/clubs/ClubsApp.tsx",
);
test("刷新详情地址时保留详情并显示加载提示，不回到大厅", () => {
	const original = globalThis.window;
	globalThis.window = { location: { hash: "#clubs-detail/42" } };
	try {
		const html = renderToStaticMarkup(createElement(ClubsApp));
		assert.match(html, /正在加载社团详情/);
		assert.doesNotMatch(html, /来这里，发现志趣相投的同学/);
	} finally {
		globalThis.window = original;
	}
});
