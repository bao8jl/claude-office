import assert from "node:assert/strict";
import { test } from "node:test";
import { meet } from "../src/people.ts";

test("tên giữ nguyên, người đang có mặt không trùng tên", () => {
	const known = {}, ids = Array.from({ length: 20 }, (_, i) => `phien-${i}`);
	const names = ids.map(id => meet(known, id, ids, 1).person.name);
	assert.equal(new Set(names).size, 20);
	assert.deepEqual(ids.map(id => meet(known, id, ids, 2).person.name), names);
	for (let i = 0; i < 400; i++) meet(known, `cu-${i}`, ids, 10 + i);
	assert.equal(Object.keys(known).length, 300);
	assert.equal(meet(known, ids[3], ids, 999).person.name, names[3]);
});
