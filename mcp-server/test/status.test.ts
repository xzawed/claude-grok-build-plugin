import { describe, it, expect } from 'vitest';
import { buildStatusSnapshot } from '../src/status.js';
import { summarizeHistory } from '../src/usage.js';
import type { AuthCheckResult } from '../src/types.js';
import type { HistoryEntry } from '../src/history.js';

const authOk: AuthCheckResult = {
  ok: true,
  mode: 'subscription',
  billing: 'subscription',
  serverVersion: '0.2.4',
  message: '구독 세션 파일이 있습니다 — 유효성은 검증하지 않았습니다.',
};

const authBad: AuthCheckResult = {
  ok: false,
  mode: 'subscription',
  billing: 'subscription',
  serverVersion: '0.2.4',
  reason: 'not_logged_in',
  message: '구독 로그인이 필요합니다.',
};

const mk = (over: Partial<HistoryEntry> = {}): HistoryEntry => ({
  ts: '2026-07-25T00:00:00.000Z',
  mode: 'subscription',
  billing: 'subscription',
  status: 'completed',
  cwd: '/p',
  promptPreview: 'x',
  filesChanged: [],
  filesTruncated: false,
  filesCount: 0,
  durationMs: 1,
  ...over,
});

describe('buildStatusSnapshot', () => {
  // The other cases all use one auth answer, so a literal in place of either field passed them.
  it('repeats the auth answer: its billing and its server version', () => {
    const s = buildStatusSnapshot({ ...authOk, mode: 'api', billing: 'metered_api', serverVersion: '9.8.7-test' }, summarizeHistory([]));
    expect([s.mode, s.billing, s.serverVersion]).toEqual(['api', 'metered_api', '9.8.7-test']);
  });

  it('not ready with a past session → no step that needs a login grok does not have', () => {
    const s = buildStatusSnapshot(authBad, summarizeHistory([mk({ sessionId: 'sid-9' })]));
    expect(s.lastSession?.sessionId).toBe('sid-9');
    expect(s.nextSteps.join(' ')).not.toMatch(/resume/i);
  });

  it('not ready → setup next step, no lastSession pressure', () => {
    const usage = summarizeHistory([]);
    const s = buildStatusSnapshot(authBad, usage);
    expect(s.ready).toBe(false);
    expect(s.reason).toBe('not_logged_in');
    expect(s.nextSteps.some((t) => /setup|login/i.test(t))).toBe(true);
    expect(s.totalDelegations).toBe(0);
  });

  // A36 (docs review + Grok's message review, 2026-09-25): with a grokHomeNote the next step used to be
  // "complete grok login" alone, beside a note saying login is not the fix — the value is.
  it('not ready with a grokHomeNote → the note comes first, then setup', () => {
    const s = buildStatusSnapshot(authBad, summarizeHistory([]), undefined, 'GROK_HOME note');
    expect(s.nextSteps[0]).toContain('grokHomeNote');
    expect(s.nextSteps.some((t) => /setup|login/i.test(t))).toBe(true);
    expect(buildStatusSnapshot(authBad, summarizeHistory([])).nextSteps[0]).not.toContain('grokHomeNote');
  });
  // Re-review of the fix commit: the note-first step fired for ANY not-ready answer, so "grok is not
  // installed" or api mode's "no key" led with a note about the session folder. The server's refusal
  // already attaches the note for not_logged_in only; status now follows the same rule.
  it('does not lead with the note when the problem is not the session', () => {
    for (const reason of ['grok_not_installed', 'no_api_key'] as const) {
      const s = buildStatusSnapshot({ ...authBad, reason }, summarizeHistory([]), undefined, 'GROK_HOME note');
      expect(s.nextSteps[0], reason).not.toContain('grokHomeNote');
    }
  });

  it('ready + empty history → tour/delegate first win', () => {
    const s = buildStatusSnapshot(authOk, summarizeHistory([]));
    expect(s.ready).toBe(true);
    expect(s.billing).toBe('subscription');
    expect(s.serverVersion).toBe('0.2.4');
    expect(s.nextSteps.some((t) => /tour|delegate|첫/.test(t))).toBe(true);
  });

  it('ready + history with sessionId → resume + review tips', () => {
    const usage = summarizeHistory([
      mk({ sessionId: 'sid-9', ts: '2026-07-25T01:00:00.000Z' }),
      mk({ status: 'completed', ts: '2026-07-25T02:00:00.000Z', sessionId: 'sid-latest' }),
    ]);
    const s = buildStatusSnapshot(authOk, usage);
    expect(s.totalDelegations).toBe(2);
    expect(s.lastSession?.sessionId).toBe('sid-latest');
    expect(s.nextSteps.some((t) => /resume/i.test(t))).toBe(true);
    expect(s.nextSteps.some((t) => /review/i.test(t))).toBe(true);
    expect(s.usageHeadline).toMatch(/위임/);
    expect(s.billingMismatch).toBeUndefined();
  });

  it('subscription mode + metered history → billingMismatch tip', () => {
    const usage = summarizeHistory([
      mk({ billing: 'subscription', ts: '2026-07-25T01:00:00.000Z' }),
      mk({
        billing: 'metered_api', mode: 'api', status: 'completed',
        ts: '2026-07-25T02:00:00.000Z',
      }),
    ]);
    const s = buildStatusSnapshot(authOk, usage);
    expect(s.billingMismatch).toBe(true);
    expect(s.tips[0]).toMatch(/metered_api/);
    // The tag is billingFor(mode), so a metered entry means GROK_BUILD_AUTH_MODE was api —
    // it can never mean a shell key leaked past the subscription strip.
    expect(s.tips[0]).toMatch(/GROK_BUILD_AUTH_MODE/);
    expect(s.tips[0]).not.toMatch(/샌|우회|override/);
    expect(s.nextSteps.some((t) => /과금|auth-strategy/.test(t))).toBe(true);
  });

  // AUDITED BY GROK 2026-09-22. Claim put to it: "this function can report a state that is not the
  // state the user is actually in." Half of the answer was wrong — Grok said nothing records the
  // mode those past runs used, but `billing` IS billingFor(mode) by construction (absolute
  // principle #1), so a metered row proves the mode was api then, and the tip says exactly that.
  // The tip is accurate and stays.
  //
  // The other half holds. `billingMismatch` is a fact about HISTORY; the nextStep phrased it as a
  // present blocker — "과금 경로를 먼저 정리한 뒤 위임을 재개하세요". A user who already switched
  // back to subscription has nothing to fix, and is told to fix it before resuming. The detection
  // is untouched: docs/10 §C's "4×2 전부 정확" measured the FLAG, not this sentence.
  it('does not tell a user in subscription mode to fix a billing path that is already right', () => {
    const usage = summarizeHistory([
      mk({ billing: 'metered_api', mode: 'api', status: 'completed', ts: '2026-07-25T02:00:00.000Z' }),
    ]);
    const s = buildStatusSnapshot(authOk, usage);
    // The observation is still surfaced — it is genuinely useful and otherwise baffling.
    expect(s.billingMismatch).toBe(true);
    expect(s.tips[0]).toMatch(/metered_api/);
    // But the instruction must not claim the CURRENT path is broken.
    const billingStep = s.nextSteps.find((t) => /과금|auth-strategy/.test(t)) ?? '';
    expect(billingStep).not.toMatch(/재개하세요/);
    expect(billingStep).toMatch(/이력|지난|과거/);
  });

  // v0.2.33: a config.toml per-model key outranks the session (contract §10), so the dashboard's
  // `billing: "subscription"` needs the caveat beside it. The snapshot carries it as given — the
  // wording lives in config-keys.ts, once.
  it('carries a billing caveat beside billing, without touching the rest', () => {
    const caveat = {
      reason: 'config_model_keys' as const,
      configPath: '/fake/.grok/config.toml',
      models: [{ model: 'grok-4.7', via: 'api_key' as const }],
      message: '<stub caveat message>',
    };
    const plain = buildStatusSnapshot(authOk, summarizeHistory([]));
    const withCaveat = buildStatusSnapshot(authOk, summarizeHistory([]), caveat);
    expect(plain.billingCaveat).toBeUndefined();
    expect(withCaveat.billingCaveat).toEqual(caveat);
    expect(withCaveat.billing).toBe('subscription');
    const { billingCaveat: _dropped, ...rest } = withCaveat;
    expect(rest).toEqual(plain);
  });
});
