// Xem thử nhân vật. ?pose=type,sleep  ?zoom=2  ?at=3.5 (đứng hình ở giây đó)  ?lineup=24 (nhiều seed)  ?seed=5  ?seeds=3,7,18  ?small  ?yaw=0.5  ?face  ?az=45  ?flow=type,raise (đổi động tác mỗi 3 giây)  ?strip=0.1&lineup=8 (cùng một người, mỗi bản trễ 0,1 giây, như cuộn phim)  ?sit (đứng lên ngồi xuống liên tục)  ?phim=2,4,12 (bộ não thật: một người vào cửa, đi tới bàn, làm việc, đứng dậy đi; 12 bản chụp từ giây 2 tới giây 4)  &gap=0 (bản sau dời sang bên)  ?meo=0,6,12 (mèo đi vòng tới ổ, nhảy vào nằm, có người vuốt thì nhảy ra)  &viec=write,wait (việc đổi mỗi &nhip=8 giây)
import * as THREE from "three";
import { CAT_BED, deskPos } from "../src/sim/layout.ts";
import { Sim, type Actor, type Cat, type Pose } from "../src/sim/sim.ts";
import { makePerson } from "../src/scene/person.ts";
import { makeCat } from "../src/scene/cat.ts";
import { Parts } from "../src/scene/geo.ts";
import { C } from "../src/scene/palette.ts";

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const SEATED = ["rest", "think", "flip", "type", "watch", "globe", "phone", "panic", "stretch", "drink", "sleep", "pack", "puzzled"], SOFT = ["sofa", "nap"];
const ALL: Pose[] = ["walk", "stand", "raise", "type", "think", "flip", "watch", "globe", "phone", "panic", "stretch", "puzzled", "drink", "rest", "sleep", "pack", "shelf", "brew", "fill", "sofa", "nap", "chat", "gaze", "pet", "listen"];

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#f3e3cf");
scene.add(new THREE.HemisphereLight("#fff4e2", "#c9a184", 2.1));
const sun = new THREE.DirectionalLight("#ffe6c4", 2.4);
sun.position.set(-6, 14, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 50 });
sun.shadow.normalBias = 0.02;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#e8c9a2" }));
floor.receiveShadow = true;
scene.add(floor);

const actor = (id: string, pose: Pose, x: number, z: number, seat: number, kind: string): Actor => ({
	id, role: q.has("small") ? "intern" : "worker", parent: "", x, z, y: seat, yaw: num("yaw", 0), pose, mode: pose === "walk" ? "walk" : "at", shown: "idle", shownAt: 0, next: "idle",
	spot: { id: kind === "chat" ? "chat0a" : id, kind: kind as never, x, z, yaw: 0, seat: seat || undefined }, path: [], leaving: false, gone: false, carry: false,
	greet: 0, idleAt: 0, plan: null, stuck: 0, tries: 0, ghost: 0, best: 0, moved: 0, slide: 1, edge: { x: 0, z: 0 }, born: 0,
});
const desk = () => new Parts().box(1.7, 0.06, 0.8, C.woodLight, { y: 0.79, z: 0.8 }).box(0.06, 0.76, 0.7, C.wood, { x: -0.78, y: 0.38, z: 0.8 }).box(0.06, 0.76, 0.7, C.wood, { x: 0.78, y: 0.38, z: 0.8 })
	.box(0.46, 0.03, 0.16, C.cream, { y: 0.835, z: 0.53 }).box(0.07, 0.03, 0.1, C.cream, { x: -0.31, y: 0.835, z: 0.52 });
const chair = () => new Parts().box(0.5, 0.08, 0.5, C.teal, { y: 0.4, z: 0 }).box(0.46, 0.5, 0.07, C.teal, { y: 0.78, z: -0.3 }).cyl(0.04, 0.04, 0.36, C.dark, { y: 0.18 }).cyl(0.2, 0.22, 0.04, C.dark, { y: 0.03 });
const sofa = () => new Parts().box(0.95, 0.4, 0.8, C.coral, { y: 0.26, z: 0.02 }, 0.1).box(0.95, 0.9, 0.25, C.coral, { y: 0.5, z: -0.42 }, 0.1).box(0.18, 0.62, 0.85, C.coral, { x: 0.52, y: 0.31, z: 0 }, 0.08).box(0.18, 0.62, 0.85, C.coral, { x: -0.52, y: 0.31, z: 0 }, 0.08);

const steps: ((t: number, dt: number) => void)[] = [], focus = new THREE.Vector3();
const strip = num("strip", 0), seeds = q.get("seeds")?.split(",").map(Number);
const flow = q.get("flow")?.split(",") as Pose[] | undefined, lineup = num("lineup", 0);
const list: Pose[] = flow && !lineup ? [flow[0]] : lineup ? Array.from({ length: lineup }, () => (q.get("pose") ?? "stand") as Pose) : ((q.get("pose")?.split(",") as Pose[]) ?? ALL);
const cols = strip ? num("cols", list.length) : Math.ceil(Math.sqrt(list.length * 1.4)), gx = num("gap", lineup ? 1.15 : 2.1), gz = num("gapz", lineup ? 1.7 : 2.5);
const tour = q.get("meo")?.split(",").map(Number);
const cats = q.has("cats") || (!q.has("phim") && !tour && !q.has("pose") && !flow && !lineup);
let people = 0;
const film = q.get("phim")?.split(",").map(Number);
if (!q.has("cats") && !film && !tour) list.forEach((pose, i) => {
	const col = i % cols, row = Math.floor(i / cols), x = (col - (Math.min(cols, list.length) - 1) / 2) * gx, z = (row - (Math.ceil(list.length / cols) - 1) / 2) * gz;
	const soft = SOFT.includes(pose), sit = SEATED.includes(pose) || soft, a = actor(`p${i}`, pose, x, z, sit ? (soft ? 0.46 : 0.44) : 0, soft ? "sofa" : sit ? "desk" : pose === "chat" ? "chat" : "stand");
	const p = makePerson(seeds ? seeds[i % seeds.length] : num("seed", 1) + (strip ? 0 : i), q.has("small"), q.has("small") ? C.teal : undefined);
	a.carry = q.has("carry");
	scene.add(p.root);
	people++;
	for (const g of soft ? [sofa()] : sit ? [desk(), chair()] : []) { const m = g.mesh(); m.position.set(x, 0, z); m.rotation.y = a.yaw; scene.add(m); }
	if (pose === "pet") { const cat = makeCat(); scene.add(cat.root); steps.push((t, dt) => cat.update({ x: x + Math.sin(a.yaw) * 0.78, z: z + Math.cos(a.yaw) * 0.78, yaw: a.yaw + 1.6, pose: "sit", path: [], until: 0, petter: "p" }, t, dt)); }
	const seat = a.y;
	steps.push((t, dt) => {
		t -= strip * (list.length - 1 - i);
		if (t < 0) return;
		if (flow) a.pose = flow[Math.floor(t / 3) % flow.length];
		if (a.pose === "walk") {
			// Đi thật rồi kéo ảnh về chỗ cũ, để thấy chân có trượt không; ?circle thì đi vòng tròn.
			a.moved += 2.1 * dt;
			if (q.has("circle")) { const g = a.moved / 1.2; a.x = x + Math.cos(g) * 1.2; a.z = z - Math.sin(g) * 1.2; a.yaw = g + Math.PI; }
			else { a.x += Math.sin(a.yaw) * 2.1 * dt; a.z += Math.cos(a.yaw) * 2.1 * dt; }
		}
		if (q.has("sit")) {
			const u = t % 3;
			a.mode = u < 0.6 ? "sitting" : u < 1.5 ? "at" : u < 2.05 ? "rising" : "at"; a.slide = u < 0.6 ? u / 0.6 : u < 1.5 ? 1 : Math.max(0, 1 - (u - 1.5) / 0.55);
			a.pose = u < 0.6 || u >= 1.5 ? (u < 0.6 ? "rest" : "stand") : pose;
			const k = a.slide * a.slide * (3 - 2 * a.slide);
			a.y = seat * k; a.x = x + 0.95 * (1 - k); a.z = z - 0.18 * (1 - k);
		}
		p.update(a, t, dt);
		if (a.pose === "walk" && !q.has("circle")) p.root.position.set(x, 0, z);
	});
});
if (tour) {
	const [from, to, n] = tour, copies = Array.from({ length: n }, makeCat), c: Cat = { x: CAT_BED.x - 2.6, z: CAT_BED.z - 1.5, yaw: 0, pose: "walk", path: [{ x: CAT_BED.x - 2.4, z: CAT_BED.z + 0.6 }, { x: CAT_BED.x - 0.75, z: CAT_BED.z }], until: 0, petter: null };
	for (let i = 0; i < n; i++) {
		scene.add(copies[i].root);
		const m = new Parts().add(new THREE.TorusGeometry(0.38, 0.045, 6, 24).scale(1, 1, 2), C.woodLight, { y: 0.1, rx: Math.PI / 2 }).cyl(0.34, 0.34, 0.05, C.clay, { y: 0.025 }).mesh();
		m.position.set(CAT_BED.x + i * num("gap", 0), 0, CAT_BED.z); if (!i || q.has("gap")) scene.add(m);
	}
	steps.push((t, dt) => {
		const at = c.path[0];
		if (at) {
			const dx = at.x - c.x, dz = at.z - c.z, d = Math.hypot(dx, dz), s = Math.min(d, 1.1 * dt);
			if (d < 0.08) c.path.shift(); else { c.x += dx / d * s; c.z += dz / d * s; const g = Math.atan2(dx, dz) - c.yaw; c.yaw += Math.atan2(Math.sin(g), Math.cos(g)) * (1 - Math.exp(-8 * dt)); }
		} else { c.pose = "sleep"; c.petter = t > 6 ? "p" : null; }
		copies.forEach((k, i) => { if (t > from + (to - from) * i / Math.max(1, n - 1) + 1e-6) return; k.update(c, t, dt); k.root.position.x += i * num("gap", 0); });
	});
	people = n;
}
if (film) {
	const [from, to, n] = film, sim = new Sim((s => () => (s = (s * 16807) % 2147483647) / 2147483647)(num("may", 7))), jobs = (q.get("viec") ?? "write").split(","), beat = num("nhip", 8);
	const worker = { id: "w", project: "x", action: "idle", interns: [], idleSince: 0 } as never, copies = Array.from({ length: n }, () => makePerson(num("seed", 1), q.has("small")));
	for (const p of copies) scene.add(p.root);
	for (const g of [desk(), chair()]) { const m = g.mesh(), at = deskPos(0); m.position.set(at.x, 0, at.z - 0.62); scene.add(m); }
	sim.update([], 0);
	steps.push((t, dt) => {
		(worker as { action: string }).action = jobs[Math.floor(t / beat) % jobs.length];
		sim.update([worker], t * 1000); sim.tick(dt);
		const a = sim.actors.get("w")!;
		copies.forEach((p, i) => { if (t > from + (to - from) * i / Math.max(1, n - 1) + 1e-6) return; p.update(a, t, dt); p.root.position.x += i * num("gap", 0); });
	});
	people = n;
}
if (cats) (["walk", "sit", "groom", "sleep"] as Cat["pose"][]).forEach((pose, i) => {
	const cat = makeCat(), c: Cat = { x: (i - 1.5) * 1.3, z: q.has("cats") ? 0 : 8.2, yaw: num("yaw", 0.2), pose, path: [], until: 0, petter: null }, x0 = c.x;
	scene.add(cat.root);
	steps.push((t, dt) => { if (pose === "walk") { c.z += 1.1 * dt; } cat.update(c, t, dt); cat.root.position.x = x0; if (pose === "walk") cat.root.position.z = q.has("cats") ? 0 : 8.2; });
});

const camera = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 0.1, 200);
const az = num("az", 45) * Math.PI / 180, el = num("el", 35) * Math.PI / 180;
focus.set(num("x", 0), num("y", q.has("cats") ? 0.2 : 1), num("z", 0));
const span = q.has("span") ? num("span", 4) : q.has("cats") ? 5 : people > 1 ? cols * gx * 0.95 + 3 : 4, dist = (span / num("zoom", 1)) / (2 * Math.tan(11 * Math.PI / 180));
camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(focus);
camera.lookAt(focus);

let t = 0;
const step = (dt: number) => { t += dt; for (const s of steps) s(t, dt); };
if (q.has("at")) { while (t < num("at", 0)) step(1 / 60); renderer.render(scene, camera); }
else renderer.setAnimationLoop(() => { step(1 / 60); renderer.render(scene, camera); });
Object.assign(window, { info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, people }) });
