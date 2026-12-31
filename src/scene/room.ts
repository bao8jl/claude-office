// Căn phòng: tường, cửa, đồ đạc, khu dự án. Chỉ dựng, không quyết định ai ở đâu.
import * as THREE from "three";
import type { RoomView } from "../contract.ts";
import { lang, t } from "../i18n.ts";
import { CHESS, COLS, DESK_Z, deskPos, DOOR, ROW_D, rowWindow, W, WINDOWS, YARD, type Pane } from "../sim/layout.ts";
import type { Sim } from "../sim/sim.ts";
import { Bag, desk, FAN, fanBlades, fixed, FRIDGE, fridgeDoor, makeOut, planter, Quads, ROUND, rowLibrary, sill, SQUARE, tone, WARM, type Out } from "./furniture.ts";
import { garden, makeGarden } from "./garden.ts";
import { HOUSE, LEAF, many, MANY_SHADOW, PAINT, release, trim, WIND } from "./geo.ts";
import { hourOf, makeMood } from "./light.ts";
import { C, projectColor } from "./palette.ts";
import { blobTexture, floorTexture, makeArt, makePlates, makeSlate, PAGE, paintDay, paintStats, STATS, tileTexture, weaveTexture, yardTexture } from "./art.ts";
import { makeChairs } from "./chairs.ts";
import { CLOCK, decorate, doorLeaf, makeLamps, makeSteam, oakSlats, WASH } from "./decor.ts";
import { makeScreens } from "./screens.ts";
import { Spring } from "./spring.ts";

const H = 4.2, T = 0.3, LOW = 1.05; // cao tường, dày tường, cao phần chân bê tông
const FRAME = C.black, STEEL = tone(C.black, 1.5);
/** Hết dãy bàn thứ nhất thì phần tường tây cố định dừng ở đây; mỗi dãy thêm nối một đoạn dài ROW_D. */
const FIRST = DESK_Z + ROW_D + 0.5, KINDS = 3;
interface Hole { a: number; b: number; y0: number; y1: number; round?: boolean }
const hole = (p: Pane): Hole => ({ a: p.from, b: p.to, y0: p.y0, y1: p.y1, round: p.round });
const NORTH = WINDOWS.filter(p => p.wall === "north").map(hole), WEST = WINDOWS.filter(p => p.wall === "west").map(hole);
const ENTRY: Hole = { a: DOOR.z - DOOR.w / 2, b: DOOR.z + DOOR.w / 2, y0: 0, y1: 2.7 };
/** Số tấm kính của một ô cửa. */
const panesOf = (h: Hole) => (h.round ? 1 : h.b - h.a > 2 ? 3 : 2);

/** Một bức tường: `u` chạy dọc tường, `d` là khoảng cách ra phía trong phòng. */
class Wall {
	private north: boolean; private o: Out;
	constructor(north: boolean, o: Out) { this.north = north; this.o = o; }
	private slab(a: number, b: number, y0: number, y1: number, d0: number, d1: number, color: THREE.ColorRepresentation, r = 0, bag = this.o.solid) {
		const u = (a + b) / 2, d = (d0 + d1) / 2, w = b - a, h = y1 - y0, t = d1 - d0;
		if (this.north) bag.box(w, h, t, color, u, y0, d, { r }); else bag.box(t, h, w, color, d, y0, u, { r });
	}
	/** Trước `yard` là tường sân trong: bê tông đổ khuôn tới đỉnh; sau đó là tường nhà: vữa sáng, chân bê tông, nẹp gỗ sồi. */
	build(from: number, to: number, holes: Hole[], yard: number) {
		const marks = [...new Set([from, to, Math.min(to, Math.max(from, yard)), ...holes.flatMap(o => [o.a, o.b])])].sort((p, q) => p - q);
		for (let i = 0; i + 1 < marks.length; i++) {
			const a = marks[i], b = marks[i + 1], mid = (a + b) / 2, open = mid < yard, hole = holes.find(o => mid > o.a && mid < o.b);
			for (const [y0, y1] of hole ? [[0, hole.y0], [hole.y1, H]] : [[0, H]]) {
				if (y1 - y0 < 0.01) continue;
				const split = Math.min(y1, Math.max(y0, LOW));
				if (split > y0) this.slab(a, b, y0, split, -T, 0, C.concrete);
				if (y1 > split) this.slab(a, b, split, y1, -T, 0, open ? tone(C.concrete, 1.06) : C.plaster);
				if (y0 === 0) this.slab(a, b, 0, 0.1, 0, 0.018, STEEL);
				if (!open && split === LOW && y0 === 0) this.slab(a, b, LOW - 0.02, LOW + 0.03, 0, 0.022, C.oak);
			}
			// Mạch khuôn và lỗ ty của tường bê tông
			if (open && !hole) for (let u = Math.ceil(a / 1.5) * 1.5; u < b - 0.02; u += 1.5) if (u > a + 0.02) this.slab(u - 0.006, u + 0.006, 0.1, H - 0.1, 0, 0.003, tone(C.concrete, 0.78));
			if (open && !hole) for (const y of [LOW, 2.95]) this.slab(a, b, y - 0.006, y + 0.006, 0, 0.0035, tone(C.concrete, 0.78));
		}
		// Đỉnh tường: nẹp phẳng sơn đen, dưới gờ trong giấu dải đèn hắt xuống tường
		this.slab(from, to, H, H + 0.09, -T - 0.05, 0.13, C.black);
		this.slab(from, to, H - 0.022, H, 0.075, 0.105, "#ffe0ae", 0, this.o.lit);
		const y0 = 2.5, y1 = H - 0.01, d = 0.024;
		this.o.halo.add(this.north ? [[from, y0, d], [to, y0, d], [to, y1, d], [from, y1, d]] : [[d, y0, to], [d, y0, from], [d, y1, from], [d, y1, to]], WASH, WARM, 0.5);
	}
	/** Kính và vệt nắng của một ô cửa. Nắng để nguyên ở ô cửa, bộ tô tự chiếu xuống sàn theo hướng nắng. */
	static light(north: boolean, h: Hole, glass: Quads, sunny: Quads) {
		const n = panesOf(h), at = (u: number, y: number, d: number) => (north ? [u, y, d] : [d, y, u]);
		for (let i = 0; i < n; i++) {
			const p = h.a + ((h.b - h.a) * i) / n, q = h.a + ((h.b - h.a) * (i + 1)) / n, [l, r] = north ? [p, q] : [q, p], k = (r - l) * 0.3;
			glass.add([at(l, h.y0, -0.09), at(r, h.y0, -0.09), at(r, h.y1, -0.09), at(l, h.y1, -0.09)], [0, 0, 1, 1], "#fff", [0.45, 0.3, 0.75, 0.55]);
			// Vệt loáng chéo trên mặt kính
			glass.add([at(l + k * 0.5, h.y0, -0.085), at(l + k * 1.1, h.y0, -0.085), at(l + k * 2.4, h.y1, -0.085), at(l + k * 1.8, h.y1, -0.085)], [0, 0, 1, 1], "#fff", 0.6);
			sunny.add([at(l, h.y1, 0), at(r, h.y1, 0), at(r, h.y0, 0), at(l, h.y0, 0)], h.round ? ROUND : [SQUARE[0] + 0.07, 0.12, SQUARE[2] - 0.07, 0.88]);
		}
	}
	/** Cửa sổ tròn: khoét trong ô vuông, viền thép đen mảnh. */
	moon({ a, b, y0, y1 }: Hole) {
		const bag = this.o.solid, u = (a + b) / 2, y = (y0 + y1) / 2, R = 1.0, e = (b - a) / 2, n = 32, pos: number[] = [], nor: number[] = [];
		const s = new THREE.Shape([[-e, -e], [e, -e], [e, e], [-e, e]].map(([p, q]) => new THREE.Vector2(p, q)));
		s.holes.push(new THREE.Path().absarc(0, 0, R, 0, Math.PI * 2, true));
		bag.any(new THREE.ShapeGeometry(s, 16), tone(C.concrete, 1.06), { x: u, y });
		for (let i = 0; i < n; i++) {
			const p = (k: number, d: number) => [Math.cos((k / n) * Math.PI * 2) * R, Math.sin((k / n) * Math.PI * 2) * R, d], [q0, q1, q2, q3] = [p(i, 0), p(i + 1, 0), p(i + 1, -T), p(i, -T)];
			for (const q of [q0, q1, q2, q0, q2, q3]) { pos.push(...q); nor.push(-q[0] / R, -q[1] / R, 0); }
		}
		const tube = new THREE.BufferGeometry();
		tube.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); tube.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
		bag.any(tube, tone(C.concrete, 1.1), { x: u, y }).any(new THREE.TorusGeometry(R + 0.005, 0.035, 5, 40), FRAME, { x: u, y, z: 0.012 });
	}
	window(h: Hole, blind: boolean, seed: number, curtain = false) {
		const { a, b, y0, y1 } = h, panes = panesOf(h), f = 0.055, solid = this.o.solid, at = (u: number, y: number, d: number) => (this.north ? [u, y, d] : [d, y, u]);
		this.slab(a, a + f, y0, y1, -0.16, 0.02, FRAME); this.slab(b - f, b, y0, y1, -0.16, 0.02, FRAME);
		this.slab(a + f, b - f, y1 - f, y1, -0.16, 0.02, FRAME); this.slab(a - 0.05, b + 0.05, y0 - 0.05, y0 + 0.03, -0.18, 0.18, C.oak, 0.01);
		for (let i = 1; i < panes; i++) { const u = a + ((b - a) * i) / panes; this.slab(u - 0.02, u + 0.02, y0 + 0.03, y1 - f, -0.13, -0.03, FRAME); }
		const pot = (u: number, k: number) => { const [x, h, z] = at(u, y0 + 0.03, 0.08); sill(solid, x, h, z, seed + k); };
		pot(a + 0.46, 0); if (b - a > 2) { pot(b - 0.52, 1); pot((a + b) / 2 + 0.3, 2); }
		if (curtain) {
			// Rèm vải thô vén hai bên, lay theo gió
			this.slab(a - 0.15, b + 0.15, y1 + 0.1, y1 + 0.13, 0.2, 0.23, FRAME);
			for (const u of [a - 0.1, b + 0.1]) this.slab(u - 0.012, u + 0.012, y1 + 0.103, y1 + 0.127, 0, 0.2, FRAME);
			for (const [u, k] of [[a - 0.08, 1], [b + 0.08, -1]]) for (let i = 0; i < 6; i++) {
				const p = u + k * i * 0.075, d = 0.215 + (i % 2) * 0.03, c = tone(C.linen, i % 2 ? 1.04 : 0.94);
				this.slab(p - 0.042, p + 0.042, y0 - 0.25, y1 + 0.1, d - 0.01, d + 0.01, c, 0, this.o.leaf);
			}
		}
		if (!blind) return;
		// Màn cuốn vải kéo một phần ba
		const drop = (y1 - y0) * 0.3;
		this.slab(a - 0.02, b + 0.02, y1 + 0.005, y1 + 0.095, 0.022, 0.112, C.linen, 0.03);
		this.slab(a + 0.02, b - 0.02, y1 - drop, y1 + 0.02, 0.06, 0.072, tone(C.linen, 0.96)); this.slab(a + 0.02, b - 0.02, y1 - drop - 0.03, y1 - drop, 0.054, 0.078, C.oak);
	}
}

export async function makeRoom(renderer: THREE.WebGLRenderer): Promise<RoomView> {
	await Promise.all(["500", "700"].map(w => document.fonts.load(`${w} 24px "Be Vietnam Pro"`, "Việc xong ế ỡ ằ")));
	const root = new THREE.Group(), mood = makeMood(), blob = blobTexture(), art = makeArt(), plates = makePlates();
	const screens = makeScreens(blob), chairs = makeChairs(), stats = makeSlate(STATS.w, STATS.h), page = makeSlate(PAGE.w, PAGE.h), planks = floorTexture();

	const flat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true, ...o });
	const lit = new THREE.MeshBasicMaterial({ vertexColors: true }), silk = lit.clone(), halo = flat({ map: blob, blending: THREE.AdditiveBlending });
	const shade = flat({ map: blob, color: "#3b2320" }), glass = flat({});
	const ray = { value: mood.ray }, size = { value: new THREE.Vector2(W, 0) }, sunlight = () => {
		const m = flat({ map: blob, blending: THREE.AdditiveBlending });
		m.onBeforeCompile = s => {
			Object.assign(s.uniforms, { ray, size });
			s.vertexShader = "uniform vec2 ray; varying vec2 vAt;\n" + s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x + position.y * ray.x, .045, position.z + position.y * ray.y); vAt = transformed.xz;");
			// Nắng xiên chạy quá mép sàn thì cắt
			s.fragmentShader = "uniform vec2 size; varying vec2 vAt;\n" + s.fragmentShader.replace("#include <map_fragment>", "if (vAt.x > size.x || vAt.y > size.y) discard;\n#include <map_fragment>");
		};
		return m;
	};
	const northSun = sunlight(), westSun = sunlight();
	const floor = new THREE.MeshLambertMaterial({ map: planks }), pictures = new THREE.MeshLambertMaterial({ map: art.map, alphaTest: 0.5 });
	const tiles = new THREE.MeshLambertMaterial({ map: tileTexture() }), yard = new THREE.MeshLambertMaterial({ map: yardTexture() }), mats = new THREE.MeshLambertMaterial({ map: weaveTexture(), vertexColors: true });
	const signs = new THREE.MeshLambertMaterial({ map: plates.map, emissive: "#fff", emissiveMap: plates.map }), hand = new THREE.MeshBasicMaterial({ color: C.ink });
	const slate = new THREE.MeshLambertMaterial({ map: stats.map, emissive: "#fff", emissiveMap: stats.map });

	const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, shadow = false) => {
		const o = new THREE.Mesh(release(g), m);
		o.castShadow = shadow; o.receiveShadow = m === HOUSE || m === LEAF;
		o.renderOrder = order; o.matrixAutoUpdate = false;
		return o;
	};
	/** Các lưới của một túi đồ: [hình, chất liệu, thứ tự vẽ, đổ bóng]. */
	const sorts = (o: Out): [THREE.BufferGeometry, THREE.Material, number, boolean][] => {
		const [big, small] = o.solid.split(), [wide, tiny] = o.leaf.split();
		return ([[big, HOUSE, 0, true], [small, HOUSE, 0, false], [wide, LEAF, 0, true], [tiny, LEAF, 0, false], [o.lit.geometry(), lit, 0, false], [o.halo.geometry(), halo, 3, false]] as [THREE.BufferGeometry, THREE.Material, number, boolean][])
			.filter(([g]) => g.attributes.position?.count).map(([g, m, k, c]) => [m === halo ? g : trim(g), m, k, c]);
	};
	const finish = (o: Out, into: THREE.Object3D) => { for (const s of sorts(o)) into.add(mesh(...s)); };
	const drop = (g: THREE.Object3D) => { for (const c of g.children) (c as THREE.Mesh).geometry.dispose(); g.clear(); };

	// --- Phần đứng yên
	const still = makeOut(), pics = new Quads(), s = still.solid;
	fixed(still);
	garden(still);
	decorate(still);
	const picN = (name: string, x: number, y: number, w: number, h: number, frame: string | null = C.wood) => {
		if (frame) s.box(w + 0.12, h + 0.12, 0.05, frame, x, y - h / 2 - 0.06, 0.025, { r: 0.015 });
		pics.north(x, y, 0.054, w, h, art.uv(name));
	};
	const picW = (name: string, z: number, y: number, w: number, h: number, frame: string | null = C.wood) => {
		if (frame) s.box(0.05, h + 0.12, w + 0.12, frame, 0.025, y - h / 2 - 0.06, z, { r: 0.015 });
		pics.west(z, y, 0.054, w, h, art.uv(name));
	};
	picN("city", 16.52, 2.95, 1.0, 1.36, C.black);
	picN("menu", 10.35, 3.12, 0.72, 0.96, C.black);
	picW("calm", 5.72, 2.75, 0.76, 0.912, C.oak);
	// Biển hiệu nền thép đen trên cửa, nổi khỏi tường nhờ dải đèn phía sau
	s.box(0.08, 0.66, 2.72, C.black, 0.05, 3.0, DOOR.z, { r: 0.012 });
	pics.west(DOOR.z, 3.33, 0.0925, 2.64, 0.627, art.uv("office"));
	still.halo.west(DOOR.z, 3.33, 0.012, 3.7, 1.5, SQUARE, WARM, 0.7);
	pics.flat(CHESS.x, 0.7215, CHESS.z, 0.78, 0.7, art.uv("chess"), "#fff", 1, Math.PI / 2);
	s.box(1.2, 0.022, 1.82, "#3a3b42", 1.0, 0.007, DOOR.z);
	pics.flat(1.0, 0.032, DOOR.z, 1.75, 1.13, art.uv("mat"), "#fff", 1, Math.PI / 2);
	// Lam gỗ sồi sau sofa, màn hình thống kê, đồng hồ
	oakSlats(s, 18.42, 21.7, 0.1, 1.2);
	pics.north(CLOCK.x, CLOCK.y, 0.0725, CLOCK.r * 2 - 0.06, CLOCK.r * 2 - 0.06, art.uv("clock"));
	const ST = { x: 20.06, y: 2.32 };
	s.box(3.14, 1.75, 0.05, C.black, ST.x, ST.y - 0.875, 0.045, { r: 0.012 });
	// Lịch treo cạnh bếp
	const DAY = { x: 9.5, y: 2.2 };
	s.box(0.54, 0.72, 0.025, C.oak, DAY.x, DAY.y - 0.36, 0.0135).box(0.06, 0.06, 0.03, C.black, DAY.x, DAY.y + 0.37, 0.016);
	// Khung cửa ra vào và bậc ngoài
	for (const z of [DOOR.z - DOOR.w / 2 - 0.018, DOOR.z + DOOR.w / 2 + 0.018]) s.box(T + 0.06, 2.69, 0.06, C.black, -T / 2, 0, z);
	s.box(T + 0.06, 0.07, DOOR.w + 0.096, C.black, -T / 2, 2.69, DOOR.z);
	s.box(0.62, 0.14, DOOR.w + 0.5, C.stone, -T - 0.33, -0.16, DOOR.z, { r: 0.02 });
	// Hai bức tường: bắc trọn vẹn, tây tới hết dãy bàn đầu
	const north = new Wall(true, still), west = new Wall(false, still);
	north.build(0, W, NORTH, YARD.w); west.build(-T, FIRST, [...WEST, ENTRY], YARD.d);
	NORTH.forEach((h, i) => (h.round ? north.moon(h) : north.window(h, i === NORTH.length - 1, i * 2 - 1)));
	for (const h of WEST) west.window(h, true, 5);
	// Terrazzo ở bếp và sảnh cửa, sân trong; nẹp kim loại, viền đá
	const bricks = new Quads(), ground = (q: Quads, x0: number, z0: number, x1: number, z1: number, uv: number[]) => q.add([[x0, 0.006, z1], [x1, 0.006, z1], [x1, 0.006, z0], [x0, 0.006, z0]], uv);
	for (const [x0, z0, x1, z1] of [[0, YARD.d + 0.07, 3.15, 9.17], [YARD.w + 0.07, 0, 17.17, 3.15]]) {
		ground(bricks, x0, z0, x1, z1, [0, 0, (x1 - x0) / 1.8, (z1 - z0) / 1.8]);
		s.box(x1 - x0 + 0.02, 0.011, 0.03, C.black, (x0 + x1) / 2, 0, z1).box(0.03, 0.0105, z1 - z0, C.black, x1, 0, (z0 + z1) / 2);
	}
	s.box(YARD.w + 0.1, 0.014, 0.14, C.concrete, YARD.w / 2 + 0.02, 0, YARD.d).box(0.14, 0.0135, YARD.d - 0.07, C.concrete, YARD.w, 0, YARD.d / 2 - 0.035);
	for (const k of [0, 2.15]) planter(s, W - 0.15, 10.4 + k, "z", k ? 8 : 7);
	finish(still, root);
	const pictureMesh = mesh(pics.geometry(), pictures);
	const statsMesh = mesh(new Quads().north(ST.x, ST.y, 0.0725, 3.06, 1.67, [0, 0, 1, 1]).geometry(), slate);
	const dayMesh = mesh(new Quads().north(DAY.x, DAY.y, 0.0285, 0.5, 0.664, [0, 0, 1, 1]).geometry(), new THREE.MeshLambertMaterial({ map: page.map }));
	const brickMesh = mesh(bricks.geometry(), tiles), yardMesh = mesh(ground(new Quads(), 0, 0, YARD.w, YARD.d, [0, 0, 1, 1]).geometry(), yard);
	for (const m of [pictureMesh, statsMesh, dayMesh, brickMesh, yardMesh]) m.receiveShadow = true;
	const lamps = makeLamps(silk), steam = makeSteam(), pool = makeGarden();
	const blades = new THREE.Mesh(fanBlades(), PAINT), fanHead = new THREE.Group();
	fanHead.position.set(FAN.x, FAN.y, FAN.z); fanHead.rotation.y = FAN.ry; blades.position.z = FAN.d; fanHead.add(blades);
	root.add(mood.root, screens.root, chairs.root, pictureMesh, statsMesh, dayMesh, brickMesh, yardMesh, lamps.root, steam.root, pool.root, fanHead);

	const hands = [[0.034, 0.27, 0.012], [0.026, 0.38, 0.026], [0.01, 0.42, 0.04]].map(([w, l, d], i) => {
		const h = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.01).translate(0, l / 2 - 0.06, 0), i === 2 ? new THREE.MeshBasicMaterial({ color: C.bad }) : hand);
		h.position.set(CLOCK.x, CLOCK.y, 0.074 + d);
		return h;
	});
	root.add(...hands);

	// Hai cánh cửa mở vào trong
	const leafShape = doorLeaf();
	const leaves = [-1, 1].map(side => {
		const m = new THREE.Mesh(leafShape, PAINT);
		m.castShadow = m.receiveShadow = true;
		const pane = new THREE.Mesh(new Quads().west(0.4925, 1.31, 0, 0.845, 2.4, [0, 0, 1, 1], "#fff", 0.5).geometry(), glass);
		pane.renderOrder = 5; m.add(pane);
		m.position.set(-0.04, 0, DOOR.z + (side * DOOR.w) / 2);
		root.add(m);
		return { m, side, swing: new Spring() };
	});

	const fridge = new THREE.Mesh(fridgeDoor(), PAINT), fridgeSwing = new Spring();
	fridge.position.set(FRIDGE.x - FRIDGE.w / 2, 0, FRIDGE.z + 0.43);
	fridge.castShadow = fridge.receiveShadow = true;
	root.add(fridge);

	// --- Phần đổi theo số dãy và khu. Mọi hình nặng dựng sẵn từ đầu, `rebuild` chỉ đổi số bản và vị trí nên không giật.
	/** Ba kiểu dãy bàn lặp lại nhau, mỗi kiểu nhân bản cho mọi dãy cùng kiểu. */
	const rowsOf = new Map<THREE.Material, THREE.Material>([HOUSE, LEAF, lit, halo].map(m => [m, many(m)]));
	const MAX = 14, copies = Array.from({ length: KINDS }, (_, kind) => {
		const o = makeOut(), at = new THREE.Matrix4();
		for (let c = 0; c < COLS; c++) { const p = deskPos(c); desk(o, kind * COLS + c, p.x, p.z); }
		return sorts(o).map(([g, m, order, casts]) => {
			const i = new THREE.InstancedMesh(release(g), rowsOf.get(m), MAX);
			i.customDepthMaterial = MANY_SHADOW;
			i.castShadow = casts; i.receiveShadow = m === HOUSE; i.renderOrder = order; i.matrixAutoUpdate = false; i.count = 0;
			for (let k = 0; k < MAX; k++) i.setMatrixAt(k, at.makeTranslation(0, 0, (kind + k * KINDS) * ROW_D));
			root.add(i);
			return i;
		});
	});
	/** Đoạn tường tây và bồn hoa mép đông của mỗi dãy từ dãy thứ hai; hai kiểu xen kẽ: rèm vải, màn cuốn. */
	const sections = [1, 2].map(row => {
		const o = makeOut(), w = new Wall(false, o), h = hole(rowWindow(row)), z = (row - 1) * ROW_D;
		w.build(FIRST + z, FIRST + z + ROW_D, [h], 0); w.window(h, row === 2, row * 3, row === 1);
		for (const k of [0, 2.15]) planter(o.solid, W - 0.15, 10.4 + row * ROW_D + k, "z", row * 2 + (k ? 1 : 0) + 7);
		return sorts(o);
	});
	const walls: THREE.Group[] = [];
	const wallOf = (row: number) => walls[row] ??= (() => {
		const g = new THREE.Group(), kind = (row - 1) % 2;
		for (const [shape, m, order, casts] of sections[kind]) { const o = mesh(shape, m, order, casts); o.matrixAutoUpdate = true; g.add(o); }
		g.position.z = (row - 1 - kind) * ROW_D;
		root.add(g);
		return g;
	})();
	wallOf(1).visible = wallOf(2).visible = false;
	/** Kệ sách của mỗi dãy: khung và sách. Sách xếp theo thứ tự trong mảng đỉnh nên chỉ cần vẽ dài dần ra. `grow` 0..1 lúc kệ đang mọc. */
	interface Library { g: THREE.Group; books: THREE.Mesh; all: number; grow: number }
	const libraries: Library[] = [];
	const libraryOf = (row: number) => libraries[row] ??= (() => {
		const [frame, books] = rowLibrary(row).map((g, i) => mesh(trim(g), HOUSE, 0, !i)), g = new THREE.Group(), all = books.geometry.attributes.position.count;
		g.visible = false; g.add(frame, books); root.add(g);
		return { g, books, all, grow: 1 };
	})();
	libraryOf(1); libraryOf(2);
	function growLibrary(l: Library, grow: number) {
		l.grow = Math.min(1, grow);
		// Khung mọc từ sàn lên, hơi vọt quá rồi về; xong khung mới tới sách
		const u = Math.min(1, l.grow / 0.35) - 1, v = Math.max(0, (l.grow - 0.35) / 0.65);
		l.g.scale.y = Math.max(0.001, 1 + 2.2 * u ** 3 + 1.2 * u ** 2);
		l.books.geometry.setDrawRange(0, Math.floor((l.all * v) / 3) * 3);
	}
	// Bồn hoa mép nam: gốc ở mép sàn, dời theo số dãy
	const edge = new THREE.Group(), lip = makeOut();
	for (let i = 0; i < COLS; i++) planter(lip.solid, deskPos(i).x, -0.15, "x", i);
	finish(lip, edge); root.add(edge);
	const shell = new THREE.Group(), empty = () => new Quads().flat(0, -9, 0, 0, 0, [0, 0, 1, 1]).geometry();
	/** Thảm và bảng tên có mặt từ đầu (dù rỗng) để bộ tô được biên dịch ngay lúc mở app. */
	const rugMesh = mesh(empty(), mats), signMesh = mesh(empty(), signs);
	for (const m of [rugMesh, signMesh]) { m.receiveShadow = true; m.frustumCulled = false; root.add(m); }
	root.add(shell);
	function buildShell(count: number, sim: Sim) {
		drop(shell);
		const D = sim.layout.depth, b = new Bag(), am = new Quads(), pm = new Quads(), dark = new Quads(), panes = new Quads();
		// Nền dày như mô hình cắt ngang; sàn là tấm ảnh nằm đúng mặt trên nên nền thấp hơn chút cho khỏi nhấp nháy
		b.box(W + T, 0.15, D + T, C.concrete, (W - T) / 2, -0.155, (D - T) / 2, { r: 0.02 }).box(W + T - 0.12, 0.5, D + T - 0.12, C.black, (W - T) / 2, -0.655, (D - T) / 2, { r: 0.03 }).box(W + T, 0.1, D + T, C.concrete, (W - T) / 2, -0.755, (D - T) / 2, { r: 0.02 });
		for (const h of NORTH) Wall.light(true, h, panes, am);
		for (const h of WEST) Wall.light(false, h, panes, pm);
		for (let r = 1; r < count; r++) Wall.light(false, hole(rowWindow(r)), panes, pm);
		// Bóng mềm dưới chân đồ đạc và dọc chân tường
		for (const r of sim.layout.blocks) {
			const w = r.x1 - r.x0, d = r.z1 - r.z0;
			dark.flat((r.x0 + r.x1) / 2, 0.036, (r.z0 + r.z1) / 2, w + 0.75, d + 0.75, SQUARE, "#fff", 0.42);
		}
		const half = (SQUARE[0] + SQUARE[2]) / 2;
		dark.add([[0, 0.034, 1.1], [W, 0.034, 1.1], [W, 0.034, 0], [0, 0.034, 0]], [half - 0.01, 0, half + 0.01, 0.5], "#fff", 0.38).add([[0, 0.035, D], [1.1, 0.035, D], [1.1, 0.035, 0], [0, 0.035, 0]], [half, 0.49, SQUARE[2], 0.51], "#fff", 0.38);
		const f = mesh(new Quads().add([[0, 0, D], [W, 0, D], [W, 0, 0], [0, 0, 0]], [0, -D / 6, W / 6, 0]).geometry(), floor);
		f.receiveShadow = true;
		const suns = [mesh(am.geometry(), northSun, 2), mesh(pm.geometry(), westSun, 2)];
		for (const o of suns) o.frustumCulled = false;
		shell.add(f, mesh(b.geometry(), PAINT), mesh(dark.geometry(), shade, 1), mesh(panes.geometry(), glass, 5), ...suns);
		copies.forEach((list, kind) => { for (const o of list) { o.count = Math.min(MAX, Math.max(0, Math.ceil((count - kind) / KINDS))); o.visible = o.count > 0 || !built; o.computeBoundingSphere(); } });
		for (let r = 1; r < count; r++) wallOf(r);
		walls.forEach((g, r) => { g.visible = r < count; });
		for (let r = 1; r < count; r++) libraryOf(r);
		// Lúc mở app thì kệ có sẵn; dãy mở thêm về sau thì kệ mọc lên
		libraries.forEach((l, r) => { const on = r < count; if (on && !l.g.visible) growLibrary(l, built ? 0 : 1); l.g.visible = on; });
		edge.position.z = D;
		mood.fit(D); size.value.y = D;
		screens.rows(count); chairs.rows(count);
	}
	function buildZones(sim: Sim) {
		const list = sim.seats.zones(), names = [...new Set(list.map(z => z.project))], uv = plates.draw(names), rug = new Quads(), sign = new Quads();
		for (const z of list) {
			const a = deskPos(z.row * COLS + z.from), e = deskPos(z.row * COLS + z.to), x = (a.x + e.x) / 2, w = e.x - a.x + 3.3, c = projectColor(z.project), at = names.indexOf(z.project);
			// Thảm dệt: viền màu dự án, nền vải thô nhuộm nhẹ, một sọc hai đầu
			const pale = new THREE.Color(C.linen).lerp(new THREE.Color(c), 0.22), Z = a.z - 0.02;
			const lay = (dx: number, dz: number, pw: number, pd: number, y: number, color: THREE.ColorRepresentation) => rug.flat(x + dx, y, Z + dz, pw, pd, [0, 0, pw / 0.5, pd / 0.5], color);
			lay(0, 0, w, 3.05, 0.012, c); lay(0, 0, w - 0.3, 2.75, 0.016, pale);
			for (const s of [-1, 1]) lay(0, s * 1.2, w - 0.3, 0.06, 0.02, c);
			for (let col = z.from; col <= z.to; col++) {
				const p = deskPos(z.row * COLS + col);
				sign.north(p.x, 0.445, p.z + 0.893, 2.06, 0.515, uv[at]);
			}
		}
		for (const [m, q] of [[rugMesh, rug], [signMesh, sign]] as const) { m.geometry.dispose(); m.geometry = list.length ? release(q.geometry()) : empty(); }
	}

	let built = 0, key = "", day = -1, live = -1, spin = 0;
	paintStats2({ done: t`${0} việc`, hours: t`${0} phút`, best: t`Chưa có ai` });
	function paintStats2(l: { done: string; hours: string; best: string }) { stats.draw(c => paintStats(c, l)); }
	for (const m of [planks, art.map, tiles.map!, yard.map!, mats.map!, plates.map, stats.map, page.map]) renderer.initTexture(m);

	const zero = new THREE.Color("#e6d6bf"), warm = new THREE.Color("#ffffff"), pale = new THREE.Color("#d8f0f2"), amber = new THREE.Color("#ffc58a");
	return {
		root,
		background: mood.background, mood,
		rebuild(sim) {
			const n = sim.layout.rows;
			if (n !== built) {
				buildShell(n, sim);
				built = n;
				// Kệ sách của dãy kế dựng mất cả chục phần nghìn giây: làm sẵn lúc rảnh, người mới tới khỏi phải đợi.
				globalThis.requestIdleCallback?.(() => { libraryOf(n); if (!walls[n]) wallOf(n).visible = false; });
			}
			const now = JSON.stringify(sim.seats.zones());
			if (now !== key) { key = now; buildZones(sim); }
		},
		screen: screens.set,
		stats: paintStats2,
		update(sim, now, lively, t, dt, hour = hourOf(now)) {
			live = live < 0 ? lively : live + (lively - live) * (1 - Math.exp(-1.6 * dt));
			mood.update(hour, live);
			lit.color.lerpColors(zero, warm, mood.lamp); silk.color.copy(lit.color);
			halo.opacity = mood.lamp * 0.62;
			for (const m of [lit, halo]) { const r = rowsOf.get(m) as THREE.MeshBasicMaterial; r.color.copy(m.color); r.opacity = m.opacity; }
			northSun.opacity = mood.north * 0.36; westSun.opacity = mood.west * 0.3;
			northSun.color.copy(mood.sun); westSun.color.copy(mood.sun);
			northSun.visible = mood.north > 0; westSun.visible = mood.west > 0;
			// Kính ban ngày gần như trong, đêm hắt lại ánh đèn trong phòng.
			glass.color.lerpColors(pale, amber, mood.lamp); glass.opacity = 0.16 + 0.16 * mood.lamp;
			WIND.value = t % 6000;
			shade.opacity = 0.9 - 0.25 * mood.night;
			screens.update(t, mood.night);
			signs.emissiveIntensity = 0.1 + 0.25 * mood.night; slate.emissiveIntensity = 0.3 * mood.lamp;
			const date = (now.getMonth() * 32 + now.getDate()) * (lang === "en" ? -1 : 1);
			if (date !== day) { day = date; page.draw(c => paintDay(c, now)); }
			const sec = now.getSeconds() + now.getMilliseconds() / 1000, min = now.getMinutes() + sec / 60;
			hands[0].rotation.z = -((now.getHours() % 12) + min / 60) * (Math.PI / 6);
			hands[1].rotation.z = -min * (Math.PI / 30);
			hands[2].rotation.z = -sec * (Math.PI / 30);
			for (const l of libraries) if (l && l.grow < 1 && l.g.visible) growLibrary(l, l.grow + dt / 3);
			lamps.update(t, live); chairs.update(sim, dt); steam.update(t, live); pool.update(sim, mood.lamp, t, dt);
			spin += (9 * live - spin) * (1 - Math.exp(-0.8 * dt)); blades.rotation.z -= spin * dt;
			let near = sim.doorway, cold = false;
			for (const a of sim.actors.values()) {
				if (Math.abs(a.x) < 1.6 && Math.abs(a.z - DOOR.z) < 1.6) near = true;
				if (a.spot?.id === "fridge" && a.mode === "at" && a.pose === "fill") cold = true;
			}
			fridgeSwing.to(cold ? 1.75 : 0, cold ? 5 : 6, cold ? 0.7 : 1, dt);
			fridge.rotation.y = -Math.max(0, fridgeSwing.x);
			for (const { m, side, swing } of leaves) {
				// Cánh có đà: mở thì vọt quá một chút rồi về, đóng thì dội khung nhỏ dần.
				swing.to(near ? 1.5 : 0, near ? 6.5 : 3.6 - side * 0.25, near ? 0.5 : 0.34, dt);
				if (swing.x < 0) { swing.x = 0; swing.v *= -0.32; }
				m.rotation.y = side < 0 ? swing.x : Math.PI - swing.x;
			}
		},
	};
}
