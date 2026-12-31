// Dáng người: tóc, áo, mũ, kính, vóc dáng bốc theo hạt giống rồi dựng thành một lưới có xương. Chuyển động nằm ở person.ts.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { Parts, release, type At } from "./geo.ts";
import { C } from "./palette.ts";

const { sin, cos, abs, min, max, PI, sign } = Math;
type Color = THREE.ColorRepresentation;
export const HEAD_Y = 0.3, UPPER = 0.3, LOWER = 0.32, THIGH = 0.36, SHIN = 0.34;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (x: number) => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };

// ───────── Chọn dáng ─────────

export const HAIRS = ["short", "bun", "ponytail", "bob", "curly", "bald", "spiky", "long", "buns", "middle", "quiff", "mohawk", "buzz", "bowl", "pigtails", "braids", "sidebraid", "topknot", "locks", "wavy", "slick", "elder", "pixie", "halfup", "undercut", "layer", "lowbun", "puffs", "mullet", "hime", "sidetail"] as const;
export const OUTFITS = ["tee", "oversize", "hoodie", "shirt", "tie", "blazer", "stripes", "vest", "jacket", "dress", "sweater", "plaid", "bomber", "polo", "puffer", "anorak"] as const;
export const HATS = ["none", "cap", "beanie", "bucket", "beret"] as const;
export type Hair = (typeof HAIRS)[number];
export type Outfit = (typeof OUTFITS)[number];
export interface Look {
	/** Hạt giống ra đúng dáng này: chỉ cần nhớ số này là lần sau dựng lại y hệt. */
	seed: number;
	hair: Hair; outfit: Outfit; hat: (typeof HATS)[number]; shirt: string;
	skin: string; hairColor: string; pants: string; shoes: string; accent: string;
	bottom: "long" | "cargo" | "short" | "skirt"; glasses: "none" | "round" | "square"; beard: "none" | "moustache" | "goatee" | "full";
	headset: boolean; badge: boolean; bag: boolean; flower: boolean;
	/** Màu tạp dề, rỗng là không mặc. */
	apron: string;
	/** Bề ngang thân (0,9 gầy tới 1,16 đầy) và chiều cao so với mức thường. */
	wide: number; tall: number;
}
const SKINS = ["#ffdcc2", "#fbd2b0", "#f8c9a4", "#f2bf97", "#eab58c", "#e2aa7f", "#d29a6e", "#b98058", "#8a5a3e"];
const DYES = ["#2b2126", "#33262a", "#3a2a2a", "#2d2f45", "#4a3128", "#5a3a2b", "#6f4530", "#8a5636", "#a9683c", "#c99350", "#b4553f", "#9b9099", "#a45f7c", "#4d7f86"];
const SHIRTS = ["#d97757", "#4f9d9a", "#eeb24c", "#8a78c9", "#7fae6b", "#e58a96", "#5b8fd1", "#c65a5a", "#5f7f8f", "#e9835a", "#3f6f62", "#b487c4"];
const PANTS = ["#55759c", "#2f3340", "#4a5878", "#6b5a4e", "#3f3a4a", "#8c7457", "#5b6b5a", "#a98a66", "#74586e", "#8fa3b5"];
const SHOES = ["#fff3e2", "#5a3f35", "#c95f4a", "#3d3a4b", "#e3b45c", "#6fa3a0"];
const LIGHT = "#fff6ea";
/** Tóc nằm sát đầu nên đội mũ được. */
const FLAT = new Set<Hair>(["short", "ponytail", "bob", "bald", "long", "buzz", "pigtails", "braids", "sidebraid", "wavy", "elder", "mullet", "hime", "lowbun", "layer"]);
const BEARDY = new Set<Hair>(["short", "bald", "spiky", "quiff", "mohawk", "buzz", "topknot", "locks", "slick", "elder", "mullet", "undercut", "middle"]);
const LADY = new Set<Hair>(["bun", "ponytail", "bob", "long", "buns", "pigtails", "braids", "sidebraid", "wavy", "pixie", "halfup", "layer", "lowbun", "puffs", "hime", "sidetail"]);
/** Nhìn từ trước khó biết nam hay nữ: phải có thêm váy, hoa cài hay râu. */
const VAGUE = new Set<Hair>(["pixie", "lowbun", "layer", "ponytail", "curly", "locks", "mullet"]);

/** mulberry32: cùng hạt giống luôn ra cùng một dãy. */
export function dice(seed: number) {
	let s = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) | 0;
		let r = Math.imul(s ^ (s >>> 15), 1 | s);
		r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
		return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
	};
}
/** Dáng của một hạt giống, luôn như nhau. */
export function rollLook(seed: number): Look {
	const r = dice(seed), pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
	const hair = pick(HAIRS), lady = LADY.has(hair);
	let outfit = pick(OUTFITS);
	if (outfit === "dress" && !lady) outfit = "jacket";
	const shirt = pick(SHIRTS), hairColor = hair === "elder" ? pick(["#8b8791", "#d9d4d2"]) : pick(DYES), worn = pick(PANTS), low = r();
	const hat = FLAT.has(hair) && r() < 0.36 ? pick(HATS.slice(1)) : "none";
	const eyes = r(), headset = hat === "none" && ["short", "bald", "buzz", "ponytail", "slick", "quiff", "undercut", "lowbun"].includes(hair) && r() < 0.4;
	return {
		seed, hair, outfit, hat, shirt, hairColor, skin: pick(SKINS), shoes: pick(SHOES), accent: pick(SHIRTS.filter(c => c !== shirt && c !== hairColor)),
		pants: worn,
		bottom: outfit === "dress" || (lady && low < 0.4) ? "skirt" : low > 0.78 && ["tee", "oversize", "stripes", "polo", "hoodie"].includes(outfit) ? "short" : low > 0.56 && !["tie", "blazer", "shirt"].includes(outfit) ? "cargo" : "long",
		glasses: headset ? "none" : eyes < 0.2 ? "round" : eyes < 0.4 ? "square" : "none", beard: BEARDY.has(hair) && r() < (hair === "bald" ? 0.8 : 0.4) ? pick(["moustache", "goatee", "full"] as const) : "none",
		headset, badge: r() < 0.5, bag: !["tie", "blazer", "puffer"].includes(outfit) && r() < 0.2, flower: lady && hat === "none" && r() < 0.3, apron: "",
		wide: 0.92 + 0.22 * r() ** 1.6, tall: 0.96 + 0.08 * r(),
	};
}
/** Dáng có hợp giới tính của tên không; tên ai cũng dùng được (`undefined`) thì luôn hợp. */
export const suits = (l: Look, girl: boolean | undefined) => girl === undefined || LADY.has(l.hair) === girl && (!VAGUE.has(l.hair) || l.bottom === "skirt" || l.flower || l.beard !== "none");
/** Khoá so sánh hai người có giống nhau không. */
export const lookKey = (l: Look) => `${l.hair}/${l.outfit}/${l.shirt}`;
/**
 * Dáng cho người mới tới, khác với những người đang có mặt (`taken` là tập `lookKey` của họ): ưu tiên kiểu tóc chưa ai có,
 * hết thì ít nhất không trùng cả tóc lẫn áo. Nhớ `look.seed` của người đó là lần sau `rollLook(seed)` ra lại y hệt.
 */
export function pickLook(seed: number, taken: ReadonlySet<string>, girl?: boolean): Look {
	const hairs = new Set<string>(), pairs = new Set<string>();
	for (const k of taken) { const [h, o] = k.split("/"); hairs.add(h); pairs.add(`${h}/${o}`); }
	let spare: Look | undefined;
	for (let i = 0; i < 400; i++) {
		const l = rollLook((seed + Math.imul(i, 0x9e3779b1)) >>> 0);
		if (!suits(l, girl) || pairs.has(`${l.hair}/${l.outfit}`)) continue;
		if (!hairs.has(l.hair)) return l;
		if ((spare ??= l) && (hairs.size >= HAIRS.length || i > 200)) return spare;
	}
	return spare ?? rollLook(seed);
}

// ───────── Khối ─────────

/** Khối tròn đầy: p = 2 là bầu dục, p lớn thì vuông dần. `taper` < 0 là thon lên trên; from..to cắt lấy một khoanh (0 là đỉnh). */
export function lump(a: number, b: number, c: number, p = 2.4, seg = 18, taper = 0, from = 0, to = PI): THREE.BufferGeometry {
	seg = max(5, Math.round(seg * 0.55));
	const g = new THREE.SphereGeometry(1, seg, max(from || to < PI ? 1 : 3, Math.round(seg * 0.66 * (to - from) / PI)), 0, PI * 2, from, to - from);
	const P = g.attributes.position, N = g.attributes.normal, n = new THREE.Vector3();
	for (let i = 0; i < P.count; i++) {
		const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = (abs(x) ** p + abs(y) ** p + abs(z) ** p) ** (-1 / p), w = 1 + taper * y * k;
		P.setXYZ(i, x * a * k * w, y * b * k, z * c * k * w);
		n.set(sign(x) * abs(x) ** (p - 1) / a, sign(y) * abs(y) ** (p - 1) / b, sign(z) * abs(z) ** (p - 1) / c).normalize();
		N.setXYZ(i, n.x, n.y, n.z);
	}
	return g;
}
const molds = new Map<string, THREE.BufferGeometry>();
/** Khối giống nhau chỉ tính một lần rồi dùng chung cho mọi người; không được sửa khối trả về. */
const mold = (key: string, make: () => THREE.BufferGeometry) => { let g = molds.get(key); if (!g) molds.set(key, g = make()); return g; };
const mass = (...k: Parameters<typeof lump>) => mold(`m${k}`, () => lump(...k));
/** Như mass nhưng trục dài chĩa ra ngoài (trục z). */
const spike = (a: number, b: number, c: number, p: number, seg: number) => mold(`x${a},${b},${c},${p},${seg}`, () => lump(a, b, c, p, seg).rotateX(PI / 2));
const ring = (r: number, tube: number, side: number, seg: number, arc = PI * 2) => mold(`o${r},${tube},${side},${seg},${arc}`, () => new THREE.TorusGeometry(r, tube, side, seg, arc));
const rod = (r: number, h: number, cap = 2, seg = 7) => mold(`p${r},${h},${cap},${seg}`, () => new THREE.CapsuleGeometry(r, h, cap, seg));
const slab = (w: number, h: number, d: number) => mold(`q${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));

const ROOM = 12_000, M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Color();
const pos = new Float32Array(ROOM * 3), nor = new Float32Array(ROOM * 3), col = new Float32Array(ROOM * 3), bon = new Uint8Array(ROOM), ind = new Uint16Array(ROOM * 6);
/** Như Parts nhưng ghi thẳng vào vùng nhớ chung và giữ đỉnh dùng chung: dựng một người nhanh hơn, đỉnh ít đi nhiều lần. */
export class Body extends Parts {
	private n = 0;
	private m = 0;
	private rigged = false;
	override add(g: THREE.BufferGeometry, color: Color, at: At = {}, bone?: number): this {
		M.compose(V.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), Q.setFromEuler(E.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)), S.set(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1));
		N3.getNormalMatrix(M); K.set(color);
		const P = g.attributes.position.array, N = g.attributes.normal.array, m = M.elements, k = N3.elements, from = this.n, count = g.attributes.position.count;
		for (let i = 0, j = from * 3; i < count * 3; i += 3, j += 3) {
			const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], c = N[i + 2];
			pos[j] = m[0] * x + m[4] * y + m[8] * z + m[12]; pos[j + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; pos[j + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
			const u = k[0] * a + k[3] * b + k[6] * c, v = k[1] * a + k[4] * b + k[7] * c, w = k[2] * a + k[5] * b + k[8] * c, l = 1 / (Math.sqrt(u * u + v * v + w * w) || 1);
			nor[j] = u * l; nor[j + 1] = v * l; nor[j + 2] = w * l;
			col[j] = K.r; col[j + 1] = K.g; col[j + 2] = K.b;
		}
		bon.fill(bone ?? 0, from, this.n += count);
		const I = g.index?.array, size = I?.length ?? count;
		for (let i = 0; i < size; i++) ind[this.m++] = from + (I ? I[i] : i);
		this.rigged ||= bone !== undefined;
		return this;
	}
	/** Bo góc dưới một phân rưỡi thì mắt không thấy, khỏi bo. */
	override box(w: number, h: number, d: number, color: Color, at: At = {}, r = 0.04, bone?: number): this {
		return this.add(r < 0.015 ? slab(w, h, d) : mold(`b${w},${h},${d},${r}`, () => mergeVertices(new RoundedBoxGeometry(w, h, d, 1, min(r, w / 2.01, h / 2.01, d / 2.01)))), color, at, bone);
	}
	override ball(r: number, color: Color, at: At = {}, bone?: number, seg = 10): this { return this.add(mass(r, r, r, 2, seg), color, at, bone); }
	override cyl(top: number, bottom: number, h: number, color: Color, at: At = {}, seg = 10, bone?: number): this {
		return this.add(mold(`c${top},${bottom},${h},${seg}`, () => new THREE.CylinderGeometry(top, bottom, h, seg)), color, at, bone);
	}
	override pill(r: number, h: number, color: Color, at: At = {}, bone?: number): this { return this.add(rod(r, h, 2, 7), color, at, bone); }
	override geometry(): THREE.BufferGeometry {
		const g = new THREE.BufferGeometry(), { n, m } = this;
		g.setAttribute("position", new THREE.BufferAttribute(pos.slice(0, n * 3), 3));
		if (this.rigged) {
			// Số nguyên nhỏ thay cho số thực: mỗi đỉnh 32 byte thay vì 60.
			const w = new Uint8Array(n * 4), b = new Uint8Array(n * 4), d = new Int8Array(n * 4), c = new Uint16Array(n * 4);
			for (let i = 0; i < n; i++) {
				w[i * 4] = 255; b[i * 4] = bon[i]; c[i * 4 + 3] = 65535;
				for (let k = 0; k < 3; k++) { d[i * 4 + k] = Math.round(nor[i * 3 + k] * 127); c[i * 4 + k] = Math.round(min(1, col[i * 3 + k]) * 65535); }
			}
			g.setAttribute("normal", new THREE.BufferAttribute(d, 4, true));
			g.setAttribute("color", new THREE.BufferAttribute(c, 4, true));
			g.setAttribute("skinIndex", new THREE.BufferAttribute(b, 4));
			g.setAttribute("skinWeight", new THREE.BufferAttribute(w, 4, true));
		} else {
			g.setAttribute("normal", new THREE.BufferAttribute(nor.slice(0, n * 3), 3));
			g.setAttribute("color", new THREE.BufferAttribute(col.slice(0, n * 3), 3));
		}
		g.setIndex(new THREE.BufferAttribute(ind.slice(0, m), 1));
		this.n = this.m = 0;
		return g;
	}
}

interface Blob { a: number; b: number; c: number; p: number; y: number; taper: number }
const HEAD: Blob = { a: 0.37, b: 0.335, c: 0.345, p: 2.35, y: HEAD_Y, taper: 0 }, CHEST: Blob = { a: 0.24, b: 0.325, c: 0.17, p: 2.8, y: 0.255, taper: -0.1 };
type Spot = Required<Pick<At, "x" | "y" | "z" | "rx" | "ry">>;
/** Điểm trên mặt một khối tròn theo hướng: az 0 là mặt trước, + là bên trái của người; el + là lên. Trục z của vật đặt ở đó hướng ra ngoài. */
function onBlob({ a, b, c, p, y: cy, taper }: Blob, az: number, el: number, out = 0): Spot {
	const x = sin(az) * cos(el), y = sin(el), z = cos(az) * cos(el), k = (abs(x) ** p + abs(y) ** p + abs(z) ** p) ** (-1 / p), w = 1 + taper * y * k;
	const n = new THREE.Vector3(sign(x) * abs(x) ** (p - 1) / a, sign(y) * abs(y) ** (p - 1) / b, sign(z) * abs(z) ** (p - 1) / c).normalize();
	return { x: x * a * k * w + n.x * out, y: cy + y * b * k + n.y * out, z: z * c * k * w + n.z * out, rx: Math.atan2(-n.y, n.z), ry: Math.asin(n.x) };
}
export const onHead = (az: number, el: number, out = 0) => onBlob(HEAD, az, el, out);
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
const cap = (key: string, edge: (az: number) => number, thick: (az: number, el: number) => number, cols = 21, up = 1) => mold(`h${key}`, () => sheet(cols, 7, (u, j) => {
	// Hàng cuối gập vào trong, hàng áp chót là mép.
	const v = j > 0.99 ? 1 : j * 7 / 6 * 0.93, az = (u * 2 - 1) * PI * up, e = edge(az), top = up * PI / 2;
	const el = v > 0.99 ? e - 0.03 * up : v > 0.92 ? e : mix(top, e, 1 - (1 - v / 0.92) ** 1.25), t = thick(az, el);
	return onHead(az, el, v > 0.99 ? -0.03 : v > 0.92 ? t * 0.72 : t);
}));
/** Đường chân tóc: các mốc [góc quanh đầu tính từ mặt trước, độ cao], nối mượt. */
const line = (az: number, keys: number[][]) => {
	az = abs(az);
	for (let i = 1; i < keys.length; i++) if (az <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], smooth((az - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
	return keys.at(-1)![1];
};

export const HIPS = 0, TORSO = 1, SKULL = 2, EYES = 3, MOUTH_B = 4, ARM_L = 5, ARM_R = 7, LEG_L = 9, LEG_R = 11, FOOT_L = 13, FOOT_R = 14, TAIL = 15, SKIRT = 16, GLINT = 17, TIP = 18, HANG = 19, FRONT = 20, PACK = 21, BONES = 22;
/** Chỗ dây thẻ treo xuống, tính trong thân. */
export const COLLAR = { y: 0.5, z: 0.13 };
const EYE_EL = -0.1, MOUTH_EL = -0.42;
export const EYE_Y = onHead(0.37, EYE_EL).y, MOUTH_AT = onHead(0, MOUTH_EL, 0.008);
const tint = (c: Color, to: Color, k: number) => new THREE.Color(c).lerp(new THREE.Color(to), k);

// ───────── Tóc và mũ ─────────

const NAPE = [[0, 0.5], [0.85, 0.4], [1.25, -0.12], [1.75, -0.25], [2.3, -0.7], [PI, -0.75]];
const sweep = (az: number) => (abs(az) < 1 ? 0.13 * sin(az * 1.6 + 0.5) : 0.1 * sign(az) * max(0, 1.6 - abs(az)));
const PARTED = [[0, 0.58], [0.5, 0.42], [0.95, -0.02], [1.3, -0.2], [1.9, -0.4], [PI, -0.75]];

function buildHair(b: Body, l: Look) {
	const { hair, accent, skin } = l, dye = l.hairColor, deep = tint(dye, "#1a1016", 0.25), H = HEAD_Y;
	const on = (g: THREE.BufferGeometry, c: Color, at: At = {}) => b.add(g, c, at, SKULL), tail = (g: THREE.BufferGeometry, c: Color, at: At = {}) => b.add(g, c, at, TAIL);
	const tie = (r: number, at: At) => on(ring(r, r * 0.34, 5, 10), accent, at);
	const both = (run: (s: number) => void) => { run(-1); run(1); };
	const mane = () => { on(cap("8", az => line(az, [[0, 0.56], [0.55, 0.42], [0.95, -0.1], [1.2, -0.9], [PI, -1.05]]) - sweep(az) * 0.7, (_, el) => 0.055 + 0.03 * smooth(-el)), dye); tail(mass(0.3, 0.3, 0.105, 2.6, 18, 0.06), dye, { y: -0.12 }); };
	switch (hair) {
		case "short": // rẽ ngôi, mái hất sang bên
			on(cap("0" + (l.hat !== "none"), az => line(az, NAPE) - sweep(az), (az, el) => 0.05 + (l.hat !== "none" ? -0.01 : 0.035) * smooth(el) * (1 + 0.6 * sin(az + 0.6))), dye); break;
		case "bun": // búi cao
			on(cap("1", az => line(az, [[0, 0.62], [0.9, 0.42], [1.3, 0.02], [1.8, -0.2], [PI, -0.6]]), () => 0.045), dye);
			on(mass(0.16, 0.145, 0.16, 2, 16), dye, { y: H + 0.42, z: -0.1 }); tie(0.1, { y: H + 0.335, z: -0.08, rx: PI / 2 - 0.2 }); break;
		case "ponytail": // đuôi ngựa, mái lưa thưa
			on(cap("2", az => line(az, NAPE) - sweep(-az) * 0.9 - 0.03 * cos(az * 9), () => 0.05), dye); tie(0.062, { y: H + 0.16, z: -0.37, rx: 0.5 });
			tail(mass(0.095, 0.2, 0.085, 2.1, 14, 0.25), dye, { y: -0.17 }); b.add(mass(0.058, 0.115, 0.052, 2, 10), dye, { y: -0.05 }, TIP); break;
		case "bob": // ngang vai, mái bằng
			on(cap("3", az => line(az, [[0, 0.24], [0.7, 0.24], [0.92, -0.2], [1.1, -0.95], [PI, -1.0]]) + 0.02 * cos(az * 14), (az, el) => 0.06 + 0.05 * smooth(-el * 1.4) + 0.012 * cos(az * 14) * smooth(1 - el), 26), dye); break;
		case "curly": // xoăn bồng
			on(cap("4", az => line(az, NAPE) + 0.05, () => 0.075, 20), deep);
			for (let i = 0; i < 15; i++) {
				const el = Math.asin(1 - (i + 0.5) / 15 * 1.5), az = ((i * 2.39996 + PI) % (2 * PI)) - PI;
				if (el > line(az, NAPE) + 0.1) on(mass(0.185, 0.18, 0.185, 2, 15), i % 3 ? dye : tint(dye, "#ffffff", 0.07), onHead(az, el, 0.02));
			}
			break;
		case "spiky": // dựng ngược
			on(cap("7", az => line(az, NAPE) - 0.05 * cos(az * 7), () => 0.045), dye);
			for (const [az, el, h] of [[0, 1.5, 1], [0, 1.0, 1.1], [0.75, 0.92, 1], [-0.75, 0.92, 1], [1.7, 0.95, 0.95], [-1.7, 0.95, 0.95], [2.6, 0.85, 0.9], [-2.6, 0.85, 0.9], [0.42, 0.62, 0.8], [-0.42, 0.62, 0.8], [2.2, 0.3, 0.7], [-2.2, 0.3, 0.7], [PI, 0.2, 0.7]]) on(spike(0.125, 0.21 * h, 0.125, 1.35, 9), dye, onHead(az, el, 0.02));
			break;
		case "long": mane(); break; // xõa lưng
		case "halfup": mane(); on(mass(0.115, 0.105, 0.115, 2, 12), dye, { y: H + 0.4, z: -0.13 }); tie(0.075, { y: H + 0.335, z: -0.11, rx: PI / 2 - 0.3 }); break;
		case "hime": // dài, mái bằng, hai lọn trước
			on(cap("27", az => line(az, [[0, 0.16], [0.72, 0.16], [0.9, -0.1], [1.2, -0.9], [PI, -1.05]]), (_, el) => 0.055 + 0.03 * smooth(-el), 26), dye); tail(mass(0.3, 0.32, 0.105, 3, 18, 0.1), dye, { y: -0.13 });
			both(s => on(mass(0.055, 0.22, 0.075, 3.2, 10), dye, { x: s * 0.365, y: H - 0.2, z: 0.12 })); break;
		case "buns": // hai búi hai bên
			on(cap("9", az => line(az, [[0, 0.3], [0.65, 0.3], [0.95, 0], [1.3, -0.1], [1.9, -0.3], [PI, -0.6]]) + 0.025 * cos(az * 11), () => 0.05, 26), dye);
			both(s => { on(mass(0.125, 0.12, 0.125, 2, 14), dye, { x: s * 0.29, y: H + 0.31, z: -0.05 }); tie(0.075, { x: s * 0.23, y: H + 0.25, z: -0.04, rx: PI / 2, ry: s * 0.75 }); }); break;
		case "puffs": // hai chùm bông
			on(cap("25", az => line(az, PARTED) - 0.04, () => 0.032), deep);
			both(s => { on(mass(0.18, 0.175, 0.18, 2, 14), dye, { x: s * 0.36, y: H + 0.27, z: -0.06 }); on(mass(0.1, 0.1, 0.1, 2, 10), dye, { x: s * 0.45, y: H + 0.4, z: 0 }); on(mass(0.1, 0.1, 0.1, 2, 10), dye, { x: s * 0.5, y: H + 0.2, z: -0.1 }); tie(0.08, { x: s * 0.27, y: H + 0.21, z: -0.04, rx: PI / 2, ry: s * 0.95 }); }); break;
		case "middle": // hai mái rẽ giữa, gáy cắt ngắn
			on(cap("9b", az => line(az, [[0, 0.72], [0.28, 0.36], [0.72, 0.02], [1.02, 0.02], [1.35, -0.12], [1.9, -0.3], [PI, -0.68]]), (az, el) => 0.05 + 0.05 * smooth(el * 1.2) + 0.03 * smooth(1 - abs(abs(az) - 0.7) * 2) * smooth(1 - el)), dye); break;
		case "quiff": // hai bên ngắn, mái chải bồng ra trước
			on(cap("10", az => line(az, NAPE) + 0.03, () => 0.025), deep);
			on(mass(0.25, 0.125, 0.17, 2.3, 16), dye, { y: H + 0.36, z: 0.17, rx: -0.45, rz: 0.08 }).add(mass(0.24, 0.1, 0.24, 2.3, 16), dye, { y: H + 0.33, z: -0.07, rx: 0.25 }, SKULL); break;
		case "mohawk":
			on(cap("11", az => line(az, NAPE), () => 0.014), tint(dye, skin, 0.45));
			for (const [az, el, h] of [[0, 0.72, 0.8], [0, 1.02, 1], [0, 1.36, 1.1], [PI, 1.42, 1.1], [PI, 1.02, 1], [PI, 0.6, 0.85], [PI, 0.15, 0.7]]) on(spike(0.07, 0.21 * h, 0.12, 1.7, 9), dye, onHead(az, el, 0.03));
			break;
		case "buzz": on(cap("12", az => line(az, NAPE) + 0.04, () => 0.017), tint(dye, skin, 0.12)); break;
		case "bowl": on(cap("13", az => line(az, [[0, 0.17], [1, 0.1], [1.5, -0.12], [PI, -0.3]]), (_, el) => 0.06 + 0.055 * smooth(1.1 - el)), dye); break;
		case "pigtails": // hai chùm thấp hai bên
			on(cap("14", az => line(az, PARTED) - 0.05 * cos(az * 8), () => 0.048), dye);
			both(s => { tie(0.055, { x: s * 0.39, y: H - 0.08, z: -0.05, ry: PI / 2, rx: 0.4 }); on(mass(0.09, 0.19, 0.09, 2.1, 10, 0.3), dye, { x: s * 0.46, y: H - 0.24, z: -0.03, rz: s * 0.2 }); }); break;
		case "braids": case "sidebraid": { // bím nhiều đốt
			on(cap("15", az => line(az, PARTED), () => 0.05), dye);
			const plait = (x0: number, x1: number, z0: number, z1: number, n: number, r: number) => {
				for (let i = 0; i < n; i++) { const k = i / (n - 1); on(mass(r * (1 - k * 0.3), r * 0.95, r * (1 - k * 0.3), 1.8, 9), i % 2 ? tint(dye, "#ffffff", 0.06) : dye, { x: mix(x0, x1, k), y: H - 0.12 - i * r * 1.35, z: mix(z0, z1, k) }); }
				on(mass(r * 0.6, r * 0.4, r * 0.6, 2, 9), accent, { x: x1, y: H - 0.12 - (n - 0.45) * r * 1.35, z: z1 });
			};
			if (hair === "braids") both(s => plait(s * 0.37, s * 0.33, 0.03, 0.14, 4, 0.068)); else plait(0.33, 0.24, 0.1, 0.24, 4, 0.094);
			break;
		}
		case "topknot": // cạo hai bên, búi nhỏ trên đỉnh
			on(cap("17", az => line(az, NAPE), () => 0.013), tint(dye, skin, 0.4)); on(cap("17b", az => 0.52 + 0.06 * cos(az * 2), () => 0.05, 20), dye);
			on(mass(0.085, 0.1, 0.085, 2, 12), dye, { y: H + 0.44, z: -0.06 }); tie(0.055, { y: H + 0.375, z: -0.05, rx: PI / 2 }); break;
		case "locks": // lọn dày buông quanh đầu
			on(cap("18", az => line(az, PARTED) + 0.05, () => 0.06), dye);
			for (let i = 0; i < 11; i++) { const az = mix(1.05, 2 * PI - 1.05, i / 10); on(rod(0.06, 0.17 + 0.05 * sin(i * 2.6)), i % 2 ? dye : tint(dye, "#1a1016", 0.12), { x: 0.385 * sin(az), y: H - 0.15, z: 0.355 * cos(az), rx: -0.12 * cos(az), rz: 0.12 * sin(az) }); }
			break;
		case "wavy": // ngang vai, gợn sóng, rẽ giữa
			on(cap("19", az => line(az, [[0, 0.68], [0.45, 0.42], [0.85, -0.05], [1.05, -0.88], [PI, -0.98]]), (az, el) => 0.055 + 0.085 * smooth(-el * 1.3) + 0.022 * sin(el * 13 + 0.6 * cos(az * 5)), 26), dye); break;
		case "slick": // vuốt ngược
			on(cap("20", az => line(az, [[0, 0.66], [0.7, 0.62], [1.05, 0.2], [1.3, -0.1], [1.8, -0.28], [PI, -0.75]]), (az, el) => 0.03 + 0.065 * smooth(el * 1.3) + 0.01 * cos(az * 12)), dye); break;
		case "elder": // hói đỉnh, tóc bông hai bên
			on(mold("vanh", () => sheet(16, 3, (u, v) => onHead(mix(1.15, 2 * PI - 1.15, u), mix(0.34, -0.62, v), v < 0.01 || v > 0.99 || u < 0.01 || u > 0.99 ? -0.02 : 0.045))), dye);
			both(s => on(mass(0.085, 0.125, 0.15, 2, 10), dye, { x: s * 0.385, y: H + 0.04, z: -0.1 })); break;
		case "pixie": // tém, mái lệch che nửa trán
			on(cap("22", az => line(az, NAPE) - 0.36 * Math.exp(-(((az - 0.6) / 0.5) ** 2)), (az, el) => 0.05 + 0.055 * smooth(el) * (1 - 0.7 * sin(az))), dye); break;
		case "undercut": // cạo hai bên, mái dài hất lệch một phía
			on(cap("24", az => line(az, NAPE), () => 0.014), tint(dye, skin, 0.35)); on(cap("24b", az => 0.42 - 0.3 * Math.exp(-(((az - 1.15) / 0.55) ** 2)), (az, el) => 0.055 + 0.05 * smooth(el) * (1 + 0.5 * sin(az))), dye);
			on(mass(0.27, 0.1, 0.2, 2.2, 16), dye, { x: 0.05, y: H + 0.31, z: 0.12, rx: -0.3, rz: -0.22 }); break;
		case "layer": // tỉa layer ngang vai, đuôi tóc vểnh ra
			on(cap("29", az => line(az, [[0, 0.44], [0.55, 0.26], [0.9, -0.15], [1.15, -0.55], [PI, -0.7]]) - 0.05 * cos(az * 7), (_, el) => 0.055 + 0.03 * smooth(el)), dye);
			for (let i = 0; i < 9; i++) { const az = mix(1.0, 2 * PI - 1.0, i / 8); on(mass(0.09, 0.15, 0.055, 1.6, 9), i % 2 ? tint(dye, "#ffffff", 0.1) : dye, { x: 0.41 * sin(az), y: H - 0.27, z: 0.38 * cos(az), ry: az, rx: 0.42 }); }
			break;
		case "lowbun": // búi thấp sau gáy
			on(cap("30", az => line(az, [[0, 0.6], [0.6, 0.46], [1.05, 0.02], [1.4, -0.14], [1.9, -0.35], [PI, -0.72]]) - sweep(az) * 0.4, () => 0.045), dye); on(mass(0.15, 0.135, 0.12, 2, 13), dye, { y: H - 0.12, z: -0.43 }); tie(0.085, { y: H - 0.1, z: -0.36, rx: 0.2 }); break;
		case "mullet": // trước ngắn, gáy dài
			on(cap("26", az => line(az, NAPE) - 0.06 * cos(az * 6), (_, el) => 0.05 + 0.03 * smooth(el)), dye);
			for (let i = 0; i < 5; i++) on(mass(0.075, 0.17, 0.06, 1.7, 9), i % 2 ? deep : dye, { x: (i - 2) * 0.105, y: H - 0.33 - (i === 2 ? 0.03 : 0), z: -0.27 + abs(i - 2) * 0.035, rx: 0.25 }); break;
		case "sidetail": // đuôi tóc lệch cao một bên
			on(cap("28", az => line(az, NAPE) - sweep(-az), () => 0.05), dye); tie(0.062, { x: 0.27, y: H + 0.27, z: -0.08, rx: PI / 2, ry: 0.85 });
			on(mass(0.1, 0.16, 0.1, 2, 12), dye, { x: 0.42, y: H + 0.3, z: -0.1, rz: -1 }); on(mass(0.075, 0.17, 0.075, 1.8, 10), dye, { x: 0.53, y: H + 0.12, z: -0.1, rz: -0.1 }); break;
	}
	if (hair === "bald" || hair === "elder") on(mass(0.03, 0.03, 0.03, 2, 8), tint(skin, "#ffffff", 0.35), { ...onHead(0.5, 0.95, -0.018), sz: 0.6 });

	if (l.hat === "cap") {
		on(cap("mu", () => 0.36, () => 0.09, 20), accent); on(mass(0.23, 0.022, 0.2, 2.2, 18), tint(accent, "#3a2f3d", 0.18), { y: H + 0.14, z: 0.41, rx: 0.12 }); on(mass(0.03, 0.02, 0.03, 2, 8), C.cream, { y: H + HEAD.b + 0.09 });
	} else if (l.hat === "beanie") {
		on(cap("len", az => 0.24 - 0.12 * smooth(abs(az) - 1), (_, el) => 0.095 + 0.03 * smooth(el), 20), accent); on(mold("vienlen", () => sheet(20, 3, (u, v) => { const az = -(u * 2 - 1) * PI; return onHead(az, 0.2 - 0.12 * smooth(abs(az) - 1) + v * 0.24, v > 0.1 && v < 0.9 ? 0.125 : 0.07); })), tint(accent, "#ffffff", 0.3));
		on(mass(0.09, 0.085, 0.09, 2, 9), LIGHT, { y: H + 0.5 });
	} else if (l.hat === "bucket") {
		on(cap("tai", () => 0.42, (_, el) => 0.09 + 0.02 * smooth(el), 20), accent);
		on(mold("vanhtai", () => new THREE.LatheGeometry([[0.34, 0.17], [0.4, 0.21], [0.53, 0.135], [0.52, 0.115], [0.34, 0.16]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 16)), tint(accent, "#3a2f3d", 0.12), { y: H, rx: -0.1 });
	} else if (l.hat === "beret") { on(cap("noi", az => 0.42 + 0.05 * sin(az), () => 0.1, 18), tint(accent, "#3a2f3d", 0.2)); on(mass(0.42, 0.105, 0.38, 2.2, 20), accent, { x: 0.06, y: H + 0.3, z: -0.02, rz: -0.22, rx: -0.08 }); on(rod(0.014, 0.04), accent, { x: 0.08, y: H + 0.42, z: -0.02 }); }
	if (l.flower) { const p = onHead(-0.95, 0.62, 0.075); for (let i = 0; i < 5; i++) on(mass(0.034, 0.034, 0.018, 2, 8), "#fff3e2", { ...p, x: p.x + 0.036 * sin(i * 1.257), y: p.y + 0.036 * cos(i * 1.257) }); on(mass(0.024, 0.024, 0.024, 2, 8), C.mustard, p); }
}

// ───────── Áo quần ─────────

/** Bông tia Claude nhỏ xíu cho thẻ và áo: bốn thanh bắt chéo. */
const spark = (b: Body, r: number, color: Color, at: At, bone: number) => {
	for (let i = 0; i < 4; i++) b.add(mold(`s${r},${i}`, () => new THREE.BoxGeometry(r * 0.26, r * (i % 2 ? 1.7 : 2), 0.008).rotateZ(i * PI / 4)), color, at, bone);
};
/** Vạt tạp dề: tấm mỏng có hai mặt, cong theo hông, gốc ở giữa hông. */
const flap = (long: number, wide: number) => mold(`f${long},${wide}`, () => sheet(16, 3, (u, v) => {
	const th = u * 2 * PI, x = mix(wide, wide + 0.035, v) * sin(th), y = mix(0.07, -long, v);
	return { x, y, z: (v ? mix(0.17, 0.184, v) : 0.13) * Math.sqrt(1 - (x / 0.29) ** 2) + (v > 0.9 ? 0 : 0.012) * cos(th) };
}));
/** Áo hở ngực ôm quanh thân: `open` là nửa độ hở theo độ cao (radian). */
const open = (key: string, out: number, gap: (el: number) => number) => mold(key, () => sheet(16, 5, (u, v) => {
	const k = min(1, max(0, (v - 0.06) / 0.88)), el = mix(1.02, -1.08, k), g = gap(el);
	// Gấu áo loe ra ngoài hông, để mép không cắt lởm chởm vào quần.
	return onBlob(CHEST, mix(g, 2 * PI - g, u), el, (v < 0.01 || v > 0.99 || u < 0.01 || u > 0.99 ? -0.012 : out) + 0.045 * smooth((k - 0.7) / 0.3));
}));
/** Mảnh vải trước ngực từ góc -az tới az. */
const patch = (key: string, az: number, top: number, low: number, out: number) => mold(key, () => sheet(10, 5, (u, v) => onBlob(CHEST, mix(-az, az, u), mix(top, low, v), u * v * (1 - u) * (1 - v) > 0 ? out : -0.004)));

function buildBody(b: Body, l: Look, mark: string | undefined) {
	const { skin, shirt, outfit, accent } = l, main = shirt, dark = tint(shirt, "#3a2f3d", 0.22), paler = tint(shirt, "#ffffff", 0.35);
	const bareArms = ["tee", "stripes", "oversize", "dress", "polo"].includes(outfit), wideSleeve = outfit === "oversize";
	const base: Color = ["tie", "vest", "puffer", "jacket", "blazer"].includes(outfit) ? LIGHT : shirt;
	const sleeve: Color = outfit === "jacket" || outfit === "blazer" ? shirt : outfit === "bomber" ? LIGHT : base, cuff: Color = ["hoodie", "jacket", "sweater", "plaid", "anorak"].includes(outfit) ? dark : outfit === "bomber" ? shirt : outfit === "shirt" ? paler : "#ffffff";
	const on = (g: THREE.BufferGeometry, c: Color, at: At = {}) => b.add(g, c, at, TORSO), chest = (az: number, el: number, out = 0) => onBlob(CHEST, az, el, out);
	/** Khoanh vải ôm sát thân: sọc, gấu áo. */
	const band = (from: number, to: number, c: Color, k = 1.025) => on(mass(CHEST.a * k, CHEST.b, CHEST.c * k, CHEST.p, 22, CHEST.taper, from, to), c, { y: CHEST.y });
	const buttons = (n: number, c: Color, x = 0) => { for (let i = 0; i < n; i++) b.ball(0.014, c, { x, y: 0.42 - i * 0.1, z: 0.177, sz: 0.6 }, TORSO, 6); };
	const collar = (c: Color) => { for (const s of [-1, 1]) b.box(0.13, 0.05, 0.03, c, { x: s * 0.062, y: 0.525, z: 0.112, rz: s * 0.55, rx: -0.35 }, 0.01, TORSO); };
	on(mass(CHEST.a, CHEST.b, CHEST.c, CHEST.p, 22, CHEST.taper), base, { y: CHEST.y });
	b.cyl(0.085, 0.095, 0.12, tint(skin, "#b0604a", 0.12), { y: 0.56 }, 9, TORSO);
	switch (outfit) {
		case "tee": spark(b, 0.07, LIGHT, chest(0, 0.12, 0.004), TORSO); break;
		case "hoodie":
			on(mass(0.2, 0.085, 0.12, 2.3, 16), dark, { y: 0.525, z: -0.115, rx: 0.35 }); on(ring(0.135, 0.04, 5, 14), dark, { y: 0.525, rx: PI / 2 + 0.22 }); on(mass(0.135, 0.075, 0.03, 3, 14), dark, { y: 0.12, z: 0.158 });
			for (const s of [-1, 1]) on(rod(0.009, 0.1, 1, 5), LIGHT, { x: s * 0.05, y: 0.41, z: 0.165, rx: -0.1 });
			break;
		case "tie": collar("#ffffff"); on(mass(0.052, 0.034, 0.03, 2.4, 10), main, { y: 0.475, z: 0.15 }); on(mold("cavat", () => new THREE.CylinderGeometry(0.03, 0.055, 0.26, 4, 1).rotateY(PI / 4).scale(1, 1, 0.35)), main, { y: 0.33, z: 0.172, rx: -0.03 }); break;
		case "stripes": for (const y of [1.0, 1.45, 1.9]) band(y, y + 0.2, LIGHT); break;
		case "vest": collar("#ffffff"); on(open("gile", 0.026, el => 0.1 + 0.62 * smooth((el + 0.35) / 1.2)), main); for (const el of [-0.75, -0.3]) b.ball(0.015, C.mustard, chest(0.2, el, 0.018), TORSO, 6); break;
		case "oversize": // áo thun rộng, hình in to trước ngực
			on(mold("rong", () => sheet(12, 5, (u, v) => {
				const g = u * 2 * PI, w = (abs(sin(g)) ** CHEST.p + abs(cos(g)) ** CHEST.p) ** (-1 / CHEST.p), [x, z, y] = [[0.21, 0.145, 0.42], [0.245, 0.175, 0.35], [0.268, 0.198, 0.18], [0.278, 0.208, -0.03], [0.265, 0.195, -0.05], [0.21, 0.14, -0.03]][Math.round(v * 5)];
				return { x: x * w * sin(g), y, z: z * w * cos(g) };
			})), shirt); on(patch("inao", 0.5, 0.42, -0.02, 0.02), accent); band(0.62, 0.8, dark); break;
		case "shirt": collar(paler); b.box(0.034, 0.42, 0.01, paler, { y: 0.26, z: 0.169 }, 0.004, TORSO); buttons(4, dark); b.box(0.085, 0.075, 0.012, dark, chest(0.55, 0.2, 0.002), 0.006, TORSO); break;
		case "blazer": // vest khoác, áo thun trong, ve áo dài
			band(1.5, 1.62, accent); on(open("blazer", 0.028, el => 0.12 + 0.5 * smooth((el + 0.25) / 1.1)), main); b.ball(0.016, C.ink, chest(0.12, -0.45, 0.03), TORSO, 6);
			for (const s of [-1, 1]) b.box(0.07, 0.26, 0.018, dark, { ...chest(s * 0.42, 0.42, 0.034), rz: s * 0.34 }, 0.008, TORSO).box(0.065, 0.02, 0.016, dark, chest(s * 0.85, -0.5, 0.03), 0.006, TORSO); break;
		case "jacket": // khoác mở, ve áo, hai túi
			band(1.35, 1.6, accent); on(open("khoac", 0.03, el => 0.42 + 0.2 * smooth(el)), main);
			for (const s of [-1, 1]) { b.box(0.075, 0.2, 0.02, dark, { ...chest(s * 0.48, 0.42, 0.036), rz: s * 0.25 }, 0.01, TORSO).box(0.065, 0.025, 0.02, dark, chest(s * 0.85, -0.4, 0.034), 0.01, TORSO); }
			break;
		case "dress": band(1.86, 2.02, accent, 1.04); for (const [az, el] of [[0.1, 0.5], [-0.5, 0.25], [0.55, 0.15], [0, -0.1], [-0.95, 0.5], [0.95, 0.55]]) b.ball(0.02, LIGHT, { ...chest(az, el, 0), sz: 0.4 }, TORSO, 7); break;
		case "sweater": // len cổ lọ, dải quả trám
			on(ring(0.108, 0.042, 5, 14), dark, { y: 0.56, rx: PI / 2 }); band(1.24, 1.72, LIGHT, 1.03);
			for (let i = 0; i < 7; i++) on(mold("tram", () => new THREE.OctahedronGeometry(0.045).scale(0.8, 1.15, 0.25)), i % 2 ? accent : dark, chest((i - 3) * 0.42, 0.06, 0.008));
			break;
		case "plaid": // ca rô mặc ngoài, xắn tay
			for (const y of [0.9, 1.35, 1.8, 2.25]) band(y, y + 0.08, dark, 1.02);
			for (const az of [-1.05, -0.4, 0.4, 1.05]) on(mold(`soc${az}`, () => sheet(1, 6, (u, v) => onBlob(CHEST, az + (u - 0.5) * 0.12 , mix(1, -1.05, v), 0.008))), paler);
			collar(shirt); buttons(4, LIGHT); break;
		case "bomber": // thân màu, tay sáng, bo sọc
			b.box(0.016, 0.42, 0.012, LIGHT, { y: 0.26, z: 0.172 }, 0.005, TORSO); on(ring(0.112, 0.024, 4, 14), LIGHT, { y: 0.545, z: 0.006, rx: PI / 2 + 0.2 }); band(2.32, 2.42, LIGHT, 1.04); spark(b, 0.06, LIGHT, chest(0.62, 0.35, 0.006), TORSO); break;
		case "polo": collar(LIGHT); b.box(0.05, 0.13, 0.01, LIGHT, { y: 0.43, z: 0.166, rx: -0.12 }, 0.004, TORSO).ball(0.012, dark, { y: 0.45, z: 0.17 }, TORSO, 6).ball(0.012, dark, { y: 0.4, z: 0.176 }, TORSO, 6); band(1.45, 1.75, LIGHT); break;
		case "puffer": // áo phao không tay: mấy khoanh phồng
			for (const [y, k] of [[0.36, 0.86], [0.24, 0.98], [0.12, 1]]) on(mass(0.285 * k, 0.085, 0.215 * k, 2.6, 17), main, { y: y + 0.03 }); on(ring(0.13, 0.045, 5, 14), main, { y: 0.52, rx: PI / 2 + 0.1 }); b.box(0.02, 0.36, 0.012, dark, { y: 0.27, z: 0.212 }, 0.005, TORSO); break;
		case "anorak": // áo gió phối hai màu, khoá kéo nửa ngực
			band(0, 1.28, accent, 1.05); band(1.28, 1.42, LIGHT, 1.06); on(ring(0.115, 0.04, 5, 14), accent, { y: 0.545, rx: PI / 2 + 0.12 }); b.box(0.018, 0.17, 0.012, LIGHT, { y: 0.44, z: 0.17, rx: -0.12 }, 0.005, TORSO); break;
	}
	// Gấu áo (hay cạp quần nếu áo bỏ trong) rộng hơn hông một chút: xoay người kiểu gì mép vẫn thẳng, không cắt răng cưa vào quần.
	if (!["oversize", "jacket", "blazer"].includes(outfit)) on(mold("gau", () => sheet(12, 3, (u, v) => {
		const g = u * 2 * PI, k = v > 0.9 ? 0.8 : 0.955 + 0.13 * v, w = (abs(sin(g)) ** 2.6 + abs(cos(g)) ** 2.6) ** (-1 / 2.6) * k;
		return { x: 0.25 * w * sin(g), y: mix(0.115, -0.04, min(1, v * 1.5)), z: 0.18 * w * cos(g) };
	})), outfit === "tie" || outfit === "vest" ? tint(l.pants, "#2a2430", 0.35) : ["shirt", "plaid", "polo", "puffer", "dress"].includes(outfit) ? (outfit === "puffer" ? LIGHT : shirt) : dark);
	if (l.apron) { // tạp dề: yếm trước ngực, vạt che đùi, túi
		on(patch("tapde", 0.8, 0.45, -1.1, 0.022), l.apron); b.add(flap(0.3, 0.215), l.apron, {}, FRONT).box(0.16, 0.1, 0.02, tint(l.apron, "#3a2f3d", 0.18), { y: -0.1, z: 0.19 }, 0.012, FRONT); on(ring(0.118, 0.014, 4, 14), l.apron, { y: 0.53, z: 0.01, rx: PI / 2 + 0.3 });
	}
	if (l.bag) { // balo mỏng, để ngồi ghế không cấn lưng
		b.box(0.3, 0.34, 0.11, accent, { y: 0.27, z: -0.215 }, 0.045, PACK).box(0.2, 0.13, 0.05, tint(accent, "#3a2f3d", 0.18), { y: 0.2, z: -0.275 }, 0.01, PACK);
		for (const s of [-1, 1]) b.add(mold(`quai${s}`, () => sheet(2, 7, (u, v) => { const g = mix(-0.15, PI, v); return { x: s * (0.145 + (u - 0.5) * 0.045), y: 0.26 + 0.265 * sin(g), z: 0.186 * cos(g) }; })), tint(accent, "#3a2f3d", 0.18), {}, PACK);
	}
	// Dây thẻ treo ở cổ, tự đung đưa. Dây thẻ của thực tập sinh mang màu của người giao việc.
	const hang = (g: THREE.BufferGeometry, c: Color, at: At) => b.add(g, c, { ...at, y: at.y! - COLLAR.y, z: at.z! - COLLAR.z }, HANG), z = outfit === "puffer" || outfit === "oversize" ? 0.035 : 0, badge = l.badge || !!mark;
	if (badge) {
		const w = mark ? 0.036 : 0.02;
		for (const s of [-1, 1]) hang(slab(w, 0.3, 0.01), mark ?? C.clay, { x: s * 0.058, y: 0.38, z: 0.17 + z, rz: -s * 0.36, rx: -0.1 });
		b.box(0.13, 0.16, 0.018, "#ffffff", { y: 0.185 - COLLAR.y, z: 0.188 + z - COLLAR.z }, 0.012, HANG).box(0.13, mark ? 0.045 : 0.014, 0.004, mark ?? C.steel, { y: 0.128 - COLLAR.y, z: 0.198 + z - COLLAR.z }, 0.002, HANG);
		spark(b, 0.042, C.clay, { y: 0.205 - COLLAR.y, z: 0.199 + z - COLLAR.z }, HANG);
	}

	// Hông, tay, chân. Mỗi khúc dài theo -Y tính từ khớp.
	const skirt = l.bottom === "skirt", short = l.bottom === "short", cloth = outfit === "dress" ? shirt : l.pants, cargo = l.bottom === "cargo", roomy = cargo ? 1.14 : 1;
	b.add(skirt ? mass(0.2, 0.15, 0.135, CHEST.p, 14) : mass(0.222, 0.15, 0.162, CHEST.p, 22), cloth, { y: 0.015 }, HIPS); // cùng số cạnh với thân thì gấu áo mới thẳng
	const bare = tint(skin, "#ffffff", 0.06), shin = skirt || short ? bare : cloth;
	for (const [arm, leg, foot, s] of [[ARM_L, LEG_L, FOOT_L, 1], [ARM_R, LEG_R, FOOT_R, -1]]) {
		b.pill(bareArms ? 0.066 : 0.078, UPPER, bareArms ? skin : sleeve, { y: -UPPER / 2 }, arm);
		if (bareArms) b.cyl(outfit === "dress" ? 0.1 : wideSleeve ? 0.092 : 0.082, outfit === "dress" ? 0.085 : wideSleeve ? 0.128 : 0.096, outfit === "dress" ? 0.13 : wideSleeve ? 0.27 : 0.2, base, { y: outfit === "dress" ? -0.05 : wideSleeve ? -0.125 : -0.09 }, 11, arm).ball(outfit === "dress" ? 0.102 : wideSleeve ? 0.0925 : 0.0825, base, {}, arm, 10);
		if (outfit === "polo") b.cyl(0.1, 0.1, 0.03, LIGHT, { y: -0.18 }, 11, arm);
		b.cyl(bareArms || outfit === "plaid" ? 0.064 : 0.078, bareArms || outfit === "plaid" ? 0.054 : 0.07, LOWER - 0.04, bareArms || outfit === "plaid" ? skin : sleeve, { y: -LOWER / 2 + 0.02 }, 9, arm + 1);
		if (!bareArms) b.cyl(outfit === "plaid" ? 0.088 : 0.08, 0.08, 0.05, cuff, { y: outfit === "plaid" ? -0.06 : -LOWER + 0.07 }, 9, arm + 1);
		b.add(mass(0.068, 0.082, 0.06, 2.2, 11), skin, { y: -LOWER }, arm + 1).add(mass(0.024, 0.042, 0.026, 2, 8), skin, { x: -s * 0.055, y: -LOWER + 0.015, z: 0.035, rz: -s * 0.5 }, arm + 1);
		if (skirt) b.add(mass(0.122, 0.15, 0.122, 3, 10, -0.1), cloth, { y: -0.17 }, leg).pill(0.075, THIGH - 0.06, shin, { y: -THIGH / 2 - 0.03 }, leg);
		else if (short) b.cyl(0.102, 0.122, 0.27, cloth, { y: -0.15 }, 11, leg).ball(0.103, cloth, {}, leg, 10).pill(0.078, THIGH - 0.06, shin, { y: -THIGH / 2 - 0.03 }, leg);
		else b.pill(0.1, THIGH, cloth, { y: -THIGH / 2, sx: roomy, sz: 1.04 * roomy }, leg);
		if (cargo) b.box(0.04, 0.13, 0.12, tint(cloth, "#2a2430", 0.16), { x: s * 0.108, y: -0.24, z: 0.01 }, 0.02, leg);
		b.cyl(skirt || short ? 0.073 : 0.096, skirt || short ? 0.06 : 0.088, SHIN - 0.02, shin, { y: -SHIN / 2, sx: roomy, sz: roomy }, 10, leg + 1);
		if (skirt || short) b.cyl(0.066, 0.066, 0.1, LIGHT, { y: -SHIN + 0.04 }, 9, leg + 1);
		b.add(mass(0.088, 0.068, 0.145, 2.5, 12), l.shoes, { y: -0.008, z: 0.045 }, foot).add(mass(0.093, 0.022, 0.152, 2.8, 10), tint(l.shoes, l.shoes === SHOES[0] ? "#d97757" : "#fff3e2", 0.75), { y: -0.055, z: 0.046 }, foot);
	}
	if (skirt) b.add(mold("vay", () => sheet(16, 6, (u, v) => { // cạp váy cùng khuôn với gấu áo nên chui gọn dưới áo
		const g = u * 2 * PI, w = (abs(sin(g)) ** 2.4 + abs(cos(g)) ** 2.4) ** (-1 / 2.4), [x, z, y] = [[0.17, 0.12, 0.05], [0.195, 0.135, 0], [0.222, 0.16, -0.045], [0.25, 0.2, -0.12], [0.28, 0.262, -0.265], [0.268, 0.25, -0.275], [0.2, 0.185, -0.2]][Math.round(v * 6)];
		return { x: x * w * sin(g), y, z: z * w * cos(g) };
	})), cloth, {}, SKIRT);
	return { apron: !!l.apron, hem: skirt, neck: badge };
}

function buildFace(b: Body, l: Look) {
	const { skin, hair, hairColor } = l, H = HEAD_Y, full = l.beard === "full", hidden = ["bob", "long", "halfup", "hime", "wavy", "locks", "layer"].includes(hair);
	const eye = (at: At): At => ({ ...at, y: at.y! - EYE_Y });
	b.add(mass(HEAD.a, HEAD.b, HEAD.c, HEAD.p, hair === "bald" || hair === "elder" ? 36 : 26), skin, { y: H }, SKULL);
	for (const s of [-1, 1]) {
		if (!hidden) b.add(mass(0.045, 0.07, 0.06, 2, 10), skin, { x: s * 0.365, y: H - 0.035, z: -0.01 }, SKULL).add(mass(0.02, 0.04, 0.034, 2, 8), tint(skin, "#d9695a", 0.3), { x: s * 0.397, y: H - 0.035, z: 0.008 }, SKULL);
		b.add(mass(0.047, 0.07, 0.022, 2, 15), "#33242b", eye(onHead(s * 0.37, EYE_EL)), EYES).add(mass(0.017, 0.02, 0.01, 2, 9), "#ffffff", eye(onHead(s * 0.37 + 0.045, EYE_EL + 0.085, 0.019)), GLINT);
		b.add(mass(0.05, 0.03, 0.006, 2, 10), tint(skin, "#ee7468", 0.3), onHead(s * 0.7, -0.33, 0.001), SKULL);
		b.add(rod(0.0125, 0.06, 1, 5), tint(hairColor, "#33242b", 0.35), { ...onHead(s * 0.38, 0.2, 0.007), rz: PI / 2 - s * 0.16 }, SKULL);
		if (full || l.beard === "moustache") b.add(mass(0.07, 0.028, 0.026, 2, 8), tint(hairColor, "#ffffff", 0.06), { ...onHead(s * 0.17, -0.27, full ? 0.03 : 0.012), rz: -s * 0.3 }, SKULL);
	}
	b.add(mass(0.026, 0.021, 0.024, 2, 8), tint(skin, "#e0705c", 0.22), onHead(0, -0.2, 0.008), SKULL);
	b.add(mold("mieng", () => { const m = new THREE.Shape(); m.moveTo(-0.058, 0.012); m.quadraticCurveTo(0, -0.032, 0.058, 0.012); m.quadraticCurveTo(0, -0.066, -0.058, 0.012); return new THREE.ShapeGeometry(m, 5); }), "#8a3a3a", { rx: MOUTH_AT.rx, z: full ? 0.036 : 0 }, MOUTH_B);
	if (full) b.add(cap("rau", az => line(az, [[0, -0.27], [0.5, -0.24], [0.95, -0.12], [1.25, 0.22], [1.55, 0.2], [1.8, -0.75], [PI, -0.9]]), az => 0.036 * smooth((1.9 - abs(az)) * 4) - 0.01, 15, -1), hairColor, {}, SKULL);
	if (l.beard === "goatee") b.add(mass(0.075, 0.06, 0.04, 2, 11), hairColor, onHead(0, -0.76, 0.005), SKULL);
	if (l.glasses !== "none") {
		const frame = [C.ink, "#a8553c", "#caa04a", "#4f7f9d"][l.seed & 3], round = l.glasses === "round";
		for (const s of [-1, 1]) b.add(round ? ring(0.093, 0.0125, 3, 14) : mold("vuong", () => new THREE.TorusGeometry(0.115, 0.014, 4, 4).rotateZ(PI / 4).scale(1.12, 0.92, 1)), frame, onHead(s * 0.37, EYE_EL, 0.034), SKULL).add(slab(0.018, 0.018, 0.25), frame, { x: s * 0.352, y: EYE_Y + 0.015, z: 0.16, ry: -s * 0.34 }, SKULL);
		b.add(slab(0.07, 0.02, 0.018), frame, { y: EYE_Y + 0.02, z: 0.382 }, SKULL);
	}
	if (l.headset) {
		b.add(ring(0.42, 0.026, 5, 14, PI), C.dark, { y: H - 0.02, z: -0.02, sy: hair === "bald" || hair === "buzz" ? 0.92 : 1.2 }, SKULL);
		for (const s of [-1, 1]) b.add(mass(0.055, 0.1, 0.1, 2.6, 14), l.accent, { x: s * 0.42, y: H - 0.03, z: -0.01 }, SKULL).add(mass(0.03, 0.115, 0.115, 2.6, 13), C.dark, { x: s * 0.385, y: H - 0.03, z: -0.01 }, SKULL);
	}
}

/** Đo trên lưới đã dựng: điện thoại áp tai trái cách tâm đầu bao xa, và tay ôm đầu phải cách tâm đầu bao xa để không lún vào tóc. */
function reach(g: THREE.BufferGeometry) {
	const P = g.attributes.position, B = g.attributes.skinIndex;
	let ear = 0.4, bulk = 0.36;
	for (let i = 0; i < P.count; i++) {
		if (B.getX(i) !== SKULL) continue;
		const x = P.getX(i), y = P.getY(i) - HEAD_Y, z = P.getZ(i), d = Math.hypot(x, y, z);
		if (abs(y + 0.07) < 0.11 && abs(z - 0.045) < 0.1) ear = max(ear, x);
		if ((abs(x) * 0.335 + y * 0.29 + z * 0.15) / (d * 0.468) > 0.9) bulk = max(bulk, d);
	}
	return { ear: ear + 0.012, bulk: bulk + 0.05 };
}
/** Mặt sau của một khúc xương trên lưới: trong mỗi ô ngang, cao giữ một điểm xa nhất về phía sau. Ghi x, y, z nối nhau; dùng để đặt người khớp mặt vải võng. */
function rear(g: THREE.BufferGeometry, bone: number) {
	const P = g.attributes.position, B = g.attributes.skinIndex, far = new Map<number, number>(), out: number[] = [];
	for (let i = 0; i < P.count; i++) if (B.getX(i) === bone && P.getZ(i) < 0) {
		const at = Math.round(P.getX(i) / 0.1) * 100 + Math.round(P.getY(i) / 0.07), was = far.get(at);
		if (was === undefined || P.getZ(i) < P.getZ(was)) far.set(at, i);
	}
	for (const i of far.values()) out.push(P.getX(i), P.getY(i), P.getZ(i));
	return out;
}
export interface Shape { geometry: THREE.BufferGeometry; look: Look; tail: boolean; mane: boolean; hem: boolean; apron: boolean; neck: boolean; ear: number; bulk: number; back: number[][] }
/** `mark` là màu dây thẻ của thực tập sinh. */
export function buildShape(l: Look, mark?: string): Shape {
	const b = new Body();
	buildFace(b, l);
	buildHair(b, l);
	const cloth = buildBody(b, l, mark);
	const geometry = b.geometry();
	return { geometry: release(geometry), look: l, tail: l.hair === "ponytail", mane: ["long", "halfup", "hime"].includes(l.hair), ...cloth, ...reach(geometry), back: [HIPS, TORSO, SKULL].map(i => rear(geometry, i)) };
}
