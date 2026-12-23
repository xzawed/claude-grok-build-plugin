/**
 * A106 and A115 (2026-12-23 audit), the parts under `stdin-eof.test.ts`, which drives the bundle: what stops a run, what a
 * stopped run is called, and that a call for which no grok ran leaves no row.
 */
import { describe, expect, it, vi } from 'vitest';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { runDelegate, spawnBounded, type DelegateDeps, type SpawnFn, type SpawnResult } from '../src/delegate.js';
import { runGrokCli, type GrokCliDeps } from '../src/grok-cli.js';
import { buildServer, defaultServerDeps, type ServerDeps } from '../src/server.js';
import { summarizeHistory } from '../src/usage.js';
import type { HistoryEntry } from '../src/history.js';

const ENVELOPE = JSON.stringify({ text: 'done', stopReason: 'end_turn', sessionId: '0190a000-0000-7000-8000-000000000001' });
const node = (script: string, signal: AbortSignal, timeoutMs = 20_000, graceMs = 300) =>
  spawnBounded(process.execPath, ['-e', script], tmpdir(), process.env, timeoutMs, graceMs, { signal });

describe('spawnBounded — the caller\'s signal', () => {
  it('stops a running process, says stopped and not timed out, and keeps what it wrote', { timeout: 40_000 }, async () => {
    const c = new AbortController();
    const t0 = Date.now();
    const run = node('process.stdout.write(String(process.pid)); setTimeout(() => {}, 25000)', c.signal, 30_000, 15_000);
    setTimeout(() => c.abort(), 1_500);
    const r = await run;
    expect(r).toMatchObject({ stopped: true, timedOut: false, stdout: expect.stringMatching(/^\d+$/) });
    // Gone, not only let go of: a call that returned with its grok still editing is the defect itself.
    const alive = () => { try { process.kill(Number(r.stdout), 0); return true; } catch { return false; } };
    await vi.waitFor(() => expect(alive()).toBe(false), { timeout: 3_000 });
    // At once, not when the 15 s grace ends — that kills too.
    expect(Date.now() - t0).toBeLessThan(10_000);
  });

  it('starts nothing when the signal had already gone off', async () => {
    const r = await spawnBounded('no-such-command-anywhere', [], tmpdir(), process.env, 5_000, 300, { signal: AbortSignal.abort() });
    expect(r).toMatchObject({ stopped: true, timedOut: false });
    expect(r.spawnError).toBeUndefined();
  });

  it('a run that has exited keeps its ending while something still holds its pipes', async () => {
    const c = new AbortController();
    const script = "require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 6000)'], { stdio: 'inherit', detached: true }).unref();"
      + " process.stdout.write('ENVELOPE', () => process.exit(0));";
    const run = node(script, c.signal, 20_000, 3_000);
    setTimeout(() => c.abort(), 1_800);
    expect(await run).toMatchObject({ code: 0, timedOut: false, stdout: 'ENVELOPE' });
    expect((await run).stopped).toBeUndefined();
  });

  it('leaves no listener behind on a signal that outlives the run', async () => {
    const c = new AbortController();
    const remove = vi.spyOn(c.signal, 'removeEventListener');
    await node('0', c.signal);
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });
});

/** Never made: grok's records are looked for under it, not in the real home. */
const NO_GROK_HOME = join(tmpdir(), 'caller-gone-no-grok-home');
const delegateDeps = (r: Partial<SpawnResult>, over: DelegateDeps = {}): DelegateDeps => ({
  spawn: async () => ({ code: null, stdout: '', stderr: '', timedOut: false, ...r }),
  gitChangedFiles: () => [], dirExists: () => true, gitHead: async () => null, gitDirtyFingerprint: async () => null,
  env: { GROK_HOME: NO_GROK_HOME }, ...over,
});
const input = { prompt: 'do x', cwd: '/tmp/proj' };

describe('runDelegate — a withdrawn call', () => {
  it('a stopped run is cancelled even when a whole envelope came out, and says what changed', async () => {
    let n = 0;
    const r = await runDelegate('subscription', input, delegateDeps({ stopped: true, stdout: ENVELOPE }, {
      gitChangedFiles: () => (n++ === 0 ? [] : ['a.ts']),
    }));
    expect(r).toMatchObject({ status: 'cancelled', filesChanged: ['a.ts'] });
    expect(r.notStarted).toBeUndefined();
  });

  it('the signal reaches the spawn', async () => {
    const c = new AbortController();
    const seen: unknown[] = [];
    const spawn: SpawnFn = async (_a, _c, _e, _t, signal) => { seen.push(signal); return { code: 0, stdout: ENVELOPE, stderr: '', timedOut: false }; };
    await runDelegate('subscription', input, delegateDeps({}, { spawn, signal: c.signal }));
    expect(seen).toEqual([c.signal]);
  });

  it('withdrawn before grok starts: no spawn, no worktree, no prompt file', async () => {
    const spawn = vi.fn();
    const createWorktree = vi.fn();
    const files = () => readdirSync(tmpdir()).filter((f) => f.startsWith('grok-prompt-')).length;
    const before = files();
    const r = await runDelegate('subscription', { ...input, prompt: 'x'.repeat(140_000), worktree: true },
      delegateDeps({}, { spawn: spawn as unknown as SpawnFn, createWorktree, signal: AbortSignal.abort() }));
    expect(r).toMatchObject({ status: 'cancelled', notStarted: true });
    expect(spawn).not.toHaveBeenCalled();
    expect(createWorktree).not.toHaveBeenCalled();
    expect(files()).toBe(before);
  });

  it('withdrawn while the folder was being read: no spawn', async () => {
    const c = new AbortController();
    const spawn = vi.fn();
    const r = await runDelegate('subscription', input, delegateDeps({}, {
      spawn: spawn as unknown as SpawnFn, signal: c.signal, gitChangedFiles: () => { c.abort(); return []; },
    }));
    expect(r).toMatchObject({ status: 'cancelled', notStarted: true });
    expect(spawn).not.toHaveBeenCalled();
  });
});

describe('A115 — only a run is a run', () => {
  it.each([
    ['a relative cwd', { ...input, cwd: 'rel' }, {}],
    ['a missing cwd', input, { dirExists: () => false }],
    ['a removed option', { ...input, bestOfN: 2 }, {}],
    ['no worktree to be had', { ...input, worktree: true }, { createWorktree: async () => { throw new Error('no repo'); } }],
    ['grok could not be started', input, { spawn: async () => ({ code: null, stdout: '', stderr: 'spawn grok ENOENT', timedOut: false, spawnError: true }) }],
  ] as Array<[string, typeof input, DelegateDeps]>)('%s: marked as not started', async (_name, i, over) => {
    expect(await runDelegate('subscription', i, delegateDeps({}, over))).toMatchObject({ status: 'grok_error', notStarted: true });
  });

  it('a run that failed is a run', async () => {
    const r = await runDelegate('subscription', input, delegateDeps({ code: 1, stderr: 'boom' }));
    expect(r.status).toBe('grok_error');
    expect(r.notStarted).toBeUndefined();
  });
});

describe('runGrokCli — a withdrawn call', () => {
  const cli = (over: Partial<GrokCliDeps>): GrokCliDeps => ({
    env: {}, spawn: async () => ({ code: null, stdout: '', stderr: '', timedOut: false, stopped: true }), gitChangedFiles: () => [], ...over,
  } as GrokCliDeps);

  it('a stopped prompt run is cancelled and still a prompt run', async () => {
    const r = await runGrokCli('subscription', ['-p', 'hi'], cli({}));
    expect(r).toMatchObject({ status: 'cancelled', promptRun: true });
  });

  it('withdrawn before the spawn: nothing starts and nothing is claimed to have run', async () => {
    const c = new AbortController();
    const spawn = vi.fn();
    const r = await runGrokCli('subscription', ['-p', 'hi'],
      cli({ spawn: spawn as unknown as SpawnFn, gitChangedFiles: () => { c.abort(); return []; } }), { signal: c.signal });
    expect(r.status).toBe('cancelled');
    expect(r.promptRun).toBeUndefined();
    expect(spawn).not.toHaveBeenCalled();
  });
});

describe('the server', () => {
  const connect = async (over: Partial<ServerDeps>) => {
    const client = new Client({ name: 'test', version: '0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const deps = {
      ...defaultServerDeps, checkAuth: () => ({ ok: true, mode: 'subscription', billing: 'subscription' }), billingCaveat: () => undefined, recordDelegation: () => {}, ...over,
    } as unknown as ServerDeps;
    await Promise.all([buildServer('subscription', deps).connect(b), client.connect(a)]);
    return client;
  };
  const UUID = '0190a000-0000-7000-8000-000000000001';

  // Every tool that starts grok, by name: a new one belongs here.
  it.each([
    ['grok_build_delegate', { prompt: 'p', cwd: '/tmp/x' }],
    ['grok_build_plan', { prompt: 'p', cwd: '/tmp/x' }],
    ['grok_build_verify', { prompt: 'p', cwd: '/tmp/x' }],
    ['grok_cli', { args: ['models'] }],
    ['grok_build_usage', { session_id: UUID }],
    ['grok_build_sessions', { action: 'list' }],
    ['grok_build_worktree', { action: 'grok_du', cwd: '/tmp/x' }],
    ['grok_build_worktree', { action: 'grok_gc_preview', cwd: '/tmp/x' }],
  ])('%s %j: cancelling the call sets off the signal its grok was given', async (name, args) => {
    let started: () => void = () => {};
    const running = new Promise<void>((r) => { started = r; });
    let stopped: () => void = () => {};
    const stop = new Promise<void>((r) => { stopped = r; });
    const wait = async (signal: AbortSignal | undefined) => {
      started();
      await new Promise<void>((r) => signal?.addEventListener('abort', () => r()));
      stopped();
    };
    const client = await connect({
      runDelegate: async (_m: unknown, _i: unknown, signal?: AbortSignal) => { await wait(signal); return { status: 'cancelled', mode: 'subscription', billing: 'subscription' }; },
      runGrokCli: async (_m: unknown, _a: unknown, o: { signal?: AbortSignal }) => { await wait(o.signal); return { status: 'cancelled', exitCode: null, cwd: '/', mode: 'subscription', billing: 'subscription' }; },
    } as unknown as Partial<ServerDeps>);
    const c = new AbortController();
    const reply = client.callTool({ name, arguments: args }, { signal: c.signal }).catch(() => 'withdrawn');
    await running;
    c.abort();
    await stop;
    expect(await reply).toBe('withdrawn');
  }, 5_000);

  it('a call for which no grok ran leaves no row, and the marker stays out of the answer', async () => {
    const recorded: unknown[] = [];
    const client = await connect({
      runDelegate: async () => ({ status: 'grok_error', mode: 'subscription', billing: 'subscription', message: 'm', notStarted: true }),
      recordDelegation: () => { recorded.push(1); },
    } as unknown as Partial<ServerDeps>);
    const res = (await client.callTool({ name: 'grok_build_delegate', arguments: { prompt: 'p', cwd: '/tmp/x' } })) as { isError?: boolean; content: { text: string }[] };
    expect(res.isError).toBe(true);
    expect(JSON.parse(res.content[0].text)).toEqual({ status: 'grok_error', mode: 'subscription', billing: 'subscription', message: 'm' });
    expect(recorded).toEqual([]);
  });

  it('a cancelled grok_cli prompt run is recorded as cancelled', async () => {
    const recorded: Array<{ status: string }> = [];
    const client = await connect({
      runGrokCli: async () => ({ status: 'cancelled', exitCode: null, cwd: '/', mode: 'subscription', billing: 'subscription', promptRun: true, filesChanged: [] }),
      recordDelegation: (_i: unknown, result: { status: string }) => { recorded.push(result); },
    } as unknown as Partial<ServerDeps>);
    await client.callTool({ name: 'grok_cli', arguments: { args: ['-p', 'hi'] } });
    expect(recorded.map((r) => r.status)).toEqual(['cancelled']);
  });
});

describe('usage — a withdrawn run is neither a success nor a failure', () => {
  const row = (status: HistoryEntry['status']): HistoryEntry => ({
    ts: '2026-12-23T00:00:00.000Z', cwd: '/p', promptPreview: 'p', mode: 'subscription', billing: 'subscription', status, filesChanged: 0, durationMs: 1,
  } as unknown as HistoryEntry);

  it('counts it, and leaves it out of the success rate', () => {
    const s = summarizeHistory([row('completed'), row('cancelled'), row('cancelled')]);
    expect(s.byStatus).toMatchObject({ completed: 1, cancelled: 2, unknown: 0 });
    expect(s.insights.successRatePct).toBe(100);
    expect(s.insights.headline).toContain('취소 2건 제외');
  });

  it('with nothing else there is no rate', () => {
    const s = summarizeHistory([row('cancelled')]);
    expect(s.insights.successRatePct).toBeNull();
    expect(s.insights.headline).toContain('모두 취소됨');
    expect(s.insights.tips.join(' ')).not.toContain('성공률이 낮습니다');
  });
});
