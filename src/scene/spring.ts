// Lò xo có cản, giải đúng nghiệm cho cả bước thời gian nên 5 hay 30 hình/giây đều không nổ và ra cùng một chuyển động.
const { exp, sqrt, sin, cos, PI, max } = Math;

// Hệ số của bước đang tính, dùng chung vì cả khung hình chỉ có vài cặp (w, z, dt).
let W = -1, Z = -1, DT = -1, A = 0, B = 0, D = 0, F = 0;
/** x' = A·x + B·v, v' = D·x + F·v, với x tính từ đích. `w` độ cứng (rad/giây), `z` là 1 thì về đích không vọt quá. */
function tune(w: number, z: number, dt: number) {
	if (w === W && z === Z && dt === DT) return;
	W = w; Z = z; DT = dt;
	const e = exp(-w * z * dt);
	if (z >= 1) { A = e * (1 + w * dt); B = e * dt; D = -e * w * w * dt; F = e * (1 - w * dt); return; }
	const q = w * sqrt(max(1e-6, 1 - z * z)), s = sin(q * dt) / q, c = cos(q * dt);
	A = e * (c + w * z * s); B = e * s; D = -e * w * w * s; F = e * (c - w * z * s);
}

export class Spring {
	x = 0; v = 0;
	set(x: number) { this.x = x; this.v = 0; }
	to(goal: number, w: number, z: number, dt: number): number {
		tune(w, z, dt);
		const e = this.x - goal, v = this.v;
		this.x = goal + A * e + B * v; this.v = D * e + F * v;
		return this.x;
	}
}
/** Một loạt lò xo cùng độ cứng: các số từ `from` tới trước `to` đuổi theo `goal`. */
export function chase(x: Float32Array, v: Float32Array, goal: Float32Array, from: number, to: number, w: number, z: number, dt: number) {
	tune(w, z, dt);
	for (let i = from; i < to; i++) { const e = x[i] - goal[i], s = v[i]; x[i] = goal[i] + A * e + B * s; v[i] = D * e + F * s; }
}
export const wrap = (a: number) => a - PI * 2 * Math.round(a / (PI * 2));
/** Lò xo cho góc: luôn quay đường ngắn. */
export class Swivel extends Spring {
	override to(goal: number, w: number, z: number, dt: number): number { return super.to(this.x + wrap(goal - this.x), w, z, dt); }
}
/** Đầu mút của một vật treo (đuôi tóc, dây thẻ, vạt áo), tính theo tọa độ phòng nên tự trễ khi người di chuyển. */
export class Dangle {
	x = new Spring(); y = new Spring(); z = new Spring();
	set(x: number, y: number, z: number) { this.x.set(x); this.y.set(y); this.z.set(z); }
	to(x: number, y: number, z: number, w: number, damp: number, dt: number) { this.x.to(x, w, damp, dt); this.y.to(y, w, damp, dt); this.z.to(z, w, damp, dt); }
}
