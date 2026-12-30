// Đo từng tiếng trên OfflineAudioContext: đỉnh, hai đầu, tần số, độ to; và kiểm tra tắt tiếng thì không tốn gì.
import { makeBus, makeKeyboard, makeSound, SOUNDS, type Bus } from "../src/sound.ts";

const RATE = 44100, N = 16384;
function fft(re: Float64Array, im: Float64Array) {
	const n = re.length;
	for (let i = 1, j = 0; i < n; i++) {
		let b = n >> 1;
		for (; j & b; b >>= 1) j ^= b;
		j ^= b;
		if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
	}
	for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
		const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), u = i + k, v = u + len / 2;
		const x = re[v] * c - im[v] * s, y = re[v] * s + im[v] * c;
		re[v] = re[u] - x; im[v] = im[u] - y; re[u] += x; im[u] += y;
	}
}
/** Trọng số A: tai nghe kém ở tần số thấp. */
const ear = (f: number) => { const q = f * f; return 1.2589 * (148693636 * q * q) / ((q + 424.36) * Math.sqrt((q + 11599.29) * (q + 544496.41)) * (q + 148693636)); };
function measure(l: Float32Array, r: Float32Array) {
	const d = l.map((v, i) => (Math.abs(v) > Math.abs(r[i]) ? v : r[i]));
	let peak = 0, end = 0, jump = 0;
	d.forEach((v, i) => { peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) > 0.0005) end = i; });
	const start = d.findIndex(v => Math.abs(v) > 0.0005);
	for (let i = 1; i < d.length; i++) jump = Math.max(jump, Math.abs(d[i] - d[i - 1]));
	let loud = 0, sum = 0, all = 0, top = 0, dominant = 0;
	const power = new Float64Array(N / 2);
	for (let at = 0; at === 0 || at + N <= d.length; at += N / 4) {
		const re = new Float64Array(N), im = new Float64Array(N);
		for (let i = 0; i < N; i++) re[i] = d[at + i] ?? 0;
		fft(re, im);
		let e = 0;
		for (let k = 1; k < N / 2; k++) { const p = re[k] ** 2 + im[k] ** 2; power[k] += p; e += p * ear((k * RATE) / N) ** 2; }
		loud = Math.max(loud, (2 * e) / N / N);
	}
	power.forEach((p, k) => { const f = (k * RATE) / N; sum += p * f; all += p; if (p > top) { top = p; dominant = f; } });
	return { peak, start: start / RATE, end: end / RATE, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]), jump, dominant, centroid: sum / all, loud: 10 * Math.log10(loud) };
}
async function render(seconds: number, play: (b: Bus) => void, volume = 1) {
	const c = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), b = makeBus(c);
	b.volume.gain.value = volume;
	play(b);
	const out = await c.startRendering();
	return [out.getChannelData(0), out.getChannelData(1)] as const;
}
const typed = (people: number, seconds: number, fps = 30) => (b: Bus) => { const k = makeKeyboard(); for (let i = 0; i < seconds * fps; i++) k(b, i / fps, people, 1 / fps); };

const rows: Record<string, ReturnType<typeof measure>> = {}, table = document.querySelector<HTMLTableElement>("#table")!;
for (const [name, s] of Object.entries(SOUNDS)) rows[name] = measure(...await render(s.dur + 0.25, b => s.play(b, 0.02)));
for (const n of [1, 3, 8, 15]) rows[`typing ${n}`] = measure(...await render(12, typed(n, 11.5)));
rows["all at once"] = measure(...await render(4, b => { for (const s of Object.values(SOUNDS)) s.play(b, 0.02); typed(9, 3)(b); }));
const keep = (x: number, n = 3) => Number(x.toFixed(n));
table.innerHTML = "<tr><th>tiếng<th>đỉnh<th>bắt đầu s<th>hết s<th>mẫu đầu<th>mẫu cuối<th>nhảy lớn nhất<th>tần số chính<th>trọng tâm phổ<th>độ to dBA</tr>" + Object.entries(rows).map(([n, m]) =>
	`<tr class="${m.peak >= 0.9 || m.first > 0.001 || m.last > 0.001 ? "bad" : ""}"><td>${n}<td>${keep(m.peak)}<td>${keep(m.start)}<td>${keep(m.end, 2)}<td>${keep(m.first, 5)}<td>${keep(m.last, 5)}<td>${keep(m.jump)}<td>${Math.round(m.dominant)}<td>${Math.round(m.centroid)}<td>${keep(m.loud, 1)}</tr>`).join("");

const counts: Record<string, number[]> = {};
for (const n of [1, 3, 8]) for (const fps of [10, 30, 60]) {
	let keys = 0; const k = makeKeyboard(), fake = { c: new OfflineAudioContext(1, 1, RATE), keys: [] } as unknown as Bus;
	const real = AudioScheduledSourceNode.prototype.start;
	AudioBufferSourceNode.prototype.start = function () { keys++; };
	try { fake.mix = fake.c.createGain(); fake.keys = [1, 1, 1, 1].map(() => fake.c.createBuffer(1, 1, RATE)); for (let i = 0; i < 300 * fps; i++) k(fake, 0, n, 1 / fps); } finally { AudioBufferSourceNode.prototype.start = real as never; }
	(counts[`${n} người`] ??= []).push(keep(keys / 300, 2));
}
const silent = measure(...await render(2, b => SOUNDS.bell.play(b, 0.02), 0)).peak;

/** Chạy thật: đếm AudioContext và nút âm thanh được tạo. */
async function live() {
	const made: AudioContext[] = [], Real = window.AudioContext, wait = (s: number) => new Promise(r => setTimeout(r, s * 1000));
	let nodes = 0;
	const start = AudioScheduledSourceNode.prototype.start;
	AudioScheduledSourceNode.prototype.start = function (...a) { nodes++; return start.apply(this, a); };
	const bufferStart = AudioBufferSourceNode.prototype.start;
	AudioBufferSourceNode.prototype.start = function (...a) { nodes++; return bufferStart.apply(this, a); };
	window.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); made.push(this); } };
	const out: Record<string, unknown> = {}, s = makeSound(), since = () => { const n = nodes; nodes = 0; return n; };
	s.setVolume(0); s.bell(); for (let i = 0; i < 90; i++) s.typing(5, 1 / 30);
	out.muted = { contexts: made.length, nodes: since() };
	s.setVolume(0.6); for (let i = 0; i < 90; i++) s.typing(0, 1 / 30);
	out.nobodyTypes = { contexts: made.length, nodes: since() };
	for (let i = 0; i < 5; i++) s.bell();
	await wait(0.4);
	out.fiveBells = { contexts: made.length, state: made[0]?.state, nodes: since() };
	for (let i = 0; i < 60; i++) { s.typing(2, 1 / 30); await wait(1 / 60); }
	out.typing = { nodes: since() };
	s.setVolume(0); await wait(0.4);
	out.mutedAgain = { state: made[0]?.state };
	s.setVolume(0.6); s.click(); await wait(0.3);
	out.back = { state: made[0]?.state, nodes: since() };
	s.setVolume(0); s.setVolume(0.6); s.click(); await wait(0.4);
	out.quickToggle = { state: made[0]?.state, nodes: since() };
	await wait(2.5);
	out.quiet = { state: made[0]?.state, contexts: made.length };
	window.AudioContext = Real;
	return out;
}
document.querySelector("#log")!.textContent = `phím mỗi giây ở 10/30/60 hình: ${JSON.stringify(counts)}\nâm lượng 0, đỉnh: ${silent}`;
const sound = makeSound(), bar = document.querySelector("#play")!;
let people = 0;
for (const name of [...Object.keys(SOUNDS), "typing 0", "typing 1", "typing 3", "typing 8"]) {
	const b = document.createElement("button");
	b.textContent = name;
	b.onclick = () => name.startsWith("typing") ? people = Number(name.slice(7)) : sound[name as keyof typeof SOUNDS]();
	bar.append(b);
}
setInterval(() => sound.typing(people, 1 / 30), 1000 / 30);
Object.assign(window, { rows, live, ready: true });
