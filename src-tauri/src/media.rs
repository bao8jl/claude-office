//! Ảnh, video, âm thanh cho trang trò chuyện. Địa chỉ chỉ mang phiên + vị trí dòng + thứ tự, không mang đường dẫn:
//! nhờ vậy chỉ thứ thật sự được nhắc trong nhật ký của phiên đó mới xem được.
use crate::mask::mask;
use regex::Regex;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Component, Path, PathBuf, Prefix};
use std::sync::LazyLock;
use std::time::Duration;
use tauri::http::{Response, StatusCode};

const CHUNK: u64 = 4 << 20; // mỗi lần tua trả tối đa chừng này
const WHOLE: u64 = 64 << 20;
pub const ATTACH_MAX: usize = 64 << 20;
const KEEP: Duration = Duration::from_secs(30 * 86_400);

pub enum Source {
    /// Ảnh nằm ngay trong dòng nhật ký, `at` là đường tới chữ base64.
    Inline { mime: &'static str, at: String },
    File(PathBuf),
}

pub fn kind(p: &Path) -> Option<(&'static str, &'static str)> {
    Some(match p.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "png" => ("image", "image/png"),
        "jpg" | "jpeg" => ("image", "image/jpeg"),
        "gif" => ("image", "image/gif"),
        "webp" => ("image", "image/webp"),
        "bmp" => ("image", "image/bmp"),
        "avif" => ("image", "image/avif"),
        "ico" => ("image", "image/x-icon"),
        "svg" => ("image", "image/svg+xml"),
        "mp4" | "m4v" | "mov" => ("video", "video/mp4"),
        "webm" | "mkv" => ("video", "video/webm"),
        "mp3" => ("audio", "audio/mpeg"),
        "wav" => ("audio", "audio/wav"),
        "ogg" | "oga" | "opus" => ("audio", "audio/ogg"),
        "m4a" | "aac" => ("audio", "audio/mp4"),
        "flac" => ("audio", "audio/flac"),
        _ => return None,
    })
}
pub fn picture(mime: &str) -> Option<&'static str> {
    ["image/png", "image/jpeg", "image/gif", "image/webp"].into_iter().find(|m| *m == mime)
}

/// File có thật trên ổ đĩa của máy, đúng loại, không đi vòng qua "..", ổ mạng hay liên kết.
pub fn allowed(p: &Path) -> bool {
    let mut c = p.components();
    kind(p).is_some()
        && matches!(c.next(), Some(Component::Prefix(x)) if matches!(x.kind(), Prefix::Disk(_)))
        && c.next() == Some(Component::RootDir)
        && c.all(|c| matches!(c, Component::Normal(n) if !n.to_string_lossy().contains(':')))
        && p.is_file()
        && !p.ancestors().any(Path::is_symlink)
}

/// Các đường dẫn hình, video, âm thanh được nhắc trong một đoạn chữ; đường dẫn ngắn thì tính từ thư mục của phiên.
pub fn mentioned(text: &str, cwd: &str) -> Vec<PathBuf> {
    static PATHS: LazyLock<Regex> = LazyLock::new(|| {
        const EXT: &str = r"\.(?i:png|jpe?g|gif|webp|bmp|avif|ico|svg|mp4|m4v|mov|webm|mkv|mp3|wav|ogg|oga|opus|m4a|aac|flac)\b";
        Regex::new(&format!(r#"\b(?<win>[A-Za-z]:[\\/][^\r\n\t"'`<>|*?:]*?{EXT})|(?:^|[\s"'`(=])/(?<drive>[a-z])(?<unix>/[^\s"'`<>|*?:]*?{EXT})|(?<near>\w[\w\-./\\]*?{EXT})"#)).unwrap()
    });
    static TWICE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[\\/]+").unwrap());
    let tidy = |s: &str| TWICE.replace_all(&if s.contains('%') { unescape(s) } else { s.to_string() }, "\\").into_owned();
    PATHS.captures_iter(text).filter_map(|c| {
        if let Some(w) = c.name("win") {
            return Some(PathBuf::from(tidy(w.as_str())));
        }
        if let (Some(d), Some(u)) = (c.name("drive"), c.name("unix")) {
            return Some(PathBuf::from(format!("{}:{}", d.as_str(), tidy(u.as_str()))));
        }
        (!cwd.is_empty()).then(|| Path::new(cwd).join(tidy(&c["near"])))
    }).collect()
}
/// "%20" thành dấu cách; chuỗi hỏng thì giữ nguyên.
pub fn unescape(s: &str) -> String {
    let (b, mut out, mut i) = (s.as_bytes(), Vec::new(), 0);
    while i < b.len() {
        let hex = (b[i] == b'%').then(|| s.get(i + 1..i + 3)).flatten().filter(|h| h.bytes().all(|c| c.is_ascii_hexdigit()));
        out.push(hex.map_or(b[i], |h| u8::from_str_radix(h, 16).unwrap()));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8(out).unwrap_or_else(|_| s.to_string())
}
pub fn base64(s: &str) -> Option<Vec<u8>> {
    let (mut out, mut acc, mut bits) = (Vec::with_capacity(s.len() / 4 * 3), 0u32, 0);
    for c in s.trim_end_matches('=').bytes() {
        let v = match c { b'A'..=b'Z' => c - b'A', b'a'..=b'z' => c - b'a' + 26, b'0'..=b'9' => c - b'0' + 52, b'+' => 62, b'/' => 63, _ => return None };
        (acc, bits) = (acc << 6 | v as u32, bits + 6);
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
        }
    }
    Some(out)
}

/// "bytes=a-b" thành đoạn [a, b] thật sự trả; Err là đòi quá cuối file.
fn range(h: &str, len: u64) -> Option<Result<(u64, u64), ()>> {
    let (a, b) = h.strip_prefix("bytes=")?.split_once('-')?;
    let (from, to) = match (a.trim().parse::<u64>().ok(), b.trim().parse::<u64>().ok()) {
        (Some(a), b) => (a, b.unwrap_or(u64::MAX)),
        (None, Some(n)) if a.trim().is_empty() => (len.saturating_sub(n), if n == 0 { 0 } else { u64::MAX }),
        _ => return None,
    };
    let to = to.min(len.saturating_sub(1)).min(from.saturating_add(CHUNK - 1));
    Some(if from >= len || to < from { Err(()) } else { Ok((from, to)) })
}

pub fn fail(code: StatusCode) -> Response<Vec<u8>> {
    let mut r = Response::new(Vec::new());
    *r.status_mut() = code;
    r
}
/// `path` là "/<phiên>/<vị trí dòng>/<thứ tự>"; `log_of` chỉ biết những phiên mà trang trò chuyện đã mở.
pub fn serve(path: &str, wants: Option<&str>, log_of: impl Fn(&str) -> Option<PathBuf>) -> Response<Vec<u8>> {
    let find = || {
        let mut p = path.trim_start_matches('/').split('/');
        let (id, at, n) = (p.next()?, p.next()?.parse().ok()?, p.next()?.parse().ok()?);
        crate::chat::source(&log_of(id)?, at, n)
    };
    let reply = Response::builder()
        .header("Cache-Control", "no-store")
        .header("X-Content-Type-Options", "nosniff")
        // SVG mở thẳng cũng không chạy được mã, không tải được gì.
        .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    let p = match find() {
        None => return fail(StatusCode::NOT_FOUND),
        Some((Source::Inline { mime, .. }, bytes)) => return reply.header("Content-Type", mime).body(bytes).unwrap(),
        Some((Source::File(p), _)) => p,
    };
    let Some((_, mime)) = kind(&p).filter(|_| allowed(&p)) else { return fail(StatusCode::NOT_FOUND) };
    let reply = reply.header("Content-Type", mime).header("Accept-Ranges", "bytes");
    let read = |from: u64, n: u64| {
        let mut f = File::open(&p)?;
        f.seek(SeekFrom::Start(from))?;
        let mut b = Vec::with_capacity(n as usize);
        f.take(n).read_to_end(&mut b).map(|_| b)
    };
    let Ok(len) = fs::metadata(&p).map(|m| m.len()) else { return fail(StatusCode::NOT_FOUND) };
    let done = match wants.and_then(|h| range(h, len)) {
        Some(Err(())) => return reply.status(416).header("Content-Range", format!("bytes */{len}")).body(Vec::new()).unwrap(),
        Some(Ok((a, b))) => read(a, b - a + 1).map(|d| reply.status(206).header("Content-Range", format!("bytes {a}-{b}/{len}")).body(d).unwrap()),
        None if len > WHOLE => return fail(StatusCode::PAYLOAD_TOO_LARGE),
        None => read(0, len).map(|d| reply.body(d).unwrap()),
    };
    done.unwrap_or_else(|_| fail(StatusCode::NOT_FOUND))
}

/// Cất file sếp dán hay kéo vào; tên giữ gần như cũ, trùng thì thêm số.
pub fn attach(dir: &Path, name: &str, bytes: &[u8]) -> Result<String, String> {
    match bytes.len() {
        0 => return Err("File này trống".into()),
        n if n > ATTACH_MAX => return Err("File nặng quá 64 MB, sếp gửi đường dẫn của nó thay cho file nhé".into()),
        _ => {}
    }
    let bad = |e: std::io::Error| format!("Không cất được file: {e}");
    fs::create_dir_all(dir).map_err(bad)?;
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let old = e.metadata().ok().filter(|m| m.is_file()).and_then(|m| m.modified().ok()?.elapsed().ok()).is_some_and(|a| a > KEEP);
        if old {
            let _ = fs::remove_file(e.path());
        }
    }
    let name = name.rsplit(['/', '\\']).next().unwrap_or("");
    let clean = |s: &str, n: usize| s.chars().map(|c| if c.is_alphanumeric() { c } else { '-' }).take(n).collect::<String>().trim_matches('-').to_string();
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, ""));
    let (mut stem, ext) = (clean(stem, 24), clean(ext, 8).to_lowercase());
    // Tên dành riêng của Windows (con, nul...) và tên trông như khóa thì đặt tên khác.
    let device = matches!(stem.to_lowercase().as_str(), "con" | "prn" | "aux" | "nul") || stem.len() == 4 && ["com", "lpt"].iter().any(|d| stem.to_lowercase().starts_with(d));
    if stem.is_empty() || device || mask(&stem) != stem {
        stem = "tep".into();
    }
    let dot = if ext.is_empty() { "" } else { "." };
    for i in 1.. {
        let n = if i == 1 { String::new() } else { format!("-{i}") };
        let path = dir.join(format!("{stem}{n}{dot}{ext}"));
        match File::create_new(&path) {
            Ok(mut f) => {
                f.write_all(bytes).inspect_err(|_| { let _ = fs::remove_file(&path); }).map_err(bad)?;
                return Ok(path.to_string_lossy().into_owned());
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(e) => return Err(bad(e)),
        }
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranges() {
        assert_eq!(range("bytes=0-", 10), Some(Ok((0, 9))));
        assert_eq!(range("bytes=2-4", 10), Some(Ok((2, 4))));
        assert_eq!(range("bytes=-3", 10), Some(Ok((7, 9))));
        assert_eq!(range("bytes=5-", CHUNK * 3), Some(Ok((5, CHUNK + 4))));
        assert_eq!(range("bytes=10-", 10), Some(Err(())));
        assert_eq!(range("bytes=4-2", 10), Some(Err(())));
        assert_eq!(range("bytes=-0", 10), Some(Err(())));
        assert_eq!(range("bytes=0-", 0), Some(Err(())));
        assert_eq!(range("byte=x", 10), None);
    }
    #[test]
    fn decodes() {
        assert_eq!(base64("Y2jDoG8=").unwrap(), "chào".as_bytes());
        assert_eq!(base64("a\"b"), None);
        assert_eq!(unescape("a%20b%zz%C3%A0"), "a b%zzà");
    }
    #[test]
    fn finds_paths() {
        let m = |t: &str| mentioned(t, "D:\\du an").iter().map(|p| p.to_string_lossy().into_owned()).collect::<Vec<_>>();
        assert_eq!(m("Xem D:\\roblox studio\\a b.png và (C:/x/y.MP4)."), ["D:\\roblox studio\\a b.png", "C:\\x\\y.MP4"]);
        assert_eq!(m("node shot.mjs /d/Luau/z.webm shots/sep-8.png"), ["d:\\Luau\\z.webm", "D:\\du an\\shots\\sep-8.png"]);
        assert_eq!(m("[ảnh](file:///d:/a%20b/ảnh.jpg)"), ["d:\\a b\\ảnh.jpg"]);
        assert_eq!(m("{\"p\": \"D:\\\\a\\\\b.wav\"}"), ["D:\\a\\b.wav"]);
        assert!(m("không có gì.txt D:\\a.exe").is_empty());
    }
    #[test]
    fn guards_paths() {
        let d = std::env::temp_dir().join(format!("claude-office-media-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(d.join("that")).unwrap();
        fs::create_dir_all(d.join("ngoai")).unwrap();
        for f in ["that/a.png", "that/a.txt", "ngoai/b.png"] {
            fs::write(d.join(f), "x").unwrap();
        }
        assert!(allowed(&d.join("that\\a.png")));
        assert!(!allowed(&d.join("that\\a.txt")));
        assert!(!allowed(&d.join("that\\khong-co.png")));
        assert!(!allowed(&d.join("that\\..\\ngoai\\b.png")));
        assert!(!allowed(&d.join("that\\a.txt:b.png")));
        assert!(!allowed(Path::new("a.png")));
        assert!(!allowed(Path::new("\\a.png")));
        let unc = format!("\\\\localhost\\{}", d.join("that\\a.png").to_string_lossy().replacen(':', "$", 1));
        assert!(!allowed(Path::new(&unc)));
        assert!(!allowed(Path::new(&format!("\\\\?\\{}", d.join("that\\a.png").display()))));
        // Liên kết thư mục trỏ ra ngoài.
        let made = std::process::Command::new("cmd").args(["/c", "mklink", "/J"]).arg(d.join("that\\noi")).arg(d.join("ngoai")).output().unwrap();
        assert!(made.status.success() && d.join("that\\noi\\b.png").is_file());
        assert!(!allowed(&d.join("that\\noi\\b.png")));
        fs::remove_dir(d.join("that\\noi")).unwrap();
        fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn keeps_attachments() {
        let d = std::env::temp_dir().join(format!("claude-office-kem-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        let put = |n: &str| attach(&d, n, b"x").map(|p| Path::new(&p).file_name().unwrap().to_string_lossy().into_owned());
        assert_eq!(put("Ảnh màn hình.PNG").unwrap(), "Ảnh-màn-hình.png");
        assert_eq!(put("..\\..\\ảnh?.png").unwrap(), "ảnh.png");
        assert_eq!(put("C:/x/ảnh.png").unwrap(), "ảnh-2.png");
        assert_eq!((put("nul.png").unwrap().as_str(), put("").unwrap().as_str()), ("tep.png", "tep"));
        assert!(attach(&d, "a", b"").is_err());
        let old = File::options().write(true).open(d.join("tep")).unwrap();
        old.set_modified(std::time::SystemTime::now() - KEEP * 2).unwrap();
        drop(old);
        put("b").unwrap();
        assert!(!d.join("tep").exists() && d.join("tep.png").exists());
        fs::remove_dir_all(&d).unwrap();
    }
}
