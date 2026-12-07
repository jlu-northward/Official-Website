import type { ReactNode } from "react";
import { FiArrowLeft, FiDownload } from "react-icons/fi";

type Mode = "official" | "tutoring";
const images = [
	{ title: "微信公众号", path: "/community/wx-gongzhonghao.jpg" },
	{ title: "小红书", path: "/community/xhs.jpg" },
	{ title: "抖音", path: "/community/dy.jpg" },
];
function Shell({ mode, children }: { mode: Mode; children: ReactNode }) {
	const title = mode === "official" ? "向北社群" : "学伴家教";
	return (
		<div className="community-shell">
			<header className="community-header">
				<a href="/" aria-label="返回官网">
					<FiArrowLeft /> 向北
				</a>
				<strong>{title}</strong>
				<span />
			</header>
			<main className="community-main">{children}</main>
		</div>
	);
}
function ImageCard({ title, path }: { title: string; path: string }) {
	const save = () => {
		const link = document.createElement("a");
		link.href = path;
		link.download = path.split("/").pop() || "northward.jpg";
		link.click();
	};
	return (
		<article className="community-card image-card">
			<img src={path} alt={title} />
			<div className="community-card-body">
				<h2>{title}</h2>
				<button className="community-button secondary" onClick={save}>
					<FiDownload /> 保存图片
				</button>
			</div>
		</article>
	);
}
function OfficialPage() {
	return (
		<Shell mode="official">
			<section className="community-hero">
				<span>NORTHWARD COMMUNITY</span>
				<h1>向北社群</h1>
				<p>关注向北在各个平台的动态，和更多吉大同学保持联系。</p>
			</section>
			<div className="community-grid">
				{images.map((item) => (
					<ImageCard key={item.path} {...item} />
				))}
			</div>
		</Shell>
	);
}
function TutoringPage() {
	const save = () => {
		const link = document.createElement("a");
		link.href = "/community/xuebanjiajiao.jpg";
		link.download = "xuebanjiajiao.jpg";
		link.click();
	};
	return (
		<Shell mode="tutoring">
			<section className="community-hero">
				<span>CAMPUS SERVICE</span>
				<h1>学伴家教</h1>
				<p>吉大学子自研平台，连接家教需求与同学的碎片时间。</p>
			</section>
			<article className="community-card tutoring-card">
				<img src="/community/xuebanjiajiao.jpg" alt="学伴家教二维码" />
				<div className="tutoring-copy">
					<h2>加入学伴家教</h2>
					<p>
						订单充足，收益稳定；碎片时间变现金；家教与家长双评论，信息透明。
					</p>
					<button className="community-button" onClick={save}>
						<FiDownload /> 保存二维码
					</button>
				</div>
			</article>
		</Shell>
	);
}
export default function CommunityApp({ mode }: { mode: Mode }) {
	return mode === "official" ? <OfficialPage /> : <TutoringPage />;
}
