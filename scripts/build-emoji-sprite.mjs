import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EMOJIS_TS = resolve(ROOT, "src/features/share/emojis.ts");
const EMOJI_DIR = resolve(ROOT, "public/emojis");
const OUT_FILE = resolve(EMOJI_DIR, "emoji_sprite.webp");

const src = readFileSync(EMOJIS_TS, "utf8");
const names = [];
for (const match of src.matchAll(/"\[[^\]]+\]":\s*"([^"]+)"/g)) {
	names.push(match[1]);
}

const COLS = 7;
const ROWS = Math.ceil(names.length / COLS);
const CELL = 90; // 3x Retina for 30x30px display

const composites = [];
for (let i = 0; i < names.length; i++) {
	const name = names[i];
	const buf = await sharp(resolve(EMOJI_DIR, `${name}.png`))
		.resize(CELL, CELL, {
			fit: "contain",
			background: { r: 0, g: 0, b: 0, alpha: 0 },
		})
		.png()
		.toBuffer();
	const col = i % COLS;
	const row = Math.floor(i / COLS);
	composites.push({ input: buf, left: col * CELL, top: row * CELL });
}

const info = await sharp({
	create: {
		width: COLS * CELL,
		height: ROWS * CELL,
		channels: 4,
		background: { r: 0, g: 0, b: 0, alpha: 0 },
	},
})
	.composite(composites)
	.webp({ quality: 90, alphaQuality: 95, effort: 5 })
	.toFile(OUT_FILE);

console.log(`Generated ${OUT_FILE}:`, {
	count: names.length,
	cols: COLS,
	rows: ROWS,
	...info,
});
