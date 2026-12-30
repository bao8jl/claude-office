// Xem riêng căn phòng: ?gio=21.5&nguoi=6&x=12&z=7&xa=60&man=1&hop=12&rong=0
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/700.css";
import * as THREE from "three";
import type { ScreenKind } from "../src/contract.ts";
import { projectColor } from "../src/scene/palette.ts";
import { makeRoom } from "../src/scene/room.ts";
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

const PROJECTS = ["tiem-banh", "so-tay-tu-vung", "ban-do-quan-ca-phe", "Trò chơi ghép chữ", "một-dự-án-tên-dài-khủng-khiếp-lắm"], ACTIONS: Action[] = ["write", "command", "web", "read", "think", "error", "wait", "delegate", "idle"];
const SHOW: Record<string, ScreenKind> = { write: "code", command: "terminal", web: "globe", read: "page", think: "dots", error: "error", wait: "alert", delegate: "talk", idle: "idle" };
const workers: Worker[] = Array.from({ length: people }, (_, i) => ({ id: `w${i}`, pid: i, title: "", cwd: "", project: PROJECTS[Math.floor(i / 2) % PROJECTS.length], action: ACTIONS[i % 9], sentence: "", since: 0, idleSince: 0, steps: [], reply: "", interns: [], rscode: true }));
sim.update(workers, Date.now());
const names = ["Bông", "Tí", "Mây", "Đậu", "Khoai", "Sữa", "Mận", "Gạo", "Cốm", "Sen", "Bơ", "Na"], say = ["Đang sửa file gio-hang.ts", "Đang chạy kiểm tra", "Đang tìm trên mạng: cách làm lịch đặt hàng", "Đang chờ sếp trả lời câu hỏi"];
if (q.has("hop")) room.board(Array.from({ length: num("hop", 6) }, (_, i) => ({ name: names[i % 12], text: say[i % 4], color: projectColor(PROJECTS[i % 5]) })));
room.stats({ done: "12 việc", hours: "Hơn 6 giờ 42 phút", best: "Khoai" });

const camera = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 5, 220), body = new THREE.CapsuleGeometry(0.24, 0.7, 4, 12), head = new THREE.SphereGeometry(0.3, 16, 12);
const dolls = new Map<string, THREE.Group>(), kinds: ScreenKind[] = ["off", "idle", "code", "terminal", "globe", "page", "dots", "error", "alert", "talk"];
let version = -1, last = performance.now();
const now = new Date();
now.setHours(Math.floor(hour), (hour % 1) * 60);
if (!q.has("dung")) for (let i = 0; i < 200; i++) sim.tick(0.05);
function frame() {
	const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000);
	last = t;
	sim.tick(dt);
	if (version !== sim.version) { const s = performance.now(); room.rebuild(sim); (window as any).rebuildMs = performance.now() - s; version = sim.version; }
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
	now.setTime(now.getTime() + dt * 1000);
	const far = num("xa", 62 + (sim.layout.depth - 14) * 1.6), x = num("x", 10.6), z = num("z", sim.layout.depth / 2 - 0.9), y = num("y", 1.3), r = far * Math.cos(0.62);
	camera.position.set(x + r * Math.SQRT1_2, y + Math.sin(0.62) * far, z + r * Math.SQRT1_2);
	camera.lookAt(x, y, z);
	scene.background = room.background;
	renderer.info.reset();
	renderer.render(scene, camera);
	Object.assign(window, { info: { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, dolls: dolls.size, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, ms: Math.round((window as any).rebuildMs * 10) / 10, load: Math.round(ready - t0) }, room, sim, workers, dolls });
	requestAnimationFrame(frame);
}
const ready = performance.now();
frame();
