import { FiAtSign, FiBookOpen, FiMusic } from "react-icons/fi";
import ImagePreview from "../../components/ui/ImagePreview";
import ImageSaveButton from "../../components/ui/ImageSaveButton";

const icons = {
	at: FiAtSign,
	book: FiBookOpen,
	music: FiMusic,
} as const;

export default function OfficialAccountCard({
	title,
	path,
	icon,
}: {
	title: string;
	path: string;
	icon: keyof typeof icons;
}) {
	const Icon = icons[icon];
	return (
		<ImagePreview images={[{ src: path, alt: title }]}>
			<article className="community-card account-card">
				<img src={path} alt={title} />
				<div className="account-card-copy">
					<h2>{title}</h2>
					<p>点击查看大图，或点击右侧按钮保存</p>
				</div>
				<Icon className="account-card-icon" aria-hidden="true" />
				<div
					className="account-save-control"
					onClick={(event) => event.stopPropagation()}
					onPointerDown={(event) => event.stopPropagation()}
					onContextMenu={(event) => event.stopPropagation()}
				>
					<ImageSaveButton image={{ src: path, alt: title }} variant="icon" />
				</div>
			</article>
		</ImagePreview>
	);
}
