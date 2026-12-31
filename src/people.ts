import type { Person } from "./contract.ts";
import type { Saved } from "./bridge.ts";
import { hash } from "./scene/palette.ts";

const NAMES = "An,Bình,Chi,Dũng,Giang,Hà,Hải,Hoa,Hùng,Khánh,Kiên,Lan,Linh,Long,Mai,Minh,My,Nam,Nga,Ngọc,Nhi,Phúc,Phương,Quân,Quỳnh,Sơn,Tâm,Thảo,Thu,Trang,Trung,Tú,Tuấn,Uyên,Vân,Việt,Vy,Yến".split(",");
const GIRLS = new Set("Chi,Hà,Hoa,Lan,Linh,Mai,My,Nga,Ngọc,Nhi,Phương,Quỳnh,Thảo,Thu,Trang,Uyên,Vân,Vy,Yến".split(",")), EITHER = new Set("An,Giang,Khánh,Tâm,Tú".split(","));
const KEEP = 300;

/** Tên con gái hay con trai; tên đặt cho ai cũng được thì `undefined`, dáng nào cũng hợp. */
export const isGirl = (name: string): boolean | undefined => EITHER.has(name) ? undefined : GIRLS.has(name);

/** Tên và ngoại hình theo mã phiên, nhớ lại giữa các lần mở app. Người đang có mặt không trùng tên nhau. */
export function meet(known: Saved["people"], id: string, here: string[], now: number): { person: Person; fresh: boolean } {
	const old = known[id];
	if (old) return { person: old, fresh: false };
	const taken = new Set(here.map(h => known[h]?.name)), seed = hash(id);
	let i = 0;
	while (i < NAMES.length && taken.has(NAMES[(seed + i) % NAMES.length])) i++;
	known[id] = { name: NAMES[(seed + i) % NAMES.length], seed, at: now };
	const ids = Object.keys(known);
	if (ids.length > KEEP) delete known[ids.filter(k => !here.includes(k) && k !== id).sort((a, b) => known[a].at - known[b].at)[0]];
	return { person: known[id], fresh: true };
}

/** Thực tập sinh kể ngay dưới tên người giao việc: đông quá thì gom phần sau thành "+5", riêng người đang xem luôn có mặt. */
export function gather<T extends { id: string }>(all: T[], seen: string | null, most: number): { show: T[]; more: number } {
	if (all.length <= most) return { show: all, more: 0 };
	const show = all.slice(0, most - 1), one = all.find(i => i.id === seen);
	if (one && !show.includes(one)) show[show.length - 1] = one;
	return { show, more: all.length - show.length };
}
