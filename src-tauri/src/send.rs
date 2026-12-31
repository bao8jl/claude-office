//! Chuyển lời của sếp vào đúng ô chat của phiên trong RSCode rồi bấm nút Gửi ở đó, qua UI Automation (thứ trình đọc màn hình vẫn dùng).
//! Tin đi đúng đường RSCode vẫn đi: quyền, hàng đợi, lệnh / đều do RSCode lo. Không bao giờ bấm vào hộp xin quyền.
use regex::Regex;
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{LazyLock, Mutex};
use std::thread::sleep;
use std::time::{Duration, Instant};
use windows::core::{Interface, BOOL, BSTR};
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, WPARAM};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetFocus, GetKeyboardState, SetFocus, SetKeyboardState};
use windows::Win32::UI::WindowsAndMessaging::*;

#[derive(Clone)]
pub struct Target {
    pub pid: u32,
    pub id: String,
    /// Tên phiên, cũng là tên tab trong RSCode.
    pub name: String,
    /// Phiên vừa mở chưa nói câu nào: chưa có trong danh sách phiên, tab còn mang tên chung.
    pub fresh: bool,
    /// Nơi đang chạy: "rscode", "vscode", "cli" hay "desktop".
    pub app: &'static str,
    /// Mã phiên bên Claude Desktop.
    pub host: String,
    pub cwd: String,
}
/// Tên nơi đó để nói với sếp.
pub fn place(app: &str) -> &'static str {
    match app { "rscode" => "RSCode", "vscode" => "VS Code", "cli" => "cửa sổ dòng lệnh", "desktop" => "Claude Desktop", _ => "nơi đang chạy phiên" }
}
type R<T> = Result<T, String>;
type El = IUIAutomationElement;

const LOST: &str = "Không thấy phiên này trong RSCode. Sếp mở tab của nó lên rồi gửi lại";
const UNTITLED: &str = "Claude Code";
pub const WAITING: &str = "Phiên đang chờ sếp trả lời ngay trong RSCode (duyệt quyền hoặc chọn câu trả lời), xong mới nhắn tiếp được";
pub const MAX: usize = 20_000;

/// Bỏ ký tự điều khiển, thống nhất xuống dòng.
pub fn clean(text: &str) -> R<String> {
    let t: String = text.replace("\r\n", "\n").chars().filter(|c| !c.is_control() || matches!(c, '\n' | '\t')).collect();
    let t = t.trim().to_string();
    match t.chars().count() {
        0 => Err("Chưa có chữ nào để gửi".into()),
        n if n > MAX => Err("Tin dài quá, sếp chia ra giúp em".into()),
        _ => Ok(t),
    }
}
/// Tab dài thì RSCode cắt bằng dấu ba chấm.
fn same_tab(tab: &str, name: &str) -> bool {
    tab == name || tab.strip_suffix('…').is_some_and(|t| t.chars().count() > 8 && name.starts_with(t.trim_end()))
}

/// Mốc thời gian từng bước, chỉ khi chạy thử.
fn mark(_what: &str) {
    #[cfg(test)]
    println!("{:>5} {_what}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() % 100_000);
}
fn until<T>(ms: u64, mut f: impl FnMut() -> Option<T>) -> Option<T> {
    let end = Instant::now() + Duration::from_millis(ms);
    loop {
        if let Some(v) = f() {
            return Some(v);
        }
        if Instant::now() > end {
            return None;
        }
        sleep(Duration::from_millis(30));
    }
}

type Process = (u32, u32, String);
/// (pid, pid cha, tên) của mọi tiến trình.
fn processes() -> Vec<Process> {
    let mut list = Vec::new();
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return list };
        let mut e = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(snap, &mut e).is_ok();
        while more {
            let len = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(0);
            list.push((e.th32ProcessID, e.th32ParentProcessID, String::from_utf16_lossy(&e.szExeFile[..len]).to_lowercase()));
            more = Process32NextW(snap, &mut e).is_ok();
        }
        let _ = CloseHandle(snap);
    }
    list
}
/// Đi ngược lên từ `pid`: chương trình đầu tiên mà `known` nhận ra, lấy tiến trình gốc của chính nó (chương trình kiểu này có nhiều lớp con cùng tên).
fn climb(list: &[Process], pid: u32, known: impl Fn(&str) -> Option<&'static str>) -> Option<(u32, &'static str)> {
    let mut found: Option<(u32, &'static str)> = None;
    let mut at = list.iter().find(|p| p.0 == pid)?.1;
    for _ in 0..12 {
        let Some((id, parent, name)) = list.iter().find(|p| p.0 == at) else { break };
        match (known(name), found) {
            (Some(app), Some((_, had))) if app != had => break, // VS Code mở từ cửa sổ lệnh của RSCode
            (Some(app), _) => found = Some((*id, app)),
            _ => {}
        }
        at = *parent;
    }
    found
}
fn editor(name: &str) -> Option<&'static str> {
    match name { "rscode.exe" => Some("rscode"), "code.exe" | "code - insiders.exe" => Some("vscode"), _ => None }
}
/// Trình soạn mã đang chứa phiên Claude này.
pub fn editor_of(pid: u32) -> Option<(u32, &'static str)> {
    climb(&processes(), pid, editor)
}
fn windows_of(t: &Target) -> Vec<HWND> {
    let host = if t.app == "desktop" { climb(&processes(), t.pid, |n| (n == "claude.exe").then_some("desktop")) } else { editor_of(t.pid) };
    let Some((editor, _)) = host else { return vec![] };
    extern "system" fn each(h: HWND, l: LPARAM) -> BOOL {
        let (pid, out) = unsafe { &mut *(l.0 as *mut (u32, Vec<HWND>)) };
        let mut of = 0;
        unsafe {
            GetWindowThreadProcessId(h, Some(&mut of));
            if of == *pid && IsWindowVisible(h).as_bool() && GetWindowTextLengthW(h) > 0 {
                out.push(h);
            }
        }
        true.into()
    }
    let mut found = (editor, Vec::new());
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut found as *mut _ as isize)); }
    found.1
}

/// `.1`: đang làm việc với Claude Desktop, giao diện của nó khác tiện ích trong trình soạn mã.
struct Ui(IUIAutomation, bool);
impl Ui {
    fn new(t: &Target) -> R<Ui> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).map(|u| Ui(u, t.app == "desktop")).map_err(|e| format!("Windows không cho nối với RSCode: {}", e.message()))
        }
    }
    fn all(&self, root: &El, prop: UIA_PROPERTY_ID, value: &str) -> Vec<El> {
        unsafe {
            let Ok(c) = self.0.CreatePropertyCondition(prop, &VARIANT::from(BSTR::from(value))) else { return vec![] };
            let Ok(list) = root.FindAll(TreeScope_Descendants, &c) else { return vec![] };
            (0..list.Length().unwrap_or(0)).filter_map(|i| list.GetElement(i).ok()).collect()
        }
    }
    fn named(&self, root: &El, name: &str) -> Option<El> {
        self.all(root, UIA_NamePropertyId, name).into_iter().next()
    }
    fn kind(&self, root: &El, kind: UIA_CONTROLTYPE_ID) -> Vec<El> {
        unsafe {
            let Ok(c) = self.0.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(kind.0)) else { return vec![] };
            let Ok(list) = root.FindAll(TreeScope_Descendants, &c) else { return vec![] };
            (0..list.Length().unwrap_or(0)).filter_map(|i| list.GetElement(i).ok()).collect()
        }
    }
    fn input(&self, chat: &El) -> Option<El> {
        if self.1 {
            return self.kind(chat, UIA_EditControlTypeId).into_iter().rfind(|e| class(e).contains("ProseMirror"));
        }
        self.named(chat, "Message input")
    }
    /// Trang của đúng phiên này trong Claude Desktop: địa chỉ trang có mã phiên nên không nhầm được.
    fn page(&self, t: &Target) -> Option<(HWND, El)> {
        windows_of(t).into_iter().find_map(|h| {
            let root = unsafe { self.0.ElementFromHandle(h) }.ok()?;
            self.all(&root, UIA_AutomationIdPropertyId, "RootWebArea").into_iter().find(|d| value(d).ends_with(&format!("/{}", t.host))).map(|d| (h, d))
        })
    }
    /// Nút Gửi đang sáng. Khi ô trống mà phiên đang làm thì chính nút này là nút Dừng, nên tên và độ sáng phải hỏi trong cùng một lần.
    fn lit(&self, chat: &El) -> Option<El> {
        // Claude Desktop dịch tên nút theo ngôn ngữ sếp chọn.
        let names: &[&str] = if self.1 { &["Gửi", "Send", "Send message"] } else { &["Send message"] };
        names.iter().find_map(|n| self.lit_as(chat, n))
    }
    fn lit_as(&self, chat: &El, name: &str) -> Option<El> {
        unsafe {
            let name = self.0.CreatePropertyCondition(UIA_NamePropertyId, &VARIANT::from(BSTR::from(name))).ok()?;
            let on = self.0.CreatePropertyCondition(UIA_IsEnabledPropertyId, &VARIANT::from(true)).ok()?;
            chat.FindFirst(TreeScope_Descendants, &self.0.CreateAndCondition(&name, &on).ok()?).ok()
        }
    }
    /// Khung trang có tên này: tab chat, hoặc "Sessions" là danh sách phiên ở thanh bên.
    fn tabs(&self, root: &El, name: &str) -> Vec<El> {
        self.all(root, UIA_AutomationIdPropertyId, "active-frame").into_iter().filter(|d| unsafe { d.CurrentName() }.is_ok_and(|n| same_tab(&n.to_string(), name))).collect()
    }
    fn hwnd(&self, el: &El) -> Option<HWND> {
        unsafe {
            let up = self.0.RawViewWalker().ok()?;
            let mut at = el.clone();
            for _ in 0..40 {
                if let Ok(h) = at.CurrentNativeWindowHandle() {
                    if !h.is_invalid() {
                        // VS Code có thêm một cửa sổ con chỉ dành cho trình đọc màn hình; phím phải tới cửa sổ ngoài cùng.
                        // RSCode thì ngược lại: cửa sổ ngoài không phải của trang web, gửi phím vào đó là mất chữ.
                        let (root, mut b) = (GetAncestor(h, GA_ROOT), [0u16; 64]);
                        let n = GetClassNameW(root, &mut b) as usize;
                        return Some(if String::from_utf16_lossy(&b[..n]).starts_with("Chrome_") { root } else { h });
                    }
                }
                at = up.GetParentElement(&at).ok()?;
            }
            None
        }
    }
}
fn class(el: &El) -> String {
    unsafe { el.CurrentClassName() }.map(|c| c.to_string()).unwrap_or_default()
}
fn value(el: &El) -> String {
    unsafe { el.GetCurrentPattern(UIA_ValuePatternId).and_then(|p| p.cast::<IUIAutomationValuePattern>()).and_then(|p| p.CurrentValue()) }.map(|v| v.to_string()).unwrap_or_default()
}
fn press(el: &El) -> bool {
    unsafe { el.GetCurrentPattern(UIA_InvokePatternId).and_then(|p| p.cast::<IUIAutomationInvokePattern>()).and_then(|p| p.Invoke()).is_ok() }
}

/// Đang thu nhỏ thì RSCode ngừng vẽ và không nhận chữ: mở ra mà không giành chỗ, xong thu lại như cũ.
struct Shown(HWND, bool);
impl Shown {
    fn new(h: HWND) -> Shown {
        let small = unsafe { IsIconic(h).as_bool() };
        if small {
            unsafe { let _ = ShowWindow(h, SW_SHOWNOACTIVATE); }
            sleep(Duration::from_millis(500));
        }
        Shown(h, small)
    }
}
impl Drop for Shown {
    fn drop(&mut self) {
        if self.1 {
            unsafe { let _ = ShowWindow(self.0, SW_SHOWMINNOACTIVE); }
        }
    }
}

/// Mở đúng tab của phiên trong RSCode, trả về cửa sổ và khung chat.
fn open(ui: &Ui, t: &Target) -> R<(Shown, El)> {
    if ui.1 {
        return open_desktop(ui, t);
    }
    let list = windows_of(t);
    if list.is_empty() {
        return Err("Phiên này không mở trong RSCode".into());
    }
    if t.fresh {
        let mut found: Vec<(HWND, El)> = Vec::new();
        for h in list {
            let Ok(root) = (unsafe { ui.0.ElementFromHandle(h) }) else { continue };
            found.extend(ui.tabs(&root, UNTITLED).into_iter().filter(|d| unsafe { !d.CurrentIsOffscreen().is_ok_and(|o| o.as_bool()) }).map(|d| (h, d)));
        }
        return match found.pop() {
            Some((h, d)) if found.is_empty() => Ok((Shown::new(h), d)),
            Some(_) => Err("RSCode đang mở mấy phiên mới chưa có tên nên em không dám đoán. Sếp nhắn câu đầu bên đó giúp em".into()),
            None => Err(LOST.into()),
        };
    }
    let key = format!("sessions-list-row-{}", t.id);
    let list: Vec<(HWND, El)> = list.into_iter().filter_map(|h| unsafe { ui.0.ElementFromHandle(h).ok().map(|e| (h, e)) }).collect();
    let row = |root: &El| ui.all(root, UIA_AutomationIdPropertyId, &key).into_iter().next();
    // Tìm mà chưa đụng gì tới cửa sổ nào; chỉ khi không thấy mới bật danh sách phiên ở thanh bên.
    let at = list.iter().position(|(_, r)| row(r).is_some()).or_else(|| list.iter().position(|(_, r)| !ui.tabs(r, &t.name).is_empty())).or_else(|| {
        list.iter().position(|(_, r)| {
            ui.tabs(r, "Sessions").is_empty() && ui.all(r, UIA_NamePropertyId, "Claude Code").iter().any(press) && until(4000, || row(r)).is_some()
        })
    });
    let (h, root) = &list[at.ok_or(LOST)?];
    mark("thấy cửa sổ");
    let shown = Shown::new(*h);
    let pressed = row(root).is_some_and(|r| press(&r));
    let mut many = false;
    let chat = until(if pressed { 6000 } else { 600 }, || {
        let mut c = ui.tabs(root, &t.name);
        c.retain(|d| unsafe { !d.CurrentIsOffscreen().is_ok_and(|o| o.as_bool()) });
        many = c.len() > 1;
        if c.len() == 1 { c.pop() } else { None }
    });
    match chat {
        Some(c) => Ok((shown, c)),
        None if many => Err("RSCode đang mở hai tab trùng tên nên em không dám đoán. Sếp đóng bớt hoặc đổi tên một tab".into()),
        None => Err(LOST.into()),
    }
}

/// Claude Desktop tự mở đúng phiên qua địa chỉ claude:// của nó, không phụ thuộc tên hay ngôn ngữ.
fn open_desktop(ui: &Ui, t: &Target) -> R<(Shown, El)> {
    if !t.host.starts_with("local_") || !t.host.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-')) {
        return Err(LOST.into());
    }
    // Lần đầu có người hỏi thì trang mới dựng phần cho trình đọc màn hình, nên hỏi lại vài nhịp.
    let (h, page) = until(900, || ui.page(t)).or_else(|| {
        crate::win::browse(&format!("claude://claude.ai/epitaxy/{}", t.host));
        until(9000, || ui.page(t))
    }).ok_or(LOST)?;
    Ok((Shown::new(h), page))
}

/// Cửa sổ dòng lệnh của phiên CLI: cửa sổ riêng, cửa sổ Windows Terminal chứa nó, hay trình soạn mã có khung lệnh.
fn reveal_console(t: &Target) -> R<()> {
    let (own, title) = crate::console::window(t.pid)?;
    let own = HWND(own as _);
    let seen = |h: HWND| !h.is_invalid() && unsafe { IsWindowVisible(h).as_bool() && GetWindowTextLengthW(h) > 0 };
    let owner = unsafe { GetAncestor(own, GA_ROOTOWNER) };
    let h = if seen(own) {
        own
    } else if owner != own && seen(owner) {
        let ui = Ui::new(t)?;
        // Mỗi thẻ mang tên của phiên trong nó; trùng tên thì chỉ đưa cửa sổ lên, không đoán.
        let mut tabs: Vec<El> = unsafe { ui.0.ElementFromHandle(owner) }.map(|r| ui.kind(&r, UIA_TabItemControlTypeId)).unwrap_or_default();
        tabs.retain(|e| unsafe { e.CurrentName() }.is_ok_and(|n| n.to_string() == title));
        if let [tab] = &tabs[..] {
            let _ = unsafe { tab.GetCurrentPattern(UIA_SelectionItemPatternId).and_then(|p| p.cast::<IUIAutomationSelectionItemPattern>()).and_then(|p| p.Select()) };
        }
        owner
    } else {
        let mut list = windows_of(t);
        if list.len() > 1 {
            let folder = crate::reader::project_name(&t.cwd);
            list.retain(|h| { let mut b = [0u16; 512]; let n = unsafe { GetWindowTextW(*h, &mut b) } as usize; String::from_utf16_lossy(&b[..n]).contains(&folder) });
        }
        match list[..] { [h] => h, _ => return Err("Không tìm ra cửa sổ dòng lệnh của phiên này. Sếp mở giúp em nhé".into()) }
    };
    raise(h);
    Ok(())
}
fn raise(h: HWND) {
    unsafe {
        if IsIconic(h).as_bool() {
            let _ = ShowWindow(h, SW_RESTORE);
        }
        let _ = SetForegroundWindow(h);
    }
}

pub fn reveal(t: &Target) -> R<()> {
    if t.app == "cli" {
        return reveal_console(t);
    }
    let ui = Ui::new(t)?;
    let (mut shown, _) = open(&ui, t)?;
    shown.1 = false;
    raise(shown.0);
    Ok(())
}

pub fn deliver(t: &Target, text: &str) -> R<()> {
    let text = clean(text)?;
    if t.app == "cli" {
        return crate::console::deliver(t.pid, &text);
    }
    let ui = Ui::new(t)?;
    let front = unsafe { GetForegroundWindow() };
    let (_shown, chat) = open(&ui, t)?;
    let back = || unsafe {
        if GetForegroundWindow() != front && !front.is_invalid() {
            let _ = SetForegroundWindow(front);
        }
    };
    mark("mở được tab");
    let done = write(&ui, &chat, &text);
    mark("xong");
    back();
    done
}

/// Bấm nút Dừng của tiện ích. Nó mang tên "Stop" chỉ khi phiên đang chạy; đòi thêm lớp của nút gửi để không trúng nút dừng của thứ khác trong khung chat.
pub fn stop(t: &Target) -> R<()> {
    if !matches!(t.app, "rscode" | "vscode") {
        return Err("Em chưa dừng được phiên ở nơi này. Sếp dừng ngay bên đó giúp em".into());
    }
    let ui = Ui::new(t)?;
    let front = unsafe { GetForegroundWindow() };
    let (_shown, chat) = open(&ui, t)?;
    let button = || ui.all(&chat, UIA_NamePropertyId, "Stop").into_iter().rfind(|b| class(b).contains("sendButton"));
    let done = match until(1500, button) {
        None => Err("Phiên này không có việc nào đang chạy để dừng".into()),
        Some(b) if press(&b) && until(8000, || button().is_none().then_some(())).is_some() => Ok(()),
        Some(_) => Err("Em đã bấm Dừng nhưng phiên chưa dừng. Sếp nhìn bên đó giúp em".into()),
    };
    unsafe {
        if GetForegroundWindow() != front && !front.is_invalid() {
            let _ = SetForegroundWindow(front);
        }
    }
    done
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug, PartialEq)]
pub struct Model {
    /// Nguyên văn dòng trong bảng chọn của RSCode, để bấm đúng dòng đó.
    pub id: String,
    pub name: String,
    pub about: String,
    pub current: bool,
}
/// Một mức suy nghĩ, tên đúng như nơi đang chạy phiên gọi.
#[derive(serde::Serialize, serde::Deserialize, Clone, Debug, PartialEq)]
pub struct Effort {
    pub name: String,
    pub current: bool,
}
impl Effort {
    pub fn list(names: Vec<String>, at: Option<usize>) -> Vec<Effort> {
        names.into_iter().enumerate().map(|(i, name)| Effort { name, current: Some(i) == at }).collect()
    }
}
/// RSCode đọc liền tên với lời tả: tên dừng ở số phiên bản, hoặc ở dấu ngoặc của dòng mặc định.
fn model(row: &str, current: bool) -> Model {
    static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^(Default(?: \([^)]*\))?|\D+? \d[\w.]*(?: \([^)]*\))?)(?:\s+(.*))?$").unwrap());
    let c = NAME.captures(row);
    let part = |i: usize| c.as_ref().and_then(|c| c.get(i)).map(|m| m.as_str().to_string());
    Model { id: row.into(), name: part(1).unwrap_or_else(|| row.into()), about: part(2).unwrap_or_default(), current }
}
/// Dòng đang chọn, theo chữ trên nút model; mặc định và chính model đó cùng một chữ thì theo lần chọn đã biết.
fn point(list: &mut [Model], label: &str, picked: Option<&str>) {
    let at = list.iter().position(|m| Some(m.id.as_str()) == picked && [&m.name, &m.about].iter().any(|t| *t == label))
        .or_else(|| list.iter().position(|m| m.name == label))
        .or_else(|| list.iter().position(|m| m.about == label));
    list.iter_mut().enumerate().for_each(|(i, m)| m.current = Some(i) == at);
}
/// "claude-opus-5-6" trong nhật ký là "Opus 5.6" trên nút.
fn label_of(list: &[Model], log: &str) -> Option<String> {
    list.iter().map(|m| &m.name).find(|n| n.contains(|c: char| c.is_ascii_digit()) && log.contains(&slug(n))).cloned()
}
/// Phiên -> dòng đã chọn gần nhất mà app nhìn thấy.
static PICKED: Mutex<BTreeMap<String, String>> = Mutex::new(BTreeMap::new());
fn picked(id: &str) -> Option<String> {
    PICKED.lock().unwrap().get(id).cloned()
}
fn pill(ui: &Ui, chat: &El) -> Option<El> {
    if ui.1 {
        return ui.kind(chat, UIA_ButtonControlTypeId).into_iter().rfind(|e| {
            let n = unsafe { e.CurrentName() }.map(|n| n.to_string()).unwrap_or_default();
            // "Mô hình: Opus 5.6 Trung bình": sau dấu hai chấm là một chữ rồi tới số phiên bản, và nút phải bung ra được.
            n.split_once(": ").and_then(|(_, m)| m.split_once(' ')).is_some_and(|(a, b)| a.chars().all(char::is_alphabetic) && b.starts_with(|c: char| c.is_ascii_digit()))
                && unsafe { e.GetCurrentPattern(UIA_ExpandCollapsePatternId) }.is_ok()
        });
    }
    unsafe {
        let box_ = ui.0.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(UIA_ComboBoxControlTypeId.0)).ok()?;
        let list = chat.FindAll(TreeScope_Descendants, &box_).ok()?;
        (0..list.Length().unwrap_or(0)).filter_map(|i| list.GetElement(i).ok()).find(|e| e.CurrentName().is_ok_and(|n| n.to_string().contains("Switch model")))
    }
}
fn label(ui: &Ui, pill: &El) -> String {
    if ui.1 {
        return unsafe { pill.CurrentName() }.ok().and_then(|n| n.to_string().split_once(": ").map(|(_, m)| model(m, false).name)).unwrap_or_default();
    }
    unsafe { ui.0.RawViewWalker().and_then(|w| w.GetFirstChildElement(pill)).and_then(|t| t.CurrentName()) }.map(|n| n.to_string()).unwrap_or_default()
}
fn fold(pill: &El, open: bool) -> bool {
    let Ok(p) = (unsafe { pill.GetCurrentPattern(UIA_ExpandCollapsePatternId).and_then(|p| p.cast::<IUIAutomationExpandCollapsePattern>()) }) else { return false };
    // Bảng đang mở sẵn mà bảo mở nữa thì Windows báo lỗi.
    let already = unsafe { p.CurrentExpandCollapseState() }.is_ok_and(|s| s == if open { ExpandCollapseState_Expanded } else { ExpandCollapseState_Collapsed });
    already || unsafe { if open { p.Expand() } else { p.Collapse() } }.is_ok()
}
/// Các dòng model trong bảng đang mở; dòng mức suy nghĩ hay công tắc thì không có trạng thái được chọn.
fn rows(ui: &Ui, chat: &El) -> Vec<(El, Model)> {
    if ui.1 {
        let now = pill(ui, chat).map(|p| label(ui, &p)).unwrap_or_default();
        return ui.kind(chat, UIA_RadioButtonControlTypeId).into_iter().filter(|e| class(e).contains("cds-menu-row"))
            .filter_map(|e| { let m = model(&unsafe { e.CurrentName() }.ok()?.to_string(), false); Some((e, Model { current: m.name == now, ..m })) }).collect();
    }
    let one = |e: El| unsafe {
        let on = e.GetCurrentPattern(UIA_SelectionItemPatternId).and_then(|p| p.cast::<IUIAutomationSelectionItemPattern>()).and_then(|p| p.CurrentIsSelected()).ok()?;
        let name = e.CurrentName().ok()?.to_string();
        (e.CurrentIsEnabled().is_ok_and(|b| b.as_bool()) && !name.is_empty()).then(|| (e, model(&name, on.as_bool())))
    };
    (0..40).map_while(|i| ui.all(chat, UIA_AutomationIdPropertyId, &format!("model-selector-list-option-{i}")).pop()).filter_map(one).collect()
}
/// Bung bảng chọn và chờ danh sách hiện đủ.
fn unfold(ui: &Ui, chat: &El, pill: &El) -> R<Vec<(El, Model)>> {
    let shut = || unsafe { pill.GetCurrentPattern(UIA_ExpandCollapsePatternId).and_then(|p| p.cast::<IUIAutomationExpandCollapsePattern>()).and_then(|p| p.CurrentExpandCollapseState()) }.is_ok_and(|s| s == ExpandCollapseState_Collapsed);
    let (mut before, mut at) = (0, Instant::now());
    let list = fold(pill, true).then(|| until(4000, || {
        let r = rows(ui, chat);
        // Sếp chuyển cửa sổ đúng lúc này thì bảng tự khép lại: mở lại.
        if r.is_empty() && at.elapsed().as_millis() > 700 && shut() {
            fold(pill, true);
            at = Instant::now();
        }
        let steady = !r.is_empty() && r.len() == before;
        before = r.len();
        steady.then_some(r)
    })).flatten();
    list.ok_or_else(|| {
        fold(pill, false);
        "RSCode không mở được bảng chọn model. Sếp chọn ngay bên RSCode giúp em".to_string()
    })
}
/// Xong việc (kể cả hỏng giữa chừng) thì cho người canh nghỉ; lần nhảy cuối có khi tới chậm một nhịp.
struct Stop<'a>(&'a AtomicBool);
impl Drop for Stop<'_> {
    fn drop(&mut self) {
        sleep(Duration::from_millis(60));
        self.0.store(true, Relaxed);
    }
}
/// Bấm hay bung bảng chọn là RSCode tự nhảy lên trước, khoá của Windows không cản được: canh và trả lại ngay cửa sổ sếp đang dùng.
fn keep_front<T>(t: &Target, job: impl FnOnce() -> T) -> T {
    let front = unsafe { GetForegroundWindow() }.0 as isize;
    let theirs: Vec<isize> = windows_of(t).iter().map(|h| h.0 as isize).collect();
    let guard = front != 0 && !theirs.contains(&front);
    let done = AtomicBool::new(false);
    std::thread::scope(|s| {
        s.spawn(|| {
            // Sếp tự chuyển sang cửa sổ khác thì để yên.
            let back = || if theirs.contains(&(unsafe { GetForegroundWindow() }.0 as isize)) {
                unsafe { let _ = SetForegroundWindow(HWND(front as _)); }
            };
            while guard && !done.load(Relaxed) {
                back();
                sleep(Duration::from_millis(5));
            }
        });
        let _stop = Stop(&done);
        job()
    })
}

/// Danh sách model đúng như bảng chọn của RSCode. `known` là danh sách đã đọc ở phiên bản này: có thì không mở bảng nữa. `log` là model trong nhật ký.
pub fn models(t: &Target, known: Option<Vec<Model>>, log: &str) -> R<Vec<Model>> {
    if t.app == "cli" {
        let fresh = known.is_none();
        let mut all = match known { Some(l) => l, None => crate::console::models(t.pid)? };
        if fresh {
            if let Some(m) = all.iter().find(|m| m.current) {
                PICKED.lock().unwrap().insert(t.id.clone(), format!("{log}\n{}", m.id));
            }
        }
        // Nhật ký chỉ ghi model mới từ câu trả lời kế tiếp: còn ghi như lúc chọn thì tin lần chọn, khác đi thì tin nhật ký.
        let mine = picked(&t.id).and_then(|p| p.strip_prefix(&format!("{log}\n")).map(str::to_string));
        let now = mine.clone().or_else(|| label_of(&all, log)).unwrap_or_default();
        point(&mut all, &now, mine.as_deref());
        return Ok(all);
    }
    let ui = Ui::new(t)?;
    let list: Vec<El> = windows_of(t).into_iter().filter_map(|h| unsafe { ui.0.ElementFromHandle(h).ok() }).collect();
    if list.is_empty() {
        return Err("Phiên này không mở trong RSCode".into());
    }
    let seen = |name: &str| list.iter().flat_map(|r| ui.tabs(r, name)).filter(|d| unsafe { !d.CurrentIsOffscreen().is_ok_and(|o| o.as_bool()) }).filter_map(|d| pill(&ui, &d).map(|p| (d, p))).collect::<Vec<_>>();
    let mut mine = if ui.1 { until(900, || ui.page(t)).and_then(|(_, d)| pill(&ui, &d).map(|p| (d, p))).into_iter().collect() } else { seen(if t.fresh { UNTITLED } else { &t.name }) };
    let mine = if mine.len() == 1 { mine.pop() } else { None };
    let mut all = match known {
        Some(l) => l,
        None => keep_front(t, || {
            let (_shown, (chat, pill)) = match mine.clone() {
                Some(m) => (None, m),
                None => {
                    let (shown, chat) = open(&ui, t)?;
                    let p = until(2500, || pill(&ui, &chat)).ok_or(WAITING)?;
                    (Some(shown), (chat, p))
                }
            };
            let l: Vec<Model> = unfold(&ui, &chat, &pill)?.into_iter().map(|r| r.1).collect();
            fold(&pill, false);
            if let Some(m) = l.iter().find(|m| m.current) {
                PICKED.lock().unwrap().insert(t.id.clone(), m.id.clone());
            }
            R::Ok(l)
        })?,
    };
    let now = mine.map(|(_, p)| label(&ui, &p)).filter(|l| !l.is_empty()).or_else(|| label_of(&all, log)).unwrap_or_default();
    point(&mut all, &now, picked(&t.id).as_deref());
    Ok(all)
}

/// Trò chuyện đã dài thì Claude Desktop hỏi lại một câu về chính lần đổi này: nút đồng ý mang đúng chữ của tên hộp ("Chuyển mô hình?").
fn agree(ui: &Ui, chat: &El, m: &Model) -> bool {
    if !ui.1 {
        return true;
    }
    let name = |e: &El| unsafe { e.CurrentName() }.map(|n| n.to_string()).unwrap_or_default();
    let changed = || pill(ui, chat).is_some_and(|p| label(ui, &p) == m.name);
    let ask = || ui.kind(chat, UIA_WindowControlTypeId).into_iter().find(|d| class(d).contains("cds-dialog") && ui.kind(d, UIA_TextControlTypeId).iter().any(|t| name(t).starts_with(&m.name)));
    let Some(d) = until(1500, || ask().map(Some).or_else(|| changed().then_some(None))).flatten() else { return true };
    let buttons = ui.kind(&d, UIA_ButtonControlTypeId);
    let title = name(&d);
    match buttons.iter().find(|b| name(b) == title.trim_end_matches('?').trim_end()) {
        Some(b) => press(b),
        None => { buttons.first().map(press); false }
    }
}
/// Chọn model trong đúng phiên rồi nhìn lại nút model; trả về danh sách vừa thấy để nhớ.
pub fn set_model(t: &Target, id: &str, log: &str) -> R<Vec<Model>> {
    if t.app == "cli" {
        let all = crate::console::set_model(t.pid, id)?;
        PICKED.lock().unwrap().insert(t.id.clone(), format!("{log}\n{id}"));
        return Ok(all);
    }
    let ui = Ui::new(t)?;
    keep_front(t, || {
        let (_shown, chat) = open(&ui, t)?;
        let pill = until(2500, || pill(&ui, &chat)).ok_or(WAITING)?;
        let before = label(&ui, &pill);
        let list = unfold(&ui, &chat, &pill)?;
        let all: Vec<Model> = list.iter().map(|r| r.1.clone()).collect();
        let Some((row, m)) = list.into_iter().find(|r| r.1.id == id) else {
            fold(&pill, false);
            return Err("RSCode không còn model này. Sếp mở lại danh sách rồi chọn giúp em".into());
        };
        let ok = m.current || press(&row) && agree(&ui, &chat, &m) && {
            let right = || { let l = label(&ui, &pill); l == m.name || l == m.about };
            // Chữ trên nút đổi ngay khi bấm, RSCode từ chối thì nó quay về: đợi một nhịp rồi nhìn lại.
            until(8000, || right().then_some(())).is_some() && { sleep(Duration::from_millis(1200)); right() }
                // Chữ không đổi (mặc định với chính model đó) thì phải mở bảng ra xem dấu chọn.
                && (label(&ui, &pill) != before || unfold(&ui, &chat, &pill)?.iter().any(|r| r.1.current && r.1.id == id))
        };
        fold(&pill, false);
        if !ok {
            return Err("RSCode chưa đổi model. Sếp thử lại, hoặc chọn ngay bên RSCode".into());
        }
        PICKED.lock().unwrap().insert(t.id.clone(), id.to_string());
        Ok(all)
    })
}

fn name_of(el: &El) -> String {
    unsafe { el.CurrentName() }.map(|n| n.to_string()).unwrap_or_default()
}
/// Mức suy nghĩ ghi trên nút model; rỗng là model này không có mức nào.
fn effort_label(ui: &Ui, pill: &El) -> String {
    if ui.1 {
        return name_of(pill).split_once(": ").map(|(_, m)| model(m, false).about).unwrap_or_default();
    }
    unsafe { ui.0.RawViewWalker().and_then(|w| w.GetFirstChildElement(pill).and_then(|a| w.GetNextSiblingElement(&a))) }.map(|e| name_of(&e)).unwrap_or_default()
}
/// Thanh kéo của tiện ích chỉ nói số nấc và tên nấc đang đứng. Đủ năm nấc thì là cả năm tên của tiện ích; ít hơn mà chưa chắc tên thì gọi bằng số thứ tự.
fn steps_of(max: usize, at: usize, now: &str) -> Vec<String> {
    const ALL: [&str; 5] = ["Low", "Medium", "High", "Extra high", "Max"];
    let sure = if max == ALL.len() { max } else { 3.min(max) };
    let fits = max <= ALL.len() && (at >= sure || ALL[at] == now || now == "Auto");
    (0..max).map(|i| if i == at && now != "Auto" { now.to_string() } else if fits && i < sure { ALL[i].into() } else { format!("{}/{max}", i + 1) }).collect()
}
/// Thanh kéo mức suy nghĩ trong bảng chọn model đang mở: (thanh, số nấc, nấc đang đứng).
fn slider(ui: &Ui, chat: &El) -> Option<(El, usize, usize)> {
    let e = ui.kind(chat, UIA_SliderControlTypeId).into_iter().find(|e| name_of(e) == "Effort")?;
    let r: IUIAutomationRangeValuePattern = unsafe { e.GetCurrentPattern(UIA_RangeValuePatternId).and_then(|p| p.cast()) }.ok()?;
    let (max, at) = unsafe { (r.CurrentMaximum().ok()? as usize, r.CurrentValue().ok()? as usize) };
    (max > 0 && (1..=max).contains(&at)).then_some((e, max, at - 1))
}
/// Claude Desktop để các mức trong bảng con của dòng mang tên mức đang dùng; mở ra rồi lấy từng mức.
fn sublist(ui: &Ui, chat: &El, now: &str) -> Vec<El> {
    let Some(item) = ui.kind(chat, UIA_MenuItemControlTypeId).into_iter().find(|e| name_of(e).ends_with(&format!(" {now}")) && class(e).contains("cds-menu-row")) else { return vec![] };
    let title = name_of(&item);
    let inside = || ui.kind(chat, UIA_MenuControlTypeId).into_iter().find(|m| name_of(m) == title).map(|m| ui.kind(&m, UIA_RadioButtonControlTypeId)).filter(|l| !l.is_empty());
    if inside().is_none() {
        fold(&item, true);
    }
    until(2500, inside).unwrap_or_default()
}
/// "Trung bình Được đề xuất" là mức "Trung bình" kèm lời khuyên; giao diện không tách hai phần đó ra.
fn bare(row: &str) -> String {
    ["Được đề xuất", "Recommended"].iter().find_map(|b| row.strip_suffix(b)).unwrap_or(row).trim().to_string()
}
/// Chữ trên nút với tên mức; ngôn ngữ khác thì lời khuyên còn dính ở cuối tên.
fn at_level(names: &[String], now: &str) -> Option<usize> {
    names.iter().position(|n| n == now).or_else(|| names.iter().position(|n| n.starts_with(&format!("{now} "))))
}
/// Tên các mức và mức đang dùng, khi bảng chọn đang mở.
fn levels(ui: &Ui, chat: &El, pill: &El) -> (Vec<String>, Option<usize>) {
    let now = effort_label(ui, pill);
    if now.is_empty() {
        return (vec![], None);
    }
    if ui.1 {
        let names: Vec<String> = sublist(ui, chat, &now).iter().map(|r| bare(&name_of(r))).collect();
        let at = at_level(&names, &now);
        return (names, at);
    }
    let Some((e, max, at)) = until(1500, || slider(ui, chat)) else { return (vec![], None) };
    let now = value(&e);
    (steps_of(max, at, &now), (now != "Auto").then_some(at))
}
/// "claude-opus-5-6" với "Opus 5.6" là một.
fn slug(s: &str) -> String {
    s.to_lowercase().replace(['.', ' '], "-")
}
/// Nơi chạy và model -> tên các mức đã thấy, để lần sau chỉ nhìn chữ trên nút, khỏi mở bảng.
static LEVELS: Mutex<BTreeMap<(&'static str, String), Vec<String>>> = Mutex::new(BTreeMap::new());

/// Các mức suy nghĩ của model phiên đang dùng; rỗng là không có. Không mức nào `current` là chưa rõ đang ở mức nào.
pub fn efforts(t: &Target, log: &str) -> R<Vec<Effort>> {
    if t.app == "cli" {
        return crate::console::efforts(t.pid);
    }
    let ui = Ui::new(t)?;
    let mine = if ui.1 { until(900, || ui.page(t)).map(|p| p.1) } else {
        let mut l: Vec<El> = windows_of(t).into_iter().filter_map(|h| unsafe { ui.0.ElementFromHandle(h).ok() }).flat_map(|r| ui.tabs(&r, if t.fresh { UNTITLED } else { &t.name })).filter(|d| unsafe { !d.CurrentIsOffscreen().is_ok_and(|o| o.as_bool()) }).collect();
        if l.len() == 1 { l.pop() } else { None }
    }.and_then(|c| pill(&ui, &c).map(|p| (c, p)));
    mark(if mine.is_some() { "thấy nút" } else { "không thấy nút" });
    let known = |is: &dyn Fn(&str) -> bool| LEVELS.lock().unwrap().iter().find(|((a, m), _)| *a == t.app && is(m)).map(|e| e.1.clone());
    if let Some((_, p)) = &mine {
        let now = effort_label(&ui, p);
        if now.is_empty() {
            return Ok(vec![]);
        }
        let model = slug(&label(&ui, p));
        if let Some(names) = known(&|m| m == model) {
            let at = at_level(&names, &now);
            return Ok(Effort::list(names, at));
        }
    } else if let Some(names) = known(&|m| log.contains(m)) {
        // Tab đang khuất: không lật tab của sếp chỉ để nhìn.
        return Ok(Effort::list(names, None));
    }
    keep_front(t, || {
        let (_shown, (chat, pill)) = match mine {
            Some(m) => (None, m),
            None => {
                let (shown, chat) = open(&ui, t)?;
                let p = until(2500, || pill(&ui, &chat)).ok_or(WAITING)?;
                (Some(shown), (chat, p))
            }
        };
        unfold(&ui, &chat, &pill)?;
        mark("mở được bảng");
        let (names, at) = levels(&ui, &chat, &pill);
        mark("đọc xong");
        fold(&pill, false);
        if !names.is_empty() {
            LEVELS.lock().unwrap().insert((t.app, slug(&label(&ui, &pill))), names.clone());
        }
        Ok(Effort::list(names, at))
    })
}
/// Chọn mức suy nghĩ trong đúng phiên rồi đọc lại từ chính nút và thanh của nó.
pub fn set_effort(t: &Target, name: &str) -> R<Vec<Effort>> {
    if t.app == "cli" {
        return crate::console::set_effort(t.pid, name);
    }
    let ui = Ui::new(t)?;
    keep_front(t, || {
        let (_shown, chat) = open(&ui, t)?;
        let pill = until(2500, || pill(&ui, &chat)).ok_or(WAITING)?;
        unfold(&ui, &chat, &pill)?;
        let (names, at) = levels(&ui, &chat, &pill);
        let Some(want) = names.iter().position(|n| n == name) else {
            fold(&pill, false);
            LEVELS.lock().unwrap().clear();
            return Err("Model đang dùng không có mức này. Sếp mở lại danh sách rồi chọn giúp em".into());
        };
        let done = at == Some(want) || if ui.1 {
            let now = effort_label(&ui, &pill);
            sublist(&ui, &chat, &now).get(want).is_some_and(press) && until(4000, || (at_level(&names, &effort_label(&ui, &pill)) == Some(want)).then_some(())).is_some()
        } else {
            step(&ui, &chat, want)
        };
        // Nơi đó từ chối thì chữ quay về mức cũ: đợi một nhịp rồi nhìn lại.
        sleep(Duration::from_millis(1200));
        let now = effort_label(&ui, &pill);
        let right = if ui.1 { at_level(&names, &now) == Some(want) } else { slider(&ui, &chat).is_none_or(|s| s.2 == want) && (now == name || name.contains('/')) };
        fold(&pill, false);
        if !done || !right {
            return Err("RSCode chưa đổi mức suy nghĩ. Sếp thử lại, hoặc chọn ngay bên RSCode".into());
        }
        Ok(Effort::list(names.into_iter().enumerate().map(|(i, n)| if i == want { now.clone() } else { n }).collect(), Some(want)))
    })
}
/// Tiện ích chỉ cho đi từng nấc bằng phím mũi tên: mỗi lần bấm phải thấy con trỏ đang ở đúng thanh, bấm xong phải thấy nó tới nấc kế.
fn step(ui: &Ui, chat: &El, want: usize) -> bool {
    let Some((bar, _, mut at)) = slider(ui, chat) else { return false };
    let Some(hwnd) = ui.hwnd(&bar) else { return false };
    let here = || unsafe { bar.CurrentHasKeyboardFocus() }.is_ok_and(|b| b.as_bool());
    while at != want {
        let ready = here() || unsafe {
            let _ = LockSetForegroundWindow(LSFW_LOCK);
            let ok = bar.SetFocus().is_ok();
            let _ = LockSetForegroundWindow(LSFW_UNLOCK);
            hold_keys(hwnd);
            ok && until(700, || here().then_some(())).is_some()
        };
        if !ready {
            return false;
        }
        let (key, scan, next) = if at < want { (0x27, 0x014D_0001u32, at + 1) } else { (0x25, 0x014B_0001, at - 1) };
        unsafe {
            let _ = PostMessageW(Some(hwnd), WM_KEYDOWN, WPARAM(key), LPARAM(scan as isize));
            let _ = PostMessageW(Some(hwnd), WM_KEYUP, WPARAM(key), LPARAM((scan | 0xC000_0000) as isize));
        }
        if until(1500, || slider(ui, chat).filter(|s| s.2 == next)).is_none() {
            return false;
        }
        at = next;
    }
    true
}

/// Đưa con trỏ về đầu ô.
fn to_start(input: &El) -> bool {
    let go = || unsafe {
        let all = input.GetCurrentPattern(UIA_TextPatternId)?.cast::<IUIAutomationTextPattern>()?.DocumentRange()?;
        all.MoveEndpointByRange(TextPatternRangeEndpoint_End, &all, TextPatternRangeEndpoint_Start)?;
        all.Select()
    };
    let ok = go().is_ok();
    sleep(Duration::from_millis(40));
    ok
}
/// Đặt con trỏ qua đường trình đọc màn hình có khi đưa bàn phím vào cửa sổ con của VS Code, chữ gõ rơi mất: trả về cửa sổ ngoài.
fn hold_keys(hwnd: HWND) {
    unsafe {
        let (me, them) = (GetCurrentThreadId(), GetWindowThreadProcessId(hwnd, None));
        let _ = AttachThreadInput(me, them, true);
        if GetAncestor(GetFocus(), GA_ROOT) == hwnd && GetFocus() != hwnd {
            let _ = SetFocus(Some(hwnd));
        }
        let _ = AttachThreadInput(me, them, false);
    }
}
/// Shift+Enter gửi ngầm: mượn trạng thái phím của luồng đang giữ cửa sổ đó, bàn phím thật không bị đụng tới.
fn new_line(hwnd: HWND) {
    unsafe {
        let (me, them) = (GetCurrentThreadId(), GetWindowThreadProcessId(hwnd, None));
        let _ = AttachThreadInput(me, them, true);
        let mut keys = [0u8; 256];
        let _ = GetKeyboardState(&mut keys);
        let old = keys;
        for k in [0x10, 0xA0] {
            keys[k] |= 0x80;
        }
        let _ = SetKeyboardState(&keys);
        let _ = PostMessageW(Some(hwnd), WM_KEYDOWN, WPARAM(0x0D), LPARAM(0x001C_0001));
        sleep(Duration::from_millis(40));
        let _ = PostMessageW(Some(hwnd), WM_KEYUP, WPARAM(0x0D), LPARAM(0xC01C_0001u32 as isize));
        let _ = SetKeyboardState(&old);
        let _ = AttachThreadInput(me, them, false);
    }
}

fn write(ui: &Ui, chat: &El, text: &str) -> R<()> {
    let send = || ui.lit(chat);
    // Claude Desktop đang hỏi mà ô nhập vẫn mở: gửi lúc này là trả lời câu hỏi thay sếp.
    if ui.1 && ui.kind(chat, UIA_ButtonControlTypeId).iter().any(|b| class(b).contains("cds-question")) {
        return Err(WAITING.into());
    }
    let input = until(2500, || ui.input(chat)).ok_or(WAITING)?;
    // Nút Gửi chỉ sáng khi ô đã có chữ: đó là chữ sếp gõ dở bên RSCode, không được đè lên.
    if send().is_some() {
        return Err("Ô chat bên RSCode đang có chữ sếp gõ dở. Sếp gửi hoặc xoá nó trước nhé".into());
    }
    let value: IUIAutomationValuePattern = unsafe { input.GetCurrentPattern(UIA_ValuePatternId).and_then(|p| p.cast()) }.map_err(|_| "RSCode không cho điền chữ vào ô chat")?;
    let hwnd = ui.hwnd(&input).ok_or(LOST)?;
    let read = || unsafe { value.CurrentValue() }.map(|v| v.to_string().replace("\r\n", "\n").replace('\u{a0}', " ")).unwrap_or_default();
    // Hộp xin quyền có thể bật lên bất cứ lúc nào và nhận phím: con trỏ không còn trong ô chat thì không gõ gì nữa.
    let here = || unsafe { input.CurrentHasKeyboardFocus().is_ok_and(|b| b.as_bool()) };
    // Tab vừa mở hoặc RSCode đang bận thì con trỏ tới chậm: xin lại vài lần, chờ thấy nó ở đúng ô mới gõ.
    let focus = || (0..4).any(|_| unsafe {
        let _ = LockSetForegroundWindow(LSFW_LOCK);
        let ok = input.SetFocus().is_ok();
        let _ = LockSetForegroundWindow(LSFW_UNLOCK);
        hold_keys(hwnd);
        ok && until(700, || here().then_some(())).is_some()
    });
    // Điền chữ không báo cho trang biết; gõ một dấu cách rồi xoá đi thì trang mới nhận.
    let nudge = || unsafe {
        let _ = PostMessageW(Some(hwnd), WM_CHAR, WPARAM(0x20), LPARAM(0x0039_0001));
        sleep(Duration::from_millis(60));
        let _ = PostMessageW(Some(hwnd), WM_KEYDOWN, WPARAM(0x08), LPARAM(0x000E_0001));
        let _ = PostMessageW(Some(hwnd), WM_KEYUP, WPARAM(0x08), LPARAM(0xC00E_0001u32 as isize));
    };
    let fill = |s: &str| {
        let ok = focus() && { mark("có con trỏ"); true } && unsafe { value.SetValue(&BSTR::from(s)) }.is_ok() && here();
        if ok {
            nudge();
        }
        ok
    };
    // Chữ điền thẳng bị dính các dòng vào nhau, nên tin nhiều dòng phải gõ từng chữ, xuống dòng bằng Shift+Enter.
    // Gõ từ dòng cuối ngược lên: xuống dòng ngay sau một dòng "- ..." thì RSCode tự chèn thêm gạch đầu dòng.
    // Claude Desktop nhận nguyên tin nhiều dòng, chỉ là đọc lại thì thiếu dòng trống.
    let same = || if ui.1 { read().split_whitespace().eq(text.split_whitespace()) } else { read().trim() == text };
    let put = || if text.contains('\n') && !ui.1 {
        fill("") && until(1500, || (read().trim() != text && send().is_none()).then_some(())).is_some() && {
            sleep(Duration::from_millis(120));
            let lines: Vec<&str> = text.split('\n').collect();
            lines.iter().enumerate().rev().all(|(i, line)| {
                for part in line.encode_utf16().collect::<Vec<_>>().chunks(40) {
                    if !here() {
                        return false;
                    }
                    for c in part {
                        let _ = unsafe { PostMessageW(Some(hwnd), WM_CHAR, WPARAM(*c as usize), LPARAM(1)) };
                    }
                    sleep(Duration::from_millis(10));
                }
                let below = lines[i..].join("\n");
                until(1500, || (line.is_empty() || read().trim_end() == below.trim_end()).then_some(())).is_some()
                    && (i == 0 || (to_start(&input) && here() && { new_line(hwnd); sleep(Duration::from_millis(40)); to_start(&input) }))
            })
        }
    } else {
        fill(text)
    };
    // Nút Gửi chưa sáng nghĩa là chưa có gì được gửi, nên làm lại lượt nữa vẫn an toàn.
    mark("sẵn sàng gõ");
    let ready = || send().filter(|_| same());
    let lit = || ready().and_then(|_| { sleep(Duration::from_millis(40)); ready() });
    let button = (0..3).find_map(|_| {
        if !put() {
            return None;
        }
        // Cửa sổ vừa được gọi lên có thể nuốt mất phím đầu: chưa thấy nút sáng thì gõ nhắc lại.
        (0..12).find_map(|_| until(180 + text.len() as u64 / 4, lit).or_else(|| { if focus() { nudge(); } None }))
    });
    mark("nút sáng");
    if let Some(b) = button {
        if press(&b) {
            if until(8000, || (!same()).then_some(())).is_some() {
                return Ok(());
            }
            // Đã bấm mà ô chưa trống: không gửi lại, kẻo tin tới hai lần.
            return Err("Em đã bấm gửi nhưng RSCode chưa phản hồi. Sếp nhìn bên đó xem tin tới chưa rồi hãy gửi lại".into());
        }
    }
    // Dọn chữ của mình, không để lại trong ô.
    unsafe { let _ = value.SetValue(&BSTR::new()); }
    if here() {
        fill("");
    }
    Err("RSCode chưa nhận được tin. Sếp thử gửi lại, hoặc nhắn thẳng bên RSCode".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_text() {
        assert_eq!(clean("  a\r\nb\u{8}\u{1b}\tc \n").unwrap(), "a\nb\tc");
        assert_eq!(clean("/compact").unwrap(), "/compact");
        assert!(clean(" \n\u{0} ").is_err());
        assert!(clean(&"ừ".repeat(MAX + 1)).is_err());
    }
    #[test]
    fn reads_model_rows() {
        let m = |s: &str| { let m = model(s, false); (m.name, m.about) };
        let t = |a: &str, b: &str| (a.to_string(), b.to_string());
        assert_eq!(m("Default (recommended) Opus 5.6"), t("Default (recommended)", "Opus 5.6"));
        assert_eq!(m("Opus 5.6 For complex work and everyday tasks"), t("Opus 5.6", "For complex work and everyday tasks"));
        assert_eq!(m("Sonnet 5.6 (1M context) Dài"), t("Sonnet 5.6 (1M context)", "Dài"));
        assert_eq!(m("Tên lạ"), t("Tên lạ", ""));
        let mut l: Vec<Model> = ["Default (recommended) Opus 5.6", "Opus 5.6 For complex work", "Haiku 5.5 Fastest"].iter().map(|s| model(s, false)).collect();
        let mut on = |label: &str, picked| { point(&mut l, label, picked); l.iter().position(|m| m.current) };
        assert_eq!((on("Opus 5.6", None), on("Opus 5.6", Some("Default (recommended) Opus 5.6")), on("Haiku 5.5", Some("Opus 5.6 For complex work")), on("", None)), (Some(1), Some(0), Some(2), None));
        assert_eq!(label_of(&l, "claude-haiku-5-5").as_deref(), Some("Haiku 5.5"));
        assert_eq!(label_of(&l, ""), None);
    }
    #[test]
    fn names_effort_steps() {
        assert_eq!(steps_of(5, 1, "Medium"), ["Low", "Medium", "High", "Extra high", "Max"]);
        // Chỉ nói tên khi chắc: nấc cuối của thanh bốn nấc có thể là hai tên khác nhau.
        assert_eq!(steps_of(4, 0, "Low"), ["Low", "Medium", "High", "4/4"]);
        assert_eq!(steps_of(4, 3, "Max"), ["Low", "Medium", "High", "Max"]);
        assert_eq!(steps_of(3, 0, "Lạ"), ["Lạ", "2/3", "3/3"]);
        assert_eq!(steps_of(6, 5, "Max"), ["1/6", "2/6", "3/6", "4/6", "5/6", "Max"]);
        assert_eq!((bare("Trung bình Được đề xuất"), bare("Cao")), ("Trung bình".into(), "Cao".into()));
        let l = ["Thấp", "Moyen Conseillé", "Cao", "Cao hơn"].map(String::from);
        assert_eq!((at_level(&l, "Moyen"), at_level(&l, "Cao"), at_level(&l, "Cao hơn"), at_level(&l, "Tối đa")), (Some(1), Some(2), Some(3), None));
    }
    #[test]
    fn finds_the_right_program() {
        let p = |id, parent, name: &str| (id, parent, name.to_string());
        let list = [
            p(1, 0, "explorer.exe"), p(10, 1, "rscode.exe"), p(11, 10, "rscode.exe"), p(12, 11, "claude.exe"),
            p(20, 10, "powershell.exe"), p(21, 20, "code.exe"), p(22, 21, "code.exe"), p(23, 22, "claude.exe"),
            p(30, 1, "claude.exe"), p(31, 30, "claude.exe"), p(40, 1, "cmd.exe"), p(41, 40, "claude.exe"), p(50, 50, "lặp.exe"),
        ];
        let at = |pid| climb(&list, pid, editor);
        assert_eq!((at(12), at(23), at(41), at(31)), (Some((10, "rscode")), Some((21, "vscode")), None, None));
        assert_eq!((at(50), at(99)), (None, None));
        let desk = |n: &str| (n == "claude.exe").then_some("desktop");
        assert_eq!((climb(&list, 31, desk), climb(&list, 41, desk)), (Some((30, "desktop")), None));
    }
    #[test]
    fn matches_tab_names() {
        assert!(same_tab("Sửa giỏ hàng", "Sửa giỏ hàng"));
        assert!(same_tab("Sửa giỏ hàng và…", "Sửa giỏ hàng và đơn hàng"));
        assert!(!same_tab("Sửa…", "Sửa giỏ hàng"));
        assert!(!same_tab("Sửa giỏ", "Sửa giỏ hàng"));
    }
    /// Phiên thử, khai qua THU_*; THU_NOI là vscode, cli hay desktop (kèm THU_MA là mã phiên Desktop), bỏ trống là rscode.
    fn target() -> Target {
        let v = |k: &str| std::env::var(k).unwrap_or_default();
        let app = ["vscode", "cli", "desktop"].into_iter().find(|a| *a == v("THU_NOI")).unwrap_or("rscode");
        Target { pid: v("THU_PID").parse().unwrap(), id: v("THU_ID"), name: v("THU_TEN"), fresh: !v("THU_MOI").is_empty(), app, host: v("THU_MA"), cwd: v("THU_CWD") }
    }
    /// Đo tốc độ tìm trong cửa sổ RSCode, chỉ nhìn, không bấm hay gõ gì: THU_PID, THU_TEN.
    #[test]
    #[ignore]
    fn look() {
        let v = |k: &str| std::env::var(k).unwrap_or_default();
        let t = target();
        let ui = Ui::new(&t).unwrap();
        for h in windows_of(&t) {
            let root = unsafe { ui.0.ElementFromHandle(h).unwrap() };
            for _ in 0..2 {
                let at = Instant::now();
                let tabs = ui.tabs(&root, &v("THU_TEN"));
                let a = at.elapsed();
                let Some(chat) = tabs.first() else { println!("không thấy tab, {a:?}"); continue };
                let at = Instant::now();
                let input = ui.named(chat, "Message input");
                let b = at.elapsed();
                let at = Instant::now();
                let send = ui.named(chat, "Send message");
                println!("tab {a:?}, ô chữ {b:?} {}, nút {:?} {}", input.is_some(), at.elapsed(), send.is_some());
            }
        }
    }
    /// Gửi thật vào một phiên thử: THU_PID, THU_ID, THU_TEN, THU_CHU; bỏ THU_CHU thì chỉ mở tab.
    #[test]
    #[ignore]
    fn real() {
        let v = |k: &str| std::env::var(k).unwrap_or_default();
        let t = target();
        let at = Instant::now();
        mark("bắt đầu");
        if !v("THU_DUNG").is_empty() {
            println!("{:?} sau {:?}", stop(&t), at.elapsed());
            return;
        }
        if !v("THU_MUC").is_empty() {
            for want in v("THU_MUC").split('|') {
                let at = Instant::now();
                println!("{want}: {:?} sau {:?}", if want == "?" { efforts(&t, "") } else { set_effort(&t, want) }, at.elapsed());
            }
            return;
        }
        if !v("THU_MODEL").is_empty() {
            let front = || unsafe { GetForegroundWindow().0 };
            println!("trước {:?}", front());
            let l = models(&t, None, "");
            println!("{l:?} sau {:?}, cửa sổ {:?}", at.elapsed(), front());
            let at = Instant::now();
            println!("đọc lại {:?} sau {:?}", models(&t, l.ok(), "").map(|l| l.into_iter().find(|m| m.current)), at.elapsed());
            for want in v("THU_MODEL").split('|') {
                let at = Instant::now();
                println!("{want}: {:?} sau {:?}, cửa sổ {:?}", set_model(&t, want, "").map(|_| ()), at.elapsed(), front());
            }
            return;
        }
        let r = if v("THU_CHU").is_empty() { reveal(&t) } else { deliver(&t, &v("THU_CHU")) };
        println!("{r:?} sau {:?}", at.elapsed());
    }
}
