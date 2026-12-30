// Con vật và robot trong nhà (trừ mèo): mỗi con một dáng, một nhịp riêng. Con lớn là một lưới có xương, con nhỏ vẽ gộp cả đàn.
import * as THREE from "three";
import { BALL, DOCK, type Ball, type Bird, type Bug, type Dog, type DogPose, type Gecko, type Robot, type Turtle } from "../sim/guests.ts";
import { DOG_BED } from "../sim/layout.ts";
import { DOG_BOWL } from "../sim/sim.ts";
import { PAINT, release, type Parts } from "./geo.ts";
import { C } from "./palette.ts";
import { Body, lump } from "./person-look.ts";
import { FLESH_SHADOW } from "./person.ts";
import { Spring, Swivel, wrap } from "./spring.ts";

const { sin, cos, max, min, PI, exp, hypot, sqrt } = Math;
const INK = "#33242b", frac = (x: number) => x - Math.floor(x), smooth = (x: number) => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };
/** Khối tròn đầy với số múi cho sẵn (lump tự giảm múi cho người, con vật nhỏ thì cần đúng số). */
const blob = (a: number, b: number, c: number, p: number, seg: number) => lump(a, b, c, p, seg / 0.55);
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), ax = new THREE.Vector3(), mid = new THREE.Vector3(), side = new THREE.Vector3(), M = new THREE.Matrix4();

/** Xoay khúc xương để -Y chạy từ `from` tới `to`, trục Z về phía `front`. */
function aim(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3) {
	by.subVectors(from, to).normalize();
	bx.crossVectors(by, front).normalize();
	bz.crossVectors(bx, by);
	bone.position.copy(from);
	bone.quaternion.setFromRotationMatrix(M.makeBasis(bx, by, bz));
}
/** Tay hay chân hai khúc với tới `to`, khớp giữa gập về phía `pole`; `face` -1 khi mặt trước khúc xương quay ngược phía gập. Trả `to` về trong tầm với. */
export function limb(a: THREE.Object3D, b: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3, l1: number, l2: number, face = 1) {
	ax.subVectors(to, from);
	const far = ax.length() || 1e-4, d = min(max(far, 0.12), (l1 + l2) * 0.998);
	ax.divideScalar(far);
	to.copy(from).addScaledVector(ax, d);
	side.copy(pole).addScaledVector(ax, -pole.dot(ax)).normalize();
	const along = (d * d + l1 * l1 - l2 * l2) / (2 * d);
	mid.copy(from).addScaledVector(ax, along).addScaledVector(side, sqrt(max(0, l1 * l1 - along * along)));
	side.multiplyScalar(face);
	aim(a, from, mid, side);
	aim(b, mid, to, side);
}
const E = new THREE.Euler(0, 0, 0, "YXZ"), Q = new THREE.Quaternion(), V = new THREE.Vector3(), U = new THREE.Vector3(), K = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);

// ───────── Chó ta vàng ─────────

const FUR = "#d8984a", DEEP = "#b06f31", MILK = "#fbe8cb";
const RUMP = 0, BELLY = 1, CHEST = 2, HEAD = 3, NECK = 4, EYES = 5, LIDS = 6, TONGUE = 7, EAR = 8, LEG = 10, TAIL = 18, BONES = 22;
const UP = 0.215, LOW = 0.215, SEG = 0.1, PAW = 0.022;
// Bốn phần thân mỗi phần 6 số (vị trí, cúi, quay, nghiêng), rồi 4 bàn chân mỗi chân 3 số, đuôi (ngóc, cuộn), mắt nhắm, lưỡi thè, tai cụp.
const FEET = 24, TAIL_P = 36, CURL = 37, SHUT = 38, PANT = 39, FLOP = 40, COUNT = 41;
type Nums = Float32Array;

function dogShape() {
	const b = new Body();
	b.add(blob(0.126, 0.142, 0.185, 2.1, 13), FUR, {}, RUMP).add(blob(0.075, 0.11, 0.05, 2, 8), MILK, { y: -0.035, z: -0.125 }, RUMP);
	b.add(blob(0.124, 0.134, 0.215, 2.1, 13), FUR, {}, BELLY).add(blob(0.085, 0.1, 0.19, 2.1, 12), MILK, { y: -0.044 }, BELLY);
	b.add(blob(0.136, 0.166, 0.18, 2.1, 15), FUR, {}, CHEST).add(blob(0.088, 0.13, 0.08, 2, 14), MILK, { y: -0.03, z: 0.122 }, CHEST);
	// Cổ kéo từ ngực lên đầu, dài theo -Y; vòng cổ có lục lạc.
	b.add(blob(0.092, 0.16, 0.098, 2.2, 11), FUR, { y: -0.11 }, NECK).add(new THREE.TorusGeometry(0.098, 0.017, 5, 14), C.teal, { y: -0.1, rx: PI / 2 }, NECK).ball(0.028, C.mustard, { y: -0.115, z: 0.112 }, NECK);
	b.add(blob(0.132, 0.12, 0.13, 2.2, 15), FUR, {}, HEAD).add(blob(0.068, 0.056, 0.095, 2.3, 11), MILK, { y: -0.04, z: 0.135 }, HEAD);
	b.add(blob(0.042, 0.03, 0.07, 2, 8), FUR, { y: 0.004, z: 0.135, rx: 0.12 }, HEAD).add(blob(0.027, 0.02, 0.018, 2.2, 8), INK, { y: -0.012, z: 0.226 }, HEAD);
	for (const s of [-1, 1]) {
		const ear = EAR + (s < 0 ? 1 : 0);
		b.add(new THREE.CapsuleGeometry(0.0055, 0.034, 1, 5), "#8a4f3a", { x: s * 0.022, y: -0.063, z: 0.212, rz: -s * 1.1, ry: s * 0.4 }, HEAD);
		b.add(blob(0.017, 0.016, 0.008, 2, 7), MILK, { x: s * 0.052, y: 0.052, z: 0.11 }, HEAD);
		b.add(new THREE.ConeGeometry(0.052, 0.12, 8).translate(0, 0.055, 0).scale(1, 1, 0.42), DEEP, {}, ear).add(new THREE.ConeGeometry(0.031, 0.08, 6).translate(0, 0.045, 0.012).scale(1, 1, 0.42), "#e9a58c", { z: 0.004 }, ear);
		b.add(blob(0.021, 0.027, 0.012, 2, 9), INK, { x: s * 0.058, z: 0.112, ry: s * 0.4 }, EYES).add(blob(0.008, 0.008, 0.005, 2, 6), "#ffffff", { x: s * 0.058 + 0.008, y: 0.01, z: 0.122 }, EYES);
		b.add(new THREE.TorusGeometry(0.022, 0.0055, 4, 8, PI * 0.8).rotateZ(PI * 1.1), INK, { x: s * 0.058, y: 0.01, z: 0.114, ry: s * 0.4 }, LIDS);
	}
	b.add(blob(0.024, 0.008, 0.045, 2.2, 8), "#ec8a86", { z: 0.036 }, TONGUE);
	for (let i = 0; i < 4; i++) {
		const hind = i > 1, u = LEG + i * 2;
		b.add(blob(hind ? 0.07 : 0.055, UP * 0.62, hind ? 0.088 : 0.062, 2.1, 9), FUR, { y: -UP * 0.45 }, u);
		b.pill(0.036, LOW - 0.06, FUR, { y: -LOW / 2 + 0.01 }, u + 1).add(blob(0.046, 0.034, 0.062, 2.2, 8), MILK, { y: -LOW + 0.004, z: 0.018 }, u + 1);
	}
	for (let i = 0; i < 4; i++) b.add(blob(0.045 - i * 0.004, 0.045 - i * 0.004, SEG * 0.92, 2.3, 8), i > 1 ? MILK : FUR, { z: -SEG / 2 }, TAIL + i);
	return b.geometry();
}
const part = (T: Nums, i: number, y: number, z: number, pitch = 0, x = 0, yaw = 0, roll = 0) => { i *= 6; T[i] = x; T[i + 1] = y; T[i + 2] = z; T[i + 3] = pitch; T[i + 4] = yaw; T[i + 5] = roll; };
const paws = (T: Nums, fx: number, fz: number, hx: number, hz: number) => { for (let i = 0; i < 4; i++) { const s = i % 2 ? -1 : 1, k = FEET + i * 3; T[k] = s * (i < 2 ? fx : hx); T[k + 1] = PAW; T[k + 2] = i < 2 ? fz : hz; } };
const stand = (T: Nums) => { part(T, RUMP, 0.47, -0.21); part(T, BELLY, 0.475, -0.02); part(T, CHEST, 0.475, 0.16); part(T, HEAD, 0.78, 0.32); paws(T, 0.085, 0.17, 0.095, -0.25); T[TAIL_P] = 1.05; T[CURL] = 0.72; };
const sit = (T: Nums) => { part(T, RUMP, 0.165, -0.15, -0.35); part(T, BELLY, 0.27, -0.08, -0.95); part(T, CHEST, 0.41, 0.025, -0.95); part(T, HEAD, 0.75, 0.13); paws(T, 0.075, 0.15, 0.15, 0.03); T[TAIL_P] = 0.15; T[CURL] = 0.3; };
/** Số "ngẫu nhiên" giữ nguyên suốt `beat` giây, để ngó chỗ này một lúc rồi ngó chỗ khác. */
const mood = (t: number, beat: number) => frac(sin(Math.floor(t / beat) * 12.9898) * 43758.5);
const DOGS: Record<DogPose, (T: Nums, t: number) => void> = {
	stand,
	walk(T) { stand(T); T[HEAD * 6 + 2] += 0.03; T[PANT] = 0.7; },
	sit(T, t) { sit(T); const u = mood(t, 3.1), h = HEAD * 6; T[h + 4] = u < 0.4 ? 0 : (u - 0.7) * 1.9; T[h + 5] = u > 0.75 ? 0.3 : 0; T[h + 3] = u < 0.4 ? -0.18 : 0; T[PANT] = u < 0.6 ? 1 : 0; },
	lie(T, t) {
		part(T, RUMP, 0.135, -0.24, 0, 0.03, 0.15); part(T, BELLY, 0.13, -0.04); part(T, CHEST, 0.155, 0.14, -0.08); part(T, HEAD, 0.4, 0.27); paws(T, 0.08, 0.42, 0.165, 0); T[TAIL_P] = 0.05; T[CURL] = 0.12;
		// Lúc ngóc đầu ngó quanh, lúc gác cằm lên hai chân trước.
		const u = mood(t, 4.3), h = HEAD * 6;
		if (u < 0.35) { T[h + 1] = 0.16; T[h + 2] = 0.37; T[SHUT] = 0.7; } else { T[h + 4] = (u - 0.67) * 1.7; T[PANT] = 0.8; }
	},
	sleep(T) {
		part(T, RUMP, 0.13, -0.15, 0, 0, 0.95); part(T, BELLY, 0.13, -0.01, 0, 0.09); part(T, CHEST, 0.13, 0.14, 0, 0.02, -0.95); part(T, HEAD, 0.105, 0.11, 0.05, -0.2, -2.1, 0.12);
		for (let i = 0; i < 4; i++) { const k = FEET + i * 3; T[k] = -0.17 - (i % 2) * 0.03; T[k + 1] = PAW; T[k + 2] = i < 2 ? 0.05 : -0.07; }
		T[TAIL_P] = 0.02; T[SHUT] = 1; T[FLOP] = 0.6;
	},
	scratch(T) { sit(T); part(T, RUMP, 0.16, -0.13, -0.3, 0.03, 0, -0.12); part(T, CHEST, 0.4, 0.03, -0.9, 0.05, 0, -0.1); part(T, HEAD, 0.63, 0.13, 0.1, -0.03, -0.35, -0.55); T[FEET + 9] = -0.2; T[FEET + 10] = 0.55; T[FEET + 11] = 0.1; T[SHUT] = 0.85; },
	bow(T) { part(T, RUMP, 0.48, -0.2, 0.25); part(T, BELLY, 0.36, -0.03, 0.62); part(T, CHEST, 0.225, 0.13, 0.35); part(T, HEAD, 0.45, 0.34, -0.12); paws(T, 0.095, 0.44, 0.11, -0.25); T[TAIL_P] = 1.2; T[CURL] = 0.6; T[PANT] = 1; },
	sniff(T) { stand(T); part(T, CHEST, 0.445, 0.15, 0.62); part(T, HEAD, 0.2, 0.44, 0.55); T[TAIL_P] = 0.75; },
	eat(T) { stand(T); part(T, CHEST, 0.43, 0.14, 0.75); part(T, HEAD, 0.225, 0.42, 0.85); T[FEET + 2] = T[FEET + 5] = 0.13; T[TAIL_P] = 0.8; },
};
const DOG_NAMES = Object.keys(DOGS) as DogPose[];

export function makeDog() {
	const root = new THREE.Group(), bones = Array.from({ length: BONES }, () => new THREE.Bone()), mesh = new THREE.SkinnedMesh(release(dogShape()), PAINT.clone());
	root.add(mesh); mesh.add(...bones);
	mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
	mesh.frustumCulled = false; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 1);
	mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = FLESH_SHADOW;
	const T = new Float32Array(COUNT), pre = new Float32Array(COUNT), cur = new Float32Array(COUNT), O = new Float32Array(COUNT), w = Object.fromEntries(DOG_NAMES.map(n => [n, 0])) as Record<DogPose, number>;
	const px = new Spring(), pz = new Spring(), yaw = new Swivel(), lag = [0, 1, 2, 3].map(() => new Swivel()), mouth = new THREE.Vector3(), phase = [0, 0.5, 0.75, 0.25], trot = [0, 0.5, 0.5, 0];
	let fresh = true, gait = 0, blinkAt = 2, inside = 0;
	return {
		root,
		/** Chỗ ngậm bóng, tọa độ phòng. */
		mouth,
		update(d: Dog, t: number, dt: number) {
			fresh ||= hypot(d.x - px.x, d.z - pz.x) > 1.5;
			const ox = px.x, oz = pz.x;
			// Ổ là chỗ người khác không bước vào, nên chỉ hình đi từ cạnh ổ vào giữa ổ và ngược lại.
			const tx = d.bed ? DOG_BED.x : d.x, tz = d.bed ? DOG_BED.z : d.z, hop = d.bed || inside > 0.02, step = hop && hypot(tx - px.x, tz - pz.x) > 0.16, k = hop ? 3.2 : 13;
			if (fresh) { px.set(tx); pz.set(tz); yaw.set(d.yaw); } else { px.to(tx, k, 1, dt); pz.to(tz, k, 1, dt); yaw.to(step ? Math.atan2(tx - px.x, tz - pz.x) : d.bed ? 1.25 : d.yaw, step ? 7 : 9, 1, dt); }
			inside = smooth((0.62 - Math.max(Math.abs(px.x - DOG_BED.x) - 0.1, Math.abs(pz.x - DOG_BED.z))) / 0.25);
			root.position.set(px.x, DOG_BED.top * inside, pz.x); root.rotation.y = yaw.x;
			const speed = hypot(px.v, pz.v), long = 0.5 + 0.17 * min(2.6, speed), run = smooth((speed - 1.4) / 0.9);
			gait += hypot(px.x - ox, pz.x - oz) / long;
			const pose = step ? "walk" : d.pose;
			T.fill(0); DOGS[pose](T, t);
			const f = fresh ? 1 : 1 - exp(-11 * dt), g = fresh ? 1 : 1 - exp(-7 * dt);
			for (let i = 0; i < COUNT; i++) { pre[i] += (T[i] - pre[i]) * f; cur[i] += (pre[i] - cur[i]) * f; }
			for (let i = 0; i < DOG_NAMES.length; i++) w[DOG_NAMES[i]] += ((DOG_NAMES[i] === pose ? 1 : 0) - w[DOG_NAMES[i]]) * g;
			O.set(cur);
			const walk = min(1, speed / 0.5), calm = 1 - walk, h = HEAD * 6;
			for (let i = 0; i < 4; i++) {
				// Đi thường thì bốn nhịp, chạy lon ton thì hai chân chéo cùng bước; lúc chạm đất lùi đúng bằng quãng đường đi.
				const p = frac(gait + phase[i] + (trot[i] - phase[i]) * run), A = long * 0.3, k = FEET + i * 3, up = p < 0.6 ? 0 : sin((p - 0.6) / 0.4 * PI);
				O[k + 2] += walk * (p < 0.6 ? A * (1 - 2 * p / 0.6) : -A * cos((p - 0.6) / 0.4 * PI)); O[k + 1] += walk * up * (0.06 + 0.05 * run);
			}
			const bob = sin(gait * 4 * PI) * walk, breath = sin(t * (w.sleep > 0.5 ? 1.4 : 2.6)), pant = O[PANT] * calm * sin(t * 13);
			O[RUMP * 6 + 1] += 0.014 * bob * (0.5 + run); O[CHEST * 6 + 1] -= 0.012 * bob * (0.5 + run); O[h + 1] += 0.012 * sin(gait * 4 * PI + 0.9) * walk; O[h + 3] += 0.04 * bob;
			O[CHEST * 6 + 1] += pant * 0.003; O[h + 1] += pant * 0.004 + breath * 0.004 * calm;
			// Vẫy đuôi thì cả mông lắc theo.
			const wag = d.wag * sin(t * 12.5), bend = min(0.5, max(-0.5, yaw.v * 0.09));
			O[RUMP * 6 + 4] += 0.13 * wag * (1 - w.sleep) - bend; O[RUMP * 6] += 0.1 * bend; O[h + 4] += 0.7 * bend - 0.05 * wag; O[TAIL_P] += 0.35 * d.wag * (w.sit + w.lie);
			O[h + 1] += 0.012 * sin(t * 9) * w.sniff; O[h] += 0.07 * sin(t * 1.7) * w.sniff; O[h + 4] += 0.35 * sin(t * 1.7 + 0.5) * w.sniff;
			const itch = sin(t * 27) * smooth(w.scratch * 2 - 1); O[FEET + 10] += 0.055 * itch; O[FEET + 11] += 0.03 * itch; O[h + 5] += 0.05 * itch; O[h] += 0.008 * itch;
			// Được xoa đầu thì ngửa lên, dụi qua dụi lại, lim dim mắt.
			const love = smooth(d.love); O[h + 3] -= 0.3 * love; O[h + 5] += 0.2 * sin(t * 2.4) * love; O[h] += 0.025 * sin(t * 2.4 + 0.6) * love; O[h + 1] += 0.012 * sin(t * 4.8) * love; O[SHUT] += (0.8 - O[SHUT]) * love; O[FLOP] += 0.5 * love;
			const chew = sin(t * 11) * w.eat; O[h + 1] += 0.012 * chew; O[h + 3] += 0.07 * chew; O[h] += 0.03 * sin(t * 1.3) * w.eat;
			const dip = 0.03 * w.bow * max(0, sin(t * 5)); O[CHEST * 6 + 1] -= dip; O[h + 1] -= dip;

			for (let b = 0; b < 4; b++) { const k = b * 6; bones[b].position.set(O[k], O[k + 1], O[k + 2]); bones[b].quaternion.setFromEuler(E.set(O[k + 3], O[k + 4], O[k + 5])); }
			bones[BELLY].scale.setScalar(1 + 0.035 * breath * calm);
			const head = bones[HEAD], neck = bones[NECK];
			V.set(0, -0.045, -0.055).applyQuaternion(head.quaternion).add(head.position); U.set(0, 0.03, 0.03).applyQuaternion(bones[CHEST].quaternion).add(bones[CHEST].position);
			neck.scale.y = min(1.5, max(0.55, V.distanceTo(U) / 0.22)); aim(neck, V, U, K.set(0, 0.25, 1).applyQuaternion(head.quaternion));
			blinkAt -= dt; if (blinkAt < -0.17) blinkAt = 2.2 + 1.8 * (1 + sin(t * 6.1));
			const open = max(0.02, 1 - O[SHUT] - (blinkAt < 0 ? sin(-blinkAt / 0.17 * PI) : 0)), closed = open < 0.35;
			for (let b = EYES; b <= TONGUE; b++) bones[b].quaternion.copy(head.quaternion);
			bones[EYES].position.set(0, 0.016, 0).applyQuaternion(head.quaternion).add(head.position); bones[LIDS].position.copy(bones[EYES].position);
			// Nhắm hẳn thì mắt tròn nhường chỗ cho hai nét cong.
			bones[EYES].scale.set(1, closed ? 0.05 : open, closed ? 0.8 : 1); bones[LIDS].scale.setScalar(closed ? 1 : 0.7);
			bones[TONGUE].position.set(0, -0.082, 0.165).applyQuaternion(head.quaternion).add(head.position);
			bones[TONGUE].quaternion.multiply(Q.setFromEuler(E.set(0.75 + 0.12 * pant, 0, 0))); bones[TONGUE].scale.setScalar(max(0.01, O[PANT] * (1 - O[SHUT])));
			mouth.set(0, -0.1, 0.235).applyQuaternion(head.quaternion).add(head.position).applyQuaternion(root.quaternion).add(root.position);
			for (let i = 0; i < 2; i++) {
				const s = i ? -1 : 1, ear = bones[EAR + i], flick = max(0, sin(t * 1.3 + i * 2.1) - 0.96) * 14 * sin(t * 30);
				ear.position.set(s * 0.078, 0.085, -0.012).applyQuaternion(head.quaternion).add(head.position);
				ear.quaternion.copy(head.quaternion).multiply(Q.setFromEuler(E.set(-0.1 - 0.9 * O[FLOP] - 0.5 * d.wag * calm - 0.12 * run + 0.06 * bob, s * 0.35, -s * (0.24 + 0.3 * d.wag * calm) + flick * 0.12)));
			}
			for (let i = 0; i < 4; i++) {
				const s = i % 2 ? -1 : 1, hind = i > 1, body = bones[hind ? RUMP : CHEST], k = FEET + i * 3, l = hind ? 1 : 1 - 0.27 * (w.lie + w.bow), a = bones[LEG + i * 2], b = bones[LEG + i * 2 + 1];
				// Nằm hay chúc xuống thì khuỷu gập dưới ngực, chỉ thấy cẳng chân duỗi ra trước.
				a.scale.y = b.scale.y = l;
				V.set(s * (hind ? 0.082 : 0.078), hind ? -0.035 : -0.07, hind ? -0.03 : 0.02).applyQuaternion(body.quaternion).add(body.position);
				limb(a, b, V, U.set(O[k], O[k + 1] + 0.005, O[k + 2]), K.set(s * 0.25, 0.2, hind ? 1 : -1), UP * l, LOW * l, hind ? 1 : -1);
			}
			// Đuôi cong ngược lên lưng, khúc xa trễ hơn khúc gần.
			V.set(0, 0.075, -0.115).applyQuaternion(bones[RUMP].quaternion).add(bones[RUMP].position);
			let pitch = O[TAIL_P], bias = O[RUMP * 6 + 4] * (1 - w.sleep) + w.sleep * 1.5 + 0.5 * wag;
			for (let i = 0; i < 4; i++) {
				if (fresh) lag[i].set(yaw.x + bias); else lag[i].to(yaw.x + bias, 24 - i * 3, 0.55, dt);
				const seg = bones[TAIL + i];
				seg.position.copy(V); seg.quaternion.setFromEuler(E.set(pitch, wrap(lag[i].x - yaw.x), 0));
				V.add(U.set(0, 0, -SEG).applyQuaternion(seg.quaternion)); V.y = max(V.y, 0.045);
				pitch += O[CURL]; bias += 0.3 * wag + w.sleep * 0.45;
			}
			fresh = false;
		},
	};
}

// ───────── Con nhỏ ─────────

/** Chất liệu riêng cho lưới vẽ gộp nhiều bản, để không phải đổi chương trình tô qua lại. */
const SWARM = PAINT.clone();
export const still = (b: Parts) => { const m = new THREE.Mesh(release(b.geometry()), PAINT); m.receiveShadow = true; return m; };
function swarm(b: Parts, n: number) {
	const m = new THREE.InstancedMesh(release(b.geometry()), SWARM, n);
	m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	return m;
}
const at = new THREE.Matrix4(), turn = new THREE.Matrix4();
const place = (m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, s = 1) => m.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(s));

/** Đàn chim sẻ: thân và cánh, mỗi thứ một lần vẽ cho cả đàn. */
export function makeBirds(n: number) {
	const b = new Body(), brown = "#9a6a43", dark = "#6b452c";
	b.add(blob(0.062, 0.06, 0.092, 2, 9), brown).add(blob(0.052, 0.045, 0.075, 2, 8), "#f3e2c8", { y: -0.022, z: 0.012 });
	b.add(blob(0.05, 0.048, 0.05, 2, 9), "#7d4b2d", { y: 0.062, z: 0.066 }).add(blob(0.036, 0.028, 0.03, 2, 7), "#f8ecd8", { y: 0.05, z: 0.088 }).add(blob(0.018, 0.018, 0.011, 2, 6), INK, { y: 0.03, z: 0.106 });
	b.add(new THREE.ConeGeometry(0.014, 0.036, 5), "#4a3a35", { y: 0.06, z: 0.126, rx: PI / 2 }).box(0.042, 0.012, 0.11, dark, { y: 0.012, z: -0.125, rx: 0.15 }, 0);
	for (const s of [-1, 1]) b.add(blob(0.0085, 0.0085, 0.0085, 2, 5), INK, { x: s * 0.038, y: 0.07, z: 0.092 }).cyl(0.0045, 0.0045, 0.05, "#c98a5a", { x: s * 0.022, y: -0.068, z: 0.012 }, 4);
	const body = swarm(b, n), wing = swarm(new Body().add(blob(0.075, 0.009, 0.042, 2.2, 8), brown, { x: 0.065 }).add(blob(0.05, 0.008, 0.026, 2.2, 6), dark, { x: 0.105, y: -0.002, z: -0.02 }), n * 2), root = new THREE.Group();
	const flap = new Float32Array(n);
	root.add(body, wing);
	return {
		root,
		update(list: Bird[], t: number, dt: number) {
			for (let i = 0; i < n; i++) {
				const o = list[i], air = o.mode === "fly", s = o.mode === "away" ? 0 : 1.25;
				flap[i] += ((air ? 1 : 0) - flap[i]) * (1 - exp(-16 * dt));
				const k = flap[i], beat = sin(t * 34 + i * 2), pitch = air ? -0.35 * cos(PI * o.u) : -0.2 + 1.05 * sin(PI * o.peck) + 0.05 * sin(t * 2 + i * 3);
				body.setMatrixAt(i, place(at, o.x, o.y + 0.112, o.z, pitch, o.yaw, 0, s));
				for (let j = 0; j < 2; j++) {
					const q = j ? -1 : 1;
					// Đậu thì cánh xếp dọc thân, bay thì dang ngang mà vỗ.
					place(turn, q * (0.05 - 0.015 * k), 0.018, 0.028, 0, q * 1.42 * (1 - k) + (j ? PI : 0), 0.12 * (1 - k) + k * beat * 0.95);
					wing.setMatrixAt(i * 2 + j, turn.premultiply(at));
				}
			}
			body.instanceMatrix.needsUpdate = wing.instanceMatrix.needsUpdate = true;
		},
	};
}

export function makeTurtle() {
	const root = new THREE.Group(), b = new Body(), skin = "#8aa85c";
	b.add(lump(0.15, 0.115, 0.17, 2.1, 24, 0, 0, PI / 2), "#6f7d3f", { y: 0.05 }).add(blob(0.168, 0.026, 0.188, 2.2, 14), "#a8924e", { y: 0.055 }).add(blob(0.14, 0.03, 0.16, 2.2, 10), "#e6cf8b", { y: 0.038 });
	b.add(blob(0.05, 0.02, 0.055, 3, 8), "#8d9a4c", { y: 0.155 });
	for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; b.add(blob(0.043, 0.014, 0.043, 3, 7), "#8d9a4c", { x: sin(a) * 0.097, y: 0.127, z: cos(a) * 0.11, rx: cos(a) * 0.62, rz: -sin(a) * 0.68 }); }
	b.add(new THREE.ConeGeometry(0.016, 0.06, 6), skin, { y: 0.045, z: -0.2, rx: -PI / 2 });
	const shell = still(b), h = new Body().add(blob(0.046, 0.04, 0.055, 2.1, 9), skin, { z: 0.05 }).pill(0.027, 0.07, skin, { y: -0.012, z: -0.015, rx: PI / 2 });
	for (const s of [-1, 1]) h.add(blob(0.009, 0.009, 0.009, 2, 6), INK, { x: s * 0.035, y: 0.014, z: 0.078 }).add(blob(0.012, 0.008, 0.006, 2, 5), "#e58a6a", { x: s * 0.042, y: -0.006, z: 0.06 });
	const head = still(h), feet = swarm(new Body().add(blob(0.036, 0.024, 0.055, 2.2, 7), skin, { z: 0.03 }), 4), crawl = new Spring();
	const leaf = still(new Body().add(blob(0.085, 0.008, 0.06, 2, 9), C.leaf, { y: 0.03, rx: 0.12 }).add(blob(0.06, 0.008, 0.05, 2, 8), "#a9cf6b", { x: 0.03, y: 0.042, z: 0.01, rz: 0.35 }).pill(0.007, 0.13, "#e6f0c0", { y: 0.04, rz: PI / 2 }));
	leaf.position.z = 0.33;
	shell.castShadow = true;
	root.add(shell, head, feet, leaf);
	let gait = 0;
	return {
		root,
		update(k: Turtle, t: number, dt: number) {
			const go = hypot(k.x - root.position.x, k.z - root.position.z), out = 1 - k.hide;
			gait += min(go, 0.1) * 26;
			const walk = min(1, max(0, crawl.to(go > 1e-4 ? 1 : 0, 8, 1, dt)));
			root.position.set(k.x, 0, k.z); root.rotation.set(0, k.yaw, walk * 0.035 * sin(gait));
			const eat = k.leaf > 0 ? 1 : 0, love = k.love * out, look = (1 - walk) * sin(t * 0.55) * 0.6 * out * (1 - love) * (1 - eat);
			leaf.visible = eat > 0; leaf.scale.setScalar(0.25 + 0.75 * k.leaf);
			head.position.set(0.012 * look, 0.06 + 0.03 * out * (0.6 + 0.4 * sin(t * 0.8)), 0.075 + 0.105 * out + 0.035 * love + eat * (0.03 + 0.02 * sin(t * 2.6))); head.position.y += 0.03 * love - eat * 0.03; head.rotation.set(-0.12 * out - 0.35 * love + eat * (0.3 + 0.2 * sin(t * 5.2)), look, 0.12 * love * sin(t * 1.7)); head.scale.setScalar(0.72 + 0.28 * out);
			for (let i = 0; i < 4; i++) {
				const s = i % 2 ? -1 : 1, front = i < 2, step = sin(gait + (i === 0 || i === 3 ? 0 : PI)) * walk;
				feet.setMatrixAt(i, place(at, s * (0.085 + 0.04 * out), 0.024 + 0.012 * max(0, step), front ? 0.105 : -0.115, 0, s * ((front ? 0.75 : 2.3) - 0.4 * step), 0, 0.6 + 0.4 * out));
			}
			feet.instanceMatrix.needsUpdate = true;
		},
	};
}

export function makeRobot() {
	const root = new THREE.Group(), b = new Body();
	b.cyl(0.2, 0.2, 0.065, "#f4ead9", { y: 0.06 }, 22).cyl(0.185, 0.2, 0.018, "#fffaf0", { y: 0.1 }, 22).cyl(0.203, 0.203, 0.02, C.clay, { y: 0.058 }, 22).cyl(0.055, 0.06, 0.028, C.dark, { y: 0.118, z: -0.03 }, 14).cyl(0.018, 0.018, 0.006, C.good, { y: 0.111, z: 0.1 }, 8);
	for (const s of [-1, 1]) b.add(blob(0.014, 0.02, 0.008, 2, 7), INK, { x: s * 0.05, y: 0.066, z: 0.204 });
	const mesh = still(b), brush = still(new Body().box(0.15, 0.008, 0.012, C.teal, {}, 0).box(0.012, 0.008, 0.15, C.teal, {}, 0));
	brush.position.set(0.14, 0.018, 0.13); mesh.add(brush);
	// Đế sạc đứng yên sau lưng.
	const dock = still(new Body().box(0.1, 0.17, 0.32, C.dark, { y: 0.085 }, 0.03).box(0.3, 0.014, 0.32, "#5a5160", { x: -0.12, y: 0.007 }, 0).box(0.012, 0.02, 0.1, C.good, { x: -0.052, y: 0.135 }, 0));
	dock.position.set(DOCK.x + 0.26, 0, DOCK.z);
	root.add(mesh, dock);
	const px = new Spring(), pz = new Spring();
	let fresh = true;
	return {
		root,
		update(r: Robot, t: number, dt: number) {
			if (fresh || hypot(r.x - px.x, r.z - pz.x) > 1.5) { px.set(r.x); pz.set(r.z); fresh = false; } else { px.to(r.x, 14, 1, dt); pz.to(r.z, 14, 1, dt); }
			mesh.position.set(px.x, r.on ? 0.002 * sin(t * 31) : 0, pz.x); mesh.rotation.y = r.yaw;
			if (r.on) brush.rotation.y = -t * 9;
		},
	};
}

/** Bát hạt và quả bóng của chó. */
export function makeToys() {
	const root = new THREE.Group(), bowl = still(new Body().add(new THREE.LatheGeometry([[0.15, 0.004], [0.136, 0.078], [0.122, 0.074], [0.112, 0.014], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 20), "#6fa3a0").add(blob(0.03, 0.022, 0.004, 2, 8), "#fffaf0", { y: 0.04, z: 0.149, rx: -0.15 })), food = new Body().add(blob(0.112, 0.035, 0.112, 2, 12), "#8a5a3a", { y: 0.05 });
	for (let i = 0; i < 9; i++) food.add(blob(0.016, 0.011, 0.016, 2, 5), i % 2 ? "#b57a4c" : "#6f452c", { x: sin(i * 2.4) * 0.028 * sqrt(i), y: 0.086 - i * 0.0022, z: cos(i * 2.4) * 0.028 * sqrt(i) });
	const grain = still(food);
	const ball = still(new Body().add(blob(BALL, BALL, BALL, 2, 14), "#c9dc4a").add(new THREE.TorusGeometry(BALL * 0.976, 0.005, 5, 18), "#fffdf2", { rx: 0.5, ry: 0.4 }));
	bowl.position.set(DOG_BOWL.x, 0, DOG_BOWL.z); bowl.add(grain); ball.castShadow = true;
	root.add(bowl, ball);
	return {
		root,
		update(b: Ball, food: number, mouth: THREE.Vector3, dt: number) {
			grain.visible = food > 0; grain.position.y = -0.045 * (1 - food); grain.scale.set(0.75 + 0.25 * food, 1, 0.75 + 0.25 * food);
			ball.visible = b.at !== "hand";
			const p = ball.position, x = p.x, z = p.z;
			if (b.at === "mouth") { p.lerp(mouth, 1 - exp(-22 * dt)); return; }
			p.set(b.x, b.y, b.z);
			// Lăn đúng theo quãng đường đi.
			const go = hypot(x - p.x, z - p.z);
			if (go > 1e-4 && go < 1) ball.quaternion.premultiply(Q.setFromAxisAngle(V.set(p.z - z, 0, x - p.x).normalize(), go / BALL));
		},
	};
}

/** Thạch sùng bám tường bắc, chạy thì uốn mình, đứng thì chỉ ngoe nguẩy đuôi. */
export function makeGecko() {
	const root = new THREE.Group(), skin = "#dcb98c", spot = "#b58d62";
	// Body dùng chung một vùng nhớ, nên phải dựng xong nửa này mới tới nửa kia.
	const legs = (b: Body, y: number, up: number) => { for (const s of [-1, 1]) b.pill(0.008, 0.05, skin, { x: s * 0.045, y: y + up * 0.012, rz: -s * up * 1.05 }).add(blob(0.016, 0.016, 0.006, 2, 6), skin, { x: s * 0.075, y: y + up * 0.028, z: -0.002 }); return still(b); };
	const front = new Body().add(blob(0.031, 0.05, 0.02, 2, 8), skin, { y: 0.035 }).add(blob(0.03, 0.036, 0.02, 2.1, 8), skin, { y: 0.098 });
	for (const s of [-1, 1]) front.add(blob(0.009, 0.009, 0.009, 2, 6), INK, { x: s * 0.023, y: 0.108, z: 0.012 });
	const a = legs(front, 0.045, 1), b = legs(new Body().add(blob(0.03, 0.055, 0.02, 2, 8), skin, { y: -0.03 }).add(blob(0.016, 0.012, 0.008, 2, 6), spot, { y: -0.03, z: 0.016 }), -0.05, -1), tail = still(new Body().add(new THREE.ConeGeometry(0.019, 0.15, 7).rotateX(PI), skin, { y: -0.075 }).add(blob(0.013, 0.01, 0.012, 2, 6), spot, { y: -0.05, z: 0.006 }));
	tail.position.y = -0.075; b.add(tail); root.add(a, b); root.scale.setScalar(1.3);
	const turn = new Swivel();
	let gait = 0;
	return {
		root,
		update(g: Gecko, t: number, dt: number) {
			root.visible = g.on;
			if (!g.on) return;
			gait += hypot(g.x - root.position.x, g.y - root.position.y) * 32;
			root.position.set(g.x, g.y, 0.03); root.rotation.z = -turn.to(g.dir, 22, 1, dt);
			const s = g.run ? sin(gait) : 0;
			a.rotation.z = 0.32 * s; b.rotation.z = -0.38 * s; tail.rotation.z = 0.6 * s + (g.run ? 0 : 0.28 * sin(t * 1.9) + 0.1 * sin(t * 5.3));
		},
	};
}

/** Hai con bướm và một con chuồn chuồn ớt quanh hồ. */
export function makeBugs() {
	const root = new THREE.Group(), wing = new Body().add(blob(0.05, 0.004, 0.044, 2, 8), "#ffffff", { x: 0.052, z: 0.024, ry: 0.4 }).add(blob(0.036, 0.004, 0.034, 2, 7), "#ffe9c4", { x: 0.04, z: -0.036 }).add(blob(0.013, 0.0045, 0.012, 2, 5), "#5a4048", { x: 0.09, z: 0.036 }).add(blob(0.007, 0.007, 0.05, 2, 5), "#4a3438");
	const wings = swarm(wing, 4), body = new Body().add(blob(0.018, 0.018, 0.034, 2, 7), "#d8432f", { z: 0.03 }).pill(0.0085, 0.15, "#e25a3c", { z: -0.07, rx: PI / 2 }).add(blob(0.021, 0.021, 0.021, 2, 7), "#8c2a22", { z: 0.07 });
	for (let i = 0; i < 4; i++) wings.setColorAt(i, new THREE.Color(i < 2 ? "#ffd257" : "#8fc9ee"));
	const dragon = still(body), veil = still(new Body().add(blob(0.17, 0.003, 0.02, 2.2, 8), "#eef4f2", { z: 0.045 }).add(blob(0.155, 0.003, 0.023, 2.2, 8), "#dfeaea", { z: 0.008 }));
	veil.position.y = 0.016; dragon.add(veil); dragon.scale.setScalar(1.15);
	root.add(wings, dragon);
	return {
		root,
		update(list: Bug[], t: number) {
			for (let i = 0; i < 2; i++) {
				const o = list[i], beat = o.rest ? 0.85 + 0.45 * sin(t * 2.2 + i) : 0.35 + 0.95 * sin(t * (17 + i * 2)), y = o.y.x + (o.rest ? 0 : 0.05 * sin(t * 6.3 + i));
				place(at, o.x.x, y, o.z.x, -0.15, o.yaw, 0, o.on ? 1.35 : 0);
				for (let j = 0; j < 2; j++) wings.setMatrixAt(i * 2 + j, place(turn, 0, 0, 0, 0, 0, j ? PI - beat : beat).premultiply(at));
			}
			wings.instanceMatrix.needsUpdate = true;
			const d = list[2], v = hypot(d.x.v, d.z.v);
			dragon.visible = d.on;
			dragon.position.set(d.x.x, d.y.x + 0.02 * sin(t * 3), d.z.x); dragon.rotation.set(min(0.35, v * 0.12), d.yaw, 0); veil.scale.y = 1 + 4 * Math.abs(sin(t * 41));
		},
	};
}
