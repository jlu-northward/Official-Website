import {
	navigate,
	supportsAppPage,
	subscribeHostReady,
} from "../lib/host-bridge";
import { useEffect, useState, type ReactNode } from "react";

/** 普通浏览器及旧客户端尚无用户主页入口，不调用未知 bridge。 */
export function canOpenUserProfile(uid: number | null | undefined) {
	return (
		Number.isSafeInteger(uid) &&
		Number(uid) > 0 &&
		supportsAppPage("userProfile")
	);
}

export async function openUserProfile(uid: number) {
	if (!canOpenUserProfile(uid)) return false;
	return navigate({ target: "app", page: "userProfile", params: { uid } });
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
		return subscribeHostReady(update);
	}, [uid]);

	if (!supported) return <span className={className}>{children}</span>;
	return (
		<button
			type="button"
			className={className}
			aria-label={`查看${name}主页`}
			onClick={async () => {
				await openUserProfile(uid!);
			}}
		>
			{children}
		</button>
	);
}
