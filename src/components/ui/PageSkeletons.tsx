import { Card } from "./card";
import { Skeleton } from "./skeleton";

const RATING_PILL_WIDTHS = ["w-24", "w-28", "w-24", "w-20"] as const;

const CHAT_SKELETON_ROWS = [
	{ nameW: "w-16", lines: ["w-36"] },
	{ nameW: "w-20", lines: ["w-52", "w-32"] },
	{ nameW: "w-14", lines: ["w-28"] },
	{ timePill: true },
	{ nameW: "w-24", lines: ["w-48"] },
	{ nameW: "w-16", lines: ["w-44", "w-28"] },
	{ nameW: "w-20", lines: ["w-36"] },
	{ nameW: "w-14", lines: ["w-52"] },
] as const;

/** 评分榜总览数据区骨架：由 RatingApp 自身在构建预渲染与首屏加载时直接复用，零重复外壳 */
export function RatingOverviewSkeleton() {
	return (
		<div
			className="space-y-4 pt-3.5"
			role="status"
			aria-busy="true"
			aria-label="正在加载向北评分榜"
		>
			{/* Overview Header */}
			<div className="flex items-center justify-between gap-3">
				<p className="text-[13.5px] font-medium text-muted-foreground">
					真实体验，从夯到拉锐评
				</p>
				<div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
					<Skeleton className="h-6 w-20 rounded-full bg-muted/70" />
					<Skeleton className="h-8 w-8 rounded-full border border-border/60 bg-card" />
				</div>
			</div>

			{/* Quick-Jump Horizontal Rank Pills */}
			<div
				className="-mx-4 flex gap-2 overflow-hidden px-4 pb-1 sm:-mx-6 sm:px-6"
				aria-hidden="true"
			>
				{RATING_PILL_WIDTHS.map((widthClass, index) => (
					<Skeleton
						key={index}
						className={`h-[30px] shrink-0 rounded-full border border-border/60 bg-card ${widthClass}`}
					/>
				))}
			</div>

			{/* Rank Preview Cards */}
			<div className="space-y-4" aria-hidden="true">
				{[0, 1].map((cardIndex) => (
					<Card
						key={cardIndex}
						className="overflow-hidden rounded-2xl border-border/70 bg-card shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
					>
						{/* Banner */}
						<div className="flex min-h-[96px] flex-col justify-end bg-muted/40 p-4">
							<div className="flex items-start justify-between gap-3">
								<Skeleton className="h-6 w-32 rounded-md bg-muted/75" />
								<Skeleton className="h-6 w-14 shrink-0 rounded-full bg-background/75 dark:bg-card/80" />
							</div>
							<Skeleton className="mt-2 h-3.5 w-52 rounded-md bg-muted/65" />
						</div>

						{/* Top-3 Rows */}
						<div className="divide-y divide-border/50 bg-card">
							{[0, 1, 2].map((rowIndex) => (
								<div
									key={rowIndex}
									className="flex items-center gap-3 px-3.5 py-3"
								>
									<Skeleton className="h-[52px] w-[52px] shrink-0 rounded-xl bg-muted/70" />
									<div className="min-w-0 flex-1 space-y-2">
										<div className="flex items-center gap-1.5">
											<Skeleton className="h-5 w-5 shrink-0 rounded-md bg-muted/75" />
											<Skeleton className="h-4 w-32 rounded-md bg-muted/75" />
										</div>
										<Skeleton className="h-3 w-4/5 rounded-md bg-muted/60" />
									</div>
									<div className="flex shrink-0 flex-col items-end gap-1.5 pl-1">
										<Skeleton className="h-5 w-9 rounded-md bg-muted/75" />
										<Skeleton className="h-2.5 w-12 rounded-md bg-muted/60" />
									</div>
								</div>
							))}
						</div>

						{/* Footer Link Strip */}
						<div className="flex justify-center border-t border-border/50 bg-muted/25 py-2.5">
							<Skeleton className="h-3.5 w-32 rounded-md bg-muted/65" />
						</div>
					</Card>
				))}
			</div>
		</div>
	);
}

/** 公共聊天室消息流数据区骨架：由 PublicChatRoomApp 自身在构建预渲染与首屏加载时直接复用，零重复外壳 */
export function ChatRoomMessagesSkeleton() {
	return (
		<div
			className="flex flex-1 flex-col justify-end gap-4 px-3.5 py-4 sm:px-5"
			role="status"
			aria-busy="true"
			aria-label="正在加载公共聊天室消息"
		>
			{CHAT_SKELETON_ROWS.map((row, index) =>
				"timePill" in row ? (
					<div
						key={index}
						className="flex justify-center py-0.5"
						aria-hidden="true"
					>
						<Skeleton className="h-5 w-24 rounded-full bg-muted/65" />
					</div>
				) : (
					<div
						key={index}
						className="flex items-start gap-2.5"
						aria-hidden="true"
					>
						<Skeleton className="h-9 w-9 shrink-0 rounded-full bg-muted/75" />
						<div className="min-w-0 space-y-1.5">
							<Skeleton className={`h-3 rounded-md bg-muted/65 ${row.nameW}`} />
							<div className="space-y-2 rounded-2xl rounded-tl-sm border border-border/60 bg-card px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
								{row.lines.map((lineWidth, lineIndex) => (
									<Skeleton
										key={lineIndex}
										className={`h-4 rounded-md bg-muted/70 ${lineWidth}`}
									/>
								))}
							</div>
						</div>
					</div>
				),
			)}
		</div>
	);
}
