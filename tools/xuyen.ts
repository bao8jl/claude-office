// Máy dò xuyên hình: dựng văn phòng thật (không cần màn hình), cho sống nhiều giờ ảo rồi đo từng khối lồi đang được vẽ lún vào nhau bao sâu, bao lâu.
// node tools/xuyen.ts [phút mỗi cảnh] [số dòng in ra] [pho]: có chữ "pho" thì đo ngoài phố. Dùng chung cho tests/xuyen.test.ts.
import * as THREE from "three";
import type { Actor, Sim as Brain } from "../src/sim/sim.ts";
import type { Action, Worker } from "../src/types.ts";

// ───────── Trang web giả, để chạy được trong node ─────────
const g = globalThis as unknown as Record<string, unknown>;
export const HEADLESS = typeof document === "undefined";
if (HEADLESS) {
	const none = () => ({ width: 10, addColorStop() {}, data: new Uint8ClampedArray(4) });
	const paper = () => new Proxy({} as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : none), set: (t, k, v) => { t[k] = v; return true; } });
	g.document = { fonts: { load: async () => [] }, createElement: () => ({ width: 1, height: 1, style: {}, getContext: paper }), addEventListener() {} };
}

// ───────── Khối lồi ─────────

/** Một khối: đỉnh ngoài cùng và các hướng mặt, theo hệ của vật (hay của khúc xương). */
export interface Piece { name: string; bone: number; at: number[]; P: Float32Array; N: Float32Array; c: THREE.Vector3; r: number; big: number; joint?: number[]; hip?: number[]; spine?: boolean }
interface Solid { of: string; who: string; piece: Piece; P: Float32Array; N: Float32Array; min: number[]; max: number[]; c: number[] }
interface Prim { name: string; bone: number; P: Float32Array; I?: ArrayLike<number> | null; joint?: number[]; hip?: number[]; spine?: boolean }

const DIRS: number[][] = [];
for (let i = 0; i < 40; i++) { const y = 1 - (2 * (i + 0.5)) / 40, r = Math.sqrt(1 - y * y), a = i * 2.39996; DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }

function carve({ name, bone, P, I, joint, hip, spine }: Prim): Piece | null {
	const n = I ? I.length : P.length / 3, at = (i: number) => (I ? I[i] : i) * 3, box = new THREE.Box3(), v = new THREE.Vector3(), found: { d: number[]; area: number }[] = [];
	for (let i = 0; i < P.length; i += 3) box.expandByPoint(v.set(P[i], P[i + 1], P[i + 2]));
	const size = box.getSize(new THREE.Vector3()), big = Math.max(size.x, size.y, size.z);
	if (!(big > 0.05)) return null;
	for (let i = 0; i + 2 < n; i += 3) {
		const a = at(i), b = at(i + 1), c = at(i + 2), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
		let x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
		const l = Math.hypot(x, y, z);
		if (l < 1e-9) continue;
		x /= l; y /= l; z /= l;
		// Trục đối nhau chỉ cần giữ một
		const same = found.find(f => Math.abs(f.d[0] * x + f.d[1] * y + f.d[2] * z) > 0.985);
		if (same) same.area += l; else found.push({ d: [x, y, z], area: l });
	}
	if (!I && P.length / 3 < 24 && !found.length) for (const d of DIRS) found.push({ d, area: 1 });
	const axes = found.sort((a, b) => b.area - a.area).slice(0, 20).map(f => f.d);
	for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) if (!axes.some(a => Math.abs(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) > 0.985)) axes.push(d);
	const keep = new Set<number>();
	for (const d of [...axes, ...axes.map(a => a.map(k => -k)), ...DIRS]) { let best = -Infinity, w = 0; for (let i = 0; i < P.length; i += 3) { const k = P[i] * d[0] + P[i + 1] * d[1] + P[i + 2] * d[2]; if (k > best + 1e-6) { best = k; w = i; } } keep.add(w); }
	if (P.length / 3 <= 36) for (let i = 0; i < P.length; i += 3) keep.add(i);
	const seen = new Set<string>(), out: number[] = [];
	for (const i of keep) { const k = `${P[i].toFixed(4)},${P[i + 1].toFixed(4)},${P[i + 2].toFixed(4)}`; if (!seen.has(k)) { seen.add(k); out.push(P[i], P[i + 1], P[i + 2]); } }
	const c = box.getCenter(new THREE.Vector3());
	let r = 0;
	for (let i = 0; i < out.length; i += 3) r = Math.max(r, Math.hypot(out[i] - c.x, out[i + 1] - c.y, out[i + 2] - c.z));
	return { name, bone, at: c.toArray(), P: Float32Array.from(out), N: Float32Array.from(axes.flat()), c, r, big, joint, hip, spine };
}

// ───────── Nghe lén chỗ dựng hình: mỗi lưới nhớ mình gồm những khối nào ─────────

const prims = (o: THREE.BufferGeometry) => o.userData.prims as Prim[] | undefined;
/** Chuỗi hàm đang dựng món này, để biết khối thuộc món gì. */
let naming = false;
const chain = (): string => {
	const out: string[] = [];
	let line = "";
	for (const l of (new Error().stack ?? "").split("\n").slice(3)) {
		const m = l.match(/\/src\/scene\/([\w-]+)\.ts[^:]*:(\d+)/);
		if (!m || m[1] === "geo") continue;
		const f = (l.match(/at (?:new )?([\w.<>]+) \(/)?.[1] ?? "").replace(/^.*\./, "");
		if (!line && m[1] !== "furniture-kit") line = `${m[1]}:${m[2]}`;
		if (f === "makeRoom") break;
		if (f && !/^(any|box|cyl|ball|limb|tube|lathe|sub|put|make|add|forEach|map|slab|pill|bar|blob|roof|torus|<anonymous>|at|rowLibrary)$/.test(f) && out.at(-1) !== f) out.push(f);
	}
	return `${out.reverse().join(">")}@${line}`;
};
let hooked: Promise<void> | null = null;
export const hook = () => (hooked ??= (async () => {
	const { Parts } = await import("../src/scene/geo.ts"), { Body } = await import("../src/scene/person-look.ts"), { Kit } = await import("../src/scene/outside-kit.ts");
	const B = THREE.BufferGeometry.prototype, o = { set: B.setAttribute, apply: B.applyMatrix4, dispose: B.dispose };
	let last: THREE.BufferGeometry | null = null;
	B.setAttribute = function (this: THREE.BufferGeometry, k: string, a: never) { if (k === "position") last = this; return o.set.call(this, k, a) as never; } as never;
	B.applyMatrix4 = function (this: THREE.BufferGeometry, m: THREE.Matrix4) {
		const v = new THREE.Vector3(), list = prims(this);
		if (list) this.userData = { prims: list.map(p => { const P = new Float32Array(p.P.length); for (let i = 0; i < P.length; i += 3) v.set(p.P[i], p.P[i + 1], p.P[i + 2]).applyMatrix4(m).toArray(P, i); return { ...p, P }; }) };
		return o.apply.call(this, m) as never;
	} as never;
	// Gộp hay gọt lưới đều kết thúc bằng việc bỏ lưới cũ ngay sau khi dựng lưới mới: chuyển danh sách khối sang.
	B.dispose = function (this: THREE.BufferGeometry) {
		const list = prims(this), to = last;
		if (list && to && to !== this && (!prims(to) || to.userData.passed)) { to.userData = { prims: [...(prims(to) ?? []), ...list], passed: true }; this.userData = {}; }
		o.dispose.call(this);
	};
	/** Ống cong và vòng tròn không lồi: chẻ thành từng khúc ngắn. */
	const split = (s: THREE.BufferGeometry, p: Prim): Prim[] => {
		const { tubularSegments: n, radialSegments: r } = (s as unknown as { parameters?: Record<string, number> }).parameters ?? {}, torus = s.type === "TorusGeometry";
		if ((s.type !== "TubeGeometry" && !torus) || p.P.length / 3 !== (n + 1) * (r + 1)) return [p];
		const out: Prim[] = [], step = Math.max(1, Math.round(n / 8));
		for (let i = 0; i < n; i += step) {
			const P: number[] = [];
			for (const u of [i, Math.min(n, i + step)]) for (let v = 0; v <= r; v++) { const k = (torus ? v * (n + 1) + u : u * (r + 1) + v) * 3; P.push(p.P[k], p.P[k + 1], p.P[k + 2]); }
			out.push({ ...p, P: Float32Array.from(P), I: null });
		}
		return out;
	};
	const note = (P: ArrayLike<number>, I: ArrayLike<number> | undefined, at: Record<string, number>, bone: number): Prim => {
		const m = new THREE.Matrix4().compose(new THREE.Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)), new THREE.Vector3(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1)), out = new Float32Array(P.length), v = new THREE.Vector3();
		for (let i = 0; i < P.length; i += 3) v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m).toArray(out, i);
		return { name: naming ? chain() : "", bone, P: out, I };
	};
	const parts = Parts.prototype as unknown as { add(g: THREE.BufferGeometry, c: unknown, at?: object, bone?: number): unknown; list: THREE.BufferGeometry[] }, add = parts.add;
	parts.add = function (this: typeof parts, s, c, at = {}, bone) {
		const r = add.call(this, s, c, at, bone);
		this.list[this.list.length - 1].userData = { prims: split(s, note(s.attributes.position.array, s.index?.array, at as never, bone ?? -1)) };
		return r;
	};
	const body = Body.prototype as unknown as { add: typeof parts.add; geometry(): THREE.BufferGeometry; prims?: Prim[] }, bodyAdd = body.add, bodyDone = body.geometry;
	body.add = function (this: typeof body, s, c, at = {}, bone) { (this.prims ??= []).push(...split(s, note(s.attributes.position.array, s.index?.array, at as never, bone ?? -1))); return bodyAdd.call(this, s, c, at, bone); };
	body.geometry = function (this: typeof body) { const r = bodyDone.call(this); r.userData = { prims: this.prims ?? [] }; this.prims = []; return r; };
	const kit = Kit.prototype as unknown as { put(...k: unknown[]): unknown; geometry(): THREE.BufferGeometry; frame: THREE.Matrix4; pose: ArrayLike<number> | null; joint: number[]; hip: number[]; spine: boolean; prims?: Prim[]; tagged?: string; tag(n: string): unknown }, put = kit.put, kitDone = kit.geometry;
	kit.tag = function (this: typeof kit, n) { this.tagged = n; return this; };
	kit.put = function (this: typeof kit, ...k) {
		const [s, , x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0] = k as [THREE.BufferGeometry, unknown, ...number[]], P = s.attributes.position.array, out = new Float32Array(P.length), v = new THREE.Vector3();
		const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(sx, sy, sz)), F = this.frame.elements, w = this.frame.getMaxScaleOnAxis();
		const bones = this.pose ? [this.joint, this.hip, ...(this.spine ? SPINE : [])] : [], pivot = (j: number[]) => { const [a, b] = [[13, 14], [12, 13], [12, 14]][Math.floor(Math.abs(j[2]) / 20)]; return [j[0] * w + F[a], j[1] * w + F[b], j[2]]; };
		for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m); for (const j of bones) turn(v, j, this.pose!); v.applyMatrix4(this.frame).toArray(out, i); }
		(this.prims ??= []).push({ name: this.tagged ?? (naming ? chain() : ""), bone: -1, P: out, ...(this.pose ? {} : { joint: pivot(this.joint), hip: pivot(this.hip), spine: this.spine }) });
		return put.apply(this, k);
	};
	kit.geometry = function (this: typeof kit) { const r = kitDone.call(this); r.userData = { prims: this.prims ?? [], kit: true }; return r; };
})());
const SPINE = [[0.58, 0, 12], [0, 0, 51]];
/** Quay quanh khớp, y hệt `turn` trong outside-kit.ts. */
function turn(p: THREE.Vector3, [u, v, code]: number[], pose: ArrayLike<number>) {
	const k = Math.abs(code), axis = Math.floor(k / 20), a = (pose[(k % 20) - 1] ?? 0) * Math.sign(code);
	if (!a) return;
	const c = Math.cos(a), s = Math.sin(a);
	if (axis === 0) { const y = p.y - u, z = p.z - v; p.y = u + y * c - z * s; p.z = v + y * s + z * c; }
	else if (axis === 1) { const x = p.x - u, y = p.y - v; p.x = u + x * c - y * s; p.y = v + x * s + y * c; }
	else { const x = p.x - u, z = p.z - v; p.x = u + x * c + z * s; p.z = v - x * s + z * c; }
}
/** Các khối của một lưới; `least` là cỡ nhỏ nhất đáng xét. */
export function piecesOf(o: THREE.BufferGeometry, least = 0.05): Piece[] {
	return (o.userData.pieces ??= (prims(o) ?? []).map(carve).filter(p => p && p.big > least)) as Piece[];
}

// ───────── Đo lún ─────────

const V = new THREE.Vector3();
function solid(piece: Piece, m: THREE.Matrix4, of: string, who: string, pose?: ArrayLike<number>): Solid {
	const e = m.elements, { P, N } = piece, Q = new Float32Array(P.length), R = new Float32Array(N.length), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
	for (let i = 0; i < P.length; i += 3) {
		let x = P[i], y = P[i + 1], z = P[i + 2];
		if (pose && piece.joint) { V.set(x, y, z); turn(V, piece.joint, pose); turn(V, piece.hip!, pose); if (piece.spine) for (const j of SPINE) turn(V, j, pose); x = V.x; y = V.y; z = V.z; }
		const a = e[0] * x + e[4] * y + e[8] * z + e[12], b = e[1] * x + e[5] * y + e[9] * z + e[13], c = e[2] * x + e[6] * y + e[10] * z + e[14];
		Q[i] = a; Q[i + 1] = b; Q[i + 2] = c;
		if (a < min[0]) min[0] = a; if (b < min[1]) min[1] = b; if (c < min[2]) min[2] = c; if (a > max[0]) max[0] = a; if (b > max[1]) max[1] = b; if (c > max[2]) max[2] = c;
	}
	for (let i = 0; i < N.length; i += 3) {
		let x = N[i], y = N[i + 1], z = N[i + 2];
		if (pose && piece.joint) { V.set(x, y, z); const flat = (j: number[]) => [0, 0, j[2]]; turn(V, flat(piece.joint), pose); turn(V, flat(piece.hip!), pose); if (piece.spine) for (const j of SPINE) turn(V, flat(j), pose); x = V.x; y = V.y; z = V.z; }
		const a = e[0] * x + e[4] * y + e[8] * z, b = e[1] * x + e[5] * y + e[9] * z, c = e[2] * x + e[6] * y + e[10] * z, l = 1 / (Math.hypot(a, b, c) || 1);
		R[i] = a * l; R[i + 1] = b * l; R[i + 2] = c * l;
	}
	return { of, who, piece, P: Q, N: R, min, max, c: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] };
}
/** Phải dời ít nhất bao xa thì hai khối rời nhau; 0 là không chạm sâu quá `least`. */
export function depth(a: Solid, b: Solid, least = 0.02): number {
	for (let k = 0; k < 3; k++) if (Math.min(a.max[k] - b.min[k], b.max[k] - a.min[k]) <= least) return 0;
	let m = Infinity;
	const try1 = (x: number, y: number, z: number): boolean => {
		let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
		const P = a.P, Q = b.P;
		for (let i = 0; i < P.length; i += 3) { const d = P[i] * x + P[i + 1] * y + P[i + 2] * z; if (d < a0) a0 = d; if (d > a1) a1 = d; }
		for (let i = 0; i < Q.length; i += 3) { const d = Q[i] * x + Q[i + 1] * y + Q[i + 2] * z; if (d < b0) b0 = d; if (d > b1) b1 = d; }
		const k = Math.min(a1 - b0, b1 - a0);
		if (k < m) m = k;
		return k > least;
	};
	const x = b.c[0] - a.c[0], y = b.c[1] - a.c[1], z = b.c[2] - a.c[2], l = Math.hypot(x, y, z) || 1, f = Math.hypot(x, z) || 1;
	if (!try1(x / l, y / l, z / l) || !try1(x / f, 0, z / f)) return 0;
	for (const N of [a.N, b.N]) for (let i = 0; i < N.length; i += 3) if (!try1(N[i], N[i + 1], N[i + 2])) return 0;
	return m;
}

const CELL = 0.5;
/** Đồ đứng yên xếp theo ô sàn. */
class Shelf {
	cells = new Map<number, Solid[]>(); all: Solid[] = [];
	private key = (i: number, j: number) => (i + 200) * 1000 + j + 200;
	add(s: Solid) { this.all.push(s); for (let i = Math.floor(s.min[0] / CELL); i <= Math.floor(s.max[0] / CELL); i++) for (let j = Math.floor(s.min[2] / CELL); j <= Math.floor(s.max[2] / CELL); j++) { const k = this.key(i, j), l = this.cells.get(k); if (l) l.push(s); else this.cells.set(k, [s]); } }
	near(s: Solid, out: Set<Solid>) { out.clear(); for (let i = Math.floor(s.min[0] / CELL); i <= Math.floor(s.max[0] / CELL); i++) for (let j = Math.floor(s.min[2] / CELL); j <= Math.floor(s.max[2] / CELL); j++) for (const q of this.cells.get(this.key(i, j)) ?? []) if (q.min[0] < s.max[0] && q.max[0] > s.min[0] && q.min[1] < s.max[1] && q.max[1] > s.min[1] && q.min[2] < s.max[2] && q.max[2] > s.min[2]) out.add(q); return out; }
	/** Camera có thấy điểm này không, hay bị đồ che. */
	seen(p: number[]): boolean {
		const q = { min: [0, 0, 0], max: [0, 0, 0] } as Solid, set = new Set<Solid>();
		for (let d = 0.12; d < 7; d += 0.06) {
			const x = p[0] + EYE[0] * d, y = p[1] + EYE[1] * d, z = p[2] + EYE[2] * d;
			q.min = [x, y, z]; q.max = [x, y, z];
			for (const s of this.near(q, set)) { let inside = true; for (let i = 0; i < s.N.length && inside; i += 3) { let a = Infinity, b = -Infinity; for (let n = 0; n < s.P.length; n += 3) { const k = s.P[n] * s.N[i] + s.P[n + 1] * s.N[i + 1] + s.P[n + 2] * s.N[i + 2]; if (k < a) a = k; if (k > b) b = k; } const k = x * s.N[i] + y * s.N[i + 1] + z * s.N[i + 2]; inside = k > a && k < b; } if (inside) return false; }
		}
		return true;
	}
}
const EYE = [Math.SQRT1_2 * Math.cos(0.62), Math.sin(0.62), Math.SQRT1_2 * Math.cos(0.62)];

// ───────── Văn phòng thật, chạy nhanh ─────────

export interface Scene { people: number; interns: number; hour: number; seed: number; projects: number; /** Có dựng phố không. */ street?: boolean }
const JOBS: [Action, number, number][] = [["write", 4, 25], ["read", 4, 26], ["command", 3, 14], ["think", 4, 16], ["web", 5, 16], ["idle", 40, 130], ["wait", 4, 14], ["error", 3, 6], ["delegate", 20, 60], ["idle", 40, 130], ["write", 4, 25], ["unknown", 4, 9]];
const PART = ["hông", "thân", "đầu", "", "", "bắp tay", "cẳng tay", "bắp tay", "cẳng tay", "đùi", "cẳng chân", "đùi", "cẳng chân", "giày", "giày", "đuôi tóc", "váy", "", "đuôi tóc", "thẻ", "tạp dề", "ba lô"];
const dice = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
let shared: Promise<Awaited<ReturnType<typeof parts>>> | null = null;
async function parts(renderer: THREE.WebGLRenderer) {
	await hook();
	const [{ makeRoom }, { makeOutside }, { makeCat }, { makeGuests }, { makePerson }, { Sim }, layout, look, { footing }] = await Promise.all([import("../src/scene/room.ts"), import("../src/scene/outside.ts"), import("../src/scene/cat.ts"), import("../src/scene/guests.ts"), import("../src/scene/person.ts"), import("../src/sim/sim.ts"), import("../src/sim/layout.ts"), import("../src/scene/person-look.ts"), import("../src/sim/street.ts")]);
	naming = true;
	const room = await makeRoom(renderer);
	naming = false;
	return { room, makeOutside, makeCat, makeGuests, makePerson, Sim, layout, look, footing };
}

export interface Hit { key: string; depth: number; secs: number; score: number; size: number; seen: number; tried: number; t: number; at: number[]; scene: Scene; note: string; n: number }
export class World {
	scene = new THREE.Scene(); sim!: Brain; t = 0; still = new Shelf(); hits = new Map<string, Hit>();
	bodies = new Map<string, { root: THREE.Object3D; update(a: Actor, t: number, dt: number): void; dispose(): void; shirt: string }>();
	kit!: Awaited<ReturnType<typeof parts>>; cfg: Scene; now = new Date(2026, 11, 28);
	private rand: () => number; private jobs: (Worker & { until: number; back: number })[] = []; private version = -1; private fresh = 0;
	guests!: ReturnType<Awaited<ReturnType<typeof parts>>["makeGuests"]>; private cat!: ReturnType<Awaited<ReturnType<typeof parts>>["makeCat"]>; outside: ReturnType<Awaited<ReturnType<typeof parts>>["makeOutside"]> | null = null;
	/** Bao nhiêu khung hình đo rồi; đi bộ và kẹt của nhân viên. */
	walked = { secs: 0, far: 0, stuck: 0, trips: 0, back: 0 };
	private was = new Map<string, { x: number; z: number; still: number }>();
	private constructor(cfg: Scene) { this.cfg = cfg; this.rand = dice(cfg.seed * 7919 + 13); }

	static async make(cfg: Scene, renderer: THREE.WebGLRenderer = { initTexture() {} } as never): Promise<World> {
		const w = new World(cfg), k = (w.kit = await (shared ??= parts(renderer)));
		// Mọi số ngẫu nhiên của app theo hạt giống, để trình duyệt chạy lại đúng y cảnh đã dò. Gieo sau khi dựng phòng: thêm bớt một chất liệu cũng rút số, làm đổi cả cảnh.
		Math.random = dice(cfg.seed + 1);
		w.sim = new k.Sim(dice(cfg.seed + 2)); w.guests = k.makeGuests(w.sim); w.cat = k.makeCat();
		w.scene.add(k.room.root, w.guests.root, w.cat.root);
		if (cfg.street) { naming = true; w.outside = k.makeOutside(dice(cfg.seed + 3)); naming = false; w.scene.add(w.outside.root); }
		w.now.setHours(Math.floor(cfg.hour), (cfg.hour % 1) * 60);
		for (let i = 0; i < cfg.people; i++) w.jobs.push({ id: `w${i}`, pid: i, title: "", cwd: "", project: `p${i % cfg.projects}`, action: "idle", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "", until: 0, back: 0 });
		w.plan();
		return w;
	}
	private plan() {
		const r = this.rand;
		let left = this.cfg.interns, changed = this.t === 0;
		for (const w of this.jobs) left -= w.interns.length;
		for (const w of this.jobs) {
			if (this.t < w.until) continue;
			const [action, a, b] = JOBS[Math.floor(r() * JOBS.length)];
			if (w.action !== action && action === "idle") w.idleSince = 1 + this.t * 1000;
			w.action = action; w.until = this.t + a + (b - a) * r(); changed = true;
			w.interns = action === "delegate" && left > 0 ? Array.from({ length: Math.min(left, 1 + Math.floor(r() * 3)) }, (_, i) => ({ id: `${w.id}i${i}-${this.t.toFixed(0)}`, job: "", action: (["write", "read", "command", "think"] as Action[])[Math.floor(r() * 4)], sentence: "", since: 0 })) as never : [];
			left -= w.interns.length;
			// Thỉnh thoảng một người về hẳn rồi lát sau quay lại
			if (this.t > 60 && r() < 0.03) w.back = this.t + 60 + r() * 120;
		}
		if (changed || Math.floor(this.t) % 5 === 0) this.sim.update(this.jobs.filter(w => w.back <= this.t), this.t * 1000, this.cfg.hour);
	}
	step(dt: number) {
		const { sim, kit } = this, before = Math.floor(this.t);
		this.t += dt;
		if (Math.floor(this.t) !== before) this.plan();
		if (this.rand() < dt / 200 && this.jobs.length) sim.hear(this.jobs[Math.floor(this.rand() * this.jobs.length)].id);
		if (this.rand() < dt / 400) sim.call(["cat", "dog", "turtle"][Math.floor(this.rand() * 3)]);
		sim.tick(dt); sim.events.length = 0;
		if (sim.version !== this.version) { this.version = sim.version; kit.room.rebuild(sim); this.outside?.fit(sim.layout.depth); this.fresh = this.t + 4; this.shelve(); }
		// Kệ sách dãy mới mọc dần trong 3 giây
		if (this.fresh && this.t > this.fresh) { this.fresh = 0; this.shelve(); }
		for (const [id, b] of this.bodies) if (!sim.actors.has(id)) { b.root.removeFromParent(); b.dispose(); this.bodies.delete(id); }
		for (const a of sim.actors.values()) {
			let b = this.bodies.get(a.id);
			if (!b) { const seed = kit.look.pickLook(Math.floor(this.rand() * 1e6), new Set()).seed; naming = true; b = kit.makePerson(seed, a.role === "intern", this.bodies.get(a.parent)?.shirt); naming = false; this.scene.add(b.root); this.bodies.set(a.id, b); }
			b.update(a, this.t, dt); if (a.trip) b.root.position.y = kit.footing(b.root.position.x, b.root.position.z);
			const w = this.was.get(a.id) ?? { x: a.x, z: a.z, still: 0 }, d = Math.hypot(a.x - w.x, a.z - w.z);
			if (a.mode === "walk") { this.walked.secs += dt; this.walked.far += d; w.still = d < 0.15 * dt ? w.still + dt : 0; if (w.still > 3) { this.walked.stuck++; w.still = 0; } } else w.still = 0;
			w.x = a.x; w.z = a.z; this.was.set(a.id, w);
		}
		this.guests.update(sim, this.cfg.hour, this.t, dt); this.cat.update(sim.cat, this.t, dt);
		kit.room.update(sim, this.now, 1, this.t, dt);
		this.outside?.meet(sim.street); this.outside?.update({ night: kit.room.mood.night, lamp: kit.room.mood.lamp, background: kit.room.background, hour: this.cfg.hour }, this.t, dt);
	}
	/** Đồ đứng yên: mọi lưới tĩnh của phòng. */
	private shelve() {
		this.still = new Shelf();
		const m = new THREE.Matrix4();
		for (const root of [this.kit.room.root, this.outside?.root]) root?.updateMatrixWorld(true), root?.traverseVisible(o => {
			const mesh = o as THREE.InstancedMesh, list = mesh.isMesh ? piecesOf(mesh.geometry) : [];
			if (!list.length || moves(mesh) || mesh.geometry.attributes.poseA || first(mesh).includes("@garden") && mesh.isInstancedMesh) return;
			for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
				if (mesh.isInstancedMesh) mesh.getMatrixAt(i, m); else m.copy(mesh.matrixWorld);
				for (const p of list) { const s = solid(p, m, "đồ", p.name); if (root === this.outside?.root ? s.max[1] > -0.62 && s.min[0] < 46 && s.min[2] < 46 && s.min[1] < 3 : s.max[1] > 0.06) this.still.add(s); }
			}
		});
	}
	/** Mọi khối đang chuyển động lúc này. */
	movers(): Solid[] {
		const out: Solid[] = [], m = new THREE.Matrix4();
		const take = (root: THREE.Object3D, of: string, who: string) => {
			root.updateMatrixWorld(true);
			root.traverseVisible(o => {
				const mesh = o as THREE.SkinnedMesh & THREE.InstancedMesh;
				if (!mesh.isMesh || !mesh.geometry.userData.prims) return;
				if (who === "ghế" || who === "phòng") { if (!moves(mesh)) return; }
				const list = piecesOf(mesh.geometry, 0.075);
				if (mesh.isSkinnedMesh) for (const p of list) { const n = of === "người" || of === "khách" ? PART[p.bone] : of; if (n) out.push(solid(p, mesh.skeleton.bones[p.bone].matrixWorld, n, who)); }
				else if (mesh.isInstancedMesh) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); m.premultiply(mesh.matrixWorld); for (const p of list) out.push(solid(p, m, first(mesh).includes("@chairs") ? "ghế xoay" : "cá, lá", `${first(mesh).includes("@chairs") ? "ghế" : "cá"}${i}`)); }
				else if (mesh.scale.x > 0.5) for (const p of list) out.push(solid(p, mesh.matrixWorld, of === "người" || of === "khách" ? "đồ cầm" : of, who));
			});
		};
		for (const [id, b] of this.bodies) take(b.root, "người", id);
		take(this.cat.root, "mèo", "mèo");
		const near = (o: THREE.Object3D) => this.guests.brain.guests.filter(q => q.on).map(q => ({ q, d: Math.hypot(q.a.x - o.position.x, q.a.z - o.position.z) })).sort((a, b) => a.d - b.d)[0]?.q.job ?? "";
		this.guests.root.children.forEach((c, i) => { if (c.visible) take(c, ANIMALS[i] ?? "khách", ANIMALS[i] ?? `khách ${near(c)}`); });
		take(this.kit.room.root, "cửa", "phòng");
		this.outside?.root.traverseVisible(o => {
			const mesh = o as THREE.InstancedMesh, at = mesh.geometry?.attributes, pose = new Float32Array(12);
			if (!at?.poseA) return;
			for (let i = 0; i < mesh.count; i++) {
				mesh.getMatrixAt(i, m);
				if (Math.max(m.elements[12], m.elements[14]) > 45) continue;
				for (let j = 0; j < 12; j++) pose[j] = (at[["poseA", "poseB", "poseC"][j >> 2]].array as Float32Array)[i * 4 + (j & 3)];
				for (const p of piecesOf(mesh.geometry, 0.12)) out.push(solid(p, m, "phố", `${first(mesh).replace(/@.*/, "")}#${mesh.id}.${i}`, pose));
			}
		});
		return out;
	}
	/** Đo một lượt; `span` là lượt này đại diện cho bao nhiêu giây. */
	probe(span: number) {
		const list = this.movers(), near = new Set<Solid>(), best = new Map<string, { d: number; a: Solid; b: Solid }>();
		const put = (a: Solid, b: Solid, d: number) => { const [p, q] = a.who === b.who ? [`mình: ${label(this, a)}`, b.of] : [label(this, a), label(this, b)], key = `${p} × ${q}|${a.who}|${b.of === "đồ" ? "" : b.who}`, o = best.get(key); if (!o || d > o.d) best.set(key, { d, a, b }); };
		for (const a of list) if (a.of !== "ghế xoay") for (const b of this.still.near(a, near)) { const d = depth(a, b); if (d > 0 && !meant(this, a, b, d)) put(a, b, d); }
		list.sort((a, b) => a.min[0] - b.min[0]);
		for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].min[0] < list[i].max[0]; j++) {
			let a = list[i], b = list[j];
			if (a.who === b.who && !self(a, b)) continue;
			const d = depth(a, b);
			if (!d) continue;
			if (RANK.indexOf(a.of) > RANK.indexOf(b.of)) [a, b] = [b, a];
			if (!meant(this, a, b, d)) put(a, b, d);
		}
		// Ghế xoay với bàn
		for (const a of list) if (a.of === "ghế xoay") for (const b of this.still.near(a, near)) { const d = depth(a, b); if (d > 0 && !meant(this, a, b, d)) put(a, b, d); }
		for (const [k, { d, a, b }] of best) {
			const key = k.split("|")[0], at = [0, 1, 2].map(n => (Math.max(a.min[n], b.min[n]) + Math.min(a.max[n], b.max[n])) / 2), size = Math.hypot(...[0, 1, 2].map(n => Math.min(a.max[n], b.max[n]) - Math.max(a.min[n], b.min[n])));
			let h = this.hits.get(key);
			if (!h) this.hits.set(key, h = { key, depth: 0, secs: 0, score: 0, size: 0, seen: 0, tried: 0, t: 0, at, scene: this.cfg, note: "", n: 0 });
			h.secs += span; h.n++;
			if (h.n % 12 === 1) { h.tried++; if (this.still.seen(at)) h.seen++; }
			h.score += d * 100 * span * Math.min(1.5, size / 0.25);
			if (d > h.depth) { h.depth = d; h.t = this.t; h.at = at; h.size = size; h.scene = this.cfg; h.note = [a, b].map(s => { const p = this.sim.actors.get(s.who); return p ? `${p.id}:${p.mode}/${p.spot?.id ?? "-"} (${s.piece.name})` : s.piece.name || s.who; }).join(" & "); }
		}
	}
	run(secs: number, dt = 0.05, every = 5) { for (let i = 0, n = Math.round(secs / dt); i < n; i++) { this.step(dt); if (i % every === every - 1) this.probe(dt * every); } }
}
const ANIMALS = ["chó", "chim", "rùa", "robot", "thạch sùng", "bướm", "đồ chơi"];
const RANK = ["đồ cầm", "đầu", "đuôi tóc", "ba lô", "thân", "cẳng tay", "bắp tay", "hông", "váy", "tạp dề", "thẻ", "đùi", "cẳng chân", "giày", "mèo", "chó", "rùa", "robot", "chim", "bướm", "thạch sùng", "đồ chơi", "ghế xoay", "cá, lá", "cửa", "phố", "đồ"];
/** Lưới của phòng có tự chuyển động không: ghế xoay, cánh cửa, cửa tủ lạnh, quạt dùng PAINT, còn lại đứng yên. */
const first = (m: THREE.Mesh) => (m.geometry.userData.prims as Prim[])[0]?.name ?? "";
const moves = (m: THREE.Mesh) => { const k = m.material as THREE.Material; return k.type === "MeshLambertMaterial" && k.shadowSide === null && m.matrixAutoUpdate && !first(m).includes("makeLamps"); };
const label = (w: World, s: Solid) => { const p = w.sim.actors.get(s.who); return s.of === "đồ" ? `<${s.who.replace(/^(fixed|garden|decorate)>/, "")}>` : p ? `${s.of}·${p.role === "intern" ? "tts " : ""}${p.pose}` : s.of === "phố" ? `phố·${s.who.replace(/#.*/, "")}` : s.who.startsWith("khách") ? `${s.of}·${s.who}` : s.of; };
/** Hai khúc của cùng một người có đáng xét không. */
const self = (a: Solid, b: Solid) => { const p = [a.of, b.of], has = (x: string, ...y: string[]) => (p[0] === x && y.includes(p[1])) || (p[1] === x && y.includes(p[0])); return has("đồ cầm", "đầu", "thân", "đùi", "hông") || has("cẳng tay", "đầu", "thân", "đùi") || has("bắp tay", "đầu") || has("đuôi tóc", "thân", "bắp tay"); };
/** Chạm có chủ ý. */
function meant(w: World, a: Solid, b: Solid, d: number): boolean {
	const p = w.sim.actors.get(a.who), limb = a.of;
	if (b.of === "đồ" && ((/makeBugs|lounge@furniture-fixed:1[78]/.test(b.piece.name) && /mèo|chó/.test(limb)) || limb === "cửa")) return true;
	// Phố: người ngồi trên xe mình, người bán ở quầy mình, dây dắt chó, khách bước lên buýt, chim đậu bờ ao, bóng đèn trong cột đèn
	if (a.of === "phố" || b.of === "phố") {
		const k = a.piece.name + " " + (b.piece.name || b.who);
		if (/signal|bike|teacart|bread|train.*train|bird.*pond|bird.*bird/.test(k) || /makeWalkers@.*(dog|figure)|(dog|figure).*makeWalkers@|figure.*makeOutside@|makeOutside@.*figure/.test(k) || (/makeTraffic/.test(k) && /figure/.test(k) && Math.abs(a.c[0] - 14.2) < 1.6 && a.c[2] > -10.4)) return true;
	}
	if (limb === "cá, lá" && /cá, lá|đồ/.test(b.of)) return true; // cá dưới nước, lá rụng
	if (a.who === b.who) return d < (limb === "đầu" && b.of === "bắp tay" && a.piece.name.includes("buildHair") ? 0.08 : 0.05); // tóc dài phủ vai
	if (b.of === "ghế xoay" && p?.spot?.kind === "desk" && ["hông", "đùi", "thân", "váy", "tạp dề", "đuôi tóc"].includes(limb)) return d < 0.13;
	return d < 0.025;
}

/** Gộp các cặp thành loại sếp hiểu được. */
export const group = (k: string) => {
	const [a, b] = k.split(" × "), body = /^(đầu|đuôi tóc|ba lô|thân|cẳng tay|bắp tay|hông|váy|tạp dề|thẻ|đùi|cẳng chân|giày|đồ cầm)/, pet = /^(mèo|chó|rùa|robot|chim|bướm|thạch sùng|đồ chơi)/;
	if (/^phố/.test(a) || /^phố/.test(b)) return /^</.test(b) ? "phố với đồ đứng yên" : "phố với nhau";
	if (a.startsWith("mình")) return /đầu/.test(k) ? "tay, đồ cầm vào đầu mình" : /đùi|hông/.test(b) ? "tay, đồ cầm vào đùi mình" : "tay, đồ cầm vào thân mình";
	if (pet.test(a) || pet.test(b)) return /^</.test(b) || b === "cửa" ? "con vật với đồ" : body.test(a) ? "con vật với người" : "con vật với nhau";
	if (b === "cửa") return "người với cánh cửa";
	if (body.test(b)) return /khách/.test(k) ? "khách với người" : "người với người";
	if (b === "ghế xoay") return a === b ? "ghế với ghế" : /^(đùi|hông|cẳng chân|váy|giày)/.test(a) ? "chân, hông với ghế" : "đầu, thân, tay với ghế";
	if (/furniture-desk/.test(b)) return a === "ghế xoay" ? "ghế với bàn" : "người với bàn";
	return /·(chess|bench|sofa|hammock|lounge|nap|rest|stand)/.test(a) && /chess|bench|sofa|frame|armchair/.test(b) ? "người với chỗ ngồi" : "người với đồ khác";
};
if (HEADLESS && process.argv[1]?.endsWith("xuyen.ts")) {
	const mins = Number(process.argv[2] ?? 10), total = new Map<string, Hit>(), walked: Record<string, number> = {};
	const out = process.argv[4] === "pho", SCENES: Scene[] = out ? [7.2, 12, 17.3, 20.5].map((hour, i) => ({ people: 3, interns: 0, hour, seed: 20 + i, projects: 1, street: true })) : [
		{ people: 1, interns: 2, hour: 10, seed: 1, projects: 1 }, { people: 5, interns: 3, hour: 15, seed: 2, projects: 2 }, { people: 12, interns: 0, hour: 9, seed: 3, projects: 4 },
		{ people: 12, interns: 3, hour: 20, seed: 4, projects: 2 }, { people: 8, interns: 6, hour: 13, seed: 5, projects: 3 }, { people: 5, interns: 0, hour: 1, seed: 6, projects: 1 },
	];
	for (const cfg of SCENES) {
		const t0 = performance.now(), w = await World.make(cfg);
		w.run(mins * 60);
		for (const h of w.hits.values()) { const o = total.get(h.key); if (!o) total.set(h.key, { ...h }); else { o.secs += h.secs; o.score += h.score; o.seen += h.seen; o.tried += h.tried; if (h.depth > o.depth) Object.assign(o, { depth: h.depth, t: h.t, at: h.at, scene: h.scene, note: h.note, size: h.size }); } }
		for (const [k, v] of Object.entries(w.walked)) walked[k] = (walked[k] ?? 0) + v;
		console.error(JSON.stringify(cfg), `${((performance.now() - t0) / 1000).toFixed(1)}s`, "khối tĩnh", w.still.all.length);
		w.guests.root.removeFromParent();
	}
	const rank = (h: Hit) => h.score * (0.15 + 0.85 * h.seen / Math.max(1, h.tried));
	const list = [...total.values()].sort((a, b) => rank(b) - rank(a)), hours = (SCENES.length * mins) / 60;
	console.log(`${list.length} loại, ${(list.reduce((n, h) => n + h.secs, 0) / hours).toFixed(0)} giây xuyên mỗi giờ; đi bộ ${JSON.stringify(walked)}`);
	const sum = new Map<string, { n: number; deep: number; secs: number; score: number }>();
	for (const h of list) { const k = group(h.key), o = sum.get(k) ?? { n: 0, deep: 0, secs: 0, score: 0 }; o.n++; o.deep = Math.max(o.deep, h.depth); o.secs += h.secs; o.score += rank(h); sum.set(k, o); }
	for (const [k, o] of [...sum].sort((a, b) => b[1].score - a[1].score)) console.log(`  ${k.padEnd(28)} ${String(o.n).padStart(3)} cặp, sâu nhất ${(o.deep * 100).toFixed(0).padStart(3)}cm, ${(o.secs / hours).toFixed(0).padStart(6)} s/h, điểm ${(o.score / hours).toFixed(0)}`);
	for (const h of list.slice(0, Number(process.argv[3] ?? 70))) console.log(`${rank(h).toFixed(0).padStart(7)} ${(h.depth * 100).toFixed(0).padStart(3)}cm ${(h.secs / hours).toFixed(0).padStart(5)}s/h thấy ${(100 * h.seen / Math.max(1, h.tried)).toFixed(0).padStart(3)}%  ${h.key}  [cảnh ${h.scene.seed} t=${h.t.toFixed(1)} @${h.at.map(v => v.toFixed(2)).join()}] ${h.note}`);
}
