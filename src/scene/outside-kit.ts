// Bộ dựng hình và chất liệu của phố: cả phố vài lần vẽ, tự hoà vào màu nền khi xa phòng.
import * as THREE from "three";
import { W } from "../sim/layout.ts";
import { C } from "./palette.ts";

export type Color = THREE.ColorRepresentation;
/** Mặt đất ngoài phố. */
export const G = -0.76;
/** Tâm khúc cua của con đường chữ L và bán kính tim đường. */
export const BEND = -3.2, TURN = 4;
export const POND = { x: 35, z: 7.6, rx: 6.4, rz: 4.5 };
export const mix = (a: Color, b: Color, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k);

const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed();
const BALL = new THREE.IcosahedronGeometry(1, 1), GEM = new THREE.IcosahedronGeometry(1, 0);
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

export class Kit {
	frame = new THREE.Matrix4();
	/** Biên độ đung đưa; tự sáng ban đêm: 1 là vàng ấm, -1 là bằng màu của chính nó. */
	sway = 0; glow = 0;
	/** Khớp của xe và người: cao, tới, kiểu quay (1 bánh, 2 và 3 hai chân), độ ăn màu riêng. */
	joint = [0, 0, 0, 0];
	private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private fx: number[] = []; private joints: number[] = [];
	private moving: boolean;
	private m = new THREE.Matrix4(); private n = new THREE.Matrix3(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
	private v = [0, 1, 2].map(() => new THREE.Vector3()); private c = new THREE.Color();
	constructor(moving = false) { this.moving = moving; }
	at(x: number, y: number, z: number, ry = 0): this { this.frame.makeRotationY(ry).setPosition(x, y, z); return this; }
	put(g: THREE.BufferGeometry, color: Color, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): this {
		this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, "YXZ")), this.s.set(sx, sy, sz)).premultiply(this.frame);
		this.n.getNormalMatrix(this.m);
		this.c.set(color);
		const P = g.attributes.position, N = g.attributes.normal, [a, b, c] = this.v;
		for (let i = 0; i < P.count; i += 3) {
			this.v.forEach((v, k) => v.fromBufferAttribute(P, i + k).applyMatrix4(this.m));
			const at = [a.toArray(), b.toArray(), c.toArray()];
			if (!this.moving) {
				const face = b.sub(a).cross(c.sub(a));
				if (EYES.every(o => o.dot(face) <= 1e-7)) continue;
			}
			for (let k = 0; k < 3; k++) {
				this.pos.push(...at[k]);
				this.nor.push(...a.fromBufferAttribute(N, i + k).applyMatrix3(this.n).normalize().toArray());
				this.col.push(this.c.r, this.c.g, this.c.b);
				this.fx.push(this.sway, this.glow);
				if (this.moving) this.joints.push(...this.joint);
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
	/** Chép một món đã dựng (xe đỗ) vào phố. */
	copy(g: THREE.BufferGeometry, tint: Color): this {
		const P = g.attributes.position, K = g.attributes.color, J = g.attributes.joint, one = new THREE.BufferGeometry(), t = new THREE.Color(tint), c = new THREE.Color();
		for (let i = 0; i < P.count; i += 3) {
			for (const k of ["position", "normal"]) one.setAttribute(k, new THREE.BufferAttribute((g.attributes[k].array as Float32Array).subarray(i * 3, i * 3 + 9), 3));
			c.fromBufferAttribute(K, i);
			if (J.getW(i)) c.multiply(t);
			this.put(one, c, 0, 0, 0);
		}
		return this;
	}
	geometry(): THREE.BufferGeometry {
		const g = new THREE.BufferGeometry(), set = (k: string, list: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(list, n));
		set("position", this.pos, 3); set("normal", this.nor, 3); set("color", this.col, 3); set("fx", this.fx, 2);
		if (this.moving) set("joint", this.joints, 4);
		return g;
	}
}

/** Dùng chung cho mọi chất liệu của phố. `bg` là màu nền đúng như trên màn hình, `room` là bề ngang và bề sâu phòng. */
export const U = { t: { value: 0 }, bg: { value: new THREE.Color() }, night: { value: 0 }, lamp: { value: 0 }, room: { value: new THREE.Vector2(W, 14) }, far: { value: 40 } };
const HEAD = `uniform float t, night, lamp, far; uniform vec3 bg; uniform vec2 room; varying vec3 vW;
float away(vec2 p) { return length(max(max(vec2(-.3) - p, p - room), 0.)); }
float haze(vec2 p) { return mix(.13, 1., smoothstep(3., far, away(p))); }
float cloud(vec2 p) { p += vec2(t * .5, t * .22); return smoothstep(.15, .95, sin(p.x * .13 + sin(p.y * .11) * 1.7) * sin(p.y * .16 + sin(p.x * .07 + 2.) * 1.9)); }
`;
const END = `#include <colorspace_fragment>
gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - .17 * (1. - night) * cloud(vW.xz)), bg, haze(vW.xz));`;
/** Lambert ăn đèn của phòng, thêm gió, đèn đêm, bóng mây và sương xa. */
function street(vertex: string, spot: string, o: THREE.MeshLambertMaterialParameters = {}) {
	const m = new THREE.MeshLambertMaterial(o);
	m.onBeforeCompile = s => {
		Object.assign(s.uniforms, U);
		s.vertexShader = "attribute vec2 fx; attribute vec4 joint; attribute vec3 move, tint; varying vec2 vFx; varying vec3 vW; uniform float t;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${vertex}`)
			.replace("#include <project_vertex>", "#include <project_vertex>\nvec4 w4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nw4 = instanceMatrix * w4;\n#endif\nvW = (modelMatrix * w4).xyz;");
		s.fragmentShader = HEAD + "varying vec2 vFx;\n" + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${spot}`).replace("#include <colorspace_fragment>", END);
	};
	m.customProgramCacheKey = () => vertex + spot;
	return m;
}
const vec = (c: Color) => `vec3(${new THREE.Color(c).toArray().map(v => v.toFixed(4)).join(",")})`;
const GLOW = `totalEmissiveRadiance += lamp * (vFx.y > 0. ? ${vec("#ffb257")} * vFx.y : vColor.rgb * -vFx.y * 1.3);`;
export const TOWN = street(`vFx = fx;
if (fx.x > 0.) { vec3 o = (modelMatrix * vec4(position, 1.)).xyz; transformed += fx.x * vec3(sin(t * 1.1 + o.x * .5 + o.y * .8), .35 * sin(t * 1.7 + o.z), cos(t * .9 + o.z * .5 + o.y * .7)); }`, GLOW, { vertexColors: true });
/** `move`: góc bánh xe, nhịp bước, độ sải. */
export const MOVER = street(`vFx = fx;
vColor.rgb = mix(vColor.rgb, vColor.rgb * tint, joint.w);
float turn = joint.z == 1. ? move.x : joint.z == 2. ? sin(move.y) * move.z : joint.z == 3. ? -sin(move.y) * move.z : 0.;
if (turn != 0.) { vec2 q = transformed.yz - joint.xy; float c = cos(turn), s = sin(turn); transformed.yz = joint.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }`, GLOW, { vertexColors: true });
export const STEAM = street("vFx = vec2(0.);", "", { color: "#fffaf2", transparent: true, opacity: 0.3, depthWrite: false, emissive: "#fffaf2", emissiveIntensity: 0.22 });

const asphalt = mix(mix(C.steel, C.ink, 0.5), C.wallLow, 0.12), line = mix(C.cream, C.steel, 0.3), pave = mix(C.paper, C.steel, 0.42), pave2 = mix(pave, C.clay, 0.13), brick = mix(C.wallLow, C.steel, 0.28), brick2 = mix(brick, C.woodDark, 0.18);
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
	float walk = (1. - smoothstep(1.3, 1.3 + px, abs(p.y - 7.8))) * step(p.x, -4.) * step(abs(s), 2.75);
	float bars = smoothstep(.27 + px, .27, abs(fract(p.x / .95) - .5) * .95);
	g = mix(g, ${vec(line)}, .75 * mix(dash, bars, walk));
} else {
	vec2 cell; vec3 a, b;
	bool yard = p.x > -.3 && p.y > -.3;
	float lawn = yard ? smoothstep(0., .05 + px, min(d - 3.2, max(p.x - 9.4, p.y - room.y - 8.6))) : 0.;
	if (yard) { cell = p / .85; a = ${vec(brick)}; b = ${vec(brick2)}; } else { cell = p / .7; a = ${vec(pave)}; b = ${vec(pave2)}; }
	vec2 i = floor(cell), f = abs(fract(cell) - .5);
	float far1 = smoothstep(.16, .5, px / .7);
	g = mix(a, b, mix(yard ? mod(i.x + i.y, 2.) : step(.5, fract((i.x + i.y * 2.) / 4.)), .5, far1));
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
