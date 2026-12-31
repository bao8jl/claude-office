// App tự lo chuyện "đã mở rồi thì thôi": bản thứ hai chạy với --tu-dong sẽ lặng lẽ thoát.
const vscode = require("vscode");
const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");

const set = key => vscode.workspace.getConfiguration("claudeOffice").get(key);
function open(args) {
	const exe = set("duongDan");
	if (!existsSync(exe)) return false;
	// Tách hẳn khỏi RSCode để đóng RSCode không kéo app theo.
	const app = spawn(exe, args, { detached: true, stdio: "ignore" });
	app.on("error", e => console.error("Claude Office:", e.message));
	app.unref();
	return true;
}
exports.activate = context => {
	context.subscriptions.push(vscode.commands.registerCommand("claudeOffice.mo", () => {
		if (!open([])) vscode.window.showErrorMessage(`Không thấy Claude Office. Điền đường dẫn file exe vào cài đặt claudeOffice.duongDan.`);
	}));
	if (set("tuMo")) open(["--tu-dong"]);
};
