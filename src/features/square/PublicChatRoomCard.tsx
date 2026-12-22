import { useCallback, useEffect, useState } from "react";
import { FiArrowRight, FiLock, FiMessageCircle } from "react-icons/fi";
import AppLink from "../../components/ui/AppLink";
import EmojiText from "../../components/ui/EmojiText";
import { readHostAccessToken, subscribeHostAuth } from "../../lib/host-bridge";
import { fetchPublicChatRoomPreview } from "../chatroom/api";
import {
	compareNumericId,
	isServerMessageId,
	normalizeMessageId,
	readLastSeenMessageId,
} from "../chatroom/storage";
import type { PublicChatRoomPreview } from "../chatroom/types";

function formatPreviewLine(preview: PublicChatRoomPreview | null): string {
	const msg = preview?.lastMessage;
	if (!msg) return "实时校园公共讨论，点击进入加入畅聊";
	if (msg.recalled) return `${msg.senderNickname} 撤回了一条消息`;
	if (msg.type === "image") return `${msg.senderNickname}：[图片]`;
	return `${msg.senderNickname}：${msg.content}`;
}

export default function PublicChatRoomCard() {
	const [preview, setPreview] = useState<PublicChatRoomPreview | null>(null);
	const [hasUnread, setHasUnread] = useState(false);

	const loadPreview = useCallback(async () => {
		if (!readHostAccessToken()) return;
		try {
			const data = await fetchPublicChatRoomPreview();
			setPreview(data);
			const lastId = normalizeMessageId(data.lastMessage?.messageId);
			const seenId = readLastSeenMessageId();
			setHasUnread(
				isServerMessageId(lastId) &&
					(!seenId || compareNumericId(lastId, seenId) > 0),
			);
		} catch {
			// 未登录或弱网时静默回退默认卡片文案，不阻塞广场首页
		}
	}, []);

	useEffect(() => {
		void loadPreview();
		const stopAuth = subscribeHostAuth(() => {
			void loadPreview();
		});
		const onVisible = () => {
			if (!document.hidden) {
				void loadPreview();
			}
		};
		document.addEventListener("visibilitychange", onVisible);
		window.addEventListener("pageshow", onVisible);
		return () => {
			stopAuth();
			document.removeEventListener("visibilitychange", onVisible);
			window.removeEventListener("pageshow", onVisible);
		};
	}, [loadPreview]);

	return (
		<AppLink
			href="/chatroom/"
			className="group relative flex items-center justify-between gap-3.5 rounded-xl border border-border/80 bg-card px-4 py-3.5 outline-none transition-[transform,border-color,background-color] duration-200 hover:border-foreground/25 hover:bg-card/90 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
		>
			<div className="min-w-0 flex-1">
				<div className="flex flex-wrap items-center gap-2">
					<span className="inline-flex items-center gap-1.5 text-[15.5px] font-bold tracking-[-0.015em] text-foreground">
						<FiMessageCircle
							className="h-4 w-4 text-primary"
							aria-hidden="true"
						/>
						<span>公共聊天室</span>
					</span>

					{preview?.muted ? (
						<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
							<FiLock className="h-2.5 w-2.5" />
							全员禁言
						</span>
					) : preview ? (
						<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
							<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
							<span>当前在线 {preview.onlineCount} 人</span>
						</span>
					) : (
						<span className="inline-flex items-center gap-1 rounded-full bg-muted/80 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
							校园实时闲聊
						</span>
					)}
				</div>

				<p className="mt-1.5 flex items-center gap-1 text-[12.5px] text-muted-foreground">
					{hasUnread && (
						<span className="inline-flex shrink-0 items-center gap-1 font-medium text-red-500 dark:text-red-400">
							<span
								aria-hidden="true"
								className="h-1.5 w-1.5 rounded-full bg-red-500 dark:bg-red-400"
							/>
							<span>[新消息]</span>
						</span>
					)}
					<span className="min-w-0 truncate">
						<EmojiText text={formatPreviewLine(preview)} />
					</span>
				</p>
			</div>

			<span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-foreground">
				进入
				<FiArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
			</span>
		</AppLink>
	);
}
