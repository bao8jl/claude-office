import assert from "node:assert/strict";
import { test } from "node:test";
import { DOCK, Guests, chance, JOBS, TOY } from "../src/sim/guests.ts";
import { DOG_BOWL, Sim, type Pet } from "../src/sim/sim.ts";
import type { Action, Worker } from "../src/types.ts";

const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const worker = (i: number, action: Action): Worker => ({ id: `w${i}`, pid: i, title: "", cwd: "", project: `p${i >> 1}`, action, sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "" });
const WORK: Action[] = ["idle", "write", "read", "idle", "think", "command", "idle", "wait"];

/** Cho cả nhà sống `minutes` phút, soát từng nhịp; trả về số liệu để soi. */
function live(hour: number, staff: number, seed: number, dt = 0.05, minutes = 20) {
	const sim = new Sim(seeded(seed)), g = new Guests(seeded(seed + 5)), jobs = Array.from({ length: staff }, (_, i) => worker(i, "idle"));
	const seen = new Set<string>(), poses = new Set<string>(), o = { visits: 0, exits: 0, longest: 0, touch: 0, ticks: 0, blocked: 0, birds: 0, robot: 0, still: 0, dogMoved: 0, seen, poses };
	let was = new Set<string>(), dx = g.dog.x, dz = g.dog.z;
	const last = new Map<string, [number, number, string, number]>();
	sim.update(jobs, 0, hour);
	for (let t = 0, n = 0; t < minutes * 60; t += dt, n++) {
		if (n % Math.round(1 / dt) === 0) {
			for (const [i, w] of jobs.entries()) if (n % (Math.round(1 / dt) * (17 + i * 7)) === 0) { w.action = WORK[(n + i * 3) % 8]; if (w.action === "idle") w.idleSince = t * 1000; }
			// Thỉnh thoảng một người về, người khác tới, để phòng dài ra thu lại.
			const here = jobs.filter((_, i) => i < 2 || Math.floor(t / 200 + i) % 4 !== 0);
			sim.update(here, t * 1000, hour);
		}
		sim.tick(dt); sim.events.length = 0;
		g.tick(sim, hour, dt);
		const on = new Set<string>();
		for (const v of g.guests) if (v.on) {
			const a = v.a;
			on.add(v.job); seen.add(v.job); poses.add(a.pose);
			o.longest = Math.max(o.longest, v.age);
			assert.ok(chance(v.job, hour) > 0, `${v.job} tới sai giờ ${hour}`);
			assert.ok(Number.isFinite(a.x + a.z + a.yaw), "vị trí hỏng");
			if (!a.trip && a.y === 0 && a.mode !== "sitting" && a.mode !== "rising") assert.ok(sim.nav.ok(a.x, a.z), `${v.job} xuyên đồ ở ${a.x.toFixed(2)}, ${a.z.toFixed(2)} (${v.act})`);
			for (const s of sim.actors.values()) {
				if (s.trip) continue;
				if (s.y > 0.1 || a.y > 0.1) { assert.ok(!(s.y > 0.1 && a.y > 0.1 && s.spot?.id === a.spot?.id), "ngồi chung ghế"); continue; }
				o.ticks++;
				if (Math.hypot(s.x - a.x, s.z - a.z) < 0.4) o.touch++;
			}
			// Đang đi mà đứng một chỗ quá lâu là kẹt.
			const k = last.get(v.job), p = `${v.act}${a.mode}`;
			if (!k || Math.hypot(a.x - k[0], a.z - k[1]) > 0.25 || p !== k[2]) last.set(v.job, [a.x, a.z, p, t]);
			else if (a.mode === "walk") o.still = Math.max(o.still, t - k[3]);
		} else last.delete(v.job);
		assert.ok(on.size <= 2, "quá hai khách một lúc");
		for (const j of on) if (!was.has(j)) o.visits++;
		for (const j of was) if (!on.has(j)) o.exits++;
		was = on;
		for (const [name, b] of [["chó", g.dog], ["rùa", g.turtle], ["robot", g.robot]] as const) assert.ok(sim.nav.ok(b.x, b.z), `${name} xuyên đồ ở ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`);
		o.dogMoved += Math.hypot(g.dog.x - dx, g.dog.z - dz); dx = g.dog.x; dz = g.dog.z;
		for (const s of sim.actors.values()) if (s.y < 0.1 && Math.hypot(s.x - g.dog.x, s.z - g.dog.z) < 0.3) o.blocked++;
		if (g.birds.some(b => b.mode !== "away")) o.birds++;
		if (g.robot.on) o.robot++;
	}
	// Đóng cửa: không ai vào nữa, người đang ở trong phải ra hết.
	g.next = Infinity;
	for (let t = 0; t < 520 && g.guests.some(v => v.on); t += dt) { sim.tick(dt); g.tick(sim, hour, dt); }
	assert.ok(g.guests.every(v => !v.on), "còn khách không chịu ra");
	return o;
}

for (const hour of [7, 12, 15, 21, 2]) for (const staff of [0, 5, 12]) test(`20 phút lúc ${hour} giờ, ${staff} nhân viên`, () => {
	const o = live(hour, staff, hour * 31 + staff + 1);
	if (process.env.SO) console.log(hour, staff, JSON.stringify({ ...o, seen: [...o.seen], poses: [...o.poses] }));
	if (JOBS.some(j => chance(j, hour) > 0) && (staff || chance("cleaner", hour) + chance("guard", hour) > 0)) assert.ok(o.visits >= 2, `chỉ có ${o.visits} lượt khách`);
	assert.ok(o.longest < 460, `ở lại ${o.longest.toFixed(0)} giây`);
	assert.ok(o.still < 8, `đứng kẹt ${o.still.toFixed(1)} giây`);
	assert.ok(o.touch <= o.ticks * 0.01, `đụng nhân viên ${o.touch}/${o.ticks} nhịp`);
	assert.equal(o.birds > 0, hour > 5.75 && hour < 18, "chim chỉ có ban ngày");
	// Đêm vắng người thì chó ngủ yên trong ổ: bác bảo vệ chỉ đi ngoài sân.
	if (staff || hour < 20 && hour > 6) assert.ok(o.dogMoved > (hour === 2 || !staff ? 1 : 40), `chó chỉ đi ${o.dogMoved.toFixed(0)} đơn vị`);
	if (!staff && hour === 12) assert.ok(o.robot > 0, "nhà vắng mà robot không chạy");
});
test("máy chậm 5 hình mỗi giây vẫn chạy đúng", () => {
	const o = live(9, 8, 77, 0.2);
	assert.ok(o.visits >= 2 && o.still < 8);
	live(18, 12, 5, 0.2); live(10, 5, 9, 0.03, 6);
});
test("khách nhường ghế khi nhân viên muốn ngồi", () => {
	const sim = new Sim(seeded(3)), g = new Guests(seeded(4)), c = g.guests.find(v => v.job === "visitor")!;
	sim.update([worker(0, "write")], 0);
	g.tick(sim, 10, 0.05); g.next = Infinity;
	assert.ok(g.arrive(c));
	for (let t = 0; t < 60 && c.a.y < 0.4; t += 0.05) { sim.tick(0.05); g.tick(sim, 10, 0.05); }
	assert.equal(c.act, "sit");
	const id = c.a.spot!.id, w = sim.actors.get("w0")!;
	w.plan = { spot: id, pose: "sofa", until: Infinity };
	for (let t = 0; t < 1.2; t += 0.05) g.tick(sim, 10, 0.05);
	assert.notEqual(c.a.spot?.id, id);
	assert.equal(c.a.y, 0);
});
test("robot về chân sạc khi có người", () => {
	const sim = new Sim(seeded(3)), g = new Guests(seeded(8));
	g.next = Infinity;
	for (let t = 0; t < 90; t += 0.05) { sim.tick(0.05); g.tick(sim, 13, 0.05); }
	assert.ok(g.robot.on);
	sim.update([worker(0, "write")], 0);
	for (let t = 0; t < 90 && g.robot.on; t += 0.05) { sim.tick(0.05); g.tick(sim, 13, 0.05); }
	assert.ok(!g.robot.on && Math.hypot(g.robot.x - DOCK.x, g.robot.z - DOCK.z) < 0.1);
});

/** Cho một nhân viên rảnh chơi `game` với con vật; `each` chạy mỗi nhịp, trả về khi chơi xong và con vật được tự do. */
function game(id: "dog" | "turtle", what: NonNullable<Pet["game"]>, seed: number, each: (sim: Sim, g: Guests, p: Pet) => void, dt = 0.05) {
	const sim = new Sim(seeded(seed)), g = new Guests(seeded(seed + 1));
	g.next = Infinity;
	sim.update([worker(0, "idle")], 0, 10);
	const step = () => { sim.tick(dt); sim.events.length = 0; g.tick(sim, 10, dt); };
	const a = sim.actors.get("w0")!, p = () => sim.pets.get(id)!;
	for (let t = 0; t < 400 && !(t > 12 && a.mode === "at" && !a.pet && a.shown === "idle" && p().ready && !p().petter && !g.dog.game); t += dt) step();
	Object.assign(p(), { petter: a.id, game: what, on: false, since: sim.t });
	a.pet = p(); a.plan = { spot: `pet:${id}`, pose: "pet", until: sim.t + 60 };
	for (let t = 0; t < 120 && p().petter; t += dt) { step(); each(sim, g, p()); assert.ok(sim.nav.ok(g.dog.x, g.dog.z)); }
	assert.equal(p().petter, null, "chơi mãi không xong");
	assert.ok(p().fond[a.id] >= 1, "không nhớ người đã chơi");
	for (let t = 0; t < 40 && g.dog.game; t += dt) step();
	assert.equal(g.dog.game, null, "chó còn kẹt trong trò chơi");
	return { sim, g };
}
test("vuốt ve chó: ngồi yên, vẫy đuôi, quay mặt về người", () => {
	let best = 0;
	game("dog", "pet", 11, (sim, g, p) => {
		if (!p.on || sim.t - p.since < 3) return;
		const a = sim.actors.get("w0")!, d = g.dog, off = Math.atan2(a.x - d.x, a.z - d.z) - d.yaw;
		assert.equal(d.pose, "sit"); assert.ok(Math.cos(off) > 0.95); best = Math.max(best, d.love * d.wag);
	});
	assert.ok(best > 0.9);
});
test("cho chó ăn: tới bát, ăn hết hạt, không đè lên người", () => {
	let ate = 0, near = 9;
	const { g } = game("dog", "feed", 12, (sim, g, p) => {
		if (g.dog.pose !== "eat") return;
		ate += 0.05; near = Math.min(near, Math.hypot(sim.actors.get("w0")!.x - g.dog.x, sim.actors.get("w0")!.z - g.dog.z));
		assert.ok(p.on && Math.hypot(DOG_BOWL.x - g.dog.x, DOG_BOWL.z - g.dog.z) < 0.8);
	});
	assert.ok(ate > 5 && g.food === 0, `ăn ${ate.toFixed(1)} giây`);
	assert.ok(near > 0.55, `người và chó cách nhau ${near.toFixed(2)}`);
});
for (const dt of [0.05, 0.2]) test(`ném bóng nhịp ${dt}: bóng bay đúng lúc rời tay, chó mang về, xong thì cất`, () => {
	let throws = 0, back = 0, was = "home", high = 0;
	const { g } = game("dog", "fetch", 13, (sim, g, p) => {
		const b = g.ball;
		if (was === "hand" && b.at === "loose") { throws++; assert.ok(Math.abs(sim.t - p.cue) <= dt + 1e-6 && p.aim); }
		if (was === "mouth" && b.at === "loose" && p.petter) back++;
		if (b.at === "loose") high = Math.max(high, b.y);
		assert.ok(b.x > 0 && b.x < 23 && b.z > 0 && b.y >= 0, "bóng lọt ra ngoài");
		was = b.at;
	}, dt);
	if (process.env.SO) console.log("ném", throws, "mang về", back, "cao", high);
	assert.ok(throws >= 2 && back >= 1, `ném ${throws}, mang về ${back}`);
	assert.ok(g.ball.at === "home" && Math.hypot(g.ball.x - TOY.x, g.ball.z - TOY.z) < 0.01);
});
test("rùa: không rụt cổ trước người chơi cùng, ăn hết lá", () => {
	let leaf = 0, hid = 0;
	game("turtle", "pet", 14, (sim, g, p) => { if (p.on && sim.t - p.since > 2) hid = Math.max(hid, g.turtle.hide); });
	game("turtle", "feed", 15, (_s, g) => { leaf = Math.max(leaf, g.turtle.leaf); });
	assert.ok(leaf > 0.9 && hid < 0.1, `lá ${leaf}, rụt ${hid}`);
});
test("sếp gọi chó thì nó chạy ra giữa phòng rồi ngồi", () => {
	const sim = new Sim(seeded(3)), g = new Guests(seeded(4));
	g.next = Infinity; sim.update([], 0, 23);
	let sat = false;
	for (let t = 0; t < 20; t += 0.05) { sim.tick(0.05); g.tick(sim, 23, 0.05); if (t > 1 && !g.dog.heard) sim.call("dog"); sat ||= g.dog.pose === "sit" && Math.hypot(g.dog.x - 11.5, g.dog.z - 7) < 0.5; }
	assert.ok(sat);
});
