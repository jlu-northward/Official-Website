import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
	FiArrowLeft,
	FiEdit2,
	FiImage,
	FiPlus,
	FiTrash2,
	FiUser,
	FiUsers,
} from "react-icons/fi";
import { connect, request, upload } from "./api";
import type { Club, ClubPage } from "./types";
import ImagePreview from "../../components/ui/ImagePreview";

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

function ClubForm({
	club,
	onDone,
	onCancel,
}: {
	club?: Club;
	onDone: () => void;
	onCancel: () => void;
}) {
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
			<div className="community-upload-row">
				<button
					type="button"
					className="community-button secondary"
					onClick={() => choose("club_avatar")}
				>
					<FiImage /> {form.logoUrl ? "更换 Logo" : "上传 Logo"}
				</button>
				<button
					type="button"
					className="community-button secondary"
					onClick={() => choose("club_background")}
				>
					<FiImage /> {form.profileBackgroundUrl ? "更换背景" : "上传背景"}
				</button>
			</div>
			<div className="community-actions">
				<button
					type="button"
					className="community-button secondary"
					onClick={onCancel}
				>
					取消
				</button>
				<button className="community-button" disabled={busy}>
					{busy ? "提交中" : club ? "保存修改" : "提交申请"}
				</button>
			</div>
		</form>
	);
}

export default function ClubsApp() {
	const [clubs, setClubs] = useState<Club[]>([]);
	const [selected, setSelected] = useState<Club | null>(null);
	const [editing, setEditing] = useState<Club>();
	const [currentUid, setCurrentUid] = useState<number | null>(null);
	const [error, setError] = useState("");
	const [page, setPage] = useState(0);
	const [pages, setPages] = useState(1);
	const [total, setTotal] = useState(0);
	const [hasLoaded, setHasLoaded] = useState(false);
	const [loading, setLoading] = useState(true);
	const [view, setView] = useState<ClubsView>("list");
	const busy = useRef(false);
	const clubImages = selected
		? [selected.profileBackgroundUrl, selected.logoUrl]
				.filter((url): url is string => Boolean(url))
				.filter((url, index, values) => values.indexOf(url) === index)
		: [];
	const selectedImageIsDefault = isDefaultClubBackground(
		selected?.profileBackgroundUrl,
	);
	const selectedImage = selectedImageIsDefault
		? DEFAULT_CLUB_BACKGROUND
		: selected?.profileBackgroundUrl || DEFAULT_CLUB_BACKGROUND;
	const load = async (next = 1, reset = true) => {
		if (busy.current) return;
		busy.current = true;
		setLoading(true);
		try {
			const page = await request<ClubPage<Club>>("clubs", {
				page: next,
				size: 20,
			});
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
			setError(
				e instanceof Error && e.message === "Failed to fetch"
					? "网络连接失败，请检查 API 服务后重试"
					: e instanceof Error
						? e.message
						: "加载失败",
			);
		} finally {
			busy.current = false;
			setLoading(false);
			setHasLoaded(true);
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
			setCurrentUid(null);
			setTotal(0);
			setHasLoaded(false);
			setLoading(true);
			setError("");
			void connect()
				.then((session) => {
					if (!active) return;
					setCurrentUid(session.uid);
					return load(1, true);
				})
				.catch((e) => {
					if (!active) return;
					setError(e instanceof Error ? e.message : "加载失败");
					setLoading(false);
					setHasLoaded(true);
				});
		};
		const onAuthChanged = () => initialize();
		window.addEventListener("northwardAuthChanged", onAuthChanged);
		initialize();
		return () => {
			active = false;
			window.removeEventListener("popstate", onPopState);
			window.removeEventListener("northwardAuthChanged", onAuthChanged);
		};
	}, []);
	const enterView = (next: ClubsView, club?: Club) => {
		if (club) setSelected(club);
		setView(next);
		window.history.pushState(
			{ clubsView: next, clubId: club?.clubId || selected?.clubId },
			"",
			`#clubs-${next}${club?.clubId || selected?.clubId ? `/${club?.clubId || selected?.clubId}` : ""}`,
		);
	};
	const leaveView = () => {
		if (view === "list") return;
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
	if (view === "create" || view === "edit")
		return (
			<Shell>
				<div className="club-view-panel club-view-panel--detail" key={view}>
					<button className="club-page-back" type="button" onClick={leaveView}>
						<FiArrowLeft /> 返回社团大厅
					</button>
					<section className="community-hero">
						<h1>{view === "create" ? "创建社团" : "编辑社团"}</h1>
						<p>沿用现有社团登记和资料维护流程。</p>
					</section>
					<ClubForm
						club={view === "edit" ? editing : undefined}
						onDone={refresh}
						onCancel={leaveView}
					/>
				</div>
			</Shell>
		);
	if (view === "detail" && selected)
		return (
			<Shell>
				<div
					className="club-detail-page club-view-panel"
					key={`detail-${selected.clubId}`}
				>
					<div className="community-page-content community-page-content--club-detail">
						<button
							className="club-page-back"
							type="button"
							onClick={leaveView}
						>
							<FiArrowLeft /> 返回社团大厅
						</button>
						<ImagePreview
							images={
								clubImages.length
									? clubImages.map((src) => ({ src, alt: selected.name }))
									: [{ src: selectedImage, alt: selected.name }]
							}
						>
							<button
								className={[
									"club-detail-cover-button",
									selectedImageIsDefault && "club-detail-cover-button--default",
								]
									.filter(Boolean)
									.join(" ")}
								type="button"
								data-image-index={Math.max(
									0,
									clubImages.indexOf(selectedImage),
								)}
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
								<img
									src={selected.ownerAvatar || "/community/default-avatar.svg"}
									alt=""
								/>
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
			<div className="club-view-panel club-view-panel--list" key="list">
				<div className="community-page-content community-page-content--clubs">
					<section className="community-hero club-list-hero">
						<p>来这里，发现志趣相投的同学</p>
						{hasLoaded && !error && <span>已有 {total} 个社团在向北</span>}
					</section>
					{error ? (
						<div className="community-empty">
							<FiImage />
							<p>{error}</p>
						</div>
					) : clubs.length === 0 && !loading ? (
						<div className="community-empty">
							<FiUsers />
							<p>暂时还没有社团</p>
							<p className="community-note">欢迎创建第一个社团</p>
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
					className="community-button club-create-floating"
					onClick={() => enterView("create")}
				>
					<FiPlus /> 创建社团
				</button>
			)}
		</Shell>
	);
}
