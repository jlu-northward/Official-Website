import "./request-error.css";
export default function RequestError({
	error,
	retry,
	busy = false,
}: {
	error: string;
	retry?: () => void;
	busy?: boolean;
}) {
	return (
		<div className="request-error" role={busy ? "status" : "alert"}>
			<p>{busy ? "正在加载…" : error}</p>
			{retry && !busy && (
				<button type="button" onClick={retry}>
					重新加载
				</button>
			)}
		</div>
	);
}
