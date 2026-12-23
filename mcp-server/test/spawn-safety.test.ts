/**
 * Static spawn/exec contract: grok and git must be argv arrays, never a shell string.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '../src');

function srcFiles(): string[] {
  return readdirSync(srcDir).filter((f) => f.endsWith('.ts')).sort();
}

function readSrc(name: string): string {
  return readFileSync(join(srcDir, name), 'utf8');
}

const NAMED_IMPORT = /import\s*\{([^}]+)\}\s*from\s*'node:child_process'/g;
const childProcessNames = (text: string): string[] =>
  [...text.matchAll(NAMED_IMPORT)].flatMap((m) => m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]));

describe('spawn safety', () => {
  it('source never imports exec or execSync (shell-string injection surface)', () => {
    for (const f of srcFiles()) {
      const text = readSrc(f);
      expect(text, f).not.toMatch(/\bexecSync\b/);
      expect(childProcessNames(text), f).not.toContain('exec');
      // Any other way in (a namespace, a require, a dynamic import) would reach exec without naming it here.
      expect(text.match(/child_process/g)?.length ?? 0, `${f}: only named imports`).toBe([...text.matchAll(NAMED_IMPORT)].length);
    }
  });

  // The first import of a file was the only one read, so an `exec` in a second import passed.
  it('reads every child_process import of a file (positive control)', () => {
    const two = "import { execFile } from 'node:child_process';\nimport { exec as run } from 'node:child_process';";
    expect(childProcessNames(two)).toEqual(['execFile', 'exec']);
  });

  it('git calls are bounded unless a caller says otherwise', () => {
    expect(readSrc('worktree.ts')).toMatch(/export async function runGitBounded\(\s*args: string\[\],\s*timeoutMs: number = GIT_TIMEOUT_MS,/);
  });

  // The file's own docstring says "grok and git must be argv arrays, never a shell string",
  // but the shell:true ban was asserted for delegate.ts alone. Measured: adding shell:true to
  // worktree.ts's execFileAsync left the suite green. Now every source file is checked.
  // A31, MEASURED 2026-09-22: the two patterns below were `/shell:s*true/` and
  // `/shell:s*process.platform/` — the backslash of `\s` had been eaten, so they read as
  // "literal `shell:` then zero-or-more `s`". They matched `shell:true` but NOT the normally
  // formatted `shell: true`, i.e. the repo-wide ban the comment above announces was a no-op for
  // every realistic spelling. The sibling assertion 8 lines down (`/shell:\s*true/`, delegate.ts
  // only) had survived intact, which is what made the two comparable.
  //
  // This is the backslash-folding trap CLAUDE.md warns about, frozen into a committed test: a
  // dead check reads as coverage. The positive control below is the fix that lasts — if these
  // patterns ever stop matching real source spellings again, this test fails instead of passing.
  const SHELL_TRUE = /shell:\s*true/;
  const SHELL_PLATFORM = /shell:\s*process\.platform/;

  it('the shell:true ban actually matches how the code is written (positive control)', () => {
    expect(SHELL_TRUE.test('const r = spawn(cmd, args, { shell: true });')).toBe(true);
    expect(SHELL_TRUE.test('spawn(cmd,args,{shell:true})')).toBe(true);
    expect(SHELL_PLATFORM.test("spawn(c, a, { shell: process.platform === 'win32' })")).toBe(true);
  });

  it('no source file ever passes shell: true', () => {
    for (const f of srcFiles()) {
      expect(readSrc(f), f).not.toMatch(SHELL_TRUE);
      expect(readSrc(f), f).not.toMatch(SHELL_PLATFORM);
    }
  });

  // A39/A41 made the bounded runner a function of its command (`spawnBounded`), so its real exit and
  // timeout behaviour can be tested with node as the child. The property this test pins did not move:
  // production spawns the fixed command `grok`, with an argv array, and no caller supplies another.
  it('defaultSpawn runs the fixed command grok with an argv array', () => {
    const text = readSrc('delegate.ts');
    expect(text).toMatch(/defaultSpawn: SpawnFn = \(args, cwd, env, timeoutMs, signal\) => spawnBounded\('grok', args,/);
    // A68: and every such run is watched for grok beginning an interactive sign-in, in the log of the home it runs with —
    // and for its caller withdrawing it (A106).
    expect(text).toMatch(/spawnBounded\('grok', args, cwd, env, timeoutMs,\s+EXIT_GRACE_MS, \{ \.\.\.defaultSpawnWatch\(env, cwd\), signal \}\)/);
    expect(text).toMatch(/spawn\(command, args, \{/);
    expect(text).not.toMatch(/shell:\s*true/);
    for (const f of srcFiles()) {
      for (const m of readSrc(f).matchAll(/(?<!function )spawnBounded\(\s*([^,\s]+)/g)) {
        expect(m[1], `${f}: spawnBounded must only ever be given the literal 'grok'`).toBe("'grok'");
      }
    }
  });

  // This wrapper is headless-only: every prompt reaches grok as -p/--prompt-file argv, never
  // stdin. Leaving stdin as a live pipe means a grok confirmation prompt (`memory clear`'s
  // "Are you sure? [y/N]") blocks until the timeout kills it — measured 1.0.5: 20s of nothing,
  // then a timeout, and the command had done nothing. With stdin on /dev/null the prompt hits EOF
  // and grok fails fast instead. (Measured 2026-09-30, contract §9: `plugin install` (1.0.44) and Linux
  // `doctor fix ssh-wrap` (1.0.41/1.0.44) do not prompt headless — they exit 1 with guidance; with nothing
  // to fix, `doctor fix` exits 0.)
  it('defaultSpawn gives grok no stdin, so a confirmation prompt cannot hang the call', () => {
    expect(readSrc('delegate.ts')).toMatch(/stdio:\s*\['ignore',\s*'pipe',\s*'pipe'\]/);
  });

  // The grok-installed probe was the only unbounded spawn in src/, and it runs before every
  // gated call. `where.exe` walks all of PATH even after a match, so one unreachable UNC or
  // mapped-drive entry stalled it ~21s each time.
  it('bounds the grok-installed probe with a timeout and a maxBuffer', () => {
    const auth = readSrc('auth.ts');
    expect(auth).toMatch(/PROBE_TIMEOUT_MS/);
    expect(auth).toMatch(/timeout: PROBE_TIMEOUT_MS, maxBuffer: PROBE_MAX_BUFFER/);
    // both platform branches must carry the bounds
    expect(auth.match(/probeBounds/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it('git helpers use execFile with an argv array, not a shell string', () => {
    expect(readSrc('delegate.ts')).toMatch(/execFileAsync\(\s*'git',\s*\[/);
    expect(readSrc('worktree.ts')).toMatch(/execFileAsync\('git',\s*args/);
  });

  it('auth.json is existence-checked only — contents are never read', () => {
    const auth = readSrc('auth.ts');
    // The path comes from authFilePath (GROK_HOME-aware, and since A35 resolved against the folder
    // grok will run in when one is given); the credential itself is only ever probed for
    // existence — never opened, logged, or parsed.
    expect(auth).toMatch(/isFile\(authFilePath\(env, baseDir\)\)/);
    expect(auth).toMatch(/grokHome\(env\) : grokHomeFor\(env, baseDir\), 'auth\.json'\)/);
    // Nothing in the file can read one: existsSync and statSync are all it takes from fs. (The two patterns that were here looked for
    // the name "auth.json" inside the call, and a read through authFilePath() has no such name.)
    expect([...auth.matchAll(/^import .*fs.*$/gm)].map((m) => m[0].trim())).toEqual(["import { existsSync, statSync } from 'node:fs';"]);
    expect(auth).not.toMatch(/\bread(File|Sync)|\bopen(Sync)?\(|createReadStream|require\(|\bimport\(/);
  });
});
