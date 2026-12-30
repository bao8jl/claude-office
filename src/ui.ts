import "./style.css";
import type { Person, Project, UiActions, UiView } from "./contract.ts";
import type { Action, Done, Intern, Worker } from "./types.ts";
import { Inbox, kindName, modelName, tokenText, weave, type Line, type Need, type Sent } from "./inbox.ts";
import { projectColor } from "./scene/palette.ts";

const ICON = {
	sound: "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11",
	mute: "M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4ZM16 9.7l4.6 4.6M20.6 9.7 16 14.3",
	mini: "M4 5.5h16v13H4ZM12 12h5v3.5h-5Z",
	demo: "M2.8 12S6 6 12 6s9.2 6 9.2 6-3.2 6-9.2 6-9.2-6-9.2-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
	home: "M4 9V4.5h4.5M15.5 4.5H20V9M20 15v4.5h-4.5M8.5 19.5H4V15",
	close: "m6 6 12 12M18 6 6 18",
	out: "M10 5H5.5v13.5H19V14M13.5 4.5h6v6M19.5 4.5 11 13",
	send: "M4.5 12 20 4.5 15 20l-3.5-6.5ZM11.5 13.5 20 4.5",
	copy: "M9 8.5h10.5V20H9ZM15 8.5V4H4.5v11.5H9",
	book: "M12 6.5C10 5 7 4.6 4 5v13.5c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5ZM12 6.5V20",
	folder: "M3.5 6h6l2 2.5h9V19h-17Z",
	music: "M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
	hush: "M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM3.5 3.5l17 17",
	big: "M14 4.5h5.5V10M19.5 4.5 13 11M10 19.5H4.5V14M4.5 19.5 11 13",
};
const STATE: Record<Action, [name: string, look: "work" | "wait" | "error" | "idle" | "unknown"]> = {
	think: ["Đang nghĩ", "work"], read: ["Đang đọc", "work"], write: ["Đang viết", "work"], command: ["Đang chạy máy", "work"],
	web: ["Đang tra mạng", "work"], delegate: ["Đang giao việc", "work"], wait: ["Chờ sếp", "wait"], error: ["Gặp lỗi", "error"],
	idle: ["Đang rảnh", "idle"], unknown: ["Chưa rõ", "unknown"],
};
/** Lệnh hay dùng khi gõ "/"; chạy trong RSCode, ở đây chỉ điền chữ. */
const COMMANDS: [string, string][] = [
	["/compact", "Gom gọn cuộc trò chuyện"], ["/clear", "Quên hết, bắt đầu lại"], ["/context", "Xem bộ nhớ còn bao nhiêu"],
	["/review", "Soát lại mã vừa sửa"], ["/init", "Viết sổ tay cho dự án"],
];
/** Câu nhắn nhanh lúc sếp chưa tự đặt câu nào. */
const QUICK = ["Làm tiếp đi", "Tóm tắt đang tới đâu", "Kiểm tra lại giúp"];
const COMPACT = "/compact", LONG_TALK = 300_000;
/** Bảng rộng 340 cộng lề 16; style.css đọc lại qua --panel. */
const PANEL = 356;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	if (cls) el.className = cls;
	el.append(...kids);
	return el;
}
function icon(d: string): SVGSVGElement {
	const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	path.setAttribute("d", d);
	svg.append(path);
	return svg;
}
function button(cls: string, click: () => void, ...kids: (Node | string)[]): HTMLButtonElement {
	const b = h("button", cls, ...kids);
	b.type = "button";
	b.addEventListener("click", click);
	return b;
}
function tool(name: string, d: string, click: () => void): HTMLButtonElement {
	const b = button("tool", click, icon(d));
	b.ariaLabel = name;
	return b;
}
/** Chỉ ghi khi khác, để chữ đang bôi đen và chỗ đang cuộn không mất, và trình duyệt khỏi tính lại trang. */
function put<T extends Element>(el: T, o: Partial<T>) {
	for (const k in o) if (el[k] !== o[k]) el[k] = o[k]!;
}
const text = (el: Element, s: string) => put(el, { textContent: s });
/** Chữ thời gian tự chạy: có `lead` thì là đã kéo dài bao lâu ("chờ 3 phút"), không thì là "3 phút trước". */
function timed(at: number, lead = "", t = h("time")): HTMLTimeElement {
	t.dataset.at = String(at);
	if (lead) t.dataset.lead = lead;
	return retime(t);
}
function retime(t: HTMLTimeElement): HTMLTimeElement {
	const at = +t.dataset.at!, { lead } = t.dataset;
	text(t, !lead ? ago(at) : at > 0 ? `${lead} ${span(Date.now() - at)}` : "");
	return t;
}
const filled = new WeakMap<Element, string>();
/** Dựng lại danh sách chỉ khi nội dung (hay `also`) đổi; danh sách trống thì hiện câu `none`. */
function fill<T>(list: HTMLElement, items: T[], make: (item: T) => HTMLElement, also: unknown = 0, none = "") {
	const src = JSON.stringify([items, also]);
	if (filled.get(list) === src) return;
	filled.set(list, src);
	if (!items.length && none) list.replaceChildren(h("li", "none", none));
	else list.replaceChildren(...items.map(make));
}

function span(ms: number): string {
	const m = Math.floor(ms / 60_000), hours = Math.floor(m / 60);
	return m < 1 ? "dưới 1 phút" : m < 60 ? `${m} phút` : hours < 24 ? `${hours} giờ${m % 60 ? ` ${m % 60} phút` : ""}` : `${Math.floor(hours / 24)} ngày`;
}
const ago = (at: number) => at <= 0 ? "không rõ" : Date.now() - at < 60_000 ? "vừa xong" : `${span(Date.now() - at)} trước`;
const why = (e: unknown) => e instanceof Error ? e.message : String(e);
const hour = (at: number) => new Date(at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
const past = (s: string) => s.replace(/^Đang (.)/u, (_, c: string) => c.toUpperCase());

const INLINE = /(`+)(.+?)\1|\*\*(.+?)\*\*|!?\[([^\]]+)\]\([^)]*\)|\*([^*\s](?:[^*]*[^*\s])?)\*/g;
function inline(s: string): (Node | string)[] {
	const out: (Node | string)[] = [];
	let from = 0;
	for (const m of s.matchAll(INLINE)) {
		out.push(s.slice(from, m.index));
		if (m[2]) out.push(h("code", "", m[2]));
		else if (m[3]) out.push(h("strong", "", ...inline(m[3])));
		else out.push(...inline(m[4] ?? m[5]));
		from = m.index + m[0].length;
	}
	out.push(s.slice(from));
	return out;
}
/** Markdown nhẹ thành nút DOM; chữ lạ chỉ vào bằng nút chữ nên không chạy được mã. */
function markdown(src: string): Node[] {
	const out: HTMLElement[] = [], lines = src.replace(/\r/g, "").split("\n");
	let para: HTMLElement | null = null;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i], fence = /^\s*(```+|~~~+)/.exec(line);
		if (fence || /^\s*\|/.test(line)) {
			const code: string[] = [];
			if (fence) while (++i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i]);
			else {
				while (i < lines.length && /^\s*\|/.test(lines[i])) code.push(lines[i++].trim());
				i--;
			}
			out.push(h("pre", "", code.join("\n")));
			para = null;
			continue;
		}
		const head = /^#{1,6}\s+(.*)/.exec(line), item = /^(\s*)([-*+]|\d+[.)])\s+(.*)/.exec(line);
		if (!line.trim() || /^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) para = null;
		else if (head) { out.push(h("h4", "", ...inline(head[1]))); para = null; }
		else if (item) {
			const ordered = /\d/.test(item[2]), last = out.at(-1);
			const list = last?.tagName === "UL" ? last : h("ul");
			if (list !== last) out.push(list);
			para = h("li", "", h("span", "mark", ordered ? item[2] : "•"), h("span", "", ...inline(item[3])));
			para.style.marginLeft = `${Math.min(3, Math.floor(item[1].replace(/\t/g, "  ").length / 2)) * 14}px`;
			list.append(para);
			para = para.lastElementChild as HTMLElement;
		} else {
			const s = line.trim().replace(/^>\s?/, "");
			if (para) para.append(" ", ...inline(s));
			else out.push(para = h("p", "", ...inline(s)));
		}
	}
	return out;
}

/** Một lời đang hiện trong trò chuyện. */
interface Bit { key: string; sent?: Sent; text: string; mark: string; el: HTMLElement; body: HTMLElement; foot: HTMLElement }
type Tab = "chat" | "project" | "today";

/** `quick`: câu nhắn nhanh sếp đã lưu (chưa có thì dùng câu sẵn) và cách lưu lại khi sếp đổi. */
export function makeUi(on: UiActions, quick: { list?: string[]; save(list: string[]): void }): UiView {
	const root = document.getElementById("ui")!;
	root.style.setProperty("--panel", `${PANEL}px`);
	let selected: string | null = null, trial = false, visible = true, crowd: Worker[] = [], names = new Map<string, Person>(), journal: Done[] = [];
	/** Bảng đang mở cho ai: một nhân viên, một thực tập sinh (cùng người giao việc), hoặc cả nhóm sếp chọn để nhắn chung. */
	let worker: Worker | null = null, helper: { i: Intern; by: Worker } | null = null;
	const group = new Set<string>();
	const opened = () => !!worker || !!helper || group.size > 0;
	const who = (id: string) => names.get(id)?.name ?? "Nhân viên";
	const say = (e: unknown) => toast(why(e));

	// Góc trái: có ai, ai cần sếp, hôm nay xong gì
	const inbox = new Inbox(), count = h("p", "summary"), hint = h("p", "hint", "Mở Claude Code là có người tới ngay.");
	const needHead = h("h2"), needList = h("ul", "needs"), needBox = h("section", "inbox", needHead, needList), bookLabel = h("span");
	const openBook = button("bookmark", () => {}, icon(ICON.book), bookLabel);
	const fake = h("div", "fake", h("strong", "", "XEM THỬ"), h("span", "", "nhân viên giả"), button("", () => on.demo(null), "Thoát"));
	const head = h("header", "head paper", h("h1", "", "Claude Office"), count, hint, needBox, openBook);
	let needs: Need[] = [];
	function showNeeds() {
		needs = inbox.look(crowd, visible ? selected : null, Date.now());
		text(needHead, needs.length ? `Cần sếp: ${needs.length}` : "Không ai đang cần sếp");
		put(needBox, { hidden: !crowd.length, className: needs.length ? "inbox" : "inbox is-calm" });
		put(needList, { hidden: !needs.length });
		text(miniNeed, needs.length ? `${needs.length} cần sếp` : "");
		const rows = needs.map(n => ({ id: n.w.id, name: who(n.w.id), why: n.why, at: n.at, about: (n.why === "done" ? journal.find(d => d.id === n.w.id)?.ask || n.w.title : n.w.sentence) || n.w.project }));
		fill(needList, rows, n => h("li", "", button("", () => go(n.id), h("i", `dot ${n.why}`), h("strong", "", n.name),
			timed(n.at, n.why === "wait" ? "chờ" : n.why === "error" ? "lỗi" : ""), h("small", "", n.why === "done" ? `Xong: ${n.about}` : n.about))));
	}

	// Nhật ký hôm nay
	const filter = h("div", "filter"), done = h("ul", "done"), book = h("div", "book paper", h("h2", "", "Nhật ký hôm nay"), filter, done);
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
			const b = button("", () => { only = p; showBook(); }, p || "Tất cả");
			b.ariaPressed = String(p === only);
			return b;
		}, only);
		fill(done, journal.filter(d => !only || d.project === only), d => {
			const dot = h("i", "swatch"), there = here.includes(d.id);
			dot.style.background = projectColor(d.project);
			const row = button("", () => { book.hidePopover(); go(d.id); }, h("time", "", hour(d.at)), h("strong", "", d.ask || "Không rõ sếp đã nhờ gì"),
				h("small", "", dot, `${[names.get(d.id)?.name, d.project].filter(Boolean).join(", ")}, làm ${span(d.ms)}${there ? "" : ", đã về"}`));
			row.disabled = !there;
			return h("li", "", row);
		}, [here, only], "Hôm nay chưa có việc nào xong.");
	}

	// Góc phải
	function dial(what: string, on: string, off: string, set: (v: number) => void, loud: number) {
		const slider = h("input", "slider"), knob = tool("", on, () => turn(now > 0 ? 0 : loud));
		let now = -1;
		Object.assign(slider, { type: "range", min: "0", max: "1", step: "0.05", ariaLabel: `Độ to của ${what}` });
		const turn = (v: number) => { show(v); set(v); };
		slider.addEventListener("input", () => turn(+slider.value));
		function show(v: number) {
			if (v === now) return;
			now = v;
			if (v > 0) loud = v;
			slider.value = String(v);
			slider.style.setProperty("--fill", `${v * 100}%`);
			knob.ariaLabel = `${v > 0 ? "Tắt" : "Bật"} ${what}`;
			knob.replaceChildren(icon(v > 0 ? on : off));
		}
		return { el: h("div", "sound", slider, knob), show };
	}
	const music = dial("nhạc nền", ICON.music, ICON.hush, v => on.music(v), 0.4), volume = dial("tiếng động", ICON.sound, ICON.mute, v => on.volume(v), 0.6);
	const menu = h("div", "menu paper", h("p", "", "Xem thử với nhân viên giả"));
	menu.popover = "auto";
	const choices = [0, 1, 5, 12].map(n => {
		const b = button("", () => { menu.hidePopover(); on.demo(n); }, n ? `${n} người` : "Phòng trống");
		menu.append(b);
		return { n, b };
	});
	const demo = tool("Xem thử", ICON.demo, () => {});
	demo.popoverTargetElement = menu;
	const tools = h("div", "tools paper", music.el, volume.el, tool("Cửa sổ nhỏ", ICON.mini, () => on.mini(true)), demo, tool("Nhìn cả phòng", ICON.home, () => on.home()));

	// Dưới
	const note = h("div", "toast");
	note.role = "status";
	const chips = h("div", "chips");
	chips.role = "group";
	chips.ariaLabel = "Nhân viên";
	const bar = h("div", "bar paper", chips);
	const chip = new Map<string, { el: HTMLButtonElement; key: string }>();
	let noteTimer = 0;
	function toast(s: string) {
		clearTimeout(noteTimer);
		note.textContent = s;
		note.classList.add("is-on");
		noteTimer = window.setTimeout(() => note.classList.remove("is-on"), 2500 + s.length * 40);
	}

	// Bảng bên phải: đầu bảng dùng chung
	const stateDot = h("i"), stateName = h("span"), model = h("span", "model"), name = h("h2"), project = h("span"), swatch = h("i", "swatch"), title = h("p", "title");
	const opener = (cls: string) => button(cls, () => { if (worker) on.openIn(worker.id).catch(say); }, icon(ICON.out), "Mở trong RSCode");
	const openSmall = opener("open"), place = h("div", "project", swatch, project, openSmall);
	const length = h("span"), squeeze = button("link", () => {
		if (box.value.trim()) toast("Ô nhắn đang có chữ, sếp gửi hoặc xoá trước nhé."); else draft(COMPACT);
	}, "Gom gọn"), meta = h("p", "meta", length, squeeze);
	squeeze.title = `Điền sẵn ${COMPACT}, sếp bấm Gửi mới chạy`;
	const interns = h("ul", "interns");
	/** Chọn một người, thôi nhắn chung. */
	function go(id: string | null) { group.clear(); on.select(id); }
	function close() {
		const back = chip.get(worker?.id ?? helper?.by.id ?? [...group][0])?.el;
		go(null);
		back?.focus();
	}

	// Thực tập sinh
	const section = (label: string, ...kids: Node[]) => h("section", "", h("h3", "", label), ...kids);
	const now = h("p", "sentence"), task = h("p"), giver = button("link", () => { if (helper) go(helper.by.id); }), given = h("time");
	const mute = h("p", "none"), card = h("div", "scroll", section("Đang làm", now), section("Được giao", task), section("Người giao", giver, given), mute);

	// Nhắn chung cho nhiều người: mỗi người một dòng kết quả
	const mates = h("ul", "mates"), team = h("div", "scroll", mates);

	// Ba thẻ của nhân viên
	const talkList = h("ol", "talk"), doing = h("p", "doing"), chat = h("div", "scroll", talkList, doing);
	const git = h("div", "git"), files = h("ul", "files"), changed = h("ul", "files"), changedBox = section("Chưa lưu vào Git", changed);
	const folder = button("open", () => { if (worker) on.openFolder(worker.id).catch(say); }, icon(ICON.folder), "Mở thư mục");
	const sum = h("p", "sentence"), finished = h("ol", "steps"), steps = h("ol", "steps");
	const pages: Record<Tab, HTMLElement> = {
		chat, project: h("div", "scroll", git, folder, section("File vừa sửa", files), changedBox),
		today: h("div", "scroll", sum, finished, section("Vừa làm", steps)),
	};
	const LABEL: Record<Tab, string> = { chat: "Trò chuyện", project: "Dự án", today: "Hôm nay" }, TABS = Object.keys(LABEL) as Tab[];
	const tabs = h("div", "tabs", ...TABS.map(id => {
		const b = button("", () => openTab(id), LABEL[id]), page = pages[id];
		b.role = "tab"; page.role = "tabpanel"; page.ariaLabel = LABEL[id]; page.tabIndex = 0;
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
		if (id === "chat" && stick) toEnd();
		if (id === "project") askProject();
	}

	// Trò chuyện: đang ở cuối thì lời mới tới cuộn theo; đang đọc phía trên hay đang bôi đen thì để yên
	let bits: Bit[] = [], chatOf = "", stick = true;
	const toEnd = () => { chat.scrollTop = chat.scrollHeight; };
	const follow = () => { const s = getSelection(); if (stick && !(s && !s.isCollapsed && chat.contains(s.anchorNode))) toEnd(); };
	chat.addEventListener("scroll", () => { stick = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 28; }, { passive: true });
	new ResizeObserver(follow).observe(chat);
	function copier(words: () => string): HTMLButtonElement {
		const label = h("span", "", "Chép");
		return button("copy", () => {
			navigator.clipboard.writeText(words()).then(() => { label.textContent = "Đã chép"; setTimeout(() => { label.textContent = "Chép"; }, 1500); }, () => toast("Không chép được, sếp bôi đen rồi bấm Ctrl+C nhé."));
		}, icon(ICON.copy), label);
	}
	const sentLabel = (s: Sent) => s.state === "queue" ? "Chờ gửi" : s.state === "sending" ? "Đang gửi…" : s.note;
	function showBit(b: Bit, l: Line, mark: string) {
		if (b.text !== l.text) {
			b.text = l.text;
			b.body.replaceChildren(...(l.boss ? [l.text] : markdown(l.text)));
		}
		if (b.mark === mark) return;
		b.mark = mark;
		const s = l.sent, bad = s?.state === "bad";
		b.foot.classList.toggle("is-bad", bad);
		if (s && bad) b.foot.replaceChildren(h("span", "", s.note), button("link", () => resend(s), "Gửi lại"), button("link", () => { sends = sends.filter(o => o !== s); draft([s.text, box.value].filter(Boolean).join("\n")); again(); }, "Sửa"));
		else b.foot.replaceChildren(s && sentLabel(s) || timed(l.at), ...(l.boss ? [] : [copier(() => b.text)]));
	}
	function showChat(w: Worker) {
		const same = chatOf === w.id;
		if (!same) { chatOf = w.id; stick = true; bits = []; talkList.replaceChildren(); }
		// Lời dài trong trò chuyện bị cắt bớt: riêng câu trả lời cuối thì có bản đầy đủ hơn.
		const end = w.chat.at(-1), turns = end && !end.boss && w.reply.length > end.text.length && w.reply.startsWith(end.text.slice(0, 200)) ? [...w.chat.slice(0, -1), { ...end, text: w.reply }] : w.chat;
		const lines = weave(turns, sends.filter(s => s.id === w.id)), old = bits;
		sends = sends.filter(s => s.id !== w.id || lines.some(l => l.sent === s));
		let moved = !same;
		bits = lines.map(l => {
			const key = `${l.boss}${l.at}`, i = old.findIndex(b => b.key === key || (l.sent && b.sent === l.sent)), mark = l.sent ? l.sent.state + l.sent.note : "-";
			let b = i < 0 ? null : old.splice(i, 1)[0];
			if (!b) {
				const body = h("div", l.boss ? "said" : "reply"), foot = h("div", "foot");
				b = { key, text: "", mark: "", body, foot, el: h("li", `${l.boss ? "boss" : "answer"}${same ? " is-new" : ""}`, body, foot) };
			}
			b.key = key; b.sent = l.sent;
			moved ||= b.text !== l.text || b.mark !== mark;
			showBit(b, l, mark);
			return b;
		});
		for (const b of old) b.el.remove();
		bits.forEach((b, i) => { if (talkList.children[i] !== b.el) talkList.insertBefore(b.el, talkList.children[i] ?? null); });
		const look = STATE[w.action][1], idle = look === "idle";
		put(doing, { hidden: look === "wait", className: `doing ${look}` });
		fill(doing, [idle ? "" : w.sentence], s => idle ? w.idleSince > 0 ? timed(w.idleSince, "Đang rảnh") : h("span", "", "Đang rảnh") : h("span", "", w.since > 0 ? `${s}, ` : s, timed(w.since, "đã làm")), idle ? w.idleSince : w.since);
		if (moved) follow();
	}

	// Dự án: hỏi khi mở thẻ, và mỗi 10 giây khi thẻ còn mở
	let asked = 0, askedOf = "";
	function askProject() {
		if (!worker || tab !== "project" || (askedOf === worker.id && Date.now() - asked < 9_500)) return;
		const { id } = worker;
		if (askedOf !== id) { showGit("Đang xem thư mục dự án…"); }
		asked = Date.now(); askedOf = id;
		on.project(id).then(p => { if (worker?.id === id) showGit(p); }, e => { if (worker?.id === id) showGit(why(e)); });
	}
	function showGit(p: Project | string) {
		const g = typeof p === "string" ? null : p.git, list = g?.files ?? [], total = (k: "added" | "removed") => list.reduce((n, f) => n + f[k], 0);
		fill(git, typeof p === "string" ? [p] : g ? ["branch", "saved"] : ["Dự án này không dùng Git nên không xem được thay đổi."], line => line === "branch"
			? h("p", "", "Nhánh ", h("strong", "", g!.branch || "không rõ"), list.length ? `, ${list.length} file chưa lưu ` : ", mọi thay đổi đã lưu", ...(list.length ? [delta(total("added"), total("removed"))] : []))
			: line === "saved" ? h("p", "soft", g!.lastAt ? h("span", "", `Lưu gần nhất: ${g!.lastCommit}, `, timed(g!.lastAt)) : "Chưa lưu lần nào", g!.ahead ? `. Còn ${g!.ahead} lần lưu chưa đẩy lên mạng.` : "")
			: h("p", "none", line), g);
		put(changedBox, { hidden: !list.length });
		const base = typeof p === "string" ? "" : p.folder;
		// Dự án mới tạo có thể có hàng nghìn file: chỉ kể phần đầu.
		fill(changed, list.slice(0, 40), f => fileRow(f.path, base, f.fresh ? h("span", "delta", h("b", "", "mới")) : delta(f.added, f.removed)), base);
		if (list.length > 40 && changed.childElementCount === 40) changed.append(h("li", "none", `và ${list.length - 40} file nữa`));
	}
	const delta = (added: number, removed: number) => h("span", "delta", h("b", "", `+${added}`), ...(removed ? [h("i", "", `−${removed}`)] : []));
	function fileRow(path: string, base: string, tail: Node): HTMLLIElement {
		const parts = path.split(/[\\/]/), file = parts.pop()!, top = base.split(/[\\/]/).filter(Boolean);
		const dir = top.every((p, i) => p.toLowerCase() === parts[i]?.toLowerCase()) ? parts.slice(top.length) : parts;
		const b = button("", () => on.openFile(path).catch(say), h("strong", "", file), h("small", "", (dir.length > 3 ? "…/" : "") + dir.slice(-3).join("/")), tail);
		b.title = path;
		return h("li", "", b);
	}

	// Ô nhắn: chữ đang gõ giữ riêng từng người (nhắn chung có bản riêng), tin gửi đi xếp hàng vì phía sau chỉ có một RSCode để điền
	const drafts = new Map<string, string>();
	let sends: Sent[] = [], pumping = false, picks: string[] = [], picked = 0, menuOff = false;
	const waitText = h("p"), waitTime = h("time"), openBig = opener("open main"), waitBox = h("div", "waitbox", h("p", "", h("strong", "", "Đang chờ sếp"), waitTime), waitText, openBig);
	const box = h("textarea"), send = h("button", "send", icon(ICON.send), "Gửi"), help = h("p", "help"), commands = h("ul", "commands paper"), phrases = h("div", "phrases");
	const form = h("form", "compose", commands, phrases, h("div", "field", box, send), help), foot = h("div", "base", waitBox, form);
	box.rows = 1;
	box.setAttribute("aria-autocomplete", "list");
	box.setAttribute("aria-controls", commands.id = "commands");
	box.setAttribute("aria-describedby", help.id = "compose-help");
	send.type = "submit";
	commands.role = "listbox";
	commands.ariaLabel = "Lệnh hay dùng";
	commands.addEventListener("pointerdown", e => e.preventDefault()); // giữ tiêu điểm trong ô
	const draftKey = () => group.size ? "*" : worker?.id ?? "";
	const reach = (w: Worker) => w.rscode || trial;
	/** Những người sẽ nhận tin đang gõ. */
	const targets = () => (group.size ? crowd.filter(w => group.has(w.id)) : worker ? [worker] : []).filter(reach);

	// Câu nhắn nhanh: bấm là gửi; bấm "Sửa câu" thì thêm, xoá được
	let ready = quick.list ?? QUICK, editing = false;
	const fresh = h("input");
	Object.assign(fresh, { placeholder: "Câu mới…", ariaLabel: "Câu nhắn nhanh mới", maxLength: 200 });
	const addPhrase = () => { const s = fresh.value.trim(); if (s && !ready.includes(s)) { ready = [...ready, s]; quick.save(ready); } fresh.value = ""; showPhrases(); fresh.focus(); };
	fresh.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); addPhrase(); } else if (e.key === "Escape") { e.stopPropagation(); editing = false; showPhrases(); } });
	function showPhrases() {
		const can = targets().length > 0;
		put(phrases, { hidden: !can || worker?.action === "wait" }); // đang chờ cấp quyền thì RSCode chưa nhận tin
		const edit = (open: boolean) => { editing = open; showPhrases(); if (open) fresh.focus(); };
		fill(phrases, [...ready, ""], s => {
			if (!s) return editing ? h("span", "adding", fresh, button("link", addPhrase, "Thêm"), button("link", () => edit(false), "Xong")) : button("link", () => edit(true), "Sửa câu");
			if (!editing) return button("phrase", () => submit(s), s);
			const b = button("phrase is-cut", () => { ready = ready.filter(o => o !== s); quick.save(ready); showPhrases(); }, s, icon(ICON.close));
			b.ariaLabel = `Xoá câu ${s}`;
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
				const li = h("li", "", h("strong", "", c), about);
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
		const words = drafts.get(draftKey()) ?? "", to = targets(), can = to.length > 0, label = group.size ? `${to.length} người` : who(worker?.id ?? "");
		if (box.value !== words) box.value = words;
		put(box, { disabled: !can, ariaLabel: `Nhắn cho ${label}`, placeholder: !can ? "Không nhắn được từ đây" : worker?.action === "wait" ? "Trả lời trong RSCode trước đã" : `Nhắn cho ${label}…` });
		put(send, { disabled: !can || !words.trim() });
		text(help, !can ? "Phiên này không mở trong RSCode nên app chỉ xem được."
			: trial ? "Xem thử: nhân viên giả trả lời cho vui, không gửi đi đâu."
			: "Enter gửi, Shift+Enter xuống dòng, / ra lệnh");
		showCommands();
		showPhrases();
	}
	/** Vẽ lại chỗ hiện kết quả gửi. */
	function again() {
		if (worker) showChat(worker);
		else if (group.size) showTeam();
	}
	/** Không có `words` thì gửi chữ trong ô. */
	function submit(words?: string) {
		const to = targets(), said = (words ?? box.value).trim();
		if (!said || !to.length) return;
		for (const w of to) sends.push({ id: w.id, at: Date.now(), text: said, state: "queue", note: "" });
		if (words === undefined) drafts.delete(draftKey());
		showTalk();
		if (worker) { stick = true; openTab("chat"); }
		again();
		if (worker) toEnd();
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
				await on.reply(one.id, one.text);
				Object.assign(one, { state: "sent", note: "Đã tới" });
				setTimeout(() => { if (one.state === "sent") one.note = ""; again(); }, 4000);
			} catch (e) {
				Object.assign(one, { state: "bad", note: why(e) });
				// Tin sau thường dựa vào tin trước: không để nó tới trước.
				for (const o of sends) if (o.id === one.id && o.state === "queue") Object.assign(o, { state: "bad", note: "Chưa gửi vì tin trước bị kẹt." });
				if (worker?.id !== one.id && !group.has(one.id)) toast(`Tin cho ${who(one.id)} chưa gửi được: ${one.note}`);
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

	const panel = h("aside", "panel paper",
		h("div", "top", h("p", "state", stateDot, stateName, model), name, place, title, meta, tool("Đóng", ICON.close, close)),
		interns, tabs, ...Object.values(pages), card, team, foot);
	panel.ariaLabel = "Người đang xem";
	panel.inert = true;
	openTab("chat");

	// Phím tắt
	function next(step: number) {
		const ids = [...chips.children].map(el => (el as HTMLElement).dataset.id!), at = ids.indexOf(worker?.id ?? helper?.by.id ?? "");
		if (ids.length) go(ids[at < 0 ? (step > 0 ? 0 : ids.length - 1) : (at + step + ids.length) % ids.length]);
	}
	document.addEventListener("keydown", e => {
		if (root.classList.contains("is-mini") || root.querySelector(":popover-open") || e.isComposing) return;
		const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement, plain = !e.ctrlKey && !e.altKey && !e.metaKey;
		if (e.key === "Escape" && opened()) close();
		else if (e.key === "Tab" && e.ctrlKey) next(e.shiftKey ? -1 : 1);
		else if (!typing && plain && (e.key === "ArrowRight" || e.key === "ArrowLeft")) next(e.key === "ArrowRight" ? 1 : -1);
		else if (!typing && plain && e.key === "/") {
			if (!worker && !group.size) { const id = helper?.by.id ?? needs[0]?.w.id; if (id) go(id); else next(1); }
			box.focus();
		} else return;
		e.preventDefault();
	});

	// Cửa sổ nhỏ
	const strip = h("div", "strip", h("span", "grip"), tool("Về cửa sổ lớn", ICON.big, () => on.mini(false)));
	strip.setAttribute("data-tauri-drag-region", "");
	const miniCount = h("span"), miniNeed = h("strong", "waiting"), pill = h("p", "pill paper", miniNeed, miniCount);

	root.append(h("div", "stage", h("div", "left", head, fake), tools, h("div", "bottom", note, bar)), menu, book, panel, strip, pill);

	setInterval(() => {
		if (document.hidden || !visible) return;
		for (const t of root.querySelectorAll("time")) if (t.dataset.at) retime(t);
		showNeeds();
		askProject();
	}, 5_000);

	function showTeam() {
		const list = crowd.filter(w => group.has(w.id)).map(w => ({ id: w.id, name: who(w.id), project: w.project, look: STATE[w.action][1], can: reach(w), sent: sends.findLast(s => s.id === w.id) }));
		fill(mates, list, m => {
			const s = m.sent, bad = s?.state === "bad", row = h("li", "", h("i", `dot ${m.look}`), h("strong", "", m.name), h("span", "", m.project),
				h("small", bad || !m.can ? "is-bad" : "", !m.can ? "Không mở trong RSCode nên sẽ không nhận được" : !s ? "Sẽ nhận tin" : s.state === "sent" ? "Đã tới" : sentLabel(s)));
			// Dòng dựng từ bản sao, nên tìm lại đúng tin thật để gửi lại.
			if (bad) row.append(button("link", () => { const real = sends.findLast(o => o.id === m.id); if (real) resend(real); }, "Gửi lại"));
			return row;
		});
	}
	function showPanel() {
		const one = worker ?? helper?.i, base = worker ?? helper?.by, many = group.size > 0;
		root.classList.toggle("is-open", opened());
		put(panel, { inert: !opened() });
		if (!worker) chatOf = "";
		for (const el of [tabs, meta]) put(el, { hidden: !worker });
		for (const k of TABS) put(pages[k], { hidden: !worker || k !== tab });
		put(interns, { hidden: !worker?.interns.length });
		put(card, { hidden: !helper }); put(team, { hidden: !many }); put(place, { hidden: many });
		put(foot, { hidden: !worker && !many });
		put(waitBox, { hidden: worker?.action !== "wait" });
		put(openSmall, { hidden: !worker?.rscode || worker.action === "wait" });
		if (many) {
			put(stateDot, { className: "" });
			text(stateName, "Nhắn chung"); text(model, ""); text(name, `${group.size} người`);
			text(title, "Ctrl và bấm vào tên ở thanh dưới để thêm hay bớt người.");
			showTalk();
			showTeam();
			return;
		}
		if (!one || !base) return;
		const [label, look] = STATE[one.action], color = projectColor(base.project);
		put(stateDot, { className: `dot ${look}` });
		text(stateName, label); text(name, who(one.id)); text(project, base.project);
		if (swatch.dataset.color !== color) { swatch.dataset.color = color; swatch.style.background = color; }
		if (helper) {
			const { i, by } = helper;
			text(model, "");
			text(title, `Thực tập sinh, ${kindName(i.kind)}`);
			text(now, i.sentence || label);
			text(task, i.job || "Không rõ việc gì");
			text(giver, who(by.id));
			if (i.since > 0) timed(i.since, "nhận việc được", given); else { delete given.dataset.at; text(given, ""); }
			text(mute, `Thực tập sinh không nhận tin trực tiếp. Muốn dặn gì thì nhắn cho ${who(by.id)}.`);
			return;
		}
		const w = worker!;
		text(model, modelName(w.model));
		text(title, w.title);
		put(meta, { hidden: !w.tokens });
		text(length, `Trò chuyện dài ${tokenText(w.tokens)}`);
		put(squeeze, { hidden: w.tokens <= LONG_TALK || !reach(w) });
		fill(interns, w.interns.map(i => ({ id: i.id, name: who(i.id), kind: kindName(i.kind), look: STATE[i.action][1] })), i =>
			h("li", "", button("", () => go(i.id), h("i", `dot ${i.look}`), h("strong", "", i.name), h("span", "", i.kind))));
		fill(files, w.files, f => fileRow(f.path, w.cwd, h("span", "when", f.times > 1 ? `${f.times} lần, ` : "", timed(f.at))), w.cwd, "Chưa thấy sửa file nào gần đây.");
		const mine = journal.filter(d => d.id === w.id);
		text(sum, mine.length ? `Xong ${mine.length} việc, làm tổng cộng ${span(mine.reduce((n, d) => n + d.ms, 0))}` : "Hôm nay chưa xong việc nào.");
		fill(finished, mine, d => h("li", "", h("span", "", d.ask || "Không rõ sếp đã nhờ gì"), h("small", "", `${hour(d.at)}, ${span(d.ms)}`)));
		// Bước mới nhất trùng với việc đang làm thì đã nằm ở cuối trò chuyện rồi.
		fill(steps, w.steps.filter((s, i) => i || s.text !== w.sentence), s => h("li", "", h("span", "", past(s.text)), timed(s.at)), 0, "Chưa làm bước nào.");
		if (w.action === "wait") {
			put(openBig, { hidden: !w.rscode });
			text(waitText, w.sentence + (w.rscode ? "" : ". Sếp mở cửa sổ đang chạy phiên này để trả lời."));
			timed(w.steps[0]?.at || w.since, "chờ", waitTime);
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
	function showChips(workers: Worker[]) {
		const here = new Map(workers.map(w => [w.id, w]));
		for (const [id, c] of chip) if (!here.has(id)) { c.el.remove(); chip.delete(id); }
		for (const w of workers) {
			let c = chip.get(w.id);
			if (!c) {
				const el = h("button", "chip");
				el.type = "button";
				el.dataset.id = w.id;
				el.title = "Giữ Ctrl và bấm để nhắn chung nhiều người";
				el.addEventListener("click", e => { if (e.ctrlKey) toggleMate(w.id); else go(selected === w.id ? null : w.id); });
				chip.set(w.id, c = { el, key: "" });
			}
			const name = who(w.id), [label, look] = STATE[w.action], on = selected === w.id || group.has(w.id), key = [name, w.project, look, on].join("|");
			if (c.key === key) continue;
			c.key = key;
			c.el.classList.toggle("is-wait", look === "wait");
			put(c.el, { ariaPressed: String(on), ariaLabel: `${name}, ${w.project}, ${label}` });
			c.el.replaceChildren(h("i", `dot ${look}`), h("span", "", name), h("span", "where", look === "wait" ? "chờ sếp" : w.project));
		}
		// Ai chờ sếp đứng đầu, còn lại giữ nguyên chỗ để khỏi bấm nhầm.
		const waits = (id: string) => here.get(id)!.action === "wait" ? 0 : 1, focus = document.activeElement;
		[...chip].sort(([a], [b]) => waits(a) - waits(b)).forEach(([, { el }], i) => { if (chips.children[i] !== el) chips.insertBefore(el, chips.children[i] ?? null); });
		// Dời nút trong DOM làm mất tiêu điểm bàn phím.
		if (focus !== document.activeElement && focus instanceof HTMLElement && chips.contains(focus)) focus.focus({ preventScroll: true });
	}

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
		const line = !all.length ? "Chưa có ai đi làm" : `${all.length} người` + (busy ? `, ${busy} đang làm` : all.every(w => w.action === "idle") ? ", đang rảnh" : "") + (helpers ? `, ${helpers} thực tập sinh` : "");
		text(count, line);
		text(miniCount, (trial ? "Xem thử: " : "") + line);
		const total = trial ? journal.length : office.stats.done;
		text(bookLabel, total ? `Hôm nay xong ${office.stats.atLeast ? "hơn " : ""}${total} việc` : "Nhật ký hôm nay");
		put(hint, { hidden: all.length > 0 || trial });
		put(fake, { hidden: !trial });
		put(bar, { hidden: !all.length });
		root.classList.toggle("is-mini", o.mini);
		for (const c of choices) put(c.b, { ariaPressed: String(c.n === o.demo) });
		volume.show(o.volume); music.show(o.music);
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
		get panelWidth() { return opened() && !root.classList.contains("is-mini") ? PANEL : 0; },
	};
}
