// Căn phòng: tường, cửa, đồ đạc, khu dự án. Chỉ dựng, không quyết định ai ở đâu.
import * as THREE from "three";
import type { RoomView } from "../contract.ts";
import { COLS, deskPos, DOOR, MEET, W } from "../sim/layout.ts";
import type { Sim } from "../sim/sim.ts";
import { Bag, desk, fixed, loadKit, makeOut, planter, Quads, sill, SQUARE, stringLights, tone, type Out } from "./furniture.ts";
import { PAINT } from "./geo.ts";
import { makeMood } from "./light.ts";
import { C, projectColor } from "./palette.ts";
import { blobTexture, BOARD, floorTexture, makeArt, makePlates, makeScreens, makeSlate, paintBoard, paintStats } from "./screens.ts";

const H = 4.2, T = 0.3, LOW = 1.12; // cao tường, dày tường, cao phần ốp gỗ
const CREAM = "#f6e3ca", SAGE = "#cfdcc0", TRIM = "#fff8ec", PANEL = "#c9977a";
interface Hole { a: number; b: number; y0: number; y1: number; open?: boolean }
const NORTH: Hole[] = [{ a: 6.75, b: 8.45, y0: 1.35, y1: 3.55 }, { a: 11.45, b: 13.85, y0: 1.5, y1: 3.4 }];
const WEST: Hole[] = [{ a: 1.5, b: 4.9, y0: 1.35, y1: 3.55 }, { a: DOOR.z - DOOR.w / 2, b: DOOR.z + DOOR.w / 2, y0: 0, y1: 2.7, open: true }, { a: 9.75, b: 13.25, y0: 2.62, y1: 3.6 }];
const CLOCK = { x: 21.75, y: 3.0, r: 0.66 };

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
					this.slab(a, b, 0, 0.17, 0, 0.045, TRIM);
					if (split === LOW) this.slab(a, b, LOW, LOW + 0.07, 0, 0.05, TRIM);
				}
				if (y1 > split) this.slab(a, b, split, y1, -T, 0, paint(mid));
			}
		}
		this.slab(from - (this.north ? 0 : 0.03), to + 0.03, H, H + 0.09, -T - 0.03, 0.05, C.wood);
		this.slab(from, to, H - 0.1, H, 0, 0.035, TRIM);
	}
	window({ a, b, y0, y1 }: Hole, panes: number, curtain: string | null, seed: number) {
		const f = 0.085, at = (u: number, y: number, d: number) => (this.north ? [u, y, d] : [d, y, u]);
		// Bầu trời nằm sâu trong hốc tường, toạ độ ảnh liền nhau giữa các cửa sổ.
		const [l, r] = this.north ? [a, b] : [b, a];
		this.sky.add([at(l, y0, -0.2), at(r, y0, -0.2), at(r, y1, -0.2), at(l, y1, -0.2)], [(this.north ? l : 40 - l) / 9, (y0 - 1.1) / 2.7, (this.north ? r : 40 - r) / 9, (y1 - 1.1) / 2.7]);
		this.slab(a, a + f, y0, y1, -0.18, 0.04, TRIM); this.slab(b - f, b, y0, y1, -0.18, 0.04, TRIM);
		this.slab(a - 0.06, b + 0.06, y1 - f, y1 + 0.05, -0.18, 0.06, TRIM); this.slab(a - 0.1, b + 0.1, y0 - 0.05, y0 + 0.03, -0.19, 0.2, TRIM, 0.02);
		for (let i = 1; i < panes; i++) { const u = a + ((b - a) * i) / panes; this.slab(u - 0.03, u + 0.03, y0, y1, -0.17, 0, TRIM); }
		const mid = y0 + (y1 - y0) * 0.62;
		if (y1 - y0 > 1.5) this.slab(a, b, mid - 0.025, mid + 0.025, -0.17, -0.01, TRIM);
		// Vệt nắng trên sàn, chếch theo hướng nắng.
		const slope = 1.05, skew = this.north ? 0.35 : 0.3, y = 0.045;
		for (let i = 0; i < panes; i++) {
			const p = a + ((b - a) * (i + 0.04)) / panes, q = a + ((b - a) * (i + 0.96)) / panes, g = (u: number, h: number) => at(u + h * skew, y, h * slope);
			const [s, e] = this.north ? [p, q] : [q, p];
			this.sunny.add([g(s, y1), g(e, y1), g(e, y0), g(s, y0)], [SQUARE[0] + 0.1, 0.16, SQUARE[2] - 0.1, 0.84]);
		}
		const pot = (u: number, k: number) => { const [x, h, z] = at(u, y0 + 0.03, 0.09); sill(this.bag, x, h, z, seed + k); };
		pot(a + 0.42, 0); if (b - a > 2) { pot(b - 0.5, 1); pot((a + b) / 2 + 0.3, 2); }
		if (!curtain) return;
		this.slab(a - 0.42, b + 0.42, y1 + 0.12, y1 + 0.16, 0.09, 0.13, C.woodDark);
		for (const [side, s] of [[a, -1], [b, 1]]) for (let i = 0; i < 4; i++) {
			const [x, , z] = at(side + s * (0.33 - i * 0.12), 0, 0.11);
			this.bag.cyl(0.066, 0.085, y1 - y0 + 0.42, i % 2 ? curtain : tone(curtain, 0.9), x, y0 - 0.28, z, 7);
		}
	}
	radiator(u: number) {
		for (let i = 0; i < 9; i++) this.slab(u - 0.72 + i * 0.16, u - 0.6 + i * 0.16, 0.2, 0.92, 0.05, 0.17, "#f4ebdf", 0.03);
	}
}

export async function makeRoom(renderer: THREE.WebGLRenderer): Promise<RoomView> {
	await Promise.all([loadKit(), ...["500", "700"].map(w => document.fonts.load(`${w} 24px "Be Vietnam Pro"`, "Việc xong ế ỡ ằ"))]);
	const root = new THREE.Group(), mood = makeMood(), blob = blobTexture(), art = makeArt(), plates = makePlates();
	const screens = makeScreens(blob), board = makeSlate(BOARD.w, BOARD.h), stats = makeSlate(1024, 560), planks = floorTexture();
	root.add(mood.root, screens.root);

	const flat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true, ...o });
	const lit = new THREE.MeshBasicMaterial({ vertexColors: true }), halo = flat({ map: blob, blending: THREE.AdditiveBlending });
	const shade = flat({ map: blob, color: "#3b2320" }), glass = flat({ side: THREE.DoubleSide });
	const morning = flat({ map: blob, blending: THREE.AdditiveBlending }), evening = morning.clone();
	const floor = new THREE.MeshLambertMaterial({ map: planks }), pictures = new THREE.MeshLambertMaterial({ map: art.map, alphaTest: 0.5 });
	const signs = new THREE.MeshLambertMaterial({ map: plates.map, emissive: "#fff", emissiveMap: plates.map }), hand = new THREE.MeshBasicMaterial({ color: C.ink });

	const slate = new THREE.MeshLambertMaterial({ map: stats.map, emissive: "#fff", emissiveMap: stats.map });

	const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, shadow = false) => {
		const o = new THREE.Mesh(g, m);
		o.castShadow = o.receiveShadow = shadow;
		o.renderOrder = order; o.matrixAutoUpdate = false;
		return o;
	};
	const finish = (o: Out, into: THREE.Object3D) => into.add(mesh(o.solid.geometry(), PAINT, 0, true), mesh(o.lit.geometry(), lit), mesh(o.halo.geometry(), halo, 3));
	const drop = (g: THREE.Object3D) => { for (const c of g.children) (c as THREE.Mesh).geometry.dispose(); g.clear(); };

	// --- Phần đứng yên
	const still = makeOut(), pics = new Quads(), panes = new Quads(), s = still.solid;
	fixed(still);
	stringLights(still, 9.3, 22.8, 7, 4.02, (u, d) => [u, d], true);
	stringLights(still, 9.2, 13.8, 2, 4.02, (u, d) => [d, u], false);
	const picN = (name: string, x: number, y: number, w: number, h: number, frame: string | null = C.wood) => {
		if (frame) s.box(w + 0.12, h + 0.12, 0.05, frame, x, y - h / 2 - 0.06, 0.025, { r: 0.015 });
		pics.north(x, y, 0.054, w, h, art.uv(name));
	};
	const picW = (name: string, z: number, y: number, w: number, h: number, frame: string | null = C.wood) => {
		if (frame) s.box(0.05, h + 0.12, w + 0.12, frame, 0.025, y - h / 2 - 0.06, z, { r: 0.015 });
		pics.west(z, y, 0.054, w, h, art.uv(name));
	};
	picN("cheer", 16.5, 2.62, 1.1, 1.53, C.plum);
	picN("menu", 10.35, 3.0, 0.78, 1.04, C.woodDark);
	picW("cat", 5.85, 2.85, 0.75, 0.9, C.mustard);
	picW("shapes", 0.75, 2.3, 0.72, 0.72, C.woodDark);
	picW("office", DOOR.z, 3.25, 2.3, 0.575, C.woodDark);
	picW("notes", 5.85, 1.78, 0.95, 0.63, C.woodDark);
	pics.flat(1.05, 0.032, DOOR.z, 1.75, 1.13, art.uv("mat"), "#fff", 1, Math.PI / 2);
	s.box(1.2, 0.022, 1.82, "#6d4535", 1.05, 0.005, DOOR.z);
	// Đồng hồ và bảng thống kê trên góc nghỉ
	s.cyl(CLOCK.r, CLOCK.r, 0.07, C.woodDark, CLOCK.x, CLOCK.y - 0.035, 0.035, 36, { rx: Math.PI / 2 });
	pics.north(CLOCK.x, CLOCK.y, 0.074, CLOCK.r * 2, CLOCK.r * 2, art.uv("clock"));
	s.box(3.22, 1.86, 0.07, C.wood, 19.2, 1.9, 0.035, { r: 0.03 });
	// Bảng trắng phòng họp
	const BX = 3.75, BY = 2.52, BW = 4.7, BH = 2.29;
	s.box(BW + 0.16, BH + 0.16, 0.06, C.steel, BX, BY - BH / 2 - 0.08, 0.03, { r: 0.03 }).box(1.7, 0.035, 0.16, C.steel, BX, BY - BH / 2 - 0.11, 0.12);
	for (const [i, c] of [C.bad, "#4b7fb8", C.good, C.ink].entries()) s.cyl(0.02, 0.02, 0.17, c, BX - 0.6 + i * 0.24, BY - BH / 2 - 0.155, 0.13, 6, { rz: Math.PI / 2 });
	s.box(0.22, 0.05, 0.08, C.plum, BX + 0.55, BY - BH / 2 - 0.075, 0.12);
	// Vách kính
	const frame = "#5a4048", GH = 2.95, door0 = MEET.doorX - MEET.doorW / 2, door1 = MEET.doorX + MEET.doorW / 2;
	const paneX = (a: number, b: number) => {
		s.box(b - a, 0.09, 0.1, frame, (a + b) / 2, 0, MEET.d).box(b - a, 0.05, 0.08, frame, (a + b) / 2, 0.95, MEET.d);
		const n = Math.max(1, Math.round((b - a) / 1.8));
		for (let i = 0; i <= n; i++) s.box(0.08, GH, 0.1, frame, Math.min(b - 0.04, Math.max(a + 0.04, a + ((b - a) * i) / n)), 0, MEET.d);
		panes.north((a + b) / 2, GH / 2, MEET.d, b - a, GH, SQUARE, "#d8f0f2", [0.1, 0.16, 0.34, 0.2]).north((a + b) / 2, 1.22, MEET.d + 0.01, b - a, 0.34, SQUARE, "#ffffff", 0.3);
	};
	paneX(0, door0); paneX(door1, MEET.w);
	s.box(MEET.w, 0.1, 0.12, frame, MEET.w / 2, GH, MEET.d).box(0.12, 0.1, MEET.d + 0.06, frame, MEET.w, GH, MEET.d / 2 + 0.03).box(0.1, 0.09, MEET.d, frame, MEET.w, 0, MEET.d / 2).box(0.08, 0.05, MEET.d, frame, MEET.w, 0.95, MEET.d / 2);
	for (let i = 0; i < 4; i++) s.box(0.1, GH, 0.08, frame, MEET.w, 0, 0.04 + (i * (MEET.d - 0.08)) / 3);
	panes.west(MEET.d / 2, GH / 2, MEET.w, MEET.d, GH, SQUARE, "#d8f0f2", [0.1, 0.16, 0.34, 0.2]).west(MEET.d / 2, 1.22, MEET.w + 0.01, MEET.d, 0.34, SQUARE, "#ffffff", 0.3);
	s.box(1.9, 0.5, 0.07, C.plum, MEET.doorX, GH - 0.42, MEET.d, { r: 0.02 });
	pics.north(MEET.doorX, GH - 0.17, MEET.d + 0.04, 1.82, 0.39, art.uv("meeting"));
	// Khung cửa ra vào và hiên ngoài
	for (const z of [DOOR.z - DOOR.w / 2, DOOR.z + DOOR.w / 2]) s.box(T + 0.1, 2.76, 0.12, C.woodDark, -T / 2 + 0.03, 0, z);
	s.box(T + 0.1, 0.14, DOOR.w + 0.24, C.woodDark, -T / 2 + 0.03, 2.66, DOOR.z);
	s.box(3.4, 0.25, 6.2, "#d9b896", -T - 1.7, -0.25, DOOR.z - 1.9).box(0.12, 1.1, 6.2, "#8fb07c", -3.4, 0, DOOR.z - 1.9, { r: 0.05 });
	for (let i = 0; i < 6; i++) s.ball(0.5, i % 2 ? C.leaf : C.leafDark, -3.2, 0.95, DOOR.z - 4.4 + i, { sy: 0.8 }, 8);
	finish(still, root);
	const pictureMesh = mesh(pics.geometry(), pictures, 0), glassMesh = mesh(panes.geometry(), glass, 5);
	const statsMesh = mesh(new Quads().north(19.2, 2.83, 0.074, 3.06, 1.67, [0, 0, 1, 1]).geometry(), slate);
	const boardMesh = mesh(new Quads().north(BX, BY, 0.064, BW, BH, [0, 0, 1, 1]).geometry(), new THREE.MeshLambertMaterial({ map: board.map }));
	for (const m of [pictureMesh, statsMesh, boardMesh]) m.receiveShadow = true;
	root.add(pictureMesh, glassMesh, statsMesh, boardMesh);

	const hands = [[0.05, 0.34, 0.012], [0.036, 0.5, 0.016], [0.014, 0.54, 0.02]].map(([w, l, d], i) => {
		const h = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.01).translate(0, l / 2 - 0.06, 0), i === 2 ? new THREE.MeshBasicMaterial({ color: C.bad }) : hand);
		h.position.set(CLOCK.x, CLOCK.y, 0.08 + d);
		return h;
	});
	root.add(...hands);

	// Hai cánh cửa mở vào trong
	const leaf = new Bag();
	leaf.box(0.07, 2.6, 0.97, C.clay, 0, 0.03, 0.485, { r: 0.02 }).box(0.09, 1.15, 0.62, "#cfeaf0", 0, 1.2, 0.485).box(0.1, 1.15, 0.05, C.clay, 0, 1.2, 0.485).box(0.1, 0.05, 0.62, C.clay, 0, 1.75, 0.485).box(0.09, 0.7, 0.62, tone(C.clay, 0.86), 0, 0.28, 0.485, { r: 0.02 }).box(0.16, 0.26, 0.04, C.mustard, 0, 1.0, 0.89, { r: 0.015 });
	const leafShape = leaf.geometry();
	const leaves = [-1, 1].map(side => {
		const m = new THREE.Mesh(leafShape, PAINT);
		m.castShadow = m.receiveShadow = true;
		m.position.set(-0.04, 0, DOOR.z + (side * DOOR.w) / 2);
		root.add(m);
		return m;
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
		north.build(0, W, NORTH, u => (u < MEET.w ? SAGE : CREAM), [MEET.w]);
		north.window(NORTH[0], 2, C.coral, 1); north.window(NORTH[1], 3, C.mustard, 3);
		const holes = WEST.concat(Array.from({ length: count - 1 }, (_, i) => ({ a: 14.35 + i * 4.3, b: 17.15 + i * 4.3, y0: 1.35, y1: 3.55 })));
		west.build(-T, D, holes, u => (u < MEET.d ? SAGE : CREAM), [MEET.d]);
		west.window(holes[0], 4, C.coral, 5); west.window(holes[2], 4, null, 9);
		for (let i = 3; i < holes.length; i++) { west.window(holes[i], 3, [C.mustard, C.teal, C.coral][i % 3], i * 3); west.radiator((holes[i].a + holes[i].b) / 2); }
		// Gạch bếp: ô bàn cờ
		for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) b.box(0.51, 0.006, 0.51, (i + j) % 2 ? "#f7ead6" : "#a9c9bd", 9.38 + i * 0.52, 0.001, 0.27 + j * 0.52);
		b.box(8.4, 0.012, 0.05, C.woodDark, 13.28, 0, 3.15).box(0.05, 0.012, 3.15, C.woodDark, 17.47, 0, 1.58);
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
		// Cả căn phòng đổ bóng xuống nền ngoài
		dark.flat(W / 2 + 0.6, -0.9, D / 2 + 0.6, W * 1.32, D * 1.4, SQUARE, "#fff", 0.34);
		const g = new Quads().add([[0, 0, D], [W, 0, D], [W, 0, 0], [0, 0, 0]], [0, -D / 6, W / 6, 0]).geometry();
		const f = mesh(g, floor);
		f.receiveShadow = true;
		shell.add(f, mesh(b.geometry(), PAINT, 0, true), mesh(sky.geometry(), mood.sky), mesh(dark.geometry(), shade, 1), mesh(am.geometry(), morning, 2), mesh(pm.geometry(), evening, 2));
		mood.fit(D);
		screens.rows(count);
	}
	function buildZones(sim: Sim) {
		drop(zones);
		const list = sim.seats.zones(), names = [...new Set(list.map(z => z.project))], uv = plates.draw(names), rug = new Bag(), sign = new Quads();
		for (const z of list) {
			const a = deskPos(z.row * COLS + z.from), e = deskPos(z.row * COLS + z.to), x = (a.x + e.x) / 2, w = e.x - a.x + 3.3, c = projectColor(z.project), at = names.indexOf(z.project);
			rug.box(w, 0.018, 3.05, c, x, 0.002, a.z - 0.02, { r: 0.008 }).box(w - 0.22, 0.018, 2.83, tone(c, 1).lerp(new THREE.Color("#fff3dd"), 0.62), x, 0.006, a.z - 0.02, { r: 0.008 }).box(w - 0.38, 0.018, 2.67, tone(c, 1).lerp(new THREE.Color("#fff3dd"), 0.28), x, 0.01, a.z - 0.02, { r: 0.008 });
			for (let i = 0; i <= w / 0.14; i++) for (const s of [-1, 1]) if (i * 0.14 < w - 0.05) rug.box(0.03, 0.008, 0.09, "#fbead2", x - w / 2 + 0.05 + i * 0.14, 0.002, a.z - 0.02 + s * 1.56);
			for (let col = z.from; col <= z.to; col++) {
				const p = deskPos(z.row * COLS + col);
				sign.north(p.x, 0.445, p.z + 0.893, 2.06, 0.515, uv[at]);
			}
		}
		if (list.length) {
			const r = mesh(rug.geometry(), PAINT), s = mesh(sign.geometry(), signs);
			r.receiveShadow = s.receiveShadow = true;
			zones.add(r, s);
		}
	}

	let built = 0, key = "", open = 0, live = -1;
	paintStats2({ done: "0 việc", hours: "0 phút", best: "Chưa có ai" });
	board.draw(c => paintBoard(c, null));
	function paintStats2(l: { done: string; hours: string; best: string }) { stats.draw(c => paintStats(c, l)); }
	for (const m of [planks, art.map]) renderer.initTexture(m);

	let boardKey = "null";
	const zero = new THREE.Color("#e6d6bf"), warm = new THREE.Color("#ffffff");
	return {
		root,
		background: mood.background,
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
		board(lines) {
			const k = JSON.stringify(lines);
			if (k !== boardKey) { boardKey = k; board.draw(c => paintBoard(c, lines)); }
		},
		update(sim, now, lively, t, dt) {
			live = live < 0 ? lively : live + (lively - live) * (1 - Math.exp(-1.6 * dt));
			mood.update(now, live, t);
			lit.color.lerpColors(zero, warm, mood.lamp);
			halo.opacity = mood.lamp * 0.62;
			morning.opacity = mood.north * 0.34; evening.opacity = mood.west * 0.36;
			morning.color.copy(mood.sun); evening.color.copy(mood.sun);
			morning.visible = mood.north > 0; evening.visible = mood.west > 0;
			shade.opacity = 0.9 - 0.25 * mood.night;
			screens.update(t, mood.night);
			signs.emissiveIntensity = 0.1 + 0.25 * mood.night; slate.emissiveIntensity = 0.3 * mood.lamp;
			const sec = now.getSeconds(), min = now.getMinutes() + sec / 60;
			hands[0].rotation.z = -((now.getHours() % 12) + min / 60) * (Math.PI / 6);
			hands[1].rotation.z = -min * (Math.PI / 30);
			hands[2].rotation.z = -sec * (Math.PI / 30);
			let near = false;
			for (const a of sim.actors.values()) if (Math.abs(a.x) < 1.6 && Math.abs(a.z - DOOR.z) < 1.6) near = true;
			open += ((near ? 1 : 0) - open) * (1 - Math.exp(-(near ? 9 : 3) * dt));
			leaves[0].rotation.y = open * 1.5;
			leaves[1].rotation.y = Math.PI - open * 1.5;
		},
	};
}
