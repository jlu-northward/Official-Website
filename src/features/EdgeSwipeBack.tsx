import { useEffect, useRef } from "react";
import { FiChevronLeft } from "react-icons/fi";
import { isEmbeddedEnvironment } from "../lib/host-bridge";

const EDGE_WIDTH = 28;
const LOCK_DX = 10;
const TRIGGER_DX = 56;
const FLING_DX = 28;
const FLING_VELOCITY = 0.35;

export function shouldTriggerEdgeSwipeBack(dx: number, dtMs: number): boolean {
	if (dx >= TRIGGER_DX) return true;
	const elapsed = Math.max(1, dtMs);
	return dx >= FLING_DX && dx / elapsed >= FLING_VELOCITY;
}

function hasHorizontalScrollBack(target: EventTarget | null): boolean {
	let node = target instanceof Element ? target : null;
	while (node && node !== document.documentElement) {
		if (node.scrollLeft > 0) return true;
		node = node.parentElement;
	}
	return false;
}

function hasBlockingOverlay(): boolean {
	return Boolean(
		document.querySelector("dialog[open], .yarl__root, [role='dialog']"),
	);
}

/**
 * App 内嵌 SPA 子页面专用的左边缘右滑返回：
 * 避开 iOS WKWebView 同文档无快照导致的约 1s 白屏，直接零闪白回退并保留滚动位置。
 */
export default function EdgeSwipeBack({
	enabled,
	onBack,
}: {
	enabled: boolean;
	onBack: () => void;
}) {
	const indicatorRef = useRef<HTMLDivElement>(null);
	const onBackRef = useRef(onBack);
	onBackRef.current = onBack;

	useEffect(() => {
		if (!enabled || typeof window === "undefined" || !isEmbeddedEnvironment()) {
			return;
		}
		let phase: "idle" | "tracking" | "locked" | "cancelled" = "idle";
		let startX = 0;
		let startY = 0;
		let startTime = 0;
		let lastDx = 0;

		const resetIndicator = () => {
			const el = indicatorRef.current;
			if (!el) return;
			el.style.transition = "transform 160ms ease-out, opacity 140ms ease-out";
			el.style.opacity = "0";
			el.style.transform = "translate3d(-44px, -50%, 0) scale(0.92)";
			el.dataset.ready = "false";
		};

		const onTouchStart = (event: TouchEvent) => {
			if (event.touches.length !== 1) {
				phase = "cancelled";
				return;
			}
			const touch = event.touches[0];
			if (
				touch.clientX > EDGE_WIDTH ||
				hasBlockingOverlay() ||
				hasHorizontalScrollBack(event.target) ||
				(event.target instanceof Element &&
					(event.target.tagName === "INPUT" ||
						event.target.tagName === "TEXTAREA") &&
					document.activeElement === event.target)
			) {
				phase = "idle";
				return;
			}
			phase = "tracking";
			startX = touch.clientX;
			startY = touch.clientY;
			startTime = performance.now();
			lastDx = 0;
		};

		const onTouchMove = (event: TouchEvent) => {
			if (phase === "idle" || phase === "cancelled") return;
			if (event.touches.length !== 1) {
				phase = "cancelled";
				resetIndicator();
				return;
			}
			const touch = event.touches[0];
			const dx = touch.clientX - startX;
			const dy = touch.clientY - startY;
			if (phase === "tracking") {
				if (dx < -6 || (Math.abs(dy) > 12 && Math.abs(dy) >= dx)) {
					phase = "cancelled";
					return;
				}
				if (dx >= LOCK_DX && dx > Math.abs(dy) * 1.4) {
					phase = "locked";
				} else {
					return;
				}
			}
			lastDx = dx;
			const el = indicatorRef.current;
			if (!el) return;
			const progress = Math.min(1, Math.max(0, dx / 72));
			const offsetX = -38 + progress * 52;
			const ready = dx >= TRIGGER_DX;
			el.style.transition = "none";
			el.style.opacity = String(Math.min(1, progress * 1.35));
			el.style.transform = `translate3d(${offsetX.toFixed(1)}px, -50%, 0) scale(${(ready ? 1.06 : 0.92 + progress * 0.1).toFixed(3)})`;
			el.dataset.ready = ready ? "true" : "false";
		};

		const onTouchEnd = () => {
			if (phase === "locked") {
				const dt = performance.now() - startTime;
				const triggered = shouldTriggerEdgeSwipeBack(lastDx, dt);
				resetIndicator();
				phase = "idle";
				if (triggered) onBackRef.current();
				return;
			}
			phase = "idle";
		};

		const onTouchCancel = () => {
			if (phase === "locked") resetIndicator();
			phase = "idle";
		};

		window.addEventListener("touchstart", onTouchStart, { passive: true });
		window.addEventListener("touchmove", onTouchMove, { passive: true });
		window.addEventListener("touchend", onTouchEnd, { passive: true });
		window.addEventListener("touchcancel", onTouchCancel, { passive: true });
		return () => {
			resetIndicator();
			window.removeEventListener("touchstart", onTouchStart);
			window.removeEventListener("touchmove", onTouchMove);
			window.removeEventListener("touchend", onTouchEnd);
			window.removeEventListener("touchcancel", onTouchCancel);
		};
	}, [enabled]);

	if (!enabled) return null;

	return (
		<div
			ref={indicatorRef}
			aria-hidden="true"
			data-ready="false"
			style={{
				opacity: 0,
				transform: "translate3d(-44px, -50%, 0) scale(0.92)",
			}}
			className="pointer-events-none fixed left-0 top-1/2 z-50 grid h-9 w-9 place-items-center rounded-full border border-border/70 bg-card/95 text-foreground shadow-lg backdrop-blur-md will-change-transform data-[ready=true]:border-primary/45 data-[ready=true]:text-primary"
		>
			<FiChevronLeft className="h-5 w-5" />
		</div>
	);
}
