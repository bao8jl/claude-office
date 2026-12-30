// Góc phố quanh văn phòng: ghép các phần lại, dời phần trước phòng theo số dãy bàn và cho mọi thứ chuyển động.
import * as THREE from "three";
import type { OutsideView } from "../contract.ts";
import { W } from "../sim/layout.ts";
import { G, GROUND, Kit, POND, Softs, SOFT, STEAM, TOWN, U } from "./outside-kit.ts";
import { buildFixed, buildFront, buildKite, CART, KID } from "./outside-town.ts";
import { makeTraffic } from "./outside-traffic.ts";
import { C } from "./palette.ts";

/** Ban ngày cánh hoa rơi từ cây phượng, ban đêm đom đóm quanh ao và sân. Tính hết trong bộ tô. */
function motes() {
	const n = 34, pos = new Float32Array(n * 3), seed = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const near = i % 3 ? [POND.x, POND.z, 9] : [27, 17, 8], a = i * 2.4, d = Math.sqrt((i + 0.5) / n) * near[2];
		pos.set([near[0] + Math.cos(a) * d, G, near[1] + Math.sin(a) * d], i * 3);
		seed[i] = (i * 0.618) % 1;
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
	const petal = new THREE.Color(C.coral), size = { value: 800 };
	const m = new THREE.ShaderMaterial({
		uniforms: { ...U, size, petal: { value: petal } }, transparent: true, depthWrite: false,
		vertexShader: `uniform float t, night, size; attribute float seed; varying float vA; varying float vN;
void main() {
	float s = seed * 40., fly = fract(t * .06 + seed);
	vec3 p = position + vec3(sin(t * .5 + s) * .9, 0., cos(t * .43 + s * 1.7) * .9);
	vN = step(.35, night);
	p.y += vN > .5 ? .7 + .5 * sin(t * .7 + s) + seed : 4.6 * (1. - fly);
	p.x += vN > .5 ? 0. : fly * 2.;
	vA = vN > .5 ? pow(.5 + .5 * sin(t * (1.1 + seed) + s), 3.) : step(.45, seed) * smoothstep(0., .1, fly) * smoothstep(1., .92, fly) * .85;
	gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
	gl_PointSize = (vN > .5 ? .34 : .13) * projectionMatrix[1][1] * size * .5 / gl_Position.w;
}`,
		fragmentShader: `uniform vec3 petal; varying float vA; varying float vN;
void main() {
	float r = length(gl_PointCoord * 2. - 1.), a = vN > .5 ? pow(max(0., 1. - r), 2.) : 1. - smoothstep(.75, 1., r * (1. + .5 * gl_PointCoord.x));
	gl_FragColor = vec4(vN > .5 ? vec3(1., .86, .42) : petal, a * vA);
	#include <colorspace_fragment>
}`,
	});
	const points = new THREE.Points(g, m), v = new THREE.Vector2();
	points.frustumCulled = false; points.renderOrder = 2;
	points.onBeforeRender = r => { size.value = r.getDrawingBufferSize(v).y; };
	return points;
}

export function makeOutside(): OutsideView {
	const root = new THREE.Group(), front = new THREE.Group();
	const still = (g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D) => {
		const o = new THREE.Mesh(g, m);
		o.matrixAutoUpdate = false;
		if (m === SOFT) o.renderOrder = 1;
		into.add(o);
		return o;
	};
	const ground = new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, G, 0);
	ground.setAttribute("fx", new THREE.BufferAttribute(new Float32Array(8), 2));
	still(ground, GROUND, root);
	for (const [build, into] of [[buildFixed, root], [buildFront, front]] as const) {
		const k = new Kit(), s = new Softs();
		build(k, s);
		still(k.geometry(), TOWN, into); still(s.geometry(), SOFT, into);
	}
	const kite = new Kit(true);
	buildKite(kite);
	const flying = new THREE.Mesh(kite.geometry(), TOWN), traffic = makeTraffic(), bits = motes();
	flying.scale.setScalar(1.15);
	const LINE = 12, thread = new THREE.BufferGeometry(), string = new THREE.BufferAttribute(new Float32Array((LINE + 1) * 3), 3), hand = new THREE.Vector3(KID.x - 0.24, G + 1, KID.z - 0.32);
	thread.setAttribute("position", string.setUsage(THREE.DynamicDrawUsage));
	const cord = new THREE.Line(thread, new THREE.LineBasicMaterial({ color: C.cream, transparent: true, opacity: 0.45 }));
	cord.frustumCulled = false;
	root.add(cord, front, flying, traffic.root, bits);

	// Khói: nồi phở và ấm nước quán cóc
	const PUFFS = 14, ball = new THREE.IcosahedronGeometry(1, 1), smoke = new THREE.InstancedMesh(ball, STEAM, PUFFS), o = new THREE.Object3D();
	smoke.frustumCulled = false; smoke.renderOrder = 2;
	smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	root.add(smoke);

	let clock = 0;
	return {
		root,
		fit(depth) {
			front.position.z = depth;
			U.room.value.set(W, depth);
			// Phòng dài thì camera lùi xa: sương cũng lùi theo.
			U.far.value = 38 + (depth - 14) * 0.45;
		},
		update({ night, lamp, background, smooth }, t, dt) {
			clock += dt;
			// Đồng hồ máy có thể chạy nhiều ngày: gói lại cho bộ tô khỏi mất độ mịn.
			U.t.value = t % 6000; U.night.value = night; U.lamp.value = lamp;
			U.bg.value.copy(background).convertLinearToSRGB();
			traffic.update(smooth, dt);
			flying.position.set(40 + Math.sin(clock * 0.31) * 1.1, 5.8 + Math.sin(clock * 0.53) * 0.45, 2.6 + Math.cos(clock * 0.27) * 0.7);
			// Dây diều chùng nhẹ từ tay em bé
			for (let i = 0; i <= LINE; i++) { const k = i / LINE, p = flying.position; string.setXYZ(i, hand.x + (p.x - hand.x) * k, hand.y + (p.y - hand.y) * k - Math.sin(k * Math.PI) * 0.7, hand.z + (p.z - hand.z) * k); }
			string.needsUpdate = true;
			flying.rotation.set(-0.25, 0.75 + Math.sin(clock * 0.4) * 0.12, Math.sin(clock * 0.7) * 0.16);
			for (let i = 0; i < PUFFS; i++) {
				const pho = i < 9, k = (clock * (pho ? 0.27 : 0.33) + i / (pho ? 9 : 5)) % 1, s = (pho ? 0.3 : 0.15) * Math.min(1, 0.3 + k * 2.4) * (1 - Math.max(0, (k - 0.3) / 0.7) ** 1.8);
				const x = pho ? CART.x - 0.55 : -1.95, z = pho ? CART.z : front.position.z + 3.2;
				o.position.set(x + Math.sin(k * 5 + i * 2) * 0.22 * k - k * 0.35, G + (pho ? 1.75 : 1.1) + k * (pho ? 2.1 : 1.1), z + Math.cos(k * 4 + i) * 0.14 * k);
				o.rotation.set(0, i + k, 0); o.scale.set(s, s * 1.25, s);
				o.updateMatrix();
				smoke.setMatrixAt(i, o.matrix);
			}
			smoke.instanceMatrix.needsUpdate = true;
		},
	};
}
