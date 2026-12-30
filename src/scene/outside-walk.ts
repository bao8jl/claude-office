// Người đi bộ: mạng lối đi, chờ đèn, tránh nhau, và những chỗ ghé lại (trà đá, cà phê, ghế đá, đá cầu...). Không ai hiện ra giữa phố: chỉ vào ra ở mép xa, trong hẻm hoặc sau xe buýt.
import * as THREE from "three";
import { BEND, G, Kit, mix, Shades, Troupe, TURN, ZEBRA } from "./outside-kit.ts";
import { want, type Habit } from "./outside-day.ts";
import { blob, cycle, ELBOW, HAND, HIP, KINDS, P, SHOULDER, stride, tube, type Kind, type KindName } from "./outside-people.ts";
import { BUS_STOP, reach, type Signal } from "./outside-traffic.ts";
import { C } from "./palette.ts";
import { LANE, type Passer } from "../sim/street.ts";
import { Spring, Swivel } from "./spring.ts";

/** Hai con hẻm giữa dãy nhà, xe bánh mì, bàn trà đá (z tính từ mép nam phòng), quán cà phê, chỗ tập, em thả diều. */
export const ALLEY = { north: 5.6, west: 17.6 }, BREAD = { x: 27.4, z: -1.6 }, TEA = [{ x: -0.4, z: 5.6 }, { x: 3.2, z: 6.3 }], TEA_CART = { x: -1.5, z: 3.4 };
export const CAFE = { x: 7, w: 5.6, z: -13 }, LAWN = { x: 12.6, z: 8 }, KID = { x: 30.7, z: 13.4 }, BENCHES = [{ x: 12.4, z: 3.1, front: true }, { x: 34.2, z: 14, front: false }];
/** Xe của tài xế công nghệ dựng sát lề. */
export const PARKED = [{ x: 9.4, z: -3.4, yaw: -Math.PI / 2 }, { x: -10.8, z: 3.4, yaw: 0 }];
const FAR = BEND - TURN - 4.65, NEAR = LANE.north, SIDE = LANE.west, YARD = LANE.east;

interface Node { x: number; z: number; front?: boolean }
const NODES: Record<string, Node> = {
	Ef: { x: 74, z: FAR }, X0f: { x: ZEBRA.x, z: FAR }, B: { x: BUS_STOP.x, z: FAR }, Cf: { x: CAFE.x + 0.7, z: FAR }, A0: { x: ALLEY.north + 0.12, z: FAR }, A0x: { x: ALLEY.north + 0.12, z: -18.5 }, K1: { x: BEND, z: FAR },
	K2: { x: FAR, z: BEND }, D1: { x: FAR, z: PARKED[1].z }, X1f: { x: FAR, z: ZEBRA.z }, A1: { x: FAR, z: ALLEY.west - 0.12 }, A1x: { x: -18.5, z: ALLEY.west - 0.12 }, Sf: { x: FAR, z: 88 },
	En: { x: 74, z: -3.4 }, J: { x: YARD, z: -3.4 }, X0n: { x: ZEBRA.x, z: NEAR }, D0: { x: PARKED[0].x, z: NEAR }, Kn: { x: NEAR, z: NEAR }, W1: { x: NEAR, z: 4.8 }, W2: { x: SIDE, z: 6 }, X1n: { x: SIDE, z: ZEBRA.z },
	P0: { x: SIDE, z: 1.4, front: true }, Sn: { x: SIDE, z: 88 }, T: { x: 1.4, z: 1.5, front: true }, P1: { x: 9, z: 1.5, front: true }, P2: { x: YARD, z: 1.5, front: true }, E1: { x: YARD, z: 11.5 },
	Q1: { x: 28.4, z: 13.7 }, Q2: { x: 31.6, z: 15.3 }, Q3: { x: 34.2, z: 15.3 }, Q4: { x: 74, z: 16 },
};
const EDGES = ["Ef X0f", "X0f B", "B Cf", "Cf A0", "A0 K1", "A0 A0x", "K1 K2", "K2 D1", "D1 X1f", "X1f A1", "A1 A1x", "A1 Sf", "En J", "J X0n", "X0n D0", "D0 Kn", "Kn W1", "W1 W2", "W2 X1n", "X1n P0", "P0 Sn", "P0 T", "T P1", "P1 P2", "P2 E1", "E1 J", "E1 Q1", "Q1 Q2", "Q2 Q3", "Q3 Q4", "X0f X0n", "X1f X1n"].map(e => e.split(" ") as [string, string]);
const EXITS = new Map([["Ef", 1], ["En", 1], ["Sf", 1], ["Sn", 1], ["A0x", 0.6], ["A1x", 0.6], ["Q4", 0.7]]), OUT = [...EXITS.keys()];

type Act = "sip" | "laptop" | "rest" | "stand" | "sell" | "drill" | "kick" | "kite" | "loaf";
export interface Spot { habit: Habit; act: Act; node: string; x: number; z: number; yaw: number; seat: number; from: [number, number]; via: [number, number][]; front: boolean; by: Walker | null }
const SPOTS: Spot[] = [];
{
	const spot = (habit: Habit, act: Act, node: string, x: number, z: number, yaw: number, o: { seat?: number; from?: [number, number]; via?: [number, number][]; front?: boolean } = {}) =>
		SPOTS.push({ habit, act, node, x, z, yaw, seat: o.seat ?? 0, from: o.from ?? [x, z], via: o.via ?? [], front: o.front ?? false, by: null });
	const PI = Math.PI, [a, b] = TEA, tea = (x: number, z: number, yaw: number, via: [number, number][]) => spot("tea", "sip", "T", x, z, yaw, { seat: 0.3, from: [x - Math.sin(yaw) * 0.52, z - Math.cos(yaw) * 0.52], via, front: true });
	tea(a.x + 0.72, a.z, -PI / 2, [[1.4, 5]]); tea(a.x, a.z - 0.7, 0, [[1.4, 3.6]]); tea(a.x, a.z + 0.7, PI, [[1.4, 7.3]]);
	tea(b.x - 0.74, b.z, PI / 2, [[1.4, 5.5]]); tea(b.x, b.z - 0.7, 0, [[1.6, 4.3]]); tea(b.x, b.z + 0.7, PI, [[1.4, 8]]); tea(b.x + 0.74, b.z, -PI / 2, [[1.4, 8.3], [4.9, 8.2]]);
	spot("keeper", "sell", "P0", TEA_CART.x, TEA_CART.z - 0.72, 0, { front: true }); spot("keeper", "sell", "J", BREAD.x, BREAD.z - 0.72, 0, { via: [[26, -2.6]] });
	spot("keeper", "sell", "Cf", CAFE.x + CAFE.w - 0.75, CAFE.z - 2.1, -PI / 2, { via: [[CAFE.x + 0.7, CAFE.z - 1.6], [CAFE.x + CAFE.w - 0.75, CAFE.z - 1.6]] });
	for (let i = 0; i < 4; i++) { const x = CAFE.x + 1.5 + i * 0.84; spot("cafe", "laptop", "Cf", x, CAFE.z - 0.82, 0, { seat: 0.4, from: [x, CAFE.z - 1.36], via: [[CAFE.x + 0.7, CAFE.z - 1.6]] }); }
	for (const { x, z, front } of BENCHES) for (const s of [-0.42, 0.42]) front ? spot("bench", "rest", "P1", x + s, z, 0, { seat: 0.36, from: [x + s, z + 0.55], via: [[10.4, 2.6], [10.7, 3.9]], front }) : spot("bench", "rest", "Q3", x + s, z, PI, { seat: 0.36, from: [x + s, z + 0.55] });
	for (let i = 0; i < 3; i++) spot("bread", "stand", "J", 26.5 + i * 0.85, -0.55, PI, { via: [[25.4, 0.45], [26.5 + i * 0.85, 0.4]] });
	for (let i = 0; i < 4; i++) spot("shelter", "stand", "B", BUS_STOP.x - 1.2 + i * 0.8, BUS_STOP.z - 0.15, 0);
	for (let i = 0; i < 4; i++) spot("drill", "drill", "P1", LAWN.x - 2 + (i % 2) * 1.5 + (i >> 1) * 1.7, LAWN.z - 0.9 + (i % 2) * 1.5, PI / 4, { via: [[9.3, 5.6]], front: true });
	for (let i = 0; i < 4; i++) { const g = (i / 4) * PI * 2 + 0.4; spot("kick", "kick", "P1", LAWN.x + Math.sin(g) * 1.45, LAWN.z + Math.cos(g) * 1.45, g + PI, { via: [[9.3, 5.6]], front: true }); }
	spot("kite", "kite", "Q1", KID.x, KID.z, -2.9);
	PARKED.forEach((p, i) => spot("driver", "loaf", `D${i}`, p.x, p.z, p.yaw, { seat: 0.62, from: [p.x + (i ? -0.62 : 0), p.z + (i ? 0 : 0.62)] }));
}

interface Path { x: number[]; z: number[]; front: boolean[]; flag: number[] }
interface Dog { x: Spring; z: Spring; yaw: Swivel; phase: number; coat: THREE.Color; sniff: number; size: number }
export interface Walker {
	habit: Habit; name: KindName; gait: Kind["gait"]; carry?: [number, number]; path: Path; i: number; d: number; gone: number; v: number; top: number; x: number; z: number; yaw: Swivel; side: Spring; phase: number; pose: Float32Array;
	spot: Spot | null; mode: "walk" | "act"; left: number; sit: Spring; nap: Spring; look: Spring; pause: number; nextPause: number; face: number; cross: number; age: number; seed: number; a: THREE.Color; b: THREE.Color; dog: Dog | null; board: boolean; slot: number; queue: number;
}
type Role = { kinds: (hour: number) => KindName[]; stay?: [number, number] };
const STREET = (h: number): KindName[] => ((h > 6.5 && h < 9) || (h > 16.8 && h < 18.8) ? ["office", "office", "dress", "man", "hoodie", "boba"] : ["man", "hoodie", "dress", "boba", "office"]);
const ROLES: Partial<Record<Habit, Role>> = {
	walk: { kinds: STREET }, school: { kinds: () => ["pupil"] }, granny: { kinds: () => ["granny"] }, kid: { kinds: () => ["kid"] }, jog: { kinds: () => ["runner"] }, dog: { kinds: () => ["man", "granny", "dress", "elder"] },
	mother: { kinds: () => ["mother"] }, courier: { kinds: () => ["courier"] }, sweep: { kinds: () => ["sweeper"] },
	drill: { kinds: () => ["granny", "elder"], stay: [400, 900] }, kick: { kinds: () => ["man", "runner", "elder", "man"], stay: [300, 700] }, kite: { kinds: () => ["kid"], stay: [400, 900] },
	tea: { kinds: h => (h < 10 ? ["elder", "man", "office"] : ["man", "hoodie", "office", "man"]), stay: [70, 260] }, cafe: { kinds: () => ["hoodie", "office", "man", "hoodie"], stay: [150, 500] }, bench: { kinds: h => (h < 9 ? ["elder", "granny"] : ["man", "hoodie", "elder"]), stay: [60, 200] },
	bread: { kinds: STREET, stay: [14, 34] }, shelter: { kinds: h => (h < 8 ? ["office", "pupil", "boba"] : ["office", "boba", "hoodie", "dress"]), stay: [150, 200] }, keeper: { kinds: () => ["vendor"], stay: [9e4, 9e4] }, driver: { kinds: () => ["driver"], stay: [300, 900] },
};
const HABITS = Object.keys(ROLES) as Habit[];
const COATS = [mix(C.mustard, C.wood, 0.35), C.cream, mix(C.woodDark, C.ink, 0.4), mix(C.clay, C.wood, 0.3)];
const clamp = THREE.MathUtils.clamp, ease = (k: number) => k * k * (3 - 2 * k), bell = (u: number, a: number, b: number) => ease(clamp((u - a) / 0.08, 0, 1)) * ease(clamp((b - u) / 0.08, 0, 1));
const len = (p: Path, i: number) => Math.hypot(p.x[i + 1] - p.x[i], p.z[i + 1] - p.z[i]);
const heading = (w: Walker) => Math.atan2(w.path.x[w.i + 1] - w.path.x[w.i], w.path.z[w.i + 1] - w.path.z[w.i]);
/** Đông nhất chừng này người, để giờ tan tầm vẫn dưới 90.000 tam giác. */
const CROWD = 42;
/** Chỗ đứng đợi đèn: hai người đầu ở nửa phải để người bên kia sang còn lối. */
const SLOTS = [0.34, 0.95, -0.34, -0.95];
/** Chân người ngồi trên yên xe để lên sàn xe. */
const LOAF = reach(0.36 - 0.7, 0.4, 0.28, 0.25, -1);

/** `into` là null khi chạy thử không có màn hình (tests). */
export function makeWalkers(random: () => number, into: THREE.Object3D | null, shades: Shades | null, dots: Troupe | null, signals: Signal[], bus: { stopped: boolean; came: number }) {
	const list: Walker[] = [], o = new THREE.Object3D(), pick = <T>(l: T[]) => l[Math.floor(random() * l.length)], hand = new THREE.Vector3(), troupes = new Map<KindName, Troupe>(), idle = new Float32Array(12), dogPose = new Float32Array(12);
	const spots = SPOTS.map(s => ({ ...s }));
	/** Người của văn phòng đang đi ngoài phố, để người dưng cũng né họ. */
	let ours: readonly Passer[] = [];
	let dogs: Troupe | null = null, leash: Troupe | null = null, turn = 0, depth = 14, clock = 0, seen = 0, wait = 0;
	if (into) {
		for (const name of Object.keys(KINDS) as KindName[]) { const k = new Kit(true); KINDS[name].build(k); troupes.set(name, new Troupe(k, KINDS[name].cap, into)); }
		const k = new Kit(true); dog(k); dogs = new Troupe(k, 4, into);
		const l = new Kit(true); l.box(1, 1, 1, C.bad, 0, 0, 0); leash = new Troupe(l, 4, into);
	}
	const full = (name: KindName) => { let n = 0; for (const w of list) if (w.name === name) n++; return n >= KINDS[name].cap; };

	/** Đường ngắn nhất giữa hai nút, trọng số hơi ngẫu nhiên để mỗi người một lối. */
	function route(from: string, to: string): string[] {
		const cost = new Map([[from, 0]]), back = new Map<string, string>(), open = new Set([from]), odd = EDGES.map(() => 0.8 + random() * 0.6);
		while (open.size) {
			let n = "", best = Infinity;
			for (const e of open) if (cost.get(e)! < best) { best = cost.get(e)!; n = e; }
			open.delete(n);
			if (n === to) break;
			EDGES.forEach(([p, q], i) => {
				const m = p === n ? q : q === n ? p : "";
				if (!m || (EXITS.has(m) && m !== to)) return;
				const a = NODES[p], b = NODES[q], c = best + Math.hypot(a.x - b.x, a.z - b.z) * odd[i];
				if (c < (cost.get(m) ?? Infinity)) { cost.set(m, c); back.set(m, n); open.add(m); }
			});
		}
		const out = [to];
		while (out[0] !== from) out.unshift(back.get(out[0])!);
		return out;
	}
	/** Từ chuỗi nút (và lối rẽ vào chỗ ngồi) thành đường gấp khúc bo góc. `flag`: 1 + số vạch là mép đường sắp bước xuống, âm là đã sang bên kia. */
	function lay(names: string[], start: Spot | null, end: Spot | null): Path {
		const raw: { x: number; z: number; front: boolean; flag: number }[] = [], add = (x: number, z: number, front = false, flag = 0) => { raw.push({ x, z: z + (front ? depth : 0), front, flag }); };
		if (start) { add(...start.from, start.front); for (const v of [...start.via].reverse()) add(...v, start.front); }
		names.forEach((n, i) => {
			const a = NODES[n], m = names[i + 1];
			add(a.x, a.z, a.front);
			if (n[0] === "X" && m?.[0] === "X" && n[1] === m[1]) {
				const c = Number(n[1]), near = BEND - TURN + 3.3, far = BEND - TURN - 3.3, [p, q] = n[2] === "n" ? [near, far] : [far, near];
				if (c === 0) { add(ZEBRA.x, p, false, 1); add(ZEBRA.x, q, false, -1); } else { add(p, ZEBRA.z, false, 2); add(q, ZEBRA.z, false, -2); }
			}
			if ((n === "K1" && m === "K2") || (n === "K2" && m === "K1")) for (let j = 1; j < 7; j++) { const g = ((n === "K1" ? j : 7 - j) / 7) * (Math.PI / 2), r = BEND - FAR; add(BEND - Math.sin(g) * r, BEND - Math.cos(g) * r); }
		});
		if (end) { for (const v of end.via) add(...v, end.front); add(...end.from, end.front); }
		const path: Path = { x: [], z: [], front: [], flag: [] }, put = (x: number, z: number, front: boolean, flag: number) => { path.x.push(x); path.z.push(z); path.front.push(front); path.flag.push(flag); };
		raw.forEach((p, i) => {
			const a = raw[i - 1], b = raw[i + 1];
			if (!a || !b || p.flag) return put(p.x, p.z, p.front, p.flag);
			const la = Math.hypot(a.x - p.x, a.z - p.z), lb = Math.hypot(b.x - p.x, b.z - p.z);
			if (la < 0.05 || lb < 0.05) return;
			const ax = (a.x - p.x) / la, az = (a.z - p.z) / la, bx = (b.x - p.x) / lb, bz = (b.z - p.z) / lb;
			if (ax * bx + az * bz < -0.985) return put(p.x, p.z, p.front, 0);
			const r = Math.min(0.8, la * 0.45, lb * 0.45);
			for (const t of [0, 0.3, 0.7, 1]) { const u = (1 - t) * (1 - t) * r, w = t * t * r; put(p.x + ax * u + bx * w, p.z + az * u + bz * w, p.front, 0); }
		});
		return path;
	}
	/** Một lối ra, không quay lại đúng bên phố vừa vào. */
	const exit = (not = "  ") => { for (;;) { const e = pick(OUT); if (random() < EXITS.get(e)! && e !== not && e[0] !== not[0]) return e; } };
	const dye = (l: THREE.ColorRepresentation[]) => new THREE.Color(l[turn++ % l.length]);
	const heel = (w: Walker) => { const d = w.dog; if (!d) return; d.x.set(w.x + Math.sin(w.yaw.x) * 0.9); d.z.set(w.z + Math.cos(w.yaw.x) * 0.9); d.yaw.set(w.yaw.x); };
	function make(habit: Habit, name: KindName, path: Path, s: Spot | null): Walker {
		const kind: Kind = KINDS[name], g = kind.gait, stay = ROLES[habit]?.stay ?? [0, 0];
		const w: Walker = {
			habit, name, gait: g, carry: kind.carry, path, i: 0, d: 0, gone: 99, v: g.speed, top: g.speed * (0.9 + random() * 0.22), x: path.x[0], z: path.z[0], yaw: new Swivel(), side: new Spring(), phase: random() * 6, pose: new Float32Array(12),
			spot: s, mode: "walk", left: stay[0] + random() * (stay[1] - stay[0]), sit: new Spring(), nap: new Spring(), look: new Spring(), pause: 0, nextPause: 8 + random() * 30, face: 0, cross: -1, age: random() * 50, seed: random() * 9, a: dye(kind.tops), b: dye(kind.lows),
			dog: habit === "dog" ? { x: new Spring(), z: new Spring(), yaw: new Swivel(), phase: 0, coat: new THREE.Color(pick(COATS)), sniff: 0, size: 0.8 + random() * 0.35 } : null, board: false, slot: -1, queue: 0,
		};
		w.side.set(0.34); w.yaw.set(heading(w)); locate(w); heel(w);
		if (s) s.by = w;
		list.push(w);
		return w;
	}
	/** Thêm một người cho thói quen này; `scatter` là rải sẵn khi mở app. */
	function add(habit: Habit, hour: number, scatter: boolean) {
		const role = ROLES[habit]!, name = pick(role.kinds(hour));
		if (full(name) || (list.length >= CROWD && habit !== "keeper")) return;
		let s: Spot | null = null;
		if (role.stay) {
			const free = spots.filter(p => p.habit === habit && !p.by);
			if (!free.length) return;
			s = pick(free);
		}
		const from = exit(), path = s ? lay(route(from, s.node), null, s) : lay(route(from, exit(from)), null, null);
		if (!scatter && list.some(w => Math.hypot(w.x - path.x[0], w.z - path.z[0]) < 1.6)) return;
		const w = make(habit, name, path, s);
		if (scatter && s) { w.i = path.x.length - 2; settle(w); w.sit.set(1); w.left *= random(); w.yaw.set(s.yaw); }
		else if (scatter) {
			// Rải theo quãng đường, né chỗ đang có người và vạch sang đường
			let sum = 0, fits = false;
			for (let i = 0; i + 1 < path.x.length; i++) sum += len(path, i);
			for (let k = 0; k < 20 && !fits; k++) {
				w.d = random() * sum; w.i = 0;
				while (w.i < path.x.length - 2 && w.d > len(path, w.i)) w.d -= len(path, w.i++);
				locate(w);
				fits = path.flag[w.i] <= 0 && Math.max(w.x, w.z) < 46 && !list.some(q => q !== w && Math.hypot(q.x - w.x, q.z - w.z) < 1.4);
			}
			if (!fits) { list.splice(list.indexOf(w), 1); return; }
			w.yaw.set(heading(w)); heel(w);
		} else if (habit === "school" && random() < 0.75 && !full(name)) { const f = make(habit, name, path, null); w.d = 1.3; f.top = w.top; f.nextPause = w.nextPause = 1e9; }
	}
	function locate(w: Walker) {
		const p = w.path, i = w.i, l = len(p, i) || 1, dx = (p.x[i + 1] - p.x[i]) / l, dz = (p.z[i + 1] - p.z[i]) / l;
		w.x = p.x[i] + dx * w.d - dz * w.side.x; w.z = p.z[i] + dz * w.d + dx * w.side.x;
	}
	function settle(w: Walker) { const s = w.spot!; w.mode = "act"; w.v = 0; w.side.set(0); w.x = s.from[0]; w.z = s.from[1] + (s.front ? depth : 0); }
	function depart(w: Walker, path: Path) { w.spot!.by = null; w.spot = null; w.path = path; w.i = 0; w.d = 0; w.gone = 0; w.v = 0; w.mode = "walk"; w.side.set(0); w.sit.set(0); w.nap.set(0); w.pause = 0; w.slot = -1; }

	function walk(w: Walker, dt: number) {
		const p = w.path, last = p.x.length - 1;
		let goal = w.top, ahead = len(p, w.i) - w.d, rest = Infinity;
		if (w.spot && w.i >= last - 14) { rest = ahead; for (let i = w.i + 1; i < last; i++) rest += len(p, i); goal = Math.min(goal, 0.25 + Math.sqrt(2 * rest)); }
		// Đèn chưa cho sang thì đứng lại ở mép, ngó hai bên
		let curb = false;
		for (let i = w.i + 1; i <= last && ahead < (w.dog ? 2 : 1.2); ahead += len(p, i), i++) if (p.flag[i] > 0) {
			const light = signals[p.flag[i] - 1];
			light.want = true;
			if (!light.walk) {
				// Mỗi người nhận một chỗ đứng: bốn người ngang nhau, đông hơn thì hàng sau
				if (w.slot < 0) { w.queue = p.flag[i] * p.x[i] + p.z[i]; w.slot = 0; while (list.some(q => q !== w && q.queue === w.queue && q.slot === w.slot)) w.slot++; }
				goal = Math.min(goal, Math.sqrt(3 * Math.max(0, ahead - (w.dog ? 1.15 : 0.25) - (w.slot >> 2) * 0.75))); curb = goal < 0.3;
			}
			break;
		}
		if (w.pause <= 0 && w.cross < 0 && !curb && !w.spot && w.gone > 6 && w.habit !== "jog" && w.habit !== "courier" && (w.nextPause -= dt) < 0) {
			const sweep = w.habit === "sweep";
			w.pause = sweep ? 9 + random() * 8 : 2 + random() * 3.5; w.nextPause = sweep ? 3 + random() * 5 : 14 + random() * 30; w.face = heading(w) + (random() < 0.5 ? 1 : -1) * (0.7 + random() * 0.8);
		}
		if (w.pause > 0) { w.pause -= dt; if (w.cross < 0) goal = 0; }
		// Tránh nhau: cùng chiều thì đi chậm theo sau, ngược chiều thì nép sang phải
		const yaw = heading(w), fx = Math.sin(yaw), fz = Math.cos(yaw), wide = w.name === "mother" || w.dog ? 1.7 : 1;
		let side = w.slot >= 0 ? SLOTS[w.slot & 3] : rest < 6 || w.gone < 6 ? 0 : 0.34, push = 0;
		const dodge = (q: Passer) => {
			const dx = q.x - w.x, dz = q.z - w.z;
			if (q === w || Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4) return;
			const go = dx * fx + dz * fz, across = dz * fx - dx * fz, off = Math.abs(across), near = Math.hypot(dx, dz);
			if (near < 0.62) push += (across > 0.02 || (across > -0.02 && w.seed > q.seed) ? -1 : 1) * (0.62 - near);
			if (w.slot >= 0 && w.cross < 0) return;
			if (go < 0.05 || go > 2.4 || off > 0.6) return;
			const same = q.mode === "walk" ? fx * Math.sin(q.yaw.x) + fz * Math.cos(q.yaw.x) : 0;
			if (same > 0.3 && q.v > 0.15) { if (go < wide + 0.5) goal = Math.min(goal, q.v * (go < wide ? 0.6 : 1)); if (w.top > q.top * 1.25) side = -0.45; }
			// Người đứng yên chắn trước: chờ một nhịp rồi vòng qua
			else if (q.v <= 0.15) { if (go < wide * 0.75 && off < 0.42) goal = Math.min(goal, 0.35); side = q.side.x > 0 || q.mode === "act" ? -0.5 : 0.46; }
			else { side = Math.max(side, 0.46); if (go < 0.55 && off < 0.4) goal = Math.min(goal, 0.4); }
		};
		for (const q of list) {
			dodge(q);
			// Chó của người khác đi trước chủ gần một mét, phải né riêng
			if (q.dog && q !== w) { const dx = q.dog.x.x - w.x, dz = q.dog.z.x - w.z, near = Math.hypot(dx, dz); if (near < 0.55) push += (dz * fx - dx * fz > 0 ? -1 : 1) * (0.55 - near); }
		}
		for (const q of ours) dodge(q);
		w.v += clamp(goal - w.v, -4.5 * dt, 2.4 * dt);
		w.d += w.v * dt; w.gone += w.v * dt;
		while (w.d >= len(p, w.i)) {
			if (w.i >= last - 1) { if (w.spot) settle(w); else w.i = -1; return; }
			w.d -= len(p, w.i++);
			const f = p.flag[w.i];
			if (f > 0) w.cross = f - 1; else if (f < 0) { w.cross = -1; w.slot = -1; }
		}
		if (w.cross >= 0) signals[w.cross].on++;
		w.side.to(side, 3.2, 1, dt); w.side.x = clamp(w.side.x + push * 14 * dt, w.slot < 0 ? -0.55 : -1, w.slot < 0 ? 0.55 : 1); locate(w);
		const still = w.v < 0.12 && w.pause > 0;
		w.yaw.to(still ? w.face : heading(w), still ? 4 : 7, 1, dt);
		w.look.to(curb ? Math.sin(w.age * 1.3) * 0.75 : still ? Math.sin(w.age * 0.9 + w.seed) * 0.45 : 0, 6, 1, dt);
	}
	/** Dáng ở chỗ ghé. Trả về độ cao so với mặt đất. */
	function act(w: Walker, hour: number, dt: number): number {
		const s = w.spot!, p = w.pose, t = w.age, size = w.gait.size;
		w.left -= dt;
		if (w.left > 25 && want(s.habit, hour) < 0.25) w.left = random() * 25;
		// Đợi xe: buýt đỗ thì bước lên
		if (s.habit === "shelter" && bus.stopped && w.sit.x > 0.5 && !w.board) { w.left = Math.min(w.left, 0.2 + w.seed * 0.25); w.board = true; }
		const done = w.left <= 0;
		w.sit.to(done ? 0 : 1, s.seat ? 5 : 9, 1, dt);
		if (done && w.board) {
			w.board = false;
			depart(w, bus.stopped ? { x: [w.x, BUS_STOP.x, BUS_STOP.x], z: [w.z, BUS_STOP.z + 0.35, BUS_STOP.z + 0.85], front: [false, false, false], flag: [0, 0, 0] } : lay(route(s.node, exit()), s, null));
			return 0;
		}
		if (done && w.sit.x < 0.03) { depart(w, lay(route(s.node, exit()), s, null)); return 0; }
		const k = ease(clamp(w.sit.x, 0, 1)), drop = s.seat ? k * (s.seat + 0.085 * size - HIP * size) : 0;
		w.x = s.from[0] + (s.x - s.from[0]) * k; w.z = s.from[1] + (s.z - s.from[1]) * k + (s.front ? depth : 0);
		w.yaw.to(s.yaw, 5, 1, dt);
		p.fill(0);
		p[P.look] = w.look.to(Math.sin(t * 0.37 + w.seed) * Math.sin(t * 0.23) * 0.8, 3, 1, dt); p[P.bow] = 0.02 * Math.sin(t * 1.6 + w.seed);
		const seat = (thigh: number, shin: number) => { p[P.legL] = p[P.legR] = thigh * k; p[P.kneeL] = p[P.kneeR] = shin * k; };
		const arms = (al: number, el: number, ar: number, er: number) => { p[P.armL] = al * k; p[P.elbowL] = el * k; p[P.armR] = ar * k; p[P.elbowR] = er * k; };
		if (s.act === "sip" || s.act === "rest") {
			const u = (t * 0.13 + w.seed) % 1, r = s.act === "sip" || w.carry ? bell(u, 0.1, 0.42) : 0;
			seat(-1.5, 1.42); arms(-0.62, -0.75, -0.66 - 0.42 * r, -0.95 - 0.95 * r);
			p[P.nod] = -0.16 * r; p[P.look] *= 1 - r; p[P.bow] = 0.1 * k * (1 - r);
		} else if (s.act === "laptop") {
			const u = (t * 0.06 + w.seed) % 1, r = bell(u, 0.6, 0.75);
			seat(-1.5, 1.42); arms(-0.85 + 0.03 * Math.sin(t * 17), -0.72 + 0.05 * Math.sin(t * 13), -0.85 - 0.25 * r + 0.03 * Math.cos(t * 15) * (1 - r), -0.72 - 1.1 * r);
			p[P.nod] = 0.2 * (1 - r); p[P.look] *= 0.5; p[P.bow] = 0.1;
		} else if (s.act === "stand") { if (w.carry) { p[P.armR] = w.carry[0]; p[P.elbowR] = w.carry[1]; } p[P.twist] = Math.sin(t * 0.5 + w.seed) * 0.1; }
		else if (s.act === "sell") {
			const q = w.nap.to(Math.sin(t * 0.31 + w.seed) > -0.3 ? 1 : 0.25, 3, 1, dt), m = 0.14 * q * Math.sin(t * 4.2);
			arms(-0.75 * q + m, -0.8 * q, -0.75 * q - m, -0.8 * q); p[P.bow] = 0.14 * q; p[P.nod] = 0.15 * q; p[P.look] *= 1 - 0.7 * q;
		} else if (s.act === "drill") {
			// Bài thể dục nhịp chậm: cả nhóm theo cùng một nhịp, mỗi người lệch một chút
			const b = clock * 1.9 + w.seed * 0.05, up = 0.5 - 0.5 * Math.cos(b), side = Math.sin(b / 2), l = Math.max(0, side) * up, r = Math.max(0, -side) * up;
			arms(-2.9 * up, -0.35 * (1 - up), -2.9 * up, -0.35 * (1 - up)); p[P.legL] = -0.75 * l; p[P.kneeL] = 1.2 * l; p[P.legR] = -0.75 * r; p[P.kneeR] = 1.2 * r;
			p[P.twist] = side * 0.35; p[P.look] = 0; p[P.nod] = -0.18 * up;
		} else if (s.act === "kick") {
			const hit = game.next === s ? ease(clamp((game.u - 0.78) / 0.2, 0, 1)) : game.last === s ? 1 - ease(clamp(game.u / 0.25, 0, 1)) : 0;
			p[P.legR] = -1.05 * hit; p[P.kneeR] = 0.75 * hit; arms(-0.25 - 0.4 * hit, -0.7, -0.25 + 0.7 * hit, -0.6); p[P.bow] = 0.06 - 0.18 * hit; p[P.nod] = -0.22 * Math.sin(Math.PI * game.u);
			let turnTo = Math.atan2(game.x - w.x, game.z - w.z) - s.yaw;
			turnTo -= Math.round(turnTo / (Math.PI * 2)) * Math.PI * 2;
			p[P.look] = w.look.to(clamp(turnTo, -0.9, 0.9), 9, 1, dt);
		} else if (s.act === "kite") { arms(-1.9 + 0.12 * Math.sin(t * 1.3), -0.5, -1.45 + 0.2 * Math.sin(t * 1.7), -0.8); p[P.nod] = -0.38; p[P.look] = 0.2 * Math.sin(t * 0.6); }
		else {
			// Tài xế ngồi trên yên xem điện thoại; giữa trưa ngả lưng ra yên ngủ
			const n = ease(clamp(w.nap.to(hour > 11.2 && hour < 14.6 && !done ? 1 : 0, 1.6, 1, dt), 0, 1));
			seat(LOAF[0] + n * 0.55, LOAF[1] - n * 0.75); arms(-0.62 + n * 0.5, -1.2 - n * 0.25, -0.62 + n * 0.45, -1.25 - n * 0.2); p[P.nod] = 0.28 * (1 - n) + 0.02 * Math.sin(t * 1.7) * n; p[P.look] *= 0.4 * (1 - n);
		}
		return drop;
	}
	/** Trận đá cầu: quả cầu bay cong từ người này sang người kia. */
	const game: { last: Spot | null; next: Spot | null; u: number; x: number; z: number } = { last: null, next: null, u: 0, x: 0, z: 0 };
	const ready = (s: Spot | null) => s?.act === "kick" && s.by?.mode === "act" && s.by.left > 0.5 && s.by.sit.x > 0.9;
	function play(dt: number) {
		game.u += dt / 1.25;
		if (game.u >= 1 || !ready(game.next)) {
			const from = ready(game.next) ? game.next : (spots.find(ready) ?? null);
			let n = Math.floor(random() * 3), to: Spot | null = null;
			for (let again = 0; again < 3 && !to; again++) for (const s of spots) if (s !== from && ready(s) && n-- <= 0) { to = s; break; }
			game.last = from; game.next = to; game.u = 0;
		}
		const a = game.last, b = game.next, u = game.u;
		if (!a || !b) return;
		const ax = a.x + Math.sin(a.yaw) * 0.42, az = a.z + Math.cos(a.yaw) * 0.42 + depth;
		game.x = ax + (b.x + Math.sin(b.yaw) * 0.42 - ax) * u; game.z = az + (b.z + Math.cos(b.yaw) * 0.42 + depth - az) * u;
		const y = G + 0.42 + 6.2 * u * (1 - u);
		dot(game.x, y, game.z, 0.055, CORK); dot(game.x, y + 0.09, game.z, 0.085, FEATHER);
	}
	const dot = (x: number, y: number, z: number, r: number, c: THREE.Color) => { if (!dots) return; o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.setScalar(r); o.updateMatrix(); dots.add(o.matrix, idle, c); };
	function draw(w: Walker, y: number) {
		const size = w.gait.size, n = w.spot?.act === "loaf" ? ease(clamp(w.nap.x, 0, 1)) : 0;
		o.position.set(w.x, G + 0.01 + y, w.z); o.rotation.set(0, w.yaw.x, w.mode === "walk" ? Math.sin(w.phase) * 0.028 * Math.min(1, w.v) : 0, "YXZ"); o.scale.setScalar(size);
		if (n) {
			// Ngả quanh hông: hông vẫn nằm trên yên
			const a = -1.28 * n, h = HIP * size, back = -h * Math.sin(a) + 0.1 * n;
			o.rotation.x = a; o.position.y += h * (1 - Math.cos(a)); o.position.x += Math.sin(w.yaw.x) * back; o.position.z += Math.cos(w.yaw.x) * back;
		}
		o.updateMatrix();
		troupes.get(w.name)!.add(o.matrix, w.pose, w.a, w.b);
		const long = w.name === "mother" ? 0.75 : 0.4;
		shades!.add(w.x, w.z, 0.4 * size, long * size, w.yaw.x);
		if (w.spot?.act === "sip" && !w.carry && w.sit.x > 0.9) {
			// Ly trà đi theo bàn tay phải
			const p = w.pose, a = p[P.armR], e = a + p[P.elbowR], R = SHOULDER - ELBOW, F = ELBOW - HAND;
			hand.set(-0.255, SHOULDER - R * Math.cos(a) - F * Math.cos(e), -R * Math.sin(a) - F * Math.sin(e) + 0.05).applyMatrix4(o.matrix);
			dot(hand.x, hand.y + 0.045, hand.z, 0.062, TEA_COLOR);
		}
	}
	function walkDog(w: Walker, dt: number) {
		const d = w.dog!, yaw = w.yaw.x, ox = d.x.x, oz = d.z.x, stop = w.v < 0.15;
		// Chó đi trước một dây, dừng thì đánh hơi quanh chân chủ; lò xo luôn trễ 2v/3,4 nên cộng bù, không thì chủ giẫm lên chó
		const lead = (stop ? 0.95 + 0.25 * Math.sin(w.age * 0.8) : 1.05) + w.v * (2 / 3.4), out = stop ? 0.5 * Math.sin(w.age * 0.55 + w.seed) : 0.12;
		d.x.to(w.x + Math.sin(yaw) * lead + Math.cos(yaw) * out, 3.4, 1, dt); d.z.to(w.z + Math.cos(yaw) * lead - Math.sin(yaw) * out, 3.4, 1, dt);
		const vx = d.x.x - ox, vz = d.z.x - oz, step = Math.hypot(vx, vz), v = dt ? step / dt : 0;
		if (v > 0.12) d.yaw.to(Math.atan2(vx, vz), 8, 1, dt);
		d.phase += (step * 9) / d.size; d.sniff += (Number(stop) - d.sniff) * (1 - Math.exp(-3 * dt));
		if (!dogs) return;
		trot(dogPose, d.phase, Math.min(1, v * 1.4), d.sniff, w.age);
		o.position.set(d.x.x, G + 0.01, d.z.x); o.rotation.set(0, d.yaw.x, 0); o.scale.setScalar(d.size); o.updateMatrix();
		dogs.add(o.matrix, dogPose, d.coat); shades!.add(d.x.x, d.z.x, 0.22 * d.size, 0.4 * d.size, d.yaw.x);
		// Dây dắt từ tay trái chủ tới cổ chó
		const s = w.gait.size, hx = w.x + Math.cos(yaw) * 0.26 * s, hz = w.z - Math.sin(yaw) * 0.26 * s, hy = G + 0.62 * s, nx = d.x.x + Math.sin(d.yaw.x) * 0.24 * d.size, nz = d.z.x + Math.cos(d.yaw.x) * 0.24 * d.size, ny = G + 0.46 * d.size;
		const dx = nx - hx, dy = ny - hy, dz = nz - hz, flat = Math.hypot(dx, dz);
		o.position.set(hx, hy, hz); o.rotation.set(Math.atan2(flat, dy), Math.atan2(dx, dz), 0, "YXZ"); o.scale.set(0.016, Math.hypot(flat, dy), 0.016); o.updateMatrix(); leash!.add(o.matrix, idle);
	}
	return {
		list, spots,
		meet(people: readonly Passer[]) { ours = people; },
		/** Em bé đã đứng yên ở chỗ thả diều. */
		get flying() { const w = spots.find(s => s.act === "kite")?.by; return !!w && w.mode === "act" && w.left > 0.5 && w.sit.x > 0.9; },
		/** Phòng dài ra: chỗ nào thuộc sân trước thì dời theo. */
		fit(to: number) { const d = to - depth; depth = to; for (const w of list) for (let i = 0; i < w.path.z.length; i++) if (w.path.front[i]) w.path.z[i] += d; },
		/** Rải người sẵn theo giờ, dùng khi vừa mở app hoặc giờ nhảy xa. */
		seed(hour: number) {
			list.length = 0; for (const s of spots) s.by = null;
			for (const h of [...HABITS].reverse()) for (let n = Math.round(want(h, hour)), i = 0; i < n; i++) add(h, hour, true);
		},
		update(hour: number, dt: number) {
			clock += dt;
			// Cứ một nhịp xét một lượt: thói quen nào thiếu người nhất thì cho thêm một người đi vào
			if ((wait -= dt) < 0) {
				wait = 0.6 + random() * 0.8;
				let best: Habit | null = null, most = 0.5;
				for (const h of HABITS) { let n = 0; for (const w of list) if (w.habit === h) n++; const lack = want(h, hour) * (0.7 + random() * 0.6) - n; if (lack > most) { most = lack; best = h; } }
				if (best) add(best, hour, false);
			}
			// Khách xuống xe buýt, bước ra từ sau thân xe
			if (bus.came !== seen) {
				seen = bus.came;
				for (let i = 0, n = Math.floor(random() * 3); i < n; i++) {
					const name = pick(STREET(hour));
					if (full(name)) continue;
					// Ra thẳng vỉa hè phía sau, không chen qua chỗ người đang đợi
					const names = route("B", exit()), p = lay(names[1] === "X0f" ? names.slice(1) : names, null, null), x = BUS_STOP.x + 2.2 + i * 0.8;
					p.x.unshift(x, x); p.z.unshift(BUS_STOP.z + 0.85, FAR); p.front.unshift(false, false); p.flag.unshift(0, 0);
					const w = make("walk", name, p, null); w.v = 0; w.gone = 0; w.side.set(0); locate(w);
				}
			}
			for (const g of signals) g.on = 0;
			play(dt);
			for (let i = list.length - 1; i >= 0; i--) {
				const w = list[i];
				w.age += dt;
				let y = 0;
				if (w.mode === "walk") {
					walk(w, dt);
					if (w.i < 0) { list.splice(i, 1); continue; }
					const amount = clamp(w.v / w.top, 0, 1);
					w.phase += (w.v * dt * Math.PI * 2) / (cycle(w.gait) * (0.55 + 0.45 * amount));
					y = stride(w.pose, w.gait, w.phase, Math.sqrt(amount), w.carry) * w.gait.size;
					w.pose[P.look] += w.look.x;
					if (w.name === "mother") w.pose[P.armL] = ((w.phase * cycle(w.gait)) / (Math.PI * 2) / 0.1) % (Math.PI * 2);
					if (w.name === "sweeper") { w.pose[P.twist] = Math.sin(w.age * 2.6) * 0.42; w.pose[P.bow] = 0.2; w.pose[P.nod] = 0.15; }
				} else y = act(w, hour, dt);
				if (w.dog) walkDog(w, dt);
				if (into) draw(w, y);
			}
			if (shades) for (const q of ours) shades.add(q.x, q.z, 0.4, 0.4, 0);
			for (const t of troupes.values()) t.flush();
			dogs?.flush(); leash?.flush();
		},
	};
}
const TEA_COLOR = new THREE.Color("#c98a3f"), CORK = new THREE.Color(C.bad), FEATHER = new THREE.Color(C.cream);

const BODY = new THREE.SphereGeometry(1, 8, 5).toNonIndexed();
/** Chó: chân chéo đi cặp (góc 1, 2), đầu quay (9), cúi (10), đuôi vẫy (11). */
export function dog(k: Kit) {
	k.put(BODY, "A", 0, 0.34, 0, 0.13, 0.13, 0.27).put(BODY, "A", 0, 0.37, 0.14, 0.125, 0.14, 0.13);
	for (const [s, z, c] of [[1, 0.17, 1], [-1, 0.17, 2], [1, -0.18, 2], [-1, -0.18, 1]]) { k.bone([0.32, z, c]); tube(k, [s * 0.075, 0, z], [s * 0.075, 0.34, z], 0.036, "A"); blob(k, 0.045, C.cream, s * 0.075, 0.03, z + 0.02, 0.6, 1.2); }
	k.bone([0.42, 0.2, 10], [0, 0.1, 49]);
	k.put(BODY, "A", 0, 0.56, 0.27, 0.115, 0.11, 0.115); blob(k, 0.065, C.cream, 0, 0.525, 0.38, 0.8, 1.1); blob(k, 0.024, C.ink, 0, 0.55, 0.445);
	tube(k, [0, 0.4, 0.17], [0, 0.55, 0.24], 0.08, "A"); k.cyl(0.095, 0.095, 0.03, C.bad, 0, 0.45, 0.2, 7, 0.4);
	for (const s of [1, -1]) { blob(k, 0.05, "A.8", s * 0.105, 0.6, 0.24, 1.5, 0.7); blob(k, 0.018, C.ink, s * 0.05, 0.58, 0.37); }
	k.bone([0, -0.24, 51]); tube(k, [0, 0.4, -0.24], [0, 0.62, -0.38], 0.032, "A.8"); k.bone();
}
export function trot(p: Float32Array, phase: number, amount: number, sniff: number, t: number) {
	p.fill(0);
	p[0] = Math.sin(phase) * 0.6 * amount; p[1] = -p[0]; p[9] = 0.75 * sniff + 0.05 * Math.sin(phase * 2) * amount; p[8] = 0.3 * sniff * Math.sin(t * 0.9); p[10] = Math.sin(t * (sniff > 0.5 ? 11 : 7)) * 0.5;
}
