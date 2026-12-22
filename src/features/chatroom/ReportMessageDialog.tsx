import { useEffect, useState } from "react";
import { FiAlertCircle, FiCheck, FiFlag, FiLoader } from "react-icons/fi";
import { Button } from "../../components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../components/ui/dialog";
import { reportPublicChatRoomMessage } from "./api";
import {
	CHATROOM_REPORT_REASON_OPTIONS,
	MAX_REPORT_REASON_LENGTH,
	buildPublicRoomReportPayload,
} from "./report";
import { formatQuotePreviewText } from "./storage";
import type { PublicChatRoomMessage, ReportReasonType } from "./types";

interface ReportMessageDialogProps {
	message: PublicChatRoomMessage | null;
	onClose: () => void;
	onSubmitted: () => void;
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

	useEffect(() => {
		if (!message) return;
		setReasonType(null);
		setReason("");
		setError(null);
		setSubmitting(false);
	}, [message]);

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

	const open = message !== null;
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
			<DialogContent className="max-h-[86dvh] max-w-md overflow-y-auto p-5">
				<DialogHeader className="text-left">
					<DialogTitle className="flex items-center gap-2 text-base">
						<FiFlag className="h-4 w-4 text-destructive" />
						<span>举报消息</span>
					</DialogTitle>
					<DialogDescription className="text-xs">
						请选择违规类型，提交后将由审核员核实并处理。
					</DialogDescription>
				</DialogHeader>

				{message && (
					<div className="grid min-w-0 gap-4">
						{/* 被举报消息预览 */}
						<div className="flex min-w-0 items-center gap-2.5 overflow-hidden rounded-xl border border-border/70 bg-muted/45 px-3 py-2.5 text-xs">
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
											className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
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
								id="chatroom-report-reason"
								rows={3}
								maxLength={MAX_REPORT_REASON_LENGTH}
								disabled={submitting}
								value={reason}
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
				)}

				<DialogFooter className="mt-1 flex-row gap-2 sm:justify-end">
					<Button
						type="button"
						variant="outline"
						disabled={submitting}
						onClick={onClose}
						className="flex-1 rounded-xl sm:flex-none"
					>
						取消
					</Button>
					<Button
						type="button"
						variant="destructive"
						disabled={submitting || !reasonType}
						onClick={() => void handleSubmit()}
						className="flex-1 gap-1.5 rounded-xl sm:flex-none"
					>
						{submitting && <FiLoader className="h-3.5 w-3.5 animate-spin" />}
						<span>{submitting ? "提交中…" : "提交举报"}</span>
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
