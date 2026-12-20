// 仅由 import.meta.env.DEV 分支加载，用于不连接后端服务的本地预览。
import type { Club, ClubPage } from "./types";

export function createClubsPreviewTransport() {
	let nextId = 100;
	let clubs: Club[] = [
		{
			clubId: 1,
			name: "吉林大学开放原子开源社",
			description:
				"一起做校园好产品、办 Hackathon、交流全栈与 AI 工程实践，用代码点亮吉大校园生活。",
			logoUrl: "/partners/open-atom.jpg",
			profileBackgroundUrl: "/brand/og-cover.png",
			ownerUid: 42,
			ownerNickname: "nohup",
			ownerAvatar: "/avatars/nohup.jpg",
			memberCount: 248,
			status: 1,
		},
		{
			clubId: 2,
			name: "吉境解忧心理互助社",
			description:
				"面向吉大同学的温暖倾诉与成长互助社区，定期开展主题沙龙、读书交流与减压工作坊。",
			logoUrl: "/partners/jijingjieyou.jpg",
			profileBackgroundUrl: "/rating/preview-bakery.webp",
			ownerUid: 18,
			ownerNickname: "林栖",
			ownerAvatar: "/avatars/default.png",
			memberCount: 186,
			status: 1,
		},
		{
			clubId: 3,
			name: "吉大甜品与探店同好会",
			description:
				"每周打卡日新楼、湖畔与桂林路宝藏小店，用真实测评帮你避雷、种草校园周边美食。",
			logoUrl: "/partners/northward.png",
			profileBackgroundUrl: "/rating/preview-apple-dessert.webp",
			ownerUid: 27,
			ownerNickname: "阿哲",
			ownerAvatar: "/avatars/default.png",
			memberCount: 315,
			status: 1,
		},
		{
			clubId: 4,
			name: "北极星吉他与民谣社",
			description:
				"每周五晚日新楼草坪弹唱夜，提供民谣与指弹零基础互助课，还有校园音乐节乐队排练。",
			logoUrl: null,
			profileBackgroundUrl: "/rating/preview-ice-cream.webp",
			ownerUid: 35,
			ownerNickname: "知秋",
			ownerAvatar: "/avatars/default.png",
			memberCount: 164,
			status: 1,
		},
		{
			clubId: 5,
			name: "白山黑水摄影协会",
			description:
				"记录吉大四季光影，定期举办校园扫街、胶片冲扫、后期调色分享与年度校园影展。",
			logoUrl: null,
			profileBackgroundUrl: null,
			ownerUid: 51,
			ownerNickname: "阿远",
			ownerAvatar: "/avatars/default.png",
			memberCount: 209,
			status: 1,
		},
		{
			clubId: 6,
			name: "吉大羽毛球俱乐部",
			description:
				"中心校区体育馆周三、周六固定约球，按水平分组双打，新手老手都能尽兴挥拍。",
			logoUrl: null,
			profileBackgroundUrl: null,
			ownerUid: 64,
			ownerNickname: "小周",
			ownerAvatar: "/avatars/default.png",
			memberCount: 420,
			status: 1,
		},
	];

	return async (
		path: string,
		params: Record<string, unknown> = {},
		method = "GET",
	): Promise<unknown> => {
		if (path === "clubs" && method === "GET") {
			const page = Number(params.page) || 1;
			const size = Number(params.size) || 20;
			const start = (page - 1) * size;
			return {
				records: clubs.slice(start, start + size),
				current: page,
				pages: Math.max(1, Math.ceil(clubs.length / size)),
				total: clubs.length,
				size,
			} satisfies ClubPage<Club>;
		}
		if (path === "clubs" && method === "POST") {
			const created: Club = {
				clubId: nextId++,
				name: String(params.name || "新社团"),
				description: String(params.description || ""),
				memberCount: Number(params.memberCount) || 1,
				logoUrl: (params.logoUrl as string | null) ?? null,
				profileBackgroundUrl:
					(params.profileBackgroundUrl as string | null) ?? null,
				ownerUid: 42,
				ownerNickname: "我",
				ownerAvatar: "/avatars/nohup.jpg",
				status: 1,
			};
			clubs = [created, ...clubs];
			return created;
		}
		if (path === "clubs" && method === "PUT") {
			const id = Number(params.clubId);
			clubs = clubs.map((club) =>
				club.clubId === id
					? {
							...club,
							name: String(params.name ?? club.name),
							description: String(params.description ?? club.description),
							memberCount: Number(params.memberCount ?? club.memberCount),
							logoUrl:
								params.logoUrl !== undefined
									? (params.logoUrl as string | null)
									: club.logoUrl,
							profileBackgroundUrl:
								params.profileBackgroundUrl !== undefined
									? (params.profileBackgroundUrl as string | null)
									: club.profileBackgroundUrl,
						}
					: club,
			);
			return clubs.find((club) => club.clubId === id);
		}
		if (path.startsWith("clubs/delete/") && method === "DELETE") {
			const id = Number(path.split("/").pop());
			clubs = clubs.filter((club) => club.clubId !== id);
			return true;
		}
		if (/^clubs\/\d+$/.test(path)) {
			const id = Number(path.split("/")[1]);
			const found = clubs.find((club) => club.clubId === id);
			if (!found) throw new Error("社团不存在");
			return found;
		}
		throw new Error(`未实现的社团预览接口：${path}`);
	};
}
