export interface ClubEnvelope<T> {
	success: boolean;
	code?: number;
	message?: string;
	data: T;
}

export interface ClubPage<T> {
	records: T[];
	current: number;
	pages: number;
	total: number;
	size: number;
}

export interface Club {
	clubId: number;
	name: string;
	description: string;
	logoUrl: string | null;
	profileBackgroundUrl: string | null;
	ownerUid: number;
	ownerNickname: string;
	ownerAvatar: string | null;
	memberCount: number;
	status: string | number;
}

export interface ClubUpload {
	objectKey: string;
	url: string | null;
}
