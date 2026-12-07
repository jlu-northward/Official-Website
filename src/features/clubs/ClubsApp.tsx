import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
	FiArrowLeft,
	FiEdit2,
	FiImage,
	FiPlus,
	FiTrash2,
	FiUsers,
} from "react-icons/fi";
import { connect, request, upload } from "./api";
import type { Club, ClubPage } from "./types";

function Shell({ children }: { children: ReactNode }) {
	return (
		<div className="community-shell">
			<header className="community-header">
				<a href="/" aria-label="返回官网">
					<FiArrowLeft /> 向北
				</a>
				<strong>社团</strong>
				<span />
			</header>
			<main className="community-main">{children}</main>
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
	const [creating, setCreating] = useState(false);
	const [currentUid, setCurrentUid] = useState<number | null>(null);
	const [error, setError] = useState("");
	const [page, setPage] = useState(0);
	const [pages, setPages] = useState(1);
	const [loading, setLoading] = useState(true);
	const busy = useRef(false);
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
			setError("");
		} catch (e) {
			setError(e instanceof Error ? e.message : "加载失败");
		} finally {
			busy.current = false;
			setLoading(false);
		}
	};
	useEffect(() => {
		void connect()
			.then((session) => {
				setCurrentUid(session.uid);
				return load(1, true);
			})
			.catch((e) => setError(e instanceof Error ? e.message : "加载失败"));
	}, []);
	const refresh = () => {
		setSelected(null);
		setEditing(undefined);
		setCreating(false);
		void load(1, true);
	};
	if (creating || editing)
		return (
			<Shell>
				<section className="community-hero">
					<span>CAMPUS CLUBS</span>
					<h1>{creating ? "创建社团" : "编辑社团"}</h1>
					<p>沿用现有社团登记和资料维护流程。</p>
				</section>
				<ClubForm club={editing} onDone={refresh} onCancel={refresh} />
			</Shell>
		);
	return (
		<Shell>
			<section className="community-hero">
				<span>CAMPUS CLUBS</span>
				<h1>社团大厅</h1>
				<p>发现并加入吉大校园里的社团。</p>
				<button className="community-button" onClick={() => setCreating(true)}>
					<FiPlus /> 创建社团
				</button>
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
							onClick={() => setSelected(club)}
						>
							<img
								src={
									club.profileBackgroundUrl ||
									club.logoUrl ||
									"/brand/og-cover.png"
								}
								alt=""
							/>
							<span>
								<strong>{club.name}</strong>
								<small>
									{club.ownerNickname || "向北社团"} · {club.memberCount} 位成员
								</small>
							</span>
						</button>
					))}
				</div>
			)}
			{loading && <p className="community-note">正在加载社团…</p>}
			{page < pages && (
				<button
					className="community-button secondary"
					disabled={loading}
					onClick={() => void load(page + 1, false)}
				>
					{loading ? "加载中" : "加载更多社团"}
				</button>
			)}
			{selected && (
				<div className="community-modal">
					<div className="community-modal-panel">
						<button className="modal-close" onClick={() => setSelected(null)}>
							×
						</button>
						<img
							className="club-detail-image"
							src={
								selected.profileBackgroundUrl ||
								selected.logoUrl ||
								"/brand/og-cover.png"
							}
							alt=""
						/>
						<h2>{selected.name}</h2>
						<p>{selected.description}</p>
						<p className="community-note">
							社长：{selected.ownerNickname || "未知"} · {selected.memberCount}{" "}
							位成员
						</p>
						{currentUid === selected.ownerUid && (
							<div className="community-actions">
								<button
									className="community-button secondary"
									onClick={() => {
										setEditing(selected);
										setSelected(null);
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
			)}
		</Shell>
	);
}
