import assert from "node:assert/strict";
import { test } from "node:test";
import config from "../astro.config.mjs";
import { execFileSync } from "node:child_process";

test("开发入口固定端口并使用环境配置的 API 代理", () => {
	assert.equal(config.server.host, "0.0.0.0");
	assert.equal(config.server.port, 4321);
	assert.equal(config.vite.server.strictPort, true);
	const proxy = config.vite.server.proxy["/api"];
	assert.match(proxy.target, /^https?:\/\//);
	assert.equal(proxy.changeOrigin, true);
});

// 必须走 Astro 的实际加载器，普通 import 无法覆盖用户终端遗留变量的场景。
test("旧 PUBLIC 地址为相对路径时不影响开发代理", () => {
	const output = execFileSync(
		process.execPath,
		[
			"--input-type=module",
			"-e",
			`
  import assert from 'node:assert/strict';
  import { resolveConfig } from './node_modules/astro/dist/core/config/config.js';
  import { loadEnv } from 'vite';
  const { astroConfig } = await resolveConfig({}, 'dev');
  const actual = astroConfig.vite.server.proxy['/api'].target;
  const configured = loadEnv('development', process.cwd(), 'BACKEND_').BACKEND_BASE_URL || 'https://api.northward.zone';
  assert.equal(actual, new URL(configured).origin);
  assert.match(actual, /^https?:\\/\\//);
  console.log('astro-proxy-ok');
 `,
		],
		{ env: { ...process.env, PUBLIC_BACKEND_BASE_URL: "/" }, encoding: "utf8" },
	);
	assert.match(output, /astro-proxy-ok/);
});
