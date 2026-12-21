import {
	Suspense,
	lazy,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
	FiArrowUp,
	FiAward,
	FiBookOpen,
	FiBox,
	FiChevronDown,
	FiCompass,
	FiDownload,
	FiEye,
	FiHeart,
	FiLoader,
	FiMapPin,
	FiRefreshCw,
	FiRotateCcw,
	FiStar,
	FiX,
} from "react-icons/fi";
import {
	isEmbeddedEnvironment,
	requestHostImageDataSave,
	supportsHostCapability,
} from "@/lib/host-bridge";
import { getMyProfile, getMyYearlyReport } from "./api";
import {
	CelestialAstrolabe,
	ConstellationVisual,
	CountUpNumber,
	EchoActivityRings,
	GinkgoLeaf,
	HoloTiltCard,
	JluCampusMarquee,
	JluSwanMark,
	StarSnowCanvas,
	YearConstellationMatrix,
	fireReportConfetti,
} from "./components";
import {
	DEV_PREVIEW_DATA,
	JLU_DRONE_STOPS,
	SLIDE_TO_DRONE,
	activeDaysCopy,
	connectionBreakdown,
	periodCopy,
	periodVisualFor,
	portraitFor,
	safeImageUrl,
	streakCopy,
	studyHoursText,
	yearCoveragePercent,
	type UserProfile,
	type YearlyReport,
} from "./data-2026";
import { renderPortraitPosterDataUrl } from "./portrait-poster";

const Northward3DScene = lazy(() => import("./Northward3DScene"));

const YEAR = 2026;
const SLIDE_META = [
	{
		chapter: "序幕 · 前卫南区",
		label: "封面",
		landmark: "1:1 实景沙盘 · 吉林大学",
	},
	{
		chapter: "01 · 真实清湖",
		label: "活跃星图",
		landmark: "清湖 · 湖畔餐厅 · 宋治平体育馆",
	},
	{
		chapter: "01 · 五月花广场",
		label: "常驻时段",
		landmark: "五月花广场 · 中心图书馆",
	},
	{
		chapter: "02 · 鼎新灯火",
		label: "课表时光",
		landmark: "鼎新楼 · 李四光楼",
	},
	{
		chapter: "02 · 逸夫萃文",
		label: "校园坐标",
		landmark: "逸夫教学楼 · 萃文楼",
	},
	{
		chapter: "03 · 敬信南苑",
		label: "发帖回声",
		landmark: "敬信教学楼 · 日新楼",
	},
	{
		chapter: "03 · 唐敖庆东荣",
		label: "回响光环",
		landmark: "唐敖庆楼 · 东荣大厦",
	},
	{
		chapter: "03 · 吉大体育场",
		label: "评分标准",
		landmark: "吉林大学体育场 · 前卫体育馆",
	},
	{
		chapter: "04 · 校园星轨",
		label: "校园星轨",
		landmark: "前卫南区 · 3D 光桥互联",
	},
	{ chapter: "终章 · 80载", label: "年度画像", landmark: "JLU 1946–2026" },
] as const;
const PAGE_COUNT = SLIDE_META.length;

const ease = [0.22, 1, 0.36, 1] as const;

function reveal(active: boolean, delay = 0, y = 20) {
	return {
		initial: { opacity: 0, y },
		animate: active ? { opacity: 1, y: 0 } : { opacity: 0, y },
		transition: { duration: 0.62, delay, ease },
	};
}

function ReportLoading() {
	return (
		<main className="yr-root yr-state-screen">
			<img
				src="/yearly-report/2026/jlu-qinghu-swan.webp"
				alt=""
				className="yr-art-bg yr-art-bg--dim"
				aria-hidden="true"
			/>
			<StarSnowCanvas />
			<div className="yr-loader-card">
				<div className="yr-loader-crest">
					<img src="/yearly-report/2026/portrait-crest.webp" alt="" />
				</div>
				<span className="yr-kicker">JLU 1946–{YEAR} · NORTHWARD</span>
				<h1>正在点亮你的吉大 3D 雪岛</h1>
				<p>从清湖天鹅、鼎新楼到地质宫，正在收拢这一年的足迹…</p>
			</div>
		</main>
	);
}

function ReportFallback({
	retry,
	error = false,
}: {
	retry: () => void;
	error?: boolean;
}) {
	return (
		<main className="yr-root yr-state-screen">
			<img
				src="/yearly-report/2026/jlu-qinghu-swan.webp"
				alt=""
				className="yr-art-bg yr-art-bg--dim"
				aria-hidden="true"
			/>
			<StarSnowCanvas />
			<div className="yr-fallback-glass">
				<div className="yr-fallback-emblem" aria-hidden="true">
					{error ? <FiRefreshCw /> : <FiCompass />}
				</div>
				<span className="yr-kicker">JLU · NORTHWARD {YEAR}</span>
				<h1>{error ? "这一页暂时没有打开" : "这一年，还没有生成报告"}</h1>
				<p>
					{error
						? "向北暂时没有顺利读到你的年度回顾，请检查网络后再试一次。"
						: "这一年你还没有在向北留下足够的足迹。等下一次故事开始，我们再一起翻开它。"}
				</p>
				<button type="button" className="yr-btn-primary" onClick={retry}>
					<FiRefreshCw aria-hidden="true" />
					<span>{error ? "重新加载" : "再试一次"}</span>
				</button>
			</div>
		</main>
	);
}

function RatingCollectorCard({
	tag,
	title,
	score,
	cover,
	tone,
}: {
	tag: string;
	title?: string;
	score?: number;
	cover?: string;
	tone: "high" | "low";
}) {
	const [imgError, setImgError] = useState(false);
	const showImg = Boolean(cover && !imgError);
	return (
		<article className={`yr-vinyl-card yr-vinyl-card--${tone}`}>
			{showImg && (
				<img
					src={cover}
					alt=""
					className="yr-vinyl-blur"
					aria-hidden="true"
					loading="lazy"
				/>
			)}
			<div className="yr-vinyl-inner">
				<div className="yr-vinyl-thumb">
					{showImg ? (
						<img
							src={cover}
							alt=""
							loading="lazy"
							onError={() => setImgError(true)}
						/>
					) : (
						<FiStar aria-hidden="true" />
					)}
				</div>
				<div className="yr-vinyl-info">
					<span className="yr-vinyl-tag">{tag}</span>
					<strong>{title || "暂无评分记录"}</strong>
				</div>
				<div className="yr-vinyl-score">
					<b>{score == null ? "—" : score.toFixed(1)}</b>
					{score != null && <small>分</small>}
				</div>
			</div>
		</article>
	);
}

function ReportExperience({
	report,
	profile,
}: {
	report: YearlyReport;
	profile: UserProfile;
}) {
	const [entered, setEntered] = useState(false);
	const [activePage, setActivePage] = useState(0);
	const [exploreMode, setExploreMode] = useState(false);
	const [exploreStopIndex, setExploreStopIndex] = useState<number | null>(null);
	const [exportState, setExportState] = useState<
		"idle" | "saving" | "saved" | "error"
	>("idle");
	const [exportMessage, setExportMessage] = useState("");
	const scrollerRef = useRef<HTMLDivElement>(null);
	const slideRefs = useRef<Array<HTMLElement | null>>([]);
	const finaleCelebrated = useRef(false);
	const toastTimer = useRef<number | undefined>(undefined);

	const portrait = portraitFor(report.portrait?.code);
	const name = profile.nickname?.trim() || "向北同学";
	const avatar = safeImageUrl(profile.avatar) || "/avatars/default.png";
	const topPost = report.creation.topViewedPosts?.[0];
	const studyHasData = report.study.hasSchedule && report.study.courseCount > 0;
	const periodVisual = periodVisualFor(report.footprint.frequentActivePeriod);
	const coverage = yearCoveragePercent(report.footprint.activeDays, YEAR);
	const studyHours = Number(studyHoursText(report.study.totalClassMinutes));
	const studyMovies = Math.max(
		1,
		Math.round(report.study.totalClassMinutes / 120),
	);
	const studyPct = report.study.classMinutesExceededUserPercentage;
	const connBreakdown = connectionBreakdown(report.connection);

	const jumpTo = useCallback((index: number) => {
		const clamped = Math.max(0, Math.min(PAGE_COUNT - 1, index));
		slideRefs.current[clamped]?.scrollIntoView({ behavior: "smooth" });
	}, []);

	useEffect(() => {
		const root = scrollerRef.current;
		if (!root) return;
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
						const idx = Number(entry.target.getAttribute("data-slide-index"));
						if (Number.isInteger(idx)) setActivePage(idx);
					}
				}
			},
			{ root, threshold: [0.55, 0.75] },
		);
		for (const slide of slideRefs.current) {
			if (slide) observer.observe(slide);
		}
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		if (entered && activePage === PAGE_COUNT - 1 && !finaleCelebrated.current) {
			finaleCelebrated.current = true;
			fireReportConfetti("finale");
		}
	}, [entered, activePage]);

	useEffect(() => {
		if (!entered) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape" && exploreMode) {
				setExploreMode(false);
				return;
			}
			if (exploreMode) return;
			if (event.key === "ArrowDown" || event.key === "PageDown") {
				event.preventDefault();
				jumpTo(activePage + 1);
			} else if (event.key === "ArrowUp" || event.key === "PageUp") {
				event.preventDefault();
				jumpTo(activePage - 1);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [entered, exploreMode, activePage, jumpTo]);

	useEffect(() => () => window.clearTimeout(toastTimer.current), []);

	const handleEnter = () => {
		setEntered(true);
		fireReportConfetti("gate");
	};

	const handleExportPortrait = async () => {
		if (exportState === "saving") return;
		window.clearTimeout(toastTimer.current);
		setExportState("saving");
		setExportMessage("");
		try {
			const dataUrl = await renderPortraitPosterDataUrl(report, profile, YEAR);
			if (isEmbeddedEnvironment()) {
				if (!supportsHostCapability("imageDataSave")) {
					setExportState("error");
					setExportMessage("请更新向北 App 或在浏览器打开后保存海报");
					return;
				}
				const ok = await requestHostImageDataSave(dataUrl);
				if (ok) {
					fireReportConfetti("save");
					setExportState("saved");
					setExportMessage("年度画像已保存到系统相册");
				} else {
					setExportState("idle");
				}
			} else {
				const link = document.createElement("a");
				link.download = `向北-${YEAR}-年度画像.png`;
				link.href = dataUrl;
				document.body.appendChild(link);
				link.click();
				link.remove();
				fireReportConfetti("save");
				setExportState("saved");
				setExportMessage("高清海报已开始下载");
			}
			toastTimer.current = window.setTimeout(() => {
				setExportState("idle");
				setExportMessage("");
			}, 3000);
		} catch {
			setExportState("error");
			setExportMessage("海报生成失败，请稍后重试");
			toastTimer.current = window.setTimeout(() => {
				setExportState("idle");
				setExportMessage("");
			}, 3000);
		}
	};

	const setSlideRef = (index: number) => (node: HTMLElement | null) => {
		slideRefs.current[index] = node;
	};

	const currentMeta = SLIDE_META[activePage] || SLIDE_META[0];

	return (
		<MotionConfig reducedMotion="user">
			<main className={`yr-root yr-mood--${activePage}`}>
				{/* Real-time 1:1 JLU Qianwei South 3D Digital Twin (Three.js + HDR + Bloom) */}
				<Suspense fallback={null}>
					<Northward3DScene
						activePage={activePage}
						entered={entered}
						exploreMode={exploreMode}
						exploreStopIndex={exploreStopIndex}
						periodId={periodVisual.id}
					/>
				</Suspense>

				{/* Fixed Top Chrome with 3D Campus Free-Explore Toggle */}
				{entered && (
					<header className="yr-top-bar">
						<div className="yr-brand" aria-label="向北 · 吉林大学">
							<img src="/brand/logo.png" alt="" />
							<div className="yr-brand-text">
								<span>向北</span>
								<small>JLU · 43°49′N</small>
							</div>
						</div>
						<div className="yr-top-actions">
							{!exploreMode && (
								<div className="yr-chapter-badge">
									<span>{currentMeta.chapter}</span>
									<i>{String(activePage + 1).padStart(2, "0")}/10</i>
								</div>
							)}
							<button
								type="button"
								className={`yr-explore-btn ${exploreMode ? "is-active" : ""}`}
								onClick={() => {
									setExploreMode((prev) => {
										const next = !prev;
										setExploreStopIndex(
											next ? (SLIDE_TO_DRONE[activePage] ?? 0) : null,
										);
										return next;
									});
								}}
							>
								{exploreMode ? (
									<>
										<FiX aria-hidden="true" />
										<span>返回报告</span>
									</>
								) : (
									<>
										<FiBox aria-hidden="true" />
										<span>3D 飞跃</span>
									</>
								)}
							</button>
						</div>
					</header>
				)}

				{/* Interactive Real JLU Landmark 3D Drone Jump HUD */}
				<AnimatePresence>
					{exploreMode && (
						<motion.div
							className="yr-explore-hud"
							initial={{ opacity: 0, y: 18 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0, y: 18 }}
							transition={{ duration: 0.35, ease }}
						>
							<div
								className="yr-scenic-strip"
								role="tablist"
								aria-label="飞跃至吉大真实地标"
							>
								{JLU_DRONE_STOPS.slice(0, 8).map((stop, idx) => (
									<button
										key={stop.id}
										type="button"
										role="tab"
										aria-selected={exploreStopIndex === idx}
										className={`yr-scenic-chip ${exploreStopIndex === idx ? "is-active" : ""}`}
										onClick={() => setExploreStopIndex(idx)}
									>
										{stop.name}
									</button>
								))}
							</div>
							<p>点击飞跃真实地标 · 单指 360° 旋转 · 双指捏合/滚轮缩放</p>
						</motion.div>
					)}
				</AnimatePresence>

				{/* Cinematic Opening Curtain (JLU Qinghu Swan Illustration) */}
				<AnimatePresence>
					{!entered && (
						<motion.div
							className="yr-gate"
							initial={{ opacity: 1 }}
							exit={{ opacity: 0, scale: 1.06, filter: "blur(8px)" }}
							transition={{ duration: 0.72, ease }}
						>
							<img
								src="/yearly-report/2026/jlu-qinghu-swan.webp"
								alt=""
								className="yr-art-bg yr-art-bg--kenburns"
								aria-hidden="true"
							/>
							<div className="yr-scrim yr-scrim--gate" aria-hidden="true" />
							<div className="yr-gate-inner">
								<div className="yr-gate-brand">
									<img src="/brand/logo.png" alt="" />
									<span>JLU 1946–{YEAR} · 建校八十载</span>
								</div>
								<div className="yr-gate-medallion">
									<img
										src="/yearly-report/2026/portrait-crest.webp"
										alt=""
										className="yr-gate-crest"
										aria-hidden="true"
									/>
									<div className="yr-gate-avatar">
										<img
											src={avatar}
											alt=""
											onError={(e) => {
												e.currentTarget.src = "/avatars/default.png";
											}}
										/>
									</div>
								</div>
								<span className="yr-gate-hello">
									{name} · 专属微缩吉大 3D 雪岛已点亮
								</span>
								<h1>
									清湖雪落
									<br />
									<em>星河向北</em>
								</h1>
								<p className="yr-gate-desc">
									求实创新 · 励志图强 · 启封你的 {YEAR} 吉大记忆
								</p>
								<button
									type="button"
									className="yr-btn-primary yr-btn-shimmer"
									onClick={handleEnter}
								>
									<span>启封我的 {YEAR}</span>
									<FiChevronDown aria-hidden="true" />
								</button>
							</div>
						</motion.div>
					)}
				</AnimatePresence>

				{/* Interactive Progress Rail */}
				<nav
					className={`yr-rail ${exploreMode ? "is-hidden" : ""}`}
					aria-label={`年度报告进度：第 ${activePage + 1} 页，共 ${PAGE_COUNT} 页`}
				>
					{SLIDE_META.map((item, idx) => (
						<button
							key={item.label}
							type="button"
							aria-label={`前往第 ${idx + 1} 页：${item.label}`}
							aria-current={idx === activePage ? "step" : undefined}
							className={`yr-rail-dot ${idx === activePage ? "is-active" : ""}`}
							onClick={() => jumpTo(idx)}
						/>
					))}
				</nav>

				{/* 10-Slide Scroller Layer (STRICTLY ABOVE 3D Scene, Clean Lower-Anchored Editorial Cards!) */}
				<div
					ref={scrollerRef}
					className={`yr-scroller ${exploreMode ? "is-hidden" : ""}`}
				>
					{/* Slide 0: Cover over Live 3D JLU Floating Campus Island */}
					<section
						ref={setSlideRef(0)}
						data-slide-index={0}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-content-center yr-editorial-dock">
							<motion.div
								{...reveal(entered && activePage === 0, 0.04)}
								className="yr-jlu-stamp"
							>
								<JluSwanMark className="yr-swan-icon" />
								<span>吉林大学 · 1946–{YEAR} · 43°49′N</span>
							</motion.div>
							<motion.div
								{...reveal(entered && activePage === 0, 0.12)}
								className="yr-cover-identity"
							>
								<img
									src={avatar}
									alt=""
									onError={(e) => {
										e.currentTarget.src = "/avatars/default.png";
									}}
								/>
								<span>你好，{name}</span>
							</motion.div>
							<motion.h1
								{...reveal(entered && activePage === 0, 0.2)}
								className="yr-hero-title"
							>
								你的 {YEAR}，<em>落在向北。</em>
							</motion.h1>
							<motion.p
								{...reveal(entered && activePage === 0, 0.28)}
								className="yr-lead"
							>
								基于真实地理测绘构建的 3D
								吉林大学前卫南区：清湖、鼎新、逸夫、敬信与唐敖庆楼，每一处都为你亮灯。
							</motion.p>
							<motion.div
								{...reveal(entered && activePage === 0, 0.36)}
								className="yr-cover-chips"
							>
								<span>✦ {report.footprint.activeDays} 天足迹</span>
								{studyHasData && <span>✦ {studyHours}h 课表</span>}
								<span>✦ {report.connection.connectedUserCount} 位交集</span>
							</motion.div>
						</div>
						<button
							type="button"
							className="yr-swipe-hint"
							onClick={() => jumpTo(1)}
						>
							<span>上划环游吉大 3D 校园</span>
							<FiChevronDown aria-hidden="true" />
						</button>
					</section>

					{/* Slide 1: Footprint over 3D Qinghu Lake & Swimming Swans */}
					<section
						ref={setSlideRef(1)}
						data-slide-index={1}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 1, 0.04)}
								className="yr-kicker"
							>
								QINGHU LAKE · {SLIDE_META[1].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 1, 0.1)}
								className="yr-title"
							>
								北纬 43° 的雪，<em>记得你来过。</em>
							</motion.h2>
							<motion.div
								{...reveal(activePage === 1, 0.16)}
								className="yr-footprint-hero"
							>
								<div className="yr-mega-num">
									<CountUpNumber
										value={report.footprint.activeDays}
										active={activePage === 1}
									/>
									<small>天</small>
								</div>
								<div className="yr-footprint-badges">
									<span className="yr-pill-gold">
										占 {YEAR} 全年 {coverage}%
									</span>
									<span className="yr-pill-cyan">
										最长连续 {report.footprint.longestStreakDays} 天
									</span>
								</div>
							</motion.div>
							<motion.div {...reveal(activePage === 1, 0.24)}>
								<YearConstellationMatrix
									activeDays={report.footprint.activeDays}
									longestStreak={report.footprint.longestStreakDays}
									active={activePage === 1}
								/>
							</motion.div>
							<motion.p {...reveal(activePage === 1, 0.32)} className="yr-copy">
								{activeDaysCopy(report.footprint.activeDays)}{" "}
								<span className="yr-copy-dim">
									{streakCopy(report.footprint.longestStreakDays)}
								</span>
							</motion.p>
						</div>
					</section>

					{/* Slide 2: Active Period against Dynamic 3D Sky & Lighting */}
					<section
						ref={setSlideRef(2)}
						data-slide-index={2}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 2, 0.04)}
								className="yr-kicker"
							>
								CHANGCHUN TIME · {periodVisual.timeRange}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 2, 0.1)}
								className="yr-title"
							>
								你最常在 <em>{periodVisual.label}</em> 出现。
							</motion.h2>
							<motion.div {...reveal(activePage === 2, 0.18)}>
								<CelestialAstrolabe
									visual={periodVisual}
									active={activePage === 2}
								/>
							</motion.div>
							<motion.p {...reveal(activePage === 2, 0.28)} className="yr-copy">
								{periodCopy(report.footprint.frequentActivePeriod)}
							</motion.p>
						</div>
					</section>

					{/* Slide 3: Study Hours below 3D Dingxin Tower */}
					<section
						ref={setSlideRef(3)}
						data-slide-index={3}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 3, 0.04)}
								className="yr-kicker"
							>
								DINGXIN TOWER · {SLIDE_META[3].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 3, 0.1)}
								className="yr-title"
							>
								把大吉大走成<em>自己的地图。</em>
							</motion.h2>
							{studyHasData ? (
								<motion.div
									{...reveal(activePage === 3, 0.18)}
									className="yr-ticket-inner"
								>
									<div className="yr-ticket-top">
										<span>JLU ACADEMIC PASS · 求实创新</span>
										<b>{report.study.courseCount} 门课程</b>
									</div>
									<div className="yr-hero-metric-val">
										<CountUpNumber
											value={studyHours}
											decimals={1}
											active={activePage === 3}
										/>
										<small>小时</small>
									</div>
									<p className="yr-ticket-sub">
										{report.study.totalClassMinutes.toLocaleString()} 分钟 ·
										约等于连看 <b>{studyMovies}</b> 部电影的专注时光
									</p>
									{studyPct != null && (
										<div className="yr-gauge-inline">
											<div className="yr-gauge-head">
												<span>
													<FiAward aria-hidden="true" /> 超过向北同学
												</span>
												<strong>{studyPct}%</strong>
											</div>
											<div className="yr-gauge-track">
												<motion.div
													className="yr-gauge-fill"
													initial={{ width: 0 }}
													animate={{
														width:
															activePage === 3
																? `${Math.max(4, Math.min(100, studyPct))}%`
																: 0,
													}}
													transition={{ duration: 1.05, delay: 0.22, ease }}
												/>
											</div>
										</div>
									)}
								</motion.div>
							) : (
								<motion.div
									{...reveal(activePage === 3, 0.18)}
									className="yr-empty-glass"
								>
									<FiBookOpen aria-hidden="true" />
									<strong>
										{report.study.hasSchedule
											? "课表已经到了这里"
											: "还没有导入课表"}
									</strong>
									<p>
										{report.study.hasSchedule
											? "这一年，你的课表里还没有可统计的课程。"
											: "这一年，你还没有把课表交给向北。下学期导入后，这里会记下你的每一堂课。"}
									</p>
								</motion.div>
							)}
						</div>
					</section>

					{/* Slide 4: Campus Waypoints below 3D Geoscience Palace */}
					<section
						ref={setSlideRef(4)}
						data-slide-index={4}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 4, 0.04)}
								className="yr-kicker"
							>
								GEOSCIENCE PALACE · 长春坐落在吉林大学里
							</motion.span>
							<motion.h2
								{...reveal(activePage === 4, 0.1)}
								className="yr-title"
							>
								你常去的地方，<em>也有熟悉的名字。</em>
							</motion.h2>
							<motion.div
								{...reveal(activePage === 4, 0.18)}
								className="yr-waypoint-list"
							>
								<div className="yr-waypoint-item">
									<div className="yr-waypoint-pin yr-pin-cyan">
										<span className="yr-pin-pulse" aria-hidden="true" />
										<FiMapPin aria-hidden="true" />
									</div>
									<div className="yr-waypoint-body">
										<span>WAYPOINT 01 · 最常去的教学楼</span>
										<strong>
											{report.study.topClassBuilding || "还没有教学楼记录"}
										</strong>
									</div>
								</div>
								<div className="yr-waypoint-connector" aria-hidden="true" />
								<div className="yr-waypoint-item">
									<div className="yr-waypoint-pin yr-pin-gold">
										<span className="yr-pin-pulse" aria-hidden="true" />
										<FiBookOpen aria-hidden="true" />
									</div>
									<div className="yr-waypoint-body">
										<span>WAYPOINT 02 · 累计最久的课程</span>
										<strong>
											{report.study.topClassNameByMinutes || "还没有课程记录"}
										</strong>
									</div>
								</div>
							</motion.div>
							<motion.div {...reveal(activePage === 4, 0.26)}>
								<JluCampusMarquee />
							</motion.div>
						</div>
					</section>

					{/* Slide 5: Creation Posts along 3D Golden Ginkgo Avenue */}
					<section
						ref={setSlideRef(5)}
						data-slide-index={5}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 5, 0.04)}
								className="yr-kicker"
							>
								GINKGO AVENUE · {SLIDE_META[5].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 5, 0.1)}
								className="yr-title"
							>
								你把想法写下来，<em>它就有了回声。</em>
							</motion.h2>
							<motion.div
								{...reveal(activePage === 5, 0.16)}
								className="yr-glass-grid yr-glass-grid--3"
							>
								<div className="yr-glass-stat">
									<span className="yr-stat-label">发布帖子</span>
									<strong>
										<CountUpNumber
											value={report.creation.postCount}
											active={activePage === 5}
										/>
										<small>篇</small>
									</strong>
								</div>
								<div className="yr-glass-stat">
									<span className="yr-stat-label">收获点赞</span>
									<strong className="yr-accent-cyan">
										<CountUpNumber
											value={report.creation.postLikeReceived}
											active={activePage === 5}
										/>
									</strong>
								</div>
								<div className="yr-glass-stat">
									<span className="yr-stat-label">被收藏</span>
									<strong className="yr-accent-gold">
										<CountUpNumber
											value={report.creation.postFavoriteReceived}
											active={activePage === 5}
										/>
									</strong>
								</div>
							</motion.div>
							{topPost ? (
								<motion.article
									{...reveal(activePage === 5, 0.26)}
									className="yr-quote-card"
								>
									<GinkgoLeaf className="yr-ginkgo-seal" />
									<span className="yr-quote-badge">TOP STORY · 年度焦点</span>
									<p className="yr-quote-text">“{topPost.title || "无标题"}”</p>
									<div className="yr-quote-meta">
										<span>全年最高浏览</span>
										<b>
											<FiEye aria-hidden="true" /> {topPost.pv.toLocaleString()}{" "}
											次
										</b>
									</div>
								</motion.article>
							) : (
								<motion.div
									{...reveal(activePage === 5, 0.26)}
									className="yr-empty-glass"
								>
									<strong>这一年还没有发表帖子</strong>
									<p>有些想法还在心里慢慢酿着，等你准备好再写给大家看。</p>
								</motion.div>
							)}
						</div>
					</section>

					{/* Slide 6: Echo Activity Rings over 3D Campus Plaza */}
					<section
						ref={setSlideRef(6)}
						data-slide-index={6}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 6, 0.04)}
								className="yr-kicker"
							>
								RESONANCE · {SLIDE_META[6].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 6, 0.1)}
								className="yr-title"
							>
								你的回应，<em>也被认真接住。</em>
							</motion.h2>
							<motion.div {...reveal(activePage === 6, 0.18)}>
								<EchoActivityRings
									comments={report.creation.commentCount}
									likes={report.creation.commentLikeReceived}
									rates={report.creation.rateCount}
									active={activePage === 6}
								/>
							</motion.div>
							<motion.p {...reveal(activePage === 6, 0.28)} className="yr-copy">
								{report.creation.commentCount || report.creation.rateCount
									? "你在别人的故事里留下回应，也让吉大社区多了一份真实的温度。"
									: "这一年还没有留下评论或评分记录，随时可以从下一句回应开始。"}
							</motion.p>
						</div>
					</section>

					{/* Slide 7: Ratings Collector Showcase against 3D Skyline */}
					<section
						ref={setSlideRef(7)}
						data-slide-index={7}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 7, 0.04)}
								className="yr-kicker"
							>
								NORTHWARD RATING · {SLIDE_META[7].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 7, 0.1)}
								className="yr-title"
							>
								你给出的分数，<em>留下了自己的标准。</em>
							</motion.h2>
							<motion.div
								{...reveal(activePage === 7, 0.18)}
								className="yr-vinyl-stack"
							>
								<RatingCollectorCard
									tag="★ 年度偏爱 · 最高评分"
									title={report.creation.highestRatedSubjectTitle}
									score={report.creation.highestRatedScore}
									cover={safeImageUrl(
										report.creation.highestRatedSubjectCoverUrl,
									)}
									tone="high"
								/>
								<RatingCollectorCard
									tag="✦ 诚实锐评 · 最低评分"
									title={report.creation.lowestRatedSubjectTitle}
									score={report.creation.lowestRatedScore}
									cover={safeImageUrl(
										report.creation.lowestRatedSubjectCoverUrl,
									)}
									tone="low"
								/>
							</motion.div>
							<motion.p {...reveal(activePage === 7, 0.28)} className="yr-copy">
								{report.creation.rateCount
									? `这一年，你为 ${report.creation.rateCount} 个吉大校园对象给出了自己的真实判断。`
									: "这一年还没有留下评分对象，去向北评分榜记下你的第一份评价吧。"}
							</motion.p>
						</div>
					</section>

					{/* Slide 8: Connection over 3D Illuminated Landmark Light-Arcs */}
					<section
						ref={setSlideRef(8)}
						data-slide-index={8}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-content-center yr-editorial">
							<motion.span
								{...reveal(activePage === 8, 0.04)}
								className="yr-kicker"
							>
								CAMPUS NETWORK · {SLIDE_META[8].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 8, 0.1)}
								className="yr-title yr-title-center"
							>
								有人读到你的话，<em>也有人记住了你。</em>
							</motion.h2>
							<motion.div {...reveal(activePage === 8, 0.16)}>
								<ConstellationVisual
									count={report.connection.connectedUserCount}
									active={activePage === 8}
								/>
							</motion.div>
							<motion.div
								{...reveal(activePage === 8, 0.24)}
								className="yr-reply-pill"
							>
								<FiHeart aria-hidden="true" />
								<span>
									这一年共收到 <b>{report.connection.replyReceivedCount}</b>{" "}
									次回复
								</span>
							</motion.div>
							{connBreakdown.length > 0 && (
								<motion.div
									{...reveal(activePage === 8, 0.3)}
									className="yr-conn-chips"
								>
									{connBreakdown.map((item) => (
										<span key={item.key}>
											{item.label} · <b>{item.count}</b>
										</span>
									))}
								</motion.div>
							)}
						</div>
					</section>

					{/* Slide 9: Finale 3D Holographic Collector Card */}
					<section
						ref={setSlideRef(9)}
						data-slide-index={9}
						className="yr-slide yr-slide--finale"
					>
						<div className="yr-content yr-content-center yr-portrait-wrap">
							<motion.div
								{...reveal(activePage === 9, 0.08, 28)}
								style={{ width: "100%" }}
							>
								<HoloTiltCard
									className="yr-poster-shell"
									style={
										{
											"--yr-persona-accent": portrait.accent,
											"--yr-persona-glow": portrait.glow,
										} as React.CSSProperties
									}
								>
									<div className="yr-poster-card">
										<div className="yr-poster-top">
											<span>JLU 1946–{YEAR} · 80TH</span>
											<span>{portrait.enTitle}</span>
										</div>
										<div className="yr-poster-crest-stage">
											<img
												src="/yearly-report/2026/portrait-crest.webp"
												alt=""
												className="yr-poster-crest-bg"
												aria-hidden="true"
											/>
											<div className="yr-poster-emblem">
												<img src={portrait.image} alt="" />
											</div>
										</div>
										<div className="yr-poster-user">
											<img
												src={avatar}
												alt=""
												onError={(e) => {
													e.currentTarget.src = "/avatars/default.png";
												}}
											/>
											<span>{name}</span>
										</div>
										<h2 className="yr-poster-title">{portrait.name}</h2>
										<p className="yr-poster-tagline">“{portrait.tagline}”</p>
										<div className="yr-poster-rule" />
										<p className="yr-poster-body">{portrait.body}</p>
										<div className="yr-poster-stats">
											<div>
												<b>{report.footprint.activeDays}天</b>
												<span>向北足迹</span>
											</div>
											<div>
												<b>
													{studyHasData
														? `${studyHours}h`
														: `${report.footprint.longestStreakDays}天`}
												</b>
												<span>{studyHasData ? "课表时光" : "最长连续"}</span>
											</div>
											<div>
												<b>{report.connection.connectedUserCount}位</b>
												<span>校园交集</span>
											</div>
										</div>
										<div className="yr-poster-foot">
											<span className="yr-poster-swan">
												<JluSwanMark className="yr-swan-mini" />
												吉林大学 · 向北
											</span>
											<span>滑动卡片看 3D 全息</span>
										</div>
									</div>
								</HoloTiltCard>
							</motion.div>

							<motion.div
								{...reveal(activePage === 9, 0.22)}
								className="yr-poster-actions"
							>
								<button
									type="button"
									className="yr-btn-primary yr-btn-shimmer"
									disabled={exportState === "saving"}
									onClick={handleExportPortrait}
								>
									{exportState === "saving" ? (
										<FiLoader className="yr-spin" aria-hidden="true" />
									) : (
										<FiDownload aria-hidden="true" />
									)}
									<span>
										{exportState === "saving"
											? "正在绘制高清海报…"
											: "保存高清年度海报"}
									</span>
								</button>
								<button
									type="button"
									className="yr-btn-ghost"
									onClick={() => jumpTo(0)}
									aria-label="回到封面重温"
								>
									<FiRotateCcw aria-hidden="true" />
									<span>重温</span>
								</button>
							</motion.div>
							{exportMessage && (
								<p
									role="status"
									className={`yr-toast ${exportState === "error" ? "is-error" : ""}`}
								>
									{exportMessage}
								</p>
							)}
						</div>
						<button
							type="button"
							className="yr-back-top"
							onClick={() => jumpTo(0)}
							aria-label="回到第一页"
						>
							<FiArrowUp aria-hidden="true" />
						</button>
					</section>
				</div>
			</main>
		</MotionConfig>
	);
}

export default function YearlyReportPage() {
	const [state, setState] = useState<{
		kind: "loading" | "ready" | "empty" | "error";
		report?: YearlyReport;
		profile?: UserProfile;
	}>({ kind: "loading" });
	const [retry, setRetry] = useState(0);

	useEffect(() => {
		let active = true;
		if (
			import.meta.env.DEV &&
			new URLSearchParams(window.location.search).get("preview") === "1"
		) {
			setState({
				kind: "ready",
				report: DEV_PREVIEW_DATA.report,
				profile: DEV_PREVIEW_DATA.profile,
			});
			return;
		}
		setState({ kind: "loading" });
		Promise.all([getMyYearlyReport(YEAR), getMyProfile()])
			.then(([response, profile]) => {
				if (!active) return;
				if (!response.available || !response.report) {
					setState({ kind: "empty" });
				} else {
					setState({ kind: "ready", report: response.report, profile });
				}
			})
			.catch(() => {
				if (active) setState({ kind: "error" });
			});
		return () => {
			active = false;
		};
	}, [retry]);

	if (state.kind === "loading") return <ReportLoading />;
	if (state.kind === "empty") {
		return <ReportFallback retry={() => setRetry((value) => value + 1)} />;
	}
	if (state.kind === "error" || !state.report || !state.profile) {
		return (
			<ReportFallback error retry={() => setRetry((value) => value + 1)} />
		);
	}
	return <ReportExperience report={state.report} profile={state.profile} />;
}
