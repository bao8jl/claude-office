// Chụp một trang của dev server: node tools/shot.mjs <url> <file.png> [chờ ms] [rộng] [cao] [js chạy trước khi chụp]
import { chromium } from "playwright-core";
const [url, out, wait = "2500", w = "1280", h = "800", js] = process.argv.slice(2);
const b = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
	const p = await b.newPage({ viewport: { width: +w, height: +h } });
	p.on("console", m => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 400)));
	p.on("pageerror", e => console.log("LỖI", e.message, (e.stack ?? "").split("\n")[1] ?? ""));
	await p.goto(url);
	await p.waitForTimeout(+wait);
	if (js) console.log(JSON.stringify(await p.evaluate(js)));
	if (js) await p.waitForTimeout(400);
	await p.screenshot({ path: out, omitBackground: true });
} finally { await b.close(); }
