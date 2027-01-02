import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { isEmbeddedEnvironment } from "@/lib/host-bridge";
import { JLU_DRONE_STOPS, SLIDE_TO_DRONE } from "./data-2026";
import {
	boundsOf,
	buildCampusForest,
	buildLandmarkSuperstructures,
	type BuildingBounds,
} from "./jlu-landmarks";
import { applyOfficialCampusCalibration } from "./jlu-campus-calibration";

interface CampusBuilding {
	n?: string;
	k: "hero" | "dorm" | "campus";
	h: number;
	p: [number, number][];
	i?: [number, number][][];
}

interface CampusWater {
	n: string;
	p: [number, number][];
	c: [number, number];
}

interface CampusPitch {
	n?: string;
	m: number;
	p: [number, number][];
	c: [number, number];
}

interface CampusRoad {
	m: number;
	p: [number, number][];
}

interface CampusMapData {
	campus: [number, number][];
	buildings: CampusBuilding[];
	waters: CampusWater[];
	pitches: CampusPitch[];
	roads: CampusRoad[];
	landmarks: Record<string, { x: number; z: number; h: number }>;
}

const LABELED_LANDMARKS = [
	"鼎新楼",
	"清湖",
	"五月花广场",
	"中心图书馆",
	"逸夫教学楼",
	"敬信教学楼",
	"唐敖庆楼",
	"吉林大学体育场",
	"东荣大厦",
	"李四光楼",
	"宋治平体育馆",
	"日新楼",
	"法学楼",
];

/**
 * Fine-grained architectural window facade texture (high contrast, never over-bright).
 * Separated into diffuse map (clean masonry/glass) and restrained emissive map (warm interior slits).
 */
function createArchitecturalTextures(
	wallHex: string,
	bandHex: string,
	warmHex: string,
	coolHex: string,
	litRatio: number,
): { diffuse: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
	const size = 256;
	const diffCanvas = document.createElement("canvas");
	diffCanvas.width = size;
	diffCanvas.height = size;
	const dCtx = diffCanvas.getContext("2d")!;

	const emCanvas = document.createElement("canvas");
	emCanvas.width = size;
	emCanvas.height = size;
	const eCtx = emCanvas.getContext("2d")!;

	dCtx.fillStyle = wallHex;
	dCtx.fillRect(0, 0, size, size);
	eCtx.fillStyle = "#000000";
	eCtx.fillRect(0, 0, size, size);

	const cols = 12;
	const rows = 10;
	const cw = size / cols;
	const ch = size / rows;

	for (let r = 0; r < rows; r++) {
		// Subtle horizontal floor slab cornice
		dCtx.fillStyle = bandHex;
		dCtx.fillRect(0, r * ch, size, 3);
		for (let c = 0; c < cols; c++) {
			const h = Math.sin(r * 31.7 + c * 67.3) * 43758.5453;
			const f = h - Math.floor(h);
			const x = c * cw + 3;
			const y = r * ch + 6;
			const w = cw - 6;
			const hh = ch - 10;

			// Dark recessed architectural window glass
			dCtx.fillStyle = "#0a1526";
			dCtx.fillRect(x, y, w, hh);

			if (f < litRatio) {
				const winColor = f < litRatio * 0.24 ? coolHex : warmHex;
				dCtx.fillStyle = winColor;
				dCtx.fillRect(x + 1, y + 1, w - 2, hh - 2);
				eCtx.fillStyle = winColor;
				eCtx.fillRect(x + 1, y + 1, w - 2, hh - 2);
			}
		}
	}

	const setup = (canvas: HTMLCanvasElement) => {
		const tex = new THREE.CanvasTexture(canvas);
		tex.colorSpace = THREE.SRGBColorSpace;
		tex.wrapS = THREE.RepeatWrapping;
		tex.wrapT = THREE.RepeatWrapping;
		tex.repeat.set(0.32, 0.36);
		return tex;
	};
	return { diffuse: setup(diffCanvas), emissive: setup(emCanvas) };
}

/** Crisp translucent architectural pin label (fades smoothly by camera distance). */
function createLandmarkSprite(
	label: string,
	accent: string,
	disposables: Array<{ dispose(): void }>,
): THREE.Sprite {
	const canvas = document.createElement("canvas");
	canvas.width = 320;
	canvas.height = 76;
	const ctx = canvas.getContext("2d")!;

	ctx.font =
		'600 24px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
	const textW = ctx.measureText(label).width;
	const pillW = Math.min(290, textW + 44);
	const pillH = 44;
	const x = (320 - pillW) / 2;
	const y = 16;
	const r = 22;

	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + pillW, y, x + pillW, y + pillH, r);
	ctx.arcTo(x + pillW, y + pillH, x, y + pillH, r);
	ctx.arcTo(x, y + pillH, x, y, r);
	ctx.arcTo(x, y, x + pillW, y, r);
	ctx.closePath();

	ctx.fillStyle = "rgba(6, 15, 29, 0.88)";
	ctx.fill();
	ctx.lineWidth = 2;
	ctx.strokeStyle = accent;
	ctx.stroke();

	ctx.fillStyle = "#e6f1fc";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(label, 160, y + pillH / 2 + 1);

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	const mat = new THREE.SpriteMaterial({
		map: tex,
		transparent: true,
		depthTest: true,
		depthWrite: false,
		opacity: 0.9,
	});
	disposables.push(tex, mat);
	const sprite = new THREE.Sprite(mat);
	sprite.scale.set(4.6, 1.1, 1);
	return sprite;
}

function pointsToShape(
	pts: [number, number][],
	holes?: [number, number][][],
): THREE.Shape | null {
	if (pts.length < 3) return null;
	const shape = new THREE.Shape();
	shape.moveTo(pts[0][0], -pts[0][1]);
	for (let i = 1; i < pts.length; i++) {
		shape.lineTo(pts[i][0], -pts[i][1]);
	}
	shape.closePath();
	if (holes) {
		for (const holePts of holes) {
			if (holePts.length < 3) continue;
			const path = new THREE.Path();
			path.moveTo(holePts[0][0], -holePts[0][1]);
			for (let i = 1; i < holePts.length; i++) {
				path.lineTo(holePts[i][0], -holePts[i][1]);
			}
			path.closePath();
			shape.holes.push(path);
		}
	}
	return shape;
}

/**
 * Split a non-indexed multi-material geometry (such as ExtrudeGeometry) into
 * single-material slices so all static buildings sharing a material can be
 * merged into one draw call.
 */
function collectGeometryByMaterial(
	geo: THREE.BufferGeometry,
	materials: THREE.Material[],
	buckets: Map<THREE.Material, THREE.BufferGeometry[]>,
) {
	if (geo.index !== null || geo.groups.length === 0) return false;
	for (const group of geo.groups) {
		const mat = materials[group.materialIndex ?? 0];
		if (!mat || group.count <= 0) continue;
		const slice = new THREE.BufferGeometry();
		for (const name of Object.keys(geo.attributes)) {
			const attr = geo.attributes[name] as THREE.BufferAttribute;
			const itemSize = attr.itemSize;
			const start = group.start * itemSize;
			const end = (group.start + group.count) * itemSize;
			slice.setAttribute(
				name,
				new THREE.BufferAttribute(
					(attr.array as Float32Array).slice(start, end),
					itemSize,
				),
			);
		}
		const bucket = buckets.get(mat);
		if (bucket) {
			bucket.push(slice);
		} else {
			buckets.set(mat, [slice]);
		}
	}
	return true;
}

function appendPolylineSegments(
	target: number[],
	pts: [number, number][],
	y: number,
	closed = false,
) {
	if (pts.length < 2) return;
	for (let i = 0; i < pts.length - 1; i++) {
		target.push(pts[i][0], y, pts[i][1], pts[i + 1][0], y, pts[i + 1][1]);
	}
	if (closed && pts.length >= 3) {
		const last = pts[pts.length - 1];
		target.push(last[0], y, last[1], pts[0][0], y, pts[0][1]);
	}
}

function createBatchedLineSegments(
	positions: number[],
	material: THREE.LineBasicMaterial,
	disposables: Array<{ dispose(): void }>,
): THREE.LineSegments | null {
	if (positions.length === 0) return null;
	const geo = new THREE.BufferGeometry();
	geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
	disposables.push(geo);
	return new THREE.LineSegments(geo, material);
}

const AURORA_VERT = /* glsl */ `
	uniform float uTime;
	varying vec2 vUv;
	void main() {
		vUv = uv;
		vec3 pos = position;
		pos.z += sin(pos.x * 0.07 + uTime * 0.35) * 3.0;
		gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
	}
`;

const AURORA_FRAG = /* glsl */ `
	uniform float uTime;
	varying vec2 vUv;
	void main() {
		float wave = sin(vUv.x * 8.0 + uTime * 0.45) * 0.5 + 0.5;
		float ray = sin(vUv.x * 22.0 - uTime * 0.75) * 0.25 + 0.75;
		float vFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
		float hFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
		vec3 col = mix(vec3(0.12, 0.68, 0.62), vec3(0.42, 0.38, 0.82), vUv.y);
		float alpha = vFade * hFade * (0.22 + 0.42 * wave) * ray * 0.22;
		gl_FragColor = vec4(col, alpha);
	}
`;

export default function Northward3DScene({
	activePage,
	entered,
	exploreMode,
	exploreStopIndex,
	periodId,
	onReadyChange,
}: {
	activePage: number;
	entered: boolean;
	exploreMode: boolean;
	exploreStopIndex: number | null;
	periodId: string;
	onReadyChange: (ready: boolean) => void;
}) {
	const hostRef = useRef<HTMLDivElement>(null);
	const pageRef = useRef(activePage);
	const enteredRef = useRef(entered);
	const exploreRef = useRef(exploreMode);
	const exploreStopRef = useRef(exploreStopIndex);
	const periodRef = useRef(periodId);
	pageRef.current = activePage;
	enteredRef.current = entered;
	exploreRef.current = exploreMode;
	exploreStopRef.current = exploreStopIndex;
	periodRef.current = periodId;

	useEffect(() => {
		const container = hostRef.current;
		if (!container || typeof window === "undefined") return;

		const isMobile = window.innerWidth < 768;
		const isEmbedded = isEmbeddedEnvironment();
		const isIosWebView =
			isEmbedded && /iPhone|iPad|iPod/i.test(navigator.userAgent);
		const isConstrainedGpu =
			isMobile ||
			isEmbedded ||
			/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
		container.classList.toggle("is-ios-webview", isIosWebView);

		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({
				alpha: false,
				antialias: true,
				// 在移动端和内嵌页面保留最近一帧的绘制缓冲。
				preserveDrawingBuffer: isConstrainedGpu,
				powerPreference: "high-performance",
			});
		} catch {
			return;
		}

		let disposed = false;
		const disposables: Array<{ dispose(): void }> = [];
		const reducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		const dpr = Math.min(
			window.devicePixelRatio || 1,
			isConstrainedGpu ? 1.5 : 2,
		);
		renderer.setPixelRatio(dpr);
		renderer.setSize(window.innerWidth, window.innerHeight);
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 0.94;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.PCFShadowMap;
		// 以建筑的静态阴影为准，避免每帧重绘阴影贴图。
		renderer.shadowMap.autoUpdate = false;
		renderer.shadowMap.needsUpdate = true;
		const canvas = renderer.domElement;
		canvas.hidden = true;
		container.appendChild(canvas);

		const scene = new THREE.Scene();
		// 背景色跟随场景，WebGL 恢复并重建渲染器内部状态时仍然有效。
		scene.background = new THREE.Color(0x050e1c);
		scene.fog = new THREE.FogExp2(0x06101f, 0.011);

		const computeFov = (w: number, h: number) =>
			w / Math.max(1, h) < 0.72 ? 50 : 42;
		const camera = new THREE.PerspectiveCamera(
			computeFov(window.innerWidth, window.innerHeight),
			window.innerWidth / Math.max(1, window.innerHeight),
			0.2,
			220,
		);
		camera.position.set(14, 24, 34);

		// 移动端与内置 WebView 跳过多次离屏泛光渲染，降低显存和带宽开销。
		let composer: EffectComposer | null = null;
		let bloomPass: UnrealBloomPass | null = null;
		if (!isConstrainedGpu) {
			try {
				composer = new EffectComposer(renderer);
				composer.setPixelRatio(dpr);
				composer.setSize(window.innerWidth, window.innerHeight);
				composer.addPass(new RenderPass(scene, camera));
				bloomPass = new UnrealBloomPass(
					new THREE.Vector2(window.innerWidth, window.innerHeight),
					0.18,
					0.32,
					0.92,
				);
				composer.addPass(bloomPass);
			} catch {
				composer = null;
			}
		}

		let contextLost = false;
		const onContextLost = (e: Event) => {
			e.preventDefault();
			contextLost = true;
			canvas.hidden = true;
			onReadyChange(false);
		};
		const onContextRestored = () => {
			contextLost = false;
			renderer.shadowMap.needsUpdate = true;
		};
		canvas.addEventListener("webglcontextlost", onContextLost);
		canvas.addEventListener("webglcontextrestored", onContextRestored);

		// Sculptural 3-Point Architectural Lighting with Real Soft Cast Shadows!
		const hemiLight = new THREE.HemisphereLight(0x6da6d8, 0x071222, 0.72);
		scene.add(hemiLight);

		const keyLight = new THREE.DirectionalLight(0xd9ecff, 1.95);
		keyLight.position.set(34, 48, 28);
		keyLight.castShadow = true;
		keyLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
		keyLight.shadow.camera.near = 10;
		keyLight.shadow.camera.far = 140;
		const d = 42;
		keyLight.shadow.camera.left = -d;
		keyLight.shadow.camera.right = d;
		keyLight.shadow.camera.top = d;
		keyLight.shadow.camera.bottom = -d;
		keyLight.shadow.bias = -0.0006;
		scene.add(keyLight);

		// Warm rim backlight for crisp building silhouettes
		const rimLight = new THREE.DirectionalLight(0xf2be6b, 0.52);
		rimLight.position.set(-36, 20, -28);
		scene.add(rimLight);

		// Subtle architectural grid plane beneath campus
		const gridHelper = new THREE.GridHelper(160, 48, 0x132b47, 0x0a182b);
		gridHelper.position.y = -0.34;
		scene.add(gridHelper);
		disposables.push(
			gridHelper.geometry,
			gridHelper.material as THREE.Material,
		);

		// Subtle Aurora Curtain in Distant Sky
		const auroraGeo = new THREE.PlaneGeometry(120, 24, 40, 8);
		const auroraMat = new THREE.ShaderMaterial({
			vertexShader: AURORA_VERT,
			fragmentShader: AURORA_FRAG,
			uniforms: { uTime: { value: 0 } },
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide,
			blending: THREE.AdditiveBlending,
		});
		const aurora = new THREE.Mesh(auroraGeo, auroraMat);
		aurora.position.set(0, 26, -58);
		scene.add(aurora);
		disposables.push(auroraGeo, auroraMat);

		const campusRoot = new THREE.Group();
		scene.add(campusRoot);

		const arcMats: THREE.MeshBasicMaterial[] = [];
		const labelGroup = new THREE.Group();
		campusRoot.add(labelGroup);
		const labelEntries: Array<{ sprite: THREE.Sprite; pos: THREE.Vector3 }> =
			[];
		let fountainJets: THREE.Mesh[] = [];
		let beaconStars: THREE.Mesh[] = [];
		const pulseParticles: Array<{
			curve: THREE.CatmullRomCurve3;
			t: number;
			speed: number;
		}> = [];
		let pulseMesh: THREE.InstancedMesh | null = null;
		let swanA: THREE.Group | null = null;
		let swanB: THREE.Group | null = null;
		let qinghuCenter: [number, number] = [-15.03, 5.39];

		fetch("/yearly-report/2026/jlu-campus-3d.json")
			.then((res) => res.json() as Promise<CampusMapData>)
			.then((data) => {
				if (disposed) return;
				applyOfficialCampusCalibration(data);

				// 1. Matte Architectural Snow-Slate Campus Base (receives real crisp building shadows!)
				const groundShape = pointsToShape(data.campus);
				if (groundShape) {
					const groundGeo = new THREE.ExtrudeGeometry(groundShape, {
						depth: 0.3,
						bevelEnabled: true,
						bevelThickness: 0.08,
						bevelSize: 0.12,
						bevelSegments: 2,
					});
					groundGeo.rotateX(-Math.PI / 2);
					const groundTopMat = new THREE.MeshStandardMaterial({
						color: "#162a42",
						roughness: 0.9,
						metalness: 0.06,
					});
					const groundSideMat = new THREE.MeshStandardMaterial({
						color: "#0a1628",
						roughness: 0.92,
					});
					const groundMesh = new THREE.Mesh(groundGeo, [
						groundTopMat,
						groundSideMat,
					]);
					groundMesh.position.y = -0.3;
					groundMesh.receiveShadow = true;
					campusRoot.add(groundMesh);
					disposables.push(groundGeo, groundTopMat, groundSideMat);

					const borderPts = data.campus.map(
						([x, z]) => new THREE.Vector3(x, 0.03, z),
					);
					const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
					const borderMat = new THREE.LineBasicMaterial({
						color: 0x3b6c99,
						transparent: true,
						opacity: 0.45,
					});
					campusRoot.add(new THREE.LineLoop(borderGeo, borderMat));
					disposables.push(borderGeo, borderMat);
				}

				// 2. Crisp, High-Contrast Architectural Materials (Zero Washout!)
				const heroGlass = createArchitecturalTextures(
					"#2a425e",
					"#3d5a7a",
					"#f0b860",
					"#8fd4f5",
					0.46,
				);
				const brickHall = createArchitecturalTextures(
					"#54393b",
					"#725352",
					"#f2ba68",
					"#d4e6f5",
					0.42,
				);
				const dormTex = createArchitecturalTextures(
					"#1b2f47",
					"#263f5c",
					"#d9a054",
					"#7eb4d9",
					0.28,
				);

				const heroGlassSide = new THREE.MeshStandardMaterial({
					map: heroGlass.diffuse,
					emissiveMap: heroGlass.emissive,
					emissive: new THREE.Color("#f0b55c"),
					emissiveIntensity: 0.38,
					roughness: 0.42,
					metalness: 0.25,
				});
				const heroGlassRoof = new THREE.MeshStandardMaterial({
					color: "#88aac9",
					roughness: 0.55,
					metalness: 0.18,
				});

				const brickSide = new THREE.MeshStandardMaterial({
					map: brickHall.diffuse,
					emissiveMap: brickHall.emissive,
					emissive: new THREE.Color("#e8a852"),
					emissiveIntensity: 0.34,
					roughness: 0.65,
					metalness: 0.08,
				});
				const brickRoof = new THREE.MeshStandardMaterial({
					color: "#98b4cc",
					roughness: 0.68,
					metalness: 0.1,
				});

				const arenaSide = new THREE.MeshStandardMaterial({
					color: "#365470",
					roughness: 0.4,
					metalness: 0.35,
				});
				const arenaRoof = new THREE.MeshStandardMaterial({
					color: "#9ec4e0",
					roughness: 0.42,
					metalness: 0.28,
				});

				const dormSide = new THREE.MeshStandardMaterial({
					map: dormTex.diffuse,
					emissiveMap: dormTex.emissive,
					emissive: new THREE.Color("#cf964a"),
					emissiveIntensity: 0.22,
					roughness: 0.72,
					metalness: 0.08,
				});
				const dormRoof = new THREE.MeshStandardMaterial({
					color: "#435f7d",
					roughness: 0.78,
				});

				const campusSide = new THREE.MeshStandardMaterial({
					color: "#1e344d",
					roughness: 0.76,
				});
				const campusRoof = new THREE.MeshStandardMaterial({
					color: "#4b6987",
					roughness: 0.75,
				});

				// Crisp subtle architectural edge lines so every building form reads like a drafting model!
				const heroEdgeMat = new THREE.LineBasicMaterial({
					color: 0xd4e8fc,
					transparent: true,
					opacity: 0.28,
				});
				const dormEdgeMat = new THREE.LineBasicMaterial({
					color: 0x6c92b8,
					transparent: true,
					opacity: 0.14,
				});

				disposables.push(
					heroGlass.diffuse,
					heroGlass.emissive,
					brickHall.diffuse,
					brickHall.emissive,
					dormTex.diffuse,
					dormTex.emissive,
					heroGlassSide,
					heroGlassRoof,
					brickSide,
					brickRoof,
					arenaSide,
					arenaRoof,
					dormSide,
					dormRoof,
					campusSide,
					campusRoof,
					heroEdgeMat,
					dormEdgeMat,
				);

				const BRICK_RE =
					/逸夫|敬信|第三教学楼|法学|吕振羽|萃文|日新|文科|外语|音乐/;
				const ARENA_RE = /体育馆/;
				const heroBounds = new Map<string, BuildingBounds>();
				const buildingBuckets = new Map<
					THREE.Material,
					THREE.BufferGeometry[]
				>();
				const heroEdgePositions: number[] = [];
				const dormEdgePositions: number[] = [];

				for (const b of data.buildings) {
					const shape = pointsToShape(b.p, b.i);
					if (!shape) continue;
					if (b.n && b.k === "hero" && !heroBounds.has(b.n)) {
						heroBounds.set(b.n, boundsOf(b.p, b.h));
					}
					const geo = new THREE.ExtrudeGeometry(shape, {
						depth: b.h,
						bevelEnabled: b.k === "hero",
						bevelThickness: 0.04,
						bevelSize: 0.03,
						bevelSegments: 2,
					});
					geo.rotateX(-Math.PI / 2);

					let mats: THREE.Material[];
					if (b.k === "hero") {
						if (b.n && ARENA_RE.test(b.n)) {
							mats = [arenaRoof, arenaSide];
						} else if (b.n && BRICK_RE.test(b.n)) {
							mats = [brickRoof, brickSide];
						} else {
							mats = [heroGlassRoof, heroGlassSide];
						}
					} else if (b.k === "dorm") {
						mats = [dormRoof, dormSide];
					} else {
						mats = [campusRoof, campusSide];
					}

					// Crisp architectural contour wireframe edges on buildings (batched by material)
					const edgesGeo = new THREE.EdgesGeometry(geo, 32);
					const edgeArr = edgesGeo.attributes.position.array;
					const edgeTarget =
						b.k === "hero" ? heroEdgePositions : dormEdgePositions;
					for (let i = 0; i < edgeArr.length; i++) {
						edgeTarget.push(edgeArr[i]);
					}
					edgesGeo.dispose();

					if (collectGeometryByMaterial(geo, mats, buildingBuckets)) {
						geo.dispose();
					} else {
						const mesh = new THREE.Mesh(geo, mats);
						mesh.castShadow = true;
						mesh.receiveShadow = true;
						campusRoot.add(mesh);
						disposables.push(geo);
					}
				}

				for (const [mat, geos] of buildingBuckets) {
					const merged = mergeGeometries(geos, false);
					for (const g of geos) g.dispose();
					if (!merged) continue;
					const mesh = new THREE.Mesh(merged, mat);
					mesh.castShadow = true;
					mesh.receiveShadow = true;
					campusRoot.add(mesh);
					disposables.push(merged);
				}

				const heroEdges = createBatchedLineSegments(
					heroEdgePositions,
					heroEdgeMat,
					disposables,
				);
				if (heroEdges) campusRoot.add(heroEdges);
				const dormEdges = createBatchedLineSegments(
					dormEdgePositions,
					dormEdgeMat,
					disposables,
				);
				if (dormEdges) campusRoot.add(dormEdges);

				// 2b. Sculpt Unmistakable Architectural Superstructures & Campus Forest
				const superRes = buildLandmarkSuperstructures(
					campusRoot,
					data.landmarks,
					heroBounds,
					heroGlassSide,
					disposables,
				);
				fountainJets = superRes.fountainJets;
				beaconStars = superRes.beaconStars;
				buildCampusForest(campusRoot, data.landmarks, disposables);

				// 3. Real Lakes: 清湖 & 晏湖 (Deep Sapphire Water + Subtle Shoreline)
				const waterMat = new THREE.MeshStandardMaterial({
					color: "#0e4970",
					emissive: "#072840",
					emissiveIntensity: 0.3,
					roughness: 0.16,
					metalness: 0.72,
				});
				const waterRimMat = new THREE.LineBasicMaterial({
					color: 0x67b8e8,
					transparent: true,
					opacity: 0.5,
				});
				disposables.push(waterMat, waterRimMat);

				for (const w of data.waters) {
					const shape = pointsToShape(w.p);
					if (!shape) continue;
					const geo = new THREE.ShapeGeometry(shape);
					geo.rotateX(-Math.PI / 2);
					const mesh = new THREE.Mesh(geo, waterMat);
					mesh.position.y = 0.04;
					mesh.receiveShadow = true;
					campusRoot.add(mesh);
					disposables.push(geo);

					const rimPts = w.p.map(([x, z]) => new THREE.Vector3(x, 0.06, z));
					const rimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);
					campusRoot.add(new THREE.LineLoop(rimGeo, waterRimMat));
					disposables.push(rimGeo);

					if (w.n.includes("清湖")) qinghuCenter = w.c;
				}

				// Twin Swans gliding on the real 清湖
				const buildSwan = () => {
					const g = new THREE.Group();
					const mat = new THREE.MeshStandardMaterial({
						color: "#f2f8ff",
						emissive: "#6096b8",
						emissiveIntensity: 0.25,
						roughness: 0.3,
					});
					const bGeo = new THREE.SphereGeometry(0.24, 10, 8);
					const nGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.34, 8);
					const hGeo = new THREE.SphereGeometry(0.08, 8, 8);
					const body = new THREE.Mesh(bGeo, mat);
					body.scale.set(1.4, 0.7, 0.85);
					body.position.y = 0.14;
					const neck = new THREE.Mesh(nGeo, mat);
					neck.position.set(0.22, 0.3, 0);
					neck.rotation.z = -0.25;
					const head = new THREE.Mesh(hGeo, mat);
					head.position.set(0.28, 0.46, 0);
					g.add(body, neck, head);
					disposables.push(mat, bGeo, nGeo, hGeo);
					return g;
				};
				swanA = buildSwan();
				swanB = buildSwan();
				campusRoot.add(swanA, swanB);

				// 4. Real Sports Fields & Crimson 吉林大学体育场 (batched by material)
				const stadiumTrackMat = new THREE.MeshStandardMaterial({
					color: "#8f3236",
					roughness: 0.78,
				});
				const turfMat = new THREE.MeshStandardMaterial({
					color: "#1b5946",
					roughness: 0.85,
				});
				const stadiumRimMat = new THREE.LineBasicMaterial({
					color: 0xe6c89a,
					transparent: true,
					opacity: 0.6,
				});
				disposables.push(stadiumTrackMat, turfMat, stadiumRimMat);

				const stadiumPitchGeos: THREE.BufferGeometry[] = [];
				const turfPitchGeos: THREE.BufferGeometry[] = [];
				const stadiumRimPositions: number[] = [];

				for (const pitch of data.pitches) {
					const shape = pointsToShape(pitch.p);
					if (!shape) continue;
					const geo = new THREE.ShapeGeometry(shape);
					geo.rotateX(-Math.PI / 2);
					geo.translate(0, 0.05, 0);
					if (pitch.m) {
						stadiumPitchGeos.push(geo);
						appendPolylineSegments(stadiumRimPositions, pitch.p, 0.08, true);
					} else {
						turfPitchGeos.push(geo);
					}
				}

				for (const [geos, mat] of [
					[stadiumPitchGeos, stadiumTrackMat],
					[turfPitchGeos, turfMat],
				] as const) {
					if (geos.length === 0) continue;
					const merged = mergeGeometries(geos, false);
					for (const g of geos) g.dispose();
					if (!merged) continue;
					const mesh = new THREE.Mesh(merged, mat);
					mesh.receiveShadow = true;
					campusRoot.add(mesh);
					disposables.push(merged);
				}

				const stadiumRims = createBatchedLineSegments(
					stadiumRimPositions,
					stadiumRimMat,
					disposables,
				);
				if (stadiumRims) campusRoot.add(stadiumRims);

				// 5. Real Campus Roads + Delicate Thin Flowing Light Pulses (batched into 2 LineSegments)
				const majorRoadMat = new THREE.LineBasicMaterial({
					color: 0xd9b06c,
					transparent: true,
					opacity: 0.34,
				});
				const minorRoadMat = new THREE.LineBasicMaterial({
					color: 0x3b729c,
					transparent: true,
					opacity: 0.16,
				});
				disposables.push(majorRoadMat, minorRoadMat);

				const majorRoadPositions: number[] = [];
				const minorRoadPositions: number[] = [];

				for (const r of data.roads) {
					appendPolylineSegments(
						r.m ? majorRoadPositions : minorRoadPositions,
						r.p,
						0.06,
					);

					if (r.m && r.p.length >= 3 && pulseParticles.length < 36) {
						const vecs = r.p.map(([x, z]) => new THREE.Vector3(x, 0.06, z));
						pulseParticles.push({
							curve: new THREE.CatmullRomCurve3(vecs),
							t: Math.random(),
							speed: 0.06 + Math.random() * 0.1,
						});
					}
				}

				const majorRoads = createBatchedLineSegments(
					majorRoadPositions,
					majorRoadMat,
					disposables,
				);
				if (majorRoads) campusRoot.add(majorRoads);
				const minorRoads = createBatchedLineSegments(
					minorRoadPositions,
					minorRoadMat,
					disposables,
				);
				if (minorRoads) campusRoot.add(minorRoads);

				if (pulseParticles.length > 0) {
					const pGeo = new THREE.SphereGeometry(0.1, 8, 8);
					const pMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
					pulseMesh = new THREE.InstancedMesh(
						pGeo,
						pMat,
						pulseParticles.length,
					);
					campusRoot.add(pulseMesh);
					disposables.push(pGeo, pMat);
				}

				// 6. Clean Selective 3D Landmark Nameplates (distance-faded so they NEVER pile up!)
				const needleMat = new THREE.LineBasicMaterial({
					color: 0xd9b574,
					transparent: true,
					opacity: 0.4,
				});
				disposables.push(needleMat);

				for (const name of LABELED_LANDMARKS) {
					const lm = data.landmarks[name];
					if (!lm) continue;
					const topY = lm.h + 2.0;
					const lineGeo = new THREE.BufferGeometry().setFromPoints([
						new THREE.Vector3(lm.x, lm.h + 0.06, lm.z),
						new THREE.Vector3(lm.x, topY - 0.45, lm.z),
					]);
					labelGroup.add(new THREE.Line(lineGeo, needleMat));
					disposables.push(lineGeo);

					const accent =
						name === "清湖"
							? "#72dcff"
							: name === "吉林大学体育场"
								? "#f28b9c"
								: "#e6bf73";
					const sprite = createLandmarkSprite(name, accent, disposables);
					sprite.position.set(lm.x, topY, lm.z);
					labelGroup.add(sprite);
					labelEntries.push({
						sprite,
						pos: new THREE.Vector3(lm.x, topY, lm.z),
					});
				}

				// 7. Delicate Parabolic Golden Connection Arcs (only brighten on Slide 8!)
				const bridgeKeys: Array<[string, string]> = [
					["鼎新楼", "清湖"],
					["清湖", "敬信教学楼"],
					["鼎新楼", "吉林大学体育场"],
					["吉林大学体育场", "逸夫教学楼"],
					["逸夫教学楼", "中心图书馆"],
					["中心图书馆", "唐敖庆楼"],
					["中心图书馆", "五月花广场"],
				];
				for (const [kA, kB] of bridgeKeys) {
					const a = data.landmarks[kA];
					const b = data.landmarks[kB];
					if (!a || !b) continue;
					const pA = new THREE.Vector3(a.x, a.h + 0.2, a.z);
					const pB = new THREE.Vector3(b.x, b.h + 0.2, b.z);
					const dist = pA.distanceTo(pB);
					const mid = pA
						.clone()
						.add(pB)
						.multiplyScalar(0.5)
						.add(new THREE.Vector3(0, Math.max(3.2, dist * 0.26), 0));
					const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
					const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.05, 6, false);
					const tubeMat = new THREE.MeshBasicMaterial({
						color: 0xe8bc68,
						transparent: true,
						opacity: 0.1,
					});
					campusRoot.add(new THREE.Mesh(tubeGeo, tubeMat));
					arcMats.push(tubeMat);
					disposables.push(tubeGeo, tubeMat);
				}

				// 校园模型就绪后再启动绘制，加载失败时保留静态校园图。
				animate();
			})
			.catch(() => {
				if (!disposed) onReadyChange(false);
			});

		// Gentle Sparse Sky Snowflakes
		const snowCount = isMobile ? 90 : 140;
		const snowPos = new Float32Array(snowCount * 3);
		for (let i = 0; i < snowCount; i++) {
			snowPos[i * 3] = (Math.random() - 0.5) * 90;
			snowPos[i * 3 + 1] = 5 + Math.random() * 26;
			snowPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
		}
		const snowGeo = new THREE.BufferGeometry();
		snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
		const snowMat = new THREE.PointsMaterial({
			color: 0xcbe4f7,
			size: 0.16,
			transparent: true,
			opacity: 0.36,
			depthWrite: false,
		});
		scene.add(new THREE.Points(snowGeo, snowMat));
		disposables.push(snowGeo, snowMat);

		// Interactive 360° Orbit + Two-Finger Pinch Zoom
		let dragging = false;
		let lastX = 0;
		let lastY = 0;
		let lastPinchDist = 0;
		let orbitYaw = 0.42;
		let orbitPitch = 0.52;
		let orbitDist = isMobile ? 34 : 28;
		const exploreTarget = new THREE.Vector3(0, 1.2, 0);
		let lastAppliedStop: number | null = null;
		let parallaxX = 0;
		let parallaxY = 0;
		let targetParallaxX = 0;
		let targetParallaxY = 0;

		const onPointerDown = (e: PointerEvent) => {
			if (!exploreRef.current) return;
			dragging = true;
			lastX = e.clientX;
			lastY = e.clientY;
		};
		const onPointerMove = (e: PointerEvent) => {
			if (exploreRef.current && dragging) {
				const dx = e.clientX - lastX;
				const dy = e.clientY - lastY;
				lastX = e.clientX;
				lastY = e.clientY;
				orbitYaw -= dx * 0.007;
				orbitPitch = Math.max(0.18, Math.min(1.22, orbitPitch + dy * 0.006));
			} else if (!exploreRef.current) {
				targetParallaxX =
					(e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
				targetParallaxY =
					(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
			}
		};
		const onPointerUp = () => {
			dragging = false;
		};
		const onTouchMove = (e: TouchEvent) => {
			if (!exploreRef.current || e.touches.length !== 2) {
				lastPinchDist = 0;
				return;
			}
			const dist = Math.hypot(
				e.touches[0].clientX - e.touches[1].clientX,
				e.touches[0].clientY - e.touches[1].clientY,
			);
			if (lastPinchDist > 0) {
				orbitDist = Math.max(
					12,
					Math.min(62, orbitDist - (dist - lastPinchDist) * 0.08),
				);
			}
			lastPinchDist = dist;
		};
		const onTouchEnd = () => {
			lastPinchDist = 0;
		};
		const onWheel = (e: WheelEvent) => {
			if (!exploreRef.current) return;
			orbitDist = Math.max(12, Math.min(62, orbitDist + e.deltaY * 0.025));
		};
		let lastViewportW = window.innerWidth;
		let lastViewportH = Math.max(1, window.innerHeight);
		const onResize = () => {
			const w = window.innerWidth;
			const h = Math.max(1, window.innerHeight);
			if (w === lastViewportW && h === lastViewportH) return;
			lastViewportW = w;
			lastViewportH = h;
			camera.fov = computeFov(w, h);
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			renderer.setSize(w, h);
			composer?.setSize(w, h);
		};

		window.addEventListener("pointerdown", onPointerDown, { passive: true });
		window.addEventListener("pointermove", onPointerMove, { passive: true });
		window.addEventListener("pointerup", onPointerUp, { passive: true });
		window.addEventListener("pointercancel", onPointerUp, { passive: true });
		window.addEventListener("touchmove", onTouchMove, { passive: true });
		window.addEventListener("touchend", onTouchEnd, { passive: true });
		window.addEventListener("wheel", onWheel, { passive: true });
		window.addEventListener("resize", onResize);

		const currentLook = new THREE.Vector3(0, 0, 0);
		const targetPos = new THREE.Vector3();
		const targetLook = new THREE.Vector3();
		const warmKeyColor = new THREE.Color(0xffc682);
		const coolKeyColor = new THREE.Color(0xd9ecff);
		const dummy = new THREE.Object3D();
		const startTime = performance.now();
		let prevTime = startTime;
		let raf = 0;

		const animate = () => {
			raf = window.requestAnimationFrame(animate);
			const now = performance.now();
			const dt = Math.min(0.05, (now - prevTime) / 1000);
			prevTime = now;
			if (document.hidden || contextLost) return;

			const elapsed = (now - startTime) / 1000;
			auroraMat.uniforms.uTime.value = elapsed;

			const slideIdx = Math.max(
				0,
				Math.min(
					SLIDE_TO_DRONE.length - 1,
					enteredRef.current ? pageRef.current : 0,
				),
			);
			const activeStopIdx = SLIDE_TO_DRONE[slideIdx] ?? 0;
			const stop = JLU_DRONE_STOPS[activeStopIdx] || JLU_DRONE_STOPS[0];

			// Dynamic sky lighting on Slide 2
			const warmMood =
				!exploreRef.current &&
				slideIdx === 2 &&
				(periodRef.current === "morning" ||
					periodRef.current === "afternoon" ||
					periodRef.current === "evening");
			keyLight.color.lerp(
				warmMood ? warmKeyColor : coolKeyColor,
				Math.min(1, dt * 2.5),
			);

			if (!reducedMotion) {
				if (pulseMesh && pulseParticles.length > 0) {
					for (let i = 0; i < pulseParticles.length; i++) {
						const p = pulseParticles[i];
						p.t = (p.t + p.speed * dt) % 1;
						const pos = p.curve.getPointAt(p.t);
						dummy.position.set(pos.x, 0.12, pos.z);
						dummy.scale.setScalar(1);
						dummy.updateMatrix();
						pulseMesh.setMatrixAt(i, dummy.matrix);
					}
					pulseMesh.instanceMatrix.needsUpdate = true;
				}

				if (swanA && swanB) {
					const a1 = elapsed * 0.38;
					swanA.position.set(
						qinghuCenter[0] + Math.cos(a1) * 1.4,
						0.05,
						qinghuCenter[1] + Math.sin(a1 * 2) * 0.85,
					);
					swanA.rotation.y = Math.atan2(
						-Math.cos(a1 * 2) * 1.7,
						-Math.sin(a1) * 1.4,
					);
					const a2 = a1 + Math.PI;
					swanB.position.set(
						qinghuCenter[0] + Math.cos(a2) * 1.25,
						0.05,
						qinghuCenter[1] + Math.sin(a2 * 2) * 0.72,
					);
					swanB.rotation.y = Math.atan2(
						-Math.cos(a2 * 2) * 1.44,
						-Math.sin(a2) * 1.25,
					);
				}

				const sArr = snowGeo.attributes.position.array as Float32Array;
				for (let i = 0; i < snowCount; i++) {
					sArr[i * 3 + 1] -= dt * 1.2;
					if (sArr[i * 3 + 1] < 4.5) sArr[i * 3 + 1] = 30;
				}
				snowGeo.attributes.position.needsUpdate = true;

				for (let i = 0; i < fountainJets.length; i++) {
					fountainJets[i].scale.y = 0.78 + 0.28 * Math.sin(elapsed * 3.2 + i);
				}
				for (const star of beaconStars) {
					star.rotation.y += dt * 0.9;
				}
			}

			// Keep connection arcs subtle except on Slide 8 (Connection)
			const targetBeam = exploreRef.current
				? 0.35
				: slideIdx === 8
					? 0.72
					: 0.08;
			for (const mat of arcMats) {
				mat.opacity += (targetBeam - mat.opacity) * Math.min(1, dt * 3);
			}

			// Show crisp landmark nameplates only during 3D Explore mode so the sculpted architecture shines unadorned during reading!
			labelGroup.visible = exploreRef.current;
			if (exploreRef.current) {
				for (const entry of labelEntries) {
					const dist = camera.position.distanceTo(entry.pos);
					const op = THREE.MathUtils.clamp((48 - dist) / 22, 0.14, 0.92);
					(entry.sprite.material as THREE.SpriteMaterial).opacity = op;
				}
			}

			const portraitPullback =
				window.innerWidth / Math.max(1, window.innerHeight) < 0.72 ? 1.18 : 1;

			if (exploreRef.current) {
				const requested = exploreStopRef.current;
				if (requested != null && requested !== lastAppliedStop) {
					lastAppliedStop = requested;
					const s = JLU_DRONE_STOPS[requested] || JLU_DRONE_STOPS[0];
					exploreTarget.set(s.lookAt[0], s.lookAt[1], s.lookAt[2]);
					orbitDist =
						requested === 0 ? (isMobile ? 42 : 34) : isMobile ? 20 : 16;
				}
				if (!dragging && !reducedMotion) orbitYaw += dt * 0.14;
				targetPos.set(
					exploreTarget.x +
						Math.sin(orbitYaw) * Math.cos(orbitPitch) * orbitDist,
					exploreTarget.y + Math.sin(orbitPitch) * orbitDist + 1.5,
					exploreTarget.z +
						Math.cos(orbitYaw) * Math.cos(orbitPitch) * orbitDist,
				);
				targetLook.copy(exploreTarget);
			} else {
				lastAppliedStop = null;
				parallaxX += (targetParallaxX - parallaxX) * Math.min(1, dt * 3.5);
				parallaxY += (targetParallaxY - parallaxY) * Math.min(1, dt * 3.5);
				const sway = reducedMotion ? 0 : Math.sin(elapsed * 0.28) * 1.4;
				const lookShiftY = slideIdx === 9 ? 0.5 : 3.0;
				targetPos.set(
					stop.lookAt[0] +
						(stop.pos[0] - stop.lookAt[0] + sway + parallaxX * 1.6) *
							portraitPullback,
					stop.pos[1] * portraitPullback - parallaxY * 0.8,
					stop.lookAt[2] + (stop.pos[2] - stop.lookAt[2]) * portraitPullback,
				);
				targetLook.set(
					stop.lookAt[0],
					stop.lookAt[1] - lookShiftY,
					stop.lookAt[2],
				);
			}

			camera.position.lerp(targetPos, Math.min(1, dt * 2.4));
			currentLook.lerp(targetLook, Math.min(1, dt * 2.6));
			camera.lookAt(currentLook);

			if (composer) {
				composer.render();
			} else {
				renderer.render(scene, camera);
			}

			// 首次加载和上下文恢复均等到完整帧画好后才覆盖静态图。
			if (canvas.hidden && !renderer.getContext().isContextLost()) {
				canvas.hidden = false;
				onReadyChange(true);
			}
		};

		return () => {
			disposed = true;
			window.cancelAnimationFrame(raf);
			canvas.removeEventListener("webglcontextlost", onContextLost);
			canvas.removeEventListener("webglcontextrestored", onContextRestored);
			window.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", onPointerUp);
			window.removeEventListener("pointercancel", onPointerUp);
			window.removeEventListener("touchmove", onTouchMove);
			window.removeEventListener("touchend", onTouchEnd);
			window.removeEventListener("wheel", onWheel);
			window.removeEventListener("resize", onResize);
			bloomPass?.dispose();
			composer?.dispose();
			for (const item of disposables) item.dispose();
			renderer.dispose();
			canvas.remove();
			container.classList.remove("is-ios-webview");
		};
	}, [onReadyChange]);

	return (
		<div
			ref={hostRef}
			className={`yr-webgl-stage ${exploreMode ? "is-exploring" : ""}`}
			aria-hidden={!exploreMode}
		/>
	);
}
