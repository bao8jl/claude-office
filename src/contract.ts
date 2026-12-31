// Hợp đồng giữa các phần. Mỗi phần viết đúng những gì khai ở đây; main.ts nối lại.
import type * as THREE from "three";
import type { Lang } from "./i18n.ts";
import type { Office, Worker } from "./types.ts";
import type { Actor, Cat, Sim } from "./sim/sim.ts";
import type { Street } from "./sim/street.ts";

export interface Person { name: string; seed: number }

/** src/scene/person.ts: `export function makePerson(seed: number, small: boolean, shirt?: string): PersonView` */
export interface PersonView {
	root: THREE.Object3D;
	/** Màu áo, để thực tập sinh mặc cùng màu với người giao việc. */
	shirt: string;
	update(a: Actor, t: number, dt: number): void;
	dispose(): void;
}
/** src/scene/cat.ts: `export function makeCat(): CatView` */
export interface CatView { root: THREE.Object3D; update(c: Cat, t: number, dt: number): void }

export type ScreenKind = "off" | "idle" | "code" | "terminal" | "globe" | "page" | "dots" | "error" | "alert" | "talk";
/** src/scene/room.ts: `export async function makeRoom(renderer: THREE.WebGLRenderer): Promise<RoomView>` */
export interface RoomView {
	root: THREE.Object3D;
	/** Dựng lại theo mặt bằng và khu dự án hiện có; gọi khi sim.version đổi. */
	rebuild(sim: Sim): void;
	screen(cell: number, kind: ScreenKind): void;
	/** Bảng thống kê trên tường. */
	stats(lines: { done: string; hours: string; best: string }): void;
	/** Mỗi khung hình: đồng hồ, cửa ra vào, màn hình, ánh sáng theo giờ. `lively` 0 là không có ai (đèn tối nhẹ), 1 là có người. `now` cho đồng hồ và lịch; `hour` là giờ của ánh sáng, bỏ trống thì theo `now`. */
	update(sim: Sim, now: Date, lively: number, t: number, dt: number, hour?: number): void;
	/** Màu nền ngoài phòng theo giờ, độ tối của trời và độ bật đèn (0..1). */
	background: THREE.Color; readonly mood: { night: number; lamp: number; shadows(on: boolean): void };
}
/** src/scene/outside.ts: `export function makeOutside(): OutsideView` - phố xá quanh văn phòng. */
export interface OutsideView {
	root: THREE.Object3D;
	/** Phòng dài ra hay ngắn lại theo số dãy bàn: phố dời theo. */
	fit(depth: number): void;
	/** Cho người dưng ngoài phố và người của văn phòng thấy nhau để né. */
	meet(street: Street): void;
	/** `night`, `lamp` 0..1 lấy từ RoomView.mood; `hour` là giờ trong cảnh 0..24 (có phần lẻ). */
	update(o: { night: number; lamp: number; background: THREE.Color; hour: number }, t: number, dt: number): void;
}
/** src/scene/guests.ts: `export function makeGuests(sim: Sim): GuestsView` - người và con vật trong nhà mà không phải nhân viên. */
export interface GuestsView {
	root: THREE.Object3D;
	/** `sim` đổi khi bật tắt Xem thử, nên nhận lại mỗi lần. `street` là phố có đang hiện không. */
	update(sim: Sim, hour: number, t: number, dt: number, street?: boolean): void;
}
/** Tình hình dự án của một phiên, hỏi khi mở bảng. `git` là null khi không phải kho Git. */
export interface Project { folder: string; git: { branch: string; files: { path: string; added: number; removed: number; fresh: boolean }[]; ahead: number; lastCommit: string; lastAt: number } | null }
/** Một mẩu trong một tin, theo đúng thứ tự Claude viết ra. */
export type Part =
	| { kind: "text"; text: string }
	/** Claude nghĩ thầm; `text` rỗng khi nhật ký không giữ lại lời. */
	| { kind: "think"; text: string }
	/** Một việc Claude làm: chạy lệnh, đọc, sửa file, tra mạng, giao việc... `title` là câu tiếng Việt ngắn, `input` là lệnh hay tham số, `output` là kết quả (đã cắt bớt, `cut` là còn nữa). */
	| { kind: "tool"; id: string; name: string; title: string; input: string; output: string; cut: boolean; state: "run" | "ok" | "bad"; path?: string; edits?: { before: string; after: string }[] }
	/** `src` là địa chỉ nạp được trong app; `path` có khi là file trên máy, bấm mở được. */
	| { kind: "media"; type: "image" | "video" | "audio"; src: string; name: string; path?: string }
	/** Dòng nhỏ giữa cuộc trò chuyện: đã gom gọn, đổi model, sếp ngắt... */
	| { kind: "note"; text: string };
/** `key` trùng tin đã nạp là phần viết tiếp của tin đó: nối `parts` vào cuối. */
export interface Message { key: string; at: number; boss: boolean; parts: Part[] }
/** Kết quả tới sau của một việc nằm ở trang khác: đã nạp trước đó, hoặc cũ hơn mà chưa nạp (giữ lại, nạp tới thì ráp). */
export interface Late { id: string; output: string; cut: boolean; state: "ok" | "bad"; media: Extract<Part, { kind: "media" }>[] }
/** Một trang trò chuyện, cũ trước mới sau. `start`, `end` là mốc để hỏi trang cũ hơn (`before: start`) hay phần mới thêm (`after: end`); `more` là phía trên còn nữa. `reset` là nhật ký đã đổi hẳn, bỏ hết mà nạp lại. */
export interface ChatPage { messages: Message[]; late: Late[]; start: number; end: number; more: boolean; reset: boolean }
/** `id` là nguyên văn dòng trong bảng chọn ở nơi đang chạy phiên, chỉ để gửi lại cho set_model; hiện `name` và `about`. */
export interface Model { id: string; name: string; about: string; current: boolean }
/** Một mức suy nghĩ (Effort), `name` là chữ của nơi đang chạy phiên. */
export interface Effort { name: string; current: boolean }
/** Buổi trong cảnh: tự theo đồng hồ, hay sếp chọn cố định. */
export type PartOfDay = "auto" | "dawn" | "day" | "dusk" | "night";
/** src/scene/fx.ts: `export function makeFx(): FxView` */
export interface FxView {
	root: THREE.Object3D;
	confetti(x: number, y: number, z: number): void;
	smoke(x: number, y: number, z: number): void;
	steam(x: number, y: number, z: number): void;
	update(dt: number): void;
	readonly active: boolean;
}
export type Bubble = "none" | "dots" | "wait" | "unknown" | "sleep" | "error" | "chat" | "heart" | "done";
/** src/scene/labels.ts: `export function makeLabel(): LabelView` */
export interface LabelView {
	sprite: THREE.Object3D;
	/** Bảng tên nhỏ trên đầu, bong bóng trạng thái phía trên; `text` là câu phụ (rỗng thì ẩn). */
	set(o: { name: string; color: string; bubble: Bubble; text: string; selected: boolean }): void;
	/** `scale`: số đơn vị thế giới ứng với một điểm ảnh tại đó, để chữ giữ cỡ vừa mắt khi phóng to thu nhỏ. */
	update(t: number, scale: number): void;
	dispose(): void;
}
/** src/sound.ts: `export function makeSound(): SoundView` */
export interface SoundView {
	setVolume(v: number): void; // tiếng động, 0 là tắt
	setMusic(v: number): void; // nhạc nền, 0 là tắt (mặc định tắt)
	play(name: SoundName): void;
	/** Số người đang gõ phím, gọi mỗi khung hình; tự tạo tiếng phím rải rác, không dồn dập. */
	typing(people: number, dt: number): void;
	/** Tiếng nền rất nhỏ theo giờ (chim sáng, phố ngày, dế đêm); `on` là app đang thấy được. */
	ambience(hour: number, on: boolean): void;
}
/** bell: có người cần sếp; done: xong việc; error: gặp lỗi. Còn lại là tiếng sinh hoạt. */
export type SoundName = "bell" | "done" | "error" | "send" | "door" | "brew" | "pour" | "can" | "purr" | "meow" | "bark" | "fish" | "chess" | "page" | "click";
/** Mục Đồ họa: bớt thứ gì thì máy nhẹ thứ ấy. */
export interface Graphics {
	/** Phố xá quanh văn phòng. */
	street: boolean;
	/** Màu nền lúc tắt phố, dạng "#rrggbb"; rỗng là đổi theo giờ. */
	backdrop: string;
	shadows: boolean;
	/** Khói, hơi nước, giấy màu, cánh hoa, đom đóm. */
	effects: boolean;
	/** Người rảnh đi chơi, khách ghé, và chuyển động của giao diện. */
	motion: boolean;
	/** Phần độ nét so với màn hình. */
	sharp: 0.65 | 0.8 | 1;
	/** Số hình mỗi giây, nhiều nhất. */
	fps: 15 | 30 | 60;
}
export const GRAPHICS: Graphics = { street: true, backdrop: "", shadows: true, effects: true, motion: true, sharp: 1, fps: 30 };
/** src/ui.ts: `export function makeUi(on: UiActions, quick: { list?: string[]; save(list: string[]): void }): UiView`, `quick` là câu nhắn nhanh sếp tự đặt. */
export interface UiActions {
	/** Gửi lời của sếp vào đúng phiên, ở nơi nó đang chạy. Lỗi thì ném ra câu tiếng Việt để hiện nguyên văn. */
	reply(id: string, text: string): Promise<void>;
	/** Dừng việc phiên đang làm. Lỗi thì ném ra câu tiếng Việt. */
	stop(id: string): Promise<void>;
	/** Đưa cửa sổ đang chạy phiên này lên trước, mở đúng phiên. */
	openIn(id: string): Promise<void>;
	/** Mở một file trong trình soạn mã đang mở. */
	openFile(path: string): Promise<void>;
	/** Mở thư mục dự án của phiên này. */
	openFolder(id: string): Promise<void>;
	project(id: string): Promise<Project>;
	/** Mã của nhân viên hoặc của thực tập sinh. */
	select(id: string | null): void;
	mini(on: boolean): void;
	/** Trò chuyện đầy đủ của một phiên; bỏ trống cả hai mốc thì là trang mới nhất. */
	chat(id: string, o: { before?: number; after?: number }): Promise<ChatPage>;
	/** Cất file sếp dán hay kéo vào, trả về đường dẫn trên máy để kèm vào tin. */
	attach(name: string, bytes: Uint8Array): Promise<string>;
	/** Model chọn được cho phiên này, lấy đúng từ nơi đang chạy nó. */
	models(id: string): Promise<Model[]>;
	setModel(id: string, model: string): Promise<void>;
	/** Các mức suy nghĩ của model phiên đang dùng; rỗng là không có mức, không mức nào `current` là chưa rõ. */
	efforts(id: string): Promise<Effort[]>;
	/** Trả về các mức đọc lại sau khi đổi. */
	setEffort(id: string, name: string): Promise<Effort[]>;
	partOfDay(p: PartOfDay): void;
	lang(l: Lang): void;
	fullscreen(on: boolean): Promise<void>;
	/** null là thôi xem thử. */
	demo(people: number | null): void;
	volume(v: number): void;
	music(v: number): void;
	graphics(g: Partial<Graphics>): void;
	home(): void; // đưa camera về nhìn cả phòng
}
export interface UiView {
	show(office: Office, people: Map<string, Person>, o: { selected: string | null; demo: number | null; mini: boolean; volume: number; music: number; partOfDay: PartOfDay; fullscreen: boolean; graphics: Graphics }): void;
	toast(text: string): void;
	/** Bề ngang bảng bên phải đang mở (điểm ảnh), để camera nhích sang. */
	readonly panelWidth: number;
}
/** src/demo.ts: `export function makeDemo(people: number): DemoView` - nhân viên giả cho chế độ Xem thử. */
export interface DemoView { tick(nowMs: number): Worker[] }
