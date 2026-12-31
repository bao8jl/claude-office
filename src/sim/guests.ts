// Bộ não của khách và con vật: những ai trong nhà mà không phải nhân viên. Không dính gì tới đồ họa.
// Nhân viên không biết khách tồn tại, nên ở đây luôn là bên né: đoán lối họ sắp bước rồi tránh ra.
import { Spring, wrap } from "../scene/spring.ts";
import { DOG_BED, DOOR, POND, W, type Spot } from "./layout.ts";
import type { Nav, P } from "./nav.ts";
import { LANE, patrol } from "./street.ts";
import { DOG_BOWL, newPet, SMALL, type Actor, type Pet, type Pose, type Sim } from "./sim.ts";

const { sin, cos, min, max, abs, hypot, atan2, exp, PI, floor } = Math;

/** Cô tạp vụ, tài xế giao hàng, bác bảo vệ (chỉ tuần quanh ngoài nhà), bạn giao trà sữa, khách ngồi sofa làm việc. */
export type Job = "cleaner" | "shipper" | "guard" | "tea" | "visitor";
export type Act = "mop" | "pour" | "put" | "sit" | "look" | "call" | "phone";
interface Task { act: Act; x: number; z: number; yaw: number; secs: number; /** Đầu kia của vệt lau. */ to?: P; /** Độ cao mặt quầy hay mặt bàn sẽ đặt đồ. */ top?: number; /** Lối đi ngoài phố tới chỗ này (bác bảo vệ). */ way?: P[] }
interface Body { x: number; z: number; yaw: number; path: P[]; best: number; stuck: number; tries: number; ghost: number }

export interface Guest {
	job: Job; a: Actor; on: boolean;
	todo: Task[]; act: Act | null; /** Đã làm việc đang làm được bao lâu. */ time: number; age: number;
	/** Thùng hàng, khay trà sữa: 0 không có, 1 đang ôm, 2 đã đặt xuống `down`. */
	load: 0 | 1 | 2; down: { x: number; y: number; z: number };
	/** Cô tạp vụ lần này mang cây lau hay bình tưới. */
	can: boolean;
	/** Có ai ngay trước mặt: nhấc cây lau lên đợi họ qua. */
	hold: boolean;
	/** Chưa được ghé lại trước lúc này. */
	rest: number;
	/** Bác bảo vệ đang giơ tay chào người quen này, còn bao lâu; âm là vừa chào xong, chưa chào ai nữa. */
	hail: number; pal: Actor | null;
}
export type DogPose = "walk" | "stand" | "sit" | "lie" | "sleep" | "scratch" | "bow" | "sniff" | "eat";
export interface Dog extends Body { pose: DogPose; wag: number; speed: number; until: number; pal: Body | null; far: number; hail: number; shy: number; plan: string; /** Đang nằm trong ổ: hình ở giữa ổ, còn x, z ở cạnh ổ. */ bed: boolean; /** Lúc được tìm đường lại, vì tìm đường tốn hơn mọi thứ khác. */ ask: number;
	/** Đang chơi trò gì, tới bước nào, từ lúc nào; `love` là đang được vuốt ve; `heard` là lần sếp gọi đã nghe. */
	game: Pet["game"]; step: number; from: number; love: number; heard: number;
}
/** Bóng của chó: nằm góc nhà, trong tay người (bên người vẽ), đang bay hay lăn, trong miệng. */
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; at: "home" | "hand" | "loose" | "mouth" }
export interface Bird { x: number; y: number; z: number; yaw: number; mode: "away" | "fly" | "ground" | "perch"; peck: number; u: number; long: number; from: number[]; to: number[]; land: "away" | "ground" | "perch"; until: number }
export interface Turtle extends Body { hide: number; until: number; love: number; /** Lá rau trước mõm còn bao nhiêu phần. */ leaf: number; /** Bữa rau đã cho lúc nào. */ fed: number }
export interface Robot extends Body { on: boolean; home: boolean; until: number }
export interface Gecko { x: number; y: number; dir: number; run: boolean; on: boolean; tx: number; ty: number; until: number }
export interface Bug { x: Spring; y: Spring; z: Spring; gx: number; gy: number; gz: number; yaw: number; rest: boolean; until: number; on: boolean; dragon: boolean }

/** Ai ghé vào giờ nào: [từ, tới, độ hay gặp]; qua nửa đêm thì từ > tới. `staff` là chỉ tới khi có người ở nhà tiếp. */
export const HOURS: Record<Job, { at: [number, number, number][]; staff: boolean }> = {
	cleaner: { at: [[6, 9, 2], [9, 17, 1], [17, 20, 2]], staff: false },
	shipper: { at: [[8, 11, 2], [11, 13.5, 3], [13.5, 17.5, 1.5], [17.5, 21, 2]], staff: true },
	guard: { at: [[19, 5.5, 2]], staff: false },
	tea: { at: [[9.5, 13, 1], [13, 17.5, 2.5], [17.5, 21.5, 1.5]], staff: true },
	visitor: { at: [[8.5, 11.75, 2], [13.5, 18, 2]], staff: true },
};
export const JOBS = Object.keys(HOURS) as Job[];
const within = (h: number, a: number, b: number) => a < b ? h >= a && h < b : h >= a || h < b;
export const chance = (job: Job, h: number) => HOURS[job].at.reduce((n, [a, b, k]) => n + (within(h, a, b) ? k : 0), 0);
export const DAY = [5.75, 18] as const;

/** Chân sạc của robot, chỗ chó đứng để bước vào ổ, bãi của rùa. */
export const DOCK = { x: 22.45, z: 9.1 }, MAT = { x: DOG_BED.x, z: DOG_BED.z + 0.95 };
/** Chỗ cất bóng cạnh nơi chó nằm, bán kính bóng, và chó đứng cách bao xa thì mõm vừa tới bát. */
export const TOY = { x: 21.4, z: 7.1 }, BALL = 0.062, REACH = 0.62;
const RUN = { x0: 4.65, x1: 5.5, z0: 1.75, z1: 3.7 };
/** Chỗ chim đậu: bậu cửa sổ góc vườn, né chậu cây ở đầu tây. */
export const PERCH = [[7.55, 1.38, 0.1], [7.9, 1.38, 0.12], [8.25, 1.38, 0.1]];
const SEATS = ["sofa0", "sofa1", "bench0", "bench1"];
/** Ai lấy đồ: người ra cây nước hay máy cà phê lấy thùng hàng để cạnh đó, người ra sofa lấy trà sữa. */
const TAKERS: Partial<Record<Job, string[]>> = { shipper: ["water", "coffee"], tea: ["sofa", "nap"] };
/** Vệt lau; bàn lau chìa ra trước 0,95 nên hai đầu và hai bên phải trống chừng ấy. */
const LANES = [[10.6, 7.8, 14.6, 7.8], [11.4, 3.5, 15.6, 3.5], [16.4, 6.2, 19.2, 6.2], [3.8, 8.6, 7.6, 8.6], [14.6, 8.9, 19, 8.9]];
/** Chỗ đứng tưới và hướng nhìn vào chậu cây. */
const PLANTS = [[1.45, 5.85, -PI / 2], [8.3, 2, PI / 2], [9.62, 6.75, PI], [22.35, 4.75, 0]];
const PACE = 1.85, HASTE = 2.6, BEAT = 1.35, OUT = { x: -1.3, z: DOOR.z };

const body = (x: number, z: number, yaw = 0) => ({ x, z, yaw, path: [] as P[], best: Infinity, stuck: 0, tries: 0, ghost: 0 });

export class Guests {
	t = 0;
	guests: Guest[];
	dog: Dog = { ...body(MAT.x, MAT.z, -2), pose: "sleep", wag: 0, speed: 1, until: 5, bed: true, pal: null, far: 1, hail: 0, shy: 0, plan: "home", ask: 0, game: null, step: 0, from: 0, love: 0, heard: 0 };
	ball: Ball = { x: TOY.x, y: BALL, z: TOY.z, vx: 0, vy: 0, vz: 0, at: "home" };
	/** Hạt trong bát, 0 tới 1. */
	food = 0;
	birds: Bird[] = [0, 1, 2].map(i => ({ x: -3, y: 6, z: 2, yaw: 0, mode: "away", peck: 0, u: 0, long: 1, from: [0, 0, 0], to: [0, 0, 0], land: "away", until: 2 + i * 1.7 }));
	turtle: Turtle = { ...body(5, 2.6, 1), hide: 0, until: 4, love: 0, leaf: 0, fed: 0 };
	robot: Robot = { ...body(DOCK.x, DOCK.z, -PI / 2), on: false, home: true, until: 0 };
	gecko: Gecko = { x: 10.5, y: 4.3, dir: PI, run: false, on: false, tx: 10.5, ty: 3.8, until: 0 };
	bugs: Bug[] = [0, 1, 2].map(i => ({ x: new Spring(), y: new Spring(), z: new Spring(), gx: 0, gy: 0, gz: 0, yaw: 0, rest: false, until: 0, on: false, dragon: i === 2 }));
	/** Còn bao lâu nữa có người ghé. */
	next = 25;
	private sim!: Sim; private nav!: Nav; private hour = 12; private seen = new Set<string>();
	private depth = 0;
	private px = 0; private pz = 0;
	private rand: () => number;

	constructor(rand: () => number = Math.random) {
		this.rand = rand;
		this.guests = JOBS.map(job => ({
			job, on: false, todo: [], act: null, time: 0, age: 0, load: 0, down: { x: 0, y: 0, z: 0 }, can: false, hold: false, rest: 0, hail: 0, pal: null,
			a: { ...body(OUT.x, OUT.z, PI / 2), id: `guest-${job}`, role: "worker", parent: "", y: 0, pose: "stand", mode: "at", shown: "idle", shownAt: 0, next: "idle", spot: null, leaving: false, gone: false, carry: false, greet: 0, drink: null, idleAt: 0, plan: null, fun: "", moved: 0, slide: 0, edge: { x: 0, z: 0 }, born: 0, trip: null } as Actor,
		}));
	}

	tick(sim: Sim, hour: number, dt: number) {
		this.t += dt; this.hour = hour;
		if (sim !== this.sim) {
			// Khách đang ở ngoài phố của văn phòng cũ thì coi như đã đi.
			for (const g of this.guests) if (g.a.trip) { g.a.trip = null; this.gone(g); }
			this.sim = sim; this.depth = sim.layout.depth; this.seen.clear(); for (const id of sim.actors.keys()) this.seen.add(id); this.dog.heard = this.turtle.fed = 0;
		}
		if (sim.nav !== this.nav) this.moved(sim.nav);
		this.come(dt);
		sim.doorway = false; sim.visitors.length = 0;
		for (const g of this.guests) {
			if (g.on && g.a.x < 1.6 && abs(g.a.z - DOOR.z) < 1.6) sim.doorway = true;
			if (g.on) this.live(g, dt);
			if (g.on && !g.a.trip) sim.visitors.push(g.a);
			else if (g.load === 2) for (const a of sim.actors.values()) if (a.mode === "at" && a.spot && TAKERS[g.job]?.includes(a.spot.kind)) g.load = 0;
		}
		this.tickDog(dt); this.tickBall(dt); this.tickTurtle(dt); this.tickRobot(dt); this.tickGecko(dt);
		for (const b of this.birds) this.tickBird(b, dt);
		for (const b of this.bugs) this.tickBug(b, dt);
	}

	/** Phòng vừa dài ra hay thu lại: ai đứng chỗ không còn thì về ô gần nhất, mọi đường đi tìm lại. */
	private moved(nav: Nav) {
		this.nav = nav;
		// Vòng tuần dài theo phòng: những chỗ dừng phía trước dời theo.
		const old = this.depth, by = (this.depth = this.sim.layout.depth) - old;
		for (const g of this.guests) for (const k of g.todo) for (const p of k.way ?? []) if (p.z > old) p.z += by;
		const fix = (b: Body) => {
			if (!nav.ok(b.x, b.z)) { const c = nav.nearest(b.x, b.z); if (c >= 0) Object.assign(b, nav.center(c)); }
			const end = b.path.at(-1);
			if (end) this.route(b, end);
		};
		for (const g of this.guests) if (g.on && !g.a.trip && g.a.y < 0.05 && (g.a.mode === "walk" || g.a.mode === "at")) fix(g.a);
		for (const b of [this.dog, this.turtle, this.robot]) fix(b);
	}

	// ───────── Đi lại ─────────

	private route(b: Body, to: P, straight = true): boolean {
		const crowd: P[] = [];
		for (const o of this.sim.actors.values()) if (o.y < 0.1 && o.mode !== "walk" && !o.gone) crowd.push(o);
		for (const g of this.guests) if (g.on && g.a !== b && g.a.y < 0.1) crowd.push(g.a);
		b.path = this.nav.path(b, to, crowd, straight) ?? [];
		b.best = Infinity; b.stuck = 0;
		return b.path.length > 0;
	}
	/** Cộng lực tránh một người ở (x, z) sắp bước thêm đoạn (hx, hz). */
	private away(b: Body, x: number, z: number, hx: number, hz: number, far: number) {
		let dx = b.x - x, dz = b.z - z;
		const l = hx * hx + hz * hz, k = l > 0 ? min(1, max(0, (dx * hx + dz * hz) / l)) : 0;
		dx -= hx * k; dz -= hz * k;
		let d = hypot(dx, dz);
		if (d >= far) return;
		if (d < 0.02) { dx = l > 0 ? -hz : 1; dz = l > 0 ? hx : 0; d = hypot(dx, dz) || 1; }
		const f = (1 - min(d, far) / far) * 3.4 + 0.25;
		this.px += dx / d * f; this.pz += dz / d * f;
	}
	/** Tổng lực né mọi người quanh đây, để ở px, pz; `r` là bề to của mình so với một người. */
	private shun(b: Body, r: number): boolean {
		this.px = this.pz = 0;
		const look = (o: Actor) => {
			if (o === b || o.y > 0.1 || o.trip || abs(o.x - b.x) > 2.6 || abs(o.z - b.z) > 2.6) return;
			const n = o.mode === "walk" ? o.path[0] : undefined, dx = n ? n.x - o.x : 0, dz = n ? n.z - o.z : 0, d = hypot(dx, dz), s = d > 0.01 ? min(1.5, d + 0.3) / d : 0;
			// Cửa ra vào hẹp nên được đứng sát hơn.
			this.away(b, o.x, o.z, dx * s, dz * s, (min(o.x, b.x) < 0.6 ? 0.52 : n ? 0.82 : 0.78) * r);
		};
		for (const o of this.sim.actors.values()) look(o);
		for (const g of this.guests) if (g.on) look(g.a);
		return this.px !== 0 || this.pz !== 0;
	}
	/** Dời tới chỗ mới nếu ở đó đứng được, không thì trượt dọc theo vật cản. */
	private shift(b: Body, dx: number, dz: number): number {
		const n = this.nav, x = b.x, z = b.z;
		if (n.ok(x + dx, z + dz)) { b.x += dx; b.z += dz; }
		else if (n.ok(x + dx, z)) b.x += dx;
		else if (n.ok(x, z + dz)) b.z += dz;
		else if (n.ok(x - dz, z + dx)) { b.x -= dz; b.z += dx; }
		else if (n.ok(x + dz, z - dx)) { b.x += dz; b.z -= dx; }
		return hypot(b.x - x, b.z - z);
	}
	/** Đứng yên mà có người sắp đi qua thì dạt ra. */
	private yield(b: Body, r: number, dt: number): boolean {
		if (!this.shun(b, r)) return false;
		const k = min(1, 2.2 / hypot(this.px, this.pz)) * dt;
		this.shift(b, this.px * k, this.pz * k);
		return true;
	}
	/** Đi một nhịp theo đường; true là đã tới nơi. */
	private walk(b: Body, speed: number, dt: number, r = 1, spin = 10): boolean {
		const n = b.path[0];
		if (!n) return true;
		const dx = n.x - b.x, dz = n.z - b.z, d = hypot(dx, dz), more = b.path.length > 1;
		if (d < (more ? 0.2 : 0.05)) { b.path.shift(); b.best = Infinity; return !b.path.length; }
		b.ghost -= dt;
		const v = min(speed * min(1, more ? 1 : 0.3 + d), d / dt);
		let vx = dx / d * v, vz = dz / d * v;
		if (b.ghost <= 0 && this.shun(b, r)) {
			vx += this.px; vz += this.pz;
			const k = min(1, max(speed, 2.2) / (hypot(vx, vz) || 1));
			vx *= k; vz *= k;
		}
		const x = b.x, z = b.z;
		if (this.shift(b, vx * dt, vz * dt) > 1e-4) b.yaw = wrap(b.yaw + wrap(atan2(b.x - x, b.z - z) - b.yaw) * (1 - exp(-spin * dt)));
		if (d < b.best - 0.03) { b.best = d; b.stuck = 0; } else b.stuck += dt;
		if (b.stuck > 1.4) {
			const end = b.path[b.path.length - 1];
			this.route(b, end, false);
			if (++b.tries > 2) { b.tries = 0; b.ghost = 0.9; }
		}
		return false;
	}
	private face(b: { yaw: number }, yaw: number, dt: number, k = 7) { b.yaw = wrap(b.yaw + wrap(yaw - b.yaw) * (1 - exp(-k * dt))); }

	// ───────── Khách ─────────

	private come(dt: number) {
		if (this.sim.quiet) return;
		this.next -= dt;
		if (this.next > 0) return;
		this.next = 6;
		let here = 0;
		for (const g of this.guests) if (g.on) here++;
		if (here >= 2) return;
		for (const a of this.sim.actors.values()) if (a.x < 0.8 && abs(a.z - DOOR.z) < 1.5) return;
		const odds = (g: Guest) => g.on || g.rest > this.t || (HOURS[g.job].staff && !this.sim.staffed) ? 0 : chance(g.job, this.hour);
		let left = this.rand() * this.guests.reduce((n, g) => n + odds(g), 0);
		const g = left > 0 ? this.guests.find(g => (left -= odds(g)) < 0) : undefined;
		if (g && this.arrive(g)) this.next = 110 + this.rand() * 150;
	}
	/** Cho một người từ đầu phố đi tới với danh sách việc của vai đó. False nếu nhà chưa có lối đi. */
	arrive(g: Guest, can = this.rand() < 0.5): boolean {
		const a = g.a;
		Object.assign(a, { x: OUT.x, z: OUT.z, y: 0, yaw: PI / 2, mode: "at", pose: "stand", spot: null, path: [], stuck: 0, tries: 0, ghost: 0, slide: 0, drink: null });
		if (!this.nav.path(a, { x: 2, z: DOOR.z })) return false;
		g.can = can;
		a.trip = this.sim.street.come(a, g.job === "guard" ? PACE : HASTE); a.mode = "walk"; a.pose = "walk";
		if (g.job === "guard") this.sim.street.lead(a.trip, [{ x: LANE.west, z: this.sim.layout.depth + LANE.front }]);
		Object.assign(g, { on: true, act: null, time: 0, age: 0, hail: 0, pal: null, load: g.job === "shipper" || g.job === "tea" ? 1 : 0, todo: this.tasks(g).filter(k => k.way || this.nav.ok(k.x, k.z)) });
		return true;
	}
	private some<T>(list: T[], n: number): T[] {
		const left = [...list];
		while (left.length > n) left.splice(floor(this.rand() * left.length), 1);
		return left;
	}
	private tasks(g: Guest): Task[] {
		const r = this.rand, at = (act: Act, x: number, z: number, yaw: number, secs: number, more: Partial<Task> = {}): Task => ({ act, x, z, yaw, secs, ...more });
		switch (g.job) {
			case "cleaner": return g.can ? this.some(PLANTS, 3).map(([x, z, yaw]) => at("pour", x, z, yaw, 7 + r() * 4))
				: this.some(LANES, 3).map(([x, z, u, w]) => at("mop", x, z, atan2(u - x, w - z), 34 + r() * 14, { to: { x: u, z: w } }));
			case "shipper": return [at("put", 15.92, 2.3, PI, 2.6, { top: 0 }), at("phone", 14.8, 6.5, PI / 4, 6 + r() * 4)];
			case "guard": {
				const out: Task[] = [];
				let way: P[] = [];
				for (const b of patrol(this.sim.layout.depth)) { way.push(b); if (b.secs) { out.push(at(b.hi ? "call" : "look", b.x, b.z, b.yaw!, b.secs + r() * 2, { way })); way = []; } }
				return out;
			}
			case "tea": return [at("put", 19.3, 4.5, PI, 2.8, { top: 0.42 }), at("call", 17.4, 6.1, PI / 4, 9)];
			case "visitor": return [at("sit", 18.6, 5, 0, 140 + r() * 110), at("look", 5, 4.6, -2.4, 14)];
		}
	}
	private claimed(id: string): boolean {
		for (const a of this.sim.actors.values()) if (a.spot?.id === id || a.plan?.spot === id) return true;
		return false;
	}
	private seat(): Spot | null {
		for (const id of SEATS) { const s = this.sim.layout.spots.get(id); if (s?.seat && s.from && !this.claimed(id)) return s; }
		return null;
	}
	private finish(g: Guest) { g.todo.shift(); g.act = null; g.time = 0; if (g.a.mode !== "rising") g.a.mode = "at"; g.a.pose = "stand"; }

	/** Ngoài phố: đi làm, đi về, và cả buổi tuần của bác bảo vệ. */
	private outside(g: Guest, dt: number) {
		const a = g.a, t = a.trip!, s = this.sim.street, k = t.out ? undefined : g.todo[0], guard = g.job === "guard";
		g.age += dt;
		if (guard && this.greet(g, dt)) { s.walk(t, dt, true); return; }
		if (g.act === null) {
			a.pose = "walk"; a.mode = "walk";
			if (!s.walk(t, dt)) return;
			if (t.out) { s.end(t); a.trip = null; this.gone(g); return; }
			if (!guard) { s.end(t); a.trip = null; a.path.length = 0; a.mode = "at"; this.dog.hail = 9; this.dog.pal = a; this.dog.until = 0; return; }
			// Vừa tới đầu vòng, hay hết một vòng: còn sớm thì đi vòng nữa, không thì về.
			if (!k) { if (g.age < 170) g.todo = this.tasks(g); else { s.away(t); t.top = PACE; return; } }
			if (k?.way!.length) { s.lead(t, k.way!); k.way!.length = 0; t.top = BEAT; return; }
			if (!k) return;
			g.act = k.act; g.time = 0;
		}
		s.walk(t, dt, true);
		a.mode = "at"; a.pose = k!.act === "call" && g.time < 2.6 ? "raise" : "stand";
		// Lia đèn chầm chậm quanh chỗ cần xem.
		this.face(a, k!.yaw + (k!.act === "look" ? 0.4 * sin(g.time * 1.1) : 0), dt, 4);
		if ((g.time += dt) > k!.secs) { g.todo.shift(); g.act = null; }
	}
	/** Gặp người quen ngoài phố thì dừng lại giơ tay chào. */
	private greet(g: Guest, dt: number): boolean {
		const a = g.a;
		g.hail -= dt;
		if (g.hail < -9) for (const o of this.sim.actors.values()) if (o.trip && o !== g.pal && hypot(o.x - a.x, o.z - a.z) < 3.4) { g.hail = 1.9; g.pal = o; o.watch = a; o.watchAt = this.sim.t + 2; break; }
		if (g.hail <= 0 || !g.pal) return false;
		a.mode = "at"; a.pose = "raise"; this.face(a, atan2(g.pal.x - a.x, g.pal.z - a.z), dt);
		return true;
	}
	private live(g: Guest, dt: number) {
		if (g.a.trip) return this.outside(g, dt);
		const a = g.a, k = g.todo[0];
		// Ở quá lâu mà việc chưa xong (cứ bị chen mãi): thôi, về.
		if ((g.age += dt) > 420 && g.todo.length && g.load !== 2) g.todo.length = 0;
		if (a.mode === "sitting" || a.mode === "rising") { this.slide(g, dt); return; }
		if (g.act === "sit" && a.spot) {
			// Gõ máy trên đùi, lâu lâu nhấp ngụm cà phê hay quay sang nói chuyện với người bên cạnh.
			const u = g.time % 38, id = a.spot.id, mate = id.slice(0, -1) + (id.endsWith("0") ? "1" : "0");
			a.pose = u < 25 ? "type" : u > 31 && this.claimed(mate) ? "chat" : "drink";
			a.drink = a.pose === "drink" ? "coffee" : null;
			if ((g.time += dt) > k.secs || this.claimed(a.spot.id)) { k.secs -= g.time; a.mode = "rising"; a.slide = 1; a.pose = "stand"; a.drink = null; }
			return;
		}
		if (!k) {
			if (a.mode !== "walk") { a.mode = "walk"; if (!this.route(a, OUT)) return this.gone(g); }
			a.pose = "walk";
			if (this.walk(a, PACE, dt) || a.x < -1.2) a.trip = this.sim.street.leave(a, PACE, true);
			return;
		}
		if (g.act === null) {
			if (k.act === "sit" && (!a.spot || this.claimed(a.spot.id))) { a.spot = this.seat(); a.mode = "at"; if (!a.spot) return this.finish(g); }
			const goal = a.spot?.from ?? k;
			if (a.mode !== "walk") {
				if (hypot(goal.x - a.x, goal.z - a.z) > 0.3) { a.mode = "walk"; if (!this.route(a, goal)) { a.spot = null; return this.finish(g); } }
			}
			if (a.mode === "walk") {
				a.pose = "walk";
				if (!this.walk(a, PACE, dt)) return;
				// Bị dạt khỏi đường ở bước cuối thì nhịp sau tự tìm lại.
				a.mode = "at";
				return;
			}
			if (k.act === "sit") { a.mode = "sitting"; a.slide = 0; a.edge.x = a.x; a.edge.z = a.z; a.pose = "rest"; g.act = "sit"; return; }
			g.act = k.act; g.time = 0;
		}
		this.work(g, k, dt);
	}
	private gone(g: Guest) { g.on = false; g.act = null; g.todo.length = 0; g.rest = this.t + 420 + this.rand() * 420; if (g.load === 1) g.load = 0; }

	/** Làm việc tại chỗ; có nhân viên đi tới thì dạt ra, họ qua rồi quay lại làm tiếp. */
	private work(g: Guest, k: Task, dt: number) {
		const a = g.a;
		if (k.act === "mop") {
			a.pose = "stand"; a.mode = "at";
			if (!a.path.length) {
				const near = hypot(a.x - k.x, a.z - k.z) < hypot(a.x - k.to!.x, a.z - k.to!.z), end = near ? k.to! : k;
				if (g.time > k.secs) return this.finish(g);
				if (!this.route(a, end)) return this.finish(g);
			}
			g.hold = this.crowded(a.x + sin(a.yaw) * 0.95, a.z + cos(a.yaw) * 0.95, 0.55, true, undefined, a.id);
			if (g.hold) this.yield(a, 1, dt); else this.walk(a, 0.5, dt, 1, 3.5);
			g.time += dt;
			if (g.time > k.secs + 25) this.finish(g);
			return;
		}
		if (this.yield(a, 1, dt)) { a.pose = "stand"; return; }
		if (hypot(a.x - k.x, a.z - k.z) > 0.35) { g.act = null; k.secs = max(2, k.secs - g.time); return; }
		this.face(a, k.yaw, dt);
		g.time += dt;
		const ahead = (d: number, y: number) => { g.down.x = a.x + sin(k.yaw) * d; g.down.y = y; g.down.z = a.z + cos(k.yaw) * d; g.load = 2; };
		switch (k.act) {
			case "put": a.pose = k.top! < 0.6 && g.time < k.secs - 0.8 ? "pet" : "stand"; if (g.load === 1 && g.time > 0.6) ahead(k.top! < 0.6 ? 0.72 : 0.86, k.top!); break;
			case "call": a.pose = g.time < 3.2 ? "raise" : "chat"; break;
			case "phone": a.pose = "phone"; break;
			default: a.pose = "stand";
		}
		if (g.time > k.secs) this.finish(g);
	}
	private slide(g: Guest, dt: number) {
		const a = g.a, s = a.spot!, up = a.mode === "rising";
		if (up) { a.edge.x = s.from!.x; a.edge.z = s.from!.z; }
		a.slide = min(1, max(0, a.slide + (up ? -dt / 0.55 : dt / 0.6)));
		const k = a.slide * a.slide * (3 - 2 * a.slide);
		a.x = a.edge.x + (s.x - a.edge.x) * k; a.z = a.edge.z + (s.z - a.edge.z) * k; a.y = s.seat! * k;
		this.face(a, s.yaw, dt, 6);
		if (up && a.slide === 0) {
			a.y = 0; a.mode = "at"; a.spot = null;
			// Bị nhường chỗ khi còn muốn ngồi: tìm ghế khác, hết ghế thì xong.
			if (g.todo[0].secs > 15 && this.seat()) { g.act = null; g.time = 0; } else this.finish(g);
		} else if (!up && a.slide === 1) { a.mode = "at"; g.time = 0; }
	}

	// ───────── Chó ─────────

	/** Ghi con vật vào sổ chung để nhân viên biết mà tới chơi; đã có người tới thì đợi tại chỗ. */
	private note(kind: "dog" | "turtle", b: P, ready: boolean): Pet {
		let p = this.sim.pets.get(kind);
		if (!p) this.sim.pets.set(kind, p = newPet(kind, kind));
		p.x = b.x; p.z = b.z; p.ready = ready || p.petter !== null;
		return p;
	}
	private tickDog(dt: number) {
		const d = this.dog, cat = this.sim.cat, t = this.t, p = this.note("dog", d, !d.game && d.hail <= 0 && d.pose !== "sleep" && d.plan !== "call" && d.plan !== "wake" && d.plan !== "cat");
		if (this.seen.size > this.sim.actors.size) for (const id of this.seen) if (!this.sim.actors.has(id)) this.seen.delete(id);
		for (const a of this.sim.actors.values()) if (a.trip) this.seen.delete(a.id); else if (!this.seen.has(a.id)) {
			this.seen.add(a.id);
			// Người hay chơi với mình tới thì mừng lâu hơn.
			if (a.x < 0.5) { d.hail = p.fond[a.id] ? 16 : 8; d.pal = a; d.until = 0; }
		}
		if (d.hail > 0 || p.petter) d.bed = false;
		// Không đứng đè lên mèo; lúc đi thì chỉ dạt ngang một chút.
		const cx = d.x - cat.x, cz = d.z - cat.z, by = hypot(cx, cz);
		if (by < (d.pose === "lie" || d.pose === "sleep" ? 0.7 : 0.95) && !d.bed && d.pose !== "eat") this.shift(d, cx / (by || 1) * 0.9 * dt, cz / (by || 1) * 0.9 * dt);
		if (this.play(d, p, dt)) return;
		d.love = max(0, d.love - 2 * dt);
		if (p.called > d.heard) {
			// Đang ngủ thì ngẩng dậy vẫy đuôi ngay tại ổ cho sếp thấy, rồi mới chạy ra.
			const down = d.bed || d.pose === "sleep" || d.pose === "lie";
			d.heard = p.called; d.pal = null; d.hail = 0; d.path.length = 0; d.wag = 1; d.pose = "sit"; d.plan = "wake"; d.until = down ? t + 1.1 : t;
		}
		if (d.plan === "wake") {
			if (t < d.until) return;
			d.bed = false; d.pose = "stand"; d.until = t + 9;
			this.go(d, "call", W / 2, 7, 2.9); d.plan = "call";
		}
		if (d.plan === "call") {
			d.wag += (1 - d.wag) * (1 - exp(-5 * dt));
			if (t > d.until) { d.plan = ""; d.path.length = 0; d.pose = "sit"; d.until = t + 2; }
			else if (d.path.length) { d.pose = "walk"; if (this.walk(d, d.speed, dt, 0.85, 8)) d.until = t + 4.5; }
			else { this.face(d, PI / 4, dt); d.pose = "sit"; }
			return;
		}
		const near = hypot(cat.x - d.x, cat.z - d.z), still = d.pose !== "walk";
		d.shy -= dt;
		// Gặp mèo: dừng lại, chúc mông mời chơi, vẫy đuôi, nhưng không lại gần hơn.
		if (near < 1.7 && d.shy <= 0 && d.hail <= 0 && d.pose !== "sleep" && d.pose !== "lie") { d.shy = 40 + this.rand() * 40; d.path.length = 0; d.pal = null; d.pose = "bow"; d.until = t + 2.6; d.plan = "cat"; }
		if (d.plan === "cat" && t < d.until) {
			this.face(d, atan2(cat.x - d.x, cat.z - d.z), dt); d.wag += (1 - d.wag) * (1 - exp(-5 * dt));
			if (near < 1.05) { const k = 0.8 * dt / (near || 1); this.shift(d, (d.x - cat.x) * k, (d.z - cat.z) * k); d.pose = "stand"; }
			return;
		}
		let glad = 0;
		if (d.hail > 0) {
			d.hail -= dt; glad = 1;
			const p = d.pal;
			if (!p || !this.friend(p)) d.hail = 0; else this.follow(d, p, 1.15, this.bond(p) > 1 ? 3.3 : 2.7, dt);
			if (d.hail <= 0) { d.pal = null; d.until = t + 1; }
		} else if (d.pal) {
			glad = 0.45;
			if (t > d.until || !this.friend(d.pal)) { d.pal = null; d.until = t; } else this.follow(d, d.pal, d.far, 1.9, dt);
		} else if (d.path.length) {
			d.pose = "walk";
			if (this.walk(d, d.speed, dt, 0.85, 8)) this.settle(d);
		} else if (!d.bed && this.yield(d, d.pose === "lie" || d.pose === "sleep" ? 0.72 : 0.85, dt)) {
			d.pose = "stand"; d.until = min(d.until, t + 1.5); glad = 0.5;
		} else if (t > d.until) this.whim(d);
		if (still && d.pose === "walk") d.stuck = 0;
		if (still && !d.bed) for (const s of [0.5, -0.4]) {
			// Đứng sát đồ đạc mà mõm hay mông chạm vào thì nhích ra.
			const x = d.x + sin(d.yaw) * s, z = d.z + cos(d.yaw) * s;
			for (const r of this.sim.layout.blocks) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) this.shift(d, -sin(d.yaw) * s * dt, -cos(d.yaw) * s * dt);
		}
		d.bed = d.plan === "home" && !d.path.length && (d.pose === "sleep" || d.pose === "lie");
		d.wag += (glad - d.wag) * (1 - exp(-3 * dt));
	}
	/** Quấn người này tới đâu: từng chơi với mình càng nhiều lần thì càng hay theo. */
	private bond(b: Body) { return 1 + 2 * min(5, this.sim.pets.get("dog")?.fond[(b as Actor).id] ?? 0); }
	private toward(d: Dog, a: P, dt: number, k = 6) { this.face(d, atan2(a.x - d.x, a.z - d.z), dt, k); }
	/** Có người tới chơi thì theo trò của họ; false là đang tự do. */
	private play(d: Dog, p: Pet, dt: number): boolean {
		const a = p.petter ? this.sim.actors.get(p.petter) : undefined, b = this.ball;
		if (a && p.game !== d.game) { d.game = p.game; d.step = 0; d.path.length = 0; d.pal = null; d.hail = 0; d.plan = "play"; d.pose = "stand"; d.heard = p.called; }
		if (!d.game) return false;
		// Người đi rồi: ăn cho hết bát, cất bóng về chỗ, rồi mới thôi.
		if (!a) {
			if (d.game === "fetch" && b.at !== "home") { if (d.step < 4) { d.step = 4; d.path.length = 0; if (b.at === "hand") this.drop(d.x + sin(d.yaw) * 0.5, d.z + cos(d.yaw) * 0.5); } }
			else if (d.game !== "feed" || this.food <= 0) { d.game = null; d.plan = ""; d.pose = "stand"; d.until = this.t + 1.5; return false; }
		}
		let glad = 0.8, love = 0;
		if (d.game === "pet") {
			if (p.on) { love = this.sim.t - p.since > 0.6 ? 1 : 0; glad = 1; d.pose = "sit"; }
			if (a) {
				this.toward(d, a, dt);
				// Ngồi lùi ra một chút, không thì mõm chạm mặt người đang cúi.
				const l = hypot(d.x - a.x, d.z - a.z) || 1;
				if (p.on && l < 0.88) this.shift(d, (d.x - a.x) / l * 0.3 * dt, (d.z - a.z) / l * 0.3 * dt);
			}
			if (!p.on && this.yield(d, 0.6, dt)) d.pose = "stand";
		} else if (d.game === "feed") glad = this.eat(d, p, a, dt);
		else this.fetch(d, p, a, dt);
		d.love += (love - d.love) * (1 - exp(-4 * dt)); d.wag += (glad - d.wag) * (1 - exp(-4 * dt));
		return true;
	}
	private eat(d: Dog, p: Pet, a: Actor | undefined, dt: number): number {
		const s = this.sim;
		if (d.step === 0) {
			// Ra đứng chờ cạnh bát, ở phía xa người cho ăn nhất.
			let best = d as P, far = -1;
			for (let i = 0; i < 16; i++) {
				const g = i / 8 * PI, q = { x: DOG_BOWL.x + cos(g) * REACH, z: DOG_BOWL.z + sin(g) * REACH }, w = a?.spot ?? d, l = hypot(q.x - w.x, q.z - w.z);
				if (l > far && this.nav.ok(q.x, q.z)) { far = l; best = q; }
			}
			if (hypot(best.x - d.x, best.z - d.z) < 0.12) { d.path.length = 0; this.toward(d, DOG_BOWL, dt); d.pose = "sit"; if (p.on && s.t - p.since > 1.6) { d.step = 1; this.food = 1; } return 1; }
			const end = d.path[d.path.length - 1];
			if (!end || (this.t > d.ask && hypot(end.x - best.x, end.z - best.z) > 0.2)) { d.ask = this.t + 0.5; this.route(d, best); }
			d.pose = "walk"; this.walk(d, 2.2, dt, 0.6, 8);
			return 0.8;
		}
		if (this.food > 0) { d.pose = "eat"; this.toward(d, DOG_BOWL, dt); this.food = max(0, this.food - dt / 9); return 0.5; }
		d.pose = "sit"; if (a) this.toward(d, a, dt);
		return 1;
	}
	private drop(x: number, z: number) { const b = this.ball; b.x = x; b.z = z; b.y = 0.2; b.vx = b.vy = b.vz = 0; b.at = "loose"; }
	/** Bước: 0 chờ người, 1 người lấy đà, 2 chạy tới bóng, 3 mang về; người đã bỏ đi thì 4 là mang về chỗ cất. */
	private fetch(d: Dog, p: Pet, a: Actor | undefined, dt: number) {
		const b = this.ball, t = this.t, now = this.sim.t;
		if (d.step === 0 && a) {
			this.toward(d, a, dt); d.pose = p.on ? "bow" : "stand";
			if (!p.on || now - p.since < 1 || t < d.from) return;
			for (let i = 0; i < 30; i++) {
				const g = d.yaw + PI + (this.rand() - 0.5) * (0.8 + i * 0.2), far = 4.6 - i * 0.1, to = { x: a.x + sin(g) * far, z: a.z + cos(g) * far };
				if (!this.nav.ok(to.x, to.z) || !this.nav.clear(a, to)) continue;
				p.aim = to; p.cue = now + 0.6; b.at = "hand"; d.step = 1; break;
			}
		} else if (d.step === 1 && a) {
			this.toward(d, a, dt);
			if (now < p.cue) return;
			const to = p.aim!, k = a.role === "intern" ? SMALL : 1, l = hypot(to.x - a.x, to.z - a.z) || 1, ux = (to.x - a.x) / l, uz = (to.z - a.z) / l;
			// Rơi xuống ở khoảng ba phần tư đường, còn lại là nảy và lăn.
			b.x = a.x + ux * 0.35 * k; b.z = a.z + uz * 0.35 * k; b.y = 1.35 * k; b.vx = ux * l * 0.62; b.vz = uz * l * 0.62; b.vy = 2.1; b.at = "loose";
			d.step = 2; d.ask = t + 0.25; d.from = 0;
		} else if (d.step === 2 || (d.step === 4 && b.at !== "mouth")) {
			if (d.step === 2 && t < d.ask && !d.path.length) return; // ngó theo bóng một nhịp rồi mới phóng
			if (hypot(b.x - d.x, b.z - d.z) < REACH && b.y < 0.3) {
				b.vx = b.vz = 0; this.toward(d, b, dt, 14); d.path.length = 0; d.pose = "sniff";
				if ((d.from += dt) > 0.4) { b.at = "mouth"; d.from = 0; if (a) { d.step = 3; p.cue = 0; p.aim = null; } }
				return;
			}
			if (t > d.ask) { d.ask = t + 0.3; if (!this.route(d, b)) this.drop(d.x, d.z); }
			d.pose = "walk"; this.walk(d, 3.4, dt, 0.7, 10);
		} else if (d.step === 3 && a) {
			if (hypot(a.x - d.x, a.z - d.z) > 1.2) { if (t > d.ask) { d.ask = t + 0.4; this.route(d, a); } d.pose = "walk"; this.walk(d, 2.5, dt, 0.8, 9); return; }
			d.path.length = 0; d.pose = "stand"; this.toward(d, a, dt, 8);
			if (abs(wrap(atan2(a.x - d.x, a.z - d.z) - d.yaw)) < 0.15) { this.drop(d.x + sin(d.yaw) * 0.55, d.z + cos(d.yaw) * 0.55); d.step = 0; d.from = t + 1; }
		} else if (d.step === 4) {
			const to = { x: TOY.x, z: TOY.z - 0.6 };
			if (hypot(to.x - d.x, to.z - d.z) < 0.15 || (!d.path.length && !this.route(d, to))) { b.x = TOY.x; b.y = BALL; b.z = TOY.z; b.at = "home"; d.path.length = 0; }
			else { d.pose = "walk"; this.walk(d, 1.7, dt, 0.7, 8); }
		}
	}
	private tickBall(dt: number) {
		const b = this.ball, n = Math.ceil(dt / 0.02), s = dt / n;
		if (b.at !== "loose") return;
		for (let i = 0; i < n; i++) {
			b.vy -= 9.8 * s;
			// Đụng đồ đạc thì dội lại.
			if (this.nav.ok(b.x, b.z) && !this.nav.ok(b.x + b.vx * s, b.z + b.vz * s)) { b.vx *= -0.4; b.vz *= -0.4; }
			b.x += b.vx * s; b.z += b.vz * s; b.y += b.vy * s;
			if (b.y > BALL) continue;
			b.y = BALL;
			const up = b.vy < -0.7, k = up ? 0.8 : exp(-1.9 * s);
			b.vy = up ? -0.55 * b.vy : 0; b.vx *= k; b.vz *= k;
		}
	}
	private friend(p: Body): boolean {
		const a = p as Actor;
		return this.sim.actors.get(a.id) === a ? !a.trip && !(a.leaving && a.x < 0.6) : this.guests.some(g => g.a === a && g.on && !a.trip);
	}
	/** Đi theo một người, giữ khoảng cách; họ dừng thì ngồi cạnh nhìn lên. */
	private follow(d: Dog, p: Body, far: number, speed: number, dt: number) {
		// Người còn ở ngoài cửa thì đợi ở trong, chếch một bên cho họ vào.
		// Người vào ghế băng thì đợi ngoài đầu lối, lối đó hẹp hơn cả thân chó.
		const door = p.x < 1.3, bench = p.z < 1.5 && p.x < 4.6, out = door || bench, x = door ? 2.1 : bench ? 4.95 : p.x, z = door ? DOOR.z + 0.9 : bench ? 1.3 : p.z, l = out ? hypot(x - d.x, z - d.z) + far - 0.2 : hypot(x - d.x, z - d.z), end = d.path[d.path.length - 1];
		if (l > far + 0.5 && this.t > d.ask && (!end || hypot(end.x - x, end.z - z) > 0.9)) { d.ask = this.t + 0.5; this.route(d, { x, z }); }
		if (d.path.length && l > far) { d.pose = "walk"; d.speed = l > far + 1.2 ? speed : 1.2; this.walk(d, d.speed, dt, 0.85, 8); return; }
		d.path.length = 0;
		if (this.yield(d, 0.85, dt)) { d.pose = "stand"; return; }
		this.face(d, atan2(p.x - d.x, p.z - d.z), dt, 6);
		if (d.pose === "walk") { d.pose = "stand"; d.best = this.t; } else if (d.pose === "stand" && this.t - d.best > 1.8 && d.hail <= 0) d.pose = "sit";
	}
	private go(d: Dog, plan: string, x: number, z: number, speed: number): boolean {
		if (!this.nav.ok(x, z) || !this.route(d, { x, z })) return false;
		d.plan = plan; d.speed = speed;
		return true;
	}
	/** Tới nơi rồi thì làm gì. */
	private settle(d: Dog) {
		const s = this.rand();
		if (d.plan === "desk") { d.pose = "lie"; d.until = this.t + 40 + s * 60; }
		else if (d.plan === "home") { d.pose = "sleep"; d.until = this.t + 60 + s * 90; }
		else { d.pose = "sniff"; d.until = this.t + 2.5 + s * 3; }
	}
	private whim(d: Dog) {
		const s = this.sim, night = !within(this.hour, 6, 22), r = this.rand();
		// Vừa nằm dậy thì gãi tai, vươn vai một nhịp đã.
		if (d.pose === "lie" || d.pose === "sleep") { d.pose = r < 0.6 ? "scratch" : "bow"; d.until = this.t + (r < 0.6 ? 3.2 : 1.8); d.plan = "wake"; return; }
		if (night || !s.staffed) { if (hypot(d.x - MAT.x, d.z - MAT.z) < 0.3) { d.plan = "home"; d.pose = "sleep"; d.until = this.t + 60 + r * 90; } else if (!this.go(d, "home", MAT.x, MAT.z, 1)) d.pose = "sleep"; return; }
		if (r < 0.3 && d.plan !== "desk") {
			const list = [...s.actors.values()].filter(a => a.y > 0.1 && a.spot?.kind === "desk"), a = list[floor(this.rand() * list.length)];
			if (a?.spot && this.go(d, "desk", a.spot.x - 1.15, a.spot.z - 0.25, 1.25)) return;
		} else if (r < 0.55 && d.plan !== "pal") {
			const list: Body[] = [...s.actors.values()].filter(a => a.mode === "walk" && a.x > 1 && !a.leaving);
			for (const g of this.guests) if (g.on && !g.a.trip) list.push(g.a);
			let left = this.rand() * list.reduce((n, b) => n + this.bond(b), 0);
			const p = list.find(b => (left -= this.bond(b)) < 0);
			if (p) { d.pal = p; d.plan = "pal"; d.far = 1.1 + this.rand() * 0.5; d.until = this.t + 14 + this.rand() * 14; return; }
		} else if (r < 0.65) { d.pose = "scratch"; d.plan = "scratch"; d.until = this.t + 3.4; return; }
		else if (r < 0.75) { d.pose = "sit"; d.plan = "sit"; d.until = this.t + 5 + this.rand() * 7; return; }
		else if (r < 0.83 && this.go(d, "home", MAT.x, MAT.z, 1.1)) return;
		for (let i = 0; i < 6; i++) if (this.go(d, "sniff", 1.5 + this.rand() * (W - 3), 4.6 + this.rand() * (s.layout.depth - 6), 1.15)) return;
		d.pose = "sit"; d.until = this.t + 6;
	}

	// ───────── Con vật nhỏ và robot ─────────

	/** Có người lạ (chưa có tên trong `pals`), chó hay mèo ở gần hơn `far` không. */
	private crowded(x: number, z: number, far: number, pets = true, pals?: Record<string, number>, but?: string | null): boolean {
		for (const a of this.sim.actors.values()) if (a.y < 0.1 && a.id !== but && !pals?.[a.id] && hypot(a.x - x, a.z - z) < far) return true;
		for (const g of this.guests) if (g.on && g.a.id !== but && hypot(g.a.x - x, g.a.z - z) < far) return true;
		return pets && (hypot(this.dog.x - x, this.dog.z - z) < far || (this.sim.cat.pose === "walk" && hypot(this.sim.cat.x - x, this.sim.cat.z - z) < far));
	}
	private tickTurtle(dt: number) {
		const k = this.turtle, s = this.sim, p = this.note("turtle", k, k.hide < 0.2 && k.leaf <= 0), heed = p.called > 0 && s.t - p.called < 6;
		// Người đang chơi cùng và người đã quen thì không rụt cổ nữa.
		const scare = this.crowded(k.x, k.z, 0.85, !p.petter, p.fond, p.petter);
		k.hide += ((scare ? 1 : 0) - k.hide) * (1 - exp((scare ? -9 : -1.1) * dt));
		k.love += (((p.on && p.game === "pet") || heed ? 1 : 0) - k.love) * (1 - exp(-1.6 * dt));
		if (k.hide > 0.25) return;
		if (p.on && p.game === "feed" && k.fed !== p.since && s.t - p.since > 1) { k.leaf = 1; k.fed = p.since; }
		if (k.leaf > 0) { k.leaf = max(0, k.leaf - dt / 11); k.until = this.t + 3; }
		if (p.petter || heed || k.leaf > 0) { k.path.length = 0; if (heed) this.face(k, PI / 4, dt, 0.9); return; }
		if (k.path.length) {
			// Rùa bò thẳng, chậm, không ai để ý nên không cần né.
			const n = k.path[0], dx = n.x - k.x, dz = n.z - k.z, d = hypot(dx, dz), turn = abs(wrap(atan2(dx, dz) - k.yaw));
			if (d < 0.04) { k.path.shift(); k.until = this.t + 5 + this.rand() * 14; return; }
			this.face(k, atan2(dx, dz), dt, 1.1);
			const s = min(d, 0.085 * dt) * max(0, 1 - turn);
			this.shift(k, dx / d * s, dz / d * s);
		} else if (this.t > k.until) {
			k.until = this.t + 2;
			const p = { x: RUN.x0 + this.rand() * (RUN.x1 - RUN.x0), z: RUN.z0 + this.rand() * (RUN.z1 - RUN.z0) };
			if (this.nav.ok(p.x, p.z) && this.nav.clear(k, p)) k.path = [p];
		}
	}
	private tickRobot(dt: number) {
		const b = this.robot;
		let quiet = !this.guests.some(g => g.on && !g.a.trip);
		for (const a of this.sim.actors.values()) if (!a.trip && (a.mode !== "at" || (a.pose !== "sleep" && a.pose !== "nap" && a.pose !== "hammock"))) quiet = false;
		if (!b.on) {
			if (!quiet) { b.until = this.t + 20; return; } // vắng một lúc rồi mới chạy
			if (this.t > b.until) { b.on = true; b.home = false; b.until = this.t + 150 + this.rand() * 100; b.path.length = 0; }
			return;
		}
		if (!b.home && (!quiet || this.t > b.until)) { b.home = true; if (!this.route(b, DOCK)) { b.on = false; return; } }
		const n = b.path[0];
		if (!n) {
			if (b.home) { this.face(b, -PI / 2, dt, 3); b.x += (DOCK.x - b.x) * (1 - exp(-3 * dt)); b.z += (DOCK.z - b.z) * (1 - exp(-3 * dt)); if (abs(wrap(b.yaw + PI / 2)) < 0.05) { b.on = false; b.until = this.t + 240 + this.rand() * 240; } return; }
			// Chạy một đường thẳng tới khi gần đụng, rồi xoay sang hướng khác như robot thật.
			for (let i = 0; i < 8; i++) {
				const g = b.yaw + PI * (0.5 + this.rand()), p = { x: b.x, z: b.z }, dx = sin(g) * 0.12, dz = cos(g) * 0.12;
				let l = 0;
				while (l < 7 && this.nav.ok(p.x + dx, p.z + dz) && p.x > 1.2 && (p.z + dz > 6.7 || p.x + dx > 9.4)) { p.x += dx; p.z += dz; l += 0.12; }
				if (l > 0.8) { b.path.push(p); break; }
			}
			return;
		}
		// Quay tại chỗ cho đúng hướng rồi mới chạy.
		const turn = wrap(atan2(n.x - b.x, n.z - b.z) - b.yaw);
		if (abs(turn) > 0.12) { b.yaw = wrap(b.yaw + Math.sign(turn) * min(abs(turn), 1.9 * dt)); b.stuck = 0; return; }
		if (this.crowded(b.x + sin(b.yaw) * 0.3, b.z + cos(b.yaw) * 0.3, 0.5)) { if (!b.home) b.path.length = 0; else this.walk(b, 0.55, dt, 0.7, 20); return; }
		this.walk(b, 0.55, dt, 0.7, 20);
	}
	private tickGecko(dt: number) {
		const g = this.gecko, night = !within(this.hour, 5.5, 18.6);
		if (!g.on) { if (night && this.t > g.until) { g.on = true; g.x = 9.5 + this.rand() * 1.4; g.y = 4.12; g.tx = g.x; g.ty = 3.9; g.run = true; } return; }
		const dx = g.tx - g.x, dy = g.ty - g.y, d = hypot(dx, dy);
		if (g.run) {
			g.dir = wrap(g.dir + wrap(atan2(dx, dy) - g.dir) * (1 - exp(-16 * dt)));
			const s = min(d, 1.5 * dt);
			if (d > 1e-3) { g.x += dx / d * s; g.y += dy / d * s; }
			if (d < 0.02) { g.run = false; g.until = this.t + 0.5 + this.rand() ** 2 * 7; if (g.y > 4.1) { g.on = false; g.until = this.t + 30 + this.rand() * 60; } }
			return;
		}
		if (this.t < g.until && night) return;
		// Phóng từng đoạn ngắn rồi đứng im rình mồi; trời sáng thì chui lên mái hiên.
		g.run = true;
		if (!night) { g.tx = g.x; g.ty = 4.14; return; }
		const w = this.rand() * PI * 2, l = 0.15 + this.rand() * 0.6;
		g.tx = min(11.1, max(9.3, g.x + sin(w) * l)); g.ty = min(4.02, max(3.86, g.y + cos(w) * l * 0.5));
	}
	private fly(b: Bird, land: Bird["land"]): boolean {
		if (land === "ground") {
			const x = 4.7 + this.rand() * 3.9, z = 1.9 + this.rand() * 4.2;
			if (!this.nav.ok(x, z) || this.crowded(x, z, 1.7)) return false;
			b.to[0] = x; b.to[1] = 0; b.to[2] = z;
		} else if (land === "perch") {
			const p = PERCH[floor(this.rand() * PERCH.length)];
			for (const o of this.birds) if (o !== b && o.mode !== "away" && hypot(o.to[0] - p[0], o.to[1] - p[1], o.to[2] - p[2]) < 0.2) return false;
			for (let i = 0; i < 3; i++) b.to[i] = p[i];
		} else { b.to[0] = -3 - this.rand() * 2; b.to[1] = 6.5; b.to[2] = 1 + this.rand() * 4; }
		b.from[0] = b.x; b.from[1] = b.y; b.from[2] = b.z;
		b.long = max(0.55, hypot(b.to[0] - b.x, b.to[1] - b.y, b.to[2] - b.z) / 3.6);
		b.u = 0; b.mode = "fly"; b.land = land;
		return true;
	}
	private tickBird(b: Bird, dt: number) {
		const day = within(this.hour, DAY[0], DAY[1]), r = this.rand;
		b.peck = max(0, b.peck - dt / 0.28);
		if (b.mode === "fly") {
			b.u = min(1, b.u + dt / b.long);
			const u = b.u, k = u * u * (3 - 2 * u), ox = b.x, oz = b.z;
			b.x = b.from[0] + (b.to[0] - b.from[0]) * k; b.z = b.from[2] + (b.to[2] - b.from[2]) * k;
			b.y = b.from[1] + (b.to[1] - b.from[1]) * k + sin(PI * u) * min(1.1, 0.3 + b.long * 0.4);
			if (hypot(b.x - ox, b.z - oz) > 1e-4) this.face(b, atan2(b.x - ox, b.z - oz), dt, 14);
			if (u === 1) { b.mode = b.land; b.until = this.t + (b.mode === "away" ? 15 + r() * 50 : 0.4 + r()); b.long = b.mode === "perch" ? this.t + 6 + r() * 16 : this.t + 12 + r() * 20; }
			return;
		}
		if (b.mode === "away") { if (day && this.t > b.until && !this.fly(b, r() < 0.5 ? "ground" : "perch")) b.until = this.t + 1; return; }
		if (!day) { if (this.t > b.until) this.fly(b, "away"); return; }
		if (b.mode === "ground") {
			// Có ai lại gần là vụt lên.
			if (this.crowded(b.x, b.z, 1.25)) { if (!this.fly(b, "perch")) this.fly(b, "away"); return; }
			if (b.u < 1 && b.u > 0) { // đang nhảy lò cò
				const s = min(1 - b.u, dt / 0.17); b.u += s;
				this.shift(b as unknown as Body, (b.to[0] - b.from[0]) * s, (b.to[2] - b.from[2]) * s);
				b.y = 0.07 * sin(PI * b.u);
				if (b.u >= 1) { b.u = 1; b.y = 0; }
				return;
			}
			if (this.t < b.until) return;
			if (this.t > b.long) { if (!this.fly(b, r() < 0.7 ? "perch" : "away")) b.until = this.t + 1; return; }
			if (r() < 0.45) { b.peck = 1; b.until = this.t + 0.3 + r() * 0.5; return; }
			b.yaw = wrap(b.yaw + (r() - 0.5) * 1.8);
			const l = 0.1 + r() * 0.12;
			b.from[0] = b.x; b.from[2] = b.z; b.to[0] = b.x + sin(b.yaw) * l; b.to[2] = b.z + cos(b.yaw) * l; b.u = 1e-6;
			b.until = this.t + 0.17 + (r() < 0.6 ? 0.08 : 0.5 + r() * 1.4);
			return;
		}
		if (this.t < b.until) return;
		if (this.t > b.long && this.fly(b, r() < 0.65 ? "ground" : r() < 0.6 ? "perch" : "away")) return;
		b.until = this.t + 0.7 + r() * 2.2;
		if (r() < 0.5) b.yaw = (r() - 0.5) * 1.6; else b.peck = 1;
	}
	private tickBug(b: Bug, dt: number) {
		const day = within(this.hour, 7, 17.6), r = this.rand;
		if (!b.on) {
			if (!day || this.t < b.until) return;
			b.on = true; b.x.set(-1.5); b.y.set(2.5); b.z.set(2.8 + r() * 1.4); b.until = 0; b.rest = false;
		}
		if (this.t > b.until || (b.rest && this.crowded(b.x.x, b.z.x, 0.9, false))) {
			if (b.x.x < -1.4 && b.until > 0) { b.on = false; b.until = this.t + 20 + r() * 40; return; }
			b.rest = false;
			const g = r() * PI * 2;
			if (!day || r() < 0.03) { b.gx = -1.6; b.gy = 2.5; b.gz = 3.4; b.until = this.t + 5; } // ra bằng cửa sổ tây
			else if (b.dragon) { b.gx = POND.x + sin(g) * 1.7; b.gz = POND.z + cos(g) * 1.2; b.gy = 0.75 + r() * 0.8; b.until = this.t + 0.8 + r() * 2.6; }
			else if (r() < 0.22) { b.rest = true; b.gx = POND.x + sin(g) * (POND.w / 2 - 0.12); b.gz = POND.z + cos(g) * (POND.d / 2 - 0.12); b.gy = 0.5; b.until = this.t + 4 + r() * 6; }
			else { b.gx = POND.x + sin(g) * 2.2; b.gz = POND.z + cos(g) * 1.8; b.gy = 0.7 + r() * 1.2; b.until = this.t + 0.5 + r() * 1.1; }
		}
		b.gz = max(b.gz, POND.z - POND.d / 2 + 0.4); // sát mép bắc là vách nước
		// Chuồn chuồn phóng vụt rồi khựng lại treo tại chỗ; bướm trôi lửng lơ.
		const w = b.dragon ? 6.5 : b.rest ? 2.2 : 1.7, z = b.dragon ? 1 : 0.75;
		b.x.to(b.gx, w, z, dt); b.z.to(b.gz, w, z, dt); b.y.to(b.gy, w, z, dt);
		if (hypot(b.x.v, b.z.v) > 0.15) this.face(b, atan2(b.x.v, b.z.v), dt, b.dragon ? 12 : 5);
	}
}
/** Động tác gốc của khách, để kiểm tra không lạc sang việc của nhân viên. */
export const GUEST_POSES: Pose[] = ["walk", "stand", "rest", "type", "pet", "raise", "chat", "phone", "drink"];
