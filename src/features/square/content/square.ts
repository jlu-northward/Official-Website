export interface SquareShortcut {
	name: string;
	icon: string;
	section?: string;
	href: string;
}

export const squareContent = {
	title: "向北广场｜吉林大学校园社区",
	description:
		"在向北广场发现校园新鲜事，探索评分榜、社团、社群、学伴家教和校园工具箱。新的内容和玩法持续上新。",
	name: "广场",
	eyebrow: "NORTHWARD · SQUARE",
	status: "持续上新",
	heading: "发现校园新鲜事",
	body: "校园里的实用工具、有趣去处，都在这里\n新的内容和玩法，也会陆续见面～",
	backHome: "返回官网",
	yearlyReport: {
		// 年度报告入口开关；修改后重新构建、发布官网生效。
		enabled: true,
		title: "你的向北年度回顾",
		description: "看看这一年，你在向北留下的足迹",
		action: "查看我的年度报告",
		href: "/2026-yearly-report",
	},
	shortcuts: [
		{
			name: "向北评分榜",
			icon: "ranking",
			section: "rating",
			href: "/rating/",
		},
		{ name: "社团大厅", icon: "people", section: "clubs", href: "/clubs/" },
		{
			name: "向北社群",
			icon: "comments",
			href: "/official/",
		},
		{
			name: "学伴家教",
			icon: "tutoring",
			href: "/tutoring/",
		},
		{ name: "工具箱", icon: "tools", section: "tools", href: "/tools/" },
	] as SquareShortcut[],
};
