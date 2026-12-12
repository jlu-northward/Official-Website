import { getCollection, type CollectionEntry } from "astro:content";

export type ArticleEntry = CollectionEntry<"articles">;

export interface NormalizedAuthor {
	name: string;
	role?: string;
	avatar?: string;
	url?: string;
}

export function normalizeAuthor(
	author: ArticleEntry["data"]["author"],
): NormalizedAuthor {
	if (typeof author === "string") {
		return { name: author };
	}
	return author;
}

const zhDateFormatter = new Intl.DateTimeFormat("zh-CN", {
	year: "numeric",
	month: "long",
	day: "numeric",
	timeZone: "Asia/Shanghai",
});

export function formatArticleDate(date: Date): string {
	return zhDateFormatter.format(date);
}

/**
 * Strip markdown syntax and estimate reading minutes for mixed CJK/English prose.
 */
export function estimateReadingMinutes(body?: string): number {
	if (!body) return 1;
	const plain = body
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/`[^`]*`/g, " ")
		.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/^#{1,6}\s+/gm, "")
		.replace(/[*_~>-]/g, " ");

	const cjkCount = (plain.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? []).length;
	const latinWords = plain
		.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ")
		.trim()
		.split(/\s+/)
		.filter(Boolean).length;

	const minutes = Math.ceil(cjkCount / 350 + latinWords / 200);
	return Math.max(1, minutes);
}

/**
 * Extract plain-text summary from article markdown body for SEO / share cards.
 */
export function extractArticleSummary(body?: string, maxLength = 90): string {
	if (!body) return "";
	const plain = body
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/`([^`]*)`/g, "$1")
		.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
		.replace(/^#{1,6}\s+.*$/gm, " ")
		.replace(/^\*[^*\n]+\*$/gm, " ")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/(\*\*|__|~~|\*)/g, "")
		.replace(/\s+/g, " ")
		.trim();

	if (plain.length <= maxLength) return plain;
	return `${plain.slice(0, maxLength).trimEnd()}…`;
}

export async function getPublishedArticles(): Promise<ArticleEntry[]> {
	const entries = await getCollection("articles", ({ data }) =>
		import.meta.env.PROD ? !data.draft : true,
	);
	return entries.sort(
		(a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime(),
	);
}
