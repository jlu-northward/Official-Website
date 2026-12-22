export type ToolCategoryId =
	"campus" | "academic" | "services" | "library" | "utilities";

export interface CampusLink {
	name: string;
	href: string;
	description: string;
	icon: string;
	keywords?: string;
}

export interface ToolCategory {
	id: ToolCategoryId;
	name: string;
	description: string;
	icon: string;
	links: CampusLink[];
}

// Based on the App navigation, with additional website service links.
export const toolCategories: ToolCategory[] = [
	{
		id: "campus",
		name: "常用入口",
		description: "从这里，连接吉大生活。",
		icon: "campus",
		links: [
			{
				name: "吉大官网",
				href: "https://www.jlu.edu.cn",
				description: "学校资讯与官方信息",
				icon: "campus",
			},
			{
				name: "校内OA通知",
				href: "https://oa.jlu.edu.cn",
				description: "及时了解校内通知",
				icon: "news",
				keywords: "OA 办公",
			},
			{
				name: "向北 App 官网",
				href: "https://northward.zone",
				description: "吉大人自己的校园社区",
				icon: "northward",
			},
			{
				name: "吉大 3D 地图",
				href: "https://map.jlu.edu.cn/",
				description: "浏览吉林大学校园地图",
				icon: "campus",
			},
		],
	},
	{
		id: "academic",
		name: "教务与事务",
		description: "选课、考试与学习中的大小事。",
		icon: "academic",
		links: [
			{
				name: "智慧校园",
				href: "https://i.jlu.edu.cn/up/view?m=up#act=up/appstore/applist",
				description: "进入吉林大学智慧校园应用",
				icon: "academic",
				keywords: "智慧校园 校内应用",
			},
			{
				name: "教务管理系统",
				href: "https://iedu.jlu.edu.cn",
				description: "本科教务综合服务",
				icon: "academic",
				keywords: "选课 成绩 绩点",
			},
			{
				name: "学在吉大",
				href: "https://ilearntec.jlu.edu.cn/studycenter-web/index#/",
				description: "在线学习平台与课程资源中心",
				icon: "academic",
				keywords: "在线学习 课程资源",
			},
			{
				name: "学生选课系统",
				href: "https://icourses.jlu.edu.cn/xsxk/profile/index.html",
				description: "进入学生选课与课程管理系统",
				icon: "academic",
				keywords: "选课 课程管理",
			},
			{
				name: "本科教学信息网",
				href: "https://jwc.jlu.edu.cn",
				description: "本科教学通知与资讯",
				icon: "news",
			},
			{
				name: "本科考试工作办公室",
				href: "https://kszx.jlu.edu.cn/index.htm",
				description: "考试日历、考生报名、成绩查询与考试通知",
				icon: "file",
				keywords: "考试日历 报名 成绩查询 考试通知",
			},
			{
				name: "吉大学生邮箱",
				href: "https://mails.jlu.edu.cn/",
				description: "登录吉林大学学生邮箱",
				icon: "mail",
				keywords: "邮箱 邮件",
			},
		],
	},
	{
		id: "services",
		name: "校内服务",
		description: "把校园生活，安排得更顺手。",
		icon: "services",
		links: [
			{
				name: "校园卡平台",
				href: "https://dsf.jlu.edu.cn",
				description: "校园卡相关服务",
				icon: "card",
				keywords: "一卡通 充值",
			},
			{
				name: "体育馆预约系统",
				href: "https://ss.jlu.edu.cn/easyserpApp/index.html#/branch?clubId=26&userId=2328F15C2FFF0B5BBC08A45853FD1257",
				description: "体育场馆预约入口",
				icon: "seat",
				keywords: "体育 运动 场地 场馆 预约",
			},
			{
				name: "校外人员入校预约系统",
				href: "https://ehall.jlu.edu.cn/infoplus/form/118761951/render",
				description: "校外访客入校预约",
				icon: "users",
				keywords: "访客 来访 进校 入校 预约",
			},
			{
				name: "网络中心",
				href: "https://nic.jlu.edu.cn",
				description: "校园网络服务与指南",
				icon: "network",
			},
			{
				name: "校园网自助营业厅",
				href: "https://ip.jlu.edu.cn",
				description: "校园网络账户自助服务",
				icon: "wifi",
				keywords: "网费 IP",
			},
			{
				name: "学生工作部",
				href: "https://xsc.jlu.edu.cn",
				description: "学生工作资讯与服务",
				icon: "users",
			},
			{
				name: "勤工助学中心",
				href: "https://qgzx.jlu.edu.cn",
				description: "勤工助学相关信息",
				icon: "heart",
				keywords: "资助",
			},
			{
				name: "招生办",
				href: "https://zsb.jlu.edu.cn",
				description: "招生信息与报考指南",
				icon: "campus",
			},
			{
				name: "校外 Web VPN",
				href: "https://vpns.jlu.edu.cn",
				description: "WebVPN · 校外访问校园资源",
				icon: "globe",
				keywords: "VPN 校外 远程访问",
			},
		],
	},
	{
		id: "library",
		name: "图书馆",
		description: "给阅读与自习，留一个好位置。",
		icon: "library",
		links: [
			{
				name: "图书馆",
				href: "https://lib.jlu.edu.cn",
				description: "馆藏资源与图书馆服务",
				icon: "library",
				keywords: "借书 文献 论文",
			},
			{
				name: "图书馆书目检索系统",
				href: "https://opac.jlu.edu.cn/#/Home",
				description: "查询图书馆馆藏书目",
				icon: "book",
				keywords: "OPAC 书目 检索 馆藏 查书 找书",
			},
			{
				name: "图书馆预定座位",
				href: "https://libseat.jlu.edu.cn",
				description: "提前安排你的自习座位",
				icon: "seat",
				keywords: "预约 预约座位 自习",
			},
		],
	},
	{
		id: "utilities",
		name: "实用工具",
		description: "校园之外，也有一些好帮手。",
		icon: "utilities",
		links: [
			{
				name: "吉林大学网站导航",
				href: "https://stulenpid.cn",
				description: "发现更多校园网站",
				icon: "compass",
				keywords: "导航 网址",
			},
			{
				name: "更改地址工具包（仅限苹果）",
				href: "https://www.i4.cn/pro_pc.html",
				description: "爱思助手 · iOS 设备工具",
				icon: "phone",
				keywords: "苹果 iPhone 定位",
			},
			{
				name: "Open-JLU 奇妙工具包",
				href: "https://github.com/userElaina/Open-JLU",
				description: "来自社区的吉大开源工具集",
				icon: "code",
				keywords: "github 开源",
			},
		],
	},
];

export const toolsContent = {
	title: "吉大绩点计算 · 空教室查询 · 校园网站导航｜向北校园工具箱",
	description:
		"吉林大学校园工具箱：吉大绩点计算（可导入教务成绩表，成绩只在本地计算）、空教室查询、蹭课查询，以及教务、校园网、图书馆等常用网站导航。",
	keywords: [
		"吉大绩点计算",
		"吉林大学绩点计算",
		"吉大空教室",
		"吉林大学空教室查询",
		"吉大蹭课",
		"吉林大学教务",
		"吉林大学校园网站导航",
		"向北",
	],
	heroTitle: "校园日常，",
	heroAccent: "一处就好。",
	calculatorLoading: "正在打开绩点计算…",
	calculatorLoadError: "绩点计算组件加载失败，请重新加载页面后重试。",
	classroomLoading: "正在打开教室查询…",
	classroomLoadError: "教室查询组件加载失败，请重新加载页面后重试。",
	gpaDetailsTitle: "计算明细与说明",
	gpaDetailsDescription:
		"各门课程的学分乘以对应绩点，加总后除以总学分。未及格课程以 0 绩点计入，学分同样参与加权。仅供估算，以学校认定为准。",
	heroDescription:
		"校园网站导航、绩点计算、空教室与蹭课查询，\n把吉大生活里需要的小工具，放在你手边。",
	storageKey: "northward.tools.gpa.v1",
	gpaScopeStorageKey: "northward.tools.gpa.scope.v1",
};
