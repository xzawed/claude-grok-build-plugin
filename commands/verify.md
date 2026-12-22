---
description: Delegate a task to Grok with a self-verification loop
---

Call `grok_auth_check` first, with the task's absolute `cwd`. If it returns `ok: false`, stop and show its `message`.
Otherwise call `grok_build_verify` with the user's task as `prompt` and an **absolute**
`cwd` (a relative path is refused before anything spawns). If the result's `status` is `blocked`, the server
refused before grok started (grok is not installed, not signed in, or API mode has no key — `reason` says
which): show the returned `message` and stop — nothing ran, so this call changed nothing, has no `filesChanged`, and none
of what follows applies. If `status` is `auth_error`, `timeout`, or `grok_error`, show the returned
`message` and stop — do not report the run as done; `filesChanged` may still list partial edits, and `committed` and
`resumedCwd` mean what they mean below. Otherwise go on. The server appends a self-verification instruction (CLI 1.0 has no
`--check` flag) and asks for the checklist in a fixed JSON schema. Show the returned `summary` (including Grok's verification checklist),
`filesChanged`, and the `billing` field. When the result carries `verification`, its `checklist` items (`item`, `result`
pass/fail/not_run, `note`) and `remainingRisks` are that checklist as fields — call out every `fail` and every `not_run`, and
never report a `not_run` check as passed. When it carries `verificationError` instead, the checklist could not be read as
fields: say so, and read the checklist from `summary`. Pass `disable_web_search: true` only when the user asks that grok not
search the web — it removes grok's own web search tool, not MCP tools they configured for grok,
and grok's shell stays, so it is not network isolation. grok's media tools are off by default; pass
`allow_media: true` only when the user asks for an image — the result then lists them in `mediaFiles` (in grok's
session folder). Show the `message` of `billingCaveat` when the result
carries one (a warning about grok's `config.toml`; do not stop on it). A completed result can also
carry a `message` — show it whenever there is one: besides a commit notice, it can say that the
prompt, with any files it @-mentions or skill it invokes, was too long for grok (its request to the model left out part
of the prompt or of what grok added to it), so the work and its checklist may not reflect
the whole prompt. If `committed` is `true`,
grok made a git commit although this plugin never commits — show the returned `message`: it names
the folder whose HEAD moved and the commit it moved from, with how to inspect and undo it there
(never run those commands in another folder). Do not read an empty or short `filesChanged` as
"nothing changed": committed files are no longer listed. If `committed` is absent, the run could
not be checked — do not report "no commit". If `resumedCwd` is present (a `resume` or `continue`
run), the session belongs to that directory and grok ran THERE (a timeout may have stopped it first), not in the `cwd` you passed —
review the diff there. Do not commit; let the user review the diff.
