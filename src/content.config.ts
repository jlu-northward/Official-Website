import { glob } from "astro/loaders";
import { defineCollection, z } from "astro:content";

const articles = defineCollection({
	loader: glob({
		pattern: "**/index.md",
		base: "./src/content/articles",
		generateId: ({ entry }) =>
			entry.replace(/\/index\.md$/, "").replace(/\.md$/, ""),
	}),
	schema: ({ image }) =>
		z.object({
			title: z.string().min(1),
			description: z.string().optional(),
			publishedAt: z.coerce.date(),
			updatedAt: z.coerce.date().optional(),
			author: z.union([
				z.string().min(1),
				z.object({
					name: z.string().min(1),
					role: z.string().optional(),
					avatar: z.string().optional(),
					url: z.string().url().optional(),
				}),
			]),
			cover: image().optional(),
			coverAlt: z.string().optional(),
			tags: z.array(z.string()).default([]),
			draft: z.boolean().default(false),
		}),
});

export const collections = { articles };
