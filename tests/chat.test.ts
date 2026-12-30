import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatPage, Late, Message, Part } from "../src/contract.ts";
import { diff, linkOf, Log, rows, unpath, workTitle, type Sent } from "../src/inbox.ts";

const tool = (id: string, state: "run" | "ok" = "ok", name = "Bash"): Part => ({ kind: "tool", id, name, title: `Đang chạy ${id}`, input: "", output: "", cut: false, state });
const say = (text: string): Part => ({ kind: "text", text });
const msg = (at: number, boss: boolean, ...parts: Part[]): Message => ({ key: `k${at}`, at, boss, parts });
const page = (messages: Message[], start: number, end: number, o: Partial<ChatPage> = {}): ChatPage => ({ messages, late: [], start, end, more: start > 0, reset: false, ...o });
const late = (id: string): Late => ({ id, output: "ra", cut: false, state: "ok", media: [{ kind: "media", type: "image", src: "data:,", name: "a.png" }] });
const sent = (at: number, text: string, state: Sent["state"] = "sent"): Sent => ({ id: "w", at, text, state, note: "" });
const kinds = (list: { kind: string }[]) => list.map(r => r.kind).join();

test("ghép trang cũ và mới, tin bị cắt giữa hai trang nối thành một", () => {
	const log = new Log(page([msg(5, false, say("sau"))], 50, 60));
	log.older(page([msg(4, true, say("hỏi")), msg(5, false, say("trước"))], 20, 50));
	log.newer(page([msg(6, true, say("nữa"))], 60, 70));
	assert.deepEqual(log.messages.map(m => m.key), ["k4", "k5", "k6"]);
	assert.deepEqual(log.messages[1].parts, [say("trước"), say("sau")]);
	log.newer(page([msg(5, false, say("cuối"))], 70, 80));
	assert.deepEqual(log.messages.map(m => m.parts.length), [1, 3, 1], "có lời sếp chen giữa vẫn nối vào tin cũ");
	assert.deepEqual([log.start, log.end, log.more], [20, 80, true]);
	log.older(page([], 20, 20, { more: true }));
	assert.equal(log.more, false, "không lùi thêm được thì thôi hỏi");
});

test("kết quả tới sau ráp vào đúng việc, cả khi việc nằm ở trang nạp sau", () => {
	const quiet = msg(1, true, say("a")), log = new Log(page([quiet, msg(2, false, tool("x", "run"))], 10, 20));
	log.newer(page([], 20, 30, { late: [late("x"), late("cũ")] }));
	assert.equal(log.messages[0], quiet, "tin không đổi giữ nguyên đối tượng");
	assert.deepEqual(log.messages[1].parts.map(p => p.kind), ["tool", "media"]);
	const old = page([msg(0, false, tool("cũ", "run"))], 0, 10);
	log.older(old);
	assert.equal((log.messages[0].parts[0] as { state: string }).state, "ok");
	log.trim(2);
	log.older(old);
	assert.equal((log.messages[0].parts[0] as { state: string }).state, "ok", "bỏ trang rồi nạp lại vẫn có kết quả");
});

test("bỏ bớt trang cũ nhưng chừa đủ số tin, hỏi lại đúng mốc", () => {
	const log = new Log(page(Array.from({ length: 40 }, (_, i) => msg(i, false, say("x"))), 100, 200, { more: false }));
	for (let i = 0; i < 10; i++) log.newer(page(Array.from({ length: 10 }, (_, k) => msg(1000 + i * 10 + k, false, say("x"))), 200 + i, 201 + i));
	log.trim(60);
	assert.equal(log.messages.length, 60);
	assert.equal(log.start, 204);
	assert.equal(log.more, true);
	log.trim(1000);
	assert.equal(log.messages.length, 60);
});

test("việc liền nhau gom một nhóm qua nhiều tin, lời cuối lượt mang nút Chép", () => {
	const list = rows([msg(1, true, say("làm đi")), msg(2, false, { kind: "think", text: "" }, tool("a")), msg(3, false, tool("b"), { kind: "think", text: "hừm" }, tool("c", "ok", "Read")), msg(4, false, say("một")), msg(5, false, tool("d"), say("hai")), msg(6, true, say("ừ")), msg(7, false, say("ba"))], []);
	assert.equal(kinds(list), "boss,work,text,work,text,boss,text");
	assert.deepEqual(list.flatMap(r => r.kind === "text" ? [r.end] : []), [false, true, true]);
	const work = list[1];
	assert.ok(work.kind === "work" && work.jobs.length === 4);
	assert.equal(workTitle(work.jobs), "Chạy 2 lệnh, nghĩ 1 lần, đọc 1 file");
	assert.equal(new Set(list.map(r => r.key)).size, list.length);
});

test("tin vừa gửi hiện ngay, rồi khớp vào tin thật mà không hiện đôi và giữ khoá", () => {
	const s: Sent = { ...sent(10, "xem ảnh này"), clips: [{ type: "image", src: "blob:1", name: "a.png", path: "C:\\gui\\a.png" }] };
	const before = rows([msg(1, true, say("cũ"))], [s]), after = rows([msg(1, true, say("cũ")), msg(12, true, say("xem ảnh này\nC:\\gui\\a.png"))], [s]);
	assert.equal(kinds(before), "boss,boss");
	assert.equal(kinds(after), "boss,boss");
	assert.equal(before[1].key, after[1].key);
	assert.ok(after[1].kind === "boss" && after[1].text === "xem ảnh này" && after[1].clips[0].src === "blob:1");
	// Hai tin cùng chữ thì mỗi tin khớp một.
	assert.equal(rows([msg(9, false, say("rồi")), msg(12, true, say("tiếp"))], [sent(10, "tiếp"), sent(11, "tiếp")]).length, 3);
	// Tin cũ cùng chữ không được nhận nhầm.
	assert.equal(rows([msg(5, true, say("tiếp"))], [sent(10, "tiếp", "sending")]).length, 2);
	assert.equal(rows([msg(50, true, say("x"))], [sent(10, "/compact")]).length, 1);
});

test("đường dẫn trần thành thẻ file, đường dẫn trong câu thì để yên", () => {
	assert.deepEqual(unpath("xem\nC:\\a b\\ảnh 1.png").clips, [{ type: "file", src: "", name: "ảnh 1.png", path: "C:\\a b\\ảnh 1.png" }]);
	assert.equal(unpath("sửa C:\\a\\b.ts giúp").clips.length, 0);
});

test("khác biệt theo dòng", () => {
	assert.deepEqual(diff("a\nb\nc", "a\nx\nc"), [["=", "a"], ["-", "b"], ["+", "x"], ["=", "c"]]);
	assert.deepEqual(diff("", "a"), [["+", "a"]]);
	assert.deepEqual(diff("1\n2\n3\n4\n5", "1\n2\n3\n4\n6").map(c => c[0]).join(""), "…==-+");
	const long = Array.from({ length: 400 }, (_, i) => `${i}`).join("\n");
	assert.equal(diff(long, long.replaceAll("\n", "!\n")).filter(c => c[0] === "+").length, 399);
});

test("liên kết: chỉ web, thư và file trong dự án", () => {
	const cwd = "D:\\Dự án\\tiem-banh", at = (s: string) => linkOf(s, cwd);
	assert.deepEqual(at("https://a.vn/x"), { url: "https://a.vn/x" });
	assert.deepEqual(at("src/a.ts#L10"), { path: `${cwd}\\src\\a.ts` });
	assert.deepEqual(at("./src/a%20b.ts:12"), { path: `${cwd}\\src\\a b.ts` });
	assert.deepEqual(at("d:/dự án/tiem-banh/a.ts"), { path: "d:\\dự án\\tiem-banh\\a.ts" });
	for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///C:/x.exe", "../x.ts", "src/..\\..\\x", "C:\\Windows\\a.exe", "\\\\may\\x", "//a.vn/x", "#muc", "", "D:\\Dự án\\tiem-banh-2\\a.ts", "vbscript:x"]) assert.equal(at(bad), null, bad);
});
