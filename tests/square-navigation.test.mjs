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
const { squareContent } = await server.ssrLoadModule(
	"/src/features/square/content/square.ts",
);
const { resolveToolsHash, toolsHashFor } = await server.ssrLoadModule(
	"/src/features/tools/tools-route.ts",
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

test("广场所有入口（含评分榜与社团大厅）统一作为普通网页链接打开，不再依赖 Tab", () => {
	const hrefs = squareContent.shortcuts.map((item) => item.href);
	assert.deepEqual(hrefs, [
		"/rating/",
		"/clubs/",
		"/tools/",
		"/official/",
		"/tutoring/",
	]);
	for (const item of squareContent.shortcuts) {
		assert.equal("section" in item ? item.section : undefined, undefined);
	}
});

test("年度报告入口已启用并指向年度报告页面", () => {
	assert.equal(squareContent.yearlyReport.enabled, true);
	assert.equal(squareContent.yearlyReport.href, "/2026-yearly-report");
});

test("广场工具快捷栏分别直达对应功能模块与子模式", () => {
	assert.deepEqual(
		squareContent.quickTools.map((tool) => [tool.name, tool.href]),
		[
			["空教室", "/tools/#classrooms"],
			["绩点计算", "/tools/#gpa"],
			["蹭课查询", "/tools/#courses"],
			["校园导航", "/tools/#navigation"],
		],
	);
	assert.deepEqual(resolveToolsHash("#classrooms"), {
		tab: "classrooms",
		classroomMode: "rooms",
		scrollToWorkspace: true,
	});
	assert.deepEqual(resolveToolsHash("#gpa"), {
		tab: "gpa",
		scrollToWorkspace: true,
	});
	assert.deepEqual(resolveToolsHash("#courses"), {
		tab: "classrooms",
		classroomMode: "courses",
		scrollToWorkspace: true,
	});
	assert.deepEqual(resolveToolsHash("#navigation"), {
		tab: "navigation",
		scrollToWorkspace: true,
	});
	assert.deepEqual(resolveToolsHash(""), {
		tab: "navigation",
		scrollToWorkspace: false,
	});
	assert.equal(toolsHashFor("navigation"), "");
	assert.equal(toolsHashFor("gpa"), "#gpa");
	assert.equal(toolsHashFor("classrooms", "rooms"), "#classrooms");
	assert.equal(toolsHashFor("classrooms", "courses"), "#courses");
});
