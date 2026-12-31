// Bảng tên và bong bóng trên đầu: vẽ lên canvas gấp đôi cỡ rồi dán vào sprite nên chữ luôn nét.
import * as THREE from "three";
import type { Bubble, LabelView } from "../contract.ts";
import { picture } from "./geo.ts";
import { C } from "./palette.ts";
import type { Tag } from "./spread.ts";

const FONT = '"Be Vietnam Pro", "Segoe UI", sans-serif', NAME = `700 12.5px ${FONT}`, TEXT = `500 11.5px ${FONT}`;
/** Lề trong ảnh chừa cho bóng đổ và viền chọn (điểm ảnh). */
const EDGE = 5, WIDEST = 176;
/** Nhãn thực tập sinh so với nhãn nhân viên. */
const SMALL = 0.84;
/** Nhìn từ quá xa thì bảng nhỏ dần thay vì phủ kín phòng; bong bóng thì vẫn giữ to hơn cho dễ thấy. */
const FAR_NAME = 0.036, FAR_BUBBLE = 0.06;

type Ctx = CanvasRenderingContext2D;
interface Skin { material: THREE.SpriteMaterial; w: number; h: number }

function skin(w: number, h: number, draw: (c: Ctx) => void): Skin {
	const map = picture(w * 2, h * 2, c => { c.scale(2, 2); draw(c); });
	// Màu nhân sẵn độ trong để mép ảnh thu nhỏ không viền đen.
	map.premultiplyAlpha = true;
	// Card màn hình đã giữ ảnh rồi thì trả lại bộ nhớ của tấm canvas.
	map.onUpdate = () => { map.image.width = map.image.height = 0; };
	const material = new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
	return { material, w, h };
}

function shadowed(c: Ctx, fill: string, path: () => void) {
	c.save();
	c.shadowColor = "rgba(40,28,44,.34)"; c.shadowBlur = 6; c.shadowOffsetY = 2; // bóng tính theo điểm ảnh thật, không theo scale
	c.fillStyle = fill;
	c.beginPath(); path(); c.fill();
	c.restore();
}

const ruler = document.createElement("canvas").getContext("2d")!;
function cut(s: string, w: number): string {
	if (ruler.measureText(s).width <= w) return s;
	const letters = [...s];
	while (letters.length && ruler.measureText(letters.join("").trimEnd() + "…").width > w) letters.pop();
	return letters.join("").trimEnd() + "…";
}
function wrap(s: string): string[] {
	const words = s.split(/\s+/).filter(Boolean);
	let first = words.shift() ?? "";
	while (words.length && ruler.measureText(`${first} ${words[0]}`).width <= WIDEST) first += " " + words.shift();
	return [first, words.join(" ")].filter(Boolean).map(l => cut(l, WIDEST));
}

/** `k` thu nhỏ cả bảng, cho thực tập sinh. */
function plate(name: string, color: string, text: string, selected: boolean, k: number): Skin {
	ruler.font = NAME;
	const title = cut(name, WIDEST - 13), titleW = ruler.measureText(title).width + 13;
	ruler.font = TEXT;
	const lines = text.split("\n").flatMap(wrap), inner = Math.max(titleW, ...lines.map(l => ruler.measureText(l).width));
	const w = Math.ceil(inner + 18), h = 22 + (lines.length ? lines.length * 15 + 3 : 0);
	return skin(Math.ceil(w * k) + EDGE * 2, Math.ceil(h * k) + EDGE * 2, c => {
		c.translate(EDGE, EDGE); c.scale(k, k);
		const body = () => c.roundRect(0, 0, w, h, 11);
		shadowed(c, C.cream, body);
		c.beginPath(); body();
		c.lineWidth = selected ? 2.5 : 1;
		c.strokeStyle = selected ? C.clay : "rgba(58,47,61,.2)";
		c.stroke();
		const x = (w - titleW) / 2;
		c.fillStyle = color;
		c.beginPath(); c.arc(x + 4, 11, 4, 0, 7); c.fill();
		c.fillStyle = C.ink; c.font = NAME;
		c.fillText(title, x + 13, 15.5);
		c.fillStyle = C.plum; c.font = TEXT; c.textAlign = "center";
		lines.forEach((l, i) => c.fillText(l, w / 2, 32 + i * 15));
	});
}

/** Khung lời nói 34x26 có đuôi, góc trên trái ở (5, 4). */
const speech = (c: Ctx) => shadowed(c, C.cream, () => {
	c.roundRect(5, 4, 34, 25, 11);
	c.moveTo(27, 27); c.lineTo(22, 34); c.lineTo(17, 27); // cùng chiều với khung, ngược chiều là thủng lỗ
});
function glyph(c: Ctx, s: string, x: number, y: number, size: number, color: string) {
	c.font = `700 ${size}px ${FONT}`; c.textAlign = "center"; c.fillStyle = color;
	c.fillText(s, x, y);
}
function stroke(c: Ctx, color: string, width: number, points: number[][]) {
	c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = "round";
	c.beginPath();
	for (const [x, y, x2, y2] of points) { c.moveTo(x, y); c.lineTo(x2, y2); }
	c.stroke();
}
/** Mỗi kiểu: cỡ, số hình, thời gian một vòng (giây), cách vẽ; `k` chạy 0..1 trong một vòng. */
const BUBBLES: Record<Exclude<Bubble, "none">, { w: number; h: number; frames: number; period: number; draw(c: Ctx, k: number): void }> = {
	dots: { w: 44, h: 38, frames: 12, period: 1.1, draw(c, k) {
		speech(c);
		for (let i = 0; i < 3; i++) {
			const up = Math.max(0, Math.sin((k - i * 0.16) * Math.PI * 2));
			c.globalAlpha = 0.5 + up * 0.5; c.fillStyle = C.plum;
			c.beginPath(); c.arc(14 + i * 8, 17.5 - up * 3.5, 2.7, 0, 7); c.fill();
		}
	} },
	wait: { w: 84, h: 78, frames: 16, period: 1.1, draw(c, k) {
		c.globalAlpha = 1 - k ** 2;
		c.strokeStyle = C.alert; c.lineWidth = 6 - k * 4;
		c.beginPath(); c.arc(42, 38, 22 + k * 16, 0, 7); c.stroke();
		c.globalAlpha = 1;
		const drop = (r: number) => () => { c.arc(42, 38, r, Math.PI * 0.68, Math.PI * 2.32); c.lineTo(42, 38 + r * 1.5); c.closePath(); };
		shadowed(c, C.white, drop(24));
		c.fillStyle = C.alert; c.beginPath(); drop(20.5)(); c.fill();
		c.fillStyle = C.white;
		c.beginPath(); c.moveTo(37.4, 25.5); c.quadraticCurveTo(42, 21.5, 46.6, 25.5); c.lineTo(44.4, 41); c.quadraticCurveTo(42, 43, 39.6, 41); c.closePath(); c.fill();
		c.beginPath(); c.arc(42, 48.6, 3.4, 0, 7); c.fill();
	} },
	unknown: { w: 44, h: 38, frames: 1, period: 1, draw(c) { speech(c); glyph(c, "?", 22, 23.5, 19, C.plum); } },
	sleep: { w: 56, h: 60, frames: 20, period: 2.8, draw(c, k) {
		for (let i = 0; i < 3; i++) {
			// Nhỏ lại ở hai đầu thay vì mờ đi, vì mờ trên nền tối trông bẩn.
			const p = (k + i / 3) % 1, size = (11 + p * 11) * Math.min(1, p * 6, (1 - p) * 5);
			if (size < 4) continue;
			c.font = `700 ${size}px ${FONT}`; c.lineJoin = "round"; c.lineWidth = Math.min(4, size / 3); c.strokeStyle = C.cream;
			const x = 14 + p * 28 + Math.sin(p * 7) * 2.5, y = 56 - p * 38;
			c.textAlign = "center"; c.strokeText("z", x, y);
			glyph(c, "z", x, y, size, "#6f64b5");
		}
	} },
	error: { w: 44, h: 38, frames: 1, period: 1, draw(c) { speech(c); stroke(c, C.bad, 4, [[17, 11.5, 27, 21.5], [27, 11.5, 17, 21.5]]); } },
	chat: { w: 44, h: 38, frames: 8, period: 2, draw(c, k) {
		speech(c);
		// Dòng lời nói dài dần ra rồi bắt đầu lại.
		const line = (y: number, w: number, p: number) => p > 0 && stroke(c, C.teal, 2.8, [[13, y, 13 + w * Math.min(1, p), y]]);
		line(12, 18, k * 4 + 0.5); line(17, 14, k * 4 - 0.5); line(22, 9, k * 4 - 1.5);
	} },
	heart: { w: 38, h: 36, frames: 1, period: 1, draw(c) {
		const heart = () => { c.moveTo(19, 30); c.bezierCurveTo(1, 19, 5, 5, 13, 5); c.bezierCurveTo(16.5, 5, 18.5, 7.5, 19, 9.5); c.bezierCurveTo(19.5, 7.5, 21.5, 5, 25, 5); c.bezierCurveTo(33, 5, 37, 19, 19, 30); };
		shadowed(c, "#ec6f82", heart);
		c.beginPath(); heart(); c.lineWidth = 2; c.strokeStyle = C.cream; c.stroke();
		c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(12.5, 11.5, 2.2, 3.2, 0.6, 0, 7); c.fill();
	} },
	done: { w: 40, h: 40, frames: 1, period: 1, draw(c) {
		shadowed(c, C.cream, () => c.arc(20, 19, 15, 0, 7));
		c.fillStyle = C.good; c.beginPath(); c.arc(20, 19, 12.6, 0, 7); c.fill();
		c.strokeStyle = C.white; c.lineWidth = 3.4; c.lineCap = c.lineJoin = "round";
		c.beginPath(); c.moveTo(14.5, 19.5); c.lineTo(18.5, 23.5); c.lineTo(26, 15); c.stroke();
	} },
};
/** Hình bong bóng dùng chung cho mọi người, vẽ khi cần lần đầu và giữ suốt đời ứng dụng. */
const drawn = new Map<string, Skin>();
function bubbleSkin(kind: Exclude<Bubble, "none">, t: number): Skin {
	const b = BUBBLES[kind], f = Math.floor((t / b.period) % 1 * b.frames), key = kind + f;
	let s = drawn.get(key);
	if (!s) drawn.set(key, s = skin(b.w, b.h, c => b.draw(c, f / b.frames)));
	return s;
}

export interface Label extends LabelView {
	/** Khung nhãn trên màn hình, để spread() tách các nhãn chồng nhau. */
	tag: Tag;
	/** Người mang nhãn đang ở điểm nào trên màn hình; gọi trước update. */
	at(x: number, y: number, scale: number): void;
}
export function makeLabel(small = false): Label {
	const sprite = new THREE.Group(), blank = new THREE.SpriteMaterial();
	const plaque = new THREE.Sprite(blank), bubble = new THREE.Sprite(blank);
	sprite.add(plaque, bubble);
	plaque.visible = bubble.visible = false;
	let own: Skin | null = null, was: Parameters<LabelView["set"]>[0] | null = null, kind: Bubble = "none", since = NaN, full = false;
	const tag: Tag = { x: 0, y: 0, w: 0, h: 0, off: 0, to: 0, low: small }, puffy = small ? 0.72 : 1;
	const free = () => { own?.material.map!.dispose(); own?.material.dispose(); own = null; };
	return {
		sprite, tag,
		at(x, y, scale) {
			const near = full ? 1 : Math.min(1, FAR_NAME / scale), far = Math.min(1, FAR_BUBBLE / scale) * puffy;
			tag.x = x; tag.y = y;
			tag.w = own ? (own.w - EDGE * 2) * near : 0;
			tag.h = own ? (own.h - EDGE * 2) * near : 0;
			if (kind === "none") return;
			// Phần nhìn thấy của bong bóng hẹp hơn ảnh; chuông chờ thì còn nảy lên.
			tag.w = Math.max(tag.w, BUBBLES[kind].w * 0.62 * far);
			tag.h += (BUBBLES[kind].h + (kind === "wait" ? 9 : 0)) * far;
		},
		set(o) {
			if (o.bubble !== kind) {
				kind = o.bubble; since = NaN;
				bubble.renderOrder = kind === "wait" ? 120 : 110;
			}
			full = !!o.text; // đang trỏ hay chọn: đọc được dù nhìn từ xa, và chữ ở ngay trên đầu
			tag.low = small && !full;
			if (was && o.name === was.name && o.color === was.color && o.text === was.text && o.selected === was.selected) return;
			was = o;
			free();
			plaque.visible = !!(o.name || o.text);
			plaque.renderOrder = o.selected || o.text ? 105 : small ? 98 : 100;
			if (!plaque.visible) return;
			own = plate(o.name, o.color, o.text, o.selected, small && !o.text ? SMALL : 1);
			plaque.material = own.material;
		},
		update(t, scale) {
			const near = full ? scale : Math.min(scale, FAR_NAME), far = Math.min(scale, FAR_BUBBLE) * puffy, up = tag.off * scale / far;
			if (own) {
				plaque.scale.set(own.w * near, own.h * near, 1);
				plaque.center.set(0.5, EDGE / own.h - (tag.off * scale) / (own.h * near));
			}
			bubble.visible = kind !== "none";
			if (kind === "none") return;
			if (Number.isNaN(since)) since = t;
			const age = t - since, s = bubbleSkin(kind, age);
			let size = 1, lift = 0, side = 0;
			if (kind === "wait") {
				// Nảy như quả bóng, chạm xuống thì phình nhẹ.
				const b = Math.abs(Math.sin(age * 2.856));
				lift = b * 9; size = 1.1 - b * 0.1;
			} else if (kind === "heart") size = 1 + Math.max(0, Math.sin(age * 7)) * 0.16;
			else if (kind === "error") side = Math.sin(age * 34) * 2.5 * Math.max(0, 1 - (age % 2.4) / 0.45);
			else if (kind !== "sleep") lift = 1 + Math.sin(age * 2.6);
			// Hiện ra thì bung nhẹ quá cỡ rồi về đúng cỡ.
			const p = Math.min(1, age / 0.28) - 1;
			size *= Math.max(0.01, 1 + 2.7 * p ** 3 + 1.7 * p ** 2);
			const w = s.w * size, h = s.h * size, below = (own ? own.h - EDGE * 2 : 0) * near / far;
			bubble.material = s.material;
			bubble.scale.set(w * far, h * far, 1);
			bubble.center.set(0.5 - side / w, -(below + lift + up - 1) / h);
		},
		dispose() { free(); blank.dispose(); sprite.removeFromParent(); },
	};
}
