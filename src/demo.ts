// Nhân viên giả cho chế độ Xem thử: đổi việc liên tục để xem được mọi trạng thái trong vài phút.
import type { DemoView } from "./contract.ts";
import type { Action, Intern, Worker } from "./types.ts";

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
	wait: ["Đang chờ sếp cấp quyền", "Đang chờ sếp trả lời câu hỏi"],
	error: ["Vừa gặp lỗi khi chạy kiểm tra", "Lệnh vừa chạy bị lỗi"],
	idle: ["Đang rảnh"],
	unknown: ["Không rõ đang làm gì"],
};
const INTERNS = [
	{ kind: "Explore", job: "Tìm mọi chỗ dùng giỏ hàng" }, { kind: "general-purpose", job: "Viết kiểm tra cho phần giờ giấc" },
	{ kind: "Plan", job: "Lên các bước dọn mã cũ" }, { kind: "general-purpose", job: "Soát lại chữ trên màn hình" },
];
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

interface Staff { w: Worker; until: number; answer?: string }
export interface Demo extends DemoView {
	/** Sếp nhắn cho nhân viên giả: đọc tin một lúc rồi trả lời cho vui. */
	hear(id: string, text: string, nowMs: number): void;
}

export function makeDemo(people: number): Demo {
	const staff: Staff[] = [];
	let deck: Action[] = [], born = 0, interns = 0, leaveAt = 0, arriveAt = 0;

	const draw = (not: Action): Action => {
		if (!deck.some(a => a !== not)) deck = deck.concat(DECK.map(a => ({ a, k: Math.random() })).sort((x, y) => x.k - y.k).map(x => x.a));
		return deck.splice(deck.findIndex(a => a !== not), 1)[0];
	};
	const act = (s: Staff, action: Action, now: number) => {
		const { w } = s, job = JOBS[(Number(w.id.slice(5)) - 1) % JOBS.length];
		w.sentence = pick(SAY[action]).replace("*", pick(job.files));
		if (action === "idle") { w.idleSince = now; w.since = 0; w.reply = job.reply; }
		else {
			if (!w.since) w.since = now;
			w.idleSince = 0;
			if (action !== "unknown" && w.steps[0]?.text !== w.sentence) w.steps = [{ at: now, text: w.sentence }, ...w.steps].slice(0, 6);
		}
		w.interns = action === "delegate" ? Array.from({ length: 1 + Math.floor(Math.random() * 3) }, (): Intern => ({ id: `demo-intern-${++interns}`, ...INTERNS[interns % INTERNS.length] })) : [];
		w.action = action;
		s.until = now + between(...(action === "idle" || action === "delegate" || action === "wait" ? [18_000, 30_000] : [6_000, 18_000]) as [number, number]);
	};
	const hire = (now: number, first?: Action) => {
		const job = JOBS[born % JOBS.length], ago = first ? between(3, 25) * MIN : 0;
		const w: Worker = {
			id: `demo-${++born}`, pid: 0, title: job.title, cwd: `D:\\Dự án\\${job.project}`, project: job.project, action: "unknown", sentence: "",
			since: first ? now - ago : 0, idleSince: 0, steps: [], reply: first ? job.reply : "", interns: [], rscode: true,
		};
		if (first) w.steps = [0.2, 0.5, 0.9].map((k, i) => ({ at: now - ago * k, text: `Đang ${["sửa", "đọc", "xem"][i]} file ${job.files[i % job.files.length]}` }));
		const s: Staff = { w, until: 0 };
		act(s, first ?? "think", now);
		// Đủ lâu để có người ngủ gật ngay từ đầu.
		if (first === "idle") {
			w.idleSince = now - 12 * MIN;
			w.steps = w.steps.map((p, i) => ({ ...p, at: now - (13 + i * 2) * MIN }));
		}
		staff.push(s);
	};

	return {
		hear(id, text, now) {
			const s = staff.find(o => o.w.id === id);
			if (!s) return;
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
			for (const s of staff) if (now >= s.until) {
				act(s, s.answer ? "idle" : draw(s.w.action), now);
				if (s.answer) { s.w.reply = s.answer; s.answer = undefined; }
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
