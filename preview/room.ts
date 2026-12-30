// Xem riêng căn phòng: ?gio=21.5&nguoi=6&x=12&z=7&xa=60&man=1 &cho=hammock,feed0,fridge (đặt người vào chỗ) &trong=1 (không có phố). `dev.measure()` đo thời gian dựng lại.
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/700.css";
import * as THREE from "three";
import type { ScreenKind } from "../src/contract.ts";
import { projectColor } from "../src/scene/palette.ts";
import { makeRoom } from "../src/scene/room.ts";
import { makeLayout } from "../src/sim/layout.ts";
import { Sim } from "../src/sim/sim.ts";
import type { Action, Worker } from "../src/types.ts";

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const hour = num("gio", 10), people = num("nguoi", 6), t0 = performance.now();
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power", stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), room = await makeRoom(renderer), sim = new Sim();
scene.add(room.root);
const outside = q.has("trong") ? null : (await import("../src/scene/outside.ts")).makeOutside();
if (outside) scene.add(outside.root);

const PROJECTS = ["tiem-banh", "so-tay-tu-vung", "ban-do-quan-ca-phe", "Trò chơi ghép chữ", "một-dự-án-tên-dài-khủng-khiếp-lắm"], ACTIONS: Action[] = ["write", "command", "web", "read", "think", "error", "wait", "delegate", "idle"];
const SHOW: Record<string, ScreenKind> = { write: "code", command: "terminal", web: "globe", read: "page", think: "dots", error: "error", wait: "alert", delegate: "talk", idle: "idle" };
const workers: Worker[] = Array.from({ length: people }, (_, i) => ({ id: `w${i}`, pid: i, title: "", cwd: "", project: PROJECTS[Math.floor(i / 2) % PROJECTS.length], action: ACTIONS[i % 9], sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], app: "rscode", locked: "", chat: [], files: [], tokens: 0, model: "" }));
sim.update(workers, Date.now());
room.stats({ done: "12 việc", hours: "Hơn 6 giờ 42 phút", best: "Khoai" });

const camera = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 5, 220), body = new THREE.CapsuleGeometry(0.24, 0.7, 4, 12), head = new THREE.SphereGeometry(0.3, 16, 12);
const dolls = new Map<string, THREE.Group>(), kinds: ScreenKind[] = ["off", "idle", "code", "terminal", "globe", "page", "dots", "error", "alert", "talk"];
let version = -1, last = performance.now();
const now = new Date();
now.setHours(Math.floor(hour), (hour % 1) * 60);
if (!q.has("dung")) for (let i = 0; i < 200; i++) sim.tick(0.05);
const POSES: Record<string, string> = { fridge: "fill", tea: "brew", hammock: "hammock", feed0: "feed", feed1: "feed", bench0: "bench", bench1: "bench", chess0: "chess", chess1: "chess" };
/** Giữ người ở chỗ cần xem, không chờ họ tự đi tới. */
function seat() {
	const all = [...sim.actors.values()];
	(q.get("cho")?.split(",") ?? []).forEach((id, i) => { const p = sim.layout.spots.get(id), a = all[i]; if (p && a) Object.assign(a, { spot: p, x: p.x, z: p.z, yaw: p.yaw, y: p.seat ?? 0, mode: "at", pose: POSES[id] ?? "stand", path: [], slide: 1 }); });
}
/** Thời gian dựng lại kể cả lần vẽ đầu (đã nạp lên card), với số dãy bàn đổi liên tục. */
async function measure() {
	const gl = renderer.getContext(), px = new Uint8Array(4), names = PROJECTS, out = [];
	const draw = () => { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
	stopped = true;
	draw(); draw();
	for (const n of [1, 3, 5, 1, 5, 4, 5]) {
		const fake = new Sim(), s = Object.assign(fake, { layout: makeLayout(n) });
		s.seats.rows = n;
		for (let c = 0; c < n * 5; c++) s.seats.cells.set(c, { id: `w${c}`, project: names[Math.floor(c / 3) % 5] });
		const programs = renderer.info.programs!.length, t0 = performance.now();
		draw();
		const t1 = performance.now();
		room.rebuild(s);
		const t2 = performance.now();
		renderer.shadowMap.needsUpdate = true; draw();
		const t3 = performance.now(), ms = (v: number) => Math.round(v * 10) / 10;
		out.push({ day: n, dung: ms(t2 - t1), caLanVe: ms(t3 - t1), khungThuong: ms(t1 - t0), boToMoi: renderer.info.programs!.length - programs });
		await new Promise(r => setTimeout(r, 150));
	}
	return out;
}
let stopped = false;
function frame() {
	if (stopped) return;
	const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000);
	last = t;
	sim.tick(dt);
	if (version !== sim.version) { const s = performance.now(); room.rebuild(sim); (window as any).rebuildMs = performance.now() - s; outside?.fit(sim.layout.depth); version = sim.version; }
	seat();
	for (const a of sim.actors.values()) {
		let d = dolls.get(a.id);
		if (!d) {
			d = new THREE.Group();
			const m = new THREE.MeshLambertMaterial({ color: projectColor(workers.find(w => w.id === a.id)!.project) }), b = new THREE.Mesh(body, m), h = new THREE.Mesh(head, new THREE.MeshLambertMaterial({ color: "#ffd9b8" }));
			b.position.y = 0.72; h.position.y = 1.55; b.castShadow = h.castShadow = true;
			d.add(b, h); scene.add(d); dolls.set(a.id, d);
		}
		d.position.set(a.x, a.y - (a.y > 0.1 ? 0.25 : 0), a.z); d.rotation.y = a.yaw;
	}
	for (let c = 0; c < sim.layout.rows * 5; c++) {
		const s = sim.seats.cells.get(c), a = s && sim.actors.get(s.id);
		room.screen(c, q.has("man") ? kinds[(c + num("man", 0)) % 10] : a ? SHOW[a.shown] ?? "idle" : "off");
	}
	room.update(sim, now, num("dong", people ? 1 : 0), t / 1000, dt);
	outside?.update({ ...room.mood, background: room.background, smooth: true }, t / 1000, dt);
	now.setTime(now.getTime() + dt * 1000);
	const far = num("xa", 62 + (sim.layout.depth - 14) * 1.6), x = num("x", 10.6), z = num("z", sim.layout.depth / 2 - 0.9), y = num("y", 1.3), el = num("el", 0.62), az = num("az", Math.PI / 4), r = far * Math.cos(el);
	camera.position.set(x + r * Math.sin(az), y + Math.sin(el) * far, z + r * Math.cos(az));
	camera.lookAt(x, y, z);
	scene.background = room.background;
	renderer.info.reset();
	renderer.shadowMap.needsUpdate = true;
	renderer.render(scene, camera);
	Object.assign(window, { info: { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, dolls: dolls.size, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, ms: Math.round((window as any).rebuildMs * 10) / 10, load: Math.round(ready - t0) }, room, sim, workers, dolls, dev: { renderer, scene, measure } });
	requestAnimationFrame(frame);
}
const ready = performance.now();
frame();
