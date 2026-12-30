//! Tình hình thư mục dự án: chỉ hỏi Git, không đổi gì trong kho.
use crate::mask::mask;
use crate::steps::cut;
use serde::Serialize;
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

pub const NO_WINDOW: u32 = 0x0800_0000;

#[derive(Serialize, Debug, PartialEq)]
pub struct Change {
    path: String,
    added: u32,
    removed: u32,
    /// Chưa từng lưu vào Git; cả thư mục mới thì chỉ có một dòng.
    fresh: bool,
}
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Git {
    branch: String,
    files: Vec<Change>,
    /// Số lần lưu chưa gửi lên kho trên mạng.
    ahead: u32,
    last_commit: String,
    last_at: i64,
}
#[derive(Serialize, Debug)]
pub struct Project {
    folder: String,
    git: Option<Git>,
}

fn git(cwd: &Path, args: &[&str]) -> Option<String> {
    let mut c = Command::new("git");
    // Không giành khoá với Git mà phiên Claude đang chạy, không chạy chương trình theo dõi của kho.
    c.args(["--no-optional-locks", "-c", "core.quotepath=false", "-c", "core.fsmonitor=false"]).args(args);
    let mut child = c.current_dir(cwd).creation_flags(NO_WINDOW).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;
    let mut out = child.stdout.take()?;
    let read = std::thread::spawn(move || {
        let mut b = Vec::new();
        let _ = out.by_ref().take(4 << 20).read_to_end(&mut b);
        b
    });
    let end = Instant::now() + Duration::from_secs(8);
    let done = loop {
        match child.try_wait() {
            Ok(Some(s)) => break s.success(),
            Ok(None) if Instant::now() < end => std::thread::sleep(Duration::from_millis(15)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                break false;
            }
        }
    };
    let b = read.join().ok()?;
    done.then(|| String::from_utf8_lossy(&b).into_owned())
}

pub fn look(cwd: &str) -> Project {
    let at = Path::new(cwd);
    let git = || {
        let status = git(at, &["status", "--porcelain=v2", "--branch", "-z", "--", "."])?;
        let (mut branch, mut ahead) = (String::new(), 0);
        let mut files: Vec<Change> = Vec::new();
        let mut parts = status.split('\0');
        while let Some(l) = parts.next() {
            let path = match l.as_bytes().first() {
                Some(b'#') => {
                    if let Some(b) = l.strip_prefix("# branch.head ") {
                        branch = cut(&mask(b), 60);
                    } else if let Some(n) = l.strip_prefix("# branch.ab +") {
                        ahead = n.split(' ').next().and_then(|n| n.parse().ok()).unwrap_or(0);
                    }
                    continue;
                }
                Some(b'?') => l.get(2..),
                Some(b'1') => l.splitn(9, ' ').nth(8),
                Some(b'u') => l.splitn(11, ' ').nth(10),
                Some(b'2') => {
                    parts.next(); // tên cũ của file bị đổi tên
                    l.splitn(10, ' ').nth(9)
                }
                _ => None,
            };
            if let Some(p) = path {
                files.push(Change { path: p.trim_end_matches('/').to_string(), added: 0, removed: 0, fresh: l.starts_with('?') });
            }
        }
        for l in git(at, &["diff", "--numstat", "-z", "HEAD"]).unwrap_or_default().split('\0') {
            let mut c = l.splitn(3, '\t');
            let (Some(a), Some(r), Some(p)) = (c.next(), c.next(), c.next()) else { continue };
            if let Some(f) = files.iter_mut().find(|f| f.path == p) {
                (f.added, f.removed) = (a.parse().unwrap_or(0), r.parse().unwrap_or(0));
            }
        }
        // Đường dẫn trong Git tính từ gốc kho, không phải từ thư mục phiên.
        let root = git(at, &["rev-parse", "--show-toplevel"])?.trim().replace('/', "\\");
        for f in &mut files {
            f.path = format!("{root}\\{}", f.path.replace('/', "\\"));
        }
        files.retain(|f| mask(&f.path) == f.path);
        files.truncate(200);
        let last = git(at, &["log", "-1", "--format=%ct%x09%s"]).unwrap_or_default();
        let (when, what) = last.trim().split_once('\t').unwrap_or(("0", ""));
        Some(Git { branch, files, ahead, last_commit: cut(&mask(what), 120), last_at: when.parse::<i64>().unwrap_or(0) * 1000 })
    };
    Project { folder: cwd.to_string(), git: if at.is_dir() { git() } else { None } }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_a_repo() {
        let d = std::env::temp_dir().join(format!("claude-office-git-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        assert!(look(d.to_str().unwrap()).git.is_none());
        let run = |a: &[&str]| assert!(git(&d, a).is_some(), "{a:?}");
        run(&["init", "-b", "chinh"]);
        std::fs::write(d.join("a.txt"), "một\n").unwrap();
        run(&["add", "."]);
        run(&["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-m", "Lưu đầu"]);
        std::fs::write(d.join("a.txt"), "hai\nba\n").unwrap();
        std::fs::write(d.join("tiếng việt.txt"), "x").unwrap();
        std::fs::create_dir(d.join("mới")).unwrap();
        std::fs::write(d.join("mới/b.txt"), "x").unwrap();
        let g = look(d.to_str().unwrap()).git.unwrap();
        assert_eq!((g.branch.as_str(), g.last_commit.as_str(), g.files.len()), ("chinh", "Lưu đầu", 3));
        assert_eq!((g.files[0].added, g.files[0].removed), (2, 1));
        assert!(g.files.iter().all(|f| Path::new(&f.path).exists() && !f.path.ends_with('\\') && f.fresh != f.path.ends_with("a.txt")), "{:?}", g.files);
        std::fs::remove_dir_all(&d).unwrap();
    }
}
