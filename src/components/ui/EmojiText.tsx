import { Fragment, memo } from "react";
import { EMOJI_MAP } from "../../features/share/emojis";
import "./emoji-text.css";

const EMOJI_SPLIT_RE = /(\[[^\]\r\n]+\])/g;

/** 复用 App 表情短代码；未知标记、换行和普通文本由 React 原样安全输出。 */
const EmojiText = memo(function EmojiText({ text }: { text: string }) {
	if (!text || !text.includes("[")) {
		return <>{text}</>;
	}
	return (
		<>
			{text.split(EMOJI_SPLIT_RE).map((part, index) => {
				const name = Object.prototype.hasOwnProperty.call(EMOJI_MAP, part)
					? EMOJI_MAP[part]
					: null;
				return name ? (
					<img
						key={index}
						className="app-inline-emoji"
						src={`/emojis/${name}.png`}
						alt={part}
						title={part}
						width={22}
						height={22}
						loading="lazy"
						decoding="async"
						draggable={false}
					/>
				) : (
					<Fragment key={index}>{part}</Fragment>
				);
			})}
		</>
	);
});

export default EmojiText;
