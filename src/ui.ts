import "./style.css";
import { GRAPHICS, type Graphics, type Message, type PartOfDay, type Person, type Project, type UiActions, type UiView } from "./contract.ts";
import type { Action, Done, Intern, Worker } from "./types.ts";
import { Inbox, kindName, tokenShort, tokenText, type Need, type Sent } from "./inbox.ts";
import { makeChat, makeGrip, makeModel, makeTray } from "./chat.ts";
import { button, fault, fill, fixed, h, hour, icon, put, retime, span, text, timed, tool, why } from "./dom.ts";
import { lang, live, past, speak, t, type Lang } from "./i18n.ts";
import { gather } from "./people.ts";
import { PLACE } from "./place.ts";
import { projectColor } from "./scene/palette.ts";

const ICON = {
	sound: "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11",
	mute: "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4ZM16 9.7l4.6 4.6M20.6 9.7 16 14.3",
	mini: "M4 5.5h16v13H4ZM12 12h5v3.5h-5Z",
	demo: "M2.8 12S6 6 12 6s9.2 6 9.2 6-3.2 6-9.2 6-9.2-6-9.2-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
	home: "M3.5 11.5 12 4.5l8.5 7M6 9.8V19h12V9.8M10 19v-5h4v5",
	full: "M4 9V4.5h4.5M15.5 4.5H20V9M20 15v4.5h-4.5M8.5 19.5H4V15",
	unfull: "M8.5 4.5V9H4M20 9h-4.5V4.5M15.5 19.5V15H20M4 15h4.5v4.5",
	clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 7.8V12l3 2",
	dawn: "M3 18.5h18M6.8 15a5.2 5.2 0 0 1 10.4 0M12 3.5v4M9.8 5.4 12 3.3l2.2 2.1M4.3 9.3l1.4 1.2M19.7 9.3l-1.4 1.2",
	day: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4",
	dusk: "M3 15h18M6.8 15a5.2 5.2 0 0 1 10.4 0M12 3.5v3M4.3 9.3l1.4 1.2M19.7 9.3l-1.4 1.2M7 18h10M10 21h4",
	night: "M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7Z",
	globe: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM3.8 12h16.4M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5s1.2-6.1 3.8-8.5Z",
	tick: "m5 12.5 4.5 4.5L19 7.5",
	close: "m6 6 12 12M18 6 6 18",
	stop: "M8.5 7h7A1.5 1.5 0 0 1 17 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 15.5v-7A1.5 1.5 0 0 1 8.5 7Z",
	send: "M4.5 12 20 4.5 15 20l-3.5-6.5ZM11.5 13.5 20 4.5",
	book: "M12 6.5C10 5 7 4.6 4 5v13.5c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5ZM12 6.5V20",
	folder: "M3.5 6h6l2 2.5h9V19h-17Z",
	music: "M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
	look: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM9 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z",
	hush: "M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM3.5 3.5l17 17",
	big: "M14 4.5h5.5V10M19.5 4.5 13 11M10 19.5H4.5V14M4.5 19.5 11 13",
};
const STATE: Record<Action, [name: string, look: "work" | "wait" | "error" | "idle" | "unknown"]> = {
	think: ["Đang nghĩ", "work"], read: ["Đang đọc", "work"], write: ["Đang viết", "work"], command: ["Đang chạy máy", "work"],
	web: ["Đang tra mạng", "work"], delegate: ["Đang giao việc", "work"], wait: ["Chờ sếp", "wait"], error: ["Gặp lỗi", "error"],
	idle: ["Đang rảnh", "idle"], unknown: ["Chưa rõ", "unknown"],
};
/** Lệnh hay dùng khi gõ "/"; chạy bên phiên thật, ở đây chỉ điền chữ. */
const COMMANDS: [string, string][] = [
	["/compact", "Gom gọn cuộc trò chuyện"], ["/clear", "Quên hết, bắt đầu lại"], ["/context", "Xem bộ nhớ còn bao nhiêu"],
	["/review", "Soát lại mã vừa sửa"], ["/init", "Viết sổ tay cho dự án"],
];
/** Câu nhắn nhanh lúc sếp chưa tự đặt câu nào. */
const QUICK = ["Làm tiếp đi", "Tóm tắt đang tới đâu", "Kiểm tra lại giúp"];
const COMPACT = "/compact", LONG_TALK = 300_000;
type Tab = "chat" | "project" | "today";

/** `quick`: câu nhắn nhanh sếp đã lưu (chưa có thì dùng câu sẵn) và cách lưu lại khi sếp đổi. */
export function makeUi(on: UiActions, quick: { list?: string[]; save(list: string[]): void }): UiView {
	const root = document.getElementById("ui")!;
	const panel = h("aside", "panel paper"), size = makeGrip(root, panel);
	let selected: string | null = null, trial = false, visible = true, crowd: Worker[] = [], names = new Map<string, Person>(), journal: Done[] = [];
	/** Bảng đang mở cho ai: một nhân viên, một thực tập sinh (cùng người giao việc), hoặc cả nhóm sếp chọn để nhắn chung. */
	let worker: Worker | null = null, helper: { i: Intern; by: Worker } | null = null;
	const group = new Set<string>();
	const opened = () => !!worker || !!helper || group.size > 0;
	const who = (id: string) => names.get(id)?.name ?? t`Nhân viên`;
	const say = (e: unknown) => toast(why(e));

	// Góc trái: có ai, ai cần sếp, hôm nay xong gì
	const inbox = new Inbox(), count = h("p", "summary"), hint = h("p", "hint", fixed(() => t`Mở Claude Code trong RSCode, VS Code, cửa sổ dòng lệnh hay Claude Desktop là có người tới ngay. Trò chuyện thường của Claude Desktop thì em không đọc được.`));
	const needHead = h("h2"), needList = h("ul", "needs"), needBox = h("section", "inbox", needHead, needList), bookLabel = h("span");
	const openBook = button("bookmark", () => {}, icon(ICON.book), bookLabel);
	const fake = h("div", "fake", h("strong", "", fixed(() => t`XEM THỬ`)), h("span", "", fixed(() => t`nhân viên giả`)), button("", () => on.demo(null), fixed(() => t`Thoát`)));
	const head = h("header", "head paper", h("h1", "", "Claude Office"), count, hint, needBox, openBook);
	let needs: Need[] = [];
	function showNeeds() {
		needs = inbox.look(crowd, visible ? selected : null, Date.now());
		text(needHead, needs.length ? t`Cần sếp: ${needs.length}` : t`Không ai đang cần sếp`);
		put(needBox, { hidden: !crowd.length, className: needs.length ? "inbox" : "inbox is-calm" });
		put(needList, { hidden: !needs.length });
		text(miniNeed, needs.length ? t`${needs.length} cần sếp` : "");
		const rows = needs.map(n => ({ id: n.w.id, name: who(n.w.id), why: n.why, at: n.at, about: (n.why === "done" ? journal.find(d => d.id === n.w.id)?.ask || n.w.title : speak(n.w.sentence)) || t(n.w.project) }));
		fill(needList, rows, n => h("li", "", button("", () => go(n.id), h("i", `dot ${n.why}`), h("strong", "", n.name),
			timed(n.at, n.why === "wait" ? t`chờ` : n.why === "error" ? t`lỗi` : ""), h("small", "", n.why === "done" ? t`Xong: ${n.about}` : n.about))));
	}

	// Nhật ký hôm nay
	const filter = h("div", "filter"), done = h("ul", "done"), book = h("div", "book paper", h("h2", "", fixed(() => t`Nhật ký hôm nay`)), filter, done);
	let only = "", reading = false;
	book.popover = "auto";
	openBook.popoverTargetElement = book;
	book.addEventListener("beforetoggle", e => { reading = e.newState === "open"; only = ""; showBook(); });
	function showBook() {
		if (!reading) return;
		const projects = [...new Set(journal.map(d => d.project))], here = crowd.map(w => w.id);
		if (!projects.includes(only)) only = "";
		put(filter, { hidden: projects.length < 2 });
		fill(filter, ["", ...projects], p => {
			const b = button("", () => { only = p; showBook(); }, p ? t(p) : t`Tất cả`);
			b.ariaPressed = String(p === only);
			return b;
		}, only);
		fill(done, journal.filter(d => !only || d.project === only), d => {
			const dot = h("i", "swatch"), there = here.includes(d.id);
			dot.style.background = projectColor(d.project);
			const row = button("", () => { book.hidePopover(); go(d.id); }, h("time", "", hour(d.at)), h("strong", "", d.ask || t`Không rõ sếp đã nhờ gì`),
				h("small", "", dot, [names.get(d.id)?.name, t(d.project)].filter(Boolean).join(", ") + t`, làm ${span(d.ms)}` + (there ? "" : t`, đã về`)));
			row.disabled = !there;
			return h("li", "", row);
		}, [here, only], t`Hôm nay chưa có việc nào xong.`);
	}

	// Góc phải: chọn buổi, đồ họa, âm thanh, ngôn ngữ, rồi cách nhìn, rồi xem thử. Mỗi nút một phím tắt, ghi luôn trên nút.
	function knob(name: () => string, key: string, d: string, click = () => {}) {
		const b = tool(name, d, click);
		b.dataset.key = key;
		b.setAttribute("aria-keyshortcuts", key);
		return b;
	}
	/** Nút mở bảng nhỏ để chọn một trong vài thứ, dấu tích nằm ở thứ đang chọn. */
	function picker<T>(b: HTMLButtonElement, about: () => string, items: { v: T; label: () => string; d?: string }[], set: (v: T) => void) {
		const menu = h("div", "menu paper", h("p", "", fixed(about)));
		menu.popover = "auto";
		b.popoverTargetElement = menu;
		const rows = items.map(({ v, label, d }) => {
			const row = button("", () => { menu.hidePopover(); set(v); }, ...(d ? [icon(d)] : []), h("span", "", fixed(label)), icon(ICON.tick));
			menu.append(row);
			return { v, row };
		});
		return { menu, show: (now: T | null) => { for (const r of rows) put(r.row, { ariaPressed: String(r.v === now) }); } };
	}
	/** Một thanh kéo trong bảng Âm thanh; nút bên trái để tắt và bật lại đúng mức cũ. */
	function dial(what: () => string, key: string, on: string, off: string, set: (v: number) => void, loud: number) {
		const slider = h("input", "slider"), b = knob(() => "", key, on, () => turn(now > 0 ? 0 : loud)), level = h("span"), name = h("strong");
		let now = -1;
		Object.assign(slider, { type: "range", min: "0", max: "1", step: "0.05" });
		const turn = (v: number) => { show(v); set(v); };
		slider.addEventListener("input", () => turn(+slider.value));
		function show(v: number) {
			if (v === now) return;
			now = v;
			if (v > 0) loud = v;
			slider.value = String(v);
			slider.style.setProperty("--fill", `${v * 100}%`);
			b.replaceChildren(icon(v > 0 ? on : off));
			write();
		}
		function write() {
			const s = what();
			text(name, s[0].toUpperCase() + s.slice(1));
			text(level, now > 0 ? `${Math.round(now * 100)}%` : t`Đang tắt`);
			slider.ariaLabel = t`Độ to của ${s}`;
			b.ariaLabel = now > 0 ? t`Tắt ${s}` : t`Bật ${s}`;
		}
		live(write);
		return { el: h("div", "dial", b, h("p", "", name, level), slider), show };
	}
	function sheet(b: HTMLButtonElement, about: () => string, ...kids: Node[]) {
		const menu = h("div", "menu paper", h("p", "", fixed(about)), ...kids);
		menu.popover = "auto";
		b.popoverTargetElement = menu;
		return menu;
	}
	const music = dial(() => t`nhạc nền`, "N", ICON.music, ICON.hush, v => on.music(v), 0.4), volume = dial(() => t`tiếng động`, "T", ICON.sound, ICON.mute, v => on.volume(v), 0.6);
	const soundKnob = knob(() => t`Âm thanh`, "A", ICON.sound), sounds = sheet(soundKnob, () => t`Âm thanh`, music.el, volume.el);
	// Đồ họa: bật tắt từng thứ, rồi tới hai thứ có nhiều mức. Bảng để mở cho sếp chỉnh liền mấy thứ.
	let graphics = GRAPHICS;
	const looks: (() => void)[] = [];
	const flip = (k: "street" | "shadows" | "effects" | "motion", label: () => string, about: () => string) => {
		const row = button("", () => on.graphics({ [k]: !graphics[k] }), h("span", "", fixed(label), h("small", "", fixed(about))), h("i", "switch"));
		looks.push(() => put(row, { ariaPressed: String(graphics[k]) }));
		return row;
	};
	const levels = <K extends "sharp" | "fps">(k: K, label: () => string, items: [Graphics[K], () => string][]) => {
		const rows = items.map(([v, s]) => ({ v, b: button("", () => on.graphics({ [k]: v }), fixed(s)) })), group = h("div", "levels", ...rows.map(r => r.b));
		group.role = "group";
		live(() => { group.ariaLabel = label(); });
		looks.push(() => { for (const r of rows) put(r.b, { ariaPressed: String(r.v === graphics[k]) }); });
		return h("div", "", h("p", "", fixed(label)), group);
	};
	// Màu nền chỉ có nghĩa khi đã tắt phố. Ô đầu theo giờ, ô cuối mở bảng màu của máy.
	const BACKDROPS: [string, () => string][] = [["", () => t`Theo giờ`], ["#f3e3cf", () => t`Kem`], ["#f4c9c4", () => t`Hồng`], ["#bcd9c0", () => t`Xanh lá`], ["#b5d3e8", () => t`Xanh dương`], ["#cbbfe6", () => t`Tím`], ["#26283a", () => t`Tối`]];
	const anyHue = h("input", "swatch-own"), hues = h("div", "hues", ...BACKDROPS.map(([v, name]) => {
		const b = button(v ? "" : "by-hour", () => on.graphics({ backdrop: v }));
		b.style.backgroundColor = v;
		live(() => { b.ariaLabel = b.title = name(); });
		looks.push(() => put(b, { ariaPressed: String(graphics.backdrop === v) }));
		return b;
	}), anyHue);
	anyHue.type = "color";
	anyHue.addEventListener("input", () => on.graphics({ backdrop: anyHue.value }));
	live(() => { anyHue.ariaLabel = anyHue.title = t`Tự chọn màu`; });
	const hueBox = h("div", "", h("p", "", fixed(() => t`Màu nền`)), hues);
	looks.push(() => {
		put(hueBox, { hidden: graphics.street });
		anyHue.classList.toggle("is-on", BACKDROPS.every(([v]) => v !== graphics.backdrop));
		if (graphics.backdrop) put(anyHue, { value: graphics.backdrop });
	});
	const lookKnob = knob(() => t`Đồ họa`, "D", ICON.look), look = sheet(lookKnob, () => t`Đồ họa`,
		flip("street", () => t`Phố xung quanh`, () => t`Đường phố, cây cối, người và xe`), hueBox,
		flip("shadows", () => t`Bóng đổ`, () => t`Bóng của người và đồ đạc`),
		flip("effects", () => t`Hiệu ứng`, () => t`Khói, hơi nước, giấy màu, cánh hoa`),
		flip("motion", () => t`Chuyển động phụ`, () => t`Người rảnh đi chơi, khách ghé, bảng trượt`),
		levels("sharp", () => t`Độ nét`, [[0.65, () => t`Thấp`], [0.8, () => t`Vừa`], [1, () => t`Cao`]]),
		levels("fps", () => t`Số hình mỗi giây`, [[15, () => "15"], [30, () => "30"], [60, () => "60"]]));
	const PARTS: { v: PartOfDay; label: () => string; d: string }[] = [
		{ v: "auto", label: () => t`Theo giờ thật`, d: ICON.clock }, { v: "dawn", label: () => t`Sáng sớm`, d: ICON.dawn }, { v: "day", label: () => t`Ban ngày`, d: ICON.day },
		{ v: "dusk", label: () => t`Chiều tà`, d: ICON.dusk }, { v: "night", label: () => t`Ban đêm`, d: ICON.night },
	];
	const partKnob = knob(() => t`Chọn buổi`, "B", ICON.clock), parts = picker(partKnob, () => t`Buổi trong văn phòng`, PARTS, v => on.partOfDay(v));
	const langKnob = knob(() => t`Ngôn ngữ`, "L", ICON.globe), langs = picker<Lang>(langKnob, () => "Ngôn ngữ / Language", [{ v: "vi", label: () => "Tiếng Việt" }, { v: "en", label: () => "English" }], v => on.lang(v));
	const demoKnob = knob(() => t`Xem thử`, "X", ICON.demo), trials = picker(demoKnob, () => t`Xem thử với nhân viên giả`, [0, 1, 5, 12].map(v => ({ v, label: () => v ? t`${v} người` : t`Phòng trống` })), v => on.demo(v));
	let full = false;
	const fullName = () => full ? t`Thôi toàn màn hình` : t`Toàn màn hình`, fullKnob = knob(fullName, "F11", ICON.full, () => fullscreen());
	const fullscreen = () => { on.fullscreen(!full).catch(say); };
	const tools = h("div", "tools paper", h("div", "", partKnob, lookKnob, soundKnob, langKnob),
		h("div", "", knob(() => t`Nhìn cả phòng`, "P", ICON.home, () => on.home()), knob(() => t`Cửa sổ nhỏ`, "C", ICON.mini, () => on.mini(true)), fullKnob), h("div", "", demoKnob));

	// Dưới
	const note = h("div", "toast");
	note.role = "status";
	const chips = h("div", "chips");
	chips.role = "group";
	live(() => { chips.ariaLabel = t`Nhân viên`; });
	const bar = h("div", "bar paper", chips), tip = h("div", "tip");
	/** Ô của một nhân viên: nút tên, và các thực tập sinh của người đó ngay bên dưới. `wide` là sếp đã mở hết ra xem. */
	interface Unit { el: HTMLElement; btn: HTMLButtonElement; kids: HTMLElement; more: HTMLButtonElement; key: string; wide: boolean }
	const chip = new Map<string, Unit>(), kid = new Map<string, HTMLButtonElement>();
	let noteTimer = 0;
	function toast(s: string) {
		clearTimeout(noteTimer);
		note.textContent = s;
		note.classList.add("is-on");
		noteTimer = window.setTimeout(() => note.classList.remove("is-on"), 2500 + s.length * 40);
	}

	// Bảng bên phải: đầu bảng dùng chung
	const stateDot = h("i"), stateName = h("span"), model = makeModel({ on, say: toast }), name = h("h2"), project = h("span"), swatch = h("i", "swatch"), title = h("p", "title");
	const opener = (cls: string) => button(cls, () => { if (worker) on.openIn(worker.id).catch(say); });
	/** Hình và chữ trên nút theo đúng nơi đang chạy phiên. */
	function sign(b: HTMLButtonElement, w: Worker) {
		if (b.dataset.app === w.app + lang) return;
		b.dataset.app = w.app + lang;
		b.replaceChildren(icon(PLACE[w.app].icon), h("span", "", t(PLACE[w.app].open)));
		b.title = t(PLACE[w.app].about);
	}
	const openSmall = opener("open"), place = h("div", "project", swatch, project, openSmall);
	const length = h("span"), squeeze = button("link", () => {
		if (box.value.trim()) toast(t`Ô nhắn đang có chữ, sếp gửi hoặc xoá trước nhé.`); else draft(COMPACT);
	}, fixed(() => t`Gom gọn`)), meta = h("p", "meta", length, squeeze);
	live(() => { squeeze.title = t`Điền sẵn ${COMPACT}, sếp bấm Gửi mới chạy`; });
	const interns = h("ul", "interns");
	/** Chọn một người, thôi nhắn chung. */
	function go(id: string | null) { group.clear(); on.select(id); }
	function close() {
		const back = chip.get(worker?.id ?? helper?.by.id ?? [...group][0])?.btn;
		go(null);
		back?.focus();
	}

	// Thực tập sinh
	const section = (label: string, ...kids: Node[]) => h("section", "", h("h3", "", fixed(() => t(label))), ...kids);
	const now = h("p", "sentence"), task = h("p"), giver = button("link", () => { if (helper) go(helper.by.id); }), given = h("time"), spent = h("p");
	const mute = h("p", "none"), card = h("div", "scroll", section("Đang làm", now), section("Được giao", task), section("Người giao", giver, given), section("Token", spent), mute);

	// Nhắn chung cho nhiều người: mỗi người một dòng kết quả
	const mates = h("ul", "mates"), team = h("div", "scroll", mates);

	// Ba thẻ của nhân viên
	const doing = h("p", "doing"), talk = makeChat({ on, root, tail: doing, say: toast, foot(s) {
		if (s.state !== "bad") { const label = sentLabel(s); return label ? [h("span", "", label)] : null; }
		return [h("span", "", speak(s.note)), button("link", () => resend(s), t`Gửi lại`), button("link", () => {
			sends = sends.filter(o => o !== s);
			tray.back(s.clips ?? []);
			draft([s.text, box.value].filter(Boolean).join("\n"));
			again();
		}, t`Sửa`)];
	} });
	const git = h("div", "git"), files = h("ul", "files"), changed = h("ul", "files"), changedBox = section("Chưa lưu vào Git", changed);
	const folder = button("open", () => { if (worker) on.openFolder(worker.id).catch(say); }, icon(ICON.folder), fixed(() => t`Mở thư mục`));
	const sum = h("p", "sentence"), finished = h("ol", "steps"), steps = h("ol", "steps");
	const pages: Record<Tab, HTMLElement> = {
		chat: talk.el, project: h("div", "scroll", git, folder, section("File vừa sửa", files), changedBox),
		today: h("div", "scroll", sum, finished, section("Vừa làm", steps)),
	};
	const LABEL: Record<Tab, string> = { chat: "Trò chuyện", project: "Dự án", today: "Hôm nay" }, TABS = Object.keys(LABEL) as Tab[];
	const tabs = h("div", "tabs", ...TABS.map(id => {
		const b = button("", () => openTab(id), fixed(() => t(LABEL[id]))), page = pages[id];
		b.role = "tab"; page.role = "tabpanel"; live(() => { page.ariaLabel = t(LABEL[id]); }); page.tabIndex = 0;
		return b;
	}));
	tabs.role = "tablist";
	let tab: Tab = "chat";
	function openTab(id: Tab) {
		tab = id;
		TABS.forEach((k, i) => {
			put(pages[k], { hidden: !worker || k !== id });
			put(tabs.children[i], { ariaSelected: String(k === id) });
		});
		if (worker) showChat(worker);
		if (id === "project") askProject();
	}

	const sentLabel = (s: Sent) => s.state === "queue" ? t`Chờ gửi` : s.state === "sending" ? t`Đang gửi…` : speak(s.note);
	function showChat(w: Worker) {
		// Lời dài trong bản ngắn bị cắt bớt: riêng câu trả lời cuối thì có bản đầy đủ hơn.
		const end = w.chat.at(-1), turns = end && !end.boss && w.reply.length > end.text.length && w.reply.startsWith(end.text.slice(0, 200)) ? [...w.chat.slice(0, -1), { ...end, text: w.reply }] : w.chat;
		const short = turns.map((t): Message => ({ key: `${t.boss}${t.at}`, at: t.at, boss: t.boss, parts: [{ kind: "text", text: t.text }] }));
		const seen = talk.show(w, sends.filter(s => s.id === w.id), short, tab === "chat" && visible && !root.classList.contains("is-mini"));
		sends = sends.filter(s => s.id !== w.id || seen.has(s));
		const look = STATE[w.action][1], idle = look === "idle";
		put(doing, { hidden: look === "wait", className: `doing ${look}` });
		fill(doing, [idle ? "" : speak(w.sentence)], s => idle ? w.idleSince > 0 ? timed(w.idleSince, t`Đang rảnh`) : h("span", "", t`Đang rảnh`) : h("span", "", w.since > 0 ? `${s}, ` : s, timed(w.since, t`đã làm`)), idle ? w.idleSince : w.since);
		talk.follow();
	}

	// Dự án: hỏi khi mở thẻ, và mỗi 10 giây khi thẻ còn mở
	let asked = 0, askedOf = "";
	function askProject() {
		if (!worker || tab !== "project" || (askedOf === worker.id && Date.now() - asked < 9_500)) return;
		const { id } = worker;
		if (askedOf !== id) { showGit(t`Đang xem thư mục dự án…`); }
		asked = Date.now(); askedOf = id;
		on.project(id).then(p => { if (worker?.id === id) showGit(p); }, e => { if (worker?.id === id) showGit(why(e)); });
	}
	function showGit(p: Project | string) {
		const g = typeof p === "string" ? null : p.git, list = g?.files ?? [], total = (k: "added" | "removed") => list.reduce((n, f) => n + f[k], 0);
		fill(git, typeof p === "string" ? [p] : g ? ["branch", "saved"] : [t`Dự án này không dùng Git nên không xem được thay đổi.`], line => line === "branch"
			? h("p", "", t`Nhánh `, h("strong", "", g!.branch || t`không rõ`), list.length ? t`, ${list.length} file chưa lưu ` : t`, mọi thay đổi đã lưu`, ...(list.length ? [delta(total("added"), total("removed"))] : []))
			: line === "saved" ? h("p", "soft", g!.lastAt ? h("span", "", t`Lưu gần nhất: ${g!.lastCommit}, `, timed(g!.lastAt)) : t`Chưa lưu lần nào`, g!.ahead ? t`. Còn ${g!.ahead} lần lưu chưa đẩy lên mạng.` : "")
			: h("p", "none", line), g);
		put(changedBox, { hidden: !list.length });
		const base = typeof p === "string" ? "" : p.folder;
		// Dự án mới tạo có thể có hàng nghìn file: chỉ kể phần đầu.
		fill(changed, list.slice(0, 40), f => fileRow(f.path, base, f.fresh ? h("span", "delta", h("b", "", t`mới`)) : delta(f.added, f.removed)), base);
		if (list.length > 40 && changed.childElementCount === 40) changed.append(h("li", "none", t`và ${list.length - 40} file nữa`));
	}
	const delta = (added: number, removed: number) => h("span", "delta", h("b", "", `+${added}`), ...(removed ? [h("i", "", `−${removed}`)] : []));
	function fileRow(path: string, base: string, tail: Node): HTMLLIElement {
		const parts = path.split(/[\\/]/), file = parts.pop()!, top = base.split(/[\\/]/).filter(Boolean);
		const dir = top.every((p, i) => p.toLowerCase() === parts[i]?.toLowerCase()) ? parts.slice(top.length) : parts;
		const b = button("", () => on.openFile(path).catch(say), h("strong", "", file), h("small", "", (dir.length > 3 ? "…/" : "") + dir.slice(-3).join("/")), tail);
		b.title = path;
		return h("li", "", b);
	}

	// Ô nhắn: chữ đang gõ giữ riêng từng người (nhắn chung có bản riêng), tin gửi đi xếp hàng vì phía sau chỉ điền được từng tin một
	const drafts = new Map<string, string>();
	let sends: Sent[] = [], pumping = false, picks: string[] = [], picked = 0, menuOff = false;
	const waitText = h("p"), waitTime = h("time"), openBig = opener("open main"), waitBox = h("div", "waitbox", h("p", "", h("strong", "", fixed(() => t`Đang chờ sếp`)), waitTime), waitText, openBig);
	const box = h("textarea"), tray = makeTray({ on, key: () => draftKey(), drop: panel, box, say: toast, changed: showTalk });
	const send = h("button", "send", icon(ICON.send), fixed(() => t`Gửi`)), help = h("p", "help"), commands = h("ul", "commands paper"), phrases = h("div", "phrases");
	// Nút riêng chứ không đổi vai nút Gửi như bên tiện ích: bấm Gửi hai lần liền tay sẽ thành dừng việc.
	const BUSY = new Set<string>(["think", "read", "write", "command", "web", "delegate", "error"]);
	const halting = new Set<string>(), halt = button("halt", () => void stopWork(), icon(ICON.stop), fixed(() => t`Dừng`));
	const form = h("form", "compose", commands, phrases, h("div", "field", tray.el, box, tray.pick, h("span", "gap"), halt, send), help), foot = h("div", "base", waitBox, form);
	box.rows = 1;
	box.setAttribute("aria-autocomplete", "list");
	box.setAttribute("aria-controls", commands.id = "commands");
	box.setAttribute("aria-describedby", help.id = "compose-help");
	send.type = "submit";
	commands.role = "listbox";
	live(() => { commands.ariaLabel = t`Lệnh hay dùng`; });
	commands.addEventListener("pointerdown", e => e.preventDefault()); // giữ tiêu điểm trong ô
	const draftKey = () => group.size ? "*" : worker?.id ?? "";
	const reach = (w: Worker) => !w.locked || trial;
	/** Những người sẽ nhận tin đang gõ. */
	const targets = () => (group.size ? crowd.filter(w => group.has(w.id)) : worker ? [worker] : []).filter(reach);

	// Câu nhắn nhanh: bấm là gửi; bấm "Sửa câu" thì thêm, xoá được
	let own = quick.list, editing = false;
	const phrasing = () => own ?? QUICK.map(s => t(s)), learn = (list: string[]) => { own = list; quick.save(list); };
	const fresh = h("input");
	fresh.maxLength = 200;
	live(() => { Object.assign(fresh, { placeholder: t`Câu mới…`, ariaLabel: t`Câu nhắn nhanh mới` }); });
	const addPhrase = () => { const s = fresh.value.trim(); if (s && !phrasing().includes(s)) learn([...phrasing(), s]); fresh.value = ""; showPhrases(); fresh.focus(); };
	fresh.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); addPhrase(); } else if (e.key === "Escape") { e.stopPropagation(); editing = false; showPhrases(); } });
	phrases.addEventListener("wheel", e => { phrases.scrollLeft += e.deltaX || e.deltaY; }, { passive: true });
	function showPhrases() {
		const can = targets().length > 0;
		put(phrases, { hidden: !can || worker?.action === "wait" }); // đang chờ cấp quyền thì bên đó chưa nhận tin
		const edit = (open: boolean) => { editing = open; showPhrases(); if (open) fresh.focus(); };
		fill(phrases, [...phrasing(), ""], s => {
			if (!s) return editing ? h("span", "adding", fresh, button("link", addPhrase, t`Thêm`), button("link", () => edit(false), t`Xong`)) : button("link", () => edit(true), t`Sửa câu`);
			if (!editing) return button("phrase", () => submit(s), s);
			const b = button("phrase is-cut", () => { learn(phrasing().filter(o => o !== s)); showPhrases(); }, s, icon(ICON.close));
			b.ariaLabel = t`Xoá câu ${s}`;
			return b;
		}, editing);
	}

	function showCommands() {
		const q = box.value.toLowerCase(), exact = COMMANDS.some(([c]) => c === q);
		const on = !menuOff && !exact && !box.disabled && document.activeElement === box && /^\/\S*$/.test(q);
		const next = on ? COMMANDS.filter(([c]) => c.startsWith(q)) : [];
		if (next.map(c => c[0]).join() !== picks.join()) {
			picks = next.map(c => c[0]); picked = 0;
			commands.replaceChildren(...next.map(([c, about], i) => {
				const li = h("li", "", h("strong", "", c), t(about));
				li.role = "option"; li.id = `command-${i}`;
				li.addEventListener("click", () => draft(c));
				return li;
			}));
		}
		put(commands, { hidden: !picks.length });
		[...commands.children].forEach((li, i) => put(li, { ariaSelected: String(i === picked) }));
		if (picks.length) box.setAttribute("aria-activedescendant", `command-${picked}`); else box.removeAttribute("aria-activedescendant");
	}
	/** Điền sẵn vào ô, không gửi. */
	function draft(words: string) {
		drafts.set(draftKey(), words);
		showTalk();
		box.focus();
	}
	/** Chỉ chạm vào ô khi chữ khác bản nháp, nên con trỏ và chữ đang ghép dấu còn nguyên. */
	function showTalk() {
		const words = drafts.get(draftKey()) ?? "", to = targets(), can = to.length > 0, label = group.size ? t`${to.length} người` : who(worker?.id ?? "");
		if (box.value !== words) box.value = words;
		put(box, { disabled: !can, ariaLabel: t`Nhắn cho ${label}`, placeholder: !can ? t`Không nhắn được từ đây` : worker?.action === "wait" ? t`Trả lời bên ${t(PLACE[worker.app].name)} trước đã` : t`Nhắn cho ${label}…` });
		put(send, { disabled: !can || !words.trim() && !tray.count });
		put(halt, { hidden: !can || !worker || group.size > 0 || !BUSY.has(worker.action) || !["rscode", "vscode"].includes(worker.app), disabled: halting.has(worker?.id ?? "") });
		tray.show(can);
		text(help, !can ? `${speak(worker?.locked || "Những phiên này chỉ xem được")}.`
			: trial ? t`Xem thử: nhân viên giả trả lời cho vui, không gửi đi đâu.`
			: t`Enter gửi, Shift+Enter xuống dòng, / ra lệnh`);
		showCommands();
		showPhrases();
	}
	async function stopWork() {
		if (!worker || halting.has(worker.id)) return;
		const { id } = worker;
		halting.add(id);
		showTalk();
		try { await on.stop(id); toast(t`${who(id)} đã dừng việc đang làm`); } catch (e) { toast(speak(fault(e))); }
		halting.delete(id);
		showTalk();
	}
	/** Vẽ lại chỗ hiện kết quả gửi. */
	function again() {
		if (worker) showChat(worker);
		else if (group.size) showTeam();
	}
	/** Không có `words` thì gửi chữ trong ô. */
	function submit(words?: string) {
		const to = targets(), said = (words ?? box.value).trim();
		if (!to.length || !said && (words !== undefined || !tray.count)) return;
		const clips = words === undefined ? tray.take() : [];
		for (const w of to) sends.push({ id: w.id, at: Date.now(), text: said, state: "queue", note: "", clips });
		if (words === undefined) drafts.delete(draftKey());
		showTalk();
		if (worker) openTab("chat");
		again();
		if (worker) talk.toEnd();
		void pump();
	}
	function resend(s: Sent) {
		sends = [...sends.filter(o => o !== s), Object.assign(s, { at: Date.now(), state: "queue", note: "" })];
		again();
		void pump();
	}
	async function pump() {
		if (pumping) return;
		pumping = true;
		for (let s: Sent | undefined; (s = sends.find(o => o.state === "queue"));) {
			const one = s;
			one.state = "sending";
			again();
			try {
				const paths: string[] = [];
				for (const c of one.clips ?? []) paths.push(await tray.store(c));
				await on.reply(one.id, [one.text, ...paths].filter(Boolean).join("\n"));
				Object.assign(one, { state: "sent", note: "Đã tới" });
				setTimeout(() => { if (one.state === "sent") one.note = ""; again(); }, 4000);
			} catch (e) {
				Object.assign(one, { state: "bad", note: fault(e) });
				// Tin sau thường dựa vào tin trước: không để nó tới trước.
				for (const o of sends) if (o.id === one.id && o.state === "queue") Object.assign(o, { state: "bad", note: "Chưa gửi vì tin trước bị kẹt." });
				if (worker?.id !== one.id && !group.has(one.id)) toast(t`Tin cho ${who(one.id)} chưa gửi được: ${speak(one.note)}`);
			}
			again();
		}
		pumping = false;
	}
	form.addEventListener("submit", e => { e.preventDefault(); box.focus(); submit(); });
	box.addEventListener("input", () => {
		drafts.set(draftKey(), box.value);
		menuOff = false;
		showTalk();
	});
	box.addEventListener("focus", showCommands);
	box.addEventListener("blur", showCommands);
	// Bộ gõ tiếng Việt của Windows giữ phím Enter để chốt chữ đang ghép dấu: chốt xong thì gửi luôn, khỏi bấm lần hai.
	let composing = false, enter = false;
	const settle = () => { if (enter && !composing) { enter = false; submit(); } };
	box.addEventListener("compositionstart", () => { composing = true; });
	box.addEventListener("compositionend", () => { composing = false; setTimeout(settle); });
	box.addEventListener("beforeinput", e => { if (enter && (e.inputType === "insertLineBreak" || e.inputType === "insertParagraph")) e.preventDefault(); });
	box.addEventListener("keydown", e => {
		const isEnter = (e.key === "Enter" || e.code === "Enter" || e.code === "NumpadEnter") && !e.shiftKey;
		if (e.isComposing || e.keyCode === 229) {
			if (isEnter) { enter = true; setTimeout(settle, 80); }
			return;
		}
		const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
		if (picks.length && !e.ctrlKey && (step || e.key === "Tab" || e.key === "Escape" || isEnter)) {
			e.preventDefault(); e.stopPropagation();
			if (step) picked = (picked + step + picks.length) % picks.length;
			else if (e.key === "Escape") menuOff = true;
			else return draft(picks[picked]);
			showCommands();
		} else if (isEnter) { e.preventDefault(); enter = false; submit(); }
	});

	panel.append(size.grip,
		h("div", "top", h("p", "state", stateDot, stateName, model.el), name, place, title, meta, h("div", "corner", size.grow, tool(() => t`Đóng`, ICON.close, close))),
		interns, tabs, ...Object.values(pages), card, team, foot);
	live(() => { panel.ariaLabel = t`Người đang xem`; });
	panel.inert = true;
	openTab("chat");

	// Phím tắt
	function next(step: number) {
		const ids = [...chips.children].map(el => (el as HTMLElement).dataset.id!), at = ids.indexOf(worker?.id ?? helper?.by.id ?? "");
		if (ids.length) go(ids[at < 0 ? (step > 0 ? 0 : ids.length - 1) : (at + step + ids.length) % ids.length]);
	}
	document.addEventListener("keydown", e => {
		if (e.key === "F11") { e.preventDefault(); if (!e.repeat) fullscreen(); return; }
		if (root.classList.contains("is-mini") || root.querySelector(":popover-open, dialog[open]") || e.isComposing) return;
		const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLMediaElement, plain = !e.ctrlKey && !e.altKey && !e.metaKey;
		const hot = !typing && plain && !e.shiftKey && !e.repeat && [...root.querySelectorAll<HTMLElement>("[data-key]")].find(b => b.dataset.key === e.key.toUpperCase());
		if (e.key === "Escape" && (opened() || full)) { if (opened() && size.big) size.big = false; else if (opened()) close(); else fullscreen(); }
		else if (hot) hot.click();
		else if (e.key === "Tab" && e.ctrlKey) next(e.shiftKey ? -1 : 1);
		else if (!typing && plain && (e.key === "ArrowRight" || e.key === "ArrowLeft")) next(e.key === "ArrowRight" ? 1 : -1);
		else if (!typing && plain && e.key === "/") {
			if (!worker && !group.size) { const id = helper?.by.id ?? needs[0]?.w.id; if (id) go(id); else next(1); }
			box.focus();
		} else return;
		e.preventDefault();
	});

	// Cửa sổ nhỏ
	const strip = h("div", "strip", h("span", "grip"), tool(() => t`Về cửa sổ lớn`, ICON.big, () => on.mini(false)));
	strip.setAttribute("data-tauri-drag-region", "");
	const miniCount = h("span"), miniNeed = h("strong", "waiting"), pill = h("p", "pill paper", miniNeed, miniCount);

	root.append(h("div", "stage", h("div", "left", head, fake), tools, h("div", "bottom", note, bar)), tip, parts.menu, look, sounds, langs.menu, trials.menu, model.menu, book, panel, strip, pill);

	setInterval(() => {
		if (document.hidden || !visible) return;
		for (const t of root.querySelectorAll("time")) if (t.dataset.at) retime(t);
		showNeeds();
		askProject();
	}, 5_000);

	function showTeam() {
		const list = crowd.filter(w => group.has(w.id)).map(w => ({ id: w.id, name: who(w.id), project: t(w.project), app: w.app, look: STATE[w.action][1], can: reach(w), sent: sends.findLast(s => s.id === w.id) }));
		fill(mates, list, m => {
			const s = m.sent, bad = s?.state === "bad", row = h("li", "", h("i", `dot ${m.look}`), h("strong", "", m.name), h("span", "", icon(PLACE[m.app].icon), m.project),
				h("small", bad || !m.can ? "is-bad" : "", !m.can ? t`Chỉ xem được, sẽ không nhận tin` : !s ? t`Sẽ nhận tin` : s.state === "sent" ? t`Đã tới` : sentLabel(s)));
			// Dòng dựng từ bản sao, nên tìm lại đúng tin thật để gửi lại.
			if (bad) row.append(button("link", () => { const real = sends.findLast(o => o.id === m.id); if (real) resend(real); }, t`Gửi lại`));
			return row;
		});
	}
	function showPanel() {
		const one = worker ?? helper?.i, base = worker ?? helper?.by, many = group.size > 0;
		root.classList.toggle("is-open", opened());
		put(panel, { inert: !opened() });
		if (!worker) talk.hide();
		if (!opened() && size.big) size.big = false;
		for (const el of [tabs, meta]) put(el, { hidden: !worker });
		for (const k of TABS) put(pages[k], { hidden: !worker || k !== tab });
		put(interns, { hidden: !worker?.interns.length });
		put(card, { hidden: !helper }); put(team, { hidden: !many }); put(place, { hidden: many });
		put(foot, { hidden: !worker && !many });
		put(waitBox, { hidden: worker?.action !== "wait" });
		put(openSmall, { hidden: !worker || worker.action === "wait", disabled: !!worker?.locked });
		if (worker) { sign(openSmall, worker); sign(openBig, worker); }
		if (many) {
			put(stateDot, { className: "" });
			text(stateName, t`Nhắn chung`); model.show(null, false); text(name, t`${group.size} người`);
			text(title, t`Ctrl và bấm vào tên ở thanh dưới để thêm hay bớt người.`);
			showTalk();
			showTeam();
			return;
		}
		if (!one || !base) return;
		const [label, look] = STATE[one.action], color = projectColor(base.project);
		put(stateDot, { className: `dot ${look}` });
		text(stateName, t(label)); text(name, who(one.id)); text(project, t(base.project));
		if (swatch.dataset.color !== color) { swatch.dataset.color = color; swatch.style.background = color; }
		if (helper) {
			const { i, by } = helper;
			model.show(null, false);
			text(title, t`Thực tập sinh, ${kindName(i.kind)}`);
			text(spent, i.tokens ? t`Đã tiêu ${tokenText(i.tokens)}` : t`Chưa rõ đã tiêu bao nhiêu token`);
			text(now, speak(i.sentence || label));
			text(task, i.job || t`Không rõ việc gì`);
			text(giver, who(by.id));
			if (i.since > 0) timed(i.since, t`nhận việc được`, given); else { delete given.dataset.at; text(given, ""); }
			text(mute, t`Thực tập sinh không nhận tin trực tiếp. Muốn dặn gì thì nhắn cho ${who(by.id)}.`);
			return;
		}
		const w = worker!;
		model.show(w, reach(w));
		text(title, w.title);
		put(meta, { hidden: !w.tokens });
		text(length, t`Trò chuyện dài ${tokenText(w.tokens)}`);
		put(squeeze, { hidden: w.tokens <= LONG_TALK || !reach(w) });
		fill(interns, w.interns.map(i => ({ id: i.id, name: who(i.id), kind: kindName(i.kind), look: STATE[i.action][1], spent: tokenShort(i.tokens) })), i =>
			h("li", "", button("", () => go(i.id), h("i", `dot ${i.look}`), h("strong", "", i.name), h("span", "", i.kind), h("small", "", i.spent))));
		fill(files, w.files, f => fileRow(f.path, w.cwd, h("span", "when", f.times > 1 ? t`${f.times} lần, ` : "", timed(f.at))), w.cwd, t`Chưa thấy sửa file nào gần đây.`);
		const mine = journal.filter(d => d.id === w.id);
		text(sum, mine.length ? t`Xong ${mine.length} việc, làm tổng cộng ${span(mine.reduce((n, d) => n + d.ms, 0))}` : t`Hôm nay chưa xong việc nào.`);
		fill(finished, mine, d => h("li", "", h("span", "", d.ask || t`Không rõ sếp đã nhờ gì`), h("small", "", `${hour(d.at)}, ${span(d.ms)}`)));
		// Bước mới nhất trùng với việc đang làm thì đã nằm ở cuối trò chuyện rồi.
		fill(steps, w.steps.filter((s, i) => i || s.text !== w.sentence), s => h("li", "", h("span", "", past(s.text)), timed(s.at)), 0, t`Chưa làm bước nào.`);
		if (w.action === "wait") {
			put(openBig, { hidden: !!w.locked });
			text(waitText, speak(w.sentence) + (!w.locked ? "" : t`. Sếp mở cửa sổ đang chạy phiên này để trả lời.`));
			timed(w.steps[0]?.at || w.since, t`chờ`, waitTime);
		}
		showTalk();
		showChat(w);
		askProject();
	}

	/** Ctrl và bấm: thêm hay bớt người nhận tin chung, tính cả người đang xem. */
	function toggleMate(id: string) {
		if (!group.size && worker && worker.id !== id) group.add(worker.id);
		if (!group.delete(id)) group.add(id);
		on.select(null);
	}
	const MOST = 4;
	function showChips(workers: Worker[]) {
		const here = new Map(workers.map(w => [w.id, w])), young = new Set(workers.flatMap(w => w.interns.map(i => i.id)));
		let moved = false;
		for (const [id, c] of chip) if (!here.has(id)) { c.el.remove(); chip.delete(id); moved = true; }
		for (const id of kid.keys()) if (!young.has(id)) kid.delete(id);
		for (const w of workers) {
			let c = chip.get(w.id);
			if (!c) {
				const btn = h("button", "chip"), kids = h("div", "kids"), el = h("div", "unit", btn, kids);
				btn.type = "button";
				el.dataset.id = w.id;
				btn.addEventListener("click", e => { if (e.ctrlKey) toggleMate(w.id); else go(selected === w.id ? null : w.id); });
				const unit: Unit = { el, btn, kids, more: button("kid rest", () => { unit.wide = !unit.wide; showChips(crowd); }), key: "", wide: false };
				chip.set(w.id, c = unit);
			}
			const name = who(w.id), [label, look] = STATE[w.action], at = PLACE[w.app], on = selected === w.id || group.has(w.id), key = [name, w.project, look, on, w.app, lang].join("|");
			if (c.key !== key) {
				c.key = key;
				moved = true;
				c.btn.classList.toggle("is-wait", look === "wait");
				put(c.btn, { ariaPressed: String(on), ariaLabel: [name, t(w.project), t(label), t(at.name)].join(", "), title: t`${t(at.about)}. Giữ Ctrl và bấm để nhắn chung nhiều người` });
				c.btn.replaceChildren(h("i", `dot ${look}`), icon(at.icon), h("span", "", name), h("span", "where", look === "wait" ? t`chờ sếp` : t(w.project)));
			}
			const all = w.interns, some = gather(all, selected, c.wide ? Infinity : MOST);
			// Nút cũ dùng lại, để thực tập sinh đổi việc liên tục mà con trỏ và bàn phím vẫn ở yên trên nút.
			const row = some.show.map(i => {
				let b = kid.get(i.id);
				if (!b) kid.set(i.id, b = button("kid", () => go(selected === i.id ? null : i.id), h("i"), h("span"), h("small")));
				const [doing, look] = STATE[i.action], name = who(i.id);
				put(b.firstElementChild!, { className: `dot ${look}` });
				text(b.children[1], name); text(b.lastElementChild!, tokenShort(i.tokens));
				put(b, { ariaPressed: String(selected === i.id), ariaLabel: t`${name}, thực tập sinh của ${who(w.id)}, ${t(doing)}` });
				return b;
			});
			if (all.length > MOST) {
				text(c.more, some.more ? `+${some.more}` : t`Thu gọn`);
				put(c.more, { ariaLabel: some.more ? t`Xem đủ ${all.length} thực tập sinh của ${name}` : t`Thu gọn`, ariaExpanded: String(c.wide) });
				row.push(c.more);
			} else c.wide = false;
			if (row.length !== c.kids.childElementCount || row.some((b, i) => c.kids.children[i] !== b)) { moved = true; c.kids.replaceChildren(...row); }
		}
		// Ai chờ sếp đứng đầu, còn lại giữ nguyên chỗ để khỏi bấm nhầm.
		const waits = (id: string) => here.get(id)!.action === "wait" ? 0 : 1, focus = document.activeElement;
		[...chip].sort(([a], [b]) => waits(a) - waits(b)).forEach(([, { el }], i) => { if (chips.children[i] !== el) chips.insertBefore(el, chips.children[i] ?? null); });
		// Dời nút trong DOM làm mất tiêu điểm bàn phím.
		if (focus !== document.activeElement && focus instanceof HTMLElement && chips.contains(focus)) focus.focus({ preventScroll: true });
		if (moved) fitChips();
		showTip();
	}
	/** Chật thì bỏ tên dự án trước, vẫn chật nữa mới phải cuộn ngang. Người đang xem luôn nằm trong tầm mắt. */
	function fitChips() {
		chips.classList.remove("is-tight");
		chips.classList.toggle("is-tight", chips.scrollWidth > chips.clientWidth);
		chips.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
		fade();
	}
	new ResizeObserver(fitChips).observe(bar.parentElement!);
	chips.addEventListener("wheel", e => { chips.scrollLeft += e.deltaX || e.deltaY; }, { passive: true });
	/** Trỏ vào thực tập sinh: đang làm gì, ai giao. */
	function showTip() {
		const b = chips.querySelector<HTMLElement>(".kid:hover, .kid:focus-visible"), id = b && [...kid].find(([, k]) => k === b)?.[0], by = id && crowd.find(w => w.interns.some(i => i.id === id));
		tip.classList.toggle("is-on", !!by);
		if (!b || !by) return;
		const i = by.interns.find(i => i.id === id)!;
		fill(tip, [[who(i.id), speak(i.sentence || STATE[i.action][0])], [t`${who(by.id)} giao`, i.job || t`không rõ việc gì`], ...(i.tokens ? [[t`Đã tiêu`, tokenText(i.tokens)]] : [])], ([a, s]) => h("p", "", h("strong", "", a), ` ${s}`));
		const at = b.getBoundingClientRect(), half = tip.offsetWidth / 2 + 8;
		tip.style.left = `${Math.max(half, Math.min(innerWidth - half, at.left + at.width / 2))}px`;
		tip.style.bottom = `${innerHeight - bar.getBoundingClientRect().top + 8}px`;
	}
	/** Mờ dần ở mép còn ô bị khuất, để biết là cuộn được. */
	function fade() {
		chips.style.setProperty("--l", chips.scrollLeft > 2 ? "26px" : "0px");
		chips.style.setProperty("--r", chips.scrollWidth - chips.clientWidth - chips.scrollLeft > 2 ? "26px" : "0px");
	}
	chips.addEventListener("scroll", fade, { passive: true });
	for (const e of ["pointerover", "pointerout", "focusin", "focusout", "scroll"]) chips.addEventListener(e, showTip, { passive: true });

	// Đang giữ chuột trong giao diện thì chưa đổi gì, để nút không chạy khỏi con trỏ trước khi bấm xong.
	let pressing = false, later: Parameters<UiView["show"]> | null = null;
	const release = () => { pressing = false; if (later) show(...later); };
	root.addEventListener("pointerdown", () => { pressing = true; });
	for (const e of ["pointerup", "pointercancel", "blur"]) addEventListener(e, () => { if (pressing) setTimeout(release); }, true);
	document.addEventListener("click", () => { pressing = false; }, true);

	function show(...args: Parameters<UiView["show"]>) {
		if (pressing) { later = args; return; }
		later = null;
		const [office, people, o] = args, all = crowd = office.workers, busy = all.filter(w => STATE[w.action][1] === "work").length;
		names = people; journal = office.journal; visible = office.visible; trial = o.demo !== null;
		const helpers = all.reduce((n, w) => n + w.interns.length, 0);
		const line = !all.length ? t`Chưa có ai đi làm` : t`${all.length} người` + (busy ? t`, ${busy} đang làm` : all.every(w => w.action === "idle") ? t`, đang rảnh` : "") + (helpers ? t`, ${helpers} thực tập sinh` : "");
		text(count, line);
		text(miniCount, (trial ? t`Xem thử: ` : "") + line);
		const total = trial ? journal.length : office.stats.done;
		text(bookLabel, !total ? t`Nhật ký hôm nay` : office.stats.atLeast ? t`Hôm nay xong hơn ${total} việc` : t`Hôm nay xong ${total} việc`);
		put(hint, { hidden: all.length > 0 || trial });
		put(fake, { hidden: !trial });
		put(bar, { hidden: !all.length });
		root.classList.toggle("is-mini", o.mini);
		trials.show(o.demo); parts.show(o.partOfDay); langs.show(lang);
		const part = PARTS.find(p => p.v === o.partOfDay)!;
		if (partKnob.dataset.now !== part.v + lang) { partKnob.dataset.now = part.v + lang; partKnob.replaceChildren(icon(part.d)); partKnob.ariaLabel = part.v === "auto" ? t`Chọn buổi, đang theo giờ thật` : t`Chọn buổi, đang là ${part.label().toLowerCase()}`; }
		if (full !== o.fullscreen) { full = o.fullscreen; fullKnob.ariaLabel = fullName(); fullKnob.replaceChildren(icon(full ? ICON.unfull : ICON.full)); }
		volume.show(o.volume); music.show(o.music);
		const loud = String(o.volume > 0 || o.music > 0);
		if (soundKnob.dataset.now !== loud) { soundKnob.dataset.now = loud; soundKnob.replaceChildren(icon(loud === "true" ? ICON.sound : ICON.mute)); }
		graphics = o.graphics;
		for (const f of looks) f();
		root.classList.toggle("is-quiet", !graphics.motion);
		for (const id of group) if (!all.some(w => w.id === id)) group.delete(id);
		if (o.selected || o.mini) group.clear();
		if (selected !== o.selected) { selected = o.selected; tab = "chat"; }
		worker = all.find(w => w.id === selected) ?? null;
		const by = worker ? undefined : all.find(w => w.interns.some(i => i.id === selected));
		helper = by ? { by, i: by.interns.find(i => i.id === selected)! } : null;
		TABS.forEach((k, i) => put(tabs.children[i], { ariaSelected: String(k === tab) }));
		showChips(all);
		showNeeds();
		showPanel();
		showBook();
	}
	return {
		show, toast,
		get panelWidth() { return opened() && !root.classList.contains("is-mini") ? size.width : 0; },
	};
}
