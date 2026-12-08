import { useEffect, useRef, useState } from "react";
import {
	FiEdit3,
	FiChevronDown,
	FiMessageCircle,
	FiMapPin,
	FiNavigation,
	FiShare2,
	FiStar,
} from "react-icons/fi";
import { request } from "./api";
import { ratingCopy } from "./content";
import { type Rank, type Subject, scoreText } from "./types";
import {
	Cover,
	ErrorMessage,
	Loading,
	LocationLine,
	PageHeader,
	Stars,
} from "./ui";
import { Comments, Composer, type ComposeTarget } from "./Comments";
import ImagePreview from "../../components/ui/ImagePreview";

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
	const [subject, setSubject] = useState<Subject | null>(null);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [revision, setRevision] = useState(0);
	const [compose, setCompose] = useState<ComposeTarget | null>(null);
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
			?.scrollIntoView({ behavior: "auto", block: "start" });
	const rank = ranks.find((item) => item.id === subject?.rankListId);
	const readOnly = subject?.status === 3 || rank?.status === 0;
	const refresh = () => {
		setCompose(null);
		setRevision((value) => value + 1);
	};
	async function share() {
		try {
			const url = `https://northward.zone/rating/#/subjects/${id}`;
			if (navigator.share)
				await navigator.share({ title: subject?.title, url });
			else {
				await navigator.clipboard.writeText(url);
				setNotice("链接已复制");
			}
		} catch (e) {
			if ((e as Error).name !== "AbortError")
				setNotice("暂时无法分享，请稍后重试");
		}
	}
	if (!subject)
		return (
			<>
				<PageHeader title="评分详情" />
				{error ? <ErrorMessage error={error} retry={refresh} /> : <Loading />}
			</>
		);
	return (
		<>
			<PageHeader
				title={replyRoot ? "全部回复" : rank?.title || "评分详情"}
				back={replyRoot ? `/subjects/${id}` : `/ranks/${subject.rankListId}`}
			>
				<button className="rate-icon" aria-label="分享" onClick={share}>
					<FiShare2 />
				</button>
			</PageHeader>
			{!replyRoot && (
				<>
					<section className="rate-detail-hero">
						<ImagePreview
							images={[{ src: subject.coverUrl || "", alt: subject.title }]}
						>
							<button className="rate-cover-button" type="button">
								<Cover src={subject.coverUrl} title={subject.title} />
							</button>
						</ImagePreview>
						<div className="rate-detail-copy">
							<h1>{subject.title}</h1>
							<LocationLine subject={subject} campuses={campuses} />
						</div>
						<div className="rate-detail-score-badge">
							<span className="rate-detail-score-label">向北评分</span>
							<b>
								{subject.totalCount > 0 ? scoreText(subject.avgScore) : "—"}
							</b>
							<Stars score={subject.totalCount > 0 ? subject.avgScore : 0} />
							<small>
								{subject.totalCount > 0
									? `${subject.totalCount}人评分`
									: "暂无评分"}
							</small>
						</div>
					</section>
					{subject.description && (
						<div className="rate-detail-description">
							<p
								ref={descriptionRef}
								id={`rate-subject-description-${id}`}
								className={descriptionExpanded ? "is-expanded" : ""}
							>
								{subject.description}
							</p>
							{descriptionOverflow && (
								<button
									type="button"
									aria-expanded={descriptionExpanded}
									aria-controls={`rate-subject-description-${id}`}
									onClick={() => setDescriptionExpanded((value) => !value)}
								>
									{descriptionExpanded ? "收起" : "展开简介"}
								</button>
							)}
						</div>
					)}

					{!readOnly && (
						<section className="rate-rating-panel" aria-label="我的评分">
							<div className="rate-quick-rating">
								<div className="rate-quick-label">
									<strong>
										{subject.myComment
											? `我的评分 ${subject.myComment.score}分`
											: ratingCopy.detail.myRating}
									</strong>
									<span>
										{subject.myComment
											? ratingCopy.detail.editPrompt
											: ratingCopy.detail.ratePrompt}
									</span>
								</div>
								<div className="rate-quick-stars" aria-label="选择我的评分">
									{[1, 2, 3, 4, 5].map((star) => (
										<button
											key={star}
											aria-label={`评${star * 2}分`}
											className={
												(subject.myComment?.score || 0) >= star * 2 ? "lit" : ""
											}
											onClick={() =>
												setCompose(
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
											<FiStar aria-hidden="true" />
										</button>
									))}
								</div>
							</div>
						</section>
					)}
					{(subject.tags?.length ||
						subject.recommendedMonths?.length ||
						subject.products?.length ||
						subject.address ||
						subject.building ||
						(subject.latitude != null && subject.longitude != null)) && (
						<details className="rate-subject-info">
							<summary>
								<span>
									<strong>
										{subject.products?.length
											? "资料与招牌单品"
											: "关于这个评分对象"}
									</strong>
									<small>
										{subject.products?.length
											? `${subject.products.length}款单品 · 查看位置与资料`
											: "查看标签与位置"}
									</small>
								</span>
								<FiChevronDown aria-hidden="true" />
							</summary>
							<div className="rate-description">
								{!!subject.tags?.length && (
									<div className="rate-chips">
										{subject.tags.map((tag) => (
											<span className="rate-chip" key={tag}>
												{tag}
											</span>
										))}
									</div>
								)}
								{!!subject.recommendedMonths?.length && (
									<p className="rate-season">
										推荐月份：
										{subject.recommendedMonths
											.map((month) => `${month}月`)
											.join("、")}
									</p>
								)}
								{(subject.address ||
									subject.building ||
									(subject.latitude != null && subject.longitude != null)) && (
									<div className="rate-map-row">
										<span>
											<FiMapPin />
											<span>
												{subject.address || subject.building || "已标记位置"}
											</span>
										</span>
										<button
											aria-label="地图导航"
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
											<FiNavigation aria-hidden="true" />
											{ratingCopy.detail.navigation}
										</button>
									</div>
								)}
							</div>
							{!!subject.products?.length && (
								<div className="rate-products">
									<header>
										<h2>招牌单品</h2>
										<p>{ratingCopy.detail.productsHint}</p>
									</header>
									{subject.products.map((product, index) => (
										<div key={`${product.name}-${index}`}>
											<strong>{product.name}</strong>
											<span
												className={
													product.price == null
														? "rate-price-empty"
														: "rate-price"
												}
											>
												{product.price == null
													? "价格待补充"
													: `¥${Number(product.price).toFixed(2)}`}
											</span>
										</div>
									))}
								</div>
							)}
						</details>
					)}
				</>
			)}
			{notice && (
				<p className="rate-notice" role="status">
					{notice}
				</p>
			)}
			{error && <ErrorMessage error={error} retry={refresh} />}
			<Comments
				key={`${id}-${replyRoot || 0}`}
				subjectId={id}
				replyRoot={replyRoot}
				revision={revision}
				onCompose={setCompose}
				onMutated={refresh}
				readOnly={readOnly}
			/>
			{!replyRoot && !readOnly && (
				<div className="rate-actionbar rate-detail-actionbar">
					<button
						className="rate-discussion-entry"
						onClick={commentsSection}
						aria-label="查看同学评价"
					>
						<FiMessageCircle aria-hidden="true" />
						<span>查看评价</span>
					</button>
					<button
						className="rate-submit-entry"
						onClick={() =>
							setCompose(
								subject.myComment ? { editing: subject.myComment } : {},
							)
						}
					>
						<FiEdit3 aria-hidden="true" />
						{subject.myComment ? "修改我的评分" : "写评价 · 打个分"}
					</button>
				</div>
			)}
			{readOnly && <p className="rate-readonly">当前榜单或对象仅供浏览</p>}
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
