type Point = [number, number];

type CampusBuilding = {
	n?: string;
	k: "hero" | "dorm" | "campus";
	h: number;
	p: Point[];
	i?: Point[][];
};

type CampusMapData = {
	campus: Point[];
	buildings: CampusBuilding[];
	waters: Array<{ n: string; p: Point[]; c: Point }>;
	pitches: Array<{ n?: string; m: number; p: Point[]; c: Point }>;
	roads: Array<{ m: number; p: Point[] }>;
	landmarks: Record<string, { x: number; z: number; h: number }>;
};

type OfficialAnchor = {
	x0: number;
	y0: number;
	aliases: string[];
};

/**
 * Anchor points copied from the public JLU campus map's gadget XML.
 * The official site uses a raster 3D map, so these anchors are the stable
 * building labels we can use without importing its visual layer or changing
 * the report's Three.js presentation.
 */
const OFFICIAL_ANCHORS: OfficialAnchor[] = [
	{ x0: 29672, y0: 86534, aliases: ["唐敖庆楼"] },
	{ x0: 28856, y0: 85692, aliases: ["唐敖庆楼D区"] },
	{ x0: 30464, y0: 86828, aliases: ["唐敖庆楼C区"] },
	{ x0: 29659, y0: 84943, aliases: ["物理楼"] },
	{ x0: 31812, y0: 86442, aliases: ["生命科学楼"] },
	{ x0: 28158, y0: 87752, aliases: ["东荣大厦"] },
	{ x0: 27176, y0: 87676, aliases: ["第三教学楼"] },
	{ x0: 24356, y0: 87028, aliases: ["王湘浩楼"] },
	{ x0: 25574, y0: 84049, aliases: ["逸夫图书馆"] },
	{ x0: 27164, y0: 84980, aliases: ["逸夫教学楼"] },
	{ x0: 24135, y0: 85238, aliases: ["法学楼"] },
	{ x0: 24635, y0: 84710, aliases: ["吕振羽楼"] },
	{ x0: 23256, y0: 86676, aliases: ["匡亚明楼"] },
	{ x0: 22464, y0: 85324, aliases: ["前卫体育馆"] },
	{ x0: 26432, y0: 84674, aliases: ["萃文楼"] },
	{ x0: 21352, y0: 84696, aliases: ["日新楼"] },
	{ x0: 21208, y0: 83328, aliases: ["体育场看台"] },
	{ x0: 16444, y0: 82024, aliases: ["宋治平体育馆"] },
	{ x0: 17812, y0: 82930, aliases: ["清湖"] },
	{ x0: 31608, y0: 88064, aliases: ["晏湖"] },
	{ x0: 28476, y0: 86684, aliases: ["五月花广场"] },
	{ x0: 29766, y0: 89028, aliases: ["伍卓群楼", "伍卓群楼（数学楼）"] },
	{ x0: 17026, y0: 83438, aliases: ["敬信楼", "敬信教学楼"] },
	{
		x0: 17550,
		y0: 80792,
		aliases: ["李四光楼", "李四光楼（教学）", "李四光楼（实验）"],
	},
	{ x0: 19845, y0: 79687, aliases: ["鼎新楼"] },
	{ x0: 27640, y0: 87346, aliases: ["图书馆", "中心图书馆"] },
	{ x0: 21882, y0: 83652, aliases: ["体育场", "吉林大学体育场"] },
	{
		x0: 17922,
		y0: 79738,
		aliases: ["超硬实验综合楼", "大型压机高压实验室"],
	},
	{ x0: 28482, y0: 84434, aliases: ["麦氏实验室", "麦克德米尔德实验室"] },
	{ x0: 32544, y0: 87330, aliases: ["无机超分子楼", "无机－超分子楼"] },
	{ x0: 23436, y0: 84274, aliases: ["鹏程餐厅", "鹏程餐厅（四餐厅）"] },
	{ x0: 22492, y0: 84716, aliases: ["校友之家"] },
];

// Least squares fit from the current scene coordinates to the official map
// anchors. It is intentionally a small correction around the existing layout.
const OFFICIAL_TO_SCENE = {
	x: [0.00177055488, 0.00372727904, -353.721483],
	z: [-0.00220220289, 0.00291929316, -195.696007],
} as const;

const MISSING_BUILDINGS: Array<{
	name: string;
	anchor: string;
	width: number;
	depth: number;
	height: number;
}> = [
	{
		name: "超硬实验综合楼",
		anchor: "超硬实验综合楼",
		width: 1.55,
		depth: 1.05,
		height: 1.05,
	},
	{
		name: "麦氏实验室",
		anchor: "麦氏实验室",
		width: 1.25,
		depth: 0.85,
		height: 0.9,
	},
	{
		name: "无机超分子楼",
		anchor: "无机超分子楼",
		width: 1.45,
		depth: 0.9,
		height: 1.0,
	},
	{
		name: "鹏程餐厅",
		anchor: "鹏程餐厅",
		width: 1.35,
		depth: 0.9,
		height: 0.85,
	},
	{ name: "校友之家", anchor: "校友之家", width: 1.2, depth: 0.8, height: 0.8 },
];

function scenePoint(anchor: OfficialAnchor): Point {
	const { x, z } = OFFICIAL_TO_SCENE;
	return [
		x[0] * anchor.x0 + x[1] * anchor.y0 + x[2],
		z[0] * anchor.x0 + z[1] * anchor.y0 + z[2],
	];
}

function centroid(points: Point[]): Point {
	let x = 0;
	let z = 0;
	for (const [px, pz] of points) {
		x += px;
		z += pz;
	}
	return [x / points.length, z / points.length];
}

function translate(points: Point[], dx: number, dz: number): Point[] {
	return points.map(([x, z]) => [x + dx, z + dz]);
}

function translateBuilding(building: CampusBuilding, dx: number, dz: number) {
	building.p = translate(building.p, dx, dz);
	if (building.i)
		building.i = building.i.map((hole) => translate(hole, dx, dz));
}

function rectangle(
	cx: number,
	cz: number,
	width: number,
	depth: number,
): Point[] {
	const hw = width / 2;
	const hd = depth / 2;
	return [
		[cx - hw, cz - hd],
		[cx + hw, cz - hd],
		[cx + hw, cz + hd],
		[cx - hw, cz + hd],
		[cx - hw, cz - hd],
	];
}

function findAnchor(name: string): OfficialAnchor | undefined {
	return OFFICIAL_ANCHORS.find((anchor) => anchor.aliases.includes(name));
}

function hasBuildingForAnchor(
	buildings: CampusBuilding[],
	anchor: OfficialAnchor,
): boolean {
	return buildings.some(
		(building) => building.n && anchor.aliases.includes(building.n),
	);
}

function boundedDelta(
	fromX: number,
	fromZ: number,
	toX: number,
	toZ: number,
): Point {
	const dx = toX - fromX;
	const dz = toZ - fromZ;
	const length = Math.hypot(dx, dz);
	const factor = length > 1.75 ? 1.75 / length : 1;
	return [dx * factor, dz * factor];
}

/** Apply official map control points while leaving the scene presentation intact. */
export function applyOfficialCampusCalibration(
	data: CampusMapData,
): CampusMapData {
	const moved = new Set<string>();

	for (const building of data.buildings) {
		if (!building.n || moved.has(building.n)) continue;
		const anchor = findAnchor(building.n);
		if (!anchor || building.p.length < 3) continue;
		const [cx, cz] = centroid(building.p);
		const [targetX, targetZ] = scenePoint(anchor);
		// Keep the correction local when an official label points to a complex
		// rather than the exact footprint centroid.
		const [correctionX, correctionZ] = boundedDelta(cx, cz, targetX, targetZ);
		translateBuilding(building, correctionX, correctionZ);
		moved.add(building.n);

		const landmark = data.landmarks[building.n];
		if (landmark) {
			landmark.x += correctionX;
			landmark.z += correctionZ;
		}
	}

	for (const item of MISSING_BUILDINGS) {
		const anchor = findAnchor(item.anchor);
		if (!anchor) continue;
		if (hasBuildingForAnchor(data.buildings, anchor)) continue;
		const [x, z] = scenePoint(anchor);
		data.buildings.push({
			n: item.name,
			k: "campus",
			h: item.height,
			p: rectangle(x, z, item.width, item.depth),
		});
	}

	// Lakes, plazas and the stadium do not have a corresponding building
	// polygon, but their visible markers should use the same official anchors.
	for (const [name, landmark] of Object.entries(data.landmarks)) {
		if (moved.has(name)) continue;
		const anchor = findAnchor(name);
		if (!anchor) continue;
		const [targetX, targetZ] = scenePoint(anchor);
		const [correctionX, correctionZ] = boundedDelta(
			landmark.x,
			landmark.z,
			targetX,
			targetZ,
		);
		landmark.x += correctionX;
		landmark.z += correctionZ;

		if (name === "清湖" || name === "晏湖") {
			for (const water of data.waters) {
				if (water.n !== name) continue;
				water.p = translate(water.p, correctionX, correctionZ);
				water.c = [water.c[0] + correctionX, water.c[1] + correctionZ];
			}
		}
		if (name === "吉林大学体育场") {
			for (const pitch of data.pitches) {
				if (pitch.n !== name) continue;
				pitch.p = translate(pitch.p, correctionX, correctionZ);
				pitch.c = [pitch.c[0] + correctionX, pitch.c[1] + correctionZ];
			}
		}
	}

	return data;
}
