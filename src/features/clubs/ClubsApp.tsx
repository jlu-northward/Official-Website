import { subscribeHostAuth } from "../../lib/host-bridge";
import PageErrorBoundary from "../../components/ui/PageErrorBoundary";
import FailurePage from "../../components/ui/FailurePage";
import RequestError from "../../components/ui/RequestError";
import FeatureHeading from "../../components/ui/FeatureHeading";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
	FiArrowLeft,
	FiList,
	FiRefreshCw,
	FiChevronRight,
	FiEdit2,
	FiImage,
	FiPlus,
	FiTrash2,
	FiUser,
	FiUsers,
} from "react-icons/fi";
import { connect, request, upload } from "./api";
import type { Club, ClubPage } from "./types";
import DirectoryDrawer from "../../components/ui/DirectoryDrawer";
import ImagePreview from "../../components/ui/ImagePreview";
import UserProfileLink from "../user-profile";

type ClubsView = "list" | "detail" | "create" | "edit";
const DEFAULT_CLUB_BACKGROUND = "/community/default-club-background.svg";

function isDefaultClubBackground(url?: string | null) {
	return !url || url.split(/[?#]/, 1)[0].endsWith(DEFAULT_CLUB_BACKGROUND);
}

function Shell({
	children,
	mainClassName = "",
}: {
	children: ReactNode;
	mainClassName?: string;
}) {
	return (
		<div className="community-shell community-shell--clubs">
			<header className="community-header">
				<a href="/" aria-label="返回官网">
					<FiArrowLeft /> 向北
				</a>
				<strong>社团</strong>
				<span />
			</header>
			<main className={`community-main ${mainClassName}`.trim()}>
				{children}
			</main>
		</div>
	);
}

function ClubForm({ club, onDone }: { club?: Club; onDone: () => void }) {
	const [form, setForm] = useState({
		name: club?.name ?? "",
		description: club?.description ?? "",
		memberCount: club?.memberCount ?? 50,
		logoUrl: club?.logoUrl ?? null,
		profileBackgroundUrl: club?.profileBackgroundUrl ?? null,
	});
	const [busy, setBusy] = useState(false);
	const patch = (key: string, value: unknown) =>
		setForm((current) => ({ ...current, [key]: value }));
	const choose = async (scene: "club_avatar" | "club_background") => {
		try {
			const input = document.createElement("input");
			input.type = "file";
			input.accept = "image/*";
			const file = await new Promise<File | null>((resolve) => {
				input.onchange = () => resolve(input.files?.[0] || null);
				input.click();
			});
			if (!file) return;
			const result = await upload(file, scene, club?.clubId);
			if (result)
				patch(
					scene === "club_avatar" ? "logoUrl" : "profileBackgroundUrl",
					result.objectKey,
				);
		} catch (error) {
			window.alert(error instanceof Error ? error.message : "上传失败");
		}
	};
	const submit = async (event: FormEvent) => {
		event.preventDefault();
		setBusy(true);
		try {
			await request(
				"clubs",
				{ ...(club ? { clubId: club.clubId } : {}), ...form },
				club ? "PUT" : "POST",
			);
			onDone();
		} catch (error) {
			window.alert(error instanceof Error ? error.message : "提交失败");
		} finally {
			setBusy(false);
		}
	};
	return (
		<form className="community-form" onSubmit={submit}>
			<fieldset className="club-form-fields" disabled={busy}>
				<label>
					社团名称
					<input
						required
						minLength={2}
						maxLength={50}
						value={form.name}
						onChange={(e) => patch("name", e.target.value)}
					/>
				</label>
				<label>
					成员人数
					<input
						required
						type="number"
						min={1}
						max={9999}
						value={form.memberCount}
						onChange={(e) => patch("memberCount", Number(e.target.value))}
					/>
				</label>
				<label>
					社团简介
					<textarea
						required
						maxLength={500}
						rows={5}
						value={form.description}
						onChange={(e) => patch("description", e.target.value)}
					/>
				</label>
				<div className="club-form-images">
					<button
						type="button"
						className="community-button secondary"
						onClick={() => choose("club_avatar")}
					>
						<FiImage /> {form.logoUrl ? "更换 Logo（选填）" : "Logo（选填）"}
					</button>
					<button
						type="button"
						className="community-button secondary"
						onClick={() => choose("club_background")}
					>
						<FiImage />{" "}
						{form.profileBackgroundUrl ? "更换背景（选填）" : "背景（选填）"}
					</button>
				</div>
			</fieldset>
			<button className="community-button club-form-submit" disabled={busy}>
				{busy ? "提交中" : club ? "保存修改" : "提交审核"}
			</button>
		</form>
	);
}

function ClubsAppContent() {
	const [directoryOpen, setDirectoryOpen] = useState(false);
	const [createHidden, setCreateHidden] = useState(false);
	const [refreshingDetail, setRefreshingDetail] = useState(false);
	const detailRequest = useRef(false);
	const [clubs, setClubs] = useState<Club[]>([]);
	const [selected, setSelected] = useState<Club | null>(null);
	const [editing, setEditing] = useState<Club>();
	const [currentUid, setCurrentUid] = useState<number | null>(null);
	const [error, setError] = useState("");
	const [retry, setRetry] = useState(0);
	const [page, setPage] = useState(0);
	const [pages, setPages] = useState(1);
	const [total, setTotal] = useState(0);
	const [hasLoaded, setHasLoaded] = useState(false);
	const [loading, setLoading] = useState(true);
	const [view, setView] = useState<ClubsView>(() => {
		const route = window.location.hash;
		return /^#clubs-detail\/[1-9]\d*$/.test(route) ? "detail" : "list";
	});
	const [detailLoading, setDetailLoading] = useState(false);
	const [detailError, setDetailError] = useState("");
	const [detailRetry, setDetailRetry] = useState(0);
	useEffect(() => {
		if (view !== "detail" || selected) return;
		const id = Number(window.location.hash.split("/")[1]);
		if (!Number.isSafeInteger(id) || id <= 0) return;
		let active = true;
		setDetailLoading(true);
		request<Club>(`clubs/${id}`)
			.then((club) => {
				if (active) setSelected(club);
			})
			.catch((error) => {
				if (active)
					setDetailError(
						error instanceof Error ? error.message : "社团加载失败",
					);
			})
			.finally(() => {
				if (active) setDetailLoading(false);
			});
		return () => {
			active = false;
		};
	}, [view, selected, detailRetry]);
	const busy = useRef(false);
	const listGeneration = useRef(0);
	const lastListRequest = useRef({ next: 1, reset: true });
	useEffect(() => {
		setCreateHidden(false);
		if (view !== "list") return;
		let previousY = Math.max(0, window.scrollY);
		let idleTimer: ReturnType<typeof setTimeout> | undefined;
		const onScroll = () => {
			const currentY = Math.max(0, window.scrollY);
			if (currentY > previousY) setCreateHidden(true);
			previousY = currentY;
			clearTimeout(idleTimer);
			idleTimer = setTimeout(() => setCreateHidden(false), 180);
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			window.removeEventListener("scroll", onScroll);
			clearTimeout(idleTimer);
		};
	}, [view]);
	const selectedImageIsDefault = isDefaultClubBackground(
		selected?.profileBackgroundUrl,
	);
	const selectedImage = selectedImageIsDefault
		? DEFAULT_CLUB_BACKGROUND
		: selected?.profileBackgroundUrl || DEFAULT_CLUB_BACKGROUND;
	const load = async (
		next = 1,
		reset = true,
		generation = listGeneration.current,
	) => {
		if (busy.current) return;
		busy.current = true;
		lastListRequest.current = { next, reset };
		setLoading(true);
		try {
			const page = await request<ClubPage<Club>>("clubs", {
				page: next,
				size: 20,
			});
			if (generation !== listGeneration.current) return;
			setClubs((current) =>
				reset
					? page.records
					: [
							...current,
							...page.records.filter(
								(club) => !current.some((item) => item.clubId === club.clubId),
							),
						],
			);
			setPage(page.current);
			setPages(page.pages);
			setTotal(page.total);
			setError("");
		} catch (e) {
			if (generation === listGeneration.current)
				setError(
					e instanceof Error && e.message === "Failed to fetch"
						? "网络连接失败，请检查 API 服务后重试"
						: e instanceof Error
							? e.message
							: "加载失败",
				);
		} finally {
			busy.current = false;
			if (generation === listGeneration.current) {
				setLoading(false);
				setHasLoaded(true);
			}
		}
	};
	useEffect(() => {
		let active = true;
		const onPopState = (event: PopStateEvent) => {
			const next = (event.state?.clubsView as ClubsView | undefined) || "list";
			setView(next);
			if (next === "list") {
				setSelected(null);
				setEditing(undefined);
			}
		};
		window.addEventListener("popstate", onPopState);
		const initialize = () => {
			const generation = ++listGeneration.current;
			setCurrentUid(null);
			setTotal(0);
			setHasLoaded(false);
			setLoading(true);
			void connect()
				.then((session) => {
					if (!active) return;
					setCurrentUid(session.uid);
					return load(1, true, generation);
				})
				.catch((e) => {
					if (!active) return;
					setError(e instanceof Error ? e.message : "加载失败");
					setLoading(false);
					setHasLoaded(true);
				});
		};
		const onAuthChanged = () => initialize();
		const stopAuth = subscribeHostAuth(onAuthChanged);
		initialize();
		return () => {
			active = false;
			window.removeEventListener("popstate", onPopState);
			stopAuth();
		};
	}, [retry]);
	const refreshDetail = async () => {
		if (!selected || detailRequest.current) return;
		const id = selected.clubId;
		detailRequest.current = true;
		setRefreshingDetail(true);
		try {
			const club = await request<Club>(`clubs/${id}`);
			setSelected((current) => (current?.clubId === id ? club : current));
			setClubs((current) =>
				current.map((item) => (item.clubId === id ? club : item)),
			);
			setError("");
		} catch (error) {
			setError(error instanceof Error ? error.message : "刷新失败，请重试");
		} finally {
			detailRequest.current = false;
			setRefreshingDetail(false);
		}
	};
	const enterView = (next: ClubsView, club?: Club) => {
		if (club) setSelected(club);
		setError("");
		setDirectoryOpen(false);
		setView(next);
		window.history.pushState(
			{ clubsView: next, clubId: club?.clubId || selected?.clubId },
			"",
			`#clubs-${next}${club?.clubId || selected?.clubId ? `/${club?.clubId || selected?.clubId}` : ""}`,
		);
	};
	const leaveView = () => {
		if (view === "list") return;
		if (!window.history.state?.clubsView) {
			window.history.replaceState(
				null,
				"",
				window.location.pathname + window.location.search,
			);
			setView("list");
			setSelected(null);
			return;
		}
		window.history.back();
	};
	const refresh = () => {
		setSelected(null);
		setEditing(undefined);
		setView("list");
		window.history.replaceState(
			null,
			"",
			window.location.pathname + window.location.search,
		);
		void load(1, true);
	};
	if (view === "list" && error && !clubs.length)
		return (
			<FailurePage
				title="社团大厅"
				error={error}
				retry={() => setRetry((value) => value + 1)}
				busy={loading}
			/>
		);
	if (view === "detail" && !selected)
		return (
			<FailurePage
				title="社团详情"
				error={detailError}
				loadingText="正在加载社团详情…"
				retry={() => setDetailRetry((value) => value + 1)}
				busy={detailLoading || !detailError}
				onBack={leaveView}
			/>
		);
	if (view === "create" || view === "edit")
		return (
			<Shell mainClassName="community-main--club-detail">
				<div className="club-detail-page club-view-panel" key={view}>
					<header className="club-detail-toolbar">
						<button type="button" aria-label="返回" onClick={leaveView}>
							<FiArrowLeft />
						</button>
						<h1>{view === "create" ? "注册社团" : "编辑社团"}</h1>
						<span aria-hidden="true" />
					</header>
					<ClubForm
						club={view === "edit" ? editing : undefined}
						onDone={refresh}
					/>
				</div>
			</Shell>
		);
	if (view === "detail" && selected)
		return (
			<Shell mainClassName="community-main--club-detail">
				<div
					className="club-detail-page club-view-panel"
					key={`detail-${selected.clubId}`}
				>
					<div className="community-page-content community-page-content--club-detail">
						<header className="club-detail-toolbar">
							<button
								type="button"
								aria-label="返回社团大厅"
								onClick={leaveView}
							>
								<FiArrowLeft />
							</button>
							<h1 title={selected.name}>{selected.name}</h1>
							<button
								type="button"
								aria-label="刷新社团"
								disabled={refreshingDetail}
								onClick={() => void refreshDetail()}
							>
								<FiRefreshCw />
							</button>
						</header>
						{error && (
							<RequestError
								error={error}
								retry={() => void refreshDetail()}
								busy={refreshingDetail}
							/>
						)}
						<ImagePreview
							images={[{ src: selectedImage, alt: `${selected.name}背景` }]}
						>
							<button
								className={[
									"club-detail-cover-button",
									selectedImageIsDefault && "club-detail-cover-button--default",
								]
									.filter(Boolean)
									.join(" ")}
								type="button"
								aria-label={`查看${selected.name}图片`}
							>
								<img
									className={[
										"club-detail-cover",
										selectedImageIsDefault && "club-detail-cover--default",
									]
										.filter(Boolean)
										.join(" ")}
									src={selectedImage}
									alt={selected.name}
								/>
							</button>
						</ImagePreview>
						<div className="club-detail-identity">
							<ImagePreview
								images={[
									{
										src: selected.logoUrl || "/community/default-club-logo.svg",
										alt: `${selected.name}头像`,
									},
								]}
							>
								<span
									className={[
										"club-detail-logo-frame",
										!selected.logoUrl && "club-detail-logo-frame--default",
									]
										.filter(Boolean)
										.join(" ")}
								>
									<img
										className={[
											"club-detail-logo",
											!selected.logoUrl && "club-detail-logo--default",
										]
											.filter(Boolean)
											.join(" ")}
										src={selected.logoUrl || "/community/default-club-logo.svg"}
										alt=""
									/>
								</span>
							</ImagePreview>
							<div>
								<h1>{selected.name}</h1>
								<p>
									<FiUsers /> {selected.memberCount} 位成员
								</p>
							</div>
						</div>
						<section className="club-detail-section">
							<h2>社团简介</h2>
							<p className="club-detail-description">{selected.description}</p>
						</section>
						<section className="club-detail-section club-members-section">
							<h2>社团主要成员</h2>
							<div className="club-member">
								<UserProfileLink
									uid={selected.ownerUid}
									name={selected.ownerNickname || "社长"}
									className="club-member-avatar"
								>
									<img
										src={
											selected.ownerAvatar || "/community/default-avatar.svg"
										}
										alt=""
									/>
								</UserProfileLink>
								<div>
									<strong>{selected.ownerNickname || "未知"}</strong>
									<span>社长</span>
								</div>
							</div>
						</section>
						{currentUid === selected.ownerUid && (
							<div className="community-actions">
								<button
									className="community-button secondary"
									onClick={() => {
										setEditing(selected);
										enterView("edit");
									}}
								>
									<FiEdit2 /> 编辑
								</button>
								<button
									className="community-button danger"
									onClick={async () => {
										if (confirm("确定解散该社团吗？")) {
											await request(
												`clubs/delete/${selected.clubId}`,
												{},
												"DELETE",
											);
											refresh();
										}
									}}
								>
									<FiTrash2 /> 解散
								</button>
							</div>
						)}
					</div>
				</div>
			</Shell>
		);
	return (
		<Shell mainClassName="community-main--clubs-list">
			<DirectoryDrawer
				title="全部社团"
				open={directoryOpen}
				onOpenChange={setDirectoryOpen}
			>
				<nav className="club-directory" aria-label="全部社团">
					{clubs.map((club) => (
						<button
							key={club.clubId}
							type="button"
							onClick={() => enterView("detail", club)}
						>
							<span>{club.name}</span>
							<FiChevronRight />
						</button>
					))}
					{loading && <p className="community-note">正在加载社团…</p>}
					{error && <p role="alert">{error}</p>}
					{!loading && !clubs.length && (
						<p className="community-note">暂无社团</p>
					)}
					{!loading && page < pages && (
						<button type="button" onClick={() => void load(page + 1, false)}>
							加载更多社团
						</button>
					)}
				</nav>
			</DirectoryDrawer>
			<div className="community-page-content community-page-content--clubs">
				<FeatureHeading description="来这里，发现志趣相投的同学">
					<span>已有 {hasLoaded ? total : "…"} 个社团在向北</span>
					<button
						type="button"
						aria-label="打开全部社团"
						aria-haspopup="dialog"
						aria-expanded={directoryOpen}
						onClick={() => setDirectoryOpen(true)}
					>
						<FiList />
					</button>
				</FeatureHeading>
				<div className="club-view-panel club-view-panel--list" key="list">
					{error && (
						<RequestError
							error={error}
							retry={() =>
								void load(
									lastListRequest.current.next,
									lastListRequest.current.reset,
								)
							}
							busy={loading}
						/>
					)}
					{clubs.length === 0 && !loading ? (
						<div className="community-empty">
							<FiUsers />
							<p>暂时还没有社团</p>
							<p className="community-note">欢迎注册第一个社团</p>
						</div>
					) : (
						<div className="club-grid">
							{clubs.map((club) => (
								<button
									className="club-card"
									key={club.clubId}
									onClick={() => enterView("detail", club)}
								>
									<span
										className={[
											"club-card-cover-frame",
											isDefaultClubBackground(club.profileBackgroundUrl) &&
												"club-card-cover-frame--default",
										]
											.filter(Boolean)
											.join(" ")}
									>
										<img
											className={[
												"club-card-cover",
												isDefaultClubBackground(club.profileBackgroundUrl) &&
													"club-card-cover--default",
											]
												.filter(Boolean)
												.join(" ")}
											src={
												isDefaultClubBackground(club.profileBackgroundUrl)
													? DEFAULT_CLUB_BACKGROUND
													: (club.profileBackgroundUrl ?? undefined)
											}
											alt=""
										/>
									</span>
									<strong className="club-card-name">{club.name}</strong>
									<span className="club-card-meta">
										<span className="club-card-owner">
											<span
												className={[
													"club-card-owner-logo-frame",
													!club.logoUrl &&
														"club-card-owner-logo-frame--default",
												]
													.filter(Boolean)
													.join(" ")}
											>
												<img
													className={[
														"club-card-owner-logo",
														!club.logoUrl && "club-card-owner-logo--default",
													]
														.filter(Boolean)
														.join(" ")}
													src={
														club.logoUrl || "/community/default-club-logo.svg"
													}
													alt=""
												/>
											</span>
											<span>{club.ownerNickname || "未知"}</span>
										</span>
										<span className="club-card-count">
											<FiUser /> {club.memberCount}
										</span>
									</span>
								</button>
							))}
						</div>
					)}
					{loading && !error && <p className="community-note">正在加载社团…</p>}
					{!error && page < pages && (
						<button
							className="community-button secondary"
							disabled={loading}
							onClick={() => void load(page + 1, false)}
						>
							{loading ? "加载中" : "加载更多社团"}
						</button>
					)}
				</div>
			</div>
			{currentUid != null && !error && (
				<button
					className={[
						"community-button",
						"club-create-floating",
						createHidden && "club-create-floating--hidden",
					]
						.filter(Boolean)
						.join(" ")}
					aria-hidden={createHidden}
					tabIndex={createHidden ? -1 : 0}
					onClick={() => enterView("create")}
				>
					<FiPlus /> 注册社团
				</button>
			)}
		</Shell>
	);
}

export default function ClubsApp() {
	return (
		<PageErrorBoundary title="社团大厅">
			<ClubsAppContent />
		</PageErrorBoundary>
	);
}
