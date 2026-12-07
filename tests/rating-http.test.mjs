import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { createHmac } from "node:crypto";
import { createServer } from "vite";

const server = await createServer({
	configFile: false,
	cacheDir: "node_modules/.vite-rating-http",
	server: { middlewareMode: true, watch: null, hmr: false },
});
const api = await server.ssrLoadModule("/src/features/rating/api.ts");
const { uploadImages } = await server.ssrLoadModule(
	"/src/features/rating/upload.ts",
);
const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;
const originalLocation = globalThis.location;
after(async () => {
	globalThis.fetch = originalFetch;
	globalThis.window = originalWindow;
	globalThis.location = originalLocation;
	await server.close();
});
beforeEach(() => {
	api.setAccessToken(null);
	globalThis.window = new EventTarget();
	globalThis.location = new URL("http://localhost/rating/");
});
const ok = (data) => Response.json({ success: true, data });

test("无 App 对象的浏览器可登录后直接 GET/POST 后端，保留零值并不转发刷新凭据", async () => {
	const calls = [];
	globalThis.fetch = async (url, options) => {
		calls.push({ url: new URL(url), options });
		if (String(url).endsWith("auth/login"))
			return ok({ accessToken: "web-token", accessSecret: "must-not-forward" });
		if (String(url).endsWith("users/me")) return ok({ uid: 42 });
		return ok({ saved: true });
	};
	await api.login("reader@example.com", "test-password");
	assert.deepEqual(await api.connect(), { uid: 42 });
	await api.request("rate/subjects/1", {
		campusCode: 0,
		keyword: "面 食",
		month: null,
	});
	await api.request("rate/submit", { subjectId: 7, score: 9 }, "POST");
	assert.equal(calls[0].options.headers.Authorization, undefined);
	assert.deepEqual(JSON.parse(calls[0].options.body), {
		type: "email",
		target: "reader@example.com",
		password: "test-password",
	});
	assert.equal(calls[1].options.headers.Authorization, "Bearer web-token");
	assert.equal(calls[2].url.searchParams.get("campusCode"), "0");
	assert.equal(calls[2].url.searchParams.get("keyword"), "面 食");
	assert.equal(calls[2].url.searchParams.has("month"), false);
	assert.deepEqual(JSON.parse(calls[3].options.body), {
		subjectId: 7,
		score: 9,
	});
	assert.ok(calls.every(({ options }) => options.credentials === "omit"));
	assert.ok(
		calls.every(
			({ options }) => !JSON.stringify(options).includes("must-not-forward"),
		),
	);
});

test("无桥且未登录立即返回登录状态，不等待原生对象", async () => {
	await assert.rejects(api.connect(), api.LoginRequired);
});

test("复用广场 Token：初始化前后注入均可用，注销清空身份", async () => {
	let changes = 0;
	window.northwardAuth = { accessToken: "early" };
	const stop = api.watchAuth(() => changes++);
	const tokens = [];
	globalThis.fetch = async (_url, options) => {
		tokens.push(options.headers.Authorization);
		return ok({ uid: 1 });
	};
	await api.connect();
	window.northwardAuth = { accessToken: "late" };
	window.dispatchEvent(new Event("northwardAuthChanged"));
	await api.connect();
	window.northwardAuth = { accessToken: null };
	window.dispatchEvent(new Event("northwardAuthChanged"));
	await assert.rejects(api.connect(), api.LoginRequired);
	assert.deepEqual(tokens, ["Bearer early", "Bearer late"]);
	assert.equal(changes, 3);
	stop();
});

test("账号切换后旧回包不可生效，旧 401 不清除新账号", async () => {
	api.setAccessToken("old");
	let resolve;
	globalThis.fetch = () =>
		new Promise((done) => {
			resolve = done;
		});
	const old = api.request("rate/ranks");
	api.setAccessToken("new");
	resolve(new Response("{}", { status: 401 }));
	await assert.rejects(old, /登录状态已变化/);
	globalThis.fetch = async (_url, options) => {
		assert.equal(options.headers.Authorization, "Bearer new");
		return ok({ uid: 2 });
	};
	assert.deepEqual(await api.connect(), { uid: 2 });
});

test("HTTP 401 提示重新登录且写入只发送一次，普通业务错误保留登录态", async () => {
	api.setAccessToken("valid");
	let count = 0;
	let events = 0;
	window.addEventListener("rating-auth-required", () => events++);
	globalThis.fetch = async () => {
		count++;
		return Response.json({ success: false, message: "评分重复", code: 401 });
	};
	await assert.rejects(api.request("rate/submit", {}, "POST"), /评分重复/);
	globalThis.fetch = async () => {
		count++;
		return new Response("{}", { status: 401 });
	};
	await assert.rejects(
		api.request("rate/submit", {}, "POST"),
		api.LoginRequired,
	);
	assert.equal(count, 2);
	assert.equal(events, 1);
	await assert.rejects(api.connect(), api.LoginRequired);
});

test("标准文件上传使用评分 upload-intent 和 OSS 表单，业务 token 不发往 OSS", async () => {
	api.setAccessToken("web-token");
	let calls = 0;
	globalThis.fetch = async (url, options) => {
		calls++;
		if (String(url).endsWith("upload-intents")) {
			assert.equal(JSON.parse(options.body).scene, "rate_image");
			return ok({
				bucket: "unit-test",
				endpoint: "https://oss-cn-beijing.aliyuncs.com",
				expiresAt: "2099-01-01T00:00:00Z",
				credentials: {
					accessKeyId: "test-id",
					accessKeySecret: "test-secret",
					securityToken: "sts-test",
				},
				targets: [
					{
						objectKey: "rates/42/test.png",
						cdnUrl: "https://example.com/test.png",
					},
				],
			});
		}
		assert.equal(String(url), "https://unit-test.oss-cn-beijing.aliyuncs.com/");
		assert.equal(options.headers, undefined);
		const form = options.body;
		assert.equal(form.get("key"), "rates/42/test.png");
		assert.equal(form.get("x-oss-security-token"), "sts-test");
		assert.equal(
			form.get("signature"),
			createHmac("sha1", "test-secret")
				.update(form.get("policy"))
				.digest("base64"),
		);
		assert.equal(form.get("file").size, 3);
		assert.ok(
			JSON.parse(
				Buffer.from(form.get("policy"), "base64").toString(),
			).conditions.some((item) => item[0] === "content-length-range"),
		);
		return new Response(null, { status: 204 });
	};
	const result = await uploadImages(
		[new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" })],
		new AbortController().signal,
	);
	assert.deepEqual(result, [
		{ objectKey: "rates/42/test.png", url: "https://example.com/test.png" },
	]);
	assert.equal(calls, 2);
});

test("上传校验和取消在发文件前生效", async () => {
	await assert.rejects(
		uploadImages(
			[new File(["a"], "a.txt", { type: "text/plain" })],
			new AbortController().signal,
		),
		/请选择/,
	);
	api.setAccessToken("upload-user");
	const controller = new AbortController();
	globalThis.fetch = async () => {
		controller.abort();
		return ok({ targets: [] });
	};
	await assert.rejects(
		uploadImages(
			[new File(["a"], "a.png", { type: "image/png" })],
			controller.signal,
		),
		{ name: "AbortError" },
	);
});

test("开发预览选图保持本地，不请求上传凭据或 OSS", async () => {
	globalThis.location = new URL("http://localhost/rating/?preview=1");
	globalThis.fetch = async () => {
		throw new Error("预览不应访问网络");
	};
	const result = await uploadImages(
		[new File(["a"], "a.png", { type: "image/png" })],
		new AbortController().signal,
	);
	assert.equal(result[0].url, "http://localhost/brand/logo.png");
});
