// Phối tiếng: tiếng nền nhường nhạc, nhạc nhường tiếng báo, tổng không vỡ. Không đụng tới tệp hay loa nên thử riêng được.
export const bedAt = (hour: number) => hour >= 5 && hour < 9 ? "morning" : hour >= 9 && hour < 18.5 ? "day" : "night";

/** Nhạc còn bao nhiêu phần lúc nhún. */
export const DIP = 0.35;
export function dip(gain: Pick<AudioParam, "cancelScheduledValues" | "setTargetAtTime">, at: number, hold: number) {
	gain.cancelScheduledValues(at); // tiếng báo thứ hai tới giữa chừng thì bỏ hẹn lên lại của tiếng trước
	gain.setTargetAtTime(DIP, at, 0.07);
	gain.setTargetAtTime(1, at + hold, 0.5);
}
/** Tiếng nền nào đang được kêu: tắt tiếng thì thôi, có nhạc thì nhường hẳn cho nhạc. */
export const bedFor = (hour: number, on: boolean, volume: number, music: number) => on && volume > 0 && music <= 0 ? bedAt(hour) : "";

/** Đường đi của tiếng, dùng chung cho loa thật và bản đo ngoại tuyến. Mọi thứ gặp nhau ở một chỗ chặn đỉnh nên cộng lại không vỡ. */
export function makeMixer(c: BaseAudioContext, volume: number) {
	const top = new DynamicsCompressorNode(c, { threshold: -4, knee: 0, ratio: 20, attack: 0.002, release: 0.2 });
	const squeeze = new DynamicsCompressorNode(c, { threshold: -14, knee: 10, ratio: 6, attack: 0.004, release: 0.2 });
	const out = new GainNode(c, { gain: volume }), music = new GainNode(c, { gain: 0 }), duck = new GainNode(c);
	squeeze.connect(out).connect(top).connect(c.destination);
	music.connect(duck).connect(top);
	return { squeeze, out, music, duck };
}
