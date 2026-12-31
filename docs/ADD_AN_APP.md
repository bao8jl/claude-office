# Adding another app (Codex, Antigravity…)

The 3D office and the panels only know a list of `Worker`s. They do not care where a session comes from. So a new app is mostly one new reader in Rust. Do the steps in this order: after step 2 the new sessions already sit in the office, view only.

Nothing below has been built for Codex or Antigravity yet. The steps come from how the current code is wired.

## 1. Read the sessions

Create `src-tauri/src/<app>.rs` with a `scan()` that returns `Vec<reader::Worker>`. Then add its result to `reader.scan(...)` in `watch()` in `main.rs`, in both places: the first read before the thread, and the loop (every 250 ms).

Fill what you know and leave the rest to `..Default::default()`:

| Field | Rule |
| --- | --- |
| `id` | Unique and stable. The person's name and look are remembered by it. |
| `action` | `think`, `read`, `write`, `command`, `web`, `delegate`, `wait`, `error`, `idle` or `unknown`. Always set it: if you are not sure, use `unknown`, never guess. |
| `sentence` | What it is doing, as a Vietnamese sentence. The page translates it. |
| `cwd`, `project`, `title` | Sessions with the same `project` share a desk area. |
| `since`, `idle_since` | Milliseconds since 1970, 0 if unknown. |
| `app` | Your new name, for example `"codex"`. |
| `locked` | Why it cannot be messaged. **Keep it non-empty until step 4 is done.** An empty value unlocks the Send box. |
| `interns` | Subagents, if the app has them. |

Rules every reader must keep:

- Logs can be hundreds of MB: read the tail, then only new bytes. `reader::Tail` does this.
- Skip broken or unknown lines, and a last line that is still being written.
- Pass every text through `mask::mask`. Never open login or key files. Never write into the app's folder.
- Drop a session when its process is gone (`win::alive`).

**Shortcut for JSONL logs.** `reader::Log::line`, `chat::row` and `stats::Day::line` all take one line in Claude Code's shape. Write one function that turns your app's line into that shape and call it at the top of these three. Then status, chat and statistics all work from one translation. The lines they need:

```jsonl
{"type":"user","uuid":"1","timestamp":"2026-01-01T10:00:00.000Z","cwd":"C:\\x","origin":{"kind":"human"},"message":{"content":"the request"}}
{"type":"assistant","uuid":"2","timestamp":"…","message":{"model":"…","usage":{"input_tokens":1,"output_tokens":1},"stop_reason":"tool_use","content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm test"}}]}}
{"type":"user","uuid":"3","timestamp":"…","message":{"content":[{"type":"tool_result","tool_use_id":"t1","content":"ok"}]}}
{"type":"assistant","uuid":"4","timestamp":"…","message":{"stop_reason":"end_turn","content":[{"type":"text","text":"Done."}]}}
```

`steps::describe` turns tool names into an action and a sentence. Map your tools to the names it knows (`Read`, `Edit`, `Bash`, `WebSearch`…) or add new ones there.

## 2. Give it a name and an icon

- `src/types.ts`: add the name to `App`.
- `src/place.ts`: add its entry to `PLACE` (name, button text, icon path). TypeScript reports an error until you do.
- `src-tauri/src/send.rs`: add its display name to `place()`.
- `src/en.json`: the English version of every new sentence. `npm test` names the missing ones.
- `src/demo.ts`: optional, add it to `APPS` to see it in demo mode.

## 3. Chat and statistics

- `main.rs`, `log_of()`: return the log file for sessions of your app.
- `chat.rs`: `page()` serves the chat in pages by byte offset, and `source()` must find the same pictures in the same order. With the translation from step 1 this needs no other change. If the log is not a line-based file, write a separate function that returns the same `Page`.
- `stats.rs`, `Counter::poll()`: also look in your app's log folder.

## 4. Sending, opening, model and effort

These functions in `send.rs` choose by `t.app`: `deliver`, `reveal`, `models`, `set_model`, `efforts`, `set_effort`. Today `"cli"` goes to `console.rs` and **everything else goes to the VS Code / Claude Desktop path**, so add your own branch to each before you clear `locked`.

- An app in a terminal: `console::deliver` types into the console and can be a start. The model and effort menus in `console.rs` are read from Claude's own screen, so they need their own code.
- An app with a window: use UI Automation as `send.rs` does. If the app offers an official API or command to send a message, use that instead.
- After sending, check that the message really arrived. For the CLI, `console::landed` looks for it in the log.
- Never press permission prompts or answer questions for the user. Never press a button that may have turned into Stop.
- `with_session()` and `reply()` in `main.rs` have small rules per app. Read them too.

## Notes on Codex

- Sessions are reported to be JSONL files at `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` (`CODEX_HOME` can move the folder). Each line is `{timestamp, type, payload}`; the first one, `session_meta`, has the working folder. Tool calls and results are linked by `call_id`. This fits the translation shortcut well.
- The format is not a stable public one. Check the [openai/codex](https://github.com/openai/codex) source for your version, and test with your own files.
- Claude Code writes a small file per running session with its process id and status. If you find nothing like it for Codex, take the status from the log and from whether a `codex` process is alive, and show `unknown` when they do not agree. [Codex hooks](https://developers.openai.com/codex/hooks) may give a more exact signal, but the user has to turn them on.

## Notes on Antigravity

- Harder. Users report that conversations are [`.pb` files](https://discuss.ai.google.dev/t/bug-chat-history-disappears-after-restart-but-pb-files-still-exist/134590) under `~/.gemini/antigravity/conversations/`, and some believe they are encrypted. If they are, do not try to break that.
- Look for an official way first: hooks, an extension API or an export. A small extension that writes its status to a file of your own would be enough for step 1.
- Without a readable log there is no chat page. Start with view only: present or not, folder, and `unknown` for the action.

## Before you open a pull request

- One small test per reader with made-up lines: normal work, waiting for the user, a broken line, a line that is half written. See the tests at the end of `reader.rs`.
- `npm test`, `npx tsc --noEmit`, and `cargo test --release` in `src-tauri`.
- Say in the pull request which app version you tested and what you did not test.
- No real logs, names or paths in tests and pictures.
