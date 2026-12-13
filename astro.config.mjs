import node from "@astrojs/node";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import { defineConfig } from "astro/config";

export default defineConfig({
	site: "https://northward.zone",
	adapter: node({ mode: "standalone" }),
	prefetch: {
		defaultStrategy: "hover",
	},
	integrations: [
		tailwind({ applyBaseStyles: false }),
		react(),
		sitemap({
			filter: (page) =>
				!/^\/(games(?:\/|$)|content(?:\/|$)|api(?:\/|$)|posts?(?:\/|$)|healthz(?:\/|$)|download-(?:android|ios)(?:\/|$))/.test(
					new URL(page).pathname,
				),
		}),
	],
	vite: {
		resolve: {
			dedupe: ["react", "react-dom"],
		},
		optimizeDeps: {
			include: [
				"react",
				"react-dom",
				"react-dom/client",
				"framer-motion",
				"react-icons/fa",
				"react-icons/fi",
			],
		},
	},
});
