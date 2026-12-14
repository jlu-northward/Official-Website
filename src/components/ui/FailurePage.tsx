import { FiArrowLeft } from "react-icons/fi";
import RequestError from "./RequestError";
import { openSquareSection } from "../../features/square/navigation";
export default function FailurePage({
	title,
	error,
	retry,
	onBack,
	busy = false,
	loadingText = "正在加载…",
}: {
	title: string;
	error: string;
	retry: () => void;
	onBack?: () => void;
	busy?: boolean;
	loadingText?: string;
}) {
	return (
		<main className="failure-page">
			<header className="failure-header">
				{onBack ? (
					<button type="button" aria-label="返回" onClick={onBack}>
						<FiArrowLeft />
					</button>
				) : (
					<a
						href="/square/"
						aria-label="返回广场"
						onClick={(event) => {
							event.preventDefault();
							void openSquareSection("square", "/square/");
						}}
					>
						<FiArrowLeft />
					</a>
				)}
				<h1>{title}</h1>
				<span />
			</header>
			{error && !busy ? (
				<RequestError error={error} retry={retry} busy={busy} />
			) : (
				<p className="failure-loading" role="status">
					{loadingText}
				</p>
			)}
		</main>
	);
}
