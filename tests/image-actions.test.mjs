import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, after } from "node:test";
import { createServer } from "vite";

const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});
after(() => server.close());
const { fetchPreviewImage, downloadImageUrl } = await server.ssrLoadModule(
	"/src/components/ui/image-download.ts",
);
const { qrWebUrl } = await server.ssrLoadModule(
	"/src/components/ui/image-qr.ts",
);

test("读取图片数据时不调用 Flutter 通道", async () => {
	const original = globalThis.fetch;
	const originalWindow = globalThis.window;
	globalThis.window = {
		flutter_inappwebview: {
			callHandler() {
				assert.fail("图片不允许调用宿主");
			},
		},
	};
	globalThis.fetch = async () =>
		new Response(new Uint8Array([1, 2, 3]), {
			headers: { "content-type": "image/png", "content-length": "3" },
		});
	try {
		const blob = await fetchPreviewImage({ src: "/image.png" });
		assert.equal(blob.size, 3);
		assert.equal(blob.type, "image/png");
	} finally {
		globalThis.fetch = original;
		globalThis.window = originalWindow;
	}
});

test("非图片响应和失败状态不报告下载成功", async () => {
	const original = globalThis.fetch;
	try {
		globalThis.fetch = async () => new Response("error", { status: 403 });
		await assert.rejects(fetchPreviewImage({ src: "/x" }), /图片下载失败/);
		globalThis.fetch = async () =>
			new Response("html", { headers: { "content-type": "text/html" } });
		await assert.rejects(fetchPreviewImage({ src: "/x" }), /不是图片/);
		const controller = new AbortController();
		controller.abort();
		await assert.rejects(
			fetchPreviewImage({ src: "/x" }, { signal: controller.signal }),
			{ name: "AbortError" },
		);
	} finally {
		globalThis.fetch = original;
	}
});

test("保存一次点击直接交给浏览器，不读取图片或调用分享界面", () => {
	const originalWindow = globalThis.window;
	const originalDocument = globalThis.document;
	const links = [];
	globalThis.window = {
		location: {
			href: "https://northward.zone/official/",
			origin: "https://northward.zone",
		},
	};
	globalThis.document = {
		createElement(tag) {
			assert.equal(tag, "a");
			const link = {
				clicks: 0,
				click() {
					this.clicks++;
				},
				remove() {},
			};
			links.push(link);
			return link;
		},
		body: { appendChild() {} },
	};
	try {
		assert.equal(
			downloadImageUrl({ src: "/community/code.png", name: "code.png" }),
			undefined,
		);
		assert.equal(links[0].href, "https://northward.zone/community/code.png");
		assert.equal(links[0].download, "code.png");
		assert.equal(links[0].clicks, 1);

		assert.equal(
			downloadImageUrl({ src: "https://cdn.example.com/code.png" }),
			undefined,
		);
		assert.equal(links[1].href, "https://cdn.example.com/code.png");
		assert.equal(links[1].download, undefined);
		assert.equal(links[1].target, undefined);
		assert.equal(links[1].clicks, 1);
	} finally {
		globalThis.window = originalWindow;
		globalThis.document = originalDocument;
	}
});

test("二维码只允许网页链接自动打开，其他协议按文本处理", () => {
	assert.equal(qrWebUrl("https://example.com/a"), "https://example.com/a");
	for (const value of [
		"javascript:alert(1)",
		"northward://app/?uid=1",
		"报名口令",
		"data:text/html,x",
	])
		assert.equal(qrWebUrl(value), null);
});

test("评分榜为图片抽屉提供主题 token，缺少二维码和识别失败分别显示", () => {
	const route = readFileSync(
		new URL("../src/pages/rating.astro", import.meta.url),
		"utf8",
	);
	const preview = readFileSync(
		new URL("../src/components/ui/ImagePreview.tsx", import.meta.url),
		"utf8",
	);
	assert.match(route, /clientPalette/);
	assert.doesNotMatch(preview, /未识别到二维码|二维码识别失败|正在识别二维码/);
	const community = readFileSync(
		new URL("../src/features/community/CommunityApp.tsx", import.meta.url),
		"utf8",
	);
	const saveButton = readFileSync(
		new URL("../src/components/ui/ImageSaveButton.tsx", import.meta.url),
		"utf8",
	);
	assert.match(community, /variant="icon"/);
	assert.match(community, /variant="community"/);
	assert.doesNotMatch(
		saveButton,
		/navigator\.share|fetchPreviewImage|下载图片|已请求浏览器|浏览器中保存/,
	);
});
