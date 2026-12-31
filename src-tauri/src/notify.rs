//! Thông báo của Windows khi có người cần sếp hoặc vừa xong việc, để sếp không phải canh màn hình.
use crate::reader::Worker;
use crate::steps::cut;
use std::collections::HashMap;
use std::path::Path;
use windows::core::{Interface, HSTRING};
use windows::Data::Xml::Dom::XmlDocument;
use windows::Foundation::TypedEventHandler;
use windows::UI::Notifications::{NotificationSetting, ToastActivatedEventArgs, ToastNotification, ToastNotificationManager, ToastNotifier};

const WAIT_MS: i64 = 6_000; // sếp đang nhìn RSCode thì đã trả lời trước mốc này
const LONG_MS: i64 = 45_000; // việc ngắn hơn thì khỏi báo xong
const CALM_MS: i64 = 1_500; // rảnh thoáng qua giữa hai bước không phải là xong

struct Seen {
    action: &'static str,
    /// Lúc đổi sang trạng thái này, và đã bận bao lâu trước khi rảnh.
    at: i64,
    busy_from: i64,
    told: bool,
}
#[derive(Default)]
pub struct Watcher {
    seen: HashMap<String, Seen>,
}
pub struct News {
    pub id: String,
    pub wait: bool,
    pub text: String,
}

impl Watcher {
    /// Ai vừa cần được báo; ai hết cần thì trả về mã để gỡ thông báo cũ.
    pub fn check(&mut self, workers: &[Worker], now: i64) -> (Vec<News>, Vec<String>) {
        let (mut news, mut over) = (Vec::new(), Vec::new());
        self.seen.retain(|id, _| {
            let here = workers.iter().any(|w| w.id == *id);
            if !here {
                over.push(id.clone());
            }
            here
        });
        for w in workers {
            let s = self.seen.entry(w.id.clone()).or_insert(Seen { action: w.action, at: now, busy_from: if w.action == "idle" { 0 } else { now }, told: true });
            if s.action != w.action {
                if s.action == "idle" {
                    s.busy_from = now;
                }
                if s.action == "wait" || s.action == "idle" {
                    over.push(w.id.clone());
                }
                s.told = !(w.action == "wait" || (w.action == "idle" && now - s.busy_from >= LONG_MS));
                (s.action, s.at) = (w.action, now);
            }
            let wait = w.action == "wait";
            if !s.told && now - s.at >= if wait { WAIT_MS } else { CALM_MS } {
                s.told = true;
                let text = if wait { &w.sentence } else { &w.reply };
                news.push(News { id: w.id.clone(), wait, text: cut(&text.split_whitespace().collect::<Vec<_>>().join(" ").replace("**", ""), 180) });
            }
        }
        (news, over)
    }
}

fn plain(s: &str) -> String {
    s.chars().filter(|c| !c.is_control()).collect::<String>().replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

pub struct Toasts {
    notifier: ToastNotifier,
    /// Phải giữ lại thì bấm vào mới còn nghe được.
    live: HashMap<String, ToastNotification>,
}
impl Toasts {
    /// Ghi tên và hình của app cho Windows biết (chỉ trong phần của người dùng này).
    pub fn new(id: &str, icon: &Path) -> Option<Toasts> {
        crate::win::set_text(&format!("Software\\Classes\\AppUserModelId\\{id}"), "DisplayName", "Claude Office");
        crate::win::set_text(&format!("Software\\Classes\\AppUserModelId\\{id}"), "IconUri", icon.to_str()?);
        let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(id)).ok()?;
        Some(Toasts { notifier, live: HashMap::new() })
    }
    /// `open` là chữ trên nút mở đúng nơi đang chạy phiên, rỗng là không có nút; `on(bấm nút đó?)` chạy khi sếp bấm vào.
    pub fn show(&mut self, key: &str, title: &str, text: &str, open: &str, on: impl Fn(bool) + Send + 'static) -> windows::core::Result<()> {
        let act = if open.is_empty() { String::new() } else { format!(r#"<actions><action content="{}" arguments="mo"/></actions>"#, plain(open)) };
        let xml = XmlDocument::new()?;
        xml.LoadXml(&HSTRING::from(format!(
            r#"<toast><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual>{act}<audio silent="true"/></toast>"#,
            plain(title),
            plain(text)
        )))?;
        let toast = ToastNotification::CreateToastNotification(&xml)?;
        toast.SetTag(&HSTRING::from(&key[..key.len().min(60)]))?;
        toast.Activated(&TypedEventHandler::new(move |_, args: windows::core::Ref<windows::core::IInspectable>| {
            let said = args.as_ref().and_then(|a| a.cast::<ToastActivatedEventArgs>().ok()).and_then(|a| a.Arguments().ok()).unwrap_or_default();
            on(said == "mo");
            Ok(())
        }))?;
        self.notifier.Show(&toast)?;
        self.live.insert(key.to_string(), toast);
        Ok(())
    }
    /// Sếp có đang cho Windows hiện thông báo không.
    pub fn allowed(&self) -> bool {
        self.notifier.Setting().is_ok_and(|s| s == NotificationSetting::Enabled)
    }
    pub fn hide(&mut self, key: &str) {
        if let Some(t) = self.live.remove(key) {
            let _ = self.notifier.Hide(&t);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// Hiện một thông báo thật.
    #[test]
    #[ignore]
    fn real() {
        let icon = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap()).join("ClaudeOffice/hinh.png");
        let mut t = Toasts::new("vn.claude-office.thu", &icon).unwrap();
        println!("{:?}", t.notifier.Setting());
        println!("{:?}", t.show("thu", "Mai cần sếp · Thử", "Hỏi sếp: xanh hay đỏ?", "Mở trong RSCode", |b| println!("bấm {b}")));
        std::thread::sleep(std::time::Duration::from_secs(4));
    }
    #[test]
    fn tells_once_and_only_when_it_matters() {
        let mut w = Watcher::default();
        let who = |action: &'static str| vec![Worker { id: "a".into(), action, reply: "Xong **rồi**\nnhé".into(), sentence: "Hỏi sếp: màu gì?".into(), ..Default::default() }];
        let mut at = |action, now| { let (n, o) = w.check(&who(action), now); (n.into_iter().map(|n| (n.wait, n.text)).collect::<Vec<_>>(), o.len()) };
        assert_eq!(at("idle", 0).0, []);
        at("write", 1_000);
        assert_eq!(at("idle", 11_000).0, []);
        assert_eq!(at("idle", 20_000).0, [], "việc ngắn thì khỏi báo");
        at("write", 30_000);
        at("idle", 90_000);
        assert_eq!(at("think", 90_500).0, [], "rảnh thoáng qua");
        at("idle", 180_000);
        assert_eq!(at("idle", 182_000).0, [(false, "Xong rồi nhé".to_string())]);
        assert_eq!(at("idle", 190_000).0, []);
        at("wait", 200_000);
        assert_eq!(at("wait", 203_000).0, []);
        assert_eq!(at("wait", 206_500).0, [(true, "Hỏi sếp: màu gì?".to_string())]);
        assert_eq!(at("write", 207_000), (vec![], 1));
    }
}
