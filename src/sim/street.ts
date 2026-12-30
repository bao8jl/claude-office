// Đường ngoài phố cho người của văn phòng: đi làm, ra về, tuần quanh nhà. Đi theo lối vẽ sẵn (lưới đi lại chỉ có trong phòng), nép sang phải, né người dưng và nhau.
import { DOOR, W } from "./layout.ts";
import type { P } from "./nav.ts";

const { min, max, abs, hypot, atan2, sin, cos, exp } = Math;
/** Vỉa hè thấp hơn sàn phòng chừng này. */
export const GROUND = -0.76;
/** Lòng vỉa hè: tây (x), bắc (z), lối bên đông (x), lối trước phòng (z tính từ mép nam). Người dưng cũng đi các lối này. */
export const LANE = { west: -2.95, north: -2.3, east: 24.7, front: 1.5 };
/** Chỗ sương đã phủ kín, ngoài tầm nhìn của phòng: người ta vào phố và ra khỏi phố ở đây. Khớp với `U.far` trong outside.ts. */
export const fog = (depth: number) => 38 + (depth - 14) * 0.45;
const DOORSTEP: P = { x: -1.3, z: DOOR.z }, LEAD = 0.7;

/** Ai đang đi ngoài phố, người của mình hay người dưng: đủ để hai bên né nhau. */
export interface Passer { x: number; z: number; v: number; top: number; seed: number; mode: "walk" | "act"; yaw: { x: number }; side: { x: number } }
interface Body { id: string; x: number; z: number; yaw: number; moved: number }
export interface Trip extends Passer {
	who: Body; path: P[]; /** Điểm ngắm nằm trên khúc `i`, cách đầu khúc `d`; người đi theo điểm ngắm nên vào cua tự tròn. */ i: number; d: number;
	/** Đang ra khỏi phố, hay đang về văn phòng. */
	out: boolean;
}

/** Mặt đất dưới chân người ngoài phố: bậc thềm thoải dần từ cửa xuống vỉa hè. */
export const footing = (x: number, z: number) => abs(z - DOOR.z) < 1.7 ? GROUND * min(1, max(0, (-1.85 - x) / 0.7)) : GROUND;

/** Một vòng tuần quanh nhà: điểm có `secs` là chỗ dừng, đèn rọi theo `yaw`; `hi` là chào chị bán trà đá. */
export interface Beat extends P { yaw?: number; secs?: number; hi?: boolean }
export const patrol = (depth: number): Beat[] => {
	const f = depth + LANE.front;
	return [
		{ x: LANE.west, z: f }, { x: 0.8, z: f, yaw: -0.9, secs: 4, hi: true }, { x: 8.2, z: f, yaw: 0.25, secs: 3.5 },
		{ x: 14.4, z: f }, { x: 15.3, z: depth + 2.5, yaw: 0, secs: 5 }, { x: 16.4, z: f }, { x: 21.6, z: f }, { x: 22.7, z: depth + 2.7, yaw: 0.05, secs: 4 },
		{ x: LANE.east, z: f }, { x: LANE.east, z: depth * 0.6, yaw: Math.PI / 2, secs: 4 }, { x: LANE.east, z: 1.8 }, { x: 29.3, z: 1.5, yaw: 1.85, secs: 5 }, // bãi xe điện
		{ x: LANE.east, z: 1.3 }, { x: LANE.east, z: LANE.north, yaw: 2.5, secs: 3 }, { x: 17.7, z: LANE.north, yaw: Math.PI, secs: 4 }, { x: 12.6, z: LANE.north, yaw: 0, secs: 4 },
		{ x: LANE.north, z: LANE.north, yaw: -2.3, secs: 4 }, { x: LANE.north, z: 4.8 }, { x: -3.15, z: 6.5, yaw: 1.2, secs: 4 }, // rọi cửa ra vào
	];
};

export class Street {
	/** Người dưng ngoài phố; phần vẽ phố điền vào, không có thì thôi. */
	passers: readonly Passer[] = [];
	trips: Trip[] = [];
	depth = 14;

	/** Từ cửa ra tới hết phố: xuôi vỉa hè phía nam, hay vòng góc phố rồi đi về đông. */
	private lane(south: boolean): P[] {
		const far = fog(this.depth) + 2;
		return south ? [{ ...DOORSTEP }, { x: LANE.west, z: DOOR.z }, { x: LANE.west, z: this.depth + far }]
			: [{ ...DOORSTEP }, { x: LANE.west, z: DOOR.z }, { x: LANE.west, z: 6 }, { x: LANE.north, z: 4.8 }, { x: LANE.north, z: LANE.north }, { x: 20.5, z: LANE.north }, { x: LANE.east, z: -3.4 }, { x: W + far, z: -3.4 }];
	}
	private add(who: Body, path: P[], top: number, out: boolean): Trip {
		const t: Trip = { who, path, i: 0, d: 0, out, x: who.x, z: who.z, v: 0, top, seed: who.id.length + this.trips.length, mode: "walk", yaw: { x: who.yaw }, side: { x: 0 } };
		this.trips.push(t);
		return t;
	}
	/** Từ đầu phố đi vào văn phòng; đông người tới một lúc thì nối đuôi nhau. */
	come(who: Body, top: number): Trip {
		const path = this.lane(true).reverse(), end = path[0];
		for (const t of this.trips) if (!t.out && t.x < 0) end.z = max(end.z, t.z + 1.2);
		who.x = end.x - 0.3; who.z = end.z; who.yaw = Math.PI;
		return this.add(who, path, top, false);
	}
	/** Ra khỏi cửa, đi cho hết phố. */
	leave(who: Body, top: number, south: boolean): Trip { return this.add(who, this.lane(south), top, true); }
	/** Đang đi giữa đường thì đổi ý: quay lại đúng lối vừa đi. */
	turn(t: Trip) {
		t.path.reverse(); t.i = max(0, t.path.length - 2 - t.i); t.out = !t.out; t.side.x *= -1;
		this.aim(t);
	}
	/** Bỏ lối cũ, đi qua những điểm này. */
	lead(t: Trip, points: P[], out = false) { t.path = [{ x: t.x, z: t.z }, ...points.map(p => ({ x: p.x, z: p.z }))]; t.i = 0; t.out = out; this.aim(t); }
	/** Xong vòng tuần: từ góc nam đi hết phố. */
	away(t: Trip) { const [, , end] = this.lane(true); this.lead(t, [{ x: LANE.west, z: DOOR.z }, end], true); }
	end(t: Trip) { const i = this.trips.indexOf(t); if (i >= 0) this.trips.splice(i, 1); }
	/** Đặt điểm ngắm ngay trước mặt theo khúc đang đi. */
	private aim(t: Trip) { const a = t.path[t.i], b = t.path[t.i + 1], l = hypot(b.x - a.x, b.z - a.z) || 1; t.d = min(l, max(0, ((t.x - a.x) * (b.x - a.x) + (t.z - a.z) * (b.z - a.z)) / l) + LEAD); }

	/** Phòng dài ra hay ngắn lại: mọi thứ phía trước phòng dời theo, người đang ở đó cũng vậy. */
	fit(depth: number) {
		const old = this.depth, by = depth - old;
		if (!by) return;
		this.depth = depth;
		for (const t of this.trips) {
			for (const p of t.path) if (p.z > old) p.z += by;
			// Trên vỉa hè tây thì đất không dời, chỉ đầu phố xa ra.
			if (t.z > old && t.x > LANE.west + 0.8) t.who.z = t.z += by;
			this.aim(t);
		}
	}

	/** Đi một nhịp; true là hết lối. `stay` là đứng lại tại chỗ. */
	walk(t: Trip, dt: number, stay = false): boolean {
		const b = t.who, last = t.path.length - 1;
		let p = t.path[t.i], q = t.path[t.i + 1], l = hypot(q.x - p.x, q.z - p.z) || 1;
		const fx = (q.x - p.x) / l, fz = (q.z - p.z) / l;
		let goal = stay ? 0 : t.top, side = 0.3, push = 0;
		// Cùng luật với người dưng (outside-walk.ts): cùng chiều thì theo sau hay vượt trái, ngược chiều thì nép phải, đứng chắn thì vòng qua.
		const dodge = (o: Passer) => {
			const dx = o.x - b.x, dz = o.z - b.z;
			if (o === t || abs(dx) > 2.4 || abs(dz) > 2.4) return;
			const go = dx * fx + dz * fz, across = dz * fx - dx * fz, off = abs(across), near = hypot(dx, dz);
			if (near < 0.6) push += (across > 0.02 || (across > -0.02 && t.seed > o.seed) ? -1 : 1) * (0.6 - near);
			if (go < 0.05 || go > 2.4 || off > 0.65) return;
			const same = o.mode === "walk" ? fx * sin(o.yaw.x) + fz * cos(o.yaw.x) : 0;
			if (same > 0.3 && o.v > 0.15) { if (go < 1.4) goal = min(goal, o.v * (go < 0.9 ? 0.6 : 1)); if (t.top > o.top * 1.2) side = -0.45; }
			else if (o.v <= 0.15) { if (go < 0.75 && off < 0.42) goal = min(goal, 0.35); side = o.side.x > 0 || o.mode === "act" ? -0.5 : 0.5; }
			else { side = 0.5; if (go < 0.6 && off < 0.4) goal = min(goal, 0.4); }
		};
		for (const o of this.passers) dodge(o);
		for (const o of this.trips) dodge(o);
		t.v += min(2.8 * dt, max(-6 * dt, goal - t.v));
		t.side.x += (side - t.side.x) * (1 - exp(-3 * dt));
		t.side.x = min(0.6, max(-0.6, t.side.x + push * 5 * dt));
		// Điểm ngắm luôn đi trước một quãng
		const far = hypot(p.x + fx * t.d - fz * t.side.x - b.x, p.z + fz * t.d + fx * t.side.x - b.z);
		if (far < LEAD) t.d += min(LEAD - far, 3 * t.v * dt);
		while (t.d > l && t.i < last - 1) { t.d -= l; t.i++; p = t.path[t.i]; q = t.path[t.i + 1]; l = hypot(q.x - p.x, q.z - p.z) || 1; }
		t.d = min(t.d, l);
		const ux = (q.x - p.x) / l, uz = (q.z - p.z) / l, dx = p.x + ux * t.d - uz * t.side.x - b.x, dz = p.z + uz * t.d + ux * t.side.x - b.z, d = hypot(dx, dz), s = min(d, t.v * dt);
		if (s > 1e-4) { b.x += dx / d * s; b.z += dz / d * s; b.moved += s; const g = atan2(dx, dz) - b.yaw; b.yaw += atan2(sin(g), cos(g)) * (1 - exp(-9 * dt)); }
		t.x = b.x; t.z = b.z; t.yaw.x = b.yaw;
		return !stay && t.i === last - 1 && t.d >= l && d < 0.25;
	}
}
