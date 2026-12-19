import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import {
	FaGraduationCap,
	FaToolbox,
	FaRankingStar,
	FaPeopleGroup,
	FaComments,
} from "react-icons/fa6";
import type { IconType } from "react-icons";
import ThemeButton from "@/components/ui/ThemeButton";
import { cn } from "@/lib/utils";
import { squareContent } from "./content/square";
import "./square.css";
import { isEmbeddedEnvironment } from "../../lib/host-bridge";
import { openSquareSection } from "./navigation";

const featureIcons: Record<string, IconType> = {
	tutoring: FaGraduationCap,
	tools: FaToolbox,
	ranking: FaRankingStar,
	people: FaPeopleGroup,
	comments: FaComments,
};

const enter =
	"animate-in fade-in-0 slide-in-from-bottom-3 fill-mode-backwards duration-500";

export default function SquarePage() {
	return (
		<div className="flex min-h-svh flex-col">
			<header className="border-b border-border/65 bg-background/90 embedded:hidden">
				<div className="mx-auto flex h-16 max-w-[1248px] items-center justify-between gap-3 px-4 sm:h-[76px] sm:px-7 lg:px-10">
					<a
						href="/"
						className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
						aria-label="向北官网首页"
					>
						<img
							src="/brand/logo.png"
							alt=""
							width="34"
							height="34"
							className="h-8 w-8 rounded-[10px] sm:h-[34px] sm:w-[34px]"
						/>
						<span className="hidden text-lg font-semibold tracking-tight sm:block">
							向北
						</span>
						<span
							className="mx-1 hidden text-border sm:block"
							aria-hidden="true"
						>
							/
						</span>
						<span className="text-base font-semibold sm:text-[13px] sm:font-normal sm:text-muted-foreground">
							{squareContent.name}
						</span>
					</a>
					<div className="flex items-center gap-2 sm:gap-5">
						<a
							href="/"
							className="hidden items-center gap-1.5 rounded-lg px-2 py-2 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
						>
							<FiArrowLeft />
							{squareContent.backHome}
						</a>
						<ThemeButton />
					</div>
				</div>
			</header>
			<main className="mx-auto w-full max-w-xl flex-1 px-3 pb-16">
				<section
					className={cn("relative isolate", enter)}
					aria-labelledby="square-title"
				>
					{/* 宽度不超过视口：iOS WebKit 不会用 body 的 overflow-x 拦住横向拖动，超宽会让整页可被横移。 */}
					<div
						className="pointer-events-none absolute -top-28 left-1/2 -z-10 hidden h-64 w-[min(36rem,100vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,hsl(var(--primary)/0.12),transparent)] dark:block"
						aria-hidden="true"
					/>
					<div className="square-status-row">
						<p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-primary sm:text-[11px]">
							<span className="h-1.5 w-1.5 rounded-full bg-primary" />
							{squareContent.eyebrow}
						</p>
						<span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-secondary/70 px-2.5 py-1 text-[11px] font-medium text-secondary-foreground">
							<span className="relative flex h-1.5 w-1.5">
								<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50 motion-reduce:hidden" />
								<span className="relative h-1.5 w-1.5 rounded-full bg-primary" />
							</span>
							{squareContent.status}
						</span>
					</div>
					<h1
						id="square-title"
						className="text-[28px] font-semibold leading-tight tracking-[-0.04em] sm:text-4xl"
					>
						{squareContent.heading}
					</h1>
					<p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">
						{squareContent.body}
					</p>
				</section>

				<nav className="square-shortcuts" aria-label="广场快捷入口">
					{squareContent.shortcuts.map((item) => {
						const Icon = featureIcons[item.icon];
						return (
							<a
								key={item.name}
								href={item.href}
								className="square-shortcut"
								onClick={(event) => {
									if (
										!item.section ||
										!isEmbeddedEnvironment() ||
										event.metaKey ||
										event.ctrlKey ||
										event.shiftKey ||
										event.altKey
									)
										return;
									event.preventDefault();
									void openSquareSection(item.section, item.href);
								}}
							>
								<span
									className={`square-shortcut-icon square-shortcut-icon--${item.icon}`}
								>
									<Icon aria-hidden="true" />
								</span>
								<span>{item.name}</span>
							</a>
						);
					})}
				</nav>
				{squareContent.yearlyReport.enabled && (
					<a
						href={squareContent.yearlyReport.href}
						className="square-yearly-report"
					>
						<span className="square-yearly-report-copy">
							<strong>{squareContent.yearlyReport.title}</strong>
							<span>{squareContent.yearlyReport.description}</span>
						</span>
						<span className="square-yearly-report-action">
							{squareContent.yearlyReport.action}
							<FiArrowRight
								className="square-yearly-report-arrow"
								aria-hidden="true"
							/>
						</span>
					</a>
				)}
				<div className="square-upcoming" aria-hidden="true">
					{[0, 1, 2].map((row) => (
						<div className="square-upcoming-card" key={row}>
							<span className="square-upcoming-cover" />
							<div className="square-upcoming-lines">
								<span />
								<span />
							</div>
						</div>
					))}
				</div>
			</main>
		</div>
	);
}
