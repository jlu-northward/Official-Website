import { navigate } from "../../lib/host-bridge";

/** 无宿主能力、拒绝、异常或超时时均使用网页导航。 */
export async function openSquareSection(section: string, href: string) {
	await navigate({
		target: "auto",
		page: "squareSection",
		params: { section },
		href,
	});
}
