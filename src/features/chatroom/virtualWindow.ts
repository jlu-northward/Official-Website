import type { PublicChatRoomMessage } from "./types";

const SERVER_ID_RE = /^[1-9]\d*$/;

function defaultMessageRowKey(
	msg: Pick<PublicChatRoomMessage, "messageId" | "clientMsgId">,
	fallbackIndex: number,
): string {
	if (msg.clientMsgId) return `c-${msg.clientMsgId}`;
	if (typeof msg.messageId === "string" && SERVER_ID_RE.test(msg.messageId)) {
		return `m-${msg.messageId}`;
	}
	return `tmp-${msg.messageId || fallbackIndex}`;
}

/** 消息数不超过该阈值时直接全量流式渲染，零虚拟化额外开销 */
export const VIRTUALIZE_THRESHOLD = 48;

/** 默认上下 overscan 缓冲区，保证快速猛滑不露白 */
const DEFAULT_OVERSCAN_PX = 900;

/** 底部吸附容差：距底部小于该像素时始终保持 endIndex 锚定到最新消息 */
const BOTTOM_LOCK_PX = 260;

/** 窗口更新滞回步长：新窗口偏移小于该条数时复用旧窗口，减少滚动期间 React 重渲染 */
const WINDOW_HYSTERESIS_ROWS = 4;

export interface ChatWindowRange {
	startIndex: number;
	endIndex: number;
	topSpacerHeight: number;
	bottomSpacerHeight: number;
	totalHeight: number;
}

/** 根据消息类型、内容长度与时间头给出接近真实值的估算高度（像素） */
export function estimateMessageHeight(
	msg: PublicChatRoomMessage,
	showTimeHeader: boolean,
): number {
	const timeHeaderH = showTimeHeader ? 42 : 0;
	if (msg.recalled) {
		return timeHeaderH + 40;
	}
	const quotedH = msg.replyTo ? 48 : 0;
	if (msg.type === "image") {
		return timeHeaderH + quotedH + 224;
	}
	const text = msg.content || "";
	const explicitBreaks = text.match(/\n/g)?.length ?? 0;
	const estimatedLines = Math.max(
		1,
		Math.min(12, Math.ceil(text.length / 18) + explicitBreaks),
	);
	return timeHeaderH + quotedH + 54 + estimatedLines * 23;
}

export interface ComputeChatWindowParams {
	messages: PublicChatRoomMessage[];
	timeHeaderFlags: boolean[];
	heightCache: ReadonlyMap<string, number>;
	distanceToBottom: number;
	viewportHeight: number;
	overscanPx?: number;
	pinnedIndex?: number | null;
	prevRange?: { startIndex: number; endIndex: number; len: number } | null;
}

/**
 * 三段式流式虚拟窗口（TopSpacer + ActiveWindow + BottomSpacer），专为 flex-col-reverse 聊天流设计：
 * - 在底部阅读时强制锁定 endIndex = len - 1 (bottomSpacerHeight = 0)，100% 保留原生底部零跳动锚定；
 * - 翻看大量历史消息时自动卸载屏幕外旧行及大图 <img>，DOM 与位图内存恒定 O(1)；
 * - 通过实测高度缓存保证卸载为 spacer 时总高度精确不跳动。
 */
export function computeChatWindow({
	messages,
	timeHeaderFlags,
	heightCache,
	distanceToBottom,
	viewportHeight,
	overscanPx,
	pinnedIndex = null,
	prevRange = null,
}: ComputeChatWindowParams): ChatWindowRange {
	const len = messages.length;
	if (len === 0) {
		return {
			startIndex: 0,
			endIndex: -1,
			topSpacerHeight: 0,
			bottomSpacerHeight: 0,
			totalHeight: 0,
		};
	}

	if (len <= VIRTUALIZE_THRESHOLD) {
		return {
			startIndex: 0,
			endIndex: len - 1,
			topSpacerHeight: 0,
			bottomSpacerHeight: 0,
			totalHeight: 0,
		};
	}

	const heights = new Float64Array(len);
	let totalHeight = 0;
	for (let i = 0; i < len; i++) {
		const key = defaultMessageRowKey(messages[i], i);
		const cached = heightCache.get(key);
		const h =
			cached !== undefined && cached > 0
				? cached
				: estimateMessageHeight(messages[i], Boolean(timeHeaderFlags[i]));
		heights[i] = h;
		totalHeight += h;
	}

	const safeViewport = Math.max(320, viewportHeight || 700);
	const buffer =
		overscanPx ?? Math.max(DEFAULT_OVERSCAN_PX, safeViewport * 1.2);
	const safeDist = Math.max(0, distanceToBottom);
	const bottomCutoff = Math.max(0, safeDist - buffer);
	const topCutoff = safeDist + safeViewport + buffer;

	// 从底部（最新消息 len - 1）向顶部（最老消息 0）扫描
	let endIndex = len - 1;
	let startIndex = 0;
	let acc = 0;
	let foundEnd = false;

	for (let i = len - 1; i >= 0; i--) {
		const nextAcc = acc + heights[i];
		if (!foundEnd && nextAcc >= bottomCutoff) {
			endIndex = i;
			foundEnd = true;
		}
		if (nextAcc >= topCutoff) {
			startIndex = i;
			break;
		}
		acc = nextAcc;
	}

	if (!foundEnd) {
		endIndex = 0;
	}

	// 底部锁定区始终锚定到最后一条，确保发消息/收消息/键盘升降零跳动
	if (safeDist <= BOTTOM_LOCK_PX) {
		endIndex = len - 1;
	}

	if (startIndex > endIndex) {
		startIndex = endIndex;
	}

	// 若指定了跳转目标索引，确保窗口覆盖它及周围少量上下文
	if (pinnedIndex !== null && pinnedIndex >= 0 && pinnedIndex < len) {
		startIndex = Math.min(startIndex, Math.max(0, pinnedIndex - 6));
		endIndex = Math.max(endIndex, Math.min(len - 1, pinnedIndex + 6));
	}

	// 滞回稳定：仅在消息数组长度未变且旧窗口仍覆盖当前可视核心区时复用旧窗口，
	// 防止顶部前置少量历史消息（1~3 条）时拿旧下标误判造成视口上移。
	if (
		prevRange &&
		prevRange.len === len &&
		prevRange.startIndex >= 0 &&
		prevRange.endIndex < len &&
		prevRange.startIndex <= prevRange.endIndex
	) {
		const coversPinned =
			pinnedIndex === null ||
			(pinnedIndex >= prevRange.startIndex &&
				pinnedIndex <= prevRange.endIndex);
		const lockMatch =
			safeDist > BOTTOM_LOCK_PX || prevRange.endIndex === len - 1;
		const startDelta = Math.abs(prevRange.startIndex - startIndex);
		const endDelta = Math.abs(prevRange.endIndex - endIndex);
		if (
			coversPinned &&
			lockMatch &&
			startDelta < WINDOW_HYSTERESIS_ROWS &&
			endDelta < WINDOW_HYSTERESIS_ROWS
		) {
			startIndex = prevRange.startIndex;
			endIndex = prevRange.endIndex;
		}
	}

	let topSpacerHeight = 0;
	for (let i = 0; i < startIndex; i++) {
		topSpacerHeight += heights[i];
	}

	let bottomSpacerHeight = 0;
	for (let i = endIndex + 1; i < len; i++) {
		bottomSpacerHeight += heights[i];
	}

	return {
		startIndex,
		endIndex,
		topSpacerHeight: Math.round(topSpacerHeight),
		bottomSpacerHeight: Math.round(bottomSpacerHeight),
		totalHeight: Math.round(totalHeight),
	};
}

/** 计算指定消息相对底部（flex-col-reverse 的 scrollTop 绝对值）的居中目标偏移 */
export function computeMessageCenterDistanceFromBottom(
	messages: PublicChatRoomMessage[],
	timeHeaderFlags: boolean[],
	heightCache: ReadonlyMap<string, number>,
	targetIndex: number,
	viewportHeight: number,
): number {
	const len = messages.length;
	if (targetIndex < 0 || targetIndex >= len) return 0;
	let distBelow = 0;
	for (let i = len - 1; i > targetIndex; i--) {
		const key = defaultMessageRowKey(messages[i], i);
		distBelow +=
			heightCache.get(key) ??
			estimateMessageHeight(messages[i], Boolean(timeHeaderFlags[i]));
	}
	const targetKey = defaultMessageRowKey(messages[targetIndex], targetIndex);
	const targetH =
		heightCache.get(targetKey) ??
		estimateMessageHeight(
			messages[targetIndex],
			Boolean(timeHeaderFlags[targetIndex]),
		);
	return Math.max(0, Math.round(distBelow + targetH / 2 - viewportHeight / 2));
}
