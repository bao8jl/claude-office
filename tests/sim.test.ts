// Thử văn phòng với 0, 1, 5, 12 người: không xuyên bàn, không chồng nhau, không kẹt.
import assert from "node:assert/strict";
import { test } from "node:test";
import { GREET, newPet, Sim, type Drink } from "../src/sim/sim.ts";
import { HAMMOCK, makeLayout, Seating } from "../src/sim/layout.ts";
import { Nav } from "../src/sim/nav.ts";
import type { Action, Intern, Worker } from "../src/types.ts";

const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const ACTIONS: Action[] = ["think", "read", "write", "command", "web", "delegate", "wait", "error", "idle", "idle", "idle", "unknown"];
const intern = (id: string, action: Action): Intern => ({ id, kind: "", job: "", action, sentence: "", since: 0, tokens: 0 });
const person = (i: number, action: Action, projects: number): Worker => ({
	id: `w${i}`, pid: i, title: "", cwd: "", project: `Dự án ${i % projects}`, action, sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "",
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
					w.interns = w.action === "delegate" ? Array.from({ length: 1 + Math.floor(rand() * 3) }, (_, j) => intern(`${w.id}-${j}`, ACTIONS[Math.floor(rand() * 8)])) : [];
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
				if (a.y === 0 && a.mode === "walk" && !a.trip) assert.ok(sim.nav.ok(a.x, a.z), `${a.id} xuyên đồ ở ${a.x.toFixed(2)},${a.z.toFixed(2)} giây ${t}`);
				const to = `${a.spot?.id}${a.leaving}${!!a.trip}`, l = late.get(a.id);
				late.set(a.id, { to, s: a.mode === "walk" && l?.to === to ? l.s + dt : 0 });
				assert.ok(late.get(a.id)!.s < 40, `${a.id} đi mãi không tới, ở ${a.x.toFixed(1)},${a.z.toFixed(1)} tới ${a.spot?.id}`);
			}
			for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
				const a = list[i], b = list[j];
				if (a.x < 0 || b.x < 0 || a.trip || b.trip) continue;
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

/** Chạy `s` giây, mỗi giây báo tình hình một lần. */
const play = (sim: Sim, team: Worker[], s: number, look = () => {}, hour: number | null = null) => {
	for (let k = 0; k < s * 20; k++) { if (k % 20 === 0) sim.update(team, sim.t * 1000, hour); sim.tick(0.05); look(); }
};

test("12 thực tập sinh vào một lúc: mỗi bạn một bàn gần người giao, xong việc thì vui rồi về, trả bàn", () => {
	const sim = new Sim(rng(9)), team = Array.from({ length: 12 }, (_, i) => person(i, "write", 3));
	sim.update(team, 0);
	const boss = team[0];
	boss.action = "delegate";
	boss.interns = Array.from({ length: 14 }, (_, i) => intern(`tts${i}`, (["write", "read", "think", "command"] as Action[])[i % 4]));
	let close = 9;
	play(sim, team, 60, () => {
		const l = [...sim.actors.values()].filter(a => a.x > 0.6 && !a.trip);
		for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) close = Math.min(close, Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z));
	});
	const kids = [...sim.actors.values()].filter(a => a.role === "intern");
	assert.equal(kids.length, 12, "mỗi người giao tối đa 12 bạn");
	assert.ok(kids.every(a => a.parent === "w0" && a.mode === "at"), "ai cũng tới nơi");
	assert.ok(kids.filter(a => a.spot?.kind === "desk" && a.y > 0).length >= 9);
	assert.equal(new Set([...sim.actors.values()].map(a => sim.seats.of(a.id))).size, 24, "không ai chung bàn");
	assert.ok(close > 0.35, `gần nhau nhất ${close.toFixed(2)}`);
	boss.interns = [];
	const happy = new Set<string>();
	play(sim, team, 60, () => { for (const a of sim.actors.values()) if (a.role === "intern" && a.pose === "stretch") happy.add(a.id); });
	assert.ok(happy.size >= 9);
	assert.equal(sim.actors.size, 12);
	assert.equal(sim.seats.cells.size, 12, "bàn trả lại hết");
});

test("rảnh thì chơi đủ thứ; khuya ít cà phê hơn sáng", () => {
	const cups = (hour: number) => {
		const got = new Map<Drink, number>(), fun = new Set<string>();
		for (const seed of [1, 2, 3, 4]) {
			const sim = new Sim(rng(seed)), team = Array.from({ length: 8 }, (_, i) => person(i, "idle", 2)), had = new Map<string, Drink | null>();
			play(sim, team, 460, () => { for (const a of sim.actors.values()) { fun.add(a.fun); if (a.drink && a.drink !== had.get(a.id)) got.set(a.drink, (got.get(a.drink) ?? 0) + 1); had.set(a.id, a.drink); } }, hour);
		}
		const all = [...got.values()].reduce((n, v) => n + v, 0);
		return { part: (got.get("coffee") ?? 0) / all, kinds: got.size, fun };
	};
	const day = cups(9), night = cups(22);
	assert.ok(day.kinds >= 5 && night.kinds >= 4);
	for (const f of ["drink", "chat", "chess", "pet", "feed", "bench", "hammock", "sofa", "window", "desk"]) assert.ok(day.fun.has(f), `không ai chơi ${f}`);
	assert.ok(night.part < day.part * 0.5, `cà phê sáng ${day.part.toFixed(2)}, khuya ${night.part.toFixed(2)}`);
});

test("bớt chuyển động: đang chơi dở cũng về bàn, không ai đi chơi nữa", () => {
	const sim = new Sim(rng(5)), team = Array.from({ length: 5 }, (_, i) => person(i, "idle", 2));
	play(sim, team, 60);
	assert.ok([...sim.actors.values()].some(a => a.spot?.kind !== "desk"));
	sim.hush(true);
	play(sim, team, 40);
	play(sim, team, 120, () => { for (const a of sim.actors.values()) assert.equal(a.spot?.kind, "desk"); });
});

test("chơi với vật nuôi: một con một người, đủ trò, chơi xong thì nhả và nhớ người; sếp gọi thì mèo tới", () => {
	const team = Array.from({ length: 6 }, (_, i) => person(i, "idle", 2)), games = new Set<string>();
	let sim!: Sim;
	// Trò nào là tuỳ hứng, nên gom ba buổi: đổi đồ đạc trong phòng không làm bài này đỏ oan.
	for (const seed of [4, 5, 6, 7, 8, 9]) {
		sim = new Sim(rng(seed));
		for (const [id, kind, x, z] of [["dog", "dog", 14, 6.5], ["turtle", "turtle", 5, 5.5]] as const) sim.pets.set(id, newPet(id, kind, { x, z, ready: true }));
		play(sim, team, 450, () => {
			for (const p of sim.pets.values()) {
				if (p.on) games.add(`${p.kind}:${p.game}`);
				if (p.petter) { assert.equal(sim.actors.get(p.petter)?.pet, p); if (p.on) assert.ok(Math.hypot(sim.actors.get(p.petter)!.x - p.x, sim.actors.get(p.petter)!.z - p.z) < 9); } else assert.ok(!p.on && !p.game);
			}
			for (const a of sim.actors.values()) if (a.pet) assert.equal(a.pet.petter, a.id);
		});
	}
	for (const g of ["cat:pet", "cat:feed", "dog:pet", "dog:feed", "dog:fetch", "turtle:pet", "turtle:feed"]) assert.ok(games.has(g), `thiếu ${g}: ${[...games]}`);
	assert.ok([...sim.pets.values()].some(p => Object.keys(p.fond).length > 0));
	for (const w of team) w.action = "write";
	play(sim, team, 20);
	assert.ok([...sim.pets.values()].every(p => !p.petter), "bận việc thì nhả con vật");
	sim.call("cat");
	let near = Infinity;
	play(sim, team, 25, () => { near = Math.min(near, Math.hypot(sim.cat.x - 11.4, sim.cat.z - 7)); });
	assert.ok(near < 1.5, `gọi thì mèo ra giữa phòng, mới tới cách ${near.toFixed(1)}`);
});

test("võng: ngồi ghé vào rồi mới nằm, xoay chân xuống rồi mới đứng, không trượt ngang", () => {
	for (const pose of ["hammock", "lounge"] as const) {
		const sim = new Sim(rng(2)), w = person(0, "idle", 1);
		sim.update([w], 0);
		const a = sim.actors.get("w0")!, spot = sim.layout.spots.get("hammock")!;
		Object.assign(a, { x: spot.from!.x, z: spot.from!.z, y: 0, mode: "walk", spot, path: [], plan: { spot: "hammock", pose, until: 12 } });
		let lay = 0, side = 0;
		for (let k = 0; k < 20 * 16 && a.spot?.kind === "hammock"; k++) {
			sim.tick(0.05);
			lay = Math.max(lay, sim.sling.along);
			if (a.mode === "sitting" || a.mode === "rising") { assert.ok(sim.sling.along < 0.1, `${pose}: lên xuống võng lúc còn nằm dọc`); side = Math.max(side, Math.abs(a.x - HAMMOCK.x)); }
		}
		assert.ok(pose === "hammock" ? lay > 0.95 : lay < 0.01);
		assert.ok(side < 0.02);
		assert.ok(a.y === 0 && a.spot?.kind !== "hammock", `${pose}: đứng dậy được`);
	}
});
