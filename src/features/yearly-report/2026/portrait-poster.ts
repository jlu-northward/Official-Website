import {
	portraitFor,
	safeImageUrl,
	studyHoursText,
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

function drawCoverCircle(
	ctx: CanvasRenderingContext2D,
	image: HTMLImageElement,
	cx: number,
	cy: number,
	radius: number,
) {
	ctx.save();
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.closePath();
	ctx.clip();
	drawCoverImage(ctx, image, cx - radius, cy - radius, radius * 2, radius * 2);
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
	const artworkDataUrl = renderPortraitArtworkDataUrl(portrait.code, 960, 1100);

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
	cardBg.addColorStop(0, "rgba(10, 26, 48, 0.78)");
	cardBg.addColorStop(0.5, "rgba(7, 20, 40, 0.7)");
	cardBg.addColorStop(1, "rgba(9, 25, 46, 0.84)");
	ctx.fillStyle = cardBg;
	ctx.fill();
	ctx.lineWidth = 2.5;
	const borderGrad = ctx.createLinearGradient(
		cardX,
		cardY,
		cardX + cardW,
		cardY + cardH,
	);
	borderGrad.addColorStop(0, "rgba(253, 230, 138, 0.55)");
	borderGrad.addColorStop(0.5, "rgba(114, 220, 255, 0.4)");
	borderGrad.addColorStop(1, "rgba(253, 230, 138, 0.5)");
	ctx.strokeStyle = borderGrad;
	ctx.stroke();
	ctx.restore();

	// Card Header Row
	ctx.fillStyle = "rgba(220, 240, 255, 0.8)";
	ctx.font = `600 23px ${SANS}`;
	ctx.textAlign = "left";
	ctx.fillText(`JLU 1946–${year} · 43°49′N`, cardX + 54, cardY + 76);

	ctx.textAlign = "right";
	ctx.fillStyle = portrait.accent;
	ctx.fillText(portrait.enTitle, cardX + cardW - 54, cardY + 76);

	ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(cardX + 54, cardY + 110);
	ctx.lineTo(cardX + cardW - 54, cardY + 110);
	ctx.stroke();

	// 与网页复用同一程序场景，绘图失败时明确报错，不导出空白牌面。
	const artX = cardX + 76;
	const artY = cardY + 142;
	const artW = cardW - 152;
	const artH = 900;
	ctx.save();
	drawRoundedRect(ctx, artX, artY, artW, artH, 32);
	ctx.fillStyle = "rgba(4, 14, 28, 0.72)";
	ctx.fill();
	ctx.strokeStyle = portrait.accent;
	ctx.globalAlpha = 0.5;
	ctx.lineWidth = 2;
	ctx.stroke();
	ctx.globalAlpha = 1;
	ctx.clip();
	if (portraitImg) {
		drawCoverImage(ctx, portraitImg, artX, artY, artW, artH);
	}
	const artFade = ctx.createLinearGradient(artX, artY, artX, artY + artH);
	artFade.addColorStop(0, "rgba(5, 18, 34, 0.02)");
	artFade.addColorStop(1, "rgba(5, 18, 34, 0.34)");
	ctx.fillStyle = artFade;
	ctx.fillRect(artX, artY, artW, artH);
	ctx.restore();

	// User identity pill
	const pillY = cardY + 1116;
	ctx.font = `600 30px ${SANS}`;
	const trimmedName = name.length > 14 ? `${name.slice(0, 13)}…` : name;
	const nameWidth = ctx.measureText(trimmedName).width;
	const pillW = Math.min(cardW - 120, nameWidth + 108);
	const pillH = 68;
	const pillX = (W - pillW) / 2;

	drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 34);
	ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
	ctx.fill();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
	ctx.lineWidth = 1.5;
	ctx.stroke();

	if (avatarImg) {
		drawCoverCircle(ctx, avatarImg, pillX + 36, pillY + pillH / 2, 24);
	}
	ctx.fillStyle = "#f4faff";
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	ctx.fillText(trimmedName, pillX + 74, pillY + pillH / 2 + 1);
	ctx.textBaseline = "alphabetic";

	// Portrait Title & Tagline
	ctx.textAlign = "center";
	const titleGrad = ctx.createLinearGradient(W / 2 - 220, 0, W / 2 + 220, 0);
	titleGrad.addColorStop(0, "#ffffff");
	titleGrad.addColorStop(0.5, "#fef3c7");
	titleGrad.addColorStop(1, "#bae6fd");
	ctx.fillStyle = titleGrad;
	ctx.font = `700 94px ${SERIF}`;
	ctx.fillText(portrait.name, W / 2, cardY + 1312);

	ctx.fillStyle = portrait.accent;
	ctx.font = `500 34px ${SANS}`;
	const taglineLines = wrapText(ctx, `“${portrait.tagline}”`, cardW - 156);
	taglineLines.forEach((line, index) => {
		ctx.fillText(
			line,
			W / 2,
			cardY + 1386 + (index - (taglineLines.length - 1) / 2) * 44,
		);
	});

	ctx.strokeStyle = "rgba(247, 201, 110, 0.55)";
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(W / 2 - 76, cardY + 1436);
	ctx.lineTo(W / 2 + 76, cardY + 1436);
	ctx.stroke();

	// Body Copy
	ctx.fillStyle = "rgba(232, 245, 255, 0.9)";
	const maxBodyHeight = 290;
	let bodyFontSize = 30;
	let bodyLines: string[] = [];
	do {
		ctx.font = `400 ${bodyFontSize}px ${SERIF}`;
		bodyLines = wrapText(ctx, portrait.body, cardW - 156);
		if (bodyLines.length * bodyFontSize * 1.35 <= maxBodyHeight) break;
		bodyFontSize--;
	} while (bodyFontSize > 18);
	bodyLines.forEach((line, index) =>
		ctx.fillText(line, W / 2, cardY + 1490 + index * bodyFontSize * 1.35),
	);

	// 3-Column Summary Metrics Strip
	const statsY = cardY + 1790;
	const statsH = 168;
	const statsX = cardX + 46;
	const statsW = cardW - 92;
	drawRoundedRect(ctx, statsX, statsY, statsW, statsH, 28);
	ctx.fillStyle = "rgba(4, 14, 28, 0.62)";
	ctx.fill();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
	ctx.lineWidth = 1.5;
	ctx.stroke();

	const hasStudy = report.study.hasSchedule && report.study.courseCount > 0;
	const summaryMetrics = [
		{ value: `${report.footprint.activeDays}`, unit: "天", label: "向北足迹" },
		hasStudy
			? {
					value: studyHoursText(report.study.totalClassMinutes),
					unit: "h",
					label: "课表时光",
				}
			: {
					value: `${report.footprint.longestStreakDays}`,
					unit: "天",
					label: "最长连续",
				},
		{
			value: `${report.connection.connectedUserCount}`,
			unit: "位",
			label: "校园交集",
		},
	];

	const colW = statsW / 3;
	summaryMetrics.forEach((metric, index) => {
		const cx = statsX + colW * index + colW / 2;
		if (index > 0) {
			ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
			ctx.beginPath();
			ctx.moveTo(statsX + colW * index, statsY + 36);
			ctx.lineTo(statsX + colW * index, statsY + statsH - 36);
			ctx.stroke();
		}
		ctx.textAlign = "center";
		ctx.fillStyle = "#ffffff";
		ctx.font = `700 48px ${SANS}`;
		ctx.fillText(`${metric.value}${metric.unit}`, cx, statsY + 86);
		ctx.fillStyle = "rgba(186, 220, 245, 0.78)";
		ctx.font = `400 24px ${SANS}`;
		ctx.fillText(metric.label, cx, statsY + 130);
	});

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
