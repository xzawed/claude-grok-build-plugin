import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, statSync, symlinkSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, join, dirname, resolve } from 'node:path';
import {
  createGrokWorktree,
  parseWorktreePorcelain,
  isPathInsideBase,
  removeGrokWorktree,
  applyGrokWorktree,
  listRepoWorktrees,
  diffGrokWorktree,
  runGitBounded,
  pruneGrokWorktrees,
  parseWorktreeOwner,
  isWrapperWorktreeName,
  GIT_TIMEOUT_MS,
  GIT_BULK_TIMEOUT_MS,
  GIT_MAX_BUFFER,
  WORKTREE_DIR_MODE,
} from '../src/worktree.js';
import { HISTORY_DIR_MODE } from '../src/history.js';

describe('createGrokWorktree', () => {
  it('runs `git -C <cwd> worktree add <baseDir>/<name> -b grok/<name> HEAD` and returns the path', async () => {
    const calls: string[][] = [];
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-wt-'));
    const path = await createGrokWorktree('/abs/repo', {
      name: 'fixed', baseDir, runGit: async (a) => { calls.push(a); },
    });
    const expected = join(baseDir, 'fixed');
    expect(path).toBe(expected);
    // a rev-parse pre-check runs first so failure cleanup never deletes a pre-existing branch
    expect(calls.filter((c) => c.includes('worktree'))).toEqual([
      ['-C', '/abs/repo', 'worktree', 'add', expected, '-b', 'grok/fixed', 'HEAD'],
    ]);
  });
  // docs/09 §C deferred item, riding along with the first change that had a real reason.
  // `mkdirSync(baseDir, {recursive:true})` with no mode can create the PARENT ~/.grok-build
  // at 0755 on a fresh install if a worktree call runs before the first history write (which
  // does pass 0700). The dir holds prompt previews, so on a shared POSIX host that is
  // world-readable. Windows ignores the mode bit, hence the platform guard.
  // Runs everywhere: the two plugin-owned dirs share one parent (~/.grok-build), so whichever
  // creates it first decides its permissions. They must agree on the mode.
  it('uses the same restrictive dir mode as the history writer', () => {
    expect(WORKTREE_DIR_MODE).toBe(0o700);
    expect(WORKTREE_DIR_MODE).toBe(HISTORY_DIR_MODE);
  });
  // The behavioural half. Windows ignores POSIX mode bits, so this assertion is only
  // meaningful — and only runs — on Linux/macOS (which is what CI checks).
  it.skipIf(process.platform === 'win32')('creates its base dir 0700, matching history', async () => {
    const parent = mkdtempSync(join(tmpdir(), 'grok-wt-mode-'));
    const baseDir = join(parent, '.grok-build', 'worktrees');
    await createGrokWorktree('/abs/repo', { name: 'fixed', baseDir, runGit: async () => {} });
    expect(statSync(baseDir).mode & 0o777).toBe(WORKTREE_DIR_MODE);
    expect(statSync(join(parent, '.grok-build')).mode & 0o777).toBe(WORKTREE_DIR_MODE);
    rmSync(parent, { recursive: true, force: true });
  });
  it('propagates a git failure (throws)', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-wt-'));
    await expect(createGrokWorktree('/abs/repo', {
      name: 'fixed', baseDir, runGit: async () => { throw new Error('not a git repo'); },
    })).rejects.toThrow();
  });
});

describe('parseWorktreePorcelain', () => {
  it('parses multi-worktree porcelain', () => {
    const text = [
      'worktree /repo',
      'HEAD abc',
      'branch refs/heads/main',
      '',
      'worktree /repo/.grok/wt1',
      'HEAD def',
      'branch refs/heads/grok/wt1',
      '',
    ].join('\n');
    const e = parseWorktreePorcelain(text);
    expect(e).toHaveLength(2);
    expect(e[0].path).toBe('/repo');
    expect(e[1].branch).toBe('refs/heads/grok/wt1');
  });
});

describe('isPathInsideBase', () => {
  it('accepts children of base, rejects base itself and outsiders', () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const child = join(base, 'child');
    mkdirSync(child);
    expect(isPathInsideBase(child, base)).toBe(true);
    expect(isPathInsideBase(base, base)).toBe(false);
    expect(isPathInsideBase(join(tmpdir(), 'other'), base)).toBe(false);
    expect(isPathInsideBase(join(base, '..', 'escaped'), base)).toBe(false);
  });

  // FOUND 2026-09-13 by adversarial review of this function in isolation.
  // The old body wrapped BOTH realpathSync calls in one try/catch, so a failure on either side
  // dropped BOTH to a lexical resolve()+startsWith() comparison. realpathSync throws when the
  // last component does not exist — which is exactly the shape of a path being handed in for
  // removal — and at that moment a symlinked ancestor stopped being resolved. The guard then
  // said "inside" about a path that really lives elsewhere.
  it('resolves symlinked ancestors even when the final component does not exist', () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const outside = mkdtempSync(join(tmpdir(), 'grok-outside-'));
    const link = join(base, 'out');
    try {
      // 'junction' is the Windows form that needs no elevation; 'dir' elsewhere.
      symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
    } catch {
      return; // no symlink privilege here; the POSIX CI job still covers this
    }
    const viaLink = join(link, 'missing-leaf');
    expect(existsSync(viaLink)).toBe(false);   // makes realpathSync(candidate) throw
    expect(isPathInsideBase(viaLink, base)).toBe(false);
  });

  it('still accepts a real child when the final component does not exist', () => {
    // The counterpart of the test above: the fix must not refuse ordinary removals, which
    // routinely name a path whose leaf git has already deleted.
    const base = mkdtempSync(join(tmpdir(), 'grok-base-'));
    expect(isPathInsideBase(join(base, 'not-created-yet'), base)).toBe(true);
  });

  it.skipIf(process.platform !== 'win32')('treats Windows paths that differ only in case as the same path', () => {
    // Also from that review: startsWith() is case-sensitive, so on a case-insensitive
    // filesystem the guard refused a legitimate removal. Safe direction, but still wrong.
    const base = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const child = join(base, 'child');
    mkdirSync(child);
    expect(isPathInsideBase(child.toUpperCase(), base)).toBe(true);
    expect(isPathInsideBase(child, base.toUpperCase())).toBe(true);
  });
});

describe('removeGrokWorktree', () => {
  it('refuses paths outside the worktree base dir', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    let ran = false;
    const r = await removeGrokWorktree('/abs/repo', join(tmpdir(), 'evil-wt'), {
      baseDir,
      // A4: a clean worktree — the dirty probe must find nothing to protect.
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async () => { ran = true; },
    });
    expect(r.ok).toBe(false);
    expect(ran).toBe(false);
    expect(r.message).toMatch(/아래 worktree만/);
  });
  it('removes when path is under base', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      // A4: a clean worktree — the dirty probe must find nothing to protect.
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async (a) => { calls.push(a); },
    });
    expect(r.ok).toBe(true);
    expect(calls[0]).toEqual(['-C', '/abs/repo', 'worktree', 'remove', '--force', wt]);
  });
  it('deletes the grok/<name> branch after removing the worktree', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'grok-mucrybrj-qflfuy');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      // A4: a clean worktree — the dirty probe must find nothing to protect.
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async (a) => { calls.push(a); },
    });
    expect(r.ok).toBe(true);
    expect(calls[0]).toEqual(['-C', '/abs/repo', 'worktree', 'remove', '--force', wt]);
    // -d, not -D: git refuses if the branch holds commits that are not merged, so grok work
    // that was actually committed on the branch is never silently destroyed.
    expect(calls[1]).toEqual(['-C', '/abs/repo', 'branch', '-d', 'grok/grok-mucrybrj-qflfuy']);
    expect(r.branchDeleted).toBe(true);
  });
  // FOUND BY GROK auditing this function (2026-09-22). The caller names a worktree; the function
  // then derives `grok/<basename>` and deletes a branch no argument selected. Being inside baseDir
  // is not proof the directory is ours — this file already says so where prune is defined:
  // "the audit found somebody's own checkout sitting in it — being unrecognisable to git does not
  // make a directory ours to delete". prune acts on that (isWrapperWorktreeName, twice); remove
  // applied it to the DIRECTORY (force/dirty gates) and not to the BRANCH.
  //
  // Narrow but real, and the asymmetry is the argument: the repo already decided ownership has to
  // be checked, then checked it in the less-targeted operation only. `-d` keeps the damage to
  // merged branches; the fix keeps it to branches we made.
  it('does not delete a branch for a directory the wrapper did not create', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    // A person's own checkout, sitting under baseDir. `my-thing` fails GROK_WORKTREE_NAME, as do
    // `grok-build-plugin` and `feature-x` — only the base36-timestamp shape passes.
    const wt = join(baseDir, 'my-thing');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async (a) => { calls.push(a); },
    });
    // Removing the worktree is what the caller asked for and still happens.
    expect(r.ok).toBe(true);
    expect(calls[0]).toEqual(['-C', '/abs/repo', 'worktree', 'remove', '--force', wt]);
    // Nothing else. No branch command may be issued for a name we did not mint.
    expect(calls.filter((c) => c.includes('branch'))).toEqual([]);
    expect(r.branchDeleted).toBeUndefined();
  });

  it('still succeeds when the branch cannot be safely deleted, and says so', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'grok-mucrz01a-unmrgd');
    mkdirSync(wt);
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      // A4: a clean worktree — the dirty probe must find nothing to protect.
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async (a) => {
        if (a.includes('branch')) throw new Error('error: the branch is not fully merged');
        },
    });
    expect(r.ok).toBe(true);
    expect(r.branchDeleted).toBe(false);
    expect(r.message).toMatch(/grok\/grok-mucrz01a-unmrgd/);
  });
  it('does not attempt a branch delete when the worktree removal itself failed', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'grok-fail');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      // A4: a clean worktree — the dirty probe must find nothing to protect.
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async (a) => { calls.push(a); throw new Error('worktree is dirty'); },
    });
    expect(r.ok).toBe(false);
    expect(calls.some((c) => c.includes('branch'))).toBe(false);
  });
});

describe('applyGrokWorktree', () => {
  it('no-ops on empty cached diff; stages in a throwaway index only (A118)', async () => {
    const calls: string[][] = [];
    const staged: (string | undefined)[] = [];
    let appliedToCwd = false;
    const r = await applyGrokWorktree('/abs/repo', '/abs/wt', {
      baseDir: '/abs',
      gitEntryKind: () => 'file',
      captureGit: async (args, opts) => {
        if (args.includes('add')) staged.push(opts?.env?.GIT_INDEX_FILE);
        calls.push(args);
        return { stdout: '', stderr: '' };
      },
      runGit: async (a) => {
        calls.push(a);
        if (a.includes('apply')) appliedToCwd = true;
      },
    });
    expect(r.ok).toBe(true);
    expect(appliedToCwd).toBe(false);
    expect(staged).toEqual([expect.stringContaining('grok-index-')]);
    expect(calls.some((c) => c.includes('reset'))).toBe(false);
    expect(r.message).toMatch(/변경이 없습니다/);
  });
  it('stages a copy (incl. untracked via add -A) and applies the cached patch to cwd', async () => {
    const calls: string[][] = [];
    const reads: { args: string[]; index?: string }[] = [];
    // new-file style patch as produced for previously untracked files after git add -A
    const patch =
      'diff --git a/new.txt b/new.txt\n' +
      'new file mode 100644\n' +
      '--- /dev/null\n' +
      '+++ b/new.txt\n' +
      '@@\n+ok\n';
    const r = await applyGrokWorktree('/abs/repo', '/abs/wt', {
      baseDir: '/abs',
      gitEntryKind: () => 'file',
      captureGit: async (args, opts) => {
        reads.push({ args, index: opts?.env?.GIT_INDEX_FILE });
        if (args.includes('--name-only')) return { stdout: 'new.txt\0', stderr: '' };
        if (args.includes('--cached')) return { stdout: patch, stderr: '' };
        return { stdout: '', stderr: '' };
      },
      runGit: async (a) => { calls.push(a); },
    });
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/커밋하지 않았습니다/);
    expect(r.filesChanged).toContain('new.txt');
    const add = reads.find(({ args }) => args.includes('add'));
    expect(add?.args).toEqual(['-C', '/abs/wt', '-c', 'core.splitIndex=false', '-c', 'core.safecrlf=false', 'add', '-A']);
    // Every reading of the staged state is of the index that was staged.
    const cached = reads.filter(({ args }) => args.includes('--cached'));
    expect(cached).toHaveLength(3);
    for (const { index } of cached) expect(index).toBe(add?.index);
    expect(add?.index).toBeDefined();
    const applyCalls = calls.filter((c) => c.includes('apply'));
    expect(applyCalls[0]?.includes('--check')).toBe(true);
    expect(applyCalls[1]?.includes('--check')).toBe(false);
  });
  // A118: git's raw lines as `diff-index --cached --raw -z HEAD` prints them — one file per case that could be miscounted.
  const RAW = [
    ':100644 100755 a1 b1 M', 'made-exec.sh', ':100755 100644 a1 b1 M', 'made-plain.sh', ':000000 100755 00 b1 A', 'new-exec.sh',
    ':100755 100755 a1 b2 M', 'edited-exec.sh', ':100755 000000 a1 00 D', 'deleted-exec.sh', ':000000 100644 00 b1 A', 'new-plain.txt',
  ];
  const applyRaw = async (raw: string[], fileMode: () => string) => {
    let index: string | undefined;
    const r = await applyGrokWorktree('/abs/repo', '/abs/wt', {
      baseDir: '/abs', gitEntryKind: () => 'file', runGit: async () => {},
      captureGit: async (args, opts) => {
        index = opts?.env?.GIT_INDEX_FILE ?? index;
        if (args.includes('config')) return { stdout: fileMode(), stderr: '' };
        if (args.includes('--raw')) return { stdout: raw.map((f) => `${f}\0`).join(''), stderr: '' };
        if (args.includes('--name-only')) return { stdout: 'x\0', stderr: '' };
        return { stdout: args.includes('--cached') ? 'diff --git a/x b/x\n' : '', stderr: '' };
      },
    });
    expect(r.ok).toBe(true);
    expect(index).toBeDefined();
    expect(existsSync(dirname(index!))).toBe(false); // the throwaway index goes with its folder
    return r.message!;
  };
  it('names the files whose executable bit changed, and no other, when the target keeps no such bit', async () => {
    const message = await applyRaw(RAW, () => 'false\n');
    expect(message).toContain('+x made-exec.sh, -x made-plain.sh, +x new-exec.sh. 필요하면');
    const many = Array.from({ length: 7 }, (_, i) => [':100644 100755 a b M', `f${i}`]).flat();
    expect(await applyRaw(many, () => 'false\n')).toContain('+x f4 외 2개. 필요하면');
  });
  it('says nothing of executable bits when the target keeps them, or does not say', async () => {
    expect(await applyRaw(RAW, () => 'true\n')).not.toContain('실행 비트');
    expect(await applyRaw(RAW, () => { throw new Error('exit 1'); })).not.toContain('실행 비트');
  });

  it('fails closed when apply --check throws, and writes nothing in the worktree', async () => {
    const calls: string[][] = [];
    const r = await applyGrokWorktree('/abs/repo', '/abs/wt', {
      baseDir: '/abs',
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: 'diff --git a/x b/x\n+++ b/x\n', stderr: '' }),
      runGit: async (a) => {
        calls.push(a);
        if (a.includes('--check')) throw new Error('patch does not apply');
      },
    });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/apply 실패/);
    expect(calls.filter((c) => c.includes('/abs/wt'))).toEqual([]);
  });
});

describe('listRepoWorktrees / diffGrokWorktree', () => {
  it('list rejects relative cwd', async () => {
    const r = await listRepoWorktrees('relative');
    expect(r.ok).toBe(false);
  });
  it('diff returns files from porcelain', async () => {
    const r = await diffGrokWorktree('/abs/wt', {
      captureGit: async (args) => {
        if (args.includes('status')) return { stdout: ' M a.ts\0?? b.ts\0', stderr: '' };
        if (args.includes('--stat')) return { stdout: ' a.ts | 1 +\n', stderr: '' };
        return { stdout: '', stderr: '' };
      },
    });
    expect(r.ok).toBe(true);
    expect(r.filesChanged).toEqual(['a.ts', 'b.ts']);
    expect(r.diffStat).toContain('a.ts');
  });
});

describe('diffGrokWorktree diffStat (real git) — A8', () => {
  // 60 s caps, as the real-git tests below carry: each test here spawns git 13 to 15 times. Alone they took 2.1–2.3 s; in
  // the full parallel suite on a Windows PC they took up to 7.2 s, and the 5 s default failed two or three of them in each
  // of three runs (2026-12-21). The Windows CI runner took under 1 s.
  //
  // MEASURED 2026-09-06 against the shipped bundle, one response contradicting itself:
  //   filesChanged: ['tracked.txt', 'hello.txt', 'newdir/nested.txt']
  //   diffStat:     'tracked.txt | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)'
  // `git diff HEAD --stat` cannot see untracked files, and untracked files are the bulk of what
  // grok produces under --always-approve. The stat looks like the authoritative number and is
  // the wrong one.
  it('counts untracked files, and leaves the index exactly as it found it', async () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-diffstat-real-'));
    const main = join(base, 'main');
    mkdirSync(main);
    const git = (args: string[], cwd: string) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });

    git(['init', '-q', '.'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    git(['config', 'user.name', 'test'], main);
    git(['config', 'core.autocrlf', 'false'], main);
    writeFileSync(join(main, 'tracked.txt'), 'base line\n');
    git(['add', '-A'], main);
    git(['commit', '-qm', 'init'], main);

    const wt = join(base, 'wt');
    git(['worktree', 'add', '-q', wt, '-b', 'grok/diffstat-test', 'HEAD'], main);

    writeFileSync(join(wt, 'tracked.txt'), 'base line CHANGED\n');   // tracked, modified
    writeFileSync(join(wt, 'hello.txt'), 'brand new\n');             // untracked, top level
    mkdirSync(join(wt, 'newdir'));
    writeFileSync(join(wt, 'newdir', 'nested.txt'), 'nested new\n'); // untracked, nested

    const before = git(['status', '--porcelain', '-uall'], wt);
    const r = await diffGrokWorktree(wt);
    const after = git(['status', '--porcelain', '-uall'], wt);

    expect(r.ok).toBe(true);
    expect([...r.filesChanged].sort()).toEqual(['hello.txt', 'newdir/nested.txt', 'tracked.txt']);
    // The whole defect in one assertion: the stat must agree with the list beside it.
    expect(r.diffStat).toContain('3 files changed');
    expect(r.diffStat).toContain('hello.txt');
    expect(r.diffStat).toContain('newdir/nested.txt');

    // `diff` is an inspection. Staging to compute the number (what `apply` legitimately does)
    // would change what a later apply — or the owner's own `git commit` — picks up.
    expect(after).toBe(before);

    rmSync(base, { recursive: true, force: true });
  }, 60_000);

  it('still reports tracked-only changes, and reports nothing for a clean worktree', async () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-diffstat-clean-'));
    const main = join(base, 'main');
    mkdirSync(main);
    const git = (args: string[], cwd: string) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
    git(['init', '-q', '.'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    git(['config', 'user.name', 'test'], main);
    git(['config', 'core.autocrlf', 'false'], main);
    writeFileSync(join(main, 'a.txt'), 'one\n');
    git(['add', '-A'], main);
    git(['commit', '-qm', 'init'], main);
    const wt = join(base, 'wt');
    git(['worktree', 'add', '-q', wt, '-b', 'grok/diffstat-clean', 'HEAD'], main);

    const clean = await diffGrokWorktree(wt);
    expect(clean.ok).toBe(true);
    expect(clean.filesChanged).toEqual([]);
    expect(clean.diffStat).toBeUndefined();

    writeFileSync(join(wt, 'a.txt'), 'two\n');
    const dirty = await diffGrokWorktree(wt);
    expect(dirty.diffStat).toContain('1 file changed');

    rmSync(base, { recursive: true, force: true });
  }, 60_000);

  // A staged-but-uncommitted change was the half `diff HEAD --stat` already covered; the temp
  // index must not lose it while gaining the untracked half.
  it('counts a staged change and an untracked file together', async () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-diffstat-staged-'));
    const main = join(base, 'main');
    mkdirSync(main);
    const git = (args: string[], cwd: string) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
    git(['init', '-q', '.'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    git(['config', 'user.name', 'test'], main);
    git(['config', 'core.autocrlf', 'false'], main);
    writeFileSync(join(main, 'a.txt'), 'one\n');
    git(['add', '-A'], main);
    git(['commit', '-qm', 'init'], main);
    const wt = join(base, 'wt');
    git(['worktree', 'add', '-q', wt, '-b', 'grok/diffstat-staged', 'HEAD'], main);

    writeFileSync(join(wt, 'a.txt'), 'staged change\n');
    git(['add', 'a.txt'], wt);
    writeFileSync(join(wt, 'b.txt'), 'untracked\n');

    const beforeIdx = git(['status', '--porcelain', '-uall'], wt);
    const r = await diffGrokWorktree(wt);
    expect(r.diffStat).toContain('2 files changed');
    expect(r.diffStat).toContain('b.txt');
    // The staged state itself must survive the inspection.
    expect(git(['status', '--porcelain', '-uall'], wt)).toBe(beforeIdx);

    rmSync(base, { recursive: true, force: true });
  }, 60_000);
});

describe('applyGrokWorktree filesChanged (real git)', () => {
  it('reports non-ASCII, deleted, renamed and space-containing paths, and no phantom from content', async () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-apply-real-'));
    const main = join(base, 'main');
    mkdirSync(main);
    const git = (args: string[], cwd: string) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });

    git(['init', '-q', '.'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    git(['config', 'user.name', 'test'], main);
    git(['config', 'core.autocrlf', 'false'], main);
    writeFileSync(join(main, 'keep.txt'), 'keep\n');
    writeFileSync(join(main, 'to-delete.txt'), 'delete me\n');
    writeFileSync(join(main, 'old-name.txt'), 'renamed content\n');
    git(['add', '-A'], main);
    git(['commit', '-qm', 'init'], main);

    const wt = join(base, 'wt');
    git(['worktree', 'add', '-q', wt, '-b', 'grok/apply-test', 'HEAD'], main);

    rmSync(join(wt, 'to-delete.txt'));
    git(['mv', 'old-name.txt', 'new-name.txt'], wt);
    writeFileSync(join(wt, '한글파일.txt'), 'korean\n');
    writeFileSync(join(wt, 'file with spaces.txt'), 'spaced\n');
    // A line of CONTENT that renders as `+++ b/...` in the unified diff.
    writeFileSync(join(wt, 'note.md'), '++ b/phantom.txt\n');

    const r = await applyGrokWorktree(main, wt, { baseDir: base });

    expect(r.ok).toBe(true);
    // Both ends of the rename (A100, --no-renames): the target loses the old name as surely as it gains the new one.
    expect([...(r.filesChanged ?? [])].sort()).toEqual(
      ['file with spaces.txt', 'new-name.txt', 'note.md', 'old-name.txt', 'to-delete.txt', '한글파일.txt'].sort(),
    );

    rmSync(base, { recursive: true, force: true });
  }, 60_000);
});

describe('applyGrokWorktree patch file handling', () => {
  it('writes the patch into a private temp subdirectory, not loose in the shared temp root', async () => {
    const applyPaths: string[] = [];
    const r = await applyGrokWorktree('/abs/repo', '/abs/wt', {
      baseDir: '/abs',
      gitEntryKind: () => 'file',
      captureGit: async (args) =>
        args.includes('--name-only')
          ? { stdout: 'a.txt\0', stderr: '' }
          : { stdout: 'diff --git a/a.txt b/a.txt\n+++ b/a.txt\n@@\n+x\n', stderr: '' },
      runGit: async (a) => {
        if (a.includes('apply')) applyPaths.push(a[a.length - 1]);
      },
    });
    expect(r.ok).toBe(true);
    const patchPath = applyPaths[0];
    // A predictable name directly under tmpdir() is pre-creatable by another local user
    // (symlink swap / world-readable source diff) — the patch must live in its own dir.
    expect(dirname(patchPath)).not.toBe(tmpdir());
    expect(dirname(dirname(patchPath))).toBe(tmpdir());
    // and the whole private dir is removed, not just the file
    expect(existsSync(dirname(patchPath))).toBe(false);
  });
});

describe('runGitBounded', () => {
  it('rejects a git call that would otherwise block forever', async () => {
    // `hash-object --stdin` waits on stdin that execFile never closes; unbounded, this hangs
    // and takes runDelegate's timeout_ms with it, because createGrokWorktree/apply run before
    // and outside the grok spawn timer.
    const t0 = Date.now();
    await expect(runGitBounded(['hash-object', '--stdin'], 800)).rejects.toThrow();
    expect(Date.now() - t0).toBeLessThan(10_000);
  }, 30_000);
  it('bounds every production git call', () => {
    expect(Number.isFinite(GIT_TIMEOUT_MS)).toBe(true);
    expect(GIT_TIMEOUT_MS).toBeGreaterThan(0);
    expect(GIT_TIMEOUT_MS).toBeLessThanOrEqual(120_000);
    expect(Number.isFinite(GIT_MAX_BUFFER)).toBe(true);
    expect(GIT_MAX_BUFFER).toBeGreaterThan(0);
  });
  it('returns stdout for an ordinary call', async () => {
    const r = await runGitBounded(['--version']);
    expect(r.stdout).toMatch(/^git version/);
  }, 30_000);
});

describe('pruneGrokWorktrees', () => {
  const mkBase = () => mkdtempSync(join(tmpdir(), 'grok-prune-'));
  const DAY = 24 * 60 * 60 * 1000;
  const NOW = 1_800_000_000_000;

  it('is a dry run by default: reports stale worktrees and removes nothing', async () => {
    const baseDir = mkBase();
    const calls: string[][] = [];
    const r = await pruneGrokWorktrees('/abs/repo', {}, {
      baseDir,
      listBaseDir: () => ['grok-old', 'grok-fresh'],
      dirMtimeMs: (p) => (p.endsWith('grok-old') ? NOW - 30 * DAY : NOW - 1 * DAY),
      now: () => NOW,
      runGit: async (a) => { calls.push(a); },
    });
    expect(r.ok).toBe(true);
    expect(r.dryRun).toBe(true);
    expect(r.candidates.map((c) => c.path)).toEqual([join(baseDir, 'grok-old')]);
    expect(r.removed).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('without maxAgeDays the age is 7 days, which the tool description states', async () => {
    const r = await pruneGrokWorktrees('/abs/repo', {}, {
      baseDir: mkBase(),
      listBaseDir: () => ['grok-8d', 'grok-6d'],
      dirMtimeMs: (p) => NOW - (p.endsWith('8d') ? 8 : 6) * DAY,
      now: () => NOW,
      runGit: async () => {},
    });
    expect(r.candidates.map((c) => basename(c.path))).toEqual(['grok-8d']);
  });

  it('honours maxAgeDays', async () => {
    const baseDir = mkBase();
    const r = await pruneGrokWorktrees('/abs/repo', { maxAgeDays: 60 }, {
      baseDir,
      listBaseDir: () => ['grok-old'],
      dirMtimeMs: () => NOW - 30 * DAY,
      now: () => NOW,
      runGit: async () => {},
    });
    expect(r.candidates).toEqual([]);
  });

  it('apply:true removes each stale worktree and its branch', async () => {
    const baseDir = mkBase();
    const calls: string[][] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true, maxAgeDays: 7 }, {
      baseDir,
      listBaseDir: () => ['grok-mucry001-aaa', 'grok-mucry002-bbb'],
      dirMtimeMs: () => NOW - 30 * DAY,
      now: () => NOW,
      // a clean LINKED worktree: it has its own .git file, and the status probe answers, so
      // dirty === false and prune may delete it
      gitEntryKind: () => 'file' as const,
      captureGit: async () => ({ stdout: '', stderr: '' }),
      runGit: async (a) => { calls.push(a); },
    });
    expect(r.dryRun).toBe(false);
    expect(r.removed).toEqual([join(baseDir, 'grok-mucry001-aaa'), join(baseDir, 'grok-mucry002-bbb')]);
    expect(calls.filter((c) => c.includes('remove')).length).toBe(2);
    expect(calls.filter((c) => c.includes('branch')).map((c) => c[c.length - 1]))
      .toEqual(['grok/grok-mucry001-aaa', 'grok/grok-mucry002-bbb']);
  });

  it('one failure does not abort the rest', async () => {
    const baseDir = mkBase();
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true }, {
      baseDir,
      listBaseDir: () => ['grok-bad', 'grok-good'],
      dirMtimeMs: () => NOW - 30 * DAY,
      now: () => NOW,
      // a clean LINKED worktree: it has its own .git file, and the status probe answers, so
      // dirty === false and prune may delete it
      gitEntryKind: () => 'file' as const,
      captureGit: async () => ({ stdout: '', stderr: '' }),
      runGit: async (a) => {
        if (a.includes('remove') && a[a.length - 1].endsWith('grok-bad')) throw new Error('locked');
      },
      // git cannot remove it AND the directory cannot be deleted either, so the orphan
      // fallback fails too — that is what a genuine per-candidate failure looks like now.
      removeDir: (path) => { if (path.endsWith('grok-bad')) throw new Error('EBUSY'); },
    });
    expect(r.removed).toEqual([join(baseDir, 'grok-good')]);
    expect(r.failed.map((f) => f.path)).toEqual([join(baseDir, 'grok-bad')]);
    expect(r.ok).toBe(true);
  });

  it('rejects a relative cwd without touching anything', async () => {
    let ran = false;
    const r = await pruneGrokWorktrees('relative', { apply: true }, {
      listBaseDir: () => ['grok-mucry001-aaa'],
      runGit: async () => { ran = true; },
    });
    expect(r.ok).toBe(false);
    expect(ran).toBe(false);
  });

  it('is fine when the base dir does not exist yet', async () => {
    const r = await pruneGrokWorktrees('/abs/repo', {}, {
      baseDir: join(tmpdir(), 'grok-prune-does-not-exist-xyz'),
      runGit: async () => {},
    });
    expect(r.ok).toBe(true);
    expect(r.candidates).toEqual([]);
  });
});

describe('createGrokWorktree bulk timeout + failure cleanup', () => {
  it('gives `worktree add` a checkout-sized budget, not the metadata one', async () => {
    const calls: { args: string[]; timeoutMs?: number }[] = [];
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    await createGrokWorktree('/abs/repo', {
      baseDir,
      name: 'grok-bulk',
      runGit: async (args, timeoutMs) => { calls.push({ args, timeoutMs }); },
    });
    const add = calls.find((c) => c.args.includes('add'));
    // 30s SIGTERM-killed a 20k-file checkout at 87% — measured. A checkout is bulk file I/O
    // and must not share the metadata budget.
    expect(add?.timeoutMs).toBe(GIT_BULK_TIMEOUT_MS);
    expect(GIT_BULK_TIMEOUT_MS).toBeGreaterThan(GIT_TIMEOUT_MS * 4);
    expect(Number.isFinite(GIT_BULK_TIMEOUT_MS)).toBe(true);
  });

  it('cleans up the partial worktree, registration and branch when `add` fails', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const calls: string[][] = [];
    await expect(
      createGrokWorktree('/abs/repo', {
        baseDir,
        name: 'grok-doomed',
        runGit: async (args) => {
          calls.push(args);
          if (args.includes('rev-parse')) throw new Error('not found'); // fresh branch name
          if (args.includes('add') && args.includes('worktree')) throw new Error('killed: SIGTERM');
        },
      }),
    ).rejects.toThrow(/SIGTERM/);
    // a killed checkout leaves a partial dir, a .git/worktrees registration and the branch
    expect(calls.some((c) => c.includes('remove') && c.includes('--force'))).toBe(true);
    expect(calls.some((c) => c.includes('prune'))).toBe(true);
    expect(calls.some((c) => c.includes('branch'))).toBe(true);
  });

  it('does not run cleanup when `add` succeeds', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const calls: string[][] = [];
    await createGrokWorktree('/abs/repo', {
      baseDir, name: 'grok-ok', runGit: async (a) => { calls.push(a); },
    });
    expect(calls.some((c) => c.includes('remove') || c.includes('prune') || c.includes('branch'))).toBe(false);
    expect(calls.some((c) => c.includes('add') && c.includes('worktree'))).toBe(true);
  });
});

describe('parseWorktreeOwner', () => {
  it('extracts the owning repo from a worktree .git file', () => {
    expect(parseWorktreeOwner('gitdir: /home/u/proj/.git/worktrees/grok-a\n')).toBe('/home/u/proj');
    const BS = String.fromCharCode(92);
    const win = 'gitdir: C:' + BS + 'Users' + BS + 'u' + BS + 'proj' + BS + '.git' + BS + 'worktrees' + BS + 'grok-mucry001-aaa';
    expect(parseWorktreeOwner(win)).toBe('C:' + BS + 'Users' + BS + 'u' + BS + 'proj');
  });
  it('returns undefined for anything that is not a worktree .git file', () => {
    expect(parseWorktreeOwner('')).toBeUndefined();
    expect(parseWorktreeOwner('ref: refs/heads/main')).toBeUndefined();
    expect(parseWorktreeOwner('gitdir: /home/u/proj/.git')).toBeUndefined();
  });
});

describe('pruneGrokWorktrees ownership and safety', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const NOW = 1_800_000_000_000;
  const base = () => mkdtempSync(join(tmpdir(), 'grok-prune2-'));
  const common = (baseDir: string) => ({
    baseDir,
    dirMtimeMs: () => NOW - 30 * DAY,
    now: () => NOW,
    // A linked worktree keeps a .git FILE. Both the orphan classifier and remove's own dirty
    // probe key off this, and the real filesystem would say 'none' for these fixtures.
    gitEntryKind: () => 'file' as const,
  });

  it('removes each worktree through the repo that actually owns it, not cwd', async () => {
    const baseDir = base();
    const calls: string[][] = [];
    const r = await pruneGrokWorktrees('/abs/caller', { apply: true }, {
      ...common(baseDir),
      listBaseDir: () => ['grok-mucry001-aaa'],
      readGitFile: () => 'gitdir: /abs/OWNER/.git/worktrees/grok-a\n',
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: '', stderr: '' }),
      runGit: async (a) => { calls.push(a); },
    });
    // ~/.grok-build/worktrees is global; `git worktree remove` is per repo. Removing from the
    // caller's repo can only ever work for trees that repo registered.
    expect(calls[0]).toEqual(['-C', '/abs/OWNER', 'worktree', 'remove', '--force', join(baseDir, 'grok-mucry001-aaa')]);
    expect(r.removed).toEqual([join(baseDir, 'grok-mucry001-aaa')]);
    expect(r.candidates[0].owner).toBe('/abs/OWNER');
  });

  it('never deletes a worktree that still holds uncommitted work', async () => {
    const baseDir = base();
    const calls: string[][] = [];
    const r = await pruneGrokWorktrees('/abs/caller', { apply: true }, {
      ...common(baseDir),
      listBaseDir: () => ['grok-dirty'],
      readGitFile: () => 'gitdir: /abs/OWNER/.git/worktrees/grok-dirty\n',
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: ' M src/a.ts\0', stderr: '' }),
      runGit: async (a) => { calls.push(a); },
    });
    // mtime is creation time, not idle time, so an "old" tree can hold unapplied grok work.
    expect(r.skippedDirty).toEqual([join(baseDir, 'grok-dirty')]);
    expect(r.removed).toEqual([]);
    expect(calls.some((c) => c.includes('remove'))).toBe(false);
    expect(r.candidates[0].dirty).toBe(true);
  });
  // A5 (docs/10, 2026-09-05): this case used to assert the OPPOSITE, and that assertion described
  // how committed history got destroyed. A directory with no `.git` file that nonetheless answers
  // `git status` cleanly is a real repository — an independent checkout that happens to sit under
  // the global base dir — and `git worktree remove` failing on it means only that git never
  // registered it as a worktree. Deleting it was never prune's job. Real orphans are now found by
  // classification (see the A5 block below), not by a failed remove.
  it('does NOT rmSync a tree that answers git cleanly, even when worktree remove refuses', async () => {
    const baseDir = base();
    const wt = join(baseDir, 'grok-orphan');
    mkdirSync(wt);
    const deleted: string[] = [];
    const r = await pruneGrokWorktrees('/abs/caller', { apply: true }, {
      ...common(baseDir),
      listBaseDir: () => ['grok-orphan'],
      readGitFile: () => { throw new Error('ENOENT'); },
      gitEntryKind: () => 'none',
      captureGit: async () => ({ stdout: '', stderr: '' }),
      runGit: async () => { throw new Error('fatal: is not a working tree'); },
      removeDir: (p) => { deleted.push(p); },
    });
    expect(deleted).toEqual([]);
    expect(r.failed.length).toBe(1);
    expect(r.ok).toBe(true);
  });

  it('deletes nothing for a listed name that resolves outside the base', async () => {
    const baseDir = base();
    const deleted: string[] = [];
    const r = await pruneGrokWorktrees('/abs/caller', { apply: true }, {
      baseDir,
      dirMtimeMs: () => NOW - 30 * DAY,
      now: () => NOW,
      listBaseDir: () => ['..'],
      readGitFile: () => { throw new Error('ENOENT'); },
      gitEntryKind: () => 'none',
      runGit: async () => { throw new Error('nope'); },
      removeDir: (p) => { deleted.push(p); },
    });
    expect(deleted).toEqual([]);
    expect(r.removed).toEqual([]);
  });

  it('dry run reports owner and dirtiness and touches nothing', async () => {
    const baseDir = base();
    const calls: string[][] = [];
    const r = await pruneGrokWorktrees('/abs/caller', {}, {
      ...common(baseDir),
      listBaseDir: () => ['grok-mucry001-aaa'],
      readGitFile: () => 'gitdir: /abs/OWNER/.git/worktrees/grok-a\n',
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: ' M x\0', stderr: '' }),
      runGit: async (a) => { calls.push(a); },
      removeDir: () => { throw new Error('must not delete on a dry run'); },
    });
    expect(r.dryRun).toBe(true);
    expect(calls).toEqual([]);
    expect(r.candidates[0].owner).toBe('/abs/OWNER');
    expect(r.candidates[0].dirty).toBe(true);
    expect(r.candidates[0].createdDaysAgo).toBe(30);
  });
});

describe('v0.2.11 residuals', () => {
  it('failed-add cleanup never deletes a branch that already existed', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const calls: string[][] = [];
    await expect(
      createGrokWorktree('/abs/repo', {
        baseDir,
        name: 'grok-taken',
        runGit: async (args) => {
          calls.push(args);
          // the branch already exists, which is exactly why `worktree add -b` fails
          if (args.includes('rev-parse')) return;
          if (args.includes('add') && args.includes('worktree')) {
            throw new Error("fatal: a branch named 'grok/grok-taken' already exists");
          }
        },
      }),
    ).rejects.toThrow(/already exists/);
    // cleaning up a branch we did not create would destroy someone else's merged work
    expect(calls.some((c) => c.includes('branch'))).toBe(false);
    // the tree/registration cleanup still runs
    expect(calls.some((c) => c.includes('prune'))).toBe(true);
  });

  it('still deletes the branch it created itself when add fails', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const calls: string[][] = [];
    await expect(
      createGrokWorktree('/abs/repo', {
        baseDir,
        name: 'grok-mine',
        runGit: async (args) => {
          calls.push(args);
          if (args.includes('rev-parse')) throw new Error('not found');
          if (args.includes('add') && args.includes('worktree')) throw new Error('killed: SIGTERM');
        },
      }),
    ).rejects.toThrow(/SIGTERM/);
    expect(calls.some((c) => c.includes('branch'))).toBe(true);
  });

  it('removeGrokWorktree asks for the bulk budget too', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'grok-rm');
    mkdirSync(wt);
    const seen: { args: string[]; timeoutMs?: number }[] = [];
    await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      // A4: a clean worktree — the dirty probe must find nothing to protect.
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async (args, timeoutMs) => { seen.push({ args, timeoutMs }); },
    });
    const rm = seen.find((c) => c.args.includes('remove'));
    expect(rm?.timeoutMs).toBe(GIT_BULK_TIMEOUT_MS);
  });

  it('applyGrokWorktree gives the whole-tree git calls the bulk budget', async () => {
    const seen: { args: string[]; timeoutMs?: number }[] = [];
    await applyGrokWorktree('/abs/repo', '/abs/wt', {
      baseDir: '/abs',
      gitEntryKind: () => 'file',
      captureGit: async (args, opts) => {
        seen.push({ args, timeoutMs: opts?.timeoutMs });
        return args.includes('--name-only')
          ? { stdout: 'a.txt\0', stderr: '' }
          : { stdout: 'diff --git a/a.txt b/a.txt\n+++ b/a.txt\n@@\n+x\n', stderr: '' };
      },
      runGit: async (args, timeoutMs) => { seen.push({ args, timeoutMs }); },
    });
    // `add -A` hashes every file and `git apply` writes them; both scale with the tree
    expect(seen.find((c) => c.args.includes('-A'))?.timeoutMs).toBe(GIT_BULK_TIMEOUT_MS);
    expect(seen.find((c) => c.args.includes('apply') && !c.args.includes('--check'))?.timeoutMs)
      .toBe(GIT_BULK_TIMEOUT_MS);
  });

  it('the empty dry-run message talks about creation time, not idleness', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-prune-empty-'));
    const r = await pruneGrokWorktrees('/abs/repo', {}, { baseDir, listBaseDir: () => [] });
    expect(r.candidates).toEqual([]);
    expect(r.message).toMatch(/만들어진/);
  });
});

// ── Audit findings, 2026-09-02. Each test pins one measured defect. ────────────────────

describe('applyGrokWorktree containment (audit: apply had no path guard)', () => {
  // remove and prune both call isPathInsideBase; apply validated only isAbsolute, and its
  // `git add -A` + `git reset HEAD -- .` ran against worktreePath BEFORE the `apply --check`
  // that may abort. Pointed at an ordinary repo it wiped that repo's staged index even on failure.
  it('refuses a worktree path outside the base dir, without running git', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    let ran = false;
    const r = await applyGrokWorktree('/abs/repo', join(tmpdir(), 'someone-elses-repo'), {
      baseDir,
      runGit: async () => { ran = true; },
      captureGit: async () => { ran = true; return { stdout: '', stderr: '' }; },
    });
    expect(r.ok).toBe(false);
    expect(ran).toBe(false);
    expect(r.message).toMatch(/worktree만/);
    rmSync(baseDir, { recursive: true, force: true });
  });
});

describe('applyGrokWorktree byte fidelity (audit: UTF-8 round trip corrupted files)', () => {
  // runGitBounded decoded the patch as UTF-8 and it was written back as UTF-8, so any byte
  // sequence that is not valid UTF-8 became U+FFFD. `--binary` only covers files git calls
  // binary (NUL in the first 8000 bytes), so NUL-free CP949/EUC-KR/Latin-1 text was mangled.
  it('applies a non-UTF-8 text file byte-for-byte', async () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-enc-'));
    const main = join(base, 'main');
    mkdirSync(main);
    const git = (args: string[], cwd: string) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
    git(['init', '-q', '.'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    git(['config', 'user.name', 'test'], main);
    git(['config', 'core.autocrlf', 'false'], main);
    writeFileSync(join(main, 'seed.txt'), 'seed\n');
    git(['add', '-A'], main);
    git(['commit', '-qm', 'init'], main);

    const wt = join(base, 'wt');
    git(['worktree', 'add', '-q', wt, '-b', 'grok/enc-test', 'HEAD'], main);
    // "caf<E9>\n" in Latin-1 — no NUL, so git classifies it as text and --binary will not help.
    const latin1 = Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a]);
    writeFileSync(join(wt, 'latin1.txt'), latin1);

    const r = await applyGrokWorktree(main, wt, { baseDir: base });

    expect(r.ok).toBe(true);
    expect(readFileSync(join(main, 'latin1.txt')).equals(latin1)).toBe(true);
    rmSync(base, { recursive: true, force: true });
  }, 60_000);
});

describe('applyGrokWorktree from a sub-directory (audit: changes were dropped silently)', () => {
  // The worktree checks out the repo ROOT, so the patch is root-relative. Replaying it with
  // `git -C <subdir> apply` made git ignore every entry outside that subdir — exit 0, and
  // `--check` passed too — while filesChanged still listed the dropped files as applied.
  it('lands root-level files even when cwd is a sub-directory', async () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-subdir-'));
    const main = join(base, 'main');
    mkdirSync(join(main, 'pkg'), { recursive: true });
    const git = (args: string[], cwd: string) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
    git(['init', '-q', '.'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    git(['config', 'user.name', 'test'], main);
    git(['config', 'core.autocrlf', 'false'], main);
    writeFileSync(join(main, 'pkg', 'a.txt'), 'original\n');
    writeFileSync(join(main, 'top.txt'), 'top original\n');
    git(['add', '-A'], main);
    git(['commit', '-qm', 'init'], main);

    const wt = join(base, 'wt');
    git(['worktree', 'add', '-q', wt, '-b', 'grok/subdir-test', 'HEAD'], main);
    writeFileSync(join(wt, 'pkg', 'a.txt'), 'grok edit\n');
    writeFileSync(join(wt, 'top.txt'), 'grok changed the ROOT file\n');
    writeFileSync(join(wt, 'rootnew.txt'), 'new root file\n');

    const r = await applyGrokWorktree(join(main, 'pkg'), wt, { baseDir: base });

    expect(r.ok).toBe(true);
    // Everything reported as applied must actually be on disk.
    expect(readFileSync(join(main, 'top.txt'), 'utf8')).toBe('grok changed the ROOT file\n');
    expect(existsSync(join(main, 'rootnew.txt'))).toBe(true);
    expect(readFileSync(join(main, 'pkg', 'a.txt'), 'utf8')).toBe('grok edit\n');
    rmSync(base, { recursive: true, force: true });
  }, 60_000);
});

describe('diffGrokWorktree diffStat (audit: blind to staged and untracked)', () => {
  // filesChanged came from porcelain (sees staged + untracked) while diffStat came from a bare
  // `git diff --stat` (working tree vs index only). Since grok routinely creates new files, the
  // common case was a full file list beside no stat at all.
  it('reports a stat that covers newly created files', async () => {
    const base = mkdtempSync(join(tmpdir(), 'grok-stat-'));
    const main = join(base, 'main');
    mkdirSync(main);
    const git = (args: string[], cwd: string) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
    git(['init', '-q', '.'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    git(['config', 'user.name', 'test'], main);
    git(['config', 'core.autocrlf', 'false'], main);
    writeFileSync(join(main, 'seed.txt'), 'seed\n');
    git(['add', '-A'], main);
    git(['commit', '-qm', 'init'], main);

    const wt = join(base, 'wt');
    git(['worktree', 'add', '-q', wt, '-b', 'grok/stat-test', 'HEAD'], main);
    writeFileSync(join(wt, 'feature.ts'), 'new feature\n');
    git(['add', '-A'], wt); // grok's new files reach the index the same way apply stages them

    const r = await diffGrokWorktree(wt);

    expect(r.ok).toBe(true);
    expect(r.filesChanged).toContain('feature.ts');
    expect(r.diffStat).toBeDefined();
    expect(r.diffStat).toContain('feature.ts');
    rmSync(base, { recursive: true, force: true });
  }, 60_000);
});

// A92 (docs/10, reproduced on the v0.2.67 bundle 2026-12-23): `filesChanged` said 한글.txt while `diffStat` and the remove
// refusal said "\\355\\225\\234…" — git C-quotes such a name unless core.quotepath=false goes with the call.
describe('A92, A95 — worktree answers read by a person', () => {
  const repo = (commit: boolean) => {
    const dir = mkdtempSync(join(tmpdir(), 'grok-wt-names-'));
    const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: 'pipe' });
    git('init', '-q');
    git('config', 'core.quotepath', 'true'); // the default, whatever this machine's own config says
    writeFileSync(join(dir, '한글.txt'), 'one\n');
    if (commit) {
      git('add', '-A');
      git('-c', 'user.email=a@b', '-c', 'user.name=t', 'commit', '-qm', 'init');
      writeFileSync(join(dir, '한글.txt'), 'two\n');
      writeFileSync(join(dir, '새 파일.txt'), 'new\n');
    }
    return dir;
  };

  it('diffStat names a non-ASCII file as filesChanged does, in the tracked-only fallback too', async () => {
    const dir = repo(true);
    try {
      const r = await diffGrokWorktree(dir);
      expect(r.filesChanged.sort()).toEqual(['새 파일.txt', '한글.txt']);
      expect(r.diffStat).toContain('한글.txt');
      expect(r.diffStat).toContain('새 파일.txt');
      const fallback = await diffGrokWorktree(dir, {
        captureGit: async (args, opts) => {
          if (args.includes('read-tree')) throw new Error('no index');
          return runGitBounded(args, undefined, opts?.env);
        },
      });
      expect(fallback.diffStat).toContain('한글.txt');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);

  it('the remove refusal names it too', async () => {
    const dir = repo(true);
    try {
      const r = await removeGrokWorktree(dir, dir, { baseDir: dirname(dir), runGit: async () => { throw new Error('must not run'); } });
      expect(r.ok).toBe(false);
      expect(r.message).toContain(' — 한글.txt, 새 파일.txt. ');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);

  // A95: the list was read, then thrown away because the stat has no HEAD to compare with.
  it('a repository without a commit still returns the file list, and says the stat is missing', async () => {
    const dir = repo(false);
    try {
      const r = await diffGrokWorktree(dir);
      expect(r.ok).toBe(true);
      expect(r.filesChanged).toEqual(['한글.txt']);
      expect(r.diffStat).toBeUndefined();
      expect(r.message).toContain('diffStat');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);
});

describe('pruneGrokWorktrees unknown dirty state (audit: undefined read as clean)', () => {
  // The catch deliberately leaves `dirty` undefined rather than guessing "clean", but both
  // consumers tested `if (c.dirty)` — so the one state meaning "unknown" was the one that
  // read as "safe to delete", and the same missing owner routed into the orphan rmSync.
  const undecidableDeps = (removed: string[]) => ({
    baseDir: '/base',
    listBaseDir: () => ['grok-unknown'],
    dirMtimeMs: () => 0,
    now: () => 100 * 24 * 60 * 60 * 1000,
    readGitFile: () => { throw new Error('no .git'); },
    gitEntryKind: () => 'none' as const,
    captureGit: async () => { throw new Error('fatal: not a git repository'); },
    runGit: async () => { throw new Error('not a working tree'); },
    removeDir: (p: string) => { removed.push(p); },
  });

  it('does not delete a worktree whose dirty state could not be determined', async () => {
    const removed: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { maxAgeDays: 7, apply: true }, undecidableDeps(removed));
    expect(removed).toEqual([]);
    expect(r.skippedOrphan).toEqual([join('/base', 'grok-unknown')]);
  });

  it('warns in the dry run that an undecidable tree will be skipped', async () => {
    const removed: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { maxAgeDays: 7 }, undecidableDeps(removed));
    expect(r.dryRun).toBe(true);
    expect(r.message).toMatch(/prune이 지우지 않습니다/);
  });
});

// A4 (docs/10, MEASURED 2026-09-05): `remove` ran `git worktree remove --force` unconditionally.
// This plugin NEVER commits, so grok's output in an isolation worktree is uncommitted by
// construction — removing before apply destroyed it with no blob, no reflog, no branch to recover
// from, and the response was a bare `ok: true`. Measured on the same data, `prune` refuses to
// delete anything it cannot prove clean; `remove` had the opposite default on identical state.
describe('A4 — remove must not silently destroy unapplied work', () => {
  const dirtyDeps = (over: Record<string, unknown> = {}) => ({
    gitEntryKind: () => 'file',
    captureGit: async () => ({ stdout: [" M a.ts", "?? new.ts", ""].join(String.fromCharCode(0)), stderr: "" }),
    ...over,
  });

  it('refuses a worktree with uncommitted or untracked changes', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, dirtyDeps({
      baseDir, runGit: async (a: string[]) => { calls.push(a); },
    }) as never);
    expect(r.ok).toBe(false);
    expect(calls.some((c) => c.includes('remove')), 'nothing may be deleted').toBe(false);
    expect(r.message).toMatch(/force/);
  });

  it('refuses on output it cannot take apart: dirty is "git said anything", not "a path was parsed"', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, dirtyDeps({
      baseDir, captureGit: async () => ({ stdout: '??', stderr: '' }), runGit: async (a: string[]) => { calls.push(a); },
    }) as never);
    expect(r.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it('names what would be lost, so the caller can decide', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    const r = await removeGrokWorktree('/abs/repo', wt, dirtyDeps({ baseDir, runGit: async () => {} }) as never);
    expect(r.message).toContain('a.ts');
    expect(r.message).toContain('new.ts');
  });

  it('deletes when the caller says force explicitly', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, dirtyDeps({
      baseDir, runGit: async (a: string[]) => { calls.push(a); },
    }) as never, { force: true });
    expect(r.ok).toBe(true);
    expect(calls[0]).toEqual(['-C', '/abs/repo', 'worktree', 'remove', '--force', wt]);
  });

  it('a clean worktree still removes without ceremony', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    const calls: string[][] = [];
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: '', stderr: '' }),
      runGit: async (a: string[]) => { calls.push(a); },
    } as never);
    expect(r.ok).toBe(true);
    expect(calls[0]).toEqual(['-C', '/abs/repo', 'worktree', 'remove', '--force', wt]);
  });

  // FOUND BY GROK reviewing this gate: `git -C <path> status` WALKS UP when the path has no `.git`
  // entry of its own, and answers for whatever repository encloses it — a home directory kept
  // under version control, for instance. A clean answer from the WRONG repository read here as
  // "this worktree is clean" and licensed the delete, while `git worktree remove --force` went on
  // to destroy the registered directory and grok's unapplied output with it.
  it('refuses when the path has no .git entry of its own — a clean answer may be a parent repo', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    let ran = false;
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      gitEntryKind: () => 'none',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      runGit: async () => { ran = true; },
    } as never);
    expect(r.ok).toBe(false);
    expect(ran, 'a clean answer from the enclosing repo is not a clean worktree').toBe(false);
  });
  it('refuses when the state cannot be read — unknown is not clean', async () => {
    // The exact reasoning prune already uses: an unanswerable status probe leaves `dirty`
    // undefined, and reading undefined as "safe to delete" is how work disappears.
    const baseDir = mkdtempSync(join(tmpdir(), 'grok-base-'));
    const wt = join(baseDir, 'w1');
    mkdirSync(wt);
    let ran = false;
    const r = await removeGrokWorktree('/abs/repo', wt, {
      baseDir,
      gitEntryKind: () => 'file',
      captureGit: async () => { throw new Error('not a worktree'); },
      runGit: async () => { ran = true; },
    } as never);
    expect(r.ok).toBe(false);
    expect(ran).toBe(false);
  });
});

// A5 (docs/10, MEASURED 2026-09-05): prune could never collect a REAL orphan — the only case it
// exists for. When the owning repo is deleted, `git -C <tree> status` fails, so `dirty` stays
// undefined, and the `c.dirty !== false` guard sends it to skippedDirty. It shows up as a
// candidate every run and is skipped every run. Meanwhile the one path that DID reach the rmSync
// was a directory that answers git cleanly but is not a registered worktree — i.e. an independent
// repo that happened to sit under the base dir, whose COMMITTED history got deleted.
// A104 (2026-12-23): an orphan is no longer deleted by prune — a renamed or unplugged repository looks the same, and grok's
// unapplied work went with it. What A5 asked for (its garbage can be collected) is `remove` with force, below.
describe('A5, A104 — an orphan is named, never guessed away, and still collectable', () => {
  const OLD = 40 * 24 * 60 * 60 * 1000;
  const base = () => mkdtempSync(join(tmpdir(), 'grok-prune-'));

  const pruneDeps = (over: Record<string, unknown>) => ({
    now: () => OLD * 2,
    dirMtimeMs: () => OLD,
    ...over,
  });

  it('classifies a tree whose owner repo is gone as an orphan, not as dirty', async () => {
    const baseDir = base();
    const r = await pruneGrokWorktrees('/abs/repo', {}, pruneDeps({
      baseDir,
      listBaseDir: () => ['grok-mtofhrcg-enz2hr'],
      readGitFile: () => { throw new Error('ENOENT'); },
      gitEntryKind: () => 'none',
      captureGit: async () => { throw new Error('not a git repository'); },
    }) as never);
    expect(r.candidates[0].orphan).toBe(true);
    expect(r.message).toMatch(/고아/);
  });

  it('the shape the audit measured: .git file intact, owner repo deleted', async () => {
    // This is what the 7 leftover trees on the audit machine actually looked like. The `.git`
    // file still names its repo; the repo is gone; `git -C <tree> status` therefore fails and
    // `dirty` stays undefined. That is an orphan, not an undecidable tree.
    const baseDir = base();
    const removedDirs: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true }, pruneDeps({
      baseDir,
      listBaseDir: () => ['grok-mtofhrcg-enz2hr'],
      readGitFile: () => 'gitdir: /gone/repo/.git/worktrees/grok-mtofhrcg-enz2hr',
      gitEntryKind: () => 'file',
      captureGit: async () => { throw new Error('not a git repository'); },
      pathExists: () => false,
      removeDir: (path: string) => { removedDirs.push(path); },
      runGit: async () => {},
    }) as never);
    expect(r.candidates[0].orphan).toBe(true);
    expect(r.skippedOrphan).toEqual([join(baseDir, 'grok-mtofhrcg-enz2hr')]);
    expect(removedDirs).toEqual([]);
  });

  it('an owner that still exists keeps the undecidable-tree protection', async () => {
    // Owner repo present, but git will not answer for the tree. Nothing is known, so nothing is
    // deleted — the 2026-09-02 protection this item must not quietly undo.
    const baseDir = base();
    const removedDirs: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true }, pruneDeps({
      baseDir,
      listBaseDir: () => ['grok-mtofhrcg-enz2hr'],
      readGitFile: () => 'gitdir: /live/repo/.git/worktrees/grok-mtofhrcg-enz2hr',
      gitEntryKind: () => 'file',
      captureGit: async () => { throw new Error('cannot lock ref'); },
      pathExists: () => true,
      removeDir: (path: string) => { removedDirs.push(path); },
      runGit: async () => { throw new Error('nope'); },
    }) as never);
    expect(r.candidates[0].orphan).toBeUndefined();
    expect(removedDirs).toEqual([]);
    expect(r.skippedDirty.length).toBe(1);
  });
  it('remove with force deletes that orphan, which no repository can remove', async () => {
    const baseDir = base();
    const removedDirs: string[] = [];
    const wt = join(baseDir, 'grok-mtofhrcg-enz2hr');
    const deps = {
      baseDir,
      readGitFile: () => { throw new Error('ENOENT'); },
      gitEntryKind: () => 'none' as const,
      captureGit: async () => { throw new Error('not a git repository'); },
      removeDir: (path: string) => { removedDirs.push(path); },
      runGit: async () => { throw new Error('is not a working tree'); },
    };
    expect((await removeGrokWorktree('/abs/repo', wt, deps)).ok).toBe(false);
    expect(removedDirs).toEqual([]);
    expect((await removeGrokWorktree('/abs/repo', wt, deps, { force: true })).ok).toBe(true);
    expect(removedDirs).toEqual([wt]);
    // A `.git` DIRECTORY is a repository of its own, whatever git answers: never deleted this way.
    expect((await removeGrokWorktree('/abs/repo', wt, { ...deps, gitEntryKind: () => 'dir' as const }, { force: true })).ok).toBe(false);
    // A live owner whose git merely failed is not forgotten either.
    const live = { ...deps, gitEntryKind: () => 'file' as const, readGitFile: () => 'gitdir: /live/repo/.git/worktrees/x', pathExists: () => true };
    expect((await removeGrokWorktree('/abs/repo', wt, live, { force: true })).ok).toBe(false);
    expect(removedDirs).toEqual([wt]);
  });

  // FOUND BY GROK reviewing the first version of the A5 fix. Two independent slips lined up:
  //   - `hasGitFile` came from readFileSync('<tree>/.git'), which throws EISDIR on a `.git`
  //     DIRECTORY — so an ordinary checkout was indistinguishable from "git never knew this".
  //   - /^grok-[0-9a-z]+-[0-9a-z]+$/ matches `grok-build-plugin` and `grok-my-project`, names a
  //     person would plausibly give a checkout.
  // Together, with git missing from PATH (every status probe throws), a base dir full of real
  // repositories would classify as orphans at once and be deleted — the exact destruction A5
  // exists to end, reintroduced in a narrower shape.
  it('will not rmSync a real repository whose .git is a DIRECTORY, even when git cannot answer', async () => {
    const baseDir = base();
    const removedDirs: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true }, pruneDeps({
      baseDir,
      listBaseDir: () => ['grok-a5orphan-test1'],
      readGitFile: () => { throw Object.assign(new Error('EISDIR'), { code: 'EISDIR' }); },
      gitEntryKind: () => 'dir',
      captureGit: async () => { throw new Error('git: command not found'); },
      removeDir: (path: string) => { removedDirs.push(path); },
      runGit: async () => { throw new Error('git: command not found'); },
    }) as never);
    expect(r.candidates[0].orphan, 'a .git directory is a repository').toBeUndefined();
    expect(removedDirs).toEqual([]);
  });

  it('rejects names a person would plausibly choose', () => {
    for (const name of ['grok-build-plugin', 'grok-my-project', 'grok-a-b', 'grok-notes-2026']) {
      expect(isWrapperWorktreeName(name), name).toBe(false);
    }
    // What worktreeName() actually produces: grok-<base36 Date.now()>-<base36 random>.
    for (const name of ['grok-mtofhrcg-enz2hr', 'grok-mta7i1d4-7qfkf2', 'grok-mtog58a3-gy5nr2']) {
      expect(isWrapperWorktreeName(name), name).toBe(true);
    }
  });
  it('will not rmSync a directory this wrapper did not name', async () => {
    // Someone else's checkout that happens to live under the base dir. Orphan by every other
    // test, but not ours to delete.
    const baseDir = base();
    const removedDirs: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true }, pruneDeps({
      baseDir,
      listBaseDir: () => ['SCAManager'],
      readGitFile: () => { throw new Error('ENOENT'); },
      gitEntryKind: () => 'none',
      captureGit: async () => { throw new Error('not a git repository'); },
      removeDir: (path: string) => { removedDirs.push(path); },
      runGit: async () => {},
    }) as never);
    expect(removedDirs).toEqual([]);
    expect(r.removed).toEqual([]);
  });

  it('will not rmSync an independent repo that answers git cleanly', async () => {
    // The inverse direction, and the one that used to destroy committed history: status succeeds
    // (clean), but `git worktree remove` fails because git never registered this tree.
    const baseDir = base();
    const removedDirs: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true }, pruneDeps({
      baseDir,
      listBaseDir: () => ['grok-standalone-repo'],
      readGitFile: () => { throw new Error('ENOENT'); },
      gitEntryKind: () => 'none',
      captureGit: async () => ({ stdout: String(), stderr: String() }),
      removeDir: (path: string) => { removedDirs.push(path); },
      runGit: async () => { throw new Error('is not a working tree'); },
    }) as never);
    expect(removedDirs, 'committed history is not garbage').toEqual([]);
    expect(r.failed.length).toBe(1);
  });

  it('still refuses an orphan-shaped tree that git says is dirty', async () => {
    const baseDir = base();
    const removedDirs: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true }, pruneDeps({
      baseDir,
      listBaseDir: () => ['grok-mtofhrcg-enz2hr'],
      readGitFile: () => 'gitdir: /gone/repo/.git/worktrees/grok-mtofhrcg-enz2hr',
      gitEntryKind: () => 'file',
      captureGit: async () => ({ stdout: ' M a.ts', stderr: String() }),
      removeDir: (path: string) => { removedDirs.push(path); },
      runGit: async () => {},
    }) as never);
    expect(removedDirs).toEqual([]);
    expect(r.skippedDirty.length).toBe(1);
  });
});

// A38 (docs/10, MEASURED 2026-09-25 on the committed tree): the owner was read only from
// `<repo>/.git/worktrees/<name>`. A worktree hung off a BARE repository (`gitdir: …/proj.bare/
// worktrees/<name>`, measured on git 2.45) or a submodule (`…/.git/modules/<sub>/worktrees/<name>`)
// parsed to NO owner, and no owner read as "owner gone" — so one failed status probe (a 30 s timeout
// on a cold tree, git missing from the server's PATH) turned a live tree holding unapplied grok output
// into an "orphan", and prune(apply) deleted it. The same case in a normal layout was protected.
describe('A38 — a live worktree in any git layout is never an orphan', () => {
  const OLD = 40 * 24 * 60 * 60 * 1000;
  const name = 'grok-mtofhrcg-enz2hr';
  // Every file-system call below is injected, so the base dir is only a name — never created (a mkdtemp
  // here left one directory behind per test run).
  const probeFails = (gitFile: string, ownerExists: boolean, removed: string[]) => ({
    baseDir: join(tmpdir(), 'grok-prune-a38-never-created'),
    now: () => OLD * 2,
    dirMtimeMs: () => OLD,
    listBaseDir: () => [name],
    readGitFile: () => gitFile,
    gitEntryKind: () => 'file' as const,
    captureGit: async () => { throw new Error('git status timed out'); },
    pathExists: () => ownerExists,
    realPath: (p: string) => p,
    removeDir: (p: string) => { removed.push(p); },
    runGit: async () => {},
  });

  it('the audit payload: a bare-repo worktree whose status probe fails is skipped, not deleted', async () => {
    // The payload was measured on win32 (`D:/work/…`); a drive path is not absolute on POSIX, so the same
    // shape there is rooted at `/work` — found when the suite first ran in a Linux container.
    const root = process.platform === 'win32' ? 'D:/work' : '/work';
    const removed: string[] = [];
    const r = await pruneGrokWorktrees(`${root}/proj`, { apply: true, maxAgeDays: 7 },
      probeFails(`gitdir: ${root}/proj.bare/worktrees/${name}`, true, removed) as never);
    expect(r.candidates[0].owner).toBe(`${root}/proj.bare`);
    expect(r.candidates[0].orphan).toBeUndefined();
    expect(removed).toEqual([]);
    expect(r.skippedDirty.length).toBe(1);
  });

  it('a submodule worktree likewise', async () => {
    const removed: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true },
      probeFails(`gitdir: /home/u/super/.git/modules/sub/worktrees/${name}`, true, removed) as never);
    expect(r.candidates[0].owner).toBe('/home/u/super/.git/modules/sub');
    expect(removed).toEqual([]);
  });

  it('a .git file it cannot read at all is undecidable, and undecidable is protected', async () => {
    const removed: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true },
      probeFails('this is not a gitdir pointer', true, removed) as never);
    expect(r.candidates[0].orphan).toBeUndefined();
    expect(removed).toEqual([]);
  });

  it('still recognises the orphan in a bare layout, when the owner is not there', async () => {
    const removed: string[] = [];
    const r = await pruneGrokWorktrees('/abs/repo', { apply: true },
      probeFails(`gitdir: /gone/proj.bare/worktrees/${name}`, false, removed) as never);
    expect(r.candidates[0].orphan).toBe(true);
    expect(r.skippedOrphan.length).toBe(1);
    expect(removed).toEqual([]);
  });

  it('parseWorktreeOwner reads every layout git writes', () => {
    expect(parseWorktreeOwner(`gitdir: /home/u/proj/.git/worktrees/${name}\n`)).toBe('/home/u/proj');
    expect(parseWorktreeOwner(`gitdir: /home/u/proj.git/worktrees/${name}`)).toBe('/home/u/proj.git');
    expect(parseWorktreeOwner(`gitdir: /home/u/proj/.bare/worktrees/${name}/`)).toBe('/home/u/proj/.bare');
    expect(parseWorktreeOwner(`gitdir: /s/.git/modules/sub/worktrees/${name}`)).toBe('/s/.git/modules/sub');
    // A repository whose own path contains a `worktrees` folder: only the last pair counts.
    expect(parseWorktreeOwner(`gitdir: /home/worktrees/proj/.git/worktrees/${name}`)).toBe('/home/worktrees/proj');
    // Still not a worktree pointer: a separate-git-dir checkout names the git dir itself.
    expect(parseWorktreeOwner('gitdir: /home/u/proj/.git')).toBeUndefined();
  });

  it('a relative gitdir (git >= 2.48, worktree.useRelativePaths) resolves against the worktree', () => {
    const wt = join(tmpdir(), 'wt-base', name);
    const owner = parseWorktreeOwner(`gitdir: ../../proj/.git/worktrees/${name}`, wt);
    expect(owner).toBe(join(tmpdir(), 'proj'));
  });

  // The pre-merge review, with git 2.54: git writes the relative pointer between REAL paths, and the
  // base dir may be reached through a symlink (Linux) or junction (win32). Resolved lexically against
  // the linked path, the owner came out as a directory that does not exist — so a live tree whose status
  // probe failed was collected as an orphan, and a real apply failed on every run.
  it('a relative gitdir behind a symlinked base dir resolves against the real path', async () => {
    const root = process.platform === 'win32' ? 'D:/work' : '/work';
    const linked = `${root}/link/wts`;
    const real = `${root}/real/wts`;
    const owner = resolve(`${root}/real/src/proj`);
    const removed: string[] = [];
    const r = await pruneGrokWorktrees(`${root}/real/src/proj`, { apply: true }, {
      ...probeFails(`gitdir: ../../src/proj/.git/worktrees/${name}`, true, removed),
      baseDir: linked,
      realPath: (p: string) => resolve(p).replace(resolve(linked), resolve(real)),
      pathExists: (p: string) => resolve(p) === owner,
    } as never);
    expect(r.candidates[0].owner).toBe(owner);
    expect(r.candidates[0].orphan).toBeUndefined();
    expect(removed).toEqual([]);
  });

  // A 60 s cap: four git spawns, and vitest fails a synchronous test that ran past its limit too. Up to 3.1 s in the full
  // parallel suite on a Windows PC (2026-12-21), against the 5 s default.
  it('real git: a worktree added from a bare clone names the bare repository', () => {
    const root = mkdtempSync(join(tmpdir(), 'grok-bare-'));
    const main = join(root, 'main');
    const bare = join(root, 'main.bare');
    const wt = join(root, name);
    try {
      mkdirSync(main);
      execFileSync('git', ['init', '-q', main]);
      execFileSync('git', ['-C', main, '-c', 'user.email=a@b', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init']);
      execFileSync('git', ['clone', '-q', '--bare', main, bare]);
      execFileSync('git', ['-C', bare, 'worktree', 'add', '-q', wt]);
      const owner = parseWorktreeOwner(readFileSync(join(wt, '.git'), 'utf8'), wt);
      // `.native` on both sides: git writes the long name, and Node's JS realpath keeps an 8.3 short name — the GitHub
      // Windows runner's TEMP is `C:\Users\RUNNER~1\…`, so the same folder compared unequal (v0.2.36 PR CI; reproduced
      // with a short-name TEMP). The product only asks whether the owner exists, which either name answers.
      expect(owner && realpathSync.native(owner)).toBe(realpathSync.native(bare));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
