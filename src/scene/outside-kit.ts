// Bộ dựng hình và chất liệu của phố: cả phố vài lần vẽ, tự hoà vào màu nền khi xa phòng.
import * as THREE from "three";
import { W } from "../sim/layout.ts";
import { release } from "./geo.ts";
import { C } from "./palette.ts";

/** Màu thường, hoặc "A" / "B" (kèm độ sáng: "A.8") là hai màu riêng của từng người, từng xe. */
export type Color = THREE.ColorRepresentation;
/** Mặt đất ngoài phố. */
export const G = -0.76;
/** Bề dày mọi thứ lát phẳng trên mặt đất (lối đi, bãi đỗ). Phải thấp hơn các lớp bóng và vũng sáng (0,03 đến 0,07): bằng nhau là hai mặt tranh nhau, máy quay nhích là nháy. */
export const PAVED = 0.02;
/** Tâm khúc cua của con đường chữ L và bán kính tim đường. */
export const BEND = -3.2, TURN = 4;
/** Hai vạch sang đường: đoạn bắc ở x này, đoạn tây ở z này. */
export const ZEBRA = { x: 20.5, z: 7.8 };
export const POND = { x: 35, z: 7.6, rx: 6.4, rz: 4.5 };
export const mix = (a: Color, b: Color, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k);

const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed();
const BALL = new THREE.IcosahedronGeometry(1, 1), GEM = new THREE.IcosahedronGeometry(1, 0);
// Pháp tuyến tròn: ít mặt mà bóng vẫn mềm, lại gộp được đỉnh
GEM.setAttribute("normal", GEM.attributes.position.clone());
const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => {
	let g = cache.get(key);
	if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); cache.set(key, g); }
	return g;
};
/** Mọi hướng nhìn có thể có của camera cố định (kể cả mép màn siêu rộng): mặt nào quay lưng với tất cả thì khỏi dựng. */
const EYES = [8, 45, 82].flatMap(a => [20, 50].map(e => {
	const az = (a * Math.PI) / 180, el = (e * Math.PI) / 180;
	return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}));

const NONE = [0, 0, 0], SPINE = [[0.58, 0, 12], [0, 0, 51]];
/** Quay một điểm (hoặc một hướng) quanh khớp, y hệt `bend` trong bộ tô. */
function turn(p: THREE.Vector3, [u, v, code]: number[], pose: ArrayLike<number>, way: boolean) {
	const k = Math.abs(code), axis = Math.floor(k / 20), a = (pose[(k % 20) - 1] ?? 0) * Math.sign(code);
	if (!a) return;
	if (way) u = v = 0;
	const c = Math.cos(a), s = Math.sin(a);
	if (axis === 0) { const y = p.y - u, z = p.z - v; p.y = u + y * c - z * s; p.z = v + y * s + z * c; }
	else if (axis === 1) { const x = p.x - u, y = p.y - v; p.x = u + x * c - y * s; p.y = v + x * s + y * c; }
	else { const x = p.x - u, z = p.z - v; p.x = u + x * c + z * s; p.z = v - x * s + z * c; }
}

export class Kit {
	frame = new THREE.Matrix4();
	/** Biên độ đung đưa; tự sáng ban đêm: 1 là vàng ấm, -1 là bằng màu của chính nó. */
	sway = 0; glow = 0;
	/** Khớp con rồi khớp cha: hai toạ độ của trục và mã góc = số góc (1..12) + 20 x trục (0 ngang, 1 dọc thân, 2 đứng); âm là quay ngược. */
	joint = [0, 0, 0]; hip = [0, 0, 0];
	/** Có thì bẻ khớp sẵn theo 12 góc này (người ngồi yên, người lái xe) thay vì để bộ tô bẻ. */
	pose: ArrayLike<number> | null = null;
	/** Phần thân trên gập và xoay theo eo (góc 12 và 11). */
	spine = false;
	/** Màu riêng khi chép vào hình tĩnh. */
	dyes: Color[] = [C.white, C.white];
	private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private fx: number[] = []; private joints: number[] = []; private hips: number[] = [];
	private moving: boolean;
	private m = new THREE.Matrix4(); private n = new THREE.Matrix3(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
	private v = [0, 1, 2].map(() => new THREE.Vector3()); private c = new THREE.Color();
	/** Báo bắt đầu dựng món tên này. Ở đây không làm gì; máy soát trong tests/street.test.ts dùng để tách từng món. */
	tag(_name: string): this { return this; }
	constructor(moving = false) { this.moving = moving; }
	at(x: number, y: number, z: number, ry = 0): this { this.frame.makeRotationY(ry).setPosition(x, y, z); return this; }
	/** Gắn các khối thêm sau đó vào khớp; trục tính trong hệ của món đang dựng. */
	bone(joint = NONE, hip = NONE): this { this.joint = joint; this.hip = hip; return this; }
	put(g: THREE.BufferGeometry, color: Color, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): this {
		this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, "YXZ")), this.s.set(sx, sy, sz));
		this.n.getNormalMatrix(this.m);
		let dye = 0;
		if (typeof color === "string" && (color[0] === "A" || color[0] === "B")) {
			dye = color[0] === "A" ? 1 : 2;
			this.c.setScalar(Number(color.slice(1) || 1));
			if (!this.moving) this.c.multiply(new THREE.Color(this.dyes[dye - 1]));
		} else this.c.set(color);
		const P = g.attributes.position, N = g.attributes.normal, [a, b, c] = this.v, bones = this.pose ? [this.joint, this.hip, ...(this.spine ? SPINE : [])] : [];
		const F = this.frame.elements, k = this.frame.getMaxScaleOnAxis();
		// Trục khớp theo hệ của cả món: người lái được đặt lên yên bằng khung dời và phóng, không xoay.
		const pivot = (j: number[]) => { const axis = Math.floor(Math.abs(j[2]) / 20), [u, v] = [[13, 14], [12, 13], [12, 14]][axis]; return [j[0] * k + F[u], j[1] * k + F[v], j[2]]; };
		const J = pivot(this.joint), I = pivot(this.hip);
		for (let i = 0; i < P.count; i += 3) {
			this.v.forEach((v, n) => {
				v.fromBufferAttribute(P, i + n).applyMatrix4(this.m);
				for (const j of bones) turn(v, j, this.pose!, false);
				v.applyMatrix4(this.frame);
			});
			const at = [a.toArray(), b.toArray(), c.toArray()];
			// Bỏ mặt không bao giờ thấy: camera đứng yên một góc nên đồ tĩnh bỏ được mặt lưng, đồ chạy bỏ được mặt đáy và tam giác dẹt
			const face = b.sub(a).cross(c.sub(a)), size = face.length();
			if (this.moving ? size < 1e-7 || (face.y < -0.95 * size && !this.joint[2]) : EYES.every(o => o.dot(face) <= 1e-7)) continue;
			for (let n = 0; n < 3; n++) {
				this.pos.push(...at[n]);
				a.fromBufferAttribute(N, i + n).applyMatrix3(this.n);
				for (const j of bones) turn(a, j, this.pose!, true);
				this.nor.push(...a.transformDirection(this.frame).toArray());
				this.col.push(this.c.r, this.c.g, this.c.b);
				this.fx.push(this.moving ? +(this.spine && !this.pose) : this.sway, this.glow);
				if (this.moving) { this.joints.push(J[0], J[1], this.pose ? 0 : J[2], dye); this.hips.push(I[0], I[1], this.pose ? 0 : I[2]); }
			}
		}
		return this;
	}
	/** Hộp, `y` là mặt dưới. */
	box(w: number, h: number, d: number, color: Color, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): this { return this.put(BOX, color, x, y, z, w, h, d, rx, ry, rz); }
	cyl(top: number, bottom: number, h: number, color: Color, x: number, y: number, z: number, seg = 8, rx = 0, rz = 0): this {
		const r = Math.max(top, bottom), k = Math.round((top / r) * 20) / 20, l = Math.round((bottom / r) * 20) / 20;
		return this.put(once(`c${seg},${k},${l}`, () => new THREE.CylinderGeometry(k, l, 1, seg).translate(0, 0.5, 0)), color, x, y, z, r, h, r, rx, 0, rz);
	}
	/** Khối tròn, `y` là tâm. */
	ball(r: number, color: Color, x: number, y: number, z: number, sy = 1, fine = true, sz = 1): this { return this.put(fine ? BALL : GEM, color, x, y, z, r, r * sy, r * sz, 0, x * 3 + z, 0); }
	/** Mái hai dốc, sống mái chạy dọc x. */
	roof(w: number, h: number, d: number, color: Color, x: number, y: number, z: number, ry = 0): this {
		return this.put(once("roof", () => {
			const g = new THREE.BufferGeometry(), A = [-0.5, 0, 0.5], B = [0.5, 0, 0.5], D = [-0.5, 0, -0.5], E = [0.5, 0, -0.5], T = [-0.5, 1, 0], U = [0.5, 1, 0];
			g.setAttribute("position", new THREE.Float32BufferAttribute([A, B, U, A, U, T, E, D, T, E, T, U, B, E, U, D, A, T].flat(), 3));
			g.computeVertexNormals();
			return g;
		}), color, x, y, z, w, h, d, 0, ry);
	}
	torus(r: number, tube: number, color: Color, x: number, y: number, z: number, seg = 14, ry = 0, rx = 0): this { return this.put(once(`t${tube / r},${seg}`, () => new THREE.TorusGeometry(1, tube / r, 5, seg)), color, x, y, z, r, r, r, rx, ry); }
	/** Thanh nối hai điểm. */
	bar(a: number[], b: number[], t: number, color: Color): this {
		const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), flat = Math.hypot(d.x, d.z);
		return this.box(t, l, t, color, a[0], a[1], a[2], flat < 1e-6 ? 0 : Math.atan2(d.x, d.z), Math.atan2(flat, d.y));
	}
	/** Lưới gọn: gộp đỉnh trùng, pháp tuyến và màu nén còn 4 byte (màu lưu căn bậc hai cho chỗ tối khỏi bậc). */
	geometry(): THREE.BufferGeometry {
		const N = this.pos.length / 3, seen = new Map<string, number>(), index = new Uint32Array(N), from: number[] = [];
		const byte = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 127), three = (l: number[], i: number, f: (v: number) => number) => `${f(l[i * 3])},${f(l[i * 3 + 1])},${f(l[i * 3 + 2])}`, mm = (v: number) => Math.round(v * 2000);
		for (let i = 0; i < N; i++) {
			let key = `${three(this.pos, i, mm)},${three(this.nor, i, byte)},${three(this.col, i, v => Math.round(v * 400))},${this.fx[i * 2]},${this.fx[i * 2 + 1]}`;
			if (this.moving) key += `,${this.joints.slice(i * 4, i * 4 + 4)},${this.hips.slice(i * 3, i * 3 + 3)}`;
			let n = seen.get(key);
			if (n === undefined) { seen.set(key, (n = from.length)); from.push(i); }
			index[i] = n;
		}
		const n = from.length, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4).fill(255), fx = new Int8Array(n * 4);
		const joint = this.moving ? new Int16Array(n * 4) : null, hip = this.moving ? new Int16Array(n * 4) : null;
		from.forEach((i, k) => {
			for (let j = 0; j < 3; j++) { pos[k * 3 + j] = this.pos[i * 3 + j]; nor[k * 4 + j] = byte(this.nor[i * 3 + j]); col[k * 4 + j] = Math.round(Math.sqrt(this.col[i * 3 + j]) * 255); }
			fx[k * 4] = this.moving ? this.fx[i * 2] : byte(this.fx[i * 2] * 5); fx[k * 4 + 1] = byte(this.fx[i * 2 + 1] / 2);
			if (joint && hip) for (let j = 0; j < 4; j++) { const f = j < 2 ? 1000 : 1; joint[k * 4 + j] = Math.round(this.joints[i * 4 + j] * f); if (j < 3) hip[k * 4 + j] = Math.round(this.hips[i * 3 + j] * f); }
		});
		const set = (k: string, a: THREE.TypedArray, size: number, unit = false) => g.setAttribute(k, new THREE.BufferAttribute(a, size, unit));
		g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(index) : index, 1));
		set("position", pos, 3); set("normal", nor, 4, true); set("color", col, 4, true); set("fx", fx, 4);
		if (joint && hip) { set("joint", joint, 4); set("hip", hip, 4); }
		return g;
	}
}

/** Dùng chung cho mọi chất liệu của phố. `bg` là màu nền đúng như trên màn hình, `room` là bề ngang và bề sâu phòng. */
export const U = { t: { value: 0 }, bg: { value: new THREE.Color() }, night: { value: 0 }, lamp: { value: 0 }, room: { value: new THREE.Vector2(W, 14) }, far: { value: 40 }, late: { value: 0 } };
const HEAD = `uniform float t, night, lamp, far, late; uniform vec3 bg; uniform vec2 room; varying vec3 vW;
float away(vec2 p) { return length(max(max(vec2(-.3) - p, p - room), 0.)); }
float haze(vec2 p) { return mix(.13, 1., smoothstep(3., far, away(p))); }
float cloud(vec2 p) { p += vec2(t * .5, t * .22); return smoothstep(.15, .95, sin(p.x * .13 + sin(p.y * .11) * 1.7) * sin(p.y * .16 + sin(p.x * .07 + 2.) * 1.9)); }
`;
const END = `#include <colorspace_fragment>
gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - .17 * (1. - night) * cloud(vW.xz)), bg, haze(vW.xz));`;
const BEND_GL = `attribute vec4 joint, hip, poseA, poseB, poseC; attribute vec3 tint, tint2;
void bend(vec3 j, inout vec3 p, inout vec3 n) {
	float k = abs(j.z);
	if (k < .5) return;
	float axis = floor(k / 20.), i = k - 20. * axis - 1.;
	vec4 pose = i < 3.5 ? poseA : i < 7.5 ? poseB : poseC;
	i = mod(i, 4.);
	float a = (i < .5 ? pose.x : i < 1.5 ? pose.y : i < 2.5 ? pose.z : pose.w) * sign(j.z), c = cos(a), s = sin(a);
	if (axis < .5) { mat2 m = mat2(c, s, -s, c); p.yz = j.xy + m * (p.yz - j.xy); n.yz = m * n.yz; }
	else if (axis < 1.5) { mat2 m = mat2(c, s, -s, c); p.xy = j.xy + m * (p.xy - j.xy); n.xy = m * n.xy; }
	else { mat2 m = mat2(c, -s, s, c); p.xz = j.xy + m * (p.xz - j.xy); n.xz = m * n.xz; }
}
`;
/** Lambert ăn đèn của phòng, thêm gió, đèn đêm, bóng mây và sương xa. */
function street(vertex: string, spot: string, o: THREE.MeshLambertMaterialParameters = {}, early = "") {
	const m = new THREE.MeshLambertMaterial(o);
	m.onBeforeCompile = s => {
		Object.assign(s.uniforms, U);
		s.vertexShader = "attribute vec4 fx; varying vec2 vFx; varying vec3 vW; uniform float t;\n" + (early && BEND_GL) + s.vertexShader.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${early}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n#ifdef USE_COLOR_ALPHA\nvColor.rgb = color.rgb * color.rgb;\n#endif\n${vertex}`)
			.replace("#include <project_vertex>", "#include <project_vertex>\nvec4 w4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nw4 = instanceMatrix * w4;\n#endif\nvW = (modelMatrix * w4).xyz;");
		s.fragmentShader = HEAD + "varying vec2 vFx;\n" + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${spot}`).replace("#include <colorspace_fragment>", END);
	};
	m.customProgramCacheKey = () => early + vertex + spot;
	return m;
}
const vec = (c: Color) => `vec3(${new THREE.Color(c).toArray().map(v => v.toFixed(4)).join(",")})`;
// Khuya dần thì cửa sổ, cửa tiệm lần lượt tắt; đèn đường (độ sáng trên 1) vẫn thắp.
const GLOW = `float lit = vFx.y > 1. ? vFx.y : vFx.y * smoothstep(late - .12, late, vFx.y);
totalEmissiveRadiance += lamp * (vFx.y > 0. ? ${vec("#ffb257")} * lit : vColor.rgb * -vFx.y * 1.3);`;
export const TOWN = street(`vFx = vec2(fx.x / 635., fx.y / 63.5);
if (fx.x > 0.) { vec3 o = (modelMatrix * vec4(position, 1.)).xyz; transformed += vFx.x * vec3(sin(t * 1.1 + o.x * .5 + o.y * .8), .35 * sin(t * 1.7 + o.z), cos(t * .9 + o.z * .5 + o.y * .7)); }`, GLOW, { vertexColors: true });
/** Người, xe, con vật: mỗi khung hình chỉ gửi ma trận và 12 góc khớp, bộ tô tự bẻ tay chân. */
export const MOVER = street(`vFx = vec2(0., fx.y / 63.5);
transformed = P;
vColor.rgb *= joint.w > 1.5 ? tint2 : joint.w > .5 ? tint : vec3(1.);`, GLOW, { vertexColors: true }, `vec3 P = position;
bend(vec3(joint.xy * .001, joint.z), P, objectNormal); bend(vec3(hip.xy * .001, hip.z), P, objectNormal);
if (fx.x > .5) { bend(vec3(.58, 0., 12.), P, objectNormal); bend(vec3(0., 0., 51.), P, objectNormal); }`);
/** Biển hiệu có chữ: đêm tự sáng, tắt dần về khuya trừ khi tiệm mở suốt. */
export const SIGN = street("vFx = vec2(0.);", "totalEmissiveRadiance *= mix(0., .85, lamp);", { emissive: "#fff" });
const asphalt = mix(mix(C.steel, C.ink, 0.5), C.wallLow, 0.12), line = mix(C.cream, C.steel, 0.3), pave = mix(C.paper, C.steel, 0.42), pave2 = mix(pave, C.clay, 0.13), slab = mix(mix(C.paper, C.steel, 0.3), C.wallLow, 0.1), slab2 = mix(slab, C.steel, 0.22);
const grass = mix(mix(C.leaf, C.woodLight, 0.3), C.steel, 0.12), grass2 = mix(mix(C.leafDark, C.leaf, 0.55), C.steel, 0.12), water = mix(C.teal, C.ink, 0.32), stone = mix(C.steel, C.paper, 0.35);
export const GROUND = street("vFx = vec2(0.);", `
vec2 p = vW.xz, q = vec2(${BEND}) - p;
float px = max(fwidth(p.x), fwidth(p.y)), s = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${TURN.toFixed(1)}, d = away(p);
float soft = sin(p.x * .37 + sin(p.y * .29) * 2.) * sin(p.y * .33 + sin(p.x * .21) * 2.);
vec3 g;
if (abs(s) < 3.) {
	g = ${vec(asphalt)} * (1. + .05 * soft) * mix(.82, 1., smoothstep(0., .5, 3. - abs(s)));
	float dash = 1. - smoothstep(.06, .06 + px, abs(s));
	dash *= max(p.x, p.y) < ${BEND} ? 1. : step(fract(max(p.x, p.y) / 3.2), .5);
	vec2 z = p.x < -4. ? vec2(p.y - ${ZEBRA.z.toFixed(1)}, p.x) : vec2(p.x - ${ZEBRA.x.toFixed(1)}, p.y);
	float walk = (1. - smoothstep(1.3, 1.3 + px, abs(z.x))) * step(abs(s), 2.75);
	float bars = smoothstep(.27 + px, .27, abs(fract(z.y / .95) - .5) * .95);
	g = mix(g, ${vec(line)}, .75 * mix(dash, bars, walk));
} else {
	vec2 cell; vec3 a, b;
	bool yard = p.x > -.3 && p.y > -.3;
	float lawn = yard ? smoothstep(0., .05 + px, min(d - 3.2, max(p.x - 9.4, p.y - room.y - 8.6))) : 0.;
	if (yard) { cell = p / 1.15 + vec2(0., .5 * mod(floor(p.x / 1.15), 2.)); a = ${vec(slab)}; b = ${vec(slab2)}; } else { cell = p / .7; a = ${vec(pave)}; b = ${vec(pave2)}; }
	vec2 i = floor(cell), f = abs(fract(cell) - .5);
	float far1 = smoothstep(.16, .5, px / .7);
	g = mix(a, b, mix(yard ? fract(sin(dot(i, vec2(12.99, 78.23))) * 43758.5) : step(.5, fract((i.x + i.y * 2.) / 4.)), .5, far1));
	g *= 1. - .16 * (1. - far1) * smoothstep(.47 - px, .47, max(f.x, f.y));
	g *= 1. - .3 * (1. - smoothstep(3.1, 3.25, abs(s)));
	vec3 green = mix(${vec(grass)}, ${vec(grass2)}, .5 + .26 * soft);
	// Cụm cỏ lấm tấm, mờ đi khi nhìn xa cho khỏi lấp lánh
	vec2 tuft = p * 1.35 + vec2(sin(floor(p.y * 1.35) * 7.3), 0.) * 3., tc = fract(tuft) - .5, ti = floor(tuft);
	float rnd = fract(sin(dot(ti, vec2(12.99, 78.23))) * 43758.5);
	green *= 1. + (rnd - .5) * .5 * step(.45, abs(rnd - .5) * 2.) * smoothstep(.34, .1, length((tc + (rnd - .5) * .3) * vec2(1., 1.9))) * (1. - smoothstep(.12, .4, px));
	g = mix(g, green, lawn);
	vec2 e = (p - vec2(${POND.x.toFixed(1)}, ${POND.z.toFixed(1)})) / vec2(${POND.rx}, ${POND.rz});
	float r = length(e) + .045 * sin(atan(e.y, e.x) * 3. + 1.);
	if (r < 1.1) {
		float w = sin(p.x * 1.7 + t * .6 + sin(p.y * 1.3 + t * .4) * 1.4) * sin(p.y * 2.3 - t * .5);
		vec3 wet = mix(${vec(water)}, ${vec(C.sky)}, .16 + .1 * w + .16 * smoothstep(.93, .97, w)) * mix(1., .72, smoothstep(.8, 1., r));
		g = mix(wet, mix(${vec(stone)}, g, smoothstep(1.07, 1.1, r)), smoothstep(1., 1.012, r));
	}
}
g *= mix(.5, 1., smoothstep(-.2, 1.5, d));
diffuseColor.rgb = g * .92;
totalEmissiveRadiance += g * ${vec("#ffb060")} * lamp * .5 * exp(-d * .42);`);

/** Tấm mềm không cần ảnh: `rgb` cộng thêm ánh đèn, `a` là độ tối của bóng. */
export const SOFT = new THREE.ShaderMaterial({
	uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
	vertexShader: "attribute vec4 soft; varying vec2 vUv; varying vec3 vW; varying vec4 vS;\nvoid main() { vUv = uv; vS = soft; vec4 w = vec4(position, 1.);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nw = modelMatrix * w; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
	fragmentShader: HEAD + "varying vec2 vUv; varying vec4 vS;\nvoid main() { float r = max(0., 1. - length(vUv * 2. - 1.)), k = 1. - haze(vW.xz); r *= r * (3. - 2. * r); gl_FragColor = vec4(vS.rgb * lamp * r * k, vS.a * r * k * (1. - .35 * night)); }",
});
const FACE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62, Math.PI / 4, 0, "YXZ"));
export class Softs {
	private pos: number[] = []; private uv: number[] = []; private soft: number[] = [];
	private add(m: THREE.Matrix4, v: number[]) {
		for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
			this.pos.push(...new THREE.Vector3(x, y, 0).applyMatrix4(m).toArray());
			this.uv.push((x + 1) / 2, (y + 1) / 2);
			this.soft.push(...v);
		}
		return this;
	}
	private flat(x: number, y: number, z: number, rx: number, rz: number, v: number[]) { return this.add(new THREE.Matrix4().makeRotationX(-Math.PI / 2).scale(new THREE.Vector3(rx, rz, 1)).setPosition(x, y, z), v); }
	shade(x: number, z: number, rx: number, rz = rx, a = 0.42, y = G + 0.03): this { return this.flat(x, y, z, rx, rz, [0, 0, 0, a]); }
	pool(x: number, z: number, r: number, color: Color, k: number, y = G + 0.05): this { return this.flat(x, y, z, r, r, [...new THREE.Color(color).multiplyScalar(k).toArray(), 0]); }
	/** Quầng tròn luôn quay về camera (hướng camera không đổi), kéo về phía camera để khỏi cắm xuống đất. */
	halo(x: number, y: number, z: number, r: number, color: Color, k: number): this { return this.add(new THREE.Matrix4().compose(new THREE.Vector3(0, 0, r * 1.45).applyQuaternion(FACE).add(new THREE.Vector3(x, y, z)), FACE, new THREE.Vector3(r, r, r)), [...new THREE.Color(color).multiplyScalar(k).toArray(), 0]); }
	geometry(): THREE.BufferGeometry {
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
		g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
		g.setAttribute("soft", new THREE.Float32BufferAttribute(this.soft, 4));
		return g;
	}
}

/** Một loài: một lưới nhân bản, ghi lại từ đầu mỗi khung hình. */
export class Troupe {
	mesh: THREE.InstancedMesh; n = 0;
	private cap: number; private at: Float32Array; private live: THREE.InstancedBufferAttribute[] = []; private poses: Float32Array[]; private dyes: Float32Array[];
	constructor(k: Kit, cap: number, into: THREE.Object3D) {
		const g = release(k.geometry());
		const add = (name: string, n: number) => {
			const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
			g.setAttribute(name, a); this.live.push(a);
			return a.array as Float32Array;
		};
		this.poses = ["poseA", "poseB", "poseC"].map(n => add(n, 4)); this.dyes = ["tint", "tint2"].map(n => add(n, 3));
		this.cap = cap; this.mesh = dynamic(g, MOVER, cap, into); this.at = this.mesh.instanceMatrix.array as Float32Array;
	}
	add(m: THREE.Matrix4, pose: ArrayLike<number>, a: THREE.Color = PLAIN, b: THREE.Color = PLAIN) {
		if (this.n >= this.cap) return;
		const i = this.n++;
		this.at.set(m.elements, i * 16);
		for (let j = 0; j < 12; j++) this.poses[j >> 2][i * 4 + (j & 3)] = pose[j];
		this.dyes[0][i * 3] = a.r; this.dyes[0][i * 3 + 1] = a.g; this.dyes[0][i * 3 + 2] = a.b;
		this.dyes[1][i * 3] = b.r; this.dyes[1][i * 3 + 1] = b.g; this.dyes[1][i * 3 + 2] = b.b;
	}
	/** Xong một khung hình: nạp lên card rồi đếm lại từ đầu. */
	flush() {
		flush(this.mesh, this.n);
		if (this.n) for (const a of this.live) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
		this.n = 0;
	}
}
const PLAIN = new THREE.Color(1, 1, 1);
export function dynamic(g: THREE.BufferGeometry, m: THREE.Material, cap: number, into: THREE.Object3D): THREE.InstancedMesh {
	const o = new THREE.InstancedMesh(g, m, cap);
	o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	o.frustumCulled = false; o.visible = false; o.count = 0; o.matrixAutoUpdate = false;
	into.add(o);
	return o;
}
export function flush(o: THREE.InstancedMesh, n: number) {
	o.count = n; o.visible = n > 0;
	if (!n) return;
	o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, n * 16); o.instanceMatrix.needsUpdate = true;
}
/** Bóng tròn mờ dưới chân mọi thứ biết đi. */
export class Shades {
	private mesh: THREE.InstancedMesh; private n = 0; private at: Float32Array; private cap: number;
	constructor(cap: number, into: THREE.Object3D, g = new Softs().shade(0, 0, 1, 1, 0.5, 0).geometry()) {
		this.cap = cap; this.mesh = dynamic(g, SOFT, cap, into); this.mesh.renderOrder = 1; this.at = this.mesh.instanceMatrix.array as Float32Array;
	}
	add(x: number, z: number, rx: number, rz = rx, yaw = 0, y = G + 0.04) {
		if (this.n >= this.cap) return;
		const a = this.at, i = this.n++ * 16, c = Math.cos(yaw), s = Math.sin(yaw);
		a.fill(0, i, i + 16);
		a[i] = c * rx; a[i + 2] = -s * rx; a[i + 5] = 1; a[i + 8] = s * rz; a[i + 10] = c * rz; a[i + 12] = x; a[i + 13] = y; a[i + 14] = z; a[i + 15] = 1;
	}
	flush() { flush(this.mesh, this.n); this.n = 0; }
}
