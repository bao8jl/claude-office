// Màn hình máy tính: nội dung chạy bằng shader, không nạp lại ảnh.
import * as THREE from "three";
import type { ScreenKind } from "../contract.ts";
import { COLS, deskPos } from "../sim/layout.ts";
import { disc, round } from "./art.ts";
import { dice, MONITOR, ROUND } from "./furniture.ts";
import { picture } from "./geo.ts";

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
