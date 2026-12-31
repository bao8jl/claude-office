// Cho trang web cư xử như một app: không bảng chuột phải của trình duyệt, không kéo hình ra ngoài, không in, lưu trang hay nạp lại.
const TYPING = "input, textarea, [contenteditable]";
const CTRL = new Set(["KeyP", "KeyS", "KeyU", "KeyR"]), ALONE = new Set(["F5", "F7"]);

/** Phím của trình duyệt chẳng có nghĩa gì ở đây. `dev` là bản đang phát triển hay bản thử: để lại F12. */
export function foreign(e: Pick<KeyboardEvent, "code" | "ctrlKey" | "altKey">, dev: boolean): boolean {
	// Ctrl kèm Alt là AltGr: sếp đang gõ dấu.
	return ALONE.has(e.code) || (e.code === "F12" && !dev) || (e.ctrlKey && !e.altKey && CTRL.has(e.code));
}

export function tame(dev: boolean) {
	const at = (e: Event) => e.target instanceof Element ? e.target : null, no = (e: Event) => e.preventDefault();
	// Ô nhập giữ lại bảng cắt, chép, dán.
	addEventListener("contextmenu", e => { if (!at(e)?.closest(TYPING)) no(e); });
	addEventListener("dragstart", no);
	// File thả trượt ra ngoài ô nhắn: không thì trình duyệt mở luôn file đó thay cho app.
	addEventListener("dragover", e => { if (!e.defaultPrevented) { no(e); e.dataTransfer!.dropEffect = "none"; } });
	addEventListener("drop", no);
	addEventListener("keydown", e => {
		const all = e.ctrlKey && !e.altKey && e.code === "KeyA" && !at(e)?.closest(`${TYPING}, .scroll`);
		if (all || foreign(e, dev)) no(e);
	}, true);
}
