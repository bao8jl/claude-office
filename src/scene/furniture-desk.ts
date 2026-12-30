// Bàn làm việc: mặt gỗ sồi, khung thép đen, tấm che nỉ, màn hình thấy từ lưng, đồ lặt vặt mỗi bàn một khác. Ghế nằm riêng ở chairs.ts.
import * as THREE from "three";
import { boba, cactus, cup, dice, mascot, mug, phin, pile, plant, ROUND, teapot, togo, tone, VN, WARM, Bag, type Out } from "./furniture-kit.ts";
import { C } from "./palette.ts";

/** Màn hình của mỗi bàn, tính từ tâm bàn; `rim` là viền quanh mặt kính, `back` là mặt lưng vỏ, `logo` là độ cao bông tia so với tâm màn. */
export const MONITOR = { x: -0.2, y: 1.36, z: 0.62, w: 1.16, h: 0.69, rim: 0.02, back: 0.02, logo: 0.25 };
export const SEATS = [C.teal, C.clay, C.plum, C.mustard, "#5b8fd1", C.leaf, C.rose];
const SHELLS = ["#e9e7e2", "#3f4048", "#c3c7ca", "#e9e7e2"];

/** Màn hình thấy từ lưng: vỏ mỏng, gờ mạch thấp ở giữa, một cột đỡ bắt đúng tâm gờ xuống đế phẳng, dây ép sau cột rồi chui lỗ bàn. */
function monitor(b: Bag, cell: number, y: number) {
	const M = MONITOR, x = M.x, shell = SHELLS[cell % 4], metal = cell % 4 === 1 ? "#5b5d66" : "#b4b8bd", back = M.z + M.back, w = M.w + 2 * M.rim, h = M.h + 2 * M.rim;
	b.box(w, h, 0.035, shell, x, M.y - h / 2, back - 0.0175, { r: 0.012 }).box(0.62, 0.34, 0.035, tone(shell, 0.93), x, M.y - 0.23, back + 0.015, { r: 0.016 });
	for (let i = 0; i < 4; i++) b.box(0.4, 0.007, 0.004, tone(shell, 0.62), x, M.y + 0.03 + i * 0.018, back + 0.0325); // khe thoát nhiệt
	b.box(0.17, 0.17, 0.024, metal, x, M.y - 0.17, back + 0.043, { r: 0.008 }).box(0.075, M.y - 0.02 - y, 0.026, metal, x, y + 0.012, back + 0.067, { r: 0.008 });
	b.box(0.13, 0.02, 0.07, tone(metal, 0.85), x, y + 0.013, back + 0.067, { r: 0.006 }).box(0.44, 0.016, 0.27, metal, x, y, back + 0.02, { r: 0.007 });
	b.tube([[x, y + 0.36, back + 0.087], [x, y + 0.06, back + 0.087], [x, y + 0.026, back + 0.12], [x, y + 0.02, back + 0.165], [x, y - 0.01, back + 0.19]], 0.008, C.black, 9, 4).cyl(0.03, 0.03, 0.005, C.black, x, y, back + 0.19, 9);
	// Miếng dán ở góc vỏ
	const f = M.z + M.back + 0.003, stick = [
		(x: number, y: number) => { b.cyl(0.055, 0.055, 0.008, C.mustard, x, y - 0.004, f, 10, { rx: Math.PI / 2 }).ball(0.009, C.dark, x - 0.018, y + 0.012, f + 0.006, {}, 5).ball(0.009, C.dark, x + 0.018, y + 0.012, f + 0.006, {}, 5); },
		(x: number, y: number) => { for (const s of [-1, 1]) b.any(new THREE.CapsuleGeometry(0.027, 0.045, 1, 6), C.bad, { x: x + s * 0.02, y, z: f, rz: s * 0.7, sz: 0.25 }); },
		(x: number, y: number) => { b.box(0.13, 0.08, 0.008, C.teal, x, y - 0.04, f, { rz: 0.16, r: 0.003 }).box(0.09, 0.016, 0.01, C.cream, x, y - 0.002, f + 0.001, { rz: 0.16 }).box(0.06, 0.016, 0.01, C.cream, x - 0.01, y - 0.028, f + 0.001, { rz: 0.16 }); },
		(x: number, y: number) => { for (let i = 0; i < 5; i++) b.any(new THREE.SphereGeometry(0.024, 5, 3), C.rose, { x: x + Math.sin(i * 1.257) * 0.034, y: y + Math.cos(i * 1.257) * 0.034, z: f, sz: 0.25 }); b.ball(0.018, C.mustard, x, y, f + 0.004, { sz: 0.4 }, 6); },
	];
	if (cell % 3) stick[(cell * 3 + 1) % 4](x + 0.49, M.y - 0.22);
}
/** Thùng máy nhỏ đứng cạnh màn hình: lưng có khe quạt và cổng cắm, hông phải là kính tối thấy quạt bên trong. */
function tower(b: Bag, cell: number, y: number, glow: string) {
	const x = 0.56, z = 0.49, W = 0.18, H = 0.4, D = 0.36, back = z + D / 2, dark = cell % 4 === 1, shell = SHELLS[cell % 4], hole = dark ? "#1d1e23" : "#4a4c55";
	for (const s of [-1, 1]) b.box(W - 0.03, 0.014, 0.05, C.black, x, y, z + s * 0.12);
	b.box(W, H - 0.014, D, shell, x, y + 0.014, z, { r: 0.014 }).box(0.004, 0.3, 0.29, "#23252c", x + W / 2, y + 0.06, z);
	for (const u of [0.13, 0.27]) b.any(new THREE.TorusGeometry(0.05, 0.007, 3, 12), glow, { x: x + W / 2 + 0.003, y: y + u, z: z + 0.07, ry: Math.PI / 2, sz: 0.4 });
	b.box(0.004, 0.035, 0.17, tone(shell, 0.8), x + W / 2 + 0.002, y + 0.17, z - 0.05);
	for (let i = 0; i < 5; i++) b.box(0.11, 0.008, 0.004, hole, x, y + 0.27 + i * 0.02, back);
	b.box(0.05, 0.12, 0.004, hole, x - 0.035, y + 0.1, back).box(0.05, 0.02, 0.004, hole, x + 0.04, y + 0.18, back).box(0.05, 0.02, 0.004, hole, x + 0.04, y + 0.14, back);
	for (let i = 0; i < 4; i++) b.box(0.11, 0.003, 0.018, hole, x, y + H - 0.001, z - 0.06 + i * 0.04); // lưới thoát khí trên nóc
	b.tube([[x + 0.04, y + 0.07, back - 0.01], [x + 0.04, y + 0.06, back + 0.035], [x + 0.04, y - 0.01, back + 0.05]], 0.008, C.black, 5, 4).cyl(0.022, 0.022, 0.005, C.black, x + 0.04, y, back + 0.05, 8);
}

export function desk(o: Out, cell: number, x: number, z: number) {
	const rnd = dice(cell + 11), b = new Bag(), top = [C.oak, "#cfa678", "#e6c79f"][cell % 3], y = 0.82;
	b.box(2.32, 0.06, 1.16, top, 0, y - 0.06, 0.35, { r: 0.02 });
	// Tấm che trước bọc nỉ, chỗ gắn bảng tên; khung chân thép đen
	b.box(2.12, 0.62, 0.03, [C.sage, C.linen, C.stone][(cell * 2) % 3], 0, 0.13, 0.86, { r: 0.012 });
	for (const s of [-1, 1]) { b.box(0.05, 0.05, 1.0, C.black, s * 1.08, y - 0.11, 0.35); for (const d of [-0.12, 0.82]) b.box(0.05, y - 0.06, 0.05, C.black, s * 1.08, 0, d); b.box(0.05, 0.04, 0.94, C.black, s * 1.08, 0.02, 0.35); }
	b.box(0.44, 0.56, 0.72, C.white, 0.78, 0.12, 0.42, { r: 0.02 });
	for (const k of [0.29, 0.47]) b.box(0.4, 0.008, 0.01, C.stone, 0.78, k, 0.057);
	// Bàn phím; chuột bên tay phải người ngồi (x âm), chỗ bên trái để trống cho ly nước
	const board = ["#f4f0e8", "#35363d", "#e6ddd0"][Math.floor(rnd() * 3)], key = board === "#35363d" ? "#6a6b75" : "#fffaf2", accent = SEATS[Math.floor(rnd() * 7)];
	b.box(0.96, 0.008, 0.3, tone(accent, 0.8), -0.12, y, -0.05);
	b.box(0.6, 0.024, 0.21, board, 0, y + 0.006, -0.08, { r: 0.01 });
	// Mỗi hàng phím là vài cụm liền nhau: nhìn từ xa như từng phím
	for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) b.box(0.1, 0.012, 0.045, k === 0 && r === 0 ? accent : key, -0.22 + k * 0.11, y + 0.028, -0.14 + r * 0.056);
	b.box(0.3, 0.012, 0.034, key, 0, y + 0.028, 0.005);
	b.ball(0.048, board, -0.47, y + 0.02, -0.06, { sy: 0.55, sz: 1.4 }, 7);
	monitor(b, cell, y); tower(b, cell, y, accent);

	// Đồ lặt vặt: mỗi góc bàn một món, không bàn nào giống bàn cạnh nó
	const things: ((x: number, z: number) => void)[] = [
		(x, z) => { cactus(b, x, y, z, 1.15, cell, [C.cream, C.clay, C.teal][cell % 3]); },
		(x, z) => { const top = pile(b, x, y, z, 3 + Math.floor(rnd() * 3), rnd); if (rnd() < 0.6) mug(b, x, top, z, accent); },
		(x, z) => { mascot(b, x, y, z, 1, 0.35); },
		(x, z) => { // đèn bàn thanh LED
			const p = x + 0.13; // thanh đèn chạy dọc mép bàn, không chắn thùng máy
			b.cyl(0.08, 0.08, 0.02, C.black, p, y, z, 12).box(0.018, 0.42, 0.018, C.black, p, y + 0.01, z).box(0.06, 0.022, 0.4, C.black, p, y + 0.42, z - 0.16);
			o.lit.box(0.05, 0.012, 0.38, "#ffe3ad", p + deskX, y + 0.408, z - 0.16 + deskZ);
			o.halo.flat(x + deskX, y + 0.012, z - 0.16 + deskZ, 1.25, 1.05, ROUND, WARM, 0.85).flat(x + deskX, 0.05, z + deskZ + 0.6, 3.2, 3.2, ROUND, WARM, 0.32);
		},
		(x, z) => { // quạt mini sạc điện
			b.sub(x, y, z, 0.6, 1, b => { b.cyl(0.06, 0.065, 0.025, accent, 0, 0, 0, 10).cyl(0.016, 0.016, 0.13, C.white, 0, 0.02, 0, 6).any(new THREE.TorusGeometry(0.095, 0.02, 5, 14), accent, { y: 0.23 }).cyl(0.03, 0.03, 0.04, C.white, 0, 0.21, 0, 8, { rx: Math.PI / 2 }); for (let i = 0; i < 3; i++) b.box(0.18, 0.02, 0.008, C.white, 0, 0.22, 0, { rz: i * 1.047 }); });
		},
		(x, z) => { // vịt vàng
			b.ball(0.085, "#ffd24d", x, y + 0.07, z, { sz: 1.25 }).ball(0.062, "#ffd24d", x, y + 0.18, z + 0.05).any(new THREE.ConeGeometry(0.028, 0.06, 6), "#ff8a3d", { x, y: y + 0.17, z: z + 0.125, rx: Math.PI / 2 });
			b.ball(0.01, C.ink, x - 0.03, y + 0.2, z + 0.1, {}, 5).ball(0.01, C.ink, x + 0.03, y + 0.2, z + 0.1, {}, 5);
		},
		(x, z) => { boba(b, x - 0.04, y, z, 1.35, cell % 2 ? "#a9c98a" : VN.milk); pile(b, x + 0.02, y, z - 0.2, 1, rnd); },
		(x, z) => { plant(b, x - 0.03, y, z, 0.44, 9, cell + 3, [C.cream, C.teal, C.mustard][cell % 3]); },
		(x, z) => { // tai nghe trên giá
			b.cyl(0.07, 0.08, 0.02, C.wood, x, y, z, 12).cyl(0.012, 0.012, 0.27, C.wood, x, y, z, 6).any(new THREE.TorusGeometry(0.09, 0.016, 6, 14, Math.PI), "#38323f", { x, y: y + 0.24, z });
			b.cyl(0.05, 0.05, 0.05, accent, x - 0.09, y + 0.2, z, 10, { rz: Math.PI / 2 }).cyl(0.05, 0.05, 0.05, accent, x + 0.09, y + 0.2, z, 10, { rz: Math.PI / 2 });
		},
		(x, z) => { // lịch để bàn
			for (const s of [-1, 1]) b.box(0.26, 0.2, 0.008, s > 0 ? C.white : C.linen, x, y, z + s * 0.045, { rx: -s * 0.42 });
			b.box(0.2, 0.035, 0.004, C.clay, x, y + 0.145, z + 0.047, { rx: -0.42 });
			for (let i = 0; i < 8; i++) b.box(0.028, 0.02, 0.004, i === 5 ? C.clay : C.stone, x - 0.075 + (i % 4) * 0.05, y + 0.045 + (i >> 2) * 0.04, z + 0.086 - (i >> 2) * 0.017, { rx: -0.42 });
		},
	];
	const deskX = x, deskZ = z, spots: [number, number][] = [[0.92, 0.7], [-0.99, 0.78], [0.94, 0.2]];
	// Cứ ba bàn có một bàn bật đèn; hai góc còn lại rút lần lượt nên bàn sát nhau luôn khác.
	things[cell % 3 === 0 ? 3 : (cell * 7 + 2) % 10](...spots[0]);
	const second = (cell * 3 + 5) % 10;
	things[second === 3 ? 0 : second](...spots[1]);
	const [dx, dz] = spots[2], drink = cell % 4;
	if (drink === 0) phin(b, dx, y, dz, 1.05);
	else if (drink === 1) togo(b, dx, y, dz, SEATS[(cell * 5 + 2) % 7], 1.15);
	else if (drink === 2) { teapot(b, dx + 0.02, y, dz + 0.04, 2.4, 0.85); cup(b, dx - 0.2, y, dz - 0.02); } else mug(b, dx, y, dz, SEATS[(cell * 5 + 2) % 7], 1.1);
	// Giấy tờ và giấy nhớ
	for (let i = 0; i < 3; i++) b.box(0.21, 0.005, 0.29, i === 1 ? "#fdf1c7" : "#fffdf7", -0.82 + i * 0.03, y + i * 0.005, 0.08 + i * 0.02, { ry: 0.25 - i * 0.22 });
	b.box(0.015, 0.014, 0.2, accent, -0.76, y + 0.016, 0.1, { ry: -0.6 });
	b.box(0.11, 0.004, 0.11, C.mustard, 0.76, y + 0.002, 0.44, { ry: 0.2 }).box(0.11, 0.004, 0.11, C.rose, 0.83, y + 0.004, 0.4, { ry: -0.15 });
	// Ống bút
	b.cyl(0.045, 0.045, 0.12, C.black, 0.5, y, 0.81, 9);
	for (let i = 0; i < 4; i++) b.cyl(0.008, 0.008, 0.17, [C.bad, C.mustard, C.teal, C.ink][i], 0.48 + (i % 2) * 0.035, y + 0.05, 0.795 + (i >> 1) * 0.03, 3, { rx: (i - 1.5) * 0.1, rz: (i % 2 ? -1 : 1) * 0.12 });
	// Ba lô hoặc thùng rác dưới chân bàn
	if (cell % 2) b.box(0.18, 0.4, 0.34, [C.forest, C.black, C.indigo][cell % 3], -0.86, 0, 0.1, { r: 0.07, q: 2, rz: 0.08 }).box(0.06, 0.18, 0.24, tone([C.forest, C.black, C.indigo][cell % 3], 1.25), -0.76, 0.05, 0.1, { r: 0.025 });
	else b.cyl(0.13, 0.11, 0.3, C.black, -0.82, 0, 0.1, 12).ball(0.06, C.white, -0.82, 0.3, 0.1, {}, 5);
	b.split().forEach((g, i) => { if (g.attributes.position) o.solid.put(g, x, 0, z, 0, 1, !i); g.dispose(); });
}
