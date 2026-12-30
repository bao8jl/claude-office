// Ghế xoay: đi theo người ngồi, không văng ra ngoài chỗ của nó, đứng yên thì thôi ghi ma trận.
import assert from "node:assert/strict";
import { test } from "node:test";
import type * as THREE from "three";
import { makeChairs } from "../src/scene/chairs.ts";
import { deskPos } from "../src/sim/layout.ts";
import { Sim } from "../src/sim/sim.ts";
import type { Action, Worker } from "../src/types.ts";

test("ghế kéo ra khi đứng lên, về chỗ khi ngồi, rồi nằm yên", () => {
	const w: Worker = { id: "a", pid: 1, title: "", cwd: "", project: "X", action: "write", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], rscode: true };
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
