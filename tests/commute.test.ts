// Đi làm, ra về, tuần quanh nhà: đi hết phố rồi mới mất, gọi lại thì về đúng bàn, bác bảo vệ không bao giờ bước vào phòng.
import assert from "node:assert/strict";
import { test } from "node:test";
import { G } from "../src/scene/outside-kit.ts";
import { Guests } from "../src/sim/guests.ts";
import { DOOR, makeLayout, W } from "../src/sim/layout.ts";
import { Sim } from "../src/sim/sim.ts";
import { fog, footing, GROUND, patrol } from "../src/sim/street.ts";
import type { Action, Worker } from "../src/types.ts";

const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const worker = (i: number, action: Action = "write"): Worker => ({ id: `w${i}`, pid: i, title: "", cwd: "", project: `p${i % 2}`, action, sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "" });
const intern = (id: string) => ({ id, kind: "", job: "", action: "write" as Action, sentence: "", since: 0, tokens: 0 });
const DT = 0.05;
/** Chạy tới khi `done`, mỗi nhịp soát không ai nhảy cóc; trả về số giây. */
function until(sim: Sim, team: Worker[], done: () => boolean, most = 120, each = () => {}) {
	const was = new Map<string, [number, number]>();
	for (let t = 0; t < most; t += DT) {
		sim.update(team, 0); sim.tick(DT); sim.events.length = 0; each();
		for (const a of sim.actors.values()) {
			const p = was.get(a.id);
			assert.ok(!p || Math.hypot(p[0] - a.x, p[1] - a.z) < 0.25, `${a.id} nhảy cóc ở ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
			was.set(a.id, [a.x, a.z]);
		}
		if (done()) return t;
	}
	assert.fail(`quá ${most} giây chưa xong`);
}
const outside = (x: number, z: number, depth: number) => x < -0.55 || z < -0.55 || x > W + 0.25 || z > depth + 0.25;

test("người về đi hết phố rồi mới mất; bàn trả ngay ở cửa, phòng không đợi", () => {
	const sim = new Sim(seeded(3)), team = Array.from({ length: 11 }, (_, i) => worker(i));
	sim.update(team, 0);
	assert.ok([...sim.actors.values()].every(a => !a.trip && a.y > 0), "mở app thì đã ngồi sẵn");
	const rows = sim.layout.rows, last = new Map<string, { x: number; z: number }>();
	let shrunk = false, freed = 0;
	assert.ok(rows > 1);
	team.splice(1);
	until(sim, team, () => sim.actors.size === 1, 150, () => {
		for (const a of sim.actors.values()) {
			if (!a.trip) continue;
			last.set(a.id, { x: a.x, z: a.z }); freed++;
			assert.equal(sim.seats.of(a.id), undefined, "ra khỏi cửa mà còn giữ bàn");
			assert.ok(a.x < -1 || outside(a.x, a.z, sim.layout.depth), `đi xuyên phòng ở ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
		}
		shrunk ||= sim.layout.rows === 1 && sim.actors.size > 1;
	});
	assert.equal(last.size, 10); assert.ok(freed > 0);
	for (const [id, p] of last) assert.ok(Math.max(p.x - W, p.z - sim.layout.depth) > fog(sim.layout.depth), `${id} mất giữa phố ở ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
	assert.ok(shrunk, "phòng phải thu lại trong lúc họ còn ngoài phố");
	assert.equal(sim.street.trips.length, 0);
});

for (const kid of [false, true]) test(`gọi ${kid ? "thực tập sinh" : "nhân viên"} lại giữa đường thì quay về đúng bàn cũ`, () => {
	const sim = new Sim(seeded(5)), team = [worker(0, "delegate"), worker(1), worker(2)], id = kid ? "k1" : "w1";
	const call = (on: boolean) => kid ? [{ ...team[0], interns: on ? [intern("k0"), intern("k1")] : [intern("k0")] }, team[1], team[2]] : on ? team : [team[0], team[2]];
	sim.update(call(true), 0);
	const a = sim.actors.get(id)!, desk = sim.seats.of(id)!;
	until(sim, call(false), () => !!a.trip && a.z > sim.layout.depth + 6 || a.x > 12 && !!a.trip);
	const far = [a.x, a.z];
	assert.ok(sim.staffed && !sim.seats.cells.has(desk));
	const s = until(sim, call(true), () => a.y > 0.4 && !a.trip);
	assert.equal(sim.actors.get(id), a, "vẫn là người ấy, không phải người mới");
	assert.equal(sim.seats.of(id), desk); assert.equal(a.spot?.id, `desk${desk}`);
	assert.ok(!a.carry && !a.leaving);
	console.log(`   quay đầu từ ${far.map(v => v.toFixed(0))}, về tới bàn sau ${s.toFixed(0)} giây`);
});

test("bàn cũ đã có người thì ngồi bàn khác; quay lại rồi lại về vẫn trôi chảy", () => {
	const sim = new Sim(seeded(6)), a0 = worker(0), a1 = worker(1);
	sim.update([a0, a1], 0);
	const a = sim.actors.get("w1")!, desk = sim.seats.of("w1")!;
	until(sim, [a0], () => !!a.trip && a.moved > 20);
	sim.seats.cells.set(desk, { id: "khac", project: "p9" });
	until(sim, [a0, a1], () => a.trip !== null && !a.trip.out && Math.hypot(a.x + 2.95, a.z - DOOR.z) < 4);
	assert.notEqual(sim.seats.of("w1"), desk);
	sim.update([a0], 0); sim.tick(DT);
	assert.equal(sim.seats.of("w1"), undefined);
	until(sim, [a0], () => sim.actors.size === 1);
});

test("đi làm: từ ngoài sương đi vào, không quá lâu; 12 bạn tới một lúc không dẫm nhau", () => {
	const sim = new Sim(seeded(8)), a = worker(0);
	sim.update([], 0); sim.tick(DT);
	assert.ok(!sim.staffed);
	sim.update([a], 0);
	const w = sim.actors.get("w0")!;
	assert.ok(w.trip && w.z - sim.layout.depth > fog(sim.layout.depth) && !sim.staffed, "chưa tới thì chưa tính là có người");
	const s = until(sim, [a], () => w.y > 0.4, 30);
	let close = 9;
	const crew = { ...a, action: "delegate" as Action, interns: Array.from({ length: 12 }, (_, i) => intern(`k${i}`)) };
	const all = until(sim, [crew], () => [...sim.actors.values()].every(o => o.y > 0.4), 60, () => {
		const l = sim.street.trips;
		for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) close = Math.min(close, Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z));
	});
	assert.ok(close > 0.3, `gần nhau ${close.toFixed(2)}`);
	console.log(`   một người tới bàn sau ${s.toFixed(0)} giây, 12 bạn sau ${all.toFixed(0)} giây, gần nhất ${close.toFixed(2)}`);
});

test("bác bảo vệ chỉ ở ngoài: đi đủ bốn phía, vòng dài theo phòng, về hết phố mới mất", () => {
	for (const n of [3, 24]) {
		const sim = new Sim(seeded(9)), g = new Guests(seeded(10)), team = Array.from({ length: n }, (_, i) => worker(i)), sides = new Set<string>();
		sim.update(team, 0, 22);
		const b = g.guests.find(v => v.job === "guard")!, a = b.a, D = () => sim.layout.depth;
		g.tick(sim, 22, DT); g.next = Infinity;
		assert.ok(g.arrive(b));
		let looks = 0, t = 0, grown = false, x = 0, z = 0, was: string | null = null;
		for (; b.on && t < 460; t += DT) {
			// Giữa buổi tuần thì phòng dài thêm.
			if (t > 100 && !grown) { grown = true; team.push(...Array.from({ length: 6 }, (_, i) => worker(100 + i))); }
			sim.update(team, 0, 22); sim.tick(DT); sim.events.length = 0; g.tick(sim, 22, DT);
			if (!b.on) break;
			assert.ok(a.trip && outside(a.x, a.z, D()), `vào phòng ở ${a.x.toFixed(1)},${a.z.toFixed(1)}, phòng sâu ${D()}`);
			if (a.x < 0 && a.z > 3 && a.z < D()) sides.add("tây"); if (a.z < 0 && a.x > 8) sides.add("bắc"); if (a.x > W && a.z > 3 && a.z < D()) sides.add("đông"); if (a.z > D() && a.x > 8) sides.add("nam");
			if (b.act && b.act !== was) looks++;
			was = b.act; x = a.x; z = a.z;
		}
		assert.ok(!b.on, "đi mãi không về"); assert.equal(sides.size, 4, [...sides].join()); assert.ok(looks >= 10);
		assert.ok(z - D() > fog(D()), `mất giữa phố ở ${x.toFixed(1)},${z.toFixed(1)}`);
		console.log(`   ${n} người: tuần ${t.toFixed(0)} giây, dừng ${looks} lần`);
	}
	const long = (d: number) => patrol(d).reduce((s, p, i, l) => s + Math.hypot(p.x - l[(i + 1) % l.length].x, p.z - l[(i + 1) % l.length].z), 0);
	assert.ok(Math.abs(long(makeLayout(4).depth) - long(makeLayout(1).depth) - 2 * 3 * 4.3) < 3);
});

test("tra sách thì ra kệ gần nhất, có người đứng rồi thì kệ gần kế", () => {
	const sim = new Sim(seeded(11)), team = Array.from({ length: 12 }, (_, i) => worker(i));
	sim.update(team, 0);
	const shelves = [...sim.layout.spots.values()].filter(s => s.kind === "shelf"), taken = new Set<string>();
	for (const id of ["w3", "w8", "w11"]) {
		const a = sim.actors.get(id)!, from = { x: 0, z: 0 }, at = { x: a.x, z: a.z };
		team[Number(id.slice(1))].action = "read";
		until(sim, team, () => a.spot?.kind === "shelf", 30, () => { Object.assign(from, at); Object.assign(at, { x: a.x, z: a.z }); });
		const near = shelves.filter(s => !taken.has(s.id)).map(s => [Math.hypot(s.x - from.x, s.z - from.z), s.id] as const).sort((p, q) => p[0] - q[0])[0];
		assert.equal(a.spot!.id, near[1]); taken.add(near[1]);
	}
});

test("bậc thềm: trong cửa bằng sàn, ra vỉa hè thì thấp đúng bằng mặt phố", () => {
	assert.equal(GROUND, G);
	assert.ok(footing(-1.3, DOOR.z) === 0 && footing(-2.95, DOOR.z) === G && footing(5, 30) === G);
});
