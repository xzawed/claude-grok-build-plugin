---
description: 15-minute guided tour — prove Grok works in this Claude session
---

You are running the **Grok starting-point tour** for this Claude Code plugin.
Goal: the user finishes with (1) auth ready, (2) one successful subscription-billed
delegation if they allow it, (3) a clear sense of when to use Grok next.

Do **not** skip safety: no auto-commit, no destructive bulk work, no forcing API billing.

## Step 1 — Ready?

Prefer **`grok_build_status`** with the absolute `cwd` of the current project (or `grok_auth_check` with
that `cwd` if status is unavailable). If it carries **`grokHomeNote`**, show it: `GROK_HOME` or
`GROK_AUTH_PATH` (the note names which) depends on the folder, so the Step 4 sample folder may look for its session
elsewhere and may not be signed in — or `GROK_HOME` has whitespace at either end, which grok keeps: they do
what the note says and restart Claude Code before logging in again.

- If neither tool is available, the server did not start: stop and follow `/grok:setup` ("If the grok tools are
  missing").
- If `ready: false` / `ok: false`: show the message and stop with exact fix steps. Offer `/grok:setup`.
  Do not invent install paths beyond the message.
- If ready: report `mode`, expected **`billing`**, **`serverVersion`**, and continue. If status
  carries **`billingCaveat`**, relay its `message` (grok's `config.toml` gives some model its own
  key or one inherited from `[model_providers.<id>]`, or could not be checked) — do not stop the
  tour for it.

## Step 2 — Explain the deal (short)

In 3–5 bullets, tell the user:

- Claude stays the orchestrator; Grok is the worker for bulk/low-risk/narrow work.
- Every run reports **`billing`** — they should want `subscription` if on SuperGrok / Premium+.
- Grok edits files; the plugin **never commits** (it tells grok not to, and reports `committed` if grok does) — they review diffs.
- Full human map: point to `${CLAUDE_PLUGIN_ROOT}/docs/08-getting-started-with-grok.md` if present,
  or summarize `/grok:tests`, `/grok:migrate`, `/grok:boilerplate`, `/grok:route`.

## Step 3 — Route demo (no edits)

Call `grok_build_route` with a sample task, e.g.  
`task: "backfill unit tests for the parser module"`  
Show `risk`, `worker`, `reasons`, `suggestedTool`, and **`nextAction`**.  
Explain: this tool never bills or edits.

## Step 4 — First win (ask permission)

Ask whether to run a **tiny** sample in a **throwaway** absolute `cwd` they approve
(or their current project only if they explicitly accept).

If yes:

1. `grok_build_delegate` with English prompt:  
   `Create a file grok-tour-hello.txt containing exactly: ok`
2. If `status` is `blocked`, the server refused before grok started (grok is not installed, not
   signed in, or API mode has no key — `reason` says which): show the returned `message` and stop —
   nothing ran. If `status` is `auth_error`, `timeout`, or `grok_error`, show the
   returned `message` and stop — do not report the run as done; `filesChanged` may still
   list partial edits. Otherwise show `summary`, `filesChanged`, and **`billing` in bold** — with
   the `message` of `billingCaveat` beside it when the result carries one. If `committed` is
   `true`, grok made a git commit although this plugin never commits — show the returned
   `message`, which names the folder and the commit to inspect or undo from (never run those
   commands in another folder); committed files are
   no longer in `filesChanged`. If `committed` is absent, it could not be checked. A completed
   result can also carry a `message` — show it whenever there is one: besides a commit notice, it
   can say that the prompt, with any files it @-mentions or skill it invokes, was too long for grok (its request to the
   model left out part of the prompt or of what grok added to it).
   ⚠️ `filesChanged` is a git diff, so **outside a git repository it is always empty** even
   though the file was written. Run the tour in a `git init`-ed directory, or say plainly that
   the list is empty for that reason and point at the file itself.
3. If `billing` is `metered_api` and they expected subscription, tell them the server is running
   with `GROK_BUILD_AUTH_MODE=api` — that setting alone decides the tag (subscription mode
   strips the API-key vars, so a shell key cannot cause it).
4. Remind: review then delete the sample file or commit themselves — you do not commit.

If no: skip without pressure; still finish Step 5.

## Step 5 — What to try this week

Recommend **one** preset that fits their repo (from conversation context):

| If they need… | Suggest |
|---|---|
| Tests | `/grok:tests` |
| Mechanical renames | `/grok:migrate` |
| Scaffolding | `/grok:boilerplate` |
| Unsure approach | `/grok:plan` then delegate |
| Continue same Grok thread | `/grok:resume` (needs prior `sessionId`) |
| Review after edits | `/grok:review` |
| Dashboard anytime | `/grok:status` |
| Risky bulk | delegate with `worktree: true` |

End with: Claude will also **propose** Grok on fit tasks via the `grok-routing` skill —
they can just describe work in natural language.
