import assert from "node:assert/strict";
import { test } from "node:test";
import { spread, type Tag } from "../src/scene/spread.ts";

const tag = (x: number, y: number): Tag => ({ x, y, w: 60, h: 40, off: 0, to: 0 });
const clash = (a: Tag, b: Tag) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs((a.y - a.off) - (b.y - b.off)) < 40;

test("nhãn chồng nhau được tách hết, trôi mượt, đi xa thì về chỗ cũ", () => {
	const tags = Array.from({ length: 12 }, (_, i) => tag(100 + (i * 37) % 90, 300 + (i * 23) % 50)), all = [...tags];
	let moving = true, frames = 0;
	while (moving && frames++ < 200) {
		const before = all.map(t => t.off);
		moving = spread(tags, 1 / 30);
		all.forEach((t, i) => assert.ok(Math.abs(t.off - before[i]) <= Math.abs(t.to - before[i]) * 0.3 + 0.41, "nhảy giật"));
	}
	assert.ok(frames < 200);
	for (const a of all) for (const b of all) assert.ok(a === b || !clash(a, b));
	all.forEach((t, i) => { t.x = i * 200; });
	for (let i = 0; i < 100; i++) spread(tags, 1 / 30);
	assert.ok(all.every(t => t.off === 0));
});

test("hai người ngang nhau không giành chỗ qua lại", () => {
	const a = tag(100, 300), b = tag(120, 301), tags = [a, b];
	for (let i = 0; i < 60; i++) spread(tags, 1 / 30);
	const up = a.off > b.off ? a : b;
	for (let i = 0; i < 60; i++) {
		a.y = 300 + (i % 2) * 3;
		spread(tags, 1 / 30);
		assert.ok(up.to > 0);
	}
});

test("cách xếp nào rồi cũng đứng yên", () => {
	let s = 7;
	const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
	for (let run = 0; run < 1500; run++) {
		const tags = Array.from({ length: 2 + run % 13 }, () => ({ ...tag(rand() * 500, rand() * 250), w: 50 + rand() * 60, h: [22, 60, 0, 80][Math.floor(rand() * 4)] }));
		let frames = 0;
		while (spread(tags, 1 / 30)) assert.ok(++frames < 100, `lượt ${run} dao động mãi`);
	}
	assert.equal(spread([{ ...tag(NaN, NaN) }, tag(1, 1)], 1 / 30), false);
});

test("nhãn thực tập sinh nhường chỗ cho nhãn nhân viên dù đứng gần máy quay hơn", () => {
	const young = { ...tag(100, 310), low: true }, old = tag(105, 300), tags = [young, old];
	for (let i = 0; i < 100; i++) spread(tags, 1 / 30);
	assert.equal(old.off, 0);
	assert.ok(young.off > 0 && !clash(young, old));
});
