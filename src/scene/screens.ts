// Màn hình nhìn từ lưng: camera không bao giờ thấy mặt trước, nên chỉ vẽ ánh sáng lọt quanh mép, bông tia ở lưng và ánh màu hắt về phía người ngồi.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ScreenKind } from "../contract.ts";
import { COLS, deskPos } from "../sim/layout.ts";
import { MONITOR, Quads, ROUND, sparkShape } from "./furniture.ts";
import { trim } from "./geo.ts";
import { C } from "./palette.ts";

/** Độ cao quầng sáng trên mặt bàn: hở với tờ giấy trên cùng (0,835), bằng nhau thì nháy (tests/planes.test.ts). */
export const GLOW_Y = 0.8385;
/** Màu màn hình theo loại việc. */
const GLOW: Record<ScreenKind, THREE.Color> = Object.fromEntries(Object.entries({
	off: "#000000", idle: "#5a6f96", code: "#7f8dff", terminal: "#49d68a", globe: "#58b4ff", page: "#ffffff", dots: "#c493ff", error: "#ff5a4a", alert: "#ffa03d", talk: "#5fd6cc",
}).map(([k, c]) => [k, new THREE.Color(c)])) as Record<ScreenKind, THREE.Color>;
const ASLEEP = new THREE.Color("#a5674f"), AWAKE = new THREE.Color("#ff8a5c"), UNLIT = new THREE.Color(C.dark), ALARM = new THREE.Color("#ff2d1f"), WAIT = new THREE.Color("#ffb000");

const MAX = 200; // shortcut: vẽ tối đa 40 dãy bàn, tăng số này nếu có hơn 200 nhân viên.
export interface Screens { root: THREE.Object3D; set(cell: number, kind: ScreenKind): void; rows(n: number): void; update(t: number, dark: number): void }
export function makeScreens(blob: THREE.Texture): Screens {
	const M = MONITOR, w = M.w + 2 * M.rim + 0.03, h = M.h + 2 * M.rim + 0.03, glowing = new THREE.MeshBasicMaterial({ toneMapped: false });
	// Mặt kính ở phía người ngồi: chỉ ló ra một đường mảnh ở mép trên và hai bên, áp sát vỏ.
	const bar = (sx: number, sy: number, x: number, y: number) => new THREE.BoxGeometry(sx, sy, 0.016).translate(x, y, 0);
	const rim = new THREE.InstancedMesh(mergeGeometries([bar(w, 0.05, 0, h / 2 - 0.025), bar(0.05, h, w / 2 - 0.025, 0), bar(0.05, h, 0.025 - w / 2, 0)], false)!, glowing, MAX);
	const badge = new THREE.InstancedMesh(trim(sparkShape(0.06).toNonIndexed()), glowing, MAX);
	// Ánh hắt: một quầng nằm trên phần mặt bàn phía người ngồi, một quầng phủ lên ngực và mặt họ (dựng nghiêng về phía camera).
	const [u0, , u1] = ROUND, u = (k: number) => u0 + (u1 - u0) * k, k = Math.SQRT1_2 * 0.62, px = 0.24, pz = -0.36;
	const light = new Quads().add([[-1.05, 0, 0.56], [0.9, 0, 0.56], [0.9, 0, -0.2], [-1.05, 0, -0.2]], [u(0.04), 0.1, u(0.92), 0.8])
		.add([[px - k, 0.02, pz + k], [px + k, 0.02, pz - k], [px + k, 1.2, pz - k], [px - k, 1.2, pz + k]], [u(0), 0, u(1), 1], "#fff", 0.62).geometry();
	const glow = new THREE.InstancedMesh(light, new THREE.MeshBasicMaterial({ map: blob, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), MAX);
	const m = new THREE.Matrix4(), c = new THREE.Color(), kinds: ScreenKind[] = Array(MAX).fill("off"), alarms = new Set<number>(), root = new THREE.Group();
	const star = (i: number, s: number) => { const p = deskPos(i); badge.setMatrixAt(i, m.makeScale(s, s, 1).setPosition(p.x + M.x, M.y + M.logo, p.z + M.z + M.back + 0.002)); };
	for (let i = 0; i < MAX; i++) {
		const { x, z } = deskPos(i);
		rim.setMatrixAt(i, m.makeTranslation(x + M.x, M.y, z + M.z + M.back - 0.043));
		star(i, 1);
		glow.setMatrixAt(i, m.makeTranslation(x, GLOW_Y, z));
		rim.setColorAt(i, UNLIT); badge.setColorAt(i, ASLEEP); glow.setColorAt(i, GLOW.off);
	}
	for (const o of [rim, badge, glow]) { o.frustumCulled = false; o.count = 0; root.add(o); }
	glow.renderOrder = 3;
	return {
		root,
		set(cell, kind) {
			if (cell >= MAX || kinds[cell] === kind) return;
			kinds[cell] = kind;
			if (kind === "alert" || kind === "error") alarms.add(cell); else if (alarms.delete(cell)) { star(cell, 1); badge.instanceMatrix.needsUpdate = true; }
			rim.setColorAt(cell, kind === "off" ? UNLIT : GLOW[kind]); badge.setColorAt(cell, kind === "off" ? ASLEEP : AWAKE); glow.setColorAt(cell, GLOW[kind]);
			for (const o of [rim, badge, glow]) o.instanceColor!.needsUpdate = true;
		},
		rows(n) { rim.count = badge.count = glow.count = Math.min(MAX, n * COLS); },
		update(t, dark) {
			glow.material.opacity = 0.2 + 0.4 * dark;
			if (!alarms.size) return;
			const beat = 0.5 + 0.5 * Math.sin(t * 5);
			for (const i of alarms) {
				c.copy(kinds[i] === "error" ? ALARM : WAIT).multiplyScalar(0.45 + 0.55 * beat);
				rim.setColorAt(i, c); badge.setColorAt(i, c); star(i, 1.1 + 0.35 * beat);
			}
			rim.instanceColor!.needsUpdate = badge.instanceColor!.needsUpdate = badge.instanceMatrix.needsUpdate = true;
		},
	};
}
