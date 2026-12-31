// Bắt cú giật trên file exe thật, với phiên giả trong thư mục riêng (không đụng phiên thật, không thông báo): node tools/giat.mjs <file.exe> <kết quả.json> [cổng] [cảnh,cảnh | mayban | lau] [--vet] [--card] [--lau=số phút]
// Exe phải dựng bằng build-test.sh. Cửa sổ mở phía sau, không giành bàn phím. `--vet` ghi thêm vết hiệu năng, in thủ phạm của từng khung dài; `--card` thêm cảnh card màn hình bận; `mayban` và `lau` bỏ qua các cảnh khác.
import { execFile, spawn } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { chromium } from "playwright-core";
const [exe, out, port = "9341", only = ""] = process.argv.slice(2).filter(a => !a.startsWith("--")), deep = process.argv.includes("--vet");
const root = mkdtempSync(join(tmpdir(), "giat-")), claude = join(root, "claude"), office = join(root, "ClaudeOffice"), cwd = n => `D:\\Thu\\du-an-${n % 4}`;
for (const d of [join(claude, "sessions"), office]) mkdirSync(d, { recursive: true });
writeFileSync(join(office, "tat-thong-bao"), "");
const sleep = ms => new Promise(r => setTimeout(r, ms)), staff = new Map(), busy = new Set();
const line = (n, o, intern) => appendFileSync(logOf(n, intern), JSON.stringify({ timestamp: new Date().toISOString(), ...o }) + "\n");
const dirOf = n => join(claude, "projects", cwd(n).replace(/[^A-Za-z0-9]/g, "-"));
const logOf = (n, i) => i ? join(dirOf(n), `phien-${n}`, "subagents", `agent-${n}-${i}.jsonl`) : join(dirOf(n), `phien-${n}.jsonl`);
let serial = 0;
const words = k => `Đã sửa **phần ${k}** trong \`gio-hang.ts\`.\n\n- Dòng một nói về tính tiền\n- Dòng hai nói về giảm giá\n\n\`\`\`ts\nconst tong = mon.reduce((n, m) => n + m.gia, 0);\n\`\`\`\n`;
/** Một bước làm việc: lời nói, gọi công cụ, kết quả. */
function work(n, intern) {
	const id = `t${++serial}`, file = `${cwd(n)}\\src\\file-${serial % 7}.ts`, [name, input] = [["Edit", { file_path: file, old_string: "a\nb\nc", new_string: "a\nd\nc" }], ["Read", { file_path: file }], ["Bash", { command: "npm test" }], ["WebSearch", { query: "lịch đặt hàng" }]][serial % 4];
	line(n, { type: "assistant", uuid: `a${serial}`, message: { model: "claude-opus-5-6", usage: { input_tokens: 9000 + serial * 40, output_tokens: 300 }, content: [{ type: "text", text: words(serial) }, { type: "tool_use", id, name, input }] } }, intern);
	setTimeout(() => { if (staff.has(n)) line(n, { type: "user", uuid: `r${serial}`, message: { content: [{ type: "tool_result", tool_use_id: id, content: "xong\n".repeat(30) }] } }, intern); }, 700);
}
function status(n, s) { const p = staff.get(n); writeFileSync(join(claude, "sessions", `${p.pid}.json`), JSON.stringify({ pid: p.pid, sessionId: `phien-${n}`, cwd: cwd(n), startedAt: 1000 + n, kind: "interactive", entrypoint: "cli", name: `Việc số ${n}`, status: s, statusUpdatedAt: Date.now(), promptedAt: Date.now() - 60_000 })); busy[s === "busy" ? "add" : "delete"](n); }
function come(n, turns = 40) {
	mkdirSync(join(dirOf(n), `phien-${n}`, "subagents"), { recursive: true });
	staff.set(n, spawn("ping", ["-n", "99999", "127.0.0.1"], { stdio: "ignore", windowsHide: true }));
	for (let i = 0; i < turns; i++) { line(n, { type: "user", uuid: `u${++serial}`, origin: { kind: "human" }, message: { content: `Làm giúp phần ${i}` } }); work(n); }
	status(n, "busy");
}
const go = n => { staff.get(n).kill(); staff.delete(n); busy.delete(n); };
function intern(n, i) { const p = logOf(n, i); writeFileSync(p.replace(".jsonl", ".meta.json"), JSON.stringify({ agentType: "Explore", description: "Tìm chỗ dùng giỏ hàng" })); work(n, i); }

for (let i = 1; i <= 5; i++) come(i);
const app = spawn(exe, ["--tu-dong"], { stdio: "ignore", env: { ...process.env, CLAUDE_CONFIG_DIR: claude, LOCALAPPDATA: root } });
app.on("exit", (c, k) => console.log("app thoát", c, k, new Date().toLocaleTimeString()));
const report = {};
let tones = null;
let beat;
try {
	let b;
	for (let i = 0; !b; i++) { await sleep(500); b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(e => { if (i > 40) throw e; }); }
	let p;
	while (!(p = b.contexts()[0].pages()[0])) await sleep(200);
	p.on("pageerror", e => console.log("LỖI", e.message));
	p.on("console", m => { if (m.text().startsWith("không thấy")) console.log(m.text()); });
	await p.waitForFunction(() => window.office).catch(() => p.waitForFunction(() => window.office));
	const cdp = await b.newBrowserCDPSession(), own = await p.context().newCDPSession(p);
	/** Trang tưởng mình đang được nhìn thấy, và ghi lại từng khung hình. */
	const watch = () => p.evaluate(async () => {
		while (!window.office) await new Promise(r => setTimeout(r, 50));
		const calls = window.__TAURI_INTERNALS__.callbacks, g = window.giat = { frames: [], events: 0, bytes: 0, seen: true, raw: null };
		const hear = f => e => { if (e?.event === "office") { g.events++; g.bytes += JSON.stringify(e.payload).length; g.raw = e.payload; e.payload.visible ||= g.seen; } return f(e); };
		for (const [id, f] of calls) calls.set(id, hear(f));
		g.show = on => { g.seen = on; for (const f of calls.values()) if (g.raw) f({ event: "office", payload: { ...g.raw } }); };
		const raf = requestAnimationFrame.bind(window), r = office.renderer, render = r.render;
		let drew = 0, spent = 0;
		r.render = function (...a) { const t = performance.now(); render.apply(this, a); drew++; spent += performance.now() - t; };
		window.requestAnimationFrame = f => raf(t => { drew = spent = 0; const a = performance.now(); f(t); if (drew) g.frames.push([t, performance.now() - a, spent, a - t]); });
		document.addEventListener("visibilitychange", () => console.warn("ẩn", document.hidden));
	});
	await watch();
	await p.evaluate(() => { const i = window.__TAURI_INTERNALS__; return i.invoke("office").then(o => { giat.raw = o; giat.show(true); }); });
	beat = setInterval(() => { const l = [...busy]; if (l.length) work(l[serial % l.length]); }, 1500);
	const at = (l, q) => l.length ? l.toSorted((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * q))] : 0, r1 = v => Math.round(v * 10) / 10;
	async function scene(name, secs, act = async () => {}) {
		if (only && !name.startsWith("lau") && !only.split(",").includes(name)) { if (act !== weigh) await act(); await sleep(500); return; }
		const stream = deep && await trace();
		await p.evaluate(() => { giat.frames.length = giat.events = giat.bytes = 0; });
		const { metrics: m0 } = await own.send("Performance.getMetrics"), t0 = Date.now();
		await act();
		await sleep(Math.max(0, secs * 1000 - (Date.now() - t0)));
		const { metrics: m1 } = await own.send("Performance.getMetrics"), m = k => (m1.find(x => x.name === k).value - m0.find(x => x.name === k).value) * 1000 / (Date.now() - t0) * 100;
		await own.send("HeapProfiler.collectGarbage"); // heap sau khi dọn rác mới biết có rò hay không
		const g = await p.evaluate(() => ({ f: giat.frames, events: giat.events, bytes: giat.bytes, mem: { ...office.renderer.info.memory, programs: office.renderer.info.programs.length, tri: office.renderer.info.render.triangles, calls: office.renderer.info.render.calls, heap: Math.round(performance.memory.usedJSHeapSize / 1e6) } }));
		const gaps = g.f.slice(1).map((x, i) => x[0] - g.f[i][0]), js = g.f.map(x => x[1]);
		const row = report[name] = { khung: g.f.length, "gap50": r1(at(gaps, .5)), "gap95": r1(at(gaps, .95)), "gap99": r1(at(gaps, .99)), gapMax: r1(Math.max(0, ...gaps)), ">45": gaps.filter(x => x > 45).length, ">60": gaps.filter(x => x > 60).length, js50: r1(at(js, .5)), js99: r1(at(js, .99)), jsMax: r1(Math.max(0, ...js)), ve50: r1(at(g.f.map(x => x[2]), .5)), veMax: r1(Math.max(0, ...g.f.map(x => x[2]))), "luong%": r1(m("TaskDuration")), "bocuc%": r1(m("LayoutDuration") + m("RecalcStyleDuration")), tin: g.events, KB: Math.round(g.bytes / 1024), ...g.mem };
		console.log(name, JSON.stringify(row));
		// Bộ tô mới biên dịch giữa chừng là một cú khựng: nói rõ của ai.
		const keys = await p.evaluate(() => office.renderer.info.programs.map(x => `${x.name} ${x.type} ${x.cacheKey.slice(-160)}`));
		if (tones) for (const k of keys) if (!tones.has(k)) console.log("  bộ tô mới:", k.replace(/\s+/g, " "));
		tones = new Set(keys);
		if (stream) await stream(name);
	}
	await own.send("Performance.enable");
	async function trace() {
		await cdp.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["devtools.timeline", "toplevel", "disabled-by-default-v8.cpu_profiler", "v8", "disabled-by-default-devtools.timeline"], excludedCategories: ["*"] } });
		return async name => {
			const done = new Promise(r => cdp.once("Tracing.tracingComplete", r));
			await cdp.send("Tracing.end");
			const { stream } = await done;
			let s = "";
			for (;;) { const c = await cdp.send("IO.read", { handle: stream, size: 1 << 20 }); s += c.base64Encoded ? Buffer.from(c.data, "base64").toString() : c.data; if (c.eof) break; }
			blame(name, JSON.parse(s).traceEvents);
		};
	}
	/** Mỗi việc dài trên luồng chính: gồm những gì, hàm nào chiếm lâu nhất. */
	function blame(name, ev) {
		const main = ev.find(e => e.name === "FunctionCall"), nodes = new Map(), samples = [];
		if (!main) return;
		const mine = ev.filter(e => e.pid === main.pid);
		for (const c of mine.filter(e => e.name === "ProfileChunk").sort((a, b) => a.ts - b.ts)) {
			const { cpuProfile, timeDeltas } = c.args.data;
			for (const n of cpuProfile?.nodes ?? []) nodes.set(n.id, n);
			let last = samples.at(-1)?.t ?? mine.find(e => e.name === "Profile").args.data.startTime;
			(cpuProfile?.samples ?? []).forEach((id, i) => samples.push({ t: last += timeDeltas[i], id, d: timeDeltas[i] }));
		}
		const path = id => { const l = []; for (let n = nodes.get(id); n; n = nodes.get(n.parent)) l.push(n.callFrame.functionName || `?${n.callFrame.lineNumber ?? ""}`); return l; };
		const tasks = mine.filter(e => e.tid === main.tid && e.ph === "X" && e.dur > 12_000 && ["RunTask", "ThreadControllerImpl::RunTask"].includes(e.name)).sort((a, b) => b.dur - a.dur).slice(0, 8);
		for (const t of tasks) {
			const inside = mine.filter(e => e.tid === t.tid && e.ph === "X" && e !== t && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur && e.dur > 1500 && !/RunTask|Profile/.test(e.name)), self = new Map(), whole = new Map();
			for (const s of samples) if (s.t >= t.ts && s.t <= t.ts + t.dur) { const l = path(s.id); self.set(l[0], (self.get(l[0]) ?? 0) + s.d); for (const f of new Set(l)) whole.set(f, (whole.get(f) ?? 0) + s.d); }
			const top = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(", ");
			console.log(`  [${name}] ${(t.dur / 1000).toFixed(1)} ms @${((t.ts - mine[0].ts) / 1e6).toFixed(2)}s: ${inside.sort((a, b) => b.dur - a.dur).slice(0, 5).map(e => `${e.name} ${(e.dur / 1000).toFixed(1)}`).join(", ")}\n      riêng: ${top(self)}\n      gộp: ${top(whole)}`);
		}
		const all = new Map(), len = samples.reduce((n, s) => n + s.d, 0);
		for (const s of samples) { const f = nodes.get(s.id)?.callFrame.functionName || "?"; all.set(f, (all.get(f) ?? 0) + s.d); }
		console.log(`  [${name}] cả cảnh: ${[...all].filter(([k]) => k !== "(idle)" && k !== "(program)").sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => `${k} ${(v / len * 100).toFixed(2)}%`).join(", ")}`);
	}
	/** CPU, GPU, RAM thật của mọi tiến trình trong 14 giây. */
	const weigh = () => new Promise(r => execFile("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "tools/measure.ps1", "-Seconds", "14", "-Name", basename(exe, ".exe")], (_, o) => { console.log(o.trim()); r(); }));
	await sleep(4000);
	// Chỉ đo cảnh máy bận: khỏi diễn các cảnh kia.
	if (only !== "mayban" && only !== "lau") {
	await scene("yen5", 15);
	await scene("toi", 20, async () => { for (let n = 6; n <= 12; n++) { come(n); await sleep(1500); } });
	await scene("yen12", 24, weigh);
	await scene("thuctap", 15, async () => { for (let k = 1; k <= 3; k++) for (const n of [1, 6, 9]) { intern(n, k); await sleep(400); } });
	await scene("ve", 15, async () => { for (const n of [10, 11, 12]) { status(n, "idle"); await sleep(500); go(n); await sleep(1500); } });
	await scene("doibuoi", 16, async () => { for (const k of ["night", "day", "dusk", "auto"]) { await p.evaluate(k => { const m = document.querySelectorAll(".menu, [popover]"); for (const x of m) for (const b of x.querySelectorAll("button")) if ({ night: /đêm/i, day: /^(Ban )?ngày|^Trưa/i, dusk: /^Chiều|Hoàng hôn/, auto: /giờ thật|Tự/i }[k].test(b.textContent.trim())) return b.click(); console.warn("không thấy nút buổi " + k); }, k); await sleep(3500); } });
	await scene("tinlientuc", 15, async () => { for (let i = 0; i < 60; i++) { work(1 + i % 9); await sleep(200); } });
	await scene("trochuyen", 15, async () => { await p.evaluate(() => office.select("phien-1")); await sleep(2500); for (let i = 0; i < 40; i++) { await p.evaluate(i => { const e = document.querySelector(".talk").closest("[class*=page], section, div"); for (let q = e; q; q = q.parentElement) if (q.scrollHeight > q.clientHeight + 50) { q.scrollTop += (i < 20 ? -400 : 400); break; } }, i); if (i % 4 === 0) work(1); await sleep(200); } });
	await scene("ngoichat", 24, weigh);
	await scene("nguoikhac", 10, async () => { for (const n of [2, 3, 4, 1]) { await p.evaluate(n => office.select(`phien-${n}`), n); await sleep(2000); } await p.evaluate(() => office.select(null)); });
	await scene("doico", 6, async () => { for (let i = 0; i < 24; i++) { await own.send("Emulation.setDeviceMetricsOverride", { width: 1200 + i * 25, height: 760 + i * 8, deviceScaleFactor: 0, mobile: false }); await sleep(120); } await own.send("Emulation.clearDeviceMetricsOverride"); });
	// Thu nhỏ thật 14 giây (quá 10 giây là app trả bớt bộ nhớ), rồi hiện lại phía sau, không giành bàn phím.
	const wnd = n => new Promise(r => execFile("powershell", ["-NoProfile", "-c", `Add-Type -Name W -Namespace G -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);'; [G.W]::ShowWindow((Get-Process -Id ${app.pid}).MainWindowHandle, ${n})`], r));
	await scene("hienlai", 26, async () => { await p.evaluate(() => { giat.seen = false; }); await wnd(7); for (let i = 0; i < 10; i++) { work(1 + i % 5); await sleep(1400); } console.log("  vẽ lúc ẩn:", await p.evaluate(() => { const n = giat.frames.length; giat.frames.length = 0; return n; })); await wnd(4); await p.evaluate(() => { giat.show(true); }); });
	}
	// Máy đang bận hết nhân (dựng chương trình, game): app có còn được chia phần không.
	const burn = "const e = Date.now() + 12000; while (Date.now() < e);"; // mỗi nhân một tiến trình riêng: worker_threads không chiếm hết được máy
	if (only !== "lau") await scene("mayban", 12, async () => { const c = cpus(); for (let i = 0; i < c.length; i++) spawn(process.execPath, ["-e", burn], { stdio: "ignore", windowsHide: true }); await sleep(11_000); const d = cpus().map((x, i) => { const t = o => Object.values(o.times).reduce((a, b) => a + b), all = t(x) - t(c[i]); return 1 - (x.times.idle - c[i].times.idle) / all; }); console.log("  cả máy bận", Math.round(d.reduce((a, b) => a + b) / d.length * 100) + "%"); });
	// Card màn hình cũng bận: một trang ẩn vẽ nặng liên tục.
	if (process.argv.includes("--card")) await scene("cardban", 10, async () => {
		const e = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), q = await e.newPage({ viewport: { width: 1920, height: 1080 } });
		await q.setContent("<canvas width=1920 height=1080>");
		await q.evaluate(() => { const g = document.querySelector("canvas").getContext("webgl2"), p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, "#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0,1);}"], [g.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;out vec4 c;void main(){float a=gl_FragCoord.x;for(int i=0;i<3000;i++)a=sin(a*1.1+float(i));c=vec4(a);}"]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); } g.linkProgram(p); g.useProgram(p); window.n = 0; const go = () => { for (let i = 0; i < 6; i++) g.drawArrays(g.TRIANGLES, 0, 3); n++; requestAnimationFrame(go); }; go(); });
		await sleep(8000);
		console.log("  trang nặng vẽ", await q.evaluate(() => n / 8), "hình/giây");
		await e.close();
	});
	const long = process.argv.find(a => a.startsWith("--lau="));
	if (long) for (let i = 0; i < +long.slice(6); i++) await scene(`lau${i}`, 60, async () => { if (i % 2) { const n = 20 + i; come(n, 5); intern(n, 1); await sleep(20_000); status(n, "idle"); go(n); } else await p.evaluate(i => office.select(i % 4 ? "phien-1" : null), i); });
	writeFileSync(out, JSON.stringify(report, null, 1));
} catch (e) {
	console.log(e);
	process.exitCode = 1;
} finally {
	clearInterval(beat);
	for (const c of staff.values()) c.kill();
	app.kill();
	await sleep(1500);
	rmSync(root, { recursive: true, force: true, maxRetries: 5 });
	process.exit();
}
