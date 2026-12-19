import PageErrorBoundary from "../../components/ui/PageErrorBoundary";
import FeatureHeading from "../../components/ui/FeatureHeading";
import type { ReactNode } from "react";
import {
	FiArrowLeft,
	FiAtSign,
	FiBookOpen,
	FiClock,
	FiExternalLink,
	FiGlobe,
	FiMessageSquare,
	FiMusic,
	FiUsers,
} from "react-icons/fi";
import ImagePreview from "../../components/ui/ImagePreview";
import ImageSaveButton from "../../components/ui/ImageSaveButton";

type Mode = "official" | "tutoring";
const accounts = [
	{
		title: "微信公众号",
		path: "/community/wx-gongzhonghao.jpg",
		icon: FiAtSign,
	},
	{ title: "小红书", path: "/community/xhs.jpg", icon: FiBookOpen },
	{ title: "抖音", path: "/community/dy.jpg", icon: FiMusic },
];

function Shell({
	mode,
	children,
	mainClassName = "",
}: {
	mode: Mode;
	children: ReactNode;
	mainClassName?: string;
}) {
	return (
		<div className={`community-shell community-shell--${mode}`}>
			<header className="community-header">
				<a href="/" aria-label="返回官网">
					<FiArrowLeft /> <span>向北</span>
				</a>
				<strong>{mode === "official" ? "向北社群" : "学伴家教"}</strong>
				<span />
			</header>
			<main className={`community-main ${mainClassName}`.trim()}>
				{children}
			</main>
		</div>
	);
}

function AccountCard({ title, path, icon: Icon }: (typeof accounts)[number]) {
	return (
		<ImagePreview images={[{ src: path, alt: title }]}>
			<article className="community-card account-card">
				<img src={path} alt={title} />
				<div className="account-card-copy">
					<h2>{title}</h2>
					<p>点击查看大图，或点击右侧按钮保存</p>
				</div>
				<Icon className="account-card-icon" aria-hidden="true" />
				<div
					className="account-save-control"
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

function OfficialPage() {
	return (
		<Shell mode="official" mainClassName="community-main--official">
			<div className="community-page-content community-page-content--official">
				<FeatureHeading description="关注向北在各个平台的动态，认识更多同学" />
				<div className="community-list">
					<article className="community-card account-card">
						<img src="/brand/logo.png" alt="向北官网" />
						<div className="account-card-copy">
							<h2>向北官网</h2>
							<p className="website-url">https://northward.zone</p>
							<p>点击右侧按钮跳转官网</p>
						</div>
						<FiGlobe className="account-card-icon" aria-hidden="true" />
						<a
							className="community-icon-button"
							href="/"
							aria-label="跳转向北官网"
						>
							<FiExternalLink />
						</a>
					</article>
					{accounts.map((item) => (
						<AccountCard key={item.title} {...item} />
					))}
				</div>
			</div>
		</Shell>
	);
}

function TutoringPage() {
	const image = { src: "/community/xuebanjiajiao.jpg", alt: "学伴家教二维码" };
	return (
		<Shell mode="tutoring">
			<section className="community-page-content community-page-content--tutoring tutoring-page">
				<h1>学伴家教</h1>
				<p className="tutoring-subtitle">吉大学子自研平台</p>
				<ImagePreview images={[image]}>
					<img className="tutoring-qr" src={image.src} alt={image.alt} />
				</ImagePreview>
				<div className="tutoring-features">
					<p>
						<span>
							<FiUsers />
						</span>
						订单充足，收益稳定
					</p>
					<p>
						<span>
							<FiClock />
						</span>
						碎片时间变现金
					</p>
					<p>
						<span>
							<FiMessageSquare />
						</span>
						家教/家长双评论，信息透明
					</p>
				</div>
				<ImageSaveButton image={image} variant="community" />
			</section>
		</Shell>
	);
}

export default function CommunityApp({ mode }: { mode: Mode }) {
	return (
		<PageErrorBoundary title={mode === "official" ? "向北社群" : "学伴家教"}>
			{mode === "official" ? <OfficialPage /> : <TutoringPage />}
		</PageErrorBoundary>
	);
}
