// Cầu nối tới phần Windows. Mở bằng trình duyệt (lúc phát triển) thì không có dữ liệu thật.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Office } from "./types.ts";

const app = "__TAURI_INTERNALS__" in window;
export interface Saved { people: Record<string, { name: string; seed: number; at: number }>; volume: number }

export async function watchOffice(on: (o: Office) => void): Promise<void> {
	if (!app) return on({ workers: [], stats: { done: 0, workMs: 0, atLeast: false, best: "", bestMs: 0 }, visible: true });
	await listen<Office>("office", e => on(e.payload));
	on(await invoke<Office>("office"));
}
export async function load(): Promise<Saved> {
	const s = app ? await invoke<Partial<Saved> | null>("load") : null;
	return { people: s?.people ?? {}, volume: s?.volume ?? 0.25 };
}
export const save = (s: Saved): Promise<void> => (app ? invoke("save", { settings: s }) : Promise.resolve());
export const mini = (on: boolean): Promise<void> => (app ? invoke("mini", { on }) : Promise.resolve());
const only = "Chỉ nhắn được khi mở app thật";
export const reply = (id: string, text: string): Promise<void> => (app ? invoke("reply", { id, text }) : Promise.reject(only));
export const openIn = (id: string): Promise<void> => (app ? invoke("open_in", { id }) : Promise.reject(only));
