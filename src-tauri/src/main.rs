#![windows_subsystem = "windows"]
mod mask;
mod reader;
mod send;
mod stats;
mod steps;
mod win;

use reader::{now_ms, Reader, Worker};
use serde::Serialize;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

fn claude_root() -> PathBuf {
    std::env::var_os("CLAUDE_CONFIG_DIR").map(PathBuf::from).unwrap_or_else(|| PathBuf::from(std::env::var_os("USERPROFILE").unwrap_or_default()).join(".claude"))
}
fn settings_file() -> PathBuf {
    PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("ClaudeOffice").join("caidat.json")
}

#[derive(Serialize, Clone, PartialEq, Default)]
struct Office {
    workers: Vec<Worker>,
    stats: stats::Stats,
    visible: bool,
}

#[derive(Default)]
struct Shared {
    stats: Arc<Mutex<stats::Stats>>,
    last: Mutex<Office>,
}

fn visible(app: &AppHandle) -> bool {
    app.get_webview_window("main").and_then(|w| w.hwnd().ok()).is_none_or(|h| win::on_screen(h.0 as _))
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
        loop {
            let shared = app.state::<Shared>();
            let office = Office { workers: reader.scan(&win::alive), stats: shared.stats.lock().unwrap().clone(), visible: visible(&app) };
            {
                let mut last = shared.last.lock().unwrap();
                if *last != office {
                    *last = office.clone();
                    let _ = app.emit("office", office);
                }
            }
            std::thread::sleep(Duration::from_millis(1000));
        }
    });
}

fn count(shared: Arc<Mutex<stats::Stats>>) {
    std::thread::spawn(move || {
        let mut counter = stats::Counter::default();
        loop {
            let s = counter.poll(&claude_root(), win::midnight(now_ms()));
            *shared.lock().unwrap() = s;
            std::thread::sleep(Duration::from_secs(15));
        }
    });
}

#[tauri::command]
fn office(shared: State<Shared>) -> Office {
    shared.last.lock().unwrap().clone()
}

#[tauri::command]
fn load() -> Value {
    std::fs::read(settings_file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null)
}
#[tauri::command]
fn save(settings: Value) -> Result<(), String> {
    let path = settings_file();
    let tmp = path.with_extension("moi");
    std::fs::create_dir_all(path.parent().unwrap())
        .and_then(|_| std::fs::write(&tmp, serde_json::to_vec_pretty(&settings).unwrap_or_default()))
        .and_then(|_| std::fs::rename(&tmp, &path))
        .map_err(|e| format!("Không lưu được cài đặt: {e}"))
}

/// Mỗi lúc một tin, để hai tin không chen chữ của nhau trong ô chat.
static ONE: Mutex<()> = Mutex::new(());
async fn with_session(app: AppHandle, id: String, job: impl FnOnce(&send::Target) -> Result<(), String> + Send + 'static) -> Result<(), String> {
    let w = app.state::<Shared>().last.lock().unwrap().workers.iter().find(|w| w.id == id).cloned().ok_or("Nhân viên này vừa ra về")?;
    if !w.rscode {
        return Err("Phiên này không mở trong RSCode nên không nhắn từ đây được".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        job(&send::Target { pid: w.pid, id: w.id, name: w.tab })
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
            return w.center();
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
        let stats = stats::Counter::default().poll(&claude_root(), win::midnight(now_ms()));
        println!("{}", serde_json::to_string_pretty(&(workers, stats)).unwrap());
        return;
    }
    let shared = Shared::default();
    count(shared.stats.clone());
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .manage(shared)
        .invoke_handler(tauri::generate_handler![office, load, save, mini, reply, open_in])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Mở văn phòng", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Thoát hẳn", true, None::<&str>)?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Claude Office")
                .menu(&Menu::with_items(app, &[&open, &quit])?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| if e.id() == "open" { show(app) } else { app.exit(0) })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show(tray.app_handle());
                    }
                })
                .build(app)?;
            watch(app.handle().clone());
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
