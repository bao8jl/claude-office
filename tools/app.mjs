// Điều khiển file exe thật để kiểm tra (cổng gỡ lỗi chỉ mở khi chạy lệnh này): node tools/app.mjs <ảnh.png> [js] [chờ ms]
import { chromium } from "playwright-core";
const [out, js, wait = "600"] = process.argv.slice(2);
const b = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.CONG ?? 9333}`);
const p = b.contexts()[0].pages()[0];
if (js) console.log(JSON.stringify(await p.evaluate(js)));
await p.waitForTimeout(+wait);
if (out && out !== "-") await p.screenshot({ path: out });
process.exit(0);
