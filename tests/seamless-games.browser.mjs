import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = process.env.GAMES_TEST_ROOT || path.resolve("..");
// 官网移除 SSR 路由后输出到 dist；同时兼容带 SSR 的候选版本。
const dist = await fs.access(path.resolve("dist/client/index.html")).then(
	() => path.resolve("dist/client"),
	() => path.resolve("dist"),
);
const screenshots = path.resolve("docs/screenshots/seamless-games");
const gamesEnabled = process.env.SQUARE_GAMES_ENABLED === "true";
await fs.mkdir(screenshots, { recursive: true });
let account = { uid: "42", nickname: "甲同学" },
	current = null,
	pending = null,
	codeRequests = 0,
	exchanges = 0;
const availableGames = [
	{
		id: "hockey",
		entry: "client/enter.html",
		identity: "js/identity.mjs",
		base: "client",
		repo: "sling-hockey",
		script: "northward-login.mjs",
	},
	{
		id: "perfect-match",
		entry: "public/enter.html",
		identity: "src/identity.js",
		base: "",
		repo: "perfect-match",
		script: "src/northward-login.js",
	},
];
const requestedGames = process.env.GAMES_TEST_GAME_IDS?.split(",");
assert.ok(
	!requestedGames ||
		requestedGames.every((id) => availableGames.some((game) => game.id === id)),
	"GAMES_TEST_GAME_IDS 包含未知游戏",
);
const games = availableGames.filter(
	(game) => !requestedGames || requestedGames.includes(game.id),
);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
let activeGame = games[0];
let failStatus = false;
const sessionMethods = [];
let legacySession = false;
let failCode = false;
let expireToken = false;
let changeAccount = false;
let gameLoads = 0;
let injectAuth = true;
let nativePending = false;
const mime = (p) =>
	p.endsWith(".js") || p.endsWith(".mjs")
		? "application/javascript"
		: p.endsWith(".css")
			? "text/css"
			: p.endsWith(".svg")
				? "image/svg+xml"
				: p.endsWith(".png")
					? "image/png"
					: p.endsWith(".woff2")
						? "font/woff2"
						: "text/html";
await context.route("**/*", async (route) => {
	const request = route.request(),
		url = new URL(request.url());
	const reply = (body, status = 200, headers = {}) =>
		route.fulfill({
			status,
			contentType: "application/json",
			headers,
			body: JSON.stringify(body),
		});
	if (url.host === "games.northward.zone") {
		assert.equal(
			request.headers().authorization,
			undefined,
			"主 token 不得交给游戏",
		);
		if (url.pathname === `/${activeGame.id}/northward/session`) {
			sessionMethods.push(request.method());
			if (request.method() === "GET" && failStatus)
				return reply({ message: "模拟弱网" }, 503);
			if (request.method() === "GET")
				return reply({ enabled: true, user: current });
			if (request.method() === "DELETE") {
				current = null;
				return reply(
					legacySession ? { user: null } : { enabled: true, user: null },
					200,
					{
						"Set-Cookie":
							"nw_hockey=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0",
					},
				);
			}
			const body = request.postDataJSON();
			assert.equal(body.state, pending.state);
			assert.equal(body.code, "c".repeat(43));
			assert.equal(
				createHash("sha256").update(body.codeVerifier).digest("base64url"),
				pending.challenge,
			);
			exchanges++;
			current = account;
			return reply({ user: current }, 200, {
				"Set-Cookie":
					"nw_hockey=" +
					"f".repeat(64) +
					"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=28800",
			});
		}
		if (url.pathname === `/${activeGame.id}/enter.html`)
			return route.fulfill({
				contentType: "text/html",
				body: await fs.readFile(
					path.join(root, activeGame.repo, activeGame.entry),
					"utf8",
				),
			});
		if (url.pathname === `/${activeGame.id}/`) gameLoads++;
		const files = [activeGame.script, activeGame.identity, "src/deployment.js"];
		const script = files.find(
			(file) => url.pathname === `/${activeGame.id}/${file}`,
		);
		if (script)
			return route.fulfill({
				contentType: "application/javascript",
				body: await fs.readFile(
					path.join(root, activeGame.repo, activeGame.base, script),
					"utf8",
				),
			});
		return route.fulfill({
			contentType: "text/html",
			body: `<!doctype html><html><body><script type="module" src="./${activeGame.identity}"></script><script type="module">import {northwardUser as user} from './${activeGame.identity}';document.body.dataset.user=user?.uid||'guest';document.body.dataset.ready='true';document.body.textContent=user?.nickname||'游客';</script></body></html>`,
		});
	}
	if (url.host === "northward.zone") {
		if (url.pathname === "/games/session/code") {
			if (expireToken) return reply({ success: false }, 401);
			if (changeAccount)
				await page.evaluate(() => {
					window.northwardAuth = { accessToken: "changed" };
					window.dispatchEvent(
						new CustomEvent("northwardAuthChanged", {
							detail: window.northwardAuth,
						}),
					);
				});
			if (failCode) return reply({ success: false }, 503);
			assert.equal(request.headers().authorization, "Bearer fixture-access");
			const body = request.postDataJSON();
			assert.equal(body.game, activeGame.id);
			pending = { state: body.state, challenge: body.codeChallenge };
			codeRequests++;
			return reply({
				success: true,
				data: { code: "c".repeat(43), expiresIn: 60 },
			});
		}
		let relative = url.pathname.replace(/^\//, "");
		let file = path.join(dist, relative);
		if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
		try {
			let data = await fs.readFile(file);
			if (url.pathname === "/games/launch/" && (injectAuth || nativePending))
				data = Buffer.from(
					data.toString().replace(
						"<head>",
						"<head><script>" +
							(injectAuth
								? "window.northwardAuth=" +
									JSON.stringify({
										accessToken: account ? "fixture-access" : null,
									})
								: "window.northwardTheme={}") +
							"</script>",
					),
				);
			return route.fulfill({ contentType: mime(file), body: data });
		} catch {
			return route.fulfill({ status: 404, body: "not found" });
		}
	}
	return route.fulfill({ status: 404, body: "blocked external resource" });
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
for (activeGame of games) {
	current = null;
	codeRequests = 0;
	exchanges = 0;
	for (const expected of [
		{ uid: "42", nickname: "甲同学" },
		{ uid: "43", nickname: "乙同学" },
		null,
	]) {
		account = expected;
		await page.goto(
			`https://games.northward.zone/${activeGame.id}/?northward=1&room=fixture`,
		);
		await page.waitForFunction(() => document.body.dataset.ready === "true");
		assert.equal(
			await page.getAttribute("body", "data-user"),
			expected?.uid || "guest",
		);
		assert.equal(await page.evaluate(() => location.hash), "");
		assert.equal(
			await page.evaluate(() =>
				new URL(location.href).searchParams.get("room"),
			),
			"fixture",
		);
		assert.equal(
			await page.evaluate(
				(id) => sessionStorage.getItem(`northward-login:${id}`),
				activeGame.id,
			),
			null,
		);
		assert.equal(await page.evaluate(() => window.northwardAuth), undefined);
	}
	assert.equal(codeRequests, 2);
	assert.equal(exchanges, 2);
	assert.equal(current, null);
	// 无法确认旧会话时阻止进入；重试必须重新握手，不能只刷新后沿用旧账号。
	current = { uid: "41", nickname: "旧账号" };
	account = { uid: "44", nickname: "重试同学" };
	failStatus = true;
	await page.goto(
		`https://games.northward.zone/${activeGame.id}/?northward=1&room=fixture`,
	);
	await page.getByRole("alert").waitFor();
	assert.equal(await page.getAttribute("body", "data-ready"), null);
	assert.equal(codeRequests, 2);
	failStatus = false;
	await page.getByRole("button", { name: "重新加载" }).click();
	await page.waitForFunction(() => document.body.dataset.ready === "true");
	assert.equal(await page.getAttribute("body", "data-user"), "44");
	assert.equal(codeRequests, 3);
	assert.equal(exchanges, 3);
	console.log(
		`PASS ${activeGame.id} 浏览器：账号自动进入、换号、游客清理、弱网重试、PKCE/state、片段清除、保留房间参数、游戏不获取主 token`,
	);
	// 有登录态但签发失败时不能静默记为游客，重试成功后仍归当前账号。
	failCode = true;
	await page.goto(`https://games.northward.zone/${activeGame.id}/?northward=1`);
	await page.getByRole("button", { name: "重新进入", exact: true }).waitFor();
	assert.equal(new URL(page.url()).host, "northward.zone");
	assert.equal(current, null);
	failCode = false;
	await page.getByRole("button", { name: "重新进入", exact: true }).click();
	await page.waitForFunction(() => document.body.dataset.ready === "true");
	assert.equal(await page.getAttribute("body", "data-user"), "44");
	assert.equal(exchanges, 4);
	// 独立浏览器无原生注入，直接以游客进入，不等认证超时。
	injectAuth = false;
	await page.goto(`https://games.northward.zone/${activeGame.id}/?northward=1`);
	await page.waitForFunction(() => document.body.dataset.ready === "true");
	assert.equal(await page.getAttribute("body", "data-user"), "guest");
	injectAuth = true;
	// 错误 state / 过期回调必须清除现存账号，不能继续沿用。
	for (const expired of [false, true]) {
		// 回调来自官网的跨页面跳转；仅改同页 hash 不会重新执行登录模块。
		await page.goto(
			`https://games.northward.zone/${activeGame.id}/?fixture=callback-setup`,
		);
		await page.waitForFunction(() => document.body.dataset.ready === "true");
		current = { uid: "99", nickname: "旧身份" };
		await page.evaluate(
			({ id, expired }) => {
				sessionStorage.setItem(
					`northward-login:${id}`,
					JSON.stringify({
						state: "s".repeat(43),
						verifier: "v".repeat(43),
						startedAt: Date.now() - (expired ? 121000 : 0),
					}),
				);
			},
			{ id: activeGame.id, expired },
		);
		const state = (expired ? "s" : "x").repeat(43);
		await page.goto(
			`https://games.northward.zone/${activeGame.id}/#nw_state=${state}&nw_code=${"c".repeat(43)}`,
		);
		await page.waitForFunction(() => document.body.dataset.ready === "true");
		assert.equal(await page.getAttribute("body", "data-user"), "guest");
		assert.equal(current, null);
		assert.equal(exchanges, 4);
	}
	// App 先注入主题，认证随后到达；等待期间不能跳成游客。
	injectAuth = false;
	nativePending = true;
	account = { uid: "45", nickname: "延迟登录同学" };
	const beforeDelayed = codeRequests;
	await page.goto(`https://games.northward.zone/${activeGame.id}/?northward=1`);
	await page.waitForURL("https://northward.zone/games/launch/**");
	await page.waitForLoadState("load");
	assert.equal(await page.evaluate(() => window.northwardAuth), undefined);
	assert.equal(await page.locator("#message").textContent(), "请稍候");
	assert.equal(codeRequests, beforeDelayed);
	await page.evaluate(() => {
		const auth = { accessToken: "fixture-access" };
		window.northwardAuth = auth;
		window.dispatchEvent(
			new CustomEvent("northwardAuthChanged", { detail: auth }),
		);
	});
	await page.waitForFunction(() => document.body.dataset.ready === "true");
	assert.equal(await page.getAttribute("body", "data-user"), "45");
	assert.equal(codeRequests, beforeDelayed + 1);
	// 真实等待 45 秒超时分支：保持在启动页，显示重试，不能创建游客成绩。
	const beforeTimeout = codeRequests;
	const timeoutStart = Date.now();
	await page.goto(`https://games.northward.zone/${activeGame.id}/?northward=1`);
	await page
		.getByRole("button", { name: "重新进入", exact: true })
		.waitFor({ timeout: 55000 });
	assert.ok(Date.now() - timeoutStart >= 44000, "必须实际经过原生认证等待超时");
	assert.equal(new URL(page.url()).host, "northward.zone");
	assert.equal(current, null);
	assert.equal(codeRequests, beforeTimeout);
	injectAuth = true;
	nativePending = false;
	await page.getByRole("button", { name: "重新进入", exact: true }).click();
	await page.waitForFunction(() => document.body.dataset.ready === "true");
	assert.equal(await page.getAttribute("body", "data-user"), "45");
	console.log(
		`PASS ${activeGame.id} 原生延迟登录、45 秒超时保持阻断、重新进入恢复账号`,
	);
}
// 只模拟已发布 WebView 的官网注入。点击卡片后，先交接账号，再加载一次游戏。
if (gamesEnabled) {
	for (activeGame of games) {
		account = { uid: "46", nickname: "广场同学" };
		await page.goto("https://northward.zone/square/");
		const link = page.locator(
			`a[href^="https://games.northward.zone/${activeGame.id}/"]`,
		);
		const url = await link.getAttribute("href");
		assert.equal(new URL(url).pathname, `/${activeGame.id}/enter.html`);
		const before = gameLoads;
		sessionMethods.length = 0;
		await link.click();
		await page.waitForFunction(() => document.body.dataset.ready === "true");
		assert.equal(gameLoads, before + 1);
		assert.deepEqual(sessionMethods, ["DELETE", "POST"]);
		assert.equal(await page.getAttribute("body", "data-user"), "46");
		assert.equal(new URL(page.url()).pathname, `/${activeGame.id}/`);
		assert.equal(
			new URL(page.url()).searchParams.get("match"),
			activeGame.id === "hockey" ? "1" : null,
		);
		assert.equal(await page.evaluate(() => window.northwardAuth), undefined);
		await page.goBack();
		assert.equal(new URL(page.url()).pathname, "/square/");
		// 旧服务的清除响应没有 enabled。只在这个兼容分支补查一次。
		legacySession = true;
		sessionMethods.length = 0;
		await page.goto(url);
		await page.waitForFunction(() => document.body.dataset.ready === "true");
		assert.deepEqual(sessionMethods, ["DELETE", "GET", "POST"]);
		assert.equal(await page.getAttribute("body", "data-user"), "46");
		legacySession = false;
		expireToken = true;
		await page.goto(url);
		await page.getByText(/登录已过期/).waitFor();
		expireToken = false;
		changeAccount = true;
		await page.getByRole("button", { name: "重新进入", exact: true }).click();
		await page.getByText(/暂时无法确认账号/).waitFor();
		changeAccount = false;
		assert.equal(current, null);
		assert.equal(gameLoads, before + 2);
		console.log(
			`PASS ${activeGame.id} 从广场单击进入、单次加载、返回广场、失效与换号阻断`,
		);
	}
}
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto("https://northward.zone/square/");
await page.waitForTimeout(600);
assert.equal(
	await page.locator('a[href*="games.northward.zone"]').count(),
	gamesEnabled ? 2 : 0,
);
await page
	.getByRole("heading", {
		name: "校园广场",
		exact: true,
	})
	.waitFor();
assert.equal(
	await page.getByRole("heading", { name: "玩一会儿" }).count(),
	gamesEnabled ? 1 : 0,
);
assert.equal(await page.locator('a[href="/tools/"]').count(), 1);
await page.screenshot({
	path: path.join(
		screenshots,
		gamesEnabled ? "square-desktop.png" : "square-disabled-desktop.png",
	),
	fullPage: true,
});
await page.setViewportSize({ width: 320, height: 850 });
await page.waitForTimeout(100);
assert.equal(
	await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
	false,
);
await page.screenshot({
	path: path.join(
		screenshots,
		gamesEnabled ? "square-mobile.png" : "square-disabled-mobile.png",
	),
	fullPage: true,
});
assert.deepEqual(errors, []);
console.log(
	`PASS 广场：${gamesEnabled ? "公开两个入口" : "默认隐藏游戏入口且保留工具箱"}、桌面与 320px 布局、无脚本错误；截图已保存`,
);
await browser.close();
