// Camera chéo kiểu isometric: kéo để di chuyển, lăn để phóng to, bấm vào người thì lướt tới.
import * as THREE from "three";
import { W } from "../sim/layout.ts";

const AZ = Math.PI / 4, EL = 0.62, FOV = 22, NEAR = 11, HEAD = 1.3;

export class View {
	camera = new THREE.PerspectiveCamera(FOV, 1, 5, 220);
	private at = new THREE.Vector3(W / 2, 0, 7);
	private to = new THREE.Vector3(W / 2, 0, 7);
	private dist = 60;
	private distTo = 60;
	private far = 90;
	private depth = 14;
	private shift = 0;
	private shiftTo = 0;
	private size = new THREE.Vector2(1, 1);
	private athome = true;
	/** Phần cạnh dưới bị thanh nút che, tính bằng điểm ảnh. */
	private bar = 0;
	private down: { x: number; y: number; moved: boolean } | null = null;
	private ray = new THREE.Raycaster();
	private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
	private v = new THREE.Vector3();
	private n = new THREE.Vector2();
	/** Người dùng vừa tự kéo: thôi bám theo nhân viên. */
	onDrag = () => {};
	onClick = (_x: number, _y: number) => {};
	onHover = (_x: number, _y: number) => {};
	private canvas: HTMLCanvasElement;

	constructor(canvas: HTMLCanvasElement) {
		this.canvas = canvas;
		canvas.addEventListener("pointerdown", e => {
			this.down = { x: e.clientX, y: e.clientY, moved: false };
			canvas.setPointerCapture(e.pointerId);
		});
		canvas.addEventListener("pointermove", e => {
			const d = this.down;
			if (!d) return this.onHover(e.clientX, e.clientY);
			if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
			if (!d.moved) { d.moved = true; this.athome = false; canvas.style.cursor = "grabbing"; this.onDrag(); }
			const a = this.ground(d.x, d.y), ax = a.x, az = a.z, b = this.ground(e.clientX, e.clientY);
			this.to.x += ax - b.x; this.to.z += az - b.z;
			this.clamp();
			this.at.copy(this.to);
			this.place();
			d.x = e.clientX; d.y = e.clientY;
		});
		const end = (e: PointerEvent) => {
			if (this.down && !this.down.moved && e.type === "pointerup" && e.button === 0) this.onClick(e.clientX, e.clientY);
			this.down = null;
			canvas.style.cursor = "";
		};
		canvas.addEventListener("pointerup", end);
		canvas.addEventListener("pointercancel", end);
		canvas.addEventListener("wheel", e => {
			e.preventDefault();
			const old = this.distTo;
			this.distTo = THREE.MathUtils.clamp(old * Math.exp(e.deltaY * 0.0011), NEAR, this.far * 1.15);
			const p = this.ground(e.clientX, e.clientY), k = 1 - this.distTo / old;
			this.to.x += (p.x - this.to.x) * k; this.to.z += (p.z - this.to.z) * k;
			this.athome = false;
			this.clamp();
		}, { passive: false });
	}
	private ground(x: number, y: number): THREE.Vector3 {
		this.n.set((x / this.size.x) * 2 - 1, 1 - (y / this.size.y) * 2);
		this.ray.setFromCamera(this.n, this.camera);
		return this.ray.ray.intersectPlane(this.floor, this.v) ?? this.v.copy(this.to);
	}
	private clamp() {
		this.to.x = THREE.MathUtils.clamp(this.to.x, 0, W);
		this.to.z = THREE.MathUtils.clamp(this.to.z, 0, this.depth);
	}
	resize(w: number, h: number) {
		this.size.set(w, h);
		this.camera.aspect = w / h;
		this.fit();
	}
	private fit() {
		const span = (W + this.depth) * Math.SQRT1_2, tan = Math.tan((FOV * Math.PI) / 360);
		const tall = span * Math.sin(EL) + 5.4 * Math.cos(EL);
		const room = Math.max(0.5, 1 - (this.bar + 16) / this.size.y);
		this.far = Math.max(tall / 2 / tan / room / 0.95, span / 2 / tan / this.camera.aspect / 0.95);
		this.camera.far = this.far * 2.2;
		if (this.athome) this.home();
	}
	setBar(px: number) { if (px !== this.bar) { this.bar = px; this.fit(); } }
	setDepth(d: number) { if (d !== this.depth) { this.depth = d; this.fit(); } }
	home() {
		this.athome = true;
		// Đưa tâm phòng vào giữa khoảng trống phía trên thanh nút; góc phòng gần máy trông to hơn nên nhích lên thêm 5%.
		const up = (this.bar / 2 / this.size.y + 0.05) * 2 * this.far * Math.tan((FOV * Math.PI) / 360) - (2.1 - HEAD) * Math.cos(EL);
		const k = up / Math.sin(EL) / Math.SQRT2;
		this.to.set(W / 2 + k, 0, this.depth / 2 + k);
		this.distTo = this.far;
	}
	/** Lướt tới một chỗ; gọi liên tục để bám theo người. */
	fly(x: number, z: number, dist?: number) {
		this.athome = false;
		this.to.set(x, 0, z);
		this.clamp(); // người đang ở ngoài phố thì chỉ nhìn tới mép phòng
		if (dist) this.distTo = Math.min(dist, this.far);
	}
	setShift(px: number) { this.shiftTo = px / 2; }
	get moving(): boolean {
		return this.down !== null || this.at.distanceToSquared(this.to) > 1e-4 || Math.abs(this.dist - this.distTo) > 0.02 || Math.abs(this.shift - this.shiftTo) > 0.5;
	}
	private place() {
		const c = this.camera, r = this.dist * Math.cos(EL);
		c.position.set(this.at.x + Math.sin(AZ) * r, this.at.y + HEAD + Math.sin(EL) * this.dist, this.at.z + Math.cos(AZ) * r);
		c.lookAt(this.at.x, this.at.y + HEAD, this.at.z);
		c.setViewOffset(this.size.x, this.size.y, Math.round(this.shift), 0, this.size.x, this.size.y);
		c.updateMatrixWorld();
	}
	update(dt: number) {
		const k = 1 - Math.exp(-5 * dt);
		this.at.lerp(this.to, k);
		this.dist += (this.distTo - this.dist) * k;
		this.shift += (this.shiftTo - this.shift) * k;
		this.place();
	}
	/** Điểm trên màn hình và số đơn vị thế giới ứng với một điểm ảnh ở đó. */
	project(x: number, y: number, z: number): { x: number; y: number; scale: number } {
		const d = this.v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse).z;
		this.v.applyMatrix4(this.camera.projectionMatrix);
		return { x: ((this.v.x + 1) / 2) * this.size.x, y: ((1 - this.v.y) / 2) * this.size.y, scale: (2 * -d * Math.tan((FOV * Math.PI) / 360)) / this.size.y };
	}
	get element() { return this.canvas; }
}
