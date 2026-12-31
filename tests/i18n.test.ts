// Bắt sót bản dịch: mọi câu Việt trong mã phải có bản Anh, và chỗ điền giá trị hai bên phải khớp.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAst } from "vite";
import { doing, lang, past, setLang, speak, t } from "../src/i18n.ts";

Object.assign(globalThis, { document: { documentElement: {} } }); // setLang ghi ngôn ngữ của trang vào đây
const VIET = /[À-ỹĐđ]/, SRC = new URL("../src/", import.meta.url), RUST = new URL("../src-tauri/src/", import.meta.url);
const raw = readFileSync(new URL("en.json", SRC), "utf8"), EN: Record<string, string> = JSON.parse(raw);
/** Câu không dịch: tranh, biển hiệu trong cảnh, tên riêng, và chữ đo phông. */
const KEEP: [RegExp, RegExp][] = [
	[/^scene\/(?!art|room|labels)/, /./], [/^scene\/art/, /^(Hôm nay|Cà phê sữa|Bạc xỉu|Trà đào|Trà sữa|Sài Gòn|Chậm mà chắc|Xin chào!|Tháng \{0\}|Chủ nhật|Thứ .+)$/],
	[/^people/, /^(An,Bình|Chi,Hà|An,Giang),/], [/^main/, /^(Mướp|Chậm)$/], [/./, /^Việc xong ế ỡ ằ$/], [/^ui/, /^(Ngôn ngữ \/ Language|Tiếng Việt)$/], [/^i18n/, /^(Đang |Đang \{0\}|Xin phép )$/],
	[/^demo/, /^(Đang \{0\} file \{1\}|sửa|đọc|xem|D:\\Dự án\\\{0\}| giúp nhé|Lệnh `|` nghe oai quá.*|Đang đọc file \{0\}|Đang sửa file \{0\}|.* file \*|Xin phép .+)$/],
];
type Node = { type: string; [k: string]: unknown };
/** Mọi câu trong một file TypeScript, ghi chú không tính; `tag` là câu nằm trong t`...`. */
function phrases(code: string): { text: string; tag: boolean }[] {
	const out: { text: string; tag: boolean }[] = [];
	const walk = (n: unknown, tag = false) => {
		if (Array.isArray(n)) { for (const x of n) walk(x); return; }
		if (!n || typeof n !== "object") return;
		const node = n as Node;
		if (node.type === "Literal" && typeof node.value === "string") out.push({ text: node.value, tag: false });
		if (node.type === "TemplateLiteral") out.push({ text: (node.quasis as { value: { cooked: string } }[]).map(q => q.value.cooked).reduce((a, b, i) => `${a}{${i - 1}}${b}`), tag });
		const mine = node.type === "TaggedTemplateExpression" && /^tr?$/.test((node.tag as { name?: string }).name ?? "");
		for (const [k, v] of Object.entries(node)) walk(v, mine && k === "quasi");
	};
	walk(parseAst(code, { lang: "ts" }));
	return out;
}
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(f => f.endsWith(".ts")).map(f => f.replaceAll("\\", "/"));
const found = files.flatMap(f => phrases(readFileSync(new URL(f, SRC), "utf8")).map(p => ({ f, ...p })));
/** Câu phía Rust: bỏ phần thử và ghi chú, `{...}` thành giá trị mẫu. */
const rust = readdirSync(RUST).filter(f => f.endsWith(".rs") && f !== "lang.rs").flatMap(f => readFileSync(new URL(f, RUST), "utf8").replace(/\n#\[cfg\(test\)\]\s*mod [\s\S]*$/, "").split("\n")
	.filter(l => !/^\s*\/\/|mark\(|Regex|strip_prefix|contains\("từ chối"\)|let names|"này"|\(r"|\.expect\(|"mật khẩu/.test(l))
	.flatMap(l => [...l.replace(/\s\/\/ .*$/, "").matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => ({ f, text: m[1] })).filter(p => VIET.test(p.text))));

test("câu Việt nào cũng có bản Anh", () => {
	const miss = found.filter(p => (p.tag || VIET.test(p.text)) && !Object.hasOwn(EN, p.text) && !KEEP.some(([f, s]) => f.test(p.f) && s.test(p.text)));
	assert.deepEqual([...new Set(miss.map(p => `${p.f}: ${p.text}`))], []);
});

test("bản Anh: không khoá trùng, không còn chữ Việt, chỗ điền giá trị khớp hai bên", () => {
	const keys = [...raw.matchAll(/^\s*("(?:[^"\\]|\\.)*"):/gm)].map(m => JSON.parse(m[1]) as string), slots = (s: string) => [...new Set([...s.matchAll(/\{(\d)/g)].map(m => m[1]))].sort().join();
	assert.equal(new Set(keys).size, keys.length, keys.filter((k, i) => keys.indexOf(k) !== i).join());
	for (const [k, v] of Object.entries(EN)) {
		assert.equal(slots(v), slots(k), k);
		assert.ok(v && !VIET.test(v), k);
	}
});

test("câu của phần Windows dịch được, giá trị còn nguyên", () => {
	setLang("en");
	try {
		const bad: string[] = [];
		for (const { f, text } of rust) for (const place of ["RSCode", "VS Code"]) {
			let n = 0;
			const s = text.replace(/file\{/, "file {").replace(/\{[^}]*\}/g, () => `x${++n}.ts`).replaceAll("RSCode", place), out = f === "steps.rs" ? past(s) : speak(s);
			if (VIET.test(out) || Array.from({ length: n }, (_, i) => `x${i + 1}.ts`).some(x => !out.includes(x)) || f === "steps.rs" && doing(s) === out) bad.push(`${f}: ${s} -> ${out}`);
		}
		assert.deepEqual(bad, []);
	} finally { setLang("vi"); }
});

test("điền giá trị, số nhiều, câu ghép sẵn", () => {
	assert.equal(lang, "vi");
	assert.equal(t`${2} phút`, "2 phút");
	assert.equal(past("Đang đọc file a.ts"), "Đọc file a.ts");
	setLang("en");
	try {
		assert.deepEqual([t`${1} người`, t`${3} người`], ["1 person", "3 people"]);
		assert.deepEqual([speak("Đang đọc file a.ts"), doing("Đọc file a.ts"), past("Đọc file a.ts")], ["Reading a.ts", "Reading a.ts", "Read a.ts"]);
		assert.equal(speak("Xin phép sửa file a.ts"), "Needs your OK: editing a.ts");
		assert.equal(speak("Hỏi sếp: Thoát"), "Asking you: Thoát"); // lời của Claude giữ nguyên
		assert.equal(speak("Trả lời của Claude"), "Trả lời của Claude");
	} finally { setLang("vi"); }
});
