import "./style.css";
import type { Person, UiActions, UiView } from "./contract.ts";
import type { Action, Office, Worker } from "./types.ts";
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
const SENT = "Đã gửi";
/** Chuyện nhắn tin với từng người; giữ riêng để đổi người chọn không mất chữ. */
interface Talk { draft: string; note: string; bad: boolean; said: string; before: string }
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
/** Chỉ ghi khi khác, để chữ đang bôi đen và chỗ đang cuộn không mất. */
function text(el: Element, s: string) { if (el.textContent !== s) el.textContent = s; }

function span(ms: number): string {
	const m = Math.floor(ms / 60_000), hours = Math.floor(m / 60);
	return m < 1 ? "dưới 1 phút" : m < 60 ? `${m} phút` : hours < 24 ? `${hours} giờ${m % 60 ? ` ${m % 60} phút` : ""}` : `${Math.floor(hours / 24)} ngày`;
}
const ago = (at: number) => at <= 0 ? "không rõ" : Date.now() - at < 60_000 ? "vừa xong" : `${span(Date.now() - at)} trước`;
const why = (e: unknown) => e instanceof Error ? e.message : String(e);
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

export function makeUi(on: UiActions): UiView {
	const root = document.getElementById("ui")!;
	root.style.setProperty("--panel", `${PANEL}px`);
	let selected: string | null = null, volume = -1, loud = 0.6, worker: Worker | null = null, panelKey = "", trial = false;

	// Góc trái
	const count = h("span"), waiting = h("strong", "waiting"), hint = h("p", "hint", "Mở Claude Code là có người tới ngay.");
	const fake = h("div", "fake", h("strong", "", "XEM THỬ"), h("span", "", "nhân viên giả"), button("", () => on.demo(null), "Thoát"));
	const head = h("header", "head paper", h("h1", "", "Claude Office"), h("p", "summary", count, waiting), hint);

	// Góc phải
	const slider = h("input", "slider");
	Object.assign(slider, { type: "range", min: "0", max: "1", step: "0.05", ariaLabel: "Độ to của âm thanh" });
	const setVolume = (v: number) => { showVolume(v); on.volume(v); };
	const speaker = tool("Tắt tiếng", ICON.sound, () => setVolume(volume > 0 ? 0 : loud));
	slider.addEventListener("input", () => setVolume(+slider.value));
	function showVolume(v: number) {
		if (v === volume) return;
		volume = v;
		if (v > 0) loud = v;
		slider.value = String(v);
		slider.style.setProperty("--fill", `${v * 100}%`);
		speaker.ariaLabel = v > 0 ? "Tắt tiếng" : "Bật tiếng";
		speaker.replaceChildren(icon(v > 0 ? ICON.sound : ICON.mute));
	}
	const menu = h("div", "menu paper", h("p", "", "Xem thử với nhân viên giả"));
	menu.popover = "auto";
	menu.id = "demo-menu";
	const choices = [0, 1, 5, 12].map(n => {
		const b = button("", () => { menu.hidePopover(); on.demo(n); }, n ? `${n} người` : "Phòng trống");
		menu.append(b);
		return { n, b };
	});
	const demo = tool("Xem thử", ICON.demo, () => {});
	demo.popoverTargetElement = menu;
	const tools = h("div", "tools paper", h("div", "sound", slider, speaker), tool("Cửa sổ nhỏ", ICON.mini, () => on.mini(true)), demo, tool("Nhìn cả phòng", ICON.home, () => on.home()));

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

	// Bảng bên phải
	const stateDot = h("i"), stateName = h("span"), name = h("h2"), project = h("span"), swatch = h("i", "swatch"), title = h("p", "title");
	const sentence = h("p", "sentence"), long = h("p", "long");
	const opener = (cls: string) => button(cls, () => { if (worker) on.openIn(worker.id).catch(e => toast(why(e))); }, icon(ICON.out), "Mở trong RSCode");
	const openSmall = opener("open"), openBig = opener("open main"), waitText = h("span");
	const waitBox = h("div", "waitbox", h("strong", "", "Đang chờ sếp"), waitText, openBig);
	const interns = h("ul", "interns"), steps = h("ol", "steps"), reply = h("div", "reply");
	const section = (label: string, body: HTMLElement) => h("section", "", h("h3", "", label), body);
	const parts = { interns: section("Thực tập sinh", interns), steps: section("Vừa làm", steps), reply: section("Câu trả lời mới nhất", reply) };
	const saidText = h("span"), said = h("p", "said", h("span", "unseen", "Sếp nhắn: "), saidText);
	const scroll = h("div", "scroll", waitBox, h("div", "now", sentence, long), parts.interns, parts.steps, parts.reply, said);
	scroll.tabIndex = 0;
	const close = () => {
		const back = worker && chip.get(worker.id)?.el;
		on.select(null);
		back?.focus();
	};
	const closeButton = tool("Đóng", ICON.close, close);

	// Ô nhắn tin
	const talks = new Map<string, Talk>();
	/** Đang chuyển tin cho ai; mỗi lúc một tin vì phía sau chỉ có một cửa sổ RSCode để điền. */
	let sending = "", picks: string[] = [], picked = 0, menuOff = false;
	const talk = (id: string): Talk => {
		let t = talks.get(id);
		if (!t) talks.set(id, t = { draft: "", note: "", bad: false, said: "", before: "" });
		return t;
	};
	const box = h("textarea"), send = h("button", "send", icon(ICON.send), "Gửi"), status = h("p", "status"), help = h("p", "help"), commands = h("ul", "commands paper");
	const form = h("form", "compose", commands, h("div", "field", box, send), status, help);
	box.rows = 1;
	box.setAttribute("aria-autocomplete", "list");
	box.setAttribute("aria-controls", commands.id = "commands");
	box.setAttribute("aria-describedby", help.id = "compose-help");
	send.type = "submit";
	status.role = "status";
	commands.role = "listbox";
	commands.ariaLabel = "Lệnh hay dùng";
	commands.addEventListener("pointerdown", e => e.preventDefault()); // giữ tiêu điểm trong ô

	function showCommands() {
		const q = box.value.toLowerCase(), exact = COMMANDS.some(([c]) => c === q);
		const on = !menuOff && !exact && !box.readOnly && !box.disabled && document.activeElement === box && /^\/\S*$/.test(q);
		const next = on ? COMMANDS.filter(([c]) => c.startsWith(q)) : [];
		if (next.map(c => c[0]).join() !== picks.join()) {
			picks = next.map(c => c[0]); picked = 0;
			commands.replaceChildren(...next.map(([c, about], i) => {
				const li = h("li", "", h("strong", "", c), about);
				li.role = "option"; li.id = `command-${i}`;
				li.addEventListener("click", () => choose(c));
				return li;
			}));
		}
		commands.hidden = !picks.length;
		[...commands.children].forEach((li, i) => { li.ariaSelected = String(i === picked); });
		if (picks.length) box.setAttribute("aria-activedescendant", `command-${picked}`); else box.removeAttribute("aria-activedescendant");
	}
	function choose(command: string) {
		if (!worker) return;
		talk(worker.id).draft = command;
		showTalk();
	}
	/** Chạy mỗi giây: chỉ chạm vào ô khi chữ khác bản nháp, nên con trỏ và tiêu điểm còn nguyên. */
	function showTalk() {
		if (!worker) return;
		const w = worker, t = talk(w.id), who = name.textContent, can = w.rscode || trial, busy = sending === w.id;
		if (box.value !== t.draft) box.value = t.draft;
		box.disabled = !can;
		box.readOnly = busy;
		box.ariaLabel = `Nhắn cho ${who}`;
		box.placeholder = !can ? "Không nhắn được từ đây" : w.action === "wait" ? "Cấp quyền trong RSCode" : `Nhắn cho ${who}…`;
		send.disabled = !can || !!sending || !t.draft.trim();
		form.classList.toggle("is-busy", busy);
		status.classList.toggle("is-bad", t.bad);
		text(status, busy ? "Đang chuyển tới RSCode…" : t.note);
		text(help, !can ? "Phiên này không mở trong RSCode nên app chỉ xem được."
			: sending && !busy ? "Đang chuyển tin cho người khác, chờ một chút."
			: trial ? "Xem thử: nhân viên giả trả lời cho vui, không gửi đi đâu."
			: "Gõ / để ra lệnh như trong RSCode, ví dụ /compact, /clear");
		help.hidden = !!status.textContent;
		// Bong bóng của sếp đứng sau câu trả lời cũ, có câu trả lời mới thì đứng trước nó.
		said.hidden = !t.said;
		text(saidText, t.said);
		const answered = w.reply !== t.before, above = said.nextElementSibling === parts.reply;
		if (t.said && answered !== above) {
			if (answered) { parts.reply.before(said); scroll.scrollTop = said.offsetTop - 12; } else parts.reply.after(said);
		}
		showCommands();
	}
	async function submit() {
		if (!worker || sending || box.disabled) return;
		const { id, reply: before } = worker, t = talk(id), words = t.draft.trim();
		if (!words) return;
		sending = id; t.note = ""; t.bad = false;
		showTalk();
		try {
			await on.reply(id, words);
			Object.assign(t, { draft: "", note: SENT, said: words, before });
			setTimeout(() => { if (t.note === SENT) { t.note = ""; showTalk(); } }, 2500);
		} catch (e) { t.note = why(e); t.bad = true; }
		sending = "";
		showTalk();
		if (!t.bad && worker?.id === id) scroll.scrollTop = said.offsetTop - 12;
	}
	form.addEventListener("submit", e => { e.preventDefault(); box.focus(); void submit(); });
	box.addEventListener("input", () => {
		if (!worker) return;
		const t = talk(worker.id);
		t.draft = box.value; menuOff = false;
		if (t.bad) { t.bad = false; t.note = ""; }
		showTalk();
	});
	box.addEventListener("focus", showCommands);
	box.addEventListener("blur", showCommands);
	form.addEventListener("keydown", e => {
		e.stopPropagation(); // phím gõ trong ô không chạy phím tắt của app
		if (e.isComposing || e.keyCode === 229) return;
		const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
		if (e.key === "Escape") {
			if (picks.length) { menuOff = true; showCommands(); } else (document.activeElement as HTMLElement).blur();
		} else if (e.target !== box) return;
		else if (step && picks.length) { e.preventDefault(); picked = (picked + step + picks.length) % picks.length; showCommands(); }
		else if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			if (picks.length) choose(picks[picked]); else void submit();
		}
	});

	const panel = h("aside", "panel paper",
		h("div", "top", h("p", "state", stateDot, stateName), name, h("div", "project", swatch, project, openSmall), title, closeButton),
		scroll, form);
	panel.ariaLabel = "Nhân viên đang xem";
	panel.inert = true;
	document.addEventListener("keydown", e => {
		if (e.key === "Escape" && worker && !root.classList.contains("is-mini") && !menu.matches(":popover-open")) close();
	});

	// Cửa sổ nhỏ
	const strip = h("div", "strip", h("span", "grip"), tool("Về cửa sổ lớn", ICON.big, () => on.mini(false)));
	strip.setAttribute("data-tauri-drag-region", "");
	const miniCount = h("span"), miniWait = h("strong", "waiting"), pill = h("p", "pill paper", miniCount, miniWait);

	root.append(h("div", "stage", h("div", "left", head, fake), tools, h("div", "bottom", note, bar)), menu, panel, strip, pill);

	function times() {
		if (!worker) return;
		const { action, since, idleSince } = worker, now = Date.now();
		text(long, action === "idle" ? (idleSince > 0 ? `Rảnh ${span(now - idleSince)}` : "Không rõ rảnh từ bao giờ") : since > 0 ? `Đã làm ${span(now - since)}` : "Không rõ làm từ bao giờ");
		for (const t of steps.querySelectorAll("time")) text(t, ago(+t.dataset.at!));
	}
	let timer = 0;

	function showPanel(w: Worker | null, people: Map<string, Person>) {
		const open = !!w;
		if (open !== !!worker) {
			root.classList.toggle("is-open", open);
			panel.inert = !open;
			clearInterval(timer);
			if (open) timer = window.setInterval(times, 15_000);
		}
		const fresh = w?.id !== worker?.id;
		worker = w;
		if (!w) return;
		const who = people.get(w.id)?.name ?? "Nhân viên", key = JSON.stringify([who, w]);
		if (key !== panelKey) {
			panelKey = key;
			const [label, look] = STATE[w.action];
			stateDot.className = `dot ${look}`;
			text(stateName, label);
			text(name, who);
			text(project, w.project);
			swatch.style.background = projectColor(w.project);
			text(title, w.title);
			text(sentence, w.sentence);
			waitBox.hidden = w.action !== "wait";
			openSmall.hidden = openBig.hidden = !w.rscode;
			text(waitText, w.rscode ? "Cấp quyền hay trả lời câu hỏi thì làm trong RSCode." : "Mở cửa sổ đang chạy phiên này để trả lời hoặc cấp quyền.");
			fill(interns, w.interns, i => h("li", "", h("strong", "", i.kind), i.job));
			// Bước mới nhất trùng với việc đang làm thì đã nằm ở câu trên rồi.
			fill(steps, w.steps.filter((s, i) => i || s.text !== w.sentence), s => {
				const time = h("time");
				time.dataset.at = String(s.at);
				return h("li", "", h("span", "", past(s.text)), time);
			});
			if (reply.dataset.src !== w.reply) { reply.dataset.src = w.reply; reply.replaceChildren(...markdown(w.reply)); }
			parts.interns.hidden = !interns.childElementCount;
			parts.steps.hidden = !steps.childElementCount;
			parts.reply.hidden = !reply.childElementCount;
		}
		showTalk();
		if (fresh) scroll.scrollTop = 0;
		times();
	}
	function fill<T>(list: HTMLElement, items: T[], make: (item: T) => HTMLElement) {
		const src = JSON.stringify(items);
		if (list.dataset.src === src) return;
		list.dataset.src = src;
		list.replaceChildren(...items.map(make));
	}

	function showChips(workers: Worker[], people: Map<string, Person>) {
		const here = new Map(workers.map(w => [w.id, w]));
		for (const [id, c] of chip) if (!here.has(id)) { c.el.remove(); chip.delete(id); }
		for (const w of workers) {
			let c = chip.get(w.id);
			if (!c) {
				c = { el: button("chip", () => on.select(selected === w.id ? null : w.id)), key: "" };
				chip.set(w.id, c);
			}
			const who = people.get(w.id)?.name ?? "Nhân viên", [label, look] = STATE[w.action], key = [who, w.project, look, selected === w.id].join("|");
			if (c.key === key) continue;
			c.key = key;
			c.el.classList.toggle("is-wait", look === "wait");
			c.el.ariaPressed = String(selected === w.id);
			c.el.ariaLabel = `${who}, ${w.project}, ${label}`;
			c.el.replaceChildren(h("i", `dot ${look}`), h("span", "", who), h("span", "where", look === "wait" ? "chờ sếp" : w.project));
		}
		// Ai chờ sếp đứng đầu, còn lại giữ nguyên chỗ để khỏi bấm nhầm.
		const waits = (id: string) => here.get(id)!.action === "wait" ? 0 : 1, focus = document.activeElement;
		[...chip].sort(([a], [b]) => waits(a) - waits(b)).forEach(([, { el }], i) => { if (chips.children[i] !== el) chips.insertBefore(el, chips.children[i] ?? null); });
		// Dời nút trong DOM làm mất tiêu điểm bàn phím.
		if (focus !== document.activeElement && focus instanceof HTMLElement && chips.contains(focus)) focus.focus({ preventScroll: true });
	}

	return {
		show(office: Office, people, o) {
			const all = office.workers, waits = all.filter(w => w.action === "wait").length, busy = all.filter(w => STATE[w.action][1] === "work").length;
			const line = !all.length ? "Chưa có ai đi làm" : `${all.length} người` + (busy ? `, ${busy} đang làm` : all.every(w => w.action === "idle") ? ", đang rảnh" : "");
			text(count, line);
			text(miniCount, (o.demo !== null ? "Xem thử: " : "") + line);
			for (const el of [waiting, miniWait]) text(el, waits ? `${waits} chờ sếp` : "");
			hint.hidden = all.length > 0 || o.demo !== null;
			fake.hidden = o.demo === null;
			bar.hidden = !all.length;
			root.classList.toggle("is-mini", o.mini);
			for (const c of choices) c.b.ariaPressed = String(c.n === o.demo);
			showVolume(o.volume);
			selected = o.selected;
			trial = o.demo !== null;
			showChips(all, people);
			showPanel(all.find(w => w.id === selected) ?? null, people);
		},
		toast,
		get panelWidth() { return worker && !root.classList.contains("is-mini") ? PANEL : 0; },
	};
}
