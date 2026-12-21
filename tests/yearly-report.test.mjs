import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
	connectionBreakdown,
	periodVisualFor,
	portraitFor,
	safeImageUrl,
	studyHoursText,
	yearCoveragePercent,
} from "../src/features/yearly-report/2026/data-2026.ts";

test("年度画像映射支持全部已知画像代码并回退到默认画像", () => {
	const scholar = portraitFor("SCHOLAR");
	assert.equal(scholar.name, "课表航行家");
	assert.ok(scholar.accent.startsWith("#"));
	assert.equal(portraitFor("UNKNOWN_CODE").code, "BALANCED");
	assert.equal(portraitFor(undefined).code, "BALANCED");
});

test("常驻时段视觉配置覆盖全时段并正确区分日落月相", () => {
	assert.equal(periodVisualFor("上午").id, "morning");
	assert.equal(periodVisualFor("上午").isMoon, false);
	assert.equal(periodVisualFor("晚上").id, "night");
	assert.equal(periodVisualFor("晚上").isMoon, true);
	assert.equal(periodVisualFor("晚上").slotIndex, 4);
	assert.equal(periodVisualFor(undefined).id, "any");
});

test("互联细分指标仅保留大于零的维度", () => {
	const items = connectionBreakdown({
		replyReceivedCount: 20,
		connectedUserCount: 30,
		likeConnectedUserCount: 15,
		commentConnectedUserCount: 0,
		replyConnectedUserCount: 8,
		followConnectedUserCount: undefined,
		messageConnectedUserCount: 3,
	});
	assert.deepEqual(
		items.map((item) => [item.key, item.count]),
		[
			["like", 15],
			["reply", 8],
			["message", 3],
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

test("年度回顾页面加载 ThemeScript 以正确识别 App 内嵌环境与原生交互", () => {
	const page = readFileSync(
		new URL("../src/pages/2026-yearly-report.astro", import.meta.url),
		"utf8",
	);
	assert.match(page, /<ThemeScript\s*\/>/);
});
