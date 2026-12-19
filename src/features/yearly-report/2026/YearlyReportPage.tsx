import { useEffect, useRef, useState } from "react";
import { activeDaysCopy, periodCopy, portraitFor, streakCopy, type UserProfile, type YearlyReport } from "./data-2026";
import { getMyProfile, getMyYearlyReport } from "./api";

const YEAR = 2026;
const PAGE_COUNT = 10;

function PageChrome(_props: { stage?: string }) {
	return <><div className="yearly-app-brand" aria-label="向北"><img src="/brand/logo.png" alt="" /><span>向北</span></div><div className="yearly-report-mark">NORTHWARD / {YEAR}</div></>;
}
function SnowField() { return <div className="yearly-snow-field" aria-hidden="true"><i /><i /><i /><i /><i /></div>; }
function Stat({ value, label, accent = "" }: { value: string | number; label: string; accent?: string }) { return <div className={`yearly-stat ${accent}`}><strong>{value}</strong><span>{label}</span></div>; }
function ReportLoading() { return <main className="yearly-report yearly-state-page"><div className="yearly-loader-orbit"><span>✦</span></div><p>正在打开你的 {YEAR}</p><strong>向北年度回顾</strong><small>正在读取这一年的足迹</small></main>; }
function ReportFallback({ retry, error = false }: { retry: () => void; error?: boolean }) { return <main className="yearly-report yearly-state-page"><PageChrome /><SnowField /><div className="yearly-fallback-card"><div className="yearly-fallback-mark">NORTHWARD / {YEAR}</div><div className="yearly-fallback-icon">{error ? "↻" : "✦"}</div><h1>{error ? "这一页暂时没有打开" : "这一年，还没有报告"}</h1><p>{error ? "向北没有顺利读到你的年度回顾，请再试一次。" : "这一年，你还没有在向北留下足够的足迹。等下一次故事开始，我们再一起翻开它。"}</p><button type="button" onClick={retry}>{error ? "重新加载" : "再试一次"}</button></div></main>; }
function safeImage(value?: string | null) { return value && /^(https?:\/\/|\/)/i.test(value) ? value : ""; }
function RatingCard({ title, score, cover }: { title?: string; score?: number; cover?: string }) { return <div className="yearly-rating-card"><div className="yearly-rating-image">{cover ? <img src={cover} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <span>✦</span>}</div><div><span className="yearly-muted">评分对象</span><strong>{title || "暂无评分对象"}</strong><b>{score == null ? "—" : `${score} 分`}</b></div></div>; }

function ReportPages({ report, profile }: { report: YearlyReport; profile: UserProfile }) {
	const [ready, setReady] = useState(false);
	const [page, setPage] = useState(0);
	const portraitRef = useRef<HTMLElement>(null);
	const portrait = portraitFor(report.portrait?.code);
	const name = profile.nickname?.trim() || "向北同学";
	const avatar = safeImage(profile.avatar) || "/avatars/default.png";
	const topPost = report.creation.topViewedPosts?.[0];
	const studyHasData = report.study.hasSchedule && report.study.courseCount > 0;

	const exportPortrait = () => {
		const node = portraitRef.current;
		if (!node) return;
		const canvas = document.createElement("canvas");
		canvas.width = 1080;
		canvas.height = 1680;
		const context = canvas.getContext("2d");
		if (!context) return;
		context.fillStyle = "#eaf7ff";
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.fillStyle = "#0d4d7a";
		context.font = "bold 86px serif";
		context.fillText(portrait.name, 90, 270);
		context.font = "34px sans-serif";
		context.fillStyle = "#42677f";
		context.fillText(name, 90, 150);
		context.fillText(portrait.tagline, 90, 350);
		portrait.body.split("。", 2).filter(Boolean).forEach((line, index) => context.fillText(`${line}。`, 90, 500 + index * 52));
		context.font = "bold 28px sans-serif";
		context.fillStyle = "#1e7fbd";
		context.fillText(`向北 · ${YEAR} 年度回顾`, 90, 1530);
		const link = document.createElement("a");
		link.download = `向北-${YEAR}-年度画像.png`;
		link.href = canvas.toDataURL("image/png");
		link.click();
	};

	return <main className={`yearly-report ${ready ? "is-ready" : ""}`}>
		{!ready && <button className="yearly-loader" onClick={() => setReady(true)} aria-label="进入年度报告"><div className="yearly-loader-orbit"><span>✦</span></div><p>你的 {YEAR} 已经准备好</p><strong>向北年度回顾</strong><small>轻触进入</small></button>}
		<div className="yearly-progress" aria-label={`第 ${page + 1} 页，共 ${PAGE_COUNT} 页`}>{Array.from({ length: PAGE_COUNT }, (_, index) => <span className={index === page ? "active" : ""} key={index} />)}</div>
		<div className="yearly-pages" onScroll={(event) => setPage(Math.min(PAGE_COUNT - 1, Math.round(event.currentTarget.scrollTop / event.currentTarget.clientHeight)))}>
			<section className="yearly-page yearly-cover"><PageChrome /><SnowField /><div className="yearly-kicker">NORTHWARD / {YEAR}</div><div className="yearly-avatar"><img src={avatar} alt="" /></div><p className="yearly-eyebrow">你好，{name}</p><h1>你的这一年<br /><em>落在向北。</em></h1><p className="yearly-subtitle">这一年，你在向北留下了自己的足迹</p><div className="yearly-swipe">上划，翻开这一年 <span>↑</span></div></section>
			<section className="yearly-page yearly-footprint"><PageChrome stage="足迹" /><SnowField /><h2>你来过的地方，<br /><em>都算数。</em></h2><div className="yearly-big-number">{report.footprint.activeDays}<small>天</small></div><p>{activeDaysCopy(report.footprint.activeDays)}</p><div className="yearly-stats-row"><Stat value={report.footprint.longestStreakDays} label="最长连续天数" /><Stat value={report.footprint.activeDays} label="活跃日" accent="blue" /></div><p className="yearly-note">{streakCopy(report.footprint.longestStreakDays)}</p></section>
			<section className="yearly-page yearly-period"><PageChrome stage="足迹" /><SnowField /><div className="yearly-period-symbol">✦</div><h2>你最常在<br /><em>{report.footprint.frequentActivePeriod || "校园"}</em> 出现。</h2><p>{periodCopy(report.footprint.frequentActivePeriod)}</p><div className="yearly-period-line" /></section>
			<section className="yearly-page yearly-study"><PageChrome stage="学习" /><h2>把校园走成<br /><em>自己的地图。</em></h2>{studyHasData ? <><div className="yearly-stats-row"><Stat value={report.study.courseCount} label="门课程" /><Stat value={report.study.classMinutesExceededUserPercentage == null ? "—" : `${report.study.classMinutesExceededUserPercentage}%`} label="超过的用户" accent="blue" /></div><p className="yearly-minutes"><b>{(report.study.totalClassMinutes / 60).toFixed(1)}</b> 小时<br /><span>{report.study.totalClassMinutes} 分钟 · 坐在课表里的时间</span></p></> : <div className="yearly-empty"><strong>{report.study.hasSchedule ? "课表已经到了这里" : "还没有导入课表"}</strong><p>{report.study.hasSchedule ? "这一年，你的课表里还没有可统计的课程。" : "这一年，你还没有把课表交给向北。"}</p></div>}<p>每一门课、每一次经过，都把校园变成了你自己的地图。</p></section>
			<section className="yearly-page yearly-study-detail"><PageChrome stage="学习" /><h2>你常去的地方，<br /><em>也有熟悉的名字。</em></h2><div className="yearly-detail-list"><span>最常去的教学楼</span><strong>{report.study.topClassBuilding || "还没有教学楼记录"}</strong><span>累计时间最多的课程</span><strong>{report.study.topClassNameByMinutes || "还没有课程记录"}</strong></div><p>{studyHasData ? "课表里的时间，最后都变成了可以回看的坐标。" : "等下一次课表被填满，这张地图还会继续展开。"}</p></section>
			<section className="yearly-page yearly-creation"><PageChrome stage="创作" /><h2>你把想法写下来，<br /><em>它就有了回声。</em></h2><div className="creation-grid"><Stat value={report.creation.postCount} label="篇帖子" /><Stat value={report.creation.postLikeReceived} label="收到赞" accent="blue" /><Stat value={report.creation.postFavoriteReceived} label="被收藏" accent="gold" /></div>{topPost ? <div className="yearly-quote">“{topPost.title || "无标题"}”<small>全年最高浏览 · {topPost.pv} 次</small></div> : <div className="yearly-empty"><strong>这一年还没有发表帖子</strong><p>有些想法还在心里，等你准备好再写下来。</p></div>}</section>
			<section className="yearly-page yearly-creation-detail"><PageChrome stage="创作" /><h2>你的回应，<br /><em>也被认真接住。</em></h2><div className="creation-grid"><Stat value={report.creation.commentCount} label="条评论" /><Stat value={report.creation.commentLikeReceived} label="收到评论赞" accent="blue" /><Stat value={report.creation.rateCount} label="个评分对象" accent="gold" /></div><p>{report.creation.commentCount || report.creation.rateCount ? "你在别人的故事里留下了回应，也把自己的判断留了下来。" : "这一年还没有留下评论或评分记录。"}</p></section>
			<section className="yearly-page yearly-ratings"><PageChrome stage="创作" /><h2>你给出的分数，<br /><em>留下了自己的标准。</em></h2><div className="yearly-rating-grid"><RatingCard title={report.creation.highestRatedSubjectTitle} score={report.creation.highestRatedScore} cover={safeImage(report.creation.highestRatedSubjectCoverUrl)} /><RatingCard title={report.creation.lowestRatedSubjectTitle} score={report.creation.lowestRatedScore} cover={safeImage(report.creation.lowestRatedSubjectCoverUrl)} /></div><p>{report.creation.rateCount ? `这一年，你给 ${report.creation.rateCount} 个对象留下了分数。` : "这一年还没有留下评分对象。"}</p></section>
			<section className="yearly-page yearly-connection"><PageChrome stage="互联" /><SnowField /><h2>有人读到你的话，<br /><em>也有人记住了你。</em></h2><div className="connection-orbit"><div className="orbit-ring ring-one" /><div className="orbit-ring ring-two" /><strong>{report.connection.connectedUserCount}<small> 位</small></strong><span>这一年与你<br />有过交集的人</span></div><div className="connection-foot"><b>{report.connection.replyReceivedCount}</b> 次回复被你收到 <span>✦</span></div><p>{report.connection.connectedUserCount ? "每一次互动，都让校园变得更近一点。" : "这一年还没有统计到联系对象，故事也可以从下一次回应开始。"}</p></section>
			<section ref={portraitRef} className="yearly-page yearly-portrait"><PageChrome stage="画像" /><div className="portrait-card"><div className="portrait-top"><span>YOUR {YEAR} PORTRAIT</span><span>向北</span></div><div className="portrait-avatar"><img src={avatar} alt="" /></div><p className="portrait-name">{name}</p><div className="yearly-portrait-art"><img src={portrait.image} alt="" /></div><h2>{portrait.name}</h2><p className="portrait-tagline">{portrait.tagline}</p><div className="portrait-rule" /><p className="portrait-body">{portrait.body}</p><div className="portrait-signature">向北年度回顾 <span>{YEAR}</span></div></div><button className="portrait-download" onClick={exportPortrait}>下载我的画像 <span>↓</span></button></section>
		</div>
	</main>;
}

export default function YearlyReportPage() {
	const [state, setState] = useState<{ kind: "loading" | "ready" | "empty" | "error"; report?: YearlyReport; profile?: UserProfile }>({ kind: "loading" });
	const [retry, setRetry] = useState(0);
	useEffect(() => {
		let active = true;
		setState({ kind: "loading" });
		Promise.all([getMyYearlyReport(YEAR), getMyProfile()]).then(([response, profile]) => {
			if (!active) return;
			if (!response.available || !response.report) setState({ kind: "empty" });
			else setState({ kind: "ready", report: response.report, profile });
		}).catch(() => { if (active) setState({ kind: "error" }); });
		return () => { active = false; };
	}, [retry]);
	if (state.kind === "loading") return <ReportLoading />;
	if (state.kind === "empty") return <ReportFallback retry={() => setRetry((value) => value + 1)} />;
	if (state.kind === "error" || !state.report || !state.profile) return <ReportFallback error retry={() => setRetry((value) => value + 1)} />;
	return <ReportPages report={state.report} profile={state.profile} />;
}
