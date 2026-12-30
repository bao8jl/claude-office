// Âm thanh tự tạo bằng Web Audio, không có tệp nào. Các hàm tạo tiếng chạy được cả trên OfflineAudioContext để đo.
import type { SoundView } from "./contract.ts";

export interface Bus { c: BaseAudioContext; mix: GainNode; volume: GainNode; hiss: AudioBuffer; keys: AudioBuffer[]; renew(): void }

/** mix -> nén nhẹ -> âm lượng -> loa. */
export function makeBus(c: BaseAudioContext): Bus {
	const squeeze = new DynamicsCompressorNode(c, { threshold: -14, knee: 10, ratio: 6, attack: 0.004, release: 0.2 });
	const volume = c.createGain();
	squeeze.connect(volume).connect(c.destination);
	const hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = hiss.getChannelData(0);
	for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	const bus: Bus = { c, volume, hiss, keys: [250, 280, 310, 190].map(f => keyBuffer(c, f)), mix: c.createGain(), renew() {
		bus.mix.disconnect();
		bus.mix = c.createGain();
		bus.mix.connect(squeeze);
	} };
	bus.mix.connect(squeeze);
	return bus;
}

/** Một phím gõ tính sẵn: tiếng "cộp" trầm và tiếng nhựa chạm đã lọc bớt phần chói. */
function keyBuffer(c: BaseAudioContext, f: number): AudioBuffer {
	const r = c.sampleRate, n = Math.floor(r * 0.08), b = c.createBuffer(1, n, r), d = b.getChannelData(0);
	const soft = 1 - Math.exp(-2 * Math.PI * 2600 / r), slow = 1 - Math.exp(-2 * Math.PI * 700 / r);
	let lo = 0, body = 0;
	for (let i = 0; i < n; i++) {
		const t = i / r;
		lo += (Math.random() * 2 - 1 - lo) * soft;
		body += (lo - body) * slow;
		const tick = (lo - body) * (Math.exp(-t * 330) + 0.35 * Math.exp(-(((t - 0.021) * 500) ** 2)));
		d[i] = (tick * 0.9 + Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 85) * 0.5) * Math.min(1, t / 0.0012) * Math.min(1, (n - 1 - i) / (r * 0.02));
	}
	return b;
}

/** Đường âm lượng: lên trong `rise` giây, tắt dần tới đúng 0 lúc `t + dur`. */
function swell(b: Bus, t: number, level: number, rise: number, dur: number): GainNode {
	const g = b.c.createGain(), p = g.gain;
	p.setValueAtTime(0, t);
	p.linearRampToValueAtTime(level, t + rise);
	p.exponentialRampToValueAtTime(level * 0.004, t + dur - 0.015);
	p.linearRampToValueAtTime(0, t + dur);
	g.connect(b.mix);
	return g;
}
/** Giữ đều rồi tắt, cho tiếng máy và tiếng mèo. */
function hold(b: Bus, t: number, level: number, rise: number, dur: number, fall: number): GainNode {
	const g = b.c.createGain(), p = g.gain;
	p.setValueAtTime(0, t);
	p.linearRampToValueAtTime(level, t + rise);
	p.setValueAtTime(level, t + dur - fall);
	p.linearRampToValueAtTime(0, t + dur);
	g.connect(b.mix);
	return g;
}
function tone(b: Bus, t: number, dur: number, type: OscillatorType, from: number, to: number, out: AudioNode | AudioParam) {
	const o = b.c.createOscillator();
	o.type = type;
	o.frequency.setValueAtTime(from, t);
	if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + dur);
	o.connect(out as AudioNode);
	o.start(t); o.stop(t + dur);
}
function noise(b: Bus, t: number, dur: number, type: BiquadFilterType, frequency: number, Q: number, out: AudioNode) {
	const s = new AudioBufferSourceNode(b.c, { buffer: b.hiss, loop: true });
	s.connect(new BiquadFilterNode(b.c, { type, frequency, Q })).connect(out);
	s.start(t, Math.random()); s.stop(t + dur);
}
/** Rung âm lượng quanh một nửa mức, `rate` lần mỗi giây. */
function tremble(b: Bus, t: number, dur: number, rate: number, out: AudioNode): GainNode {
	const g = new GainNode(b.c, { gain: 0.5 }), depth = new GainNode(b.c, { gain: 0.45 });
	tone(b, t, dur, "sine", rate, rate, depth);
	depth.connect(g.gain);
	g.connect(out);
	return g;
}
function chime(b: Bus, t: number, f: number, level: number, dur: number) {
	for (const [k, l, d] of [[1, 1, 1], [2, 0.22, 0.6], [3.01, 0.09, 0.35], [5.1, 0.04, 0.12]]) tone(b, t, dur * d, "sine", f * k, f * k, swell(b, t, level * l, 0.006, dur * d));
}

/** Từng tiếng: độ dài, và khoảng nghỉ tối thiểu để nhiều người cùng lúc chỉ kêu một lần (giây). */
export const SOUNDS = {
	bell: { dur: 1.9, gap: 2, play(b: Bus, t: number) { chime(b, t, 523.25, 0.12, 1.3); chime(b, t + 0.2, 783.99, 0.115, 1.7); } },
	done: { dur: 0.62, gap: 1, play(b: Bus, t: number) { [659.25, 783.99, 1046.5].forEach((f, i) => chime(b, t + i * 0.075, f, 0.055, 0.45)); } },
	error: { dur: 0.66, gap: 1.5, play(b: Bus, t: number) {
		for (const [f, at, l] of [[233, 0, 0.17], [185, 0.17, 0.2]]) { tone(b, t + at, 0.48, "sine", f, f * 0.97, swell(b, t + at, l, 0.02, 0.48)); tone(b, t + at, 0.3, "triangle", f * 2, f * 1.94, swell(b, t + at, l * 0.2, 0.02, 0.3)); }
	} },
	door: { dur: 0.62, gap: 0.8, play(b: Bus, t: number) {
		noise(b, t, 0.05, "bandpass", 1500, 1.5, swell(b, t, 0.2, 0.003, 0.05));
		noise(b, t + 0.05, 0.3, "bandpass", 420, 0.8, hold(b, t + 0.05, 0.06, 0.14, 0.3, 0.14));
		tone(b, t + 0.32, 0.28, "sine", 150, 85, swell(b, t + 0.32, 0.24, 0.006, 0.28));
		noise(b, t + 0.32, 0.12, "lowpass", 600, 0.5, swell(b, t + 0.32, 0.28, 0.004, 0.12));
	} },
	brew: { dur: 3.1, gap: 3.1, play(b: Bus, t: number) {
		const mill = tremble(b, t, 1, 31, hold(b, t, 0.14, 0.12, 1, 0.2));
		noise(b, t, 1, "bandpass", 520, 0.9, mill);
		const hum = new BiquadFilterNode(b.c, { type: "lowpass", frequency: 420 });
		hum.connect(mill);
		tone(b, t, 1, "sawtooth", 112, 124, hum);
		noise(b, t + 0.95, 1.35, "bandpass", 2400, 0.6, hold(b, t + 0.95, 0.045, 0.35, 1.35, 0.6));
		[2.1, 2.36, 2.58, 2.86].forEach((at, i) => tone(b, t + at, 0.13, "sine", 430 + i * 45, 860 + i * 60, swell(b, t + at, 0.075, 0.008, 0.13)));
	} },
	purr: { dur: 2.5, gap: 2.5, play(b: Bus, t: number) {
		// Hít vào nhẹ và cao hơn, thở ra trầm và dài hơn.
		for (const [at, d, f, l] of [[0, 1, 340, 0.42], [1.05, 1.45, 270, 0.55]]) noise(b, t + at, d, "lowpass", f, 0.8, tremble(b, t + at, d, f / 11, hold(b, t + at, l, d * 0.3, d, d * 0.4)));
	} },
	click: { dur: 0.06, gap: 0.04, play(b: Bus, t: number) { tone(b, t, 0.06, "sine", 720, 520, swell(b, t, 0.2, 0.003, 0.06)); } },
};
type Name = keyof typeof SOUNDS;

/** Tối đa ba bàn phím nghe được: gõ từng tràng rồi nghỉ. Giờ của từng phím không phụ thuộc số khung hình. */
export function makeKeyboard() {
	const hands = [0, -0.35, 0.35].map((pan, i) => ({ pan, wait: 0.05 + i * 0.4, left: 6 }));
	return (b: Bus | null, now: number, people: number, dt: number): boolean => {
		const n = people < 2 ? people : people < 5 ? 2 : 3;
		let any = false;
		for (let i = 0; i < n; i++) {
			const h = hands[i];
			while (h.wait < dt) {
				if (b) {
					const s = new AudioBufferSourceNode(b.c, { buffer: b.keys[Math.random() < 0.13 ? 3 : Math.floor(Math.random() * 3)], playbackRate: 0.9 + Math.random() * 0.25 });
					s.connect(new GainNode(b.c, { gain: (0.11 + Math.random() * 0.11) * (i ? 0.7 : 1) })).connect(new StereoPannerNode(b.c, { pan: h.pan })).connect(b.mix);
					s.start(now + Math.max(0, h.wait));
				}
				any = true;
				if (--h.left > 0) h.wait += 0.085 + Math.random() ** 2 * 0.2;
				else { h.left = 3 + Math.floor(Math.random() * 11); h.wait += 0.5 + Math.random() * 2.2; }
			}
			h.wait -= dt;
		}
		return any;
	};
}

export function makeSound(): SoundView {
	let c: AudioContext | null = null, bus: Bus | null = null, volume = 0.5, timer = 0, end = 0;
	const last: Partial<Record<Name, number>> = {}, keyboard = makeKeyboard();
	/** Yên lặng một lúc thì cho loa ngủ, để không tốn máy và không giữ Windows thức. */
	const sleepAfter = (s: number) => {
		end = Math.max(end, c!.currentTime + s);
		clearTimeout(timer);
		timer = window.setTimeout(() => c!.suspend(), (end - c!.currentTime + 2) * 1000);
	};
	const open = () => {
		if (!c) { c = new AudioContext({ latencyHint: "balanced" }); bus = makeBus(c); bus.volume.gain.value = volume; }
		return c;
	};
	const play = (name: Name) => {
		const at = performance.now();
		if (volume <= 0 || at - (last[name] ?? -1e9) < SOUNDS[name].gap * 1000) return;
		last[name] = at;
		const go = () => {
			// Trình duyệt chặn tiếng tới khi người dùng bấm: tiếng đã cũ thì bỏ, đừng dồn lại kêu một lượt.
			if (volume <= 0 || performance.now() - at > 600) return;
			SOUNDS[name].play(bus!, c!.currentTime + 0.01);
			sleepAfter(SOUNDS[name].dur);
		};
		if (open().state === "running") go(); else c!.resume().then(go);
	};
	let waking = false;
	return {
		setVolume(v) {
			volume = Math.min(1, Math.max(0, v || 0));
			if (!c) return;
			bus!.volume.gain.setTargetAtTime(volume, c.currentTime, 0.015);
			if (volume > 0) { sleepAfter(0); return; }
			clearTimeout(timer);
			end = 0;
			// Chờ nhỏ hẳn rồi mới tắt cho khỏi "bụp"; tiếng dở dang bỏ luôn.
			timer = window.setTimeout(() => { bus!.renew(); bus!.volume.gain.value = 0; c!.suspend(); }, 120);
		},
		bell: () => play("bell"), done: () => play("done"), error: () => play("error"), door: () => play("door"), brew: () => play("brew"), purr: () => play("purr"), click: () => play("click"),
		typing(people, dt) {
			if (people <= 0 || volume <= 0) return;
			dt = Math.min(dt, 0.25);
			if (c?.state === "running") { if (keyboard(bus, c.currentTime + 0.01, people, dt)) sleepAfter(0.3); }
			else if (keyboard(null, 0, people, dt) && !waking) { waking = true; open().resume().finally(() => { waking = false; }); }
		},
	};
}
