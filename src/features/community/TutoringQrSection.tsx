import ImagePreview from "../../components/ui/ImagePreview";
import ImageSaveButton from "../../components/ui/ImageSaveButton";

const tutoringImage = {
	src: "/community/xuebanjiajiao.jpg",
	alt: "学伴家教二维码",
};

export function TutoringQrPreview() {
	return (
		<ImagePreview images={[tutoringImage]}>
			<img
				className="tutoring-qr"
				src={tutoringImage.src}
				alt={tutoringImage.alt}
			/>
		</ImagePreview>
	);
}

export default function TutoringQrSection() {
	return <ImageSaveButton image={tutoringImage} variant="community" />;
}
