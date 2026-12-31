// Ghế xoay ở bàn làm việc: tách khỏi lưới bàn để lăn ra, đẩy vào, xoay theo người ngồi rồi tắt dần như lò xo.
import * as THREE from "three";
import { COLS, deskPos } from "../sim/layout.ts";
import { CHAIR_SIDE, KID, SMALL, type Sim } from "../sim/sim.ts";
import { Bag, tone, VN } from "./furniture-kit.ts";
import { SEATS } from "./furniture-desk.ts";
import { many, MANY_SHADOW, PAINT } from "./geo.ts";
import { C } from "./palette.ts";
import { Spring, Swivel, wrap } from "./spring.ts";

/** Trục ghế so với tâm bàn: cất gọn dưới bàn, đang ngồi, kéo ra. */
const SEAT = 0.44, TUCKED = -0.47, SEATED = -0.68, OUT = -0.86;
/** Tốc độ quay lớn nhất, rad/giây. */
const FAST = 5;
const MAX = 200; // shortcut: 40 dãy bàn như screens.ts, tăng cùng lúc.

function shapes() {
	const base = new Bag(), top = new Bag();
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * Math.PI * 2 + 0.3;
		base.box(0.06, 0.045, 0.3, VN.iron, Math.sin(a) * 0.15, 0.065, Math.cos(a) * 0.15, { ry: a, r: 0.018 }).ball(0.045, C.dark, Math.sin(a) * 0.29, 0.045, Math.cos(a) * 0.29, {}, 7);
	}
	base.cyl(0.04, 0.05, 0.27, C.steel, 0, 0.07, 0, 10).cyl(0.032, 0.032, 0.1, C.steel, 0, 0.32, 0, 8); // khúc trên giấu trong nệm, ló ra khi ghế nâng cao
	// Nệm trắng nhân với màu riêng từng ghế; phần khung xám nên vẫn ra màu sẫm.
	const frame = "#6d6670";
	top.box(0.4, 0.05, 0.4, frame, 0, 0.29, 0, { r: 0.02 }).box(0.64, 0.12, 0.6, C.white, 0, 0.32, 0.02, { r: 0.055, q: 3 });
	// Lưng ghế dừng dưới gáy: đầu to nên lưng cao hơn là cắm vào đầu mỗi khi ngả ra.
	top.box(0.09, 0.32, 0.05, frame, 0, 0.34, -0.33, { r: 0.02, rx: -0.08 }).box(0.6, 0.44, 0.13, tone(C.white, 0.94), 0, 0.56, -0.33, { r: 0.063, q: 3, rx: -0.12 }).box(0.36, 0.18, 0.08, tone(C.white, 0.8), 0, 0.6, -0.26, { r: 0.038, q: 2, rx: -0.12 });
	for (const s of [-1, 1]) top.box(0.045, 0.24, 0.06, frame, s * 0.34, 0.38, 0, { r: 0.015 }).box(0.075, 0.05, 0.32, frame, s * 0.34, 0.6, 0.02, { r: 0.024, q: 2 });
	return [base.geometry(), top.geometry()];
}

export interface Chairs { root: THREE.Object3D; rows(n: number): void; update(sim: Sim, dt: number): void }
export function makeChairs(): Chairs {
	const [baseShape, topShape] = shapes(), base = new THREE.InstancedMesh(baseShape, many(PAINT), MAX), top = new THREE.InstancedMesh(topShape, many(PAINT), MAX);
	const root = new THREE.Group(), m = new THREE.Matrix4(), size = new THREE.Vector3(), color = new THREE.Color();
	const list = Array.from({ length: MAX }, () => ({ z: new Spring(), y: new Spring(), yaw: new Swivel(), toZ: TUCKED, toY: 0, toYaw: 0, yawAim: 0, fresh: true }));
	for (const o of [base, top]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0; root.add(o); }
	base.customDepthMaterial = MANY_SHADOW; top.customDepthMaterial = MANY_SHADOW.clone(); // ghế có màu riêng từng bản nên lại khác một bậc
	const write = (i: number) => {
		const p = deskPos(i), c = list[i];
		base.setMatrixAt(i, m.makeTranslation(p.x, 0, p.z + c.z.x));
		// Ghế của thực tập sinh nâng cao và lưng thấp theo cỡ người; mặt ngồi vẫn đúng chỗ.
		const k = 1 - (1 - SMALL) * c.y.x / KID.up;
		top.setMatrixAt(i, m.makeRotationY(c.yaw.x).scale(size.set(1, k, 1)).setPosition(p.x, c.y.x + SEAT * (1 - k), p.z + c.z.x));
	};
	for (let i = 0; i < MAX; i++) { list[i].z.set(TUCKED); write(i); top.setColorAt(i, color.set(SEATS[(i * 3 + 1) % 7])); }
	/** Người của bàn này đang làm gì thì ghế muốn ở đâu. */
	const aim = (i: number, sim: Sim) => {
		const c = list[i], s = sim.seats.cells.get(i), a = s && sim.actors.get(s.id);
		const kid = a?.role === "intern";
		c.toY = kid ? KID.up : 0;
		if (!a) { c.toZ = TUCKED; c.toYaw = 0; return; }
		if (a.spot?.kind !== "desk" || a.mode === "walk") {
			// Còn quay lại thì ghế để ngỏ, về hẳn thì cất gọn.
			c.toZ = a.leaving ? TUCKED : OUT; c.toYaw = a.leaving ? 0 : 0.55 + (i % 3) * 0.25;
			return;
		}
		// Ngồi vào từ bên phải: ghế quay ra đón rồi xoay vào cùng người.
		const k = a.mode === "at" ? 1 : a.slide * a.slide * (3 - 2 * a.slide);
		c.toZ = OUT + (SEATED + (kid ? KID.near : 0) - OUT) * k; c.toYaw = CHAIR_SIDE * (1 - k) * (1 - k) + wrap(a.yaw) * k;
	};
	return {
		root,
		rows(n) { base.count = top.count = Math.min(MAX, n * COLS); },
		update(sim, dt) {
			let moved = false;
			for (let i = 0; i < base.count; i++) {
				const c = list[i];
				aim(i, sim);
				if (c.fresh) { c.z.set(c.toZ); c.y.set(c.toY); c.yaw.set(c.yawAim = c.toYaw); c.fresh = false; }
				else if (Math.abs(c.toZ - c.z.x) + Math.abs(wrap(c.toYaw - c.yaw.x)) + Math.abs(c.toY - c.y.x) + Math.abs(c.z.v) + Math.abs(c.yaw.v) < 0.004) continue;
				else {
					// Cùng lò xo với người ngồi (person.ts) nên hai bên quay khớp nhau; đích đi có giới hạn nên ghế không bao giờ quay vù vù.
					c.yawAim += Math.min(FAST * dt, Math.max(-FAST * dt, wrap(c.toYaw - c.yawAim)));
					c.z.to(c.toZ, 8.4, 0.72, dt); c.y.to(c.toY, 6, 1, dt); c.yaw.to(c.yawAim, 7.5, 1, dt);
				}
				write(i); moved = true;
			}
			if (moved) base.instanceMatrix.needsUpdate = top.instanceMatrix.needsUpdate = true;
		},
	};
}
