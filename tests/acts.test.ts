// Động tác của người: mỗi việc một dáng riêng, chuyển qua lại không giật, tay không xuyên bàn hay đầu.
// DO=1 thì in ra số đo.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3, type SkinnedMesh } from "three";
import { makePerson } from "../src/scene/person.ts";
import { ARM_L, ARM_R, HEAD_Y, LOWER, SKULL } from "../src/scene/person-look.ts";
import { newActor, Sim, SMALL, type Actor, type Pose } from "../src/sim/sim.ts";
import type { Action, Worker } from "../src/types.ts";

const DT = 1 / 30, DESK = 0.82;
const body = (seed: number, small = false) => {
	const p = makePerson(seed * 7919, small, "#4f9d9a"), bones = (p.root.children[0] as SkinnedMesh).skeleton.bones;
	const at = (i: number, y: number) => new Vector3(0, y, 0).multiply(bones[i].scale).applyQuaternion(bones[i].quaternion).add(bones[i].position);
	/** Hai bàn tay và tâm đầu, theo cỡ người lớn. */
	return { p, bones, shape: () => [at(ARM_L + 1, -LOWER), at(ARM_R + 1, -LOWER), at(SKULL, HEAD_Y)] };
};
const JOBS: (Action | "done" | "leave")[] = ["think", "read", "write", "command", "web", "delegate", "wait", "error", "unknown", "done", "leave"];
/** Chạy bộ não thật tới khi việc `job` đang được diễn, rồi ghi lại 16 giây đầu của nó. */
function film(job: Action | "done" | "leave", seed: number) {
	const w = { id: "a", project: "X", action: job === "done" || job === "leave" ? "write" : job, interns: [], idleSince: 0 } as unknown as Worker;
	const sim = new Sim(() => 0.4), { p, shape } = body(seed), out: Vector3[][] = [];
	sim.update([w], 0);
	const a = sim.actors.get("a")!;
	for (let t = 0; t < 26 && out.length < 480; t += DT) {
		if (t > 3) { if (job === "done") w.action = "idle"; sim.update(job === "leave" ? [] : [w], 0); }
		sim.tick(DT); p.update(a, t, DT);
		if (a.shown === job && a.mode === "at" && a.pose !== "shelf") out.push(shape());
	}
	p.dispose();
	return out;
}
const apart = (a: Vector3[], b: Vector3[]) => Math.hypot(...a.map((v, i) => v.distanceTo(b[i])));
/** Trung bình một dáng bất kỳ của việc này cách dáng giống nó nhất ở việc kia bao xa. */
const differ = (a: Vector3[][], b: Vector3[][]) => { let n = 0, s = 0; for (let i = 0; i < a.length; i += 6) { let near = 9; for (const o of b) near = Math.min(near, apart(a[i], o)); s += near; n++; } return s / n; };

test("mỗi việc một dáng riêng, nhìn là phân biệt được", () => {
	for (const seed of [3, 8, 5]) {
		const films = JOBS.map(j => film(j, seed));
		JOBS.forEach((a, i) => JOBS.forEach((b, j) => {
			assert.ok(films[i].length > 30, `${a} không diễn`);
			if (i === j) return;
			const d = Math.max(differ(films[i], films[j]), differ(films[j], films[i]));
			if (process.env.DO) console.log(seed, a, b, d.toFixed(3));
			assert.ok(d > 0.12, `người ${seed}: ${a} giống ${b} (${d.toFixed(3)})`);
		}));
	}
});

const SEATED: Pose[] = ["think", "flip", "type", "watch", "globe", "phone", "panic", "puzzled", "stretch", "rest", "drink", "pack", "sleep"];
const seated = (small: boolean, o: Partial<Actor> = {}) => newActor("a", { role: small ? "intern" : "worker", pose: "rest", y: 0.44, slide: 1, spot: { id: "desk0", kind: "desk", x: 0, z: 0, yaw: 0, seat: 0.44 }, drink: "tea", ...o });

test("hai người ngồi cạnh cùng một việc thì không cử động y hệt nhau", () => {
	for (const pose of ["think", "flip", "type", "watch", "globe", "phone", "panic", "puzzled"] as Pose[]) {
		const a = seated(false, { pose }), one = body(3), two = body(5);
		let s = 0;
		for (let i = 0; i < 600; i++) { one.p.update(a, i * DT, DT); two.p.update(a, i * DT, DT); s += apart(one.shape(), two.shape()); }
		assert.ok(s / 600 > 0.08, `${pose}: ${(s / 600).toFixed(3)}`);
	}
});

test("chuyển động tác nào sang động tác nào cũng không giật, tay ở trên bàn và ngoài đầu", () => {
	/** Khoảng hở nhỏ nhất của từng động tác: lúc đã yên phải hở, lúc đang chuyển được sượt vài phân. */
	const gaps: Record<string, number> = {}, gap = (n: string, still: boolean, v: number) => { const k = (still ? "yên " : "qua ") + n; gaps[k] = Math.min(gaps[k] ?? 9, v); };
	let most = 0, turn = 0, who = "";
	for (const [seed, small] of [[3, false], [6, true]] as [number, boolean][]) {
		const { p, bones, shape } = body(seed, small), a = seated(small), k = p.root.scale.x;
		let t = 0, was = shape().map(v => v.clone()), quats = bones.map(b => b.quaternion.clone());
		const run = (s: number, name: string) => {
			for (const end = t + s; t < end; t += DT) {
				p.update(a, t, DT);
				const now = shape();
				if (t > 0.2) {
					now.forEach((v, i) => { const d = v.distanceTo(was[i]); if (d > most) { most = d; who = name; } });
					for (const i of [0, 1, 2, ARM_L, ARM_L + 1, ARM_R, ARM_R + 1]) { const d = bones[i].quaternion.angleTo(quats[i]); if (d > turn) { turn = d; who += ` ${name} khớp ${i}`; } }
					for (const v of now.slice(0, 2)) {
						if (v.z * k > 0.4) gap(`${name} tay trên bàn`, end - t < 0.4, v.y * k - DESK);
						gap(`${name} tay ngoài đầu`, false, v.distanceTo(now[2]) - 0.36);
					}
					if (now[2].z * k > 0.1) gap(`${name} đầu trên bàn`, end - t < 0.4, (now[2].y - 0.36) * k - DESK);
				}
				was = now; quats = bones.map(b => b.quaternion.clone());
			}
		};
		run(1, "ngồi");
		for (const from of SEATED) for (const to of SEATED) {
			if (from === to) continue;
			a.pose = from; run(1.1, `${from}`); a.pose = to; run(1.2, `${from}>${to}`);
		}
		p.dispose();
	}
	const worst = Object.entries(gaps).sort((a, b) => a[1] - b[1]);
	if (process.env.DO) console.log(most, turn, who, worst.slice(0, 12), worst.filter(e => e[0].startsWith("yên")).slice(0, 5));
	for (const [n, v] of worst) assert.ok(v > (n.startsWith("yên") ? -0.01 : -0.06), `${n}: lấn ${(-v).toFixed(3)}`);
	assert.ok(most < 0.28, `một khung hình nhảy ${most.toFixed(3)}: ${who}`);
	assert.ok(turn < 0.7, `một khung hình xoay ${turn.toFixed(2)}: ${who}`);
});

test("lỗi được gỡ thì thở phào rồi mới làm tiếp; thực tập sinh bằng 80%", () => {
	const { p, shape } = body(3), a = seated(false, { pose: "panic", shown: "error" });
	let t = 0, high = 0;
	for (; t < 4; t += DT) p.update(a, t, DT);
	Object.assign(a, { pose: "type", shown: "write" });
	for (const end = t + 1.6; t < end; t += DT) { p.update(a, t, DT); high = Math.max(high, shape()[1].y - shape()[2].y); }
	assert.ok(high > 0, "tay phải đưa lên trán");
	assert.equal(SMALL, 0.8);
	assert.ok(Math.abs(makePerson(7, true).root.scale.x / makePerson(7).root.scale.x - 0.8) < 1e-9);
});

test("lướt web thì tay phải nằm trên con chuột, cả người lớn lẫn thực tập sinh", () => {
	const mouse = { x: -0.47, z: 0.56 }; // furniture-desk.ts, tính từ chỗ ngồi
	for (const small of [false, true]) for (const seed of [3, 6, 11]) {
		const { p, shape } = body(seed, small), a = seated(small, { pose: "globe", drink: null }), k = p.root.scale.x;
		for (let t = 0; t < 40; t += DT) {
			p.update(a, t, DT);
			const h = shape()[1];
			if (t > 2) assert.ok(Math.hypot(h.x * k - mouse.x, h.z * k - mouse.z) < 0.1 && h.y * k < DESK + 0.13, `${small} ${seed}: giây ${t.toFixed(1)} tay ở ${h.multiplyScalar(k).toArray().map(v => v.toFixed(2))}`);
		}
		p.dispose();
	}
});
