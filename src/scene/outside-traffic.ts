// Người xe trên phố: xe máy, xích lô, gánh hoa. Mỗi loại một lưới nhân bản, bánh và chân quay ngay trong bộ tô.
import * as THREE from "three";
import { BEND, G, Kit, mix, MOVER, SOFT, Softs, TURN, type Color } from "./outside-kit.ts";
import { C } from "./palette.ts";

const SKIN = "#e9b48c", TIRE = C.dark;
const body = [0, 0, 0, 0], paint = [0, 0, 0, 1];

function wheel(k: Kit, x: number, y: number, z: number, r: number, tube: number) {
	k.joint = [y, z, 1, 0];
	k.torus(r, tube, TIRE, x, y, z, 12, Math.PI / 2);
	for (let i = 0; i < 3; i++) k.box(0.03, r * 1.8, 0.04, C.steel, x, y - r * 0.9 * Math.cos((i * Math.PI) / 3), z - r * 0.9 * Math.sin((i * Math.PI) / 3), 0, (i * Math.PI) / 3);
	k.joint = body;
}
/** Người ngồi: mông ở (y, z), tay với tới `hand`; `own` là mũ ăn màu riêng của xe. */
export function sitter(k: Kit, x: number, y: number, z: number, o: { shirt: Color; hat: "non" | "helmet" | "hair"; hand?: [number, number]; knee?: number; own?: boolean }) {
	const hand = o.hand ?? [y + 0.2, z + 0.42], knee = o.knee ?? 0.42;
	k.put(BODY, o.shirt, x, y + 0.3, z, 0.25, 0.36, 0.21, 0.08);
	for (const s of [-1, 1]) k.bar([x + s * 0.23, y + 0.48, z], [x + s * 0.2, hand[0], hand[1]], 0.11, o.shirt);
	for (const s of [-1, 1]) k.bar([x + s * 0.13, y + 0.08, z], [x + s * 0.15, y + 0.06, z + knee], 0.16, C.ink).bar([x + s * 0.15, y + 0.12, z + knee], [x + s * 0.15, y - 0.34, z + knee - 0.04], 0.13, C.ink);
	k.ball(0.25, SKIN, x, y + 0.82, z + 0.02); face(k, x, y + 0.8, z + 0.25);
	if (o.hat === "non") k.cyl(0.02, 0.44, 0.3, C.paper, x, y + 0.88, z, 12);
	else {
		if (o.own) k.joint = paint;
		k.ball(0.28, o.hat === "hair" ? C.ink : C.cream, x, y + 0.88, z - 0.03, 0.92);
		k.joint = body;
	}
}
/** Mặt có hai mắt; `y` là tâm đầu, `z` là mặt trước. */
export function face(k: Kit, x: number, y: number, z: number) { for (const s of [-1, 1]) k.box(0.045, 0.085, 0.03, C.ink, x + s * 0.09, y - 0.05, z); }
const BODY = new THREE.IcosahedronGeometry(1, 1);

export function motorbike(rider: boolean): Kit {
	const k = new Kit(true);
	wheel(k, 0, 0.28, 0.66, 0.24, 0.065); wheel(k, 0, 0.28, -0.6, 0.24, 0.065);
	k.joint = paint;
	k.box(0.3, 0.3, 0.8, C.white, 0, 0.42, -0.5).box(0.2, 0.09, 0.6, C.white, 0, 0.36, 0.1).box(0.42, 0.52, 0.08, C.white, 0, 0.4, 0.42, 0, -0.25).box(0.2, 0.1, 0.42, C.white, 0, 0.55, 0.66);
	k.joint = body;
	k.box(0.28, 0.12, 0.74, C.dark, 0, 0.72, -0.42).bar([0, 0.4, 0.62], [0, 1.02, 0.42], 0.09, C.steel).box(0.66, 0.06, 0.06, C.dark, 0, 1.0, 0.4).cyl(0.045, 0.045, 0.5, C.steel, 0.2, 0.3, -0.35, 6, -Math.PI / 2);
	k.glow = 1.2; k.ball(0.11, C.cream, 0, 0.9, 0.52, 1, false); k.glow = -1; k.box(0.2, 0.08, 0.05, C.bad, 0, 0.6, -0.92); k.glow = 0;
	if (rider) {
		sitter(k, 0, 0.8, -0.3, { shirt: mix(C.sky, C.cream, 0.35), hat: "helmet", hand: [1.06, 0.36], knee: 0.38, own: true });
		k.box(0.42, 0.34, 0.4, mix(C.wood, C.cream, 0.4), 0, 0.84, -0.82);
	}
	return k;
}
function cyclo(): Kit {
	const k = new Kit(true), steel = mix(C.steel, C.teal, 0.3);
	wheel(k, -0.5, 0.33, 0.62, 0.3, 0.045); wheel(k, 0.5, 0.33, 0.62, 0.3, 0.045); wheel(k, 0, 0.33, -1.05, 0.3, 0.045);
	k.joint = paint;
	k.box(0.86, 0.12, 0.72, C.white, 0, 0.5, 0.5).box(0.86, 0.6, 0.12, C.white, 0, 0.58, 0.12, 0, -0.2).box(0.08, 0.3, 0.7, C.white, -0.43, 0.58, 0.48).box(0.08, 0.3, 0.7, C.white, 0.43, 0.58, 0.48);
	// Mui xe gập nửa vòng
	for (let i = 0; i < 4; i++) k.box(0.92, 0.05, 0.34, i % 2 ? C.cream : C.white, 0, 1.56 - [0.2, 0.02, 0, 0.12][i], 0.02 + i * 0.25, 0, [-0.7, -0.2, 0.2, 0.55][i]);
	k.joint = body;
	for (const s of [-1, 1]) k.bar([s * 0.44, 0.6, 0.08], [s * 0.44, 1.52, 0.3], 0.04, steel);
	k.bar([0, 0.42, 0.1], [0, 0.36, -1.05], 0.07, steel).bar([0, 0.4, -0.75], [0, 0.98, -0.85], 0.06, steel).box(0.24, 0.08, 0.3, C.dark, 0, 0.98, -0.86).box(0.7, 0.05, 0.05, steel, 0, 1.2, -0.12).box(0.7, 0.05, 0.3, steel, 0, 0.3, 0.92);
	sitter(k, 0, 0.62, 0.36, { shirt: C.rose, hat: "non", hand: [0.75, 0.62], knee: 0.4 });
	// Bác tài: hai chân đạp
	k.put(BODY, mix(C.teal, C.cream, 0.3), 0, 1.36, -0.82, 0.25, 0.36, 0.21, 0.22);
	for (const s of [-1, 1]) {
		k.bar([s * 0.23, 1.55, -0.78], [s * 0.3, 1.22, -0.14], 0.1, mix(C.teal, C.cream, 0.3));
		k.joint = [1.08, -0.82, s > 0 ? 2 : 3, 0];
		k.bar([s * 0.14, 1.08, -0.82], [s * 0.15, 0.74, -0.52], 0.15, C.ink).bar([s * 0.15, 0.78, -0.53], [s * 0.15, 0.36, -0.62], 0.12, C.ink);
		k.joint = body;
	}
	face(k, 0, 1.86, -0.53);
	k.ball(0.25, SKIN, 0, 1.88, -0.76).cyl(0.02, 0.44, 0.3, C.paper, 0, 1.94, -0.78, 12);
	return k;
}
/** Cô gánh hoa đội nón. */
function flowers(): Kit {
	const k = new Kit(true);
	for (const s of [-1, 1]) {
		k.joint = [0.62, 0, s > 0 ? 2 : 3, 0];
		k.box(0.19, 0.6, 0.2, C.ink, s * 0.13, 0.06, 0).box(0.18, 0.08, 0.28, C.woodDark, s * 0.13, 0, 0.03);
	}
	k.joint = paint;
	k.put(BODY, C.white, 0, 0.92, 0, 0.27, 0.42, 0.22);
	k.bar([0.25, 1.1, 0], [0.28, 1.28, 0.32], 0.11, C.white).bar([-0.25, 1.12, 0], [-0.3, 0.72, 0.06], 0.11, C.white);
	k.joint = body;
	face(k, 0, 1.47, 0.27);
	k.ball(0.27, SKIN, 0, 1.5, 0.02).cyl(0.02, 0.48, 0.32, C.paper, 0, 1.56, 0, 12);
	k.bar([0.26, 1.22, -0.95], [0.26, 1.3, 0], 0.05, C.wood).bar([0.26, 1.3, 0], [0.26, 1.22, 0.95], 0.05, C.wood);
	const petals = [C.rose, C.mustard, C.cream, C.coral, C.rose, C.plum];
	for (const z of [-0.92, 0.92]) {
		for (const s of [-1, 1]) k.bar([0.26 + s * 0.26, 0.5, z], [0.26, 1.22, z], 0.025, C.woodDark);
		k.cyl(0.34, 0.24, 0.24, C.woodLight, 0.26, 0.3, z, 10).ball(0.3, C.leaf, 0.26, 0.56, z, 0.6);
		for (let i = 0; i < 6; i++) k.ball(0.12, petals[i], 0.26 + Math.cos(i * 1.05) * 0.2, 0.72 + (i % 2) * 0.05, z + Math.sin(i * 1.05) * 0.2, 1, false);
	}
	return k;
}

/** Làn: 0 từ đông vòng xuống nam, 1 ngược lại, 2 là vỉa hè sát nhà (một chiều cho khỏi đụng nhau). `off` là lệch khỏi tim đường. */
const LANES = [{ off: 1.5, back: false }, { off: -1.5, back: true }, { off: 4.45, back: true }];
const EAST = 74, SOUTH = 84;
interface Mover { kind: number; lane: number; at: number; v: number; top: number; long: number; tint: THREE.Color; seed: number; roll: number; step: number }
const arc = (off: number) => (TURN + off) * (Math.PI / 2);
const total = (off: number) => EAST + arc(off) + SOUTH;

const MAX = 4;
export function makeTraffic(random: () => number = Math.random) {
	const root = new THREE.Group(), o = new THREE.Object3D(), list: Mover[] = [];
	const meshes = [motorbike(true), cyclo(), flowers()].map(k => {
		const g = k.geometry();
		for (const name of ["move", "tint"]) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
		return new THREE.InstancedMesh(g, MOVER, MAX);
	});
	const shade = new THREE.InstancedMesh(new Softs().shade(0, 0, 1, 1, 0.5, 0).geometry(), SOFT, MAX * 2);
	shade.renderOrder = 1;
	for (const m of [...meshes, shade]) { m.frustumCulled = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); }

	const TINTS = [[C.coral, C.teal, C.mustard, C.cream, C.sky, C.rose], [C.teal, C.clay, C.plum], [C.rose, C.plum, C.sky, C.cream]].map(l => l.map(c => mix(c, C.cream, 0.18)));
	const pick = <T>(l: T[]) => l[Math.floor(random() * l.length)];
	let wait = 3;
	const add = (kind: number, at?: number) => {
		const lane = kind === 2 ? 2 : random() < 0.5 ? 0 : 1, long = [2, 2.6, 2.2][kind];
		const spot = at ?? 0;
		if (list.filter(m => m.kind === kind).length >= MAX || list.some(m => m.lane === lane && Math.abs(m.at - spot) < 9)) return;
		const top = [4.6 + random() * 1.8, 2.5 + random() * 0.4, 1 + random() * 0.25][kind];
		list.push({ kind, lane, at: spot, v: at === undefined ? top : 0, top, long, tint: pick(TINTS[kind]), seed: random() * 9, roll: 0, step: random() * 6 });
	};
	add(0, 62); add(1, 92); add(2, 48); add(0, 108); add(2, 100);

	return {
		root, list,
		update(smooth: boolean, dt: number) {
			if (smooth && (wait -= dt) < 0) {
				wait = 3 + random() * 6;
				const cars = list.filter(m => m.kind < 2).length;
				if (cars < 5 && random() < 0.75) add(random() < 0.22 ? 1 : 0); else if (list.length - cars < 3) add(2);
			}
			const count = [0, 0, 0];
			for (let i = list.length - 1; i >= 0; i--) {
				const m = list[i], { off, back } = LANES[m.lane], end = total(off);
				let gap = Infinity;
				for (const n of list) if (n !== m && n.lane === m.lane && n.at > m.at) gap = Math.min(gap, n.at - m.at - (n.long + m.long) / 2 - 0.9);
				// Quãng đường tính theo chiều đi từ đông xuống nam.
				const way = back ? end - m.at : m.at, bend = m.kind < 2 && way > EAST - 5 && way < EAST + arc(off) + 5;
				const want = smooth ? Math.min(m.top * (bend ? 0.62 : 1), Math.sqrt(Math.max(0, gap) * 4)) : 0;
				m.v += Math.min(m.kind === 2 ? 1.2 * dt : 1.9 * dt, Math.max(-3.4 * dt, want - m.v));
				m.at += m.v * dt;
				if (m.at > end) { list.splice(i, 1); continue; }
				const s = back ? end - m.at : m.at, pace = m.v / m.top;
				// Dừng thì tấp vào sát lề.
				const side = off + (m.kind < 2 ? Math.sign(off) * 0.75 * (1 - pace) * (2 - (1 - pace)) * 0.9 : 0), r = TURN + side;
				let x: number, z: number, dx: number, dz: number;
				if (s < EAST) { x = BEND + EAST - s; z = BEND - r; dx = -1; dz = 0; }
				else if (s < EAST + arc(off)) { const a = (s - EAST) / (TURN + off); x = BEND - Math.sin(a) * r; z = BEND - Math.cos(a) * r; dx = -Math.cos(a); dz = Math.sin(a); }
				else { x = BEND - r; z = BEND + s - EAST - arc(off); dx = 0; dz = 1; }
				const sign = back ? -1 : 1, turning = s > EAST && s < EAST + arc(off) ? 1 : 0;
				m.step += (m.kind === 2 ? 5.2 : 2.4) * (m.v * dt) / (m.kind === 2 ? 1 : 1.2);
				m.roll += ((m.kind === 0 ? turning * sign * -0.02 * m.v : m.kind === 2 ? Math.sin(m.step) * 0.03 * pace : 0) - m.roll) * (1 - Math.exp(-5 * dt));
				const hop = m.kind === 2 ? Math.abs(Math.cos(m.step)) * 0.05 * pace : Math.abs(Math.sin(m.at * 1.9 + m.seed)) * 0.018 * pace;
				o.position.set(x, G + 0.02 + hop, z);
				o.rotation.set(0, Math.atan2(dx * sign, dz * sign), m.roll, "YXZ");
				o.scale.setScalar(1.08);
				o.updateMatrix();
				const mesh = meshes[m.kind], n = count[m.kind]++;
				mesh.setMatrixAt(n, o.matrix);
				(mesh.geometry.attributes.move as THREE.InstancedBufferAttribute).setXYZ(n, (m.at / 0.3) % (Math.PI * 2), m.step, (m.kind === 2 ? 0.55 : 0.3) * Math.min(1, pace * 1.6));
				(mesh.geometry.attributes.tint as THREE.InstancedBufferAttribute).setXYZ(n, m.tint.r, m.tint.g, m.tint.b);
				o.position.y = G + 0.06; o.rotation.z = 0; o.scale.set(m.kind === 1 ? 1 : 0.7, 1, m.long * 0.62);
				o.updateMatrix();
				shade.setMatrixAt(count[0] + count[1] + count[2] - 1, o.matrix);
			}
			meshes.forEach((m, i) => {
				m.visible = count[i] > 0; m.count = count[i];
				m.instanceMatrix.needsUpdate = m.geometry.attributes.move.needsUpdate = m.geometry.attributes.tint.needsUpdate = true;
			});
			shade.count = list.length; shade.visible = list.length > 0; shade.instanceMatrix.needsUpdate = true;
		},
	};
}
