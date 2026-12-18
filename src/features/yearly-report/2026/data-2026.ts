export const yearlyReport2026 = {
	year: 2026,
	user: {
		name: "北北同学",
		avatar: "/brand/logo.png",
		subtitle: "吉林大学 · 向北用户",
	},
	footprint: {
		activeDays: 186,
		streak: 21,
		period: "最常在 22:00 — 23:00 出现",
		caption: "夜色落在南岭，灵感还亮着。",
	},
	study: {
		courseCount: 12,
		totalClassMinutes: 12640,
		classMinutesExceededUserPercentage: 72,
		building: "逸夫教学楼",
		caption: "把一周一周，走成了自己的地图。",
	},
	creation: {
		posts: 24,
		comments: 67,
		likes: 318,
		favorites: 86,
		topPost: "在南湖边等一场雪",
		rating: "给 18 个地方留下了分数",
	},
	connection: {
		replies: 43,
		people: 29,
		caption: "有人读到你的话，也有人记住了你。",
	},
	portrait: {
		name: "雪线记录员",
		tagline: "把校园的微小瞬间，收集成一整年。",
		body: "你总能在热闹之外，找到值得留下的那一帧。你的向北像一本轻轻翻过的校园手账，里面有夜路、雪声、朋友和不急着说完的话。",
		accent: "#d7efff",
	},
} as const;

export type YearlyReportData = typeof yearlyReport2026;
