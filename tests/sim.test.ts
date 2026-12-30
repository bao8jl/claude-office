// Thử văn phòng với 0, 1, 5, 12 người: không xuyên bàn, không chồng nhau, không kẹt.
import assert from "node:assert/strict";
import { test } from "node:test";
import { GREET, Sim } from "../src/sim/sim.ts";
import { makeLayout, Seating } from "../src/sim/layout.ts";
import { Nav } from "../src/sim/nav.ts";
import type { Action, Worker } from "../src/types.ts";

const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const ACTIONS: Action[] = ["think", "read", "write", "command", "web", "delegate", "wait", "error", "idle", "idle", "idle", "unknown"];
const person = (i: number, action: Action, projects: number): Worker => ({
	id: `w${i}`, pid: i, title: "", cwd: "", project: `Dự án ${i % projects}`, action, sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], rscode: true,
});

test("mọi chỗ đều đi tới được", () => {
	for (const rows of [1, 2, 3, 4, 5, 6]) {
		const l = makeLayout(rows), nav = new Nav(l);
		for (const s of l.spots.values()) {
			const p = s.from ?? s;
			assert.ok(nav.ok(p.x, p.z), `${rows} dãy: ${s.id} nằm trong đồ đạc`);
			assert.ok(nav.path({ x: -1.3, z: 7.8 }, p), `${rows} dãy: không có đường tới ${s.id}`);
		}
	}
});

test("chỗ ngồi giữ nguyên, cùng dự án ngồi gần nhau", () => {
	const s = new Seating();
	const a = s.take("a", "X"), b = s.take("b", "Y");
	assert.equal(Math.abs(s.take("c", "X") - a), 1);
	assert.notEqual(a, b);
	s.leave("c");
	assert.equal(s.take("a", "X"), a);
	for (let i = 0; i < 12; i++) s.take(`z${i}`, "Z");
	assert.equal(new Set(s.cells.keys()).size, 14);
	assert.equal(s.take("b", "Y"), b);
});

for (const n of [0, 1, 5, 12]) for (const seed of [1, 2, 3, 4, 5, 6]) {
	test(`${n} người, lượt ${seed}`, () => {
		const rand = rng(seed * 77 + n), sim = new Sim(rand), dt = 1 / 20;
		const team = Array.from({ length: n }, (_, i) => person(i, "idle", 3));
		sim.update(seed % 2 ? team : [], 0);
		let overlap = 0, worst = 9, samples = 0;
		const late = new Map<string, { s: number; to: string }>();
		for (let k = 0; k < 20 * 420; k++) {
			const t = k * dt;
			if (k % 20 === 0) {
				for (const w of team) if (rand() < 0.12) {
					w.action = ACTIONS[Math.floor(rand() * ACTIONS.length)];
					w.interns = w.action === "delegate" ? [0, 1].map(j => ({ id: `${w.id}-${j}`, kind: "", job: "" })) : [];
				}
				// Một người về rồi quay lại, để thử cả lối ra vào.
				const here = team.filter((_, i) => !(i === 0 && t % 120 > 80));
				sim.update(here, t * 1000);
			}
			if (n && k % 340 === 0) sim.hear(`w${(k / 340) % n}`);
			const before = new Map([...sim.actors.values()].map(a => [a.id, { x: a.x, z: a.z }]));
			sim.tick(dt);
			const list = [...sim.actors.values()];
			for (const a of list) {
				const b = before.get(a.id);
				if (b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.25, `${a.id} nhảy cóc ở giây ${t}`);
				if (a.y === 0 && a.mode === "walk") assert.ok(sim.nav.ok(a.x, a.z), `${a.id} xuyên đồ ở ${a.x.toFixed(2)},${a.z.toFixed(2)} giây ${t}`);
				const to = `${a.spot?.id}${a.leaving}`, l = late.get(a.id);
				late.set(a.id, { to, s: a.mode === "walk" && l?.to === to ? l.s + dt : 0 });
				assert.ok(late.get(a.id)!.s < 40, `${a.id} đi mãi không tới, ở ${a.x.toFixed(1)},${a.z.toFixed(1)} tới ${a.spot?.id}`);
			}
			for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
				const a = list[i], b = list[j];
				if (a.x < 0 || b.x < 0) continue;
				const d = Math.hypot(a.x - b.x, a.z - b.z);
				samples++;
				if (d < worst) worst = d;
				if (d < 0.36) overlap++;
			}
		}
		assert.ok(overlap / Math.max(1, samples) < 0.0001, `chồng nhau ${overlap}/${samples}, gần nhất ${worst.toFixed(2)}`);
		if (n === 0) assert.equal(sim.cat.pose, "sleep");
		console.log(`   ${n} người: gần nhất ${worst.toFixed(2)}, chạm ${overlap}/${samples}`);
	});
}

test("đổi việc quá nhanh vẫn giữ mỗi hành động 2 giây, giơ tay thì gần như ngay", () => {
	const sim = new Sim(rng(5)), w = person(0, "write", 1);
	sim.update([w], 0);
	const seen: [string, number][] = [];
	for (let k = 0; k < 400; k++) {
		w.action = (["read", "write", "command"] as Action[])[k % 3];
		sim.update([w], 0);
		sim.tick(0.05);
		const s = sim.actors.get("w0")!.shown;
		if (seen.at(-1)?.[0] !== s) seen.push([s, sim.t]);
	}
	for (let i = 2; i < seen.length; i++) assert.ok(seen[i][1] - seen[i - 1][1] >= 1.99);
	w.action = "wait";
	sim.update([w], 0);
	for (let k = 0; k < 10; k++) sim.tick(0.05);
	assert.equal(sim.actors.get("w0")!.shown, "wait");
});

test("nhận tin thì quay ra chào rồi làm tiếp, việc đang diễn vẫn đủ 2 giây", () => {
	const sim = new Sim(rng(3)), w = person(0, "write", 1);
	sim.update([w], 0);
	const a = sim.actors.get("w0")!, run = (s: number) => { for (let k = 0; k < s * 20; k++) sim.tick(0.05); };
	run(3);
	w.action = "read"; sim.update([w], 0); run(0.1);
	assert.equal(a.shown, "read");
	sim.hear("w0");
	w.action = "command"; sim.update([w], 0); run(GREET - 0.2);
	assert.equal(a.pose, "raise");
	assert.ok(Math.abs(a.yaw - Math.PI / 4) < 0.01);
	run(1);
	assert.equal(a.shown, "read");
	assert.equal(a.pose, "flip");
	run(1.5);
	assert.equal(a.shown, "command");
	sim.hear("w0"); run(0.5);
	w.action = "wait"; sim.update([w], 0); run(0.2);
	assert.equal(a.shown, "wait");
	assert.equal(a.greet, 0);
	sim.hear("khong-co");
});
