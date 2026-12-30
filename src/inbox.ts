// Ai đang cần sếp, và lời sếp vừa gửi nằm đâu trong cuộc trò chuyện. Không dính giao diện nên kiểm tra tự động được.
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

/** Một lời sếp gửi từ app. `state`: chờ lượt, đang gửi, đã tới, hỏng. */
export interface Sent { id: string; at: number; text: string; state: "queue" | "sending" | "sent" | "bad"; note: string }
export interface Line extends Turn { sent?: Sent }

// Nhật ký có thể đã cắt ngắn lời dài, nên chỉ so đoạn đầu.
const head = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);
/** Ghép lời vừa gửi vào trò chuyện: lời nào nhật ký đã có thì gắn vào đúng lời đó, chưa có thì đứng theo giờ. */
export function weave(chat: Turn[], sent: Sent[]): Line[] {
	const left = [...sent];
	const out: Line[] = chat.map(t => {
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

/** "claude-opus-5-6-20260801" thành "Opus 5.6". */
export function modelName(id: string): string {
	const m = /([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id.toLowerCase().replace(/^claude-/, ""));
	return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ""}` : id.startsWith("<") ? "" : id;
}
export function tokenText(n: number): string {
	return n < 1_000 ? "dưới 1 nghìn token" : n < 1_000_000 ? `${Math.round(n / 1_000)} nghìn token` : `${(n / 1_000_000).toFixed(1).replace(".", ",")} triệu token`;
}
const KINDS: Record<string, string> = { explore: "tìm kiếm", "general-purpose": "việc chung", claude: "việc chung", plan: "lên kế hoạch", "web-fetch": "đọc trang mạng", "code-reviewer": "soát mã" };
export const kindName = (kind: string) => KINDS[kind.toLowerCase()] ?? kind;
