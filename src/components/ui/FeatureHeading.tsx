import type { ReactNode } from "react";
import "./feature-heading.css";

/** 功能页顶部说明统一拥有文字规格与上下留白。 */
export default function FeatureHeading({
	description,
	children,
}: {
	description: string;
	children?: ReactNode;
}) {
	return (
		<header className="feature-heading">
			<p>{description}</p>
			{children && <div className="feature-heading-actions">{children}</div>}
		</header>
	);
}
