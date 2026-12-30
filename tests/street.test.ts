// Soát phố bằng máy: không món nào đè lên món nào, người và xe không xuyên nhau, không ai đứng đơ hay hiện ra giữa phố.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { makeAnimals } from "../src/scene/outside-animals.ts";
import { jumped } from "../src/scene/outside-day.ts";
import { G, Kit, Softs } from "../src/scene/outside-kit.ts";
import { Boards, buildFixed, buildFront } from "../src/scene/outside-town.ts";
import { BUS_STOP, makeTraffic } from "../src/scene/outside-traffic.ts";
import { makeWalkers } from "../src/scene/outside-walk.ts";
import { DOOR, W } from "../src/sim/layout.ts";
import { patrol, Street } from "../src/sim/street.ts";

const dice = (seed: number) => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };
/** Bộ dựng có ghi lại từng món gồm những tam giác nào. */
class Probe extends Kit {
	cuts: [string, number][] = [];
	get raw() { return (this as unknown as { pos: number[] }).pos; }
	tag(name: string): this { this.cuts.push([name, this.raw.length]); return this; }
	items(prefix: string, dz: number): Item[] {
		return this.cuts.map(([name, from], i) => {
			const item: Item = { name: prefix + name, box: new THREE.Box3(), faces: [] };
			for (let n = from; n < (this.cuts[i + 1]?.[1] ?? this.raw.length); n += 9) {
				const t = new THREE.Triangle(...[0, 3, 6].map(d => new THREE.Vector3(this.raw[n + d], this.raw[n + d + 1], this.raw[n + d + 2] + dz)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]);
				item.faces.push({ t, box: new THREE.Box3().setFromPoints([t.a, t.b, t.c]) }); item.box.union(item.faces[item.faces.length - 1].box);
			}
			return item;
		}).filter(i => i.faces.length);
	}
}
interface Item { name: string; box: THREE.Box3; faces: { t: THREE.Triangle; box: THREE.Box3 }[] }
const fixed = new Probe(), front = new Probe(), fixedSoft = new Softs(), frontSoft = new Softs();
buildFixed(fixed, fixedSoft, new Boards()); buildFront(front, frontSoft);
const still = fixed.items("", 0), at = (depth: number) => {
	const wall = new THREE.BoxGeometry(W + 0.3, 4.6 - G, depth + 0.3).translate(W / 2 - 0.15, (4.6 + G) / 2, depth / 2 - 0.15), room = new Probe();
	room.tag("office").put(wall.toNonIndexed(), "#fff", 0, 0, 0);
	return [...still, ...front.items("front:", depth), ...room.items("", 0)];
};
/** Những chỗ nối thật: cành vào thân, cáp vào cột, đồ đặt trên nền bãi sạc. */
const JOINED = [/trunk.*crown/, /pit.*trunk/, /lamp.*arm/, /(lamp|cable).*cable/, /post.*string/, /^lot /, /pier.*deck/], ray = new THREE.Ray(), hit = new THREE.Vector3(), way = new THREE.Vector3();
const cross = (p: THREE.Triangle, q: THREE.Triangle) => [[p, q], [q, p]].some(([s, t]) => [[s.a, s.b], [s.b, s.c], [s.c, s.a]].some(([a, b]) => { const long = way.subVectors(b, a).length(); ray.set(a, way.divideScalar(long || 1)); return !!ray.intersectTriangle(t.a, t.b, t.c, false, hit) && hit.distanceTo(a) < long; }));

test("đồ ngoài phố không đâm vào nhau dù phòng dài hay ngắn", () => {
	for (const rows of [1, 2, 4, 6]) {
		const list = at(9.7 + rows * 4.3), bad: string[] = [];
		for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
			const a = list[i], b = list[j], pair = `${a.name} ${b.name}`;
			if (!a.box.intersectsBox(b.box) || JOINED.some(t => t.test(pair))) continue;
			const c = a.box.clone().intersect(b.box), near = b.faces.filter(f => f.box.intersectsBox(c));
			if (a.faces.some(f => f.box.intersectsBox(c) && near.some(g => g.box.intersectsBox(f.box) && cross(f.t, g.t)))) bad.push(`${rows} dãy: ${pair}`);
		}
		assert.deepEqual(bad, []);
	}
});

test("không có hai mặt phẳng trùng nhau gây nhấp nháy", () => {
	const seen = new Set<string>();
	for (const k of [fixed, front]) {
		const { pos, nor } = k as unknown as { pos: number[]; nor: number[] }, planes = new Map<string, number[][]>();
		// Mỗi mặt hộp là hai tam giác liền nhau; chỉ xét mặt vuông góc với trục vì đó là chỗ dễ trùng
		for (let i = 0; i + 17 < pos.length; i += 9) {
			const axis = [0, 1, 2].find(a => Math.abs(nor[i + a]) > 0.9999 && Math.abs(nor[i + 9 + a]) > 0.9999);
			if (axis === undefined || nor[i + axis] < 0) continue;
			const at = pos[i + axis], [u, v] = [0, 1, 2].filter(a => a !== axis), r = [Infinity, Infinity, -Infinity, -Infinity];
			let flat = true, area = 0;
			for (let n = 0; n < 6; n++) { const p = i + n * 3; flat &&= Math.abs(pos[p + axis] - at) < 1e-4; r[0] = Math.min(r[0], pos[p + u]); r[1] = Math.min(r[1], pos[p + v]); r[2] = Math.max(r[2], pos[p + u]); r[3] = Math.max(r[3], pos[p + v]); }
			for (const t of [0, 9]) { const q = (n: number, a: number) => pos[i + t + n * 3 + a]; area += Math.abs((q(1, u) - q(0, u)) * (q(2, v) - q(0, v)) - (q(2, u) - q(0, u)) * (q(1, v) - q(0, v))) / 2; }
			if (!flat || Math.abs(area - (r[2] - r[0]) * (r[3] - r[1])) > 1e-3) continue;
			const key = `${axis}:${Math.round(at * 250)}`, list = planes.get(key) ?? [];
			for (const q of list) { const w = Math.min(q[2], r[2]) - Math.max(q[0], r[0]), h = Math.min(q[3], r[3]) - Math.max(q[1], r[1]); if (w > 0.02 && h > 0.02 && w * h > 0.01) seen.add(`${"xyz"[axis]}=${at.toFixed(2)} ${Math.max(q[0], r[0]).toFixed(2)},${Math.max(q[1], r[1]).toFixed(2)} ${w.toFixed(2)}x${h.toFixed(2)}`); }
			list.push(r); planes.set(key, list); i += 9;
		}
	}
	assert.deepEqual([...seen], []);
});

test("bóng mềm, vũng sáng và phiến đá ngạch cửa không trùng mặt với đồ lát phẳng", () => {
	type Flat = { y: number; r: number[]; name: string };
	const span = (pos: number[], i: number, count: number, dz: number, name: string): Flat | null => {
		const r = [Infinity, Infinity, -Infinity, -Infinity], y = pos[i + 1];
		for (let n = 0; n < count; n++) { const p = i + n * 3; if (Math.abs(pos[p + 1] - y) > 1e-4) return null; r[0] = Math.min(r[0], pos[p]); r[1] = Math.min(r[1], pos[p + 2] + dz); r[2] = Math.max(r[2], pos[p]); r[3] = Math.max(r[3], pos[p + 2] + dz); }
		return { y, r, name };
	};
	for (const depth of [14, 18.3, 26.9]) {
		// Phiến đá ngạch cửa trong room.ts: s.box(0.62, 0.14, DOOR.w + 0.5, C.stone, -T - 0.33, -0.16, DOOR.z)
		const soft: Flat[] = [{ y: -0.02, r: [-0.94, DOOR.z - DOOR.w / 2 - 0.25, -0.32, DOOR.z + DOOR.w / 2 + 0.25], name: "ngạch cửa" }], tops: Flat[] = [], bad = new Set<string>();
		// Bóng chân người (0,04) và đèn xe (0,07) chạy khắp nơi nên không món lát phẳng nào được cao đúng bằng
		for (const y of [0.04, 0.07]) soft.push({ y: G + y, r: [-60, -60, 90, 90], name: `lớp chạy ${y}` });
		for (const [s, dz] of [[fixedSoft, 0], [frontSoft, depth]] as const) { const { pos } = s as unknown as { pos: number[] }; for (let i = 0; i < pos.length; i += 18) { const f = span(pos, i, 6, dz, "bóng mềm"); if (f) soft.push(f); } }
		for (const [k, dz] of [[fixed, 0], [front, depth]] as const) for (const { name, faces } of k.items("", 0)) for (const { t } of faces) { const f = span([t.a, t.b, t.c].flatMap(v => v.toArray()), 0, 3, dz, name); if (f) tops.push(f); }
		for (const s of soft) for (const t of tops) if (Math.abs(s.y - t.y) < 0.004 && Math.min(s.r[2], t.r[2]) - Math.max(s.r[0], t.r[0]) > 0.02 && Math.min(s.r[3], t.r[3]) - Math.max(s.r[1], t.r[1]) > 0.02) bad.add(`${t.name} ${t.y.toFixed(3)} đụng ${s.name}`);
		assert.deepEqual([...bad], []);
	}
});

test("người và xe đi lại không xuyên nhau, không đơ, không hiện ra giữa phố", () => {
	const count: Record<string, number> = {}, first: Record<string, string> = {}, note = (what: string, more: string) => { count[what] = (count[what] ?? 0) + 1; first[what] ??= more; };
	const depth = 18.3, solid = at(depth).filter(i => !/crown|curb|cable|deck|slab|path|lot$|pit|pond|steps|string|parasol|arm|bench|stool|house|alley|shelter|office|front:table/.test(i.name) && i.box.min.y < G + 0.6);
	let frames = 0;
	for (const [n, hour] of [5.8, 7, 11.5, 12.8, 17.4, 20, 1].entries()) {
		const random = dice(Number(process.env.HAT ?? 91) + n * 7919), traffic = makeTraffic(random, null, null, null), walk = makeWalkers(random, null, null, null, traffic.signals, traffic.bus), animals = makeAnimals(random, null, null, walk.list, traffic.list);
		walk.fit(depth); animals.fit(depth); traffic.seed(hour); walk.seed(hour); animals.seed(hour);
		const still = new Map<object, number>(), ids = new Map<object, number>(), touch = new Map<string, number>(), dt = 1 / 24;
		let known = new Set<object>(walk.list);
		for (let f = 0; f < 24 * 150; f++) {
			frames++;
			walk.update(hour, dt); traffic.update(hour, 1, dt); animals.update(hour, 1, dt);
			const edge = (x: number, z: number) => x > 60 || z > 60 || x < -17 || z < -17 || (Math.abs(z - BUS_STOP.z - 0.9) < 0.7 && Math.abs(x - BUS_STOP.x) < 4);
			for (const w of walk.list) {
				assert.ok(Number.isFinite(w.x + w.z + w.yaw.x + w.pose[0]), "số hỏng");
				if (!known.has(w) && !edge(w.x, w.z)) note("hiện giữa phố", `${w.habit} ${w.x.toFixed(1)},${w.z.toFixed(1)}`);
				const s = w.mode === "walk" && w.v < 0.05 ? (still.get(w) ?? 0) + dt : 0;
				still.set(w, s);
				if (s > 40) { note("đứng đơ", `${hour}h ${w.name} ${w.x.toFixed(1)},${w.z.toFixed(1)}`); still.set(w, 0); }
				// Lướt vai nhau dưới một giây thì được
				const key = (q: object) => { let n = ids.get(q); if (n === undefined) ids.set(q, (n = ids.size)); return n; };
				for (const q of walk.list) if (key(q) < key(w) && Math.hypot(q.x - w.x, q.z - w.z) < 0.25) { const k = `${key(q)} ${key(w)}`, n = (touch.get(k) ?? 0) + 1; touch.set(k, n); if (n === 24) note("người đè người", `${hour}h ${w.name}(${w.mode} ${w.habit}) ${q.name}(${q.mode} ${q.habit}) ${w.x.toFixed(1)},${w.z.toFixed(1)}`); }
				for (const m of traffic.list) { const dx = w.x - m.x, dz = w.z - m.z, l = dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw), s = dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw); if (!edge(w.x, w.z) && Math.abs(l) < m.model.long / 2 + 0.1 && Math.abs(s) < m.model.wide / 2 + 0.1) note("xe đè người", `${hour}h ${m.name} v${m.v.toFixed(1)} ${w.name} ${w.x.toFixed(1)},${w.z.toFixed(1)}`); }
				if (w.mode === "walk") for (const i of solid) if (w.x > i.box.min.x - 0.12 && w.x < i.box.max.x + 0.12 && w.z > i.box.min.z - 0.12 && w.z < i.box.max.z + 0.12 && !(w.name === "driver" && i.name.startsWith("bike"))) note(`người xuyên ${i.name}`, `${w.habit} ${w.x.toFixed(2)},${w.z.toFixed(2)}`);
			}
			for (const q of known) if (!walk.list.includes(q as never)) { const w = q as { x: number; z: number; habit: string }; if (!edge(w.x, w.z)) note("biến mất giữa phố", `${w.habit} ${w.x.toFixed(1)},${w.z.toFixed(1)}`); }
			known = new Set(walk.list);
			for (const a of traffic.list) for (const b of traffic.list) if (a !== b && a.lane === b.lane && Math.abs(a.at - b.at) < (a.model.long + b.model.long) / 2) note("xe đè xe", `${hour}h ${a.name} ${b.name}`);
		}
		if (process.env.PHO) console.log(hour, "người", walk.list.length, "xe", traffic.list.length, Object.entries(walk.list.reduce((o, w) => ({ ...o, [w.habit]: (o[w.habit] ?? 0) + 1 }), {} as Record<string, number>)).join(" "));
	}
	if (process.env.PHO) console.log(frames, count);
	assert.deepEqual(first, {});
});

test("người của văn phòng đi chung phố với người dưng: không xuyên đồ, không đè nhau, không kẹt", () => {
	const count: Record<string, number> = {}, first: Record<string, string> = {}, note = (what: string, more: string) => { count[what] = (count[what] ?? 0) + 1; first[what] ??= more; };
	let done = 0;
	for (const [n, [hour, depth]] of ([[7.4, 14], [12.2, 18.3], [17.4, 26.9], [21, 18.3]] as const).entries()) {
		const solid = at(depth).filter(i => !/crown|curb|cable|deck|slab|path|lot$|pit|pond|steps|string|parasol|arm|alley/.test(i.name) && i.box.min.y < G + 0.6);
		const random = dice(Number(process.env.HAT ?? 91) + n * 7919), traffic = makeTraffic(random, null, null, null), walk = makeWalkers(random, null, null, null, traffic.signals, traffic.bus), street = new Street();
		walk.fit(depth); traffic.seed(hour); walk.seed(hour); street.fit(depth); street.passers = walk.list;
		const still = new Map<object, number>(), touch = new Map<string, number>(), dt = 1 / 24, stops = new Map<object, ReturnType<typeof patrol>>();
		let made = 0;
		const who = () => ({ id: `w${made++}`, x: -1.4, z: DOOR.z, yaw: -Math.PI / 2, moved: 0 });
		const guard = street.leave(who(), 1.35, true);
		stops.set(guard, patrol(depth)); street.lead(guard, [stops.get(guard)![0]]);
		for (let f = 0; f < 24 * 200; f++) {
			if (f % (24 * 9) === 0) { if (made % 3) street.leave(who(), 2.2, made % 2 > 0); else street.come(who(), 3.3); }
			street.passers = walk.list; walk.meet(street.trips);
			walk.update(hour, dt); traffic.update(hour, 1, dt);
			for (const t of [...street.trips]) {
				const list = stops.get(t);
				if (street.walk(t, dt)) { if (list?.length) { const next = list.shift()!; street.lead(t, [next]); } else { street.end(t); done++; continue; } }
				const s = t.v < 0.05 ? (still.get(t) ?? 0) + dt : 0;
				still.set(t, s);
				if (s > 15) { note("đứng đơ", `${hour}h ${t.x.toFixed(1)},${t.z.toFixed(1)}`); still.set(t, 0); }
				if (t.x < -2.4 || Math.abs(t.z - DOOR.z) > 1.7) for (const i of solid) if (t.x > i.box.min.x - 0.12 && t.x < i.box.max.x + 0.12 && t.z > i.box.min.z - 0.12 && t.z < i.box.max.z + 0.12) note(`xuyên ${i.name}`, `${list ? "bảo vệ" : t.out ? "về" : "tới"} ${t.x.toFixed(2)},${t.z.toFixed(2)} dài ${depth}`);
				for (const q of [...walk.list, ...street.trips]) if (q !== t && Math.hypot(q.x - t.x, q.z - t.z) < 0.25) { const k = `${t.who.id} ${q.seed}`, n = (touch.get(k) ?? 0) + 1; touch.set(k, n); if (n === 24) note("đè người", `${hour}h ${list ? "bảo vệ" : t.out ? "về" : "tới"} ${t.x.toFixed(1)},${t.z.toFixed(1)}`); }
				for (const m of traffic.list) { const dx = t.x - m.x, dz = t.z - m.z, l = dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw), s = dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw); if (Math.abs(l) < m.model.long / 2 + 0.1 && Math.abs(s) < m.model.wide / 2 + 0.1) note("xe đè", `${hour}h ${m.name} ${t.x.toFixed(1)},${t.z.toFixed(1)}`); }
			}
		}
	}
	if (process.env.PHO) console.log("đi hết phố", done, count);
	assert.ok(done > 40, `mới ${done} người đi hết đường`);
	assert.deepEqual(first, {});
});

test("mở app giờ nào phố cũng có người ngay, qua nửa đêm thì không xếp lại", () => {
	for (const hour of [0, 9, 17.5, 23.9]) assert.ok(jumped(-1, hour));
	assert.ok(!jumped(23.99, 0.01)); assert.ok(jumped(23, 6));
});

test("chim không bay xuyên văn phòng dù phòng dài hay ngắn", () => {
	const flights: [number, number][] = [];
	for (const depth of [14, 18.3, 31.2]) {
		const animals = makeAnimals(dice(77), null, null, [], []);
		animals.fit(depth); animals.seed(12);
		for (let f = 0; f < 24 * 600; f++) {
			animals.update(12, 0, 1 / 24);
			for (const b of animals.birds) if (b.mode === "fly") {
				flights.push([b.y, b.lift]);
				assert.ok(b.lift < 14, `vọt cao quá ${b.lift}`);
				if (b.x > -0.4 && b.x < W + 0.4 && b.z > -0.4 && b.z < depth + 0.4) assert.ok(b.y > 4.6, `chim xuyên phòng ở ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)}`);
			}
		}
	}
	assert.ok(flights.length > 500, "chim chẳng bay lần nào");
});
