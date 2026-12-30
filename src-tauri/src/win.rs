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
