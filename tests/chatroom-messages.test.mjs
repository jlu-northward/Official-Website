import assert from "node:assert/strict";
import { test } from "node:test";
import {
	formatLocalIsoDate,
	formatPreviewUnreadBadge,
	getMessageRenderKey,
	mergeMessagesAscending,
	normalizeServerMessage,
} from "../src/features/chatroom/storage.ts";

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
		makeMsg({ messageId: "2000000000000000001", createTime: "2026-12-22T16:25:00" }),
		makeMsg({ messageId: "2000000000000000002", createTime: "2026-12-22T16:26:00" }),
		makeMsg({ messageId: "2000000000000000003", createTime: "2026-12-22T16:27:00" }),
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
