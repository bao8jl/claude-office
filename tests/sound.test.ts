import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";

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
