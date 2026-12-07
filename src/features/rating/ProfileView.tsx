import { useEffect, useState } from "react";
import { request } from "./api";
import { Cover, ErrorMessage, Loading, PageHeader } from "./ui";
interface Profile {
	nickname: string;
	avatar?: string;
	signature?: string;
	description?: string;
}
export function ProfileView({ uid }: { uid: number }) {
	const [profile, setProfile] = useState<Profile>();
	const [error, setError] = useState("");
	useEffect(() => {
		let active = true;
		request<Profile>(`users/${uid}`)
			.then((value) => {
				if (active) setProfile(value);
			})
			.catch((e) => {
				if (active) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, [uid]);
	return (
		<>
			<PageHeader title="同学资料" />
			{error ? (
				<ErrorMessage error={error} />
			) : !profile ? (
				<Loading />
			) : (
				<section className="rate-form-card rate-profile">
					<Cover src={profile.avatar} title={profile.nickname} />
					<h2>{profile.nickname}</h2>
					{profile.signature && <p>{profile.signature}</p>}
					{profile.description && <p>{profile.description}</p>}
				</section>
			)}
		</>
	);
}
