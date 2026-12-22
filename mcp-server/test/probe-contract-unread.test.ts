/**
 * A98 (docs/10, MEASURED 2026-12-23): with grok not on PATH, `probe-contract-drift.mjs --update` replaced the committed
 * snapshot with empty lists (5,942 bytes to 223) and exited 0, and a plain run said "STOP — grok no longer accepts
 * --no-auto-update" and told the maintainer to change src/. A probe that read nothing must keep the baseline, and must not
 * mistake a grok that did not run for one that refused the flag.
 *
 * The script does its work at import, so it is run here as it is, from a copy of scripts/ in a temp folder, `--offline`.
 * No grok runs: either PATH holds none, or the `grok` on it is this node, which refuses `--no-auto-update` (exit 9).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
let root = '';
let snapshot = '';
let committed = '';

beforeEach(() => { writeFileSync(snapshot, committed); });
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'grok-probe-unread-'));
  cpSync(scripts, join(root, 'scripts'), { recursive: true });
  snapshot = join(root, 'scripts', 'contract-snapshot.json');
  committed = readFileSync(snapshot, 'utf8');
  mkdirSync(join(root, 'none'));
  mkdirSync(join(root, 'refuses'));
  if (process.platform === 'win32') copyFileSync(process.execPath, join(root, 'refuses', 'grok.exe'));
  else symlinkSync(process.execPath, join(root, 'refuses', 'grok'));
  mkdirSync(join(root, 'broken'));
  writeFileSync(join(root, 'broken', 'grok'), '#!/bin/sh\necho "config.toml: broken" >&2\nexit 3\n', { mode: 0o755 });
});
afterAll(() => { rmSync(root, { recursive: true, force: true }); });

function probe(path: 'none' | 'refuses' | 'broken', ...args: string[]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH'));
  const r = spawnSync(process.execPath, [join(root, 'scripts', 'probe-contract-drift.mjs'), '--offline', ...args], {
    env: { ...env, PATH: join(root, path) }, cwd: root, encoding: 'utf8', timeout: 30_000,
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const report = (stdout: string) => JSON.parse(stdout) as Record<string, unknown>;

describe('A98 — a probe that could not read grok', () => {
  it.each(['none', 'refuses'] as const)('--update keeps the committed snapshot and fails (%s)', (path) => {
    const r = probe(path, '--update');
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('snapshot NOT written');
    expect(r.stdout).not.toContain('snapshot written');
    expect(readFileSync(snapshot, 'utf8')).toBe(committed);
  }, 40_000);

  it('writes no first snapshot either', () => {
    rmSync(snapshot);
    expect(probe('none').code).toBe(1);
    expect(existsSync(snapshot)).toBe(false);
  }, 40_000);

  it('grok that did not run: says so, claims no drift and no lost flag; --strict fails, a plain run does not', () => {
    const plain = probe('none');
    expect(plain.code).toBe(0);
    const j = report(plain.stdout);
    expect(j.drifted).toBeNull();
    expect(j.versionMoved).toBeNull();
    expect(j.flags).toBeNull();
    expect(j.subcommands).toBeNull();
    expect(j.models).toBeNull();
    expect(j.requiredFlag).toMatchObject({ accepted: null, lost: false });
    expect((j.requiredFlag as { reason: string }).reason).toContain('ENOENT');
    expect(plain.stderr).toContain('NOT MEASURED');
    expect(plain.stderr).not.toContain('no longer accepts');
    expect(plain.stderr).not.toContain('CONTRACT DRIFT');
    expect(probe('none', '--strict').code).toBe(1);
  }, 60_000);

  // win32 starts no script without a shell, and no exe there fails without naming the option it was given.
  it.skipIf(process.platform === 'win32')('grok that failed for a reason of its own is not a refused flag', () => {
    const r = probe('broken');
    expect(r.code).toBe(0);
    const j = report(r.stdout);
    expect(j.drifted).toBeNull();
    expect(j.requiredFlag).toMatchObject({ accepted: null, lost: false, reason: 'grok exited 3 — config.toml: broken' });
    expect(r.stderr).not.toContain('no longer accepts');
  }, 40_000);

  it('grok that refused the flag: still the STOP and a drift, with no list of "removed" names', () => {
    const r = probe('refuses', '--strict');
    expect(r.code).toBe(1);
    const j = report(r.stdout);
    expect(j.drifted).toBe(true);
    expect(j.requiredFlag).toMatchObject({ accepted: false, lost: true });
    expect((j.requiredFlag as { reason: string }).reason).toContain('grok exited 9');
    expect(j.flags).toBeNull();
    expect(j.subcommands).toBeNull();
    expect(r.stderr).toContain('STOP — grok no longer accepts --no-auto-update');
    expect(r.stderr).not.toContain('NOT MEASURED');
  }, 40_000);
});
