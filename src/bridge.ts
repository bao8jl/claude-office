// Cầu nối tới phần Windows. Mở bằng trình duyệt (lúc phát triển) thì không có dữ liệu thật.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ChatPage, Model, PartOfDay, Project } from "./contract.ts";
import type { Office } from "./types.ts";

const app = "__TAURI_INTERNALS__" in window;
export interface Saved { people: Record<string, { name: string; seed: number; at: number }>; volume: number; music: number; quick?: string[]; partOfDay: PartOfDay }

export async function watchOffice(on: (o: Office) => void): Promise<void> {
	if (!app) return on({ workers: [], stats: { done: 0, workMs: 0, atLeast: false, best: "", bestMs: 0 }, visible: true, journal: [] });
	await listen<Office>("office", e => on(e.payload));
	on(await invoke<Office>("office"));
}
export async function load(): Promise<Saved> {
	const s = app ? await invoke<Partial<Saved> | null>("load") : null;
	return { people: s?.people ?? {}, volume: s?.volume ?? 0.25, music: s?.music ?? 0, quick: s?.quick, partOfDay: s?.partOfDay ?? "auto" };
}
export const save = (s: Saved): Promise<void> => (app ? invoke("save", { settings: s }) : Promise.resolve());
export const mini = (on: boolean): Promise<void> => (app ? invoke("mini", { on }) : Promise.resolve());
const only = "Chỉ làm được khi mở app thật";
export const reply = (id: string, text: string): Promise<void> => (app ? invoke("reply", { id, text }) : Promise.reject(only));
export const openIn = (id: string): Promise<void> => (app ? invoke("open_in", { id }) : Promise.reject(only));
export const openFile = (path: string): Promise<void> => (app ? invoke("open_file", { path }) : Promise.reject(only));
export const openFolder = (id: string): Promise<void> => (app ? invoke("open_folder", { id }) : Promise.reject(only));
export const project = (id: string): Promise<Project> => (app ? invoke("project", { id }) : Promise.reject(only));
export const chat = (id: string, o: { before?: number; after?: number }): Promise<ChatPage> => (app ? invoke("chat", { id, ...o }) : Promise.reject(only));
export const attach = (name: string, bytes: Uint8Array): Promise<string> => (app ? invoke("attach", bytes, { headers: { name: encodeURIComponent(name) } }) : Promise.reject(only));
export const models = (id: string): Promise<Model[]> => (app ? invoke("models", { id }) : Promise.reject(only));
export const setModel = (id: string, model: string): Promise<void> => (app ? invoke("set_model", { id, model }) : Promise.reject(only));
export const fullscreen = (on: boolean): Promise<void> => (app ? invoke("fullscreen", { on }) : on ? document.documentElement.requestFullscreen() : document.exitFullscreen());
/** Sếp bấm vào thông báo của Windows: chọn đúng người đó. */
export const onPick = async (on: (id: string) => void): Promise<void> => { if (app) await listen<string>("pick", e => on(e.payload)); };
