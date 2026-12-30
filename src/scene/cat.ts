// Mèo mướp cam: một lưới có xương. Thân là ba khối tròn xếp chuỗi nên đi, ngồi hay cuộn tròn chỉ là đổi chỗ các khối.
import * as THREE from "three";
import type { CatView } from "../contract.ts";
import { CAT_BED } from "../sim/layout.ts";
import type { Cat } from "../sim/sim.ts";
import { PAINT, Parts } from "./geo.ts";
import { FLESH_SHADOW, lump } from "./person.ts";
import { Spring, Swivel, wrap } from "./spring.ts";

const { abs, sin, cos, max, min, PI, exp, hypot } = Math;
const FUR = "#ee9a4d", STRIPE = "#c96a2b", MILK = "#fff1dd", PINK = "#ee9a94", INK = "#33242b";
const LEG = 0.17, TAIL_SEG = 0.1, CYCLE = 0.5;
/** Nhảy vào ổ: nhún lấy đà rồi mới bay, tính bằng giây. */
const CROUCH = 0.18, FLY = 0.36, CUSHION = 0.05, RIM = 0.2;
// Mỗi xương 7 số: x, y, z, cúi, quay, nghiêng, cỡ. Đuôi 4 khúc tính nối tiếp từ mông theo 4 số cuối.
const RUMP = 0, BELLY = 1, CHEST = 2, HEAD = 3, LEGS = 4, EYES = 8, TAIL = 9, LIDS = 13, BONES = 14;
const TAIL_P = 56, TAIL_PC = 57, TAIL_Y = 58, TAIL_YC = 59, SHUT = 60, COUNT = 61;
type Nums = Float32Array;

function geometry() {
	const b = new Parts();
	const torso = (bone: number, r: number, long: number, bands: number[]) => {
		b.add(lump(r, r * 0.98, long, 2.1, 18), FUR, {}, bone);
		// Khoanh sọc quấn quanh trục dọc thân.
		for (const at of bands) b.add(lump(r * 1.018, long * 1.01, r, 2.1, 20, 0, at, at + 0.2).rotateX(PI / 2), STRIPE, {}, bone);
		b.add(lump(r * 0.72, r * 0.8, long * 0.9, 2.2, 14), MILK, { y: -r * 0.27 }, bone);
	};
	torso(RUMP, 0.122, 0.145, [1.1, 1.6]);
	torso(BELLY, 0.12, 0.14, [1.25, 1.8]);
	torso(CHEST, 0.113, 0.13, [1.7]);
	b.add(lump(0.075, 0.09, 0.05, 2, 12), MILK, { y: -0.01, z: 0.085 }, CHEST);

	b.add(lump(0.16, 0.128, 0.125, 2.25, 24), FUR, {}, HEAD);
	b.add(lump(0.07, 0.046, 0.05, 2.1, 14), MILK, { y: -0.045, z: 0.092 }, HEAD);
	b.add(lump(0.019, 0.013, 0.012, 2, 8), "#d9696a", { y: -0.018, z: 0.142 }, HEAD);
	for (const s of [-1, 1]) {
		b.add(new THREE.ConeGeometry(0.06, 0.12, 12).scale(1, 1, 0.55), FUR, { x: s * 0.095, y: 0.125, z: -0.005, rz: -s * 0.3 }, HEAD);
		b.add(new THREE.ConeGeometry(0.036, 0.08, 10).scale(1, 1, 0.4), PINK, { x: s * 0.093, y: 0.118, z: 0.02, rz: -s * 0.3 }, HEAD);
		b.add(new THREE.CapsuleGeometry(0.005, 0.03, 2, 5), "#a5514a", { x: s * 0.017, y: -0.046, z: 0.141, rz: -s * 1.05 }, HEAD);
		b.add(new THREE.CapsuleGeometry(0.009, 0.05, 2, 6), STRIPE, { x: s * 0.038, y: 0.098, z: 0.08, rx: -0.75, rz: -s * 0.15 }, HEAD);
		for (const y of [0, -0.035]) {
			b.add(new THREE.CapsuleGeometry(0.008, 0.035, 2, 6), STRIPE, { x: s * 0.147, y: y - 0.008, z: 0.045, rz: PI / 2 - s * 0.2, ry: -s * 1.05 }, HEAD);
			b.add(new THREE.CapsuleGeometry(0.0028, 0.09, 2, 4), "#fffaf2", { x: s * 0.115, y: y - 0.03, z: 0.115, rz: PI / 2 + s * (0.12 + y * 5), ry: s * 0.35 }, HEAD);
		}
		b.add(lump(0.026, 0.034, 0.014, 2, 12), INK, { x: s * 0.071, z: 0.112, ry: s * 0.45 }, EYES);
		b.add(new THREE.TorusGeometry(0.026, 0.006, 5, 12, PI * 0.8).rotateZ(PI * 1.1), INK, { x: s * 0.071, y: 0.012, z: 0.114, ry: s * 0.45 }, LIDS);
		b.ball(0.0095, "#ffffff", { x: s * 0.071 + 0.01, y: 0.013, z: 0.124 }, EYES, 7);
	}
	b.add(new THREE.CapsuleGeometry(0.009, 0.06, 2, 6), STRIPE, { y: 0.104, z: 0.075, rx: -0.75 }, HEAD);

	for (let i = 0; i < 4; i++) {
		const front = i < 2;
		b.pill(front ? 0.038 : 0.044, LEG - 0.09, FUR, { y: -LEG / 2 + 0.03 }, LEGS + i);
		b.add(lump(0.044, 0.032, 0.056, 2.2, 12), MILK, { y: -LEG + 0.03, z: 0.012 }, LEGS + i);
	}
	for (let i = 0; i < 4; i++) {
		b.add(new THREE.CapsuleGeometry(0.036 - i * 0.002, TAIL_SEG, 4, 10).rotateX(PI / 2), i === 3 ? MILK : i % 2 ? STRIPE : FUR, { z: -TAIL_SEG / 2 }, TAIL + i);
	}
	return b.geometry();
}

const put = (T: Nums, bone: number, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0, size = 1) => {
	const i = bone * 7;
	T[i] = x; T[i + 1] = y; T[i + 2] = z; T[i + 3] = pitch; T[i + 4] = yaw; T[i + 5] = roll; T[i + 6] = size;
};
const tail = (T: Nums, pitch: number, curl: number, yaw: number, yawCurl: number) => { T[TAIL_P] = pitch; T[TAIL_PC] = curl; T[TAIL_Y] = yaw; T[TAIL_YC] = yawCurl; };
type Pose = Cat["pose"];
const seated = (T: Nums) => {
	put(T, RUMP, 0, 0.125, -0.12, -0.35); put(T, BELLY, 0, 0.19, -0.055, -0.95); put(T, CHEST, 0, 0.275, 0.015, -1.1); put(T, HEAD, 0, 0.43, 0.075);
	for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; put(T, LEGS + i, s * 0.058, LEG, 0.085, 0.02); put(T, LEGS + 2 + i, s * 0.105, 0.045, -0.06, -PI / 2, s * 0.25); }
	tail(T, 0.06, 0, 0.9, 0.5);
};
const SETS: Record<Pose, (T: Nums, t: number) => void> = {
	walk(T) {
		put(T, RUMP, 0, 0.235, -0.165); put(T, BELLY, 0, 0.23, -0.02); put(T, CHEST, 0, 0.24, 0.125); put(T, HEAD, 0, 0.365, 0.265, 0.05);
		for (let i = 0; i < 4; i++) put(T, LEGS + i, (i % 2 ? -1 : 1) * 0.066, LEG, i < 2 ? 0.16 : -0.19);
		tail(T, -0.75, -0.28, 0, 0);
	},
	sit(T, t) {
		seated(T);
		// Ngó quanh từng lúc.
		const n = Math.floor(t / 2.7), k = sin(n * 12.9898) * 43758.5453, u = k - Math.floor(k);
		T[HEAD * 7 + 4] = u < 0.35 ? 0 : (u - 0.65) * 2.2; T[HEAD * 7 + 5] = u > 0.8 ? 0.22 : 0; T[HEAD * 7 + 3] = u < 0.35 ? -0.12 : 0.04;
	},
	purr(T, t) { seated(T); put(T, HEAD, 0, 0.425, 0.085, -0.16, 0.18 * sin(t * 1.3), 0.26 * sin(t * 0.9)); T[SHUT] = 1; },
	eat(T, t) {
		put(T, RUMP, 0, 0.215, -0.165); put(T, BELLY, 0, 0.205, -0.02, 0.1); put(T, CHEST, 0, 0.185, 0.115, 0.3); put(T, HEAD, 0, 0.165, 0.25, 0.75 + 0.06 * sin(t * 9), 0, 0.1 * sin(t * 1.7));
		for (let i = 0; i < 4; i++) put(T, LEGS + i, (i % 2 ? -1 : 1) * 0.07, LEG, i < 2 ? 0.13 : -0.19);
		tail(T, 0.05, 0.02, 0.35, 0.2);
	},
	// Vươn vai: ngực hạ sát sàn, hai chân trước duỗi dài, mông chổng lên.
	stretch(T) {
		put(T, RUMP, 0, 0.245, -0.17, 0.25); put(T, BELLY, 0, 0.2, -0.03, 0.4); put(T, CHEST, 0, 0.135, 0.1, 0.3); put(T, HEAD, 0, 0.2, 0.25, -0.15);
		for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; put(T, LEGS + i, s * 0.07, 0.05, 0.17, -PI / 2 + 0.1); put(T, LEGS + 2 + i, s * 0.07, LEG, -0.19); }
		tail(T, -1.1, -0.2, 0, 0);
		T[SHUT] = 1;
	},
	groom(T) {
		seated(T);
		put(T, LEGS + 1, -0.05, 0.27, 0.1, -1.95, 0.12); put(T, HEAD, -0.02, 0.415, 0.09, 0.32, -0.12, 0.22);
		T[SHUT] = 1;
	},
	sleep(T) {
		put(T, RUMP, 0.0, 0.112, -0.105, 0, 1.2); put(T, BELLY, 0.085, 0.115, -0.005, 0, 0, 0, 1.04); put(T, CHEST, 0.02, 0.108, 0.1, 0, -1.2); put(T, HEAD, -0.13, 0.122, 0.1, 0.12, -0.55, 0.2);
		for (let i = 0; i < 4; i++) put(T, LEGS + i, 0, 0.08, i < 2 ? 0.05 : -0.05, -1.2, -1.2, 0, 0.6);
		tail(T, 0.08, -0.02, 1.5, 0.62);
		T[SHUT] = 1;
	},
};
const NAMES: Pose[] = ["walk", "sit", "groom", "sleep", "purr", "eat", "stretch"];
const E = new THREE.Euler(0, 0, 0, "YXZ"), V = new THREE.Vector3(), Q = new THREE.Quaternion();
let shape: THREE.BufferGeometry | undefined;

export function makeCat(): CatView {
	const root = new THREE.Group(), bones = Array.from({ length: BONES }, () => new THREE.Bone());
	const mesh = new THREE.SkinnedMesh((shape ??= geometry()), PAINT.clone());
	root.add(mesh);
	mesh.add(...bones);
	mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
	mesh.frustumCulled = false;
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.customDepthMaterial = FLESH_SHADOW;
	const T = new Float32Array(COUNT), mid = new Float32Array(COUNT), cur = new Float32Array(COUNT), O = new Float32Array(COUNT), weight = NAMES.map(() => 0);
	let leap = 0;
	const px = new Spring(), pz = new Spring(), turn = new Swivel(), squash = new Spring(), head = new Spring(), nod = new Spring(), drag = Array.from({ length: 4 }, () => new Swivel());
	let fresh = true, gait = 0, blinkAt = 2, inBed = false, hop = -1, fx = 0, fz = 0;

	return {
		root,
		update(c, t, dt) {
			fresh ||= hypot(c.x - px.x, c.z - pz.x) > 1.5;
			const near = hypot(c.x - CAT_BED.x, c.z - CAT_BED.z), bed = c.pose === "sleep" && near < 1.3 && (!c.on || near < 0.4), ox = px.x, oz = pz.x;
			if (fresh) { px.set(c.x); pz.set(c.z); turn.set(c.yaw); squash.set(0); inBed = bed; hop = -1; }
			else { px.to(c.x, 12, 1, dt); pz.to(c.z, 12, 1, dt); }
			if (hop < 0 && bed !== inBed) { hop = 0; fx = root.position.x; fz = root.position.z; inBed = bed; }
			// Đang nằm trong ổ thì chỗ của mèo là giữa ổ, không phải chỗ bộ não dừng chân cạnh ổ.
			const tx = inBed ? CAT_BED.x : px.x, tz = inBed ? CAT_BED.z : pz.x, floor = inBed ? CUSHION : 0;
			if (!fresh) turn.to(hop >= 0 && hypot(tx - fx, tz - fz) > 0.2 ? Math.atan2(tx - fx, tz - fz) : c.yaw, hop >= 0 ? 14 : 8, 1, dt);
			let air = 0, dip = 0;
			if (hop >= 0) {
				hop += dt;
				const u = min(1, max(0, (hop - CROUCH) / FLY));
				dip = u > 0 ? 0 : sin(min(1, hop / CROUCH) * PI / 2);
				air = u > 0 && u < 1 ? 1 : 0;
				root.position.set(fx + (tx - fx) * u, CUSHION * u + 4 * 0.26 * u * (1 - u), fz + (tz - fz) * u);
				if (u === 1) { hop = -1; squash.v = 3.2; }
			} else {
				root.position.set(tx, floor, tz);
				if (!inBed) gait += min(0.2, hypot(px.x - ox, pz.x - oz)) / CYCLE;
			}
			// Đáp xuống thì bẹp ra rồi nảy lại.
			const flat = min(0.3, max(-0.15, squash.to(0, 20, 0.35, dt) + dip * 0.16));
			root.scale.set(1 + flat * 0.45, 1 - flat, 1 + flat * 0.45);
			root.rotation.y = turn.x;
			const show = hop >= 0 ? "walk" : c.on && c.pose === "sleep" ? "sit" : c.pose;
			T.fill(0);
			SETS[show](T, t);
			const f = fresh ? 1 : 1 - exp(-11 * dt), g = fresh ? 1 : 1 - exp(-6 * dt);
			for (let i = 0; i < COUNT; i++) { mid[i] += (T[i] - mid[i]) * f; cur[i] += (mid[i] - cur[i]) * f; }
			for (let i = 0; i < 4; i++) weight[i] += ((NAMES[i] === show ? 1 : 0) - weight[i]) * g;
			O.set(cur);
			leap += (air - leap) * (1 - exp(-20 * dt));
			const [walk, sit, groom, sleep, purr] = weight, calm = sit + groom + purr;
			for (let i = 0; i < 4; i++) {
				// Chân chéo nhau cùng bước; nửa chu kỳ chạm đất lùi đúng quãng đường đi.
				const p = (gait + (i === 0 || i === 3 ? 0 : 0.5)) % 1, k = (LEGS + i) * 7, A = CYCLE / 4;
				const z = p < 0.5 ? A * (1 - 4 * p) : -A * cos((p * 2 - 1) * PI), up = p < 0.5 ? 0 : sin((p * 2 - 1) * PI);
				O[k + 2] += walk * z * 0.35; O[k + 3] -= walk * Math.asin(z * 0.65 / LEG); O[k + 1] += walk * 0.035 * up;
			}
			for (let i = 0; i < 4; i++) O[(LEGS + i) * 7 + 3] += leap * (i < 2 ? -0.95 : 0.9);
			// Vào cua: đầu đi trước, mông theo sau.
			const bend = min(0.45, max(-0.45, turn.v * 0.08)) * walk;
			O[RUMP * 7] += 0.165 * bend; O[RUMP * 7 + 4] -= bend; O[BELLY * 7 + 4] -= bend * 0.5; O[HEAD * 7 + 4] += bend * 0.8; O[(LEGS + 2) * 7] += 0.19 * bend; O[(LEGS + 3) * 7] += 0.19 * bend;
			const s = sin(gait * 4 * PI) * walk, sway = sin(gait * 2 * PI) * walk, breath = sin(t * 1.5);
			O[RUMP * 7 + 1] += 0.007 * s; O[CHEST * 7 + 1] -= 0.007 * s; O[HEAD * 7 + 1] -= 0.006 * s; O[RUMP * 7 + 4] += 0.1 * sway; O[CHEST * 7 + 4] -= 0.1 * sway;
			O[BELLY * 7 + 6] += sleep * 0.045 * breath + calm * 0.015 * sin(t * 2.4); O[RUMP * 7 + 6] += sleep * 0.025 * breath; O[CHEST * 7 + 6] += sleep * 0.02 * breath; O[HEAD * 7 + 1] += sleep * 0.004 * breath;
			O[TAIL_Y] += calm * 0.3 * sin(t * 1.3) + walk * 0.18 * sin(t * 4); O[TAIL_YC] += calm * 0.16 * sin(t * 1.3 - 1) + walk * 0.1 * sin(t * 4 - 1); O[TAIL_PC] -= calm * 0.06 * (1 + sin(t * 1.3 - 1.6));
			// Đầu quay theo người đi ngang; sếp gọi hay có người tới gần thì ngước lên.
			const see = c.look && !O[SHUT] ? wrap(Math.atan2(c.look.x - px.x, c.look.z - pz.x) - turn.x) : 0, awake = sit + walk * 0.6, sees = c.look !== null && abs(see) < 2;
			head.to(sees ? min(1, max(-1, see)) : 0, 9, 0.7, dt); nod.to(c.goal === "boss" && c.pose === "sit" ? -0.4 : sees ? -0.22 : 0, 8, 0.8, dt);
			if (sees || c.goal === "boss") O[HEAD * 7 + 4] *= 1 - 0.8 * sit;
			O[HEAD * 7 + 4] += head.x * awake; O[HEAD * 7 + 3] += nod.x * awake; O[CHEST * 7 + 4] += head.x * 0.15 * sit;
			const lick = sin(t * 7.5) * groom;
			O[HEAD * 7 + 3] += 0.13 * lick; O[HEAD * 7 + 1] += 0.012 * lick; O[(LEGS + 1) * 7 + 3] += 0.08 * lick;

			for (let b = 0; b < EYES; b++) {
				const k = b * 7;
				bones[b].position.set(O[k], O[k + 1], O[k + 2]);
				bones[b].quaternion.setFromEuler(E.set(O[k + 3], O[k + 4], O[k + 5]));
				bones[b].scale.setScalar(O[k + 6]);
			}
			blinkAt -= dt;
			if (blinkAt < -0.18) blinkAt = 2 + 1.7 * (1 + sin(t * 7.7));
			bones[EYES].position.copy(bones[HEAD].position).add(V.set(0, 0.016, 0).applyQuaternion(bones[HEAD].quaternion));
			bones[EYES].quaternion.copy(bones[HEAD].quaternion);
			bones[LIDS].position.copy(bones[EYES].position);
			bones[LIDS].quaternion.copy(bones[HEAD].quaternion);
			// Nhắm hẳn thì mắt tròn nhường chỗ cho hai nét cong.
			const open = max(0.02, 1 - O[SHUT] - (blinkAt < 0 ? sin(-blinkAt / 0.18 * PI) : 0));
			bones[EYES].scale.set(1, open, open < 0.3 ? 0.8 : 1);
			bones[LIDS].scale.setScalar(open < 0.3 ? 1 : 0.7);
			// Đuôi nối khúc từ mông, không chìm xuống sàn.
			V.set(0, 0.03, -0.105).applyQuaternion(bones[RUMP].quaternion).add(bones[RUMP].position);
			if (O[TAIL_P] > -0.3) V.y += (0.045 - V.y) * Math.min(1, (O[TAIL_P] + 0.3) / 0.3);
			let pitch = O[TAIL_P], yaw = O[TAIL_Y];
			for (let i = 0; i < 4; i++) {
				const seg = bones[TAIL + i];
				seg.position.copy(V);
				// Mỗi khúc đuôi theo hướng của mình trong phòng, khúc càng xa mông càng trễ.
				const lag = drag[i];
				if (fresh) lag.set(turn.x + yaw); else lag.to(turn.x + yaw, 15 - i * 3, 0.45, dt);
				seg.quaternion.copy(Q.setFromEuler(E.set(-pitch, lag.x - turn.x, 0)));
				V.add(E_TAIL.set(0, 0, -TAIL_SEG).applyQuaternion(Q));
				// Nằm trong ổ thì đuôi vắt lên thành ổ.
				V.y = max(V.y, inBed && hop < 0 && i > 0 ? RIM : 0.04);
				pitch += O[TAIL_PC]; yaw += O[TAIL_YC];
			}
			fresh = false;
		},
	};
}
const E_TAIL = new THREE.Vector3();
