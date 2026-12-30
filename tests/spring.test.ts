// Lò xo của người và mèo: không nổ ở bất kỳ tốc độ khung hình nào.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { SkinnedMesh } from "three";
import { makeCat } from "../src/scene/cat.ts";
import { makePerson } from "../src/scene/person.ts";
import { Spring, Swivel } from "../src/scene/spring.ts";
import { Sim } from "../src/sim/sim.ts";

test("lò xo không vọt xa, tới đích ở mọi bước thời gian", () => {
	for (const dt of [0, 0.001, 0.033, 0.2, 1, 30]) for (const z of [0.2, 0.45, 1]) {
		const s = new Spring();
		let most = 0;
		for (let i = 0; i < 300; i++) most = Math.max(most, Math.abs(s.to(1, 14, z, dt)));
		assert.ok(most < 2 && (dt < 0.01 || Math.abs(s.x - 1) < 1e-3), `bước ${dt}, cản ${z}`);
	}
});

test("30 và 5 hình/giây ra cùng một chuyển động; góc quay đường ngắn", () => {
	const a = new Spring(), b = new Spring(), w = new Swivel();
	for (let i = 0; i < 30; i++) a.to(1, 9, 0.3, 1 / 30);
	for (let i = 0; i < 5; i++) b.to(1, 9, 0.3, 0.2);
	assert.ok(Math.abs(a.x - b.x) < 1e-6);
	w.set(3);
	for (let i = 0; i < 99; i++) w.to(-3, 9, 1, 0.05);
	assert.ok(Math.abs(w.x - (2 * Math.PI - 3)) < 1e-3);
});

test("người và mèo không văng xương khi nhảy chỗ hay khựng khung hình", () => {
	const sim = new Sim(() => 0.3), cat = makeCat();
	sim.update([{ id: "a", pid: 1, title: "", cwd: "", project: "x", action: "write", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], rscode: true }], 0);
	const a = sim.actors.get("a")!;
	// Các hạt giống này gồm đủ nón lá, áo dài, bà ba, khăn rằn, đuôi tóc.
	for (const seed of [3, 7, 9, 18, 36]) {
		const p = makePerson(seed, false), bones = (p.root.children[0] as SkinnedMesh).skeleton.bones;
		for (let i = 0; i < 3000; i++) {
			const dt = [0.033, 0, 0.1, 0.2, 0.001][i % 5], jump = i % 701 === 700 ? 6 : 0;
			sim.tick(dt);
			a.x += jump; p.update(a, i, dt); a.x -= jump;
			cat.update(sim.cat, i, dt);
			for (const b of bones) assert.ok(b.position.length() < 3 && Number.isFinite(b.quaternion.w + b.scale.y), `seed ${seed}, khung ${i}`);
		}
	}
});
