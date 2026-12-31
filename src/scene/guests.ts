// Khách và con vật trong nhà: dựng một lần, ai ra khỏi cửa thì ẩn đi chờ lượt sau. Bộ não nằm ở src/sim/guests.ts.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { GuestsView } from "../contract.ts";
import { Guests, type Guest, type Job } from "../sim/guests.ts";
import { W } from "../sim/layout.ts";
import type { Sim } from "../sim/sim.ts";
import { footing } from "../sim/street.ts";
import { makeBirds, makeBugs, makeDog, makeGecko, makeRobot, makeToys, makeTurtle, still } from "./animals.ts";
import { release } from "./geo.ts";
import { C } from "./palette.ts";
import { ARM_L, ARM_R, Body, HEAD_Y, HIPS, LOWER, lump, mix, rollLook, SKULL, smooth, TORSO, type Look } from "./person-look.ts";
import { makePerson } from "./person.ts";

const { sin, cos, max, min, PI, exp } = Math;
const GO = "#2f9d63", GO_DARK = "#1f7348", SILVER = "#dfe6e6", NAVY = "#2f3f63", RUBBER = "#f3a6b4", PINK = "#f29bab";

/** Đồng phục từng vai: màu và mũ riêng, không ai đeo thẻ Claude, nhìn là biết không phải nhân viên. */
const base: Look = { ...rollLook(1), beard: "none", glasses: "none", headset: false, badge: false, bag: false, flower: false, hat: "none", apron: "", bottom: "long", wide: 1, tall: 1 };
const LOOKS: Record<Job, Look> = {
	cleaner: { ...base, hair: "lowbun", outfit: "polo", shirt: "#7fb8b0", hairColor: "#3a2a2a", skin: "#eab58c", pants: "#4a5878", shoes: "#fff3e2", accent: C.mustard, apron: "#f0c75e" },
	shipper: { ...base, hair: "buzz", outfit: "anorak", shirt: GO, hairColor: "#2b2126", skin: "#d29a6e", pants: "#2f3340", shoes: "#3d3a4b", accent: GO_DARK },
	guard: { ...base, hair: "short", outfit: "shirt", shirt: "#a9c4de", hairColor: "#8b8791", skin: "#d29a6e", pants: NAVY, shoes: "#3d3a4b", accent: NAVY, hat: "cap", beard: "moustache" },
	tea: { ...base, hair: "ponytail", outfit: "tee", shirt: "#fff1dc", hairColor: "#5a3a2b", skin: "#f8c9a4", pants: "#6b5a4e", shoes: "#fff3e2", accent: PINK, hat: "cap", apron: PINK },
	visitor: { ...base, hair: "bob", outfit: "sweater", shirt: "#b7a6d9", hairColor: "#2d2f45", skin: "#ffdcc2", pants: "#8fa3b5", shoes: "#c95f4a", accent: "#6fa3a0", hat: "bucket", glasses: "round" },
};
const strap = (b: Body, c: string) => { for (const s of [-1, 1]) b.box(0.05, 0.34, 0.02, c, { x: s * 0.13, y: 0.32, z: 0.176, rx: -0.06 }, 0, TORSO).box(0.05, 0.02, 0.3, c, { x: s * 0.13, y: 0.505, z: 0.03, rx: 0.1 }, 0, TORSO); };
/** Đồ mặc thêm, gắn thẳng vào xương rồi gộp chung một lưới với người. */
const WEAR: Partial<Record<Job, (b: Body) => void>> = {
	cleaner(b) { // găng cao su, khăn lau giắt hông
		for (const [arm, s] of [[ARM_L, 1], [ARM_R, -1]]) b.add(lump(0.076, 0.09, 0.068, 2.2, 14), RUBBER, { y: -LOWER }, arm + 1).cyl(0.078, 0.07, 0.13, RUBBER, { y: -LOWER + 0.1 }, 10, arm + 1).add(lump(0.029, 0.047, 0.031, 2, 9), RUBBER, { x: -s * 0.055, y: -LOWER + 0.015, z: 0.035, rz: -s * 0.5 }, arm + 1);
		b.box(0.05, 0.17, 0.13, "#ffffff", { x: 0.232, y: -0.04, z: 0.03, rz: 0.1 }, 0.02, HIPS).box(0.052, 0.03, 0.132, C.teal, { x: 0.24, y: -0.09, z: 0.03, rz: 0.1 }, 0, HIPS);
	},
	shipper(b) { // mũ bảo hiểm nửa đầu, thùng giữ nhiệt có vạch phản quang
		b.add(lump(0.43, 0.4, 0.41, 2.25, 30, 0, 0, 1.42), GO, { y: HEAD_Y + 0.02, z: -0.01 }, SKULL).add(new THREE.TorusGeometry(0.424, 0.017, 5, 24).scale(1, 0.955, 1), GO_DARK, { y: HEAD_Y + 0.08, z: -0.01, rx: PI / 2 }, SKULL);
		b.add(lump(0.055, 0.02, 0.34, 2.6, 12), SILVER, { y: HEAD_Y + 0.405, z: -0.02 }, SKULL).add(lump(0.26, 0.018, 0.14, 2.3, 16), GO_DARK, { y: HEAD_Y + 0.115, z: 0.38, rx: 0.22 }, SKULL);
		b.box(0.52, 0.54, 0.4, GO, { y: 0.31, z: -0.385 }, 0.05, TORSO).box(0.53, 0.05, 0.41, SILVER, { y: 0.24, z: -0.385 }, 0, TORSO).box(0.535, 0.03, 0.415, GO_DARK, { y: 0.5, z: -0.385 }, 0, TORSO).box(0.2, 0.13, 0.012, "#fffaf0", { y: 0.4, z: -0.588 }, 0, TORSO).box(0.13, 0.025, 0.012, GO_DARK, { y: 0.4, z: -0.594 }, 0, TORSO);
		strap(b, GO_DARK);
	},
	guard(b) { // cầu vai, phù hiệu tay, bộ đàm, thắt lưng
		for (const [arm, s] of [[ARM_L, 1], [ARM_R, -1]]) b.box(0.13, 0.025, 0.1, NAVY, { x: s * 0.18, y: 0.512, z: 0, rz: -s * 0.3 }, 0, TORSO).box(0.012, 0.09, 0.075, C.mustard, { x: s * 0.079, y: -0.12 }, 0, arm);
		b.cyl(0.232, 0.232, 0.055, "#3a3340", { y: 0.075, sz: 0.78 }, 18, HIPS).box(0.07, 0.05, 0.02, C.mustard, { y: 0.075, z: 0.182 }, 0, HIPS);
		b.box(0.06, 0.13, 0.05, C.dark, { x: 0.13, y: 0.33, z: 0.178 }, 0.01, TORSO).cyl(0.008, 0.008, 0.1, C.dark, { x: 0.15, y: 0.44, z: 0.178 }, 5, TORSO).box(0.07, 0.022, 0.012, C.mustard, { x: -0.11, y: 0.38, z: 0.165 }, 0, TORSO);
		b.box(0.075, 0.075, 0.012, C.mustard, { y: HEAD_Y + 0.25, z: 0.375, rx: -0.42, rz: PI / 4 }, 0, SKULL);
	},
};

// ───────── Đồ nghề ─────────

const CUPS = ["#c98f62", "#e7a7b2", "#a9c77d", "#8a5a44"];
/** Cây lau phẳng, gốc ở giữa bàn lau, cán dọc theo +Y dài 1,5. */
const mop = () => new Body().box(0.46, 0.028, 0.14, C.teal, { y: 0.03 }, 0.01).box(0.48, 0.022, 0.16, "#eef4ee", { y: 0.011 }, 0.01).cyl(0.026, 0.034, 0.07, "#4a4450", { y: 0.075 }, 8).cyl(0.013, 0.013, 1.35, "#cfd6da", { y: 0.77 }, 7).cyl(0.019, 0.019, 0.3, C.teal, { y: 1.35 }, 8);
/** Bình tưới, gốc ở quai cầm, vòi chĩa ra +Z. */
const can = () => new Body().cyl(0.095, 0.115, 0.2, C.teal, { y: -0.18 }, 14).cyl(0.097, 0.097, 0.014, "#3b7a78", { y: -0.075 }, 14).add(new THREE.TorusGeometry(0.085, 0.014, 5, 12, PI), "#3b7a78", { y: -0.085, ry: PI / 2 })
	.cyl(0.013, 0.02, 0.32, C.teal, { y: -0.16, z: 0.21, rx: 0.85 }, 7).cyl(0.045, 0.018, 0.045, "#3b7a78", { y: -0.045, z: 0.345, rx: 0.95 }, 10);
/** Thùng giấy dán băng keo, có tem trắng; gốc ở đáy. */
const parcel = () => new Body().box(0.44, 0.28, 0.32, "#c99a67", { y: 0.14 }, 0.015).box(0.09, 0.284, 0.324, "#e8cda0", { y: 0.14 }, 0).box(0.13, 0.09, 0.006, "#ffffff", { x: -0.13, y: 0.17, z: 0.162 }, 0).box(0.09, 0.012, 0.004, C.ink, { x: -0.13, y: 0.18, z: 0.166 }, 0).box(0.09, 0.025, 0.004, C.ink, { x: -0.13, y: 0.15, z: 0.166 }, 0);
/** Khay giấy bốn ly trà sữa trân châu. */
const cups = () => {
	const b = new Body().box(0.36, 0.09, 0.36, "#d9b88c", { y: 0.045 }, 0.02);
	CUPS.forEach((c, i) => {
		const x = (i % 2 - 0.5) * 0.17, z = ((i >> 1) - 0.5) * 0.17;
		b.cyl(0.062, 0.05, 0.19, c, { x, y: 0.125, z }, 10).cyl(0.052, 0.05, 0.04, "#4a2f28", { x, y: 0.05, z }, 10).cyl(0.066, 0.066, 0.016, "#ffffff", { x, y: 0.225, z }, 10).cyl(0.0095, 0.0095, 0.13, i % 2 ? C.teal : PINK, { x: x + 0.014, y: 0.28, z, rz: -0.12 }, 5);
	});
	return b;
};
const laptop = () => new Body().box(0.36, 0.018, 0.25, "#c9ced6", {}, 0).box(0.3, 0.004, 0.11, "#5a5663", { y: 0.011, z: 0.03 }, 0).box(0.36, 0.24, 0.014, "#c9ced6", { y: 0.115, z: 0.165, rx: 0.33 }, 0).box(0.32, 0.2, 0.004, "#bfe3ee", { y: 0.117, z: 0.156, rx: 0.33 }, 0).add(lump(0.03, 0.03, 0.004, 2, 12), C.clay, { y: 0.115, z: 0.174, rx: 0.33 });
const torch = () => new Body().cyl(0.024, 0.024, 0.17, C.dark, { rx: PI / 2 }, 9).cyl(0.045, 0.028, 0.06, C.dark, { z: 0.1, rx: PI / 2 }, 11).cyl(0.038, 0.038, 0.006, "#fff3c4", { z: 0.132, rx: PI / 2 }, 11);

/** Ánh đèn pin giả: chóp sáng nhạt dần và vũng sáng trên sàn, cộng màu nên không cần đèn thật. */
/** forceSinglePass: đèn cộng sáng nên vẽ hai mặt một lượt là đủ; để mặc định thì mỗi khung Three chọn lại bộ tô hai lần. */
const GLOW = new THREE.MeshBasicMaterial({ forceSinglePass: true, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
function glow(g: THREE.BufferGeometry, bright: (x: number, y: number, z: number) => number) {
	const P = g.attributes.position, c = new Float32Array(P.count * 3);
	for (let i = 0; i < P.count; i++) { const k = bright(P.getX(i), P.getY(i), P.getZ(i)); c[i * 3] = k; c[i * 3 + 1] = k * 0.86; c[i * 3 + 2] = k * 0.58; }
	g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.deleteAttribute("normal"); g.deleteAttribute("uv");
	const m = new THREE.Mesh(release(g), GLOW);
	m.renderOrder = 6;
	return m;
}
const SPOT = 2.3, DROP = 0.42;

// ───────── Một người khách ─────────

const Q = new THREE.Quaternion(), V = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), UPWARD = new THREE.Vector3(0, 1, 0);

function makeGuest(g: Guest) {
	const p = makePerson(LOOKS[g.job], false), mesh = p.root.children[0] as THREE.SkinnedMesh, bones = mesh.skeleton.bones, root = new THREE.Group(), wear = WEAR[g.job];
	if (wear) {
		const b = new Body();
		wear(b);
		const more = b.geometry(), all = mergeGeometries([mesh.geometry, more])!;
		mesh.geometry.dispose(); more.dispose();
		mesh.geometry = release(all);
	}
	root.add(p.root);
	const hang = (b: Body, into: THREE.Object3D = p.root) => { const m = still(b); into.add(m); return m; };
	const tool = g.job === "cleaner" ? hang(mop()) : null, pail = g.job === "cleaner" ? hang(can()) : null, note = g.job === "visitor" ? hang(laptop()) : null, lamp = g.job === "guard" ? hang(torch()) : null;
	const load = g.job === "shipper" ? hang(parcel(), root) : g.job === "tea" ? hang(cups(), root) : null, wide = g.job === "shipper" ? 0.245 : 0.2;
	const water = pail && hang(new Body().add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(0, 0, 0.12), new THREE.Vector3(0, -0.55, 0.2)), 6, 0.016, 5), "#cfeaf5"));
	if (load) load.castShadow = true;
	let pool: THREE.Mesh | null = null, beam: THREE.Mesh | null = null;
	if (lamp) {
		const h = SPOT / cos(DROP);
		beam = glow(new THREE.CylinderGeometry(0.035, 0.55, h, 18, 5, true).rotateX(-PI / 2).translate(0, 0, h / 2 + 0.12), (_x, _y, z) => 0.075 * (1 - z / (h + 0.13)) ** 1.6);
		lamp.add(beam);
		pool = glow(new THREE.CircleGeometry(0.75, 22).rotateX(-PI / 2), (x, _y, z) => 0.2 * (1 - (x * x + z * z) / 0.5626));
		const core = glow(new THREE.CircleGeometry(0.35, 18).rotateX(-PI / 2), (x, _y, z) => 0.17 * (1 - (x * x + z * z) / 0.1226));
		core.position.y = 0.004; pool.add(core); p.root.add(pool);
	}
	const grip = [0, 0], goal = p.grip, want = [false, false], torso = bones[TORSO];
	let busy = 0, down = 0, lap = 0, turn = 0;

	return {
		root,
		/** `depth` là chiều dài phòng: tường chặn ánh đèn pin. */
		update(g: Guest, depth: number, t: number, dt: number) {
			p.root.visible = g.on;
			if (load) load.visible = g.load !== 0;
			if (!g.on) return;
			const a = g.a, ease = 1 - exp(-6 * dt);
			// Đồ nghề đặt theo dáng khung hình trước: lệch một khung thì mắt không thấy, đổi lại tay né đầu và thân như mọi người.
			for (let n = 0; n < 2; n++) { grip[n] += ((want[n] ? 1 : 0) - grip[n]) * (1 - exp(-8 * dt)); goal[n].k = grip[n] < 0.01 ? 0 : smooth(grip[n]); }
			p.update(a, t, dt);
			if (a.trip) p.root.position.y = footing(p.root.position.x, p.root.position.z);
			const at = p.root.position, q = p.root.quaternion, yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), cy = cos(yaw), sy = sin(yaw), chest = torso.position.y + at.y;
			want[0] = want[1] = false;
			if (tool && pail) {
				tool.visible = !g.can; pail.visible = g.can;
				busy += (((g.act === "mop" && !g.hold) || g.act === "pour" ? 1 : 0) - busy) * ease;
				if (!g.can) {
					// Đẩy qua đẩy lại hình số tám trước mặt; đi đường thì xách dọc bên hông.
					const s = sin(t * 2.7), head = V.set(mix(-0.4, 0.34 * s, busy), mix(0.14, 0, busy), mix(0.2, 0.86 + 0.07 * sin(t * 5.4), busy));
					tool.position.copy(head);
					U.set(mix(-0.52, -0.13 - 0.05 * s, busy), mix(1.5, 1.2, busy), mix(0.1, 0.27, busy)).sub(head).normalize();
					tool.quaternion.setFromUnitVectors(UPWARD, U);
					// Bàn lau nằm bẹp trên sàn dù cán nghiêng: chỉ cán ngả, nên quay thêm theo hướng đẩy.
					tool.quaternion.multiply(Q.setFromAxisAngle(UPWARD, 0.35 * cos(t * 2.7) * busy));
					goal[1].copy(head).addScaledVector(U, mix(0.88, 0.95, busy)); want[1] = true;
					goal[0].copy(head).addScaledVector(U, 1.28); want[0] = busy > 0.3;
				} else {
					goal[1].set(mix(-0.34, -0.1, busy), mix(0.72, 1.1, busy), mix(0.06, 0.36, busy)); want[1] = true;
					goal[0].set(0.08, 0.98, 0.42); want[0] = busy > 0.5;
				}
			}
			if (load) {
				// 0 là đang ôm, 1 là đã đặt xuống; giữa chừng đi theo đường vồng, tay còn theo tới lúc chạm mặt bàn.
				if (g.load === 1 && g.time === 0) down = max(0, down - dt * 2);
				down = min(1, max(0, down + (g.load === 2 ? dt / 0.75 : -dt / 0.5)));
				if (g.load === 1) turn = yaw;
				const k = smooth(down), lift = sin(PI * k) * 0.08, hx = 0.4;
				P.set(at.x + sy * hx, chest - 0.02, at.z + cy * hx);
				load.position.set(mix(P.x, g.down.x, k), mix(P.y, g.down.y, k) + lift, mix(P.z, g.down.z, k)); load.rotation.y = turn;
				want[0] = want[1] = down < 0.93;
				const dx = load.position.x - at.x, dz = load.position.z - at.z, x = cy * dx - sy * dz, z = sy * dx + cy * dz;
				for (let n = 0; n < 2; n++) goal[n].set(x + (n ? -wide : wide), load.position.y - at.y + 0.08, z - 0.03);
			}
			if (note) {
				lap += ((a.y > 0.4 && a.pose !== "stand" ? 1 : 0) - lap) * ease;
				note.visible = lap > 0.03; note.scale.setScalar(max(0.03, lap));
				const hips = bones[HIPS].position;
				note.position.set(0, hips.y + 0.125, hips.z + 0.36);
				const tap = a.pose === "type" && a.mode === "at" && sin(t * 0.8) > -0.6 ? 0.016 : 0;
				for (let n = 0; n < 2; n++) { goal[n].set((n ? -0.085 : 0.085) + 0.02 * sin(t * 4.3 + n), note.position.y + 0.055 + tap * max(0, sin(t * 19 + n * 2.4)), note.position.z - 0.02); want[n] = lap > 0.6 && (a.pose === "type" || (n === 0 && a.pose === "drink")); }
			}
			if (lamp && pool && beam) {
				const w = 0.42 * sin(t * 0.75) + 0.16 * sin(t * 1.9), y = 1.02 + 0.015 * sin(t * 3);
				goal[1].set(-0.2 + 0.1 * sin(w), y, 0.42); want[1] = true;
				lamp.rotation.set(DROP, w, 0, "YXZ");
				// Đèn chĩa vào nhà thì dừng ở mặt tường, vũng sáng nằm trên tường chứ không lọt vào phòng.
				const gx = goal[1].x, gz = goal[1].z, dx = sin(yaw + w), dz = cos(yaw + w), lx = at.x + gx * cy + gz * sy, lz = at.z + gz * cy - gx * sy;
				const hx = lx < -0.3 ? (dx > 0 ? (-0.3 - lx) / dx : Infinity) : lx > W ? (dx < 0 ? (W - lx) / dx : Infinity) : 0, hz = lz < -0.3 ? (dz > 0 ? (-0.3 - lz) / dz : Infinity) : lz > depth ? (dz < 0 ? (depth - lz) / dz : Infinity) : 0;
				const r = max(hx, hz), ex = lx + dx * r, ez = lz + dz * r, hit = r < SPOT && ex > -0.31 && ex < W + 0.01 && ez > -0.31 && ez < depth + 0.01, far = hit ? r : SPOT;
				pool.position.set(gx + sin(w) * far, 0.055, gz + cos(w) * far); pool.scale.set(1, 1, 1.5); pool.rotation.set(0, w, 0);
				if (hit) {
					// Quay vũng sáng áp vào tường; nền nhà phía nam và đông chỉ là bờ thấp nên giữ dưới mép sàn.
					const nx = hx > hz ? -Math.sign(dx) : 0, nz = hx > hz ? 0 : -Math.sign(dz);
					U.set(nx * cy - nz * sy, 0, nz * cy + nx * sy);
					pool.position.addScaledVector(U, 0.04); pool.position.y = max(0.3, y - Math.tan(DROP) * r); pool.scale.set(0.8, 1, 0.8);
					pool.quaternion.setFromUnitVectors(UPWARD, U);
				}
				beam.scale.setScalar(far / SPOT);
			}
			const palm = bones[ARM_R + 1];
			V.set(0, -LOWER - 0.02, 0.02).applyQuaternion(palm.quaternion).add(palm.position);
			if (lamp) lamp.position.copy(V);
			if (pail && water && g.can) {
				pail.position.copy(V); pail.rotation.set(mix(0, 0.62, smooth(busy * 1.4 - 0.4)), 0, 0);
				water.visible = busy > 0.9 && g.act === "pour";
				water.position.set(0, -0.03, 0.36).applyQuaternion(pail.quaternion).add(V); water.scale.set(1 + 0.25 * sin(t * 23), 1, 1);
			} else if (water) water.visible = false;
		},
	};
}

/** Đèn pin của bảo vệ tới tối mới dựng: để sẵn một mảnh ẩn cho bộ tô được biên dịch từ lúc mở app. */
const LAMP = glow(new THREE.CircleGeometry(0.1, 3), () => 0);
LAMP.visible = false;

export function makeGuests(_sim: Sim): GuestsView & { brain: Guests; dog: THREE.Vector3; turtle: THREE.Vector3 } {
	const root = new THREE.Group(), brain = new Guests(), dog = makeDog(), birds = makeBirds(brain.birds.length), turtle = makeTurtle(), robot = makeRobot(), gecko = makeGecko(), bugs = makeBugs(), toys = makeToys();
	root.add(dog.root, birds.root, turtle.root, robot.root, gecko.root, bugs.root, toys.root);
	root.add(LAMP);
	const bodies = new Map<Job, ReturnType<typeof makeGuest>>();
	return {
		root, brain,
		/** Chỗ đang vẽ con vật, để bấm trúng hình chứ không phải chỗ trong bộ não. */
		dog: dog.root.position, turtle: turtle.root.position,
		update(sim, hour, t, dt, street = true) {
			brain.tick(sim, hour, dt);
			for (const g of brain.guests) {
				let b = bodies.get(g.job);
				if (!b && g.on) { b = makeGuest(g); bodies.set(g.job, b); root.add(b.root); }
				b?.update(g, sim.layout.depth, t, dt);
				// Tắt phố thì chỉ vẽ khách đã bước vào phòng.
				if (b) b.root.visible = street || (!g.a.trip && g.a.x > -0.5 && g.a.z < sim.layout.depth && g.a.z > 0);
			}
			dog.update(brain.dog, t, dt); toys.update(brain.ball, brain.food, dog.mouth, dt); birds.update(brain.birds, t, dt); turtle.update(brain.turtle, t, dt);
			robot.update(brain.robot, t, dt); gecko.update(brain.gecko, t, dt); bugs.update(brain.bugs, t);
		},
	};
}
