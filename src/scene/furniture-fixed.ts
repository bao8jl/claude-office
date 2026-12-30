// Đồ đứng yên của từng góc: bếp, cây nước, góc tiếp khách, kệ tài liệu, cây cối.
import * as THREE from "three";
import { CAT_BED, DOG_BED, rowShelves } from "../sim/layout.ts";
import { Bag, blade, BOOKS, cactus, cup, dice, GREEN, mascot, mug, phin, pile, ROUND, sansevieria, spark, teapot, togo, tone, vine, VN, WARM, type Color, type Out } from "./furniture-kit.ts";
import { C } from "./palette.ts";

export const LAMPS = { garden: [3.6, 2.4, 3.2], lounge: [22.25, 1.9, 0.72], kitchen: [13.2, 2.9, 1.7] } as const;
const flat = { rx: Math.PI / 2 };

/** Mọi đồ đứng yên, không phụ thuộc số dãy bàn. */
export function fixed(o: Out) {
	kitchen(o);
	water(o.solid);
	lounge(o);
	const b = o.solid;
	fiddle(o, 17.55, 0.62);
	monstera(o, 9.62, 5.85);
	olive(o, 22.4, 5.8);
	// Thảm len tròn giữa phòng, bông hoa Claude ở giữa
	const ring = (r: number, c: Color, y: number) => b.cyl(r, r, 0.02, c, 14, y, 5.7, 44);
	ring(2.2, C.linen, 0); ring(2.0, C.clay, 0.004); ring(1.95, C.linen, 0.007);
	spark(b, 14, 0.029, 5.7, 1.3, C.clay, { rx: -Math.PI / 2, sz: 0.03 });
	// Lối vào: giá cắm ô, đôi dép tổ ong
	b.cyl(0.13, 0.13, 0.46, C.black, 0.22, 0, 9.12, 12);
	for (const [i, c] of [C.clay, C.forest].entries()) b.cyl(0.012, 0.012, 0.95, C.black, 0.18 + i * 0.07, 0.05, 9.1 + i * 0.05, 5, { rx: i ? 0.08 : -0.08 }).any(new THREE.ConeGeometry(0.05, 0.55, 7), c, { x: 0.18 + i * 0.07, y: 0.66, z: 9.1 + i * 0.05, rx: Math.PI + (i ? 0.08 : -0.08) });
	for (const s of [0, 1]) b.sub(0.3 + s * 0.02, 0.012, 6.46 + s * 0.135, Math.PI / 2 + s * 0.06, 1, slipper);
	shelves(o);
}
/** Dép tổ ong: đế vàng ngà, quai to có lỗ. */
function slipper(b: Bag) {
	const c = "#ead9a4";
	b.box(0.115, 0.035, 0.3, c, 0, 0, 0, { r: 0.017 }).any(new THREE.CylinderGeometry(0.062, 0.066, 0.12, 9, 1, true, -Math.PI / 2, Math.PI), c, { y: 0.02, z: 0.055, rx: 0, ry: Math.PI / 2, rz: Math.PI / 2 });
	for (let i = 0; i < 5; i++) b.any(new THREE.CircleGeometry(0.009, 5), "#a48f58", { x: (i - 2) * 0.02, y: 0.084 - Math.abs(i - 2) * 0.006, z: 0.055 + (i % 2 ? 0.02 : -0.015), rx: -Math.PI / 2 });
}

/** Khay gỗ bày ấm và bốn chén. */
function teaTray(b: Bag, x: number, y: number, z: number, ry: number) {
	b.cyl(0.3, 0.29, 0.025, C.oakDark, x, y, z, 18).cyl(0.27, 0.27, 0.004, C.oak, x, y + 0.024, z, 18);
	teapot(b, x - 0.05, y + 0.028, z - 0.05, ry);
	for (const [i, k] of [[0.16, 0.04], [0.06, 0.18], [-0.12, 0.17]]) cup(b, x + i, y + 0.028, z + k);
}

function kitchen(o: Out) {
	const b = o.solid, CT = 0.88, x0 = 11.08, x1 = 15.58, D = 1.72, mid = (x0 + x1) / 2;
	fridge(o, FRIDGE.x, FRIDGE.z);
	// Quầy: chân thụt đen, cánh gỗ sồi tay nắm rãnh, mặt đá sáng
	b.box(x1 - x0 - 0.1, 0.1, D - 0.2, C.black, mid, 0, D / 2 - 0.05).box(x1 - x0, 0.72, D - 0.08, C.oakDark, mid, 0.09, D / 2 - 0.02);
	for (let i = 0; i < 6; i++) {
		const w = (x1 - x0) / 6, x = x0 + (i + 0.5) * w, c = i === 2 || i === 3 ? C.sage : C.oak;
		if (i === 5) for (const y of [0.12, 0.34, 0.56]) b.box(w - 0.03, 0.2, 0.04, c, x, y, D - 0.04, { r: 0.01 }).box(w - 0.3, 0.018, 0.02, C.black, x, y + 0.165, D - 0.015);
		else b.box(w - 0.03, 0.64, 0.04, c, x, 0.12, D - 0.04, { r: 0.012 }).box(0.018, 0.24, 0.02, C.black, x + (i % 2 ? -1 : 1) * (w / 2 - 0.07), 0.46, D - 0.015);
	}
	b.box(x1 - x0 + 0.06, 0.07, D + 0.04, "#f1ede5", mid, CT - 0.07, D / 2, { r: 0.02 });
	for (let i = 0, r = dice(3); i < 60; i++) b.box(0.03 + r() * 0.03, 0.002, 0.02 + r() * 0.02, [C.stone, "#c9a98a", C.concrete][i % 3], x0 + 0.1 + r() * (x1 - x0 - 0.2), CT, 0.1 + r() * (D - 0.2), { ry: r() * 3 });
	// Tường bếp ốp gạch thẻ trắng xếp dọc
	for (let i = 0; i < 24; i++) b.box(0.178, 0.42, 0.026, i % 3 ? "#eef0ea" : "#dfe6de", x0 + 0.1 + i * 0.187, CT + 0.012, 0.0135);
	b.box(x1 - x0, 0.025, 0.035, C.black, mid, CT + 0.45, 0.018);
	teaCorner(o, 11.72, CT);
	// Bồn rửa và vòi cổ ngỗng đen
	const S = 12.98;
	b.box(0.9, 0.012, 0.74, C.steel, S, CT, 0.98).box(0.82, 0.004, 0.62, tone(C.steel, 0.62), S, CT + 0.011, 1.0).box(0.68, 0.004, 0.48, tone(C.steel, 0.85), S, CT + 0.014, 1.0).cyl(0.045, 0.045, 0.006, VN.iron, S, CT + 0.016, 1.0, 10);
	b.tube([[S, CT, 0.56], [S, CT + 0.34, 0.56], [S, CT + 0.45, 0.68], [S, CT + 0.42, 0.84], [S, CT + 0.32, 0.87]], 0.022, C.black, 10, 6).box(0.09, 0.02, 0.02, C.black, S + 0.06, CT + 0.1, 0.56);
	b.cyl(0.045, 0.05, 0.17, C.forest, S - 0.34, CT, 0.42, 9).cyl(0.014, 0.014, 0.06, C.black, S - 0.34, CT + 0.17, 0.42, 5);
	riceCooker(b, 13.78, CT, 0.52);
	fruit(b, 13.78, CT, 1.25);
	coffee(b, 14.4, CT, 1.2);
	kettle(b, 15.3, CT, 0.45);
	b.cyl(0.075, 0.09, 0.2, C.black, 15.02, CT, 0.42, 10).cyl(0.085, 0.075, 0.13, "#8a6a55", 15.02, CT + 0.2, 0.42, 10).cyl(0.088, 0.088, 0.03, C.black, 15.02, CT + 0.33, 0.42, 10); // máy xay
	phin(b, 15.1, CT, 1.14, 1.1); phin(b, 15.34, CT, 1.3, 1.1); togo(b, 15.08, CT, 1.42, C.clay);
	// Kệ gỗ sồi treo tường: chén đĩa, hũ, dãy cốc
	const sx = 15.18;
	for (const y of [2.12, 2.74]) b.box(1.4, 0.045, 0.32, C.oak, sx, y, 0.17, { r: 0.01 });
	for (const s of [-1, 1]) b.box(0.025, 0.9, 0.025, C.black, sx + s * 0.62, 2.0, 0.3).box(0.025, 0.9, 0.025, C.black, sx + s * 0.62, 2.0, 0.02);
	for (let i = 0; i < 4; i++) b.cyl(0.12, 0.07, 0.035, i % 2 ? VN.china : C.sage, sx - 0.45, 2.165 + i * 0.03, 0.18, 12);
	for (const [i, c] of [VN.coffee, C.mustard, C.leafDark].entries()) b.cyl(0.066, 0.066, 0.16, c, sx - 0.2 + i * 0.17, 2.165, 0.18, 10).cyl(0.07, 0.07, 0.03, C.oakDark, sx - 0.2 + i * 0.17, 2.325, 0.18, 10);
	for (let i = 0; i < 3; i++) mug(b, sx + 0.3 + i * 0.13, 2.165, 0.12 + (i % 2) * 0.12, [C.clay, C.linen, C.forest][i], 0.95);
	mascot(b, sx - 0.45, 2.785, 0.18, 1.1); vine(b, sx + 0.48, 2.785, 0.18, 0.5, 6, 0, 1); pile(b, sx + 0.02, 2.785, 0.18, 3, dice(9));
	o.halo.flat(13.9, 0.05, 2.9, 7, 4.4, ROUND, WARM, 0.36);
	for (const x of [12, 13.4, 14.8]) o.halo.flat(x, CT + 0.032, 1.1, 1.7, 1.5, ROUND, WARM, 0.4);
}

/** Chỗ pha trà: bình trà đá có vòi, ấm trên đế, hộp trà, ly và chén. */
function teaCorner(o: Out, x: number, y: number) {
	const b = o.solid, glass = "#d3e8e6";
	b.box(1.16, 0.025, 0.62, C.oakDark, x + 0.02, y, 1.32, { r: 0.01 });
	const T = y + 0.025, jx = x - 0.34, jz = 1.26;
	// Bình trà đá: thấy nước trà, đá viên, lát chanh; vòi hướng ra ngoài
	b.cyl(0.165, 0.165, 0.1, C.black, jx, T, jz, 14).cyl(0.16, 0.16, 0.27, VN.tea, jx, T + 0.1, jz, 14).cyl(0.163, 0.163, 0.08, glass, jx, T + 0.37, jz, 14).cyl(0.17, 0.17, 0.035, C.oak, jx, T + 0.45, jz, 14).cyl(0.025, 0.025, 0.03, C.black, jx, T + 0.485, jz, 7);
	for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.1; if (i % 2) b.box(0.05, 0.045, 0.05, "#f3ddc0", jx + Math.sin(a) * 0.13, T + 0.3, jz + Math.cos(a) * 0.13, { ry: a, r: 0.008 }); else b.cyl(0.045, 0.045, 0.01, "#f6d64f", jx + Math.sin(a) * 0.158, T + 0.24, jz + Math.cos(a) * 0.158, 9, { rx: Math.PI / 2, rz: 0 }); }
	b.cyl(0.017, 0.017, 0.09, VN.chrome, jx, T + 0.09, jz + 0.2, 7, flat).box(0.028, 0.06, 0.028, C.black, jx, T + 0.14, jz + 0.235);
	b.cyl(0.13, 0.13, 0.025, C.black, x + 0.1, T, 1.2, 14);
	teapot(b, x + 0.1, T + 0.025, 1.2, -0.5, 1.2, C.forest);
	for (const [i, k] of [[0.02, 0.27], [0.18, 0.3], [0.33, 0.24]]) cup(b, x + i, T, 1.2 + k, 1.15);
	for (const [i, k] of [[-0.12, 0.26], [0.45, 0.02]]) b.cyl(0.052, 0.042, 0.1, VN.tea, x + i, T, 1.22 + k, 10).cyl(0.056, 0.052, 0.045, glass, x + i, T + 0.1, 1.22 + k, 10);
	for (const [i, c, h] of [[-0.44, C.leafDark, 0.22], [-0.25, C.clay, 0.18], [-0.07, C.mustard, 0.2]] as [number, string, number][]) b.cyl(0.078, 0.078, h, c, x + i, y, 0.42, 12).cyl(0.08, 0.08, 0.03, C.black, x + i, y + h, 0.42, 12).box(0.09, 0.07, 0.006, C.linen, x + i, y + h * 0.35, 0.499);
	for (let i = 0; i < 4; i++) b.cyl(0.042, 0.054, 0.12, i % 2 ? glass : "#e3f1ef", x + 0.2 + (i % 2) * 0.13, y, 0.38 + (i >> 1) * 0.14, 9);
}

export const FRIDGE = { x: 10.36, z: 0.74, w: 1.16, color: "#8fb0a4" };
/** Tủ lạnh hai ngăn; ngăn dưới rỗng, có đồ uống, cánh là lưới riêng (fridgeDoor). */
function fridge(o: Out, x: number, z: number) {
	const b = o.solid, c = FRIDGE.color, inside = "#f2f6f4";
	b.box(1.16, 0.6, 1.06, c, x, 1.45, z, { r: 0.05, q: 2 }).box(0.98, 0.1, 0.9, C.black, x, 0, z);
	b.box(1.14, 0.06, 0.94, c, x, 0.07, z - 0.05).box(1.14, 0.04, 0.92, tone(c, 0.6), x, 1.42, z - 0.05).box(0.07, 1.32, 0.94, c, x - 0.535, 0.1, z - 0.05).box(0.07, 1.32, 0.94, c, x + 0.535, 0.1, z - 0.05).box(1.04, 1.32, 0.06, inside, x, 0.12, z - 0.4).box(0.02, 1.3, 0.86, inside, x - 0.49, 0.12, z - 0.02);
	for (const y of [0.13, 0.52, 0.93]) b.box(1, 0.025, 0.78, "#d3e4e4", x, y, z - 0.02);
	// Dừa tươi, lon nước ngọt, chai nước, hộp
	for (const u of [-0.28, 0, 0.28]) b.ball(0.125, C.leaf, x + u, 0.27, z + 0.16, { sy: 0.95 }).cyl(0.06, 0.075, 0.04, "#f6ecd2", x + u, 0.375, z + 0.16, 8);
	for (let i = 0; i < 8; i++) b.cyl(0.052, 0.052, 0.17, [C.bad, C.teal, C.mustard, C.bad][i % 4], x - 0.36 + (i % 4) * 0.15, 0.55, z + 0.05 + (i >> 2) * 0.16, 8);
	b.box(0.2, 0.15, 0.24, C.cream, x + 0.33, 0.55, z + 0.12, { r: 0.02 }).box(0.205, 0.05, 0.245, C.rose, x + 0.33, 0.6, z + 0.12);
	for (let i = 0; i < 4; i++) b.cyl(0.055, 0.055, 0.2, "#a9d8ee", x - 0.34 + i * 0.14, 0.955, z + 0.18, 8).cyl(0.022, 0.05, 0.06, "#a9d8ee", x - 0.34 + i * 0.14, 1.155, z + 0.18, 8).cyl(0.025, 0.025, 0.03, "#4d8fd6", x - 0.34 + i * 0.14, 1.21, z + 0.18, 7);
	b.cyl(0.11, 0.09, 0.13, C.mustard, x + 0.3, 0.955, z + 0.16, 12);
	o.lit.box(0.7, 0.03, 0.12, "#fffbe8", x, 1.375, z + 0.3);
	b.box(0.035, 0.34, 0.035, C.black, x + 0.45, 1.55, z + 0.55);
	spark(b, x - 0.05, 1.74, z + 0.535, 0.1);
	b.box(0.5, 0.26, 0.4, "#cfa877", x - 0.2, 2.05, z, { r: 0.01, ry: 0.1 }); vine(b, x + 0.22, 2.05, z + 0.42, 0.3, 5, 0, 1);
}
/** Cánh ngăn dưới: bản lề ở x = 0 bên trái, mở về phía người đứng; mặt trong có khay chai. */
export function fridgeDoor(): THREE.BufferGeometry {
	const b = new Bag(), w = FRIDGE.w, m = w / 2;
	b.box(w, 1.33, 0.12, FRIDGE.color, m, 0.08, 0.06, { r: 0.035, q: 2 }).box(0.035, 0.5, 0.035, C.black, w - 0.13, 0.82, 0.14);
	b.box(w - 0.16, 1.18, 0.02, "#f2f6f4", m, 0.16, -0.008);
	for (const y of [0.3, 0.75]) { b.box(w - 0.24, 0.11, 0.12, "#d3e4e4", m, y, -0.07); for (let i = 0; i < 4; i++) b.cyl(0.045, 0.045, 0.24, [C.good, "#a9d8ee", C.mustard, C.rose][(i + (y > 0.5 ? 1 : 0)) % 4], m - 0.33 + i * 0.22, y + 0.03, -0.07, 8); }
	for (const [u, y, k, r] of [[0.46, 1.08, C.mustard, 0.1], [0.72, 0.92, C.rose, -0.12], [0.3, 0.86, C.cream, 0.08]] as [number, number, string, number][]) b.box(0.17, 0.17, 0.006, k, u, y, 0.122, { rz: r }).ball(0.016, C.black, u, y + 0.145, 0.13, {}, 6);
	return b.geometry();
}
function riceCooker(b: Bag, x: number, y: number, z: number) {
	b.box(0.46, 0.3, 0.42, C.linen, x, y, z, { r: 0.1, q: 2 }).box(0.36, 0.02, 0.32, tone(C.linen, 0.85), x, y + 0.295, z, { r: 0.009 }).box(0.2, 0.09, 0.012, C.black, x, y + 0.1, z + 0.209).box(0.08, 0.03, 0.004, "#7fe0c8", x - 0.03, y + 0.135, z + 0.216).box(0.2, 0.025, 0.06, C.black, x, y + 0.31, z, { r: 0.01 });
}
function kettle(b: Bag, x: number, y: number, z: number) {
	b.cyl(0.12, 0.12, 0.025, C.black, x, y, z, 12).cyl(0.085, 0.115, 0.24, C.steel, x, y + 0.028, z, 14).cyl(0.07, 0.086, 0.03, C.black, x, y + 0.268, z, 12).limb([x + 0.09, y + 0.17, z + 0.03], [x + 0.16, y + 0.24, z + 0.05], 0.03, 0.018, C.steel, 6).tube([[x - 0.08, y + 0.26, z], [x - 0.17, y + 0.24, z], [x - 0.17, y + 0.1, z], [x - 0.11, y + 0.07, z]], 0.014, C.black, 7, 5);
}
/** Tô trái cây: thanh long, xoài, chuối. */
function fruit(b: Bag, x: number, y: number, z: number) {
	b.lathe([[0, 0], [0.12, 0], [0.25, 0.11], [0.27, 0.11], [0.15, 0.02], [0, 0.03]], VN.china, x, y, z, 16);
	b.ball(0.115, "#e0457b", x - 0.09, y + 0.16, z + 0.05, { sx: 1.2 });
	for (let i = 0; i < 6; i++) b.any(new THREE.ConeGeometry(0.024, 0.085, 4), C.leaf, { x: x - 0.09 + Math.sin(i * 2.4) * 0.1, y: y + 0.19 + (i % 3) * 0.035, z: z + 0.05 + Math.cos(i * 2.4) * 0.09, rx: Math.cos(i * 2.4) * 0.7, rz: -Math.sin(i * 2.4) * 0.7 });
	b.ball(0.09, C.mustard, x + 0.11, y + 0.15, z + 0.09, { sx: 1.25, ry: 0.5 }).ball(0.09, "#f3a63c", x + 0.02, y + 0.15, z - 0.12, { sx: 1.3, ry: -0.4 });
	for (let i = 0; i < 4; i++) b.tube([[x + 0.17, y + 0.28, z - 0.1], [x + 0.13 - i * 0.035, y + 0.29, z + i * 0.045], [x + 0.02 - i * 0.02, y + 0.22, z + 0.1 + i * 0.035]], 0.03, C.mustard, 5, 5);
}

function water(b: Bag) {
	const x = 16.5, z = 0.7;
	b.box(0.5, 1.0, 0.5, "#f4f2ee", x, 0.02, z, { r: 0.04, q: 2 }).box(0.42, 0.36, 0.02, C.black, x, 0.6, z + 0.245, { r: 0.008 }).box(0.36, 0.025, 0.14, C.steel, x, 0.56, z + 0.3).box(0.4, 0.42, 0.012, "#e3e0da", x, 0.1, z + 0.247);
	b.box(0.05, 0.06, 0.08, "#4d8fd6", x - 0.09, 0.82, z + 0.27).box(0.05, 0.06, 0.08, C.bad, x + 0.09, 0.82, z + 0.27).cyl(0.15, 0.19, 0.05, C.black, x, 1.02, z, 16);
	// Bình 20 lít
	b.lathe([[0.07, 0], [0.19, 0.07], [0.205, 0.12], [0.205, 0.2], [0.19, 0.22], [0.205, 0.24], [0.205, 0.44], [0.13, 0.52], [0, 0.53]], "#79bce6", x, 1.06, z, 16);
	b.cyl(0.055, 0.045, 0.34, C.white, x + 0.31, 0.5, z + 0.02, 9);
}

function lounge(o: Out) {
	const b = o.solid;
	// Thảm dệt chữ nhật
	b.box(4.7, 0.016, 3.5, C.linen, 20.1, 0, 2.95, { r: 0.006 });
	for (const [z, w, c] of [[1.42, 0.06, C.clay], [1.6, 0.025, C.clay], [4.48, 0.06, C.clay], [4.3, 0.025, C.clay]] as [number, number, string][]) b.box(4.5, 0.004, w, c, 20.1, 0.015, z);
	sofa(b);
	b.sub(22.06, 0, 3.3, -Math.PI / 2, 1, armchair);
	// Bàn trà: mặt sồi, khung thép đen
	const x = 19.2, z = 3.55, LT = 0.42;
	b.box(1.92, 0.06, 1.02, C.oak, x, LT - 0.06, z, { r: 0.025, q: 2 }).box(1.7, 0.02, 0.8, C.black, x, 0.13, z);
	for (const i of [-1, 1]) for (const k of [-1, 1]) b.box(0.035, LT - 0.05, 0.035, C.black, x + i * 0.86, 0, z + k * 0.42);
	pile(b, x + 0.45, 0.15, z + 0.1, 3, dice(3));
	teaTray(b, x - 0.5, LT, z + 0.02, 0.6); mascot(b, x + 0.66, LT, z - 0.2, 1.05, 0.7);
	b.box(0.44, 0.016, 0.3, C.steel, x + 0.2, LT, z - 0.14, { ry: 0.25, r: 0.006 }).box(0.2, 0.006, 0.28, C.rose, x + 0.62, LT, z + 0.24, { ry: 0.3 });
	b.sub(FAN.x, 0, FAN.z, FAN.ry, 1, fan);
	// Đèn cây chao vòm
	const [lx, ly, lz] = LAMPS.lounge, px = lx + 0.38;
	b.cyl(0.2, 0.2, 0.04, C.black, px, 0, lz, 16).tube([[px, 0.03, lz], [px, 1.5, lz], [px - 0.03, 2.05, lz], [px - 0.2, 2.24, lz], [lx, 2.2, lz], [lx, ly + 0.18, lz]], 0.018, C.black, 16, 5);
	b.any(new THREE.SphereGeometry(0.3, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2), C.black, { x: lx, y: ly - 0.08, z: lz, sy: 0.85 });
	o.lit.ball(0.17, "#ffdca3", lx, ly - 0.1, lz, { sy: 0.8 }, 12);
	o.halo.flat(lx - 1.0, 0.05, lz + 1.5, 6.4, 5.4, ROUND, WARM, 0.5).north(lx, ly - 0.2, 0.02, 2.4, 2.8, ROUND, WARM, 0.36);
	sansevieria(o, 21.55, 0, 0.42, 1.05, C.white);
	// Ổ mèo nỉ, bát ăn, bóng
	const { x: cx, z: cz } = CAT_BED;
	b.any(new THREE.TorusGeometry(0.37, 0.085, 7, 22), C.stone, { x: cx, y: 0.08, z: cz, ...flat }).cyl(0.36, 0.36, 0.05, tone(C.stone, 0.8), cx, 0.005, cz, 18).cyl(0.28, 0.28, 0.012, C.linen, cx, 0.05, cz, 16);
	b.box(0.26, 0.04, 0.56, C.oak, 22.74, 0, 6.82, { r: 0.012 });
	for (const [k, c] of [[6.95, "#a4623c"], [6.68, "#a9dbf7"]] as [number, string][]) b.cyl(0.1, 0.085, 0.045, C.white, 22.74, 0.035, k, 12).cyl(0.082, 0.082, 0.006, c, 22.74, 0.078, k, 10);
	b.ball(0.085, C.clay, 22.75, 0.085, 8.1);
	// Ổ chó: nệm xám viền phồng, thấp phía trước cho dễ bước vào
	const { x: dx, z: dz, w: dw, d: dd, top } = DOG_BED, felt = "#7d8b8f";
	b.box(dw - 0.1, top, dd - 0.1, C.linen, dx, 0, dz, { r: 0.03 }).box(dw, 0.17, 0.13, felt, dx, 0, dz - dd / 2 + 0.065, { r: 0.06, q: 2 });
	for (const s of [-1, 1]) b.box(0.13, 0.15, dd - 0.1, felt, dx + s * (dw / 2 - 0.065), 0, dz + 0.05, { r: 0.06, q: 2 });
	b.box(dw - 0.22, 0.09, 0.09, felt, dx, 0, dz + dd / 2 - 0.045, { r: 0.04, q: 2 });
}

/** Sofa vải ba chỗ: lưng thấp, nệm rời, gối ôm; mặt ngồi cao 0,46. */
function sofa(b: Bag) {
	const x = 19.7, W = 2.9, z0 = 0.58, z1 = 1.74, c = "#5f8f88", d = z1 - z0, z = (z0 + z1) / 2;
	for (const s of [-1, 1]) for (const k of [z0 + 0.12, z1 - 0.12]) b.cyl(0.025, 0.02, 0.12, C.black, x + s * (W / 2 - 0.14), 0, k, 6);
	b.box(W, 0.2, d, tone(c, 0.86), x, 0.11, z, { r: 0.05, q: 2 }).box(W, 0.62, 0.24, tone(c, 0.94), x, 0.22, z0 + 0.12, { r: 0.09, q: 2 });
	for (const s of [-1, 1]) {
		b.box(0.2, 0.42, d - 0.04, tone(c, 0.94), x + s * (W / 2 - 0.1), 0.2, z + 0.02, { r: 0.08, q: 2 });
		b.box(1.23, 0.17, 0.98, c, x + s * 0.62, 0.29, 1.27, { r: 0.06, q: 2 }).box(1.2, 0.44, 0.2, tone(c, 1.05), x + s * 0.61, 0.43, z0 + 0.3, { r: 0.09, q: 2, rx: -0.14 });
	}
	b.box(0.46, 0.44, 0.15, C.clay, x - 1.03, 0.45, z0 + 0.5, { r: 0.07, q: 2, rx: -0.3, ry: 0.25 }).box(0.46, 0.44, 0.15, C.linen, x + 1.03, 0.45, z0 + 0.5, { r: 0.07, q: 2, rx: -0.3, ry: -0.25 }).box(0.4, 0.38, 0.14, C.mustard, x, 0.45, z0 + 0.47, { r: 0.065, q: 2, rx: -0.3 });
	b.box(0.42, 0.02, 0.76, C.linen, x + 1.1, 0.455, 1.38).box(0.42, 0.24, 0.02, C.linen, x + 1.1, 0.23, 1.765); // khăn vắt
}
/** Ghế bành vải lông cừu ôm lưng; mặt quay về +Z. */
function armchair(b: Bag) {
	const c = "#efe4d2";
	for (let i = 0; i < 4; i++) b.cyl(0.022, 0.018, 0.14, C.oakDark, (i % 2 ? 1 : -1) * 0.32, 0, (i > 1 ? 1 : -1) * 0.3, 6);
	b.cyl(0.52, 0.47, 0.18, tone(c, 0.9), 0, 0.12, 0, 20).any(new THREE.SphereGeometry(0.47, 18, 8), C.clay, { y: 0.375, z: 0.05, sy: 0.18 });
	for (const [i, over] of [0.75, 0.55, 0.15, -0.5].entries()) b.any(new THREE.TorusGeometry(0.5 + i * 0.012, 0.1, 7, 18, Math.PI + over), tone(c, i % 2 ? 0.96 : 1), { y: 0.36 + i * 0.135, z: -i * 0.015, rx: -Math.PI / 2, rz: -over / 2 });
	for (const [i, over] of [0.75, 0.55, 0.15, -0.5].entries()) for (const s of [-1, 1]) b.ball(0.1, tone(c, i % 2 ? 0.96 : 1), s * Math.cos(over / 2) * (0.5 + i * 0.012), 0.36 + i * 0.135, Math.sin(over / 2) * (0.5 + i * 0.012) - i * 0.015, {}, 8);
	b.box(0.44, 0.38, 0.14, C.forest, 0, 0.44, -0.3, { r: 0.065, q: 2, rx: -0.22 });
}
/** Quạt cây, mặt quay về +Z; cánh là lưới riêng (fanBlades) để quay. */
export const FAN = { x: 17.78, z: 2.95, ry: 0.85, y: 1.14, d: 0.12 };
function fan(b: Bag) {
	b.cyl(0.21, 0.23, 0.035, C.linen, 0, 0, 0, 18).cyl(0.02, 0.024, 1.05, C.linen, 0, 0.03, 0, 8).box(0.13, 0.13, 0.2, C.linen, 0, 1.075, -0.06, { r: 0.05, q: 2 });
	for (const [r, z] of [[0.31, 0.1], [0.3, 0.16], [0.16, 0.185]]) b.any(new THREE.TorusGeometry(r, 0.01, 4, 24), C.black, { y: 1.14, z });
	for (let i = 0; i < 6; i++) b.box(0.6, 0.007, 0.007, C.black, 0, 1.1365, 0.175, { rz: (i * Math.PI) / 6 });
	b.cyl(0.05, 0.05, 0.02, C.clay, 0, 1.13, 0.19, 10, flat);
}
export function fanBlades(): THREE.BufferGeometry {
	const b = new Bag();
	for (let i = 0; i < 5; i++) b.any(new THREE.SphereGeometry(0.13, 8, 4), "#cfd8d6", { x: Math.sin(i * 1.257) * 0.15, y: Math.cos(i * 1.257) * 0.15, rz: -i * 1.257, ry: 0.4, sx: 0.5, sz: 0.08 });
	return b.ball(0.045, C.black, 0, 0, 0.02, {}, 7).geometry();
}

// --- Cây trong nhà ----------------------------------------------------------------------------------------------------
/** Bàng Singapore: thân mảnh, lá to bầu, chậu bê tông. */
function fiddle(o: Out, x: number, z: number) {
	const rnd = dice(17), b = o.solid;
	b.cyl(0.34, 0.27, 0.5, C.concrete, x, 0, z, 18).cyl(0.31, 0.31, 0.01, "#4b3326", x, 0.485, z, 14);
	for (const [a, h] of [[0.4, 1.0], [2.6, 0.75], [4.4, 1.25]]) {
		const top = [x + Math.sin(a) * 0.14, 0.5 + h, Math.max(0.24, z + Math.cos(a) * 0.12)];
		b.limb([x, 0.45, z], top, 0.028, 0.018, "#7b5c48", 5);
		for (let i = 0; i < 12; i++) { const k = 0.35 + (0.65 * i) / 11, yaw = i * 2.4 + a, p = [x, 0.45, z].map((v, j) => v + (top[j] - v) * k), wallward = p[2] + Math.cos(yaw) * 0.3 < 0.1; blade(o.leaf, p, yaw, wallward ? 0.2 : 0.32 + rnd() * 0.08, 0.22, wallward ? 1.3 : 0.75, 1.0, i % 3 ? C.leafDark : "#6b9a55", [0.25, 0.8, 1, 0]); }
	}
}
/** Trầu bà lá xẻ trên giá thép. */
function monstera(o: Out, x: number, z: number) {
	const rnd = dice(23), b = o.solid;
	for (let i = 0; i < 4; i++) b.box(0.025, 0.36, 0.025, C.black, x + (i % 2 ? 0.2 : -0.2), 0, z + (i > 1 ? 0.2 : -0.2));
	b.cyl(0.28, 0.24, 0.4, C.white, x, 0.16, z, 18).cyl(0.255, 0.255, 0.01, "#4b3326", x, 0.545, z, 14);
	for (let i = 0; i < 15; i++) {
		const a = i * 2.4, k = i / 15, r = 0.36 - 0.2 * k, h = 0.72 + 0.5 * k + rnd() * 0.1, p = [x + Math.sin(a) * r, h, z + Math.cos(a) * r];
		b.limb([x, 0.55, z], p, 0.013, 0.009, "#7fa35a", 4); blade(o.leaf, p, a, 0.36, 0.32, 0.15 + k * 0.5, 1.1, GREEN[i % 4], [0.55, 1, 0.72, 0]);
	}
}
/** Cây ô liu thân mảnh tán tròn, chậu vuông. */
function olive(o: Out, x: number, z: number) {
	const rnd = dice(29), b = o.solid;
	b.box(0.56, 0.5, 0.56, "#dfd9cd", x, 0, z, { r: 0.03 }).box(0.48, 0.01, 0.48, "#4b3326", x, 0.495, z);
	b.limb([x, 0.48, z], [x + 0.05, 1.05, z - 0.02], 0.042, 0.034, "#8a7461", 6).limb([x + 0.05, 1.05, z - 0.02], [x - 0.12, 1.5, z + 0.06], 0.026, 0.016, "#8a7461", 5).limb([x + 0.05, 1.05, z - 0.02], [x + 0.2, 1.55, z - 0.1], 0.026, 0.016, "#8a7461", 5);
	for (const [i, [dx, y, dz, r]] of [[-0.14, 1.5, 0.08, 0.27], [0.2, 1.56, -0.12, 0.28], [0.04, 1.78, 0, 0.24], [0.1, 1.42, 0.2, 0.2]].entries()) {
		o.leaf.any(new THREE.IcosahedronGeometry(r * 0.8, 1), ["#7f9a72", "#8da67d"][i % 2], { x: x + dx, y, z: z + dz, sy: 0.85 });
		for (let k = 0; k < 44; k++) { const a = rnd() * 6.3, e = rnd() * 2.2 - 0.7, q = r * 0.76; blade(o.leaf, [x + dx + Math.sin(a) * Math.cos(e) * q, y + Math.sin(e) * q * 0.85, z + dz + Math.cos(a) * Math.cos(e) * q], a, 0.13, 0.045, e * 0.6 + 0.2, 0.6, ["#8fae7c", "#a9bf95", "#6f8f63"][k % 3], [0.5, 1, 0]); }
	}
}

interface Case { z0: number; z1: number; d: number; bays: number; levels: number[]; h: number; seed: number }
/** Một kệ sách dựa tường tây: khung thép đen, đợt gỗ sồi vào túi `b`; sách và đồ bày vào `f`, xếp từ đợt dưới lên. `seed` khác nhau thì đồ khác nhau. */
function bookcase(b: Bag, f: Bag, { z0, z1, d, bays, levels, h, seed }: Case) {
	const rnd = dice(seed + 5), bay = (z1 - z0) / bays, k = d / 0.8, mid = (z0 + z1) / 2, front = d - 0.058;
	b.box(0.03, h, z1 - z0 - 0.02, tone(C.oakDark, 0.8), 0.03, 0, mid);
	b.box(d + 0.04, 0.05, z1 - z0 + 0.04, C.oak, d / 2 + 0.02, h, mid, { r: 0.012 }).box(d, 0.08, z1 - z0, C.black, d / 2, 0, mid);
	for (let i = 0; i <= bays; i++) for (const x of [0.05, d - 0.01]) b.box(0.04, h, 0.04, C.black, x, 0, z0 + i * bay);
	for (let l = 0; l < levels.length; l++) for (let i = 0; i < bays; i++) b.box(d, 0.035, bay, C.oak, d / 2, levels[l], z0 + (i + 0.5) * bay);
	for (let l = 0; l < levels.length; l++) for (let i = 0; i < bays; i++) {
		const y = levels[l] + 0.035, a = z0 + i * bay + 0.05, end = a + bay - 0.1, kind = (i * 4 + l * 5 + seed) % 7;
		let z = a + 0.02;
		if (kind === 2) { // hộp lưu trữ
			for (const c of [C.linen, C.stone, C.clay]) { if (z + 0.36 > end) break; f.box(0.6 * k, 0.34, 0.36, c, front - 0.302 * k, y, z + 0.19, { r: 0.015 }).box(0.01, 0.07, 0.14, C.white, front + 0.001, y + 0.18, z + 0.19); z += 0.4; }
			continue;
		}
		if (kind === 5) { // bìa còng cùng cỡ
			for (; z + 0.12 < end; z += 0.115) f.box(0.56 * k, 0.4, 0.1, [C.forest, C.linen, C.black, C.clay][(Math.floor((z - a) / 0.35) + seed) % 4], front - 0.282 * k, y, z + 0.05).box(0.006, 0.12, 0.06, C.white, front, y + 0.2, z + 0.05);
			continue;
		}
		const gap = a + (0.25 + rnd() * 0.45) * bay; // chừa một khoảng cho món trang trí
		let filled = false;
		while (z < end - 0.05) {
			if (!filled && z > gap && z + 0.34 < end + 0.05) {
				const c = z + 0.17, x = 0.52 * k, pick = (i + l * 3 + seed) % 5;
				if (pick === 0) (l ? mascot(f, x, y, c, 1.15, Math.PI / 2) : helmet(f, x, y, c));
				else if (pick === 1) f.ball(0.13, "#5b9fc9", x, y + 0.21, c, {}, 12).any(new THREE.TorusGeometry(0.15, 0.01, 4, 16, Math.PI * 1.2), C.black, { x, y: y + 0.21, z: c, rz: -1.8 }).cyl(0.03, 0.08, 0.05, C.oakDark, x, y, c, 10);
				else if (pick === 2) pile(f, x, y, c, 5, rnd);
				else f.box(0.12, 0.05, 0.12, C.black, x, y, c).box(0.03, 0.22, 0.1, "#ffe08a", x, y + 0.05, c, { r: 0.01, ry: 0.3 });
				z += 0.36; filled = true;
				continue;
			}
			z = book(f, front, y, z, k, rnd);
		}
	}
}
/** Một cuốn sách dựng đứng, gáy ở `front`; trả về chỗ cho cuốn kế tiếp. */
function book(b: Bag, front: number, y: number, z: number, k: number, rnd: () => number): number {
	const w = 0.045 + rnd() * 0.05, h = 0.29 + rnd() * 0.13, d = (0.46 + rnd() * 0.1) * k, c = BOOKS[Math.floor(rnd() * BOOKS.length)];
	b.box(d, h, w, c, front + 0.002 - d / 2 - 0.004, y, z + w / 2);
	if (rnd() < 0.5) b.box(0.004, 0.03, w * 0.96, C.cream, front, y + h * 0.72, z + w / 2);
	return z + w + 0.006;
}
/** Kệ chính cạnh cửa ra vào, có từ đầu: x < 0.93, z 9.4 tới 13.6. */
function shelves(o: Out) {
	const b = o.solid, H = 2.16;
	bookcase(b, b, { z0: 9.44, z1: 13.56, d: 0.8, bays: 3, levels: [0.1, 0.62, 1.13, 1.64], h: H, seed: 0 });
	vine(b, 0.62, H + 0.05, 9.85, 0.75, 4, 1, 0);
	b.box(0.42, 0.24, 0.5, "#d9b48a", 0.45, H + 0.05, 10.7, { r: 0.01, ry: 0.1 }).box(0.43, 0.02, 0.1, "#f1ddbf", 0.45, H + 0.28, 10.7, { ry: 0.1 });
	cactus(b, 0.48, H + 0.05, 11.5, 1.5, 1, C.white);
	mascot(b, 0.5, H + 0.05, 11.98, 1.35, 1.1);
	helmet(b, 0.5, H + 0.05, 12.5, 1.25);
	vine(b, 0.62, H + 0.05, 13.15, 0.5, 8, 1, 0);
}
/** Kệ cao và kệ thấp dưới cửa sổ của dãy `row` (từ 1): [khung, sách]. */
export function rowLibrary(row: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
	const { tall, low } = rowShelves(row), b = new Bag(), f = new Bag(), rnd = dice(row + 40), levels = row % 2 ? [0.1, 0.62, 1.13, 1.64] : [0.1, 0.6, 1.08, 1.56, 2.04], h = levels.at(-1)! + 0.52, lh = 1.02, mid = (tall.z0 + tall.z1) / 2;
	bookcase(b, f, { ...low, bays: 2, levels: [0.08, 0.55], h: lh, seed: row * 5 + 1 });
	// Hàng sách trên nóc kệ thấp giữa hai chặn đen, đúng tầm với tay
	let z = low.z0 + 0.62;
	const end = low.z1 - 0.62;
	for (const s of [z - 0.02, end + 0.02]) b.box(0.22, 0.22, 0.02, C.black, 0.34, lh + 0.05, s);
	while (z < end - 0.09) z = book(f, 0.45, lh + 0.05, z, 0.42, rnd);
	bookcase(b, f, { ...tall, bays: 1, levels, h, seed: row * 3 + 2 });
	const top = h + 0.05;
	if (row % 2) { mascot(f, 0.34, top, mid + 0.36, 1.3, 1.1); vine(f, 0.44, top, mid - 0.3, 0.6, row + 10, 1, 0); }
	else { cactus(f, 0.34, top, mid + 0.38, 1.4, row / 2, C.clay); helmet(f, 0.34, top, mid - 0.05, 1.2); vine(f, 0.44, top, mid - 0.42, 0.45, row + 10, 1, 0); }
	return [b.geometry(), f.geometry()];
}
/** Mũ bảo hiểm nửa đầu, mặt quay ra phòng. */
function helmet(b: Bag, x: number, y: number, z: number, s = 1) {
	b.sub(x, y, z, Math.PI / 2, s, b => { b.any(new THREE.SphereGeometry(0.15, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), C.mustard, { y: 0.02, sz: 1.15 }).cyl(0.151, 0.151, 0.02, C.black, 0, 0.01, 0, 14).box(0.2, 0.015, 0.09, C.black, 0, 0.045, 0.17, { rx: 0.2 }).box(0.03, 0.004, 0.24, C.white, 0, 0.168, 0); });
}

/** Máy pha cà phê hai họng: thân thép, mặt đen, đồng hồ áp suất. */
function coffee(b: Bag, x: number, y: number, z: number) {
	const steel = "#d3d6d8";
	b.box(0.62, 0.05, 0.56, C.black, x, y, z, { r: 0.015 }).box(0.52, 0.015, 0.24, steel, x, y + 0.05, z + 0.14);
	b.box(0.6, 0.42, 0.26, C.black, x, y + 0.05, z - 0.14).box(0.64, 0.2, 0.54, steel, x, y + 0.42, z, { r: 0.035 }).box(0.66, 0.2, 0.02, C.black, x, y + 0.42, z - 0.26);
	for (const s of [-0.14, 0.14]) b.cyl(0.055, 0.06, 0.07, steel, x + s, y + 0.355, z + 0.14, 12).cyl(0.015, 0.015, 0.18, C.oakDark, x + s, y + 0.29, z + 0.28, 6, flat).cyl(0.01, 0.01, 0.045, steel, x + s, y + 0.31, z + 0.14, 5);
	spark(b, x, y + 0.23, z - 0.004, 0.075);
	mug(b, x - 0.14, y + 0.066, z + 0.14, C.white, 0.85); mug(b, x + 0.14, y + 0.066, z + 0.14, C.clay, 0.85);
	b.cyl(0.05, 0.05, 0.015, C.white, x, y + 0.515, z + 0.273, 14, flat).box(0.006, 0.036, 0.004, C.bad, x + 0.008, y + 0.505, z + 0.283, { rz: -0.6 });
	for (const s of [-1, 1]) b.cyl(0.035, 0.035, 0.04, C.black, x + s * 0.24, y + 0.505, z + 0.28, 10, flat).box(0.05, 0.02, 0.006, "#7fe0c8", x + s * 0.12, y + 0.515, z + 0.271);
	for (let i = 0; i < 6; i++) b.cyl(0.05, 0.04, 0.05, i % 4 ? C.white : C.clay, x - 0.2 + (i % 3) * 0.2, y + 0.62, z - 0.1 + (i > 2 ? 0.16 : 0), 9);
	b.cyl(0.01, 0.01, 0.24, steel, x + 0.29, y + 0.2, z + 0.2, 5, { rz: 0.1 });
}
