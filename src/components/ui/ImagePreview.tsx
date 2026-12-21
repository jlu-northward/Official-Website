import {
	Suspense,
	lazy,
	useEffect,
	useRef,
	useState,
	type MouseEvent,
	type PointerEvent,
	type ReactNode,
} from "react";
import "./image-preview.css";

const LightboxViewer = lazy(() => import("./LightboxViewer"));

export interface PreviewImage {
	src: string;
	alt?: string;
	name?: string;
}

export default function ImagePreview({
	images,
	initialIndex = 0,
	children,
	triggerClassName,
	saveLabel,
}: {
	images: PreviewImage[];
	initialIndex?: number;
	children: ReactNode;
	triggerClassName?: string;
	saveLabel?: string;
}) {
	const [open, setOpen] = useState(false);
	const [actions, setActions] = useState(false);
	const [index, setIndex] = useState(initialIndex);
	const timer = useRef<number | undefined>(undefined);
	const pressOrigin = useRef<{ x: number; y: number } | null>(null);
	const longPressed = useRef(false);
	useEffect(
		() => () => {
			if (timer.current) window.clearTimeout(timer.current);
		},
		[],
	);
	const image = images[index] || images[0];
	if (!image) return <>{children}</>;
	const getEventIndex = (
		event: MouseEvent | PointerEvent | undefined,
		fallback = index,
	) => {
		const value =
			event?.target instanceof Element
				? event.target.closest<HTMLElement>("[data-image-index]")?.dataset
						.imageIndex
				: undefined;
		const next = value == null ? fallback : Number(value);
		return Number.isFinite(next) ? next : fallback;
	};
	const startLongPress = (event: PointerEvent) => {
		endLongPress();
		if (!event.isPrimary || event.button !== 0) return;
		pressOrigin.current = { x: event.clientX, y: event.clientY };
		const pressedIndex = getEventIndex(event);
		longPressed.current = false;
		timer.current = window.setTimeout(() => {
			longPressed.current = true;
			setIndex(pressedIndex);
			setActions(true);
		}, 520);
	};
	const endLongPress = () => {
		if (timer.current) window.clearTimeout(timer.current);
		timer.current = undefined;
		pressOrigin.current = null;
	};
	const moveLongPress = (event: PointerEvent) => {
		const origin = pressOrigin.current;
		if (
			origin &&
			Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10
		)
			endLongPress();
	};
	const openViewer = (event?: MouseEvent) => {
		if (!longPressed.current) {
			setIndex(getEventIndex(event, initialIndex));
			setOpen(true);
		}
		longPressed.current = false;
	};
	const handleSlideContextMenu = (event: MouseEvent) => {
		event.preventDefault();
		endLongPress();
		longPressed.current = true;
		setActions(true);
	};
	return (
		<>
			<span
				className={`image-preview-trigger ${triggerClassName || ""}`}
				onClick={openViewer}
				onPointerDown={startLongPress}
				onPointerUp={endLongPress}
				onPointerCancel={endLongPress}
				onPointerMove={moveLongPress}
				onPointerLeave={endLongPress}
				onDragStart={(event) => event.preventDefault()}
				onContextMenu={(event) => {
					event.preventDefault();
					endLongPress();
					longPressed.current = true;
					setIndex(getEventIndex(event));
					setActions(true);
				}}
			>
				{children}
			</span>
			{(open || actions) && (
				<Suspense fallback={null}>
					<LightboxViewer
						open={open}
						actions={actions}
						index={index}
						image={image}
						images={images}
						saveLabel={saveLabel}
						onCloseViewer={() => setOpen(false)}
						onOpenActions={() => setActions(true)}
						onCloseActions={() => setActions(false)}
						onViewIndex={setIndex}
						onSlidePointerDown={startLongPress}
						onSlidePointerEnd={endLongPress}
						onSlidePointerMove={moveLongPress}
						onSlideContextMenu={handleSlideContextMenu}
					/>
				</Suspense>
			)}
		</>
	);
}
