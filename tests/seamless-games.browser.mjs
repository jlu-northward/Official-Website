import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import assert from "node:assert/strict";

const root = process.env.GAMES_TEST_ROOT || path.resolve("..");
const dist = await fs.access(path.resolve("dist/client/index.html")).then(
	() => path.resolve("dist/client"),
	() => path.resolve("dist"),
);
const screenshots = path.resolve("docs/screenshots/seamless-games");
const gamesEnabled = process.env.SQUARE_GAMES_ENABLED === "true";
await fs.mkdir(screenshots, { recursive: true });

const site = "https://northward.zone";
const gamesOrigin = "https://games.northward.zone";
const square = `${site}/square/`;
const launch = `${site}/games/launch/`;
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
const gameLink = (id) =>
	`${launch}?game=${id}${id === "hockey" ? "&match=1" : ""}`;
const gameRoot = (id) => `${gamesOrigin}/${id}/`;
const mime = (file) =>
	({
		".js": "application/javascript",
		".mjs": "application/javascript",
		".css": "text/css",
		".svg": "image/svg+xml",
		".png": "image/png",
		".woff2": "font/woff2",
	})[path.extname(file)] ?? "text/html";

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
await page.clock.install();
const errors = [],
	methods = [];
const fixture = (uid) => `fixture-access-${uid}`;
let game = games[0],
	uid = "42",
	mode = "app",
	fault = "",
	loads = 0;
let session = null;
function checkLeak(text) {
	if (/fixture-access-|nw_code=|nw_state=|\/games\/session\/code/.test(text))
		errors.push("发现主凭据外泄或旧登录码请求");
}
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => checkLeak(message.text()));
page.on("framenavigated", (frame) => checkLeak(frame.url()));
await context.routeWebSocket("**/*", (socket) => {
	// 身份初始化不应主动建联，禁止意外连到生产 WebSocket。
	errors.push("登录过程中意外创建 WebSocket");
	return socket.close();
});

function inject(accessToken) {
	return page.evaluate((value) => {
		window.northwardAuth = { accessToken: value };
		window.dispatchEvent(
			new CustomEvent("northwardAuthChanged", { detail: window.northwardAuth }),
		);
	}, accessToken);
}

// 只模拟两个游戏的会话端点。GET 必须由浏览器实际带回有效 Cookie 才能取到身份。
async function handleSession(route, headers) {
	const method = route.request().method();
	const cors = {
		"Access-Control-Allow-Origin": site,
		"Access-Control-Allow-Credentials": "true",
		"Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
		"Access-Control-Allow-Headers": "Authorization, Content-Type",
	};
	if (method === "OPTIONS")
		return route.fulfill({ status: 204, headers: cors });
	methods.push(method);
	const authCookie = `nw_${game.id.replaceAll("-", "_")}`;
	const cookiePath = game.id === "hockey" ? "/" : "/perfect-match/";
	const cookie = (value, age) =>
		`${authCookie}=${value}; Path=${cookiePath}; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
	if (method === "GET") {
		const cookies = headers.cookie?.split(/;\s*/) ?? [];
		const user =
			session && cookies.includes(`${authCookie}=${session.value}`)
				? session.user
				: null;
		return route.fulfill({
			status: fault === "read" ? 503 : 200,
			json: {
				enabled: true,
				user,
				tag: user
					? fault === "wrong-tag"
						? "b".repeat(16)
						: session.tag
					: undefined,
			},
		});
	}
	assert.equal(headers.origin, site);
	assert.ok(["POST", "DELETE"].includes(method));
	let status = 200;
	session = null;
	if (method === "POST") {
		assert.equal(headers.authorization, `Bearer ${fixture(uid)}`);
		if (fault === "switch") await inject(fixture("99"));
		if (fault === "expired") status = 401;
		if (fault === "unavailable") status = 503;
		if (status === 200) {
			const value = randomBytes(32).toString("hex");
			session = {
				value,
				tag: createHash("sha256").update(value).digest("hex").slice(0, 16),
				user: { uid, nickname: `玩家${uid}` },
			};
		}
	}
	return route.fulfill({
		status,
		headers: {
			...cors,
			"Set-Cookie":
				session && fault !== "lost-cookie"
					? cookie(session.value, 28800)
					: cookie("", 0),
		},
		json: { enabled: true, user: session?.user ?? null, tag: session?.tag },
	});
}

await context.route("**/*", async (route) => {
	const request = route.request(),
		url = new URL(request.url());
	const { authorization, ...headers } = await request.allHeaders();
	checkLeak(JSON.stringify([url.href, headers, request.postData()]));
	const sessionUrl = `${gameRoot(game.id)}northward/session`;
	if (url.href !== sessionUrl || request.method() !== "POST")
		assert.equal(authorization, undefined, "仅游戏会话 POST 可以接收主凭据");
	if (url.href === sessionUrl)
		return handleSession(route, { ...headers, authorization });
	if (url.origin === gamesOrigin) {
		if (url.pathname === `/${game.id}/enter.html`)
			return route.fulfill({
				contentType: "text/html",
				body: await fs.readFile(path.join(root, game.repo, game.entry)),
			});
		const script = [game.script, game.identity, "src/deployment.js"].find(
			(file) => url.pathname === `/${game.id}/${file}`,
		);
		if (script)
			return route.fulfill({
				contentType: mime(script),
				body: await fs.readFile(path.join(root, game.repo, game.base, script)),
			});
		assert.equal(url.pathname, `/${game.id}/`);
		loads++;
		return route.fulfill({
			contentType: "text/html",
			body: `<!doctype html><html><body>
			<script type="module" src="./${game.identity}"></script>
			<script type="module">import { northwardUser } from './${game.identity}';
			document.body.dataset.user = northwardUser?.uid || 'guest';</script></body></html>`,
		});
	}
	if (url.origin !== site)
		return route.fulfill({ status: 404, body: "blocked external resource" });
	const file = path.join(
		dist,
		url.pathname,
		url.pathname.endsWith("/") ? "index.html" : "",
	);
	let body = await fs.readFile(file).catch(() => null);
	if (!body) return route.fulfill({ status: 404, body: "not found" });
	if (url.pathname === "/games/launch/" && mode !== "browser") {
		const init =
			mode === "pending"
				? "window.northwardTheme={}"
				: `window.northwardAuth=${JSON.stringify({ accessToken: uid ? fixture(uid) : null })}`;
		body = body.toString().replace("<head>", `<head><script>${init}</script>`);
	}
	return route.fulfill({ contentType: mime(file), body });
});

const retry = page.locator("#retry");
const open = (url) => {
	methods.length = 0;
	return page.goto(url, { waitUntil: "commit" });
};
async function ready(expected, calls) {
	await page.locator("body[data-user]").waitFor({ state: "attached" });
	assert.deepEqual(methods, calls);
	assert.equal(await page.getAttribute("body", "data-user"), expected);
	const url = new URL(page.url());
	assert.equal(url.origin + url.pathname, gameRoot(game.id));
	assert.equal(url.hash, "");
	assert.equal(await page.evaluate(() => window.northwardAuth), undefined);
	checkLeak(
		await page.evaluate(() =>
			JSON.stringify([
				localStorage,
				sessionStorage,
				document.cookie,
				document.body.innerText,
			]),
		),
	);
	assert.deepEqual(errors, []);
}

async function checkGame() {
	const entry = gameLink(game.id),
		base = gameRoot(game.id);
	await context.clearCookies();
	session = null;
	uid = "42";
	const before = loads;
	if (gamesEnabled) {
		await open(square);
		const link = page.locator(
			`a[aria-labelledby="${game.id}-title ${game.id}-play"]`,
		);
		assert.equal(new URL(await link.getAttribute("href"), site).href, entry);
		await link.click();
	} else await open(entry);
	await ready(uid, ["POST", "GET"]);
	assert.equal(loads, before + 1);
	assert.equal(
		new URL(page.url()).searchParams.get("match"),
		game.id === "hockey" ? "1" : null,
	);
	if (gamesEnabled) {
		await page.goBack();
		assert.equal(page.url(), square);
	}

	uid = "43";
	await open(
		`${base}enter.html?northward=1${game.id === "hockey" ? "&match=1" : ""}`,
	);
	await ready(uid, ["POST", "GET"]);
	await open(`${base}?northward=1&room=fixture`);
	await ready(uid, ["POST", "GET"]);
	assert.equal(new URL(page.url()).searchParams.get("room"), "fixture");
	uid = null;
	await open(entry);
	await ready("guest", ["DELETE", "GET"]);
	assert.equal(session, null);
	mode = "browser";
	await open(entry);
	await ready("guest", ["DELETE", "GET"]);

	// 仅在官网顶层模拟延迟注入和超时，时钟快进不会跳过超时分支。
	mode = "pending";
	uid = "44";
	await open(entry);
	await page.waitForLoadState("load");
	assert.deepEqual(methods, []);
	await inject(fixture(uid));
	await ready(uid, ["POST", "GET"]);
	await open(entry);
	await page.waitForLoadState("load");
	await page.clock.fastForward(46000);
	await retry.waitFor();
	assert.deepEqual(methods, []);
	mode = "app";
	await retry.click();
	await ready(uid, ["POST", "GET"]);

	for (fault of ["expired", "unavailable", "switch"]) {
		const previous = loads;
		await open(entry);
		await retry.waitFor();
		assert.equal(loads, previous);
		assert.equal(session, null);
		assert.ok(methods.includes("POST"));
		if (fault === "expired") await page.getByText(/登录已过期/).waitFor();
		if (fault === "switch") assert.equal(methods.at(-1), "DELETE");
	}
	for (fault of ["lost-cookie", "wrong-tag", "read"]) {
		await open(entry);
		await page.locator('[role="alert"], #retry:visible').first().waitFor();
		assert.equal(await page.getAttribute("body", "data-user"), null);
		assert.deepEqual(methods.slice(0, 2), ["POST", "GET"]);
	}
	fault = "";
	for (const target of ["constructor", "https://example.test/"]) {
		await open(`${launch}?game=${encodeURIComponent(target)}`);
		await retry.waitFor();
		assert.deepEqual(methods, []);
	}
	await open(entry);
	await ready(uid, ["POST", "GET"]);
	console.log(
		`PASS ${game.id} 登录与换号、游客清理、旧入口、延迟注入与超时、失效与 Cookie 丢失阻断`,
	);
}

try {
	for (game of games) await checkGame();
	await page.setViewportSize({ width: 1440, height: 1000 });
	await open(square);
	await page.getByRole("heading", { name: "校园广场", exact: true }).waitFor();
	await page.waitForLoadState("load");
	assert.equal(
		await page.locator('a[href*="/games/launch/"]').count(),
		gamesEnabled ? 2 : 0,
	);
	assert.equal(
		await page.getByRole("heading", { name: "玩一会儿", exact: true }).count(),
		gamesEnabled ? 1 : 0,
	);
	assert.equal(await page.locator('a[href="/tools/"]').count(), 1);
	const prefix = gamesEnabled ? "square" : "square-disabled";
	await page.screenshot({
		path: path.join(screenshots, `${prefix}-desktop.png`),
		fullPage: true,
	});
	await page.setViewportSize({ width: 320, height: 850 });
	assert.equal(
		await page.evaluate(
			() => document.documentElement.scrollWidth > innerWidth,
		),
		false,
	);
	await page.screenshot({
		path: path.join(screenshots, `${prefix}-mobile.png`),
		fullPage: true,
	});
	assert.deepEqual(errors, []);
	console.log(
		`PASS 广场${gamesEnabled ? "公开两个入口" : "默认隐藏游戏入口"}、桌面与 320px 布局，截图已保存`,
	);
} finally {
	await browser.close();
}
