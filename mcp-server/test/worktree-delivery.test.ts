/**
 * A100–A104 (2026-12-23 service audit): what `apply`, `diff`, `remove` and `prune` say about grok's work must be where that
 * work is. Real git throughout; the payloads are the ones that reproduced each defect on the v0.2.68 bundle.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { applyGrokWorktree, diffGrokWorktree, pruneGrokWorktrees, removeGrokWorktree, runGitBounded } from '../src/worktree.js';

// A submodule set-up is a dozen git processes; the default 5 s is not enough for them on Windows (measured: 6-10 s).
vi.setConfig({ testTimeout: 60_000 });

const NAME = 'grok-mwwc0rcx-2ah3k4';
let root: string;
let baseDir: string;
let repo: string;
let wt: string;

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const put = (file: string, text: string): void => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const read = (...parts: string[]): string => readFileSync(join(...parts), 'utf8');
const newRepo = (dir: string, files: Record<string, string>): string => {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  for (const [k, v] of Object.entries({
    'user.name': 't', 'user.email': 't@example.invalid', 'core.autocrlf': 'false', 'commit.gpgsign': 'false',
  })) git(dir, 'config', k, v);
  for (const [f, text] of Object.entries(files)) put(join(dir, f), text);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  return dir;
};
const addWorktree = (): void => {
  wt = join(baseDir, NAME);
  git(repo, 'worktree', 'add', '-q', wt, '-b', `grok/${NAME}`, 'HEAD');
};
const status = (dir: string): string[] => git(dir, 'status', '--porcelain', '-uall').split('\n').filter(Boolean).sort();
const FORTY = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';

beforeEach(() => {
  root = mkdtempSync(join(realpathSync.native(tmpdir()), 'grok-delivery-'));
  baseDir = join(root, 'worktrees');
  mkdirSync(baseDir);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('A100 — the patch does not depend on the user\'s diff settings', () => {
  const settings: Array<[string, Record<string, string>]> = [
    ['diff.noprefix', { 'diff.noprefix': 'true' }],
    ['diff.mnemonicPrefix', { 'diff.mnemonicPrefix': 'true' }],
    ['a silent diff.external', { 'diff.external': 'true' }],
    ['color.ui and no context', { 'color.ui': 'always', 'diff.context': '0' }],
    ['core.safecrlf', { 'core.autocrlf': 'true', 'core.safecrlf': 'true' }],
    ['apply.whitespace=fix', { 'apply.whitespace': 'fix' }],
  ];
  it.each(settings)('%s: every file lands where grok wrote it, with its bytes', async (_name, config) => {
    repo = newRepo(join(root, 'repo'), { 'src/keep.ts': 'export const keep = 1;\n', 'a.txt': FORTY });
    addWorktree();
    for (const [k, v] of Object.entries(config)) git(repo, 'config', k, v);
    put(join(wt, 'src', 'feature', 'new.ts'), 'export const added = true;  \n');
    writeFileSync(join(wt, 'a.txt'), FORTY.replace('line 2\n', 'line 2 GROK\n'));
    const r = await applyGrokWorktree(repo, wt, { baseDir });
    expect(r).toMatchObject({ ok: true, filesChanged: ['a.txt', 'src/feature/new.ts'] });
    expect(existsSync(join(repo, 'feature'))).toBe(false);
    expect(read(repo, 'src', 'feature', 'new.ts').replace(/\r\n/g, '\n')).toBe('export const added = true;  \n');
    expect(read(repo, 'a.txt')).toContain('line 2 GROK');
  });

  it('a textconv driver does not write its converted text into the target', async () => {
    repo = newRepo(join(root, 'repo'), { '.gitattributes': '*.dat diff=up\n' });
    addWorktree();
    git(repo, 'config', 'diff.up.textconv', 'wc -c <');
    put(join(wt, 'n.dat'), 'real content\n');
    expect(await applyGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true });
    expect(read(repo, 'n.dat')).toBe('real content\n');
  });
});

describe('A101 — a failed apply leaves the target as it was', () => {
  const setup = (): string => {
    repo = newRepo(join(root, 'repo'), { 'a.txt': FORTY, 'm.txt': FORTY, 'z.txt': FORTY });
    addWorktree();
    for (const f of ['a.txt', 'm.txt', 'z.txt']) writeFileSync(join(wt, f), FORTY.replace('line 2\n', 'line 2 GROK\n'));
    put(join(wt, 'new', 'deep', 'n.txt'), 'n\n');
    const mine = FORTY.replace('line 38\n', 'line 38 USER WORK NOT COMMITTED\n');
    writeFileSync(join(repo, 'z.txt'), mine);
    return mine;
  };
  /** Everything real but the write itself, which stops half way as git does when a file is held open. */
  const halfApply = (damage: () => void) => async (args: string[], timeoutMs?: number): Promise<void> => {
    if (args.includes('apply') && !args.includes('--check')) {
      damage();
      throw new Error('error: unable to write file m.txt');
    }
    await runGitBounded(args, timeoutMs);
  };

  it('puts back the changed file, the deleted file with the user\'s own edit, and removes what was created', async () => {
    const mine = setup();
    const r = await applyGrokWorktree(repo, wt, {
      baseDir,
      runGit: halfApply(() => {
        writeFileSync(join(repo, 'a.txt'), 'half');
        rmSync(join(repo, 'z.txt'));
        put(join(repo, 'new', 'deep', 'n.txt'), 'n\n');
      }),
    });
    expect(r.ok).toBe(false);
    expect(read(repo, 'a.txt')).toBe(FORTY);
    expect(read(repo, 'z.txt')).toBe(mine);
    expect(existsSync(join(repo, 'new'))).toBe(false);
    expect(status(repo)).toEqual([' M z.txt']);
    expect(r.message).toContain('unable to write file m.txt');
    expect(r.message).toContain('되돌렸');
  });

  it('keeps the copies and names them when a file cannot be put back', async () => {
    const mine = setup();
    const r = await applyGrokWorktree(repo, wt, {
      baseDir,
      runGit: halfApply(() => {
        rmSync(join(repo, 'z.txt'));
        put(join(repo, 'z.txt', 'in-the-way'), 'x'); // a folder now sits where the file was
      }),
    });
    expect(r.ok).toBe(false);
    expect(r.message).toContain('z.txt');
    const kept = /grok-apply-[^\\/\s"'`]+/.exec(r.message)?.[0];
    expect(kept).toBeDefined();
    const dir = join(tmpdir(), kept!);
    try {
      const copies = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
        .map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'));
      expect(copies).toContain(mine);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // FOUND BY GROK refuting the first version: the message sent the user to a copy of a file that never existed.
  it('says a path that was not there before was not there, instead of pointing at a copy', async () => {
    setup();
    const r = await applyGrokWorktree(repo, wt, {
      baseDir,
      runGit: halfApply(() => put(join(repo, 'new', 'deep', 'n.txt', 'in-the-way'), 'x')),
    });
    expect(r.ok).toBe(false);
    expect(r.message).toContain('new/deep/n.txt (적용 전에는 없던 경로)');
    expect(r.message).not.toContain('grok-apply-');
    expect(existsSync(join(repo, 'new', 'deep', 'n.txt', 'in-the-way'))).toBe(true);
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('real git: a folder it may not write to', async () => {
    repo = newRepo(join(root, 'repo'), { 'a.txt': FORTY, 'm/m.txt': FORTY, 'z.txt': FORTY });
    addWorktree();
    for (const f of ['a.txt', 'm/m.txt', 'z.txt']) writeFileSync(join(wt, f), FORTY.replace('line 2\n', 'line 2 GROK\n'));
    const mine = FORTY.replace('line 38\n', 'line 38 USER WORK NOT COMMITTED\n');
    writeFileSync(join(repo, 'z.txt'), mine);
    chmodSync(join(repo, 'm'), 0o555);
    try {
      const r = await applyGrokWorktree(repo, wt, { baseDir });
      expect(r.ok).toBe(false);
      expect(read(repo, 'a.txt')).toBe(FORTY);
      expect(read(repo, 'z.txt')).toBe(mine);
      expect(read(repo, 'm', 'm.txt')).toBe(FORTY);
    } finally {
      chmodSync(join(repo, 'm'), 0o755);
    }
  });
});

const withSubmodule = (): void => {
  const lib = newRepo(join(root, 'lib'), { 'lib.txt': 'lib\n' });
  repo = newRepo(join(root, 'repo'), { 'README.md': 'readme\n' });
  git(repo, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', lib, 'vendor/lib');
  git(repo, 'commit', '-q', '-m', 'add submodule');
  addWorktree();
};

describe('A102 — work inside a submodule folder is seen', () => {
  it('diff lists it, apply says it was not delivered, remove refuses', async () => {
    withSubmodule();
    put(join(wt, 'vendor', 'lib', 'grok-wrote.ts'), 'export const work = 1;\n');
    const d = await diffGrokWorktree(wt, { baseDir });
    expect(d.filesChanged).toEqual(['vendor/lib/grok-wrote.ts']);
    const a = await applyGrokWorktree(repo, wt, { baseDir });
    expect(a.ok).toBe(false);
    expect(a.notApplied).toEqual(['vendor/lib']);
    const r = await removeGrokWorktree(repo, wt, { baseDir });
    expect(r.ok).toBe(false);
    expect(r.message).toContain('vendor/lib/grok-wrote.ts');
    expect(existsSync(join(wt, 'vendor', 'lib', 'grok-wrote.ts'))).toBe(true);
  });

  it('a checked-out submodule\'s edits are seen even when .gitmodules says ignore = all', async () => {
    withSubmodule();
    git(wt, 'config', '-f', '.gitmodules', 'submodule.vendor/lib.ignore', 'all');
    git(wt, 'commit', '-q', '-am', 'ignore');
    git(wt, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'update', '--init');
    writeFileSync(join(wt, 'vendor', 'lib', 'lib.txt'), 'changed by grok\n');
    expect((await diffGrokWorktree(wt, { baseDir })).filesChanged).toEqual(['vendor/lib']);
    expect(await applyGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: false, notApplied: ['vendor/lib'] });
    expect((await removeGrokWorktree(repo, wt, { baseDir })).ok).toBe(false);
  });

  // Measured: `git apply` answers a changed submodule commit with exit 0 and leaves the target's submodule where it was.
  it('a submodule moved to another commit is not reported as applied', async () => {
    withSubmodule();
    git(wt, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'update', '--init');
    const sub = join(wt, 'vendor', 'lib');
    writeFileSync(join(sub, 'lib.txt'), 'two\n');
    git(sub, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-am', 'two');
    writeFileSync(join(wt, 'README.md'), 'changed\n');
    expect(await applyGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: false, notApplied: ['vendor/lib'] });
    expect(status(repo)).toEqual([]);
  });

  it('prune sees it too: a tree whose only work is in a submodule folder is skipped', async () => {
    withSubmodule();
    put(join(wt, 'vendor', 'lib', 'grok-wrote.ts'), 'export const work = 1;\n');
    const r = await pruneGrokWorktrees(repo, { apply: true }, { baseDir, now: () => Date.now() + 30 * 86_400_000 });
    expect(r.skippedDirty).toEqual([wt]);
    expect(existsSync(join(wt, 'vendor', 'lib', 'grok-wrote.ts'))).toBe(true);
  });

  it('an untouched submodule changes nothing: a clean worktree still removes', async () => {
    withSubmodule();
    expect(await diffGrokWorktree(wt, { baseDir })).toMatchObject({ ok: true, filesChanged: [] });
    expect(await removeGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true });
  });
});

describe('A103 — a repository grok created inside the worktree', () => {
  it.each([['with a commit', true], ['without one', false]])('%s: apply writes nothing and names it; without it the rest applies', async (_n, commit) => {
    repo = newRepo(join(root, 'repo'), { 'README.md': 'readme\n' });
    addWorktree();
    put(join(wt, 'src', 'x.ts'), 'x\n');
    const pkg = join(wt, 'packages', 'new[pkg]');
    mkdirSync(pkg, { recursive: true });
    git(pkg, 'init', '-q', '-b', 'main');
    put(join(pkg, 'index.ts'), 'export const pkg = 1;\n');
    if (commit) {
      git(pkg, 'add', '-A');
      git(pkg, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 's');
    }
    const r = await applyGrokWorktree(repo, wt, { baseDir });
    expect(r).toMatchObject({ ok: false, notApplied: ['packages/new[pkg]'] });
    expect(r.filesChanged).toBeUndefined();
    expect(r.message).toContain('packages/new[pkg]');
    expect(status(repo)).toEqual([]);
    const d = await diffGrokWorktree(wt, { baseDir });
    expect(d.filesChanged.sort()).toEqual(['packages/new[pkg]/', 'src/x.ts']);
    expect(d.diffStat).toContain('src/x.ts');
    expect(d.message).toContain('packages/new[pkg]');
    renameSync(pkg, join(root, 'moved-out')); // what the refusal tells the caller to do
    expect(await applyGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true, filesChanged: ['src/x.ts'] });
    expect(status(repo)).toEqual(['?? src/x.ts']);
  });
});

describe('A105 — apply acts only between a worktree and a checkout', () => {
  it('refuses a plain folder under the base dir: git would act on the repository around it', async () => {
    repo = newRepo(join(root, 'repo'), { x: 'x\n' });
    const around = newRepo(join(root, 'worktrees'), { y: 'y\n' });
    put(join(around, 'y'), 'edited, not staged by its owner\n');
    const plain = join(baseDir, NAME);
    put(join(plain, 'n.txt'), 'n\n');
    expect((await applyGrokWorktree(repo, plain, { baseDir })).ok).toBe(false);
    expect(status(around)).toEqual([' M y', '?? ' + NAME + '/n.txt']);
    expect(status(repo)).toEqual([]);
  });

  it('refuses a target without a working tree instead of writing into the git folder', async () => {
    repo = newRepo(join(root, 'repo'), { x: 'x\n' });
    addWorktree();
    put(join(wt, 'n.txt'), 'n\n');
    const bare = join(root, 'bare.git');
    git(root, 'clone', '-q', '--bare', repo, bare);
    const r = await applyGrokWorktree(bare, wt, { baseDir });
    expect(r.ok).toBe(false);
    expect(r.message).toContain(bare);
    expect(existsSync(join(bare, 'n.txt'))).toBe(false);
  });
});

describe('a branch without a commit (git checkout --orphan) in the worktree — pre-merge review', () => {
  const orphanBranch = (): void => {
    repo = newRepo(join(root, 'repo'), { 'a.txt': 'a\n', 'src/k.ts': 'k\n' });
    addWorktree();
    git(wt, 'checkout', '-q', '--orphan', 'fresh');
    git(wt, 'rm', '-rfq', '.');
  };

  it('apply writes nothing and says why: with nothing to compare against, the deletions would go unsaid', async () => {
    orphanBranch();
    put(join(wt, 'new.txt'), 'new\n');
    const r = await applyGrokWorktree(repo, wt, { baseDir });
    expect(r.ok).toBe(false);
    expect(r.message).toContain('커밋이 없는 브랜치');
    expect(r.message).toContain(wt);
    expect(status(repo)).toEqual([]);
  });

  it('remove names the work it protects, and a tree with none is still removed', async () => {
    orphanBranch();
    put(join(wt, 'new.txt'), 'new\n');
    const refused = await removeGrokWorktree(repo, wt, { baseDir });
    expect(refused.ok).toBe(false);
    expect(refused.message).toContain('new.txt');
    rmSync(join(wt, 'new.txt'));
    expect(await removeGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true });
    expect(existsSync(wt)).toBe(false);
  });

  // MEASURED 2026-12-23, win32: a git our timeout killed rejects with code null, one killed from outside with code 1 — the
  // code `rev-parse --quiet` gives for a branch without a commit.
  it.each([null, 1])('a git that died (code %s) is not a branch without a commit: remove refuses', async (code) => {
    repo = newRepo(join(root, 'repo'), { 'a.txt': 'a\n' });
    addWorktree();
    const captureGit = async (args: string[], opts?: { env?: NodeJS.ProcessEnv }): ReturnType<typeof runGitBounded> => {
      if (args.includes('rev-parse') || args.includes('--branch')) throw Object.assign(new Error('Command failed'), { code });
      return runGitBounded(args, undefined, opts?.env);
    };
    expect(await removeGrokWorktree(repo, wt, { baseDir, captureGit })).toMatchObject({ ok: false });
    expect(existsSync(wt)).toBe(true);
  });

  it('diff says it could not look into submodule folders when git failed to list them, and only then', async () => {
    repo = newRepo(join(root, 'repo'), { 'a.txt': 'a\n' });
    addWorktree();
    put(join(wt, 'new.txt'), 'new\n');
    const captureGit = async (args: string[], opts?: { env?: NodeJS.ProcessEnv }): ReturnType<typeof runGitBounded> => {
      if (args.includes('ls-tree')) throw new Error('git timed out');
      return runGitBounded(args, undefined, opts?.env);
    };
    const r = await diffGrokWorktree(wt, { captureGit });
    expect(r).toMatchObject({ ok: true, filesChanged: ['new.txt'] });
    expect(r.message).toContain('서브모듈 폴더 안을 확인하지 못했습니다');
    expect((await diffGrokWorktree(wt)).message).toBeUndefined();
    git(wt, 'checkout', '-q', '--orphan', 'fresh');
    expect((await diffGrokWorktree(wt)).message).not.toContain('서브모듈');
  });
});

describe('A104 — prune does not delete work because its repository is away', () => {
  it('a worktree whose owner path is missing is kept; only remove with force, naming it, deletes it', async () => {
    mkdirSync(join(root, 'projects'));
    repo = newRepo(join(root, 'projects', 'repo'), { 'README.md': 'readme\n' });
    addWorktree();
    put(join(wt, 'unapplied.ts'), 'export const work = 1;\n');
    renameSync(join(root, 'projects'), join(root, 'projects-renamed'));
    const later = { baseDir, now: () => Date.now() + 30 * 86_400_000 };
    const preview = await pruneGrokWorktrees(root, {}, later);
    expect(preview.candidates[0].orphan).toBe(true);
    expect(preview.message).toContain('force:true');
    const kept = await pruneGrokWorktrees(root, { apply: true }, later);
    expect(kept.removed).toEqual([]);
    expect(kept.skippedOrphan).toEqual([wt]);
    expect(existsSync(join(wt, 'unapplied.ts'))).toBe(true);
    const other = newRepo(join(root, 'other'), { x: 'x\n' });
    expect((await removeGrokWorktree(other, wt, { baseDir })).ok).toBe(false);
    expect(existsSync(wt)).toBe(true);
    expect(await removeGrokWorktree(other, wt, { baseDir }, { force: true })).toMatchObject({ ok: true, branchDeleted: false });
    expect(existsSync(wt)).toBe(false);
  });

  it('advises force only for a folder it would work on: another name is left to the user', async () => {
    for (const name of [NAME, 'my-notes']) put(join(baseDir, name, '.git'), `gitdir: ${join(root, 'gone', '.git', 'worktrees', name)}\n`);
    const now = (): number => Date.now() + 30 * 86_400_000;
    const both = await pruneGrokWorktrees(root, { apply: true }, { baseDir, now });
    expect([...both.skippedOrphan].sort()).toEqual([join(baseDir, NAME), join(baseDir, 'my-notes')].sort());
    expect(both.message).toContain('force:true');
    expect(both.message).toContain('my-notes');
    rmSync(join(baseDir, NAME), { recursive: true });
    for (const apply of [true, false]) {
      const foreign = await pruneGrokWorktrees(root, { apply }, { baseDir, now });
      expect(foreign.message).not.toContain('force:true');
      expect(foreign.message).toContain('my-notes');
    }
  });

  it('force does not delete a folder of another name, nor a live worktree git refuses to remove', async () => {
    const other = newRepo(join(root, 'other'), { x: 'x\n' });
    const theirs = join(baseDir, 'my-notes');
    put(join(theirs, 'n.txt'), 'n\n');
    expect((await removeGrokWorktree(other, theirs, { baseDir }, { force: true })).ok).toBe(false);
    expect(existsSync(join(theirs, 'n.txt'))).toBe(true);
    repo = newRepo(join(root, 'repo'), { 'README.md': 'readme\n' });
    addWorktree();
    git(repo, 'worktree', 'lock', wt); // one --force does not remove a locked worktree
    expect((await removeGrokWorktree(repo, wt, { baseDir }, { force: true })).ok).toBe(false);
    expect(existsSync(join(wt, 'README.md'))).toBe(true);
  });
});

describe('A118 — what git keeps outside the files is not lost either', () => {
  const setup = (): void => {
    repo = newRepo(join(root, 'repo'), { 'run.sh': 'echo 1\n', 'a.txt': 'a\n' });
    // Windows' default, set on every platform: the working tree then cannot hold an executable bit, only the index can.
    git(repo, 'config', 'core.fileMode', 'false');
    addWorktree();
  };
  const mode = (dir: string, file: string): string => git(dir, 'ls-files', '-s', '--', file).slice(0, 6);

  it('apply leaves the worktree\'s index as it was: an executable bit, a staged file, an unstaged one', async () => {
    setup();
    git(wt, 'update-index', '--chmod=+x', 'run.sh');
    put(join(wt, 'staged.txt'), 's\n');
    git(wt, 'add', 'staged.txt');
    put(join(wt, 'loose.txt'), 'l\n');
    const before = status(wt);
    const r = await applyGrokWorktree(repo, wt, { baseDir });
    expect(r).toMatchObject({ ok: true, filesChanged: ['loose.txt', 'run.sh', 'staged.txt'] });
    expect(status(wt)).toEqual(before);
    expect(mode(wt, 'run.sh')).toBe('100755');
    expect(read(repo, 'loose.txt') + read(repo, 'staged.txt')).toBe('l\ns\n');
  });

  it('says which executable bit the target could not keep, and remove still protects it', async () => {
    setup();
    git(wt, 'update-index', '--chmod=+x', 'run.sh');
    const r = await applyGrokWorktree(repo, wt, { baseDir });
    expect(r.ok).toBe(true);
    expect(r.message).toContain('실행 비트');
    expect(r.message).toContain('run.sh');
    expect(r.message).toContain('git add --chmod=+x');
    expect(await removeGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: false });
    expect(existsSync(wt)).toBe(true);
  });

  it('says nothing about executable bits when none changed, or when the target keeps them', async () => {
    setup();
    put(join(wt, 'a.txt'), 'b\n');
    expect((await applyGrokWorktree(repo, wt, { baseDir })).message).not.toContain('실행 비트');
    git(repo, 'checkout', '-q', '--', 'a.txt');
    git(wt, 'update-index', '--chmod=+x', 'run.sh');
    git(repo, 'config', 'core.fileMode', 'true');
    // On Windows a repository that claims fileMode sees 100644 on disk, so only the claim is under test there.
    const r = await applyGrokWorktree(repo, wt, { baseDir });
    if (r.ok) expect(r.message).not.toContain('실행 비트');
  });

  it('an index that is gone is read from HEAD: no executable bit is taken for a change', async () => {
    repo = newRepo(join(root, 'repo'), { 'run.sh': 'echo 1\n', 'a.txt': 'a\n' });
    git(repo, 'config', 'core.fileMode', 'false');
    git(repo, 'update-index', '--chmod=+x', 'run.sh');
    git(repo, 'commit', '-q', '-m', 'x');
    addWorktree();
    put(join(wt, 'a.txt'), 'b\n');
    rmSync(git(wt, 'rev-parse', '--path-format=absolute', '--git-path', 'index').trim());
    expect(await applyGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true, filesChanged: ['a.txt'] });
  });

  // Found by Grok, measured on git 2.56: with core.splitIndex a write to the copy left a new sharedindex file in the repository.
  it('leaves nothing beside a split index', async () => {
    setup();
    git(repo, 'config', 'core.splitIndex', 'true');
    git(wt, 'update-index', '--split-index');
    for (let i = 0; i < 9; i++) put(join(wt, `new${i}.txt`), 'n\n');
    const gitDir = git(wt, 'rev-parse', '--absolute-git-dir').trim();
    const shared = () => readdirSync(gitDir).filter((f) => f.startsWith('sharedindex'));
    const before = shared();
    expect(before).toHaveLength(1);
    expect((await diffGrokWorktree(wt, { baseDir })).diffStat).toContain('new8.txt');
    expect((await applyGrokWorktree(repo, wt, { baseDir })).filesChanged).toHaveLength(9);
    expect(shared()).toEqual(before);
    expect(status(wt)).toHaveLength(9);
  });

  it('diff counts an executable bit that only the index holds, as its file list does', async () => {
    setup();
    git(wt, 'update-index', '--chmod=+x', 'run.sh');
    const r = await diffGrokWorktree(wt, { baseDir });
    expect(r.filesChanged).toEqual(['run.sh']);
    expect(r.diffStat).toContain('run.sh');
    expect(mode(wt, 'run.sh')).toBe('100755');
  });

  const strand = (): string => {
    setup();
    git(wt, 'checkout', '-q', '--detach');
    put(join(wt, 'work.txt'), 'grok\n');
    git(wt, 'add', '-A');
    git(wt, 'commit', '-q', '-m', 'work');
    return git(wt, 'rev-parse', 'HEAD').trim();
  };
  it('remove refuses while the worktree\'s HEAD is a commit no branch has, and names it', async () => {
    const sha = strand();
    const r = await removeGrokWorktree(repo, wt, { baseDir });
    expect(r.ok).toBe(false);
    expect(r.message).toContain(sha.slice(0, 12));
    expect(r.message).toContain('git branch');
    expect(r.message).toContain('force:true');
    expect(existsSync(join(wt, 'work.txt'))).toBe(true);
    git(repo, 'branch', 'keep', sha);
    expect(await removeGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true });
  });
  it.each([['a tag', 'refs/tags/v1'], ['a remote-tracking branch', 'refs/remotes/origin/work']])('%s holds the commit too', async (_label, ref) => {
    const sha = strand();
    git(repo, 'update-ref', ref, sha);
    expect(await removeGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true });
  });
  it('names the commit beside changed files too: applying the files and forcing would still lose it', async () => {
    const sha = strand();
    put(join(wt, 'more.txt'), 'm\n');
    const r = await removeGrokWorktree(repo, wt, { baseDir });
    expect(r.ok).toBe(false);
    expect(r.message).toContain('more.txt');
    expect(r.message).toContain(`git branch <이름> ${sha}`);
    expect((await pruneGrokWorktrees(repo, { maxAgeDays: 0 }, { baseDir })).candidates).toMatchObject([{ dirty: true, strandedCommit: sha }]);
    git(repo, 'branch', 'keep', sha);
    expect((await removeGrokWorktree(repo, wt, { baseDir })).message).not.toContain('git branch');
  });
  it('changed files stay known when git cannot say whether a branch holds the commit', async () => {
    strand();
    put(join(wt, 'more.txt'), 'm\n');
    const captureGit = async (args: string[], opts?: { env?: NodeJS.ProcessEnv; timeoutMs?: number }) => {
      if (args.includes('for-each-ref')) throw new Error('git was stopped');
      return runGitBounded(args, opts?.timeoutMs, opts?.env);
    };
    expect((await removeGrokWorktree(repo, wt, { baseDir, captureGit })).message).toContain('more.txt');
    expect((await pruneGrokWorktrees(repo, { maxAgeDays: 0 }, { baseDir, captureGit })).candidates).toMatchObject([{ dirty: true }]);
    // With clean files the commit is all there is to know, and it is not known: kept, not called clean.
    rmSync(join(wt, 'more.txt'));
    expect((await removeGrokWorktree(repo, wt, { baseDir, captureGit })).ok).toBe(false);
    expect((await pruneGrokWorktrees(repo, { maxAgeDays: 0, apply: true }, { baseDir, captureGit })).skippedDirty).toEqual([wt]);
  });
  it('a ref only this worktree has does not count: it goes with the worktree', async () => {
    const sha = strand();
    git(wt, 'update-ref', 'refs/worktree/mine', sha);
    expect(await removeGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: false });
  });
  it('force removes it, and a detached HEAD without a commit of its own needs no force', async () => {
    strand();
    expect(await removeGrokWorktree(repo, wt, { baseDir }, { force: true })).toMatchObject({ ok: true });
    addWorktree();
    git(wt, 'checkout', '-q', '--detach');
    expect(await removeGrokWorktree(repo, wt, { baseDir })).toMatchObject({ ok: true, branchDeleted: true });
  });
  it('prune keeps it, and its preview says so', async () => {
    const strandedCommit = strand();
    const preview = await pruneGrokWorktrees(repo, { maxAgeDays: 0 }, { baseDir });
    expect(preview.candidates).toMatchObject([{ dirty: true, strandedCommit }]);
    expect(preview.message).toContain('어느 브랜치에도 없는 커밋');
    expect(preview.message).toContain('git branch');
    const r = await pruneGrokWorktrees(repo, { maxAgeDays: 0, apply: true }, { baseDir });
    expect(r).toMatchObject({ removed: [], skippedDirty: [wt] });
    expect(r.message).toContain('어느 브랜치에도 없는 커밋');
    expect(r.message).toContain('git branch');
    expect(existsSync(wt)).toBe(true);
    git(repo, 'branch', 'keep', strandedCommit);
    const after = await pruneGrokWorktrees(repo, { maxAgeDays: 0 }, { baseDir });
    expect(after.candidates).toMatchObject([{ dirty: false }]);
    expect(after.candidates[0]).not.toHaveProperty('strandedCommit');
    expect(after.message).not.toContain('git branch');
  });
});
