import { useRef, useState } from "react";
import { yearlyReport2026 } from "./data-2026";
import type { YearlyReportData } from "./data-2026";

const data: YearlyReportData = yearlyReport2026;

function SwanMark() {
	return (
		<div className="yearly-swan-mark" aria-label="吉林大学">
			<span>吉大</span>
			<svg viewBox="0 0 80 42" aria-hidden="true">
				<path d="M6 30c16-17 26-22 38-18 8 3 11 11 19 11 5 0 8-2 11-6-1 10-8 16-17 16H6Z" />
				<path d="M39 15c3-8 9-11 15-10-2 4-5 7-10 9" />
			</svg>
		</div>
	);
}

function SnowField() {
	return <div className="yearly-snow-field" aria-hidden="true"><i /><i /><i /><i /><i /></div>;
}

function Stat({ value, label, accent = "" }: { value: string | number; label: string; accent?: string }) {
	return <div className={`yearly-stat ${accent}`}><strong>{value}</strong><span>{label}</span></div>;
}

export default function YearlyReportPage() {
	const [ready, setReady] = useState(false);
	const [page, setPage] = useState(0);
	const portraitRef = useRef<HTMLElement>(null);

	const exportPortrait = async () => {
		const node = portraitRef.current;
		if (!node) return;
		const canvas = document.createElement("canvas");
		const width = 1080;
		const height = 1680;
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		ctx.fillStyle = "#eaf7ff";
		ctx.fillRect(0, 0, width, height);
		ctx.fillStyle = "#0d4d7a";
		ctx.font = "bold 86px serif";
		ctx.fillText(data.portrait.name, 90, 270);
		ctx.font = "34px sans-serif";
		ctx.fillStyle = "#42677f";
		ctx.fillText(data.user.name, 90, 150);
		ctx.fillText(data.portrait.tagline, 90, 350);
		ctx.font = "30px sans-serif";
		const lines = ["你总能在热闹之外，找到值得留下的那一帧。", "你的向北像一本轻轻翻过的校园手账，", "里面有夜路、雪声、朋友和不急着说完的话。"];
		lines.forEach((line, index) => ctx.fillText(line, 90, 500 + index * 52));
		ctx.font = "bold 28px sans-serif";
		ctx.fillStyle = "#1e7fbd";
		ctx.fillText("向北 · 2026 年度回顾", 90, 1530);
		const link = document.createElement("a");
		link.download = "向北-2026-年度画像.png";
		link.href = canvas.toDataURL("image/png");
		link.click();
	};

	return (
		<main className={`yearly-report ${ready ? "is-ready" : ""}`}>
			{!ready && <button className="yearly-loader" onClick={() => setReady(true)} aria-label="进入年度报告">
				<div className="yearly-loader-orbit"><span>✦</span></div>
				<p>正在打开你的 2026</p><strong>向北年度回顾</strong><small>轻触进入</small>
			</button>}
			<div className="yearly-progress" aria-label={`第 ${page + 1} 页，共 6 页`}>{Array.from({ length: 6 }, (_, index) => <span className={index === page ? "active" : ""} key={index} />)}</div>
			<div className="yearly-pages" onScroll={(event) => setPage(Math.round(event.currentTarget.scrollTop / event.currentTarget.clientHeight))}>
				<section className="yearly-page yearly-cover"><SwanMark /><SnowField /><div className="yearly-kicker">NORTHWARD / 2026</div><div className="yearly-avatar"><img src={data.user.avatar} alt="" /></div><p className="yearly-eyebrow">你好，{data.user.name}</p><h1>你的这一年<br /><em>落在向北。</em></h1><p className="yearly-subtitle">{data.user.subtitle}</p><div className="yearly-swipe">上划，翻开这一年 <span>↑</span></div></section>
				<section className="yearly-page yearly-footprint"><SwanMark /><SnowField /><div className="yearly-page-label">01 / 使用足迹</div><h2>你来过的地方，<br /><em>都算数。</em></h2><div className="yearly-big-number">{data.footprint.activeDays}<small>天</small></div><p>{data.footprint.caption}</p><div className="yearly-stats-row"><Stat value={data.footprint.streak} label="最长连续天数" /><Stat value="22:00" label="最常活跃时段" accent="blue" /></div></section>
				<section className="yearly-page yearly-study"><SwanMark /><div className="yearly-page-label">02 / 学习生活</div><h2>把校园走成<br /><em>自己的地图。</em></h2><div className="yearly-stats-row"><Stat value={data.study.courseCount} label="门课程" /><Stat value={`${data.study.classMinutesExceededUserPercentage}%`} label="超过的用户" accent="blue" /></div><p className="yearly-minutes"><b>{(data.study.totalClassMinutes / 60).toFixed(1)}</b> 小时<br /><span>{data.study.totalClassMinutes} 分钟 · 坐在课表里的时间</span></p><div className="yearly-route"><div className="route-line" /><span>教学楼</span><strong>{data.study.building}</strong></div><p>{data.study.caption}</p></section>
				<section className="yearly-page yearly-creation"><SwanMark /><div className="yearly-page-label">03 / 内容创作</div><h2>你把想法写下来，<br /><em>它就有了回声。</em></h2><div className="creation-grid"><Stat value={data.creation.posts} label="篇帖子" /><Stat value={data.creation.comments} label="条评论" accent="blue" /><Stat value={data.creation.likes} label="收到赞" accent="gold" /><Stat value={data.creation.favorites} label="被收藏" /></div><div className="yearly-quote">“{data.creation.topPost}”<small>是你这一年最受注目的标题</small></div><p>{data.creation.rating}</p></section>
				<section className="yearly-page yearly-connection"><SwanMark /><SnowField /><div className="yearly-page-label">04 / 互动与联系</div><h2>有人读到你的话，<br /><em>也有人记住了你。</em></h2><div className="connection-orbit"><div className="orbit-ring ring-one" /><div className="orbit-ring ring-two" /><strong>{data.connection.people}<small> 位</small></strong><span>这一年与你<br />有过交集的人</span></div><div className="connection-foot"><b>{data.connection.replies}</b> 次回复被你收到 <span>✦</span></div><p>{data.connection.caption}</p></section>
				<section ref={portraitRef} className="yearly-page yearly-portrait"><SwanMark /><div className="portrait-card"><div className="portrait-top"><span>YOUR 2026 PORTRAIT</span><span>向北</span></div><div className="portrait-avatar"><img src={data.user.avatar} alt="" /></div><p className="portrait-name">{data.user.name}</p><h2>{data.portrait.name}</h2><p className="portrait-tagline">{data.portrait.tagline}</p><div className="portrait-rule" /><p className="portrait-body">{data.portrait.body}</p><div className="portrait-signature">向北年度回顾 <span>2026</span></div></div><button className="portrait-download" onClick={exportPortrait}>下载我的画像 <span>↓</span></button></section>
			</div>
		</main>
	);
}
