import * as THREE from "three";
import "./style.css";
import { load, mini as miniWindow, openIn, reply, save, watchOffice, type Saved } from "./bridge.ts";
import type { Bubble, Person, PersonView, ScreenKind } from "./contract.ts";
import { makeDemo, type Demo } from "./demo.ts";
import { meet } from "./people.ts";
import { makeCat } from "./scene/cat.ts";
import { makeFx } from "./scene/fx.ts";
import { makeLabel, type Label } from "./scene/labels.ts";
import { makeOutside } from "./scene/outside.ts";
import { projectColor } from "./scene/palette.ts";
import { makePerson } from "./scene/person.ts";
import { makeRoom } from "./scene/room.ts";
import { spread, type Tag } from "./scene/spread.ts";
import { View } from "./scene/view.ts";
import { deskPos } from "./sim/layout.ts";
import { NAP_AFTER, Sim, type Actor } from "./sim/sim.ts";
import { makeSound } from "./sound.ts";
import type { Office } from "./types.ts";
import { makeUi } from "./ui.ts";

const params = new URLSearchParams(location.search);
/** Giờ giả chỉ dùng khi phát triển: ?gio=21.5 */
const fakeHour = params.has("gio") ? Number(params.get("gio")) : null;
const clock = () => {
	const d = new Date();
	if (fakeHour !== null) d.setHours(Math.floor(fakeHour), (fakeHour % 1) * 60);
	return d;
};

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power", stencil: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene(), view = new View(canvas);

let saved: Saved = await load();
await Promise.all(["500", "700"].map(w => document.fonts.load(`${w} 24px "Be Vietnam Pro"`, "Việc xong ế ỡ ằ")));
const room = await makeRoom(renderer), outside = makeOutside(), cat = makeCat(), fx = makeFx(), sound = makeSound();
scene.add(room.root, outside.root, cat.root, fx.root);
sound.setVolume(saved.volume);

let real: Office = { workers: [], stats: { done: 0, workMs: 0, atLeast: false, best: "", bestMs: 0 }, visible: true };
let sim = new Sim(), version = -1, demo: Demo | null = null, demoPeople: number | null = null, demoNames: Saved["people"] = {};
let selected: string | null = null, hovered: string | null = null, follow = false, small = false, shown = real, statsKey = "";
interface Body { view: PersonView; label: Label | null }
const bodies = new Map<string, Body>(), people = new Map<string, Person>(), puff = new Map<string, number>();

const ui = makeUi({
	reply: async (id, text) => {
		if (demo) demo.hear(id, text, Date.now()); else await reply(id, text);
		sim.hear(id);
		refresh();
	},
	openIn: async id => {
		if (demo) throw "Đang xem thử, không có phiên thật để mở";
		await openIn(id);
	},
	select: id => select(id),
	mini: on => {
		small = on;
		if (on) selected = null;
		void miniWindow(on).catch(e => ui.toast(String(e)));
		view.home();
		refresh();
	},
	demo: n => {
		demo = n === null ? null : makeDemo(n);
		demoPeople = n; demoNames = {};
		restart();
	},
	volume: v => { saved.volume = v; sound.setVolume(v); keep(); refresh(); },
	home: () => { follow = false; view.home(); },
});

let keeping: ReturnType<typeof setTimeout> | undefined;
function keep() {
	clearTimeout(keeping);
	keeping = setTimeout(() => void save(saved).catch(e => ui.toast(String(e))), 600);
}
function restart() {
	for (const b of bodies.values()) drop(b);
	bodies.clear(); people.clear(); puff.clear();
	selected = hovered = null; follow = false;
	sim = new Sim(); version = -1; statsKey = "";
	view.home();
	refresh();
}
function drop(b: Body) {
	scene.remove(b.view.root); b.view.dispose();
	if (b.label) { scene.remove(b.label.sprite); b.label.dispose(); }
}
function select(id: string | null) {
	selected = id;
	follow = id !== null;
	const a = id && sim.actors.get(id);
	if (a) view.fly(a.x, a.z, 21);
	refresh();
}

const hours = (ms: number) => {
	const m = Math.round(ms / 60000);
	return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút`;
};
/** Nhận tình hình mới nhất rồi báo cho bộ não và giao diện. Chạy mỗi giây và khi có thay đổi. */
function refresh() {
	const now = Date.now(), names = demo ? demoNames : saved.people;
	const workers = demo ? demo.tick(now) : real.workers;
	const here = workers.map(w => w.id);
	let fresh = false;
	const know = (id: string) => {
		const m = meet(names, id, here, now);
		fresh ||= m.fresh;
		return m.person;
	};
	for (const w of workers) people.set(w.id, know(w.id));
	for (const id of people.keys()) if (!here.includes(id) && !sim.actors.has(id)) people.delete(id);
	const waiting = !real.visible && workers.some(w => w.action === "wait" && shown.workers.find(o => o.id === w.id)?.action !== "wait");
	if (waiting) sound.bell(); // đang thu xuống khay vẫn nghe chuông
	const st = real.stats;
	shown = { ...real, workers, stats: demo ? { ...st, done: 0, workMs: 0, atLeast: false, best: "", bestMs: 0 } : st };
	sim.update(workers, now);
	if (selected && !here.includes(selected)) selected = null;
	const best = shown.stats.best ? know(shown.stats.best).name : "Chưa có ai";
	const more = shown.stats.atLeast ? "Hơn " : "";
	const lines = demo ? { done: "Xem thử", hours: "Xem thử", best: "Xem thử" } : { done: `${more}${shown.stats.done} việc`, hours: `${more}${hours(shown.stats.workMs)}`, best };
	const key = JSON.stringify(lines);
	if (key !== statsKey) { statsKey = key; room.stats(lines); }
	if (fresh && !demo) keep();
	ui.show(shown, people, { selected, demo: demoPeople, mini: small, volume: saved.volume });
	view.setShift(ui.panelWidth);
	view.setBar(small ? 0 : Math.round(document.querySelector(".bar")?.getBoundingClientRect().height ?? 0) + 24);
}

const SCREEN: Record<Actor["shown"], ScreenKind> = {
	think: "dots", read: "page", write: "code", command: "terminal", web: "globe", delegate: "talk", wait: "alert", error: "error",
	unknown: "idle", idle: "idle", done: "idle", leave: "off",
};
function bubble(a: Actor): Bubble {
	if (a.greet > 0 && a.mode !== "sitting" && a.mode !== "rising") return "chat";
	if (a.shown === "think") return "dots";
	if (a.shown === "wait" || a.shown === "unknown" || a.shown === "error" || a.shown === "done") return a.shown;
	if (a.pose === "sleep" || a.pose === "nap") return "sleep";
	return a.pose === "pet" ? "heart" : a.pose === "chat" && a.shown === "idle" ? "chat" : "none";
}
/** Lặp đều đặn mỗi `gap` giây cho khói, hơi nước. */
function every(key: string, gap: number, run: () => void) {
	if (sim.t - (puff.get(key) ?? -9) < gap) return;
	puff.set(key, sim.t);
	run();
}

function step(dt: number) {
	sim.tick(dt);
	for (const e of sim.events.splice(0)) {
		const a = sim.actors.get(e.id);
		if (e.kind === "wait") sound.bell();
		else if (e.kind === "door") sound.door();
		else if (e.kind === "brew") sound.brew();
		else if (e.kind === "purr") sound.purr();
		else if (e.kind === "error") sound.error();
		else if (e.kind === "done" && a) { sound.done(); fx.confetti(a.x, a.y + 1.9, a.z); }
	}
}

const tags: Tag[] = [];
let drifting = false, fps = 30;
const sky = { night: 0, lamp: 0, background: room.background, smooth: false };
function draw(t: number, dt: number) {
	if (sim.version !== version) {
		version = sim.version;
		room.rebuild(sim);
		view.setDepth(sim.layout.depth);
		outside.fit(sim.layout.depth);
	}
	for (const [id, b] of bodies) if (!sim.actors.has(id)) { drop(b); bodies.delete(id); }
	let typing = 0;
	tags.length = 0;
	const busyCells = new Set<number>();
	for (const a of sim.actors.values()) {
		let b = bodies.get(a.id);
		if (!b) {
			const boss = bodies.get(a.parent)?.view.shirt;
			b = { view: makePerson(people.get(a.id)?.seed ?? a.id.length * 7919 + a.id.charCodeAt(a.id.length - 1), a.role === "intern", boss), label: a.role === "worker" ? makeLabel() : null };
			scene.add(b.view.root);
			if (b.label) scene.add(b.label.sprite);
			bodies.set(a.id, b);
		}
		b.view.update(a, t, dt);
		if (a.pose === "type" && a.role === "worker") typing++;
		const cell = sim.seats.of(a.id);
		if (cell !== undefined && a.role === "worker") {
			busyCells.add(cell);
			room.screen(cell, a.shown === "idle" && sim.t - a.idleAt > NAP_AFTER ? "off" : SCREEN[a.shown]);
			const d = deskPos(cell);
			if (a.shown === "error") every(`${a.id}s`, 0.28, () => fx.smoke(d.x - 0.2, 1.7, d.z + 0.6));
		}
		if (a.pose === "brew") every("coffee", 0.35, () => fx.steam(14.4, 1.35, 1.1));
		if (a.pose === "drink") every(`${a.id}d`, 0.9, () => fx.steam(a.x + Math.sin(a.yaw) * 0.35, a.y + 1.25, a.z + Math.cos(a.yaw) * 0.35));
		if (b.label) {
			const w = shown.workers.find(o => o.id === a.id), at = b.view.root.position, y = a.y + 2.35 - 0.6 * Math.min(1, a.y / 0.4), p = view.project(at.x, y, at.z);
			const on = selected === a.id || hovered === a.id;
			b.label.set({ name: people.get(a.id)?.name ?? "", color: w ? projectColor(w.project) : "#999999", bubble: bubble(a), text: on && w ? w.sentence : "", selected: selected === a.id });
			b.label.sprite.position.set(at.x, y, at.z);
			b.label.at(p.x, p.y, p.scale);
			b.label.update(t, p.scale);
			tags.push(b.label.tag);
		}
	}
	drifting = spread(tags, dt);
	for (let c = 0; c < sim.layout.rows * 5; c++) if (!busyCells.has(c)) room.screen(c, "off");
	cat.update(sim.cat, t, dt);
	const chosen = selected && sim.actors.get(selected);
	if (follow && chosen) view.fly(chosen.x, chosen.z);
	view.update(dt);
	room.update(sim, clock(), sim.actors.size ? 1 : 0, t, dt);
	sky.night = room.mood.night; sky.lamp = room.mood.lamp; sky.background = room.background; sky.smooth = fps >= 20;
	outside.update(sky, t, dt);
	fx.update(dt);
	sound.typing(typing, dt);
	scene.background = room.background;
	renderer.render(scene, view.camera);
}

function pick(x: number, y: number): string | null {
	let best: string | null = null, bd = Infinity;
	for (const a of sim.actors.values()) {
		const p = view.project(a.x, a.y + 1.1, a.z), d = Math.hypot(p.x - x, (p.y - y) * 0.7);
		if (d < Math.max(24, 0.85 / p.scale) && d < bd) { bd = d; best = a.parent; }
	}
	return best;
}
view.onDrag = () => { follow = false; };
view.onClick = (x, y) => select(pick(x, y));
view.onHover = (x, y) => { hovered = pick(x, y); canvas.style.cursor = hovered ? "pointer" : ""; };
canvas.addEventListener("pointerleave", () => { hovered = null; });
// Card màn hình bị đặt lại (đổi driver, máy ngủ dậy): mô hình không còn trong RAM nên dựng lại cả trang.
canvas.addEventListener("webglcontextrestored", () => location.reload());

function resize() {
	renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
	renderer.setSize(innerWidth, innerHeight, false);
	view.resize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
resize();

// Tối đa 30 khung hình/giây; ai cũng rảnh thì vẽ thưa hơn; cửa sổ ẩn thì ngừng hẳn.
const BUSY = { full: 30, calm: 20, still: 6 }, FREE = { full: 20, calm: 12, still: 5 };
let last = performance.now(), queued = false;
const hidden = () => !real.visible || document.hidden;
function loop() {
	queued = false;
	if (hidden()) return;
	const now = performance.now(), gap = (now - last) / 1000;
	last = now;
	// Vừa mở lại sau khi ẩn: cho bộ não chạy bù một đoạn để mọi người đã ở đúng chỗ.
	for (let left = Math.min(gap, 25); left > 0; left -= 0.1) step(Math.min(0.1, left));
	draw(now / 1000, Math.min(gap, 0.1));
	schedule();
}
function schedule() {
	if (queued || hidden()) return;
	queued = true;
	let working = false;
	for (const a of sim.actors.values()) working ||= a.shown !== "idle";
	fps = view.moving || drifting ? 30 : (working ? BUSY : FREE)[sim.lively];
	setTimeout(() => requestAnimationFrame(loop), Math.max(0, 1000 / fps - 4 - (performance.now() - last)));
}
document.addEventListener("visibilitychange", schedule);

await watchOffice(o => { real = o; refresh(); schedule(); });
if (params.has("xemthu")) { demoPeople = Number(params.get("xemthu")); demo = makeDemo(demoPeople); restart(); }
setInterval(refresh, 1000);
schedule();
if (import.meta.env.DEV || import.meta.env.VITE_THU) Object.assign(window, { office: { get sim() { return sim; }, view, renderer, select, step, refresh } });
