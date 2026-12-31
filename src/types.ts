export type Action = "think" | "read" | "write" | "command" | "web" | "delegate" | "wait" | "error" | "idle" | "unknown";
export interface Step { at: number; text: string }
export interface Intern {
	id: string; kind: string; job: string;
	action: Action; sentence: string;
	/** Lúc được giao việc, 0 là không biết. */
	since: number;
	/** Số token đã tiêu, 0 là chưa biết. */
	tokens: number;
}
/** Một lời trong cuộc trò chuyện; `boss` là sếp nói. */
export interface Turn { at: number; boss: boolean; text: string }
export interface Touched { path: string; at: number; times: number }
export type App = "rscode" | "vscode" | "cli" | "desktop" | "other";
export interface Worker {
	id: string; pid: number; title: string; cwd: string; project: string; action: Action; sentence: string;
	since: number; idleSince: number; steps: Step[]; reply: string; interns: Intern[];
	/** Phiên này đang chạy ở đâu. */
	app: App;
	/** Vì sao không nhắn vào hay đổi model được từ đây; rỗng là được. */
	locked: string;
	/** Khoảng chục lời gần nhất, cũ trước mới sau. */
	chat: Turn[];
	/** File vừa viết hay sửa, mới nhất trước. */
	files: Touched[];
	/** Độ dài cuộc trò chuyện ở lượt gần nhất (token), 0 là không biết. */
	tokens: number;
	model: string;
}
/** Một lượt việc đã xong trong hôm nay. `id` là phiên làm nó. */
export interface Done { id: string; project: string; ask: string; at: number; ms: number }
export interface Stats { done: number; workMs: number; atLeast: boolean; best: string; bestMs: number }
export interface Office { workers: Worker[]; stats: Stats; visible: boolean;
	/** Sếp đã rời máy vài phút. */
	away?: boolean;
	/** Việc xong hôm nay, mới nhất trước, tối đa 60. */
	journal: Done[];
}
