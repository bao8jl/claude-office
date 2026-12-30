// Sân trong: hồ koi vuông viền bê tông có vách nước, võng vải khung thép, bàn cờ gọn, ghế băng gỗ, tường cây.
import * as THREE from "three";
import { BENCH, CHESS, HAMMOCK, POND, STOOL, YARD, type Sling } from "../sim/layout.ts";
import type { Sim } from "../sim/sim.ts";
import { Bag, blade, cactus, dice, GREEN, LAMPS, ROUND, sansevieria, spark, SQUARE, tone, WARM, type Out } from "./furniture.ts";
import { HOUSE, release } from "./geo.ts";
import { C } from "./palette.ts";
import { Swivel } from "./spring.ts";

const WATER = 0.26, RIM = 0.34, EDGE = 0.2, IN = { x: POND.w / 2 - EDGE, z: POND.d / 2 - EDGE };
/** Vách bê tông sau hồ và khe rót nước. */
const BACK = POND.z - POND.d / 2 + 0.1, FALL = { x: 3.1, z: BACK + 0.13, w: 1.15, y: 0.86 };
const SOIL = "#4b3a2e";

function pond(o: Out) {
	const b = o.solid, rnd = dice(41), { x, z, w, d } = POND, X = w / 2, Z = d / 2;
	b.box(w - 0.3, 0.03, d - 0.3, "#2f6467", x, 0.005, z).box(w - 0.9, 0.004, d - 0.9, "#265458", x, 0.035, z);
	// Bốn gờ bê tông, chân thụt vào giấu dải đèn
	for (const s of [-1, 1]) {
		b.box(w - 0.12, RIM - 0.14, EDGE - 0.06, tone(C.concrete, 0.82), x, 0, z + s * (Z - EDGE / 2 - 0.03)).box(EDGE - 0.06, RIM - 0.14, d - EDGE * 2, tone(C.concrete, 0.82), x + s * (X - EDGE / 2 - 0.03), 0, z);
		b.box(w, 0.14, EDGE, C.concrete, x, RIM - 0.14, z + s * (Z - EDGE / 2), { r: 0.012 }).box(EDGE, 0.14, d - EDGE * 2, C.concrete, x + s * (X - EDGE / 2), RIM - 0.14, z, { r: 0.012 });
	}
	o.lit.box(w - 0.1, 0.025, 0.02, "#ffd9a0", x, RIM - 0.175, z + Z - 0.05).box(0.02, 0.025, d - 0.1, "#ffd9a0", x + X - 0.05, RIM - 0.175, z);
	o.halo.flat(x, 0.045, z + Z + 0.12, w + 0.9, 0.95, SQUARE, WARM, 0.75).flat(x + X + 0.12, 0.049, z, 0.95, d + 0.9, SQUARE, WARM, 0.75);
	// Sỏi đáy
	for (let i = 0; i < 34; i++) b.ball(0.035 + rnd() * 0.035, ["#5f7d78", "#7c9288", "#4d6c6b"][i % 3], x + (rnd() - 0.5) * 2.8, 0.04, z + (rnd() - 0.5) * 1.8, { sy: 0.5 }, 5);
	// Vách nước: bê tông đổ khuôn đứng trên gờ sau, bông hoa Claude nổi mờ trên mặt vách
	b.box(w, 1.06 - RIM, 0.12, tone(C.concrete, 1.03), x, RIM, BACK + 0.04, { r: 0.012 }).box(w + 0.04, 0.04, 0.16, C.black, x, 1.06, BACK + 0.04, { r: 0.008 }); // mỏng về phía sau cho người ra ghế băng khỏi quệt tay
	for (const u of [-0.62, 0.52]) b.box(0.012, 0.7, 0.006, tone(C.concrete, 0.72), x + u, RIM + 0.01, BACK + 0.102);
	b.box(FALL.w + 0.08, 0.05, 0.1, C.black, FALL.x, FALL.y, BACK + 0.14);
	spark(b, 1.42, 0.7, BACK + 0.1, 0.2, C.clay, { sz: 0.35 });
	o.halo.north(1.42, 0.7, BACK + 0.125, 1.15, 0.8, ROUND, WARM, 0.6).north(FALL.x, 0.62, BACK + 0.12, 1.6, 0.7, ROUND, "#bfe9ea", 0.35);
	// Lá súng, hoa súng
	for (const [u, v, r, a, i] of [[1.75, 3.25, 0.21, 0.4, 0], [2.13, 3.44, 0.15, 2, 1], [1.45, 2.95, 0.14, 4, 2], [3.7, 3.25, 0.18, 5, 1], [3.45, 3.5, 0.12, 1, 0]]) b.any(new THREE.CylinderGeometry(r, r * 0.94, 0.012, 14, 1, false, a, 5.75), GREEN[i], { x: u, y: WATER + 0.014, z: v });
	for (const [u, v] of [[1.95, 3.05], [3.42, 3.18]]) { for (let k = 0; k < 10; k++) blade(b, [u, WATER + 0.02, v], k * 0.63, 0.13 - (k % 2) * 0.03, 0.06, 0.55 + (k % 2) * 0.5, -0.4, k % 2 ? "#fbe4ea" : "#f3a6bd", [0.5, 1, 0]); b.ball(0.022, C.mustard, u, WATER + 0.055, v, {}, 5); }
	// Thuỷ trúc ở góc hồ
	for (let i = 0; i < 13; i++) {
		const a = i * 2.4, k = 0.05 * Math.sqrt(i), h = 0.85 + rnd() * 0.45, p = [1.36 + Math.sin(a) * k, 0.05, 2.16 + Math.cos(a) * k], q = [p[0] + Math.sin(a) * 0.16, h, p[2] + Math.cos(a) * 0.16];
		o.leaf.limb(p, q, 0.009, 0.007, "#7fa05a", 3);
		for (let n = 0; n < 9; n++) blade(o.leaf, q, n * 0.7 + i, 0.2, 0.026, 0.25, 0.9, GREEN[(n + i) % 4], [1, 0.8, 0]);
	}
}

/** Khung võng thép sơn đen đứng riêng, không chôn cột. */
function frame(o: Out) {
	const b = o.solid, { x, z, w, top } = HAMMOCK, L = w / 2 - 0.07;
	for (const s of [-1, 1]) {
		b.tube([[x, 0.05, z], [x + s * 0.9, 0.05, z], [x + s * 1.32, 0.16, z], [x + s * 1.58, 0.62, z], [x + s * (L + 0.06), 1.2, z], [x + s * L, top + 0.05, z]], 0.034, C.black, 16, 7);
		b.box(0.06, 0.05, 0.72, C.black, x + s * 0.95, 0, z, { r: 0.02 }).ball(0.036, C.black, x + s * L, top + 0.05, z, {}, 6);
	}
	// Bàn con để cốc và sách cạnh võng
	const X = 8.4, Z = 0.36;
	b.cyl(0.17, 0.17, 0.025, C.oak, X, 0.46, Z, 14).cyl(0.014, 0.014, 0.44, C.black, X, 0.02, Z, 6).cyl(0.12, 0.12, 0.02, C.black, X, 0, Z, 12).box(0.18, 0.03, 0.13, C.clay, X - 0.03, 0.485, Z - 0.03, { ry: 0.4 }).cyl(0.035, 0.028, 0.09, C.white, X + 0.06, 0.485, Z + 0.1, 8);
}

/** Ván đang đánh dở: [hàng, cột, quân đỏ]. Hàng chạy theo x. */
const PIECES: [number, number, number][] = [[0, 4, 1], [0, 3, 1], [1, 4, 1], [0, 2, 1], [2, 4, 1], [0, 0, 1], [2, 2, 1], [2, 6, 1], [2, 1, 1], [3, 0, 1], [4, 4, 1], [3, 8, 1], [9, 4, 0], [9, 3, 0], [8, 4, 0], [9, 6, 0], [9, 8, 0], [7, 2, 0], [7, 6, 0], [6, 7, 0], [5, 4, 0], [6, 0, 0], [6, 8, 0]];
function chess(o: Out) {
	const b = o.solid, { x, z } = CHESS, T = 0.72;
	b.cyl(0.29, 0.29, 0.03, C.black, x, 0, z, 18).cyl(0.045, 0.045, T - 0.08, C.black, x, 0.03, z, 8).box(0.88, 0.05, 0.84, C.oak, x, T - 0.05, z, { r: 0.022, q: 2 });
	for (const [i, j, red] of PIECES) {
		const px = x + (i - 4.5) * 0.078, pz = z + (j - 4) * 0.078;
		b.cyl(0.031, 0.033, 0.026, "#fff4dc", px, T + 0.004, pz, 9).any(new THREE.CircleGeometry(0.02, 8), red ? C.bad : C.ink, { x: px, y: T + 0.0315, z: pz, rx: -Math.PI / 2 });
	}
	for (let i = 0; i < 5; i++) b.cyl(0.031, 0.033, 0.026, "#fff4dc", x + (i < 3 ? -0.3 : 0.3), T + (i % 3) * 0.026, z + (i < 3 ? 0.375 : -0.375), 9);
	// Ghế đôn bọc vải, chân sồi
	for (const k of [-0.85, 0.85]) {
		const c = k < 0 ? C.clay : C.forest;
		b.cyl(0.21, 0.21, 0.105, c, x + k, STOOL - 0.12, z, 18).cyl(0.195, 0.21, 0.015, tone(c, 1.08), x + k, STOOL - 0.015, z, 18);
		for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; b.limb([x + k + Math.sin(a) * 0.19, 0, z + Math.cos(a) * 0.19], [x + k + Math.sin(a) * 0.13, STOOL - 0.11, z + Math.cos(a) * 0.13], 0.016, 0.02, C.oakDark, 5); }
	}
}

/** Ghế băng: ván sồi dày trên hai khối bê tông. */
function bench(b: Bag) {
	const { x } = POND, z = BENCH.z;
	for (const k of [-0.16, 0, 0.16]) b.box(2.15, 0.07, 0.145, C.oak, x, STOOL - 0.07, z + k, { r: 0.012 });
	for (const k of [-0.72, 0.72]) b.box(0.3, STOOL - 0.07, 0.4, C.concrete, x + k, 0, z, { r: 0.015 });
	b.box(0.34, 0.1, 0.34, C.sage, x - 0.89, STOOL, z - 0.02, { r: 0.045, q: 2, ry: 0.1 });
}

function plants(o: Out) {
	const b = o.solid, l = o.leaf, rnd = dice(63);
	// Trúc thân mảnh trong chậu vuông đen
	const X = 0.55, Z = 5.85;
	b.box(0.78, 0.46, 0.78, C.black, X, 0, Z, { r: 0.02 }).box(0.7, 0.01, 0.7, SOIL, X, 0.455, Z);
	for (let i = 0; i < 9; i++) {
		const a = i * 2.4, d = 0.06 + 0.2 * Math.sqrt(i / 9), h = 2.2 + rnd() * 1.1, lean = 0.05 + rnd() * 0.08, x = X + Math.sin(a) * d, z = Z + Math.cos(a) * d, c = ["#9db85a", "#86a44c", "#b3c46a"][i % 3];
		const at = (y: number) => [Math.max(0.08, x + Math.sin(a) * lean * y * (y / h)), 0.42 + y, z + Math.cos(a) * lean * y * (y / h)];
		for (let k = 0; k < 5; k++) l.limb(at((h * k) / 5), at((h * (k + 1)) / 5), 0.022 - k * 0.002, 0.02 - k * 0.002, k % 2 ? c : tone(c, 0.93), 5);
		for (let k = 0; k < 26; k++) { const p = at(h * (0.3 + 0.7 * Math.sqrt(k / 26))); leafIn(l, [p[0] + (rnd() - 0.4) * 0.3, p[1] + rnd() * 0.12, p[2] + (rnd() - 0.5) * 0.34], rnd() * 6.3, 0.24 + rnd() * 0.1, 0.05, 0.15, 1.3, GREEN[k % 4], [0.5, 1, 0]); }
	}
	// Chuối rẻ quạt ở góc tường, chậu bê tông: tàu lá xoè thành một mặt quạt chéo góc phòng
	b.box(0.7, 0.56, 0.7, C.concrete, 0.5, 0, 0.5, { r: 0.02 }).box(0.6, 0.01, 0.6, SOIL, 0.5, 0.555, 0.5);
	for (let i = 0; i < 9; i++) {
		const k = (i - 4) / 4, tall = 2.0 - Math.abs(k) * 0.65, p = [0.5 + k * 0.32, 0.55 + tall * 0.7, 0.5 - k * 0.32 + 0.06];
		l.limb([0.5 + k * 0.07, 0.5, 0.5 - k * 0.07], p, 0.028, 0.014, "#8fb063", 5);
		leafIn(l, p, Math.PI / 4 + k * 0.9, 0.9, 0.34, 1.25 - Math.abs(k) * 0.3, 0.9, GREEN[i % 4], [0.3, 0.9, 1, 0.75, 0.2]);
	}
	// Bồn cây thấp ngăn với bếp
	b.box(0.3, 0.42, 2.56, C.concrete, YARD.w, 0, 1.3, { r: 0.015 }).box(0.22, 0.01, 2.48, SOIL, YARD.w, 0.416, 1.3);
	o.lit.box(0.02, 0.02, 2.4, "#ffd9a0", YARD.w + 0.152, 0.05, 1.3);
	for (let i = 0; i < 12; i++) {
		const z = 0.16 + i * 0.205;
		if (i % 3 === 1) for (let k = 0; k < 7; k++) leafIn(l, [YARD.w, 0.41, z], k * 0.9 + i, 0.46 + rnd() * 0.12, 0.09, 1.42, 0.2, k % 2 ? "#3f6d4a" : C.leafDark, [0.7, 1, 0.8, 0]);
		else for (let k = 0; k < 10; k++) leafIn(l, [YARD.w, 0.41, z], k * 0.63 + i, 0.36 + rnd() * 0.14, 0.075, 1.2, 1.7, GREEN[(k + i) % 4], [0.7, 1, 0.8, 0]);
	}
	// Tường cây trong khung thép
	const G = { x0: 4.05, x1: 6.35, y0: 1.25, y1: 3.55 }, gx = (G.x0 + G.x1) / 2, gw = G.x1 - G.x0, gh = G.y1 - G.y0;
	b.box(gw, gh, 0.06, "#4c7048", gx, G.y0, 0.03);
	for (const s of [0, 1]) b.box(gw + 0.1, 0.05, 0.16, C.black, gx, G.y0 - 0.05 + s * (gh + 0.05), 0.08).box(0.05, gh, 0.16, C.black, G.x0 - 0.025 + s * (gw + 0.05), G.y0, 0.08);
	// Bụi so le như mái ngói; loại lá đổi theo mảng lượn chéo
	for (let i = 0; i < 150; i++) {
		const col = i % 15, row = Math.floor(i / 15), x = G.x0 + 0.2 + ((col + (row % 2) / 2 + (rnd() - 0.5) * 0.7) * (gw - 0.4)) / 14.5, y = G.y0 + 0.26 + ((row + (rnd() - 0.5) * 0.9) * (gh - 0.42)) / 9.5, kind = Math.sin(x * 2.1 + y * 1.7) + 0.6 * Math.sin(y * 2.6 - x * 1.3);
		for (let k = -1; k <= 1; k++) {
			const a = k * 0.8 + (rnd() - 0.5) * 0.5;
			if (kind > 0.7) blade(l, [x, y, 0.065], a, 0.3, 0.055, 0.8, 2.3, k ? "#a9cf7c" : "#8fbf66", [0.7, 1, 0.8, 0.1]);
			else if (kind > -0.3) blade(l, [x, y, 0.065], a, 0.25, 0.19, 0.1, 2.0, GREEN[(i + k + 4) % 3], [0.5, 1, 0.85, 0.15]);
			else blade(l, [x, y, 0.065], a, 0.24, 0.15, 0.2, 2.0, k ? C.leafDark : "#b7cc7c", [0.5, 1, 0.85, 0.15]);
		}
	}
	o.lit.box(gw - 0.1, 0.02, 0.03, "#ffe2b0", gx, G.y1 - 0.02, 0.14);
	o.halo.north(gx, G.y1 - 0.75, 0.32, gw + 0.6, 1.7, ROUND, WARM, 0.22);
	sansevieria(o, 4.62, 0, 0.42, 0.95, C.white);
	cactus(b, 5.05, 0, 0.32, 1.7, 1, C.concrete);
	// Đèn cọc hắt sáng
	for (const [x, z] of [[1.2, 6.05], [8.65, 2.95]]) { b.box(0.07, 0.42, 0.07, C.black, x, 0, z); o.lit.box(0.076, 0.05, 0.076, "#ffe2b0", x, 0.33, z); o.halo.flat(x, 0.044, z, 1.9, 1.9, ROUND, WARM, 0.7); }
}
/** Như `blade` nhưng lá nào chạm hai bức tường thì đổi hướng vào trong phòng. */
function leafIn(b: Bag, p: number[], a: number, len: number, wide: number, up: number, droop: number, color: string, widths: number[]) {
	const reach = len * Math.cos(Math.max(0, up - droop / 2)), side = wide / 2;
	p = [Math.max(0.08 + side, p[0]), p[1], Math.max(0.08 + side, p[2])];
	let dx = Math.sin(a), dz = Math.cos(a);
	if (p[0] + dx * reach < side + 0.06) dx = -dx;
	if (p[2] + dz * reach < side + 0.06) dz = -dz;
	blade(b, p, Math.atan2(dx, dz), len, wide, up, droop, color, widths);
}

/** Dây đèn bóng tròn vắt chéo sân, từ tường tây sang tường bắc. */
export const WIRE = { from: [0.02, 3.7, 5.6], to: [8.62, 3.75, 0.02], sag: 0.62 };
export const wire = (k: number) => WIRE.from.map((v, i) => v + (WIRE.to[i] - v) * k - (i === 1 ? WIRE.sag * 4 * k * (1 - k) : 0));

export function garden(o: Out) {
	pond(o); frame(o); chess(o); bench(o.solid); plants(o);
	const [x, , z] = LAMPS.garden;
	o.solid.tube(Array.from({ length: 13 }, (_, i) => wire(i / 12)), 0.009, C.black, 24, 3);
	o.halo.flat(x, 0.0515, z, 8.4, 6.6, ROUND, WARM, 0.36).flat(CHESS.x, 0.053, CHESS.z, 3.4, 3, ROUND, WARM, 0.25).flat(CHESS.x, 0.732, CHESS.z, 1, 1, SQUARE, WARM, 0.25);
}

// --- Phần chuyển động --------------------------------------------------------------------------------------------------
const FISH = 7;
function waterSurface(u: { t: { value: number }; lamp: { value: number } }) {
	const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
	m.onBeforeCompile = s => {
		Object.assign(s.uniforms, u);
		s.vertexShader = "varying vec2 vP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position.xz;");
		// Gợn lăn tăn, sóng lan từ chân vách nước, đêm thì đèn dưới nước rọi quanh mép hồ.
		s.fragmentShader = "uniform float t, lamp; varying vec2 vP;\n" + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
	float a = sin(vP.x * 6. + t * .9 + sin(vP.y * 5. - t * .6) * 1.3) * sin(vP.y * 8. - t * .7 + sin(vP.x * 4. + t * .5) * 1.1);
	vec2 f = vec2(max(0., abs(vP.x - (${(FALL.x - POND.x).toFixed(2)})) - ${(FALL.w / 2 - 0.08).toFixed(2)}), vP.y - (${(FALL.z - POND.z).toFixed(2)}));
	float d = length(f), w = a * .5 + sin(d * 24. - t * 6.) * exp(-d * 3.2) * .55, foam = exp(-d * 13.) * (.6 + .4 * sin(vP.x * 70. + t * 9.));
	float e = clamp(max(abs(vP.x) - ${(IN.x - 0.5).toFixed(2)}, abs(vP.y) - ${(IN.z - 0.5).toFixed(2)}) * 2., 0., 1.), glint = smoothstep(.45, .62, w);
	diffuseColor.rgb = mix(vec3(.08, .34, .37), vec3(.40, .74, .77), .3 + .2 * w) + glint * .25 + foam * .5;
	diffuseColor.a = .3 + .14 * e + .08 * w + glint * .25 + foam * .5;
	totalEmissiveRadiance += lamp * (vec3(.12, .62, .62) * (.10 + .5 * e * e) + vec3(1., .6, .28) * .35 * glint);`);
	};
	const mesh = new THREE.Mesh(release(new THREE.PlaneGeometry(IN.x * 2, IN.z * 2).rotateX(-Math.PI / 2)), m);
	mesh.position.set(POND.x, WATER, POND.z);
	mesh.renderOrder = 1; mesh.receiveShadow = true;
	return mesh;
}
/** Tấm nước chảy từ khe vách xuống hồ. */
function waterfall(u: { t: { value: number }; lamp: { value: number } }) {
	const h = FALL.y - WATER, m = new THREE.Mesh(release(new THREE.PlaneGeometry(FALL.w, h)), new THREE.ShaderMaterial({
		uniforms: u, transparent: true, depthWrite: false,
		vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
		fragmentShader: `uniform float t, lamp; varying vec2 vUv;
void main() {
	float x = vUv.x * 46., y = sqrt(1.04 - vUv.y) * 5. - t * 2.6;
	float s = .5 + .5 * sin(x + sin(x * .37) * 2.) * sin(y + sin(x * 1.7) * 1.4), k = smoothstep(0., .03, vUv.x) * smoothstep(1., .97, vUv.x);
	gl_FragColor = vec4(mix(vec3(.62, .84, .87), vec3(1.), s) * (1. - .25 * lamp), k * (.3 + .4 * s * s + .25 * smoothstep(.12, 0., vUv.y)));
	#include <colorspace_fragment>
}`,
	}));
	m.position.set(FALL.x, WATER + h / 2, FALL.z + 0.045); m.renderOrder = 2;
	return m;
}
/** Cá koi nhìn từ trên: thân thon, đuôi và vây xoè ngang, đầu về +Z. */
function koi(wag: { value: Float32Array }) {
	const b = new Bag(), fin = (p: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); b.any(g, "#ffffff", {}); };
	b.any(new THREE.SphereGeometry(1, 8, 7), C.white, { sx: 0.062, sy: 0.055, sz: 0.2 });
	fin([0, 0, -0.17, 0.085, 0, -0.36, 0, 0, -0.29, 0, 0, -0.17, 0, 0, -0.29, -0.085, 0, -0.36]);
	fin([0.04, 0, 0.09, 0.13, 0, 0.0, 0.045, 0, 0.02, -0.04, 0, 0.09, -0.045, 0, 0.02, -0.13, 0, 0.0]);
	const m = HOUSE.clone(), base = ["#fff4e6", "#ffb23e", "#fff4e6", "#f2622e", "#fff4e6", "#ffcf5a", "#3c4250"], spot = ["#f0562a", "#f6832c", "#f0562a", "#fff0dc", "#2f333d", "#fff4e6", "#f0a13a"];
	const pair = { base: { value: base.map(c => new THREE.Color(c)) }, spot: { value: spot.map(c => new THREE.Color(c)) }, wag };
	m.onBeforeCompile = s => {
		Object.assign(s.uniforms, pair);
		s.vertexShader = `uniform float wag[${FISH}]; flat varying int vId; varying vec3 vL;\n` + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvId = gl_InstanceID; vL = position; transformed.x += sin(wag[gl_InstanceID] + position.z * 9.) * .055 * smoothstep(.14, -.3, position.z);");
		s.fragmentShader = `uniform vec3 base[${FISH}], spot[${FISH}]; flat varying int vId; varying vec3 vL;\n` + s.fragmentShader.replace("#include <color_fragment>", `
	float i = float(vId), k = sin(vL.z * 24. + i * 2.1 + sin(vL.x * 30. + i) * .9);
	diffuseColor.rgb = mix(base[vId], spot[vId], smoothstep(.1, .3, k));
	diffuseColor.rgb *= 1. - .85 * step(length(vec2(abs(vL.x) - .036, vL.z - .135)), .013);`);
	};
	const mesh = new THREE.InstancedMesh(b.geometry(), m, FISH);
	mesh.frustumCulled = false;
	return mesh;
}
/** Vải võng sọc và chùm dây hai đầu, mọi điểm lấy từ `HAMMOCK.surface` nên khớp với người nằm; chỉ tính lại khi hình trũng đổi. */
function makeSling() {
	const bands = [C.linen, C.clay, C.linen, C.linen, C.linen, C.linen, C.clay, C.linen], N = 16, R = N + 1, V = bands.length, CORDS = 9, L = HAMMOCK.w / 2 - 0.07;
	const count = V * R * 2 + CORDS * 8, pos = new Float32Array(count * 3), col = new Float32Array(count * 3), index: number[] = [], c = new THREE.Color(), p = [0, 0, 0];
	bands.forEach((b, k) => {
		c.set(b);
		for (let i = 0; i < R * 2; i++) c.toArray(col, (k * R * 2 + i) * 3);
		for (let i = 0; i < N; i++) { const a = (k * R + i) * 2; index.push(a, a + 1, a + 3, a, a + 3, a + 2); }
	});
	c.set(C.oakDark);
	for (let i = V * R * 2; i < count; i++) c.toArray(col, i * 3);
	for (let k = 0; k < CORDS * 2; k++) { const a = V * R * 2 + k * 4; index.push(a, a + 1, a + 3, a, a + 3, a + 2); }
	const g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(pos, 3);
	g.setAttribute("position", at); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(index);
	const m = HOUSE.clone(); m.side = m.shadowSide = THREE.DoubleSide;
	const mesh = new THREE.Mesh(g, m);
	mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
	return {
		mesh,
		shape(s: Sling) {
			let n = 0;
			for (let k = 0; k < V; k++) for (let i = 0; i < R; i++) for (let e = 0; e < 2; e++) { HAMMOCK.surface(-1 + (2 * i) / N, -1 + (2 * (k + e)) / V, s, p); pos.set(p, n++ * 3); }
			// Dây chụm từ mép vải về móc
			for (const end of [-1, 1]) for (let k = 0; k < CORDS; k++) {
				HAMMOCK.surface(end, -1 + (2 * k) / (CORDS - 1), s, p);
				for (const w of [-0.006, 0.006]) { pos[n * 3] = p[0]; pos[n * 3 + 1] = p[1]; pos[n * 3 + 2] = p[2] + w; n++; }
				for (const w of [-0.006, 0.006]) { pos[n * 3] = end * L; pos[n * 3 + 1] = 0; pos[n * 3 + 2] = w; n++; }
			}
			at.needsUpdate = true; g.computeVertexNormals();
		},
	};
}

export interface Garden { root: THREE.Object3D; update(sim: Sim, lamp: number, t: number, dt: number): void }
export function makeGarden(): Garden {
	const root = new THREE.Group(), u = { t: { value: 0 }, lamp: { value: 0 } }, wag = { value: new Float32Array(FISH) }, school = koi(wag), cloth = makeSling(), sling = cloth.mesh;
	sling.position.set(HAMMOCK.x, HAMMOCK.top, HAMMOCK.z);
	root.add(waterSurface(u), waterfall(u), school, sling);

	const RX = IN.x - 0.26, RZ = IN.z - 0.24, o = new THREE.Object3D(), rnd = dice(77);
	const list = Array.from({ length: FISH }, (_, i) => {
		const a = i * 2.4, d = Math.sqrt((i + 0.5) / FISH), yaw = new Swivel();
		yaw.set(a + 1.6);
		return { x: Math.cos(a) * d * RX, z: Math.sin(a) * d * RZ, y: 0.12 + (i % 3) * 0.025, s: 0.86 + (i % 4) * 0.09, v: 0.15, gx: 0, gz: 0, left: 0, yaw };
	});
	const was: Sling = { along: -1, across: 0, leg: 0 };
	return {
		root,
		update(sim, lamp, t, dt) {
			u.t.value = t % 6000; u.lamp.value = lamp;
			// Có người đứng cho ăn thì cả đàn tụ lại chỗ đó.
			let feed: number | null = null;
			for (const a of sim.actors.values()) {
				if (a.pose === "feed" && a.mode === "at") feed = a.x - POND.x;
			}
			list.forEach((f, i) => {
				f.left -= dt;
				if (f.left < 0 || Math.hypot(f.gx - f.x, f.gz - f.z) < 0.16) {
					f.gx = feed === null ? (rnd() * 2 - 1) * RX : Math.max(-RX, Math.min(RX, feed + (rnd() - 0.5) * 0.84)); f.gz = feed === null ? (rnd() * 2 - 1) * RZ : RZ - rnd() * 0.32;
					f.left = feed === null ? 4 + rnd() * 6 : 0.7 + rnd();
				}
				const want = Math.atan2(f.gx - f.x, f.gz - f.z), off = Math.cos(want - f.yaw.x);
				f.yaw.to(want, 2.1, 1, dt);
				f.v += ((feed === null ? 0.2 + 0.05 * (i % 3) : 0.42) * (0.55 + 0.45 * off) - f.v) * (1 - Math.exp(-2.5 * dt));
				f.x += Math.sin(f.yaw.x) * f.v * dt; f.z += Math.cos(f.yaw.x) * f.v * dt;
				f.x = Math.max(-RX, Math.min(RX, f.x)); f.z = Math.max(-RZ, Math.min(RZ, f.z));
				wag.value[i] = (wag.value[i] + (3 + f.v * 26) * dt) % (Math.PI * 2);
				o.position.set(POND.x + f.x, f.y, POND.z + f.z); o.rotation.y = f.yaw.x; o.scale.setScalar(f.s);
				o.updateMatrix(); school.setMatrixAt(i, o.matrix);
			});
			school.instanceMatrix.needsUpdate = true;
			// Võng: độ trũng và góc đưa do bộ não giữ, vải chỉ theo.
			const k = sim.sling;
			if (Math.abs(k.along - was.along) + Math.abs(k.across - was.across) + Math.abs(k.leg - was.leg) > 0.002) { Object.assign(was, k); cloth.shape(was); }
			sling.rotation.x = HAMMOCK.sway(t, k);
		},
	};
}
