import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EMOJI_MAP } from "../src/features/share/emojis.ts";
import {
	CHATROOM_REPORT_REASON_OPTIONS,
	MAX_REPORT_REASON_LENGTH,
	buildPublicRoomReportPayload,
	canReportChatRoomMessage,
	computeReportDialogViewport,
} from "../src/features/chatroom/report.ts";
import {
	formatLocalIsoDate,
	formatPreviewUnreadBadge,
	formatQuotePreviewText,
	getMessageRenderKey,
	mergeMessagesAscending,
	normalizeServerMessage,
} from "../src/features/chatroom/storage.ts";
import {
	VIRTUALIZE_THRESHOLD,
	computeChatWindow,
	computeMessageCenterDistanceFromBottom,
} from "../src/features/chatroom/virtualWindow.ts";

const makeMsg = (overrides = {}) => ({
	messageId: "2000000000000000001",
	conversationId: 100,
	senderId: 1,
	senderNickname: "测试同学",
	senderAvatar: null,
	type: "text",
	content: "hello",
	clientMsgId: null,
	status: 1,
	recalled: false,
	createTime: "2026-12-22T16:25:00",
	mine: false,
	...overrides,
});

test("optimistic message stays pinned after server messages even when its timestamp string is earlier (UTC vs UTC+8)", () => {
	const history = [
		makeMsg({
			messageId: "2000000000000000001",
			createTime: "2026-12-22T16:25:00",
		}),
		makeMsg({
			messageId: "2000000000000000002",
			createTime: "2026-12-22T16:26:00",
		}),
		makeMsg({
			messageId: "2000000000000000003",
			createTime: "2026-12-22T16:27:00",
		}),
	];
	const optimistic = makeMsg({
		messageId: "local-uuid-1",
		clientMsgId: "uuid-1",
		// 故意构造一个比历史记录早 8 小时的 UTC 字符串，模拟客户端时钟偏差或时区差异
		createTime: "2026-12-22T08:27:30.000Z",
		mine: true,
		localState: "sending",
	});

	const afterSend = mergeMessagesAscending(history, [optimistic]);
	assert.deepEqual(
		afterSend.map((m) => m.messageId),
		[
			"2000000000000000001",
			"2000000000000000002",
			"2000000000000000003",
			"local-uuid-1",
		],
	);

	// 服务端确认后原地替换，顺序完全不变
	const confirmed = makeMsg({
		messageId: "2000000000000000004",
		clientMsgId: "uuid-1",
		createTime: "2026-12-22T16:27:30",
		mine: true,
	});
	const afterConfirm = mergeMessagesAscending(afterSend, [confirmed]);
	assert.deepEqual(
		afterConfirm.map((m) => m.messageId),
		[
			"2000000000000000001",
			"2000000000000000002",
			"2000000000000000003",
			"2000000000000000004",
		],
	);
});

test("multiple rapid optimistic messages preserve exact send order", () => {
	const history = [makeMsg({ messageId: "2000000000000000001" })];
	const first = makeMsg({
		messageId: "local-1",
		clientMsgId: "c-1",
		createTime: "2026-12-22T16:27:30",
		mine: true,
		localState: "sending",
	});
	const second = makeMsg({
		messageId: "local-2",
		clientMsgId: "c-2",
		createTime: "2026-12-22T16:27:30",
		mine: true,
		localState: "sending",
	});

	const merged = mergeMessagesAscending(
		mergeMessagesAscending(history, [first]),
		[second],
	);
	assert.deepEqual(
		merged.map((m) => m.messageId),
		["2000000000000000001", "local-1", "local-2"],
	);
});

test("render key stays identical between optimistic and server-confirmed message", () => {
	const optimisticKey = getMessageRenderKey({
		messageId: "local-abc",
		clientMsgId: "abc",
	});
	const confirmedKey = getMessageRenderKey({
		messageId: "2000000000000000099",
		clientMsgId: "abc",
	});
	assert.equal(optimisticKey, "c-abc");
	assert.equal(confirmedKey, optimisticKey);

	// 无 clientMsgId 的官方/历史消息退回使用服务端 messageId
	assert.equal(
		getMessageRenderKey({
			messageId: "2000000000000000100",
			clientMsgId: null,
		}),
		"m-2000000000000000100",
	);
});

test("formatLocalIsoDate formats local time as YYYY-MM-DDTHH:mm:ss", () => {
	const sample = new Date(2026, 11, 22, 9, 5, 7);
	assert.equal(formatLocalIsoDate(sample), "2026-12-22T09:05:07");
});

test("mergeMessagesAscending returns identical array reference when WS echoes unchanged message", () => {
	const confirmed = makeMsg({
		messageId: "2000000000000000010",
		clientMsgId: "echo-1",
		content: "丝滑发送",
		mine: true,
	});
	const existing = [confirmed];
	const afterEcho = mergeMessagesAscending(existing, [{ ...confirmed }]);
	assert.equal(afterEcho, existing);
});

test("normalizeServerMessage normalizes 64-bit quoted replyTo messageId", () => {
	const normalized = normalizeServerMessage(
		makeMsg({
			messageId: "2000000000000000020",
			replyTo: {
				messageId: "2000000000000000011",
				senderId: 2,
				senderNickname: "同学B",
				type: "text",
				content: "原消息",
				recalled: false,
			},
		}),
	);
	assert.equal(normalized.replyTo?.messageId, "2000000000000000011");
	assert.equal(normalized.replyTo?.senderNickname, "同学B");
});

test("formatPreviewUnreadBadge formats exact count, 99+, first-visit fallback, and read state", () => {
	const last = makeMsg({ messageId: "2000000000000000500" });
	assert.equal(formatPreviewUnreadBadge(null, ""), null);
	assert.equal(
		formatPreviewUnreadBadge({ lastMessage: null, unreadCount: 0 }, ""),
		null,
	);
	assert.equal(
		formatPreviewUnreadBadge({ lastMessage: last, unreadCount: 0 }, ""),
		"[新消息]",
	);
	assert.equal(
		formatPreviewUnreadBadge(
			{ lastMessage: last, unreadCount: 0 },
			"2000000000000000500",
		),
		null,
	);
	assert.equal(
		formatPreviewUnreadBadge(
			{ lastMessage: last, unreadCount: 7 },
			"2000000000000000490",
		),
		"[7条新消息]",
	);
	assert.equal(
		formatPreviewUnreadBadge(
			{ lastMessage: last, unreadCount: 99 },
			"2000000000000000400",
		),
		"[99条新消息]",
	);
	assert.equal(
		formatPreviewUnreadBadge(
			{ lastMessage: last, unreadCount: 100 },
			"2000000000000000100",
		),
		"[99+条新消息]",
	);
	assert.equal(
		formatPreviewUnreadBadge(
			{ lastMessage: last, unreadCount: undefined },
			"2000000000000000400",
		),
		"[新消息]",
	);
});

test("computeChatWindow renders all rows without spacers below threshold", () => {
	const list = Array.from({ length: VIRTUALIZE_THRESHOLD }, (_, i) =>
		makeMsg({ messageId: String(2000000000000000000n + BigInt(i + 1)) }),
	);
	const flags = list.map((_, i) => i === 0);
	const win = computeChatWindow({
		messages: list,
		timeHeaderFlags: flags,
		heightCache: new Map(),
		distanceToBottom: 0,
		viewportHeight: 700,
	});
	assert.equal(win.startIndex, 0);
	assert.equal(win.endIndex, VIRTUALIZE_THRESHOLD - 1);
	assert.equal(win.topSpacerHeight, 0);
	assert.equal(win.bottomSpacerHeight, 0);
});

test("computeChatWindow locks bottom anchor near tail and collapses offscreen rows on long history", () => {
	const list = Array.from({ length: 240 }, (_, i) =>
		makeMsg({ messageId: String(2000000000000000000n + BigInt(i + 1)) }),
	);
	const flags = list.map((_, i) => i % 20 === 0);
	const heights = new Map(list.map((m, i) => [getMessageRenderKey(m, i), 80]));

	// 底部阅读态：endIndex 强制锁定在尾条，bottomSpacerHeight === 0，上方旧消息折叠进 topSpacerHeight
	const atBottom = computeChatWindow({
		messages: list,
		timeHeaderFlags: flags,
		heightCache: heights,
		distanceToBottom: 0,
		viewportHeight: 700,
	});
	assert.equal(atBottom.endIndex, 239);
	assert.equal(atBottom.bottomSpacerHeight, 0);
	assert.ok(atBottom.startIndex > 180);
	assert.equal(atBottom.topSpacerHeight, atBottom.startIndex * 80);

	// 向上翻看中部历史：两端均卸载屏幕外节点，DOM 窗口恒定紧凑
	const inMiddle = computeChatWindow({
		messages: list,
		timeHeaderFlags: flags,
		heightCache: heights,
		distanceToBottom: 8000,
		viewportHeight: 700,
	});
	assert.ok(inMiddle.startIndex > 50);
	assert.ok(inMiddle.endIndex < 190);
	assert.ok(inMiddle.topSpacerHeight > 0);
	assert.ok(inMiddle.bottomSpacerHeight > 0);
	assert.equal(
		inMiddle.topSpacerHeight +
			(inMiddle.endIndex - inMiddle.startIndex + 1) * 80 +
			inMiddle.bottomSpacerHeight,
		240 * 80,
	);

	// 顶部前置少量更早历史（如 2 条）后，不得复用旧下标滞回，bottomSpacerHeight 必须精确不变
	const prepended = [
		makeMsg({ messageId: "1999999999999999998" }),
		makeMsg({ messageId: "1999999999999999999" }),
		...list,
	];
	const prependedFlags = [true, false, ...flags];
	const afterPrepend = computeChatWindow({
		messages: prepended,
		timeHeaderFlags: prependedFlags,
		heightCache: heights,
		distanceToBottom: 8000,
		viewportHeight: 700,
		prevRange: {
			startIndex: inMiddle.startIndex,
			endIndex: inMiddle.endIndex,
			len: list.length,
		},
	});
	assert.equal(afterPrepend.bottomSpacerHeight, inMiddle.bottomSpacerHeight);
	assert.equal(afterPrepend.endIndex, inMiddle.endIndex + 2);
	assert.equal(afterPrepend.startIndex, inMiddle.startIndex + 2);

	// 引用跳转至较早消息时强制覆盖 pinnedIndex 并精准计算距底偏移
	const jumped = computeChatWindow({
		messages: list,
		timeHeaderFlags: flags,
		heightCache: heights,
		distanceToBottom: 0,
		viewportHeight: 700,
		pinnedIndex: 30,
	});
	assert.ok(jumped.startIndex <= 30 && jumped.endIndex >= 30);
	const centerDist = computeMessageCenterDistanceFromBottom(
		list,
		flags,
		heights,
		30,
		700,
	);
	assert.equal(centerDist, (239 - 30) * 80 + 40 - 350);
});

test("emoji sprite sheet asset exists as valid WebP matching EMOJI_MAP", () => {
	const spriteUrl = new URL(
		"../public/emojis/emoji_sprite.webp",
		import.meta.url,
	);
	const buf = readFileSync(spriteUrl);
	assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF");
	assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP");
	assert.equal(Object.keys(EMOJI_MAP).length, 49);
});

test("canReportChatRoomMessage allows only confirmed, non-recalled messages from other users", () => {
	assert.equal(canReportChatRoomMessage(makeMsg()), true);
	assert.equal(canReportChatRoomMessage(makeMsg({ mine: true })), false);
	assert.equal(canReportChatRoomMessage(makeMsg({ recalled: true })), false);
	assert.equal(
		canReportChatRoomMessage(makeMsg({ localState: "sending" })),
		false,
	);
	assert.equal(
		canReportChatRoomMessage(makeMsg({ messageId: "local-123" })),
		false,
	);
});

test("buildPublicRoomReportPayload preserves 64-bit snowflake target_id as string and validates inputs", () => {
	const snowflakeId = "1901234567890123456";
	assert.deepEqual(
		buildPublicRoomReportPayload(snowflakeId, "spam", "  刷屏广告  "),
		{
			target_id: snowflakeId,
			target_type: "public_room_message",
			reason_type: "spam",
			reason: "刷屏广告",
		},
	);
	assert.deepEqual(buildPublicRoomReportPayload(snowflakeId, "ad", "   "), {
		target_id: snowflakeId,
		target_type: "public_room_message",
		reason_type: "ad",
	});
	assert.equal(CHATROOM_REPORT_REASON_OPTIONS.length, 10);
	assert.throws(() => buildPublicRoomReportPayload("local-1", "spam"));
	assert.throws(() =>
		buildPublicRoomReportPayload(
			snowflakeId,
			"spam",
			"长".repeat(MAX_REPORT_REASON_LENGTH + 1),
		),
	);
});

test("computeReportDialogViewport reserves host keyboard inset and visualViewport height", () => {
	assert.deepEqual(
		computeReportDialogViewport({
			innerHeight: 844,
			usesHostKeyboardInset: true,
			hostKeyboardInset: 310,
		}),
		{ top: 0, height: 534, keyboardOpen: true },
	);
	assert.deepEqual(
		computeReportDialogViewport({
			innerHeight: 844,
			usesHostKeyboardInset: true,
			hostKeyboardInset: 0,
		}),
		{ top: 0, height: 844, keyboardOpen: false },
	);
	assert.deepEqual(
		computeReportDialogViewport({
			innerHeight: 844,
			usesHostKeyboardInset: false,
			hostKeyboardInset: 0,
			visualViewportHeight: 500,
			visualViewportOffsetTop: 24,
		}),
		{ top: 24, height: 500, keyboardOpen: true },
	);
});

test("formatQuotePreviewText collapses multiline breaks into single spaces for compact previews", () => {
	assert.equal(formatQuotePreviewText(""), "");
	assert.equal(
		formatQuotePreviewText("第一行\n\n\n第二行\r\n  第三行  "),
		"第一行 第二行 第三行",
	);
	assert.equal(
		formatQuotePreviewText("https://example.com/" + "a".repeat(200)),
		"https://example.com/" + "a".repeat(200),
	);
});

test("MessageRow constrains image bubbles on the outer flex item instead of percentage min() on img", () => {
	const source = readFileSync(
		new URL("../src/features/chatroom/MessageRow.tsx", import.meta.url),
		"utf8",
	);
	assert.equal(
		source.includes("max-w-[min(230px,100%)]"),
		false,
		"avoid percentage min() inside shrink-to-fit button/flex item which causes trailing blank space",
	);
	assert.equal(source.includes("max-w-[min(280px,100%)]"), false);
	assert.match(source, /max-w-\[230px\]\s+sm:max-w-\[280px\]/);
	assert.match(source, /alt="聊天室图片"[\s\S]*?max-w-full/);
});
