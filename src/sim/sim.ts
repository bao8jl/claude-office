// Bộ não văn phòng: ai ở đâu, đi đâu, làm động tác gì. Không dính gì tới đồ họa nên kiểm tra tự động được.
import type { Action, Worker } from "../types.ts";
import { CAT_BED, DOOR, makeLayout, Seating, type Layout, type Spot, type SpotKind } from "./layout.ts";
import { Nav, type P } from "./nav.ts";

export type Pose =
	| "walk" | "stand" | "rest" | "think" | "flip" | "shelf" | "type" | "watch" | "globe" | "phone" | "raise" | "panic" | "stretch"
	| "drink" | "brew" | "fill" | "sofa" | "chat" | "gaze" | "pet" | "sleep" | "nap" | "listen" | "pack" | "puzzled";
export type Role = "worker" | "intern";
type Mode = "walk" | "sitting" | "at" | "rising";

export interface Actor {
	id: string; role: Role; parent: string;
	x: number; z: number; y: number; yaw: number;
	pose: Pose; mode: Mode;
	/** Hành động đang diễn; giữ tối thiểu HOLD giây để mắt theo kịp. */
	shown: Action | "done" | "leave"; shownAt: number; next: Action | "leave";
	spot: Spot | null; path: P[]; leaving: boolean; gone: boolean; carry: boolean;
	/** Còn bao nhiêu giây quay ra chào sau khi nhận tin của sếp. */
	greet: number;
	idleAt: number; plan: { spot: string; pose: Pose; until: number } | null;
	stuck: number; tries: number; ghost: number; best: number; moved: number; slide: number; edge: P; born: number;
}
export interface Cat { x: number; z: number; yaw: number; pose: "walk" | "sit" | "sleep" | "groom"; path: P[]; until: number; petter: string | null }
export type SimEvent = { kind: "wait" | "done" | "error" | "brew" | "door" | "purr"; id: string };

export const HOLD = 2, GREET = 2.2, SPEED = 2.1, NAP_AFTER = 480;
const FINISH = 3.6;
/** Hướng từ phòng nhìn về camera (xem view.ts). */
const CAMERA = Math.PI / 4;
/** Động tác chậm: vẽ thưa hơn vẫn mượt, đỡ tốn máy. */
const CALM = new Set<Pose>(["sleep", "nap", "rest", "gaze", "sofa", "drink", "watch", "think", "flip", "shelf", "globe", "brew", "fill", "puzzled", "chat", "pet", "listen", "stand"]);

const turn = (a: number, b: number, k: number) => {
	let d = (b - a) % (Math.PI * 2);
	if (d > Math.PI) d -= Math.PI * 2;
	if (d < -Math.PI) d += Math.PI * 2;
	return a + d * k;
};

export class Sim {
	t = 0;
	seats = new Seating();
	layout: Layout = makeLayout(1);
	nav = new Nav(this.layout);
	actors = new Map<string, Actor>();
	cat: Cat = { x: CAT_BED.x, z: CAT_BED.z, yaw: 2, pose: "sleep", path: [], until: 6, petter: null };
	events: SimEvent[] = [];
	/** Tăng mỗi lần mặt bằng hay khu dự án đổi, để phần vẽ dựng lại phòng. */
	version = 0;
	rand: () => number;
	private first = true;

	constructor(rand: () => number = Math.random) { this.rand = rand; }

	private relayout() {
		if (this.layout.rows !== this.seats.rows) {
			this.layout = makeLayout(this.seats.rows);
			this.nav = new Nav(this.layout);
			for (const a of this.actors.values()) if (a.spot) a.spot = this.layout.spots.get(a.spot.id) ?? null;
		}
		this.version++;
	}

	private spawn(id: string, role: Role, parent: string): Actor {
		const waiting = [...this.actors.values()].filter(a => a.x < -0.3).length;
		const a: Actor = {
			id, role, parent, x: -0.7 - (waiting % 3) * 0.55, z: DOOR.z + ((waiting % 2) - 0.5) * 0.4, y: 0, yaw: Math.PI / 2, pose: "stand", mode: "at",
			shown: "idle", shownAt: this.t, next: "idle", spot: null, path: [], leaving: false, gone: false, carry: false, greet: 0,
			idleAt: this.t, plan: null, stuck: 0, tries: 0, ghost: 0, best: Infinity, moved: 0, slide: 0, edge: { x: 0, z: 0 }, born: this.t,
		};
		this.actors.set(id, a);
		this.events.push({ kind: "door", id });
		return a;
	}

	private place(a: Actor, spot: Spot) {
		Object.assign(a, { x: spot.x, z: spot.z, yaw: spot.yaw, y: spot.seat ?? 0, spot, mode: "at", slide: 1 });
	}

	/** Nhận tình hình thật. Lần đầu: ai đang có sẵn thì ngồi luôn ở bàn. */
	update(workers: Worker[], nowMs: number) {
		let changed = false;
		const ids = new Set<string>();
		for (const w of [...workers].sort((a, b) => (this.first ? a.project.localeCompare(b.project) : 0))) {
			ids.add(w.id);
			let a = this.actors.get(w.id);
			if (a?.leaving) { a.leaving = a.carry = false; a.next = w.action; }
			if (!a || this.seats.of(w.id) === undefined) {
				this.seats.take(w.id, w.project);
				if (this.seats.rows !== this.layout.rows) this.relayout();
				changed = true;
			}
			if (!a) {
				a = this.spawn(w.id, "worker", w.id);
				if (this.first) {
					this.place(a, this.layout.spots.get(`desk${this.seats.of(w.id)}`)!);
					a.shown = w.action; a.shownAt = this.t - HOLD;
				}
			}
			a.next = w.action;
			if (w.action === "idle" && w.idleSince > 0) a.idleAt = this.t - Math.max(0, nowMs - w.idleSince) / 1000;
			for (const i of w.interns.slice(0, 8)) {
				ids.add(i.id);
				const known = this.actors.get(i.id);
				if (!known) {
					const n = this.spawn(i.id, "intern", w.id);
					if (this.first) {
						const s = this.freeSpot("meet", n) ?? this.freeSpot("meetstand", n);
						if (s) this.place(n, s);
					}
				} else if (known.leaving) known.leaving = false;
			}
		}
		for (const a of this.actors.values()) {
			if (ids.has(a.id) || a.leaving) continue;
			a.leaving = true;
			a.next = "leave";
			a.plan = null;
		}
		this.first = false;
		if (changed) this.version++;
	}

	/** Tin của sếp vừa tới tay người này. */
	hear(id: string) {
		const a = this.actors.get(id);
		if (a && !a.leaving) a.greet = GREET;
	}

	private holder(id: string, but?: Actor): Actor | undefined {
		for (const a of this.actors.values()) if (a !== but && (a.spot?.id === id || a.plan?.spot === id)) return a;
	}
	private freeSpot(kind: SpotKind, a: Actor, ok: (s: Spot) => boolean = () => true): Spot | null {
		const list = [...this.layout.spots.values()].filter(s => s.kind === kind && ok(s) && !this.holder(s.id, a));
		if (!list.length) return null;
		return kind === "meet" || kind === "meetstand" ? list[0] : list[Math.floor(this.rand() * list.length)];
	}

	/** Người rảnh tự chọn việc cho vui. */
	private leisure(a: Actor, desk: Spot): { spot: string; pose: Pose; until: number } {
		const idle = this.t - a.idleAt, r = this.rand(), stay = (s: number) => this.t + s * 1.5 + this.rand() * s * 1.5;
		if (idle > NAP_AFTER) {
			const nap = this.rand() < 0.3 ? this.freeSpot("nap", a) : null;
			return nap ? { spot: nap.id, pose: "nap", until: stay(400) } : { spot: desk.id, pose: "sleep", until: stay(400) };
		}
		const pick = (kind: SpotKind, pose: Pose, s: number) => {
			const spot = this.freeSpot(kind, a);
			return spot && { spot: spot.id, pose, until: stay(s) };
		};
		if (r < 0.2) {
			// Ghép vào người đang đứng chờ tán gẫu, không thì mở chuyện mới khi còn người rảnh khác.
			const half = this.freeSpot("chat", a, s => !!this.holder(s.pair!, a));
			if (half) return { spot: half.id, pose: "chat", until: stay(14) };
			const others = [...this.actors.values()].filter(o => o !== a && o.role === "worker" && o.shown === "idle" && !o.leaving);
			const spot = others.length ? this.freeSpot("chat", a, s => !this.holder(s.pair!, a)) : null;
			const mate = others.find(o => o.plan?.pose !== "chat");
			if (spot && mate) {
				mate.plan = { spot: spot.pair!, pose: "chat", until: stay(16) };
				return { spot: spot.id, pose: "chat", until: stay(16) };
			}
		}
		if (r < 0.34 && !this.cat.petter && this.cat.pose !== "walk" && this.nav.nearest(this.cat.x, this.cat.z) >= 0) {
			this.cat.petter = a.id;
			this.cat.until = this.t + 26;
			return { spot: "cat", pose: "pet", until: this.t + 22 };
		}
		return (r < 0.5 ? pick("coffee", "brew", 7) : r < 0.64 ? pick("water", "fill", 5) : r < 0.76 ? pick("sofa", "sofa", 16) : r < 0.86 ? pick("window", "gaze", 9) : null)
			?? { spot: desk.id, pose: this.rand() < 0.6 ? "drink" : "rest", until: stay(9) };
	}

	/** Trạng thái đang diễn thành chỗ và động tác. */
	private want(a: Actor): { spot: Spot | null; pose: Pose } {
		const at = (id: string) => this.layout.spots.get(id) ?? null;
		if (a.leaving) return { spot: null, pose: "stand" };
		if (a.role === "intern") {
			const here = a.spot && (a.spot.kind === "meet" || a.spot.kind === "meetstand") ? a.spot : null;
			const s = here ?? this.freeSpot("meet", a) ?? this.freeSpot("meetstand", a);
			if (!s) return { spot: null, pose: "stand" };
			return { spot: s, pose: s.kind === "meetstand" ? "listen" : Math.floor(this.t / 5 + a.born * 7) % 3 === 0 ? "flip" : "type" };
		}
		const cell = this.seats.of(a.id) ?? 0, desk = at(`desk${cell}`)!;
		switch (a.shown) {
			case "wait": return { spot: at(`stand${cell}`), pose: "raise" };
			case "think": return { spot: desk, pose: "think" };
			case "read": {
				const s = this.t - a.shownAt > 9 ? (a.spot?.kind === "shelf" ? a.spot : this.freeSpot("shelf", a)) : null;
				return s ? { spot: s, pose: "shelf" } : { spot: desk, pose: "flip" };
			}
			case "write": return { spot: desk, pose: "type" };
			case "command": return { spot: desk, pose: "watch" };
			case "web": return { spot: desk, pose: "globe" };
			case "delegate": return { spot: desk, pose: "phone" };
			case "error": return { spot: desk, pose: "panic" };
			case "done": return { spot: desk, pose: "stretch" };
			case "unknown": return { spot: desk, pose: "puzzled" };
		}
		if (!a.plan || this.t > a.plan.until) {
			if (a.plan?.pose === "pet" && this.cat.petter === a.id) this.cat.petter = null;
			// Pha xong thì đứng nhấp một lúc rồi mới đi chỗ khác.
			if (a.plan && (a.plan.pose === "brew" || a.plan.pose === "fill")) a.plan = { spot: desk.id, pose: "drink", until: this.t + 16 + this.rand() * 10 };
			else a.plan = this.leisure(a, desk);
		}
		if (a.plan.spot === "cat") return { spot: this.besideCat(a), pose: "pet" };
		return { spot: at(a.plan.spot) ?? desk, pose: at(a.plan.spot) ? a.plan.pose : "rest" };
	}

	private besideCat(a: Actor): Spot {
		if (a.spot?.id === "cat") return a.spot;
		const c = this.cat;
		let best: P = { x: c.x + 0.75, z: c.z }, bd = Infinity;
		for (let i = 0; i < 12; i++) {
			const g = (i / 12) * Math.PI * 2, p = { x: c.x + Math.cos(g) * 0.8, z: c.z + Math.sin(g) * 0.8 };
			const d = Math.hypot(p.x - a.x, p.z - a.z);
			if (this.nav.ok(p.x, p.z) && d < bd) { bd = d; best = p; }
		}
		return { id: "cat", kind: "stand", ...best, yaw: Math.atan2(c.x - best.x, c.z - best.z) };
	}

	private route(a: Actor, to: P, straight = true) {
		const crowd = [...this.actors.values()].filter(o => o !== a && o.mode !== "walk" && o.y < 0.1);
		a.path = this.nav.path(a, to, crowd, straight) ?? [];
		a.best = Infinity; a.stuck = 0;
	}

	private go(a: Actor, spot: Spot | null) {
		a.spot = spot;
		a.mode = "walk";
		this.route(a, spot ? spot.from ?? spot : a.role === "intern" && !a.leaving ? { x: 9.8, z: 7.9 } : { x: -1.3, z: DOOR.z });
	}

	private walk(a: Actor, dt: number) {
		const next = a.path[0];
		if (!next) return;
		const dx = next.x - a.x, dz = next.z - a.z, d = Math.hypot(dx, dz);
		if (d < (a.path.length > 1 ? 0.22 : 0.05)) {
			a.path.shift(); a.best = Infinity;
			return;
		}
		let vx = dx / d, vz = dz / d;
		const speed = SPEED * (a.role === "intern" ? 1.1 : 1) * Math.min(1, a.path.length > 1 ? 1 : 0.35 + d);
		a.ghost -= dt;
		if (a.ghost <= 0) for (const o of this.actors.values()) {
			if (o === a || o.y > 0.1 || o.mode === "sitting" || o.gone) continue;
			const ox = o.x - a.x, oz = o.z - a.z, od = Math.hypot(ox, oz);
			if (od > 1.1 || od < 1e-4 || ox * vx + oz * vz < 0) continue;
			// Ai cũng né sang phải nên hai người gặp nhau tự lách qua được.
			const k = (1.1 - od) * 1.6;
			vx += -vz * k - (ox / od) * k * 0.5; vz += dx / d * k - (oz / od) * k * 0.5;
		}
		const l = Math.hypot(vx, vz) || 1, s = Math.min(speed * dt, d);
		let nx = a.x + (vx / l) * s, nz = a.z + (vz / l) * s;
		if (!this.nav.ok(nx, nz) && this.nav.ok(a.x, a.z)) {
			if (this.nav.ok(nx, a.z)) nz = a.z;
			else if (this.nav.ok(a.x, nz)) nx = a.x;
			else { nx = a.x + (dx / d) * s; nz = a.z + (dz / d) * s; if (!this.nav.ok(nx, nz)) { nx = a.x; nz = a.z; } }
		}
		if (a.ghost <= 0) {
			// Sát người khác thì lách sang phải, không lách được thì nhường.
			const tight = (x: number, z: number) => [...this.actors.values()].some(o => {
				if (o === a || o.y > 0.1 || o.gone) return false;
				const was = Math.hypot(o.x - a.x, o.z - a.z), now = Math.hypot(o.x - x, o.z - z);
				return now < (Math.min(a.x, o.x) < 0.6 ? 0.46 : 0.62) && now < was; // cửa ra vào hẹp nên đứng sát hơn được
			});
			if (tight(nx, nz)) {
				const rx = a.x - (dz / d) * s, rz = a.z + (dx / d) * s, lx = a.x + (dz / d) * s, lz = a.z - (dx / d) * s;
				if (this.nav.ok(rx, rz) && !tight(rx, rz)) { nx = rx; nz = rz; }
				else if (a.stuck > 0.6 && this.nav.ok(lx, lz) && !tight(lx, lz)) { nx = lx; nz = lz; }
				else { nx = a.x; nz = a.z; }
			}
		}
		const step = Math.hypot(nx - a.x, nz - a.z);
		a.moved += step;
		if (step > 1e-4) a.yaw = turn(a.yaw, Math.atan2(nx - a.x, nz - a.z), 1 - Math.exp(-10 * dt));
		a.x = nx; a.z = nz;
		// Không tiến được: tìm đường khác, lần sau nữa thì lách sát qua người (không bao giờ xuyên đồ).
		if (d < a.best - 0.04) { a.best = d; a.stuck = 0; } else a.stuck += dt;
		if (a.stuck > 1.2) {
			const end = a.path.at(-1)!;
			// Bị đẩy lệch vào góc tường: đi từng ô một cho chắc.
			this.route(a, end, false);
			if (++a.tries > 2) { a.tries = 0; a.ghost = 0.7; }
		}
	}

	tick(dt: number) {
		this.t += dt;
		const list = [...this.actors.values()];
		for (const a of list) {
			const held = this.t - a.shownAt;
			if (a.next !== a.shown) {
				const urgent = a.next === "wait" || a.next === "leave";
				const min = a.shown === "done" ? FINISH : urgent ? (a.greet > 0 ? 0 : 0.4) : HOLD;
				if (held >= min && (a.greet <= 0 || urgent)) {
					const finished = a.next === "idle" && a.shown !== "idle" && a.shown !== "done" && a.shown !== "unknown" && a.role === "worker";
					const to = finished ? "done" : a.next;
					if (to === "wait" || to === "error" || to === "done") this.events.push({ kind: to, id: a.id });
					if (this.cat.petter === a.id) this.cat.petter = null;
					a.shown = to; a.shownAt = this.t; a.plan = null; a.greet = 0;
				}
			}
			this.act(a, dt);
		}
		this.apart(list);
		for (const a of list) if (a.gone) {
			this.actors.delete(a.id);
			if (this.cat.petter === a.id) this.cat.petter = null;
			if (this.seats.of(a.id) !== undefined) {
				this.seats.leave(a.id);
				this.version++;
			}
		}
		// Chỉ thu phòng khi không ai còn ở dãy sắp dỡ.
		const used = Math.max(0, ...[...this.seats.cells.keys()].map(c => Math.floor(c / 5)));
		if (used + 1 < this.seats.rows) {
			const edge = makeLayout(used + 1).depth - 0.6;
			if (list.every(a => a.gone || a.z < edge) && this.cat.z < edge) { this.seats.shrink(); this.relayout(); for (const a of this.actors.values()) if (a.mode === "walk") this.go(a, a.spot); this.cat.path = []; }
		}
		this.tickCat(dt);
	}

	private act(a: Actor, dt: number) {
		if (a.mode === "rising") {
			a.slide = Math.max(0, a.slide - dt / 0.55);
			this.seatPos(a);
			if (a.slide === 0) { a.y = 0; a.mode = "at"; a.spot = null; }
			return;
		}
		if (a.greet > 0 && a.mode !== "sitting" && !a.leaving) {
			// Đang giơ tay chờ thì gật đầu, còn lại vẫy; việc đang diễn được tính giờ lại sau khi chào.
			a.greet -= dt; a.shownAt += dt;
			a.pose = a.shown === "wait" ? "listen" : "raise";
			a.yaw = turn(a.yaw, CAMERA, 1 - Math.exp(-7 * dt));
			return;
		}
		const want = this.want(a);
		if (a.leaving && a.spot?.kind === "desk" && a.mode === "at") {
			// Dọn đồ một chút rồi mới đứng lên.
			a.pose = "pack";
			if (this.t - a.shownAt < 1.8 || a.shown !== "leave") return;
			a.carry = true;
		}
		const same = a.spot && want.spot && a.spot.id === want.spot.id;
		if (a.mode === "at" && !same) {
			if (a.spot?.seat !== undefined) { a.mode = "rising"; a.slide = 1; a.edge = a.spot.from ?? a.spot; a.pose = "stand"; return; }
			this.go(a, want.spot);
		} else if (a.mode === "walk" && !same && (a.spot || want.spot)) this.go(a, want.spot);
		if (a.mode === "sitting") {
			a.slide = Math.min(1, a.slide + dt / 0.6);
			this.seatPos(a);
			a.pose = "rest";
			if (a.slide === 1) a.mode = "at";
			return;
		}
		if (a.mode === "walk") {
			a.pose = "walk";
			if (a.path.length) { this.walk(a, dt); return; }
			if (!a.spot) {
				if (a.leaving) a.gone = true;
				else { a.mode = "at"; a.pose = "stand"; }
				return;
			}
			const goal = a.spot.from ?? a.spot;
			if (Math.hypot(goal.x - a.x, goal.z - a.z) > 0.5) { this.route(a, goal); if (a.path.length) return; }
			if (a.spot.seat !== undefined) { a.mode = "sitting"; a.slide = 0; a.edge = { x: a.x, z: a.z }; } else a.mode = "at";
			return;
		}
		if (a.spot) {
			a.yaw = turn(a.yaw, a.spot.yaw, 1 - Math.exp(-7 * dt));
			if (want.pose !== a.pose && want.pose === "brew") this.events.push({ kind: "brew", id: a.id });
			if (want.pose !== a.pose && want.pose === "pet") this.events.push({ kind: "purr", id: a.id });
			a.pose = want.pose;
		}
	}

	private seatPos(a: Actor) {
		const s = a.spot!, f = a.edge, k = a.slide * a.slide * (3 - 2 * a.slide);
		a.x = f.x + (s.x - f.x) * k; a.z = f.z + (s.z - f.z) * k;
		a.y = (s.seat ?? 0) * k;
		a.yaw = turn(a.yaw, s.yaw, 0.16);
	}

	/** Không ai chồng lên ai: đẩy nhẹ người đang đi ra khi quá sát. */
	private apart(list: Actor[]) {
		for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
			const a = list[i], b = list[j];
			if (a.y > 0.1 || b.y > 0.1 || a.gone || b.gone) continue;
			const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
			const far = Math.min(a.x, b.x) < 0.6 ? 0.5 : 0.76;
			if (d >= far) continue;
			const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0, push = Math.min(0.03, (far - d) / 3);
			const move = (p: Actor, k: number) => { if (p.mode === "walk" && this.nav.ok(p.x + ux * k, p.z + uz * k)) { p.x += ux * k; p.z += uz * k; } };
			move(a, -push * 1.2); move(b, push);
		}
	}

	private tickCat(dt: number) {
		const c = this.cat, empty = this.actors.size === 0;
		if (c.path.length) {
			const n = c.path[0], dx = n.x - c.x, dz = n.z - c.z, d = Math.hypot(dx, dz);
			if (d < 0.08) { c.path.shift(); if (!c.path.length) c.pose = Math.hypot(c.x - CAT_BED.x, c.z - CAT_BED.z) < 1.2 ? "sleep" : "sit"; return; }
			const near = [...this.actors.values()].some(a => a.y < 0.1 && Math.hypot(a.x - c.x, a.z - c.z) < 0.5 && (a.x - c.x) * dx + (a.z - c.z) * dz > 0);
			if (near && this.rand() > dt * 0.8) { c.pose = "sit"; return; }
			c.pose = "walk";
			const s = Math.min(d, 1.1 * dt);
			c.x += (dx / d) * s; c.z += (dz / d) * s;
			c.yaw = turn(c.yaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
			return;
		}
		if (c.petter && this.actors.get(c.petter)?.plan?.pose !== "pet") c.petter = null;
		if (this.t < c.until || c.petter) return;
		const home = Math.hypot(c.x - CAT_BED.x, c.z - CAT_BED.z) < 1.2;
		if (empty && home) { c.pose = "sleep"; c.until = this.t + 20; return; }
		if (!empty && c.pose === "sit" && this.rand() < 0.45) { c.pose = "groom"; c.until = this.t + 5 + this.rand() * 6; return; }
		c.until = this.t + 14 + this.rand() * 26;
		if (empty || this.rand() < 0.25) {
			c.path = this.nav.path(c, CAT_BED) ?? [];
			return;
		}
		for (let i = 0; i < 20; i++) {
			const x = 1 + this.rand() * 20, z = 6.6 + this.rand() * (this.layout.depth - 7.4);
			if (!this.nav.ok(x, z)) continue;
			// Không nằm chắn chỗ người ta cần đứng.
			if ([...this.layout.spots.values()].some(s => Math.hypot((s.from ?? s).x - x, (s.from ?? s).z - z) < 0.8)) continue;
			c.path = this.nav.path(c, { x, z }) ?? [];
			return;
		}
	}

	/** Có gì đang chuyển động đáng vẽ mượt không. */
	get lively(): "full" | "calm" | "still" {
		let calm = false;
		for (const a of this.actors.values()) {
			if (a.mode !== "at" || !CALM.has(a.pose)) return "full";
			if (a.pose !== "sleep" && a.pose !== "nap") calm = true;
		}
		if (this.cat.pose === "walk") return "full";
		return calm ? "calm" : "still";
	}
}
