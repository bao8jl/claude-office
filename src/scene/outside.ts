// Góc phố quanh văn phòng: ghép các phần lại, dời phần trước phòng theo số dãy bàn và cho mọi thứ chuyển động.
import * as THREE from "three";
import type { OutsideView } from "../contract.ts";
import { W } from "../sim/layout.ts";
import { fog } from "../sim/street.ts";
import { makeAnimals } from "./outside-animals.ts";
import { jumped, want } from "./outside-day.ts";
import { G, GROUND, Kit, POND, Shades, SIGN, Softs, SOFT, TOWN, Troupe, U } from "./outside-kit.ts";
import { blob } from "./outside-people.ts";
import { Boards, buildFixed, buildFront, buildKite, SIGNS } from "./outside-town.ts";
import { makeTraffic } from "./outside-traffic.ts";
import { KID, makeWalkers } from "./outside-walk.ts";
import { picture, release } from "./geo.ts";
import { C } from "./palette.ts";
import { Spring } from "./spring.ts";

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
	// Đổi từ cánh hoa sang đom đóm lúc chập tối thì mờ đi rồi mới hiện lại
	vA *= smoothstep(0., .15, abs(night - .35));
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
	points.frustumCulled = false; points.renderOrder = 2; points.userData.effect = true;
	points.onBeforeRender = r => { size.value = r.getDrawingBufferSize(v).y; };
	return points;
}
/** Tấm ảnh chữ của mọi biển hiệu; nạp lên card xong thì trả lại bộ nhớ của khung vẽ. */
function signs() {
	const map = picture(512, 240, c => SIGNS.forEach(([text, back, ink], i) => {
		const x = (i % 2) * 256, y = (i >> 1) * 40;
		c.fillStyle = back; c.fillRect(x, y, 256, 40);
		c.fillStyle = ink; c.font = '700 25px "Be Vietnam Pro", sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x + 128, y + 21, 240);
	}));
	map.onUpdate = () => { const c = map.image as HTMLCanvasElement; c.width = c.height = 1; map.onUpdate = null; };
	return map;
}

export function makeOutside(random: () => number = Math.random): OutsideView {
	const root = new THREE.Group(), front = new THREE.Group();
	const still = (g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D) => {
		const o = new THREE.Mesh(release(g), m);
		o.matrixAutoUpdate = false;
		if (m === SOFT) o.renderOrder = 1;
		into.add(o);
	};
	const ground = new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, G, 0);
	still(ground, GROUND, root);
	SIGN.map = SIGN.emissiveMap = signs();
	const boards = new Boards(), k = new Kit(), s = new Softs(), fk = new Kit(), fs = new Softs();
	buildFixed(k, s, boards); buildFront(fk, fs);
	still(k.geometry(), TOWN, root); still(s.geometry(), SOFT, root); still(boards.geometry(), SIGN, root); still(fk.geometry(), TOWN, front); still(fs.geometry(), SOFT, front);
	const kite = new Kit();
	buildKite(kite);
	const flying = new THREE.Mesh(release(kite.geometry()), TOWN), LINE = 12, thread = new THREE.BufferGeometry(), string = new THREE.BufferAttribute(new Float32Array((LINE + 1) * 3), 3), hand = new THREE.Vector3(KID.x - 0.1, G + 0.82, KID.z - 0.2);
	thread.setAttribute("position", string.setUsage(THREE.DynamicDrawUsage));
	const cord = new THREE.Line(thread, new THREE.LineBasicMaterial({ color: C.cream, transparent: true, opacity: 0.45 }));
	cord.frustumCulled = flying.frustumCulled = false;
	root.add(cord, front, flying, motes());

	const shades = new Shades(80, root), ball = new Kit(true);
	ball.glow = -1.6; blob(ball, 1, "A", 0, 0, 0);
	const dots = new Troupe(ball, 24, root);
	const traffic = makeTraffic(random, root, shades, dots), walkers = makeWalkers(random, root, shades, dots, traffic.signals, traffic.bus), animals = makeAnimals(random, root, shades, walkers.list, traffic.list);

	const lift = new Spring();
	let clock = 0, last = -1;
	return {
		root,
		fit(depth) {
			front.position.z = depth;
			walkers.fit(depth); animals.fit(depth);
			U.room.value.set(W, depth);
			// Phòng dài thì camera lùi xa: sương cũng lùi theo.
			U.far.value = fog(depth);
		},
		meet(street) { street.passers = walkers.list; walkers.meet(street.trips); },
		update({ night, lamp, background, hour }, t, dt) {
			clock += dt;
			// Đồng hồ máy có thể chạy nhiều ngày: gói lại cho bộ tô khỏi mất độ mịn.
			U.t.value = t % 6000; U.night.value = night; U.lamp.value = lamp; U.late.value = want("late", hour);
			U.bg.value.copy(background).convertLinearToSRGB();
			// Vừa mở app, hoặc máy ngủ dậy: xếp sẵn người xe đúng giờ. Còn lại người ta vào ra dần dần.
			if (jumped(last, hour)) { traffic.seed(hour); walkers.seed(hour); animals.seed(hour); lift.set(walkers.flying ? 1 : 0); }
			last = hour;
			walkers.update(hour, dt); traffic.update(hour, lamp, dt); animals.update(hour, night, dt);
			shades.flush(); dots.flush();

			// Diều lên khi em bé đứng yên ở chỗ, thu về tay khi em sắp về
			const up = lift.to(walkers.flying ? 1 : 0, 0.7, 1, dt), p = flying.position;
			flying.visible = cord.visible = up > 0.02;
			if (!flying.visible) return;
			p.set(KID.x + 1.9 + Math.sin(clock * 0.31) * 1.1, 5.9 + Math.sin(clock * 0.53) * 0.45, KID.z - 9.6 + Math.cos(clock * 0.27) * 0.7).sub(hand).multiplyScalar(up).add(hand);
			flying.scale.setScalar(1.15 * (0.15 + 0.85 * up)); flying.rotation.set(-0.25, 0.75 + Math.sin(clock * 0.4) * 0.12, Math.sin(clock * 0.7) * 0.16);
			for (let i = 0; i <= LINE; i++) { const k = i / LINE; string.setXYZ(i, hand.x + (p.x - hand.x) * k, hand.y + (p.y - hand.y) * k - Math.sin(k * Math.PI) * 0.7 * up, hand.z + (p.z - hand.z) * k); }
			string.needsUpdate = true;
		},
	};
}
