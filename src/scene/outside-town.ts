// Phố đứng yên quanh văn phòng, kiểu thành phố 2026: nhà phố mới, cà phê mặt kính, cửa hàng tiện lợi, trà sữa, đường metro trên cao, bến xe buýt điện, bãi sạc, công viên nhỏ.
import * as THREE from "three";
import { DOOR } from "../sim/layout.ts";
import { dice } from "./furniture-kit.ts";
import { BEND, G, Kit, mix, PAVED, POND, Softs, TURN, type Color } from "./outside-kit.ts";
import { BUS_STOP, METRO, parkedCar, scooter, signalAt } from "./outside-traffic.ts";
import { ALLEY, BENCHES, BREAD, CAFE, PARKED, TEA, TEA_CART } from "./outside-walk.ts";
import { C } from "./palette.ts";

const WARM = "#ffd9a0", LED = "#fff3dc", WHITE = mix(C.white, C.cream, 0.5), IRON = mix(C.ink, C.steel, 0.2), CONCRETE = mix(C.steel, C.paper, 0.5), OAK = C.woodLight, GLASS = mix(C.ink, C.sky, 0.34), PALE = mix(C.sky, C.cream, 0.45);
const WALLS = [WHITE, mix(C.steel, C.cream, 0.6), mix(C.woodLight, C.cream, 0.62), mix(C.clay, C.cream, 0.42), mix(C.leaf, C.cream, 0.66), mix(C.sky, C.cream, 0.62), mix(C.steel, C.ink, 0.25), mix(C.mustard, C.cream, 0.7)];
/** Biển hiệu trong tấm ảnh chung: chữ, nền, màu chữ. */
export const SIGNS: [string, string, string][] = [
	["TIỆN LỢI 24 GIỜ", "#1f8a86", "#fff6e9"], ["Cà phê Nắng", "#3a2f3d", "#ffd08a"], ["TRÀ SỮA MÂY", "#e58a96", "#ffffff"], ["Giặt sấy Nhanh", "#5b8fd1", "#ffffff"],
	["PHÒNG GYM", "#2f2a36", "#ff7a3d"], ["Nhà thuốc An", "#4f8455", "#ffffff"], ["Bánh mì Nóng", "#ef8f6e", "#fff6e9"], ["TÓC ĐẸP", "#6a4c6b", "#ffe1b0"],
	["PHỞ SỚM", "#c43a2f", "#fff1d0"], ["Xe buýt điện", "#2f9b8a", "#ffffff"], ["TRẠM SẠC", "#2f7d5c", "#eafff0"], ["Hoa Tươi", "#fff6e9", "#c4576a"],
];
/** Mặt chữ của các biển, gom vào một lưới riêng vì dùng ảnh. */
export class Boards {
	pos: number[] = []; uv: number[] = [];
	/** Biển số `n`, tâm ở (x, y), mặt ngoài ở `z` theo hệ của món đang dựng. */
	add(k: Kit, n: number, x: number, y: number, z: number, w: number, h: number) {
		const u = (n % 2) / 2, v = 1 - ((n >> 1) + 1) / 6, p = new THREE.Vector3();
		for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { this.pos.push(...p.set(x + (a - 0.5) * w, y + (b - 0.5) * h, z).applyMatrix4(k.frame).toArray()); this.uv.push(u + a / 2, v + b / 6); }
	}
	geometry() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
}
/** Nóc tường trước của từng nhà ở hai dãy gần, cho mèo đi dạo: từ, tới, cao. */
export const ROOFS: { north: [number, number, number][]; west: [number, number, number][] } = { north: [], west: [] };

function bush(k: Kit, r: () => number, x: number, y: number, z: number, s: number, color: Color = C.leaf, flower?: Color) {
	const big = s > 0.3, n = big ? 4 : 2;
	k.sway = 0.02;
	for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), d = i ? s * 0.8 : 0; k.ball(s * (i ? 0.62 : 0.85), mix(color, C.leafDark, r() * 0.45), x + Math.cos(a) * d, y + s * (i ? 0.38 : 0.6), z + Math.sin(a) * d, 0.85, big && !i); }
	if (flower) for (let i = 0; i < (big ? 6 : 3); i++) { const a = i * 2.4, d = s * 1.05 * Math.sqrt((i + 0.5) / 6); k.ball(0.07 + s * 0.06, flower, x + Math.cos(a) * d, y + s * 1.42 - d * 0.55, z + Math.sin(a) * d, 0.8, false); }
	k.sway = 0;
}
/** Hàng cây bụi trong bồn dài: `w` dọc x. */
function hedge(k: Kit, r: () => number, x: number, y: number, z: number, w: number, s: number, flower?: Color) {
	k.sway = 0.018;
	const n = Math.max(2, Math.round(w / (s * 1.35)));
	for (let i = 0; i < n; i++) { const u = x + (i / (n - 1) - 0.5) * (w - s * 1.5); k.ball(s, mix(C.leaf, C.leafDark, r() * 0.8), u, y + s * 0.45, z, 0.85, false); if (flower && i % 2) k.ball(s * 0.32, flower, u, y + s * 1.15, z + s * 0.45, 1, false); }
	k.sway = 0;
}
function planter(k: Kit, r: () => number, x: number, z: number, w: number, d: number, flower?: Color) { k.box(w, 0.34, d, CONCRETE, x, 0, z).box(w - 0.08, 0.02, d - 0.08, mix(C.woodDark, C.ink, 0.3), x, 0.33, z); hedge(k, r, x, 0.34, z, w - 0.1, Math.min(0.24, d * 0.55), flower); }

type Shop = "store" | "cafe" | "boba" | "shop" | "gate";
interface House { w: number; ups: number; style: number; shop: Shop; sign?: number; wall: Color; near: boolean; seed: number }
const F = 2.9, U = 2.3, IN = 2.6, DEEP = 8;
/** Nhà phố nhìn từ mặt tiền: mặt tiền ở z = 0, quay về +z. */
function house(k: Kit, boards: Boards, { w, ups, style, shop, sign, wall, near, seed }: House) {
	const r = dice(seed), H = F + U * ups, open = near && shop !== "gate", trim = style === 1 ? OAK : WHITE, dark = mix(wall, C.ink, 0.12);
	k.tag(`house${seed}`);
	k.box(w, H - F, DEEP, wall, 0, F, -DEEP / 2);
	if (open) {
		k.box(w, F, DEEP - IN, wall, 0, 0, -(DEEP + IN) / 2);
		// Đèn trong tiệm hắt lên sàn và vách; tiệm mở suốt đêm thì không tắt theo giờ khuya
		k.glow = shop === "store" ? -0.7 : 0.42; k.box(w - 0.3, 0.06, IN, shop === "cafe" ? mix(OAK, C.wood, 0.3) : mix(C.cream, C.steel, 0.25), 0, 0, -IN / 2);
		for (const s of [1, -1]) k.box(0.16, F, IN, wall, s * (w / 2 - 0.08), 0, -IN / 2);
		k.glow = 0;
		inside(k, shop, w, r, seed);
	} else {
		k.box(w, F, DEEP, wall, 0, 0, -DEEP / 2);
		// Cửa cuốn, có cửa nhỏ bên cạnh
		k.box(w * 0.6, 2.1, 0.05, mix(C.steel, C.cream, 0.55), -w * 0.12, 0.06, 0.02).box(w * 0.18, 2.1, 0.05, mix(OAK, C.woodDark, 0.4), w * 0.33, 0.06, 0.02);
		if (near) for (let i = 1; i < 7; i++) k.box(w * 0.6, 0.025, 0.02, C.steel, -w * 0.12, 0.06 + i * 0.3, 0.05);
	}
	// Biển hiệu và dải đèn LED hắt xuống
	if (sign !== undefined) {
		const [, back, ink] = SIGNS[sign], bw = Math.min(w - 0.5, 3.6), bh = bw / 6.4;
		k.box(w - 0.12, bh + 0.16, 0.14, back, 0, F - 0.36, 0.07); boards.add(k, sign, 0, F - 0.28 + bh / 2, 0.146, bw, bh);
		k.glow = -1.5; k.box(w - 0.2, 0.045, 0.05, ink, 0, F - 0.42, 0.1); k.glow = 0;
	} else k.box(w, 0.16, 0.5, trim, 0, F - 0.2, 0.25);
	for (let f = 0; f < ups; f++) {
		const y = F + f * U + (sign !== undefined && !f ? 0.34 : 0.1), h = F + (f + 1) * U - y - 0.35, n = Math.max(2, Math.round(w / 1.15));
		const span = style === 1 ? w * 0.5 : w - 0.5, mid = style === 1 ? w * 0.2 : 0;
		// Kính từng ô: đêm xuống chỗ sáng chỗ tắt
		for (let i = 0, m = style === 1 ? Math.ceil(n / 2) : n; i < m; i++) { const on = r(); k.glow = on < 0.3 ? 0 : on * 0.85; k.box(span / m - 0.06, h, 0.05, near ? GLASS : mix(GLASS, wall, 0.25), mid + ((i + 0.5) / m - 0.5) * span, y, 0.01); k.glow = 0; }
		if (!near) { k.box(w, 0.14, 0.3, trim, 0, y - 0.14, 0.15); continue; }
		if (style === 1) { for (let i = 0; i < 8; i++) k.box(0.07, h + 0.2, 0.12, i % 3 ? OAK : mix(OAK, C.wood, 0.35), -w * 0.46 + i * w * 0.057, y - 0.05, 0.07); }
		const plain = sign !== undefined && !f;
		if (style === 3 && !plain) { for (const s of [1, -1]) k.box(0.14, h + 0.3, 0.5, WHITE, s * (w / 2 - 0.12), y - 0.1, 0.25); k.box(w - 0.38, 0.14, 0.5, WHITE, 0, y + h + 0.06, 0.25); }
		// Tầng ngay trên biển hiệu không có ban công, để biển không bị che
		const deep = plain ? 0.2 : style === 0 ? 0.35 : 0.8, bw = style === 3 ? w - 0.38 : w - 0.1;
		k.box(bw, 0.14, deep, style === 3 ? WHITE : trim, 0, y - 0.16, deep / 2);
		if (plain) continue;
		if (style === 2) { k.box(bw, 0.3, 0.26, dark, 0, y - 0.02, deep - 0.13); hedge(k, r, 0, y + 0.24, deep - 0.1, bw - 0.1, 0.2, f % 2 ? C.rose : undefined); }
		else if (style !== 0) {
			// Lan can kính
			k.box(bw, 0.5, 0.03, PALE, 0, y + 0.02, deep - 0.05).box(bw, 0.05, 0.06, IRON, 0, y + 0.52, deep - 0.05);
			if (r() < 0.8) { const x = (r() - 0.5) * (w - 1.6); k.cyl(0.15, 0.11, 0.26, mix(CONCRETE, C.clay, 0.4), x, y - 0.02, 0.45, 7); bush(k, r, x, y + 0.22, 0.45, 0.24, C.leaf, r() < 0.5 ? C.coral : undefined); }
		}
		if (f && r() < 0.6) k.box(0.62, 0.4, 0.24, mix(C.cream, C.steel, 0.25), w * 0.3, y + h - 0.32, style === 3 ? 0.13 : 0.14).cyl(0.14, 0.14, 0.02, IRON, w * 0.3 - 0.08, y + h - 0.12, style === 3 ? 0.25 : 0.26, 8, Math.PI / 2);
	}
	// Mái bằng: tường thấp quanh mái, pin mặt trời, giàn cây
	k.box(w, 0.5, 0.16, trim, 0, H, -0.08).box(0.14, 0.5, DEEP - 0.16, wall, w / 2 - 0.07, H, -DEEP / 2 - 0.08).box(0.14, 0.5, DEEP - 0.16, wall, 0.07 - w / 2, H, -DEEP / 2 - 0.08).box(w - 0.28, 0.06, DEEP - 0.2, mix(CONCRETE, C.clay, 0.12), 0, H, -DEEP / 2 - 0.06);
	if (!near) return;
	const top = r();
	if (top < 0.42) for (let i = 0; i < Math.floor(w / 1.15); i++) k.box(1.0, 0.05, 1.5, mix(C.indigo, C.ink, 0.35), (i - (Math.floor(w / 1.15) - 1) / 2) * 1.1, H + 0.5, -2.6, 0, 0.32).box(0.05, 0.6, 0.05, IRON, (i - (Math.floor(w / 1.15) - 1) / 2) * 1.1, H + 0.06, -3.1);
	else if (top < 0.75) { for (const [x, z] of [[-1, -1], [1, -1], [-1, -3], [1, -3]]) k.box(0.1, 1.7, 0.1, OAK, x * w * 0.32, H + 0.06, z); for (let i = 0; i < 6; i++) k.box(w * 0.7, 0.07, 0.12, OAK, 0, H + 1.76, -0.9 - i * 0.44); bush(k, r, -w * 0.2, H + 0.06, -2, 0.42, C.leaf, C.rose); }
	else { k.box(w * 0.5, 1.5, 2.4, mix(wall, C.cream, 0.4), w * 0.1, H + 0.06, -4.6).box(w * 0.6, 0.1, 2.8, WHITE, w * 0.1, H + 1.56, -4.5).cyl(0.4, 0.4, 0.9, mix(C.steel, C.cream, 0.4), -w * 0.33, H + 0.06, -4.4, 10); }
}
/** Bên trong tiệm nhìn qua mặt kính mở. */
function inside(k: Kit, shop: Shop, w: number, r: () => number, seed: number) {
	const back = -IN + 0.03, light = shop === "store" ? -0.85 : 0.7;
	k.glow = light; k.box(w - 0.34, F - 0.32, 0.05, shop === "cafe" ? mix(C.wood, WARM, 0.3) : shop === "boba" ? mix(C.rose, C.cream, 0.6) : mix(C.cream, C.sky, 0.2), 0, 0.06, back); k.glow = 0;
	// Khung kính mảnh
	const n = Math.max(3, Math.round(w / 1.3)), door = 0;
	for (let i = 0; i <= n; i++) if (shop !== "boba") k.box(0.05, F - 0.42, 0.06, IRON, -w / 2 + 0.18 + ((w - 0.36) * i) / n, 0, -0.04);
	if (shop !== "boba") for (let i = 0; i < n; i++) if (i !== door) k.box((w - 0.36) / n - 0.05, 0.12, 0.06, IRON, -w / 2 + 0.18 + ((w - 0.36) * (i + 0.5)) / n, 0, -0.04);
	const goods = [C.coral, C.mustard, C.teal, C.leaf, C.rose, C.sky, C.cream];
	if (shop === "store") {
		for (const z of [-1.95, -1.05]) { k.box(w - 1.9, 1.15, 0.3, WHITE, 0.45, 0.06, z); k.glow = -0.45; for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) k.box((w - 2.1) / 9 - 0.04, 0.24, 0.06, goods[Math.floor(r() * 7)], 0.45 + ((i + 0.5) / 9 - 0.5) * (w - 2), 0.16 + row * 0.36, z + 0.17); k.glow = 0; }
		k.box(0.5, 0.85, 1.3, mix(C.teal, C.cream, 0.2), -w / 2 + 0.75, 0.06, -1.85);
	} else if (shop === "cafe") {
		const at = (x: number, z: number) => [x - (CAFE.x + CAFE.w / 2), z - CAFE.z];
		const [bx, bz] = at(CAFE.x + 2.76, CAFE.z - 0.36);
		k.box(3.6, 0.05, 0.34, OAK, bx, 0.56, bz); for (const s of [1, -1]) k.box(0.05, 0.56, 0.28, IRON, bx + s * 1.7, 0, bz);
		for (let i = 0; i < 4; i++) {
			const x = bx - 1.26 + i * 0.84; k.cyl(0.15, 0.15, 0.05, OAK, x, 0.35, bz - 0.46, 8).cyl(0.03, 0.03, 0.35, IRON, x, 0, bz - 0.46, 5);
			if (i !== 1) k.box(0.3, 0.02, 0.2, C.steel, x, 0.61, bz - 0.02).box(0.3, 0.2, 0.02, mix(C.steel, C.cream, 0.4), x, 0.62, bz + 0.1, 0, 0.2).ball(0.03, C.clay, x, 0.73, bz + 0.135, 1, false); else k.cyl(0.05, 0.04, 0.12, C.cream, x + 0.1, 0.61, bz, 7);
		}
		const [cx, cz] = at(CAFE.x + CAFE.w - 1.35, CAFE.z - 2.15);
		k.box(0.36, 0.8, 0.72, mix(OAK, C.cream, 0.3), cx, 0.06, cz).box(0.4, 0.05, 0.76, WHITE, cx, 0.86, cz).box(0.26, 0.28, 0.34, C.steel, cx, 0.91, cz - 0.12);
		k.glow = 1.02; for (let i = 0; i < 3; i++) k.ball(0.11, WARM, -1.4 + i * 1.2, F - 0.75, -1, 1, false); k.glow = 0;
		for (let i = 0; i < 2; i++) k.box(1.9, 0.05, 0.2, OAK, -1.1, 1.15 + i * 0.45, back + 0.13);
		for (let i = 0; i < 8; i++) k.box(0.14, 0.2, 0.12, goods[i % 7], -1.9 + (i % 4) * 0.5, 1.2 + (i >> 2) * 0.45, back + 0.13);
	} else if (shop === "boba") {
		k.box(w - 0.4, 0.95, 0.5, mix(C.rose, C.cream, 0.35), 0, 0.06, -0.55).box(w - 0.3, 0.06, 0.6, WHITE, 0, 1.01, -0.55);
		k.glow = -1; for (let i = 0; i < 3; i++) k.box(0.8, 0.5, 0.04, [C.cream, C.mustard, C.sky][i], (i - 1) * 1, 1.75, back + 0.06); k.glow = 0;
		for (let i = 0; i < 4; i++) k.cyl(0.07, 0.05, 0.2, [C.woodLight, C.rose, C.leaf, C.mustard][i], -1 + i * 0.3, 1.07, -0.5, 7);
	} else for (let i = 0; i < 4; i++) { const h = 0.5 + r() * 0.7; k.box(w * 0.15, h, 0.4, goods[(seed + i) % 7], w * (-0.18 + i * 0.17), 0.06, -1.5); }
}

/** `x, z` là gốc cây. Phượng đỏ cam, bằng lăng tím, bàng Đài Loan tán xếp tầng. */
function tree(k: Kit, x: number, z: number, kind: "phuong" | "banglang" | "bang", s: number, seed: number, tall = 3.1, fine = tall > 4) {
	const r = dice(seed), h = tall * s, bark = mix(C.woodDark, C.steel, 0.35);
	k.at(x, G, z).tag("pit").box(0.62, 0.03, 0.62, mix(C.steel, C.ink, 0.3), 0, 0.005, 0);
	k.tag(`trunk${x},${z}`);
	k.cyl(0.1 * s, 0.15 * s, h, bark, 0, 0, 0, 7);
	k.tag(`crown${x},${z}`);
	for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); k.bar([0, h * 0.8, 0], [Math.cos(a) * 1.1 * s, h + 0.6 * s, Math.sin(a) * 1.1 * s], 0.11 * s, bark); }
	k.sway = 0.05;
	const green = kind === "bang" ? C.leafDark : mix(C.leaf, C.leafDark, 0.35), bloom = kind === "phuong" ? mix(C.bad, C.coral, 0.4) : mix(C.plum, C.rose, 0.42);
	const leaf = (y: number, R: number, b: number, n: number, flat: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.7; k.ball(b * (0.85 + r() * 0.3), mix(green, C.mustard, r() * 0.16), Math.cos(a) * R, y + (r() - 0.5) * 0.35, Math.sin(a) * R, flat, fine); } };
	if (kind === "bang") { leaf(h * 0.95, 1.2 * s, 0.9 * s, 5, 0.42); leaf(h + 0.95 * s, 0.8 * s, 0.8 * s, 4, 0.45); leaf(h + 1.75 * s, 0.1, 0.75 * s, 1, 0.55); }
	else { leaf(h + 0.35 * s, 1.2 * s, 0.95 * s, 5, 0.62); leaf(h + 1.05 * s, 0.6 * s, 1.0 * s, 3, 0.7); for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 1.8 * s; k.ball((0.26 + r() * 0.2) * s, mix(bloom, C.mustard, r() * 0.2), Math.cos(a) * d, h + (1.95 - (d / s) * 0.55) * s, Math.sin(a) * d, 0.7, false); } }
	k.sway = 0;
}
/** Ghế nhựa thấp vỉa hè. */
function stool(k: Kit, x: number, z: number, color: Color) { k.cyl(0.15, 0.17, 0.05, color, x, 0.25, z, 8); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.045, 0.26, 0.045, color, x + a * 0.11, 0, z + b * 0.11); }
function table(k: Kit, x: number, z: number, color: Color) {
	k.box(0.62, 0.05, 0.62, color, x, 0.4, z); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.05, 0.4, 0.05, color, x + a * 0.25, 0, z + b * 0.25);
	k.cyl(0.05, 0.04, 0.12, mix(C.mustard, C.wood, 0.3), x + 0.12, 0.45, z - 0.1, 6).cyl(0.05, 0.04, 0.12, C.cream, x - 0.14, 0.45, z + 0.08, 6).cyl(0.08, 0.06, 0.05, C.leaf, x + 0.02, 0.45, z + 0.17, 7);
}
/** Dù vuông một chân, viền thẳng. */
function parasol(k: Kit, x: number, z: number, h: number, r: number, color: Color) {
	k.cyl(0.035, 0.035, h, IRON, x, 0, z, 6).cyl(0.26, 0.3, 0.08, CONCRETE, x, 0, z, 8);
	k.sway = 0.012;
	const a = new THREE.BufferGeometry(); a.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.32, 0, -1, 0, 1, 1, 0, 1], 3)); a.computeVertexNormals();
	for (let i = 0; i < 4; i++) k.put(a, i % 2 ? color : mix(color, C.cream, 0.14), x, h - 0.18, z, r, 1, r, 0, (i * Math.PI) / 2).box(r * 2, 0.14, 0.02, mix(color, C.cream, 0.3), x + Math.sin((i * Math.PI) / 2) * (r - 0.01), h - 0.32, z + Math.cos((i * Math.PI) / 2) * (r - 0.01), (i * Math.PI) / 2);
	k.sway = 0;
}
function bench(k: Kit) { k.box(1.8, 0.07, 0.5, OAK, 0, 0.29, 0); for (const s of [1, -1]) k.box(0.1, 0.29, 0.44, CONCRETE, s * 0.7, 0, 0); }
/** Hình tia của Claude, nằm trong mặt phẳng đứng. */
function spark(k: Kit, x: number, y: number, z: number, r: number, color: Color) { for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, l = r * (i % 2 ? 0.8 : 1); k.bar([x, y, z], [x + Math.cos(a) * l, y + Math.sin(a) * l, z], r * 0.17, color); } }
function lamp(k: Kit, soft: Softs, x: number, z: number, ry: number) {
	const X = x + Math.sin(ry) * 1.75, Z = z + Math.cos(ry) * 1.75;
	k.at(x, G, z, ry).tag(`lamp${x},${z}`);
	k.cyl(0.05, 0.1, 5.6, IRON, 0, 0, 0, 7).cyl(0.17, 0.19, 0.22, IRON, 0, 0, 0, 7).box(0.34, 0.5, 0.04, C.teal, 0.2, 3.3, 0.02);
	k.tag(`arm${x},${z}`); k.bar([0, 5.5, 0], [0, 5.85, 1.3], 0.07, IRON).box(0.26, 0.06, 0.85, IRON, 0, 5.85, 1.7);
	k.glow = 1.7; k.box(0.18, 0.03, 0.7, LED, 0, 5.82, 1.7); k.glow = 0;
	soft.pool(X, Z, 5, LED, 0.55).halo(X, G + 5.8, Z, 1.2, LED, 0.5);
}

/** Phần cố định: hai dãy nhà, metro, cây, cột đèn, bến xe, bãi sạc, ao. */
export function buildFixed(k: Kit, soft: Softs, boards: Boards) {
	const r = dice(77), front = -13;
	ROOFS.north.length = ROOFS.west.length = 0;
	const row = (north: boolean, from: number, to: number, seed: number, shops: Partial<House>[] = []) => {
		for (let u = from, i = 0; u < to - 0.5; i++, seed++) {
			const d = dice(seed + 500), left = to - u, set = shops[i], w = set?.w ?? (left < 6 ? left : 3.7 + d() * 1.4), near = u < 27 && u > -9, c = u + w / 2, ups = set?.ups ?? (d() < 0.3 ? 3 : 2);
			north ? k.at(c, G, front) : k.at(front, G, c, Math.PI / 2);
			house(k, boards, { ups, style: Math.floor(d() * 4), shop: d() < 0.6 ? "shop" : "gate", wall: WALLS[seed % WALLS.length], near, seed, ...set, w: w - 0.06 });
			if (near) { const l: [number, number, number] = [c - w / 2 + 0.65, c + w / 2 - 0.65, G + F + U * ups + 0.5]; if (north) ROOFS.north.push(l); else ROOFS.west.unshift([l[1], l[0], l[2]]); }
			u += w;
		}
	};
	const a0 = ALLEY.north - 1.1, a1 = ALLEY.north + 1.1, b0 = ALLEY.west - 1.1, b1 = ALLEY.west + 1.1;
	row(true, -12.2, a0, 3);
	row(true, a1, 27, 20, [{ w: CAFE.x + CAFE.w + 0.2 - a1, ups: 2, style: 2, shop: "cafe", sign: 1, wall: mix(C.steel, C.ink, 0.25) }, { w: 4.2, ups: 3, style: 3, shop: "boba", sign: 2, wall: WHITE }, { w: 5, ups: 2, style: 1, shop: "shop", sign: 3, wall: mix(C.sky, C.cream, 0.62) }, { w: 5, ups: 3, style: 0, shop: "shop", sign: 5, wall: WHITE }]);
	row(true, 27, 62, 30);
	row(false, -12.2, METRO.z - 2.1, 41); row(false, METRO.z + 2.1, 2.4, 45, [{ w: 4, ups: 2, style: 3, shop: "shop", sign: 7, wall: mix(C.clay, C.cream, 0.42) }, { w: 3.5, ups: 2, style: 1, shop: "gate", wall: WHITE }]);
	row(false, 2.4, b0, 50, [{ w: 5.8, ups: 2, style: 0, shop: "store", sign: 0, wall: WHITE }, { w: 4.6, ups: 3, style: 2, shop: "shop", sign: 4, wall: mix(C.steel, C.ink, 0.25) }, { w: b0 - 12.8, ups: 2, style: 1, shop: "shop", sign: 11, wall: mix(C.leaf, C.cream, 0.66) }]);
	row(false, b1, 72, 60, [{ w: 4.4, ups: 2, style: 3, shop: "shop", sign: 8, wall: mix(C.mustard, C.cream, 0.7) }]);
	soft.pool(front + 1.1, 5.3, 2.6, LED, 0.55);
	soft.shade(24, front + 0.35, 46, 1.4, 0.4).shade(front + 0.35, 28, 1.4, 48, 0.4);
	// Góc phố: khối tường nối hai dãy nhà
	k.at(0, G, 0).tag("corner").box(4.6, F + U * 2 + 0.5, 4.6, WALLS[1], -12.24 - 2.3, 0, -12.24 - 2.3);
	// Trong hai con hẻm: máy lạnh, chậu cây, đèn nhỏ. Người đi khuất sau góc nhà nên không cần dựng sâu hơn
	for (const north of [true, false]) {
		north ? k.at(ALLEY.north, G, front) : k.at(front, G, ALLEY.west, Math.PI / 2);
		k.tag(`alley${north}`);
		for (let i = 0; i < 2; i++) k.box(0.3, 0.42, 0.66, mix(C.cream, C.steel, 0.25), -0.9, 2.1 + i * 1.5, -1.2 - i * 1.4);
		for (let i = 0; i < 2; i++) { k.cyl(0.13, 0.1, 0.3, CONCRETE, -0.84, 0, -0.5 - i * 0.7, 7); bush(k, r, -0.84, 0.28, -0.5 - i * 0.7, 0.15, C.leaf, i % 2 ? C.rose : undefined); }
		k.glow = 1.2; k.box(0.12, 0.2, 0.12, LED, -0.98, 2.6, -0.6); k.glow = 0;
		north ? soft.pool(ALLEY.north, front - 0.8, 2, LED, 0.4) : soft.pool(front - 0.8, ALLEY.west, 2, LED, 0.4);
	}
	// Chung cư và cao ốc phía xa, đêm lên đèn từng tầng; chừa lối cho đường tàu
	const tower = (x: number, z: number, w: number, d: number, h: number, wall: Color, i: number) => {
		k.at(x, G, z).tag(`tower${i}`).box(w, h, d, wall, 0, 0, 0).box(w * 0.5, 1.4, d * 0.5, mix(wall, C.cream, 0.4), 0, h, 0);
		for (let y = 2.6; y < h - 1.5; y += 1.9) { k.glow = r() < 0.25 ? 0 : 0.25 + r() * 0.6; k.box(w - 0.7, 1, 0.06, GLASS, 0, y, d / 2 + 0.03); k.glow = r() < 0.25 ? 0 : 0.25 + r() * 0.6; k.box(0.06, 1, d - 0.7, GLASS, w / 2 + 0.03, y, 0); k.glow = 0; }
	};
	[[-22, -27, 15], [-12, -29, 22], [-2, -28, 13], [9, -30, 19], [20, -28, 25], [31, -30, 16], [43, -28, 21], [55, -30, 14]].forEach(([x, z, h], i) => tower(x, z, 7.4, 6.4, h, WALLS[i % 6], i));
	[[-28, -16, 18], [-30, 4, 21], [-28, 15.5, 13], [-30, 27, 24], [-28, 39, 16], [-30, 52, 20]].forEach(([x, z, h], i) => tower(x, z, 6.4, 7.4, h, WALLS[(i + 3) % 6], i + 10));

	// Đường metro trên cao: trụ giữa đường, dầm hộp, lan can và đèn dọc cầu
	for (const x of METRO.piers) {
		k.at(x, G, METRO.z).tag(`pier${x}`).cyl(0.36, 0.42, METRO.y - G - 1.25, CONCRETE, 0, 0, 0, 10).box(0.86, 0.5, 2.1, CONCRETE, 0, METRO.y - G - 1.3, 0).cyl(0.52, 0.52, 0.36, mix(CONCRETE, C.steel, 0.35), 0, 0, 0, 10);
		soft.shade(x, METRO.z, 0.9, 0.9, 0.5);
	}
	k.at(6, 0, METRO.z).tag("deck").box(136, 0.7, 1.5, mix(CONCRETE, C.cream, 0.2), 0, METRO.y - 0.8, 0).box(136, 0.14, 2.7, mix(CONCRETE, C.cream, 0.35), 0, METRO.y - 0.1, 0);
	for (const s of [1, -1]) k.box(136, 0.42, 0.1, WHITE, 0, METRO.y + 0.04, s * 1.3).box(136, 0.05, 0.07, C.steel, 0, METRO.y + 0.04, s * 0.42);
	k.glow = -0.9; k.box(136, 0.05, 0.03, mix(C.teal, C.sky, 0.4), 0, METRO.y + 0.1, 1.365); k.glow = 0;
	soft.shade(20, METRO.z, 60, 1.7, 0.42, G + 0.035);

	// Bậc thềm trước cửa ra vào; bậc trên thấp hơn phiến đá ngạch cửa (room.ts) 2 cm, bằng nhau thì hai mặt nhấp nháy
	k.at(0, G, DOOR.z).tag("steps");
	for (let i = 0; i < 3; i++) k.box(1.6 + i * 0.2, 0.72 - i * 0.24, 2.5 + i * 0.4, mix(C.paper, C.steel, 0.25 + i * 0.08), -0.32 - i * 0.01 - (1.6 + i * 0.2) / 2, 0, 0);
	// Bó vỉa hai bên đường
	const curb = mix(C.cream, C.steel, 0.45);
	k.at(0, G, 0).tag("curb");
	for (const s of [3.06, -3.06]) {
		const R = TURN + s;
		k.box(78, 0.13, 0.2, curb, BEND + 39, 0, BEND - R).box(0.2, 0.13, 88, curb, BEND - R, 0, BEND + 44);
		for (let i = 0; i < 10; i++) { const p = (j: number) => [BEND - Math.sin((j / 10) * (Math.PI / 2)) * R, 0.065, BEND - Math.cos((j / 10) * (Math.PI / 2)) * R]; k.bar(p(i), p(i + 1), 0.16, curb); }
	}
	// Cây: bốn cây sát phòng cao để tán nhô sau tường
	const T: [number, number, "phuong" | "banglang" | "bang", number][] = [
		[-3.7, 1.6, "bang", 0.9], [-3.7, 12.6, "phuong", 0.95], [4.4, -3.7, "banglang", 0.92], [15.8, -3.7, "phuong", 0.92],
		[-0.6, -10.8, "bang", 0.62], [27.5, -10.8, "banglang", 0.62], [33.5, -10.8, "phuong", 0.62], [45, -10.8, "bang", 0.62], [57, -10.8, "phuong", 0.62], [-10.8, 14.6, "banglang", 0.62], [-10.8, 28, "phuong", 0.62], [-10.8, 41, "bang", 0.62], [-10.8, 54, "banglang", 0.62],
		[45.5, 11.5, "banglang", 1.05], [47, -0.2, "phuong", 1], [33, 25, "bang", 1], [42, 34, "phuong", 1.1], [55, 24, "bang", 1.2], [31, 42, "banglang", 1], [50, 48, "phuong", 1.1],
	];
	// Cây sát lòng đường tán gọn (0,62) để nóc xe không quét vào, thân vẫn cao 2,5; cao hơn nữa thì chạm dây điện
	T.forEach(([x, z, kind, s], i) => { tree(k, x, z, kind, s, i + 9, i < 4 ? 4.5 : x === -10.8 || z === -10.8 ? 2.5 / s : 3.1, i < 4); soft.shade(x, z, 2.4 * s, 2.4 * s, 0.42); });
	// Đèn đường LED
	const lamps: [number, number, number][] = [[-10.55, 60, Math.PI / 2], [-10.55, 47, Math.PI / 2], [-10.55, 35, Math.PI / 2], [-10.55, 22, Math.PI / 2], [-10.55, 11.6, Math.PI / 2], [-10.55, 0.4, Math.PI / 2], [-8.45, -8.45, Math.PI / 4], [2.4, -10.55, 0], [10.6, -10.55, 0], [24.4, -10.55, 0], [38, -10.55, 0], [50, -10.55, 0], [62, -10.55, 0]];
	for (const [x, z, ry] of lamps) lamp(k, soft, x, z, ry);
	// Hai sợi cáp giữa các cột, chỗ chim đậu
	k.at(0, 0, 0);
	WIRES.length = 0;
	for (let i = 1; i < lamps.length; i++) for (const y of [5.05, 4.8]) {
		const [p, q] = [lamps[i - 1], lamps[i]], at = (t: number): [number, number, number] => [p[0] + (q[0] - p[0]) * t, G + y - 0.5 * 4 * t * (1 - t), p[1] + (q[1] - p[1]) * t];
		k.tag(`cable${i},${y}`);
		for (let j = 0; j < 7; j++) k.bar(at(j / 7), at((j + 1) / 7), 0.03, IRON);
		if (y > 5 && Math.max(p[0], p[1], q[0], q[1]) < 26) for (const t of [2.5 / 7, 3.5 / 7, 4.5 / 7]) { const a = at(Math.floor(t * 7) / 7), b = at(Math.ceil(t * 7) / 7); for (const m of [0.25, 0.75]) WIRES.push([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m + 0.02, a[2] + (b[2] - a[2]) * m]); }
	}
	// Đèn tín hiệu ở hai vạch sang đường
	for (const c of [0, 1]) for (const s of [1, -1]) {
		const [x, z, yaw] = signalAt(c, s);
		k.at(x, G, z, yaw).tag(`signal${c}${s}`).cyl(0.05, 0.07, 3.6, IRON, 0, 0, 0, 7).box(0.26, 0.86, 0.16, C.dark, 0, 2.74, 0.02);
		k.at(x + (c ? 0 : -s * 0.16), G, z + (c ? -s * 0.16 : 0)).box(c ? 0.24 : 0.16, 0.34, c ? 0.16 : 0.24, C.dark, 0, 2.03, 0);
	}
	// Bến xe buýt điện: mái kính, bảng đèn
	k.at(BUS_STOP.x, G, BUS_STOP.z).tag("shelter");
	for (const s of [1, -1]) k.box(0.08, 2.3, 0.08, IRON, s * 1.75, 0, -0.02);
	k.box(3.9, 0.08, 1.1, WHITE, 0, 2.3, 0.1).box(3.7, 0.4, 0.08, C.teal, 0, 2.38, 0.6); boards.add(k, 9, 0, 2.58, 0.646, 2.2, 0.36);
	k.glow = -1.3; k.box(0.06, 1.5, 0.7, mix(C.mustard, C.cream, 0.3), -1.78, 0.5, -0.4); k.glow = 1.3; k.box(3.2, 0.03, 0.06, LED, 0, 2.27, 0.2); k.glow = 0;
	soft.pool(BUS_STOP.x, BUS_STOP.z - 0.3, 2.6, LED, 0.42).shade(BUS_STOP.x, BUS_STOP.z, 2.1, 0.8, 0.35);

	// Xe tay ga của tài xế và mấy chiếc đỗ gọn sát nhà
	const park = (x: number, z: number, ry: number, i: number) => { k.at(x, G, z, ry).tag(`bike${x},${z}`); k.dyes = [mix([C.steel, C.coral, C.sky, C.cream, C.teal, C.ink][i % 6], C.cream, 0.15), C.white]; scooter(k); soft.shade(x, z, Math.abs(Math.sin(ry)) > 0.7 ? 1.1 : 0.55, Math.abs(Math.sin(ry)) > 0.7 ? 0.55 : 1.1, 0.45); };
	PARKED.forEach((p, i) => park(p.x, p.z, p.yaw, i * 3));
	park(17.7, -3.4, -Math.PI / 2, 1); park(-10.75, 19.9, 0, 2); park(-10.75, 25, Math.PI, 4); park(30, -10.8, Math.PI / 2, 1);
	// Bồn cây dọc mép đường, đặt đúng chỗ nhìn thấy giữa khung cửa sổ (camera nhìn chéo 45 độ)
	const strip = (x: number, z: number, long: number, north: boolean, f?: Color) => { north ? k.at(x, G, z) : k.at(x, G, z, Math.PI / 2); k.tag(`strip${x},${z}`); planter(k, r, 0, 0, long, 0.36, f); };
	strip(-0.9, -3.82, 2.6, true, C.coral); strip(6.9, -3.82, 2.2, true, C.mustard); strip(12.6, -3.82, 2.6, true, C.rose); strip(-3.86, -0.4, 2.4, false, C.mustard); strip(-3.86, 4.2, 2.2, false, C.rose);
	for (let i = 0; i < 9; i++) strip(-3.86, 16.4 + i * 4.3, 2.6, false, [C.coral, C.mustard, C.rose][i % 3]);

	// Xe bánh mì đời nay: tủ kính inox, mái che, đèn LED
	k.at(BREAD.x, G, BREAD.z).tag("bread");
	k.box(1.7, 0.7, 0.7, mix(C.coral, C.clay, 0.3), 0, 0.2, 0).box(1.76, 0.05, 0.76, C.steel, 0, 0.9, 0);
	for (const s of [1, -1]) { k.cyl(0.2, 0.2, 0.1, C.dark, s * 0.6, 0.2, 0.35, 10, Math.PI / 2).box(0.05, 1.05, 0.05, C.steel, s * 0.8, 0.95, -0.3).box(0.05, 1.05, 0.05, C.steel, s * 0.8, 0.95, 0.3); }
	k.glow = 0.95; k.box(1.0, 0.34, 0.5, mix(C.sky, C.cream, 0.6), -0.2, 0.95, 0.03); k.glow = 0; k.box(1.04, 0.04, 0.54, C.steel, -0.2, 1.29, 0.03);
	for (let i = 0; i < 6; i++) k.ball(0.075, mix(C.mustard, C.wood, 0.3), -0.58 + i * 0.15, 1.38, 0.03, 0.9, false, 2.6);
	k.box(1.95, 0.08, 1.1, WHITE, 0, 2.0, 0.05).box(1.95, 0.36, 0.06, mix(C.coral, C.clay, 0.2), 0, 1.98, 0.62); boards.add(k, 6, 0, 2.16, 0.655, 1.85, 0.3);
	soft.shade(BREAD.x, BREAD.z, 1.3, 0.8, 0.45).pool(BREAD.x, BREAD.z + 0.9, 2.8, WARM, 0.5);

	// Bãi sạc xe điện: hai ô, một xe đang cắm
	k.at(33.4, G, 0.4).tag("lot").box(6.2, PAVED, 4.3, mix(C.steel, C.ink, 0.35), 0, 0, -0.15);
	for (const x of [-3, 0, 3]) k.box(0.1, 0.006, 4, WHITE, x, PAVED, -0.1);
	for (const x of [-1.5, 1.5]) { k.at(33.4 + x, G, -1.5).tag(`charger${x}`).box(0.34, 1.33, 0.24, WHITE, 0, PAVED, 0).box(0.36, 0.12, 0.26, C.good, 0, 1.35, 0); k.glow = -1.5; k.box(0.2, 0.3, 0.02, mix(C.good, C.white, 0.3), 0, 0.9, 0.13); k.glow = 0; }
	k.at(33.4, G, -1.75).tag("lotsign").box(0.07, 2.4, 0.07, IRON, 0, 0, 0).box(2.1, 0.42, 0.1, C.leafDark, 0, 2.3, 0); boards.add(k, 10, 0, 2.51, 0.056, 2, 0.33);
	k.at(31.9, G + PAVED, 0.7).tag("ev1"); k.dyes = [mix(C.teal, C.cream, 0.25), C.white]; parkedCar(k); k.at(34.9, G + PAVED, 0.7, Math.PI).tag("ev2"); k.dyes = [mix(C.white, C.cream, 0.3), C.white]; parkedCar(k);
	soft.shade(31.9, 0.7, 1.3, 2.4, 0.5).shade(34.9, 0.7, 1.3, 2.4, 0.5).pool(33.4, -0.8, 3, "#c9ffe0", 0.35);

	// Ao nhỏ trong công viên: đá quanh bờ, lá súng, đèn nổi ban đêm
	k.at(POND.x, G, POND.z).tag("pond");
	for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, e = 1.05 - 0.045 * Math.sin(a * 3 + 1), s = 0.3 + r() * 0.18; k.ball(s, mix(C.steel, C.paper, 0.15 + r() * 0.35), Math.cos(a) * POND.rx * e, 0.06, Math.sin(a) * POND.rz * e, 0.55, false); }
	for (let i = 0; i < 13; i++) {
		const a = 2.4 * i, d = 0.62 + (i % 3) * 0.1, x = Math.cos(a) * d * POND.rx, z = Math.sin(a) * d * POND.rz, s = 0.22 + r() * 0.2;
		k.sway = 0.025; k.cyl(s, s, 0.03, mix(C.leaf, C.leafDark, r()), x, 0.03, z, 8);
		if (i % 3 === 0) k.ball(0.15, i % 2 ? C.rose : C.cream, x, 0.15, z, 0.8, false).ball(0.07, C.mustard, x, 0.25, z, 1, false);
	}
	k.sway = 0;
	for (const [x, z] of [[-4.6, 1.6], [-2.2, -3.1], [2.6, 3.0], [4.9, -1.2]]) { k.glow = -1.2; k.ball(0.17, LED, x, 0.1, z); k.glow = 0; soft.pool(POND.x + x, POND.z + z, 1.4, LED, 0.4); }
	for (const b of BENCHES) if (!b.front) { k.at(b.x, G, b.z).tag("bench"); bench(k); soft.shade(b.x, b.z, 1.2, 0.6); }

	// Công viên phía đông: lối đá, bụi thấp, đèn cỏ
	for (let i = 1; i < 5; i++) k.at(25.7 + i * 0.86, G, 12.05 + i * 0.52, -0.54).tag(`slab${i}`).box(0.6, PAVED, 0.9, CONCRETE, 0, 0, 0);
	k.at(53, G, 15.7).tag("path").box(43, PAVED, 1.5, CONCRETE, 0, 0, 0);
	const bushes: [number, number, number, Color?][] = [[28.2, 3.4, 0.5, C.rose], [28, 10.8, 0.45], [42.8, 5, 0.6], [43.4, 9.4, 0.5, C.mustard], [28.6, 16.8, 0.5, C.coral], [38.5, 18, 0.6], [46, 20, 0.7, C.rose], [30, 21, 0.45], [36, 30, 0.7, C.mustard], [29.5, 34, 0.5], [44, 27, 0.7], [52, 12, 0.7], [57, 3, 0.8], [38, 40, 0.7]];
	for (const [x, z, s, f] of bushes) { k.at(x, G, z).tag(`bush${x},${z}`); bush(k, r, 0, 0, 0, s, C.leaf, f); soft.shade(x, z, s * 2, s * 1.7, 0.4); }
	for (const [x, z] of [[26.6, 14.2], [31, 17.2], [39.6, 17.4]]) { k.at(x, G, z).tag(`glim${x}`).cyl(0.05, 0.05, 0.5, IRON, 0, 0, 0, 6); k.glow = 1.6; k.cyl(0.07, 0.07, 0.12, LED, 0, 0.5, 0, 6); k.glow = 0; soft.pool(x, z, 1.8, LED, 0.4); }
}
/** Chỗ chim đậu trên cáp. */
export const WIRES: [number, number, number][] = [];

/** Phần trước phòng: gốc toạ độ là mép nam của phòng, dời theo số dãy bàn. Thấp để không che ai. */
export function buildFront(k: Kit, soft: Softs) {
	const r = dice(5), at = (name: string, x: number, z: number, ry = 0) => k.at(x, G, z, ry).tag(name);
	// Trà đá vỉa hè: dù, bàn ghế nhựa, xe nước
	TEA.forEach((t, i) => {
		at(`table${i}`, t.x, t.z); table(k, 0, 0, i ? C.sky : C.coral);
		for (const [a, b] of i ? [[-0.74, 0], [0, -0.7], [0, 0.7], [0.74, 0]] : [[0.72, 0], [0, -0.7], [0, 0.7]]) { k.tag(`stool${i}${a}${b}`); stool(k, a, b, i ? C.coral : C.sky); }
		soft.shade(t.x, t.z, 1.4, 1.4, 0.4);
	});
	at("parasol0", -1.35, 5.6); parasol(k, 0, 0, 2.5, 1.3, C.teal); at("parasol1", 4.2, 5.2); parasol(k, 0, 0, 2.4, 1.2, C.clay);
	at("teacart", TEA_CART.x, TEA_CART.z); k.box(1.4, 0.66, 0.56, mix(C.teal, C.cream, 0.25), 0, 0.12, 0).box(1.46, 0.05, 0.62, C.steel, 0, 0.78, 0); k.glow = 0.7; k.box(0.6, 0.32, 0.4, mix(C.sky, C.cream, 0.6), -0.3, 0.83, 0.02); k.glow = 0;
	k.cyl(0.12, 0.12, 0.34, mix(C.mustard, C.clay, 0.3), 0.25, 0.83, 0.02, 9).cyl(0.13, 0.13, 0.04, C.cream, 0.25, 1.17, 0.02, 9).cyl(0.05, 0.04, 0.13, C.cream, 0.52, 0.83, 0.1, 6).cyl(0.05, 0.04, 0.13, C.leaf, 0.58, 0.83, -0.08, 6);
	for (const s of [1, -1]) k.cyl(0.15, 0.15, 0.07, C.dark, s * 0.48, 0.15, 0.3, 9, Math.PI / 2);
	soft.shade(TEA_CART.x, TEA_CART.z, 1.1, 0.6, 0.45).pool(-0.6, 5, 3.4, WARM, 0.42).pool(3.4, 5.8, 2.6, WARM, 0.3);
	// Dây bóng đèn LED giữa ba cột
	const posts: [number, number][] = [[-2.15, 8.6], [1.55, 9.1], [5.7, 8.2]];
	posts.forEach(([x, z], i) => { at(`post${i}`, x, z).cyl(0.035, 0.045, 2.7, IRON, 0, 0, 0, 6); });
	at("string", 0, 0);
	for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) {
		const p = (t: number) => [posts[i][0] + (posts[i + 1][0] - posts[i][0]) * t, 2.66 - 0.42 * 4 * t * (1 - t), posts[i][1] + (posts[i + 1][1] - posts[i][1]) * t], a = p(j / 8), b = p((j + 1) / 8);
		k.bar(a, b, 0.02, IRON);
		if (j) { k.glow = 1.7; k.ball(0.065, LED, a[0], a[1] - 0.09, a[2], 1.2, false); k.glow = 0; if (j % 2) soft.halo(a[0], G + a[1] - 0.09, a[2], 0.55, WARM, 0.35); }
	}
	// Sân cỏ trước phòng: ghế đá, xà tập, cầu trượt, bụi hoa
	for (const b of BENCHES) if (b.front) { at("bench", b.x, b.z); bench(k); soft.shade(b.x, b.z, 1.2, 0.6); }
	at("bars", 17.6, 4.6); for (const s of [1, -1]) k.box(0.07, 1.75, 0.07, C.mustard, s * 0.8, 0, 0).box(0.07, 1.1, 0.07, C.teal, s * 0.8, 0, 0.9); k.box(1.67, 0.05, 0.05, C.steel, 0, 1.7, 0).box(1.67, 0.05, 0.05, C.steel, 0, 1.05, 0.9);
	at("slide", 20.6, 8.4, 0.5); k.box(0.9, 0.08, 0.9, C.mustard, 0, 1.0, -0.9); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.08, 1.9, 0.08, C.teal, a * 0.42, 0, -0.9 + b * 0.42);
	k.roof(1.2, 0.45, 1.2, C.coral, 0, 1.88, -0.9).box(0.66, 0.05, 1.75, C.coral, 0, 0.52, 0.32, 0, 0.6); for (const s of [1, -1]) k.box(0.05, 0.16, 1.75, C.mustard, s * 0.34, 0.52, 0.32, 0, 0.6);
	for (let i = 0; i < 4; i++) k.box(0.5, 0.05, 0.08, C.steel, 0, 0.2 + i * 0.23, -1.38);
	soft.shade(20.6, 8.4, 1.3, 1.8, 0.4).shade(17.6, 5, 1.1, 0.8, 0.3);
	for (const [x, z, f] of [[15.3, 4.3, C.rose], [22.8, 4.6, C.coral], [9.8, 12.4, C.rose], [6.6, 10.8, undefined], [2.4, 12, C.mustard], [21.5, 16.5, C.rose], [13, 17, undefined], [6, 20, C.coral]] as const) { at(`bush${x}`, x, z); bush(k, r, 0, 0, 0, 0.36 + r() * 0.18, C.leaf, f); soft.shade(x, z, 0.9, 0.75, 0.4); }
	for (let i = 1; i < 5; i++) { at(`slab${i}`, 9.25, 2.9 + i * 0.95).box(0.9, PAVED, 0.55, CONCRETE, 0, 0, 0, i % 2 ? 0.06 : -0.05); }
	for (const [x, z] of [[8.2, 5.2], [15.6, 6.6], [18.4, 11.6]]) { at(`glim${x}`, x, z).cyl(0.05, 0.05, 0.5, IRON, 0, 0, 0, 6); k.glow = 1.6; k.cyl(0.07, 0.07, 0.12, LED, 0, 0.5, 0, 6); k.glow = 0; soft.pool(x, z, 2, LED, 0.42); }
	for (const [x, z, kind, s] of [[2, 17, "banglang", 1], [16.5, 23, "phuong", 1.05], [7, 32, "bang", 1.1]] as const) { tree(k, x, z, kind, s, x + 60, 3.1, true); soft.shade(x, z, 2.4 * s, 2.4 * s, 0.42); }
}
/** Diều hình tia có đuôi, gốc toạ độ ở tâm diều, mặt quay về +z. */
export function buildKite(k: Kit) {
	spark(k, 0, 0, 0, 0.85, C.clay); k.ball(0.2, C.cream, 0, 0, 0.05, 1, false);
	k.sway = 0.14;
	for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box(0.13, 0.36, 0.03, i % 2 ? C.cream : C.clay, s * (0.3 + i * 0.05), -1.1 - i * 0.36, 0, 0, 0, s * 0.12);
	k.sway = 0;
}
