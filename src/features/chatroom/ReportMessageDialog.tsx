import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Cross2Icon } from "@radix-ui/react-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { FiAlertCircle, FiCheck, FiFlag, FiLoader } from "react-icons/fi";
import { Button } from "../../components/ui/button";
import {
	Dialog,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogOverlay,
	DialogPortal,
	DialogTitle,
} from "../../components/ui/dialog";
import {
	readHostKeyboardInset,
	subscribeHostKeyboardInset,
	supportsHostKeyboardInset,
} from "../../lib/host-bridge";
import { reportPublicChatRoomMessage } from "./api";
import {
	CHATROOM_REPORT_REASON_OPTIONS,
	MAX_REPORT_REASON_LENGTH,
	type ReportDialogViewport,
	buildPublicRoomReportPayload,
	computeReportDialogViewport,
} from "./report";
import { formatQuotePreviewText } from "./storage";
import type { PublicChatRoomMessage, ReportReasonType } from "./types";

interface ReportMessageDialogProps {
	message: PublicChatRoomMessage | null;
	onClose: () => void;
	onSubmitted: () => void;
}

function measureViewport(hostInsetPx: number): ReportDialogViewport {
	if (typeof window === "undefined") {
		return { top: 0, height: 640, keyboardOpen: false };
	}
	const vv = window.visualViewport;
	return computeReportDialogViewport({
		innerHeight: window.innerHeight,
		usesHostKeyboardInset: supportsHostKeyboardInset(),
		hostKeyboardInset: hostInsetPx,
		visualViewportHeight: vv?.height ?? null,
		visualViewportOffsetTop: vv?.offsetTop ?? null,
	});
}

export default function ReportMessageDialog({
	message,
	onClose,
	onSubmitted,
}: ReportMessageDialogProps) {
	const [reasonType, setReasonType] = useState<ReportReasonType | null>(null);
	const [reason, setReason] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [textareaFocused, setTextareaFocused] = useState(false);
	const [viewport, setViewport] = useState<ReportDialogViewport>(() =>
		measureViewport(0),
	);

	const prevMessageRef = useRef<PublicChatRoomMessage | null>(null);
	const openedAtRef = useRef<number>(0);
	const bodyScrollRef = useRef<HTMLDivElement | null>(null);
	const textareaRef = useRef<HTMLTextAreaElement | null>(null);
	const scrollTimerRef = useRef<number | null>(null);

	const open = message !== null;
	if (message && prevMessageRef.current !== message) {
		prevMessageRef.current = message;
		openedAtRef.current = Date.now();
	} else if (!message && prevMessageRef.current !== null) {
		prevMessageRef.current = null;
	}

	const scrollReasonIntoView = useCallback(() => {
		const container = bodyScrollRef.current;
		const textarea = textareaRef.current;
		if (!container || !textarea) return;
		container.scrollTop = container.scrollHeight;
		if (typeof textarea.scrollIntoView === "function") {
			try {
				textarea.scrollIntoView({ block: "nearest" });
			} catch {
				// ignore
			}
		}
	}, []);

	useEffect(() => {
		if (!message) return;
		openedAtRef.current = Date.now();
		setReasonType(null);
		setReason("");
		setError(null);
		setSubmitting(false);
		setTextareaFocused(false);
	}, [message]);

	// 仅在弹窗开启时监听宿主键盘高度与 visualViewport，零额外开销地保证输入框与底部按钮永远位于键盘上方
	useEffect(() => {
		if (!open || typeof window === "undefined") return;

		let hostInset = supportsHostKeyboardInset() ? readHostKeyboardInset() : 0;
		const sync = () => {
			const next = measureViewport(hostInset);
			setViewport((prev) =>
				prev.top === next.top &&
				prev.height === next.height &&
				prev.keyboardOpen === next.keyboardOpen
					? prev
					: next,
			);
			if (
				textareaRef.current &&
				document.activeElement === textareaRef.current
			) {
				window.requestAnimationFrame(scrollReasonIntoView);
			}
		};

		sync();

		const unsubscribeHost = supportsHostKeyboardInset()
			? subscribeHostKeyboardInset((insetPx) => {
					hostInset = insetPx;
					sync();
				})
			: () => {};

		const vv = window.visualViewport;
		window.addEventListener("resize", sync);
		vv?.addEventListener("resize", sync);
		vv?.addEventListener("scroll", sync);

		return () => {
			unsubscribeHost();
			window.removeEventListener("resize", sync);
			vv?.removeEventListener("resize", sync);
			vv?.removeEventListener("scroll", sync);
			if (scrollTimerRef.current !== null) {
				window.clearTimeout(scrollTimerRef.current);
				scrollTimerRef.current = null;
			}
		};
	}, [open, scrollReasonIntoView]);

	const handleTextareaFocus = useCallback(() => {
		setTextareaFocused(true);
		window.requestAnimationFrame(scrollReasonIntoView);
		if (scrollTimerRef.current !== null) {
			window.clearTimeout(scrollTimerRef.current);
		}
		// 兼容部分机型软键盘动画滞后于 focus 事件的情况，动画落定后再补滚一次
		scrollTimerRef.current = window.setTimeout(() => {
			scrollTimerRef.current = null;
			scrollReasonIntoView();
		}, 240);
	}, [scrollReasonIntoView]);

	const handleSubmit = async () => {
		if (!message || submitting) return;
		if (!reasonType) {
			setError("请选择举报原因");
			return;
		}

		setSubmitting(true);
		setError(null);
		try {
			const payload = buildPublicRoomReportPayload(
				message.messageId,
				reasonType,
				reason,
			);
			await reportPublicChatRoomMessage(payload);
			onSubmitted();
		} catch (err) {
			setError(
				err instanceof Error && err.message
					? err.message
					: "举报提交失败，请稍后重试",
			);
		} finally {
			setSubmitting(false);
		}
	};

	const previewText =
		message?.type === "image"
			? "[图片消息]"
			: formatQuotePreviewText(message?.content || "");

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen && !submitting) onClose();
			}}
		>
			<DialogPortal>
				<DialogOverlay />
				<div
					style={{
						top: `${viewport.top}px`,
						height: `${viewport.height}px`,
					}}
					className="pointer-events-none fixed inset-x-0 z-50 flex items-center justify-center p-3 sm:p-4"
				>
					<DialogPrimitive.Content
						onOpenAutoFocus={(e) => e.preventDefault()}
						onInteractOutside={(e) => {
							if (submitting || Date.now() - openedAtRef.current < 260) {
								e.preventDefault();
							}
						}}
						className="pointer-events-auto relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-2xl border bg-background shadow-lg duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
					>
						<DialogHeader className="shrink-0 border-b border-border/50 px-5 pb-3 pt-4 pr-11 text-left">
							<DialogTitle className="flex items-center gap-2 text-base">
								<FiFlag className="h-4 w-4 text-destructive" />
								<span>举报消息</span>
							</DialogTitle>
							<DialogDescription className="text-xs">
								请选择违规类型，提交后将由审核员核实并处理。
							</DialogDescription>
						</DialogHeader>

						<DialogPrimitive.Close
							disabled={submitting}
							className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 touch-manipulation items-center justify-center rounded-lg opacity-70 ring-offset-background transition-opacity hover:bg-muted hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none"
						>
							<Cross2Icon className="h-4 w-4" />
							<span className="sr-only">关闭</span>
						</DialogPrimitive.Close>

						{message && (
							<div
								ref={bodyScrollRef}
								className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3.5"
							>
								<div className="grid min-w-0 gap-3.5">
									{/* 被举报消息预览 */}
									<div className="flex min-w-0 items-center gap-2.5 overflow-hidden rounded-xl border border-border/70 bg-muted/45 px-3 py-2 text-xs">
										{message.type === "image" && message.content && (
											<img
												src={message.content}
												alt="被举报图片"
												className="h-10 w-10 shrink-0 rounded-lg border border-border/60 object-cover"
											/>
										)}
										<div className="min-w-0 flex-1 overflow-hidden">
											<div className="truncate font-semibold text-foreground/85">
												{message.senderNickname || "向北用户"}
											</div>
											<div className="mt-0.5 line-clamp-2 break-words [overflow-wrap:anywhere] text-muted-foreground">
												{previewText}
											</div>
										</div>
									</div>

									{/* 举报原因选择 */}
									<div className="grid gap-2">
										<div className="text-xs font-medium text-foreground">
											举报原因 <span className="text-destructive">*</span>
										</div>
										<div className="grid grid-cols-2 gap-2">
											{CHATROOM_REPORT_REASON_OPTIONS.map((option) => {
												const selected = reasonType === option.value;
												return (
													<button
														key={option.value}
														type="button"
														disabled={submitting}
														onClick={() => {
															setReasonType(option.value);
															if (error) setError(null);
														}}
														aria-pressed={selected}
														className={`flex min-h-[36px] touch-manipulation items-center justify-between rounded-xl border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
															selected
																? "border-destructive bg-destructive/10 text-destructive"
																: "border-border/80 bg-background text-foreground hover:bg-muted/60"
														} disabled:opacity-50`}
													>
														<span className="truncate">{option.label}</span>
														{selected && (
															<FiCheck className="h-3.5 w-3.5 shrink-0" />
														)}
													</button>
												);
											})}
										</div>
									</div>

									{/* 补充说明 */}
									<div className="grid gap-1.5">
										<div className="flex items-center justify-between text-xs">
											<label
												htmlFor="chatroom-report-reason"
												className="font-medium text-foreground"
											>
												补充说明（选填）
											</label>
											<span className="tabular-nums text-[11px] text-muted-foreground">
												{reason.length}/{MAX_REPORT_REASON_LENGTH}
											</span>
										</div>
										<textarea
											ref={textareaRef}
											id="chatroom-report-reason"
											rows={viewport.keyboardOpen || textareaFocused ? 2 : 3}
											maxLength={MAX_REPORT_REASON_LENGTH}
											disabled={submitting}
											value={reason}
											onFocus={handleTextareaFocus}
											onBlur={() => setTextareaFocused(false)}
											onChange={(e) => setReason(e.target.value)}
											placeholder="可简要描述具体违规情况，便于审核员快速处理"
											className="w-full resize-none rounded-xl border border-border/80 bg-background px-3 py-2 text-[16px] leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:border-primary focus:outline-none disabled:opacity-50 sm:text-[13.5px]"
										/>
									</div>

									{error && (
										<div className="flex items-center gap-1.5 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
											<FiAlertCircle className="h-3.5 w-3.5 shrink-0" />
											<span>{error}</span>
										</div>
									)}
								</div>
							</div>
						)}

						<DialogFooter className="shrink-0 flex-row gap-2 border-t border-border/50 px-5 py-3 sm:justify-end">
							<Button
								type="button"
								variant="outline"
								disabled={submitting}
								onClick={onClose}
								className="flex-1 touch-manipulation rounded-xl sm:flex-none"
							>
								取消
							</Button>
							<Button
								type="button"
								variant="destructive"
								disabled={submitting || !reasonType}
								onClick={() => void handleSubmit()}
								className="flex-1 touch-manipulation gap-1.5 rounded-xl sm:flex-none"
							>
								{submitting && (
									<FiLoader className="h-3.5 w-3.5 animate-spin" />
								)}
								<span>{submitting ? "提交中…" : "提交举报"}</span>
							</Button>
						</DialogFooter>
					</DialogPrimitive.Content>
				</div>
			</DialogPortal>
		</Dialog>
	);
}
