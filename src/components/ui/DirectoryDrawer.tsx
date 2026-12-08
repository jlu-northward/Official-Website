import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { FiX } from "react-icons/fi";
import "./directory-drawer.css";

export default function DirectoryDrawer({
	title,
	open,
	onOpenChange,
	children,
}: {
	title: string;
	open: boolean;
	onOpenChange(open: boolean): void;
	children: ReactNode;
}) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay className="directory-drawer-overlay" />
				<Dialog.Content
					className="directory-drawer-panel"
					aria-describedby={undefined}
				>
					<header>
						<Dialog.Title>{title}</Dialog.Title>
						<Dialog.Close aria-label="关闭">
							<FiX />
						</Dialog.Close>
					</header>
					{children}
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
