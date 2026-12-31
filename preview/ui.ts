// Xem riêng giao diện: ?people=5&tts=8 (người đầu có 8 thực tập sinh, vài người khác có ít hơn)&demo&mini&toast&dung&select=0|wait|delegate|intern|long&loi&loichat&khoa (dung: dữ liệu đứng yên, loi: gửi luôn lỗi, loichat: không nạp được trò chuyện đầy đủ, khoa: phiên chỉ xem được)
import type { PartOfDay, Person } from "../src/contract.ts";
import type { Office, Worker } from "../src/types.ts";
import { makeDemo } from "../src/demo.ts";
import { setLang } from "../src/i18n.ts";
import { tame } from "../src/shell.ts";
import { GRAPHICS } from "../src/contract.ts";
import { makeUi } from "../src/ui.ts";

tame(true);

const NAMES = ["An", "Bình Minh", "Cúc", "Dũng", "Hạnh", "Khôi", "Lan Anh", "Mận", "Ngọc", "Phúc", "Quỳnh Như", "Sơn", "Thảo", "Vinh"];
const LONG = `## Đã sửa xong\n\nLỗi nằm ở **hàm \`tinhTien\`**: nó cộng hai lần. Xem [tài liệu](https://example.com/rat/dai) nếu cần.\n<img src=x onerror=alert(1)> phải hiện thành chữ.\n\n### Việc đã làm\n\n1. Sửa cách cộng tiền trong \`gio-hang.ts\`\n2. Thêm *kiểm tra* cho đơn trống\n   - đơn có một món\n   - đơn có mã giảm giá rất dài để xem chữ xuống dòng ra sao\n\n\`\`\`ts\nexport function tinhTien(mon: Mon[]) {\n\treturn mon.reduce((t, m) => t + m.gia * m.soLuong, 0);\n}\n\`\`\`\n\n| Việc | Kết quả |\n| --- | --- |\n| Kiểm tra | 12 trên 12 |\n\n> Còn một chỗ chưa thử.\n\n` + "Đoạn này dài để xem bảng cuộn thế nào khi câu trả lời nhiều chữ. ".repeat(12);

const q = new URLSearchParams(location.search), select = q.get("select");
const people = new Map<string, Person>();
let demo = makeDemo(+(q.get("people") ?? 5)), selected: string | null = null, mini = q.has("mini"), volume = 0.5, music = 0, partOfDay: PartOfDay = "auto", full = false;
let shown: number | null = q.has("demo") ? +(q.get("people") ?? 5) : null;
const act = (name: string, then = () => {}) => (...a: unknown[]) => { console.log(name, ...a); then(); show(); };

/** Mọi lần giao diện gọi gửi, để bài thử đếm. */
const sent: [string, string][] = [];
const graphics = { ...GRAPHICS };
const ui = makeUi({
	home: act("nhìn cả phòng"),
	async reply(id, text) {
		sent.push([id, text]);
		await new Promise(r => setTimeout(r, 700));
		if (q.has("loi")) throw "RSCode đang có hộp thoại mở, sếp đóng lại rồi gửi lại nhé";
		demo.hear(id, text, Date.now());
	},
	async openIn(id) { console.log("mở", id); if (q.has("loi")) throw "Không tìm thấy cửa sổ RSCode"; },
	async openFile(path) { console.log("mở file", path); },
	async openFolder(id) { console.log("mở thư mục", id); },
	async project(id) { return demo.project(id); },
	select(id) { selected = id; act("chọn")(id); },
	chat: (id, o) => q.has("loichat") ? Promise.reject("Nhật ký đang bị khoá") : demo.chat(id, o),
	async attach(name) { return `C:\\gui\\${name}`; },
	async models(id) { await new Promise(r => setTimeout(r, 400)); if (q.has("loi")) throw "RSCode đang có hộp thoại mở"; return demo.models(id); },
	async setModel(id, model) { await new Promise(r => setTimeout(r, 700)); demo.setModel(id, model); show(); },
	async efforts(id) { await new Promise(r => setTimeout(r, 300)); if (q.has("loimuc")) throw "RSCode không mở được bảng chọn model. Sếp chọn ngay bên RSCode giúp em"; return demo.efforts(id); },
	async setEffort(id, name) { await new Promise(r => setTimeout(r, 700)); if (q.has("loi")) throw "RSCode chưa đổi mức suy nghĩ. Sếp thử lại, hoặc chọn ngay bên RSCode"; return demo.setEffort(id, name); },
	lang(l) { setLang(l); act("ngôn ngữ")(l); },
	partOfDay(p) { partOfDay = p; act("buổi")(p); },
	async fullscreen(on) { full = on; act("toàn màn hình")(on); },
	mini(on) { mini = on; act("cửa sổ nhỏ")(on); },
	demo(n) { shown = n; demo = makeDemo(n ?? 0); people.clear(); act("xem thử")(n); },
	graphics(g) { Object.assign(graphics, g); act("đồ họa")(g); },
	volume(v) { volume = v; act("âm lượng")(v); },
	music(v) { music = v; act("nhạc")(v); },
}, { save: list => console.log("câu nhanh", list) });
let still: Office | null = null;
function show() {
	if (still) { ui.show(still, people, { selected, demo: shown, mini, volume, music, partOfDay, fullscreen: full, graphics }); return still.workers; }
	const workers: Worker[] = demo.tick(Date.now());
	for (const w of workers) if (!people.has(w.id)) people.set(w.id, { name: NAMES[people.size % NAMES.length], seed: people.size });
	if (q.has("tts")) workers.forEach((w, n) => {
		w.interns = Array.from({ length: [+q.get("tts")!, 0, 2, 0, 1][n % 5] }, (_, k) => ({ id: `t${n}-${k}`, kind: "Explore", job: ["Tìm chỗ tính tiền trong giỏ hàng", "Đọc hết phần đăng nhập rồi tóm tắt lại cho gọn"][k % 2], action: (["read", "command", "write", "error", "think"] as const)[k % 5], sentence: "Đang đọc gio-hang.ts", since: Date.now() - 200_000, tokens: 18_000 }));
	});
	for (const i of workers.flatMap(w => w.interns)) if (!people.has(i.id)) people.set(i.id, { name: NAMES[people.size % NAMES.length], seed: people.size });
	if (q.has("khoa")) for (const w of workers) Object.assign(w, { app: "other", locked: "Phiên này chạy ở nơi em chưa nhận ra nên chỉ xem được" });
	if (select === "long" && workers[0]) Object.assign(workers[0], { reply: LONG, chat: [...workers[0].chat, { at: 1, boss: false, text: LONG }] });
	const office: Office = { workers, stats: { done: demo.journal.length, workMs: 0, atLeast: false, best: "", bestMs: 0 }, visible: true, journal: [...demo.journal] };
	if (q.has("dung")) still = office;
	ui.show(office, people, { selected, demo: shown, mini, volume, music, partOfDay, fullscreen: full, graphics });
	return workers;
}
const first = show();
if (select === "intern") selected = first.flatMap(w => w.interns)[0]?.id ?? null;
else if (select) selected = (first.find(w => w.action === select) ?? first[+select || 0])?.id ?? null;
show();
if (q.has("toast")) ui.toast("Không lưu được cài đặt.");
setInterval(show, 1000);
Object.assign(window, { ui, sent, show });
