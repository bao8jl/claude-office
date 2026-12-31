//! Nơi duy nhất hiểu các file nội bộ của Claude Code. Chỉ đọc, không bao giờ ghi vào .claude.
use crate::mask::mask;
use crate::steps::{cut, describe};
use serde::Serialize;
use serde_json::Value;
use std::collections::{HashMap, VecDeque};
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const TAIL: u64 = 1 << 20; // đọc lần đầu: 1 MB cuối
const TAIL_MAX: u64 = 12 << 20; // nới tối đa khi 1 MB cuối chưa đủ
pub const LINE_MAX: usize = 16 << 20; // dòng dài hơn thì bỏ
const INTERN_QUIET_MS: i64 = 20 * 60_000; // agent phụ im lâu hơn mức này coi như đã nghỉ

pub fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

fn mtime_ms(m: &fs::Metadata) -> i64 {
    m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0)
}

/// "2026-12-30T17:26:28.633Z" thành mili giây.
pub fn parse_iso(s: &str) -> Option<i64> {
    let n = |r: std::ops::Range<usize>| s.get(r)?.parse::<i64>().ok();
    let (y, m, d) = (n(0..4)?, n(5..7)?, n(8..10)?);
    let t = (n(11..13)? * 3600 + n(14..16)? * 60 + n(17..19)?) * 1000 + n(20..23).unwrap_or(0);
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let days = era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468;
    Some(days * 86_400_000 + t)
}

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Step {
    pub at: i64,
    pub text: String,
}

/// Một lời trong cuộc trò chuyện.
#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Turn {
    pub at: i64,
    pub boss: bool,
    pub text: String,
}
/// File vừa viết hay sửa.
#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Touched {
    pub path: String,
    pub at: i64,
    pub times: u32,
}

/// Lời sếp tự gõ trong một dòng nhật ký; tin máy tự chèn thì không tính.
pub fn boss_words(v: &Value) -> Option<String> {
    let of = |c: &Value| match c {
        Value::String(s) => s.clone(),
        c => c.as_array().into_iter().flatten().filter_map(|b| b["text"].as_str()).filter(|t| !t.starts_with('<')).collect::<Vec<_>>().join("\n"),
    };
    let a = &v["attachment"];
    let t = if a["type"] == "queued_command" {
        if a["origin"]["kind"] != "human" {
            return None;
        }
        of(&a["prompt"])
    } else if v["type"] != "user" || v["isMeta"] == true {
        return None;
    } else if v["origin"]["kind"] == "human" {
        of(&v["message"]["content"])
    } else {
        // Lệnh / chạy ngay trong máy được ghi thành thẻ.
        let c = v["message"]["content"].as_str()?;
        let tag = |k: &str| c.split_once(&format!("<{k}>")).and_then(|(_, r)| r.split_once(&format!("</{k}>"))).map(|(x, _)| x.trim());
        format!("{} {}", tag("command-name")?, tag("command-args").unwrap_or(""))
    };
    let t = t.trim();
    (!t.is_empty()).then(|| t.to_string())
}

/// Những gì suy ra được từ một nhật ký.
#[derive(Default, Debug)]
pub struct Log {
    open: Vec<(String, &'static str, String)>,
    pub steps: VecDeque<Step>,
    pub reply: String,
    pub prompt_at: i64,
    pub last_at: i64,
    pub error_at: i64,
    api_error: bool,
    answered: bool,
    pub seen: usize,
    pub chat: VecDeque<Turn>,
    pub files: Vec<Touched>,
    pub tokens: u64,
    pub model: String,
    /// Đang hỏi sếp câu gì (AskUserQuestion).
    asking: String,
}

impl Log {
    fn say(&mut self, at: i64, boss: bool, text: &str) {
        self.chat.push_back(Turn { at, boss, text: cut(&mask(text), 1800) });
        if self.chat.len() > 12 {
            self.chat.pop_front();
        }
    }

    fn touch(&mut self, name: &str, input: &Value, at: i64) {
        if !matches!(name, "Edit" | "Write" | "MultiEdit" | "NotebookEdit") {
            return;
        }
        let Some(path) = input["file_path"].as_str().or(input["notebook_path"].as_str()) else { return };
        let path = path.replace('/', "\\");
        if mask(&path) != path {
            return;
        }
        let times = self.files.iter().position(|f| f.path.eq_ignore_ascii_case(&path)).map_or(0, |i| self.files.remove(i).times) + 1;
        self.files.insert(0, Touched { path, at, times });
        self.files.truncate(12);
    }

    fn start_tool(&mut self, id: &str, name: &str, input: &Value, at: i64) {
        if self.open.iter().any(|o| o.0 == id) {
            return;
        }
        let (action, text) = describe(name, input);
        self.touch(name, input, at);
        self.asking = cut(&mask(input["questions"][0]["question"].as_str().unwrap_or("")), 160);
        if self.steps.back().map(|s| &s.text) != Some(&text) {
            self.steps.push_back(Step { at, text: text.clone() });
        }
        if self.steps.len() > 8 {
            self.steps.pop_front();
        }
        self.open.push((id.to_string(), action, text));
        self.answered = false;
        self.api_error = false;
    }

    /// Dòng hỏng hay dạng lạ thì bỏ qua, không bao giờ làm app dừng.
    pub fn line(&mut self, raw: &[u8]) {
        const SKIP: [&[u8]; 4] = [b"{\"type\":\"api-request-blob\"", b"{\"type\":\"api-request-shape\"", b"{\"type\":\"file-history", b"{\"type\":\"data-flow"];
        if raw.is_empty() || SKIP.iter().any(|s| raw.starts_with(s)) {
            return;
        }
        let Ok(v) = serde_json::from_slice::<Value>(raw) else { return };
        if v["isSidechain"] == true && v.get("agentId").is_none() {
            return;
        }
        let at = v["timestamp"].as_str().and_then(parse_iso).unwrap_or(self.last_at);
        let blocks = v["message"]["content"].as_array();
        if let Some(t) = boss_words(&v) {
            self.say(at, true, &t);
        }
        match v["type"].as_str().unwrap_or("") {
            "assistant" => {
                self.api_error = v["isApiErrorMessage"] == true;
                if self.api_error {
                    self.error_at = at;
                } else if v["message"]["usage"].is_object() && v["message"]["model"] != "<synthetic>" {
                    let u = &v["message"]["usage"];
                    self.tokens = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"].iter().map(|k| u[k].as_u64().unwrap_or(0)).sum();
                    self.model = cut(v["message"]["model"].as_str().unwrap_or(""), 60);
                }
                for b in blocks.into_iter().flatten() {
                    match b["type"].as_str().unwrap_or("") {
                        "text" => {
                            let t = b["text"].as_str().unwrap_or("").trim();
                            if !t.is_empty() {
                                self.reply = cut(&mask(t), 1800);
                                self.say(at, false, t);
                                self.answered = v["message"]["stop_reason"] == "end_turn";
                            }
                        }
                        "tool_use" => self.start_tool(b["id"].as_str().unwrap_or(""), b["name"].as_str().unwrap_or("?"), &b["input"], at),
                        _ => {}
                    }
                }
            }
            "call-started" => self.start_tool(v["toolUseId"].as_str().unwrap_or(""), v["name"].as_str().unwrap_or("?"), &v["input"], at),
            "user" => {
                let mut result = false;
                for b in blocks.into_iter().flatten().filter(|b| b["type"] == "tool_result") {
                    result = true;
                    let id = b["tool_use_id"].as_str().unwrap_or("");
                    self.open.retain(|o| o.0 != id);
                    let said = b["content"].as_str().unwrap_or("");
                    // Sếp từ chối thì không phải lỗi của nhân viên.
                    if b["is_error"] == true && !said.starts_with("The user doesn't want") && !said.contains("từ chối") {
                        self.error_at = at;
                    }
                }
                if !result && v["isMeta"] != true {
                    self.open.clear();
                    self.prompt_at = at;
                    self.answered = false;
                    self.api_error = false;
                }
            }
            "system" if v["subtype"] == "api_error" => {
                self.api_error = true;
                self.error_at = at;
            }
            "system" if v["subtype"] == "compact_boundary" => self.tokens = 0,
            "api-request" => self.answered = false,
            _ => return,
        }
        self.seen += 1;
        self.last_at = self.last_at.max(at);
    }

    /// Đang chờ sếp chuyện gì.
    fn needs(&self, permission: bool) -> String {
        if !self.asking.is_empty() && self.open.iter().any(|o| o.1 == "wait") {
            return format!("Hỏi sếp: {}", self.asking);
        }
        match self.open.last().filter(|_| permission) {
            Some(o) => format!("Xin phép {}", o.2.strip_prefix("Đang ").unwrap_or(&o.2)),
            None if permission => "Đang chờ sếp cấp quyền".into(),
            None => "Đang chờ sếp trả lời".into(),
        }
    }

    /// Hành động của một phiên đang bận.
    pub fn doing(&self, now: i64) -> (&'static str, String) {
        if self.api_error {
            return ("error", "Đang gặp lỗi kết nối".into());
        }
        if now - self.error_at < 5000 {
            return ("error", "Vừa gặp lỗi, đang xử lý".into());
        }
        if let Some(o) = self.open.iter().find(|o| o.1 == "wait").or(self.open.last()) {
            return (o.1, o.2.clone());
        }
        if self.seen == 0 {
            return ("unknown", "Đang làm việc, chưa rõ việc gì".into());
        }
        ("think", if self.answered { "Đang viết nốt câu trả lời" } else { "Đang suy nghĩ" }.into())
    }
}

/// Đọc phần cuối rồi chỉ đọc phần mới ghi thêm.
pub struct Tail {
    path: PathBuf,
    offset: u64,
    rest: Vec<u8>,
    skipping: bool,
    pub log: Log,
}

impl Tail {
    pub fn new(path: PathBuf) -> Self {
        Tail { path, offset: 0, rest: Vec::new(), skipping: false, log: Log::default() }
    }

    fn start(&mut self, len: u64, back: u64) {
        self.offset = len.saturating_sub(back);
        self.rest.clear();
        self.skipping = self.offset > 0; // bỏ dòng đầu bị cắt ngang
        self.log = Log::default();
    }

    pub fn poll(&mut self) {
        let Ok(len) = fs::metadata(&self.path).map(|m| m.len()) else { return };
        if len == self.offset {
            return;
        }
        let Ok(mut f) = File::open(&self.path) else { return };
        if self.offset == 0 || len < self.offset || len - self.offset > TAIL_MAX {
            let mut back = TAIL;
            loop {
                self.start(len, back);
                self.read(&mut f, len);
                // 1 MB cuối có thể chỉ là một tấm ảnh hay toàn chạy máy: nới thêm cho đủ chuyện để đọc, nhưng có giới hạn.
                if self.log.seen >= 3 && self.log.chat.len() >= 6 || back >= len || back >= TAIL_MAX {
                    break;
                }
                back = (back * 4).min(TAIL_MAX);
            }
        } else {
            self.read(&mut f, len);
        }
    }

    fn read(&mut self, f: &mut File, len: u64) {
        if f.seek(SeekFrom::Start(self.offset)).is_err() {
            return;
        }
        let mut buf = vec![0u8; 256 << 10];
        while self.offset < len {
            let want = buf.len().min((len - self.offset) as usize);
            let n = match f.read(&mut buf[..want]) {
                Ok(n) if n > 0 => n,
                _ => break,
            };
            self.offset += n as u64;
            let mut part = &buf[..n];
            while let Some(i) = part.iter().position(|b| *b == b'\n') {
                if self.skipping {
                    self.skipping = false;
                } else {
                    self.rest.extend_from_slice(&part[..i]);
                    self.log.line(&self.rest);
                }
                self.rest.clear();
                part = &part[i + 1..];
            }
            if !self.skipping {
                self.rest.extend_from_slice(part);
                if self.rest.len() > LINE_MAX {
                    self.rest.clear();
                    self.skipping = true;
                }
            }
        }
        if self.rest.capacity() > 1 << 20 && self.rest.len() < 1 << 16 {
            self.rest.shrink_to_fit();
        }
    }
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Intern {
    pub id: String,
    pub kind: String,
    pub job: String,
    pub action: &'static str,
    pub sentence: String,
    /// Lúc được giao việc.
    pub since: i64,
    /// Số token đã tiêu, đúng cách tiện ích Claude đếm; 0 là chưa biết.
    pub tokens: u64,
}

#[derive(Clone, Debug, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Worker {
    pub id: String,
    pub pid: u32,
    pub title: String,
    pub cwd: String,
    pub project: String,
    pub action: &'static str,
    pub sentence: String,
    /// Bắt đầu việc hiện tại, 0 là không biết.
    pub since: i64,
    pub idle_since: i64,
    pub steps: Vec<Step>,
    pub reply: String,
    pub interns: Vec<Intern>,
    /// Đang chạy ở đâu: "rscode", "vscode", "cli", "desktop" hay "other".
    pub app: &'static str,
    /// Vì sao không nhắn vào hay đổi model được; rỗng là được.
    pub locked: &'static str,
    pub chat: Vec<Turn>,
    pub files: Vec<Touched>,
    pub tokens: u64,
    pub model: String,
    /// Tên phiên nguyên văn để tìm đúng tab, không đưa ra giao diện.
    #[serde(skip)]
    pub tab: String,
    /// Mã phiên bên Claude Desktop, có trong địa chỉ trang của nó.
    #[serde(skip)]
    pub host: String,
    /// Phiên bản Claude Code, để nhớ danh sách model.
    #[serde(skip)]
    pub version: String,
}

struct Live {
    pid: u32,
    value: Value,
}

#[derive(Default)]
pub struct Reader {
    root: PathBuf,
    /// Nhật ký đang theo, của phiên và của agent phụ (mã agent phụ có tiền tố riêng nên không trùng).
    tails: HashMap<String, Tail>,
    /// Thư mục agent phụ có thể có hàng trăm file: chỉ dò lại mỗi giây. phiên -> (lúc dò, ai đang làm)
    crews: HashMap<String, (i64, Vec<(PathBuf, Intern)>)>,
    /// agent phụ: đường dẫn meta -> (mtime, đã xong, thông tin)
    metas: HashMap<PathBuf, (i64, bool, Intern)>,
    /// pid -> trình soạn mã đang chứa phiên; dò cây tiến trình tốn sức nên chỉ dò một lần.
    editors: HashMap<u32, Option<&'static str>>,
}

/// RSCode và VS Code cùng ghi một chữ trong file phiên, nên phải nhìn tiến trình cha mới biết là bên nào.
fn place(entry: &str, kind: &str, editor: impl FnOnce() -> Option<&'static str>) -> (&'static str, &'static str) {
    let app = match entry {
        "claude-vscode" => editor().unwrap_or("other"),
        "cli" => "cli",
        "claude-desktop" => "desktop",
        _ => "other",
    };
    let locked = match app {
        "other" => "Phiên này chạy ở nơi em chưa nhận ra nên chỉ xem được",
        _ if !matches!(kind, "" | "interactive") => "Phiên này chạy ngầm, không có ô nhập nên chỉ xem được",
        _ => "",
    };
    (app, locked)
}

pub fn project_name(cwd: &str) -> String {
    let n = cwd.trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next().unwrap_or("");
    if n.is_empty() { "Không rõ".into() } else { n.to_string() }
}

/// Claude Code đổi mọi ký tự không phải chữ và số trong đường dẫn thành gạch ngang.
pub fn folder_name(cwd: &str) -> String {
    cwd.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect()
}

pub fn log_path(root: &Path, cwd: &str, id: &str) -> Option<PathBuf> {
    let name = format!("{id}.jsonl");
    let direct = root.join("projects").join(folder_name(cwd)).join(&name);
    if direct.is_file() {
        return Some(direct);
    }
    fs::read_dir(root.join("projects")).ok()?.flatten().map(|d| d.path().join(&name)).find(|p| p.is_file())
}

impl Reader {
    pub fn new(root: PathBuf) -> Self {
        Reader { root, ..Default::default() }
    }

    fn live(&self, alive: &dyn Fn(u32, Option<u64>) -> bool) -> Vec<Live> {
        let mut out: Vec<Live> = Vec::new();
        for e in fs::read_dir(self.root.join("sessions")).into_iter().flatten().flatten() {
            let path = e.path();
            // Cùng thư mục có file .key: chỉ mở đúng <số>.json.
            let Some(pid) = path.file_name().and_then(|n| n.to_str()).and_then(|n| n.strip_suffix(".json")).and_then(|n| n.parse::<u32>().ok()) else { continue };
            let Some(value) = fs::read(&path).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
            if value["sessionId"].as_str().is_none_or(str::is_empty) {
                continue;
            }
            let start = value["procStart"].as_str().and_then(|s| s.parse().ok());
            if alive(pid, start) {
                out.push(Live { pid, value });
            }
        }
        out.sort_by_key(|l| l.value["startedAt"].as_i64().unwrap_or(0));
        out
    }

    fn crew(&mut self, log: &Path, started: i64, now: i64) -> Vec<(PathBuf, Intern)> {
        let mut out = Vec::new();
        for e in fs::read_dir(log.with_extension("").join("subagents")).into_iter().flatten().flatten() {
            let path = e.path();
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
            let Some(id) = name.strip_suffix(".meta.json") else { continue };
            let Ok(meta) = e.metadata() else { continue };
            let changed = mtime_ms(&meta);
            if self.metas.get(&path).is_none_or(|m| m.0 != changed) {
                let Some(v) = fs::read(&path).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
                let intern = Intern {
                    id: id.to_string(),
                    kind: cut(&mask(v["agentType"].as_str().unwrap_or("không rõ")), 40),
                    job: cut(&mask(v["description"].as_str().unwrap_or("")), 160),
                    action: "unknown",
                    sentence: String::new(),
                    since: meta.created().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as i64),
                    tokens: 0,
                };
                self.metas.insert(path.clone(), (changed, v["finished"] == true, intern));
            }
            let (_, done, intern) = &self.metas[&path];
            if *done {
                continue;
            }
            let its = path.with_file_name(format!("{id}.jsonl"));
            let wrote = fs::metadata(&its).map(|m| mtime_ms(&m)).unwrap_or(changed);
            if wrote >= started && now - wrote < INTERN_QUIET_MS {
                out.push((its, intern.clone()));
            }
        }
        out.sort_by(|a, b| (a.1.since, &a.1.id).cmp(&(b.1.since, &b.1.id)));
        out
    }

    fn interns(&mut self, session: &str, log: &Path, started: i64, now: i64) -> Vec<Intern> {
        if self.crews.get(session).is_none_or(|c| now - c.0 >= 1000) {
            let crew = self.crew(log, started, now);
            self.crews.insert(session.to_string(), (now, crew));
        }
        let mut out = Vec::new();
        for (path, intern) in &self.crews[session].1 {
            let tail = self.tails.entry(intern.id.clone()).or_insert_with(|| Tail::new(path.clone()));
            tail.poll();
            let (action, sentence) = tail.log.doing(now);
            out.push(Intern { action, sentence, tokens: tail.log.tokens, ..intern.clone() });
        }
        out
    }

    pub fn scan(&mut self, alive: &dyn Fn(u32, Option<u64>) -> bool) -> Vec<Worker> {
        let now = now_ms();
        let live = self.live(alive);
        let mut out: Vec<Worker> = Vec::new();
        for Live { pid, value } in live {
            let id = value["sessionId"].as_str().unwrap_or("").to_string();
            let cwd = value["cwd"].as_str().unwrap_or("").to_string();
            if out.iter().any(|w| w.id == id) {
                continue;
            }
            if !self.tails.contains_key(&id) {
                if let Some(p) = log_path(&self.root, &cwd, &id) {
                    self.tails.insert(id.clone(), Tail::new(p));
                }
            }
            let started = value["startedAt"].as_i64().unwrap_or(0);
            let (interns, log) = match self.tails.get(&id).map(|t| t.path.clone()) {
                Some(p) => {
                    let interns = self.interns(&id, &p, started, now);
                    let tail = self.tails.get_mut(&id).unwrap();
                    tail.poll();
                    (interns, Some(&tail.log))
                }
                None => (Vec::new(), None),
            };
            let changed = value["statusUpdatedAt"].as_i64().unwrap_or(0);
            let (action, sentence) = match value["status"].as_str() {
                Some("idle") if !interns.is_empty() => ("delegate", format!("Đang chờ {} thực tập sinh làm xong", interns.len())),
                Some("idle") => ("idle", "Đang rảnh".to_string()),
                Some("waiting") => {
                    let permission = value["waitingFor"] == "permission prompt";
                    ("wait", log.map_or_else(|| "Đang chờ sếp".into(), |l| l.needs(permission)))
                }
                Some("busy") => log.map(|l| l.doing(now)).unwrap_or(("unknown", "Đang làm việc, chưa rõ việc gì".into())),
                _ => ("unknown", "Không rõ đang làm gì".into()),
            };
            let idle = action == "idle";
            let editors = &mut self.editors;
            let (app, locked) = place(value["entrypoint"].as_str().unwrap_or(""), value["kind"].as_str().unwrap_or(""), || *editors.entry(pid).or_insert_with(|| crate::send::editor_of(pid).map(|e| e.1)));
            out.push(Worker {
                pid,
                title: cut(&mask(value["name"].as_str().unwrap_or("")), 60),
                project: project_name(&cwd),
                since: if idle { 0 } else { value["promptedAt"].as_i64().or(log.map(|l| l.prompt_at)).unwrap_or(0) },
                idle_since: if idle { changed } else { 0 },
                steps: log.map(|l| { let mut s: Vec<Step> = l.steps.iter().cloned().collect(); s.sort_by_key(|s| -s.at); s.truncate(6); s }).unwrap_or_default(),
                reply: log.map(|l| l.reply.clone()).unwrap_or_default(),
                id,
                cwd,
                action,
                sentence,
                interns,
                chat: log.map(|l| l.chat.iter().cloned().collect()).unwrap_or_default(),
                files: log.map(|l| l.files.clone()).unwrap_or_default(),
                tokens: log.map_or(0, |l| l.tokens),
                model: log.map(|l| l.model.clone()).unwrap_or_default(),
                app,
                locked,
                host: value["hostSessionId"].as_str().unwrap_or("").to_string(),
                version: value["version"].as_str().unwrap_or("").to_string(),
                tab: value["name"].as_str().unwrap_or("Claude Code").to_string(),
            });
        }
        self.editors.retain(|pid, _| out.iter().any(|w| w.pid == *pid));
        self.crews.retain(|id, _| out.iter().any(|w| w.id == *id));
        self.tails.retain(|id, _| out.iter().any(|w| w.id == *id) || self.crews.values().any(|c| c.1.iter().any(|i| i.1.id == *id)));
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("claude-office-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(d.join("sessions")).unwrap();
        fs::create_dir_all(d.join("projects/d--Du-An")).unwrap();
        d
    }
    fn session(d: &Path, pid: u32, id: &str, status: &str) {
        let s = format!(r#"{{"pid":{pid},"sessionId":"{id}","cwd":"d:\\Du An","startedAt":1,"status":{status},"name":"Thử"}}"#);
        fs::write(d.join(format!("sessions/{pid}.json")), s).unwrap();
    }
    const TOOL: &str = r#"{"type":"assistant","timestamp":"2026-12-30T10:00:01.000Z","message":{"stop_reason":"tool_use","content":[{"type":"tool_use","id":"t1","name":"Edit","input":{"file_path":"d:/a/menu.lua"}}]}}"#;
    const PROMPT: &str = r#"{"type":"user","timestamp":"2026-12-30T10:00:00.000Z","message":{"role":"user","content":"làm đi"}}"#;
    const RESULT: &str = r#"{"type":"user","timestamp":"2026-12-30T10:00:02.000Z","message":{"content":[{"type":"tool_result","tool_use_id":"t1","content":"ok"}]}}"#;
    const ANSWER: &str = r#"{"type":"assistant","timestamp":"2026-12-30T10:00:03.000Z","message":{"stop_reason":"end_turn","content":[{"type":"text","text":"Xong rồi, token=abc123xyz"}]}}"#;

    #[test]
    fn iso() {
        assert_eq!(parse_iso("1970-01-02T00:00:01.500Z"), Some(86_401_500));
        assert_eq!(parse_iso("2026-12-30T17:26:28.633Z"), Some(1_798_651_588_633));
        assert_eq!(parse_iso("rác"), None);
        assert_eq!(parse_iso("đđđđđđđđđđđđđđ"), None);
    }

    #[test]
    fn follows_steps_and_survives_junk() {
        let d = dir("steps");
        let log = d.join("projects/d--Du-An/s1.jsonl");
        session(&d, 7, "s1", "\"busy\"");
        let junk = "{hỏng\n\n[1,2]\n\"chữ\"\n{\"type\":\"loai-moi\",\"x\":1}\n{\"type\":\"assistant\",\"message\":5}\n{\"type\":\"user\",\"message\":{\"content\":[7,null]},\"isMeta\":true}\n\u{0}\u{0}\n";
        fs::write(&log, format!("{junk}{PROMPT}\n{TOOL}\n")).unwrap();
        let mut r = Reader::new(d.clone());
        let on = |_: u32, _: Option<u64>| true;
        let w = r.scan(&on);
        assert_eq!((w[0].action, w[0].sentence.as_str(), w[0].project.as_str()), ("write", "Đang sửa file menu.lua", "Du An"));
        // Ghi thêm, dòng cuối còn dở: chưa đọc cho tới khi đủ dòng.
        let mut f = fs::OpenOptions::new().append(true).open(&log).unwrap();
        write!(f, "{RESULT}\n{}", &ANSWER[..50]).unwrap();
        assert_eq!(r.scan(&on)[0].action, "think");
        writeln!(f, "{}", &ANSWER[50..]).unwrap();
        session(&d, 7, "s1", "\"idle\"");
        let w = r.scan(&on);
        assert_eq!((w[0].action, w[0].reply.as_str()), ("idle", "Xong rồi, token=•••"));
        // Trạng thái lạ hay thiếu: không đoán bừa.
        session(&d, 7, "s1", "\"trang-thai-moi\"");
        assert_eq!(r.scan(&on)[0].action, "unknown");
        session(&d, 7, "s1", "null");
        assert_eq!(r.scan(&on)[0].action, "unknown");
        session(&d, 7, "s1", "\"waiting\"");
        assert_eq!(r.scan(&on)[0].action, "wait");
        // Tiến trình đã tắt: file sót lại không thành nhân viên ma.
        assert!(r.scan(&|_, _| false).is_empty());
        fs::write(d.join("sessions/8.json"), "{hỏng").unwrap();
        fs::write(d.join("sessions/9.json"), "{}").unwrap();
        assert_eq!(r.scan(&on).len(), 1);
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn knows_where_a_session_runs() {
        let at = |entry, kind, editor| { let (app, locked) = place(entry, kind, || editor); (app, locked.is_empty()) };
        assert_eq!(at("claude-vscode", "interactive", Some("rscode")), ("rscode", true));
        assert_eq!(at("claude-vscode", "interactive", Some("vscode")), ("vscode", true));
        assert_eq!(at("claude-vscode", "interactive", None), ("other", false));
        assert_eq!(at("cli", "interactive", Some("vscode")), ("cli", true), "CLI trong cửa sổ lệnh của VS Code vẫn là CLI");
        assert_eq!(at("claude-desktop", "", None), ("desktop", true));
        assert_eq!(at("cli", "background", None), ("cli", false));
        assert_eq!(at("sdk-cli", "interactive", None), ("other", false));
    }

    #[test]
    fn keeps_the_conversation() {
        let mut l = Log::default();
        for v in [
            r#"{"type":"user","timestamp":"2026-12-30T10:00:00.000Z","origin":{"kind":"human"},"message":{"content":[{"type":"text","text":"<ide_selection>x</ide_selection>"},{"type":"text","text":"sửa menu, token=abc123xyz"}]}}"#,
            r#"{"type":"user","isMeta":true,"origin":{"kind":"peer"},"message":{"content":"máy tự nhắn"}}"#,
            r#"{"type":"user","message":{"content":"<command-name>/compact</command-name>\n<command-args></command-args>"}}"#,
            r#"{"type":"attachment","attachment":{"type":"queued_command","origin":{"kind":"human"},"prompt":[{"type":"text","text":"à mà khoan"}]}}"#,
            r#"{"type":"attachment","attachment":{"type":"queued_command","prompt":"<task-notification>"}}"#,
            r#"{"type":"assistant","message":{"model":"claude-opus-5-6","usage":{"input_tokens":4,"cache_read_input_tokens":1000,"output_tokens":6},"content":[{"type":"text","text":"Dạ"},{"type":"tool_use","id":"a","name":"Write","input":{"file_path":"D:/a/b.lua"}},{"type":"tool_use","id":"b","name":"Edit","input":{"file_path":"d:\\a\\b.lua"}}]}}"#,
        ] {
            l.line(v.as_bytes());
        }
        let said: Vec<(bool, &str)> = l.chat.iter().map(|t| (t.boss, t.text.as_str())).collect();
        assert_eq!(said, [(true, "sửa menu, token=•••"), (true, "/compact"), (true, "à mà khoan"), (false, "Dạ")]);
        assert_eq!((l.tokens, l.model.as_str(), l.files.len(), l.files[0].times), (1010, "claude-opus-5-6", 1, 2));
        assert_eq!(l.needs(true), "Xin phép sửa file b.lua");
        l.line(br#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"c","name":"AskUserQuestion","input":{"questions":[{"question":"Xanh hay do?"}]}}]}}"#);
        assert_eq!(l.needs(false), "Hỏi sếp: Xanh hay do?");
    }

    #[test]
    fn interns_come_and_go() {
        let d = dir("interns");
        session(&d, 7, "s1", "\"idle\"");
        fs::write(d.join("projects/d--Du-An/s1.jsonl"), PROMPT).unwrap();
        let sub = d.join("projects/d--Du-An/s1/subagents");
        fs::create_dir_all(&sub).unwrap();
        fs::write(sub.join("agent-a.jsonl"), TOOL.to_owned() + "\n").unwrap();
        fs::write(sub.join("agent-a.meta.json"), r#"{"agentType":"Plan","description":"xem bản đồ"}"#).unwrap();
        fs::write(sub.join("agent-b.meta.json"), "{hỏng").unwrap();
        let mut r = Reader::new(d.clone());
        let w = r.scan(&|_, _| true);
        assert_eq!((w[0].action, w[0].interns.len()), ("delegate", 1));
        let i = &w[0].interns[0];
        assert_eq!((i.action, i.sentence.as_str(), i.since > 0), ("write", "Đang sửa file menu.lua", true));
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(sub.join("agent-a.meta.json"), r#"{"agentType":"Plan","finished":true}"#).unwrap();
        let w = r.scan(&|_, _| true);
        assert_eq!((w[0].action, w[0].interns.len()), ("delegate", 1), "chỉ dò lại sau một giây");
        std::thread::sleep(std::time::Duration::from_millis(1000));
        let w = r.scan(&|_, _| true);
        assert_eq!((w[0].action, w[0].interns.len()), ("idle", 0));
        assert_eq!(r.tails.len(), 1);
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn huge_log_reads_only_the_end() {
        let d = dir("huge");
        let log = d.join("projects/d--Du-An/s1.jsonl");
        session(&d, 7, "s1", "\"busy\"");
        // File thưa 3 GB: đọc cả file sẽ mất nhiều giây, đọc phần cuối thì tức thì.
        let mut f = File::create(&log).unwrap();
        f.set_len(3 << 30).unwrap();
        f.seek(SeekFrom::End(0)).unwrap();
        // Dòng cuối là ảnh 3 MB, việc thật nằm trước nó.
        write!(f, "\n{PROMPT}\n{TOOL}\n{{\"type\":\"user\",\"isMeta\":true,\"x\":\"{}\"}}\n", "A".repeat(3 << 20)).unwrap();
        let t = std::time::Instant::now();
        let mut r = Reader::new(d.clone());
        let w = r.scan(&|_, _| true);
        assert_eq!(w[0].sentence, "Đang sửa file menu.lua");
        assert!(t.elapsed().as_secs() < 5, "{:?}", t.elapsed());
        drop(f);
        fs::remove_dir_all(d).unwrap();
    }
}
