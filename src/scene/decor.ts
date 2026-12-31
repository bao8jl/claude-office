// Đồ trang trí văn phòng: đèn thả, dây đèn sân trong, ray đèn, bông spark phát sáng, bảng trắng, máy lạnh, đồng hồ, cửa kính.
import * as THREE from "three";
import { DOOR } from "../sim/layout.ts";
import { Bag, ROUND, sparkShape, SQUARE, tone, WARM, type Out } from "./furniture.ts";
import { wire } from "./garden.ts";
import { C } from "./palette.ts";

/** Khung cánh cửa chính bằng thép đen: bản lề ở z = 0, mở về +Z. Kính là lưới riêng (doorGlass). */
export function doorLeaf(): THREE.BufferGeometry {
	const b = new Bag(), w = 0.985, m = w / 2;
	for (const z of [0.035, w - 0.035]) b.box(0.05, 2.6, 0.07, C.black, 0, 0.03, z);
	for (const [y, h] of [[0.03, 0.12], [1.02, 0.05], [2.55, 0.08]]) b.box(0.05, h, w - 0.14, C.black, 0, y, m);
	for (const s of [-1, 1]) b.box(0.03, 0.6, 0.03, C.oak, s * 0.06, 0.85, w - 0.14).box(0.05, 0.03, 0.03, C.oak, s * 0.03, 0.9, w - 0.14).box(0.05, 0.03, 0.03, C.oak, s * 0.03, 1.38, w - 0.14);
	return b.geometry();
}

// --- Đèn thả và dây đèn -------------------------------------------------------------------------------------------------
interface Hang { x: number; y: number; z: number; s: number; drop: number }
const BULBS: Hang[] = Array.from({ length: 11 }, (_, i) => { const [x, y, z] = wire((i + 1) / 12); return { x, y, z, s: 0.5, drop: 0 }; });
/** Ba bóng thả trên quầy pha chế, treo ở một thanh thép vươn ra từ tường. */
const RAIL = { y: 3.8, z: 1.15 }, GLOBES: Hang[] = [12, 13.4, 14.8].map((x, i) => ({ x, y: RAIL.y, z: RAIL.z, s: 1, drop: 0.62 + (i % 2) * 0.16 }));
/** Bóng thuỷ tinh đục trên đuôi đèn đen, gốc ở chỗ treo. */
function globe(cord: number): THREE.BufferGeometry {
	const b = new Bag();
	if (cord) b.cyl(0.007, 0.007, cord, C.black, 0, -cord, 0, 4);
	b.cyl(0.05, 0.06, 0.1, C.black, 0, -cord - 0.1, 0, 8);
	const g = new THREE.SphereGeometry(0.17, 14, 10).toNonIndexed(), n = g.attributes.normal, col = new Float32Array(n.count * 3), c = new THREE.Color("#ffe6bd"), k = new THREE.Color();
	// Mép dưới sáng hơn mép trên cho ra khối tròn
	for (let i = 0; i < n.count; i++) k.copy(c).multiplyScalar(0.9 - 0.12 * n.getY(i) + 0.06 * n.getZ(i)).toArray(col, i * 3);
	g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.deleteAttribute("uv"); g.translate(0, -cord - 0.24, 0);
	return b.put(g, 0, 0, 0).geometry();
}
export function makeLamps(material: THREE.Material) {
	const root = new THREE.Group(), o = new THREE.Object3D(), sets = [BULBS, ...GLOBES.map(g => [g])].map(list => { const m = new THREE.InstancedMesh(globe(list[0].drop), material, list.length); root.add(m); return { m, list }; });
	let calm = false;
	/** Đung đưa như con lắc, mỗi bóng một nhịp. `live` về 0 thì đứng yên hẳn. */
	const update = (t: number, live: number) => {
		if (live < 0.01) { if (calm) return; live = 0; }
		calm = live === 0;
		for (const { m, list } of sets) {
			list.forEach((l, i) => {
				const p = l.x * 1.7 + l.z * 2.3, w = 2.1 - l.drop, a = l.drop ? 0.02 : 0.06;
				o.position.set(l.x, l.y, l.z); o.scale.setScalar(l.s);
				o.rotation.set(live * a * Math.sin(t * w + p), 0, live * a * Math.sin(t * w * 0.93 + p * 1.6));
				o.updateMatrix(); m.setMatrixAt(i, o.matrix);
			});
			m.instanceMatrix.needsUpdate = true;
		}
	};
	update(0, 0);
	for (const { m } of sets) m.computeBoundingSphere();
	return { root, update };
}

// --- Đồ treo tường ------------------------------------------------------------------------------------------------------
export const CLOCK = { x: 17.72, y: 2.75, r: 0.46 };
export function decorate(o: Out) {
	const s = o.solid;
	for (const l of BULBS) o.halo.flat(l.x, 0.052, l.z, 1.5, 1.5, ROUND, WARM, 0.22);
	// Thanh treo đèn trên quầy
	s.box(4.1, 0.035, 0.035, C.black, 13.4, RAIL.y, RAIL.z);
	for (const x of [11.4, 15.4]) s.box(0.035, 0.035, RAIL.z, C.black, x, RAIL.y, RAIL.z / 2).box(0.12, 0.12, 0.02, C.black, x, RAIL.y - 0.04, 0.01);
	// Ray đèn dọc tường góc nghỉ, đầu đèn chiếu vào tường
	s.box(5.9, 0.04, 0.05, C.black, 19.7, 3.86, 0.52);
	for (const x of [16.95, 19.7, 22.5]) s.box(0.03, 0.03, 0.5, C.black, x, 3.865, 0.25);
	for (const x of [17.72, 18.9, 20.06, 21.2]) {
		s.cyl(0.055, 0.055, 0.2, C.black, x, 3.62, 0.46, 10, { rx: 0.5 }).box(0.02, 0.1, 0.02, C.black, x, 3.77, 0.52);
		o.halo.north(x, 3.05, 0.02, 1.5, 1.9, ROUND, WARM, 0.42);
	}
	for (const x of [11.2, 17.2, 21]) o.halo.flat(x, 0.05, 2.4, 6.5, 4.6, ROUND, "#ffc894", 0.2);

	// Bông spark phát sáng trên kệ sách
	s.sub(0, 3.22, 11.5, Math.PI / 2, 1, b => b.cyl(0.74, 0.74, 0.05, C.black, 0, -0.025, 0.028, 40, { rx: Math.PI / 2 }));
	o.lit.sub(0.075, 3.22, 11.5, Math.PI / 2, 1, b => b.any(sparkShape(0.56), "#f47a4a", { sz: 1.1 }));
	o.halo.west(11.5, 3.22, 0.012, 2.9, 2.9, ROUND, C.clay, 0.6);
	// Bảng trắng có giấy nhớ
	s.sub(0, 0, 10.0, Math.PI / 2, 1, b => {
		b.box(1.3, 0.96, 0.03, C.black, 0, 2.72, 0.016).box(1.24, 0.9, 0.012, "#fbfbf8", 0, 2.75, 0.035).box(0.5, 0.025, 0.06, C.steel, 0.2, 2.7, 0.06);
		for (const [i, [x, y, c]] of ([[-0.42, 3.4, C.mustard], [-0.2, 3.41, C.mustard], [-0.42, 3.17, C.rose], [-0.2, 3.18, "#a9d8c4"], [-0.42, 2.94, "#a9cdee"]] as [number, number, string][]).entries()) b.box(0.17, 0.17, 0.004, c, x, y, 0.043, { rz: (i % 3 - 1) * 0.05 });
		// Sơ đồ ba ô nối nhau và vài dòng ghi
		for (const [x, y, c] of [[0.1, 3.42, C.clay], [0.42, 3.42, C.forest], [0.26, 3.14, C.ink]] as [number, number, string][]) for (const [w, h, dx, dy] of [[0.2, 0.012, 0, 0], [0.2, 0.012, 0, 0.12], [0.012, 0.12, -0.1, 0.006], [0.012, 0.12, 0.1, 0.006]]) b.box(w, h, 0.004, c, x + dx, y + dy, 0.043);
		b.box(0.1, 0.012, 0.004, C.ink, 0.26, 3.475, 0.043).box(0.012, 0.13, 0.004, C.ink, 0.26, 3.28, 0.043);
		for (let i = 0; i < 3; i++) b.box(0.44 - i * 0.09, 0.016, 0.004, C.stone, 0.26 - i * 0.045, 2.98 - i * 0.07, 0.043);
	});
	// Máy lạnh treo tường
	s.sub(0, 3.2, 12.98, Math.PI / 2, 1, b => {
		b.box(1.1, 0.36, 0.24, "#f7f6f3", 0, 0, 0.12, { r: 0.05, q: 2 }).box(0.96, 0.05, 0.05, "#c9c9c6", 0, 0.015, 0.215, { rx: 0.5 }).box(0.07, 0.022, 0.006, "#7fe0c8", 0.4, 0.13, 0.243);
	});

	// Đồng hồ tròn viền đen
	const { x, y, r } = CLOCK;
	s.cyl(r, r, 0.07, C.black, x, y - 0.035, 0.036, 36, { rx: Math.PI / 2 });
	// Hai đèn hắt bên biển hiệu
	for (const z of [DOOR.z - 1.5, DOOR.z + 1.42]) { s.box(0.1, 0.34, 0.09, C.black, 0.05, 2.4, z); o.lit.box(0.07, 0.012, 0.07, "#ffe2b0", 0.05, 2.742, z).box(0.07, 0.012, 0.07, "#ffe2b0", 0.05, 2.387, z); o.halo.west(z, 2.57, 0.014, 0.9, 2.0, SQUARE, WARM, 0.55); }
}
/** Ánh đèn dải hắt từ đỉnh tường xuống: nửa dưới của ô vuông mềm. */
export const WASH = [(SQUARE[0] + SQUARE[2]) / 2 - 0.01, 0.02, (SQUARE[0] + SQUARE[2]) / 2 + 0.01, 0.5];
export const oakSlats = (b: Bag, x0: number, x1: number, y0: number, y1: number) => { b.box(x1 - x0, y1 - y0, 0.012, tone(C.oakDark, 0.55), (x0 + x1) / 2, y0, 0.007); for (let x = x0 + 0.05; x < x1; x += 0.115) b.box(0.068, y1 - y0, 0.028, C.oak, x, y0, 0.026); };

/** Hơi nước bốc lên từ ấm trà, máy cà phê: vài tấm mỏng quay về camera, hình khói tính trong bộ tô. */
export function makeSteam() {
	const at: [number, number, number, number][] = [[12.03, 1.1, 1.32, 0.5], [14.26, 1.06, 1.34, 0.36], [18.86, 0.6, 3.5, 0.42]], pos: number[] = [], uv: number[] = [], seed: number[] = [], k = Math.SQRT1_2 * 0.36;
	at.forEach(([x, y, z, h], i) => { for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(x + (u - 0.5) * k * h * 2, y + v * h, z - (u - 0.5) * k * h * 2); uv.push(u, v); seed.push(i * 7.3); } });
	const g = new THREE.BufferGeometry(), live = { value: 0 }, t = { value: 0 };
	g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 1));
	const root = new THREE.Mesh(g, new THREE.ShaderMaterial({
		uniforms: { live, t }, transparent: true, depthWrite: false,
		vertexShader: "attribute float seed; varying vec2 vUv; varying float vS; void main() { vUv = uv; vS = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
		fragmentShader: `uniform float live, t; varying vec2 vUv; varying float vS;
void main() {
	float y = vUv.y, x = vUv.x - .5 + .2 * y * sin(y * 5. - t * 1.3 + vS) + .07 * sin(y * 11. - t * 2.1 + vS);
	float a = smoothstep(.06 + .2 * y, 0., abs(x)) * smoothstep(0., .15, y) * (1. - y) * (.65 + .35 * sin(y * 9. - t * 2.6 + vS));
	gl_FragColor = vec4(1., .98, .95, a * .5 * live);
}`,
	}));
	root.renderOrder = 4; root.userData.effect = true;
	return { root, update(now: number, alive: number) { t.value = now % 6000; live.value = alive; } };
}
