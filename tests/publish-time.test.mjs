import assert from "node:assert/strict";
import { test } from "node:test";
import {
	formatPublishTime,
	parsePublishTime,
} from "../src/components/ui/publish-time.ts";

test("时间显示沿用客户端的相对时间与日历日期边界", () => {
	const now = new Date(2026, 11, 8, 15, 30);
	const ago = (seconds) => new Date(now.getTime() - seconds * 1000);
	for (const [seconds, expected] of [
		[0, "刚刚"],
		[1, "刚刚"],
		[2, "2秒前"],
		[59, "59秒前"],
		[60, "1分钟前"],
		[3599, "59分钟前"],
		[3600, "1小时前"],
		[86399, "23小时前"],
	]) {
		assert.equal(formatPublishTime(ago(seconds), now), expected);
	}
	assert.equal(
		formatPublishTime(new Date(2026, 11, 7, 14, 0), now),
		"昨天 14:00",
	);
	assert.equal(formatPublishTime(new Date(2026, 11, 6, 14, 0), now), "2天前");
	assert.equal(formatPublishTime(new Date(2026, 11, 1, 14, 0), now), "12-01");
	assert.equal(
		formatPublishTime(new Date(2025, 11, 1, 14, 0), now),
		"2025-12-01",
	);
});
test("时间支持秒和毫秒时间戳、API 日期字符串及空值", () => {
	const timestamp = 1796700000000;
	assert.equal(parsePublishTime(timestamp).getTime(), timestamp);
	assert.equal(parsePublishTime(String(timestamp / 1000)).getTime(), timestamp);
	assert.equal(parsePublishTime("2026-12-08 15:30:00").getHours(), 15);
	for (const value of [null, undefined, "", "invalid"])
		assert.equal(formatPublishTime(value), "");
});
