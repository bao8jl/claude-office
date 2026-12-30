export const C = {
	ink: "#3a2f3d", cream: "#fff6e9", paper: "#fbead2", wall: "#f3dfc6", wallLow: "#c98f6b", wood: "#b9794f", woodLight: "#dba878", woodDark: "#7d4d36",
	clay: "#d97757", coral: "#ef8f6e", mustard: "#eeb24c", leaf: "#7fae6b", leafDark: "#4f8455", teal: "#4f9d9a", sky: "#8fc7e0", plum: "#6a4c6b", rose: "#e58a96",
	steel: "#9aa3ad", dark: "#2f2a36", white: "#ffffff", alert: "#ff7a3d", good: "#6fbf73", bad: "#e2574c",
	// Nhà phố cổ: tường vôi vàng, vôi xanh, ngói, giấy đỏ, chàm, tre, cói
	ochre: "#f3cd80", lime: "#c3dccb", tile: "#ad563c", red: "#c43a2f", indigo: "#35568a", bamboo: "#dcb677", straw: "#ecd8a6",
};
/** Mỗi dự án một màu, theo tên nên giữ nguyên giữa các lần mở. */
export const PROJECTS = ["#d97757", "#4f9d9a", "#eeb24c", "#8a78c9", "#7fae6b", "#e58a96", "#5b8fd1", "#b9794f"];
export function hash(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
}
export const projectColor = (name: string) => PROJECTS[hash(name.toLowerCase()) % PROJECTS.length];
