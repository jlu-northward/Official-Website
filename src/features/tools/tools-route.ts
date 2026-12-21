export type ToolsTab = "navigation" | "gpa" | "classrooms";
export type ClassroomMode = "rooms" | "courses";

export interface ToolsRoute {
	tab: ToolsTab;
	classroomMode?: ClassroomMode;
	scrollToWorkspace: boolean;
}

export function resolveToolsHash(hash: string): ToolsRoute {
	switch (hash) {
		case "#gpa":
			return { tab: "gpa", scrollToWorkspace: true };
		case "#classrooms":
			return {
				tab: "classrooms",
				classroomMode: "rooms",
				scrollToWorkspace: true,
			};
		case "#courses":
			return {
				tab: "classrooms",
				classroomMode: "courses",
				scrollToWorkspace: true,
			};
		case "#navigation":
			return { tab: "navigation", scrollToWorkspace: true };
		default:
			return { tab: "navigation", scrollToWorkspace: false };
	}
}

export function toolsHashFor(
	tab: ToolsTab,
	classroomMode: ClassroomMode = "rooms",
): string {
	if (tab === "gpa") return "#gpa";
	if (tab === "classrooms") {
		return classroomMode === "courses" ? "#courses" : "#classrooms";
	}
	return "";
}
