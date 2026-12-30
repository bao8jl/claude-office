//! Thống kê hôm nay: tìm chỗ bắt đầu ngày bằng cách nhảy trong file, rồi chỉ đọc từ đó về sau.
use crate::mask::mask;
use crate::reader::{boss_words, parse_iso, project_name};
use crate::steps::cut;
use memchr::memmem;
use serde::Serialize;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const CAP: u64 = 128 << 20; // một file đọc tối đa chừng này cho một ngày
const PAUSE_MS: i64 = 30 * 60_000; // im lâu hơn thì không tính là đang làm

#[derive(Default, Clone, Debug)]
struct Day {
    offset: u64,
    capped: bool,
    last_at: i64,
    work_ms: i64,
    /// Lượt việc đang tính: sếp nhờ gì, ở đâu, đã làm bao lâu tính từ mốc `from`.
    ask: String,
    project: String,
    from: i64,
    /// Còn chờ lượt này có câu trả lời đầu tiên.
    fresh: bool,
    jobs: Vec<Done>,
}
/// Một lượt việc đã xong.
#[derive(Default, Clone, Debug, Serialize, PartialEq)]
pub struct Done {
    pub id: String,
    pub project: String,
    pub ask: String,
    pub at: i64,
    pub ms: i64,
}

#[derive(Default, Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub done: u32,
    pub work_ms: i64,
    /// Nhật ký hôm nay quá dài nên chỉ đếm được phần sau: con số thật còn lớn hơn.
    pub at_least: bool,
    pub best: String,
    pub best_ms: i64,
}

#[derive(Default)]
pub struct Counter {
    midnight: i64,
    files: HashMap<PathBuf, Day>,
}

fn find(hay: &[u8], needle: &[u8]) -> Option<usize> {
    memmem::find(hay, needle)
}

fn stamp(line: &[u8]) -> Option<i64> {
    let key = b"\"timestamp\":\"";
    let i = find(line, key)? + key.len();
    parse_iso(std::str::from_utf8(line.get(i..i + 24)?).ok()?)
}

/// Vị trí dòng đầu tiên từ nửa đêm trở đi (nhật ký chỉ ghi thêm nên giờ tăng dần).
fn seek_day(f: &mut File, len: u64, midnight: i64) -> u64 {
    let (mut lo, mut hi) = (0u64, len);
    while hi - lo > 1 << 20 {
        let mid = lo + (hi - lo) / 2;
        if f.seek(SeekFrom::Start(mid)).is_err() {
            return lo;
        }
        let mut r = BufReader::with_capacity(64 << 10, f.by_ref().take(hi - mid));
        let mut line = Vec::new();
        let _ = r.read_until(b'\n', &mut line);
        let mut at = None;
        while at.is_none() {
            line.clear();
            match r.read_until(b'\n', &mut line) {
                Ok(n) if n > 0 => at = stamp(&line),
                _ => break,
            }
        }
        match at {
            Some(t) if t < midnight => lo = mid,
            _ => hi = mid,
        }
    }
    lo
}

impl Day {
    fn line(&mut self, l: &[u8], midnight: i64) {
        // Phần lớn dung lượng là ảnh và bản ghi kỹ thuật: bỏ ngay từ đầu dòng.
        if l.starts_with(b"{\"type\":\"") && !l.starts_with(b"{\"type\":\"user\"") && !l.starts_with(b"{\"type\":\"assistant\"") && !l.starts_with(b"{\"type\":\"api-request\"") && !l.starts_with(b"{\"type\":\"call-started\"") {
            return;
        }
        let is = |k: &[u8]| find(l, k).is_some();
        let assistant = is(b"\"type\":\"assistant\"") && is(b"\"stop_reason\"");
        let user = !assistant && is(b"\"type\":\"user\"") && is(b"\"message\":");
        if !assistant && !user && !l.starts_with(b"{\"type\":\"api-request\"") && !l.starts_with(b"{\"type\":\"call-started\"") {
            return;
        }
        let Some(at) = stamp(l).filter(|t| *t >= midnight) else { return };
        let begins = user && !is(b"\"type\":\"tool_result\"");
        if begins {
            if let Some(v) = serde_json::from_slice::<serde_json::Value>(l).ok() {
                if let Some(t) = boss_words(&v) {
                    self.ask = cut(&mask(&t.split_whitespace().collect::<Vec<_>>().join(" ")), 140);
                    self.project = project_name(v["cwd"].as_str().unwrap_or(""));
                    self.from = self.work_ms;
                    self.fresh = true;
                }
            }
        }
        let gap = at - self.last_at;
        if !begins && self.last_at > 0 && (0..PAUSE_MS).contains(&gap) {
            self.work_ms += gap;
        }
        self.last_at = self.last_at.max(at);
        if assistant && is(b"\"stop_reason\":\"end_turn\"") && is(b"\"type\":\"text\"") {
            // Lời nhờ nằm ở hôm trước hoặc ngoài phần đã đọc: vẫn biết được dự án.
            if self.project.is_empty() {
                self.project = project_name(serde_json::from_slice::<serde_json::Value>(l).unwrap_or_default()["cwd"].as_str().unwrap_or(""));
            }
            // Trả lời thêm mà sếp chưa nhờ gì mới thì vẫn là việc cũ.
            let (ms, project) = (self.work_ms - self.from, self.project.clone());
            match self.jobs.last_mut().filter(|_| !self.fresh) {
                Some(j) => (j.at, j.ms) = (at, ms),
                None => self.jobs.push(Done { id: String::new(), project, ask: self.ask.clone(), at, ms }),
            }
            self.fresh = false;
        }
    }

    fn poll(&mut self, path: &Path, midnight: i64) {
        let Ok(mut f) = File::open(path) else { return };
        let Ok(len) = f.metadata().map(|m| m.len()) else { return };
        if len < self.offset {
            *self = Day::default();
        }
        if len == self.offset {
            return;
        }
        if self.offset == 0 {
            self.offset = seek_day(&mut f, len, midnight);
            if len - self.offset > CAP {
                self.offset = len - CAP;
                self.capped = true;
            }
        }
        if f.seek(SeekFrom::Start(self.offset)).is_err() {
            return;
        }
        let mut r = BufReader::with_capacity(256 << 10, f.take(len - self.offset));
        let mut line = Vec::new();
        loop {
            line.clear();
            match r.read_until(b'\n', &mut line) {
                Ok(n) if n > 0 && line.ends_with(b"\n") => {
                    self.offset += n as u64;
                    self.line(&line, midnight);
                }
                _ => break, // hết, hoặc dòng cuối còn đang ghi dở
            }
        }
    }
}

impl Counter {
    pub fn poll(&mut self, root: &Path, midnight: i64) -> Stats {
        if midnight != self.midnight {
            self.midnight = midnight;
            self.files.clear();
        }
        for d in fs::read_dir(root.join("projects")).into_iter().flatten().flatten() {
            for f in fs::read_dir(d.path()).into_iter().flatten().flatten() {
                let path = f.path();
                if path.extension().is_none_or(|x| x != "jsonl") {
                    continue;
                }
                let changed = f.metadata().ok().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0);
                if changed >= midnight {
                    self.files.entry(path.clone()).or_default().poll(&path, midnight);
                }
            }
        }
        let mut s = Stats::default();
        for (path, d) in &self.files {
            s.done += d.jobs.len() as u32;
            s.work_ms += d.work_ms;
            s.at_least |= d.capped;
            if d.work_ms > s.best_ms {
                s.best_ms = d.work_ms;
                s.best = path.file_stem().and_then(|n| n.to_str()).unwrap_or("").to_string();
            }
        }
        s
    }
    /// Việc xong hôm nay của cả văn phòng, mới nhất trước.
    pub fn journal(&self) -> Vec<Done> {
        let name = |p: &Path| p.file_stem().and_then(|n| n.to_str()).unwrap_or("").to_string();
        let mut all: Vec<Done> = self.files.iter().flat_map(|(p, d)| d.jobs.iter().map(|j| Done { id: name(p), ..j.clone() })).collect();
        all.sort_by_key(|j| -j.at);
        all.truncate(60);
        all
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    #[test]
    fn counts_today_only() {
        let root = std::env::temp_dir().join(format!("claude-office-stats-{}", std::process::id()));
        fs::create_dir_all(root.join("projects/p")).unwrap();
        let path = root.join("projects/p/s.jsonl");
        let mut f = File::create(&path).unwrap();
        // Hôm qua: đủ dài để phải nhảy trong file.
        for i in 0..6000 {
            writeln!(f, r#"{{"type":"assistant","timestamp":"2099-01-01T10:{:02}:{:02}.000Z","message":{{"id":"msg_old{i}","stop_reason":"end_turn","content":[{{"type":"text","text":"{}"}}]}}}}"#, i / 100, i % 60, "x".repeat(700)).unwrap();
        }
        let day = |t: &str| format!("2099-01-02T{t}.000Z");
        writeln!(f, r#"{{"type":"user","origin":{{"kind":"human"}},"cwd":"d:\\Du An","timestamp":"{}","message":{{"content":"làm"}}}}"#, day("08:00:00")).unwrap();
        writeln!(f, "{{hỏng").unwrap();
        writeln!(f, r#"{{"type":"assistant","timestamp":"{}","message":{{"id":"msg_1","stop_reason":"end_turn","content":[{{"type":"text","text":"a"}}]}}}}"#, day("08:10:00")).unwrap();
        writeln!(f, r#"{{"type":"assistant","timestamp":"{}","message":{{"id":"msg_1","stop_reason":"end_turn","content":[{{"type":"text","text":"b"}}]}}}}"#, day("08:10:00")).unwrap();
        writeln!(f, r#"{{"type":"user","origin":{{"kind":"human"}},"cwd":"d:\\Du An","timestamp":"{}","message":{{"content":"nữa"}}}}"#, day("09:00:00")).unwrap();
        writeln!(f, r#"{{"type":"assistant","timestamp":"{}","message":{{"id":"msg_2","stop_reason":"end_turn","content":[{{"type":"text","text":"c"}}]}}}}"#, day("09:05:00")).unwrap();
        let mid = parse_iso("2099-01-02T00:00:00.000Z").unwrap();
        // File vừa ghi có giờ sửa là bây giờ, nên đọc thẳng Day.
        let mut d = Day::default();
        d.poll(&path, mid);
        assert_eq!(d.work_ms, 15 * 60_000);
        let jobs: Vec<_> = d.jobs.iter().map(|j| (j.ask.as_str(), j.project.as_str(), j.ms)).collect();
        assert_eq!(jobs, [("làm", "Du An", 10 * 60_000), ("nữa", "Du An", 5 * 60_000)]);
        d.poll(&path, mid);
        assert_eq!(d.jobs.len(), 2);
        fs::remove_dir_all(root).unwrap();
    }
}
