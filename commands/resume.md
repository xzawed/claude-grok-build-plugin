---
description: Continue a prior Grok session (multi-turn resume)
---

Continue Grok work **in the same session** instead of starting cold.

## Steps

1. Call `grok_auth_check` with the absolute `cwd` you will resume in. If `ok: false`, stop and show `message`.
2. Call `grok_build_usage` with the project absolute `cwd` (and a small `limit` if desired).
3. Read **`lastSession.sessionId`** (preferred). If missing, scan `recent` for the newest
   entry that has `sessionId`.
4. If still no session id:
   - Tell the user there is no resumable session in history yet.
   - Suggest a fresh `/grok:delegate` (or use `sessionId` from a prior tool result if they
     still have it in chat).
   - Stop without inventing an id.
5. Call `grok_build_delegate` with:
   - `prompt` = the user's follow-up task
   - `cwd` = absolute project path (prefer `lastSession.cwd` when it matches the project)
   - **`resume` = that sessionId** (do not also set `continue`)
   - `fork_session: true` only when the user wants to try another direction while keeping the
     original session as it was: the run then continues that conversation under a **new**
     `sessionId` (the result names it), and the original session stays resumable unchanged. It
     still runs in the original session's folder, like any resume.
6. If `status` is `blocked`, the server refused before grok started (grok is not installed, not
   signed in, or API mode has no key — `reason` says which): show the returned `message` and stop —
   nothing ran. If `status` is `auth_error`, `timeout`, or `grok_error`, show the
   returned `message` and stop — do not report the run as done; `filesChanged` may still
   list partial edits. Otherwise show `summary`, `filesChanged`, `billing`, and the new
   `sessionId` if returned — plus the `message` of `billingCaveat` when the result carries one
   (a warning; do not stop on it). A completed result can also carry a `message` — show it
   whenever there is one: besides a commit notice or where the session lives, it can say that
   the prompt, with any files it @-mentions or skill it invokes, was too long for grok (its request to the model left out
   part of the prompt or of what grok added to it), so the work may not reflect the whole
   prompt. If `committed` is `true`, grok made a git commit although
   this plugin never commits — show the returned `message`: it names the folder whose HEAD moved
   and the commit it moved from, with how to inspect and undo it there (never run those commands
   in another folder). Do not read an empty or short `filesChanged` as "nothing changed":
   committed files are no longer listed. If `committed` is absent, the run could not be checked —
   do not report "no commit" (a resume whose session could not be located is one such run). If
   `resumedCwd` is present, the resumed session belongs to that directory and grok
   ran THERE (a timeout may have stopped it first), not in the `cwd` you passed — review the diff there.
7. **Do not commit** — user/Claude review the diff first.

## Notes

- Resume is for **multi-turn Grok context**, not a substitute for Claude's plan/review.
- Prefer low-risk follow-ups (fix-ups, more tests, same-scope edits). For a new risky
  direction, use `/grok:plan` or a fresh delegate with `worktree: true`.
- Never pass per-call auth mode; billing stays on the server `GROK_BUILD_AUTH_MODE`.
