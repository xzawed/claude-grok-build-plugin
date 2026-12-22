---
description: Delegate a coding task to Grok
---

Call `grok_build_status` first with the task's absolute `cwd` (or `grok_auth_check` with that
`cwd` when you only need auth) — grok resolves a relative `GROK_HOME` against the folder it runs
in, so the check looks there. (With `worktree: true` grok runs in a new worktree instead; the
delegation re-checks that folder itself and explains a refusal.) If `ready` is
false, stop and show the message. If it reports **`billingMismatch`**, tell the user that the
server is in subscription mode but their delegation history contains metered runs, so
`GROK_BUILD_AUTH_MODE` was `api` for some of them. The flag is about past history, not a
prediction that the next call will bill as metered.

If it reports **`billingCaveat`**, show its `message` before delegating: grok's `config.toml`
gives some model its own key or one it inherits from `[model_providers.<id>]` (or could not be
checked), so a run on that model may be billed to that key even though `billing` says
`subscription` — and so may a side request, such as title generation, that grok sends to it on
a run of another model. It is a warning — do not stop. If the delegation then ends in
`auth_error` and its `message` says the refused credential may be that key, check the key
before suggesting `grok login`.

If the task's fit for Grok is unclear, call `grok_build_route` and follow **`nextAction`**.
When it says `handle_with_claude`, do not force Grok. When
`nextAction.requiresHumanGateBeforeDelegate` is set, run `grok_build_plan` and wait for the
user's approval before any edit. If the plan result's `status` is `blocked`, nothing ran: show its
`message` and stop — there is no plan to approve. If the plan result has `planWroteFiles` or `committed`
set to `true`, the tree already changed before any approval — say so first.

Otherwise call `grok_build_delegate` with the user's task as `prompt` and an absolute `cwd`.
For wide or risky edits pass `worktree: true`, so changes land in an isolated worktree instead
of the working tree. Pass `disable_web_search: true` only when the user asks that grok not
search the web (it removes grok's own web search tool; MCP tools they configured for grok stay
reachable, and so does grok's shell — it is not network isolation; that is `sandbox`), and
`fork_session: true` only beside `resume` or `continue` (see `/grok:resume`). grok's media tools are
off by default; pass `allow_media: true` only when the user asks grok to generate or edit an image.
Such a result lists the images in `mediaFiles` — they are in grok's session folder, not the working
tree — and its `message` says what they cost and what to check: show both, and offer to open an
image (the Read tool shows it) before anyone uses it.

If `status` is `blocked`, the server refused before grok started (grok is not installed, not
signed in, or API mode has no key — `reason` says which): show the returned `message` and stop.
Nothing ran, so this call changed nothing and has no `filesChanged`. If `status` is `auth_error`,
`timeout`, or `grok_error`, show the returned `message` and stop — do not report the run as done;
`filesChanged` may still list partial edits.

Otherwise show the returned `summary`, `filesChanged`, and — importantly — the `billing` field, so the
user sees which mode the server was configured in. It is a tag derived from
`GROK_BUILD_AUTH_MODE`, not a measured charge. If the result carries **`billingCaveat`**, show
its `message` beside `billing`. If the result includes
**`sessionId`**, note that a follow-up can use `/grok:resume` (or `resume` on the next
delegate). A completed result can also carry a `message` — show it whenever there is one: besides
a commit notice, it can say that the prompt, with any files it @-mentions or skill it invokes, was too long for grok (its
request to the model left out part of the prompt or of what grok added to it), so the work
may not reflect the whole prompt.

If `committed` is `true`, grok made a git commit although this plugin never commits — show the
returned `message`: it names the folder whose HEAD moved and the commit it moved from, with how
to inspect and undo it there (never run those commands in another folder; in a `worktree: true`
run the commit is on the worktree's branch, which `grok_build_worktree` diff/apply do not carry).
Do not read an empty or short `filesChanged` as "nothing changed": committed files are no longer
listed. If `committed` is absent, the run could not be checked — do not report "no commit". If `resumedCwd` is
present (a `resume` or `continue` run), the session belongs to that directory and grok ran
THERE (a timeout may have stopped it first), not in the `cwd` you passed — review the diff there.

Finish at the review gate: run `/grok:review` on the diff. Do not commit — the user decides
accept, fix, or discard.
