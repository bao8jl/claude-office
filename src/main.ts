import * as THREE from "three";
import "./style.css";
import { attach, chat, fullscreen, load, models, setModel, mini as miniWindow, onPick, openFile, openFolder, openIn, project, reply, save, watchOffice, type Saved } from "./bridge.ts";
import type { Bubble, PartOfDay, Person, PersonView, ScreenKind, SoundName } from "./contract.ts";
import { makeDemo, type Demo } from "./demo.ts";
import { meet } from "./people.ts";
import { makeCat } from "./scene/cat.ts";
import { makeGuests } from "./scene/guests.ts";
import { makeFx } from "./scene/fx.ts";
import { makeLabel, type Label } from "./scene/labels.ts";
import { makeOutside } from "./scene/outside.ts";
import { hash, projectColor } from "./scene/palette.ts";
import { makePerson } from "./scene/person.ts";
import { lookKey, pickLook, rollLook } from "./scene/person-look.ts";
import { makeRoom } from "./scene/room.ts";
import { spread, type Tag } from "./scene/spread.ts";
import { View } from "./scene/view.ts";
import { deskPos } from "./sim/layout.ts";
import { NAP_AFTER, Sim, type Actor, type Pet } from "./sim/sim.ts";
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

/** Giờ trong cảnh của buổi sếp chọn; "auto" thì theo đồng hồ. */
const PART: Record<Exclude<PartOfDay, "auto">, number> = { dawn: 6.2, day: 12, dusk: 17.8, night: 21 };
const hourNow = () => {
	if (saved.partOfDay !== "auto") return PART[saved.partOfDay];
 const d = clock(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power", stencil: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene(), view = new View(canvas);

let saved: Saved = await load();
await Promise.all(["500", "700"].map(w => document.fonts.load(`${w} 24px "Be Vietnam Pro"`, "Việc xong ế ỡ ằ")));
const room = await makeRoom(renderer), outside = makeOutside(), cat = makeCat(), fx = makeFx(), sound = makeSound();
scene.add(room.root, outside.root, cat.root, fx.root);
sound.setVolume(saved.volume); sound.setMusic(saved.music);

let real: Office = { workers: [], stats: { done: 0, workMs: 0, atLeast: false, best: "", bestMs: 0 }, visible: true, journal: [] };
let sim = new Sim(), version = -1, demo: Demo | null = null, demoPeople: number | null = null, demoNames: Saved["people"] = {};
/** Tên thực tập sinh: không lưu lại, nhưng tránh trùng tên nhân viên nên nối sau sổ tên chính. */
let helpers: Saved["people"] = Object.create(saved.people);
let selected: string | null = null, hovered: string | null = null, follow = false, small = false, full = false, shown = real, statsKey = "";
const guests = makeGuests(sim);
scene.add(guests.root);
interface Body { view: PersonView; label: Label; pose: Actor["pose"];
	/** Khoá dáng người, để người mới tới không giống ai đang có mặt. */
	look: string }
/** Vật nuôi: tên, tiếng kêu khi sếp gọi, và nhãn nằm cao bao nhiêu. */
const PETS: Record<Pet["kind"], { name: string; cry: SoundName | null; tall: number }> = {
	cat: { name: "Mướp", cry: "meow", tall: 0.8 }, dog: { name: "Lu", cry: "bark", tall: 1 }, turtle: { name: "Chậm", cry: null, tall: 0.5 },
};
/** Chỗ đang vẽ con vật: mèo nằm ổ thì hình ở giữa ổ, lệch với chỗ của nó trong bộ não. */
const petAt = (p: Pet) => p.kind === "cat" ? cat.root.position : p;
/** Tim bay lên bao lâu sau khi gọi (giây). */
const HEART = 2.4;
const petLabels = new Map<string, Label>();
/** Câu phụ trên nhãn khi trỏ hay chọn. */
const said = new Map<string, { project: string; text: string; since?: number }>();
const bodies = new Map<string, Body>(), people = new Map<string, Person>(), puff = new Map<string, number>();

const ui = makeUi({
	reply: async (id, text) => {
		if (demo) demo.hear(id, text, Date.now()); else await reply(id, text);
		sound.play("send");
		sim.hear(id);
		refresh();
	},
	openIn: async id => {
		if (demo) throw "Đang xem thử, không có phiên thật để mở";
		await openIn(id);
	},
	openFile: async path => {
		if (demo) throw "Đang xem thử, không có file thật để mở";
		await openFile(path);
	},
	openFolder: async id => {
		if (demo) throw "Đang xem thử, không có thư mục thật để mở";
		await openFolder(id);
	},
	project: async id => demo ? demo.project(id) : project(id),
	select: id => select(id),
	chat: (id, o) => demo ? demo.chat(id, o) : chat(id, o),
	attach: async (name, bytes) => {
		if (demo) throw "Đang xem thử, không gửi file đi đâu được";
		return attach(name, bytes);
	},
	models: async id => demo ? demo.models(id) : models(id),
	setModel: async (id, model) => { if (demo) demo.setModel(id, model); else await setModel(id, model); refresh(); },
	partOfDay: p => { saved.partOfDay = p; keep(); refresh(); },
	fullscreen: async on => { await fullscreen(on); full = on; show(); },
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
	music: v => { saved.music = v; sound.setMusic(v); keep(); refresh(); },
	home: () => { follow = false; view.home(); wake(); },
}, { list: saved.quick, save: list => { saved.quick = list; keep(); } });

let keeping: ReturnType<typeof setTimeout> | undefined;
function keep() {
	clearTimeout(keeping);
	keeping = setTimeout(() => void save(saved).catch(e => ui.toast(String(e))), 600);
}
function restart() {
	for (const b of bodies.values()) drop(b);
	bodies.clear(); people.clear(); puff.clear();
	helpers = Object.create(demo ? demoNames : saved.people);
	selected = hovered = null; follow = false;
	sim = new Sim(); version = -1; statsKey = "";
	view.home();
	refresh();
}
function drop(b: Body) {
	scene.remove(b.view.root); b.view.dispose();
	scene.remove(b.label.sprite); b.label.dispose();
}
function select(id: string | null) {
	selected = id;
	follow = id !== null;
	const a = id && sim.actors.get(id);
	if (a) view.fly(a.x, a.z, 21);
	show();
	wake();
}

const hours = (ms: number) => {
	const m = Math.round(ms / 60000);
	return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút`;
};
/** Nhận tình hình mới rồi báo cho bộ não và giao diện. Chỉ chạy khi có thay đổi (xem thử thì mỗi giây). */
function refresh() {
	const now = Date.now(), names = demo ? demoNames : saved.people;
	const workers = demo ? demo.tick(now) : real.workers, journal = demo ? demo.journal : real.journal;
	const here = workers.map(w => w.id), young = workers.flatMap(w => w.interns.map(i => i.id)), all = new Set([...here, ...young, ...journal.map(d => d.id)]);
	let fresh = false;
	const know = (id: string) => {
		const m = meet(names, id, here, now);
		fresh ||= m.fresh;
		return m.person;
	};
	for (const w of workers) people.set(w.id, know(w.id));
	for (const id of young) people.set(id, meet(helpers, id, [...here, ...young], now).person);
	// Người đã về nhưng còn tên trong nhật ký hôm nay.
	for (const d of journal) if (!people.has(d.id) && names[d.id]) people.set(d.id, names[d.id]);
	for (const id of people.keys()) if (!all.has(id) && !sim.actors.has(id)) people.delete(id);
	const waiting = !real.visible && workers.some(w => w.action === "wait" && shown.workers.find(o => o.id === w.id)?.action !== "wait");
	if (waiting) sound.play("bell"); // đang thu xuống khay vẫn nghe chuông
	const st = real.stats;
	shown = { ...real, workers, journal, stats: demo ? { ...st, done: 0, workMs: 0, atLeast: false, best: "", bestMs: 0 } : st };
	said.clear();
	for (const w of workers) {
		said.set(w.id, { project: w.project, text: w.sentence });
		for (const i of w.interns) said.set(i.id, { project: w.project, text: `${i.sentence}\n${people.get(w.id)!.name} giao: ${i.job}`, since: i.since });
	}
	sim.update(workers, now, hourNow());
	// Thực tập sinh đang xem vừa xong việc thì chuyển sang người giao việc.
	if (selected && !said.has(selected)) selected = sim.actors.get(selected)?.role === "intern" && here.includes(sim.actors.get(selected)!.parent) ? sim.actors.get(selected)!.parent : null;
	const best = shown.stats.best ? know(shown.stats.best).name : "Chưa có ai";
	const more = shown.stats.atLeast ? "Hơn " : "";
	const lines = demo ? { done: "Xem thử", hours: "Xem thử", best: "Xem thử" } : { done: `${more}${shown.stats.done} việc`, hours: `${more}${hours(shown.stats.workMs)}`, best };
	const key = JSON.stringify(lines);
	if (key !== statsKey) { statsKey = key; room.stats(lines); }
	if (fresh && !demo) keep();
	show();
	wake();
}
/** Phần nhẹ: chỉ vẽ lại giao diện từ những gì đang có. */
const show = () => ui.show(shown, people, { selected, demo: demoPeople, mini: small, volume: saved.volume, music: saved.music, partOfDay: saved.partOfDay, fullscreen: full });

const SCREEN: Record<Actor["shown"], ScreenKind> = {
	think: "dots", read: "page", write: "code", command: "terminal", web: "globe", delegate: "talk", wait: "alert", error: "error",
	unknown: "idle", idle: "idle", done: "idle", leave: "off",
};
function bubble(a: Actor): Bubble {
	if (a.greet > 0 && a.mode !== "sitting" && a.mode !== "rising") return "chat";
	if (a.shown === "think") return "dots";
	if (a.shown === "wait" || a.shown === "unknown" || a.shown === "error" || a.shown === "done") return a.shown;
	if (a.pose === "sleep" || a.pose === "nap") return "sleep";
	return a.pet?.on ? "heart" : a.pose === "chat" && a.shown === "idle" ? "chat" : "none";
}
/** Lặp đều đặn mỗi `gap` giây cho khói, hơi nước. */
function every(key: string, gap: number, run: () => void) {
	if (sim.t - (puff.get(key) ?? -9) < gap) return;
	puff.set(key, sim.t);
	run();
}

/** Tiếng nhỏ lúc bắt đầu một động tác. */
function startSound(a: Actor): SoundName | null {
	if (a.pose === "fill") return a.drink === "soda" ? "can" : a.drink === "water" ? "pour" : null;
	if (a.pose === "brew") return a.spot?.kind === "tea" ? "pour" : null; // máy cà phê đã có tiếng riêng
	return a.pose === "feed" ? "fish" : a.pose === "flip" || a.pose === "shelf" ? "page" : null;
}

function step(dt: number) {
	sim.tick(dt);
	for (const e of sim.events.splice(0)) {
		const a = sim.actors.get(e.id);
		// Thực tập sinh xong hay vấp thì chỉ diễn, không réo sếp.
		if (a?.role === "intern" && (e.kind === "wait" || e.kind === "error" || e.kind === "done")) continue;
		if (e.kind === "done" && a) fx.confetti(a.x, a.y + 1.9, a.z);
		sound.play(e.kind === "wait" ? "bell" : e.kind);
	}
}

const tags: Tag[] = [], busyCells = new Set<number>();
let drifting = false, frame = 0, plays = 0;
const sky = { night: 0, lamp: 0, background: room.background, hour: 0 };
function draw(t: number, dt: number) {
	// Lần đầu thì dựng hết; về sau mỗi khung hình chỉ dựng một người cho khỏi khựng.
	let quota = version < 0 ? Infinity : 1, moving = sim.version !== version;
	if (moving) {
		version = sim.version;
		room.rebuild(sim);
		view.setDepth(sim.layout.depth);
		outside.fit(sim.layout.depth);
	}
	for (const [id, b] of bodies) if (!sim.actors.has(id)) { drop(b); bodies.delete(id); }
	let typing = 0;
	tags.length = 0;
	busyCells.clear();
	const hour = hourNow();
	for (const a of sim.actors.values()) {
		let b = bodies.get(a.id);
		if (!b) {
			if (quota-- <= 0) continue;
			const young = a.role === "intern", who = people.get(a.id), taken = new Set([...bodies.values()].map(o => o.look));
			// Dáng đã chọn từ lần trước thì giữ, trừ khi đang có người y hệt.
			const seed = who?.seed ?? hash(a.id), own = rollLook(seed), look = seed !== hash(a.id) && !taken.has(lookKey(own)) ? own : pickLook(seed, taken);
			if (who) who.seed = look.seed; // sổ tên giữ cùng đối tượng này nên lần sau gặp lại vẫn dáng đó
			b = { view: makePerson(look.seed, young, bodies.get(a.parent)?.view.shirt), label: makeLabel(young), pose: a.pose, look: lookKey(look) };
			scene.add(b.view.root, b.label.sprite);
			bodies.set(a.id, b);
		}
		b.view.update(a, t, dt);
		moving ||= a.mode !== "at";
		if (a.pose === "type") typing++;
		if (a.pose !== b.pose) { b.pose = a.pose; const s = startSound(a); if (s) sound.play(s); }
		if (a.pose === "chess") every("chess", 9 + (plays % 5) * 2, () => { plays++; sound.play("chess"); });
		const cell = sim.seats.of(a.id), k = a.role === "intern" ? 0.7 : 1;
		if (cell !== undefined) {
			busyCells.add(cell);
			room.screen(cell, a.shown === "idle" && sim.t - a.idleAt > NAP_AFTER ? "off" : SCREEN[a.shown]);
			const d = deskPos(cell);
			if (a.shown === "error") every(`${a.id}s`, 0.28, () => fx.smoke(d.x - 0.2, 1.7, d.z + 0.6));
		}
		if (a.pose === "brew" && a.spot?.kind === "coffee") every("coffee", 0.35, () => fx.steam(14.4, 1.35, 1.1));
		if (a.pose === "drink" && (a.drink === "coffee" || a.drink === "tea")) every(`${a.id}d`, 0.9, () => fx.steam(a.x + Math.sin(a.yaw) * 0.35 * k, a.y + 1.25 * k, a.z + Math.cos(a.yaw) * 0.35 * k));
		const w = said.get(a.id), at = b.view.root.position, y = a.y + (2.35 - 0.6 * Math.min(1, a.y / 0.4)) * k, p = view.project(at.x, y, at.z);
		const on = !!w && (selected === a.id || hovered === a.id);
		b.label.set({ name: people.get(a.id)?.name ?? "", color: w ? projectColor(w.project) : "#999999", bubble: bubble(a), text: on ? w.text + (w.since && Date.now() - w.since > 60_000 ? `\nđã làm ${hours(Date.now() - w.since)}` : "") : "", selected: selected === a.id });
		b.label.sprite.position.set(at.x, y, at.z);
		b.label.at(p.x, p.y, p.scale);
		b.label.update(t, p.scale);
		tags.push(b.label.tag);
	}
	for (const p of sim.pets.values()) {
		const age = sim.t - p.called, loved = p.called > 0 && age < HEART, here = hovered === p.id || loved;
		let l = petLabels.get(p.id);
		if (!l) {
			if (!here) continue;
			petLabels.set(p.id, l = makeLabel(true));
			scene.add(l.sprite);
		}
		l.sprite.visible = here;
		if (!here) continue;
		const { name, tall } = PETS[p.kind], y = tall + (loved ? age * 0.22 : 0), { x, z } = petAt(p), at = view.project(x, y, z);
		l.set({ name, color: "#ec6f82", bubble: loved ? "heart" : "none", text: "", selected: false });
		l.sprite.position.set(x, y, z);
		l.at(at.x, at.y, at.scale);
		l.update(t, at.scale);
		tags.push(l.tag);
	}
	drifting = spread(tags, dt);
	for (let c = 0; c < sim.layout.rows * 5; c++) if (!busyCells.has(c)) room.screen(c, "off");
	cat.update(sim.cat, t, dt);
	guests.update(sim, hour, t, dt);
	const chosen = selected && sim.actors.get(selected);
	if (follow && chosen) view.fly(chosen.x, chosen.z);
	view.setShift(ui.panelWidth - (innerWidth < 1100 && !small ? 264 : 0)); // cửa sổ hẹp: né cả thẻ góc trái
	view.update(dt);
	room.update(sim, clock(), sim.actors.size ? 1 : 0, t, dt);
	sky.night = room.mood.night; sky.lamp = room.mood.lamp; sky.background = room.background; sky.hour = hour;
	outside.update(sky, t, dt);
	fx.update(dt);
	sound.typing(typing, dt);
	scene.background = room.background;
	// Bóng đổ phải vẽ lại cả phòng một lượt: có nhân viên đi lại mới tính mỗi khung hình, còn lại cách một khung.
	renderer.shadowMap.needsUpdate = moving || frame++ % 2 === 0;
	renderer.render(scene, view.camera);
}

/** Mã nhân viên, thực tập sinh hay vật nuôi dưới con trỏ. */
function pick(x: number, y: number): string | null {
	let best: string | null = null, bd = 1;
	/** Gần tâm bao nhiêu phần bán kính; từ 1 trở lên là ngoài tầm. */
	const near = (px: number, py: number, pz: number, reach: number, least: number) => {
		const p = view.project(px, py, pz);
		return Math.hypot(p.x - x, (p.y - y) * 0.7) / Math.max(least, reach / p.scale);
	};
	for (const a of sim.actors.values()) {
		const k = a.role === "intern" ? 0.7 : 1, g = bodies.get(a.id)?.label.tag;
		if (g && Math.abs(g.x - x) < g.w / 2 && y < g.y - g.off && y > g.y - g.off - g.h) return a.id;
		const d = near(a.x, a.y + 1.1 * k, a.z, 0.85 * k, 24 * k);
		if (d < bd) { bd = d; best = a.id; }
	}
	// Người được ưu tiên; con vật chỉ thắng khi con trỏ ở rìa người mà nằm hẳn trên con vật.
	if (bd < 0.6) return best;
	for (const p of sim.pets.values()) if (near(petAt(p).x, 0.25, petAt(p).z, 0.45, 14) < 1) return p.id;
	return best;
}
view.onDrag = () => { follow = false; wake(); };
view.onClick = (x, y) => {
	const id = pick(x, y), pet = id && sim.pets.get(id);
	if (!pet) return select(id);
	sim.call(pet.id);
	const { cry } = PETS[pet.kind];
	if (cry) sound.play(cry);
	wake();
};
view.onHover = (x, y) => {
	const id = pick(x, y);
	if (id === hovered) return;
	hovered = id;
	canvas.style.cursor = id ? "pointer" : "";
	wake();
};
canvas.addEventListener("pointerleave", () => { hovered = null; });
canvas.addEventListener("wheel", () => wake(), { passive: true });
// Card màn hình bị đặt lại (đổi driver, máy ngủ dậy): mô hình không còn trong RAM nên dựng lại cả trang.
canvas.addEventListener("webglcontextrestored", () => location.reload());

function resize() {
	renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
	renderer.setSize(innerWidth, innerHeight, false);
	view.resize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
resize();

// Thấy được trên màn hình thì 30 hình/giây lúc có chuyện, 24 lúc yên; bị che hay ẩn thì ngừng hẳn.
let last = performance.now(), timer = 0, queued = false;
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
function frameSoon() { timer = 0; requestAnimationFrame(loop); }
function schedule() {
	if (queued || hidden()) return;
	queued = true;
	const fps = view.moving || drifting || sim.lively === "full" ? 30 : 24;
	timer = window.setTimeout(frameSoon, Math.max(0, 1000 / fps - 4 - (performance.now() - last)));
}
/** Có chuyện mới: vẽ ngay khung hình kế, khỏi chờ hết nhịp. */
function wake() {
	if (hidden() || (queued && !timer)) return;
	clearTimeout(timer);
	queued = true;
	frameSoon();
}
document.addEventListener("visibilitychange", schedule);
new ResizeObserver(([e]) => { const h = e.borderBoxSize[0].blockSize; view.setBar(h ? Math.round(h) + 24 : 0); }).observe(document.querySelector(".bar")!);

await watchOffice(o => { real = o; refresh(); });
await onPick(id => select(id));
if (params.has("xemthu")) { demoPeople = Number(params.get("xemthu")); demo = makeDemo(demoPeople); restart(); }
const listen = () => sound.ambience(hourNow(), !hidden() && !real.away);
listen();
document.addEventListener("visibilitychange", listen);
setInterval(listen, 4000);
// Dữ liệu thật tự báo khi đổi; chỉ nhân viên giả mới cần hỏi đều.
setInterval(() => { if (demo) refresh(); }, 1000);
schedule();
if (import.meta.env.DEV || import.meta.env.VITE_THU) Object.assign(window, { office: { get sim() { return sim; }, view, renderer, select, step, refresh, tags, pick } });
