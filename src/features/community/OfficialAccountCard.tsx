import ImagePreview from "../../components/ui/ImagePreview";
import ImageSaveButton from "../../components/ui/ImageSaveButton";
import { cn } from "../../lib/utils";

const platformMeta = {
	at: {
		tag: "WECHAT",
		dot: "bg-emerald-500",
		tagClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
	},
	book: {
		tag: "REDNOTE",
		dot: "bg-rose-500",
		tagClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
	},
	music: {
		tag: "DOUYIN",
		dot: "bg-sky-500",
		tagClass: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
	},
} as const;

export default function OfficialAccountCard({
	title,
	subtitle,
	path,
	icon,
}: {
	title: string;
	subtitle?: string;
	path: string;
	icon: keyof typeof platformMeta;
}) {
	const meta = platformMeta[icon];
	return (
		<ImagePreview images={[{ src: path, alt: title }]}>
			<article className="group flex cursor-pointer items-center gap-3.5 py-4 transition-colors hover:bg-muted/30 active:bg-muted/55">
				<div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border/70 bg-white p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
					<img
						src={path}
						alt={title}
						loading="lazy"
						decoding="async"
						className="h-full w-full rounded-[4px] object-cover"
					/>
				</div>

				<div className="min-w-0 flex-1">
					<div className="flex items-center gap-2">
						<h2 className="truncate text-[15.5px] font-semibold tracking-[-0.015em] text-foreground">
							{title}
						</h2>
						<span
							className={cn(
								"inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider",
								meta.tagClass,
							)}
						>
							<span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
							{meta.tag}
						</span>
					</div>
					<p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
						{subtitle || "轻点二维码放大查看，或点击右侧保存"}
					</p>
				</div>

				<div
					className="shrink-0"
					onClick={(event) => event.stopPropagation()}
					onPointerDown={(event) => event.stopPropagation()}
					onContextMenu={(event) => event.stopPropagation()}
				>
					<ImageSaveButton image={{ src: path, alt: title }} variant="icon" />
				</div>
			</article>
		</ImagePreview>
	);
}
