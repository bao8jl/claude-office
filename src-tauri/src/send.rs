//! Chuyển lời của sếp vào đúng ô chat của phiên trong RSCode rồi bấm nút Gửi ở đó, qua UI Automation (thứ trình đọc màn hình vẫn dùng).
//! Tin đi đúng đường RSCode vẫn đi: quyền, hàng đợi, lệnh / đều do RSCode lo. Không bao giờ bấm vào hộp xin quyền.
use std::thread::sleep;
use std::time::{Duration, Instant};
use windows::core::{Interface, BOOL, BSTR};
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, WPARAM};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyboardState, SetKeyboardState};
use windows::Win32::UI::WindowsAndMessaging::*;

#[derive(Clone)]
pub struct Target {
    pub pid: u32,
    pub id: String,
    /// Tên phiên, cũng là tên tab trong RSCode.
    pub name: String,
    /// Phiên vừa mở chưa nói câu nào: chưa có trong danh sách phiên, tab còn mang tên chung.
    pub fresh: bool,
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

/// Tiến trình RSCode đang chạy phiên Claude này: đi ngược lên tiến trình cha.
pub fn editor_of(pid: u32) -> Option<u32> {
    let mut list = Vec::new();
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
        let mut e = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(snap, &mut e).is_ok();
        while more {
            let len = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(0);
            list.push((e.th32ProcessID, e.th32ParentProcessID, String::from_utf16_lossy(&e.szExeFile[..len]).to_lowercase()));
            more = Process32NextW(snap, &mut e).is_ok();
        }
        let _ = CloseHandle(snap);
    }
    let (mut at, mut editor) = (pid, None);
    for _ in 0..8 {
        let Some((id, parent, name)) = list.iter().find(|p| p.0 == at) else { break };
        if name == "rscode.exe" {
            editor = Some(*id);
        }
        at = *parent;
    }
    editor
}
fn windows_of(pid: u32) -> Vec<HWND> {
    let Some(editor) = editor_of(pid) else { return vec![] };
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

struct Ui(IUIAutomation);
impl Ui {
    fn new() -> R<Ui> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).map(Ui).map_err(|e| format!("Windows không cho nối với RSCode: {}", e.message()))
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
    /// Nút Gửi đang sáng. Khi ô trống mà phiên đang làm thì chính nút này là nút Dừng, nên tên và độ sáng phải hỏi trong cùng một lần.
    fn lit(&self, chat: &El) -> Option<El> {
        unsafe {
            let name = self.0.CreatePropertyCondition(UIA_NamePropertyId, &VARIANT::from(BSTR::from("Send message"))).ok()?;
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
                        return Some(h);
                    }
                }
                at = up.GetParentElement(&at).ok()?;
            }
            None
        }
    }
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
    let list = windows_of(t.pid);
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

pub fn reveal(t: &Target) -> R<()> {
    let ui = Ui::new()?;
    let (mut shown, _) = open(&ui, t)?;
    shown.1 = false;
    unsafe {
        if IsIconic(shown.0).as_bool() {
            let _ = ShowWindow(shown.0, SW_RESTORE);
        }
        let _ = SetForegroundWindow(shown.0);
    }
    Ok(())
}

pub fn deliver(t: &Target, text: &str) -> R<()> {
    let text = clean(text)?;
    let front = unsafe { GetForegroundWindow() };
    let ui = Ui::new()?;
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
    let input = until(2500, || ui.named(chat, "Message input")).ok_or(WAITING)?;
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
    let put = || if text.contains('\n') {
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
    let ready = || send().filter(|_| read().trim() == text);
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
            if until(8000, || (read().trim() != text).then_some(())).is_some() {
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
    fn matches_tab_names() {
        assert!(same_tab("Sửa giỏ hàng", "Sửa giỏ hàng"));
        assert!(same_tab("Sửa giỏ hàng và…", "Sửa giỏ hàng và đơn hàng"));
        assert!(!same_tab("Sửa…", "Sửa giỏ hàng"));
        assert!(!same_tab("Sửa giỏ", "Sửa giỏ hàng"));
    }
    /// Đo tốc độ tìm trong cửa sổ RSCode, chỉ nhìn, không bấm hay gõ gì: THU_PID, THU_TEN.
    #[test]
    #[ignore]
    fn look() {
        let v = |k: &str| std::env::var(k).unwrap_or_default();
        let ui = Ui::new().unwrap();
        for h in windows_of(v("THU_PID").parse().unwrap()) {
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
        let t = Target { pid: v("THU_PID").parse().unwrap(), id: v("THU_ID"), name: v("THU_TEN"), fresh: false };
        let at = Instant::now();
        mark("bắt đầu");
        let r = if v("THU_CHU").is_empty() { reveal(&t) } else { deliver(&t, &v("THU_CHU")) };
        println!("{r:?} sau {:?}", at.elapsed());
    }
}
