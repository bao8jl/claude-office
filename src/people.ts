import type { Person } from "./contract.ts";
import type { Saved } from "./bridge.ts";
import { hash } from "./scene/palette.ts";

const NAMES = "An,Bình,Chi,Dũng,Giang,Hà,Hải,Hoa,Hùng,Khánh,Kiên,Lan,Linh,Long,Mai,Minh,My,Nam,Nga,Ngọc,Nhi,Phúc,Phương,Quân,Quỳnh,Sơn,Tâm,Thảo,Thu,Trang,Trung,Tú,Tuấn,Uyên,Vân,Việt,Vy,Yến".split(",");
const KEEP = 300;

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
