import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createServer } from "vite";

const originalWindow = globalThis.window;
const server = await createServer({
	configFile: false,
	cacheDir: "node_modules/.vite-web-cache-tests",
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});
after(async () => {
	globalThis.window = originalWindow;
	await server.close();
});

const {
	readWebCache,
	readWebCacheEntry,
	writeWebCache,
	removeWebCache,
	clearWebCache,
} = await server.ssrLoadModule("/src/features/web-cache.ts");

function createMemoryStorage() {
	const map = new Map();
	return {
		get length() {
			return map.size;
		},
		key(index) {
			return Array.from(map.keys())[index] ?? null;
		},
		getItem(key) {
			return map.has(key) ? map.get(key) : null;
		},
		setItem(key, value) {
			map.set(key, String(value));
		},
		removeItem(key) {
			map.delete(key);
		},
	};
}

test("web-cache 支持读写、过期淘汰、损坏清理与按前缀清空", () => {
	const storage = createMemoryStorage();
	globalThis.window = { localStorage: storage };

	writeWebCache("rating.bootstrap", { ranks: [{ id: 1 }], campuses: ["前卫"] });
	writeWebCache("clubs.list.page1", { records: [], total: 0, pages: 1 });
	assert.deepEqual(readWebCache("rating.bootstrap", 60_000), {
		ranks: [{ id: 1 }],
		campuses: ["前卫"],
	});
	const entry = readWebCacheEntry("rating.bootstrap", 60_000);
	assert.ok(entry && typeof entry.savedAt === "number" && entry.ageMs >= 0);
	assert.deepEqual(entry.data, { ranks: [{ id: 1 }], campuses: ["前卫"] });

	// 过期缓存返回 null 并自动移除
	storage.setItem(
		"northward.web.cache.v1.rating.expired",
		JSON.stringify({ savedAt: Date.now() - 120_000, data: { ok: true } }),
	);
	assert.equal(readWebCache("rating.expired", 60_000), null);
	assert.equal(storage.getItem("northward.web.cache.v1.rating.expired"), null);

	// 损坏 JSON 返回 null 且不抛异常
	storage.setItem("northward.web.cache.v1.rating.corrupt", "{bad json");
	assert.equal(readWebCache("rating.corrupt", 60_000), null);

	// 按前缀清空只清除对应模块
	clearWebCache("rating.");
	assert.equal(readWebCache("rating.bootstrap", 60_000), null);
	assert.deepEqual(readWebCache("clubs.list.page1", 60_000), {
		records: [],
		total: 0,
		pages: 1,
	});

	removeWebCache("clubs.list.page1");
	assert.equal(readWebCache("clubs.list.page1", 60_000), null);
});

test("评分评论底部弹窗在 App 嵌入模式下保留底部安全区留白", () => {
	const css = readFileSync(
		new URL("../src/features/rating/rating.css", import.meta.url),
		"utf8",
	);
	assert.match(
		css,
		/\.rate-composer-sheet\s*\{[^}]*env\(safe-area-inset-bottom\)/,
	);
	assert.doesNotMatch(css, /html\[data-embedded\]\s*\.rate-composer-sheet/);
});
