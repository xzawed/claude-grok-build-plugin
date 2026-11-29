---
description: List, search, or delete Grok sessions (no restore — use /grok:resume)
---

**List and search** use `grok_build_sessions`. It is read-only and spends no model turn.
- `action: "list"` shows the recent sessions of `cwd`'s folder. Add `all: true` to include every folder.
- `action: "search"` with a `query` searches summaries and first prompts, in `cwd`'s folder only (grok
  does not search other folders).
- Pass the user's project as an absolute `cwd`. Add `limit` (1–100, default 20) if they asked for a number.

Present each entry's `id` with its `lines`, which are what grok printed.
- If `warnings` is non-empty, say so in one line: the cloud sessions could not be read, but the local ones are there.
  A warning that says the token is invalid or expired means the user should sign in again with `/grok:login`.
- If `otherStderr` is there, show it too. A reworded "token is invalid or expired" there still means `/grok:login`.
- If `unparsedLines` is there, show those lines as they are.
- If `unparsedLineCount` or `otherStderrCount` is there, only the first 20 of that many lines are shown; say so.

Each call sends one request to xAI's API for cloud sessions, with the user's grok session when there is one. A search
sends the query in it, so do not search for anything the user would not send to xAI. It is not a model call.

**Delete** stays on `grok_cli` with `args` `["sessions", "delete", "<id>"]`.
- Confirm the exact session with the user first.
- Never add `-y`/`--yes`/`-f`/`--force` they did not ask for.
- If the result is `cancelled: true`, the confirmation went unanswered and nothing was deleted.

There is **no** `restore` subcommand (measured on grok 1.0.13). To continue a session, send a
"continue that session" request to `/grok:resume`, or call `grok_build_delegate` with `resume` set
to the id. To see a session's token usage, call `grok_build_usage` with `session_id`.

On `ok: false` or an error, show the `message`. Note the reported `billing` when there is one: it
is the configured mode, not an observed charge.
