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

test("评分 GET 请求在新鲜窗口内复用缓存、合并并发并在变更后自动失效", async () => {
	api.clearRatingRequestCache();
	let calls = 0;
	let releaseFirst;
	const firstGate = new Promise((resolve) => {
		releaseFirst = resolve;
	});
	globalThis.fetch = async (url, options) => {
		calls++;
		const href = String(url);
		if (options.method === "GET" && href.includes("/api/rate/subjects/1")) {
			await firstGate;
			return {
				ok: true,
				json: async () => ({
					success: true,
					data: { records: [{ id: 10 }], total: 1, current: 1, pages: 1 },
				}),
			};
		}
		if (options.method === "GET" && href.includes("/api/rate/subject/10")) {
			return {
				ok: true,
				json: async () => ({
					success: true,
					data: { id: 10, title: "一食堂", avgScore: 8.5 },
				}),
			};
		}
		if (options.method === "GET" && href.includes("/api/rate/comments/10")) {
			return {
				ok: true,
				json: async () => ({
					success: true,
					data: { items: [], nextCursor: null, hasMore: false, totalCommentCount: 0 },
				}),
			};
		}
		return {
			ok: true,
			json: async () => ({ success: true, data: { liked: true, likeCount: 1 } }),
		};
	};

	// 并发相同 GET 合并为 1 次请求
	const p1 = api.request("rate/subjects/1", { page: 1, size: 3, sortType: 0 });
	const p2 = api.request("rate/subjects/1", { sortType: 0, size: 3, page: 1 });
	releaseFirst();
	const [r1, r2] = await Promise.all([p1, p2]);
	assert.deepEqual(r1, r2);
	assert.equal(calls, 1);

	// 命中新鲜缓存不重复发请求
	await api.request("rate/subjects/1", { page: 1, size: 3, sortType: 0 });
	assert.equal(calls, 1);

	// 详情与评论各自缓存
	await api.request("rate/subject/10");
	await api.request("rate/comments/10", { size: 20, sortBy: "likeCount" });
	assert.equal(calls, 3);
	assert.equal(api.peekRatingCache("rate/subject/10")?.title, "一食堂");
	await api.request("rate/subject/10");
	await api.request("rate/comments/10", { size: 20, sortBy: "likeCount" });
	assert.equal(calls, 3);

	// 点赞只失效评论缓存，不误伤榜单与对象详情缓存，也不触发榜单 epoch 失效
	const epochBeforeLike = api.getRatingDataEpoch();
	await api.request("rate/comments/1/100/like", {}, "POST");
	assert.equal(api.getRatingDataEpoch(), epochBeforeLike);
	assert.equal(calls, 4);
	await api.request("rate/subject/10");
	await api.request("rate/subjects/1", { page: 1, size: 3, sortType: 0 });
	assert.equal(calls, 4);
	await api.request("rate/comments/10", { size: 20, sortBy: "likeCount" });
	assert.equal(calls, 5);

	// 提交评分同时失效对象详情、评论与榜单列表缓存并递增 epoch
	await api.request("rate/submit", { subjectId: 10, score: 8, content: "好" }, "POST");
	assert.ok(api.getRatingDataEpoch() > epochBeforeLike);
	assert.equal(calls, 6);
	assert.equal(api.peekRatingCache("rate/subject/10"), null);
	await api.request("rate/subject/10");
	await api.request("rate/subjects/1", { page: 1, size: 3, sortType: 0 });
	assert.equal(calls, 8);

	// force=true 强制跳过缓存
	await api.request("rate/subject/10", {}, "GET", 10000, true);
	assert.equal(calls, 9);
});

test("变更完成后不复用变更前尚未结束的在途 GET 请求", async () => {
	api.clearRatingRequestCache();
	let commentGets = 0;
	let releaseStale;
	const staleGate = new Promise((resolve) => {
		releaseStale = resolve;
	});
	globalThis.fetch = async (url, options) => {
		const href = String(url);
		if (options.method === "GET" && href.includes("/api/rate/comments/10")) {
			const seq = ++commentGets;
			if (seq === 1) await staleGate;
			return {
				ok: true,
				json: async () => ({
					success: true,
					data: {
						items: [{ rateId: seq }],
						nextCursor: null,
						hasMore: false,
						totalCommentCount: seq,
					},
				}),
			};
		}
		return {
			ok: true,
			json: async () => ({ success: true, data: { ok: true } }),
		};
	};

	// 变更前发起的 GET 尚未返回
	const staleRequest = api.request("rate/comments/10", {
		size: 20,
		sortBy: "likeCount",
	});
	// 期间提交新评价，应立刻驱逐在途旧请求，避免后续刷新搭车拿到旧数据
	await api.request(
		"rate/submit",
		{ subjectId: 10, score: 10, content: "新评价" },
		"POST",
	);
	const freshResult = await api.request("rate/comments/10", {
		size: 20,
		sortBy: "likeCount",
	});
	assert.equal(commentGets, 2);
	assert.equal(freshResult.totalCommentCount, 2);

	// 即使旧请求随后才返回，也不能覆盖新缓存
	releaseStale();
	await staleRequest;
	assert.equal(
		api.peekRatingCache("rate/comments/10", {
			size: 20,
			sortBy: "likeCount",
		})?.totalCommentCount,
		2,
	);
});
