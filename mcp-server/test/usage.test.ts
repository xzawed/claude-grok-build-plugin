import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  summarizeHistory, readHistory, buildUsageInsights, latestResumableSession, normalizeCwd,
} from '../src/usage.js';
import type { HistoryEntry } from '../src/history.js';

const mk = (over: Partial<HistoryEntry> = {}): HistoryEntry => ({
  ts: '2026-07-13T00:00:00.000Z', mode: 'subscription', billing: 'subscription',
  status: 'completed', cwd: '/p', promptPreview: 'do x',
  filesChanged: [], filesTruncated: false, filesCount: 0, durationMs: 1, ...over,
});

describe('summarizeHistory', () => {
  it('aggregates counts by mode/billing/status and special modes + files', () => {
    const s = summarizeHistory([
      mk({ ts: '2026-07-13T00:00:01.000Z', filesCount: 2 }),
      mk({ ts: '2026-07-13T00:00:02.000Z', mode: 'api', billing: 'metered_api', status: 'grok_error' }),
      mk({ ts: '2026-07-13T00:00:03.000Z', plan: true }),
      mk({ ts: '2026-07-13T00:00:04.000Z', check: true, filesCount: 1 }),
      mk({ ts: '2026-07-13T00:00:05.000Z', worktreePath: '/wt', filesCount: 3 }),
    ]);
    expect(s.total).toBe(5);
    expect(s.byMode).toEqual({ subscription: 4, api: 1, unknown: 0 });
    expect(s.byBilling).toEqual({ subscription: 4, metered_api: 1, unknown: 0 });
    expect(s.byStatus).toEqual({ completed: 4, auth_error: 0, timeout: 0, grok_error: 1, cancelled: 0, unknown: 0 });
    expect(s.counts).toEqual({ plan: 1, check: 1, worktree: 1 });
    expect(s.totalFilesChanged).toBe(6);
    expect(s.firstTs).toBe('2026-07-13T00:00:01.000Z');
    expect(s.lastTs).toBe('2026-07-13T00:00:05.000Z');
  });
  it('recent respects limit and is most-recent-first', () => {
    const entries = Array.from({ length: 5 }, (_, i) => mk({ ts: `2026-07-13T00:00:0${i}.000Z`, promptPreview: `p${i}` }));
    const s = summarizeHistory(entries, { limit: 2 });
    expect(s.recent.map((r) => r.promptPreview)).toEqual(['p4', 'p3']);
  });
  it('recent carries sessionId when present on history entries', () => {
    const s = summarizeHistory([
      mk({ ts: '2026-07-13T00:00:01.000Z', sessionId: 'sid-1' }),
      mk({ ts: '2026-07-13T00:00:02.000Z' }),
    ], { limit: 2 });
    expect(s.recent[0].sessionId).toBeUndefined();
    expect(s.recent[1].sessionId).toBe('sid-1');
  });
  it('lastSession is the newest row with sessionId (cwd-aware)', () => {
    const s = summarizeHistory([
      mk({ ts: '2026-07-13T00:00:01.000Z', cwd: '/a', sessionId: 'old' }),
      mk({ ts: '2026-07-13T00:00:02.000Z', cwd: '/b', sessionId: 'other' }),
      mk({ ts: '2026-07-13T00:00:03.000Z', cwd: '/a', sessionId: 'new-a' }),
      mk({ ts: '2026-07-13T00:00:04.000Z', cwd: '/a' }), // no sessionId
    ], { cwd: '/a' });
    expect(s.lastSession?.sessionId).toBe('new-a');
    expect(s.lastSession?.cwd).toBe('/a');
  });
  it('filters by cwd', () => {
    const s = summarizeHistory([mk({ cwd: '/a' }), mk({ cwd: '/b' }), mk({ cwd: '/a' })], { cwd: '/a' });
    expect(s.total).toBe(2);
  });
  it('empty input yields zeros and no timestamps', () => {
    const s = summarizeHistory([]);
    expect(s.total).toBe(0);
    expect(s.byStatus).toEqual({ completed: 0, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 });
    expect(s.firstTs).toBeUndefined();
    expect(s.recent).toEqual([]);
    expect(s.insights.successRatePct).toBeNull();
    expect(s.insights.headline).toMatch(/이력이 없습니다/);
  });
  it('insights report success rate and subscription share', () => {
    const s = summarizeHistory([
      mk({ status: 'completed', billing: 'subscription' }),
      mk({ status: 'completed', billing: 'subscription' }),
      mk({ status: 'grok_error', billing: 'metered_api' }),
      mk({ status: 'timeout', billing: 'subscription' }),
    ]);
    expect(s.insights.successRatePct).toBe(50);
    expect(s.insights.subscriptionBillingPct).toBe(75);
    expect(s.insights.headline).toMatch(/위임 4건/);
    expect(s.insights.tips.length).toBeGreaterThan(0);
    expect(s.insights.tips.join(String.fromCharCode(10))).not.toMatch(/우회|샌 것/);
  });
  it('the all-metered tip names the server setting, never a leaked key', () => {
    // This is the branch whose string changed: metered > 0 AND subscription === 0.
    const tips = summarizeHistory([mk({ billing: 'metered_api', mode: 'api' }), mk({ billing: 'metered_api', mode: 'api' })])
      .insights.tips.join(String.fromCharCode(10));
    expect(tips).toMatch(/metered_api/);
    expect(tips).toMatch(/GROK_BUILD_AUTH_MODE/);
    expect(tips).not.toMatch(/우회|샌 것/);
  });
  it('limit 0 (or negative) yields an empty recent list', () => {
    expect(summarizeHistory([mk(), mk()], { limit: 0 }).recent).toEqual([]);
    expect(summarizeHistory([mk(), mk()], { limit: -3 }).recent).toEqual([]);
  });
});

describe('latestResumableSession', () => {
  it('returns undefined when none have sessionId', () => {
    expect(latestResumableSession([mk(), mk({ sessionId: '' })])).toBeUndefined();
  });
  it('picks newest with non-empty sessionId', () => {
    const h = latestResumableSession([
      mk({ ts: '2026-07-13T00:00:01.000Z', sessionId: 'a' }),
      mk({ ts: '2026-07-13T00:00:02.000Z', sessionId: 'b' }),
    ]);
    expect(h?.sessionId).toBe('b');
  });
  // A53: a run grok never made a session for (a config it could not load, a refused sandbox, a cap before it began) now
  // leaves its row without an id, so /grok:status and /grok:usage offer the session before it — one that exists —
  // instead of the minted id with nothing behind it.
  it('skips the newest row when that run left no session id', () => {
    const h = latestResumableSession([
      mk({ ts: '2026-11-03T00:00:01.000Z', sessionId: 'real-earlier', status: 'completed' }),
      mk({ ts: '2026-11-03T00:00:02.000Z', status: 'grok_error' }),
    ]);
    expect(h?.sessionId).toBe('real-earlier');
  });
});

describe('buildUsageInsights', () => {
  it('empty total has onboarding headline', () => {
    const i = buildUsageInsights({
      total: 0,
      byMode: { subscription: 0, api: 0, unknown: 0 },
      byBilling: { subscription: 0, metered_api: 0, unknown: 0 },
      byStatus: { completed: 0, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 },
      counts: { plan: 0, check: 0, worktree: 0 },
      totalFilesChanged: 0,
    });
    expect(i.successRatePct).toBeNull();
    expect(i.tips.length).toBeGreaterThan(0);
  });
});

describe('readHistory', () => {
  it('parses valid lines and skips malformed ones', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-usage-'));
    const path = join(dir, 'history.jsonl');
    writeFileSync(path, [
      JSON.stringify(mk({ promptPreview: 'a' })),
      'this is not json',
      '',
      JSON.stringify(mk({ promptPreview: 'b' })),
    ].join('\n'), 'utf8');
    const { entries } = readHistory(path);
    expect(entries.map((e) => e.promptPreview)).toEqual(['a', 'b']);
  });
  it('a missing file is an empty history', () => {
    expect(readHistory(join(tmpdir(), 'definitely-missing-xyz', 'h.jsonl'))).toEqual({ entries: [] });
  });
  it('skips non-object JSON lines (null / scalar / array) so the summary never crashes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-usage-'));
    const path = join(dir, 'history.jsonl');
    writeFileSync(path, [
      JSON.stringify(mk({ promptPreview: 'a' })),
      'null',
      '42',
      '[1,2,3]',
      JSON.stringify(mk({ promptPreview: 'b' })),
    ].join('\n'), 'utf8');
    const { entries } = readHistory(path);
    expect(entries.map((e) => e.promptPreview)).toEqual(['a', 'b']);
    expect(() => summarizeHistory(entries, { cwd: '/p' })).not.toThrow();
  });
});

// A40 (docs/10, MEASURED 2026-09-25 through the shipped v0.2.35 bundle): ONE history row whose cwd was
// not a string made grok_build_usage AND grok_build_status fail — isError "Cannot read properties of null
// (reading 'split')" — whenever the caller passed a cwd, which the shipped skills always do. Without a cwd
// the same file summarized fine (total 2), so the damage hid behind the argument. readHistory already
// drops lines that are not objects (above); an object with a wrong-typed FIELD went through.
describe('A40 — a malformed history row cannot take the dashboards down', () => {
  const BAD_VALUES: unknown[] = [null, 42, ['C:/proj'], { dir: 'C:/proj' }, true];

  it.each(BAD_VALUES.map((v) => [JSON.stringify(v), v]))(
    'cwd %s: a cwd-filtered summary skips that row instead of throwing',
    (_label, cwd) => {
      const rows = [mk({ cwd: 'C:/proj' }), { ...mk(), cwd } as unknown as HistoryEntry];
      expect(() => summarizeHistory(rows, { cwd: 'C:/proj' })).not.toThrow();
      expect(summarizeHistory(rows, { cwd: 'C:/proj' }).total).toBe(1);
      expect(() => latestResumableSession(rows, { cwd: 'C:/proj' })).not.toThrow();
    },
  );

  it('the audit payload, read back from disk: two rows, the second with "cwd": null', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-usage-'));
    const path = join(dir, 'history.jsonl');
    const good = {
      ts: '2026-09-25T00:00:00.000Z', cwd: 'C:/proj', mode: 'subscription', billing: 'subscription',
      status: 'completed', promptPreview: 'x', filesChanged: [], durationMs: 1,
    };
    writeFileSync(path, `${JSON.stringify(good)}\n${JSON.stringify({ ...good, cwd: null })}\n`, 'utf8');
    const rows = readHistory(path).entries;
    expect(summarizeHistory(rows).total).toBe(2); // unscoped: the row still happened, as before
    expect(summarizeHistory(rows, { cwd: 'C:/proj' }).total).toBe(1);
  });

  // "Never throws" is the documented promise of summarizeHistory. One field was measured to break it;
  // this pins the promise for every field a row carries, so the next one is not found in the field.
  it('no single wrong-typed field breaks a summary, scoped or not', () => {
    const fields = ['ts', 'cwd', 'mode', 'billing', 'status', 'promptPreview', 'filesChanged', 'filesTruncated',
      'filesCount', 'durationMs', 'sessionId', 'via', 'model', 'totalTokens', 'committed', 'worktreePath'];
    // The last two are what JSON.parse makes of `{"toString":0}` and `[{"toString":1}]`: objects with no
    // callable conversion, which `<` cannot compare (pre-merge review: `ts` threw TypeError).
    const hostile = [JSON.parse('{"toString":0}'), JSON.parse('[{"toString":1}]')];
    for (const field of fields) {
      for (const value of [null, 42, [], {}, true, 'x', ...hostile]) {
        const rows = [mk({ sessionId: 's1' }), { ...mk({ sessionId: 's2' }), [field]: value } as unknown as HistoryEntry];
        for (const opts of [{}, { cwd: '/p' }]) {
          expect(() => summarizeHistory(rows, opts), `${field}=${JSON.stringify(value)} ${JSON.stringify(opts)}`).not.toThrow();
          expect(() => latestResumableSession(rows, opts), `${field}=${JSON.stringify(value)}`).not.toThrow();
        }
      }
    }
  });
});

// A43 (docs/10, MEASURED 2026-09-25): `/\/+$/` backtracked quadratically — 'a' + 64,000 slashes + 'b'
// took 1.8–1.9 s. Paths that long do not occur, but the fix is free and the same pattern family was
// real elsewhere (routing.ts), so this stays pinned with its siblings.
describe('A43 — normalizeCwd trims trailing slashes in linear time', () => {
  it('the measured worst case returns at once and unchanged', () => {
    const s = `a${'/'.repeat(64_000)}b`;
    const t0 = performance.now();
    expect(normalizeCwd(s, 'linux')).toBe(s);
    expect(performance.now() - t0).toBeLessThan(250);
  });
  it('still trims every trailing slash', () => {
    expect(normalizeCwd('/srv/a///', 'linux')).toBe('/srv/a');
    expect(normalizeCwd('/', 'linux')).toBe('');
  });
});

// MEASURED 2026-09-05 on a real 1779-row history: exact string equality on cwd hid 386 rows
// (21.7%). One project carried four spellings, so /grok:status reported 205 or 37 or 28
// delegations for the same directory depending on how the caller spelled it.
describe('cwd filtering across spellings (audit FAIL 2)', () => {
  const rows = (cwds: string[]): HistoryEntry[] =>
    cwds.map((cwd, i) => ({
      ts: `2026-09-0${i + 1}T00:00:00.000Z`,
      cwd,
      status: 'completed',
      mode: 'subscription',
      billing: 'subscription',
      durationMs: 10,
    })) as unknown as HistoryEntry[];

  const spellings = [
    String.raw`f:\DEV\Proj`,
    String.raw`F:\DEV\Proj`,
    'f:/DEV/Proj',
    'F:/DEV/Proj/',
  ];

  it('treats separator, case and trailing slash as the same directory on win32', () => {
    for (const s of spellings) {
      expect(normalizeCwd(s, 'win32')).toBe('f:/dev/proj');
    }
  });

  it('keeps case significant on posix, where two casings are two directories', () => {
    expect(normalizeCwd('/srv/A', 'linux')).not.toBe(normalizeCwd('/srv/a', 'linux'));
    expect(normalizeCwd('/srv/a/', 'linux')).toBe('/srv/a');
  });

  it('counts every spelling of one directory once, whichever the caller passes', () => {
    const entries = rows(spellings);
    for (const asked of spellings) {
      expect(summarizeHistory(entries, { cwd: asked }).total).toBe(spellings.length);
    }
  });

  it('finds a resumable session written under a different spelling', () => {
    const entries = rows([String.raw`f:\DEV\Proj`]).map((e) => ({ ...e, sessionId: 'sess-1' }));
    expect(latestResumableSession(entries, { cwd: 'f:/DEV/Proj/' })?.sessionId).toBe('sess-1');
  });
});

// CI caught this: keying case folding off the HOST made the same history file answer differently
// on Linux than on Windows. A Windows-shaped path is Windows-shaped wherever it is read.
describe('cwd normalization is host-independent', () => {
  it('folds a Windows-shaped path even when running on linux', () => {
    expect(normalizeCwd(String.raw`F:\DEV\Proj`, 'linux')).toBe(normalizeCwd('f:/DEV/Proj', 'linux'));
    expect(normalizeCwd('F:/DEV/Proj/', 'linux')).toBe('f:/dev/proj');
  });
  it('still refuses to fold a POSIX path on linux', () => {
    expect(normalizeCwd('/srv/A', 'linux')).not.toBe(normalizeCwd('/srv/a', 'linux'));
  });
});

// FOUND BY GROK auditing buildUsageInsights (2026-09-22). This function turns a tally into
// sentences a user reads as facts about their own account, and three of them say more than the
// tally supports. `byBilling.unknown` is what makes two of them reachable: `accumulate` has that
// bucket, `readHistory` accepts any plain object without checking `billing`, and the very next
// line of `accumulate` coerces `filesCount` precisely because a "corrupted/hand-edited entry" is
// treated as a live scenario. The file is plain JSONL in the user's home. So the module already
// defends against foreign rows two lines away from where these claims are made.
describe('insights must not claim more than the tally supports', () => {
  const tally = (over: Record<string, unknown> = {}) => ({
    total: 0,
    byMode: { subscription: 0, api: 0, unknown: 0 },
    byBilling: { subscription: 0, metered_api: 0, unknown: 0 },
    byStatus: { completed: 0, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 },
    counts: { plan: 0, check: 0, worktree: 0 },
    totalFilesChanged: 0,
    ...over,
  }) as unknown as Parameters<typeof buildUsageInsights>[0];

  // The A17 fix separated "zero under a filter" from "zero overall" — then asserted the other
  // half anyway. The function is handed the FILTERED tally, so it cannot know another path has
  // anything. A first-ever user running /grok:usage inside a project is told their other history
  // is intact when there is none anywhere. summarizeHistory holds the unfiltered count and simply
  // was not passing it.
  it('does not promise history elsewhere when it was never told there is any', () => {
    const i = buildUsageInsights(tally({ scopedToCwd: 'C:/proj/a' }));
    expect(i.headline).toContain('C:/proj/a');
    expect(i.headline).not.toMatch(/다른 경로의 이력은 그대로 있습니다/);
  });

  it('says how much is elsewhere when it IS told', () => {
    const i = buildUsageInsights(tally({ scopedToCwd: 'C:/proj/a', totalUnscoped: 1858 }));
    expect(i.headline).toContain('1858');
  });

  it('and says the history is empty outright when the whole file is', () => {
    const i = buildUsageInsights(tally({ scopedToCwd: 'C:/proj/a', totalUnscoped: 0 }));
    expect(i.headline).not.toMatch(/다른 경로/);
  });

  // "모든 위임이 종량제입니다" is stated on `metered > 0 && subscription === 0`, which never
  // required metered to be the whole total.
  it('does not say ALL runs were metered while some are unclassified', () => {
    const i = buildUsageInsights(tally({ total: 3, byBilling: { subscription: 0, metered_api: 1, unknown: 2 } }));
    expect(i.tips.join('\n')).not.toContain('모든 위임이 종량제');
  });

  it('still says it when metered really is all of them', () => {
    const i = buildUsageInsights(tally({ total: 2, byBilling: { subscription: 0, metered_api: 2, unknown: 0 } }));
    expect(i.tips.join('\n')).toContain('모든 위임이 종량제');
  });

  // The praise is the fallback when no other tip fired, and it never reads the subscription
  // count. Two unclassified rows reach it with zero subscription runs on record.
  it('does not praise subscription use with no subscription runs on record', () => {
    const i = buildUsageInsights(tally({
      total: 2,
      byBilling: { subscription: 0, metered_api: 0, unknown: 2 },
      byStatus: { completed: 2, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 },
    }));
    expect(i.tips.join('\n')).not.toContain('구독 워커를 잘 쓰고 있습니다');
    expect(i.tips.length).toBeGreaterThan(0);
  });

  it('still praises a clean subscription run', () => {
    const i = buildUsageInsights(tally({
      total: 2,
      byBilling: { subscription: 2, metered_api: 0, unknown: 0 },
      byStatus: { completed: 2, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 },
    }));
    expect(i.tips.join('\n')).toContain('구독 워커를 잘 쓰고 있습니다');
  });
});

describe('an empty SCOPED result is not an empty history (A17)', () => {
  // MEASURED 2026-09-06 through the shipped bundle. With 1858 rows on disk:
  //   grok_build_usage {"cwd":"…/nowhere-at-all"}
  //   -> total 0, "아직 위임 이력이 없습니다. `/grok:setup` 후 샘플 위임으로 첫 성공을 만들어 보세요."
  // Reads as "your history is gone" and sends the user to re-run setup, when the truth is
  // "nothing from THIS directory". The unscoped call in the same second reported 1858.

  it('says the count is scoped when a cwd filter produced it', () => {
    const i = buildUsageInsights({
      total: 0, byMode: { subscription: 0, api: 0, unknown: 0 },
      byBilling: { subscription: 0, metered_api: 0, unknown: 0 },
      byStatus: { completed: 0, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 },
      counts: { plan: 0, check: 0, worktree: 0 },
      totalFilesChanged: 0,
      scopedToCwd: 'C:/proj/a',
    });
    expect(i.headline).toContain('C:/proj/a');
    expect(i.headline).not.toContain('/grok:setup');   // nothing to set up; it is already working
  });

  it('keeps the first-run wording when nothing was filtered', () => {
    const i = buildUsageInsights({
      total: 0, byMode: { subscription: 0, api: 0, unknown: 0 },
      byBilling: { subscription: 0, metered_api: 0, unknown: 0 },
      byStatus: { completed: 0, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 },
      counts: { plan: 0, check: 0, worktree: 0 },
      totalFilesChanged: 0,
    });
    expect(i.headline).toContain('/grok:setup');
  });

  it('summarizeHistory carries the scope through', () => {
    const rows = [
      { ts: '2026-09-01T00:00:00Z', status: 'completed', mode: 'subscription', billing: 'subscription', cwd: 'C:/proj/a' },
    ] as unknown as Parameters<typeof summarizeHistory>[0];
    const miss = summarizeHistory(rows, { cwd: 'C:/proj/elsewhere' });
    expect(miss.total).toBe(0);
    expect(miss.insights.headline).toContain('C:/proj/elsewhere');

    const all = summarizeHistory([] as unknown as Parameters<typeof summarizeHistory>[0], {});
    expect(all.insights.headline).toContain('/grok:setup');
  });

  it('does not touch the non-empty headline', () => {
    const rows = [
      { ts: '2026-09-01T00:00:00Z', status: 'completed', mode: 'subscription', billing: 'subscription', cwd: 'C:/proj/a' },
    ] as unknown as Parameters<typeof summarizeHistory>[0];
    expect(summarizeHistory(rows, { cwd: 'C:/proj/a' }).insights.headline).toContain('위임 1건');
  });
});
