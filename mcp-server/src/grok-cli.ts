import { spawn, type ChildProcess } from 'node:child_process';
import { isAbsolute } from 'node:path';
import { extractPromptRun, promptFlagTakes, trailingPromptFlag } from './prompt-flags.js';
import { buildGrokEnv, signInAdvice } from './env.js';
import { Flight, OTHER_RUN_NOTE } from './overlap.js';
import {
  billingFor, defaultDirExists, defaultGitChangedFiles, diffChangedFiles, longCwdHint, spawnErrorCode,
  signInStartedMessage, win32RenamedCwdMessage, modelRefusal, CANCELLED_RUN_MESSAGE,
  type DirExistsFn, type GitChangedFilesFn, type SpawnFn, type SpawnResult,
} from './delegate.js';
import type { AuthMode, Billing } from './types.js';

// Commands that can't run headless (TUI/server/shell). Spawning them would hang or be meaningless.
//
// A29: `cursor-worker` is new in 1.0.30 and belongs HERE, not in KNOWN_SUBCOMMANDS. It registers
// this machine as a Cursor private worker holding Cloud Agent claims, through the same `leader`
// daemon already on this list — remote-initiated work on the owner's subscription, started by one
// tool call. MEASURED 2026-09-22 through the shipped v0.2.25 bundle: it was refused only by the
// unknown-subcommand rule, and that rule stood down whenever an unrecognised flag made the parse
// uncertain (A52 narrowed that to "and a known subcommand follows"), so
// `["--minimal","cursor-worker","--help"]` spawned (exit 0). The denylist has no such
// hole — `["--minimal","leader","list"]` stayed blocked — because blockedGrokWord scans every
// positional rather than trusting the flag snapshot. Put a consequential subcommand in the set
// that fails CLOSED.
//
// A79: grok's help renamed `cursor-worker` to `worker` after 1.0.52 — the same "Run this machine as a
// Cursor private worker", now with `controller --spawn <PATH>` and `--on-session-start <COMMAND>`, which
// run commands on this host. BOTH names must stay: 1.0.67 and 1.0.70 show `worker` in --help but STILL
// accept `cursor-worker` as a HIDDEN alias (MEASURED 2026-10-28: `grok cursor-worker --help` exits 0,
// 0 mentions in top-level help), and an older grok has only the old name. MEASURED through the installed
// v0.2.48 bundle (offline container, no session), with only the old name here: `["-p","hi","worker",
// "start"]` and `["--add-dir","sessions","worker","start"]` spawned grok, whose log shows its leader
// starting and trying to start the Cursor worker. The prompt rule stood down for both — a prompt-flag
// run, and a flag no table knew.
//
// `workspace` is the same kind: "Expose this workspace to the Computer Hub (via the leader)"
// (start/pause/resume/stop), hidden from --help on 1.0.50/1.0.52/1.0.70, so it is in neither --help nor
// the snapshot. Its account action goes through the leader like cursor-worker's. Both hidden names, and
// every top-level name, are now checked against these sets from `completions bash` (probe:contract's
// hiddenAndAliasSubcommands + grok-cli.test.ts), since --help cannot see them.
const NON_HEADLESS = new Set(['dashboard', 'agent', 'leader', 'completions', 'wrap', 'cursor-worker', 'worker', 'workspace']);

// Not a real 1.0 subcommand — as the first positional it is grok's PROMPT, and the interactive UI that
// opens sends a bare word to the model (A52, measured on other words).
const MISSING_SUBCOMMANDS = new Set(['import']);

// grok global flags that consume the NEXT token as their value (measured from `grok --help` on
// 1.0.5, re-measured on 1.0.13 2026-09-03, on 1.0.44/1.0.50 2026-10-09, on 1.0.70 2026-10-28,
// whose help adds `--add-dir <DIR>` to 1.0.50's and names `--allowed-tools` beside `--allowedTools`
// as a compat alias of `--allow`, and on 1.0.92 2026-11-28, whose help adds `--system-prompt-file <PATH>`:
// every value flag the help lists is here), so a bare token
// following one is that value — not the subcommand. 1.0.92 also writes `-p, --single [<PROMPT>]` — the
// value became optional — yet a following token is still taken as it (MEASURED 2026-11-28, synthetic
// session, 404 loopback: `-p sessions` and `--single sessions` sent the prompt "sessions", not the
// subcommand); with nothing after it the prompt is read from stdin, and grok_cli gives none (`grok: -p -:
// prompt is empty`, exit 1). So skipping the token after them stays right. `-r/--resume`,
// `-w/--worktree` and `--fork` take an OPTIONAL value and are not here: for the DENYLIST below, leaving them
// out makes the parse uncertain, and an uncertain parse scans every positional — that fails closed.
// The prompt rule reads them from OPTIONAL_VALUE_FLAGS instead (A52). This snapshot tracks a CLI
// this repo does not ship, so assume it is ALWAYS one release from being stale. The DENYLIST does not
// depend on this list being COMPLETE: a flag it has never seen makes the parse uncertain, and an
// uncertain parse scans every positional — fail closed (see isBlockedGrokCommand). But BOTH rules
// trust that each entry here still TAKES a value (they skip the token after it); a value flag that
// grok turns into a switch would hide the real subcommand behind it from both — fail open. The prompt
// rule depends on the whole set of tables besides; which way that fails is written above OPTIONAL_VALUE_FLAGS.
const VALUE_FLAGS = new Set([
  '--add-dir', '--agent', '--agents', '--allow', '--allowedTools', '--allowed-tools', '--deny', '--cwd',
  '--debug-file', '--disallowed-tools', '--disallowedTools', '--json-schema', '--leader-socket', '-m', '--model',
  '--max-turns', '--output-format', '-p', '--single', '--permission-mode', '--prompt-file',
  '--prompt-json', '--reasoning-effort', '--effort', '--ref', '--rules', '-s', '--sandbox',
  '--session-id', '--system-prompt', '--system-prompt-file', '--system-prompt-override', '--tools', '--worktree-ref',
]);

// All bare (non-flag) tokens, in order, plus whether the parse can be trusted.
//
// Options and the values of KNOWN value flags are skipped. A flag that is neither `--x=y`
// (self-contained) nor a known value flag is AMBIGUOUS: it may be a boolean flag, or it may be a
// value flag added after this snapshot was taken, in which case the token we are about to read
// as the subcommand is really its value — and the true subcommand sits further right. Seeing
// one before the first positional means the subcommand slot cannot be identified.
//
// Only DOCUMENTED value flags (VALUE_FLAGS, which --help lists) are trusted to consume their next token.
// HIDDEN_VALUE_FLAGS is deliberately NOT consulted here: those names are not in --help and their arity is
// a measured guess that grok can change on an update (this file is built to tolerate exactly that), so a
// hidden flag that quietly became a switch would make this skip the real subcommand — fail OPEN. Instead a
// hidden (or unknown) flag makes the parse uncertain, like any name this scan does not recognise, which only
// ever widens blocking. And once uncertain, even a documented value flag is NOT trusted to eat its next
// token: an earlier unrecognised flag may be the one that really consumed it, so skipping here could drop
// the subcommand we must catch (A79: `--header -p worker` — grok gives `-p` to `--header`, but if `-p` is
// still trusted it eats `worker`). When uncertain we skip nothing and scan every bare token — the
// fail-closed reading of "scan every positional". (A `-`-leading value makes grok reject the run at clap,
// exit 2, rather than run the subcommand; the wrapper refuses it regardless.)
function grokPositionals(args: string[]): { positionals: string[]; subcommandCertain: boolean } {
  const positionals: string[] = [];
  let sawAmbiguousFlag = false;
  for (let i = 0; i < args.length; i++) {
    const tok = args[i];
    if (tok.startsWith('-')) {
      // `--flag=value` carries its own value; `--flag value` consumes the next token.
      if (tok.includes('=')) continue;
      if (VALUE_FLAGS.has(tok)) {
        // A112 (MEASURED 2026-12-23 on 1.0.116): grok gives a value flag no token that starts with "-" — `-p --model sessions
        // login --help` printed the page of `login`. Skipping `--model` there made `sessions` the subcommand. A grok that
        // does take it reads the words after it differently, so the slot is not certain either way.
        const next = args[i + 1];
        if (next !== undefined && !promptFlagTakes(next)) { if (positionals.length === 0) sawAmbiguousFlag = true; }
        else if (!sawAmbiguousFlag) i += 1;
        continue;
      }
      if (positionals.length === 0) sawAmbiguousFlag = true;
      continue;
    }
    positionals.push(tok);
  }
  return { positionals, subcommandCertain: !sawAmbiguousFlag };
}

// login is interactive: browser OAuth blocks, and --device-auth prints a device URL then blocks
// polling. Our buffered spawn only returns on process close, so the URL can't be surfaced in time
// — route login to the user's terminal instead of running it here.
const BLOCKED_WORDS = new Set([...NON_HEADLESS, ...MISSING_SUBCOMMANDS, 'login']);

// A87: a nested subcommand of a KNOWN subcommand that must not run here. Classification is by the top-level
// subcommand, so without this `mcp login` inherited `mcp`'s pass. MEASURED 2026-12-07 through the shipped v0.2.60
// bundle on grok 1.0.104 (win32, throwaway home, fake MCP + OAuth server on loopback, quota 0): `grok mcp login <NAME>`
// ("Sign in to an MCP server in the browser") opened Chrome as grok's child on the sign-in page and waited for a person
// until grok_cli's 20 s cap. The call returned `timeout` with a sign-in URL that was already dead, and the Chrome stayed
// running after it. It waits for a person, its browser outlives the call, and it signs in to an account — A29's three
// marks, the same reason top-level `login` is refused. Every word after the parent is scanned, not just the next one:
// grok accepts hidden global value flags there (`--api-key <K>`, `--statsig-overrides <O>` — `completions bash`,
// 1.0.104) that no table here gives a value, so their value would sit in the slot ahead of `login`. The cost is refusing
// a server that is literally named `login` (`mcp remove login`) and `mcp help login` — fail closed, with a message that
// names the command.
// A113: `memory serve` is hidden — only `completions` lists it. Its own page on 1.0.116: "Serve memory to this user's grok
// processes over a local socket until idle", so it outlives the call.
const NESTED_BLOCKED: ReadonlyMap<string, ReadonlySet<string>> = new Map([['mcp', new Set(['login'])], ['memory', new Set(['serve'])]]);

// Two regimes, because the snapshot above is not trustworthy forever.
//
// CERTAIN parse (nothing ambiguous precedes the first positional). grok's grammar is
// `[OPTIONS] [PROMPT] [COMMAND]`, so the subcommand is one of TWO slots: positional[0] when grok knows
// it as a subcommand, else positional[0] is a PROMPT grok drops and positional[1] is the COMMAND. Scan
// slot 0, and slot 1 too when slot 0 is not a known subcommand. `sessions search dashboard` still runs
// (slot 0 `sessions` IS a subcommand, so slots after it are its arguments — measured on 1.0.13, grok
// returns a real hit for that query). But `anyword wrap <cmd>` is refused: MEASURED 2026-10-09 on 1.0.44,
// grok dropped the prompt `anyword` and ran `wrap` (a non-headless subcommand that executes a local
// command), so a denylisted word in the COMMAND slot must be caught. This runs BEFORE bareGrokPrompt in
// runGrokCli and must not lean on it standing down — A52's prompt-flag runs reach here first, and the
// bare-word refusal that used to backstop this does not fire for them.
//
// UNCERTAIN parse (grokPositionals saw a flag before the first positional that it cannot prove to be
// self-contained — anything other than `--x=y` or a VALUE_FLAGS entry, which includes every boolean
// and every flag this snapshot does not list): the flag might have swallowed the next token, so the
// subcommand slot cannot be pinned and every positional is scanned. Measured on 1.0.5, `grok --sandbox
// workspace dashboard` parsed as flag-value + COMMAND while --sandbox was missing from the list — so
// testing only the first positional let a TUI command through. Here every positional is refused instead.
//
// Staleness therefore fails CLOSED: a value flag added after this snapshot makes the parse uncertain,
// which widens blocking rather than opening a hole. The cost is refusing an argument that happens to
// equal one of the reserved words (BLOCKED_WORDS: the NON_HEADLESS set plus `login` and `import`) when
// ANY flag grokPositionals does not know takes a value precedes it — a RECOGNISED boolean (`--minimal`,
// `--debug`, `-c`) does this too, so `--minimal sessions search wrap` (a real search) is refused. A clear
// refusal naming the word, never a hung spawn.
export function blockedGrokWord(args: string[]): string | undefined {
  const { positionals, subcommandCertain } = grokPositionals(args);
  const scanned = !subcommandCertain
    ? positionals
    : KNOWN_SUBCOMMANDS.has(positionals[0]) ? positionals.slice(0, 1) : positionals.slice(0, 2);
  // In order, so the refusal names the first command the scan meets: a blocked word, or a NESTED_BLOCKED parent with
  // one of its words anywhere after it (A87). Checking the blocked words first named top-level `login` for
  // `--no-auto-update mcp login x` (an uncertain parse scans every positional), which sent the user to the xAI sign-in.
  // An uncertain parse cannot know which reading grok takes — `--harness mcp login x` gives `mcp` to `--harness` and
  // runs top-level `login` — so both are refused, and the message names the left-to-right one.
  // `scanned` is a prefix of `positionals`, so index i is the same word in both.
  for (let i = 0; i < scanned.length; i++) {
    const tok = scanned[i];
    if (BLOCKED_WORDS.has(tok)) return tok;
    const nested = NESTED_BLOCKED.get(tok);
    if (nested === undefined) continue;
    const hit = positionals.slice(i + 1).find((w) => nested.has(w));
    if (hit !== undefined) return `${tok} ${hit}`;
  }
  return undefined;
}

// Every subcommand `grok --help` lists on 1.0.30 (measured 2026-09-22; was 1.0.13 2026-09-06),
// plus the aliases it documents beside them (`du` -> disk-usage, `version` -> v).
//
// Read the staleness of this list the OPPOSITE way from BLOCKED_WORDS above. That one is a
// denylist: going stale makes it over-block, which is safe. This one is an allowlist, so a
// subcommand grok adds after this snapshot would be REFUSED here — a false block on a working
// command. What keeps that cheap is the refusal: it names the token and says to run it in a
// terminal, so the user is never left without a path. (The rule used to stand down whenever the
// subcommand slot was uncertain too; from A52 it did so only when a subcommand it knows followed, and since
// A83 a flag no table knows before the first word refuses the run — see bareGrokPrompt.)
//
// ⚠️ When grok adds a subcommand, DECIDE WHICH SET IT BELONGS IN — do not reflexively add it here.
// Adding it here only lifts a false block. If the subcommand cannot run headless, or starts
// something that outlives the call, or acts on the owner's account, it belongs in NON_HEADLESS,
// which fails closed and survives an unrecognised leading flag. A29 is exactly that mistake made
// concrete: the earlier wording of this line said "add it here", and `cursor-worker` — remote
// work on the owner's subscription — is precisely what must not go here.
//
// A30 (measured 2026-09-22): `usage` was missing, so `grok usage <SESSION_ID>` — the one CLI
// surface carrying real per-session tokens and cost, and a pure read of ~/.grok that spends
// nothing — was refused without spawning, while every delegation row already stores that id.
const KNOWN_SUBCOMMANDS = new Set([
  'agent', 'clone', 'completions', 'dashboard', 'doctor', 'du', 'disk-usage', 'export', 'help',
  'inspect', 'leader', 'login', 'logout', 'mcp', 'memory', 'models', 'plugin', 'sessions',
  'setup', 'trace', 'update', 'usage', 'version', 'v', 'worktree', 'wrap',
]);

// A52: the rest of what `grok --help` lists on 1.0.44 (2026-09-30) — 1.0.50 prints the same top-level help,
// byte for byte (2026-10-12), and 1.0.70 lists the same flags plus `--add-dir` (2026-10-28). Read only by
// parseGrokArgs, for the prompt rule; the denylist keeps the loose grokPositionals above, which fails closed on
// anything it does not know.
//
// Unlike the denylist, the prompt rule DEPENDS on these tables, and their staleness cuts both ways. A
// flag grok adds that no table knows makes the rule refuse the run when it stands before the first word
// (A83), and cuts the words after it from a prompt run's history row (promptGrokSends) — the closed side. A flag whose arity changes (a value flag that becomes a switch, or the reverse) hands the
// rule the wrong token, and a bare word can slip through — the open side. probe:contract compares flag
// names, and a page's text only as a hash: the snapshot test below catches an added flag, and a changed
// one shows only as a changed page, which says neither which flag nor what it now takes.
//
// `-r/--resume [<SESSION_ID_OR_TITLE>]` and `-w/--worktree [<WORKTREE>]` take an optional value, and
// clap gives it the next token that does not start with "-" — a lone "-" counts — even when that token
// names a subcommand: `-w worktree create` is a worktree called "worktree" plus the prompt "create"
// (contract §15), and `-w - sessions list` runs `sessions list` (measured 2026-10-09).
//
// `--fork [<SESSION_ID_OR_TITLE>]` is new in 1.0.116 ("Fork a session by ID or title into a new session, or the most recent
// if omitted") and reads its value the same way. MEASURED 2026-12-21 on 1.0.116 (contract §16 "1.0.116 재측정"): clap
// passed `--fork --version` and `--fork=x --version`; `--fork sessions --help` printed the top-level page and `--fork -
// sessions --help` the `sessions` page; `--fork nosuch sessions list` ran only `sessions list`, as `--resume` beside it did;
// and a prompt run sent "hi there" for `-p hi --fork <id> there`. Its value is a session, never a prompt word.
const OPTIONAL_VALUE_FLAGS = new Set(['-r', '--resume', '-w', '--worktree', '--fork']);
const BOOLEAN_FLAGS = new Set([
  '--always-approve', '-c', '--continue', '--debug', '--disable-web-search', '--fork-session',
  '--fullscreen', '-h', '--help', '--include-partial-messages', '--minimal', '--no-alt-screen',
  '--no-plan', '--no-subagents', '--oauth', '--restore-code', '-v', '--version', '--verbatim',
  // Not in --help; grok accepts it, and every spawn here carries it (contract §1, probe:contract).
  '--no-auto-update',
  // Not in --help either: switches grok 1.0.44 accepts, classified by clap itself (2026-10-09) — `F
  // --version` printed the version and `F=x --version` failed with "unexpected value". `--yolo` and
  // `--dangerously-skip-permissions` are clap aliases of --always-approve, `--trust-folder` of --trust,
  // and `-V` of --version.
  '--yolo', '--dangerously-skip-permissions', '--trust', '--trust-folder', '--memory-flush',
  '--no-wait-for-background', '--fs-read', '--fs-write', '--terminal', '--todo-gate', '--log-sampling',
  '--force-login', '--no-ask-user', '--experimental-memory', '--no-memory', '--leader', '--no-leader', '-V',
  // Hidden switches 1.0.70 accepts, classified the same way (2026-10-28).
  '--endless-retries', '--exclude-workspace-context', '--retry-all-inference-errors',
  // Hidden switches new in 1.0.92, found by the first scan (2026-11-28, the same probes over the binary's 332 unlisted
  // `--name` spellings and every letter; 1.0.70 called each an "unexpected argument"). `--single-turn` names --no-wait-for-background in its
  // error, and `-fx` fails on `-x`, so `-f` is a switch a cluster may continue past (prompt-flags.ts lists it too).
  // Unknown, these made the prompt rule stand down before `Say sessions`, which 1.0.92 sends to the model (A83).
  '--auto-review', '--force', '--plan', '--single-turn', '-f',
  // Six more, new in 1.0.92 too, found by the #229 re-check: the binary keeps a flag's aliases right after its name with
  // no separator ("disable-indexing" + "warm-request-context" + "skip-worktree-setup" + "show-thinking"), so a `--name`
  // scan misses them, and `grok completions bash` lists canonical names only. Their `=x` errors name
  // --disable-indexing ("Accepted and ignored"), --no-auto-update and --include-partial-messages.
  '--disable-indexing', '--warm-request-context', '--skip-worktree-setup', '--show-thinking', '--disable-auto-update',
  '--stream-partial-output',
  // A119: hidden, listed by `completions bash` on 1.0.116 (2026-12-23, the same probes). grok ends both with "The --cloud (or
  // --background) flag has been deprecated.", exit 1, no request.
  '--cloud', '--background', '-b',
]);
// Value flags grok 1.0.44 accepts but --help does not list, classified the other way round (`F
// --version` failed with "a value is required", `F=x --version` printed the version). They stay out of
// VALUE_FLAGS so the denylist goes on treating them as unknown — its closed side. `--print` is missing on
// purpose: clap names it --single, a prompt flag, so it lives with the others in prompt-flags.ts (A62) and in
// PROMPT_VALUE_FLAGS below, and bareGrokPrompt leaves its runs to the hook and the recorder. The last five are 1.0.70's (2026-10-28): `F
// --version` said a value is required for each, and `F=x --version` printed the version or, where grok checks
// the value (a number, `Name: Value`, `ask`), failed with "invalid value" — never "unexpected value". None
// carries the prompt: `--conversation-history-file` is a "File of prior messages the first prompt carries"
// (the binary's own text).
const HIDDEN_VALUE_FLAGS = new Set([
  '--append-system-prompt', '--load', '--client-identifier', '--storage-mode', '--installer',
  '--compaction-mode', '--compaction-detail', '--hunk-tracker-mode', '--background-wait-timeout',
  '--background-shell-timeout', '--conversation-history-file', '--harness', '--header', '--mode',
  // New in 1.0.92 (A83, measured as above): `--new-session-id`, `--workspace` and `--worktree-base` name --session-id,
  // --cwd and --worktree-ref in "a value is required", and `-H` is --header's short (`-Hx` fails on the header value).
  '--new-session-id', '--workspace', '--worktree-base', '-H',
  // A119: as above, 1.0.116. `--api-key` and `--auth-token` set nothing there: with a session the request went out on the
  // session, without one grok sent none, and it says so ("This build has no sign-in that reads them") — contract §16.
  '--exclude-tools', '--api-key', '--auth-token', '--image', '--plugin-dir', '--min-version', '--statsig-overrides',
]);
// grok prints help or its version and exits, so a bare word beside one of these is never sent
// (measured 2026-10-09: `--help sesions`, `sesions --help`, `-h x`, `--version x`, `-v x` and `-V x`
// all exited 0 with no request).
const PRINTS_AND_EXITS = new Set(['-h', '--help', '-v', '--version', '-V']);
// The prompt flags whose value 1.0.92 made optional (`-p, --single [<PROMPT>]`): they take the next token only when grok
// would (`promptFlagTakes`), or `-p --help` would hide the help from printsAndExits (A81) and `-p -- Say` the separator
// (A80) — both measured 2026-11-28. `--print`, --single's hidden alias (A62), is in no table grokFlagTables reads, but the
// parse must know it: a flag it does not know cuts the words after it from the history row (promptGrokSends).
const PROMPT_VALUE_FLAGS = new Set(['-p', '--single', '--print']);

/**
 * The flag tables above that list `name`. Read by the test that holds every long flag in the
 * probe:contract snapshot to exactly one table: the probe compares flag names (a page's text only as a
 * hash), so a refreshed snapshot with a new flag fails that test until someone decides whether the flag
 * takes a value.
 */
export function grokFlagTables(name: string): string[] {
  const tables: [string, Set<string>][] = [
    ['VALUE_FLAGS', VALUE_FLAGS], ['HIDDEN_VALUE_FLAGS', HIDDEN_VALUE_FLAGS],
    ['OPTIONAL_VALUE_FLAGS', OPTIONAL_VALUE_FLAGS], ['BOOLEAN_FLAGS', BOOLEAN_FLAGS],
  ];
  return tables.filter(([, set]) => set.has(name)).map(([table]) => table);
}

/**
 * The subcommand sets above that list `name`. Read by the test that holds every subcommand in the probe:contract
 * snapshot to at least one of them (A79): one in neither is refused only by the prompt rule, which stands down for
 * a prompt-flag run (and, until A83, did behind a flag no table knows — such a flag now refuses the run).
 */
export function grokSubcommandSets(name: string): string[] {
  const sets: [string, Set<string>][] = [['KNOWN_SUBCOMMANDS', KNOWN_SUBCOMMANDS], ['NON_HEADLESS', NON_HEADLESS]];
  return sets.filter(([, set]) => set.has(name)).map(([label]) => label);
}

interface GrokParse {
  /** Bare tokens in order, then every token after `--`. */
  positionals: string[];
  /** Where each positional stands in the arguments (same order). */
  positionalAt: number[];
  /** Where `--` stood: its index in the arguments, and how many positionals came before it. */
  separator?: { at: number; positionalsBefore: number };
  /** The flags no table above knows, seen before the first positional, in order: a value may hide there. */
  unknownFlags: string[];
  /** Where the first flag no table above knows stands, before `--` — after the first positional too. */
  unlistedAt?: number;
  /** Flags that took the next token, where that explains the first positional — see `note`. */
  consumed: { flag: string; value: string }[];
  /** A help or version flag: grok prints and exits, and runs nothing. */
  printsAndExits: boolean;
}

// grok's own reading of its arguments, as far as the tables above describe it: `--x=y` and `-xy`
// carry their value, value flags take the next token whatever it is, optional-value flags take the
// next token unless it is an option, switches may cluster (`-cv`), and `--` ends the options.
// One known gap (contract §16, "1.0.92 재측정"): grok 1.0.92's value flags take no token that starts with "-", a bare
// `--` included — clap refuses the run instead ("a value is required …", or "unexpected argument '-x'" for `--cwd -x`; for a
// bare `--` after --model/-m or --cwd, exit 2 and no request) — while this parse lets the flag take it. The rules here then judge a run grok will refuse, so the gap
// decides only how that run is refused or recorded.
function parseGrokArgs(args: string[]): GrokParse {
  const out: GrokParse = { positionals: [], positionalAt: [], unknownFlags: [], consumed: [], printsAndExits: false };
  // Only what happens before the first positional decides which token that is. An optional-value
  // flag's value is always worth naming; a value flag's only when it names a subcommand, which is the
  // one a reader would otherwise think grok runs.
  const note = (flag: string, value: string, optional: boolean) => {
    if (out.positionals.length === 0 && (optional || KNOWN_SUBCOMMANDS.has(value))) out.consumed.push({ flag, value });
  };
  const takesValue = (flag: string, i: number): number => {
    const next = args[i + 1];
    if (next !== undefined) note(flag, next, false);
    return i + 1;
  };
  const takesPrompt = (flag: string, i: number): number => (promptFlagTakes(args[i + 1]) ? takesValue(flag, i) : i);
  const takesOptional = (flag: string, i: number): number => {
    const next = args[i + 1];
    if (next === undefined || (next.startsWith('-') && next !== '-')) return i;
    note(flag, next, true);
    return i + 1;
  };
  const unknown = (flag: string, at: number) => {
    out.unlistedAt ??= at;
    if (out.positionals.length === 0) out.unknownFlags.push(flag);
  };
  for (let i = 0; i < args.length; i++) {
    const tok = args[i];
    if (tok === '--') {
      out.separator = { at: i, positionalsBefore: out.positionals.length };
      out.positionals.push(...args.slice(i + 1));
      out.positionalAt.push(...args.slice(i + 1).map((_, k) => i + 1 + k));
      break;
    }
    if (tok.startsWith('--')) {
      // `--x=y` carries its own value, so it can never take the next token, whether or not this
      // wrapper knows the name. (Counting it as unknown let a subcommand further right make the rule
      // stand down — the pre-merge review measured a prompt reaching the model that way.)
      if (tok.includes('=')) continue;
      if (PRINTS_AND_EXITS.has(tok)) out.printsAndExits = true;
      if (PROMPT_VALUE_FLAGS.has(tok)) i = takesPrompt(tok, i);
      else if (VALUE_FLAGS.has(tok) || HIDDEN_VALUE_FLAGS.has(tok)) i = takesValue(tok, i);
      else if (OPTIONAL_VALUE_FLAGS.has(tok)) i = takesOptional(tok, i);
      else if (!BOOLEAN_FLAGS.has(tok)) unknown(tok, i);
      continue;
    }
    if (tok.startsWith('-') && tok.length > 1) {
      // A short flag, or a cluster of them: switches may run together; a value flag ends the
      // cluster and takes the rest of it, the part after `=`, or the next token, as its value. `=`
      // ends the letters (`-cm=foo` is `-c -m=foo`): everything after it is a value, never more flags,
      // and never an unknown flag — so a token containing `=` is self-contained like `--x=y`, and does
      // not mark the parse unknown (that is the hole round 1 closed for `--x=y`, kept closed here).
      const eq = tok.indexOf('=');
      const letters = eq === -1 ? tok : tok.slice(0, eq);
      const attached = eq === -1 ? undefined : tok.slice(eq + 1);
      for (let j = 1; j < letters.length; j++) {
        const flag = `-${letters[j]}`;
        const inlineRest = letters.slice(j + 1); // more letters, e.g. the "grok" of -mgrok
        const value = inlineRest !== '' ? inlineRest : attached;
        if (VALUE_FLAGS.has(flag) || HIDDEN_VALUE_FLAGS.has(flag)) {
          if (value !== undefined) note(flag, value, false);
          else i = PROMPT_VALUE_FLAGS.has(flag) ? takesPrompt(flag, i) : takesValue(flag, i);
          break;
        }
        if (OPTIONAL_VALUE_FLAGS.has(flag)) {
          if (value !== undefined) note(flag, value, true);
          else i = takesOptional(flag, i);
          break;
        }
        if (!BOOLEAN_FLAGS.has(flag)) { if (eq === -1) unknown(flag, i); break; }
        if (PRINTS_AND_EXITS.has(flag)) out.printsAndExits = true;
      }
      continue;
    }
    out.positionals.push(tok);
    out.positionalAt.push(i);
  }
  return out;
}

/**
 * Whether a prompt flag stands before `--` (after it a flag is only text). Read on the whole argument list, then placed:
 * on 1.0.92 a prompt flag right before `--` has no value of its own and the words after `--` are the prompt — `-p -- Say`
 * ran headless and sent "Say", `--memory-flush -p -- x` sent "x" (MEASURED 2026-11-28, synthetic session, 404 loopback) —
 * while the arguments before `--` alone are a lone `-p`, which is no prompt run (the first build of the A80 fix refused
 * those runs as bare prompts that way).
 */
function promptFlagBeforeSeparator(args: string[], parse: GrokParse): boolean {
  const run = promptRunOf(args, parse);
  return run !== undefined && (parse.separator === undefined || run.at < parse.separator.at);
}

/**
 * The prompt flag that makes this a prompt run: `extractPromptRun`'s, or — A82 — one that ends the arguments after a
 * PROMPT word. 1.0.92 gives that flag no value and sends the words before it: `Say -p`, `Say --single` and `Say --print`
 * sent "Say", `Say ok. -p` "Say ok." (MEASURED 2026-11-28, synthetic session, 404 loopback); the bare-prompt rule had
 * refused them as prompts for the interactive UI. With no word before it, it is still none (`-p` alone and
 * `--memory-flush -p` read stdin: "prompt is empty"), and so it is after a subcommand (`sessions search -p` ended
 * "unexpected argument '-p'"), after `--` (text), or behind a flag no table knows (the first word may be its value).
 */
function promptRunOf(args: string[], parse: GrokParse = parseGrokArgs(args)): ReturnType<typeof extractPromptRun> {
  const run = extractPromptRun(args);
  // A84 (MEASURED 2026-11-29 through the shipped v0.2.58 bundle): after `--` a token is text, whatever it reads like —
  // `sessions search -- "-p x"` searched, yet was taken for a prompt run (git twice, a history row for a search). `--` is
  // placed by the parse every rule in this file reads, which the leaf reader, holding no flag table, cannot do. Where a
  // value flag stands right before `--`, that parse lets the flag take it; grok refuses such a run at clap instead ("a
  // value is required …", exit 2, no request — contract §16, re-measured on 1.0.92 in the pre-merge review), so that
  // reading decides only how a run grok refuses is recorded. extractPromptRun returns the first prompt flag it can name, so
  // one found after `--` means there is none it can name before it.
  if (run !== undefined) return parse.separator !== undefined && run.at > parse.separator.at ? undefined : run;
  const at = trailingPromptFlag(args);
  if (at === undefined || parse.separator !== undefined || parse.unknownFlags.length > 0) return undefined;
  const first = parse.positionals[0];
  return first === undefined || KNOWN_SUBCOMMANDS.has(first) ? undefined : { prompt: '', at, valueAt: at, file: false };
}

/** The first positional when grok would read it as a PROMPT, with the parse that says why. */
function bareGrokPrompt(args: string[]): { word: string; parse: GrokParse } | undefined {
  const parse = parseGrokArgs(args);
  if (parse.printsAndExits) return undefined;
  // A prompt flag before `--` makes this a headless prompt run, which the hook gates and the recorder
  // records like any other. Up to 1.0.70 grok refused a positional PROMPT beside one — "the argument '--single
  // <PROMPT>' cannot be used with '[PROMPT]'", exit 2, no request (measured 2026-10-09 for -p,
  // --single=, --prompt-file, --prompt-json and a PROMPT written first). 1.0.92 runs it instead and joins the
  // words into the prompt (A80, measured 2026-11-28 — `Say --single ok.` sent "Say ok."); the recorder now
  // keeps what grok sends (promptGrokSends). After `--` it is only text.
  if (promptFlagBeforeSeparator(args, parse)) return undefined;
  const first = parse.positionals[0];
  if (first === undefined) return undefined;
  if (parse.separator?.positionalsBefore === 0) return { word: first, parse };
  // A flag no table knows, before the first word, may or may not take the next token, so which word grok reads first —
  // and whether a later one is the prompt — cannot be told. A52 stood down here when a subcommand grok knows followed.
  // A83 (MEASURED 2026-11-28 on 1.0.92): that no longer holds — 1.0.92 reads every word after a PROMPT word, subcommand
  // names included, as more prompt (`fix the bug sessions list` and `--new-session-id <uuid> Say sessions` sent the
  // whole sentence; 1.0.44 ran the subcommand). Modelling both readings left a hole in each of three review rounds (a
  // second unknown flag, a switch inside a cluster ahead of a value letter, nothing left before `--`), so the rule does
  // not guess any more: refuse until the flag is classified. 1.0.92 has no such flag (contract §16 lists how the hidden
  // ones were found). A flag after the first word cannot move it, so the plain rule below covers that.
  if (parse.unknownFlags.length > 0) return { word: first, parse };
  return KNOWN_SUBCOMMANDS.has(first) ? undefined : { word: first, parse };
}

/**
 * docs/10 A63: `--memory-flush` is a hidden switch (contract §16). On grok 1.0.44, with memory on, it sent the earlier
 * session's prompt to the model in a non-interactive request — exit 0, no auth gate (`mayRunTurn` sees no prompt flag) and
 * no history row. MEASURED 2026-11-04 on 1.0.70 through the shipped v0.2.51 bundle (synthetic session, both grok API URLs
 * on a loopback answering 404): `--experimental-memory -c --memory-flush` and `-c --memory-flush` ended "memory flush
 * skipped: Memory is turned off for this session." (exit 1, no POST) in the three setups tried; in the one that recorded
 * each request's mode, 8 of 9 carried `x-grok-client-mode: headless` and one no such header — not the interactive UI.
 * Beside a subcommand, 1.0.70 ran only the subcommand (`--memory-flush sessions list` listed the sessions, exit 0, no
 * flush message, no POST); no other version was measured that way, so it is refused wherever it stands before `--`,
 * subcommand or not, unless a prompt flag makes the run a prompt run — that one the hook gates and the recorder records
 * like any other. Help and version still print and exit (contract §16). Only this exact spelling is matched: 1.0.70's
 * clap rejects `--memory-f`, `--memory` and `--memory_flush` (exit 2, measured), so it infers no prefix.
 *
 * 1.0.92 lists it in `--help` ("Wait for memory capture before a headless run exits"). MEASURED 2026-11-28 (synthetic
 * session, 404 loopback): alone it ends "--memory-flush without a prompt requires --resume/-r or --continue/-c" (exit 1,
 * no request); `-c --memory-flush` in a folder with no session ends "No session found for current directory" (9 GETs,
 * no POST); `--memory-flush sessions list` ran only the subcommand. With a session to continue it was not measured, so
 * the refusal stands.
 */
function memoryFlushRun(args: string[]): boolean {
  const parse = parseGrokArgs(args);
  if (parse.printsAndExits) return false;
  const options = args.slice(0, parse.separator?.at ?? args.length);
  if (!options.some((t) => t === '--memory-flush' || t.startsWith('--memory-flush='))) return false;
  return !promptFlagBeforeSeparator(args, parse);
}

/**
 * A run that names no subcommand, carries no prompt flag and asks for neither help nor the version: grok's interactive UI
 * with nothing to send. docs/09 §4 F left "refuse these too?" open after A52; decided 2026-11-04 (the owner had the open
 * judgments done as recommended). MEASURED that day on grok 1.0.70 through the shipped v0.2.51 bundle (synthetic session,
 * both grok API URLs on a loopback answering 404, a 15 s cap): `-w probewt`, `--always-approve` and a lone `--` sent GETs
 * marked `x-grok-client-mode: interactive` (and one with no such header), no POST, and hung to the cap, and `-w` left a
 * grok worktree registered in the
 * repo; `-c` ended at once with "No session found for current directory" — with a session there it would continue that
 * one in the same UI (not measured: the folder's only `-p` run had failed, and `-c` still found none). A run with
 * `--memory-flush` is the exception — it runs headless, not in that UI — so memoryFlushRun refuses it first, with its own
 * message.
 *
 * "No positional" is read with parseGrokArgs, so it agrees with the A52 rule above on every token: a value flag's value and
 * an optional value (`-w <name>`, `-r <id>`) are not positionals, and neither is anything when `--` ends the arguments.
 * A flag no table knows is refused like the rest when nothing else is there: a new switch opens the same UI, and a new
 * value flag's value is not a subcommand. The cost is a new grok flag that prints and exits — refused until it is in
 * PRINTS_AND_EXITS; the message sends the user to a terminal, as for an unknown subcommand.
 */
function promptlessRun(args: string[]): boolean {
  const parse = parseGrokArgs(args);
  if (parse.printsAndExits || parse.positionals.length > 0) return false;
  return !promptFlagBeforeSeparator(args, parse);
}

/**
 * The first positional, when grok would read it as a PROMPT rather than a subcommand.
 *
 * A11 (docs/10, MEASURED 2026-09-06 through the shipped bundle):
 *   ["sesions"]          -> status timeout, the whole 60s budget burned, and a stderrTail of
 *                           unreadable ANSI TUI frames
 *   ["sesions", "list"]  -> status error, exit 2, 793ms, "unexpected argument 'list' found"
 *
 * grok's usage is `grok [OPTIONS] [PROMPT] [COMMAND]`. A lone unknown token is therefore a
 * PROMPT, and a prompt with no `-p` opens the interactive UI. A52 (MEASURED 2026-10-09, synthetic
 * session, 401 loopback): that UI does not just wait — it sends the word to the model within
 * seconds, a turn with no auth gate, no promptRun and no history row. 1.0.92 writes `[PROMPT]...`: the
 * words that follow join the prompt rather than ending in exit 2 — `hello world` opened the same UI and
 * sent "hello world" to the model (MEASURED 2026-11-28, synthetic session, 404 loopback, 3 POSTs).
 *
 * Returns undefined — do not block — when there is no positional, when help or the version is asked
 * for, when a prompt flag makes it a headless prompt run (the hook's and the recorder's case), or when the
 * first positional is a subcommand grok knows and no flag no table knows stands before it (A83: such a
 * flag refuses the run until it is classified). A52: the flags grok accepts no longer make the parse
 * uncertain, `-r`/`-w` take their value first, and the first word after a leading `--` is the prompt.
 */
export function unknownGrokSubcommand(args: string[]): string | undefined {
  return bareGrokPrompt(args)?.word;
}

// A2: the prompt-flag parser lives in its own leaf module so the PreToolUse hook bundle can
// import it without inlining this file and everything it depends on. Re-exported for callers.
export { extractPromptRun } from './prompt-flags.js';

/**
 * The user query grok sends for a prompt-flag run, for the history row's preview.
 *
 * A80 (MEASURED 2026-11-28 on grok 1.0.92: synthetic session, both API URLs on a 404 loopback, the POST bodies read
 * there): grok joins the prompt flag's value and every positional — those after `--` too — in argv order with one
 * space. `--single Say ok.`, `Say --single ok.`, `--single Say -- ok.`, `-pSay ok.` and `--single=Say ok.` each sent
 * "Say ok."; `-p Say it ok.` sent "Say it ok.". The row used to keep the flag's value alone. `--prompt-file` and
 * `--prompt-json` keep naming their file (we never read it). A flag found after `--` is text, so the run is no prompt run
 * at all (A84 — promptRunOf). The other words are read with the prompt flag and its value taken out, so a prompt flag's value
 * never counts twice. An empty value adds no word:
 * `--single= Say` sent "Say" (measured the same day), and neither does a separated token the flag does not take
 * (`promptFlagTakes`): `-p --always-approve Say` sent "Say", `-p -- Say --output-format json` "Say --output-format json".
 *
 * Past a flag no table knows the row keeps only what no flag can take — the prompt flag's value and the words after
 * `--`: such a flag may take one or more of the words after it as its value (#229: `--modle grok-4 -p Fix`, a typo grok
 * 1.0.92 ends "unexpected argument", recorded "grok-4 Fix", where v0.2.54 recorded "Fix"). The row may then miss a word
 * grok sends; it never holds one grok does not.
 */
export function promptGrokSends(args: string[]): string | undefined {
  const parse = parseGrokArgs(args);
  const run = promptRunOf(args, parse);
  if (run === undefined || run.file) return run?.prompt;
  // One reading of the whole argument list, so every flag keeps the neighbours it has there: taking the prompt flag out
  // and reading again let `-w`/`-r` (an optional value) swallow the next word — `-w -p Fix it` recorded "Fix" where
  // grok sent "Fix it" (#229 review; measured in a git repository). The positionals at the flag's and its value's
  // places are left out, wherever extractPromptRun and the parse read the flag apart.
  const unlisted = parse.unlistedAt;
  const kept = parse.positionalAt.filter((at) => at !== run.at && at !== run.valueAt
    && (unlisted === undefined || at < unlisted || (parse.separator !== undefined && at > parse.separator.at)));
  const words = kept.map((at) => args[at]);
  const before = kept.filter((at) => at < run.at).length;
  const value = run.prompt === '' ? [] : [run.prompt];
  return [...words.slice(0, before), ...value, ...words.slice(before)].join(' ');
}

export function isBlockedGrokCommand(args: string[]): boolean {
  return blockedGrokWord(args) !== undefined;
}

export interface GrokCliDeps {
  spawn: SpawnFn;
  env: NodeJS.ProcessEnv;
  /** Injected for tests; defaults to the same porcelain reader runDelegate uses. */
  gitChangedFiles?: GitChangedFilesFn;
  /** Injected for tests; defaults to `defaultFolderStarts`. Asked only for a start failure a folder can cause. */
  folderStarts?: FolderStartsFn;
  /** Injected for tests; defaults to `process.platform`. */
  platform?: NodeJS.Platform;
  /** Injected for tests; defaults to the same folder check runDelegate uses. */
  dirExists?: DirExistsFn;
}

export interface GrokCliResult {
  /** `cancelled` (A106): the caller withdrew the call and grok was stopped — not the unanswered confirmation of the `cancelled` field. */
  status: 'ok' | 'error' | 'blocked' | 'timeout' | 'cancelled';
  exitCode: number | null;
  /**
   * A25 (docs/10, MEASURED 2026-09-06): the directory this call resolved to — `opts.cwd` when the
   * caller gave one, `process.cwd()` otherwise. Required, not optional: the caller that writes the
   * delegation history had to guess it and guessed `''`, which no cwd-scoped dashboard can match.
   * Re-deriving the default at the call site was rejected — A7 came from exactly that (one default
   * defined in two places, then drifting), so the run reports the directory it used.
   */
  cwd: string;
  stdoutTail?: string;
  /** Set only when stdout was cut. Absent means stdoutTail IS the whole output. */
  stdoutTruncated?: boolean;
  /** Original stdout length in characters, present only alongside stdoutTruncated. */
  stdoutTotalChars?: number;
  stderrTail?: string;
  mode: AuthMode;
  billing: Billing;
  message?: string;
  /**
   * True when a run whose args carried a prompt was spawned — a real grok turn (A2) — and set with `filesChanged`.
   * Absent otherwise: when the args carried no prompt (runs that change state, such as `memory clear` and
   * `sessions delete`, included), and when the call was refused or its spawn never started.
   */
  promptRun?: boolean;
  /** Prompt runs only: git porcelain delta (after \ before) around the spawn, as delegate does. */
  filesChanged?: string[];
  /** Which end of a truncated stdout `stdoutTail` holds. Absent when nothing was cut (A15). */
  stdoutKept?: 'head' | 'tail';
  /** True when a confirmation prompt went unanswered: the command ran and did NOTHING (A9). */
  cancelled?: boolean;
  /**
   * True when the run failed because xAI refused its model request with HTTP 402 (Payment Required). `message` then says
   * what that means — as delegate's `paymentRequired` does. Absent otherwise.
   */
  paymentRequired?: boolean;
  /**
   * True when the run failed because the API that took its request refused it as rate limited (HTTP 429). `message` then
   * says what that means — as delegate's `rateLimited` does. Absent otherwise.
   */
  rateLimited?: boolean;
  /**
   * True when the output may end mid-text: the run hit its cap (whatever was read — grok was killed), or the read stopped
   * at the exit grace before stdout ended, because something grok started still held it (A41). Absent when the run
   * exited and stdout reached its end.
   */
  stdoutCutShort?: boolean;
}

/**
 * Clip the output and SAY SO when something was dropped. The cap itself is a deliberate token
 * budget (docs/04), but an unmarked fragment is indistinguishable from the whole answer — and
 * some subcommands genuinely exceed it: `grok inspect --json` measured ~81 KB, of which any
 * 4000-char slice is under 5% and does not parse as JSON.
 */
export const STDOUT_TAIL_CHARS = 4000;
/** What a call without timeout_ms gets; the tool description states it. */
export const GROK_CLI_DEFAULT_TIMEOUT_MS = 60_000;
/** Ceiling for an explicit max_chars. Big enough for `inspect --json` (~81 KB), and no bigger. */
export const MAX_STDOUT_CHARS = 100_000;

/**
 * Which end of the output carries the meaning.
 *
 * A15 (docs/10, MEASURED 2026-09-06 through the shipped bundle): `grok inspect` printed 7269
 * characters and we kept the last 4000, so the slice began mid-line inside a plugin command
 * list. Everything inspect exists to report — grok home, model, auth, where each setting came
 * from — is printed FIRST, and was exactly what got thrown away. Help output is the same shape,
 * and `grok --help` lost its head to this rule in the very session that fixed it.
 *
 * Everything else keeps the tail, because a command log ends with its outcome.
 *
 * A94: read with parseGrokArgs, so a switch in front (`--debug inspect`, `-c inspect`, `-vh`) does not lose the head. A
 * run that only prints help or its version keeps it whatever else it carries. A flag no table knows may have taken the word
 * as its value, a word after a leading `--` is the prompt, and in a run that sends one it is part of it: all keep the tail.
 */
export function keepsHead(args: string[]): boolean {
  const parse = parseGrokArgs(args);
  const { positionals, separator, unknownFlags, printsAndExits } = parse;
  if (printsAndExits) return true;
  if (promptRunOf(args, parse) !== undefined) return false;
  if (unknownFlags.length > 0 || separator?.positionalsBefore === 0) return false;
  return positionals[0] === 'inspect' || positionals[0] === 'help';
}

/** An explicit cap, clamped: nonsense and absurd values fall back to the default budget. */
function resolveMaxChars(requested?: number): number {
  if (requested === undefined || !Number.isFinite(requested) || requested < 1) return STDOUT_TAIL_CHARS;
  return Math.min(Math.floor(requested), MAX_STDOUT_CHARS);
}

function clipStdout(
  stdout: string,
  keep: 'head' | 'tail',
  maxChars: number,
  cutShort: boolean,
): Pick<GrokCliResult, 'stdoutTail' | 'stdoutTruncated' | 'stdoutTotalChars' | 'stdoutKept' | 'stdoutCutShort'> {
  const s = stdout || '';
  const endedEarly = cutShort ? { stdoutCutShort: true } : {};
  if (s.length <= maxChars) return { stdoutTail: s, ...endedEarly };
  return {
    stdoutTail: keep === 'head' ? s.slice(0, maxChars) : s.slice(-maxChars),
    stdoutTruncated: true,
    stdoutTotalChars: s.length,
    stdoutKept: keep,
    ...endedEarly,
  };
}

/**
 * A confirmation prompt that nobody answered.
 *
 * A9 (docs/10, MEASURED 2026-09-06 through the shipped bundle). `grok memory clear --global`
 * with no stdin returns:
 *   status "ok", exitCode 0, isError false
 *   stdoutTail "…\nAre you sure? [y/N] Cancelled.\n"
 * The exit code is honest — grok did exit 0 — but a destructive command that deleted nothing is
 * not the same event as one that succeeded, and the wrapper offered no way to tell them apart
 * except by reading prose. Worse, `stdoutTail` keeps only the LAST 4000 characters, so a long
 * "the following will be deleted" list pushes the one piece of evidence out of the response.
 *
 * So the detection runs on the WHOLE stdout+stderr, before any truncation, and reports a field.
 *
 * Both markers are required. `Cancelled.` alone appears in ordinary output (`sessions search
 * cancelled` returns matching sessions), and a prompt alone may have been answered — measured
 * with `-y`, grok prints the same prompt line followed by the completion, not by a cancel (on
 * 1.0.41/1.0.44, re-measured 2026-09-30, `-y` prints no prompt line at all — contract §9).
 * Requiring the pair means a false positive needs BOTH strings, and a future grok that cancels
 * without printing `[y/N]` degrades to today's behaviour rather than to a wrong claim.
 */
const CONFIRM_PROMPT_RE = /\[y\/n\]/i;
const CANCELLED_RE = /(^|[^A-Za-z])cancelled\.?(\s|$)/i;

export function detectCancelledConfirmation(stdout: string, stderr: string): boolean {
  const all = (stdout || '') + '\n' + (stderr || '');
  return CONFIRM_PROMPT_RE.test(all) && CANCELLED_RE.test(all);
}

export const CANCELLED_MESSAGE =
  '확인 프롬프트가 취소되어 아무것도 변경되지 않았습니다. 헤드리스 실행에는 stdin이 없어 기본값 N이 선택됩니다 — '
  + '의도한 작업이면 범위를 확인한 뒤 그 서브커맨드의 확인 플래그(예: `-y`)를 붙여 다시 실행하세요.';

/**
 * grok never started. A grok that is missing, or found but not a program this machine will run, is the install
 * or PATH — each code measured in rounds 7 to 9: ENOENT (missing, `.cmd`-only on Windows, a dangling link, a bad
 * interpreter line), ENOTDIR (missing, and the last PATH entry is a file — Linux), EACCES (no execute permission, a
 * directory named grok, a noexec mount), EPERM (an ACL that denies execute), EFTYPE and UNKNOWN (a zero-byte,
 * truncated, text or other-architecture grok.exe), ENOEXEC (a zero-byte, shebang-less or truncated grok on musl —
 * glibc hands those to /bin/sh), ELOOP (a symlink loop), and off Windows ENAMETOOLONG (a PATH folder name over 255
 * bytes, or a PATH folder so long that grok's path passes 4,096 — arguments give E2BIG there; on Windows it is an
 * argument too long for the command line, and is named as it is). The working folder can give the same codes — too
 * long (ENOENT on Windows, round 3: the hint), not to be entered (EACCES on Linux, round 7), a file or gone by the time
 * of the start (ENOTDIR, ENOENT — round 9) — so a code a folder can cause is put to the folder first (`folderStarts`).
 * Any other failure is named as it is: A39 made every start failure this structured error, and it had said "설치/PATH
 * 확인" for all of them — v0.2.35 returned the errors spawn throws bare, and ended the server on EMFILE (round 6). The
 * code comes from Node's wording (`spawnErrorCode`), never from a search of the text: the NUL error quotes the argument.
 */
const NOT_A_RUNNABLE_GROK = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'EFTYPE', 'UNKNOWN', 'ENOEXEC', 'ELOOP']);
// What a child's chdir into its working folder fails with — for these codes the folder itself is asked first.
const FOLDER_CAN_CAUSE = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP']);
async function startFailure(cwd: string, stderr: string | undefined, folderStarts: FolderStartsFn, platform: NodeJS.Platform): Promise<string> {
  const reason = (stderr ?? '').trim();
  const hint = longCwdHint(cwd, reason, platform);
  if (hint) return `grok 실행에 실패했습니다: ${hint}`;
  const code = spawnErrorCode(reason);
  if (code !== undefined && FOLDER_CAN_CAUSE.has(code)) {
    const answer = await folderStarts(cwd);
    if (answer === false) return `grok 실행에 실패했습니다: 작업 폴더에서 프로세스를 시작할 수 없습니다(${code}) — ${cwd}`;
    // The check's Node reached the chdir and the chdir had not returned at the cap: the folder is slow or hung, which is
    // itself worth looking at, so it is named first and the install second — a judgement, not a measurement (round 11:
    // pointed at the install alone, a slow mount that refused grok read as if the folder had been cleared; with only a
    // note that it was not checked, Grok's classification still judged it misleading).
    if (answer === 'unanswered') {
      return `grok 실행에 실패했습니다: 작업 폴더가 ${FOLDER_PROBE_MS / 1000}초 안에 열리지 않았습니다(${code}) — ${cwd}. 폴더가 정상이면 설치/PATH를 확인하세요.`;
    }
  }
  const install = reason === ''
    || (code !== undefined && (NOT_A_RUNNABLE_GROK.has(code) || (code === 'ENAMETOOLONG' && platform !== 'win32')));
  return install ? 'grok 실행에 실패했습니다 (설치/PATH 확인).' : `grok 실행에 실패했습니다: ${reason}`;
}

/** Can a process start in this folder? — injectable (GrokCliDeps.folderStarts). 'unanswered': its chdir did not return. */
export type FolderAnswer = boolean | 'unanswered';
export type FolderStartsFn = (dir: string) => FolderAnswer | Promise<FolderAnswer>;
const FOLDER_PROBE_MS = 5_000;
/**
 * Start this same Node and let it change into the folder: its chdir is the one grok's start made — the same syscall,
 * the same credentials, through the filesystem's own check. Each cheaper stand-in disagreed with a real chdir
 * somewhere: access(2) uses the real ids and drops capabilities (round 8); a stat of `<dir>/.` passed a FUSE mount
 * that refused the child, and failed a 4,094-byte folder the child entered (round 9). The child starts where the server
 * is — spawn() changes no folder before the exec — and changes into the folder itself: started IN the folder, Node's
 * spawn() waits for the chdir before it returns, and a slow FUSE mount held this whole server 12 s, 24 s where it also
 * refused grok, the cap never running (round 10). spawn() still waits for this Node's own file to be found and exec'd:
 * a Node on a slow mount holds the server that long (round 11, measured; the server itself runs from that file).
 *
 * Where the server is, the child shares its folder and its root, so the kernel resolves every path — `/proc/self/cwd`,
 * `/dev/fd/..` (which it follows to `/proc/self`), any `..` after a link — for the child as for grok's start, and a
 * relative LD_LIBRARY_PATH resolves as it did when the server started. The folder is handed over as given; the check
 * looks nothing up in the server. The one thing the child does not share is the server's close-on-exec descriptors
 * (grok's start held them until its exec): a folder named through one reads as a folder the child cannot enter. The
 * server keeps no folder open between turns of its loop (rounds 16–17 watched 132 and 168 tool calls: none — only a
 * file swapped for a folder between a plan's lstat and open was held, a race), so its own stat refuses such a path
 * before any check — unless whoever started it left a folder open for it: a preload's (Node opens close-on-exec) or a
 * launcher's that Node marks close-on-exec at start — 3 to 15, and 16 with every open number after it up to the first
 * closed one (libuv's rule) — reads as a folder the child cannot enter; a launcher's past that first closed number
 * (a single one at 17 or above) the child inherits, and the answer is right (rounds 17–18, Node 18–26) — a known
 * limit, rounds 16–18.
 * Round 11 rewrote `/proc/self` to the server's `/proc/<pid>`, which the child may not read (a non-dumpable server, a
 * PID namespace); round 12 skipped every path under `/proc` and `/dev/fd`, which gave up on a folder no one could
 * enter. With the child at `/`, a fine folder named through `/dev/fd/../cwd` was blamed (rounds 10 and 12 — round 11
 * had rewritten the link) and a relative LD_LIBRARY_PATH kept the check from starting (rounds 10–12). Round 13's first
 * fix resolved the path in the server (realpath), which turned `/proc/self` into the server's `/proc/<pid>` again, and
 * whose lookups ran on the server's own threads — a lookup answered late held them: every folder, a fine one elsewhere
 * too, "did not open", and the server lived 70 s after its client left (measured). Rounds 13–14 skipped a path into a
 * descriptor by its text, and each round after found spellings the kernel resolves otherwise (`/dev/fd/../../self/fd/N`,
 * `/proc/thread-self/../../fd/N`, a server folder moved after Node cached its name — round 15).
 *
 * Its environment is the server's as a subscription-mode grok would get it (without the API-key variables
 * buildGrokEnv strips), without NODE_OPTIONS — a `--require` there would run the server's preload code again. Emptied
 * entirely (rounds 9–10), a Node that needs LD_LIBRARY_PATH to load did not start, and a folder no one could enter was
 * pointed at as the install (round 11).
 *
 * The child writes `>` just before its chdir, then `ok;` or the error code and `;` — and the answer is taken from that,
 * not from the child's exit (a Node writing coverage to a slow mount at exit held the answer, round 12). Two windows,
 * each the cap: reaching the chdir (a Node slow to start — an env path on a slow mount, a starved CPU — has learned
 * nothing about the folder, so yes: round 12 found a fine folder called "did not open" 15 times in 40 at a quarter
 * CPU), then the chdir returning (not returning is 'unanswered'). A cap that fires is decided only after the pipe has
 * been read once more (setImmediate runs after the loop's I/O): when the server's own loop stalls past the cap, the
 * timer fires first on waking while the child's answer already sits in the pipe — a refusing folder was pointed at the
 * install 58 to 80 times in 100 (rounds 13–14). Once answered, or at either cap, the child is killed, released so a
 * child stuck in the kernel keeps neither the call nor the server alive, and the answer is given there and then
 * (rounds 11–12). Such a child does keep the server's folder, where it started, in use until the kernel lets it go —
 * an unmount of that folder fails meanwhile (round 14; a known limit). Only a code a folder can cause answers no. A
 * check that cannot start (this Node's file removed by an upgrade while the server ran, or without its execute bit —
 * round 9 follow-up, round 10) or ends without an answer says yes. On Windows no permission on the folder stopped a
 * start (round 8), so the answer is yes there.
 */
const CHDIR_PROBE = "process.stdout.write('>'); let r = 'ok'; try { process.chdir(process.argv[1]); } catch (e) { r = String(e.code); } process.stdout.write(r + ';');";
export async function defaultFolderStarts(
  dir: string,
  platform: NodeJS.Platform = process.platform,
  capMs = FOLDER_PROBE_MS,
  start: typeof spawn = spawn,
): Promise<FolderAnswer> {
  if (platform === 'win32') return true;
  const env = buildGrokEnv('subscription', process.env);
  delete env.NODE_OPTIONS;
  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = start(process.execPath, ['-e', CHDIR_PROBE, '--', dir], { stdio: ['ignore', 'pipe', 'ignore'], env });
    } catch {
      resolve(true);
      return;
    }
    let reported = '';
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const settle = (answer: FolderAnswer, abandon: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (abandon) {
        child.kill('SIGKILL');
        child.unref();
        child.stdout?.destroy();
      }
      resolve(answer);
    };
    // After the pipe has had its turn: a data event already waiting decides first.
    const atCap = (answer: FolderAnswer, stillThere: () => boolean) => () => {
      setImmediate(() => { if (!settled && stillThere()) settle(answer, true); });
    };
    timer = setTimeout(atCap(true, () => !reported.startsWith('>')), capMs);
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      const reachedBefore = reported.startsWith('>');
      reported += chunk;
      if (!reported.startsWith('>')) return;
      const end = reported.indexOf(';');
      if (end >= 0) {
        settle(!FOLDER_CAN_CAUSE.has(reported.slice(1, end)), true);
      } else if (!reachedBefore) {
        clearTimeout(timer);
        timer = setTimeout(atCap('unanswered', () => true), capMs);
      }
    });
    child.on('error', () => settle(true, false));
    child.on('close', () => settle(true, false));
  });
}

export interface GrokCliRunOptions {
  /** A106: aborts when the caller withdraws the call or goes away; grok is stopped then. */
  signal?: AbortSignal;
  cwd?: string;
  timeoutMs?: number;
  maxChars?: number;
  /**
   * Bundle 5 (docs/specs/2026-11-29-read-tools-design.md): the structured reads parse grok's whole output, which the result
   * clips to maxChars. Called once when a spawn returned (not for a run refused before it) with stdout and stderr as the
   * runner kept them — unclipped, but under its own caps (16 MiB of stdout, 1 MiB of stderr, STDOUT_CAP_BYTES in
   * delegate.ts) — and whether the read was cut short. A function cannot arrive as MCP input, so grok_cli's own surface
   * does not change.
   */
  onOutput?: (stdout: string, stderr: string, cutShort: boolean) => void;
}

// Runs an arbitrary grok subcommand under the billing-safe env (subscription strips API keys +
// prepends the grok bin dir). Non-headless commands are refused (no spawn) instead of hanging.
/*
 * AUDITED BY GROK 2026-09-23, no finding. Claim put to it: "this function can hand the child process
 * credentials the configured mode says it must not have." Verdict False — the one spawn takes the
 * env from buildGrokEnv(mode, deps.env) and nothing adds to it afterwards; every other return
 * happens before a child exists. The denylist/allowlist halves of this file were audited
 * separately in v0.2.26 (A29/A30). Since v0.2.36 a failed start may start one more child, the folder
 * check (`defaultFolderStarts`): this Node on a fixed chdir script, its env built by
 * buildGrokEnv('subscription', …) — it never runs grok, and never holds the API-key variables buildGrokEnv strips
 * (a key a config.toml `env_key` names is passed on, as it is to a subscription-mode grok — contract §10).
 */
export async function runGrokCli(
  mode: AuthMode,
  args: string[],
  deps: GrokCliDeps,
  opts: GrokCliRunOptions = {},
): Promise<GrokCliResult> {
  const flight = new Flight();
  try {
    const result = await runInFlight(mode, args, deps, opts, flight);
    return result.filesChanged?.length && flight.sharedIn(result.cwd)
      ? { ...result, message: `${result.message ? `${result.message} ` : ''}⚠️ ${OTHER_RUN_NOTE} — filesChanged에는 그 실행이 쓴 파일이 섞였을 수 있습니다.` }
      : result;
  } finally {
    flight.end();
  }
}

async function runInFlight(
  mode: AuthMode, args: string[], deps: GrokCliDeps, opts: GrokCliRunOptions, flight: Flight,
): Promise<GrokCliResult> {
  const billing = billingFor(mode);
  // A25: resolved ONCE, here, so every return below reports the same directory the spawn uses.
  // The refusals report it too — when a path is the reason for the refusal, naming it is the
  // actionable half of the message.
  const cwd = opts.cwd ?? process.cwd();
  const blocked = blockedGrokWord(args);
  if (blocked !== undefined) {
    // Name the word that actually tripped the denylist — with any-positional scanning it is
    // not necessarily the first positional, and a message pointing at the wrong token is
    // unactionable.
    const sub = blocked;
    const message = sub === 'import'
      ? '`grok import`는 CLI 1.0에 서브커맨드가 없습니다 (첫 위치 인자면 grok이 프롬프트로 읽고 대화형 UI를 엽니다 — 그 UI는 실측에서 맨 단어를 모델에 보냈습니다). 세션은 `grok sessions list` 또는 `/grok:sessions` / `/grok:resume`을 쓰세요.'
      : sub === 'mcp login'
        ? '`grok mcp login`은 MCP 서버의 브라우저 로그인을 열고 사람이 끝내기를 기다리므로 여기서 실행하지 않습니다'
          + ' (실측: 시간 제한까지 기다렸고, 호출이 끝난 뒤에도 grok이 연 브라우저가 남았습니다). 터미널에서 `grok mcp login <서버 이름>`을 직접 실행하세요.'
          + ' 이름이 `login`인 서버를 다루는 명령도 같은 이유로 여기서는 거부됩니다 — 터미널에서 실행하세요.'
        // A122: a login has to run where the variable that decides the session file is set, so this one says more.
        : `\`grok ${sub}\`는 대화형/서버 모드라 헤드리스로 실행할 수 없습니다. `
          + (sub === 'login' && mode === 'subscription' ? signInAdvice(deps.env).text : '터미널에서 직접 실행하세요.');
    return { status: 'blocked', exitCode: null, cwd, mode, billing, message };
  }
  // A11: after the denylist, so a word that is BOTH unknown and denylisted keeps the specific
  // reason. A first positional grok does not know as a subcommand is its PROMPT. The message names
  // whatever made the word a prompt (a flag that took a value, `--`), since the user rarely sees it at
  // a glance. A prompt word opens the interactive UI, which A52 measured sends it to the model within
  // seconds (a turn the auth hook and the history never see). Up to 1.0.70 a stray following token made grok
  // exit with an error instead (A11: `sesions list` -> exit 2); 1.0.92 joins the following words into the
  // prompt and sends them too (`hello world`, measured 2026-11-28) — refused either way. Behind a flag this wrapper does not
  // know (A83), the message names every such flag before the first word and says the run is refused until it is
  // classified, rather than calling the word the prompt — except after a leading `--`, where no reading makes the word
  // the flag's value or a subcommand, so the message calls it the prompt. It
  // points at grok_build_delegate only: a `-p` passthrough has none of delegate's review aids (the routing skill).
  const prompt = bareGrokPrompt(args);
  if (prompt !== undefined) {
    const { word, parse } = prompt;
    const leading = parse.separator?.positionalsBefore === 0;
    // Only what holds for every such run (#229 check of df804c9): the word is not always one the flag could take — a
    // value letter takes the rest of its cluster (`-Qc sessions`), and no value flag takes a token that starts with "-".
    const flags = [...new Set(parse.unknownFlags)].map((f) => `\`${f}\``).join('·');
    const lead = parse.unknownFlags.length === 0 || leading
      ? `\`${word}\`는 grok에게 서브커맨드가 아니라 프롬프트입니다`
      : `이 래퍼가 모르는 플래그 ${flags}가 첫 단어 \`${word}\` 앞에 있습니다 — 그런 플래그는 값을 받는지(몇 개를 받는지)에 따라`
        + ' grok이 첫 단어로 읽는 것과 프롬프트로 보내는 단어를 바꿀 수 있고(grok 1.0.92는 프롬프트 단어 뒤의 서브커맨드 이름까지'
        + ' 프롬프트에 붙입니다), 이 래퍼는 이 실행에서 그런지를 따지지 않고 그 플래그를 분류할 때까지 거부합니다';
    const why = [
      ...(leading ? ['`--` 뒤의 첫 인자는 프롬프트입니다'] : []),
      ...parse.consumed.map((c) => `\`${c.flag}\`가 \`${c.value}\`를 값으로 받습니다`),
    ];
    return {
      status: 'blocked', exitCode: null, cwd, mode, billing,
      message:
        `${lead}${why.length > 0 ? ` (${why.join('; ')})` : ''}.`
        + ' -p 없는 프롬프트는 grok의 대화형 UI를 열고, 그 UI는 몇 초 안에 프롬프트를 모델에 보냅니다(실측 — grok 1.0.92는'
        + ' 뒤의 단어도 프롬프트에 붙여 보냈고, 1.0.70까지는 뒤에 인자가 더 있으면 오류로 끝났습니다). 인증 확인·위임 이력을'
        + ' 거치는 헤드리스 턴이 아니라 spawn하지 않고 거부했습니다.'
        + ' 작업을 맡기려면 `grok_build_delegate`를 쓰세요. 오타라면 `grok --help`의 Commands 목록에서 확인하고,'
        + ' 이 래퍼가 아직 모르는 새 서브커맨드나 플래그라면 터미널에서 직접 실행하세요.',
    };
  }
  // A63, ahead of the promptless rule so a lone `--memory-flush` gets the message that fits it (it does not open the
  // interactive UI).
  if (memoryFlushRun(args)) {
    return {
      status: 'blocked', exitCode: null, cwd, mode, billing,
      message:
        '`--memory-flush`는 프롬프트 플래그 없이 모델을 부를 수 있는 grok의 숨은 스위치라, 프롬프트 플래그(`-p` 등) 없이는 spawn하지 않고'
        + ' 거부했습니다 — 메모리가 켜진 grok 1.0.44는 이전 세션의 프롬프트를 실은 요청을 보냈고(실측), 그 요청은 인증 확인도 위임 이력도'
        + ' 거치지 않습니다. 메모리 파일은 `/grok:memory`로 다루고, 메모리 플러시는 터미널에서 grok을 직접 실행하세요.',
    };
  }
  // The bare-prompt rule needs a positional and this one needs none, so the two never meet. The denylist can: its own scan
  // reads `-w`'s or `-r`'s value, or a hidden flag's, as a positional (`["-w","dashboard"]`), and its message wins there —
  // the run is refused before any spawn either way.
  if (promptlessRun(args)) {
    return {
      status: 'blocked', exitCode: null, cwd, mode, billing,
      message:
        '서브커맨드도 프롬프트(`-p`·`--single`·`--prompt-file`·`--prompt-json`)도 없는 실행이라 spawn하지 않고 거부했습니다 —'
        + ' grok은 이런 실행에서 보낼 것 없는 대화형 UI를 엽니다(실측: `-w <이름>`·`--always-approve`·`--` 단독은 모델 요청 없이'
        + ' 시간 제한까지 매달렸고, `-w`는 그사이 저장소에 grok worktree를 남겼습니다. 이을 세션이 없는 `-c`는 바로 오류로 끝났습니다).'
        + ' 작업을 맡기려면 `grok_build_delegate`(이어 하려면 그 `resume`·`continue`), worktree만 만들려면 `worktree create`,'
        + ' 도움말·버전은 `--help`·`--version`을 쓰세요. 대화형 세션과, 이 래퍼가 아직 모르는 새 플래그는 터미널에서 직접 실행하세요.',
    };
  }
  // A relative cwd resolves against the MCP server's own directory, not the caller's
  // project — the same guard runDelegate already applies. Fail before spawning so the
  // caller gets an actionable message instead of a generic "grok 실행에 실패했습니다".
  if (opts.cwd !== undefined && !isAbsolute(opts.cwd)) {
    return {
      status: 'error', exitCode: null, cwd, mode, billing,
      message: 'cwd는 절대 경로여야 합니다.',
    };
  }
  // Residual plan 2b: on Windows, a path whose name Windows renames is a different folder for grok than for the
  // check below — refused first, as runDelegate does (`win32RenamedCwdMessage`).
  const dirExists = deps.dirExists ?? defaultDirExists;
  const renamed = opts.cwd !== undefined
    ? win32RenamedCwdMessage(opts.cwd, deps.platform ?? process.platform, dirExists)
    : undefined;
  if (renamed !== undefined) {
    return { status: 'error', exitCode: null, cwd, mode, billing, message: renamed };
  }
  // ...and that it exists, which runDelegate has always checked and this path did not. A missing
  // directory surfaced as `spawn grok ENOENT`, reported as "설치/PATH 확인" — sending the user
  // after their grok installation when the fault is the path they passed.
  if (opts.cwd !== undefined && !dirExists(opts.cwd)) {
    return {
      status: 'error', exitCode: null, cwd, mode, billing,
      message: `디렉토리가 존재하지 않습니다: ${opts.cwd}`,
    };
  }
  const timeoutMs = opts.timeoutMs ?? GROK_CLI_DEFAULT_TIMEOUT_MS;
  const keep: 'head' | 'tail' = keepsHead(args) ? 'head' : 'tail';
  const maxChars = resolveMaxChars(opts.maxChars);
  const env = buildGrokEnv(mode, deps.env);
  // A2: a passthrough carrying a prompt edits files and spends quota exactly like a delegation,
  // so it gets the same porcelain delta (after  before) — otherwise the history row we are now
  // writing would claim every passthrough changed nothing. A run without a prompt runs no git at all.
  // A81 (MEASURED 2026-11-28 on 1.0.92): `-vp x y` printed the version and exited 0 with no request — help and version
  // print and exit whatever stands beside them (contract §16), so such a run is no prompt run and gets no history row.
  // `-p --help` is one too: the prompt flag does not take a token that starts with "-" (PROMPT_VALUE_FLAGS).
  const parse = parseGrokArgs(args);
  const promptRun = parse.printsAndExits ? undefined : promptRunOf(args, parse);
  const gitChangedFiles = deps.gitChangedFiles ?? defaultGitChangedFiles;
  // A108: a prompt run works in a repository like a delegation, so the two see each other. By this call's cwd, which is where
  // filesChanged is read too — a `--cwd` among the args is grok's own.
  if (promptRun) flight.enter(cwd);
  const beforeFiles = promptRun ? await gitChangedFiles(cwd) : undefined;
  // A106: withdrawn while the folder was read. No promptRun: nothing ran, so there is no run to record.
  if (opts.signal?.aborted) {
    return { status: 'cancelled', exitCode: null, cwd, mode, billing, message: 'grok을 시작하기 전에 호출이 취소됐습니다.' };
  }
  flight.ran(true);
  const r: SpawnResult = await deps.spawn(['--no-auto-update', ...args], cwd, env, timeoutMs, opts.signal);
  opts.onOutput?.(r.stdout ?? '', r.stderr ?? '', r.cutShort === true);
  const changed = beforeFiles
    ? { promptRun: true, filesChanged: diffChangedFiles(beforeFiles, await gitChangedFiles(cwd)) }
    : {};
  flight.end();
  if (r.spawnError) {
    flight.ran(false);
    // spawn never started: nothing ran, so no promptRun/filesChanged claim is warranted.
    const platform = deps.platform ?? process.platform;
    const folderStarts = deps.folderStarts ?? ((dir: string) => defaultFolderStarts(dir, platform));
    const message = await startFailure(cwd, r.stderr, folderStarts, platform);
    return { status: 'error', exitCode: r.code, cwd, mode, billing, stderrTail: (r.stderr || '').slice(-500), message };
  }
  // A68: grok began an interactive browser sign-in and the runner stopped it there (sign-in-watch.ts) — before the cap,
  // which may also be reported. Measured through the v0.2.47 bundle: `["-p","Say ok."]` on a rejected session waited out
  // its whole 20 s and came back `timeout`, stdout and stderr empty.
  if (r.signInStarted) {
    return {
      status: 'error', exitCode: null, cwd, mode, billing, ...changed,
      ...clipStdout(r.stdout, keep, maxChars, true), stderrTail: (r.stderr || '').slice(-1000),
      message: signInStartedMessage(mode),
    };
  }
  if (r.timedOut) {
    return {
      status: 'timeout', exitCode: null, cwd, mode, billing, ...changed,
      ...clipStdout(r.stdout, keep, maxChars, true), stderrTail: (r.stderr || '').slice(-1000),
      message: `grok 명령이 ${Math.round(timeoutMs / 1000)}초 내에 끝나지 않았습니다.`,
    };
  }
  if (r.stopped) {
    return {
      status: 'cancelled', exitCode: null, cwd, mode, billing, ...changed,
      ...clipStdout(r.stdout, keep, maxChars, true), stderrTail: (r.stderr || '').slice(-1000),
      message: CANCELLED_RUN_MESSAGE,
    };
  }
  // Detected on the FULL output, not on the tail that is about to be cut from it.
  const cancelled = r.code === 0 && detectCancelledConfirmation(r.stdout, r.stderr);
  // docs/09 §4 J: a run that failed on xAI's 402 or 429 — each measured with `-p`: stdout empty, the words on stderr, exit
  // 1. stderr of a failed run only, as delegate reads it (modelRefusal).
  const refusal = r.code === 0 ? undefined : modelRefusal(mode, r.stderr);
  return {
    status: r.code === 0 ? 'ok' : 'error',
    exitCode: r.code,
    cwd,
    ...changed,
    ...clipStdout(r.stdout, keep, maxChars, r.cutShort === true),
    stderrTail: (r.stderr || '').slice(-1000),
    mode, billing,
    ...(cancelled ? { cancelled: true, message: CANCELLED_MESSAGE } : {}),
    ...(refusal ?? {}),
  };
}
