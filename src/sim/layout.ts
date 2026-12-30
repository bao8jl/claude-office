// Mặt bằng văn phòng: tường, đồ đạc chắn lối, chỗ đứng chỗ ngồi. Không dính gì tới đồ họa.
export const W = 23, COLS = 5, CELL_W = 3.75, ROW_D = 4.3, DESK_X = 3.2, DESK_Z = 9.2;
export const MEET = { w: 9, d: 6.4, doorX: 6.5, doorW: 2.2 };
export const DOOR = { z: 7.8, w: 2 };
export const CAT_BED = { x: 22.2, z: 7.5 };

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export type SpotKind = "desk" | "stand" | "shelf" | "water" | "coffee" | "sofa" | "chat" | "window" | "meet" | "meetstand" | "nap";
export interface Spot {
	id: string; kind: SpotKind; x: number; z: number; yaw: number;
	/** Chỗ ngồi: đi tới điểm này trước rồi mới ngồi vào. */
	from?: { x: number; z: number };
	seat?: number; pair?: string;
}
export interface Layout { rows: number; depth: number; blocks: Rect[]; spots: Map<string, Spot> }

export const deskPos = (cell: number) => ({
	x: DESK_X + CELL_W * (cell % COLS) + CELL_W / 2,
	z: DESK_Z + ROW_D * Math.floor(cell / COLS) + 1.9,
});
const box = (x: number, z: number, w: number, d: number): Rect => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });

export function makeLayout(rows: number): Layout {
	const depth = DESK_Z + rows * ROW_D + 0.5;
	const spots = new Map<string, Spot>();
	const add = (s: Spot) => spots.set(s.id, s);
	const blocks: Rect[] = [
		// Vách kính phòng họp, chừa cửa.
		{ x0: 0, x1: MEET.doorX - MEET.doorW / 2, z0: MEET.d - 0.08, z1: MEET.d + 0.08 },
		{ x0: MEET.doorX + MEET.doorW / 2, x1: MEET.w, z0: MEET.d - 0.08, z1: MEET.d + 0.08 },
		{ x0: MEET.w - 0.08, x1: MEET.w + 0.08, z0: 0, z1: MEET.d },
		box(3.9, 3.1, 3.2, 1.7), // bàn họp
		{ x0: 9.6, x1: 15.6, z0: 0, z1: 1.9 }, // tủ lạnh, quầy bếp
		box(16.5, 0.75, 0.8, 0.8), // cây nước
		box(19.7, 1.1, 3, 1.6), // trường kỷ
		box(19.2, 3.55, 2, 1.1), // bàn trà
		box(22.1, 3.3, 1.5, 1.7), // ghế bành mây
		box(22.4, 0.7, 0.9, 0.9), // đèn lồng
		box(17.78, 2.95, 0.6, 0.6), // quạt đứng
		box(17.55, 0.62, 0.9, 0.9), // chum súng
		box(9.62, 5.85, 0.8, 0.8), // chậu quất
		box(0.45, 11.5, 0.95, 4.2), // kệ tài liệu
		box(CAT_BED.x, CAT_BED.z, 0.9, 0.9), // ổ mèo
		box(22.4, 5.8, 0.9, 0.9), // cây mai
	];
	// Chỗ xa cửa xếp trước, để người tới sau không phải chen qua người tới trước.
	const seat = (n: number, x: number, z: number, yaw: number, from: { x: number; z: number }) => add({ id: `meet${n}`, kind: "meet", x, z, yaw, seat: 0.43, from });
	seat(0, 1.8, 3.1, Math.PI / 2, { x: 0.95, z: 3.1 });
	for (let i = 0; i < 3; i++) {
		const x = 2.85 + i * 1.05;
		seat(i + 1, x, 1.85, 0, { x, z: 1.05 });
		seat(i + 4, x, 4.35, Math.PI, { x, z: 5.1 });
		blocks.push(box(x, 1.82, 0.8, 0.7), box(x, 4.38, 0.8, 0.7));
	}
	seat(7, 6, 3.1, -Math.PI / 2, { x: 6.8, z: 3.1 });
	blocks.push(box(1.77, 3.1, 0.7, 0.8), box(6.03, 3.1, 0.7, 0.8));
	const ring: [number, number][] = [[0.6, 1.0], [0.6, 4.6], [0.75, 5.95], [1.8, 5.95], [2.85, 5.95], [3.9, 5.95], [8.35, 0.7], [8.35, 1.7], [8.35, 2.7], [8.35, 3.7]];
	ring.forEach(([x, z], i) => add({ id: `meetstand${i}`, kind: "meetstand", x, z, yaw: Math.atan2(3.9 - x, 3.1 - z) }));

	add({ id: "coffee", kind: "coffee", x: 14.4, z: 2.35, yaw: Math.PI });
	add({ id: "water", kind: "water", x: 16.5, z: 1.65, yaw: Math.PI });
	add({ id: "sofa0", kind: "sofa", x: 19.1, z: 1.28, yaw: 0, seat: 0.46, from: { x: 19.1, z: 2.5 } });
	add({ id: "sofa1", kind: "sofa", x: 20.3, z: 1.28, yaw: 0, seat: 0.46, from: { x: 20.3, z: 2.5 } });
	add({ id: "nap", kind: "nap", x: 21.95, z: 3.3, yaw: -Math.PI / 2, seat: 0.46, from: { x: 20.85, z: 3.3 } });
	add({ id: "window0", kind: "window", x: 10.2, z: 2.4, yaw: Math.PI });
	add({ id: "window1", kind: "window", x: 12.4, z: 2.4, yaw: Math.PI });
	add({ id: "window2", kind: "window", x: 17.6, z: 1.75, yaw: Math.PI }); // ngắm hoa súng
	const chat: [number, number][] = [[10.8, 4.9], [13.6, 4.5], [16.6, 4.9]];
	chat.forEach(([x, z], i) => {
		add({ id: `chat${i}a`, kind: "chat", x: x - 0.5, z, yaw: Math.PI / 2 - 0.35, pair: `chat${i}b` });
		add({ id: `chat${i}b`, kind: "chat", x: x + 0.5, z, yaw: -Math.PI / 2 + 0.35, pair: `chat${i}a` });
	});
	for (let i = 0; i < 3; i++) add({ id: `shelf${i}`, kind: "shelf", x: 1.45, z: 10.2 + i * 1.3, yaw: -Math.PI / 2 });
	for (let c = 0; c < rows * COLS; c++) {
		const { x, z } = deskPos(c);
		blocks.push(box(x, z + 0.35, 2.3, 1.15), box(x, z - 0.72, 0.8, 0.8));
		add({ id: `desk${c}`, kind: "desk", x, z: z - 0.62, yaw: 0, seat: 0.44, from: { x: x + 0.95, z: z - 0.8 } });
		add({ id: `stand${c}`, kind: "stand", x: x + 0.95, z: z - 0.8, yaw: 0.55 });
	}
	return { rows, depth, blocks, spots };
}

/** Bàn nào của dự án nào. Người cũ giữ nguyên bàn khi có người đến hay đi. */
export class Seating {
	cells = new Map<number, { id: string; project: string }>();
	rows = 1;

	of(id: string): number | undefined {
		for (const [c, s] of this.cells) if (s.id === id) return c;
	}
	take(id: string, project: string): number {
		const old = this.of(id);
		if (old !== undefined) return old;
		const free = () => [...Array(this.rows * COLS).keys()].filter(c => !this.cells.has(c));
		const dist = (a: number, b: number) => Math.abs((a % COLS) - (b % COLS)) + (Math.floor(a / COLS) === Math.floor(b / COLS) ? 0 : 10);
		const mine = [...this.cells].filter(([, s]) => s.project === project).map(([c]) => c);
		const others = [...this.cells].filter(([, s]) => s.project !== project).map(([c]) => c);
		const near = (c: number, list: number[]) => Math.min(99, ...list.map(o => dist(c, o)));
		let list = free();
		// Dự án mới cần chỗ thoáng: sát khu khác thì mở thêm một dãy.
		const cramped = !mine.length && others.length > 0 && Math.max(0, ...list.map(c => near(c, others))) < 2;
		if (!list.length || (cramped && this.rows < new Set([...this.cells.values()].map(s => s.project)).size + 1)) {
			this.rows++;
			list = free();
		}
		const score = (c: number) => mine.length ? near(c, mine) * 10 - Math.min(3, near(c, others)) : c * 0.1 - Math.min(3, near(c, others)) * 10;
		const best = list.reduce((a, b) => (score(b) < score(a) ? b : a));
		this.cells.set(best, { id, project });
		return best;
	}
	leave(id: string) {
		const c = this.of(id);
		if (c !== undefined) this.cells.delete(c);
	}
	/** Dãy cuối trống thì thu phòng lại. */
	shrink(): boolean {
		const used = Math.max(0, ...[...this.cells.keys()].map(c => Math.floor(c / COLS)));
		const rows = used + 1;
		if (rows >= this.rows) return false;
		this.rows = rows;
		return true;
	}
	/** Các khu liền nhau của cùng dự án, để đặt bảng tên và thảm. */
	zones(): { project: string; row: number; from: number; to: number }[] {
		const out: { project: string; row: number; from: number; to: number }[] = [];
		for (let c = 0; c < this.rows * COLS; c++) {
			const s = this.cells.get(c), row = Math.floor(c / COLS), col = c % COLS;
			if (!s) continue;
			const last = out.at(-1);
			if (last && last.row === row && last.to === col - 1 && last.project === s.project) last.to = col;
			else out.push({ project: s.project, row, from: col, to: col });
		}
		return out;
	}
}
