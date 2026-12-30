// Trong phòng không có hai mặt phẳng trùng nhau: trùng là hai màu tranh nhau từng điểm ảnh, máy quay nhích một chút là nháy.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { decorate } from "../src/scene/decor.ts";
import { desk, fixed, makeOut, type Out } from "../src/scene/furniture.ts";
import { garden } from "../src/scene/garden.ts";
import { GLOW_Y } from "../src/scene/screens.ts";

interface Tri { p: number[][]; d: number; color: string; soft: boolean }
/** Hai tam giác cùng mặt phẳng lấn vào nhau sâu bao nhiêu (âm là rời nhau). */
function depth(a: number[][], b: number[][]) {
	let least = Infinity;
	for (const q of [a, b]) for (let i = 0; i < 3; i++) {
		const [u, v] = [q[(i + 1) % 3][0] - q[i][0], q[(i + 1) % 3][1] - q[i][1]], l = Math.hypot(u, v) || 1, on = (t: number[][]) => t.map(p => (p[1] * u - p[0] * v) / l), A = on(a), B = on(b);
		least = Math.min(least, Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B)));
	}
	return least;
}
/** Mọi mặt vuông góc với trục và quay về phía máy quay, xếp theo trục. */
function faces(o: Out): Tri[][] {
	const axes: Tri[][] = [[], [], []], v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), e = new THREE.Vector3();
	const feed = (shape: THREE.BufferGeometry, soft: boolean) => {
		if (!shape.attributes.position) return;
		const g = shape.index ? shape.toNonIndexed() : shape, P = g.attributes.position, C = g.attributes.color;
		for (let i = 0; i < P.count; i += 3) {
			v.forEach((q, k) => q.fromBufferAttribute(P, i + k));
			n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize();
			const axis = n.toArray().findIndex(q => q > 0.9999);
			if (axis >= 0) axes[axis].push({ p: v.map(q => q.toArray().filter((_, k) => k !== axis)), d: v[0].getComponent(axis), color: [C.getX(i), C.getY(i), C.getZ(i)].map(q => q.toFixed(2)).join(), soft });
		}
	};
	for (const bag of [o.solid, o.leaf]) for (const g of bag.split()) feed(g, false);
	feed(o.lit.geometry(), false); feed(o.halo.geometry(), true);
	return axes;
}
function clash(o: Out): string[] {
	const bad = new Set<string>();
	faces(o).forEach((list, axis) => {
		list.sort((a, b) => a.d - b.d);
		list.forEach((a, i) => {
			for (let j = i + 1; j < list.length && list[j].d - a.d < 0.0018; j++) {
				const b = list[j], gap = b.d - a.d;
				// Hai tấm sáng không ghi độ sâu nên không tranh nhau; cùng màu thì có tranh cũng không thấy
				if ((a.soft && b.soft) || (!a.soft && !b.soft && (gap > 0.0005 || a.color === b.color)) || depth(a.p, b.p) < 0.02) continue;
				bad.add(`${"xyz"[axis]}=${a.d.toFixed(4)} và ${b.d.toFixed(4)} tại ${a.p[0].map(q => q.toFixed(2))}${a.soft || b.soft ? " (quầng sáng)" : ""}`);
			}
		});
	});
	return [...bad];
}

test("đồ cố định, vườn và đồ treo tường không có mặt trùng nhau", () => { const o = makeOut(); fixed(o); garden(o); decorate(o); assert.deepEqual(clash(o), []); });
test("đồ trên mọi kiểu bàn không trùng mặt với nhau hay với quầng sáng màn hình", () => {
	for (let cell = 0; cell < 15; cell++) {
		const o = makeOut();
		desk(o, cell, 0, 0); o.halo.flat(0, GLOW_Y, 0.2, 1.9, 0.76, [0, 0, 1, 1]);
		assert.deepEqual(clash(o), [], `bàn ${cell}`);
	}
});
