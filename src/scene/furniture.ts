// Đồ đạc: mỗi hàm bỏ khối của mình vào các túi, túi nào cũng chỉ thành một lưới.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CAT_BED } from "../sim/layout.ts";
import { Parts, type At } from "./geo.ts";
import { C, PROJECTS } from "./palette.ts";

type Color = THREE.ColorRepresentation;
interface Turn { r?: number; rx?: number; ry?: number; rz?: number }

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

/** Mẫu KayKit đã nướng màu vào đỉnh: bảng màu của bộ này toàn dải màu thẳng nên không mất gì, đổi lại cả phòng vẽ một lần. */
const kit = new Map<string, THREE.BufferGeometry>();
const NAMES = [
	"armchair_pillows", "couch_pillows", "table_low", "table_medium_long", "chair_A", "chair_C", "cactus_small_A", "cactus_small_B", "cactus_medium_A",
	"book_set", "fridge_A", "kitchencounter_sink_backsplash", "kitchencounter_straight_A_backsplash", "shelf_papertowel_decorated", "shelf_A_big",
	"shelf_B_small_decorated", "shelf_B_large_decorated", "jar_A_small", "jar_B_medium", "jar_C_small", "rug_rectangle_stripes_B", "rug_oval_A",
] as const;
export async function loadKit() {
	const loader = new GLTFLoader(), pixels = new Map<string, ImageData>();
	const read = (m: THREE.Texture) => {
		const img = m.image as ImageBitmap, key = m.name + img.width;
		let d = pixels.get(key);
		if (!d) {
			const c = document.createElement("canvas");
			c.width = img.width; c.height = img.height;
			const x = c.getContext("2d")!;
			x.drawImage(img, 0, 0);
			pixels.set(key, d = x.getImageData(0, 0, c.width, c.height));
		}
		return d;
	};
	await Promise.all(NAMES.map(async name => {
		const { scene } = await loader.loadAsync(`./models/${name}.gltf`), list: THREE.BufferGeometry[] = [];
		scene.updateMatrixWorld(true);
		scene.traverse(o => {
			if (!(o instanceof THREE.Mesh)) return;
			const map = (o.material as THREE.MeshStandardMaterial).map!, d = read(map);
			const g = (o.geometry as THREE.BufferGeometry).toNonIndexed().applyMatrix4(o.matrixWorld), uv = g.attributes.uv, n = uv.count;
			const colors = new Float32Array(n * 3), c = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
			for (let i = 0; i < n; i++) {
				const px = Math.min(d.width - 1, Math.max(0, Math.floor(uv.getX(i) * d.width))), py = Math.min(d.height - 1, Math.max(0, Math.floor(uv.getY(i) * d.height)));
				const k = (py * d.width + px) * 4;
				c.setRGB(d.data[k] / 255, d.data[k + 1] / 255, d.data[k + 2] / 255, THREE.SRGBColorSpace).getHSL(hsl);
				// Bộ màu gốc rực như kẹo; dịu bớt cho hợp căn phòng.
				c.setHSL(hsl.h, hsl.s * (name.startsWith("kitchencounter") ? 0.62 : 0.8), hsl.l).toArray(colors, i * 3);
			}
			for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
			g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
			list.push(g);
			map.dispose();
		});
		kit.set(name, mergeGeometries(list, false));
	}));
}

/** Túi khối: `y` luôn là mặt dưới của món, đỡ phải cộng nửa chiều cao. */
export class Bag {
	private parts = new Parts();
	private used = false;
	private ready: THREE.BufferGeometry[] = [];
	box(w: number, h: number, d: number, color: Color, x: number, y: number, z: number, o: Turn = {}): this {
		const g = o.r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(o.r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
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
	kit(name: (typeof NAMES)[number], x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1): this { return this.put(kit.get(name)!, x, y, z, ry, s); }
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

/** Ảnh quầng tròn ở nửa trái, ô vuông mềm ở nửa phải (vẽ trong screens.ts). */
export const ROUND = [0.004, 0, 0.496, 1], SQUARE = [0.504, 0, 0.996, 1];
export const WARM = "#ffbe73";
/** `solid` ăn sáng bình thường, `lit` là chao đèn tự sáng, `halo` là quầng sáng giả ban đêm. */
export interface Out { solid: Bag; lit: Bag; halo: Quads }
export const makeOut = (): Out => ({ solid: new Bag(), lit: new Bag(), halo: new Quads() });

const BOOKS = ["#d97757", "#4f9d9a", "#eeb24c", "#6a4c6b", "#7fae6b", "#e58a96", "#5b8fd1", "#f3e3c8", "#b9503f", "#3f6f73", "#8a78c9", "#c98f6b"];

function mug(b: Bag, x: number, y: number, z: number, color: Color, s = 1) {
	b.cyl(0.062 * s, 0.055 * s, 0.13 * s, color, x, y, z, 12).cyl(0.05 * s, 0.05 * s, 0.006, "#5a3525", x, y + 0.128 * s, z, 12);
	b.any(new THREE.TorusGeometry(0.038 * s, 0.012 * s, 5, 10), color, { x: x + 0.07 * s, y: y + 0.065 * s, z });
}
function pile(b: Bag, x: number, y: number, z: number, n: number, rnd: () => number) {
	for (let i = 0; i < n; i++) {
		const h = 0.035 + rnd() * 0.03, w = 0.3 - i * 0.02, ry = (rnd() - 0.5) * 0.6;
		b.box(w, h, 0.21, BOOKS[Math.floor(rnd() * BOOKS.length)], x, y, z, { ry }).box(w - 0.02, h * 0.6, 0.2, C.cream, x + 0.012, y + h * 0.2, z + 0.008, { ry });
		y += h;
	}
}
function pot(b: Bag, x: number, y: number, z: number, r: number, h: number, color: Color) {
	b.cyl(r, r * 0.76, h, color, x, y, z, 14).cyl(r * 1.1, r * 1.1, h * 0.18, tone(color, 1.12), x, y + h * 0.84, z, 14).cyl(r * 0.96, r * 0.96, 0.01, "#4b3326", x, y + h * 1.02, z, 12);
}
/** Cây lá to kiểu trầu bà: từng lá cong toả quanh thân. */
export function plant(b: Bag, x: number, y: number, z: number, size: number, leaves: number, seed: number, potColor: Color = C.clay) {
	const rnd = dice(seed), ph = size * 0.26;
	pot(b, x, y, z, size * 0.19, ph, potColor);
	for (let i = 0; i < leaves; i++) {
		const a = i * 2.4 + rnd() * 0.5, up = 0.35 + 0.65 * ((i + 0.5) / leaves), out = size * (0.12 + 0.24 * (1 - up * 0.75) + rnd() * 0.05), top = y + ph + size * 0.68 * up;
		const lx = x + Math.sin(a) * out, lz = z + Math.cos(a) * out, len = size * ((size > 1 ? 0.135 : 0.17) + rnd() * 0.05);
		b.any(new THREE.SphereGeometry(1, size > 1 ? 10 : 7, 5), [C.leaf, C.leafDark, "#68a05f", "#8fbf74"][i % 4], { x: lx, y: top, z: lz, ry: a, rx: 0.75 - up * 0.7, sx: len * 0.62, sy: len * 0.13, sz: len });
		const stem = new THREE.Vector3(lx - x, top - y - ph, lz - z), l = stem.length();
		const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), stem.normalize()));
		b.any(new THREE.CylinderGeometry(size * 0.009, size * 0.014, l, 4), C.leafDark, { x: (lx + x) / 2, y: (top + y + ph) / 2, z: (lz + z) / 2, rx: e.x, ry: e.y, rz: e.z });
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
function vine(b: Bag, x: number, y: number, z: number, long: number, seed: number, dx: number, dz: number) {
	const rnd = dice(seed);
	b.cyl(0.13, 0.1, 0.18, "#f0e2cd", x, y, z, 12);
	for (let i = 0; i < 9; i++) b.ball(0.075, i % 2 ? C.leaf : C.leafDark, x + (rnd() - 0.5) * 0.26, y + 0.2 + rnd() * 0.07, z + (rnd() - 0.5) * 0.26, { sy: 0.6 }, 6);
	for (let k = -1; k <= 1; k++) for (let i = 0; i < Math.floor((long * (1 - Math.abs(k) * 0.35)) / 0.085); i++)
		b.ball(0.045, i % 2 ? C.leaf : "#8fbf74", x + dx * 0.16 + dz * k * 0.09 + (rnd() - 0.5) * 0.05, y + 0.1 - i * 0.085, z + dz * 0.16 + dx * k * 0.09 + (rnd() - 0.5) * 0.05, { sy: 0.7 }, 5);
}

/** Màn hình của mỗi bàn, tính từ tâm bàn; screens.ts vẽ nội dung lên cả hai mặt. */
export const MONITOR = { x: -0.2, y: 1.36, z: 0.62, w: 1.16, h: 0.69, half: 0.034 };

const CHAIRS = ["#4f9d9a", "#d97757", "#6a4c6b", "#eeb24c", "#5b8fd1", "#7fae6b", "#e58a96"];
export function desk(o: Out, cell: number, x: number, z: number) {
	const rnd = dice(cell + 11), b = new Bag(), top = [C.woodLight, "#cf9a68", "#e4b98b"][cell % 3], y = 0.82;
	b.box(2.3, 0.065, 1.14, top, 0, y - 0.065, 0.35, { r: 0.028 });
	b.box(2.14, 0.62, 0.05, C.cream, 0, 0.13, 0.865, { r: 0.02 }); // tấm che trước, chỗ gắn bảng tên
	b.box(0.07, 0.755, 0.98, tone(top, 0.86), -1.06, 0, 0.36).box(0.07, 0.755, 0.98, tone(top, 0.86), 1.06, 0, 0.36);
	b.box(0.5, 0.6, 0.8, "#f1e2cb", 0.76, 0.14, 0.4, { r: 0.02 });
	for (let i = 0; i < 3; i++) b.box(0.44, 0.17, 0.02, tone(top, 0.95), 0.76, 0.17 + i * 0.19, -0.005).box(0.14, 0.025, 0.02, C.steel, 0.76, 0.25 + i * 0.19, -0.022);
	// Bàn phím, chuột
	const board = ["#f4ece0", "#3f3947", "#e9d8c2"][Math.floor(rnd() * 3)], key = board === "#3f3947" ? "#6d6478" : "#fffaf2", accent = CHAIRS[Math.floor(rnd() * 7)];
	b.box(1.02, 0.008, 0.3, tone(accent, 0.8), 0.13, y, -0.05, { r: 0.004 });
	b.box(0.6, 0.026, 0.21, board, 0, y + 0.006, -0.08, { r: 0.012 });
	for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) b.box(0.05, 0.014, 0.045, k === 0 && r === 0 ? accent : key, -0.244 + k * 0.061, y + 0.03, -0.14 + r * 0.056);
	b.box(0.3, 0.014, 0.034, key, 0, y + 0.03, 0.005);
	b.ball(0.048, board, 0.47, y + 0.02, -0.06, { sy: 0.55, sz: 1.4 }, 8);
	// Màn hình: khung mỏng, hai mặt đều chừa chỗ cho nội dung
	const M = MONITOR, shell = cell % 4 === 1 ? "#f2e8da" : "#38323f";
	b.box(M.w + 0.09, M.h + 0.09, 0.055, shell, M.x, M.y - M.h / 2 - 0.045, M.z, { r: 0.025 });
	b.box(0.07, 0.24, 0.06, C.steel, M.x, y + 0.01, M.z).box(0.42, 0.022, 0.24, C.steel, M.x, y, M.z, { r: 0.01 });
	// Ghế xoay năm chân
	const seat = CHAIRS[(cell * 3 + 1) % 7], cz = -0.7;
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * Math.PI * 2 + 0.3;
		b.box(0.05, 0.04, 0.3, "#4a4450", Math.sin(a) * 0.15, 0.06, cz + Math.cos(a) * 0.15, { ry: a }).ball(0.042, "#2f2a36", Math.sin(a) * 0.29, 0.042, cz + Math.cos(a) * 0.29, {}, 6);
	}
	b.cyl(0.035, 0.035, 0.28, C.steel, 0, 0.08, cz, 8);
	b.box(0.62, 0.11, 0.6, seat, 0, 0.33, cz + 0.02, { r: 0.05 });
	b.box(0.07, 0.4, 0.05, "#4a4450", 0, 0.36, cz - 0.31).box(0.56, 0.6, 0.1, tone(seat, 1.06), 0, 0.62, cz - 0.29, { r: 0.05, rx: -0.1 });
	b.box(0.06, 0.05, 0.32, "#4a4450", -0.33, 0.6, cz + 0.02, { r: 0.02 }).box(0.06, 0.05, 0.32, "#4a4450", 0.33, 0.6, cz + 0.02, { r: 0.02 });
	b.box(0.04, 0.2, 0.05, "#4a4450", -0.33, 0.41, cz + 0.02).box(0.04, 0.2, 0.05, "#4a4450", 0.33, 0.41, cz + 0.02);

	// Đồ lặt vặt: mỗi góc bàn một món, không bàn nào giống bàn cạnh nó
	const things: ((x: number, z: number) => void)[] = [
		(x, z) => { b.kit(cell % 2 ? "cactus_small_A" : "cactus_small_B", x, y, z, rnd() * 6, 0.62); },
		(x, z) => { pile(b, x, y, z, 3 + Math.floor(rnd() * 3), rnd); if (rnd() < 0.6) mug(b, x, y + 0.2, z, accent); },
		(x, z) => { b.box(0.26, 0.3, 0.03, C.wood, x, y, z, { rx: -0.2, ry: 0.5, r: 0.012 }).box(0.2, 0.24, 0.032, "#a8d3dd", x + 0.004, y + 0.03, z + 0.005, { rx: -0.2, ry: 0.5 }).ball(0.05, C.coral, x + 0.012, y + 0.13, z + 0.02, { sz: 0.3 }, 8); },
		(x, z) => { // đèn bàn
			b.cyl(0.09, 0.1, 0.025, accent, x, y, z, 14).cyl(0.012, 0.012, 0.34, C.steel, x, y + 0.02, z, 6);
			o.lit.any(new THREE.CylinderGeometry(0.075, 0.15, 0.17, 14, 1), "#ffe3ad", { x: x + deskX, y: y + 0.4, z: z + deskZ });
			o.halo.flat(x + deskX, y + 0.008, z + deskZ, 1.25, 1.05, ROUND, WARM, 0.85).flat(x + deskX, 0.05, z + deskZ + 0.6, 3.2, 3.2, ROUND, WARM, 0.32);
		},
		(x, z) => { // gấu bông
			const f = ["#c58b5c", "#f2d9b8", "#b99bc9"][cell % 3];
			b.ball(0.1, f, x, y + 0.09, z).ball(0.085, f, x, y + 0.23, z + 0.01).ball(0.032, f, x - 0.065, y + 0.3, z, {}, 6).ball(0.032, f, x + 0.065, y + 0.3, z, {}, 6);
			b.ball(0.036, "#fbead2", x, y + 0.215, z + 0.075, {}, 6).ball(0.012, C.ink, x - 0.032, y + 0.25, z + 0.085, {}, 5).ball(0.012, C.ink, x + 0.032, y + 0.25, z + 0.085, {}, 5);
			b.ball(0.035, f, x - 0.075, y + 0.04, z + 0.08, {}, 6).ball(0.035, f, x + 0.075, y + 0.04, z + 0.08, {}, 6);
		},
		(x, z) => { // vịt cao su
			b.ball(0.085, "#ffd24d", x, y + 0.07, z, { sz: 1.25 }).ball(0.062, "#ffd24d", x, y + 0.18, z + 0.05).any(new THREE.ConeGeometry(0.028, 0.06, 6), "#ff8a3d", { x, y: y + 0.17, z: z + 0.125, rx: Math.PI / 2 });
			b.ball(0.01, C.ink, x - 0.03, y + 0.2, z + 0.1, {}, 5).ball(0.01, C.ink, x + 0.03, y + 0.2, z + 0.1, {}, 5);
		},
		(x, z) => { b.kit("book_set", x, y + 0.19, z, 0.1, 0.72); },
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
	const deskX = x, deskZ = z, spots: [number, number][] = [[0.76, 0.68], [-0.97, 0.62], [0.92, 0.22]];
	// Cứ ba bàn có một bàn bật đèn; hai góc còn lại rút lần lượt nên bàn sát nhau luôn khác.
	things[cell % 3 === 0 ? 3 : (cell * 7 + 2) % 10](...spots[0]);
	const second = (cell * 3 + 5) % 10;
	things[second === 3 ? 0 : second](...spots[1]);
	mug(b, spots[2][0], y, spots[2][1], CHAIRS[(cell * 5 + 2) % 7]);
	// Giấy tờ và giấy nhớ
	for (let i = 0; i < 3; i++) b.box(0.21, 0.005, 0.29, i === 1 ? "#fdf1c7" : "#fffdf7", -0.72 + i * 0.03, y + i * 0.005, 0.08 + i * 0.02, { ry: 0.25 - i * 0.22 });
	b.box(0.015, 0.014, 0.2, accent, -0.66, y + 0.016, 0.1, { ry: -0.6 });
	b.box(0.11, 0.004, 0.11, C.mustard, 0.5, y + 0.002, 0.4, { ry: 0.2 }).box(0.11, 0.004, 0.11, C.rose, 0.6, y + 0.004, 0.36, { ry: -0.15 });
	b.cyl(0.05, 0.045, 0.12, accent, 0.5, y, 0.72, 10);
	for (let i = 0; i < 4; i++) b.cyl(0.008, 0.008, 0.17, [C.bad, C.mustard, C.teal, C.ink][i], 0.48 + (i % 2) * 0.035, y + 0.05, 0.705 + (i >> 1) * 0.03, 5, { rx: (i - 1.5) * 0.1, rz: (i % 2 ? -1 : 1) * 0.12 });
	// Cặp hoặc giỏ rác dưới chân bàn
	if (cell % 2) b.box(0.13, 0.36, 0.4, [C.plum, C.wood, "#4f6f8f"][cell % 3], -1.0, 0, -0.42 + 0.12, { r: 0.05, rz: 0.1 });
	else b.cyl(0.13, 0.1, 0.3, "#8d8794", -0.86, 0, -0.18 + 0.05, 12).ball(0.07, C.white, -0.84, 0.3, -0.14, {}, 5);
	const g = b.geometry();
	o.solid.put(g, x, 0, z);
	g.dispose();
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
				const c = z + 0.17, pick = (i + l * 2) % 4;
				if (pick === 0) b.kit("cactus_small_A", 0.5, y, c, 0, 0.6);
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
	b.kit("cactus_medium_A", 0.48, H + 0.06, 11.55, 1, 0.6);
	b.kit("book_set", 0.5, H + 0.06 + 0.2, 12.3, Math.PI / 2, 0.8);
	vine(b, 0.62, H + 0.06, 13.15, 0.5, 8, 1, 0);
}

export const LAMPS = { meeting: [3.9, 2.35, 3.1], lounge: [22.3, 2.0, 0.7], kitchen: [14.85, 3.1, 1.3] } as const;

/** Mọi đồ đứng yên, không phụ thuộc số dãy bàn. */
export function fixed(o: Out) {
	const b = o.solid;
	// --- Phòng họp
	b.kit("rug_rectangle_stripes_B", 3.9, 0.004, 3.1, 0, [2.05, 0.22, 2.35]);
	b.kit("table_medium_long", 3.9, 0, 3.1, 0, [1.066, 0.82, 0.85]);
	for (let i = 0; i < 3; i++) {
		const x = 2.85 + i * 1.05;
		b.kit(i % 2 ? "chair_C" : "chair_A", x, 0, 1.84, 0, 0.86).kit(i % 2 ? "chair_A" : "chair_C", x, 0, 4.36, Math.PI, 0.86);
	}
	b.kit("chair_C", 1.79, 0, 3.1, Math.PI / 2, 0.86).kit("chair_A", 6.01, 0, 3.1, -Math.PI / 2, 0.86);
	const T = 0.82;
	b.box(0.46, 0.02, 0.32, C.steel, 2.85, T, 2.65, { r: 0.01 }).box(0.46, 0.3, 0.02, C.steel, 2.85, T + 0.01, 2.83, { rx: 0.25, r: 0.01 }).box(0.4, 0.004, 0.13, "#5d5866", 2.85, T + 0.02, 2.6);
	b.box(0.46, 0.02, 0.32, "#e8ddd0", 4.95, T, 3.55, { r: 0.01, ry: Math.PI }).box(0.46, 0.3, 0.02, "#e8ddd0", 4.95, T + 0.01, 3.37, { rx: -0.25, r: 0.01 }).box(0.4, 0.004, 0.13, "#8b8391", 4.95, T + 0.02, 3.6);
	for (const [x, z, r] of [[3.55, 2.6, 0.2], [4.6, 2.62, -0.3], [3.4, 3.62, 2.9], [4.1, 3.55, 0.4], [2.55, 3.4, 1.2]]) b.box(0.22, 0.006, 0.3, "#fffdf7", x, T, z, { ry: r }).box(0.14, 0.004, 0.02, C.teal, x, T + 0.005, z - 0.05, { ry: r });
	mug(b, 3.95, T, 2.55, C.coral); mug(b, 5.1, T, 2.85, C.teal); mug(b, 2.75, T, 3.55, C.mustard);
	plant(b, 3.9, T, 3.08, 0.5, 11, 21, C.cream);
	b.cyl(0.15, 0.1, 0.05, C.teal, 4.45, T, 3.1, 14); // đĩa bánh quy
	for (let i = 0; i < 6; i++) b.cyl(0.045, 0.045, 0.022, "#c98a4f", 4.45 + Math.sin(i) * 0.075, T + 0.045 + (i % 2) * 0.014, 3.1 + Math.cos(i) * 0.075, 8, { rx: 0.2 });
	// Đèn treo: cần sắt vươn từ tường tây nên không vắt ngang bảng trắng
	const [mx, my, mz] = LAMPS.meeting;
	b.cyl(0.028, 0.028, mx, "#4a4450", mx / 2, 4.0 - mx / 2, mz, 8, { rz: Math.PI / 2 }).cyl(0.09, 0.09, 0.04, "#4a4450", 0.02, 3.98, mz, 12, { rz: Math.PI / 2 });
	b.cyl(0.012, 0.012, 4.0 - my - 0.2, "#4a4450", mx, my + 0.2, mz, 6).cyl(0.06, 0.1, 0.09, C.mustard, mx, my + 0.24, mz, 14);
	b.any(new THREE.CylinderGeometry(0.1, 0.5, 0.26, 20, 1, true), C.clay, { x: mx, y: my + 0.13, z: mz });
	o.lit.any(new THREE.CylinderGeometry(0.095, 0.47, 0.03, 20), "#ffe3ad", { x: mx, y: my + 0.03, z: mz }).ball(0.09, "#fff2cf", mx, my - 0.01, mz);
	o.halo.flat(mx, T + 0.012, mz, 3.1, 1.65, SQUARE, WARM, 0.5).flat(mx, 0.05, mz, 8, 6.2, ROUND, WARM, 0.42);
	sansevieria(b, 0.32, 0, 0.32, 1.1, 2, C.teal);
	sansevieria(b, 8.72, 0, 6.1, 1.0, 6, C.mustard);

	// --- Bếp
	b.kit("fridge_A", 10.36, 0, 0.75, 0, [0.72, 0.82, 0.74]);
	const CT = 0.88, unit = 1.493, cs: [number, number, number] = [unit / 2, CT, 0.88];
	b.kit("kitchencounter_sink_backsplash", 11.87, 0, 0.89, 0, cs).kit("kitchencounter_straight_A_backsplash", 13.36, 0, 0.89, 0, cs).kit("kitchencounter_straight_A_backsplash", 14.85, 0, 0.89, 0, cs);
	b.box(0.34, 0.2, 0.28, C.coral, 9.98, 2.05, 0.7, { r: 0.03 }).box(0.2, 0.32, 0.12, C.mustard, 10.35, 2.05, 0.6, { ry: 0.2 }).box(0.17, 0.27, 0.11, "#8fc7e0", 10.62, 2.05, 0.72, { ry: -0.3 }); // hộp ngũ cốc trên nóc tủ lạnh
	for (const [x, y, c, r] of [[9.95, 1.05, C.mustard, 0.1], [10.2, 0.92, C.rose, -0.12], [10.6, 1.0, "#a9d6a0", 0.08], [10.05, 0.72, "#a8d3dd", -0.05]] as [number, number, string, number][]) b.box(0.17, 0.17, 0.008, c, x, y, 1.335, { rz: r }).ball(0.018, C.bad, x, y + 0.15, 1.35, {}, 6);
	coffee(b, 14.4, CT, 1.2);
	// Máy nướng bánh, ấm, thớt, trái cây, dao
	b.box(0.42, 0.27, 0.26, "#8fc7e0", 13.35, CT + 0.02, 0.62, { r: 0.07 }).box(0.3, 0.012, 0.05, C.ink, 13.35, CT + 0.285, 0.57).box(0.3, 0.012, 0.05, C.ink, 13.35, CT + 0.285, 0.67).box(0.26, 0.14, 0.035, "#d9a05f", 13.35, CT + 0.24, 0.57, { r: 0.015 }).box(0.03, 0.05, 0.04, C.steel, 13.57, CT + 0.15, 0.62);
	b.cyl(0.26, 0.15, 0.1, C.cream, 13.25, CT, 1.35, 18);
	for (const [i, c] of ["#e2574c", "#ff9d3b", "#ffd24d", "#7fae6b", "#ff9d3b", "#e2574c"].entries()) b.ball(0.085, c, 13.25 + Math.sin(i * 1.25) * (i ? 0.13 : 0), CT + 0.13 + (i ? 0 : 0.07), 1.35 + Math.cos(i * 1.25) * (i ? 0.13 : 0), {}, 8);
	b.box(0.5, 0.03, 0.32, C.wood, 12.95 - 0.02, CT, 0.98 - 0.35, { r: 0.012, ry: 0.15 });
	b.cyl(0.1, 0.13, 0.2, C.bad, 15.3, CT, 0.62, 14).ball(0.1, C.bad, 15.3, CT + 0.2, 0.62, { sy: 0.45 }).ball(0.025, C.ink, 15.3, CT + 0.26, 0.62, {}, 6).any(new THREE.TorusGeometry(0.09, 0.013, 5, 12, Math.PI), C.ink, { x: 15.3, y: CT + 0.22, z: 0.62 }).any(new THREE.CylinderGeometry(0.018, 0.03, 0.16, 6), C.bad, { x: 15.15, y: CT + 0.16, z: 0.62, rz: 0.9 });
	for (let i = 0; i < 4; i++) mug(b, 15.08 + (i % 2) * 0.24, CT, 1.2 + (i >> 1) * 0.24, [C.teal, C.coral, C.mustard, C.plum][i]);
	b.cyl(0.05, 0.055, 0.2, "#9fd09a", 12.35, CT, 0.5, 10).cyl(0.018, 0.018, 0.07, C.white, 12.35, CT + 0.2, 0.5, 6); // nước rửa chén
	b.box(0.62, 0.42, 0.012, "#f7ead6", 13.36, 0.34, 1.815, { r: 0.005 }).box(0.62, 0.05, 0.014, C.coral, 13.36, 0.42, 1.817).box(0.62, 0.03, 0.014, C.coral, 13.36, 0.5, 1.817); // khăn vắt cửa tủ
	b.kit("shelf_papertowel_decorated", 14.85, 2.1, 0.02, 0, 0.66);
	b.kit("shelf_A_big", 14.85, 3.0, 0.02, 0, [0.68, 0.7, 0.7]).kit("jar_A_small", 14.4, 3.07, 0.2, 0, 0.55).kit("jar_C_small", 14.72, 3.07, 0.2, 0, 0.55).kit("cactus_small_B", 15.28, 3.07, 0.2, 0, 0.62);
	mug(b, 15.0, 3.07, 0.2, C.rose, 1.1);
	o.halo.flat(13.9, 0.05, 2.9, 7, 4.4, ROUND, WARM, 0.36).flat(14.6, CT + 0.012, 1.0, 2.0, 1.6, ROUND, WARM, 0.45);
	lampWall(o, 9.5, 2.85);

	// --- Cây nước
	b.box(0.52, 0.98, 0.52, "#f7f2ea", 16.5, 0.02, 0.7, { r: 0.06 }).box(0.42, 0.34, 0.03, "#d9d3cc", 16.5, 0.56, 0.96, { r: 0.012 }).box(0.36, 0.03, 0.16, C.steel, 16.5, 0.53, 1.0, { r: 0.01 });
	b.box(0.06, 0.07, 0.07, "#4d8fd6", 16.41, 0.77, 1.0).box(0.06, 0.07, 0.07, C.bad, 16.59, 0.77, 1.0).cyl(0.13, 0.17, 0.07, "#e9e2d8", 16.5, 1.0, 0.7, 16);
	b.cyl(0.2, 0.2, 0.42, "#6fb6e6", 16.5, 1.12, 0.7, 18).cyl(0.2, 0.09, 0.08, "#8fcbf0", 16.5, 1.05, 0.7, 18).cyl(0.13, 0.2, 0.08, "#8fcbf0", 16.5, 1.54, 0.7, 18).cyl(0.205, 0.205, 0.03, "#a9dbf7", 16.5, 1.24, 0.7, 18).cyl(0.205, 0.205, 0.03, "#a9dbf7", 16.5, 1.4, 0.7, 18);
	b.cyl(0.055, 0.045, 0.34, C.white, 16.84, 0.5, 0.72, 10);
	plant(b, 17.55, 0, 0.5, 1.5, 24, 31, C.teal);

	// --- Góc nghỉ
	b.any(new THREE.CylinderGeometry(1, 1, 0.024, 48), "#e9c79a", { x: 19.9, y: 0.014, z: 2.95, sx: 2.95, sz: 2.05 });
	b.any(new THREE.CylinderGeometry(1, 1, 0.024, 48), "#c9694c", { x: 19.9, y: 0.017, z: 2.95, sx: 2.8, sz: 1.92 });
	b.any(new THREE.CylinderGeometry(1, 1, 0.024, 48), "#e39a72", { x: 19.9, y: 0.02, z: 2.95, sx: 2.45, sz: 1.62 });
	b.any(new THREE.CylinderGeometry(1, 1, 0.024, 48), "#f0c79c", { x: 19.9, y: 0.023, z: 2.95, sx: 1.7, sz: 1.05 });
	b.kit("couch_pillows", 19.7, 0, 1.08, 0, 0.93).kit("armchair_pillows", 22.08, 0, 3.3, -Math.PI / 2, 0.92).kit("table_low", 19.2, 0.02, 3.55, 0, [0.82, 0.8, 0.72]);
	const LT = 0.42;
	mug(b, 18.75, LT, 3.7, C.coral, 1.15); mug(b, 19.6, LT, 3.3, C.teal, 1.15);
	b.box(0.3, 0.02, 0.4, C.rose, 19.15, LT, 3.6, { ry: 0.4 }).box(0.3, 0.02, 0.4, "#8fc7e0", 19.2, LT + 0.02, 3.62, { ry: 0.05 }).box(0.2, 0.004, 0.08, C.white, 19.2, LT + 0.04, 3.52, { ry: 0.05 });
	b.cyl(0.14, 0.1, 0.09, C.mustard, 19.75, LT, 3.72, 14);
	for (let i = 0; i < 7; i++) b.ball(0.035, [C.bad, C.leaf, "#ff9d3b"][i % 3], 19.75 + Math.sin(i * 2) * 0.07, LT + 0.1, 3.72 + Math.cos(i * 2) * 0.07, {}, 6);
	b.kit("cactus_small_A", 18.55, LT, 3.35, 0, 0.6);
	const [lx, ly, lz] = LAMPS.lounge;
	b.cyl(0.2, 0.23, 0.05, C.woodDark, lx, 0, lz, 18).cyl(0.025, 0.025, 1.85, C.woodDark, lx, 0.03, lz, 8);
	o.lit.any(new THREE.CylinderGeometry(0.2, 0.36, 0.44, 20, 1), "#ffe3ad", { x: lx, y: ly, z: lz });
	b.cyl(0.205, 0.205, 0.02, C.wood, lx, ly + 0.215, lz, 20);
	o.halo.flat(lx - 1.3, 0.05, lz + 1.7, 6.6, 5.6, ROUND, WARM, 0.5).north(lx, ly + 0.45, 0.02, 2.4, 2.8, ROUND, WARM, 0.36);
	plant(b, 22.4, 0, 5.8, 2.15, 38, 77, C.clay);
	// Ổ mèo, bát ăn, cuộn len
	b.any(new THREE.TorusGeometry(0.31, 0.1, 8, 22), "#5d8fa8", { x: CAT_BED.x, y: 0.09, z: CAT_BED.z, rx: Math.PI / 2 }).cyl(0.3, 0.3, 0.05, "#f7e4c8", CAT_BED.x, 0.005, CAT_BED.z, 20);
	b.cyl(0.1, 0.12, 0.06, C.teal, 22.72, 0, 6.95, 14).cyl(0.08, 0.08, 0.01, "#a4623c", 22.72, 0.055, 6.95, 12).cyl(0.1, 0.12, 0.06, C.coral, 22.72, 0, 6.68, 14).cyl(0.08, 0.08, 0.01, "#a9dbf7", 22.72, 0.055, 6.68, 12);
	b.ball(0.085, C.rose, 22.75, 0.085, 8.1).any(new THREE.TorusGeometry(0.086, 0.008, 4, 14), "#c96b78", { x: 22.75, y: 0.085, z: 8.1, ry: 0.6 }).any(new THREE.TorusGeometry(0.086, 0.008, 4, 14), "#c96b78", { x: 22.75, y: 0.085, z: 8.1, rx: 1.2 });

	// --- Thảm tròn giữa phòng, chỗ tiệc tùng
	const ring = (r: number, c: Color, y: number) => b.any(new THREE.CylinderGeometry(r, r, 0.02, 56), c, { x: 14, y, z: 5.7 });
	ring(2.25, "#f0dcbd", 0.012); ring(2.12, C.teal, 0.015); ring(1.98, "#f0dcbd", 0.018); ring(1.9, "#74b3ab", 0.021);
	for (let i = 0; i < 12; i++) b.any(new THREE.CylinderGeometry(0.09, 0.05, 1.2, 8), "#f6e7cd", { x: 14 + Math.sin((i / 12) * Math.PI * 2) * 0.82, y: 0.024, z: 5.7 + Math.cos((i / 12) * Math.PI * 2) * 0.82, rx: Math.PI / 2, ry: 0, rz: -(i / 12) * Math.PI * 2, sz: 0.2 });

	// --- Lối vào: giá ô, móc áo
	b.cyl(0.14, 0.12, 0.5, "#7b8794", 0.2, 0, 9.12, 14).cyl(0.145, 0.145, 0.03, C.steel, 0.2, 0.48, 9.12, 14);
	for (const [i, c] of [C.bad, C.mustard, "#5b8fd1"].entries()) b.cyl(0.012, 0.012, 0.95, C.woodDark, 0.16 + i * 0.045, 0.05, 9.07 + i * 0.05, 5, { rz: -0.06 + i * 0.05, rx: (i - 1) * 0.09 }).any(new THREE.ConeGeometry(0.055, 0.55, 7), c, { x: 0.16 + i * 0.045, y: 0.62, z: 9.07 + i * 0.05, rx: Math.PI + (i - 1) * 0.09 }).any(new THREE.TorusGeometry(0.035, 0.012, 4, 8, Math.PI), C.woodDark, { x: 0.16 + i * 0.045, y: 1.0, z: 9.07 + i * 0.05 + (i - 1) * 0.045 });
	shelves(b);
}

function lampWall(o: Out, x: number, y: number) {
	o.solid.box(0.1, 0.16, 0.05, C.woodDark, x, y - 0.05, 0.02).cyl(0.012, 0.012, 0.18, C.woodDark, x, y + 0.02, 0.12, 6, { rx: Math.PI / 2 });
	o.lit.any(new THREE.CylinderGeometry(0.06, 0.13, 0.17, 14, 1), "#ffe3ad", { x, y: y + 0.03, z: 0.22 });
	o.halo.north(x, y - 0.1, 0.022, 1.7, 1.9, ROUND, WARM, 0.6);
}

/** Máy pha cà phê đỏ kiểu quán cũ. */
function coffee(b: Bag, x: number, y: number, z: number) {
	const red = "#d2463c", steel = "#c9ced3";
	b.box(0.6, 0.07, 0.56, "#4a4450", x, y, z, { r: 0.02 }).box(0.5, 0.02, 0.24, steel, x, y + 0.07, z + 0.14);
	b.box(0.58, 0.44, 0.26, red, x, y + 0.06, z - 0.14, { r: 0.05 }).box(0.6, 0.2, 0.54, red, x, y + 0.42, z, { r: 0.07 });
	b.box(0.61, 0.025, 0.55, steel, x, y + 0.43, z, { r: 0.01 }).box(0.5, 0.26, 0.012, "#f7ead6", x, y + 0.12, z - 0.004);
	for (const s of [-0.13, 0.13]) {
		b.cyl(0.055, 0.065, 0.08, steel, x + s, y + 0.35, z + 0.14, 12).cyl(0.014, 0.014, 0.17, C.woodDark, x + s, y + 0.3, z + 0.27, 6, { rx: Math.PI / 2 }).cyl(0.01, 0.01, 0.05, steel, x + s, y + 0.3, z + 0.14, 6);
	}
	mug(b, x - 0.13, y + 0.09, z + 0.14, C.white, 0.85);
	b.cyl(0.055, 0.055, 0.02, C.white, x, y + 0.52, z + 0.275, 14, { rx: Math.PI / 2 }).box(0.006, 0.04, 0.004, C.bad, x + 0.008, y + 0.515, z + 0.29, { rz: -0.6 });
	for (const [i, c] of [C.good, C.mustard].entries()) for (const s of [-1, 1]) b.cyl(0.018, 0.018, 0.02, c, x + s * (0.13 + i * 0.07), y + 0.52, z + 0.275, 8, { rx: Math.PI / 2 });
	b.box(0.56, 0.015, 0.4, steel, x, y + 0.62, z - 0.02).cyl(0.012, 0.012, 0.54, steel, x, y + 0.42, z + 0.19, 6, { rz: Math.PI / 2 });
	for (let i = 0; i < 4; i++) mug(b, x - 0.2 + i * 0.13, y + 0.635, z - 0.08 + (i % 2) * 0.12, [C.cream, C.mustard, C.cream, C.teal][i], 0.8);
	b.cyl(0.012, 0.012, 0.24, steel, x + 0.27, y + 0.2, z + 0.2, 6, { rz: 0.1 });
}

/** Dây đèn chùng dọc tường: `at` đổi vị trí dọc tường thành điểm trong phòng. */
export function stringLights(o: Out, from: number, to: number, spans: number, y: number, at: (u: number, d: number) => [number, number], north: boolean) {
	const wire: THREE.Vector3[] = [], step = (to - from) / spans;
	const sag = (k: number) => y - 0.3 * 4 * k * (1 - k);
	for (let s = 0; s < spans; s++) for (let i = 0; i < 6; i++) {
		const k = i / 6, u = from + (s + k) * step, [x, z] = at(u, 0.06);
		wire.push(new THREE.Vector3(x, sag(k), z));
		if (!i) { if (s) o.solid.box(0.03, 0.05, 0.05, C.woodDark, x, y - 0.01, z); continue; }
		const n = s * 5 + i, c = ["#ffc65c", "#ff9a72", "#ffe48a", "#ff9fb0", "#b5e08a"][n % 5];
		o.lit.ball(0.05, c, x, sag(k) - 0.075, z, { sy: 1.25 }, 7);
		o.solid.cyl(0.02, 0.026, 0.04, C.woodDark, x, sag(k) - 0.035, z, 6);
		if (north) o.halo.north(x, sag(k) - 0.08, 0.018, 0.6, 0.6, ROUND, c, 0.6); else o.halo.west(z, sag(k) - 0.08, 0.018, 0.6, 0.6, ROUND, c, 0.6);
	}
	const [x, z] = at(to, 0.06);
	wire.push(new THREE.Vector3(x, y, z));
	o.solid.any(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), spans * 10, 0.011, 4), C.woodDark, {});
}

/** Bồn hoa thấp viền mép sàn, nằm trong dải hẹp không ai bước tới. */
export function planter(b: Bag, x: number, z: number, along: "x" | "z", seed: number) {
	const rnd = dice(seed + 60), L = 1.7, at = (u: number, d: number): [number, number] => (along === "x" ? [x + u, z + d] : [x + d, z + u]);
	b.box(along === "x" ? L : 0.25, 0.27, along === "x" ? 0.25 : L, seed % 2 ? C.cream : C.woodLight, x, 0, z, { r: 0.03 });
	for (let i = 0; i < 9; i++) {
		const [px, pz] = at(-0.74 + i * 0.185, (rnd() - 0.5) * 0.06), r = 0.11 + rnd() * 0.045;
		b.ball(r, [C.leaf, C.leafDark, "#8fbf74"][i % 3], px, 0.3 + rnd() * 0.05, pz, { sy: 0.9 }, 7);
		if (i % 2) b.ball(0.036, [C.rose, C.mustard, C.white, C.coral][(i + seed) % 4], px + 0.03, 0.3 + r + 0.03, pz + 0.05, {}, 5).ball(0.03, [C.rose, C.mustard, C.white, C.coral][(i + seed) % 4], px - 0.06, 0.3 + r * 0.8, pz + 0.08, {}, 5);
	}
}

/** Chậu nhỏ trên bệ cửa sổ. */
export function sill(b: Bag, x: number, y: number, z: number, seed: number) {
	if (seed % 3 === 0) b.kit("cactus_small_A", x, y, z, seed, 0.5);
	else if (seed % 3 === 1) plant(b, x, y, z, 0.42, 8, seed, PROJECTS[seed % 8]);
	else {
		pot(b, x, y, z, 0.08, 0.11, C.cream);
		for (let i = 0; i < 5; i++) b.cyl(0.006, 0.006, 0.16, C.leafDark, x + Math.sin(i * 2.4) * 0.05, y + 0.1, z + Math.cos(i * 2.4) * 0.05, 4).ball(0.035, [C.rose, C.mustard, C.white][i % 3], x + Math.sin(i * 2.4) * 0.05, y + 0.27, z + Math.cos(i * 2.4) * 0.05, {}, 6);
	}
}
