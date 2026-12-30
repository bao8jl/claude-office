// Xem thử bảng tên và hiệu ứng: ?zoom=1 (điểm ảnh to gấp mấy), ?night, ?at=0.6 (giây sau khi bung giấy, đứng hình)
import * as THREE from "three";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/700.css";
import type { Bubble } from "../src/contract.ts";
import { makeFx } from "../src/scene/fx.ts";
import { Parts } from "../src/scene/geo.ts";
import { makeLabel } from "../src/scene/labels.ts";
import { C, PROJECTS } from "../src/scene/palette.ts";
import { View } from "../src/scene/view.ts";

const q = new URLSearchParams(location.search), night = q.has("night"), zoom = Number(q.get("zoom") ?? 1);
const canvas = document.querySelector("canvas")!, renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight, false);
await Promise.all(["500", "700"].map(w => document.fonts.load(`${w} 24px "Be Vietnam Pro"`, "Việc xong ế ỡ ằ")));

const scene = new THREE.Scene(), view = new View(canvas);
scene.background = new THREE.Color(night ? "#1d1a2b" : "#f6e6cf");
scene.add(new THREE.HemisphereLight(night ? "#6d76b8" : "#fff4e2", night ? "#3a2f3d" : "#d9b28c", night ? 1 : 1.7));
const sun = new THREE.DirectionalLight(night ? "#ffc98a" : "#ffffff", night ? 0.7 : 1.9);
sun.position.set(5, 9, 3); scene.add(sun);
const room = new Parts();
room.box(24, 0.2, 15, C.woodLight, { x: 11, y: -0.1, z: 7 });
const labels: { l: ReturnType<typeof makeLabel>; o: Parameters<ReturnType<typeof makeLabel>["set"]>[0] }[] = [];
const names = ["Quyên", "Ẩn Đặng", "Nguyễn Thị Ngọc Huyền", "Mỹ Lệ", "Bảo Vỹ", "Phượng", "Ỷ Ổi Ễnh", "Tùng", "Khoa"];
const kinds: Bubble[] = ["wait", "dots", "unknown", "sleep", "error", "chat", "heart", "done", "none"];
const texts = ["Đang chờ sếp duyệt lệnh", "", "Đang sửa tệp cấu hình của ứng dụng văn phòng cho gọn hơn", "", "", "", "Ổn", "", "Đang đọc_một_tên_tệp_rất_dài_không_có_dấu_cách_nào.ts rồi viết tiếp phần còn lại của câu này"];
kinds.forEach((bubble, i) => {
	const x = 3 + (i % 3) * 5.5, z = 3 + Math.floor(i / 3) * 4.2;
	room.pill(0.35, 0.9, PROJECTS[i % 8], { x, y: 0.8, z }).ball(0.4, "#f2c9a5", { x, y: 1.8, z });
	const l = makeLabel(), o = { name: names[i], color: PROJECTS[i % 8], bubble, text: texts[i], selected: i === 2 };
	l.set(o); l.sprite.position.set(x, 2.35, z); scene.add(l.sprite); labels.push({ l, o });
});
room.box(1, 0.8, 0.2, C.dark, { x: 19, y: 0.9, z: 5 }).cyl(0.15, 0.12, 0.3, C.white, { x: 19, y: 0.15, z: 9 });
scene.add(room.mesh(undefined, false));
const fx = makeFx();
scene.add(fx.root);
view.resize(innerWidth, innerHeight);
view.setDepth(14); view.home(); view.update(99);
if (zoom !== 1) { const h = q.has("fx") ? [18, 7] : [8, 6]; view.fly(h[0], h[1], 27 / zoom); for (let i = 0; i < 300; i++) view.update(0.05); }

let t = 0, smoked = 0, steamed = 0;
function step(dt: number) {
	t += dt;
	if (t - smoked > 0.28 && !q.has("empty")) { smoked = t; fx.smoke(19, 1.4, 5); }
	if (t - steamed > 0.35 && !q.has("empty")) { steamed = t; fx.steam(19, 0.35, 9); }
	fx.update(dt);
	for (const { l } of labels) l.update(t, view.project(l.sprite.position.x, l.sprite.position.y, l.sprite.position.z).scale);
	renderer.render(scene, view.camera);
}
const at = q.get("at");
if (at) {
	for (let i = 0; i < 120; i++) step(1 / 30);
	fx.confetti(17, 1.9, 7);
	for (let left = Number(at); left > 0; left -= 1 / 30) step(Math.min(left, 1 / 30));
} else {
	let last = performance.now();
	const loop = (n: number) => { step(Math.min(0.1, (n - last) / 1000)); last = n; requestAnimationFrame(loop); };
	requestAnimationFrame(loop);
	canvas.onclick = () => fx.confetti(17, 1.9, 7);
}
Object.assign(window, { fx, labels, renderer, scene, step });
