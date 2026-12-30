// Ánh sáng theo giờ thật: nắng, đèn, bầu trời ngoài cửa sổ và màu nền quanh phòng.
import * as THREE from "three";
import { W } from "../sim/layout.ts";
import { LAMPS } from "./furniture.ts";
import { skyline } from "./screens.ts";

const NAMES = ["top", "low", "sky", "ground", "sun", "back"] as const;
/** Giờ, sáu màu theo thứ tự trên, độ sáng trời, độ sáng nắng, đèn (0..1), đêm (0..1). */
const HOURS: [number, string[], number, number, number, number][] = [
	[0, ["#10183a", "#2f3a72", "#a392bd", "#8a6250", "#b9b4f0", "#2a2c4e"], 1.35, 0.5, 1, 1],
	[5, ["#1b2650", "#5a5590", "#9290c8", "#7f5c4e", "#b4b8ff", "#393a63"], 1.35, 0.55, 1, 0.85],
	[6.2, ["#6f86c4", "#ffbf9c", "#e8d8e2", "#bf9a84", "#ffc7a8", "#e3bba8"], 1.7, 1.6, 0.55, 0.2],
	[7.5, ["#6fb2e6", "#ffe9c8", "#f8f2ee", "#d2b094", "#ffeacb", "#f0dfc8"], 1.8, 2.7, 0.08, 0],
	[11, ["#55aae8", "#cfeefb", "#fdf8f2", "#d9b698", "#fff6e6", "#e7e8da"], 1.85, 3.1, 0, 0],
	[15, ["#5aabe4", "#d8effa", "#fdf6ee", "#d9b698", "#fff1d8", "#e9e4d2"], 1.8, 3.1, 0, 0],
	[17.3, ["#7f9ad2", "#ffcb86", "#fbe6d4", "#cfa386", "#ffcf98", "#f1cfa8"], 1.65, 2.7, 0.3, 0.02],
	[18.4, ["#4f4f92", "#ff8f68", "#d8b8c4", "#a47c6c", "#ffab84", "#b4838e"], 1.55, 1.3, 0.8, 0.4],
	[19.6, ["#1d2450", "#4a4684", "#a894c0", "#8a6250", "#b9b4f0", "#3a3862"], 1.4, 0.6, 1, 0.9],
	[24, ["#10183a", "#2f3a72", "#a392bd", "#8a6250", "#b9b4f0", "#2a2c4e"], 1.35, 0.5, 1, 1],
];
const KEYS = HOURS.map(([h, colors, ...n]) => ({ h, colors: colors.map(c => new THREE.Color(c)), n }));

export interface Mood {
	root: THREE.Object3D; sky: THREE.ShaderMaterial; background: THREE.Color; sun: THREE.Color;
	/** Độ bật của đèn, độ tối của trời, nắng qua cửa sổ bắc (sáng) và tây (chiều). */
	lamp: number; night: number; north: number; west: number;
	fit(depth: number): void;
	update(now: Date, lively: number, t: number): void;
}
export function makeMood(): Mood {
	const root = new THREE.Group(), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
	sun.castShadow = true;
	sun.shadow.mapSize.set(2048, 2048);
	sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
	const points = [
		new THREE.PointLight("#ffc27a", 0, 9, 1.6), new THREE.PointLight("#ffbd75", 0, 9, 1.6), new THREE.PointLight("#ffc988", 0, 9, 1.6), new THREE.PointLight("#ffcf98", 0, 26, 1.1),
	];
	points[0].position.set(...LAMPS.meeting).y -= 0.15; points[1].position.set(LAMPS.lounge[0] - 0.5, LAMPS.lounge[1] + 0.25, LAMPS.lounge[2] + 0.7); points[2].position.set(13.2, 2.9, 1.7);
	root.add(hemi, sun, sun.target, ...points);
	const cur = NAMES.map(() => new THREE.Color());
	const uniforms = { map: { value: skyline() }, top: { value: cur[0] }, low: { value: cur[1] }, night: { value: 0 }, lamp: { value: 0 }, t: { value: 0 } };
	const sky = new THREE.ShaderMaterial({
		uniforms,
		vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
		fragmentShader: `
uniform sampler2D map; uniform vec3 top, low; uniform float night, lamp, t; varying vec2 vUv;
void main() {
	vec3 c = mix(low, top, smoothstep(.25, 1., vUv.y));
	vec4 far = texture2D(map, vec2(vUv.x, .5 + clamp(vUv.y, .01, .99) * .5));
	float cloud = texture2D(map, vec2(vUv.x * .8 + t * .0025, clamp(vUv.y, .01, .99) * .5)).r;
	c = mix(c, mix(vec3(1.), low, .35 + .4 * night), cloud * (.8 - .55 * night));
	c += far.b * night * (1. - cloud) * smoothstep(.45, .8, vUv.y) * (.75 + .25 * sin(t * 1.3 + vUv.x * 180.));
	vec3 town = mix(low * vec3(.5, .56, .68), top * .62, night);
	c = mix(c, mix(c, town, .72), smoothstep(.1, .4, far.r));
	c = mix(c, town * .8, smoothstep(.6, .9, far.r));
	c = mix(c, vec3(1., .74, .36), smoothstep(.3, .6, far.g) * lamp * .9);
	c = mix(c, vec3(1.), .07 * step(.5, fract((vUv.x * 4. + vUv.y) * 1.2)));
	gl_FragColor = vec4(c, 1.);
	#include <colorspace_fragment>
}`,
	});
	const mood: Mood = {
		root, sky, background: new THREE.Color(), sun: cur[4], lamp: 0, night: 0, north: 0, west: 0,
		fit(depth) {
			sun.target.position.set(W / 2, 0, depth / 2);
			// Khung bóng vừa hình cầu bao cả phòng, nắng xoay kiểu nào cũng đủ.
			const r = Math.hypot(W, depth, 4.2) / 2 + 0.6, c = sun.shadow.camera;
			c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 2 + 30;
			c.updateProjectionMatrix();
			points[3].position.set(W / 2, 3.6, (9.2 + depth) / 2);
			points[3].distance = 20 + depth * 0.5;
		},
		update(now, lively, t) {
			const h = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
			let i = 1;
			while (KEYS[i].h < h) i++;
			const a = KEYS[i - 1], b = KEYS[i], k = (h - a.h) / (b.h - a.h), n = (j: number) => a.n[j] + (b.n[j] - a.n[j]) * k;
			for (let j = 0; j < 6; j++) cur[j].lerpColors(a.colors[j], b.colors[j], k);
			const awake = 0.5 + 0.5 * lively;
			mood.lamp = n(2) * (0.22 + 0.78 * lively); mood.night = n(3);
			mood.north = Math.max(0, 1 - Math.abs(h - 9) / 3.4) * awake; mood.west = Math.max(0, 1 - Math.abs(h - 15.6) / 2.7) * awake;
			hemi.color.copy(cur[2]); hemi.groundColor.copy(cur[3]); hemi.intensity = n(0) * awake;
			sun.color.copy(cur[4]); sun.intensity = n(1) * awake;
			// Nắng đi từ phải sang trái trong ngày; luôn ở phía người xem để mặt nhân viên sáng.
			const swing = ((Math.min(19, Math.max(6, h)) - 12.5) / 6.5) * 0.42;
			sun.position.set(W / 2 + Math.sin(0.95 - swing) * 24, 25, sun.target.position.z + Math.cos(0.95 - swing) * 24);
			points[0].intensity = 15 * mood.lamp; points[1].intensity = 13 * mood.lamp; points[2].intensity = 11 * mood.lamp; points[3].intensity = 27 * mood.lamp;
			mood.background.copy(cur[5]).multiplyScalar(0.72 + 0.28 * lively);
			uniforms.night.value = mood.night; uniforms.lamp.value = n(2); uniforms.t.value = t;
		},
	};
	return mood;
}
