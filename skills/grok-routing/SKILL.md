---
name: grok-routing
description: >
  When to delegate coding work to Grok Build vs handle it in Claude. Use whenever
  the user asks for bulk edits, test backfill, migrations, boilerplate, exploratory
  prototypes, or whether to use /grok:delegate — and when reviewing whether a task
  is safe to hand to Grok.
---

# Grok routing (Claude orchestrates, Grok executes)

You are in a session where the **grok** plugin can run Grok Build via MCP.
Product goal: help the user **use Grok well**, **feel Grok’s strength**, and enjoy
**Claude ↔ Grok collaboration** — not replace Claude.

## Default posture

When a task is a good fit for Grok, **propose delegation first** (brief why + tool),
then run it if the user agrees or already asked to use Grok. Do not dump every
coding task on Grok.

Long mechanical work can run in the **`grok-worker`** subagent in the background, so this session stays free. That
run is still a real delegation: review its diff when it reports back. While it runs, do not start a second delegation
in the same folder, and do not edit or commit there from this session either — `filesChanged` and `committed` compare
the folder before and after the run, so your own changes would read as grok's. Or run it with `worktree: true`.

## Delegate to Grok when

| Fit | Examples |
|---|---|
| Bulk / repetitive | Same pattern across many files, renames, import fixes |
| Low-risk volume | Test backfill, docs sync, boilerplate CRUD/DTO/scaffold |
| Narrow independent scope | Single module, clear acceptance criteria, little monorepo coupling |
| Exploratory prototype | Try an approach fast; user will review |

**Tools (prefer this order):**

1. **Route first (no side effects):** `grok_build_route` or `/grok:route` — read **`nextAction`**
   (`handle_with_claude` | `call_mcp_tool` + tool/flags). Do not re-derive the plan. `/grok:route` is only
   this step: it recommends and stops.
2. If `nextAction.requiresHumanGateBeforeDelegate` is true, a **plan** (`grok_build_plan` / `/grok:plan`) comes
   before any edit. Use the first of these that applies:
   - **In the `grok-worker` subagent:** follow that agent's rule 3 — run the plan, return it, and stop (a
     subagent has no question tool).
   - **Plan with no new question** when the user invoked `/grok:delegate`, asked to delegate or to plan, or
     already agreed to a Grok run (the posture above: agreed, or already asked to use Grok). Then wait for
     approval before any edit tool — step 3 runs only after that approval.
   - **Otherwise ask and stop** — this includes `/grok:route` and a turn that only asks whether Grok should take
     the work. Name `grok_build_plan` or `/grok:plan`, say that a plan is a real Grok run (it carries `billing`)
     and is not guaranteed read-only, and ask. Do not call it, and do not continue to step 3.

   After a plan on either plan branch: if the plan result's `status` is `blocked`, nothing ran — show its
   `message` and stop, there is no plan to approve. If its result has `planWroteFiles` or `committed` set to
   `true`, the tree already changed before any approval — say so first.
3. Execute: `grok_build_delegate` / `/grok:delegate` or verify `/grok:verify` as `nextAction.tool` says.
4. **Review gate:** `/grok:review` — diff + `billing`; never auto-commit.
5. Multi-turn: `/grok:resume` using `usage.lastSession.sessionId` or the last result’s `sessionId`.
6. Presets: `/grok:tests`, `/grok:migrate`, `/grok:boilerplate`
7. Auth / ready: `grok_build_status` (or `grok_auth_check`) with the task's absolute `cwd`, or `/grok:setup`. If status
   reports **`billingMismatch`**, warn that the server is in subscription mode while past
   delegations were recorded as metered — they ran when `GROK_BUILD_AUTH_MODE` was `api`; ask the
   user to confirm the current value is the one intended. Do not stop on it: it describes history
   and stays true while those rows remain, so treating it as a gate would block every later
   delegation. If it reports **`billingCaveat`**, relay its `message` (grok's `config.toml` gives
   some model its own key or one inherited from `[model_providers.<id>]`, or could not be checked)
   but do not stop — it is a warning, not a gate.

Always pass absolute `cwd`. Prefer English prompts for the `prompt` field.

**Size each request** (measured 2026-12-21 on grok 1.0.116 — 101 of 650 recorded calls timed out at the caller's
budget while grok was still working):

- **One claim or task per call.** Send independent ones as separate calls **in parallel**: four claims in one verify
  took 428 s, and one claim per call in parallel took at most 170 s. Claude Code moves a call that runs past 120 s to
  the background and reports its result when it ends, so parallel calls do not block this session.
- **Give paths, not file bodies.** Let grok read the files. A run with a file pasted into the prompt was slower and used
  more tokens, and one such run reported writing a file it never wrote. A request over 20,000 characters still runs, but
  its result's `message` ends with a note about this.
- **Budget (`timeout_ms`).** The default is per tool: delegate 600 s, verify 900 s, plan 1200 s. Completed runs took a
  median of about 140 s for delegate, 220 s for verify and 300 s for plan, and 95% finished within about 430 s, 700 s
  and 850 s. Give one task at least the default; a long verify can take 1200 s. A long budget does not block this
  session. A larger budget alone did not finish many-part requests, so split those.

**Do not make coding edits through `grok_cli` / `/grok:cli`.** A passthrough that carries a
prompt is a real grok turn: the pre-delegate auth hook gates it and delegation history records it
(`via: 'grok_cli'`). But it has none of delegate's review aids — no worktree isolation, no parsed
summary, no `committed` check, no `billingCaveat`. `/grok:cli` stays the escape hatch for
subcommands that are not coding edits (`models`, `sessions`, `memory`, …), but some of them
delete — `memory clear` can take each memory scope as a whole folder, `sessions delete` a
session, `worktree rm` a folder — so confirm the scope first; use `grok_build_delegate` /
`grok_build_verify` for coding edits.

Optional tool fields (validated; bad values fail without running grok): `model` — **omit it**
unless you have a reason, so the run follows whatever the CLI defaults to (`grok models` is the
only current answer; on 2026-09-22 that was `grok-4.7`, with a `grok-4.7-build-fast` tier beside
it, and the model the run records is reported back as `model`). `grok-build` is remapped to the
CLI default. Also `max_turns` (stop cleanly after n turns, keeping partial edits — a bound on work
rather than `timeout_ms`'s wall clock), `effort`
(`low`/`medium`/`high`/`xhigh`), `resume` / `continue` (not both),
`sandbox` (`workspace` | `read-only` | `strict` | `devbox` | `off` — Linux/macOS kernel
enforce; Windows not assumed). Do **not** pass `best_of_n` — CLI 1.0 removed `--best-of-n`.
Results may include `sessionId` for later `resume`.
`filesChanged` lists paths that became dirty *during* the run; use `worktree: true` on
already-dirty trees for full attribution.

External orchestrators: copy the loop in `examples/orchestrator-consumer.md` and
`${CLAUDE_PLUGIN_ROOT}/docs/07-orchestrator-integration.md`.

## Keep in Claude (do not delegate)

- Architecture / design decisions, API shape trade-offs
- Security (auth, crypto, permissions), secrets, compliance / regulated domains
- Work needing whole monorepo or very large context
- Final code review and quality gate (you always review Grok’s diff)

## After every Grok run

1. If `status` is `blocked`, the server refused before grok started (grok is not installed, not signed in, or
   API mode has no key — `reason` says which): show the returned `message` and stop. Nothing ran, so there are no
   files to review. If `status` is `auth_error`, `timeout`, or `grok_error`, show the returned
   `message` and stop — do not report the run as done. A `timeout` stopped grok mid-work. When grok's session record
   could be read, the result carries **`partial`**: the tool calls made, the last message, and the end of grok's
   reasoning summary in `reasoningTail` (an unfinished snapshot, not a verdict — never report it as one). It also carries
   **`filesWritten`**. Review those files before anything else, then follow the steps the message lists. If the budget
   was below the tool's default, a single task can resume the session with at least that default. A many-part request
   is split, or the session resumed to have grok write up what it found. Every result except `auth_error` (and
   `blocked`, where nothing ran) can carry `filesWritten` — the files grok's own write/edit tools wrote, even outside
   a git repository, where `filesChanged` stays empty. Files written by shell commands, MCP tools or sub-agents are
   not in it, and an absent `filesWritten` means the record could not be read, not that no files were written. When
   `status` is `completed`, show `summary`,
   `filesChanged`, and especially **`billing`** (`subscription` vs `metered_api`) — with the
   `message` of **`billingCaveat`** beside it when the result carries one. If **`committed`** is
   `true`, grok made a git commit although the server never commits: show the returned `message`
   — it names the folder whose HEAD moved and the commit it moved from, with how to inspect and
   undo it there (never run those commands in another folder) — and remember the committed files are no longer in `filesChanged`. An absent
   `committed` means the run could not be checked, not "no commit". If
   **`resumedCwd`** is present, the resumed session belongs to that directory and grok ran
   there (a timeout may have stopped it first), not in the `cwd` you passed — review the diff there. A completed result can also carry a
   `message` — show it whenever there is one: besides a commit notice, it can say that the prompt,
   with any files it @-mentions or skill it invokes, was too long for grok (its request to the model left out part of the
   prompt or of what grok added to it), so the work may not reflect the whole prompt.
   A failed result with **`paymentRequired: true`** means the model API refused the turn with HTTP 402. Its
   `message` says whether that is the subscription's Grok Build usage running out (xAI's words "usage balance
   exhausted") or another payment refusal. Do not retry, resume or start another delegation until the user says the
   usage or billing problem is resolved — the same request gets the same answer.
   A failed result with **`rateLimited: true`** means the model API refused the turn as rate limited (HTTP 429 — xAI's
   `resource-exhausted`, such as the model being "at capacity"). Tell the user what its `message` says, and do not send
   the work again at once — a retry, a resume and a new delegation alike are likely to get the same answer right away.
   Wait first — a few minutes when the model was at capacity, or as long as the words quoted in `message` say — or let
   the user decide.
2. Run the **`/grok:review`** checklist (or equivalent): adversarial correctness/security/scope.
3. **Never auto-commit**; the server never commits. User decides accept / fix / discard.
4. Risky or large work: use `worktree: true` so changes land in an isolated worktree (`worktreePath`); review there before merge.
5. Partial failure still may list `filesChanged` — inspect before continuing.
6. Offer `/grok:resume` when a `sessionId` is available for follow-ups.

## Auth failures

If tools fail with install/login messages, guide `/grok:setup` or the message’s commands.
Do not attempt `grok login` or install inside this session for the user.

## Cost note

Default mode is **subscription**. Do not thrash (no delegate-on-every-keystroke).
In API/metered mode, be stricter about fit and avoid wasteful retries.
