/**
 * grok must not outlive its caller (A106, A107 — 2026-12-23 audit). Three ways the caller goes: it cancels the call, it closes
 * the server's stdin, it signals the server. Until v0.2.69 nothing in this server heard the first (grok edited and spent
 * until it ended or hit the cap), the second waited for grok's own end (measured 2026-11-28: 20.4 s with a 20 s stand-in),
 * and on POSIX the third left grok running with no cap, no history row and the prompt's temp file.
 *
 * MEASURED 2026-12-23, Claude Code 2.1.356: an interrupted turn sends `notifications/cancelled` with the request id; a
 * session that ends closes stdin. No answer goes out in either case, so a client keeps stdin open until it has read its answers.
 *
 * The stand-in grok sends no request anywhere: on win32 a tiny program compiled here with the .NET Framework's csc
 * (the spawn looks for grok.exe, never a script; the case is skipped where csc is missing), elsewhere a shell script.
 * It records its start, and its end if it gets that far; it exits by itself after its sleep, so a failing test leaves nothing. The real grok
 * cannot be found (the acceptance grader's isolation), and the home is throwaway, with a placeholder auth.json.
 */
import { describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openSession } from '../../.claude/tools/rpc-era.mjs';
import { isolate } from '../../.claude/tools/accept-checks.mjs';
import { bundlePath } from './bundle-client.js';

/** Long enough that "stopped" and "ended by itself" cannot be confused. */
const SLEEP_MS = 20_000;
const win = process.platform === 'win32';
const csc = join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');

const FAKE_CS = String.raw`
using System;
using System.IO;
using System.Threading;
class FakeGrok {
  static void Log(string what) {
    var log = Environment.GetEnvironmentVariable("FAKE_GROK_LOG");
    if (log != null) File.AppendAllText(log, what + " pid=" + System.Diagnostics.Process.GetCurrentProcess().Id + "\n");
  }
  static int Main(string[] args) {
    if (Array.IndexOf(args, "--version") >= 0) { Console.WriteLine("grok 1.0.92 (stand-in)"); return 0; }
    Log("start");
    int ms;
    if (!int.TryParse(Environment.GetEnvironmentVariable("FAKE_GROK_SLEEP_MS"), out ms)) ms = 4000;
    Thread.Sleep(ms);
    Console.WriteLine("{\"type\":\"result\",\"result\":\"stand-in done\"}");
    Log("end");
    return 0;
  }
}
`;
const FAKE_SH = `#!/bin/sh
for a in "$@"; do [ "$a" = "--version" ] && { echo "grok 1.0.92 (stand-in)"; exit 0; }; done
[ -n "$FAKE_GROK_LOG" ] && echo "start pid=$$" >> "$FAKE_GROK_LOG"
sleep $(( \${FAKE_GROK_SLEEP_MS:-4000} / 1000 ))
echo '{"type":"result","result":"stand-in done"}'
[ -n "$FAKE_GROK_LOG" ] && echo "end pid=$$" >> "$FAKE_GROK_LOG"
exit 0
`;

/** The stand-in in its own folder (that folder becomes GROK_BIN_DIR), or undefined when it cannot be built here. */
function buildStandIn(dir: string): string | undefined {
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  if (win) {
    if (!existsSync(csc)) return undefined;
    const src = join(dir, 'fake-grok.cs');
    writeFileSync(src, FAKE_CS);
    const r = spawnSync(csc, ['/nologo', `/out:${join(bin, 'grok.exe')}`, src], { encoding: 'utf8' });
    return r.status === 0 && existsSync(join(bin, 'grok.exe')) ? bin : undefined;
  }
  writeFileSync(join(bin, 'grok'), FAKE_SH);
  chmodSync(join(bin, 'grok'), 0o755);
  return bin;
}

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const scratch = mkdtempSync(join(tmpdir(), 'stdin-eof-'));
const standIn = buildStandIn(scratch);

type Era = 'legacy' | 'modern';

/** The bundle with a delegation whose stand-in grok has started. */
async function runningDelegation(era: Era, name: string) {
  const iso = isolate();
  const root = mkdtempSync(join(scratch, `${name}-${era}-`));
  const home = join(root, 'home');
  const temp = join(root, 'tmp');
  mkdirSync(join(home, '.grok'), { recursive: true });
  mkdirSync(temp);
  writeFileSync(join(home, '.grok', 'auth.json'), '{}');
  const cwd = join(root, 'cwd');
  mkdirSync(cwd);
  const log = join(root, 'stand-in.log');
  const env: Record<string, string | undefined> = {
    ...iso.baseEnv, HOME: home, USERPROFILE: home, GROK_HOME: join(home, '.grok'), CLAUDE_CONFIG_DIR: join(home, '.claude'),
    TMPDIR: temp, TEMP: temp, TMP: temp,
    GROK_BIN_DIR: standIn, FAKE_GROK_LOG: log, FAKE_GROK_SLEEP_MS: String(SLEEP_MS), GROK_BUILD_AUTH_MODE: 'subscription',
    GROK_BUILD_WORKER: undefined,
  };
  const server = spawn(process.execPath, [bundlePath], { env, cwd: iso.work, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const exited = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
    server.once('exit', (code, signal) => resolve({ code, signal }));
  });
  const s = await openSession(server, era, { timeoutFor: () => 60_000 });
  // Too long for one argument on either platform, so it travels in a temp file (A39).
  const prompt = `Say hi. ${'x'.repeat(140_000)}`;
  const reply = s.request('tools/call', { name: 'grok_build_delegate', arguments: { prompt, cwd, timeout_ms: 60_000 } })
    .catch((e: Error) => ({ rejected: e.message }));
  const read = () => (existsSync(log) ? readFileSync(log, 'utf8') : '');
  for (let i = 0; i < 120 && !read().includes('start'); i++) await sleep(250);
  const pid = Number(/start pid=(\d+)/.exec(read())?.[1]);
  expect(pid, 'the stand-in grok never started').toBeGreaterThan(0);
  const promptFiles = () => readdirSync(temp).filter((f) => f.startsWith('grok-prompt-'));
  expect(promptFiles()).toHaveLength(1);
  const history = join(home, '.grok-build', 'history.jsonl');
  return {
    server, session: s, reply, exited, promptFiles,
    /** Did the stand-in go within `ms`? */
    goneWithin: async (ms: number) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { if (!alive(pid)) return true; await sleep(100); }
      return false;
    },
    ranToItsEnd: () => read().includes('end pid'),
    rows: () => (existsSync(history) ? readFileSync(history, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { status: string }) : []),
    cleanup: () => { if (server.exitCode === null) server.kill('SIGKILL'); iso.cleanup(); },
  };
}

const eras = ['legacy', 'modern'] as const;
/** Far below SLEEP_MS, far above a kill and the git reads after it on a busy CI machine. */
const SOON_MS = 10_000;

describe('grok does not outlive its caller (A106, A107)', () => {
  it.skipIf(standIn === undefined).each(eras)('%s era: a cancelled call stops its grok, is recorded as cancelled, and the server goes on', async (era) => {
    const run = await runningDelegation(era, 'cancel');
    try {
      // Request 1 opened the session in either era, so the delegation is request 2.
      const cancel = { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 2, reason: 'interrupted' } };
      run.server.stdin.write(JSON.stringify(cancel) + '\n');
      expect(await run.goneWithin(SOON_MS), 'grok was still running').toBe(true);
      expect(run.ranToItsEnd()).toBe(false);
      for (let i = 0; i < 40 && run.rows().length === 0; i++) await sleep(250);
      expect(run.rows().map((r) => r.status)).toEqual(['cancelled']);
      expect(run.promptFiles()).toEqual([]);
      expect(await run.session.request('tools/call', { name: 'grok_build_route', arguments: { task: 'x' } })).toBeDefined();
    } finally {
      run.cleanup();
    }
  }, 90_000);

  it.skipIf(standIn === undefined).each(eras)('%s era: when stdin closes the server stops grok, writes the row, and ends without an answer', async (era) => {
    const run = await runningDelegation(era, 'eof');
    try {
      run.server.stdin.end();
      const end = await Promise.race([run.exited, sleep(SOON_MS).then(() => undefined)]);
      expect(end, 'the server did not end after its stdin closed').toEqual({ code: 0, signal: null });
      expect(await run.goneWithin(1_000)).toBe(true);
      expect(run.ranToItsEnd()).toBe(false);
      expect(run.rows().map((r) => r.status)).toEqual(['cancelled']);
      expect(run.promptFiles()).toEqual([]);
      expect(await run.reply).toEqual({ rejected: expect.stringMatching(/^server exited before answering \(code=0/) });
    } finally {
      run.cleanup();
    }
  }, 90_000);

  // win32 has no signal to send: kill() there ends the process outright, and grok, not detached, ends with it (measured).
  it.skipIf(standIn === undefined || win).each([['SIGTERM', 143], ['SIGINT', 130], ['SIGHUP', 129]] as const)('%s: the server stops grok, writes the row, removes the prompt file and exits %i', async (signal, code) => {
    const run = await runningDelegation('legacy', signal);
    try {
      run.server.kill(signal);
      const end = await Promise.race([run.exited, sleep(SOON_MS).then(() => undefined)]);
      expect(end).toEqual({ code, signal: null });
      expect(await run.goneWithin(1_000)).toBe(true);
      expect(run.ranToItsEnd()).toBe(false);
      expect(run.rows().map((r) => r.status)).toEqual(['cancelled']);
      expect(run.promptFiles()).toEqual([]);
    } finally {
      run.cleanup();
    }
  }, 90_000);

  // The second signal ends the server at once, so nothing is promised about the row — but grok must already be gone.
  it.skipIf(standIn === undefined || win)('two signals back to back: the server ends at once and grok with it', async () => {
    const run = await runningDelegation('legacy', 'twice');
    try {
      run.server.kill('SIGTERM');
      run.server.kill('SIGTERM');
      expect(await Promise.race([run.exited, sleep(SOON_MS).then(() => undefined)])).toEqual({ code: 143, signal: null });
      expect(await run.goneWithin(1_000)).toBe(true);
      expect(run.ranToItsEnd()).toBe(false);
    } finally {
      run.cleanup();
    }
  }, 90_000);

  it('cleans up', () => {
    rmSync(scratch, { recursive: true, force: true });
    expect(existsSync(scratch)).toBe(false);
  });
});
