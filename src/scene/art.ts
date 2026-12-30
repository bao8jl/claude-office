// Mọi thứ vẽ bằng ảnh, trừ màn hình máy tính: tranh, biển tên, bảng trắng, bảng thống kê, sàn, trời.
import * as THREE from "three";
import { dice } from "./furniture.ts";
import { picture } from "./geo.ts";
import { C, projectColor } from "./palette.ts";

export type Ctx = CanvasRenderingContext2D;
export const font = (px: number, w = 700) => `${w} ${px}px "Be Vietnam Pro", sans-serif`;
/** Viết một dòng vừa bề ngang: nhỏ dần tới `least`, vẫn dài thì chấm lửng. */
export function fit(c: Ctx, text: string, x: number, y: number, max: number, px: number, least: number, w = 700) {
	c.font = font(px, w);
	while (px > least && c.measureText(text).width > max) c.font = font(px -= 1, w);
	if (c.measureText(text).width > max) {
		while (text && c.measureText(text + "…").width > max) text = text.slice(0, -1);
		text = text.trimEnd() + "…";
	}
	c.fillText(text, x, y);
}
export function round(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
	c.fillStyle = fill;
	c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
export function disc(c: Ctx, x: number, y: number, r: number, fill: string) {
	c.fillStyle = fill;
	c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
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
