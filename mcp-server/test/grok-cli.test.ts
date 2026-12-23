import { describe, it, expect } from 'vitest';
import type { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { runGrokCli, keepsHead, isBlockedGrokCommand, extractPromptRun, promptGrokSends, unknownGrokSubcommand, grokFlagTables, grokSubcommandSets, defaultFolderStarts, MAX_STDOUT_CHARS, STDOUT_TAIL_CHARS, type GrokCliDeps } from '../src/grok-cli.js';
import { mayRunTurn } from '../src/prompt-flags.js';
import type { SpawnFn, SpawnResult } from '../src/delegate.js';
import { PAYMENT_LINE, STDERR_402, LINE_404 } from './payment-402-fixtures.js';
import { CAPACITY_WORDS, STDERR_429_CAPACITY, REAL_STDERR_429, STDERR_429_PLAIN, STDERR_429_TOO_MANY } from './rate-limit-429-fixtures.js';

const fakeSpawn = (r: Partial<SpawnResult>, cap?: (a: string[], e: NodeJS.ProcessEnv) => void): SpawnFn =>
  async (args, _cwd, env) => { cap?.(args, env); return { code: 0, stdout: '', stderr: '', timedOut: false, ...r }; };
const deps = (spawnR: Partial<SpawnResult>, env: NodeJS.ProcessEnv = {}, cap?: (a: string[], e: NodeJS.ProcessEnv) => void): GrokCliDeps =>
  ({ spawn: fakeSpawn(spawnR, cap), env });
// The folder check's child script as the reviews measured it: `>` before the chdir, then `ok;` or the code and `;`.
const PROBE_SCRIPT = "process.stdout.write('>'); let r = 'ok'; try { process.chdir(process.argv[1]); } catch (e) { r = String(e.code); } process.stdout.write(r + ';');";

describe('isBlockedGrokCommand', () => {
  it('blocks non-headless commands', () => {
    for (const c of ['dashboard', 'agent', 'leader', 'completions', 'wrap']) {
      expect(isBlockedGrokCommand([c])).toBe(true);
    }
  });
  it('blocks login entirely (device URL cannot be surfaced through the buffered spawn)', () => {
    expect(isBlockedGrokCommand(['login'])).toBe(true);
    expect(isBlockedGrokCommand(['login', '--device-auth'])).toBe(true);
  });
  it('blocks import (not a 1.0 subcommand — would start the TUI)', () => {
    expect(isBlockedGrokCommand(['import'])).toBe(true);
    expect(isBlockedGrokCommand(['--cwd', '/tmp', 'import', 'foo'])).toBe(true);
  });
  // A29, MEASURED 2026-09-22 through the SHIPPED v0.2.25 bundle on grok 1.0.30:
  //   grok_cli {"args":["cursor-worker","--help"]}             -> status blocked   (unknown-subcommand rule)
  //   grok_cli {"args":["--minimal","cursor-worker","--help"]} -> status ok, exit 0, IT SPAWNED
  // A leading flag the VALUE_FLAGS snapshot does not know degraded the parse to "uncertain", and
  // `unknownGrokSubcommand` then stood down BY DESIGN (a stale allowlist must not false-block; A52
  // later narrowed that to "and a known subcommand follows").
  // So the only protection `cursor-worker` had was the allowlist — the one that fails open.
  // `grok cursor-worker start` registers this machine as a Cursor private worker that holds Cloud
  // Agent claims, running through the same `leader` daemon already in NON_HEADLESS. It belongs in
  // the DENYLIST, which the same measurement shows survives the flag prefix:
  //   grok_cli {"args":["--minimal","leader","list"]} -> status blocked
  it('blocks cursor-worker — and keeps blocking it behind an unrecognised flag (A29)', () => {
    expect(isBlockedGrokCommand(['cursor-worker'])).toBe(true);
    expect(isBlockedGrokCommand(['cursor-worker', 'start'])).toBe(true);
    expect(isBlockedGrokCommand(['--minimal', 'cursor-worker', 'start'])).toBe(true);
  });
  // A79, MEASURED 2026-10-28 through the INSTALLED v0.2.48 bundle on grok 1.0.70 (Linux container, no network,
  // empty GROK_HOME): grok renamed `cursor-worker` to `worker` — help "Run this machine as a Cursor private
  // worker" — and the denylist still held only the old name.
  //   grok_cli {"args":["worker","--help"]}                     -> status ok, exit 0 (["cursor-worker","--help"]: blocked)
  //   grok_cli {"args":["-p","hi","worker","start"]}            -> SPAWNED, ran to its 20 s cap
  //   grok_cli {"args":["--add-dir","sessions","worker","start"]} -> SPAWNED, ran to its 20 s cap
  // grok's own log for both: the leader started and tried to start the Cursor worker at boot. The prompt rule
  // stood down for the first (a prompt-flag run) and for the second (`--add-dir`, new in 1.0.70, was in no table,
  // and `sessions` followed it); `["worker","start"]` alone it refused.
  it('blocks worker, the name grok 1.0.70 gives cursor-worker — behind a prompt flag and a new flag too (A79)', () => {
    expect(isBlockedGrokCommand(['worker', '--help'])).toBe(true);
    expect(isBlockedGrokCommand(['-p', 'hi', 'worker', 'start'])).toBe(true);
    expect(isBlockedGrokCommand(['--add-dir', 'sessions', 'worker', 'start'])).toBe(true);
    expect(isBlockedGrokCommand(['--minimal', 'worker', 'controller', '--spawn', 'x'])).toBe(true);
    expect(isBlockedGrokCommand(['anyword', 'worker', 'start'])).toBe(true);
    // `leader worker` runs the same commands; `leader` was already refused
    expect(isBlockedGrokCommand(['leader', 'worker', 'start'])).toBe(true);
  });
  it('refuses the measured worker requests before spawning (A79)', async () => {
    let spawned = false;
    const spawn = async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; };
    for (const args of [['worker', '--help'], ['-p', 'hi', 'worker', 'start'], ['--add-dir', 'sessions', 'worker', 'start']]) {
      const r = await runGrokCli('subscription', args, { spawn, env: {} });
      expect(r.status, JSON.stringify(args)).toBe('blocked');
      expect(r.message, JSON.stringify(args)).toContain('`grok worker`');
    }
    expect(spawned).toBe(false);
  });
  // A79, Grok's refutation round + the automated security review. An unrecognised flag before the first
  // positional — an unknown name, or a HIDDEN_VALUE_FLAGS one, which grokPositionals does NOT trust for arity
  // (fail-closed: a hidden flag whose arity drifts must not let the scan skip the subcommand) — makes the parse
  // uncertain, and once uncertain no value flag is trusted to eat its token, so `worker` stays a scanned
  // positional. These all have the unrecognised flag at slot 0, so the denylist itself refuses them.
  it('blocks worker when an unrecognised flag precedes it, without trusting hidden-flag arity (A79)', () => {
    for (const args of [
      ['--header', '-p', 'worker', 'start'],
      ['--cwd', '/tmp', '--header', '-p', 'worker', 'start'],
      ['--print', '-p', 'worker', 'start'],
      ['--compaction-mode', '--prompt-json', 'worker', 'controller'],
      ['-w', 'name', '--header', '-p', 'worker', 'start'],
      ['--brand-new-flag', '-p', 'worker', 'start'],
      ['--harness=-p', 'worker', 'start'],
      ['--harness', 'x', 'worker', 'start'],
      ['--mode', 'ask', 'worker', 'start'],
    ]) {
      expect(isBlockedGrokCommand(args), JSON.stringify(args)).toBe(true);
    }
  });
  // The shapes grok 1.0.70 actually RUNS as the worker subcommand (MEASURED offline, exit 124 + a leader-boot log
  // line), refused end to end with nothing spawned — whichever gate catches them. `anyword --harness x worker start`
  // is the one the denylist alone misses (a hidden flag after the prompt word): grok runs worker there, and the
  // prompt rule refuses `anyword` as a bare prompt. (`--header -p worker` / `--print -p worker` are NOT here: grok
  // exits 2 on a `-`-leading value, running no worker — the test above still refuses them, fail-closed.)
  it('refuses every shape grok runs as worker, nothing spawned (A79, measured)', async () => {
    for (const args of [
      ['--harness', 'x', 'worker', 'start'],
      ['--harness=-p', 'worker', 'start'],
      ['--mode', 'ask', 'worker', 'start'],
      ['-p', 'hi', 'worker', 'start'],
      ['--add-dir', 'sessions', 'worker', 'start'],
      ['anyword', '--harness', 'x', 'worker', 'start'],
    ]) {
      let spawned = false;
      const spawn = async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; };
      const r = await runGrokCli('subscription', args, { spawn, env: {} });
      expect(r.status, JSON.stringify(args)).toBe('blocked');
      expect(spawned, JSON.stringify(args)).toBe(false);
    }
  });
  // The fix must not start blocking a `-p` prompt that merely contains a reserved word: `-p` is a documented value
  // flag, so with no unrecognised flag before it the parse stays certain and its one-token value is skipped.
  // (Measured ok through the bundle: `--header "X: y" sessions list` ran and returned ok.) A reserved word that is
  // a HIDDEN flag's value (`--harness worker`) IS refused now — fail-closed, since hidden-flag arity is not trusted;
  // that is an accepted over-block of an internal flag, not a path that reaches the model.
  it('still does not false-block a reserved word that is a documented value flag’s value (A79)', () => {
    expect(isBlockedGrokCommand(['-p', 'worker'])).toBe(false);
    expect(isBlockedGrokCommand(['-p', 'build me a worker pool'])).toBe(false);
    expect(isBlockedGrokCommand(['--model', 'worker'])).toBe(false);
    expect(isBlockedGrokCommand(['sessions', 'list'])).toBe(false);
  });
  // Regression guard for the security-review choice (A79): grokPositionals must NOT trust a HIDDEN_VALUE_FLAGS
  // flag to consume its next token — a hidden flag whose measured arity later drifts to a switch would otherwise
  // let the scan skip the subcommand (fail open). A hidden flag makes the parse uncertain, so the word right after
  // it is still scanned. `--harness worker start` is refused even though grok 1.0.70 (where --harness takes a value)
  // reads `worker` as the value: that is the fail-closed over-block we accept. This fails if HIDDEN_VALUE_FLAGS is
  // added back to grokPositionals' trusted-skip set (the mutation the reviewer flagged as unpinned).
  it('does not trust hidden-flag arity in the denylist scan (A79, security review)', () => {
    expect(isBlockedGrokCommand(['--harness', 'worker', 'start'])).toBe(true);
    expect(isBlockedGrokCommand(['--conversation-history-file', 'dashboard'])).toBe(true);
    // a documented value flag (VALUE_FLAGS) IS trusted, so this stays unblocked — the boundary the fix draws
    expect(isBlockedGrokCommand(['--model', 'dashboard'])).toBe(false);
  });
  it('allows normal utility commands', () => {
    expect(isBlockedGrokCommand(['sessions', 'list'])).toBe(false);
    expect(isBlockedGrokCommand(['models'])).toBe(false);
  });
  it('detects a blocked subcommand behind leading global flags (no args[0] bypass)', () => {
    expect(isBlockedGrokCommand(['--cwd', '/tmp', 'login'])).toBe(true);
    expect(isBlockedGrokCommand(['--cwd', '/tmp', 'dashboard'])).toBe(true);
    expect(isBlockedGrokCommand(['--output-format', 'json', 'agent'])).toBe(true);
    expect(isBlockedGrokCommand(['--model=grok-4.5', 'login'])).toBe(true);
  });
  it('does not false-block a blocked word that is a flag value (e.g. a -p prompt)', () => {
    expect(isBlockedGrokCommand(['-p', 'login'])).toBe(false);
    expect(isBlockedGrokCommand(['-p', 'add a login page'])).toBe(false);
    expect(isBlockedGrokCommand(['--cwd', '/tmp', 'sessions', 'list'])).toBe(false);
  });

  // Measured on grok 1.0.5 (2026-09-02): `grok --sandbox workspace version` parses as
  // flag-value + COMMAND and exits 0. These flags take a value but were missing from
  // VALUE_FLAGS, so their value was mistaken for the subcommand and the real one behind it
  // was never examined — the denylist failed OPEN, the opposite of what its comment claimed.
  it('blocks a non-headless command hidden behind a value flag missing from the snapshot', () => {
    expect(isBlockedGrokCommand(['--sandbox', 'workspace', 'dashboard'])).toBe(true);
    expect(isBlockedGrokCommand(['--tools', 'read', 'wrap'])).toBe(true);
    expect(isBlockedGrokCommand(['--system-prompt-override', 'hi', 'login'])).toBe(true);
    expect(isBlockedGrokCommand(['--worktree-ref', 'main', 'leader'])).toBe(true);
    expect(isBlockedGrokCommand(['--ref', 'main', 'wrap'])).toBe(true);
    expect(isBlockedGrokCommand(['--system-prompt', 'x', 'login'])).toBe(true);
    expect(isBlockedGrokCommand(['--allowedTools', 'x', 'dashboard'])).toBe(true);
    expect(isBlockedGrokCommand(['--disallowedTools', 'x', 'agent'])).toBe(true);
  });

  // The durable property: the flag snapshot WILL go stale again (this repo tracks a CLI it
  // does not ship). Blocking must not depend on knowing every value flag, so a denylisted
  // word is refused wherever it lands among the positionals.
  it('still blocks when the preceding flag is unknown to the snapshot', () => {
    expect(isBlockedGrokCommand(['--a-flag-added-after-1.0.5', 'value', 'dashboard'])).toBe(true);
  });

  it('does not over-block ordinary positionals after an unknown flag', () => {
    expect(isBlockedGrokCommand(['--a-flag-added-after-1.0.5', 'value', 'sessions', 'list'])).toBe(false);
    expect(isBlockedGrokCommand(['--sandbox', 'workspace', 'sessions', 'list'])).toBe(false);
  });

  // Scanning EVERY positional unconditionally refused a reserved word used as an ordinary
  // ARGUMENT. `/grok:sessions` sends a user-supplied query, and grok 1.0.13 runs
  // `sessions search dashboard` happily (measured: 1 hit). When nothing ambiguous precedes
  // the first positional, that token IS the subcommand and the rest are its arguments —
  // there is nothing left to smuggle, so only the subcommand slot needs checking.
  it('allows a reserved word used as an argument of an unambiguous subcommand', () => {
    expect(isBlockedGrokCommand(['sessions', 'search', 'dashboard'])).toBe(false);
    expect(isBlockedGrokCommand(['sessions', 'search', 'login'])).toBe(false);
    expect(isBlockedGrokCommand(['export', 'dashboard'])).toBe(false);
    expect(isBlockedGrokCommand(['--cwd', '/tmp', 'sessions', 'search', 'agent'])).toBe(false);
  });

  // The trust is conditional: a bare flag the snapshot does not know might have swallowed
  // the next token, so the first positional may not be the subcommand at all. That is the
  // fail-open this fix exists to close, and it must survive the relaxation above.
  it('still scans every positional once an unrecognised flag makes the parse ambiguous', () => {
    expect(isBlockedGrokCommand(['--a-flag-added-after-1.0.5', 'value', 'dashboard'])).toBe(true);
    // the nastiest shape: the unknown flag's value happens to look like a real subcommand
    expect(isBlockedGrokCommand(['--a-flag-added-after-1.0.5', 'version', 'dashboard'])).toBe(true);
    // -r/--resume and -w/--worktree take an OPTIONAL value, so they stay out of VALUE_FLAGS (the
    // A52 prompt rule reads them from OPTIONAL_VALUE_FLAGS instead).
    // Refusing them is correct for a different reason: measured on 1.0.13, `grok --resume x`
    // with no -p opens the interactive TUI, which this buffered spawn can only time out on.
    expect(isBlockedGrokCommand(['-r', 'dashboard'])).toBe(true);
    expect(isBlockedGrokCommand(['--worktree', 'dashboard'])).toBe(true);
  });

  // A112, MEASURED 2026-12-23 on 1.0.116 (throwaway home): `grok -p --model sessions login --help` printed the page of
  // `login`. `-p` takes no token that starts with "-", so `--model` keeps its own value and `login` is the subcommand. The scan
  // gave `--model` to `-p`, read `sessions` as the subcommand and never looked at `login`.
  it('does not let a value flag take an option: the subcommand behind it is still found (A112)', () => {
    expect(isBlockedGrokCommand(['-p', '--model', 'sessions', 'login'])).toBe(true);
    expect(isBlockedGrokCommand(['--single', '--cwd', 'sessions', 'wrap', 'cmd'])).toBe(true);
    expect(isBlockedGrokCommand(['-p', '-m', 'sessions', 'mcp', 'login', 'x'])).toBe(true);
    // whichever of the two readings a grok has: the first flag takes `--model`, or it does not
    expect(isBlockedGrokCommand(['--rules', '--model', 'login', 'sessions'])).toBe(true);
    expect(isBlockedGrokCommand(['--rules', '--model', 'sessions', 'login'])).toBe(true);
    // after a first word too
    expect(isBlockedGrokCommand(['word', '-p', '--model', 'sessions', 'login'])).toBe(true);
  });
  it('still runs what stands behind a value flag that has its value (A112)', () => {
    for (const args of [
      ['-p', 'login'], ['-p', '-', 'sessions', 'search', 'login'], ['--model', 'x', 'sessions', 'search', 'login'],
      ['-p', '--model', 'x', 'Say'], ['-p', 'hi', '--model', 'login'], ['sessions', 'list', '--cwd'],
      // the subcommand is known by then, so the words after it are its own
      ['sessions', 'search', '--cwd', '--debug', 'agent'],
    ]) expect(isBlockedGrokCommand(args), JSON.stringify(args)).toBe(false);
  });

  // A113: only `completions` lists it. Its own page (1.0.116): "Serve memory to this user's grok processes over a local socket
  // until idle" — a server that outlives the call.
  it('blocks memory serve, wherever it sits after memory (A113)', async () => {
    for (const args of [['memory', 'serve'], ['memory', '--debug', 'serve'], ['--cwd', '/tmp', 'memory', 'serve', '--socket', 's'],
      ['--debug', 'memory', 'serve'], ['-p', 'hi', 'memory', 'serve']]) {
      expect(isBlockedGrokCommand(args), JSON.stringify(args)).toBe(true);
    }
    for (const args of [['memory', 'clear'], ['memory', '--help'], ['sessions', 'search', 'memory', 'serve'], ['-p', 'memory serve']]) {
      expect(isBlockedGrokCommand(args), JSON.stringify(args)).toBe(false);
    }
    const r = await runGrokCli('subscription', ['memory', 'serve'], { spawn: async () => { throw new Error('spawned'); }, env: {} }, { cwd: tmpdir() });
    expect(r).toMatchObject({ status: 'blocked' });
    expect(r.message).toContain('`grok memory serve`');
    expect(r.message).not.toContain('브라우저 로그인');
  });

  // A87, MEASURED 2026-12-07 through the SHIPPED v0.2.60 bundle on grok 1.0.104 (win32, throwaway home, a fake MCP +
  // OAuth server on loopback, quota 0): `grok mcp login <NAME>` ("Sign in to an MCP server in the browser", new in
  // 1.0.104) spawned. grok ran discovery and client registration, opened Chrome as its own child on the sign-in page
  // and waited for a person. The call came back `status: timeout` at its 20 s cap with a dead sign-in URL. The Chrome
  // it had opened was still running after the call. Classification is by the top-level subcommand, and `mcp` is known, so
  // only slot 0 was scanned.
  it('blocks mcp login — wherever it sits after mcp (A87)', () => {
    expect(isBlockedGrokCommand(['mcp', 'login', 'a87-3cc74f23'])).toBe(true);
    expect(isBlockedGrokCommand(['mcp', 'login', '--help'])).toBe(true);
    expect(isBlockedGrokCommand(['--cwd', '/tmp', 'mcp', 'login', 'x'])).toBe(true);
    expect(isBlockedGrokCommand(['-p', 'hi', 'mcp', 'login', 'x'])).toBe(true);
    // mcp's own options before its subcommand (`grok mcp --help` on 1.0.104)
    expect(isBlockedGrokCommand(['mcp', '--debug', 'login', 'x'])).toBe(true);
    expect(isBlockedGrokCommand(['mcp', '--debug-file', 'f.log', 'login', 'x'])).toBe(true);
    expect(isBlockedGrokCommand(['mcp', '--leader-socket', 'p.sock', 'login', 'x'])).toBe(true);
    // hidden global value flags grok accepts after `mcp` (`completions bash`, 1.0.104): no table says they take a
    // value, so their value lands among the positionals ahead of `login` — why every word after mcp is scanned
    expect(isBlockedGrokCommand(['mcp', '--api-key', 'k', 'login', 'x'])).toBe(true);
    expect(isBlockedGrokCommand(['mcp', '--statsig-overrides', 'o', 'login', 'x'])).toBe(true);
    // an unrecognised flag before mcp makes the parse uncertain: every positional is scanned for `login` already
    expect(isBlockedGrokCommand(['--debug', 'mcp', 'login', 'x'])).toBe(true);
  });
  it('still runs the other mcp commands, and login as another command’s argument (A87)', () => {
    for (const args of [
      ['mcp', 'list'], ['mcp', 'list-tools', 'srv'], ['mcp', 'doctor'], ['mcp', 'add', 'srv', 'http://127.0.0.1:1/mcp'],
      ['mcp', 'add', 'loginhelper', 'http://127.0.0.1:1/mcp'], ['sessions', 'search', 'mcp', 'login'], ['-p', 'mcp login'],
    ]) {
      expect(isBlockedGrokCommand(args), JSON.stringify(args)).toBe(false);
    }
    // accepted over-block (fail closed): a server literally named `login`, and `mcp help login`
    expect(isBlockedGrokCommand(['mcp', 'remove', 'login'])).toBe(true);
    expect(isBlockedGrokCommand(['mcp', 'help', 'login'])).toBe(true);
  });
  it('refuses the measured mcp login request before spawning, and sends it to a terminal (A87)', async () => {
    let spawned = false;
    const spawn = async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; };
    const r = await runGrokCli('subscription', ['mcp', 'login', 'a87-3cc74f23'], { spawn, env: {} }, { cwd: tmpdir() });
    expect(spawned).toBe(false);
    expect(r.status).toBe('blocked');
    expect(r.message).toContain('`grok mcp login`');
    expect(r.message).toContain('터미널');
    // its own message, not the generic "interactive/server mode" one, which would also name the command and a terminal
    expect(r.message).toContain('브라우저 로그인');
    expect(r.message).not.toContain('대화형/서버 모드');
  });
  // Self-verification of A87 through the built bundle (a stub grok on GROK_BIN_DIR, 2026-12-07): when a flag no table
  // knows comes before `mcp`, the parse is uncertain and every positional is scanned — and top-level `login` matched
  // first, so the refusal told the user to run `grok login` (the xAI sign-in) instead of `grok mcp login`.
  it('names mcp login, not top-level login, when an unrecognised flag precedes mcp (A87)', async () => {
    for (const args of [['--no-auto-update', 'mcp', 'login', 'srv1'], ['--harness', 'x', 'mcp', 'login', 'srv1'], ['--', 'mcp', 'login', 'srv1']]) {
      const r = await runGrokCli('subscription', args, { spawn: async () => { throw new Error('spawned'); }, env: {} }, { cwd: tmpdir() });
      expect(r.status, JSON.stringify(args)).toBe('blocked');
      expect(r.message, JSON.stringify(args)).toContain('`grok mcp login`');
      expect(r.message, JSON.stringify(args)).not.toContain('`grok login`');
    }
    // a blocked word the scan meets first is still the one named
    const r = await runGrokCli('subscription', ['--debug', 'dashboard', 'mcp', 'login', 'x'], { spawn: async () => { throw new Error('spawned'); }, env: {} }, { cwd: tmpdir() });
    expect(r.message).toContain('`grok dashboard`');
  });
});

describe('runGrokCli', () => {
  it('rejects a relative cwd without spawning (matches the runDelegate guard)', async () => {
    let spawned = false;
    const r = await runGrokCli(
      'subscription',
      ['sessions', 'list'],
      {
        spawn: async () => {
          spawned = true;
          return { code: 0, stdout: '', stderr: '', timedOut: false };
        },
        env: {},
      },
      { cwd: 'relative/dir' },
    );
    // A relative cwd would resolve against the MCP server's own directory, not the
    // user's project, and surface as a misleading "grok 실행에 실패했습니다" spawn error.
    expect(spawned).toBe(false);
    expect(r.status).toBe('error');
    expect(r.message).toMatch(/절대 경로/);
  });
  it('still accepts an absolute cwd', async () => {
    let seenCwd = '';
    const r = await runGrokCli(
      'subscription',
      ['models'],
      {
        spawn: async (_a, cwd) => {
          seenCwd = cwd;
          return { code: 0, stdout: '', stderr: '', timedOut: false };
        },
        env: {},
      },
      { cwd: process.cwd() },
    );
    expect(r.status).toBe('ok');
    expect(seenCwd).toBe(process.cwd());
  });
  it('blocked command returns status blocked without spawning', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['dashboard'], {
      spawn: async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; },
      env: {},
    });
    expect(r.status).toBe('blocked');
    expect(spawned).toBe(false);
  });
  it('names the word it actually blocked, not the first positional', async () => {
    const r = await runGrokCli('subscription', ['--a-flag-added-after-1.0.5', 'value', 'dashboard'], {
      spawn: async () => { throw new Error('must not spawn'); },
      env: {},
    });
    expect(r.status).toBe('blocked');
    expect(r.message).toContain('dashboard');
    expect(r.message).not.toContain('value');
  });
  it('import is blocked with a missing-subcommand message (no spawn)', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['import', './x.json'], {
      spawn: async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; },
      env: {},
    });
    expect(r.status).toBe('blocked');
    expect(r.message).toMatch(/import/);
    expect(r.message).toMatch(/1\.0/);
    expect(spawned).toBe(false);
  });
  it('prepends --no-auto-update and applies billing-safe env (subscription strips keys)', async () => {
    let capArgs: string[] = []; let capEnv: NodeJS.ProcessEnv = {};
    await runGrokCli('subscription', ['models'], deps({ code: 0, stdout: 'gpt' }, { XAI_API_KEY: 'sk', PATH: '/usr/bin' }, (a, e) => { capArgs = a; capEnv = e; }));
    expect(capArgs[0]).toBe('--no-auto-update');
    expect(capArgs).toContain('models');
    expect(capEnv.XAI_API_KEY).toBeUndefined();
  });
  it('api mode passes keys through and reports metered_api billing', async () => {
    let capEnv: NodeJS.ProcessEnv = {};
    const r = await runGrokCli('api', ['models'], deps({ code: 0 }, { XAI_API_KEY: 'sk' }, (_a, e) => { capEnv = e; }));
    expect(capEnv.XAI_API_KEY).toBe('sk');
    expect(r.billing).toBe('metered_api');
  });
  // A34: a `-p` passthrough is a worker turn exactly like a delegation, and grok loads this plugin
  // into it. The env is built once for every spawn here, so a read-only call pins the same path
  // without running git in the test runner's cwd.
  it('A34: spawns grok with the grok-build worker marker', async () => {
    let capEnv: NodeJS.ProcessEnv = {};
    await runGrokCli('subscription', ['models'], deps({ code: 0, stdout: 'ok' }, { PATH: '/usr/bin' }, (_a, e) => { capEnv = e; }));
    expect(capEnv.GROK_BUILD_WORKER).toBe('1');
  });
  it('exit 0 -> ok, non-zero -> error, timeout -> timeout', async () => {
    expect((await runGrokCli('subscription', ['models'], deps({ code: 0 }))).status).toBe('ok');
    expect((await runGrokCli('subscription', ['models'], deps({ code: 1, stderr: 'boom' }))).status).toBe('error');
    expect((await runGrokCli('subscription', ['models'], deps({ timedOut: true, code: null }))).status).toBe('timeout');
  });
  // A68: a run grok turned into a browser sign-in, stopped there by the runner — ahead of the cap, which may also be
  // reported. Through the v0.2.47 bundle `["-p","Say ok."]` on a rejected session waited its whole 20 s and said `timeout`.
  it.each([
    ['alone', { signInStarted: true, code: null }],
    ['with the cap', { signInStarted: true, timedOut: true, code: null }],
  ] as const)('a stopped sign-in is an error that names it, not a timeout (%s)', async (_label, spawned) => {
    const r = await runGrokCli('subscription', ['-p', 'Say ok.'], { ...deps(spawned), gitChangedFiles: () => [] });
    expect(r.status).toBe('error');
    expect(r.exitCode).toBeNull();
    expect(r.message).toContain('브라우저 로그인');
    expect(r.message).toContain('grok login');
    expect(r.promptRun).toBe(true);
  });
  it('without a timeout_ms the run gets 60 s, which the tool description states', async () => {
    let given: number | undefined;
    const spawn: SpawnFn = async (_args, _cwd, _env, timeoutMs) => { given = timeoutMs; return { code: 0, stdout: 'x', stderr: '', timedOut: false }; };
    await runGrokCli('subscription', ['models'], { spawn, env: {} });
    expect(given).toBe(60_000);
  });
  it('timeout preserves the captured stdout/stderr tails (not discarded)', async () => {
    const r = await runGrokCli('subscription', ['export', 'big'], deps({ timedOut: true, code: null, stdout: 'partial output', stderr: 'warn' }));
    expect(r.status).toBe('timeout');
    expect(r.stdoutTail).toContain('partial output');
    expect(r.stderrTail).toContain('warn');
  });
  // An output the read did not reach the end of says so: a run the cap ended, or one whose read stopped at the exit
  // grace while something still held the pipes. It may end mid-text, so it is no summary (round 21 of the v0.2.36
  // pre-merge review: a background child printing a key when the grace ran out left 17 of 30 of it in history).
  it.each([
    ['whole', {}, undefined],
    ['cut short by the exit grace', { cutShort: true }, true],
    // Round 22: a version that passed the flag on only for exit 0 passed every row, and let a failing run's cut output
    // into history (17 of 30 characters of a key).
    ['cut short by the exit grace, a failing run', { cutShort: true, code: 3 }, true],
    ['ended by the cap', { timedOut: true, code: null }, true],
  ] as const)('says when the read stopped before the output ended: %s', async (_label, spawned, cutShort) => {
    const r = await runGrokCli('subscription', ['-p', 'deploy'], { ...deps({ code: 0, stdout: 'the key is xai-AbCd', ...spawned }), gitChangedFiles: () => [] });
    expect(r.stdoutCutShort).toBe(cutShort);
  });
  // …and when it is also clipped (round 22: a clip that dropped the flag passed every test).
  it('a clipped output keeps the cut-short flag', async () => {
    const r = await runGrokCli('subscription', ['-p', 'deploy'], { ...deps({ code: 0, stdout: 'x'.repeat(50), cutShort: true }), gitChangedFiles: () => [] }, { maxChars: 10 });
    expect([r.stdoutTruncated, r.stdoutCutShort]).toEqual([true, true]);
  });
  it('spawnError -> error', async () => {
    const r = await runGrokCli('subscription', ['models'], deps({ spawnError: true, code: null }));
    expect(r.status).toBe('error');
  });
  // Round 6 (from a Grok classification): A39 turned every start failure into this structured error, and it said
  // "설치/PATH 확인" for all of them — v0.2.35 returned ENAMETOOLONG and a NUL in an argument bare, and ended the
  // server on EMFILE. Measured through the bundles on win32: a 40,000-character argument read "spawn ENAMETOOLONG"
  // on v0.2.35 and "grok 실행에 실패했습니다 (설치/PATH 확인)." on the round-5 fix (557d36e); so did a NUL.
  // Round 7: every `spawn …` text below is what Node produced on win32 or Linux in the review's runs (the last line is
  // spawnBounded's own fallback, for a pipe-less child whose 'error' has not arrived by the next turn), and the code is
  // read from Node's fixed wording — the NUL error QUOTES the argument, and one holding "EACCES" read as the install.
  it.each([
    'spawn E2BIG', 'spawn grok EMFILE', 'spawn grok EAGAIN', 'spawn EBUSY', 'spawn ETXTBSY',
    "The argument 'args[2]' must be a string without null bytes. Received 'a\\x00b'",
    "The argument 'args[2]' must be a string without null bytes. Received 'why does npm fail with EACCES on install?\\x00'",
    'grok could not be started: no stdio pipes',
  ])('a start that failed for another reason names that reason: %s', async (stderr) => {
    const r = await runGrokCli('subscription', ['models'], deps({ spawnError: true, code: -1, stderr }));
    expect(r.status).toBe('error');
    expect(r.message).toBe(`grok 실행에 실패했습니다: ${stderr}`);
  });
  // A grok that is missing, or found but not a program this machine will run (rounds 7 to 9, each measured): a
  // missing, `.cmd`-only or dangling grok and a bad interpreter line (ENOENT); missing with a file as the last PATH
  // entry (ENOTDIR, Linux); no execute permission, a directory named grok, a noexec mount (EACCES); an ACL that denies
  // execute (EPERM); a zero-byte, truncated or IA64 grok.exe (EFTYPE); a text or ARM64 grok.exe (UNKNOWN); a zero-byte
  // or truncated grok on musl (ENOEXEC); a symlink loop (ELOOP). The round-6 fix named EFTYPE, UNKNOWN and ELOOP raw,
  // and the round-7 fix ENOTDIR and ENOEXEC.
  it.each(['spawn grok ENOENT', 'spawn ENOTDIR', 'spawn grok EACCES', 'spawn EPERM', 'spawn EFTYPE', 'spawn UNKNOWN',
    'spawn ENOEXEC', 'spawn ELOOP', ''])(
    'a grok that is missing or will not run points at the install: %j', async (stderr) => {
      const r = await runGrokCli('subscription', ['models'], { ...deps({ spawnError: true, code: -1, stderr }), folderStarts: () => true });
      expect(r.message).toBe('grok 실행에 실패했습니다 (설치/PATH 확인).');
    });
  // ENAMETOOLONG: on Windows an argument too long for the command line — named; elsewhere arguments give E2BIG and it
  // comes from grok's PATH (a folder name over 255 bytes, or a path over 4,096) — the install. v0.2.35 and rounds 6 to
  // 8 showed it raw everywhere; the code before the review and round 5 pointed at the install everywhere (round 9;
  // v0.2.35 measured in round 10).
  it.each([
    ['win32', 'grok 실행에 실패했습니다: spawn ENAMETOOLONG'],
    ['linux', 'grok 실행에 실패했습니다 (설치/PATH 확인).'],
    ['darwin', 'grok 실행에 실패했습니다 (설치/PATH 확인).'],
  ] as const)('ENAMETOOLONG on %s', async (platform, expected) => {
    const r = await runGrokCli('subscription', ['models'], { ...deps({ spawnError: true, code: -1, stderr: 'spawn ENAMETOOLONG' }), folderStarts: () => true, platform });
    expect(r.message).toBe(expected);
  });
  // A code a working folder can cause is put to that folder first: one the user may not enter (EACCES on Linux —
  // round 7), one replaced by a file or removed after the check (ENOTDIR, ENOENT — round 9), a looping link (ELOOP).
  // For EACCES every version before round 7 said "설치/PATH 확인"; a file or a loop there (ENOTDIR, ELOOP) was shown raw
  // by v0.2.35 and round 6 (round 10). The check is asked about THIS folder (round 8: a check of the server's own
  // folder passed every test that ignored its argument).
  it.each(['spawn grok EACCES', 'spawn grok ENOENT', 'spawn ENOTDIR', 'spawn ELOOP'])(
    'a working folder no process can start in is named, not the install: %s', async (stderr) => {
      const cwd = tmpdir();
      const r = await runGrokCli('subscription', ['models'],
        { ...deps({ spawnError: true, code: -1, stderr }), folderStarts: (dir) => dir !== cwd }, { cwd });
      expect(r.message).toBe(`grok 실행에 실패했습니다: 작업 폴더에서 프로세스를 시작할 수 없습니다(${stderr.split(' ').pop()}) — ${cwd}`);
    });
  it.each([
    ['spawn grok EMFILE', 'grok 실행에 실패했습니다: spawn grok EMFILE'],
    ['spawn EFTYPE', 'grok 실행에 실패했습니다 (설치/PATH 확인).'],
  ])('the folder is asked only for codes a folder can cause: %s', async (stderr, expected) => {
    const r = await runGrokCli('subscription', ['models'],
      { ...deps({ spawnError: true, code: -1, stderr }), folderStarts: () => false }, { cwd: tmpdir() });
    expect(r.message).toBe(expected);
  });
  // A folder no process could enter within the check's cap is named first — a slow or hung mount — with the install as
  // the fallback (round 11 — pointed at the install alone, a slow mount that refused grok read as if the folder had
  // been ruled out).
  it('a folder that did not open in time is named first', async () => {
    const cwd = tmpdir();
    const r = await runGrokCli('subscription', ['models'],
      { ...deps({ spawnError: true, code: -1, stderr: 'spawn grok EACCES' }), folderStarts: () => 'unanswered' }, { cwd });
    expect(r.message).toBe(`grok 실행에 실패했습니다: 작업 폴더가 5초 안에 열리지 않았습니다(EACCES) — ${cwd}. 폴더가 정상이면 설치/PATH를 확인하세요.`);
  });
  // The same through the default check — this Node started where the server is, changing into the folder — on a folder a non-root
  // user may list but not enter (0600): round 8 found three one-expression slips (the existence check in its place, a
  // check that always says yes, a check of the server's folder) that passed every injected test.
  // Every test here that starts a real child has a long cap for a starved runner (round 19: at 0.1 CPU 5 s ran out for
  // several of them, and one that ran out went on to start the NEXT test's stand-in — process.execPath is global).
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('the default check names a real folder no process can start in', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-locked-'));
    try {
      chmodSync(dir, 0o600);
      const r = await runGrokCli('subscription', ['models'], deps({ spawnError: true, code: -1, stderr: 'spawn grok EACCES' }), { cwd: dir });
      expect(r.message).toBe(`grok 실행에 실패했습니다: 작업 폴더에서 프로세스를 시작할 수 없습니다(EACCES) — ${dir}`);
    } finally {
      chmodSync(dir, 0o700);
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  // Search permission, not read or write: 0600 can be listed but not entered, 0100 can only be entered (round 8: a
  // check of read or write permission passed a test that tried only 000). A missing folder does not start either, nor
  // does a file — one with its execute bit, which access(X_OK) passes. The capability, setuid and FUSE cases that
  // ruled out access(2) and a stat of `<dir>/.` (rounds 8 and 9) need privileges no test here has — they were
  // measured in containers.
  // Seven real children (six until round 19 added the loop): a long cap for a starved runner (round 18 — 5 s ran out
  // 11 times in 21 at 0.1 CPU with delegate.test.ts alongside; the six checks alone took 1.7 to 2.5 s there).
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('defaultFolderStarts: a child changes into the folder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-enter-'));
    try {
      for (const [mode, starts] of [[0o755, true], [0o600, false], [0o100, true], [0o000, false]] as const) {
        chmodSync(dir, mode);
        expect(await defaultFolderStarts(dir), mode.toString(8)).toBe(starts);
      }
      chmodSync(dir, 0o700);
      writeFileSync(join(dir, 'a-file'), 'x');
      chmodSync(join(dir, 'a-file'), 0o755);
      expect(await defaultFolderStarts(join(dir, 'a-file')), 'an executable file').toBe(false);
      expect(await defaultFolderStarts(join(dir, 'missing')), 'a missing folder').toBe(false);
      // A symlink loop (ELOOP): the pre-check refuses it first, so only a race reaches the check — round 19 found a
      // version without ELOOP among the folder's codes passing every test.
      symlinkSync(join(dir, 'loop-b'), join(dir, 'loop-a'));
      symlinkSync(join(dir, 'loop-a'), join(dir, 'loop-b'));
      expect(await defaultFolderStarts(join(dir, 'loop-a')), 'a symlink loop').toBe(false);
    } finally {
      chmodSync(dir, 0o700);
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  // A folder of 4,094 bytes: a child enters it, but a stat of `<dir>/.` is two bytes longer and fails with
  // ENAMETOOLONG — the round-8 check named this folder when a grok without its execute bit failed the start (round 9,
  // measured on glibc and musl). Linux: its PATH_MAX is 4,096 with the NUL.
  it.skipIf(process.platform !== 'linux')('a folder a child enters is not named, even where a stat of <dir>/. fails', async () => {
    const root = mkdtempSync(join(tmpdir(), 'grok-cli-long-'));
    try {
      let dir = root;
      while (4094 - dir.length > 201) { dir += '/' + 'a'.repeat(200); mkdirSync(dir); }
      dir += '/' + 'b'.repeat(4094 - dir.length - 1);
      mkdirSync(dir);
      expect(dir.length).toBe(4094);
      expect(await defaultFolderStarts(dir)).toBe(true);
      const r = await runGrokCli('subscription', ['models'], deps({ spawnError: true, code: -1, stderr: 'spawn grok EACCES' }), { cwd: dir });
      expect(r.message).toBe('grok 실행에 실패했습니다 (설치/PATH 확인).');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 30_000);
  // The check starts this Node (process.execPath). If that file is gone — an upgrade removed it while the server ran —
  // or has lost its execute bit, the check cannot start at all, and a fine folder was named while grok was simply
  // missing (round 9 follow-up, measured on Linux with the executable deleted; round 10: a version that cleared only
  // ENOENT named the folder for the execute bit). A check that cannot start says nothing about the folder.
  it.skipIf(process.platform === 'win32').each([
    ['gone', null],
    ['without its execute bit', 0o644],
  ] as const)('a check whose Node is %s does not name the folder', async (_label, mode) => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-node-'));
    const saved = process.execPath;
    process.execPath = join(dir, 'node');
    try {
      if (mode !== null) { writeFileSync(process.execPath, '#!/bin/sh\nexit 0\n'); chmodSync(process.execPath, mode); }
      expect(await defaultFolderStarts(tmpdir())).toBe(true);
      const r = await runGrokCli('subscription', ['models'], deps({ spawnError: true, code: -1, stderr: 'spawn grok ENOENT' }), { cwd: tmpdir() });
      expect(r.message).toBe('grok 실행에 실패했습니다 (설치/PATH 확인).');
    } finally {
      process.execPath = saved;
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  // Round 10: the child changes into the folder itself. Started IN the folder, the start blocked this whole server for
  // as long as the kernel took to decide the chdir — Node's spawn() waits for the child to exec — so a slow FUSE mount
  // held every tool call 12 s, and 24 s where it also refused grok, and the 5 s cap never ran. It runs this Node, never
  // a `node` found on PATH or in the folder, with the folder as an argument — and with the server's environment, as a
  // subscription-mode grok gets it, without NODE_OPTIONS: emptied entirely, a Node that needs LD_LIBRARY_PATH to load
  // never started and a folder no one could enter read as the install (round 11).
  // Round 12: every API-key variable buildGrokEnv strips is gone (a version that deleted only XAI_API_KEY passed), and the
  // server's own environment is left as it was (one that deleted NODE_OPTIONS from process.env itself passed).
  // Round 13: the child starts where the server is — no chdir before its exec — not at `/`: `/proc/self/cwd` is then the
  // server's folder for the child as it was for grok's start, and a relative LD_LIBRARY_PATH resolves as it did when the
  // server started.
  it.skipIf(process.platform === 'win32')('the check runs this Node in the server\'s folder, the folder as its argument', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-probe-'));
    const saved = process.execPath;
    const names = ['GROK_CLI_PROBE_MARK', 'NODE_OPTIONS', 'XAI_API_KEY', 'GROK_CODE_XAI_API_KEY', 'xai_api_key'] as const;
    const savedEnv = names.map((k) => process.env[k]);
    process.execPath = join(dir, 'node');
    try {
      process.env.GROK_CLI_PROBE_MARK = 'kept';
      process.env.NODE_OPTIONS = '--no-warnings';
      process.env.XAI_API_KEY = 'xai-probe-test';
      process.env.GROK_CODE_XAI_API_KEY = 'xai-probe-test-2';
      process.env.xai_api_key = 'xai-probe-test-3';
      writeFileSync(process.execPath, '#!/bin/sh\npwd -P > "$0.cwd"\nfor a in "$@"; do echo "$a"; done > "$0.args"\n'
        + 'echo "${GROK_CLI_PROBE_MARK:-}|${NODE_OPTIONS:-}|${XAI_API_KEY:-}|${GROK_CODE_XAI_API_KEY:-}|${xai_api_key:-}" > "$0.env"\n');
      chmodSync(process.execPath, 0o755);
      const folder = join(dir, 'work');
      mkdirSync(folder);
      expect(await defaultFolderStarts(folder)).toBe(true);
      expect(readFileSync(process.execPath + '.cwd', 'utf8').trim()).toBe(process.cwd());
      expect(readFileSync(process.execPath + '.args', 'utf8').trim().split('\n').at(-1)).toBe(folder);
      expect(readFileSync(process.execPath + '.env', 'utf8').trim()).toBe('kept||||');
      expect(process.env.NODE_OPTIONS).toBe('--no-warnings');
    } finally {
      process.execPath = saved;
      names.forEach((k, i) => { if (savedEnv[i] === undefined) delete process.env[k]; else process.env[k] = savedEnv[i]; });
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  // The folder is handed over as given and the server looks nothing up itself: the child starts where the server is, so
  // `/proc/self/cwd` — and `/dev/fd/..`, which the kernel follows to `/proc/self` — is the server's folder for it as it
  // was for grok's start. Round 11 rewrote `/proc/self` to the server's `/proc/<pid>`, which the child may not read (a
  // non-dumpable server, a PID namespace); round 12 skipped every path under `/proc` or `/dev/fd`, which gave up on a
  // folder no one could enter and blamed a fine one named through `/dev/fd/../cwd` (the child started at `/`); round 13's
  // first fix resolved the path in the server — realpath made `/proc/self` the server's `/proc/<pid>` again, and a lookup
  // answered late held the server's own threads (measured in containers; no test here can make a mount do that).
  // Rounds 13 and 14 tried to tell a path into one of the reader's descriptors (`/dev/fd/N`, `/proc/self/fd/N`) apart
  // by its text and skip it; each round after found spellings the kernel resolves otherwise — `/dev/fd/../../self/fd/N`,
  // `/proc/self/cwd/../fd/5`, `/proc/thread-self/../../fd/N`, a server folder moved after Node cached its name. Every
  // path now goes to the child as given, descriptor paths too: the kernel resolves each the same for the child as for
  // grok's start, except the server's own descriptors, which the child does not hold (see the Linux test below). On
  // macOS and every other platform but Windows too — a version that checked Linux only passed every test here (round
  // 16), and one that checked Linux and macOS only (round 17). And the start itself is pinned whole — this Node, no
  // flags of the server's, the pinned script, the folder last, only stdout piped: round 18 found versions that kept the
  // pinned line but ran another script (a second constant, a shadowing one, the constant rewritten at the spawn site),
  // passed the server's execArgv (a `--require` hook ran twice), or piped stderr (a child that outlived its kill kept
  // the process 8 s, not 0.5) — each passed every test while this recorded only the folder and the cwd.
  it.each(['/proc/self/cwd/sub', '/dev/fd/../cwd/sub', '/proc/1234/root/tmp', '/procedures/sub', '/dev/fd',
    '/proc/self/cwd/../fd/5', '/dev/fd/./../cwd/sub', '/proc/self/root/tmp', '/proc/self/cwd/dev/fd/5', '/proc/self/fd',
    '/proc/thread-self/fd', '/dev/fd/5', '/proc/self/fd/5', '/proc/thread-self/fd/5', '/dev/fd/../../self/fd/5',
    '/proc/self/root/dev/fd/5', '/proc/thread-self/../../fd/5', '/dev/fd/5/../..'].flatMap((dir) => [[dir, 'linux'], [dir, 'darwin'], [dir, 'freebsd']]))(
    'the check hands the folder over as given, started where the server is: %s on %s', async (dir, platform) => {
      const seen: unknown[] = [];
      const start = ((file: string, args: string[], options: { cwd?: unknown; stdio?: unknown }) => {
        seen.push([file, args, options.cwd, options.stdio]);
        const child = new EventEmitter() as EventEmitter & { stdout: PassThrough; kill: () => boolean; unref: () => void };
        child.stdout = new PassThrough();
        child.kill = () => true;
        child.unref = () => undefined;
        setTimeout(() => child.stdout.write('>EACCES;'), 10);
        return child;
      }) as unknown as typeof spawn;
      expect(await defaultFolderStarts(dir, platform as NodeJS.Platform, 300, start)).toBe(false);
      expect(seen).toEqual([[process.execPath, ['-e', PROBE_SCRIPT, '--', dir], undefined, ['ignore', 'pipe', 'ignore']]]);
    });
  // Linux, for real: this process's own folder through `/proc/self/cwd`, through `/dev/fd/..` and through a symlink to
  // `/proc/self/cwd` — each the server's; and, as a non-root user, a folder no one may enter (0600) named through each
  // of the three is named, not cleared. The one thing the child does not share is a close-on-exec descriptor: a folder
  // this process opened (Node opens close-on-exec), named through `/dev/fd` or `/proc/self/fd`, reads as one the child
  // cannot enter — the child reads its own `/proc/self`, never the server's (a child that rewrote `/proc/self` to the
  // server's `/proc/<pid>` — the round-11 fix's defect, in a non-dumpable server — passed every other test, round 16).
  // The documented limit: the server keeps no folder open between turns of its loop, but whoever starts it may leave
  // one open for it — a preload, or a launcher on a descriptor Node marks close-on-exec at start (3 to 15, and 16 with
  // every open number after it up to the first closed one; a single one at 17 or above reaches the child, rounds
  // 17–18). A descriptor that is not a folder is refused by the server's own stat before any check. Five real children: a long cap for a starved runner (round 17 — 5 s ran out at 0.1 CPU with
  // delegate.test.ts running alongside).
  it.skipIf(process.platform !== 'linux')('a folder named through this process\'s /proc/self is its own', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-self-'));
    const fd = openSync(dir, 'r');
    const fileFd = openSync(join(dir, 'a-file'), 'w');
    try {
      symlinkSync('/proc/self/cwd', join(dir, 'here'));
      const sub = readdirSync(process.cwd(), { withFileTypes: true }).find((d) => d.isDirectory())!.name;
      for (const via of ['/proc/self/cwd/', '/dev/fd/../cwd/', join(dir, 'here') + '/']) {
        expect(await defaultFolderStarts(via + sub), via).toBe(true);
      }
      expect(await defaultFolderStarts('/dev/fd/' + fd)).toBe(false);
      expect(await defaultFolderStarts('/proc/self/fd/' + fd)).toBe(false);
      const r = await runGrokCli('subscription', ['models'], deps({ spawnError: true, code: -1, stderr: 'spawn grok ENOENT' }), { cwd: '/dev/fd/' + fileFd });
      expect(r.message).toBe('디렉토리가 존재하지 않습니다: /dev/fd/' + fileFd);
    } finally {
      closeSync(fd);
      closeSync(fileFd);
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  // The pre-check follows a symlink to a folder, as grok's start does (round 17: one that did not — `lstat` — refused a
  // folder given through a symlink, as `/tmp` is on macOS, and never started grok; no test gave it one).
  it.skipIf(process.platform === 'win32')('a folder given through a symlink starts grok', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-link-'));
    try {
      mkdirSync(join(dir, 'real'));
      symlinkSync(join(dir, 'real'), join(dir, 'link'));
      const r = await runGrokCli('subscription', ['models'], deps({ code: 0, stdout: 'ok' }), { cwd: join(dir, 'link') });
      expect(r.status).toBe('ok');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  // The child's script, pinned as written: it writes `>` BEFORE its chdir and reads its own `/proc/self`. The tests that
  // start the real child do so on fast folders in a dumpable server, and the rest give the check a stand-in, so versions
  // that wrote `>` after the chdir (a slow mount blamed on the install again — the round-10 fix's defect, found in round
  // 11) or rewrote `/proc/self/cwd` or `/dev/fd/..` to the server's `/proc/<pid>` passed every test (round 17, measured on
  // a FUSE mount and a non-dumpable server). Changing it means re-measuring those.
  // (The hand-over rows above check that this is the script the child is started with.)
  it('the check\'s child runs the script the reviews measured', () => {
    const source = readFileSync(new URL('../src/grok-cli.ts', import.meta.url), 'utf8').split(/\r?\n/);
    expect(source.find((l) => l.startsWith('const CHDIR_PROBE = '))).toBe('const CHDIR_PROBE = ' + JSON.stringify(PROBE_SCRIPT) + ';');
  });
  it.skipIf(process.platform !== 'linux' || process.getuid?.() === 0)('a locked folder named through /proc/self/cwd is named', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-selflock-'));
    const saved = process.cwd();
    try {
      mkdirSync(join(dir, 'locked'));
      chmodSync(join(dir, 'locked'), 0o600);
      symlinkSync('/proc/self/cwd', join(dir, 'here'));
      process.chdir(dir);
      for (const via of ['/proc/self/cwd/', '/dev/fd/../cwd/', join(dir, 'here') + '/']) {
        expect(await defaultFolderStarts(via + 'locked'), via).toBe(false);
      }
    } finally {
      process.chdir(saved);
      chmodSync(join(dir, 'locked'), 0o700);
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  // When the server's own loop stalls past the cap, the timer fires first on waking while the child's answer already
  // sits in the pipe; the cap is decided only after the pipe has been read (round 13: a refusing folder was pointed at
  // the install 58 to 80 times in 100 under a starved CPU, over rounds 13 and 14). Each window's cap: the loop is
  // blocked right after the call (the first cap fires with `>EACCES;` waiting, or with only `>` waiting — that opens the
  // second window, and a version whose first cap ignored the `>` pointed at the install), and after `>` was read (the
  // second cap fires with `EACCES;` waiting — a version that did not defer the second cap said "did not open"; round 14).
  // The stand-in waits for the stall to begin (`$0.go`) where the order matters: a `>` read before the stall opens the
  // second window early, and that window may rightly run out during the stall (the first draft of this test did).
  const stalled = async (script: string, capMs: number, before: number, stallMs: number): Promise<unknown> => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-stall-'));
    const saved = process.execPath;
    process.execPath = join(dir, 'node');
    try {
      writeFileSync(process.execPath, '#!/bin/sh\n' + script);
      chmodSync(process.execPath, 0o755);
      const answer = defaultFolderStarts(tmpdir(), 'linux', capMs);
      await new Promise((r) => setTimeout(r, before));
      await new Promise<void>((r) => setImmediate(() => {
        writeFileSync(process.execPath + '.go', '');
        const end = Date.now() + stallMs;
        while (Date.now() < end) { /* stall */ }
        r();
      }));
      return await answer;
    } finally {
      process.execPath = saved;
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const afterGo = 'while [ ! -f "$0.go" ]; do sleep 0.01; done\n';
  it.skipIf(process.platform === 'win32').each([
    ['the first cap, the answer waiting', "printf '>EACCES;'\n", 200, 0, 1_000],
    ['the first cap, only `>` waiting', afterGo + "printf '>'\nsleep 1.5\nprintf 'EACCES;'\nsleep 5\n", 1_000, 0, 1_300],
    ['the second cap, the answer waiting', "printf '>'\nsleep 0.5\nprintf 'EACCES;'\nsleep 5\n", 1_000, 300, 2_000],
  ] as const)('an answer already waiting wins over a cap that fired while the server was stalled: %s', async (_label, script, capMs, before, stallMs) => {
    expect(await stalled(script, capMs, before, stallMs)).toBe(false);
  }, 15_000);
  // The check is answered at its cap however its child behaves after the kill — a child stuck in the kernel on a hung
  // mount never exits, and a version that answered on the killed child's exit passed every test with a real one
  // (round 12). A stand-in child here never exits; it is killed, released (so it keeps neither the call nor the server
  // alive — round 12: the server waited 35 s to exit after its client left), and its pipe let go. Before it reaches the
  // chdir (no `>`), the cap says nothing about the folder: a Node slow to start is not a folder that did not open.
  // What the child writes decides, as soon as it is written — `>ok;` yes, `>EACCES;` no — and the child is let go
  // without waiting for it to exit (round 12: a Node writing coverage to a slow mount at exit turned a fine folder
  // into "did not open"). The stand-in never exits, so a version that answered on the exit would time out here.
  // Round 13: the two windows are two — `>` at 150 ms and `ok;` at 250 ms under a 200 ms cap is a folder that opened
  // (a version with one window from the start called it "did not open"); a child that ends after `>` without an answer
  // says yes; the second window is one cap long, measured from `>`.
  const fakeStart = (script: ReadonlyArray<readonly [number, string]>, calls: string[]) => (() => {
    const child = new EventEmitter() as EventEmitter & { stdout: PassThrough; kill: (s: string) => boolean; unref: () => void };
    child.stdout = new PassThrough();
    child.kill = (s) => { calls.push('kill ' + s); return true; };
    child.unref = () => { calls.push('unref'); };
    const destroy = child.stdout.destroy.bind(child.stdout);
    child.stdout.destroy = ((e?: Error) => { calls.push('destroy'); return destroy(e); }) as typeof child.stdout.destroy;
    for (const [at, what] of script) {
      setTimeout(() => { if (what === 'close') child.emit('close', 0, null); else { calls.push('wrote ' + what); child.stdout.write(what); } }, at);
    }
    return child;
  }) as unknown as typeof spawn;
  it.each([
    ['reached the chdir', [[10, '>']], 'unanswered', true],
    ['never reached the chdir', [], true, true],
    ['entered the folder', [[10, '>ok;']], true, true],
    ['was refused', [[10, '>EACCES;']], false, true],
    ['failed for a reason no folder gives', [[10, '>EMFILE;']], true, true],
    ['reached the chdir late and then entered', [[150, '>'], [250, 'ok;']], true, true],
    ['ended after `>` without an answer', [[10, '>'], [20, 'close']], true, false],
  ] as const)('a check whose child %s is answered without waiting for it to exit', async (_label, script, expected, killed) => {
    const calls: string[] = [];
    const t0 = performance.now();
    expect(await defaultFolderStarts('/tmp/folder', 'linux', 200, fakeStart(script, calls))).toBe(expected);
    expect(performance.now() - t0).toBeLessThan(2_000);
    expect(calls.filter((c) => !c.startsWith('wrote '))).toEqual(killed ? ['kill SIGKILL', 'unref', 'destroy'] : []);
  });
  // Measured from the moment `>` is read — a listener that runs before the check's own (round 19: a mark taken by a
  // separate 10 ms timer came late under 0.15 CPU, and the window read 212 ms).
  it('the second window is one cap long, from `>`', async () => {
    const calls: string[] = [];
    let marked = 0;
    const start = fakeStart([[10, '>']], calls);
    const wrapped = ((...a: Parameters<typeof spawn>) => {
      const c = start(...a) as unknown as { stdout: PassThrough };
      c.stdout.once('data', () => { marked = performance.now(); });
      return c;
    }) as unknown as typeof spawn;
    expect(await defaultFolderStarts('/tmp/folder', 'linux', 300, wrapped)).toBe('unanswered');
    const waited = performance.now() - marked;
    expect(waited).toBeGreaterThanOrEqual(250);
    expect(waited).toBeLessThan(500);
  });
  // An answer leaves no timer behind (round 13: a version that did not clear it kept a process that ran one check
  // alive 5 s) — in one chunk or in two, `>` first: round 18 found a version that left the first window's timer when
  // `>` came alone passing every test (a real child with a 3 s chdir kept its process 5 s, not 3). And a start that
  // throws at once says nothing about the folder.
  it.each([
    ['one chunk', [[5, '>EACCES;']]],
    ['two chunks', [[5, '>'], [10, 'EACCES;']]],
  ] as const)('an answered check leaves no timer running: %s', async (_label, script) => {
    const timers = () => process.getActiveResourcesInfo().filter((r) => r === 'Timeout').length;
    const before = timers();
    expect(await defaultFolderStarts('/tmp/folder', 'linux', 60_000, fakeStart(script, []))).toBe(false);
    await new Promise((r) => setImmediate(r));
    // At most as many as before: under a starved CPU another timer may end meanwhile (round 17 saw "0 to be 1"), but
    // one the check left behind is one more.
    expect(timers()).toBeLessThanOrEqual(before);
  });
  it('a start that throws at once does not name the folder', async () => {
    const start = (() => { throw Object.assign(new Error('spawn E2BIG'), { code: 'E2BIG' }); }) as unknown as typeof spawn;
    expect(await defaultFolderStarts('/tmp/folder', 'linux', 300, start)).toBe(true);
  });
  // …and the server's NODE_OPTIONS (a `--require` hook) does not run again in the check (round 10).
  it.skipIf(process.platform === 'win32')('the check does not run the server\'s NODE_OPTIONS', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-env-'));
    const saved = process.env.NODE_OPTIONS;
    try {
      writeFileSync(join(dir, 'hook.cjs'), "require('fs').writeFileSync(__dirname + '/loaded', 'x');\n");
      process.env.NODE_OPTIONS = '--require ' + join(dir, 'hook.cjs');
      expect(await defaultFolderStarts(dir)).toBe(true);
      expect(existsSync(join(dir, 'loaded'))).toBe(false);
    } finally {
      if (saved === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = saved;
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  // …and with a real child: one that reached the chdir and does not answer is killed — with SIGKILL, which it cannot
  // ignore (a version sending SIGTERM left this one running, round 12) — and answers 'unanswered' AT the cap, the
  // server running meanwhile (round 10: a version with no cap waited 30 s, one that did not kill left the child
  // running; round 11: a spawnSync version froze the server for the whole wait, and one that answered on the pipe's
  // close waited for the grandchild holding it).
  it.skipIf(process.platform === 'win32')('a check that does not answer is killed and answered at its cap', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-cli-cap-'));
    const saved = process.execPath;
    process.execPath = join(dir, 'node');
    const pids: number[] = [];
    let ticks = 0;
    const tick = setInterval(() => { ticks++; }, 20);
    try {
      writeFileSync(process.execPath, "#!/bin/sh\nprintf '>'\ntrap '' TERM\nsleep 30 &\necho $! > \"$0.gpid\"\necho $$ > \"$0.pid\"\nexec sleep 30\n");
      chmodSync(process.execPath, 0o755);
      const t0 = performance.now();
      expect(await defaultFolderStarts(tmpdir(), 'linux', 300)).toBe('unanswered');
      expect(performance.now() - t0).toBeLessThan(3_000);
      // The loop ran meanwhile — a spawnSync version ticks 0 (round 19: 3 was 2 once in 33 at 0.1 CPU).
      expect(ticks).toBeGreaterThanOrEqual(1);
      pids.push(Number(readFileSync(process.execPath + '.pid', 'utf8')), Number(readFileSync(process.execPath + '.gpid', 'utf8')));
      let alive = true;
      for (let i = 0; i < 50 && alive; i++) {
        try { process.kill(pids[0], 0); await new Promise((r) => setTimeout(r, 20)); } catch { alive = false; }
      }
      expect(alive).toBe(false);
    } finally {
      clearInterval(tick);
      process.execPath = saved;
      for (const pid of pids) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
  it('on Windows a folder never stops a start, so the default check says yes there without one', async () => {
    expect(await defaultFolderStarts('C:\\no\\such\\folder', 'win32')).toBe(true);
  });
  // Round 3: on Windows a working folder of 259+ characters fails the start with ENOENT, and this said
  // "설치/PATH 확인" — the same misdirection the missing-folder check above was added to end.
  it.skipIf(process.platform !== 'win32')('a 259+ character working folder is named as the cause, not the install', async (ctx) => {
    let cwd = mkdtempSync(join(tmpdir(), 'grok-cli-longcwd-'));
    const base = cwd;
    while (cwd.length < 270) cwd = join(cwd, 'd'.repeat(30));
    try { mkdirSync(cwd, { recursive: true }); } catch { ctx.skip(); }
    try {
      const r = await runGrokCli('subscription', ['models'], deps({ spawnError: true, code: -1, stderr: 'spawn grok ENOENT' }), { cwd });
      expect(r.status).toBe('error');
      expect(r.message).toContain(`${cwd.length}자`);
      expect(r.message).not.toContain('PATH');
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

// ── Audit 2, 2026-09-03. `stdoutTail` silently kept the last 4000 chars with no marker and no
// total, so a caller could not tell a fragment from grok's whole output. Measured: `grok inspect
// --json` is ~81 KB on an ordinary machine, so commands/inspect.md's instruction to "present the
// parsed config from stdoutTail" was unsatisfiable — the tail is 4.9% of the document and does
// not parse. Truncation stays (it is a documented token budget); it is now declared.
describe('runGrokCli truncation reporting', () => {
  const bigSpawn = (n: number): SpawnFn =>
    async () => ({ code: 0, stdout: 'x'.repeat(n), stderr: '', timedOut: false });

  it('declares truncation and the original size when stdout exceeds the cap', async () => {
    const r = await runGrokCli('subscription', ['inspect'], { spawn: bigSpawn(81_000), env: {} });
    expect(r.status).toBe('ok');
    expect(r.stdoutTruncated).toBe(true);
    expect(r.stdoutTotalChars).toBe(81_000);
    expect(r.stdoutTail!.length).toBe(4000);
  });

  it('says nothing when the output fits', async () => {
    const r = await runGrokCli('subscription', ['models'], { spawn: bigSpawn(120), env: {} });
    expect(r.stdoutTruncated).toBeUndefined();
    expect(r.stdoutTotalChars).toBeUndefined();
    expect(r.stdoutTail).toHaveLength(120);
  });

  it('declares it on the timeout path too', async () => {
    const r = await runGrokCli('subscription', ['inspect'], {
      spawn: async () => ({ code: null, stdout: 'y'.repeat(9000), stderr: '', timedOut: true }),
      env: {},
    }, { timeoutMs: 1000 });
    expect(r.status).toBe('timeout');
    expect(r.stdoutTruncated).toBe(true);
    expect(r.stdoutTotalChars).toBe(9000);
  });
});

// A missing cwd produced `spawn grok ENOENT`, reported as "grok 실행에 실패했습니다 (설치/PATH
// 확인)" — telling the user to check their grok install when the real fault is the path they
// passed. runDelegate already guards this with dirExists; grok_cli did not.
describe('runGrokCli cwd validation', () => {
  it('rejects a cwd that does not exist, without spawning', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['models'], {
      spawn: async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; },
      env: {},
    }, { cwd: join(tmpdir(), 'grok-does-not-exist-zzz9') });
    expect(r.status).toBe('error');
    expect(spawned).toBe(false);
    expect(r.message).toMatch(/디렉토리/);
  });

  // Residual plan 2b (MEASURED 2026-11-04, grok 1.0.70, win32): `grok --cwd X\w. inspect --json` works in X\w, while the
  // folder check looked the literal `w.` up — the passthrough refused `w.` as missing next to a real `w`, and with only a
  // literal `w.` it passed the check and the spawn then failed as "spawn grok ENOENT". Refused first, on win32 only.
  it('refuses a Windows working folder Windows would rename, naming the folder grok would use, without spawning', async () => {
    let spawned = false;
    const spawn: SpawnFn = async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; };
    const dirExists = () => false; // no UNC lookup on the test host
    const r = await runGrokCli('subscription', ['models'], { spawn, env: {}, platform: 'win32', dirExists }, { cwd: '//srv/share/w.' });
    expect(r.status).toBe('error');
    expect(spawned).toBe(false);
    expect(r.message).toContain("'\\\\srv\\share\\w'");
    expect(r.message).toContain('점·공백');
    // The same folder on another platform is not this rule's business: the existence check answers instead.
    const posix = await runGrokCli('subscription', ['models'], { spawn, env: {}, platform: 'linux', dirExists }, { cwd: '//srv/share/w.' });
    expect(posix.message).toMatch(/디렉토리가 존재하지 않습니다/);
    expect(spawned).toBe(false);
  });
});

// A2 (docs/10, MEASURED 2026-09-05 against the shipped 0.2.19 bundle): a passthrough
//   grok_cli {"args":["-p","Create a file named a2.txt …","--always-approve"],"cwd":<throwaway>}
// returned status ok, actually wrote a2.txt, and burned a subscription turn — while
// ~/.grok-build/history.jsonl went from 1790 lines to 1790. /grok:usage and /grok:status read that
// file, so every passthrough edit was invisible to the very dashboards that report usage.
// Recording it needs two things the passthrough never computed: whether the run carried a prompt
// at all, and which files it touched.
describe('A2 — a passthrough that carries a prompt is a delegation', () => {
  it('recognises every flag that makes grok run a turn', () => {
    expect(extractPromptRun(['-p', 'do the thing'])?.prompt).toBe('do the thing');
    expect(extractPromptRun(['--single=do the thing'])?.prompt).toBe('do the thing');
    expect(extractPromptRun(['--single', 'do the thing'])?.prompt).toBe('do the thing');
    expect(extractPromptRun(['-p', 'x', '--always-approve'])?.prompt).toBe('x');
  });

  // 1.0.92 (MEASURED 2026-11-28, synthetic session, 404 loopback): `-p, --single [<PROMPT>]` takes a separated token as
  // its value only when it does not start with "-" — `-p --always-approve Say` sent "Say", `-p --help` printed the help;
  // a lone "-" is a value (`-p -` ended "grok: -p -: prompt is empty", stdin). 1.0.70 ended the first two "a value is
  // required for '--single <PROMPT>'", exit 2. The run is a prompt run all the same, so the auth hook still gates it.
  it('reads a separated token that starts with "-" as no value of the prompt flag (1.0.92)', () => {
    expect(extractPromptRun(['-p', '--always-approve', 'Say'])).toEqual({ prompt: '', at: 0, valueAt: 0, file: false });
    expect(extractPromptRun(['Say', '--single', '--always-approve'])).toEqual({ prompt: '', at: 1, valueAt: 1, file: false });
    expect(extractPromptRun(['-cp', '--help'])).toEqual({ prompt: '', at: 0, valueAt: 0, file: false });
    expect(extractPromptRun(['--print', '--always-approve', 'Say'])).toEqual({ prompt: '', at: 0, valueAt: 0, file: false });
    expect(extractPromptRun(['-p', '-'])).toEqual({ prompt: '-', at: 0, valueAt: 1, file: false });
    // An attached value is the value whatever it starts with: `-p=--help` and `--single=--version` sent "--help" and
    // "--version" to the model (measured the same day).
    expect(extractPromptRun(['-p=--help'])).toEqual({ prompt: '--help', at: 0, valueAt: 0, file: false });
    expect(extractPromptRun(['--single=--version'])).toEqual({ prompt: '--version', at: 0, valueAt: 0, file: false });
    // The file forms still need a value: `--prompt-file --help` ended "a value is required for '--prompt-file <PATH>'".
    expect(extractPromptRun(['--prompt-file', '--help'])).toEqual({ prompt: '(--prompt-file --help)', at: 0, valueAt: 1, file: true });
    for (const args of [
      ['-p', '--always-approve', 'Say'], ['--single', '--output-format', 'json', 'Say'],
      ['Say', '--single', '--always-approve'], ['--print', '--always-approve', 'Say'],
    ]) {
      expect(mayRunTurn(args), args.join(' ')).toBe(true);
    }
  });

  it('records a prompt-file run without inventing a prompt it never read', () => {
    // The file's CONTENT is the prompt and we do not open it — say what we know, not more.
    expect(extractPromptRun(['--prompt-file', 'task.md'])?.prompt).toBe('(--prompt-file task.md)');
  });

  // A62 (fixed in v0.2.42; MEASURED 2026-10-09 on grok 1.0.44): `--print` is a flag --help does not list, and clap
  // names it "--single <PROMPT>" in its errors — an alias of the prompt flag. `--print=x` and `--print x`
  // ran a headless turn that neither the auth hook nor the history saw (the v0.2.41 bundle and this PR's
  // first build alike; synthetic session, 401 loopback). Claude Code's own -p is spelled --print, too.
  it('reads --print as the prompt flag it is (A62)', () => {
    expect(extractPromptRun(['--print', 'say ok'])?.prompt).toBe('say ok');
    expect(extractPromptRun(['--print=say ok'])?.prompt).toBe('say ok');
    expect(extractPromptRun(['--model', 'grok-4', '--print', 'say ok'])?.prompt).toBe('say ok');
    expect(mayRunTurn(['--print=x'])).toBe(true);
    expect(mayRunTurn(['--print', 'x'])).toBe(true);
    // a prompt run, so the bare-word rule leaves it to the hook and the recorder
    expect(unknownGrokSubcommand(['--print', 'say ok'])).toBeUndefined();
  });

  it('runs and records a --print passthrough like a -p one (A62)', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['--print', 'say ok'], {
      spawn: async () => { spawned = true; return { stdout: 'ok', stderr: '', code: 0 }; },
      env: {},
      gitChangedFiles: async () => [],
    } as never, { cwd: tmpdir() });
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
    expect(r.promptRun).toBe(true);
  });

  it('does not treat a read-only subcommand as a turn', () => {
    for (const args of [['sessions', 'list'], ['models'], ['--version'], ['inspect', '--json'], ['memory', 'list']]) {
      expect(extractPromptRun(args), args.join(' ')).toBeUndefined();
    }
  });

  // FOUND BY GROK reviewing the first version of this parser, then MEASURED on grok 1.0.13:
  //   `grok -vp`  -> exit 2, "a value is required for '--single <PROMPT>'"   (clap read -v -p)
  //   `grok -sp`  -> "--session-id must be a valid UUID (got 'p')"           (clap read -s p)
  // Clustering is real, so `["-vp","x"]` spends a turn while whole-token matching saw nothing.
  it('sees a prompt through a clustered short flag', () => {
    expect(extractPromptRun(['-vp', 'x'])?.prompt).toBe('x');
    expect(extractPromptRun(['-vpHello'])?.prompt).toBe('Hello');
    expect(extractPromptRun(['-px'])?.prompt).toBe('x');
  });

  // A28, MEASURED 2026-09-22 end-to-end through the SHIPPED v0.2.25 bundle on grok 1.0.30:
  //   history rows before: 848
  //   grok_cli {"args":["-cp","Say ok and stop."]} -> status ok, exit 0, stdout "ok"
  //   history rows after:  848      (delta 0 — a real subscription turn, recorded nowhere)
  // clap reads `-cp X` as `-c -p X` = --continue + --single X. `-c, --continue` is a BOOLEAN
  // short, so the cluster is fully resolvable and the prompt IS nameable — this is not the
  // `-mp x` case the recorder deliberately declines.
  //
  // The AUTH GATE was never part of this defect. Re-measured the same day against the shipped
  // dist/hook.js with an empty GROK_HOME: `["-cp","x"]` -> permissionDecision "deny", exactly
  // like `["-p","x"]`, because mayRunTurn's second path never consults BOOLEAN_SHORTS. Only the
  // recorder was blind, so only provenance was lost.
  it('records a turn clustered behind --continue (A28)', () => {
    expect(extractPromptRun(['-cp', 'fix it'])?.prompt).toBe('fix it');
    expect(extractPromptRun(['-cvp', 'fix it'])?.prompt).toBe('fix it');
    expect(extractPromptRun(['-cpHello'])?.prompt).toBe('Hello');
    // The gate already covered these; assert it so a future change cannot quietly narrow it.
    expect(mayRunTurn(['-cp', 'fix it'])).toBe(true);
  });

  it('does not guess a prompt out of a cluster it cannot resolve', () => {
    // `-m` takes a value, so `-mp x` is --model p with no prompt at all. Naming `x` as the
    // prompt would write a fiction into the delegation history.
    expect(extractPromptRun(['-mp', 'x'])).toBeUndefined();
  });

  it('the auth gate is wider than the recorder, on purpose', () => {
    // Ambiguous cluster: not recorded (we cannot name it) but gated (it might spend a turn).
    expect(mayRunTurn(['-mp', 'x'])).toBe(true);
    expect(mayRunTurn(['-vp', 'x'])).toBe(true);
    expect(mayRunTurn(['sessions', 'list'])).toBe(false);
    expect(mayRunTurn(['--version'])).toBe(false);
    expect(mayRunTurn(['-wq', 'name'])).toBe(false);
  });
  it('a dangling prompt flag with no value is not a turn', () => {
    // `grok sessions search -p` — the flag is the last token, so there is no prompt to run.
    expect(extractPromptRun(['sessions', 'search', '-p'])).toBeUndefined();
    expect(extractPromptRun(['-p'])).toBeUndefined();
  });

  // KNOWN LIMIT, deliberately left: `['sessions','search','-p','foo']` is read as a prompt run,
  // because `-p` is a GLOBAL grok flag and this parse cannot tell a global flag from a
  // subcommand's own argument that happens to be spelled `-p`. It errs toward recording, which
  // costs a spurious history row; the opposite error costs an unrecorded turn, which is the bug
  // this whole item exists to fix. -p/--single, --prompt-file and --prompt-json are the prompt flags
  // `grok --help` lists (1.0.13); `--print` is a hidden alias of --single, added for A62.
  it('errs toward recording when a subcommand argument is spelled like a prompt flag', () => {
    expect(extractPromptRun(['sessions', 'search', '-p', 'foo'])?.prompt).toBe('foo');
  });
  it('reports filesChanged for a prompt run, like delegate does', async () => {
    const seen: string[] = [];
    const r = await runGrokCli('subscription', ['-p', 'write a file', '--always-approve'], {
      spawn: async () => ({ stdout: 'done', stderr: '', code: 0 }),
      env: {},
      gitChangedFiles: async () => (seen.push('call'), seen.length === 1 ? [] : ['a2.txt']),
    } as never, { cwd: tmpdir() });
    expect(r.status).toBe('ok');
    expect(r.promptRun).toBe(true);
    expect(r.filesChanged).toEqual(['a2.txt']);
  });

  it('does not run git for a read-only subcommand', async () => {
    let git = 0;
    const r = await runGrokCli('subscription', ['sessions', 'list'], {
      spawn: async () => ({ stdout: 'x', stderr: '', code: 0 }),
      env: {},
      gitChangedFiles: async () => (git++, []),
    } as never, { cwd: tmpdir() });
    expect(git).toBe(0);
    expect(r.promptRun).toBeUndefined();
    expect(r.filesChanged).toBeUndefined();
  });

  // A84 (docs/releases/v0.2.59.md — found by the v0.2.58 pre-merge re-check, opened by the owner 2026-11-29). MEASURED that
  // day through the shipped v0.2.58 bundle (synthetic session, 404 loopback): after `--` every token is text — a search
  // query here — yet one that reads like a prompt flag made the run a prompt run. `sessions search -- "-p x"` came back
  // promptRun: true, ran git twice, and grok_cli wrote a completed delegation row for a search. `--` is placed by the
  // parse every rule in grok-cli.ts reads.
  it.each([
    [['sessions', 'search', '--', '-p x']],
    [['sessions', 'search', '--', '-p', 'x']],
    [['sessions', 'search', '--', '--prompt-file', 'x']],
    [['sessions', 'search', '--', '--single=x']],
    [['sessions', 'search', '-n', '5', '--', '-vp', 'x']],
    // Not only right after `--`: anywhere past it (the mutation check found every case above put it first, mutant A84b).
    [['sessions', 'search', '--', 'fix', '-p', 'x']],
  ])('a prompt flag after `--` is text, not a prompt run: %j (A84)', async (args) => {
    let git = 0;
    const r = await runGrokCli('subscription', args, {
      spawn: async () => ({ stdout: 'Total: 0', stderr: '', code: 0 }),
      env: {},
      gitChangedFiles: async () => (git++, []),
    } as never, { cwd: tmpdir() });
    expect(r.status).toBe('ok');
    expect(r.promptRun).toBeUndefined();
    expect(git).toBe(0);
    expect(promptGrokSends(args)).toBeUndefined();
  });

  // The last case: the parse lets `--model` take the `--`, so it places no separator and the `-p` after it still counts.
  // grok refuses that run at clap ("a value is required for '--model <MODEL>'", exit 2, no request — contract §16), so this
  // pins how a run grok refuses is recorded (as a prompt run, like the others grok refuses), not what grok does with it.
  it('a prompt flag before `--` is still a prompt run (A80), and so is one behind a `--` the parse gives a value flag (A84)', async () => {
    for (const args of [['-p', '--', 'Say ok.'], ['--single', 'Say', '--', 'ok.'], ['--model', '--', '-p', 'x']]) {
      const r = await runGrokCli('subscription', args, {
        spawn: async () => ({ stdout: 'ok', stderr: '', code: 0 }),
        env: {},
        gitChangedFiles: async () => [],
      } as never, { cwd: tmpdir() });
      expect(r.promptRun, JSON.stringify(args)).toBe(true);
    }
  });

  // The hook's gate stays wider than the recorder on purpose (prompt-flags.ts: "over-gating costs a signed-in user
  // nothing"), and does not place `--` at all. grok refused a run with a bare `--` right after a value flag for the flags
  // measured (`--model`/`-m`, `--cwd` — contract §16), but the gate does not lean on a snapshot of a CLI that updates itself:
  // a turn it let through ungated would spend quota with no check. A84 changes what is recorded, not what is gated.
  it('the auth gate still counts a prompt flag after `--` (A84 leaves the gate as it was)', () => {
    expect(mayRunTurn(['sessions', 'search', '--', '-p', 'x'])).toBe(true);
    expect(mayRunTurn(['--model', '--', '-p', 'x'])).toBe(true);
  });

  // A81 (MEASURED 2026-11-28 on grok 1.0.92, synthetic session, 404 loopback): `-vp x y` printed "grok 1.0.92
  // (b06756fd6256)" and exited 0 with no request — `-v` is the version, so the cluster's `-p` never runs a turn (contract
  // §16: help and version print and exit whatever stands beside them, 1.0.44). Read as a prompt run, it became a
  // completed delegation row with a prompt that was never sent.
  it.each([
    [['-vp', 'x', 'y']],
    [['-p', 'x', '--version']],
    [['--help', '-p', 'x']],
    // 1.0.92's prompt flag never takes a separated token that starts with "-", so the help or version flag after it is
    // still the help or the version: each of these printed and exited 0 with no request (measured the same day; 1.0.70
    // ended them "a value is required for '--single <PROMPT>'", exit 2).
    [['-p', '--help']],
    [['--single', '--version']],
    [['-p', '-h']],
    [['-p', '-v']],
    [['--single', '-V']],
    [['-cp', '--help']],
    [['-p', '--help', 'x']],
    // `--print` is --single's hidden alias and follows the same rule: the parse reads it through PROMPT_VALUE_FLAGS, not
    // as a value flag that would take `--help` as its value (#229 check of df804c9 — that reading survived every test)
    [['--print', '--help']],
  ])('a run that prints and exits is not a prompt run: %j (A81)', async (args) => {
    let git = 0;
    const r = await runGrokCli('subscription', args, {
      spawn: async () => ({ stdout: 'grok 1.0.92 (b06756fd6256)', stderr: '', code: 0 }),
      env: {},
      gitChangedFiles: async () => (git++, []),
    } as never, { cwd: tmpdir() });
    expect(r.status).toBe('ok');
    expect(r.promptRun).toBeUndefined();
    expect(git).toBe(0);
  });

  // A prompt flag right before `--` has no value of its own on 1.0.92, and the words after `--` are the prompt: `-p --
  // Say --output-format json` sent "Say --output-format json", `--single -- Say` "Say" and `--memory-flush -p -- x` "x",
  // each headless; `-p --` ended "grok: -p -: prompt is empty" (MEASURED 2026-11-28, synthetic session, 404 loopback).
  // The first build of this fix read the prompt flag on the arguments before `--` alone — a lone `-p` — and refused the
  // first one as a bare prompt (its bundle measured "blocked"); v0.2.54 ran all four as prompt runs.
  it.each([
    [['-p', '--', 'Say', '--output-format', 'json']],
    [['--single', '--', 'Say']],
    [['--memory-flush', '-p', '--', 'x']],
    [['-p', '--']],
  ])('a prompt flag right before `--` still makes a prompt run: %j', async (args) => {
    let spawned = false;
    const r = await runGrokCli('subscription', args, {
      spawn: async () => { spawned = true; return { stdout: 'ok', stderr: '', code: 0 }; },
      env: {},
      gitChangedFiles: async () => [],
    } as never, { cwd: tmpdir() });
    expect(r.message).toBeUndefined();
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
    expect(r.promptRun).toBe(true);
  });

  // A82 (MEASURED 2026-11-28 on grok 1.0.92, synthetic session, 404 loopback): a prompt flag that ends the arguments has
  // no value, and the words before it are the prompt — `Say -p`, `Say --single` and `Say --print` each sent "Say"
  // headless, `Say ok. -p` sent "Say ok.", `--memory-flush Say -p` sent "Say". grok_cli read the word as a bare prompt for
  // the interactive UI and refused the run (v0.2.54 and this branch's earlier builds alike); 1.0.70 ended those runs
  // "a value is required for '--single <PROMPT>'", so the refusal used to cost nothing. With no word, or after a
  // subcommand, it is still no prompt run: `-p` alone and `--memory-flush -p` ended "prompt is empty" (exit 1), `sessions
  // search -p` "unexpected argument '-p'" (exit 2) — refused, or spawned without a row, as before.
  it.each([
    [['Say', '-p']],
    [['Say', '--single']],
    [['Say', '--print']],
    [['Say', 'ok.', '-p']],
    [['--memory-flush', 'Say', '-p']],
  ])('a prompt flag that ends the arguments after a prompt word is a prompt run: %j (A82)', async (args) => {
    let spawned = false;
    const r = await runGrokCli('subscription', args, {
      spawn: async () => { spawned = true; return { stdout: 'ok', stderr: '', code: 0 }; },
      env: {},
      gitChangedFiles: async () => [],
    } as never, { cwd: tmpdir() });
    expect(r.message).toBeUndefined();
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
    expect(r.promptRun).toBe(true);
    // the auth hook gates it: it spends a turn
    expect(mayRunTurn(args)).toBe(true);
  });

  it('a prompt flag that ends the arguments with no prompt word is still no prompt run (A82)', async () => {
    const run = async (args: string[]) => {
      let spawned = false;
      const r = await runGrokCli('subscription', args, {
        spawn: async () => { spawned = true; return { stdout: '', stderr: '', code: 2 }; },
        env: {},
        gitChangedFiles: async () => [],
      } as never, { cwd: tmpdir() });
      return { ...r, spawned };
    };
    for (const args of [['-p'], ['--single'], ['--memory-flush', '-p']]) {
      const r = await run(args);
      expect(r.status, JSON.stringify(args)).toBe('blocked');
      expect(r.spawned, JSON.stringify(args)).toBe(false);
    }
    const sub = await run(['sessions', 'search', '-p']);
    expect(sub.spawned).toBe(true);
    expect(sub.promptRun).toBeUndefined();
    // a prompt flag after `--` is text: `-- Say -p` is the bare prompt "Say -p" for the interactive UI
    expect((await run(['--', 'Say', '-p'])).status).toBe('blocked');
    // and names no prompt of its own (the refusal above already keeps such a run from the recorder)
    expect(promptGrokSends(['--', 'Say', '-p'])).toBeUndefined();
    expect(promptGrokSends(['Say', '--', 'x', '-p'])).toBeUndefined();
    // behind a flag no table knows the first word may be that flag's value, so it stays refused (1.0.92 ended
    // `--brand-new Say -p` "unexpected argument", exit 2 — measured)
    expect((await run(['--brand-new', 'Say', '-p'])).status).toBe('blocked');
  });

  // `-c` is a switch, so `Say -cp` ends the arguments with a prompt flag too (1.0.92 continued the folder's last session:
  // "No session found" here — measured); the cluster's switches must not hide the `p`.
  it('reads a trailing cluster that ends in p as the prompt flag (A82)', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['Say', '-cp'], {
      spawn: async () => { spawned = true; return { stdout: '', stderr: '', code: 1 }; },
      env: {},
      gitChangedFiles: async () => [],
    } as never, { cwd: tmpdir() });
    expect(spawned).toBe(true);
    expect(r.promptRun).toBe(true);
  });
});

describe('runGrokCli cancelled confirmation (A9)', () => {
  // MEASURED 2026-09-06 through the shipped bundle, `grok memory clear --global` with no stdin:
  //   { status: "ok", exitCode: 0, stdoutTail: "...Are you sure? [y/N] Cancelled.\n" }, isError false.
  // A destructive command that deleted nothing, reported as success. The only evidence was a
  // string inside stdoutTail — and stdoutTail is the LAST 4000 characters, so a long confirmation
  // list pushes that evidence out of the response entirely.
  const CANCEL_STDOUT = [
    'The following will be deleted:',
    '  global MEMORY.md: C:/tmp/h/memory/MEMORY.md',
    '',
    'Are you sure? [y/N] Cancelled.',
    '',
  ].join('\n');

  it('flags a cancelled confirmation instead of calling it plain ok', async () => {
    const r = await runGrokCli('subscription', ['memory', 'clear', '--global'], deps({ code: 0, stdout: CANCEL_STDOUT }));
    expect(r.status).toBe('ok'); // the process really did exit 0 — that part was never wrong
    expect(r.exitCode).toBe(0);
    expect(r.cancelled).toBe(true);
    expect(r.message).toBeDefined();
  });

  // The whole point of a structured field: detection runs on the WHOLE stdout, before the cut.
  it('still flags it when the marker sits past the 4000-char tail', async () => {
    const filler = 'x'.repeat(6000);
    const r = await runGrokCli(
      'subscription',
      ['memory', 'clear', '--global'],
      deps({ code: 0, stdout: CANCEL_STDOUT + filler }),
    );
    expect(r.stdoutTruncated).toBe(true);
    expect(r.stdoutTail).not.toContain('Cancelled');
    expect(r.cancelled).toBe(true);
  });

  it('does not flag an ordinary successful run', async () => {
    const r = await runGrokCli('subscription', ['models'], deps({ code: 0, stdout: 'grok-4.5\ngrok-code\n' }));
    expect(r.cancelled).toBeUndefined();
  });

  // A prompt that was ANSWERED (or auto-confirmed with -y) is not a cancellation, and neither is
  // prose that merely contains the word — `sessions search cancelled` is a legitimate query.
  it('does not flag a confirmed prompt, nor the bare word in output', async () => {
    const confirmed = await runGrokCli(
      'subscription',
      ['memory', 'clear', '--global', '-y'],
      deps({ code: 0, stdout: 'Are you sure? [y/N] y\nCleared global MEMORY.md.\n' }),
    );
    expect(confirmed.cancelled).toBeUndefined();

    const prose = await runGrokCli(
      'subscription',
      ['sessions', 'search', 'cancelled'],
      deps({ code: 0, stdout: 'session 1: the user cancelled the deploy\n' }),
    );
    expect(prose.cancelled).toBeUndefined();
  });

  // A cancel is not a failure of the tool, so it must not be laundered into one either — a
  // non-zero exit stays an error and keeps its own reporting.
  it('leaves a genuine error alone', async () => {
    const r = await runGrokCli('subscription', ['sessions', 'delete', 'nope'], deps({ code: 1, stdout: '', stderr: 'no such session\n' }));
    expect(r.status).toBe('error');
    expect(r.cancelled).toBeUndefined();
  });
});

describe('unknown first positional is refused without spawning (A11)', () => {
  // MEASURED 2026-09-06 through the shipped bundle:
  //   grok_cli {"args":["sesions"]}          -> status timeout, 20s burned (60s by default),
  //                                             stderrTail = unreadable ANSI TUI frames
  //   grok_cli {"args":["sesions","list"]}   -> status error, exit 2, 793ms, a real message
  // grok's usage is `grok [OPTIONS] [PROMPT] [COMMAND]`, so a lone unknown token is taken as a
  // PROMPT and opens the interactive UI — the same mechanism `import` was already blocked for.

  it('refuses a one-word typo instead of burning the timeout', () => {
    expect(unknownGrokSubcommand(['sesions'])).toBe('sesions');
    expect(unknownGrokSubcommand(['sesssions'])).toBe('sesssions');
  });

  it('lets every subcommand grok 1.0.13 lists through', () => {
    for (const sub of [
      'agent', 'clone', 'completions', 'dashboard', 'doctor', 'du', 'export', 'help', 'inspect',
      'leader', 'login', 'logout', 'mcp', 'memory', 'models', 'plugin', 'sessions', 'setup',
      'trace', 'update', 'version', 'worktree', 'wrap',
    ]) {
      expect(unknownGrokSubcommand([sub])).toBeUndefined();
    }
  });

  it('accepts the aliases grok documents beside them', () => {
    expect(unknownGrokSubcommand(['disk-usage'])).toBeUndefined(); // du
    expect(unknownGrokSubcommand(['v'])).toBeUndefined();          // version
  });

  // A30, MEASURED 2026-09-22 on grok 1.0.30 (`grok usage --help`, and through the shipped bundle):
  //   grok_cli {"args":["usage","<id>"]} -> status blocked, "이 래퍼가 아는 1.0 서브커맨드가 아닙니다"
  // `grok usage <SESSION_ID> [TURN]` prints persisted tokens AND cost per session and per turn —
  // the only CLI surface that carries them — and the wrapper already stores that session id on
  // every delegation row (history.ts `sessionId`). Refusing it kept the two halves apart.
  // It spends nothing: it reads ~/.grok, makes no model call.
  it('lets `usage` through — the read-only token/cost readout (A30)', () => {
    expect(unknownGrokSubcommand(['usage'])).toBeUndefined();
    expect(unknownGrokSubcommand(['usage', '01a0c902-d997-7933-9e02-beccf9f12cff'])).toBeUndefined();
  });

  it('only judges the FIRST positional — the rest belong to the subcommand', () => {
    expect(unknownGrokSubcommand(['sessions', 'search', 'sesions'])).toBeUndefined();
    expect(unknownGrokSubcommand(['memory', 'clear', '--global'])).toBeUndefined();
  });

  it('does not fire when there is no positional at all', () => {
    expect(unknownGrokSubcommand([])).toBeUndefined();
    expect(unknownGrokSubcommand(['--help'])).toBeUndefined();
    expect(unknownGrokSubcommand(['--version'])).toBeUndefined();
  });

  it('does not fire on a prompt run — the prompt is a flag value, not a subcommand', () => {
    expect(unknownGrokSubcommand(['-p', 'sesions'])).toBeUndefined();
    expect(unknownGrokSubcommand(['-p', 'refactor the parser'])).toBeUndefined();
    expect(unknownGrokSubcommand(['--single', 'anything at all'])).toBeUndefined();
  });

  // Staleness runs the OPPOSITE way from the denylist: that one over-blocks when it goes stale, this one would refuse
  // a subcommand grok added after the snapshot. A52 stood down behind an unrecognised flag when a subcommand grok knows
  // followed. A83 (MEASURED 2026-11-28 on 1.0.92): that no longer settles it — 1.0.92 reads the words after a PROMPT
  // word, subcommand names included, as more prompt (`fix the bug sessions list` and `--new-session-id <uuid> Say
  // sessions` each sent the whole sentence), so whether the flag takes a value decides which word is the prompt. The
  // reviews then found hole after hole in modelling both readings (a second unknown flag, a switch inside a cluster
  // ahead of a value letter, nothing left before `--`). So the rule no longer guesses: a flag no table knows before the
  // first word refuses the run, until the flag is classified. On 1.0.92 no such flag exists (contract §16).
  it('refuses a run with a flag no table knows before its first word (A52, A83)', () => {
    expect(unknownGrokSubcommand(['--brand-new-flag', 'sessions'])).toBe('sessions');
    expect(unknownGrokSubcommand(['--brand-new-flag', 'help', 'sessions'])).toBe('help');
    expect(unknownGrokSubcommand(['--brand-new-flag', 'sessions', 'list'])).toBe('sessions');
    expect(unknownGrokSubcommand(['--brand-new-flag', 'x', 'sessions'])).toBe('x');
    expect(unknownGrokSubcommand(['--brand-new-flag', 'itsvalue'])).toBe('itsvalue');
    // the reviews' shapes: two unknown flags, a switch letter ahead of a value letter, nothing before `--`
    expect(unknownGrokSubcommand(['--zz1', 'sessions', '--zz2', 'models', 'Say'])).toBe('sessions');
    expect(unknownGrokSubcommand(['-Qm', 'sessions', 'list'])).toBe('sessions');
    expect(unknownGrokSubcommand(['-cQm', 'sessions', 'list'])).toBe('sessions');
    expect(unknownGrokSubcommand(['-Qp', 'sessions', 'list'])).toBe('sessions');
    expect(unknownGrokSubcommand(['--zz', 'sessions', '--', 'list'])).toBe('sessions');
    expect(unknownGrokSubcommand(['--zz', '--always-approve', 'sessions', 'list'])).toBe('sessions');
    // a flag after the first word cannot move it: grok's first word is fixed
    expect(unknownGrokSubcommand(['sessions', '--zz', 'list'])).toBeUndefined();
    expect(unknownGrokSubcommand(['x', '--zz', 'sessions'])).toBe('x');
    // `=` makes a token self-contained: no unknown flag, so the plain rules apply
    expect(unknownGrokSubcommand(['-Q=1', 'sessions', 'list'])).toBeUndefined();
  });

  // A83 through runGrokCli: each shape was MEASURED 2026-11-28 on 1.0.92 (synthetic session, 404 loopback) — the
  // interactive UI sent "Say sessions" — and the v0.2.54 bundle and this branch's first build spawned it with no
  // history row and no auth gate.
  it.each([
    [['--new-session-id', '00000000-0000-4000-8000-000000000000', 'Say', 'sessions']],
    [['-H', 'X-A: b', 'Say', 'sessions']],
    [['--plan', 'Say', 'sessions']],
    [['--workspace', '/abs/elsewhere', 'Say', 'sessions']],
  ])('refuses %j, whose first word is a prompt on 1.0.92 (A83)', async (args) => {
    let spawned = false;
    const r = await runGrokCli('subscription', args, {
      spawn: async () => { spawned = true; return { stdout: '', stderr: '', code: 0 }; },
      env: {},
    } as never, { cwd: tmpdir() });
    expect(r.status).toBe('blocked');
    expect(spawned).toBe(false);
    expect(unknownGrokSubcommand(args)).toBe('Say');
  });

  // `-f` is a switch on 1.0.92, so `-fp Say` is `-f -p Say`, a headless prompt run: the recorder must see it
  // (A28's lesson for `-cp`), and the bare-prompt rule must not refuse it (it did, while `-f` was unknown).
  it('reads -fp as a prompt run behind a switch (1.0.92, A83)', async () => {
    expect(extractPromptRun(['-fp', 'Say'])?.prompt).toBe('Say');
    const r = await runGrokCli('subscription', ['-fp', 'Say'], {
      spawn: async () => ({ stdout: 'ok', stderr: '', code: 0 }),
      env: {},
      gitChangedFiles: async () => [],
    } as never, { cwd: tmpdir() });
    expect(r.status).toBe('ok');
    expect(r.promptRun).toBe(true);
  });

  it('blocks without spawning, and names the token', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['sesions'], {
      spawn: async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; },
      env: {},
    });
    expect(spawned).toBe(false);
    expect(r.status).toBe('blocked');
    expect(r.message).toContain('sesions');
  });

  it('still spawns a legitimate subcommand', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['sessions', 'list'], {
      spawn: async () => { spawned = true; return { code: 0, stdout: 'ok', stderr: '', timedOut: false }; },
      env: {},
    });
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
  });

  // The denylist still wins where both apply, so the message keeps naming the real reason.
  it('a denylisted subcommand keeps its own message', async () => {
    const r = await runGrokCli('subscription', ['dashboard'], {
      spawn: async () => ({ code: 0, stdout: '', stderr: '', timedOut: false }),
      env: {},
    });
    expect(r.status).toBe('blocked');
    expect(r.message).toContain('헤드리스');
  });
});

// A52 (MEASURED 2026-10-09 through the SHIPPED v0.2.41 bundle; grok 1.0.44, a synthetic session, a
// loopback that answered every request 401, a 15 s cap): behind `--always-approve`, `--worktree feat2`,
// `-wfeat3`, `-w worktree`, `-r <id>`, `-c`, `--continue`, `--debug` and `--`, grok opened its
// interactive UI and sent the bare word to the model (requests marked `x-grok-client-mode:
// interactive`, the word in the body) — no promptRun, no history row, and the -w shapes left a grok
// worktree registered in the repo. Not every row below got that far: the first `-w feat` in the fresh
// home sent nothing before the cap, `-r worktree create` names no session and sent nothing, and the
// `-w sessions list`, `-- sessions` and `-w --` rows were not run — they follow the same parse. Two
// things let them through: a flag grok's help lists but VALUE_FLAGS does not (a boolean, or -r/-w
// whose value is optional) made the parse "uncertain", and the rule then stood down; and `--` ends
// grok's options, so the first token after it is the prompt. grok 1.0.50 prints the same top-level --help (2026-10-12).
describe('a bare prompt behind flags grok documents is refused without spawning (A52)', () => {
  it.each([
    [['-w', 'feat', 'fix the bug'], 'fix the bug'],
    [['--worktree', 'feat2', 'fix the bug'], 'fix the bug'],
    [['-wfeat3', 'fix the bug'], 'fix the bug'],
    [['--always-approve', 'fix the bug'], 'fix the bug'],
    [['-c', 'fix the bug'], 'fix the bug'],
    [['--continue', 'fix the bug'], 'fix the bug'],
    [['--debug', 'fix the bug'], 'fix the bug'],
    [['-r', '01a11e5b-5aae-7520-b9e3-f71307f97f70', 'fix the bug'], 'fix the bug'],
    // -w/-r take the next bare token as their value even when it names a subcommand (contract §15):
    [['-w', 'worktree', 'create'], 'create'],
    [['-r', 'worktree', 'create'], 'create'],
    [['-w', 'sessions', 'list'], 'list'],
    [['--', 'fix the bug'], 'fix the bug'],
    [['--', 'sessions'], 'sessions'],
    [['-w', '--', 'fix the bug'], 'fix the bug'], // -w takes no value that starts with "-"
  ])('refuses %j, naming %j', (args, word) => {
    expect(unknownGrokSubcommand(args)).toBe(word);
  });

  it('lets the shapes that are not a bare prompt through', () => {
    expect(unknownGrokSubcommand(['-w', 'feat', '-p', 'say ok'])).toBeUndefined(); // a -p prompt run
    expect(unknownGrokSubcommand(['worktree', 'create'])).toBeUndefined();
    expect(unknownGrokSubcommand(['--worktree=feat', 'worktree', 'list'])).toBeUndefined();
    expect(unknownGrokSubcommand(['-wfeat', 'worktree', 'list'])).toBeUndefined(); // the value rides inline
    expect(unknownGrokSubcommand(['-w=feat', 'worktree', 'list'])).toBeUndefined(); // …or after `=`
    expect(unknownGrokSubcommand(['-c'])).toBeUndefined(); // no positional at all
    expect(unknownGrokSubcommand(['-w'])).toBeUndefined();
    expect(unknownGrokSubcommand(['-cv'])).toBeUndefined(); // a cluster of booleans
    expect(unknownGrokSubcommand(['sessions', '--', 'x'])).toBeUndefined(); // `--` after the subcommand
  });

  // Grok's falsification pass (2026-10-09) argued that a value flag right before `--` leaves the next word as grok's
  // PROMPT while this parser takes `--` as the value and sees a subcommand. MEASURED on grok 1.0.44 the same day:
  // `--model -- sessions`, `-m -- sessions` and `--cwd -- sessions` all end at clap with "a value is required for
  // '--model <MODEL>' but none was supplied" (`'--cwd <CWD>'` for --cwd; exit 2) and no request — grok neither takes
  // `--` as the value nor runs a turn. Letting it spawn shows the user grok's own error; nothing reaches the model.
  it('lets a value flag swallow `--` — grok rejects that shape itself, before any turn', () => {
    expect(unknownGrokSubcommand(['--model', '--', 'sessions'])).toBeUndefined();
    expect(unknownGrokSubcommand(['-m', '--', 'sessions'])).toBeUndefined();
  });

  it('refuses without spawning and says why the word is a prompt', async () => {
    let spawned = false;
    const spawn = async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; };
    const worktree = await runGrokCli('subscription', ['-w', 'feat', 'fix the bug'], { spawn, env: {} });
    expect(spawned).toBe(false);
    expect(worktree.status).toBe('blocked');
    expect(worktree.message).toContain('fix the bug');
    expect(worktree.message).toContain('`-w`');
    expect(worktree.message).toContain('feat');
    const unknownFlag = await runGrokCli('subscription', ['--brand-new-flag', 'fix the bug'], { spawn, env: {} });
    expect(unknownFlag.status).toBe('blocked');
    expect(unknownFlag.message).toContain('--brand-new-flag');
    const separator = await runGrokCli('subscription', ['--', 'fix the bug'], { spawn, env: {} });
    expect(separator.status).toBe('blocked');
    expect(separator.message).toContain('`--`');
    // A flag grok's help lists is not "unknown" — the boolean table is what keeps it out of that clause.
    const documented = await runGrokCli('subscription', ['--always-approve', '-c', 'fix the bug'], { spawn, env: {} });
    expect(documented.status).toBe('blocked');
    expect(documented.message).not.toContain('모르는 플래그');
    expect(spawned).toBe(false);
  });

  it('still spawns a -p run in a worktree', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['-w', 'feat', '-p', 'say ok'], {
      spawn: async () => { spawned = true; return { code: 0, stdout: 'ok', stderr: '', timedOut: false }; },
      env: {},
    });
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
  });

  // The tables are kept by hand, and probe:contract compares flag NAMES: a flag that starts taking a
  // value shows up only as a changed page (help-bodies.mjs), which does not say which flag or what it
  // now takes. What can be held mechanically: every long flag the
  // committed snapshot saw in `grok --help` sits in exactly one table — refresh the snapshot with a
  // grok that adds a flag, and this fails until someone reads its help line and picks the table.
  it('places every long flag of the probe:contract snapshot in exactly one table', () => {
    const snapshot = JSON.parse(readFileSync(new URL('../scripts/contract-snapshot.json', import.meta.url), 'utf8')) as { flags: string[] };
    expect(snapshot.flags.length).toBeGreaterThan(30);
    const misplaced = snapshot.flags
      .map((flag) => ({ flag, tables: grokFlagTables(flag) }))
      .filter(({ tables }) => tables.length !== 1);
    expect(misplaced).toEqual([]);
  });

  // A119: `--help` leaves hidden flags out, so the hold above never saw them. `completions bash` lists them, shorts included.
  it('places every root flag `completions bash` lists in exactly one table, hidden ones included', () => {
    const { completionsFlags = [] } = JSON.parse(readFileSync(new URL('../scripts/contract-snapshot.json', import.meta.url), 'utf8')) as { completionsFlags?: string[] };
    expect(completionsFlags).toEqual(expect.arrayContaining(['--api-key', '--cloud', '-b', '--model']));
    expect(completionsFlags.filter((flag) => grokFlagTables(flag).length !== 1)).toEqual([]);
  });
  // A113: and hidden NESTED commands. Each one under a parent that runs here was looked at: an alias or a sibling of a listed
  // command, or refused. A new name fails this until someone decides (NESTED_BLOCKED in grok-cli.ts).
  it('knows every hidden nested subcommand under a parent that is not refused as a whole', () => {
    const { nested, completionsNested = {} } = JSON.parse(readFileSync(new URL('../scripts/contract-snapshot.json', import.meta.url), 'utf8')) as {
      nested: Record<string, string[]>; completionsNested?: Record<string, string[]>;
    };
    const hidden = Object.entries(completionsNested)
      .filter(([parent]) => !isBlockedGrokCommand(parent.split(' ')))
      .flatMap(([parent, children]) => children.filter((c) => !(nested[parent] ?? []).includes(c)).map((c) => `${parent} ${c}`));
    expect(hidden).toContain('memory serve');
    expect(hidden.filter((path) => !isBlockedGrokCommand(path.split(' '))).sort()).toEqual([
      // aliases of `plugin uninstall` and `worktree list`
      'plugin remove', 'plugin rm', 'worktree ls',
      // two levels down, listed by their parent's own page: files and settings, no server and no sign-in
      'plugin marketplace add', 'plugin marketplace list', 'plugin marketplace remove', 'plugin marketplace update',
      'worktree db path', 'worktree db rebuild', 'worktree db stats',
      'worktree redirect add', 'worktree redirect del', 'worktree redirect fixup', 'worktree redirect list', 'worktree redirect unmount',
    ].sort());
  });

  // The same hold on subcommands (A79). One in neither set is refused only by the prompt rule, and that rule
  // stands down for a prompt-flag run (and, until A83, behind a flag no table knows) — so grok 1.0.70's `worker` spawned.
  // This reads completionsSubcommands, the snapshot's `completions bash` list, which --help's `subcommands`
  // does NOT include: it holds the HIDDEN names too (`cursor-worker`, `workspace`) — exactly the ones that
  // slipped by. (KNOWN_SUBCOMMANDS covers `login`/`logout`/the `disk-usage`/`v` aliases; `import` is not a
  // real grok subcommand so it is not in this list.) Refresh the snapshot with a grok that adds a subcommand
  // and this fails until someone picks its set (the comment above KNOWN_SUBCOMMANDS says how).
  it('places every top-level subcommand of the probe:contract snapshot (hidden included) in KNOWN_SUBCOMMANDS or NON_HEADLESS', () => {
    const snapshot = JSON.parse(readFileSync(new URL('../scripts/contract-snapshot.json', import.meta.url), 'utf8')) as { subcommands: string[]; completionsSubcommands?: string[] };
    const names = snapshot.completionsSubcommands ?? snapshot.subcommands;
    expect(names.length).toBeGreaterThan(20);
    // the hidden ones --help omits must be present, or this test is only re-checking what `subcommands` had
    expect(names).toContain('cursor-worker');
    expect(names).toContain('workspace');
    expect(names.filter((name) => grokSubcommandSets(name).length === 0)).toEqual([]);
  });
  // workspace, the OTHER hidden account-acting subcommand the review surfaced (A79): "Expose this workspace to
  // the Computer Hub (via the leader)", measured present and hidden on 1.0.50/1.0.52/1.0.70.
  it('blocks workspace, the hidden Computer-Hub subcommand (A79)', () => {
    expect(isBlockedGrokCommand(['workspace', 'start'])).toBe(true);
    expect(isBlockedGrokCommand(['-p', 'hi', 'workspace', 'start', '--leader'])).toBe(true);
    expect(isBlockedGrokCommand(['--minimal', 'workspace', 'start'])).toBe(true);
  });
});

// docs/09 §4 F "프롬프트 없는 대화형 실행" (decided 2026-11-04 — the owner had the residual judgments done as recommended).
// MEASURED 2026-11-04 on grok 1.0.70 through the shipped v0.2.51 bundle — synthetic session in a throwaway home, both grok
// API URLs on a loopback that answered every request 404, `timeout_ms: 15000`, `cwd` a throwaway repo: `["-w","probewt"]`,
// `["--always-approve"]` and `["--"]` opened the interactive UI (their GETs marked `x-grok-client-mode: interactive`, one
// with no such header), sent no POST and hung to the cap, and `-w` left a grok worktree registered in the repo
// (`git worktree list` 1 -> 2). `["-c"]`
// ended at once ("No session found for current directory"). Each row below is one of those arguments as sent, or the same
// parse with another flag. The hook still lets them through logged out (they spend no turn by mayRunTurn); this refusal
// is the tool's, before any spawn. (`--memory-flush` runs headless instead — its own block below.)
describe('a run with no subcommand and no prompt is refused without spawning (docs/09 §4 F)', () => {
  const noSpawn = async () => { throw new Error('must not spawn'); };
  it.each([
    [['-w', 'probewt']],
    [['--worktree', 'probewt']],
    [['-w']],
    [['-wp']], // a worktree called "p": `-w` takes the inline rest — no prompt, though mayRunTurn sees a `p`
    [['--always-approve']],
    [['--']],
    [['-c']],
    [['--continue']],
    [['-r', '01a11e5b-5aae-7520-b9e3-f71307f97f70']],
    [['--model', 'grok-4.7']],
    [['-mp']], // `--model p` — no prompt either, though mayRunTurn sees a `p`
    // The wrapper reads `--` as `-m`'s value and finds no positional; grok itself rejects this shape at clap (exit 2,
    // contract §16) — refused here either way.
    [['-m', '--']],
    [['--debug']],
    [['--debug-file', 'grok-debug.log']],
    [['--brand-new-flag']],
    // grok 1.0.92's `--system-prompt-file <PATH>` (MEASURED 2026-11-28, synthetic session, 404 loopback): alone it opened
    // the interactive UI with nothing to send — 17 GETs marked interactive, no POST, hung to the 20 s cap. Its value is a
    // path, not a positional, so this is the same promptless run as `-w probewt`.
    [['--system-prompt-file', 'sys.txt']],
    [['--system-prompt-file=sys.txt']],
  ])('refuses %j', async (args) => {
    const r = await runGrokCli('subscription', args, { spawn: noSpawn, env: {} });
    expect(r.status).toBe('blocked');
    expect(r.exitCode).toBeNull();
    expect(r.promptRun).toBeUndefined();
    expect(r.message).toContain('서브커맨드');
    expect(r.message).toContain('grok_build_delegate');
    expect(r.message).toContain('worktree create');
  });

  it.each([
    [['--version']],
    [['-V']],
    [['-v']],
    [['--help']],
    [['-h']],
    [['--always-approve', '--version']], // grok prints the version and exits, whatever sits beside it
    [['models']],
    [['sessions', 'list']],
    [['--debug', 'models']],
    // `--brand-new-flag models` used to be here (A52 stood down before a known subcommand); since A83 a flag no table
    // knows before the first word is refused — see "refuses a run with a flag no table knows before its first word".
    [['worktree', 'create']],
    [['-p', 'say ok']],
    [['--single=say ok']],
    [['-cp', 'say ok']],
    [['--prompt-file', 'prompt.txt']],
    [['-w', 'feat', '-p', 'say ok']],
  ])('lets %j through to grok', async (args) => {
    let spawned = false;
    const r = await runGrokCli('subscription', args, {
      spawn: async () => { spawned = true; return { code: 0, stdout: 'ok', stderr: '', timedOut: false }; },
      env: {},
    });
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
  });

  // The bare-prompt rule needs a positional and this one needs none, so they never meet. The denylist and this rule do:
  // the denylist's own scan takes `-w`'s value for a positional, so `-w dashboard` (grok: a worktree named "dashboard",
  // no prompt) trips both — and the denylist, which runs first, names the word.
  it('leaves a run the denylist also catches to the denylist, which runs first', async () => {
    const both = await runGrokCli('subscription', ['-w', 'dashboard'], { spawn: noSpawn, env: {} });
    expect(both.status).toBe('blocked');
    expect(both.message).toContain('`grok dashboard`');
    expect(both.message).not.toContain('worktree create');
  });
});

// docs/10 A63 — `--memory-flush`, a hidden switch (contract §16). On grok 1.0.44 `["--experimental-memory","-c",
// "--memory-flush"]` sent the earlier session's prompt to the model in a non-interactive request (exit 0, no gate, no
// history row). MEASURED 2026-11-04 on 1.0.70 through the shipped v0.2.51 bundle: that shape and `["-c","--memory-flush"]`
// ended "memory flush skipped: Memory is turned off for this session." (exit 1, no POST) in the three setups tried; in the
// one run with the harness above, which records each request's mode, 8 of 9 were marked `x-grok-client-mode: headless`
// and one unmarked — not the interactive UI. Beside a subcommand 1.0.70 ran only the subcommand (`["--memory-flush","sessions","list"]`: the list, exit 0, no POST);
// no other version was measured that way, so a run carrying it is refused before any spawn unless a prompt flag makes it
// a prompt run (gated and recorded).
describe('a --memory-flush run without a prompt flag is refused without spawning (A63)', () => {
  const noSpawn = async () => { throw new Error('must not spawn'); };
  it.each([
    [['--experimental-memory', '-c', '--memory-flush']],
    [['-c', '--memory-flush']],
    [['--memory-flush']],
    [['--memory-flush=1']], // grok rejects a value on a switch; refused here either way
    [['--memory-flush', 'sessions', 'list']],
    [['--experimental-memory', '-c', '--memory-flush', 'version']],
    [['--model', 'grok-4.7', '--memory-flush', 'models']],
  ])('refuses %j', async (args) => {
    const r = await runGrokCli('subscription', args, { spawn: noSpawn, env: {} });
    expect(r.status).toBe('blocked');
    expect(r.exitCode).toBeNull();
    expect(r.message).toContain('`--memory-flush`');
    expect(r.message).not.toContain('대화형 UI');
  });

  it.each([
    [['-p', 'say ok', '--memory-flush']], // a prompt run: the hook gates it and the recorder records it
    [['--help', '--memory-flush']],
    [['--memory-flush', '--version']],
    [['sessions', 'search', '--', '--memory-flush']], // after `--` it is search text, not the switch
  ])('lets %j through to grok', async (args) => {
    let spawned = false;
    const r = await runGrokCli('subscription', args, {
      spawn: async () => { spawned = true; return { code: 0, stdout: 'ok', stderr: '', timedOut: false }; },
      env: {},
    });
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
  });
});

// The pre-merge review of A52 (2026-10-09), each finding re-measured before it was acted on: grok 1.0.44 in a
// throwaway home, a synthetic session, a loopback answering 401.
describe('the A52 parser after its pre-merge review', () => {
  // A regression the first version introduced. It recorded `--name=value` with an unknown name as an
  // unknown flag, so a subcommand anywhere to the right made it stand down — but an inline value can
  // never take the next token. MEASURED: ["--client-identifier=foo","mike twelve","dashboard"] spawned
  // and the dashboard sent "mike twelve" to the model; ["--storage-mode=local","x","leader","list"]
  // spawned `leader list`. main (v0.2.41) refused both.
  it('reads `--name=value` as self-contained even when it does not know the name', () => {
    expect(unknownGrokSubcommand(['--client-identifier=foo', 'mike twelve', 'dashboard'])).toBe('mike twelve');
    expect(unknownGrokSubcommand(['--brand-new=foo', 'fix the bug', 'sessions', 'list'])).toBe('fix the bug');
    expect(unknownGrokSubcommand(['--storage-mode=local', 'x', 'leader', 'list'])).toBe('x');
  });

  it('refuses the `--name=value` shapes before spawning', async () => {
    let spawned = false;
    const spawn = async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; };
    for (const args of [['--client-identifier=foo', 'mike twelve', 'dashboard'], ['--storage-mode=local', 'x', 'leader', 'list']]) {
      const r = await runGrokCli('subscription', args, { spawn, env: {} });
      expect(r.status, JSON.stringify(args)).toBe('blocked');
    }
    expect(spawned).toBe(false);
  });

  // grok reads no subcommand after `--`, so a subcommand name there could not make A52's rule stand down (since A83
  // a flag no table knows before the first word refuses the run in any case).
  // Found by the code review: ["--compaction-mode","summary","--","sessions"] spawned.
  it('counts only the words before `--` when an unknown flag leaves the slot uncertain', () => {
    expect(unknownGrokSubcommand(['--brand-new', 'val', '--', 'sessions'])).toBe('val');
    expect(unknownGrokSubcommand(['--compaction-mode', 'summary', '--', 'sessions'])).toBe('sessions');
    // A83: on 1.0.92 a switch would leave `val` the prompt and `sessions list` with it, so this one is refused too.
    expect(unknownGrokSubcommand(['--brand-new', 'val', 'sessions', 'list'])).toBe('val');
  });

  // MEASURED: a prompt flag beside a positional PROMPT is a clap error — "the argument '--single <PROMPT>'
  // cannot be used with '[PROMPT]'" (exit 2, no request), also for --prompt-file, --prompt-json and a
  // PROMPT written first. So a run that carries one is a headless prompt run, gated by the hook and
  // recorded, and the rule leaves it alone — the first version refused such runs behind a value flag
  // it did not know, which v0.2.41 ran.
  it('leaves a run that carries a prompt flag to the hook and the recorder', () => {
    expect(unknownGrokSubcommand(['--compaction-mode', 'summary', '-p', 'say ok'])).toBeUndefined();
    expect(unknownGrokSubcommand(['--brand-new', 'val', '-p', 'say ok'])).toBeUndefined();
    expect(unknownGrokSubcommand(['fix', '-p', 'say ok'])).toBeUndefined();
    expect(unknownGrokSubcommand(['-w', '-p', 'say ok'])).toBeUndefined();
    expect(unknownGrokSubcommand(['--single=say ok', 'fix'])).toBeUndefined();
    // after `--` a token that looks like a prompt flag is the PROMPT itself
    expect(unknownGrokSubcommand(['--', '-p x'])).toBe('-p x');
  });

  // MEASURED: `--help sesions`, `sesions --help`, `-h x`, `--version x`, `-v x` and `-V x` each printed
  // help or the version and exited 0 with no request.
  it('lets help and version through, whatever word sits beside them', () => {
    for (const args of [['--help', 'sesions'], ['sesions', '--help'], ['-h', 'x'], ['--version', 'x'], ['-v', 'x'], ['-V', 'x'], ['-cv', 'x'], ['-w', '--help', 'fix']]) {
      expect(unknownGrokSubcommand(args), JSON.stringify(args)).toBeUndefined();
    }
  });

  // MEASURED: clap gives a lone "-" to -w/-r as their value — ["-w","-","sessions","list"] and
  // ["-r","-","sessions","list"] ran `sessions list`.
  it('lets -w and -r take a lone "-" as their value', () => {
    expect(unknownGrokSubcommand(['-w', '-', 'sessions', 'list'])).toBeUndefined();
    expect(unknownGrokSubcommand(['-r', '-', 'sessions', 'list'])).toBeUndefined();
    expect(unknownGrokSubcommand(['-w', '-', 'fix'])).toBe('fix');
    expect(unknownGrokSubcommand(['-'])).toBe('-');
  });

  // Flags grok 1.0.44 accepts but --help does not list, classified by clap itself: a value flag failed
  // `F --version` with "a value is required" and passed `F=x --version`; a switch did the reverse
  // ("unexpected value"). --print is an alias of --single — a prompt flag, not a table entry (A62).
  // 1.0.70 (2026-10-28, the same two probes over 8,128 candidates): five more value flags and three switches;
  // `--allowed-tools` is a compat alias of `--allow` its help now names, so it sits beside `--allowedTools`.
  it.each([
    ...['--append-system-prompt', '--load', '--client-identifier', '--storage-mode', '--installer', '--compaction-mode',
      '--compaction-detail', '--hunk-tracker-mode', '--background-wait-timeout',
      '--background-shell-timeout', '--conversation-history-file', '--harness', '--header', '--mode'].map((f) => [f, ['HIDDEN_VALUE_FLAGS']]),
    ...['--yolo', '--dangerously-skip-permissions', '--trust', '--trust-folder', '--memory-flush', '--no-wait-for-background',
      '--fs-read', '--fs-write', '--terminal', '--todo-gate', '--log-sampling', '--force-login', '--no-ask-user',
      '--experimental-memory', '--no-memory', '--leader', '--no-leader', '-V',
      '--endless-retries', '--exclude-workspace-context', '--retry-all-inference-errors'].map((f) => [f, ['BOOLEAN_FLAGS']]),
    ['--allowed-tools', ['VALUE_FLAGS']],
    ['--print', []],
    // 1.0.92, the first scan (2026-11-28, the same two probes over the 332 `--name` candidates its binary spells and over
    // every letter): seven long flags and two shorts no table knew, every one new (1.0.70: "unexpected argument").
    // `--new-session-id`, `--workspace` and `--worktree-base` name --session-id, --cwd and --worktree-ref in their
    // errors, `-H` is --header's short, `--single-turn` names --no-wait-for-background, and `-fx` fails on `-x` (a
    // switch). Unknown, they made the prompt rule stand down before `Say sessions`, which 1.0.92 sends (A83).
    ...['--new-session-id', '--workspace', '--worktree-base', '-H'].map((f) => [f, ['HIDDEN_VALUE_FLAGS']]),
    ...['--auto-review', '--force', '--plan', '--single-turn', '-f'].map((f) => [f, ['BOOLEAN_FLAGS']]),
    // The #229 re-check found six more switches, all new in 1.0.92, that a `--name` scan cannot see: the binary keeps a
    // flag's aliases right after its name with no separator ("disable-indexing" + "warm-request-context" + …), and
    // `grok completions bash` lists canonical names only. Their `=x` errors name `--disable-indexing` (three),
    // `--no-auto-update` and `--include-partial-messages`.
    ...['--disable-indexing', '--warm-request-context', '--skip-worktree-setup', '--show-thinking', '--disable-auto-update',
      '--stream-partial-output'].map((f) => [f, ['BOOLEAN_FLAGS']]),
    // A119: ten that `completions bash` lists on 1.0.116 and no table knew (2026-12-23, the same two probes).
    ...['--exclude-tools', '--api-key', '--auth-token', '--image', '--plugin-dir', '--min-version', '--statsig-overrides']
      .map((f) => [f, ['HIDDEN_VALUE_FLAGS']]),
    ...['--cloud', '--background', '-b'].map((f) => [f, ['BOOLEAN_FLAGS']]),
  ] as [string, string[]][])('classifies the hidden flag %s', (flag, tables) => {
    expect(grokFlagTables(flag)).toEqual(tables);
  });

  it('parses through the hidden flags it knows', () => {
    // MEASURED on v0.2.41: this sent "delta four" to the model (the hidden value flag took the subcommand name)
    expect(unknownGrokSubcommand(['--append-system-prompt', 'disk-usage', 'delta four'])).toBe('delta four');
    expect(unknownGrokSubcommand(['--yolo', 'india nine'])).toBe('india nine');
    expect(unknownGrokSubcommand(['--load', 'some-id', 'sessions', 'list'])).toBeUndefined();
  });

  // Before 1.0.70's flags were classified these names were unknown, so the parse was uncertain and the rule
  // either stood down (a known subcommand among the positionals) or named the first positional. Classified now,
  // the value flags consume their value and the next bare word is the prompt; the switch consumes nothing, so the
  // word right after it is the prompt; a value flag whose value is followed by a known subcommand is that
  // subcommand (undefined).
  it('parses through the flags 1.0.70 added', () => {
    expect(unknownGrokSubcommand(['--add-dir', 'sessions', 'delta four'])).toBe('delta four'); // value flag eats `sessions`
    expect(unknownGrokSubcommand(['--harness', 'sessions', 'delta four'])).toBe('delta four'); // value flag eats `sessions`
    expect(unknownGrokSubcommand(['--mode', 'ask', 'india nine'])).toBe('india nine'); // value flag eats `ask` (not a subcommand)
    expect(unknownGrokSubcommand(['--exclude-workspace-context', 'india nine', 'sessions'])).toBe('india nine'); // switch: next word is the prompt
    expect(unknownGrokSubcommand(['--header', 'X-A: b', 'sessions', 'list'])).toBeUndefined(); // value eaten, then the `sessions` subcommand
  });

  // Inputs the first version's tests did not hold (the code review's surviving mutants). The -w/-r rows
  // (round 2 item 3) kill the mutant that lets an optional-value flag take a token starting with "-":
  // grok does not, so -m stays -m and `list` is the prompt.
  it.each([
    [['-mgrok-4', 'fix the bug'], 'fix the bug'],
    [['--model=grok-4', 'fix the bug'], 'fix the bug'],
    [['-mw', 'fix the bug'], 'fix the bug'], // -m takes "w" inline
    [['-cc', 'fix'], 'fix'],
    [['-cw', 'feat', 'fix'], 'fix'],
    [['--model', 'sessions', 'list'], 'list'],
    [['-w', '-m', 'sessions', 'list'], 'list'], // -w takes no "-m"; -m takes sessions; list is the prompt
    [['-w', '-c', 'fix'], 'fix'],
    [['-c=1', 'myprompt'], 'myprompt'], // a `=` cluster is self-contained, so myprompt is still the prompt
    [['-m=grok', 'fix the bug'], 'fix the bug'], // -m's value rides after `=`, not the next token
    [['-w=feat', 'fix'], 'fix'],
  ])('refuses %j, naming %j', (args, word) => {
    expect(unknownGrokSubcommand(args)).toBe(word);
  });

  it('names only what decides the first word, and never suggests a -p turn', async () => {
    const spawn = async () => ({ code: 0, stdout: '', stderr: '', timedOut: false });
    const cluster = await runGrokCli('subscription', ['-cQ', 'x'], { spawn, env: {} });
    expect(cluster.message).toContain('`-Q`');
    expect(cluster.message).not.toContain('-cQ');
    const after = await runGrokCli('subscription', ['fix', '-w', 'feat'], { spawn, env: {} });
    expect(after.message).not.toContain('`-w`');
    const swallowed = await runGrokCli('subscription', ['--model', 'sessions', 'list'], { spawn, env: {} });
    expect(swallowed.message).toContain('`--model`');
    expect(swallowed.message).toContain('`sessions`');
    // A83: behind a flag no table knows the run is refused whatever the first word is. The message says only what is
    // always true — the flag stands before the first word, such a flag can change which word grok reads first and
    // which words it sends, and the refusal lasts until the flag is classified. It does not say the word may be the
    // flag's value: in `-Qc sessions list` a value letter takes the rest of its cluster, and no value flag takes a token
    // that starts with "-" (#229 check of df804c9 — the message said so for both).
    const unknown = await runGrokCli('subscription', ['--brand-new-flag', 'fix the bug'], { spawn, env: {} });
    expect(unknown.message).toContain('이 래퍼가 모르는 플래그 `--brand-new-flag`가 첫 단어 `fix the bug` 앞에 있습니다');
    expect(unknown.message).not.toContain('`fix the bug`는 grok에게 서브커맨드가 아니라 프롬프트입니다');
    const second = await runGrokCli('subscription', ['--brand-new-flag', 'sessions', 'list'], { spawn, env: {} });
    expect(second.message).toContain('첫 단어 `sessions` 앞에 있습니다');
    expect(second.message).toContain('분류할 때까지');
    const runsNext = await runGrokCli('subscription', ['--brand-new-flag', 'Say', 'sessions'], { spawn, env: {} });
    expect(runsNext.message).toContain('첫 단어 `Say` 앞에 있습니다');
    const inCluster = await runGrokCli('subscription', ['-Qc', 'sessions', 'list'], { spawn, env: {} });
    expect(inCluster.message).toContain('이 래퍼가 모르는 플래그 `-Q`가 첫 단어 `sessions` 앞에 있습니다');
    const hyphenNext = await runGrokCli('subscription', ['--zz', '--always-approve', 'sessions', 'list'], { spawn, env: {} });
    expect(hyphenNext.message).toContain('`--zz`가 첫 단어 `sessions` 앞에 있습니다');
    // every such flag before the first word is named, once each, in order
    const two = await runGrokCli('subscription', ['--zz1', '--zz2', '--zz1', 'sessions'], { spawn, env: {} });
    expect(two.message).toContain('이 래퍼가 모르는 플래그 `--zz1`·`--zz2`가 첫 단어 `sessions` 앞에 있습니다');
    for (const r of [unknown, second, runsNext, inCluster, hyphenNext, two]) expect(r.message).not.toContain('의 값인지');
    const separator = await runGrokCli('subscription', ['--', 'fix the bug'], { spawn, env: {} });
    expect(separator.message).toContain('`--` 뒤의 첫 인자');
    // after a leading `--` no reading of the flag makes `fix` its value or a subcommand (no flag takes `--`): grok sends
    // it as the prompt or sends nothing — a value flag stops at clap with "a value is required" (contract §16,
    // `--model -- sessions`), and a flag that prints and exits prints. So the message calls it the prompt, not the
    // unknown-flag reason.
    const leadingSep = await runGrokCli('subscription', ['--brand-new-flag', '--', 'fix'], { spawn, env: {} });
    expect(leadingSep.message).toContain('`fix`는 grok에게 서브커맨드가 아니라 프롬프트입니다');
    expect(leadingSep.message).toContain('`--` 뒤의 첫 인자는 프롬프트입니다');
    expect(leadingSep.message).not.toContain('분류할 때까지');
    // A short `=` cluster is self-contained: its unknown letter does NOT mark the parse unknown, so the
    // word is named a plain prompt, not "the value of an unknown flag" (grok errors on `-Q=1` anyway).
    const shortEq = await runGrokCli('subscription', ['-Q=1', 'anyword'], { spawn, env: {} });
    expect(shortEq.message).toContain('`anyword`는 grok에게 서브커맨드가 아니라 프롬프트입니다');
    expect(shortEq.message).not.toContain('모르는 플래그');
    for (const r of [cluster, after, swallowed, unknown, second, runsNext, inCluster, hyphenNext, two, separator, leadingSep, shortEq]) {
      expect(r.status).toBe('blocked');
      expect(r.message).not.toContain('`-p`');
    }
  });
});

// grok 1.0.116's `--fork [<SESSION_ID_OR_TITLE>]` — "Fork a session by ID or title into a new session, or the most recent if
// omitted". MEASURED 2026-12-21 on 1.0.116 (win32, quota 0 — a throwaway home, a synthetic session, grok's API URLs on a 404
// loopback, and for the prompt runs a fake chat-completions model on that loopback): clap passed both `--fork --version` and
// `--fork=x --version` — an optional value, like `--resume` (a switch fails `=x` with "unexpected value", a value flag fails
// the bare name with "a value is required"). It takes the next word even when that word names a subcommand — `--fork
// sessions --help` printed the top-level page — and a lone "-" too (`--fork - sessions --help` printed the `sessions` page).
// Beside a subcommand only the subcommand ran: `--fork nosuch sessions list` listed the sessions (exit 0, no session made), as
// `--resume nosuch sessions list` did. A prompt run forks: `-p hi --fork <id> there` and `--fork <id> -p hi there` each ran
// under a new session id and sent the original conversation, then "hi there" — the value is no word of the prompt. 1.0.104
// ends every `--fork` with "unexpected argument". v0.2.61 knew no `--fork`: through its bundle `--fork nosuch sessions list`
// and `--fork - sessions list` were refused as runs behind a flag no table knows (A83), and the history row of
// `-p hi --fork nosuch there` kept only "hi" (A88). `--fork=nosuch sessions list` already ran — an `=` value takes no word.
describe('--fork takes an optional value, like --resume (grok 1.0.116, A88)', () => {
  const ran = async (args: string[]) => {
    let spawned = false;
    const spawn = async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; };
    const r = await runGrokCli('subscription', args, { spawn, env: {} }, { cwd: tmpdir() });
    return { spawned, r };
  };

  it('sits in OPTIONAL_VALUE_FLAGS, and in no other table', () => {
    expect(grokFlagTables('--fork')).toEqual(['OPTIONAL_VALUE_FLAGS']);
  });

  it.each([
    [['--fork', 'nosuch', 'sessions', 'list']],
    [['--fork', '-', 'sessions', 'list']], // a lone "-" is its value
    [['--fork=nosuch', 'sessions', 'list']],
    // Grok's falsification pass (2026-12-21) named these two as refusals the change also lifts. MEASURED the same day on
    // 1.0.116 (same harness): each ran only `sessions list` — one session-search GET, no session, no model request — as
    // `--resume --debug sessions list` and `--resume nosuch -w wt sessions list` did.
    [['--fork', '--debug', 'sessions', 'list']], // it takes no value that starts with "-"
    [['--fork', 'nosuch', '-w', 'wt', 'sessions', 'list']],
  ])('runs the subcommand after its value: %j', async (args) => {
    expect(unknownGrokSubcommand(args)).toBeUndefined();
    const { spawned, r } = await ran(args);
    expect(spawned).toBe(true);
    expect(r.status).toBe('ok');
  });

  it.each([
    [['--fork', 'sessions', 'list'], 'list'], // it takes `sessions` as its value, so `list` is the prompt
    [['--fork', 'nosuch', 'fix the bug'], 'fix the bug'],
    // It takes no value that starts with "-": `--` ends grok's options and the word after it is the prompt. A value flag
    // would take `--` and let `sessions` through as a subcommand.
    [['--fork', '--', 'sessions', 'list'], 'sessions'],
  ])('refuses the bare prompt in %j, naming %j', async (args, word) => {
    expect(unknownGrokSubcommand(args)).toBe(word);
    const { spawned, r } = await ran(args);
    expect(spawned).toBe(false);
    expect(r.status).toBe('blocked');
  });

  it.each([[['--fork']], [['--fork', 'nosuch']], [['--fork=nosuch']]])('refuses the promptless run %j', async (args) => {
    const { spawned, r } = await ran(args);
    expect(spawned).toBe(false);
    expect(r.status).toBe('blocked');
  });

  it('records the words grok sends around it, and not its value', () => {
    expect(promptGrokSends(['-p', 'hi', '--fork', '01a29705-f8f0-7a52-9849-9ae0e603c716', 'there'])).toBe('hi there');
    expect(promptGrokSends(['--fork', '01a29705-f8f0-7a52-9849-9ae0e603c716', '-p', 'hi', 'there'])).toBe('hi there');
  });
});

// Round 2 of the pre-merge review found a BLOCKER d44b8f4 introduced. grok's grammar is
// `[OPTIONS] [PROMPT] [COMMAND]`: when the first bare token is not a subcommand grok knows, grok drops
// it as the PROMPT and runs the next bare token as the COMMAND. MEASURED 2026-10-09 on grok 1.0.44:
// `grok anyword wrap <cmd>` ran `wrap` (a non-headless subcommand that executes a local command), with
// `anyword` dropped and no model request. The denylist scanned only the first positional on a certain
// parse, so `wrap` at slot 1 was missed; the A52 fix had removed the bare-word refusal (`anyword`) that
// used to backstop it when a prompt flag was present. The denylist must catch a NON_HEADLESS word in the
// COMMAND slot too, and must not lean on bareGrokPrompt standing down (it runs first in runGrokCli).
describe('the denylist catches a non-headless subcommand in the COMMAND slot (round 2)', () => {
  it.each([
    [['anyword', 'wrap', 'echo', 'hi', '-p', 'ignore']], // the measured shape, with a trailing prompt flag
    [['anyword', 'wrap', 'echo', 'hi']],
    [['anyword', 'wrap', 'cmd', '/c', 'echo', 'hi', '--version']], // a trailing help/version flag the COMMAND swallows
    [['anyword', 'wrap', 'echo', '-h']],
    [['anyword', 'wrap', 'echo', '--print=x']],
    [['anyword', 'dashboard']],
    [['fixword', 'cursor-worker', 'start']],
    [['anyword', 'login']],
    [['fix the bug', 'wrap', 'echo']], // a quoted prompt then the COMMAND
    // a short cluster carrying `=` is self-contained; it must not hide the COMMAND slot (round-2 item 2)
    [['-c=1', 'anyword', 'wrap', 'node']],
    [['-Q=1', 'x', 'dashboard']],
  ])('blocks %j without spawning', (args) => {
    expect(isBlockedGrokCommand(args)).toBe(true);
  });

  it('still runs a reserved word that is a subcommand argument, not the COMMAND', () => {
    // `sessions search dashboard` is grok searching for "dashboard"; slot 0 IS the subcommand.
    expect(isBlockedGrokCommand(['sessions', 'search', 'dashboard'])).toBe(false);
    expect(isBlockedGrokCommand(['sessions', 'search', 'wrap'])).toBe(false);
    // a prompt word then a legitimate subcommand still runs
    expect(isBlockedGrokCommand(['fixword', 'version'])).toBe(false);
    expect(isBlockedGrokCommand(['fix the bug', 'sessions', 'list'])).toBe(false);
    // and the A29 fail-closed path behind an unknown flag is unchanged
    expect(isBlockedGrokCommand(['--minimal', 'cursor-worker', 'start'])).toBe(true);
  });

  it('refuses the wrap shape without spawning, naming it', async () => {
    let spawned = false;
    const r = await runGrokCli('subscription', ['anyword', 'wrap', 'echo', 'hi', '-p', 'ignore'], {
      spawn: async () => { spawned = true; return { code: 0, stdout: '', stderr: '', timedOut: false }; },
      env: {}, gitChangedFiles: async () => [],
    } as never, { cwd: tmpdir() });
    expect(spawned).toBe(false);
    expect(r.status).toBe('blocked');
    expect(r.message).toContain('wrap');
    expect(r.promptRun).toBeUndefined();
  });
});

describe('output whose meaning is at the top keeps the top (A15)', () => {
  // MEASURED 2026-09-06 through the shipped bundle:
  //   grok_cli {"args":["inspect"]} -> 7269 chars, we kept the LAST 4000, and the slice began
  //   mid-line inside a plugin command list. Everything inspect exists to tell you — grok home,
  //   model, auth, where each setting came from — is printed first and was exactly what got cut.
  //   `grok --help` behaves the same way; this session lost its head to the same rule.
  const long = (n: number) => 'H'.repeat(n);

  it('keeps the head for inspect', async () => {
    const stdout = 'GROK HOME: /home/x' + long(6000) + 'TAILEND';
    const r = await runGrokCli('subscription', ['inspect'], deps({ code: 0, stdout }));
    expect(r.stdoutTruncated).toBe(true);
    expect(r.stdoutKept).toBe('head');
    expect(r.stdoutTail!.startsWith('GROK HOME: /home/x')).toBe(true);
    expect(r.stdoutTail).not.toContain('TAILEND');
  });

  it('keeps the head for help, in both its forms', async () => {
    const stdout = 'Usage: grok [OPTIONS]' + long(6000) + 'TAILEND';
    for (const args of [['help'], ['--help'], ['-h'], ['sessions', '--help']]) {
      const r = await runGrokCli('subscription', args, deps({ code: 0, stdout }));
      expect(r.stdoutKept, args.join(' ')).toBe('head');
      expect(r.stdoutTail!.startsWith('Usage: grok [OPTIONS]'), args.join(' ')).toBe(true);
    }
  });

  // A94 (docs/10, MEASURED 2026-12-23): only the first argument was read, so a switch in front of the same command kept
  // the tail — and `-p -- inspect`, where inspect is the prompt, kept the head.
  it.each([
    [['--debug', 'inspect'], 'head'], [['--always-approve', 'inspect'], 'head'], [['--minimal', 'help'], 'head'],
    [['-c', 'inspect'], 'head'], [['-vh'], 'head'], [['--model', 'grok-4.7', 'inspect', '--json'], 'head'],
    [['-p', '--', 'inspect'], 'tail'], [['--', 'inspect'], 'tail'], [['-p', 'inspect'], 'tail'],
    // grok joins the flag's value and every positional into one prompt (A80): a model's answer ends with its outcome.
    [['-p', 'hello', 'inspect'], 'tail'], [['--single=see', 'help'], 'tail'], [['-p', 'hello', '--help'], 'head'],
    [['--model', 'inspect', 'sessions', 'list'], 'tail'], [['--no-such-flag', 'inspect'], 'tail'],
  ] as [string[], string][])('%j keeps the %s', (args, kept) => {
    expect(keepsHead(args) ? 'head' : 'tail').toBe(kept);
  });

  it('still keeps the tail everywhere else — a command log ends with its outcome', async () => {
    const stdout = 'HEADSTART' + long(6000) + 'the answer is 42';
    const r = await runGrokCli('subscription', ['sessions', 'list'], deps({ code: 0, stdout }));
    expect(r.stdoutKept).toBe('tail');
    expect(r.stdoutTail!.endsWith('the answer is 42')).toBe(true);
  });

  it('says nothing about which end was kept when nothing was cut', async () => {
    const r = await runGrokCli('subscription', ['inspect'], deps({ code: 0, stdout: 'short' }));
    expect(r.stdoutTruncated).toBeUndefined();
    expect(r.stdoutKept).toBeUndefined();
    expect(r.stdoutTail).toBe('short');
  });

  // The other half of A15: `inspect --json` measured ~81 KB, of which any 4000-char slice is
  // unparseable. A caller that genuinely needs the document can ask for it, explicitly, and
  // wear the token cost — the default stays small.
  it('honours an explicit larger cap', async () => {
    const stdout = long(20000);
    const r = await runGrokCli('subscription', ['inspect', '--json'], deps({ code: 0, stdout }), { maxChars: 50000 });
    expect(r.stdoutTruncated).toBeUndefined();
    expect(r.stdoutTail!.length).toBe(20000);
  });

  it('clamps a cap that is absurd or nonsense rather than trusting it', async () => {
    const stdout = long(20000);
    const huge = await runGrokCli('subscription', ['inspect'], deps({ code: 0, stdout }), { maxChars: 99_999_999 });
    expect(huge.stdoutTail!.length).toBeLessThanOrEqual(MAX_STDOUT_CHARS);
    const zero = await runGrokCli('subscription', ['inspect'], deps({ code: 0, stdout }), { maxChars: 0 });
    expect(zero.stdoutTail!.length).toBe(STDOUT_TAIL_CHARS);
    const nan = await runGrokCli('subscription', ['inspect'], deps({ code: 0, stdout }), { maxChars: Number.NaN });
    expect(nan.stdoutTail!.length).toBe(STDOUT_TAIL_CHARS);
  });
});

// A24 (docs/10, MEASURED 2026-09-06 through the SHIPPED bundle and the SHIPPED dist/hook.js).
//
// `-p` takes its value attached as well as separated — clap reads `-p2+2` exactly as `-p 2+2`.
// MEASURED, both forms sent through grok_cli with a deliberately bogus --model: grok answered
// with the SAME error ("unknown model id") for each, so it accepted the attached token as the
// flag rather than complaining about an unexpected argument.
//
// The old cluster shape was /^-[A-Za-z][A-Za-z]+$/ — the WHOLE token had to be letters, which is
// only true when the attached value happens to be alphabetic. So an attached value carrying a
// digit, a slash or a dot was invisible to both functions at once. Measured consequences:
//   dist/hook.js, logged out:  ["-p","2+2"] -> deny        ["-p2+2"] -> ALLOW (no auth gate)
//   shipped bundle, signed in: ["-p2+2","--output-format","json"] -> status ok, grok returned
//                              text "**4**", stopReason end_turn, a real sessionId+requestId —
//                              a paid turn — while promptRun was absent and the history file
//                              stayed at 2 rows.
// grok_cli has no server-side checkAuth (hook.ts says so itself), so the hook is the ONLY gate a
// passthrough gets, and that gate was open. This is A2's harm through a different door.
describe('A24 — an attached prompt value is still a prompt', () => {
  it('records the prompt when the attached value is not alphabetic', () => {
    expect(extractPromptRun(['-p2+2'])?.prompt).toBe('2+2');
    expect(extractPromptRun(['-p/tmp/x'])?.prompt).toBe('/tmp/x');
    expect(extractPromptRun(['-pfoo.txt'])?.prompt).toBe('foo.txt');
    expect(extractPromptRun(['-vp2+2'])?.prompt).toBe('2+2');
    // clap accepts `-p=VALUE` too, and this branch now sees that token first.
    expect(extractPromptRun(['-p=2+2'])?.prompt).toBe('2+2');
  });

  it('gates the auth check on the same tokens', () => {
    expect(mayRunTurn(['-p2+2'])).toBe(true);
    expect(mayRunTurn(['-p/tmp/x'])).toBe(true);
    expect(mayRunTurn(['-pfoo.txt'])).toBe(true);
  });

  it('still refuses to invent a prompt, gates an ambiguous cluster, and lets calls with no prompt flag through', () => {
    // Regressions the A2/Grok round bought: `-m` takes a value, so `-mp x` is --model p.
    expect(extractPromptRun(['-mp', 'x'])).toBeUndefined();
    expect(mayRunTurn(['-mp', 'x'])).toBe(true);       // ambiguous → gated, not recorded
    expect(extractPromptRun(['-p'])).toBeUndefined();  // dangling flag, no value, no turn
    expect(mayRunTurn(['sessions', 'list'])).toBe(false);
    expect(mayRunTurn(['--version'])).toBe(false);
    expect(mayRunTurn(['-wq', 'name'])).toBe(false);
    // A value attached to a NON-prompt short flag must not be read as a prompt just because
    // some character in it happens to be `p`.
    expect(mayRunTurn(['-s01a0p619-d939-7d91'])).toBe(false);
  });
});

// A25 (docs/10, MEASURED 2026-09-06 through the shipped bundle): runGrokCli defaults the working
// directory to process.cwd(), but did not report which directory it used, so its caller had to
// guess — and guessed `''`. The result now carries it.
describe('A25 — runGrokCli reports the directory it used', () => {
  it('reports the resolved cwd even when the caller passed none', async () => {
    const r = await runGrokCli('subscription', ['sessions', 'list'], deps({ code: 0, stdout: 'ok' }));
    expect(r.cwd).toBe(process.cwd());
  });

  it('reports the caller cwd when one was passed', async () => {
    const r = await runGrokCli('subscription', ['sessions', 'list'], deps({ code: 0, stdout: 'ok' }), { cwd: process.cwd() });
    expect(r.cwd).toBe(process.cwd());
  });
});

// docs/09 §4 J — the same 402 through the passthrough. Measured: `-p` printed nothing on stdout and the 402 line on
// stderr, exit 1 (payment-402-fixtures.ts).
describe('402 — a grok_cli run xAI refused for payment says so', () => {
  it('a prompt run ending on the measured 402 carries the message and paymentRequired, its output untouched', async () => {
    const r = await runGrokCli('subscription', ['-p', 'Say ok.'], { ...deps({ code: 1, stdout: '', stderr: STDERR_402 }), gitChangedFiles: () => [] });
    expect(r.status).toBe('error');
    expect(r.exitCode).toBe(1);
    expect(r.promptRun).toBe(true);
    expect(r.paymentRequired).toBe(true);
    expect(r.message).toMatch(/구독의 Grok Build 사용량이 소진/);
    expect(r.message).toMatch(/env의 종량제 키\(XAI_API_KEY·GROK_CODE_XAI_API_KEY\)로 넘어가지 않았/);
    expect(r.stderrTail).toBe(STDERR_402);
  });

  // The Grok falsification's row 19 and the pre-merge review: a run that ended without an exit code (killed by a signal
  // other than the cap) failed all the same — status "error" — and grok's own line on stderr names why.
  it('a failed run with no exit code is named too', async () => {
    const r = await runGrokCli('subscription', ['-p', 'Say ok.'], { ...deps({ code: null, stdout: '', stderr: STDERR_402 }), gitChangedFiles: () => [] });
    expect(r.status).toBe('error');
    expect(r.exitCode).toBeNull();
    expect(r.paymentRequired).toBe(true);
  });

  it('api mode names no subscription', async () => {
    const r = await runGrokCli('api', ['-p', 'Say ok.'], { ...deps({ code: 1, stdout: '', stderr: STDERR_402 }), gitChangedFiles: () => [] });
    expect(r.paymentRequired).toBe(true);
    expect(r.message).toMatch(/HTTP 402/);
    expect(r.message).not.toMatch(/구독의 Grok Build 사용량이 소진/);
  });

  it('control — the measured 404 stays a bare error', async () => {
    const r = await runGrokCli('subscription', ['-p', 'Say ok.'], { ...deps({ code: 1, stdout: '', stderr: `Error: ${LINE_404}\n` }), gitChangedFiles: () => [] });
    expect(r.status).toBe('error');
    expect(r.paymentRequired).toBeUndefined();
    expect(r.message).toBeUndefined();
  });

  it('a run that exited 0 is never relabelled, whatever it printed', async () => {
    const r = await runGrokCli('subscription', ['sessions', 'list'], deps({ code: 0, stdout: PAYMENT_LINE, stderr: STDERR_402 }));
    expect(r.status).toBe('ok');
    expect(r.paymentRequired).toBeUndefined();
    expect(r.message).toBeUndefined();
  });
});

// docs/09 §4 J (owner, 2026-12-21) — the same 429 through the passthrough. Measured: `-p` printed nothing on stdout and
// the words on stderr, exit 1 (rate-limit-429-fixtures.ts).
describe('429 — a grok_cli run xAI refused as rate limited says so', () => {
  const run = (mode: 'subscription' | 'api', stderr: string, code: number | null = 1) =>
    runGrokCli(mode, ['-p', 'Say ok.'], { ...deps({ code, stdout: '', stderr }), gitChangedFiles: () => [] });

  it('a prompt run ending on the measured capacity refusal carries the message and rateLimited, its output untouched', async () => {
    const r = await run('subscription', REAL_STDERR_429);
    expect(r.status).toBe('error');
    expect(r.exitCode).toBe(1);
    expect(r.promptRun).toBe(true);
    expect(r.rateLimited).toBe(true);
    expect(r.paymentRequired).toBeUndefined();
    expect(r.message).toMatch(/용량을 넘/);
    expect(r.message).toMatch(/몇 분 기다린 뒤에 다시 시도/);
    expect(r.message).toMatch(/env의 종량제 키\(XAI_API_KEY·GROK_CODE_XAI_API_KEY\)로 넘어가지 않았/);
    expect(r.message).toContain(`"${CAPACITY_WORDS}"`);
    expect(r.stderrTail).toBe(REAL_STDERR_429);
  });

  it("grok's own words for a body that is not JSON, and a run with no exit code, are named too", async () => {
    expect((await run('subscription', STDERR_429_PLAIN)).rateLimited).toBe(true);
    const signalled = await run('subscription', STDERR_429_CAPACITY, null);
    expect(signalled.status).toBe('error');
    expect(signalled.rateLimited).toBe(true);
  });

  it('api mode makes no metered promise', async () => {
    const r = await run('api', STDERR_429_CAPACITY);
    expect(r.rateLimited).toBe(true);
    expect(r.message).not.toMatch(/종량제 키/);
  });

  it("the server's words alone stay a bare error, and a 402 beside the words stays a 402", async () => {
    const bare = await run('subscription', STDERR_429_TOO_MANY);
    expect(bare.rateLimited).toBeUndefined();
    expect(bare.message).toBeUndefined();
    const payment = await run('subscription', `${STDERR_402}${STDERR_429_CAPACITY}`);
    expect(payment.paymentRequired).toBe(true);
    expect(payment.rateLimited).toBeUndefined();
  });

  it('a run that exited 0 is never relabelled, whatever it printed', async () => {
    const r = await runGrokCli('subscription', ['sessions', 'list'], deps({ code: 0, stdout: CAPACITY_WORDS, stderr: STDERR_429_CAPACITY }));
    expect(r.status).toBe('ok');
    expect(r.rateLimited).toBeUndefined();
    expect(r.message).toBeUndefined();
  });
});

// Bundle 5 (docs/specs/2026-11-29-read-tools-design.md): the structured reads parse grok's whole output, which the result
// clips. onOutput is a function, so it cannot arrive as MCP input — grok_cli's own surface does not change.
describe('onOutput — the untruncated output, for the structured reads', () => {
  it('hands over the whole stdout and stderr once, while the result stays clipped', async () => {
    const big = 'x'.repeat(250_000);
    const seen: [string, string, boolean][] = [];
    const r = await runGrokCli('subscription', ['du', '--json'], deps({ code: 0, stdout: big, stderr: 'warn\n' }), {
      onOutput: (stdout, stderr, cutShort) => { seen.push([stdout, stderr, cutShort]); },
    });
    expect(seen).toHaveLength(1);
    expect(seen[0][0].length).toBe(250_000);
    expect(seen[0][1]).toBe('warn\n');
    expect(seen[0][2]).toBe(false);
    expect((r.stdoutTail ?? '').length).toBeLessThan(250_000);
  });

  it('reports a cut-short read', async () => {
    let cut: boolean | undefined;
    await runGrokCli('subscription', ['du', '--json'], deps({ code: 0, stdout: '{', stderr: '', cutShort: true }), {
      onOutput: (_o, _e, c) => { cut = c; },
    });
    expect(cut).toBe(true);
  });

  it('is not called for a run refused before spawning', async () => {
    let called = false;
    const r = await runGrokCli('subscription', ['dashboard'], deps({ code: 0 }), { onOutput: () => { called = true; } });
    expect(r.status).toBe('blocked');
    expect(called).toBe(false);
  });
});
