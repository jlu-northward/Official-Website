import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
	connectionBreakdown,
	decodeOnlineDateBitmap,
	periodVisualFor,
	portraitIntro,
	formatRegistrationDate,
	latestActiveHourLabel,
	latestActiveHourReflection,
	latestActiveMoment,
	registrationDays,
	DEV_PREVIEW_DATA,
	portraitFor,
	safeImageUrl,
	studyHoursText,
	weekdayName,
	weekdayReflection,
	yearCoveragePercent,
} from "../src/features/yearly-report/2026/data-2026.ts";

test("年度在线日期 bitmap 按年初 bit 顺序解码", () => {
	assert.deepEqual(decodeOnlineDateBitmap("BQ==", 4), [
		true,
		false,
		true,
		false,
	]);
	assert.deepEqual(decodeOnlineDateBitmap("", 4), [false, false, false, false]);
});

test("年度画像映射支持全部已知画像代码并回退到默认画像", () => {
	const scholar = portraitFor("OWL");
	assert.equal(scholar.name, "课表猫头鹰");
	assert.ok(scholar.accent.startsWith("#"));
	assert.deepEqual(
		["OWL", "SWAN", "PIGEON", "FROG", "SQUIRREL", "CAT"].map(
			(code) => portraitFor(code).code,
		),
		["OWL", "SWAN", "PIGEON", "FROG", "SQUIRREL", "CAT"],
	);
	assert.equal(portraitFor("UNKNOWN_CODE").code, "FROG");
	assert.equal(portraitFor(undefined).code, "FROG");
	assert.equal(portraitFor("VOICE").code, "FROG");
	assert.equal(portraitFor("CHRONICLER").code, "PIGEON");
});

test("六种画像按实际行为介绍，百分比缺失时省略比较", () => {
	const samples = {
		OWL: "你的课表里有 440 小时的课程",
		SWAN: "你在向北上和 128 位同学有了交集",
		PIGEON: "你在向北上公开发帖 14 篇",
		FROG: "你在向北上写下了 64 条评论",
		SQUIRREL: "你在向北上留下了 19 次评分",
		CAT: "你有 186 天来向北看了看",
	};
	for (const [code, action] of Object.entries(samples)) {
		const report = {
			...DEV_PREVIEW_DATA.report,
			portrait: { code, exceededUserPercentage: 82 },
		};
		assert.equal(
			portraitIntro(portraitFor(code, report)).replaceAll("\n", ""),
			`今年，${action}，超过了 82.00% 的同学。你的年度画像是：`,
		);
	}
	const legacy = {
		...DEV_PREVIEW_DATA.report,
		portrait: { code: "CHRONICLER" },
	};
	assert.equal(
		portraitIntro(portraitFor("CHRONICLER", legacy)),
		"今年，你在向北上\n公开发帖 14 篇。\n你的年度画像是：",
	);
});

test("所选画像指标为零时使用不虚构行为的留白文案", () => {
	const portrait = portraitFor("FROG", {
		study: { totalClassMinutes: 0 },
		connection: { connectedUserCount: 0 },
		creation: { postCount: 0, commentCount: 0, rateCount: 0 },
		footprint: { activeDays: 0 },
	});
	assert.equal(portrait.code, "FROG");
	assert.match(portrait.body, /还没有留下/);
	assert.doesNotMatch(portraitIntro(portrait), /超过|0 条|undefined/);
});

test("校园动物徽章使用独立画面，网页支持减少动态效果，海报只导出静帧", async (t) => {
	const { createServer } = await import("vite");
	const server = await createServer({
		configFile: false,
		server: { middlewareMode: true, watch: null, hmr: false, ws: false },
	});
	t.after(() => server.close());
	const { renderPortraitArtworkDataUrl, portraitArtworkSvg } =
		await server.ssrLoadModule(
			"/src/features/yearly-report/2026/PortraitArtwork.tsx",
		);
	const scenes = Object.entries({
		OWL: "owl",
		SWAN: "swans",
		PIGEON: "pigeon",
		FROG: "frog",
		SQUIRREL: "squirrel",
		CAT: "cat",
	}).map(([code, animal]) => {
		const svg = decodeURIComponent(
			renderPortraitArtworkDataUrl(code, 600, 720).split(",")[1],
		);
		assert.match(svg, /width="600"/);
		assert.ok(svg.includes(`class="animal-${animal}"`));
		assert.match(svg, /viewBox="0 0 300 300"/);
		assert.doesNotMatch(
			svg,
			/<style|<animate|animation:/,
			"海报静帧不包含动画",
		);
		const live = portraitArtworkSvg(code, 600, 720, true);
		assert.match(live, /prefers-reduced-motion/);
		assert.equal(
			live
				.replace(/<style>[\s\S]*?<\/style>/, "")
				.replace("yr-badge-live", "yr-badge"),
			svg,
		);
		return svg;
	});
	assert.equal(new Set(scenes).size, 6);
	assert.equal(
		portraitArtworkSvg('invalid" onload="alert(1)', 600, 720),
		portraitArtworkSvg("FROG", 600, 720),
	);
});

test("常驻时段视觉配置覆盖全时段并正确区分日落月相", () => {
	assert.equal(periodVisualFor("上午").id, "morning");
	assert.equal(periodVisualFor("上午").isMoon, false);
	assert.equal(periodVisualFor("晚上").id, "night");
	assert.equal(periodVisualFor("晚上").isMoon, true);
	assert.equal(periodVisualFor("晚上").slotIndex, 4);
	assert.equal(periodVisualFor(undefined).id, "any");
});

test("互联指标归并为四类并保留零值星团", () => {
	const items = connectionBreakdown({
		replyReceivedCount: 20,
		connectedUserCount: 30,
		likeConnectedUserCount: 15,
		favoriteConnectedUserCount: 6,
		commentConnectedUserCount: 0,
		replyConnectedUserCount: 8,
		followConnectedUserCount: undefined,
		messageConnectedUserCount: 3,
	});
	assert.deepEqual(
		items.map((item) => [item.key, item.count]),
		[
			["resonance", 21],
			["echo", 8],
			["companion", 0],
			["whisper", 3],
		],
	);
});

test("年度覆盖率、课时小时与安全图片地址边界处理正确", () => {
	assert.equal(yearCoveragePercent(0, 2026), 0);
	assert.equal(yearCoveragePercent(365, 2026), 100);
	assert.equal(yearCoveragePercent(400, 2026), 100);
	assert.equal(studyHoursText(90), "1.5");
	assert.equal(studyHoursText(-10), "0.0");
	assert.equal(
		safeImageUrl("https://cdn.northward.zone/a.png"),
		"https://cdn.northward.zone/a.png",
	);
	assert.equal(safeImageUrl("/avatars/default.png"), "/avatars/default.png");
	assert.equal(safeImageUrl("javascript:alert(1)"), "");
});

test("序章在本地根据注册日期和年度截止日计算相处天数", () => {
	assert.equal(formatRegistrationDate("2024-09-01"), "2024年9月1日");
	assert.equal(
		registrationDays("2024-09-01", "2027-01-01T00:00:00+08:00[Asia/Shanghai]"),
		851,
	);
	assert.equal(registrationDays("2024-09-01", null), null);
});

test("星期数字映射为页面文案", () => {
	assert.equal(weekdayName(5), "周五");
	assert.equal(weekdayName(7), "周日");
	assert.equal(weekdayName(0), "");
	assert.equal(weekdayReflection(5), "翻过这一年的日历，周五常常见到你。");
});

test("夜间活跃小时按自然时间显示并生成回顾语", () => {
	assert.equal(latestActiveHourLabel(4), "凌晨4点多");
	assert.equal(latestActiveHourLabel(23), "晚上11点多");
	assert.equal(latestActiveMoment(325, 4), "2026年11月21日凌晨4点多");
	assert.match(latestActiveHourReflection(4), /天还没亮/);
	assert.doesNotMatch(latestActiveHourReflection(4), /。/);
});

test("年度回顾页面加载 ThemeScript 以正确识别 App 内嵌环境与原生交互", () => {
	const page = readFileSync(
		new URL("../src/pages/2026-yearly-report.astro", import.meta.url),
		"utf8",
	);
	assert.match(page, /<ThemeScript\s*\/>/);
});

test("评论获赞合计包含评分评论，只显示合计并正确处理零值", async (t) => {
	const { createServer } = await import("vite");
	const { createElement } = await import("react");
	const { renderToStaticMarkup } = await import("react-dom/server");
	const server = await createServer({
		configFile: false,
		server: { middlewareMode: true, watch: null, hmr: false, ws: false },
		esbuild: { jsx: "automatic" },
	});
	t.after(() => server.close());
	const { EchoActivityRings } = await server.ssrLoadModule(
		"/src/features/yearly-report/2026/components.tsx",
	);
	const html = renderToStaticMarkup(
		createElement(EchoActivityRings, {
			comments: 3,
			likes: 4,
			replies: 5,
			rateLikes: 6,
			active: false,
		}),
	);
	const text = html.replace(/<[^>]*>/g, "");
	assert.match(text, /18总回响/);
	assert.match(text, /留下评论3条/);
	assert.match(text, /收到回复5次/);
	assert.doesNotMatch(text, /参与评分/);
	assert.match(text, /收到评论点赞10次/);
	assert.doesNotMatch(text, /社区评论获赞|评分评论获赞/);
	const empty = renderToStaticMarkup(
		createElement(EchoActivityRings, {
			comments: 0,
			likes: 0,
			replies: 0,
			rateLikes: 0,
			active: false,
		}),
	).replace(/<[^>]*>/g, "");
	assert.match(empty, /0总回响/);
	assert.match(empty, /收到评论点赞0次/);
});

test("交集星图始终展示四类星团，人数映射有上下限的星点", async (t) => {
	const { createServer } = await import("vite");
	const { createElement } = await import("react");
	const { renderToStaticMarkup } = await import("react-dom/server");
	const server = await createServer({
		configFile: false,
		server: { middlewareMode: true, watch: null, hmr: false, ws: false },
		esbuild: { jsx: "automatic" },
	});
	t.after(() => server.close());
	const { ConstellationVisual } = await server.ssrLoadModule(
		"/src/features/yearly-report/2026/components.tsx",
	);
	const render = (count, connections) =>
		renderToStaticMarkup(
			createElement(ConstellationVisual, { count, connections, active: false }),
		);
	const connections = [
		{ key: "resonance", label: "共鸣", count: 3 },
		{ key: "echo", label: "回响", count: 2 },
		{ key: "companion", label: "相伴", count: 0 },
		{ key: "whisper", label: "私语", count: 0 },
	];
	const html = render(4, connections);
	const starCount = (markup) =>
		(markup.match(/class="yr-orbit-star"/g) || []).length;
	assert.ok(starCount(html) >= 48);
	assert.ok(starCount(html) <= 160);
	assert.equal((html.match(/data-connection=/g) || []).length, 4);
	assert.match(html, /4<small>位<\/small>/);
	assert.match(html, /data-connection="companion" data-count="0"/);
	assert.match(html, /data-connection="whisper" data-count="0"/);
	assert.doesNotMatch(html, /NaN|Infinity/);
	assert.doesNotMatch(html, /sr-only|星点越密|每个亮点代表/);
	assert.match(html, /aria-label="这一年，向北将你跟 4 位同学联系在一起"/);
	assert.match(html, /共鸣 3/);
	assert.match(html, /相伴 0/);
	assert.equal((html.match(/class="yr-orbit-count-label"/g) || []).length, 4);
	assert.equal(render(4, connections), html);
	const withCount = (index, count) =>
		connections.map((item, itemIndex) =>
			itemIndex === index ? { ...item, count } : { ...item, count: 0 },
		);
	const one = render(1, withCount(0, 1));
	assert.equal(starCount(one), 24 * 4);
	const more = render(40, withCount(0, 40));
	assert.ok(starCount(more) > starCount(one));
	const large = render(14000, withCount(0, 14000));
	assert.equal(starCount(large), 80 + 24 * 3);
	assert.equal(
		(render(0, connections).match(/data-connection=/g) || []).length,
		4,
	);
	const breakdown = await server.ssrLoadModule(
		"/src/features/yearly-report/2026/data-2026.ts",
	);
	assert.deepEqual(
		breakdown.connectionBreakdown({
			likeConnectedUserCount: 5,
			favoriteConnectedUserCount: 2,
			commentConnectedUserCount: 3,
			replyConnectedUserCount: 2,
			followConnectedUserCount: 4,
			messageConnectedUserCount: 1,
		}),
		[
			{ key: "resonance", label: "共鸣", count: 7 },
			{ key: "echo", label: "回响", count: 5 },
			{ key: "companion", label: "相伴", count: 4 },
			{ key: "whisper", label: "私语", count: 1 },
		],
	);
});

test("海报绘制共享画像文案和完整品牌栏", async (t) => {
	const { createServer } = await import("vite");
	const server = await createServer({
		configFile: false,
		plugins: [
			{
				name: "portrait-artwork-test-renderer",
				transform(_, id) {
					if (id.endsWith("/PortraitArtwork.tsx"))
						return `export function renderPortraitArtworkDataUrl(code) {
					return "data:image/png;base64,portrait-" + code;
				}`;
				},
			},
		],
		server: { middlewareMode: true, watch: null, hmr: false, ws: false },
	});
	t.after(() => server.close());
	const { renderPortraitPosterDataUrl } = await server.ssrLoadModule(
		"/src/features/yearly-report/2026/portrait-poster.ts",
	);
	const { DEV_PREVIEW_DATA } = await server.ssrLoadModule(
		"/src/features/yearly-report/2026/data-2026.ts",
	);
	const saved = {
		window: globalThis.window,
		document: globalThis.document,
		Image: globalThis.Image,
		fetch: globalThis.fetch,
	};
	t.after(() => Object.assign(globalThis, saved));
	const text = [];
	const drawn = [];
	const context = new Proxy(
		{},
		{
			get: (_, method) => {
				if (method === "measureText")
					return (value) => ({ width: value.length * 18 });
				if (
					method === "createLinearGradient" ||
					method === "createRadialGradient"
				)
					return () => ({ addColorStop() {} });
				if (method === "fillText") return (value) => text.push(value);
				if (method === "drawImage") return (image) => drawn.push(image.src);
				return () => {};
			},
		},
	);
	globalThis.window = {
		setTimeout,
		clearTimeout,
		location: { origin: "http://10.0.2.2:4321" },
	};
	globalThis.document = {
		createElement: () => ({
			getContext: () => context,
			toDataURL: (mime) => {
				assert.equal(mime, "image/png");
				return "data:image/png;base64,test";
			},
		}),
	};
	globalThis.Image = class {
		width = 160;
		height = 160;
		set src(value) {
			this.value = value;
			queueMicrotask(() => this.onload());
		}
		get src() {
			return this.value;
		}
	};

	const profile = {
		uid: 1001,
		nickname: "真实用户",
		avatar: "https://cdn.example/avatar.webp?signature=unchanged",
	};
	await renderPortraitPosterDataUrl(DEV_PREVIEW_DATA.report, profile, 2026);
	assert.ok(text.includes("向北2026年度画像"));
	assert.ok(text.includes("真实用户"));
	assert.ok(text.includes("76.00%"));
	assert.ok(text.includes("吉大信鸽"));
	assert.ok(drawn.includes(profile.avatar));
	assert.ok(
		drawn.includes(
			`data:image/png;base64,portrait-${DEV_PREVIEW_DATA.report.portrait.code}`,
		),
	);
	assert.ok(!drawn.includes("/avatars/default.png"));
	assert.ok(text.includes("向北 · 吉大校园社区"));
	assert.ok(text.includes("2026 年度回顾"));
	assert.ok(drawn.includes("/brand/logo.png"));
	assert.ok(text.includes("官网：https://northward.zone"));
	assert.ok(!text.some((value) => value.includes("求实创新")));
	const portrait = portraitFor(
		DEV_PREVIEW_DATA.report.portrait.code,
		DEV_PREVIEW_DATA.report,
	);
	for (const line of portrait.body.split("\n").filter(Boolean)) {
		assert.ok(text.includes(line), `海报应保留完整的回顾短句：${line}`);
	}
	assert.ok(
		!text.some((value) => value.includes("\n")),
		"Canvas 应按主动换行分别绘制短句",
	);
	for (const [length, expected] of [
		[40, ["甲".repeat(20), "甲".repeat(20)]],
		[41, ["甲".repeat(20), "甲".repeat(19) + "…"]],
	]) {
		text.length = 0;
		await renderPortraitPosterDataUrl(
			DEV_PREVIEW_DATA.report,
			{ ...profile, nickname: "甲".repeat(length) },
			2026,
		);
		assert.deepEqual(
			text.filter((item) => item.startsWith("甲")),
			expected,
		);
	}
});

test("CountUpNumber 进度钳制在 [0, 1]，rAF 时间早于起点时不出现负数", async (t) => {
	const { createServer } = await import("vite");
	const server = await createServer({
		configFile: false,
		server: { middlewareMode: true, watch: null, hmr: false, ws: false },
		esbuild: { jsx: "automatic" },
	});
	t.after(() => server.close());
	const { countUpProgress } = await server.ssrLoadModule(
		"/src/features/yearly-report/2026/components.tsx",
	);
	assert.equal(countUpProgress(988, 1000, 950), 0);
	assert.equal(countUpProgress(1000, 1000, 950), 0);
	assert.equal(countUpProgress(1475, 1000, 950), 0.5);
	assert.equal(countUpProgress(2500, 1000, 950), 1);
	assert.equal(countUpProgress(1000, 1000, 0), 1);
});
