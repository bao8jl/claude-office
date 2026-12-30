//! Dịch tên công cụ và đầu vào thành một hành động và một câu tiếng Việt dễ hiểu.
use crate::mask::mask;
use serde_json::Value;

fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

pub fn cut(s: &str, n: usize) -> String {
    if s.chars().count() <= n { s.to_string() } else { s.chars().take(n - 1).collect::<String>() + "…" }
}

fn file(v: &Value) -> String {
    let p = ["file_path", "path", "notebook_path"].iter().map(|k| text(v, k)).find(|s| !s.is_empty()).unwrap_or("");
    let name = p.trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next().unwrap_or("");
    if name.is_empty() { String::new() } else { format!(" {}", cut(&mask(name), 40)) }
}

/// Lệnh chỉ được xếp loại, không bao giờ hiện nguyên văn.
fn command(cmd: &str) -> (&'static str, String) {
    let c = cmd.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| c.contains(w));
    let first = c
        .split(['\n', ';', '&', '|'])
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.starts_with("cd ") && !s.starts_with("export ") && !s.starts_with('#') && !s.starts_with(". "))
        .filter_map(|s| s.split_whitespace().find(|w| !w.contains('=')))
        .next()
        .unwrap_or("")
        .trim_matches(['"', '\'']);
    let first = first.rsplit(['/', '\\']).next().unwrap_or("").trim_end_matches(".exe");
    let (a, s) = if has(&["sed -i", "cat >", "tee ", "set-content", "out-file", "add-content"]) || (c.contains("<<") && c.contains("> ")) {
        ("write", "Đang viết file")
    } else if first == "git" || first == "gh" {
        if has(&["git commit", "git add"]) { ("command", "Đang lưu thay đổi vào Git") }
        else if has(&["git push", "gh pr"]) { ("command", "Đang gửi thay đổi lên kho Git") }
        else { ("read", "Đang xem lịch sử thay đổi") }
    } else if matches!(first, "curl" | "wget" | "invoke-webrequest" | "invoke-restmethod" | "iwr" | "irm") {
        ("web", "Đang tải thứ gì đó trên mạng")
    } else if has(&["npm i ", "npm install", "npm ci", "pip install", "cargo fetch", "winget "]) {
        ("command", "Đang cài thêm đồ nghề")
    } else if matches!(first, "cat" | "head" | "tail" | "ls" | "dir" | "tree" | "stat" | "file" | "type" | "get-content" | "get-childitem") {
        ("read", "Đang xem file")
    } else if matches!(first, "grep" | "rg" | "find" | "awk" | "sed" | "wc" | "diff" | "select-string") {
        ("read", "Đang tìm trong các file")
    } else if has(&["npm test", "cargo test", "pytest", "--test", "unittest", "jest", "vitest", "lint", "check"]) {
        ("command", "Đang chạy kiểm tra")
    } else if has(&["cargo build", "npm run build", "tauri build", "msbuild", "vite build", "tsc"]) {
        ("command", "Đang dựng chương trình")
    } else if matches!(first, "sleep" | "start-sleep" | "wait") {
        ("command", "Đang đợi máy chạy xong")
    } else if matches!(first, "python" | "python3" | "py" | "node" | "deno" | "bun") {
        ("command", "Đang chạy một đoạn mã")
    } else {
        ("command", "Đang chạy lệnh trên máy")
    };
    (a, s.to_string())
}

pub fn describe(tool: &str, input: &Value) -> (&'static str, String) {
    match tool {
        "Read" | "NotebookRead" => ("read", format!("Đang đọc file{}", file(input))),
        "Grep" | "Glob" | "LS" => ("read", "Đang tìm trong các file".into()),
        "Edit" | "MultiEdit" | "NotebookEdit" => ("write", format!("Đang sửa file{}", file(input))),
        "Write" => ("write", format!("Đang viết file{}", file(input))),
        "Bash" | "PowerShell" => command(text(input, "command")),
        "BashOutput" | "TaskOutput" | "Monitor" => ("command", "Đang theo dõi máy chạy".into()),
        "KillShell" | "TaskStop" => ("command", "Đang dừng một việc chạy nền".into()),
        "WebSearch" => ("web", format!("Đang tìm trên mạng: {}", cut(&mask(text(input, "query")), 60))),
        "WebFetch" => {
            let host = text(input, "url").split("://").nth(1).unwrap_or("").split('/').next().unwrap_or("");
            ("web", format!("Đang đọc trang {}", cut(&mask(host.rsplit('@').next().unwrap_or("")), 50)))
        }
        "Agent" | "Task" => ("delegate", "Đang giao việc cho thực tập sinh".into()),
        "SendMessage" => ("delegate", "Đang nhắn thực tập sinh".into()),
        "Workflow" => ("delegate", "Đang điều phối cả nhóm thực tập sinh".into()),
        "AskUserQuestion" => ("wait", "Đang chờ sếp trả lời câu hỏi".into()),
        "ExitPlanMode" => ("wait", "Đang chờ sếp duyệt kế hoạch".into()),
        "TodoWrite" | "TaskCreate" | "TaskUpdate" | "EnterPlanMode" => ("think", "Đang lên danh sách việc".into()),
        "Skill" => ("read", "Đang đọc sổ tay hướng dẫn".into()),
        "ToolSearch" => ("read", "Đang lục hộp dụng cụ".into()),
        t if t.starts_with("mcp__") => {
            let mut parts = t.splitn(3, "__").skip(1);
            let server = parts.next().unwrap_or("").replace(['_', '-'], " ").trim().to_string();
            let what = parts.next().unwrap_or("").to_lowercase();
            if what.contains("screenshot") || what.contains("capture") {
                ("read", format!("Đang chụp màn hình ({})", cut(&server, 30)))
            } else if t.contains("browser") || what.contains("http") {
                ("web", "Đang dùng trình duyệt".into())
            } else {
                ("command", format!("Đang dùng công cụ {}", cut(&server, 30)))
            }
        }
        t => ("command", format!("Đang dùng công cụ {}", cut(&mask(t), 30))),
    }
}

#[cfg(test)]
mod tests {
    use super::describe;
    use serde_json::json;
    #[test]
    fn plain_words_never_raw_commands() {
        let d = |t: &str, v| describe(t, &v);
        assert_eq!(d("Edit", json!({"file_path":"d:\\Luau\\x\\menu.luau"})), ("write", "Đang sửa file menu.luau".into()));
        assert_eq!(d("Bash", json!({"command":"cd /d/x && grep -n foo bar.txt | head"})).0, "read");
        assert_eq!(d("Bash", json!({"command":"cat > a.txt <<'E'\nx\nE"})).0, "write");
        assert_eq!(d("Bash", json!({"command":"git commit -m x"})).1, "Đang lưu thay đổi vào Git");
        assert_eq!(d("AskUserQuestion", json!({})).0, "wait");
        for v in [json!(null), json!({"command": 5}), json!([1])] {
            assert_eq!(d("Bash", v).0, "command");
        }
        let s = d("Bash", json!({"command":"mytool --token abc123secret"})).1;
        assert!(!s.contains("mytool") && !s.contains("abc123"));
        assert_eq!(d("CôngCụMới", json!({})).0, "command");
    }
}
