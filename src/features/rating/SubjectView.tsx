import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
	FiChevronDown,
	FiEdit3,
	FiMapPin,
	FiMessageCircle,
	FiNavigation,
	FiStar,
} from "react-icons/fi";
import ImagePreview from "../../components/ui/ImagePreview";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { cn } from "../../lib/utils";
import { Comments, Composer, type ComposeTarget } from "./Comments";
import { peekRatingCache, request } from "./api";
import { ratingCopy } from "./content";
import { scoreText, type Rank, type Subject } from "./types";
import { Cover, ErrorMessage, Loading, LocationLine, Stars } from "./ui";

export function SubjectView({
	id,
	campuses,
	ranks,
	replyRoot,
}: {
	id: number;
	campuses: string[];
	ranks: Rank[];
	replyRoot?: number;
}) {
	const [subject, setSubject] = useState<Subject | null>(() =>
		peekRatingCache<Subject>(`rate/subject/${id}`),
	);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [revision, setRevision] = useState(0);
	const [compose, setCompose] = useState<ComposeTarget | null>(null);
	const openCompose = (target: ComposeTarget) => {
		flushSync(() => {
			setCompose(target);
		});
	};
	const [descriptionExpanded, setDescriptionExpanded] = useState(false);
	const [descriptionOverflow, setDescriptionOverflow] = useState(false);
	const descriptionRef = useRef<HTMLParagraphElement>(null);

	useEffect(() => {
		let active = true;
		setError("");
		request<Subject>(`rate/subject/${id}`)
			.then((data) => {
				if (active) setSubject(data);
			})
			.catch((e) => {
				if (active) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, [id, revision]);

	useEffect(() => {
		setDescriptionExpanded(false);
	}, [id]);

	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(""), 2600);
		return () => clearTimeout(timer);
	}, [notice]);

	useEffect(() => {
		const paragraph = descriptionRef.current;
		if (!paragraph) return;
		const measure = () => {
			const lineHeight = parseFloat(getComputedStyle(paragraph).lineHeight);
			setDescriptionOverflow(paragraph.scrollHeight > lineHeight * 2 + 1);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(paragraph);
		return () => observer.disconnect();
	}, [subject?.description, replyRoot]);

	const commentsSection = () =>
		document
			.getElementById("rating-discussion")
			?.scrollIntoView({ behavior: "smooth", block: "start" });
	const rank = ranks.find((item) => item.id === subject?.rankListId);
	const readOnly = subject?.status === 3 || rank?.status === 0;
	const refresh = () => {
		setCompose(null);
		setRevision((value) => value + 1);
	};

	if (!subject)
		return (
			<div className="pt-4">
				{error ? (
					<ErrorMessage error={error} retry={refresh} />
				) : (
					<Card className="p-4">
						<Loading rows={4} />
					</Card>
				)}
			</div>
		);

	const rated = subject.totalCount > 0;
	const hasExtraInfo = Boolean(
		subject.tags?.length ||
		subject.recommendedMonths?.length ||
		subject.products?.length ||
		subject.address ||
		subject.building ||
		(subject.latitude != null && subject.longitude != null),
	);

	return (
		<>
			<div className="space-y-3.5 pt-4">
				{!replyRoot && (
					<>
						{/* Hero Card */}
						<Card className="overflow-hidden border-border/70">
							<CardContent className="p-4 sm:p-5">
								<div className="flex items-center gap-3.5">
									<ImagePreview
										images={[
											{ src: subject.coverUrl || "", alt: subject.title },
										]}
									>
										<button
											type="button"
											className="shrink-0 overflow-hidden rounded-2xl ring-1 ring-border/60 transition-transform active:scale-95"
										>
											<Cover
												src={subject.coverUrl}
												title={subject.title}
												className="h-[76px] w-[76px] rounded-2xl text-xl sm:h-[84px] sm:w-[84px]"
											/>
										</button>
									</ImagePreview>

									<div className="min-w-0 flex-1">
										<h1 className="text-[19px] font-bold leading-snug tracking-tight text-foreground sm:text-[21px]">
											{subject.title}
										</h1>
										<LocationLine subject={subject} campuses={campuses} />
									</div>

									{/* Refined Score Pill Card */}
									<div className="flex shrink-0 flex-col items-center justify-center rounded-2xl border border-primary/15 bg-gradient-to-b from-primary/[0.11] to-primary/[0.04] px-3.5 py-2.5 text-center dark:border-primary/25 dark:from-primary/20 dark:to-primary/10">
										<span className="text-[10px] font-semibold tracking-wide text-primary">
											{ratingCopy.detail.scoreLabel}
										</span>
										<b
											className={cn(
												"mt-0.5 text-[28px] font-bold tabular-nums leading-none tracking-tight",
												rated ? "text-primary" : "text-muted-foreground/60",
											)}
										>
											{rated ? scoreText(subject.avgScore) : "—"}
										</b>
										<Stars
											score={rated ? subject.avgScore : 0}
											className="mt-1 text-[10px] tracking-normal"
										/>
										<small className="mt-0.5 whitespace-nowrap text-[10px] font-medium tabular-nums text-muted-foreground">
											{rated ? `${subject.totalCount}人评分` : "暂无评分"}
										</small>
									</div>
								</div>

								{subject.description && (
									<div className="mt-3.5 border-t border-border/50 pt-3">
										<p
											ref={descriptionRef}
											id={`rate-subject-description-${id}`}
											className={cn(
												"whitespace-pre-wrap text-[13.5px] leading-[1.7] text-muted-foreground",
												!descriptionExpanded && "line-clamp-2",
											)}
										>
											{subject.description}
										</p>
										{descriptionOverflow && (
											<button
												type="button"
												aria-expanded={descriptionExpanded}
												aria-controls={`rate-subject-description-${id}`}
												onClick={() =>
													setDescriptionExpanded((value) => !value)
												}
												className="ml-auto mt-1 block text-xs font-semibold text-primary hover:underline"
											>
												{descriptionExpanded ? "收起" : "展开简介"}
											</button>
										)}
									</div>
								)}
							</CardContent>
						</Card>

						{/* Interactive Quick-Rating Card */}
						{!readOnly && (
							<Card
								aria-label="我的评分"
								className="border-amber-500/20 bg-gradient-to-r from-amber-500/[0.07] via-card to-card dark:border-amber-400/20 dark:from-amber-400/[0.11]"
							>
								<CardContent className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-5">
									<div className="min-w-0">
										<strong className="block text-[13.5px] font-semibold text-foreground">
											{subject.myComment
												? `我的评分 · ${subject.myComment.score} 分`
												: ratingCopy.detail.myRating}
										</strong>
										<span className="text-[11.5px] text-muted-foreground">
											{subject.myComment
												? ratingCopy.detail.editPrompt
												: ratingCopy.detail.ratePrompt}
										</span>
									</div>
									<div
										className="flex shrink-0 items-center"
										aria-label="选择我的评分"
									>
										{[1, 2, 3, 4, 5].map((star) => {
											const lit = (subject.myComment?.score || 0) >= star * 2;
											return (
												<button
													key={star}
													type="button"
													aria-label={`评${star * 2}分`}
													className={cn(
														"grid h-11 w-10 place-items-center rounded-xl transition-[transform,color,background-color] duration-150 hover:bg-amber-500/10 active:scale-90 sm:w-11",
														lit ? "text-amber-500" : "text-muted-foreground/45",
													)}
													onClick={() =>
														openCompose(
															subject.myComment
																? {
																		editing: {
																			...subject.myComment,
																			score: star * 2,
																		},
																	}
																: { score: star * 2 },
														)
													}
												>
													<FiStar
														aria-hidden="true"
														className={cn(
															"h-6 w-6 stroke-[1.7]",
															lit && "fill-current",
														)}
													/>
												</button>
											);
										})}
									</div>
								</CardContent>
							</Card>
						)}

						{/* Collapsible Subject Info & Signature Products */}
						{hasExtraInfo && (
							<details className="group rounded-2xl border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
								<summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
									<span className="min-w-0">
										<strong className="block text-[13.5px] font-semibold text-foreground">
											{subject.products?.length
												? "资料与招牌单品"
												: "关于这个评分对象"}
										</strong>
										<small className="block text-[11.5px] text-muted-foreground">
											{subject.products?.length
												? `${subject.products.length} 款单品 · 查看位置与资料`
												: "查看标签与位置"}
										</small>
									</span>
									<FiChevronDown
										aria-hidden="true"
										className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
									/>
								</summary>

								<div className="space-y-3 border-t border-border/50 px-4 pb-4 pt-3">
									{!!subject.tags?.length && (
										<div className="flex flex-wrap gap-1.5">
											{subject.tags.map((tag) => (
												<Badge
													key={tag}
													variant="secondary"
													className="rounded-lg px-2.5 py-0.5 text-xs font-medium"
												>
													{tag}
												</Badge>
											))}
										</div>
									)}

									{!!subject.recommendedMonths?.length && (
										<p className="text-xs font-medium text-primary">
											推荐月份：
											{subject.recommendedMonths
												.map((month) => `${month}月`)
												.join("、")}
										</p>
									)}

									{(subject.address ||
										subject.building ||
										(subject.latitude != null &&
											subject.longitude != null)) && (
										<div className="flex items-center justify-between gap-2.5 rounded-xl border border-border/60 bg-muted/40 p-2 pl-3 text-xs">
											<span className="flex min-w-0 flex-1 items-center gap-2 text-foreground/90">
												<FiMapPin className="h-4 w-4 shrink-0 text-primary" />
												<span className="truncate">
													{subject.address || subject.building || "已标记位置"}
												</span>
											</span>
											<Button
												type="button"
												variant="secondary"
												size="sm"
												aria-label="地图导航"
												className="h-8 shrink-0 rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/15"
												onClick={() => {
													const address = [
														subject.campusCode != null
															? campuses[subject.campusCode]
															: "",
														subject.building,
														subject.address,
													]
														.filter(Boolean)
														.join(" ");
													const map = new URL("https://uri.amap.com/search");
													map.searchParams.set(
														"keyword",
														`${address} ${subject.title}`.trim(),
													);
													map.searchParams.set("city", "长春");
													window.open(map.toString(), "_blank", "noopener");
												}}
											>
												<FiNavigation
													className="h-3.5 w-3.5"
													aria-hidden="true"
												/>
												{ratingCopy.detail.navigation}
											</Button>
										</div>
									)}

									{!!subject.products?.length && (
										<div className="border-t border-border/50 pt-3">
											<div className="mb-2 flex items-baseline justify-between gap-2">
												<h2 className="text-sm font-semibold text-foreground">
													招牌单品
												</h2>
												<span className="text-[11px] text-muted-foreground">
													{ratingCopy.detail.productsHint}
												</span>
											</div>
											<div className="divide-y divide-border/50">
												{subject.products.map((product, index) => (
													<div
														key={`${product.name}-${index}`}
														className="flex items-center justify-between gap-3 py-2.5 text-[13px] last:pb-0"
													>
														<strong className="font-medium text-foreground">
															{product.name}
														</strong>
														<span
															className={cn(
																"shrink-0 tabular-nums",
																product.price == null
																	? "text-xs text-muted-foreground"
																	: "font-semibold text-foreground",
															)}
														>
															{product.price == null
																? "价格待补充"
																: `¥${Number(product.price).toFixed(2)}`}
														</span>
													</div>
												))}
											</div>
										</div>
									)}
								</div>
							</details>
						)}
					</>
				)}

				{notice && (
					<div
						role="status"
						className="rounded-xl border border-primary/20 bg-primary/10 px-3.5 py-2.5 text-center text-xs font-semibold text-primary"
					>
						{notice}
					</div>
				)}

				{error && <ErrorMessage error={error} retry={refresh} />}

				<Comments
					key={`${id}-${replyRoot || 0}`}
					subjectId={id}
					replyRoot={replyRoot}
					revision={revision}
					onCompose={openCompose}
					onMutated={refresh}
					readOnly={readOnly}
				/>

				{readOnly && (
					<p className="py-2 text-center text-xs text-muted-foreground">
						当前榜单或对象仅供浏览
					</p>
				)}
			</div>

			{!replyRoot && !readOnly && (
				<div className="fixed bottom-0 left-1/2 z-20 flex w-full max-w-[680px] -translate-x-1/2 items-center gap-2.5 border-t border-border/60 bg-background/85 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md">
					<Button
						type="button"
						variant="outline"
						className="h-11 shrink-0 rounded-xl border-border/80 bg-card px-4 text-xs font-semibold"
						onClick={commentsSection}
						aria-label="查看同学评价"
					>
						<FiMessageCircle className="h-4 w-4" aria-hidden="true" />
						<span>查看评价</span>
					</Button>
					<Button
						type="button"
						className="h-11 flex-1 rounded-xl text-[14px] font-semibold shadow-sm"
						onClick={() =>
							openCompose(
								subject.myComment ? { editing: subject.myComment } : {},
							)
						}
					>
						<FiEdit3 className="h-4 w-4" aria-hidden="true" />
						{subject.myComment ? "修改我的评分" : "写评价 · 打个分"}
					</Button>
				</div>
			)}

			{compose && (
				<Composer
					subjectId={id}
					subjectTitle={subject.title}
					subjectCover={subject.coverUrl}
					target={compose}
					onClose={() => setCompose(null)}
					onSaved={() => {
						setNotice("发布成功");
						refresh();
					}}
				/>
			)}
		</>
	);
}
