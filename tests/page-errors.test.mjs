import assert from "node:assert/strict";
import { after, test } from "node:test";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({
	configFile: false,
	cacheDir: "node_modules/.vite-error-tests",
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
	esbuild: { jsx: "automatic" },
});
after(() => server.close());
const { default: FailurePage } = await server.ssrLoadModule(
	"/src/components/ui/FailurePage.tsx",
);
const { default: PageErrorBoundary } = await server.ssrLoadModule(
	"/src/components/ui/PageErrorBoundary.tsx",
);

test("数据错误保留当前标题、返回和重试入口，重试期间仅显示加载提示", () => {
	const html = renderToStaticMarkup(
		createElement(FailurePage, {
			title: "社团大厅",
			error: "服务暂时不可用（404）",
			retry() {},
			busy: true,
		}),
	);
	assert.match(html, /<h1>社团大厅<\/h1>/);
	assert.match(html, /href="\/square\/"/);
	assert.match(html, /role="status"/);
	assert.doesNotMatch(html, /404|重新加载/);
	assert.match(html, /正在加载…/);
});

test("正常加载不显示错误文案和重试按钮", () => {
	const html = renderToStaticMarkup(
		createElement(FailurePage, {
			title: "社团详情",
			error: "",
			loadingText: "正在加载社团详情…",
			retry() {},
		}),
	);
	assert.match(html, /role="status"/);
	assert.doesNotMatch(html, /role="alert"|重新加载/);
});

test("渲染异常的兜底能刷新页面，不重试已损坏的组件", () => {
	let reloaded = false;
	const original = globalThis.window;
	globalThis.window = {
		location: {
			reload() {
				reloaded = true;
			},
		},
	};
	try {
		const boundary = new PageErrorBoundary({
			title: "向北社群",
			children: null,
		});
		boundary.state = PageErrorBoundary.getDerivedStateFromError();
		const fallback = boundary.render();
		assert.equal(fallback.props.title, "向北社群");
		fallback.props.retry();
		assert.equal(reloaded, true);
	} finally {
		globalThis.window = original;
	}
});

test("React 未启动时 10 秒显示超时，挂载成功移除兜底时清理计时器", async () => {
	const source = await readFile(
		new URL("../src/components/ui/PageLoading.astro", import.meta.url),
		"utf8",
	);
	assert.doesNotMatch(source, /failure-header/);
	const script = source.match(/<script is:inline>([\s\S]*?)<\/script>/)[1];
	let Startup, callback, delay, cleared;
	const retryButton = { hidden: true };
	const message = { textContent: "正在加载页面…" };
	const status = {
		classList: { remove() {} },
		setAttribute(name, value) {
			this[name] = value;
		},
	};
	runInNewContext(script, {
		HTMLElement: class {
			dataset = {};
			querySelector(selector) {
				return selector === "button"
					? retryButton
					: selector === "[data-startup-message]"
						? message
						: status;
			}
		},
		customElements: {
			get() {},
			define(name, cls) {
				Startup = cls;
			},
		},
		setTimeout(fn, ms) {
			callback = fn;
			delay = ms;
			return 42;
		},
		clearTimeout(id) {
			cleared = id;
		},
	});
	const element = new Startup();
	element.connectedCallback();
	assert.equal(delay, 10000);
	callback();
	assert.equal(message.textContent, "页面启动超时，请重新加载");
	assert.equal(status.role, "alert");
	assert.equal(retryButton.hidden, false);
	element.dataset.timeoutMs = "2500";
	element.connectedCallback();
	assert.equal(delay, 2500);
	element.disconnectedCallback();
	assert.equal(cleared, 42);
});

test("评分榜、社团、聊天室正式组件可直接 SSR 输出带骨架屏的静态 HTML", async () => {
	const [{ default: RatingApp }, { default: ClubsApp }, { default: ChatRoomApp }] =
		await Promise.all([
			server.ssrLoadModule("/src/features/rating/RatingApp.tsx"),
			server.ssrLoadModule("/src/features/clubs/ClubsApp.tsx"),
			server.ssrLoadModule("/src/features/chatroom/PublicChatRoomApp.tsx"),
		]);

	const ratingHtml = renderToStaticMarkup(createElement(RatingApp));
	assert.match(ratingHtml, /向北评分榜/);
	assert.match(ratingHtml, /真实体验，从夯到拉锐评/);
	assert.match(ratingHtml, /animate-pulse/);

	const clubsHtml = renderToStaticMarkup(createElement(ClubsApp));
	assert.match(clubsHtml, /社团大厅/);
	assert.match(clubsHtml, /来这里，发现志趣相投的同学/);
	assert.match(clubsHtml, /aspect-\[4\/3\]/);

	const chatHtml = renderToStaticMarkup(createElement(ChatRoomApp));
	assert.match(chatHtml, /chatroom-root/);
	assert.match(chatHtml, /chatroom-composer/);
	assert.match(chatHtml, /animate-pulse/);
});
