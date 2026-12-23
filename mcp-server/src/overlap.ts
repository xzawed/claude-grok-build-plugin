/**
 * A108 (docs/10, MEASURED 2026-12-23 through the v0.2.68 bundle): `filesChanged`, `committed` and `planWroteFiles` are a
 * before/after reading of the whole repository, so of two runs that share one, each read the other's work as its own — a plan
 * that wrote nothing came back `planWroteFiles: true`. This is the list of the grok runs of THIS process that have begun
 * their before-reading and not finished their after-reading, so a run can tell that another one was there.
 *
 * Another server process (a second Claude Code session) is not seen; nothing is written to disk for it, since a lock file
 * would outlive a crash. Nothing is queued or refused either: running in parallel is a use this wrapper supports.
 */
import { existsSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { normalizeCwd } from './usage.js';

/** `.git` as git takes it: a file (worktree, submodule), or a folder with HEAD, objects and refs. git walks past any other folder (measured). */
function holdsRepository(dir: string): boolean {
  try {
    const entry = join(dir, '.git');
    return statSync(entry).isFile() || ['HEAD', 'objects', 'refs'].every((name) => existsSync(join(entry, name)));
  } catch {
    return false;
  }
}

/** The repository a folder is in — the nearest folder above it, itself included, that holds one — or the folder itself. */
export function repoRootOf(folder: string): string {
  let start = folder;
  try {
    start = realpathSync.native(folder);
  } catch {
    // not there, or not to be resolved — compared as it was given
  }
  for (let dir = start; ;) {
    if (holdsRepository(dir)) return dir;
    const up = dirname(dir);
    if (up === dir) return start;
    dir = up;
  }
}

/** A repository inside another (a submodule, a nested clone) shows in the outer one's status, so either direction counts. */
const touches = (a: string, b: string): boolean => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);

/** One run's part in the list. Order: `enter` (each folder), `resumes` or `continues`, `ran`, `treeRead`, `end`, then ask. */
export class Flight {
  private static readonly inFlight = new Set<Flight>();
  private readonly roots = new Map<string, string>();
  private session: { id: string; fork: boolean } | undefined;
  private continuing = false;
  private started = false;
  /** The runs seen beside this one, by the root they shared, and those whose writes this one's session record may hold. */
  private readonly beside = new Map<string, Set<Flight>>();
  private readonly sameSession = new Set<Flight>();
  private sharedRoots: Set<string> | undefined;
  private sharedSession: boolean | undefined;

  /** Call before the first reading of `folder`. Both runs are marked, so one that begins and ends inside the other is seen. */
  enter(folder: string): void {
    const root = normalizeCwd(repoRootOf(folder));
    this.roots.set(folder, root);
    Flight.inFlight.add(this);
    for (const other of Flight.inFlight) {
      // One whose grok has stopped is in neither reading of this one.
      if (other === this || other.stopped) continue;
      for (const theirs of other.roots.values()) {
        if (!touches(root, theirs)) continue;
        this.mark(root, other);
        other.mark(theirs, this);
        if (other.continuing) this.sameSession.add(other);
      }
    }
  }

  /** Its last git reading is done, so its grok writes no more. */
  private get stopped(): boolean {
    return this.sharedRoots !== undefined;
  }

  private mark(root: string, other: Flight): void {
    const marked = this.beside.get(root) ?? new Set<Flight>();
    this.beside.set(root, marked.add(other));
  }

  /**
   * Call before the spawn. Two resumes of one session append to one record (FOUND BY GROK reviewing A108), so neither can say
   * which writes in it are its own. A fork writes to a record of its own, so it puts nothing in another's (FOUND BY BUGBOT) —
   * but it copies what the original held when it started, a resume's writes included.
   */
  resumes(id: string, fork: boolean): void {
    this.session = { id, fork };
    for (const other of Flight.inFlight) {
      if (other === this || other.session?.id !== id) continue;
      if (!other.session.fork && !other.stopped) this.sameSession.add(other);
      if (!fork) other.sameSession.add(this);
    }
  }

  /**
   * Call before the spawn of a continue that does not fork. grok names the session it picked only at the end, so it may be the
   * one of any run beside it (FOUND BY BUGBOT). Its own record is never read: there is no telling where its part begins.
   */
  continues(): void {
    this.continuing = true;
    const mine = [...this.roots.values()];
    // Not `beside`: one that has read git but not yet its record is still in flight (FOUND BY GROK).
    for (const other of Flight.inFlight) {
      if (other !== this && [...other.roots.values()].some((theirs) => mine.some((root) => touches(root, theirs)))) other.sameSession.add(this);
    }
  }

  /** Whether grok ran: true just before the spawn, false again when it never started. A call that ran nothing is no other run. */
  ran(started: boolean): void {
    this.started = started;
  }

  /** Call right after the last git reading: a grok that starts later is not in it. */
  treeRead(): void {
    this.sharedRoots ??= new Set(
      [...this.beside].filter(([, others]) => [...others].some((o) => o.started)).map(([root]) => root));
  }

  /** Call after the session's record is read too, and whatever way the run ends. */
  end(): void {
    this.treeRead();
    this.sharedSession ??= [...this.sameSession].some((o) => o.started);
    Flight.inFlight.delete(this);
  }

  /** Whether another grok ran in this folder's repository between `enter` and `treeRead`. */
  sharedIn(folder: string): boolean {
    const root = this.roots.get(folder);
    return root !== undefined && this.sharedRoots?.has(root) === true;
  }

  /** Whether another grok continued the same session, or may have, before `end`. */
  get sharesSession(): boolean {
    return this.sharedSession === true;
  }
}

/**
 * The paths of a git listing (named from the repository's root) that grok's own record of this run also names. A write the
 * record does not hold — a shell command's, an MCP tool's, a sub-agent's — is not found here, so absence proves nothing.
 */
export function ownPaths(changed: string[], folder: string, writes: readonly string[], platform: NodeJS.Platform): string[] {
  const key = (p: string) => { const s = p.split('\\').join('/'); return platform === 'win32' ? s.toLowerCase() : s; };
  const root = repoRootOf(folder);
  let real = folder;
  try {
    real = realpathSync.native(folder);
  } catch {
    // as above
  }
  const written = new Set(writes.flatMap((w) => [key(resolve(folder, w)), key(resolve(real, w))]));
  return changed.filter((p) => written.has(key(resolve(root, p))));
}

/** Where a folder lies in its repository, as path segments: none at the root, outside a repository, or for no such folder. */
export function segmentsInRepo(folder: string): string[] {
  try {
    return relative(repoRootOf(folder), realpathSync.native(folder)).split(sep).filter(Boolean);
  } catch {
    return [];
  }
}

export const OTHER_RUN_NOTE = '이 실행이 도는 동안 같은 저장소에서 다른 grok 실행이 함께 돌았습니다';
