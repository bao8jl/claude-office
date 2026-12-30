// Mọi thứ vẽ bằng ảnh: nội dung màn hình (chạy bằng shader, không nạp lại ảnh), tranh, biển tên, bảng trắng, bảng thống kê.
import * as THREE from "three";
import type { ScreenKind } from "../contract.ts";
import { COLS, deskPos } from "../sim/layout.ts";
import { dice, MONITOR, ROUND } from "./furniture.ts";
import { picture } from "./geo.ts";
import { C, projectColor } from "./palette.ts";

type Ctx = CanvasRenderingContext2D;
const font = (px: number, w = 700) => `${w} ${px}px "Be Vietnam Pro", sans-serif`;
/** Viết một dòng vừa bề ngang: nhỏ dần tới `least`, vẫn dài thì chấm lửng. */
function fit(c: Ctx, text: string, x: number, y: number, max: number, px: number, least: number, w = 700) {
	c.font = font(px, w);
	while (px > least && c.measureText(text).width > max) c.font = font(px -= 1, w);
	if (c.measureText(text).width > max) {
		while (text && c.measureText(text + "…").width > max) text = text.slice(0, -1);
		text = text.trimEnd() + "…";
	}
	c.fillText(text, x, y);
}
function round(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
	c.fillStyle = fill;
	c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
function disc(c: Ctx, x: number, y: number, r: number, fill: string) {
	c.fillStyle = fill;
	c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
}

// --- Màn hình --------------------------------------------------------------------------------------------------------
const KINDS: ScreenKind[] = ["off", "idle", "code", "terminal", "globe", "page", "dots", "error", "alert", "talk"];
/** Màu hắt xuống bàn, theo thứ tự trên. */
const GLOW = ["#000000", "#5a6f96", "#7f8dff", "#49d68a", "#58b4ff", "#ffffff", "#c493ff", "#ff5a4a", "#ffa03d", "#5fd6cc"].map(c => new THREE.Color(c));
const STRIP = 224;

function screenAtlas(): THREE.CanvasTexture {
	const t = picture(1024, 1024, c => {
		const rnd = dice(42);
		// Cột 0: mã nguồn; cột 1: dòng lệnh; cột 2: tài liệu. Cao hết ảnh nên cuộn vòng không lộ mối nối.
		c.fillStyle = "#262238"; c.fillRect(0, 0, STRIP, 1024);
		const ink = ["#ff9d7a", "#8fd6ff", "#ffd479", "#b8e986", "#d9b3ff", "#f4eee6"];
		let indent = 0;
		for (let i = 0; i < 40; i++) {
			const y = i * 25.6 + 7;
			round(c, 7, y + 2, 12, 8, 4, "#565070");
			if (i % 9 === 8) continue;
			indent = Math.max(0, Math.min(3, indent + Math.floor(rnd() * 3) - 1));
			for (let x = 30 + indent * 18, k = 0; k < 4; k++) {
				const w = 18 + rnd() * 52;
				if (x + w > STRIP - 8) break;
				round(c, x, y, w, 12, 5, ink[Math.floor(rnd() * 6)]);
				x += w + 8;
				if (rnd() < 0.25) break;
			}
		}
		c.fillStyle = "#0d1c17"; c.fillRect(STRIP, 0, STRIP, 1024);
		for (let i = 0; i < 36; i++) {
			const y = i * 28.44, head = i % 6 === 0;
			c.font = "700 22px Consolas, monospace"; c.fillStyle = head ? "#ffd479" : "#58e08d";
			c.fillText(head ? "$" : i % 6 === 5 ? "✓" : "›", STRIP + 9, y + 20);
			round(c, STRIP + 30, y + 7, 40 + rnd() * 135, 11, 4, head ? "#e9fff1" : i % 6 === 5 ? "#8dffb8" : "#3fae6e");
		}
		c.fillStyle = "#fffaf1"; c.fillRect(STRIP * 2, 0, STRIP, 1024);
		for (let s = 0; s < 4; s++) {
			const y = s * 256, x = STRIP * 2 + 20;
			round(c, x, y + 14, 120, 19, 5, "#4a3f55");
			for (let i = 0; i < 4; i++) round(c, x, y + 48 + i * 19, 184 - (i === 3 ? 70 : rnd() * 16), 9, 4, "#b9aebd");
			round(c, x, y + 130, 86, 66, 8, ["#f0a988", "#9fd0cc", "#f3cd83", "#bdb1e6"][s]);
			disc(c, x + 26, y + 154, 11, "#fff7e8");
			for (let i = 0; i < 3; i++) round(c, x + 98, y + 134 + i * 20, 86 - i * 12, 9, 4, "#b9aebd");
			for (let i = 0; i < 2; i++) round(c, x, y + 210 + i * 18, 184 - i * 60, 9, 4, "#b9aebd");
		}
		// Cột phải: bản đồ đất liền rồi ba tấm hình báo hiệu
		c.fillStyle = "#000"; c.fillRect(672, 0, 352, 176);
		c.fillStyle = "#fff";
		const land = (list: [number, number, number, number][]) => { for (const [u, v, rx, ry] of list) { c.beginPath(); c.ellipse(672 + u * 352, v * 176, rx * 352, ry * 176, 0.3, 0, Math.PI * 2); c.fill(); } };
		land([[0.17, 0.27, 0.08, 0.13], [0.22, 0.36, 0.045, 0.1], [0.3, 0.6, 0.05, 0.15], [0.32, 0.72, 0.028, 0.11], [0.52, 0.27, 0.05, 0.08], [0.54, 0.5, 0.065, 0.13], [0.57, 0.65, 0.035, 0.12], [0.68, 0.27, 0.13, 0.13], [0.79, 0.35, 0.08, 0.12], [0.78, 0.52, 0.02, 0.06], [0.87, 0.7, 0.05, 0.07], [0.36, 0.12, 0.035, 0.05]]);
		c.save(); c.beginPath(); c.rect(672, 0, 352, 176); c.clip(); c.fillRect(672, 166, 352, 10); c.restore();
		const card = (i: number, bg: string, draw: () => void) => {
			c.save();
			c.beginPath(); c.rect(672, 180 + i * 212, 352, 208); c.clip();
			c.fillStyle = bg; c.fillRect(672, 180 + i * 212, 352, 208);
			c.translate(848, 284 + i * 212);
			draw();
			c.restore();
		};
		card(0, "#c9302c", () => {
			c.fillStyle = "#fff4ea"; c.beginPath(); c.moveTo(0, -84); c.lineTo(94, 72); c.quadraticCurveTo(98, 84, 84, 84); c.lineTo(-84, 84); c.quadraticCurveTo(-98, 84, -94, 72); c.closePath(); c.fill();
			c.strokeStyle = "#c9302c"; c.lineWidth = 22; c.lineCap = "round"; c.beginPath(); c.moveTo(-26, 14); c.lineTo(26, 62); c.moveTo(26, 14); c.lineTo(-26, 62); c.stroke();
		});
		card(1, "#ff8a1f", () => { round(c, -19, -88, 38, 114, 19, "#fffaf0"); disc(c, 0, 66, 23, "#fffaf0"); });
		card(2, "#2f8f8b", () => {
			for (const [x, col] of [[-88, "#ffd9a8"], [88, "#ffc2a1"]] as [number, string][]) { disc(c, x, 30, 27, col); c.fillStyle = col; c.beginPath(); c.ellipse(x, 104, 48, 42, 0, Math.PI, 0); c.fill(); }
			round(c, -128, -88, 96, 62, 20, "#fffaf0"); round(c, 32, -88, 96, 62, 20, "#fffaf0");
			for (const s of [-80, 80]) for (let i = -1; i <= 1; i++) disc(c, s + i * 23, -57, 8, "#2f8f8b");
		});
	});
	t.wrapT = THREE.RepeatWrapping;
	return t;
}

const MAX = 200; // shortcut: vẽ tối đa 40 dãy bàn, tăng số này nếu có hơn 200 nhân viên.
export interface Screens { root: THREE.Object3D; set(cell: number, kind: ScreenKind): void; rows(n: number): void; update(t: number, dark: number): void }
export function makeScreens(blob: THREE.Texture): Screens {
	const front = new THREE.PlaneGeometry(MONITOR.w, MONITOR.h), back = front.clone();
	front.translate(0, 0, MONITOR.half); back.rotateY(Math.PI).translate(0, 0, -MONITOR.half);
	// Ghép tay hai mặt: mỗi mặt có toạ độ ảnh riêng nên chữ không bị ngược.
	const g = new THREE.BufferGeometry();
	for (const k of ["position", "uv"]) g.setAttribute(k, new THREE.Float32BufferAttribute([...front.attributes[k].array, ...back.attributes[k].array], front.attributes[k].itemSize));
	g.setIndex([...front.index!.array, ...[...back.index!.array].map(i => i + 4)]);
	const look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
	for (let i = 0; i < MAX; i++) look.setY(i, (i * 0.618) % 1);
	g.setAttribute("look", look);
	const uniforms = { map: { value: screenAtlas() }, t: { value: 0 }, dark: { value: 0 } };
	const material = new THREE.ShaderMaterial({
		uniforms,
		vertexShader: "attribute vec2 look; varying vec2 vUv; varying vec2 vLook; void main() { vUv = uv; vLook = look; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
		fragmentShader: `
uniform sampler2D map; uniform float t, dark; varying vec2 vUv; varying vec2 vLook;
vec3 rgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
vec3 strip(float col, float speed) { return texture2D(map, vec2((col * 224. + 2. + vUv.x * 220.) / 1024., vUv.y * .146 - t * speed + vLook.y)).rgb; }
vec3 card(float i, vec2 uv) { uv = clamp(uv, 0., 1.); return texture2D(map, vec2((676. + uv.x * 344.) / 1024., 1. - (184. + i * 212. + (1. - uv.y) * 200.) / 1024.)).rgb; }
void main() {
	float kind = floor(vLook.x + .5), s = vLook.y * 6.28;
	vec2 p = (vUv - .5) * vec2(3.36, 2.);
	vec3 c;
	if (kind < .5) c = mix(rgb(38., 34., 48.), rgb(74., 68., 92.), smoothstep(.02, .0, abs(vUv.x + vUv.y * .5 - .9) - .12) * .5);
	else if (kind < 1.5) {
		// Bảo vệ màn hình: đồi núi trôi chậm dưới trăng
		c = mix(rgb(104., 126., 176.), rgb(62., 72., 122.), vUv.y);
		c = mix(c, rgb(255., 226., 178.), smoothstep(.03, .0, length(p - vec2(.9 * sin(t * .07 + s), .45)) - .2));
		c = mix(c, rgb(86., 112., 152.), smoothstep(.02, 0., p.y + .1 - .22 * sin(p.x * 1.7 + t * .12 + s)));
		c = mix(c, rgb(66., 96., 124.), smoothstep(.02, 0., p.y + .42 - .16 * sin(p.x * 2.3 - t * .17 + s)));
		c = mix(c, rgb(48., 74., 98.), smoothstep(.02, 0., p.y + .74 - .1 * sin(p.x * 3.1 + t * .22)));
	}
	else if (kind < 2.5) { c = strip(0., .012); c += .05 * step(vUv.y, .22) * step(.12, vUv.y); }
	else if (kind < 3.5) c = strip(1., .03);
	else if (kind < 4.5) {
		c = mix(rgb(24., 60., 120.), rgb(48., 112., 178.), vUv.y);
		float r = length(p) / .84;
		c += rgb(120., 200., 255.) * .5 * exp(-max(r - 1., 0.) * 7.);
		if (r < 1.) {
			vec3 n = vec3(p / .84, sqrt(1. - r * r));
			float u = fract(atan(n.x, n.z) / 6.2832 + .5 - t * .09 + vLook.y), v = acos(clamp(n.y, -1., 1.)) / 3.1416;
			float land = textureLod(map, vec2((674. + u * 348.) / 1024., 1. - (2. + v * 172.) / 1024.), 0.).r;
			vec2 grid = abs(fract(vec2(u * 12., v * 6.)) - .5);
			c = mix(rgb(72., 164., 232.), rgb(150., 220., 120.), land);
			c = mix(c, vec3(1.), .16 * smoothstep(.45, .5, max(grid.x, grid.y)));
			c *= .55 + .6 * max(dot(n, normalize(vec3(.4, .6, .8))), 0.);
		}
	}
	else if (kind < 5.5) c = strip(2., .006);
	else if (kind < 6.5) {
		c = mix(rgb(84., 58., 112.), rgb(128., 88., 150.), vUv.y);
		for (float i = -1.; i < 1.5; i++) {
			float k = .5 + .5 * sin(t * 4. - i * 1.1 + s);
			c = mix(c, mix(rgb(200., 160., 220.), rgb(255., 244., 226.), k), smoothstep(.03, 0., length(p - vec2(i * .68, k * .2 - .1)) - .17 - .07 * k));
		}
	}
	else if (kind < 7.5) c = card(0., vUv) * (.82 + .28 * step(.0, sin(t * 5.)));
	else if (kind < 8.5) { float k = 1. - .13 * abs(sin(t * 3.4)); c = card(1., (vUv - .5) * k + .5) * (.95 + .2 * abs(sin(t * 3.4))); }
	else {
		vec2 uv = vUv; float side = step(.5, uv.x), up = step(.54, uv.y), on = step(0., sin(t * 2.2 + s) * (side * 2. - 1.));
		uv.y += (1. - up) * .02 * sin(t * 6. + side * 2.);
		c = mix(card(2., uv), rgb(47., 143., 139.), up * (1. - on));
	}
	vec2 e = abs(vUv - .5) * 2.;
	c *= 1. - .16 * pow(max(e.x, e.y), 6.);
	gl_FragColor = vec4(c * mix(1.06, .9, dark), 1.);
	#include <colorspace_fragment>
}`,
	});
	const mesh = new THREE.InstancedMesh(g, material, MAX), q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	const uv = q.attributes.uv;
	for (let i = 0; i < 4; i++) uv.setX(i, ROUND[0] + uv.getX(i) * (ROUND[2] - ROUND[0]));
	const glow = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ map: blob, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), MAX);
	const m = new THREE.Matrix4();
	for (let i = 0; i < MAX; i++) {
		const { x, z } = deskPos(i);
		mesh.setMatrixAt(i, m.makeTranslation(x + MONITOR.x, MONITOR.y, z + MONITOR.z));
		glow.setMatrixAt(i, m.makeScale(2.1, 1, 1.5).setPosition(x + MONITOR.x, 0.835, z + 0.36));
		glow.setColorAt(i, GLOW[0]);
	}
	mesh.frustumCulled = glow.frustumCulled = false;
	mesh.count = glow.count = 0;
	glow.renderOrder = 3;
	const root = new THREE.Group();
	root.add(mesh, glow);
	return {
		root,
		set(cell, kind) {
			const k = KINDS.indexOf(kind);
			if (cell >= MAX || look.getX(cell) === k) return;
			look.setX(cell, k); look.needsUpdate = true;
			glow.setColorAt(cell, GLOW[k]); glow.instanceColor!.needsUpdate = true;
		},
		rows(n) { mesh.count = glow.count = Math.min(MAX, n * COLS); },
		update(t, dark) {
			uniforms.t.value = t; uniforms.dark.value = dark;
			glow.material.opacity = 0.16 + 0.4 * dark;
		},
	};
}

// --- Ảnh dùng chung --------------------------------------------------------------------------------------------------
/** Nửa trái là quầng tròn, nửa phải là ô vuông mép mềm. */
export function blobTexture(): THREE.CanvasTexture {
	return picture(256, 128, c => {
		const im = c.createImageData(256, 128);
		for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
			const u = Math.abs(((x % 128) - 63.5) / 62), v = Math.abs((y - 63.5) / 62), soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
			const a = x < 128 ? soft(1 - Math.hypot(u, v)) : soft((1 - u) / 0.42) * soft((1 - v) / 0.42), k = (y * 256 + x) * 4;
			im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = a * 255;
		}
		c.putImageData(im, 0, 0);
	});
}
/** Ván sàn: mười lăm hàng ván so le, lặp lại mỗi sáu đơn vị. */
export function floorTexture(): THREE.CanvasTexture {
	const t = picture(1024, 1024, c => {
		const rnd = dice(9), h = 1024 / 14;
		for (let r = 0; r < 14; r++) {
			let x = -rnd() * 300;
			const first = x;
			while (x < 1024) {
				let w = 260 + rnd() * 240;
				if (x + w > 1024 + first - 120) w = 1024 + first - x; // khớp với ván đầu hàng khi lặp
				const l = 66 + rnd() * 8, hue = 27 + rnd() * 5;
				for (const o of [0, 1024]) {
					c.fillStyle = `hsl(${hue} 44% ${l + 1}%)`; c.fillRect(x + o, r * h, w, h);
					c.fillStyle = `hsl(${hue} 45% ${l - 5}% / .5)`;
					for (let i = 0; i < 4; i++) c.fillRect(x + o + 10 + ((i * 97) % Math.max(20, w - 120)), r * h + 9 + i * 15, 60 + ((i * 53) % 90), 2);
					c.fillStyle = "hsl(22 42% 47% / .75)"; c.fillRect(x + o, r * h, 3, h);
				}
				x += w;
				if (x >= 1024 + first - 1) break;
			}
			c.fillStyle = "hsl(22 42% 47% / .75)"; c.fillRect(0, r * h, 1024, 3);
			c.fillStyle = "hsl(35 80% 82% / .5)"; c.fillRect(0, r * h + 3, 1024, 2);
		}
	});
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.anisotropy = 8;
	return t;
}
/** Kênh đỏ: khối nhà, lục: ô cửa sáng đèn, lam: sao. Nửa dưới ảnh là mây. */
export function skyline(): THREE.CanvasTexture {
	const t = picture(1024, 512, c => {
		const rnd = dice(17);
		c.fillStyle = "#000"; c.fillRect(0, 0, 1024, 512);
		for (let i = 0; i < 150; i++) disc(c, rnd() * 1024, rnd() * 170, rnd() < 0.15 ? 2.6 : 1.5, `rgb(0 0 ${120 + rnd() * 135})`);
		for (const [red, base, vary, wide] of [[110, 70, 62, 46], [255, 30, 60, 60]]) for (let x = 0; x < 1024; x += wide * 0.9) {
			const h = base + rnd() * vary, w = Math.min(1024 - x, wide * (0.7 + rnd() * 0.5)), y = 256 - h;
			c.fillStyle = `rgb(${red} 0 0)`; c.fillRect(x, y, w, h);
			if (rnd() < 0.3) c.fillRect(x + w * 0.45, y - 16, 4, 16);
			for (let j = y + 8; j < 250; j += 13) for (let i = x + 6; i < x + w - 8; i += 12) if (rnd() < 0.42) { c.fillStyle = `rgb(${red} ${140 + rnd() * 115} 0)`; c.fillRect(i, j, 5, 7); }
		}
		for (let i = 0; i < 9; i++) {
			const x = rnd() * 1024, y = 300 + rnd() * 120, s = 22 + rnd() * 22;
			for (const o of [-1024, 0, 1024]) for (let k = 0; k < 6; k++) disc(c, x + o + (k - 2.5) * s * 0.75, y - Math.sin((k / 5) * Math.PI) * s * 0.5, s * (0.5 + 0.35 * Math.sin((k / 5) * Math.PI)), "rgb(255 0 0)");
		}
	});
	t.wrapS = THREE.RepeatWrapping;
	t.colorSpace = THREE.NoColorSpace;
	return t;
}

// --- Tranh, biển, thảm chùi chân ----------------------------------------------------------------------------------------
export interface Art { map: THREE.CanvasTexture; uv(name: string): number[] }
export function makeArt(): Art {
	const spots = new Map<string, number[]>();
	let x = 0, y = 0, tall = 0;
	const map = picture(1024, 1024, c => {
		const put = (name: string, w: number, h: number, draw: () => void) => {
			if (x + w > 1024) { x = 0; y += tall + 4; tall = 0; }
			c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip();
			c.textAlign = "center"; c.textBaseline = "middle";
			draw();
			c.restore();
			spots.set(name, [(x + 1) / 1024, 1 - (y + h - 1) / 1024, (x + w - 1) / 1024, 1 - (y + 1) / 1024]);
			x += w + 4; tall = Math.max(tall, h);
		};
		const rays = (cx: number, cy: number, r: number, n: number, col: string) => { c.fillStyle = col; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a, a + Math.PI / n); c.fill(); } };
		put("clock", 256, 256, () => {
			disc(c, 128, 128, 128, C.woodDark); disc(c, 128, 128, 112, "#fffaf0");
			c.fillStyle = C.ink; c.font = font(34);
			for (let i = 1; i <= 12; i++) { const a = (i / 6) * Math.PI; c.fillText(String(i), 128 + Math.sin(a) * 85, 130 - Math.cos(a) * 85); }
			for (let i = 0; i < 60; i++) { c.save(); c.translate(128, 128); c.rotate((i / 30) * Math.PI); c.fillStyle = i % 5 ? "#c9b8a5" : C.clay; c.fillRect(-1.5, -110, i % 5 ? 2 : 5, i % 5 ? 5 : 9); c.restore(); }
		});
		put("cheer", 288, 400, () => {
			c.fillStyle = "#f6c667"; c.fillRect(0, 0, 288, 400); rays(144, 250, 420, 12, "#f9d68a");
			c.fillStyle = C.clay; c.beginPath(); c.moveTo(0, 400); c.lineTo(112, 236); c.lineTo(170, 310); c.lineTo(222, 256); c.lineTo(288, 340); c.lineTo(288, 400); c.fill();
			c.fillStyle = "#fffaf0"; c.beginPath(); c.moveTo(112, 236); c.lineTo(85, 275); c.lineTo(108, 268); c.lineTo(125, 284); c.lineTo(138, 270); c.fill();
			c.fillStyle = C.ink; c.fillRect(110, 176, 4, 62); c.fillStyle = C.bad; c.beginPath(); c.moveTo(114, 176); c.lineTo(160, 190); c.lineTo(114, 206); c.fill();
			c.fillStyle = C.ink; c.font = font(74); c.fillText("Cố lên!", 144, 82);
			c.font = font(25, 500); c.fillText("Sắp tới đỉnh rồi", 144, 140);
		});
		put("menu", 224, 300, () => {
			c.fillStyle = "#35423d"; c.fillRect(0, 0, 224, 300);
			c.fillStyle = "#ffe6b0"; c.font = font(34); c.fillText("Hôm nay có", 112, 42); c.fillRect(30, 68, 164, 3);
			c.fillStyle = "#fffaf0"; c.font = font(29, 500);
			["Cà phê sữa", "Trà đào", "Bánh mì", "Chè đậu"].forEach((s, i) => c.fillText(s, 112, 102 + i * 41));
			c.strokeStyle = "#f2a285"; c.lineWidth = 4; c.beginPath(); c.arc(112, 262, 15, 0, Math.PI); c.closePath(); c.stroke(); c.beginPath(); c.arc(131, 268, 6, -1.5, 1.5); c.stroke();
		});
		put("cat", 200, 240, () => {
			c.fillStyle = "#8fc3bd"; c.fillRect(0, 0, 200, 240); disc(c, 100, 250, 80, "#f0a45c"); disc(c, 100, 128, 56, "#f0a45c");
			c.fillStyle = "#f0a45c"; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(100 + s * 54, 118); c.lineTo(100 + s * 50, 56); c.lineTo(100 + s * 14, 84); c.fill(); }
			disc(c, 80, 122, 7, C.ink); disc(c, 120, 122, 7, C.ink); disc(c, 100, 146, 16, "#fff1dc"); disc(c, 100, 139, 5, C.rose);
			c.fillStyle = "#c97f3f"; for (const o of [-18, 0, 18]) c.fillRect(97 + o, 76, 6, 20);
			round(c, 40, 206, 120, 28, 8, "#fffaf0"); c.fillStyle = C.ink; c.font = font(18); c.fillText("Sếp Mun", 100, 221);
		});
		put("hills", 340, 230, () => {
			const g = c.createLinearGradient(0, 0, 0, 230); g.addColorStop(0, "#f7b98d"); g.addColorStop(1, "#fbe6c2"); c.fillStyle = g; c.fillRect(0, 0, 340, 230);
			disc(c, 230, 92, 34, "#fff3d2");
			for (const [col, b, a, p] of [["#c98f9b", 130, 24, 0], ["#8d7ba5", 160, 20, 2], ["#4f7f86", 192, 15, 4]] as [string, number, number, number][]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, 230); for (let i = 0; i <= 340; i += 8) c.lineTo(i, b + Math.sin(i / 46 + p) * a); c.lineTo(340, 230); c.fill(); }
		});
		put("shapes", 220, 220, () => { c.fillStyle = "#fbead2"; c.fillRect(0, 0, 220, 220); disc(c, 84, 90, 52, C.clay); round(c, 98, 84, 84, 100, 42, C.teal); disc(c, 154, 62, 24, C.mustard); c.fillStyle = C.ink; c.fillRect(34, 170, 90, 6); });
		put("mat", 340, 220, () => { round(c, 0, 0, 340, 220, 0, "#8a5a44"); c.strokeStyle = "#e9c79a"; c.lineWidth = 8; c.strokeRect(16, 16, 308, 188); c.fillStyle = "#fbe9cd"; c.font = font(56); c.fillText("Xin chào!", 170, 96); disc(c, 138, 160, 9, C.coral); disc(c, 170, 160, 9, C.mustard); disc(c, 202, 160, 9, C.leaf); });
		put("meeting", 420, 90, () => { c.fillStyle = C.plum; c.fillRect(0, 0, 420, 90); c.fillStyle = "#fff6e9"; c.font = font(54); c.fillText("Phòng họp", 210, 48); });
		put("office", 520, 130, () => {
			c.fillStyle = C.clay; c.fillRect(0, 0, 520, 130); c.fillStyle = "#fff6e9"; c.font = font(60); c.fillText("Claude Office", 296, 68);
			c.save(); c.translate(62, 65); for (let i = 0; i < 10; i++) { c.rotate(Math.PI / 5); round(c, -5, 9, 10, 31, 5, "#fff6e9"); } c.restore();
		});
		put("calendar", 180, 200, () => {
			c.fillStyle = "#fffaf0"; c.fillRect(0, 0, 180, 200); c.fillStyle = C.bad; c.fillRect(0, 0, 180, 50); c.fillStyle = "#fff"; c.font = font(28); c.fillText("Lịch nghỉ", 90, 27);
			for (let i = 0; i < 28; i++) round(c, 13 + (i % 7) * 23, 64 + Math.floor(i / 7) * 31, 17, 21, 4, i % 7 === 6 ? "#f0a08f" : i === 17 ? C.mustard : "#e2d8c9");
		});
		put("notes", 300, 200, () => {
			c.fillStyle = "#c99a68"; c.fillRect(0, 0, 300, 200);
			const say = ["Uống nước!", "Lưu bài", "Tưới cây", "Cho mèo ăn", "Cười lên", "Ngủ sớm"], col = ["#ffe08a", "#ffb9a8", "#b9e3b0", "#a9d8ef", "#ffe08a", "#dcc5f2"];
			say.forEach((s, i) => { c.save(); c.translate(54 + (i % 3) * 96, 54 + (i > 2 ? 94 : 0)); c.rotate((i * 1.7) % 0.2 - 0.1); c.fillStyle = col[i]; c.fillRect(-40, -38, 80, 76); disc(c, 0, -31, 5, C.bad); c.fillStyle = C.ink; const w = s.split(" "); c.font = font(20); c.fillText(w[0], 0, -4); c.fillText(w.slice(1).join(" "), 0, 20); c.restore(); });
		});
	});
	return { map, uv: n => spots.get(n)! };
}

// --- Bảng viết lại được ------------------------------------------------------------------------------------------------
export interface Slate { map: THREE.CanvasTexture; draw(paint: (c: Ctx) => void): void }
export function makeSlate(w: number, h: number): Slate {
	const map = picture(w, h, () => {}), c = (map.image as HTMLCanvasElement).getContext("2d")!;
	return { map, draw(paint) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.save(); paint(c); c.restore(); map.needsUpdate = true; } };
}

export function paintStats(c: Ctx, s: { done: string; hours: string; best: string }) {
	c.fillStyle = "#3a3344"; c.fillRect(0, 0, 1024, 560);
	c.textBaseline = "middle";
	c.fillStyle = "#ffd68a"; c.font = font(84); c.fillText("Hôm nay", 56, 82);
	for (let i = 0; i < 5; i++) disc(c, 790 + i * 42, 84, 13, [C.coral, C.mustard, C.leaf, C.teal, C.rose][i]);
	([["Việc xong", s.done, C.good], ["Giờ làm", s.hours, "#8fd0ec"], ["Chăm nhất", s.best, C.coral]] as const).forEach(([k, v, col], i) => {
		const y = 214 + i * 130;
		round(c, 36, y - 56, 952, 112, 26, "#4b4358");
		round(c, 36, y - 56, 18, 112, 9, col);
		c.textAlign = "left"; c.fillStyle = "#e6dbe6"; c.font = font(50, 500); c.fillText(k, 84, y + 4);
		c.textAlign = "right"; c.fillStyle = "#fffaf0"; fit(c, v, 958, y + 4, 560, 64, 38);
	});
	c.textAlign = "left";
}

export const BOARD = { w: 1024, h: 500 };
export function paintBoard(c: Ctx, lines: { name: string; text: string; color: string }[] | null) {
	c.fillStyle = "#fffdf8"; c.fillRect(0, 0, BOARD.w, BOARD.h);
	c.textBaseline = "middle"; c.lineCap = c.lineJoin = "round";
	if (lines) {
		c.fillStyle = C.clay; c.font = font(56); c.fillText("Họp nhanh", 34, 48);
		c.fillStyle = C.mustard; c.fillRect(34, 84, 320, 7);
		const list = lines.slice(0, 12), two = list.length > 5, half = two ? Math.ceil(list.length / 2) : list.length, w = two ? 470 : 956, h = Math.min(two ? 66 : 78, 392 / Math.max(1, half));
		list.forEach((l, i) => {
			const x = 34 + (i >= half ? 494 : 0), y = 104 + (i % half) * h;
			round(c, x, y + 5, 10, h - 12, 5, l.color);
			// Ít người thì tên và việc nằm chung một dòng, chữ to hết cỡ.
			c.fillStyle = C.ink; fit(c, l.name, x + 24, y + h * (two ? 0.29 : 0.5), two ? w - 30 : 210, two ? 30 : 46, 20);
			c.fillStyle = "#5d5262"; fit(c, l.text, x + (two ? 24 : 250), y + h * (two ? 0.71 : 0.5), two ? w - 30 : w - 256, two ? 26 : 42, two ? 20 : 30, 500);
		});
		return;
	}
	// Hình vẽ nguệch ngoạc
	const pen = (col: string, w = 6) => { c.strokeStyle = col; c.lineWidth = w; };
	const line = (...p: number[]) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
	const ring = (x: number, y: number, r: number, a = 0, b = 6.4) => { c.beginPath(); c.arc(x, y, r, a, b); c.stroke(); };
	c.fillStyle = "#4b7fb8"; c.font = font(46); c.fillText("Ý tưởng tuần này", 40, 50); pen("#4b7fb8", 5); line(40, 84, 150, 80, 280, 86, 420, 80);
	pen(C.ink); line(58, 140, 58, 330, 340, 330);
	[80, 122, 100, 158].forEach((h, i) => { c.fillStyle = [C.coral, C.mustard, C.teal, C.leaf][i]; c.globalAlpha = 0.8; c.fillRect(82 + i * 62, 326 - h, 42, h); c.globalAlpha = 1; });
	pen(C.bad, 7); line(80, 262, 150, 214, 214, 230, 316, 144); line(286, 142, 318, 142, 314, 174);
	pen(C.mustard, 8); ring(478, 190, 46, 2.3, 7.1); line(458, 236, 498, 236); line(462, 252, 494, 252); for (let i = 0; i < 7; i++) { const a = -Math.PI + (i / 6) * Math.PI; line(478 + Math.cos(a) * 64, 186 + Math.sin(a) * 64, 478 + Math.cos(a) * 84, 186 + Math.sin(a) * 84); }
	pen("#8a6bb8", 6); line(590, 190, 672, 190); line(650, 170, 674, 190, 650, 210);
	pen(C.teal, 7); c.strokeRect(712, 130, 120, 84); line(772, 214, 772, 244); line(738, 246, 806, 246); pen(C.teal, 5); line(732, 156, 790, 156); line(732, 176, 812, 176); line(732, 194, 764, 194);
	pen("#8a6bb8", 6); line(772, 262, 772, 316); line(752, 298, 772, 320, 792, 298);
	pen(C.bad, 7); c.beginPath(); c.moveTo(772, 420); c.bezierCurveTo(690, 366, 726, 316, 772, 356); c.bezierCurveTo(818, 316, 854, 366, 772, 420); c.stroke();
	pen(C.leaf, 6); ring(930, 120, 40); for (const a of [0, 1.05, 2.1, 3.14, 4.2, 5.25]) line(930 + Math.cos(a) * 54, 120 + Math.sin(a) * 54, 930 + Math.cos(a) * 74, 120 + Math.sin(a) * 74); c.fillStyle = C.leaf; disc(c, 916, 112, 5, C.leaf); disc(c, 944, 112, 5, C.leaf); ring(930, 122, 18, 0.4, 2.7);
	pen("#e07b3c", 6); // mèo
	line(400, 420, 400, 340, 426, 362, 470, 362, 496, 340, 496, 420); ring(448, 420, 48, 0, Math.PI); disc(c, 430, 396, 6, "#e07b3c"); disc(c, 466, 396, 6, "#e07b3c"); ring(441, 414, 7, 0.2, 2.9); ring(455, 414, 7, 0.2, 2.9); line(366, 404, 390, 408); line(366, 424, 390, 420); line(506, 408, 530, 404); line(506, 420, 530, 424);
	c.fillStyle = C.ink; c.font = font(32, 500); c.fillText("nhớ cho mèo ăn", 560, 456);
	c.fillStyle = C.clay; c.font = font(34); c.fillText("7 + 7 = 14", 78, 392); pen(C.good, 7); line(268, 390, 284, 406, 316, 372);
	c.fillStyle = "#4b7fb8"; c.font = font(30, 500); c.fillText("Thứ sáu ăn chè", 78, 446);
	c.fillStyle = "#ffe08a"; c.fillRect(882, 250, 108, 100); c.fillStyle = "#ffb9a8"; c.fillRect(896, 368, 108, 100); c.fillStyle = C.ink; c.font = font(24); c.fillText("Làm từ", 896, 286); c.fillText("từ thôi", 896, 316); c.fillText("Giỏi", 924, 404); c.fillText("quá!", 924, 434);
}

/** Bảng tên các khu: một ảnh cho mọi khu, mỗi khu một ô. */
export function makePlates() {
	const slate = makeSlate(1024, 1024);
	slate.map.anisotropy = 8;
	return {
		map: slate.map,
		/** Trả về toạ độ ảnh của từng tên. */
		draw(names: string[]): number[][] {
			const rows = Math.max(8, Math.ceil(names.length / 2)), h = 1024 / rows, k = h / 128;
			slate.draw(c => {
				c.textAlign = "center"; c.textBaseline = "middle";
				names.forEach((n, i) => {
					c.setTransform(1, 0, 0, k, (i % 2) * 512, Math.floor(i / 2) * h);
					c.fillStyle = projectColor(n); c.fillRect(0, 0, 512, 128);
					c.fillStyle = "rgb(50 25 45 / .2)"; c.fillRect(0, 0, 512, 128); // nền sậm hơn cho chữ trắng nổi
					c.strokeStyle = "rgb(255 255 255 / .55)"; c.lineWidth = 5; c.beginPath(); c.roundRect(10, 10, 492, 108, 16); c.stroke();
					c.shadowColor = "rgb(40 20 30 / .55)"; c.shadowBlur = 5; c.shadowOffsetY = 3;
					c.fillStyle = "#ffffff";
					// Tên dài thì ngắt thành hai dòng ở chỗ gạch nối hay dấu cách gần giữa nhất.
					c.font = font(48);
					const cuts = [...n.matchAll(/[-_ .]/g)].map(m => m.index + 1).sort((a, b) => Math.abs(a - n.length / 2) - Math.abs(b - n.length / 2));
					if (c.measureText(n).width <= 464 || !cuts.length) fit(c, n, 256, 68, 464, 78, 44);
					else { fit(c, n.slice(0, cuts[0]).trim(), 256, 40, 464, 58, 38); fit(c, n.slice(cuts[0]).trim(), 256, 93, 464, 58, 38); }
					c.shadowColor = "transparent";
				});
			});
			return names.map((_, i) => [((i % 2) * 512 + 2) / 1024, 1 - (Math.floor(i / 2) * h + h - 2) / 1024, ((i % 2) * 512 + 510) / 1024, 1 - (Math.floor(i / 2) * h + 2) / 1024]);
		},
	};
}
