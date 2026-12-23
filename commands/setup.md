---
description: Verify Grok is installed and signed in; guide setup
---

Prefer **`grok_build_status`** (one-shot) with the absolute `cwd` of the project you will delegate in.
Fallback: `grok_auth_check` with that `cwd`. If the answer carries **`grokHomeNote`**, show it: the value of
`GROK_HOME` or `GROK_AUTH_PATH` (the note names which) depends on the folder grok runs in, so being signed in does too — or
`GROK_HOME` has whitespace at either end, which grok keeps. Do what the note says, and restart Claude
Code, before logging in again.

## If the grok tools are missing

If neither `grok_build_status` nor `grok_auth_check` is available in this session, the plugin's MCP server did not
start. The usual cause is the `node` on PATH: the server needs **Node.js 20 or newer**. Have the user run
`node --version` in a terminal, update Node.js if it is older, then restart Claude Code. Another cause is a
`GROK_BUILD_AUTH_MODE` that is neither `subscription` nor `api` (case and surrounding spaces do not matter; empty
means `subscription`): the server then stops with one line naming the value. Have the user fix or unset it, then
restart Claude Code. Do not go on to the steps below until the tools are there.

## If not ready (`ready: false` / `ok: false`)

Show the `message` / `authMessage` and guide the fix by `reason`:

- `grok_not_installed` → follow the tool `message` (platform-aware). Install CLI:
  - macOS/Linux: `curl -fsSL https://x.ai/cli/install.sh | bash`
  - Windows PowerShell: `irm https://x.ai/cli/install.ps1 | iex`
  - Then open a **new** terminal / restart Claude Code so PATH picks up `~/.grok/bin`
- `not_logged_in` → run `grok login` in a terminal (one-time browser OAuth) — unless a `grokHomeNote` or the
  message says the value of `GROK_HOME` or `GROK_AUTH_PATH` is the problem: then fix that first, as it says. If either
  variable is still set after that, `GROK_AUTH_PATH` (or else `GROK_HOME`) must have the same value in the terminal: a login
  without it lands elsewhere and is not used
- `no_api_key` → set `XAI_API_KEY` (API mode)

Do not attempt to log in or install on the user's behalf.

## If ready — first success path

Report `mode`, expected **`billing`**, **`serverVersion`**, and any **`billingMismatch`**
warning from status. If status carries **`billingCaveat`**, relay its `message` — grok's
`config.toml` gives some model its own key or one inherited from `[model_providers.<id>]` (or could
not be checked) — but do not stop setup for it. Confirm Grok is ready.

Then guide a **short first win** (do not run destructive work):

1. **Optional sample** (throwaway dir or user-approved path):  
   `/grok:delegate` with prompt like: create `hello.txt` containing exactly `ok`  
   — or call `grok_build_delegate` with that prompt and absolute `cwd`.
2. If the result's `status` is `blocked`, the server refused before grok started — nothing ran, and its
   `billing` is the configured mode, not a sign that the sample worked. Show its `message`, fix it as
   "If not ready" says for its `reason`, and stop.
   If `status` is `auth_error`, `timeout`, or `grok_error`, show the returned `message` and stop — the sample did
   not work; `filesChanged` may still list partial edits.
   Otherwise, after the run, highlight **`billing`**: users on SuperGrok / X Premium+ should see
   `"subscription"` (not `"metered_api"`), and relay `billingCaveat` if the result carries one. If they see metered unexpectedly, the server is
   running with `GROK_BUILD_AUTH_MODE=api` — that setting alone decides the tag. Point them
   at `${CLAUDE_PLUGIN_ROOT}/docs/02-auth-strategy.md`.
3. Remind: **no auto-commit** — review `filesChanged` before committing. If the smoke-test directory
   is not a git repository, `filesChanged` comes back empty even on success — it is a git
   diff, not a record of writes. Say so rather than letting it read as a failed run. If the
   result has `committed` set to `true`, grok made a git commit although this plugin never commits:
   show the returned `message` (it names the folder and the commit to inspect or undo from; never
   run those commands in another folder) —
   an empty `filesChanged` then means the files went into that commit. If `committed` is absent,
   it could not be checked. A completed result can also carry a `message` — show it whenever there
   is one: besides a commit notice, it can say that the prompt, with any files it @-mentions or skill it
   invokes, was too long for grok (its request to the model left out part of the prompt or of what grok
   added to it).

### Next scenarios (where Grok shines)

Suggest trying one when relevant:

| Command | Use for |
|---|---|
| `/grok:tests` | Test backfill / expansion |
| `/grok:migrate` | Same pattern across many files |
| `/grok:boilerplate` | Scaffold / CRUD / DTO stubs |
| `/grok:plan` | Approach preview — reads files; the shell, edits and MCP tools are denied |
| `/grok:verify` | Delegate + Grok self-check |

Claude should also **propose** Grok on fit tasks via the `grok-routing` skill without
waiting for a slash command.

If the user is new or asks what to do next, offer **`/grok:tour`** (15-minute guided first win)
and point to `${CLAUDE_PLUGIN_ROOT}/docs/08-getting-started-with-grok.md` for the human map.
