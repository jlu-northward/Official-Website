import ImagePreview from "../../components/ui/ImagePreview";
import ImageSaveButton from "../../components/ui/ImageSaveButton";

const tutoringImage = {
	src: "/community/xuebanjiajiao.jpg",
	alt: "学伴家教二维码",
};

export function TutoringQrPreview() {
	return (
		<ImagePreview images={[tutoringImage]}>
			<button
				type="button"
				aria-label="放大查看学伴家教二维码"
				className="block h-[132px] w-[132px] shrink-0 overflow-hidden rounded-lg border border-border/75 bg-white p-2 shadow-[0_1px_4px_rgba(15,23,42,0.06)] outline-none transition-transform duration-200 hover:scale-[1.02] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
			>
				<img
					className="block h-full w-full rounded-[4px] object-contain"
					src={tutoringImage.src}
					alt={tutoringImage.alt}
					decoding="async"
				/>
			</button>
		</ImagePreview>
	);
}

export default function TutoringQrSection() {
	return (
		<ImageSaveButton
			image={tutoringImage}
			variant="community"
			label="保存二维码到相册"
		/>
	);
}
