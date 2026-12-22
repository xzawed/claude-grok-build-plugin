---
description: Apply a mechanical migration pattern with Grok (preset)
---

Preset: use Grok for **mechanical migrations** (same transform across many files).

1. Call `grok_auth_check` with the absolute `cwd` you will delegate into. If `ok: false`, show `message` and stop (guide `/grok:setup`).
2. Build an English `prompt` with:
   - Exact before → after pattern (or linked examples)
   - Scope (globs/dirs) and **out of scope**
   - Must not change behavior beyond the migration
3. For broad tree rewrites, prefer `worktree: true` on `grok_build_delegate` (or plan first with `grok_build_plan`).
4. Optional: `grok_build_verify` if there is a clear check (typecheck/tests).
5. If `status` is `blocked`, the server refused before grok started (grok is not installed, not
   signed in, or API mode has no key — `reason` says which): show the returned `message` and stop —
   nothing ran. If `status` is `auth_error`, `timeout`, or `grok_error`, show the
   returned `message` and stop — do not report the run as done; `filesChanged` may still
   list partial edits. Otherwise show `summary`, `filesChanged`, **`billing`** (plus the
   `message` of `billingCaveat` when present — a warning; do not stop on it).
   A completed result can also carry a `message` — show it whenever there is one: besides a commit
   notice, it can say that the prompt, with any files it @-mentions or skill it invokes, was too long for grok (its
   request to the model left out part of the prompt or of what grok added to it), so the work may not
   reflect the whole prompt.
   If `committed` is `true`, grok made a git commit although this plugin never commits — show
   the returned `message`: it names the folder whose HEAD moved and the commit it moved from,
   with how to inspect and undo it there (never run those commands in another folder; in a
   worktree run the commit is on the worktree's branch, which `grok_build_worktree` apply does
   not carry). Do not read an empty or short `filesChanged` as "nothing changed": committed
   files are no longer listed. If `committed` is absent, the run could not be checked — do not
   report "no commit". Review diffs; do not commit. Merge from `worktreePath` only after review
   if used.
