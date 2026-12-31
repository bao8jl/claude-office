// Ai đang cần sếp, và lời sếp vừa gửi nằm đâu trong cuộc trò chuyện. Không dính giao diện nên kiểm tra tự động được.
import type { ChatPage, Late, Message, Part } from "./contract.ts";
import { lang, t } from "./i18n.ts";
import type { Turn, Worker } from "./types.ts";

export interface Need { w: Worker; why: "wait" | "error" | "done"; at: number }
/** Lỗi thoáng qua thì nhân viên tự sửa; kéo dài hơn chừng này mới phiền tới sếp. */
export const ERROR_HOLD = 5_000;

/** Nhớ ai vừa xong mà sếp chưa xem, trong một lần chạy app. */
export class Inbox {
	private busy = new Set<string>();
	private fresh = new Set<string>();
	/** `seen` là người sếp đang mở xem. */
	look(workers: Worker[], seen: string | null, now: number): Need[] {
		const out: Need[] = [], last = (w: Worker) => w.steps[0]?.at || w.since || now;
		for (const w of workers) {
			if (w.action === "idle") { if (this.busy.delete(w.id)) this.fresh.add(w.id); }
			else { this.busy.add(w.id); this.fresh.delete(w.id); }
			if (w.id === seen) this.fresh.delete(w.id);
			if (w.action === "wait") out.push({ w, why: "wait", at: last(w) });
			else if (w.action === "error" && now - last(w) >= ERROR_HOLD) out.push({ w, why: "error", at: last(w) });
			else if (this.fresh.has(w.id)) out.push({ w, why: "done", at: w.idleSince });
		}
		// Chờ lâu nhất đứng đầu; việc xong thì mới nhất đứng đầu.
		const rank = { wait: 0, error: 1, done: 2 };
		return out.sort((a, b) => rank[a.why] - rank[b.why] || (a.why === "done" ? b.at - a.at : a.at - b.at));
	}
}

/** Một thứ kèm trong tin: xem được ngay (có `src`), hoặc chỉ là một file để bấm mở. */
export interface Clip { type: Media["type"] | "file"; src: string; name: string; path?: string }
/** Một lời sếp gửi từ app. `state`: chờ lượt, đang gửi, đã tới, hỏng. */
export interface Sent { id: string; at: number; text: string; state: "queue" | "sending" | "sent" | "bad"; note: string; clips?: Clip[] }

const PATH = /^\s*"?([a-z]:[\\/](?:[^<>:"|?*\n]*[\\/])?([^<>:"|?*\\/\n]+\.\w{1,8}))"?\s*$/i;
/** File sếp gửi kèm nằm trong tin là đường dẫn trần, mỗi đường một dòng: tách khỏi lời. */
export function unpath(text: string): { text: string; clips: Clip[] } {
	const clips: Clip[] = [], left = text.split("\n").filter(line => {
		const m = PATH.exec(line);
		if (m) clips.push({ type: "file", src: "", name: m[2], path: m[1] });
		return !m;
	});
	return { text: clips.length ? left.join("\n").trim() : text, clips };
}
// Nhật ký có thể đã cắt ngắn lời dài, nên chỉ so đoạn đầu.
const head = (s: string) => unpath(s).text.replace(/\s+/g, " ").trim().slice(0, 60);
/** Ghép lời vừa gửi vào trò chuyện: lời nào nhật ký đã có thì gắn vào đúng lời đó, chưa có thì đứng theo giờ. */
export function weave<T extends Turn>(chat: T[], sent: Sent[]): ((T | Turn) & { sent?: Sent })[] {
	const left = [...sent];
	const out: ((T | Turn) & { sent?: Sent })[] = chat.map(t => {
		const i = t.boss ? left.findIndex(s => t.at >= s.at && head(s.text) === head(t.text)) : -1;
		return i < 0 ? t : { ...t, sent: left.splice(i, 1)[0] };
	});
	for (const s of left) {
		// Lệnh như /compact không vào nhật ký: đã trôi khỏi phần còn nhớ thì thôi hiện.
		if (s.state === "sent" && chat.length && s.at < chat[0].at) continue;
		const later = s.state === "sent" ? out.findIndex(t => t.at > s.at) : -1;
		out.splice(later < 0 ? out.length : later, 0, { at: s.at, boss: true, text: s.text, sent: s });
	}
	return out;
}

type Of<K> = Extract<Part, { kind: K }>;
export type Media = Of<"media">;
export type Tool = Of<"tool">;
/** Phần trò chuyện đã nạp của một phiên, xếp theo trang để bỏ bớt trang cũ rồi hỏi lại đúng chỗ. */
export class Log {
	private pages: { start: number; messages: Message[] }[] = [];
	/** Mọi kết quả tới sau: trang cũ nạp lại vẫn chưa có kết quả nằm ở trang mới hơn. */
	private late = new Map<string, Late>();
	private flat: Message[] | null = null;
	end: number;
	more: boolean;
	constructor(p: ChatPage) { this.end = p.end; this.more = p.more; this.put(p, true); }
	get start(): number { return this.pages[0].start; }
	/** Phần viết tiếp của một tin nối vào chính tin đó, dù nằm ở trang khác hay có lời sếp chen giữa. */
	get messages(): Message[] {
		if (this.flat) return this.flat;
		const out: Message[] = [], at = new Map<string, number>();
		for (const m of this.pages.flatMap(p => p.messages)) {
			const i = at.get(m.key);
			if (i === undefined) at.set(m.key, out.push(m) - 1);
			else out[i] = { ...out[i], parts: [...out[i].parts, ...m.parts] };
		}
		return this.flat = out;
	}
	private put(p: ChatPage, top: boolean) {
		for (const l of p.late) this.late.set(l.id, l);
		const page = { start: p.start, messages: p.messages };
		if (top) this.pages.unshift(page); else this.pages.push(page);
		const fresh = new Set(p.late.map(l => l.id));
		for (const o of this.pages) if (o === page || fresh.size) o.messages = o.messages.map(m => this.settle(m, o === page ? null : fresh));
		this.flat = null;
	}
	/** Ráp kết quả tới sau vào đúng việc; tin không đổi thì giữ nguyên đối tượng để giao diện khỏi vẽ lại. */
	private settle(m: Message, only: Set<string> | null): Message {
		const hit = (p: Part) => p.kind === "tool" && p.state === "run" && (!only || only.has(p.id)) ? this.late.get(p.id) : undefined;
		if (!m.parts.some(hit)) return m;
		return { ...m, parts: m.parts.flatMap((p): Part[] => { const l = hit(p); return l ? [{ ...(p as Tool), output: l.output, cut: l.cut, state: l.state }, ...l.media] : [p]; }) };
	}
	older(p: ChatPage) {
		// Nhật ký hết mà vẫn báo còn thì thôi, kẻo hỏi mãi một chỗ.
		this.more = p.more && p.start < this.start;
		this.put(p, true);
	}
	newer(p: ChatPage) {
		this.end = p.end;
		if (p.messages.length || p.late.length) this.put(p, false);
	}
	/** Bỏ bớt trang cũ nhất, luôn chừa ít nhất `keep` tin. */
	trim(keep: number) {
		let n = this.pages.reduce((sum, p) => sum + p.messages.length, 0);
		while (this.pages.length > 1 && (n -= this.pages[0].messages.length) >= keep) { this.pages.shift(); this.more = true; this.flat = null; }
	}
}

export interface Job { id: string; part: Tool | Of<"think"> }
/** Một hàng trong khung chat. `key` giữ nguyên khi hàng đổi ruột. */
export type Row = { key: string } & (
	| { kind: "boss"; at: number; text: string; clips: Clip[]; sent?: Sent; mark: string }
	/** `end`: lời cuối của một lượt, nơi đặt giờ và nút Chép. */
	| { kind: "text"; at: number; text: string; end: boolean }
	| { kind: "work"; jobs: Job[] }
	| { kind: "media"; clips: Clip[] }
	| { kind: "note"; text: string });
/** Trải tin thành hàng: việc liền nhau gom một nhóm, ảnh liền nhau gom một hàng, kể cả khi nằm ở nhiều tin. */
export function rows(messages: Message[], sent: Sent[]): Row[] {
	const out: Row[] = [];
	const said = (m: Message) => m.parts.flatMap(p => p.kind === "text" ? [p.text] : []).join("\n\n");
	const close = () => { const t = out.findLast(r => r.kind === "text" || r.kind === "boss"); if (t?.kind === "text") t.end = true; };
	for (const t of weave(messages.map(m => ({ at: m.at, boss: m.boss, text: m.boss ? said(m) : "", m })), sent)) {
		const m = "m" in t ? t.m : null, s = t.sent;
		if (t.boss) {
			close();
			const media = m?.parts.filter(p => p.kind === "media") ?? [], { text, clips } = unpath(t.text), mine = s?.clips ?? [];
			const all: Clip[] = [...media, ...clips.filter(c => !media.some(o => o.path === c.path)).map(c => mine.find(o => o.path === c.path) ?? c)];
			// Lời ghi chú của máy (gom gọn, ngắt...) có khi nằm trong tin đứng tên sếp.
			for (const [i, p] of m?.parts.entries() ?? []) if (p.kind === "note") out.push({ key: `${m!.key}/n${i}`, kind: "note", text: p.text });
			if (text || all.length || mine.length) out.push({ key: s ? `s${s.at}` : m!.key, kind: "boss", at: t.at, text, clips: all.length ? all : mine, sent: s, mark: s ? s.state + s.note : "" });
			continue;
		}
		// Đánh số theo từng loại: ảnh của kết quả tới sau chen vào giữa cũng không làm hàng khác đổi khoá.
		const n = { text: 0, think: 0, media: 0, note: 0 };
		for (const p of m!.parts) {
			const last = out.at(-1), key = p.kind === "tool" ? p.id : `${m!.key}/${p.kind}${n[p.kind]++}`;
			if (p.kind === "text") { if (p.text.trim()) out.push({ key, kind: "text", at: t.at, text: p.text, end: false }); }
			else if (p.kind === "note") out.push({ key, kind: "note", text: p.text });
			else if (p.kind === "media") { if (last?.kind === "media") last.clips.push(p); else out.push({ key, kind: "media", clips: [p] }); }
			else if (p.kind === "think" && !p.text.trim()) continue; // nhật ký không giữ lời nghĩ thì không có gì để xem
			else if (last?.kind === "work") last.jobs.push({ id: key, part: p });
			else out.push({ key, kind: "work", jobs: [{ id: key, part: p }] });
		}
	}
	close();
	return out;
}
const VERBS: [RegExp, (n: number) => string][] = [
	[/^(Bash|PowerShell|KillShell|BashOutput)$/, n => t`chạy ${n} lệnh`], [/^Read$/, n => t`đọc ${n} file`], [/^(Edit|MultiEdit|Write|NotebookEdit)$/, n => t`sửa file ${n} lần`],
	[/^(Grep|Glob|LS|ToolSearch)$/, n => t`tìm ${n} lần`], [/^Web/, n => t`tra mạng ${n} lần`], [/^(Task|Agent)$/, n => t`giao ${n} việc`], [/^think$/, n => t`nghĩ ${n} lần`],
	[/./, n => t`làm ${n} việc khác`],
];
/** "Đọc 3 file, chạy 2 lệnh" cho một nhóm việc. */
export function workTitle(jobs: Job[]): string {
	const count = new Map<number, number>();
	for (const { part } of jobs) { const i = VERBS.findIndex(([r]) => r.test(part.kind === "tool" ? part.name : "think")); count.set(i, (count.get(i) ?? 0) + 1); }
	const s = [...count].map(([i, n]) => VERBS[i][1](n)).join(", ");
	return s[0].toUpperCase() + s.slice(1);
}

export type Change = ["=" | "-" | "+" | "…", string];
/** Khác biệt theo dòng, giữ 2 dòng quanh chỗ đổi. */
export function diff(before: string, after: string): Change[] {
	const a = before ? before.replace(/\r/g, "").split("\n") : [], b = after ? after.replace(/\r/g, "").split("\n") : [];
	let top = 0, end = 0;
	while (top < a.length && top < b.length && a[top] === b[top]) top++;
	while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
	const x = a.slice(top, a.length - end), y = b.slice(top, b.length - end), mid: Change[] = [];
	// shortcut: hai đoạn quá dài thì coi như thay cả đoạn, tránh bảng so lớn.
	if (x.length * y.length > 90_000) mid.push(...x.map((l): Change => ["-", l]), ...y.map((l): Change => ["+", l]));
	else {
		const w = y.length + 1, best = new Uint16Array((x.length + 1) * w);
		for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) best[i * w + j] = x[i] === y[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
		for (let i = 0, j = 0; i < x.length || j < y.length;) {
			if (i < x.length && j < y.length && x[i] === y[j]) { mid.push(["=", x[i++]]); j++; }
			else if (i < x.length && (j >= y.length || best[(i + 1) * w + j] >= best[i * w + j + 1])) mid.push(["-", x[i++]]);
			else mid.push(["+", y[j++]]);
		}
	}
	const all: Change[] = [...a.slice(0, top).map((l): Change => ["=", l]), ...mid, ...a.slice(a.length - end).map((l): Change => ["=", l])];
	const near = (i: number) => { for (let k = Math.max(0, i - 2); k <= i + 2 && k < all.length; k++) if (all[k][0] !== "=") return true; return false; };
	const out: Change[] = [];
	all.forEach((c, i) => { if (near(i)) out.push(c); else if (out.at(-1)?.[0] !== "…") out.push(["…", ""]); });
	return out;
}

/** Liên kết trong lời Claude là chữ lạ: chỉ nhận trang web, thư, hoặc file nằm trong dự án. */
export function linkOf(href: string, cwd: string): { url: string } | { path: string } | null {
	href = href.trim();
	if (/^(https?:\/\/|mailto:)/i.test(href)) return URL.canParse(href) ? { url: href } : null;
	let path = href.replace(/[?#].*$/, "").replace(/(:\d+)+$/, "");
	try { path = decodeURIComponent(path); } catch { /* tên file có dấu % thật */ }
	path = path.replaceAll("/", "\\").replace(/^(\.\\)+/, "");
	const home = cwd.replace(/[\\/]+$/, ""), full = /^[a-z]:\\/i.test(path) ? path : `${home}\\${path}`;
	if (!path || !home || path.startsWith("\\") || /[<>"|?*\n]/.test(path) || /:/.test(full.slice(2)) || full.split("\\").includes("..")) return null;
	return full.toLowerCase().startsWith(`${home.toLowerCase()}\\`) ? { path: full } : null;
}

/** "claude-opus-5-6-20260801" thành "Opus 5.6". */
export function modelName(id: string): string {
	const m = /([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id.toLowerCase().replace(/^claude-/, ""));
	return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ""}` : id.startsWith("<") ? "" : id;
}
/** Tiếng Việt viết 1,2, tiếng Anh viết 1.2. */
const millions = (n: number) => (n / 1e6).toFixed(1).replace(".", lang === "en" ? "." : ",");
/** Kiểu gọn cho chỗ chật: 84k, 1,2M. Chưa biết thì trống. */
export const tokenShort = (n: number): string => n <= 0 ? "" : n < 1000 ? String(n) : n < 999_500 ? `${Math.round(n / 1000)}k` : `${millions(n)}M`;
export function tokenText(n: number): string {
	return n < 1_000 ? t`dưới 1 nghìn token` : n < 1_000_000 ? t`${Math.round(n / 1_000)} nghìn token` : t`${millions(n)} triệu token`;
}
const KINDS: Record<string, string> = { explore: "tìm kiếm", "general-purpose": "việc chung", claude: "việc chung", plan: "lên kế hoạch", "web-fetch": "đọc trang mạng", "code-reviewer": "soát mã" };
export const kindName = (kind: string) => t(KINDS[kind.toLowerCase()] ?? kind);
