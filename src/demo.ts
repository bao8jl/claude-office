// Nhân viên giả cho chế độ Xem thử: đổi việc liên tục để xem được mọi trạng thái trong vài phút.
import type { ChatPage, DemoView, Effort, Late, Message, Model, Part, Project } from "./contract.ts";
import { t } from "./i18n.ts";
import type { Action, Done, Intern, Worker } from "./types.ts";

const JOBS = [
	{ project: "tiem-banh", title: "Làm trang đặt bánh sinh nhật", files: ["gio-hang.ts", "banh-kem.css", "don-hang.ts"], reply: "Trang đặt bánh **đã chạy được** từ đầu tới cuối.\n\n- Khách chọn cỡ bánh, màu kem và lời chúc.\n- Đơn mới hiện ngay trong trang quản lý.\n\nCòn thiếu: chưa thử trên điện thoại thật." },
	{ project: "so-tay-tu-vung", title: "Thêm ôn từ vựng mỗi ngày", files: ["the-tu.ts", "lich-on.ts", "am-thanh.ts"], reply: "## Đã thêm lịch ôn\n\nTừ nào sếp hay quên sẽ quay lại sớm hơn.\n\n1. Từ mới hiện lại sau một ngày.\n2. Nhớ đúng thì giãn ra ba ngày, rồi một tuần.\n\nMuốn đổi số ngày thì sửa `lich-on.ts`." },
	{ project: "ban-do-quan-ca-phe", title: "Sửa bản đồ bị trống khi mở lần đầu", files: ["ban-do.ts", "quan-gan-day.ts", "bo-loc.ts"], reply: "Bản đồ trống vì trang vẽ **trước khi** có vị trí. Tôi đã cho nó chờ vị trí rồi mới vẽ.\n\nĐã mở thử năm lần, lần nào cũng hiện đủ quán." },
	{ project: "tiem-banh", title: "Viết thư báo đơn đã giao", files: ["thu-bao.ts", "mau-thu.html"], reply: "Thư báo giao bánh đã xong, có tên khách và giờ giao." },
	{ project: "so-tay-tu-vung", title: "Dọn lại phần đăng nhập", files: ["dang-nhap.ts", "tai-khoan.ts"], reply: "Đã gộp hai chỗ đăng nhập làm một, **không đổi gì** với người dùng." },
	{ project: "ban-do-quan-ca-phe", title: "Lọc quán theo giờ mở cửa", files: ["gio-mo-cua.ts", "bo-loc.ts"], reply: "Bộ lọc giờ mở cửa đã chạy đúng, kể cả quán mở qua đêm." },
];
const SAY: Record<Action, string[]> = {
	think: ["Đang suy nghĩ cách làm", "Đang lên danh sách việc"],
	read: ["Đang đọc file *", "Đang tìm trong các file", "Đang xem lịch sử thay đổi"],
	write: ["Đang sửa file *", "Đang viết file *"],
	command: ["Đang chạy kiểm tra", "Đang dựng chương trình", "Đang cài thêm đồ nghề"],
	web: ["Đang tìm trên mạng: cách làm lịch đặt hàng", "Đang đọc trang hướng dẫn"],
	delegate: ["Đang giao việc cho thực tập sinh"],
	wait: ["Xin phép sửa file *", "Hỏi sếp: Nút đặt bánh để màu cam hay màu xanh?", "Xin phép chạy kiểm tra"],
	error: ["Vừa gặp lỗi khi chạy kiểm tra", "Lệnh vừa chạy bị lỗi"],
	idle: ["Đang rảnh"],
	unknown: ["Không rõ đang làm gì"],
};
const INTERNS = [
	{ kind: "Explore", job: "Tìm mọi chỗ dùng giỏ hàng" }, { kind: "general-purpose", job: "Viết kiểm tra cho phần giờ giấc" },
	{ kind: "Plan", job: "Lên các bước dọn mã cũ" }, { kind: "general-purpose", job: "Soát lại chữ trên màn hình" },
];
const ASKS = ["Làm giúp phần này trước nhé", "Chỗ này còn lỗi, xem lại", "Thêm giúp vài dòng hướng dẫn", "Dọn lại cho gọn", "Chạy thử rồi báo kết quả"];
const MODELS = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-fable-5-2", "claude-haiku-5-5-20260801"];
const ABOUT = ["Giỏi việc khó, nghĩ kỹ", "Nhanh mà vẫn chắc tay, hợp việc hằng ngày", "Mạnh nhất, tốn hạn mức nhất", "Nhanh nhất, hợp việc nhỏ"];
const ANSWERS = [
	"Dạ sếp, em ghi vào sổ rồi. Sổ để đâu thì em đang tìm.",
	"Rõ thưa sếp! Pha xong ly cà phê này là em làm **liền**.",
	"Em làm xong từ hôm qua rồi, tại sếp chưa hỏi thôi.",
	"Sếp nói chí phải. Em xin phép gật đầu thêm lần nữa.",
	"Việc này dễ, khó là con mèo đang nằm trên bàn phím của em.",
];
// Cả phòng rút chung một xấp bài, nên trạng thái hiếm vẫn chắc chắn tới lượt.
const DECK: Action[] = ["think", "think", "read", "read", "read", "write", "write", "write", "write", "command", "command", "web", "delegate", "delegate", "wait", "error", "idle", "idle", "idle", "unknown"];
const OPENING: Action[] = ["write", "idle", "delegate", "wait", "read"];
const APPS = ["rscode", "vscode", "cli", "desktop"] as const;
const MIN = 60_000;

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const between = (a: number, b: number) => a + Math.random() * (b - a);

// Trò chuyện giả: đủ mọi loại mẩu tin. Hình, tiếng, phim đều nhỏ xíu và nằm sẵn ở đây, không tải từ mạng.
const picture = (name: string, a: string, b: string): Part => ({ kind: "media", type: "image", name, src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300"><rect width="480" height="300" fill="${a}"/><circle cx="350" cy="90" r="46" fill="#fff6e9"/><path d="M0 300V220l110-90 100 80 90-50 180 100v40Z" fill="${b}"/><text x="24" y="44" font-family="sans-serif" font-size="22" fill="#fff6e9">${name}</text></svg>`)}` });
/** Tiếng "tinh" nửa giây: WAV 8 bit, 8000 mẫu mỗi giây. */
const chime = (): Part => {
	const n = 4000, size = (v: number) => String.fromCharCode(v & 255, v >> 8 & 255, v >> 16 & 255, v >> 24);
	let data = "";
	for (let i = 0; i < n; i++) data += String.fromCharCode(128 + Math.round(60 * Math.sin(i * 0.69) * Math.exp(-i / 900)));
	return { kind: "media", type: "audio", name: "tieng-bao-don.wav", src: `data:audio/wav;base64,${btoa(`RIFF${size(36 + n)}WAVEfmt ${size(16)}\x01\0\x01\0${size(8000)}${size(8000)}\x01\0\x08\0data${size(n)}${data}`)}` };
};
const FILM: Part = { kind: "media", type: "video", name: "chay-thu.webm", src: "data:video/webm;base64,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" };
const LONG = "## Đã sửa xong phần tính tiền\n\nLỗi nằm ở hàm `tinhTien` trong [gio-hang.ts](src/gio-hang.ts#L12): nó **cộng hai lần** khi có mã giảm giá. Xem thêm [tài liệu](https://developer.mozilla.org/vi/).\n\n### Việc đã làm\n\n1. Sửa cách cộng tiền\n2. Thêm kiểm tra cho đơn trống\n   - đơn có một món\n   - đơn có mã giảm giá\n3. Chạy lại toàn bộ\n\n```ts\n// Mỗi món tính đúng một lần\nexport function tinhTien(mon: Mon[], giam = 0): number {\n\tconst tong = mon.reduce((t, m) => t + m.gia * m.soLuong, 0);\n\treturn Math.max(0, tong - giam);\n}\n```\n\n| Kiểm tra | Trước | Sau |\n| --- | --- | --- |\n| Một món | đúng | đúng |\n| Có mã giảm | **sai** | đúng |\n| Đơn trống | hỏng | đúng |\n\n> Còn một chỗ chưa thử: đơn trên 100 món.\n\n- [x] Sửa lỗi\n- [ ] Thử trên điện thoại";
interface Entry { m?: Message; l?: Late }
const PLEASE = " giúp nhé", OOPS = "Lệnh `", POSH = "` nghe oai quá, mà em là nhân viên giả nên chỉ biết vỗ tay.";

/** Người xem thử lần sau không trùng mã với lần trước. */
let runs = 0;
interface Staff { w: Worker; effort?: string; job: (typeof JOBS)[number]; until: number; answer?: string;
	/** Nhật ký giả, chỉ thêm vào cuối; `open` là việc còn đang chạy. */
	log: Entry[]; open: string }
export interface Demo extends DemoView {
	/** Sếp nhắn cho nhân viên giả: đọc tin một lúc rồi trả lời cho vui. */
	hear(id: string, text: string, nowMs: number): void;
	readonly journal: Done[];
	project(id: string): Project;
	chat(id: string, o: { before?: number; after?: number }): Promise<ChatPage>;
	models(id: string): Model[];
	setModel(id: string, model: string): void;
	efforts(id: string): Effort[];
	setEffort(id: string, name: string): Effort[];
}

export function makeDemo(people: number): Demo {
	const staff: Staff[] = [], journal: Done[] = [], run = ++runs;
	let deck: Action[] = [], born = 0, interns = 0, leaveAt = 0, arriveAt = 0;

	const draw = (not: Action): Action => {
		if (!deck.some(a => a !== not)) deck = deck.concat(DECK.map(a => ({ a, k: Math.random() })).sort((x, y) => x.k - y.k).map(x => x.a));
		return deck.splice(deck.findIndex(a => a !== not), 1)[0];
	};
	const chore = (): { action: Action; sentence: string } => {
		const action = pick<Action>(["read", "write", "command", "web", "think"]);
		return { action, sentence: pick(SAY[action]).replace("*", pick(pick(JOBS).files)) };
	};
	/** Sổ sách ở đây luôn ghi câu Việt, đưa ra mới dịch, nên đổi tiếng giữa chừng là đổi cả chuyện cũ. Lời sếp tự gõ thì để nguyên. */
	const typed = new Set<string>();
	const said = (s: string) => typed.has(s) ? s : s.endsWith(PLEASE) ? t`${t(s.slice(0, -PLEASE.length))} giúp nhé` : s.startsWith(OOPS) ? t`Lệnh \`${s.slice(OOPS.length, -POSH.length)}\` nghe oai quá, mà em là nhân viên giả nên chỉ biết vỗ tay.` : t(s);
	const told = (p: Part): Part => p.kind === "tool" ? { ...p, output: t(p.output), input: t(p.input) } : p.kind === "media" ? p : { ...p, text: said(p.text) };
	let serial = 0;
	const tell = (s: Staff, at: number, boss: boolean, ...parts: Part[]) => { s.log.push({ m: { key: `m${++serial}`, at, boss, parts } }); };
	/** Một việc giả ứng với việc nhân viên đang làm. */
	const job = (s: Staff, action: Action, title: string, state: "run" | "ok" | "bad"): Extract<Part, { kind: "tool" }> => {
		const file = s.job.files.find(f => title.includes(f)) ?? s.job.files[0], path = `${s.w.cwd}\\src\\${file}`, base = { kind: "tool" as const, id: `t${++serial}`, title, cut: false, state, input: "", output: "" };
		if (action === "write") return { ...base, name: "Edit", path, edits: [{ before: "function tinhTien(mon) {\n\tlet tong = 0;\n\tfor (const m of mon) tong += m.gia;\n\treturn tong - giam - giam;\n}", after: "function tinhTien(mon, giam = 0) {\n\tlet tong = 0;\n\tfor (const m of mon) tong += m.gia * m.soLuong;\n\treturn Math.max(0, tong - giam);\n}" }] };
		if (action === "read") return { ...base, name: "Read", path, input: path, output: state === "run" ? "" : "1\timport { Mon } from './mon';\n2\t\n3\texport function tinhTien(mon: Mon[]) {", cut: state !== "run" };
		if (action === "web") return { ...base, name: "WebSearch", input: "cách làm lịch đặt hàng", output: state === "run" ? "" : "5 trang nói về lịch đặt hàng" };
		if (action === "delegate") return { ...base, name: "Agent", input: "Tìm mọi chỗ dùng giỏ hàng rồi báo lại đường dẫn." };
		return { ...base, name: "Bash", input: "npm test -- --bail\necho \"xong $?\" # báo lại mã thoát", output: state === "run" ? "" : state === "bad" ? "✖ don-hang.test.ts\nError: mong đợi 120000, nhận được 240000" : "✔ 12 kiểm tra đều qua (0,8 giây)" };
	};
	const settle = (s: Staff, bad: boolean) => {
		if (!s.open) return;
		s.log.push({ l: { id: s.open, output: bad ? "Error: hỏng giữa chừng, mã thoát 1" : "Xong, mọi thứ ổn.", cut: false, state: bad ? "bad" : "ok", media: !bad && serial % 5 === 0 ? [picture("man-hinh.png", "#d97757", "#6b5a66") as Late["media"][number]] : [] } });
		s.open = "";
	};
	/** Chuyện cũ có sẵn từ trước, đủ dài để lăn lên xem trang cũ hơn. */
	const history = (s: Staff, end: number, turns: number) => {
		for (let i = 0; i < turns; i++) {
			const at = end - (turns - i) * 7 * MIN;
			if (i % 9 === 4) tell(s, at - 1000, false, { kind: "note", text: "Đã gom gọn cuộc trò chuyện" });
			tell(s, at, true, { kind: "text", text: i % 6 === 2 ? "Sao màn hình ra thế này em?" : ASKS[i % ASKS.length] }, ...(i % 6 === 2 ? [picture("anh-chup.png", "#4f8455", "#3a2f3d")] : []));
			tell(s, at + 5_000, false, { kind: "think", text: "Sếp muốn sửa phần **tính tiền**. Xem hàm cũ trước, rồi mới viết kiểm tra." });
			tell(s, at + 9_000, false, job(s, "read", `Đang đọc file ${s.job.files[0]}`, "ok"), job(s, "command", "Đang chạy kiểm tra", i % 4 === 1 ? "bad" : "ok"));
			if (i % 3 === 0) tell(s, at + 30_000, false, { kind: "text", text: "Em thấy chỗ sai rồi, sửa luôn đây." });
			tell(s, at + 40_000, false, job(s, "write", `Đang sửa file ${s.job.files[0]}`, "ok"));
			if (i % 6 === 2) tell(s, at + 50_000, false, picture("truoc.png", "#a94a29", "#3a2f3d"), picture("sau.png", "#4f8455", "#3a2f3d"), picture("dien-thoai.png", "#6b5a66", "#d97757"));
			tell(s, at + 90_000, false, { kind: "text", text: i % 4 === 3 ? LONG : JOBS[i % JOBS.length].reply }, ...(i === turns - 1 ? [FILM, chime()] : []));
		}
	};
	const act = (s: Staff, action: Action, now: number) => {
		const { w } = s;
		settle(s, action === "error");
		w.sentence = pick(SAY[action]).replace("*", pick(s.job.files));
		if (action === "idle") {
			w.reply = s.answer ?? s.job.reply;
			tell(s, now, false, { kind: "text", text: w.reply });
			w.chat = [...w.chat, { at: now, boss: false, text: w.reply }].slice(-12);
			if (w.since) journal.unshift({ id: w.id, project: w.project, ask: w.chat.findLast(t => t.boss)?.text ?? w.title, at: now, ms: now - w.since });
			w.idleSince = now; w.since = 0;
		}
		else {
			if (!w.since) {
				w.since = now;
				if (w.chat.at(-1)?.boss !== true) {
					const text = pick(ASKS);
					w.chat = [...w.chat, { at: now, boss: true, text }].slice(-12);
					tell(s, now, true, { kind: "text", text });
				}
			}
			w.tokens += Math.round(between(2_000, 9_000));
			if (action === "write") {
				const path = `${w.cwd}\\src\\${pick(s.job.files)}`, old = w.files.find(f => f.path === path);
				w.files = [{ path, at: now, times: (old?.times ?? 0) + 1 }, ...w.files.filter(f => f !== old)];
			}
			w.idleSince = 0;
			if (action !== "unknown" && w.steps[0]?.text !== w.sentence) w.steps = [{ at: now, text: w.sentence }, ...w.steps].slice(0, 6);
		}
		if (action === "write" || action === "read" || action === "web" || action === "command" || action === "delegate") {
			const part = job(s, action, w.sentence, "run");
			s.open = part.id;
			tell(s, now, false, part);
		}
		w.interns = action === "delegate" ? Array.from({ length: 1 + Math.floor(Math.random() * 3) }, (): Intern => ({ id: `demo-intern-${run}-${++interns}`, ...INTERNS[interns % INTERNS.length], ...chore(), since: now, tokens: Math.round(between(9_000, 30_000)) })) : [];
		w.action = action;
		s.until = now + between(...(action === "idle" || action === "delegate" || action === "wait" ? [18_000, 30_000] : [6_000, 18_000]) as [number, number]);
	};
	const hire = (now: number, first?: Action) => {
		const job = JOBS[born % JOBS.length], ago = first ? between(3, 25) * MIN : 0;
		const w: Worker = {
			id: `demo-${run}-${++born}`, pid: 0, title: job.title, cwd: `D:\\Dự án\\${job.project}`, project: job.project, action: "unknown", sentence: "",
			since: first ? now - ago : 0, idleSince: 0, steps: [], reply: first ? job.reply : "", interns: [], app: APPS[(born - 1) % APPS.length], locked: "", files: [], model: MODELS[(born - 1) % MODELS.length], tokens: first ? Math.round([354_000, 48_000, 126_000][born % 3] * between(0.9, 1.1)) : 0,
			chat: first ? [
				{ at: now - ago - 9 * MIN, boss: true, text: "Dự án này đang tới đâu rồi?" }, { at: now - ago - 8 * MIN, boss: false, text: "Phần chính đã chạy. Còn lại là chữ trên màn hình và vài chỗ nhỏ, em làm tiếp được ngay." },
				{ at: now - ago, boss: true, text: job.title + PLEASE },
			] : [{ at: now, boss: true, text: job.title + PLEASE }],
		};
		if (first) w.steps = [0.2, 0.5, 0.9].map((k, i) => ({ at: now - ago * k, text: `Đang ${["sửa", "đọc", "xem"][i]} file ${job.files[i % job.files.length]}` }));
		if (first) {
			w.files = job.files.slice(0, 2).map((f, i) => ({ path: `${w.cwd}\\src\\${f}`, at: now - ago * (0.3 + i * 0.4), times: 3 - i }));
			journal.push({ id: w.id, project: w.project, ask: "Dự án này đang tới đâu rồi?", at: now - ago - 8 * MIN, ms: MIN });
			journal.sort((a, b) => b.at - a.at);
		}
		const s: Staff = { w, job, until: 0, log: [], open: "" };
		if (first) history(s, now - ago - 10 * MIN, 60);
		for (const t of w.chat) tell(s, t.at, t.boss, { kind: "text", text: t.text });
		act(s, first ?? "think", now);
		// Đủ lâu để có người ngủ gật ngay từ đầu.
		if (first === "idle") {
			w.idleSince = now - 12 * MIN;
			w.steps = w.steps.map((p, i) => ({ ...p, at: now - (13 + i * 2) * MIN }));
		}
		staff.push(s);
	};

	return {
		get journal() { return journal.map(d => ({ ...d, ask: said(d.ask) })); },
		async chat(id, o) {
			const all = staff.find(s => s.w.id === id)?.log ?? [], end = o.before ?? all.length, start = o.after ?? Math.max(0, end - 60), page = all.slice(start, end);
			return { messages: page.flatMap(e => e.m ? { ...e.m, parts: e.m.parts.map(told) } : []), late: page.flatMap(e => e.l ? { ...e.l, output: t(e.l.output) } : []), start, end, more: start > 0, reset: false };
		},
		models(id) {
			const now = staff.find(s => s.w.id === id)?.w.model;
			return MODELS.map((m, i) => ({ id: m, name: ["Opus 5.6", "Sonnet 5.6", "Fable 5.2", "Haiku 5.5"][i], about: t(ABOUT[i]), current: m === now }));
		},
		setModel(id, model) { const s = staff.find(o => o.w.id === id); if (s) s.w.model = model; },
		// Haiku trong bản xem thử không có mức nào, để thấy phần đó tự ẩn.
		efforts(id) {
			const s = staff.find(o => o.w.id === id);
			return !s || s.w.model.includes("haiku") ? [] : ["Low", "Medium", "High", "Extra high", "Max"].map(name => ({ name, current: name === (s.effort ?? "Medium") }));
		},
		setEffort(id, name) { const s = staff.find(o => o.w.id === id); if (s) s.effort = name; return this.efforts(id); },
		project(id) {
			const s = staff.find(o => o.w.id === id);
			if (!s) throw "Nhân viên này vừa ra về";
			return { folder: s.w.cwd, git: { branch: "xem-thu", ahead: 2, lastCommit: t`Xem thử: thêm trang đầu`, lastAt: s.w.since || s.w.idleSince - 20 * MIN,
				files: s.job.files.map((f, i) => ({ path: `src/${f}`, added: 48 - i * 17, removed: i * 6, fresh: false })) } };
		},
		hear(id, text, now) {
			const s = staff.find(o => o.w.id === id);
			if (!s) return;
			typed.add(text);
			s.w.chat = [...s.w.chat, { at: now, boss: true, text }].slice(-12);
			tell(s, now, true, { kind: "text", text });
			act(s, "think", now);
			s.w.sentence = "Đang đọc tin của sếp";
			s.w.steps[0] = { at: now, text: s.w.sentence };
			s.answer = text.startsWith("/") ? OOPS + text.split(/\s/)[0].replaceAll("`", "") + POSH : pick(ANSWERS);
			s.until = now + 4_000;
		},
		tick(now) {
			if (!leaveAt) {
				for (let i = 0; i < people; i++) hire(now, OPENING[i] ?? draw("unknown"));
				leaveAt = now + between(50_000, 80_000);
			}
			for (const s of staff) {
				if (now >= s.until) { act(s, s.answer ? "idle" : draw(s.w.action), now); s.answer = undefined; }
				// Thực tập sinh cũng đổi việc, mỗi người vài giây một lần.
				if (Math.random() < 0.12 && s.w.interns.length) s.w.interns = s.w.interns.map(i => Math.random() < 0.5 ? { ...i, ...chore(), tokens: i.tokens + Math.round(between(2_000, 9_000)) } : i);
			}
			if (staff.length && !arriveAt && now >= leaveAt) {
				staff.splice(Math.floor(Math.random() * staff.length), 1);
				arriveAt = now + between(8_000, 15_000);
			} else if (arriveAt && now >= arriveAt) {
				hire(now);
				arriveAt = 0;
				leaveAt = now + between(50_000, 80_000);
			}
			// Bản sao, để nơi nhận so được với lần trước.
			return staff.map(({ w }) => ({ ...w, title: t(w.title), reply: said(w.reply), chat: w.chat.map(c => ({ ...c, text: said(c.text) })), interns: w.interns.map(i => ({ ...i, job: t(i.job) })) }));
		},
	};
}
