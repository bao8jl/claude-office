// Dáng người ngoài phố: mỗi kiểu một lưới khớp xương nhẹ (khoảng 600 tam giác) và cách đi riêng.
import * as THREE from "three";
import { Kit, mix, type Color } from "./outside-kit.ts";
import { C } from "./palette.ts";

/** Số thứ tự góc khớp trong tư thế (12 góc). Chân tay: âm là đưa ra trước; gối: dương là gập. */
export const P = { legL: 0, legR: 1, kneeL: 2, kneeR: 3, armL: 4, armR: 5, elbowL: 6, elbowR: 7, look: 8, nod: 9, twist: 10, bow: 11 } as const;
export const HIP = 0.58, KNEE = 0.3, SHOULDER = 1, ELBOW = 0.79, HAND = 0.6;
const SKIN = "#e9b48c", SKIN2 = "#d99c72", HAIR = "#33282c", BROWN = "#6b4433", GREY = "#cfcaca", BLACK = mix(C.ink, C.dark, 0.5), NAVY = mix(C.indigo, C.ink, 0.45), DENIM = mix(C.indigo, C.steel, 0.35), CREAM = C.cream;

// Khối cơ bản, pháp tuyến mềm nên ít cạnh vẫn tròn
const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const lathe = (pts: number[][], n: number) => flat(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n));
const LIMB = lathe([[0, 0], [0.86, 0.06], [1, 0.94], [0, 1.04]], 5);
const BLOB = flat(new THREE.SphereGeometry(1, 6, 4)), BEAD = flat(new THREE.SphereGeometry(1, 5, 3)), HEAD = flat(new THREE.SphereGeometry(1, 10, 6));
const CAP = flat(new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.6));
const DOT = flat(new THREE.CircleGeometry(1, 6));
const TORSO = lathe([[0, 0], [0.165, 0.02], [0.19, 0.14], [0.178, 0.3], [0.2, 0.42], [0.13, 0.55], [0, 0.58]], 8);
const SKIRT = lathe([[0, 0.02], [0.3, 0], [0.25, 0.2], [0.205, 0.42]], 9);

/** Ống thon từ điểm này tới điểm kia. */
export function tube(k: Kit, a: number[], b: number[], r: number, color: Color) {
	const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), side = Math.hypot(d.x, d.z);
	k.put(LIMB, color, a[0], a[1], a[2], r, l, r, Math.atan2(side, d.y), side < 1e-6 ? 0 : Math.atan2(d.x, d.z));
}
export const blob = (k: Kit, r: number, color: Color, x: number, y: number, z: number, sy = 1, sz = 1, rx = 0) => k.put(r < 0.066 ? BEAD : BLOB, color, x, y, z, r, r * sy, r * sz, rx);

export interface Look {
	top?: Color; legs?: Color; sleeve?: "long" | "short"; shorts?: boolean; shoes?: Color; skin?: Color;
	hair?: "short" | "bob" | "bun" | "pony" | "long" | "curly"; hairColor?: Color; hat?: "helmet" | "cap" | "band" | "visor" | "phones" | "hood"; hatColor?: Color;
	/** Váy liền hoặc chân váy. */
	skirt?: Color; scarf?: boolean; bag?: Color; vest?: Color; badge?: boolean; tote?: Color;
	/** Đồ cầm tay phải. */
	hold?: "coffee" | "boba" | "phone" | "box";
	arms?: boolean;
}
/** Một người đứng, gốc ở giữa hai bàn chân, mặt nhìn +z, cao 1,62. */
export function figure(k: Kit, o: Look = {}) {
	const top = o.top ?? "A", legs = o.legs ?? "B", skin = o.skin ?? SKIN, shoes = o.shoes ?? CREAM;
	k.spine = false;
	for (const [i, s] of [1, -1].entries()) {
		const x = s * 0.095, hip = [HIP, 0, 1 + i];
		k.bone(hip); tube(k, [x, KNEE - 0.02, 0], [x, HIP + 0.05, 0], 0.092, legs);
		k.bone([KNEE, 0, 3 + i], hip);
		tube(k, [x, 0.06, 0], [x, KNEE + 0.04, 0], 0.074, o.shorts ? skin : legs);
		blob(k, 0.088, shoes, x, 0.05, 0.035, 0.62, 1.5);
	}
	k.bone();
	if (o.skirt) k.put(SKIRT, o.skirt, 0, 0.3, 0, 0.92, 1, 0.86);
	k.spine = true;
	k.put(TORSO, top, 0, 0.52, 0, 1, 1, 0.8);
	if (o.vest) k.put(TORSO, o.vest, 0, 0.545, 0, 1.06, 0.9, 0.88).box(0.385, 0.04, 0.315, CREAM, 0, 0.7, 0);
	if (o.badge) k.box(0.02, 0.26, 0.02, C.clay, 0.05, 0.8, 0.158, 0, -0.1, 0.2).box(0.02, 0.26, 0.02, C.clay, -0.05, 0.8, 0.158, 0, -0.1, -0.2).box(0.1, 0.13, 0.02, C.white, 0, 0.69, 0.165);
	if (o.scarf) k.put(CAP, C.bad, 0, 1.0, 0.005, 0.15, 0.1, 0.14).box(0.06, 0.2, 0.03, C.bad, 0.03, 0.8, 0.175, 0, -0.1, 0.14).box(0.06, 0.17, 0.03, C.bad, -0.04, 0.83, 0.17, 0, -0.1, -0.2);
	if (o.bag) { k.box(0.29, 0.36, 0.15, o.bag, 0, 0.62, -0.23).box(0.21, 0.14, 0.05, mix(C.cream, C.steel, 0.3), 0, 0.66, -0.32); for (const s of [1, -1]) k.box(0.045, 0.36, 0.03, o.bag, s * 0.12, 0.7, 0.15, 0, -0.1); }
	if (o.tote) k.box(0.07, 0.26, 0.24, o.tote, 0.29, 0.46, -0.03).bar([0.27, 0.7, -0.03], [0.17, 1.05, 0], 0.025, o.tote);
	if (o.arms !== false) {
		arm(k, 1, top, o.sleeve === "long" ? top : skin, skin);
		arm(k, -1, top, o.sleeve === "long" ? top : skin, skin, o.hold);
	}
	head(k, skin, o);
	k.spine = false; k.bone();
}
function arm(k: Kit, s: number, sleeve: Color, fore: Color, skin: Color, hold?: Look["hold"]) {
	const i = s > 0 ? 0 : 1, shoulder = [SHOULDER, 0, 5 + i], x = s * 0.255;
	k.bone(shoulder); tube(k, [x, ELBOW - 0.02, 0], [s * 0.19, SHOULDER + 0.02, 0], 0.066, sleeve);
	k.bone([ELBOW, 0, 7 + i], shoulder);
	tube(k, [x, HAND, 0], [s * 0.252, ELBOW + 0.02, 0], 0.054, fore);
	blob(k, 0.062, skin, x, HAND - 0.015, 0.01);
	// Đồ cầm hướng theo cẳng tay: tay co lên thì ly đứng thẳng
	if (hold === "phone") k.box(0.09, 0.03, 0.17, BLACK, x + 0.02, HAND - 0.09, 0.02, 0, 0.35).box(0.075, 0.012, 0.145, C.sky, x + 0.02, HAND - 0.066, 0.028, 0, 0.35);
	else if (hold === "box") k.box(0.3, 0.3, 0.24, mix(C.woodLight, C.cream, 0.15), x + 0.2, HAND - 0.12, 0.16).box(0.06, 0.305, 0.245, C.mustard, x + 0.2, HAND - 0.122, 0.16);
	else if (hold) k.cyl(0.05, 0.05, 0.02, CREAM, x, HAND - 0.02, 0.15, 7, Math.PI / 2).cyl(0.062, 0.045, 0.17, hold === "boba" ? mix(C.woodLight, C.rose, 0.4) : C.cream, x, HAND - 0.02, 0, 7, Math.PI / 2).cyl(0.054, 0.053, 0.06, hold === "boba" ? BROWN : C.clay, x, HAND - 0.02, 0.05, 7, Math.PI / 2);
	k.bone();
}
function head(k: Kit, skin: Color, { hair = "short", hairColor = HAIR, hat, hatColor = C.cream }: Look) {
	k.bone([1.1, 0, 10], [0, 0, 49]);
	k.put(HEAD, skin, 0, 1.34, 0.01, 0.262, 0.25, 0.25);
	for (const s of [1, -1]) {
		k.put(DOT, C.ink, s * 0.092, 1.325, 0.251, 0.03, 0.044, 1, -0.02, s * 0.36);
		k.put(DOT, C.rose, s * 0.15, 1.262, 0.216, 0.036, 0.024, 1, 0.25, s * 0.62);
		if (hat !== "helmet" && hat !== "hood" && hair !== "bob" && hair !== "long") blob(k, 0.05, skin, s * 0.255, 1.31, -0.01);
	}
	if (hat === "helmet") { k.put(CAP, hatColor, 0, 1.37, -0.02, 0.305, 0.3, 0.31, -0.24).box(0.34, 0.03, 0.12, BLACK, 0, 1.44, 0.27, 0, 0.25); return; }
	k.put(CAP, hat === "hood" ? hatColor : hairColor, 0, 1.355, -0.012, 0.288, 0.282, 0.292, -0.5);
	if (hair === "bob") k.put(BLOB, hairColor, 0, 1.24, -0.12, 0.27, 0.2, 0.17);
	if (hair === "long") k.put(BLOB, hairColor, 0, 1.13, -0.15, 0.255, 0.33, 0.14, 0.1);
	if (hair === "bun") blob(k, 0.11, hairColor, 0, 1.56, -0.16);
	if (hair === "curly") for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; blob(k, 0.125, hairColor, Math.cos(a) * 0.19, 1.47 + (i % 2) * 0.05, -0.06 + Math.sin(a) * 0.17); }
	if (hair === "pony") { blob(k, 0.075, hairColor, 0, 1.44, -0.3); tube(k, [0, 1.1, -0.36], [0, 1.44, -0.3], 0.07, hairColor); }
	if (hat === "cap") k.put(CAP, hatColor, 0, 1.39, -0.01, 0.302, 0.272, 0.304, -0.12).box(0.3, 0.03, 0.2, hatColor, 0, 1.43, 0.3, 0, 0.12);
	if (hat === "visor") k.cyl(0.29, 0.29, 0.06, hatColor, 0, 1.43, -0.02, 11, -0.12).box(0.36, 0.025, 0.24, hatColor, 0, 1.45, 0.32, 0, 0.15);
	if (hat === "band") k.cyl(0.287, 0.287, 0.05, hatColor, 0, 1.44, -0.02, 11, -0.18);
	if (hat === "phones") { k.put(CAP, hatColor, 0, 1.37, -0.02, 0.3, 0.285, 0.045); for (const s of [1, -1]) blob(k, 0.075, hatColor, s * 0.275, 1.32, -0.02); }
}

/** Người quét rác: chổi dài nằm theo eo, cả thân trên đưa qua đưa lại khi quét. */
function broom(k: Kit) {
	k.spine = true;
	tube(k, [0.1, 0.14, 0.62], [-0.12, 1.06, 0.2], 0.022, C.woodLight);
	k.put(LIMB, C.leaf, 0.115, 0.02, 0.7, 0.17, 0.3, 0.06, -0.5);
	for (const [s, y, z] of [[1, 0.62, 0.4], [-1, 0.86, 0.3]]) { tube(k, [s * 0.02 - 0.02, y, z], [s * 0.19, 1, 0], 0.06, "A"); blob(k, 0.06, SKIN2, s * 0.02 - 0.02, y, z + 0.01); }
	k.spine = false;
}
/** Xe nôi đẩy trước mặt, bé đội mũ ngồi trong. */
function stroller(k: Kit) {
	const z = 0.78;
	k.put(BLOB, "B", 0, 0.52, z, 0.25, 0.2, 0.34).put(CAP, "B.8", 0, 0.6, z - 0.12, 0.26, 0.32, 0.26, -0.35);
	blob(k, 0.13, SKIN, 0, 0.7, z + 0.06); k.put(CAP, C.mustard, 0, 0.72, z + 0.05, 0.14, 0.13, 0.14, -0.4);
	for (const s of [1, -1]) {
		k.put(DOT, C.ink, s * 0.045, 0.7, z + 0.19, 0.016, 0.022, 1);
		k.bar([s * 0.22, 0.12, z + 0.26], [s * 0.2, 0.85, 0.3], 0.028, BLACK).bar([s * 0.22, 0.12, z - 0.2], [s * 0.2, 0.5, z + 0.1], 0.028, BLACK);
		for (const w of [0.26, -0.2]) { k.bone([0.1, z + w, 5]); k.torus(0.08, 0.026, BLACK, s * 0.24, 0.1, z + w, 8, Math.PI / 2).box(0.02, 0.14, 0.03, C.steel, s * 0.24, 0.03, z + w); k.bone(); }
		tube(k, [s * 0.2, 0.84, 0.28], [s * 0.19, 1, 0], 0.06, "A"); blob(k, 0.06, SKIN, s * 0.18, 0.85, 0.3);
	}
	k.box(0.46, 0.035, 0.035, BLACK, 0, 0.84, 0.3);
}

/** Cách đi: biên độ chân, gập gối, đánh tay, khuỷu tay, chúi người, nhún, tốc độ (đơn vị/giây) và cỡ người. */
export interface Gait { leg: number; knee: number; arm: number; elbow: number; lean: number; hop: number; speed: number; size: number }
const WALK: Gait = { leg: 0.46, knee: 0.75, arm: 0.42, elbow: -0.35, lean: 0.03, hop: 0, speed: 1.2, size: 1.06 };
export interface Kind { cap: number; gait: Gait; tops: Color[]; lows: Color[]; build: (k: Kit) => void;
	/** Tay phải cầm đồ: vai và khuỷu giữ yên ở góc này khi đi. */
	carry?: [number, number] }
const soft = (l: string[], w = 0.14) => l.map(c => mix(c, C.cream, w)), PANTS = [C.ink, NAVY, DENIM, mix(C.steel, C.ink, 0.45), mix(C.leafDark, C.steel, 0.5)];
const CUP: [number, number] = [-0.42, -1.3], READ: [number, number] = [-0.62, -1.25];
export const KINDS = {
	man: { cap: 7, gait: WALK, tops: soft([C.white, C.sky, C.teal, C.mustard, C.clay, C.steel]), lows: PANTS, build: k => figure(k) },
	hoodie: { cap: 5, gait: { ...WALK, size: 1.04 }, tops: soft([C.plum, C.leaf, C.steel, C.clay, C.indigo]), lows: [C.ink, DENIM, mix(C.steel, C.cream, 0.3)], carry: CUP, build: k => { figure(k, { sleeve: "long", hat: "phones", hatColor: C.white, hold: "coffee" }); k.put(CAP, "A.85", 0, 1.02, -0.1, 0.19, 0.13, 0.16, -0.5); } },
	office: { cap: 5, gait: { ...WALK, speed: 1.35 }, tops: [C.white, mix(C.sky, C.white, 0.4), mix(C.rose, C.white, 0.55), mix(C.teal, C.white, 0.5)], lows: [C.ink, NAVY, mix(C.steel, C.ink, 0.35)], carry: READ, build: k => figure(k, { sleeve: "long", badge: true, bag: C.dark, shoes: BROWN, hold: "phone" }) },
	dress: { cap: 5, gait: { ...WALK, leg: 0.4, speed: 1.1, size: 1 }, tops: soft([C.coral, C.mustard, C.teal, C.rose, C.sky, C.white]), lows: [HAIR, BROWN, HAIR, mix(C.wood, C.clay, 0.4)], build: k => figure(k, { skirt: "A", legs: SKIN, hair: "long", hairColor: "B", tote: C.cream, skin: SKIN }) },
	boba: { cap: 5, gait: { ...WALK, leg: 0.42, speed: 1.1, size: 0.96 }, tops: soft([C.white, C.rose, C.leaf, C.plum, C.mustard]), lows: [C.ink, DENIM, mix(C.wood, C.cream, 0.4), C.white], carry: CUP, build: k => figure(k, { skirt: "B", legs: SKIN, hair: "bob", hairColor: BROWN, hold: "boba", shoes: C.white }) },
	pupil: { cap: 7, gait: { ...WALK, leg: 0.55, arm: 0.6, speed: 1.3, size: 0.76 }, tops: [C.coral, C.teal, C.mustard, C.rose, C.sky, C.leaf], lows: [HAIR], build: k => figure(k, { top: C.white, legs: NAVY, scarf: true, bag: "A" }) },
	granny: { cap: 3, gait: { ...WALK, leg: 0.27, knee: 0.4, arm: 0.3, elbow: -0.7, lean: 0.12, speed: 0.6, size: 0.9 }, tops: soft([C.plum, C.rose, C.teal, C.leaf], 0.2), lows: [C.plum], build: k => { figure(k, { legs: "A.92", hair: "curly", hairColor: GREY, sleeve: "long", skin: SKIN2, shoes: C.plum }); k.spine = true; for (let i = 0; i < 9; i++) { const a = i * 2.4; blob(k, 0.03, C.cream, Math.sin(a) * 0.17, 0.62 + i * 0.04, Math.cos(a) * 0.145, 1, 0.5); } k.spine = false; } },
	elder: { cap: 5, gait: { ...WALK, leg: 0.36, arm: 0.34, speed: 0.9, size: 1 }, tops: [mix(C.cream, C.sky, 0.7), C.white, mix(C.cream, C.leaf, 0.65), mix(C.cream, C.teal, 0.6)], lows: [NAVY, mix(C.steel, C.ink, 0.4), mix(C.woodDark, C.wood, 0.4)], build: k => figure(k, { shorts: true, hairColor: GREY, shoes: C.white, skin: SKIN2 }) },
	kid: { cap: 4, gait: { ...WALK, leg: 0.8, knee: 1.25, arm: 0.95, elbow: -1.1, lean: 0.12, hop: 0.07, speed: 2.1, size: 0.64 }, tops: soft([C.mustard, C.coral, C.leaf, C.sky], 0.05), lows: [C.indigo, C.clay, C.teal], build: k => figure(k, { shorts: true, shoes: C.bad, hat: "cap", hatColor: "B" }) },
	runner: { cap: 5, gait: { leg: 0.82, knee: 1.55, arm: 0.8, elbow: -1.65, lean: 0.17, hop: 0.075, speed: 2.7, size: 1.05 }, tops: [C.alert, C.teal, C.mustard, C.rose], lows: [C.ink, C.indigo], build: k => figure(k, { shorts: true, shoes: C.white, hat: "band", hatColor: C.white, hair: "pony" }) },
	mother: { cap: 2, gait: { ...WALK, leg: 0.36, arm: 0, speed: 0.9, size: 1 }, tops: soft([C.leaf, C.coral, C.sky]), lows: [C.teal, C.plum, C.steel], build: k => { figure(k, { legs: DENIM, hair: "bun", hairColor: BROWN, arms: false }); stroller(k); } },
	sweeper: { cap: 1, gait: { ...WALK, leg: 0.2, knee: 0.3, arm: 0, speed: 0.36, size: 1 }, tops: [NAVY], lows: [NAVY], build: k => { figure(k, { vest: C.alert, hat: "cap", hatColor: C.alert, arms: false, skin: SKIN2, hair: "bob" }); broom(k); } },
	driver: { cap: 3, gait: WALK, tops: [C.good, C.good, C.alert], lows: [C.ink, DENIM], carry: READ, build: k => { figure(k, { sleeve: "long", hold: "phone" }); k.spine = true; k.box(0.41, 0.045, 0.33, C.cream, 0, 0.78, 0); k.spine = false; } },
	courier: { cap: 2, gait: { ...WALK, arm: 0, speed: 1.7 }, tops: [C.alert, mix(C.bad, C.clay, 0.3)], lows: [C.ink], carry: [-0.75, -0.7], build: k => figure(k, { sleeve: "long", hat: "helmet", hatColor: "A", hold: "box" }) },
	vendor: { cap: 4, gait: { ...WALK, leg: 0.38, speed: 1, size: 0.98 }, tops: soft([C.white, C.mustard, C.sky]), lows: [C.clay, C.teal, C.leafDark, C.plum], build: k => { figure(k, { legs: DENIM, hair: "bun", hat: "visor", hatColor: "B" }); k.spine = true; k.box(0.3, 0.36, 0.03, "B", 0, 0.56, 0.16); k.spine = false; k.box(0.3, 0.2, 0.03, "B", 0, 0.38, 0.16); } },
} satisfies Record<string, Kind>;
export type KindName = keyof typeof KINDS;

/** Bước đi theo pha: chân, gối, tay đối nhau. `amount` 0 là đứng yên. Trả về độ hạ của hông để bàn chân trụ luôn chạm đất. */
export function stride(p: Float32Array, g: Gait, phase: number, amount: number, carry?: [number, number]): number {
	const s = Math.sin(phase), c = Math.cos(phase), a = g.leg * amount;
	// Chân đang đưa tới thì co gối, chân trụ gần thẳng
	p[P.kneeL] = g.knee * amount * Math.max(0, c) ** 1.4; p[P.kneeR] = g.knee * amount * Math.max(0, -c) ** 1.4;
	p[P.legL] = -a * s - p[P.kneeL] * 0.32; p[P.legR] = a * s - p[P.kneeR] * 0.32;
	p[P.armL] = g.arm * amount * s; p[P.armR] = -g.arm * amount * s;
	p[P.elbowL] = p[P.elbowR] = g.elbow * (0.35 + 0.65 * amount);
	if (carry && !g.arm) { p[P.armL] = carry[0]; p[P.elbowL] = carry[1]; }
	if (carry) { p[P.armR] = carry[0] + 0.03 * s * amount; p[P.elbowR] = carry[1]; }
	p[P.twist] = a * 0.22 * s; p[P.look] = -a * 0.16 * s; p[P.nod] = 0; p[P.bow] = g.lean * amount;
	return -HIP * (1 - Math.cos(a * s)) + g.hop * amount * Math.abs(c);
}
/** Quãng đường của một vòng bước (hai bước), khớp với sải chân nên chân không trượt. */
export const cycle = (g: Gait) => 4 * HIP * Math.sin(g.leg) * g.size * (g.hop ? 1.35 : 1);

/** Người ngồi yên, dựng liền vào xe hoặc vào cảnh tĩnh. */
export function seated(k: Kit, o: Look & { pose: Partial<Record<keyof typeof P, number>> }) {
	const pose = new Float32Array(12);
	for (const [n, v] of Object.entries(o.pose)) pose[P[n as keyof typeof P]] = v as number;
	k.pose = pose; figure(k, o); k.pose = null;
}
