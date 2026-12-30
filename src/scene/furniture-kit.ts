// Đồ nghề dựng hình: túi khối, tấm phẳng và những món nhỏ dùng lại ở nhiều chỗ.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Parts, type At } from "./geo.ts";
import { C } from "./palette.ts";

export type Color = THREE.ColorRepresentation;
/** `r` bo cạnh, `q` số nấc bo (món to nhìn gần thì 2-3). */
interface Turn { r?: number; q?: number; rx?: number; ry?: number; rz?: number }
/** Màu riêng của vài món, chưa đáng vào bảng chung. */
export const VN = { cane: "#b98a4c", glaze: "#8a4f36", china: "#fffaf2", mint: "#bcd8d6", chrome: "#dfe4e8", tea: "#b5672f", coffee: "#4b2c20", kumquat: "#ff9d2e", mai: "#ffd23f", iron: "#4a4450" };

/** Số ngẫu nhiên cố định theo hạt giống, để đồ trên bàn không đổi giữa các lần dựng. */
export function dice(seed: number): () => number {
	let s = (seed * 2654435761 + 0x9e3779b9) >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
export const tone = (c: Color, k: number) => new THREE.Color(c).multiplyScalar(k);

/** Túi khối: `y` luôn là mặt dưới của món, đỡ phải cộng nửa chiều cao. */
export class Bag {
	private parts = new Parts();
	private used = false;
	private ready: THREE.BufferGeometry[] = [];
	box(w: number, h: number, d: number, color: Color, x: number, y: number, z: number, o: Turn = {}): this {
		const g = o.r ? new RoundedBoxGeometry(w, h, d, o.q ?? 1, Math.min(o.r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
		this.parts.add(g, color, { x, y: y + h / 2, z, rx: o.rx, ry: o.ry, rz: o.rz });
		g.dispose();
		this.used = true;
		return this;
	}
	cyl(rTop: number, rBottom: number, h: number, color: Color, x: number, y: number, z: number, seg = 12, o: Turn = {}): this {
		this.parts.cyl(rTop, rBottom, h, color, { x, y: y + h / 2, z, rx: o.rx, ry: o.ry, rz: o.rz }, seg);
		this.used = true;
		return this;
	}
	ball(r: number, color: Color, x: number, y: number, z: number, o: At = {}, seg = 10): this { return this.any(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), color, { ...o, x, y, z }); }
	any(g: THREE.BufferGeometry, color: Color, at: At): this {
		this.parts.add(g, color, at);
		g.dispose();
		this.used = true;
		return this;
	}
	put(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1): this {
		const [sx, sy, sz] = typeof s === "number" ? [s, s, s] : s;
		this.ready.push(g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz))));
		return this;
	}
	/** Dựng một món quanh gốc của nó rồi mới xoay và đặt vào chỗ. */
	sub(x: number, y: number, z: number, ry: number, s: number | [number, number, number], make: (b: Bag) => void): this {
		const b = new Bag();
		make(b);
		return this.put(b.geometry(), x, y, z, ry, s);
	}
	/** Đồ tiện tròn: chum, chậu, ấm; mỗi điểm là [bán kính, độ cao]. */
	lathe(p: [number, number][], color: Color, x: number, y: number, z: number, seg = 16): this { return this.any(new THREE.LatheGeometry(p.map(([r, h]) => new THREE.Vector2(r, h)), seg), color, { x, y, z }); }
	/** Que tròn nối hai điểm: cành, nan, chân ghế. */
	limb(a: number[], c: number[], r0: number, r1: number, color: Color, seg = 5): this {
		const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), l = d.length();
		const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
		return this.any(new THREE.CylinderGeometry(r1, r0, l, seg), color, { x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2, z: (a[2] + c[2]) / 2, rx: e.x, ry: e.y, rz: e.z });
	}
	tube(p: number[][], r: number, color: Color, seg = 12, side = 5): this { return this.any(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(q[0], q[1], q[2]))), seg, r, side), color, {}); }
	geometry(): THREE.BufferGeometry {
		const list = this.used ? [this.parts.geometry(), ...this.ready] : this.ready;
		const g = list.length ? mergeGeometries(list, false) : new THREE.BufferGeometry();
		for (const l of list) l.dispose();
		this.ready = []; this.used = false;
		return g;
	}
}

/** Các tấm phẳng có ảnh và độ trong ở từng đỉnh: bóng, quầng sáng, kính, tranh. */
export class Quads {
	private pos: number[] = []; private uv: number[] = []; private col: number[] = []; private nor: number[] = []; private index: number[] = [];
	private c = new THREE.Color();
	/** Bốn góc: dưới trái, dưới phải, trên phải, trên trái, nhìn từ mặt trước. */
	add(p: number[][], [u0, v0, u1, v1]: number[], color: Color = "#fff", a: number | number[] = 1): this {
		const n = this.pos.length / 3, e = (i: number, j: number) => p[i][j] - p[0][j];
		this.c.set(color);
		const nx = e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), ny = e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), nz = e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0), l = Math.hypot(nx, ny, nz) || 1;
		p.forEach((q, i) => {
			this.pos.push(q[0], q[1], q[2]);
			this.col.push(this.c.r, this.c.g, this.c.b, typeof a === "number" ? a : a[i]);
			this.nor.push(nx / l, ny / l, nz / l);
		});
		this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
		this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
		return this;
	}
	/** Nằm trên sàn hay mặt bàn. */
	flat(x: number, y: number, z: number, w: number, d: number, uv: number[], color: Color = "#fff", a = 1, ry = 0): this {
		const c = Math.cos(ry), s = Math.sin(ry), at = (i: number, j: number) => [x + i * c + j * s, y, z - i * s + j * c];
		return this.add([at(-w / 2, d / 2), at(w / 2, d / 2), at(w / 2, -d / 2), at(-w / 2, -d / 2)], uv, color, a);
	}
	/** Dựng đứng, mặt quay về +Z. */
	north(x: number, y: number, z: number, w: number, h: number, uv: number[], color: Color = "#fff", a: number | number[] = 1): this {
		return this.add([[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], uv, color, a);
	}
	/** Dựng đứng, mặt quay về +X. */
	west(z: number, y: number, x: number, w: number, h: number, uv: number[], color: Color = "#fff", a: number | number[] = 1): this {
		return this.add([[x, y - h / 2, z + w / 2], [x, y - h / 2, z - w / 2], [x, y + h / 2, z - w / 2], [x, y + h / 2, z + w / 2]], uv, color, a);
	}
	geometry(): THREE.BufferGeometry {
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
		g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
		g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
		g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 4));
		g.setIndex(this.index);
		return g;
	}
}

/** Ảnh quầng tròn ở nửa trái, ô vuông mềm ở nửa phải (vẽ trong art.ts). */
export const ROUND = [0.004, 0, 0.496, 1], SQUARE = [0.504, 0, 0.996, 1];
export const WARM = "#ffbe73";
/** `solid` ăn sáng bình thường, `lit` là chao đèn tự sáng, `halo` là quầng sáng giả ban đêm. */
export interface Out { solid: Bag; lit: Bag; halo: Quads }
export const makeOut = (): Out => ({ solid: new Bag(), lit: new Bag(), halo: new Quads() });

export const BOOKS = ["#d97757", "#4f9d9a", "#eeb24c", "#6a4c6b", "#7fae6b", "#e58a96", "#5b8fd1", "#f3e3c8", "#b9503f", "#3f6f73", "#8a78c9", "#c98f6b"];

// --- Món nhỏ ----------------------------------------------------------------------------------------------------------
export function mug(b: Bag, x: number, y: number, z: number, color: Color, s = 1) {
	b.cyl(0.062 * s, 0.055 * s, 0.13 * s, color, x, y, z, 12).cyl(0.05 * s, 0.05 * s, 0.006, VN.coffee, x, y + 0.128 * s, z, 12);
	b.any(new THREE.TorusGeometry(0.038 * s, 0.012 * s, 5, 10), color, { x: x + 0.07 * s, y: y + 0.065 * s, z });
}
/** Phin nhôm đặt trên ly cà phê sữa. */
export function phin(b: Bag, x: number, y: number, z: number, s = 1) {
	b.cyl(0.066 * s, 0.056 * s, 0.05 * s, "#f0d9b4", x, y, z, 12).cyl(0.07 * s, 0.066 * s, 0.075 * s, VN.coffee, x, y + 0.05 * s, z, 12);
	b.cyl(0.105 * s, 0.105 * s, 0.014 * s, C.steel, x, y + 0.125 * s, z, 14).cyl(0.068 * s, 0.062 * s, 0.1 * s, VN.chrome, x, y + 0.139 * s, z, 14).cyl(0.074 * s, 0.074 * s, 0.014 * s, C.steel, x, y + 0.239 * s, z, 14).ball(0.018 * s, VN.iron, x, y + 0.262 * s, z, {}, 6);
}
export function cup(b: Bag, x: number, y: number, z: number, s = 1) {
	b.cyl(0.05 * s, 0.032 * s, 0.065 * s, VN.china, x, y, z, 10).cyl(0.051 * s, 0.05 * s, 0.014 * s, C.indigo, x, y + 0.04 * s, z, 10).cyl(0.042 * s, 0.042 * s, 0.004, VN.tea, x, y + 0.064 * s, z, 10);
}
/** Ấm trà sứ men lam. */
export function teapot(b: Bag, x: number, y: number, z: number, ry: number, s = 1) {
	b.sub(x, y, z, ry, s, b => {
		b.lathe([[0, 0], [0.075, 0], [0.13, 0.07], [0.125, 0.13], [0.07, 0.185], [0, 0.19]], VN.china, 0, 0, 0, 14).cyl(0.131, 0.128, 0.022, C.indigo, 0, 0.075, 0, 14).cyl(0.03, 0.074, 0.025, C.indigo, 0, 0.18, 0, 12).ball(0.02, VN.china, 0, 0.22, 0, {}, 6);
		b.limb([0.1, 0.07, 0], [0.21, 0.17, 0], 0.026, 0.016, VN.china, 7).any(new THREE.TorusGeometry(0.1, 0.012, 5, 12, Math.PI), VN.cane, { y: 0.17 });
	});
}
export function pile(b: Bag, x: number, y: number, z: number, n: number, rnd: () => number) {
	for (let i = 0; i < n; i++) {
		const h = 0.035 + rnd() * 0.03, w = 0.3 - i * 0.02, ry = (rnd() - 0.5) * 0.6;
		b.box(w, h, 0.21, BOOKS[Math.floor(rnd() * BOOKS.length)], x, y, z, { ry }).box(w - 0.02, h * 0.6, 0.2, C.cream, x + 0.012, y + h * 0.2, z + 0.008, { ry });
		y += h;
	}
}
export function pot(b: Bag, x: number, y: number, z: number, r: number, h: number, color: Color) {
	b.lathe([[0, 0], [r * 0.7, 0], [r * 0.98, h * 0.5], [r, h * 0.8], [r * 1.12, h * 0.84], [r * 1.12, h], [r * 0.95, h]], color, x, y, z, 14).cyl(r * 0.96, r * 0.96, 0.01, "#4b3326", x, y + h * 0.96, z, 12);
}
/** Bông tia tròn đầu, dựng đứng trong mặt phẳng XY, quay về +Z. */
export function sparkShape(r: number, rays = 11): THREE.BufferGeometry {
	const g = mergeGeometries(Array.from({ length: rays }, (_, i) => {
		const l = r * [1, 0.84, 0.95, 0.8][i % 4], w = r * 0.105;
		return new THREE.CapsuleGeometry(w, l - w, 2, 6).translate(0, (l - w) / 2, 0).rotateZ((-i / rays) * Math.PI * 2 + 0.12);
	}), false)!;
	return g.scale(1, 1, 0.5);
}
export function spark(b: Bag, x: number, y: number, z: number, r: number, color: Color = C.clay, o: At = {}) { b.any(sparkShape(r), color, { ...o, x, y, z }); }
/** Khối linh vật vuông cam, mắt đen, bốn chân ngắn; mặt quay về +Z. */
export function mascot(b: Bag, x: number, y: number, z: number, s = 1, ry = 0) {
	b.sub(x, y, z, ry, s, b => {
		b.box(0.26, 0.17, 0.16, C.clay, 0, 0.055, 0, { r: 0.022 }).box(0.05, 0.06, 0.09, C.clay, -0.15, 0.1, 0, { r: 0.015 }).box(0.05, 0.06, 0.09, C.clay, 0.15, 0.1, 0, { r: 0.015 });
		for (const u of [-0.095, -0.04, 0.04, 0.095]) b.box(0.032, 0.07, 0.08, C.clay, u, 0, 0);
		for (const u of [-0.065, 0.065]) b.box(0.026, 0.055, 0.012, C.dark, u, 0.125, 0.08);
	});
}
/** Nón lá úp, quai lụa. */
export function hat(b: Bag, x: number, y: number, z: number, r: number, o: At = {}) {
	b.any(new THREE.ConeGeometry(r, r * 0.62, 20), C.straw, { ...o, x, y: y + r * 0.31, z });
	if (o.rx || o.rz) return;
	for (const k of [0.32, 0.62, 0.95]) b.any(new THREE.TorusGeometry(r * k, r * 0.018, 4, 18), C.bamboo, { x, y: y + r * 0.62 * (1 - k) + r * 0.01, z, rx: Math.PI / 2 });
}
export function cactus(b: Bag, x: number, y: number, z: number, s: number, kind: number, potColor: Color = C.clay) {
	pot(b, x, y, z, 0.1 * s, 0.13 * s, potColor);
	const top = y + 0.12 * s;
	if (kind % 2) {
		b.any(new THREE.CapsuleGeometry(0.055 * s, 0.17 * s, 3, 8), C.leaf, { x, y: top + 0.12 * s, z });
		b.tube([[x + 0.04 * s, top + 0.1 * s, z], [x + 0.11 * s, top + 0.1 * s, z], [x + 0.12 * s, top + 0.19 * s, z]], 0.028 * s, C.leaf, 6, 6).tube([[x - 0.04 * s, top + 0.06 * s, z], [x - 0.1 * s, top + 0.07 * s, z], [x - 0.11 * s, top + 0.14 * s, z]], 0.026 * s, C.leaf, 6, 6);
	} else {
		b.ball(0.1 * s, C.leafDark, x, top + 0.075 * s, z, {}, 9);
		for (let i = 0; i < 6; i++) b.ball(0.012 * s, C.cream, x + Math.sin(i * 2.4) * 0.09 * s, top + (0.05 + (i % 3) * 0.04) * s, z + Math.cos(i * 2.4) * 0.09 * s, {}, 4);
	}
	b.ball(0.03 * s, C.rose, x, top + (kind % 2 ? 0.27 : 0.18) * s, z, { sy: 0.7 }, 6);
}
/** Cây lá to kiểu trầu bà: từng lá cong toả quanh thân. */
export function plant(b: Bag, x: number, y: number, z: number, size: number, leaves: number, seed: number, potColor: Color = C.clay) {
	const rnd = dice(seed), ph = size * 0.26;
	pot(b, x, y, z, size * 0.19, ph, potColor);
	for (let i = 0; i < leaves; i++) {
		const a = i * 2.4 + rnd() * 0.5, up = 0.35 + 0.65 * ((i + 0.5) / leaves), out = size * (0.12 + 0.24 * (1 - up * 0.75) + rnd() * 0.05), top = y + ph + size * 0.68 * up;
		const lx = x + Math.sin(a) * out, lz = z + Math.cos(a) * out, len = size * ((size > 1 ? 0.135 : 0.17) + rnd() * 0.05);
		b.any(new THREE.SphereGeometry(1, size > 1 ? 10 : 7, 5), [C.leaf, C.leafDark, "#68a05f", "#8fbf74"][i % 4], { x: lx, y: top, z: lz, ry: a, rx: 0.75 - up * 0.7, sx: len * 0.62, sy: len * 0.13, sz: len });
		b.limb([x, y + ph, z], [lx, top, lz], size * 0.014, size * 0.009, C.leafDark, 4);
	}
}
/** Cây lưỡi hổ thon, cho góc hẹp. */
export function sansevieria(b: Bag, x: number, y: number, z: number, size: number, seed: number, potColor: Color) {
	const rnd = dice(seed);
	pot(b, x, y, z, size * 0.2, size * 0.32, potColor);
	for (let i = 0; i < 9; i++) {
		const a = i * 2.4, r = size * 0.1 * Math.sqrt(i / 9), h = size * (0.5 + rnd() * 0.35);
		b.any(new THREE.ConeGeometry(size * 0.055, h, 4), i % 3 ? C.leafDark : "#8db66a", { x: x + Math.sin(a) * r * 1.6, y: y + size * 0.3 + h / 2, z: z + Math.cos(a) * r * 1.6, rx: Math.cos(a) * 0.14, rz: -Math.sin(a) * 0.14, sz: 0.55, ry: a });
	}
}
export function vine(b: Bag, x: number, y: number, z: number, long: number, seed: number, dx: number, dz: number) {
	const rnd = dice(seed);
	pot(b, x, y, z, 0.12, 0.18, VN.china);
	for (let i = 0; i < 9; i++) b.ball(0.075, i % 2 ? C.leaf : C.leafDark, x + (rnd() - 0.5) * 0.26, y + 0.2 + rnd() * 0.07, z + (rnd() - 0.5) * 0.26, { sy: 0.6 }, 6);
	for (let k = -1; k <= 1; k++) for (let i = 0; i < Math.floor((long * (1 - Math.abs(k) * 0.35)) / 0.085); i++)
		b.ball(0.045, i % 2 ? C.leaf : "#8fbf74", x + dx * 0.16 + dz * k * 0.09 + (rnd() - 0.5) * 0.05, y + 0.1 - i * 0.085, z + dz * 0.16 + dx * k * 0.09 + (rnd() - 0.5) * 0.05, { sy: 0.7 }, 5);
}
