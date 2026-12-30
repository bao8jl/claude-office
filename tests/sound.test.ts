import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { bedFor, DIP, dip } from "../src/mix.ts";

const dir = new URL("../src/sounds/", import.meta.url), files = readdirSync(dir);

test("tiếng nào trong hợp đồng cũng có tệp, có ghi nguồn, và cả bộ không quá 6 MB", () => {
	const union = /type SoundName = ([^;]+);/.exec(readFileSync(new URL("../src/contract.ts", import.meta.url), "utf8"))![1];
	const names = [...union.matchAll(/"(\w+)"/g)].map(m => m[1]), has = new Set(files.map(f => f.replace(/(-\d+)?\.ogg$/, "")));
	assert.ok(names.length > 10);
	for (const n of [...names, "key", "morning", "day", "night", "music"]) assert.ok(has.has(n), `thiếu tiếng ${n}`);
	const sources = readFileSync(new URL("../NGUON.md", import.meta.url), "utf8");
	for (const n of has) assert.ok(sources.includes(`\`${n}`), `NGUON.md chưa ghi nguồn của ${n}`);
	assert.ok(files.reduce((s, f) => s + statSync(new URL(f, dir)).size, 0) < 6e6);
});

test("có nhạc thì tiếng nền nhường hẳn, tắt nhạc thì về đúng buổi", () => {
	assert.deepEqual([6.2, 12, 17.8, 21, 3].map(h => bedFor(h, true, 0.5, 0)), ["morning", "day", "day", "night", "night"]);
	assert.deepEqual([bedFor(12, true, 0.5, 0.05), bedFor(12, true, 0, 0), bedFor(12, false, 0.5, 0)], ["", "", ""]);
});

test("chuông kêu thì nhạc nhún xuống rồi lên lại, chuông dồn thì nhún liền một mạch", () => {
	let plan: { to: number; at: number; k: number }[] = [];
	const g = {
		cancelScheduledValues: (at: number) => (plan = plan.filter(p => p.at < at), g),
		setTargetAtTime: (to: number, at: number, k: number) => (plan.push({ to, at, k }), g),
	} as unknown as AudioParam;
	/** Tính như trình duyệt: mỗi hẹn kéo dần từ mức đang có về mức đích. */
	const level = (t: number) => plan.reduce((v, p, i) => p.at > t ? v : p.to + (v - p.to) * Math.exp(-(Math.min(t, plan[i + 1]?.at ?? t) - p.at) / p.k), 1);
	dip(g, 10, 1);
	assert.equal(level(9.9), 1);
	assert.ok(Math.abs(level(10.4) - DIP) < 0.01);
	assert.ok(level(14) > 0.99);
	dip(g, 10.5, 1);
	assert.ok(Math.abs(level(11.4) - DIP) < 0.01, "lên lại giữa hai tiếng chuông");
	assert.ok(level(15) > 0.99);
});
