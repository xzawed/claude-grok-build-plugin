/**
 * A114 (docs/10, MEASURED 2026-12-23): secrets of well-known shapes that reached ~/.grok-build/history.jsonl as they are. The
 * values below are made up, and put together at run time so that no scanner takes this file for a leak.
 */
import { describe, it, expect } from 'vitest';
import { redactSecrets } from '../src/history.js';

const join = (...parts: string[]): string => parts.join('');
const basic = (pair: string): string => Buffer.from(pair, 'utf8').toString('base64');
const BODY = 'Ab1xY9zQ7mK2pL4nR8tV'; // 20 characters

describe('A114 — a short `Basic` credential is read by what it decodes to', () => {
  it.each(['a:pw1', 'u:p', 'bob:hunter2', 'admin:letmein', ':only-a-password', ':pw123456', 'kim:비밀번호'])('%s', (pair) => {
    const value = basic(pair);
    expect(redactSecrets(`curl -H "Authorization: Basic ${value}" https://example.com`))
      .toBe('curl -H "Authorization: Basic <redacted>" https://example.com');
    expect(redactSecrets(`authorization: basic ${value}. Then`)).toBe('authorization: basic <redacted>. Then');
  });
  it.each([
    'the Authorization header uses Basic auth in staging', 'Basic authentication is off', 'move them to the Basic plan',
    // These four decode to text with a colon: measured over every word of this repository.
    'Basic Only, Basic Older', 'Basic 2506', 'Basic Oidc support', 'Basic Orchestrator, Basic compilerOptions', 'Basic information, Basic settings and Basic usage', `Basic ${basic('no colon here')}`,
  ])('leaves alone: %s', (line) => {
    expect(redactSecrets(line)).toBe(line);
  });
});

describe('A114 — a token in the user place of a URL', () => {
  const token = 'x0a1b2c3d4e5f6a7b8c9';
  it.each([
    [`https://${token}@git.example.com/r.git`, 'https://<redacted>@git.example.com/r.git'],
    [`https://${token}:@api.example.com/v1`, 'https://<redacted>:@api.example.com/v1'],
    [`https://${token}:x-oauth-basic@git.example.com/r`, 'https://<redacted>:<redacted>@git.example.com/r'],
  ])('%s', (line, want) => {
    expect(redactSecrets(`clone ${line} now`)).toBe(`clone ${want} now`);
  });
  it.each([
    'ssh://git@example.com:22/org/repo.git', 'https://deploy2024@example.com/x', 'https://my-service-2024@example.com/x', 'https://continuous-integration-bot@example.com/x', 'see https://example.com/@scope/pkg-1234567890abcdef',
    'https://example.com/a1b2c3d4e5f6a7b8c9d0e1f2?to=me@example.com',
  ])('leaves alone: %s', (line) => {
    expect(redactSecrets(line)).toBe(line);
  });
  it('keeps the user name beside a masked password', () => {
    expect(redactSecrets('postgres://app:S3cr3tPassw0rdZ@db.internal/prod')).toBe('postgres://app:<redacted>@db.internal/prod');
  });
});

describe('A114 — tokens that name themselves by their prefix', () => {
  it.each([
    ['Slack app token', join('xa', 'pp-1-A0123456789-1234567890123-', 'a1b2c3d4'.repeat(8))],
    ['Slack refresh token', join('xo', 'xe-1-', 'Ab1'.repeat(12))],
    ['Google access token', join('ya', '29.a0', BODY, '-', BODY)],
    ['Google client secret', join('GOC', 'SPX-', BODY, '_Ab1-xYz')],
    ['GitLab token', join('gl', 'pat-', BODY)],
    ['GitLab routable token', join('gl', 'pat-', BODY, BODY, '.01.', '0a1b2c3d4')],
    ['Stripe restricted key, live', join('rk', '_live_', BODY)],
    ['Stripe restricted key, test', join('rk', '_test_', BODY)],
    ['webhook secret', join('wh', 'sec_', BODY, '/+', BODY, '=')],
    ['Hugging Face token', join('h', 'f_', 'AbCdEfGhIj'.repeat(3), '12Ab')],
    ['SendGrid key', join('S', 'G.', BODY, 'aa', '.', BODY, BODY, '_-a')],
    ['AWS temporary key id', join('AS', 'IA', 'ABCDEFGHIJ012345')],
  ])('%s', (_label, token) => {
    expect(redactSecrets(`run it with ${token} now`)).toBe('run it with <redacted> now');
  });
  it.each([
    'call hf_hub_download and hf_transfer', 'load hf_model_v2_config', 'rename rk_live_mode and whsec_verify', 'the glpat- prefix and the xapp-level option',
    'SG.UI.Components.Buttons', 'ya29. is how they start', 'ASIAPACIFIC region', 'GOCSPX- is the prefix',
  ])('leaves alone: %s', (line) => {
    expect(redactSecrets(line)).toBe(line);
  });
});

describe('A114 — the new rules are linear too', () => {
  it.each([
    ['Basic Basic …', 'Basic '], ['Basic and one long run', 'QUFB'], ['://://…', '://'], ['://a://a…', '://a'], ['://a:://a:…', '://a:'],
    ['glpat-glpat-…', 'glpat-'], ['glpat-…..…', '.'], ['xapp-xapp-…', 'xapp-'], ['SG.SG.…', 'SG.'], ['SG.a-SG.a-…', 'SG.aaaaaaaaaaaaaaaa-'],
    ['ya29.ya29.…', 'ya29.'], ['hf_hf_…', 'hf_'], ['whsec_whsec_…', 'whsec_'], ['rk_live_rk_live_…', 'rk_live_'],
  ])('%s', (_label, unit) => {
    // The middle of three, on three texts: see the A43 rows in history.test.ts.
    const times = [0, 1, 2].map((n) => {
      const text = `Basic glpat-${BODY} ` + unit.repeat(Math.ceil(128_000 / unit.length) + n);
      const t0 = performance.now();
      redactSecrets(text);
      return performance.now() - t0;
    }).sort((a, b) => a - b);
    expect(times[1]).toBeLessThan(250);
  });
});
