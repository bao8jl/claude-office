#![windows_subsystem = "windows"]
mod chat;
mod console;
mod lang;
mod mask;
mod media;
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
use std::collections::HashMap;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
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
    /// Nhật ký của những phiên mà trang trò chuyện đã mở; cũng là những phiên được xem hình.
    logs: Mutex<HashMap<String, PathBuf>>,
}

fn window(app: &AppHandle) -> Option<*mut core::ffi::c_void> {
    app.get_webview_window("main").and_then(|w| w.hwnd().ok()).map(|h| h.0 as _)
}
/// Bản thử (build-test.sh đặt TEN) chạy phía sau cửa sổ khác mà vẫn phải vẽ để đo.
fn visible(app: &AppHandle) -> bool {
    window(app).is_none_or(|h| win::on_screen(h) && (option_env!("TEN").is_some() || !win::covered(h)))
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
            if SEEN.swap(office.visible, Relaxed) != office.visible {
                win::give_way(office.visible);
            }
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
        let name = people["people"][&n.id]["name"].as_str().map_or_else(|| lang::say("Một nhân viên"), String::from);
        let title = format!("{name} {} · {}", lang::say(if n.wait { "cần sếp" } else { "làm xong rồi" }), if w.title.is_empty() { &w.project } else { &w.title });
        let (app, id) = (app.clone(), n.id.clone());
        let _ = t.show(&n.id, &title, &if n.wait { lang::say(&n.text) } else { n.text }, &if w.locked.is_empty() { lang::say(&format!("Mở trong {}", send::place(w.app))) } else { String::new() }, move |inside| {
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

/// Cửa sổ có đang được nhìn thấy không.
static SEEN: AtomicBool = AtomicBool::new(true);
fn count(shared: Arc<Mutex<(stats::Stats, Vec<stats::Done>)>>) {
    std::thread::spawn(move || {
        win::go_background();
        let mut counter = stats::Counter::default();
        loop {
            win::give_way(SEEN.load(Relaxed));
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
fn save(app: AppHandle, settings: Value) -> Result<(), String> {
    if let (true, Some(tray)) = (lang::set(&settings), app.tray_by_id(TRAY)) {
        let _ = tray_menu(&app).and_then(|m| tray.set_menu(Some(m)));
    }
    let path = mine("caidat.json");
    let tmp = path.with_extension("moi");
    std::fs::create_dir_all(path.parent().unwrap())
        .and_then(|_| std::fs::write(&tmp, serde_json::to_vec_pretty(&settings).unwrap_or_default()))
        .and_then(|_| std::fs::rename(&tmp, &path))
        .map_err(|e| format!("Không lưu được cài đặt: {e}"))
}

/// Mỗi lúc một tin, để hai tin không chen chữ của nhau trong ô chat.
static ONE: Mutex<()> = Mutex::new(());
async fn with_session<T: Send + 'static>(app: AppHandle, id: String, job: impl FnOnce(&send::Target) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let silent = |w: &Worker| matches!(w.app, "rscode" | "vscode") && w.chat.is_empty() && w.steps.is_empty() && w.tokens == 0;
    let (w, fresh) = {
        let last = app.state::<Shared>().last.lock().unwrap().workers.clone();
        let w = last.iter().find(|w| w.id == id).cloned().ok_or("Nhân viên này vừa ra về")?;
        let fresh = silent(&w);
        if fresh && last.iter().filter(|o| silent(o) && o.app == w.app).count() > 1 {
            return Err(format!("Đang có mấy phiên mới chưa có tên nên em không dám đoán. Sếp nhắn câu đầu bên {} giúp em", send::place(w.app)));
        }
        (w, fresh)
    };
    if !w.locked.is_empty() {
        return Err(w.locked.into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        // Bốn nơi chung một bộ câu báo lỗi viết cho RSCode, chỉ khác tên.
        job(&send::Target { pid: w.pid, id: w.id, name: w.tab, fresh, app: w.app, host: w.host, cwd: w.cwd }).map_err(|e| e.replace("RSCode", send::place(w.app)))
    }).await.map_err(|e| format!("Gửi bị hỏng giữa chừng: {e}"))?
}
#[tauri::command]
async fn reply(app: AppHandle, id: String, text: String) -> Result<(), String> {
    not_waiting(&app, &id)?;
    let (cwd, root) = (cwd_of(&app, &id)?, claude_root());
    with_session(app, id, move |t| {
        let log = || reader::log_path(&root, &cwd, &t.id);
        let from = log().and_then(|p| p.metadata().ok()).map_or(0, |m| m.len());
        send::deliver(t, &text)?;
        // Cửa sổ dòng lệnh chỉ là chữ trên màn hình: nhật ký có tin mới chắc là tới. Lệnh / thì có lệnh không ghi.
        if t.app == "cli" && !text.trim_start().starts_with('/') && !console::landed(log, from, &text) {
            return Err("Cửa sổ dòng lệnh đã nhận chữ nhưng nhật ký chưa thấy tin này. Sếp nhìn bên đó trước khi gửi lại nhé".into());
        }
        Ok(())
    }).await
}
/// Dừng việc phiên đang làm, y như sếp bấm nút Dừng bên đó. Chỉ chạy khi sếp bấm.
#[tauri::command]
async fn stop(app: AppHandle, id: String) -> Result<(), String> {
    not_waiting(&app, &id)?;
    with_session(app, id, send::stop).await
}
fn not_waiting(app: &AppHandle, id: &str) -> Result<(), String> {
    let waits = app.state::<Shared>().last.lock().unwrap().workers.iter().find(|w| w.id == id && w.action == "wait").map(|w| w.app);
    waits.map_or(Ok(()), |at| Err(send::WAITING.replace("RSCode", send::place(at))))
}
/// Mỗi kiểu bảng chọn ghi tên dòng một khác, nên nhớ riêng; hai trình soạn mã dùng chung một tiện ích.
fn models_file(app: &str) -> PathBuf {
    mine(match app { "cli" => "model-cli.json", "desktop" => "model-desktop.json", _ => "model.json" })
}
/// Danh sách model đã thấy, nhớ theo phiên bản Claude Code để khỏi phải mở bảng chọn mỗi lần.
fn known_models(app: &str, version: &str) -> Option<Vec<send::Model>> {
    let v: Value = serde_json::from_slice(&std::fs::read(models_file(app)).ok()?).ok()?;
    (!version.is_empty() && v["version"] == version).then(|| serde_json::from_value(v["models"].clone()).ok())?
}
fn know_models(app: &str, version: &str, list: &[send::Model]) {
    let _ = std::fs::create_dir_all(mine("")).and_then(|_| std::fs::write(models_file(app), serde_json::json!({ "version": version, "models": list }).to_string()));
}
fn version_of(app: &AppHandle, id: &str) -> (String, String) {
    app.state::<Shared>().last.lock().unwrap().workers.iter().find(|w| w.id == id).map(|w| (w.version.clone(), w.model.clone())).unwrap_or_default()
}
#[tauri::command]
async fn models(app: AppHandle, id: String) -> Result<Vec<send::Model>, String> {
    let (version, log) = version_of(&app, &id);
    with_session(app, id, move |t| {
        let known = known_models(t.app, &version);
        let fresh = known.is_none();
        let list = send::models(t, known, &log)?;
        if fresh {
            know_models(t.app, &version, &list);
        }
        Ok(list)
    }).await
}
#[tauri::command]
async fn set_model(app: AppHandle, id: String, model: String) -> Result<(), String> {
    not_waiting(&app, &id)?;
    let (version, log) = version_of(&app, &id);
    with_session(app, id, move |t| match send::set_model(t, &model, &log) {
        Ok(l) => Ok(know_models(t.app, &version, &l)),
        // Có thể danh sách đã nhớ bị cũ: lần sau đọc lại từ chính nơi đó.
        Err(e) => { let _ = std::fs::remove_file(models_file(t.app)); Err(e) }
    }).await
}
#[tauri::command]
async fn efforts(app: AppHandle, id: String) -> Result<Vec<send::Effort>, String> {
    let (_, log) = version_of(&app, &id);
    with_session(app, id, move |t| send::efforts(t, &log)).await
}
#[tauri::command]
async fn set_effort(app: AppHandle, id: String, name: String) -> Result<Vec<send::Effort>, String> {
    not_waiting(&app, &id)?;
    with_session(app, id, move |t| send::set_effort(t, &name)).await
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
    let w = last.workers.iter().find(|w| w.files.iter().any(|f| same(&f.path)) || inside(&w.cwd));
    // Hình, phim trong cuộc trò chuyện và file sếp vừa kèm nằm ngoài dự án cũng mở được.
    if w.is_none() && !media::allowed(&at) && at.parent() != Some(&mine("gui")) {
        return Err("File này không thuộc dự án nào đang mở".into());
    }
    if at.is_absolute() && at.is_dir() {
        return explore(&path);
    }
    if !at.is_absolute() || !at.is_file() {
        return Err("File này không còn nữa".into());
    }
    // Phiên không nằm trong trình soạn mã nào thì mượn trình soạn mã đang mở; không có nữa thì chỉ ra file trong thư mục, không tự chạy nó.
    let Some(exe) = w.into_iter().chain(last.workers.iter()).find_map(|w| send::editor_of(w.pid)).and_then(|e| win::image(e.0)) else {
        return std::process::Command::new("explorer.exe").raw_arg(format!("/select,\"{}\"", at.display())).spawn().map(|_| ()).map_err(|e| format!("Không mở được: {e}"));
    };
    std::process::Command::new(exe.with_file_name("bin").join(exe.file_name().unwrap_or_default()).with_extension("cmd"))
        .arg("-g").arg(&at)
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
/// Nhật ký của một nhân viên hay thực tập sinh; đã mở một lần thì ra về rồi vẫn xem được. None là phiên mới chưa nói gì.
fn log_of(app: &AppHandle, id: &str) -> Result<Option<PathBuf>, String> {
    let shared = app.state::<Shared>();
    if let Some(p) = shared.logs.lock().unwrap().get(id) {
        return Ok(Some(p.clone()));
    }
    let last = shared.last.lock().unwrap().workers.clone();
    let w = last.iter().find(|w| w.id == id || w.interns.iter().any(|i| i.id == id)).ok_or("Nhân viên này vừa ra về")?;
    let mut log = reader::log_path(&claude_root(), &w.cwd, &w.id);
    if w.id != id {
        log = log.map(|p| p.with_extension("").join("subagents").join(format!("{id}.jsonl")));
    }
    if let Some(p) = &log {
        shared.logs.lock().unwrap().insert(id.to_string(), p.clone());
    }
    Ok(log)
}
#[tauri::command]
async fn chat(app: AppHandle, id: String, before: Option<u64>, after: Option<u64>) -> Result<chat::Page, String> {
    let Some(log) = log_of(&app, &id)? else { return Ok(Default::default()) };
    tauri::async_runtime::spawn_blocking(move || chat::page(&log, &id, before, after)).await.map_err(|e| e.to_string())?.map_err(|e| format!("Không đọc được nhật ký: {e}"))
}
/// Chữ của file đi thẳng dạng nhị phân, tên nằm ở đầu thư.
#[tauri::command]
async fn attach(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("File tới không đúng dạng".into()) };
    let name = media::unescape(request.headers().get("name").and_then(|n| n.to_str().ok()).unwrap_or(""));
    media::attach(&mine("gui"), &name, bytes)
}
/// Hình cho khay và thanh tác vụ: tauri mặc định lấy cỡ 256 rồi để Windows bóp xuống nên mờ.
const FACE: tauri::image::Image = tauri::include_image!("icons/nho.png");
/// Trang chính chỉ được ở trong app; liên kết trong lời Claude thì mở bằng trình duyệt của sếp.
fn main_window(app: &AppHandle) -> tauri::Result<()> {
    let config = &app.config().app.windows[0];
    tauri::WebviewWindowBuilder::from_config(app, config)?
        .icon(FACE)?
        .on_navigation(|url| url.host_str() == Some("tauri.localhost") || cfg!(dev) && url.host_str() == Some("localhost"))
        .on_permission_request(|_, _| tauri::webview::PermissionResponse::Deny)
        .on_new_window(|url, _| {
            if matches!(url.scheme(), "https" | "http" | "mailto") {
                win::browse(url.as_str());
            }
            tauri::webview::NewWindowResponse::Deny
        })
        .build()
        .map(|_| ())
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
        w.show()?; // mở kèm RSCode thì Tauri chưa biết cửa sổ đang hiện, đổi khung là nó giấu mất
        if w.is_fullscreen()? {
            w.set_fullscreen(false)?;
        }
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

/// Phủ cả thanh tác vụ. Thôi thì Windows trả cửa sổ về đúng cỡ cũ, đang phóng to vẫn phóng to.
#[tauri::command]
fn fullscreen(app: AppHandle, on: bool) -> Result<(), String> {
    let w = app.get_webview_window("main").ok_or("Không thấy cửa sổ")?;
    w.show().and_then(|_| w.set_fullscreen(on)).map_err(|e| e.to_string()) // show: cùng lý do như ở mini
}

const TRAY: &str = "khay";
fn tray_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let open = MenuItem::with_id(app, "open", lang::say("Mở văn phòng"), true, None::<&str>)?;
    let tell = CheckMenuItem::with_id(app, "tell", lang::say("Báo khi có người cần sếp"), true, !mine(QUIET).exists(), None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", lang::say("Thoát hẳn"), true, None::<&str>)?;
    Menu::with_items(app, &[&open, &tell, &quit])
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if let [_, flag, pid] = &args[..] {
        if flag == console::FLAG {
            return console::serve(pid.parse().unwrap_or(0));
        }
    }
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
        .register_asynchronous_uri_scheme_protocol("media", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let range = request.headers().get("range").and_then(|r| r.to_str().ok());
                responder.respond(media::serve(request.uri().path(), range, |id| app.state::<Shared>().logs.lock().unwrap().get(id).cloned()));
            });
        })
        .invoke_handler(tauri::generate_handler![office, load, save, mini, fullscreen, reply, stop, open_in, open_file, open_folder, project, chat, attach, models, set_model, efforts, set_effort])
        .setup(|app| {
            main_window(app.handle())?;
            lang::set(&load());
            TrayIconBuilder::with_id(TRAY)
                .icon(FACE)
                .tooltip("Claude Office")
                .menu(&tray_menu(app.handle())?)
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
