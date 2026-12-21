import { useRef, useState } from "react";
import {
	FiCheck,
	FiCheckCircle,
	FiChevronDown,
	FiPlus,
	FiTrash2,
} from "react-icons/fi";
import SelectField from "../../components/ui/SelectField";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { cn } from "../../lib/utils";
import { request } from "./api";
import {
	cleanTags,
	navigateBack,
	typeTags,
	type Rank,
	type Upload,
} from "./types";
import { ErrorMessage, ImagesInput } from "./ui";

export function CreateSubject({
	ranks,
	campuses,
	initialRankId,
}: {
	ranks: Rank[];
	campuses: string[];
	initialRankId?: number;
}) {
	const available = ranks.filter((rank) => rank.status === 1);
	const [rankId, setRankId] = useState(
		available.some((rank) => rank.id === initialRankId)
			? String(initialRankId)
			: "",
	);
	const rank = available.find((item) => String(item.id) === rankId);
	const kind = rank?.subjectType || "general";
	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [images, setImages] = useState<Upload[]>([]);
	const [campus, setCampus] = useState("");
	const [building, setBuilding] = useState("");
	const [address, setAddress] = useState("");
	const [latitude, setLatitude] = useState("");
	const [longitude, setLongitude] = useState("");
	const [tags, setTags] = useState("");
	const [months, setMonths] = useState<number[]>([]);
	const [products, setProducts] = useState<{ name: string; price: string }[]>(
		[],
	);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [uploading, setUploading] = useState(false);
	const [success, setSuccess] = useState(false);
	const [keyboardFocus, setKeyboardFocus] = useState(false);
	const formRef = useRef<HTMLFormElement>(null);
	const dragOrigin = useRef<{ x: number; y: number; insideTextarea: boolean } | null>(
		null,
	);
	const submitting = useRef(false);

	const isTextInput = (
		el: EventTarget | null,
	): el is HTMLInputElement | HTMLTextAreaElement =>
		(el instanceof HTMLInputElement && el.type !== "file") ||
		el instanceof HTMLTextAreaElement;

	const focusNextField = (current: HTMLElement) => {
		const form = formRef.current;
		if (!form) {
			current.blur();
			return;
		}
		const fields = Array.from(
			form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
				"input:not([type='hidden']):not([type='file']):not(:disabled), textarea:not(:disabled)",
			),
		);
		const idx = fields.indexOf(current as HTMLInputElement | HTMLTextAreaElement);
		const next = idx >= 0 ? fields[idx + 1] : undefined;
		if (next) {
			next.focus();
			next.scrollIntoView({ behavior: "smooth", block: "center" });
		} else {
			current.blur();
		}
	};

	const handleSingleLineEnter = (
		event: React.KeyboardEvent<HTMLInputElement>,
		mode: "next" | "done" = "next",
	) => {
		if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
		event.preventDefault();
		if (mode === "done") {
			event.currentTarget.blur();
		} else {
			focusNextField(event.currentTarget);
		}
	};

	const activeTags = cleanTags(tags);

	function toggleTag(tag: string) {
		const next = activeTags.includes(tag)
			? activeTags.filter((item) => item !== tag)
			: cleanTags(`${tags},${tag}`);
		setTags(next.join("，"));
	}

	async function submit(event: React.FormEvent) {
		event.preventDefault();
		if (submitting.current || uploading) return;
		if (!rank) {
			setError("请先选择榜单");
			return;
		}
		if (!title.trim() || !description.trim() || !images.length) {
			setError("请选择榜单，填写名称、简介并上传封面");
			return;
		}
		const locationEnabled = kind !== "general";
		if (
			locationEnabled &&
			(building.trim() || address.trim() || latitude || longitude) &&
			campus === ""
		) {
			setError("填写位置时请先选择校区");
			return;
		}
		if (locationEnabled && Boolean(latitude) !== Boolean(longitude)) {
			setError("经度和纬度请一起填写，或都留空");
			return;
		}
		const tagValues = cleanTags(tags);
		if (tagValues.length > 8 || tagValues.some((value) => value.length > 30)) {
			setError("最多填写 8 个标签，每个不超过 30 字");
			return;
		}
		if (kind === "food" && products.some((product) => !product.name.trim())) {
			setError("请填写每个招牌单品的名称");
			return;
		}
		submitting.current = true;
		setBusy(true);
		setError("");
		try {
			await request(
				"rate/subject/create",
				{
					rankListId: rank.id,
					title: title.trim(),
					description: description.trim(),
					coverUrl: images[0].objectKey,
					tags: tagValues,
					...(locationEnabled
						? {
								...(campus !== "" ? { campusCode: Number(campus) } : {}),
								building: building.trim(),
								address: address.trim(),
								...(latitude && longitude
									? { latitude: Number(latitude), longitude: Number(longitude) }
									: {}),
							}
						: {}),
					...(kind === "photography" ? { recommendedMonths: months } : {}),
					...(kind === "food"
						? {
								products: products.map((item) => ({
									name: item.name.trim(),
									price: item.price === "" ? null : Number(item.price),
								})),
							}
						: {}),
				},
				"POST",
			);
			setSuccess(true);
		} catch (e) {
			setError((e as Error).message);
		} finally {
			submitting.current = false;
			setBusy(false);
		}
	}

	const back = rankId
		? `/ranks/${rankId}`
		: initialRankId
			? `/ranks/${initialRankId}`
			: "/";

	if (success)
		return (
			<div className="py-16 text-center">
				<div className="bg-primary/12 mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl text-primary">
					<FiCheckCircle className="h-7 w-7" />
				</div>
				<h1 className="text-[21px] font-bold tracking-tight text-foreground">
					已提交，等待审核
				</h1>
				<p className="mx-auto mt-2 max-w-[260px] text-[13.5px] leading-relaxed text-muted-foreground">
					审核通过后，其他同学就能在榜单中看到并参与评分。
				</p>
				<Button
					type="button"
					className="mt-7 h-11 w-full max-w-[220px] rounded-lg font-semibold"
					onClick={() => navigateBack(back)}
				>
					返回榜单
				</Button>
			</div>
		);

	return (
		<form
			ref={formRef}
			className={cn("pt-5", keyboardFocus ? "pb-10" : "pb-28")}
			onSubmit={submit}
			onFocusCapture={(event) => {
				if (isTextInput(event.target)) {
					setKeyboardFocus(true);
				}
			}}
			onBlurCapture={(event) => {
				if (isTextInput(event.relatedTarget)) return;
				requestAnimationFrame(() => {
					const active = document.activeElement;
					setKeyboardFocus(
						Boolean(
							formRef.current &&
								isTextInput(active) &&
								formRef.current.contains(active),
						),
					);
				});
			}}
			onClick={(event) => {
				const active = document.activeElement;
				if (!isTextInput(active)) return;
				if (
					event.target instanceof Element &&
					event.target.closest(
						"input, textarea, button, a, label, select, summary, [role='combobox'], [role='option']",
					)
				) {
					return;
				}
				active.blur();
			}}
			onTouchStart={(event) => {
				if (event.touches.length !== 1) {
					dragOrigin.current = null;
					return;
				}
				const active = document.activeElement;
				if (!isTextInput(active)) {
					dragOrigin.current = null;
					return;
				}
				const touch = event.touches[0];
				const insideTextarea =
					active instanceof HTMLTextAreaElement &&
					event.target instanceof Node &&
					active.contains(event.target) &&
					active.scrollHeight > active.clientHeight + 2;
				dragOrigin.current = {
					x: touch.clientX,
					y: touch.clientY,
					insideTextarea,
				};
			}}
			onTouchMove={(event) => {
				const origin = dragOrigin.current;
				if (!origin || origin.insideTextarea || event.touches.length !== 1) return;
				const touch = event.touches[0];
				const dy = Math.abs(touch.clientY - origin.y);
				const dx = Math.abs(touch.clientX - origin.x);
				// 上下滑动表单时像原生 iOS 一样自动收起键盘，避免单行输入框锁死滚动导致滑不到下方字段。
				if (dy > 16 && dy > dx * 1.2) {
					dragOrigin.current = null;
					const active = document.activeElement;
					if (isTextInput(active)) {
						active.blur();
					}
				}
			}}
			onTouchEnd={() => {
				dragOrigin.current = null;
			}}
			onTouchCancel={() => {
				dragOrigin.current = null;
			}}
		>
			{/* Editorial Lead */}
			<div className="pb-5">
				<h1 className="text-[22px] font-bold leading-tight tracking-[-0.03em] text-foreground">
					新增评分对象
				</h1>
				<p className="mt-1.5 text-[13px] text-muted-foreground">
					填写基本信息与实拍封面，审核通过后即公开展示在对应榜单中。
				</p>
			</div>

			<fieldset className="rate-form-card" disabled={busy || uploading}>
				<div className="divide-y divide-border/65 border-t border-border/65">
					{/* Section 01: Rank & Cover */}
					<section className="space-y-4 py-5">
						<p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
							01 · 榜单与封面
						</p>

						<label className="block space-y-1.5">
							<span className="text-sm font-medium text-foreground">
								选择榜单
							</span>
							<SelectField
								label="选择榜单"
								name="rankListId"
								value={rankId}
								options={available.map((item) => ({
									value: String(item.id),
									label: item.title,
								}))}
								placeholder="选择榜单"
								disabled={busy || uploading}
								onValueChange={(value) => {
									setRankId(value);
									setError("");
								}}
							/>
						</label>

						<div className="space-y-1.5">
							<div className="flex items-center justify-between">
								<h3 className="text-sm font-medium text-foreground">
									对象封面图
								</h3>
								<span className="text-[11px] font-medium text-primary">
									必填
								</span>
							</div>
							<ImagesInput
								images={images}
								onChange={setImages}
								max={1}
								variant="cover"
								disabled={busy}
								onBusy={setUploading}
							/>
						</div>
					</section>

					{/* Section 02: Identity & Tags */}
					<section className="space-y-4 py-5">
						<p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
							02 · 基本信息
						</p>

						<div className="space-y-1.5">
							<div className="flex items-center justify-between">
								<label
									htmlFor="rate-create-title"
									className="text-sm font-medium text-foreground"
								>
									对象名称
								</label>
								<span className="font-mono text-[11px] tabular-nums text-muted-foreground">
									{title.length}/20
								</span>
							</div>
							<Input
								id="rate-create-title"
								required
								maxLength={20}
								enterKeyHint="next"
								autoComplete="off"
								value={title}
								onChange={(event) => setTitle(event.target.value)}
								onKeyDown={(event) => handleSingleLineEnter(event, "next")}
								placeholder="请输入名称（20字以内）"
								className="h-11 touch-pan-y rounded-lg border-border/80 bg-card text-base shadow-none sm:text-[15px]"
							/>
						</div>

						<div className="space-y-1.5">
							<div className="flex items-center justify-between">
								<label
									htmlFor="rate-create-desc"
									className="text-sm font-medium text-foreground"
								>
									简介
								</label>
								<span className="font-mono text-[11px] tabular-nums text-muted-foreground">
									{description.length}/500
								</span>
							</div>
							<Textarea
								id="rate-create-desc"
								required
								maxLength={500}
								rows={4}
								value={description}
								onChange={(event) => setDescription(event.target.value)}
								placeholder="介绍一下特色亮点或实用贴士，帮助同学快速了解"
								className="rounded-lg border-border/80 bg-card leading-relaxed shadow-none"
							/>
						</div>

						<div className="space-y-2">
							<div className="flex items-center justify-between">
								<label
									htmlFor="rate-create-tags"
									className="text-sm font-medium text-foreground"
								>
									类型标签（选填）
								</label>
								<span className="font-mono text-[11px] tabular-nums text-muted-foreground">
									{activeTags.length}/8
								</span>
							</div>
							<Input
								id="rate-create-tags"
								enterKeyHint="next"
								autoComplete="off"
								value={tags}
								onChange={(event) => setTags(event.target.value)}
								onKeyDown={(event) => handleSingleLineEnter(event, "next")}
								maxLength={247}
								placeholder="用中文逗号分隔，如：室内，羽毛球"
								className="h-10 touch-pan-y rounded-lg border-border/80 bg-card shadow-none"
							/>
							{typeTags[kind] && (
								<div className="flex flex-wrap gap-1.5 pt-0.5">
									{typeTags[kind]?.map((tag) => {
										const selected = activeTags.includes(tag);
										return (
											<button
												type="button"
												key={tag}
												aria-pressed={selected}
												onClick={() => toggleTag(tag)}
												className={cn(
													"inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors active:scale-95",
													selected
														? "bg-primary/12 border-primary/40 text-primary"
														: "border-border/75 bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
												)}
											>
												{selected && <FiCheck className="h-3 w-3" />}
												{tag}
											</button>
										);
									})}
								</div>
							)}
						</div>
					</section>

					{/* Section 03: Location (Non-general ranks) */}
					{rank && kind !== "general" && (
						<section className="space-y-4 py-5">
							<p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
								03 · 位置信息（选填）
							</p>

							<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<span className="block text-sm font-medium text-foreground">
										校区
									</span>
									<SelectField
										label="校区"
										value={campus}
										options={[
											{ value: "__none__", label: "暂不填写" },
											...campuses.map((name, code) => ({
												value: String(code),
												label: name,
											})),
										]}
										placeholder="选择校区"
										disabled={busy || uploading}
										onValueChange={(value) => {
											setCampus(value === "__none__" ? "" : value);
											setBuilding("");
										}}
									/>
								</div>
								<label className="block space-y-1.5 text-sm font-medium text-foreground">
									<span>楼栋或地点</span>
									<Input
										maxLength={60}
										enterKeyHint="next"
										autoComplete="off"
										value={building}
										onChange={(event) => setBuilding(event.target.value)}
										onKeyDown={(event) => handleSingleLineEnter(event, "next")}
										placeholder="如：日新楼、逸夫教学楼"
										className="h-11 touch-pan-y rounded-lg border-border/80 bg-card shadow-none"
									/>
								</label>
							</div>

							<label className="block space-y-1.5 text-sm font-medium text-foreground">
								<span>详细地址</span>
								<Input
									maxLength={200}
									enterKeyHint="done"
									autoComplete="off"
									value={address}
									onChange={(event) => setAddress(event.target.value)}
									onKeyDown={(event) => handleSingleLineEnter(event, "done")}
									placeholder="如楼层、窗口或具体场馆位置"
									className="h-11 touch-pan-y rounded-lg border-border/80 bg-card shadow-none"
								/>
							</label>

							<details className="group border-y border-border/60">
								<summary className="flex cursor-pointer list-none items-center justify-between py-3 text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
									<span>补充高德地图坐标（选填）</span>
									<FiChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180" />
								</summary>
								<div className="space-y-2.5 pb-4 pt-1">
									<p className="text-[11.5px] text-muted-foreground">
										填写经纬度可直接定位；留空则按地址自动检索。
									</p>
									<div className="grid grid-cols-2 gap-3">
										<label className="block space-y-1 text-xs font-medium text-foreground">
											<span>纬度</span>
											<Input
												type="number"
												inputMode="decimal"
												enterKeyHint="next"
												min="-90"
												max="90"
												step="0.000001"
												value={latitude}
												onChange={(event) => setLatitude(event.target.value)}
												onKeyDown={(event) =>
													handleSingleLineEnter(event, "next")
												}
												className="h-9 touch-pan-y rounded-lg bg-card tabular-nums shadow-none"
											/>
										</label>
										<label className="block space-y-1 text-xs font-medium text-foreground">
											<span>经度</span>
											<Input
												type="number"
												inputMode="decimal"
												enterKeyHint="done"
												min="-180"
												max="180"
												step="0.000001"
												value={longitude}
												onChange={(event) => setLongitude(event.target.value)}
												onKeyDown={(event) =>
													handleSingleLineEnter(event, "done")
												}
												className="h-9 touch-pan-y rounded-lg bg-card tabular-nums shadow-none"
											/>
										</label>
									</div>
								</div>
							</details>
						</section>
					)}

					{/* Section 04: Photography Months */}
					{kind === "photography" && (
						<section className="space-y-3 py-5">
							<p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
								04 · 推荐拍摄月份（选填）
							</p>
							<div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
								{Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
									const active = months.includes(month);
									return (
										<button
											type="button"
											key={month}
											aria-pressed={active}
											onClick={() =>
												setMonths((current) =>
													current.includes(month)
														? current.filter((value) => value !== month)
														: [...current, month].sort((a, b) => a - b),
												)
											}
											className={cn(
												"h-9 rounded-lg border text-xs font-medium tabular-nums transition-colors active:scale-95",
												active
													? "bg-primary/12 border-primary/40 font-semibold text-primary"
													: "border-border/75 bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
											)}
										>
											{month}月
										</button>
									);
								})}
							</div>
						</section>
					)}

					{/* Section 04: Food Signature Products */}
					{kind === "food" && (
						<section className="space-y-3 py-5">
							<div className="flex items-center justify-between">
								<p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
									04 · 招牌单品（选填）
								</p>
								{products.length > 0 && (
									<span className="font-mono text-[11px] tabular-nums text-muted-foreground">
										{products.length}/20
									</span>
								)}
							</div>

							{products.map((product, index) => (
								<div
									key={index}
									className="flex items-end gap-2 border-b border-border/50 pb-3 last:border-b-0"
								>
									<label className="min-w-0 flex-1 space-y-1 text-xs font-medium text-foreground">
										<span>单品名称</span>
										<Input
											required
											maxLength={60}
											enterKeyHint="next"
											autoComplete="off"
											placeholder="如：招牌牛肉面"
											value={product.name}
											onChange={(event) =>
												setProducts((items) =>
													items.map((item, i) =>
														i === index
															? { ...item, name: event.target.value }
															: item,
													),
												)
											}
											onKeyDown={(event) =>
												handleSingleLineEnter(event, "next")
											}
											className="h-9 touch-pan-y rounded-lg bg-card shadow-none"
										/>
									</label>
									<label className="w-28 shrink-0 space-y-1 text-xs font-medium text-foreground">
										<span>参考价</span>
										<div className="relative">
											<span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
												¥
											</span>
											<Input
												type="number"
												inputMode="decimal"
												enterKeyHint="done"
												min="0"
												max="99999.99"
												step="0.01"
												value={product.price}
												placeholder="选填"
												onChange={(event) =>
													setProducts((items) =>
														items.map((item, i) =>
															i === index
																? { ...item, price: event.target.value }
																: item,
														),
													)
												}
												onKeyDown={(event) =>
													handleSingleLineEnter(event, "done")
												}
												className="h-9 touch-pan-y rounded-lg bg-card pl-6 tabular-nums shadow-none"
											/>
										</div>
									</label>
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="h-9 w-9 shrink-0 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
										aria-label={`删除单品 ${index + 1}`}
										onClick={() =>
											setProducts((items) =>
												items.filter((_, i) => i !== index),
											)
										}
									>
										<FiTrash2 className="h-4 w-4" />
									</Button>
								</div>
							))}

							{products.length < 20 && (
								<Button
									type="button"
									variant="outline"
									className="h-10 w-full rounded-lg border-dashed border-border bg-card text-xs font-medium text-muted-foreground shadow-none hover:border-primary/40 hover:text-primary"
									onClick={() =>
										setProducts((items) => [...items, { name: "", price: "" }])
									}
								>
									<FiPlus className="h-3.5 w-3.5" />
									添加招牌单品
								</Button>
							)}
						</section>
					)}
				</div>
			</fieldset>

			{error && (
				<div className="mt-3">
					<ErrorMessage error={error} />
				</div>
			)}

			<div
				className={cn(
					keyboardFocus
						? "mt-6 pb-[env(safe-area-inset-bottom)]"
						: "fixed bottom-0 left-1/2 z-20 w-full max-w-[680px] -translate-x-1/2 border-t border-border/60 bg-background/85 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md",
				)}
			>
				<Button
					type="submit"
					className="h-11 w-full rounded-lg text-[14.5px] font-semibold shadow-sm"
					disabled={busy || uploading}
				>
					{busy ? "提交中…" : uploading ? "图片上传中…" : "提交审核"}
				</Button>
			</div>
		</form>
	);
}
