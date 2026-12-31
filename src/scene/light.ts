// Ánh sáng theo giờ thật: hướng và màu nắng, đèn, nắng lọt qua cửa sổ và màu nền quanh phòng.
import * as THREE from "three";
import { W } from "../sim/layout.ts";
import { LAMPS } from "./furniture.ts";

/** Giờ, sáu màu (đỉnh trời, chân trời, trời hắt xuống, đất hắt lên, nắng, nền), độ sáng trời, độ sáng nắng, đèn (0..1), đêm (0..1). */
const HOURS: [number, string[], number, number, number, number][] = [
	[0, ["#10183a", "#2f3a72", "#a392bd", "#8a6250", "#b9b4f0", "#2a2c4e"], 1.35, 0.5, 1, 1],
	[5, ["#1b2650", "#5a5590", "#9290c8", "#7f5c4e", "#b4b8ff", "#393a63"], 1.35, 0.55, 1, 0.85],
	[6.2, ["#6f86c4", "#ffbf9c", "#d6dff5", "#a8a2ac", "#ffd2bd", "#cfd0e2"], 1.75, 1.5, 0.34, 0.14],
	[7.5, ["#6fb2e6", "#ffe9c8", "#f8f2ee", "#d2b094", "#ffeacb", "#f0dfc8"], 1.8, 2.7, 0.08, 0],
	[11, ["#55aae8", "#cfeefb", "#fdf8f2", "#d9b698", "#fff6e6", "#e7e8da"], 1.85, 3.1, 0, 0],
	[15, ["#5aabe4", "#d8effa", "#fdf6ee", "#d9b698", "#fff1d8", "#e9e4d2"], 1.8, 3.1, 0, 0],
	[17.3, ["#7f9ad2", "#ffcb86", "#fbe6d4", "#cfa386", "#ffcf98", "#f1cfa8"], 1.65, 2.7, 0.3, 0.02],
	[18.4, ["#4f4f92", "#ff8f68", "#d8b8c4", "#a47c6c", "#ffab84", "#b4838e"], 1.55, 1.3, 0.8, 0.4],
	[19.6, ["#1d2450", "#4a4684", "#a894c0", "#8a6250", "#b9b4f0", "#3a3862"], 1.4, 0.6, 1, 0.9],
	[24, ["#10183a", "#2f3a72", "#a392bd", "#8a6250", "#b9b4f0", "#2a2c4e"], 1.35, 0.5, 1, 1],
];
const KEYS = HOURS.map(([h, colors, ...n]) => ({ h, colors: colors.map(c => new THREE.Color(c)), n }));

const clamp = (v: number) => Math.min(1, Math.max(0, v)), soft = (a: number, b: number, v: number) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

export const hourOf = (d: Date) => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
export interface Mood {
	root: THREE.Object3D; background: THREE.Color; sun: THREE.Color;
	/** Độ bật của đèn, độ tối của trời, nắng lọt qua cửa bắc và cửa tây (0..1). */
	lamp: number; night: number; north: number; west: number;
	/** Nắng qua cửa: hạ một đơn vị cao thì đi ngang bấy nhiêu theo x và z. */
	ray: THREE.Vector2;
	fit(depth: number): void;
	shadows(on: boolean): void;
	/** `hour` 0..24 là giờ trong cảnh, có khi là buổi sếp chọn chứ không phải giờ thật. */
	update(hour: number, lively: number): void;
}
export function makeMood(): Mood {
	const root = new THREE.Group(), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
	sun.castShadow = true;
	sun.shadow.mapSize.set(1536, 1536);
	sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.5;
	const points = [
		new THREE.PointLight("#ffbe78", 0, 9, 1.5), new THREE.PointLight("#ffbd75", 0, 9, 1.6), new THREE.PointLight("#ffc988", 0, 9, 1.6), new THREE.PointLight("#ffcf98", 0, 26, 1.1),
	];
	points[0].position.set(...LAMPS.garden); points[1].position.set(LAMPS.lounge[0] - 0.5, LAMPS.lounge[1] + 0.25, LAMPS.lounge[2] + 0.7); points[2].position.set(13.2, 2.9, 1.7);
	root.add(hemi, sun, sun.target, ...points);
	const cur = KEYS[0].colors.map(() => new THREE.Color());
	const mood: Mood = {
		root, background: new THREE.Color(), sun: cur[4], lamp: 0, night: 0, north: 0, west: 0, ray: new THREE.Vector2(),
		shadows(on) { sun.castShadow = on; },
		fit(depth) {
			sun.target.position.set(W / 2, 0, depth / 2);
			// Khung bóng vừa hình cầu bao cả phòng, nắng xoay kiểu nào cũng đủ.
			const r = Math.hypot(W, depth, 4.2) / 2 + 0.6, c = sun.shadow.camera;
			c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 2 + 30;
			c.updateProjectionMatrix();
			points[3].position.set(W / 2, 3.6, (9.2 + depth) / 2);
			points[3].distance = 20 + depth * 0.5;
		},
		update(h, lively) {
			let i = 1;
			while (KEYS[i].h < h) i++;
			const a = KEYS[i - 1], b = KEYS[i], k = (h - a.h) / (b.h - a.h), n = (j: number) => a.n[j] + (b.n[j] - a.n[j]) * k;
			for (let j = 0; j < 6; j++) cur[j].lerpColors(a.colors[j], b.colors[j], k);
			const awake = 0.5 + 0.5 * lively;
			mood.lamp = n(2) * (0.22 + 0.78 * lively); mood.night = n(3);
			hemi.color.copy(cur[2]); hemi.groundColor.copy(cur[3]); hemi.intensity = n(0) * awake;
			sun.color.copy(cur[4]); sun.intensity = n(1) * awake;
			// Nắng chính đi từ đông (+x) vòng qua nam, thấp lúc sáng và chiều; đêm thì trăng đi ngược lại nên không lúc nào nhảy. Luôn ở phía người xem để thấy mặt nhân viên.
			const day = h >= 6 && h <= 18.6, p = day ? (h - 6) / 12.6 : 1 - ((h + 24 - 18.6) % 24) / 11.4, az = 1.38 - 1.2 * p, el = 0.5 + 0.33 * Math.sin(p * Math.PI);
			sun.position.set(W / 2 + Math.sin(az) * Math.cos(el) * 35, Math.sin(el) * 35, sun.target.position.z + Math.cos(az) * Math.cos(el) * 35);
			// Nắng thật lọt qua cửa: mặt trời mọc đằng đông, lặn đằng tây, hơi chếch bắc.
			const o = ((h - 5.8) / 12.4) * Math.PI, up = Math.sin(o), east = Math.cos(o);
			mood.ray.set(-east, 0.42).divideScalar(Math.max(0.3, up));
			mood.north = soft(0.12, 0.5, up) * awake; mood.west = clamp(-east * 1.6) * soft(0.02, 0.2, up) * awake;
			points[0].intensity = 17 * mood.lamp; points[1].intensity = 13 * mood.lamp; points[2].intensity = 11 * mood.lamp; points[3].intensity = 27 * mood.lamp;
			mood.background.copy(cur[5]).multiplyScalar(0.72 + 0.28 * lively);
		},
	};
	return mood;
}
