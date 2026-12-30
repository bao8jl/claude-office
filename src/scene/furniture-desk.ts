// Bàn làm việc: gỗ, tấm che lá sách, màn hình thấy từ lưng, đồ lặt vặt mỗi bàn một khác. Ghế nằm riêng ở chairs.ts.
import * as THREE from "three";
import { cactus, dice, hat, mascot, mug, phin, pile, plant, ROUND, teapot, cup, tone, VN, WARM, Bag, type Out } from "./furniture-kit.ts";
import { C } from "./palette.ts";

/** Màn hình của mỗi bàn, tính từ tâm bàn; `spark` là khoảng từ tâm màn tới bông tia ở lưng. */
export const MONITOR = { x: -0.2, y: 1.36, z: 0.62, w: 1.16, h: 0.69, half: 0.034, spark: 0.112 };
export const SEATS = [C.teal, C.clay, C.plum, C.mustard, "#5b8fd1", C.leaf, C.rose];
const SHELLS = [C.cream, "#5d566b", "#8fb9b2", "#f0cf8e"];

/** Lưng màn hình: vỏ bo đặc, bướu giữa, khe thoáng, chân đế, dây thả ra sau bàn, vài miếng dán. */
function monitor(b: Bag, cell: number, y: number) {
	const M = MONITOR, shell = SHELLS[cell % 4], dark = tone(shell, 0.62), z = M.z;
	b.box(M.w + 0.09, M.h + 0.09, 0.07, shell, M.x, M.y - M.h / 2 - 0.045, z, { r: 0.034, q: 2 }).box(0.74, 0.5, 0.08, tone(shell, 0.93), M.x, M.y - 0.25, z + 0.06, { r: 0.038, q: 2 });
	for (let i = 0; i < 5; i++) b.box(0.09, 0.018, 0.006, dark, M.x - 0.22 + i * 0.11, M.y + 0.27, z + 0.036, { r: 0.002 });
	for (let i = 0; i < 4; i++) b.box(0.04, 0.03, 0.006, dark, M.x - 0.09 + i * 0.06, M.y - 0.29, z + 0.036);
	b.box(0.11, 0.42, 0.05, C.steel, M.x, y + 0.01, z + 0.075, { r: 0.02 }).box(0.48, 0.028, 0.28, C.steel, M.x, y, z + 0.02, { r: 0.012 });
	b.tube([[M.x + 0.12, M.y - 0.28, z + 0.04], [M.x + 0.17, y + 0.2, z + 0.15], [M.x + 0.26, y + 0.03, z + 0.2], [M.x + 0.3, y - 0.02, z + 0.3], [M.x + 0.3, 0.68, z + 0.29]], 0.013, VN.iron, 14);
	// Miếng dán ở góc vỏ
	const f = z + 0.038, stick = [
		(x: number, y: number) => { b.cyl(0.055, 0.055, 0.008, C.mustard, x, y - 0.004, f, 14, { rx: Math.PI / 2 }).ball(0.009, C.dark, x - 0.018, y + 0.012, f + 0.006, {}, 5).ball(0.009, C.dark, x + 0.018, y + 0.012, f + 0.006, {}, 5); },
		(x: number, y: number) => { for (const s of [-1, 1]) b.any(new THREE.CapsuleGeometry(0.027, 0.045, 2, 8), C.bad, { x: x + s * 0.02, y, z: f, rz: s * 0.7, sz: 0.25 }); },
		(x: number, y: number) => { b.box(0.13, 0.08, 0.008, C.teal, x, y - 0.04, f, { rz: 0.16, r: 0.003 }).box(0.09, 0.016, 0.01, C.cream, x, y - 0.002, f + 0.001, { rz: 0.16 }).box(0.06, 0.016, 0.01, C.cream, x - 0.01, y - 0.028, f + 0.001, { rz: 0.16 }); },
		(x: number, y: number) => { for (let i = 0; i < 5; i++) b.any(new THREE.SphereGeometry(0.024, 6, 4), C.rose, { x: x + Math.sin(i * 1.257) * 0.034, y: y + Math.cos(i * 1.257) * 0.034, z: f, sz: 0.25 }); b.ball(0.018, C.mustard, x, y, f + 0.004, { sz: 0.4 }, 6); },
	];
	stick[(cell * 3 + 1) % 4](M.x + 0.5, M.y + 0.2);
	if (cell % 2) stick[(cell + 2) % 4](M.x + 0.5, M.y - 0.2); else stick[(cell + 3) % 4](M.x - 0.5, M.y - 0.22);
}

export function desk(o: Out, cell: number, x: number, z: number) {
	const rnd = dice(cell + 11), b = new Bag(), top = [C.woodLight, "#cf9a68", "#e4b98b"][cell % 3], y = 0.82;
	b.box(2.32, 0.085, 1.16, top, 0, y - 0.085, 0.35, { r: 0.038, q: 2 });
	// Tấm che trước kiểu cửa lá sách, chỗ gắn bảng tên
	const leaf = [C.teal, C.cream, "#e9c48f"][(cell * 2) % 3];
	b.box(2.1, 0.62, 0.03, tone(leaf, 0.72), 0, 0.12, 0.845);
	for (let i = 0; i < 6; i++) b.box(1.9, 0.078, 0.03, leaf, 0, 0.155 + i * 0.092, 0.865, { rx: -0.32, r: 0.008 });
	for (const u of [-0.99, 0, 0.99]) b.box(0.11, 0.62, 0.044, leaf, u, 0.12, 0.866, { r: 0.01 });
	for (const s of [-1, 1]) { b.box(0.08, 0.61, 0.92, tone(top, 0.86), s * 1.06, 0.13, 0.36, { r: 0.02 }); for (const d of [-0.05, 0.77]) b.box(0.1, 0.16, 0.1, C.woodDark, s * 1.055, 0, d, { r: 0.02 }); }
	b.box(0.52, 0.6, 0.8, tone(top, 0.94), 0.74, 0.13, 0.4, { r: 0.03 });
	// Bàn phím, chuột
	const board = ["#f4ece0", "#3f3947", "#e9d8c2"][Math.floor(rnd() * 3)], key = board === "#3f3947" ? "#6d6478" : "#fffaf2", accent = SEATS[Math.floor(rnd() * 7)];
	b.box(1.02, 0.01, 0.3, tone(accent, 0.8), 0.13, y, -0.05, { r: 0.004 });
	b.box(0.6, 0.026, 0.21, board, 0, y + 0.006, -0.08, { r: 0.012 });
	for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) b.box(0.05, 0.014, 0.045, k === 0 && r === 0 ? accent : key, -0.244 + k * 0.061, y + 0.03, -0.14 + r * 0.056);
	b.box(0.3, 0.014, 0.034, key, 0, y + 0.03, 0.005);
	b.ball(0.048, board, 0.47, y + 0.02, -0.06, { sy: 0.55, sz: 1.4 }, 8);
	monitor(b, cell, y);

	// Đồ lặt vặt: mỗi góc bàn một món, không bàn nào giống bàn cạnh nó
	const things: ((x: number, z: number) => void)[] = [
		(x, z) => { cactus(b, x, y, z, 1.15, cell, [C.cream, C.clay, C.teal][cell % 3]); },
		(x, z) => { pile(b, x, y, z, 3 + Math.floor(rnd() * 3), rnd); if (rnd() < 0.6) mug(b, x, y + 0.2, z, accent); },
		(x, z) => { mascot(b, x, y, z, 1, 0.35); },
		(x, z) => { // đèn bàn
			b.cyl(0.09, 0.1, 0.025, accent, x, y, z, 14).cyl(0.012, 0.012, 0.34, C.steel, x, y + 0.02, z, 6);
			o.lit.any(new THREE.CylinderGeometry(0.075, 0.15, 0.17, 14, 1), "#ffe3ad", { x: x + deskX, y: y + 0.4, z: z + deskZ });
			o.halo.flat(x + deskX, y + 0.008, z + deskZ, 1.25, 1.05, ROUND, WARM, 0.85).flat(x + deskX, 0.05, z + deskZ + 0.6, 3.2, 3.2, ROUND, WARM, 0.32);
		},
		(x, z) => { // quạt con cóc
			b.sub(x, y, z, 0.6, 1, b => {
				b.ball(0.1, "#6f9f8a", 0, 0.045, 0, { sy: 0.55 }, 10).ball(0.018, C.bad, 0.03, 0.09, 0.055, {}, 5).cyl(0.02, 0.026, 0.12, "#6f9f8a", 0, 0.07, -0.02, 7).cyl(0.045, 0.055, 0.1, "#6f9f8a", 0, 0.17, 0, 10, { rx: Math.PI / 2 });
				for (let i = 0; i < 3; i++) b.any(new THREE.SphereGeometry(0.06, 8, 5), C.straw, { x: Math.sin(i * 2.09) * 0.065, y: 0.22 + Math.cos(i * 2.09) * 0.065, z: 0.07, rz: -i * 2.09, ry: 0.35, sx: 0.62, sz: 0.16 });
				b.ball(0.026, C.bad, 0, 0.22, 0.085, {}, 6).any(new THREE.TorusGeometry(0.145, 0.008, 4, 18), C.steel, { y: 0.22, z: 0.08 });
				for (let i = 0; i < 3; i++) b.box(0.28, 0.006, 0.006, C.steel, 0, 0.217, 0.095, { rz: i * 1.047 });
			});
		},
		(x, z) => { // vịt vàng
			b.ball(0.085, "#ffd24d", x, y + 0.07, z, { sz: 1.25 }).ball(0.062, "#ffd24d", x, y + 0.18, z + 0.05).any(new THREE.ConeGeometry(0.028, 0.06, 6), "#ff8a3d", { x, y: y + 0.17, z: z + 0.125, rx: Math.PI / 2 });
			b.ball(0.01, C.ink, x - 0.03, y + 0.2, z + 0.1, {}, 5).ball(0.01, C.ink, x + 0.03, y + 0.2, z + 0.1, {}, 5);
		},
		(x, z) => { hat(b, x, y + 0.08, z, 0.17, {}); pile(b, x, y, z, 2, rnd); },
		(x, z) => { plant(b, x, y, z, 0.52, 9, cell + 3, [C.cream, C.teal, C.mustard][cell % 3]); },
		(x, z) => { // tai nghe trên giá
			b.cyl(0.07, 0.08, 0.02, C.wood, x, y, z, 12).cyl(0.012, 0.012, 0.27, C.wood, x, y, z, 6).any(new THREE.TorusGeometry(0.09, 0.016, 6, 14, Math.PI), "#38323f", { x, y: y + 0.24, z });
			b.cyl(0.05, 0.05, 0.05, accent, x - 0.09, y + 0.2, z, 10, { rz: Math.PI / 2 }).cyl(0.05, 0.05, 0.05, accent, x + 0.09, y + 0.2, z, 10, { rz: Math.PI / 2 });
		},
		(x, z) => { // mèo thần tài
			b.ball(0.1, "#fffaf0", x, y + 0.09, z, { sy: 1.05 }).ball(0.08, "#fffaf0", x, y + 0.24, z).box(0.13, 0.022, 0.13, C.bad, x, y + 0.165, z, { r: 0.01 }).ball(0.024, C.mustard, x, y + 0.16, z + 0.08, {}, 6);
			for (const s of [-1, 1]) b.any(new THREE.ConeGeometry(0.03, 0.05, 4), "#fffaf0", { x: x + s * 0.045, y: y + 0.32, z }).ball(0.009, C.ink, x + s * 0.028, y + 0.25, z + 0.075, {}, 5);
			b.any(new THREE.CapsuleGeometry(0.022, 0.09, 2, 6), "#fffaf0", { x: x + 0.09, y: y + 0.26, z: z + 0.02 });
		},
	];
	const deskX = x, deskZ = z, spots: [number, number][] = [[0.78, 0.66], [-0.98, 0.62], [0.92, 0.2]];
	// Cứ ba bàn có một bàn bật đèn; hai góc còn lại rút lần lượt nên bàn sát nhau luôn khác.
	things[cell % 3 === 0 ? 3 : (cell * 7 + 2) % 10](...spots[0]);
	const second = (cell * 3 + 5) % 10;
	things[second === 3 ? 0 : second](...spots[1]);
	const [dx, dz] = spots[2], drink = cell % 4;
	if (drink === 0) phin(b, dx, y, dz, 1.05);
	else if (drink === 2) { teapot(b, dx + 0.02, y, dz + 0.04, 2.4, 0.85); cup(b, dx - 0.2, y, dz - 0.02); } else mug(b, dx, y, dz, SEATS[(cell * 5 + 2) % 7], 1.1);
	// Giấy tờ và giấy nhớ
	for (let i = 0; i < 3; i++) b.box(0.21, 0.005, 0.29, i === 1 ? "#fdf1c7" : "#fffdf7", -0.72 + i * 0.03, y + i * 0.005, 0.08 + i * 0.02, { ry: 0.25 - i * 0.22 });
	b.box(0.015, 0.014, 0.2, accent, -0.66, y + 0.016, 0.1, { ry: -0.6 });
	b.box(0.11, 0.004, 0.11, C.mustard, 0.5, y + 0.002, 0.4, { ry: 0.2 }).box(0.11, 0.004, 0.11, C.rose, 0.6, y + 0.004, 0.36, { ry: -0.15 });
	// Ống tre cắm bút
	b.cyl(0.05, 0.05, 0.13, C.bamboo, 0.5, y, 0.72, 10).cyl(0.053, 0.053, 0.016, VN.cane, 0.5, y + 0.06, 0.72, 10);
	for (let i = 0; i < 4; i++) b.cyl(0.008, 0.008, 0.17, [C.bad, C.mustard, C.teal, C.ink][i], 0.48 + (i % 2) * 0.035, y + 0.05, 0.705 + (i >> 1) * 0.03, 5, { rx: (i - 1.5) * 0.1, rz: (i % 2 ? -1 : 1) * 0.12 });
	// Cặp hoặc giỏ tre dưới chân bàn
	if (cell % 2) b.box(0.15, 0.36, 0.42, [C.plum, C.wood, C.indigo][cell % 3], -0.9, 0, 0.1, { r: 0.06, q: 2, rz: 0.1 });
	else b.cyl(0.15, 0.11, 0.3, C.bamboo, -0.8, 0, 0.1, 12).cyl(0.158, 0.155, 0.03, VN.cane, -0.8, 0.28, 0.1, 12).ball(0.07, C.white, -0.8, 0.3, 0.1, {}, 5);
	o.solid.put(b.geometry(), x, 0, z);
}
