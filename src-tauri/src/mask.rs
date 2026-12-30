//! Che chuỗi giống khóa, mật khẩu, webhook trước khi chữ rời phần đọc dữ liệu.
use regex::Regex;
use std::sync::LazyLock;

static RULES: LazyLock<Vec<(Regex, &str)>> = LazyLock::new(|| {
    [
        (r"(?s)-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(-----END [A-Z ]*PRIVATE KEY-----|$)", "•••"),
        (r"(?i)https?://[^\s\x22'<>]*(webhook|hooks\.)[^\s\x22'<>]*", "[webhook đã che]"),
        (r"(?i)(://[^/\s:@]+:)[^@\s/]+@", "${1}•••@"),
        (r"_\|WARNING[^\s\x22']*", "•••"),
        (r"\b(sk|pk|rk)[-_][A-Za-z0-9_\-]{12,}", "•••"),
        (r"\b(gh[pousr]_|github_pat_|glpat-|xox[a-z]-|npm_|AIza|AKIA|ASIA|hf_)[A-Za-z0-9_\-]{8,}", "•••"),
        (r"\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]+(\.[A-Za-z0-9_\-]*)?", "•••"),
        (r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=\-]{8,}", "$1 •••"),
        (r"(?i)([\w\-]*(password|passwd|pwd|mật khẩu|secret|token|api[_\-]?key|access[_\-]?key|private[_\-]?key|credential|cookie)[\w\-]*[\x22']?\s*(?:[:=]|là)\s*[\x22']?)[^\s\x22',;}]{3,}", "${1}•••"),
        (r"(?i)(--?(?:password|token|secret|api-key)\s+)[^\s\x22']+", "${1}•••"),
    ]
    .into_iter()
    .map(|(r, s)| (Regex::new(r).unwrap(), s))
    .collect()
});
static LONG: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[A-Za-z0-9_\-+=]{32,}").unwrap());

pub fn mask(text: &str) -> String {
    let mut out = text.to_string();
    for (rule, with) in RULES.iter() {
        out = rule.replace_all(&out, *with).into_owned();
    }
    // Chuỗi dài lẫn chữ và số thường là khóa; tên hàm hay tên file dài thì không có nhiều số.
    LONG.replace_all(&out, |c: &regex::Captures| {
        let s = &c[0];
        let digits = s.bytes().filter(u8::is_ascii_digit).count();
        if digits >= 4 { "•••".to_string() } else { s.to_string() }
    })
    .into_owned()
}

#[cfg(test)]
mod tests {
    use super::mask;
    #[test]
    fn hides_secrets_keeps_words() {
        for secret in [
            "sk-ant-api03-abcdefGHIJKL12345678",
            "ghp_abcdefghijklmnop1234",
            "https://discord.com/api/webhooks/123456/abcDEF",
            "password=hunter22",
            "\"api_key\": \"abc123xyz\"",
            "Authorization: Bearer abcdef123456",
            "https://bao:matkhau@host/x",
            "a3f5c9d1e7b24680a3f5c9d1e7b24680a3f5",
            "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIx.abc",
            "mật khẩu là hunter22",
        ] {
            let m = mask(secret);
            assert!(m.contains('•') || m.contains("đã che"), "{secret} -> {m}");
            for part in ["hunter22", "abc123xyz", "matkhau@", "abcDEF", "a3f5c9d1"] {
                assert!(!m.contains(part), "{secret} -> {m}");
            }
        }
        let plain = "Đã sửa file ReplicatedStorage/PlayerAnimations.luau, 12 bài kiểm tra đều qua.";
        assert_eq!(mask(plain), plain);
    }
}
