import assert from "node:assert/strict";
import { test } from "node:test";
import { foreign } from "../src/shell.ts";

test("tắt phím của trình duyệt, chừa phím chép dán và chữ có dấu", () => {
	const press = (s: string, dev = false) => foreign({ code: s.split("+").at(-1)!, ctrlKey: s.includes("Ctrl"), altKey: s.includes("Alt") }, dev);
	for (const k of ["F5", "F12", "Ctrl+KeyP", "Ctrl+KeyS", "Ctrl+KeyU", "Ctrl+KeyR", "Ctrl+F5"]) assert.ok(press(k), k);
	for (const k of ["Ctrl+KeyC", "Ctrl+KeyV", "Ctrl+KeyX", "Ctrl+KeyA", "Ctrl+KeyZ", "KeyP", "KeyS", "Ctrl+Alt+KeyS", "F11", "Escape"]) assert.ok(!press(k), k);
	assert.ok(!press("F12", true));
});
