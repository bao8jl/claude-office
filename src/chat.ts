// Khung trò chuyện đầy đủ, khay file chờ gửi, nút chọn model và mép kéo của bảng bên phải.
// Nội dung nhật ký là chữ lạ: chỉ vào trang bằng nút chữ, không bao giờ thành HTML.
import "./chat.css";
import type { Effort, Message, Model, UiActions } from "./contract.ts";
import type { Worker } from "./types.ts";
import { PLACE } from "./place.ts";
import { button, fault, fixed, h, icon, put, text, timed, tool, why } from "./dom.ts";
import { doing, live, onLang, past, speak, t } from "./i18n.ts";
import { diff, linkOf, Log, modelName, rows, workTitle, type Clip, type Job, type Row, type Sent, type Tool } from "./inbox.ts";

const ICON = {
	copy: "M9 8.5h10.5V20H9ZM15 8.5V4H4.5v11.5H9", close: "m6 6 12 12M18 6 6 18", more: "m9 5.5 6.5 6.5L9 18.5", down: "M12 5v14M6 13l6 6 6-6",
	file: "M6 3.5h8l4.5 4.5v12.5H6ZM14 3.5V8h4.5", clip: "M12 5v14M5 12h14", next: "m9 5 7 7-7 7", prev: "m15 5-7 7 7 7", check: "m5 12.5 4.5 4.5L19 7.5",
	big: "M14 4.5h5.5V10M19.5 4.5 13 11M10 19.5H4.5V14M4.5 19.5 11 13", small: "M19.5 9.5h-5v-5M14.5 9.5l5.5-5.5M4.5 14.5h5v5M9.5 14.5 4 20",
};
/** Số tin giữ lại khi đang đọc ở cuối, và mức thôi nạp thêm khi lùi về trước. */
const KEEP = 240, FARTHEST = 1500;
/** Nhịp hỏi phần mới khi nhân viên đang làm; lúc rảnh thì chỉ hỏi khi có thay đổi. */
const BEAT = 2_500;

export function copier(words: () => string, say: (s: string) => void): HTMLButtonElement {
	const label = h("span", "", t`Chép`);
	return button("copy", () => {
		navigator.clipboard.writeText(words()).then(() => { label.textContent = t`Đã chép`; setTimeout(() => { label.textContent = t`Chép`; }, 1500); }, () => say(t`Không chép được, sếp bôi đen rồi bấm Ctrl+C nhé.`));
	}, icon(ICON.copy), label);
}

// ---- Markdown ----
interface Ctx { cwd: string; bare?: boolean; open(path: string): void; say(s: string): void }
const INLINE = /\\([\\`*_{}[\]()#+\-.!|~>])|(`+)(.+?)\2|\*\*(.+?)\*\*|~~(.+?)~~|!?\[([^\]]+)\]\(\s*<?([^)\s>]*)>?[^)]*\)|\*([^*\s](?:[^*]*[^*\s])?)\*|(https?:\/\/[^\s<>()"'`*]*[^\s<>()"'`*.,;:!?])/g;
function inline(s: string, c: Ctx): (Node | string)[] {
	if (s.length > 20_000) return [s]; // dòng dài bất thường thì khỏi dò dấu
	const out: (Node | string)[] = [];
	let from = 0;
	for (const m of s.matchAll(INLINE)) {
		out.push(s.slice(from, m.index));
		if (m[1]) out.push(m[1]);
		else if (m[3]) out.push(h("code", "", m[3]));
		else if (m[4]) out.push(h("strong", "", ...inline(m[4], c)));
		else if (m[5]) out.push(h("s", "", ...inline(m[5], c)));
		else if (m[6]) out.push(...link(m[7], inline(m[6], { ...c, bare: true }), c));
		else if (m[8]) out.push(h("em", "", ...inline(m[8], c)));
		else out.push(...link(m[9], [m[9]], c));
		from = m.index + m[0].length;
	}
	out.push(s.slice(from));
	return out;
}
function link(href: string, words: (Node | string)[], c: Ctx): (Node | string)[] {
	const to = c.bare ? null : linkOf(href, c.cwd); // chữ của liên kết không chứa liên kết khác
	if (!to) return words;
	if ("path" in to) {
		const b = button("link", () => c.open(to.path), ...words);
		b.title = to.path;
		return [b];
	}
	const a = h("a", "link", ...words);
	a.href = a.title = to.url;
	a.target = "_blank";
	a.rel = "noopener noreferrer";
	return [a];
}
const FENCE = /^(\s*)(```+|~~~+)\s*([^\s`]*)/, HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/, ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/, QUOTE = /^\s{0,3}>\s?/, RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const TABLE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const isTable = (lines: string[], i: number) => lines[i].includes("|") && i + 1 < lines.length && lines[i + 1].includes("|") && TABLE.test(lines[i + 1]);
const cells = (s: string) => s.trim().replace(/^\||(?<!\\)\|$/g, "").split(/(?<!\\)\|/).map(x => x.trim().replaceAll("\\|", "|"));
function blocks(lines: string[], c: Ctx, depth = 0): HTMLElement[] {
	if (depth > 6) return [h("p", "", lines.join("\n"))]; // lồng quá sâu thì để chữ trần
	const out: HTMLElement[] = [], starts = (i: number) => FENCE.test(lines[i]) || HEAD.test(lines[i]) || ITEM.test(lines[i]) || QUOTE.test(lines[i]) || RULE.test(lines[i]) || isTable(lines, i);
	for (let i = 0; i < lines.length;) {
		const line = lines[i], fence = FENCE.exec(line), head = HEAD.exec(line), item = ITEM.exec(line);
		if (!line.trim()) i++;
		else if (fence) {
			const code: string[] = [], cut = new RegExp(`^\\s{0,${fence[1].length}}`);
			while (++i < lines.length && !lines[i].trim().startsWith(fence[2])) code.push(lines[i].replace(cut, ""));
			i++;
			out.push(codeBox(code.join("\n"), fence[3], c.say));
		} else if (isTable(lines, i)) {
			const top = cells(line), body = h("tbody"), row = (kind: "th" | "td", list: string[]) => h("tr", "", ...top.map((_, k) => h(kind, "", ...inline(list[k] ?? "", c))));
			for (i += 2; i < lines.length && lines[i].includes("|"); i++) body.append(row("td", cells(lines[i])));
			out.push(h("div", "table", h("table", "", h("thead", "", row("th", top)), body)));
		} else if (head) { out.push(h(head[1].length < 3 ? "h4" : "h5", "", ...inline(head[2], c))); i++; }
		else if (RULE.test(line)) { out.push(h("hr")); i++; }
		else if (QUOTE.test(line)) {
			const inside: string[] = [];
			while (i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || !starts(i))) inside.push(lines[i++].replace(QUOTE, ""));
			out.push(h("blockquote", "", ...blocks(inside, c, depth + 1)));
		} else if (item) {
			const base = item[1].length, ordered = /\d/.test(item[2]), list = h(ordered ? "ol" : "ul");
			while (i < lines.length) {
				const m = ITEM.exec(lines[i]);
				if (!m || m[1].length > base + 1 || /\d/.test(m[2]) !== ordered || RULE.test(lines[i])) break;
				const deep = m[1].length + 1, task = /^\[([ xX])\]\s+(.*)/.exec(m[3]), inside = [task ? task[2] : m[3]];
				for (i++; i < lines.length; i++) {
					const s = lines[i], gap = /^\s*/.exec(s)![0].length;
					if (!s.trim()) { if (i + 1 < lines.length && /^\s*/.exec(lines[i + 1])![0].length > deep && lines[i + 1].trim()) { inside.push(""); continue; } break; }
					if (gap <= base + 1 && (ITEM.test(s) || starts(i))) break;
					inside.push(s.slice(Math.min(gap, deep + m[2].length)));
				}
				// Các mục cách nhau một dòng trống vẫn là một danh sách.
				while (i + 1 < lines.length && !lines[i].trim() && ITEM.test(lines[i + 1])) i++;
				list.append(h("li", "", h("span", "mark", task ? (task[1] === " " ? "☐" : "☑") : ordered ? m[2] : "•"), h("div", "", ...blocks(inside, c, depth + 1))));
			}
			out.push(list);
		} else {
			const p = h("p", "", ...inline(line.trim(), c));
			while (++i < lines.length && lines[i].trim() && !starts(i)) p.append(/( {2}|\\)$/.test(lines[i - 1]) ? h("br") : " ", ...inline(lines[i].trim(), c));
			out.push(p);
		}
	}
	return out;
}
const markdown = (src: string, c: Ctx) => blocks(src.replace(/\r/g, "").replaceAll("\t", "    ").split("\n"), c);

// Tô màu nhẹ: chuỗi, ghi chú, số, từ khoá. Không hiểu ngữ pháp nên chỉ dùng cho dễ nhìn.
const WORDS = "abstract|and|as|async|await|begin|break|case|catch|class|const|continue|def|default|do|done|echo|elif|else|end|enum|export|extends|fi|final|finally|fn|for|from|func|function|if|impl|implements|import|in|interface|is|lambda|let|local|match|mod|mut|new|nil|none|not|null|or|pass|private|protected|pub|public|raise|return|self|static|struct|super|switch|then|this|throw|trait|true|false|True|False|None|try|type|typeof|undefined|unless|until|use|using|var|void|where|while|with|yield|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN";
const NOTE = (lang: string) => /^(py|python|sh|bash|shell|zsh|ps1|powershell|yaml|yml|toml|rb|ruby|ini|dockerfile|make)$/.test(lang) ? "#.*" : /^(lua|luau|sql|haskell)$/.test(lang) ? "--.*" : "\\/\\/.*|\\/\\*[\\s\\S]*?\\*\\/|<!--[\\s\\S]*?-->";
function paint(code: string, lang: string): (Node | string)[] {
	if (!lang || /^(text|txt|plain|log|md|markdown)$/.test(lang) || code.length > 20_000) return [code];
	const out: (Node | string)[] = [], find = new RegExp(`(${NOTE(lang)})|("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`)|\\b(\\d[\\w.]*)\\b|\\b(${WORDS})\\b`, "g");
	let from = 0;
	for (const m of code.matchAll(find)) {
		out.push(code.slice(from, m.index), h("span", m[1] ? "c-note" : m[2] ? "c-text" : m[3] ? "c-num" : "c-word", m[0]));
		from = m.index + m[0].length;
	}
	out.push(code.slice(from));
	return out;
}
function codeBox(code: string, lang: string, say: (s: string) => void, label = lang): HTMLElement {
	return h("div", "code", h("div", "code-top", h("span", "", label), copier(() => code, say)), h("pre", "", h("code", "", ...paint(code, lang.toLowerCase()))));
}

// ---- Ảnh, video, âm thanh, file ----
/** Video, âm thanh chỉ đọc phần đầu file khi lăn tới, và chỉ tải hết khi sếp bấm phát. */
const nearby = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { (e.target as HTMLMediaElement).preload = "metadata"; nearby.unobserve(e.target); } });
function clipView(c: Clip, open: (path: string) => void, zoom: (c: Clip) => void): HTMLElement {
	const file = (why = "") => {
		const b = button("clip", () => { if (c.path) open(c.path); }, icon(ICON.file), h("span", "", t(c.name) || "file"), ...(why ? [h("small", "", why)] : []));
		b.disabled = !c.path;
		b.title = c.path ?? c.name;
		return b;
	};
	if (c.type === "file" || !c.src) return file();
	if (c.type === "image") {
		const img = h("img"), b = button("thumb", () => zoom(c), img);
		Object.assign(img, { loading: "lazy", decoding: "async", alt: "", draggable: false, src: c.src });
		img.addEventListener("error", () => b.replaceWith(file(t`không xem được`)));
		b.ariaLabel = t`Phóng to ảnh ${c.name}`;
		return b;
	}
	const player = h(c.type);
	Object.assign(player, { controls: true, preload: "none", src: c.src, ariaLabel: c.name });
	player.setAttribute("controlslist", "nodownload noremoteplayback");
	player.addEventListener("error", () => box.replaceChildren(file(t`không phát được`)));
	nearby.observe(player);
	const box = h("div", `player ${c.type}`, ...(c.type === "audio" ? [h("small", "", c.name)] : []), player);
	return box;
}
/** Xem ảnh phóng to: Esc hay bấm ra ngoài để đóng, mũi tên sang ảnh kế. */
function makeZoom(): { el: HTMLDialogElement; open(list: Clip[], at: number): void } {
	const img = h("img"), name = h("p"), el = h("dialog", "zoom");
	let list: Clip[] = [], at = 0;
	const go = (i: number) => {
		at = (i + list.length) % list.length;
		Object.assign(img, { src: list[at].src, alt: list[at].name });
		text(name, t(list[at].name) + (list.length > 1 ? ` (${at + 1}/${list.length})` : ""));
	};
	const prev = tool(() => t`Ảnh trước`, ICON.prev, () => go(at - 1)), next = tool(() => t`Ảnh kế`, ICON.next, () => go(at + 1));
	img.draggable = false;
	live(() => { el.ariaLabel = t`Xem ảnh`; });
	el.append(img, name, prev, next, tool(() => t`Đóng ảnh`, ICON.close, () => el.close()));
	el.addEventListener("click", e => { if (e.target === el || e.target === name) el.close(); });
	el.addEventListener("close", () => img.removeAttribute("src"));
	el.addEventListener("keydown", e => {
		e.stopPropagation(); // kẻo phím tắt của app đóng luôn bảng
		if (list.length > 1 && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); go(at + (e.key === "ArrowRight" ? 1 : -1)); }
	});
	return { el, open(l, i) { list = l; for (const b of [prev, next]) b.hidden = l.length < 2; go(i); el.showModal(); } };
}

// ---- Khung chat ----
interface Seen { log: Log | null; fail: string; busy: "" | "older" | "newer"; again: boolean; open: Set<string>; stick: boolean; place: { key: string; top: number } | null }
interface Shown { row: Row; el: HTMLElement; jobs?: Map<string, { job: Job; el: HTMLElement }> }
export interface ChatView {
	el: HTMLElement;
	/** `sent`: tin vừa gửi của người này; `short`: vài lời gần nhất, dùng khi chưa nạp được bản đầy đủ; `live`: trang chat đang thấy được. Trả về mã các tin vừa gửi còn hiện. */
	show(w: Worker, sent: Sent[], short: Message[], live: boolean): Set<Sent>;
	hide(): void;
	toEnd(): void;
	/** Còn ở cuối thì cuộn theo phần vừa dài ra. */
	follow(): void;
}
/** `foot`: dòng chữ nhỏ dưới lời sếp vừa gửi (đang gửi, hỏng...); null thì hiện giờ. */
export function makeChat(o: { on: UiActions; root: HTMLElement; tail: HTMLElement; say(s: string): void; foot(s: Sent): Node[] | null }): ChatView {
	const zoom = makeZoom(), top = h("p", "older"), list = h("ol", "talk"), jumpText = h("span"), jump = button("jump", () => { toEnd(); el.focus({ preventScroll: true }); }, icon(ICON.down), jumpText);
	const el = h("div", "scroll chat", top, list, o.tail, h("div", "jumper", jump));
	o.root.append(zoom.el);
	jump.hidden = true;
	const memory = new Map<string, Seen>(), shown = new Map<string, Shown>();
	let cur: Seen | null = null, id = "", worker: Worker | null = null, sent: Sent[] = [], short: Message[] = [], live = false, seenKey = "", unread = false, now: Row[] = [], ctx: Ctx;
	const open = (path: string) => { o.on.openFile(path).catch(e => o.say(why(e))); };

	const atEnd = () => el.scrollHeight - el.scrollTop - el.clientHeight < 28;
	const there = () => t(PLACE[worker?.app ?? "other"].name);
	const toEnd = () => { if (cur) cur.stick = true; el.scrollTop = el.scrollHeight; showJump(); };
	const picking = () => { const s = getSelection(); return !!s && !s.isCollapsed && el.contains(s.anchorNode); };
	const follow = () => { if (cur?.stick && el.clientHeight && !picking()) toEnd(); };
	function showJump() {
		if (cur?.stick) unread = false;
		put(jump, { hidden: !cur || cur.stick || !(unread || el.scrollHeight - el.scrollTop - el.clientHeight > el.clientHeight * 1.5), className: unread ? "jump is-new" : "jump" });
		text(jumpText, unread ? t`Có tin mới` : "");
		jump.ariaLabel = unread ? t`Có tin mới, xuống cuối` : t`Xuống cuối`;
	}
	el.addEventListener("scroll", () => {
		if (!cur || !el.clientHeight) return; // trang vừa bị ẩn
		cur.stick = atEnd();
		showJump();
		reach();
	}, { passive: true });
	const sizes = new ResizeObserver(follow);
	sizes.observe(el); sizes.observe(list);

	/** Gần chạm đầu (hay chưa đầy khung) thì nạp trang cũ hơn. */
	function reach() {
		if (live && cur?.log?.more && !cur.busy && !cur.fail && cur.log.messages.length < FARTHEST && el.clientHeight && el.scrollTop < 500) void pull(cur, id, true);
	}
	async function pull(s: Seen, who: string, older: boolean) {
		if (s.busy) { s.again ||= !older; return; }
		s.busy = older ? "older" : "newer";
		s.again = false;
		if (s === cur) showTop();
		const { log } = s;
		try {
			const p = await o.on.chat(who, !log ? {} : older ? { before: log.start } : { after: log.end });
			// Nhật ký bị thay (hay đi quá xa): trang trả về là trang mới nhất, bỏ hết phần cũ.
			if (!log || p.reset) s.log = new Log(p);
			else if (older) log.older(p);
			else { log.newer(p); if (s.stick || s !== cur) log.trim(KEEP); }
			s.fail = "";
		} catch (e) { s.fail = fault(e); }
		s.busy = "";
		// Sếp đã sang người khác: phần vừa về nằm sẵn trong sổ của người cũ, không vẽ ra.
		if (s !== cur) return;
		render(older ? "" : log && log === s.log ? "grow" : "swap");
		if (s.again) void pull(s, who, false); else reach();
	}
	function showTop() {
		if (!cur) return;
		const { log, fail, busy } = cur, far = !!log?.more && log.messages.length >= FARTHEST;
		const s = fail ? `${log ? t`Chưa nạp thêm được` : t`Chưa nạp được đầy đủ`}: ${speak(fail)} ` : busy === "older" || !log ? t`Đang nạp…` : far ? t`Xa hơn nữa thì sếp xem trong ${there()}.` : log.more ? "" : t`Đầu cuộc trò chuyện`;
		if (top.dataset.now === s) return;
		top.dataset.now = s;
		top.replaceChildren(s, ...(fail ? [button("link", () => { const c = cur; if (c) { c.fail = ""; void pull(c, id, false); } }, t`Thử lại`)] : []));
	}

	// Vẽ: hàng nào đổi mới vẽ lại đúng hàng đó
	const sameClips = (a: Clip[], b: Clip[]) => a.length === b.length && a.every((c, i) => c.src === b[i].src && c.path === b[i].path);
	function same(a: Row, b: Row): boolean {
		if (a.kind === "boss") return b.kind === "boss" && a.text === b.text && a.mark === b.mark && a.sent === b.sent && sameClips(a.clips, b.clips);
		if (a.kind === "text") return b.kind === "text" && a.text === b.text && a.end === b.end;
		if (a.kind === "note") return b.kind === "note" && a.text === b.text;
		if (a.kind === "media") return b.kind === "media" && sameClips(a.clips, b.clips);
		return b.kind === "work" && a.jobs.length === b.jobs.length && a.jobs.every((j, i) => j.part === b.jobs[i].part);
	}
	const footer = (at: number, ...more: Node[]) => h("div", "foot", ...(at > 0 ? [timed(at)] : []), ...more);
	const clips = (list: Clip[]) => h("div", list.length > 1 ? "clips is-many" : "clips", ...list.map(c => clipView(c, open, zoomIn)));
	/** Mũi tên đi qua mọi ảnh đang có trong cuộc trò chuyện. */
	function zoomIn(c: Clip) {
		const all = now.flatMap(r => r.kind === "boss" || r.kind === "media" ? r.clips : []).filter(o => o.type === "image" && o.src);
		zoom.open(all, Math.max(0, all.findIndex(o => o.src === c.src && o.name === c.name)));
	}
	function fillRow(s: Shown, r: Row, old: Row | null) {
		const { el } = s;
		if (r.kind === "work") return fillWork(s, r.jobs);
		// Chỉ phần chân đổi (giờ, trạng thái gửi) thì để yên phần chữ, kẻo mất chỗ đang bôi đen.
		const kept = old?.kind === r.kind && "text" in old && "text" in r && old.text === r.text && (old.kind !== "boss" || r.kind !== "boss" || sameClips(old.clips, r.clips)) ? [...el.children].filter(c => !c.classList.contains("foot")) : null;
		if (r.kind === "note") el.replaceChildren(speak(r.text));
		else if (r.kind === "media") el.replaceChildren(clips(r.clips));
		else if (r.kind === "text") {
			if (!kept) el.replaceChildren(h("div", "reply", ...markdown(r.text, ctx)));
			el.querySelector(":scope > .foot")?.remove();
			if (r.end) el.append(footer(r.at, copier(() => r.text, o.say)));
		} else {
			const line = r.sent ? o.foot(r.sent) : null, foot = line ? h("div", `foot${r.sent!.state === "bad" ? " is-bad" : ""}`, ...line) : footer(r.at);
			if (kept) el.querySelector(":scope > .foot")?.replaceWith(foot);
			else el.replaceChildren(...(r.clips.length ? [clips(r.clips)] : []), ...(r.text ? [h("div", "said", r.text)] : []), foot);
		}
	}
	function toggle(b: HTMLElement, key: string, draw: (open: boolean) => void) {
		const set = cur!.open, now = !set.has(key);
		if (now) set.add(key); else set.delete(key);
		cur!.stick = false; // mở ra xem thì chỗ vừa bấm đứng yên
		b.ariaExpanded = String(now);
		draw(now);
		cur!.stick = atEnd();
		showJump();
	}
	function fillWork(s: Shown, jobs: Job[]) {
		const old = s.jobs ?? new Map(), next: typeof old = new Map(), many = jobs.length > 1, open = !many || cur!.open.has(s.row.key) || jobs.some(j => cur!.open.has(j.id));
		if (many && open) cur!.open.add(s.row.key);
		const tools = jobs.map(j => j.part).filter(p => p.kind === "tool"), busy = tools.findLast(p => p.state === "run"), bad = tools.filter(p => p.state === "bad").length;
		let head = s.el.querySelector<HTMLElement>(":scope > .head-row"), body = s.el.querySelector<HTMLElement>(":scope > ul");
		if (!body) s.el.append(body = h("ul"));
		if (!many) { head?.remove(); head = null; }
		else if (!head) {
			const b: HTMLButtonElement = head = button("head-row", () => toggle(b, s.row.key, () => fillRow(s, s.row, null)), h("i"), h("span"), h("small"), icon(ICON.more));
			s.el.prepend(head);
		}
		if (head) {
			const [dot, name, extra] = head.children, title = busy ? doing(busy.title) : workTitle(jobs);
			head.ariaExpanded = String(open);
			put(dot, { className: `dot ${busy ? "run" : "ok"}` });
			text(name, title);
			text(extra, [busy ? t`${jobs.length} việc` : "", bad ? t`${bad} lần lỗi` : ""].filter(Boolean).join(", "));
		}
		if (open) for (const j of jobs) {
			const had = old.get(j.id);
			next.set(j.id, had?.job.part === j.part ? had : { job: j, el: jobView(j) });
		}
		s.jobs = next;
		arrange(body, [...next.values()].map(v => v.el));
		put(body, { hidden: !open });
	}
	function jobView({ id: key, part }: Job): HTMLElement {
		const li = h("li", "job"), more = h("div", "more"), isTool = part.kind === "tool";
		const run = isTool && part.state === "run", title = isTool ? (run ? doing(part.title) : past(part.title)) : t`Nghĩ thầm`;
		const path = isTool ? part.path : undefined, file = path?.split(/[\\/]/).pop() ?? "", at = file ? title.lastIndexOf(file) : -1;
		const b = button("line", () => toggle(b, key, draw), h("i", `dot ${isTool ? part.state : "think"}`), h("span", "", at < 0 ? title : title.slice(0, at).trimEnd())), row = h("div", "job-row", b);
		b.ariaLabel = title + (!isTool ? "" : run ? t`, đang chạy` : part.state === "bad" ? t`, bị lỗi` : t`, đã xong`);
		if (path) {
			const f = button("link", () => open(path), file);
			f.title = t`Mở ${path}`;
			row.append(f);
		}
		const edits = isTool ? (part.edits ?? []).map(e => diff(e.before, e.after)) : [], n = (k: string) => edits.reduce((sum, d) => sum + d.filter(c => c[0] === k).length, 0);
		if (edits.length) row.append(h("span", "delta", h("b", "", `+${n("+")}`), h("i", "", `−${n("-")}`)));
		// Bấm chỗ trống trên hàng cũng mở; nút thật vẫn là chữ, để bàn phím dùng được.
		row.append(icon(ICON.more));
		row.addEventListener("click", e => { if (!(e.target as Element).closest("button")) b.click(); });
		li.append(row, more);
		function draw(open: boolean) {
			put(more, { hidden: !open });
			if (open && !more.childElementCount) more.append(...(part.kind === "tool" ? toolBody(part, edits) : markdown(part.text, ctx)));
		}
		const open_ = cur!.open.has(key);
		b.ariaExpanded = String(open_);
		draw(open_);
		return li;
	}
	const SIGN = { "=": "same", "-": "cut", "+": "add", "…": "gap" };
	function toolBody(p: Tool, edits: ReturnType<typeof diff>[]): HTMLElement[] {
		const lang = /^(Bash|PowerShell)$/.test(p.name) ? "sh" : "";
		return [
			...(p.input && !edits.length ? [codeBox(p.input, lang, o.say, lang ? t`Lệnh` : p.name)] : []),
			...edits.map(d => h("div", "diff", ...d.map(([k, s]) => h("div", SIGN[k], h("span", "", k === "=" ? " " : k === "-" ? "−" : k), k === "…" ? "" : s || " ")))),
			...(p.output ? [codeBox(t(p.output), "", o.say, p.state === "bad" ? t`Báo lỗi` : t`Kết quả`)] : []),
			...(p.cut ? [h("p", "none", t`Còn nữa, sếp xem trọn trong ${there()}.`)] : !p.output && p.state === "ok" && !edits.length ? [h("p", "none", t`Không in ra gì.`)] : []),
		];
	}
	function arrange(box: HTMLElement, els: HTMLElement[]) {
		const keep = new Set<Element>(els);
		for (const c of [...box.children]) if (!keep.has(c)) c.remove();
		let at = box.firstElementChild;
		for (const e of els) if (e === at) at = at.nextElementSibling; else box.insertBefore(e, at);
	}
	const CLASS: Record<Row["kind"], string> = { boss: "boss", text: "answer", work: "work", media: "answer", note: "note" };
	/** "swap": vừa mở hay thay cả bản; "grow": có phần mới ở cuối; "" là vẽ lại hay nạp phía trên. */
	function render(how: "swap" | "grow" | "") {
		const s = cur!, next = now = rows(s.log?.messages ?? short, sent), view = el.getBoundingClientRect().top, els: HTMLElement[] = [];
		// Đang đọc phía trên: nhớ hàng đầu tiên còn thấy để trả nó về đúng chỗ.
		const seen = !s.stick && how !== "swap" ? [...list.children].find(c => c.getBoundingClientRect().bottom > view) : undefined, was = seen?.getBoundingClientRect().top ?? 0;
		const keep = new Set<string>();
		let fresh = false;
		for (const row of next) {
			keep.add(row.key);
			let v = shown.get(row.key);
			if (v && v.row.kind !== row.kind) { shown.delete(row.key); v = undefined; }
			if (!v) {
				shown.set(row.key, v = { row, el: h("li", CLASS[row.kind] + (how === "grow" ? " is-new" : "")) });
				v.el.dataset.key = row.key;
				fillRow(v, row, null);
				fresh = true;
			} else if (!same(v.row, row)) { const old = v.row; v.row = row; fillRow(v, row, old); fresh = true; }
			els.push(v.el);
		}
		for (const key of shown.keys()) if (!keep.has(key)) shown.delete(key);
		arrange(list, els);
		showTop();
		if (seen?.isConnected) el.scrollTop += seen.getBoundingClientRect().top - was;
		if (how === "grow" && fresh && !s.stick) unread = true;
		follow();
		showJump();
	}
	/** Nhớ chỗ đang đọc của người trước khi sang người khác. */
	function leave() {
		if (!cur) return;
		const view = el.getBoundingClientRect().top, first = cur.stick ? undefined : [...list.children].find(c => c.getBoundingClientRect().bottom > view) as HTMLElement | undefined;
		if (el.clientHeight) cur.place = first ? { key: first.dataset.key!, top: first.getBoundingClientRect().top - view } : null;
		if (cur.stick) cur.log?.trim(KEEP);
		cur = null;
	}
	function enter(w: Worker) {
		leave();
		id = w.id; seenKey = ""; unread = false;
		cur = memory.get(id) ?? { log: null, fail: "", busy: "", again: false, open: new Set(), stick: true, place: null };
		// Chỉ giữ vài người gần nhất, vì ảnh trong tin khá nặng.
		memory.delete(id); memory.set(id, cur);
		if (memory.size > 4) memory.delete(memory.keys().next().value!);
		shown.clear(); list.replaceChildren();
		ctx = { cwd: w.cwd, open, say: o.say };
		render("swap");
		const back = cur.place && shown.get(cur.place.key)?.el;
		if (back) el.scrollTop += back.getBoundingClientRect().top - el.getBoundingClientRect().top - cur.place!.top; else toEnd();
	}
	onLang(() => {
		// Lời của nhân viên giả cũng đổi tiếng, nên bỏ bản đã nạp mà hỏi lại.
		for (const [key, s] of memory) if (key.startsWith("demo-")) s.log = null;
		if (cur && worker) enter(worker);
	});
	const working = () => worker && worker.action !== "idle" && worker.action !== "wait";
	setInterval(() => { if (live && cur && !document.hidden && working()) void pull(cur, id, false); }, BEAT);

	return {
		el, toEnd, follow,
		show(w, mine, few, seen) {
			const shift = id !== w.id, woke = seen && !live;
			worker = w; sent = mine; short = few; live = seen;
			el.classList.toggle("is-still", !working());
			if (shift || !cur) enter(w); else render("");
			const key = [w.action, w.sentence, w.tokens, w.steps[0]?.at, w.chat.at(-1)?.at, w.files[0]?.at, w.idleSince, w.interns.length].join("|");
			if (live && (woke || key !== seenKey)) { seenKey = key; void pull(cur!, id, false); }
			return new Set([...shown.values()].flatMap(v => v.row.kind === "boss" && v.row.sent ? [v.row.sent] : []));
		},
		hide() { live = false; leave(); id = ""; },
	};
}

// ---- Khay file chờ gửi ----
const MOST = 10, HEAVY = 64 * 1024 * 1024;
export interface TrayView {
	el: HTMLElement; pick: HTMLButtonElement;
	/** Vẽ khay của người đang nhắn. */
	show(can: boolean): void;
	readonly count: number;
	/** Lấy hết ra để gửi. */
	take(): Clip[];
	/** Tin hỏng, sếp muốn sửa: trả file về khay. */
	back(clips: Clip[]): void;
	/** Cất file xuống máy, trả về đường dẫn; nhắn chung nhiều người thì chỉ cất một lần. */
	store(c: Clip): Promise<string>;
}
/** `key`: đang nhắn cho ai; `drop`: vùng nhận file kéo thả. */
export function makeTray(o: { on: UiActions; key(): string; drop: HTMLElement; box: HTMLElement; say(s: string): void; changed(): void }): TrayView {
	const el = h("ul", "tray"), input = h("input"), files = new WeakMap<Clip, File>(), storing = new WeakMap<Clip, Promise<string>>(), waiting = new Map<string, Clip[]>();
	let can = false, shownAs: Clip[] | null = null;
	const none: Clip[] = [], mine = () => waiting.get(o.key()) ?? none;
	const set = (list: Clip[]) => { waiting.set(o.key(), list); show(can); o.changed(); };
	Object.assign(input, { type: "file", multiple: true });
	input.addEventListener("change", () => { add([...input.files ?? []]); input.value = ""; o.box.focus(); });
	const pick = button("tool", () => input.click(), icon(ICON.clip));
	live(() => { pick.ariaLabel = t`Kèm file`; });
	onLang(() => { shownAs = null; });
	function add(list: File[]) {
		if (!can || !list.length) return;
		const heavy = list.filter(f => f.size > HEAVY), room = MOST - mine().length, ok = list.filter(f => f.size <= HEAVY && f.size > 0).slice(0, Math.max(0, room));
		if (heavy.length) o.say(t`${heavy[0].name} nặng quá 64 MB, em không kèm được.`);
		else if (ok.length < list.length) o.say(list.length > room ? t`Mỗi tin kèm tối đa ${MOST} file.` : t`File trống hay thư mục thì không kèm được.`);
		if (!ok.length) return;
		set([...mine(), ...ok.map((f, i): Clip => {
			const kind = /^(image|video|audio)\//.exec(f.type)?.[1] as Clip["type"] | undefined, now = new Date().toTimeString().slice(0, 8).replaceAll(":", "");
			// Ảnh dán từ khay nhớ tên nào cũng là image.png.
			// shortcut: địa chỉ blob giữ tới khi tắt app vì tin đã gửi còn hiện ảnh; dán hàng trăm ảnh nặng một phiên thì mới cần dọn.
			const c: Clip = { type: kind ?? "file", src: kind ? URL.createObjectURL(f) : "", name: f.name === "image.png" ? `anh-${now}${i ? `-${i}` : ""}.png` : f.name };
			files.set(c, f);
			return c;
		})]);
	}
	function show(on: boolean) {
		can = on;
		put(pick, { disabled: !can });
		const list = mine();
		if (list === shownAs) return;
		shownAs = list;
		put(el, { hidden: !list.length });
		el.replaceChildren(...list.map(c => {
			const cut = tool(t`Bỏ ${c.name}`, ICON.close, () => { set(mine().filter(x => x !== c)); o.box.focus(); }), img = h("img");
			if (c.type === "image") Object.assign(img, { src: c.src, alt: "", draggable: false });
			const li = h("li", "", c.type === "image" ? img : icon(ICON.file), h("span", "", c.name), cut);
			li.title = c.name;
			return li;
		}));
	}
	o.box.addEventListener("paste", e => {
		const data = e.clipboardData, list = [...data?.files ?? []];
		// Chép từ Word, Excel có cả chữ lẫn ảnh: sếp muốn chữ.
		if (!list.length || data!.getData("text/plain").trim()) return;
		e.preventDefault();
		add(list);
	});
	const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false, inside = (e: DragEvent) => can && o.drop.contains(e.target as Node);
	// Thả ra ngoài khung thì chặn luôn, kẻo trang app bị thay bằng file đó.
	addEventListener("dragover", e => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		e.dataTransfer!.dropEffect = inside(e) ? "copy" : "none";
		o.drop.classList.toggle("is-drop", inside(e));
	});
	addEventListener("dragleave", e => { if (!e.relatedTarget) o.drop.classList.remove("is-drop"); });
	addEventListener("drop", e => {
		o.drop.classList.remove("is-drop");
		if (!hasFiles(e)) return;
		e.preventDefault();
		if (inside(e)) { add([...e.dataTransfer!.files]); o.box.focus(); }
	});
	return {
		el, pick, show,
		get count() { return mine().length; },
		take() { const list = mine(); if (list.length) set(none); return list; },
		back(list) { if (list.length) set([...list, ...mine()].slice(0, MOST)); },
		store(c) {
			if (c.path) return Promise.resolve(c.path);
			let job = storing.get(c);
			if (!job) {
				storing.set(c, job = (async () => c.path = await o.on.attach(c.name, new Uint8Array(await files.get(c)!.arrayBuffer())))());
				job.catch(() => storing.delete(c));
			}
			return job;
		},
	};
}

// ---- Chọn model và mức suy nghĩ ----
/** Tên mức của tiện ích và CLI là chữ Anh; Claude Desktop thì đã theo ngôn ngữ của nó. */
const LEVELS: Record<string, string> = { low: "Thấp", medium: "Trung bình", high: "Cao", xhigh: "Cao hơn", "extra high": "Cao hơn", max: "Tối đa" };
const level = (name: string) => t(LEVELS[name.toLowerCase()] ?? name);
export function makeModel(o: { on: UiActions; say(s: string): void }): { el: HTMLButtonElement; menu: HTMLElement; show(w: Worker | null, can: boolean): void } {
	const name = h("span"), el = button("model", () => {}, name, icon(ICON.more)), menu = h("div", "menu models paper"), list = h("div"), effort = h("div", "effort"), head = h("p", "", fixed(() => t`Model cho phiên này`)), note = h("p", "note");
	/** Model vừa chọn: nhật ký chỉ ghi model mới từ câu trả lời kế tiếp, nên nhớ tạm tới lúc đó. */
	const chosen = new Map<string, { name: string; from: string }>();
	/** Mức đọc được lần gần nhất, đi với model lúc đó; nhật ký không ghi mức. */
	const levels = new Map<string, { name: string; model: string }>();
	let worker: Worker | null = null, usable = false, busy = "", turn = 0;
	menu.popover = "auto";
	el.popoverTargetElement = menu;
	list.role = "group"; list.ariaLabel = "Model";
	effort.role = "group"; effort.hidden = true;
	menu.append(head, list, effort, note);
	live(() => { effort.ariaLabel = t`Mức suy nghĩ`; });
	const open = (w: Worker) => menu.matches(":popover-open") && worker?.id === w.id;
	const modelOf = (w: Worker) => chosen.get(w.id)?.name ?? modelName(w.model);
	const line = (s: string, cls = "none") => { list.replaceChildren(h("p", cls, s)); effort.hidden = true; };
	const paint = (all: Model[], w: Worker) => list.replaceChildren(...all.map(m => {
		const b = button("", () => void pick(w, m), h("span", "", h("strong", "", m.name), h("small", "", m.about)), ...(m.current ? [icon(ICON.check)] : []));
		b.ariaPressed = String(m.current);
		return b;
	}));
	const say = (s: string) => { effort.replaceChildren(h("p", "", s)); effort.hidden = false; };
	/** Nhớ mức đang dùng rồi vẽ hàng mức; không có mức nào thì giấu cả hàng. */
	function paintEffort(all: Effort[], w: Worker) {
		const now = all.find(e => e.current);
		if (now) levels.set(w.id, { name: now.name, model: modelOf(w) }); else levels.delete(w.id);
		if (!open(w)) return;
		say(t`Mức suy nghĩ: ${now ? level(now.name) : t`không rõ`}`);
		effort.hidden = !all.length;
		effort.append(h("div", "", ...all.map(e => {
			const b = button("", () => void tune(w, e), level(e.name));
			b.ariaPressed = String(e.current);
			return b;
		})));
	}
	async function loadEffort(w: Worker) {
		const mine = turn;
		say(t`Đang xem mức suy nghĩ…`);
		try {
			const all = await o.on.efforts(w.id);
			if (mine === turn) paintEffort(all, w);
		} catch (e) {
			if (mine !== turn) return;
			levels.delete(w.id);
			say(t`Mức suy nghĩ: ${t`không rõ`}`);
			effort.append(h("p", "is-bad", why(e)));
		}
		show(worker, usable);
	}
	async function load(w: Worker) {
		const mine = ++turn;
		line(t`Đang hỏi ${t(PLACE[w.app].name)}…`);
		try {
			const all = await o.on.models(w.id);
			if (mine !== turn) return;
			if (!all.length) return line(t`Chưa biết có model nào.`);
			paint(all, w);
			await loadEffort(w);
		} catch (e) { if (mine === turn) { line(""); list.replaceChildren(h("p", "is-bad", h("span", "", why(e))), button("link", () => void load(w), t`Thử lại`)); } }
	}
	async function pick(w: Worker, m: Model) {
		if (busy) return;
		if (m.current) return menu.hidePopover();
		busy = w.id;
		turn++;
		line(t`Đang đổi sang ${m.name}…`);
		show(worker, usable);
		const at = t(PLACE[w.app].name);
		try {
			await o.on.setModel(w.id, m.id);
			levels.delete(w.id); // mỗi model có mức riêng
			const all = await o.on.models(w.id), now = all.find(x => x.current);
			if (now) chosen.set(w.id, { name: now.name, from: w.model });
			o.say(!now ? t`Đã chọn ${m.name}, nhưng chưa thấy ${at} xác nhận.` : now.id === m.id ? t`Đã đổi sang ${now.name}.` : t`${at} vẫn đang dùng ${now.name}.`);
			// Giữ bảng mở để chọn tiếp mức cho model mới.
			if (open(w)) { paint(all, w); void loadEffort(w); }
		} catch (e) {
			o.say(t`Chưa đổi được model: ${why(e)}`);
			if (open(w)) void load(w);
		}
		busy = "";
		show(worker, usable);
	}
	async function tune(w: Worker, e: Effort) {
		if (busy || e.current) return;
		busy = w.id;
		turn++;
		say(t`Đang đổi mức suy nghĩ sang ${level(e.name)}…`);
		show(worker, usable);
		try {
			const all = await o.on.setEffort(w.id, e.name), now = all.find(x => x.current);
			paintEffort(all, w);
			o.say(now ? t`Mức suy nghĩ giờ là ${level(now.name)}.` : t`Đã chọn ${level(e.name)}, nhưng chưa thấy ${t(PLACE[w.app].name)} xác nhận.`);
		} catch (x) {
			o.say(t`Chưa đổi được mức suy nghĩ: ${why(x)}`);
			if (open(w)) void loadEffort(w);
		}
		busy = "";
		show(worker, usable);
	}
	menu.addEventListener("beforetoggle", e => {
		if (e.newState !== "open" || !worker) { turn++; return; }
		// Tiện ích Claude tự lưu lựa chọn vào cài đặt chung, nên sếp phải biết trước khi bấm.
		note.hidden = worker.app !== "rscode" && worker.app !== "vscode";
		note.textContent = t`Đổi ở đây thì các phiên mới cũng dùng theo.`;
		if (busy) line(t`Đang đổi…`); else void load(worker);
	});
	function show(w: Worker | null, can: boolean) {
		if (worker?.id !== w?.id && menu.matches(":popover-open")) menu.hidePopover();
		worker = w; usable = can;
		const pickd = w && chosen.get(w.id);
		if (pickd && w.model !== pickd.from) chosen.delete(w.id);
		const now = w ? modelOf(w) : "", at = w && levels.get(w.id);
		put(el, { hidden: !w || (!now && !can), disabled: !can });
		text(name, w && busy === w.id ? t`Đang đổi…` : !now ? t`Chọn model` : at && at.model === now ? `${now} · ${level(at.name)}` : now);
		el.ariaLabel = `Model: ${name.textContent}`;
	}
	return { el, menu, show };
}

// ---- Bề ngang bảng ----
const NARROW = 320, USUAL = 340, WIDE = 760, EDGE = 16;
/** Mép trái kéo được và nút phóng to. `width` là bề ngang phòng phải nhường; phóng to thì phủ lên phòng nên không tính. */
export function makeGrip(root: HTMLElement, panel: HTMLElement): { grip: HTMLElement; grow: HTMLButtonElement; readonly width: number; big: boolean } {
	const KEY = "be-ngang-bang", grip = h("div", "edge");
	let want = Number(localStorage.getItem(KEY)) || USUAL, big = false, width = 0;
	// Chừa chỗ cho thẻ góc trái và thanh công cụ.
	const most = () => Math.max(USUAL, Math.min(WIDE, innerWidth - 540)), fit = (v: number) => Math.round(Math.max(NARROW, Math.min(most(), v)));
	const grow = tool(() => big ? t`Thu lại` : t`Phóng to`, ICON.big, () => setBig(!big));
	function apply() {
		width = fit(want);
		root.style.setProperty("--panel", `${width + EDGE}px`);
		grip.ariaValueNow = String(width); grip.ariaValueMin = String(NARROW); grip.ariaValueMax = String(most());
	}
	const set = (v: number) => { want = fit(v); apply(); localStorage.setItem(KEY, String(want)); };
	function setBig(v: boolean) {
		big = v;
		panel.classList.toggle("is-big", v);
		grow.ariaLabel = v ? t`Thu lại` : t`Phóng to`;
		grow.replaceChildren(icon(v ? ICON.small : ICON.big));
	}
	grip.role = "separator"; grip.tabIndex = 0; grip.ariaOrientation = "vertical";
	live(() => { grip.ariaLabel = t`Bề ngang bảng`; grip.title = t`Kéo để đổi bề ngang, bấm đúp để về như cũ`; });
	let from = 0, at = 0;
	const move = (e: PointerEvent) => set(from + at - e.clientX), done = () => { root.classList.remove("is-sizing"); grip.removeEventListener("pointermove", move); };
	grip.addEventListener("pointerdown", e => {
		if (e.button) return;
		e.preventDefault();
		grip.setPointerCapture(e.pointerId);
		from = width; at = e.clientX;
		root.classList.add("is-sizing");
		grip.addEventListener("pointermove", move);
	});
	grip.addEventListener("lostpointercapture", done);
	grip.addEventListener("dblclick", () => set(USUAL));
	grip.addEventListener("keydown", e => {
		const v = e.key === "ArrowLeft" ? width + 20 : e.key === "ArrowRight" ? width - 20 : e.key === "Home" ? NARROW : e.key === "End" ? most() : 0;
		if (!v) return;
		e.preventDefault(); e.stopPropagation();
		set(v);
	});
	addEventListener("resize", apply);
	apply();
	return { grip, grow, get width() { return width + EDGE; }, get big() { return big; }, set big(v) { setBig(v); } };
}
