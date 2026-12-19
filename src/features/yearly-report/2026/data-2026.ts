export interface YearlyReport {
	uid: number;
	year: number;
	footprint: { activeDays: number; longestStreakDays: number; frequentActivePeriod?: string };
	study: { hasSchedule: boolean; courseCount: number; totalClassMinutes: number; classMinutesExceededUserPercentage?: number | null; topClassBuilding?: string; topClassNameByMinutes?: string };
	creation: { postCount: number; topViewedPosts?: Array<{ postId: number; pv: number; title: string }>; postLikeReceived: number; postFavoriteReceived: number; commentCount: number; commentLikeReceived: number; rateCount: number; highestRatedSubjectId?: number; highestRatedScore?: number; highestRatedSubjectTitle?: string; highestRatedSubjectCoverUrl?: string; lowestRatedSubjectId?: number; lowestRatedScore?: number; lowestRatedSubjectTitle?: string; lowestRatedSubjectCoverUrl?: string };
	connection: { replyReceivedCount: number; connectedUserCount: number; likeConnectedUserCount?: number; commentConnectedUserCount?: number; replyConnectedUserCount?: number; followConnectedUserCount?: number; messageConnectedUserCount?: number };
	portrait: { code: string };
}

export interface YearlyReportResponse { available: boolean; year: number; periodStart?: string | null; periodEnd?: string | null; schemaVersion?: string | null; report?: YearlyReport | null }
export interface UserProfile { uid: number; nickname?: string | null; avatar?: string | null }

export const portraitCopy: Record<string, { name: string; tagline: string; body: string; image: string }> = {
	SCHOLAR: { name: "课表航行家", tagline: "把时间交给一堂又一堂课。", body: "你在教学楼之间走出了自己的路线。那些写进课表的日子，最后都变成了这一年的坐标。", image: "/rating/emoji-studying.webp" },
	CONNECTOR: { name: "人群连接者", tagline: "每一次回应，都让校园更近一点。", body: "你和许多人产生了交集。有人读到你的话，也有人在你的这一年里留下了回声。", image: "/rating/emoji-hello.webp" },
	REGULAR: { name: "日常守望者", tagline: "把普通的一天，也认真地过完。", body: "你一次次回来，让时间有了连续的形状。熟悉的足迹，构成了最可靠的日常。", image: "/rating/emoji-fighting.webp" },
	BALANCED: { name: "校园漫游者", tagline: "在不同的方向，都留下了一点自己。", body: "你没有被单一的标签概括。学习、表达和联系各自发生，又一起组成了属于你的这一年。", image: "/rating/emoji-right.webp" },
	CHRONICLER: { name: "雪线记录员", tagline: "把想法写下来，让它留下回声。", body: "你把校园里的细小瞬间收进文字里。每一次表达，都让这一年多了一页值得回看的记录。", image: "/rating/emoji-studying.webp" },
	BRIDGE: { name: "人群连接者", tagline: "让不同的故事在这里相遇。", body: "你和许多人发生了真实的交集。连接不是一个数字，而是一年里不断亮起的回应。", image: "/rating/emoji-hello.webp" },
	WALKER: { name: "校园漫游者", tagline: "在路过的每一天，留下自己的方向。", body: "你把一点点日常收集起来，走成了一条只属于自己的校园路线。", image: "/rating/emoji-right.webp" },
	DAWN: { name: "清晨拾光者", tagline: "这一年，从一个轻轻的开始出发。", body: "即使足迹不多，也有一些瞬间被认真地保留下来。下一段故事，正等着你继续写下去。", image: "/rating/emoji-hello.webp" },
};

export function portraitFor(code?: string) { return portraitCopy[code || ""] || portraitCopy.BALANCED; }
export function activeDaysCopy(days: number) {
	if (days <= 7) return "偶尔来过，也留下了自己的脚印。";
	if (days <= 30) return "慢慢成为日常，向北总有一盏灯为你亮着。";
	if (days <= 90) return "校园生活里一直有向北，你把日子走成了连续的地图。";
	return "几乎每天都留下了足迹，普通的日子也因此有了回声。";
}
export function streakCopy(days: number) {
	if (days <= 2) return "来过，也留下了连续的脚印。";
	if (days <= 6) return "连续几天都在这里，日常慢慢有了形状。";
	return "把一段日子过成了连续记录，这份坚持很有自己的节奏。";
}
export function periodCopy(period?: string) {
	return ({ 上午: "一天从这里开始，清晨的校园也收到了你的消息。", 中午: "午间也会回来看看，忙碌之间仍然留有一小段呼吸。", 下午: "校园最忙的时候，你也在自己的节奏里继续向前。", 傍晚: "天色变暗之前，你还在这里，把一天的余温留了下来。", 晚上: "夜色落下后，你的足迹依然亮着，像远处的一盏灯。" } as Record<string, string>)[period || ""] || "每个时段都有你的身影，时间在这里留下了柔软的痕迹。";
}
