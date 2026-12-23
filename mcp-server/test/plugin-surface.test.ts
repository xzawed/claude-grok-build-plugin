/**
 * Repo-root plugin packaging surface (commands/skills/agents) — keeps first-mile
 * assets discoverable and frontmatter valid.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEDIA_DISALLOWED_TOOLS_ARGS, PLAN_DISALLOWED_TOOLS_ARGS } from '../src/delegate.js';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Frontmatter reader that understands YAML block scalars (`key: >` / `key: |`).
 *
 * The line-by-line parseFrontmatter below returns ">" for a folded value: its regex captures
 * only the rest of the `description: >` line, and the indented continuation lines never match.
 * Every SHIPPED skill/agent writes its description that way, so a length check built on that
 * helper would assert on ">" and pass no matter what the file said. Measured 2026-09-03.
 */
export function parseFrontmatterFolded(md: string): Record<string, string> {
  const text = md.replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) return {};
  const end = text.indexOf('\n---\n', 4);
  if (end < 0) return {};
  const lines = text.slice(4, end).split('\n');
  const out: Record<string, string> = {};
  for (let i = 0; i < lines.length; i++) {
    const m = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const [, key, rest] = m;
    const trimmed = rest.trim();
    if (trimmed !== '>' && trimmed !== '|' && trimmed !== '>-' && trimmed !== '|-') {
      out[key] = trimmed;
      continue;
    }
    // Block scalar: consume the indented lines that follow.
    const parts: string[] = [];
    while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) {
      parts.push(lines[i + 1].trim());
      i += 1;
    }
    out[key] = parts.join(trimmed.startsWith('>') ? ' ' : '\n');
  }
  return out;
}

function parseFrontmatter(md: string): Record<string, string> {
  // Normalize CRLF (Windows checkouts) so --- fences match.
  const text = md.replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) return {};
  const end = text.indexOf('\n---\n', 4);
  if (end < 0) return {};
  const block = text.slice(4, end);
  const out: Record<string, string> = {};
  for (const line of block.split('\n')) {
    const m = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

// AUDITED BY GROK 2026-09-23. Claim put to it, over build.mjs and package.json together: "this
// project has a minimum runtime version, and the manifest does not state it." Verdict True — the
// floor was set only by the bundler's `target`, and the manifest had no `engines` field at all.
// Grok also ruled out the near-miss: `@types/node` is a devDependency range, not a runtime version.
//
// This matters more here than in an ordinary package. End users receive the BUILT files and run
// them on whatever node they already have — nothing installs dependencies at the install site, so
// no tooling ever reads `engines` on their behalf. Declaring it does not protect them; it makes the
// floor reviewable, which is the repo's own rule for where a minimum runtime lives. The protection
// is that the two numbers can no longer drift apart silently.
describe('runtime floor is stated once and agrees with the bundle', () => {
  it('package.json engines matches build.mjs target', () => {
    const pkg = JSON.parse(readFileSync(join(repoRoot, 'mcp-server/package.json'), 'utf8')) as {
      engines?: { node?: string };
    };
    const build = readFileSync(join(repoRoot, 'mcp-server/build.mjs'), 'utf8');
    const target = /target:\s*'node(\d+)'/.exec(build)?.[1];
    expect(target, 'build.mjs no longer states a node target').toBeTruthy();
    expect(pkg.engines?.node, 'package.json declares no engines.node — the floor is unstated').toBeTruthy();
    expect(
      pkg.engines!.node!.includes(target!),
      `engines.node (${pkg.engines?.node}) and build.mjs target (node${target}) disagree`,
    ).toBe(true);
  });

  // MCP 2.0 plan, Task 2.5: a floor nothing runs on is a claim, not a floor. CI runs the suite on it in a job of its
  // own — the branch ruleset requires `mcp-server (ubuntu-latest)` and `mcp-server (windows-latest)` by name, and a
  // node axis in that job's matrix would give both ubuntu runs one check name.
  it('CI runs the suite on the floor, beside the two required checks', () => {
    const pkg = JSON.parse(readFileSync(join(repoRoot, 'mcp-server/package.json'), 'utf8')) as { engines: { node: string } };
    const floor = /(\d+)/.exec(pkg.engines.node)?.[1];
    const ci = readFileSync(join(repoRoot, '.github/workflows/ci.yml'), 'utf8').replace(/\r\n/g, '\n');
    const jobs = ci.slice(ci.indexOf('\njobs:\n')).split(/\n(?=  [a-z0-9-]+:\n)/).slice(1);
    const onFloor = jobs.filter((j) => j.includes(`node-version: "${floor}"`));
    expect(onFloor, `no CI job runs on node ${floor}`).toHaveLength(1);
    expect(onFloor[0]).toContain('run: npm test');
    expect(onFloor[0]).toContain('run: npm run typecheck');
    const required = jobs.find((j) => j.startsWith('  mcp-server:\n'));
    expect(required).toContain('name: mcp-server (${{ matrix.os }})');
    expect(required).toContain('os: [ubuntu-latest, windows-latest]');
    expect(required).not.toContain(`node-version: "${floor}"`);
  });
});

describe('plugin surface', () => {
  it('every commands/*.md has description frontmatter', () => {
    const dir = join(repoRoot, 'commands');
    const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
    expect(files.length).toBeGreaterThanOrEqual(20);
    // First-mile + collab path commands must exist
    for (const required of [
      'setup.md', 'tour.md', 'delegate.md', 'route.md', 'resume.md', 'review.md', 'usage.md', 'status.md',
    ]) {
      expect(files).toContain(required);
    }
    for (const f of files) {
      const fm = parseFrontmatter(readFileSync(join(dir, f), 'utf8'));
      expect(fm.description, f).toBeTruthy();
      expect(fm.description.length, f).toBeGreaterThan(8);
    }
  });

  it('skills and agent definitions exist', () => {
    expect(existsSync(join(repoRoot, 'skills/grok-first-mile/SKILL.md'))).toBe(true);
    expect(existsSync(join(repoRoot, 'skills/grok-routing/SKILL.md'))).toBe(true);
    expect(existsSync(join(repoRoot, 'agents/grok-worker.md'))).toBe(true);
  });

  it('/grok:delegate states the full collaboration contract', () => {
    const text = readFileSync(join(repoRoot, 'commands/delegate.md'), 'utf8');
    for (const token of [
      'grok_build_status', 'billingMismatch', 'grok_build_route',
      'nextAction', 'worktree', '/grok:review',
    ]) {
      expect(text, `commands/delegate.md must mention ${token}`).toContain(token);
    }
  });

  // v0.2.33: the field only helps if the surfaces that print `billing` also print it. Pinned where
  // the user reads billing after a status, delegate, plan or verify call — and each must say not to
  // stop on it (the owner's decision: warn, never block). The first version listed seven files; the
  // docs review found the first-mile and preset surfaces missing, which are exactly where a new user
  // checks "subscription". Left out on purpose: usage.md (history never carries the field), route.md
  // (shows no billing) and the grok_cli commands (grok_cli is outside the feature's scope).
  it('every surface that shows billing also shows billingCaveat, without stopping on it', () => {
    for (const rel of [
      'commands/status.md', 'commands/delegate.md', 'commands/plan.md', 'commands/verify.md',
      'commands/review.md', 'commands/tour.md', 'commands/setup.md', 'commands/tests.md',
      'commands/boilerplate.md', 'commands/migrate.md', 'commands/resume.md',
      'agents/grok-worker.md', 'skills/grok-routing/SKILL.md', 'skills/grok-first-mile/SKILL.md',
    ]) {
      const text = readFileSync(join(repoRoot, rel), 'utf8');
      expect(text, `${rel} must mention billingCaveat`).toContain('billingCaveat');
      expect(text, `${rel} must say the caveat does not stop the run`).toMatch(/do not stop|not a reason to stop|without stopping/i);
    }
  });

  // A35 (v0.2.34): grok resolves a relative GROK_HOME against the folder it runs in, so a readiness
  // check answers for whatever folder it is given — none means the MCP server's own. The first
  // version of this change updated eight surfaces and missed setup, tour and the first-mile skill;
  // the docs review found them. Pinned on the FIRST line that names the tool, where the call is
  // described. status.md is left out on purpose: its `cwd` also filters the usage it shows, so it
  // shows grokHomeNote instead of narrowing the dashboard.
  it('every surface that checks readiness passes the absolute cwd it will work in', () => {
    for (const rel of [
      'commands/delegate.md', 'commands/verify.md', 'commands/tests.md', 'commands/boilerplate.md',
      'commands/migrate.md', 'commands/resume.md', 'commands/setup.md', 'commands/tour.md',
      'agents/grok-worker.md', 'skills/grok-routing/SKILL.md', 'skills/grok-first-mile/SKILL.md',
    ]) {
      // The instructions, not the frontmatter (v0.2.37: the worker's `tools:` line names every grok tool).
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\r\n/g, '\n');
      const lines = (text.startsWith('---\n') ? text.slice(text.indexOf('\n---\n', 4) + 5) : text).split('\n');
      const at = lines.findIndex((l) => l.includes('grok_build_status') || l.includes('grok_auth_check'));
      expect(at, `${rel} must call a readiness tool`).toBeGreaterThanOrEqual(0);
      expect(`${lines[at]} ${lines[at + 1] ?? ''}`, `${rel} must pass the cwd with that call`).toContain('`cwd`');
    }
    for (const rel of ['commands/status.md', 'commands/setup.md', 'commands/tour.md']) {
      expect(readFileSync(join(repoRoot, rel), 'utf8'), `${rel} must show grokHomeNote`).toContain('grokHomeNote');
    }
  });

  // A122: grok login writes to the file GROK_AUTH_PATH names only when the terminal has that variable too, so "run
  // `grok login`" alone sends a user whose terminal lacks it round in a circle: signed in at home, refused again.
  it('the sign-in guidance names GROK_AUTH_PATH and the terminal it must be set in (A122)', () => {
    for (const rel of ['commands/setup.md', 'commands/login.md', 'commands/logout.md']) {
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ');
      expect(text, rel).toMatch(/`GROK_AUTH_PATH`[^.]*same value in the terminal/);
      expect(text, `${rel} must say a bad value comes first`).toMatch(/fix (?:that|it) first/);
    }
    // The note may be about either variable (A110), so the words around it must not say it is GROK_HOME's.
    for (const rel of ['commands/setup.md', 'commands/status.md', 'commands/tour.md', 'skills/grok-first-mile/SKILL.md']) {
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ');
      expect(text, rel).toMatch(/`grokHomeNote`.{0,120}`GROK_HOME` or `GROK_AUTH_PATH`/);
    }
  });

  it('routing skill warns about the un-gated grok_cli bypass and billingMismatch', () => {
    const text = readFileSync(join(repoRoot, 'skills/grok-routing/SKILL.md'), 'utf8');
    expect(text, 'routing skill must warn about grok_cli edits').toContain('grok_cli');
    expect(text, 'routing skill must mention billingMismatch').toContain('billingMismatch');
  });

  it('internal maintainer skills live under .claude/ with valid frontmatter', () => {
    for (const name of ['repo-scope', 'maintainer-preflight']) {
      const p = join(repoRoot, '.claude/skills', name, 'SKILL.md');
      expect(existsSync(p), p).toBe(true);
      const fm = parseFrontmatter(readFileSync(p, 'utf8'));
      expect(fm.name, name).toBe(name);
      expect(fm.description, name).toBeTruthy();
      expect(fm.description.length, name).toBeGreaterThan(40);
    }
  });

  it('maintainer-preflight triggers a rebuild on lockfile changes, not just src/', () => {
    // esbuild bundles runtime deps into dist/, so a lockfile-only bump changes the
    // committed bundle (observed: PR #27). A skill keyed solely on src/** would skip it.
    const text = readFileSync(join(repoRoot, '.claude/skills/maintainer-preflight/SKILL.md'), 'utf8');
    expect(text, 'preflight must name the lockfile as a rebuild trigger').toContain('package-lock.json');
  });

  it('shipped skills/ holds only end-user skills — maintainer content belongs in .claude/', () => {
    const entries = readdirSync(join(repoRoot, 'skills'), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    expect(entries).toEqual(['grok-first-mile', 'grok-routing']);
  });

  it('plugin.json version matches mcp-server/package.json', () => {
    const plugin = JSON.parse(readFileSync(join(repoRoot, '.claude-plugin/plugin.json'), 'utf8')) as {
      version: string;
    };
    const pkg = JSON.parse(readFileSync(join(repoRoot, 'mcp-server/package.json'), 'utf8')) as {
      version: string;
    };
    expect(plugin.version).toBe(pkg.version);
    expect(plugin.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  // ── Audit 3, 2026-09-03. The three SHIPPED surface files were checked by existsSync alone,
  // while the two internal .claude/ skills got name + description validation. The gap was not
  // an oversight about which files matter — it is that all three shipped files use a folded
  // scalar, which the original helper cannot read.
  it('shipped skills and agent carry real name/description frontmatter', () => {
    const surface = [
      ['skills/grok-first-mile/SKILL.md', 'grok-first-mile'],
      ['skills/grok-routing/SKILL.md', 'grok-routing'],
      ['agents/grok-worker.md', 'grok-worker'],
    ] as const;
    for (const [rel, name] of surface) {
      const fm = parseFrontmatterFolded(readFileSync(join(repoRoot, rel), 'utf8'));
      expect(fm.name, rel).toBe(name);
      expect(fm.description, rel).toBeTruthy();
      expect(fm.description, `${rel}: folded scalar left unread`).not.toBe('>');
      expect(fm.description.length, rel).toBeGreaterThan(40);
    }
  });

  // v0.2.37 (the 2026-09-25 audit): the shipped prompts that report a delegation's result never read `committed`
  // (outside /grok:plan) or `resumedCwd` — a run in which grok committed, or one that ran in another folder, was
  // reported like any other.
  // Round 1 of the v0.2.37 pre-merge review: the list was written by hand and left out /grok:tour and /grok:setup, which
  // run a delegation too; and `/`committed`/` matched the routing skill's older "no `committed` check" sentence, so the
  // skill passed without the instruction. The list is every shipped surface that runs a delegation, and each must carry
  // the instruction itself: what `committed: true` means and that an absent one was not checked.
  // Round 2: "could not be checked" was matched anywhere in the file, and the billingCaveat sentence ("or could not be
  // checked") satisfied it — /grok:plan shipped with no word on an absent `committed`, and a prompt rewritten to say
  // "absent means no commit" stayed green. It must now be the sentence about an absent `committed`. And nothing pinned
  // the folder the notice names: the old folderless `git reset --soft HEAD~1` passed every guard.
  const shippedSurfaces = () => [...readdirSync(join(repoRoot, 'commands')).map((f) => `commands/${f}`),
    ...readdirSync(join(repoRoot, 'skills')).map((d) => `skills/${d}/SKILL.md`),
    ...readdirSync(join(repoRoot, 'agents')).map((f) => `agents/${f}`)];
  const mentionsADelegation = (text: string) => /grok_build_(delegate|verify|plan)\b|\/grok:(delegate|verify|plan)\b/.test(text);
  const REPORTS_A_RESULT = ['commands/boilerplate.md', 'commands/delegate.md', 'commands/migrate.md', 'commands/plan.md',
    'commands/resume.md', 'commands/review.md', 'commands/setup.md', 'commands/tests.md', 'commands/tour.md',
    'commands/verify.md', 'skills/grok-routing/SKILL.md', 'agents/grok-worker.md'];
  // Surfaces that name a delegation tool without running one and reporting its result — each with the reason.
  const POINTS_ONLY: Record<string, string> = {
    'commands/cli.md': 'a passthrough — it points at /grok:delegate for edits and reports grok_cli output, not a delegation',
    'commands/import.md': 'explains that there is no import and points at /grok:resume',
    'commands/route.md': 'recommends only — on a human gate it names the plan and asks, it does not run it (A89)',
    'commands/sessions.md': 'lists sessions and points at /grok:resume',
    'commands/usage.md': 'summarises the history file; it runs nothing',
  };
  it('every surface that runs a delegation says what committed means, and that an absent one was not checked', () => {
    // A new shipped surface that names a delegation tool must be classified — the hand-written list missed two.
    const unclassified = shippedSurfaces().filter((rel) => mentionsADelegation(readFileSync(join(repoRoot, rel), 'utf8'))
      && !REPORTS_A_RESULT.includes(rel) && !(rel in POINTS_ONLY));
    expect(unclassified, 'classify it in REPORTS_A_RESULT or POINTS_ONLY').toEqual([]);
    for (const rel of REPORTS_A_RESULT) {
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ');
      expect(text, `${rel}: what committed: true means`).toMatch(/(\*{0,2}`committed`\*{0,2} (is|set to) `true`|`committed: true`)/);
      expect(text, `${rel}: an absent committed was not checked`)
        .toMatch(/(`committed`\*{0,2} is absent|absent \*{0,2}`committed`\*{0,2})[^.]*could not be checked/);
      expect(text, `${rel}: the notice names the folder`).toMatch(/names the folder/);
      // Round 3: the denylist knew two spellings (`HEAD~1`, `git show HEAD`); `HEAD^`, `git show --stat HEAD` or
      // `git log -p -1` in the project passed. Round 4: `@~1`, `HEAD@{1}`, `ORIG_HEAD`, `git revert HEAD` and
      // `git -C .` passed that. It rejects those spellings and any backticked git show/log/reset/revert without -C —
      // it reads spellings, not meaning: a folderless command in a fenced block or plain prose is not seen, which is why
      // each surface must also say where the commands run. `@~`/`@^` count only where no name character precedes the
      // `@` — `name@~` is not a revision, so npm ranges (`lodash@^4`) pass. EVERY `@{` is rejected: `<ref>@{1}`,
      // `@{u}`, `main@{yesterday}` and even a spaced `@{ 1 }` are revisions (round 5 narrowed this to spare PowerShell
      // hashtables and round 6 re-blocked only numeric reflogs; both let real undos through). So a PowerShell `@{ … }`
      // in a surface fails this guard on purpose — write it another way.
      expect(text, `${rel}: a folderless undo`).not.toMatch(
        /(HEAD|(?<![\w-])@)[~^]|@\{|ORIG_HEAD|`git (?!-C )[^`]*\b(show|log|reset|revert)\b|git -C \.(?![\w/.])/);
      expect(text, `${rel}: where the commands run`).toMatch(/never run those commands in another folder|only there|in that folder only/);
      expect(text, `${rel}: diff/apply do not carry a commit`).not.toMatch(/apply carries/);
    }
    // The one surface that spells the command out spells it as the notice does — in single quotes.
    expect(readFileSync(join(repoRoot, 'commands/review.md'), 'utf8')).toContain("git -C '<folder>'");
    // Round 3: round 2 fixed /grok:plan telling the agent to relay a FAILED plan's message as the reason the write
    // check could not run (it is the failure's own text), and nothing guarded it — the a4005a3 paragraph passed.
    const plan = readFileSync(join(repoRoot, 'commands/plan.md'), 'utf8').replace(/\s+/g, ' ');
    expect(plan).toMatch(/on a failed ending the `message` starts with the failure's own text, which is not the reason/);
    expect(plan, 'round 4: the rule itself, not only its premise').toMatch(/so do not present it as the reason/);
    expect(plan).not.toMatch(/`message`[^.]*gives the reason/);
    for (const rel of ['commands/delegate.md', 'commands/resume.md', 'commands/verify.md', 'commands/plan.md',
      'commands/review.md', 'skills/grok-routing/SKILL.md', 'agents/grok-worker.md']) {
      expect(readFileSync(join(repoRoot, rel), 'utf8'), `${rel} must check resumedCwd`).toContain('resumedCwd');
    }
  });

  // A59 (docs/10): a completed result can carry a `message` that is no commit notice — grok's request to the model left
  // out part of the prompt or of what grok added to it. Every surface showed a completed run's `message` only when
  // `committed` was true, so that warning would have reached no one. Each must show a completed result's message
  // whenever it has one.
  it('every surface that runs a delegation shows a completed result\'s message whenever it carries one', () => {
    for (const rel of REPORTS_A_RESULT) {
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ');
      expect(text, `${rel}: a completed result's message is shown whenever there is one`)
        .toMatch(/completed result can also carry a `message`[^.]*show it whenever there is one[^.]*was too long for grok/);
      // Review round 9: a short prompt whose @-mentioned files grok cut was neither long nor cut.
      expect(text, rel).not.toMatch(/very long prompt/);
      // Review round 13: what grok adds to the prompt and counts with it is a skill's block too, not only attached files.
      expect(text, `${rel}: what made the request long`)
        .toMatch(/the prompt, with any files it @-mentions or skill it invokes, was too long for grok/);
      // Review round 1: "only its beginning and end reached the model" claimed a loss the server states only from grok's
      // own record — when grok handed the model the file, the model may have read the rest. Round 7: nor "sent the
      // model" — grok records the request it built, and a refused session on 1.0.52 never sent it. Round 8: nor "only the
      // beginning and the end" — grok also cuts the end of the files a prompt @-mentions, keeping the prompt whole.
      expect(text, `${rel}: what grok left out of its request, not what reached the model`)
        .toMatch(/its request to the model left out part of the prompt or of what grok added to it/);
      expect(text, rel).not.toMatch(/only the beginning and the end/);
      expect(text, rel).not.toMatch(/reached the model|\bsent the model/);
    }
    // The orchestrator loop external consumers copy (docs/07 keeps one copy, the routing skill points at it) relays a
    // completed result's message too — the two branches before it cover a failed run and a commit.
    const loop = readFileSync(join(repoRoot, 'examples/orchestrator-consumer.md'), 'utf8');
    expect(loop).toContain('if (result.status === "completed" && result.committed !== true && result.message) notifyHuman(result.message);');
    expect(loop.replace(/\s+/g, ' ')).toMatch(/a completed result's `message` to a human/);
    // Review round 9: its comments are copied too — none may say only the prompt's middle, or a long prompt, is cut.
    expect(loop).not.toMatch(/very long prompt|the middle of the task/);
    // Review round 14: its glosses — the notes, the plan gate and the loop's comment — say what the shipped prompts say.
    const glosses = loop.replace(/\n\s*\/\/ ?/g, ' ').replace(/\s+/g, ' ');
    expect(glosses.match(/the prompt, with any files it @-mentions or skill it invokes, was too long for grok/g)).toHaveLength(2);
    expect(glosses.match(/left out part of the prompt or of what grok added to it/g)).toHaveLength(3);
  });

  // …and billingMismatch describes HISTORY (status.ts): it stays true while metered rows remain, so a surface that
  // said "stop" on it stopped every later delegation (skills/grok-routing and the worker did). Round 1: the check read
  // only from the flag's name to the next period, so a stop written before the name, or a synonym, passed. It reads the
  // whole sentence now, and the synonyms.
  it('no shipped surface stops on billingMismatch', () => {
    for (const rel of shippedSurfaces()) {
      const sentences = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z*`(])/);
      for (const s of sentences.filter((x) => x.includes('billingMismatch'))) {
        expect(s, rel).not.toMatch(/(?<!not |never |Do not |do not )\b(stop|halt|refuse|block|abort)\b/i);
      }
    }
  });

  // …and the orchestrator guide reviewed `worktreePath` before `resumedCwd` (round 2 of the pre-merge review). resumedCwd
  // is set only when the session's folder is not the one grok started in, and --resume overrides --cwd: a worktree run
  // that resumes such a session leaves the worktree untouched.
  it('the orchestrator guide reviews resumedCwd before worktreePath', () => {
    expect(readFileSync(join(repoRoot, 'examples/orchestrator-consumer.md'), 'utf8'))
      .toContain('result.resumedCwd ?? result.worktreePath ?? task.cwd');
    expect(readFileSync(join(repoRoot, 'docs/07-orchestrator-integration.md'), 'utf8').replace(/\s+/g, ' '))
      .toContain('`resumedCwd` → `worktreePath` → 요청한 `cwd`');
  });

  // A89 (v0.2.67): /grok:route is described as "no execution", and its body said to run the plan first — a real grok run
  // (billing, p50 300 s, not guaranteed read-only) on exactly the unclear tasks people route. The command now names the
  // plan and asks; the routing skill splits step 2 so only a turn that already asked for Grok plans without a question.
  it('/grok:route asks before a plan instead of running one, and the skill says when to ask', () => {
    const route = readFileSync(join(repoRoot, 'commands/route.md'), 'utf8').replace(/\s+/g, ' ');
    expect(route).toContain('(no execution)');
    expect(route).not.toMatch(/run \*\*plan first\*\*/);
    expect(route).toContain('do **not** call `grok_build_plan`');
    expect(route).toContain('do **not** follow `nextAction.instruction`');
    expect(route).toMatch(/is a real Grok run \(it carries `billing`.*not guaranteed read-only, ask whether to run it, and stop/);
    const skill = readFileSync(join(repoRoot, 'skills/grok-routing/SKILL.md'), 'utf8').replace(/\s+/g, ' ');
    expect(skill).toContain('`/grok:route` is only this step: it recommends and stops.');
    expect(skill).toMatch(/follow that agent's rule 3/);
    // Grok's refutation: the worker bullet and the /grok:delegate bullet can both apply — the first that applies wins.
    expect(skill).toContain('Use the first of these that applies:');
    expect(skill).toMatch(/Then wait for approval before any edit tool — step 3 runs only after that approval\./);
    expect(skill).toMatch(/\*\*Otherwise ask and stop\*\*.*is not guaranteed read-only, and ask\. Do not call it, and do not continue to step 3\./);
  });

  // A90 (v0.2.67): the pre-check refusal is now `status: "blocked"`. Every shipped surface that stops on a failed run also
  // stops on it, apart from the failures that may have left edits — the old "not completed (auth_error, timeout, or
  // grok_error) … partial edits" sentence would have told a reader a run that never started may have edited files.
  // Bugbot on PR 265: /grok:review and /grok:setup report a result but had no blocked stop — review read the user's own
  // working tree as Grok's work, setup showed a refusal's billing as a working sample. The rule is every surface that
  // reports a result (the classification above forces each new one in), not the ones that enumerate failed statuses.
  it('every surface that reports a result stops on blocked before it reads the result', () => {
    for (const rel of REPORTS_A_RESULT) {
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ');
      const blocked = text.search(/`status` is `blocked`|`status: "blocked"`/);
      expect(blocked, `${rel}: no blocked stop`).toBeGreaterThanOrEqual(0);
      expect(text.slice(blocked, blocked + 400), `${rel}: the blocked stop says nothing ran`).toMatch(/nothing ran|Nothing ran/);
      // Grok's refutation of that fix: plan.md opened with "Show the returned plan summary and the billing field — a plan is
      // a real Grok run", above its blocked stop. Mentions of status's billing (setup, tour) are not a result and stay out.
      for (const field of [/`committed` is absent|absent `committed`/, /absent `filesWritten`/, /highlight \*\*`billing`\*\*/,
        /[Ss]how the returned (plan )?`summary`|the `billing` field/, /`planWroteFiles` or `committed` set to `true`/]) {
        const at = text.search(field);
        if (at >= 0) expect(blocked, `${rel}: blocked before ${field}`).toBeLessThan(at);
      }
    }
  });

  // Bugbot on that fix: review.md said a blocked result's working-tree changes "are not Grok's" — but this plugin never
  // commits, so an earlier run's edits can still be there. A refusal speaks for its own call only: it changed nothing.
  it('a blocked stop says what its call did, not whose the tree changes are', () => {
    // Grok's refutation of this test: "there is no diff" missed verify.md's "no `filesChanged`, no diff" — any "no diff".
    const overreach = /not Grok's|nothing to review|no files to review|\bno diff\b|검토할 diff도 없다/i;
    for (const rel of [...REPORTS_A_RESULT, 'docs/07-orchestrator-integration.md', 'examples/orchestrator-consumer.md']) {
      expect(readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' '), rel).not.toMatch(overreach);
    }
    const review = readFileSync(join(repoRoot, 'commands/review.md'), 'utf8').replace(/\s+/g, ' ');
    expect(review).toMatch(/Edits an earlier Grok run left uncommitted can still be there \(this plugin never commits\)/);
    // Bugbot's third finding: the stop then offered to review those edits "as an earlier run's result", which the usage
    // record cannot identify — it has no folder, file list or commit check. Only that run's own result can.
    // Grok round 7: and when that result is still there, the steps must run on it — step 2's "the tool result" would
    // otherwise be the blocked one, with no filesChanged, and fall to the whole project's git diff.
    expect(review).toContain('If that run\'s own result is still in the conversation, the steps below review that result, not the blocked one');
    expect(review).toContain('Otherwise stop, and do not attribute the tree\'s changes to any run.');
    expect(review).not.toMatch(/as an earlier run's result/);
    // Bugbot's fourth finding: step 3 still checked billing "on the last Grok tool result" — the refusal, whose billing is
    // the configured mode and which never has the earlier run's billingCaveat. The steps name their subject once.
    const steps = review.slice(review.indexOf('## Steps'));
    expect(steps).toContain('Every "result" below is the result you are reviewing: the last Grok result, or — after a `blocked` one — the earlier result the paragraph above points to, never the refusal itself.');
    expect(steps).not.toMatch(/last Grok tool result|the last result|the tool result|last Grok result's/i);
  });

  // …and the reason review.md gives for it is the code: a usage `recent` row drops the fields a review needs, even
  // when the history row has them (filesChanged, worktreePath) — committed and resumedCwd are never recorded at all.
  it('a usage recent row carries none of the fields review.md says it lacks', async () => {
    const { summarizeHistory } = await import('../src/usage.js');
    const row = {
      ts: '2026-12-22T00:00:00.000Z', mode: 'subscription', billing: 'subscription', status: 'completed', cwd: '/p',
      promptPreview: 'x', filesChanged: ['a.ts'], filesTruncated: false, filesCount: 1, durationMs: 1,
      worktreePath: '/w', committed: true, resumedCwd: '/r', sessionId: 's',
    } as unknown as import('../src/history.js').HistoryEntry;
    const [recent] = summarizeHistory([row]).recent;
    for (const key of ['filesChanged', 'committed', 'worktreePath', 'resumedCwd']) expect(recent, key).not.toHaveProperty(key);
    const review = readFileSync(join(repoRoot, 'commands/review.md'), 'utf8').replace(/\s+/g, ' ');
    expect(review).toContain('`recent` carries no `filesChanged`, `committed`, `worktreePath` or `resumedCwd`');
  });

  // A91 (docs/10, 2026-12-23): setup.md stopped on `blocked` alone, so a failed sample went on to "highlight billing"; and
  // plan.md and verify.md said to show the result before they said to stop on a failure.
  it('every surface that runs a delegation stops on a failed run before it shows a result', () => {
    // review.md reads a result another command reported; the agent's own list covers its failed runs.
    for (const rel of REPORTS_A_RESULT.filter((r) => r !== 'commands/review.md' && r !== 'agents/grok-worker.md')) {
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ');
      const failed = text.indexOf('`auth_error`, `timeout`, or `grok_error`, show the returned `message` and stop');
      expect(failed, `${rel}: no stop on a failed run`).toBeGreaterThanOrEqual(0);
      const shown = text.search(/[Ss]how (the )?(returned )?(plan )?`summary`|highlight \*\*`billing`\*\*/);
      expect(shown, `${rel}: shows no result`).toBeGreaterThanOrEqual(0);
      expect(failed, `${rel}: the stop comes first`).toBeLessThan(shown);
      // Without it "stop" is followed at once by "Show the returned summary" (Grok's refutation of verify.md).
      expect(text.slice(failed, shown), `${rel}: a result is shown otherwise`).toMatch(/\b[Oo]therwise\b|\bcompleted\b/);
    }
  });

  it('plan.md names every tool a plan runs without (A97), and update.md says where the version fields are (A96)', () => {
    const plan = readFileSync(join(repoRoot, 'commands/plan.md'), 'utf8').replace(/\s+/g, ' ');
    for (const tool of [...PLAN_DISALLOWED_TOOLS_ARGS[1].split(','), ...MEDIA_DISALLOWED_TOOLS_ARGS[1].split(',')]) expect(plan, tool).toContain(tool);
    const update = readFileSync(join(repoRoot, 'commands/update.md'), 'utf8').replace(/\s+/g, ' ');
    expect(update).toMatch(/`stdoutTail` holds grok's JSON[^.]*`currentVersion`/);
  });

  it('every surface that stops on a failed run has its own blocked branch', () => {
    const failing = shippedSurfaces().filter((rel) => readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ')
      .includes('`auth_error`, `timeout`, or `grok_error`'));
    expect(failing.length).toBeGreaterThanOrEqual(9);
    for (const rel of failing) {
      const text = readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' ');
      expect(text, rel).not.toContain('is not `completed` (`auth_error`, `timeout`, or `grok_error`)');
      expect(text, rel).toMatch(/If (the result's )?`status` is `blocked`, the server refused before grok started/);
      const blocked = text.indexOf('`status` is `blocked`');
      expect(blocked, `${rel}: blocked first`).toBeLessThan(text.indexOf('`auth_error`, `timeout`, or `grok_error`'));
      // Grok's refutation of this release: verify.md said "an absent committed means the run could not be checked" before
      // its blocked stop, so a reader of a refusal reported an unreadable git state for a run that never started.
      const absent = text.indexOf('`committed` is absent');
      if (absent >= 0) expect(blocked, `${rel}: blocked before "committed is absent"`).toBeLessThan(absent);
    }
    // …and every plan gate: a blocked plan has nothing to approve (the same refutation found four gates that waited for
    // approval of a plan that never ran).
    for (const [rel, words] of [['commands/delegate.md', 'there is no plan to approve'], ['skills/grok-routing/SKILL.md',
      'there is no plan to approve'], ['agents/grok-worker.md', 'If it is `blocked`, there is no plan'],
    ['docs/07-orchestrator-integration.md', '승인할 plan이 없으니']] as const) {
      expect(readFileSync(join(repoRoot, rel), 'utf8').replace(/\s+/g, ' '), rel).toContain(words);
    }
  });

  // A90 (v0.2.67): a delegation the auth pre-check refused (`status: "blocked"`) ran nothing, yet names billing. The loop
  // consumers copy stops on it AFTER the billing comparison — so a wrong tag is still caught — and BEFORE the diff review,
  // which would otherwise review a run that never happened (the agreed review placed it there; before the comparison, a
  // blocked body with the wrong tag would slip past).
  it('the orchestrator loop stops on a blocked result between the billing check and the review', () => {
    const loop = readFileSync(join(repoRoot, 'examples/orchestrator-consumer.md'), 'utf8');
    const billing = loop.indexOf('if (result.billing !== expectedBilling)');
    const blocked = loop.indexOf('if (result.status === "blocked")');
    const review = loop.indexOf('await reviewDiff(');
    expect(billing).toBeGreaterThan(-1);
    expect(blocked).toBeGreaterThan(billing);
    expect(review).toBeGreaterThan(blocked);
    expect(loop.slice(blocked, loop.indexOf('}', blocked))).toMatch(/notifyHuman\(result\.message\);\s*return result;/);
  });

  // A57 (v0.2.42; contract §9). MEASURED 2026-09-30 on grok 1.0.41/1.0.44 and RE-DERIVED 2026-10-09 by a second harness (grok 1.0.44, a
  // throwaway home, the shipped v0.2.41 bundle): `plugin uninstall <name>` for the only plugin from its source deleted it at
  // once — exit 0, status ok, no `cancelled` — and with grok's `[memory_v2] enabled = true`, `memory clear --global -y` and
  // `--all -y` each deleted the whole `memory-v2/global/` folder. cli.md sent the model to contract §9 for "the confirmation
  // flags", whose old list claimed those subcommands prompt; memory.md called global memory one MEMORY.md.
  it('the passthrough confirms scope before sending, not after a prompt; memory names what memory_v2 deletes (A57)', () => {
    const cli = readFileSync(join(repoRoot, 'commands/cli.md'), 'utf8').replace(/\s+/g, ' ');
    expect(cli).not.toContain('§9 lists them');
    expect(cli).toContain('a confirmation prompt is not a safety net');
    expect(cli).toContain('`plugin uninstall <name>`');
    expect(cli).toContain('BEFORE sending');
    const memory = readFileSync(join(repoRoot, 'commands/memory.md'), 'utf8').replace(/\s+/g, ' ');
    expect(memory).toContain('[memory_v2] enabled = true');
    for (const dir of ['memory-v2/global/', 'topics/', 'observations/', 'archive/']) expect(memory).toContain(dir);
  });

  // A64 (v0.2.43; contract §9 "2026-10-12"). MEASURED 2026-10-12 on grok 1.0.50 and 1.0.44 in throwaway homes (seven memory
  // settings, folders inside and outside %TEMP%) and through the shipped v0.2.42 bundle: on 1.0.50 `memory clear` targets
  // the memory-v2 scope folders under every setting tried and removes each whole — with no config, `grok_cli
  // ["memory","clear","--global","-y"]` removed memory-v2/global/ and kept memory/MEMORY.md — while memory.md tied the folder
  // warning to `[memory_v2]`, called --global "the global MEMORY.md" and gave the default clear no folder warning at all.
  // The fix warns of the whole folder when the scope is confirmed, before the user's yes, whatever the version; it never
  // sends once without -y to look (A57 trap). Review round 2 mutation-tested these assertions against 15 rewordings.
  it('memory warns, before the user says yes, that each scope can go as a whole folder whatever the version (A64)', () => {
    const memory = readFileSync(join(repoRoot, 'commands/memory.md'), 'utf8').replace(/\s+/g, ' ');
    expect(memory).not.toContain('the global `MEMORY.md` (with `memory_v2` off');
    expect(memory).not.toContain("once grok's `[memory_v2]` is on");
    expect(memory).not.toContain('was not measured');
    // The trigger as well as the subject: "When you confirm `--global` or `--all` — …" would bring back v0.2.42's shape.
    expect(memory).toContain("When you confirm the scope — before the user's yes — say that each scope can go as a whole folder");
    expect(memory).toContain('whatever the grok version or memory settings');
    for (const dir of ['memory-v2/workspaces/', 'memory-v2/global/', 'topics/', 'observations/', 'archive/']) expect(memory).toContain(dir);
    expect(memory).toContain('in the older layout, `sessions/`');
    expect(memory).toContain('so it goes for every clone and worktree of it');
    expect(memory).toContain('`cwd`');
    // The scope list must not name one file (no `MEMORY.md`, no "file") — the v0.2.42 shape ("the global `MEMORY.md`").
    const list = memory.slice(memory.indexOf('`["memory","clear","-y"]`'), memory.indexOf('say that each scope can go'));
    expect(list.length).toBeGreaterThan(0);
    expect(list).not.toMatch(/MEMORY\.md|\bfile\b/i);
    // …and the warning paragraph has no "only"/"just".
    const warn = memory.slice(memory.indexOf('When you confirm the scope'), memory.indexOf('What was measured:'));
    expect(warn.length).toBeGreaterThan(0);
    expect(warn).not.toMatch(/\b(only|just)\b/i);
    // What went is what grok cleared: the "will be deleted" list also prints on a cancelled run.
    expect(memory).toContain('its `Cleared:` lines are what went');
    expect(memory).toContain('`The following will be deleted:` on a cancelled run too');
    expect(memory).toContain('not that no memory is left');
    // A57 trap, clause by clause: every clause that says "without -y" (or "without the -y", or --yes; backticks optional,
    // any case) also says never, do not or don't — a word check, so a preview joined to a "Never" sentence by ";" is its
    // own clause. Every example has -y or --yes.
    const clauses = memory.split(/(?<=[.!?;])\s+/).filter((s) => /without (the )?`?(-y|--yes)`?/i.test(s));
    expect(clauses.length).toBeGreaterThan(0);
    for (const c of clauses) expect(c, c).toMatch(/\b(never|do not|don't)\b/i);
    for (const m of memory.matchAll(/`\[\s*"memory"\s*,\s*"clear"[^\]]*\]`/g)) expect(m[0], m[0]).toMatch(/"-y"|"--yes"/);
    const skill = readFileSync(join(repoRoot, 'skills/grok-routing/SKILL.md'), 'utf8').replace(/\s+/g, ' ');
    expect(skill).not.toContain('non-editing subcommands');
    for (const deleter of ['`memory clear`', '`sessions delete`', '`worktree rm`']) expect(skill).toContain(deleter);
  });

  // A65 (v0.2.43; contract §15 `worktree rm`). MEASURED 2026-10-12 through the shipped v0.2.42 bundle on grok 1.0.50:
  // `grok_cli ["worktree","rm","<a plain folder>"]` came back `status: "error"` with grok's "pass -f to remove it anyway" in
  // stderrTail, and the same call with -f deleted the folder and its files. cli.md's never-add list named -y, --yes,
  // --confirm and --trust only, and its `cancelled` rule (re-send a flag grok's output names once the scope is confirmed)
  // could read as covering that -f although the refusal is not `cancelled`.
  it('the passthrough adds no -f/--force unasked, nor a suggested flag that widens what is deleted (A65)', () => {
    const cli = readFileSync(join(repoRoot, 'commands/cli.md'), 'utf8').replace(/\s+/g, ' ');
    expect(cli).toContain('`-f`, `--force`');
    expect(cli).toContain('pass -f to remove it anyway');
    expect(cli).toContain("one that widens what is deleted needs the user's yes to the wider scope");
    expect(cli).toContain('say so and ask again; a yes to removing a worktree does not cover it');
    // grok 1.0.44 deleted a non-worktree folder on the first `worktree rm` (contract §15): never probe with it.
    expect(cli).toContain('name each path as a folder that can be deleted whole, worktree or not');
    expect(cli).toContain('never send it to find out whether a path is a worktree');
    // The A57 trap in cli.md too: learn a flag from --help, never by sending the command.
    expect(cli).toContain('To learn a flag, read `grok <subcommand> --help`; never send the command itself to find out');
    // `sessions` is not read-only (`sessions delete`): cli.md says neither "read-only", "read only" nor "readonly". The
    // grok_cli tool description Claude reads on every call is checked as tools/list serves it, in server-tools.test.ts
    // (A65); the whole-file check below only keeps v0.2.42's phrase out of server.ts.
    expect(cli).toContain('Some of them still delete (`sessions delete`, `memory clear`, `worktree rm`)');
    expect(cli).not.toMatch(/\bread[\s-]?only\b/i);
    const server = readFileSync(join(repoRoot, 'mcp-server/src/server.ts'), 'utf8');
    expect(server).not.toMatch(/read-only subcommands/i);
  });

  // …and /grok:inspect said the kept text was the LAST 4,000 characters; for inspect the tool keeps the head.
  it('inspect describes the head it keeps', () => {
    const text = readFileSync(join(repoRoot, 'commands/inspect.md'), 'utf8');
    expect(text).toContain('stdoutKept: "head"');
    expect(text).not.toMatch(/LAST 4,000|last 4,000/);
  });

  // v0.2.37 (the 2026-09-25 audit: the worker had no tool limit). MEASURED 2026-09-28 with this repo loaded by
  // `claude -p --plugin-dir`, asking the subagent to call grok_build_status and list its tools: the SERVER-LEVEL pattern
  // `mcp__plugin_grok_grok-build` (with ToolSearch) resolved to nothing — Read/Grep/Glob/Bash only, no grok tool; a deny
  // list (Edit/Write/NotebookEdit/Agent) kept the grok tools but also PowerShell and every other MCP server's tools, so the
  // worker could still write through a shell (round 1 of the pre-merge review); the allowlist of EXPLICIT tool names below left the
  // subagent exactly these twelve — it reached grok (serverVersion 0.2.37) and had no Edit, Write, PowerShell or Agent.
  // Bash stays for the review gate (`git diff`); `grok_cli` stays out — its passthrough skips delegate's review aids.
  it('grok-worker is allowed exactly the review tools and every grok tool but the passthrough, by name', () => {
    const fm = parseFrontmatterFolded(readFileSync(join(repoRoot, 'agents/grok-worker.md'), 'utf8'));
    const tools = (fm.tools ?? '').split(',').map((t) => t.trim()).filter(Boolean);
    const server = readFileSync(join(repoRoot, 'mcp-server/src/server.ts'), 'utf8');
    const registered = [...server.matchAll(/registerTool\(\s*'([a-z_]+)'/g)].map((m) => m[1]);
    expect(registered.length).toBeGreaterThan(5);
    const expected = ['Read', 'Grep', 'Glob', 'Bash',
      ...registered.filter((t) => t !== 'grok_cli').map((t) => `mcp__plugin_grok_grok-build__${t}`)];
    expect([...tools].sort()).toEqual([...expected].sort());
    expect(tools.some((t) => /^mcp__[^_].*[^_]$/.test(t) && !t.includes('__grok_')), 'a server-level pattern resolved to nothing when measured').toBe(false);
    expect(fm.disallowedTools).toBeUndefined();
  });

  it('the folded parser actually unfolds — a guard that reads ">" guards nothing', () => {
    const fixture = ['---', 'name: demo', 'description: >', '  first line', '  second line', '---', 'body'].join('\n');
    const fm = parseFrontmatterFolded(fixture);
    expect(fm.description).toBe('first line second line');
    // and the original helper is why this one exists
    expect(parseFrontmatter(fixture).description).toBe('>');
  });

  // ── Audit 3, 2026-09-03. marketplace.json is how every install resolves this plugin, and
  // nothing parsed it: invalid JSON or a renamed entry would ship green.
  it('marketplace.json is valid and agrees with plugin.json', () => {
    const raw = readFileSync(join(repoRoot, '.claude-plugin/marketplace.json'), 'utf8');
    const mk = JSON.parse(raw) as {
      name: string;
      plugins: { name: string; source: string; description?: string }[];
    };
    const plugin = JSON.parse(readFileSync(join(repoRoot, '.claude-plugin/plugin.json'), 'utf8')) as {
      name: string;
    };
    expect(mk.name).toBe('grok-marketplace');
    expect(Array.isArray(mk.plugins)).toBe(true);
    expect(mk.plugins).toHaveLength(1);
    expect(mk.plugins[0].name, 'marketplace entry must match plugin.json name').toBe(plugin.name);
    expect(mk.plugins[0].name).toBe('grok');
    // source './' means the marketplace serves this repo itself — the version-keyed cache
    // rule in CLAUDE.md depends on it, so pin it.
    expect(mk.plugins[0].source).toBe('./');
    expect(mk.plugins[0].description ?? '').not.toBe('');
  });
});
