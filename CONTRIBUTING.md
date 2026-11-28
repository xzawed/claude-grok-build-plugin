# Contributing

## Branch & PR

- Default branch: `main`. The `PRIMARY` ruleset requires a PR, blocks force-push and branch
  deletion, and requires **both CI jobs green** (`mcp-server (ubuntu-latest)` and
  `mcp-server (windows-latest)`).
- `bypass_actors` is empty, so **admins cannot merge past a red CI either**. If you are blocked,
  fix the build — editing the ruleset is a deliberate act, not a workaround.
- Branch prefixes used in this repo: `feat/`, `fix/`, `docs/`, `chore/`, `audit/`, `release/`, `test/`.
- **Squash merge only.** Merge commits and rebase merges are disabled on the repository, and the
  ruleset permits `squash` alone. Merged branches auto-delete.

## MCP server (`mcp-server/`)

```bash
cd mcp-server
npm ci
npm test
npm run typecheck
npm run build   # regenerates dist/index.js + dist/hook.js (+ dist/THIRD_PARTY_NOTICES.md) — commit them
```

**Node versions.** The shipped server needs Node.js 20 or newer (`engines`, the build's `target: 'node20'`, the start
guard in `src/node-guard.ts`). The dev tools ask for a little more: vitest's vite and rolldown declare
`^20.19.0 || >=22.12.0`, so run the tests on 20.19+ (or 22.12+). CI runs the required jobs on Node 22 and a separate,
non-required job on Node 20 (`mcp-server-floor`).

**Committed bundles:** end users run `dist/` without installing deps. After any change to
`src/` **or** dependency versions that esbuild inlines, run `npm run build` and commit
`dist/`. CI fails if dist is stale. A change that reaches `dist/` is a release, and its gate
before the PR is "Release" step 2 below (it adds `accept-release --repo`).

**When adding an MCP tool:** register it in `src/server.ts`, document in `docs/04`, add the
name to `test/tool-surface.test.ts` (`EXPECTED_MCP_TOOLS`, and bump the
`EXPECTED_MCP_TOOLS.length` count assertion beside it), rebuild `dist/`, and bump
`.claude-plugin/plugin.json` + `mcp-server/package.json` versions together (lock tested
in `plugin-surface.test.ts`).

### Critical: `hooks/hooks.json` schema (do not regress)

Claude Code plugin load **fails entirely** if `hooks/hooks.json` uses the bare event shape:

```json
{ "PreToolUse": [ ... ] }   // ❌ invalid for plugins → Status: failed to load → no /grok:* commands
```

Required (same as official plugins such as railway / security-guidance):

```json
{
  "description": "…",
  "hooks": {
    "PreToolUse": [ ... ]
  }
}
```

After any `hooks/` change, run `npm test` (see `hooks-contract.test.ts`) and, if `claude` CLI is available:

```bash
claude plugin validate ./   # or path to install cache
claude plugin list          # grok@… must show Status: enabled
```

## Release

**Tag and cut the GitHub release immediately after the squash-merge — not "later".** The
marketplace source is `./` and the plugin cache is keyed by version
(`~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/`), so in the window between the merge
and the tag, anyone installing caches a bundle under a version number that has no release. Not
hypothetical: `v0.2.12` was declared on `main`, never tagged, and had to be abandoned rather than
reused — `docs/releases/v0.2.13.md` and root `CLAUDE.md`.

**1. Move the version everywhere it is declared.** Derived from the tests that fail on drift:

| File | Guarded by |
|---|---|
| `mcp-server/package.json` | source of truth — every other check reads its `version` |
| `.claude-plugin/plugin.json` | `plugin-surface.test.ts` "plugin.json version matches mcp-server/package.json" |
| `mcp-server/src/version.ts` | `handoff-version.test.ts` — the `return '<version>';` fallback literal |
| `docs/releases/v<version>.md` | `handoff-version.test.ts` — the file must exist, and fit a GitHub release body with CRLF line endings (GitHub refuses one over 125,000 characters, and step 3 below runs after the tag is pushed). Link anything moved out by an absolute URL — a release page resolves relative links against the repository root. A `#<number>` in the body becomes a link to that PR or issue: write any other number (a Dependabot alert, say) without the `#` (no test checks this — read the rendered release page) — v0.2.41's "#31–#33" first linked to unrelated PRs |
| `CLAUDE.md` | `handoff-version.test.ts` — must contain the version string |
| `docs/09-scope-and-residuals.md` | `handoff-version.test.ts` — must contain the version string |

Three more sites used to carry it with no test behind them, and "this list is the only thing that
catches them" turned out to be false twice: at v0.2.26 the lockfile was still on `0.2.24` (so
v0.2.25 had missed it too) and `docs/03-plugin-spec.md` on `0.2.23`. They are guarded now —
`handoff-version.test.ts` "version sites CONTRIBUTING lists but nothing enforced" asserts
`mcp-server/package-lock.json` (both root `version` and `packages[""].version`),
`docs/03-plugin-spec.md` (it embeds the `plugin.json` example including its `version`), and a
`CHANGELOG.md` entry naming the version. A checklist a human re-reads every time is not a guard.

⚠️ **`src/version.ts` lives under `src/`, so a version bump is a source change.** Run
`npm run build` and commit **both** `dist/index.js` and `dist/hook.js` — esbuild inlines the
fallback literal into each, so CI's dist check fails without a rebuild and the last-resort
fallback would still report the old number.

**2. Gates, before opening the PR:**

```bash
cd mcp-server && npm ci && npm test && npm run typecheck && npm run build
cd .. && node .claude/tools/accept-release.mjs --repo   # the grading step 4 runs, on the PR's bundle
```

Grade the rebuilt bundle before the PR, not only after the release: a dependency the bundle
inlines can change what the grader reads. Measured in v0.2.41: moving the bundled MCP SDK from
1.29.0 to 1.32.1 brought 1.30.0's reworded argument-validation errors, and the A21 check — which
looked for the old wording — failed all nine tools while every one still refused the unknown key. Found here, it was a harness fix in
the same PR; found after the tag, it would have been a failed acceptance of a shipped bundle.

**3. Tag and release, immediately after the squash-merge:**

```bash
git checkout main && git pull
git tag -a v<version> -m "v<version> — <headline>"   # annotated, like every tag since v0.2.9
git push origin v<version>
notes=$(mktemp) && git show v<version>:docs/releases/v<version>.md > "$notes" && \
  gh release create v<version> --title "v<version> — <headline>" --notes-file "$notes"
```

Both halves are required: `check-release-tag.mjs` reports a problem for a tag with no published
release, because a tag alone is invisible on the Releases page that `docs/09` sends people to.

The notes go up from the tag's own bytes, not from the checkout's copy. On Windows, a checkout with `core.autocrlf=true`
holds the notes file as CRLF, and `--notes-file` uploads a file as it is. The body would then differ from the tag's blob
by a CR on every line; v0.2.57's went up with 178. Since v0.2.52, the acceptance record checks that the body equals the
tag's file byte for byte (`docs/09` §5).

The last two lines are one chained command. If `git show` fails (a mistyped version, or no notes in the tag), nothing is
published. Without the chain, `gh` would publish the empty file `mktemp` made.

Run the block in a POSIX shell (Git Bash on Windows). Windows PowerShell 5.1's `>` re-encodes what it writes, and gives
CRLF again. By default it writes UTF-16LE with a BOM. Where `$PSDefaultParameterValues` sets `Out-File:Encoding`, it uses
that encoding instead (UTF-8 with a BOM on this maintainer's machine).

**4. Verify:**

```bash
# the tag and the release both exist
node mcp-server/scripts/check-release-tag.mjs
# ok: 0.2.18 is tagged and released as v0.2.18
```

Then accept the release against the bundle a user actually runs:

```bash
node .claude/tools/accept-release.mjs --repo    # before the install has caught up
node .claude/tools/accept-release.mjs           # after marketplace update + plugin update
```

Its servers and hooks start where grok cannot be found, so it spends no subscription quota, on
old bundles too, and its verdicts do not depend on whether grok is installed (what was measured:
the tool's header); it exits non-zero on a stale cache. Both make it safe to repeat on any
machine. Run it BEFORE the GUI checklist — a running Claude Code session holds the MCP
process it started with, so clicking through the GUI right after an update grades the OLD
bundle. Reasoning and the remaining human step: `docs/09` §5.

`check-release-tag.mjs` is **not** part of `npm test`. `.github/workflows/release-tag-check.yml` runs it on a daily
schedule and on `workflow_dispatch` only — never on push/PR, because the commit declaring the
version legitimately lands before the tag, so a PR-time check would redden every release PR.

**5. Manual acceptance.** Run the GUI checklist in `docs/09-scope-and-residuals.md` §5 and record
the result there. For a routine release the short form is its step 2: `/grok:status` →
`serverVersion` must equal `mcp-server/package.json`, in a session started after the update, read together
with the two conditions §5b sets beside it (the cache's newline-normalized sha256 against the tag blob, and that
session process's own start time) — the version the process reports is not enough on its own. If `serverVersion` does not
match, the marketplace clone is stale (`autoUpdate: false` — update the clone first) or the session is
holding the old process, which needs a Claude Code restart.

## Dependabot

Lockfile-only PRs **can** fail **Verify dist is up to date**, because esbuild inlines runtime
dependencies into the committed bundle — a dependency bump changes `dist/index.js` without
touching a single source file (observed in PR #27, `fast-uri` 3.1.3 → 3.1.4, and again in
PR #49, 3.1.4 → 3.1.5). But **it is per package**: only deps that actually reach the bundle
matter. Check before rebuilding:

```bash
grep -c "node_modules/<pkg>" mcp-server/dist/index.js   # 0 → not inlined, merge as-is
```

Since MCP SDK v2 (2.4.0, measured 2026-11-28) the `node_modules/` packages in the bundle are
`@modelcontextprotocol/server`, `@modelcontextprotocol/core` and `zod`. `ajv`, `fast-uri` and four more
are vendored inside the SDK's own published files: they are not in `node_modules` or the lockfile, so the
lockfile cannot move them and neither Dependabot nor `npm audit` sees them — an advisory against one
reaches this bundle, and leaves it, only with an SDK release (`dist/THIRD_PARTY_NOTICES.md` lists them
with their versions, to check an advisory against). Under SDK v1 (measured 2026-08-08) `fast-uri` was inlined from `node_modules` and
`ip-address` was not — PR #48 passed the dist check with a lockfile-only diff.

**Ownership: when a rebuild is needed, a human never runs it. The agent landing the change does.**
**A rebuild that changes `dist/` is a release:** the bundle reaches users and the plugin cache is
keyed by version, so the same PR bumps every version site and the tag follows the merge ("Release"
above). Do it on your own branch, not the Dependabot PR's branch, so that the PR and its commits
describe the release. Not doing so has a record: PR #49 rebuilt on the Dependabot branch, and
`main` carried the new bundle under the old version until PR #51 released it as v0.2.6. Nothing
automated catches that: CI's dist check only compares `dist/` with a fresh build, and
`check-release-tag.mjs` only asks whether the declared version has a tag and a release. Dependabot
closed its own PR once `main`'s lockfile had the fixed dependency (#74, after #75); if it stays
open, close it.

```bash
git fetch origin && git switch -c release/v<version> origin/main
git fetch origin pull/<N>/head && git cherry-pick -n <commit>   # Dependabot's own commit only
cd mcp-server && npm ci && npm run build
git diff --exit-code -- dist/   # from mcp-server/: non-zero means the bump reaches the bundle
# then every version site and the gates ("Release" steps 1–2, accept-release --repo included),
# and commit what the build changed under dist/: both bundles, and THIRD_PARTY_NOTICES.md
# too when the bump moved a bundled package's version
```

If the cherry-pick does not apply cleanly, discard it with `git reset --hard origin/main`
(`git cherry-pick --abort` cannot: after `-n` it reports no cherry-pick in progress), comment
`@dependabot rebase` on the PR, then fetch again and cherry-pick the new commit. Regenerating the
lockfile yourself runs into the npm 10.9.3 trap in root `CLAUDE.md` — use `npx npm@11` and compare
the runtime dependencies before and after.

If the rebuilt `dist/` is unchanged (`git diff` empty), the bump does not reach users: merge the
Dependabot PR as it is (its dist check is green) and delete your branch, with no version bump.

**On Windows, `git status` lies about `dist/` after a build.** `core.autocrlf=true` rewrites the
checkout to CRLF while esbuild writes LF, so a rebuild that changed nothing still shows
`M mcp-server/dist/index.js`. **`git diff` is the authority** — empty output means there is
nothing to commit. (Same reason CI's dist check is Linux-only.)

The human reviews and merges; the tag and release follow at once ("Release" step 3). See
`.claude/skills/maintainer-preflight`.

Scheduled **version** updates are deliberately off — there is no `.github/dependabot.yml`,
so only security updates arrive. Turning them on would produce a standing stream of PRs
carrying ~805KB bundle diffs for someone to review.

### Why this is not automated in CI

Considered and rejected (2026-07-29). A workflow that rebuilds and pushes to the Dependabot
PR branch needs a write-capable token on a **public** repo, and
[a push made with `GITHUB_TOKEN` does not trigger new workflow runs][gh-trigger] — so the
final tree would go unverified unless a GitHub App or PAT is added on top. That is a standing
security surface bought to eliminate a chore that has occurred once in six months. Assigning
the rebuild to agents costs nothing and satisfies the same goal. Revisit only if dependency
PR volume rises materially. A rebuild that changes `dist/` is a release (above), so such a workflow
would also have to bump every version site on its own branch — pushing only the rebuild to the
Dependabot branch is the PR #49 failure.

[gh-trigger]: https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow

## Packaging boundary (what ships to users)

Everything under root `skills/`, `agents/`, `hooks/`, `commands/` is **shipped** to end users
when the plugin is installed. Maintainer-only guidance must never go there — it would land in
end-user context.

Maintainer-only content lives in `.claude/skills/`:

| Skill | Use it |
|---|---|
| `.claude/skills/repo-scope` | Before answering "what's next" or opening an unrequested PR — enforces the `docs/09` scope rule |
| `.claude/skills/maintainer-preflight` | Before claiming done or committing — test, typecheck, committed-bundle rule |

`plugin-surface.test.ts` pins the shipped `skills/` directory to the end-user set, so a
maintainer skill added in the wrong place fails CI.

## Docs SSOT

| Topic | Source |
|---|---|
| Now / next | root `CLAUDE.md` |
| How work is performed and verified | root `CLAUDE.md` (the steps and traps); `docs/11-maintainer-playbook.md` (their reasons, the Grok review recipe) |
| Product why | `docs/00-product-vision.md` |
| Phases | `docs/06-roadmap.md` |
| History | `CHANGELOG.md` — an index, one line per entry pointing at its source; the entries moved out on 2026-10-09 and 2026-11-28, in full, under `docs/history/` (frozen) |
