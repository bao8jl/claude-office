// Phố đứng yên quanh văn phòng: dãy nhà ống, cây, cột điện, quán cóc, xe phở, ao súng, sân gạch.
import * as THREE from "three";
import { DOOR } from "../sim/layout.ts";
import { dice } from "./furniture-kit.ts";
import { BEND, G, Kit, mix, POND, Softs, type Color } from "./outside-kit.ts";
import { motorbike, sitter } from "./outside-traffic.ts";
import { C } from "./palette.ts";

const WARM = "#ffcb7d", TILE = mix(C.clay, C.woodDark, 0.38), TILE2 = mix(C.clay, C.woodDark, 0.55), TIN = mix(C.steel, C.teal, 0.25), GLASS = mix(C.ink, C.sky, 0.3), IRON = mix(C.ink, C.steel, 0.25);
const WALLS = [mix(C.mustard, C.cream, 0.5), mix(C.cream, C.wall, 0.5), mix(C.coral, C.cream, 0.55), mix(C.sky, C.cream, 0.5), mix(C.mustard, C.wall, 0.35), mix(C.leaf, C.cream, 0.55), mix(C.rose, C.cream, 0.6), mix(C.teal, C.cream, 0.6)];
const SHUTTER = [C.teal, mix(C.teal, C.ink, 0.25), C.wood, mix(C.leafDark, C.teal, 0.4), C.clay];
export const CART = { x: 28.2, z: -2.2 };
/** Em bé thả diều đứng ở bờ ao. */
export const KID = { x: 41.2, z: 13.4 };

/** Ô cửa sổ: đêm xuống chỗ sáng chỗ tắt. */
function pane(k: Kit, r: () => number, w: number, h: number, x: number, y: number, z: number) {
	const on = r();
	k.glow = on < 0.3 ? 0 : on * 0.85;
	k.box(w, h, 0.05, GLASS, x, y, z);
	k.glow = 0;
}
function bush(k: Kit, r: () => number, x: number, y: number, z: number, s: number, color: Color = C.leaf, flower?: Color) {
	const big = s > 0.3, n = big ? 4 : 2;
	k.sway = 0.02;
	for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), d = i ? s * 0.8 : 0; k.ball(s * (i ? 0.62 : 0.85), mix(color, C.leafDark, r() * 0.45), x + Math.cos(a) * d, y + s * (i ? 0.38 : 0.6), z + Math.sin(a) * d, 0.85, big); }
	if (flower) for (let i = 0; i < (big ? 6 : 3); i++) { const a = i * 2.4, d = s * 1.05 * Math.sqrt((i + 0.5) / 6); k.ball(0.07 + s * 0.06, flower, x + Math.cos(a) * d, y + s * 1.42 - d * 0.55, z + Math.sin(a) * d, 0.8, false); }
	k.sway = 0;
}
/** Nhà ống nhìn từ mặt tiền: rộng `w`, mặt tiền ở z = 0, quay về +z. */
function house(k: Kit, w: number, seed: number, near: boolean) {
	const r = dice(seed), wall = WALLS[(seed * 3 + Math.floor(r() * 2)) % WALLS.length], trim = mix(C.cream, wall, 0.25), leaf = SHUTTER[Math.floor(r() * SHUTTER.length)], deep = 8;
	const ups = r() < 0.32 ? 1 : r() < 0.85 ? 2 : 3, F = 2.9, U = 2.35, H = F + U * ups;
	k.box(w, H, deep, wall, 0, 0, -deep / 2);
	// Tầng trệt: cửa tiệm, mái hiên, bảng hiệu trơn
	const shop = r();
	k.glow = shop < 0.62 ? 0.75 : 0; k.box(w * 0.74, 2.1, 0.06, shop < 0.62 ? mix(C.woodDark, WARM, 0.25) : mix(C.steel, C.cream, 0.4), 0, 0.12, 0.02); k.glow = 0;
	if (near) {
		if (shop < 0.62) {
			// Hàng bày trong tiệm
			for (let i = 0; i < 4; i++) k.box(w * 0.14, 0.4 + r() * 0.6, 0.18, WALLS[Math.floor(r() * 8)], w * (-0.27 + i * 0.18), 0.12, 0.14);
			for (const s of [-1, 1]) k.box(w * 0.1, 2.1, 0.12, leaf, s * w * 0.4, 0.12, 0.06);
		} else for (let i = 0; i < 6; i++) k.box(w * 0.74, 0.03, 0.03, C.steel, 0, 0.4 + i * 0.32, 0.07);
		const hue = [C.coral, C.teal, C.mustard, C.leafDark][Math.floor(r() * 4)], n = Math.round(w / 0.5);
		if (r() < 0.75) for (let i = 0; i < n; i++) k.box(w / n, 0.06, 1.5, i % 2 ? mix(hue, C.steel, 0.15) : trim, -w / 2 + (i + 0.5) * (w / n), 2.42, 0.7, 0, 0.28);
		else k.roof(w * 0.98, 0.5, 1.9, TILE, 0, 2.4, 0.3);
		k.box(w * 0.7, 0.42, 0.08, mix(hue, C.ink, 0.12), 0, F - 0.22, 0.05).box(w * 0.36, 0.08, 0.03, C.cream, 0, F - 0.05, 0.1);
	} else k.box(w * 0.95, 0.08, 1.2, TILE, 0, 2.45, 0.5, 0, 0.25);
	for (let f = 0; f < ups; f++) {
		const y = F + f * U, wide = r() < 0.55 && w > 3.6, xs = wide ? [-w * 0.24, w * 0.24] : [0], ww = wide ? 0.85 : 1.25;
		k.box(w + 0.06, 0.12, 0.16, trim, 0, y - 0.02, 0.02);
		const balcony = r() < 0.7;
		for (const x of xs) {
			const y0 = y + (balcony ? 0.14 : 0.6), h = balcony ? 1.85 : 1.25;
			pane(k, r, ww, h, x, y0, 0.02);
			if (!near) continue;
			k.box(ww + 0.18, 0.1, 0.12, trim, x, y0 + h, 0.05).box(0.06, h, 0.05, trim, x, y0, 0.05);
			// Cánh lá sách mở áp vào tường
			for (const s of [-1, 1]) {
				k.box(ww * 0.42, h, 0.07, leaf, x + s * ww * 0.73, y0, 0.05);
				for (let i = 0; i < 3; i++) k.box(ww * 0.32, 0.06, 0.02, mix(leaf, C.ink, 0.28), x + s * ww * 0.73, y0 + h * (0.2 + i * 0.25), 0.09);
			}
		}
		if (balcony) {
			k.box(w * 0.94, 0.12, 0.85, trim, 0, y, 0.42).box(w * 0.94, 0.06, 0.06, IRON, 0, y + 0.86, 0.82);
			if (near) for (let i = 0; i <= 7; i++) k.box(0.04, 0.76, 0.02, IRON, w * (-0.46 + i * 0.131), y + 0.1, 0.82); else k.box(w * 0.94, 0.5, 0.03, IRON, 0, y + 0.2, 0.82);
			if (near) for (let i = 0; i < 2; i++) if (r() < 0.75) {
				const x = w * (r() - 0.5) * 0.7;
				k.cyl(0.16, 0.12, 0.24, C.clay, x, y + 0.12, 0.62, 7);
				bush(k, r, x, y + 0.34, 0.62, 0.24, C.leaf, r() < 0.5 ? [C.rose, C.coral, C.plum][Math.floor(r() * 3)] : undefined);
			}
			// Áo phơi
			if (near && r() < 0.3) { k.sway = 0.03; for (let i = 0; i < 3; i++) k.box(0.4, 0.5, 0.03, [C.white, C.sky, C.rose][i], w * (-0.25 + i * 0.16), y + 1.2, 0.76); k.sway = 0; }
			else if (near && r() < 0.4) k.box(0.62, 0.42, 0.28, mix(C.cream, C.steel, 0.3), w * 0.33, y + 1.45, 0.15);
		}
	}
	const top = r();
	if (top < 0.5) {
		// Mái ngói, sống dọc theo mặt phố
		const h = 1.25;
		k.roof(w + 0.3, h, 4.6, TILE, 0, H, -1.75).box(w + 0.34, 0.14, 0.2, TILE2, 0, H + h - 0.07, -1.75).box(w, 0.1, deep - 4, mix(TILE, C.steel, 0.4), 0, H, -6);
		if (near) for (let i = 0; i <= w / 0.42; i++) k.bar([-w / 2 + i * 0.42, H + 0.04, 0.53], [-w / 2 + i * 0.42, H + h + 0.02, -1.75], 0.09, TILE2);
	} else {
		k.box(w, 0.55, 0.14, trim, 0, H, -0.07).box(0.14, 0.5, deep, wall, w / 2 - 0.07, H, -deep / 2).box(0.14, 0.5, deep, wall, 0.07 - w / 2, H, -deep / 2);
		k.box(w - 0.1, 0.05, deep, mix(C.wallLow, C.steel, 0.5), 0, H, -deep / 2);
		if (top < 0.8) {
			// Bồn nước trên giàn sắt
			const x = w * (r() - 0.5) * 0.3;
			for (const [a, b] of [[-0.6, -2], [0.6, -2], [-0.6, -3], [0.6, -3]]) k.box(0.07, 0.8, 0.07, IRON, x + a, H, b);
			k.box(1.5, 0.06, 1.3, IRON, x, H + 0.78, -2.5).cyl(0.52, 0.52, 1.7, mix(C.steel, C.cream, 0.35), x + 0.85, H + 1.32, -2.5, 12, 0, Math.PI / 2).cyl(0.2, 0.2, 0.12, C.steel, x, H + 1.82, -2.5, 8);
		} else k.box(w * 0.8, 1.7, 3.2, mix(wall, C.cream, 0.4), 0, H, -4.4).box(w * 0.92, 0.08, 4, TIN, 0, H + 1.75, -4.2, 0, 0.12);
		if (near) for (const s of [-0.3, 0.32]) { k.cyl(0.24, 0.18, 0.4, mix(C.clay, C.wood, 0.4), s * w, H + 0.05, -0.75, 8); bush(k, r, s * w, H + 0.5, -0.75, 0.4, C.leaf, r() < 0.4 ? C.rose : undefined); }
	}
}
/** `x, z` là gốc cây. Phượng đỏ cam, bằng lăng tím, bàng tán xếp tầng. */
function tree(k: Kit, x: number, z: number, kind: "phuong" | "banglang" | "bang", s: number, seed: number, tall = 3.1) {
	const r = dice(seed), h = tall * s, bark = mix(C.woodDark, C.steel, 0.35);
	k.at(x, G, z, r() * 6);
	k.cyl(0.13 * s, 0.22 * s, h, bark, 0, 0, 0, 7, 0, 0.05);
	for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(); k.bar([0, h * 0.72, 0], [Math.cos(a) * 1.2 * s, h + 0.7 * s, Math.sin(a) * 1.2 * s], 0.13 * s, bark); }
	k.sway = 0.05;
	const green = kind === "bang" ? C.leafDark : mix(C.leaf, C.leafDark, 0.35), bloom = kind === "phuong" ? mix(C.bad, C.coral, 0.4) : mix(C.plum, C.rose, 0.42);
	// Cây xa phòng đã mờ trong sương: khối thô là đủ
	const fine = x < 30 && z < 20;
	const leaf = (y: number, R: number, b: number, n: number, flat: number) => {
		for (let i = 0; i < n; i++) {
			const a = (i / n) * Math.PI * 2 + r() * 0.7;
			k.ball(b * (0.85 + r() * 0.3), mix(green, C.mustard, r() * 0.16), Math.cos(a) * R, y + (r() - 0.5) * 0.35, Math.sin(a) * R, flat, fine);
		}
	};
	if (kind === "bang") { leaf(h * 0.95, 1.35 * s, 0.95 * s, 6, 0.42); leaf(h + 0.95 * s, 0.85 * s, 0.8 * s, 5, 0.45); leaf(h + 1.75 * s, 0.1, 0.75 * s, 1, 0.55); }
	else {
		leaf(h + 0.35 * s, 1.3 * s, 0.95 * s, 6, 0.62); leaf(h + 1.05 * s, 0.6 * s, 1.0 * s, 3, 0.7);
		for (let i = 0; i < 15; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 1.9 * s; k.ball((0.26 + r() * 0.2) * s, mix(bloom, C.mustard, r() * 0.2), Math.cos(a) * d, h + (1.95 - (d / s) * 0.55) * s, Math.sin(a) * d, 0.7, false); }
	}
	k.sway = 0;
}
function stool(k: Kit, x: number, z: number, color: Color) {
	k.box(0.36, 0.05, 0.36, color, x, 0.36, z);
	for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.05, 0.37, 0.05, color, x + a * 0.14, 0, z + b * 0.14);
}
/** Dù lớn nhiều múi hai màu. */
function parasol(k: Kit, x: number, z: number, h: number, r: number, a: Color, b: Color) {
	k.cyl(0.04, 0.04, h, C.steel, x, 0, z, 6);
	const g = new THREE.BufferGeometry(), n = 10, X = Math.sin(Math.PI / n), Z = Math.cos(Math.PI / n);
	g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.34, 0, -X, 0, Z, X, 0, Z], 3));
	g.computeVertexNormals();
	k.sway = 0.015;
	for (let i = 0; i < n; i++) k.put(g, i % 2 ? a : b, x, h - 0.12, z, r, r, r, 0, (i / n) * Math.PI * 2);
	k.sway = 0;
	k.ball(0.07, C.wood, x, h + r * 0.34 - 0.08, z, 1, false);
}
function table(k: Kit, x: number, z: number, w: number, color: Color) {
	k.box(w, 0.06, 0.6, color, x, 0.5, z);
	for (const s of [-1, 1]) k.box(0.06, 0.5, 0.5, color, x + s * (w / 2 - 0.08), 0, z);
	for (let i = 0; i < 3; i++) k.cyl(0.07, 0.05, 0.14, [C.cream, C.woodDark, C.mustard][i], x + (i - 1) * w * 0.28, 0.56, z + (i % 2 ? 0.12 : -0.1), 6);
}
/** Chum nước thả súng. */
function jar(k: Kit, x: number, z: number, s: number) {
	k.cyl(0.52 * s, 0.34 * s, 0.6 * s, mix(C.wood, C.clay, 0.3), x, 0, z, 12).cyl(0.44 * s, 0.52 * s, 0.14 * s, mix(C.wood, C.clay, 0.1), x, 0.6 * s, z, 12).cyl(0.37 * s, 0.37 * s, 0.02, mix(C.teal, C.ink, 0.4), x, 0.735 * s, z, 12);
	k.cyl(0.15 * s, 0.15 * s, 0.02, C.leaf, x - 0.12 * s, 0.76 * s, z + 0.1 * s, 7).cyl(0.12 * s, 0.12 * s, 0.02, C.leafDark, x + 0.15 * s, 0.765 * s, z - 0.08 * s, 7);
	k.ball(0.08 * s, C.rose, x + 0.02, 0.84 * s, z - 0.04, 1, false).ball(0.05 * s, C.mustard, x + 0.02, 0.91 * s, z - 0.03, 1, false);
}
/** Hình tia của Claude, nằm trong mặt phẳng đứng. */
function spark(k: Kit, x: number, y: number, z: number, r: number, color: Color) {
	for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, l = r * (i % 2 ? 0.8 : 1); k.bar([x, y, z], [x + Math.cos(a) * l, y + Math.sin(a) * l, z], r * 0.17, color); }
}
function lantern(k: Kit, soft: Softs, X: number, Y: number, Z: number, s: number, color: Color) {
	k.glow = -0.9; k.sway = 0.03;
	k.ball(0.26 * s, color, 0, 0, 0, 1.1).cyl(0.13 * s, 0.13 * s, 0.6 * s, C.mustard, 0, -0.3 * s, 0, 8);
	k.glow = 0; k.box(0.05, 0.3 * s, 0.05, C.mustard, 0, -0.58 * s, 0); k.sway = 0;
	soft.halo(X, Y, Z, 1.2 * s, color, 0.4);
}

/** Phần cố định: hai dãy nhà, cây, cột điện, xe phở, ao. */
export function buildFixed(k: Kit, soft: Softs) {
	const r = dice(77), F = 13;
	const row = (from: number, to: number, seed: number, put: (u: number) => void) => {
		for (let u = from; u < to; seed++) {
			const w = 3.7 + dice(seed + 500)() * 1.5;
			put(u + w / 2);
			house(k, w - 0.08, seed, u < 27);
			u += w;
		}
	};
	row(-F, 62, 3, u => k.at(u, G, -F));
	row(-F, 72, 41, u => k.at(-F, G, u, Math.PI / 2));
	soft.shade(24, -F + 0.4, 46, 1.6, 0.5).shade(-F + 0.4, 28, 1.6, 48, 0.5);
	// Mái nhà xa phía sau
	for (let i = 0; i < 24; i++) {
		const north = i < 12, u = -28 + (i % 12) * 7.6, w = 6.8, h = 5 + r() * 4.5;
		k.at(north ? u : -28, G, north ? -28 : u, north ? 0 : Math.PI / 2);
		k.box(w, h, 8, WALLS[Math.floor(r() * 8)], 0, 0, 0).roof(w + 0.5, 1.6, 8.6, i % 3 ? TILE : TIN, 0, h, 0);
	}
	// Bậc thềm trước cửa ra vào
	k.at(0, G, DOOR.z);
	for (let i = 0; i < 3; i++) k.box(1.6 + i * 0.42, 0.72 - i * 0.24, 2.5 + i * 0.5, mix(C.paper, C.steel, 0.25 + i * 0.08), -0.32 - (1.6 + i * 0.42) / 2, 0, 0);

	// Bó vỉa hai bên đường
	const curb = mix(C.cream, C.steel, 0.45);
	for (const s of [3.06, -3.06]) {
		const R = 4 + s;
		k.at(0, G, 0);
		k.box(78, 0.13, 0.2, curb, BEND + 39, 0, BEND - R).box(0.2, 0.13, 88, curb, BEND - R, 0, BEND + 44);
		for (let i = 0; i < 10; i++) { const p = (j: number) => [BEND - Math.sin((j / 10) * (Math.PI / 2)) * R, 0.065, BEND - Math.cos((j / 10) * (Math.PI / 2)) * R]; k.bar(p(i), p(i + 1), 0.16, curb); }
	}

	// Cây: tán nhô sau hai bức tường, gốc khuất
	const T: [number, number, "phuong" | "banglang" | "bang", number][] = [
		[-2.3, 1.2, "bang", 0.95], [-2.3, 12.4, "phuong", 1.02], [5.2, -2.4, "banglang", 0.98], [16.5, -2.4, "phuong", 1], [-11.8, -11.8, "bang", 1.5],
		[26.2, -10.75, "banglang", 0.85], [39, -10.75, "phuong", 0.9], [-10.75, 21.5, "banglang", 0.85], [-10.75, 35, "phuong", 0.95], [-10.75, 48, "bang", 0.95],
		[45.5, 11.5, "banglang", 1.05], [47, -1.5, "phuong", 1.1], [33, 25, "bang", 1], [42, 34, "phuong", 1.1], [55, 24, "bang", 1.2], [31, 42, "banglang", 1], [50, 48, "phuong", 1.1],
	];
	T.forEach(([x, z, kind, s], i) => {
		tree(k, x, z, kind, s, i + 9, i < 4 ? 4.3 : 3.1);
		soft.shade(x - 0.6, z - 0.6, 2.7 * s, 2.7 * s, 0.5);
		if (kind !== "bang") { k.at(x, G, z); for (let j = 0; j < 9; j++) { const a = r() * 6.28, d = 0.7 + r() * 2.2; k.box(0.13, 0.015, 0.13, kind === "phuong" ? C.coral : mix(C.plum, C.rose, 0.5), Math.cos(a) * d, 0.02, Math.sin(a) * d, r() * 3); } }
	});

	// Cột điện: đèn đường xen kẽ, dây chùng nối nhau
	const poles: [number, number, number][] = [[-10.55, 53, Math.PI / 2], [-10.55, 42, Math.PI / 2], [-10.55, 30, Math.PI / 2], [-10.55, 17, Math.PI / 2], [-10.55, 4.5, Math.PI / 2], [-8.65, -8.65, Math.PI / 4], [3.6, -10.55, 0], [15, -10.55, 0], [28.5, -10.55, 0], [42, -10.55, 0], [54, -10.55, 0]];
	const arms = [[-0.55, 6.35], [0, 6.35], [0.55, 6.35], [0.12, 5.7]];
	const hook = (p: [number, number, number], a: number[]) => [p[0] + Math.cos(p[2]) * a[0], G + a[1], p[1] - Math.sin(p[2]) * a[0]];
	poles.forEach((p, i) => {
		k.at(p[0], G, p[1], p[2]);
		k.cyl(0.11, 0.17, 6.7, mix(C.steel, C.paper, 0.35), 0, 0, 0, 8).box(1.35, 0.1, 0.12, C.woodDark, 0, 6.2, 0);
		for (const s of [-0.55, 0, 0.55]) k.cyl(0.06, 0.06, 0.14, C.cream, s, 6.28, 0, 6);
		k.box(0.36, 0.5, 0.26, mix(C.steel, C.ink, 0.25), 0, 4.7, 0.2).torus(0.24, 0.035, IRON, -0.14, 5.5, 0.12, 10);
		if (i % 2 === 0 || i === 5) {
			k.bar([0, 5.2, 0], [0, 5.65, 1.7], 0.07, IRON).box(0.3, 0.1, 0.6, IRON, 0, 5.62, 1.9);
			k.glow = 1.6; k.box(0.24, 0.05, 0.5, C.cream, 0, 5.57, 1.9); k.glow = 0;
			const X = p[0] + Math.sin(p[2]) * 1.9, Z = p[1] + Math.cos(p[2]) * 1.9;
			soft.pool(X, Z, 5.4, WARM, 0.62).halo(X, G + 5.6, Z, 1.5, WARM, 0.55);
		}
		if (!i) return;
		k.at(0, 0, 0);
		const q = poles[i - 1];
		arms.forEach((a, n) => {
			const A = hook(q, [-a[0], a[1]]), B = hook(p, [-a[0], a[1]]), at = (t: number) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - (0.55 + n * 0.13) * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t];
			for (let j = 0; j < 7; j++) k.bar(at(j / 7), at((j + 1) / 7), n === 3 ? 0.065 : 0.035, IRON);
			// Chim đậu dây
			if (n === 2 && (i === 5 || i === 7 || i === 8)) for (const t of [0.34, 0.39, 0.52, 0.7]) { const [x, y, z] = at(t); k.ball(0.11, C.ink, x, y + 0.12, z, 1.15, false).ball(0.075, C.ink, x + 0.02, y + 0.26, z + 0.04, 1, false).box(0.05, 0.03, 0.2, C.ink, x, y + 0.03, z - 0.12, 0, -0.5); }
		});
	});

	// Quán nước dưới gốc bàng ở khúc cua
	k.at(-10.95, G, -10.95, Math.PI / 4);
	table(k, 0, 0, 1, C.teal); stool(k, -0.9, 0.1, C.coral); stool(k, 0.95, 0.1, C.sky);
	sitter(k, -0.9, 0.4, 0.05, { shirt: mix(C.cream, C.sky, 0.4), hat: "hair" });

	// Xe đỗ sát nhà và trước vỉa hè phía đông
	const bike = motorbike(false).geometry(), tints = [C.coral, C.sky, C.mustard, C.teal, C.cream, C.rose].map(c => mix(c, C.cream, 0.15));
	const park = (x: number, z: number, ry: number, i: number) => { k.at(x, G, z, ry); k.copy(bike, tints[i % 6]); soft.shade(x, z, 0.75, 1.15, 0.5); };
	for (let i = 0; i < 4; i++) park(37.2 + i * 0.95, -3.1, 0.25 + Math.PI, i);
	park(9, -12.6, 1.5, 4); park(20.4, -12.6, 1.64, 1); park(-12.6, 11.5, 0.07, 5); park(-12.6, 26, 3.08, 2);

	// Xe phở và mấy bàn thấp
	k.at(CART.x, G, CART.z);
	const wood = mix(C.wood, C.clay, 0.25);
	k.box(2.3, 0.72, 0.95, wood, 0, 0.38, 0).box(2.4, 0.06, 1.05, C.steel, 0, 1.1, 0).box(2.0, 0.42, 0.03, mix(C.teal, C.cream, 0.2), 0, 0.54, 0.49);
	for (const s of [-1, 1]) { k.torus(0.32, 0.05, C.dark, s * 0.75, 0.32, 0.56, 14); k.box(0.06, 1.1, 0.06, wood, s * 1.1, 1.1, -0.4).box(0.06, 0.95, 0.06, wood, s * 1.1, 1.1, 0.42); }
	k.cyl(0.36, 0.36, 0.46, C.steel, -0.55, 1.16, 0, 14).cyl(0.31, 0.31, 0.02, mix(C.mustard, C.wood, 0.4), -0.55, 1.61, 0, 12);
	k.glow = 0.7; k.box(1.05, 0.5, 0.6, mix(C.sky, C.cream, 0.6), 0.5, 1.16, 0); k.glow = 0;
	k.box(1.12, 0.05, 0.66, C.wood, 0.5, 1.66, 0);
	for (let i = 0; i < 6; i++) k.box(0.44, 0.07, 1.5, i % 2 ? C.coral : C.cream, -1.1 + i * 0.44, 2.12, 0.1, 0, 0.16);
	k.glow = 1.6; k.ball(0.1, C.cream, 0, 2.0, 0.1, 1, false); k.glow = 0;
	soft.shade(CART.x, CART.z, 1.9, 1.2, 0.5).pool(CART.x, CART.z + 0.6, 4.4, WARM, 0.6).halo(CART.x, G + 2, CART.z + 0.2, 1.5, WARM, 0.35);
	k.at(CART.x, G, CART.z - 0.95); sitter(k, 0.2, 0.75, 0, { shirt: mix(C.plum, C.rose, 0.4), hat: "non", hand: [1.2, 0.4], knee: 0.1 });
	for (const [i, x] of [3.1, 5.6].entries()) {
		k.at(CART.x + x, G, CART.z + 0.35);
		table(k, 0, 0, 1.1, C.steel);
		for (const [a, b] of [[-0.35, -0.7], [0.35, 0.72], [-0.85, 0.05], [0.9, 0]]) stool(k, a, b, i ? C.coral : C.teal);
		soft.shade(CART.x + x, CART.z + 0.35, 1.5, 1.4, 0.4);
	}
	k.at(CART.x + 3.1, G, CART.z + 0.35); sitter(k, -0.35, 0.4, -0.7, { shirt: C.mustard, hat: "hair", knee: 0.35 }); 
	k.at(CART.x + 5.6, G, CART.z + 0.35, Math.PI / 2); sitter(k, 0, 0.4, -0.85, { shirt: mix(C.teal, C.cream, 0.4), hat: "hair", knee: 0.35 });

	// Ao súng: đá quanh bờ, lá, hoa, hoa đăng thắp ban đêm
	k.at(POND.x, G, POND.z);
	for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2, e = 1.05 - 0.045 * Math.sin(a * 3 + 1), s = 0.3 + r() * 0.22; k.ball(s, mix(C.steel, C.paper, 0.15 + r() * 0.35), Math.cos(a) * POND.rx * e, 0.06, Math.sin(a) * POND.rz * e, 0.62, false); }
	for (let i = 0; i < 24; i++) {
		const a = r() * 6.28, d = 0.25 + Math.sqrt(r()) * 0.55, x = Math.cos(a) * d * POND.rx, z = Math.sin(a) * d * POND.rz, s = 0.24 + r() * 0.24;
		k.sway = 0.025; k.cyl(s, s, 0.03, mix(C.leaf, C.leafDark, r()), x, 0.03, z, 8);
		if (i % 3 === 0) k.ball(0.17, i % 2 ? C.rose : C.cream, x, 0.17, z, 0.8, false).ball(0.08, C.mustard, x, 0.28, z, 1, false);
	}
	for (const [x, z] of [[-3.4, 0.7], [-0.6, -1.9], [1.8, 1.4], [3.7, -0.8]]) {
		k.sway = 0.025; k.cyl(0.26, 0.2, 0.1, C.rose, x, 0.04, z, 8);
		k.glow = -1; k.cyl(0.12, 0.15, 0.24, mix(C.clay, C.mustard, 0.35), x, 0.12, z, 8); k.glow = 0;
		soft.pool(POND.x + x, POND.z + z, 1.5, C.clay, 0.5).halo(POND.x + x, G + 0.25, POND.z + z, 0.7, WARM, 0.45);
	}
	k.sway = 0;
	// Ghế đá và em bé thả diều hình tia
	k.at(POND.x - 1.5, G, POND.z + 6.4); k.box(1.9, 0.12, 0.55, mix(C.paper, C.steel, 0.3), 0, 0.42, 0).box(0.2, 0.42, 0.5, C.steel, -0.7, 0, 0).box(0.2, 0.42, 0.5, C.steel, 0.7, 0, 0);
	soft.shade(POND.x - 1.5, POND.z + 6.4, 1.3, 0.7);

	k.at(KID.x, G, KID.z, Math.PI);
	for (const s of [-1, 1]) k.box(0.14, 0.4, 0.15, C.teal, s * 0.1, 0, 0);
	k.ball(0.22, C.mustard, 0, 0.58, 0, 1.3).ball(0.24, mix(C.wood, C.paper, 0.6), 0, 1.02, 0).ball(0.26, C.ink, 0, 1.07, -0.03, 0.92).bar([0.18, 0.68, 0], [0.24, 0.98, 0.3], 0.09, C.mustard);
	soft.shade(KID.x, KID.z, 0.5);

	// Vườn cỏ phía đông: đá bước, bụi thấp, bụi chuối
	for (let i = 0; i < 9; i++) { k.at(27.2 + i * 0.35, G, 12.6 + i * 1.15, r()); k.cyl(0.42, 0.42, 0.05, mix(C.steel, C.paper, 0.45), 0, 0, 0, 7); }
	const bushes: [number, number, number, Color?][] = [[27.6, 1.8, 0.5, C.rose], [28.3, 10.8, 0.45], [42.8, 5, 0.6], [43.4, 9.6, 0.5, C.mustard], [30, 15.5, 0.5, C.coral], [38.5, 17, 0.6], [46, 20, 0.7, C.rose], [29, 21, 0.45], [36, 30, 0.7, C.mustard], [29.5, 34, 0.5], [44, 27, 0.7], [52, 12, 0.7], [57, 3, 0.8], [27.8, 27, 0.5, C.rose], [38, 40, 0.7]];
	for (const [x, z, s, f] of bushes) { k.at(x, G, z); bush(k, r, 0, 0, 0, s, C.leaf, f); soft.shade(x, z, s * 2, s * 1.7, 0.4); }
	for (const [x, z, s] of [[44.4, 15.4, 1], [31.6, 31, 0.9]]) {
		k.at(x, G, z); k.sway = 0.05;
		for (let i = 0; i < 9; i++) { const a = i * 2.4, l = (1.3 + r() * 0.5) * s, o = [Math.cos(a), Math.sin(a)]; k.box(0.42 * s, l, 0.05, mix(C.leaf, C.leafDark, r()), o[0] * 0.2, 0.9 * s, o[1] * 0.2, Math.atan2(o[0], o[1]), 0.55 + r() * 0.35); }
		k.sway = 0; for (let i = 0; i < 3; i++) k.cyl(0.1, 0.14, 1.2 * s, mix(C.leaf, C.wood, 0.35), (i - 1) * 0.22, 0, (i % 2) * 0.25, 6);
		soft.shade(x, z, 1.9 * s);
	}
}

/** Phần trước phòng: gốc toạ độ là mép nam của phòng, dời theo số dãy bàn. Thấp để không che ai. */
export function buildFront(k: Kit, soft: Softs) {
	const r = dice(5), at = (x: number, z: number, ry = 0) => k.at(x, G, z, ry);
	// Quán cóc đầu hồi
	at(0, 0);
	parasol(k, -1.7, 5, 2.5, 1.75, C.coral, C.cream); parasol(k, 2.9, 5.6, 2.35, 1.6, mix(C.teal, C.cream, 0.15), C.cream);
	soft.shade(-1.9, 4.8, 2.3, 2.3, 0.55).shade(2.7, 5.4, 2.1, 2.1, 0.55);
	for (const [x, z, c] of [[-1.2, 5.9, C.sky], [3.5, 6.4, C.coral]] as const) { table(k, x, z, 1.1, mix(C.wood, C.cream, 0.15)); for (const [a, b] of [[-0.35, -0.72], [0.4, 0.74], [-0.95, 0.1], [0.95, -0.05]]) stool(k, x + a, z + b, c); }
	at(-2.15, 6, Math.PI / 2); sitter(k, 0, 0.4, 0, { shirt: mix(C.leaf, C.cream, 0.3), hat: "hair", knee: 0.35 });
	at(4.45, 6.35, -Math.PI / 2); sitter(k, 0, 0.4, 0, { shirt: C.coral, hat: "hair", knee: 0.35 });
	// Quầy trà đá: tủ kính, ấm nhôm, phích nước, cô chủ đội nón
	at(-2.4, 3.2); k.box(1.5, 0.7, 0.6, mix(C.wood, C.woodDark, 0.3), 0, 0, 0); k.glow = 0.6; k.box(0.8, 0.45, 0.45, mix(C.sky, C.cream, 0.6), -0.25, 0.7, 0); k.glow = 0; k.box(0.86, 0.05, 0.5, C.wood, -0.25, 1.15, 0);
	k.cyl(0.13, 0.17, 0.26, C.steel, 0.45, 0.7, 0.05, 10).cyl(0.1, 0.1, 0.42, C.bad, 0.6, 0.7, -0.18, 8);
	at(-2.4, 2.35); sitter(k, 0.1, 0.45, 0, { shirt: mix(C.plum, C.rose, 0.55), hat: "non", knee: 0.2 });
	soft.shade(-2.4, 3, 1.4, 1.1, 0.45).pool(-1.2, 4.8, 3.6, WARM, 0.36).pool(3.2, 5.8, 2.6, WARM, 0.22);
	// Dây đèn lồng nối hai cọc, một chiếc cam hình tia
	at(0, 0);
	for (const x of [-3.6, 5.4]) k.cyl(0.05, 0.06, 3, C.woodDark, x, 0, 3.4, 6);
	const y = (t: number) => 2.95 - 0.5 * 4 * t * (1 - t);
	for (let i = 0; i < 9; i++) k.bar([-3.6 + i, y(i / 9), 3.4], [-2.6 + i, y((i + 1) / 9), 3.4], 0.03, IRON);
	[C.bad, C.mustard, C.clay, C.teal, C.rose].forEach((c, i) => {
		const t = (i + 0.7) / 5.4, x = -3.6 + t * 9, h = y(t) - 0.34;
		k.at(x, G + h, 3.4);
		lantern(k, soft, x, G + h, 3.4, i === 2 ? 1.25 : 0.95, c);
		if (i === 2) { k.glow = 0.9; spark(k, 0, 0, 0.32, 0.24, C.cream); k.glow = 0; }
	});
	// Chum súng, xe đạp chở hoa, bồn hoa thấp viền sân
	at(0, 0);
	jar(k, 8.2, 4.2, 1.05); jar(k, 9.6, 4.9, 0.8);
	soft.shade(8.2, 4.2, 0.9).shade(9.6, 4.9, 0.7);
	for (const [x, z, f] of [[12.5, 4.6, C.rose], [15.4, 5.6, undefined], [18.6, 4.6, C.mustard], [23.6, 5.2, C.coral], [11, 9.6, C.rose], [7, 12, undefined], [2.5, 11.6, C.mustard], [21.5, 16.5, C.rose], [13, 16, undefined], [6, 19, C.coral]] as const) { at(x, z); bush(k, r, 0, 0, 0, 0.36 + r() * 0.2, C.leaf, f); soft.shade(x, z, 0.9, 0.75, 0.4); }
	// Luống rau và đàn gà
	for (let i = 0; i < 3; i++) {
		at(19.2, 9.4 + i * 1.75);
		k.box(5.6, 0.16, 1.05, mix(C.woodDark, C.wood, 0.4), 0, 0, 0); soft.shade(19.2, 9.4 + i * 1.75, 3.3, 0.95, 0.3);
		for (let j = 0; j < 8; j++) { k.sway = 0.02; const x = -2.3 + j * 0.66, s = 0.2 + r() * 0.07; k.ball(s, [C.leaf, mix(C.leafDark, C.teal, 0.25), mix(C.leaf, C.mustard, 0.3)][i], x, 0.26, 0.2, 0.8, false).ball(s, [C.leaf, mix(C.leafDark, C.teal, 0.25), mix(C.leaf, C.mustard, 0.3)][i], x + 0.2, 0.26, -0.24, 0.8, false); if (i === 2) k.ball(0.09, C.bad, x, 0.42, 0.3, 1, false); }
		k.sway = 0;
	}
	for (const [x, z, ry, s, c] of [[13.6, 8.6, 0.6, 1, C.clay], [14.6, 9.3, 2.4, 0.95, C.cream], [14.3, 8.4, 1.2, 0.45, C.mustard], [14.9, 8.5, 0.2, 0.45, C.mustard], [13.9, 9.4, 4, 0.45, C.mustard]] as const) { at(x, z, ry); hen(k, s, c); soft.shade(x, z, 0.4 * s, 0.4 * s, 0.45); }
	bicycle(k, 6.2, 2.7, 1.25); soft.shade(6.2, 2.7, 1.2, 0.6, 0.45);
	for (let i = 0; i < 8; i++) { at(10.4 + i * 1.35, 6.7 + Math.sin(i * 0.7) * 0.7 + i * 0.35, r()); k.cyl(0.42, 0.42, 0.05, mix(C.steel, C.paper, 0.45), 0, 0, 0, 7); }
	for (const [x, z, kind, s] of [[2, 17, "banglang", 1], [16, 23, "phuong", 1.05], [7, 32, "bang", 1.1]] as const) { tree(k, x, z, kind, s, x + 60); soft.shade(x - 0.5, z - 0.5, 2.7 * s, 2.7 * s, 0.5); }
}
function hen(k: Kit, s: number, color: Color) {
	k.ball(0.26 * s, color, 0, 0.32 * s, 0, 0.9, true, 1.25).ball(0.14 * s, color, 0, 0.58 * s, 0.26 * s).box(0.05 * s, 0.1 * s, 0.14 * s, C.bad, 0, 0.68 * s, 0.26 * s).box(0.06 * s, 0.05 * s, 0.12 * s, C.mustard, 0, 0.55 * s, 0.42 * s).box(0.08 * s, 0.2 * s, 0.16 * s, mix(color, C.ink, 0.4), 0, 0.38 * s, -0.28 * s, 0, -0.7);
	for (const x of [-0.09, 0.09]) k.box(0.03 * s, 0.14 * s, 0.03 * s, C.mustard, x * s, 0, 0);
}
function bicycle(k: Kit, x: number, z: number, ry: number) {
	k.at(x, G, z, ry);
	const f = mix(C.teal, C.ink, 0.15);
	for (const w of [-0.62, 0.62]) k.torus(0.36, 0.035, C.dark, 0, 0.36, w, 16, Math.PI / 2);
	k.bar([0, 0.36, -0.62], [0, 0.4, 0], 0.045, f).bar([0, 0.4, 0], [0, 0.85, 0.48], 0.05, f).bar([0, 0.4, 0], [0, 0.88, -0.2], 0.05, f).bar([0, 0.8, -0.18], [0, 0.84, 0.46], 0.045, f).bar([0, 0.36, 0.62], [0, 1.02, 0.44], 0.045, f).bar([0, 0.36, -0.62], [0, 0.78, -0.17], 0.04, f);
	k.box(0.16, 0.06, 0.28, C.woodDark, 0, 0.88, -0.22).box(0.56, 0.04, 0.05, C.steel, 0, 1.02, 0.43).cyl(0.24, 0.17, 0.26, C.woodLight, 0, 0.8, 0.78, 8).cyl(0.26, 0.2, 0.3, C.woodLight, 0, 0.76, -0.68, 8);
	k.sway = 0.015;
	for (let i = 0; i < 7; i++) for (const [cz, cy] of [[0.78, 1.12], [-0.68, 1.14]]) k.ball(0.12, [C.rose, C.mustard, C.cream, C.coral, C.leaf, C.rose, C.leaf][i], Math.cos(i * 0.9) * 0.15, cy + (i % 2) * 0.06, cz + Math.sin(i * 0.9) * 0.15, 1, false);
	k.sway = 0;
}
/** Diều hình tia có đuôi, gốc toạ độ ở tâm diều, mặt quay về +z. */
export function buildKite(k: Kit) {
	spark(k, 0, 0, 0, 0.85, C.clay); k.ball(0.2, C.cream, 0, 0, 0.05, 1, false);
	k.sway = 0.14;
	for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box(0.13, 0.36, 0.03, i % 2 ? C.cream : C.clay, s * (0.3 + i * 0.05), -1.1 - i * 0.36, 0, 0, 0, s * 0.12);
	k.sway = 0;
}
