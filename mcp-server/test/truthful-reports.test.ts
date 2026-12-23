/**
 * What the wrapper says about a run, a session file and the history has to be so (2026-12-23 service audit: A109, A110,
 * A111, A117). Real git and real files; grok is a stand-in function.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { authFilePath, checkAuth, defaultAuthDeps } from '../src/auth.js';
import { runDelegate, type DelegateDeps, type SpawnFn } from '../src/delegate.js';
import { appendHistory, type HistoryEntry } from '../src/history.js';
import { grokAuthPath, grokHomeNote } from '../src/env.js';
import { decideHook } from '../src/hook.js';
import { buildStatusSnapshot } from '../src/status.js';
import { readHistory, summarizeHistory } from '../src/usage.js';
import { wrote as recordedWrite } from './session-record-fixtures.js';
import { createDelegationWorktree, newWorktreeStandIn } from '../src/worktree.js';
import { runGrokCli } from '../src/grok-cli.js';
import { Flight, ownPaths, segmentsInRepo } from '../src/overlap.js';

vi.setConfig({ testTimeout: 30_000 });

let root: string;
beforeEach(() => { root = mkdtempSync(join(realpathSync.native(tmpdir()), 'truthful-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
const put = (file: string, text: string): string => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); return file; };
const git = (cwd: string, ...args: string[]): string => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const newRepo = (files: Record<string, string>): string => {
  const dir = join(root, 'repo');
  mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.name', 't'], ['user.email', 't@example.invalid'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) git(dir, 'config', k, v);
  for (const [f, text] of Object.entries(files)) put(join(dir, f), text);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  return dir;
};
const ENVELOPE = JSON.stringify({ text: 'done', stopReason: 'end_turn', sessionId: '0190a000-0000-7000-8000-000000000001' });
const cwdOf = (args: string[]): string => args[args.indexOf('--cwd') + 1];

/** One stand-in grok per run: `begin` resolves once both have started, so the two really overlap. */
const together = (n: number) => { let left = n; let go: () => void; const all = new Promise<void>((r) => { go = r; }); return async () => { left -= 1; if (left === 0) go(); await all; }; };
const start = (repo: string, over: Partial<Parameters<typeof runDelegate>[1]>, act: () => Promise<void>, extra: DelegateDeps = {}) =>
  runDelegate('subscription', { prompt: 'p', cwd: repo, ...over }, {
    env: { GROK_HOME: join(root, 'no-grok-home') },
    spawn: async () => { await act(); return { code: 0, stdout: ENVELOPE, stderr: '', timedOut: false }; },
    ...extra,
  });

describe('A109 — worktree:true from a subfolder runs grok in that subfolder', () => {
  const run = async (cwd: string, write?: (dir: string) => void) => {
    let ran = '';
    const spawn: SpawnFn = async (args, spawnCwd) => {
      ran = cwdOf(args);
      expect(spawnCwd).toBe(ran);
      write?.(ran);
      return { code: 0, stdout: ENVELOPE, stderr: '', timedOut: false };
    };
    const deps: DelegateDeps = {
      spawn, env: { GROK_HOME: join(root, 'no-grok-home') }, createWorktree: (c) => createDelegationWorktree(c, { baseDir: join(root, 'wts') }),
    };
    return { r: await runDelegate('subscription', { prompt: 'p', cwd, worktree: true }, deps), ran };
  };

  it('the same folder inside the worktree; worktreePath stays the worktree', async () => {
    const repo = newRepo({ 'packages/api/src/a.ts': 'a\n', 'README.md': 'r\n' });
    const { r, ran } = await run(join(repo, 'packages', 'api'), (dir) => put(join(dir, 'src', 'b.ts'), 'b\n'));
    expect(r.status).toBe('completed');
    expect(ran).toBe(join(r.worktreePath!, 'packages', 'api'));
    expect(r.filesChanged).toEqual(['packages/api/src/b.ts']);
    expect(dirname(r.worktreePath!)).toBe(join(root, 'wts'));
  });

  it('a subfolder no commit holds is made, not swapped for the root', async () => {
    const repo = newRepo({ 'README.md': 'r\n' });
    mkdirSync(join(repo, 'new dir', '한글'), { recursive: true });
    const { r, ran } = await run(join(repo, 'new dir', '한글'));
    expect(ran).toBe(join(r.worktreePath!, 'new dir', '한글'));
    expect(existsSync(ran)).toBe(true);
    expect(r.filesChanged).toEqual([]);
  });

  it('the repository root stays the root', async () => {
    const { r, ran } = await run(newRepo({ 'README.md': 'r\n' }));
    expect(ran).toBe(r.worktreePath);
  });
});

// The rules are grok's, MEASURED 2026-12-23 on 1.0.116 (win32, `grok models`, synthetic session, quota 0): a non-empty value
// names the file itself; a relative one resolves against --cwd; the home's auth.json is not looked at any more; ~ is not
// expanded; a folder is no session; an empty value is as if unset.
describe('A110 — GROK_AUTH_PATH names the session file', () => {
  const homeWithAuth = (): string => dirname(put(join(root, 'home', 'auth.json'), '{}'));
  const ask = (env: NodeJS.ProcessEnv, base?: string) => checkAuth('subscription', { ...defaultAuthDeps(env), grokInstalled: () => true }, base);

  it('finds the session there when the home has none', () => {
    const file = put(join(root, 'elsewhere', 'a.json'), '{}');
    const env = { GROK_HOME: join(root, 'empty'), GROK_AUTH_PATH: file };
    expect(authFilePath(env)).toBe(file);
    expect(ask(env).ok).toBe(true);
  });

  it('a missing file is no session even when the home has one, and the answer names the variable', () => {
    const file = join(root, 'gone', 'a.json');
    const r = ask({ GROK_HOME: homeWithAuth(), GROK_AUTH_PATH: file });
    expect(r).toMatchObject({ ok: false, reason: 'not_logged_in' });
    expect(r.message).toContain('GROK_AUTH_PATH');
    expect(r.message).toContain(file);
  });

  it('a folder is no session, an empty value changes nothing, and without it the message stays as it was', () => {
    expect(ask({ GROK_HOME: homeWithAuth(), GROK_AUTH_PATH: root }).ok).toBe(false);
    expect(ask({ GROK_HOME: homeWithAuth(), GROK_AUTH_PATH: '' }).ok).toBe(true);
    expect(ask({ GROK_HOME: join(root, 'empty') }).message).not.toContain('GROK_AUTH_PATH');
  });

  it('a relative value belongs to the folder grok runs in', () => {
    const task = dirname(put(join(root, 'task', 'a.json'), '{}'));
    const env = { GROK_HOME: join(root, 'empty'), GROK_AUTH_PATH: 'a.json' };
    expect(ask(env, task).ok).toBe(true);
    expect(ask(env, root).ok).toBe(false);
  });

  it('the hook does not refuse a run whose folder it does not know when the answer depends on it', () => {
    const deps = { ...defaultAuthDeps({ GROK_HOME: join(root, 'empty'), GROK_AUTH_PATH: 'a.json' }), grokInstalled: () => true };
    expect(decideHook('subscription', deps)).toEqual({ deny: false });
    expect(decideHook('subscription', deps, root).deny).toBe(true);
  });
});

const row = (over: Partial<HistoryEntry> = {}): HistoryEntry => ({
  ts: '2026-12-23T00:00:00.000Z', cwd: '/p', promptPreview: 'p', mode: 'subscription', billing: 'subscription', status: 'completed',
  filesChanged: [], filesTruncated: false, filesCount: 0, durationMs: 1, ...over,
});

describe('A111 — a history that could not be read is not an empty one', () => {
  // A folder where the file should be: unreadable on every platform, whoever runs the test.
  const unreadable = (): string => { const p = join(root, 'history.jsonl'); mkdirSync(p); return p; };

  it('says so, and names the file and the cause', () => {
    const path = unreadable();
    const s = summarizeHistory(readHistory(path));
    expect(s.total).toBe(0);
    expect(s.insights.headline).toContain('읽지 못했습니다');
    expect(s.insights.headline).toContain(path);
    expect(s.insights.headline).toMatch(/E[A-Z]+/);
    expect(s.insights.headline).not.toContain('아직');
  });

  it('with a cwd filter too, and the dashboard does not send the user to a first delegation', () => {
    const usage = summarizeHistory(readHistory(unreadable()), { cwd: '/p' });
    expect(usage.insights.headline).toContain('읽지 못했습니다');
    const snap = buildStatusSnapshot({ ok: true, mode: 'subscription', billing: 'subscription', serverVersion: '0', message: 'm' }, usage);
    expect(snap.nextSteps.join(' ')).not.toContain('첫 성공');
  });

  it('a file that is not there is an empty history, as before', () => {
    const s = summarizeHistory(readHistory(join(root, 'none.jsonl')));
    expect(s.insights.headline).toContain('아직 위임 이력이 없습니다');
  });
});

describe('A117 — a torn last line does not swallow the next row', () => {
  it('starts a new line when the file does not end in one', () => {
    const path = join(root, 'history.jsonl');
    appendHistory(row({ promptPreview: 'one' }), { path });
    appendFileSync(path, JSON.stringify(row({ promptPreview: 'torn' })).slice(0, 40));
    appendHistory(row({ promptPreview: 'three' }), { path });
    appendHistory(row({ promptPreview: 'four' }), { path });
    expect(readHistory(path).entries.map((e) => e.promptPreview)).toEqual(['one', 'three', 'four']);
    expect(readFileSync(path, 'utf8')).not.toContain('\n\n');
  });
});

describe('A108 — two runs in one repository do not claim each other\'s changes', () => {
  it('a plan that wrote nothing does not say it did, and says another run was there', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const both = together(2); const wrote = together(2);
    const [plan, work] = await Promise.all([
      start(repo, { plan: true }, async () => { await both(); await wrote(); }),
      start(repo, {}, async () => { await both(); put(join(repo, 'n.txt'), 'n\n'); await wrote(); }),
    ]);
    expect(plan.planWroteFiles).toBeUndefined();
    expect(plan.message).toContain('다른 grok 실행');
    expect(plan.message).toContain('planWroteFiles');
    expect(plan.message).not.toContain('작업 트리를 읽지 못했습니다');
    expect(plan.message).not.toContain('⚠️ plan은 읽기 전용이어야');
    expect(work.filesChanged).toEqual(['n.txt']);
    expect(work.message).toContain('n.txt');
  });

  it('a commit made while both ran is claimed by neither, and both name it', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const before = git(repo, 'rev-parse', 'HEAD').trim();
    const both = together(2); const done = together(2);
    const rs = await Promise.all([
      start(repo, {}, async () => { await both(); await done(); }),
      start(repo, {}, async () => { await both(); put(join(repo, 'c.txt'), 'c\n'); git(repo, 'add', 'c.txt'); git(repo, 'commit', '-q', '-m', 'c'); await done(); }),
    ]);
    for (const r of rs) {
      expect(r.committed).toBeUndefined();
      expect(r.message).toContain(before);
      expect(r.message).not.toContain('reset --soft');
      expect(r.message).not.toContain('git으로 읽지 못해');
    }
  });

  it('a subfolder of the same repository is the same repository', async () => {
    const repo = newRepo({ 'sub/a.txt': 'a\n' });
    const both = together(2); const wrote = together(2);
    const [plan] = await Promise.all([
      start(join(repo, 'sub'), { plan: true }, async () => { await both(); await wrote(); }),
      start(repo, {}, async () => { await both(); put(join(repo, 'n.txt'), 'n\n'); await wrote(); }),
    ]);
    expect(plan.planWroteFiles).toBeUndefined();
    expect(plan.message).toContain('다른 grok 실행');
  });

  it('a repository inside the other one counts too, whichever begins first', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const inner = join(repo, 'inner');
    execFileSync('git', ['clone', '-q', repo, inner]);
    for (const plansFirst of [true, false]) {
      const both = together(2); const wrote = together(2);
      const file = `n${plansFirst}.txt`;
      const plan = () => start(repo, { plan: true }, async () => { await both(); await wrote(); });
      const work = () => start(inner, {}, async () => { await both(); put(join(repo, file), 'n\n'); await wrote(); });
      const rs = await Promise.all(plansFirst ? [plan(), work()] : [work(), plan()]);
      expect(rs[plansFirst ? 0 : 1].planWroteFiles).toBeUndefined();
    }
  });

  it('nothing moved: both say so, with no note', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const both = together(2);
    const rs = await Promise.all([start(repo, { plan: true }, both), start(repo, { plan: true }, both)]);
    for (const r of rs) expect(r).toMatchObject({ planWroteFiles: false, committed: false, filesChanged: [] });
    for (const r of rs) expect(r.message ?? '').not.toContain('다른 grok 실행');
  });

  it('one after the other, and a refused run, leave no mark on the next', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    await start(repo, {}, async () => { put(join(repo, 'one.txt'), '1\n'); });
    await runDelegate('subscription', { prompt: 'p', cwd: repo, model: '--bad model' }, { spawn: async () => { throw new Error('not reached'); } });
    await expect(start(repo, {}, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    const r = await start(repo, { plan: true }, async () => { put(join(repo, 'two.txt'), '2\n'); });
    expect(r).toMatchObject({ planWroteFiles: true, filesChanged: ['two.txt'] });
    expect(r.message).not.toContain('다른 grok 실행');
  });

  it('a call that never started a grok is not another run', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const r = await start(repo, { plan: true }, async () => {
      const off = new AbortController();
      const withdrawn = runDelegate('subscription', { prompt: 'p', cwd: repo }, {
        env: {}, signal: off.signal, gitChangedFiles: async () => { off.abort(); return []; }, spawn: async () => { throw new Error('not reached'); },
      });
      const unstarted = start(repo, {}, async () => {}, { spawn: async () => ({ code: null, stdout: '', stderr: 'ENOENT', timedOut: false, spawnError: true }) });
      expect((await withdrawn).status).toBe('cancelled');
      expect((await unstarted).status).toBe('grok_error');
      put(join(repo, 'mine.txt'), 'm\n');
    });
    expect(r.planWroteFiles).toBe(true);
    expect(r.message).not.toContain('다른 grok 실행');
  });

  it('two repositories at once keep their own facts', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const other = join(root, 'other'); execFileSync('git', ['clone', '-q', repo, other]);
    const both = together(2);
    const rs = await Promise.all([repo, other].map((d) => start(d, { plan: true }, async () => { await both(); put(join(d, 'w.txt'), 'w\n'); })));
    for (const r of rs) expect(r.planWroteFiles).toBe(true);
    for (const r of rs) expect(r.message).not.toContain('다른 grok 실행');
  });

  it('a prompt run of grok_cli counts, on both sides', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const both = together(2); const wrote = together(2);
    const [plan, cli] = await Promise.all([
      start(repo, { plan: true }, async () => { await both(); await wrote(); }),
      runGrokCli('subscription', ['-p', 'hi'], {
        env: {}, spawn: async () => { await both(); put(join(repo, 'n.txt'), 'n\n'); await wrote(); return { code: 0, stdout: 'ok', stderr: '', timedOut: false }; },
      }, { cwd: repo }),
    ]);
    expect(plan.planWroteFiles).toBeUndefined();
    expect(cli).toMatchObject({ status: 'ok', filesChanged: ['n.txt'] });
    expect(cli.message).toContain('다른 grok 실행');
  });
});

describe('A108 — which readings another run can be in', () => {
  it('one that starts after the git reading is not in it, but can be in the session record until that is read', () => {
    const [a, b] = [new Flight(), new Flight()];
    try {
      a.enter(root); a.resumes('s', false); a.ran(true); a.treeRead();
      b.enter(root); b.resumes('s', false); b.ran(true);
      a.end();
      expect(a.sharedIn(root)).toBe(false);
      expect(a.sharesSession).toBe(true);
      b.end();
      // a's grok had stopped before b's first reading, and before b's part of the record began (FOUND BY GROK).
      expect(b.sharedIn(root)).toBe(false);
      expect(b.sharesSession).toBe(false);
    } finally { a.end(); b.end(); }
  });

  // FOUND BY GROK: a continue that starts between the last git reading and the reading of the record was seen by nobody.
  it.each([
    ['before the other enters', (a: Flight, b: Flight) => { b.enter(root); b.continues(); b.ran(true); a.enter(root); a.ran(true); a.treeRead(); }, true],
    ['after the other\'s git reading', (a: Flight, b: Flight) => { a.enter(root); a.ran(true); a.treeRead(); b.enter(root); b.continues(); b.ran(true); }, true],
    ['in another folder', (a: Flight, b: Flight) => { a.enter(root); a.ran(true); b.enter(`${root}-2`); b.continues(); b.ran(true); a.treeRead(); }, false],
    ['without ever running', (a: Flight, b: Flight) => { a.enter(root); a.ran(true); b.enter(root); b.continues(); a.treeRead(); }, false],
    ['after the other\'s end', (a: Flight, b: Flight) => { a.enter(root); a.ran(true); a.end(); b.enter(root); b.continues(); b.ran(true); }, false],
  ])('a continue that starts %s', (_when, order, shares) => {
    const [a, b] = [new Flight(), new Flight()];
    try {
      order(a, b);
      a.end();
      expect(a.sharesSession).toBe(shares);
    } finally { a.end(); b.end(); }
  });
});

describe('A108 — own writes, by grok\'s record', () => {
  it('matches a repository path with the way grok wrote the same file, and nothing else', () => {
    const repo = newRepo({ 'sub/a.txt': 'a\n' });
    const sub = join(repo, 'sub');
    expect(ownPaths(['sub/a.txt', 'b.txt', 'x/a.txt'], sub, [join(sub, 'a.txt')], process.platform)).toEqual(['sub/a.txt']);
    expect(ownPaths(['sub/a.txt'], sub, ['a.txt'], process.platform)).toEqual(['sub/a.txt']);
    expect(ownPaths(['a.txt'], sub, ['a.txt'], process.platform)).toEqual([]);
  });
});

describe('A109 — what the worktree cannot hold is refused, and nothing is left behind', () => {
  it('a file where the caller has a folder', async () => {
    const repo = newRepo({ 'x': 'a file in HEAD\n' });
    rmSync(join(repo, 'x'));
    mkdirSync(join(repo, 'x'));
    let started = false;
    const r = await runDelegate('subscription', { prompt: 'p', cwd: join(repo, 'x'), worktree: true }, {
      env: {}, createWorktree: (c) => createDelegationWorktree(c, { baseDir: join(root, 'wts') }),
      spawn: async () => { started = true; return { code: 0, stdout: ENVELOPE, stderr: '', timedOut: false }; },
    });
    expect(r.status).toBe('grok_error');
    expect(r.message).toContain('폴더가 아닌 것');
    expect(started).toBe(false);
    expect(git(repo, 'worktree', 'list').trim().split('\n')).toHaveLength(1);
    expect(git(repo, 'branch', '--list', 'grok/*').trim()).toBe('');
  });

  it('a commit in the subfolder run is still said to be in the isolated worktree', async () => {
    const repo = newRepo({ 'sub/a.txt': 'a\n' });
    const r = await runDelegate('subscription', { prompt: 'p', cwd: join(repo, 'sub'), worktree: true }, {
      env: {}, createWorktree: (c) => createDelegationWorktree(c, { baseDir: join(root, 'wts') }),
      spawn: async (args) => {
        const dir = cwdOf(args); put(join(dir, 'c.txt'), 'c\n'); git(dir, 'add', 'c.txt'); git(dir, 'commit', '-q', '-m', 'c');
        return { code: 0, stdout: ENVELOPE, stderr: '', timedOut: false };
      },
    });
    expect(r.committed).toBe(true);
    expect(r.message).toContain('이 폴더는 격리 worktree라');
  });
});

describe('A110 — the file as grok opens it', () => {
  const win = (value: string, base = 'C:\\task') => grokAuthPath({ GROK_AUTH_PATH: value }, base, 'win32');
  it('win32: the rows measured on 1.0.116', () => {
    expect(win('C:\\x\\a.json')).toBe('C:\\x\\a.json');
    expect(win('C:\\x\\a.json ')).toBe('C:\\x\\a.json');
    expect(win('C:\\x\\a.json.')).toBe('C:\\x\\a.json');
    expect(win('C:\\x\\a.json .')).toBe('C:\\x\\a.json');
    expect(win('C:\\x.\\a.json')).toBe('C:\\x\\a.json');
    expect(win('a.json ')).toBe('C:\\task\\a.json');
    expect(win('q/../a.json')).toBe('C:\\task\\a.json');
    // Found nothing: a tab stays, a trailing separator stays, a leading space makes it a relative name.
    expect(win('C:\\x\\a.json\t')).toBe('C:\\x\\a.json\t');
    expect(win('C:\\x\\a.json\\')).toBe('C:\\x\\a.json\\');
    expect(win(' C:\\x\\a.json')).not.toBe('C:\\x\\a.json');
    expect(win(' ')).not.toBe('C:\\task');
  });
  it('posix: as written, a relative one under the folder, ~ not expanded', () => {
    const posix = (value: string) => grokAuthPath({ GROK_AUTH_PATH: value }, '/task', 'linux');
    expect(posix('/x/a.json ')).toBe('/x/a.json ');
    expect(posix('a.json')).toBe('/task/a.json');
    expect(posix('~/a.json')).toBe('/task/~/a.json');
    expect(posix('')).toBeUndefined();
  });
  it('a home note is not offered as the cause when the variable decides', () => {
    expect(grokHomeNote({ GROK_HOME: 'rel' }, root)).toBeDefined();
    expect(grokHomeNote({ GROK_HOME: 'rel', GROK_AUTH_PATH: join(root, 'a.json') }, root)).toBeUndefined();
  });
  it('a relative value says which folder the answer is for', () => {
    const note = grokHomeNote({ GROK_AUTH_PATH: 'a.json' }, root);
    expect(note).toContain('GROK_AUTH_PATH');
    expect(note).toContain(join(root, 'a.json'));
    expect(grokHomeNote({ GROK_AUTH_PATH: 'a.json' }, undefined)).toBeUndefined();
  });
});

describe('A108 — two resumes of one session share one record', () => {
  const ID = '0190a000-0000-7000-8000-000000000009';
  const session = (repo: string) => {
    const home = join(root, 'gh');
    const updates = put(join(home, 'sessions', encodeURIComponent(repo), ID, 'updates.jsonl'), '');
    return { env: { GROK_HOME: home }, updates };
  };

  it('the other resume\'s recorded write is not this plan\'s, and filesWritten is said to be mixed', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const { env, updates } = session(repo);
    const both = together(2); const wrote = together(2);
    const [plan] = await Promise.all([
      start(repo, { plan: true, resumeSessionId: ID }, async () => { await both(); await wrote(); }, { env }),
      start(repo, { resumeSessionId: ID }, async () => {
        await both(); const f = put(join(repo, 'n.txt'), 'n\n'); appendFileSync(updates, `${recordedWrite('c1', f)}\n`); await wrote();
      }, { env }),
    ]);
    expect(plan.filesWritten).toHaveLength(1);
    expect(plan.planWroteFiles).toBeUndefined();
    expect(plan.message).toContain('같은 세션');
    expect(plan.message).toContain('filesWritten');
  });

  // FOUND BY BUGBOT on PR #272: a continue names its session only when it ends, so it was never taken for the same one.
  it.each([['starts first', true], ['starts second', false]])('a continue beside it may have continued the same session: it %s', async (_when, first) => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const { env, updates } = session(repo);
    const both = together(2); const wrote = together(2);
    const plan = () => start(repo, { plan: true, resumeSessionId: ID }, async () => { await both(); await wrote(); }, { env });
    const cont = () => start(repo, { continueSession: true }, async () => {
      await both(); const f = put(join(repo, 'n.txt'), 'n\n'); appendFileSync(updates, `${recordedWrite('c1', f)}\n`); await wrote();
    }, { env });
    const rs = await Promise.all(first ? [cont(), plan()] : [plan(), cont()]);
    const r = rs[first ? 1 : 0];
    expect(r.filesWritten).toHaveLength(1);
    expect(r.planWroteFiles).toBeUndefined();
    expect(r.message).toContain('같은 세션');
  });
  it('a continue in another repository, or one that forks, is another session', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const other = join(root, 'other'); execFileSync('git', ['clone', '-q', repo, other]);
    const { env, updates } = session(repo);
    for (const [dir, over] of [[other, { continueSession: true }], [repo, { continueSession: true, forkSession: true }]] as const) {
      writeFileSync(updates, ''); rmSync(join(repo, 'n.txt'), { force: true });
      const both = together(2);
      const [plan] = await Promise.all([
        start(repo, { plan: true, resumeSessionId: ID }, async () => { const f = put(join(repo, 'n.txt'), 'n\n'); appendFileSync(updates, `${recordedWrite('c1', f)}\n`); await both(); }, { env }),
        start(dir, over, both, { env }),
      ]);
      expect(plan.planWroteFiles).toBe(true);
      expect(plan.message).not.toContain('같은 세션');
    }
  });

  // FOUND BY BUGBOT on PR #272: the fork writes to its own record, so the resumed session's record holds no write of it. The
  // other way round it can: a fork copies what the original held when it started.
  it('a fork beside a resume: the resume\'s record is its own, the fork\'s may hold the resume\'s writes', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const { env, updates } = session(repo);
    const both = together(2); const wrote = together(2);
    const [plan, fork] = await Promise.all([
      start(repo, { plan: true, resumeSessionId: ID }, async () => { await both(); const f = put(join(repo, 'n.txt'), 'n\n'); appendFileSync(updates, `${recordedWrite('c1', f)}\n`); await wrote(); }, { env }),
      start(repo, { resumeSessionId: ID, forkSession: true }, async () => {}, {
        env, spawn: async (args) => {
          await both(); await wrote();
          put(join(dirname(dirname(updates)), args[args.indexOf('--session-id') + 1], 'updates.jsonl'), readFileSync(updates, 'utf8'));
          return { code: 0, stdout: ENVELOPE, stderr: '', timedOut: false };
        },
      }),
    ]);
    expect(plan.planWroteFiles).toBe(true);
    expect(plan.message).not.toContain('같은 세션');
    expect(fork.filesWritten).toHaveLength(1);
    expect(fork.message).toContain('같은 세션');
  });

  it('two forks of one session are two sessions', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const { env, updates } = session(repo);
    const both = together(2);
    // A fork's own folder is made under the id this wrapper minted; grok copies the original's record into it.
    const forked = (args: string[], file: string) => {
      const own = join(dirname(dirname(updates)), args[args.indexOf('--session-id') + 1], 'updates.jsonl');
      put(own, `${recordedWrite('c1', put(join(repo, file), 'x\n'))}\n`);
    };
    const rs = await Promise.all(['f1.txt', 'f2.txt'].map((file) => start(repo, { resumeSessionId: ID, forkSession: true }, both, {
      env, spawn: async (args) => { await both(); forked(args, file); return { code: 0, stdout: ENVELOPE, stderr: '', timedOut: false }; },
    })));
    for (const r of rs) expect(r.filesWritten).toHaveLength(1);
    for (const r of rs) expect(r.message ?? '').not.toContain('같은 세션');
  });

  it('a shared HEAD that moved was read: no "could not be read by git" beside a record', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const { env, updates } = session(repo);
    const both = together(2); const done = together(2);
    const [r] = await Promise.all([
      start(repo, { resumeSessionId: ID }, async () => { appendFileSync(updates, `${recordedWrite('c1', join(root, 'x'))}\n`); await both(); await done(); }, { env }),
      start(repo, {}, async () => { await both(); git(repo, 'commit', '-q', '--allow-empty', '-m', 'e'); await done(); }, { env }),
    ]);
    expect(r.committed).toBeUndefined();
    expect(r.filesWritten).toHaveLength(1);
    expect(r.message).not.toContain('git으로 읽지 못해');
  });

  it('a resume that ran in another repository: its commit there is its own, the shared folder\'s is not, nor a same-named file', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const other = join(root, 'other');
    execFileSync('git', ['clone', '-q', repo, other]);
    git(other, 'config', 'user.name', 't'); git(other, 'config', 'user.email', 't@example.invalid');
    const { env, updates } = session(other);
    const both = together(2); const done = together(2);
    const [r] = await Promise.all([
      start(repo, { resumeSessionId: ID }, async () => {
        await both(); git(other, 'commit', '-q', '--allow-empty', '-m', 'mine'); put(join(other, 'n.txt'), 'n\n');
        appendFileSync(updates, `${recordedWrite('c1', 'n.txt')}\n`); await done();
      }, { env }),
      start(repo, {}, async () => { await both(); git(repo, 'commit', '-q', '--allow-empty', '-m', 'theirs'); put(join(repo, 'n.txt'), 'n\n'); await done(); }, { env }),
    ]);
    expect(r.committed).toBe(true);
    const [notice, note] = r.message!.split('⚠️ 이 실행이 도는 동안');
    expect(notice).toContain('reset --soft');
    expect(notice).not.toContain(`${repo}의 HEAD`);
    expect(note).toContain('`n.txt`');
  });

  it('two sessions at once: this run\'s own recorded write is its own', async () => {
    const repo = newRepo({ 'a.txt': 'a\n' });
    const { env, updates } = session(repo);
    const both = together(2);
    const [plan] = await Promise.all([
      start(repo, { plan: true, resumeSessionId: ID }, async () => { const f = put(join(repo, 'n.txt'), 'n\n'); appendFileSync(updates, `${recordedWrite('c1', f)}\n`); await both(); }, { env }),
      start(repo, {}, both, { env }),
    ]);
    expect(plan.planWroteFiles).toBe(true);
    expect(plan.message).not.toContain('같은 세션');
  });
});

describe('A109 — the auth check asks about the same depth grok will run at', () => {
  it('the stand-in carries the subfolder, and the root adds nothing', () => {
    const repo = newRepo({ 'a/b/c.txt': 'c\n' });
    const base = dirname(newWorktreeStandIn());
    expect(dirname(dirname(dirname(newWorktreeStandIn(join(repo, 'a', 'b')))))).toBe(base);
    expect(basename(newWorktreeStandIn(join(repo, 'a', 'b')))).toBe('b');
    expect(dirname(newWorktreeStandIn(repo))).toBe(base);
    expect(dirname(newWorktreeStandIn(join(root, 'nowhere')))).toBe(base);
  });

  it('agrees with git about where the repository starts: a .git folder that is no repository, and a link inside', () => {
    const repo = newRepo({ 'a/b/c.txt': 'c\n' });
    mkdirSync(join(repo, 'gen', '.git'), { recursive: true });
    mkdirSync(join(repo, 'gen', 'out'));
    put(join(repo, 'half', '.git', 'HEAD'), 'ref: refs/heads/main\n');
    mkdirSync(join(repo, 'half', 'out'));
    symlinkSync(join(repo, 'a'), join(repo, 'j'), 'junction');
    for (const dir of [join(repo, 'gen', 'out'), join(repo, 'half', 'out'), join(repo, 'j', 'b'), repo]) {
      expect(segmentsInRepo(dir)).toEqual(git(dir, 'rev-parse', '--show-prefix').trim().split('/').filter(Boolean));
    }
  });

  // FOUND BY BUGBOT on PR #272: a git killed late in `worktree remove` leaves the registration and the branch, unsaid.
  it('a remove that failed after the folder was gone leaves no registration and no branch', async () => {
    const repo = newRepo({ 'docs': 'a file\n' });
    rmSync(join(repo, 'docs')); mkdirSync(join(repo, 'docs'));
    const runGit = async (args: string[]) => {
      if (args.includes('remove')) { rmSync(args[args.length - 1], { recursive: true, force: true }); throw new Error('killed'); }
      execFileSync('git', args, { stdio: 'ignore' });
    };
    await expect(createDelegationWorktree(join(repo, 'docs'), { baseDir: join(root, 'wts'), runGit })).rejects.toThrow('폴더가 아닌 것');
    expect(git(repo, 'worktree', 'list', '--porcelain')).not.toContain('grok-');
    expect(git(repo, 'branch', '--list', 'grok/*')).toBe('');
  });

  it('a worktree that could not be cleared away is named', async () => {
    const repo = newRepo({ 'x': 'a file in HEAD\n' });
    rmSync(join(repo, 'x'));
    mkdirSync(join(repo, 'x'));
    const failing = async (args: string[]) => {
      if (args.includes('remove') || args.includes('-d')) throw new Error('index.lock');
      git(root, ...args);
    };
    await expect(createDelegationWorktree(join(repo, 'x'), { baseDir: join(root, 'wts'), name: 'w1', runGit: failing }))
      .rejects.toThrow(join(root, 'wts', 'w1'));
  });
});
