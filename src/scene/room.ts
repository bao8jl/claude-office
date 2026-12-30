// Căn phòng: tường, cửa, đồ đạc, khu dự án. Chỉ dựng, không quyết định ai ở đâu.
import * as THREE from "three";
import type { RoomView } from "../contract.ts";
import { COLS, deskPos, DOOR, MEET, W } from "../sim/layout.ts";
import type { Sim } from "../sim/sim.ts";
import { Bag, desk, fixed, makeOut, planter, Quads, sill, SQUARE, tone, type Out } from "./furniture.ts";
import { PAINT, release } from "./geo.ts";
import { makeMood } from "./light.ts";
import { C, projectColor } from "./palette.ts";
import { blobTexture, BOARD, floorTexture, makeArt, makePlates, makeSlate, PAGE, paintBoard, paintDay, paintStats, tileTexture, weaveTexture } from "./art.ts";
import { makeChairs } from "./chairs.ts";
import { baluster, CLOCK, decorate, doorLeaf, makeLanterns, pendulum, roofTile, shutter } from "./decor.ts";
import { makeScreens } from "./screens.ts";
import { Spring } from "./spring.ts";

const H = 4.2, T = 0.3, LOW = 1.12; // cao tường, dày tường, cao phần ốp gỗ
const PANEL = tone(C.woodDark, 1.2), FRAME = tone(C.teal, 0.86);
interface Hole { a: number; b: number; y0: number; y1: number; open?: boolean }
const NORTH: Hole[] = [{ a: 6.75, b: 8.45, y0: 1.35, y1: 3.45 }, { a: 11.45, b: 13.85, y0: 1.5, y1: 3.4 }];
const WEST: Hole[] = [{ a: 1.95, b: 4.85, y0: 1.35, y1: 3.45 }, { a: DOOR.z - DOOR.w / 2, b: DOOR.z + DOOR.w / 2, y0: 0, y1: 2.7, open: true }];

/** Một bức tường: `u` chạy dọc tường, `d` là khoảng cách ra phía trong phòng. */
class Wall {
	private north: boolean; private bag: Bag; private sky: Quads; private sunny: Quads;
	constructor(north: boolean, bag: Bag, sky: Quads, sunny: Quads) { this.north = north; this.bag = bag; this.sky = sky; this.sunny = sunny; }
	private slab(a: number, b: number, y0: number, y1: number, d0: number, d1: number, color: THREE.ColorRepresentation, r = 0) {
		const u = (a + b) / 2, d = (d0 + d1) / 2, w = b - a, h = y1 - y0, t = d1 - d0;
		if (this.north) this.bag.box(w, h, t, color, u, y0, d, { r }); else this.bag.box(t, h, w, color, d, y0, u, { r });
	}
	build(from: number, to: number, holes: Hole[], paint: (u: number) => string, cuts: number[] = []) {
		const marks = [...new Set([from, to, ...cuts, ...holes.flatMap(o => [o.a, o.b])])].sort((p, q) => p - q);
		for (let i = 0; i + 1 < marks.length; i++) {
			const a = marks[i], b = marks[i + 1], mid = (a + b) / 2, hole = holes.find(o => mid > o.a && mid < o.b);
			for (const [y0, y1] of hole ? [[0, hole.y0], [hole.y1, H]] : [[0, H]]) {
				if (y1 - y0 < 0.01) continue;
				const split = Math.min(y1, Math.max(y0, LOW));
				if (split > y0) {
					this.slab(a, b, y0, split, -T, 0, PANEL);
					for (let u = Math.ceil(a / 0.42) * 0.42; u < b; u += 0.42) this.slab(u - 0.014, u + 0.014, y0, split, 0, 0.012, tone(PANEL, 0.86));
					this.slab(a, b, 0, 0.17, 0, 0.045, C.woodDark);
					if (split === LOW) this.slab(a, b, LOW, LOW + 0.07, 0, 0.05, C.woodDark);
				}
				if (y1 > split) this.slab(a, b, split, y1, -T, 0, paint(mid));
			}
		}
		this.slab(from, to, H - 0.1, H, 0, 0.05, C.woodDark);
		// Mái hiên thấp: hai mặt ngói ống ôm đỉnh tường, nóc cao 0,24 nên không che phòng.
		this.slab(from, to, H, H + 0.06, -T - 0.12, 0.2, C.woodDark);
		const shades = [C.tile, tone(C.tile, 0.88), tone(C.tile, 1.1)], tiles = [true, false].flatMap(front => shades.map(c => roofTile(c, front)));
		for (let i = 0, u = from + 0.12; u < to; u += 0.215, i++) for (const back of [false, true]) {
			const d = back ? -0.17 : -0.13;
			this.bag.put(tiles[(i * 5) % 3 + (back ? 3 : 0)], this.north ? u : d, H + 0.12, this.north ? d : u, (this.north ? 0 : Math.PI / 2) + (back ? Math.PI : 0));
		}
		for (const g of tiles) g.dispose();
		const mid = (from + to) / 2;
		this.bag.cyl(0.085, 0.085, to - from, tone(C.tile, 0.9), this.north ? mid : -0.15, H + 0.27 - (to - from) / 2, this.north ? -0.15 : mid, 8, this.north ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 });
	}
	window({ a, b, y0, y1 }: Hole, panes: number, blind: boolean, seed: number) {
		const f = 0.085, at = (u: number, y: number, d: number) => (this.north ? [u, y, d] : [d, y, u]);
		// Bầu trời nằm sâu trong hốc tường, toạ độ ảnh liền nhau giữa các cửa sổ.
		const [l, r] = this.north ? [a, b] : [b, a];
		this.sky.add([at(l, y0, -0.2), at(r, y0, -0.2), at(r, y1, -0.2), at(l, y1, -0.2)], [(this.north ? l : 40 - l) / 9, (y0 - 1.1) / 2.7, (this.north ? r : 40 - r) / 9, (y1 - 1.1) / 2.7]);
		this.slab(a, a + f, y0, y1, -0.18, 0.04, FRAME); this.slab(b - f, b, y0, y1, -0.18, 0.04, FRAME);
		this.slab(a - 0.06, b + 0.06, y1 - f, y1 + 0.05, -0.18, 0.06, FRAME); this.slab(a - 0.1, b + 0.1, y0 - 0.05, y0 + 0.03, -0.19, 0.2, C.cream, 0.02);
		for (let i = 1; i < panes; i++) { const u = a + ((b - a) * i) / panes; this.slab(u - 0.03, u + 0.03, y0, y1, -0.17, 0, FRAME); }
		const mid = y0 + (y1 - y0) * 0.62;
		if (y1 - y0 > 1.5) this.slab(a, b, mid - 0.025, mid + 0.025, -0.17, -0.01, FRAME);
		// Vệt nắng trên sàn, chếch theo hướng nắng.
		const slope = 1.05, skew = this.north ? 0.35 : 0.3, y = 0.045;
		for (let i = 0; i < panes; i++) {
			const p = a + ((b - a) * (i + 0.04)) / panes, q = a + ((b - a) * (i + 0.96)) / panes, g = (u: number, h: number) => at(u + h * skew, y, h * slope);
			const [s, e] = this.north ? [p, q] : [q, p];
			this.sunny.add([g(s, y1), g(e, y1), g(e, y0), g(s, y0)], [SQUARE[0] + 0.1, 0.16, SQUARE[2] - 0.1, 0.84]);
		}
		const pot = (u: number, k: number) => { const [x, h, z] = at(u, y0 + 0.03, 0.09); sill(this.bag, x, h, z, seed + k); };
		pot(a + 0.42, 0); if (b - a > 2) { pot(b - 0.5, 1); pot((a + b) / 2 + 0.3, 2); }
		// Cánh chớp mở hé hai bên
		const w = Math.min(0.56, (b - a) / 4), g = shutter(w, y1 - y0 + 0.06), quarter = this.north ? 0 : -Math.PI / 2;
		for (const [u, right] of [[a - 0.03, false], [b + 0.03, true]] as const) { const [x, y, z] = at(u, y0 - 0.02, 0.05); this.bag.put(g, x, y, z, quarter + (right === this.north ? (this.north ? -0.24 : Math.PI - 0.24) : this.north ? Math.PI + 0.24 : 0.24)); }
		g.dispose();
		if (!blind) return;
		// Mành trúc cuốn dở
		const drop = (y1 - y0) * 0.4, n = Math.round(drop / 0.062);
		for (let i = 0; i < n; i++) this.slab(a + 0.05, b - 0.05, y1 - 0.02 - (i + 1) * 0.062, y1 - 0.032 - i * 0.062, 0.045, 0.062, tone(C.bamboo, [1, 0.88, 1.05][i % 3]));
		this.slab(a + 0.02, b - 0.02, y1 - 0.13 - drop, y1 - 0.02 - drop, 0.03, 0.12, tone(C.bamboo, 0.82), 0.05); this.slab(a - 0.02, b + 0.02, y1 - 0.02, y1 + 0.08, 0.03, 0.12, C.woodDark, 0.02);
		for (const k of [0.16, 0.5, 0.84]) { const u = a + (b - a) * k; this.slab(u - 0.014, u + 0.014, y1 - 0.1 - drop, y1, 0.06, 0.07, C.red); }
	}
}

export async function makeRoom(renderer: THREE.WebGLRenderer): Promise<RoomView> {
	await Promise.all(["500", "700"].map(w => document.fonts.load(`${w} 24px "Be Vietnam Pro"`, "Việc xong ế ỡ ằ")));
	const root = new THREE.Group(), mood = makeMood(), blob = blobTexture(), art = makeArt(), plates = makePlates();
	const screens = makeScreens(blob), chairs = makeChairs(), board = makeSlate(BOARD.w, BOARD.h), stats = makeSlate(1024, 560), page = makeSlate(PAGE.w, PAGE.h), planks = floorTexture();
	root.add(mood.root, screens.root, chairs.root);

	const flat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true, ...o });
	const lit = new THREE.MeshBasicMaterial({ vertexColors: true }), silk = lit.clone(), halo = flat({ map: blob, blending: THREE.AdditiveBlending });
	const shade = flat({ map: blob, color: "#3b2320" }), glass = flat({ side: THREE.DoubleSide });
	const morning = flat({ map: blob, blending: THREE.AdditiveBlending }), evening = morning.clone();
	const floor = new THREE.MeshLambertMaterial({ map: planks }), pictures = new THREE.MeshLambertMaterial({ map: art.map, alphaTest: 0.5 });
	const tiles = new THREE.MeshLambertMaterial({ map: tileTexture() }), mats = new THREE.MeshLambertMaterial({ map: weaveTexture(), vertexColors: true });
	const signs = new THREE.MeshLambertMaterial({ map: plates.map, emissive: "#fff", emissiveMap: plates.map }), hand = new THREE.MeshBasicMaterial({ color: C.ink });

	const slate = new THREE.MeshLambertMaterial({ map: stats.map, emissive: "#fff", emissiveMap: stats.map });

	const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, shadow = false) => {
		const o = new THREE.Mesh(release(g), m);
		o.castShadow = o.receiveShadow = shadow;
		o.renderOrder = order; o.matrixAutoUpdate = false;
		return o;
	};
	const finish = (o: Out, into: THREE.Object3D) => into.add(mesh(o.solid.geometry(), PAINT, 0, true), mesh(o.lit.geometry(), lit), mesh(o.halo.geometry(), halo, 3));
	const drop = (g: THREE.Object3D) => { for (const c of g.children) (c as THREE.Mesh).geometry.dispose(); g.clear(); };

	// --- Phần đứng yên
	const still = makeOut(), pics = new Quads(), panes = new Quads(), s = still.solid;
	fixed(still);
	decorate(still);
	const picN = (name: string, x: number, y: number, w: number, h: number, frame: string | null = C.wood) => {
		if (frame) s.box(w + 0.12, h + 0.12, 0.05, frame, x, y - h / 2 - 0.06, 0.025, { r: 0.015 });
		pics.north(x, y, 0.054, w, h, art.uv(name));
	};
	const picW = (name: string, z: number, y: number, w: number, h: number, frame: string | null = C.wood) => {
		if (frame) s.box(0.05, h + 0.12, w + 0.12, frame, 0.025, y - h / 2 - 0.06, z, { r: 0.015 });
		pics.west(z, y, 0.054, w, h, art.uv(name));
	};
	picN("carp", 16.38, 3.05, 1.08, 1.5, C.woodDark);
	picN("menu", 10.35, 3.1, 0.78, 1.04, C.woodDark);
	picN("street", 0.66, 2.85, 0.84, 1.14, C.woodDark);
	picW("rooster", 0.66, 2.85, 0.84, 1.11, C.woodDark);
	picW("cat", 5.86, 2.8, 0.74, 0.888, C.woodDark);
	// Biển hiệu gỗ trên cửa: tấm sơn đỏ, khung gỗ hai lớp
	s.box(0.1, 0.8, 2.86, C.woodDark, 0.05, 2.94, DOOR.z, { r: 0.03 }).box(0.13, 0.7, 2.74, C.mustard, 0.065, 2.99, DOOR.z, { r: 0.03 });
	pics.west(DOOR.z, 3.34, 0.134, 2.64, 0.628, art.uv("office"));
	// Câu đối giấy đỏ hai bên cửa phòng họp
	for (const [i, x] of [MEET.doorX - MEET.doorW / 2 - 0.36, MEET.doorX + MEET.doorW / 2 + 0.36].entries()) {
		pics.north(x, 1.66, MEET.d + 0.085, 0.5, 2.38 * 0.9, art.uv(`verse${i}`));
		for (const y of [0.57, 2.72]) s.cyl(0.032, 0.032, 0.6, C.woodDark, x, y - 0.3, MEET.d + 0.085, 8, { rz: Math.PI / 2 });
	}
	pics.flat(1.05, 0.032, DOOR.z, 1.75, 1.13, art.uv("mat"), "#fff", 1, Math.PI / 2);
	s.box(1.2, 0.022, 1.82, "#6d4535", 1.05, 0.005, DOOR.z);
	// Đồng hồ và bảng thống kê trên góc nghỉ
	pics.north(CLOCK.x, CLOCK.y, 0.124, CLOCK.r * 2 - 0.08, CLOCK.r * 2 - 0.08, art.uv("clock"));
	const ST = { x: 20.06, y: 2.28 };
	s.box(3.22, 1.86, 0.07, C.woodDark, ST.x, ST.y - 0.93, 0.035, { r: 0.03 });
	// Lịch bloc cạnh bếp
	const DAY = { x: 9.62, y: 2.2 };
	s.box(0.62, 0.92, 0.03, C.red, DAY.x, DAY.y - 0.44, 0.015, { r: 0.01 }).box(0.5, 0.66, 0.06, C.cream, DAY.x, DAY.y - 0.36, 0.05).cyl(0.025, 0.025, 0.05, C.mustard, DAY.x, DAY.y + 0.4, 0.04, 8, { rx: Math.PI / 2 });
	// Bảng trắng phòng họp
	const BX = 3.75, BY = 2.52, BW = 4.7, BH = 2.29;
	s.box(BW + 0.16, BH + 0.16, 0.06, C.steel, BX, BY - BH / 2 - 0.08, 0.03, { r: 0.03 }).box(1.7, 0.035, 0.16, C.steel, BX, BY - BH / 2 - 0.11, 0.12);
	for (const [i, c] of [C.bad, "#4b7fb8", C.good, C.ink].entries()) s.cyl(0.02, 0.02, 0.17, c, BX - 0.6 + i * 0.24, BY - BH / 2 - 0.155, 0.13, 6, { rz: Math.PI / 2 });
	s.box(0.22, 0.05, 0.08, C.plum, BX + 0.55, BY - BH / 2 - 0.075, 0.12);
	// Vách gỗ con tiện, trên là kính
	const frame = tone(C.woodDark, 0.92), GH = 2.95, SILL = 0.92, door0 = MEET.doorX - MEET.doorW / 2, door1 = MEET.doorX + MEET.doorW / 2, low = baluster(SILL - 0.12, C.wood), high = baluster(0.34, C.wood);
	const wall = (a: number, b: number, north: boolean) => {
		const at = north ? MEET.d : MEET.w, L = b - a, mid = (a + b) / 2, n = Math.max(1, Math.round(L / 1.6)), GLASS = GH - 0.42 - SILL;
		const beam = (u: number, w: number, y: number, h: number, t: number, r = 0) => (north ? s.box(w, h, t, frame, u, y, at, { r }) : s.box(t, h, w, frame, at, y, u, { r }));
		beam(mid, L, 0, 0.1, 0.13); beam(mid, L, SILL, 0.07, 0.13); beam(mid, L, GH - 0.42, 0.05, 0.09);
		for (let i = 0; i <= n; i++) beam(Math.min(b - 0.045, Math.max(a + 0.045, a + (L * i) / n)), 0.09, 0, GH, 0.11);
		const c = Math.round(L / 0.205);
		for (let i = 1; i < c; i++) for (const [g, y] of [[low, 0.1], [high, GH - 0.36]] as const) { const u = a + (L * i) / c; s.put(g, north ? u : at, y, north ? at : u); }
		const glaze = (y: number, h: number, d: number, color: string, alpha: number | number[]) => (north ? panes.north(mid, y, at + d, L, h, SQUARE, color, alpha) : panes.west(mid, y, at + d, L, h, SQUARE, color, alpha));
		glaze(SILL + 0.07 + GLASS / 2, GLASS, 0, "#d8f0f2", [0.1, 0.16, 0.34, 0.2]);
	};
	wall(0, door0, true); wall(door1, MEET.w, true); wall(0, MEET.d, false);
	low.dispose(); high.dispose();
	s.box(MEET.w + 0.08, 0.11, 0.16, frame, MEET.w / 2 + 0.04, GH, MEET.d, { r: 0.02 }).box(0.16, 0.11, MEET.d, frame, MEET.w, GH, MEET.d / 2, { r: 0.02 });
	s.box(1.98, 0.56, 0.09, C.woodDark, MEET.doorX, GH - 0.42, MEET.d + 0.03, { r: 0.025 });
	pics.north(MEET.doorX, GH - 0.14, MEET.d + 0.078, 1.86, 0.476, art.uv("meeting"));
	// Khung cửa ra vào và hiên ngoài
	for (const z of [DOOR.z - DOOR.w / 2, DOOR.z + DOOR.w / 2]) s.box(T + 0.1, 2.76, 0.12, C.woodDark, -T / 2 + 0.03, 0, z);
	s.box(T + 0.1, 0.14, DOOR.w + 0.24, C.woodDark, -T / 2 + 0.03, 2.66, DOOR.z);
	s.box(0.62, 0.14, DOOR.w + 0.5, C.steel, -T - 0.31, -0.16, DOOR.z, { r: 0.03 });
	finish(still, root);
	const pictureMesh = mesh(pics.geometry(), pictures, 0), glassMesh = mesh(panes.geometry(), glass, 5);
	const statsMesh = mesh(new Quads().north(ST.x, ST.y, 0.074, 3.06, 1.67, [0, 0, 1, 1]).geometry(), slate);
	const boardMesh = mesh(new Quads().north(BX, BY, 0.064, BW, BH, [0, 0, 1, 1]).geometry(), new THREE.MeshLambertMaterial({ map: board.map }));
	const dayMesh = mesh(new Quads().north(DAY.x, DAY.y - 0.03, 0.082, 0.488, 0.648, [0, 0, 1, 1]).geometry(), new THREE.MeshLambertMaterial({ map: page.map }));
	for (const m of [pictureMesh, statsMesh, boardMesh, dayMesh]) m.receiveShadow = true;
	const lanterns = makeLanterns(silk), bob = new THREE.Mesh(pendulum(), PAINT);
	bob.position.set(CLOCK.x, CLOCK.y, 0.108);
	root.add(pictureMesh, glassMesh, statsMesh, boardMesh, dayMesh, lanterns.root, bob);

	const hands = [[0.05, 0.3, 0.012], [0.036, 0.43, 0.016], [0.014, 0.47, 0.02]].map(([w, l, d], i) => {
		const h = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.01).translate(0, l / 2 - 0.06, 0), i === 2 ? new THREE.MeshBasicMaterial({ color: C.bad }) : hand);
		h.position.set(CLOCK.x, CLOCK.y, 0.13 + d);
		return h;
	});
	root.add(...hands);

	// Hai cánh cửa mở vào trong
	const leafShape = doorLeaf();
	const leaves = [-1, 1].map(side => {
		const m = new THREE.Mesh(leafShape, PAINT);
		m.castShadow = m.receiveShadow = true;
		m.position.set(-0.04, 0, DOOR.z + (side * DOOR.w) / 2);
		root.add(m);
		return { m, side, swing: new Spring() };
	});

	// --- Phần đổi theo số dãy và khu
	const shell = new THREE.Group(), zones = new THREE.Group(), rows: THREE.Group[] = [];
	root.add(shell, zones);
	function buildShell(count: number, sim: Sim) {
		drop(shell);
		const D = sim.layout.depth, b = new Bag(), sky = new Quads(), am = new Quads(), pm = new Quads(), dark = new Quads();
		// Nền dày như mô hình cắt ngang
		b.box(W + T, 0.14, D + T, C.wood, (W - T) / 2, -0.155, (D - T) / 2, { r: 0.03 }).box(W + T - 0.12, 0.5, D + T - 0.12, "#e8cba8", (W - T) / 2, -0.64, (D - T) / 2, { r: 0.05 }).box(W + T, 0.12, D + T, C.woodDark, (W - T) / 2, -0.76, (D - T) / 2, { r: 0.03 });
		const north = new Wall(true, b, sky, am), west = new Wall(false, b, sky, pm);
		north.build(0, W, NORTH, u => (u < MEET.w ? C.lime : C.ochre), [MEET.w]);
		north.window(NORTH[0], 2, false, 1); north.window(NORTH[1], 3, true, 3);
		const holes = WEST.concat(Array.from({ length: count - 1 }, (_, i) => ({ a: 14.35 + i * 4.3, b: 17.15 + i * 4.3, y0: 1.35, y1: 3.45 })));
		west.build(-T, D, holes, u => (u < MEET.d ? C.lime : C.ochre), [MEET.d]);
		west.window(holes[0], 3, true, 5);
		for (let i = 2; i < holes.length; i++) west.window(holes[i], 3, i % 2 === 1, i * 3);
		// Gạch bông ở bếp và sảnh cửa, viền gỗ
		const brick = new Quads();
		for (const [x0, z0, x1, z1] of [[0, 6.47, 3.15, 9.17], [9.07, 0, 17.17, 3.15]]) {
			brick.add([[x0, 0.006, z1], [x1, 0.006, z1], [x1, 0.006, z0], [x0, 0.006, z0]], [0, 0, (x1 - x0) / 0.9, (z1 - z0) / 0.9]);
			b.box(x1 - x0 + 0.06, 0.012, 0.07, C.woodDark, (x0 + x1) / 2, 0, z1).box(0.07, 0.012, z1 - z0, C.woodDark, x1, 0, (z0 + z1) / 2);
		}
		for (let i = 0; i < COLS; i++) planter(b, deskPos(i).x, D - 0.15, "x", i);
		for (let i = 0; i < count; i++) for (const k of [0, 2.15]) planter(b, W - 0.15, 10.4 + i * 4.3 + k, "z", i * 2 + (k ? 1 : 0) + 7);
		// Bóng mềm dưới chân đồ đạc và dọc chân tường
		for (const r of sim.layout.blocks.slice(3)) {
			const w = r.x1 - r.x0, d = r.z1 - r.z0;
			dark.flat((r.x0 + r.x1) / 2, 0.036, (r.z0 + r.z1) / 2, w + 0.75, d + 0.75, SQUARE, "#fff", 0.42);
		}
		const half = (SQUARE[0] + SQUARE[2]) / 2;
		dark.add([[0, 0.034, 1.1], [W, 0.034, 1.1], [W, 0.034, 0], [0, 0.034, 0]], [half - 0.01, 0, half + 0.01, 0.5], "#fff", 0.38).add([[0, 0.035, D], [1.1, 0.035, D], [1.1, 0.035, 0], [0, 0.035, 0]], [half, 0.49, SQUARE[2], 0.51], "#fff", 0.38);
		dark.add([[0, 0, 0.004], [1.5, 0, 0.004], [1.5, H, 0.004], [0, H, 0.004]], [half, 0.49, SQUARE[2], 0.51], "#fff", 0.22).add([[0.004, 0, 1.5], [0.004, 0, 0], [0.004, H, 0], [0.004, H, 1.5]], [SQUARE[0], 0.49, half, 0.51], "#fff", 0.22);
		const g = new Quads().add([[0, 0, D], [W, 0, D], [W, 0, 0], [0, 0, 0]], [0, -D / 6, W / 6, 0]).geometry();
		const f = mesh(g, floor);
		const e = mesh(brick.geometry(), tiles);
		f.receiveShadow = e.receiveShadow = true;
		shell.add(f, e, mesh(b.geometry(), PAINT, 0, true), mesh(sky.geometry(), mood.sky), mesh(dark.geometry(), shade, 1), mesh(am.geometry(), morning, 2), mesh(pm.geometry(), evening, 2));
		mood.fit(D);
		screens.rows(count); chairs.rows(count);
	}
	function buildZones(sim: Sim) {
		drop(zones);
		const list = sim.seats.zones(), names = [...new Set(list.map(z => z.project))], uv = plates.draw(names), rug = new Quads(), sign = new Quads();
		for (const z of list) {
			const a = deskPos(z.row * COLS + z.from), e = deskPos(z.row * COLS + z.to), x = (a.x + e.x) / 2, w = e.x - a.x + 3.3, c = projectColor(z.project), at = names.indexOf(z.project);
			// Chiếu cói: viền vải màu dự án, nền cói nhuộm nhẹ, sọc dệt hai đầu
			const pale = new THREE.Color(C.straw).lerp(new THREE.Color(c), 0.3), Z = a.z - 0.02;
			const lay = (dx: number, dz: number, pw: number, pd: number, y: number, color: THREE.ColorRepresentation) => rug.flat(x + dx, y, Z + dz, pw, pd, [0, 0, pw / 0.5, pd / 0.5], color);
			lay(0, 0, w, 3.05, 0.012, c); lay(0, 0, w - 0.3, 2.75, 0.016, pale);
			for (const s of [-1, 1]) { lay(0, s * 1.22, w - 0.3, 0.09, 0.02, c); lay(0, s * 1.06, w - 0.3, 0.04, 0.02, c); lay(s * (w / 2 - 0.36), 0, 0.09, 2.36, 0.022, c); }
			for (let col = z.from; col <= z.to; col++) {
				const p = deskPos(z.row * COLS + col);
				sign.north(p.x, 0.445, p.z + 0.893, 2.06, 0.515, uv[at]);
			}
		}
		if (list.length) {
			const r = mesh(rug.geometry(), mats), s = mesh(sign.geometry(), signs);
			r.receiveShadow = s.receiveShadow = true;
			zones.add(r, s);
		}
	}

	let built = 0, key = "", day = -1, live = -1;
	paintStats2({ done: "0 việc", hours: "0 phút", best: "Chưa có ai" });
	board.draw(paintBoard);
	function paintStats2(l: { done: string; hours: string; best: string }) { stats.draw(c => paintStats(c, l)); }
	for (const m of [planks, art.map, tiles.map!, mats.map!]) renderer.initTexture(m);

	const zero = new THREE.Color("#e6d6bf"), warm = new THREE.Color("#ffffff");
	return {
		root,
		background: mood.background, mood,
		rebuild(sim) {
			const n = sim.layout.rows;
			if (n !== built) {
				buildShell(n, sim);
				// Mỗi dãy chỉ dựng một lần, thu phòng thì ẩn đi.
				for (let r = rows.length; r < n; r++) {
					const o = makeOut(), g = new THREE.Group();
					for (let c = r * COLS; c < (r + 1) * COLS; c++) { const p = deskPos(c); desk(o, c, p.x, p.z); }
					finish(o, g);
					rows.push(g); root.add(g);
				}
				rows.forEach((g, r) => { g.visible = r < n; });
				built = n;
			}
			const now = JSON.stringify(sim.seats.zones());
			if (now !== key) { key = now; buildZones(sim); }
		},
		screen: screens.set,
		stats: paintStats2,
		update(sim, now, lively, t, dt) {
			live = live < 0 ? lively : live + (lively - live) * (1 - Math.exp(-1.6 * dt));
			mood.update(now, live, t);
			lit.color.lerpColors(zero, warm, mood.lamp); silk.color.copy(lit.color);
			halo.opacity = mood.lamp * 0.62;
			morning.opacity = mood.north * 0.34; evening.opacity = mood.west * 0.36;
			morning.color.copy(mood.sun); evening.color.copy(mood.sun);
			morning.visible = mood.north > 0; evening.visible = mood.west > 0;
			shade.opacity = 0.9 - 0.25 * mood.night;
			screens.update(t, mood.night);
			signs.emissiveIntensity = 0.1 + 0.25 * mood.night; slate.emissiveIntensity = 0.3 * mood.lamp;
			const date = now.getMonth() * 32 + now.getDate();
			if (date !== day) { day = date; page.draw(c => paintDay(c, now)); }
			const sec = now.getSeconds() + now.getMilliseconds() / 1000, min = now.getMinutes() + sec / 60;
			hands[0].rotation.z = -((now.getHours() % 12) + min / 60) * (Math.PI / 6);
			hands[1].rotation.z = -min * (Math.PI / 30);
			hands[2].rotation.z = -sec * (Math.PI / 30);
			bob.rotation.z = 0.13 * live * Math.sin(t * Math.PI);
			lanterns.update(t, live); chairs.update(sim, dt);
			let near = false;
			for (const a of sim.actors.values()) if (Math.abs(a.x) < 1.6 && Math.abs(a.z - DOOR.z) < 1.6) near = true;
			for (const { m, side, swing } of leaves) {
				// Cánh có đà: mở thì vọt quá một chút rồi về, đóng thì dội khung nhỏ dần.
				swing.to(near ? 1.5 : 0, near ? 6.5 : 3.6 - side * 0.25, near ? 0.5 : 0.34, dt);
				if (swing.x < 0) { swing.x = 0; swing.v *= -0.32; }
				m.rotation.y = side < 0 ? swing.x : Math.PI - swing.x;
			}
		},
	};
}
