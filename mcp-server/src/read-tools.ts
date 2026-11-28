/**
 * Bundle 5 — the structured reads of grok's own records (docs/specs/2026-11-29-read-tools-design.md): one session's
 * usage, the grok home's disk use, a gc preview, and the session list. Each one is a grok command that grok_cli can
 * already run; this module gives it a fixed argv and returns only the fields that matter.
 *
 * MEASURED 2026-11-29 on grok 1.0.92 (win32, quota 0 — a throwaway home, a request-logging loopback): no read called a
 * model. `usage <id>` and `du --json` print JSON and send no request. `worktree gc --dry-run` sends four authenticated GETs
 * at startup, and `sessions list`/`search` one for cloud sessions; both print text. No process was left behind.
 *
 * Every read goes through runGrokCli, so it inherits that function's refusals, its cwd checks, buildGrokEnv, the leading
 * --no-auto-update, the time cap and the sign-in watch (A68). The result there clips stdout, so the read takes the
 * untruncated output through onOutput. No read writes a delegation-history row: a wrong row poisons lastSession (A53).
 */
import type { AuthMode } from './types.js';
import type { GrokCliResult, GrokCliRunOptions } from './grok-cli.js';

export type RunGrokCli = (mode: AuthMode, args: string[], opts?: GrokCliRunOptions) => Promise<GrokCliResult>;

export interface ReadFailure {
  ok: false;
  message: string;
  stderrTail?: string;
  /** The end of output this module could not read, for a person to look at. */
  outputTail?: string;
}

const OUTPUT_TAIL = 500;
const fail = (message: string, output?: string): ReadFailure =>
  ({ ok: false, message, ...(output ? { outputTail: output.slice(-OUTPUT_TAIL) } : {}) });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
function parseJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}

// ---------------------------------------------------------------- session usage

// A session id as grok prints it (the sessionId a delegation returns). JS `$` without the m flag is the end of the input,
// so a trailing newline does not pass.
const SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSessionId(s: string): boolean {
  return SESSION_ID_RE.test(s);
}

/** `grok usage -- <id> [turn]`. The id is checked before this is called; `--` keeps it a positional regardless. */
export function sessionUsageArgs(sessionId: string, turn?: number): string[] {
  return ['usage', '--', sessionId, ...(turn === undefined ? [] : [String(turn)])];
}

/**
 * grok's token counts for a session, a turn or a model. Three traps (contract §2, "합산 함정"): inputTokens already
 * includes cachedReadTokens, reasoningTokens is part of outputTokens, and totalTokens already sums them — never add
 * them up again. Dollars (costUsdTicks) are left out: a subscription run's cost number is not a charge. turnCount is left
 * out too: a turn is not a model call (backlog, "P1 usage 읽기").
 */
export interface TokenCounts {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  modelCalls: number;
  cachedReadTokens?: number;
  cacheCreationTokens?: number;
  reasoningTokens?: number;
}

export interface SessionUsage extends TokenCounts {
  ok: true;
  sessionId: string;
  updatedAt?: string;
  /** Set when one turn was asked for: the numbers below are that turn's. */
  turn?: number;
  /** grok's primaryModelId for this scope. */
  model?: string;
  byModel: Record<string, TokenCounts>;
}

function tokenCounts(o: unknown): TokenCounts | undefined {
  if (!isObj(o)) return undefined;
  const inputTokens = num(o.inputTokens);
  const outputTokens = num(o.outputTokens);
  const totalTokens = num(o.totalTokens);
  const modelCalls = num(o.modelCalls);
  if (inputTokens === undefined || outputTokens === undefined || totalTokens === undefined || modelCalls === undefined) return undefined;
  const optional: Partial<TokenCounts> = {};
  for (const k of ['cachedReadTokens', 'cacheCreationTokens', 'reasoningTokens'] as const) {
    const v = num(o[k]);
    if (v !== undefined) optional[k] = v;
  }
  return { inputTokens, outputTokens, totalTokens, modelCalls, ...optional };
}

function byModel(o: unknown): Record<string, TokenCounts> {
  const out: Record<string, TokenCounts> = {};
  if (!isObj(o)) return out;
  for (const [model, v] of Object.entries(o)) {
    const c = tokenCounts(v);
    if (c) out[model] = c;
  }
  return out;
}

export function parseSessionUsage(stdout: string, turn?: number): SessionUsage | ReadFailure {
  const j = parseJson(stdout);
  if (!isObj(j) || typeof j.sessionId !== 'string') {
    return fail('grok usage의 출력이 1.0.92에서 잰 JSON 모양이 아닙니다.', stdout);
  }
  let scope: unknown = j.session;
  if (turn !== undefined) {
    scope = (Array.isArray(j.turns) ? j.turns : []).find((t) => isObj(t) && t.turnNumber === turn);
    if (scope === undefined) return fail(`grok usage의 출력에 턴 ${turn}이 없습니다.`, stdout);
  }
  const counts = tokenCounts(scope);
  if (!counts) return fail('grok usage의 출력에 토큰 수가 1.0.92에서 잰 모양으로 들어 있지 않습니다.', stdout);
  const updatedAt = str(j.updatedAt);
  const model = isObj(scope) ? str(scope.primaryModelId) : undefined;
  return {
    ok: true,
    sessionId: j.sessionId,
    ...(updatedAt === undefined ? {} : { updatedAt }),
    ...(turn === undefined ? {} : { turn }),
    ...(model === undefined ? {} : { model }),
    ...counts,
    byModel: byModel(isObj(scope) ? scope.modelUsage : undefined),
  };
}

// ---------------------------------------------------------------- du and the gc preview

/** `grok du --json` — never --clean, --clean-orphaned or --yes, which ask grok's Grove daemon to delete. */
export function duArgs(): string[] {
  return ['du', '--json'];
}

export interface DuResult {
  ok: true;
  schemaVersion?: number;
  grokHome?: string;
  totalBytes: number;
  topLevelDirs: { name: string; bytes: number }[];
  rootFilesBytes?: number;
  /** grok's own worktrees, as grok reported them. */
  worktrees: unknown[];
  registry?: string;
}

export function parseDu(stdout: string): DuResult | ReadFailure {
  const j = parseJson(stdout);
  const totalBytes = isObj(j) ? num(j.total_bytes) : undefined;
  if (!isObj(j) || totalBytes === undefined) return fail('grok du --json의 출력이 1.0.92에서 잰 JSON 모양이 아닙니다.', stdout);
  const topLevelDirs = (Array.isArray(j.top_level_dirs) ? j.top_level_dirs : [])
    .filter((d): d is Record<string, unknown> => isObj(d) && typeof d.name === 'string' && num(d.bytes) !== undefined)
    .map((d) => ({ name: d.name as string, bytes: d.bytes as number }));
  const schemaVersion = num(j.schema_version);
  const grokHome = str(j.grok_home);
  const rootFilesBytes = num(j.root_files_bytes);
  const registry = str(j.registry);
  return {
    ok: true,
    ...(schemaVersion === undefined ? {} : { schemaVersion }),
    ...(grokHome === undefined ? {} : { grokHome }),
    totalBytes,
    topLevelDirs,
    ...(rootFilesBytes === undefined ? {} : { rootFilesBytes }),
    worktrees: Array.isArray(j.worktrees) ? j.worktrees : [],
    ...(registry === undefined ? {} : { registry }),
  };
}

/**
 * `grok worktree gc --dry-run --max-age <hours>h`. Always --dry-run, never -f/--force. grok 1.0.92 refuses an age with no
 * unit ("invalid duration: 7 (expected e.g. 7d, 24h, 30m, 60s)"), and hours keep a fractional day; at least 1h.
 */
export function gcPreviewArgs(maxAgeDays: number): string[] {
  const hours = Math.max(1, Math.round(maxAgeDays * 24));
  return ['worktree', 'gc', '--dry-run', '--max-age', `${hours}h`];
}

export interface GcPreview {
  ok: true;
  /** grok's report said "Dry run: no changes made." */
  dryRun: boolean;
  deadRecords?: number;
  expiredWorktrees?: number;
  skippedGuarded?: number;
  /** The report as grok printed it. */
  report: string;
}

// Line by line, each part bounded by its line: `[ \t]` never crosses a newline, so a match cannot rescan the input.
const GC_COUNTS = {
  deadRecords: /^[ \t]*Dead records removed:[ \t]*(\d{1,12})[ \t]*\r?$/m,
  expiredWorktrees: /^[ \t]*Expired worktrees removed:[ \t]*(\d{1,12})[ \t]*\r?$/m,
  skippedGuarded: /^[ \t]*Skipped \(guarded\):[ \t]*(\d{1,12})[ \t]*\r?$/m,
} as const;
const GC_DRY_RUN_LINE = /^[ \t]*Dry run: no changes made\.[ \t]*\r?$/m;

export function parseGcReport(stdout: string): GcPreview | ReadFailure {
  const counts: Partial<Record<keyof typeof GC_COUNTS, number>> = {};
  for (const [k, re] of Object.entries(GC_COUNTS) as [keyof typeof GC_COUNTS, RegExp][]) {
    const m = re.exec(stdout);
    if (m) counts[k] = Number(m[1]);
  }
  if (Object.keys(counts).length === 0) return fail('grok worktree gc --dry-run의 보고가 1.0.92에서 잰 모양이 아닙니다.', stdout);
  return { ok: true, dryRun: GC_DRY_RUN_LINE.test(stdout), ...counts, report: stdout };
}

// ---------------------------------------------------------------- sessions

export type SessionsAction = 'list' | 'search';
export const SESSIONS_LIMIT_DEFAULT = 20;
export const SESSIONS_LIMIT_MAX = 100;
export const SESSIONS_QUERY_MAX = 200;

/** Why this input does not fit its action, or undefined. Used by the tool and again before any spawn. */
export function sessionsInputProblem(action: SessionsAction, o: { query?: string; all?: boolean; limit?: number }): string | undefined {
  if (o.limit !== undefined && !(Number.isInteger(o.limit) && o.limit >= 1 && o.limit <= SESSIONS_LIMIT_MAX)) {
    return `limit은 1–${SESSIONS_LIMIT_MAX}의 정수입니다.`;
  }
  if (action === 'list') {
    return o.query === undefined ? undefined : 'query는 search에만 씁니다.';
  }
  if (o.all !== undefined) return 'all은 list에만 씁니다 — search는 grok이 그 폴더의 세션만 찾습니다.';
  if (o.query === undefined || o.query.trim() === '') return 'search에는 비지 않은 query가 필요합니다.';
  if (o.query.length > SESSIONS_QUERY_MAX) return `query는 ${SESSIONS_QUERY_MAX}자까지입니다.`;
  if (/[\r\n]/.test(o.query)) return 'query는 한 줄이어야 합니다.';
  return undefined;
}

/** list: `sessions list -n <limit> [--all]`; search: `sessions search -n <limit> -- <query>` (a leading - stays the query's). */
export function sessionsArgs(action: SessionsAction, o: { limit: number; all?: boolean; query?: string }): string[] {
  if (action === 'list') return ['sessions', 'list', '-n', String(o.limit), ...(o.all ? ['--all'] : [])];
  return ['sessions', 'search', '-n', String(o.limit), '--', o.query ?? ''];
}

export interface SessionEntry {
  id: string;
  /** The session's line and the indented lines after it, as grok printed them. */
  lines: string[];
}

export interface SessionsRead {
  ok: true;
  count: number;
  sessions: SessionEntry[];
  /** grok's `warning:` lines on stderr — a cloud query that failed, say. The local sessions still came back. */
  warnings: string[];
}

// A line that starts with a session id, the id not being the head of a longer token.
const SESSION_LINE_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![0-9a-z-])/i;
const CONTINUATION_RE = /^[ \t]+\S/;

export function parseSessions(stdout: string, stderr: string): SessionsRead {
  const sessions: SessionEntry[] = [];
  let current: SessionEntry | undefined;
  for (const line of stdout.split(/\r?\n/)) {
    const m = SESSION_LINE_RE.exec(line);
    if (m) {
      current = { id: m[1], lines: [line] };
      sessions.push(current);
    } else if (current && CONTINUATION_RE.test(line)) {
      current.lines.push(line);
    } else {
      current = undefined;
    }
  }
  const warnings = stderr.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^warning:/i.test(l));
  return { ok: true, count: sessions.length, sessions, warnings };
}

// ---------------------------------------------------------------- running

/** grok's own words on a failed run: the text after the first `Error:`/`error:` line's prefix. */
export function grokErrorMessage(stderr: string): string | undefined {
  for (const line of stderr.split(/\r?\n/)) {
    const m = /^(?:Error|error):[ \t]*(\S.*)$/.exec(line.trim());
    if (m) return m[1].trim();
  }
  return undefined;
}

async function runRead<T>(
  run: RunGrokCli,
  mode: AuthMode,
  args: string[],
  opts: { cwd?: string; timeoutMs?: number },
  what: string,
  parse: (stdout: string, stderr: string) => T | ReadFailure,
): Promise<T | ReadFailure> {
  let out: { stdout: string; stderr: string; cutShort: boolean } | undefined;
  const result = await run(mode, args, {
    ...(opts.cwd === undefined ? {} : { cwd: opts.cwd }),
    ...(opts.timeoutMs === undefined ? {} : { timeoutMs: opts.timeoutMs }),
    onOutput: (stdout, stderr, cutShort) => { out = { stdout, stderr, cutShort }; },
  });
  if (result.status !== 'ok') {
    // runGrokCli's own message — a refusal, a failed start, a sign-in it stopped, a timeout — says it best.
    if (result.message) return { ok: false, message: result.message };
    const grokSays = grokErrorMessage(out?.stderr ?? result.stderrTail ?? '');
    return {
      ok: false,
      message: `${what}가 실패했습니다(exit ${result.exitCode ?? '없음'})${grokSays ? ` — grok: ${grokSays}` : '.'}`,
      ...(result.stderrTail ? { stderrTail: result.stderrTail } : {}),
    };
  }
  if (!out) return { ok: false, message: `${what}의 출력을 읽지 못했습니다.` };
  if (out.cutShort) {
    return { ok: false, message: `${what}의 출력이 끝까지 오지 않았습니다 — 상한에 걸렸거나, grok이 끝난 뒤에도 무엇인가가 출력을 쥐고 있었습니다.` };
  }
  return parse(out.stdout, out.stderr);
}

export function readSessionUsage(
  run: RunGrokCli,
  mode: AuthMode,
  input: { sessionId: string; turn?: number; cwd?: string; timeoutMs?: number },
): Promise<SessionUsage | ReadFailure> {
  if (!isSessionId(input.sessionId)) return Promise.resolve(fail('session_id는 세션 UUID여야 합니다(위임 결과의 sessionId).'));
  if (input.turn !== undefined && !(Number.isInteger(input.turn) && input.turn >= 1)) {
    return Promise.resolve(fail('turn은 1 이상의 정수입니다.'));
  }
  return runRead(run, mode, sessionUsageArgs(input.sessionId, input.turn), input, 'grok usage',
    (stdout) => parseSessionUsage(stdout, input.turn));
}

export function readGrokDu(run: RunGrokCli, mode: AuthMode, input: { cwd?: string; timeoutMs?: number }): Promise<DuResult | ReadFailure> {
  return runRead(run, mode, duArgs(), input, 'grok du', (stdout) => parseDu(stdout));
}

export function previewGrokGc(
  run: RunGrokCli,
  mode: AuthMode,
  input: { cwd?: string; maxAgeDays?: number; timeoutMs?: number },
): Promise<GcPreview | ReadFailure> {
  return runRead(run, mode, gcPreviewArgs(input.maxAgeDays ?? 7), input, 'grok worktree gc --dry-run',
    (stdout) => parseGcReport(stdout));
}

export async function readGrokSessions(
  run: RunGrokCli,
  mode: AuthMode,
  input: { action: SessionsAction; query?: string; limit?: number; all?: boolean; cwd?: string; timeoutMs?: number },
): Promise<(SessionsRead & { action: SessionsAction; scope: 'folder' | 'all' }) | ReadFailure> {
  const problem = sessionsInputProblem(input.action, input);
  if (problem) return fail(problem);
  const args = sessionsArgs(input.action, { limit: input.limit ?? SESSIONS_LIMIT_DEFAULT, all: input.all, query: input.query });
  const scope = input.action === 'list' && input.all === true ? 'all' : 'folder';
  const r = await runRead(run, mode, args, input, `grok sessions ${input.action}`, (stdout, stderr) => parseSessions(stdout, stderr));
  return r.ok ? { ...r, action: input.action, scope } : r;
}
