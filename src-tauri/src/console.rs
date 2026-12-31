//! Nói chuyện với Claude CLI đang chạy trong cửa sổ dòng lệnh: đọc màn hình chữ của nó rồi ghi phím thẳng vào bộ đệm nhập.
//! Nối vào console là việc của cả tiến trình, nên mỗi lần làm trong một tiến trình con ngắn (chính app, mở với FLAG).
use crate::send::{Effort, Model};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::io::{Read, Seek, SeekFrom, Write};
use std::os::windows::{io::FromRawHandle, process::CommandExt};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::LazyLock;
use std::thread::sleep;
use std::time::{Duration, Instant};
use windows_sys::Win32::Foundation::{GENERIC_READ, GENERIC_WRITE, HANDLE, INVALID_HANDLE_VALUE};
use windows_sys::Win32::Storage::FileSystem::{CreateFileW, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING};
use windows_sys::Win32::System::Console::*;

type R<T> = Result<T, String>;
pub const FLAG: &str = "--dong-lenh";
const BUSY: &str = "Cửa sổ dòng lệnh đang hỏi hoặc đang mở bảng khác, chưa thấy ô nhập. Sếp xem bên đó trước nhé";
const DRAFT: &str = "Ô nhập trong cửa sổ dòng lệnh đang có chữ sếp gõ dở. Sếp gửi hoặc xoá nó trước nhé";

#[derive(Serialize, Deserialize)]
enum Job { Send(String), Models, Pick(String), Efforts, Try(String), Window }
#[derive(Serialize, Deserialize, Debug, PartialEq)]
enum Done { Nothing, Models(Vec<Model>), Efforts(Vec<Effort>), Window(isize, String) }

fn ask(pid: u32, job: Job) -> R<Done> {
    let fail = |e: std::io::Error| format!("Không nối được với cửa sổ dòng lệnh: {e}");
    let mut c = Command::new(std::env::current_exe().map_err(fail)?).args([FLAG, &pid.to_string()])
        .stdin(Stdio::piped()).stdout(Stdio::piped()).creation_flags(crate::project::NO_WINDOW).spawn().map_err(fail)?;
    c.stdin.take().unwrap().write_all(&serde_json::to_vec(&job).unwrap()).map_err(fail)?;
    let out = c.wait_with_output().map_err(fail)?;
    serde_json::from_slice(&out.stdout).unwrap_or_else(|_| Err("Cửa sổ dòng lệnh không trả lời. Sếp nhìn bên đó rồi thử lại".into()))
}
pub fn deliver(pid: u32, text: &str) -> R<()> {
    ask(pid, Job::Send(text.into())).map(|_| ())
}
pub fn models(pid: u32) -> R<Vec<Model>> {
    ask(pid, Job::Models).map(|d| if let Done::Models(l) = d { l } else { vec![] })
}
pub fn set_model(pid: u32, id: &str) -> R<Vec<Model>> {
    ask(pid, Job::Pick(id.into())).map(|d| if let Done::Models(l) = d { l } else { vec![] })
}
/// Các mức suy nghĩ của model đang dùng; rỗng là model này không có.
pub fn efforts(pid: u32) -> R<Vec<Effort>> {
    ask(pid, Job::Efforts).map(|d| if let Done::Efforts(l) = d { l } else { vec![] })
}
pub fn set_effort(pid: u32, name: &str) -> R<Vec<Effort>> {
    ask(pid, Job::Try(name.into())).map(|d| if let Done::Efforts(l) = d { l } else { vec![] })
}
/// Cửa sổ console của tiến trình (có thể là cửa sổ ẩn khi chạy trong một trình dòng lệnh khác) và tên trên thanh tiêu đề.
pub fn window(pid: u32) -> R<(isize, String)> {
    ask(pid, Job::Window).and_then(|d| if let Done::Window(h, t) = d { Ok((h, t)) } else { Err(BUSY.into()) })
}

/// Nhật ký phiên đã có tin này chưa, chỉ xem phần ghi thêm từ mốc `from`. Móc chạy trước khi nhận tin có thể mất vài giây.
pub fn landed(log: impl Fn() -> Option<PathBuf>, from: u64, text: &str) -> bool {
    let line: String = text.trim().lines().next().unwrap_or("").trim().chars().take(60).collect();
    let said = serde_json::to_string(&line).unwrap_or_default();
    let said = said.trim_matches('"').as_bytes();
    let end = Instant::now() + Duration::from_secs(15);
    loop {
        let mut more = Vec::new();
        let read = log().and_then(|p| std::fs::File::open(p).ok()).and_then(|mut f| f.seek(SeekFrom::Start(from)).and_then(|_| f.take(4 << 20).read_to_end(&mut more)).ok());
        if read.is_some() && memchr::memmem::find(&more, said).is_some() {
            return true;
        }
        if Instant::now() > end {
            return false;
        }
        sleep(Duration::from_millis(250));
    }
}

/// Phần chạy trong tiến trình con: đọc việc ở đầu vào, làm, in kết quả ra.
pub fn serve(pid: u32) {
    let mut job = Vec::new();
    let _ = std::io::stdin().read_to_end(&mut job);
    // Giữ đường trả lời trước khi nối: nối xong Windows có thể thay đầu ra bằng console kia.
    let mut out = unsafe { std::fs::File::from_raw_handle(GetStdHandle(STD_OUTPUT_HANDLE) as _) };
    let done: R<Done> = serde_json::from_slice(&job).map_err(|e| e.to_string()).and_then(|job| {
        let tty = Tty::open(pid)?;
        match job {
            Job::Send(text) => send(&tty, &text).map(|_| Done::Nothing),
            Job::Models => read_models(&tty).map(Done::Models),
            Job::Pick(id) => pick(&tty, &id).map(Done::Models),
            Job::Efforts => open_efforts(&tty).map(|(at, names)| { close(&tty); Done::Efforts(Effort::list(names, Some(at))) }),
            Job::Try(name) => pick_effort(&tty, &name).map(Done::Efforts),
            Job::Window => Ok(Done::Window(unsafe { GetConsoleWindow() } as isize, tty.look()?.title)),
        }
    });
    let _ = out.write_all(&serde_json::to_vec(&done).unwrap_or_default());
}

/// Màn hình chữ quanh con trỏ.
#[derive(Debug, Default, Clone, PartialEq)]
struct Screen { rows: Vec<String>, x: usize, y: usize, title: String }

const MARKS: [char; 2] = ['>', '❯'];
fn rule(row: &str) -> bool {
    row.starts_with("──") && row.chars().filter(|c| *c == '─').count() * 2 > row.chars().count()
}
fn marked(row: &str) -> Option<&str> {
    row.trim_start().strip_prefix(MARKS).and_then(|r| r.strip_prefix(' ')).map(str::trim)
}
impl Screen {
    /// Chữ trong ô nhập: phần giữa hai vạch ngang có con trỏ bên trong. None là đang có hộp hỏi hay bảng chọn.
    fn input(&self) -> Option<(usize, String)> {
        let top = (0..self.y).rev().find(|i| rule(&self.rows[*i]))?;
        let bottom = (self.y + 1..self.rows.len()).find(|i| rule(&self.rows[*i]))?;
        let body = &self.rows[top + 1..bottom];
        let first = body.first()?;
        // Tin dài cuộn trong ô thì dấu nhắc đã trôi lên, vạch trên ghi "↑ 3 more".
        let scrolled = self.rows[top].contains('↑') && first.starts_with("  ");
        // "!" là chế độ chạy lệnh máy: cũng là chữ gõ dở. Hộp hỏi thì có dòng "> 1. Yes".
        if !scrolled && (!first.starts_with(['>', '❯', '!']) || first.chars().nth(1).is_some_and(|c| c != ' ' && c != '\u{a0}')) || body.iter().any(|r| marked(r).is_some_and(choice)) {
            return None;
        }
        let text = body.iter().enumerate().map(|(i, r)| if i == 0 && !r.starts_with('!') { r.chars().skip(2).collect() } else { r.trim().to_string() }).collect::<Vec<String>>().join("\n");
        Some((top + 1, text.trim_end().to_string()))
    }
    /// Gợi ý lệnh đang sáng phía trên ô nhập: Enter sẽ chạy đúng nó.
    fn hint(&self, input: usize) -> Option<&str> {
        self.rows[..input.saturating_sub(1)].iter().rev().take(12).filter(|r| r.starts_with(' ')).filter_map(|r| marked(r)).find_map(|r| r.starts_with('/').then(|| r.split_whitespace().next()).flatten())
    }
    /// Bảng /model: (hàng đang sáng, các dòng). Chỉ nhận bảng có phím chọn cho riêng phiên này, để không đổi mặc định của sếp.
    fn models(&self) -> Option<(usize, Vec<Model>)> {
        static ROW: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*(?:[>❯]\s)?\s*\d+\.\s+(\S.*?)(\s+[√✔✓])?(?:\s{2,}(\S.*))?$").unwrap());
        let from = self.rows.iter().rposition(|r| r.trim() == "Select model")?;
        self.rows[from..].iter().find(|r| r.contains("session only"))?;
        let (mut at, mut list) = (None, Vec::new());
        for r in &self.rows[from..] {
            let Some(c) = ROW.captures(r) else { continue };
            if marked(r).is_some() {
                at = Some(list.len());
            }
            let name = c[1].to_string();
            list.push(Model { id: name.clone(), name, about: c.get(3).map_or("", |m| m.as_str()).into(), current: c.get(2).is_some() });
        }
        Some((at?, list))
    }
    /// Thanh /effort: (nấc đang chọn, tên các nấc). Tên nằm dưới thanh, mũi ▲ chỉ vào nấc đang chọn. Cũng chỉ nhận bảng có phím chọn cho riêng phiên.
    fn efforts(&self) -> Option<(usize, Vec<String>)> {
        static WORD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\S+(?: \S+)*").unwrap());
        let from = self.rows.iter().rposition(|r| r.trim() == "Effort")?;
        self.rows[from..].iter().find(|r| r.contains("session only"))?;
        let bar = (from..self.rows.len()).find(|i| self.rows[*i].contains('▲') && self.rows[*i].contains('─'))?;
        let cells: Vec<char> = self.rows[bar].chars().collect();
        let (mark, end) = (cells.iter().position(|c| *c == '▲')?, cells.iter().rposition(|c| matches!(c, '─' | '▲'))?);
        let names = self.rows.get(bar + 1)?;
        let words: Vec<(usize, String)> = WORD.find_iter(names).map(|w| (names[..w.start()].chars().count() + w.as_str().chars().count() / 2, w.as_str().to_string())).filter(|w| w.0 <= end + 2).collect();
        let at = (0..words.len()).min_by_key(|i| words[*i].0.abs_diff(mark))?;
        Some((at, words.into_iter().map(|w| w.1).collect()))
    }
}
fn choice(row: &str) -> bool {
    row.split_once(". ").is_some_and(|(n, _)| !n.is_empty() && n.len() < 3 && n.bytes().all(|b| b.is_ascii_digit()))
}
/// So chữ mà bỏ khoảng trắng, chỗ ngắt dòng và hình vẽ, vì màn hình chữ gói dòng và không đọc lại được emoji.
fn plain(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).collect()
}
/// Ô nhập đã nhận đủ tin: thấy đúng chữ, hoặc phần cuối của tin dài đã cuộn, hoặc nhãn thu gọn của CLI.
fn took(shown: &str, text: &str) -> bool {
    let (a, b) = (plain(shown), plain(text));
    // Sau tên lệnh, CLI hiện thêm chữ mờ nhắc tham số.
    if b.is_empty() { !shown.trim().is_empty() } else { a == b || text.starts_with('/') && a.starts_with(&b) || shown.contains("[Pasted text #") || a.chars().count() > 40 && b.ends_with(&a) }
}

/// Một phím chữ: (mã chữ UTF-16, mã phím, đang nhấn).
fn keys(text: &str) -> Vec<(u16, u16, bool)> {
    text.encode_utf16().flat_map(|c| { let vk = if c == 13 { 13 } else { 0 }; [(c, vk, true), (c, vk, false)] }).collect()
}
/// Gõ như tay: xuống dòng là Ctrl+J nên không bị hiểu là gửi. Không dán, vì CLI ghi chữ dán thành "đoạn sếp chép từ nơi khác". Dấu cách cuối để khép bảng gợi ý file.
fn typed(text: &str) -> String {
    format!("{} ", text.replace('\t', "    "))
}

struct Tty { input: HANDLE, screen: HANDLE }
impl Tty {
    fn open(pid: u32) -> R<Tty> {
        let file = |name: &str| unsafe {
            let name: Vec<u16> = name.encode_utf16().chain([0]).collect();
            CreateFileW(name.as_ptr(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, std::ptr::null(), OPEN_EXISTING, 0, std::ptr::null_mut())
        };
        unsafe {
            FreeConsole();
            if AttachConsole(pid) == 0 {
                return Err("Windows không cho nối với cửa sổ dòng lệnh này (nó chạy bằng quyền quản trị, hoặc vừa đóng)".into());
            }
            // Sếp bấm Ctrl+C bên đó thì đừng tắt theo giữa chừng.
            SetConsoleCtrlHandler(None, 1);
        }
        let t = Tty { input: file("CONIN$"), screen: file("CONOUT$") };
        if t.input == INVALID_HANDLE_VALUE || t.screen == INVALID_HANDLE_VALUE { Err("Không đọc được cửa sổ dòng lệnh này".into()) } else { Ok(t) }
    }
    fn look(&self) -> R<Screen> {
        unsafe {
            let mut b: CONSOLE_SCREEN_BUFFER_INFO = std::mem::zeroed();
            if GetConsoleScreenBufferInfo(self.screen, &mut b) == 0 {
                return Err("Không đọc được cửa sổ dòng lệnh này".into());
            }
            let (wide, y) = (b.dwSize.X, b.dwCursorPosition.Y);
            let from = (y - 60).max(0);
            let rows = (from..(y + 40).min(b.dwSize.Y)).map(|y| {
                let (mut buf, mut n) = (vec![0u16; wide as usize], 0);
                ReadConsoleOutputCharacterW(self.screen, buf.as_mut_ptr(), wide as u32, COORD { X: 0, Y: y }, &mut n);
                String::from_utf16_lossy(&buf[..n as usize]).trim_end_matches([' ', '\0']).to_string()
            }).collect();
            let mut title = [0u16; 512];
            let n = GetConsoleTitleW(title.as_mut_ptr(), 512) as usize;
            Ok(Screen { rows, x: b.dwCursorPosition.X as usize, y: (y - from) as usize, title: String::from_utf16_lossy(&title[..n.min(512)]) })
        }
    }
    fn press(&self, text: &str) -> R<()> {
        // Đổ cả đống một lúc thì CLI tưởng là dán.
        for part in keys(text).chunks(32) {
            let list: Vec<INPUT_RECORD> = part.iter().map(|&(c, vk, down)| INPUT_RECORD {
                EventType: KEY_EVENT as u16,
                Event: INPUT_RECORD_0 { KeyEvent: KEY_EVENT_RECORD { bKeyDown: down as i32, wRepeatCount: 1, wVirtualKeyCode: vk, wVirtualScanCode: 0, uChar: KEY_EVENT_RECORD_0 { UnicodeChar: c }, dwControlKeyState: 0 } },
            }).collect();
            let mut n = 0;
            if unsafe { WriteConsoleInputW(self.input, list.as_ptr(), list.len() as u32, &mut n) } == 0 || n as usize != list.len() {
                return Err("Cửa sổ dòng lệnh không nhận phím".into());
            }
            if text.len() > 16 {
                sleep(Duration::from_millis(8));
            }
        }
        Ok(())
    }
    /// Chờ màn hình đạt điều kiện và đứng yên một nhịp.
    fn until<T>(&self, ms: u64, f: impl Fn(&Screen) -> Option<T>) -> Option<T> {
        let end = Instant::now() + Duration::from_millis(ms);
        let mut seen = false;
        loop {
            let got = self.look().ok().and_then(|s| f(&s));
            if seen && got.is_some() || Instant::now() > end {
                return got.filter(|_| seen);
            }
            seen = got.is_some();
            sleep(Duration::from_millis(60));
        }
    }
    /// Ô nhập đang trống thật. Chữ mờ gợi ý nhìn y như chữ gõ dở, nên gõ một dấu cách: gợi ý biến mất, chữ thật thì còn.
    fn empty(&self) -> R<()> {
        let s = self.look()?;
        let (top, text) = s.input().ok_or(BUSY)?;
        if text.is_empty() {
            return Ok(());
        }
        if (s.x, s.y) != (2, top) || s.rows[top].starts_with('!') {
            return Err(DRAFT.into());
        }
        self.press(" ")?;
        let ghost = self.until(800, |n| n.input().filter(|(_, t)| t.is_empty())).is_some();
        self.press("\x7f")?;
        sleep(Duration::from_millis(80));
        if ghost { Ok(()) } else { Err(DRAFT.into()) }
    }
    /// Dán chữ vào ô trống, chờ thấy đủ rồi bấm Enter đúng một lần.
    fn enter(&self, text: &str) -> R<()> {
        self.empty()?;
        // Mỗi dòng nhìn lại một lần: hộp hỏi có thể bật lên giữa chừng, gõ tiếp là gõ vào nó.
        let mut open = true;
        for line in typed(text).split_inclusive('\n') {
            open = self.look()?.input().is_some() || self.until(1500, |s| s.input()).is_some();
            if !open {
                break;
            }
            self.press(line)?;
        }
        let command = text.starts_with('/').then(|| text.split_whitespace().next()).flatten();
        let ready = open.then(|| self.until(3000 + text.len() as u64 / 4, |s| s.input().filter(|(_, t)| took(t, text)).map(|(top, _)| s.hint(top).is_none_or(|h| command.is_none_or(|c| c == h))))).flatten();
        if ready != Some(true) {
            // Dọn chữ của mình; ô không còn đó (vừa bật hộp hỏi) thì không gõ gì nữa.
            if self.look()?.input().is_some_and(|(_, t)| !t.is_empty()) {
                self.press(&"\x15".repeat(text.lines().count() * 2))?;
            }
            return Err(if ready.is_some() { format!("Claude CLI không có lệnh {}", command.unwrap_or("này")) } else { "Cửa sổ dòng lệnh chưa nhận được chữ. Sếp nhìn bên đó rồi thử lại".into() });
        }
        self.press("\r")
    }
}

fn send(tty: &Tty, text: &str) -> R<()> {
    if text.starts_with('!') {
        return Err("Tin bắt đầu bằng dấu ! sẽ thành lệnh chạy máy trong Claude CLI. Sếp bỏ dấu ! đi giúp em".into());
    }
    tty.enter(text)?;
    // Ô trống lại, hoặc lệnh vừa mở bảng riêng của nó, đều là đã nhận.
    tty.until(8000, |s| s.input().is_none_or(|(_, t)| !took(&t, text)).then_some(())).ok_or_else(|| "Em đã bấm Enter nhưng cửa sổ dòng lệnh chưa phản hồi. Sếp nhìn bên đó xem tin tới chưa rồi hãy gửi lại".into())
}

const NO_LIST: &str = "Không mở được bảng chọn model trong cửa sổ dòng lệnh. Sếp gõ /model bên đó giúp em";
fn open_models(tty: &Tty) -> R<(usize, Vec<Model>)> {
    tty.enter("/model")?;
    tty.until(4000, |s| s.models()).ok_or_else(|| { close(tty); NO_LIST.into() })
}
/// Chỉ bấm Esc khi đúng bảng của mình đang mở: Esc ở chỗ khác là ngắt việc Claude đang làm.
fn close(tty: &Tty) {
    if tty.look().is_ok_and(|s| s.input().is_none() && s.rows.iter().any(|r| matches!(r.trim(), "Select model" | "Switch model?" | "Effort"))) {
        let _ = tty.press("\x1b");
        tty.until(2000, |s| s.input());
    }
}
fn read_models(tty: &Tty) -> R<Vec<Model>> {
    let (_, list) = open_models(tty)?;
    close(tty);
    Ok(list)
}
fn pick(tty: &Tty, id: &str) -> R<Vec<Model>> {
    let (mut at, mut list) = open_models(tty)?;
    let Some(want) = list.iter().position(|m| m.id == id) else {
        close(tty);
        return Err("Claude CLI không còn model này. Sếp mở lại danh sách rồi chọn giúp em".into());
    };
    if !list[want].current {
        while at != want {
            tty.press(if at < want { "\x1b[B" } else { "\x1b[A" })?;
            let next = if at < want { at + 1 } else { at - 1 };
            if tty.until(1500, |s| s.models().filter(|m| m.0 == next)).is_none() {
                close(tty);
                return Err(NO_LIST.into());
            }
            at = next;
        }
        // "s" là chỉ cho phiên này; Enter thì đổi luôn mặc định của sếp.
        tty.press("s")?;
        let yes = |s: &Screen| s.rows.iter().any(|r| r.trim() == "Switch model?").then(|| s.rows.iter().filter_map(|r| marked(r)).any(|r| r.starts_with("1. Yes, switch to ")));
        let done = |s: &Screen| s.input().map(|(top, _)| s.rows[..top].iter().rev().take(8).any(|r| r.contains("Set model to")));
        // Trò chuyện đã dài thì CLI hỏi lại một câu về chi phí của chính lần đổi này.
        if tty.until(3000, |s| yes(s).or_else(|| done(s))).is_some() && tty.look().is_ok_and(|s| yes(&s) == Some(true)) {
            tty.press("\r")?;
        }
        if tty.until(4000, |s| done(s).filter(|d| *d)).is_none() {
            close(tty);
            return Err("Claude CLI chưa đổi model. Sếp thử lại, hoặc gõ /model bên đó".into());
        }
        list.iter_mut().enumerate().for_each(|(i, m)| m.current = i == want);
    } else {
        close(tty);
    }
    Ok(list)
}

const NO_EFFORT: &str = "Không mở được bảng mức suy nghĩ trong cửa sổ dòng lệnh. Sếp gõ /effort bên đó giúp em";
/// Tên rỗng là model này không có mức nào: CLI trả lời một câu rồi trả lại ô nhập, không mở bảng.
fn open_efforts(tty: &Tty) -> R<(usize, Vec<String>)> {
    tty.enter("/effort")?;
    if let Some(e) = tty.until(4000, |s| s.efforts()) {
        return Ok(e);
    }
    close(tty);
    if tty.look()?.input().is_some_and(|(_, t)| t.is_empty()) { Ok((0, vec![])) } else { Err(NO_EFFORT.into()) }
}
fn pick_effort(tty: &Tty, name: &str) -> R<Vec<Effort>> {
    let (mut at, names) = open_efforts(tty)?;
    let Some(want) = names.iter().position(|n| n == name) else {
        close(tty);
        return Err("Model đang dùng không có mức này. Sếp mở lại danh sách rồi chọn giúp em".into());
    };
    while at != want {
        let next = if at < want { at + 1 } else { at - 1 };
        tty.press(if at < want { "\x1b[C" } else { "\x1b[D" })?;
        if tty.until(1500, |s| s.efforts().filter(|e| e.0 == next)).is_none() {
            close(tty);
            return Err(NO_EFFORT.into());
        }
        at = next;
    }
    // "s" là chỉ cho phiên này; Enter thì đổi luôn mặc định của sếp.
    tty.press("s")?;
    let said = format!("Set effort level to {name} ");
    if tty.until(4000, |s| s.input().filter(|(top, _)| s.rows[..*top].iter().rev().take(8).any(|r| r.contains(&said)))).is_none() {
        close(tty);
        return Err("Claude CLI chưa đổi mức suy nghĩ. Sếp thử lại, hoặc gõ /effort bên đó".into());
    }
    Ok(Effort::list(names, Some(at)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn screen(rows: &[&str], x: usize, y: usize) -> Screen {
        Screen { rows: rows.iter().map(|r| r.to_string()).collect(), x, y, title: String::new() }
    }
    const LINE: &str = "────────────────────";

    #[test]
    fn makes_keys() {
        assert_eq!(keys("ế"), [(0x1EBF, 0, true), (0x1EBF, 0, false)]);
        let smile: Vec<u16> = keys("😀").iter().filter(|k| k.2).map(|k| k.0).collect();
        assert_eq!(String::from_utf16(&smile).unwrap(), "😀");
        // Xuống dòng trong tin không bao giờ là phím Enter.
        let k = keys(&typed("a\n\tb"));
        assert!(k.iter().all(|k| k.0 != 13 && k.1 == 0));
        assert_eq!(k.iter().filter(|k| k.2).map(|k| k.0 as u8 as char).collect::<String>(), "a\n    b ");
        assert_eq!(keys("\r"), [(13, 13, true), (13, 13, false)]);
    }
    #[test]
    fn finds_the_input_box() {
        assert_eq!(screen(&["● xong", LINE, "> chào sếp", "  dòng hai", LINE, "  auto mode on"], 10, 3).input(), Some((2, "chào sếp\ndòng hai".into())));
        assert_eq!(screen(&[LINE, "❯", LINE], 2, 1).input(), Some((1, String::new())));
        assert_eq!(screen(&[LINE, "! dir", LINE], 5, 1).input(), Some((1, "! dir".into())));
        let long = screen(&["─── ↑ 12 more ───────────", "  dòng 13", "  dòng 14", LINE], 9, 2).input();
        assert_eq!(long, Some((1, "dòng 13\ndòng 14".into())));
        assert_eq!(screen(&[LINE, "  dòng 13", LINE], 9, 1).input(), None);
        // Hộp xin quyền, bảng chọn: không phải ô nhập.
        assert_eq!(screen(&[LINE, " Do you want to proceed?", " > 1. Yes", "   2. No", LINE], 1, 2).input(), None);
        assert_eq!(screen(&[LINE, "> 1. Yes", "  2. No", LINE], 0, 1).input(), None);
        assert_eq!(screen(&["▔▔▔▔", "  Select model", "  > 1.  Opus"], 2, 2).input(), None);
        assert_eq!(Screen::default().input(), None);
    }
    #[test]
    fn knows_when_the_text_arrived() {
        assert!(took("chào\n  sếp � nhé", "chào sếp 🎉 nhé"));
        assert!(took("[Pasted text #1 +30 lines]", "a\nb"));
        assert!(!took("Try \"write a test\"", "chào"));
        assert!(took("/model  [model]", "/model"));
        assert!(!took("", "👍"));
        assert!(took("�", "👍"));
    }
    #[test]
    fn looks_for_the_message_in_the_log() {
        let p = std::env::temp_dir().join(format!("claude-office-landed-{}", std::process::id()));
        std::fs::write(&p, "{\"content\":\"cũ\"}\n{\"content\":\"nói \\\"chào\\\" nhé 😀\\nhai\"}\n").unwrap();
        assert!(landed(|| Some(p.clone()), 18, "nói \"chào\" nhé 😀\nhai"));
        std::fs::remove_file(p).unwrap();
    }
    #[test]
    fn warns_about_wrong_command() {
        let s = screen(&["> /model", "  > /clear      Start new", "    /code-review  x", LINE, "> /cle", LINE], 6, 4);
        assert_eq!(s.hint(4), Some("/clear"));
    }
    #[test]
    fn reads_the_model_picker() {
        let rows = ["  Select model", "  Your pick is the default for new sessions.", "", "    1.  Default (recommended)  Opus 5.6 · For complex work", "    4.  Sonnet 5.6             Most efficient", "  > 5.  Haiku 5.5 √            Fastest for quick answers", "    ▸   More models", "  s to use this session only · enter to save · esc to cancel"];
        let (at, l) = screen(&rows, 2, 5).models().unwrap();
        let names: Vec<(&str, &str, bool)> = l.iter().map(|m| (m.name.as_str(), m.about.as_str(), m.current)).collect();
        assert_eq!((at, names), (2, vec![("Default (recommended)", "Opus 5.6 · For complex work", false), ("Sonnet 5.6", "Most efficient", false), ("Haiku 5.5", "Fastest for quick answers", true)]));
        // Bản cũ không có lựa chọn riêng cho phiên: thà không đổi.
        assert!(screen(&rows[..7], 2, 5).models().is_none());
    }
    #[test]
    fn reads_the_effort_bar() {
        let rows = [
            "▔▔▔", "  Effort", "                             Faster                             Smarter",
            "                             ──────────▲───────────────────────────────      Ultracode  off",
            "                             low     medium     high     xhigh      max      tab to toggle",
            "                                            The default effort for this model", "  ←/→ to adjust · s to use this session only · enter to save · esc to cancel",
        ];
        let names = ["low", "medium", "high", "xhigh", "max"].map(String::from).to_vec();
        assert_eq!(screen(&rows, 0, 3).efforts(), Some((1, names.clone())));
        let mut end = rows;
        end[3] = "                             ─────────────────────────────────────────▲      Ultracode  off";
        assert_eq!(screen(&end, 0, 3).efforts(), Some((4, names)));
        assert_eq!(screen(&rows[..6], 0, 3).efforts(), None);
    }
}
