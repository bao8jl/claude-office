import { test } from "node:test";
import assert from "node:assert/strict";
import { makeLayout } from "../src/sim/layout.ts";

test("mở thêm dãy bàn thì có thêm kệ sách, kệ cũ giữ nguyên chỗ, không kệ nào lòi khỏi phòng hay chồng lên nhau", () => {
	let before = 0;
	for (const rows of [1, 2, 3, 4, 5, 6]) {
		const l = makeLayout(rows), shelves = [...l.spots.values()].filter(s => s.kind === "shelf");
		assert.ok(shelves.length > before, `${rows} dãy: ${shelves.length} chỗ`);
		shelves.forEach((s, i) => assert.equal(s.id, `shelf${i}`));
		if (rows > 1) for (const s of [...makeLayout(rows - 1).spots.values()].filter(s => s.kind === "shelf")) assert.deepEqual(l.spots.get(s.id), s);
		const wall = l.blocks.filter(b => b.x0 <= 0 && b.z0 > 9).sort((a, b) => a.z0 - b.z0);
		assert.equal(wall.length, 1 + 2 * (rows - 1));
		wall.forEach((b, i) => assert.ok(b.z1 > b.z0 + 0.6 && b.z1 < (wall[i + 1]?.z0 ?? l.depth), `${rows} dãy: kệ ${i}`));
		before = shelves.length;
	}
});
