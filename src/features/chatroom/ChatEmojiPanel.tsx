import { memo, useCallback, useEffect, useRef } from "react";
import { FiDelete } from "react-icons/fi";
import { Button } from "../../components/ui/button";
import { EMOJI_MAP } from "../share/emojis";

const EMOJI_ENTRIES = Object.entries(EMOJI_MAP);
const SPRITE_COLS = 7;
const SPRITE_ROWS = Math.ceil(EMOJI_ENTRIES.length / SPRITE_COLS);
const SPRITE_URL = "/emojis/emoji_sprite.webp";

let spritePrewarmed = false;

/** 空闲时段静默预解码单张表情雪碧图（仅 1 次请求、1 张 GPU 纹理），彻底消灭首开冻帧。 */
function scheduleEmojiSpritePrewarm() {
	if (spritePrewarmed || typeof window === "undefined") return;
	spritePrewarmed = true;

	const run = () => {
		const img = new Image();
		img.decoding = "async";
		img.src = SPRITE_URL;
		if (typeof img.decode === "function") {
			void img.decode().catch(() => {});
		}
	};

	const timer = globalThis.setTimeout(() => {
		if (typeof window.requestIdleCallback === "function") {
			window.requestIdleCallback(run, { timeout: 2500 });
		} else {
			run();
		}
	}, 600);

	return () => globalThis.clearTimeout(timer);
}

interface ChatEmojiPanelProps {
	open: boolean;
	hasText: boolean;
	panelHeight: number;
	onSelect: (code: string) => void;
	onBackspace: () => void;
}

/**
 * 独立 memo 表情面板：
 * - 49 个表情共享单张 WebP 雪碧图（0 个 <img> 节点、1 次请求、1 张 GPU 纹理），首开与复用均 <16ms；
 * - 不接收 text 字符串，打字和连续插表情时 49 个按钮 0 次重渲染；
 * - 首次打开后保留挂载（收起时仅切换 hidden），单一网格点击委托消除 49 个闭包。
 */
const ChatEmojiPanel = memo(function ChatEmojiPanel({
	open,
	hasText,
	panelHeight,
	onSelect,
	onBackspace,
}: ChatEmojiPanelProps) {
	const mountedRef = useRef(open);
	if (open) {
		mountedRef.current = true;
	}

	useEffect(() => {
		return scheduleEmojiSpritePrewarm();
	}, []);

	const handleGridClick = useCallback(
		(event: React.MouseEvent<HTMLDivElement>) => {
			const target = (
				event.target as HTMLElement | null
			)?.closest<HTMLButtonElement>("button[data-emoji-code]");
			const code = target?.dataset.emojiCode;
			if (code) {
				onSelect(code);
			}
		},
		[onSelect],
	);

	if (!mountedRef.current) return null;

	const safeHeight = Math.max(212, Math.min(316, Math.round(panelHeight)));
	const maxCol = Math.max(1, SPRITE_COLS - 1);
	const maxRow = Math.max(1, SPRITE_ROWS - 1);

	return (
		<div
			aria-label="向北表情面板"
			aria-hidden={!open}
			hidden={!open}
			style={{
				contain: "layout style paint",
				height: `${safeHeight}px`,
			}}
			className={`mt-2.5 flex flex-col overflow-hidden rounded-2xl border border-border/75 bg-card ${
				open ? "" : "hidden"
			}`}
		>
			<div
				onClick={handleGridClick}
				className="scrollbar-hide grid min-h-0 flex-1 grid-cols-7 gap-1 overflow-y-auto p-2 sm:grid-cols-9"
			>
				{EMOJI_ENTRIES.map(([code], idx) => {
					const col = idx % SPRITE_COLS;
					const row = Math.floor(idx / SPRITE_COLS);
					return (
						<button
							key={code}
							type="button"
							data-emoji-code={code}
							title={code}
							aria-label={code}
							className="flex aspect-square items-center justify-center rounded-xl transition-transform hover:bg-muted/80 active:scale-90"
						>
							<span
								aria-hidden="true"
								className="chatroom-emoji-tile pointer-events-none block h-[30px] w-[30px]"
								style={{
									backgroundSize: `${SPRITE_COLS * 100}% ${SPRITE_ROWS * 100}%`,
									backgroundPosition: `${(col / maxCol) * 100}% ${(row / maxRow) * 100}%`,
								}}
							/>
						</button>
					);
				})}
			</div>
			<div className="flex shrink-0 items-center justify-between border-t border-border/60 bg-muted/35 px-3 py-1.5 text-[11.5px] text-muted-foreground">
				<span>向北表情 · {EMOJI_ENTRIES.length} 个</span>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					disabled={!hasText}
					onClick={onBackspace}
					aria-label="删除上一个表情或字符"
					className="h-7 gap-1 rounded-lg px-2 text-[11.5px] font-medium text-foreground/80 hover:bg-muted disabled:opacity-35"
				>
					<FiDelete className="h-3.5 w-3.5" />
					退格
				</Button>
			</div>
		</div>
	);
});

export default ChatEmojiPanel;
