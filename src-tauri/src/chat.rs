//! Đọc cuộc trò chuyện từ nhật ký theo từng trang, mốc là vị trí byte đầu dòng. Không bao giờ đọc cả file.
use crate::mask::mask;
use crate::media::{self, Source};
use crate::reader::{boss_words, parse_iso, LINE_MAX};
use crate::steps::{cut, describe};
use regex::Regex;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::LazyLock;

const WANT: usize = 40; // số tin một trang
const SOFT: u64 = 8 << 20; // đọc tới đây mà đã có tin thì dừng
const HARD: u64 = 64 << 20; // toàn dòng máy thì dừng ở đây, giao diện hỏi tiếp
const STEP: u64 = 256 << 10;

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct Edit {
    before: String,
    after: String,
}
#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Part {
    Text { text: String },
    Think { text: String },
    Tool {
        id: String,
        name: String,
        title: String,
        input: String,
        output: String,
        cut: bool,
        state: &'static str,
        #[serde(skip_serializing_if = "Option::is_none")]
        path: Option<String>,
        #[serde(skip_serializing_if = "Vec::is_empty")]
        edits: Vec<Edit>,
    },
    Media {
        #[serde(rename = "type")]
        what: &'static str,
        src: String,
        name: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        path: Option<String>,
    },
    Note { text: String },
}
#[derive(Serialize, Debug)]
pub struct Message {
    key: String,
    at: i64,
    boss: bool,
    parts: Vec<Part>,
}
#[derive(Serialize, Debug)]
pub struct Late {
    id: String,
    output: String,
    cut: bool,
    state: &'static str,
    media: Vec<Part>,
}
#[derive(Serialize, Debug, Default)]
pub struct Page {
    messages: Vec<Message>,
    late: Vec<Late>,
    start: u64,
    end: u64,
    more: bool,
    reset: bool,
}

/// Một dòng nhật ký: lời nói (hay ghi chú), hoặc kết quả của các việc.
enum Row {
    Say(Message),
    Done(Vec<Late>),
}

/// Bỏ khúc giữa, cắt ở chỗ có khoảng trắng để không chừa lại nửa chuỗi khóa mà mask không nhận ra.
fn clip(s: &str, head: usize, tail: usize) -> (String, bool) {
    if s.len() <= head + tail {
        return (mask(s), false);
    }
    let (a, b) = (s.floor_char_boundary(head), s.ceil_char_boundary(s.len() - tail));
    let a = s[..a].rfind(char::is_whitespace).unwrap_or(0);
    let b = s[b..].find(char::is_whitespace).map_or(s.len(), |i| b + i);
    (format!("{}\n…\n{}", mask(&s[..a]), mask(s[b..].trim_start_matches(['\r', '\n']))).trim_matches('\n').to_string(), true)
}
fn safe(path: &str) -> Option<String> {
    (mask(path) == path).then(|| path.replace('/', "\\"))
}

/// Dựng lại một dòng. `at` là chỗ của dòng trong file; `found` giữ nguồn của từng ảnh theo thứ tự, giao thức media dùng lại đúng thứ tự này.
struct Line<'a> {
    base: String,
    cwd: &'a str,
    found: Vec<Source>,
}
impl Line<'_> {
    fn push(&mut self, s: Source) -> Option<Part> {
        let src = format!("{}/{}", self.base, self.found.len());
        let (what, name, path) = match &s {
            Source::Inline { .. } => ("image", "Ảnh".to_string(), None),
            Source::File(p) => (media::kind(p)?.0, mask(&p.file_name()?.to_string_lossy()), safe(&p.to_string_lossy())),
        };
        let real = !matches!(&s, Source::File(p) if !media::allowed(p));
        self.found.push(s);
        real.then_some(Part::Media { what, src, name, path })
    }
    fn image(&mut self, block: &Value, at: String) -> Option<Part> {
        let mime = media::picture(block["source"]["media_type"].as_str()?)?;
        block["source"]["data"].is_string().then(|| self.push(Source::Inline { mime, at: at + "/source/data" }))?
    }
    fn files(&mut self, text: &str) -> Vec<Part> {
        let mut seen: Vec<std::path::PathBuf> = Vec::new();
        for p in media::mentioned(text, self.cwd) {
            if seen.len() < 12 && !seen.contains(&p) {
                seen.push(p);
            }
        }
        seen.into_iter().filter_map(|p| self.push(Source::File(p))).collect()
    }

    fn tool(&mut self, b: &Value) -> Vec<Part> {
        let (name, input) = (b["name"].as_str().unwrap_or("?"), &b["input"]);
        let s = |k: &str| input[k].as_str().filter(|s| !s.is_empty());
        let path = s("file_path").or(s("notebook_path"));
        let (_, title) = describe(name, input);
        let title = title.strip_prefix("Đang ").unwrap_or(&title);
        let mut title = title.chars().next().map(|c| c.to_uppercase().collect::<String>() + &title[c.len_utf8()..]).unwrap_or_default();
        if let ("Agent" | "Task", Some(d)) = (name, s("description")) {
            title = format!("{title}: {}", cut(&mask(d), 80));
        }
        let shown = if name.starts_with("mcp__") {
            None
        } else if let Some(q) = input["questions"].as_array() {
            let one = |q: &Value| {
                let o = q["options"].as_array().into_iter().flatten().filter_map(|o| o["label"].as_str()).map(|o| format!("\n- {o}"));
                format!("{}{}", q["question"].as_str().unwrap_or(""), o.collect::<String>())
            };
            Some(q.iter().map(one).collect::<Vec<_>>().join("\n\n"))
        } else if let Some(t) = input["todos"].as_array() {
            let box_of = |t: &Value| match t["status"].as_str() { Some("completed") => "☑", Some("in_progress") => "▶", _ => "☐" };
            Some(t.iter().map(|t| format!("{} {}", box_of(t), t["content"].as_str().unwrap_or(""))).collect::<Vec<_>>().join("\n"))
        } else if let Some(p) = s("pattern") {
            Some([Some(p), s("path"), s("glob")].into_iter().flatten().collect::<Vec<_>>().join("\n"))
        } else {
            ["command", "url", "query", "plan", "prompt", "message", "skill"].iter().find_map(|k| s(k)).or(path).map(String::from)
        };
        let shown = shown.unwrap_or_else(|| match input.as_object() {
            Some(o) if !o.is_empty() => serde_json::to_string_pretty(input).unwrap_or_default(),
            _ => String::new(),
        });
        let edit = |a: &Value, b: &Value| Edit { before: clip(a.as_str().unwrap_or(""), 3000, 800).0, after: clip(b.as_str().unwrap_or(""), 3000, 800).0 };
        let edits = match name {
            "Edit" => vec![edit(&input["old_string"], &input["new_string"])],
            "MultiEdit" => input["edits"].as_array().into_iter().flatten().take(20).map(|e| edit(&e["old_string"], &e["new_string"])).collect(),
            "Write" => vec![edit(&Value::Null, &input["content"])],
            "NotebookEdit" => vec![edit(&Value::Null, &input["new_source"])],
            _ => vec![],
        };
        let mut out = vec![Part::Tool {
            id: b["id"].as_str().unwrap_or("").into(),
            name: mask(name),
            title,
            input: clip(&shown, 3000, 800).0,
            output: String::new(),
            cut: false,
            state: "run",
            path: path.and_then(safe),
            edits,
        }];
        // Đọc ảnh thì chính tấm ảnh nằm trong kết quả; lời giao việc thì không phải thứ vừa làm ra.
        if !matches!(name, "Read" | "Agent" | "Task" | "SendMessage") {
            out.extend(self.files(path.unwrap_or(&shown)));
        }
        out
    }

    fn result(&mut self, b: &Value, at: &str) -> Late {
        let (mut text, mut media) = (String::new(), Vec::new());
        match &b["content"] {
            Value::String(s) => text = s.clone(),
            c => for (i, x) in c.as_array().into_iter().flatten().enumerate() {
                match x["type"].as_str() {
                    Some("text") => text += &format!("{}{}", if text.is_empty() { "" } else { "\n" }, x["text"].as_str().unwrap_or("")),
                    Some("image") => media.extend(self.image(x, format!("{at}/content/{i}"))),
                    _ => {}
                }
            },
        }
        static NOISE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?s)<system-reminder\b.*?</system-reminder>\s*|</?tool_use_error>|\x1b\[[0-9;?]*[A-Za-z]").unwrap());
        let text = NOISE.replace_all(&text, "");
        let bad = b["is_error"] == true;
        let (output, cut) = if bad && text.starts_with("The user doesn't want") { ("Sếp đã từ chối việc này".into(), false) } else { clip(text.trim_end(), 2600, 1200) };
        Late { id: b["tool_use_id"].as_str().unwrap_or("").into(), output, cut, state: if bad { "bad" } else { "ok" }, media }
    }
}

/// Dòng máy ghi thì bỏ ngay từ mấy chữ đầu, khỏi dịch JSON.
fn wanted(raw: &[u8]) -> bool {
    if let Some(t) = raw.strip_prefix(b"{\"type\":\"") {
        return [&b"user\""[..], b"assistant\"", b"system\"", b"attachment\""].iter().any(|k| t.starts_with(k));
    }
    const A: &[u8] = b"\"attachment\":{\"type\":\"";
    let head = &raw[..raw.len().min(400)];
    memchr::memmem::find(head, A).is_none_or(|i| head[i + A.len()..].starts_with(b"queued_command\""))
}

fn row(raw: &[u8], base: String) -> Option<(Row, Vec<Source>)> {
    if !wanted(raw) {
        return None;
    }
    let v: Value = serde_json::from_slice(raw).ok()?;
    let intern = v["isSidechain"] == true;
    if intern && v.get("agentId").is_none() {
        return None;
    }
    let mut l = Line { base, cwd: v["cwd"].as_str().unwrap_or(""), found: Vec::new() };
    let at = v["timestamp"].as_str().and_then(parse_iso).unwrap_or(0);
    let uuid = v["uuid"].as_str().unwrap_or(&l.base).to_string();
    let say = |key: String, boss: bool, parts: Vec<Part>| (!parts.is_empty()).then_some(Row::Say(Message { key, at, boss, parts }));
    let note = |text: String| say(uuid.clone(), false, vec![Part::Note { text }]);
    let content = &v["message"]["content"];
    let blocks = || content.as_array().into_iter().flatten().enumerate();
    let row = match v["type"].as_str()? {
        "assistant" => {
            let mut parts = Vec::new();
            for (_, b) in blocks() {
                match b["type"].as_str().unwrap_or("") {
                    "text" => {
                        let t = b["text"].as_str().unwrap_or("").trim();
                        if !t.is_empty() {
                            parts.push(Part::Text { text: clip(t, 60_000, 4000).0 });
                            parts.extend(l.files(t));
                        }
                    }
                    "thinking" => parts.push(Part::Think { text: clip(b["thinking"].as_str().unwrap_or("").trim(), 8000, 800).0 }),
                    "tool_use" => parts.extend(l.tool(b)),
                    _ => {}
                }
            }
            say(v["message"]["id"].as_str().map_or(uuid.clone(), String::from), false, parts)
        }
        "system" if v["subtype"] == "compact_boundary" => {
            let k = |k: &str| v["compactMetadata"][k].as_u64().map(|n| n.div_ceil(1000));
            note(match (k("preTokens"), k("postTokens")) {
                (Some(a), Some(b)) => format!("Đã gom gọn cuộc trò chuyện, từ {a} nghìn còn {b} nghìn token"),
                _ => "Đã gom gọn cuộc trò chuyện".into(),
            })
        }
        "system" if v["subtype"] == "local_command" => printed(v["content"].as_str()?).and_then(|t| say(uuid.clone(), false, vec![Part::Text { text: t }])),
        "user" | "attachment" => {
            let done: Vec<Late> = blocks().filter(|(_, b)| b["type"] == "tool_result").map(|(i, b)| l.result(b, &format!("/message/content/{i}"))).collect();
            if !done.is_empty() {
                return Some((Row::Done(done), l.found));
            }
            if let Some(t) = content.as_str().and_then(printed) {
                return Some((say(uuid.clone(), false, vec![Part::Text { text: t }])?, l.found));
            }
            let first = content.as_str().or(content[0]["text"].as_str()).unwrap_or("");
            if first.starts_with("[Request interrupted by user") {
                return Some((note("Sếp bấm dừng giữa chừng".into())?, l.found));
            }
            let queued = v["attachment"]["origin"]["kind"] == "human";
            let human = queued || v["origin"]["kind"] == "human" && v["isMeta"] != true;
            let mut parts = Vec::new();
            if human {
                let (list, at) = if queued { (&v["attachment"]["prompt"], "/attachment/prompt") } else { (content, "/message/content") };
                for (i, b) in list.as_array().into_iter().flatten().enumerate().filter(|(_, b)| b["type"] == "image") {
                    parts.extend(l.image(b, format!("{at}/{i}")));
                }
            }
            // Với thực tập sinh, lời giao việc của nhân viên đứng ở chỗ lời sếp.
            let told = || (intern && v["type"] == "user" && v["isMeta"] != true && !first.starts_with('<')).then(|| first.trim().to_string()).filter(|t| !t.is_empty());
            if let Some(t) = boss_words(&v).or_else(told) {
                static PASTE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"</?pasted_content[^>]*>\n?").unwrap());
                let mut t = PASTE.replace_all(&t, "").trim().to_string();
                let files = l.files(&t);
                // File sếp kèm nằm riêng một dòng: đã hiện thành hình thì bỏ dòng chữ đi.
                let shown: Vec<&str> = files.iter().filter_map(|f| match f { Part::Media { path: Some(p), .. } => Some(p.as_str()), _ => None }).collect();
                t = t.lines().filter(|line| !shown.contains(&line.trim().replace('/', "\\").as_str())).collect::<Vec<_>>().join("\n");
                if !t.trim().is_empty() {
                    parts.insert(0, Part::Text { text: clip(t.trim(), 60_000, 4000).0 });
                }
                parts.extend(files);
            }
            say(uuid.clone(), true, parts)
        }
        _ => None,
    };
    Some((row?, l.found))
}
/// Chữ mà lệnh / chạy ngay trong máy in ra.
fn printed(s: &str) -> Option<String> {
    let s = s.strip_prefix("<local-command-stdout>").or(s.strip_prefix("<local-command-stderr>"))?;
    let s = s.split("</local-command-std").next()?.trim();
    static COLOR: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\x1b\[[0-9;?]*[A-Za-z]").unwrap());
    (!s.is_empty()).then(|| clip(&COLOR.replace_all(s, ""), 20_000, 2000).0)
}

/// Đi ngược từ `end`, đưa từng dòng trọn vẹn cho `each` kèm vị trí; `each` trả false thì dừng. Trả về đầu của dòng cuối cùng đã nhận.
fn back(f: &mut File, end: u64, mut each: impl FnMut(u64, &[u8]) -> bool) -> std::io::Result<u64> {
    // `buf` là đoạn [pos, pos + buf.len()) chưa xử lý; `done` là đầu của phần đã xử lý xong.
    let (mut buf, mut pos, mut done, mut step, mut long) = (Vec::new(), end, end, STEP, false);
    loop {
        // Một dòng là từ sau dấu xuống dòng trước nó tới dấu xuống dòng của chính nó.
        while let Some(i) = memchr::memrchr(b'\n', &buf[..buf.len().saturating_sub(1)]) {
            let from = pos + i as u64 + 1;
            let line = &buf[i + 1..];
            if !long && !each(from, line.strip_suffix(b"\n").unwrap_or(line)) {
                return Ok(done);
            }
            (done, long, step) = (from, false, STEP);
            buf.truncate(i + 1);
        }
        if pos == 0 {
            if !buf.is_empty() && !long && !each(0, buf.strip_suffix(b"\n").unwrap_or(&buf)) {
                return Ok(done);
            }
            return Ok(0);
        }
        if end - pos >= HARD {
            // Đứng giữa một dòng khổng lồ: bỏ luôn phần đuôi của nó, lần sau đọc tiếp từ đây.
            return Ok(if done == end { pos } else { done });
        }
        if buf.len() > LINE_MAX {
            long = true;
            buf.clear();
            // Giữ một dấu mốc để dòng dài kết thúc đúng chỗ khi gặp dấu xuống dòng trước nó.
            buf.push(b' ');
        }
        let n = step.min(pos);
        step = (step * 2).min(8 << 20);
        let mut more = vec![0u8; n as usize];
        f.seek(SeekFrom::Start(pos - n))?;
        f.read_exact(&mut more)?;
        more.append(&mut buf);
        (buf, pos) = (more, pos - n);
    }
}

pub fn page(log: &Path, id: &str, before: Option<u64>, after: Option<u64>) -> std::io::Result<Page> {
    let mut f = File::open(log)?;
    let len = f.metadata()?.len();
    let base = |at: u64| format!("http://media.localhost/{id}/{at}");
    if let Some(from) = after.filter(|a| *a <= len && len - a <= SOFT) {
        if from == len {
            return Ok(Page { start: from, end: from, ..Default::default() });
        }
        // Đọc lùi một byte: mốc phải đứng ngay sau một dấu xuống dòng, không thì nhật ký đã bị thay.
        let skip = from.min(1);
        let mut buf = Vec::with_capacity((len - from + skip) as usize);
        f.seek(SeekFrom::Start(from - skip))?;
        (&mut f).take(len - from + skip).read_to_end(&mut buf)?;
        if skip == 0 || buf.first() == Some(&b'\n') {
            let (mut at, mut rows) = (from, Vec::new());
            for line in buf[skip as usize..].split_inclusive(|b| *b == b'\n') {
                let Some(raw) = line.strip_suffix(b"\n") else { break }; // dòng còn đang ghi dở
                rows.extend(row(raw, base(at)).map(|r| r.0));
                at += line.len() as u64;
            }
            return Ok(Page { start: from, end: at, ..build(rows) });
        }
    }
    let end = match before {
        Some(b) => b.min(len),
        None => whole(&mut f, len)?,
    };
    let (mut rows, mut count, mut last) = (Vec::new(), 0, String::new());
    // Trang bắt đầu ở một lời nói: kết quả đứng trước đó thuộc về việc của trang cũ hơn.
    let mut first = None;
    let mut start = back(&mut f, end, |at, raw| {
        let Some((r, _)) = row(raw, base(at)) else { return true };
        if let Row::Say(m) = &r {
            if m.key != last {
                if count >= WANT || count > 0 && end - at > SOFT {
                    return false;
                }
                count += 1;
                last.clone_from(&m.key);
            }
            first = Some((at, rows.len() + 1));
        }
        rows.push(r);
        true
    })?;
    if let Some((at, n)) = first.filter(|_| start > 0) {
        start = at;
        rows.truncate(n);
    }
    rows.reverse();
    Ok(Page { start, end, more: start > 0, reset: after.is_some(), ..build(rows) })
}
/// Hết dòng trọn vẹn cuối cùng: dòng đang ghi dở để lần sau.
fn whole(f: &mut File, len: u64) -> std::io::Result<u64> {
    let (mut pos, mut buf) = (len, Vec::new());
    while pos > 0 && len - pos < HARD {
        let n = STEP.min(pos);
        buf.resize(n as usize, 0);
        f.seek(SeekFrom::Start(pos - n))?;
        f.read_exact(&mut buf)?;
        if let Some(i) = memchr::memrchr(b'\n', &buf) {
            return Ok(pos - n + i as u64 + 1);
        }
        pos -= n;
    }
    Ok(pos)
}

/// Ghép các dòng theo thứ tự thời gian: cùng mã tin thì vào một tin, kết quả về đúng việc của nó.
fn build(rows: Vec<Row>) -> Page {
    let mut p = Page::default();
    let mut open: HashMap<String, usize> = HashMap::new(); // việc -> tin chứa nó
    for r in rows {
        match r {
            Row::Say(m) => {
                let at = match p.messages.iter().rposition(|o| o.key == m.key) {
                    Some(i) => { p.messages[i].parts.extend(m.parts); i }
                    None => { p.messages.push(m); p.messages.len() - 1 }
                };
                for t in &p.messages[at].parts {
                    if let Part::Tool { id, .. } = t {
                        open.insert(id.clone(), at);
                    }
                }
            }
            Row::Done(list) => for d in list {
                let Some(parts) = open.get(&d.id).map(|i| &mut p.messages[*i].parts) else { p.late.push(d); continue };
                let i = parts.iter().position(|t| matches!(t, Part::Tool { id, .. } if *id == d.id)).unwrap();
                let Part::Tool { output, cut, state, path: read, .. } = &mut parts[i] else { continue };
                (*output, *cut, *state) = (d.output, d.cut, d.state);
                let read = read.clone();
                let one = d.media.len() == 1;
                let list = d.media.into_iter().map(|m| match (m, &read) {
                    // Ảnh do công cụ Read đọc: biết luôn tên và chỗ của file.
                    (Part::Media { what, src, path: None, .. }, Some(r)) if one => Part::Media { what, src, name: r.rsplit('\\').next().unwrap_or(r).into(), path: read.clone() },
                    (m, _) => m,
                });
                parts.splice(i + 1..i + 1, list.collect::<Vec<_>>());
            },
        }
    }
    for m in &mut p.messages {
        // Cùng một file nhắc mấy lần trong một tin thì hiện một lần.
        let mut seen: Vec<String> = Vec::new();
        m.parts.retain(|t| match t {
            Part::Media { path: Some(p), .. } => { let p = p.to_lowercase(); let new = !seen.contains(&p); seen.push(p); new }
            _ => true,
        });
    }
    p
}

/// Nguồn của tấm ảnh hay file thứ `n` trong dòng ở `at`; dữ liệu ảnh dán thì giải mã luôn.
pub fn source(log: &Path, at: u64, n: usize) -> Option<(Source, Vec<u8>)> {
    let mut f = File::open(log).ok()?;
    if at > 0 {
        let mut b = [0u8];
        f.seek(SeekFrom::Start(at - 1)).ok()?;
        f.read_exact(&mut b).ok().filter(|_| b[0] == b'\n')?;
    }
    let mut raw = Vec::new();
    std::io::BufRead::read_until(&mut std::io::BufReader::with_capacity(STEP as usize, f.take(LINE_MAX as u64)), b'\n', &mut raw).ok()?;
    let s = row(&raw, String::new())?.1.into_iter().nth(n)?;
    let bytes = match &s {
        Source::Inline { at, .. } => media::base64(serde_json::from_slice::<Value>(&raw).ok()?.pointer(at)?.as_str()?)?,
        Source::File(_) => Vec::new(),
    };
    Some((s, bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    struct Log(std::path::PathBuf);
    impl Log {
        fn new(name: &str) -> Log {
            let p = std::env::temp_dir().join(format!("claude-office-chat-{name}-{}.jsonl", std::process::id()));
            std::fs::write(&p, "").unwrap();
            Log(p)
        }
        fn add(&self, s: &str) {
            std::fs::OpenOptions::new().append(true).open(&self.0).unwrap().write_all(s.as_bytes()).unwrap();
        }
        fn page(&self, before: Option<u64>, after: Option<u64>) -> Page {
            page(&self.0, "p", before, after).unwrap()
        }
    }
    impl Drop for Log {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.0);
        }
    }
    fn boss(n: usize) -> String {
        format!("{{\"type\":\"user\",\"uuid\":\"s{n}\",\"origin\":{{\"kind\":\"human\"}},\"message\":{{\"content\":[{{\"type\":\"text\",\"text\":\"hỏi {n}\"}}]}}}}\n")
    }
    fn says(id: &str, block: &str) -> String {
        format!("{{\"parentUuid\":null,\"type\":\"assistant\",\"message\":{{\"id\":\"{id}\",\"content\":[{block}]}}}}\n")
    }
    fn uses(id: &str, tool: &str) -> String {
        says(id, &format!("{{\"type\":\"tool_use\",\"id\":\"{tool}\",\"name\":\"Bash\",\"input\":{{\"command\":\"dir\"}}}}"))
    }
    fn done(tool: &str, content: &str) -> String {
        format!("{{\"type\":\"user\",\"uuid\":\"r{tool}\",\"message\":{{\"content\":[{{\"type\":\"tool_result\",\"tool_use_id\":\"{tool}\",\"content\":{content}}}]}}}}\n")
    }
    const TEXT: &str = r#"{"type":"text","text":"Dạ"}"#;

    #[test]
    fn pages_lose_nothing_and_repeat_nothing() {
        let l = Log::new("trang");
        let (mut want, noise) = (Vec::new(), format!("{{\"type\":\"api-request-blob\",\"x\":\"{}\"}}\n", "A".repeat(300_000)));
        for n in 0..130 {
            l.add(&boss(n));
            l.add(&says(&format!("m{n}"), TEXT));
            l.add(&uses(&format!("m{n}"), &format!("t{n}")));
            l.add(&done(&format!("t{n}"), "\"ra\""));
            if n % 9 == 0 { l.add(&noise) }
            want.extend([format!("s{n}"), format!("m{n}")]);
        }
        let (mut got, mut p, mut pages) = (Vec::new(), l.page(None, None), 0);
        assert_eq!(p.end, std::fs::metadata(&l.0).unwrap().len());
        loop {
            assert!(p.late.is_empty());
            for m in &p.messages {
                assert!(m.boss || matches!(&m.parts[..], [Part::Text { .. }, Part::Tool { state: "ok", output, .. }] if output == "ra"), "{m:?}");
            }
            got.splice(0..0, p.messages.iter().map(|m| m.key.clone()));
            pages += 1;
            if !p.more { break }
            let start = p.start;
            p = l.page(Some(start), None);
            assert_eq!(p.end, start);
        }
        assert_eq!((got == want, pages), (true, 7));
    }

    #[test]
    fn long_lines_are_skipped_not_fatal() {
        let l = Log::new("dai");
        l.add(&boss(1));
        l.add(&format!("{{\"type\":\"user\",\"x\":\"{}\"}}\n", "A".repeat(LINE_MAX + (3 << 20))));
        l.add(&boss(2));
        let mut keys = Vec::new();
        let mut p = l.page(None, None);
        loop {
            keys.splice(0..0, p.messages.iter().map(|m| m.key.clone()));
            if !p.more { break }
            p = l.page(Some(p.start), None);
        }
        assert_eq!(keys, ["s1", "s2"]);
        // Cả file là một dòng máy khổng lồ: mỗi lần chỉ lùi một khúc, không đọc hết.
        let f = File::options().write(true).open(&l.0).unwrap();
        f.set_len(3 << 30).unwrap();
        let t = std::time::Instant::now();
        let p = l.page(None, None);
        assert!(p.messages.is_empty() && p.more && p.start > 2 << 30 && t.elapsed().as_secs() < 3, "{:?}", t.elapsed());
    }

    #[test]
    fn new_part_continues_and_late_results_come() {
        let l = Log::new("them");
        l.add(&boss(1));
        l.add(&uses("m1", "t1"));
        let a = l.page(None, None);
        assert!(matches!(&a.messages[1].parts[..], [Part::Tool { state: "run", .. }]));
        assert_eq!(l.page(None, Some(a.end)).messages.len(), 0);
        let half = says("m1", TEXT);
        l.add(&half[..30]);
        let b = l.page(None, Some(a.end));
        assert_eq!((b.messages.len(), b.end, b.reset), (0, a.end, false));
        assert_eq!(l.page(None, None).end, a.end, "dòng ghi dở để lần sau");
        l.add(&half[30..]);
        l.add(&done("t1", r#"[{"type":"text","text":"token=abc123xyz"},{"type":"image","source":{"type":"base64","media_type":"image/png","data":"Y2jDoG8="}}]"#));
        let c = l.page(None, Some(b.end));
        assert_eq!((c.messages[0].key.as_str(), c.messages[0].parts.len()), ("m1", 1));
        assert_eq!((c.late[0].id.as_str(), c.late[0].state, c.late[0].output.as_str()), ("t1", "ok", "token=•••"));
        let Part::Media { src, .. } = &c.late[0].media[0] else { panic!() };
        let ask = |s: &str| media::serve(s.strip_prefix("http://media.localhost").unwrap(), None, |id| (id == "p").then(|| l.0.clone()));
        assert_eq!((ask(src).status().as_u16(), ask(src).body().as_slice()), (200, "chào".as_bytes()));
        assert_eq!(ask(&(src[..src.len() - 1].to_string() + "9")).status(), 404);
        assert_eq!(ask(&src.replace("/p/", "/q/")).status(), 404);
        // Nhật ký bị thay: mốc không còn đứng sau dấu xuống dòng, hoặc file ngắn lại.
        assert!(l.page(None, Some(c.end - 5)).reset && l.page(None, Some(c.end + 5)).reset);
    }

    #[test]
    fn tells_people_from_machines() {
        let l = Log::new("loi");
        let d = std::env::temp_dir().join(format!("claude-office-hinh-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let pic = d.join("a.png");
        std::fs::write(&pic, "0123456789").unwrap();
        let p = serde_json::to_string(&format!("xem giúp\n{}", pic.display())).unwrap();
        l.add(&format!("{{\"type\":\"user\",\"uuid\":\"a\",\"origin\":{{\"kind\":\"human\"}},\"message\":{{\"content\":[{{\"type\":\"text\",\"text\":\"<ide_selection>x\"}},{{\"type\":\"text\",\"text\":{p}}}]}}}}\n"));
        for v in [
            r#"{"type":"user","isMeta":true,"message":{"content":"<system-reminder>nhắc</system-reminder>"}}"#,
            r#"{"type":"user","origin":{"kind":"task-notification"},"message":{"content":"<task-notification>"}}"#,
            r#"{"type":"user","isCompactSummary":true,"message":{"content":"This session is being continued"}}"#,
            r#"{"parentUuid":"x","attachment":{"type":"hook_success","content":"y"},"type":"attachment"}"#,
            r#"{"parentUuid":"x","attachment":{"type":"queued_command","prompt":"máy","origin":{"kind":"peer"}},"type":"attachment"}"#,
            r#"{"parentUuid":"x","attachment":{"type":"queued_command","prompt":[{"type":"text","text":"khoan"}],"origin":{"kind":"human"}},"type":"attachment","uuid":"b"}"#,
            r#"{"type":"system","subtype":"compact_boundary","uuid":"c","compactMetadata":{"preTokens":369800,"postTokens":23037}}"#,
            r#"{"type":"user","uuid":"d","message":{"content":[{"type":"text","text":"[Request interrupted by user]"}]}}"#,
            r#"{"type":"user","uuid":"e","message":{"content":"<command-name>/context</command-name><command-args></command-args>"}}"#,
            r#"{"type":"system","subtype":"local_command","uuid":"f","content":"<local-command-stdout>## Đã dùng</local-command-stdout>"}"#,
            r#"{"type":"assistant","message":{"id":"g","content":[{"type":"tool_use","id":"t","name":"Edit","input":{"file_path":"D:/a/b.lua","old_string":"1","new_string":"2"}}]}}"#,
            r#"{"type":"user","message":{"content":[{"type":"tool_result","is_error":true,"tool_use_id":"t","content":"The user doesn't want to proceed"}]}}"#,
            r#"{"type":"user","isSidechain":true,"agentId":"x","uuid":"h","message":{"content":"việc của thực tập sinh"}}"#,
        ] {
            l.add(&format!("{v}\n"));
        }
        let p = l.page(None, None);
        let j = serde_json::to_value(&p).unwrap();
        let keys: Vec<(&str, bool)> = p.messages.iter().map(|m| (m.key.as_str(), m.boss)).collect();
        assert_eq!(keys, [("a", true), ("b", true), ("c", false), ("d", false), ("e", true), ("f", false), ("g", false), ("h", true)]);
        let m = &j["messages"];
        assert_eq!((m[0]["parts"][0]["text"].as_str(), m[0]["parts"][1]["path"].as_str()), (Some("xem giúp"), pic.to_str()));
        assert_eq!(m[2]["parts"][0]["text"], "Đã gom gọn cuộc trò chuyện, từ 370 nghìn còn 24 nghìn token");
        assert_eq!((&m[4]["parts"][0]["text"], &m[5]["parts"][0]["text"]), (&"/context".into(), &"## Đã dùng".into()));
        let t = &m[6]["parts"][0];
        assert_eq!((&t["title"], &t["path"], &t["edits"][0]["after"], &t["state"]), (&"Sửa file b.lua".into(), &"D:\\a\\b.lua".into(), &"2".into(), &"bad".into()));
        let src = m[0]["parts"][1]["src"].as_str().unwrap().strip_prefix("http://media.localhost").unwrap();
        let r = media::serve(src, Some("bytes=2-4"), |_| Some(l.0.clone()));
        assert_eq!((r.status().as_u16(), r.headers()["Content-Range"].to_str().unwrap(), r.body().as_slice()), (206, "bytes 2-4/10", &b"234"[..]));
        std::fs::remove_dir_all(d).unwrap();
    }

    /// Đo trên nhật ký thật, chỉ in số: THU_LOG.
    #[test]
    #[ignore]
    fn timing() {
        let log = std::path::PathBuf::from(std::env::var("THU_LOG").unwrap());
        let (mut before, mut n) = (None, 0);
        for i in 0..6 {
            let t = std::time::Instant::now();
            let p = page(&log, "p", before, None).unwrap();
            let took = t.elapsed();
            n += p.messages.len();
            let run = p.messages.iter().flat_map(|m| &m.parts).filter(|t| matches!(t, Part::Tool { state: "run", .. })).count();
            let pics = p.messages.iter().flat_map(|m| &m.parts).filter(|t| matches!(t, Part::Media { .. })).count();
            println!("trang {i}: {} tin, {} KB nhật ký, {} KB JSON, {took:?}, đang chạy {run}, hình {pics}, tới sau {}", p.messages.len(), (p.end - p.start) >> 10, serde_json::to_vec(&p).unwrap().len() >> 10, p.late.len());
            if i == 0 {
                let t = std::time::Instant::now();
                let a = page(&log, "p", None, Some(p.end)).unwrap();
                println!("  hỏi phần mới: {:?}, {} tin", t.elapsed(), a.messages.len());
            }
            before = Some(p.start);
        }
        println!("{n} tin");
    }
}
