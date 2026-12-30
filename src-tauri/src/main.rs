#![windows_subsystem = "windows"]
mod mask;
mod notify;
mod project;
mod reader;
mod send;
mod stats;
mod steps;
mod win;

use reader::{now_ms, Reader, Worker};
use serde::Serialize;
use serde_json::Value;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

fn claude_root() -> PathBuf {
    std::env::var_os("CLAUDE_CONFIG_DIR").map(PathBuf::from).unwrap_or_else(|| PathBuf::from(std::env::var_os("USERPROFILE").unwrap_or_default()).join(".claude"))
}
fn mine(name: &str) -> PathBuf {
    PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("ClaudeOffice").join(name)
}
/// Có file này nghĩa là sếp đã tắt thông báo.
const QUIET: &str = "tat-thong-bao";
/// RSCode mở app kèm chữ này: đang mở sẵn thì thôi, chưa mở thì mở phía sau RSCode.
const AUTO: &str = "--tu-dong";

#[derive(Serialize, Clone, PartialEq, Default)]
struct Office {
    workers: Vec<Worker>,
    stats: stats::Stats,
    visible: bool,
    /// Sếp rời máy: tắt tiếng nền, kẻo Windows tưởng đang nghe nhạc mà không chịu ngủ.
    away: bool,
    journal: Vec<stats::Done>,
}

#[derive(Default)]
struct Shared {
    stats: Arc<Mutex<(stats::Stats, Vec<stats::Done>)>>,
    last: Mutex<Office>,
}

fn window(app: &AppHandle) -> Option<*mut core::ffi::c_void> {
    app.get_webview_window("main").and_then(|w| w.hwnd().ok()).map(|h| h.0 as _)
}
fn visible(app: &AppHandle) -> bool {
    window(app).is_none_or(|h| win::on_screen(h) && !win::covered(h))
}

/// Không ai nhìn thì WebView2 trả bớt bộ nhớ cho máy, nhìn lại thì lấy về.
fn slim(app: &AppHandle, on: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use windows::core::Interface;
    let Some(w) = app.get_webview_window("main") else { return };
    let _ = w.with_webview(move |v| unsafe {
        let level = if on { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
        let _ = v.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_19>()).and_then(|c| c.SetMemoryUsageTargetLevel(level));
    });
}

fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn watch(app: AppHandle) {
    let mut reader = Reader::new(claude_root());
    // Đọc xong lượt đầu trước khi giao diện hỏi, để người đang có sẵn ngồi ngay ở bàn.
    *app.state::<Shared>().last.lock().unwrap() = Office { workers: reader.scan(&win::alive), visible: true, ..Default::default() };
    std::thread::spawn(move || {
        let (mut watcher, mut toasts) = (notify::Watcher::default(), None);
        let (mut unseen, mut slimmed) = (0, false);
        loop {
            let shared = app.state::<Shared>();
            let (stats, journal) = shared.stats.lock().unwrap().clone();
            let office = Office { workers: reader.scan(&win::alive), stats, journal, visible: visible(&app), away: win::untouched() > 300_000 };
            // Che thoáng qua khi đổi cửa sổ thì chưa dọn.
            unseen = if office.visible { 0 } else { unseen + 1 };
            if slimmed != (unseen > 40) {
                slimmed = !slimmed;
                slim(&app, slimmed);
            }
            tell(&app, &mut watcher, &mut toasts, &office.workers);
            {
                let mut last = shared.last.lock().unwrap();
                if *last != office {
                    *last = office.clone();
                    let _ = app.emit("office", office);
                }
            }
            std::thread::sleep(Duration::from_millis(250));
        }
    });
}

/// Báo cho sếp bằng thông báo Windows, trừ khi sếp đang nhìn thẳng vào app.
fn tell(app: &AppHandle, watcher: &mut notify::Watcher, toasts: &mut Option<notify::Toasts>, workers: &[Worker]) {
    let (news, over) = watcher.check(workers, now_ms());
    if let Some(t) = toasts {
        over.iter().for_each(|id| t.hide(id));
    }
    if news.is_empty() || mine(QUIET).exists() || window(app).is_some_and(win::in_front) {
        return;
    }
    if toasts.is_none() {
        let icon = mine("hinh.png");
        let _ = std::fs::create_dir_all(mine("")).and_then(|_| std::fs::write(&icon, include_bytes!("../icons/icon.png")));
        *toasts = notify::Toasts::new(&app.config().identifier, &icon);
    }
    // Máy tắt thông báo của Windows thì nháy nút của app trên thanh tác vụ.
    let Some(t) = toasts.as_mut().filter(|t| t.allowed()) else {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.request_user_attention(Some(tauri::UserAttentionType::Informational));
        }
        return;
    };
    let people = load();
    for n in news {
        let Some(w) = workers.iter().find(|w| w.id == n.id) else { continue };
        let name = people["people"][&n.id]["name"].as_str().unwrap_or("Một nhân viên");
        let title = format!("{name} {} · {}", if n.wait { "cần sếp" } else { "làm xong rồi" }, if w.title.is_empty() { &w.project } else { &w.title });
        let (app, id) = (app.clone(), n.id.clone());
        let _ = t.show(&n.id, &title, &n.text, w.rscode, move |inside| {
            if inside {
                let (app, id) = (app.clone(), id.clone());
                tauri::async_runtime::spawn(async move { let _ = open_in(app, id).await; });
            } else {
                show(&app);
                let _ = app.emit("pick", &id);
            }
        });
    }
}

fn count(shared: Arc<Mutex<(stats::Stats, Vec<stats::Done>)>>) {
    std::thread::spawn(move || {
        win::go_background();
        let mut counter = stats::Counter::default();
        loop {
            win::give_way();
            let s = counter.poll(&claude_root(), win::midnight(now_ms()));
            *shared.lock().unwrap() = (s, counter.journal());
            std::thread::sleep(Duration::from_secs(10));
        }
    });
}

#[tauri::command]
fn office(shared: State<Shared>) -> Office {
    shared.last.lock().unwrap().clone()
}

#[tauri::command]
fn load() -> Value {
    std::fs::read(mine("caidat.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null)
}
#[tauri::command]
fn save(settings: Value) -> Result<(), String> {
    let path = mine("caidat.json");
    let tmp = path.with_extension("moi");
    std::fs::create_dir_all(path.parent().unwrap())
        .and_then(|_| std::fs::write(&tmp, serde_json::to_vec_pretty(&settings).unwrap_or_default()))
        .and_then(|_| std::fs::rename(&tmp, &path))
        .map_err(|e| format!("Không lưu được cài đặt: {e}"))
}

/// Mỗi lúc một tin, để hai tin không chen chữ của nhau trong ô chat.
static ONE: Mutex<()> = Mutex::new(());
async fn with_session(app: AppHandle, id: String, job: impl FnOnce(&send::Target) -> Result<(), String> + Send + 'static) -> Result<(), String> {
    let silent = |w: &Worker| w.rscode && w.chat.is_empty() && w.steps.is_empty() && w.tokens == 0;
    let (w, fresh) = {
        let last = app.state::<Shared>().last.lock().unwrap().workers.clone();
        let w = last.iter().find(|w| w.id == id).cloned().ok_or("Nhân viên này vừa ra về")?;
        let fresh = silent(&w);
        if fresh && last.iter().filter(|o| silent(o)).count() > 1 {
            return Err("Đang có mấy phiên mới chưa có tên nên em không dám đoán. Sếp nhắn câu đầu bên RSCode giúp em".into());
        }
        (w, fresh)
    };
    if !w.rscode {
        return Err("Phiên này không mở trong RSCode nên không nhắn từ đây được".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        job(&send::Target { pid: w.pid, id: w.id, name: w.tab, fresh })
    }).await.map_err(|e| format!("Gửi bị hỏng giữa chừng: {e}"))?
}
#[tauri::command]
async fn reply(app: AppHandle, id: String, text: String) -> Result<(), String> {
    if app.state::<Shared>().last.lock().unwrap().workers.iter().any(|w| w.id == id && w.action == "wait") {
        return Err(send::WAITING.into());
    }
    with_session(app, id, move |t| send::deliver(t, &text)).await
}
#[tauri::command]
async fn open_in(app: AppHandle, id: String) -> Result<(), String> {
    with_session(app, id, send::reveal).await
}

/// Chỉ mở thứ nằm trong dự án hoặc trong danh sách file của người đang có mặt.
#[tauri::command]
fn open_file(shared: State<Shared>, path: String) -> Result<(), String> {
    let at = PathBuf::from(&path);
    let same = |a: &str| a.eq_ignore_ascii_case(&path);
    let last = shared.last.lock().unwrap();
    let inside = |cwd: &str| !cwd.is_empty() && path.to_lowercase().starts_with(&(cwd.trim_end_matches('\\').to_lowercase() + "\\")) && !path.contains("..");
    let w = last.workers.iter().find(|w| w.files.iter().any(|f| same(&f.path)) || inside(&w.cwd)).ok_or("File này không thuộc dự án nào đang mở")?;
    if at.is_absolute() && at.is_dir() {
        return explore(&path);
    }
    if !at.is_absolute() || !at.is_file() {
        return Err("File này không còn nữa".into());
    }
    let exe = [w].into_iter().chain(last.workers.iter()).find_map(|w| send::editor_of(w.pid)).and_then(win::image).ok_or("Không thấy RSCode đang mở")?;
    std::process::Command::new(&exe)
        .arg(exe.with_file_name("resources").join("app\\out\\cli.js"))
        .arg("-g").arg(&at)
        .env("ELECTRON_RUN_AS_NODE", "1").env_remove("VSCODE_DEV")
        .creation_flags(project::NO_WINDOW)
        .spawn().map(|_| ()).map_err(|e| format!("Không mở được: {e}"))
}
fn cwd_of(app: &AppHandle, id: &str) -> Result<String, String> {
    app.state::<Shared>().last.lock().unwrap().workers.iter().find(|w| w.id == id).map(|w| w.cwd.clone()).ok_or("Nhân viên này vừa ra về".into())
}
#[tauri::command]
fn open_folder(app: AppHandle, id: String) -> Result<(), String> {
    let cwd = cwd_of(&app, &id)?;
    if !std::path::Path::new(&cwd).is_dir() {
        return Err("Thư mục này không còn nữa".into());
    }
    explore(&cwd)
}
fn explore(dir: &str) -> Result<(), String> {
    std::process::Command::new("explorer.exe").arg(dir).spawn().map(|_| ()).map_err(|e| format!("Không mở được: {e}"))
}
#[tauri::command]
async fn project(app: AppHandle, id: String) -> Result<project::Project, String> {
    let cwd = cwd_of(&app, &id)?;
    tauri::async_runtime::spawn_blocking(move || project::look(&cwd)).await.map_err(|e| e.to_string())
}

#[tauri::command]
fn mini(app: AppHandle, on: bool) -> Result<(), String> {
    let w = app.get_webview_window("main").ok_or("Không thấy cửa sổ")?;
    let run = || -> tauri::Result<()> {
        if on {
            w.unmaximize()?;
        }
        w.set_decorations(!on)?;
        w.set_always_on_top(on)?;
        w.set_min_size(Some(tauri::LogicalSize::new(if on { 280.0 } else { 900.0 }, if on { 200.0 } else { 560.0 })))?;
        w.set_size(tauri::LogicalSize::new(if on { 440.0 } else { 1280.0 }, if on { 300.0 } else { 800.0 }))?;
        if !on {
            w.center()?;
            return w.maximize();
        }
        if let Some(m) = w.current_monitor()? {
            let (area, size, gap) = (m.work_area(), w.outer_size()?, (16.0 * m.scale_factor()) as i32);
            w.set_position(tauri::PhysicalPosition::new(
                area.position.x + area.size.width as i32 - size.width as i32 - gap,
                area.position.y + area.size.height as i32 - size.height as i32 - gap,
            ))?;
        }
        Ok(())
    };
    run().map_err(|e| e.to_string())
}

fn main() {
    // Bước kiểm tra phần đọc: in ra ai đang chạy rồi thoát.
    if std::env::args().any(|a| a == "--in-ra") {
        let workers = Reader::new(claude_root()).scan(&win::alive);
        let mut counter = stats::Counter::default();
        let stats = (counter.poll(&claude_root(), win::midnight(now_ms())), counter.journal());
        println!("{}", serde_json::to_string_pretty(&(workers, stats)).unwrap());
        return;
    }
    let shared = Shared::default();
    count(shared.stats.clone());
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _| if !args.iter().any(|a| a == AUTO) { show(app) }))
        .manage(shared)
        .invoke_handler(tauri::generate_handler![office, load, save, mini, reply, open_in, open_file, open_folder, project])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Mở văn phòng", true, None::<&str>)?;
            let tell = CheckMenuItem::with_id(app, "tell", "Báo khi có người cần sếp", true, !mine(QUIET).exists(), None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Thoát hẳn", true, None::<&str>)?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Claude Office")
                .menu(&Menu::with_items(app, &[&open, &tell, &quit])?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id().as_ref() {
                    "open" => show(app),
                    "tell" => {
                        let off = mine(QUIET);
                        let _ = if off.exists() { std::fs::remove_file(off) } else { std::fs::create_dir_all(mine("")).and_then(|_| std::fs::write(off, "")) };
                    }
                    _ => app.exit(0),
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show(tray.app_handle());
                    }
                })
                .build(app)?;
            watch(app.handle().clone());
            if let Some(w) = app.get_webview_window("main") {
                match window(app.handle()).filter(|_| std::env::args().any(|a| a == AUTO)) {
                    Some(h) => win::show_behind(h),
                    None => { w.maximize()?; w.show()?; w.set_focus()?; }
                }
            }
            Ok(())
        })
        .on_window_event(|w, e| {
            if let WindowEvent::CloseRequested { api, .. } = e {
                api.prevent_close();
                let _ = w.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("không mở được Claude Office");
}
