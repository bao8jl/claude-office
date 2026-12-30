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
export const VN = { china: "#fffaf2", chrome: "#dfe4e8", tea: "#b5672f", coffee: "#4b2c20", iron: "#3b3a42", milk: "#d9b38c" };
export const GREEN = [C.leaf, C.leafDark, "#68a05f", "#94bf6e"];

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

/** Hộp vát cạnh 44 tam giác; pháp tuyến chuyển dần qua chỗ vát nên nhìn như bo tròn. */
function bevel(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
	const half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [];
	type V = { p: number[]; n: number[] };
	const v = (axis: number, s: number[]): V => ({ p: s.map((k, i) => k * (half[i] - (i === axis ? 0 : r))), n: s.map((k, i) => (i === axis ? k : 0)) });
	const tri = (a: V, b: V, c: V) => {
		const e = a.p.map((x, i) => b.p[i] - x), f = a.p.map((x, i) => c.p[i] - x);
		const out = (e[1] * f[2] - e[2] * f[1]) * a.p[0] + (e[2] * f[0] - e[0] * f[2]) * a.p[1] + (e[0] * f[1] - e[1] * f[0]) * a.p[2];
		for (const q of out > 0 ? [a, b, c] : [a, c, b]) { pos.push(...q.p); nor.push(...q.n); }
	};
	for (let a = 0; a < 3; a++) {
		const b = (a + 1) % 3, c = (a + 2) % 3, at = (sa: number, sb: number, sc: number) => { const s = [0, 0, 0]; s[a] = sa; s[b] = sb; s[c] = sc; return s; };
		for (const s of [-1, 1]) {
			const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, k]) => v(a, at(s, u, k)));
			tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
			for (const k of [-1, 1]) { // cạnh chạy dọc trục c, giữa mặt a và mặt b
				const [p0, p1, p2, p3] = [v(a, at(s, k, -1)), v(a, at(s, k, 1)), v(b, at(s, k, 1)), v(b, at(s, k, -1))];
				tri(p0, p1, p2); tri(p0, p2, p3);
			}
		}
	}
	for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(v(0, [x, y, z]), v(1, [x, y, z]), v(2, [x, y, z]));
	const g = new THREE.BufferGeometry();
	g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
	return g;
}
const SIZE = new THREE.Vector3();

/** Túi khối: `y` luôn là mặt dưới của món, đỡ phải cộng nửa chiều cao. Tự chia món lớn (có đổ bóng) và món nhỏ (không). */
export class Bag {
	private big = new Parts(); private small = new Parts();
	private used = [false, false];
	private ready: [THREE.BufferGeometry, boolean][] = [];
	box(w: number, h: number, d: number, color: Color, x: number, y: number, z: number, o: Turn = {}): this {
		const r = o.r ? Math.min(o.r, w / 2.01, h / 2.01, d / 2.01) : 0;
		return this.any(!r ? new THREE.BoxGeometry(w, h, d) : (o.q ?? 1) > 1 ? new RoundedBoxGeometry(w, h, d, 1, r) : bevel(w, h, d, r), color, { x, y: y + h / 2, z, rx: o.rx, ry: o.ry, rz: o.rz });
	}
	cyl(rTop: number, rBottom: number, h: number, color: Color, x: number, y: number, z: number, seg = 12, o: Turn = {}): this {
		return this.any(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, { x, y: y + h / 2, z, rx: o.rx, ry: o.ry, rz: o.rz });
	}
	ball(r: number, color: Color, x: number, y: number, z: number, o: At = {}, seg = 9): this { return this.any(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.62)), color, { ...o, x, y, z }); }
	any(g: THREE.BufferGeometry, color: Color, at: At): this {
		g.computeBoundingBox();
		g.boundingBox!.getSize(SIZE);
		const [, mid, max] = [SIZE.x * (at.sx ?? 1), SIZE.y * (at.sy ?? 1), SIZE.z * (at.sz ?? 1)].sort((a, b) => a - b), casts = max >= 0.35 && (mid >= 0.1 || max >= 1);
		(casts ? this.big : this.small).add(g, color, at);
		this.used[casts ? 0 : 1] = true;
		g.dispose();
		return this;
	}
	put(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1, casts = true): this {
		const [sx, sy, sz] = typeof s === "number" ? [s, s, s] : s;
		this.ready.push([g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz))), casts]);
		return this;
	}
	/** Dựng một món quanh gốc của nó rồi mới xoay và đặt vào chỗ. */
	sub(x: number, y: number, z: number, ry: number, s: number | [number, number, number], make: (b: Bag) => void): this {
		const b = new Bag();
		make(b);
		b.split().forEach((g, i) => { if (g.attributes.position) this.put(g, x, y, z, ry, s, !i); g.dispose(); });
		return this;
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
	private take(small: boolean): THREE.BufferGeometry[] {
		const i = small ? 1 : 0, list = this.ready.filter(r => r[1] !== small).map(r => r[0]);
		if (this.used[i]) list.push((small ? this.small : this.big).geometry());
		this.ready = this.ready.filter(r => r[1] === small); this.used[i] = false;
		return list;
	}
	private join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
		const g = list.length ? mergeGeometries(list, false) : new THREE.BufferGeometry();
		for (const l of list) l.dispose();
		return g;
	}
	/** Hai lưới: món lớn có đổ bóng, món nhỏ không. */
	split(): [THREE.BufferGeometry, THREE.BufferGeometry] { return [this.join(this.take(false)), this.join(this.take(true))]; }
	geometry(): THREE.BufferGeometry { return this.join([...this.take(false), ...this.take(true)]); }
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
/** `solid` ăn sáng bình thường, `leaf` lay theo gió, `lit` là chao đèn tự sáng, `halo` là quầng sáng giả ban đêm. */
export interface Out { solid: Bag; leaf: Bag; lit: Bag; halo: Quads }
export const makeOut = (): Out => ({ solid: new Bag(), leaf: new Bag(), lit: new Bag(), halo: new Quads() });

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
export function cup(b: Bag, x: number, y: number, z: number, s = 1) { b.cyl(0.048 * s, 0.036 * s, 0.065 * s, VN.china, x, y, z, 9).cyl(0.041 * s, 0.041 * s, 0.004, VN.tea, x, y + 0.064 * s, z, 9); }
/** Ấm trà gốm mờ, quai gỗ sồi. */
export function teapot(b: Bag, x: number, y: number, z: number, ry: number, s = 1, color: Color = C.forest) {
	b.sub(x, y, z, ry, s, b => {
		b.lathe([[0, 0], [0.085, 0], [0.13, 0.06], [0.12, 0.13], [0.06, 0.17], [0, 0.175]], color, 0, 0, 0, 12).cyl(0.02, 0.02, 0.03, C.oak, 0, 0.17, 0, 7);
		b.limb([0.1, 0.07, 0], [0.2, 0.15, 0], 0.024, 0.015, color, 6).any(new THREE.TorusGeometry(0.1, 0.012, 4, 10, Math.PI), C.oak, { y: 0.15 });
	});
}
/** Trà sữa trân châu mang về: ly nhựa trong, ống hút to. */
export function boba(b: Bag, x: number, y: number, z: number, s = 1, tea: Color = VN.milk) {
	b.cyl(0.052 * s, 0.043 * s, 0.045 * s, "#3b2620", x, y, z, 9).cyl(0.062 * s, 0.052 * s, 0.1 * s, tea, x, y + 0.045 * s, z, 9).cyl(0.066 * s, 0.066 * s, 0.012 * s, C.white, x, y + 0.145 * s, z, 9).cyl(0.012 * s, 0.012 * s, 0.13 * s, C.clay, x + 0.012 * s, y + 0.13 * s, z, 5, { rz: -0.15 });
}
/** Cà phê mang đi: ly giấy, nắp đen, vòng giữ nhiệt. */
export function togo(b: Bag, x: number, y: number, z: number, sleeve: Color, s = 1) { b.cyl(0.057 * s, 0.043 * s, 0.15 * s, C.linen, x, y, z, 10).cyl(0.055 * s, 0.049 * s, 0.06 * s, sleeve, x, y + 0.045 * s, z, 10).cyl(0.05 * s, 0.06 * s, 0.022 * s, C.black, x, y + 0.15 * s, z, 10); }
/** Chồng sách; trả về độ cao mặt trên. */
export function pile(b: Bag, x: number, y: number, z: number, n: number, rnd: () => number): number {
	for (let i = 0; i < n; i++) {
		const h = 0.035 + rnd() * 0.03, w = 0.3 - i * 0.02, ry = (rnd() - 0.5) * 0.6;
		b.box(w, h, 0.21, BOOKS[Math.floor(rnd() * BOOKS.length)], x, y, z, { ry }).box(w - 0.02, h * 0.6, 0.2, C.cream, x + 0.015, y + h * 0.2, z + 0.011, { ry });
		y += h;
	}
	return y;
}
export function pot(b: Bag, x: number, y: number, z: number, r: number, h: number, color: Color) {
	b.lathe([[0, 0], [r * 0.7, 0], [r * 0.98, h * 0.5], [r, h * 0.8], [r * 1.12, h * 0.84], [r * 1.12, h], [r * 0.95, h]], color, x, y, z, 14).cyl(r * 0.96, r * 0.96, 0.01, "#4b3326", x, y + h * 0.96, z, 12);
}
/** Bông tia tròn đầu, dựng đứng trong mặt phẳng XY, quay về +Z. */
export function sparkShape(r: number, rays = 11): THREE.BufferGeometry {
	const g = mergeGeometries(Array.from({ length: rays }, (_, i) => {
		const l = r * [1, 0.84, 0.95, 0.8][i % 4], w = r * 0.105;
		return new THREE.CapsuleGeometry(w, l - w, 1, 6).translate(0, (l - w) / 2, 0).rotateZ((-i / rays) * Math.PI * 2 + 0.12);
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
/** Phiến lá hai mặt mọc từ `p` theo hướng `a`, ngóc lên `up`, rũ dần `droop`; pháp tuyến hướng lên cho sáng mềm. */
export function blade(b: Bag, p: number[], a: number, len: number, wide: number, up: number, droop: number, color: Color, widths = [0.35, 1, 0.75, 0]) {
	const n = widths.length - 1, sx = Math.cos(a), sz = -Math.sin(a), rows: number[][][] = [];
	let [x, y, z] = p, e = up;
	for (let i = 0; i <= n; i++) {
		const w = (widths[i] * wide) / 2;
		rows.push([[x - sx * w, y, z - sz * w], [x + sx * w, y, z + sz * w]]);
		x += (Math.sin(a) * Math.cos(e) * len) / n; y += (Math.sin(e) * len) / n; z += (Math.cos(a) * Math.cos(e) * len) / n;
		e -= droop / n;
	}
	const pos: number[] = [], nor: number[] = [];
	for (let i = 0; i < n; i++) {
		const [l0, r0] = rows[i], [l1, r1] = rows[i + 1];
		for (const t of [[l0, r0, r1], [l0, r1, r0], [l0, r1, l1], [l0, l1, r1]]) for (const q of t) { pos.push(...q); nor.push(Math.sin(a) * 0.35, 0.9, Math.cos(a) * 0.35); }
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
	b.any(g, color, {});
}
/** Lưỡi hổ: phiến lá dựng thẳng, viền nhạt. */
export function sansevieria(o: Out, x: number, y: number, z: number, size: number, potColor: Color) {
	o.solid.cyl(size * 0.2, size * 0.16, size * 0.34, potColor, x, y, z, 14).cyl(size * 0.18, size * 0.18, 0.01, "#4b3326", x, y + size * 0.335, z, 10);
	for (let i = 0; i < 11; i++) {
		const a = i * 2.4, r = size * 0.045 * Math.sqrt(i), p = [x + Math.sin(a) * r, y + size * 0.32, z + Math.cos(a) * r], l = size * (0.5 + ((i * 7) % 5) * 0.08);
		blade(o.leaf, p, a, l, size * 0.13, 1.42, 0.12, "#b9c476", [0.7, 1, 0.8, 0]); blade(o.leaf, [p[0] + Math.sin(a) * 0.003, p[1], p[2] + Math.cos(a) * 0.003], a, l * 0.97, size * 0.09, 1.42, 0.12, i % 2 ? C.leafDark : "#3f6d4a", [0.7, 1, 0.8, 0]);
	}
}
export function vine(b: Bag, x: number, y: number, z: number, long: number, seed: number, dx: number, dz: number) {
	const rnd = dice(seed);
	pot(b, x, y, z, 0.12, 0.18, VN.china);
	for (let i = 0; i < 9; i++) b.ball(0.075, i % 2 ? C.leaf : C.leafDark, x + (rnd() - 0.5) * 0.26, y + 0.2 + rnd() * 0.07, z + (rnd() - 0.5) * 0.26, { sy: 0.6 }, 6);
	for (let k = -1; k <= 1; k++) for (let i = 0; i < Math.floor((long * (1 - Math.abs(k) * 0.35)) / 0.085); i++)
		b.ball(0.045, i % 2 ? C.leaf : "#8fbf74", x + dx * 0.16 + dz * k * 0.09 + (rnd() - 0.5) * 0.05, y + 0.1 - i * 0.085, z + dz * 0.16 + dx * k * 0.09 + (rnd() - 0.5) * 0.05, { sy: 0.7 }, 5);
}
