// Xem hàm nào tốn CPU trong bản thử đang chạy.
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9333"), p = b.contexts()[0].pages()[0], c = await b.contexts()[0].newCDPSession(p);
if (process.argv[2]) await p.evaluate(process.argv[2]);
await c.send("Profiler.enable"); await c.send("Profiler.setSamplingInterval", { interval: 200 }); await c.send("Profiler.start");
await p.waitForTimeout(4000);
const { profile } = await c.send("Profiler.stop");
const self = new Map(), byId = new Map(profile.nodes.map(n => [n.id, n]));
profile.samples.forEach((s, i) => { const f = byId.get(s).callFrame, k = `${f.functionName || "?"} ${f.url.split("/").pop()}:${f.lineNumber}:${f.columnNumber}`; self.set(k, (self.get(k) ?? 0) + profile.timeDeltas[i]); });
const total = profile.endTime - profile.startTime;
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log((v / total * 100).toFixed(2) + "%", k);
process.exit(0);
