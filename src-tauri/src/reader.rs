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
const LINE_MAX: usize = 16 << 20; // dòng dài hơn thì bỏ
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
}

impl Log {
    fn start_tool(&mut self, id: &str, name: &str, input: &Value, at: i64) {
        if self.open.iter().any(|o| o.0 == id) {
            return;
        }
        let (action, text) = describe(name, input);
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
        match v["type"].as_str().unwrap_or("") {
            "assistant" => {
                self.api_error = v["isApiErrorMessage"] == true;
                if self.api_error {
                    self.error_at = at;
                }
                for b in blocks.into_iter().flatten() {
                    match b["type"].as_str().unwrap_or("") {
                        "text" => {
                            let t = b["text"].as_str().unwrap_or("").trim();
                            if !t.is_empty() {
                                self.reply = cut(&mask(t), 1800);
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
            "api-request" => self.answered = false,
            _ => return,
        }
        self.seen += 1;
        self.last_at = self.last_at.max(at);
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
        let Ok(mut f) = File::open(&self.path) else { return };
        let Ok(len) = f.metadata().map(|m| m.len()) else { return };
        if len == self.offset {
            return;
        }
        if self.offset == 0 || len < self.offset || len - self.offset > TAIL_MAX {
            let mut back = TAIL;
            loop {
                self.start(len, back);
                self.read(&mut f, len);
                // 1 MB cuối có thể chỉ là một tấm ảnh: nới thêm, nhưng có giới hạn.
                if self.log.seen >= 3 || back >= len || back >= TAIL_MAX {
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
}

#[derive(Clone, Debug, Serialize, PartialEq)]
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
    /// Mở trong RSCode nên nhắn vào được.
    pub rscode: bool,
    /// Tên phiên nguyên văn để tìm đúng tab, không đưa ra giao diện.
    #[serde(skip)]
    pub tab: String,
}

struct Live {
    pid: u32,
    value: Value,
}

#[derive(Default)]
pub struct Reader {
    root: PathBuf,
    tails: HashMap<String, Tail>,
    /// agent phụ: đường dẫn meta -> (mtime, đã xong, thông tin)
    metas: HashMap<PathBuf, (i64, bool, Intern)>,
}

pub fn project_name(cwd: &str) -> String {
    let n = cwd.trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next().unwrap_or("");
    if n.is_empty() { "Không rõ".into() } else { n.to_string() }
}

/// Claude Code đổi mọi ký tự không phải chữ và số trong đường dẫn thành gạch ngang.
pub fn folder_name(cwd: &str) -> String {
    cwd.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect()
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

    fn log_path(&self, cwd: &str, id: &str) -> Option<PathBuf> {
        let name = format!("{id}.jsonl");
        let direct = self.root.join("projects").join(folder_name(cwd)).join(&name);
        if direct.is_file() {
            return Some(direct);
        }
        fs::read_dir(self.root.join("projects")).ok()?.flatten().map(|d| d.path().join(&name)).find(|p| p.is_file())
    }

    fn interns(&mut self, log: &Path, started: i64, now: i64) -> Vec<Intern> {
        let mut out = Vec::new();
        for e in fs::read_dir(log.with_extension("").join("subagents")).into_iter().flatten().flatten() {
            let path = e.path();
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
            let Some(id) = name.strip_suffix(".meta.json") else { continue };
            let Ok(meta) = e.metadata() else { continue };
            let changed = mtime_ms(&meta);
            let known = self.metas.get(&path).filter(|m| m.0 == changed);
            let (done, intern) = match known {
                Some(m) => (m.1, m.2.clone()),
                None => {
                    let Some(v) = fs::read(&path).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
                    let done = v["finished"] == true;
                    let intern = Intern {
                        id: id.to_string(),
                        kind: cut(&mask(v["agentType"].as_str().unwrap_or("không rõ")), 40),
                        job: cut(&mask(v["description"].as_str().unwrap_or("")), 80),
                    };
                    self.metas.insert(path.clone(), (changed, done, intern.clone()));
                    (done, intern)
                }
            };
            if done {
                continue;
            }
            let wrote = fs::metadata(path.with_file_name(format!("{id}.jsonl"))).map(|m| mtime_ms(&m)).unwrap_or(changed);
            if wrote >= started && now - wrote < INTERN_QUIET_MS {
                out.push(intern);
            }
        }
        out.sort_by(|a, b| a.id.cmp(&b.id));
        out
    }

    pub fn scan(&mut self, alive: &dyn Fn(u32, Option<u64>) -> bool) -> Vec<Worker> {
        let now = now_ms();
        let live = self.live(alive);
        self.tails.retain(|id, _| live.iter().any(|l| l.value["sessionId"] == id.as_str()));
        let mut out: Vec<Worker> = Vec::new();
        for Live { pid, value } in live {
            let id = value["sessionId"].as_str().unwrap_or("").to_string();
            let cwd = value["cwd"].as_str().unwrap_or("").to_string();
            if out.iter().any(|w| w.id == id) {
                continue;
            }
            if !self.tails.contains_key(&id) {
                if let Some(p) = self.log_path(&cwd, &id) {
                    self.tails.insert(id.clone(), Tail::new(p));
                }
            }
            let started = value["startedAt"].as_i64().unwrap_or(0);
            let (interns, log) = match self.tails.get(&id).map(|t| t.path.clone()) {
                Some(p) => {
                    let interns = self.interns(&p, started, now);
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
                Some("waiting") => match value["waitingFor"].as_str() {
                    Some("permission prompt") => ("wait", "Đang chờ sếp cấp quyền".into()),
                    _ => ("wait", "Đang chờ sếp trả lời".into()),
                },
                Some("busy") => log.map(|l| l.doing(now)).unwrap_or(("unknown", "Đang làm việc, chưa rõ việc gì".into())),
                _ => ("unknown", "Không rõ đang làm gì".into()),
            };
            let idle = action == "idle";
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
                rscode: value["entrypoint"] == "claude-vscode",
                tab: value["name"].as_str().unwrap_or("Claude Code").to_string(),
            });
        }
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
    fn interns_come_and_go() {
        let d = dir("interns");
        session(&d, 7, "s1", "\"idle\"");
        fs::write(d.join("projects/d--Du-An/s1.jsonl"), PROMPT).unwrap();
        let sub = d.join("projects/d--Du-An/s1/subagents");
        fs::create_dir_all(&sub).unwrap();
        fs::write(sub.join("agent-a.jsonl"), "x").unwrap();
        fs::write(sub.join("agent-a.meta.json"), r#"{"agentType":"Plan","description":"xem bản đồ"}"#).unwrap();
        fs::write(sub.join("agent-b.meta.json"), "{hỏng").unwrap();
        let mut r = Reader::new(d.clone());
        let w = r.scan(&|_, _| true);
        assert_eq!((w[0].action, w[0].interns.len()), ("delegate", 1));
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(sub.join("agent-a.meta.json"), r#"{"agentType":"Plan","finished":true}"#).unwrap();
        let w = r.scan(&|_, _| true);
        assert_eq!((w[0].action, w[0].interns.len()), ("idle", 0));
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
