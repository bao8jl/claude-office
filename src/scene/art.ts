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
/** Bốn viên gạch bông lặp lại: bông spark giữa viên, cánh sen ở góc, ghép bốn viên thành hoa tròn. */
export function tileTexture(): THREE.CanvasTexture {
	const t = picture(512, 512, c => {
		for (let i = 0; i < 4; i++) {
			c.save(); c.translate((i % 2) * 256, (i >> 1) * 256); c.beginPath(); c.rect(0, 0, 256, 256); c.clip();
			c.fillStyle = C.paper; c.fillRect(0, 0, 256, 256);
			for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]]) { disc(c, x, y, 104, C.teal); disc(c, x, y, 82, C.paper); disc(c, x, y, 66, C.indigo); disc(c, x, y, 30, C.mustard); }
			for (let k = 0; k < 4; k++) { c.save(); c.translate(128, 128); c.rotate((k * Math.PI) / 2); c.fillStyle = C.teal; c.beginPath(); c.moveTo(0, -128); c.quadraticCurveTo(24, -104, 0, -80); c.quadraticCurveTo(-24, -104, 0, -128); c.fill(); c.restore(); }
			spark(c, 128, 128, 68, C.clay);
			c.strokeStyle = "rgb(110 80 60 / .45)"; c.lineWidth = 4; c.strokeRect(0, 0, 256, 256);
			c.restore();
		}
	});
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.anisotropy = 8;
	return t;
}
/** Nan cói đan, gần trắng để nhuộm màu dự án bằng màu đỉnh. */
export function weaveTexture(): THREE.CanvasTexture {
	const t = picture(128, 128, c => {
		c.fillStyle = "#fff"; c.fillRect(0, 0, 128, 128);
		const rnd = dice(4);
		for (let y = 0; y < 128; y += 8) { c.fillStyle = `rgb(120 80 40 / ${0.04 + rnd() * 0.12})`; c.fillRect(0, y, 128, 8); c.fillStyle = "rgb(110 70 40 / .3)"; c.fillRect(0, y, 128, 1.5); for (let x = (y / 8) % 2 ? 0 : 16; x < 128; x += 32) c.fillRect(x, y, 2.5, 8); }
	});
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.anisotropy = 8;
	return t;
}
/** Phố nhà mái ngói sau cửa sổ. Kênh đỏ: khối nhà, lục: ô cửa sáng đèn, lam: sao. Nửa dưới ảnh là mây. */
export function skyline(): THREE.CanvasTexture {
	const t = picture(1024, 512, c => {
		const rnd = dice(17);
		c.fillStyle = "#000"; c.fillRect(0, 0, 1024, 512);
		for (let i = 0; i < 150; i++) disc(c, rnd() * 1024, rnd() * 170, rnd() < 0.15 ? 2.6 : 1.5, `rgb(0 0 ${120 + rnd() * 135})`);
		for (const [red, base, vary, wide] of [[110, 58, 44, 60], [255, 26, 42, 74]]) for (let x = 0; x < 1024; x += wide * 0.9) {
			const h = base + rnd() * vary, w = Math.min(1024 - x, wide * (0.7 + rnd() * 0.5)), y = 256 - h;
			c.fillStyle = `rgb(${red} 0 0)`; c.fillRect(x, y, w, h);
			c.beginPath(); c.moveTo(x - 4, y + 1); c.lineTo(x + w * 0.2, y - 15); c.lineTo(x + w * 0.8, y - 15); c.lineTo(x + w + 4, y + 1); c.fill(); // mái ngói dốc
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
		put("clock", 256, 256, () => {
			disc(c, 128, 128, 128, C.woodDark); disc(c, 128, 128, 112, "#fffaf0");
			c.fillStyle = C.ink; c.font = font(34);
			for (let i = 1; i <= 12; i++) { const a = (i / 6) * Math.PI; c.fillText(String(i), 128 + Math.sin(a) * 85, 130 - Math.cos(a) * 85); }
			for (let i = 0; i < 60; i++) { c.save(); c.translate(128, 128); c.rotate((i / 30) * Math.PI); c.fillStyle = i % 5 ? "#c9b8a5" : C.clay; c.fillRect(-1.5, -110, i % 5 ? 2 : 5, i % 5 ? 5 : 9); c.restore(); }
		});
		const path = (fill: string | null, line: string | null, w: number, d: string) => { const p = new Path2D(d); if (fill) { c.fillStyle = fill; c.fill(p); } if (line) { c.strokeStyle = line; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.stroke(p); } };
		const sheet = (w: number, h: number, edge: string) => { c.fillStyle = C.paper; c.fillRect(0, 0, w, h); c.strokeStyle = edge; c.lineWidth = 6; c.strokeRect(11, 11, w - 22, h - 22); };
		// Cá chép ngậm bông spark, vẽ theo lối nét đậm màu phẳng của tranh dân gian.
		put("carp", 288, 400, () => {
			sheet(288, 400, C.red);
			const P = [[92, 122], [262, 82], [262, 262], [150, 292]], at = (t: number) => { const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map(j => P.reduce((s, p, i) => s + p[j] * k[i], 0)); };
			const side = (t: number, s: number) => { const [x, y] = at(t), [p, q] = at(t + 0.01), l = Math.hypot(p - x, q - y), w = s * (10 + 42 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) ** 0.8); return [x - ((q - y) / l) * w, y + ((p - x) / l) * w]; };
			const T = Array.from({ length: 21 }, (_, i) => i / 20), body = () => { c.beginPath(); T.forEach(t => c.lineTo(...(side(t, 1) as [number, number]))); [...T].reverse().forEach(t => c.lineTo(...(side(t, -1) as [number, number]))); c.quadraticCurveTo(66, 104, ...(side(0, 1) as [number, number])); c.closePath(); };
			for (const [x, y, r] of [[46, 348, 40], [118, 356, 46], [196, 352, 42], [258, 346, 36]]) for (const [k, col] of [[1, C.indigo], [0.74, "#8fc7e0"], [0.48, C.paper], [0.24, C.indigo]] as [number, string][]) disc(c, x, y + 14, r * k, col);
			c.fillStyle = C.indigo; c.fillRect(14, 372, 260, 14);
			path(C.red, C.ink, 5, "M160 288C120 262 78 258 50 232C52 268 66 290 92 300C66 306 48 322 44 346C84 340 128 326 160 296Z"); // đuôi
			path(C.mustard, C.ink, 5, "M176 74C196 40 236 42 262 70C262 98 254 118 246 132Z"); path(C.mustard, C.ink, 5, "M150 172C132 190 124 212 130 236C150 230 166 214 176 196Z"); // vây
			body(); c.fillStyle = C.coral; c.fill();
			c.save(); body(); c.clip(); // vảy
			for (let t = 0.98; t > 0.2; t -= 0.075) for (let k = -3; k <= 3; k++) { const [x, y] = at(t), [p, q] = side(t, 1), r = 14; disc(c, x + ((p - x) * (k + (Math.round(t / 0.075) % 2) / 2)) / 3, y + ((q - y) * (k + (Math.round(t / 0.075) % 2) / 2)) / 3, r, C.red); c.strokeStyle = C.paper; c.lineWidth = 3; c.stroke(); }
			c.restore();
			body(); c.strokeStyle = C.ink; c.lineWidth = 5; c.lineJoin = "round"; c.stroke();
			path(C.mustard, C.ink, 5, "M126 76C150 88 160 128 138 160C116 164 90 156 76 138C66 120 74 98 96 84C106 78 116 76 126 76Z"); // đầu
			disc(c, 108, 110, 13, "#fff"); disc(c, 106, 111, 7, C.ink); path(null, C.ink, 4, "M74 134C60 138 52 150 54 164M82 146C72 154 70 166 76 176");
			spark(c, 52, 104, 32, C.clay);
			for (const [x, y] of [[230, 316], [36, 214]]) { disc(c, x, y, 6, C.teal); disc(c, x + 14, y - 12, 4, C.teal); }
		});
		put("menu", 224, 300, () => {
			c.fillStyle = "#35423d"; c.fillRect(0, 0, 224, 300);
			c.fillStyle = "#ffe6b0"; c.font = font(34); c.fillText("Hôm nay có", 112, 42); c.fillRect(30, 68, 164, 3);
			c.fillStyle = "#fffaf0"; c.font = font(29, 500);
			["Cà phê sữa", "Trà đào", "Bánh mì", "Chè đậu"].forEach((s, i) => c.fillText(s, 112, 102 + i * 41));
			c.strokeStyle = "#f2a285"; c.lineWidth = 4; c.beginPath(); c.arc(112, 262, 15, 0, Math.PI); c.closePath(); c.stroke(); c.beginPath(); c.arc(131, 268, 6, -1.5, 1.5); c.stroke();
		});
		put("cat", 200, 240, () => {
			sheet(200, 240, C.teal);
			path(null, C.ink, 25, "M138 196C184 196 180 140 158 118"); path(null, C.mustard, 16, "M138 196C184 196 180 140 158 118"); // đuôi
			path(C.mustard, C.ink, 5, "M56 212C44 160 66 120 100 120C134 120 156 160 144 212Z"); path(C.paper, null, 0, "M80 209C76 170 84 142 100 142C116 142 124 170 120 209Z");
			path(C.mustard, C.ink, 5, "M50 88L46 34L78 52C92 46 108 46 122 52L154 34L150 88C152 122 128 138 100 138C72 138 48 122 50 88Z");
			path(null, C.red, 6, "M100 52V68M84 55L87 69M116 55L113 69M58 160L70 164M56 178L69 180M142 160L130 164M144 178L131 180");
			for (const x of [78, 122]) { disc(c, x, 90, 14, "#fff"); disc(c, x, 91, 8, C.ink); disc(c, x + 3, 88, 3, "#fff"); }
			path(C.red, C.ink, 3, "M93 104H107L100 112Z"); path(null, C.ink, 4, "M100 112C98 122 88 122 85 116M100 112C102 122 112 122 115 116M56 104L30 99M56 112L32 116M144 104L170 99M144 112L168 116");
			path(C.red, C.ink, 4, "M66 131C84 146 116 146 134 131L130 146C112 156 88 156 70 146Z"); disc(c, 100, 153, 9, C.mustard); path(null, C.ink, 3, "M91 153A9 9 0 1 0 109 153A9 9 0 1 0 91 153");
			path(null, C.ink, 5, "M34 214H166");
		});
		put("rooster", 220, 290, () => {
			sheet(220, 290, C.red);
			for (const [d, col] of [["M136 168C196 168 202 96 164 60C184 104 160 132 128 136Z", C.indigo], ["M130 160C172 146 176 90 136 54C152 96 138 124 116 134Z", C.red], ["M124 150C146 132 142 92 112 74C124 104 116 124 106 136Z", C.teal]]) path(col, C.ink, 5, d); // lông đuôi
			path(null, C.ink, 7, "M94 222V252M94 252L78 260M94 252L108 260M116 220V252M116 252L102 260M116 252L132 260"); path(null, C.mustard, 3, "M94 222V250M116 220V250");
			path(C.mustard, C.ink, 5, "M56 104C50 150 58 214 106 224C150 224 162 180 134 150C112 152 96 134 92 102Z");
			path(C.red, C.ink, 5, "M84 162C98 150 128 158 134 184C116 204 92 198 84 162Z"); path(null, C.paper, 4, "M96 170C106 168 116 174 120 184M94 180C102 180 108 186 110 192");
			path(C.red, C.ink, 5, "M58 72C48 54 58 46 66 54C68 40 80 40 82 54C92 46 100 56 92 74Z"); // mào
			path(C.coral, C.ink, 5, "M52 92C50 70 96 66 96 92C98 112 88 124 76 124C62 124 52 112 52 92Z"); path(C.mustard, C.ink, 4, "M54 86L32 96L54 104Z"); path(C.red, C.ink, 4, "M56 106C48 122 58 132 66 122C68 116 66 108 62 106Z");
			disc(c, 72, 90, 9, "#fff"); disc(c, 71, 91, 5, C.ink);
			path(null, C.ink, 5, "M36 262H184"); path(null, C.leafDark, 6, "M160 260C160 240 170 230 180 226M160 256C154 242 148 238 142 238");
			spark(c, 44, 40, 18, C.clay);
		});
		put("street", 250, 340, () => {
			const g = c.createLinearGradient(0, 0, 0, 220); g.addColorStop(0, C.coral); g.addColorStop(1, C.paper); c.fillStyle = g; c.fillRect(0, 0, 250, 340);
			disc(c, 188, 52, 24, C.cream);
			for (const [x, w, y, wall, two] of [[-6, 88, 122, C.ochre, 1], [78, 94, 96, C.cream, 1], [168, 90, 134, C.mustard, 0]] as [number, number, number, string, number][]) {
				c.fillStyle = wall; c.fillRect(x, y, w, 246 - y);
				path(C.tile, C.ink, 4, `M${x - 6} ${y + 6}L${x + 12} ${y - 24}H${x + w - 12}L${x + w + 6} ${y + 6}Z`);
				if (two) { for (const k of [0.27, 0.73]) { round(c, x + w * k - 13, y + 20, 26, 34, 2, C.teal); c.fillStyle = C.ink; c.fillRect(x + w * k - 1.5, y + 20, 3, 34); } path(C.tile, C.ink, 4, `M${x - 4} ${y + 76}L${x + 5} ${y + 62}H${x + w - 5}L${x + w + 4} ${y + 76}Z`); }
				round(c, x + w / 2 - 25, 246 - (two ? 66 : 74), 50, 74, 2, C.woodDark); c.fillStyle = "#ffd98a"; c.fillRect(x + w / 2 - 18, 246 - 58, 15, 58); c.fillRect(x + w / 2 + 3, 246 - 58, 15, 58);
			}
			path(null, C.ink, 2.5, "M0 150Q62 184 125 150T250 150");
			[C.red, C.mustard, C.teal, C.rose, C.plum, C.red].forEach((col, i) => { const x = 20 + i * 42, y = 168 + (i % 3 === 1 ? 2 : -4); c.fillStyle = col; c.beginPath(); c.ellipse(x, y, 11, 9, 0, 0, 7); c.fill(); c.fillRect(x - 1.5, y + 8, 3, 9); });
			c.fillStyle = C.teal; c.fillRect(0, 246, 250, 94); c.fillStyle = "#8fc3bd"; for (let i = 0; i < 9; i++) c.fillRect((i * 67) % 210, 256 + i * 9, 34 + ((i * 23) % 30), 3);
			c.fillStyle = C.cream; c.fillRect(0, 240, 250, 8);
			path(C.woodDark, C.ink, 4, "M52 288C84 306 146 306 182 286L166 316H72Z"); path(C.bamboo, C.ink, 4, "M88 294C90 266 142 266 146 294Z");
			path(C.bamboo, C.ink, 3, "M160 268L172 254L184 268Z"); path(C.indigo, C.ink, 3, "M164 270H180L182 292H162Z");
		});
		put("mat", 340, 220, () => { round(c, 0, 0, 340, 220, 0, "#8a5a44"); c.strokeStyle = "#e9c79a"; c.lineWidth = 8; c.strokeRect(16, 16, 308, 188); c.fillStyle = "#fbe9cd"; c.font = font(56); c.fillText("Xin chào!", 170, 96); disc(c, 138, 160, 9, C.coral); disc(c, 170, 160, 9, C.mustard); disc(c, 202, 160, 9, C.leaf); });
		// Biển gỗ sơn: đo chữ trước rồi mới chia chỗ, cả cụm nằm giữa lòng biển.
		const board = (w: number, h: number, text: string, px: number, back: string, icon: number) => {
			c.fillStyle = back; c.fillRect(0, 0, w, h);
			c.strokeStyle = C.mustard; c.lineWidth = 5; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 14); c.stroke();
			c.lineWidth = 2; c.beginPath(); c.roundRect(20, 20, w - 40, h - 40, 9); c.stroke();
			const gap = icon ? icon * 0.5 : 0, room = w - 88 - icon * 2 - gap;
			c.font = font(px); const wide = Math.min(room, c.measureText(text).width), left = (w - (icon * 2 + gap + wide)) / 2;
			if (icon) { disc(c, left + icon, h / 2, icon, C.cream); spark(c, left + icon, h / 2, icon * 0.78, C.clay); }
			c.textAlign = "left"; c.fillStyle = "#ffe9bd"; fit(c, text, left + icon * 2 + gap, h / 2 + px * 0.04, room, px, 20);
		};
		for (const [name, text] of [["verse0", "Mã chạy tốt trăm việc suôn sẻ"], ["verse1", "Lỗi bay xa bốn mùa an nhàn"]]) put(name, 84, 400, () => {
			c.fillStyle = C.red; c.fillRect(0, 0, 84, 400); c.strokeStyle = C.mustard; c.lineWidth = 3; c.strokeRect(6, 6, 72, 388);
			spark(c, 42, 30, 15, C.mustard); c.fillStyle = "#ffe08a"; c.font = font(100); const words = text.split(" "), px = Math.min(30, 6500 / Math.max(...words.map(w => c.measureText(w).width))); c.font = font(px); words.forEach((w, i) => c.fillText(w, 42, 76 + i * 49));
		});
		put("meeting", 352, 90, () => board(352, 90, "Phòng họp", 45, C.woodDark, 0));
		put("office", 656, 156, () => board(656, 156, "Claude Office", 74, C.red, 49));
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
export function paintBoard(c: Ctx) {
	c.fillStyle = "#fffdf8"; c.fillRect(0, 0, BOARD.w, BOARD.h);
	c.textBaseline = "middle"; c.lineCap = c.lineJoin = "round";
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

/** Lịch bloc: tờ của đúng ngày `d`, chủ nhật in đỏ. */
export const PAGE = { w: 256, h: 340 };
export function paintDay(c: Ctx, d: Date) {
	const sun = d.getDay() === 0;
	c.fillStyle = C.cream; c.fillRect(0, 0, PAGE.w, PAGE.h); c.fillStyle = C.red; c.fillRect(0, 0, PAGE.w, 82);
	c.textAlign = "center"; c.textBaseline = "middle";
	c.fillStyle = "#ffe9bd"; c.font = font(42); c.fillText(`Tháng ${d.getMonth() + 1}`, 128, 32); c.font = font(24, 500); c.fillText(String(d.getFullYear()), 128, 65);
	c.fillStyle = sun ? C.red : C.ink; c.font = font(158); c.fillText(String(d.getDate()), 128, 188);
	c.fillStyle = sun ? C.red : C.leafDark; c.font = font(44); c.fillText(["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"][d.getDay()], 128, 302);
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
					else { fit(c, n.slice(0, cuts[0]).trim(), 256, 41, 464, 48, 32); fit(c, n.slice(cuts[0]).trim(), 256, 92, 464, 48, 32); }
					c.shadowColor = "transparent";
				});
			});
			return names.map((_, i) => [((i % 2) * 512 + 2) / 1024, 1 - (Math.floor(i / 2) * h + h - 2) / 1024, ((i % 2) * 512 + 510) / 1024, 1 - (Math.floor(i / 2) * h + 2) / 1024]);
		},
	};
}
