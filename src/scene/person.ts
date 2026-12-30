// Chuyển động của người: một lưới có xương cho mỗi người (một lần vẽ), tay chân tính bằng IK hai khúc.
// Mỗi động tác chỉ là một bộ số đích; mọi số đều là lò xo đuổi theo đích nên động tác nào cũng chuyển mượt sang động tác khác.
import * as THREE from "three";
import type { PersonView } from "../contract.ts";
import { HAMMOCK } from "../sim/layout.ts";
import { KID, type Actor, type Drink, type Pose } from "../sim/sim.ts";
import { PAINT } from "./geo.ts";
import { C } from "./palette.ts";
import { ARM_L, ARM_R, BONES, buildShape, COLLAR, dice, EYE_Y, FOOT_L, FOOT_R, FRONT, GLINT, HANG, HEAD_Y, LEG_L, LEG_R, LOWER, mix, MOUTH_AT, PACK, rollLook, SHIN, SKIRT, smooth, TAIL, THIGH, TIP, UPPER, type Look, type Shape } from "./person-look.ts";
import { CUP, pageSheet, prop, type Prop } from "./person-props.ts";
import { chase, Dangle, Spring, Swivel, wrap } from "./spring.ts";
export { HAIRS, HATS, lookKey, lump, OUTFITS, pickLook, rollLook, type Look } from "./person-look.ts";

const { sin, cos, abs, min, max, PI, exp, floor } = Math;
/** Thực tập sinh bằng đúng 70% nhân viên, cả người cùng một tỷ lệ. */
export const SMALL = 0.7;
const HIP = 0.77, WAIST = 0.04, SHOULDER_X = 0.235, SHOULDER_Y = 0.44, NECK = 0.55, ANKLE = 0.075, STRIDE = 1.2, PACE = 2.1;
const DESK_TOP = 0.82, BOARD = 0.755;
const frac = (x: number) => x - floor(x);

// ───────── Động tác ─────────

// Mỗi tay 7 số: x (ra ngoài), y, z, bám đầu, bám thế giới (cao độ thật, để chạm mặt bàn), khuỷu ra ngoài, khuỷu ra trước.
const L = 0, R = 7;
const [HX, HY, HZ, HPITCH, HYAW, HROLL, LEAN, TWIST, ROLL, NOD, LOOK, TILT, EYE, TALK, LIFT, KNEE, SIP, SET, PAGE, SPILL, HAMMOCKED, FL, FLy, FLz, FLp, FR, FRy, FRz, FRp, MUG, PAPER, BOOK, PHONE, TIN, TIPPED, BOX, LONG, COUNT] = Array.from({ length: 39 }, (_, i) => i + 14);
type Nums = Float32Array;
interface Ctx {
	a: Actor; /** Nhịp riêng của người này. */ t: number; /** Giờ chung, cho việc hai người phối hợp. */ g: number;
	sit: number; hip: number; scale: number; small: boolean; desk: boolean; kind: string; ear: number; /** Tay ôm đầu cách tâm đầu bao xa. */ bulk: number; /** Dáng nằm dọc và ngả ngang võng, tính một lần. */ wide: number; back: number[][]; lie?: Fit; loll?: Fit; cup: keyof typeof CUP;
	/** Đã ở động tác này bao lâu. */ age: number; phase: number; pace: number; odd: boolean; amount: number; gait: number;
}
/** Số ngẫu nhiên 0..1 giữ nguyên trong mỗi khoảng `period` giây, mỗi người một dãy riêng. */
const roll = (c: Ctx, period: number, salt: number) => frac(abs(sin((floor(c.t / period) + salt * 17.3) * 12.9898 + c.phase * 78.233)) * 43758.5453);
const BODY = 0, HEADS = 1, WORLD = 2;

function hand(T: Nums, i: number, space: number, x: number, y: number, z: number, out = 0.45, fwd = -0.4) {
	T[i] = x; T[i + 1] = y; T[i + 2] = z; T[i + 3] = space === HEADS ? 1 : 0; T[i + 4] = space === WORLD ? 1 : 0; T[i + 5] = out; T[i + 6] = fwd;
}
/** Bộ số gốc: đứng (hoặc ngồi) yên, tay buông (hoặc đặt trên đùi). */
function neutral(T: Nums, c: Ctx) {
	T.fill(0);
	T[EYE] = 1; T[KNEE] = 0.12;
	const k = c.sit;
	for (const i of [L, R]) hand(T, i, BODY, mix(0.3, 0.15, k), mix(-0.13, 0.075, k), mix(0.04, 0.27, k), mix(0.35, 0.6, k));
	T[FL] = T[FR] = mix(0.11, 0.125, k);
	T[FLy] = T[FRy] = mix(ANKLE, c.small ? c.hip - 0.36 : ANKLE, k);
	T[FLz] = T[FRz] = mix(0, c.small ? 0.36 : 0.42, k);
	if (k > 0.5) {
		// Ngồi lâu thì đổi thế: duỗi một chân, co chân, dạng rộng, ngả người, dồn hông.
		const r = roll(c, 27, 1), z = c.small ? 0.03 : 0.1;
		if (r < 0.28) { T[c.odd ? FLz : FRz] += z; T[c.odd ? FRz : FLz] -= z * 0.7; }
		else if (r < 0.5) { T[FL] = T[FR] = 0.08; T[FLz] = T[FRz] -= z * 0.8; if (!c.small) { T[FLp] = T[FRp] = 0.4; } }
		else if (r < 0.7) { T[FL] = 0.19; T[FR] = 0.18; }
		T[HX] = (roll(c, 27, 2) - 0.5) * 0.05; T[ROLL] = (roll(c, 27, 3) - 0.5) * 0.09; T[LEAN] = (roll(c, 27, 4) - 0.5) * 0.08;
	} else {
		// Đứng thì dồn trọng tâm sang một chân, vai nghiêng ngược hông.
		const s = roll(c, 6.5, 5) < 0.5 ? -1 : 1, w = 0.6 + 0.4 * roll(c, 6.5, 6);
		T[HX] = s * 0.05 * w; T[HROLL] = s * 0.055 * w; T[ROLL] = -s * 0.085 * w; T[TILT] = s * 0.05 * w; T[s > 0 ? FRz : FLz] = 0.05; T[s > 0 ? FR : FL] = 0.14;
	}
}
const each = (t: number, period: number, len: number) => frac(t / period) * period < len;
const wander = (O: Nums, c: Ctx, w: number, k: number) => {
	O[LOOK] += w * k * (sin(c.t * 0.5) * 0.6 + sin(c.t * 0.27 + 1) * 0.5);
	O[NOD] += w * k * 0.25 * sin(c.t * 0.37 + 2);
};
const breathe = (O: Nums, c: Ctx, w: number, speed = 1.7, k = 1) => { const s = sin(c.t * speed) * w * k; O[LEAN] -= s * 0.014; O[NOD] += s * 0.01; O[HY] += s * 0.003; O[L + 1] += s * 0.011; O[R + 1] += s * 0.011; };
const talk = (c: Ctx) => max(0, sin(c.t * 11) * 0.5 + sin(c.t * 7.3) * 0.5) * 0.9;
/** Đến lượt mình nói: hai người ở cặp ghế a/b thay nhau. */
const myTurn = (c: Ctx) => c.kind === "chat" ? (floor(c.g / 3.4) % 2 === 0) === c.a.spot!.id.endsWith("a") : each(c.t, 8, 5);

/** Lướt điện thoại: máy trước ngực, màn hình ngửa về mặt, hai ngón cái chạm kính. */
const scroll = (T: Nums, c: Ctx) => { const y = mix(0.2, 0.25, c.sit); hand(T, L, BODY, 0.062, y, 0.34, 0.75, -0.2); hand(T, R, BODY, 0.062, y - 0.012, 0.34, 0.75, -0.2); T[PHONE] = 1; T[NOD] = max(0.3, T[NOD]); T[EYE] = 0.8; };
const thumb = (O: Nums, c: Ctx, w: number) => { const k = w * O[PHONE] * (1 - O[L + 3]), u = frac(c.t / 1.9); O[R + 1] += k * 0.028 * sin(PI * smooth(u * 2.5)) * (u < 0.4 ? 1 : 0); O[NOD] += k * 0.03 * sin(c.t * 0.7); };
/** Tay cầm ly: đặt xuống bàn (hay cầm ngang ngực) rồi đưa lên miệng. */
const holdCup = (T: Nums, c: Ctx, sip: boolean) => {
	const k = CUP[c.cup];
	T[MUG] = 1;
	if (sip) { hand(T, R, HEADS, k.r + 0.05, 0.155 - k.drop, 0.46, 0.7, 0); T[SIP] = 1; T[NOD] = -0.12; T[EYE] = 0.25; }
	else if (c.desk) { hand(T, R, WORLD, CUP_X + c.scale * (k.r + 0.03), DESK_TOP + c.scale * k.foot + 0.02, CUP_Z, 0.7); T[SET] = 1; }
	else hand(T, R, BODY, k.r + 0.11, mix(0.15, 0.3, c.sit), 0.31, 0.6);
};
/** Ly đứng trên bàn ở đâu, so với chỗ ngồi: giữa bàn phím và xấp giấy. */
const CUP_X = 0.44, CUP_Z = 0.5;

const crouch = (T: Nums) => { T[HY] = -0.42; T[HZ] = -0.06; T[HPITCH] = 0.15; T[LEAN] += 0.38; T[NOD] = -0.22; T[KNEE] = 0.55; T[FL] = 0.15; T[FR] = 0.13; T[FLz] = 0.12; T[FRz] = -0.1; T[FRp] = 0.75; T[FLp] = 0.05; };

interface Fit { hy: number; hz: number; pitch: number; nod: number; fy: number; fz: number; /** Chân thòng: ra ngoài mép vải bao xa, bàn chân thấp tới đâu. */ side: number; low: number }
/** Đặt người khớp mặt vải: hạ hông, ngả lưng rồi ngả đầu tới khi mặt sau thật của từng phần vừa chạm vải. Trả số trong hệ của người (đã chia cỡ người). */
function settle(k: number, wide: number, across: boolean, back: number[][]): Fit {
	const s = { along: across ? 0 : 1, across: across ? 1 : 0, leg: 0 }, out = [0, 0, 0], one = (v: number) => min(1, max(-1, v));
	/** Độ cao mặt vải ở chỗ cách tâm võng `x` về bên và `d` về phía chân. */
	const cloth = (x: number, d: number) => {
		const u = one((across ? x : d) / HAMMOCK.half), z = across ? d : x;
		HAMMOCK.surface(u, z < 0 ? -1 : 1, s, out);
		HAMMOCK.surface(u, one(z / abs(out[2])), s, out);
		return out[1] + HAMMOCK.top;
	};
	/** Mặt sau của khúc `i`, khớp ở (d, y) và nghiêng `a` (0 là nằm phẳng), cách vải ít nhất bao nhiêu. */
	const gap = (i: number, d: number, y: number, a: number, top = 9) => {
		const P = back[i], w = i < 2 ? wide * k : k; let g = Infinity;
		for (let n = 0; n < P.length; n += 3) if (P[n + 1] < top) { const py = P[n + 1] * k, pz = P[n + 2] * w; g = min(g, y + py * sin(a) + pz * cos(a) - cloth(P[n] * w, d - py * cos(a) + pz * sin(a))); }
		return g + 0.012;
	};
	const long = (WAIST + NECK) * k;
	/** Tóc dài lót dưới lưng thì lưng kê lên theo, cho tóc lún nhẹ; ngả ngang thì cả đầu phải khỏi mép vải. */
	const locks = (d: number, y: number, a: number) => gap(2, d - NECK * k * cos(a), y + NECK * k * sin(a), across ? a + 0.5 : a, across ? 9 : 0.05) + (across ? 0.09 : 0.03);
	const lay = (i: number, d: number, y: number) => { let a = 0; while (a < 1.45 && (gap(i, d, y, a) < 0 || (i === 1 && locks(d, y, a) < 0))) a += 0.02; return a; };
	const d = across ? 0.43 - 0.36 * k : 0.04;
	let y = 0, a = 0.5;
	for (let n = 0; n < 4; n++) { y = cloth(0, d); while (gap(0, d, y, a) < 0) y += 0.004; a = lay(1, d - WAIST * k * cos(a), y + WAIST * k * sin(a)); }
	const h = max(across ? min(a + 0.5, 1.7) : 0, lay(2, d - long * cos(a), y + long * sin(a))), side = max(0.52, 0.54 / k);
	const fd = across ? 0.52 : d + 0.62 * k, fy = across ? max(0.13, cloth(0, 0.32) + (0.09 - SHIN) * k) : cloth(0, fd) + 0.13 * k;
	return { hy: (y - HAMMOCK.low) / k - 0.1, hz: d / k, pitch: a - PI / 2, nod: h - a, fy: fy / k, fz: fd / k, side, low: max(0.13, y - k * Math.sqrt(max(0.02, 0.44 - (side - 0.108) ** 2))) / k };
}
const recline = (T: Nums, f: Fit) => { T[HAMMOCKED] = 1; T[HY] = f.hy; T[HZ] = f.hz; T[HPITCH] = f.pitch; T[NOD] = f.nod; T[HX] = T[ROLL] = T[HROLL] = T[LEAN] = T[TILT] = 0; };

type Step = (N: Nums, c: Ctx, w: number) => void;
const none: Step = () => {};
/** [đích trôi tới, dao động nhanh cộng thêm theo độ đậm w]. */
const POSES: Record<Pose, [Step, Step]> = {
	stand: [none, (O, c, w) => { breathe(O, c, w); wander(O, c, w, 0.35); O[HROLL] += w * 0.03 * sin(c.t * 0.6); }],
	rest: [
		(T, c) => { T[LEAN] -= 0.06; if (c.sit > 0.5 && roll(c, 33, 7) < 0.55) scroll(T, c); else if (roll(c, 33, 8) < 0.4) { hand(T, L, BODY, 0.0, 0.1, 0.25, 1); hand(T, R, BODY, 0.02, 0.15, 0.245, 1); } },
		(O, c, w) => { breathe(O, c, w); wander(O, c, w * (1 - 0.7 * O[PHONE]), 0.45); thumb(O, c, w); },
	],
	walk: [
		(T, c) => {
			T[LEAN] += 0.07; T[HY] = -0.02; T[FL] = T[FR] = 0.09;
			// Vừa lấy đồ uống: cầm về bàn.
			if (c.a.drink && c.a.plan?.pose !== "brew" && c.a.plan?.pose !== "fill") holdCup(T, c, false);
			for (const i of WEIGHT) T[i] = 0;
		},
		(O, c, w) => {
			const u = c.gait, k = w * c.amount, swing = cos(u * 2 * PI), side = sin(u * 2 * PI), loose = c.pace;
			// Hông đưa sang chân đang trụ rồi hạ bên chân nhấc; vai xoay và nhún ngược lại, đầu giữ hướng nhìn.
			O[HX] += k * 0.032 * side * loose; O[HY] -= k * 0.026 * cos(u * 4 * PI);
			O[HYAW] -= k * 0.17 * swing; O[TWIST] += k * 0.33 * swing * loose; O[LOOK] -= k * 0.15 * swing;
			O[HROLL] += k * 0.045 * side; O[ROLL] -= k * 0.075 * side; O[TILT] += k * 0.03 * side; O[NOD] += k * 0.025 * cos(u * 4 * PI + 0.7);
			const l = k * (1 - O[BOX]), r = l * (1 - O[MUG]), up = 0.06 + 0.05 * abs(swing);
			O[L + 2] -= l * 0.26 * swing * loose; O[R + 2] += r * 0.26 * swing * loose;
			O[L + 1] += l * up; O[R + 1] += r * up; O[L] -= l * 0.04 * max(0, -swing); O[R] -= r * 0.04 * max(0, swing);
		},
	],
	think: [
		(T, c) => {
			const up = each(c.t, 6.5, 2.4);
			T[LEAN] += 0.17; T[ROLL] = 0.05;
			hand(T, R, HEADS, 0.055, -0.035, 0.27, 0.25, 0.5); hand(T, L, WORLD, 0.06, 0.9, 0.47, 0.9, 0);
			T[NOD] = up ? -0.22 : 0.06; T[LOOK] = up ? 0.32 : -0.05; T[TILT] = up ? 0.12 : -0.08;
		},
		(O, c, w) => { breathe(O, c, w); O[TILT] += w * 0.03 * sin(c.t * 1.1); },
	],
	flip: [
		(T, c) => {
			const y = c.sit > 0.5 ? 0.3 : 0.18, turn = frac(c.t / 2.8) < 0.24;
			hand(T, L, BODY, 0.15, y, 0.34, 0.6); hand(T, R, BODY, turn ? 0.04 : 0.15, y + (turn ? 0.24 : 0), turn ? 0.3 : 0.34, 0.6);
			T[PAPER] = 1; T[NOD] = 0.2; T[LEAN] += 0.02;
		},
		(O, c, w) => { breathe(O, c, w); const u = frac(c.t / 2.8); O[PAGE] = max(O[PAGE], u < 0.3 && w > 0.5 ? u / 0.3 : 0); O[LOOK] += w * 0.12 * sin(c.t * 2.2); },
	],
	shelf: [
		(T, c) => {
			const read = each(c.t, 7, 3.6);
			hand(T, R, BODY, 0.13, 0.19, 0.32, 0.6); T[BOOK] = 1;
			if (read) { hand(T, L, BODY, 0.13, 0.19, 0.32, 0.6); T[NOD] = 0.32; }
			else { hand(T, L, BODY, 0.38, 1.0, 0.36, 0.6, -0.2); T[LONG] = 0.25; T[NOD] = -0.28; T[LOOK] = 0.2; T[FLp] = T[FRp] = 0.3; T[HY] = 0.03; T[LEAN] += 0.05; }
		},
		(O, c, w) => { breathe(O, c, w); O[L] += w * O[NOD] * -0.12 * sin(c.t * 2.4); O[LOOK] += w * 0.1 * sin(c.t * 1.6); },
	],
	type: [
		(T, c) => { T[LEAN] += 0.1; T[NOD] = 0.06; 
			const y = c.small ? 0.89 : 0.915, u = frac(c.t / 41) * 41;
			hand(T, L, WORLD, 0.12, y, 0.5, 0.75); hand(T, R, WORLD, 0.12, y, 0.5, 0.75);
			// Thỉnh thoảng với chuột, xoa cằm nghĩ, vặn cổ cho đỡ mỏi.
			if (u > 9 && u < 13) { hand(T, R, WORLD, 0.42, y, 0.52, 0.8); T[LOOK] = -0.06; }
			else if (u > 22 && u < 25.5) { hand(T, R, HEADS, 0.055, -0.035, 0.27, 0.25, 0.5); T[TILT] -= 0.1; T[NOD] = -0.05; T[LEAN] += 0.04; }
			else if (u > 34 && u < 36.5) { T[TILT] = u < 35.2 ? 0.34 : -0.34; T[NOD] = 0.1; T[EYE] = 0; T[LEAN] -= 0.1; }
		},
		(O, c, w) => {
			// Gõ từng tràng rồi ngừng một nhịp nhìn lại.
			const go = w * (0.25 + 0.75 * smooth(sin(c.t * 0.9) * 3 + 2)), l = sin(c.t * 21), r = sin(c.t * 21 + 2.6 + 0.8 * sin(c.t * 3));
			const near = smooth(1 - abs(O[R] - 0.12) * 8) * (1 - O[R + 3]);
			O[L + 1] += go * 0.032 * max(0, l); O[R + 1] += go * near * 0.032 * max(0, r);
			O[L] += go * 0.03 * sin(c.t * 5.1); O[R] += go * 0.03 * sin(c.t * 6.3 + 1);
			O[NOD] += go * 0.018 * sin(c.t * 10.5); O[ROLL] += go * 0.012 * sin(c.t * 5.2); O[LOOK] += w * 0.13 * sin(c.t * 0.8);
			breathe(O, c, w);
		},
	],
	watch: [
		(T) => { T[LEAN] -= 0.17; T[NOD] = 0.1; hand(T, L, BODY, -0.1, 0.19, 0.235, 1.1, 0.25); hand(T, R, BODY, -0.12, 0.27, 0.225, 1.1, 0.25); },
		(O, c, w) => { breathe(O, c, w, 1.7, 1.6); O[NOD] += w * 0.13 * max(0, sin(c.t * 5)) * smooth(sin(c.t * 1.1) * 4 - 1); O[LOOK] += w * 0.1 * sin(c.t * 0.6); O[FRp] -= w * 0.25 * max(0, sin(c.t * 5)); },
	],
	globe: [
		(T) => { T[LEAN] += 0.13; hand(T, R, WORLD, 0.31, 0.9, 0.5, 0.6); hand(T, L, WORLD, 0.1, 0.9, 0.46, 0.85); },
		(O, c, w) => {
			breathe(O, c, w);
			O[R] += w * 0.045 * sin(c.t * 1.9) * sin(c.t * 0.7); O[R + 2] += w * 0.035 * sin(c.t * 2.6);
			O[LOOK] += w * 0.24 * sin(c.t * 1.25); O[NOD] += w * 0.09 * sin(c.t * 0.83);
		},
	],
	phone: [
		// Máy áp tai trái, khuỷu tay gập xuôi xuống, đầu ngả về phía máy; tay kia diễn tả theo lời nói hoặc nghỉ trên bàn.
		(T, c) => {
			T[PHONE] = 1; hand(T, L, HEADS, c.ear + 0.05, HEAD_Y - 0.1, 0.035, 0.75, 0.05); T[TILT] = -0.13; T[NOD] = 0.03; T[LEAN] -= 0.02;
			if (roll(c, 7, 9) < 0.55) hand(T, R, BODY, 0.24, 0.27, 0.31, 0.7); else if (c.desk) hand(T, R, WORLD, 0.16, 0.9, 0.46, 0.85);
		},
		(O, c, w) => {
			breathe(O, c, w);
			const say = smooth(sin(c.t * 0.8) * 3 + 1), free = w * (1 - O[R + 4]) * (0.3 + 0.7 * say);
			O[R] += free * 0.08 * sin(c.t * 2.7); O[R + 1] += free * 0.08 * sin(c.t * 3.9); O[R + 2] += free * 0.03 * sin(c.t * 2);
			O[TALK] += w * say * talk(c); O[NOD] += w * (0.05 * say * sin(c.t * 3.1) + 0.1 * (1 - say) * max(0, sin(c.t * 4.6))); O[LOOK] += w * 0.18 * sin(c.t * 0.9); O[TWIST] += w * 0.05 * sin(c.t * 0.7);
		},
	],
	raise: [
		(T) => { hand(T, L, BODY, 0.42, 1.5, 0.08, 0.8, -0.3); hand(T, R, BODY, 0.27, 0.05, 0.06, 1.3, -0.5); T[LONG] = 0.75; T[NOD] = -0.18; T[ROLL] = -0.07; T[TILT] = 0.04; T[TALK] = 0.75; },
		(O, c, w) => {
			// Vẫy tay liên tục; cứ một nhịp lại nhún rồi nhảy hai cái.
			const wave = sin(c.t * 11), u = frac(c.t / 1.7) * 1.7, hop = u < 0.8 ? abs(sin(u / 0.4 * PI)) : 0, dip = u < 0.8 ? 0.05 * cos(u / 0.4 * PI) ** 4 : 0;
			O[L] += w * 0.14 * wave; O[L + 1] -= w * 0.03 * abs(wave); O[ROLL] -= w * 0.03 * wave;
			O[LIFT] += w * 0.13 * hop; O[HY] -= w * dip; O[FLp] += w * 0.5 * hop; O[FRp] += w * 0.5 * hop;
			O[R + 1] += w * 0.03 * hop; O[TILT] += w * 0.05 * sin(c.t * 5.5);
		},
	],
	panic: [
		(T, c) => { T[LEAN] += 0.12; T[NOD] = 0.06; T[TALK] = 1; T[LONG] = 0.3; for (const i of [L, R]) hand(T, i, HEADS, 0.716 * c.bulk, HEAD_Y + 0.62 * c.bulk, 0.32 * c.bulk, 1, 0.2); },
		(O, c, w) => { O[LOOK] += w * 0.2 * sin(c.t * 9.5); O[TWIST] += w * 0.06 * sin(c.t * 4.7); O[LEAN] += w * 0.05 * sin(c.t * 2.1); O[HY] += w * 0.006 * sin(c.t * 38); O[TILT] += w * 0.05 * sin(c.t * 4.1); },
	],
	stretch: [
		(T) => { T[LEAN] -= 0.24; T[NOD] = -0.16; T[EYE] = 0; T[TALK] = 0.9; T[LONG] = 0.38; hand(T, L, BODY, 0.36, 1.24, 0, 0.8, -0.3); hand(T, R, BODY, 0.36, 1.24, 0, 0.8, -0.3); T[FLz] += 0.1; T[FRz] += 0.1; },
		(O, c, w) => { O[ROLL] += w * 0.1 * sin(c.t * 1.9); O[L + 1] += w * 0.03 * sin(c.t * 1.9); O[R + 1] -= w * 0.03 * sin(c.t * 1.9); O[L] += w * 0.012 * sin(c.t * 17); O[R] += w * 0.012 * sin(c.t * 17); },
	],
	drink: [
		(T, c) => { holdCup(T, c, frac(c.t / 7.5) * 7.5 < 2.1); T[LEAN] -= 0.04; },
		(O, c, w) => { breathe(O, c, w); wander(O, c, w * (1 - O[SIP]), 0.4); O[NOD] -= w * O[SIP] * 0.1 * sin(PI * smooth(frac(c.t / 7.5) * 4.2)); },
	],
	// Cà phê: bấm máy rồi chống hông đợi. Trà: một tay giữ cốc, tay kia nâng ấm rót.
	brew: [
		(T, c) => {
			T[LEAN] += 0.09; T[NOD] = 0.14;
			if (c.kind === "tea") { hand(T, L, WORLD, 0.13, 1.0, 0.5, 0.6); hand(T, R, WORLD, 0.1, each(c.t, 5, 3) ? 1.24 : 1.02, 0.5, 0.7); T[ROLL] += 0.05; }
			else if (each(c.t, 6, 1.8)) { hand(T, R, WORLD, 0.08, 1.24, 0.52, 0.6); hand(T, L, BODY, 0.27, 0.05, 0.06, 1.3, -0.5); }
			else { hand(T, R, BODY, 0.27, 0.05, 0.06, 1.3, -0.5); hand(T, L, WORLD, 0.24, 0.98, 0.46, 0.8); }
		},
		(O, c, w) => { breathe(O, c, w); O[LOOK] += w * 0.12 * sin(c.t * 0.8); O[FLp] += w * 0.14 * max(0, sin(c.t * 7)) * smooth(sin(c.t * 0.9) * 3); },
	],
	// Nước: kê bình dưới vòi. Tủ lạnh: mở cửa, cúi vào tìm rồi lấy ra.
	fill: [
		(T, c) => {
			if (c.kind === "fridge") { T[LEAN] += 0.3; T[NOD] = 0.05; T[HPITCH] = 0.12; hand(T, L, WORLD, 0.4, 1.15, 0.34, 0.9); hand(T, R, WORLD, 0.1, each(c.t, 3, 1.6) ? 1.05 : 0.8, 0.62, 0.5); T[LOOK] = each(c.t, 3, 1.6) ? 0.15 : -0.2; }
			else { T[LEAN] += 0.16; T[NOD] = 0.24; T[MUG] = 1; hand(T, R, WORLD, 0.1, 0.98, 0.46, 0.6); hand(T, L, WORLD, 0.14, 1.18, 0.5, 0.6); }
		},
		(O, c, w) => { breathe(O, c, w); O[LOOK] += w * 0.08 * sin(c.t * 0.9); },
	],
	// Một tay giữ hộp, tay kia bốc rồi vung nhẹ ra mặt nước.
	feed: [
		(T, c) => {
			const u = frac(c.t / 3.4), toss = u > 0.5 && u < 0.74;
			hand(T, L, BODY, 0.05, 0.12, 0.3, 0.8); T[TIN] = 1; T[NOD] = 0.3; T[LEAN] += toss ? 0.16 : 0.08;
			if (u < 0.5) hand(T, R, BODY, -0.01, u > 0.12 && u < 0.4 ? 0.19 : 0.25, 0.31, 0.9); else hand(T, R, BODY, 0.2, toss ? 0.24 : 0.12, toss ? 0.52 : 0.4, 0.6);
		},
		(O, c, w) => { breathe(O, c, w); O[LOOK] += w * 0.2 * sin(c.t * 0.6); const u = frac(c.t / 3.4); O[SPILL] = w > 0.6 && u > 0.6 && u < 0.78 ? (u - 0.6) / 0.18 : 0; },
	],
	// Ghế đá: chống tay ra sau ngắm hồ, hoặc chống cằm, hoặc lướt điện thoại.
	bench: [
		(T, c) => {
			const r = roll(c, 19, 11), seat = c.hip * c.scale - 0.03;
			if (r < 0.4) { T[LEAN] -= 0.2; hand(T, L, WORLD, 0.3, seat, -0.1, 0.8, -0.5); hand(T, R, WORLD, 0.3, seat, -0.1, 0.8, -0.5); T[FLz] += 0.14; T[FRz] += 0.1; T[FLp] = T[FRp] = -0.25; }
			else if (r < 0.7) { T[LEAN] += 0.42; hand(T, L, HEADS, 0.05, -0.05, 0.27, 0.35, 0.3); hand(T, R, BODY, 0.06, 0.03, 0.3, 0.9); T[NOD] = -0.18; }
			else { T[LEAN] += 0.1; scroll(T, c); }
		},
		(O, c, w) => { breathe(O, c, w); wander(O, c, w * (1 - O[PHONE]), 0.6); thumb(O, c, w); const s = sin(c.t * 1.9) * smooth(sin(c.t * 0.35) * 3); O[FLz] += w * 0.03 * s; O[FRz] -= w * 0.03 * s; },
	],
	// Hai người thay phiên: nghĩ, với tay nhấc quân, đặt xuống; người kia chờ và nhìn theo.
	chess: [
		(T, c) => {
			const span = 11, u = frac(c.g / span) * span, mine = (floor(c.g / span) & 1) === (c.a.spot?.id.endsWith("1") ? 1 : 0), n = floor(c.g / span), px = (frac(abs(sin(n * 7.7)) * 91) - 0.5) * 0.44, pz = 0.62 + frac(abs(sin(n * 3.1)) * 53) * 0.14;
			T[LEAN] += 0.24; T[NOD] = 0.26;
			hand(T, L, BODY, 0.12, 0.09, 0.29, 0.8);
			if (mine && u > 6 && u < 9.4) { T[LEAN] += 0.16; hand(T, R, WORLD, px + (u > 7.6 ? 0.1 : 0), BOARD + (u > 6.7 && u < 7.3 || u > 8.2 ? 0.05 : 0.17), pz + (u > 7.6 ? 0.07 : 0), 0.6); }
			else if (mine) { hand(T, R, HEADS, 0.055, -0.035, 0.27, 0.3, 0.4); T[TILT] = -0.08; }
			else if (roll(c, 9, 12) < 0.5) { hand(T, R, BODY, 0.1, 0.11, 0.29, 0.8); T[LEAN] -= 0.14; T[NOD] = 0.12; }
			else { hand(T, L, BODY, -0.1, 0.19, 0.235, 1.1, 0.25); hand(T, R, BODY, -0.12, 0.27, 0.225, 1.1, 0.25); T[LEAN] -= 0.2; }
		},
		(O, c, w) => { breathe(O, c, w); O[LOOK] += w * 0.12 * sin(c.t * 0.9); O[NOD] += w * 0.03 * sin(c.t * 0.6); O[FLp] += w * 0.16 * max(0, sin(c.t * 6)) * smooth(sin(c.t * 0.6) * 4 - 2); },
	],
	// Nằm dọc võng: mông ở chỗ trũng nhất, lưng ngả dài theo vải, đầu tựa cao dần, chân duỗi lên phía kia; có lúc thòng một chân xuống đẩy.
	hammock: [
		(T, c) => {
			const f = (c.lie ??= settle(c.scale, c.wide, false, c.back)), leg = c.a.sling?.leg ?? 0, r = roll(c, 26, 13);
			recline(T, f); T[EYE] = r < 0.6 ? 0 : 0.8;
			T[FL] = 0.1; T[FR] = mix(0.09, f.side, leg); T[FLy] = f.fy; T[FRy] = mix(f.fy, f.low, leg); T[FLz] = f.fz; T[FRz] = mix(f.fz - 0.05, f.hz + 0.2, leg); T[FLp] = -1.05; T[FRp] = mix(-1.05, 0.25, leg); T[KNEE] = mix(0.1, 0.8, leg);
			if (r > 0.8) { scroll(T, c); for (const i of [L, R]) { T[i + 1] = 0.13; T[i + 2] = 0.37; } }
			else { if (c.odd) { hand(T, L, HEADS, 0.29, 0.3, -0.3, 1.2, 0.4); T[TILT] = -0.06; } else hand(T, L, BODY, -0.02, 0.12, 0.23, 1); hand(T, R, BODY, 0.0, 0.08, 0.235, 1, 0.5); }
			T[L + 6] = max(0.5, T[L + 6]); T[R + 6] = 0.5; // khuỷu tay nằm trên vải
		},
		(O, c, w) => { const s = sin(c.t * 1.2) * w; for (const i of [L, R]) if (O[i + 3] < 0.5) O[i + 2] += 0.012 * s; O[NOD] += 0.015 * s; O[FLp] += w * 0.1 * sin(c.t * 1.7) * smooth(sin(c.t * 0.4) * 3); thumb(O, c, w); },
	],
	// Ngả ngang võng: lưng tựa vào vải ôm lên vai, chân thả qua mép trước, mũi chân đẩy cho đưa.
	lounge: [
		(T, c) => {
			const f = (c.loll ??= settle(c.scale, c.wide, true, c.back)), r = roll(c, 23, 14);
			recline(T, f);
			T[FL] = 0.12; T[FR] = 0.11; T[FLy] = T[FRy] = f.fy; T[FLz] = f.fz; T[FRz] = f.fz + 0.04; T[FLp] = 0.5; T[FRp] = 0.4; T[KNEE] = 0.15;
			if (c.a.mode !== "at") { hand(T, L, BODY, 0.2, 0.07, 0.26, 0.8); hand(T, R, BODY, 0.2, 0.07, 0.26, 0.8); }
			else if (r < 0.5) scroll(T, c);
			else { T[EYE] = r < 0.75 ? 0 : 0.8; T[NOD] -= 0.2; hand(T, L, BODY, 0.0, 0.1, 0.25, 1); hand(T, R, BODY, 0.02, 0.15, 0.245, 1); }
		},
		(O, c, w) => { breathe(O, c, w, 1.4); thumb(O, c, w); O[LOOK] += w * 0.08 * sin(c.t * 0.5); O[FLz] += w * 0.03 * sin(c.g * 1.25); O[FRz] += w * 0.03 * sin(c.g * 1.25); },
	],
	sofa: [
		(T, c) => {
			T[LEAN] -= 0.26; T[NOD] = 0.34; T[HZ] = 0.05; T[FLz] += 0.12; T[FRz] += 0.04; if (c.small) { T[FLy] = T[FRy] = c.hip - 0.06; T[FLz] = 0.66; T[FRz] = 0.62; T[FLp] = T[FRp] = -0.5; }
			if (c.odd) scroll(T, c); else { T[BOOK] = 1; hand(T, L, BODY, 0.14, 0.21, 0.31, 0.7); hand(T, R, BODY, 0.14, 0.21, 0.31, 0.7); }
		},
		(O, c, w) => { breathe(O, c, w); thumb(O, c, w); O[LOOK] += w * 0.09 * sin(c.t * 1.3); O[FLp] -= w * 0.18 * max(0, sin(c.t * 3)); O[NOD] += w * 0.04 * sin(c.t * 0.5); },
	],
	chat: [
		(T, c) => {
			const me = myTurn(c), y = c.sit > 0.5 ? 0.12 : 0;
			if (me) { hand(T, L, BODY, 0.22, 0.26 + y, 0.3, 0.7); hand(T, R, BODY, 0.25, 0.2 + y, 0.29, 0.7); T[LEAN] += 0.06; }
			else { hand(T, L, BODY, 0.03, 0.05 + y, 0.26, 0.9); hand(T, R, BODY, 0.03, 0.03 + y, 0.27, 0.9); T[TILT] = 0.09; }
			T[SIP] = 0;
		},
		(O, c, w) => {
			breathe(O, c, w);
			// Tay đang giơ lên thì mới múa, buông xuống thì gật gù nghe.
			const me = smooth((O[L] - 0.05) / 0.15);
			O[L + 1] += w * me * 0.09 * sin(c.t * 4.3); O[L] += w * me * 0.05 * sin(c.t * 3.1); O[R + 1] += w * me * 0.08 * sin(c.t * 3.7 + 1.5); O[R] += w * me * 0.05 * sin(c.t * 2.9);
			O[TALK] += w * me * talk(c); O[NOD] += w * (me * 0.06 * sin(c.t * 4.6) + (1 - me) * 0.13 * max(0, sin(c.t * 5.2)) * smooth(sin(c.t * 1.5) * 3)); O[TWIST] += w * me * 0.08 * sin(c.t * 2.1);
			O[HROLL] += w * (1 - c.sit) * 0.03 * sin(c.t * 0.9);
		},
	],
	gaze: [
		(T) => { hand(T, L, BODY, 0.03, 0.02, -0.25, 1.1, -0.5); hand(T, R, BODY, 0.03, -0.03, -0.25, 1.1, -0.5); T[NOD] = -0.12; T[LEAN] -= 0.03; },
		(O, c, w) => { breathe(O, c, w); const s = max(0, sin(c.t * 0.9)) ** 2; O[FLp] += w * 0.35 * s; O[FRp] += w * 0.35 * s; O[HY] += w * 0.045 * s; wander(O, c, w, 0.4); },
	],
	pet: [
		(T, c) => { crouch(T); const low = c.a.pet?.kind === "turtle"; hand(T, R, WORLD, 0.02, low ? 0.24 : c.a.pet?.kind === "dog" ? 0.56 : 0.4, 0.6, 0.6); hand(T, L, BODY, 0.2, 0.09, 0.34, 0.9); if (low) T[LEAN] += 0.12; },
		(O, c, w) => {
			// Vuốt dọc một hồi rồi gãi nhẹ tại chỗ.
			const u = c.t * 2.6, rub = smooth(sin(c.t * 0.55) * 4 + 1.5);
			O[R + 2] += w * rub * 0.12 * sin(u); O[R + 1] += w * (rub * 0.035 * cos(u) + (1 - rub) * 0.012 * sin(c.t * 14)); O[R] += w * (1 - rub) * 0.025 * cos(c.t * 14);
			O[LEAN] += w * 0.03 * sin(u); O[TILT] += w * 0.1 * sin(c.t * 1.1); O[TALK] += w * 0.5 * talk(c) * smooth(sin(c.t * 0.7) * 3 - 1); breathe(O, c, w);
		},
	],
	// Cho ăn: ngồi xổm, nghiêng hộp rót hạt, rồi chống tay lên gối xem nó ăn. Rùa thì chìa lá rau.
	serve: [
		(T, c) => {
			crouch(T);
			const leaf = c.a.pet?.kind === "turtle", pour = !leaf && c.age > 0.7 && c.age < 2.6;
			if (leaf) { hand(T, R, WORLD, 0.0, 0.2, 0.42, 0.6); T[LEAN] += 0.12; hand(T, L, BODY, 0.2, 0.09, 0.34, 0.9); }
			else { hand(T, L, WORLD, 0.05, pour ? 0.4 : 0.5, 0.42, 0.7); T[TIN] = c.age < 3.4 ? 1 : 0; T[TIPPED] = pour ? 1 : 0; hand(T, R, BODY, 0.19, 0.08, 0.34, 0.9); if (c.age > 3.4) hand(T, L, BODY, 0.2, 0.09, 0.34, 0.9); }
		},
		(O, c, w) => { breathe(O, c, w); O[TILT] += w * 0.1 * sin(c.t * 0.9); O[SPILL] = O[TIPPED] > 0.7 ? frac(c.t * 2.4) : 0; O[TALK] += w * 0.4 * talk(c) * smooth(sin(c.t * 0.6) * 3 - 1.5); },
	],
	// Gọi chó: khom người, vỗ hai tay từng hồi, xen lúc chống gối chờ.
	coax: [
		(T, c) => {
			T[LEAN] += 0.34; T[NOD] = -0.24; T[HY] = -0.07; T[KNEE] = 0.35; T[TALK] = 0.5;
			if (each(c.t, 3.6, 2)) { hand(T, L, BODY, 0.05, 0.22, 0.4, 0.8); hand(T, R, BODY, 0.05, 0.22, 0.4, 0.8); } else { hand(T, L, BODY, 0.16, -0.08, 0.24, 0.9); hand(T, R, BODY, 0.16, -0.08, 0.24, 0.9); }
		},
		(O, c, w) => { const clap = w * smooth((O[L + 1] - 0.1) * 12) * (0.5 + 0.5 * sin(c.t * 15)); O[L] += 0.09 * clap; O[R] += 0.09 * clap; O[HY] += w * 0.012 * sin(c.t * 7.5); breathe(O, c, w); O[TALK] += w * talk(c) * 0.4; },
	],
	// Ném bóng: vặn người vung tay ra sau, rồi cả thân quật theo tay.
	aim: [
		(T) => { T[LEAN] = -0.14; T[TWIST] = -0.62; T[LOOK] = 0.55; T[HROLL] = 0.05; T[FLz] = 0.2; T[FRz] = -0.12; hand(T, R, BODY, 0.36, 0.62, -0.2, 1, -0.6); hand(T, L, BODY, 0.2, 0.42, 0.38, 0.7); T[HZ] = -0.06; },
		(O, c, w) => breathe(O, c, w),
	],
	throw: [
		(T, c) => { const done = c.age > 0.35; T[LEAN] = done ? 0.2 : 0.34; T[TWIST] = done ? 0.3 : 0.5; T[LOOK] = done ? -0.2 : -0.4; T[FLz] = 0.2; T[FRz] = -0.14; T[FRp] = 0.4; T[HZ] = 0.08; T[TALK] = 0.7; hand(T, R, BODY, done ? -0.02 : 0.08, done ? 0.12 : 0.55, done ? 0.36 : 0.5, 0.6); hand(T, L, BODY, 0.36, 0.05, -0.1, 0.8, -0.5); },
		(O, c, w) => breathe(O, c, w),
	],
	sleep: [
		(T) => { T[EYE] = 0; T[LEAN] += 0.6; T[NOD] = -0.18; T[LOOK] = 1.48; T[TILT] = 0.33; hand(T, L, WORLD, -0.1, 0.9, 0.7, 1.3, 0.1); hand(T, R, WORLD, -0.05, 0.9, 0.56, 1.3, 0.1); },
		(O, c, w) => { O[LEAN] += w * 0.022 * sin(c.t * 1.25); O[NOD] -= w * 0.012 * sin(c.t * 1.25); },
	],
	nap: [
		(T, c) => { T[EYE] = 0; T[LEAN] -= 0.3; T[NOD] = 0.16; T[TILT] = 0.3; T[TALK] = 0.25; T[HZ] = 0.06; T[FLz] += 0.12; T[FRz] += 0.05; if (c.small) { T[FLy] = T[FRy] = c.hip - 0.06; T[FLz] = 0.66; T[FRz] = 0.62; T[FLp] = T[FRp] = -0.5; } hand(T, L, BODY, 0.0, 0.1, 0.25, 1); hand(T, R, BODY, 0.02, 0.15, 0.245, 1); },
		(O, c, w) => { const s = sin(c.t * 1.25) * w; O[LEAN] += 0.02 * s; O[L + 2] += 0.014 * s; O[R + 2] += 0.014 * s; O[TALK] += 0.12 * s; O[NOD] += 0.03 * s; },
	],
	listen: [
		(T, c) => {
			T[LEAN] += 0.05;
			if (c.sit > 0.5) { hand(T, L, WORLD, 0.04, 0.9, 0.47, 0.9); hand(T, R, WORLD, 0.05, 0.9, 0.45, 0.9); }
			else { hand(T, L, BODY, 0.02, 0.0, 0.25, 0.9); hand(T, R, BODY, 0.02, -0.03, 0.255, 0.9); }
		},
		(O, c, w) => { breathe(O, c, w); O[NOD] += w * 0.15 * max(0, sin(c.t * 5.4)) * smooth(sin(c.t * 1.3) * 3 - 0.6); O[TILT] += w * 0.08 * sin(c.t * 0.6); O[LOOK] += w * 0.2 * sin(c.t * 0.43); },
	],
	pack: [
		(T) => { T[LEAN] += 0.2; T[NOD] = 0.2; hand(T, L, WORLD, 0.17, 0.98, 0.5, 0.7); hand(T, R, WORLD, 0.17, 0.98, 0.5, 0.7); },
		(O, c, w) => {
			const u = c.t * 6.5;
			O[L] += w * 0.09 * cos(u); O[L + 1] += w * 0.06 * sin(u); O[R] -= w * 0.09 * cos(u + 1.2); O[R + 1] += w * 0.06 * sin(u + 1.2);
			O[LOOK] += w * 0.3 * sin(c.t * 3); O[TWIST] += w * 0.12 * sin(c.t * 3);
		},
	],
	puzzled: [
		(T, c) => { T[LONG] = 0.35; hand(T, L, HEADS, 0.61 * c.bulk, HEAD_Y + 0.71 * c.bulk, 0.35 * c.bulk, 1, 0.1); hand(T, R, WORLD, 0.12, 0.9, 0.46, 0.8); T[TILT] = -0.24; T[NOD] = -0.05; T[LEAN] += 0.04; },
		(O, c, w) => { const s = smooth(sin(c.t * 1.2) * 4 + 1.5); O[L] += w * s * 0.035 * sin(c.t * 15); O[L + 2] += w * s * 0.02 * cos(c.t * 15); O[LOOK] += w * 0.2 * sin(c.t * 0.8); breathe(O, c, w); },
	],
};
const NAMES = Object.keys(POSES) as Pose[];
/** Mấy số của thế đứng dồn trọng tâm; đang đi thì bỏ. */
const WEIGHT = [HX, HROLL, ROLL, TILT, FLz, FRz];
/** Động tác nào còn rảnh mắt để nhìn người đi ngang, và nhìn theo nhiều tới đâu. */
const GLANCE: Partial<Record<Pose, number>> = { stand: 1, rest: 0.8, walk: 0.7, flip: 0.5, type: 0.55, watch: 0.8, globe: 0.4, lounge: 0.7, phone: 0.8, drink: 0.8, brew: 0.7, fill: 0.4, feed: 0.4, bench: 0.9, chess: 0.35, sofa: 0.6, chat: 1, listen: 1, gaze: 0.5, puzzled: 0.4, shelf: 0.3, think: 0.3, coax: 1, throw: 1, aim: 0.5 };

// ───────── Dựng xương ─────────

// Lambert riêng cho người, để không phải đổi chương trình tô qua lại giữa lưới có xương và không xương.
const FLESH = PAINT.clone();
/** Vật liệu đổ bóng riêng cho lưới có xương, cùng lý do. */
export const FLESH_SHADOW = new THREE.MeshDepthMaterial();
const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0), IDENTITY = new THREE.Matrix4();
const E = new THREE.Euler(0, 0, 0, "YXZ"), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
const shoulder = new THREE.Vector3(), goal = new THREE.Vector3(), tmp = new THREE.Vector3(), pole = new THREE.Vector3(), axis = new THREE.Vector3(), elbow = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();

/** Xoay khúc xương để -Y chạy từ `from` tới `to`, trục Z về phía `front`. */
function aim(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3) {
	by.subVectors(from, to).normalize();
	bx.crossVectors(by, front);
	if (bx.lengthSq() < 1e-6) bx.crossVectors(by, X);
	bx.normalize();
	bz.crossVectors(bx, by);
	bone.position.copy(from);
	bone.quaternion.setFromRotationMatrix(M.makeBasis(bx, by, bz));
}
/** IK hai khúc: khớp giữa luôn gập về phía `pole`; `face` là 1 (đầu gối) hay -1 (khuỷu tay) để mặt trước khúc xương quay đúng hướng. Trả `to` về trong tầm với. */
function limb(a: THREE.Bone, b: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, face: number) {
	axis.subVectors(to, from);
	const far = axis.length() || 1e-4, d = min(max(far, 0.16), (l1 + l2) * 0.998);
	axis.divideScalar(far);
	to.copy(from).addScaledVector(axis, d);
	pole.addScaledVector(axis, -pole.dot(axis)).normalize();
	const along = (d * d + l1 * l1 - l2 * l2) / (2 * d), side = Math.sqrt(max(0, l1 * l1 - along * along));
	elbow.copy(from).addScaledVector(axis, along).addScaledVector(pole, side);
	pole.multiplyScalar(face);
	aim(a, from, elbow, pole);
	aim(b, elbow, to, pole);
}

/** Dáng đầy đủ từ một hạt giống hoặc từ vài món chọn sẵn. */
const dress = (who: number | Partial<Look>): Look => typeof who === "number" ? rollLook(who) : { ...rollLook(who.seed ?? 1), ...who };

/**
 * `who`: hạt giống, hoặc một phần `Look` (món nào không ghi thì bốc theo `seed`). `small`: thực tập sinh, đeo dây thẻ màu `mark` (màu áo người giao việc).
 * `update` chỉ đọc của Actor: x, z, y, yaw, pose, mode, spot, carry, drink, plan, watch; người không phải nhân viên dùng `newActor` trong sim.ts rồi tự đổi mấy số ấy.
 */
export function makePerson(who: number | Partial<Look>, small = false, mark?: string): PersonView & { look: Look } {
	const look = dress(who);
	if (small) look.beard = "none";
	const shape: Shape = buildShape(look, small ? mark ?? C.clay : undefined), { geometry } = shape, wide = look.wide;
	const root = new THREE.Group(), bones = Array.from({ length: BONES }, () => new THREE.Bone());
	const mesh = new THREE.SkinnedMesh(geometry, FLESH), skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
	const scale = (small ? SMALL : 1) * look.tall, r = dice(look.seed + 77);
	root.scale.setScalar(scale);
	root.add(mesh);
	mesh.add(...bones);
	mesh.bind(skeleton, IDENTITY);
	mesh.frustumCulled = false;
	mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.5); // có sẵn thì Three không tính lại từ các đỉnh đã bỏ khỏi RAM
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.customDepthMaterial = FLESH_SHADOW;
	const held: Partial<Record<Prop, THREE.Mesh>> = {};
	const c: Ctx = { a: null!, t: 0, g: 0, sit: 0, hip: HIP, scale, small, desk: false, kind: "", ear: shape.ear, bulk: min(0.56, shape.bulk), wide, back: shape.back, cup: "mug", age: 0, phase: r() * 40, pace: 0.86 + r() * 0.28, odd: r() < 0.5, amount: 0, gait: r() };
	const T = new Float32Array(COUNT), cur = new Float32Array(COUNT), vel = new Float32Array(COUNT), O = new Float32Array(COUNT), weight = new Float32Array(NAMES.length);
	const [hips, torso, skull, eyes, mouth] = bones, palms = [new THREE.Vector3(), new THREE.Vector3()], bends = [new THREE.Vector3(), new THREE.Vector3()];
	// Thân theo sau vị trí của bộ não bằng lò xo: đi, dừng, vào cua đều có đà. Bàn chân đặt xuống đâu thì đứng yên ở đó cho tới bước sau.
	const px = new Spring(), pz = new Spring(), yaw = new Swivel(), low = new Spring(), hipY = new Spring(), push = new Spring(), bank = new Spring(), gaze = new Spring(), eyeX = new Spring(), eyeY = new Spring();
	const feet = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, fx: 0, fz: 0, fyaw: 0, k: -1, time: 0.24, pitch: 0, rise: 0 }));
	const hung = Array.from({ length: BONES }, () => new Dangle());
	let moving = false, seat = 0.44, cy = 1, sy = 0, cup: Drink | null = null, cupLeft = 0;
	let fresh = true, blinkAt = 1 + r() * 3, blink = 0, glanceAt = 0, ex = 0, ey = 0, page: THREE.Mesh | undefined, was: Pose | "" = "";

	/** Đồ cầm tay chỉ tạo khi dùng tới; co về 0 thì ẩn hẳn. */
	const show = (i: Prop, k: number): THREE.Mesh | null => {
		let m = held[i];
		if (k < 0.02) { if (m) m.visible = false; return null; }
		if (!m) { m = held[i] = new THREE.Mesh(prop(i), PAINT); m.castShadow = i === "box"; root.add(m); }
		m.visible = true;
		m.scale.setScalar(min(1, k));
		return m;
	};

	const localX = (x: number, z: number) => (cy * (x - px.x) - sy * (z - pz.x)) / scale, localZ = (x: number, z: number) => (sy * (x - px.x) + cy * (z - pz.x)) / scale;

	/** Bước chân: đang đi thì theo nhịp quãng đường, đứng thì chỉ bước khi chân lệch khỏi chỗ đứng. */
	function tread(dt: number, dist: number, speed: number) {
		const long = STRIDE * scale * (0.45 + 0.55 * min(1, speed / PACE)), beat = moving ? dist / long : 0, dx = px.v / (speed || 1), dz = pz.v / (speed || 1);
		c.gait += beat;
		for (let n = 0; n < 2; n++) {
			const s = n ? -1 : 1, f = n ? FR : FL, foot = feet[n], p = frac(c.gait + n * 0.5), air = moving && p >= 0.5;
			const lx = s * O[f] * scale, lz = O[f + 2] * scale, hx = px.x + cy * lx + sy * lz, hz = pz.x - sy * lx + cy * lz, hy = yaw.x + s * (0.12 + O[KNEE] * 0.5);
			// Chân nhấc khỏi sàn (nhảy, ghế cao hơn chân thực tập sinh) thì đi theo người.
			if (fresh || O[LIFT] > 0.03 || O[f + 1] > ANKLE + 0.06) { foot.x = hx; foot.z = hz; foot.yaw = hy; foot.k = -1; foot.pitch = foot.rise = 0; continue; }
			const off = Math.hypot(hx - foot.x, hz - foot.z), twist = abs(wrap(hy - foot.yaw));
			let began = false;
			// Bị bỏ lại quá xa (vừa đứng dậy đã đi) thì bước ngay, không đợi nhịp.
			const behind = off > (moving ? 0.44 : 0.3) * scale;
			if (foot.k < 0 && (air || behind || (!moving && feet[1 - n].k < 0 && (off > 0.06 * scale || twist > 0.4)))) {
				foot.k = air ? min(0.9, (p - 0.5) * 2) : 0; foot.time = air ? 9 : max(0.13, 0.25 - off * 0.2); foot.fx = foot.x; foot.fz = foot.z; foot.fyaw = foot.yaw; began = true;
			}
			let pitch = 0;
			if (foot.k >= 0) {
				if (!air) foot.time = min(foot.time, 0.24);
				if (!began || !air) foot.k += max(air ? beat * 2 : 0, dt / foot.time);
				const k = min(1, foot.k), e = smooth(k), left = (1 - k) * (foot.time < 1 ? foot.time : long / 2 / max(0.4, speed)), ahead = moving ? long / 4 : 0;
				foot.x = mix(foot.fx, hx + px.v * left + dx * ahead, e); foot.z = mix(foot.fz, hz + pz.v * left + dz * ahead, e);
				foot.yaw = foot.fyaw + wrap(hy - foot.fyaw) * e;
				foot.rise = (moving ? 0.13 : min(0.07, 0.03 + off * 0.2)) * sin(PI * k);
				pitch = moving ? mix(0.75, -0.3, smooth(k * 1.15)) : 0.2 * sin(PI * k);
				if (k === 1) { foot.k = -1; foot.rise = 0; }
			} else if (moving) pitch = p < 0.12 ? -0.3 * (1 - p / 0.12) : 0.75 * smooth((p - 0.33) / 0.17);
			foot.pitch += (pitch - foot.pitch) * (1 - exp(-32 * dt));
		}
	}

	/** Treo một vật vào `at`: đầu mút rũ theo `rest` (đã ở `goal`), trễ theo lò xo, góc trước sau bị chặn trong [lo, hi] theo khung `body` nên không lọt vào thân. */
	function hangs(i: number, len: number, w: number, damp: number, body: THREE.Quaternion, lo: number, hi: number, dt: number) {
		const d = hung[i], bone = bones[i];
		goal.normalize().multiplyScalar(len).add(shoulder).multiplyScalar(scale);
		const gx = px.x + cy * goal.x + sy * goal.z, gz = pz.x - sy * goal.x + cy * goal.z;
		if (fresh) d.set(gx, goal.y, gz); else d.to(gx, goal.y, gz, w, damp, dt);
		tmp.set(localX(d.x.x, d.z.x), d.y.x / scale, localZ(d.x.x, d.z.x)).sub(shoulder).applyQuaternion(Q.copy(body).invert()).normalize();
		const side = min(0.5, max(-0.5, tmp.x)), ang = min(hi, max(lo, Math.atan2(tmp.z, -tmp.y))), flat = Math.sqrt(1 - side * side);
		goal.set(side, -flat * cos(ang), flat * sin(ang)).applyQuaternion(body).multiplyScalar(len).add(shoulder);
		aim(bone, shoulder, goal, pole.set(0, 0, 1).applyQuaternion(body));
	}
	/** Hướng rũ: `k` phần theo trọng lực, còn lại theo khung `body` (nghiêng ra sau `back`). */
	const down = (body: THREE.Quaternion, k: number, back = 0) => { goal.set(0, -1, back).applyQuaternion(body).multiplyScalar(1 - k); goal.y -= k; };
	function sway(dt: number) {
		const lying = min(1, O[HAMMOCKED]); // tóc, váy ép theo thân, không rũ xuyên qua vải võng
		if (shape.tail) {
			shoulder.set(0, HEAD_Y + 0.17, -0.42).applyQuaternion(skull.quaternion).add(skull.position);
			down(skull.quaternion, 0.6, -0.15);
			bones[TAIL].scale.z = bones[TIP].scale.z = mix(1, 0.5, lying);
			hangs(TAIL, 0.35, 10, 0.3, skull.quaternion, mix(-1.3, -0.05, lying), -0.04, dt);
			shoulder.copy(goal);
			down(bones[TAIL].quaternion, 0.4);
			hangs(TIP, 0.16, 13, 0.25, bones[TAIL].quaternion, mix(-0.7, 0, lying), 0.5, dt);
		}
		if (shape.mane) {
			shoulder.set(0, HEAD_Y - 0.09, -0.235).applyQuaternion(skull.quaternion).add(skull.position);
			down(skull.quaternion, 0.75, -0.1);
			// Mặt lưng ở z = -0.17: gốc tóc nhích tới trước thì tóc xòe ra sau cho khỏi lọt vào lưng.
			tmp.subVectors(shoulder, torso.position).applyQuaternion(Q.copy(torso.quaternion).invert());
			bones[TAIL].scale.z = mix(1, 0.4, lying);
			hangs(TAIL, 0.35, 10, 0.4, torso.quaternion, mix(-1, -0.02, lying), Math.asin(max(-0.8, min(0.1, (-0.225 - tmp.z) / 0.35))), dt);
		}
		if (shape.hem) {
			shoulder.copy(hips.position); bones[SKIRT].scale.z = mix(1, 0.62, lying);
			down(hips.quaternion, 0.7 * (1 - lying));
			hangs(SKIRT, 0.27, 13, 0.35, hips.quaternion, -0.14, 0.14, dt);
		}
		if (shape.apron) {
			// Đùi đẩy tạp dề ra trước; ngồi thì tạp dề trải trên đùi.
			let fore = -1;
			for (let leg = LEG_L; leg <= LEG_R; leg += LEG_R - LEG_L) {
				tmp.subVectors(bones[leg + 1].position, bones[leg].position).applyQuaternion(Q.copy(hips.quaternion).invert());
				fore = max(fore, Math.atan2(tmp.z, -tmp.y));
			}
			shoulder.copy(hips.position);
			down(hips.quaternion, 0.8);
			hangs(FRONT, 0.3, 9, 0.3, hips.quaternion, max(-0.05, fore - 0.06), 1.7, dt);
		}
		if (shape.neck) {
			shoulder.set(0, COLLAR.y, COLLAR.z * wide).applyQuaternion(torso.quaternion).add(torso.position);
			down(torso.quaternion, 0.9);
			hangs(HANG, 0.31, 10, 0.2, torso.quaternion, 0, 0.75, dt);
		}
	}

	function solve(ease: number, dt: number) {
		// Hai bàn chân đang trụ xa nhau thì hông tự hạ xuống cho chân với tới.
		let top = c.hip + O[HY];
		for (let n = 0; n < 2; n++) if (feet[n].k < 0) {
			const s = n ? -1 : 1, x = localX(feet[n].x, feet[n].z) - s * 0.108 - O[HX], z = localZ(feet[n].x, feet[n].z) - O[HZ];
			top = min(top, mix(max(0.62, Math.sqrt(max(0.02, 0.48 - x * x - z * z)) + ANKLE + max(0, 0.14 * sin(feet[n].pitch))), 9, c.sit));
		}
		hips.position.set(O[HX], top + O[LIFT], O[HZ]);
		hips.quaternion.setFromEuler(E.set(O[HPITCH], O[HYAW], O[HROLL]));
		torso.position.set(0, WAIST, 0).applyQuaternion(hips.quaternion).add(hips.position);
		torso.quaternion.copy(hips.quaternion).multiply(Q.setFromEuler(E.set(O[LEAN], O[TWIST], O[ROLL])));
		skull.position.set(0, NECK, 0).applyQuaternion(torso.quaternion).add(torso.position);
		skull.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(O[NOD], O[LOOK], O[TILT])));
		// Lồng ngực phồng theo hơi thở.
		const air = 1 + 0.022 * sin(c.t * 1.7);
		bones[PACK].position.copy(torso.position); bones[PACK].quaternion.copy(torso.quaternion);
		bones[PACK].scale.setScalar(max(0.001, 1 - c.sit)); // ngồi xuống thì cởi balo, khỏi cấn lưng ghế
		hips.scale.set(wide, 1, wide); torso.scale.set(wide, 1, wide * air);
		// Con ngươi trượt quanh mặt cầu của đầu khi liếc.
		eyes.quaternion.copy(skull.quaternion).multiply(Q.setFromEuler(E.set(eyeY.x, eyeX.x, 0)));
		eyes.position.set(0, EYE_Y - HEAD_Y, 0).applyQuaternion(eyes.quaternion).add(tmp.set(0, HEAD_Y, 0).applyQuaternion(skull.quaternion)).add(skull.position);
		const lid = min(1, O[EYE]) * (1 - blink), glint = bones[GLINT], skirt = bones[SKIRT];
		eyes.scale.y = max(0.13, lid);
		glint.position.copy(eyes.position); glint.quaternion.copy(eyes.quaternion);
		// Mắt nhắm thì đốm sáng lặn vào trong đầu.
		glint.scale.setScalar(mix(0.8, 1, smooth((lid - 0.3) / 0.3)));
		skirt.scale.x = wide; skirt.scale.y = mix(1, 0.3, min(1, max(c.sit, -O[HY] * 2.4)));
		mouth.position.set(MOUTH_AT.x!, MOUTH_AT.y!, MOUTH_AT.z!).applyQuaternion(skull.quaternion).add(skull.position);
		mouth.quaternion.copy(skull.quaternion);
		const open = min(1, max(0, O[TALK]));
		mouth.scale.set(1 - 0.2 * open, 1 + 1.5 * open, 1);
		const desk = c.desk ? c.sit : 0;
		for (let n = 0; n < 2; n++) {
			const s = n ? -1 : 1, i = n ? R : L, z = O[i + 2], h = O[i + 3], w = O[i + 4];
			const x = O[i] * s, y = O[i + 1];
			goal.set(x, y, z).applyQuaternion(torso.quaternion).add(torso.position).multiplyScalar(1 - h - w);
			goal.addScaledVector(tmp.set(x, y, z).applyQuaternion(skull.quaternion).add(skull.position), h);
			goal.addScaledVector(tmp.set(x, y, z).divideScalar(scale), w);
			// Tay vượt mép bàn thì phải ở trên mặt bàn.
			const over = desk * smooth((goal.z * scale - 0.26) / 0.1);
			goal.y = max(goal.y, mix(goal.y, (DESK_TOP + 0.045 + 0.03 * scale) / scale, over));
			// Đẩy tay ra khỏi thân và đầu khi chuyển động tác.
			Q.copy(torso.quaternion).invert();
			tmp.subVectors(goal, torso.position).applyQuaternion(Q);
			const e = Math.hypot(tmp.x / (0.29 * wide), tmp.z / (0.225 * wide)), near = smooth((tmp.y + 0.2) / 0.1) * smooth((0.6 - tmp.y) / 0.1);
			if (e < 1 && near > 0) { const k = mix(1, 1 / max(e, 0.05), near); tmp.x *= k; tmp.z *= k; }
			// Lướt qua gần vai thì vòng ra phía trước, để khuỷu tay không bị quất ngược.
			const ox = tmp.x - s * SHOULDER_X * wide, oy = tmp.y - SHOULDER_Y;
			tmp.z = max(tmp.z, Math.sqrt(max(0, 0.13 - ox * ox - oy * oy)));
			goal.copy(tmp).applyQuaternion(torso.quaternion).add(torso.position);
			bx.set(0, HEAD_Y, 0).applyQuaternion(skull.quaternion).add(skull.position);
			tmp.subVectors(goal, bx);
			const d = tmp.length();
			if (d < 0.43) goal.copy(bx).addScaledVector(tmp, 0.43 / max(d, 0.02));
			shoulder.set(s * SHOULDER_X * wide, SHOULDER_Y, 0).applyQuaternion(torso.quaternion).add(torso.position);
			// Hướng gập khuỷu cũng trôi dần, nên cánh tay không lật đột ngột khi bàn tay đi ngang hướng ấy.
			tmp.subVectors(goal, shoulder).applyQuaternion(Q.copy(torso.quaternion).invert()).normalize();
			pole.set(s * O[i + 5], -0.7, O[i + 6]);
			pole.addScaledVector(tmp, -pole.dot(tmp)).normalize();
			pole.copy(bends[n].lerp(pole, ease)).applyQuaternion(torso.quaternion);
			// Tay giơ cao được dài thêm một chút kiểu hoạt hình, để bàn tay vượt khỏi cái đầu to.
			const long = 1 + O[LONG] * smooth(oy * 2.2), arm = n ? ARM_R : ARM_L;
			limb(bones[arm], bones[arm + 1], shoulder, goal, UPPER * long, LOWER * long, -1);
			bones[arm].scale.y = bones[arm + 1].scale.y = long;
			palms[n].copy(goal);

			const f = n ? FR : FL, foot = feet[n], pitch = O[f + 3] + foot.pitch;
			shoulder.set(s * 0.108, 0, 0).applyQuaternion(hips.quaternion).add(hips.position);
			// Mũi hay gót không bao giờ chìm xuống sàn; nhấc gót thì xoay quanh mũi, chạm gót thì xoay quanh gót.
			const pivot = pitch > 0 ? 0.14 : -0.08, side = foot.yaw - yaw.x, roll = pivot * (1 - cos(pitch)) + ANKLE * sin(pitch);
			goal.set(localX(foot.x, foot.z) + sin(side) * roll, max(O[f + 1] + foot.rise, ANKLE * cos(pitch) + pivot * sin(pitch)) + O[LIFT], localZ(foot.x, foot.z) + cos(side) * roll);
			pole.set(s * O[KNEE], 0, 1).applyQuaternion(hips.quaternion);
			if (c.sit > 0) pole.y += 0.5 * c.sit;
			const bone = bones[n ? FOOT_R : FOOT_L];
			limb(bones[n ? LEG_R : LEG_L], bones[(n ? LEG_R : LEG_L) + 1], shoulder, goal, THIGH, SHIN, 1);
			bone.position.copy(goal);
			bone.quaternion.setFromEuler(E.set(pitch, side, 0));
		}
		sway(dt);

		const left = palms[0], right = palms[1], k = CUP[c.cup];
		let m = show(c.cup, O[MUG]);
		for (const p in held) if (p in CUP && p !== c.cup) held[p as Prop]!.visible = false;
		if (m) {
			// Trong tay thì theo tay; đặt xuống rồi thì đứng yên một chỗ trên bàn dù tay đã đi làm việc khác.
			const set = min(1, max(0, O[SET])) * (c.desk ? 1 : 0), spot = c.a.spot;
			m.position.set(k.r + 0.035, 0.02, 0.02).applyQuaternion(torso.quaternion).add(right);
			if (set > 0 && spot) m.position.lerp(tmp.set(localX(spot.x - CUP_X, spot.z + CUP_Z), DESK_TOP / scale + k.foot, localZ(spot.x - CUP_X, spot.z + CUP_Z)), set);
			m.quaternion.setFromEuler(E.set(-k.tip * O[SIP], O[TWIST], 0));
		}
		m = show("paper", O[PAPER]);
		if (m) { m.position.lerpVectors(left, tmp.set(0.3, 0, 0).applyQuaternion(torso.quaternion).negate().add(left), 0.5); m.position.add(tmp.set(0, 0.05, 0.035).applyQuaternion(torso.quaternion)); m.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(-0.42, PI, 0))); }
		const turning = m && O[PAGE] > 0 && O[PAGE] < 1;
		if (turning) {
			// Tờ ngoài hất lên qua mép trên rồi rủ xuống lại; lật ra phía ngoài để không cắt vào mặt.
			page ??= new THREE.Mesh(pageSheet(), PAINT);
			if (!page.parent) m!.add(page);
			page.position.set(0, 0.18, -0.02);
			page.rotation.x = 1.9 * sin(PI * smooth(O[PAGE]));
		}
		if (page) page.visible = !!turning;
		m = show("book", O[BOOK]);
		if (m) { m.position.set(0.14, 0.05, 0.045).applyQuaternion(torso.quaternion).add(right); m.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(-0.75, PI, 0))); }
		m = show("phone", O[PHONE]);
		if (m) {
			// Gọi điện: kính áp má, đáy máy chếch về phía miệng. Lướt: máy kẹp giữa hai bàn tay, kính ngửa về mặt.
			const ear = min(1, max(0, O[L + 3]));
			tmp.set(0, 0.05, -0.012).applyQuaternion(torso.quaternion);
			m.position.addVectors(left, right).multiplyScalar(0.5).add(tmp).lerp(tmp.set(c.ear, HEAD_Y - 0.07, 0.045).applyQuaternion(skull.quaternion).add(skull.position), ear);
			m.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(-0.8, PI, 0))).slerp(Q.setFromEuler(E.set(-0.12, -PI / 2, 0.42)).premultiply(skull.quaternion), ear);
		}
		m = show("tin", O[TIN]);
		if (m) { m.position.set(-0.01, 0.075, 0.02).applyQuaternion(torso.quaternion).add(left); m.quaternion.copy(torso.quaternion).multiply(Q.setFromEuler(E.set(O[TIPPED] * 1.7, 0, 0))); }
		m = show("crumbs", O[SPILL] > 0 ? 1 : 0);
		if (m) { const u = O[SPILL]; if (c.a.pose === "serve") m.position.copy(left).add(tmp.set(0, -0.02 - (left.y - 0.1) * u * u, 0.1)); else m.position.set(-0.24, 0.98 - 0.9 * u * u, 0.66 + 0.4 * u).divideScalar(scale); m.scale.setScalar(0.7 + u); m.quaternion.identity(); }
		const pal = c.a.pet;
		m = show("bowl", c.a.pose === "serve" && pal?.kind === "cat" ? min(1, c.age * 4) : 0);
		// Bát đặt ngay trước mõm mèo.
		if (m) { m.position.set(0, 0, (Math.hypot(pal!.x - px.x, pal!.z - pz.x) - 0.33) / scale); m.scale.multiplyScalar(1 / scale); }
		m = show("ball", c.a.pose === "aim" ? 1 : 0);
		if (m) { m.position.set(0, 0.06, 0.03).applyQuaternion(torso.quaternion).add(right); m.scale.setScalar(1 / scale); }
		m = show("box", O[BOX]);
		if (m) { m.position.set(0, 0.13, 0.385).applyQuaternion(torso.quaternion).add(torso.position); m.quaternion.copy(torso.quaternion); }
	}

	/** Mắt: chớp ngẫu nhiên, liếc qua lại, và nhìn theo người mà bộ não bảo là đáng nhìn. */
	function eyesOn(a: Actor, dt: number) {
		blinkAt -= dt;
		if (blinkAt < -0.16) blinkAt = r() < 0.15 ? 0.12 : 1.5 + r() * 3.8; // đôi khi chớp hai cái liền
		blink = blinkAt < 0 ? sin(min(1, -blinkAt / 0.16) * PI) : 0;
		if ((glanceAt -= dt) < 0) { glanceAt = 0.5 + r() * 2.4; ex = (r() - 0.5) * 0.2; ey = (r() - 0.5) * 0.1; }
		let to = 0;
		if (a.watch) { const g = wrap(Math.atan2(a.watch.x - px.x, a.watch.z - pz.x) - yaw.x); if (abs(g) < 2) to = min(1, max(-1, g)) * (GLANCE[a.pose] ?? 0); }
		if (fresh) { gaze.set(to); return; }
		gaze.to(to, 6.5, 0.8, dt);
		eyeX.to(max(-0.14, min(0.14, to ? (to - gaze.x) * 0.5 + to * 0.08 : ex)), 26, 0.9, dt); eyeY.to(ey, 26, 0.9, dt);
	}

	return {
		root, look, shirt: look.shirt,
		update(a, t, dt) {
			fresh ||= Math.hypot(a.x - px.x, a.z - pz.x) > 1.5;
			const kind = a.spot?.kind ?? "";
			c.kind = kind; c.desk = kind === "desk" && a.mode !== "walk";
			const up = small && kind === "desk" ? KID.up : 0;
			if (a.y > 0 && a.spot?.seat) seat = a.spot.seat;
			const ox = px.x, oz = pz.x, ovx = px.v, ovz = pz.v, sat = min(1, a.y / seat);
			if (fresh) { px.set(a.x); pz.set(a.z); yaw.set(a.yaw); low.set(sat); moving = false; }
			else { px.to(a.x, 14, 1, dt); pz.to(a.z, 14, 1, dt); low.to(sat, 14, 1, dt); }
			const speed = Math.hypot(px.v, pz.v);
			moving = a.mode === "walk" && speed > (moving ? 0.25 : 0.4);
			// Đang đi thì mặt hướng theo đường thật sự đi.
			if (!fresh) yaw.to(moving && speed > 0.7 ? Math.atan2(px.v, pz.v) : a.yaw, 7.5, 1, dt);
			cy = cos(yaw.x); sy = sin(yaw.x);
			if (c.a && a.pose !== was) c.age = 0; else c.age += dt;
			was = a.pose;
			c.a = a; c.g = t; c.t = t * c.pace + c.phase;
			// Bước vào trước ghế rồi mới hạ người; đứng thẳng dậy rồi mới bước ra.
			c.sit = low.x > 0.999 ? 1 : smooth((low.x - 0.25) / 0.74);
			const goalHip = mix(HIP, (seat + up + 0.1 * scale) / scale, c.sit);
			if (fresh) hipY.set(goalHip);
			c.hip = hipY.to(goalHip, 24, 0.5, dt);
			// Hết uống thì ly còn đứng trên bàn một lúc rồi mới biến mất; đổi món thì đợi món cũ khuất đã.
			if (a.drink && a.pose !== "brew") cupLeft = 2.5; else cupLeft -= dt;
			if (a.drink !== cup && cur[MUG] < 0.03) { cup = a.drink; if (cup) c.cup = cup === "coffee" && c.odd ? "mug" : cup; }
			neutral(T, c);
			POSES[a.pose][0](T, c, 1);
			if (a.drink !== cup) T[MUG] = 0;
			else if (cup && T[MUG] === 0 && c.desk && !a.drink && cupLeft > 0) T[MUG] = T[SET] = 1;
			if (!a.drink && cup && c.desk) { T[SET] = 1; T[MUG] = cupLeft > 0 ? 1 : 0; }
			if (small && c.desk) { T[HZ] += KID.near / scale * c.sit; T[NOD] -= 0.05; }
			if (a.carry) { hand(T, L, BODY, 0.27, 0.05, 0.36, 0.7); hand(T, R, BODY, 0.27, 0.05, 0.36, 0.7); T[LEAN] = -0.06; T[BOX] = 1; T[MUG] = 0; }
			if (fresh) { cur.set(T); vel.fill(0); }
			else {
				// Tay nhanh, thân chậm hơn, đầu trễ sau cùng và hơi vọt quá rồi về: động tác nào cũng có đà.
				chase(cur, vel, T, 0, HX, 10.5, 0.82, dt); chase(cur, vel, T, HX, NOD, 9, 0.8, dt); chase(cur, vel, T, NOD, EYE, 7.5, 0.72, dt); chase(cur, vel, T, EYE, COUNT, 12, 1, dt);
			}
			O.set(cur);
			const g = fresh ? 1 : 1 - exp(-6 * dt);
			c.amount += ((moving ? 1 : 0) - c.amount) * g;
			// Cúi về trước khi hạ người hay chống dậy, mông lùi ra sau.
			O[LEAN] += 0.34 * sin(PI * c.sit); O[HZ] -= 0.1 * sin(PI * c.sit);
			if (dt > 0 && !fresh) {
				// Lấy đà thì chúi tới, phanh lại thì ngả ra rồi đung đưa về thẳng, vào cua thì nghiêng vào trong.
				const ax = (px.v - ovx) / dt, az = (pz.v - ovz) / dt;
				push.to(min(0.15, max(-0.15, (sy * ax + cy * az) * 0.012 * (1 - c.sit))), 10, 0.45, dt); bank.to(min(0.15, max(-0.15, yaw.v * speed * 0.02)), 10, 0.6, dt);
			}
			eyesOn(a, dt);
			O[LEAN] += push.x; O[NOD] -= push.x * 0.6; O[HROLL] -= bank.x; O[TILT] += bank.x * 0.5;
			// Đầu quay trước, thân theo sau.
			O[LOOK] += min(0.35, max(-0.35, wrap(a.yaw - yaw.x) * 0.5)) * (moving ? 1 : 0.6) + gaze.x * 0.85; O[TWIST] += gaze.x * 0.15;
			for (let i = 0; i < NAMES.length; i++) {
				weight[i] += ((NAMES[i] === a.pose ? 1 : 0) - weight[i]) * g;
				if (weight[i] > 0.003) POSES[NAMES[i]][1](O, c, weight[i]);
			}
			O[LOOK] = min(1.5, max(-1.25, O[LOOK]));
			O[LIFT] *= 1 - c.sit;
			tread(dt, Math.hypot(px.x - ox, pz.x - oz), speed);
			solve(fresh ? 1 : 1 - exp(-14 * dt), dt);
			// Nằm võng: cả người đưa theo võng quanh trục x ở độ cao dây buộc.
			const swing = a.sling && O[HAMMOCKED] > 0.001 ? HAMMOCK.sway(t, a.sling) * O[HAMMOCKED] : 0;
			root.quaternion.setFromAxisAngle(UP, yaw.x);
			root.position.set(px.x, 0, pz.x);
			if (swing) { root.quaternion.premultiply(Q.setFromAxisAngle(X, swing)); root.position.sub(tmp.set(px.x, HAMMOCK.top, HAMMOCK.z)).applyQuaternion(Q).add(tmp); }
			fresh = false;
		},
		dispose() { root.removeFromParent(); geometry.dispose(); skeleton.dispose(); },
	};
}
