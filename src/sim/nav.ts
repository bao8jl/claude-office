import type { Layout } from "./layout.ts";
import { DOOR, W } from "./layout.ts";

const C = 0.25, R = 0.3;
/** Hai cánh cửa mở vào trong nằm dọc mép lối vào, dài gần 1 m. */
const LEAVES = [-1, 1].map(s => ({ x0: -0.04, x1: 0.95, z0: DOOR.z + (s * DOOR.w) / 2 - 0.03, z1: DOOR.z + (s * DOOR.w) / 2 + 0.03 }));
export interface P { x: number; z: number }

/** Lưới đi lại: ô nào người đứng được mà không chạm đồ đạc. Bên ngoài cửa có một đoạn hành lang. */
export class Nav {
	nx: number; nz: number; free: Uint8Array;
	ox = -2.5;

	constructor(l: Layout) {
		this.nx = Math.ceil((W - this.ox) / C);
		this.nz = Math.ceil(l.depth / C);
		this.free = new Uint8Array(this.nx * this.nz);
		const blocks = [...l.blocks, ...LEAVES];
		for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
			const x = this.ox + (i + 0.5) * C, z = (j + 0.5) * C;
			const hall = x < R && Math.abs(z - DOOR.z) < DOOR.w / 2 - 0.2;
			const room = x > R && x < W - R && z > R && z < l.depth - R;
			const hit = blocks.some(b => x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R);
			this.free[j * this.nx + i] = (hall || room) && !hit ? 1 : 0;
		}
	}
	cell(x: number, z: number): number {
		const i = Math.floor((x - this.ox) / C), j = Math.floor(z / C);
		return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
	}
	ok(x: number, z: number): boolean {
		const c = this.cell(x, z);
		return c >= 0 && this.free[c] === 1;
	}
	center(c: number): P {
		return { x: this.ox + ((c % this.nx) + 0.5) * C, z: (Math.floor(c / this.nx) + 0.5) * C };
	}
	/** Ô trống gần nhất, khi điểm muốn tới nằm sát đồ đạc. */
	nearest(x: number, z: number): number {
		const at = this.cell(x, z);
		if (at >= 0 && this.free[at]) return at;
		let best = -1, bd = Infinity;
		for (let c = 0; c < this.free.length; c++) {
			if (!this.free[c]) continue;
			const p = this.center(c), d = (p.x - x) ** 2 + (p.z - z) ** 2;
			if (d < bd) { bd = d; best = c; }
		}
		return best;
	}
	clear(a: P, b: P): boolean {
		const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
		for (let i = 1; i < n; i++) if (!this.ok(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
		return true;
	}
	/** A*; người đang đứng yên thì đi vòng nếu được. */
	path(from: P, to: P, crowd: P[] = [], straight = true): P[] | null {
		const s = this.nearest(from.x, from.z), g = this.nearest(to.x, to.z);
		if (s < 0 || g < 0) return null;
		const cost = new Map<number, number>();
		for (const p of crowd) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
			const c = this.cell(p.x + dx * C, p.z + dz * C);
			// Đầu to 0,74 nên phải chừa ngần ấy; hết lối rộng thì vẫn lách sát được, chỉ tốn hơn.
			if (c >= 0) cost.set(c, Math.max(cost.get(c) ?? 0, Math.max(Math.abs(dx), Math.abs(dz)) > 2 ? 2 : 6));
		}
		const goal = this.center(g), dist = new Float32Array(this.free.length).fill(Infinity), back = new Int32Array(this.free.length).fill(-1);
		const heap: [number, number][] = [[0, s]];
		const push = (f: number, c: number) => {
			let i = heap.push([f, c]) - 1;
			while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
		};
		const pop = () => {
			const top = heap[0], last = heap.pop()!;
			if (heap.length) {
				heap[0] = last;
				for (let i = 0; ;) {
					let m = i; const a = 2 * i + 1, b = a + 1;
					if (a < heap.length && heap[a][0] < heap[m][0]) m = a;
					if (b < heap.length && heap[b][0] < heap[m][0]) m = b;
					if (m === i) break;
					[heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
				}
			}
			return top[1];
		};
		dist[s] = 0;
		const done = new Uint8Array(this.free.length);
		while (heap.length) {
			const c = pop();
			if (c === g) break;
			if (done[c]) continue;
			done[c] = 1;
			const i = c % this.nx, j = Math.floor(c / this.nx);
			for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
				if (!di && !dj) continue;
				const a = i + di, b = j + dj;
				if (a < 0 || b < 0 || a >= this.nx || b >= this.nz) continue;
				const n = b * this.nx + a;
				if (!this.free[n] || (di && dj && (!this.free[j * this.nx + a] || !this.free[b * this.nx + i]))) continue;
				const d = dist[c] + (di && dj ? 1.414 : 1) * (1 + (cost.get(n) ?? 0));
				if (d < dist[n]) {
					dist[n] = d; back[n] = c;
					const p = this.center(n);
					push(d + Math.hypot(p.x - goal.x, p.z - goal.z) / C, n);
				}
			}
		}
		if (s !== g && back[g] < 0) return null;
		const cells: P[] = [];
		for (let c = g; c >= 0; c = back[c]) cells.unshift(this.center(c));
		// Kéo thẳng các đoạn nhìn thấy nhau để bước đi không gãy khúc.
		const out: P[] = straight ? [] : cells;
		for (let i = 0; straight && i < cells.length - 1;) {
			let j = Math.min(cells.length - 1, i + 40);
			while (j > i + 1 && !(this.clear(cells[i], cells[j]) && !cells.slice(i, j).some(p => cost.has(this.cell(p.x, p.z))))) j--;
			out.push(cells[j]); i = j;
		}
		if (this.ok(to.x, to.z)) out.push({ x: to.x, z: to.z });
		return out.length ? out : [cells[0]];
	}
}
