// Tiếng thu thật trong src/sounds (nguồn ghi ở NGUON.md): tiếng ngắn giải nén khi cần, nhạc phát thẳng từ tệp để khỏi giữ cả bản trong RAM.
import type { SoundName, SoundView } from "./contract.ts";

const FILES = import.meta.glob<string>("./sounds/*.ogg", { eager: true, query: "?url", import: "default" });
/** Mọi bản của một tiếng: `bell.ogg`, hoặc `chess-1.ogg`, `chess-2.ogg`... */
export const takes = (name: string) => Object.keys(FILES).filter(k => k.slice(9, -4).replace(/-\d+$/, "") === name).map(k => FILES[k]);

/** Khoảng nghỉ tối thiểu (giây), để nhiều người cùng lúc chỉ kêu một lần. */
export const GAPS: Record<SoundName, number> = { bell: 2, done: 1, error: 1.5, send: 0.3, door: 1, brew: 5, pour: 3, can: 1, purr: 4, meow: 1.5, bark: 1.5, fish: 0.7, chess: 0.2, page: 0.5, click: 0.04 };
/** Chuông báo giữ nguyên cao độ để nghe là nhận ra ngay; tiếng sinh hoạt thì mỗi lần lệch một chút. */
const STEADY = new Set<string>(["bell", "done", "error"]);

export const bedAt = (hour: number) => hour >= 5 && hour < 9 ? "morning" : hour >= 9 && hour < 18.5 ? "day" : "night";
/** Tệp tiếng nền chép dư 0,1 giây mỗi đầu, nên vòng lặp nằm trong phần thật và không nghe mối nối. */
export const PAD = 0.1;

/** Tối đa ba bàn phím nghe được: gõ từng tràng rồi nghỉ. Giờ của từng phím không phụ thuộc số khung hình. */
export function makeKeyboard() {
	const hands = [0, -0.35, 0.35].map((pan, i) => ({ pan, wait: 0.05 + i * 0.4, left: 6 }));
	return (people: number, dt: number, hit: (wait: number, gain: number, pan: number) => void) => {
		const n = people < 2 ? people : people < 5 ? 2 : 3;
		for (let i = 0; i < n; i++) {
			const h = hands[i];
			while (h.wait < dt) {
				hit(Math.max(0, h.wait), (0.5 + Math.random() * 0.5) * (i ? 0.7 : 1), h.pan);
				if (--h.left > 0) h.wait += 0.085 + Math.random() ** 2 * 0.2;
				else { h.left = 3 + Math.floor(Math.random() * 11); h.wait += 0.5 + Math.random() * 2.2; }
			}
			h.wait -= dt;
		}
	};
}

export function makeSound(): SoundView {
	let c: AudioContext | null = null, mix: GainNode, squeeze: DynamicsCompressorNode, out: GainNode;
	let volume = 0.5, timer = 0, end = 0;
	const loaded = new Map<string, Promise<AudioBuffer[]>>(), last = new Map<string, number>(), before = new Map<string, number>(), keyboard = makeKeyboard();
	let keys: AudioBuffer[] = [];
	let bed: { name: string; gain?: GainNode; source?: AudioBufferSourceNode } = { name: "" };

	const open = () => {
		if (c) return c;
		c = new AudioContext({ latencyHint: "balanced" });
		squeeze = new DynamicsCompressorNode(c, { threshold: -14, knee: 10, ratio: 6, attack: 0.004, release: 0.2 });
		out = new GainNode(c, { gain: volume });
		mix = c.createGain();
		mix.connect(squeeze).connect(out).connect(c.destination);
		return c;
	};
	const decode = async (url: string) => open().decodeAudioData(await (await fetch(url)).arrayBuffer());
	const load = (name: string) => {
		let p = loaded.get(name);
		if (!p) { loaded.set(name, p = Promise.all(takes(name).map(decode))); p.catch(() => loaded.delete(name)); }
		return p;
	};
	/** Yên lặng một lúc thì cho loa ngủ, để không tốn máy và không giữ Windows thức. */
	const sleepAfter = (s: number) => {
		end = Math.max(end, c!.currentTime + s);
		clearTimeout(timer);
		if (!bed.name) timer = window.setTimeout(() => c!.suspend(), (end - c!.currentTime + 2) * 1000);
	};
	const start = (list: AudioBuffer[], name: string, wait: number, gain: number, pan: number) => {
		let i = Math.floor(Math.random() * list.length);
		if (i === before.get(name)) i = (i + 1) % list.length;
		before.set(name, i);
		const s = new AudioBufferSourceNode(c!, { buffer: list[i], playbackRate: STEADY.has(name) ? 1 : 0.95 + Math.random() * 0.1 });
		s.connect(new GainNode(c!, { gain })).connect(new StereoPannerNode(c!, { pan })).connect(mix);
		s.start(c!.currentTime + 0.01 + wait);
		sleepAfter(wait + list[i].duration * 1.06);
	};
	/** `fade` là số giây nhỏ dần rồi tắt hẳn. */
	const endBed = (fade: number) => {
		const { gain, source } = bed;
		bed = { name: "" };
		if (!c) return;
		sleepAfter(fade);
		if (!gain || !source) return;
		gain.gain.cancelAndHoldAtTime(c.currentTime);
		gain.gain.linearRampToValueAtTime(0, c.currentTime + fade);
		source.stop(c.currentTime + fade + 0.05);
	};
	const startBed = async (name: string) => {
		const mine = bed = { name } as typeof bed;
		clearTimeout(timer);
		open().resume();
		// Không giữ lại: mỗi buổi chỉ một tiếng nền nằm trong RAM.
		const buffer = await decode(takes(name)[0]).catch(() => null);
		if (bed !== mine || !buffer) return;
		mine.gain = new GainNode(c!, { gain: 0 });
		mine.gain.gain.setValueAtTime(0, c!.currentTime);
		mine.gain.gain.linearRampToValueAtTime(1, c!.currentTime + 4);
		mine.source = new AudioBufferSourceNode(c!, { buffer, loop: true, loopStart: PAD, loopEnd: buffer.duration - PAD });
		mine.source.connect(mine.gain).connect(out);
		mine.source.start(0, PAD);
	};

	let tune: HTMLAudioElement | null = null, level = 0, want = 0, fader = 0, order: string[] = [];
	const next = () => {
		if (!order.length) order = takes("music").sort(() => Math.random() - 0.5);
		tune!.src = order.pop()!;
		tune!.play().catch(() => { /* Trình duyệt chặn tới khi có người bấm: `nudge` gọi lại. */ });
	};
	// Trước lần bấm đầu tiên trình duyệt không cho kêu, nên lần bấm đó đánh thức những gì đang chờ.
	const nudge = () => {
		if (c?.state === "suspended" && bed.name) c.resume();
		if (tune?.paused && want > 0) tune.play().catch(() => {});
	};
	addEventListener("pointerdown", nudge);
	addEventListener("keydown", nudge);

	let waking = false;
	return {
		setVolume(v) {
			volume = Math.min(1, Math.max(0, v || 0));
			if (!c) return;
			out.gain.setTargetAtTime(volume, c.currentTime, 0.015);
			if (volume > 0) { sleepAfter(0); return; }
			// Chờ nhỏ hẳn rồi mới tắt cho khỏi "bụp"; tiếng dở dang bỏ luôn.
			endBed(0.1);
			clearTimeout(timer);
			end = 0;
			timer = window.setTimeout(() => {
				mix.disconnect();
				mix = c!.createGain();
				mix.connect(squeeze);
				c!.suspend();
			}, 200);
		},
		setMusic(v) {
			want = Math.min(1, Math.max(0, v || 0));
			if (want > 0 && !tune) { tune = new Audio(); tune.volume = level = 0; tune.onended = () => setTimeout(() => tune && next(), 1500); next(); }
			clearInterval(fader);
			fader = window.setInterval(() => {
				level += Math.min(0.03, Math.max(-0.03, want - level));
				if (tune) tune.volume = level;
				if (Math.abs(level - want) > 1e-4) return;
				clearInterval(fader);
				if (want || !tune) return;
				tune.pause();
				tune.removeAttribute("src");
				tune.load(); // thả tệp nhạc khỏi bộ nhớ
				tune = null;
			}, 40);
		},
		play(name) {
			const at = performance.now();
			if (volume <= 0 || at - (last.get(name) ?? -1e9) < GAPS[name] * 1000) return;
			last.set(name, at);
			// Tiếng đã cũ thì bỏ, đừng dồn lại kêu một lượt khi trình duyệt cho phép.
			Promise.all([load(name), open().resume()]).then(([list]) => { if (volume > 0 && performance.now() - at < 600) start(list, name, 0, 1, 0); }, () => {});
		},
		typing(people, dt) {
			if (people <= 0 || volume <= 0) return;
			const ready = c?.state === "running" && keys.length > 0;
			keyboard(people, Math.min(dt, 0.25), (wait, gain, pan) => {
				if (ready) start(keys, "key", wait, gain, pan);
				else if (!waking) { waking = true; Promise.all([load("key"), open().resume()]).then(([list]) => { keys = list; }, () => {}).finally(() => { waking = false; }); }
			});
		},
		ambience(hour, on) {
			const name = on && volume > 0 ? bedAt(hour) : "";
			if (name === bed.name) return;
			endBed(on ? 4 : 0.4);
			if (name) startBed(name);
		},
	};
}
