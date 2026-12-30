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
import { W } from "../src/sim/layout.ts";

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
const fixed = new Probe(), front = new Probe();
buildFixed(fixed, new Softs(), new Boards()); buildFront(front, new Softs());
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

test("mở app giờ nào phố cũng có người ngay, qua nửa đêm thì không xếp lại", () => {
	for (const hour of [0, 9, 17.5, 23.9]) assert.ok(jumped(-1, hour));
	assert.ok(!jumped(23.99, 0.01)); assert.ok(jumped(23, 6));
});
