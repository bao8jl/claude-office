// Bộ não văn phòng: ai ở đâu, đi đâu, làm động tác gì. Không dính gì tới đồ họa nên kiểm tra tự động được.
import type { Action, Worker } from "../types.ts";
import { hash } from "../scene/palette.ts";
import { CAT_BED, DOOR, makeLayout, Seating, type Layout, type Sling, type Spot, type SpotKind } from "./layout.ts";
import { Nav, type P } from "./nav.ts";
import { Street, type Trip } from "./street.ts";

export type Pose =
	| "walk" | "stand" | "rest" | "think" | "flip" | "shelf" | "type" | "watch" | "globe" | "phone" | "raise" | "panic" | "stretch"
	| "drink" | "feed" | "bench" | "chess" | "hammock" | "lounge" | "brew" | "fill" | "sofa" | "chat" | "gaze" | "pet" | "serve" | "coax" | "aim" | "throw" | "sleep" | "nap" | "listen" | "pack" | "puzzled";
/** Món đang cầm uống: nước lọc, trà đá, trà nóng, cà phê, trà sữa, nước ngọt lon. */
export type Drink = "water" | "icetea" | "tea" | "coffee" | "milktea" | "soda";
export type Role = "worker" | "intern";
type Mode = "walk" | "sitting" | "at" | "rising";

interface Plan { spot: string; pose: Pose; until: number }

export interface Actor {
	id: string; role: Role; parent: string;
	x: number; z: number; y: number; yaw: number;
	pose: Pose; mode: Mode;
	/** Hành động đang diễn; giữ tối thiểu HOLD giây để mắt theo kịp. */
	shown: Action | "done" | "leave"; shownAt: number; next: Action | "leave";
	spot: Spot | null; path: P[]; leaving: boolean; gone: boolean; carry: boolean;
	/** Còn bao nhiêu giây quay ra chào sau khi nhận tin của sếp. */
	greet: number;
	drink: Drink | null;
	/** Người đáng nhìn lúc này: bạn đang nói chuyện, người vừa đi ngang. */
	watch: P | null; watchAt: number;
	idleAt: number; plan: Plan | null;
	/** Thú vui vừa chơi, để lần sau đổi món. */
	fun: string;
	/** Con vật đang chơi cùng. */
	pet: Pet | null;
	/** Đang trên võng: hình tấm vải lúc này, để thân nằm khớp. */
	sling: Sling | null;
	stuck: number; tries: number; ghost: number; best: number; moved: number; slide: number; edge: P; born: number;
	/** Đang ở ngoài phố: đi làm hay đi về. Khi ấy không thuộc về phòng nữa. */
	trip: Trip | null;
	/** Ô bàn vừa trả lúc ra cửa, để gọi lại thì về đúng chỗ. */
	cell: number | undefined;
}
/** Con vật chơi được với nhân viên. Mèo do sim tự ghi; chó, rùa do phần khách ghi `x, z, ready, cue, aim`, còn lại sim ghi. */
export interface Pet {
	id: string; kind: "cat" | "dog" | "turtle"; x: number; z: number;
	/** Đang rảnh và người tới gần được. Có `petter` rồi thì đợi tại chỗ. */
	ready: boolean;
	petter: string | null; game: "pet" | "feed" | "fetch" | null;
	/** Người ấy đã tới bên và bắt đầu chơi, từ lúc `since` (sim.t). */
	on: boolean; since: number;
	/** Ném bóng: lúc (sim.t) bóng rời tay phải, 0 là chưa ném; `aim` là chỗ bóng sẽ rơi, để người quay mặt về đó. */
	cue: number; aim: P | null;
	/** Lúc (sim.t) sếp gọi lần cuối; 0 là chưa. */
	called: number;
	/** Ai đã chơi với nó mấy lần, để nó quấn người quen. */
	fond: Record<string, number>;
}
export interface Cat extends Pet {
	yaw: number; pose: "walk" | "sit" | "sleep" | "groom" | "stretch" | "eat" | "purr"; path: P[]; until: number;
	/** Đang đi làm gì: ra chỗ sếp gọi, tới với người quen. */
	goal: "" | "boss" | "friend"; look: P | null;
}
export type SimEvent = { kind: "wait" | "done" | "error" | "brew" | "door" | "purr"; id: string };

export const HOLD = 2, GREET = 2.2, SPEED = 2.1, NAP_AFTER = 480, MAX_INTERNS = 12;
/** Đi làm thì rảo bước cho sếp khỏi chờ, ra về thì thong thả. */
const HURRY = 3.3, STROLL = 2.2;
/** Ghế bàn quay ra đón người từ bên phải; người xoay cùng ghế khi ngồi vào và khi đứng lên. */
export const CHAIR_SIDE = 1.15;
/** Thực tập sinh bằng 80% nhân viên, cả người cùng một tỷ lệ. */
export const SMALL = 0.8;
/** Ghế bàn của thực tập sinh: nâng cao và kéo sát bàn để tay với tới bàn phím. */
export const KID = { up: 0.05, near: 0.06 };
const FINISH = 3.6;
/** Hướng từ phòng nhìn về camera (xem view.ts). */
const CAMERA = Math.PI / 4;
/** Động tác chậm: vẽ thưa hơn vẫn mượt, đỡ tốn máy. */
const CALM = new Set<Pose>(["sleep", "nap", "rest", "gaze", "sofa", "drink", "watch", "think", "flip", "shelf", "globe", "brew", "fill", "puzzled", "chat", "pet", "serve", "coax", "listen", "stand", "feed", "bench", "chess", "hammock", "lounge"]);

/** Chỗ mèo ra ngồi khi sếp gọi. */
const MIDDLE = { x: 11.4, z: 7 };
const SIPS = new Set<Pose>(["drink", "brew", "fill"]);

const turn = (a: number, b: number, k: number) => {
	let d = (b - a) % (Math.PI * 2);
	if (d > Math.PI) d -= Math.PI * 2;
	if (d < -Math.PI) d += Math.PI * 2;
	// Luôn trả về trong một vòng: để góc cộng dồn nhiều vòng thì ai đọc nó cũng quay theo mấy vòng thừa.
	const out = a + d * k;
	return Math.abs(out) > Math.PI ? out - Math.sign(out) * Math.PI * 2 : out;
};
/** Gu riêng của mỗi người, 0..1, cố định theo mã. */
const taste = (id: string, what: string) => (hash(id + what) % 1000) / 1000;

export const newPet = (id: string, kind: Pet["kind"], o: Partial<Pet> = {}): Pet => ({ id, kind, x: 0, z: 0, ready: false, petter: null, game: null, on: false, since: 0, cue: 0, aim: null, called: 0, fond: {}, ...o });
export const newCat = (o: Partial<Cat> = {}): Cat => ({ ...newPet("cat", "cat"), x: CAT_BED.x, z: CAT_BED.z, yaw: 2, pose: "sleep", path: [], until: 6, goal: "", look: null, ...o });
/** Bát ăn của chó. */
export const DOG_BOWL: P = { x: 21.55, z: 5.85 };
const APART = { cat: 0.8, dog: 0.75, turtle: 0.75 }, PLAY = { pet: 13, feed: 15, fetch: 30 };
const GAMES: Record<Pet["kind"], NonNullable<Pet["game"]>[]> = { cat: ["pet", "pet", "feed"], dog: ["pet", "feed", "fetch", "fetch"], turtle: ["pet", "feed"] };

/** Một người đứng yên chưa có việc; dùng cho nhân viên và cho cả khách. */
export const newActor = (id: string, o: Partial<Actor> = {}): Actor => ({
	id, role: "worker", parent: id, x: 0, z: 0, y: 0, yaw: 0, pose: "stand", mode: "at", shown: "idle", shownAt: 0, next: "idle", spot: null, path: [], leaving: false, gone: false, carry: false,
	greet: 0, drink: null, watch: null, watchAt: 0, idleAt: 0, plan: null, fun: "", pet: null, sling: null, stuck: 0, tries: 0, ghost: 0, best: Infinity, moved: 0, slide: 0, edge: { x: 0, z: 0 }, born: 0, trip: null, cell: undefined, ...o,
});

export class Sim {
	t = 0;
	seats = new Seating();
	layout: Layout = makeLayout(1);
	nav = new Nav(this.layout);
	street = new Street();
	actors = new Map<string, Actor>();
	cat = newCat();
	pets = new Map<string, Pet>([["cat", this.cat]]);
	events: SimEvent[] = [];
	/** Khách đang ở trong nhà: nhân viên né và ngó theo. Phần khách tự điền. */
	visitors: Actor[] = [];
	/** Tăng mỗi lần mặt bằng hay khu dự án đổi, để phần vẽ dựng lại phòng. */
	version = 0;
	/** Có khách đang ở sát cửa: phần khách ghi, phần phòng đọc để mở cửa. */
	doorway = false;
	/** Hình tấm võng lúc này; vải và người nằm đọc chung. */
	sling: Sling = { along: 0, across: 0, leg: 0 };
	/** Bớt chuyển động: người rảnh ngồi tại bàn, không có khách ghé. */
	quiet = false;
	rand: () => number;
	/** Giờ trong ngày (0..24), chỉ để chọn đồ uống; null là không biết. */
	private hour: number | null = null;
	private first = true;
	/** Dùng lại mỗi bước để khỏi cấp phát. */
	private list: Actor[] = [];
	private wish: { spot: Spot | null; pose: Pose } = { spot: null, pose: "stand" };

	constructor(rand: () => number = Math.random) { this.rand = rand; }

	private relayout() {
		if (this.layout.rows !== this.seats.rows) {
			this.layout = makeLayout(this.seats.rows);
			this.nav = new Nav(this.layout);
			this.street.fit(this.layout.depth);
			for (const a of this.actors.values()) if (a.spot) a.spot = this.layout.spots.get(a.spot.id) ?? null;
		}
		this.version++;
	}

	private spawn(id: string, role: Role, parent: string): Actor {
		const a = newActor(id, { role, parent, shownAt: this.t, idleAt: this.t, born: this.t });
		this.actors.set(id, a);
		if (!this.first) { a.mode = a.pose = "walk"; a.trip = this.street.come(a, HURRY); }
		return a;
	}
	/** Bước qua cửa ra phố: trả bàn trả ghế ngay, phòng khỏi chờ họ đi hết phố. */
	private exit(a: Actor) {
		this.vacate(a);
		a.drink = a.watch = null;
		a.trip = this.street.leave(a, STROLL, hash(a.id) % 3 > 0);
	}
	private vacate(a: Actor) {
		const cell = this.seats.of(a.id);
		if (cell === undefined) return;
		a.cell = cell;
		this.seats.leave(a.id);
		this.version++;
	}
	/** Một nhịp ngoài phố. Đổi ý giữa đường thì quay đầu. */
	private outside(a: Actor, t: Trip, dt: number) {
		if (a.leaving !== t.out) { this.street.turn(t); t.top = t.out ? STROLL : HURRY; if (t.out) this.vacate(a); }
		a.pose = "walk";
		if (!this.street.walk(t, dt)) return;
		this.street.end(t);
		a.trip = null;
		if (t.out) { a.gone = true; return; }
		a.path = [];
		this.events.push({ kind: "door", id: a.id });
		// Người quen tới thì mèo ra cửa đón.
		if (this.cat.fond[a.id] && !this.cat.petter && this.cat.goal !== "boss") { this.cat.pose = "sit"; this.send("friend", { x: 1.7, z: DOOR.z + 1.1 }); }
	}
	/** Có nhân viên nào đang ở trong phòng không; người ngoài phố không tính. */
	get staffed(): boolean {
		for (const a of this.actors.values()) if (!a.trip) return true;
		return false;
	}

	private place(a: Actor, spot: Spot) {
		Object.assign(a, { x: spot.x, z: spot.z, yaw: spot.yaw, y: spot.seat ?? 0, spot, mode: "at", slide: 1 });
	}

	/** Nhận tình hình thật. Lần đầu: ai đang có sẵn thì ngồi luôn ở bàn. */
	update(workers: Worker[], nowMs: number, hour: number | null = null) {
		this.hour = hour;
		const ids = new Set<string>();
		for (const w of [...workers].sort((a, b) => (this.first ? a.project.localeCompare(b.project) : 0))) {
			const a = this.staff(w.id, "worker", w.id, w.project, w.action);
			ids.add(w.id);
			if (w.action === "idle" && w.idleSince > 0) a.idleAt = this.t - Math.max(0, nowMs - w.idleSince) / 1000;
			for (const i of w.interns.slice(0, MAX_INTERNS)) {
				ids.add(i.id);
				this.staff(i.id, "intern", w.id, w.project, i.action);
			}
		}
		for (const a of this.actors.values()) {
			if (ids.has(a.id) || a.leaving) continue;
			a.next = "leave";
			// Thực tập sinh đang ngồi ở bàn thì được vui một nhịp rồi mới về (xem tick).
			if (a.role === "intern" && a.mode === "at" && a.spot?.kind === "desk") continue;
			a.leaving = true;
			a.plan = null;
		}
		this.first = false;
	}

	/** Có mặt, có bàn riêng và biết việc đang làm; thực tập sinh ngồi cùng khu với người giao việc. */
	private staff(id: string, role: Role, parent: string, project: string, action: Action): Actor {
		const old = this.actors.get(id);
		if (this.seats.of(id) === undefined) {
			this.seats.take(id, project, old?.cell);
			this.relayout();
		}
		const a = old ?? this.spawn(id, role, parent);
		a.leaving = false;
		a.next = action;
		if (!old && this.first) {
			this.place(a, this.layout.spots.get(`desk${this.seats.of(id)}`)!);
			a.shown = action; a.shownAt = this.t - HOLD;
		}
		return a;
	}

	/** Đang chơi dở thì thôi, về bàn ngồi. */
	hush(on: boolean) {
		if (on && !this.quiet) for (const a of this.actors.values()) a.plan = a.pet = null;
		this.quiet = on;
	}

	/** Sếp gọi con vật: mèo tự ra giữa phòng, chó và rùa do phần khách lo. */
	call(id: string) {
		const p = this.pets.get(id);
		if (p) p.called = this.t;
	}

	/** Tin của sếp vừa tới tay người này. */
	hear(id: string) {
		const a = this.actors.get(id);
		if (a && !a.leaving && !a.trip) a.greet = GREET;
	}

	private holder(id: string, but?: Actor): Actor | undefined {
		for (const a of this.actors.values()) if (a !== but && (a.spot?.id === id || a.plan?.spot === id)) return a;
	}
	private freeSpot(kind: SpotKind, a: Actor, ok: (s: Spot) => boolean = () => true): Spot | null {
		const list = [...this.layout.spots.values()].filter(s => s.kind === kind && ok(s) && !this.holder(s.id, a));
		// Tra sách thì ra kệ gần nhất, không băng qua cả phòng.
		if (kind === "shelf") return list.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0] ?? null;
		return list.length ? list[Math.floor(this.rand() * list.length)] : null;
	}

	/** Chọn đồ uống theo gu riêng; khuya thì ít cà phê, trưa nắng thì trà đá, trà sữa. */
	private thirst(a: Actor): Plan | null {
		const h = this.hour, late = h !== null && (h >= 19 || h < 5), hot = h !== null && h >= 11 && h < 16;
		const like = (what: string) => 0.25 + 2 * taste(a.id, what) ** 2;
		const menu: [Drink, SpotKind, Pose, number, number][] = [
			["coffee", "coffee", "brew", 9, like("coffee") * (late ? 0.12 : h !== null && h < 11 ? 1.8 : 1.2)], ["tea", "tea", "brew", 7, like("tea") * (late ? 1.5 : 0.8)],
			["icetea", "tea", "brew", 6, like("icetea") * (hot ? 1.6 : 0.8)], ["water", "water", "fill", 5, like("water") * (late ? 1.4 : 0.9)],
			["milktea", "fridge", "fill", 4, like("milktea") * (hot ? 1.2 : 0.5)], ["soda", "fridge", "fill", 4, like("soda") * 0.6],
		];
		let left = this.rand() * menu.reduce((n, m) => n + m[4], 0);
		const [drink, kind, pose, s] = menu.find(m => (left -= m[4]) < 0) ?? menu[3], spot = this.freeSpot(kind, a);
		if (!spot) return null;
		a.drink = drink;
		return { spot: spot.id, pose, until: this.stay(s) };
	}
	private stay = (s: number) => this.t + s * 1.5 + this.rand() * s * 1.5;
	/** Việc cần hai người: ghép vào người đang chờ, không thì rủ một người rảnh khác. */
	private together(a: Actor, kind: "chat" | "chess", s: number): Plan | null {
		const half = this.freeSpot(kind, a, o => !!this.holder(o.pair!, a)), until = this.stay(s);
		if (half) return { spot: half.id, pose: kind, until };
		const spot = this.freeSpot(kind, a, o => !this.holder(o.pair!, a));
		const busy = (p: Plan | null) => p !== null && (p.spot.startsWith("pet:") || ["chat", "chess", "brew", "fill", "drink", "hammock", "lounge"].includes(p.pose));
		const mates = this.list.filter(o => o !== a && o.role === "worker" && o.shown === "idle" && !o.leaving && !o.trip && !busy(o.plan) && this.t - o.idleAt < NAP_AFTER);
		if (!spot || !mates.length) return null;
		mates[Math.floor(this.rand() * mates.length)].plan = { spot: spot.pair!, pose: kind, until };
		return { spot: spot.id, pose: kind, until };
	}
	/** Ghế băng chỉ có một đầu vào: người trước ngồi trong, người sau ngồi ngoài và về trước, để không ai chen qua mặt ai. */
	private bench(a: Actor): Plan | null {
		const mate = this.holder("bench0", a), until = Math.min(this.stay(18), (mate?.plan?.until ?? Infinity) - 4);
		if (this.holder("bench1", a) || this.visitors.some(g => g.spot?.kind === "bench") || (mate && (mate.mode !== "at" || until < this.t + 10))) return null;
		return { spot: mate ? "bench1" : "bench0", pose: "bench", until };
	}
	/** Người rảnh tự chọn việc cho vui: mỗi thú vui một phần trọng số, không lặp lại món vừa chơi. */
	private leisure(a: Actor, desk: Spot): Plan {
		if (this.t - a.idleAt > NAP_AFTER) {
			const nap = this.rand() < 0.4 ? this.freeSpot("nap", a) ?? this.freeSpot("hammock", a) : null;
			return nap ? { spot: nap.id, pose: nap.kind === "hammock" ? "hammock" : "nap", until: this.stay(400) } : { spot: desk.id, pose: "sleep", until: this.stay(400) };
		}
		if (this.quiet) return { spot: desk.id, pose: "rest", until: this.stay(9) };
		const pick = (kind: SpotKind, pose: Pose, s: number) => () => {
			const spot = this.freeSpot(kind, a);
			return spot && { spot: spot.id, pose, until: this.stay(s) };
		};
		const fun: [string, number, () => Plan | null][] = [
			["drink", 3, () => this.thirst(a)], ["chat", 2, () => this.together(a, "chat", 14)], ["chess", 1.6, () => this.together(a, "chess", 45)],
			["pet", 2, () => this.playWith(a)],
			["feed", 1.3, pick("feed", "feed", 14)], ["bench", 1.2, () => this.bench(a)], ["hammock", 1.2, pick("hammock", this.rand() < 0.5 ? "hammock" : "lounge", 32)],
			["sofa", 1.2, pick("sofa", "sofa", 18)], ["window", 0.8, pick("window", "gaze", 9)], ["desk", 0.8, () => ({ spot: desk.id, pose: "rest", until: this.stay(9) })],
		];
		while (fun.length) {
			let left = this.rand() * fun.reduce((n, f) => n + f[1], 0);
			const [name, , go] = fun.splice(Math.max(0, fun.findIndex(f => (left -= f[1]) < 0)), 1)[0], plan = name === a.fun ? null : go();
			if (plan) { a.fun = name; return plan; }
		}
		return { spot: desk.id, pose: "rest", until: this.stay(9) };
	}

	/** Tấm võng lún theo người: ngồi ghé vào thì xoè ngang, xoay chân lên thì ôm dọc thân. */
	private tickSling(list: Actor[], dt: number) {
		const s = this.sling, k = 1 - Math.exp(-4 * dt);
		let on = 0, lie = 0, leg = 0;
		for (const a of list) {
			a.sling = a.spot?.kind === "hammock" && a.mode !== "walk" ? s : null;
			if (!a.sling) continue;
			on = a.slide * a.slide * (3 - 2 * a.slide); lie = a.mode === "at" && a.pose === "hammock" ? 1 : 0;
			leg = lie && Math.sin(this.t * 0.21 + taste(a.id, "leg") * 6) > 0.25 ? 1 : 0;
		}
		s.along += (lie - s.along) * k; s.leg += (leg - s.leg) * k;
		s.across = Math.min(on, 1) * (1 - s.along) + (on ? 0 : s.across * (1 - k));
	}

	private playWith(a: Actor): Plan | null {
		const free = [...this.pets.values()].filter(p => p.ready && !p.petter);
		if (!free.length) return null;
		const p = free[Math.floor(this.rand() * free.length)], games = GAMES[p.kind];
		p.petter = a.id; p.game = games[Math.floor(this.rand() * games.length)]; p.since = this.t;
		a.pet = p;
		return { spot: `pet:${p.id}`, pose: "pet", until: this.t + 40 };
	}
	/** Ai đang chơi với con nào, tới chặng nào; người bỏ đi thì con vật được tự do. */
	private tickPets() {
		for (const p of this.pets.values()) {
			if (!p.petter) continue;
			const a = this.actors.get(p.petter);
			if (!a || a.pet !== p || a.leaving || a.plan?.spot !== `pet:${p.id}`) {
				if (p.on) p.fond[p.petter] = (p.fond[p.petter] ?? 0) + 1;
				if (a?.pet === p) a.pet = null;
				p.petter = p.game = p.aim = null; p.on = false; p.cue = 0; p.since = this.t;
			} else if (a.mode === "at" && a.spot?.id.startsWith("pet:")) {
				if (!p.on) { p.on = true; p.since = this.t; a.plan!.until = this.t + PLAY[p.game!]; }
				if (p.game === "fetch") { const to = p.aim ?? p; a.spot.yaw = Math.atan2(to.x - a.x, to.z - a.z); }
			}
		}
	}

	private to(spot: Spot | null, pose: Pose) { this.wish.spot = spot; this.wish.pose = pose; return this.wish; }
	/** Trạng thái đang diễn thành chỗ và động tác. */
	private want(a: Actor): { spot: Spot | null; pose: Pose } {
		const at = (id: string) => this.layout.spots.get(id) ?? null;
		if (a.leaving) return this.to(null, "stand");
		const cell = this.seats.of(a.id) ?? 0, desk = at(`desk${cell}`)!;
		switch (a.shown) {
			case "wait": return this.to(at(`stand${cell}`), "raise");
			case "think": return this.to(desk, "think");
			case "read": {
				const s = this.t - a.shownAt > 9 ? (a.spot?.kind === "shelf" ? a.spot : this.freeSpot("shelf", a)) : null;
				return s ? this.to(s, "shelf") : this.to(desk, "flip");
			}
			case "write": return this.to(desk, "type");
			case "command": return this.to(desk, "watch");
			case "web": return this.to(desk, "globe");
			case "delegate": return this.to(desk, "phone");
			case "error": return this.to(desk, "panic");
			case "done": return this.to(desk, "stretch");
			case "unknown": return this.to(desk, "puzzled");
		}
		if (!a.plan || this.t > a.plan.until) {
			a.pet = null;
			if (a.plan?.pose === "drink") a.drink = null;
			// Lấy đồ uống xong thì mang về bàn ngồi nhấp.
			if (a.plan && (a.plan.pose === "brew" || a.plan.pose === "fill")) a.plan = { spot: desk.id, pose: "drink", until: this.t + 22 + this.rand() * 16 };
			else a.plan = this.leisure(a, desk);
		}
		if (a.pet) {
			const p = a.pet, thrown = this.t - p.cue;
			if (!p.on && !p.ready) a.plan.until = 0; // con vật bỏ đi trước khi mình tới
			return this.to(this.beside(a, p), p.game === "feed" ? "serve" : p.game !== "fetch" ? "pet" : !p.cue || thrown > 1.1 ? "coax" : thrown < 0 ? "aim" : "throw");
		}
		const spot = at(a.plan.spot);
		// Bạn chơi bị gọi đi làm: ngồi nán lại một chút rồi cũng thôi.
		if (spot?.pair && !this.holder(spot.pair, a)) a.plan.until = Math.min(a.plan.until, this.t + 8);
		return spot ? this.to(spot, a.plan.pose) : this.to(desk, "rest");
	}

	private beside(a: Actor, c: Pet): Spot {
		const at: P = c.kind === "dog" && c.game === "feed" ? DOG_BOWL : c, name = `pet:${c.id}`;
		const far = c.game === "fetch" ? 1.5 : at === c ? APART[c.kind] * (a.role === "intern" ? 0.85 : 1) : 0.89;
		if (a.spot?.id.startsWith(name) && (c.on || Math.abs(Math.hypot(at.x - a.spot.x, at.z - a.spot.z) - far) < 0.25)) return a.spot;
		let best: P | null = null, bd = Infinity;
		for (let i = 0; i < 16; i++) {
			const g = (i / 16) * Math.PI * 2, p = { x: at.x + Math.cos(g) * far, z: at.z + Math.sin(g) * far };
			const d = Math.hypot(p.x - a.x, p.z - a.z);
			if (this.nav.ok(p.x, p.z) && d < bd) { bd = d; best = p; }
		}
		if (!best) { a.plan!.until = 0; best = a; }
		return { id: `${name}:${best.x.toFixed(2)},${best.z.toFixed(2)}`, kind: "stand", x: best.x, z: best.z, yaw: Math.atan2(at.x - best.x, at.z - best.z) };
	}

	/** Người này có chắn lối đi không: ngồi ở bàn hay sofa thì đã có đồ đạc chắn, còn ghế đôn, ghế băng thì cái đầu chìa ra ngoài. */
	private inWay(o: Actor) { return !o.trip && (o.y < 0.1 || o.mode === "rising" || o.spot?.kind === "chess" || o.spot?.kind === "bench"); }
	private route(a: Actor, to: P, straight = true) {
		const crowd: P[] = [];
		for (const o of this.actors.values()) if (o !== a && o.mode !== "walk" && this.inWay(o)) crowd.push(o);
		for (const p of this.pets.values()) if (p.ready && p !== a.pet) crowd.push(p);
		for (const g of this.visitors) if (g.mode !== "walk" && g.y < 0.1) crowd.push(g);
		a.path = this.nav.path(a, to, crowd, straight) ?? [];
		a.best = Infinity; a.stuck = 0;
	}

	private go(a: Actor, spot: Spot | null) {
		a.spot = spot;
		a.mode = "walk";
		// Ra cửa thì nép phải, chừa lối cho người đang vào.
		this.route(a, spot ? spot.from ?? spot : { x: -1.3, z: DOOR.z - 0.3 });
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
		const speed = SPEED * (a.role === "intern" ? 0.85 : 1) * Math.min(1, a.path.length > 1 ? 1 : 0.35 + d);
		a.ghost -= dt;
		if (a.ghost <= 0) for (const crowd of [this.list, this.visitors]) for (const o of crowd) {
			if (o === a || !this.inWay(o)) continue;
			// Đang cúi thì cái đầu chìa ra trước bàn chân.
			const lean = o.mode === "at" && (o.pose === "pet" || o.pose === "serve") ? 0.35 : 0, ox = o.x + Math.sin(o.yaw) * lean - a.x, oz = o.z + Math.cos(o.yaw) * lean - a.z, od = Math.hypot(ox, oz);
			if (od > 1.3 || od < 1e-4 || ox * vx + oz * vz < 0) continue;
			// Ai cũng né sang phải nên hai người gặp nhau tự lách qua được; người đứng yên thì lách về phía không có họ.
			const k = (1.3 - od) * 1.6, side = o.mode !== "walk" && ox * -dz + oz * dx > 0 ? -k : k;
			vx += -vz * side - (ox / od) * k * 0.5; vz += dx / d * side - (oz / od) * k * 0.5;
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
			const near = (x: number, z: number) => (o: Actor) => {
				if (o === a || o.y > 0.1 || o.trip) return false;
				const was = Math.hypot(o.x - a.x, o.z - a.z), now = Math.hypot(o.x - x, o.z - z);
				return now < (Math.min(a.x, o.x) < 0.6 ? 0.46 : 0.62) && now < was; // cửa ra vào hẹp nên đứng sát hơn được
			}, tight = (x: number, z: number) => this.list.some(near(x, z)) || this.visitors.some(near(x, z));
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
		const list = this.list;
		list.length = 0;
		for (const a of this.actors.values()) list.push(a);
		for (const a of list) {
			const held = this.t - a.shownAt;
			if (a.next !== a.shown) {
				const urgent = a.next === "wait" || a.next === "leave";
				const min = a.shown === "done" ? FINISH : urgent ? (a.greet > 0 ? 0 : 0.4) : HOLD;
				if (held >= min && (a.greet <= 0 || urgent)) {
					const finished = a.next === "idle" && a.shown !== "idle" && a.shown !== "done" && a.shown !== "unknown" && a.role === "worker";
					// Thực tập sinh xong việc: vui tại bàn rồi mới về.
					const cheer = a.next === "leave" && a.role === "intern" && !a.leaving && a.shown !== "done";
					const to = finished || cheer ? "done" : a.next;
					if (to === "leave") a.leaving = true;
					if (to === "wait" || to === "error" || to === "done") this.events.push({ kind: to, id: a.id });
					a.shown = to; a.shownAt = this.t; a.plan = a.pet = null; a.greet = 0;
				}
			}
			if (a.trip) this.outside(a, a.trip, dt); else this.act(a, dt);
			if (this.t > a.watchAt) this.notice(a);
		}
		this.apart(list);
		for (const a of list) if (a.gone) this.actors.delete(a.id);
		// Chỉ thu phòng khi không ai còn ở dãy sắp dỡ.
		const used = Math.max(0, ...[...this.seats.cells.keys()].map(c => Math.floor(c / 5)));
		if (used + 1 < this.seats.rows) {
			const edge = makeLayout(used + 1).depth - 0.6;
			if (list.every(a => a.gone || a.trip || a.z < edge) && this.cat.z < edge) { this.seats.shrink(); this.relayout(); for (const a of this.actors.values()) if (a.mode === "walk" && !a.trip) this.go(a, a.spot); this.cat.path = []; }
		}
		this.tickSling(list, dt);
		this.tickPets();
		this.tickCat(dt);
	}

	/** Ngước nhìn: bạn đang nói chuyện thì nhìn suốt, còn lại thỉnh thoảng nhìn theo người đi ngang trước mặt. */
	private notice(a: Actor) {
		a.watchAt = this.t + 0.8 + this.rand() * 1.8;
		if (a.trip) { a.watch = null; return; }
		const mate = a.mode === "at" && a.spot?.pair ? this.holder(a.spot.pair, a) : undefined;
		if (mate ?? a.pet) { a.watch = mate ?? a.pet; return; }
		const had = a.watch;
		a.watch = null;
		if (had && this.rand() < 0.6) return;
		let near = 3.6;
		const see = (o: P) => {
			const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz);
			if (d < near && d > 0.3 && (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d > -0.35) { near = d; a.watch = o; }
		};
		for (const o of this.list) if (o !== a && !o.trip && (o.mode === "walk" || o.greet > 0 || o.pose === "raise")) see(o);
		for (const o of this.visitors) see(o);
		if (!a.watch && this.rand() < 0.25 && this.cat.pose === "walk") see(this.cat);
	}

	private act(a: Actor, dt: number) {
		if (a.mode === "rising") {
			a.slide = Math.max(0, a.slide - dt / 0.55);
			this.seatPos(a, dt);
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
		// Vừa dọn đồ ra về mà được gọi lại: ôm thùng về tới chỗ rồi mới cất.
		if (a.carry && !a.leaving && a.mode !== "walk") a.carry = false;
		// Cất ly: về tới bàn làm việc khác, hay đi đâu không uống nữa.
		if (a.drink && (a.leaving || (a.mode === "at" && a.spot?.id === want.spot?.id && !SIPS.has(want.pose)))) a.drink = null;
		if (a.leaving && a.role === "worker" && a.spot?.kind === "desk" && a.mode === "at") {
			// Dọn đồ một chút rồi mới đứng lên.
			a.pose = "pack";
			if (this.t - a.shownAt < 1.8 || a.shown !== "leave") return;
			a.carry = true;
		}
		const same = a.spot && want.spot && a.spot.id === want.spot.id;
		if (a.mode === "at" && !same) {
			// Đang nằm dọc võng thì xoay chân xuống ngồi ghé mép đã, rồi mới đứng dậy.
			if (a.sling && a.spot?.kind === "hammock" && this.sling.along > 0.06) { a.pose = "lounge"; a.yaw = turn(a.yaw, 0, 1 - Math.exp(-4 * dt)); return; }
			if (a.spot?.seat !== undefined) { a.mode = "rising"; a.slide = 1; a.edge = a.spot.from ?? a.spot; a.pose = "stand"; return; }
			this.go(a, want.spot);
		} else if (a.mode === "walk" && !same && (a.spot || want.spot)) this.go(a, want.spot);
		if (a.mode === "sitting") {
			const sling = a.spot?.kind === "hammock";
			a.slide = Math.min(1, a.slide + dt / (sling ? 1 : 0.6));
			this.seatPos(a, dt);
			a.pose = sling ? "lounge" : "rest";
			if (a.slide === 1) a.mode = "at";
			return;
		}
		if (a.mode === "walk") {
			a.pose = "walk";
			if (a.path.length) { this.walk(a, dt); return; }
			if (!a.spot) {
				if (a.leaving) this.exit(a);
				else { a.mode = "at"; a.pose = "stand"; }
				return;
			}
			const goal = a.spot.from ?? a.spot;
			if (Math.hypot(goal.x - a.x, goal.z - a.z) > 0.5) { this.route(a, goal); if (a.path.length) return; }
			if (a.spot.seat !== undefined) { a.mode = "sitting"; a.slide = 0; a.edge = { x: a.x, z: a.z }; } else a.mode = "at";
			return;
		}
		if (a.spot) {
			const lounge = want.pose === "lounge";
			a.yaw = turn(a.yaw, lounge ? 0 : a.spot.yaw, 1 - Math.exp(-(a.sling ? 3.5 : 7) * dt));
			if (want.pose !== a.pose && a.spot.kind === "coffee") this.events.push({ kind: "brew", id: a.id });
			if (want.pose !== a.pose && want.pose === "pet" && a.pet?.kind === "cat") this.events.push({ kind: "purr", id: a.id });
			a.pose = want.pose;
		}
	}

	private seatPos(a: Actor, dt: number) {
		const s = a.spot!, f = a.edge, k = a.slide * a.slide * (3 - 2 * a.slide);
		a.x = f.x + (s.x - f.x) * k; a.z = f.z + (s.z - f.z) * k;
		a.y = (s.seat ?? 0) * k;
		// Lên hay xuống võng thì ngồi ghé ngang mép võng trước, nằm rồi mới xoay dọc.
		a.yaw = turn(a.yaw, s.kind === "hammock" ? 0 : s.kind === "desk" ? CHAIR_SIDE * (1 - k) : s.yaw, 1 - Math.exp(-6 * dt));
	}

	/** Không ai chồng lên ai, kể cả khách: đẩy nhẹ người đang đi ra khi quá sát. */
	private apart(list: Actor[]) {
		const n = list.length, all = n + this.visitors.length;
		for (let i = 0; i < n; i++) for (let j = i + 1; j < all; j++) {
			const a = list[i], b = j < n ? list[j] : this.visitors[j - n];
			if (a.y > 0.1 || b.y > 0.1 || a.trip || b.trip) continue;
			const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
			const far = Math.min(a.x, b.x) < 0.6 ? 0.5 : 0.84;
			if (d >= far) continue;
			const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0, push = Math.min(0.04, (far - d) / 3);
			const move = (p: Actor, k: number) => { if (p.mode === "walk" && this.nav.ok(p.x + ux * k, p.z + uz * k)) { p.x += ux * k; p.z += uz * k; } };
			move(a, -push * 1.2); move(b, push);
		}
	}

	private heed = 0; private peek = 0;
	/** Chó đang ở đâu thì mèo đi vòng và không ngồi sát. */
	private dog(): P[] { const d = this.pets.get("dog"); return d ? [d] : []; }
	private send(goal: Cat["goal"], to: P) { this.cat.goal = goal; this.cat.path = this.nav.path(this.cat, to, this.dog()) ?? []; }
	/** Chỗ trống quanh `o` cho mèo ngồi, không chắn chỗ người ta cần đứng. */
	private nook(o: P, near: number, far: number): P | null {
		for (let i = 0; i < 20; i++) {
			const g = this.rand() * Math.PI * 2, d = near + this.rand() * (far - near), x = o.x + Math.cos(g) * d, z = o.z + Math.sin(g) * d;
			if (x < 0.8 || !this.nav.ok(x, z)) continue;
			let clear = this.dog().every(p => Math.hypot(p.x - x, p.z - z) > 1.2);
			for (const s of this.layout.spots.values()) if (Math.hypot((s.from ?? s).x - x, (s.from ?? s).z - z) < 0.8) { clear = false; break; }
			if (clear) return { x, z };
		}
		return null;
	}
	private tickCat(dt: number) {
		const c = this.cat, empty = !this.staffed, near = Math.hypot(c.x - CAT_BED.x, c.z - CAT_BED.z);
		const face = (g: number, k: number) => { c.yaw = turn(c.yaw, g, 1 - Math.exp(-k * dt)); };
		if (c.called > this.heed) { // sếp gọi: đang ngủ thì vươn vai, rồi chạy ra giữa phòng ngồi nhìn lên
			this.heed = c.called; c.path = []; c.goal = "boss";
			c.until = this.t + (c.pose === "sleep" ? 1.3 : 0.35); c.pose = c.pose === "sleep" ? "stretch" : "sit";
		}
		c.ready = !c.path.length && c.goal !== "boss" && c.pose !== "stretch";
		if (c.petter && c.goal !== "boss") {
			const a = this.actors.get(c.petter)!, dx = a.x - c.x, dz = a.z - c.z;
			c.look = a; c.goal = ""; c.ready = true;
			if (c.on) { c.pose = c.game === "pet" ? "purr" : this.t - c.since > 1.6 ? "eat" : "sit"; face(Math.atan2(dx, dz), 5); c.until = this.t + 4 + this.rand() * 6; }
			else if (c.pose !== "sleep" && Math.hypot(dx, dz) < 2.4) { c.pose = "sit"; face(Math.atan2(dx, dz), 4); }
			return;
		}
		if (c.path.length) {
			const n = c.path[0], dx = n.x - c.x, dz = n.z - c.z, d = Math.hypot(dx, dz);
			if (d < 0.08) {
				c.path.shift();
				if (!c.path.length) { c.pose = near < 1.2 ? "sleep" : "sit"; c.until = this.t + (c.goal === "boss" ? 9 : 14 + this.rand() * 26); }
				return;
			}
			const blocked = this.list.some(a => a.y < 0.1 && Math.hypot(a.x - c.x, a.z - c.z) < 0.5 && (a.x - c.x) * dx + (a.z - c.z) * dz > 0);
			if (blocked && this.rand() > dt * 0.8) { c.pose = "sit"; return; }
			c.pose = "walk";
			const s = Math.min(d, (c.goal === "boss" ? 2.2 : c.goal === "friend" ? 1.5 : 1.1) * dt);
			c.x += (dx / d) * s; c.z += (dz / d) * s;
			face(Math.atan2(dx, dz), 8);
			return;
		}
		if (c.goal === "boss" && c.pose === "sit") face(CAMERA, 5);
		if (this.t > this.peek) {
			// Ngó theo người đi ngang gần nhất.
			this.peek = this.t + 0.7 + this.rand() * 1.6; c.look = null;
			let far = 3;
			for (const a of this.list) { const d = Math.hypot(a.x - c.x, a.z - c.z); if (d < far && a.mode === "walk") { far = d; c.look = a; } }
		}
		if (this.t < c.until) return;
		if (c.goal === "boss" && Math.hypot(c.x - MIDDLE.x, c.z - MIDDLE.z) > 1.5) { this.send("boss", this.nook(MIDDLE, 0, 1) ?? MIDDLE); if (c.path.length) return; }
		c.goal = "";
		if (empty && near < 1.2) { c.pose = "sleep"; c.until = this.t + 20; return; }
		// Ngủ dậy thì vươn vai đã; ngồi lâu thì liếm lông.
		if (c.pose === "sleep") { c.pose = "stretch"; c.until = this.t + 1.9; return; }
		if (!empty && c.pose === "sit" && this.rand() < 0.45) { c.pose = "groom"; c.until = this.t + 5 + this.rand() * 6; return; }
		if (c.pose !== "groom") c.pose = "sit";
		c.until = this.t + 14 + this.rand() * 26;
		if (empty || this.rand() < 0.25) { this.send("", CAT_BED); return; }
		// Quấn người hay chơi với mình: tới ngồi cạnh bàn người ấy.
		let pal: Actor | null = null, most = 0;
		for (const a of this.list) if (a.mode === "at" && !a.leaving && (c.fond[a.id] ?? 0) > most) { most = c.fond[a.id]; pal = a; }
		const by = pal && this.rand() < 0.5 ? this.nook(pal, 0.9, 1.6) : null, at = by ?? this.nook({ x: 11.5, z: this.layout.depth / 2 + 3 }, 0, 9);
		if (at) this.send(by ? "friend" : "", at);
	}

	/** Có gì đang chuyển động đáng vẽ mượt không. */
	get lively(): "full" | "calm" | "still" {
		let calm = false;
		for (const a of this.actors.values()) {
			if (a.trip) { calm = true; continue; }
			if (a.mode !== "at" || !CALM.has(a.pose)) return "full";
			if (a.pose !== "sleep" && a.pose !== "nap") calm = true;
		}
		if (this.cat.pose === "walk") return "full";
		return calm ? "calm" : "still";
	}
}
