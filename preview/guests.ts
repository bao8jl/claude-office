// Xem khách và con vật, chụp thành cuộn ảnh. ?canh=cleaner|shipper|guard|tea|visitor|dog|bird|turtle|robot|gecko|bug (máy quay bám theo)  &tu=2 (giây đầu, tính từ lúc khách vào)  &cach=0.3  &o=12 (số ô)  &cot=4  &xa=4 (bề rộng khung nhìn)  &gio=10  &nguoi=5  &tuoi=1 (tạp vụ mang bình tưới)  &viec=mop (tua tới khi làm việc đó)  &phong=0 (chỉ nền trơn)  &x=&z= (đứng yên nhìn một chỗ)  &az=45&el=35  &tro=pet|feed|fetch (nhân viên chơi trò đó với con vật đang xem)  ?cho (mọi dáng của chó)
import * as THREE from "three";
import type { RoomView } from "../src/contract.ts";
import { makeDog } from "../src/scene/animals.ts";
import { makeCat } from "../src/scene/cat.ts";
import { makeGuests } from "../src/scene/guests.ts";
import { makePerson } from "../src/scene/person.ts";
import type { Dog, DogPose } from "../src/sim/guests.ts";
import { Sim, type Pet } from "../src/sim/sim.ts";
import type { Worker } from "../src/types.ts";

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setSize(innerWidth, innerHeight); renderer.info.autoReset = false;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), hour = num("gio", 10), n = num("o", 1), cols = num("cot", Math.ceil(Math.sqrt(n))), rows = Math.ceil(n / cols), what = q.get("canh") ?? "";
scene.background = new THREE.Color("#f3e3cf");
const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 220), az = num("az", 45) * Math.PI / 180, el = num("el", 35) * Math.PI / 180;
function shoot(i: number, x: number, y: number, z: number, wide: number) {
	const w = innerWidth / cols, h = innerHeight / rows, d = wide / (2 * Math.tan(11 * Math.PI / 180)) / Math.max(1, w / h);
	camera.aspect = w / h; camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(new THREE.Vector3(x, y, z));
	camera.lookAt(x, y, z); camera.updateProjectionMatrix();
	renderer.setScissorTest(true); renderer.setViewport((i % cols) * w, innerHeight - (Math.floor(i / cols) + 1) * h, w, h); renderer.setScissor((i % cols) * w, innerHeight - (Math.floor(i / cols) + 1) * h, w, h);
	renderer.info.reset(); renderer.render(scene, camera);
}
function plain() {
	scene.add(new THREE.HemisphereLight("#fff4e2", "#c9a184", 1.5));
	const sun = new THREE.DirectionalLight("#ffe6c4", 1.9);
	sun.position.set(6, 24, 20); sun.target.position.set(11, 0, 7); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.02;
	Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 60 });
	const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#e8c9a2" }));
	floor.receiveShadow = true;
	scene.add(sun, sun.target, floor);
}

if (q.has("cho")) {
	plain();
	const poses: DogPose[] = ["stand", "walk", "walk", "sit", "lie", "sleep", "scratch", "bow", "sniff", "eat"], all = poses.map((pose, i) => ({ dog: makeDog(), d: { x: 8 + (i % 5) * 1.5, z: 6 + Math.floor(i / 5) * 2, yaw: num("yaw", 0.3), pose, love: 0, bed: false, wag: pose === "bow" || pose === "stand" ? 1 : 0 } as Dog, v: pose === "walk" ? (i === 1 ? 1.15 : 2.6) : 0 }));
	for (const a of all) scene.add(a.dog.root);
	const list = all.map(a => ({ x: a.d.x, z: a.d.z }));
	for (let t = 0; t < num("tu", 3); t += 1 / 60) all.forEach((a, i) => { a.d.z += a.v / 60 * Math.cos(a.d.yaw); a.d.x += a.v / 60 * Math.sin(a.d.yaw); a.dog.update(a.d, t, 1 / 60); a.dog.root.position.set(list[i].x, 0, list[i].z); });
	shoot(0, num("x", 11), 0.35, num("z", 6.8), num("xa", 8));
} else {
	let room: RoomView | null = null;
	if (q.get("phong") !== "0") { room = await (await import("../src/scene/room.ts")).makeRoom(renderer); scene.add(room.root); } else plain();
	const seeded = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(num("may", 7)), sim = new Sim(seeded), guests = makeGuests(sim), cat = makeCat(), brain = guests.brain, staff = num("nguoi", 4);
	const jobs = Array.from({ length: staff }, (_, i) => ({ id: `w${i}`, project: `p${i >> 1}`, action: i % 3 ? "write" : "idle", interns: [], idleSince: 0, steps: [], chat: [], files: [] }) as unknown as Worker), people = new Map<string, ReturnType<typeof makePerson>>();
	scene.add(guests.root, cat.root);
	const now = new Date(); now.setHours(Math.floor(hour), (hour % 1) * 60);
	sim.update(jobs, 0, hour);
	let t = 0, spent = 0, ticks = 0;
	const step = (dt: number, see: boolean) => {
		t += dt; sim.tick(dt); sim.events.length = 0;
		const s = performance.now(); guests.update(sim, hour, t, dt); spent += performance.now() - s; ticks++;
		if (!see) return;
		cat.update(sim.cat, t, dt);
		for (const a of sim.actors.values()) { let p = people.get(a.id); if (!p) { people.set(a.id, p = makePerson(a.id.charCodeAt(1) * 7919, false)); scene.add(p.root); } p.update(a, t, dt); }
	};
	if (room) room.rebuild(sim);
	const job = brain.guests.find(g => g.job === what);
	brain.next = Infinity;
	for (let i = 0; i < 40; i++) step(0.05, false);
	if (job) brain.arrive(job, q.get("tuoi") === "1");
	if (q.has("viec")) for (let i = 0; i < 9000 && (job ? job.act : brain.dog.pose) !== q.get("viec"); i++) step(1 / 30, true);
	const play = q.get("tro") as Pet["game"], pet = sim.pets.get(what);
	if (play && pet) {
		const free = () => [...sim.actors.values()].find(a => a.shown === "idle" && a.mode === "at" && !a.pet);
		for (let i = 0; i < 900 && !(pet.ready && !pet.petter && free()); i++) step(1 / 30, true);
		const a = free()!;
		Object.assign(pet, { petter: a.id, game: play, since: sim.t }); a.pet = pet; a.plan = { spot: `pet:${what}`, pose: "pet", until: sim.t + 60 };
		for (let i = 0; i < 1500 && !pet.on; i++) step(1 / 30, true);
	}
	const start = t, gap = num("cach", 0.3);
	for (let i = 0; i < n; i++) {
		while (t < start + num("tu", 0) + i * gap) step(1 / 30, true);
		if (room) { room.update(sim, now, 1, t, i ? 0.03 : 5); scene.background = room.background; }
		const s = what === "dog" ? brain.dog : what === "turtle" ? brain.turtle : what === "robot" ? brain.robot : what === "bird" ? brain.birds[num("con", 0)] : what === "gecko" ? { x: brain.gecko.x, y: brain.gecko.y, z: 0 } : what === "bug" ? { x: brain.bugs[num("con", 0)].x.x, y: brain.bugs[num("con", 0)].y.x, z: brain.bugs[num("con", 0)].z.x } : job?.a;
		shoot(i, num("x", s?.x ?? 11), num("y", s && "y" in s && !job ? s.y : job ? 0.95 : 0.25), num("z", s?.z ?? 7), num("xa", 4));
	}
	let tris = 0;
	guests.root.traverseVisible(o => { const m = o as THREE.InstancedMesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); });
	/** Đo lúc nặng nhất: hai khách cùng có mặt, chạy `ticks` nhịp sau khi đã nóng máy. */
	const bench = (count = 3000) => {
		for (let i = 0; i < 600; i++) step(1 / 60, false);
		for (const g of brain.guests) if (!g.on && brain.guests.filter(o => o.on).length < 2) brain.arrive(g);
		for (let i = 0; i < 300; i++) step(1 / 60, false);
		spent = ticks = 0; let worst = 0;
		for (let i = 0; i < count; i++) { const s = spent; step(1 / 60, false); worst = Math.max(worst, spent - s); }
		let tris = 0;
		guests.root.traverseVisible(o => { const m = o as THREE.InstancedMesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); });
		return { ms: +(spent / count).toFixed(4), worst: +worst.toFixed(2), tris, on: brain.guests.filter(g => g.on).map(g => g.job) };
	};
	Object.assign(window, { bench, info: { ms: +(spent / ticks).toFixed(3), tris, calls: renderer.info.render.calls, at: job && [job.a.x.toFixed(2), job.a.z.toFixed(2), job.act, job.a.pose], dog: brain.dog.pose }, brain });
}
