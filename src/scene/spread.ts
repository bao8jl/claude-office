// Tách các nhãn chồng nhau trên màn hình: ai đứng gần camera giữ chỗ, người phía sau nhích lên trên.
/** Khung nhãn theo điểm ảnh: `x` là giữa, `y` là đáy; `off` đang nhích lên bao nhiêu, `to` là đích. */
export interface Tag { x: number; y: number; w: number; h: number; off: number; to: number;
	/** Nhãn thực tập sinh: luôn nhường chỗ cho nhãn nhân viên. */
	low?: boolean }

const GAP = 3;
/** Cộng nửa độ nhích hiện có để hai người đi ngang nhau không đổi thứ tự liên tục. */
const order = (a: Tag, b: Tag) => +!!a.low - +!!b.low || (b.y - b.off / 2) - (a.y - a.off / 2);

/** Gọi mỗi khung hình; xếp lại `tags` tại chỗ. Trả về true khi còn nhãn đang trôi. */
export function spread(tags: Tag[], dt: number): boolean {
	const k = 1 - Math.exp(-9 * dt);
	let moving = false;
	tags.sort(order);
	for (let i = 0; i < tags.length; i++) {
		const a = tags[i];
		a.to = 0;
		if (a.h > 0) for (let j = 0; j < i; j++) {
			const b = tags[j], floor = b.y - b.to, top = a.y - a.to;
			// Đang nhích thì phải cách ngang xa hơn mới được hạ xuống, khỏi nhấp nhô ở ranh giới.
			const beside = Math.abs(a.x - b.x) < (a.w + b.w) / 2 + (a.off > 1 ? 10 : GAP);
			// Dung sai 0,01: vừa đặt sát nhau thì không tính là chạm nữa, nếu không vòng lặp chạy mãi vì số lẻ.
			if (!(b.h && beside && top > floor - b.h - GAP + 0.01 && top - a.h < floor + GAP)) continue;
			a.to = a.y - (floor - b.h - GAP);
			j = -1; // vừa dời lên thì có thể chạm nhãn đã xét
		}
		a.off += (a.to - a.off) * k;
		if (Math.abs(a.to - a.off) > 0.4) moving = true; else a.off = a.to;
	}
	return moving;
}
