// Nút nghe từng tiếng, bảng đo từng tệp sau khi trình duyệt giải nén, `mixdown()` dựng cả bản phối ngoại tuyến (không ra loa) và `live()` chạy thử thật.
import type { SoundName } from "../src/contract.ts";
import { dip, makeMixer } from "../src/mix.ts";
import { GAPS, makeKeyboard, makeSound, PAD, takes } from "../src/sound.ts";

const RATE = 48000, BEDS = ["morning", "day", "night"], db = (x: number) => (20 * Math.log10(Math.max(x, 1e-9))).toFixed(1);
const $ = (id: string) => document.getElementById(id)!;
const button = (at: string, text: string, go: () => void) => { const b = document.createElement("button"); b.textContent = text; b.onclick = go; $(at).append(b); };
const wait = (s: number) => new Promise(r => setTimeout(r, s * 1000));

const sound = makeSound();
let people = 0;
for (const n of Object.keys(GAPS) as SoundName[]) button("play", n, () => sound.play(n));
for (const n of [0, 1, 3, 8]) button("type", `${n} người`, () => { people = n; });
for (const [n, h] of [["sáng 7 giờ", 7], ["trưa 12 giờ", 12], ["đêm 21 giờ", 21], ["tắt", -1]] as const) button("bed", n, () => sound.ambience(h, h >= 0));
$("volume").oninput = e => sound.setVolume(+(e.target as HTMLInputElement).value);
$("music").oninput = e => sound.setMusic(+(e.target as HTMLInputElement).value);
setInterval(() => sound.typing(people, 1 / 30), 1000 / 30);

/** Lọc trọng số K: tai người nghe to nhỏ ra sao. */
const weigh = (o: BaseAudioContext, s: AudioNode) => s.connect(new IIRFilterNode(o, { feedforward: [1.53512485958697, -2.69169618940638, 1.19839281085285], feedback: [1, -1.69065929318241, 0.73248077421585] }))
	.connect(new IIRFilterNode(o, { feedforward: [1, -2, 1], feedback: [1, -1.99004745483398, 0.99007225036621] }));
/** Độ to có trọng số K (như LUFS): đoạn 0,1 giây to nhất và cả tệp. */
async function measure(url: string, name: string) {
	const raw = await (await fetch(url)).arrayBuffer(), size = raw.byteLength;
	const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(raw), d = b.getChannelData(0);
	const o = new OfflineAudioContext(1, b.length, RATE), s = new AudioBufferSourceNode(o, { buffer: b });
	weigh(o, s).connect(o.destination);
	s.start();
	const k = (await o.startRendering()).getChannelData(0), n = RATE / 10;
	let sum = 0, most = 0, all = 0, peak = 0;
	for (let i = 0; i < k.length; i++) { const p = k[i] ** 2; all += p; sum += p - (i >= n ? k[i - n] ** 2 : 0); most = Math.max(most, sum); peak = Math.max(peak, Math.abs(d[i])); }
	const row = { file: url.split("/").pop()!.split("?")[0], sec: +b.duration.toFixed(3), kb: +(size / 1024).toFixed(1), loud: +(10 * Math.log10(most / n + 1e-12) - 0.691).toFixed(1), whole: +(10 * Math.log10(all / k.length + 1e-12) - 0.691).toFixed(1), peak: +db(peak), first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]), seam: "" };
	if (BEDS.includes(name)) {
		// Mối nối: 0,1 giây quanh điểm quay lại phải trùng khớp với 0,1 giây quanh điểm bắt đầu.
		const from = Math.round(PAD * RATE), to = Math.round((b.duration - PAD) * RATE), m = 4000;
		let diff = 0, rms = 0;
		for (let i = -m; i < m; i++) { diff += (d[from + i] - d[to + i]) ** 2; rms += d[from + i] ** 2; }
		row.seam = `lệch ${db(Math.sqrt(diff / rms))} dB, nhảy ${(Math.abs(d[to - 1] - d[from]) / Math.sqrt(rms / m / 2)).toFixed(2)} lần mức nền`;
	}
	return row;
}
const rows: Awaited<ReturnType<typeof measure>>[] = [];
for (const n of [...Object.keys(GAPS), "key", ...BEDS, "music"]) for (const url of takes(n)) {
	const r = await measure(url, n);
	rows.push(r);
	button("files", r.file, () => new Audio(url).play());
}
$("table").innerHTML = "<tr><th>tệp<th>giây<th>KB<th>to nhất<th>cả tệp<th>đỉnh<th>mẫu đầu<th>mẫu cuối<th>mối nối</tr>" + rows.map(r => `<tr class="${r.peak > -3 || (!r.seam && Math.max(r.first, r.last) > 0.003) ? "bad" : ""}"><td>${r.file}<td>${r.sec}<td>${r.kb}<td>${r.loud}<td>${r.whole}<td>${r.peak}<td>${r.first.toFixed(4)}<td>${r.last.toFixed(4)}<td>${r.seam}</tr>`).join("");

/** Bản phối 16 giây qua đúng đường tiếng của app: nhạc chạy suốt, chuông ở giây 6; `crowded` thì thêm tám bàn phím và mọi tiếng báo cùng lúc. */
async function mixdown(volume: number, music: number, o: { bed?: string; crowded?: boolean; only?: "music" | "bell" } = {}) {
	const c = new OfflineAudioContext(2, 16 * RATE, RATE), m = makeMixer(c, volume);
	const from = async (name: string, to: AudioNode, at = 0, i = 0) => { const s = new AudioBufferSourceNode(c, { buffer: await c.decodeAudioData(await (await fetch(takes(name)[i])).arrayBuffer()) }); s.connect(to); s.start(at); return s.buffer!.duration; };
	m.music.gain.value = music;
	if (o.only !== "bell") await from("music", m.music);
	if (o.bed) await from(o.bed, m.out);
	const long = o.only === "music" ? (await c.decodeAudioData(await (await fetch(takes("bell")[0])).arrayBuffer())).duration : await from("bell", m.squeeze, 6);
	dip(m.duck.gain, 6, Math.min(2.5, long));
	if (o.crowded) {
		for (const n of ["done", "error", "bark", "meow", "door"]) await from(n, m.squeeze, 6);
		for (let t = 0; t < 15; t += 0.12) for (let k = 0; k < 3; k++) await from("key", m.squeeze, t + k * 0.03, Math.floor(Math.random() * 8));
	}
	const out = await c.startRendering(), w = new OfflineAudioContext(1, out.length, RATE), s = new AudioBufferSourceNode(w, { buffer: out });
	weigh(w, s).connect(w.destination); s.start();
	const k = (await w.startRendering()).getChannelData(0), loud = (a: number, b: number) => { let e = 0; for (let i = a * RATE; i < b * RATE; i++) e += k[i | 0] ** 2; return +(10 * Math.log10(e / ((b - a) * RATE) + 1e-12) - 0.691).toFixed(1); };
	let peak = 0;
	for (const ch of [0, 1]) for (const x of out.getChannelData(ch)) peak = Math.max(peak, Math.abs(x));
	return { truoc: loud(2, 6), lucChuong: loud(6.2, 6.2 + Math.min(2, long - 0.2)), sau: loud(12, 16), dinh: +db(peak) };
}

/** Chạy thật với AudioContext thật: đếm số tiếng phát ra, đo mức ra loa, và xem loa có ngủ không. */
async function live() {
	const Real = window.AudioContext, made: AudioContext[] = [], meters: AnalyserNode[] = [], tunes: HTMLAudioElement[] = [], RealAudio = window.Audio;
	let started = 0;
	const begin = AudioBufferSourceNode.prototype.start, link = AudioNode.prototype.connect;
	AudioBufferSourceNode.prototype.start = function (...a) { started++; return begin.apply(this, a); };
	AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode, ...a: number[]) { if (to instanceof AudioDestinationNode && made.includes(this.context as AudioContext)) { const m = new AnalyserNode(this.context, { fftSize: 32768 }); meters.push(m); link.call(this, m); } return link.call(this, to, ...a); } as never;
	window.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); made.push(this); } };
	window.Audio = class extends RealAudio { constructor() { super(); tunes.push(this); } };
	const s = makeSound(), out: Record<string, unknown> = {}, count = () => { const n = started; started = 0; return n; };
	const level = () => { const d = new Float32Array(32768); meters[0]?.getFloatTimeDomainData(d); return db(Math.max(...d.map(Math.abs))); };
	s.setVolume(0); s.play("bell"); s.ambience(12, true); for (let i = 0; i < 90; i++) s.typing(5, 1 / 30);
	out.tatTieng = { loa: made.length, tieng: count() };
	s.setVolume(0.5); for (let i = 0; i < 5; i++) s.play("bell");
	await wait(0.6);
	out.namChuongCungLuc = { tieng: count(), dinh: level(), loa: made[0]?.state };
	await wait(2);
	const each: Record<string, unknown> = {};
	for (const n of Object.keys(GAPS) as SoundName[]) { if (n === "bell") continue; s.play(n); await wait(0.65); each[n] = [count(), level()]; }
	out.tungTieng = each;
	await wait(5);
	for (let i = 0; i < 120; i++) { s.typing(8, 1 / 30); await wait(1 / 60); }
	out.go = { tieng: count(), dinh: level() };
	await wait(3);
	out.im = made[0].state;
	for (const h of [7, 12, 21]) { s.ambience(h, true); s.ambience(h, true); await wait(6); out[`nen${h}`] = { tieng: count(), dinh: level(), loa: made[0].state }; }
	s.ambience(21, false); await wait(3.2);
	out.anApp = made[0].state;
	s.ambience(21, true); await wait(0.2); s.setVolume(0); await wait(0.6);
	out.tatHan = made[0].state;
	s.setVolume(0.5); s.setMusic(0.5); await wait(3);
	out.nhac = { dangPhat: tunes[0] && !tunes[0].paused, giay: tunes[0]?.currentTime };
	// Tua nhanh tới hết bản: máy chủ trong app không cho nhảy thẳng tới cuối tệp.
	const first = tunes[0].src; tunes[0].playbackRate = 12; await wait(9);
	out.sangBan = { doiBan: tunes[0].src !== first, dangPhat: !tunes[0].paused };
	s.setMusic(0); await wait(2);
	out.tatNhac = { conTep: tunes[0].hasAttribute("src") };
	const keys: Record<string, number[]> = {};
	for (const n of [1, 3, 8]) keys[n] = [10, 30, 60].map(fps => { let hits = 0; const k = makeKeyboard(); for (let i = 0; i < 300 * fps; i++) k(n, 1 / fps, () => hits++); return +(hits / 300).toFixed(2); });
	out.phimMoiGiay = keys;
	window.AudioContext = Real; window.Audio = RealAudio; AudioBufferSourceNode.prototype.start = begin; AudioNode.prototype.connect = link;
	return out;
}
Object.assign(window, { rows, live, mixdown, ready: true });
