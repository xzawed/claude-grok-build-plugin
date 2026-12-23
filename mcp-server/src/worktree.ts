import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync,
  rmSync, rmdirSync, statSync, symlinkSync, writeFileSync, type Stats,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { segmentsInRepo } from './overlap.js';
import { parsePorcelain, statusEntries, STATUS_ARGS } from './git-porcelain.js';

const execFileAsync = promisify(execFile);

export type GitRunner = (args: string[], timeoutMs?: number) => Promise<void>;
/**
 * `env` overrides are merged over the inherited environment for one call. It exists for
 * GIT_INDEX_FILE (see `captureDiffStat`): staging is the only way to make git count untracked
 * files, and a throwaway index is the only way to stage without touching the repository.
 */
export type GitCapture = (
  args: string[],
  opts?: { env?: NodeJS.ProcessEnv; timeoutMs?: number },
) => Promise<{ stdout: string; stderr: string }>;

export interface WorktreeDeps {
  runGit?: GitRunner;
  captureGit?: GitCapture;
  baseDir?: string;
  name?: string;
  /**
   * Is `<path>/.git` a file (linked worktree), a directory (an independent REPOSITORY) or
   * absent? Two separate gates need this and neither can get it from `readFileSync`, which
   * throws EISDIR on a directory and cannot distinguish that from "absent".
   */
  gitEntryKind?: (worktreePath: string) => 'file' | 'dir' | 'none';
  /** Reads `<worktree>/.git`, which for a linked worktree is a FILE, not a directory. */
  readGitFile?: (worktreePath: string) => string;
  removeDir?: (path: string) => void;
  /** A5: does the owning repo still exist? A `.git` file pointing at a missing repo is an orphan. */
  pathExists?: (path: string) => boolean;
  /** A38: the tree's real path — what git measured a RELATIVE gitdir pointer from. */
  realPath?: (path: string) => string;
}

export const defaultGitEntryKind = (wt: string): 'file' | 'dir' | 'none' => {
  try {
    return statSync(join(wt, '.git')).isDirectory() ? 'dir' : 'file';
  } catch {
    return 'none';
  }
};

/**
 * Every git call this module makes is bounded. An unbounded one is not merely slow: git can
 * block indefinitely (a stdin-reading plumbing command, a credential helper, a contended lock),
 * and createGrokWorktree / applyGrokWorktree run BEFORE and OUTSIDE the grok spawn timer, so a
 * hung git makes runDelegate ignore its own timeout_ms and never settle.
 */
export const GIT_TIMEOUT_MS = 30_000;

/**
 * Budget for git calls that are bulk file I/O rather than metadata: a `worktree add` is a full
 * checkout of HEAD and a `worktree remove --force` deletes that whole tree again. Measured: the
 * 30s metadata budget SIGTERM-killed a 20,000-file checkout at 87% and a 6,000-file repo already
 * spent 31-61% of it, so sharing one constant broke `worktree: true` on large repos. Still finite
 * — a wedged git must not hang the server forever — but far above real checkout time.
 */
export const GIT_BULK_TIMEOUT_MS = 600_000;
export const GIT_MAX_BUFFER = 16 * 1024 * 1024;

/** Single bounded git entry point shared by both default runners. Rejects on non-zero exit. */
export async function runGitBounded(
  args: string[],
  timeoutMs: number = GIT_TIMEOUT_MS,
  env?: NodeJS.ProcessEnv,
): Promise<{ stdout: string; stderr: string }> {
  const { stdout, stderr } = await execFileAsync('git', args, {
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: GIT_MAX_BUFFER,
    // Merged, never replaced: git needs PATH, and on win32 also SystemRoot/USERPROFILE.
    ...(env ? { env: { ...process.env, ...env } } : {}),
  });
  return { stdout: String(stdout ?? ''), stderr: String(stderr ?? '') };
}

const defaultRunGit: GitRunner = async (args, timeoutMs) => {
  await runGitBounded(args, timeoutMs);
};

const defaultCaptureGit: GitCapture = (args, opts) => runGitBounded(args, opts?.timeoutMs, opts?.env);

/**
 * Byte-exact git capture for the apply patch. Identical bounds to `runGitBounded`, but
 * `encoding: 'buffer'` so no lossy decode happens between git and the patch file.
 */
async function defaultCapturePatchBytes(args: string[], env: NodeJS.ProcessEnv): Promise<Buffer> {
  const { stdout } = await execFileAsync('git', args, {
    encoding: 'buffer',
    timeout: GIT_BULK_TIMEOUT_MS,
    maxBuffer: GIT_MAX_BUFFER,
    env: { ...process.env, ...env },
  });
  return Buffer.isBuffer(stdout) ? stdout : Buffer.from(String(stdout ?? ''), 'utf8');
}

export function defaultWorktreeBaseDir(): string {
  return join(homedir(), '.grok-build', 'worktrees');
}

/**
 * A35: a stand-in for the folder a worktree run's grok will work in, asked about before that folder
 * exists. Never created. `createGrokWorktree` names each worktree fresh, so the real name cannot be
 * known in advance — and it does not need to be, for the one question asked of this path (where a
 * relative GROK_HOME resolves). A home inside the new worktree lands in a fresh checkout, which holds
 * no session whatever it is called (short of a session file committed to the repository); a home
 * that climbs out of it (`../x`) does not depend on the name at all.
 *
 * Fresh on every call, like the real one. FOUND BY GROK reviewing the first version, which used one
 * fixed name, and MEASURED on the built bundle: with a session planted in that folder — the path the
 * refusal message printed — the check passed and grok, in a different fresh folder, had none.
 *
 * `cwd` adds the subfolder grok will start in (A109): `..` from there is not `..` from the worktree's root.
 */
export function newWorktreeStandIn(cwd?: string): string {
  return join(defaultWorktreeBaseDir(), `(새 worktree ${Math.random().toString(36).slice(2, 10)})`, ...(cwd === undefined ? [] : segmentsInRepo(cwd)));
}

// Worktrees and the delegation history share the parent ~/.grok-build, so whichever writes
// first fixes its permissions — and `mkdirSync(recursive)` without a mode creates it 0755 on
// POSIX. Kept equal to HISTORY_DIR_MODE so the outcome does not depend on call order.
// (Only affects dirs created from now on; mode applies at creation.)
export const WORKTREE_DIR_MODE = 0o700;

export function worktreeName(): string {
  return `grok-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Creates a fresh git worktree at <baseDir>/<name> on a new branch grok/<name>
// based on the current HEAD of the repo at cwd. Returns the worktree path.
// Throws if cwd is not a git repo / has no commits / git otherwise fails.
// grok's own --worktree flag is a headless no-op, so the wrapper manages the
// worktree and points grok's --cwd at the returned path.
export async function createGrokWorktree(cwd: string, deps: WorktreeDeps = {}): Promise<string> {
  const name = deps.name ?? worktreeName();
  const baseDir = deps.baseDir ?? defaultWorktreeBaseDir();
  const runGit = deps.runGit ?? defaultRunGit;
  const path = join(baseDir, name);
  mkdirSync(baseDir, { recursive: true, mode: WORKTREE_DIR_MODE });
  // The cleanup below must not delete a branch we did not create. `worktree add -b` fails when
  // the name is already taken, and `branch -d` would then silently destroy a pre-existing
  // MERGED branch of the same name. Reachable whenever a caller supplies its own `name`.
  let branchPreexisted = false;
  try {
    await runGit(['-C', cwd, 'rev-parse', '--verify', '--quiet', `refs/heads/grok/${name}`]);
    branchPreexisted = true;
  } catch {
    // no such branch — a branch created below is ours to remove again
  }
  try {
    await runGit(['-C', cwd, 'worktree', 'add', path, '-b', `grok/${name}`, 'HEAD'], GIT_BULK_TIMEOUT_MS);
  } catch (e) {
    // A killed or failed checkout leaves three things behind: the partial directory, a
    // `.git/worktrees/<name>` registration, and the branch. Nothing ran inside the tree yet, so
    // discarding all three is safe and keeps a timeout from becoming a permanent leak.
    try { await runGit(['-C', cwd, 'worktree', 'remove', '--force', path], GIT_BULK_TIMEOUT_MS); } catch { /* may not be registered */ }
    try { await runGit(['-C', cwd, 'worktree', 'prune']); } catch { /* best effort */ }
    if (!branchPreexisted) {
      try { await runGit(['-C', cwd, 'branch', '-d', `grok/${name}`]); } catch { /* may not exist */ }
    }
    throw e;
  }
  return path;
}

export interface DelegationWorktree {
  /** The worktree itself — what `worktreePath` reports and grok_build_worktree takes. */
  path: string;
  /** The folder in it that stands for the caller's `cwd`. */
  workIn: string;
}

/**
 * A109 (docs/10, MEASURED 2026-12-23): `git worktree add` always checks out the whole repository, so a delegation asked for
 * `packages/api` with worktree:true ran at the repository's root — another folder's instructions, and relative paths in the
 * prompt that named nothing. grok now starts in the same subfolder. A subfolder HEAD does not hold (new, ignored) is made: the
 * caller's folder exists, and falling back to the root is the defect itself. The prefix is read before anything is created, so
 * a git that cannot answer leaves nothing behind.
 */
export async function createDelegationWorktree(cwd: string, deps: WorktreeDeps = {}): Promise<DelegationWorktree> {
  const captureGit = deps.captureGit ?? defaultCaptureGit;
  const prefix = (await captureGit(['-C', cwd, 'rev-parse', '--show-prefix'])).stdout.replace(/\r?\n$/, '');
  const path = await createGrokWorktree(cwd, deps);
  let workIn = path;
  try {
    for (const segment of prefix.split('/').filter(Boolean)) {
      workIn = join(workIn, segment);
      const kind = lstatSync(workIn, { throwIfNoEntry: false });
      if (kind === undefined) mkdirSync(workIn);
      // A link HEAD holds where the caller has a folder could lead out of the worktree, and a file is no folder to work in.
      else if (!kind.isDirectory()) throw new Error(`HEAD의 ${prefix} 경로에 폴더가 아닌 것이 있습니다: ${segment}`);
    }
  } catch (e) {
    const runGit = deps.runGit ?? defaultRunGit;
    try { await runGit(['-C', cwd, 'worktree', 'remove', '--force', path], GIT_BULK_TIMEOUT_MS); } catch { /* listed by grok_build_worktree */ }
    // A remove that failed after the folder was gone leaves its registration, and with it the branch (FOUND BY BUGBOT).
    try { await runGit(['-C', cwd, 'worktree', 'prune']); } catch { /* best effort */ }
    try { await runGit(['-C', cwd, 'branch', '-d', `grok/${basename(path)}`]); } catch { /* best effort */ }
    if (!existsSync(path)) throw e;
    throw new Error(`${e instanceof Error ? e.message : String(e)}; 만든 worktree를 치우지 못했습니다: ${path}`);
  }
  return { path, workIn };
}

/**
 * realpath as far up the tree as the filesystem allows, then re-attach the part that does not
 * exist yet.
 *
 * FOUND 2026-09-13: the previous body wrapped BOTH realpathSync calls in one try/catch, so a
 * throw on either side dropped BOTH to a lexical comparison. realpathSync throws when the last
 * component is missing — the normal shape of a path handed in for removal — and at that moment
 * symlinked ANCESTORS stopped being resolved too. A junction at `<base>/out` pointing outside
 * then made `<base>/out/missing` look contained when it is not. Resolving the deepest existing
 * ancestor keeps the symlink resolution that matters while still tolerating a missing leaf.
 *
 * Deliberate limit (named by the same review): every realpathSync throw is treated as "missing"
 * and walked past, so a DANGLING or unreadable junction under baseDir is joined as a lexical
 * child of the last resolvable ancestor. That is benign here — an entry that cannot be resolved
 * has no outside target to reach, and git will not have a worktree registered behind it either,
 * so the worst case is removing a broken link that really does live inside baseDir.
 */
function realpathDeepest(p: string): string {
  const tail: string[] = [];
  let cur = p;
  for (;;) {
    try {
      return tail.length ? join(realpathSync(cur), ...tail) : realpathSync(cur);
    } catch {
      const parent = dirname(cur);
      if (parent === cur) return p; // hit the root with nothing resolvable
      tail.unshift(basename(cur));
      cur = parent;
    }
  }
}

/** Windows filesystems are case-insensitive, so a case-only difference is the SAME path. */
function comparable(p: string): string {
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

/**
 * True if `candidate` is strictly inside `baseDir`, with symlinks resolved.
 * Prevents `git worktree remove` on arbitrary paths.
 */
export function isPathInsideBase(candidate: string, baseDir: string): boolean {
  if (!isAbsolute(candidate) || !isAbsolute(baseDir)) return false;
  // Resolved independently on purpose: one side failing must not weaken the other.
  const cand = comparable(realpathDeepest(resolve(candidate)));
  const base = comparable(realpathDeepest(resolve(baseDir)));
  const prefix = base.endsWith(sep) ? base : base + sep;
  return cand === base ? false : cand.startsWith(prefix);
}

export interface WorktreeListEntry {
  path: string;
  head?: string;
  branch?: string;
  bare?: boolean;
  detached?: boolean;
  locked?: boolean;
  prunable?: boolean;
}

/** Parse `git worktree list --porcelain` into entries. */
export function parseWorktreePorcelain(text: string): WorktreeListEntry[] {
  const entries: WorktreeListEntry[] = [];
  let cur: WorktreeListEntry | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('worktree ')) {
      if (cur) entries.push(cur);
      cur = { path: line.slice('worktree '.length) };
      continue;
    }
    if (!cur) continue;
    if (line.startsWith('HEAD ')) cur.head = line.slice(5);
    else if (line.startsWith('branch ')) cur.branch = line.slice(7);
    else if (line === 'bare') cur.bare = true;
    else if (line === 'detached') cur.detached = true;
    else if (line.startsWith('locked')) cur.locked = true;
    else if (line === 'prunable' || line.startsWith('prunable ')) cur.prunable = true;
    else if (line === '') {
      entries.push(cur);
      cur = null;
    }
  }
  if (cur) entries.push(cur);
  return entries;
}

export interface ListWorktreesResult {
  ok: boolean;
  worktrees: WorktreeListEntry[];
  message?: string;
}

export async function listRepoWorktrees(cwd: string, deps: WorktreeDeps = {}): Promise<ListWorktreesResult> {
  if (!isAbsolute(cwd)) {
    return { ok: false, worktrees: [], message: 'cwd는 절대 경로여야 합니다.' };
  }
  const capture = deps.captureGit ?? defaultCaptureGit;
  try {
    const { stdout } = await capture(['-C', cwd, 'worktree', 'list', '--porcelain']);
    return { ok: true, worktrees: parseWorktreePorcelain(stdout) };
  } catch (e) {
    return {
      ok: false,
      worktrees: [],
      message: `git worktree list 실패: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

export interface DiffWorktreeResult {
  ok: boolean;
  worktreePath: string;
  filesChanged: string[];
  diffStat?: string;
  message?: string;
}

/**
 * What a worktree holds, for diff, apply, remove and prune alike — so the four cannot disagree.
 *
 * A102, A103 (2026-12-23 audit, reproduced on the v0.2.68 bundle): a patch carries files of ONE repository. A worktree does
 * not check submodules out, so what grok writes into that empty folder is invisible to `git status`: diff said nothing had
 * changed, apply said there was nothing to apply, and remove deleted it without force. A repository grok created inside the
 * tree became an empty folder in the target under ok:true.
 */
interface WorktreeWork {
  /** Every path that holds work: git's own list, then the files inside submodule folders git does not look into. */
  changed: string[];
  /** Folders (repo-relative, no trailing slash) whose content no patch can carry. */
  undeliverable: string[];
  /** The nested repositories among them — `git add -A` must not be given these. */
  nestedRepos: string[];
}

/** Files and links under `dir`, links not followed. */
function filesUnder(dir: string, prefix: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e; // a folder that cannot be read is not an empty one
  }
  return entries.flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`]));
}

const isRealDirectory = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

/**
 * Where the worktree's HEAD is. `unborn`: a branch without a commit yet (`git checkout --orphan`, a new repository). Read from
 * what git says, not from a failure: a git killed from outside exits 1 on win32, as `rev-parse --quiet` does for such a branch
 * (measured). Throws when git cannot answer.
 */
async function readHead(worktreePath: string, capture: GitCapture): Promise<{ unborn: boolean; detachedAt?: string }> {
  const { stdout } = await capture(['-C', worktreePath, 'status', '--porcelain=v2', '--branch', '-uno', '--ignore-submodules=all']);
  const oid = /^# branch\.oid (\S+)$/m.exec(stdout)?.[1];
  const detached = /^# branch\.head \(detached\)$/m.test(stdout);
  return { unborn: oid === '(initial)', ...(detached && oid !== undefined ? { detachedAt: oid } : {}) };
}

const keepCommand = (commit: string): string => `\`git branch <이름> ${commit}\``;

/**
 * A118 (docs/10, MEASURED 2026-12-23): a commit made on a detached HEAD is held by the worktree alone — `worktree remove` takes
 * its HEAD and reflog with it, and the tree reads clean, so remove and prune deleted it without a word. Returns that commit, or
 * undefined when a branch, a tag or a remote holds it. Refs only this worktree has (refs/worktree, refs/bisect) go with it, so
 * they do not count. Throws when git cannot answer.
 */
async function strandedCommit(worktreePath: string, capture: GitCapture): Promise<string | undefined> {
  const { detachedAt } = await readHead(worktreePath, capture);
  if (detachedAt === undefined) return undefined;
  const { stdout } = await capture([
    '-C', worktreePath, 'for-each-ref', '--count=1', `--contains=${detachedAt}`, '--format=%(refname)', 'refs/heads', 'refs/tags', 'refs/remotes',
  ]);
  return stdout.trim() === '' ? detachedAt : undefined;
}

/**
 * Runs `use` with a throwaway copy of the worktree's index, so staging everything writes nothing in the repository but loose
 * blobs. A copy, not HEAD's tree: on a file system without an executable bit (core.fileMode=false, Windows' default) only the
 * index holds that bit. A118: apply used to stage in the real index and `reset` it, which lost whatever only the index held.
 */
async function withIndexCopy<T>(
  worktreePath: string, capture: GitCapture, use: (env: NodeJS.ProcessEnv) => Promise<T>,
): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'grok-index-'));
  try {
    const env = { GIT_INDEX_FILE: join(dir, 'index') };
    const { stdout } = await capture(['-C', worktreePath, 'rev-parse', '--git-path', 'index']);
    const index = resolve(worktreePath, stdout.replace(/\r?\n$/, ''));
    if (statSync(index, { throwIfNoEntry: false })?.isFile()) copyFileSync(index, env.GIT_INDEX_FILE);
    else await capture(['-C', worktreePath, ...WHOLE_INDEX, 'read-tree', 'HEAD'], { env });
    return await use(env);
  } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* a temp folder */ }
  }
}

/**
 * Submodule paths in the commit the worktree is on. `-d` leaves the files out of the listing, so its size follows the number
 * of folders. A branch without a commit has none that git status does not list. Throws when git cannot answer.
 */
async function submodulePaths(worktreePath: string, capture: GitCapture): Promise<string[]> {
  if ((await readHead(worktreePath, capture)).unborn) return [];
  const { stdout } = await capture(['-C', worktreePath, 'ls-tree', '-r', '-d', '-z', '--full-tree', 'HEAD']);
  return stdout.split('\0').flatMap((line) => /^160000 commit [0-9a-f]+\t(.+)$/s.exec(line)?.[1] ?? []);
}

/** `submodules` undefined: git could not list them, and only what git status says is known. */
function readWork(worktreePath: string, zStatus: string, submodules: string[] | undefined): WorktreeWork {
  const links = new Set(submodules ?? []);
  const undeliverable: string[] = [];
  const nestedRepos: string[] = [];
  const reported = new Set<string>();
  for (const { xy, path } of statusEntries(zStatus)) {
    const folder = path.replace(/\/$/, '');
    reported.add(folder);
    // Under -uall a listed path that is a folder on disk is a nested repository (untracked, with a trailing slash) or a submodule
    // grok added. A listed submodule of HEAD was edited inside, removed, or moved to another commit: `git apply` answers that
    // hunk with exit 0 and changes nothing (measured).
    if (path !== folder) nestedRepos.push(folder);
    if (links.has(folder) || (!xy.includes('D') && isRealDirectory(join(worktreePath, folder)))) {
      undeliverable.push(folder);
    }
  }
  const hidden: string[] = [];
  for (const link of links) {
    // With a `.git` of its own git looks inside and has listed what it found.
    if (reported.has(link) || existsSync(join(worktreePath, link, '.git'))) continue;
    const files = filesUnder(join(worktreePath, link), `${link}/`);
    if (files.length === 0) continue;
    hidden.push(...files);
    undeliverable.push(link);
  }
  return { changed: [...parsePorcelain(zStatus), ...hidden], undeliverable, nestedRepos };
}

/** STATUS_ARGS, and submodules looked into whatever `.gitmodules` or the config says to ignore. */
const WORK_STATUS_ARGS = [...STATUS_ARGS, '--ignore-submodules=none'];

const undeliverableNote = (paths: string[]): string =>
  `서브모듈이나 별도 git 저장소라 패치로 옮길 수 없는 폴더: ${paths.join(', ')}`;

/** A92: without it git C-quotes a non-ASCII name into octal escapes. A git option, so it goes before the subcommand. */
const PLAIN_NAMES = ['-c', 'core.quotepath=false'];

/** A100: with core.safecrlf=true in the user's config `add -A` fails on a line ending it would convert. Nothing is committed here. */
// Only ever run on a copy of the index (withIndexCopy), which is written whole: with the user's core.splitIndex git puts the
// shared half of it in the repository (found by Grok, measured on git 2.56).
const WHOLE_INDEX = ['-c', 'core.splitIndex=false'];
const STAGE_ALL = [...WHOLE_INDEX, '-c', 'core.safecrlf=false', 'add', '-A'];

/**
 * A100 (2026-12-23 audit, reproduced on the v0.2.68 bundle): `git diff` obeys the user's own diff settings. With
 * diff.noprefix the patch had no a/ b/, so a new src/feature/new.ts landed as feature/new.ts under ok:true; a textconv driver
 * wrote its converted text into the target; a silent diff.external read as "no changes". The plumbing command ignores the
 * display settings and runs no driver unless asked (the flags only state that). --no-renames: every touched path is named, deletions included.
 */
const STAGED_DIFF = ['diff-index', '--cached', '--no-renames', '--no-ext-diff', '--no-textconv', '--no-color'];

/**
 * The stat that agrees with the file list beside it.
 *
 * A8 (docs/10, MEASURED 2026-09-06 against the shipped bundle) — one response contradicting
 * itself, with the authoritative-looking half wrong:
 *   filesChanged: ["tracked.txt", "hello.txt", "newdir/nested.txt"]
 *   diffStat:     "tracked.txt | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)"
 *
 * No form of `git diff` can see an untracked file, and untracked files are the bulk of what
 * grok produces under --always-approve. Staging is the only way to make git count them, which
 * is why `apply` can (it stages with `add -A` on purpose) and `diff` must not: leaving the index
 * staged would change what a later apply — or the owner's own ` git commit ` — picks up. The
 * queue proposed add -A -> stat -> reset; that is a mutation with a window, and a crash between
 * the two leaves the worktree staged with no one to unstage it.
 *
 * GIT_INDEX_FILE gives the same view against a throwaway index OUTSIDE the worktree, so no
 * index, ref or file in the repository is written. It does write loose blob objects for the
 * staged content — unreferenced, and pruned by the next gc — which is the one trace it leaves.
 *
 * Falls back to the tracked-only stat rather than failing the inspection. An unborn HEAD fails both, and this throws:
 * diffGrokWorktree then answers with the file list and says the stat is missing (A95).
 */
export async function captureDiffStat(worktreePath: string, capture: GitCapture, nestedRepos: string[] = []): Promise<string> {
  // A tmpdir that cannot be written, or an add -A too slow for the git budget on a very large worktree, is a reason to fall
  // back to the tracked-only stat, not to fail the whole inspection.
  try {
    return await withIndexCopy(worktreePath, capture, async (env) => {
      // A103: a nested repository without a commit makes `add -A` fail for the whole tree.
      const excluded = nestedRepos.length > 0 ? ['--', '.', ...nestedRepos.map((p) => `:(exclude,literal)${p}`)] : [];
      await capture(['-C', worktreePath, ...STAGE_ALL, ...excluded], { env });
      return (await capture(['-C', worktreePath, ...PLAIN_NAMES, 'diff', '--cached', '--stat', 'HEAD'], { env })).stdout;
    });
  } catch {
    const { stdout } = await capture(['-C', worktreePath, ...PLAIN_NAMES, 'diff', 'HEAD', '--stat']);
    return stdout;
  }
}

export async function diffGrokWorktree(
  worktreePath: string,
  deps: WorktreeDeps = {},
): Promise<DiffWorktreeResult> {
  if (!isAbsolute(worktreePath)) {
    return { ok: false, worktreePath, filesChanged: [], message: 'worktreePath는 절대 경로여야 합니다.' };
  }
  const capture = deps.captureGit ?? defaultCaptureGit;
  try {
    const { stdout: zStatus } = await capture([
      // -uall for the same reason delegate.ts uses it: an untracked directory otherwise
      // collapses to one entry, so `worktree diff` under-reports exactly the new files that
      // `worktree apply` (add -A) enumerates in full — one tool disagreeing with itself.
      '-C', worktreePath, ...WORK_STATUS_ARGS,
    ]);
    const submodules = await submodulePaths(worktreePath, capture).catch(() => undefined);
    const work = readWork(worktreePath, zStatus, submodules);
    const filesChanged = work.changed;
    // A95: the stat needs a HEAD. In a repository without a commit it failed, and took the list just read down with it.
    let stat = '';
    let message = [
      work.undeliverable.length > 0
        ? `${undeliverableNote(work.undeliverable)}. 이 폴더가 있는 동안 apply는 아무것도 적용하지 않습니다.` : '',
      submodules === undefined ? '서브모듈 폴더 안을 확인하지 못했습니다 — 그 안의 파일은 filesChanged에 없을 수 있습니다.' : '',
    ].filter(Boolean).join(' ') || undefined;
    try {
      stat = await captureDiffStat(worktreePath, capture, work.nestedRepos);
    } catch (e) {
      message = [message, `diffStat을 만들지 못했습니다(커밋이 없는 저장소에는 비교할 HEAD가 없습니다) — filesChanged는 정상입니다: ${e instanceof Error ? e.message : String(e)}`]
        .filter(Boolean).join(' ');
    }
    return {
      ok: true,
      worktreePath,
      filesChanged,
      diffStat: stat.trim() || undefined,
      ...(message ? { message } : {}),
    };
  } catch (e) {
    return {
      ok: false,
      worktreePath,
      filesChanged: [],
      message: `worktree diff 실패: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

export interface ApplyWorktreeResult {
  ok: boolean;
  message: string;
  filesChanged?: string[];
  /** Folders whose work a patch cannot carry (A102, A103). While there is one, apply writes nothing. */
  notApplied?: string[];
}

/** What one target path was before the patch. */
type TargetBefore =
  | { path: string; kind: 'absent' }
  | { path: string; kind: 'other' }
  | { path: string; kind: 'file'; copy: string; mode: number }
  | { path: string; kind: 'link'; to: string };

/**
 * A101 (2026-12-23 audit, reproduced on the v0.2.68 bundle): `git apply` checks first but does not write as one step. With one
 * target file held open by another program it had already patched one file and deleted another — which held the user's own
 * uncommitted edit — when it failed. So the targets are copied first, and put back when it fails.
 */
class TargetSnapshot {
  private readonly before: TargetBefore[] = [];
  /** Folders the patch would have to create, parents first. */
  private readonly newDirs = new Set<string>();

  /** Throws when a target cannot be read — before anything was written. */
  constructor(private readonly root: string, paths: string[], copies: string) {
    for (const path of paths) {
      const full = join(root, path);
      const st = statNoFollow(full);
      if (!st) {
        this.before.push({ path, kind: 'absent' });
        this.noteMissingParents(full);
      } else if (st.isSymbolicLink()) {
        this.before.push({ path, kind: 'link', to: readlinkSync(full) });
      } else if (st.isFile()) {
        const copy = join(copies, path);
        mkdirSync(dirname(copy), { recursive: true });
        copyFileSync(full, copy);
        this.before.push({ path, kind: 'file', copy, mode: st.mode });
      } else {
        this.before.push({ path, kind: 'other' });
      }
    }
  }

  private noteMissingParents(full: string): void {
    const missing: string[] = [];
    for (let dir = dirname(full); dir !== this.root && !statNoFollow(dir); dir = dirname(dir)) missing.unshift(dir);
    for (const dir of missing) this.newDirs.add(dir);
  }

  /** Puts every target back. `failed`: what could not be, each with what was there before. */
  restore(): { changedAny: boolean; failed: string[]; copiesNeeded: boolean } {
    let changedAny = false;
    const failed: TargetBefore[] = [];
    for (const b of this.before) {
      try {
        if (this.isAsBefore(b)) continue;
        changedAny = true;
        this.putBack(b);
        if (!this.isAsBefore(b)) failed.push(b);
      } catch {
        failed.push(b);
      }
    }
    for (const dir of [...this.newDirs].reverse()) {
      try { rmdirSync(dir); } catch { /* never made, or something else is in it */ }
    }
    return {
      changedAny,
      failed: failed.map((b) => `${b.path} (${this.describe(b)})`),
      copiesNeeded: failed.some((b) => b.kind === 'file'),
    };
  }

  private describe(b: TargetBefore): string {
    switch (b.kind) {
      case 'absent': return '적용 전에는 없던 경로';
      case 'other': return '적용 전에는 폴더';
      case 'link': return `적용 전에는 ${b.to}(으)로 가는 링크`;
      case 'file': return `원본 사본: ${b.copy}`;
    }
  }

  private isAsBefore(b: TargetBefore): boolean {
    const full = join(this.root, b.path);
    const st = statNoFollow(full);
    switch (b.kind) {
      case 'absent': return !st;
      case 'other': return st !== undefined && !st.isFile() && !st.isSymbolicLink();
      case 'link': return st?.isSymbolicLink() === true && readlinkSync(full) === b.to;
      case 'file': return st?.isFile() === true && st.mode === b.mode && readFileSync(full).equals(readFileSync(b.copy));
    }
  }

  private putBack(b: TargetBefore): void {
    const full = join(this.root, b.path);
    if (b.kind === 'other') return; // git does not write over a folder; nothing of ours to put back
    // Not recursive on purpose: a folder now in the way was not made by this patch, and stays.
    rmSync(full, { force: true });
    if (b.kind === 'absent') return;
    mkdirSync(dirname(full), { recursive: true });
    if (b.kind === 'link') {
      symlinkSync(b.to, full);
      return;
    }
    copyFileSync(b.copy, full);
    chmodSync(full, b.mode);
  }
}

/** `+x path` / `-x path` for every file whose executable bit differs from HEAD, from `diff-index --raw -z`. */
function executableBits(rawZ: string): string[] {
  const fields = rawZ.split('\0');
  const out: string[] = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [before, after] = fields[i].replace(/^:/, '').split(' ');
    if (after === '100755' && before !== '100755') out.push(`+x ${fields[i + 1]}`);
    else if (before === '100755' && after === '100644') out.push(`-x ${fields[i + 1]}`);
  }
  return out;
}

/** Whether git leaves the executable bit out of this working tree (`git init` sets that on Windows). An unset value is true. */
async function ignoresFileMode(root: string, capture: GitCapture): Promise<boolean> {
  try {
    return (await capture(['-C', root, 'config', '--type=bool', '--get', 'core.fileMode'])).stdout.trim() === 'false';
  } catch {
    return false;
  }
}

const BITS_SHOWN = 5;
const executableBitsNote = (bits: string[]): string =>
  ` ⚠️ 이 저장소의 작업 트리에는 실행 비트가 남지 않아(core.fileMode=false) 다음은 옮겨지지 않았습니다: ${bits.slice(0, BITS_SHOWN).join(', ')}`
  + `${bits.length > BITS_SHOWN ? ` 외 ${bits.length - BITS_SHOWN}개` : ''}. 필요하면 커밋할 때 \`git add --chmod=+x <경로>\`(또는 -x)로 넣으세요.`;

/** lstat, where "there is nothing" is an answer and any other failure is not. */
function statNoFollow(path: string): Stats | undefined {
  try {
    return lstatSync(path);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw e;
  }
}

/**
 * Apply uncommitted worktree changes onto main cwd as a patch. Never commits.
 *
 * Includes **tracked edits and untracked new files** by staging (`git add -A`) in a copy of the worktree's index
 * (withIndexCopy) and capturing the staged diff (STAGED_DIFF); the worktree is only read. Target cwd gets
 * `git apply --check` then `git apply` only — never commit.
 *
 * All or nothing: work a patch cannot carry (A102, A103) refuses the whole apply — a part that landed would make every later
 * attempt fail its check — and a write that fails half way is undone (A101).
 */
export async function applyGrokWorktree(
  cwd: string,
  worktreePath: string,
  deps: WorktreeDeps = {},
): Promise<ApplyWorktreeResult> {
  if (!isAbsolute(cwd) || !isAbsolute(worktreePath)) {
    return { ok: false, message: 'cwd와 worktreePath는 절대 경로여야 합니다.' };
  }
  // Same containment `remove` and `prune` already enforce: apply takes the wrapper's worktrees, not any folder it is handed.
  const baseDir = deps.baseDir ?? defaultWorktreeBaseDir();
  if (!isPathInsideBase(worktreePath, baseDir)) {
    return {
      ok: false,
      message: `안전을 위해 ${baseDir} 아래 worktree만 적용할 수 있습니다.`,
    };
  }
  // A105: without a `.git` of its own the folder is not a worktree, and `git -C` would answer for the repository around it.
  if ((deps.gitEntryKind ?? defaultGitEntryKind)(worktreePath) === 'none') {
    return { ok: false, message: `git worktree가 아닙니다: ${worktreePath}. 아무것도 바꾸지 않았습니다.` };
  }
  const capture = deps.captureGit ?? defaultCaptureGit;
  const runGit = deps.runGit ?? defaultRunGit;
  // The patch must survive as BYTES. `git diff --binary` only special-cases files git itself
  // calls binary (NUL in the first 8000 bytes); a NUL-free CP949 / EUC-KR / Latin-1 source is
  // "text", so decoding the diff as UTF-8 turned every invalid byte into U+FFFD and writing it
  // back re-encoded that as EF BF BD — silent corruption of the user's file under ok:true.
  // An injected string-level captureGit is still honoured so existing stub tests keep working.
  const capturePatch: (args: string[], env: NodeJS.ProcessEnv) => Promise<Buffer> = deps.captureGit
    ? async (args, env) => Buffer.from((await deps.captureGit!(args, { env })).stdout, 'utf8')
    : defaultCapturePatchBytes;
  try {
    // v0.2.68 compared with nothing here: it delivered the new files under ok:true and left out every deletion (measured).
    if ((await readHead(worktreePath, capture)).unborn) {
      return {
        ok: false,
        message: `아무것도 적용하지 않았습니다 — worktree(${worktreePath})가 커밋이 없는 브랜치에 있어(git checkout --orphan 등) ` +
          '무엇이 바뀌고 지워졌는지 비교할 커밋이 없습니다. 필요한 파일을 직접 옮기거나, worktree를 원래 브랜치로 되돌린 뒤 다시 실행하세요.',
      };
    }
    const { stdout: zStatus } = await capture(['-C', worktreePath, ...WORK_STATUS_ARGS]);
    const work = readWork(worktreePath, zStatus, await submodulePaths(worktreePath, capture));
    if (work.undeliverable.length > 0) {
      return {
        ok: false,
        notApplied: work.undeliverable,
        message:
          `아무것도 적용하지 않았습니다 — ${undeliverableNote(work.undeliverable)}. 그 안의 작업은 worktree(${worktreePath})에 그대로 있습니다. ` +
          '그 폴더의 내용을 직접 옮긴 뒤 worktree에서 치우고(서브모듈은 원래 커밋으로 되돌리고) apply를 다시 실행하세요.',
      };
    }
    // Everything is staged so that untracked files enter the patch.
    const { patch, staged, bits } = await withIndexCopy(worktreePath, capture, async (env) => {
      await capture(['-C', worktreePath, ...STAGE_ALL], { env, timeoutMs: GIT_BULK_TIMEOUT_MS });
      // filesChanged comes from git's own name list, never from parsing the patch body:
      // `+++ b/` lines omit deletions and pure renames, C-quote non-ASCII paths, keep a
      // trailing TAB on names containing spaces, and can be forged by a line of file
      // CONTENT that begins with `++ b/`.
      const { stdout: namesZ } = await capture(['-C', worktreePath, ...PLAIN_NAMES, ...STAGED_DIFF, '--name-only', '-z', 'HEAD'], { env });
      const { stdout: rawZ } = await capture(['-C', worktreePath, ...PLAIN_NAMES, ...STAGED_DIFF, '--raw', '-z', 'HEAD'], { env });
      return {
        patch: await capturePatch(['-C', worktreePath, ...PLAIN_NAMES, ...STAGED_DIFF, '-p', '--binary', 'HEAD'], env),
        staged: namesZ.split('\0').filter(Boolean),
        bits: executableBits(rawZ),
      };
    });

    if (patch.length === 0 || patch.toString('utf8').trim().length === 0) {
      return {
        ok: true,
        message: '적용할 변경이 없습니다 (tracked/untracked 모두 깨끗).',
        filesChanged: [],
      };
    }

    // mkdtemp is atomic and gives an unpredictable 0700 directory. A clock-derived name
    // directly under a shared /tmp is pre-creatable by another local user, which turns the
    // default symlink-following write into an arbitrary-file-write and leaves the whole
    // source diff world-readable.
    const patchDir = mkdtempSync(join(tmpdir(), 'grok-apply-'));
    const patchPath = join(patchDir, 'changes.patch');
    let keepCopies = false;
    let bitsNote = '';
    try {
      // Buffer in, buffer out — no encoding option, so the bytes git produced are the bytes
      // git replays. (`mode` still applies; mkdtemp already gave us a private 0700 dir.)
      writeFileSync(patchPath, patch, { mode: 0o600 });
      // The worktree checks out the repository ROOT, so the patch is root-relative. Replaying
      // it from a sub-directory made git silently ignore every entry outside that directory —
      // exit 0, empty stderr, and `--check` passed too, so the fail-closed gate was inert while
      // filesChanged still reported the dropped files as applied. Resolve the toplevel and
      // apply there. A105: with none (a bare repository, a folder that is no repository) `git apply` does not fail — it
      // wrote the files into the bare repository's own folder — so that is refused here.
      let applyRoot = cwd;
      try {
        const { stdout } = await capture(['-C', cwd, 'rev-parse', '--show-toplevel']);
        const top = stdout.trim();
        if (top) applyRoot = top;
      } catch (e) {
        throw new Error(`${cwd}는 git 작업 폴더가 아니라 적용할 곳이 없습니다 — ${e instanceof Error ? e.message : String(e)}`);
      }
      // A100: apply.whitespace=fix in the user's config stripped trailing blanks from grok's lines, under ok:true.
      const replay = ['apply', '-p1', '--whitespace=nowarn'];
      await runGit(['-C', applyRoot, ...replay, '--check', patchPath], GIT_BULK_TIMEOUT_MS);
      const targets = new TargetSnapshot(applyRoot, staged, join(patchDir, 'before'));
      try {
        await runGit(['-C', applyRoot, ...replay, patchPath], GIT_BULK_TIMEOUT_MS);
      } catch (e) {
        const { changedAny, failed, copiesNeeded } = targets.restore();
        keepCopies = copiesNeeded;
        const outcome = failed.length > 0
          ? `⚠️ 일부만 적용된 상태에서 멈췄고 다음은 되돌리지 못했습니다 — 직접 되돌리세요: ${failed.join(', ')}.`
          : changedAny ? '일부만 적용된 파일은 모두 적용 전 상태로 되돌렸습니다.' : '대상은 바뀌지 않았습니다.';
        throw new Error(`${e instanceof Error ? e.message : String(e)} — ${outcome}`);
      }
      if (bits.length > 0 && await ignoresFileMode(applyRoot, capture)) bitsNote = executableBitsNote(bits);
    } finally {
      if (!keepCopies) {
        try { rmSync(patchDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }
    }
    return {
      ok: true,
      message:
        'worktree 변경(신규 파일 포함)을 cwd 워킹트리에 적용했습니다. 커밋하지 않았습니다 — diff를 검토하세요.' + bitsNote,
      filesChanged: staged,
    };
  } catch (e) {
    return {
      ok: false,
      message: `apply 실패 (충돌 가능, 커밋 없음): ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

export interface RemoveWorktreeResult {
  ok: boolean;
  message: string;
  /** True when the companion `grok/<name>` branch was deleted too. */
  branchDeleted?: boolean;
}

/**
 * Remove a worktree only if it lives under the plugin worktree base dir.
 */
/**
 * Is there anything in this worktree that a delete would destroy?
 *
 * `dirty: undefined` means the probe could not answer — the caller must NOT read that as clean.
 * A short sample of the paths goes back to the caller so the refusal names what is at stake
 * instead of asking them to go look.
 */
async function worktreeDirtyState(
  worktreePath: string,
  deps: WorktreeDeps,
): Promise<{ dirty: boolean | undefined; entries: string[]; stranded?: string }> {
  const capture = deps.captureGit ?? defaultCaptureGit;
  // FOUND BY GROK reviewing this gate: with no `.git` entry of its own, `git -C <path> status`
  // WALKS UP and answers for whatever repository encloses the path — a home directory kept under
  // version control, say. A clean answer from the wrong repository reads here as "this worktree is
  // clean" and licenses the delete. So the probe first insists the path is its own git entry;
  // without one the state is unknown, and unknown already refuses.
  const entryKind = deps.gitEntryKind ?? defaultGitEntryKind;
  if (entryKind(worktreePath) === 'none') return { dirty: undefined, entries: [] };
  try {
    // `-uall` but deliberately NOT `--ignored`: also raised by Grok's review, and rejected on
    // purpose. `--force` does delete ignored files, but a worktree acquires `node_modules` or a
    // build directory the moment grok runs an install, and counting those as "unapplied work"
    // would make `remove` refuse essentially every worktree — a gate that always fires protects
    // nothing and gets forced past out of habit. Grok's OUTPUT is tracked or untracked, and both
    // are listed here.
    const { stdout } = await capture(['-C', worktreePath, ...WORK_STATUS_ARGS]);
    const { changed } = readWork(worktreePath, stdout, await submodulePaths(worktreePath, capture));
    // Dirty is "git said anything", not "a path was parsed": output this reader cannot take apart must not license a delete.
    if (stdout.length > 0 || changed.length > 0) {
      // Git not answering this one must not turn "there are changes" into "unknown".
      const stranded = await strandedCommit(worktreePath, capture).catch(() => undefined);
      return { dirty: true, entries: changed.slice(0, 10), stranded };
    }
    const stranded = await strandedCommit(worktreePath, capture);
    return { dirty: stranded !== undefined, entries: [], stranded };
  } catch {
    return { dirty: undefined, entries: [] };
  }
}
/**
 * A4 (docs/10, MEASURED 2026-09-05): this ran `worktree remove --force` unconditionally.
 *
 * The wrapper NEVER commits, so grok's output in an isolation worktree is uncommitted by
 * construction — removing before `apply` destroyed it with nothing left in a blob, a reflog or a
 * branch, and reported a bare `ok: true`. On the very same state `prune` refuses to delete
 * anything it cannot prove clean; two commands, opposite defaults, one dataset.
 *
 * So: probe first, and treat UNKNOWN as dirty for the reason prune already documents — reading an
 * unanswerable status as "safe" is exactly how work disappears. `force: true` is the caller
 * saying it out loud.
 */
export async function removeGrokWorktree(
  cwd: string,
  worktreePath: string,
  deps: WorktreeDeps = {},
  opts: { force?: boolean } = {},
): Promise<RemoveWorktreeResult> {
  if (!isAbsolute(cwd) || !isAbsolute(worktreePath)) {
    return { ok: false, message: 'cwd와 worktreePath는 절대 경로여야 합니다.' };
  }
  const baseDir = deps.baseDir ?? defaultWorktreeBaseDir();
  if (!isPathInsideBase(worktreePath, baseDir)) {
    return {
      ok: false,
      message: `안전을 위해 ${baseDir} 아래 worktree만 제거할 수 있습니다.`,
    };
  }
  const runGit = deps.runGit ?? defaultRunGit;
  if (!opts.force) {
    const state = await worktreeDirtyState(worktreePath, deps);
    if (state.stranded !== undefined && state.entries.length === 0) {
      return {
        ok: false,
        message:
          `worktree의 HEAD(${state.stranded.slice(0, 12)})가 어느 브랜치·태그에도 없는 커밋입니다: ${worktreePath}. worktree를 지우면 그 커밋을 가리키는 ` +
          `것이 없어집니다. 먼저 저장소에서 ${keepCommand(state.stranded)}로 남기세요. 정말 버릴 거라면 force:true를 명시하세요.`,
      };
    }
    if (state.dirty !== false) {
      return {
        ok: false,
        message:
          `worktree에 아직 적용되지 않은 변경이 있습니다: ${worktreePath}` +
          (state.entries.length > 0 ? ` — ${state.entries.join(', ')}` : ' — 상태를 확인할 수 없었습니다') +
          '. 먼저 action:"apply"로 가져오거나 diff로 확인하세요.' +
          (state.stranded !== undefined
            ? ` apply는 커밋을 옮기지 않습니다 — HEAD(${state.stranded.slice(0, 12)})도 어느 브랜치·태그에도 없으니 저장소에서 ${keepCommand(state.stranded)}로 남기세요.`
            : '') +
          ' 정말 버릴 거라면 force:true를 명시하세요' +
          ' (이 플러그인은 커밋하지 않으므로 삭제하면 복구할 수 없습니다).',
      };
    }
  }
  try {
    await runGit(['-C', cwd, 'worktree', 'remove', '--force', worktreePath], GIT_BULK_TIMEOUT_MS);
  } catch (e) {
    const failure = `worktree 제거 실패: ${e instanceof Error ? e.message : String(e)}`;
    // A104: no repository can remove a tree that none knows, and prune keeps it. The caller named it and said force.
    if (!opts.force || !isWrapperWorktreeName(basename(worktreePath)) || !ownership(worktreePath, deps).forgotten) {
      return { ok: false, message: failure };
    }
    try {
      (deps.removeDir ?? defaultRemoveDir)(worktreePath);
    } catch (err) {
      return { ok: false, message: `${failure} — 폴더 삭제도 실패했습니다: ${err instanceof Error ? err.message : String(err)}` };
    }
    return {
      ok: true,
      branchDeleted: false,
      message: `worktree 폴더를 삭제했습니다: ${worktreePath} (이 worktree의 저장소를 찾을 수 없어 브랜치는 건드리지 않았습니다).`,
    };
  }

  // createGrokWorktree also creates branch `grok/<name>`, and nothing ever deleted it — every
  // isolated delegation used to leave one behind permanently. `-d` (not `-D`) makes git refuse
  // when the branch holds unmerged commits, so work grok actually committed there is never
  // destroyed; that case is reported instead.
  //
  // FOUND BY GROK auditing this function (2026-09-22): the caller names a worktree, and this then
  // deletes a branch no argument selected. Being under baseDir is not proof the directory is ours
  // — `isWrapperWorktreeName` exists precisely because an audit found somebody's own checkout
  // sitting in that directory (see its doc comment), and prune already gates on it twice. Remove
  // applied that reasoning to the DIRECTORY, through the force/dirty gates, and not to the BRANCH.
  // So gate here too: a name this wrapper did not mint gets its worktree removed, as asked, and
  // no branch touched. Wrapper-created names still clean up, which is the case that matters.
  const name = basename(worktreePath);
  if (!isWrapperWorktreeName(name)) {
    return {
      ok: true,
      message: `worktree 제거됨: ${worktreePath} (이 래퍼가 만든 이름이 아니라 브랜치는 건드리지 않았습니다).`,
    };
  }
  const branch = `grok/${name}`;
  try {
    await runGit(['-C', cwd, 'branch', '-d', branch]);
    return {
      ok: true,
      branchDeleted: true,
      message: `worktree 제거됨: ${worktreePath} (브랜치 ${branch} 삭제).`,
    };
  } catch {
    return {
      ok: true,
      branchDeleted: false,
      message:
        `worktree 제거됨: ${worktreePath} — 브랜치 ${branch}는 남겨뒀습니다 ` +
        '(머지되지 않은 커밋이 있거나 이미 없음). 확인 후 git branch -D ' + branch + ' 로 지우세요.',
    };
  }
}

export interface PruneCandidate {
  path: string;
  /**
   * Age of the directory's own mtime. That is CREATION age, not idleness: editing a nested file
   * never refreshes the parent directory, so an "old" tree can still hold unapplied grok work.
   * The dirty check is what actually protects that work.
   */
  createdDaysAgo: number;
  /** Repo that registered this worktree, read from its `.git` file. */
  owner?: string;
  /** Has uncommitted changes, or a commit nothing else holds (`strandedCommit`). Undefined when git could not be asked (orphan / owner gone). */
  dirty?: boolean;
  /** A118: the detached HEAD's commit that no branch, tag or remote-tracking ref holds. Absent when there is none, or git did not say. */
  strandedCommit?: string;
  /**
   * A5: no repository answers for this tree — it has no `.git`, or its `.git` names a repository that is not there.
   * Mostly garbage, but a renamed folder or an unplugged drive looks the same (A104), so prune only reports it.
   */
  orphan?: boolean;
}

export interface PruneWorktreesResult {
  ok: boolean;
  /** True when nothing was removed because `apply` was not set. */
  dryRun: boolean;
  baseDir: string;
  candidates: PruneCandidate[];
  removed: string[];
  /** Trees whose repository was not found: git cannot say whether work is left in them, so prune never deletes one (A104). */
  skippedOrphan: string[];
  /** Left alone because they hold uncommitted work. */
  skippedDirty: string[];
  failed: { path: string; message: string }[];
  message: string;
}

export interface PruneDeps extends WorktreeDeps {
  listBaseDir?: (baseDir: string) => string[];
  dirMtimeMs?: (path: string) => number;
  now?: () => number;
}

/**
 * A5: only directories this wrapper named are ever rmSync'd.
 *
 * `worktreeName()` produces `grok-<base36 Date.now()>-<base36 random>`. The base dir is a global
 * directory under the user's home, and the audit found somebody's own checkout sitting in it —
 * being unrecognisable to git does not make a directory ours to delete.
 *
 * FOUND BY GROK reviewing the first version of this fix: `/^grok-[0-9a-z]+-[0-9a-z]+$/` also
 * matches `grok-build-plugin` and `grok-my-project` — names a person would plausibly give a
 * checkout. The middle group is a base36 millisecond timestamp, which is 7-10 characters for
 * every date this software can run on, and that alone rejects both.
 */
const GROK_WORKTREE_NAME = /^grok-[0-9a-z]{7,10}-[0-9a-z]{1,8}$/;
export function isWrapperWorktreeName(name: string): boolean {
  return GROK_WORKTREE_NAME.test(name);
}
export const PRUNE_DEFAULT_MAX_AGE_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ORPHAN_NOTE = '저장소를 찾을 수 없는 고아라(지워졌거나, 이름이 바뀌었거나, 드라이브가 연결되지 않았을 수 있습니다) 적용하지 않은 작업이 안에 '
  + '남았는지 git으로 확인할 수 없어 prune이 지우지 않습니다. 폴더를 직접 확인하세요';
/** `remove` with force deletes an ownerless folder only under a name this wrapper makes, so only those are sent there. */
function orphanNote(paths: string[]): string {
  const foreign = paths.filter((p) => !isWrapperWorktreeName(basename(p)));
  return ORPHAN_NOTE
    + (foreign.length < paths.length ? '. 버릴 것만 action:"remove", force:true로 하나씩 지우세요' : '')
    + (foreign.length > 0 ? `. 이 플러그인이 만든 이름이 아닌 폴더는 remove도 지우지 않습니다: ${foreign.join(', ')}` : '');
}

/**
 * A linked worktree's `.git` is a file containing `gitdir: <common-dir>/worktrees/<name>`.
 * `~/.grok-build/worktrees` is GLOBAL while `git worktree remove` is per repo, so prune must find
 * the repo that registered each tree instead of assuming the caller owns it. Measured while
 * writing this: dozens of trees spanning several repos, the large majority owned by a project
 * that was not the caller — so removing only the caller's trees reclaimed almost nothing.
 *
 * A38: `<common-dir>` is `<repo>/.git` only in a normal checkout. Off a BARE repository it is the
 * repository itself (`proj.git`, `.bare` — measured on git 2.45), in a submodule
 * `<super>/.git/modules/<sub>`. Only the normal form used to parse, and no owner read as "owner
 * gone", so a live bare-layout tree whose status probe failed was deleted as an orphan. The owner is
 * now whatever precedes the final `/worktrees/<name>`, minus a trailing `/.git`; `git -C` accepts a
 * git dir as readily as a work tree. git 2.48 can also write the pointer RELATIVE to the worktree
 * (`worktree.useRelativePaths`), so it is resolved against `worktreePath` when that is given — the
 * tree's REAL path, which is what git measured from (prune passes it through realpath).
 */
export function parseWorktreeOwner(gitFileText: string, worktreePath?: string): string | undefined {
  const m = /^gitdir:[ \t]*(.*)$/m.exec(gitFileText);
  if (!m) return undefined;
  let dir = m[1].trim();
  if (worktreePath !== undefined && !isAbsolute(dir)) dir = resolve(worktreePath, dir);
  const tail = /[\\/]worktrees[\\/][^\\/]+[\\/]?$/.exec(dir);
  if (!tail) return undefined;
  const commonDir = dir.slice(0, tail.index);
  const dotGit = /[\\/]\.git$/.exec(commonDir);
  return dotGit ? commonDir.slice(0, dotGit.index) : commonDir;
}

const defaultRemoveDir = (path: string): void => rmSync(path, { recursive: true, force: true });

/**
 * The repository a worktree names, and whether it is KNOWN to be out of reach (`forgotten`): no `.git` at all, or a `.git`
 * file naming a repository that is not there. A38: a `.git` file that names no owner we can read is undecidable, not
 * forgotten; a `.git` DIRECTORY is a repository of its own (the kind is probed: reading a directory throws like a missing file).
 */
function ownership(path: string, deps: WorktreeDeps): { owner: string | undefined; forgotten: boolean } {
  const readGitFile = deps.readGitFile ?? ((wt: string) => readFileSync(join(wt, '.git'), 'utf8'));
  const realPath = deps.realPath ?? ((p: string) => {
    try { return realpathSync(p); } catch { return p; }
  });
  let owner: string | undefined;
  try {
    // A relative pointer is measured between REAL paths (git 2.54, pre-merge review): resolved against
    // a base dir reached through a symlink or junction, it named an owner that does not exist.
    owner = parseWorktreeOwner(readGitFile(path), realPath(path));
  } catch {
    // unreadable or not a linked-worktree .git file; the KIND probe below is authoritative
  }
  const kind = (deps.gitEntryKind ?? defaultGitEntryKind)(path);
  const ownerGone = kind === 'file' && owner !== undefined && !(deps.pathExists ?? existsSync)(owner);
  return { owner, forgotten: kind === 'none' || ownerGone };
}

/**
 * Collect stale isolation worktrees under the wrapper base dir.
 *
 * Dry run by default: a stale tree can still hold work that was never applied, and the age here is
 * creation age (see PruneCandidate.createdDaysAgo), so the caller decides. With `apply`, a tree
 * that reports uncommitted changes is never deleted.
 *
 * A104 (2026-12-23 audit, reproduced on the v0.2.68 bundle): neither is an orphan. Its repository may only have been renamed or
 * be on a drive that is not connected, and prune deleted grok's unapplied work with it, while `remove` refused the same tree.
 * A5's garbage stays collectable: `remove` with force, one named tree at a time.
 */
export async function pruneGrokWorktrees(
  cwd: string,
  opts: { maxAgeDays?: number; apply?: boolean } = {},
  deps: PruneDeps = {},
): Promise<PruneWorktreesResult> {
  const baseDir = deps.baseDir ?? defaultWorktreeBaseDir();
  const apply = opts.apply === true;
  const maxAgeDays = opts.maxAgeDays ?? PRUNE_DEFAULT_MAX_AGE_DAYS;
  const empty = {
    baseDir,
    candidates: [] as PruneCandidate[],
    removed: [] as string[],
    skippedOrphan: [] as string[],
    skippedDirty: [] as string[],
    failed: [] as { path: string; message: string }[],
  };

  if (!isAbsolute(cwd)) {
    return { ok: false, dryRun: !apply, ...empty, message: 'cwd는 절대 경로여야 합니다.' };
  }

  const list = deps.listBaseDir ?? ((dir: string) =>
    readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name));
  const mtime = deps.dirMtimeMs ?? ((path: string) => statSync(path).mtimeMs);
  const now = deps.now ?? (() => Date.now());
  const capture = deps.captureGit ?? defaultCaptureGit;

  let names: string[];
  try {
    names = list(baseDir);
  } catch {
    return { ok: true, dryRun: !apply, ...empty, message: `정리할 worktree가 없습니다 (${baseDir}).` };
  }

  const at = now();
  const candidates: PruneCandidate[] = [];
  for (const name of names) {
    const path = join(baseDir, name);
    let age: number;
    try {
      age = (at - mtime(path)) / MS_PER_DAY;
    } catch {
      continue; // vanished between listing and stat
    }
    if (age < maxAgeDays) continue;
    const c: PruneCandidate = { path, createdDaysAgo: Math.floor(age) };
    const { owner, forgotten } = ownership(path, deps);
    c.owner = owner;
    let answersGit = false;
    try {
      const { stdout } = await capture(['-C', path, ...WORK_STATUS_ARGS]);
      answersGit = true;
      const changed = stdout.length > 0
        || readWork(path, stdout, await submodulePaths(path, capture)).changed.length > 0;
      if (changed) c.dirty = true;
      const stranded = await strandedCommit(path, capture);
      if (stranded !== undefined) c.strandedCommit = stranded;
      c.dirty = changed || stranded !== undefined;
    } catch {
      // not answerable as a worktree; leave dirty undefined rather than guessing "clean"
    }
    // A5: git has forgotten this tree entirely. Two shapes, and the SECOND is the one the audit
    // measured: the `.git` file is still there, pointing at a repo that has been deleted, so
    // `git -C <tree> status` fails and `dirty` stays undefined — which the old
    // `dirty !== false` guard read as "might hold work" and skipped, every run, forever.
    // A tree whose owner still exists but that git cannot answer for is NOT an orphan: that is
    // genuinely undecidable, and undecidable stays protected (the 2026-09-02 incident).
    //
    // FOUND BY GROK reviewing the first version of this fix: `hasGitFile` came from
    // `readFileSync('<tree>/.git')`, which throws EISDIR on a `.git` DIRECTORY — so an ordinary
    // checkout looked exactly like "no .git file". With git absent from PATH every status probe
    // also throws, so a whole base dir of real repositories would classify as orphans at once.
    // The entry KIND is therefore probed directly: a `.git` directory is a repository, full stop.
    if (!answersGit && forgotten) c.orphan = true;
    candidates.push(c);
  }

  if (!apply) {
    // Same rule as the apply loop: anything not KNOWN clean is skipped, so the preview must
    // count it. Counting only `dirty === true` promised a deletion that apply would refuse —
    // or, before the apply loop was fixed, performed one the preview never warned about.
    const orphans = candidates.filter((c) => c.orphan).map((c) => c.path);
    const dirty = candidates.filter((c) => !c.orphan && c.dirty !== false).length;
    return {
      ok: true,
      dryRun: true,
      baseDir,
      candidates,
      removed: [],
      skippedOrphan: [],
      skippedDirty: [],
      failed: [],
      message: candidates.length
        ? `${maxAgeDays}일 이상 전에 만들어진 worktree ${candidates.length}개` +
          (dirty
            ? ` (그중 ${dirty}개는 커밋되지 않은 변경이나 어느 브랜치에도 없는 커밋이 있거나 상태를 확인할 수 없어 apply해도 건너뜁니다)`
            : '') +
          (orphans.length ? ` (그중 ${orphans.length}개는 ${orphanNote(orphans)})` : '') +
          (candidates.some((c) => c.strandedCommit !== undefined) ? `. 그 커밋은 ${keepCommand('<strandedCommit>')}로 남길 수 있습니다` : '') +
          '. 지우려면 apply를 켜세요. 나이는 생성 시각 기준이지 마지막 사용 시각이 아닙니다.'
        : `${maxAgeDays}일 이상 전에 만들어진 worktree가 없습니다 (${baseDir}).`,
    };
  }

  const removed: string[] = [];
  const skippedOrphan: string[] = [];
  const skippedDirty: string[] = [];
  const failed: { path: string; message: string }[] = [];

  for (const c of candidates) {
    // Delete only what is KNOWN clean. `dirty` is left undefined above when the status probe
    // could not answer, and `if (c.dirty)` used to read that "unknown" as "safe" — the one
    // state the catch exists to flag. Worse, the condition that makes the probe throw (owner
    // repo gone) is the same one that fails removeGrokWorktree and routes into the orphan
    // rmSync below, so unknown-dirty and force-delete always arrived together. Measured
    // 2026-09-02: an orphaned tree holding unapplied grok output was deleted under ok:true,
    // with no blob, reflog or branch left to recover it.
    if (c.orphan) {
      skippedOrphan.push(c.path);
      continue;
    }

    if (c.dirty !== false) {
      skippedDirty.push(c.path);
      continue;
    }

    // Remove through the repo that registered it, not the caller: the base dir is global.
    const r = await removeGrokWorktree(c.owner ?? cwd, c.path, deps);
    if (r.ok) {
      removed.push(c.path);
      continue;
    }

    // A5 (MEASURED 2026-09-05): this used to rmSync anything `worktree remove` refused. The trees
    // that reach here ANSWER git cleanly — they are real repositories that git simply never
    // registered as worktrees, e.g. an independent checkout sitting under the base dir. Deleting
    // one destroyed COMMITTED history, which is the opposite of what this action is for. Real
    // orphans are handled above, by classification, not by a failed remove.
    failed.push({ path: c.path, message: r.message });
  }

  const parts = [`worktree ${removed.length}개 제거`];
  if (skippedOrphan.length) parts.push(`건너뛴 고아 ${skippedOrphan.length}개 — ${orphanNote(skippedOrphan)}`);
  if (skippedDirty.length) parts.push(`미커밋 변경 또는 상태 불명으로 건너뜀 ${skippedDirty.length}개`);
  const stranded = candidates.flatMap((c) => c.strandedCommit ?? []);
  if (stranded.length) parts.push(`그중 ${stranded.length}개의 HEAD는 어느 브랜치에도 없는 커밋 — ${stranded.map(keepCommand).join(', ')}로 남기세요`);
  if (failed.length) parts.push(`실패 ${failed.length}개`);
  return {
    ok: true,
    dryRun: false,
    baseDir,
    candidates,
    removed,
    skippedOrphan,
    skippedDirty,
    failed,
    message: `${parts.join(', ')} (${baseDir}). 커밋은 하지 않았습니다.`,
  };
}
