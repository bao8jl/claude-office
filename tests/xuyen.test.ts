// Không cho lỗi xuyên hình quay lại: cho văn phòng và phố sống vài phút ảo rồi đo mọi khối lún vào nhau (máy dò ở tools/xuyen.ts).
// Báo đỏ thì chạy `node tools/xuyen.ts 4 40` để biết đúng cặp nào, ở đâu, lúc nào.
import assert from "node:assert/strict";
import { test } from "node:test";
import { group, World, type Scene } from "../tools/xuyen.ts";

/** Loại chạm: [sâu nhất tính bằng cm, tổng giây chạm mỗi giờ]. Chừa chừng 1,6 lần số đo lúc đặt vì đường đi đổi thì số cũng xê dịch (cùng một mã, năm hạt giống: ngồi 1800 tới 2325 giây, tay vào thân 14 tới 20 cm). */
type Limits = Record<string, [number, number]>;

async function check(scenes: Scene[], mins: number, limits: Limits) {
	const got = new Map<string, [number, number]>();
	for (const cfg of scenes) {
		const w = await World.make(cfg);
		w.run(mins * 60);
		assert.ok(w.walked.far > 50, "chẳng ai đi lại thì đo không có nghĩa");
		assert.equal(w.walked.stuck, 0, "có người kẹt");
		for (const h of w.hits.values()) {
			const k = group(h.key), o = got.get(k) ?? [0, 0];
			got.set(k, [Math.max(o[0], h.depth * 100), o[1] + h.secs * 60 / (mins * scenes.length)]);
		}
	}
	const bad = Object.entries(limits).flatMap(([k, [cm, secs]]) => { const [d, s] = got.get(k) ?? [0, 0]; return d > cm || s > secs ? [`${k}: ${d.toFixed(0)} cm, ${s.toFixed(0)} giây/giờ (cho phép ${cm} cm, ${secs})`] : []; });
	assert.deepEqual(bad, []);
}

test("trong phòng: tay, đầu, thân, ghế, bàn, cửa và khách không lún sâu hay lún lâu vào nhau", () => check([
	{ people: 12, interns: 3, hour: 10, seed: 4, projects: 2 }, { people: 5, interns: 3, hour: 15, seed: 2, projects: 2 },
], 1.5, {
	"người với bàn": [18, 5000], "người với chỗ ngồi": [25, 2900], "đầu, thân, tay với ghế": [26, 1600],
	"tay, đồ cầm vào đầu mình": [19, 2400], "tay, đồ cầm vào thân mình": [24, 900], "tay, đồ cầm vào đùi mình": [15, 400],
	"người với cánh cửa": [30, 300], "người với người": [45, 300], "khách với người": [32, 150], "con vật với đồ": [15, 300],
}));

test("ngoài phố: người, xe, chó, mèo không đi xuyên nhau", () => check([{ people: 3, interns: 0, hour: 12, seed: 21, projects: 1, street: true }], 1, { "phố với nhau": [36, 1200], "phố với đồ đứng yên": [45, 800] }));
