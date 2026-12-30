// Xem phố quanh phòng: ?gio=21&nguoi=6&xa=1.15&x=5&z=9 (xa nhỏ hơn 3 là bội số của cỡ nhìn cả phòng) &day=5 &vo=1 (vỏ phòng trơn, khỏi cần room.ts) &t0=20 (cho phố chạy trước 20 giây) &dung=1 (đứng hình, tự gọi buoc(giây)) &hat=3 (số ngẫu nhiên cố định)
import * as THREE from "three";
import { makeOutside } from "../src/scene/outside.ts";
import { View } from "../src/scene/view.ts";
import type { RoomView } from "../src/contract.ts";
import { DOOR, W, WINDOWS, rowWindow, ROW_D } from "../src/sim/layout.ts";
import { Sim } from "../src/sim/sim.ts";
import type { Worker } from "../src/types.ts";

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const canvas = document.querySelector<HTMLCanvasElement>("#view")!, hour = num("gio", 10), rows = num("day", 0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power", stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight, false);
renderer.info.autoReset = false;
await Promise.all(["500", "700"].map(w => document.fonts.load(`${w} 24px "Be Vietnam Pro"`, "Việc xong ế ỡ ằ")));
/** Vỏ phòng trơn có lỗ cửa sổ thật, để xem cảnh qua cửa khi phòng thật đang sửa dở. */
async function shell(): Promise<RoomView> {
	const { hourOf, makeMood } = await import("../src/scene/light.ts"), mood = makeMood(), root = new THREE.Group(), walls = new THREE.Group(), H = 4.2;
	root.add(mood.root, walls);
	const build = (depth: number) => {
		walls.clear();
		const put = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); m.receiveShadow = m.castShadow = true; walls.add(m); };
		put(W, 0.2, depth, "#d9b98f", W / 2, -0.1, depth / 2);
		for (const side of ["north", "west"] as const) {
			const long = side === "north" ? W : depth, holes = [...WINDOWS, ...Array.from({ length: 9 }, (_, i) => rowWindow(i + 1))].filter(p => p.wall === side && p.to < long).map(p => [p.from, p.to, p.y0, p.y1]);
			if (side === "west") holes.push([DOOR.z - DOOR.w / 2, DOOR.z + DOOR.w / 2, 0, 2.7]);
			holes.sort((a, b) => a[0] - b[0]);
			const slab = (a: number, b: number, y0: number, y1: number) => { if (b > a && y1 > y0) side === "west" ? put(0.3, y1 - y0, b - a, "#efe6d8", -0.15, (y0 + y1) / 2, (a + b) / 2) : put(b - a, y1 - y0, 0.3, "#efe6d8", (a + b) / 2, (y0 + y1) / 2, -0.15); };
			let u = 0;
			for (const [a, b, y0, y1] of holes) { slab(u, a, 0, H); slab(a, b, 0, y0); slab(a, b, y1, H); u = b; }
			slab(u, long, 0, H);
		}
	};
	return { root, rebuild(sim) { build(sim.layout.depth); mood.fit(sim.layout.depth); }, screen() {}, stats() {}, update(_s, now, lively, t) { mood.update(hourOf(now), lively); void t; }, background: mood.background, mood } as RoomView;
}
const scene = new THREE.Scene(), room = q.has("vo") ? await shell() : await (await import("../src/scene/room.ts")).makeRoom(renderer), sim = new Sim(), view = new View(canvas);
let seed = num("hat", 0);
const random = () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };
if (seed) { seed *= 7919; for (let i = 0; i < 9; i++) random(); }
const s0 = performance.now(), outside = makeOutside(q.has("hat") ? random : Math.random), buildMs = performance.now() - s0;
scene.add(room.root, outside.root);
const n = rows ? rows * 5 : num("nguoi", 6);
sim.update(Array.from({ length: n }, (_, i): Worker => ({ id: `w${i}`, pid: i, title: "", cwd: "", project: ["tiem-banh", "so-tay", "ban-do"][i % 3], action: "write", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "" })), Date.now());
for (let i = 0; i < 100; i++) sim.tick(0.05);
if (rows) (sim.layout as { depth: number }).depth = 9.7 + rows * ROW_D;
room.rebuild(sim); view.setDepth(sim.layout.depth); outside.fit(sim.layout.depth);
view.setBar(num("bar", 80)); view.resize(innerWidth, innerHeight);
addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight, false); view.resize(innerWidth, innerHeight); });
const now = new Date();
now.setHours(Math.floor(hour), (hour % 1) * 60);
const sky = { night: 0, lamp: 0, background: room.background, hour };
const tell = (t: number, dt: number) => { sky.night = room.mood.night; sky.lamp = room.mood.lamp; outside.update(sky, t, dt); };
room.update(sim, now, num("dong", n ? 1 : 0), 0, 5);
for (let i = 0; i < num("t0", 0) * 20; i++) tell(i / 20, 0.05);
for (let i = 0; i < 100; i++) view.update(0.1);
if (q.has("xa") || q.has("x")) {
	const v = view as unknown as { far: number; to: THREE.Vector3 }, k = num("xa", 1);
	view.fly(num("x", v.to.x), num("z", v.to.z));
	(view as unknown as { distTo: number }).distTo = k < 3 ? v.far * k : k;
	for (let i = 0; i < 100; i++) view.update(0.1);
}
let last = performance.now(), cost = 0, frames = 0;
function count(o: THREE.Object3D) { room.root.visible = o === room.root; outside.root.visible = o !== room.root; renderer.info.reset(); renderer.render(scene, view.camera); const { calls, triangles } = renderer.info.render; room.root.visible = outside.root.visible = true; return { calls, triangles }; }
/** Cho phố chạy tiếp từng bước 1/30 giây. */
const buoc = (s: number) => { for (let i = 0; i < s * 30; i++) tell(i / 30, 1 / 30); };
/** Bộ nhớ hình học và ảnh của phố trên card, tính bằng byte (đọc trước khi nạp vì nạp xong mảng bị thả). */
const bytes = (() => { let n = 0; outside.root.traverse(m => { const g = (m as THREE.Mesh).geometry; if (!g) return; for (const a of [...Object.values(g.attributes), g.index]) n += (a as THREE.BufferAttribute | null)?.array?.byteLength ?? 0; n += (m as THREE.InstancedMesh).instanceMatrix?.array.byteLength ?? 0; }); return n; })();
/** Máy ngắm riêng để soi gần: tâm nhìn, khoảng cách, hướng (độ), độ cao (độ). Không tham số thì trả về góc của app. */
let eye: THREE.PerspectiveCamera | null = null;
const gan = (x?: number, y = 0, z = 0, d = 10, az = 45, el = 35.5) => { if (x === undefined) { eye = null; return; } eye = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 0.5, 400); const a = az * Math.PI / 180, e = el * Math.PI / 180; eye.position.set(x + Math.sin(a) * Math.cos(e) * d, y + Math.sin(e) * d, z + Math.cos(a) * Math.cos(e) * d); eye.lookAt(x, y, z); };
function frame() {
	const t = performance.now(), dt = q.has("dung") ? 0 : Math.min(0.1, (t - last) / 1000);
	last = t;
	view.update(dt);
	room.update(sim, now, num("dong", n ? 1 : 0), t / 1000, dt);
	const a = performance.now();
	tell(t / 1000, dt);
	cost += performance.now() - a; frames++;
	scene.background = room.background;
	renderer.info.reset();
	renderer.render(scene, eye ?? view.camera);
	requestAnimationFrame(frame);
}
scene.background = room.background;
Object.assign(window, { dev: { renderer, scene }, THREE, view, outside, room, sky, buoc, gan, info: () => ({ pho: count(outside.root), phong: count(room.root), luoiKB: Math.round(bytes / 1024), dungMs: Math.round(buildMs), moiKhungMs: Math.round((cost / frames) * 1000) / 1000 }) });
frame();
