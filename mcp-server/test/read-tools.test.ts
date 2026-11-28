/**
 * Bundle 5 (docs/specs/2026-11-29-read-tools-design.md): the structured reads of grok's own records — a session's usage,
 * the grok home's disk use, a gc preview and the session list. Everything here runs on what grok 1.0.92 printed
 * (read-tools-fixtures.ts), through a fake runGrokCli: no grok is spawned.
 */
import { describe, it, expect } from 'vitest';
import {
  isSessionId, sessionUsageArgs, parseSessionUsage, duArgs, parseDu, gcPreviewArgs, parseGcReport,
  sessionsArgs, parseSessions, grokErrorMessage, readSessionUsage, readGrokDu, previewGrokGc, readGrokSessions,
  sessionsInputProblem, type RunGrokCli,
} from '../src/read-tools.js';
import type { GrokCliResult } from '../src/grok-cli.js';
import {
  USAGE_SESSION, USAGE_TURN, USAGE_UNKNOWN_STDERR, USAGE_TURN_OOB_STDERR, DU_JSON, GC_DRY_RUN, GC_BARE_AGE_STDERR,
  SESSIONS_LIST_HERE, SESSIONS_LIST_ALL, SESSIONS_LIST_EMPTY, SESSIONS_LIST_CLOUD_WARNING, SESSIONS_SEARCH,
  SESSIONS_SEARCH_WARNING, SESSIONS_SEARCH_NONE,
} from './read-tools-fixtures.js';

const ID = '28defbce-32de-4e2a-8284-f0b3caf3900f';
const ok = (over: Partial<GrokCliResult> = {}): GrokCliResult =>
  ({ status: 'ok', exitCode: 0, cwd: '/w', mode: 'subscription', billing: 'subscription', ...over } as GrokCliResult);

/** A fake runGrokCli: records each call, hands the read the given untruncated output, returns `result`. */
function fakeRun(stdout: string, stderr: string, result: GrokCliResult, cutShort = false) {
  const calls: { args: string[]; opts: Record<string, unknown> }[] = [];
  const run: RunGrokCli = async (_mode, args, opts = {}) => {
    calls.push({ args, opts: opts as Record<string, unknown> });
    opts.onOutput?.(stdout, stderr, cutShort);
    return result;
  };
  return { run, calls };
}

// Flags that delete, confirm a deletion or skip a guard. (`--json` is a separate rule: on `usage` it is the plan-limit read,
// while `du` needs it.)
const DANGER = ['--clean', '--clean-orphaned', '--yes', '-y', '-f', '--force', 'delete', 'rm'];

describe('session usage — grok usage -- <id> [turn]', () => {
  it('takes only a UUID-shaped id, in either case', () => {
    expect(isSessionId(ID)).toBe(true);
    expect(isSessionId(ID.toUpperCase())).toBe(true);
    for (const bad of ['', '28defbce', `${ID} `, ` ${ID}`, `${ID}\n`, `-${ID.slice(1)}`, '--json', 'x'.repeat(36), `${ID}0`]) {
      expect(isSessionId(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('puts the id behind -- and the turn after it, and nothing else', () => {
    expect(sessionUsageArgs(ID)).toEqual(['usage', '--', ID]);
    expect(sessionUsageArgs(ID, 3)).toEqual(['usage', '--', ID, '3']);
  });

  it('reads the session totals: tokens, modelCalls and the model, and no dollars or turn count', () => {
    const r = parseSessionUsage(USAGE_SESSION);
    expect(r).toEqual({
      ok: true,
      sessionId: ID,
      updatedAt: '2026-11-28T19:55:44.766834800+00:00',
      model: 'grok-4.7-build',
      inputTokens: 988933,
      cachedReadTokens: 795136,
      cacheCreationTokens: 0,
      outputTokens: 61748,
      reasoningTokens: 54706,
      totalTokens: 1050681,
      modelCalls: 14,
      byModel: {
        'grok-4.7-build': {
          inputTokens: 988933, cachedReadTokens: 795136, cacheCreationTokens: 0, outputTokens: 61748,
          reasoningTokens: 54706, totalTokens: 1050681, modelCalls: 14,
        },
      },
    });
    expect(JSON.stringify(r)).not.toMatch(/cost|turnCount|Usd/i);
  });

  it('reads one turn when a turn was asked for', () => {
    const r = parseSessionUsage(USAGE_TURN, 1);
    expect(r).toMatchObject({ ok: true, sessionId: ID, turn: 1, model: 'grok-4.7-build', inputTokens: 156948, outputTokens: 27876, modelCalls: 4 });
    expect(JSON.stringify(r)).not.toMatch(/cost|turnCount|Usd/i);
  });

  it('says so, rather than showing the totals, when the asked turn is not in the output', () => {
    expect(parseSessionUsage(USAGE_TURN, 2)).toMatchObject({ ok: false });
  });

  it('refuses output that is not the measured JSON', () => {
    expect(parseSessionUsage('not json')).toMatchObject({ ok: false });
    expect(parseSessionUsage('{"sessionId": 5}')).toMatchObject({ ok: false });
    expect(parseSessionUsage('[]')).toMatchObject({ ok: false });
  });

  it('runs through runGrokCli with the given folder, reads the untruncated output, and writes no history', async () => {
    const { run, calls } = fakeRun(USAGE_SESSION, '', ok());
    const r = await readSessionUsage(run, 'subscription', { sessionId: ID, cwd: '/w' });
    expect(r).toMatchObject({ ok: true, sessionId: ID, modelCalls: 14 });
    expect(calls).toHaveLength(1);
    expect(calls[0].args).toEqual(['usage', '--', ID]);
    expect(calls[0].opts).toMatchObject({ cwd: '/w' });
  });

  it("an unknown session or turn is grok's own words, not the wrapper's", async () => {
    for (const stderr of [USAGE_UNKNOWN_STDERR, USAGE_TURN_OOB_STDERR]) {
      const { run } = fakeRun('', stderr, ok({ status: 'error', exitCode: 1, stderrTail: stderr }));
      const r = await readSessionUsage(run, 'subscription', { sessionId: ID, turn: 99 });
      expect(r.ok).toBe(false);
      expect((r as { message: string }).message).toContain(stderr.trim().replace(/^Error: /, ''));
    }
  });

  it('a refusal, a failed start, a sign-in or a timeout keeps runGrokCli\'s own message', async () => {
    for (const result of [
      ok({ status: 'blocked', exitCode: null, message: '<blocked>' }),
      ok({ status: 'error', exitCode: null, message: '<spawn failed>' }),
      ok({ status: 'timeout', exitCode: null, message: '<timeout>' }),
    ]) {
      const { run } = fakeRun('', '', result);
      expect(await readSessionUsage(run, 'subscription', { sessionId: ID })).toEqual({ ok: false, message: result.message });
    }
  });

  it('does not parse output that did not come to its end', async () => {
    const { run } = fakeRun(USAGE_SESSION.slice(0, 200), '', ok(), true);
    expect(await readSessionUsage(run, 'subscription', { sessionId: ID })).toMatchObject({ ok: false });
    // Even when what came happens to parse: a read cut short is not grok's whole answer (the mutation check found the
    // test above passed without this rule, the cut JSON failing to parse on its own).
    const whole = fakeRun(USAGE_SESSION, '', ok(), true);
    expect(await readSessionUsage(whole.run, 'subscription', { sessionId: ID })).toMatchObject({ ok: false });
  });

  it('checks the id itself, before running anything', async () => {
    const { run, calls } = fakeRun(USAGE_SESSION, '', ok());
    expect(await readSessionUsage(run, 'subscription', { sessionId: 'nope' })).toMatchObject({ ok: false });
    expect(await readSessionUsage(run, 'subscription', { sessionId: ID, turn: 0 })).toMatchObject({ ok: false });
    expect(calls).toHaveLength(0);
  });
});

describe("grok's home — du --json and the gc preview", () => {
  it('du is exactly du --json', () => {
    expect(duArgs()).toEqual(['du', '--json']);
  });

  it("reads du's chosen fields", () => {
    expect(parseDu(DU_JSON)).toEqual({
      ok: true,
      schemaVersion: 3,
      grokHome: 'C:\\Users\\probe\\home\\.grok',
      totalBytes: 3134692,
      topLevelDirs: [{ name: 'sessions', bytes: 2115978 }, { name: 'docs', bytes: 1017267 }, { name: 'logs', bytes: 0 }],
      rootFilesBytes: 1447,
      worktrees: [],
      registry: 'absent',
    });
    expect(parseDu('nope')).toMatchObject({ ok: false });
  });

  it('the gc preview always passes --dry-run and an age in hours (grok 1.0.92 refuses a bare number)', () => {
    expect(gcPreviewArgs(7)).toEqual(['worktree', 'gc', '--dry-run', '--max-age', '168h']);
    expect(gcPreviewArgs(1.5)).toEqual(['worktree', 'gc', '--dry-run', '--max-age', '36h']);
    expect(gcPreviewArgs(0.001)).toEqual(['worktree', 'gc', '--dry-run', '--max-age', '1h']);
  });

  it("reads the gc report's three counts and keeps the report", () => {
    expect(parseGcReport(GC_DRY_RUN)).toEqual({
      ok: true, dryRun: true, deadRecords: 0, expiredWorktrees: 0, skippedGuarded: 0, report: GC_DRY_RUN,
    });
    expect(parseGcReport(GC_DRY_RUN.replace('Dry run: no changes made.\n', ''))).toMatchObject({ ok: true, dryRun: false });
    expect(parseGcReport('something else')).toMatchObject({ ok: false });
  });

  it('runs both through runGrokCli in the given folder', async () => {
    const du = fakeRun(DU_JSON, '', ok());
    expect(await readGrokDu(du.run, 'subscription', { cwd: '/w' })).toMatchObject({ ok: true, schemaVersion: 3 });
    expect(du.calls[0]).toMatchObject({ args: ['du', '--json'], opts: { cwd: '/w' } });
    const gc = fakeRun(GC_DRY_RUN, '', ok());
    expect(await previewGrokGc(gc.run, 'subscription', { cwd: '/w', maxAgeDays: 7 })).toMatchObject({ ok: true, dryRun: true });
    expect(gc.calls[0]).toMatchObject({ args: ['worktree', 'gc', '--dry-run', '--max-age', '168h'], opts: { cwd: '/w' } });
  });

  it("a failed gc preview is grok's words", async () => {
    const { run } = fakeRun('', GC_BARE_AGE_STDERR, ok({ status: 'error', exitCode: 1, stderrTail: GC_BARE_AGE_STDERR }));
    const r = await previewGrokGc(run, 'subscription', { cwd: '/w', maxAgeDays: 7 });
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain('invalid duration');
  });
});

describe('sessions — list and search', () => {
  it('builds list and search, the query always behind --', () => {
    expect(sessionsArgs('list', { limit: 5 })).toEqual(['sessions', 'list', '-n', '5']);
    expect(sessionsArgs('list', { limit: 20, all: true })).toEqual(['sessions', 'list', '-n', '20', '--all']);
    expect(sessionsArgs('search', { limit: 5, query: 'STATIC' })).toEqual(['sessions', 'search', '-n', '5', '--', 'STATIC']);
    expect(sessionsArgs('search', { limit: 5, query: '-STATIC' })).toEqual(['sessions', 'search', '-n', '5', '--', '-STATIC']);
  });

  it('no input brings a deleting, confirming, guard-skipping or plan-limit flag', () => {
    const argvs = [
      sessionUsageArgs(ID), sessionUsageArgs(ID, 1), duArgs(), gcPreviewArgs(7), gcPreviewArgs(0),
      sessionsArgs('list', { limit: 1 }), sessionsArgs('list', { limit: 100, all: true }),
      sessionsArgs('search', { limit: 5, query: 'delete' }),
    ];
    for (const argv of argvs) {
      // A query is data behind --; everything before it must be free of the danger list.
      const head = argv.includes('--') ? argv.slice(0, argv.indexOf('--')) : argv;
      for (const flag of DANGER) expect(head, `${argv.join(' ')}`).not.toContain(flag);
    }
    // A session read never becomes the plan-limit read (`grok usage --json`, which needs grok's background service).
    for (const argv of [sessionUsageArgs(ID), sessionUsageArgs(ID, 2)]) expect(argv).not.toContain('--json');
  });

  it('reads each session line by its id, keeping the line as grok printed it', () => {
    expect(parseSessions(SESSIONS_LIST_HERE, SESSIONS_LIST_CLOUD_WARNING)).toEqual({
      ok: true,
      count: 1,
      sessions: [{ id: ID, lines: [`${ID}  2026-11-28  2026-11-28  local       Payment 402 reason and caveat analysis`] }],
      warnings: ["warning: couldn't list cloud sessions: session search failed: 404 Not Found"],
    });
    expect(parseSessions(SESSIONS_LIST_ALL, '').sessions.map((s) => s.id)).toEqual([ID, 'd27104fb-abd1-4839-a6bb-fda1fea8b40f']);
    expect(parseSessions(SESSIONS_LIST_EMPTY, '')).toEqual({ ok: true, count: 0, sessions: [], warnings: [] });
  });

  it('a search entry keeps its indented summary and excerpt lines, not the total', () => {
    const r = parseSessions(SESSIONS_SEARCH, SESSIONS_SEARCH_WARNING);
    expect(r.count).toBe(1);
    expect(r.sessions[0].id).toBe(ID);
    expect(r.sessions[0].lines).toEqual([
      `${ID} (score: 0.00)  Nov 29,  4:55am`,
      '  Payment 402 reason and caveat analysis',
      "   … I'll read the given source ranges and fixtures and trace each claim [statically], without running commands or … ",
    ]);
    expect(r.warnings).toEqual(['warning: remote session search failed: session search failed: 404 Not Found']);
    expect(parseSessions(SESSIONS_SEARCH_NONE, '')).toMatchObject({ count: 0, sessions: [] });
  });

  it('only warning: lines become warnings', () => {
    expect(parseSessions(SESSIONS_LIST_EMPTY, `debug: started\n${SESSIONS_LIST_CLOUD_WARNING}trace\n`).warnings)
      .toEqual(["warning: couldn't list cloud sessions: session search failed: 404 Not Found"]);
  });

  it('says which input does not fit its action', () => {
    for (const [action, input] of [
      ['list', { query: 'x' }],
      ['search', { query: 'x', all: true }],
      ['search', {}],
      ['search', { query: '' }],
      ['search', { query: '   ' }],
      ['search', { query: 'a\nb' }],
      ['search', { query: 'a\rb' }],
      ['search', { query: 'x'.repeat(201) }],
      ['list', { limit: 0 }],
      ['list', { limit: 101 }],
      ['list', { limit: 1.5 }],
    ] as const) {
      expect(sessionsInputProblem(action, input), `${action} ${JSON.stringify(input)}`).toEqual(expect.any(String));
    }
    for (const [action, input] of [
      ['list', {}], ['list', { all: true, limit: 100 }], ['list', { limit: 1 }],
      ['search', { query: 'x' }], ['search', { query: 'x'.repeat(200) }], ['search', { query: '-x', limit: 5 }],
    ] as const) {
      expect(sessionsInputProblem(action, input), `${action} ${JSON.stringify(input)}`).toBeUndefined();
    }
  });

  it('a misfit input runs nothing', async () => {
    const { run, calls } = fakeRun(SESSIONS_LIST_ALL, '', ok());
    expect(await readGrokSessions(run, 'subscription', { action: 'list', query: 'x' })).toMatchObject({ ok: false });
    expect(calls).toHaveLength(0);
  });

  it('runs through runGrokCli, scoped to the given folder, and says which scope it read', async () => {
    const list = fakeRun(SESSIONS_LIST_ALL, '', ok());
    const r = await readGrokSessions(list.run, 'subscription', { action: 'list', limit: 5, all: true, cwd: '/w' });
    expect(r).toMatchObject({ ok: true, count: 2, scope: 'all' });
    expect(list.calls[0]).toMatchObject({ args: ['sessions', 'list', '-n', '5', '--all'], opts: { cwd: '/w' } });
    const search = fakeRun(SESSIONS_SEARCH, SESSIONS_SEARCH_WARNING, ok());
    const s = await readGrokSessions(search.run, 'subscription', { action: 'search', limit: 5, query: 'STATIC', cwd: '/w' });
    expect(s).toMatchObject({ ok: true, count: 1, scope: 'folder' });
  });

  it("grok's first error line is the message", () => {
    expect(grokErrorMessage(USAGE_UNKNOWN_STDERR)).toBe("Session '00000000-0000-4000-8000-000000000000' not found.");
    expect(grokErrorMessage('note\nError: Invalid params: "x"\nmore')).toBe('Invalid params: "x"');
    expect(grokErrorMessage('')).toBeUndefined();
  });
});
