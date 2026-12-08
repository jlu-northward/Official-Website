import FeatureHeading from "../../components/ui/FeatureHeading";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
	FiList,
	FiPlus,
	FiRefreshCw,
	FiSearch,
	FiChevronRight,
	FiX,
} from "react-icons/fi";
import { request } from "./api";
import { ratingCopy, ratingImages } from "./content";
import {
	navigate,
	typeTags,
	type Rank,
	type Subject,
	type Page,
	type Params,
	safeImage,
} from "./types";
import {
	ErrorMessage,
	Loading,
	Modal,
	PageHeader,
	SubjectRow,
	rankStyle,
	Cover,
	useInfiniteLoad,
} from "./ui";

function FilterIndicator({ id }: { id: string }) {
	const reduceMotion = useReducedMotion();
	return (
		<motion.span
			className="rate-filter-indicator"
			aria-hidden="true"
			layoutId={reduceMotion ? undefined : id}
			initial={false}
			transition={{ type: "spring", bounce: 0, duration: 0.28 }}
		/>
	);
}

function RankPreview({ rank, campuses }: { rank: Rank; campuses: string[] }) {
	const [items, setItems] = useState<Subject[] | null>(null);
	const [total, setTotal] = useState<number | null>(null);
	const [error, setError] = useState("");
	const [retry, setRetry] = useState(0);
	const [failedCover, setFailedCover] = useState("");
	const cover = safeImage(rank.coverUrl);
	const hasCover = Boolean(cover && cover !== failedCover);
	useEffect(() => {
		let active = true;
		setError("");
		request<Page<Subject>>(`rate/subjects/${rank.id}`, {
			page: 1,
			size: 3,
			sortType: 0,
		})
			.then((data) => {
				if (active) {
					setItems(data.records);
					setTotal(data.total);
				}
			})
			.catch((e) => {
				if (active) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, [rank.id, retry]);
	return (
		<section
			className={`rate-rank-card ${hasCover ? "has-cover" : ""}`}
			style={rankStyle(rank.id)}
		>
			<a className="rate-rank-banner" href={`#/ranks/${rank.id}`}>
				{hasCover && (
					<img
						className="rate-rank-cover"
						src={cover}
						alt={`${rank.title}封面`}
						loading="lazy"
						onError={() => setFailedCover(cover)}
					/>
				)}
				<div className="rate-rank-copy">
					<div className="rate-rank-titleline">
						<h2>{rank.title}</h2>
						<span className="rate-rank-count">
							{total != null && `共${total}个打分对象`}
							<FiChevronRight className="rate-rank-arrow" aria-hidden="true" />
						</span>
					</div>
					<p>{rank.description || ratingCopy.rankFallback}</p>
				</div>
			</a>
			<div className="rate-preview-list">
				{error ? (
					<ErrorMessage error={error} retry={() => setRetry((n) => n + 1)} />
				) : items === null ? (
					<Loading />
				) : items.length ? (
					items.map((subject, index) => (
						<SubjectRow
							key={subject.id}
							subject={subject}
							campuses={campuses}
							index={index}
							preview
						/>
					))
				) : (
					<p className="rate-empty">还没有评分对象，来推荐第一个吧</p>
				)}
			</div>
		</section>
	);
}
export function Overview({
	ranks,
	campuses,
}: {
	ranks: Rank[];
	campuses: string[];
}) {
	const [visible, setVisible] = useState(3);
	const [directoryOpen, setDirectoryOpen] = useState(false);
	const load = useCallback(
		() => setVisible((value) => Math.min(value + 3, ranks.length)),
		[ranks.length],
	);
	const sentinel = useInfiniteLoad(load, visible < ranks.length);
	return (
		<>
			<FeatureHeading description="真实体验，从夯到拉锐评">
				<span>共 {ranks.length} 个榜单</span>
				<button
					type="button"
					aria-label="打开全部榜单"
					aria-haspopup="dialog"
					aria-expanded={directoryOpen}
					onClick={() => setDirectoryOpen(true)}
				>
					<FiList aria-hidden="true" />
				</button>
			</FeatureHeading>
			{directoryOpen && (
				<Modal
					title={ratingCopy.directoryLabel}
					side="right"
					className="rate-directory-drawer"
					onClose={() => setDirectoryOpen(false)}
				>
					<nav
						className="rate-directory"
						aria-label={ratingCopy.directoryLabel}
					>
						{ranks.map((rank) => (
							<a
								key={rank.id}
								className="rate-directory-item"
								href={`#/ranks/${rank.id}`}
								onClick={() => setDirectoryOpen(false)}
							>
								<span>{rank.title}</span>
								<FiChevronRight aria-hidden="true" />
							</a>
						))}
						{!ranks.length && <p className="rate-empty">暂时还没有榜单</p>}
					</nav>
				</Modal>
			)}
			<div className="rate-ranks">
				{ranks.slice(0, visible).map((rank) => (
					<RankPreview key={rank.id} rank={rank} campuses={campuses} />
				))}
			</div>
			{!ranks.length && <p className="rate-empty">暂时还没有榜单</p>}
			<div ref={sentinel} className="rate-footer">
				{visible < ranks.length ? (
					<button onClick={load}>加载更多榜单</button>
				) : (
					ranks.length > 0 && "已加载全部榜单"
				)}
			</div>
		</>
	);
}

export function RankView({
	rank,
	campuses,
	query,
}: {
	rank: Rank;
	campuses: string[];
	query: string;
}) {
	const values = new URLSearchParams(query);
	const campus = values.get("campusCode") || "";
	const sort = values.get("sortType") || "0";
	const keyword = values.get("keyword") || "";
	const tag = values.get("tag") || "";
	const month = values.get("month") || "";
	const [search, setSearch] = useState(keyword);
	const searchInput = useRef<HTMLInputElement>(null);
	const filterScope = useId();
	const [items, setItems] = useState<Subject[]>([]);
	const [page, setPage] = useState(0);
	const [pages, setPages] = useState(1);
	const [total, setTotal] = useState(0);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [failedCover, setFailedCover] = useState("");
	const cover = safeImage(rank.coverUrl);
	const campusTabs = useRef<HTMLDivElement>(null);
	const busy = useRef(false);
	const version = useRef(0);
	const filters: Params = {
		sortType: Number(sort),
		...(campus !== "" ? { campusCode: Number(campus) } : {}),
		...(keyword ? { keyword } : {}),
		...(tag ? { tag } : {}),
		...(month ? { month: Number(month) } : {}),
	};
	const filterKey = JSON.stringify(filters);
	const load = useCallback(
		async (next: number, reset = false) => {
			if (busy.current && !reset) return;
			const generation = version.current;
			busy.current = true;
			setLoading(true);
			setError("");
			try {
				const data = await request<Page<Subject>>(`rate/subjects/${rank.id}`, {
					...JSON.parse(filterKey),
					page: next,
					size: 20,
				});
				if (generation !== version.current) return;
				setItems((previous) =>
					reset
						? data.records
						: [
								...previous,
								...data.records.filter(
									(item) => !previous.some((old) => old.id === item.id),
								),
							],
				);
				setPage(data.current);
				setPages(data.pages);
				setTotal(data.total);
			} catch (e) {
				if (generation === version.current) {
					setError((e as Error).message);
					if (reset) setItems([]);
				}
			} finally {
				if (generation === version.current) {
					busy.current = false;
					setLoading(false);
				}
			}
		},
		[rank.id, filterKey],
	);
	useEffect(() => {
		version.current++;
		busy.current = false;
		// 筛选加载期间保留列表高度，避免空列表把页面滚动位置压回顶部。
		setPage(0);
		setPages(1);
		setSearch(keyword);
		void load(1, true);
		return () => {
			version.current++;
		};
	}, [load]);
	const loadMore = useCallback(() => {
		if (page < pages) void load(page + 1);
	}, [page, pages, load]);
	const sentinel = useInfiniteLoad(
		loadMore,
		!loading && !error && page > 0 && page < pages,
	);
	function update(changes: Record<string, string>) {
		const params = new URLSearchParams(query);
		params.delete("building");
		for (const [key, value] of Object.entries(changes)) {
			if (value === "") params.delete(key);
			else params.set(key, value);
		}
		navigate(`/ranks/${rank.id}${params.size ? `?${params}` : ""}`, true);
	}
	const hasLocation = rank.subjectType && rank.subjectType !== "general";
	useEffect(() => {
		const tabs = campusTabs.current;
		const selected = tabs?.querySelector<HTMLButtonElement>(
			'[aria-pressed="true"]',
		);
		if (!tabs || !selected) return;
		const bounds = tabs.getBoundingClientRect();
		const item = selected.getBoundingClientRect();
		// 仅移动校区横条，避免重置或恢复筛选时把整页滚走。
		if (item.left < bounds.left + 16) {
			tabs.scrollLeft += item.left - bounds.left - 16;
		} else if (item.right > bounds.right - 32) {
			tabs.scrollLeft += item.right - bounds.right + 32;
		}
	}, [campus, campuses.length, rank.id, hasLocation]);
	return (
		<LayoutGroup id={filterScope}>
			<PageHeader title={rank.title}>
				<button
					className="rate-icon"
					aria-label="刷新榜单"
					onClick={() => {
						version.current++;
						void load(1, true);
					}}
				>
					<FiRefreshCw />
				</button>
			</PageHeader>
			<section className="rate-rank-intro" style={rankStyle(rank.id)}>
				{cover && cover !== failedCover && (
					<Cover
						src={cover}
						title={rank.title}
						onError={() => setFailedCover(cover)}
					/>
				)}
				<div>
					<div className="rate-rank-heading">
						<h2>{rank.title}</h2>
						<span className="rate-result-label">
							<strong>{loading && page === 0 ? "…" : total}</strong>
							{ratingCopy.resultsUnit}
							{ratingCopy.resultsLabel}
						</span>
					</div>
					<p>{rank.description || ratingCopy.rankFallback}</p>
				</div>
			</section>
			<div className="rate-filters">
				<div className="rate-search-row">
					<form
						className="rate-search"
						onSubmit={(event) => {
							event.preventDefault();
							update({ keyword: search.trim() });
						}}
					>
						<FiSearch aria-hidden="true" />
						<input
							ref={searchInput}
							aria-label="搜索评分对象"
							placeholder={ratingCopy.searchPlaceholder}
							enterKeyHint="search"
							maxLength={60}
							value={search}
							onChange={(event) => setSearch(event.target.value)}
						/>
						{search && (
							<button
								className="rate-search-clear"
								type="button"
								aria-label="清空搜索"
								onClick={() => {
									setSearch("");
									if (keyword) update({ keyword: "" });
									searchInput.current?.focus();
								}}
							>
								<FiX aria-hidden="true" />
							</button>
						)}
						<button className="rate-search-submit" type="submit">
							搜索
						</button>
					</form>

					<div
						className="rate-sort-options rate-rank-sort"
						role="group"
						aria-label="排序"
					>
						{ratingCopy.sortOptions.map((option) => (
							<button
								key={option.value}
								className={sort === option.value ? "selected" : ""}
								aria-pressed={sort === option.value}
								aria-label={option.accessibleLabel}
								onClick={() => update({ sortType: option.value })}
							>
								{sort === option.value && <FilterIndicator id="sort" />}
								{option.label}
							</button>
						))}
					</div>
				</div>
				{(campus || keyword || tag || month) && (
					<button
						className="rate-reset"
						aria-label="清除筛选"
						onClick={() => {
							campusTabs.current?.scrollTo({ left: 0 });
							navigate(`/ranks/${rank.id}`, true);
						}}
					>
						重置
					</button>
				)}
				{hasLocation && (
					<motion.div
						ref={campusTabs}
						layoutScroll
						className="rate-campus-tabs"
						role="group"
						aria-label="校区筛选"
					>
						<button
							className={!campus ? "selected" : ""}
							aria-pressed={!campus}
							onClick={() => update({ campusCode: "" })}
						>
							{!campus && <FilterIndicator id="campus" />}
							全部校区
						</button>
						{campuses.map((name, code) => (
							<button
								key={code}
								className={campus === String(code) ? "selected" : ""}
								aria-pressed={campus === String(code)}
								onClick={() => update({ campusCode: String(code) })}
							>
								{campus === String(code) && <FilterIndicator id="campus" />}
								{name}
							</button>
						))}
					</motion.div>
				)}
				{rank.subjectType === "photography" && (
					<div className="rate-month-tabs" role="group" aria-label="拍摄月份">
						<button
							className={`rate-chip ${!month ? "selected" : ""}`}
							aria-pressed={!month}
							onClick={() => update({ month: "" })}
						>
							全年
						</button>
						{Array.from({ length: 12 }, (_, i) => String(i + 1)).map(
							(value) => (
								<button
									key={value}
									className={`rate-chip ${month === value ? "selected" : ""}`}
									aria-pressed={month === value}
									onClick={() => update({ month: value })}
								>
									{value}月
								</button>
							),
						)}
					</div>
				)}

				{(typeTags[rank.subjectType || "general"] || []).length > 0 && (
					<div className="rate-chips" aria-label="类型筛选">
						<button
							className={`rate-chip ${!tag ? "selected" : ""}`}
							aria-pressed={!tag}
							onClick={() => update({ tag: "" })}
						>
							全部类型
						</button>
						{typeTags[rank.subjectType || "general"]?.map((value) => (
							<button
								key={value}
								className={`rate-chip ${value === tag ? "selected" : ""}`}
								aria-pressed={value === tag}
								onClick={() => update({ tag: value })}
							>
								{value}
							</button>
						))}
					</div>
				)}
			</div>
			<section
				className="rate-full-list"
				aria-busy={loading}
				inert={loading && page === 0 ? true : undefined}
			>
				{items.map((subject, index) => (
					<SubjectRow
						key={subject.id}
						subject={subject}
						campuses={campuses}
						index={index}
					/>
				))}
			</section>
			{error && (
				<ErrorMessage
					error={error}
					retry={() => void load(page ? page + 1 : 1, page === 0)}
				/>
			)}
			{loading && <Loading />}
			{!loading && !error && !items.length && (
				<div className="rate-empty">
					<img
						className="rate-empty-image"
						src={ratingImages.empty}
						alt=""
						width={112}
						height={112}
					/>
					<p>没有符合条件的对象，试试其他筛选</p>
				</div>
			)}
			<div ref={sentinel} className="rate-footer">
				{!loading &&
					!error &&
					items.length > 0 &&
					(page < pages ? (
						<button onClick={loadMore}>加载更多</button>
					) : (
						"每一份体验，都让榜单更有参考"
					))}
			</div>
			{rank.status === 1 && (
				<div className="rate-actionbar">
					<button
						className="rate-floating"
						onClick={() => navigate(`/create?rankId=${rank.id}`)}
					>
						<FiPlus />
						添加评分对象
					</button>
				</div>
			)}
		</LayoutGroup>
	);
}
