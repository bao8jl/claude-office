// Hiệu ứng nhỏ: giấy màu, khói máy tính, hơi cà phê. Vị trí tính thẳng từ tuổi mỗi hạt nên không phụ thuộc số khung hình.
import * as THREE from "three";
import type { FxView } from "../contract.ts";
import { C, PROJECTS } from "./palette.ts";

interface Bit { on: boolean; age: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; tall: number; seed: number; land: number; color: THREE.Color }

const DRAG = 3, FALL = 1.6, FLOOR = 0.015, REST = 0.9, SHRINK = 0.35;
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
	constructor(n: number, g: THREE.BufferGeometry, m: THREE.Material, place: Place) {
		this.bits = Array.from({ length: n }, () => ({ on: false, age: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, tall: 1, seed: 0, land: Infinity, color: STEAM }));
		this.place = place;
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
		b.age = 0; b.x = x; b.y = y; b.z = z; b.land = Infinity; b.tall = 1; b.seed = Math.random() * 100;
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
			this.mesh.setColorAt(n++, this.tint.copy(b.color).multiplyScalar(light));
		}
		this.mesh.count = n;
		this.mesh.visible = n > 0;
		this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
	}
}

/** Giấy bung lên, lực cản hãm lại, chao xuống, nằm lại sàn (y = 0) một lát rồi thu nhỏ. */
function paper(b: Bit, o: THREE.Object3D): number {
	const t = Math.min(b.age, b.land), burst = (1 - Math.exp(-DRAG * t)) / DRAG, sway = Math.min(1, t) * 0.13;
	const y = b.y + (b.vy + FALL) * burst - FALL * t;
	if (y <= FLOOR && b.land === Infinity) b.land = b.age;
	const left = b.land + REST + SHRINK - b.age;
	if (left <= 0) return 0;
	o.position.set(b.x + b.vx * burst + Math.sin(t * 4 + b.seed) * sway, Math.max(FLOOR, y), b.z + b.vz * burst + Math.cos(t * 3.4 + b.seed) * sway);
	const free = Math.min(1, Math.max(0, y - FLOOR) / 0.25);
	o.rotation.set(Math.sin(t * 7 + b.seed) * 1.5 * free, b.seed + t * 2, Math.cos(t * 5.6 + b.seed) * 1.2 * free);
	o.scale.setScalar(b.size * Math.min(1, left / SHRINK));
	// Tờ giấy nghiêng thì tối đi, tự tính để ban đêm giấy vẫn tươi màu.
	return 0.55 + 0.45 * Math.cos(o.rotation.x) * Math.cos(o.rotation.z);
}
/** Khói và hơi nước: phồng nhanh, bay lên chậm dần, lượn nhẹ, rồi nhỏ lại tới hết. */
function puff(b: Bit, o: THREE.Object3D): number {
	const k = b.age / b.life;
	if (k >= 1) return 0;
	const rise = 1 - (1 - k) ** 1.6, wave = Math.sin(b.seed + k * 6) * b.size * 0.6 * k;
	o.position.set(b.x + b.vx * rise + wave, b.y + b.vy * rise, b.z + b.vz * rise - wave);
	const s = b.size * Math.min(1, 0.35 + k * 3.2) * (1 - Math.max(0, (k - 0.35) / 0.65) ** 1.7);
	o.rotation.set(b.tall > 1 ? 0 : b.seed + k, b.seed + k * 2, Math.sin(b.seed + k * 5) * 0.3);
	o.scale.set(s, s * b.tall, s);
	return 1;
}

export function makeFx(): FxView {
	const root = new THREE.Group();
	const papers = new Pool(200, new THREE.PlaneGeometry(1, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), paper);
	const puffs = new Pool(96, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.8, depthWrite: false }), puff);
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
