export type Action = "think" | "read" | "write" | "command" | "web" | "delegate" | "wait" | "error" | "idle" | "unknown";
export interface Step { at: number; text: string }
export interface Intern { id: string; kind: string; job: string }
export interface Worker {
	id: string; pid: number; title: string; cwd: string; project: string; action: Action; sentence: string;
	since: number; idleSince: number; steps: Step[]; reply: string; interns: Intern[];
	/** Phiên này mở trong RSCode nên nhắn vào được từ app. */
	rscode: boolean;
}
export interface Stats { done: number; workMs: number; atLeast: boolean; best: string; bestMs: number }
export interface Office { workers: Worker[]; stats: Stats; visible: boolean }
