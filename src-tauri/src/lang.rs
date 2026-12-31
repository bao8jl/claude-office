//! Tiếng Anh cho khay hệ thống và thông báo Windows: chung bảng en.json và cách ghép với trang (src/i18n.ts). Mọi câu khác gửi nguyên tiếng Việt, trang tự dịch.
use regex::Regex;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::LazyLock;

static ENGLISH: AtomicBool = AtomicBool::new(false);
struct Table {
    whole: HashMap<String, String>,
    /// Câu có chỗ điền giá trị, khuôn cụ thể nhất đứng trước.
    forms: Vec<(Regex, String)>,
}
static TABLE: LazyLock<Table> = LazyLock::new(|| {
    let whole: HashMap<String, String> = serde_json::from_str(include_str!("../../src/en.json")).unwrap();
    let mut list: Vec<_> = whole.iter().filter(|(k, _)| k.contains('{') && k.chars().count() > 11).collect();
    list.sort_by_key(|(k, _)| std::cmp::Reverse(k.chars().count()));
    let slot = Regex::new(r"\\\{\d\\\}").unwrap();
    let forms = list.into_iter().map(|(k, v)| (Regex::new(&format!("(?s)^{}$", slot.replace_all(&regex::escape(k), "(.*?)"))).unwrap(), v.clone())).collect();
    Table { whole, forms }
});

/// Đổi theo cài đặt; trả về true khi vừa đổi thật.
pub fn set(settings: &serde_json::Value) -> bool {
    let on = settings["lang"] == "en";
    ENGLISH.swap(on, Relaxed) != on
}
pub fn say(s: &str) -> String {
    if ENGLISH.load(Relaxed) { english(s) } else { s.to_string() }
}
fn english(s: &str) -> String {
    static SLOT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\{(\d)(?:\|([^|}]*)\|([^}]*))?\}").unwrap());
    let fill = |v: &str, got: &[&str]| SLOT.replace_all(v, |c: &regex::Captures| {
        let x = got.get(c[1].parse::<usize>().unwrap_or(0)).copied().unwrap_or("");
        c.get(2).map_or(x, |one| if x == "1" { one.as_str() } else { c.get(3).unwrap().as_str() }).to_string()
    }).into_owned();
    if let Some(v) = TABLE.whole.get(s) {
        return v.clone();
    }
    if let Some(what) = s.strip_prefix("Xin phép ") {
        let what = english(&format!("Đang {what}"));
        let mut c = what.chars();
        let low = c.next().map(|a| a.to_lowercase().collect::<String>()).unwrap_or_default() + c.as_str();
        return fill(&TABLE.whole["Xin phép {0}"], &[&low]);
    }
    TABLE.forms.iter().find_map(|(form, v)| {
        let got: Vec<&str> = form.captures(s)?.iter().skip(1).map(|m| m.map_or("", |m| m.as_str())).collect();
        // Tên nơi chạy phiên thì dịch, còn lại là chữ của sếp hay của Claude.
        let got: Vec<&str> = got.into_iter().map(|x| if matches!(x, "cửa sổ dòng lệnh" | "nơi đang chạy phiên") { TABLE.whole[x].as_str() } else { x }).collect();
        Some(fill(v, &got))
    }).unwrap_or_else(|| s.to_string())
}

#[cfg(test)]
mod tests {
    use super::english;
    #[test]
    fn same_words_as_the_page() {
        for (vi, en) in [
            ("Mở văn phòng", "Open the office"),
            ("Mở trong cửa sổ dòng lệnh", "Open in the terminal"),
            ("Mở trong RSCode", "Open in RSCode"),
            ("Xin phép sửa file a.ts", "Needs your OK: editing a.ts"),
            ("Hỏi sếp: Thoát\nhay ở?", "Asking you: Thoát\nhay ở?"),
            ("Đang chờ 1 thực tập sinh làm xong", "Waiting for 1 intern to finish"),
            ("Lời của Claude", "Lời của Claude"),
        ] {
            assert_eq!(english(vi), en);
        }
    }
}
