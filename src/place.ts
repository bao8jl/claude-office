// Bốn nơi một phiên Claude có thể đang chạy: tên, chữ trên nút mở và hình nhỏ tự vẽ.
import type { App } from "./types.ts";

export interface Place { name: string; open: string; about: string; icon: string }
export const PLACE: Record<App, Place> = {
	rscode: { name: "RSCode", open: "Mở trong RSCode", about: "Đang chạy trong RSCode", icon: "M12 3.5 19.5 8v8L12 20.5 4.5 16V8ZM10.5 9 7.8 12l2.7 3M13.5 9l2.7 3-2.7 3" },
	vscode: { name: "VS Code", open: "Mở trong VS Code", about: "Đang chạy trong Visual Studio Code", icon: "M4 4.5h16v15H4ZM9 4.5v15M12 9h5M12 12.5h3.5" },
	cli: { name: "cửa sổ dòng lệnh", open: "Mở cửa sổ dòng lệnh", about: "Đang chạy bằng Claude CLI trong cửa sổ dòng lệnh", icon: "M3.5 5h17v14h-17ZM7 9.5l3 2.5-3 2.5M12.5 15H17" },
	desktop: { name: "Claude Desktop", open: "Mở trong Claude Desktop", about: "Đang chạy trong mục Code của Claude Desktop. Trò chuyện thường bên đó nằm trên máy chủ nên em không đọc được", icon: "M3.5 4.5h17v11.5h-17ZM12 16v3.5M8 19.5h8M8 8.5h8M8 12h5" },
	other: { name: "nơi khác", open: "Mở", about: "Đang chạy ở nơi em chưa nhận ra", icon: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM9.7 9.5a2.4 2.4 0 1 1 3.4 2.2c-.8.4-1.1.9-1.1 1.8M12 16.3v.2" },
};
