export interface YearlyReport {
	uid: number;
	year: number;
	footprint: {
		activeDays: number;
		longestStreakDays: number;
		registrationDate?: string;
		activeWeekday?: number;
		latestActiveHour?: number;
		latestActiveDayOfYear?: number;
		onlineDateBitmap?: string;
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
	portrait: { code: string; exceededUserPercentage?: number | null };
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
	tagline: string;
	body: string;
	accent: string;
	glow: string;
	metricValue?: number;
	exceededUserPercentage?: number | null;
}

export const portraitCopy: Record<string, PortraitInfo> = {
	OWL: {
		code: "OWL",
		name: "课表猫头鹰",
		tagline: "从第一节课，\n到最后一声铃。",
		body: "翻开你在吉大的课表，\n这一年又从第一周开始了。\n\n有的课名只占一小格，\n却在一整个学期里反复出现。\n\n要是能回去旁听一次，\n你想坐进哪一堂课？",
		accent: "#b2d8ef",
		glow: "rgba(151, 196, 226, 0.14)",
	},
	SWAN: {
		code: "SWAN",
		name: "清湖天鹅",
		tagline: "在同一片湖面，\n划出两道涟漪。",
		body: "一个点赞，一句回复，\n都可能是你们第一次相遇。\n\n像清湖上相遇的天鹅，\n各自的水纹也会叠在一起。\n\n再看见一个熟悉的昵称，\n你还记得最初的交集吗？",
		accent: "#b0dadb",
		glow: "rgba(151, 196, 226, 0.14)",
	},
	CAT: {
		code: "CAT",
		name: "向北橘猫",
		tagline: "每次来向北，\n都留下一枚爪印。",
		body: "你来向北的日子，\n在这一年的日历上留下了爪印。\n\n沿着这些印记往回走，\n又能从学期末走到开学那天。\n\n要是能在其中一天多待一会儿，\n你会停在哪一天？",
		accent: "#dfd2c2",
		glow: "rgba(151, 196, 226, 0.14)",
	},
	PIGEON: {
		code: "PIGEON",
		name: "吉大信鸽",
		tagline: "吉大的日常，\n由你投递。",
		body: "你在向北发出的帖子，\n像一封封写给吉大同学的信。\n\n收件人那一栏空着，\n谁路过，都可以拆开读一读。\n\n如果要寄一封给明年的自己，\n你会选哪一篇？",
		accent: "#c2daee",
		glow: "rgba(151, 196, 226, 0.14)",
	},
	FROG: {
		code: "FROG",
		name: "接话小蛙",
		tagline: "话题一开，\n你也来接一句。",
		body: "这一年，吉大同学的帖子下，\n有你写下的评论。\n\n顺着那句话往上翻，\n还能看见当时聊到哪儿了。\n\n如果今天再读到那篇帖子，\n你会怎么接话？",
		accent: "#acd7da",
		glow: "rgba(151, 196, 226, 0.14)",
	},
	SQUIRREL: {
		code: "SQUIRREL",
		name: "打分松鼠",
		tagline: "几颗星合适？\n你有自己的标准。",
		body: "你在向北留下的评分，\n攒成了一份吉大校园笔记。\n\n每个分数旁边，\n都可以补上一句当时的理由。\n\n如果有新同学来问，\n你最想先聊哪一项？",
		accent: "#c3d6ed",
		glow: "rgba(151, 196, 226, 0.14)",
	},
};

const portraitMetric: Record<string, (report: YearlyReport) => number> = {
	OWL: (report) => report.study.totalClassMinutes,
	SWAN: (report) => report.connection.connectedUserCount,
	PIGEON: (report) => report.creation.postCount,
	FROG: (report) => report.creation.commentCount,
	SQUIRREL: (report) => report.creation.rateCount,
	CAT: (report) => report.footprint.activeDays,
};

const legacyPortraitCode: Record<string, string> = {
	SCHOLAR: "OWL",
	BRIDGE: "SWAN",
	CHRONICLER: "PIGEON",
	VOICE: "FROG",
	REVIEWER: "SQUIRREL",
	REGULAR: "CAT",
};

export function portraitIntro(portrait: PortraitInfo): string {
	const { metricValue: value, exceededUserPercentage: percentage } = portrait;
	const reveal = "你的年度画像是：";
	if (value === undefined) return `${portrait.tagline}\n${reveal}`;
	const actions: Record<string, string> = {
		OWL: `今年，你的课表里\n有 ${value} 小时的课程`,
		SWAN: `今年，你在向北上\n和 ${value} 位同学有了交集`,
		PIGEON: `今年，你在向北上\n公开发帖 ${value} 篇`,
		FROG: `今年，你在向北上\n写下了 ${value} 条评论`,
		SQUIRREL: `今年，你在向北上\n留下了 ${value} 次评分`,
		CAT: `今年，你有 ${value} 天\n来向北看了看`,
	};
	const comparison =
		percentage == null
			? ""
			: `，\n超过了 ${percentageText(percentage)}% 的同学`;
	return `${actions[portrait.code]}${comparison}。\n${reveal}`;
}

export function portraitFor(
	code?: string,
	report?: YearlyReport,
): PortraitInfo {
	const requestedCode = code ? (legacyPortraitCode[code] ?? code) : "FROG";
	const portrait = Object.prototype.hasOwnProperty.call(
		portraitCopy,
		requestedCode,
	)
		? portraitCopy[requestedCode]
		: portraitCopy.FROG;
	const normalizedCode = legacyPortraitCode[portrait.code] ?? portrait.code;
	const normalizedPortrait = portraitCopy[normalizedCode] ?? portraitCopy.FROG;
	if (!report) return normalizedPortrait;
	const value = portraitMetric[normalizedPortrait.code](report);
	if (value > 0) {
		const percentage =
			report.portrait?.exceededUserPercentage ??
			(normalizedPortrait.code === "OWL"
				? report.study.classMinutesExceededUserPercentage
				: null);
		return {
			...normalizedPortrait,
			metricValue:
				normalizedPortrait.code === "OWL"
					? Number(studyHoursText(value))
					: value,
			exceededUserPercentage: percentage,
		};
	}
	return {
		...normalizedPortrait,
		tagline: "今年，给下一段\n校园故事留点空白。",
		body: "这一项还没有留下可回看的记录。\n\n留在屏幕之外的日常，\n不必用一个数字概括。\n\n这一页安静地留在这里，\n下一段故事，仍由你来写。",
	};
}

export function activeDaysCopy(days: number): string {
	if (days <= 0) return "这一年，还没有记下你的到访。";
	if (days <= 7) return "这一年，你偶尔来看看，\n那些停留，我们都记下了。";
	if (days <= 30) return "那些打开向北的日子，\n后来也成了这一年的一部分。";
	if (days <= 90)
		return "这一年，你时常回来看看，\n熟悉的页面，陪你过了一段日常。";
	return "翻过这一年的记录，\n许多日子里，都有你来过。";
}

export function weekdayName(value?: number | null): string {
	return value != null && value >= 1 && value <= 7
		? ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][value - 1]
		: "";
}

export function weekdayReflection(value?: number | null): string {
	const weekday = weekdayName(value);
	return weekday ? `翻过这一年的日历，${weekday}常常见到你。` : "";
}

export function latestActiveHourLabel(value?: number | null): string {
	if (value == null || value < 0 || value > 23) return "";
	if (value >= 20) return `晚上${value - 12}点多`;
	return `凌晨${value === 0 ? 12 : value}点多`;
}

export function latestActiveHourReflection(value?: number | null): string {
	if (value == null || value < 0 || value > 23) return "";
	return value < 5
		? "天还没亮，你也来向北看过一眼"
		: "夜色落下以后，你也来向北看过一眼";
}

export function dateFromDayOfYear(
	dayOfYear?: number | null,
	year = 2026,
): string {
	if (dayOfYear == null || dayOfYear < 1) return "";
	const date = new Date(Date.UTC(year, 0, dayOfYear));
	if (date.getUTCFullYear() !== year) return "";
	return `${year}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}

export function latestActiveMoment(
	dayOfYear?: number | null,
	hour?: number | null,
	year = 2026,
): string {
	const date = dateFromDayOfYear(dayOfYear, year);
	const time = latestActiveHourLabel(hour);
	return date && time ? `${date}${time}` : "";
}

export function formatRegistrationDate(value?: string | null): string {
	const registration = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
	return registration
		? `${registration[1]}年${Number(registration[2])}月${Number(registration[3])}日`
		: "";
}

export function registrationDays(
	registrationDate?: string | null,
	periodEnd?: string | null,
): number | null {
	const registration = /^(\d{4})-(\d{2})-(\d{2})$/.exec(registrationDate || "");
	const end = /^(\d{4})-(\d{2})-(\d{2})/.exec(periodEnd || "");
	if (!registration || !end) return null;
	const registrationTime = Date.UTC(
		Number(registration[1]),
		Number(registration[2]) - 1,
		Number(registration[3]),
	);
	const periodEndTime =
		Date.UTC(Number(end[1]), Number(end[2]) - 1, Number(end[3])) -
		24 * 60 * 60 * 1000;
	return Math.max(
		0,
		Math.floor((periodEndTime - registrationTime) / (24 * 60 * 60 * 1000)),
	);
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

export function percentageText(value?: number | null): string {
	return value == null ? "" : Number(value).toFixed(2);
}

export function yearCoveragePercent(activeDays: number, year = 2026): number {
	const totalDays =
		year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
	return Math.min(
		100,
		Math.max(0, Math.round((Math.max(0, activeDays) / totalDays) * 100)),
	);
}

export function decodeOnlineDateBitmap(
	value?: string | null,
	totalDays = 365,
): boolean[] | null {
	if (typeof value !== "string") return null;
	try {
		const decode = globalThis.atob;
		if (typeof decode !== "function") return null;
		const bytes = decode(value);
		const days = Array.from({ length: totalDays }, () => false);
		for (let index = 0; index < totalDays; index++) {
			const byte = bytes.charCodeAt(Math.floor(index / 8));
			days[index] = (byte & (1 << (index % 8))) !== 0;
		}
		return days;
	} catch {
		return null;
	}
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

export const SLIDE_TO_DRONE: number[] = [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0];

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
			registrationDate: "2024-09-01",
			activeWeekday: 5,
			latestActiveHour: 4,
			latestActiveDayOfYear: 235,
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
		portrait: { code: "PIGEON", exceededUserPercentage: 76 },
	},
};
