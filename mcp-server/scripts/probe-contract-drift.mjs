#!/usr/bin/env node
/**
 * Contract drift detector: does the grok CLI in front of you still look like the one this repo's
 * constants were measured against?
 *
 * WHY THIS EXISTS. On 2026-09-22 the contract SSOT said 1.0.13 while the machine ran 1.0.30 —
 * seventeen patch releases of drift, found by hand. In that gap grok had added `usage` and
 * `cursor-worker` (the wrapper refused the first and, behind an unrecognised flag, spawned the
 * second), and `--permission-mode plan` blocked a write that 1.0.13 had let through (whether the
 * version or the allow rules of the day made that difference can no longer be told — contract §6).
 * Nothing in this repo could have noticed: no CI job runs the real CLI, and all ~600 unit tests are
 * DI mocks that stay green against any grok whatsoever.
 *
 * This reads free surfaces — `--version`, the top-level `--help`, each subcommand's own `--help` (one
 * level down) and each of their subcommands' (two levels down), `completions bash` and `models` —
 * checks that grok still accepts `--no-auto-update`, and diffs them against a committed snapshot: the
 * names, and every one of those help pages' text as a hash (help-bodies.mjs — a page whose text moved
 * is drift, even when no name did). The pages and `completions bash` are read in a throwaway home with
 * only what grok needs to start (help-bodies.mjs `helpReadEnv` says why). Three reads run as you would run
 * grok: `--version` (its trailing channel label comes from your GROK_HOME — published-version.mjs),
 * `models` (it needs your login), and the `--no-auto-update` check, so that a grok which cannot start in
 * that bare environment is not mistaken for one that rejects the flag.
 * Apart from the `--no-auto-update` check and the worker-marker session below, it sees no
 * grok behaviour (plan's write blocking, for one): that takes re-measuring the contract. It makes no
 * billable model call, so it costs no subscription quota and no money. The one session it opens can
 * spend nothing: worker-marker-probe.mjs starts grok with a SYNTHETIC credential in a throwaway
 * GROK_HOME, its API URLs on a loopback that answers 404, to check the grok behaviour the A34 guard
 * stands on (the worker marker reaching the MCP servers grok starts).
 *
 * The STOP (`sessionAccepted`) this printed on grok 1.0.62 (2026-10-17) came from the browser sign-in that
 * grok begins on a rejected session — completed through the window grok opened, as the owner confirmed (A68;
 * the measurements are in sign-in-stop.mjs). That step now keeps the session from being rejected, and stops
 * grok with its browser if it begins a sign-in anyway.
 *
 * TWO QUESTIONS, KEPT APART. Grok was asked (2026-09-23, #137) whether this header — which then said
 * it read three free surfaces, `--version`, `--help` and `models`, and made no model call — claims
 * more than this script measures, and answered that it does not (HEADER_IS_SCOPED): `drifted` means
 * "the CLI IN FRONT OF YOU has moved away from the snapshot", and nothing more. That scoping is
 * correct and is left alone.
 *
 * But it leaves a second question that nobody was asking — MEASURED 2026-09-23: the installer
 * announced `Fetching latest stable version... Installing Grok 1.0.41` while this machine AND the
 * snapshot both sat at 1.0.30, and this script answered `drifted: false`. Every word of that was
 * true and a reader could still come away believing the committed contract describes what a new
 * user gets. So `snapshotBehindLatest` now answers that second question separately, and the two
 * are never merged: a machine that has not moved is not the same fact as a contract that has not
 * caught up.
 *
 * Usage (from mcp-server/):
 *   node scripts/probe-contract-drift.mjs            # report drift, exit 0
 *   node scripts/probe-contract-drift.mjs --strict   # exit 1 on drift, or when the A34 worker-marker
 *                                                    # check fails (guard off, watch blind, or grok
 *                                                    # exited 0 on the probe session) — for CI/cron
 *   node scripts/probe-contract-drift.mjs --update   # accept the current CLI as the new snapshot
 *   node scripts/probe-contract-drift.mjs --offline  # skip both network checks (published version, worker marker)
 *
 * When grok could not be run, or refused `--no-auto-update`, nothing was read: no snapshot is written (--update then exits
 * 1), the lists are null rather than "everything removed", and --strict fails. `drifted` is null for a grok that did not
 * run, or failed for another reason, true for one that refused a flag it used to take (A98).
 *
 * A drift report is NOT a failure. It is a prompt to go re-measure the affected contract section
 * and say so in docs/specs/grok-cli-contract.md — which is the step that was missing.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { latestPublishedVersion, isSnapshotBehind, behindLatestNote, versionMoved as versionMovedBetween } from './published-version.mjs';
import { completionFlags, completionNested, nestedDiff } from './nested-subcommands.mjs';
import { hashPages, helpBodyReport, helpPages, helpReadEnv } from './help-bodies.mjs';
import { probeWorkerMarker } from './worker-marker-probe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SNAPSHOT = join(HERE, 'contract-snapshot.json');

const strict = process.argv.includes('--strict');
const update = process.argv.includes('--update');
// For an air-gapped machine, or any run that must stay purely local: the published-version lookup
// and the worker-marker session are the only network calls this script makes.
const offline = process.argv.includes('--offline');

/**
 * The one option this wrapper sends on 100% of its spawns — and the one `--help` never mentions.
 *
 * MEASURED 2026-09-22: `grep -c no-auto-update` over grok 1.0.30's full help dump returns 0, while
 * `grok --no-auto-update --version` exits 0. So the flag is load-bearing (absolute principle #3:
 * a headless run must never block on an update check) and completely invisible to the surface this
 * probe diffs. If grok ever stops accepting it, every delegation exits 2 and the flag lists would
 * report no drift whatsoever.
 *
 * FOUND BY GROK reviewing the first version of this script, which also corrected how I had framed
 * it: the flag was never *unexercised* — `grok()` already prepended it to every call, so a
 * rejection would have thrown. The real gap is that the throw is UNCLASSIFIED. "option rejected",
 * "binary missing" and "timeout" all look identical, and none of them reaches the strict exit as a
 * named finding. So this is a caught, named boolean rather than a new parse.
 */
const REQUIRED_UNDOCUMENTED_FLAG = '--no-auto-update';

// The pages and `completions bash` are read here: a throwaway home, and from this shell only what grok needs to start
// (help-bodies.mjs `helpReadEnv`). Removed as soon as those reads are done, and on exit. Only a probe killed while it
// reads (Ctrl-C, a SIGTERM) leaves it in the temp folder, holding grok's own docs and nothing of yours. There is no
// signal handler, because the reads are synchronous: a handler would run only once they finish, and an --update that
// the signal cut short would by then have written its snapshot.
const READ_HOME = mkdtempSync(join(tmpdir(), 'grok-probe-help-'));
if (process.platform === 'win32') for (const d of ['Roaming', 'Local']) mkdirSync(join(READ_HOME, 'AppData', d), { recursive: true });
const removeReadHome = () => {
  try { rmSync(READ_HOME, { recursive: true, force: true }); } catch { /* best effort — a temp folder */ }
};
process.on('exit', removeReadHome);
const READ_ENV = helpReadEnv(process.env, READ_HOME);

function grok(args, env = READ_ENV) {
  // `--no-auto-update` on every call: this probe must describe the binary that is installed, not
  // trigger the self-update it exists to detect.
  return execFileSync('grok', [REQUIRED_UNDOCUMENTED_FLAG, ...args], {
    env,
    encoding: 'utf8',
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  });
}

/**
 * Is the undocumented flag still accepted? Costs nothing: `--version` is a local read, and the
 * flag is the only thing under test.
 *
 * Deliberately does NOT retry without the flag. Dropping it to "check whether the binary works"
 * would invite the auto-update this whole file exists to observe rather than cause — so a
 * rejection is reported as a rejection, and the rest of the capture is skipped rather than
 * gathered from a grok that may have just updated itself mid-probe.
 *
 * `accepted` is false only when grok exited with a code and its stderr names the flag. Anything else says nothing about
 * the flag, and is null (A98): a grok that is not on PATH or that the timeout stopped (no exit code), or one that failed
 * for a reason of its own (Grok's refutation of the first fix, which read every non-zero exit as a refusal).
 */
function acceptsRequiredFlag() {
  try {
    execFileSync('grok', [REQUIRED_UNDOCUMENTED_FLAG, '--version'], {
      encoding: 'utf8',
      timeout: 60_000,
      maxBuffer: 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { accepted: true };
  } catch (err) {
    if (err?.status == null) return { accepted: null, reason: `grok did not run to an exit: ${err?.code ?? err?.signal ?? 'unknown error'}` };
    const stderr = String(err.stderr ?? '').trim();
    const reason = `grok exited ${err.status}${stderr ? ` — ${stderr.split('\n')[0].trim()}` : ''}`;
    return { accepted: stderr.includes(REQUIRED_UNDOCUMENTED_FLAG) ? false : null, reason };
  }
}

/**
 * Long-option names from a clap help dump.
 *
 * Deliberately naive and deliberately NOT a regex over the whole file: help text wraps, indents
 * and embeds prose that mentions flags (`compat alias: --allowedTools`), so anything clever here
 * invents flags that do not exist. Only a line whose first non-space token starts with `--`, or
 * whose second token does after a short option, counts as a declaration.
 */
function parseFlags(help) {
  const out = new Set();
  for (const raw of help.split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('-')) continue;
    for (const tok of line.split(/[\s,=<[]+/)) {
      if (tok.startsWith('--') && tok.length > 2) out.add(tok.replace(/[^A-Za-z0-9-]/g, ''));
      else if (!tok.startsWith('-')) break; // past the option column, into the description
    }
  }
  out.delete('--');
  return [...out].filter(Boolean).sort();
}

/** Subcommand names: the `Commands:` block, first token of each indented line. */
function parseSubcommands(help) {
  const lines = help.split('\n');
  const start = lines.findIndex((l) => l.trim() === 'Commands:');
  if (start < 0) return [];
  const out = [];
  for (const raw of lines.slice(start + 1)) {
    if (!raw.startsWith(' ') || !raw.trim()) break;
    const name = raw.trim().split(/\s+/)[0];
    if (name && !name.startsWith('-')) out.push(name);
  }
  return out.sort();
}

/**
 * Every TOP-LEVEL subcommand name, including the hidden ones, from the bash completion script's
 * `grok,<name>)` cases. `--help` omits hidden subcommands — grok 1.0.70 hides `cursor-worker` (the
 * old name, still accepted) and `workspace` ("Expose this workspace to the Computer Hub"), both of
 * which act on the account through the leader. parseSubcommands above would never list them, so the
 * denylist-classification test could not catch an unclassified one. This surface does (A79). It also
 * lists the aliases (`disk-usage`, `v`). Hidden nested commands and flags come from the same script (nested-subcommands.mjs).
 */
function parseCompletionSubcommands(script) {
  const out = new Set();
  for (const m of script.matchAll(/\bgrok,([a-z][a-z0-9-]*)\)/g)) out.add(m[1]);
  return [...out].sort();
}

/** Model ids from `grok models`: the bulleted lines, minus the "(default)" annotation. */
function parseModels(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('*') && !line.startsWith('-')) continue;
    const name = line.replace(/^[*-]\s*/, '').split(/\s+/)[0];
    if (name) out.push(name);
  }
  return out.sort();
}

function capture() {
  // Checked FIRST: every call below sends the flag, so if it is gone they would all throw with no
  // way to say why. Reporting it is the whole point of this addition.
  const { accepted, reason } = acceptsRequiredFlag();
  if (accepted !== true) {
    const why = accepted === false ? 'the required flag was rejected' : 'grok did not answer';
    return { version: `(unreadable — ${why})`, acceptsRequiredFlag: accepted, requiredFlagReason: reason };
  }
  const help = grok(['--help']);
  // Your environment: the trailing [stable]/[alpha] comes from version.json in your GROK_HOME, which a throwaway
  // home has none of (published-version.mjs). The comparison drops that label either way.
  const version = grok(['--version'], process.env).trim();
  const flags = parseFlags(help);
  const subcommands = parseSubcommands(help);
  // A grok always has both. Empty lists mean the page was not read as a help page, and must not become a baseline (A98).
  if (!flags.length || !subcommands.length) throw new Error('grok --help listed no flags or no subcommands — nothing was compared or written');
  // One level down (nested-subcommands.mjs says why). clap's own `help` entry is skipped at both levels'
  // edges: `grok help --help` is not a listing, and every parent lists a `help` child. A read that fails
  // is recorded as unreadable — never as "this parent has no children".
  const pageText = { '': help };
  const nested = {};
  const nestedUnreadable = [];
  for (const sub of subcommands) {
    if (sub === 'help') continue;
    try {
      const subHelp = grok([sub, '--help']);
      pageText[sub] = subHelp;
      const children = parseSubcommands(subHelp).filter((c) => c !== 'help');
      if (children.length) nested[sub] = children;
    } catch {
      nestedUnreadable.push(sub);
    }
  }
  // Each page's body as a hash (help-bodies.mjs says why): the pages read above, and each nested subcommand's own
  // `--help`. A page that cannot be read is named, never hashed as if it were empty.
  const { helpHashes, helpUnreadable } = hashPages(helpPages(subcommands, nested), pageText, nestedUnreadable,
    (path) => grok([...path, '--help']));
  // Hidden top-level subcommands --help never lists (A79). A read that fails is noted, not recorded as "none".
  let completionsSubcommands = [];
  let completionsFlags = [];
  let completionsNested = {};
  let completionsNote = null;
  try {
    const script = grok(['completions', 'bash']);
    completionsSubcommands = parseCompletionSubcommands(script);
    completionsFlags = completionFlags(script);
    completionsNested = completionNested(script);
  } catch (err) {
    completionsNote = `completions unavailable: ${String(err && err.message).split('\n')[0]}`;
  }
  removeReadHome(); // the last read in READ_ENV is done
  let models = [];
  let modelsNote = null;
  try {
    // The one read in your own environment: `grok models` needs your login.
    models = parseModels(grok(['models'], process.env));
  } catch (err) {
    // A signed-out machine can still detect flag/subcommand drift, which is the part that decides
    // whether this wrapper blocks or spawns the wrong thing.
    modelsNote = `models unavailable: ${String(err && err.message).split('\n')[0]}`;
  }
  return {
    version,
    flags,
    subcommands,
    completionsSubcommands,
    completionsFlags,
    completionsNested,
    nested,
    nestedUnreadable,
    helpHashes,
    helpUnreadable,
    models,
    acceptsRequiredFlag: true,
    ...(completionsNote ? { completionsNote } : {}),
    ...(modelsNote ? { modelsNote } : {}),
  };
}

function diffLists(was, now) {
  const a = new Set(was ?? []);
  const b = new Set(now ?? []);
  return {
    added: [...b].filter((x) => !a.has(x)),
    removed: [...a].filter((x) => !b.has(x)),
  };
}

const now = capture();
// Nothing below was read unless the flag was accepted: an unread surface is never a baseline, and never "removed" (A98).
const surfaceRead = now.acceptsRequiredFlag === true;

if (update || !existsSync(SNAPSHOT)) {
  if (!surfaceRead) {
    console.error(`snapshot NOT written — ${now.version.slice(1, -1)}: ${now.requiredFlagReason}`);
    if (existsSync(SNAPSHOT)) console.error('The committed snapshot is unchanged.');
    process.exit(1);
  }
  writeFileSync(SNAPSHOT, `${JSON.stringify({ measuredAgainst: now.version, ...now }, null, 2)}\n`);
  console.log(`snapshot written for ${now.version}`);
  console.log('Re-measure the affected sections of docs/specs/grok-cli-contract.md before trusting it.');
  // A partial baseline is never accepted silently: until a later --update reads these parents, every run
  // names them as not compared.
  if (now.nestedUnreadable?.length) {
    console.error(`WARNING — could not read the --help of: ${now.nestedUnreadable.join(', ')}. Their nested subcommands`);
    console.error('          are recorded as unreadable and will not be compared until an --update reads them.');
  }
  if (now.helpUnreadable?.length) {
    console.error(`WARNING — could not read the --help of: ${now.helpUnreadable.join(', ')}. Their page bodies are`);
    console.error('          recorded as unreadable and will not be compared until an --update reads them.');
  }
  process.exit(0);
}

const was = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
const flags = surfaceRead ? diffLists(was.flags, now.flags) : null;
const subs = surfaceRead ? diffLists(was.subcommands, now.subcommands) : null;
// Hidden + visible top-level names (A79). A snapshot taken before this field existed has it undefined;
// diffLists treats that as [], so the first run after this lands reports every name as added — expected,
// clear with --update once the names are classified.
const completionsSubs = surfaceRead ? diffLists(was.completionsSubcommands, now.completionsSubcommands) : null;
// A113, A119: what `completions bash` lists below the top level and among the root flags, hidden ones included. null: not
// compared, because the snapshot predates the field or the script could not be read.
const completionsRead = surfaceRead && !now.completionsNote;
const completionsFlagsMoved = completionsRead && was.completionsFlags ? diffLists(was.completionsFlags, now.completionsFlags) : null;
const completionsNestedMoved = completionsRead ? nestedDiff(was.completionsNested, now.completionsNested) : null;
const models = surfaceRead ? diffLists(was.models, now.models) : null;
// Without the trailing [stable]/[alpha]: that label flipped on an unchanged binary (published-version.mjs
// says when). Both whole lines stay in the report below, so a label change is still visible.
const versionMoved = surfaceRead ? versionMovedBetween(was.version, now.version) : null;
// null when the snapshot predates the nested capture, or when nothing was read.
const nested = surfaceRead
  ? nestedDiff(was.nested, now.nested, now.nestedUnreadable, was.nestedUnreadable)
  : null;
// The parents that comparison left out, by side, because the two sides call for different actions: one unreadable
// now needs a look before any --update (which would drop any children the snapshot recorded for it); one the
// snapshot could not read is recorded again by a later --update (with its children only if that run reads them, and
// not at all if it is gone), but its current children were never compared. The
// now side is known whenever this run read the subcommands, even against a snapshot without the nested map;
// nothing is known when nothing was read.
// The snapshot side is null (not known), not [], against a snapshot without the map: nothing was compared there.
const notCompared = surfaceRead
  ? {
      now: [...(now.nestedUnreadable ?? [])].sort(),
      snapshot: nested ? [...(was.nestedUnreadable ?? [])].sort() : null,
    }
  : null;
const anyNotCompared = Boolean(notCompared && (notCompared.now.length || notCompared.snapshot?.length));
// Page bodies (help-bodies.mjs `helpBodyReport`): the pages whose text moved — where to re-measure — and what was not
// compared, with the lines to print.
const helpBodies = helpBodyReport(was, now);

// A baseline written before this check existed has no bit to compare, so treat "absent" as "was
// accepted" rather than announcing a removal that never happened.
const wasAccepted = was.acceptsRequiredFlag !== false;
const requiredFlagLost = wasAccepted && now.acceptsRequiredFlag === false;

const moved = (d) => Boolean(d && (d.added.length || d.removed.length));
const anyMove = versionMoved
  || requiredFlagLost
  || helpBodies.drifts
  || [flags, subs, completionsSubs, completionsFlagsMoved, completionsNestedMoved, nested, models].some(moved);
// null — not false — when grok did not answer: nothing was compared.
const drifted = now.acceptsRequiredFlag === null ? null : Boolean(anyMove);

// The channel the installer would use for this machine, so an alpha user is not told about stable.
const channel = process.env.GROK_CHANNEL || 'stable';
const latest = offline
  ? { version: null, reason: 'skipped: --offline' }
  : await latestPublishedVersion(channel);

const snapshotBehindLatest = isSnapshotBehind(was.version, latest);

// A34's premise, which no unit test can see (they all set the marker by hand). Not part of
// `drifted` — the CLI surface can be identical while this behaviour changes — but a guard that is
// off, a watch that went blind, a probe session grok exited 0 on, or a sign-in grok began each fail --strict below.
// A crash inside the probe is caught: it must not take the rest of this report down with it.
let workerMarker;
if (offline) {
  workerMarker = { reached: null, blind: false, sessionAccepted: false, reason: 'skipped: --offline' };
} else {
  try {
    workerMarker = await probeWorkerMarker();
  } catch (err) {
    workerMarker = { reached: null, blind: false, sessionAccepted: false, reason: `probe error: ${err instanceof Error ? err.message : String(err)}` };
  }
}

console.log(JSON.stringify({
  snapshotVersion: was.version,
  installedVersion: now.version,
  versionMoved,
  flags,
  subcommands: subs,
  hiddenAndAliasSubcommands: completionsSubs,
  hiddenAndListedFlags: completionsFlagsMoved,
  hiddenAndListedNested: completionsNestedMoved,
  ...(now.completionsNote ? { completionsNote: now.completionsNote } : {}),
  nestedSubcommands: nested,
  ...(anyNotCompared ? { nestedNotCompared: notCompared } : {}),
  helpBodiesChanged: helpBodies.changed,
  ...(helpBodies.anyNotCompared ? { helpBodiesNotCompared: helpBodies.notCompared } : {}),
  models,
  requiredFlag: { name: REQUIRED_UNDOCUMENTED_FLAG, accepted: now.acceptsRequiredFlag, lost: requiredFlagLost, ...(now.requiredFlagReason ? { reason: now.requiredFlagReason } : {}) },
  ...(now.modelsNote ? { modelsNote: now.modelsNote } : {}),
  drifted,
  publishedChannel: { channel, ...latest },
  snapshotBehindLatest,
  workerMarker,
}, null, 2));

// Deliberately NOT part of `drifted`, and deliberately NOT a --strict failure. grok publishes
// often, so a gate that goes red on every upstream release is one people learn to ignore — the
// failure mode b721433 was about. This is a standing note that the contract describes an older
// CLI than a new user receives, which is true far more often than it is urgent.
const note = behindLatestNote({
  behind: snapshotBehindLatest,
  channel,
  snapshotVersionLine: was.version,
  installedVersionLine: now.version,
  latest,
});
if (note.length) {
  console.error('');
  console.error(`NOTE — ${note[0]}`);
  for (const line of note.slice(1)) console.error(`       ${line}`);
}
if (nested === null && surfaceRead) {
  console.error('');
  console.error('NOTE — the snapshot has no nested subcommands, so they were not compared ("not compared",');
  console.error('       not "unchanged"). Accept a baseline with --update once the contract is re-measured.');
  if (notCompared.now.length) {
    console.error(`       The --help of ${notCompared.now.join(', ')} could not be read in this run, so an --update now`);
    console.error('       would record them as unreadable. Find out why first.');
  }
} else if (anyNotCompared) {
  console.error('');
  console.error('NOTE — some nested subcommands were not compared ("not compared", not "unchanged"):');
  if (notCompared.now.length) {
    console.error(`       now: the --help of ${notCompared.now.join(', ')} could not be read in this run. Find out why before`);
    console.error('       any --update, which would drop any children the snapshot recorded for them.');
  }
  if (notCompared.snapshot.length) {
    console.error(`       snapshot: the --help of ${notCompared.snapshot.join(', ')} could not be read when the snapshot was taken.`);
    console.error('       Their children were never compared, so a new one would inherit its parent\'s class unexamined');
    console.error('       (A29). Check what this run lists before an --update records them:');
    for (const parent of notCompared.snapshot) {
      const children = now.nested?.[parent];
      let listed;
      if (children?.length) listed = children.join(', ');
      else if ((now.nestedUnreadable ?? []).includes(parent)) listed = '(could not be read in this run either; see "now" above)';
      else if (!(now.subcommands ?? []).includes(parent)) listed = '(no longer a subcommand)';
      else listed = '(no children)';
      console.error(`         ${parent}: ${listed}`);
    }
  }
}

if (helpBodies.note.length) {
  console.error('');
  for (const line of helpBodies.note) console.error(line);
}

if (now.acceptsRequiredFlag === null) {
  console.error('');
  console.error(`NOT MEASURED — ${now.requiredFlagReason}. Nothing was compared: this says nothing about`);
  console.error(`       ${REQUIRED_UNDOCUMENTED_FLAG} or the contract. Get \`grok --version\` to work here and run this again.`);
}

if (drifted) {
  console.error('');
  console.error('CONTRACT DRIFT. What to do, in this order:');
  if (requiredFlagLost) {
    console.error(`  0. STOP — grok no longer accepts ${REQUIRED_UNDOCUMENTED_FLAG}, which every`);
    console.error('     delegation sends. Every spawn will exit 2 until src/delegate.ts and');
    console.error('     src/grok-cli.ts stop sending it. Absolute principle #3 (no update check in');
    console.error('     a headless run) needs a replacement before that flag is dropped.');
  }
  console.error('  1. A NEW SUBCOMMAND IS NOT AUTOMATICALLY SAFE. Decide which set in');
  console.error('     src/grok-cli.ts it belongs to. NON_HEADLESS fails closed and survives an');
  console.error('     unrecognised leading flag; KNOWN_SUBCOMMANDS only lifts a false block, and');
  console.error('     behind an unrecognised leading flag the run is refused anyway until that');
  console.error('     flag is classified (A83). Anything that cannot run headless, or outlives the call, or');
  console.error('     acts on the account, belongs in NON_HEADLESS (A29). A NEW FLAG goes in one of');
  console.error('     VALUE_FLAGS, OPTIONAL_VALUE_FLAGS or BOOLEAN_FLAGS there: this probe compares');
  console.error('     flag NAMES (and each page\'s text only as a hash), so it cannot tell you');
  console.error('     whether the flag takes a value. A flag that carries a PROMPT (an alias of');
  console.error('     -p/--single) needs more than a table. A LONG one also goes in PROMPT_FLAGS');
  console.error('     and in trailingPromptFlag\'s names in src/prompt-flags.ts, or the auth hook and');
  console.error('     the recorder miss it (A62, --print), and in PROMPT_VALUE_FLAGS in');
  console.error('     src/grok-cli.ts, or the history row cuts its words or reads `--x --help` as a');
  console.error('     prompt run (A81). A SHORT one needs code: prompt-flags.ts reads only the');
  console.error('     letter p in short tokens (docs/11-maintainer-playbook.md says what to change).');
  console.error('     A NESTED one inherits its parent\'s class, because grok_cli classifies by the');
  console.error('     top-level subcommand only — decide whether that inheritance is right.');
  console.error('     HIDDEN subcommands (hiddenAndAliasSubcommands, read from `completions bash`, not');
  console.error('     --help) count too: `cursor-worker` and `workspace` act on the account and must be');
  console.error('     in NON_HEADLESS (A79). So do a hidden NESTED one (hiddenAndListedNested; A113: `memory serve`');
  console.error('     is in NESTED_BLOCKED) and a hidden FLAG (hiddenAndListedFlags; A119): each needs its table.');
  for (const line of helpBodies.guidance) console.error(line);
  console.error('  2. Re-measure the contract sections the delta touches and date them in');
  console.error('     docs/specs/grok-cli-contract.md. Each section carries its own version.');
  console.error('  3. Only then accept the new baseline: --update.');
}

// Every warning prints BEFORE any --strict exit. A marker regression arrives with a grok update,
// which also drifts the version — exiting inside the drift block would have swallowed the one
// message that says a shipped protection is off (review finding).
if (workerMarker.sessionAccepted) {
  console.error('');
  console.error('STOP — grok exited 0 on the probe session, and its loopback answers no turn: either a turn completed');
  console.error('against something else (a credential got past the isolation in scripts/worker-marker-probe.mjs) or');
  console.error('grok now exits 0 on a failed request. Find out which before running probe:contract again.');
}
if (workerMarker.reached === false) {
  console.error('');
  console.error('A34 GUARD IS OFF. grok started a plugin MCP server without GROK_BUILD_WORKER, so the');
  console.error('copy of this server inside a worker cannot tell that it should refuse, and a worker');
  console.error('can start a second grok run through it again. Re-measure docs/specs/grok-cli-contract.md');
  console.error('§14 and replace the mechanism in src/env.ts before the next release.');
} else if (workerMarker.blind) {
  console.error('');
  console.error(`A34 WATCH IS BLIND — ${workerMarker.reason}`);
} else if (workerMarker.reached === null) {
  console.error('');
  console.error(`NOTE — the worker marker was not judged: ${workerMarker.reason}`);
} else if (workerMarker.signInStarted) {
  console.error('');
  console.error(`NOTE — ${workerMarker.reason}`);
}

// A68: a sign-in grok began means the probe session was rejected despite the loopback — the probe's footing moved.
const markerFailed = workerMarker.sessionAccepted || workerMarker.reached === false || workerMarker.blind || workerMarker.signInStarted;
if (strict && (drifted || !surfaceRead || markerFailed)) process.exit(1);
