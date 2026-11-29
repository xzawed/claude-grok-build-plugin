/**
 * Bundle 5 (docs/specs/2026-11-29-read-tools-design.md): the structured reads of grok's own records — a session's usage,
 * the grok home's disk use, a gc preview and the session list. Everything here runs on what grok 1.0.92 printed
 * (read-tools-fixtures.ts), through a fake runGrokCli: no grok is spawned.
 */
import { describe, it, expect } from 'vitest';
import {
  isSessionId, sessionUsageArgs, parseSessionUsage, duArgs, parseDu, gcPreviewArgs, parseGcReport,
  sessionsArgs, parseSessions, grokErrorMessage, readSessionUsage, readGrokDu, previewGrokGc, readGrokSessions,
  sessionsInputProblem, type RunGrokCli, type SessionsRead,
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

/** parseSessions, asserting it read (a cast would hide a failure). */
function readOk(stdout: string, stderr: string, action: 'list' | 'search'): SessionsRead {
  const r = parseSessions(stdout, stderr, action);
  if (!r.ok) throw new Error(`expected a read, got: ${r.message}`);
  return r;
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

  it("a turn's model and byModel are the turn's own, not the session's", () => {
    // Derived from the measured turn: the turn ran on another model, so the session's numbers would be wrong here
    // (pre-merge review, mutants S10 and S11 — the measured turn and session share one model and hid the difference).
    const j = JSON.parse(USAGE_TURN);
    j.turns[0].primaryModelId = 'grok-other';
    j.turns[0].modelUsage = { 'grok-other': j.turns[0].modelUsage['grok-4.7-build'] };
    const r = parseSessionUsage(JSON.stringify(j), 1);
    expect(r).toMatchObject({ ok: true, model: 'grok-other', byModel: { 'grok-other': { modelCalls: 4 } } });
    expect(Object.keys((r as { byModel: object }).byModel)).toEqual(['grok-other']);
  });

  it('byModel is left out when grok printed no modelUsage, and a modelUsage it cannot read fails', () => {
    // The rule of the other reads (pre-merge review): an empty byModel would say "no model ran". Derived shapes — grok
    // 1.0.92 printed modelUsage as an object of full counts.
    const j = JSON.parse(USAGE_SESSION);
    delete j.session.modelUsage;
    const r = parseSessionUsage(JSON.stringify(j));
    expect(r).toMatchObject({ ok: true, modelCalls: 14 });
    expect(r).not.toHaveProperty('byModel');
    const k = JSON.parse(USAGE_SESSION);
    for (const modelUsage of [[], null, 'x', { m: { inputTokens: 1 } }]) {
      expect(parseSessionUsage(JSON.stringify({ ...k, session: { ...k.session, modelUsage } }))).toMatchObject({ ok: false });
    }
  });

  it('usage fails on a scalar it cannot read, and leaves out one grok printed as null (re-check MINOR-2)', () => {
    const j = JSON.parse(USAGE_SESSION);
    const at = (session: object) => JSON.stringify({ ...j, session: { ...j.session, ...session } });
    expect(parseSessionUsage(at({ cachedReadTokens: 'x' }))).toMatchObject({ ok: false });
    expect(parseSessionUsage(at({ primaryModelId: 5 }))).toMatchObject({ ok: false });
    expect(parseSessionUsage(JSON.stringify({ ...j, updatedAt: 5 }))).toMatchObject({ ok: false });
    const m = j.session.modelUsage['grok-4.7-build'];
    expect(parseSessionUsage(at({ modelUsage: { 'grok-4.7-build': { ...m, reasoningTokens: 'x' } } }))).toMatchObject({ ok: false });
    const noModel = parseSessionUsage(at({ primaryModelId: null }));
    expect(noModel).toMatchObject({ ok: true });
    expect(noModel).not.toHaveProperty('model');
  });

  it('a parse failure keeps the end of what grok printed, and a failed run its stderr', async () => {
    expect(parseSessionUsage('not json')).toMatchObject({ ok: false, outputTail: 'not json' });
    const { run } = fakeRun('', USAGE_UNKNOWN_STDERR, ok({ status: 'error', exitCode: 1, stderrTail: USAGE_UNKNOWN_STDERR }));
    expect(await readSessionUsage(run, 'subscription', { sessionId: ID })).toMatchObject({ ok: false, stderrTail: USAGE_UNKNOWN_STDERR });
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
    // Past the safe integers String() prints an exponent ("1e+21"), not a turn number. The tool's schema (zod 4's
    // .int()) already refuses those; this is the read's own check beside it (Grok falsification of bundle 5, row 7).
    expect(await readSessionUsage(run, 'subscription', { sessionId: ID, turn: 1e21 })).toMatchObject({ ok: false });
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
    expect(parseDu('nope')).toMatchObject({ ok: false, outputTail: 'nope' });
  });

  it('du refuses a shape it cannot read rather than reporting it empty', () => {
    // Pre-merge review (MINOR): a non-array worktrees, or dir entries with renamed keys, read as "nothing" before.
    const j = JSON.parse(DU_JSON);
    expect(parseDu(JSON.stringify({ ...j, worktrees: { a: 1 } }))).toMatchObject({ ok: false });
    expect(parseDu(JSON.stringify({ ...j, top_level_dirs: [{ name: 'sessions', size: 5 }] }))).toMatchObject({ ok: false });
    expect(parseDu(JSON.stringify({ ...j, top_level_dirs: 'x' }))).toMatchObject({ ok: false });
    const { worktrees: _gone, ...noWorktrees } = j;
    const r = parseDu(JSON.stringify(noWorktrees));
    expect(r).toMatchObject({ ok: true });
    expect(r).not.toHaveProperty('worktrees');
  });

  it('du leaves out a breakdown grok did not print, and refuses a null one', () => {
    // The worktrees rule for top_level_dirs too: a missing key is left out, not shown as "no folders", and null is not a
    // list (derived shapes — grok 1.0.92 printed both as arrays).
    const j = JSON.parse(DU_JSON);
    const { top_level_dirs: _gone, ...noDirs } = j;
    const r = parseDu(JSON.stringify(noDirs));
    expect(r).toMatchObject({ ok: true, totalBytes: 3134692 });
    expect(r).not.toHaveProperty('topLevelDirs');
    expect(parseDu(JSON.stringify({ ...j, top_level_dirs: null }))).toMatchObject({ ok: false });
    expect(parseDu(JSON.stringify({ ...j, worktrees: null }))).toMatchObject({ ok: false });
  });

  it('du refuses a list where only some entries are readable, or a name that is not a string (re-check mutants R7, R8)', () => {
    const j = JSON.parse(DU_JSON);
    expect(parseDu(JSON.stringify({ ...j, top_level_dirs: [{ name: 'sessions', bytes: 1 }, { name: 'docs', size: 2 }] }))).toMatchObject({ ok: false });
    expect(parseDu(JSON.stringify({ ...j, top_level_dirs: [{ name: 5, bytes: 1 }] }))).toMatchObject({ ok: false });
  });

  it('du fails on a scalar it cannot read, and leaves out one grok printed as null (re-check MINOR-2)', () => {
    const j = JSON.parse(DU_JSON);
    for (const [k, v] of [['schema_version', '3'], ['grok_home', 5], ['root_files_bytes', 'x'], ['registry', 7]] as const) {
      expect(parseDu(JSON.stringify({ ...j, [k]: v })), k).toMatchObject({ ok: false });
    }
    const r = parseDu(JSON.stringify({ ...j, registry: null, schema_version: null }));
    expect(r).toMatchObject({ ok: true });
    expect(r).not.toHaveProperty('registry');
    expect(r).not.toHaveProperty('schemaVersion');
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
    // Without grok's dry-run line the counts are not shown as a preview at all (pre-merge review, MINOR).
    expect(parseGcReport(GC_DRY_RUN.replace('Dry run: no changes made.\n', ''))).toMatchObject({ ok: false });
    expect(parseGcReport('something else')).toMatchObject({ ok: false });
    // The dry-run line alone, with no count line under it, is not a report either (its own rule — a mutant survived
    // while the banner check failed every other case first).
    expect(parseGcReport('Dry run: no changes made.\nGC report:\n')).toMatchObject({ ok: false });
  });

  it('the gc preview needs all three counts, each once and plain (re-check MINOR-2)', () => {
    // grok 1.0.92 printed all three. A count it cannot read, a missing or renamed one, or a second report would drop a
    // number or show the wrong one.
    for (const [from, to] of [
      ['  Expired worktrees removed: 0\n', ''],
      ['  Expired worktrees removed: 0\n', '  Expired worktrees removed: 2 (1 in use)\n'],
      ['  Expired worktrees removed: 0\n', '  Expired worktrees to remove: 3\n'],
      ['  Dead records removed:      0\n', '  Dead records removed:      1,234\n'],
    ]) {
      const text = GC_DRY_RUN.replace(from, to);
      expect(text, 'fixture changed').not.toBe(GC_DRY_RUN);
      expect(parseGcReport(text), JSON.stringify(to)).toMatchObject({ ok: false });
    }
    expect(parseGcReport(`${GC_DRY_RUN}GC report:\n  Expired worktrees removed: 5\n`)).toMatchObject({ ok: false });
    // The failure keeps what grok printed (re-check mutant R10).
    expect(parseGcReport('no banner here')).toMatchObject({ ok: false, outputTail: 'no banner here' });
  });

  it('lines of no measured kind in the gc report ride along, so the counts are not taken for all of it (re-check 2, MINOR-A)', () => {
    const r = parseGcReport(`${GC_DRY_RUN}  Orphaned worktrees removed: 4\nError: registry locked; report incomplete\n`);
    expect(r).toMatchObject({
      ok: true, deadRecords: 0, expiredWorktrees: 0, skippedGuarded: 0,
      unparsedLines: ['Orphaned worktrees removed: 4', 'Error: registry locked; report incomplete'],
    });
    // The measured report has none: its heading and count lines are all of a measured kind.
    expect(parseGcReport(GC_DRY_RUN)).not.toHaveProperty('unparsedLines');
    // Only those exact lines are left out — not every line that starts like them (re-check 3, mutants Y6 and Y7). The
    // first is what a preview is for.
    expect(parseGcReport(`${GC_DRY_RUN}Dry run: 3 worktrees would be removed\nGC report (legacy registry):\n`)).toMatchObject({
      ok: true, unparsedLines: ['Dry run: 3 worktrees would be removed', 'GC report (legacy registry):'],
    });
    // Cut at 20, with the count.
    const many = parseGcReport(`${GC_DRY_RUN}${Array.from({ length: 25 }, (_, i) => `  Would remove: C:\\wt\\${i}`).join('\n')}\n`);
    expect(many).toMatchObject({ ok: true, unparsedLineCount: 25 });
    expect((many as { unparsedLines: string[] }).unparsedLines).toHaveLength(20);
  });

  it('a coloured gc report is read through (re-check mutants R3, R4)', () => {
    const ESC = String.fromCharCode(27);
    const coloured = GC_DRY_RUN.replace('Dry run: no changes made.', `${ESC}[1mDry run: no changes made.${ESC}[0m`)
      .replace('Expired worktrees removed: 0', `Expired worktrees removed: ${ESC}[32m4${ESC}[0m`);
    expect(parseGcReport(coloured)).toMatchObject({ ok: true, dryRun: true, deadRecords: 0, expiredWorktrees: 4, skippedGuarded: 0 });
  });

  it('the age bounds hold in the read itself: above 0, and 36500 days at most (re-check mutants R11, R24)', async () => {
    const zero = fakeRun(GC_DRY_RUN, '', ok());
    expect(await previewGrokGc(zero.run, 'subscription', { cwd: '/w', maxAgeDays: 0 })).toMatchObject({ ok: false });
    expect(zero.calls).toHaveLength(0);
    const cap = fakeRun(GC_DRY_RUN, '', ok());
    expect(await previewGrokGc(cap.run, 'subscription', { cwd: '/w', maxAgeDays: 36500 })).toMatchObject({ ok: true });
    expect(cap.calls[0].args).toEqual(['worktree', 'gc', '--dry-run', '--max-age', '876000h']);
  });

  it('the gc preview defaults to 7 days', async () => {
    const { run, calls } = fakeRun(GC_DRY_RUN, '', ok());
    await previewGrokGc(run, 'subscription', { cwd: '/w' });
    expect(calls[0].args).toEqual(['worktree', 'gc', '--dry-run', '--max-age', '168h']);
  });

  it('runs both through runGrokCli in the given folder', async () => {
    const du = fakeRun(DU_JSON, '', ok());
    expect(await readGrokDu(du.run, 'subscription', { cwd: '/w' })).toMatchObject({ ok: true, schemaVersion: 3 });
    expect(du.calls[0]).toMatchObject({ args: ['du', '--json'], opts: { cwd: '/w' } });
    const gc = fakeRun(GC_DRY_RUN, '', ok());
    expect(await previewGrokGc(gc.run, 'subscription', { cwd: '/w', maxAgeDays: 7 })).toMatchObject({ ok: true, dryRun: true });
    expect(gc.calls[0]).toMatchObject({ args: ['worktree', 'gc', '--dry-run', '--max-age', '168h'], opts: { cwd: '/w' } });
  });

  it('an age past 36500 days is refused before running — hours that large print as an exponent', async () => {
    // max_age_days is z.number().positive(), which takes 1e19 and 1e300 (measured with zod 4.6.7): 24 × 1e300 hours
    // would reach grok as "2.4e+301h". Found while answering the Grok falsification of bundle 5 (its row 7, for turn).
    const { run, calls } = fakeRun(GC_DRY_RUN, '', ok());
    for (const d of [36501, 1e19, 1e300]) {
      expect(await previewGrokGc(run, 'subscription', { cwd: '/w', maxAgeDays: d }), String(d)).toMatchObject({ ok: false });
    }
    expect(calls).toHaveLength(0);
    expect(gcPreviewArgs(36500)).toEqual(['worktree', 'gc', '--dry-run', '--max-age', '876000h']);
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
    expect(sessionsArgs('list', { limit: 5, all: false })).toEqual(['sessions', 'list', '-n', '5']);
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
    expect(parseSessions(SESSIONS_LIST_HERE, SESSIONS_LIST_CLOUD_WARNING, 'list')).toEqual({
      ok: true,
      count: 1,
      sessions: [{ id: ID, lines: [`${ID}  2026-11-28  2026-11-28  local       Payment 402 reason and caveat analysis`] }],
      warnings: ["warning: couldn't list cloud sessions: session search failed: 404 Not Found"],
    });
    expect(readOk(SESSIONS_LIST_ALL, '', 'list').sessions.map((s) => s.id)).toEqual([ID, 'd27104fb-abd1-4839-a6bb-fda1fea8b40f']);
    expect(parseSessions(SESSIONS_LIST_EMPTY, '', 'list')).toEqual({ ok: true, count: 0, sessions: [], warnings: [] });
  });

  it('a search entry keeps its indented summary and excerpt lines, not the total', () => {
    const r = readOk(SESSIONS_SEARCH, SESSIONS_SEARCH_WARNING, 'search');
    expect(r.count).toBe(1);
    expect(r.sessions[0].id).toBe(ID);
    expect(r.sessions[0].lines).toEqual([
      `${ID} (score: 0.00)  Nov 29,  4:55am`,
      '  Payment 402 reason and caveat analysis',
      "   … I'll read the given source ranges and fixtures and trace each claim [statically], without running commands or … ",
    ]);
    expect(r.warnings).toEqual(['warning: remote session search failed: session search failed: 404 Not Found']);
    expect(parseSessions(SESSIONS_SEARCH_NONE, '', 'search')).toMatchObject({ count: 0, sessions: [] });
  });

  // Pre-merge review (MAJOR): a table this parser cannot read must not come back as "no sessions". The shapes below are
  // derived from the measured output — indented rows, a colour code around the id, a search entry indented — none of them
  // seen from grok 1.0.92, which is the point: grok updates itself.
  it('a table it cannot read is a failure, not an empty list', () => {
    const indented = SESSIONS_LIST_HERE.replace(`\n${ID}`, `\n  ${ID}`);
    expect(parseSessions(indented, '', 'list')).toMatchObject({ ok: false });
    const searchIndented = SESSIONS_SEARCH.replace(ID, `  ${ID}`);
    expect(parseSessions(searchIndented, '', 'search')).toMatchObject({ ok: false });
    // An id followed by a letter is a longer token, not a session line (mutant S7).
    expect(parseSessions(`${ID}x  2026-11-28  local  s\n`, '', 'list')).toMatchObject({ ok: false });
    // The empty-list line does not excuse a line of no measured kind beside it (mutant N1).
    expect(parseSessions('No sessions found.\nsomething grok 1.0.92 never printed\n', '', 'list')).toMatchObject({ ok: false });
    // The failure keeps the end of what grok printed (re-check mutant R9).
    expect(parseSessions('garbage grok printed\n', '', 'list')).toMatchObject({ ok: false, outputTail: 'garbage grok printed\n' });
  });

  it('a Total above 0 with nothing read is a failure on its own', () => {
    // Only the total, no other line: the mutation check found no test isolating this rule (its mutant N2 survived).
    expect(parseSessions('\nTotal: 2\n', '', 'search')).toMatchObject({ ok: false });
  });

  it("each action's own measured empty output is an empty list, and only that one (re-check NIT 4)", () => {
    // list -n 0 and a folder with no sessions printed "No sessions found."; a search with no match printed "Total: 0".
    expect(parseSessions(SESSIONS_LIST_EMPTY, '', 'list')).toEqual({ ok: true, count: 0, sessions: [], warnings: [] });
    expect(parseSessions(SESSIONS_SEARCH_NONE, '', 'search')).toEqual({ ok: true, count: 0, sessions: [], warnings: [], total: 0 });
    // The other action's empty output was never measured for this one: a list does not print a total, nor a search the
    // empty-list line.
    expect(parseSessions(SESSIONS_SEARCH_NONE, '', 'list')).toMatchObject({ ok: false });
    expect(parseSessions(SESSIONS_LIST_EMPTY, '', 'search')).toMatchObject({ ok: false });
    expect(parseSessions('No sessions found.\nTotal: 0\n', '', 'search')).toMatchObject({ ok: false });
    expect(parseSessions('No sessions found.\nTotal: 0\n', '', 'list')).toMatchObject({ ok: false });
    // Only that exact line (re-check mutant R15).
    expect(parseSessions('No sessions found in the cloud index.\n', '', 'list')).toMatchObject({ ok: false });
    // A list never carries a total, and a search has no table lines.
    expect(readOk(`${SESSIONS_LIST_HERE}Total: 1\n`, '', 'list')).not.toHaveProperty('total');
    expect(readOk(`${SESSIONS_SEARCH}(no label)\n`, '', 'search').unparsedLines).toEqual(['(no label)']);
  });

  it('only the measured spelling of the total counts: one space, then a plain number (Grok round 3, F1)', () => {
    // "Total:0", "Total: 00" and other spellings of zero came back as an empty list; only "Total: 0" was measured.
    for (const t of ['Total:0', 'Total: 00', 'Total:\t0', 'Total:   0', 'Total: 000000000', 'Total: 0 (cloud search failed)']) {
      expect(parseSessions(`\n${t}\n`, '', 'search'), t).toMatchObject({ ok: false });
    }
    // Beside entries such a line rides along, and the total is left out rather than guessed.
    const r = readOk(SESSIONS_SEARCH.replace('Total: 1', 'Total:1'), '', 'search');
    expect(r).toMatchObject({ count: 1, unparsedLines: ['Total:1'] });
    expect(r).not.toHaveProperty('total');
  });

  it('a header or a group label with no row under it is a failure — no measured empty output has one', () => {
    // grok 1.0.92 printed the header and "(no label)" only above rows. A folder with no sessions printed "No sessions
    // found." (measured), so a table whose rows all vanished is not "no sessions" (design §3).
    const headerOnly = SESSIONS_LIST_HERE.slice(0, SESSIONS_LIST_HERE.indexOf(`\n${ID}`) + 1);
    expect(headerOnly).toMatch(/SESSION ID[^\n]*\n$/);
    expect(parseSessions(headerOnly, '', 'list')).toMatchObject({ ok: false });
    expect(parseSessions('\n(no label)\n', '', 'list')).toMatchObject({ ok: false });
    // Nor does an empty-list line beside them make it empty (mutant N10).
    expect(parseSessions('(no label)\nNo sessions found.\n', '', 'list')).toMatchObject({ ok: false });
  });

  it('beside rows, only the measured header and "(no label)" are table lines; any other line rides along (re-check MINOR-1)', () => {
    const r = readOk(`${SESSIONS_LIST_ALL}(18 more sessions not shown; raise -n)\n(cloud sessions unavailable: token expired)\n`, '', 'list');
    expect(r).toMatchObject({ count: 2, unparsedLines: ['(18 more sessions not shown; raise -n)', '(cloud sessions unavailable: token expired)'] });
    // A header with other columns is not the measured one — nor is one with a column more (re-check 2, NIT 1 — X17).
    const other = readOk(SESSIONS_LIST_HERE.replace('SOURCE      SUMMARY', 'SOURCE      LABEL'), '', 'list');
    expect(other.unparsedLines).toEqual([expect.stringMatching(/^SESSION ID +CREATED +UPDATED +SOURCE +LABEL$/)]);
    const wider = readOk(SESSIONS_LIST_HERE.replace('SOURCE      SUMMARY', 'SOURCE      SUMMARY  FOLDER'), '', 'list');
    expect(wider.unparsedLines).toEqual([expect.stringMatching(/ SUMMARY +FOLDER$/)]);
    // The measured header with other spacing is still the header.
    expect(readOk(SESSIONS_LIST_HERE.replace(/SESSION ID +CREATED/, 'SESSION ID  CREATED'), '', 'list')).not.toHaveProperty('unparsedLines');
    // The empty-list line beside rows contradicts them: shown, not dropped.
    expect(readOk(`${SESSIONS_LIST_HERE}No sessions found.\n`, '', 'list')).toMatchObject({ count: 1, unparsedLines: ['No sessions found.'] });
  });

  it('an empty stdout is a failure — both measured empty outputs print a line saying so', () => {
    // No line broke the rule, so nothing read once passed as "no sessions".
    for (const action of ['list', 'search'] as const) {
      expect(parseSessions('', '', action)).toMatchObject({ ok: false });
      expect(parseSessions('\n\n', '', action)).toMatchObject({ ok: false });
    }
    expect(parseSessions('', SESSIONS_LIST_CLOUD_WARNING, 'list')).toMatchObject({ ok: false });
  });

  it('a second Total is a line of no measured kind, not a new total', () => {
    // 1.0.92 printed one. Read as a new total, "Total: 3" then "Total: 0" came back as an empty list.
    expect(parseSessions('\nTotal: 3\nTotal: 0\n', '', 'search')).toMatchObject({ ok: false });
    expect(parseSessions(`${SESSIONS_SEARCH}Total: 7\n`, '', 'search')).toMatchObject({ ok: true, count: 1, total: 1, unparsedLines: ['Total: 7'] });
  });

  it('a colour code around the id is read through', () => {
    const ESC = String.fromCharCode(27);
    const coloured = SESSIONS_LIST_HERE.replace(`${ID}  2026`, `${ESC}[1m${ID}${ESC}[0m  2026`);
    const r = parseSessions(coloured, '', 'list');
    expect(r).toMatchObject({ ok: true, count: 1 });
    expect((r as { sessions: { id: string; lines: string[] }[] }).sessions[0]).toEqual({
      id: ID, lines: [`${ID}  2026-11-28  2026-11-28  local       Payment 402 reason and caveat analysis`],
    });
  });

  it('a line it does not know rides along, and is not dropped', () => {
    const r = parseSessions(`${SESSIONS_LIST_ALL}3 cloud sessions from other folders hidden; use --all\n`, '', 'list');
    expect(r).toMatchObject({ ok: true, count: 2, unparsedLines: ['3 cloud sessions from other folders hidden; use --all'] });
  });

  it('a cut list of unknown lines says how many there were (re-check NIT 3, mutant R6)', () => {
    const extra = Array.from({ length: 25 }, (_, i) => `note ${i}`).join('\n');
    const r = readOk(`${SESSIONS_LIST_HERE}${extra}\n`, Array.from({ length: 22 }, (_, i) => `log ${i}`).join('\n'), 'list');
    expect(r.unparsedLines).toHaveLength(20);
    expect(r).toMatchObject({ unparsedLineCount: 25, otherStderrCount: 22 });
    expect(r.otherStderr).toHaveLength(20);
    // Under the cap, no count: every line is there.
    expect(readOk(`${SESSIONS_LIST_HERE}note\n`, 'log', 'list')).not.toHaveProperty('unparsedLineCount');
  });

  it("search's Total is kept, and an entry ends before it", () => {
    const tight = SESSIONS_SEARCH.replace('\n\nTotal: 1', '\nTotal: 1');
    const r = parseSessions(tight, '', 'search');
    expect(r).toMatchObject({ ok: true, count: 1, total: 1 });
    expect((r as { sessions: { lines: string[] }[] }).sessions[0].lines).toHaveLength(3);
  });

  it('warning: lines become warnings; other stderr lines ride along in otherStderr (re-check MINOR-3)', () => {
    const r = readOk(SESSIONS_LIST_HERE, `debug: started\n${SESSIONS_LIST_CLOUD_WARNING}trace\n`, 'list');
    expect(r.warnings).toEqual(["warning: couldn't list cloud sessions: session search failed: 404 Not Found"]);
    expect(r.otherStderr).toEqual(['debug: started', 'trace']);
    // A reworded 401 warning is not lost: it is shown, so the sign-in advice can still be given.
    const reworded = readOk(SESSIONS_LIST_HERE, "WARN couldn't list cloud sessions: Your auth token is invalid or expired.\n", 'list');
    expect(reworded).toMatchObject({ warnings: [], otherStderr: ["WARN couldn't list cloud sessions: Your auth token is invalid or expired."] });
    // Colour codes are taken off stderr too (re-check mutant R2).
    const ESC = String.fromCharCode(27);
    expect(readOk(SESSIONS_LIST_HERE, `${ESC}[33m${SESSIONS_LIST_CLOUD_WARNING.trim()}${ESC}[0m\n`, 'list').warnings)
      .toEqual(["warning: couldn't list cloud sessions: session search failed: 404 Not Found"]);
  });

  it('an empty list beside a stderr line of no measured kind is a failure (re-check MINOR-3)', () => {
    // Exit 0, "No sessions found." on stdout, an error on stderr: not a list to call empty.
    expect(parseSessions(SESSIONS_LIST_EMPTY, 'Error: failed to open the sessions index\n', 'list')).toMatchObject({ ok: false });
    expect(parseSessions(SESSIONS_SEARCH_NONE, 'Error: failed to open the sessions index\n', 'search')).toMatchObject({ ok: false });
    // The measured warning beside the measured empty list is still an empty list (contract §18), and it keeps the warning:
    // an empty folder with an expired session says so only there (re-check 2, MINOR-B — mutant X21).
    expect(parseSessions(SESSIONS_LIST_EMPTY, SESSIONS_LIST_CLOUD_WARNING, 'list')).toEqual({
      ok: true, count: 0, sessions: [], warnings: ["warning: couldn't list cloud sessions: session search failed: 404 Not Found"],
    });
    expect(parseSessions(SESSIONS_SEARCH_NONE, SESSIONS_SEARCH_WARNING, 'search')).toEqual({
      ok: true, count: 0, sessions: [], total: 0, warnings: ['warning: remote session search failed: session search failed: 404 Not Found'],
    });
  });

  it("a read that fails on grok's output keeps grok's stderr — a warning there may be why (re-check MINOR-3)", async () => {
    const { run } = fakeRun('garbage\n', SESSIONS_LIST_CLOUD_WARNING, ok({ stderrTail: SESSIONS_LIST_CLOUD_WARNING }));
    expect(await readGrokSessions(run, 'subscription', { action: 'list' }))
      .toMatchObject({ ok: false, stderrTail: SESSIONS_LIST_CLOUD_WARNING });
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
    // A plain list is the folder's (mutant S3), and the result names the folder grok ran in (pre-merge review, MINOR).
    const plain = fakeRun(SESSIONS_LIST_HERE, '', ok({ cwd: '/resolved' }));
    expect(await readGrokSessions(plain.run, 'subscription', { action: 'list' })).toMatchObject({ ok: true, scope: 'folder', cwd: '/resolved' });
  });

  it("grok's first error line is the message", () => {
    expect(grokErrorMessage(USAGE_UNKNOWN_STDERR)).toBe("Session '00000000-0000-4000-8000-000000000000' not found.");
    expect(grokErrorMessage('note\nError: Invalid params: "x"\nmore')).toBe('Invalid params: "x"');
    // clap writes a lowercase prefix (measured: `usage <id> --json`) — mutant S8.
    expect(grokErrorMessage("error: the argument '[SESSION_ID]' cannot be used with '--json'\n\nUsage: grok usage"))
      .toBe("the argument '[SESSION_ID]' cannot be used with '--json'");
    expect(grokErrorMessage('')).toBeUndefined();
  });

  it("grok's error line is read from all of stderr, colour taken off (re-check mutants R5, R12)", async () => {
    const ESC = String.fromCharCode(27);
    expect(grokErrorMessage(`${ESC}[31mError:${ESC}[0m Session 'x' not found.\n`)).toBe("Session 'x' not found.");
    // The error line came first, with 1800 characters after it: the 1000-character tail runGrokCli keeps no longer has it.
    const stderr = `Error: the real reason\n${'noise\n'.repeat(300)}`;
    const { run } = fakeRun('', stderr, ok({ status: 'error', exitCode: 1, stderrTail: stderr.slice(-1000) }));
    const r = await readGrokDu(run, 'subscription', { cwd: '/w' });
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain('the real reason');
  });
});
