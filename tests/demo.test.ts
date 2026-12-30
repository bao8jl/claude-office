import assert from "node:assert/strict";
import { test } from "node:test";
import { makeDemo } from "../src/demo.ts";

test("5 người: đủ mọi trạng thái, có người về và người tới trong 3 phút", () => {
	for (let run = 0; run < 30; run++) {
		const demo = makeDemo(5), seen = new Set<string>(), ids = new Set<string>(), start = Date.now();
		let fewest = 5;
		for (let now = start; now <= start + 180_000; now += 1000) {
			const all = demo.tick(now);
			fewest = Math.min(fewest, all.length);
			assert.equal(new Set(all.map(w => w.id)).size, all.length);
			for (const w of all) {
				seen.add(w.action); ids.add(w.id);
				assert.ok(w.sentence && !w.sentence.includes("*") && w.title && w.project);
				assert.equal(w.idleSince > 0, w.action === "idle");
				assert.equal(w.since > 0, w.action !== "idle");
				assert.equal(w.interns.length > 0, w.action === "delegate");
				assert.ok(w.interns.every(i => i.sentence && i.job && i.since > 0 && !i.sentence.includes("*")));
				assert.ok(w.chat.length && w.chat.length <= 12 && w.chat.every((t, i) => t.text && t.at <= now && (!i || t.at >= w.chat[i - 1].at)));
				assert.ok(w.model && w.tokens > 0 && demo.project(w.id).git);
				assert.ok(w.steps.length <= 6 && w.steps.every((s, i) => s.at <= now && (!i || s.at <= w.steps[i - 1].at)));
			}
		}
		assert.ok(demo.journal.length > 5 && demo.journal.every((d, i, all) => d.ms > 0 && d.ask && (!i || d.at <= all[i - 1].at)));
		assert.equal(seen.size, 10, [...seen].join());
		assert.equal(fewest, 4);
		assert.ok(ids.size > 5);
	}
});

test("số người đúng như chọn, 0 thì phòng trống", () => {
	for (const n of [0, 1, 12]) assert.equal(makeDemo(n).tick(Date.now()).length, n);
	const empty = makeDemo(0);
	for (let t = 1; t < 300; t++) assert.equal(empty.tick(t * 1000).length, 0);
});
