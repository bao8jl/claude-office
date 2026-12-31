# Claude Office

Văn phòng 3D ấm cúng trên Windows, mỗi phiên Claude Code trên máy là một nhân viên. Nhìn là biết ai đang làm, ai xong, ai đang chờ mình, rồi trả lời ngay trong app.

[English](README.md) · [Tải về](https://github.com/bao8jl/claude-office/releases/latest) · [Thêm app khác (Codex, Antigravity…)](#thêm-app-khác)

![Trò chuyện với một phiên](docs/day.png)
![Văn phòng ban đêm](docs/night.png)

*Hai ảnh chụp ở chế độ xem thử.*

## Có gì

- Mỗi phiên ngồi một bàn và diễn đúng việc đang làm: nghĩ, đọc, viết, chạy lệnh, chờ bạn. Agent phụ là thực tập sinh ngồi cạnh.
- Trò chuyện đầy đủ: chữ định dạng, lệnh, phần sửa file, ảnh, video, âm thanh. Nhắn tin, gửi file, dừng việc đang chạy (RSCode, VS Code), chọn model và mức suy nghĩ.
- Báo khi có phiên cần bạn hoặc vừa xong việc.
- Tiếng Việt và tiếng Anh, ngày và đêm, nhạc nền, cửa sổ nhỏ, toàn màn hình (F11), xem thử.

Chạy được với Claude Code trong CLI, VS Code, RSCode và mục Code của Claude Desktop. Trò chuyện thường của Claude Desktop nằm trên máy chủ nên không đọc được. Đổi model hay mức suy nghĩ cho phiên VS Code và RSCode thì các phiên mới cũng dùng theo.

## Cài

1. Tải `Claude-Office.exe` ở trang [Releases](https://github.com/bao8jl/claude-office/releases/latest) rồi mở, không cần cài.
2. Cần Windows 10 hoặc 11 có WebView2 (Windows 11 có sẵn).
3. File chưa ký số nên SmartScreen có thể cảnh báo. Bạn có thể so mã SHA-256 ở trang tải, hoặc tự dựng từ mã nguồn.

Bấm X là thu xuống khay. Muốn tắt hẳn thì chọn **Thoát hẳn** trong menu ở khay.

## Riêng tư

- App đọc nhật ký phiên trong `~/.claude` ngay trên máy, không mở cổng mạng và không tự gửi gì đi đâu. Tin nhắn đi qua chính app đang chạy phiên đó.
- Không đọc file đăng nhập. Chuỗi giống khóa, mật khẩu được che, nhưng bộ lọc dựa theo mẫu nên có thể sót.
- Không bao giờ tự bấm cấp quyền hay trả lời câu hỏi thay bạn.

## Tự dựng

Cần Node.js 24 trở lên, Rust (MSVC) và bộ C++ của Visual Studio.

```sh
npm ci
npm run app          # chạy lúc đang sửa
npm run app:build    # ra src-tauri/target/release/claude-office.exe
npm test
cd src-tauri && cargo test --release
```

## Thêm app khác

Cảnh 3D và giao diện không cần biết phiên đến từ đâu, chỉ cần một danh sách `Worker`. Thêm Codex hay Antigravity gồm bốn bước:

1. **Đọc:** viết một file Rust mới đổi nhật ký của app đó thành `Worker`, nối vào hàm `watch` trong `main.rs`.
2. **Đặt tên, biểu tượng:** thêm vào `App` ở `src/types.ts`, `PLACE` ở `src/place.ts` và `place()` ở `send.rs`.
3. **Trò chuyện và thống kê:** cho `log_of`, `chat.rs`, `stats.rs` đọc được nhật ký đó.
4. **Gửi tin:** làm sau cùng. Chưa làm thì điền `locked` để app chỉ cho xem.

Chi tiết từng hàm và chỗ khó riêng của Codex, Antigravity: [docs/ADD_AN_APP.md](docs/ADD_AN_APP.md) (tiếng Anh).

## Góp sức

Mời bạn mở issue hoặc pull request. Câu mới hiện lên màn hình cần có bản tiếng Anh trong `src/en.json` (có bài kiểm tra bắt lỗi này). Đừng đưa nhật ký thật vào pull request vì có thể chứa thông tin riêng.

## Giấy phép

Mã và mô hình: [MIT](LICENSE). Âm thanh, phông chữ, nhạc: xem [NGUON.md](NGUON.md).

Dự án không chính thức, không thuộc và không được Anthropic bảo trợ. Claude là nhãn hiệu của Anthropic.
