// Đồ trang trí nhà phố Việt có Claude ở: đèn lồng, mẹt tre gắn bông spark, nón lá, quạt nan, cành đào, đồng hồ quả lắc, mái ngói, cửa chớp.
import * as THREE from "three";
import { DOOR } from "../sim/layout.ts";
import { Bag, dice, ROUND, sparkShape, tone, type Out } from "./furniture.ts";
import { C } from "./palette.ts";

type Color = THREE.ColorRepresentation;

// --- Mảnh ghép của vỏ phòng -------------------------------------------------------------------------------------------
/** Cánh cửa lá sách: bản lề ở x = 0, mở về +X, mặt quay về +Z. */
export function shutter(w: number, h: number): THREE.BufferGeometry {
	const b = new Bag(), f = 0.055, dark = tone(C.teal, 0.8);
	b.box(w - 0.02, h, 0.02, tone(C.teal, 0.62), w / 2, 0, -0.012);
	for (const x of [f / 2, w - f / 2]) b.box(f, h, 0.05, C.teal, x, 0, 0);
	for (const y of [0, h / 2 - f / 2, h - f]) b.box(w, f, 0.052, C.teal, w / 2, y, 0);
	const n = Math.round(h / 0.105);
	for (let i = 1; i < n; i++) b.box(w - f * 2, 0.075, 0.014, i % 2 ? C.teal : dark, w / 2, (i * h) / n - 0.037, 0.008, { rx: 0.5 });
	return b.geometry();
}
/** Một hàng ngói ống chạy từ nóc (y cao) xuống mép hiên ở +Z, kèm đầu ngói tròn. */
export function roofTile(color: Color, front: boolean): THREE.BufferGeometry {
	const b = new Bag(), long = 0.52, tilt = 0.4;
	b.any(new THREE.CylinderGeometry(0.095, 0.095, long, 7, 1, true, Math.PI / 2, Math.PI), color, { y: 0.11, z: 0.23, rx: Math.PI / 2 + tilt });
	if (front) b.any(new THREE.CircleGeometry(0.095, 10), tone(color, 1.25), { y: 0.11 - Math.sin(tilt) * long * 0.5, z: 0.23 + Math.cos(tilt) * long * 0.5 }).any(new THREE.CircleGeometry(0.042, 8), C.cream, { y: 0.11 - Math.sin(tilt) * long * 0.5, z: 0.233 + Math.cos(tilt) * long * 0.5 });
	return b.geometry();
}
/** Con tiện gỗ cao `h`. */
export function baluster(h: number, color: Color): THREE.BufferGeometry {
	const b = new Bag();
	b.lathe([[0.03, 0], [0.03, 0.07], [0.017, 0.14], [0.042, 0.33], [0.018, 0.5], [0.042, 0.67], [0.017, 0.86], [0.03, 0.93], [0.03, 1]].map(([r, y]) => [r, y * h]), color, 0, 0, 0, 6);
	return b.geometry();
}
/** Cánh cửa chính: bản lề ở z = 0, mở về +Z; ô kính nhiều màu trên, pa-nô gỗ dưới. */
export function doorLeaf(): THREE.BufferGeometry {
	const b = new Bag(), w = 0.985, m = w / 2, wood = tone(C.woodDark, 1.12), panes = [C.mustard, C.teal, C.coral, C.sky, C.cream, C.mustard];
	b.box(0.07, 2.6, w, wood, 0, 0.03, m, { r: 0.015 });
	for (let i = 0; i < 6; i++) b.box(0.086, 0.4, 0.29, panes[i], 0, 1.18 + (i >> 1) * 0.44, m - 0.165 + (i % 2) * 0.33);
	b.box(0.1, 0.62, 0.66, tone(C.woodDark, 0.86), 0, 0.3, m, { r: 0.02 }).box(0.115, 0.4, 0.44, wood, 0, 0.41, m, { r: 0.03 });
	b.cyl(0.05, 0.05, 0.13, C.mustard, 0, 0.995, 0.9, 10, { rz: Math.PI / 2 }).ball(0.045, C.mustard, 0.08, 1.02, 0.9, {}, 7).ball(0.045, C.mustard, -0.08, 1.02, 0.9, {}, 7);
	return b.geometry();
}

// --- Đèn lồng ---------------------------------------------------------------------------------------------------------
const SILK = ["#ea5142", "#f6b63c", "#45aaa2", "#f08a9b", "#f28a45", "#8d79d6", "#8cc063"];
/** Thân lụa phồng theo nan, gốc ở móc treo; trắng xám để nhuộm bằng màu của từng cái. */
function lanternShape(p: [number, number][]): THREE.BufferGeometry {
	const b = new Bag(), top = -0.12, h = p[p.length - 1][1];
	for (let i = 0; i + 1 < p.length; i++) {
		const [r0, y0] = p[i], [r1, y1] = p[i + 1], k = 1 - ((y0 + y1) / 2 / h - 0.45) ** 2 * 1.5;
		b.any(new THREE.CylinderGeometry(r0, r1, y1 - y0, 14, 1, true), new THREE.Color(k, k, k), { y: top - (y0 + y1) / 2 });
	}
	const g = b.geometry(), at = g.attributes.position, col = g.attributes.color;
	for (let i = 0; i < at.count; i += 3) {
		const a = Math.atan2(at.getX(i) + at.getX(i + 1) + at.getX(i + 2), at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2)), k = Math.floor((a / Math.PI) * 7 + 7.001) % 2 ? 0.86 : 1;
		for (let j = i; j < i + 3; j++) col.setXYZ(j, col.getX(j) * k, col.getY(j) * k, col.getZ(j) * k);
	}
	const cap = "#5a4036", r = p[0][0];
	b.put(g, 0, 0, 0).cyl(0.006, 0.006, 0.12, cap, 0, -0.12, 0, 4).cyl(r * 0.8, r * 1.1, 0.035, cap, 0, top - 0.01, 0, 10).cyl(r * 1.1, r * 0.8, 0.035, cap, 0, top - h - 0.025, 0, 10);
	b.ball(0.026, "#e8e8e8", 0, top - h - 0.05, 0, {}, 6).cyl(0.016, 0.034, 0.17, "#d5d5d5", 0, top - h - 0.24, 0, 6);
	g.dispose();
	return b.geometry();
}
const SHAPES: [number, number][][] = [
	[[0.075, 0], [0.17, 0.05], [0.215, 0.14], [0.215, 0.2], [0.17, 0.29], [0.075, 0.34]], // tròn dẹt
	[[0.07, 0], [0.19, 0.07], [0.2, 0.13], [0.13, 0.27], [0.06, 0.4]], // củ tỏi
	[[0.08, 0], [0.14, 0.05], [0.15, 0.22], [0.14, 0.39], [0.08, 0.44]], // ống
];
interface Hang { x: number; y: number; z: number; s: number; silk: number; shape: number }
/** Móc dây dưới mép hiên; đèn chỉ treo ở khoảng trống giữa các món trên tường. */
const HOOKS = [10.7, 14.5, 18.2, 22.75], D = 0.3;
const wireY = (x: number) => { let i = 0; while (i < HOOKS.length - 2 && HOOKS[i + 1] <= x) i++; const k = (x - HOOKS[i]) / (HOOKS[i + 1] - HOOKS[i]); return 3.99 - 0.6 * k * (1 - k); };
const LANTERNS: Hang[] = [
	...[11.35, 12.2, 13.05, 13.9, 15.7, 18.62, 20.5, 21.5, 22.5].map((x, i) => ({ x, y: wireY(x), z: D, s: 0.86, silk: i % 7, shape: i % 3 })),
	// Đôi đèn đỏ hai bên biển hiệu
	{ x: 0.3, y: 3.0, z: DOOR.z - 1.16, s: 0.88, silk: 0, shape: 0 }, { x: 0.3, y: 3.0, z: DOOR.z + 1.16, s: 0.88, silk: 0, shape: 0 },
];
export function makeLanterns(material: THREE.Material) {
	const root = new THREE.Group(), o = new THREE.Object3D(), sets = SHAPES.map((p, k) => {
		const list = LANTERNS.filter(l => l.shape === k), m = new THREE.InstancedMesh(lanternShape(p), material, list.length);
		list.forEach((l, i) => m.setColorAt(i, new THREE.Color(SILK[l.silk])));
		root.add(m);
		return { m, list };
	});
	let calm = false;
	/** Đung đưa như con lắc: mỗi đèn một nhịp, đèn nhỏ nhanh hơn. `live` về 0 thì đứng yên hẳn. */
	const update = (t: number, live: number) => {
		if (live < 0.01) { if (calm) return; live = 0; }
		calm = live === 0;
		for (const { m, list } of sets) {
			list.forEach((l, i) => {
				const p = l.x * 1.7 + l.z * 2.3, w = 1.55 / Math.sqrt(l.s);
				o.position.set(l.x, l.y, l.z); o.scale.setScalar(l.s);
				o.rotation.set(live * 0.045 * Math.sin(t * w + p), t * 0, live * (0.05 * Math.sin(t * w * 0.93 + p * 1.6) + 0.025 * Math.sin(t * 0.41 + p)));
				o.updateMatrix(); m.setMatrixAt(i, o.matrix);
			});
			m.instanceMatrix.needsUpdate = true;
		}
	};
	update(0, 0);
	for (const { m } of sets) m.computeBoundingSphere();
	return { root, update };
}

// --- Đồ treo tường, bình hoa ------------------------------------------------------------------------------------------
/** Đan nan trong hình tròn (hay bầu dục), mặt quay về +Z. */
function weave(b: Bag, rx: number, ry: number, cell: number, c: Color) {
	const n = Math.ceil(rx / cell), m = Math.ceil(ry / cell);
	for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) {
		if (((i * cell) / rx) ** 2 + ((j * cell) / ry) ** 2 > 0.98) continue;
		b.any(new THREE.PlaneGeometry(cell * 0.97, cell * 0.97), tone(c, (i + j) % 2 ? 0.86 : 1.04), { x: i * cell, y: j * cell, z: 0.032 });
	}
}
export const CLOCK = { x: 17.72, y: 2.66, r: 0.56, drop: 1.18 };
export function decorate(o: Out) {
	const s = o.solid;
	// Dây treo đèn lồng dưới mép hiên
	const from = HOOKS[0], to = HOOKS[HOOKS.length - 1];
	s.tube(Array.from({ length: 25 }, (_, i) => { const x = from + ((to - from) * i) / 24; return [x, wireY(x), D]; }), 0.012, C.woodDark, 48, 4);
	for (const x of HOOKS) s.box(0.05, 0.06, D + 0.03, C.woodDark, x, 3.96, D / 2);
	for (const l of LANTERNS) {
		if (l.z === D) o.halo.north(l.x, l.y - 0.55, 0.02, 1.7, 1.6, ROUND, SILK[l.silk], 0.6);
		else { o.halo.west(l.z, l.y - 0.5, 0.02, 1.5, 1.6, ROUND, SILK[l.silk], 0.7); s.box(l.x + 0.03, 0.035, 0.035, C.woodDark, l.x / 2, l.y - 0.01, l.z); }
	}
	for (const x of [11.2, 17.2, 21]) o.halo.flat(x, 0.05, 2.4, 6.5, 4.6, ROUND, "#ffb070", 0.2);

	// Mẹt tre gắn bông spark: điểm nhấn trên kệ sách
	s.sub(0.02, 3.2, 11.5, Math.PI / 2, 1, b => {
		weave(b, 0.76, 0.76, 0.108, C.bamboo);
		b.any(new THREE.TorusGeometry(0.78, 0.05, 7, 36), tone(C.wood, 1.08), { z: 0.04 }).any(new THREE.TorusGeometry(0.7, 0.018, 5, 36), C.woodLight, { z: 0.04 });
	});
	o.lit.sub(0.085, 3.2, 11.5, Math.PI / 2, 1, b => b.any(sparkShape(0.62), "#f47a4a", { sz: 1.3 }).ball(0.1, "#f47a4a", 0, 0, 0, { sz: 0.6 }, 10));
	o.halo.west(11.5, 3.2, 0.066, 2.7, 2.7, ROUND, C.clay, 0.42);
	// Nón lá và quạt nan hai bên
	s.sub(0.02, 3.12, 10.02, Math.PI / 2, 1, b => {
		b.any(new THREE.ConeGeometry(0.44, 0.24, 24), C.straw, { z: 0.13, rx: Math.PI / 2 });
		for (const k of [0.3, 0.55, 0.78, 1]) b.any(new THREE.TorusGeometry(0.44 * k, 0.009, 4, 24), k === 1 ? C.wood : C.bamboo, { z: 0.25 - 0.24 * k + 0.006 });
		b.tube([[-0.36, -0.2, 0.03], [-0.2, -0.56, 0.05], [0.02, -0.66, 0.05], [0.2, -0.54, 0.05], [0.36, -0.2, 0.03]], 0.02, C.rose, 14, 4);
	});
	s.sub(0.02, 3.2, 12.95, Math.PI / 2, 1, b => {
		weave(b, 0.33, 0.38, 0.072, C.straw);
		b.any(new THREE.TorusGeometry(0.36, 0.02, 5, 26), C.red, { z: 0.03, sy: 1.13 }).box(0.05, 0.86, 0.035, C.wood, 0, -0.78, 0.045, { r: 0.012 }).box(0.17, 0.17, 0.01, C.red, 0, 0.035, 0.032, { rz: Math.PI / 4 });
	});

	// Bình men lam cắm cành đào cạnh trường kỷ
	const X = 21.55, Z = 0.4, rnd = dice(12), top = 0.72;
	s.lathe([[0, 0], [0.13, 0], [0.15, 0.03], [0.225, 0.26], [0.215, 0.42], [0.1, 0.6], [0.095, 0.66], [0.135, top], [0.1, top]], "#fdfaf3", X, 0, Z, 18);
	for (const [r0, r1, y, h] of [[0.153, 0.16, 0.04, 0.03], [0.229, 0.224, 0.235, 0.1], [0.104, 0.115, 0.575, 0.03]]) s.cyl(r1, r0, h, C.indigo, X, y, Z, 18);
	const grow = (a: number[], dir: number[], l: number, r: number, deep: number) => {
		const c = a.map((v, i) => v + dir[i] * l);
		c[2] = Math.max(0.12, c[2]);
		s.limb(a, c, r, r * 0.65, "#6d4a3c", 5);
		if (deep < 3) for (let i = 0; i < (deep ? 2 : 3); i++) { const d = dir.map((v, j) => v + (rnd() - 0.5) * (j === 1 ? 0.5 : 1.35)), n = Math.hypot(...d); grow(c, d.map(v => v / n), l * (0.66 + rnd() * 0.2), r * 0.65, deep + 1); }
		if (deep) for (let i = 0; i < 2; i++) {
			const k = 0.35 + rnd() * 0.65, p = a.map((v, j) => v + (c[j] - v) * k + (rnd() - 0.5) * 0.05), q = 0.038 + rnd() * 0.018;
			s.ball(q, ["#f49ab0", "#f7b6c4", C.rose][Math.floor(rnd() * 3)], p[0], p[1], p[2], { sy: 0.8 }, 6);
			if (rnd() < 0.25) s.ball(0.03, C.leaf, p[0] + 0.05, p[1] + 0.02, p[2] + 0.03, { sy: 0.4, sz: 1.5 }, 5);
		}
	};
	for (const d of [[-0.22, 0.97, 0.1], [0.24, 0.96, 0.12]]) grow([X, top - 0.1, Z], d, 0.44, 0.03, 0);

	// Đồng hồ quả lắc vỏ gỗ
	const { x, y, r, drop } = CLOCK;
	s.box(0.66, drop + 0.1, 0.09, C.woodDark, x, y - drop - 0.1, 0.045, { r: 0.02 }).box(0.5, drop - 0.68, 0.02, "#4a2f28", x, y - drop, 0.09).box(0.8, 0.07, 0.15, C.wood, x, y - drop - 0.16, 0.075, { r: 0.02 });
	s.cyl(r, r, 0.12, C.woodDark, x, y - 0.06, 0.06, 36, { rx: Math.PI / 2 }).any(new THREE.TorusGeometry(r - 0.02, 0.035, 6, 36), C.wood, { x, y, z: 0.12 });
}
/** Quả lắc, gốc ở trục quay. */
export function pendulum(): THREE.BufferGeometry {
	return new Bag().box(0.022, 0.96, 0.012, C.mustard, 0, -0.96, 0).cyl(0.105, 0.105, 0.025, C.mustard, 0, -0.99, 0.004, 18, { rx: Math.PI / 2 }).cyl(0.07, 0.07, 0.03, "#ffe08a", 0, -0.99, 0.006, 14, { rx: Math.PI / 2 }).geometry();
}
