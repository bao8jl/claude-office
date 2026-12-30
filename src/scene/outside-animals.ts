// Con vật ngoài phố: mèo trên nóc nhà và trong sân, chim sẻ trên cáp, bồ câu, bướm ban ngày, dơi ban đêm, đàn vịt dưới ao.
import * as THREE from "three";
import { BEND, G, Kit, mix, POND, Shades, Troupe, TURN } from "./outside-kit.ts";
import { want } from "./outside-day.ts";
import { blob, tube } from "./outside-people.ts";
import { ROOFS, WIRES } from "./outside-town.ts";
import { METRO, type Car } from "./outside-traffic.ts";
import type { Walker } from "./outside-walk.ts";
import { C } from "./palette.ts";
import { Spring, Swivel } from "./spring.ts";
import { W } from "../sim/layout.ts";

const BODY = new THREE.SphereGeometry(1, 7, 4).toNonIndexed(), FEATHER = new THREE.SphereGeometry(1, 6, 2).toNonIndexed(), TAU = Math.PI * 2;
const { sin, cos, min, max, hypot, atan2, PI } = Math, clamp = THREE.MathUtils.clamp, ease = (k: number) => k * k * (3 - 2 * k);

/** Mèo: bốn chân rời (1..4), đầu quay (9), cúi (10), đuôi đưa (11), đuôi cong (12). */
function cat(k: Kit) {
	k.put(BODY, "A", 0, 0.24, -0.01, 0.085, 0.085, 0.2);
	for (const [s, z, c] of [[1, 0.13, 1], [-1, 0.13, 2], [1, -0.14, 3], [-1, -0.14, 4]]) { k.bone([0.22, z, c]); tube(k, [s * 0.05, 0, z], [s * 0.05, 0.24, z], 0.026, "A"); blob(k, 0.032, C.cream, s * 0.05, 0.022, z + 0.012, 0.6, 1.2); }
	k.bone([0.28, 0.16, 10], [0, 0.1, 49]);
	k.put(BODY, "A", 0, 0.38, 0.2, 0.1, 0.088, 0.088); blob(k, 0.042, C.cream, 0, 0.355, 0.275, 0.7, 0.6);
	for (const s of [1, -1]) { k.cyl(0, 0.036, 0.075, "A.85", s * 0.058, 0.44, 0.19, 4, 0, -s * 0.2); blob(k, 0.016, C.ink, s * 0.042, 0.39, 0.279); }
	k.bone([0.27, -0.18, 12], [0, -0.18, 51]); tube(k, [0, 0.27, -0.17], [0, 0.4, -0.34], 0.024, "A"); tube(k, [0, 0.39, -0.335], [0, 0.56, -0.35], 0.022, "A.8"); k.bone();
}
/** Chim: cánh vỗ (1), đầu cúi (3). Sẻ và bồ câu cùng dáng, khác cỡ và màu. */
function bird(k: Kit) {
	k.put(BODY, "A", 0, 0.11, 0, 0.065, 0.062, 0.115, -0.25).box(0.075, 0.016, 0.14, "A.7", 0, 0.085, -0.15, 0, 0.12); blob(k, 0.045, "B", 0, 0.1, 0.055, 1, 0.9);
	k.bone([0.14, 0.05, 3]); blob(k, 0.05, "A", 0, 0.195, 0.085); k.cyl(0, 0.014, 0.05, C.mustard, 0, 0.19, 0.125, 4, PI / 2); for (const s of [1, -1]) blob(k, 0.011, C.ink, s * 0.037, 0.205, 0.108); k.bone();
	for (const s of [1, -1]) { k.bone([s * 0.05, 0.135, s * 21]); k.put(FEATHER, "A.8", s * 0.128, 0.135, -0.02, 0.082, 0.014, 0.07); k.bone(); k.box(0.01, 0.06, 0.012, C.clay, s * 0.022, 0, 0.01); }
}
function butterfly(k: Kit) { blob(k, 0.018, C.ink, 0, 0, 0, 0.9, 3); for (const s of [1, -1]) { k.bone([0, 0, s * 21]); for (const side of [1, -1]) { k.put(WING, "A", 0, 0, 0.03, s * 0.13, side, 0.11).put(WING, "B", 0, 0, -0.045, s * 0.1, side, 0.085); } k.bone(); } }
/** Cánh mỏng hai mặt, gốc ở thân, xoè theo +x. */
const WING = (() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.3, 1, 0, 0.8, 0.8, 0, -0.5, 0, 0, 0.3, 0.8, 0, -0.5, 0, 0, -0.4], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return g; })();
function bat(k: Kit) {
	const dark = mix(C.plum, C.ink, 0.5); blob(k, 0.06, dark, 0, 0, 0, 0.9, 1.4); for (const s of [1, -1]) k.cyl(0, 0.02, 0.06, dark, s * 0.03, 0.04, 0.05, 4);
	for (const s of [1, -1]) { k.bone([0, 0, s * 21]); for (const side of [1, -1]) k.put(WING, dark, 0, 0, 0, s * 0.34, side, 0.17); k.bone(); }
}
function duck(k: Kit) {
	k.put(BODY, "A", 0, 0.09, 0, 0.12, 0.1, 0.2).box(0.07, 0.06, 0.1, "A.9", 0, 0.12, -0.2, 0, 0.5);
	k.bone([0.14, 0.12, 3]); tube(k, [0, 0.1, 0.12], [0, 0.27, 0.16], 0.04, "B"); blob(k, 0.068, "B", 0, 0.3, 0.17); k.box(0.055, 0.022, 0.08, C.mustard, 0, 0.275, 0.25); for (const s of [1, -1]) blob(k, 0.013, C.ink, s * 0.05, 0.315, 0.205); k.bone();
}

interface Cat { row: "north" | "west" | null; j: number; end: number; x: number; y: number; z: number; from: THREE.Vector3; to: THREE.Vector3; mode: "walk" | "sit" | "jump" | "nap"; t: number; yaw: Swivel; up: Spring; phase: number; coat: THREE.Color; tail: number }
interface Bird { dove: boolean; at: number; x: number; y: number; z: number; from: THREE.Vector3; to: THREE.Vector3; u: number; long: number; wait: number; lift: number; yaw: Swivel; hop: number; seed: number; mode: "home" | "rest" | "fly"; a: THREE.Color; b: THREE.Color; gx: number; gz: number }
/** Chỗ bồ câu xuống nhặt thóc: x, z (tính từ mép nam phòng khi `front`), bán kính. */
export const PATCHES = [{ x: 7, z: 3.5, r: 1.05, front: true }, { x: 16.4, z: 9.6, r: 1.05, front: true }, { x: 27.2, z: 6.8, r: 0.9, front: false }];
/** Chỗ mèo hoang đi dạo trong sân, tránh lối người đi. */
const GARDEN: [number, number][] = [[7.4, 7.4], [10.6, 11.2], [14.8, 11.4], [19, 13.6], [15.2, 13.4], [17.8, 16]];
/** Chim bay ngang phòng thì cao ít nhất chừng này: trên đầu tường và mái cửa. */
export const CLEAR = 5;
const HOME = new THREE.Vector3(-34, 24, -44);

export function makeAnimals(random: () => number, into: THREE.Object3D | null, shades: Shades | null, walkers: Walker[], cars: Car[]) {
	const o = new THREE.Object3D(), pose = new Float32Array(12), dye = (c: THREE.ColorRepresentation, w = 0) => new THREE.Color(mix(c, C.cream, w));
	const troupe = (build: (k: Kit) => void, cap: number) => { if (!into) return null; const k = new Kit(true); build(k); return new Troupe(k, cap, into); };
	const T = { cat: troupe(cat, 4), bird: troupe(bird, 20), butterfly: troupe(butterfly, 6), bat: troupe(bat, 5), duck: troupe(duck, 4) };
	let depth = 14, clock = 0, flock = 0, flush = 30;

	const cats: Cat[] = ([["north", 1], ["north", 4], ["west", 4], [null, 0]] as const).map(([row, j], i) => ({ row, j, end: 0, x: 0, y: 0, z: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), mode: "sit", t: 3 + random() * 8, yaw: new Swivel(), up: new Spring(), phase: 0, coat: dye([mix(C.clay, C.mustard, 0.4), C.ink, mix(C.steel, C.ink, 0.25), C.cream][i], 0.08), tail: random() * 9 }));
	/** Đầu mút `end` của nóc nhà thứ `j`, hoặc điểm trong sân. */
	const mark = (c: Cat, j: number, end: number, out: THREE.Vector3) => {
		if (!c.row) return out.set(GARDEN[j][0], G, GARDEN[j][1] + depth);
		const h = ROOFS[c.row][j], u = h[end];
		return c.row === "north" ? out.set(u, h[2], -13.08) : out.set(-13.08, h[2], u);
	};
	for (const c of cats) { if (c.row) c.j = min(c.j, ROOFS[c.row].length - 1); mark(c, c.j, 0, c.from); c.x = c.from.x; c.y = c.from.y; c.z = c.from.z; }
	function next(c: Cat, night: number) {
		if (c.mode !== "walk" && c.mode !== "jump" && random() < 0.85) { /* đang ngồi thì đứng dậy đi tiếp */ } else if (random() < 0.55) { c.mode = random() < 0.35 + 0.4 * (1 - night) ? "nap" : "sit"; c.t = 6 + random() * 16 * (1.4 - night); return; }
		c.from.set(c.x, c.y, c.z);
		if (!c.row) { let j = c.j; while (j === c.j) j = Math.floor(random() * GARDEN.length); c.j = j; mark(c, j, 0, c.to); c.mode = "walk"; return; }
		const list = ROOFS[c.row], way = c.end ? 1 : -1, n = c.j + way;
		// Tới cuối nóc nhà: nhảy sang nhà bên nếu không chênh quá và chưa có mèo khác, không thì quay lại
		if (random() < 0.65 && n >= 0 && n < list.length && !cats.some(o => o !== c && o.row === c.row && o.j === n) && Math.abs(list[n][2] - list[c.j][2]) < 2.6) { const e = way > 0 ? 0 : 1; mark(c, n, e, c.to); if (hypot(c.to.x - c.x, c.to.z - c.z) < 3.4 && hypot(c.x - mark(c, c.j, c.end, SPOT).x, c.z - SPOT.z) < 0.1) { c.j = n; c.end = e; c.mode = "jump"; c.t = 0; return; } }
		c.end = 1 - c.end; mark(c, c.j, c.end, c.to); c.mode = "walk";
	}
	function prowl(c: Cat, night: number, dt: number) {
		if (!c.row) c.y = G;
		let v = 0;
		if (c.mode === "walk") {
			const dx = c.to.x - c.x, dz = c.to.z - c.z, d = hypot(dx, dz);
			v = 0.62; c.yaw.to(atan2(dx, dz), 9, 1, dt);
			if (d < v * dt + 0.02) { c.x = c.to.x; c.z = c.to.z; next(c, night); } else { c.x += (dx / d) * v * dt; c.z += (dz / d) * v * dt; }
			c.phase += v * dt * 15;
		} else if (c.mode === "jump") {
			const dx = c.to.x - c.from.x, dz = c.to.z - c.from.z;
			c.yaw.to(atan2(dx, dz), 9, 1, dt); c.t += dt;
			// Thu mình lấy đà rồi mới bật
			const u = clamp((c.t - 0.45) / 0.55, 0, 1), top = 0.55 + max(0, c.to.y - c.from.y) * 0.35;
			c.x = c.from.x + dx * u; c.z = c.from.z + dz * u; c.y = c.from.y + (c.to.y - c.from.y) * u + top * 4 * u * (1 - u);
			if (u >= 1 && c.t > 1.25) { c.y = c.to.y; next(c, night); }
		} else if ((c.t -= dt) < 0) next(c, night);
		const sit = c.up.to(c.mode === "sit" ? 1 : c.mode === "nap" ? 2 : 0, 6, 1, dt), s = clamp(sit, 0, 1) * (1 - clamp(sit - 1, 0, 1)), lie = clamp(sit - 1, 0, 1), go = v > 0 ? 1 : 0, w = c.phase, t = clock + c.tail;
		pose.fill(0);
		const air = c.mode === "jump" && c.t > 0.45 && c.t < 1, crouch = c.mode === "jump" ? (c.t < 0.45 ? ease(c.t / 0.45) : c.t > 1 ? ease(clamp((1.25 - c.t) / 0.25, 0, 1)) : 0) : 0;
		pose[0] = -0.55 * go * sin(w) + 0.65 * s - 1.45 * lie - (air ? 0.9 : 0); pose[1] = 0.55 * go * sin(w) + 0.65 * s - 1.45 * lie - (air ? 0.9 : 0);
		pose[2] = 0.55 * go * sin(w) - 1.05 * s - 1.45 * lie + (air ? 0.9 : 0); pose[3] = -0.55 * go * sin(w) - 1.05 * s - 1.45 * lie + (air ? 0.9 : 0);
		pose[8] = (sin(t * 0.31) + sin(t * 0.83)) * 0.45 * (s + 0.3 * go); pose[9] = 0.6 * s + 0.35 * lie + 0.25 * crouch - 0.1 * go; pose[10] = sin(t * (s ? 1.7 : 2.6)) * (0.5 + s * 0.5); pose[11] = -0.75 * s - 1.1 * lie + 0.1 * sin(t);
		o.position.set(c.x, c.y - 0.15 * lie - 0.06 * crouch, c.z); o.rotation.set(-0.65 * s, c.yaw.x, 0, "YXZ"); o.scale.setScalar(c.row ? 1.25 : 1.1); o.updateMatrix();
		T.cat?.add(o.matrix, pose, c.coat);
		if (!c.row) shades?.add(c.x, c.z, 0.16, 0.3, c.yaw.x);
	}
	const SPOT = new THREE.Vector3();

	const birds: Bird[] = Array.from({ length: 20 }, (_, i): Bird => {
		const dove = i >= 13;
		return { dove, at: -1, x: HOME.x, y: HOME.y, z: HOME.z, from: new THREE.Vector3(), to: new THREE.Vector3(), u: 1, long: 1, wait: random() * 20, lift: 3, yaw: new Swivel(), hop: 0, seed: random() * 9, mode: "home", a: dye(dove ? [C.steel, mix(C.steel, C.plum, 0.3), C.white][i % 3] : mix(C.wood, C.woodDark, random() * 0.6)), b: dye(dove ? mix(C.teal, C.plum, 0.4) : C.woodLight), gx: 0, gz: 0 };
	});
	const taken = (n: number) => birds.some(b => !b.dove && b.at === n);
	/** Vòng bay: dốc lúc cất cánh và lúc đáp, ở giữa lượn ngang. */
	const arc = (u: number) => 1 - (2 * u - 1) ** 4;
	function fly(b: Bird, x: number, y: number, z: number, lift: number) {
		b.from.set(b.x, b.y, b.z); b.to.set(x, y, z); b.u = 0; b.mode = "fly";
		// Đường bay cắt ngang văn phòng thì nâng lên cho qua hẳn đầu tường.
		for (let i = 1; i < 60; i++) { const u = i / 60, k = ease(u), px = b.x + (x - b.x) * k, pz = b.z + (z - b.z) * k; if (px > -0.8 && px < W + 0.8 && pz > -0.8 && pz < depth + 0.8) lift = max(lift, (CLEAR - b.y - (y - b.y) * k) / arc(u)); }
		b.lift = lift; b.long = 0.55 + hypot(x - b.x, Math.abs(y - b.y) + lift, z - b.z) / 7.5;
	}
	/** Chỗ nhặt thóc mới, không chen vào con khác. */
	function peck(b: Bird) {
		const p = PATCHES[b.at];
		for (let i = 0; i < 9; i++) {
			const a = random() * TAU, d = Math.sqrt(random()) * p.r, x = p.x + sin(a) * d, z = p.z + cos(a) * d;
			if (birds.some(q => q !== b && q.dove && q.at === b.at && hypot(q.gx - x, q.gz - z) < 0.42)) continue;
			b.gx = x; b.gz = z; return;
		}
	}
	function perch(b: Bird) {
		if (b.dove) { const p = PATCHES[flock]; b.at = flock; b.gx = p.x; b.gz = p.z; peck(b); return fly(b, b.gx, G, b.gz + (p.front ? depth : 0), 1.6 + random()); }
		for (let i = 0; i < 12; i++) { const n = Math.floor(random() * WIRES.length); if (!taken(n)) { const w = WIRES[n]; b.at = n; return fly(b, w[0], w[1], w[2], 0.5 + random() * 0.9); } }
	}
	function wing(b: Bird, i: number, here: number, dt: number) {
		const t = clock + b.seed, size = b.dove ? 1.45 : 1.05;
		b.wait -= dt;
		if (b.mode === "home") { if (b.wait < 0 && here > (i % 13) / 13 + 0.02) perch(b); return; }
		let nod = 0, flap = -1.32, pitch = 0;
		if (b.mode === "fly") {
			b.u += dt / b.long;
			const u = min(1, b.u), k = ease(u), y0 = b.y, x0 = b.x, z0 = b.z;
			b.x = b.from.x + (b.to.x - b.from.x) * k; b.z = b.from.z + (b.to.z - b.from.z) * k; b.y = b.from.y + (b.to.y - b.from.y) * k + b.lift * arc(u);
			if (hypot(b.x - x0, b.z - z0) > 1e-5) b.yaw.to(atan2(b.x - x0, b.z - z0), 12, 1, dt);
			pitch = clamp(-(b.y - y0) / (dt * 9 || 1), -0.7, 0.5) - (u > 0.85 ? 0.5 : 0); flap = 0.25 + 0.95 * sin(t * (b.dove ? 38 : 56)) * (u > 0.45 && u < 0.7 ? 0.35 : 1);
			if (u >= 1) { if (b.at < 0) { b.mode = "home"; b.wait = random() * 8; return; } b.mode = "rest"; b.wait = 8 + random() * 25; b.hop = 0; }
		} else {
			let scare = here < 0.5 && random() < dt * 0.6;
			if (scare) { b.at = -1; return fly(b, HOME.x, HOME.y, HOME.z, 0); }
			if (b.dove) {
				// Nhặt thóc: đi vài bước, gật đầu, mổ
				const p = PATCHES[b.at], tx = b.gx, tz = b.gz + (p.front ? depth : 0), dx = tx - b.x, dz = tz - b.z, d = hypot(dx, dz);
				if (d > 0.04) { const v = min(0.32, d * 3); b.x += (dx / d) * v * dt; b.z += (dz / d) * v * dt; b.yaw.to(atan2(dx, dz), 8, 1, dt); nod = 0.35 * sin(t * 11); } else nod = max(0, sin(t * 4.3)) * (sin(t * 0.7) > -0.2 ? 1.25 : 0);
				if (random() < dt * 0.3) peck(b);
				for (const q of birds) if (q !== b && q.dove && q.mode === "rest") { const ex = b.x - q.x, ez = b.z - q.z, e = hypot(ex, ez); if (e < 0.4 && e > 0) { b.x += (ex / e) * 0.5 * dt; b.z += (ez / e) * 0.5 * dt; } }
				for (const w of walkers) if (hypot(w.x - b.x, w.z - b.z) < 1.15) scare = true;
				if (scare && flush > 1) flush = 0.25;
				if (flock !== b.at && random() < dt * 5) return perch(b);
			} else {
				// Sẻ trên cáp: nghiêng ngó, nhảy tí một; xe lớn chạy ngang thì bay lên
				nod = 0.5 * max(0, sin(t * 2.1)) * (sin(t * 0.43) > 0.3 ? 1 : 0); b.hop = max(0, sin(t * 3.7)) ** 8 * 0.05; b.yaw.to(sin(t * 0.21) * 1.2 + (WIRES[b.at][0] < -9 ? PI / 2 : 0), 9, 1, dt);
				for (const c of cars) if (c.model.wide > 1 && c.v > 2.5 && Math.abs(c.x - b.x) < 2.8 && Math.abs(c.z - b.z) < 2.8) scare = random() < dt * 3;
				if (scare || b.wait < 0) return perch(b);
			}
		}
		pose.fill(0); pose[0] = flap; pose[2] = nod;
		o.position.set(b.x, b.y + b.hop, b.z); o.rotation.set(pitch, b.yaw.x, 0, "YXZ"); o.scale.setScalar(size); o.updateMatrix();
		T.bird?.add(o.matrix, pose, b.a, b.b);
		if (b.dove && b.y < G + 0.4) shades?.add(b.x, b.z, 0.1, 0.16, b.yaw.x);
	}

	const FLOWERS: [number, number, boolean][] = [[9.8, 12.4, true], [15.3, 4.3, true], [2.4, 12, true], [22.8, 4.6, true], [28.2, 3.4, false], [28.6, 16.8, false]];
	const flits = Array.from({ length: 6 }, (_, i) => ({ at: i, x: new Spring(), z: new Spring(), t: random() * 9, seed: random() * 9, a: dye([C.mustard, C.white, C.sky, C.coral, C.white, C.mustard][i], 0.1), b: dye([C.clay, C.cream, C.indigo, C.mustard, C.sky, C.white][i], 0.2) }));
	const bats = Array.from({ length: 5 }, (_, i) => ({ k: new Spring(), seed: i * 2.3 + random(), x: 0, y: 0, z: 0, yaw: new Swivel() }));
	const flitted = flits.map(f => { const p = FLOWERS[f.at]; f.x.set(p[0]); f.z.set(p[1] + (p[2] ? depth : 0)); return new Spring(); });

	return {
		cats, birds,
		fit(to: number) { const d = to - depth; depth = to; for (const c of cats) if (!c.row) { c.z += d; c.from.z += d; c.to.z += d; } for (const b of birds) if (b.dove && b.mode !== "home" && b.at >= 0 && PATCHES[b.at].front) { b.z += d; b.to.z += d; b.from.z += d; } },
		/** Đặt chim về đúng chỗ theo giờ khi vừa mở app. */
		seed(hour: number) { const here = want("birds", hour) > 0.5; for (const b of birds) { b.mode = "home"; b.at = -1; b.x = HOME.x; b.y = HOME.y; b.z = HOME.z; b.wait = 0; if (here) { perch(b); b.u = 1; } } for (const [i, s] of flitted.entries()) s.set(want("butterflies", hour) > i / 6 ? 1 : 0); for (const [i, b] of bats.entries()) b.k.set(want("bats", hour) > (i + 0.5) / 5 ? 1 : 0); },
		update(hour: number, night: number, dt: number) {
			clock += dt;
			for (let i = 0; i < cats.length; i++) if (want("cats", hour) * 4 > i || cats[i].mode !== "nap") prowl(cats[i], night, dt); else { cats[i].t = 9; prowl(cats[i], night, dt); }
			if ((flush -= dt) < 0) { flock = (flock + 1 + Math.floor(random() * 2)) % PATCHES.length; flush = 35 + random() * 50; }
			const here = want("birds", hour);
			for (let i = 0; i < birds.length; i++) wing(birds[i], i, here, dt);
			// Sang vườn bên phải thì vòng qua bụi ở góc (số 3), khỏi băng ngang phòng.
			// Bướm chập chờn quanh bụi hoa, lâu lâu đổi bụi; chiều xuống thì nhỏ dần rồi khuất vào lá
			const day = want("butterflies", hour);
			for (let i = 0; i < flits.length; i++) {
				const f = flits[i], s = flitted[i].to(day > i / 6 ? 1 : 0, 0.8, 1, dt);
				if ((f.t -= dt) < 0) { f.t = 7 + random() * 12; const to = Math.floor(random() * FLOWERS.length); f.at = FLOWERS[to][2] === FLOWERS[f.at][2] || f.at === 3 ? to : 3; }
				if (s < 0.02) continue;
				const p = FLOWERS[f.at], t = clock + f.seed, x = f.x.to(p[0], 0.7, 1, dt), z = f.z.to(p[1] + (p[2] ? depth : 0), 0.7, 1, dt), vx = f.x.v + cos(t * 1.1) * 0.7, vz = f.z.v - sin(t * 0.9) * 0.6;
				pose.fill(0); pose[0] = 0.35 + 0.95 * sin(t * 21) * (0.55 + 0.45 * sin(t * 1.7));
				o.position.set(x + sin(t * 1.1) * 0.65 + 0.08 * sin(t * 7), G + 0.95 + (0.3 * sin(t * 1.9) + 0.09 * sin(t * 9)) * s, z + cos(t * 0.9) * 0.6); o.rotation.set(-0.25, atan2(vx, vz), 0, "YXZ"); o.scale.setScalar(1.25 * s); o.updateMatrix();
				T.butterfly?.add(o.matrix, pose, f.a, f.b);
			}
			// Dơi lượn quanh đèn đường khúc cua, bay ra từ sau mấy toà nhà
			const dusk = want("bats", hour);
			for (let i = 0; i < bats.length; i++) {
				const b = bats[i], s = b.k.to(dusk > (i + 0.5) / 5 ? 1 : 0, 0.5, 1, dt);
				if (s < 0.01) continue;
				const t = clock * (0.8 + i * 0.07) + b.seed * 3, cx = BEND - TURN + 7 + i * 3.2, x = cx + 6.5 * sin(t * 0.62) + 1.2 * sin(t * 2.3), z = -7.6 + 3.1 * sin(t * 0.97 + i) + 0.8 * cos(t * 2.9), y = 4.4 + sin(t * 1.4) * 0.9, k = 1 - s;
				let nx = x + (HOME.x - x) * k, nz = z + (HOME.z - z) * k;
				const ny = y + (HOME.y - y) * k;
				for (const p of METRO.piers) { const d = hypot(nx - p, nz - METRO.z); if (d > 0 && d < 1.1) { nx = p + (nx - p) * 1.1 / d; nz = METRO.z + (nz - METRO.z) * 1.1 / d; } } // lượn vòng qua trụ metro
				if (hypot(nx - b.x, nz - b.z) > 1e-5) b.yaw.to(atan2(nx - b.x, nz - b.z), 10, 1, dt);
				b.x = nx; b.y = ny; b.z = nz;
				pose.fill(0); pose[0] = 0.15 + 0.85 * sin(t * 17);
				o.position.set(nx, ny + 0.08 * sin(t * 17 + PI), nz); o.rotation.set(0, b.yaw.x, 0.3 * sin(t * 1.3), "YXZ"); o.scale.setScalar(1.35); o.updateMatrix();
				T.bat?.add(o.matrix, pose);
			}
			// Vịt mẹ dẫn ba con vòng quanh ao
			for (let i = 0; i < 4; i++) {
				const a = clock * 0.085 - i * 0.18 - (i ? 0.03 : 0), wob = 0.42 + 0.05 * sin(a * 3), x = POND.x + cos(a) * POND.rx * wob, z = POND.z + sin(a) * POND.rz * wob, t = clock + i * 1.7;
				pose.fill(0); pose[2] = sin(t * 0.23 + i) > 0.86 ? 1.3 : 0.08 * sin(t * 2.4);
				o.position.set(x, G + 0.012 + 0.012 * sin(t * 1.9), z); o.rotation.set(0.03 * sin(t * 1.9), atan2(-sin(a) * POND.rx, cos(a) * POND.rz) + 0.08 * sin(t * 3), 0, "YXZ"); o.scale.setScalar(i ? 0.72 : 1.5); o.updateMatrix();
				T.duck?.add(o.matrix, pose, i ? DUCKLING : DUCK, i ? DUCKLING : DUCK);
			}
			for (const m of Object.values(T)) m?.flush();
		},
	};
}
const DUCK = new THREE.Color(C.cream), DUCKLING = new THREE.Color(C.mustard);
