import node from "@astrojs/node";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import { defineConfig } from "astro/config";
import { loadEnv } from "vite";

const developmentEnv = loadEnv("development", process.cwd(), "PUBLIC_");
const apiTarget = new URL(
	developmentEnv.PUBLIC_BACKEND_BASE_URL || "https://api.northward.zone",
);
if (!["http:", "https:"].includes(apiTarget.protocol)) {
	throw new Error("PUBLIC_BACKEND_BASE_URL 必须是完整的 HTTP 或 HTTPS 后端地址");
}

export default defineConfig({
	server: { host: "0.0.0.0", port: 4321 },
	site: "https://northward.zone",
	adapter: node({ mode: "standalone" }),
	prefetch: {
		defaultStrategy: "hover",
	},
	vite: {
		optimizeDeps: { force: true },
		server: {
			strictPort: true,
			proxy: {
				"/api": {
					target: apiTarget.origin,
					changeOrigin: true,
					secure: true,
				},
			},
		},
	},
	integrations: [
		tailwind({ applyBaseStyles: false }),
		react(),
		sitemap({
			filter: (page) =>
				!/^\/(content(?:\/|$)|api(?:\/|$)|posts?(?:\/|$)|healthz(?:\/|$)|download-(?:android|ios)(?:\/|$))/.test(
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
