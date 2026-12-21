export interface YearlyReport {
	uid: number;
	year: number;
	footprint: {
		activeDays: number;
		longestStreakDays: number;
		frequentActivePeriod?: string;
	};
	study: {
		hasSchedule: boolean;
		courseCount: number;
		totalClassMinutes: number;
		classMinutesExceededUserPercentage?: number | null;
		topClassBuilding?: string;
		topClassNameByMinutes?: string;
	};
	creation: {
		postCount: number;
		topViewedPosts?: Array<{ postId: number; pv: number; title: string }>;
		postLikeReceived: number;
		postFavoriteReceived: number;
		commentCount: number;
		commentLikeReceived: number;
		rateCount: number;
		highestRatedSubjectId?: number;
		highestRatedScore?: number;
		highestRatedSubjectTitle?: string;
		highestRatedSubjectCoverUrl?: string;
		lowestRatedSubjectId?: number;
		lowestRatedScore?: number;
		lowestRatedSubjectTitle?: string;
		lowestRatedSubjectCoverUrl?: string;
	};
	connection: {
		replyReceivedCount: number;
		connectedUserCount: number;
		likeConnectedUserCount?: number;
		commentConnectedUserCount?: number;
		replyConnectedUserCount?: number;
		followConnectedUserCount?: number;
		messageConnectedUserCount?: number;
	};
	portrait: { code: string };
}

export interface YearlyReportResponse {
	available: boolean;
	year: number;
	periodStart?: string | null;
	periodEnd?: string | null;
	schemaVersion?: string | null;
	report?: YearlyReport | null;
}

export interface UserProfile {
	uid: number;
	nickname?: string | null;
	avatar?: string | null;
}

export interface PortraitInfo {
	code: string;
	name: string;
	enTitle: string;
	tagline: string;
	body: string;
	image: string;
	accent: string;
	glow: string;
}

export const portraitCopy: Record<string, PortraitInfo> = {
	SCHOLAR: {
		code: "SCHOLAR",
		name: "课表航行家",
		enTitle: "TIMETABLE NAVIGATOR",
		tagline: "把时间交给一堂又一堂课。",
		body: "你在教学楼之间走出了自己的路线。那些写进课表的日子，最后都变成了这一年的坐标。",
		image: "/rating/emoji-studying.webp",
		accent: "#5cd6ff",
		glow: "rgba(92, 214, 255, 0.32)",
	},
	CONNECTOR: {
		code: "CONNECTOR",
		name: "人群连接者",
		enTitle: "CAMPUS CONNECTOR",
		tagline: "每一次回应，都让校园更近一点。",
		body: "你和许多人产生了交集。有人读到你的话，也有人在你的这一年里留下了回声。",
		image: "/rating/emoji-hello.webp",
		accent: "#f7c96e",
		glow: "rgba(247, 201, 110, 0.34)",
	},
	REGULAR: {
		code: "REGULAR",
		name: "日常守望者",
		enTitle: "DAILY KEEPER",
		tagline: "把普通的一天，也认真地过完。",
		body: "你一次次回来，让时间有了连续的形状。熟悉的足迹，构成了最可靠的日常。",
		image: "/rating/emoji-fighting.webp",
		accent: "#72f1b8",
		glow: "rgba(114, 241, 184, 0.3)",
	},
	BALANCED: {
		code: "BALANCED",
		name: "校园漫游者",
		enTitle: "CAMPUS WANDERER",
		tagline: "在不同的方向，都留下了一点自己。",
		body: "你没有被单一的标签概括。学习、表达和联系各自发生，又一起组成了属于你的这一年。",
		image: "/rating/emoji-right.webp",
		accent: "#88c9ff",
		glow: "rgba(136, 201, 255, 0.32)",
	},
	CHRONICLER: {
		code: "CHRONICLER",
		name: "雪线记录员",
		enTitle: "SNOWLINE CHRONICLER",
		tagline: "把想法写下来，让它留下回声。",
		body: "你把校园里的细小瞬间收进文字里。每一次表达，都让这一年多了一页值得回看的记录。",
		image: "/rating/emoji-studying.webp",
		accent: "#ffb578",
		glow: "rgba(255, 181, 120, 0.32)",
	},
	BRIDGE: {
		code: "BRIDGE",
		name: "人群连接者",
		enTitle: "STORY BRIDGE",
		tagline: "让不同的故事在这里相遇。",
		body: "你和许多人发生了真实的交集。连接不是一个数字，而是一年里不断亮起的回应。",
		image: "/rating/emoji-hello.webp",
		accent: "#f7c96e",
		glow: "rgba(247, 201, 110, 0.34)",
	},
	WALKER: {
		code: "WALKER",
		name: "校园漫游者",
		enTitle: "NORTHWARD WALKER",
		tagline: "在路过的每一天，留下自己的方向。",
		body: "你把一点点日常收集起来，走成了一条只属于自己的校园路线。",
		image: "/rating/emoji-right.webp",
		accent: "#7dd3fc",
		glow: "rgba(125, 211, 252, 0.32)",
	},
	DAWN: {
		code: "DAWN",
		name: "清晨拾光者",
		enTitle: "DAWN COLLECTOR",
		tagline: "这一年，从一个轻轻的开始出发。",
		body: "即使足迹不多，也有一些瞬间被认真地保留下来。下一段故事，正等着你继续写下去。",
		image: "/rating/emoji-hello.webp",
		accent: "#fde68a",
		glow: "rgba(253, 230, 138, 0.32)",
	},
};

export function portraitFor(code?: string): PortraitInfo {
	return portraitCopy[code || ""] || portraitCopy.BALANCED;
}

export function activeDaysCopy(days: number): string {
	if (days <= 7) return "偶尔来过，也留下了自己的脚印。";
	if (days <= 30) return "慢慢成为日常，向北总有一盏灯为你亮着。";
	if (days <= 90) return "校园生活里一直有向北，你把日子走成了连续的地图。";
	return "几乎每天都留下了足迹，普通的日子也因此有了回声。";
}

export function streakCopy(days: number): string {
	if (days <= 2) return "来过，也留下了连续的脚印。";
	if (days <= 6) return "连续几天都在这里，日常慢慢有了形状。";
	return "把一段日子过成了连续记录，这份坚持很有自己的节奏。";
}

export function periodCopy(period?: string): string {
	return (
		(
			{
				上午: "一天从这里开始，清晨的校园也收到了你的消息。",
				中午: "午间也会回来看看，忙碌之间仍然留有一小段呼吸。",
				下午: "校园最忙的时候，你也在自己的节奏里继续向前。",
				傍晚: "天色变暗之前，你还在这里，把一天的余温留了下来。",
				晚上: "夜色落下后，你的足迹依然亮着，像远处的一盏灯。",
			} as Record<string, string>
		)[period || ""] || "每个时段都有你的身影，时间在这里留下了柔软的痕迹。"
	);
}

export interface PeriodVisual {
	id: "morning" | "noon" | "afternoon" | "evening" | "night" | "any";
	label: string;
	timeRange: string;
	/** Angle in degrees along the 180-degree horizon arc (0 = left dawn, 90 = zenith, 180 = right night). */
	arcAngle: number;
	isMoon: boolean;
	slotIndex: number;
}

export const PERIOD_SLOTS = ["上午", "中午", "下午", "傍晚", "晚上"] as const;

export function periodVisualFor(period?: string): PeriodVisual {
	switch (period) {
		case "上午":
			return {
				id: "morning",
				label: "上午",
				timeRange: "06:00 — 11:30",
				arcAngle: 34,
				isMoon: false,
				slotIndex: 0,
			};
		case "中午":
			return {
				id: "noon",
				label: "中午",
				timeRange: "11:30 — 14:00",
				arcAngle: 76,
				isMoon: false,
				slotIndex: 1,
			};
		case "下午":
			return {
				id: "afternoon",
				label: "下午",
				timeRange: "14:00 — 17:30",
				arcAngle: 112,
				isMoon: false,
				slotIndex: 2,
			};
		case "傍晚":
			return {
				id: "evening",
				label: "傍晚",
				timeRange: "17:30 — 20:00",
				arcAngle: 146,
				isMoon: false,
				slotIndex: 3,
			};
		case "晚上":
			return {
				id: "night",
				label: "晚上",
				timeRange: "20:00 — 06:00",
				arcAngle: 158,
				isMoon: true,
				slotIndex: 4,
			};
		default:
			return {
				id: "any",
				label: period || "校园",
				timeRange: "ALL DAY",
				arcAngle: 90,
				isMoon: false,
				slotIndex: -1,
			};
	}
}

export interface ConnectionDetailItem {
	key: string;
	label: string;
	count: number;
}

export function connectionBreakdown(
	connection: YearlyReport["connection"],
): ConnectionDetailItem[] {
	const items: ConnectionDetailItem[] = [
		{
			key: "like",
			label: "点赞交集",
			count: connection.likeConnectedUserCount ?? 0,
		},
		{
			key: "comment",
			label: "评论交集",
			count: connection.commentConnectedUserCount ?? 0,
		},
		{
			key: "reply",
			label: "回复交集",
			count: connection.replyConnectedUserCount ?? 0,
		},
		{
			key: "follow",
			label: "关注交集",
			count: connection.followConnectedUserCount ?? 0,
		},
		{
			key: "message",
			label: "私信交集",
			count: connection.messageConnectedUserCount ?? 0,
		},
	];
	return items.filter((item) => item.count > 0);
}

export function studyHoursText(totalClassMinutes: number): string {
	return (Math.max(0, totalClassMinutes) / 60).toFixed(1);
}

export function yearCoveragePercent(activeDays: number, year = 2026): number {
	const totalDays =
		year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
	return Math.min(
		100,
		Math.max(0, Math.round((Math.max(0, activeDays) / totalDays) * 100)),
	);
}

export function safeImageUrl(value?: string | null): string {
	const trimmed = value?.trim() || "";
	return /^(https?:\/\/|\/)/i.test(trimmed) ? trimmed : "";
}

export interface JluDroneStop {
	id: string;
	name: string;
	pos: [number, number, number];
	lookAt: [number, number, number];
	beams: number;
}

/**
 * Exact 3D drone camera stops matched to the real 1:1 OSM coordinates
 * of Jilin University Qianwei South Campus (吉林大学前卫南区).
 */
export const JLU_DRONE_STOPS: JluDroneStop[] = [
	{
		id: "overview",
		name: "全景鸟瞰",
		pos: [12, 24, 34],
		lookAt: [0, 1.0, 0],
		beams: 0.35,
	},
	{
		id: "qinghu",
		name: "清湖",
		pos: [-6.5, 9.2, 16.5],
		lookAt: [-15.0, 0.8, 5.4],
		beams: 0.15,
	},
	{
		id: "mayflower",
		name: "五月花广场",
		pos: [26.5, 11.5, 8.5],
		lookAt: [18.2, 1.4, -3.5],
		beams: 0.25,
	},
	{
		id: "dingxin",
		name: "鼎新楼",
		pos: [-11.5, 11.2, 4.5],
		lookAt: [-21.6, 2.2, -7.1],
		beams: 0.28,
	},
	{
		id: "yifu",
		name: "逸夫教学楼",
		pos: [16.8, 10.6, 4.2],
		lookAt: [10.4, 1.6, -7.6],
		beams: 0.25,
	},
	{
		id: "jingxin",
		name: "敬信教学楼",
		pos: [-4.5, 10.4, 22.8],
		lookAt: [-13.4, 1.6, 11.6],
		beams: 0.22,
	},
	{
		id: "tangaoqing",
		name: "唐敖庆楼",
		pos: [29.5, 12.2, 1.2],
		lookAt: [20.2, 1.8, -11.0],
		beams: 0.3,
	},
	{
		id: "stadium",
		name: "吉大体育场",
		pos: [4.5, 11.0, 12.2],
		lookAt: [-4.3, 0.8, -0.5],
		beams: 0.32,
	},
	{
		id: "network",
		name: "全岛星轨",
		pos: [-18, 26, 30],
		lookAt: [2, 1.5, -1],
		beams: 1.0,
	},
];

export const SLIDE_TO_DRONE: number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 0];

export const DEV_PREVIEW_DATA: {
	report: YearlyReport;
	profile: UserProfile;
} = {
	profile: {
		uid: 10001,
		nickname: "北极星漫游者",
		avatar: "/avatars/default.png",
	},
	report: {
		uid: 10001,
		year: 2026,
		footprint: {
			activeDays: 186,
			longestStreakDays: 29,
			frequentActivePeriod: "晚上",
		},
		study: {
			hasSchedule: true,
			courseCount: 24,
			totalClassMinutes: 26400,
			classMinutesExceededUserPercentage: 88,
			topClassBuilding: "逸夫教学楼",
			topClassNameByMinutes: "高等数学（A）",
		},
		creation: {
			postCount: 14,
			topViewedPosts: [
				{
					postId: 202601,
					pv: 4280,
					title: "前卫南区冬日雪后最适合散步和拍照的五个角落",
				},
			],
			postLikeReceived: 318,
			postFavoriteReceived: 126,
			commentCount: 64,
			commentLikeReceived: 142,
			rateCount: 19,
			highestRatedSubjectTitle: "湖畔三楼手工酸奶碗",
			highestRatedScore: 9.8,
			highestRatedSubjectCoverUrl: "/rating/preview-apple-dessert.webp",
			lowestRatedSubjectTitle: "早八北苑一号门冷风",
			lowestRatedScore: 3.2,
			lowestRatedSubjectCoverUrl: "/rating/preview-bakery.webp",
		},
		connection: {
			replyReceivedCount: 95,
			connectedUserCount: 128,
			likeConnectedUserCount: 74,
			commentConnectedUserCount: 38,
			replyConnectedUserCount: 26,
			followConnectedUserCount: 19,
			messageConnectedUserCount: 11,
		},
		portrait: { code: "CHRONICLER" },
	},
};
