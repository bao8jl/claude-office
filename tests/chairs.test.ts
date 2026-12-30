// Ghế xoay: đi theo người ngồi, không văng ra ngoài chỗ của nó, đứng yên thì thôi ghi ma trận.
import assert from "node:assert/strict";
import { test } from "node:test";
import type * as THREE from "three";
import { makeChairs } from "../src/scene/chairs.ts";
import { deskPos } from "../src/sim/layout.ts";
import { makePerson } from "../src/scene/person.ts";
import { wrap } from "../src/scene/spring.ts";
import { Sim } from "../src/sim/sim.ts";
import type { Action, Worker } from "../src/types.ts";

test("ghế kéo ra khi đứng lên, về chỗ khi ngồi, rồi nằm yên", () => {
	const w: Worker = { id: "a", pid: 1, title: "", cwd: "", project: "X", action: "write", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "" };
	const sim = new Sim(() => 0.5), chairs = makeChairs(), top = chairs.root.children[1] as THREE.InstancedMesh;
	const run = (s: number, action: Action, dt: number) => {
		w.action = action; sim.update([w], 0);
		for (let t = 0; t < s; t += dt) {
			sim.tick(dt); chairs.update(sim, dt);
			assert.ok(z() > -1.05 && z() < -0.4, `ghế văng tới ${z()}`);
		}
	};
	sim.update([w], 0);
	const cell = sim.seats.of("a")!, z = () => top.instanceMatrix.array[cell * 16 + 14] - deskPos(cell).z;
	chairs.rows(1); chairs.update(sim, 0.03);
	for (const dt of [1 / 30, 0.2]) {
		run(10, "write", dt);
		assert.ok(Math.abs(z() + 0.68) < 0.02, `ngồi: ${z()}`);
		const still = top.instanceMatrix.version;
		run(3, "write", dt);
		assert.equal(top.instanceMatrix.version, still, "đứng yên mà vẫn ghi");
		run(10, "wait", dt);
		assert.ok(z() < -0.8, `đứng lên: ${z()}`);
	}
});

test("ghế không xoay loạn: quay cùng người, không quá nửa vòng cho một lần ngồi, luôn về yên", () => {
	const JOBS: Action[] = ["write", "read", "wait", "command", "idle", "think", "wait", "error", "write", "delegate"];
	for (const dt of [0.03, 0.2]) for (const seed of [1, 2, 3]) {
		const w: Worker = { id: "a", pid: 1, title: "", cwd: "", project: "X", action: "write", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "" };
		let n = seed;
		const sim = new Sim(() => (n = (n * 16807) % 2147483647) / 2147483647), chairs = makeChairs(), top = chairs.root.children[1] as THREE.InstancedMesh, body = makePerson(3, false);
		sim.update([w], 0); chairs.rows(1);
		const a = sim.actors.get("a")!, cell = sim.seats.of("a")!, angle = () => Math.atan2(top.instanceMatrix.array[cell * 16 + 8], top.instanceMatrix.array[cell * 16]);
		let t = 0, last = 0, turned = 0, was = "", seated = 0;
		const frame = (gap: number) => {
			// Như main.ts: bộ não chạy từng bước 0,1 giây, phần vẽ chỉ nhận một bước.
			for (let left = Math.min(gap, 25); left > 1e-9; left -= 0.1) sim.tick(Math.min(0.1, left));
			t += gap;
			const d = Math.min(gap, 0.1);
			chairs.update(sim, d); body.update(a, t, d);
			const step = wrap(angle() - last);
			last = angle();
			assert.ok(Math.abs(step) <= 5.5 * d + 1e-6, `quay ${(step / d).toFixed(1)} rad/giây ở giây ${t.toFixed(1)}`);
			turned = a.mode === was ? turned + Math.abs(step) : Math.abs(step);
			was = a.mode;
			assert.ok(turned < Math.PI * 1.1 || a.mode === "at", `một lượt ${a.mode} quay ${turned.toFixed(1)} rad`);
			seated = a.mode === "at" && a.spot?.kind === "desk" ? seated + d : 0;
			if (seated > 1.5) assert.ok(Math.abs(wrap(angle() - body.root.rotation.y)) < 0.05, `ghế lệch người ${wrap(angle() - body.root.rotation.y).toFixed(2)} ở giây ${t.toFixed(1)}`);
		};
		chairs.update(sim, dt); last = angle();
		for (let k = 0; k < 240; k++) {
			w.action = JOBS[Math.floor(sim.rand() * JOBS.length)];
			sim.update([w], 0);
			if (k % 9 === 4) sim.hear("a");
			if (k % 17 === 16) frame(25);
			for (let s = 0; s < 2 + (k % 5) * 3; s += dt) frame(dt);
		}
		w.action = "write"; sim.update([w], 0);
		for (let s = 0; s < 30; s += dt) frame(dt);
		const still = top.instanceMatrix.version;
		for (let s = 0; s < 3; s += dt) frame(dt);
		assert.ok(Math.abs(angle()) < 0.02, `không về thẳng: ${angle()}`);
		assert.equal(top.instanceMatrix.version, still, "ngồi yên mà ghế vẫn nhúc nhích");
	}
});
