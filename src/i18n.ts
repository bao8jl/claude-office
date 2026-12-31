// Hai ngôn ngữ của app. Câu Việt trong mã cũng là khoá tìm bản Anh trong en.json; phần Windows (lang.rs) dùng chung bảng đó.
// Trong en.json: {0} là giá trị, {0|file|files} là chữ số ít hay số nhiều theo giá trị.
import en from "./en.json" with { type: "json" };

export type Lang = "vi" | "en";
export let lang: Lang = "vi";
const EN = new Map<string, string>(Object.entries(en)), hooks: (() => void)[] = [];

export const onLang = (redo: () => void) => { hooks.push(redo); };
/** Viết ngay, và viết lại mỗi khi đổi ngôn ngữ; chỉ cho thứ dựng một lần, vì không có đường gỡ. */
export const live = (write: () => void) => { onLang(write); write(); };
export function setLang(to: Lang) {
	lang = to;
	document.documentElement.lang = to;
	for (const redo of hooks) redo();
}

const put = (s: string, v: unknown[]) => s.replace(/\{(\d)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, i, one?: string, many?: string) => one === undefined ? String(v[i]) : String(v[i]) === "1" ? one : many!);
/** Câu của app: t`Xong ${n} việc`, hoặc t(câu nằm sẵn trong bảng). Không có bản Anh thì giữ nguyên. */
export function t(s: TemplateStringsArray | string, ...v: unknown[]): string {
	if (typeof s === "string") return lang === "en" ? EN.get(s) ?? s : s;
	const key = s.reduce((a, b, i) => `${a}{${i - 1}}${b}`);
	return put(lang === "en" ? EN.get(key) ?? key : key, v);
}

/** Tên nơi chạy phiên nằm lọt giữa câu của phần Windows; giá trị khác là chữ của sếp hay của Claude, để nguyên. */
const PLACES = ["cửa sổ dòng lệnh", "nơi đang chạy phiên"];
let forms: [RegExp, string][] | null = null;
const low = (s: string) => s.slice(0, 1).toLowerCase() + s.slice(1);
/** Câu phần Windows (hay nhân viên giả) đã ghép sẵn giá trị: dò theo khuôn để lấy lại giá trị. */
export function speak(s: string): string {
	if (lang === "vi" || !s) return s;
	if (EN.has(s)) return EN.get(s)!;
	if (s.startsWith("Xin phép ")) return t`Xin phép ${low(speak(`Đang ${s.slice(9)}`))}`;
	forms ??= [...EN].filter(([k]) => k.includes("{") && k.length > 11).sort(([a], [b]) => b.length - a.length)
		.map(([k, v]) => [new RegExp(`^${k.replace(/[.*+?^$()[\]\\|]/g, "\\$&").replace(/\{\d\}/g, "(.*?)")}$`, "s"), v]);
	for (const [form, v] of forms) {
		const m = form.exec(s);
		if (m) return put(v, m.slice(1).map(x => PLACES.includes(x) ? t(x) : x));
	}
	return s;
}

const DONE: Record<string, string> = {
	Building: "Built", Checking: "Checked", Directing: "Directed", Downloading: "Downloaded", Editing: "Edited", Handing: "Handed", Installing: "Installed", Looking: "Looked",
	Messaging: "Messaged", Planning: "Planned", Pushing: "Pushed", Reading: "Read", Running: "Ran", Rummaging: "Rummaged", Saving: "Saved", Searching: "Searched", Stopping: "Stopped",
	Taking: "Took", Thinking: "Thought", Using: "Used", Waiting: "Waited", Watching: "Watched", Working: "Worked", Writing: "Wrote",
};
/** Việc đang chạy. Nhật ký trò chuyện bỏ sẵn chữ "Đang" ở đầu nên gắn lại rồi mới tra. */
export function doing(s: string): string {
	if (lang === "vi") return s;
	const full = s.startsWith("Đang ") ? s : `Đang ${low(s)}`, out = speak(full);
	return out === full ? speak(s) : out;
}
/** "Đang đọc file" thành "Đọc file" khi việc đã xong. */
export const past = (s: string) => lang === "vi" ? s.replace(/^Đang (.)/u, (_, c: string) => c.toUpperCase()) : doing(s).replace(/^\w+/, w => DONE[w] ?? w);
