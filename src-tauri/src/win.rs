//! Vài việc phải hỏi thẳng Windows.
use windows_sys::Win32::Foundation::{CloseHandle, FILETIME, STILL_ACTIVE};
use windows_sys::Win32::System::SystemInformation::GetLocalTime;
use windows_sys::Win32::System::Threading::{GetExitCodeProcess, GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};

/// Tiến trình còn sống, và đúng là tiến trình cũ chứ không phải số pid được dùng lại.
pub fn alive(pid: u32, started: Option<u64>) -> bool {
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return false;
        }
        let mut code = 0;
        let mut ok = GetExitCodeProcess(h, &mut code) != 0 && code == STILL_ACTIVE as u32;
        let zero = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
        let (mut made, mut b, mut c, mut d) = (zero, zero, zero, zero);
        if let (true, Some(want)) = (ok, started) {
            if GetProcessTimes(h, &mut made, &mut b, &mut c, &mut d) != 0 {
                let got = (made.dwHighDateTime as u64) << 32 | made.dwLowDateTime as u64;
                ok = got.abs_diff(want) < 50_000_000; // 5 giây
            }
        }
        CloseHandle(h);
        ok
    }
}

/// Mở một địa chỉ bằng trình duyệt mặc định của sếp.
pub fn browse(url: &str) {
    let w = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let (open, url) = (w("open"), w(url));
    unsafe { windows_sys::Win32::UI::Shell::ShellExecuteW(std::ptr::null_mut(), open.as_ptr(), url.as_ptr(), std::ptr::null(), std::ptr::null(), 1) };
}

/// Cửa sổ đang mở và không thu nhỏ. Hỏi thẳng Windows vì trạng thái Tauri nhớ sẵn có lúc bị cũ.
pub fn on_screen(window: windows_sys::Win32::Foundation::HWND) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{IsIconic, IsWindowVisible};
    unsafe { IsWindowVisible(window) != 0 && IsIconic(window) == 0 }
}

/// Nửa đêm gần nhất theo giờ máy, tính bằng mili giây.
pub fn midnight(now: i64) -> i64 {
    let mut t = unsafe { std::mem::zeroed() };
    unsafe { GetLocalTime(&mut t) };
    let passed = ((t.wHour as i64 * 60 + t.wMinute as i64) * 60 + t.wSecond as i64) * 1000;
    (now / 1000 * 1000) - passed
}

type Hwnd = windows_sys::Win32::Foundation::HWND;

/// Có cửa sổ khác che kín hẳn: vẽ tiếp chỉ phí máy.
pub fn covered(window: Hwnd) -> bool {
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    let frame = |h: Hwnd| unsafe {
        let mut r: RECT = std::mem::zeroed();
        (DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS as u32, &mut r as *mut _ as _, 16) == 0).then_some(r)
    };
    unsafe {
        let Some(me) = frame(window) else { return false };
        let mut h = window;
        for _ in 0..2000 {
            h = GetWindow(h, GW_HWNDPREV);
            if h.is_null() {
                return false;
            }
            // Lớp phủ trong suốt (ghi hình, thông số game) phủ cả màn hình nhưng vẫn nhìn xuyên được.
            if IsWindowVisible(h) == 0 || IsIconic(h) != 0 || GetWindowLongPtrW(h, GWL_EXSTYLE) as u32 & (WS_EX_LAYERED | WS_EX_TRANSPARENT) != 0 {
                continue;
            }
            let mut cloak = 0u32;
            DwmGetWindowAttribute(h, DWMWA_CLOAKED as u32, &mut cloak as *mut _ as _, 4);
            if cloak == 0 && frame(h).is_some_and(|r| r.left <= me.left && r.top <= me.top && r.right >= me.right && r.bottom >= me.bottom) {
                return true;
            }
        }
        false
    }
}

/// Đã bao lâu không ai chạm bàn phím hay chuột (mili giây).
pub fn untouched() -> u32 {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    let mut i = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    unsafe { if GetLastInputInfo(&mut i) == 0 { 0 } else { GetTickCount().wrapping_sub(i.dwTime) } }
}

pub fn in_front(window: Hwnd) -> bool {
    unsafe { windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow() == window }
}

/// Mở toàn màn hình ngay sau cửa sổ đang dùng, không giành bàn phím.
pub fn show_behind(window: Hwnd) {
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    unsafe {
        let front = GetForegroundWindow();
        ShowWindow(window, SW_MAXIMIZE);
        if !front.is_null() && front != window {
            SetWindowPos(window, front, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            SetForegroundWindow(front);
        }
    }
}

/// Luồng này nhường ổ đĩa và CPU cho mọi thứ khác.
pub fn go_background() {
    use windows_sys::Win32::System::Threading::{GetCurrentThread, SetThreadPriority, THREAD_MODE_BACKGROUND_BEGIN};
    unsafe { SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_BEGIN) };
}

#[link(name = "gdi32")]
extern "system" {
    fn D3DKMTSetProcessSchedulingPriorityClass(process: *mut core::ffi::c_void, class: i32) -> i32;
}
/// Phần vẽ (tiến trình con WebView2) xếp sau game và trình soạn mã trên card màn hình. CPU chỉ nhường khi không ai nhìn (`seen` sai):
/// lúc đang hiện mà xếp sau thì hễ máy bận hết nhân là hình đứng cả giây, trong khi cả app chỉ dùng chừng nửa nhân.
pub fn give_way(seen: bool) {
    use windows_sys::Win32::System::Diagnostics::ToolHelp::*;
    use windows_sys::Win32::System::Threading::{SetPriorityClass, BELOW_NORMAL_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS, PROCESS_SET_INFORMATION};
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        let mut e: PROCESSENTRY32W = std::mem::zeroed();
        e.dwSize = size_of::<PROCESSENTRY32W>() as u32;
        let (mut list, mut more) = (Vec::new(), Process32FirstW(snap, &mut e) != 0);
        while more {
            list.push((e.th32ProcessID, e.th32ParentProcessID));
            more = Process32NextW(snap, &mut e) != 0;
        }
        CloseHandle(snap);
        let mut mine = vec![std::process::id()];
        let mut i = 0;
        while i < mine.len() {
            mine.extend(list.iter().filter(|p| p.1 == mine[i] && p.0 != p.1 && !mine.contains(&p.0)).map(|p| p.0).collect::<Vec<_>>());
            i += 1;
        }
        for pid in &mine[1..] {
            let h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, 0, *pid);
            if !h.is_null() {
                SetPriorityClass(h, if seen { NORMAL_PRIORITY_CLASS } else { BELOW_NORMAL_PRIORITY_CLASS });
                D3DKMTSetProcessSchedulingPriorityClass(h, 1);
                CloseHandle(h);
            }
        }
    }
}

/// Đường dẫn chương trình của một tiến trình.
pub fn image(pid: u32) -> Option<std::path::PathBuf> {
    use windows_sys::Win32::System::Threading::QueryFullProcessImageNameW;
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return None;
        }
        let (mut buf, mut n) = ([0u16; 1024], 1024u32);
        let ok = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut n) != 0;
        CloseHandle(h);
        ok.then(|| String::from_utf16_lossy(&buf[..n as usize]).into())
    }
}

/// Ghi một dòng chữ vào phần đăng ký của riêng người dùng này.
pub fn set_text(key: &str, name: &str, value: &str) {
    use windows_sys::Win32::System::Registry::{RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ};
    let w = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let v = w(value);
    unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, w(key).as_ptr(), w(name).as_ptr(), REG_SZ, v.as_ptr() as _, v.len() as u32 * 2) };
}
