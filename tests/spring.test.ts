// Lò xo của người và mèo: không nổ ở bất kỳ tốc độ khung hình nào.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3, type SkinnedMesh } from "three";
import { makeCat } from "../src/scene/cat.ts";
import { HAIRS, lookKey, makePerson, OUTFITS, pickLook, rollLook } from "../src/scene/person.ts";
import { Spring, Swivel } from "../src/scene/spring.ts";
import { HAMMOCK } from "../src/sim/layout.ts";
import { newActor, Sim, SMALL } from "../src/sim/sim.ts";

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
	sim.update([{ id: "a", pid: 1, title: "", cwd: "", project: "x", action: "write", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "" }], 0);
	const a = sim.actors.get("a")!;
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

test("12 nhân viên và 24 thực tập sinh: không cặp nào trùng tóc lẫn áo, cùng mã thì cùng dáng", () => {
	assert.ok(HAIRS.length >= 24 && OUTFITS.length >= 10);
	for (let run = 0; run < 40; run++) {
		const taken = new Set<string>(), pairs = new Set<string>(), hairs = new Set<string>();
		for (let i = 0; i < 36; i++) {
			const seed = Math.imul(run * 37 + i, 2654435761) >>> 0, look = pickLook(seed, taken);
			assert.deepEqual(rollLook(look.seed), look);
			taken.add(lookKey(look)); pairs.add(`${look.hair}/${look.outfit}`); hairs.add(look.hair);
		}
		assert.equal(pairs.size, 36);
		assert.ok(hairs.size >= HAIRS.length - 2, `chỉ ${hairs.size} kiểu tóc`);
	}
	// Hai thực tập sinh cùng một hạt giống vẫn phải khác nhau.
	const one = pickLook(5, new Set()), two = pickLook(5, new Set([lookKey(one)]));
	assert.notEqual(one.hair, two.hair);
});

test("mỗi người không quá 4.000 tam giác, thực tập sinh bằng 80%", () => {
	assert.equal(SMALL, 0.8);
	for (let i = 0; i < 300; i++) {
		const p = makePerson(i * 7919, i % 2 === 0, "#4f9d9a"), g = (p.root.children[0] as SkinnedMesh).geometry;
		assert.ok(g.index!.count / 3 <= 4000, `${lookKey(p.look)}: ${g.index!.count / 3}`);
		p.dispose();
	}
});

test("nằm võng: lưng và hông không lọt xuống dưới vải quá 3 cm, cũng không hở quá 3 cm", () => {
	const v = new Vector3(), out = [0, 0, 0], one = (x: number) => Math.min(1, Math.max(-1, x));
	for (const pose of ["hammock", "lounge"] as const) for (let i = 0; i < 24; i++) {
		const small = i % 2 === 1, p = makePerson((i + 1) * 7919, small, "#4f9d9a"), sling = pose === "hammock" ? { along: 1, across: 0, leg: 0 } : { along: 0, across: 1, leg: 0 };
		const spot = { id: "hammock", kind: "hammock" as const, x: HAMMOCK.x, z: HAMMOCK.z, yaw: Math.PI / 2, seat: HAMMOCK.low };
		const a = newActor("a", { role: small ? "intern" : "worker", x: spot.x, z: spot.z, y: HAMMOCK.low, yaw: pose === "hammock" ? spot.yaw : 0, pose, slide: 1, spot, sling });
		for (let k = 0; k < 90; k++) p.update(a, k / 30, 1 / 30);
		p.root.updateMatrixWorld(true);
		const m = p.root.children[0] as SkinnedMesh, g = m.geometry, swing = -HAMMOCK.sway(89 / 30, sling);
		m.skeleton.update();
		let deep = -9;
		for (let n = 0; n < g.attributes.position.count; n++) {
			if (g.attributes.skinIndex.getX(n) > 1) continue;
			m.applyBoneTransform(n, v.fromBufferAttribute(g.attributes.position, n)).applyMatrix4(m.matrixWorld).sub({ x: HAMMOCK.x, y: HAMMOCK.top, z: HAMMOCK.z } as Vector3).applyAxisAngle(new Vector3(1, 0, 0), swing);
			const u = one(v.x / HAMMOCK.half);
			HAMMOCK.surface(u, v.z < 0 ? -1 : 1, sling, out);
			if (Math.abs(v.z) > Math.abs(out[2])) continue;
			HAMMOCK.surface(u, one(v.z / Math.abs(out[2])), sling, out);
			deep = Math.max(deep, out[1] - v.y);
		}
		assert.ok(deep < 0.032 && deep > -0.03, `${pose} ${lookKey(p.look)} ${small ? "nhỏ" : "lớn"}: ${deep.toFixed(3)}`);
		p.dispose();
	}
});
