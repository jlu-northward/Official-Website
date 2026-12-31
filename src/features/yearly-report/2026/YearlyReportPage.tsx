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
	FiArrowRight,
	FiArrowUp,
	FiBookOpen,
	FiBox,
	FiChevronDown,
	FiCompass,
	FiDownload,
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
	HoloTiltCard,
	JluCampusMarquee,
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
	formatRegistrationDate,
	latestActiveHourReflection,
	latestActiveMoment,
	periodCopy,
	periodVisualFor,
	percentageText,
	portraitFor,
	portraitIntro,
	registrationDays,
	safeImageUrl,
	streakCopy,
	studyHoursText,
	weekdayName,
	weekdayReflection,
	yearCoveragePercent,
	type UserProfile,
	type YearlyReport,
} from "./data-2026";
import { renderPortraitPosterDataUrl } from "./portrait-poster";

const Northward3DScene = lazy(() => import("./Northward3DScene"));
const PortraitArtwork = lazy(() => import("./PortraitArtwork"));

const YEAR = 2026;
const SLIDE_META = [
	{
		chapter: "序幕 · 前卫南区",
		label: "封面",
		landmark: "校园微缩沙盘 · 吉林大学",
	},
	{
		chapter: "序幕 · 初见向北",
		label: "第一次来到向北",
		landmark: "清湖之畔 · 向北初见",
	},
	{
		chapter: "01 · 真实清湖",
		label: "在线星图",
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
		chapter: "03 · 唐楼东荣",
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
				<p>{"正在翻开这一年的记录，\n请稍等一会儿。"}</p>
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
						? "暂时没有读到你的年度回顾。\n检查网络后，再试一次。"
						: "这一年，还没有可回看的报告。\n下一次来时，再慢慢留下你的日常。"}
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
	comment,
	tone,
}: {
	tag: string;
	title?: string;
	score?: number;
	cover?: string;
	comment?: string;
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
			{comment && <p className="yr-rating-comment">“{comment}……”</p>}
		</article>
	);
}

function ReportExperience({
	report,
	profile,
	periodEnd,
}: {
	report: YearlyReport;
	profile: UserProfile;
	periodEnd?: string | null;
}) {
	const [entered, setEntered] = useState(false);
	const [activePage, setActivePage] = useState(0);
	const [sceneReady, setSceneReady] = useState(false);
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

	const portrait = portraitFor(report.portrait?.code, report);
	const name = profile.nickname?.trim() || "同学";
	const avatar = safeImageUrl(profile.avatar) || "/avatars/default.png";
	const topPost = report.creation.topViewedPosts?.[0];
	const topPostCover = safeImageUrl(topPost?.coverUrl);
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
	const registrationDateLabel = formatRegistrationDate(
		report.footprint.registrationDate,
	);
	const registrationDayCount = registrationDays(
		report.footprint.registrationDate,
		periodEnd,
	);
	const latestMoment = latestActiveMoment(
		report.footprint.latestActiveDayOfYear,
		report.footprint.latestActiveHour,
		YEAR,
	);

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
				{/* 在 WebGL 合成层之外常驻校园底图，加载、丢帧或上下文丢失时仍可见。 */}
				<img
					className="yr-art-bg"
					src="/yearly-report/2026/jlu-campus.webp"
					alt=""
				/>
				<Suspense fallback={null}>
					<Northward3DScene
						activePage={activePage}
						entered={entered}
						exploreMode={exploreMode}
						exploreStopIndex={exploreStopIndex}
						periodId={periodVisual.id}
						onReadyChange={setSceneReady}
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
							{!exploreMode && activePage !== 9 && (
								<div className="yr-chapter-badge">
									<span>{currentMeta.chapter}</span>
								</div>
							)}
							<button
								type="button"
								disabled={!sceneReady && !exploreMode}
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
					{exploreMode && sceneReady && (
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
								aria-label="飞跃至吉林大学校园地标"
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
							<p>选择校园地标 · 单指 360° 旋转 · 双指捏合/滚轮缩放</p>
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
									你的专属 3D 吉大雪岛已点亮
								</span>
								<h1>
									清湖雪落
									<br />
									<em>星河向北</em>
								</h1>
								<p className="yr-gate-desc">求实创新 · 励志图强</p>
								<button
									type="button"
									className="yr-btn-primary yr-btn-shimmer"
									onClick={handleEnter}
								>
									<span>启封我的 {YEAR} 吉大记忆</span>
									<FiArrowRight aria-hidden="true" />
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

				{/* 遮罩固定在视口，避免每页的深色底边随滚动扫过校园。 */}
				<div
					className="yr-reading-shade"
					aria-hidden="true"
					data-shade={
						exploreMode
							? "none"
							: activePage === 1
								? "registration"
								: activePage === PAGE_COUNT - 1
									? "finale"
									: "stage"
					}
				>
					<div className="yr-shade-stage" />
					<div className="yr-shade-registration" />
					<div className="yr-shade-finale" />
				</div>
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
								className="yr-cover-identity"
							>
								<img
									src={avatar}
									alt=""
									onError={(e) => {
										e.currentTarget.src = "/avatars/default.png";
									}}
								/>
								<span>{name}</span>
							</motion.div>
							<motion.h1
								{...reveal(entered && activePage === 0, 0.2)}
								className="yr-hero-title"
							>
								你的{YEAR}
								<br />
								<em>落在向北</em>
							</motion.h1>
							<motion.p
								{...reveal(entered && activePage === 0, 0.28)}
								className="yr-lead"
							>
								清湖边，教学楼里，
								<br />
								有些地方，你也许已经走过很多遍。
								<br />
								这一次，和这一年的自己再见一面。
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

					{/* Slide 1: First arrival at Northward */}
					<section
						ref={setSlideRef(1)}
						data-slide-index={1}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-content-center yr-registration-stage">
							<motion.span
								{...reveal(activePage === 1, 0.04)}
								className="yr-kicker"
							>
								FIRST ARRIVAL · NORTHWARD
							</motion.span>
							<motion.p
								{...reveal(activePage === 1, 0.14)}
								className="yr-registration-intro"
							>
								<strong>{registrationDateLabel || "那一天"}</strong>
								<br />
								这一天很特别，你第一次来到向北
							</motion.p>
							<motion.p
								{...reveal(activePage === 1, 0.38)}
								className="yr-registration-days-copy"
							>
								到今天，向北已经陪伴了你{" "}
								<strong>{registrationDayCount ?? "—"}</strong> 天了
							</motion.p>
							<motion.p
								{...reveal(activePage === 1, 0.48)}
								className="yr-registration-caption"
							>
								从那天起，向北一直陪伴着你度过大学时光
							</motion.p>
						</div>
					</section>

					{/* Slide 2: Footprint over 3D Qinghu Lake & Swimming Swans */}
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
								QINGHU LAKE · {SLIDE_META[2].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 2, 0.1)}
								className="yr-title"
							>
								那些来过的日子，
								<br />
								<em>你还记得吗？</em>
							</motion.h2>
							<motion.div
								{...reveal(activePage === 2, 0.16)}
								className="yr-footprint-hero"
							>
								<div className="yr-footprint-stat">
									<span className="yr-footprint-stat-label">全年在线</span>
									<div className="yr-mega-num">
										<CountUpNumber
											value={report.footprint.activeDays}
											active={activePage === 2}
										/>
										<small>天</small>
									</div>
								</div>
								<div className="yr-footprint-badges">
									<span className="yr-pill-gold">
										占 {YEAR} 全年 {coverage}%
									</span>
									<span className="yr-pill-cyan">
										最长连续在线 {report.footprint.longestStreakDays} 天
									</span>
								</div>
							</motion.div>
							<motion.div {...reveal(activePage === 2, 0.24)}>
								<YearConstellationMatrix
									activeDays={report.footprint.activeDays}
									longestStreak={report.footprint.longestStreakDays}
									onlineDateBitmap={report.footprint.onlineDateBitmap}
									active={activePage === 2}
								/>
							</motion.div>
							<motion.p {...reveal(activePage === 2, 0.32)} className="yr-copy">
								{activeDaysCopy(report.footprint.activeDays)}
								{report.footprint.longestStreakDays > 2 && (
									<span className="yr-copy-dim yr-streak-copy">
										{streakCopy(report.footprint.longestStreakDays)}
									</span>
								)}
							</motion.p>
						</div>
					</section>

					{/* Slide 3: Active Period against Dynamic 3D Sky & Lighting */}
					<section
						ref={setSlideRef(3)}
						data-slide-index={3}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.h2
								{...reveal(activePage === 3, 0.1)}
								className="yr-title"
							>
								{weekdayReflection(report.footprint.activeWeekday) && (
									<span className="yr-weekday-note">
										翻过这一年的日历
										<br />
										<em>{weekdayName(report.footprint.activeWeekday)}</em>
										常常见到你
									</span>
								)}
							</motion.h2>
							<motion.div {...reveal(activePage === 3, 0.18)}>
								<CelestialAstrolabe
									visual={periodVisual}
									active={activePage === 3}
								/>
							</motion.div>
							<motion.p {...reveal(activePage === 3, 0.28)} className="yr-copy">
								{latestMoment ? (
									<>
										<span className="yr-latest-review-line">
											<strong>{latestMoment}</strong>，你还来过向北
										</span>
										<span className="yr-copy-dim yr-streak-copy">
											{latestActiveHourReflection(
												report.footprint.latestActiveHour,
											)}
										</span>
									</>
								) : (
									periodCopy(report.footprint.frequentActivePeriod)
								)}
							</motion.p>
						</div>
					</section>

					{/* Slide 4: Study Hours below 3D Dingxin Tower */}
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
								DINGXIN TOWER · {SLIDE_META[4].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 4, 0.1)}
								className="yr-title"
							>
								一堂又一堂课
								<br />
								<em>陪你走过这一年</em>
							</motion.h2>
							{studyHasData ? (
								<motion.div
									{...reveal(activePage === 4, 0.18)}
									className="yr-ticket-inner"
								>
									<div className="yr-ticket-top">
										<span>JLU ACADEMIC PASS · 求实创新</span>
									</div>
									<p className="yr-ticket-courses">
										这一年，你上了 <b>{report.study.courseCount}</b> 门课
									</p>
									<div className="yr-hero-metric-val">
										<CountUpNumber
											value={studyHours}
											decimals={1}
											active={activePage === 4}
										/>
										<small>小时</small>
									</div>
									<p className="yr-ticket-sub">
										约等于连看 <b>{studyMovies}</b> 部电影的专注时光
									</p>
									{studyPct != null && (
										<div className="yr-gauge-inline">
											<div className="yr-gauge-head">
												<span>
													超过了 <strong>{percentageText(studyPct)}%</strong>{" "}
													的同学
												</span>
											</div>
											<div className="yr-gauge-track">
												<motion.div
													className="yr-gauge-fill"
													initial={{ width: 0 }}
													animate={{
														width:
															activePage === 4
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
									{...reveal(activePage === 4, 0.18)}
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
											? "课表已经导入，\n只是这一年还没有可统计的课程。"
											: "这一年，你还没有导入课表。\n那些上课的日子，先留在记忆里。"}
									</p>
								</motion.div>
							)}
						</div>
					</section>

					{/* Slide 5: Campus Waypoints below 3D Geoscience Palace */}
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
								GEOSCIENCE PALACE · 长春坐落在吉林大学里
							</motion.span>
							<motion.h2
								{...reveal(activePage === 5, 0.1)}
								className="yr-title"
							>
								那些熟悉的名字
								<br />
								<em>也留在了课表里</em>
							</motion.h2>
							<motion.div
								{...reveal(activePage === 5, 0.18)}
								className="yr-waypoint-list"
							>
								<div className="yr-waypoint-item">
									<div className="yr-waypoint-pin yr-pin-cyan">
										<span className="yr-pin-pulse" aria-hidden="true" />
										<FiMapPin aria-hidden="true" />
									</div>
									<div className="yr-waypoint-body">
										<span>
											{report.study.topClassBuilding ? (
												<>
													你常去
													<strong className="yr-waypoint-inline">
														「{report.study.topClassBuilding}」
													</strong>
												</>
											) : (
												"还没有教学楼记录"
											)}
										</span>
									</div>
								</div>
								<div className="yr-waypoint-connector" aria-hidden="true" />
								<div className="yr-waypoint-item">
									<div className="yr-waypoint-pin yr-pin-gold">
										<span className="yr-pin-pulse" aria-hidden="true" />
										<FiBookOpen aria-hidden="true" />
									</div>
									<div className="yr-waypoint-body">
										<strong>
											{report.study.topClassNameByMinutes
												? `「${report.study.topClassNameByMinutes}」`
												: "还没有课程记录"}
										</strong>
										{report.study.topClassNameByMinutes && (
											<span>是陪伴了你最久的一门课</span>
										)}
									</div>
								</div>
							</motion.div>
							<motion.div {...reveal(activePage === 5, 0.26)}>
								<JluCampusMarquee />
							</motion.div>
						</div>
					</section>

					{/* Slide 6: Creation Posts along 3D Golden Ginkgo Avenue */}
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
								GINKGO AVENUE · {SLIDE_META[6].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 6, 0.1)}
								className="yr-title"
							>
								写下当时的想法
								<br />
								<em>也留住了那一刻</em>
							</motion.h2>
							<motion.div
								{...reveal(activePage === 6, 0.16)}
								className="yr-glass-grid yr-glass-grid--2"
							>
								<div className="yr-glass-stat">
									<span className="yr-stat-label">今年发表</span>
									<strong>
										<CountUpNumber
											value={report.creation.postCount}
											active={activePage === 6}
										/>
										<small>篇帖子</small>
									</strong>
								</div>
								<div className="yr-glass-stat">
									<span className="yr-stat-label">今年收获</span>
									<strong className="yr-accent-cyan">
										<CountUpNumber
											value={
												report.creation.postLikeReceived +
												report.creation.postFavoriteReceived
											}
											active={activePage === 6}
										/>
										<small>次点赞与收藏</small>
									</strong>
									<p className="yr-stat-detail">
										{report.creation.postLikeReceived} 次点赞 ·{" "}
										{report.creation.postFavoriteReceived} 次收藏
									</p>
								</div>
							</motion.div>
							{topPost ? (
								<motion.article
									{...reveal(activePage === 6, 0.26)}
									className="yr-quote-card"
								>
									<p className="yr-quote-intro">还记得你发表的那篇</p>
									<p className="yr-quote-text">“{topPost.title || "无标题"}”</p>
									{topPostCover && (
										<img
											className="yr-quote-cover"
											src={topPostCover}
											alt=""
											loading="lazy"
										/>
									)}
									{topPost.contentSummary && (
										<p className="yr-quote-excerpt">
											“{topPost.contentSummary}……”
										</p>
									)}
									<p className="yr-quote-summary">
										它被浏览了 <b>{topPost.pv.toLocaleString()}</b> 次，
										<br />
										这一年里，它被看见的次数最多。
									</p>
									<p className="yr-quote-reflection">
										再读到这里，
										<br />
										还记得当时的心情吗？
									</p>
								</motion.article>
							) : (
								<motion.div
									{...reveal(activePage === 6, 0.26)}
									className="yr-empty-glass"
								>
									<strong>这一年还没有发表帖子</strong>
									<p>
										也许有些事，还没来得及写下。
										<br />
										下次想分享的时候，再说给大家听。
									</p>
								</motion.div>
							)}
						</div>
					</section>

					{/* Slide 7: Echo Activity Rings over 3D Campus Plaza */}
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
								RESONANCE · {SLIDE_META[7].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 7, 0.1)}
								className="yr-title"
							>
								你曾留下的话
								<br />
								<em>也等来过回应</em>
							</motion.h2>
							<motion.div {...reveal(activePage === 7, 0.18)}>
								<EchoActivityRings
									comments={report.creation.commentCount}
									likes={report.creation.commentLikeReceived}
									replies={report.connection.replyReceivedCount}
									rateLikes={report.creation.rateCommentLikeReceived ?? 0}
									active={activePage === 7}
								/>
							</motion.div>
							<motion.p {...reveal(activePage === 7, 0.28)} className="yr-copy">
								{report.creation.commentCount ||
								report.connection.replyReceivedCount ||
								report.creation.commentLikeReceived ||
								report.creation.rateCommentLikeReceived
									? "一句评论，一次回复，\n现在回头看，也是一段有来有往"
									: "这一年，还没有记下这些互动。\n下次看到想回应的话题，再聊一聊"}
							</motion.p>
						</div>
					</section>

					{/* Slide 8: Ratings Collector Showcase against 3D Skyline */}
					<section
						ref={setSlideRef(8)}
						data-slide-index={8}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-editorial">
							<motion.span
								{...reveal(activePage === 8, 0.04)}
								className="yr-kicker"
							>
								NORTHWARD RATING · {SLIDE_META[8].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 8, 0.1)}
								className="yr-title"
							>
								那些喜欢与不喜欢
								<br />
								<em>你都认真说过</em>
							</motion.h2>
							<motion.p
								{...reveal(activePage === 8, 0.16)}
								className="yr-copy yr-rating-summary"
							>
								{report.creation.rateCount > 0 ? (
									<>
										这一年，你为 <strong>{report.creation.rateCount}</strong>{" "}
										个校园里的事物
										<br />
										留下了自己的评价
									</>
								) : (
									"这一年，还没有留下评分\n下次遇到想分享的体验，\n再写下你的感受"
								)}
							</motion.p>
							<motion.div
								{...reveal(activePage === 8, 0.24)}
								className="yr-vinyl-stack"
							>
								<RatingCollectorCard
									tag="★ 年度偏爱 · 最高评分"
									title={report.creation.highestRatedSubjectTitle}
									score={report.creation.highestRatedScore}
									comment={report.creation.highestRatedCommentSummary}
									cover={safeImageUrl(
										report.creation.highestRatedSubjectCoverUrl,
									)}
									tone="high"
								/>
								<RatingCollectorCard
									tag="✦ 诚实锐评 · 最低评分"
									title={report.creation.lowestRatedSubjectTitle}
									score={report.creation.lowestRatedScore}
									comment={report.creation.lowestRatedCommentSummary}
									cover={safeImageUrl(
										report.creation.lowestRatedSubjectCoverUrl,
									)}
									tone="low"
								/>
							</motion.div>
						</div>
					</section>

					{/* Slide 9: Connection over 3D Illuminated Landmark Light-Arcs */}
					<section
						ref={setSlideRef(9)}
						data-slide-index={9}
						className="yr-slide yr-slide--stage"
					>
						<div className="yr-content yr-content-center yr-editorial">
							<motion.span
								{...reveal(activePage === 9, 0.04)}
								className="yr-kicker"
							>
								CAMPUS NETWORK · {SLIDE_META[9].landmark}
							</motion.span>
							<motion.h2
								{...reveal(activePage === 9, 0.1)}
								className="yr-title yr-title-center"
							>
								从一个陌生的昵称
								<br />
								<em>到一次有来有往</em>
							</motion.h2>
							<motion.div {...reveal(activePage === 9, 0.16)}>
								<ConstellationVisual
									count={report.connection.connectedUserCount}
									connections={connBreakdown}
									active={activePage === 9}
								/>
							</motion.div>
							<motion.p
								{...reveal(activePage === 9, 0.24)}
								className="yr-copy yr-connection-copy"
							>
								{report.connection.connectedUserCount > 0
									? "一次回应，一句问候，\n你们在向北，慢慢有了联系"
									: "有些相遇，还在路上。\n下次来时，也许就有了新的联系"}
							</motion.p>
						</div>
					</section>

					{/* Slide 10: Finale 3D Holographic Collector Card */}
					<section
						ref={setSlideRef(10)}
						data-slide-index={10}
						className="yr-slide yr-slide--finale"
					>
						<div className="yr-content yr-content-center yr-portrait-wrap">
							<motion.div
								{...reveal(activePage === 10, 0.08, 28)}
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
										<div className="yr-poster-top">向北{YEAR}年度画像</div>
										<div className="yr-poster-intro">
											<div className="yr-poster-artwork">
												<Suspense
													fallback={
														<div className="yr-poster-artwork-fallback" />
													}
												>
													<PortraitArtwork
														code={portrait.code}
														active={activePage === 10}
													/>
												</Suspense>
											</div>
											<div className="yr-poster-copy">
												<div className="yr-poster-user">
													<img
														src={avatar}
														alt=""
														onError={(e) => {
															e.currentTarget.src = "/avatars/default.png";
														}}
													/>
													<span title={name}>{name}</span>
												</div>
												<p className="yr-poster-intro-copy">
													{portraitIntro(portrait)
														.split(/(\d+(?:\.\d+)?%?)/g)
														.filter(Boolean)
														.map((part, index) =>
															/\d/.test(part) ? (
																<strong key={`${part}-${index}`}>{part}</strong>
															) : (
																part
															),
														)}
												</p>
												<h2 className="yr-poster-title">{portrait.name}</h2>
											</div>
										</div>
										<div className="yr-poster-body">
											{portrait.body.split("\n\n").map((paragraph) => (
												<p key={paragraph}>{paragraph}</p>
											))}
										</div>
										<div className="yr-poster-foot">
											<div className="yr-poster-brand">
												<img src="/brand/logo.png" alt="向北" />
												<div className="yr-poster-brand-copy">
													<strong>向北 · 吉大校园社区</strong>
													<small>{YEAR} 年度回顾</small>
												</div>
											</div>
											<a
												className="yr-poster-site"
												href="https://northward.zone"
											>
												northward.zone
											</a>
										</div>
									</div>
								</HoloTiltCard>
							</motion.div>

							<motion.div
								{...reveal(activePage === 10, 0.22)}
								className="yr-poster-actions"
							>
								<button
									type="button"
									className="yr-btn-ghost"
									onClick={() => jumpTo(0)}
									aria-label="回到封面重温"
								>
									<FiRotateCcw aria-hidden="true" />
									<span>重温</span>
								</button>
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
										{exportState === "saving" ? "正在生成…" : "保存海报"}
									</span>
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
		periodEnd?: string | null;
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
				periodEnd: "2027-01-01T00:00:00+08:00[Asia/Shanghai]",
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
					setState({
						kind: "ready",
						report: response.report,
						profile,
						periodEnd: response.periodEnd,
					});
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
	return (
		<ReportExperience
			report={state.report}
			profile={state.profile}
			periodEnd={state.periodEnd}
		/>
	);
}
