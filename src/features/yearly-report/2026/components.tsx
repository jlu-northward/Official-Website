import {
	useEffect,
	useMemo,
	useRef,
	useState,
	type PointerEvent as ReactPointerEvent,
	type ReactNode,
} from "react";
import confetti from "canvas-confetti";
import {
	motion,
	useMotionTemplate,
	useMotionValue,
	useSpring,
	useTransform,
} from "framer-motion";
import {
	PERIOD_SLOTS,
	decodeOnlineDateBitmap,
	type PeriodVisual,
	type ConnectionDetailItem,
} from "./data-2026";

/** Trigger celebratory aurora & champagne-gold confetti burst (respects reduced motion). */
export function fireReportConfetti(mode: "gate" | "finale" | "save") {
	if (typeof window === "undefined") return;
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	const colors = ["#f7c96e", "#fde68a", "#72dcff", "#a78bfa", "#ffffff"];
	if (mode === "gate") {
		void confetti({
			particleCount: 46,
			spread: 74,
			startVelocity: 32,
			ticks: 160,
			gravity: 0.75,
			scalar: 0.85,
			origin: { x: 0.5, y: 0.64 },
			colors,
			disableForReducedMotion: true,
		});
		return;
	}
	if (mode === "save") {
		void confetti({
			particleCount: 38,
			spread: 60,
			startVelocity: 28,
			origin: { x: 0.5, y: 0.85 },
			colors,
			disableForReducedMotion: true,
		});
		return;
	}
	// Dual side cannons for finale arrival
	void confetti({
		particleCount: 32,
		angle: 62,
		spread: 58,
		startVelocity: 38,
		origin: { x: 0.05, y: 0.72 },
		colors,
		disableForReducedMotion: true,
	});
	void confetti({
		particleCount: 32,
		angle: 118,
		spread: 58,
		startVelocity: 38,
		origin: { x: 0.95, y: 0.72 },
		colors,
		disableForReducedMotion: true,
	});
}

/**
 * Volumetric snow, bokeh stardust & occasional shooting stars on a 60fps canvas.
 * Pauses automatically when hidden or when prefers-reduced-motion is enabled.
 */
export function StarSnowCanvas({ celebrate = false }: { celebrate?: boolean }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas || typeof window === "undefined") return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		let raf = 0;
		let width = 0;
		let height = 0;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);

		const resize = () => {
			width = window.innerWidth;
			height = window.innerHeight;
			canvas.width = Math.floor(width * dpr);
			canvas.height = Math.floor(height * dpr);
			canvas.style.width = `${width}px`;
			canvas.style.height = `${height}px`;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};
		resize();

		const count = celebrate ? 68 : 46;
		const particles = Array.from({ length: count }, (_, idx) => {
			const bokeh = idx % 9 === 0;
			return {
				x: Math.random() * width,
				y: Math.random() * height,
				r: bokeh
					? 4 + Math.random() * 5
					: celebrate
						? 1.3 + Math.random() * 2.4
						: 0.9 + Math.random() * 1.9,
				vy: bokeh
					? 0.1 + Math.random() * 0.2
					: celebrate
						? 0.35 + Math.random() * 0.65
						: 0.18 + Math.random() * 0.42,
				vx: (Math.random() - 0.5) * 0.32,
				phase: Math.random() * Math.PI * 2,
				twinkleSpeed: 0.012 + Math.random() * 0.022,
				gold: celebrate ? idx % 2 === 0 : idx % 4 === 0,
				bokeh,
			};
		});

		type Meteor = {
			x: number;
			y: number;
			vx: number;
			vy: number;
			life: number;
			maxLife: number;
		};
		let meteor: Meteor | null = null;
		let meteorCooldown = 140;

		const render = () => {
			if (document.hidden) {
				raf = window.requestAnimationFrame(render);
				return;
			}
			ctx.clearRect(0, 0, width, height);

			// Occasional shooting star
			meteorCooldown -= 1;
			if (!meteor && meteorCooldown <= 0) {
				meteor = {
					x: width * (0.35 + Math.random() * 0.6),
					y: height * (0.04 + Math.random() * 0.24),
					vx: -6.5 - Math.random() * 3,
					vy: 3.2 + Math.random() * 1.8,
					life: 0,
					maxLife: 34,
				};
				meteorCooldown = 220 + Math.floor(Math.random() * 260);
			}
			if (meteor) {
				meteor.life += 1;
				meteor.x += meteor.vx;
				meteor.y += meteor.vy;
				const progress = meteor.life / meteor.maxLife;
				const alpha = Math.sin(progress * Math.PI) * 0.72;
				const tailX = meteor.x - meteor.vx * 7;
				const tailY = meteor.y - meteor.vy * 7;
				const grad = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
				grad.addColorStop(0, `rgba(254, 243, 199, ${alpha.toFixed(3)})`);
				grad.addColorStop(1, "rgba(114, 220, 255, 0)");
				ctx.strokeStyle = grad;
				ctx.lineWidth = 1.6;
				ctx.lineCap = "round";
				ctx.beginPath();
				ctx.moveTo(meteor.x, meteor.y);
				ctx.lineTo(tailX, tailY);
				ctx.stroke();
				if (meteor.life >= meteor.maxLife) meteor = null;
			}

			for (const p of particles) {
				p.phase += p.twinkleSpeed;
				p.y += p.vy;
				p.x += p.vx + Math.sin(p.phase * 0.55) * 0.22;
				if (p.y > height + 16) {
					p.y = -16;
					p.x = Math.random() * width;
				}
				if (p.x < -16) p.x = width + 16;
				if (p.x > width + 16) p.x = -16;

				const baseAlpha = p.bokeh ? 0.14 : 0.75;
				const alpha =
					baseAlpha * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase)));
				if (p.bokeh) {
					const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.2);
					g.addColorStop(
						0,
						p.gold
							? `rgba(253, 224, 138, ${alpha.toFixed(3)})`
							: `rgba(125, 211, 252, ${alpha.toFixed(3)})`,
					);
					g.addColorStop(1, "rgba(0,0,0,0)");
					ctx.fillStyle = g;
					ctx.beginPath();
					ctx.arc(p.x, p.y, p.r * 2.2, 0, Math.PI * 2);
					ctx.fill();
				} else {
					ctx.fillStyle = p.gold
						? `rgba(250, 219, 134, ${alpha.toFixed(3)})`
						: `rgba(226, 244, 255, ${alpha.toFixed(3)})`;
					ctx.beginPath();
					ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
					ctx.fill();
				}
			}
			raf = window.requestAnimationFrame(render);
		};

		raf = window.requestAnimationFrame(render);
		window.addEventListener("resize", resize);
		return () => {
			window.cancelAnimationFrame(raf);
			window.removeEventListener("resize", resize);
		};
	}, [celebrate]);

	return (
		<canvas ref={canvasRef} className="yr-particle-canvas" aria-hidden="true" />
	);
}

/** Smooth easeOutExpo animated counter triggered when slide becomes active. */
export function CountUpNumber({
	value,
	active,
	decimals = 0,
	duration = 950,
}: {
	value: number;
	active: boolean;
	decimals?: number;
	duration?: number;
}) {
	const [display, setDisplay] = useState(() =>
		decimals > 0 ? value.toFixed(decimals) : String(Math.round(value)),
	);

	useEffect(() => {
		if (!active) return;
		if (
			typeof window === "undefined" ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
			value === 0
		) {
			setDisplay(
				decimals > 0 ? value.toFixed(decimals) : String(Math.round(value)),
			);
			return;
		}
		let raf = 0;
		const start = performance.now();
		const step = (now: number) => {
			const progress = Math.min(1, (now - start) / duration);
			const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
			const current = value * eased;
			setDisplay(
				decimals > 0 ? current.toFixed(decimals) : String(Math.round(current)),
			);
			if (progress < 1) raf = window.requestAnimationFrame(step);
		};
		raf = window.requestAnimationFrame(step);
		return () => window.cancelAnimationFrame(raf);
	}, [active, value, decimals, duration]);

	return <>{display}</>;
}

/**
 * 365-day starlight matrix visualizing how many days of the year lit up.
 * Renders a 25x15 (365-cell) constellation grid where active ratio lights up in an aurora wave.
 */
export function YearConstellationMatrix({
	activeDays,
	longestStreak,
	onlineDateBitmap,
	active,
}: {
	activeDays: number;
	longestStreak: number;
	onlineDateBitmap?: string;
	active: boolean;
}) {
	const total = 365;
	const litCount = Math.min(total, Math.max(0, Math.round(activeDays)));
	const streakCount = Math.min(
		litCount,
		Math.max(0, Math.round(longestStreak)),
	);
	const realDays = useMemo(
		() => decodeOnlineDateBitmap(onlineDateBitmap, total),
		[onlineDateBitmap],
	);
	const dots = useMemo(() => {
		if (realDays) {
			const result = new Uint8Array(total);
			for (let index = 0; index < total; index++) {
				if (realDays[index]) result[index] = 1;
			}
			let bestStart = 0;
			let bestLength = 0;
			let currentStart = 0;
			let currentLength = 0;
			for (let index = 0; index <= total; index++) {
				if (index < total && realDays[index]) {
					if (currentLength === 0) currentStart = index;
					currentLength += 1;
				} else {
					if (currentLength > bestLength) {
						bestStart = currentStart;
						bestLength = currentLength;
					}
					currentLength = 0;
				}
			}
			for (let index = bestStart; index < bestStart + bestLength; index++) {
				result[index] = 2;
			}
			return Array.from(result);
		}

		// Compatibility fallback for reports generated before the date bitmap.
		const result = new Uint8Array(total); // 0 = dim, 1 = cyan active, 2 = gold streak
		const streakStart = Math.max(0, Math.floor((total - streakCount) * 0.52));
		for (let i = 0; i < streakCount; i++) {
			result[streakStart + i] = 2;
		}
		let remaining = litCount - streakCount;
		let cursor = 13;
		while (remaining > 0) {
			if (result[cursor] === 0) {
				result[cursor] = 1;
				remaining -= 1;
			}
			cursor = (cursor + 7) % total;
		}
		return Array.from(result);
	}, [litCount, realDays, streakCount]);

	return (
		<div className="yr-matrix-card" aria-hidden="true">
			<div className="yr-matrix-head">
				<span>2026 · 365 DAYS STARFIELD</span>
				<span className="yr-matrix-legend">
					<i className="is-cyan" /> 在线
					<i className="is-gold" /> 最长连续在线
				</span>
			</div>
			<div className={`yr-matrix-grid ${active ? "is-lit" : ""}`}>
				{dots.map((kind, idx) => (
					<span
						key={idx}
						className={
							kind === 2
								? "yr-dot yr-dot--gold"
								: kind === 1
									? "yr-dot yr-dot--cyan"
									: "yr-dot"
						}
						style={
							kind > 0
								? { transitionDelay: `${Math.min(720, (idx % 35) * 18)}ms` }
								: undefined
						}
					/>
				))}
			</div>
		</div>
	);
}

/** 24-hour celestial astrolabe with rotating degree ring and sun/moon horizon arc. */
export function CelestialAstrolabe({
	visual,
	active,
}: {
	visual: PeriodVisual;
	active: boolean;
}) {
	const cx = 160;
	const cy = 132;
	const r = 104;
	const rad = ((180 - visual.arcAngle) * Math.PI) / 180;
	const orbX = cx + r * Math.cos(rad);
	const orbY = cy - r * Math.sin(rad);

	return (
		<div className="yr-celestial">
			<svg
				viewBox="0 0 320 156"
				className="yr-celestial-svg"
				aria-hidden="true"
			>
				<defs>
					<radialGradient id="yrOrbCorona" cx="50%" cy="50%" r="50%">
						<stop offset="0%" stopColor="#fff7d6" stopOpacity="1" />
						<stop offset="38%" stopColor="#f7c96e" stopOpacity="0.55" />
						<stop offset="100%" stopColor="#f7c96e" stopOpacity="0" />
					</radialGradient>
					<linearGradient id="yrArcTrail" x1="0%" y1="0%" x2="100%" y2="0%">
						<stop offset="0%" stopColor="rgba(114,220,255,0.2)" />
						<stop offset="55%" stopColor="rgba(253,230,138,0.85)" />
						<stop offset="100%" stopColor="#f7c96e" />
					</linearGradient>
				</defs>
				{/* Outer astrolabe arcs */}
				<path
					d="M 40 132 A 120 120 0 0 1 280 132"
					fill="none"
					stroke="rgba(255,255,255,0.1)"
					strokeWidth="1"
					strokeDasharray="2 7"
				/>
				<path
					d="M 56 132 A 104 104 0 0 1 264 132"
					fill="none"
					stroke="rgba(255,255,255,0.2)"
					strokeWidth="1.5"
					strokeDasharray="4 6"
				/>
				<path
					d="M 88 132 A 72 72 0 0 1 232 132"
					fill="none"
					stroke="rgba(255,255,255,0.1)"
					strokeWidth="1"
				/>
				<motion.path
					d="M 56 132 A 104 104 0 0 1 264 132"
					fill="none"
					stroke="url(#yrArcTrail)"
					strokeWidth="2.8"
					strokeLinecap="round"
					initial={{ pathLength: 0 }}
					animate={{ pathLength: active ? visual.arcAngle / 180 : 0 }}
					transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
				/>
				<line
					x1="22"
					y1="132"
					x2="298"
					y2="132"
					stroke="rgba(255,255,255,0.24)"
					strokeWidth="1"
				/>
				{/* Horizon ticks */}
				{[0, 45, 90, 135, 180].map((deg) => {
					const a = ((180 - deg) * Math.PI) / 180;
					const x1 = cx + 98 * Math.cos(a);
					const y1 = cy - 98 * Math.sin(a);
					const x2 = cx + 110 * Math.cos(a);
					const y2 = cy - 110 * Math.sin(a);
					return (
						<line
							key={deg}
							x1={x1}
							y1={y1}
							x2={x2}
							y2={y2}
							stroke="rgba(255,255,255,0.28)"
							strokeWidth="1.2"
						/>
					);
				})}
				{/* Celestial Orb */}
				<motion.g
					initial={{ opacity: 0, scale: 0.35 }}
					animate={
						active ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.35 }
					}
					transition={{ delay: 0.35, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
					style={{ transformOrigin: `${orbX}px ${orbY}px` }}
				>
					<circle cx={orbX} cy={orbY} r="34" fill="url(#yrOrbCorona)" />
					{visual.isMoon ? (
						<path
							d={`M ${orbX + 5} ${orbY - 10} A 11 11 0 1 0 ${orbX + 5} ${orbY + 10} A 8.4 8.4 0 1 1 ${orbX + 5} ${orbY - 10} Z`}
							fill="#fef3c7"
						/>
					) : (
						<circle cx={orbX} cy={orbY} r="10.5" fill="#fffbeb" />
					)}
				</motion.g>
			</svg>
			<div className="yr-period-pills" role="list" aria-label="在线时段分布">
				{PERIOD_SLOTS.map((slot, index) => (
					<span
						key={slot}
						role="listitem"
						className={`yr-period-pill ${index === visual.slotIndex ? "is-active" : ""}`}
					>
						{slot}
					</span>
				))}
			</div>
		</div>
	);
}

/** 社区评论、收到的回复与两类评论获赞组成的回响圆环。 */
export function EchoActivityRings({
	comments,
	likes,
	replies,
	rateLikes,
	active,
}: {
	comments: number;
	likes: number;
	replies: number;
	rateLikes: number;
	active: boolean;
}) {
	const totalLikes = likes + rateLikes;
	const maxVal = Math.max(1, comments, totalLikes, replies);
	const rings = [
		{
			label: "留下评论",
			unit: "条",
			value: comments,
			r: 86,
			colorStart: "#38bdf8",
			colorEnd: "#818cf8",
			id: "ringCyan",
			dotClass: "is-cyan",
		},
		{
			label: "收到回复",
			unit: "次",
			value: replies,
			r: 65,
			colorStart: "#f472b6",
			colorEnd: "#fb7185",
			id: "ringRose",
			dotClass: "is-rose",
		},
		{
			label: "收到评论点赞",
			unit: "次",
			value: totalLikes,
			r: 44,
			colorStart: "#fde047",
			colorEnd: "#f59e0b",
			id: "ringGold",
			dotClass: "is-gold",
		},
	];

	return (
		<div className="yr-rings-panel">
			<div className="yr-rings-visual">
				<svg viewBox="0 0 212 212" className="yr-rings-svg" aria-hidden="true">
					<defs>
						{rings.map((ring) => (
							<linearGradient
								key={ring.id}
								id={ring.id}
								x1="0%"
								y1="0%"
								x2="100%"
								y2="100%"
							>
								<stop offset="0%" stopColor={ring.colorStart} />
								<stop offset="100%" stopColor={ring.colorEnd} />
							</linearGradient>
						))}
					</defs>
					{rings.map((ring, idx) => {
						const circ = 2 * Math.PI * ring.r;
						const ratio =
							ring.value > 0
								? Math.max(0.14, Math.min(0.92, (ring.value / maxVal) * 0.88))
								: 0.03;
						const offset = circ * (1 - ratio);
						return (
							<g key={ring.id}>
								<circle
									cx="106"
									cy="106"
									r={ring.r}
									fill="none"
									stroke="rgba(255,255,255,0.09)"
									strokeWidth="12"
								/>
								<motion.circle
									cx="106"
									cy="106"
									r={ring.r}
									fill="none"
									stroke={`url(#${ring.id})`}
									strokeWidth="12"
									strokeLinecap="round"
									strokeDasharray={circ}
									initial={{ strokeDashoffset: circ }}
									animate={{ strokeDashoffset: active ? offset : circ }}
									transition={{
										duration: 1.05,
										delay: 0.14 + idx * 0.14,
										ease: [0.22, 1, 0.36, 1],
									}}
									transform="rotate(-90 106 106)"
								/>
							</g>
						);
					})}
				</svg>
				<div className="yr-rings-total">
					<b>
						<CountUpNumber
							value={comments + totalLikes + replies}
							active={active}
						/>
					</b>
					<span>总回响</span>
				</div>
			</div>
			<div className="yr-rings-legend">
				{rings.map((ring) => (
					<div className="yr-rings-item" key={ring.label}>
						<span className={`yr-rings-dot ${ring.dotClass}`} />
						<div className="yr-rings-meta">
							<span>{ring.label}</span>
							<strong>
								<CountUpNumber value={ring.value} active={active} />
								<small>{ring.unit}</small>
							</strong>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

/** 联系人数决定星团密度，漂浮与轨道只作视觉表达，不代表真实用户轨迹。 */
export function ConstellationVisual({
	count,
	connections,
	active,
}: {
	count: number;
	connections: ConnectionDetailItem[];
	active: boolean;
}) {
	const colors = ["#72dcff", "#f7c96e", "#c4a5ff", "#f69bb8"];
	const clusters = connections.slice(0, 4);

	return (
		<div
			className={`yr-orbit-stage ${active ? "is-active" : ""}`}
			role="img"
			aria-label={`这一年，向北将你跟 ${count} 位同学联系在一起`}
		>
			<div className="yr-orbit-aura" aria-hidden="true" />
			<div className="yr-orbit-sweep" aria-hidden="true" />
			<svg className="yr-orbit-svg" viewBox="0 0 360 360" aria-hidden="true">
				<defs>
					<radialGradient id="yr-network-heart">
						<stop offset="0" stopColor="#17334f" stopOpacity="0.9" />
						<stop offset="0.8" stopColor="#0b2038" stopOpacity="0.9" />
						<stop offset="1" stopColor="#72dcff" stopOpacity="0.13" />
					</radialGradient>
					<filter
						id="yr-network-glow"
						x="-150%"
						y="-150%"
						width="400%"
						height="400%"
					>
						<feGaussianBlur stdDeviation="2.4" result="bloom" />
						<feMerge>
							<feMergeNode in="bloom" />
							<feMergeNode in="SourceGraphic" />
						</feMerge>
					</filter>
				</defs>
				<g className="yr-orbit-sky">
					{Array.from({ length: 32 }, (_, index) => {
						const angle = index * 2.399963;
						const radius = 100 + (index % 5) * 15;
						return (
							<circle
								key={index}
								className="yr-orbit-background-star"
								cx={180 + Math.cos(angle) * radius}
								cy={180 + Math.sin(angle) * radius}
								r={index % 3 === 0 ? 1.4 : 0.7}
								fill="#c6e8ff"
								opacity={0.25 + (index % 4) * 0.12}
							/>
						);
					})}
				</g>
				{[82, 120, 164].map((radius, index) => (
					<circle
						key={radius}
						className="yr-orbit-ring"
						cx="180"
						cy="180"
						r={radius}
						fill="none"
						stroke={index === 0 ? "#f7c96e" : "#72dcff"}
						strokeOpacity={index === 0 ? 0.25 : 0.14}
						strokeWidth="0.65"
						strokeDasharray={index === 1 ? "45 75 2 42" : "2 9"}
						style={{
							animationDuration: `${60 + index * 22}s`,
							animationDirection: index % 2 ? "reverse" : "normal",
						}}
					/>
				))}
				<circle
					cx="180"
					cy="180"
					r="68"
					fill="url(#yr-network-heart)"
					stroke="rgba(160,220,255,0.35)"
				/>
				{clusters.map((item, index) => {
					const angle = ((index * 90 - 90) * Math.PI) / 180;
					const cx = 180 + Math.cos(angle) * 126;
					const cy = 180 + Math.sin(angle) * 126;
					const color = colors[index];
					const dots = Math.min(
						80,
						24 + Math.ceil(Math.log2(Math.max(1, item.count)) * 6),
					);
					const path = `M ${180 + Math.cos(angle) * 72} ${180 + Math.sin(angle) * 72} Q ${180 + Math.cos(angle) * 102 - Math.sin(angle) * 15} ${180 + Math.sin(angle) * 102 + Math.cos(angle) * 15} ${cx} ${cy}`;
					return (
						<motion.g
							key={item.key}
							data-connection={item.key}
							data-count={item.count}
							initial={{ opacity: 0 }}
							animate={{ opacity: active ? 1 : 0 }}
							transition={{ duration: 1.2, delay: index * 0.16 }}
						>
							<title>{`${item.label}：${item.count}`}</title>
							<g
								className="yr-orbit-cluster"
								style={{
									color,
									animationDuration: `${7 + index * 1.3}s`,
									animationDelay: `${-index * 1.7}s`,
								}}
							>
								<path
									d={path}
									fill="none"
									stroke={color}
									strokeOpacity="0.26"
									strokeWidth="0.8"
								/>
								<path
									d={path}
									className="yr-orbit-stream"
									fill="none"
									stroke={color}
									strokeWidth="1.6"
									strokeDasharray="5 90"
									style={{ animationDelay: `${-index * 1.4}s` }}
								/>
								<g
									className="yr-orbit-dust"
									style={{
										transformOrigin: `${cx}px ${cy}px`,
										animationDuration: `${24 + index * 7}s`,
										animationDirection: index % 2 ? "reverse" : "normal",
									}}
								>
									{Array.from({ length: dots }, (_, dot) => {
										const theta = dot * 2.399963 + index;
										const radius = 11 + 26 * Math.sqrt((dot + 1) / dots);
										return (
											<circle
												key={dot}
												className="yr-orbit-star"
												cx={cx + Math.cos(theta) * radius}
												cy={cy + Math.sin(theta) * radius}
												r={dot % 7 === 0 ? 2 : 0.9 + (dot % 3) * 0.2}
												fill={color}
												filter={
													dot % 7 === 0 ? "url(#yr-network-glow)" : undefined
												}
												style={{
													animationDelay: `${-dot * 0.38}s`,
													animationDuration: `${2.6 + (dot % 5) * 0.8}s`,
												}}
											/>
										);
									})}
								</g>
								<circle cx={cx} cy={cy} r="18" fill={color} opacity="0.08" />
								<circle
									cx={cx}
									cy={cy}
									r="11"
									fill="none"
									stroke={color}
									className="yr-orbit-halo"
									style={{
										transformOrigin: `${cx}px ${cy}px`,
										animationDelay: `${-index * 0.9}s`,
									}}
								/>
								<circle
									cx={cx}
									cy={cy}
									r="4.5"
									fill={color}
									filter="url(#yr-network-glow)"
								/>
								<circle cx={cx - 1} cy={cy - 1} r="1.6" fill="#fff8dc" />
								<g className="yr-orbit-count-label" aria-hidden="true">
									<rect
										x={cx - 35}
										y={cy + 24}
										width="70"
										height="19"
										rx="9.5"
										fill="#07182b"
										fillOpacity="0.86"
										stroke={color}
										strokeOpacity="0.5"
										strokeWidth="0.7"
									/>
									<text x={cx} y={cy + 36.5} textAnchor="middle">
										{item.label} {item.count}
									</text>
								</g>
							</g>
						</motion.g>
					);
				})}
			</svg>
			<div className="yr-orbit-core">
				<span className="yr-orbit-intro">这一年，向北将你跟</span>
				<strong style={count >= 1000 ? { fontSize: "1.9rem" } : undefined}>
					<CountUpNumber value={count} active={active} />
					<small>位</small>
				</strong>
				<span>同学联系在一起</span>
			</div>
		</div>
	);
}

export function JluSwanMark({ className = "" }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 64 28"
			fill="none"
			aria-hidden="true"
		>
			<path
				d="M21 20C21 15.6 24.4 13.5 27.6 13.5C30.4 13.5 32.2 15.2 33.4 16.8C31.8 12.2 29.4 9.5 28.4 7.4C27.7 5.9 28.6 4.2 30.3 4.2C31.8 4.2 32.8 5.2 33 6.5"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
			<path
				d="M43 20C43 15.6 39.6 13.5 36.4 13.5C33.6 13.5 31.8 15.2 30.6 16.8C32.2 12.2 34.6 9.5 35.6 7.4C36.3 5.9 35.4 4.2 33.7 4.2C32.2 4.2 31.2 5.2 31 6.5"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
			<path
				d="M8 22.5C15 20.8 23 20.8 32 22.5C41 24.2 49 24.2 56 22.5"
				stroke="currentColor"
				strokeOpacity="0.65"
				strokeWidth="1.2"
				strokeLinecap="round"
			/>
		</svg>
	);
}

export function GinkgoLeaf({ className = "" }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 36 36"
			fill="none"
			aria-hidden="true"
		>
			<path
				d="M18 32V20M18 20C10.5 20 5 14.8 4.5 8.5C9.5 6.8 14.5 9.2 17.3 13.2L18 9.2L18.7 13.2C21.5 9.2 26.5 6.8 31.5 8.5C31 14.8 25.5 20 18 20Z"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
				fill="currentColor"
				fillOpacity="0.16"
			/>
		</svg>
	);
}

const JLU_LANDMARKS = [
	"前卫南区",
	"鼎新楼",
	"清湖天鹅",
	"五月花广场",
	"逸夫教学楼",
	"朝阳 · 地质宫",
	"南岭校区",
	"南湖校区",
	"新民校区",
	"和平校区",
	"43°49′N 125°17′E",
	"求实创新 · 励志图强",
];

export function JluCampusMarquee() {
	return (
		<div className="yr-marquee" aria-hidden="true">
			<div className="yr-marquee-track">
				{[...JLU_LANDMARKS, ...JLU_LANDMARKS].map((item, idx) => (
					<span key={idx} className="yr-marquee-item">
						<i>✦</i> {item}
					</span>
				))}
			</div>
		</div>
	);
}

/**
 * Interactive 3D holographic tilt card (Apple Card / luxury collector foil sheen).
 * Reacts smoothly to touch drag or mouse hover, springs back gently on release.
 */
export function HoloTiltCard({
	children,
	className = "",
	style,
}: {
	children: ReactNode;
	className?: string;
	style?: React.CSSProperties;
}) {
	const rawX = useMotionValue(0.5);
	const rawY = useMotionValue(0.5);
	const smoothX = useSpring(rawX, { stiffness: 180, damping: 22 });
	const smoothY = useSpring(rawY, { stiffness: 180, damping: 22 });

	const rotateX = useTransform(smoothY, [0, 1], [10, -10]);
	const rotateY = useTransform(smoothX, [0, 1], [-12, 12]);
	const glareX = useTransform(smoothX, [0, 1], [0, 100]);
	const glareY = useTransform(smoothY, [0, 1], [0, 100]);
	const glareBg = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.26) 0%, rgba(247,201,110,0.12) 28%, rgba(114,220,255,0.08) 52%, transparent 72%)`;

	const updatePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
		const rect = event.currentTarget.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		rawX.set(
			Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
		);
		rawY.set(
			Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
		);
	};

	const resetPointer = () => {
		rawX.set(0.5);
		rawY.set(0.5);
	};

	return (
		<div className="yr-holo-perspective">
			<motion.div
				className={`yr-holo-card ${className}`}
				style={{
					...style,
					rotateX,
					rotateY,
					transformStyle: "preserve-3d",
				}}
				onPointerMove={updatePointer}
				onPointerLeave={resetPointer}
				onPointerCancel={resetPointer}
			>
				<motion.div
					className="yr-holo-glare"
					style={{ background: glareBg }}
					aria-hidden="true"
				/>
				{children}
			</motion.div>
		</div>
	);
}
