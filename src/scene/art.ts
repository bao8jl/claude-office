// Mọi thứ vẽ bằng ảnh, trừ màn hình máy tính: tranh, biển tên, bảng thống kê, sàn nhà, sân trong.
import * as THREE from "three";
import { dice } from "./furniture.ts";
import { picture } from "./geo.ts";
import { POND, YARD } from "../sim/layout.ts";
import { lang, t } from "../i18n.ts";
import { C, projectColor } from "./palette.ts";

export type Ctx = CanvasRenderingContext2D;
export const font = (px: number, w = 700) => `${w} ${px}px "Be Vietnam Pro", sans-serif`;
/** Viết một dòng vừa bề ngang: thu nhỏ dần tới cỡ `least`, vẫn dài thì chấm lửng. Giữ một cỡ chữ rồi thu bằng phép vẽ, vì mỗi cỡ mới trình duyệt mất vài ms. */
export function fit(c: Ctx, text: string, x: number, y: number, max: number, px: number, least: number, w = 700) {
	c.font = font(px, w);
	const k = Math.min(1, Math.max(least / px, max / c.measureText(text).width));
	if (c.measureText(text).width * k > max + 0.5) {
		while (text && c.measureText(text + "…").width * k > max) text = text.slice(0, -1);
		text = text.trimEnd() + "…";
	}
	c.save(); c.translate(x, y); c.scale(k, k); c.fillText(text, 0, 0); c.restore();
}
export function round(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
	c.fillStyle = fill;
	c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
export function disc(c: Ctx, x: number, y: number, r: number, fill: string) {
	c.fillStyle = fill;
	c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
}
/** Độ dài từng tia của bông spark: so le nhẹ như vẽ tay. */
export const RAYS = [1, 0.84, 0.95, 0.88, 1, 0.82, 0.96, 0.86, 1, 0.85, 0.94];
export function spark(c: Ctx, x: number, y: number, r: number, color: string) {
	c.save(); c.translate(x, y); c.strokeStyle = color; c.lineWidth = r * 0.2; c.lineCap = "round";
	for (const k of RAYS) { c.beginPath(); c.moveTo(0, -r * 0.12); c.lineTo(0, -r * (k - 0.1)); c.stroke(); c.rotate((Math.PI * 2) / RAYS.length); }
	c.restore();
}

// --- Ảnh dùng chung --------------------------------------------------------------------------------------------------
/** Nửa trái là quầng tròn, nửa phải là ô vuông mép mềm. */
export function blobTexture(): THREE.CanvasTexture {
	return still(picture(256, 128, c => {
		const im = c.createImageData(256, 128);
		for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
			const u = Math.abs(((x % 128) - 63.5) / 62), v = Math.abs((y - 63.5) / 62), soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
			const a = x < 128 ? soft(1 - Math.hypot(u, v)) : soft((1 - u) / 0.42) * soft((1 - v) / 0.42), k = (y * 256 + x) * 4;
			im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = a * 255;
		}
		c.putImageData(im, 0, 0);
	}));
}
/** Ảnh vẽ một lần rồi thôi: nạp lên card màn hình xong thì trả lại bộ nhớ của khung vẽ. Cỡ thật giữ ở userData. */
function still(t: THREE.CanvasTexture): THREE.CanvasTexture {
	const canvas = t.image as HTMLCanvasElement;
	t.userData = { w: canvas.width, h: canvas.height };
	t.onUpdate = () => { canvas.width = canvas.height = 0; };
	return t;
}
const tiled = (w: number, h: number, draw: (c: Ctx) => void) => { const t = still(picture(w, h, draw)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
/** Sàn gỗ sồi sáng: mười hai hàng ván so le, lặp lại mỗi sáu đơn vị. */
export function floorTexture(): THREE.CanvasTexture {
	return tiled(512, 512, c => {
		const rnd = dice(9), h = 512 / 12;
		for (let r = 0; r < 12; r++) {
			let x = -rnd() * 150;
			const first = x;
			while (x < 512) {
				let w = 130 + rnd() * 120;
				if (x + w > 512 + first - 60) w = 512 + first - x; // khớp với ván đầu hàng khi lặp
				const l = 73 + rnd() * 6, hue = 31 + rnd() * 4;
				for (const o of [0, 512]) {
					c.fillStyle = `hsl(${hue} 42% ${l}%)`; c.fillRect(x + o, r * h, w, h);
					c.fillStyle = `hsl(${hue} 40% ${l - 5}% / .5)`;
					for (let i = 0; i < 4; i++) c.fillRect(x + o + 5 + ((i * 49) % Math.max(10, w - 60)), r * h + 6 + i * 9, 30 + ((i * 27) % 45), 1);
					c.fillStyle = "hsl(28 32% 52% / .7)"; c.fillRect(x + o, r * h, 1.5, h);
				}
				x += w;
				if (x >= 512 + first - 1) break;
			}
			c.fillStyle = "hsl(28 32% 52% / .7)"; c.fillRect(0, r * h, 512, 1.5);
		}
	});
}
/** Gạch terrazzo khổ lớn cho bếp và sảnh, bốn viên lặp lại. */
export function tileTexture(): THREE.CanvasTexture {
	return tiled(256, 256, c => {
		const rnd = dice(21);
		c.fillStyle = "#e6e1d8"; c.fillRect(0, 0, 256, 256);
		for (let i = 0; i < 420; i++) {
			const x = rnd() * 256, y = rnd() * 256, r = 1 + rnd() * rnd() * 5, a = rnd() * 3;
			c.fillStyle = ["#b9b2a6", "#cf9576", "#8c9a8f", "#d8c9a8", "#f7f4ee", "#a39a90"][i % 6];
			for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.65, a, 0, 5.2); c.fill(); }
		}
		c.fillStyle = "rgb(140 130 120 / .55)";
		for (const k of [0, 128]) { c.fillRect(0, k, 256, 1.2); c.fillRect(k, 0, 1.2, 256); }
	});
}
/** Thảm dệt trơn, gần trắng để nhuộm màu dự án bằng màu đỉnh. */
export function weaveTexture(): THREE.CanvasTexture {
	return tiled(64, 64, c => {
		const rnd = dice(4);
		c.fillStyle = "#fff"; c.fillRect(0, 0, 64, 64);
		for (let y = 0; y < 64; y += 4) for (let x = 0; x < 64; x += 4) { c.fillStyle = `rgb(60 45 40 / ${0.04 + rnd() * 0.14})`; c.fillRect(x, y, (x + y) % 8 ? 4 : 2, (x + y) % 8 ? 2 : 4); }
	});
}
/** Nền sân trong, đúng 9 x 6,4 đơn vị: tấm bê tông khổ lớn, mạch cỏ, dải sỏi quanh hồ. */
export function yardTexture(): THREE.CanvasTexture {
	const K = 71, t = still(picture(YARD.w * K, Math.round(YARD.d * K), c => {
		const rnd = dice(31);
		c.scale(K, K);
		c.fillStyle = "#7d9660"; c.fillRect(0, 0, YARD.w, YARD.d);
		for (let i = 0; i < 2600; i++) { c.fillStyle = ["#8fab6c", "#6b8751", "#a0b97b"][i % 3]; c.fillRect(rnd() * YARD.w, rnd() * YARD.d, 0.025, 0.05); }
		const SX = 1.125, SY = 1.28 / 2;
		for (let j = 0; j < YARD.d / SY; j++) for (let i = -1; i < YARD.w / SX; i++) {
			const x = i * SX + (j % 2) * SX * 0.5 + 0.03, y = j * SY + 0.03, l = 77 + rnd() * 5;
			round(c, x, y, SX - 0.06, SY - 0.06, 0.02, `hsl(${36 + rnd() * 8} 9% ${l}%)`);
			for (let k = 0; k < 9; k++) disc(c, x + rnd() * (SX - 0.1), y + rnd() * (SY - 0.1), 0.008 + rnd() * 0.012, "rgb(90 85 78 / .16)");
		}
		const { x, z, w, d } = POND;
		round(c, x - w / 2 - 0.24, z - d / 2 - 0.24, w + 0.48, d + 0.48, 0.04, "#76726a");
		for (let i = 0; i < 1500; i++) {
			c.fillStyle = ["#d3cec2", "#aba698", "#e6e2d6", "#94918a", "#c9b496"][i % 5];
			c.beginPath(); c.ellipse(x + (rnd() - 0.5) * (w + 0.42), z + (rnd() - 0.5) * (d + 0.42), 0.035 + rnd() * 0.02, 0.024 + rnd() * 0.015, rnd() * 3, 0, 7); c.fill();
		}
	}));
	t.anisotropy = 8;
	return t;
}

// --- Tranh, biển, thảm chùi chân ----------------------------------------------------------------------------------------
export interface Art { map: THREE.CanvasTexture; uv(name: string): number[] }
export function makeArt(): Art {
	const spots = new Map<string, number[]>();
	let x = 0, y = 0, tall = 0;
	const S = 512, map = still(picture(S, S, c => {
		/** Vẽ theo cỡ `w` x `h` cho dễ, thu nhỏ `k` lần vào tấm chung. */
		const put = (name: string, w: number, h: number, k: number, draw: () => void) => {
			const pw = Math.round(w * k), ph = Math.round(h * k);
			if (x + pw > S) { x = 0; y += tall + 4; tall = 0; }
			c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, pw, ph); c.clip(); c.scale(k, k);
			c.textAlign = "center"; c.textBaseline = "middle";
			draw();
			c.restore();
			spots.set(name, [(x + 0.5) / S, 1 - (y + ph - 0.5) / S, (x + pw - 0.5) / S, 1 - (y + 0.5) / S]);
			x += pw + 4; tall = Math.max(tall, ph);
		};
		// Biển hiệu nền sẫm: đo chữ trước rồi mới đặt, cả cụm nằm giữa lòng biển.
		put("office", 640, 152, 0.68, () => {
			c.fillStyle = C.black; c.fillRect(0, 0, 640, 152);
			c.font = font(74); const wide = c.measureText("Claude Office").width, left = (640 - wide - 112) / 2;
			spark(c, left + 44, 76, 44, C.clay); c.textAlign = "left"; c.fillStyle = "#fff3e2"; c.fillText("Claude Office", left + 112, 79);
		});
		put("clock", 256, 256, 0.5, () => {
			disc(c, 128, 128, 127, "#fbfaf6");
			for (let i = 0; i < 60; i++) { c.save(); c.translate(128, 128); c.rotate((i / 30) * Math.PI); c.fillStyle = i % 15 ? (i % 5 ? "#c9c4bb" : C.ink) : C.clay; c.fillRect(i % 5 ? -1.5 : -3, -112, i % 5 ? 3 : 6, i % 5 ? 8 : 22); c.restore(); }
		});
		put("menu", 224, 300, 0.54, () => {
			c.fillStyle = "#26282d"; c.fillRect(0, 0, 224, 300);
			spark(c, 36, 40, 17, C.clay); c.fillStyle = "#ffe6b0"; c.font = font(34); c.textAlign = "left"; c.fillText("Hôm nay", 62, 43); c.fillRect(20, 74, 184, 3);
			c.font = font(28, 500);
			["Cà phê sữa", "Bạc xỉu", "Trà đào", "Matcha", "Trà sữa"].forEach((s, i) => { c.fillStyle = "#fffaf0"; c.fillText(s, 20, 106 + i * 39); disc(c, 198, 104 + i * 39, 7, ["#8a5a3c", "#d9b38c", "#ef9f5a", "#9dbb6a", "#c99a78"][i]); });
		});
		// Áp phích thành phố: toà nhà, tàu trên cao, mặt trời
		put("city", 250, 340, 0.6, () => {
			const g = c.createLinearGradient(0, 0, 0, 250); g.addColorStop(0, "#f7b58c"); g.addColorStop(1, "#fbe9cf"); c.fillStyle = g; c.fillRect(0, 0, 250, 340);
			disc(c, 172, 104, 42, "#fff6e4");
			for (const [x, w, top, k] of [[8, 38, 150, 0], [52, 30, 96, 1], [88, 44, 168, 0], [138, 26, 60, 1], [170, 40, 140, 0], [216, 30, 112, 1]]) { c.fillStyle = k ? C.forest : "#7fa9a4"; c.fillRect(x, top, w, 260 - top); c.fillStyle = "rgb(255 243 214 / .75)"; for (let yy = top + 12; yy < 236; yy += 15) for (let xx = x + 6; xx < x + w - 5; xx += 10) if ((xx * 7 + yy * 3) % 5 < 3) c.fillRect(xx, yy, 5, 7); }
			c.fillStyle = "#e9e3d8"; c.fillRect(0, 236, 250, 9); for (const x of [26, 98, 170, 238]) c.fillRect(x - 5, 244, 10, 34);
			round(c, 34, 213, 150, 24, 9, C.clay); c.fillStyle = "#fff3e2"; for (let i = 0; i < 6; i++) c.fillRect(46 + i * 21, 218, 15, 9);
			c.fillStyle = C.leafDark; c.fillRect(0, 276, 250, 64); for (let i = 0; i < 9; i++) disc(c, i * 32, 276, 17 + (i % 3) * 5, i % 2 ? C.leaf : C.leafDark);
			c.fillStyle = "#fff3e2"; c.font = font(27); c.fillText("Sài Gòn", 125, 316);
		});
		put("calm", 200, 240, 0.58, () => {
			c.fillStyle = "#efe6d6"; c.fillRect(0, 0, 200, 240);
			disc(c, 100, 92, 58, C.clay); c.fillStyle = C.forest; c.beginPath(); c.arc(100, 92, 58, 0, Math.PI); c.fill(); disc(c, 100, 92, 24, "#efe6d6");
			c.fillStyle = C.mustard; c.fillRect(42, 160, 116, 7);
			c.fillStyle = C.ink; c.font = font(25); c.fillText("Chậm mà chắc", 100, 199);
		});
		put("mat", 340, 220, 0.55, () => { c.fillStyle = "#4a4b52"; c.fillRect(0, 0, 340, 220); c.strokeStyle = "#8a8b92"; c.lineWidth = 6; c.strokeRect(14, 14, 312, 192); c.fillStyle = "#fbeede"; c.font = font(58); c.fillText("Xin chào!", 170, 98); spark(c, 170, 162, 22, C.clay); });
		put("chess", 230, 256, 0.7, () => {
			c.fillStyle = "#ecd2a6"; c.fillRect(0, 0, 230, 256);
			c.strokeStyle = "#5f4a3a"; c.lineWidth = 2.4;
			const X = (j: number) => 19 + j * 24, Y = (i: number) => 20 + i * 24, l = (a: number, b: number, d: number, e: number) => { c.beginPath(); c.moveTo(X(a), Y(b)); c.lineTo(X(d), Y(e)); c.stroke(); };
			for (let i = 0; i < 10; i++) l(0, i, 8, i);
			for (let j = 0; j < 9; j++) { l(j, 0, j, 4); l(j, 5, j, 9); }
			l(0, 4, 0, 5); l(8, 4, 8, 5);
			for (const i of [0, 7]) { l(3, i, 5, i + 2); l(5, i, 3, i + 2); }
			c.lineWidth = 4; c.strokeRect(X(0) - 7, Y(0) - 7, 206, 230);
		});
	}));
	return { map, uv: n => spots.get(n)! };
}

// --- Bảng viết lại được ------------------------------------------------------------------------------------------------
export interface Slate { map: THREE.CanvasTexture; draw(paint: (c: Ctx) => void): void }
/** Khung vẽ chỉ có mặt trong lúc vẽ, nạp xong thì trả bộ nhớ (xem `still`). */
export function makeSlate(w: number, h: number): Slate {
	const map = still(picture(w, h, () => {})), canvas = map.image as HTMLCanvasElement, c = canvas.getContext("2d")!;
	return { map, draw(paint) { canvas.width = w; canvas.height = h; paint(c); map.needsUpdate = true; } };
}

export const STATS = { w: 640, h: 350 };
export function paintStats(c: Ctx, s: { done: string; hours: string; best: string }) {
	c.scale(STATS.w / 1024, STATS.w / 1024);
	c.fillStyle = "#202228"; c.fillRect(0, 0, 1024, 560);
	c.textBaseline = "middle";
	spark(c, 84, 82, 40, C.clay);
	c.fillStyle = "#fff3e2"; c.font = font(80); c.fillText(t`Hôm nay`, 150, 86);
	([[t`Việc xong`, s.done, C.good], [t`Giờ làm`, s.hours, "#8fd0ec"], [t`Chăm nhất`, s.best, C.coral]] as const).forEach(([k, v, col], i) => {
		const y = 214 + i * 130;
		round(c, 36, y - 56, 952, 112, 20, "#2f323a");
		round(c, 36, y - 56, 14, 112, 7, col);
		c.textAlign = "left"; c.fillStyle = "#c9ccd3"; c.font = font(50, 500); c.fillText(k, 84, y + 4);
		c.textAlign = "right"; c.fillStyle = "#fffaf0"; fit(c, v, 958, y + 4, 560, 64, 38);
	});
}

/** Lịch treo tường: tờ của đúng ngày `d`, chủ nhật in đỏ. */
export const PAGE = { w: 128, h: 170 };
export function paintDay(c: Ctx, d: Date) {
	const sun = d.getDay() === 0, english = (part: "month" | "weekday") => lang === "en" ? d.toLocaleDateString("en", { [part]: "long" }) : null;
	c.scale(0.5, 0.5);
	c.fillStyle = "#fbfaf6"; c.fillRect(0, 0, 256, 340); c.fillStyle = C.clay; c.fillRect(0, 0, 256, 82);
	c.textAlign = "center"; c.textBaseline = "middle";
	c.fillStyle = "#fff3e2"; c.font = font(42); c.fillText(english("month") ?? `Tháng ${d.getMonth() + 1}`, 128, 32); c.font = font(24, 500); c.fillText(String(d.getFullYear()), 128, 65);
	c.fillStyle = sun ? C.bad : C.ink; c.font = font(158); c.fillText(String(d.getDate()), 128, 188);
	c.font = font(44); c.fillText(english("weekday") ?? ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"][d.getDay()], 128, 302);
}

/** Bảng tên các khu: một ảnh cho mọi khu, mỗi khu một ô. */
export function makePlates() {
	const slate = makeSlate(1024, 512);
	slate.map.anisotropy = 8;
	let last = "", uv: number[][] = [];
	return {
		map: slate.map,
		/** Trả về toạ độ ảnh của từng tên. */
		draw(names: string[]): number[][] {
			if (last === (last = names.join("\n"))) return uv; // vẫn những tên đó thì khỏi vẽ và nạp lại ảnh
			const rows = Math.max(4, Math.ceil(names.length / 2)), h = 512 / rows, k = h / 128;
			slate.draw(c => {
				c.textAlign = "center"; c.textBaseline = "middle";
				names.forEach((n, i) => {
					c.setTransform(1, 0, 0, k, (i % 2) * 512, Math.floor(i / 2) * h);
					c.fillStyle = projectColor(n); c.fillRect(0, 0, 512, 128);
					c.fillStyle = "rgb(50 25 45 / .2)"; c.fillRect(0, 0, 512, 128); // nền sậm hơn cho chữ trắng nổi
					c.fillStyle = "#ffffff";
					// Tên dài thì ngắt thành hai dòng ở chỗ gạch nối hay dấu cách gần giữa nhất.
					c.font = font(48);
					const cuts = [...n.matchAll(/[-_ .]/g)].map(m => m.index + 1).sort((a, b) => Math.abs(a - n.length / 2) - Math.abs(b - n.length / 2));
					if (c.measureText(n).width <= 464 || !cuts.length) fit(c, n, 256, 68, 464, 78, 44);
					else { fit(c, n.slice(0, cuts[0]).trim(), 256, 41, 464, 48, 32); fit(c, n.slice(cuts[0]).trim(), 256, 92, 464, 48, 32); }
				});
			});
			return uv = names.map((_, i) => [((i % 2) * 512 + 2) / 1024, 1 - (Math.floor(i / 2) * h + h - 2) / 512, ((i % 2) * 512 + 510) / 1024, 1 - (Math.floor(i / 2) * h + 2) / 512]);
		},
	};
}
