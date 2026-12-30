// Đồ đạc: mỗi hàm bỏ khối của mình vào các túi, túi nào cũng chỉ thành một lưới.
import { Bag, cactus, dice, plant, pot, tone, VN } from "./furniture-kit.ts";
import { C, PROJECTS } from "./palette.ts";

export * from "./furniture-kit.ts";
export { desk, MONITOR } from "./furniture-desk.ts";
export { FAN, fanBlades, fixed, FRIDGE, fridgeDoor, LAMPS, rowLibrary } from "./furniture-fixed.ts";

/** Bồn hoa thấp viền mép sàn, nằm trong dải hẹp không ai bước tới. */
export function planter(b: Bag, x: number, z: number, along: "x" | "z", seed: number) {
	const rnd = dice(seed + 60), L = 1.7, at = (u: number, d: number): [number, number] => (along === "x" ? [x + u, z + d] : [x + d, z + u]);
	const w = along === "x" ? L : 0.27, d = along === "x" ? 0.27 : L, c = [C.concrete, C.linen, "#8f8c85"][seed % 3];
	b.box(w, 0.26, d, c, x, 0, z, { r: 0.04 }).box(w + 0.03, 0.06, d + 0.02, tone(c, 0.9), x, 0.21, z, { r: 0.02 });
	for (let i = 0; i < 9; i++) {
		const [px, pz] = at(-0.74 + i * 0.185, (rnd() - 0.5) * 0.06), r = 0.11 + rnd() * 0.045;
		b.ball(r, [C.leaf, C.leafDark, "#8fbf74"][i % 3], px, 0.3 + rnd() * 0.05, pz, { sy: 0.9 }, 6);
		if (i % 2) b.ball(0.036, [C.rose, C.mustard, C.white, C.coral][(i + seed) % 4], px + 0.03, 0.3 + r + 0.03, pz + 0.05, {}, 5).ball(0.03, [C.rose, C.mustard, C.white, C.coral][(i + seed) % 4], px - 0.06, 0.3 + r * 0.8, pz + 0.08, {}, 5);
	}
}

/** Chậu nhỏ trên bệ cửa sổ. */
export function sill(b: Bag, x: number, y: number, z: number, seed: number) {
	if (seed % 3 === 0) cactus(b, x, y, z, 0.85, seed);
	else if (seed % 3 === 1) plant(b, x, y, z, 0.42, 8, seed, PROJECTS[seed % 8]);
	else {
		pot(b, x, y, z, 0.08, 0.11, VN.china);
		for (let i = 0; i < 5; i++) b.cyl(0.006, 0.006, 0.16, C.leafDark, x + Math.sin(i * 2.4) * 0.05, y + 0.1, z + Math.cos(i * 2.4) * 0.05, 4).ball(0.035, [C.rose, C.mustard, C.white][i % 3], x + Math.sin(i * 2.4) * 0.05, y + 0.27, z + Math.cos(i * 2.4) * 0.05, {}, 6);
	}
}
