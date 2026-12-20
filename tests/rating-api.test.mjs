import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

const originalWindow = globalThis.window;
const originalLocation = globalThis.location;
const originalFetch = globalThis.fetch;
globalThis.location = new URL("https://northward.zone/rating/");
globalThis.window = Object.assign(new EventTarget(), {
	northwardAuth: { accessToken: "app-access-token" },
	location: globalThis.location,
	setTimeout,
	clearTimeout,
});

const server = await createServer({
	mode: "production",
	define: { "import.meta.env.DEV": "false" },
	configFile: false,
	cacheDir: "node_modules/.vite-rating-api-tests",
	server: { middlewareMode: true, watch: null, hmr: false, ws: false },
});

test("开发页面通过同源 API 请求并保留 token", async () => {
	const development = await createServer({
		configFile: false,
		cacheDir: "node_modules/.vite-web-dev-tests",
		server: { middlewareMode: true, watch: null, hmr: false, ws: false },
	});
	try {
		const { webRequest } = await development.ssrLoadModule(
			"/src/features/web-api.ts",
		);
		let request;
		globalThis.fetch = async (url, options) => {
			request = { url: String(url), options };
			return { ok: true, json: async () => ({ success: true, data: [] }) };
		};
		await webRequest("api/clubs", { page: 1 });
		assert.equal(request.url, "https://northward.zone/api/clubs?page=1");
		assert.equal(
			request.options.headers.Authorization,
			"Bearer app-access-token",
		);
	} finally {
		await development.close();
	}
});
const api = await server.ssrLoadModule("/src/features/rating/api.ts");
const { uploadImages } = await server.ssrLoadModule(
	"/src/features/rating/upload.ts",
);

after(async () => {
	globalThis.window = originalWindow;
	globalThis.location = originalLocation;
	globalThis.fetch = originalFetch;
	await server.close();
});

test("评分请求由官网直接发送，并只从会话提供器取 App token", async () => {
	let request;
	globalThis.fetch = async (url, options) => {
		request = { url: String(url), options };
		return {
			ok: true,
			json: async () => ({ success: true, data: [{ id: 1 }] }),
		};
	};

	const data = await api.request("rate/ranks", { status: 1 });
	assert.deepEqual(data, [{ id: 1 }]);
	assert.equal(
		request.url,
		"https://api.northward.zone/api/rate/ranks?status=1",
	);
	assert.equal(
		request.options.headers.Authorization,
		"Bearer app-access-token",
	);
	assert.equal("northwardRating" in globalThis.window, false);
});

test("评分图片使用浏览器选择文件并由官网直接上传", async () => {
	const requests = [];
	globalThis.fetch = async (url, options) => {
		requests.push({ url: String(url), options });
		if (String(url).endsWith("/api/files/upload-intents")) {
			return {
				ok: true,
				json: async () => ({
					success: true,
					data: {
						bucket: "test-bucket",
						endpoint: "https://oss-cn-beijing.aliyuncs.com",
						expiresAt: "2099-01-01T00:00:00Z",
						credentials: {
							accessKeyId: "id",
							accessKeySecret: "secret",
							securityToken: "token",
						},
						targets: [
							{
								objectKey: "rates/42/image.jpg",
								cdnUrl: "https://cdn.example/rates/42/image.jpg",
							},
						],
					},
				}),
			};
		}
		return {
			ok: true,
			json: async () => ({}),
		};
	};

	const file = new File(["image"], "image.jpg", { type: "image/jpeg" });
	const uploaded = await uploadImages([file], new AbortController().signal);
	assert.equal(
		requests[0].url,
		"https://api.northward.zone/api/files/upload-intents",
	);
	assert.equal(
		requests[0].options.headers.Authorization,
		"Bearer app-access-token",
	);
	assert.equal(
		requests[1].url,
		"https://test-bucket.oss-cn-beijing.aliyuncs.com/",
	);
	assert.equal(requests[1].options.headers, undefined);
	assert.equal(requests[1].options.body.get("key"), "rates/42/image.jpg");
	assert.equal(requests[1].options.body.get("x-oss-security-token"), "token");
	assert.equal(uploaded[0].objectKey, "rates/42/image.jpg");
});

test("限流与非 JSON 服务错误显示可识别的提示", async () => {
	globalThis.fetch = async () => ({ status: 429, ok: false });
	await assert.rejects(api.request("rate/ranks"), /429/);
	globalThis.fetch = async () => ({
		status: 502,
		ok: false,
		headers: new Headers({ "content-type": "text/html" }),
	});
	await assert.rejects(api.request("rate/ranks"), /服务暂时不可用（502）/);
});

test("上传兼容 image/jpg 与空 MIME，并在 OSS 报错时透出错误码", async () => {
	const intentBodies = [];
	globalThis.fetch = async (url, options) => {
		if (String(url).endsWith("/api/files/upload-intents")) {
			intentBodies.push(JSON.parse(options.body));
			return {
				ok: true,
				json: async () => ({
					success: true,
					data: {
						bucket: "test-bucket",
						endpoint: "https://oss-cn-beijing.aliyuncs.com",
						expiresAt: "2099-01-01T00:00:00Z",
						credentials: {
							accessKeyId: "id",
							accessKeySecret: "secret",
							securityToken: "token",
						},
						targets: [
							{
								objectKey: "rates/42/a.jpg",
								cdnUrl: "https://cdn.example/rates/42/a.jpg",
							},
							{
								objectKey: "rates/42/b.png",
								cdnUrl: "https://cdn.example/rates/42/b.png",
							},
						],
					},
				}),
			};
		}
		return {
			ok: false,
			status: 403,
			text: async () =>
				"<Error><Code>AccessDenied</Code><Message>CORS blocked</Message></Error>",
		};
	};

	const jpgAlias = new File(["img1"], "photo.JPG", { type: "image/jpg" });
	const emptyMime = new File(["img2"], "shot.png", { type: "" });
	await assert.rejects(
		uploadImages([jpgAlias, emptyMime], new AbortController().signal),
		/403 AccessDenied：CORS blocked/,
	);
	assert.deepEqual(
		intentBodies[0].files.map((item) => item.contentType),
		["image/jpeg", "image/png"],
	);
});
