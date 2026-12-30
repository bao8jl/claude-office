// Nhân viên giả cho chế độ Xem thử: đổi việc liên tục để xem được mọi trạng thái trong vài phút.
import type { ChatPage, DemoView, Model, Project } from "./contract.ts";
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
const MIN = 60_000;

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** Người xem thử lần sau không trùng mã với lần trước. */
let runs = 0;
interface Staff { w: Worker; job: (typeof JOBS)[number]; until: number; answer?: string }
export interface Demo extends DemoView {
	/** Sếp nhắn cho nhân viên giả: đọc tin một lúc rồi trả lời cho vui. */
	hear(id: string, text: string, nowMs: number): void;
	readonly journal: Done[];
	project(id: string): Project;
	chat(id: string, o: { before?: number; after?: number }): Promise<ChatPage>;
	models(id: string): Model[];
	setModel(id: string, model: string): void;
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
	const act = (s: Staff, action: Action, now: number) => {
		const { w, job } = s;
		w.sentence = pick(SAY[action]).replace("*", pick(job.files));
		if (action === "idle") {
			w.reply = s.answer ?? job.reply;
			w.chat = [...w.chat, { at: now, boss: false, text: w.reply }].slice(-12);
			if (w.since) journal.unshift({ id: w.id, project: w.project, ask: w.chat.findLast(t => t.boss)?.text ?? w.title, at: now, ms: now - w.since });
			w.idleSince = now; w.since = 0;
		}
		else {
			if (!w.since) {
				w.since = now;
				if (w.chat.at(-1)?.boss !== true) w.chat = [...w.chat, { at: now, boss: true, text: pick(ASKS) }].slice(-12);
			}
			w.tokens += Math.round(between(2_000, 9_000));
			if (action === "write") {
				const path = `${w.cwd}\\src\\${pick(job.files)}`, old = w.files.find(f => f.path === path);
				w.files = [{ path, at: now, times: (old?.times ?? 0) + 1 }, ...w.files.filter(f => f !== old)];
			}
			w.idleSince = 0;
			if (action !== "unknown" && w.steps[0]?.text !== w.sentence) w.steps = [{ at: now, text: w.sentence }, ...w.steps].slice(0, 6);
		}
		w.interns = action === "delegate" ? Array.from({ length: 1 + Math.floor(Math.random() * 3) }, (): Intern => ({ id: `demo-intern-${run}-${++interns}`, ...INTERNS[interns % INTERNS.length], ...chore(), since: now })) : [];
		w.action = action;
		s.until = now + between(...(action === "idle" || action === "delegate" || action === "wait" ? [18_000, 30_000] : [6_000, 18_000]) as [number, number]);
	};
	const hire = (now: number, first?: Action) => {
		const job = JOBS[born % JOBS.length], ago = first ? between(3, 25) * MIN : 0;
		const w: Worker = {
			id: `demo-${run}-${++born}`, pid: 0, title: job.title, cwd: `D:\\Dự án\\${job.project}`, project: job.project, action: "unknown", sentence: "",
			since: first ? now - ago : 0, idleSince: 0, steps: [], reply: first ? job.reply : "", interns: [], rscode: true, files: [], model: MODELS[(born - 1) % MODELS.length], tokens: first ? Math.round([354_000, 48_000, 126_000][born % 3] * between(0.9, 1.1)) : 0,
			chat: first ? [
				{ at: now - ago - 9 * MIN, boss: true, text: "Dự án này đang tới đâu rồi?" }, { at: now - ago - 8 * MIN, boss: false, text: "Phần chính đã chạy. Còn lại là chữ trên màn hình và vài chỗ nhỏ, em làm tiếp được ngay." },
				{ at: now - ago, boss: true, text: `${job.title} giúp nhé` },
			] : [{ at: now, boss: true, text: `${job.title} giúp nhé` }],
		};
		if (first) w.steps = [0.2, 0.5, 0.9].map((k, i) => ({ at: now - ago * k, text: `Đang ${["sửa", "đọc", "xem"][i]} file ${job.files[i % job.files.length]}` }));
		if (first) {
			w.files = job.files.slice(0, 2).map((f, i) => ({ path: `${w.cwd}\\src\\${f}`, at: now - ago * (0.3 + i * 0.4), times: 3 - i }));
			journal.push({ id: w.id, project: w.project, ask: "Dự án này đang tới đâu rồi?", at: now - ago - 8 * MIN, ms: MIN });
			journal.sort((a, b) => b.at - a.at);
		}
		const s: Staff = { w, job, until: 0 };
		act(s, first ?? "think", now);
		// Đủ lâu để có người ngủ gật ngay từ đầu.
		if (first === "idle") {
			w.idleSince = now - 12 * MIN;
			w.steps = w.steps.map((p, i) => ({ ...p, at: now - (13 + i * 2) * MIN }));
		}
		staff.push(s);
	};

	return {
		journal,
		async chat(id, o) {
			const all = staff.find(s => s.w.id === id)?.w.chat ?? [], end = all.at(-1)?.at ?? 0;
			return { messages: o.before ? [] : all.filter(t => t.at > (o.after ?? 0)).map(t => ({ key: `${t.at}${t.boss}`, at: t.at, boss: t.boss, parts: [{ kind: "text", text: t.text }] })), late: [], start: 0, end, more: false, reset: false };
		},
		models: () => [],
		setModel() {},
		project(id) {
			const s = staff.find(o => o.w.id === id);
			if (!s) throw "Nhân viên này vừa ra về";
			return { folder: s.w.cwd, git: { branch: "xem-thu", ahead: 2, lastCommit: "Xem thử: thêm trang đầu", lastAt: s.w.since || s.w.idleSince - 20 * MIN,
				files: s.job.files.map((f, i) => ({ path: `src/${f}`, added: 48 - i * 17, removed: i * 6, fresh: false })) } };
		},
		hear(id, text, now) {
			const s = staff.find(o => o.w.id === id);
			if (!s) return;
			s.w.chat = [...s.w.chat, { at: now, boss: true, text }].slice(-12);
			act(s, "think", now);
			s.w.sentence = "Đang đọc tin của sếp";
			s.w.steps[0] = { at: now, text: s.w.sentence };
			s.answer = text.startsWith("/") ? `Lệnh \`${text.split(/\s/)[0].replaceAll("`", "")}\` nghe oai quá, mà em là nhân viên giả nên chỉ biết vỗ tay.` : pick(ANSWERS);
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
				if (Math.random() < 0.12 && s.w.interns.length) s.w.interns = s.w.interns.map(i => Math.random() < 0.5 ? { ...i, ...chore() } : i);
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
			return staff.map(s => ({ ...s.w }));
		},
	};
}
