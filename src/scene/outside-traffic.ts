// Xe cộ 2026 và đèn tín hiệu: xe tay ga, xe công nghệ chở khách, shipper, xe đưa trẻ đi học, ô tô điện, xe buýt điện, tàu metro trên cao.
import * as THREE from "three";
import { BEND, dynamic, flush, G, Kit, mix, Shades, SOFT, Softs, Troupe, TURN, ZEBRA, type Color } from "./outside-kit.ts";
import { want } from "./outside-day.ts";
import { blob, seated, type Look } from "./outside-people.ts";
import { C } from "./palette.ts";
import { Spring } from "./spring.ts";

const TIRE = C.dark, BLACK = mix(C.ink, C.dark, 0.5), WHITE = "#fdfaf4", GLASS = mix(C.ink, C.sky, 0.22);
/** Đường tàu chạy trên dải giữa của đường phía bắc: tâm z, mặt cầu, các trụ. */
export const METRO = { z: BEND - TURN, y: 8.1, piers: [-27, -14, -1, 12, 25, 38, 51, 64] };
export const BUS_STOP = { x: 14.2, z: -10.6 };

/** Hai khúc xương gập để đầu mút chạm một điểm: trả về góc khúc trên, góc khúc dưới. `fold` -1 là gối, 1 là khuỷu. */
export function reach(dy: number, dz: number, a: number, b: number, fold: number): [number, number] {
	const d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, Math.hypot(dy, dz))), to = Math.atan2(-dz, -dy);
	return [to + fold * Math.acos((a * a + d * d - b * b) / (2 * a * d)), -fold * (Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b)))];
}
/** Thân xe: hình cắt dọc (tới, cao) kéo ngang bề rộng, vát cạnh. */
function hull(k: Kit, pts: [number, number][], wide: number, bevel: number, color: Color, y = 0) {
	const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, h]) => new THREE.Vector2(z, h))), { depth: wide - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, steps: 1 });
	g.translate(0, 0, bevel - wide / 2).rotateY(-Math.PI / 2);
	k.put(g, color, 0, y, 0); g.dispose();
}
function wheel(k: Kit, x: number, z: number, r: number, w: number) {
	k.bone([r, z, 1]);
	const n = r > 0.25 ? 12 : 10;
	k.put(TYRE, TIRE, x, r, z, w, r, r); k.put(TYRE, mix(C.steel, C.cream, 0.3), x, r, z, w * 1.06, r * 0.6, r * 0.6);
	for (let i = 0; i < (n > 10 ? 3 : 2); i++) k.box(w * 1.12, r * 1.02, r * 0.16, TIRE, x, r - r * 0.51 * Math.cos((i * Math.PI) / 3), z - r * 0.51 * Math.sin((i * Math.PI) / 3), 0, (i * Math.PI) / 3);
	k.bone();
}
const TYRE = new THREE.CylinderGeometry(1, 1, 1, 9).rotateZ(Math.PI / 2).toNonIndexed();

/** Xe tay ga điện; dựng cả cho xe đỗ. Yên cao 0,62. */
export function scooter(k: Kit, paint: Color = "A") {
	wheel(k, 0, 0.6, 0.21, 0.11); wheel(k, 0, -0.52, 0.21, 0.12);
	hull(k, [[-0.86, 0.5], [-0.7, 0.34], [-0.2, 0.3], [0.02, 0.3], [0.02, 0.36], [-0.14, 0.54], [-0.8, 0.62]], 0.32, 0.06, paint);
	hull(k, [[-0.05, 0.24], [0.42, 0.24], [0.46, 0.32], [-0.05, 0.32]], 0.3, 0.03, "#4a434e");
	hull(k, [[0.4, 0.26], [0.52, 0.3], [0.52, 0.7], [0.42, 0.94], [0.34, 0.92], [0.42, 0.6]], 0.36, 0.06, paint);
	blob(k, 0.14, paint, 0, 0.4, 0.6, 0.55, 1.6);
	hull(k, [[-0.82, 0.62], [0.02, 0.58], [0, 0.66], [-0.3, 0.7], [-0.8, 0.71]], 0.27, 0.04, BLACK);
	k.box(0.6, 0.045, 0.05, BLACK, 0, 0.97, 0.32);
	for (const s of [1, -1]) { k.box(0.12, 0.05, 0.06, BLACK, s * 0.27, 0.965, 0.31).bar([s * 0.2, 0.98, 0.33], [s * 0.27, 1.13, 0.36], 0.016, BLACK); blob(k, 0.05, BLACK, s * 0.27, 1.15, 0.36, 0.7, 0.4); }
	k.glow = -1.6; k.box(0.17, 0.07, 0.03, WHITE, 0, 0.76, 0.545, 0, -0.2); k.glow = -1; k.box(0.18, 0.045, 0.03, C.bad, 0, 0.56, -0.865); k.glow = 0;
}
/** Người ngồi xe: mông trên yên ở `z`, tay với tới điểm (cao, tới) của xe. */
function ride(k: Kit, o: Look, z: number, size: number, hand: [number, number] | null, foot: [number, number]) {
	const up = 0.76 - 0.58 * size;
	k.frame.makeScale(size, size, size).setPosition(0, up, z);
	const arm = hand ? reach((hand[0] - up) / size - 1, (hand[1] - z) / size, 0.21, 0.2, 1) : [-0.55, -0.9], leg = reach((foot[0] + 0.05 - up) / size - 0.58, (foot[1] - z) / size, 0.28, 0.25, -1);
	seated(k, { ...o, pose: { legL: leg[0], legR: leg[0], kneeL: leg[1], kneeR: leg[1], armL: arm[0], armR: arm[0], elbowL: arm[1], elbowR: arm[1], bow: 0.04 } });
	k.at(0, 0, 0);
}
const DENIM = mix(C.indigo, C.steel, 0.35), HANDS: [number, number] = [0.99, 0.22], FEET: [number, number] = [0.33, 0.2];
function rider(k: Kit) { scooter(k); ride(k, { top: "B", legs: DENIM, sleeve: "long", hat: "helmet", hatColor: "A", bag: BLACK }, -0.2, 1, HANDS, FEET); }
function pair(k: Kit) {
	scooter(k);
	ride(k, { top: C.good, legs: BLACK, sleeve: "long", hat: "helmet", hatColor: C.good }, -0.08, 1, HANDS, FEET);
	ride(k, { top: "B", legs: DENIM, hat: "helmet", hatColor: C.good, hair: "short" }, -0.56, 0.96, null, [0.36, -0.22]);
}
function delivery(k: Kit) {
	scooter(k); ride(k, { top: C.alert, legs: BLACK, sleeve: "long", hat: "helmet", hatColor: C.alert }, -0.1, 1, HANDS, FEET);
	k.box(0.56, 0.54, 0.54, "B", 0, 0.74, -0.68).box(0.58, 0.07, 0.56, WHITE, 0, 1.24, -0.68).box(0.3, 0.2, 0.02, WHITE, 0, 0.9, -0.955);
}
/** Mẹ chở con đi học. */
function school(k: Kit) {
	scooter(k); ride(k, { top: "B", legs: DENIM, sleeve: "long", hat: "helmet", hatColor: C.cream }, -0.06, 0.98, HANDS, FEET);
	ride(k, { top: C.white, legs: mix(C.indigo, C.ink, 0.45), hat: "helmet", hatColor: "A", scarf: true, bag: "A" }, -0.5, 0.74, null, [0.42, -0.3]);
}
function car(k: Kit, wide = 1.5) {
	for (const s of [1, -1]) for (const z of [1.08, -1.08]) wheel(k, s * (wide / 2 - 0.09), z, 0.29, 0.2);
	hull(k, [[-1.72, 0.34], [-1.62, 0.22], [1.6, 0.22], [1.74, 0.36], [1.7, 0.62], [1.05, 0.8], [-1.6, 0.84], [-1.74, 0.7]], wide, 0.1, "A");
	hull(k, [[-1.5, 0.82], [1.0, 0.78], [0.42, 1.24], [-0.05, 1.33], [-0.9, 1.33], [-1.36, 1.2]], wide - 0.2, 0.09, GLASS);
	hull(k, [[-1.2, 1.3], [0.36, 1.27], [0.1, 1.37], [-0.9, 1.39]], wide - 0.26, 0.05, "A");
	for (const s of [1, -1]) { k.box(0.05, 0.5, 0.07, "A.9", s * (wide / 2 - 0.12), 0.8, -0.42).box(0.16, 0.09, 0.1, "A.9", s * (wide / 2 + 0.03), 0.82, 0.78).box(0.02, 0.035, 0.16, "A.7", s * (wide / 2 + 0.005), 0.66, -0.2); k.glow = -1.7; k.box(0.34, 0.06, 0.05, WHITE, s * 0.48, 0.58, 1.79); k.glow = 0; }
	k.glow = -1.1; k.box(wide - 0.3, 0.05, 0.05, C.bad, 0, 0.7, -1.81); k.glow = 0;
	k.box(wide - 0.1, 0.1, 3.1, BLACK, 0, 0.17, 0).box(0.42, 0.11, 0.03, WHITE, 0, 0.36, 1.82).box(0.42, 0.11, 0.03, WHITE, 0, 0.42, -1.83);
}
function bus(k: Kit) {
	const w = 1.86, green = mix(C.good, C.teal, 0.3);
	for (const s of [1, -1]) for (const z of [2.0, -2.0]) wheel(k, s * (w / 2 - 0.1), z, 0.36, 0.22);
	hull(k, [[-3.1, 0.34], [3.05, 0.34], [3.14, 0.5], [3.12, 1.04], [-3.14, 1.04], [-3.14, 0.5]], w, 0.08, green);
	k.glow = 0.55; hull(k, [[-3.1, 1.04], [3.12, 1.04], [2.96, 2.02], [-3.08, 2.02]], w - 0.03, 0.06, GLASS); k.glow = 0;
	hull(k, [[-3.12, 2.02], [2.98, 2.02], [2.88, 2.3], [-3.06, 2.32]], w, 0.08, WHITE);
	k.box(w - 0.5, 0.2, 2.6, mix(C.steel, C.cream, 0.5), 0, 2.32, -0.8);
	for (const s of [1, -1]) { for (let i = 0; i < 6; i++) k.box(0.04, 0.98, 0.09, WHITE, s * (w / 2 - 0.01), 1.04, -2.7 + i * 1.05); k.box(0.05, 0.5, 5.4, mix(C.leaf, C.cream, 0.45), s * (w / 2 - 0.005), 0.5, 0, 0, 0, s * 0.02); k.glow = -1.7; k.box(0.36, 0.1, 0.05, WHITE, s * 0.6, 0.6, 3.21); k.glow = 0; }
	for (const z of [1.5, -0.75]) k.box(0.05, 1.45, 0.86, mix(GLASS, C.sky, 0.18), -w / 2 - 0.01, 0.46, z).box(0.06, 1.45, 0.04, WHITE, -w / 2 - 0.015, 0.46, z);
	k.glow = -1.5; k.box(1.1, 0.2, 0.04, C.mustard, 0, 2.06, 3.02, 0, -0.25); k.glow = -1; k.box(1.4, 0.07, 0.04, C.bad, 0, 0.8, -3.24); k.glow = 0;
}
function train(k: Kit) {
	const w = 1.7, L = 2.72, blue = mix(C.teal, C.indigo, 0.35);
	hull(k, [[-L, 0.12], [L, 0.12], [L, 1.5], [L - 0.12, 1.62], [0.12 - L, 1.62], [-L, 1.5]], w, 0.14, WHITE);
	for (const s of [1, -1]) {
		k.glow = -1.1;
		for (let i = 0; i < 4; i++) k.box(0.03, 0.5, 0.86, mix(C.sky, WHITE, 0.35), s * (w / 2 + 0.005), 0.78, -1.98 + i * 1.32);
		k.glow = 0; k.box(0.03, 0.16, L * 2 - 0.2, blue, s * (w / 2 + 0.004), 0.46, 0);
		for (const z of [-1.32, 0, 1.32]) k.box(0.035, 1.02, 0.34, mix(blue, WHITE, 0.3), s * (w / 2 + 0.006), 0.3, z);
	}
	k.box(w - 0.5, 0.14, 1.4, C.steel, 0, 1.64, 1.1).box(w - 0.5, 0.14, 1.4, C.steel, 0, 1.64, -1.1).box(w - 0.4, 0.2, L * 2 - 0.5, BLACK, 0, 0, 0);
	k.glow = -1.4; k.box(1.1, 0.5, 0.03, mix(C.ink, C.sky, 0.4), 0, 0.85, L + 0.115).box(0.9, 0.06, 0.04, WHITE, 0, 0.42, L + 0.12); k.glow = 0;
}

const tint = (l: string[], w = 0.14) => l.map(c => mix(c, C.cream, w));
interface Model { build: (k: Kit) => void; cap: number; long: number; wide: number; top: number; r: number; a: THREE.Color[]; b: THREE.Color[] }
const PAINT = tint([C.coral, C.teal, C.cream, C.steel, C.indigo, C.rose, C.leaf]), CLOTH = tint([C.sky, C.mustard, C.white, C.rose, C.plum, C.leaf], 0.25);
const MODELS: Record<string, Model> = {
	rider: { build: rider, cap: 6, long: 1.8, wide: 0.7, top: 5.2, r: 0.21, a: PAINT, b: CLOTH },
	pair: { build: pair, cap: 3, long: 1.8, wide: 0.7, top: 4.9, r: 0.21, a: tint([C.steel, C.white, C.ink]), b: CLOTH },
	delivery: { build: delivery, cap: 3, long: 1.9, wide: 0.75, top: 5.5, r: 0.21, a: tint([C.ink, C.steel, C.bad]), b: tint([C.alert, C.teal, C.bad], 0.05) },
	school: { build: school, cap: 3, long: 1.8, wide: 0.7, top: 4.4, r: 0.21, a: PAINT, b: CLOTH },
	car: { build: k => car(k), cap: 5, long: 3.7, wide: 1.6, top: 5, r: 0.29, a: tint([C.white, C.teal, C.steel, C.indigo, C.coral, C.leafDark], 0.2), b: [new THREE.Color(1, 1, 1)] },
	bus: { build: bus, cap: 1, long: 6.6, wide: 1.95, top: 4.2, r: 0.36, a: [new THREE.Color(1, 1, 1)], b: [new THREE.Color(1, 1, 1)] },
};
/** Ô tô đỗ sạc điện, chép vào cảnh tĩnh. */
export const parkedCar = (k: Kit) => car(k);

/** Làn: 0 từ đông vòng xuống nam, 1 ngược lại; lệch khỏi tim đường đủ để xe buýt không quệt trụ metro. */
const LANES = [1.6, -1.6], EAST = 74, SOUTH = 84;
const arc = (off: number) => (TURN + off) * (Math.PI / 2), total = (off: number) => EAST + arc(off) + SOUTH;
/** Quãng đường (tính từ đông) tới vạch sang đường, bến xe buýt. */
const zebraAt = (c: number, off: number) => (c === 0 ? BEND + EAST - ZEBRA.x : EAST + arc(off) + ZEBRA.z - BEND);
const STOP = BEND + EAST - BUS_STOP.x;

export interface Car { model: Model; name: string; lane: number; at: number; v: number; top: number; a: THREE.Color; b: THREE.Color; seed: number; x: number; z: number; yaw: number; halt: number; roll: Spring; dip: Spring }
/** Đèn ở một vạch sang đường. `want`: có người đợi; `on`: số người còn trên vạch; `busy`: xe chưa ra khỏi vạch. Người chỉ bước xuống khi `walk`. */
export interface Signal { want: boolean; on: number; walk: boolean; go: boolean; amber: boolean; busy: boolean; t: number }

export function makeTraffic(random: () => number, into: THREE.Object3D | null, shades: Shades | null, dots: Troupe | null) {
	const list: Car[] = [], signals: Signal[] = [0, 1].map(() => ({ want: false, on: 0, walk: false, go: true, amber: false, busy: false, t: 0 }));
	const troupes = new Map<string, Troupe>(), pose = new Float32Array(12), o = new THREE.Object3D(), pick = <T>(l: T[]) => l[Math.floor(random() * l.length)];
	let beams: THREE.InstancedMesh | null = null, metro: Troupe | null = null;
	if (into) {
		for (const [name, m] of Object.entries(MODELS)) { const k = new Kit(true); m.build(k); troupes.set(name, new Troupe(k, m.cap, into)); }
		const k = new Kit(true); train(k); metro = new Troupe(k, 4, into);
		beams = dynamic(new Softs().pool(0, 0, 1, "#ffe9c4", 0.55, 0).geometry(), SOFT, 14, into); beams.renderOrder = 1;
	}
	let wait = 1, nextBus = 12, nextTrain = 6, head = Infinity, way = 1;
	const bus = { stopped: false, came: 0 };
	const add = (name: string, at = 0) => {
		const model = MODELS[name], lane = name === "bus" ? 0 : random() < 0.5 ? 0 : 1;
		if (list.filter(m => m.name === name).length >= model.cap || list.some(m => m.lane === lane && Math.abs(m.at - at) < (m.model.long + model.long) / 2 + 3)) return false;
		const top = model.top * (0.88 + random() * 0.26);
		list.push({ model, name, lane, at, v: top, top, a: pick(model.a), b: pick(model.b), seed: random() * 9, x: 0, z: 0, yaw: 0, halt: name === "bus" ? 1 : 0, roll: new Spring(), dip: new Spring() });
		return true;
	};
	const kind = (hour: number) => {
		const rush = Math.max(0, 1 - Math.abs(hour - 6.9) / 0.6, 1 - Math.abs(hour - 11.5) / 0.5, 1 - Math.abs(hour - 16.9) / 0.6), r = random();
		return r < rush * 0.4 ? "school" : r < 0.24 ? "car" : r < 0.4 ? "pair" : r < 0.56 ? "delivery" : "rider";
	};
	const spot = new THREE.Vector3();
	/** Toạ độ trên mặt đường ở quãng `s` tính từ đông, `off` lệch khỏi tim đường; `spot.y` là hướng. */
	const place = (s: number, off: number, back: boolean) => {
		const r = TURN + off;
		let dx = -1, dz = 0;
		if (s < EAST) spot.set(BEND + EAST - s, 0, BEND - r);
		else if (s < EAST + arc(off)) { const a = (s - EAST) / r; spot.set(BEND - Math.sin(a) * r, 0, BEND - Math.cos(a) * r); dx = -Math.cos(a); dz = Math.sin(a); }
		else { spot.set(BEND - r, 0, BEND + s - EAST - arc(off)); dx = 0; dz = 1; }
		spot.y = back ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
	};
	const light = (c: Signal, dt: number) => {
		c.t += dt;
		if (c.go) { if (c.want && c.t > 9) { c.go = false; c.amber = true; c.t = 0; } }
		else if (c.amber) { if (c.t > 2.2) { c.amber = false; c.t = 0; } }
		// Người bước xuống trong 5 giây đầu; hết người trên vạch xe mới được chạy.
		else { if (c.busy && !c.on) c.t = Math.min(c.t, 1.2); c.walk = c.t > 1.2 && c.t < 6.2; if (c.t > 6.4 && !c.on) { c.go = true; c.t = 0; } }
		c.want = c.busy = false;
	};
	return {
		list, signals, bus,
		/** Rải xe sẵn trên đường theo giờ, dùng khi vừa mở app hoặc giờ nhảy xa. */
		seed(hour: number) {
			list.length = 0; nextTrain = 5 + random() * 10; head = Infinity;
			const n = Math.round(want("cars", hour));
			for (let i = 0, left = n; i < 60 && left > 0; i++) if (add(kind(hour), 12 + random() * 130)) left--;
			for (const m of list) for (let c = 0; c < 2; c++) { const off = LANES[m.lane], z = m.lane ? total(off) - zebraAt(c, off) : zebraAt(c, off); if (Math.abs(m.at - z) < 4) m.at = z + 4; }
			// Dời khỏi vạch có thể trúng xe khác: bớt chiếc đó
			for (let i = list.length - 1; i >= 0; i--) if (list.some((n, j) => j < i && n.lane === list[i].lane && Math.abs(n.at - list[i].at) < (n.model.long + list[i].model.long) / 2 + 0.8)) list.splice(i, 1);
			list.sort((p, q) => p.at - q.at);
		},
		update(hour: number, lamp: number, dt: number) {
			if ((wait -= dt) < 0) { wait = 0.8 + random() * 2.4; if (list.length < want("cars", hour) * (0.6 + random() * 0.8)) add(kind(hour)); }
			if ((nextBus -= dt) < 0 && want("bus", hour) > 0.5) nextBus = add("bus") ? 55 + random() * 30 : 2;
			for (const c of signals) light(c, dt);
			bus.stopped = false;
			let beam = 0;
			for (let i = list.length - 1; i >= 0; i--) {
				const m = list[i], off = LANES[m.lane], back = m.lane === 1, end = total(off), half = m.model.long / 2;
				let gap = Infinity, jam = Infinity;
				for (const n of list) if (n !== m && n.lane === m.lane && n.at > m.at) { const d = n.at - m.at - n.model.long / 2 - half - 0.8; gap = Math.min(gap, d); if (n.v < 1) jam = Math.min(jam, m.at + d); }
				// Đèn đỏ, hoặc còn người trên vạch: dừng trước vạch nếu còn kịp phanh.
				for (let c = 0; c < 2; c++) {
					const g = signals[c];
					const line = back ? end - zebraAt(c, off) : zebraAt(c, off), d = line - 2 - half - m.at;
					if (Math.abs(line - m.at) < half + 1.7) g.busy = true;
					// Phía trước đang kẹt thì chờ trước vạch, không đỗ đè lên vạch
					if (g.go && !g.on && (jam < line || jam > line + 1.5 + half)) continue;
					if (d > -0.4 && d > (m.v * m.v) / 9 - 0.3) gap = Math.min(gap, d);
				}
				if (m.halt > 0) {
					const d = STOP - m.at;
					gap = Math.min(gap, Math.max(0, d));
					if (d < 0.35 && m.v < 0.12) { if (m.halt === 1) bus.came++; bus.stopped = m.halt > 0.15; m.halt -= dt / 8; }
				}
				const way = back ? end - m.at : m.at, bend = way > EAST - 4 && way < EAST + arc(off) + 3;
				const goal = Math.min(m.top * (bend ? 0.62 : 1), Math.sqrt(Math.max(0, gap - 0.05) * 5));
				const dv = Math.min(1.9 * dt, Math.max(-5 * dt, goal - m.v));
				m.v = Math.max(0, m.v + dv); m.at += m.v * dt;
				if (m.at > end) { list.splice(i, 1); continue; }
				const s = back ? end - m.at : m.at, two = m.model.wide < 1, turning = s > EAST - 1 && s < EAST + arc(off) + 1 ? (back ? -1 : 1) : 0;
				place(s, off + (two ? Math.sin(m.seed * 3) * 0.55 : 0), back);
				m.x = spot.x; m.z = spot.z; m.yaw = spot.y;
				// Xe hai bánh nghiêng vào trong khúc cua, ô tô nghiêng ra ngoài; phanh thì chúi, tăng tốc thì ngóc.
				const roll = m.roll.to(turning * m.v * (two ? 0.052 : -0.008), 5, 0.9, dt), dip = m.dip.to(dt ? THREE.MathUtils.clamp(-dv / dt, -2, 5) * (two ? 0.006 : 0.011) : 0, 9, 0.5, dt);
				if (!into) continue;
				pose[0] = (m.at / m.model.r) % (Math.PI * 2);
				o.position.set(m.x, G + 0.01 + Math.abs(Math.sin(m.at * 1.3 + m.seed)) * 0.012 * Math.min(1, m.v), m.z);
				o.rotation.set(dip, m.yaw, -roll, "YXZ"); o.scale.setScalar(two ? 1.06 : 1); o.updateMatrix();
				troupes.get(m.name)!.add(o.matrix, pose, m.a, m.b);
				shades!.add(m.x, m.z, m.model.wide * (two ? 0.85 : 0.82), m.model.long * 0.66, m.yaw);
				if (lamp > 0.05 && beam < 14) {
					const f = half + (two ? 1.5 : 2.1);
					o.position.set(m.x + Math.sin(m.yaw) * f, G + 0.07, m.z + Math.cos(m.yaw) * f); o.rotation.set(0, m.yaw, 0); o.scale.set(two ? 0.95 : 1.5, 1, two ? 1.8 : 2.6); o.updateMatrix();
					beams!.setMatrixAt(beam++, o.matrix);
				}
			}
			for (const t of troupes.values()) t.flush();
			if (beams) flush(beams, beam);

			// Tàu metro: bốn toa, chuyến xuôi rồi chuyến ngược, vào ra ở chỗ đã chìm trong sương.
			if (head > 70 && (nextTrain -= dt) < 0 && want("metro", hour) > 0.5) { head = -72; way = -way; nextTrain = 35 + random() * 35; }
			if (head <= 72) {
				head += 11 * dt;
				for (let i = 0; metro && i < 4; i++) {
					const x = way * (head - i * 5.66);
					o.position.set(x, METRO.y + 0.12, METRO.z); o.rotation.set(0, (way * Math.PI) / 2 + (i === 3 ? Math.PI : 0), 0); o.scale.setScalar(1); o.updateMatrix();
					metro.add(o.matrix, pose);
				}
			}
			metro?.flush();
			if (dots) for (const [c, g] of signals.entries()) for (const s of [1, -1]) {
				const lit = g.go ? 0 : g.amber ? 1 : 2, [x, z, yaw] = signalAt(c, s);
				bulb(dots, x + Math.sin(yaw) * 0.12, G + 3.42 - lit * 0.26, z + Math.cos(yaw) * 0.12, 0.1, [GREEN, AMBER, RED][lit]);
				bulb(dots, x + (c ? 0 : -s * 0.24), G + 2.2, z + (c ? -s * 0.24 : 0), 0.085, g.walk ? GREEN : RED);
			}
		},
	};
	function bulb(d: Troupe, x: number, y: number, z: number, r: number, c: THREE.Color) { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.setScalar(r); o.updateMatrix(); d.add(o.matrix, pose, c); }
}
const GREEN = new THREE.Color("#35d07a"), AMBER = new THREE.Color("#ffb52e"), RED = new THREE.Color("#ff4a3d");
/** Cột đèn: một cột mỗi bên đường, quay mặt về làn xe đang tới. */
export function signalAt(c: number, s: number): [number, number, number] {
	const cross = s > 0 ? BEND - TURN - 3.35 : BEND - TURN + 3.35, along = (c === 0 ? ZEBRA.x : ZEBRA.z) - s * (c === 0 ? 1.75 : -1.75);
	return c === 0 ? [along, cross, s > 0 ? Math.PI / 2 : -Math.PI / 2] : [cross, along, s > 0 ? Math.PI : 0];
}
