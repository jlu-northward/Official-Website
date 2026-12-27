export interface SquareShortcut {
	name: string;
	subtitle: string;
	meta?: string;
	icon: "ranking" | "people" | "tools" | "comments" | "tutoring";
	href: string;
	tier: "spotlight" | "split" | "list";
}

export const squareContent = {
	title: "向北广场｜吉林大学校园社区",
	description:
		"在向北广场发现校园新鲜事，探索评分榜、社团、社群、学伴家教和校园工具箱。新的内容和玩法持续上新。",
	name: "广场",
	eyebrow: "NORTHWARD · SQUARE",
	heading: "校园广场",
	body: "评分、社团、校园工具与向北社群，一处直达。",
	backHome: "返回官网",
	gamesHeading: "玩一会儿",
	gamesNote: "即点即玩",
	games: [
		{
			id: "hockey",
			play: "匹配真人",
			name: "弹射冰球",
			description: "拉住、瞄准、松手。把冰球送过中线，先清空自己的半场。",
			modes: "人机练习 · 在线匹配 · 好友对战",
			href: "https://games.northward.zone/hockey/enter.html?northward=1&match=1",
			cover: "/assets/games/hockey.svg",
		},
		{
			id: "perfect-match",
			play: "开始玩",
			name: "恰好合拍",
			description: "移动、旋转、微调。让彩色形状与轮廓，恰好合拍。",
			modes: "每日挑战 · 无尽连击 · 慢慢拼",
			href: "https://games.northward.zone/perfect-match/enter.html?northward=1",
			cover: "/assets/games/perfect-match.svg",
		},
	],
	quickTools: [
		{ name: "空教室", href: "/tools/#classrooms" },
		{ name: "绩点计算", href: "/tools/#gpa" },
		{ name: "蹭课查询", href: "/tools/#courses" },
		{ name: "校园导航", href: "/tools/#navigation" },
	],
	footerNote: "NORTHWARD · 吉林大学校园社区",
	yearlyReport: {
		// 年度报告入口开关；修改后重新构建、发布官网生效。
		enabled: false,
		title: "你的向北年度回顾",
		description: "看看这一年，你在向北留下的足迹",
		action: "查看报告",
		href: "/2026-yearly-report",
	},
	shortcuts: [
		{
			name: "向北评分榜",
			subtitle: "美食、风景、自习与课程，来自吉大同学的真实锐评",
			meta: "美食 · 风景 · 运动 · 自习 · 课程",
			icon: "ranking",
			href: "/rating/",
			tier: "spotlight",
		},
		{
			name: "社团大厅",
			subtitle: "发现志趣相投的吉大社团",
			meta: "兴趣 · 招新 · 组织",
			icon: "people",
			href: "/clubs/",
			tier: "split",
		},
		{
			name: "工具箱",
			subtitle: "高频校园效率工具",
			meta: "日常必备",
			icon: "tools",
			href: "/tools/",
			tier: "split",
		},
		{
			name: "向北社群",
			subtitle: "官网、微信公众号、小红书与抖音",
			icon: "comments",
			href: "/official/",
			tier: "list",
		},
		{
			name: "学伴家教",
			subtitle: "吉大学子自研家教互助平台",
			icon: "tutoring",
			href: "/tutoring/",
			tier: "list",
		},
	] as SquareShortcut[],
};
