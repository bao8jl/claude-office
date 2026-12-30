import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEar, type Heard } from "../src/ear.ts";

/** Nghe một chuỗi [độ to, số giây], trả về kết quả cuối và mốc giây lúc có kết quả. */
function hear(...parts: [level: number | ((t: number) => number), seconds: number][]): [Heard, number] {
	const ear = makeEar();
	let at = 0, last: Heard = "wait";
	for (const [level, s] of parts) for (let t = 0; t < s; t += 0.06) {
		at += 0.06;
		last = ear(typeof level === "number" ? level : level(at), 60);
		if (last === "end" || last === "none") return [last, at];
	}
	return [last, at];
}
/** Lời nói: to nhỏ theo tiếng, cứ nửa giây lại hụt một nhịp. */
const speech = (loud: number, noise: number) => (t: number) => t % 0.5 < 0.36 ? loud * (0.6 + 0.4 * Math.sin(t * 9)) + noise : noise;

test("im lặng hay chỉ có tiếng quạt đều thì báo chưa nghe gì", () => {
	assert.equal(hear([0.001, 20])[0], "none");
	assert.equal(hear([0.018, 20])[0], "none");
});
test("nói xong 2,5 giây thì tự ngừng, kể cả phòng ồn", () => {
	for (const noise of [0.001, 0.015]) {
		const [heard, at] = hear([noise, 1], [speech(0.15, noise), 5], [noise, 10]);
		assert.equal(heard, "end");
		assert.ok(at > 8 && at < 9.5, `ngừng ở giây ${at}`);
	}
});
test("nghỉ lấy hơi hay nói dài một mạch thì không bị cắt", () => {
	assert.equal(hear([0.002, 0.5], [speech(0.1, 0.002), 3], [0.002, 1.8], [speech(0.1, 0.002), 60])[0], "talk");
});
test("một tiếng cạch của chuột chưa phải là nói", () => {
	assert.equal(hear([0.002, 1], [0.2, 0.06], [0.002, 20])[0], "none");
});
