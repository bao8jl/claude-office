// Đồ đứng yên của từng góc: phòng họp, bếp, cây nước, góc tiếp khách, kệ tài liệu, cây cối.
import * as THREE from "three";
import { CAT_BED } from "../sim/layout.ts";
import { Bag, BOOKS, cactus, cup, dice, hat, mascot, mug, phin, pile, pot, ROUND, sansevieria, spark, SQUARE, teapot, tone, vine, VN, WARM, type Color, type Out } from "./furniture-kit.ts";
import { C } from "./palette.ts";

export const LAMPS = { meeting: [3.9, 2.72, 3.1], lounge: [22.3, 2.0, 0.7], kitchen: [14.85, 3.1, 1.3] } as const;
const flat = { rx: Math.PI / 2 };

/** Mọi đồ đứng yên, không phụ thuộc số dãy bàn. */
export function fixed(o: Out) {
	meeting(o);
	kitchen(o);
	water(o.solid);
	lounge(o);
	const b = o.solid;
	lilies(b, 17.55, 0.62);
	kumquat(b, 9.62, 5.85);
	mai(b, 22.4, 5.8);
	// Thảm cói tròn giữa phòng, bông tia dệt ở giữa
	const ring = (r: number, c: Color, y: number) => b.cyl(r, r, 0.02, c, 14, y, 5.7, 48);
	ring(2.25, C.clay, 0); ring(2.12, C.straw, 0.004); ring(1.62, C.bamboo, 0.007); ring(1.55, C.straw, 0.01);
	for (let i = 0; i < 28; i++) b.box(0.13, 0.02, 0.13, i % 2 ? C.teal : C.clay, 14 + Math.sin((i / 28) * Math.PI * 2) * 1.87, 0.008, 5.7 + Math.cos((i / 28) * Math.PI * 2) * 1.87, { ry: (i / 28) * Math.PI * 2 + Math.PI / 4 });
	spark(b, 14, 0.031, 5.7, 1.25, C.clay, { rx: -Math.PI / 2, sz: 0.03 });
	// Lối vào: ống sành cắm ô
	b.cyl(0.14, 0.12, 0.5, VN.glaze, 0.2, 0, 9.12, 14).cyl(0.145, 0.145, 0.03, VN.cane, 0.2, 0.48, 9.12, 14);
	for (const [i, c] of [C.bad, C.mustard, "#5b8fd1"].entries()) b.cyl(0.012, 0.012, 0.95, C.woodDark, 0.16 + i * 0.045, 0.05, 9.07 + i * 0.05, 5, { rz: -0.06 + i * 0.05, rx: (i - 1) * 0.09 }).any(new THREE.ConeGeometry(0.055, 0.55, 7), c, { x: 0.16 + i * 0.045, y: 0.62, z: 9.07 + i * 0.05, rx: Math.PI + (i - 1) * 0.09 }).any(new THREE.TorusGeometry(0.035, 0.012, 4, 8, Math.PI), C.woodDark, { x: 0.16 + i * 0.045, y: 1.0, z: 9.07 + i * 0.05 + (i - 1) * 0.045 });
	shelves(b);
}

/** Ghế tựa gỗ nan, gốc ở tâm mặt ngồi, mặt quay về +Z. */
function chair(b: Bag, wood: Color) {
	const dark = tone(wood, 0.84);
	b.box(0.56, 0.07, 0.54, wood, 0, 0.36, 0, { r: 0.03, q: 2 });
	for (const s of [-1, 1]) {
		b.limb([s * 0.24, 0, 0.23], [s * 0.21, 0.38, 0.2], 0.03, 0.036, dark, 7).limb([s * 0.24, 0, -0.27], [s * 0.22, 0.38, -0.22], 0.03, 0.036, dark, 7).limb([s * 0.22, 0.38, -0.23], [s * 0.24, 1.0, -0.33], 0.034, 0.03, dark, 7);
		b.limb([s * 0.225, 0.17, 0.215], [s * 0.23, 0.17, -0.245], 0.018, 0.018, dark);
	}
	for (const u of [-0.11, 0, 0.11]) b.box(0.05, 0.5, 0.025, wood, u, 0.42, -0.275, { rx: -0.16, r: 0.01 });
	b.box(0.6, 0.14, 0.055, wood, 0, 0.9, -0.325, { r: 0.026, q: 2, rx: -0.16 });
}
/** Ghế đẩu nhựa quán vỉa hè. */
function stool(b: Bag, color: Color) {
	const dark = tone(color, 0.82);
	b.box(0.42, 0.05, 0.42, color, 0, 0.38, 0, { r: 0.024, q: 2 }).box(0.38, 0.07, 0.38, dark, 0, 0.32, 0, { r: 0.02 }).cyl(0.045, 0.045, 0.004, C.dark, 0, 0.429, 0, 10);
	for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.limb([i * 0.21, 0, k * 0.21], [i * 0.165, 0.36, k * 0.165], 0.034, 0.044, color, 4);
	for (const s of [-1, 1]) b.box(0.36, 0.035, 0.02, dark, 0, 0.14, s * 0.19).box(0.02, 0.035, 0.36, dark, s * 0.19, 0.14, 0);
}

function meeting(o: Out) {
	const b = o.solid, T = 0.82;
	// Chiếu cói viền đỏ
	b.box(5.3, 0.016, 4.1, C.red, 3.9, 0, 3.1, { r: 0.006 }).box(5.1, 0.016, 3.9, C.straw, 3.9, 0.003, 3.1).box(4.75, 0.016, 3.55, C.leaf, 3.9, 0.005, 3.1).box(4.65, 0.016, 3.45, C.straw, 3.9, 0.007, 3.1);
	for (let i = 0; i < 9; i++) b.box(0.02, 0.016, 3.45, C.bamboo, 1.9 + i * 0.5, 0.008, 3.1);
	// Bàn gỗ dài
	b.box(3.26, 0.1, 1.74, C.wood, 3.9, T - 0.1, 3.1, { r: 0.045, q: 2 }).box(2.86, 0.012, 1.34, tone(C.wood, 1.12), 3.9, T - 0.008, 3.1, { r: 0.005 }).box(2.9, 0.1, 1.4, C.woodDark, 3.9, T - 0.19, 3.1);
	for (const i of [-1, 1]) for (const k of [-1, 1]) b.lathe([[0.05, 0], [0.075, 0.05], [0.055, 0.12], [0.085, 0.4], [0.085, 0.66]], C.woodDark, 3.9 + i * 1.38, 0, 3.1 + k * 0.62, 10);
	const wood = [C.woodLight, C.wood];
	for (let i = 0; i < 3; i++) {
		const x = 2.85 + i * 1.05;
		b.sub(x, 0, 1.84, 0, 1, b => { if (i === 1) stool(b, C.red); else chair(b, wood[0]); });
		b.sub(x, 0, 4.36, Math.PI, 1, b => { if (i === 1) chair(b, wood[0]); else stool(b, i ? C.red : "#4d8fd6"); });
	}
	b.sub(1.79, 0, 3.1, Math.PI / 2, 1, b => chair(b, wood[1])).sub(6.01, 0, 3.1, -Math.PI / 2, 1, b => chair(b, wood[1]));
	for (const [x, z, ry, c, k] of [[2.85, 2.65, 0, C.steel, "#5d5866"], [4.95, 3.55, Math.PI, "#e8ddd0", "#8b8391"]] as [number, number, number, string, string][]) b.sub(x, T, z, ry, 1, b => {
		b.box(0.48, 0.022, 0.33, c, 0, 0, 0, { r: 0.01 }).box(0.48, 0.31, 0.022, c, 0, 0.01, 0.2, { rx: 0.25, r: 0.01 }).box(0.41, 0.004, 0.14, k, 0, 0.022, -0.05);
		spark(b, 0, 0.17, 0.218, 0.06, C.clay, { rx: 0.25 });
	});
	for (const [x, z, r] of [[3.55, 2.6, 0.2], [4.6, 2.62, -0.3], [3.4, 3.62, 2.9], [4.1, 3.6, 0.4], [2.55, 3.4, 1.2]]) b.box(0.22, 0.006, 0.3, "#fffdf7", x, T, z, { ry: r }).box(0.14, 0.004, 0.02, C.teal, x, T + 0.005, z - 0.05, { ry: r });
	teaTray(b, 3.95, T, 3.08, 1);
	seeds(b, 4.62, T, 3.12);
	mug(b, 5.1, T, 2.8, C.teal); mug(b, 2.75, T, 3.55, C.mustard); mascot(b, 3.2, T, 3.1, 0.9, 0.5);
	// Đèn nón lá treo trên cần tre vươn từ tường tây, không vắt ngang bảng trắng
	const [mx, my, mz] = LAMPS.meeting;
	b.cyl(0.035, 0.035, mx, VN.cane, mx / 2, 4.0 - mx / 2, mz, 8, { rz: Math.PI / 2 }).cyl(0.09, 0.09, 0.04, C.woodDark, 0.02, 3.98, mz, 12, { rz: Math.PI / 2 });
	for (let i = 1; i < 6; i++) b.cyl(0.042, 0.042, 0.03, C.bamboo, i * 0.65, 3.985, mz, 8, { rz: Math.PI / 2 });
	b.cyl(0.012, 0.012, 4.0 - my - 0.35, VN.iron, mx, my + 0.35, mz, 6);
	o.lit.any(new THREE.CylinderGeometry(0.03, 0.54, 0.34, 24, 1, true), "#f0cf8c", { x: mx, y: my + 0.17, z: mz });
	for (const k of [0.12, 0.4, 0.7, 1]) b.any(new THREE.TorusGeometry(0.03 + 0.51 * k, 0.014, 4, 24), VN.cane, { x: mx, y: my + 0.34 * (1 - k) + 0.005, z: mz, rx: Math.PI / 2 });
	o.lit.any(new THREE.CylinderGeometry(0.47, 0.5, 0.03, 20), "#ffe3ad", { x: mx, y: my + 0.03, z: mz }).ball(0.1, "#fff2cf", mx, my - 0.01, mz);
	o.halo.flat(mx, T + 0.012, mz, 3.1, 1.65, SQUARE, WARM, 0.5).flat(mx, 0.05, mz, 8, 6.2, ROUND, WARM, 0.42);
	sansevieria(b, 0.36, 0, 0.36, 1.1, 2, C.indigo);
	sansevieria(b, 8.68, 0, 6.05, 1.0, 6, C.clay);
}

/** Khay tre bày ấm và bốn chén. */
function teaTray(b: Bag, x: number, y: number, z: number, ry: number) {
	b.cyl(0.33, 0.31, 0.03, VN.cane, x, y, z, 20).cyl(0.295, 0.295, 0.006, C.bamboo, x, y + 0.028, z, 20);
	teapot(b, x - 0.05, y + 0.032, z - 0.06, ry);
	for (const [i, k] of [[0.18, 0.04], [0.09, 0.19], [-0.08, 0.2], [-0.21, 0.08]]) cup(b, x + i, y + 0.032, z + k);
}
/** Khay mứt Tết chia ô: hạt dưa, mứt gừng, mứt dừa, kẹo. */
function seeds(b: Bag, x: number, y: number, z: number) {
	b.cyl(0.21, 0.18, 0.06, C.red, x, y, z, 18).cyl(0.19, 0.19, 0.006, C.cream, x, y + 0.058, z, 18).cyl(0.06, 0.06, 0.03, C.red, x, y + 0.055, z, 12).ball(0.04, C.mustard, x, y + 0.09, z, {}, 6);
	for (let i = 0; i < 18; i++) { const a = i * 0.349, r = 0.1 + (i % 2) * 0.05; b.ball(0.026, [C.bad, C.mustard, C.leaf, C.rose, "#5a2f28", C.white][Math.floor(i / 3)], x + Math.sin(a) * r, y + 0.07, z + Math.cos(a) * r, { sy: 0.7 }, 5); }
}

function kitchen(o: Out) {
	const b = o.solid, CT = 0.88, x0 = 11.08, x1 = 15.58, D = 1.72, mid = (x0 + x1) / 2, n = 15, t = (x1 - x0) / n;
	fridge(b, 10.36, 0.74);
	// Quầy gỗ: chân tối, cánh lá sách, mặt lát gạch men
	b.box(x1 - x0 - 0.1, 0.1, D - 0.2, C.woodDark, mid, 0, D / 2 - 0.05).box(x1 - x0, 0.7, D - 0.08, C.wood, mid, 0.09, D / 2 - 0.02, { r: 0.02 });
	for (let i = 0; i < 6; i++) {
		const w = (x1 - x0) / 6, x = x0 + (i + 0.5) * w;
		b.box(w - 0.07, 0.6, 0.045, C.woodLight, x, 0.14, D - 0.045, { r: 0.018 });
		if (i === 2 || i === 5) for (const y of [0.17, 0.36, 0.55]) b.box(w - 0.15, 0.155, 0.03, tone(C.woodLight, 1.07), x, y, D - 0.02, { r: 0.012 }).ball(0.026, C.mustard, x, y + 0.08, D + 0.005, {}, 7);
		else { for (let k = 0; k < 6; k++) b.box(w - 0.2, 0.07, 0.025, C.teal, x, 0.19 + k * 0.083, D - 0.02, { rx: -0.35, r: 0.006 }); b.ball(0.028, C.mustard, x + (i % 2 ? -1 : 1) * (w / 2 - 0.075), 0.46, D, {}, 7); }
	}
	b.box(x1 - x0 + 0.06, 0.09, D + 0.03, C.woodDark, mid, CT - 0.1, D / 2, { r: 0.03 });
	for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) {
		const x = x0 + (i + 0.5) * t, z = 0.03 + (j + 0.5) * ((D - 0.04) / 6);
		b.box(t - 0.014, 0.02, (D - 0.04) / 6 - 0.014, (i + j) % 2 ? VN.china : VN.mint, x, CT - 0.018, z);
	}
	for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) b.box(t - 0.014, 0.21, 0.03, (i + j) % 2 ? VN.mint : VN.china, x0 + (i + 0.5) * t, CT + 0.015 + j * 0.222, 0.018);
	b.box(x1 - x0, 0.03, 0.05, C.wood, mid, CT + 0.46, 0.025);
	// Bồn rửa và vòi
	b.box(0.96, 0.035, 0.82, VN.chrome, 11.87, CT, 0.98, { r: 0.016 }).box(0.8, 0.006, 0.6, tone(C.steel, 0.72), 11.87, CT + 0.033, 1.02, { r: 0.002 }).box(0.66, 0.004, 0.46, tone(C.steel, 0.9), 11.87, CT + 0.038, 1.02).cyl(0.045, 0.045, 0.006, VN.iron, 11.87, CT + 0.04, 1.02, 10);
	b.tube([[11.87, CT + 0.02, 0.66], [11.87, CT + 0.34, 0.66], [11.87, CT + 0.43, 0.76], [11.87, CT + 0.4, 0.9], [11.87, CT + 0.32, 0.92]], 0.026, VN.chrome, 12, 7).cyl(0.045, 0.05, 0.05, C.steel, 11.87, CT + 0.02, 0.66, 10);
	for (const [s, c] of [[-1, C.red], [1, "#4d8fd6"]] as [number, string][]) b.cyl(0.03, 0.03, 0.06, C.steel, 11.87 + s * 0.17, CT + 0.02, 0.66, 8).ball(0.035, c, 11.87 + s * 0.17, CT + 0.1, 0.66, { sy: 0.6 }, 7);
	// Rổ nhựa úp bát
	b.box(0.5, 0.05, 0.4, C.rose, 12.72, CT, 0.5, { r: 0.02 });
	for (let i = 0; i < 4; i++) b.any(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 14), i % 2 ? VN.china : VN.mint, { x: 12.57 + i * 0.09, y: CT + 0.17, z: 0.48, rz: Math.PI / 2 - 0.15 });
	b.cyl(0.05, 0.055, 0.2, "#9fd09a", 12.3, CT, 0.5, 10).cyl(0.018, 0.018, 0.07, C.white, 12.3, CT + 0.2, 0.5, 6);
	riceCooker(b, 13.42, CT, 0.6);
	fruit(b, 13.25, CT, 1.28);
	// Thớt, dao
	b.cyl(0.2, 0.2, 0.05, "#c98f5a", 12.68, CT, 1.25, 16).box(0.17, 0.012, 0.075, VN.chrome, 12.68, CT + 0.052, 1.22, { ry: 0.5 }).box(0.11, 0.024, 0.03, C.woodDark, 12.56, CT + 0.05, 1.285, { ry: 0.5 });
	coffee(b, 14.4, CT, 1.2);
	thermos(b, 15.32, CT, 0.5, C.red); thermos(b, 15.02, CT, 0.42, C.teal);
	phin(b, 15.12, CT, 1.12, 1.15); phin(b, 15.36, CT, 1.3, 1.15);
	cup(b, 15.02, CT, 1.4, 1.2);
	// Kệ gỗ treo tường: bát đĩa, hũ gia vị, dãy cốc móc dưới
	const sx = 15.18;
	for (const y of [2.12, 2.74]) b.box(1.4, 0.055, 0.36, C.wood, sx, y, 0.19, { r: 0.02 });
	for (const s of [-1, 1]) b.box(0.055, 0.98, 0.34, C.woodDark, sx + s * 0.7, 2.0, 0.18, { r: 0.02 });
	for (let i = 0; i < 4; i++) b.lathe([[0, 0], [0.06, 0], [0.13, 0.09], [0.12, 0.09], [0, 0.02]], i % 2 ? VN.china : VN.mint, sx - 0.5, 2.175 + i * 0.035, 0.2, 12);
	for (const [i, c] of [C.red, C.mustard, C.leafDark].entries()) { const x = sx - 0.24 + i * 0.18; b.cyl(0.07, 0.07, 0.17, "#f3ead9", x, 2.175, 0.2, 10).cyl(0.072, 0.072, 0.09, c, x, 2.19, 0.2, 10).cyl(0.075, 0.075, 0.04, C.woodDark, x, 2.34, 0.2, 10); }
	b.cyl(0.055, 0.065, 0.2, VN.tea, sx + 0.36, 2.175, 0.2, 9).cyl(0.02, 0.05, 0.08, VN.tea, sx + 0.36, 2.375, 0.2, 9).cyl(0.026, 0.026, 0.04, C.red, sx + 0.36, 2.45, 0.2, 8).cyl(0.045, 0.05, 0.19, "#7a3b28", sx + 0.53, 2.175, 0.22, 9).cyl(0.03, 0.03, 0.05, C.mustard, sx + 0.53, 2.36, 0.22, 8);
	mascot(b, sx - 0.45, 2.795, 0.2, 1.1); vine(b, sx + 0.5, 2.8, 0.2, 0.5, 6, 0, 1); pile(b, sx, 2.795, 0.2, 2, dice(9)); teapot(b, sx, 2.88, 0.2, 0.3, 0.9);
	for (let i = 0; i < 4; i++) mug(b, sx - 0.45 + i * 0.29, 1.97, 0.22, [C.teal, C.clay, C.mustard, C.plum][i], 1.05);
	o.halo.flat(13.9, 0.05, 2.9, 7, 4.4, ROUND, WARM, 0.36).flat(14.6, CT + 0.012, 1.0, 2.0, 1.6, ROUND, WARM, 0.45);
	lampWall(o, 9.5, 2.85);
}

/** Tủ lạnh bo tròn kiểu cũ, nóc để lồng bàn và mẹt. */
function fridge(b: Bag, x: number, z: number) {
	const c = "#9cc9bf";
	b.box(1.16, 1.98, 1.06, c, x, 0.07, z, { r: 0.17, q: 3 }).box(0.98, 0.1, 0.9, VN.iron, x, 0, z).box(1.17, 0.022, 1.0, tone(c, 0.7), x, 1.42, z + 0.035);
	b.box(0.05, 0.4, 0.05, VN.chrome, x - 0.42, 0.92, z + 0.56, { r: 0.022 }).box(0.05, 0.24, 0.05, VN.chrome, x - 0.42, 1.5, z + 0.56, { r: 0.022 });
	const f = z + 0.535;
	spark(b, x + 0.02, 1.7, f, 0.1);
	for (const [u, y, k, r] of [[-0.12, 1.1, C.mustard, 0.1], [0.14, 0.94, C.rose, -0.12], [0.3, 1.18, C.cream, 0.08]] as [number, number, string, number][]) b.box(0.18, 0.18, 0.008, k, x + u, y, f, { rz: r }).ball(0.02, C.red, x + u, y + 0.15, f + 0.012, {}, 6);
	b.cyl(0.34, 0.36, 0.05, C.bamboo, x, 2.05, z, 20).any(new THREE.SphereGeometry(0.31, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2), C.straw, { x, y: 2.09, z, sy: 0.72 }).any(new THREE.TorusGeometry(0.31, 0.022, 5, 20), C.red, { x, y: 2.1, z, ...flat }).ball(0.035, C.red, x, 2.33, z, {}, 7);
}
function riceCooker(b: Bag, x: number, y: number, z: number) {
	b.lathe([[0, 0], [0.2, 0], [0.235, 0.05], [0.235, 0.24], [0.22, 0.27]], VN.china, x, y, z, 18).cyl(0.237, 0.237, 0.05, C.red, x, y + 0.13, z, 18).ball(0.222, C.white, x, y + 0.26, z, { sy: 0.38 }, 16).box(0.13, 0.035, 0.05, VN.iron, x, y + 0.335, z, { r: 0.015 });
	b.box(0.12, 0.09, 0.03, VN.chrome, x, y + 0.05, z + 0.225, { r: 0.01 }).ball(0.014, C.alert, x, y + 0.1, z + 0.243, {}, 5);
	for (const s of [-1, 1]) b.box(0.05, 0.05, 0.1, VN.iron, x + s * 0.245, y + 0.19, z, { r: 0.018 });
}
/** Rổ tre: thanh long, xoài, chuối. */
function fruit(b: Bag, x: number, y: number, z: number) {
	b.lathe([[0, 0], [0.17, 0], [0.28, 0.12], [0.3, 0.12], [0.3, 0.145], [0.26, 0.145], [0.16, 0.03], [0, 0.03]], C.bamboo, x, y, z, 18).cyl(0.245, 0.225, 0.02, VN.cane, x, y + 0.065, z, 18);
	const pink = "#e0457b";
	b.ball(0.12, pink, x - 0.1, y + 0.17, z + 0.06, { sx: 1.2 }, 9);
	for (let i = 0; i < 7; i++) b.any(new THREE.ConeGeometry(0.025, 0.09, 4), C.leaf, { x: x - 0.1 + Math.sin(i * 2.4) * 0.1, y: y + 0.2 + (i % 3) * 0.035, z: z + 0.06 + Math.cos(i * 2.4) * 0.09, rx: Math.cos(i * 2.4) * 0.7, rz: -Math.sin(i * 2.4) * 0.7 });
	b.ball(0.095, C.mustard, x + 0.12, y + 0.16, z + 0.1, { sx: 1.25, ry: 0.5 }, 9).ball(0.095, "#f3a63c", x + 0.02, y + 0.16, z - 0.13, { sx: 1.3, ry: -0.4 }, 9);
	for (let i = 0; i < 4; i++) b.tube([[x + 0.18, y + 0.3, z - 0.1], [x + 0.14 - i * 0.035, y + 0.31, z + i * 0.045], [x + 0.03 - i * 0.02, y + 0.24, z + 0.1 + i * 0.035]], 0.032, C.mustard, 6, 6);
	b.ball(0.03, C.woodDark, x + 0.185, y + 0.3, z - 0.11, {}, 5);
}
/** Phích nước Rạng Đông kiểu cũ, không nhãn. */
function thermos(b: Bag, x: number, y: number, z: number, color: Color) {
	b.cyl(0.115, 0.115, 0.04, C.steel, x, y, z, 14).cyl(0.11, 0.11, 0.3, color, x, y + 0.03, z, 14).lathe([[0.112, 0], [0.112, 0.025], [0.06, 0.11], [0, 0.11]], C.steel, x, y + 0.32, z, 14).cyl(0.05, 0.06, 0.07, C.cream, x, y + 0.42, z, 10);
	for (let i = 0; i < 5; i++) b.ball(0.028, C.cream, x + 0.075 + Math.sin(i * 1.257) * 0.028, y + 0.18 + Math.cos(i * 1.257) * 0.036, z + 0.083, { sz: 0.4 }, 5);
	b.any(new THREE.TorusGeometry(0.12, 0.012, 5, 14, Math.PI), C.steel, { x, y: y + 0.36, z });
}

function water(b: Bag) {
	const x = 16.5, z = 0.7;
	b.box(0.54, 0.98, 0.54, C.cream, x, 0.02, z, { r: 0.08, q: 2 }).box(0.44, 0.34, 0.03, tone(C.cream, 0.86), x, 0.56, z + 0.262, { r: 0.012 }).box(0.38, 0.03, 0.16, C.steel, x, 0.53, z + 0.3, { r: 0.01 }).box(0.4, 0.4, 0.02, C.teal, x, 0.08, z + 0.264, { r: 0.008 });
	b.box(0.06, 0.07, 0.07, "#4d8fd6", x - 0.09, 0.77, z + 0.3, { r: 0.015 }).box(0.06, 0.07, 0.07, C.red, x + 0.09, 0.77, z + 0.3, { r: 0.015 }).cyl(0.14, 0.19, 0.07, tone(C.cream, 0.9), x, 1.0, z, 16);
	b.lathe([[0.09, 0], [0.2, 0.07], [0.215, 0.12], [0.215, 0.2], [0.2, 0.22], [0.215, 0.24], [0.215, 0.34], [0.2, 0.36], [0.215, 0.38], [0.215, 0.47], [0.13, 0.55], [0, 0.56]], "#79bce6", x, 1.05, z, 18);
	b.cyl(0.06, 0.05, 0.32, C.white, x + 0.33, 0.5, z + 0.02, 10);
}

function lounge(o: Out) {
	const b = o.solid;
	const oval = (c: Color, y: number, sx: number, sz: number) => b.any(new THREE.CylinderGeometry(1, 1, 0.02, 48), c, { x: 19.9, y: y + 0.01, z: 2.95, sx, sz });
	oval(C.clay, -0.014, 2.7, 2.05); oval(C.straw, -0.01, 2.56, 1.92); oval(C.bamboo, -0.006, 2.23, 1.62); oval(C.straw, -0.002, 2.16, 1.56); oval(C.teal, 0.002, 1.6, 1.08); oval(C.straw, 0.006, 1.53, 1.02);
	bench(b);
	b.sub(22.06, 0, 3.3, -Math.PI / 2, 1, armchair);
	// Bàn trà thấp
	const x = 19.2, z = 3.55, LT = 0.42;
	b.box(1.92, 0.08, 1.02, C.wood, x, LT - 0.08, z, { r: 0.036, q: 2 }).box(1.6, 0.01, 0.72, tone(C.wood, 1.12), x, LT - 0.006, z).box(1.6, 0.04, 0.74, C.woodDark, x, 0.1, z, { r: 0.015 });
	for (const i of [-1, 1]) for (const k of [-1, 1]) b.lathe([[0.075, 0], [0.085, 0.05], [0.05, 0.12], [0.075, 0.27], [0.08, 0.35]], C.woodDark, x + i * 0.8, 0, z + k * 0.37, 9);
	pile(b, x + 0.45, 0.14, z + 0.1, 3, dice(3));
	teaTray(b, x - 0.38, LT, z + 0.02, 0.6); seeds(b, x + 0.25, LT, z + 0.18); mascot(b, x + 0.6, LT, z - 0.18, 1.05, 0.7);
	b.box(0.3, 0.02, 0.4, C.rose, x + 0.12, LT, z - 0.22, { ry: 1.3 }).box(0.3, 0.02, 0.4, C.sky, x + 0.14, LT + 0.02, z - 0.2, { ry: 1.05 }).box(0.2, 0.004, 0.08, C.white, x + 0.14, LT + 0.04, z - 0.2, { ry: 1.05 });
	b.sub(17.78, 0, 2.95, 0.85, 1, fan);
	// Đèn lồng Hội An treo cần gỗ
	const [lx, ly, lz] = LAMPS.lounge, px = lx + 0.3;
	b.cyl(0.21, 0.25, 0.07, C.woodDark, px, 0, lz, 18).cyl(0.03, 0.036, 2.4, C.woodDark, px, 0.05, lz, 8).tube([[px, 2.3, lz], [px, 2.52, lz], [px - 0.12, 2.6, lz], [lx, 2.52, lz], [lx, 2.42, lz]], 0.026, C.woodDark, 10, 6);
	o.lit.ball(0.33, "#ff9a56", lx, ly + 0.02, lz, { sy: 0.92 }, 16);
	for (let i = 0; i < 8; i++) b.any(new THREE.TorusGeometry(0.333, 0.008, 3, 14, Math.PI), C.red, { x: lx, y: ly + 0.02, z: lz, ry: (i * Math.PI) / 4, rz: -Math.PI / 2, sx: 0.92 });
	b.cyl(0.13, 0.15, 0.06, C.woodDark, lx, ly + 0.29, lz, 12).cyl(0.15, 0.12, 0.05, C.woodDark, lx, ly - 0.3, lz, 12).cyl(0.03, 0.05, 0.26, C.red, lx, ly - 0.56, lz, 7);
	o.halo.flat(lx - 1.3, 0.05, lz + 1.7, 6.6, 5.6, ROUND, WARM, 0.5).north(lx, ly + 0.25, 0.02, 2.4, 2.8, ROUND, WARM, 0.36);
	// Ổ mèo: rổ tre lót đệm; bát sành, cuộn len
	const { x: cx, z: cz } = CAT_BED;
	for (let i = 0; i < 3; i++) b.any(new THREE.TorusGeometry(0.36 + i * 0.022, 0.042, 6, 24), i % 2 ? VN.cane : C.bamboo, { x: cx, y: 0.04 + i * 0.062, z: cz, ...flat });
	b.cyl(0.36, 0.34, 0.05, C.clay, cx, 0.005, cz, 20).cyl(0.27, 0.27, 0.012, C.cream, cx, 0.048, cz, 18);
	b.cyl(0.1, 0.12, 0.06, VN.glaze, 22.72, 0, 6.95, 14).cyl(0.08, 0.08, 0.01, "#a4623c", 22.72, 0.055, 6.95, 12).cyl(0.1, 0.12, 0.06, C.indigo, 22.72, 0, 6.68, 14).cyl(0.08, 0.08, 0.01, "#a9dbf7", 22.72, 0.055, 6.68, 12);
	b.ball(0.085, C.clay, 22.75, 0.085, 8.1).any(new THREE.TorusGeometry(0.086, 0.008, 4, 14), tone(C.clay, 0.8), { x: 22.75, y: 0.085, z: 8.1, ry: 0.6 }).any(new THREE.TorusGeometry(0.086, 0.008, 4, 14), tone(C.clay, 0.8), { x: 22.75, y: 0.085, z: 8.1, rx: 1.2 });
}

/** Trường kỷ gỗ: lưng nan có khuôn tròn chạm bông tia, đệm rời, gối ôm. */
function bench(b: Bag) {
	const x = 19.7, W = 2.9, z0 = 0.42, z1 = 1.74, wood = C.wood, dark = C.woodDark;
	b.box(W, 0.1, z1 - z0, wood, x, 0.22, (z0 + z1) / 2, { r: 0.035, q: 2 });
	for (const s of [-1, 1]) {
		const u = x + s * (W / 2 - 0.07);
		b.box(0.15, 0.24, 0.15, dark, u, 0, z1 - 0.1, { r: 0.04 }).box(0.13, 1.12, 0.13, dark, u, 0, z0 + 0.02, { r: 0.04 }).box(0.11, 0.44, 0.11, dark, u, 0.28, z1 - 0.16, { r: 0.03 });
		b.box(0.17, 0.09, z1 - z0 - 0.02, wood, u, 0.7, (z0 + z1) / 2, { r: 0.04, q: 2 }).cyl(0.085, 0.085, 0.18, wood, u, 0.655, z1 - 0.03, 12, { rz: Math.PI / 2 });
		for (const d of [0.75, 1.05, 1.32]) b.cyl(0.025, 0.025, 0.42, dark, u, 0.3, d, 7);
		b.box(0.98, 0.1, 0.1, wood, x + s * 0.86, 1.06, z0, { r: 0.04, q: 2 });
		for (let i = 0; i < 7; i++) b.box(0.05, 0.78, 0.04, i % 2 ? wood : dark, x + s * (0.46 + i * 0.135), 0.3, z0, { r: 0.012 });
		b.box(1.34, 0.14, 1.06, C.clay, x + s * 0.665, 0.32, 1.2, { r: 0.06, q: 3 });
		b.box(0.72, 0.5, 0.18, s < 0 ? C.teal : C.mustard, x + s * 0.82, 0.45, z0 + 0.17, { r: 0.085, q: 3, rx: -0.16 });
		b.cyl(0.115, 0.115, 0.78, C.teal, x + s * 1.24, 0.575 - 0.39, 1.24, 14, flat);
		for (const k of [-1, 1]) b.cyl(0.05, 0.05, 0.02, C.mustard, x + s * 1.24, 0.565, 1.24 + k * 0.395, 10, flat);
	}
	b.cyl(0.42, 0.42, 0.09, wood, x, 0.945, z0, 28, flat).cyl(0.35, 0.35, 0.1, C.cream, x, 0.94, z0, 26, flat);
	spark(b, x, 0.99, z0 + 0.055, 0.28);
	b.box(0.46, 0.44, 0.15, C.cream, x + 0.02, 0.45, z0 + 0.34, { r: 0.07, q: 3, rx: -0.3 });
	spark(b, x + 0.02, 0.67, z0 + 0.425, 0.12, C.clay, { rx: -0.3 });
}
/** Ghế bành mây: vòng đan chồng lên nhau, lưng cao tay thấp; mặt quay về +Z. */
function armchair(b: Bag) {
	b.cyl(0.5, 0.44, 0.34, VN.cane, 0, 0, 0, 22);
	for (const y of [0.04, 0.12, 0.2, 0.28]) b.any(new THREE.TorusGeometry(0.455 + y * 0.18, 0.04, 6, 24), C.bamboo, { y, ...flat });
	for (const [i, over] of [0.75, 0.7, 0.6, 0.45, 0.2, -0.25, -0.7, -1.2].entries())
		b.any(new THREE.TorusGeometry(0.54 + i * 0.012, 0.048, 6, 24, Math.PI + over), i % 2 ? VN.cane : C.bamboo, { y: 0.4 + i * 0.082, z: -i * 0.012, rx: -Math.PI / 2, rz: -over / 2 });
	b.any(new THREE.SphereGeometry(0.49, 22, 10), C.clay, { y: 0.385, z: 0.03, sy: 0.16 }).box(0.56, 0.44, 0.16, C.cream, 0, 0.44, -0.36, { r: 0.075, q: 3, rx: -0.22 });
}
/** Quạt đứng, để yên; mặt quay về +Z. */
function fan(b: Bag) {
	b.cyl(0.2, 0.25, 0.06, C.teal, 0, 0, 0, 18).cyl(0.026, 0.032, 1.02, VN.chrome, 0, 0.05, 0, 8).cyl(0.045, 0.045, 0.06, C.teal, 0, 0.62, 0, 10).box(0.12, 0.13, 0.24, C.teal, 0, 1.06, -0.08, { r: 0.05, q: 2 });
	for (let i = 0; i < 3; i++) b.any(new THREE.SphereGeometry(0.13, 10, 5), C.sky, { x: Math.sin(i * 2.09) * 0.14, y: 1.14 + Math.cos(i * 2.09) * 0.14, z: 0.12, rz: -i * 2.09, ry: 0.35, sx: 0.7, sz: 0.1 });
	b.ball(0.05, C.clay, 0, 1.14, 0.15, {}, 8);
	for (const [r, z] of [[0.31, 0.1], [0.29, 0.155], [0.16, 0.185]]) b.any(new THREE.TorusGeometry(r, 0.012, 4, 26), VN.chrome, { y: 1.14, z });
	for (let i = 0; i < 6; i++) b.box(0.6, 0.009, 0.009, VN.chrome, 0, 1.136, 0.175, { rz: (i * Math.PI) / 6 });
}

/** Chum sành nuôi súng. */
function lilies(b: Bag, x: number, z: number) {
	b.lathe([[0, 0], [0.27, 0], [0.44, 0.3], [0.45, 0.45], [0.36, 0.64], [0.4, 0.69], [0.4, 0.73], [0.33, 0.73], [0.33, 0.6]], VN.glaze, x, 0, z, 22).cyl(0.452, 0.45, 0.05, tone(VN.glaze, 1.3), x, 0.36, z, 22).cyl(0.345, 0.345, 0.01, "#4f8f97", x, 0.67, z, 20);
	for (const [a, r, s] of [[0.4, 0.17, 0.15], [2.6, 0.18, 0.13], [4.3, 0.2, 0.11]]) b.any(new THREE.CylinderGeometry(s, s, 0.014, 14, 1, false, a, 5.8), C.leaf, { x: x + Math.sin(a) * r, y: 0.69, z: z + Math.cos(a) * r }).any(new THREE.CylinderGeometry(s * 0.5, s * 0.5, 0.016, 10), "#8fbf74", { x: x + Math.sin(a) * r, y: 0.691, z: z + Math.cos(a) * r });
	b.sub(x - 0.05, 0.7, z + 0.02, 0, 1, b => flower(b)).sub(x + 0.14, 0.94, z - 0.12, 1, 0.85, b => flower(b));
	b.limb([x + 0.1, 0.66, z - 0.1], [x + 0.14, 0.94, z - 0.12], 0.012, 0.012, C.leafDark).limb([x - 0.16, 0.66, z - 0.12], [x - 0.2, 1.02, z - 0.16], 0.012, 0.01, C.leafDark).ball(0.055, C.rose, x - 0.2, 1.06, z - 0.16, { sy: 1.5 }, 7);
}
function flower(b: Bag) {
	for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) {
		const a = (i / 7) * Math.PI * 2 + k * 0.45, r = k ? 0.05 : 0.1;
		b.any(new THREE.SphereGeometry(0.075, 6, 5), k ? "#f7b6c6" : C.rose, { x: Math.sin(a) * r, y: 0.05 + k * 0.03, z: Math.cos(a) * r, ry: a, rx: k ? -0.3 : 0.45, sx: 0.55, sy: k ? 1 : 0.35, sz: k ? 0.35 : 1.1 });
	}
	b.ball(0.04, C.mustard, 0, 0.09, 0, {}, 7);
}
/** Quất Tết tỉa hình nón, chậu men lam. */
function kumquat(b: Bag, x: number, z: number) {
	const rnd = dice(17);
	pot(b, x, 0, z, 0.3, 0.42, VN.china); b.cyl(0.303, 0.29, 0.07, C.indigo, x, 0.16, z, 14).cyl(0.045, 0.05, 0.3, C.woodDark, x, 0.4, z, 7);
	for (const [y, r] of [[0.72, 0.4], [0.98, 0.34], [1.22, 0.27], [1.44, 0.19], [1.62, 0.11]]) {
		const n = Math.max(1, Math.round(r * 18));
		for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + y; b.ball(0.13 + r * 0.16, i % 2 ? C.leafDark : C.leaf, x + Math.sin(a) * r * 0.62, y + rnd() * 0.05, z + Math.cos(a) * r * 0.62, { sy: 0.85 }, 6); }
		for (let i = 0; i < n * 2.2; i++) { const a = i * 2.4 + y * 3; b.ball(0.045, i % 5 ? VN.kumquat : C.mustard, x + Math.sin(a) * (r * 0.72 + 0.13), y + (rnd() - 0.5) * 0.17, z + Math.cos(a) * (r * 0.72 + 0.13), {}, 6); }
	}
	b.box(0.05, 0.2, 0.012, C.red, x + 0.24, 0.52, z + 0.32, { ry: 0.7 });
}
/** Cây mai vàng thế xoè, chậu sành. */
function mai(b: Bag, x: number, z: number) {
	const rnd = dice(23), wood = "#7a5a48", tips: number[][] = [];
	pot(b, x, 0, z, 0.42, 0.5, C.clay); b.cyl(0.425, 0.41, 0.06, tone(C.clay, 0.8), x, 0.2, z, 16);
	const grow = (p: number[], a: number, lean: number, l: number, r: number, deep: number) => {
		const q = [p[0] + Math.sin(a) * Math.sin(lean) * l, p[1] + Math.cos(lean) * l, p[2] + Math.cos(a) * Math.sin(lean) * l];
		b.limb(p, q, r, r * 0.68, wood, deep ? 6 : 4);
		if (deep < 2) for (const k of [0.45, 0.75]) tips.push(p.map((v, i) => v + (q[i] - v) * k));
		if (!deep) { tips.push(q); return; }
		for (let i = 0; i < 3; i++) grow(q, a + (i - 1) * 1.5 + (rnd() - 0.5) * 0.7, Math.min(1.35, lean * 0.5 + 0.4 + rnd() * 0.45), l * (0.66 + rnd() * 0.14), r * 0.64, deep - 1);
	};
	grow([x, 0.45, z], 0.6, 0.18, 0.62, 0.085, 3);
	tips.forEach((p, i) => {
		const q = p.map(v => v + (rnd() - 0.5) * 0.09);
		if (i % 5 === 4) b.ball(0.06, C.leaf, q[0], q[1], q[2], { sy: 0.5, ry: i }, 5);
		else {
			const r = 0.062 + rnd() * 0.022, rx = (rnd() - 0.2) * 1.2, rz = (rnd() - 0.8) * 1.2;
			b.any(new THREE.CylinderGeometry(r, r * 0.3, 0.035, 5), i % 4 ? VN.mai : "#ffe27a", { x: q[0], y: q[1], z: q[2], rx, rz }).any(new THREE.CylinderGeometry(r * 0.32, r * 0.32, 0.05, 5), VN.kumquat, { x: q[0], y: q[1], z: q[2], rx, rz });
		}
	});
	for (let i = 0; i < 7; i++) b.any(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 5), VN.mai, { x: x + Math.sin(i * 2.4) * (0.5 + rnd() * 0.3), y: 0.006, z: z + Math.cos(i * 2.4) * (0.5 + rnd() * 0.3) });
}
/** Đèn lồng nhỏ để bàn. */
function lantern(b: Bag, x: number, y: number, z: number) {
	b.cyl(0.07, 0.07, 0.03, C.woodDark, x, y, z, 10).ball(0.12, C.red, x, y + 0.14, z, { sy: 0.95 }, 10).cyl(0.06, 0.06, 0.03, C.woodDark, x, y + 0.245, z, 10).cyl(0.121, 0.121, 0.02, C.mustard, x, y + 0.13, z, 12);
}

/** Kệ sách cao dọc tường tây: x < 0.93, z 9.4 tới 13.6. */
function shelves(b: Bag) {
	const rnd = dice(5), z0 = 9.44, z1 = 13.56, H = 2.16, D = 0.8, bay = (z1 - z0) / 3, levels = [0.1, 0.62, 1.13, 1.64];
	b.box(0.04, H, z1 - z0, C.woodDark, 0.03, 0, (z0 + z1) / 2);
	b.box(D + 0.06, 0.06, z1 - z0 + 0.06, C.wood, D / 2 + 0.02, H, (z0 + z1) / 2, { r: 0.02 }).box(D, 0.1, z1 - z0, C.woodDark, D / 2, 0, (z0 + z1) / 2);
	for (let i = 0; i <= 3; i++) b.box(D, H, 0.06, C.wood, D / 2 + 0.01, 0, z0 + i * bay + (i === 0 ? 0.03 : i === 3 ? -0.03 : 0));
	for (let i = 0; i < 3; i++) for (let l = 0; l < 4; l++) {
		const y = levels[l] + 0.035, a = z0 + i * bay + 0.05, end = a + bay - 0.1;
		if (l) b.box(D, 0.035, bay, C.woodLight, D / 2, levels[l], z0 + (i + 0.5) * bay);
		else b.box(D, 0.035, bay, C.woodLight, D / 2, 0.1, z0 + (i + 0.5) * bay);
		const kind = (i * 4 + l * 5) % 7;
		let z = a + 0.02;
		if (kind === 2) { // hộp lưu trữ
			for (const c of [C.teal, C.mustard, C.coral]) { b.box(0.6, 0.34, 0.36, c, 0.44, y, z + 0.19, { r: 0.02 }).box(0.01, 0.09, 0.18, C.cream, 0.745, y + 0.17, z + 0.19); z += 0.4; }
			continue;
		}
		if (kind === 5) { // bìa còng cùng cỡ
			for (; z + 0.12 < end; z += 0.115) b.box(0.56, 0.4, 0.1, [C.teal, C.coral, C.plum, C.mustard][Math.floor((z - a) / 0.35) % 4], 0.46, y, z + 0.05).box(0.006, 0.12, 0.06, C.cream, 0.742, y + 0.2, z + 0.05);
			continue;
		}
		const gap = a + (0.25 + rnd() * 0.45) * bay; // chừa một khoảng cho món trang trí
		let filled = false;
		while (z < end - 0.05) {
			if (!filled && z > gap) {
				const c = z + 0.17, pick = (i + l * 3) % 5;
				if (pick === 0) (l ? mascot(b, 0.55, y, c, 1.15, Math.PI / 2) : lantern(b, 0.5, y, c));
				else if (pick === 1) b.ball(0.13, "#5b9fc9", 0.5, y + 0.21, c, {}, 12).any(new THREE.TorusGeometry(0.15, 0.012, 5, 16, Math.PI * 1.2), C.mustard, { x: 0.5, y: y + 0.21, z: c, rz: -1.8 }).cyl(0.02, 0.08, 0.07, C.wood, 0.5, y, c, 10);
				else if (pick === 2) pile(b, 0.5, y, c, 5, rnd);
				else b.cyl(0.06, 0.1, 0.05, C.mustard, 0.5, y, c, 10).cyl(0.1, 0.04, 0.17, C.mustard, 0.5, y + 0.05, c, 10).ball(0.05, "#ffe08a", 0.5, y + 0.22, c, {}, 6);
				z += 0.36; filled = true;
				continue;
			}
			const w = 0.045 + rnd() * 0.05, h = 0.29 + rnd() * 0.13, d = 0.46 + rnd() * 0.1, c = BOOKS[Math.floor(rnd() * BOOKS.length)];
			b.box(d, h, w, c, 0.78 - d / 2 - 0.04, y, z + w / 2);
			if (rnd() < 0.5) b.box(0.004, 0.03, w * 0.96, C.cream, 0.743, y + h * 0.72, z + w / 2);
			z += w + 0.006;
		}
	}
	vine(b, 0.62, H + 0.06, 9.85, 0.75, 4, 1, 0);
	b.box(0.42, 0.24, 0.5, "#d9b48a", 0.45, H + 0.06, 10.7, { r: 0.01, ry: 0.1 }).box(0.43, 0.02, 0.1, "#f1ddbf", 0.45, H + 0.29, 10.7, { ry: 0.1 });
	cactus(b, 0.48, H + 0.06, 11.5, 1.5, 1);
	mascot(b, 0.5, H + 0.06, 11.98, 1.35, 1.1);
	pile(b, 0.5, H + 0.06, 12.5, 4, rnd);
	hat(b, 0.5, H + 0.24, 12.5, 0.24);
	vine(b, 0.62, H + 0.06, 13.15, 0.5, 8, 1, 0);
}

function lampWall(o: Out, x: number, y: number) {
	o.solid.box(0.1, 0.16, 0.05, C.woodDark, x, y - 0.05, 0.02).cyl(0.012, 0.012, 0.18, C.woodDark, x, y + 0.02, 0.12, 6, { rx: Math.PI / 2 });
	o.lit.any(new THREE.CylinderGeometry(0.06, 0.13, 0.17, 14, 1), "#ffe3ad", { x, y: y + 0.03, z: 0.22 });
	o.halo.north(x, y - 0.1, 0.022, 1.7, 1.9, ROUND, WARM, 0.6);
}

/** Máy pha cà phê kiểu quán cũ. */
function coffee(b: Bag, x: number, y: number, z: number) {
	const red = C.clay, steel = "#c9ced3";
	b.box(0.6, 0.07, 0.56, "#4a4450", x, y, z, { r: 0.02 }).box(0.5, 0.02, 0.24, steel, x, y + 0.07, z + 0.14);
	b.box(0.58, 0.44, 0.26, red, x, y + 0.06, z - 0.14, { r: 0.05 }).box(0.6, 0.2, 0.54, red, x, y + 0.42, z, { r: 0.07 });
	b.box(0.61, 0.025, 0.55, steel, x, y + 0.43, z, { r: 0.01 }).box(0.5, 0.26, 0.012, "#f7ead6", x, y + 0.12, z - 0.004);
	for (const s of [-0.13, 0.13]) {
		b.cyl(0.055, 0.065, 0.08, steel, x + s, y + 0.35, z + 0.14, 12).cyl(0.014, 0.014, 0.17, C.woodDark, x + s, y + 0.3, z + 0.27, 6, { rx: Math.PI / 2 }).cyl(0.01, 0.01, 0.05, steel, x + s, y + 0.3, z + 0.14, 6);
	}
	spark(b, x, y + 0.25, z + 0.004, 0.085);
	mug(b, x - 0.13, y + 0.09, z + 0.14, C.white, 0.85);
	b.cyl(0.055, 0.055, 0.02, C.white, x, y + 0.52, z + 0.275, 14, { rx: Math.PI / 2 }).box(0.006, 0.04, 0.004, C.bad, x + 0.008, y + 0.515, z + 0.29, { rz: -0.6 });
	for (const [i, c] of [C.good, C.mustard].entries()) for (const s of [-1, 1]) b.cyl(0.018, 0.018, 0.02, c, x + s * (0.13 + i * 0.07), y + 0.52, z + 0.275, 8, { rx: Math.PI / 2 });
	b.box(0.56, 0.015, 0.4, steel, x, y + 0.62, z - 0.02).cyl(0.012, 0.012, 0.54, steel, x, y + 0.42, z + 0.19, 6, { rz: Math.PI / 2 });
	for (let i = 0; i < 4; i++) mug(b, x - 0.2 + i * 0.13, y + 0.635, z - 0.08 + (i % 2) * 0.12, [C.cream, C.mustard, C.cream, C.teal][i], 0.8);
	b.cyl(0.012, 0.012, 0.24, steel, x + 0.27, y + 0.2, z + 0.2, 6, { rz: 0.1 });
}
