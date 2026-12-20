import { useEffect, useState } from "react";
import { FiArrowLeft } from "react-icons/fi";
import FailurePage from "../../components/ui/FailurePage";
import PageErrorBoundary from "../../components/ui/PageErrorBoundary";
import ThemeButton from "../../components/ui/ThemeButton";
import { waitForWebSession } from "../web-auth";
import { CreateSubject } from "./CreateSubject";
import { Overview, RankView } from "./RankViews";
import { SubjectView } from "./SubjectView";
import { connect, isPreview, request } from "./api";
import "./rating.css";
import { readRoute, type Rank } from "./types";
import { ErrorMessage } from "./ui";

function RatingAppContent() {
	const [route, setRoute] = useState(readRoute);
	const [ready, setReady] = useState(false);
	const [error, setError] = useState("");
	const [sessionChanged, setSessionChanged] = useState(false);
	const [retry, setRetry] = useState(0);
	const [ranks, setRanks] = useState<Rank[]>([]);
	const [campuses, setCampuses] = useState<string[]>([]);

	useEffect(() => {
		let depth = Number(window.history.state?.ratingDepth) || 0;
		let previousPath = readRoute().split("?")[0];
		window.history.replaceState(
			{ ...window.history.state, ratingDepth: depth },
			"",
		);
		const change = () => {
			depth = window.history.state?.ratingDepth ?? depth + 1;
			window.history.replaceState(
				{ ...window.history.state, ratingDepth: depth },
				"",
			);
			const nextRoute = readRoute();
			const nextPath = nextRoute.split("?")[0];
			setRoute(nextRoute);
			if (nextPath !== previousPath)
				window.scrollTo({ top: 0, behavior: "instant" });
			previousPath = nextPath;
		};
		window.addEventListener("hashchange", change);
		return () => window.removeEventListener("hashchange", change);
	}, []);

	useEffect(() => {
		const changed = () => setSessionChanged(true);
		window.addEventListener("rating-session-changed", changed);
		return () => window.removeEventListener("rating-session-changed", changed);
	}, []);

	useEffect(() => {
		let active = true;
		setReady(false);
		setError("");
		const loadAll = async () => {
			if (isPreview()) {
				const session = await connect();
				if (!session.uid) throw new Error("请先登录向北，再打开评分榜");
				return Promise.all([
					request<Rank[]>("rate/ranks"),
					request<string[]>("users/campus"),
				]);
			}
			await waitForWebSession();
			const [session, ranks, campuses] = await Promise.all([
				connect(),
				request<Rank[]>("rate/ranks"),
				request<string[]>("users/campus"),
			]);
			if (!session.uid) throw new Error("请先登录向北，再打开评分榜");
			return [ranks, campuses] as const;
		};
		loadAll()
			.then(([ranks, campuses]) => {
				if (active) {
					setRanks(ranks);
					setCampuses(campuses);
					setReady(true);
				}
			})
			.catch((e) => {
				if (active) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, [retry]);

	const [path, query = ""] = route.split("?");
	const parts = path.split("/").filter(Boolean);
	const id = Number(parts[1]);
	const isOverview = ready && !sessionChanged && !parts.length;

	let view;
	if (sessionChanged)
		view = (
			<div className="pt-4">
				<ErrorMessage
					error="登录状态已变化，请刷新后继续"
					retry={() => window.location.reload()}
				/>
			</div>
		);
	else if (!ready)
		view = (
			<FailurePage
				title="向北评分榜"
				error={error}
				retry={() => setRetry((value) => value + 1)}
				busy={!error}
			/>
		);
	else if (!parts.length) view = <Overview ranks={ranks} campuses={campuses} />;
	else if (parts[0] === "ranks") {
		const rank = ranks.find((rank) => rank.id === id);
		view = rank ? (
			<RankView key={id} rank={rank} campuses={campuses} query={query} />
		) : (
			<div className="pt-4">
				<ErrorMessage error="榜单不存在或暂不可见" />
			</div>
		);
	} else if (parts[0] === "subjects" && Number.isSafeInteger(id) && id > 0)
		view = (
			<SubjectView
				key={path}
				id={id}
				ranks={ranks}
				campuses={campuses}
				replyRoot={
					parts[2] === "replies" && Number(parts[3]) > 0
						? Number(parts[3])
						: undefined
				}
			/>
		);
	else if (parts[0] === "create")
		view = (
			<CreateSubject
				ranks={ranks}
				campuses={campuses}
				initialRankId={Number(new URLSearchParams(query).get("rankId"))}
			/>
		);
	else
		view = (
			<div className="pt-4">
				<ErrorMessage error="页面不存在，请返回评分榜首页" />
			</div>
		);

	return (
		<div className="flex min-h-svh flex-col bg-background text-foreground">
			{isOverview && (
				<header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md embedded:hidden">
					<div className="mx-auto flex h-14 max-w-[960px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
						<a
							href={isPreview() ? "/square/?preview=1" : "/square/"}
							className="inline-flex items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
							aria-label="返回广场"
						>
							<FiArrowLeft className="h-4 w-4" />
							<span>广场</span>
						</a>
						<strong className="text-[15px] font-semibold tracking-tight">
							向北评分榜
						</strong>
						<ThemeButton />
					</div>
				</header>
			)}
			<main className="rating-app mx-auto w-full max-w-[680px] flex-1 px-4 pb-24 sm:px-6">
				{import.meta.env.DEV &&
					typeof window !== "undefined" &&
					new URLSearchParams(window.location.search).get("preview") ===
						"1" && (
						<div className="flex items-center justify-between border-b border-border/60 py-1.5 text-[11px] text-muted-foreground">
							<span>开发预览 · 演示数据</span>
							<button
								type="button"
								className="font-medium text-primary hover:underline"
								onClick={() =>
									document.documentElement.classList.toggle("dark")
								}
							>
								切换明暗
							</button>
						</div>
					)}
				{view}
			</main>
		</div>
	);
}

export default function RatingApp() {
	return (
		<PageErrorBoundary title="向北评分榜">
			<RatingAppContent />
		</PageErrorBoundary>
	);
}
