// Xem riêng giao diện: ?people=5&demo&mini&toast&select=0|wait|delegate|long
import type { Person } from "../src/contract.ts";
import type { Worker } from "../src/types.ts";
import { makeDemo } from "../src/demo.ts";
import { makeUi } from "../src/ui.ts";

const NAMES = ["An", "Bình Minh", "Cúc", "Dũng", "Hạnh", "Khôi", "Lan Anh", "Mận", "Ngọc", "Phúc", "Quỳnh Như", "Sơn", "Thảo", "Vinh"];
const LONG = `## Đã sửa xong\n\nLỗi nằm ở **hàm \`tinhTien\`**: nó cộng hai lần. Xem [tài liệu](https://example.com/rat/dai) nếu cần.\n<img src=x onerror=alert(1)> phải hiện thành chữ.\n\n### Việc đã làm\n\n1. Sửa cách cộng tiền trong \`gio-hang.ts\`\n2. Thêm *kiểm tra* cho đơn trống\n   - đơn có một món\n   - đơn có mã giảm giá rất dài để xem chữ xuống dòng ra sao\n\n\`\`\`ts\nexport function tinhTien(mon: Mon[]) {\n\treturn mon.reduce((t, m) => t + m.gia * m.soLuong, 0);\n}\n\`\`\`\n\n| Việc | Kết quả |\n| --- | --- |\n| Kiểm tra | 12 trên 12 |\n\n> Còn một chỗ chưa thử.\n\n` + "Đoạn này dài để xem bảng cuộn thế nào khi câu trả lời nhiều chữ. ".repeat(12);

const q = new URLSearchParams(location.search), select = q.get("select");
const people = new Map<string, Person>();
let demo = makeDemo(+(q.get("people") ?? 5)), selected: string | null = null, mini = q.has("mini"), volume = 0.5;
let shown: number | null = q.has("demo") ? +(q.get("people") ?? 5) : null;
const act = (name: string, then = () => {}) => (...a: unknown[]) => { console.log(name, ...a); then(); show(); };

const ui = makeUi({
	meet: act("họp"), party: act("giải lao"), home: act("nhìn cả phòng"),
	select(id) { selected = id; act("chọn")(id); },
	mini(on) { mini = on; act("cửa sổ nhỏ")(on); },
	demo(n) { shown = n; demo = makeDemo(n ?? 0); people.clear(); act("xem thử")(n); },
	volume(v) { volume = v; act("âm lượng")(v); },
});
function show() {
	const workers: Worker[] = demo.tick(Date.now());
	for (const w of workers) if (!people.has(w.id)) people.set(w.id, { name: NAMES[people.size % NAMES.length], seed: people.size });
	if (select === "long" && workers[0]) workers[0].reply = LONG;
	ui.show({ workers, stats: { done: 0, workMs: 0, atLeast: false, best: "", bestMs: 0 }, visible: true }, people, { selected, demo: shown, mini, volume });
	return workers;
}
const first = show();
if (select) selected = (first.find(w => w.action === select) ?? first[+select || 0])?.id ?? null;
show();
if (q.has("toast")) ui.toast("Mọi người đang ra phòng họp.");
setInterval(show, 1000);
Object.assign(window, { ui });
