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

/** Vẽ chữ hay hình lên một tấm ảnh dùng làm chất liệu. */
export function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = w; canvas.height = h;
	draw(canvas.getContext("2d")!);
	const t = new THREE.CanvasTexture(canvas);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
	return t;
}

/** Lưới dựng một lần rồi thôi: nạp lên card màn hình xong thì bỏ bản sao trong RAM. */
export function release<G extends THREE.BufferGeometry>(g: G): G {
	g.computeBoundingSphere();
	const drop = function (this: { array: unknown }) { this.array = null; };
	for (const a of [...Object.values(g.attributes), g.index]) if (a instanceof THREE.BufferAttribute) a.onUpload(drop as () => void);
	return g;
}
