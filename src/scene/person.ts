// Nhân viên: một lưới có xương cho mỗi người (một lần vẽ), khối gắn cứng vào xương, tay chân tính bằng IK hai khúc.
// Mỗi động tác chỉ là một bộ số đích; mọi số đều trôi dần tới đích nên động tác nào cũng chuyển mượt sang động tác khác.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { PersonView } from "../contract.ts";
import type { Actor, Pose } from "../sim/sim.ts";
import { PAINT, Parts, release, type At } from "./geo.ts";
import { C } from "./palette.ts";
import { Dangle, Spring, Swivel, wrap } from "./spring.ts";

const { sin, cos, abs, min, max, PI, exp, sign } = Math;
const SMALL = 0.72, HIP = 0.77, WAIST = 0.04, SHOULDER_X = 0.235, SHOULDER_Y = 0.44, NECK = 0.55, HEAD_Y = 0.3;
const UPPER = 0.3, LOWER = 0.32, THIGH = 0.36, SHIN = 0.34, ANKLE = 0.075, STRIDE = 1.2, PACE = 2.1;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (x: number) => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };
const frac = (x: number) => x - Math.floor(x);

// ───────── Hình khối ─────────

/** Khối tròn đầy: p = 2 là bầu dục, p lớn thì vuông dần. `taper` < 0 là thon lên trên; from..to cắt lấy một khoanh (0 là đỉnh). */
export function lump(a: number, b: number, c: number, p = 2.4, seg = 18, taper = 0, from = 0, to = PI): THREE.BufferGeometry {
	seg = max(6, Math.round(seg * 0.85));
	const g = new THREE.SphereGeometry(1, seg, max(2, Math.ceil(seg * 0.7 * (to - from) / PI)), 0, PI * 2, from, to - from);
	const P = g.attributes.position, N = g.attributes.normal, n = new THREE.Vector3();
	for (let i = 0; i < P.count; i++) {
		const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = (abs(x) ** p + abs(y) ** p + abs(z) ** p) ** (-1 / p), w = 1 + taper * y * k;
		P.setXYZ(i, x * a * k * w, y * b * k, z * c * k * w);
		n.set(sign(x) * abs(x) ** (p - 1) / a, sign(y) * abs(y) ** (p - 1) / b, sign(z) * abs(z) ** (p - 1) / c).normalize();
		N.setXYZ(i, n.x, n.y, n.z);
	}
	return g;
}
interface Blob { a: number; b: number; c: number; p: number; y: number; taper: number }
const HEAD: Blob = { a: 0.37, b: 0.335, c: 0.345, p: 2.35, y: HEAD_Y, taper: 0 }, CHEST: Blob = { a: 0.24, b: 0.325, c: 0.17, p: 2.8, y: 0.255, taper: -0.1 };
/** Điểm trên mặt một khối tròn theo hướng: az 0 là mặt trước, + là bên trái của người; el + là lên. Trục z của vật đặt ở đó hướng ra ngoài. */
function onBlob({ a, b, c, p, y: cy, taper }: Blob, az: number, el: number, out = 0): Required<Pick<At, "x" | "y" | "z" | "rx" | "ry">> {
	const x = sin(az) * cos(el), y = sin(el), z = cos(az) * cos(el), k = (abs(x) ** p + abs(y) ** p + abs(z) ** p) ** (-1 / p), w = 1 + taper * y * k;
	const n = new THREE.Vector3(sign(x) * abs(x) ** (p - 1) / a, sign(y) * abs(y) ** (p - 1) / b, sign(z) * abs(z) ** (p - 1) / c).normalize();
	return { x: x * a * k * w + n.x * out, y: cy + y * b * k + n.y * out, z: z * c * k * w + n.z * out, rx: Math.atan2(-n.y, n.z), ry: Math.asin(n.x) };
}
const onHead = (az: number, el: number, out = 0) => onBlob(HEAD, az, el, out);
/** Tấm cong theo lưới u, v; mép khép kín thì tự dính lại. */
function sheet(cols: number, rows: number, at: (u: number, v: number) => { x: number; y: number; z: number }): THREE.BufferGeometry {
	const P: number[] = [], index: number[] = [];
	for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
		const q = at(i / cols, j / rows), n = j * (cols + 1) + i;
		P.push(q.x, q.y, q.z);
		if (i < cols && j < rows) index.push(n, n + cols + 1, n + 1, n + 1, n + cols + 1, n + cols + 2);
	}
	let g = new THREE.BufferGeometry();
	g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
	g.setIndex(index);
	g = mergeVertices(g, 1e-4);
	g.computeVertexNormals();
	return g;
}
/** Vỏ tóc ôm đầu từ đỉnh xuống đúng đường chân tóc `edge` rồi cụp vào trong, nên mép luôn sắc nét. `up` là -1 thì mọc từ cằm lên (râu). */
const cap = (edge: (az: number) => number, thick: (az: number, el: number) => number, cols = 44, up = 1) => sheet(cols, 13, (u, v) => {
	const az = (u * 2 - 1) * PI * up, e = edge(az), top = up * PI / 2;
	const el = v > 0.99 ? e - 0.03 * up : v > 0.92 ? e : mix(top, e, 1 - (1 - v / 0.92) ** 1.25), t = thick(az, el);
	return onHead(az, el, v > 0.99 ? -0.03 : v > 0.92 ? t * 0.72 : t);
});
/** Đường chân tóc: các mốc [góc quanh đầu tính từ mặt trước, độ cao], nối mượt. */
const line = (az: number, keys: number[][]) => {
	az = abs(az);
	for (let i = 1; i < keys.length; i++) if (az <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], smooth((az - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
	return keys.at(-1)![1];
};

const HIPS = 0, TORSO = 1, SKULL = 2, EYES = 3, MOUTH_B = 4, ARM_L = 5, ARM_R = 7, LEG_L = 9, LEG_R = 11, FOOT_L = 13, FOOT_R = 14, TAIL = 15, SKIRT = 16, GLINT = 17, TIP = 18, HANG = 19, FRONT = 20, BACK = 21, HAT = 22, BONES = 23;
/** Chỗ dây thẻ, khăn rằn treo xuống, tính trong thân. */
const COLLAR = { y: 0.5, z: 0.13 };
const EYE_EL = -0.1, MOUTH_EL = -0.42;
const EYE_Y = onHead(0.37, EYE_EL).y!, MOUTH_AT = onHead(0, MOUTH_EL, 0.008);

/** Kiểu tóc; kiểu hay gặp lặp lại. */
const STYLES = [0, 0, 1, 2, 2, 3, 3, 4, 5, 6, 7, 7, 8, 8, 9, 10];
const SKINS = ["#ffdcc2", "#f8c9a4", "#eab58c", "#d29a6e", "#a9714b", "#7c5038"];
const HAIRS = ["#3a2a2a", "#5a3a2b", "#8a5636", "#b9773f", "#e0ad5c", "#c9563c", "#2d2f45", "#8b8791", "#a45f7c"];
const SHIRTS = ["#d97757", "#4f9d9a", "#eeb24c", "#8a78c9", "#7fae6b", "#e58a96", "#5b8fd1", "#fff1dc", "#c65a5a", "#5f7f8f"];
const PANTS = ["#4a5878", "#6b5a4e", "#3f3a4a", "#8c7457", "#5b6b5a", "#a98a66", "#74586e"];
/** Lá nón và vành nón. */
const STRAW = "#edd6a4", STRAW_DARK = "#dfb878";
const SHOES = ["#fff3e2", "#5a3f35", "#c95f4a", "#3d3a4b", "#e3b45c"];

/** mulberry32: cùng seed luôn ra cùng một người. */
function dice(seed: number) {
	let s = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) | 0;
		let r = Math.imul(s ^ (s >>> 15), 1 | s);
		r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
		return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
	};
}
const tint = (c: THREE.ColorRepresentation, to: THREE.ColorRepresentation, k: number) => new THREE.Color(c).lerp(new THREE.Color(to), k);

function buildHair(b: Parts, style: number, hair: string, accent: string, skin: string, hat: boolean) {
	const deep = tint(hair, "#1a1016", 0.25), on = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation, at: At = {}) => b.add(g, c, at, SKULL);
	const tail = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation, at: At = {}) => b.add(g, c, at, TAIL);
	const nape = [[0, 0.5], [0.85, 0.4], [1.25, -0.12], [1.75, -0.25], [2.3, -0.7], [PI, -0.75]];
	const sweep = (az: number) => (abs(az) < 1 ? 0.13 * sin(az * 1.6 + 0.5) : 0.1 * sign(az) * max(0, 1.6 - abs(az)));
	switch (style) {
		case 0: // ngắn, rẽ ngôi, mái hất sang bên
			on(cap(az => line(az, nape) - sweep(az), (az, el) => 0.05 + (hat ? -0.02 : 0.035) * smooth(el) * (1 + 0.6 * sin(az + 0.6))), hair);
			break;
		case 1: // búi cao
			on(cap(az => line(az, [[0, 0.62], [0.9, 0.42], [1.3, 0.02], [1.8, -0.2], [PI, -0.6]]), () => 0.045), hair);
			on(lump(0.16, 0.145, 0.16, 2, 16), hair, { y: HEAD_Y + 0.42, z: -0.1 });
			on(new THREE.TorusGeometry(0.1, 0.028, 8, 18), accent, { y: HEAD_Y + 0.335, z: -0.08, rx: PI / 2 - 0.2 });
			break;
		case 2: // đuôi ngựa, mái lưa thưa
			on(cap(az => line(az, nape) - sweep(-az) * 0.9 - 0.03 * cos(az * 9), () => 0.05), hair);
			on(new THREE.TorusGeometry(0.062, 0.026, 8, 16), accent, { y: HEAD_Y + 0.16, z: -0.37, rx: 0.5 });
			tail(lump(0.095, 0.2, 0.085, 2.1, 14, 0.25), hair, { y: -0.17 });
			b.add(lump(0.058, 0.115, 0.052, 2, 10), hair, { y: -0.05 }, TIP);
			break;
		case 3: // tóc ngang vai, mái bằng
			on(cap(az => line(az, [[0, 0.24], [0.7, 0.24], [0.92, -0.2], [1.1, -0.95], [PI, -1.0]]) + 0.02 * cos(az * 14), (az, el) => 0.06 + 0.05 * smooth(-el * 1.4) + 0.012 * cos(az * 14) * smooth(1 - el), 56), hair);
			break;
		case 4: // xoăn bồng
			on(cap(az => line(az, nape) + 0.05, () => 0.075), deep);
			for (let i = 0; i < 40; i++) {
				const y = 1 - (i + 0.5) / 40 * 1.5, el = Math.asin(y), az = ((i * 2.39996 + PI) % (2 * PI)) - PI;
				if (el > line(az, nape) + 0.1) on(lump(0.115, 0.115, 0.115, 2, 8), i % 3 ? hair : tint(hair, "#ffffff", 0.07), onHead(az, el, 0.035));
			}
			break;
		case 5: // hói, râu rậm
			on(cap(az => line(az, [[0, -0.27], [0.5, -0.24], [0.95, -0.12], [1.25, 0.22], [1.55, 0.2], [1.8, -0.75], [PI, -0.9]]), (az) => 0.036 * smooth((1.9 - abs(az)) * 4) - 0.01, 52, -1), hair);
			for (const s of [-1, 1]) on(lump(0.07, 0.028, 0.026, 2, 10), tint(hair, "#ffffff", 0.06), { ...onHead(s * 0.17, -0.27, 0.03), rz: -s * 0.3 });
			break;
		case 6: // mũ lưỡi trai
			on(cap(az => line(az, [[0, 0.5], [0.8, 0.35], [1.15, -0.2], [1.7, -0.3], [2.3, -0.65], [PI, -0.7]]), () => 0.035), hair);
			on(cap(() => 0.36, () => 0.075), accent);
			on(lump(0.225, 0.022, 0.2, 2.2, 18), tint(accent, "#3a2f3d", 0.18), { y: HEAD_Y + 0.13, z: 0.4, rx: 0.12 });
			on(lump(0.03, 0.02, 0.03, 2, 8), C.cream, { y: HEAD_Y + HEAD.b + 0.075 });
			break;
		case 7: // dựng ngược
			on(cap(az => line(az, nape) - 0.05 * cos(az * 7), () => 0.045), hair);
			for (const [az, el, h] of [[0, 1.5, 1], [0, 1.0, 1.1], [0.75, 0.92, 1], [-0.75, 0.92, 1], [1.7, 0.95, 0.95], [-1.7, 0.95, 0.95], [2.6, 0.85, 0.9], [-2.6, 0.85, 0.9], [0.42, 0.62, 0.8], [-0.42, 0.62, 0.8], [2.2, 0.3, 0.7], [-2.2, 0.3, 0.7], [PI, 0.2, 0.7]]) {
				on(lump(0.125, 0.21 * h, 0.125, 1.35, 9).rotateX(PI / 2), hair, onHead(az, el, 0.02));
			}
			break;
		case 8: // tóc dài xõa lưng
			on(cap(az => line(az, [[0, 0.56], [0.55, 0.42], [0.95, -0.1], [1.2, -0.9], [PI, -1.05]]) - sweep(az) * 0.7, (_, el) => 0.055 + 0.03 * smooth(-el)), hair);
			tail(lump(0.3, 0.3, 0.105, 2.6, 18, 0.06), hair, { y: -0.12 });
			break;
		case 9: // hai búi hai bên
			on(cap(az => line(az, [[0, 0.3], [0.65, 0.3], [0.95, 0], [1.3, -0.1], [1.9, -0.3], [PI, -0.6]]) + 0.025 * cos(az * 11), () => 0.05, 56), hair);
			for (const s of [-1, 1]) {
				on(lump(0.125, 0.12, 0.125, 2, 14), hair, { x: s * 0.29, y: HEAD_Y + 0.31, z: -0.05 });
				on(new THREE.TorusGeometry(0.075, 0.022, 8, 16), accent, { x: s * 0.23, y: HEAD_Y + 0.25, z: -0.04, rx: PI / 2, ry: s * 0.75 });
			}
			break;
		case 10: // khăn trùm: tấm cong từ sau gáy ra tới viền mặt
			on(sheet(40, 13, (u, v) => {
				const f = -u * 2 * PI, e = 0.95 / Math.hypot(cos(f) / 1.02, sin(f) / 0.72), q = PI - mix(0, PI - e, 1 - (1 - min(1, v / 0.92)) ** 1.25) - (v > 0.99 ? 0.03 : 0);
				const x = sin(q) * cos(f), y = sin(q) * sin(f) - 0.05 * sin(q);
				return onHead(Math.atan2(x, cos(q)), Math.asin(max(-1, y)), v > 0.99 ? -0.07 : 0.05);
			}), accent);
			b.add(lump(0.225, 0.09, 0.2, 2.2, 18), tint(accent, "#3a2f3d", 0.1), { y: 0.545, z: 0.02 }, TORSO);
			b.add(lump(0.13, 0.12, 0.05, 2.2, 14), accent, { x: 0.06, y: 0.42, z: 0.145, rx: -0.12, rz: 0.2 }, TORSO);
			break;
	}
	if (style === 5) b.ball(0.03, tint(skin, "#ffffff", 0.35), { ...onHead(0.5, 0.95, -0.018), sz: 0.6 }, SKULL, 8);
}

/** Bông tia Claude nhỏ xíu cho thẻ và áo: bốn thanh bắt chéo. */
const spark = (b: Parts, r: number, color: THREE.ColorRepresentation, at: At, bone: number) => {
	for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(r * 0.26, r * (i % 2 ? 1.7 : 2), 0.008).rotateZ(i * PI / 4), color, at, bone);
};
/** Vạt áo xẻ tà: tấm mỏng có hai mặt, cong theo hông, gốc ở giữa hông; `s` là 1 cho vạt trước, -1 cho vạt sau. */
const flap = (s: number, long: number, wide: number) => sheet(20, 5, (u, v) => {
	const th = u * 2 * PI, x = mix(wide, wide + 0.035, v) * sin(th), y = mix(0.07, -long, v);
	return { x, y, z: s * (v ? mix(0.17, 0.184, v) : 0.13) * Math.sqrt(1 - (x / 0.29) ** 2) + (v > 0.9 ? 0 : 0.012) * cos(th) };
});

function build(seed: number, small: boolean, given?: string) {
	const r = dice(seed), pick = <T>(list: T[]) => list[Math.floor(r() * list.length)];
	const style = pick(STYLES), skin = pick(SKINS), hair = style === 5 ? pick(HAIRS.slice(0, 8)) : pick(HAIRS), shirt = given ?? pick(SHIRTS);
	// Quần áo Việt bốc bằng xúc xắc riêng, để người cũ giữ nguyên mặt, tóc và màu áo.
	const d = dice(seed + 4321), viet = small ? 1 : d(), old = small ? 0 : Math.floor(r() * 5), kind = viet < 0.2 ? 5 : viet < 0.4 ? 6 : old;
	const worn = pick(PANTS), pants = kind === 5 ? PANTS[2] : kind === 6 && shirt !== SHIRTS[7] ? "#fff1dc" : worn, shoe = pick(SHOES), accent = pick(SHIRTS.filter(c => c !== shirt && c !== hair));
	const skirt = [1, 2, 3, 8, 9].includes(style) && r() < 0.5 && kind < 5, glasses = r() < 0.32, phones = !glasses && ![1, 4, 6, 9, 10].includes(style) && r() < 0.35;
	const scarf = !small && d() < (kind === 5 ? 0.6 : 0.05), hat = !small && !phones && [0, 3, 5, 8].includes(style) && d() < (kind === 5 ? 0.8 : 0.35);
	const badge = small || (!scarf && kind !== 2 && d() < 0.45);
	const main = shirt === SHIRTS[7] && (kind === 2 || kind === 4) ? accent : shirt; // áo kem trên nền trắng thì không thấy gì
	const b = new Parts(), dark = tint(shirt, "#3a2f3d", 0.22), light = "#fff6ea";

	// Đầu và mặt.
	b.add(lump(HEAD.a, HEAD.b, HEAD.c, HEAD.p, 26), skin, { y: HEAD_Y }, SKULL);
	const eye = (at: At): At => ({ ...at, y: at.y! - EYE_Y });
	for (const s of [-1, 1]) {
		if (![3, 8, 10].includes(style)) {
			b.add(lump(0.045, 0.07, 0.06, 2, 10), skin, { x: s * 0.365, y: HEAD_Y - 0.035, z: -0.01 }, SKULL);
			b.add(lump(0.02, 0.04, 0.034, 2, 8), tint(skin, "#d9695a", 0.3), { x: s * 0.397, y: HEAD_Y - 0.035, z: 0.008 }, SKULL);
		}
		b.add(lump(0.047, 0.07, 0.022, 2, 14), "#33242b", eye(onHead(s * 0.37, EYE_EL)), EYES);
		b.add(lump(0.017, 0.02, 0.01, 2, 8), "#ffffff", eye(onHead(s * 0.37 + 0.045, EYE_EL + 0.085, 0.019)), GLINT);
		b.add(lump(0.05, 0.03, 0.006, 2, 12), tint(skin, "#ee7468", 0.3), onHead(s * 0.7, -0.33, 0.001), SKULL);
		b.add(new THREE.CapsuleGeometry(0.0125, 0.06, 3, 6), tint(hair, "#33242b", 0.35), { ...onHead(s * 0.38, 0.2, 0.007), rz: PI / 2 - s * 0.16 }, SKULL);
	}
	b.add(lump(0.026, 0.021, 0.024, 2, 10), tint(skin, "#e0705c", 0.22), onHead(0, -0.2, 0.008), SKULL);
	const m = new THREE.Shape();
	m.moveTo(-0.058, 0.012); m.quadraticCurveTo(0, -0.032, 0.058, 0.012); m.quadraticCurveTo(0, -0.066, -0.058, 0.012);
	b.add(new THREE.ShapeGeometry(m, 8), "#8a3a3a", { rx: MOUTH_AT.rx, z: style === 5 ? 0.036 : 0 }, MOUTH_B);
	buildHair(b, style, hair, accent, skin, hat);
	if (glasses) {
		const frame = pick([C.ink, "#a8553c", "#caa04a"]);
		for (const s of [-1, 1]) {
			b.add(new THREE.TorusGeometry(0.093, 0.0125, 6, 22), frame, onHead(s * 0.37, EYE_EL, 0.034), SKULL);
			b.add(new THREE.CapsuleGeometry(0.01, 0.24, 2, 6), frame, { x: s * 0.352, y: EYE_Y + 0.015, z: 0.13, rx: PI / 2, rz: 0 }, SKULL);
		}
		b.add(new THREE.CapsuleGeometry(0.011, 0.045, 2, 6), frame, { y: EYE_Y + 0.02, z: 0.382, rz: PI / 2 }, SKULL);
	}
	if (phones) {
		b.add(new THREE.TorusGeometry(0.42, 0.026, 8, 26, PI), C.dark, { y: HEAD_Y - 0.02, z: -0.02, sy: 1.2 }, SKULL);
		for (const s of [-1, 1]) {
			b.add(lump(0.055, 0.1, 0.1, 2.6, 14), accent, { x: s * 0.42, y: HEAD_Y - 0.03, z: -0.01 }, SKULL);
			b.add(lump(0.03, 0.115, 0.115, 2.6, 14), C.dark, { x: s * 0.385, y: HEAD_Y - 0.03, z: -0.01 }, SKULL);
		}
	}

	// Thân. Khoanh `band` ôm sát thân để làm sọc, gấu áo.
	const base = kind === 4 ? light : shirt, sleeve = kind === 4 || kind === 2 ? light : shirt, AT = { y: CHEST.y };
	const band = (from: number, to: number, c: THREE.ColorRepresentation, k = 1.025) => b.add(lump(CHEST.a * k, CHEST.b, CHEST.c * k, CHEST.p, 22, CHEST.taper, from, to), c, AT, TORSO);
	b.add(lump(CHEST.a, CHEST.b, CHEST.c, CHEST.p, 22, CHEST.taper), kind === 2 ? light : base, AT, TORSO);
	b.cyl(0.085, 0.095, 0.12, tint(skin, "#b0604a", 0.12), { y: 0.56 }, 12, TORSO);
	if (kind === 1) { // áo có mũ
		b.add(lump(0.2, 0.085, 0.12, 2.3, 16), dark, { y: 0.525, z: -0.115, rx: 0.35 }, TORSO);
		b.add(new THREE.TorusGeometry(0.135, 0.04, 8, 20), dark, { y: 0.525, z: 0.0, rx: PI / 2 + 0.22 }, TORSO);
		b.add(lump(0.135, 0.075, 0.03, 3, 14), dark, { y: 0.12, z: 0.158 }, TORSO);
		for (const s of [-1, 1]) b.pill(0.009, 0.1, light, { x: s * 0.05, y: 0.41, z: 0.165, rx: -0.1 }, TORSO);
	} else if (kind === 2) { // sơ mi, cà vạt
		b.add(lump(0.052, 0.034, 0.03, 2.4, 10), main, { y: 0.475, z: 0.15 }, TORSO);
		b.add(new THREE.CylinderGeometry(0.03, 0.055, 0.26, 4, 1).rotateY(PI / 4).scale(1, 1, 0.35), main, { y: 0.33, z: 0.172, rx: -0.03 }, TORSO);
	} else if (kind === 3) for (const y of [0.95, 1.33, 1.7, 2.08]) band(y, y + 0.17, light); // sọc ngang
	else if (kind === 4) { // gi lê
		b.add(sheet(26, 10, (u, v) => {
			const el = mix(1.02, -1.15, min(1, max(0, (v - 0.06) / 0.88))), open = 0.1 + 0.62 * smooth((el + 0.35) / 1.2);
			return onBlob(CHEST, mix(open, 2 * PI - open, u), el, v < 0.01 || v > 0.99 || u < 0.01 || u > 0.99 ? -0.012 : 0.017);
		}), main, {}, TORSO);
		for (const el of [-0.75, -0.3]) b.ball(0.015, C.mustard, onBlob(CHEST, 0.2, el, 0.018), TORSO, 6);
	}
	if (kind === 2 || kind === 4) for (const s of [-1, 1]) b.box(0.13, 0.05, 0.03, "#ffffff", { x: s * 0.062, y: 0.525, z: 0.112, rz: s * 0.55, rx: -0.35 }, 0.015, TORSO);
	if (kind === 5) { // áo bà ba: hàng cúc giữa, hai túi, vạt ngắn phủ hông
		b.box(0.036, 0.44, 0.012, dark, { y: 0.26, z: 0.168 }, 0.005, TORSO).add(new THREE.TorusGeometry(0.108, 0.018, 6, 18), dark, { y: 0.55, z: 0.008, rx: PI / 2 + 0.25 }, TORSO);
		for (let i = 0; i < 4; i++) b.ball(0.014, light, { y: 0.42 - i * 0.1, z: 0.177, sz: 0.6 }, TORSO, 6);
		for (const s of [-1, 1]) b.box(0.115, 0.1, 0.02, dark, { ...onBlob(CHEST, s * 0.62, -0.38, 0.002) }, 0.012, TORSO);
		b.add(flap(1, 0.17, 0.225), shirt, {}, FRONT).add(flap(-1, 0.17, 0.225), shirt, {}, BACK);
	} else if (kind === 6) { // áo dài cách tân: cổ đứng, cúc chéo, hai vạt tới gối
		b.cyl(0.1, 0.112, 0.085, shirt, { y: 0.565 }, 14, TORSO).cyl(0.102, 0.102, 0.014, light, { y: 0.606 }, 14, TORSO);
		for (let i = 0; i < 4; i++) b.ball(0.015, C.mustard, onBlob(CHEST, -0.2 - i * 0.24, 0.98 - i * 0.17, 0.004), TORSO, 6);
		b.add(flap(1, 0.43, 0.185), shirt, {}, FRONT).add(flap(-1, 0.43, 0.185), shirt, {}, BACK);
		spark(b, 0.062, shirt === C.clay ? C.cream : C.clay, { y: -0.3, z: 0.196 }, FRONT);
	} else if (kind !== 2 && kind !== 4) band(2.42, 2.6, dark, 1.03);
	// Dây thẻ hay khăn rằn treo ở cổ, tự đung đưa.
	const hang = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation, at: At) => b.add(g, c, { ...at, y: at.y! - COLLAR.y, z: at.z! - COLLAR.z }, HANG);
	if (badge) {
		for (const s of [-1, 1]) hang(new THREE.BoxGeometry(0.02, 0.3, 0.01), small ? C.cream : C.clay, { x: s * 0.058, y: 0.38, z: 0.168, rz: -s * 0.36, rx: -0.1 });
		b.box(0.13, 0.16, 0.018, "#ffffff", { y: 0.185 - COLLAR.y, z: 0.188 - COLLAR.z }, 0.015, HANG).box(0.07, 0.014, 0.004, C.steel, { y: 0.125 - COLLAR.y, z: 0.198 - COLLAR.z }, 0.002, HANG);
		spark(b, 0.042, C.clay, { y: 0.2 - COLLAR.y, z: 0.199 - COLLAR.z }, HANG);
	}
	if (scarf) {
		for (let i = 0; i < 12; i++) b.add(new THREE.TorusGeometry(0.128, 0.046, 6, 3, PI / 6).rotateZ(i * PI / 6), i % 2 ? C.ink : C.cream, { y: 0.535, z: 0.006, rx: PI / 2 + 0.2 }, TORSO);
		for (const s of [-1, 1]) for (let i = 0; i < 12; i++) hang(new THREE.BoxGeometry(0.04, 0.045, 0.024), (i + (i >> 1)) % 2 ? C.ink : C.cream, { x: s * 0.07 + (i % 2 - 0.5) * 0.04, y: 0.46 - (i >> 1) * 0.045, z: 0.18 });
	}
	if (hat) { // nón lá: gốc ở chóp
		b.add(new THREE.ConeGeometry(0.56, 0.38, 26), STRAW, { y: -0.19 }, HAT);
		for (const y of [0.1, 0.2, 0.29, 0.375]) b.add(new THREE.TorusGeometry(0.56 * y / 0.38, 0.007, 4, 26), STRAW_DARK, { y: -y, rx: PI / 2 }, HAT);
		b.add(new THREE.TorusGeometry(0.385, 0.011, 5, 16, PI), C.rose, { y: HEAD_Y + 0.02, z: 0.05, rz: PI, sy: 0.96 }, SKULL);
	}

	// Hông, tay, chân. Mỗi khúc dài theo -Y tính từ khớp.
	b.add(lump(0.222, 0.15, 0.172, 2.7, 20), pants, { y: 0.015 }, HIPS);
	if (kind > 4) b.add(lump(0.231, 0.15, 0.179, 2.7, 20, 0, 0, 1.75), shirt, { y: 0.015 }, HIPS); // áo che cạp quần ở chỗ xẻ tà
	const bare = kind === 0 || kind === 3, shin = skirt ? tint(skin, "#ffffff", 0.06) : pants;
	for (const [arm, leg, foot, s] of [[ARM_L, LEG_L, FOOT_L, 1], [ARM_R, LEG_R, FOOT_R, -1]]) {
		b.pill(bare ? 0.066 : 0.078, UPPER, bare ? skin : sleeve, { y: -UPPER / 2 }, arm);
		if (bare) b.cyl(0.082, 0.096, 0.2, shirt, { y: -0.09 }, 14, arm).ball(0.0825, shirt, {}, arm, 12);
		b.cyl(bare ? 0.064 : 0.078, bare ? 0.054 : 0.07, LOWER - 0.04, bare ? skin : sleeve, { y: -LOWER / 2 + 0.02 }, 12, arm + 1);
		if (!bare) b.cyl(0.078, 0.078, 0.05, kind === 1 || kind > 4 ? dark : "#ffffff", { y: -LOWER + 0.07 }, 12, arm + 1);
		b.add(lump(0.068, 0.082, 0.06, 2.2, 12), skin, { y: -LOWER }, arm + 1);
		b.add(lump(0.024, 0.042, 0.026, 2, 8), skin, { x: -s * 0.055, y: -LOWER + 0.015, z: 0.035, rz: -s * 0.5 }, arm + 1);
		if (skirt) b.add(lump(0.125, 0.19, 0.13, 3, 14, -0.1), pants, { y: -0.13 }, leg).pill(0.075, THIGH - 0.06, shin, { y: -THIGH / 2 - 0.03 }, leg);
		else b.pill(0.1, THIGH, pants, { y: -THIGH / 2, sz: 1.04 }, leg);
		b.cyl(skirt ? 0.073 : 0.096, skirt ? 0.06 : 0.088, SHIN - 0.02, shin, { y: -SHIN / 2 }, 14, leg + 1);
		if (skirt) b.cyl(0.066, 0.066, 0.1, light, { y: -SHIN + 0.04 }, 12, leg + 1);
		b.add(lump(0.088, 0.068, 0.145, 2.5, 14), shoe, { y: -0.008, z: 0.045 }, foot);
		b.add(lump(0.093, 0.022, 0.152, 2.8, 14), tint(shoe, shoe === SHOES[0] ? "#d97757" : "#fff3e2", 0.75), { y: -0.055, z: 0.046 }, foot);
	}
	if (skirt) b.add(new THREE.LatheGeometry([[0.2, 0.06], [0.225, 0], [0.25, -0.12], [0.285, -0.265], [0.27, -0.275], [0.2, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 26), pants, { sz: 0.92 }, SKIRT);
	return { geometry: b.geometry(), shirt, tail: style === 2, mane: style === 8, hem: skirt, slit: kind > 4, neck: badge || scarf, hat, /** Bán kính đầu kể cả tóc, để tay đặt lên đúng mặt ngoài. */ bulk: style === 4 || hat ? 0.5 : style === 7 || style === 10 ? 0.46 : 0.43 };
}

// ───────── Đồ cầm tay ─────────

const lines = (b: Parts, w: number, z: number, x = 0) => { for (let i = 0; i < 5; i++) b.box(i === 4 ? w * 0.5 : w, 0.012, 0.004, i ? "#b9ada3" : C.clay, { x: x - (i === 4 ? w * 0.25 : 0), y: 0.1 - i * 0.045, z }, 0.001); };
const PROPS: (() => Parts)[] = [
	() => new Parts().add(new THREE.CylinderGeometry(0.068, 0.06, 0.14, 16, 1, true), C.cream).cyl(0.06, 0.058, 0.02, C.cream, { y: -0.062 }).cyl(0.062, 0.062, 0.006, "#6b4030", { y: 0.045 })
		.add(new THREE.TorusGeometry(0.067, 0.009, 6, 18), C.cream, { y: 0.068, rx: PI / 2 }).cyl(0.0695, 0.0655, 0.035, C.clay, { y: -0.005 }).add(new THREE.TorusGeometry(0.038, 0.012, 6, 12), C.cream, { x: -0.075, y: 0 }),
	() => { const b = new Parts().box(0.28, 0.36, 0.014, "#ffffff", {}, 0.005).box(0.27, 0.35, 0.012, "#efe6da", { x: 0.012, y: -0.008, z: -0.008, rz: 0.03 }, 0.005); lines(b, 0.2, 0.008); lines(b, 0.2, -0.015); return b; },
	() => {
		const b = new Parts();
		for (const s of [-1, 1]) {
			b.box(0.2, 0.28, 0.016, C.teal, { x: s * 0.095, z: -0.012 - 0.018, ry: -s * 0.3 }, 0.006).box(0.185, 0.26, 0.03, "#fffaf0", { x: s * 0.093, z: -0.006, ry: -s * 0.3 }, 0.008);
			b.box(0.1, 0.03, 0.006, C.mustard, { x: s * 0.095, y: 0.07, z: -0.04, ry: -s * 0.3 }, 0.002);
		}
		return b;
	},
	() => new Parts().box(0.1, 0.19, 0.022, C.dark, {}, 0.02).box(0.086, 0.165, 0.004, "#9fd8ee", { z: 0.011 }, 0.002),
	() => new Parts().box(0.5, 0.32, 0.36, "#d2a06d", {}, 0.02).box(0.51, 0.03, 0.37, "#b98753", { y: 0.15 }, 0.01).box(0.42, 0.02, 0.28, "#7a5639", { y: 0.161 }, 0.005)
		.box(0.08, 0.3, 0.365, "#ecd2a4", {}, 0.01).box(0.1, 0.2, 0.05, C.teal, { x: -0.13, y: 0.22, rz: 0.15 }, 0.01).ball(0.09, C.leaf, { x: 0.12, y: 0.29 }, undefined, 10).ball(0.07, C.leafDark, { x: 0.18, y: 0.24, z: 0.05 }, undefined, 10)
		.cyl(0.06, 0.05, 0.1, C.clay, { x: 0.13, y: 0.19 }, 12),
];
const shared: THREE.BufferGeometry[] = [];
const prop = (i: number) => (shared[i] ??= PROPS[i]().geometry());

// ───────── Động tác ─────────

// Mỗi tay 7 số: x (ra ngoài), y, z, bám đầu, bám thế giới (cao độ thật, để chạm mặt bàn), khuỷu ra ngoài, khuỷu ra trước.
const L = 0, R = 7;
const [HY, HZ, HPITCH, HYAW, HROLL, LEAN, TWIST, ROLL, NOD, LOOK, TILT, EYE, TALK, LIFT, KNEE, SIP, PAGE, FL, FLy, FLz, FLp, FR, FRy, FRz, FRp, MUG, PAPER, BOOK, PHONE, BOX, LONG, COUNT] = Array.from({ length: 32 }, (_, i) => i + 14);
type Nums = Float32Array;
interface Ctx { a: Actor; t: number; g: number; sit: number; hip: number; scale: number; small: boolean; phase: number; odd: boolean; amount: number; gait: number }
const BODY = 0, HEADS = 1, WORLD = 2;

function hand(T: Nums, i: number, space: number, x: number, y: number, z: number, out = 0.45, fwd = -0.4) {
	T[i] = x; T[i + 1] = y; T[i + 2] = z; T[i + 3] = space === HEADS ? 1 : 0; T[i + 4] = space === WORLD ? 1 : 0; T[i + 5] = out; T[i + 6] = fwd;
}
/** Bộ số gốc: đứng (hoặc ngồi) yên, tay buông (hoặc đặt trên đùi). */
function neutral(T: Nums, c: Ctx) {
	T.fill(0);
	T[EYE] = 1; T[KNEE] = 0.12;
	const k = c.sit;
	for (const i of [L, R]) hand(T, i, BODY, mix(0.3, 0.15, k), mix(-0.13, 0.075, k), mix(0.04, 0.27, k), mix(0.35, 0.6, k));
	T[FL] = T[FR] = mix(0.11, 0.125, k);
	T[FLy] = T[FRy] = mix(ANKLE, c.small ? c.hip - 0.44 : ANKLE, k);
	T[FLz] = T[FRz] = mix(0, c.small ? 0.4 : 0.42, k);
}
const each = (t: number, period: number, len: number) => frac(t / period) * period < len;
const wander = (O: Nums, c: Ctx, w: number, k: number) => {
	O[LOOK] += w * k * (sin(c.t * 0.5) * 0.6 + sin(c.t * 0.27 + 1) * 0.5);
	O[NOD] += w * k * 0.25 * sin(c.t * 0.37 + 2);
};
const breathe = (O: Nums, c: Ctx, w: number, speed = 1.7, k = 1) => { const s = sin(c.t * speed) * w * k; O[LEAN] += s * 0.012; O[L + 1] += s * 0.008; O[R + 1] += s * 0.008; };
const talk = (c: Ctx) => max(0, sin(c.t * 11) * 0.5 + sin(c.t * 7.3) * 0.5) * 0.9;
/** Đến lượt mình nói: hai người ở cặp ghế a/b thay nhau. */
const myTurn = (c: Ctx) => c.a.spot?.kind === "chat" ? (Math.floor(c.g / 3.4) % 2 === 0) === c.a.spot.id.endsWith("a") : each(c.t, 8, 5);

type Step = (N: Nums, c: Ctx, w: number) => void;
const none: Step = () => {};
/** [đích trôi tới, dao động nhanh cộng thêm theo độ đậm w]. */
const POSES: Record<Pose, [Step, Step]> = {
	stand: [none, (O, c, w) => { breathe(O, c, w); wander(O, c, w, 0.35); O[HROLL] += w * 0.03 * sin(c.t * 0.6); }],
	rest: [(T) => { T[LEAN] = -0.06; }, (O, c, w) => { breathe(O, c, w); wander(O, c, w, 0.45); }],
	walk: [
		(T, c) => {
			T[LEAN] = 0.07; T[HY] = -0.05; T[FL] = T[FR] = 0.09;
			// Vừa pha xong: cầm cốc về bàn.
			if (c.a.plan?.pose === "drink" && !c.a.carry && c.a.role === "worker") { hand(T, R, BODY, 0.17, 0.14, 0.31); T[MUG] = 1; }
		},
		(O, c, w) => {
			const u = c.gait, k = w * c.amount, swing = cos(u * 2 * PI);
			O[HY] -= k * 0.022 * cos(u * 4 * PI);
			O[HYAW] -= k * 0.16 * swing; O[TWIST] += k * 0.3 * swing; O[LOOK] -= k * 0.14 * swing;
			O[HROLL] += k * 0.035 * sin(u * 2 * PI); O[ROLL] -= k * 0.05 * sin(u * 2 * PI);
			const l = k * (1 - O[BOX]), r = l * (1 - O[MUG]);
			O[L + 2] -= l * 0.25 * swing; O[R + 2] += r * 0.25 * swing;
			O[L + 1] += l * (0.06 + 0.05 * abs(swing)); O[R + 1] += r * (0.06 + 0.05 * abs(swing));
		},
	],
	think: [
		(T, c) => {
			const up = each(c.t, 6.5, 2.4);
			T[LEAN] = 0.17; T[ROLL] = 0.05;
			hand(T, R, HEADS, 0.055, -0.035, 0.27, 0.25, 0.5); hand(T, L, WORLD, 0.06, 0.9, 0.47, 0.9, 0);
			T[NOD] = up ? -0.22 : 0.06; T[LOOK] = up ? 0.32 : -0.05; T[TILT] = up ? 0.12 : -0.08;
		},
		(O, c, w) => { breathe(O, c, w); O[TILT] += w * 0.03 * sin(c.t * 1.1); },
	],
	flip: [
		(T, c) => {
			const y = c.sit > 0.5 ? 0.3 : 0.18, turn = frac(c.t / 2.8) < 0.24;
			hand(T, L, BODY, 0.15, y, 0.34, 0.6); hand(T, R, BODY, turn ? 0.04 : 0.15, y + (turn ? 0.24 : 0), turn ? 0.3 : 0.34, 0.6);
			T[PAPER] = 1; T[NOD] = 0.2; T[LEAN] = 0.02;
		},
		(O, c, w) => { breathe(O, c, w); const u = frac(c.t / 2.8); O[PAGE] = max(O[PAGE], u < 0.3 && w > 0.5 ? u / 0.3 : 0); O[LOOK] += w * 0.12 * sin(c.t * 2.2); },
	],
	shelf: [
		(T, c) => {
			const read = each(c.t, 7, 3.6);
			hand(T, R, BODY, 0.13, 0.19, 0.32, 0.6); T[BOOK] = 1;
			if (read) { hand(T, L, BODY, 0.13, 0.19, 0.32, 0.6); T[NOD] = 0.32; }
			else { hand(T, L, BODY, 0.38, 1.0, 0.36, 0.6, -0.2); T[LONG] = 0.25; T[NOD] = -0.28; T[LOOK] = 0.2; T[FLp] = T[FRp] = 0.3; T[HY] = 0.03; T[LEAN] = 0.05; }
		},
		(O, c, w) => { breathe(O, c, w); O[L] += w * O[NOD] * -0.12 * sin(c.t * 2.4); O[LOOK] += w * 0.1 * sin(c.t * 1.6); },
	],
	type: [
		(T) => { T[LEAN] = 0.1; T[NOD] = 0.06; hand(T, L, WORLD, 0.12, 0.915, 0.5, 0.75); hand(T, R, WORLD, 0.12, 0.915, 0.5, 0.75); },
		(O, c, w) => {
			// Gõ từng tràng rồi ngừng một nhịp nhìn lại.
			const go = w * (0.25 + 0.75 * smooth(sin(c.t * 0.9) * 3 + 2)), l = sin(c.t * 21), r = sin(c.t * 21 + 2.6 + 0.8 * sin(c.t * 3));
			O[L + 1] += go * 0.032 * max(0, l); O[R + 1] += go * 0.032 * max(0, r);
			O[L] += go * 0.03 * sin(c.t * 5.1); O[R] += go * 0.03 * sin(c.t * 6.3 + 1);
			O[NOD] += go * 0.018 * sin(c.t * 10.5); O[ROLL] += go * 0.012 * sin(c.t * 5.2); O[LOOK] += w * 0.13 * sin(c.t * 0.8);
			breathe(O, c, w);
		},
	],
	watch: [
		(T) => { T[LEAN] = -0.17; T[NOD] = 0.1; hand(T, L, BODY, -0.1, 0.19, 0.235, 1.1, 0.25); hand(T, R, BODY, -0.12, 0.27, 0.225, 1.1, 0.25); },
		(O, c, w) => { breathe(O, c, w, 1.7, 1.6); O[NOD] += w * 0.13 * max(0, sin(c.t * 5)) * smooth(sin(c.t * 1.1) * 4 - 1); O[LOOK] += w * 0.1 * sin(c.t * 0.6); O[FRp] -= w * 0.25 * max(0, sin(c.t * 5)); },
	],
	globe: [
		(T) => { T[LEAN] = 0.13; hand(T, R, WORLD, 0.31, 0.9, 0.5, 0.6); hand(T, L, WORLD, 0.1, 0.9, 0.46, 0.85); },
		(O, c, w) => {
			breathe(O, c, w);
			O[R] += w * 0.045 * sin(c.t * 1.9) * sin(c.t * 0.7); O[R + 2] += w * 0.035 * sin(c.t * 2.6);
			O[LOOK] += w * 0.24 * sin(c.t * 1.25); O[NOD] += w * 0.09 * sin(c.t * 0.83);
		},
	],
	phone: [
		(T) => { hand(T, L, HEADS, 0.4, 0.2, 0.1, 0.7, 0.1); hand(T, R, BODY, 0.24, 0.3, 0.31, 0.7); T[PHONE] = 1; T[TILT] = 0.1; T[LEAN] = -0.03; },
		(O, c, w) => {
			breathe(O, c, w);
			O[R] += w * 0.09 * sin(c.t * 2.7); O[R + 1] += w * 0.08 * sin(c.t * 3.9); O[R + 2] += w * 0.03 * sin(c.t * 2);
			O[TALK] += w * talk(c); O[NOD] += w * 0.07 * sin(c.t * 3.1); O[LOOK] += w * 0.18 * sin(c.t * 0.9);
		},
	],
	raise: [
		(T) => { hand(T, L, BODY, 0.42, 1.5, 0.08, 0.8, -0.3); hand(T, R, BODY, 0.27, 0.05, 0.06, 1.3, -0.5); T[LONG] = 0.75; T[NOD] = -0.18; T[ROLL] = -0.07; T[TILT] = 0.04; T[TALK] = 0.75; },
		(O, c, w) => {
			// Vẫy tay liên tục; cứ một nhịp lại nhún rồi nhảy hai cái.
			const wave = sin(c.t * 11), u = frac(c.t / 1.7) * 1.7, hop = u < 0.8 ? abs(sin(u / 0.4 * PI)) : 0, dip = u < 0.8 ? 0.05 * cos(u / 0.4 * PI) ** 4 : 0;
			O[L] += w * 0.14 * wave; O[L + 1] -= w * 0.03 * abs(wave); O[ROLL] -= w * 0.03 * wave;
			O[LIFT] += w * 0.13 * hop; O[HY] -= w * dip; O[FLp] += w * 0.5 * hop; O[FRp] += w * 0.5 * hop;
			O[R + 1] += w * 0.03 * hop; O[TILT] += w * 0.05 * sin(c.t * 5.5);
		},
	],
	panic: [
		(T) => { T[LEAN] = 0.12; T[NOD] = 0.06; T[TALK] = 1; T[LONG] = 0.3; hand(T, L, HEADS, 0.335, 0.49, 0.15, 1, 0.2); hand(T, R, HEADS, 0.335, 0.49, 0.15, 1, 0.2); },
		(O, c, w) => { O[LOOK] += w * 0.2 * sin(c.t * 9.5); O[TWIST] += w * 0.06 * sin(c.t * 4.7); O[LEAN] += w * 0.05 * sin(c.t * 2.1); O[HY] += w * 0.006 * sin(c.t * 38); O[TILT] += w * 0.05 * sin(c.t * 4.1); },
	],
	stretch: [
		(T) => { T[LEAN] = -0.24; T[NOD] = -0.16; T[EYE] = 0; T[TALK] = 0.9; T[LONG] = 0.38; hand(T, L, BODY, 0.36, 1.24, 0, 0.8, -0.3); hand(T, R, BODY, 0.36, 1.24, 0, 0.8, -0.3); T[FLz] += 0.1; T[FRz] += 0.1; },
		(O, c, w) => { O[ROLL] += w * 0.1 * sin(c.t * 1.9); O[L + 1] += w * 0.03 * sin(c.t * 1.9); O[R + 1] -= w * 0.03 * sin(c.t * 1.9); O[L] += w * 0.012 * sin(c.t * 17); O[R] += w * 0.012 * sin(c.t * 17); },
	],
	drink: [
		(T, c) => {
			T[MUG] = 1;
			if (each(c.t, 6, 1.9)) { hand(T, R, HEADS, 0.1, 0.1, 0.435, 0.7, 0); T[SIP] = 1; T[NOD] = -0.16; T[EYE] = 0.1; }
			else hand(T, R, BODY, 0.13, mix(0.14, 0.33, c.sit), 0.32, 0.6);
		},
		(O, c, w) => { breathe(O, c, w); wander(O, c, w * (1 - O[SIP]), 0.4); },
	],
	brew: [
		(T, c) => { T[LEAN] = 0.09; T[NOD] = 0.14; hand(T, R, WORLD, 0.1 * c.scale, 1.22, 0.5, 0.6); hand(T, L, BODY, 0.27, 0.05, 0.06, 1.3, -0.5); },
		(O, c, w) => { breathe(O, c, w); O[R + 2] += w * 0.03 * max(0, sin(c.t * 1.4)) ** 4; O[HROLL] += w * 0.04 * sin(c.t * 1.5); O[LOOK] += w * 0.12 * sin(c.t * 0.8); O[FLp] += w * 0.35 * max(0, sin(c.t * 7)) * 0.4; },
	],
	fill: [
		(T) => { T[LEAN] = 0.12; T[NOD] = 0.2; T[MUG] = 1; hand(T, R, WORLD, 0.08, 1.02, 0.45, 0.6); hand(T, L, WORLD, 0.17, 1.2, 0.47, 0.6); },
		(O, c, w) => { breathe(O, c, w); O[HROLL] += w * 0.03 * sin(c.t * 1.2); O[LOOK] += w * 0.08 * sin(c.t * 0.9); },
	],
	sofa: [
		(T, c) => {
			T[LEAN] = -0.26; T[NOD] = 0.34; T[HZ] = 0.05; T[FLz] += 0.12; T[FRz] += 0.04; T[c.odd ? PHONE : BOOK] = 1;
			const x = c.odd ? 0.06 : 0.14;
			hand(T, L, BODY, x, 0.21, 0.31, 0.7); hand(T, R, BODY, x, 0.21, 0.31, 0.7);
		},
		(O, c, w) => { breathe(O, c, w); O[LOOK] += w * 0.09 * sin(c.t * 1.3); O[FLp] -= w * 0.18 * max(0, sin(c.t * 3)); O[NOD] += w * 0.04 * sin(c.t * 0.5); },
	],
	chat: [
		(T, c) => {
			const me = myTurn(c), y = c.sit > 0.5 ? 0.12 : 0;
			if (me) { hand(T, L, BODY, 0.22, 0.26 + y, 0.3, 0.7); hand(T, R, BODY, 0.25, 0.2 + y, 0.29, 0.7); T[LEAN] = 0.06; }
			else { hand(T, L, BODY, 0.03, 0.05 + y, 0.26, 0.9); hand(T, R, BODY, 0.03, 0.03 + y, 0.27, 0.9); T[TILT] = 0.09; }
			T[SIP] = 0;
		},
		(O, c, w) => {
			breathe(O, c, w);
			// Tay đang giơ lên thì mới múa, buông xuống thì gật gù nghe.
			const me = smooth((O[L] - 0.05) / 0.15);
			O[L + 1] += w * me * 0.09 * sin(c.t * 4.3); O[L] += w * me * 0.05 * sin(c.t * 3.1); O[R + 1] += w * me * 0.08 * sin(c.t * 3.7 + 1.5); O[R] += w * me * 0.05 * sin(c.t * 2.9);
			O[TALK] += w * me * talk(c); O[NOD] += w * (me * 0.06 * sin(c.t * 4.6) + (1 - me) * 0.13 * max(0, sin(c.t * 5.2)) * smooth(sin(c.t * 1.5) * 3)); O[TWIST] += w * me * 0.08 * sin(c.t * 2.1);
			O[HROLL] += w * (1 - c.sit) * 0.03 * sin(c.t * 0.9);
		},
	],
	gaze: [
		(T) => { hand(T, L, BODY, 0.03, 0.02, -0.25, 1.1, -0.5); hand(T, R, BODY, 0.03, -0.03, -0.25, 1.1, -0.5); T[NOD] = -0.12; T[LEAN] = -0.03; },
		(O, c, w) => { breathe(O, c, w); const s = max(0, sin(c.t * 0.9)) ** 2; O[FLp] += w * 0.35 * s; O[FRp] += w * 0.35 * s; O[HY] += w * 0.045 * s; wander(O, c, w, 0.4); },
	],
	pet: [
		(T) => {
			T[HY] = -0.42; T[HZ] = -0.06; T[HPITCH] = 0.15; T[LEAN] = 0.38; T[NOD] = -0.22; T[KNEE] = 0.55;
			T[FL] = 0.15; T[FR] = 0.13; T[FLz] = 0.12; T[FRz] = -0.1; T[FRp] = 0.75; T[FLp] = 0.05;
			hand(T, R, WORLD, 0.02, 0.4, 0.62, 0.6); hand(T, L, BODY, 0.2, 0.09, 0.34, 0.9);
		},
		(O, c, w) => { const u = c.t * 2.6; O[R + 2] += w * 0.13 * sin(u); O[R + 1] += w * 0.04 * cos(u); O[LEAN] += w * 0.03 * sin(u); O[TILT] += w * 0.1 * sin(c.t * 1.1); breathe(O, c, w); },
	],
	sleep: [
		(T) => { T[EYE] = 0; T[LEAN] = 0.6; T[NOD] = -0.18; T[LOOK] = 1.48; T[TILT] = 0.33; hand(T, L, WORLD, -0.1, 0.9, 0.7, 1.3, 0.1); hand(T, R, WORLD, -0.05, 0.9, 0.56, 1.3, 0.1); },
		(O, c, w) => { O[LEAN] += w * 0.022 * sin(c.t * 1.25); O[NOD] -= w * 0.012 * sin(c.t * 1.25); },
	],
	nap: [
		(T) => { T[EYE] = 0; T[LEAN] = -0.3; T[NOD] = 0.16; T[TILT] = 0.3; T[TALK] = 0.25; T[HZ] = 0.06; T[FLz] += 0.12; T[FRz] += 0.05; hand(T, L, BODY, 0.0, 0.1, 0.25, 1); hand(T, R, BODY, 0.02, 0.15, 0.245, 1); },
		(O, c, w) => { const s = sin(c.t * 1.25) * w; O[LEAN] += 0.02 * s; O[L + 2] += 0.014 * s; O[R + 2] += 0.014 * s; O[TALK] += 0.12 * s; O[NOD] += 0.03 * s; },
	],
	listen: [
		(T, c) => {
			T[LEAN] = 0.05;
			if (c.sit > 0.5) { hand(T, L, WORLD, 0.04, 0.9, 0.47, 0.9); hand(T, R, WORLD, 0.05, 0.9, 0.45, 0.9); }
			else { hand(T, L, BODY, 0.02, 0.0, 0.25, 0.9); hand(T, R, BODY, 0.02, -0.03, 0.255, 0.9); }
		},
		(O, c, w) => { breathe(O, c, w); O[NOD] += w * 0.15 * max(0, sin(c.t * 5.4)) * smooth(sin(c.t * 1.3) * 3 - 0.6); O[TILT] += w * 0.08 * sin(c.t * 0.6); O[LOOK] += w * 0.2 * sin(c.t * 0.43); },
	],
	pack: [
		(T) => { T[LEAN] = 0.2; T[NOD] = 0.2; hand(T, L, WORLD, 0.17, 0.98, 0.5, 0.7); hand(T, R, WORLD, 0.17, 0.98, 0.5, 0.7); },
		(O, c, w) => {
			const u = c.t * 6.5;
			O[L] += w * 0.09 * cos(u); O[L + 1] += w * 0.06 * sin(u); O[R] -= w * 0.09 * cos(u + 1.2); O[R + 1] += w * 0.06 * sin(u + 1.2);
			O[LOOK] += w * 0.3 * sin(c.t * 3); O[TWIST] += w * 0.12 * sin(c.t * 3);
		},
	],
	puzzled: [
		(T) => { T[LONG] = 0.35; hand(T, L, HEADS, 0.3, 0.55, 0.17, 1, 0.1); hand(T, R, WORLD, 0.12, 0.9, 0.46, 0.8); T[TILT] = -0.24; T[NOD] = -0.05; T[LEAN] = 0.04; },
		(O, c, w) => { const s = smooth(sin(c.t * 1.2) * 4 + 1.5); O[L] += w * s * 0.035 * sin(c.t * 15); O[L + 2] += w * s * 0.02 * cos(c.t * 15); O[LOOK] += w * 0.2 * sin(c.t * 0.8); breathe(O, c, w); },
	],
};
const NAMES = Object.keys(POSES) as Pose[];

// ───────── Dựng xương ─────────

// Lambert riêng cho người, để không phải đổi chương trình tô qua lại giữa lưới có xương và không xương.
const FLESH = PAINT.clone();
/** Vật liệu đổ bóng riêng cho lưới có xương, cùng lý do. */
export const FLESH_SHADOW = new THREE.MeshDepthMaterial();
const X = new THREE.Vector3(1, 0, 0), IDENTITY = new THREE.Matrix4();
const E = new THREE.Euler(0, 0, 0, "YXZ"), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
const shoulder = new THREE.Vector3(), goal = new THREE.Vector3(), tmp = new THREE.Vector3(), pole = new THREE.Vector3(), axis = new THREE.Vector3(), elbow = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();

/** Xoay khúc xương để -Y chạy từ `from` tới `to`, trục Z về phía `front`. */
function aim(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3) {
	by.subVectors(from, to).normalize();
	bx.crossVectors(by, front);
	if (bx.lengthSq() < 1e-6) bx.crossVectors(by, X);
	bx.normalize();
	bz.crossVectors(bx, by);
	bone.position.copy(from);
	bone.quaternion.setFromRotationMatrix(M.makeBasis(bx, by, bz));
}
/** IK hai khúc: khớp giữa luôn gập về phía `pole`; `face` là 1 (đầu gối) hay -1 (khuỷu tay) để mặt trước khúc xương quay đúng hướng. Trả `to` về trong tầm với. */
function limb(a: THREE.Bone, b: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, face: number) {
	axis.subVectors(to, from);
	const far = axis.length() || 1e-4, d = min(max(far, 0.16), (l1 + l2) * 0.998);
	axis.divideScalar(far);
	to.copy(from).addScaledVector(axis, d);
	pole.addScaledVector(axis, -pole.dot(axis)).normalize();
	const along = (d * d + l1 * l1 - l2 * l2) / (2 * d), side = Math.sqrt(max(0, l1 * l1 - along * along));
	elbow.copy(from).addScaledVector(axis, along).addScaledVector(pole, side);
	pole.multiplyScalar(face);
	aim(a, from, elbow, pole);
	aim(b, elbow, to, pole);
}

export function makePerson(seed: number, small: boolean, given?: string): PersonView {
	const { geometry, shirt, tail, mane, hem, slit, neck, hat, bulk } = build(seed, small, given);
	const root = new THREE.Group(), bones = Array.from({ length: BONES }, () => new THREE.Bone());
	const mesh = new THREE.SkinnedMesh(release(geometry), FLESH), skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
	const scale = small ? SMALL : 1, r = dice(seed + 77);
	root.scale.setScalar(scale);
	root.add(mesh);
	mesh.add(...bones);
	mesh.bind(skeleton, IDENTITY);
	mesh.frustumCulled = false;
	mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.5); // có sẵn thì Three không tính lại từ các đỉnh đã bỏ khỏi RAM
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.customDepthMaterial = FLESH_SHADOW;
	const held: (THREE.Mesh | undefined)[] = [], c: Ctx = { a: null!, t: 0, g: 0, sit: 0, hip: HIP, scale, small, phase: r() * 40, odd: r() < 0.5, amount: 0, gait: 0 };
	const T = new Float32Array(COUNT), mid = new Float32Array(COUNT), cur = new Float32Array(COUNT), O = new Float32Array(COUNT), weight = new Float32Array(NAMES.length);
	const [hips, torso, skull, eyes, mouth] = bones, palms = [new THREE.Vector3(), new THREE.Vector3()], bends = [new THREE.Vector3(), new THREE.Vector3()];
	// Thân theo sau vị trí của bộ não bằng lò xo: đi, dừng, vào cua đều có đà. Bàn chân đặt xuống đâu thì đứng yên ở đó cho tới bước sau.
	const px = new Spring(), pz = new Spring(), yaw = new Swivel(), low = new Spring(), hipY = new Spring();
	const feet = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, fx: 0, fz: 0, fyaw: 0, k: -1, time: 0.24, pitch: 0, rise: 0 }));
	const hung = Array.from({ length: BONES }, () => new Dangle());
	const lean = [0, 0];
	let moving = false, seat = 0.44, cy = 1, sy = 0;
	let fresh = true, blinkAt = 1 + r() * 3, blink = 0, page: THREE.Mesh | undefined;

	/** Đồ cầm tay chỉ tạo khi dùng tới; co về 0 thì ẩn hẳn. */
	const show = (i: number, k: number): THREE.Mesh | null => {
		let m = held[i];
		if (k < 0.02) { if (m) m.visible = false; return null; }
		if (!m) { m = held[i] = new THREE.Mesh(prop(i), PAINT); m.castShadow = i === 4; root.add(m); }
		m.visible = true;
		m.scale.setScalar(min(1, k));
		return m;
	};

	const localX = (x: number, z: number) => (cy * (x - px.x) - sy * (z - pz.x)) / scale, localZ = (x: number, z: number) => (sy * (x - px.x) + cy * (z - pz.x)) / scale;

	/** Bước chân: đang đi thì theo nhịp quãng đường, đứng thì chỉ bước khi chân lệch khỏi chỗ đứng. */
	function tread(dt: number, dist: number, speed: number) {
		const long = STRIDE * scale * (0.45 + 0.55 * min(1, speed / PACE)), beat = moving ? dist / long : 0, dx = px.v / (speed || 1), dz = pz.v / (speed || 1);
		c.gait += beat;
		for (let n = 0; n < 2; n++) {
			const s = n ? -1 : 1, f = n ? FR : FL, foot = feet[n], p = frac(c.gait + n * 0.5), air = moving && p >= 0.5;
			const lx = s * O[f] * scale, lz = O[f + 2] * scale, hx = px.x + cy * lx + sy * lz, hz = pz.x - sy * lx + cy * lz, hy = yaw.x + s * (0.12 + O[KNEE] * 0.5);
			// Chân nhấc khỏi sàn (nhảy, ghế cao hơn chân thực tập sinh) thì đi theo người.
			if (fresh || O[LIFT] > 0.03 || O[f + 1] > ANKLE + 0.06) { foot.x = hx; foot.z = hz; foot.yaw = hy; foot.k = -1; foot.pitch = foot.rise = 0; continue; }
			const off = Math.hypot(hx - foot.x, hz - foot.z), twist = abs(wrap(hy - foot.yaw));
			let began = false;
			// Bị bỏ lại quá xa (vừa đứng dậy đã đi) thì bước ngay, không đợi nhịp.
			const behind = off > (moving ? 0.44 : 0.3) * scale;
			if (foot.k < 0 && (air || behind || (!moving && feet[1 - n].k < 0 && (off > 0.06 * scale || twist > 0.4)))) {
				foot.k = air ? min(0.9, (p - 0.5) * 2) : 0; foot.time = air ? 9 : max(0.13, 0.25 - off * 0.2); foot.fx = foot.x; foot.fz = foot.z; foot.fyaw = foot.yaw; began = true;
			}
			let pitch = 0;
			if (foot.k >= 0) {
				if (!air) foot.time = min(foot.time, 0.24);
				if (!began || !air) foot.k += max(air ? beat * 2 : 0, dt / foot.time);
				const k = min(1, foot.k), e = smooth(k), left = (1 - k) * (foot.time < 1 ? foot.time : long / 2 / max(0.4, speed)), ahead = moving ? long / 4 : 0;
				foot.x = mix(foot.fx, hx + px.v * left + dx * ahead, e); foot.z = mix(foot.fz, hz + pz.v * left + dz * ahead, e);
				foot.yaw = foot.fyaw + wrap(hy - foot.fyaw) * e;
				foot.rise = (moving ? 0.13 : min(0.07, 0.03 + off * 0.2)) * sin(PI * k);
				pitch = moving ? mix(0.75, -0.3, smooth(k * 1.15)) : 0.2 * sin(PI * k);
				if (k === 1) { foot.k = -1; foot.rise = 0; }
			} else if (moving) pitch = p < 0.12 ? -0.3 * (1 - p / 0.12) : 0.75 * smooth((p - 0.33) / 0.17);
			foot.pitch += (pitch - foot.pitch) * (1 - exp(-32 * dt));
		}
	}

	/** Treo một vật vào `at`: đầu mút rũ theo `rest` (đã ở `goal`), trễ theo lò xo, góc trước sau bị chặn trong [lo, hi] theo khung `body` nên không lọt vào thân. */
	function hangs(i: number, len: number, w: number, damp: number, body: THREE.Quaternion, lo: number, hi: number, dt: number) {
		const d = hung[i], bone = bones[i];
		goal.normalize().multiplyScalar(len).add(shoulder).multiplyScalar(scale);
		const gx = px.x + cy * goal.x + sy * goal.z, gz = pz.x - sy * goal.x + cy * goal.z;
		if (fresh) d.set(gx, goal.y, gz); else d.to(gx, goal.y, gz, w, damp, dt);
		tmp.set(localX(d.x.x, d.z.x), d.y.x / scale, localZ(d.x.x, d.z.x)).sub(shoulder).applyQuaternion(Q.copy(body).invert()).normalize();
		const side = min(0.5, max(-0.5, tmp.x)), ang = min(hi, max(lo, Math.atan2(tmp.z, -tmp.y))), flat = Math.sqrt(1 - side * side);
		goal.set(side, -flat * cos(ang), flat * sin(ang)).applyQuaternion(body).multiplyScalar(len).add(shoulder);
		aim(bone, shoulder, goal, pole.set(0, 0, 1).applyQuaternion(body));
	}
	/** Hướng rũ: `k` phần theo trọng lực, còn lại theo khung `body` (nghiêng ra sau `back`). */
	const down = (body: THREE.Quaternion, k: number, back = 0) => { goal.set(0, -1, back).applyQuaternion(body).multiplyScalar(1 - k); goal.y -= k; };
	function sway(dt: number) {
		if (tail) {
			shoulder.set(0, HEAD_Y + 0.17, -0.42).applyQuaternion(skull.quaternion).add(skull.position);
			down(skull.quaternion, 0.6, -0.15);
			hangs(TAIL, 0.35, 10, 0.3, skull.quaternion, -1.3, -0.04, dt);
			shoulder.copy(goal);
			down(bones[TAIL].quaternion, 0.4);
			hangs(TIP, 0.16, 13, 0.25, bones[TAIL].quaternion, -0.7, 0.5, dt);
		}
		if (mane) {
			shoulder.set(0, HEAD_Y - 0.09, -0.235).applyQuaternion(skull.quaternion).add(skull.position);
			down(skull.quaternion, 0.75, -0.1);
			// Mặt lưng ở z = -0.17: gốc tóc nhích tới trước thì tóc xòe ra sau cho khỏi lọt vào lưng.
			tmp.subVectors(shoulder, torso.position).applyQuaternion(Q.copy(torso.quaternion).invert());
			hangs(TAIL, 0.35, 10, 0.4, torso.quaternion, -1, Math.asin(max(-0.8, min(0.1, (-0.225 - tmp.z) / 0.35))), dt);
		}
		if (hem) {
			shoulder.copy(hips.position);
			down(hips.quaternion, 0.5);
			hangs(SKIRT, 0.27, 13, 0.35, hips.quaternion, -0.28, 0.28, dt);
		}
		if (slit) {
			// Đùi đẩy vạt áo: vạt trước nằm trước đùi, vạt sau nằm sau đùi; ngồi thì vạt trước trải trên đùi.
			let fore = -1, aft = 1.6;
			for (const leg of [LEG_L, LEG_R]) {
				tmp.subVectors(bones[leg + 1].position, bones[leg].position).applyQuaternion(Q.copy(hips.quaternion).invert());
				const g = Math.atan2(tmp.z, -tmp.y);
				fore = max(fore, g); aft = min(aft, g);
			}
			shoulder.copy(hips.position);
			down(hips.quaternion, 0.8);
			hangs(FRONT, 0.42, 9, 0.3, hips.quaternion, max(-0.05, fore - 0.06), 1.7, dt);
			shoulder.copy(hips.position);
			down(hips.quaternion, 0.8);
			hangs(BACK, 0.42, 9, 0.3, hips.quaternion, -1.1, mix(min(0.05, aft + 0.06), 0, c.sit), dt);
			bones[BACK].scale.y = mix(1, 0.25, c.sit);
		}
		if (neck) {
			shoulder.set(0, COLLAR.y, COLLAR.z).applyQuaternion(torso.quaternion).add(torso.position);
			down(torso.quaternion, 0.9);
			hangs(HANG, 0.31, 10, 0.2, torso.quaternion, 0, 0.75, dt);
		}
		if (hat) {
			// Nón ngả ra sau cho thấy mặt, gục đầu thì nón vẫn hướng lên trời.
			shoulder.set(0, HEAD_Y, 0).applyQuaternion(skull.quaternion).add(skull.position);
			goal.set(0, 1, -0.24).applyQuaternion(skull.quaternion);
			goal.y += 0.25 + 1.6 * max(0, 0.85 - goal.y);
			goal.normalize().multiplyScalar(0.555).add(shoulder).multiplyScalar(scale);
			const d = hung[HAT], gx = px.x + cy * goal.x + sy * goal.z, gz = pz.x - sy * goal.x + cy * goal.z;
			if (fresh) d.set(gx, goal.y, gz); else d.to(gx, goal.y, gz, 24, 0.4, dt);
			tmp.set(localX(d.x.x, d.z.x), d.y.x / scale, localZ(d.x.x, d.z.x)).sub(shoulder).normalize().multiplyScalar(0.555).add(shoulder);
			aim(bones[HAT], tmp, shoulder, pole.set(0, 0, 1).applyQuaternion(skull.quaternion));
		}
	}

	function solve(ease: number, dt: number) {
		// Hai bàn chân đang trụ xa nhau thì hông tự hạ xuống cho chân với tới.
		let top = c.hip + O[HY];
		for (let n = 0; n < 2; n++) if (feet[n].k < 0) {
			const s = n ? -1 : 1, x = localX(feet[n].x, feet[n].z) - s * 0.108, z = localZ(feet[n].x, feet[n].z) - O[HZ];
			top = min(top, mix(max(0.62, Math.sqrt(max(0.02, 0.48 - x * x - z * z)) + ANKLE + max(0, 0.14 * sin(feet[n].pitch))), 9, c.sit));
		}
		hips.position.set(0, top + O[LIFT], O[HZ]);
		hips.quaternion.setFromEuler(E.set(O[HPITCH], O[HYAW], O[HROLL]));
		torso.position.set(0, WAIST, 0).applyQuaternion(hips.quaternion).add(hips.position);
		torso.quaternion.copy(hips.quaternion).multiply(Q.setFromEuler(E.set(O[LEAN], O[TWIST], O[ROLL])));
		skull.position.set(0, NECK, 0).applyQuaternion(torso.quaternion).add(torso.position);
		skull.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(O[NOD], O[LOOK], O[TILT])));
		eyes.position.set(0, EYE_Y, 0).applyQuaternion(skull.quaternion).add(skull.position);
		eyes.quaternion.copy(skull.quaternion);
		const lid = min(1, O[EYE]) * (1 - blink), glint = bones[GLINT], skirt = bones[SKIRT];
		eyes.scale.y = max(0.13, lid);
		glint.position.copy(eyes.position); glint.quaternion.copy(eyes.quaternion);
		// Mắt nhắm thì đốm sáng lặn vào trong đầu.
		glint.scale.setScalar(mix(0.8, 1, smooth((lid - 0.3) / 0.3)));
		skirt.scale.y = mix(1, 0.3, min(1, max(c.sit, -O[HY] * 2.4)));
		mouth.position.set(MOUTH_AT.x!, MOUTH_AT.y!, MOUTH_AT.z!).applyQuaternion(skull.quaternion).add(skull.position);
		mouth.quaternion.copy(skull.quaternion);
		const open = min(1, max(0, O[TALK]));
		mouth.scale.set(1 - 0.2 * open, 1 + 1.5 * open, 1);
		const kind = c.a.spot?.kind, desk = (kind === "desk" || kind === "meet") && c.a.mode !== "walk" ? c.sit : 0;
		for (let n = 0; n < 2; n++) {
			const s = n ? -1 : 1, i = n ? R : L, z = O[i + 2], h = O[i + 3], w = O[i + 4];
			let x = O[i] * s, y = O[i + 1];
			if (hat) { // giơ tay thì vòng ra ngoài vành nón, ôm đầu thì nắm lấy vành
				const grip = h * smooth((y - 0.35) / 0.1);
				x += s * (0.4 * smooth((y - 0.6) / 0.5) * smooth((0.3 - z) / 0.1) * (1 - h) + 0.17 * grip); y -= 0.05 * grip;
			}
			goal.set(x, y, z).applyQuaternion(torso.quaternion).add(torso.position).multiplyScalar(1 - h - w);
			goal.addScaledVector(tmp.set(x, y, z).applyQuaternion(skull.quaternion).add(skull.position), h);
			goal.addScaledVector(tmp.set(x, y, z).divideScalar(scale), w);
			// Tay vượt mép bàn thì phải ở trên mặt bàn.
			const over = desk * smooth((goal.z * scale - 0.26) / 0.1);
			goal.y = max(goal.y, mix(goal.y, 0.9 / scale, over));
			// Đẩy tay ra khỏi thân và đầu khi chuyển động tác.
			Q.copy(torso.quaternion).invert();
			tmp.subVectors(goal, torso.position).applyQuaternion(Q);
			const e = Math.hypot(tmp.x / 0.29, tmp.z / 0.225), near = smooth((tmp.y + 0.2) / 0.1) * smooth((0.6 - tmp.y) / 0.1);
			if (e < 1 && near > 0) { const k = mix(1, 1 / max(e, 0.05), near); tmp.x *= k; tmp.z *= k; }
			// Lướt qua gần vai thì vòng ra phía trước, để khuỷu tay không bị quất ngược.
			const ox = tmp.x - s * SHOULDER_X, oy = tmp.y - SHOULDER_Y;
			tmp.z = max(tmp.z, Math.sqrt(max(0, 0.13 - ox * ox - oy * oy)));
			goal.copy(tmp).applyQuaternion(torso.quaternion).add(torso.position);
			bx.set(0, HEAD_Y, 0).applyQuaternion(skull.quaternion).add(skull.position);
			tmp.subVectors(goal, bx);
			const d = tmp.length();
			if (d < bulk) goal.copy(bx).addScaledVector(tmp, bulk / max(d, 0.02));
			shoulder.set(s * SHOULDER_X, SHOULDER_Y, 0).applyQuaternion(torso.quaternion).add(torso.position);
			// Hướng gập khuỷu cũng trôi dần, nên cánh tay không lật đột ngột khi bàn tay đi ngang hướng ấy.
			tmp.subVectors(goal, shoulder).applyQuaternion(Q.copy(torso.quaternion).invert()).normalize();
			pole.set(s * O[i + 5], -0.7, O[i + 6]);
			pole.addScaledVector(tmp, -pole.dot(tmp)).normalize();
			pole.copy(bends[n].lerp(pole, ease)).applyQuaternion(torso.quaternion);
			// Tay giơ cao được dài thêm một chút kiểu hoạt hình, để bàn tay vượt khỏi cái đầu to.
			const long = 1 + O[LONG] * smooth(oy * 2.2), arm = n ? ARM_R : ARM_L;
			limb(bones[arm], bones[arm + 1], shoulder, goal, UPPER * long, LOWER * long, -1);
			bones[arm].scale.y = bones[arm + 1].scale.y = long;
			palms[n].copy(goal);

			const f = n ? FR : FL, foot = feet[n], pitch = O[f + 3] + foot.pitch;
			shoulder.set(s * 0.108, 0, 0).applyQuaternion(hips.quaternion).add(hips.position);
			// Mũi hay gót không bao giờ chìm xuống sàn; nhấc gót thì xoay quanh mũi, chạm gót thì xoay quanh gót.
			const pivot = pitch > 0 ? 0.14 : -0.08, side = foot.yaw - yaw.x, roll = pivot * (1 - cos(pitch)) + ANKLE * sin(pitch);
			goal.set(localX(foot.x, foot.z) + sin(side) * roll, max(O[f + 1] + foot.rise, ANKLE * cos(pitch) + pivot * sin(pitch)) + O[LIFT], localZ(foot.x, foot.z) + cos(side) * roll);
			pole.set(s * O[KNEE], 0, 1).applyQuaternion(hips.quaternion);
			if (c.sit > 0) pole.y += 0.5 * c.sit;
			const bone = bones[n ? FOOT_R : FOOT_L];
			limb(bones[n ? LEG_R : LEG_L], bones[(n ? LEG_R : LEG_L) + 1], shoulder, goal, THIGH, SHIN, 1);
			bone.position.copy(goal);
			bone.quaternion.setFromEuler(E.set(pitch, side, 0));
		}
		sway(dt);

		const [left, right] = palms;
		let m = show(0, O[MUG]);
		if (m) { m.position.set(0.1, 0.02, 0.03).applyQuaternion(torso.quaternion).add(right); m.quaternion.setFromEuler(E.set(-0.95 * O[SIP], O[TWIST], 0)); }
		m = show(1, O[PAPER]);
		if (m) { m.position.lerpVectors(left, tmp.set(0.3, 0, 0).applyQuaternion(torso.quaternion).negate().add(left), 0.5); m.position.add(tmp.set(0, 0.05, 0.035).applyQuaternion(torso.quaternion)); m.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(0.42, PI, 0))); }
		const turning = m && O[PAGE] > 0 && O[PAGE] < 1;
		if (turning) {
			// Tờ ngoài hất lên qua mép trên rồi rủ xuống lại; lật ra phía ngoài để không cắt vào mặt.
			page ??= new THREE.Mesh(PAGE_SHEET(), PAINT);
			if (!page.parent) m!.add(page);
			page.position.set(0, 0.18, -0.02);
			page.rotation.x = 1.9 * sin(PI * smooth(O[PAGE]));
		}
		if (page) page.visible = !!turning;
		m = show(2, O[BOOK]);
		if (m) { m.position.set(0.14, 0.05, 0.045).applyQuaternion(torso.quaternion).add(right); m.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(0.75, PI, 0))); }
		m = show(3, O[PHONE]);
		if (m) {
			const ear = O[L + 3];
			m.position.copy(left).add(tmp.set(mix(-0.055, 0.0, ear), mix(0.07, 0.05, ear), mix(0.03, 0, ear)).applyQuaternion(torso.quaternion));
			m.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(0.55, PI, 0))).slerp(Q.setFromEuler(E.set(0.25, -PI / 2, 0)).premultiply(skull.quaternion), ear);
		}
		m = show(4, O[BOX]);
		if (m) { m.position.set(0, 0.13, 0.385).applyQuaternion(torso.quaternion).add(torso.position); m.quaternion.copy(torso.quaternion); }
	}

	return {
		root, shirt,
		update(a, t, dt) {
			fresh ||= Math.hypot(a.x - px.x, a.z - pz.x) > 1.5;
			if (a.y > 0 && a.spot?.seat) seat = a.spot.seat;
			const ox = px.x, oz = pz.x, ovx = px.v, ovz = pz.v, sat = min(1, a.y / seat);
			if (fresh) { px.set(a.x); pz.set(a.z); yaw.set(a.yaw); low.set(sat); moving = false; }
			else { px.to(a.x, 14, 1, dt); pz.to(a.z, 14, 1, dt); low.to(sat, 14, 1, dt); }
			const speed = Math.hypot(px.v, pz.v);
			moving = a.mode === "walk" && speed > (moving ? 0.25 : 0.4);
			// Đang đi thì mặt hướng theo đường thật sự đi.
			if (!fresh) yaw.to(moving && speed > 0.7 ? Math.atan2(px.v, pz.v) : a.yaw, 7.5, 1, dt);
			cy = cos(yaw.x); sy = sin(yaw.x);
			root.position.set(px.x, 0, pz.x);
			root.rotation.y = yaw.x;
			c.a = a; c.g = t; c.t = t + c.phase;
			// Bước vào trước ghế rồi mới hạ người; đứng thẳng dậy rồi mới bước ra.
			c.sit = low.x > 0.999 ? 1 : smooth((low.x - 0.25) / 0.74);
			const goalHip = mix(HIP, (seat + (small ? 0.12 : 0.1)) / scale, c.sit);
			if (fresh) hipY.set(goalHip);
			c.hip = hipY.to(goalHip, 24, 0.5, dt);
			neutral(T, c);
			POSES[a.pose][0](T, c, 1);
			if (a.carry) { hand(T, L, BODY, 0.27, 0.05, 0.36, 0.7); hand(T, R, BODY, 0.27, 0.05, 0.36, 0.7); T[LEAN] = -0.06; T[BOX] = 1; T[MUG] = 0; }
			// Hai tầng trôi nối nhau: khởi đầu và kết thúc đều êm, không phụ thuộc số khung hình.
			const f = fresh ? 1 : 1 - exp(-13 * dt), g = fresh ? 1 : 1 - exp(-6 * dt);
			for (let i = 0; i < COUNT; i++) { mid[i] += (T[i] - mid[i]) * f; cur[i] += (mid[i] - cur[i]) * f; }
			O.set(cur);
			c.amount += ((moving ? 1 : 0) - c.amount) * g;
			// Cúi về trước khi hạ người hay chống dậy, mông lùi ra sau.
			O[LEAN] += 0.34 * sin(PI * c.sit); O[HZ] -= 0.1 * sin(PI * c.sit);
			if (dt > 0 && !fresh) {
				// Lấy đà thì chúi tới, phanh lại thì ngả ra, vào cua thì nghiêng vào trong.
				const ax = (px.v - ovx) / dt, az = (pz.v - ovz) / dt, push = (sy * ax + cy * az) * 0.012 * (1 - c.sit), bank = yaw.v * speed * 0.02;
				lean[0] += (min(0.14, max(-0.14, push)) - lean[0]) * f; lean[1] += (min(0.15, max(-0.15, bank)) - lean[1]) * f;
			}
			O[LEAN] += lean[0]; O[HROLL] -= lean[1]; O[TILT] += lean[1] * 0.5; O[LOOK] += min(0.35, max(-0.35, wrap(a.yaw - yaw.x) * 0.5)) * (moving ? 1 : 0.6);
			for (let i = 0; i < NAMES.length; i++) {
				weight[i] += ((NAMES[i] === a.pose ? 1 : 0) - weight[i]) * g;
				if (weight[i] > 0.003) POSES[NAMES[i]][1](O, c, weight[i]);
			}
			blinkAt -= dt;
			if (blinkAt < -0.16) blinkAt = 1.5 + r() * 3.5;
			blink = blinkAt < 0 ? sin(min(1, -blinkAt / 0.16) * PI) : 0;
			O[LIFT] *= 1 - c.sit;
			tread(dt, Math.hypot(px.x - ox, pz.x - oz), speed);
			solve(fresh ? 1 : 1 - exp(-14 * dt), dt);
			fresh = false;
		},
		dispose() { root.removeFromParent(); geometry.dispose(); skeleton.dispose(); },
	};
}
let leaf: THREE.BufferGeometry | undefined;
const PAGE_SHEET = () => (leaf ??= new Parts().box(0.27, 0.35, 0.006, "#fffdf8", { y: -0.175 }, 0.002).geometry());
