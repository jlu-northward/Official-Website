// 与客户端 PublishDateFormat 保持一致，优先显示 24 小时内的相对时间。
export type PublishTimeValue = string | number | Date | null | undefined;
export function parsePublishTime(value: PublishTimeValue): Date | null {
	if (value == null || value === "") return null;
	let date: Date;
	if (value instanceof Date) date = value;
	else if (typeof value === "number" || /^-?\d+$/.test(value)) {
		const timestamp = Number(value);
		date = new Date(Math.abs(timestamp) < 1e11 ? timestamp * 1000 : timestamp);
	} else date = new Date(value.replace(" ", "T"));
	return Number.isNaN(date.getTime()) ? null : date;
}
export function formatPublishTime(
	value: PublishTimeValue,
	now = new Date(),
): string {
	const date = parsePublishTime(value);
	if (!date) return "";
	const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
	if (seconds < 86400) {
		if (seconds < 60) return seconds <= 1 ? "刚刚" : `${seconds}秒前`;
		if (seconds < 3600) return `${Math.floor(seconds / 60)}分钟前`;
		return `${Math.floor(seconds / 3600)}小时前`;
	}
	const days = Math.round(
		(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
			Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) /
			86400000,
	);
	const pad = (n: number) => String(n).padStart(2, "0");
	if (days === 1)
		return `昨天 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
	if (days < 7) return `${days}天前`;
	const day = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	return date.getFullYear() === now.getFullYear()
		? day
		: `${date.getFullYear()}-${day}`;
}
