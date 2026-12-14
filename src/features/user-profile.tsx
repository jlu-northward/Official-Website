import { useEffect, useState, type ReactNode } from "react";

/** 普通浏览器及旧客户端尚无用户主页入口，不调用未知 bridge。 */
export function canOpenUserProfile(uid: number | null | undefined) {
	return (
		Number.isSafeInteger(uid) &&
		Number(uid) > 0 &&
		typeof window !== "undefined" &&
		window.northwardCapabilities?.userProfile === true &&
		Boolean(window.flutter_inappwebview)
	);
}

export async function openUserProfile(uid: number) {
	if (!canOpenUserProfile(uid)) return false;
	return (
		(await window.flutter_inappwebview!.callHandler("openUserProfile", uid)) ===
		true
	);
}

export default function UserProfileLink({
	uid,
	name,
	className,
	children,
}: {
	uid?: number | null;
	name: string;
	className?: string;
	children: ReactNode;
}) {
	const [supported, setSupported] = useState(false);
	useEffect(() => {
		const update = () => setSupported(canOpenUserProfile(uid));
		update();
		window.addEventListener("flutterInAppWebViewPlatformReady", update);
		return () =>
			window.removeEventListener("flutterInAppWebViewPlatformReady", update);
	}, [uid]);

	if (!supported) return <span className={className}>{children}</span>;
	return (
		<button
			type="button"
			className={className}
			aria-label={`查看${name}主页`}
			onClick={async () => {
				try {
					if (await openUserProfile(uid!)) return;
				} catch {
					// bridge 拒绝或执行异常时也给出明确反馈。
				}
				window.alert("暂时无法打开用户主页，请重试");
			}}
		>
			{children}
		</button>
	);
}
