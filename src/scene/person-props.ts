// Đồ cầm tay: dựng một lần, mọi người dùng chung. Gốc của ly tách ở giữa thân, mặt giấy và màn hình ở phía +z.
import * as THREE from "three";
import type { Drink } from "../sim/sim.ts";
import { release } from "./geo.ts";
import { C } from "./palette.ts";
import { Body } from "./person-look.ts";

const lines = (b: Body, w: number, z: number) => { for (let i = 0; i < 5; i++) b.box(i === 4 ? w * 0.5 : w, 0.012, 0.004, i ? "#b9ada3" : C.clay, { x: i === 4 ? -w * 0.25 : 0, y: 0.1 - i * 0.045, z }, 0.001); };
const torus = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 5, 12, arc);
const MAKE = {
	paper: () => { const b = new Body().box(0.28, 0.36, 0.014, "#ffffff", {}, 0).box(0.27, 0.35, 0.012, "#efe6da", { x: 0.012, y: -0.008, z: -0.008, rz: 0.03 }, 0); lines(b, 0.2, 0.008); lines(b, 0.2, -0.015); return b; },
	book: () => {
		const b = new Body();
		for (const s of [-1, 1]) b.box(0.2, 0.28, 0.016, C.teal, { x: s * 0.095, z: -0.03, ry: -s * 0.3 }, 0).box(0.185, 0.26, 0.03, "#fffaf0", { x: s * 0.093, z: -0.006, ry: -s * 0.3 }, 0).box(0.1, 0.03, 0.006, C.mustard, { x: s * 0.095, y: 0.07, z: -0.04, ry: -s * 0.3 }, 0);
		return b;
	},
	phone: () => new Body().box(0.112, 0.215, 0.022, C.dark, {}, 0.018).box(0.096, 0.19, 0.004, "#a9def2", { z: 0.011 }, 0).box(0.07, 0.03, 0.002, "#ffffff", { y: 0.05, z: 0.014 }, 0).box(0.07, 0.05, 0.002, C.coral, { y: -0.015, z: 0.014 }, 0).box(0.036, 0.036, 0.008, "#565064", { x: 0.026, y: 0.075, z: -0.012 }, 0),
	box: () => new Body().box(0.5, 0.32, 0.36, "#d2a06d", {}, 0.02).box(0.51, 0.03, 0.37, "#b98753", { y: 0.15 }, 0).box(0.42, 0.02, 0.28, "#7a5639", { y: 0.161 }, 0)
		.box(0.08, 0.3, 0.365, "#ecd2a4", {}, 0).box(0.1, 0.2, 0.05, C.teal, { x: -0.13, y: 0.22, rz: 0.15 }, 0).ball(0.09, C.leaf, { x: 0.12, y: 0.29 }).ball(0.07, C.leafDark, { x: 0.18, y: 0.24, z: 0.05 }).cyl(0.06, 0.05, 0.1, C.clay, { x: 0.13, y: 0.19 }),
	/** Hộp thức ăn cho cá. */
	tin: () => new Body().cyl(0.075, 0.06, 0.09, C.mustard, {}, 12).cyl(0.066, 0.066, 0.012, "#a5653a", { y: 0.042 }, 12).cyl(0.071, 0.065, 0.03, C.cream, { y: -0.005 }, 12),
	/** Bát hạt đặt dưới sàn, gốc ở đáy. */
	bowl: () => new Body().cyl(0.105, 0.085, 0.055, C.teal, { y: 0.0275 }, 16).cyl(0.092, 0.092, 0.012, "#a5653a", { y: 0.052 }, 14).add(torus(0.1, 0.009), C.cream, { y: 0.055, rx: Math.PI / 2 }).ball(0.03, "#c98a4d", { x: 0.03, y: 0.05, sy: 0.7 }, undefined, 8).ball(0.026, "#8f5530", { x: -0.03, y: 0.052, z: 0.02, sy: 0.7 }, undefined, 8),
	ball: () => new Body().ball(0.062, "#c9dc4a", {}, undefined, 16).add(torus(0.0605, 0.005), "#fffdf2", { rx: 0.5, ry: 0.4 }),
	pen: () => new Body().cyl(0.012, 0.012, 0.2, C.bad, {}, 6).cyl(0.012, 0.002, 0.035, C.dark, { y: -0.117 }, 6),
	sweat: () => new Body().ball(0.035, "#8fd3f4", {}, undefined, 7).cyl(0, 0.029, 0.06, "#8fd3f4", { y: 0.04 }, 7),
	/** Nhúm thức ăn đang rơi. */
	crumbs: () => { const b = new Body(); for (let i = 0; i < 9; i++) b.ball(0.014, i % 2 ? "#a5653a" : "#c98a4d", { x: Math.sin(i * 2.4) * 0.03 * Math.sqrt(i), y: (i % 3) * 0.045, z: Math.cos(i * 2.4) * 0.03 * Math.sqrt(i) }, undefined, 5); return b; },
	coffee: () => new Body().cyl(0.066, 0.05, 0.17, "#fffaf2", {}, 14).cyl(0.0635, 0.056, 0.07, "#b98a5c", { y: -0.005 }, 14).cyl(0.071, 0.071, 0.018, "#4a3a36", { y: 0.09 }, 14).cyl(0.058, 0.064, 0.018, "#4a3a36", { y: 0.106 }, 14),
	mug: () => new Body().cyl(0.066, 0.058, 0.13, C.cream, {}, 14).cyl(0.057, 0.057, 0.006, "#6b4030", { y: 0.064 }, 14).add(torus(0.062, 0.008), C.cream, { y: 0.066, rx: Math.PI / 2 }).cyl(0.0675, 0.064, 0.035, C.clay, { y: -0.01 }, 14).add(torus(0.036, 0.011), C.cream, { x: 0.075 }),
	tea: () => new Body().cyl(0.056, 0.036, 0.075, "#f7fbf8", {}, 14).cyl(0.049, 0.049, 0.005, "#a9b05a", { y: 0.037 }, 12).add(torus(0.054, 0.005), C.teal, { y: 0.038, rx: Math.PI / 2 }).cyl(0.0515, 0.048, 0.014, C.teal, { y: 0.008 }, 14),
	icetea: () => new Body().cyl(0.058, 0.047, 0.17, "#d08a35", { y: -0.01 }, 14).cyl(0.062, 0.059, 0.03, "#eaf4f3", { y: 0.085 }, 14).box(0.04, 0.04, 0.04, "#f3fbfc", { x: 0.018, y: 0.1, z: 0.012, rx: 0.4, rz: 0.5 }, 0).box(0.038, 0.038, 0.038, "#ffffff", { x: -0.02, y: 0.098, z: -0.012, rx: 0.8, ry: 0.4 }, 0).cyl(0.007, 0.007, 0.2, C.bad, { x: 0.012, y: 0.12, z: -0.028, rz: -0.18 }, 5).cyl(0.032, 0.032, 0.008, "#f4d94e", { x: 0.05, y: 0.105, rz: Math.PI / 2, ry: 0.5 }, 10),
	/** Bình nước cá nhân. */
	water: () => new Body().cyl(0.052, 0.052, 0.18, "#7fc0cf", { y: -0.01 }, 14).cyl(0.034, 0.05, 0.03, "#7fc0cf", { y: 0.095 }, 14).cyl(0.034, 0.034, 0.035, "#f2f5f4", { y: 0.125 }, 12).cyl(0.0535, 0.0535, 0.04, "#f2f5f4", { y: -0.03 }, 14),
	milktea: () => { const b = new Body().cyl(0.064, 0.05, 0.18, "#d9b48f", { y: -0.01 }, 14).cyl(0.068, 0.068, 0.014, "#fffaf2", { y: 0.086 }, 14).cyl(0.013, 0.013, 0.24, C.rose, { x: 0.012, y: 0.12, rz: -0.12 }, 7); for (let i = 0; i < 10; i++) b.ball(0.014, "#3a2622", { x: Math.sin(i * 2.1) * 0.05, y: -0.085 + (i % 3) * 0.022, z: Math.cos(i * 2.1) * 0.05 }, undefined, 5); return b; },
	soda: () => new Body().cyl(0.047, 0.047, 0.13, C.bad, {}, 14).cyl(0.038, 0.047, 0.014, C.steel, { y: 0.072 }, 14).cyl(0.047, 0.038, 0.012, C.steel, { y: -0.071 }, 14).cyl(0.048, 0.048, 0.022, "#fff6e9", { y: 0.01 }, 14).box(0.02, 0.004, 0.034, "#dfe4e8", { y: 0.081, z: 0.008 }, 0),
};
export type Prop = keyof typeof MAKE;
/** Đáy ly cách tâm bao nhiêu, bán kính chỗ cầm, độ nghiêng khi uống (có ống hút thì gần như không nghiêng), và tâm ly thấp hơn miệng bao nhiêu. */
export const CUP: Record<Drink | "mug", { foot: number; r: number; tip: number; drop: number }> = {
	coffee: { foot: 0.086, r: 0.062, tip: 0.8, drop: 0.09 }, mug: { foot: 0.066, r: 0.064, tip: 0.85, drop: 0.05 }, tea: { foot: 0.038, r: 0.05, tip: 0.8, drop: 0.03 },
	icetea: { foot: 0.096, r: 0.055, tip: 0.12, drop: 0.215 }, water: { foot: 0.101, r: 0.052, tip: 1.15, drop: 0.115 }, milktea: { foot: 0.101, r: 0.058, tip: 0.1, drop: 0.235 }, soda: { foot: 0.078, r: 0.047, tip: 1, drop: 0.07 },
};
const ready: Partial<Record<Prop, THREE.BufferGeometry>> = {};
export const prop = (p: Prop) => (ready[p] ??= release(MAKE[p]().geometry()));
let leaf: THREE.BufferGeometry | undefined;
/** Tờ giấy đang lật. */
export const pageSheet = () => (leaf ??= release(new Body().box(0.27, 0.35, 0.006, "#fffdf8", { y: -0.175 }, 0).geometry()));
