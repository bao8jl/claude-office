export const C = {
	ink: "#3a2f3d", cream: "#fff6e9", paper: "#fbead2", wallLow: "#c98f6b", wood: "#b9794f", woodLight: "#dba878", woodDark: "#7d4d36",
	clay: "#d97757", coral: "#ef8f6e", mustard: "#eeb24c", leaf: "#7fae6b", leafDark: "#4f8455", teal: "#4f9d9a", sky: "#8fc7e0", plum: "#6a4c6b", rose: "#e58a96",
	steel: "#9aa3ad", dark: "#2f2a36", white: "#ffffff", alert: "#ff7a3d", good: "#6fbf73", bad: "#e2574c",
	// Văn phòng 2026: bê tông sáng, gỗ sồi, khung thép đen, vải thô
	concrete: "#cbc7be", stone: "#a8a59d", oak: "#dcb68a", oakDark: "#b88a5e", black: "#2f3036", indigo: "#35568a", linen: "#ebe3d6", plaster: "#f3eadc", sage: "#a8b99c", forest: "#4f7f78",
};
/** Mỗi dự án một màu, theo tên nên giữ nguyên giữa các lần mở. */
export const PROJECTS = ["#d97757", "#4f9d9a", "#eeb24c", "#8a78c9", "#7fae6b", "#e58a96", "#5b8fd1", "#b9794f"];
export function hash(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
}
export const projectColor = (name: string) => PROJECTS[hash(name.toLowerCase()) % PROJECTS.length];
