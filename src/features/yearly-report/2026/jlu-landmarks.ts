import * as THREE from "three";

export interface BuildingBounds {
	cx: number;
	cz: number;
	w: number;
	d: number;
	h: number;
}

export function boundsOf(pts: [number, number][], h: number): BuildingBounds {
	let minX = Infinity;
	let maxX = -Infinity;
	let minZ = Infinity;
	let maxZ = -Infinity;
	for (const [x, z] of pts) {
		if (x < minX) minX = x;
		if (x > maxX) maxX = x;
		if (z < minZ) minZ = z;
		if (z > maxZ) maxZ = z;
	}
	return {
		cx: (minX + maxX) / 2,
		cz: (minZ + maxZ) / 2,
		w: Math.max(0.5, maxX - minX),
		d: Math.max(0.5, maxZ - minZ),
		h,
	};
}

/** High-resolution crimson 8-lane stadium track & marked soccer pitch texture. */
function createDetailedStadiumTexture(): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 512;
	canvas.height = 1024;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#162a42";
	ctx.fillRect(0, 0, 512, 1024);

	const drawOval = (
		insetX: number,
		insetY: number,
		fill?: string,
		stroke?: string,
		lw = 2,
	) => {
		const w = 512 - insetX * 2;
		const r = w / 2;
		const topCy = insetY + r;
		const botCy = 1024 - insetY - r;
		ctx.beginPath();
		ctx.arc(256, topCy, r, Math.PI, 0);
		ctx.arc(256, botCy, r, 0, Math.PI);
		ctx.closePath();
		if (fill) {
			ctx.fillStyle = fill;
			ctx.fill();
		}
		if (stroke) {
			ctx.strokeStyle = stroke;
			ctx.lineWidth = lw;
			ctx.stroke();
		}
	};

	// Outer crimson track & crisp white lanes
	drawOval(26, 36, "#963338", "rgba(255,255,255,0.65)", 3);
	for (let lane = 1; lane <= 5; lane++) {
		drawOval(
			26 + lane * 14,
			36 + lane * 14,
			undefined,
			"rgba(255,255,255,0.45)",
			1.6,
		);
	}
	// Frosted emerald soccer turf inside
	drawOval(112, 122, "#1c5e49", "rgba(235,248,255,0.85)", 3);

	// Soccer pitch lines (touchlines, halfway line, center circle, penalty boxes)
	ctx.strokeStyle = "rgba(236, 248, 255, 0.8)";
	ctx.lineWidth = 3;
	ctx.strokeRect(132, 244, 248, 536);
	ctx.beginPath();
	ctx.moveTo(132, 512);
	ctx.lineTo(380, 512);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(256, 512, 46, 0, Math.PI * 2);
	ctx.stroke();
	ctx.strokeRect(184, 244, 144, 72);
	ctx.strokeRect(184, 708, 144, 72);

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

/**
 * Add unmistakable architectural crown details, domes, skybridges, colonnades,
 * stadium canopy, Mayflower fountain, Qinghu pavilion & bridge onto real OSM footprints.
 */
export function buildLandmarkSuperstructures(
	root: THREE.Group,
	landmarks: Record<string, { x: number; z: number; h: number }>,
	heroBounds: Map<string, BuildingBounds>,
	glassMat: THREE.Material,
	disposables: Array<{ dispose(): void }>,
): {
	fountainJets: THREE.Mesh[];
	beaconStars: THREE.Mesh[];
} {
	const fountainJets: THREE.Mesh[] = [];
	const beaconStars: THREE.Mesh[] = [];

	const stoneMat = new THREE.MeshStandardMaterial({
		color: "#8aa7c4",
		roughness: 0.62,
		metalness: 0.14,
	});
	const lightStoneMat = new THREE.MeshStandardMaterial({
		color: "#c5d9ec",
		roughness: 0.58,
		metalness: 0.12,
	});
	const darkSlateMat = new THREE.MeshStandardMaterial({
		color: "#22364d",
		roughness: 0.52,
		metalness: 0.3,
	});
	const silverDomeMat = new THREE.MeshStandardMaterial({
		color: "#98bad6",
		roughness: 0.3,
		metalness: 0.55,
	});
	const ribSteelMat = new THREE.MeshStandardMaterial({
		color: "#d4e6f7",
		roughness: 0.35,
		metalness: 0.6,
	});
	const warmAtriumMat = new THREE.MeshStandardMaterial({
		color: "#244363",
		emissive: "#f2ba63",
		emissiveIntensity: 0.52,
		roughness: 0.22,
		metalness: 0.45,
	});
	const skybridgeMat = new THREE.MeshStandardMaterial({
		color: "#4d7aa3",
		emissive: "#69b8e6",
		emissiveIntensity: 0.35,
		roughness: 0.2,
		metalness: 0.5,
		transparent: true,
		opacity: 0.88,
	});
	const jadeRoofMat = new THREE.MeshStandardMaterial({
		color: "#1b7869",
		roughness: 0.35,
		metalness: 0.25,
	});
	const redPillarMat = new THREE.MeshStandardMaterial({
		color: "#8c3030",
		roughness: 0.55,
	});
	const goldMat = new THREE.MeshStandardMaterial({
		color: "#f2c46d",
		emissive: "#b88224",
		emissiveIntensity: 0.35,
		metalness: 0.72,
		roughness: 0.26,
	});
	const canopyWhiteMat = new THREE.MeshStandardMaterial({
		color: "#dcebfb",
		roughness: 0.45,
		metalness: 0.18,
		side: THREE.DoubleSide,
	});
	disposables.push(
		stoneMat,
		lightStoneMat,
		darkSlateMat,
		silverDomeMat,
		ribSteelMat,
		warmAtriumMat,
		skybridgeMat,
		jadeRoofMat,
		redPillarMat,
		goldMat,
		canopyWhiteMat,
	);

	const addMesh = (
		geo: THREE.BufferGeometry,
		mat: THREE.Material | THREE.Material[],
		x: number,
		y: number,
		z: number,
		parent: THREE.Object3D = root,
	) => {
		const m = new THREE.Mesh(geo, mat);
		m.position.set(x, y, z);
		m.castShadow = true;
		m.receiveShadow = true;
		parent.add(m);
		disposables.push(geo);
		return m;
	};

	// 1. 鼎新楼 — Monumental Stepped Central Tower, Glass Atrium & Rooftop Crown
	const dingxin = heroBounds.get("鼎新楼");
	if (dingxin) {
		const g = new THREE.Group();
		g.position.set(dingxin.cx, 0, dingxin.cz);
		// Central monumental setback tower rising cleanly above the real 2-courtyard podium
		addMesh(
			new THREE.BoxGeometry(3.6, 1.85, 2.7),
			[glassMat, glassMat, stoneMat, darkSlateMat, glassMat, glassMat],
			0,
			dingxin.h + 0.92,
			-0.3,
			g,
		);
		// Upper penthouse crown tier
		addMesh(
			new THREE.BoxGeometry(2.4, 0.95, 1.85),
			[glassMat, glassMat, lightStoneMat, darkSlateMat, glassMat, glassMat],
			0,
			dingxin.h + 2.3,
			-0.3,
			g,
		);
		// Vertical architectural sandstone pilasters along the central tower
		const pilGeo = new THREE.BoxGeometry(0.14, 2.9, 0.16);
		for (const px of [-1.6, -0.55, 0.55, 1.6]) {
			const pf = new THREE.Mesh(pilGeo, lightStoneMat);
			pf.position.set(px, dingxin.h + 1.4, 1.08);
			const pb = new THREE.Mesh(pilGeo, lightStoneMat);
			pb.position.set(px, dingxin.h + 1.4, -1.68);
			g.add(pf, pb);
		}
		disposables.push(pilGeo);
		// Luminous sloped glass central skylight & golden North Star finial
		addMesh(
			new THREE.BoxGeometry(1.5, 0.28, 1.15),
			warmAtriumMat,
			0,
			dingxin.h + 2.9,
			-0.3,
			g,
		);
		addMesh(
			new THREE.CylinderGeometry(0.04, 0.07, 1.05, 8),
			goldMat,
			0,
			dingxin.h + 3.55,
			-0.3,
			g,
		);
		const star = addMesh(
			new THREE.OctahedronGeometry(0.22, 0),
			goldMat,
			0,
			dingxin.h + 4.18,
			-0.3,
			g,
		);
		beaconStars.push(star);
		// Grand south entrance stairs & portico columns
		addMesh(
			new THREE.BoxGeometry(2.8, 0.16, 0.9),
			lightStoneMat,
			0,
			0.08,
			dingxin.d * 0.5 + 0.35,
			g,
		);
		addMesh(
			new THREE.BoxGeometry(2.4, 0.12, 0.72),
			stoneMat,
			0,
			1.45,
			dingxin.d * 0.5 + 0.25,
			g,
		);
		root.add(g);
	}

	// 2. 宋治平体育馆 — Unmistakable Giant Silver Ribbed Clamshell / UFO Dome right beside 清湖!
	const szp = heroBounds.get("宋治平体育馆");
	if (szp) {
		const g = new THREE.Group();
		g.position.set(szp.cx, 0, szp.cz);
		// Glowing perimeter clerestory glass drum
		addMesh(
			new THREE.CylinderGeometry(2.55, 2.75, 0.55, 32),
			warmAtriumMat,
			0,
			szp.h + 0.22,
			0,
			g,
		);
		// Sweeping elliptical silver clamshell dome roof
		const domeGeo = new THREE.SphereGeometry(
			2.72,
			32,
			18,
			0,
			Math.PI * 2,
			0,
			Math.PI * 0.48,
		);
		const dome = addMesh(domeGeo, silverDomeMat, 0, szp.h + 0.42, 0, g);
		dome.scale.set(1.02, 0.56, 0.96);

		// 10 crisp structural steel arch ribs curving across the dome
		const ribGeo = new THREE.TorusGeometry(2.74, 0.045, 6, 36, Math.PI);
		for (let i = 0; i < 6; i++) {
			const rib = new THREE.Mesh(ribGeo, ribSteelMat);
			rib.position.y = szp.h + 0.44;
			rib.rotation.y = (i / 6) * Math.PI;
			rib.scale.set(1.02, 0.56, 1.0);
			g.add(rib);
		}
		disposables.push(ribGeo);
		// Central glowing oculus skylight ring on top of dome
		const oculusGeo = new THREE.TorusGeometry(0.62, 0.06, 8, 28);
		oculusGeo.rotateX(Math.PI / 2);
		addMesh(oculusGeo, goldMat, 0, szp.h + 1.9, 0, g);
		root.add(g);
	}

	// 3. 前卫体育馆 — Distinct Curved Barrel-Vault Ribbed Sports Arena Roof
	const qwg = heroBounds.get("前卫体育馆");
	if (qwg) {
		const g = new THREE.Group();
		g.position.set(qwg.cx, qwg.h, qwg.cz);
		const vaultGeo = new THREE.CylinderGeometry(
			1.45,
			1.45,
			3.5,
			24,
			1,
			false,
			0,
			Math.PI,
		);
		vaultGeo.rotateZ(Math.PI / 2);
		const vault = addMesh(vaultGeo, silverDomeMat, 0, 0.02, 0, g);
		vault.scale.set(1, 0.58, 1);
		const archGeo = new THREE.TorusGeometry(1.48, 0.04, 6, 24, Math.PI);
		archGeo.rotateY(Math.PI / 2);
		for (let x = -1.4; x <= 1.41; x += 0.7) {
			const arch = new THREE.Mesh(archGeo, ribSteelMat);
			arch.position.set(x, 0.04, 0);
			arch.scale.set(1, 0.58, 1);
			g.add(arch);
		}
		disposables.push(archGeo);
		root.add(g);
	}

	// 4. 吉林大学体育场 — Realistic 8-Lane Crimson Track, Curved White Grandstand Canopy & 4 Floodlight Masts!
	const stadium = landmarks["吉林大学体育场"];
	if (stadium) {
		const g = new THREE.Group();
		g.position.set(stadium.x, 0.09, stadium.z);
		const trackTex = createDetailedStadiumTexture();
		const trackMat = new THREE.MeshStandardMaterial({
			map: trackTex,
			roughness: 0.78,
			metalness: 0.05,
		});
		disposables.push(trackTex, trackMat);
		const planeGeo = new THREE.PlaneGeometry(4.4, 7.6);
		planeGeo.rotateX(-Math.PI / 2);
		const plane = new THREE.Mesh(planeGeo, trackMat);
		plane.receiveShadow = true;
		g.add(plane);
		disposables.push(planeGeo);

		// Curved cantilevered white tension-membrane roof canopy over the West Grandstand
		const stand = heroBounds.get("体育场看台");
		const standX = stand ? stand.cx - stadium.x : -2.9;
		const standZ = stand ? stand.cz - stadium.z : 0;
		const canopyGeo = new THREE.CylinderGeometry(
			1.4,
			1.4,
			4.6,
			16,
			1,
			true,
			-Math.PI * 0.25,
			Math.PI * 0.5,
		);
		canopyGeo.rotateX(Math.PI / 2);
		const canopy = addMesh(
			canopyGeo,
			canopyWhiteMat,
			standX + 0.55,
			1.15,
			standZ,
			g,
		);
		canopy.rotation.z = -0.35;

		// 4 Towering Stadium Floodlight Masts with warm LED heads
		const mastGeo = new THREE.CylinderGeometry(0.05, 0.08, 3.4, 6);
		const headGeo = new THREE.BoxGeometry(0.55, 0.18, 0.14);
		const headMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc });
		disposables.push(mastGeo, headGeo, headMat);
		for (const [fx, fz] of [
			[-2.4, -3.2],
			[2.4, -3.2],
			[-2.4, 3.2],
			[2.4, 3.2],
		]) {
			const mast = new THREE.Mesh(mastGeo, darkSlateMat);
			mast.position.set(fx, 1.7, fz);
			const head = new THREE.Mesh(headGeo, headMat);
			head.position.set(fx, 3.45, fz);
			head.lookAt(0, 0.5, 0);
			g.add(mast, head);
		}
		root.add(g);
	}

	// 5. 中心图书馆 — Iconic Stepped Book-Stack Library with Front Colonnade & Glowing Glass Pyramid Atrium
	const lib = heroBounds.get("中心图书馆");
	if (lib) {
		const g = new THREE.Group();
		g.position.set(lib.cx, 0, lib.cz);
		// Setback upper reading volume
		addMesh(
			new THREE.BoxGeometry(lib.w * 0.72, 0.85, lib.d * 0.72),
			[glassMat, glassMat, lightStoneMat, darkSlateMat, glassMat, glassMat],
			0,
			lib.h + 0.42,
			0,
			g,
		);
		// Glowing sloped glass pyramid skylight in center
		const pyrGeo = new THREE.ConeGeometry(0.88, 0.62, 4);
		pyrGeo.rotateY(Math.PI / 4);
		addMesh(pyrGeo, warmAtriumMat, 0, lib.h + 1.12, 0, g);
		// Grand monumental front columns facing Mayflower Square
		const colGeo = new THREE.CylinderGeometry(0.07, 0.08, lib.h * 0.85, 8);
		for (let i = -2; i <= 2; i++) {
			const col = new THREE.Mesh(colGeo, lightStoneMat);
			col.position.set(i * 0.42, lib.h * 0.42, -lib.d * 0.52);
			g.add(col);
		}
		disposables.push(colGeo);
		addMesh(
			new THREE.BoxGeometry(2.2, 0.14, 0.55),
			lightStoneMat,
			0,
			lib.h * 0.88,
			-lib.d * 0.52,
			g,
		);
		root.add(g);
	}

	// 6. 五月花广场 — Iconic Concentric Granite Plaza, Glowing Tiered Fountain & Monument Arch
	const mayflower = landmarks["五月花广场"];
	if (mayflower) {
		const g = new THREE.Group();
		g.position.set(mayflower.x, 0.04, mayflower.z);
		addMesh(
			new THREE.CylinderGeometry(2.1, 2.25, 0.08, 36),
			stoneMat,
			0,
			0.04,
			0,
			g,
		);
		addMesh(
			new THREE.CylinderGeometry(1.45, 1.55, 0.14, 32),
			lightStoneMat,
			0,
			0.11,
			0,
			g,
		);
		const poolMat = new THREE.MeshStandardMaterial({
			color: "#1572a6",
			emissive: "#2da8e0",
			emissiveIntensity: 0.45,
			roughness: 0.15,
			metalness: 0.7,
		});
		disposables.push(poolMat);
		addMesh(
			new THREE.CylinderGeometry(1.18, 1.18, 0.06, 28),
			poolMat,
			0,
			0.19,
			0,
			g,
		);
		// Animated glowing fountain water jets
		const jetMat = new THREE.MeshBasicMaterial({
			color: 0xa5e8ff,
			transparent: true,
			opacity: 0.75,
		});
		disposables.push(jetMat);
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2;
			const jet = addMesh(
				new THREE.CylinderGeometry(0.03, 0.06, 0.85, 6),
				jetMat,
				Math.cos(a) * 0.55,
				0.62,
				Math.sin(a) * 0.55,
				g,
			);
			fountainJets.push(jet);
		}
		const centerJet = addMesh(
			new THREE.CylinderGeometry(0.04, 0.09, 1.35, 8),
			jetMat,
			0,
			0.86,
			0,
			g,
		);
		fountainJets.push(centerJet);
		root.add(g);
	}

	// 7. 清湖 — Arched White Stone Bridge & Red-Pillar Emerald Lakeside Pavilion (清湖凉亭)
	const qinghu = landmarks["清湖"];
	if (qinghu) {
		const g = new THREE.Group();
		g.position.set(qinghu.x, 0.05, qinghu.z);
		// Graceful white arched stone bridge spanning narrow section of Qinghu
		const bridgeGeo = new THREE.TorusGeometry(1.15, 0.12, 8, 24, Math.PI);
		const bridge = addMesh(bridgeGeo, lightStoneMat, -1.6, 0.02, -0.4, g);
		bridge.rotation.y = 0.7;

		// Hexagonal Chinese Lakeside Pavilion on the east bank of Qinghu
		const pav = new THREE.Group();
		pav.position.set(2.3, 0.04, 1.1);
		addMesh(
			new THREE.CylinderGeometry(0.68, 0.76, 0.14, 6),
			lightStoneMat,
			0,
			0.07,
			0,
			pav,
		);
		const pColGeo = new THREE.CylinderGeometry(0.04, 0.045, 0.82, 6);
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2;
			const c = new THREE.Mesh(pColGeo, redPillarMat);
			c.position.set(Math.cos(a) * 0.54, 0.52, Math.sin(a) * 0.54);
			pav.add(c);
		}
		disposables.push(pColGeo);
		addMesh(
			new THREE.ConeGeometry(0.95, 0.56, 6),
			jadeRoofMat,
			0,
			1.18,
			0,
			pav,
		);
		addMesh(new THREE.SphereGeometry(0.11, 8, 8), goldMat, 0, 0.75, 0, pav);
		g.add(pav);
		root.add(g);
	}

	// 8. 东荣大厦 — Iconic Tall Setback Skyscraper Tower & Illuminated Crown
	const dongrong = heroBounds.get("东荣大厦");
	if (dongrong) {
		const g = new THREE.Group();
		g.position.set(dongrong.cx, 0, dongrong.cz);
		addMesh(
			new THREE.BoxGeometry(1.85, 1.65, 1.85),
			[glassMat, glassMat, stoneMat, darkSlateMat, glassMat, glassMat],
			0,
			dongrong.h + 0.82,
			0,
			g,
		);
		addMesh(
			new THREE.BoxGeometry(1.2, 0.68, 1.2),
			[glassMat, glassMat, lightStoneMat, darkSlateMat, glassMat, glassMat],
			0,
			dongrong.h + 1.98,
			0,
			g,
		);
		const crownRingGeo = new THREE.TorusGeometry(0.75, 0.045, 8, 32);
		crownRingGeo.rotateX(Math.PI / 2);
		addMesh(crownRingGeo, goldMat, 0, dongrong.h + 2.38, 0, g);
		root.add(g);
	}

	// 9. 唐敖庆楼 + C区 + D区 — Iconic Elevated Glass Skybridges (空中连廊) & Lab Skylights
	const taqMain = heroBounds.get("唐敖庆楼");
	const taqC = heroBounds.get("唐敖庆楼C区");
	const taqD = heroBounds.get("唐敖庆楼D区");
	if (taqMain) {
		addMesh(
			new THREE.BoxGeometry(taqMain.w * 0.62, 0.42, taqMain.d * 0.45),
			warmAtriumMat,
			taqMain.cx,
			taqMain.h + 0.21,
			taqMain.cz,
		);
		for (const wing of [taqC, taqD]) {
			if (!wing) continue;
			const dx = wing.cx - taqMain.cx;
			const dz = wing.cz - taqMain.cz;
			const len = Math.hypot(dx, dz);
			const bridge = addMesh(
				new THREE.BoxGeometry(len * 0.65, 0.36, 0.48),
				skybridgeMat,
				(taqMain.cx + wing.cx) / 2,
				taqMain.h * 0.68,
				(taqMain.cz + wing.cz) / 2,
			);
			bridge.rotation.y = -Math.atan2(dz, dx);
		}
	}

	// 10. Architectural Rooftop Penthouses, Sloped Skylights & Entrance Porticos on 逸夫 / 敬信 / 李四光 / 法学楼
	for (const key of [
		"逸夫教学楼",
		"敬信教学楼",
		"李四光楼",
		"法学楼",
		"王湘浩楼",
		"匡亚明楼",
	]) {
		const b = heroBounds.get(key);
		if (!b) continue;
		// Central pediment / entrance atrium penthouse
		addMesh(
			new THREE.BoxGeometry(
				Math.min(2.2, b.w * 0.38),
				0.46,
				Math.min(1.6, b.d * 0.3),
			),
			[glassMat, glassMat, lightStoneMat, darkSlateMat, glassMat, glassMat],
			b.cx,
			b.h + 0.23,
			b.cz,
		);
		// Pitched architectural gable roof accent over central entrance block
		const gableGeo = new THREE.ConeGeometry(Math.min(1.3, b.w * 0.24), 0.42, 4);
		gableGeo.rotateY(Math.PI / 4);
		addMesh(gableGeo, darkSlateMat, b.cx, b.h + 0.66, b.cz);
	}

	return { fountainJets, beaconStars };
}

/** Populate ~200 realistic snow-dusted evergreens & golden ginkgo trees around parks, roads & Qinghu using 2 InstancedMesh draw calls! */
export function buildCampusForest(
	root: THREE.Group,
	landmarks: Record<string, { x: number; z: number; h: number }>,
	disposables: Array<{ dispose(): void }>,
) {
	const treeSpots: Array<{ x: number; z: number; gold: boolean; s: number }> =
		[];

	// Dense grove around 清湖, 五月花广场, 体育场 & main campus avenues
	const clusters: Array<[number, number, number, number, boolean]> = [
		// [cx, cz, radius, count, isGinkgo]
		[-15.0, 5.4, 5.2, 28, false], // 清湖环湖松柳
		[20.3, -5.5, 4.2, 22, true], // 五月花广场金银杏
		[-18.0, -3.2, 4.5, 22, true], // 鼎新南广场银杏林
		[12.0, -4.5, 4.5, 20, false], // 逸夫—中心图书馆绿地
		[-8.5, 6.0, 4.8, 22, true], // 敬信—清湖银杏大道
		[4.0, -1.5, 4.5, 18, false], // 校园中轴绿地
		[24.5, -6.0, 4.2, 18, false], // 晏湖与东荣绿带
		[-10.0, -7.0, 5.0, 20, false], // 体育场北侧松林
	];

	let seed = 1337;
	const rand = () => {
		seed = (seed * 16807) % 2147483647;
		return (seed - 1) / 2147483646;
	};

	const avoid = Object.values(landmarks);
	for (const [cx, cz, rad, count, gold] of clusters) {
		for (let i = 0; i < count; i++) {
			const a = rand() * Math.PI * 2;
			const r = 1.6 + rand() * rad;
			const x = cx + Math.cos(a) * r;
			const z = cz + Math.sin(a) * r;
			// Keep clear of exact landmark centers
			let tooClose = false;
			for (const lm of avoid) {
				if (Math.hypot(x - lm.x, z - lm.z) < 2.2) {
					tooClose = true;
					break;
				}
			}
			if (tooClose) continue;
			treeSpots.push({
				x,
				z,
				gold: gold && rand() > 0.35,
				s: 0.72 + rand() * 0.55,
			});
		}
	}

	const pines = treeSpots.filter((t) => !t.gold);
	const ginkgos = treeSpots.filter((t) => t.gold);
	const dummy = new THREE.Object3D();

	if (pines.length > 0) {
		const pineGeo = new THREE.ConeGeometry(0.28, 0.92, 7);
		pineGeo.translate(0, 0.48, 0);
		const pineMat = new THREE.MeshStandardMaterial({
			color: "#1b4d47",
			roughness: 0.85,
		});
		const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, pines.length);
		pineMesh.castShadow = true;
		pines.forEach((t, idx) => {
			dummy.position.set(t.x, 0.04, t.z);
			dummy.scale.setScalar(t.s);
			dummy.rotation.y = idx * 1.1;
			dummy.updateMatrix();
			pineMesh.setMatrixAt(idx, dummy.matrix);
		});
		root.add(pineMesh);
		disposables.push(pineGeo, pineMat);
	}

	if (ginkgos.length > 0) {
		const gGeo = new THREE.DodecahedronGeometry(0.32, 0);
		gGeo.translate(0, 0.52, 0);
		const gMat = new THREE.MeshStandardMaterial({
			color: "#d99d34",
			emissive: "#8a5612",
			emissiveIntensity: 0.18,
			roughness: 0.72,
		});
		const gMesh = new THREE.InstancedMesh(gGeo, gMat, ginkgos.length);
		gMesh.castShadow = true;
		ginkgos.forEach((t, idx) => {
			dummy.position.set(t.x, 0.04, t.z);
			dummy.scale.setScalar(t.s);
			dummy.rotation.y = idx * 0.9;
			dummy.updateMatrix();
			gMesh.setMatrixAt(idx, dummy.matrix);
		});
		root.add(gMesh);
		disposables.push(gGeo, gMat);
	}
}
