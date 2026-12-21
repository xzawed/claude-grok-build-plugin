---
description: Run any Grok CLI command (passthrough)
---

Parse the user's raw Grok arguments into a string array and call `grok_cli` with that as
`args`. This is the escape hatch for any Grok subcommand not covered by a dedicated
`/grok:*` command.

- If `status` is `blocked`, relay the `message` verbatim and do not retry. Four things get refused
  without spawning: a TUI/server/shell or interactive-login command, which must be run in a real
  terminal; a bare word grok would take as its PROMPT — a first argument that is not a
  subcommand grok knows, including one behind flags such as `-w <name>`, `-r <id>`, `-c`,
  `--always-approve` or `--`; a run with no subcommand and no prompt at all — those flags on their
  own, or a lone `--` (`--help` and `--version` still run); and grok's hidden `--memory-flush`
  without a prompt flag, subcommand or not. A prompt without `-p` is refused either way: a lone one opens grok's
  interactive UI, which — measured — sent the word to the model within seconds (a turn the auth hook
  and the delegation history never see); grok 1.0.92 joins the words after it into that prompt, subcommand
  names included (measured — earlier versions ended a stray following token in an error). A run with nothing to send opens that UI too (a `-c` with no session to continue errors at
  once); measured, `-w <name>`, `--always-approve` and a lone `--` hung until the time cap, and
  `-w <name>` left a grok worktree in the repository — to make one, send `worktree create`; to go on
  with a session, use `/grok:resume`. `--memory-flush` does not open that UI: measured on grok 1.0.44
  with memory on, it sent the earlier session's prompt to the model in a non-interactive request, with
  no auth gate and no history row. Usually the word is a typo (`grok sesions`); for real work use `/grok:delegate`. If the
  token is a real but new subcommand or flag, this wrapper has not learned it yet: say so and point the user
  at their terminal rather than guessing a spelling.
- Otherwise present `stdoutTail` (and `stderrTail` on error) and note the reported `billing`
  (the configured mode, not an observed charge; the billing-safe env applies even to a raw
  `-p` prompt). Show the result's `message` whenever it has one. If it has **`paymentRequired: true`**, the model API
  refused the request with HTTP 402 — the message says whether the subscription's usage ran out. Do not run the
  same request again until the user says the usage or billing problem is resolved: it gets the same answer.
  If it has **`rateLimited: true`**, the API that took the request refused it as rate limited (HTTP 429). Do not run it
  again at once — right away it is likely to get the same answer. Wait first — a few minutes when the model was at
  capacity, or as long as the words quoted in its message say — or let the user decide.
- **Confirm the scope with the user BEFORE sending anything that deletes, installs or changes
  settings — a confirmation prompt is not a safety net.** Some destructive subcommands never ask:
  measured, `plugin uninstall <name>` for a plugin that is the only one from its source deleted it
  at once (exit 0, `status: ok`, no `cancelled`). Never add a confirmation or override flag (`-y`,
  `--yes`, `--confirm`, `--trust`, `-f`, `--force`) the user did not ask for — it is all that stands
  between the request and a change that cannot be undone. That holds when grok's own output names the
  flag: one that widens what is deleted needs the user's yes to the wider scope. Measured on grok
  1.0.50: `worktree rm` refuses a folder that is not a grok worktree with
  `pass -f to remove it anyway` (`status: error`), and with `-f` it deletes that folder whole — say
  so and ask again; a yes to removing a worktree does not cover it. grok 1.0.44 deleted such a folder
  on the first `worktree rm`, with no refusal — so when you confirm any `worktree rm`, name each path
  as a folder that can be deleted whole, worktree or not, and never send it to find out whether a
  path is a worktree. `memory clear` can take each memory scope as a whole folder (`/grok:memory`
  has what was measured).
- **If `cancelled` is `true`, the command ran and did NOTHING.** A confirmation prompt gets no stdin,
  so a subcommand that asks `Are you sure? [y/N]` takes the default N and exits 0 — `status` is
  `ok` because the process really did exit 0. Do not read that as success: say the run changed
  nothing and relay `message`. Re-send with the subcommand's confirmation flag (grok's output or
  `grok <subcommand> --help` names it) only once the user has confirmed the scope — and if that flag
  widens what is deleted, the bullet above applies. To learn a flag, read `grok <subcommand> --help`;
  never send the command itself to find out. (`cancelled` is
  detected on the whole output, so it survives the `stdoutTail` cut that used to hide the evidence.)
- **If `stdoutTruncated` is `true`, `stdoutTail` is a 4,000-character slice of a longer output,
  and `stdoutKept` says which end you got** — `head` for `inspect` and help, whose meaning is at
  the top; `tail` for everything else, whose outcome is at the bottom. `stdoutTotalChars` carries
  the real size. Say the output was cut, quote that number, summarise only what is legible in the
  slice, and never present or parse it as the whole document.
- **If `stdoutCutShort` is `true`, the output may stop mid-text** — the run hit its time cap, or grok
  exited while something it started still held its output past a 2-second grace. Say the output may be
  incomplete and do not read its last line as the outcome.
- **`max_chars` raises the budget for one call** (ceiling 100,000) when you genuinely need the whole
  document — `inspect --json` measured at ~81 KB, and no 4,000-character slice of it parses as JSON.
  It is real tokens, so say why you are asking for it; otherwise offer the plain form or a
  redirect to a file.
- **A passthrough that carries a prompt is a real turn, and is treated as one.** If `args` contain
  `-p`, `--single` (or its hidden alias `--print`), `--prompt-file` or `--prompt-json`, the run is gated by the pre-delegate auth
  hook and recorded to delegation history with `via: "grok_cli"` — it shows up in `/grok:usage`
  and `/grok:status` beside ordinary delegations, and the result carries `promptRun` and
  `filesChanged`. After `--` such a flag is only text (`sessions search -- "-p x"` searches for
  "-p x"): that run is not recorded and carries no `promptRun`, though the hook still gates it. Subcommands without a prompt (`sessions`, `models`, `inspect`, `--version`) are
  neither gated nor recorded: they spend no turn, and blocking them would break the commands you
  run to work out why you are signed out. Some of them still delete (`sessions delete`,
  `memory clear`, `worktree rm`) — the scope bullet above applies.
- **Pass the project's absolute `cwd` with a prompt run.** When `GROK_HOME` depends on the folder — a
  relative path, or on Windows one like `\grok` that starts at the drive root with no drive letter — the
  hook can only check a folder it knows: without `cwd`, or with `--cwd` in the args, it lets the run
  through, and since `grok_cli` has no server-side check, grok's own check is the only one left.
- Prefer `/grok:delegate` for coding edits anyway — it adds worktree isolation, plan mode and a
  structured result. The passthrough is for the cases the dedicated commands do not cover.
- **A `--permission-mode plan` passed here is not `/grok:plan`.** The arguments go to grok as given, so
  that run carries none of the deny rules `/grok:plan` adds and none of the tools it removes, and your own
  allow rules can approve writes, commits and pushes in it. For a plan preview, use `/grok:plan`.
- **Never add `--debug-file` the user did not ask for.** Measured, grok 1.0.41 and 1.0.44 wrote credentials
  into that log in plaintext in some states — the session token, a model's own key; 1.0.70 redacted them in
  every state measured, and this wrapper cannot tell which grok the user has. When they do ask for one, pass
  it beside the subcommand or prompt they want logged (on its own it is a run with nothing to do, refused
  above), put the file outside the repository so it cannot be committed, and tell them it may hold
  credentials.
