---
description: Grok plan preview — reads files; the shell, edits and MCP tools are denied, scheduled and background tools removed
---

Call `grok_build_plan` with the user's task as `prompt` and an **absolute** `cwd`
(a relative path is refused before anything spawns). If the result's `status` is `blocked`, the server refused
before grok started (grok is not installed, not signed in, or API mode has no key — `reason` says which): show
the returned `message` and stop — nothing ran, so there is no plan, no `filesChanged`, and none of what follows
applies. If `status` is `auth_error`, `timeout`, or `grok_error`, show the returned `message` and stop — do not
report the run as done — but first tell the user what `planWroteFiles` and `committed` say, as below: a failed plan
may have written too. Otherwise show the returned plan `summary` and the `billing` field — a plan is a real Grok
run on the same path as delegate (with deny rules where delegate approves edits), so it carries the
same `billing` tag. If the result carries `billingCaveat`, show its `message` beside `billing` — a warning that
grok's `config.toml` gives some model its own key or one inherited from `[model_providers.<id>]` (or could not be
checked), so do not stop on it. A completed result can also carry a `message` — show it whenever there is one:
besides the notices below, it can say that the prompt, with any files it @-mentions or skill it invokes, was too long for
grok (its request to the model left out part of the prompt or of what grok added to it), so the plan may not cover
the whole prompt.

⚠️ **A plan is not guaranteed read-only.** The run passes deny rules for the shell, edits, writes and
MCP tools (`--deny Bash --deny Edit --deny Write --deny MCPTool(*)`), so grok declines those calls even
when the user's own allow rules approve them; reading files still works, and a plan cannot run even
`git status`. It also removes grok's scheduled and background tools and its four media tools (`--disallowed-tools
scheduler_create,scheduler_delete,scheduler_list,workflow,image_gen,image_edit,image_to_video,reference_to_video`)
— the deny rules did not cover the scheduled and background ones on older grok, where a plan created a
recurring task and started a background workflow while its result said nothing.
grok enforces all of this, not this wrapper, and the CLI updates itself — the response
reports what happened in THIS run. Unless the result is `blocked` (nothing ran), always check
`planWroteFiles` and `filesChanged` in the response: if `planWroteFiles` is `true`, tell the user the
tree was modified and show `filesChanged`; if it is absent, the check could not run — say so, and never report the plan as
read-only. A folder grok may have worked in could not be read, or the run continued in a folder that
was not known before it. On a completed plan the returned `message` says which; on a failed ending
the `message` starts with the failure's own text, which is not the reason, so do not present it as
the reason — only a later sentence that says the check could not be done is. `planWroteFiles` is
reported on every ending where it could be checked, failed ones included.
If `committed` is `true`, the plan run made a git commit (HEAD moved): show the returned `message`,
which names the folder whose HEAD moved and the commit it moved from, with how to inspect and undo it
there (never run those commands in another folder) — the committed files are no longer in
`filesChanged`. If `committed` is absent, the run could not be checked — do not report "no commit".
If `resumedCwd` is present, the plan ran in that folder (a timeout may have stopped it first), not the `cwd` you passed. Then use
`/grok:delegate` to make the change deliberately.
