// Mặt bằng văn phòng: tường, đồ đạc chắn lối, chỗ đứng chỗ ngồi. Không dính gì tới đồ họa.
export const W = 23, COLS = 5, CELL_W = 3.75, ROW_D = 4.3, DESK_X = 3.2, DESK_Z = 9.2;
/** Sân trong, thông thẳng với văn phòng: hồ cá, võng, bàn cờ, ghế băng. */
export const YARD = { w: 9, d: 6.4 };
export const POND = { x: 2.6, z: 2.7, w: 3.4, d: 2.4 };
/** Tấm võng đang chịu người kiểu nào, mỗi số 0..1: `along` nằm dọc, `across` ngả ngang, `leg` nằm dọc mà thòng một chân ra ngoài. Đều 0 là võng trống. */
export interface Sling { along: number; across: number; leg: number }
/**
 * Võng mắc hai móc theo trục x, đáy ở `low`. Người nằm dọc: đầu phía -x; ngả ngang: lưng phía -z, chân thả phía +z.
 * Vải và thân người cùng lấy `surface`, và cùng đưa quanh trục x ở độ cao `top` một góc `sway(t, tải)`.
 */
export const HAMMOCK = {
	x: 6.9, z: 1.12, w: 3.3, top: 1.6, low: 0.46, half: 1.22,
	sway: (t: number, s: Sling) => Math.sin(t * 1.25) * 0.16 * (0.35 + 0.65 * Math.min(1, s.along + s.across)),
	/** Mặt vải: u dọc võng, v ngang võng, đều từ -1 tới 1. Ghi x, y, z tính từ tâm hai móc, lúc chưa đưa. */
	surface(u: number, v: number, s: Sling, out: number[]) {
		const load = Math.min(1, s.along + s.across), x = u * this.half, hook = this.w / 2 - 0.07, sag = this.top - this.low - 0.09 * (1 - load), b = Math.abs(v), end = 1 - 0.55 * u * u;
		// Trống: xẹp lại, hai mép cụp nhẹ. Dọc: ôm lên hai bên thân. Ngang: xoè rộng, lưng tựa cao, mép trước ngang khoeo chân.
		const back = v < 0, loose = 1 - load;
		const z = (loose * 0.27 * v + s.along * 0.42 * v + s.across * (back ? -0.5 * b : 0.32 * v)) * (1 - 0.3 * u * u);
		// Chân thòng ra thì đè mép trước xuống ở quãng đùi.
		const dent = v > 0 ? s.leg * Math.exp(-(((u - 0.12) / 0.3) ** 2)) : 0;
		out[0] = x; out[1] = -sag * (1 - (x / hook) ** 2) + (loose * 0.1 * v * v + s.along * 0.24 * v * v * (1 - 1.35 * dent) + s.across * (back ? 0.58 * b ** 1.9 : 0.01 * v)) * end; out[2] = z;
	},
};
export const CHESS = { x: 6.7, z: 4.5 };
/** Mặt ghế băng và ghế đôn: chân người ngắn nên cao hơn nữa là đùi dốc xuống xuyên qua mép ghế. */
export const STOOL = 0.37, BENCH = { z: 0.56 };
export const DOOR = { z: 7.8, w: 2 };
export const CAT_BED = { x: 22.2, z: 7.5 };
/** Ổ chó: nệm chữ nhật dài theo x, mặt nằm cao `top`. */
export const DOG_BED = { x: 20.6, z: 7.4, w: 0.95, d: 0.72, top: 0.07 };
/** Ô cửa khoét thật trên tường, nhìn xuyên ra phố. `from`, `to` theo trục x với tường bắc (z = 0), theo trục z với tường tây (x = 0); `round` là ô tròn. */
export interface Pane { wall: "north" | "west"; from: number; to: number; y0: number; y1: number; round?: boolean }
export const WINDOWS: Pane[] = [
	{ wall: "north", from: 1.5, to: 3.7, y0: 1.2, y1: 3.4, round: true }, // cửa tròn ở sân trong
	{ wall: "north", from: 6.75, to: 8.45, y0: 1.35, y1: 3.45 },
	{ wall: "north", from: 11.45, to: 13.85, y0: 1.5, y1: 3.4 },
	{ wall: "west", from: 1.95, to: 4.85, y0: 1.35, y1: 3.45 },
];
/** Từ dãy bàn thứ hai (`row` = 1) trở đi, mỗi dãy có thêm một ô cửa tây. */
export const rowWindow = (row: number): Pane => ({ wall: "west", from: 10.05 + row * ROW_D, to: 12.85 + row * ROW_D, y0: 1.35, y1: 3.45 });

/** Chiều sâu phòng khi có `rows` dãy bàn. */
const depthOf = (rows: number) => DESK_Z + rows * ROW_D + 0.5;
/** Tủ sách thêm theo số dãy bàn: từ dãy thứ hai, mỗi dãy một kệ cao ở mảng tường sau cửa sổ (`z0`..`z1`, dừng trước mép sàn) và một kệ thấp ngay dưới cửa sổ. `d` là chiều sâu. */
export const rowShelves = (row: number) => {
	const w = rowWindow(row);
	return { tall: { z0: w.to + (row % 2 ? 0.18 : 0.06), z1: depthOf(row + 1) - 0.1, d: 0.6 }, low: { z0: w.from + 0.2, z1: w.to - 0.2, d: 0.5 } };
};

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export type SpotKind = "desk" | "stand" | "shelf" | "water" | "coffee" | "sofa" | "chat" | "window" | "nap" | "tea" | "fridge" | "feed" | "bench" | "chess" | "hammock";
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
	const depth = depthOf(rows);
	const spots = new Map<string, Spot>();
	const add = (s: Spot) => spots.set(s.id, s);
	const blocks: Rect[] = [
		box(POND.x, POND.z, POND.w, POND.d),
		box(POND.x, BENCH.z - 0.03, 2.2, 0.52), // ghế băng
		box(HAMMOCK.x, HAMMOCK.z, HAMMOCK.w, 0.7),
		box(CHESS.x, CHESS.z, 0.85, 0.85),
		box(CHESS.x - 0.85, CHESS.z, 0.5, 0.5), box(CHESS.x + 0.85, CHESS.z, 0.5, 0.5), // ghế đôn
		box(0.55, 5.85, 0.9, 0.9), // chậu trúc
		box(0.5, 0.5, 0.9, 0.9), // chậu chuối cảnh góc tường
		{ x0: 8.85, x1: 9.15, z0: 0, z1: 2.6 }, // bồn cây thấp ngăn với bếp
		{ x0: 9.6, x1: 15.6, z0: 0, z1: 1.9 }, // tủ lạnh, quầy bếp
		box(16.5, 0.75, 0.8, 0.8), // cây nước
		box(19.7, 1.1, 3, 1.4), // sofa
		box(19.2, 3.55, 2, 1.1), // bàn trà
		box(22.1, 3.3, 1.5, 1.7), // ghế bành
		box(22.4, 0.7, 0.9, 0.9), // đèn cây
		box(17.78, 2.95, 0.6, 0.6), // quạt cây
		box(17.55, 0.62, 0.9, 0.9), // cây bàng Singapore
		box(9.62, 5.85, 0.8, 0.8), // trầu bà lá xẻ
		box(0.45, 11.5, 0.95, 4.2), // kệ tài liệu
		box(CAT_BED.x, CAT_BED.z, 0.9, 0.9), // ổ mèo
		box(DOG_BED.x, DOG_BED.z, DOG_BED.w, DOG_BED.d), // ổ chó
		box(22.4, 5.8, 0.9, 0.9), // cây ô liu
	];
	add({ id: "feed0", kind: "feed", x: 1.7, z: 4.3, yaw: Math.PI });
	add({ id: "feed1", kind: "feed", x: 3.5, z: 4.3, yaw: Math.PI });
	for (const [i, x] of [2.09, 3.2].entries()) add({ id: `bench${i}`, kind: "bench", x, z: BENCH.z + 0.04, yaw: 0, seat: STOOL, from: { x, z: 1.05 } });
	add({ id: "chess0", kind: "chess", x: CHESS.x - 0.85, z: CHESS.z, yaw: Math.PI / 2, seat: STOOL, from: { x: CHESS.x - 0.95, z: CHESS.z + 0.75 }, pair: "chess1" });
	add({ id: "chess1", kind: "chess", x: CHESS.x + 0.85, z: CHESS.z, yaw: -Math.PI / 2, seat: STOOL, from: { x: CHESS.x + 0.95, z: CHESS.z + 0.75 }, pair: "chess0" });
	// Nằm võng: đầu ở phía -x, chân ở phía +x.
	add({ id: "hammock", kind: "hammock", x: HAMMOCK.x, z: HAMMOCK.z, yaw: Math.PI / 2, seat: HAMMOCK.low, from: { x: HAMMOCK.x, z: HAMMOCK.z + 0.8 } });

	add({ id: "fridge", kind: "fridge", x: 10.4, z: 2.35, yaw: Math.PI });
	add({ id: "tea", kind: "tea", x: 11.8, z: 2.35, yaw: Math.PI });
	add({ id: "coffee", kind: "coffee", x: 14.4, z: 2.35, yaw: Math.PI });
	add({ id: "water", kind: "water", x: 16.5, z: 1.65, yaw: Math.PI });
	add({ id: "sofa0", kind: "sofa", x: 19.1, z: 1.53, yaw: 0, seat: 0.46, from: { x: 19.1, z: 2.5 } });
	add({ id: "sofa1", kind: "sofa", x: 20.3, z: 1.53, yaw: 0, seat: 0.46, from: { x: 20.3, z: 2.5 } });
	add({ id: "nap", kind: "nap", x: 21.95, z: 3.3, yaw: -Math.PI / 2, seat: 0.46, from: { x: 20.85, z: 3.3 } });
	add({ id: "window0", kind: "window", x: 13.1, z: 2.4, yaw: Math.PI });
	add({ id: "window1", kind: "window", x: 17.6, z: 1.75, yaw: Math.PI }); 
	const chat: [number, number][] = [[11.6, 4.5], [13.9, 4.5], [16.6, 4.9]];
	chat.forEach(([x, z], i) => {
		add({ id: `chat${i}a`, kind: "chat", x: x - 0.5, z, yaw: Math.PI / 2 - 0.35, pair: `chat${i}b` });
		add({ id: `chat${i}b`, kind: "chat", x: x + 0.5, z, yaw: -Math.PI / 2 + 0.35, pair: `chat${i}a` });
	});
	for (let i = 0; i < 3; i++) add({ id: `shelf${i}`, kind: "shelf", x: 1.45, z: 10.2 + i * 1.3, yaw: -Math.PI / 2 });
	for (let r = 1; r < rows; r++) {
		const { tall, low } = rowShelves(r), id = r * 3;
		for (const s of [tall, low]) blocks.push({ x0: 0, x1: s.d + 0.1, z0: s.z0, z1: s.z1 });
		add({ id: `shelf${id}`, kind: "shelf", x: tall.d + 0.62, z: (tall.z0 + tall.z1) / 2, yaw: -Math.PI / 2 });
		for (const [i, k] of [0.27, 0.73].entries()) add({ id: `shelf${id + 1 + i}`, kind: "shelf", x: low.d + 0.62, z: low.z0 + (low.z1 - low.z0) * k, yaw: -Math.PI / 2 });
	}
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
	/** `want` là bàn cũ của người vừa quay lại: còn trống thì trả đúng bàn đó. */
	take(id: string, project: string, want?: number): number {
		const old = this.of(id);
		if (old !== undefined) return old;
		if (want !== undefined && want < this.rows * COLS && !this.cells.has(want)) { this.cells.set(want, { id, project }); return want; }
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
