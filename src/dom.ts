// Đồ nghề dựng trang dùng chung. Chữ lạ chỉ vào bằng nút chữ nên không chạy được mã.
import { lang, live, speak, t as tr } from "./i18n.ts";

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	if (cls) el.className = cls;
	el.append(...kids);
	return el;
}
/** Chữ dựng một lần mà vẫn đổi theo ngôn ngữ. */
export function fixed(s: () => string): Text {
	const n = new Text();
	live(() => { n.data = s(); });
	return n;
}
export function icon(d: string): SVGSVGElement {
	const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	path.setAttribute("d", d);
	svg.append(path);
	return svg;
}
export function button(cls: string, click: () => void, ...kids: (Node | string)[]): HTMLButtonElement {
	const b = h("button", cls, ...kids);
	b.type = "button";
	b.addEventListener("click", click);
	return b;
}
/** `name` là hàm thì nút dựng một lần, tên tự đổi theo ngôn ngữ. */
export function tool(name: string | (() => string), d: string, click: () => void): HTMLButtonElement {
	const b = button("tool", click, icon(d));
	if (typeof name === "string") b.ariaLabel = name; else live(() => { b.ariaLabel = name(); });
	return b;
}
/** Chỉ ghi khi khác, để chữ đang bôi đen và chỗ đang cuộn không mất, và trình duyệt khỏi tính lại trang. */
export function put<T extends Element>(el: T, o: Partial<T>) {
	for (const k in o) if (el[k] !== o[k]) el[k] = o[k]!;
}
export const text = (el: Element, s: string) => put(el, { textContent: s });
/** Chữ thời gian tự chạy: có `lead` thì là đã kéo dài bao lâu ("chờ 3 phút"), không thì là "3 phút trước". */
export function timed(at: number, lead = "", t = h("time")): HTMLTimeElement {
	t.dataset.at = String(at);
	if (lead) t.dataset.lead = lead;
	return retime(t);
}
export function retime(t: HTMLTimeElement): HTMLTimeElement {
	const at = +t.dataset.at!, { lead } = t.dataset;
	text(t, !lead ? ago(at) : at > 0 ? `${lead} ${span(Date.now() - at)}` : "");
	return t;
}
const filled = new WeakMap<Element, string>();
/** Dựng lại danh sách chỉ khi nội dung (hay `also`) đổi; danh sách trống thì hiện câu `none`. */
export function fill<T>(list: HTMLElement, items: T[], make: (item: T) => HTMLElement, also: unknown = 0, none = "") {
	const src = JSON.stringify([items, also, lang]);
	if (filled.get(list) === src) return;
	filled.set(list, src);
	if (!items.length && none) list.replaceChildren(h("li", "none", none));
	else list.replaceChildren(...items.map(make));
}

export function span(ms: number): string {
	const m = Math.floor(ms / 60_000), hours = Math.floor(m / 60);
	return m < 1 ? tr`dưới 1 phút` : m < 60 ? tr`${m} phút` : hours < 24 ? tr`${hours} giờ` + (m % 60 ? tr` ${m % 60} phút` : "") : tr`${Math.floor(hours / 24)} ngày`;
}
export const ago = (at: number) => at <= 0 ? tr`không rõ` : Date.now() - at < 60_000 ? tr`vừa xong` : tr`${span(Date.now() - at)} trước`;
export const fault = (e: unknown) => e instanceof Error ? e.message : String(e);
export const why = (e: unknown) => speak(fault(e));
export const hour = (at: number) => new Date(at).toLocaleTimeString(lang === "en" ? "en-GB" : "vi-VN", { hour: "2-digit", minute: "2-digit" });
