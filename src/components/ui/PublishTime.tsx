import { useEffect, useState } from "react";
import {
	formatPublishTime,
	parsePublishTime,
	type PublishTimeValue,
} from "./publish-time";
export default function PublishTime({ value }: { value: PublishTimeValue }) {
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		const timer = window.setInterval(() => setNow(new Date()), 30000);
		return () => window.clearInterval(timer);
	}, []);
	const date = parsePublishTime(value);
	return date ? (
		<time dateTime={date.toISOString()} title={date.toLocaleString()}>
			{formatPublishTime(date, now)}
		</time>
	) : null;
}
