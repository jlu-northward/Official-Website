import {
	useEffect,
	useLayoutEffect,
	useState,
	type AnchorHTMLAttributes,
	type KeyboardEvent,
	type MouseEvent,
} from "react";
import { cn } from "../../lib/utils";

const useIsomorphicLayoutEffect =
	typeof document !== "undefined" ? useLayoutEffect : useEffect;

export function isEmbeddedApp(): boolean {
	return (
		typeof document !== "undefined" &&
		(document.documentElement.hasAttribute("data-embedded") ||
			"flutter_inappwebview" in window ||
			"northwardCapabilities" in window)
	);
}

export interface AppLinkProps
	extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
	href: string;
	onNavigate?: () => void;
}

// App 内嵌态下移除 <a> 的 href 属性并通过 JS 导航，保留无障碍语义与 SSR/水合一致，
// 同时彻底屏蔽 iOS WKWebView 长按链接弹出“打开网站 / 预览”菜单。
export default function AppLink({
	href,
	target,
	rel,
	className,
	onClick,
	onKeyDown,
	onNavigate,
	children,
	...rest
}: AppLinkProps) {
	const [embedded, setEmbedded] = useState(false);

	useIsomorphicLayoutEffect(() => {
		const sync = () => setEmbedded(isEmbeddedApp());
		sync();
		window.addEventListener("websiteThemeChanged", sync);
		return () => window.removeEventListener("websiteThemeChanged", sync);
	}, []);

	const performNavigation = () => {
		if (onNavigate) {
			onNavigate();
			return;
		}
		if (href.startsWith("#")) {
			window.location.hash = href.slice(1);
			return;
		}
		if (target === "_blank") {
			window.open(href, "_blank", "noopener,noreferrer");
			return;
		}
		window.location.assign(href);
	};

	const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
		onClick?.(event);
		if (event.defaultPrevented || !embedded) return;
		performNavigation();
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLAnchorElement>) => {
		onKeyDown?.(event);
		if (event.defaultPrevented || !embedded) return;
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			performNavigation();
		}
	};

	return (
		<a
			{...rest}
			href={embedded ? undefined : href}
			target={embedded ? undefined : target}
			rel={embedded ? undefined : rel}
			role={embedded ? "link" : rest.role}
			tabIndex={embedded ? (rest.tabIndex ?? 0) : rest.tabIndex}
			draggable={false}
			className={cn(embedded && "cursor-pointer", className)}
			onClick={handleClick}
			onKeyDown={handleKeyDown}
		>
			{children}
		</a>
	);
}
