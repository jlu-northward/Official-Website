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
		topViewedPosts?: Array<{
			postId: number;
			pv: number;
			title: string;
			contentSummary: string;
			coverUrl: string;
		}>;
		postLikeReceived: number;
		postFavoriteReceived: number;
		commentCount: number;
		commentLikeReceived: number;
		rateCommentLikeReceived: number;
		rateCount: number;
		highestRatedScore?: number;
		highestRatedSubjectTitle?: string;
		highestRatedSubjectCoverUrl?: string;
		highestRatedCommentSummary?: string;
		lowestRatedScore?: number;
		lowestRatedSubjectTitle?: string;
		lowestRatedSubjectCoverUrl?: string;
		lowestRatedCommentSummary?: string;
	};
	connection: {
		replyReceivedCount: number;
		connectedUserCount: number;
		likeConnectedUserCount?: number;
		favoriteConnectedUserCount?: number;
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
		body: "那几栋来回走过的教学楼，\n那一堂堂写进课表的课，\n如今想起，还带着熟悉的名字。",
		image: "/rating/emoji-studying.webp",
		accent: "#5cd6ff",
		glow: "rgba(92, 214, 255, 0.32)",
	},
	CONNECTOR: {
		code: "CONNECTOR",
		name: "人群连接者",
		enTitle: "CAMPUS CONNECTOR",
		tagline: "从一句回应，\n到一点熟悉。",
		body: "有些人从一句评论开始认识，\n有些问候，后来成了日常。\n这一年，你们在向北相遇。",
		image: "/rating/emoji-hello.webp",
		accent: "#f7c96e",
		glow: "rgba(247, 201, 110, 0.34)",
	},
	REGULAR: {
		code: "REGULAR",
		name: "日常守望者",
		enTitle: "DAILY KEEPER",
		tagline: "有空的时候，\n就回来看看。",
		body: "那些接连打开向北的日子，\n当时也许并没觉得特别。\n现在回头看，也是一段日常。",
		image: "/rating/emoji-fighting.webp",
		accent: "#72f1b8",
		glow: "rgba(114, 241, 184, 0.3)",
	},
	BALANCED: {
		code: "BALANCED",
		name: "校园漫游者",
		enTitle: "CAMPUS WANDERER",
		tagline: "这一年，\n有过自己的节奏。",
		body: "有过上课的日子，\n也有想说的话、偶然的相遇。\n回头看，每一段都是生活。",
		image: "/rating/emoji-right.webp",
		accent: "#88c9ff",
		glow: "rgba(136, 201, 255, 0.32)",
	},
	CHRONICLER: {
		code: "CHRONICLER",
		name: "雪线记录员",
		enTitle: "SNOWLINE CHRONICLER",
		tagline: "把当时想说的话，\n留给后来的自己。",
		body: "那些当时想分享的事，\n后来留在了一篇篇帖子里。\n再读一遍，还记得那时的心情吗？",
		image: "/rating/emoji-studying.webp",
		accent: "#ffb578",
		glow: "rgba(255, 181, 120, 0.32)",
	},
	BRIDGE: {
		code: "BRIDGE",
		name: "人群连接者",
		enTitle: "STORY BRIDGE",
		tagline: "让不同的故事在这里相遇。",
		body: "从陌生的昵称，\n到有过回应的人。\n这一年，有些联系就这样留下了。",
		image: "/rating/emoji-hello.webp",
		accent: "#f7c96e",
		glow: "rgba(247, 201, 110, 0.34)",
	},
	WALKER: {
		code: "WALKER",
		name: "校园漫游者",
		enTitle: "NORTHWARD WALKER",
		tagline: "偶尔停一停，\n看看校园里的新鲜事。",
		body: "你曾在一些日子里打开向北，\n看看新帖子，看看别人的生活。\n那些短暂的停留，也留在了这一年。",
		image: "/rating/emoji-right.webp",
		accent: "#7dd3fc",
		glow: "rgba(125, 211, 252, 0.32)",
	},
	DAWN: {
		code: "DAWN",
		name: "清晨拾光者",
		enTitle: "DAWN COLLECTOR",
		tagline: "故事才刚开始。",
		body: "这一年能回看的记录还不多，\n也不必急着给它一个总结。\n下次想来时，我们还在这里。",
		image: "/rating/emoji-hello.webp",
		accent: "#fde68a",
		glow: "rgba(253, 230, 138, 0.32)",
	},
};

export function portraitFor(code?: string): PortraitInfo {
	return portraitCopy[code || ""] || portraitCopy.BALANCED;
}

export function activeDaysCopy(days: number): string {
	if (days <= 0) return "这一年，还没有记下你的到访。";
	if (days <= 7) return "这一年，你偶尔来看看，\n那些停留，我们都记下了。";
	if (days <= 30) return "那些打开向北的日子，\n后来也成了这一年的一部分。";
	if (days <= 90)
		return "这一年，你时常回来看看，\n熟悉的页面，陪你过了一段日常。";
	return "翻过这一年的记录，\n许多日子里，都有你来过。";
}

export function streakCopy(days: number): string {
	if (days <= 0) return "";
	if (days <= 2) return "有时只是短暂停留。";
	if (days <= 6) return "还记得那几天，\n你接连打开了向北。";
	return "那段常常见面的日子，\n也留在了这一年的记录里。";
}

export function periodCopy(period?: string): string {
	return (
		(
			{
				上午: "那些上午，你常来这里，\n一天的故事才刚刚开始。",
				中午: "午间的空当，\n你也曾打开向北看看。",
				下午: "那些下午，你常在这里停留，\n翻过的消息，成了日常的一小段。",
				傍晚: "天色渐晚的时候，\n你常来这里，看看一天的新消息。",
				晚上: "那些晚上，你曾打开向北，\n看看别人的一天，也留下自己的。",
			} as Record<string, string>
		)[period || ""] || "有空时再来看看，\n新的日常还会慢慢展开。"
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
			key: "resonance",
			label: "共鸣",
			count:
				(connection.likeConnectedUserCount ?? 0) +
				(connection.favoriteConnectedUserCount ?? 0),
		},
		{
			key: "echo",
			label: "回响",
			count:
				(connection.commentConnectedUserCount ?? 0) +
				(connection.replyConnectedUserCount ?? 0),
		},
		{
			key: "companion",
			label: "相伴",
			count: connection.followConnectedUserCount ?? 0,
		},
		{
			key: "whisper",
			label: "私语",
			count: connection.messageConnectedUserCount ?? 0,
		},
	];
	return items;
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
 * Scenic camera stops arranged around named landmarks in Jilin University
 * Qianwei South Campus. The rendered scene is a stylized 3D reconstruction.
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
					contentSummary:
						"雪后的清湖很安静，走过熟悉的小路，又想把这一刻留住。",
					coverUrl: "/yearly-report/2026/jlu-qinghu-swan.webp",
				},
			],
			postLikeReceived: 318,
			postFavoriteReceived: 126,
			commentCount: 64,
			commentLikeReceived: 142,
			rateCommentLikeReceived: 36,
			rateCount: 19,
			highestRatedSubjectTitle: "湖畔三楼手工酸奶碗",
			highestRatedScore: 9.8,
			highestRatedSubjectCoverUrl: "/rating/preview-apple-dessert.webp",
			highestRatedCommentSummary: "酸奶和水果的搭配刚刚好，下次还想再来。",
			lowestRatedSubjectTitle: "早八北苑一号门冷风",
			lowestRatedScore: 3.2,
			lowestRatedSubjectCoverUrl: "/rating/preview-bakery.webp",
			lowestRatedCommentSummary: "风真的很大，记得把围巾裹紧一点。",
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
