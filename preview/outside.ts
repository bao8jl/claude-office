// Xem phố quanh phòng: ?gio=21&nguoi=6&xa=1.15&x=5&z=9 (xa nhỏ hơn 3 là bội số của cỡ nhìn cả phòng) &day=5 &thua=1 (vẽ thưa, xe dừng) &t0=20 (cho phố chạy trước 20 giây)
import * as THREE from "three";
import { makeOutside } from "../src/scene/outside.ts";
import { makeRoom } from "../src/scene/room.ts";
import { View } from "../src/scene/view.ts";
import { Sim } from "../src/sim/sim.ts";
import type { Worker } from "../src/types.ts";

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const canvas = document.querySelector<HTMLCanvasElement>("#view")!, hour = num("gio", 10), rows = num("day", 0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power", stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight, false);
renderer.info.autoReset = false;
const scene = new THREE.Scene(), room = await makeRoom(renderer), sim = new Sim(), view = new View(canvas);
const s0 = performance.now(), outside = makeOutside(), buildMs = performance.now() - s0;
scene.add(room.root, outside.root);
const n = rows ? rows * 5 : num("nguoi", 6);
sim.update(Array.from({ length: n }, (_, i): Worker => ({ id: `w${i}`, pid: i, title: "", cwd: "", project: ["tiem-banh", "so-tay", "ban-do"][i % 3], action: "write", sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], rscode: true })), Date.now());
for (let i = 0; i < 100; i++) sim.tick(0.05);
if (rows) (sim.layout as { depth: number }).depth = 9.7 + rows * 4.3;
room.rebuild(sim); view.setDepth(sim.layout.depth); outside.fit(sim.layout.depth);
view.setBar(num("bar", 80)); view.resize(innerWidth, innerHeight);
addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight, false); view.resize(innerWidth, innerHeight); });
const now = new Date();
now.setHours(Math.floor(hour), (hour % 1) * 60);
const smooth = !q.has("thua");
const tell = (t: number, dt: number, s = smooth) => outside.update({ ...room.mood, background: room.background, smooth: s }, t, dt);
room.update(sim, now, num("dong", n ? 1 : 0), 0, 5);
for (let i = 0; i < num("t0", 0) * 20; i++) tell(i / 20, 0.05, true);
for (let i = 0; i < 100; i++) view.update(0.1);
if (q.has("xa") || q.has("x")) {
	const v = view as unknown as { far: number; to: THREE.Vector3 }, k = num("xa", 1);
	view.fly(num("x", v.to.x), num("z", v.to.z));
	(view as unknown as { distTo: number }).distTo = k < 3 ? v.far * k : k;
	for (let i = 0; i < 100; i++) view.update(0.1);
}
let last = performance.now(), cost = 0, frames = 0;
function count(o: THREE.Object3D) { room.root.visible = o === room.root; outside.root.visible = o !== room.root; renderer.info.reset(); renderer.render(scene, view.camera); const { calls, triangles } = renderer.info.render; room.root.visible = outside.root.visible = true; return { calls, triangles }; }
function frame() {
	const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000);
	last = t;
	view.update(dt);
	room.update(sim, now, num("dong", n ? 1 : 0), t / 1000, dt);
	const a = performance.now();
	tell(t / 1000, dt);
	cost += performance.now() - a; frames++;
	scene.background = room.background;
	renderer.info.reset();
	renderer.render(scene, view.camera);
	requestAnimationFrame(frame);
}
scene.background = room.background;
Object.assign(window, { dev: { renderer, scene }, view, outside, info: () => ({ pho: count(outside.root), phong: count(room.root), dungMs: Math.round(buildMs), moiKhungMs: Math.round((cost / frames) * 1000) / 1000 }) });
frame();
