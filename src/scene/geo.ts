// Gộp nhiều khối nhỏ thành một lưới có màu theo đỉnh: một lần vẽ cho cả món đồ.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export interface At { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }

export class Parts {
	private list: THREE.BufferGeometry[] = [];

	/** Thêm một khối; `bone` chỉ dùng cho nhân vật có xương. */
	add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: At = {}, bone?: number): this {
		const m = new THREE.Matrix4().compose(
			new THREE.Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0),
			new THREE.Quaternion().setFromEuler(new THREE.Euler(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)),
			new THREE.Vector3(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1),
		);
		const part = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m);
		for (const k of Object.keys(part.attributes)) if (k !== "position" && k !== "normal") part.deleteAttribute(k);
		const n = part.attributes.position.count, c = new THREE.Color(color), colors = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
		part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		if (bone !== undefined) {
			const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
			for (let i = 0; i < n; i++) { index[i * 4] = bone; weight[i * 4] = 1; }
			part.setAttribute("skinIndex", new THREE.BufferAttribute(index, 4));
			part.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));
		}
		this.list.push(part);
		return this;
	}
	/** Hộp bo cạnh, gốc ở tâm. */
	box(w: number, h: number, d: number, color: THREE.ColorRepresentation, at: At = {}, r = 0.04, bone?: number): this {
		return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), color, at, bone);
	}
	ball(r: number, color: THREE.ColorRepresentation, at: At = {}, bone?: number, seg = 14): this {
		return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), color, at, bone);
	}
	cyl(rTop: number, rBottom: number, h: number, color: THREE.ColorRepresentation, at: At = {}, seg = 16, bone?: number): this {
		return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, at, bone);
	}
	pill(r: number, h: number, color: THREE.ColorRepresentation, at: At = {}, bone?: number): this {
		return this.add(new THREE.CapsuleGeometry(r, h, 3, 10), color, at, bone);
	}
	geometry(): THREE.BufferGeometry {
		const g = mergeGeometries(this.list, false);
		for (const p of this.list) p.dispose();
		this.list = [];
		return g;
	}
	mesh(material: THREE.Material = PAINT, shadow = true): THREE.Mesh {
		const m = new THREE.Mesh(this.geometry(), material);
		m.castShadow = m.receiveShadow = shadow;
		return m;
	}
}

/** Chất liệu chung của mọi thứ tự dựng: màu nằm ở đỉnh. */
export const PAINT = new THREE.MeshLambertMaterial({ vertexColors: true });

/** Bản chất liệu riêng cho lưới nhiều bản sao: chung với lưới thường thì mỗi lần vẽ xen kẽ Three phải chọn lại chương trình tô. */
export function many<M extends THREE.Material>(m: M): M {
	const c = m.clone();
	c.onBeforeCompile = m.onBeforeCompile;
	return c;
}
/** Đổ bóng cho lưới nhiều bản sao, cùng lý do. */
export const MANY_SHADOW = new THREE.MeshDepthMaterial();

/** Vẽ chữ hay hình lên một tấm ảnh dùng làm chất liệu. */
export function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = w; canvas.height = h;
	draw(canvas.getContext("2d", { willReadFrequently: true })!);
	const t = new THREE.CanvasTexture(canvas);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
	return t;
}

/** Lưới dựng một lần rồi thôi: nạp lên card màn hình xong thì bỏ bản sao trong RAM. */
export function release<G extends THREE.BufferGeometry>(g: G): G {
	if (!g.boundingSphere) g.computeBoundingSphere(); // lưới dùng chung có thể đã nạp và bỏ mảng rồi
	const drop = function (this: { array: unknown }) { this.array = null; };
	for (const a of [...Object.values(g.attributes), g.index]) if (a instanceof THREE.BufferAttribute) a.onUpload(drop as () => void);
	return g;
}

/** Mọi hướng nhìn có thể có của camera cố định, gồm cả hướng nắng trong light.ts. */
const EYES = [8, 45, 82].flatMap(a => [20, 50].map(e => {
	const az = (a * Math.PI) / 180, el = (e * Math.PI) / 180;
	return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}));
/** Bỏ những tam giác quay lưng với mọi hướng nhìn. Chỉ dùng cho đồ không xoay; chất liệu phải đổ bóng bằng mặt trước (HOUSE). */
export function trim(g: THREE.BufferGeometry): THREE.BufferGeometry {
	const P = g.attributes.position?.array as Float32Array | undefined;
	if (!P) return g;
	const keep: number[] = [];
	for (let i = 0; i < P.length; i += 9) {
		const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
		const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
		if (EYES.some(e => e[0] * x + e[1] * y + e[2] * z > 1e-9)) keep.push(i);
	}
	const out = new THREE.BufferGeometry(), n = keep.length * 3;
	// Pháp tuyến và màu nén còn một byte mỗi kênh: 20 thay vì 36 byte cho mỗi đỉnh.
	for (const [name, a] of Object.entries(g.attributes)) {
		const from = a.array as Float32Array;
		if (name === "position") {
			const to = new Float32Array(n * 3);
			keep.forEach((i, k) => to.set(from.subarray(i, i + 9), k * 9));
			out.setAttribute(name, new THREE.BufferAttribute(to, 3));
			continue;
		}
		const color = name === "color", to = color ? new Uint8Array(n * 4).fill(255) : new Int8Array(n * 4);
		keep.forEach((i, k) => { for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) to[(k * 3 + v) * 4 + c] = Math.round(from[i + v * 3 + c] * (color ? 255 : 127)); });
		out.setAttribute(name, new THREE.BufferAttribute(to, 4, true));
	}
	g.dispose();
	return out;
}
/** Như PAINT nhưng đổ bóng bằng mặt trước, vì mặt sau đã bị `trim` bỏ. */
export const HOUSE = PAINT.clone();
HOUSE.shadowSide = THREE.FrontSide;
/** Gió nhẹ cho lá cây, rèm: càng cao lay càng nhiều. `value` là giờ chạy tính bằng giây. */
export const WIND = { value: 0 };
export const LEAF = HOUSE.clone();
LEAF.onBeforeCompile = s => {
	s.uniforms.wind = WIND;
	s.vertexShader = "uniform float wind;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
	float lean = .008 + .016 * clamp(position.y - .3, 0., 2.2);
	transformed += lean * vec3(sin(wind * 1.1 + position.x * 1.3 + position.y * 1.9), .3 * sin(wind * 1.7 + position.z * 3.), cos(wind * .9 + position.z * 1.5 + position.y * 1.4));`);
};
