# Security Policy

## Reporting a vulnerability

**Please do not open a public issue for a security report.**

Use GitHub's private vulnerability reporting on this repository:
**Security → Advisories → Report a vulnerability**
(<https://github.com/xzawed/claude-grok-build-plugin/security/advisories/new>).

Private reporting is enabled, so the report stays visible only to you and the maintainer until
a fix ships. Please include the plugin version (`/grok:status` → `serverVersion`), your OS, and
the smallest reproduction you have. A first response should arrive within a few days; there is
no paid bounty for this project.

## Supported versions

Only the **latest release** is supported. The plugin cache is keyed by version
(`~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/`), so fixes reach users through a
new version — there are no backports to older tags. Update with:

```bash
claude plugin marketplace update grok-marketplace   # refresh the clone first
claude plugin update grok@grok-marketplace
```

The clone must be refreshed first: it is installed with `autoUpdate: false`, so a stale clone
makes `plugin update` unable to see the new version at all.

## Scope

**In scope** — anything this repository ships:

- the MCP server (`mcp-server/src/`, and the committed bundle `mcp-server/dist/index.js`)
- the PreToolUse auth hook (`mcp-server/dist/hook.js`, `hooks/hooks.json`)
- plugin manifests, `commands/`, `skills/`, `agents/`

**Out of scope** — report these to their own vendors:

- the `grok` CLI itself and xAI's services (<https://x.ai>) — this plugin only wraps the CLI
- Claude Code and its plugin loader (<https://github.com/anthropics/claude-code>)

## What this plugin does with credentials

These are design guarantees, verifiable in the source, and useful context for a report:

- **It never stores credentials and never logs them.** Authentication is entirely
  `grok login` (browser OAuth, producing `~/.grok/auth.json`) or an API key already in your
  environment. The plugin does not write either to disk.
- **It reads grok's `config.toml`, and only to name models that carry a key.** Since
  v0.2.33, in subscription mode, `mcp-server/src/config-keys.ts` scans `$GROK_HOME/config.toml`.
  It looks for `[model."…"]` tables with an `api_key`, or with an `env_key` whose variable is set —
  and, since v0.2.40, for models with no key of their own that inherit one through
  `model_provider` from a `[model_providers."…"]` table — and reports those model ids beside
  `billing` as `billingCaveat`, because grok uses such a key before the subscription session.
  During the scan, a key's text is reduced to "present or not"; the text itself is never returned,
  logged or written. The warning never blocks a run.
- **It reads grok's record of a prompt grok may have cut, and returns only paths.** Since v0.2.44,
  after a run whose prompt, as handed to grok with the wrapper's suffix, is 99,977 bytes or more,
  or may @-mention a file or invoke a skill, `mcp-server/src/delegate.ts` reads that session's
  `chat_history.jsonl` (what was written during the run, or its last 8 MiB) and the
  `prompts/prompt_<N>.txt` files grok wrote — both hold the prompt — to tell whether grok cut the
  request (A59). Only a file's path and what grok's record shows it left out go into `message`;
  the prompt's text is compared, never returned, logged or written.
- **Subscription mode strips pay-as-you-go credentials.** With the default
  `GROK_BUILD_AUTH_MODE=subscription`, `XAI_API_KEY` and `GROK_CODE_XAI_API_KEY` are removed
  from the environment handed to the `grok` child process (`mcp-server/src/env.ts`,
  `buildGrokEnv`). A run with no valid session then fails loudly with `auth_error` instead of
  silently falling back to metered billing. Set `GROK_BUILD_AUTH_MODE=api` to opt into passing
  the key through; responses then report `billing: "metered_api"`.
- **Grok edits files directly; the plugin never commits.** Headless delegation requires
  `--always-approve` (`mcp-server/src/delegate.ts`), so grok works in the target `cwd` — or in an
  isolated worktree with `worktree: true`. Neither confines a write to that folder: grok's tools can
  write elsewhere unless a sandbox stops them (seen blocked only on Linux), and such a write is not in
  `filesChanged`. The plugin never commits and tells grok not to; a commit grok makes anyway is reported
  (`committed`), and a human reviews the diff. A `/grok:plan` (`grok_build_plan`) run passes deny rules
  for the shell, edits, writes and MCP tools (`--deny Bash --deny Edit --deny Write --deny MCPTool(*)`),
  so grok declines those calls even when your own allow rules (grok's config, `~/.claude/settings.json`)
  approve them; it can still read files. A `--permission-mode plan` you pass through `grok_cli` carries
  none of these rules and removes no tools. grok enforces the rules, not the plugin. `web_fetch`,
  `web_search`, image and video generation and `send_feedback` were not measured. Measured on grok
  1.0.13/1.0.30, the rules did not cover scheduled and background tools: a task a plan scheduled there ran
  when an approving run resumed that session. Since v0.2.53 every plan also passes `--disallowed-tools
  scheduler_create,scheduler_delete,scheduler_list,workflow`, and in the plans measured on 1.0.13, 1.0.30
  and 1.0.70 grok did not offer those four tools to the model (`docs/releases/v0.2.53.md`). grok enforces
  that as well, and a tool grok renamed would not be covered. It removes tools; it does not clear a
  scheduled task a session already holds — on 1.0.30 a plan that resumed a session an older plan had
  scheduled in got that task restored, with no tool left to list or delete it. If grok ever ran a denied
  call anyway, a push, a `gh` call, an
  MCP tool's effect or a write outside the folder would not show up in `planWroteFiles` or `committed`.

### Known limitation — prompts are previewed in the delegation history

`~/.grok-build/history.jsonl` records the **first 200 characters** of each delegated prompt, and
`grok_build_usage` / `grok_build_status` replay it. `redactSecrets` in
`mcp-server/src/history.ts` (the source of truth for what is covered; this is a summary) masks known
secret shapes — vendor key prefixes (xAI, OpenAI/Anthropic `sk-`, AWS, GitHub, GitLab, Slack, Stripe, Google,
npm, Hugging Face, SendGrid), JWTs, `Bearer`/`Basic` headers, `password:`/`api_key:`-style assignments (judged by the name's
last segment, so prefixed names such as `DB_PASSWORD=` count too), credentials embedded in connection
strings, a long token in the user place of a URL, and PEM private-key blocks — but **masking is a mitigation, not a guarantee**: an unrecognised
secret shape can be written to that file. Masking happens when a row is written: rows already in the file
keep the masking of the version that wrote them, and `grok_build_usage` / `grok_build_status` replay them
as stored — an upgrade does not re-mask old rows. To clear them, edit or delete the file. A row also
keeps a 200-character preview of the run's summary, masked the same way; for a `grok_cli` run that is its
output, and only when nothing was cut from it and it was read to its end — a long output keeps 4,000
characters by default (`max_chars`), and a run ended by its cap, or whose read stopped at the exit grace
while something grok started still held its stdout, can end mid-text; any such cut can fall after
a secret's name or inside a value, leaving it short of what the redactor needs to recognise it (versions
since v0.2.20 recorded cut and capped output).

Do not paste secrets into delegation prompts. A *new* secret shape that slips past the redactor
is a valid report; the file living on your own machine, with a preview of what you typed, is the
documented design.

### Known limitation — a long prompt is on disk while it runs

A prompt over a per-platform length limit (`promptFitsArgv` in `mcp-server/src/delegate.ts`; on
Windows the limit is set below what the command line can carry, and on macOS — not measured — it may
be as well) reaches grok through
`--prompt-file`: the **whole prompt, unredacted**, is written to `prompt.txt` in a private temporary
directory (`grok-prompt-*` under the OS temp folder; the directory is created by `mkdtemp`, and on POSIX
the file is `0600` — on Windows the mode is not a permission, and the file takes the temp folder's
access rules). It is deleted when the run returns, whether it succeeded or not. Deletion is best effort:
if the MCP server itself is killed mid-run, or the deletion fails (a scanner holding the file on
Windows), the file stays behind, and nothing guarantees it is cleaned up later. Shorter prompts never
touch the disk this way.

### Known limitation — grok keeps its own copies, and `--debug-file` writes credentials

What the `grok` CLI stores is outside this plugin's control. Measured on grok 1.0.44 (2026-09-30):

- For every run that gets far enough to create its session, grok keeps the **full prompt** under
  `<GROK_HOME>/sessions/`, however the prompt was passed: in a per-folder `prompt_history.jsonl`, and —
  once the request grok builds, the prompt with the block of files it @-mentions, reaches 99,977 bytes —
  also in the session's `prompts/prompt_<N>.txt`, whole: N is the turn, `prompt_0` for a new session's first
  (re-measured on grok 1.0.50, 2026-10-12: a resumed turn wrote `prompt_1`). The session's
  `chat_history.jsonl` holds the request grok built for the model: the whole prompt (measured up to 67,613
  bytes), and for a request that long only part of it and a note. A file the prompt @-mentions is kept too (of
  the first 32 it mentions — grok attaches no more, measured on grok 1.0.52) —
  its content, or a placeholder when it is too large, after the prompt in `chat_history.jsonl` (cut short
  there when grok cut the files) and whole in the prompt file (measured on grok 1.0.50 and 1.0.52,
  2026-10-13). grok calls `SetNamedSecurityInfoW` on the prompt file (seen on a new session's
  `prompt_0.txt`; it also calls it on `auth.json`, where its messages speak of owner-only permissions); on
  Windows, when the path is 260 characters or longer, that call fails, so the file keeps whatever it
  inherited — the resulting permissions were not read back (contract §1 ③). The search index
  `session_search.sqlite` holds prompt text too (seen with short prompts). Deleting the plugin's
  temporary prompt file does not take the prompt off the disk.
- grok's `--debug-file` log can record credentials **in plaintext**. Which ones depends on the
  session state and on the model: the session access token (an expired one too), a model's own key
  (from `config.toml` or `managed_config.toml`) or one it inherits from `[model_providers.<id>]`, or
  the env key `XAI_API_KEY` in api mode when it reached inference — and, with an unexpired session,
  any `Authorization` value set in `extra_headers` (`[models]`, `[model.<id>]`, or the `GROK_CONFIG`
  overlay) as well. Some runs logged none. What was measured, state by state, is in contract §10, and
  the records there do not fully agree, so treat any credential a run uses as possibly written to the
  log. Seen with synthetic credentials. The plugin never passes that flag, but `grok_cli` hands your
  arguments to grok as given, so a `grok_cli` run with `--debug-file` can write a credential into the
  file you name. Re-measured on grok 1.0.70 (2026-11-04, synthetic credentials): in all three states
  tried — an unexpired session, a model's own key with an `extra_headers` `Authorization`, and api mode's
  `XAI_API_KEY` — the log held none of them in plaintext and showed `[REDACTED]` in their place; an
  expired session was not tried. The plugin cannot tell which grok you run, so `/grok:cli` tells Claude
  not to add the flag unless you ask for it, and to put the log outside the repository when you do —
  an instruction to the model, not a check the plugin enforces.

### Known limitation — grok sent the session token to a keyless model's `base_url`

Measured on grok 1.0.70 (2026-11-05, win32, a synthetic session against local http endpoints;
contract §10): a model in grok's `config.toml` with a `base_url`, no `api_key` or `env_key` of its own
and no `model_provider` had its turn sent to that `base_url` **carrying your subscription session
token**. The plugin reads no `base_url` and says nothing about such a model:
`billingCaveat` names only models that carry a key, their own or one inherited through
`model_provider`. Other grok versions, https endpoints and models linked through `model_provider` were
not measured. The owner decided on 2026-11-05 to keep this a documented limitation rather than make
`grok_build_status` or `billingCaveat` report such a model (`docs/09-scope-and-residuals.md` §4 J). Give a
model with no key of its own a `base_url` only if you would trust that endpoint with your session token.

## Supply chain

`mcp-server/dist/index.js` and `mcp-server/dist/hook.js` are **committed esbuild bundles** — end
users execute them without ever running `npm install`, so runtime dependencies are inlined. CI
rebuilds and compares them on every pull request (`.github/workflows/ci.yml`, Linux job), which
makes a bundle that disagrees with its source a build failure rather than a silent ship.

Dependency alerts (Dependabot) and secret scanning with push protection are enabled on this
repository. Dependency vulnerabilities that are already public do not need a private report —
open a normal issue or a pull request.
