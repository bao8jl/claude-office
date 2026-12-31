# Claude Office

A cozy low-poly 3D office for Windows where every Claude Code session on your PC is an employee. See at a glance who is working, who is done and who is waiting for you, then answer from the same window.

[Tiếng Việt](README.vi.md) · [Download](https://github.com/bao8jl/claude-office/releases/latest) · [Add another app (Codex, Antigravity…)](docs/ADD_AN_APP.md)

![Chatting with a session](docs/day.png)
![The office at night](docs/night.png)

*Both pictures show demo mode.*

## What it does

- Each session sits at a desk and acts out what it is really doing: thinking, reading, writing, running commands, waiting for you. Subagents are interns next to it.
- Full chat per session: Markdown, tool calls, diffs, pictures, video, audio. Send messages and files, stop a running turn (RSCode, VS Code), pick the model and effort.
- Tells you when a session needs you or has finished.
- English and Vietnamese, day and night, music, graphics options for slower PCs, mini window, full screen (F11), demo mode.

| Session runs in | See it | Message it | Model and effort |
| --- | --- | --- | --- |
| Claude Code CLI | yes | yes | yes |
| VS Code extension | yes | yes | yes (*) |
| RSCode (a VS Code based editor) | yes | yes | yes (*) |
| Claude Desktop, Code tab | yes | yes | yes |
| Claude Desktop, normal chats | no, they live on the server | no | no |

(*) The extension also saves your choice as the default for new sessions.

## Install

1. Get `Claude-Office.exe` from [Releases](https://github.com/bao8jl/claude-office/releases/latest) and run it. No installer.
2. Windows 10 or 11 with WebView2 (already part of Windows 11).
3. The file is not signed, so SmartScreen may warn you. You can check its SHA-256 on the release page or build it yourself.

Closing the window hides it in the tray. Use **Quit** in the tray menu to stop it.

## Privacy

- Reads the session logs in `~/.claude` on your PC. It opens no network port and sends nothing anywhere itself; your messages go through the app the session runs in.
- Never reads your login files, and hides text that looks like a key or password. That filter works by pattern and can miss some.
- Never answers permission prompts or questions for you.

## Build

Needs Node.js 24+, Rust (MSVC) and the Visual Studio C++ build tools.

```sh
npm ci
npm run app          # run while developing
npm run app:build    # src-tauri/target/release/claude-office.exe
npm test
cd src-tauri && cargo test --release
```

To work on the scene only: `npm run dev`, then open `http://localhost:5199/?xemthu=5` (5 demo people).

| Folder | What is in it |
| --- | --- |
| `src-tauri/src` | Rust: reads logs, sends messages, tray, notifications |
| `src/sim` | who walks where and does what, no graphics |
| `src/scene` | Three.js: people, room, street |
| `src/ui.ts`, `src/chat.ts` | panels and chat |
| `src/en.json`, `src/i18n.ts` | English text, keyed by the Vietnamese sentence |

## Contributing

Issues and pull requests are welcome. Code comments and source strings are in Vietnamese; English comments are fine. A new sentence on screen needs its English version in `src/en.json` (a test checks this). Run the tests before you open a pull request, and never put real logs in one: they can hold private data.

## License

Code and models: [MIT](LICENSE). Sounds, fonts and music: see [NGUON.md](NGUON.md).

Unofficial project, not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.
