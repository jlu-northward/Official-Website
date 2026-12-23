import {
	portraitFor,
	portraitIntro,
	safeImageUrl,
	type UserProfile,
	type YearlyReport,
} from "./data-2026";

const SERIF =
	'"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif';
const SANS =
	'-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

function loadImage(src: string): Promise<HTMLImageElement | null> {
	if (!src) return Promise.resolve(null);
	return new Promise((resolve) => {
		const image = new Image();
		image.crossOrigin = "anonymous";
		const timer = window.setTimeout(() => resolve(null), 5000);
		image.onload = () => {
			window.clearTimeout(timer);
			resolve(image);
		};
		image.onerror = () => {
			window.clearTimeout(timer);
			resolve(null);
		};
		image.src = src;
	});
}

function drawRoundedRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number,
) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

function wrapText(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number,
): string[] {
	const lines: string[] = [];
	let current = "";
	for (const char of Array.from(text)) {
		if (char === "\n") {
			lines.push(current);
			current = "";
			continue;
		}
		const next = current + char;
		if (ctx.measureText(next).width > maxWidth && current) {
			lines.push(current);
			current = char;
		} else {
			current = next;
		}
	}
	if (current) lines.push(current);
	return lines;
}

function nicknameLines(
	ctx: CanvasRenderingContext2D,
	name: string,
	maxWidth: number,
): string[] {
	// 按字素截断，避免把表情或组合字符拆成两半。
	const text = name.replace(/\s+/g, " ");
	const characters =
		typeof Intl.Segmenter === "function"
			? Array.from(
					new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(text),
					(part) => part.segment,
				)
			: Array.from(text);
	const lines: string[] = [];
	let line: string[] = [];
	for (const char of characters) {
		if (line.length && ctx.measureText(line.join("") + char).width > maxWidth) {
			if (lines.length) {
				while (
					line.length &&
					ctx.measureText(line.join("") + "…").width > maxWidth
				)
					line.pop();
				return [lines[0], line.join("") + "…"];
			}
			lines.push(line.join(""));
			line = [];
		}
		line.push(char);
	}
	return [...lines, line.join("")];
}

function drawCoverImage(
	ctx: CanvasRenderingContext2D,
	image: HTMLImageElement,
	x: number,
	y: number,
	w: number,
	h: number,
) {
	const scale = Math.max(w / image.width, h / image.height);
	const dw = image.width * scale;
	const dh = image.height * scale;
	ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawCoverRoundedImage(
	ctx: CanvasRenderingContext2D,
	image: HTMLImageElement,
	x: number,
	y: number,
	size: number,
	radius: number,
) {
	ctx.save();
	drawRoundedRect(ctx, x, y, size, size, radius);
	ctx.clip();
	drawCoverImage(ctx, image, x, y, size, size);
	ctx.restore();
}

export async function renderPortraitPosterDataUrl(
	report: YearlyReport,
	profile: UserProfile,
	year: number,
): Promise<string> {
	const W = 1080;
	const H = 2400;
	const canvas = document.createElement("canvas");
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas context unavailable");

	const portrait = portraitFor(report.portrait?.code, report);
	const name = profile.nickname?.trim() || "同学";
	const avatarSrc = safeImageUrl(profile.avatar) || "/avatars/default.png";
	const { renderPortraitArtworkDataUrl } = await import("./PortraitArtwork");
	const artworkDataUrl = renderPortraitArtworkDataUrl(portrait.code, 960, 960);

	const [backdropImg, logoImg, portraitImg, avatarImg] = await Promise.all([
		loadImage("/yearly-report/2026/jlu-qinghu-swan.webp"),
		loadImage("/brand/logo.png"),
		loadImage(artworkDataUrl),
		loadImage(avatarSrc).then(
			(img) => img ?? loadImage("/avatars/default.png"),
		),
	]);
	if (!portraitImg) throw new Error("年度画像绘制失败，请重试");
	if (!logoImg) throw new Error("品牌 Logo 加载失败，请重试");

	// 1. Full-bleed Aurora Campus Artwork + Cinematic Dark Vignette
	const fallbackBg = ctx.createLinearGradient(0, 0, W, H);
	fallbackBg.addColorStop(0, "#051123");
	fallbackBg.addColorStop(0.5, "#0d2948");
	fallbackBg.addColorStop(1, "#07182d");
	ctx.fillStyle = fallbackBg;
	ctx.fillRect(0, 0, W, H);

	if (backdropImg) {
		ctx.save();
		drawCoverImage(ctx, backdropImg, 0, 0, W, H);
		const scrim = ctx.createLinearGradient(0, 0, 0, H);
		scrim.addColorStop(0, "rgba(5, 17, 35, 0.56)");
		scrim.addColorStop(0.35, "rgba(6, 18, 36, 0.68)");
		scrim.addColorStop(0.75, "rgba(5, 16, 33, 0.72)");
		scrim.addColorStop(1, "rgba(4, 12, 26, 0.88)");
		ctx.fillStyle = scrim;
		ctx.fillRect(0, 0, W, H);
		ctx.restore();
	}

	// Giant subtle year watermark
	ctx.save();
	ctx.font = `800 210px ${SANS}`;
	ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
	ctx.textAlign = "center";
	ctx.fillText(String(year), W / 2, 238);
	ctx.restore();

	// 2. Frosted Collector Card
	const cardX = 72;
	const cardY = 176;
	const cardW = W - cardX * 2;
	const cardH = 2040;

	ctx.save();
	drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
	const cardBg = ctx.createLinearGradient(
		cardX,
		cardY,
		cardX + cardW,
		cardY + cardH,
	);
	cardBg.addColorStop(0, "rgba(10, 26, 48, 0.4)");
	cardBg.addColorStop(0.5, "rgba(7, 20, 40, 0.56)");
	cardBg.addColorStop(1, "rgba(9, 25, 46, 0.72)");
	ctx.fillStyle = cardBg;
	ctx.fill();
	ctx.lineWidth = 2.5;
	const borderGrad = ctx.createLinearGradient(
		cardX,
		cardY,
		cardX + cardW,
		cardY + cardH,
	);
	borderGrad.addColorStop(0, "rgba(211, 235, 250, 0.55)");
	borderGrad.addColorStop(0.5, "rgba(164, 201, 230, 0.26)");
	borderGrad.addColorStop(1, "rgba(211, 235, 250, 0.5)");
	ctx.strokeStyle = borderGrad;
	ctx.stroke();
	ctx.restore();

	// Card Header Row
	ctx.fillStyle = "rgba(220, 240, 255, 0.8)";
	ctx.font = `600 23px ${SANS}`;
	ctx.textAlign = "left";
	ctx.fillText(`向北${year}年度画像`, cardX + 54, cardY + 76);

	ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(cardX + 54, cardY + 110);
	ctx.lineTo(cardX + cardW - 54, cardY + 110);
	ctx.stroke();

	// 透明徽章直接叠在年报底图上，使用完整静帧。
	const diameter = cardW - 84;
	ctx.drawImage(
		portraitImg,
		(W - diameter) / 2,
		cardY + 160,
		diameter,
		diameter,
	);

	// 头像与一至两行昵称整体居中。
	const centerY = cardY + 1100;
	ctx.font = `600 36px ${SANS}`;
	const names = nicknameLines(ctx, name, 360);
	const nameWidth = Math.max(
		...names.map((line) => ctx.measureText(line).width),
	);
	const x = (W - nameWidth - (avatarImg ? 100 : 0)) / 2;
	if (avatarImg) drawCoverRoundedImage(ctx, avatarImg, x, centerY - 40, 80, 16);
	ctx.fillStyle = "#f4faff";
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	names.forEach((line, index) => {
		ctx.fillText(
			line,
			x + (avatarImg ? 100 : 0),
			centerY + (index - (names.length - 1) / 2) * 44,
		);
	});
	ctx.textBaseline = "alphabetic";

	// 与卡片按相同的语义断行，按实际字重测量各段。
	const introLines = portraitIntro(portrait).split("\n");
	introLines.forEach((line, index) => {
		const parts = line
			.split(/(\d+(?:\.\d+)?%?)/g)
			.filter(Boolean)
			.map((value) => {
				const highlight = /\d/.test(value);
				const font = highlight ? `800 46px ${SANS}` : `500 34px ${SANS}`;
				ctx.font = font;
				return { value, font, highlight, width: ctx.measureText(value).width };
			});
		let left = (W - parts.reduce((total, part) => total + part.width, 0)) / 2;
		const y = cardY + 1280 + (index - (introLines.length - 1) / 2) * 56;
		for (const part of parts) {
			ctx.font = part.font;
			ctx.fillStyle = part.highlight
				? portrait.accent
				: "rgba(232, 245, 255, 0.88)";
			ctx.fillText(part.value, left, y);
			left += part.width;
		}
	});
	ctx.textAlign = "center";
	const titleGrad = ctx.createLinearGradient(W / 2 - 220, 0, W / 2 + 220, 0);
	titleGrad.addColorStop(0, portrait.accent);
	titleGrad.addColorStop(0.5, "#f8fbff");
	titleGrad.addColorStop(1, portrait.accent);
	ctx.fillStyle = titleGrad;
	ctx.font = `700 104px ${SERIF}`;
	ctx.fillText(portrait.name, W / 2, cardY + 1512);

	ctx.strokeStyle = "rgba(247, 201, 110, 0.55)";
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(W / 2 - 76, cardY + 1568);
	ctx.lineTo(W / 2 + 76, cardY + 1568);
	ctx.stroke();

	// Body Copy
	ctx.fillStyle = "rgba(232, 245, 255, 0.9)";
	const maxBodyHeight = 360;
	let bodyFontSize = 33;
	let bodyLines: string[] = [];
	do {
		ctx.font = `400 ${bodyFontSize}px ${SERIF}`;
		bodyLines = wrapText(ctx, portrait.body, cardW - 156);
		if (bodyLines.length * bodyFontSize * 1.35 <= maxBodyHeight) break;
		bodyFontSize--;
	} while (bodyFontSize > 18);
	bodyLines.forEach((line, index) =>
		ctx.fillText(line, W / 2, cardY + 1640 + index * bodyFontSize * 1.35),
	);

	// 3. Footer Brand Seal
	const footY = 2300;
	if (logoImg) {
		ctx.save();
		drawRoundedRect(ctx, cardX, footY - 36, 72, 72, 20);
		ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
		ctx.fill();
		ctx.clip();
		ctx.drawImage(logoImg, cardX + 8, footY - 28, 56, 56);
		ctx.restore();
	}
	ctx.textAlign = "left";
	ctx.fillStyle = "#ffffff";
	ctx.font = `600 32px ${SANS}`;
	ctx.fillText("向北 · 吉大校园社区", cardX + 94, footY - 3);
	ctx.fillStyle = portrait.accent;
	ctx.font = `600 26px ${SANS}`;
	ctx.fillText(`${year} 年度回顾`, cardX + 94, footY + 34);

	ctx.textAlign = "right";
	ctx.fillStyle = "#f7c96e";
	ctx.font = `600 24px ${SANS}`;
	ctx.fillText("官网：https://northward.zone", W - cardX, footY + 12);

	return canvas.toDataURL("image/png");
}
