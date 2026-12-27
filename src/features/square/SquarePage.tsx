import { useEffect, useState } from "react";
import {
	FiArrowLeft,
	FiPlay,
	FiArrowRight,
	FiCompass,
	FiBookOpen,
	FiMessageCircle,
	FiStar,
	FiUsers,
} from "react-icons/fi";
import AppLink from "@/components/ui/AppLink";
import ThemeButton from "@/components/ui/ThemeButton";
import PublicChatRoomCard from "./PublicChatRoomCard";
import { squareContent } from "./content/square";
import "./square.css";

export default function SquarePage({
	gamesEnabled = false,
}: {
	gamesEnabled?: boolean;
}) {
	const [devPreview, setDevPreview] = useState(false);
	useEffect(() => {
		if (
			import.meta.env.DEV &&
			new URLSearchParams(window.location.search).get("preview") === "1"
		) {
			setDevPreview(true);
		}
	}, []);
	const withPreview = (href: string) =>
		devPreview && (href === "/rating/" || href === "/clubs/")
			? `${href}?preview=1`
			: href;

	const spotlight = squareContent.shortcuts.find(
		(item) => item.tier === "spotlight",
	);
	const clubs = squareContent.shortcuts.find((item) => item.icon === "people");
	const tools = squareContent.shortcuts.find((item) => item.icon === "tools");
	const listItems = squareContent.shortcuts.filter(
		(item) => item.tier === "list",
	);

	return (
		<div className="flex min-h-svh flex-col bg-background text-foreground">
			<header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md embedded:hidden">
				<div className="mx-auto flex h-14 max-w-[960px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
					<a
						href="/"
						className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
						aria-label="向北官网首页"
					>
						<img
							src="/brand/logo.png"
							alt=""
							width="30"
							height="30"
							className="h-[30px] w-[30px] rounded-[8px]"
						/>
						<span className="hidden text-[15px] font-semibold tracking-tight sm:block">
							向北
						</span>
						<span className="hidden text-border sm:block" aria-hidden="true">
							/
						</span>
						<span className="text-[15px] font-semibold tracking-tight sm:text-sm sm:font-medium sm:text-muted-foreground">
							{squareContent.name}
						</span>
					</a>
					<div className="flex items-center gap-2 sm:gap-4">
						<a
							href="/"
							className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
						>
							<FiArrowLeft className="h-3.5 w-3.5" />
							{squareContent.backHome}
						</a>
						<ThemeButton />
					</div>
				</div>
			</header>

			<main className="mx-auto w-full max-w-[600px] flex-1 px-4 pb-14 pt-6 embedded:pt-5 sm:px-6 sm:pt-10">
				{/* Editorial Masthead */}
				<section className="pb-5" aria-labelledby="square-title">
					<div className="flex items-baseline justify-between gap-3">
						<h1
							id="square-title"
							className="text-[26px] font-bold leading-none tracking-[-0.035em] text-foreground sm:text-[30px]"
						>
							{squareContent.heading}
						</h1>
						<span className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground/80">
							{squareContent.eyebrow}
						</span>
					</div>
					<p className="mt-2 text-[13px] text-muted-foreground">
						{squareContent.body}
					</p>
				</section>

				<nav aria-label="广场快捷入口" className="space-y-3">
					{/* 0. Live Public Chatroom Entry */}
					<PublicChatRoomCard />

					{/* 1. Dark-Ink Editorial Spotlight: Rating Board */}
					{spotlight && (
						<AppLink
							href={withPreview(spotlight.href)}
							className="group relative isolate block overflow-hidden rounded-xl border border-amber-400/40 bg-amber-50 p-5 text-foreground outline-none transition-[transform,opacity,background-color] duration-200 hover:bg-amber-100/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.99] dark:border-amber-300/20 dark:bg-amber-200/[0.08] dark:hover:bg-amber-200/[0.12]"
						>
							{/* Subtle warm hairline grid */}
							<span
								aria-hidden="true"
								className="pointer-events-none absolute inset-0 -z-10 opacity-[0.25] [background-image:linear-gradient(to_right,rgba(180,83,9,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(180,83,9,0.08)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(135deg,transparent_25%,black)]"
							/>
							<div className="flex items-center">
								<span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">
									<FiStar className="h-3.5 w-3.5 fill-amber-500 dark:fill-amber-300" />
									CAMPUS RATING
								</span>
							</div>

							<h2 className="mt-3.5 text-[22px] font-bold leading-snug tracking-[-0.025em] text-foreground sm:text-[24px]">
								{spotlight.name}
							</h2>
							<p className="mt-1.5 max-w-[34ch] text-[13px] leading-relaxed text-muted-foreground">
								{spotlight.subtitle}
							</p>

							{spotlight.meta && (
								<div className="mt-4 flex items-center justify-between gap-3 border-t border-amber-900/10 pt-3 text-[11.5px] text-muted-foreground dark:border-amber-200/10">
									<span>{spotlight.meta}</span>
									<span className="font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
										TOP 5 榜单
									</span>
								</div>
							)}
						</AppLink>
					)}

					{/* 2. Asymmetric 7:5 Split: Clubs & Toolbox */}
					<div className="grid grid-cols-12 gap-3">
						{clubs && (
							<AppLink
								href={withPreview(clubs.href)}
								className="group col-span-7 flex min-h-[136px] flex-col justify-between rounded-xl border border-emerald-400/35 bg-emerald-50 p-4 outline-none transition-[transform,border-color,background-color] duration-200 hover:border-emerald-500/50 hover:bg-emerald-100/80 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.985] dark:border-emerald-300/20 dark:bg-emerald-200/[0.08] dark:hover:bg-emerald-200/[0.12]"
							>
								<div className="flex items-center">
									<span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
										<FiUsers className="h-4 w-4" aria-hidden="true" />
										<span>CLUBS</span>
									</span>
								</div>
								<div className="mt-4">
									<h2 className="text-[17px] font-bold tracking-[-0.02em] text-foreground">
										{clubs.name}
									</h2>
									<p className="mt-1 text-[12px] leading-snug text-muted-foreground">
										{clubs.subtitle}
									</p>
								</div>
							</AppLink>
						)}

						{tools && (
							<AppLink
								href={withPreview(tools.href)}
								className="group col-span-5 flex min-h-[136px] flex-col justify-between rounded-xl border border-violet-300/70 bg-violet-50 p-4 outline-none transition-[transform,border-color,background-color] duration-200 hover:border-violet-400 hover:bg-violet-100/80 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.985] dark:border-violet-300/20 dark:bg-violet-200/[0.08] dark:hover:bg-violet-200/[0.12]"
							>
								<div className="flex items-center">
									<FiCompass
										className="h-[18px] w-[18px] text-violet-700 dark:text-violet-300"
										aria-hidden="true"
									/>
								</div>
								<div className="mt-4">
									<h2 className="text-[17px] font-bold tracking-[-0.02em] text-foreground">
										{tools.name}
									</h2>
									<p className="mt-1 text-[11.5px] leading-snug text-muted-foreground">
										{tools.subtitle}
									</p>
								</div>
							</AppLink>
						)}
					</div>

					{/* 3. Hairline 4-Column Quick Tools Index Strip */}
					<div className="grid grid-cols-4 divide-x divide-border/60 border-y border-border/65 bg-card/50">
						{squareContent.quickTools.map((tool) => (
							<AppLink
								key={tool.name}
								href={tool.href}
								className="py-2.5 text-center text-[12px] font-medium text-foreground/85 transition-colors hover:bg-muted/50 hover:text-primary active:bg-muted"
							>
								{tool.name}
							</AppLink>
						))}
					</div>

					{/* Optional Yearly Report */}
					{squareContent.yearlyReport.enabled && (
						<AppLink
							href={squareContent.yearlyReport.href}
							className="group flex items-center justify-between gap-4 rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-3.5 outline-none transition-colors hover:border-primary/45 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
						>
							<div className="min-w-0">
								<strong className="block text-[14.5px] font-semibold tracking-tight text-foreground">
									{squareContent.yearlyReport.title}
								</strong>
								<span className="mt-0.5 block text-xs text-muted-foreground">
									{squareContent.yearlyReport.description}
								</span>
							</div>
							<span className="shrink-0 text-xs font-semibold text-primary">
								{squareContent.yearlyReport.action}
							</span>
						</AppLink>
					)}

					{/* 4. Borderless Numbered Editorial Service Rows */}
					<section aria-label="官方服务" className="pt-4">
						<div className="mb-1 flex items-center justify-between">
							<h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
								MORE · 官方与服务
							</h2>
						</div>
						<div className="divide-y divide-border/65 border-b border-t border-border/65">
							{listItems.map((item) => (
								<AppLink
									key={item.href}
									href={withPreview(item.href)}
									className="group flex items-center gap-3.5 py-3.5 outline-none transition-colors hover:bg-muted/35 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-muted/60"
								>
									<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary dark:bg-primary/[0.16]">
										{item.icon === "comments" ? (
											<FiMessageCircle className="h-4 w-4" aria-hidden="true" />
										) : (
											<FiBookOpen className="h-4 w-4" aria-hidden="true" />
										)}
									</span>
									<div className="min-w-0 flex-1">
										<h3 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
											{item.name}
										</h3>
										<p className="mt-0.5 truncate text-[12px] text-muted-foreground">
											{item.subtitle}
										</p>
									</div>
								</AppLink>
							))}
						</div>
					</section>
				</nav>

				{gamesEnabled && (
					<section className="mt-8" aria-labelledby="games-title">
						<div className="mb-4 flex items-center justify-between gap-3">
							<h2
								id="games-title"
								className="text-base font-semibold tracking-tight"
							>
								{squareContent.gamesHeading}
							</h2>
							<p className="text-xs text-muted-foreground">
								{squareContent.gamesNote}
							</p>
						</div>
						<div className="grid gap-5 sm:grid-cols-2">
							{squareContent.games.map((game) => (
								<a
									key={game.id}
									href={game.href}
									aria-labelledby={`${game.id}-title ${game.id}-play`}
									aria-describedby={`${game.id}-description`}
									className="group flex flex-col overflow-hidden rounded-[24px] border border-border/70 bg-card outline-none transition-shadow hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background motion-safe:transition-[box-shadow,transform] motion-safe:active:scale-[0.99]"
								>
									<img
										src={game.cover}
										alt=""
										width="640"
										height="360"
										className="aspect-[16/9] w-full object-cover"
									/>
									<div className="flex flex-1 flex-col p-5 sm:p-6">
										<h3
											id={`${game.id}-title`}
											className="text-xl font-semibold tracking-tight"
										>
											{game.name}
										</h3>
										<p
											id={`${game.id}-description`}
											className="mt-2 text-sm leading-6 text-muted-foreground"
										>
											{game.description}
										</p>
										<p className="mb-5 mt-3 text-[11px] leading-5 text-muted-foreground">
											{game.modes}
										</p>
										<span className="mt-auto flex items-center justify-between border-t border-border/65 pt-4 text-sm font-medium text-primary">
											<span className="inline-flex items-center gap-2">
												<FiPlay className="h-3.5 w-3.5" aria-hidden="true" />
												<span id={`${game.id}-play`}>{game.play}</span>
											</span>
											<FiArrowRight
												className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
												aria-hidden="true"
											/>
										</span>
									</div>
								</a>
							))}
						</div>
					</section>
				)}
				<footer className="mt-10 text-center">
					<p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground/55">
						{squareContent.footerNote}
					</p>
				</footer>
			</main>
		</div>
	);
}
