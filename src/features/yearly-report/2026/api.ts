import { webRequest } from "../../web-api";
import type { UserProfile, YearlyReportResponse } from "./data-2026";

export function getMyYearlyReport(year: number) {
	return webRequest<YearlyReportResponse>(`yearly-report/${year}/me`);
}

export function getMyProfile() {
	return webRequest<UserProfile>("users/me");
}
