import assert from "node:assert/strict";
import { test } from "node:test";
import { Inbox, modelName, tokenText, weave, type Sent } from "../src/inbox.ts";
import { gather, isGirl, meet } from "../src/people.ts";
import { lookKey, pickLook, suits } from "../src/scene/person-look.ts";
import type { Worker } from "../src/types.ts";

test("tên giữ nguyên, người đang có mặt không trùng tên", () => {
	const known = {}, ids = Array.from({ length: 20 }, (_, i) => `phien-${i}`);
	const names = ids.map(id => meet(known, id, ids, 1).person.name);
	assert.equal(new Set(names).size, 20);
	assert.deepEqual(ids.map(id => meet(known, id, ids, 2).person.name), names);
	for (let i = 0; i < 400; i++) meet(known, `cu-${i}`, ids, 10 + i);
	assert.equal(Object.keys(known).length, 300);
	assert.equal(meet(known, ids[3], ids, 999).person.name, names[3]);
});

test("dáng đúng giới tính của tên, đông người vẫn không ai giống ai", () => {
	assert.deepEqual(["Lan", "Dũng", "Khánh"].map(isGirl), [true, false, undefined]);
	for (const girl of [true, false]) {
		const taken = new Set<string>();
		for (let i = 0; i < 40; i++) {
			const look = pickLook(Math.imul(i + 1, 2654435761) >>> 0, taken, girl);
			assert.ok(suits(look, girl) && !taken.has(lookKey(look)), `${look.hair}`);
			if (!girl) assert.ok(look.bottom !== "skirt" && !look.flower); else assert.equal(look.beard, "none");
			taken.add(lookKey(look));
		}
	}
});

test("cần sếp: chờ lâu nhất trước, lỗi thoáng qua thì bỏ qua, việc xong hiện tới khi sếp xem", () => {
	const w = (id: string, action: string, at = 0) => ({ id, action, since: 1, idleSince: at, steps: at ? [{ at, text: "" }] : [] }) as unknown as Worker;
	const box = new Inbox(), look = (list: Worker[], seen: string | null = null) => box.look(list, seen, 100_000).map(n => n.why + n.w.id);
	assert.deepEqual(look([w("a", "idle", 5), w("b", "write"), w("c", "read")]), [], "rảnh từ trước khi mở app thì không báo");
	assert.deepEqual(look([w("a", "wait", 50_000), w("b", "idle", 90_000), w("c", "wait", 20_000), w("d", "error", 97_000), w("e", "error", 90_000)]), ["waitc", "waita", "errore", "doneb"]);
	assert.deepEqual(look([w("b", "idle", 90_000)]), ["doneb"]);
	assert.deepEqual(look([w("b", "idle", 90_000)], "b"), []);
	assert.deepEqual(look([w("b", "idle", 90_000)]), []);
	look([w("b", "think")]); look([w("b", "idle", 95_000)]);
	assert.deepEqual(look([w("b", "think")]), [], "sếp nhắn tiếp thì thôi báo");
});

test("lời vừa gửi nhập vào đúng chỗ trong trò chuyện", () => {
	const s = (at: number, text: string, state: Sent["state"] = "sent"): Sent => ({ id: "a", at, text, state, note: "" });
	const chat = [{ at: 10, boss: true, text: "tiếp" }, { at: 20, boss: false, text: "xong" }, { at: 32, boss: true, text: "chạy  thử\nnhé" }];
	const one = s(30, "chạy thử nhé"), old = weave(chat, [one]);
	assert.equal(old.length, 3);
	assert.equal(old[2].sent, one);
	assert.equal(weave(chat, [s(15, "tiếp")]).length, 4, "lời cũ giống chữ không bị nhận nhầm");
	assert.deepEqual(weave(chat, [s(15, "/compact")]).map(t => t.at), [10, 15, 20, 32]);
	assert.equal(weave(chat, [s(5, "/clear")]).length, 3, "đã trôi khỏi phần còn nhớ");
	assert.deepEqual(weave(chat, [s(40, "a", "queue"), s(40, "a", "queue")]).length, 5);
});

test("tên model và độ dài đọc được", () => {
	assert.deepEqual(["claude-opus-5-6", "claude-haiku-5-5-20260801", "claude-opus-5[1m]", "claude-sonnet-4-20250514", "<synthetic>", ""].map(modelName), ["Opus 5.6", "Haiku 5.5", "Opus 5", "Sonnet 4", "", ""]);
	assert.deepEqual([400, 354_321, 1_240_000].map(tokenText), ["dưới 1 nghìn token", "354 nghìn token", "1,2 triệu token"]);
});

test("nhiều thực tập sinh thì gom lại, người đang xem luôn hiện", () => {
	const all = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}` })), look = (n: number, seen: string | null, most = 4) => {
		const g = gather(all(n), seen, most);
		assert.equal(g.show.length + g.more, n);
		return `${g.show.map(i => i.id)} +${g.more}`;
	};
	assert.equal(look(0, null), " +0");
	assert.equal(look(4, null), "t0,t1,t2,t3 +0");
	assert.equal(look(8, null), "t0,t1,t2 +5");
	assert.equal(look(8, "t1"), "t0,t1,t2 +5");
	assert.equal(look(8, "t6"), "t0,t1,t6 +5");
	assert.equal(look(8, "ai-khác"), "t0,t1,t2 +5");
	assert.equal(gather(all(8), null, Infinity).more, 0);
});
