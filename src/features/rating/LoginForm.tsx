import { useState } from "react";
import { login } from "./api";
import { ErrorMessage, PageHeader } from "./ui";

export function LoginForm({
	onSignedIn,
	message = "",
}: {
	onSignedIn(): void;
	message?: string;
}) {
	const [target, setTarget] = useState("");
	const [password, setPassword] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	async function submit(event: React.FormEvent) {
		event.preventDefault();
		if (busy) return;
		setBusy(true);
		setError("");
		try {
			await login(target, password);
			setPassword("");
			onSignedIn();
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<PageHeader title="向北评分榜" />
			<form className="rate-login rate-form-card" onSubmit={submit}>
				<h2>登录向北</h2>
				<p className="rate-muted">使用已有的向北账号，发现校园里的好去处。</p>
				{message && <p role="status">{message}</p>}
				<label>
					手机号或邮箱
					<input
						name="username"
						autoComplete="username"
						required
						value={target}
						disabled={busy}
						onChange={(event) => setTarget(event.target.value)}
					/>
				</label>
				<label>
					密码
					<input
						name="password"
						type="password"
						autoComplete="current-password"
						minLength={6}
						maxLength={64}
						required
						value={password}
						disabled={busy}
						onChange={(event) => setPassword(event.target.value)}
					/>
				</label>
				{error && <ErrorMessage error={error} />}
				<button className="rate-primary" type="submit" disabled={busy}>
					{busy ? "登录中…" : "登录"}
				</button>
			</form>
		</>
	);
}
