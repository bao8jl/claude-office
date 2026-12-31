// Hiệu ứng nhỏ: giấy màu, khói máy tính, hơi cà phê. Vị trí tính thẳng từ tuổi mỗi hạt nên không phụ thuộc số khung hình;
// riêng chỗ giấy chạm bàn hay sàn thì dò theo từng khung.
import * as THREE from "three";
import type { FxView } from "../contract.ts";
import { COLS, deskPos } from "../sim/layout.ts";
import { C, PROJECTS } from "./palette.ts";

interface Bit { on: boolean; age: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; tall: number; seed: number; land: number; floor: number; was: number; fade: number; color: THREE.Color }

const DRAG = 3, FALL = 1.15, FLOOR = 0.015, DESK = 0.845, REST = 1.6, SHRINK = 0.5;
const GREYS = ["#8d8792", "#a7a0a8", "#77717f"].map(c => new THREE.Color(c)), STEAM = new THREE.Color("#fffaf2");
const PAPER = [...PROJECTS.slice(0, 7), C.cream, C.coral].map(c => new THREE.Color(c));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Đặt hạt vào chỗ của nó, trả về độ sáng; 0 là hết đời. */
type Place = (b: Bit, o: THREE.Object3D) => number;

class Pool {
	mesh: THREE.InstancedMesh;
	private bits: Bit[];
	private next = 0;
	private place: Place;
	private o = new THREE.Object3D();
	private tint = new THREE.Color();
	private fade: THREE.InstancedBufferAttribute;
	constructor(n: number, g: THREE.BufferGeometry, m: THREE.Material, place: Place) {
		this.bits = Array.from({ length: n }, () => ({ on: false, age: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, tall: 1, seed: 0, land: Infinity, floor: FLOOR, was: 0, fade: 1, color: STEAM }));
		this.place = place;
		g.setAttribute("fade", this.fade = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute);
		this.mesh = new THREE.InstancedMesh(g, m, n);
		this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		this.mesh.setColorAt(0, STEAM);
		this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
		this.mesh.frustumCulled = this.mesh.visible = false;
	}
	/** Hết chỗ thì hạt cũ nhất nhường chỗ. */
	take(x: number, y: number, z: number): Bit {
		const b = this.bits[this.next];
		this.next = (this.next + 1) % this.bits.length;
		b.on = this.mesh.visible = true;
		b.age = 0; b.x = x; b.y = y; b.z = z; b.land = Infinity; b.floor = FLOOR; b.was = y; b.tall = 1; b.seed = Math.random() * 100;
		return b;
	}
	update(dt: number) {
		if (!this.mesh.visible) return;
		let n = 0;
		for (const b of this.bits) {
			if (!b.on) continue;
			b.age += dt;
			const light = this.place(b, this.o);
			if (!(b.on = light > 0)) continue;
			this.o.updateMatrix();
			this.mesh.setMatrixAt(n, this.o.matrix);
			this.fade.setX(n, b.fade);
			this.mesh.setColorAt(n++, this.tint.copy(b.color).multiplyScalar(light));
		}
		this.mesh.count = n;
		this.mesh.visible = n > 0;
		this.fade.needsUpdate = this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
	}
}

/** Mặt bàn hay sàn ở ngay dưới chỗ này. */
function ground(x: number, z: number): number {
	const first = deskPos(0), wide = deskPos(1).x - first.x, deep = deskPos(COLS).z - first.z;
	const col = Math.round((x - first.x) / wide), row = Math.round((z - 0.35 - first.z) / deep);
	return col >= 0 && col < COLS && row >= 0 && Math.abs(x - first.x - col * wide) < 1.13 && Math.abs(z - 0.35 - first.z - row * deep) < 0.55 ? DESK : FLOOR;
}
/** Giấy bung lên, lực cản hãm lại, chao như lá rụng, nằm lại bàn hay sàn một lát rồi mới tan. */
function paper(b: Bit, o: THREE.Object3D): number {
	const t = Math.min(b.age, b.land), burst = (1 - Math.exp(-DRAG * t)) / DRAG, loose = Math.min(1, t * 1.4), beat = t * (3.2 + (b.seed % 1) * 1.6) + b.seed, dir = b.seed * 7;
	// Lượn sang bên thì tờ giấy nghiêng theo và được nâng nhẹ; tới cuối nhịp thì khựng lại rồi trượt ngược về.
	const swing = Math.sin(beat), side = swing * loose * 0.24, lift = Math.cos(beat * 2) * loose * 0.05;
	const x = b.x + b.vx * burst + Math.cos(dir) * side, z = b.z + b.vz * burst + Math.sin(dir) * side;
	let y = b.y + (b.vy + FALL) * burst - FALL * t + lift;
	if (b.land === Infinity) {
		// Chỉ đậu lên mặt nào vừa rơi từ trên xuống, bay ngang dưới gầm bàn thì thôi.
		const g = ground(x, z);
		if (y <= g && b.was >= g - 0.02) { b.land = b.age; b.floor = g; } else if (y <= FLOOR) { b.land = b.age; b.floor = FLOOR; }
		b.was = y;
	}
	const left = b.land + REST + (b.seed % 1) * 0.8 + SHRINK - b.age, rest = b.land === Infinity ? 0 : Math.min(1, (b.age - b.land) / 0.16);
	if (left <= 0) return 0;
	y = Math.max(b.floor, y) + (rest > 0 ? 0.002 * (b.seed % 3) : 0);
	const tilt = Math.cos(beat) * 0.85 * loose, spin = Math.max(0, 1 - t * 1.1) * 9 * t;
	o.position.set(x, y, z);
	o.rotation.set((tilt * Math.sin(dir) + spin) * (1 - rest), b.seed + burst * 5, (-tilt * Math.cos(dir) + spin * 0.7) * (1 - rest));
	o.scale.setScalar(b.size * Math.min(1, left / SHRINK));
	// Tờ giấy nghiêng thì tối đi, tự tính để ban đêm giấy vẫn tươi màu.
	return 0.6 + 0.4 * Math.abs(Math.cos(o.rotation.x) * Math.cos(o.rotation.z));
}
/** Khói và hơi nước: bốc nhanh rồi chậm dần, càng lên càng nở và bị gió đưa đi, tan mềm. */
function puff(b: Bit, o: THREE.Object3D): number {
	const k = b.age / b.life;
	if (k >= 1) return 0;
	const rise = 1 - (1 - k) ** 1.7, high = b.vy * rise, wave = Math.sin(b.seed * 0.05 + k * 5) * b.size * 0.8 * k;
	o.position.set(b.x + b.vx * rise + wave + 0.3 * high * k, b.y + high, b.z + b.vz * rise - wave * 0.6 + 0.12 * high * k);
	const s = b.size * (0.45 + 1.25 * Math.sqrt(k));
	o.rotation.set(b.tall > 1 ? 0 : b.seed + k, b.seed + k * 2, Math.sin(b.seed + k * 5) * 0.3);
	o.scale.set(s, s * (1 + (b.tall - 1) * (1 - k * 0.6)), s);
	b.fade = Math.min(1, k * 6) * (1 - k) ** 1.1;
	return 1;
}

export function makeFx(): FxView {
	const root = new THREE.Group();
	const papers = new Pool(200, new THREE.PlaneGeometry(1, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), paper);
	const smoke = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.95, depthWrite: false });
	// Mỗi cụm khói mờ dần riêng, và mềm ở rìa.
	smoke.onBeforeCompile = s => {
		s.vertexShader = s.vertexShader.replace("void main() {", "attribute float fade;\nvarying float vFade;\nvoid main() {\nvFade = fade;");
		s.fragmentShader = s.fragmentShader.replace("void main() {", "varying float vFade;\nvoid main() {").replace("#include <opaque_fragment>", "diffuseColor.a *= vFade * smoothstep(0.0, 0.6, abs(normal.z));\n#include <opaque_fragment>");
	};
	const puffs = new Pool(96, new THREE.IcosahedronGeometry(1, 2), smoke, puff);
	root.userData.effect = true;
	root.add(papers.mesh, puffs.mesh);
	return {
		root,
		confetti(x, y, z) {
			for (let i = 0; i < 40; i++) {
				const b = papers.take(x, y, z), a = rnd(0, Math.PI * 2), out = Math.sqrt(Math.random()) * 3.4;
				b.vx = Math.cos(a) * out; b.vz = Math.sin(a) * out; b.vy = rnd(3.6, 6.4);
				b.size = rnd(0.15, 0.23); b.color = pick(PAPER);
			}
		},
		smoke(x, y, z) {
			const b = puffs.take(x + rnd(-0.08, 0.08), y, z + rnd(-0.08, 0.08));
			b.vx = rnd(-0.1, 0.22); b.vy = rnd(0.9, 1.25); b.vz = rnd(-0.12, 0.12);
			b.life = rnd(1.7, 2.3); b.size = rnd(0.11, 0.19); b.color = pick(GREYS);
		},
		steam(x, y, z) {
			const b = puffs.take(x + rnd(-0.03, 0.03), y, z + rnd(-0.03, 0.03));
			b.vx = rnd(-0.04, 0.04); b.vy = rnd(0.28, 0.4); b.vz = rnd(-0.04, 0.04);
			b.life = rnd(1.2, 1.7); b.size = rnd(0.028, 0.042); b.tall = 3.2; b.color = STEAM;
		},
		update(dt) { papers.update(dt); puffs.update(dt); },
		get active() { return papers.mesh.visible || puffs.mesh.visible; },
	};
}
