/**
 * A116 (docs/10): grok's answer went into the response however long it was, while grok_cli's output has had a ceiling. A long one
 * filled the caller's context — or was refused by it, and the result of the whole run with it.
 */
import { describe, it, expect } from 'vitest';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { buildServer, defaultServerDeps, type ServerDeps } from '../src/server.js';
import { clipAnswer, MAX_ANSWER_CHARS } from '../src/clip-answer.js';
import { PAYMENT_CAVEAT_NOTE } from '../src/delegate.js';
import type { DelegateResult } from '../src/types.js';

const SID = '0190a000-0000-7000-8000-000000000001';
const long = (n: number) => `HEAD ${'x'.repeat(n - 10)} TAIL`;
const base: DelegateResult = { status: 'completed', mode: 'subscription', billing: 'subscription' };

describe('A116 — clipAnswer', () => {
  it('leaves an answer up to the ceiling as it is, the same object', () => {
    const result = { ...base, summary: long(MAX_ANSWER_CHARS), message: 'm' };
    expect(clipAnswer(result)).toBe(result);
    expect(clipAnswer(base)).toBe(base);
  });
  it('keeps the head and the tail of a longer one, and says how long it was and where the rest is', () => {
    const out = clipAnswer({ ...base, summary: long(MAX_ANSWER_CHARS + 1), sessionId: SID });
    expect(out.summary!.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS);
    expect(out.summary!.length).toBeGreaterThan(MAX_ANSWER_CHARS - 200);
    expect(out.summary).toMatch(/^HEAD x+\n\n\[[^\]]+\]\n\nx+ TAIL$/);
    expect(out.summaryTotalChars).toBe(MAX_ANSWER_CHARS + 1);
    expect(out.message).toContain(`/grok:export ${SID}`);
  });
  it('without a session id it names no command that needs one, and it keeps the message that was there', () => {
    const out = clipAnswer({ ...base, summary: long(300_000), message: 'before' });
    expect(out.message).toMatch(/^before /);
    expect(out.message).not.toContain('/grok:export');
    expect(out.summaryTotalChars).toBe(300_000);
  });
  it('a long message and a long verification summary are cut too; only a cut summary has summaryTotalChars', () => {
    const out = clipAnswer({
      ...base, status: 'grok_error', message: long(300_000),
      verification: { summary: long(200_000), checklist: [], remainingRisks: ['r'] },
    });
    expect(out.message!.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS + 400);
    expect(out.message).toMatch(/^HEAD /);
    expect(out.message).toContain(' TAIL');
    expect(out.verification!.summary.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS);
    expect(out.verification!.remainingRisks).toEqual(['r']);
    expect(out).not.toHaveProperty('summaryTotalChars');
  });
  it('one long text is enough, whichever it is', () => {
    const texts = clipAnswer({ ...base, status: 'grok_error', message: long(300_000) });
    expect(texts.message!.length).toBeLessThan(MAX_ANSWER_CHARS + 400);
    const report = clipAnswer({ ...base, summary: 's', verification: { summary: long(300_000), checklist: [], remainingRisks: [] } });
    expect(report.verification!.summary.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS);
    expect(report.summary).toBe('s');
    expect(report.message).toBeDefined();
  });
  it('does not cut a character in half', () => {
    const face = String.fromCodePoint(0x1f600);
    for (const [lead, end] of [['', ''], ['a', ''], ['', 'b'], ['a', 'b']]) {
      const out = clipAnswer({ ...base, summary: lead + face.repeat(MAX_ANSWER_CHARS) + end });
      expect(out.summary).not.toMatch(/\p{Surrogate}/u);
    }
  });
});

describe('A116 — the tools', () => {
  const run = async (name: string, over: Record<string, unknown>) => {
    const deps = {
      ...defaultServerDeps,
      checkAuth: () => ({ ok: true, mode: 'subscription', billing: 'subscription' }), billingCaveat: () => undefined,
      recordDelegation: () => {}, ...over,
    } as unknown as ServerDeps;
    const client = new Client({ name: 'test', version: '0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([buildServer('subscription', deps).connect(b), client.connect(a)]);
    const res = (await client.callTool({ name, arguments: { prompt: 'p', cwd: '/tmp/x' } })) as { isError?: boolean; content: { text: string }[] };
    return { isError: res.isError, out: JSON.parse(res.content[0].text) as DelegateResult & { billingCaveat?: string } };
  };
  it.each(['grok_build_delegate', 'grok_build_plan', 'grok_build_verify'])('%s cuts the response, not what the history reads', async (name) => {
    const summary = long(250_000);
    const recorded: (string | undefined)[] = [];
    const { isError, out } = await run(name, {
      runDelegate: async () => ({ ...base, summary, sessionId: SID }),
      recordDelegation: (_input: unknown, result: DelegateResult) => { recorded.push(result.summary); },
    });
    expect(isError).toBeFalsy();
    expect(out.summary!.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS);
    expect(out.summaryTotalChars).toBe(250_000);
    expect(recorded.map((s) => s === summary)).toEqual([true]);
  });
  it('a billing note stands behind the note on the cut, not in its place', async () => {
    const { out } = await run('grok_build_delegate', {
      billingCaveat: () => 'a model has its own key',
      runDelegate: async () => ({ ...base, status: 'grok_error', summary: long(250_000), message: 'before', paymentRequired: true }),
    });
    expect(out.billingCaveat).toBe('a model has its own key');
    expect(out.message).toMatch(/^before grok의 답이 길어 앞뒤만 실었습니다/);
    expect(out.message!.endsWith(PAYMENT_CAVEAT_NOTE)).toBe(true);
  });
});
