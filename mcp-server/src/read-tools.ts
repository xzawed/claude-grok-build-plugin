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
import { PRUNE_DEFAULT_MAX_AGE_DAYS } from './worktree.js';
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
/** Lines of no measured kind a read shows, at most; past it the read also gives their count. */
const SHOWN_MAX = 20;
const fail = (message: string, output?: string): ReadFailure =>
  ({ ok: false, message, ...(output ? { outputTail: output.slice(-OUTPUT_TAIL) } : {}) });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
// A scalar grok may print: undefined when absent or null (no value given), 'unreadable' when present as another type. A
// key grok printed in a shape this cannot read fails the read; one it did not print is left out (pre-merge re-check).
const optNum = (v: unknown): number | 'unreadable' | undefined => (v === undefined || v === null ? undefined : num(v) ?? 'unreadable');
const optStr = (v: unknown): string | 'unreadable' | undefined => (v === undefined || v === null ? undefined : str(v) ?? 'unreadable');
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
  /** Per-model counts. Absent when grok printed no modelUsage for this scope — never an empty stand-in. */
  byModel?: Record<string, TokenCounts>;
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
    const v = optNum(o[k]);
    if (v === 'unreadable') return undefined;
    if (v !== undefined) optional[k] = v;
  }
  return { inputTokens, outputTokens, totalTokens, modelCalls, ...optional };
}

// The per-model counts: undefined when grok printed no modelUsage, 'unreadable' when it printed one this cannot read. An
// empty object would say "no model ran" (the rule of the other reads, pre-merge review).
function byModel(o: unknown): Record<string, TokenCounts> | undefined | 'unreadable' {
  if (o === undefined) return undefined;
  if (!isObj(o)) return 'unreadable';
  const out: Record<string, TokenCounts> = {};
  for (const [model, v] of Object.entries(o)) {
    const c = tokenCounts(v);
    if (!c) return 'unreadable';
    out[model] = c;
  }
  return out;
}

const USAGE_SHAPE = 'grok usage의 출력이 1.0.92에서 잰 JSON 모양이 아닙니다.';

export function parseSessionUsage(stdout: string, turn?: number): SessionUsage | ReadFailure {
  const j = parseJson(stdout);
  if (!isObj(j) || typeof j.sessionId !== 'string') return fail(USAGE_SHAPE, stdout);
  let scope: unknown = j.session;
  if (turn !== undefined) {
    scope = (Array.isArray(j.turns) ? j.turns : []).find((t) => isObj(t) && t.turnNumber === turn);
    if (scope === undefined) return fail(`grok usage의 출력에 턴 ${turn}이 없습니다.`, stdout);
  }
  const counts = tokenCounts(scope);
  if (!counts) return fail('grok usage의 출력에 토큰 수가 1.0.92에서 잰 모양으로 들어 있지 않습니다.', stdout);
  const models = byModel(isObj(scope) ? scope.modelUsage : undefined);
  if (models === 'unreadable') return fail('grok usage의 출력에 모델별 토큰 수가 1.0.92에서 잰 모양으로 들어 있지 않습니다.', stdout);
  const updatedAt = optStr(j.updatedAt);
  const model = isObj(scope) ? optStr(scope.primaryModelId) : undefined;
  if (updatedAt === 'unreadable' || model === 'unreadable') return fail(USAGE_SHAPE, stdout);
  return {
    ok: true,
    sessionId: j.sessionId,
    ...(updatedAt === undefined ? {} : { updatedAt }),
    ...(turn === undefined ? {} : { turn }),
    ...(model === undefined ? {} : { model }),
    ...counts,
    ...(models === undefined ? {} : { byModel: models }),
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
  /** grok's top-level folders. Absent when grok's output has no top_level_dirs key. */
  topLevelDirs?: { name: string; bytes: number }[];
  rootFilesBytes?: number;
  /** grok's own worktrees, as grok reported them. Absent when grok's output has no worktrees key. */
  worktrees?: unknown[];
  registry?: string;
}

const DU_SHAPE = 'grok du --json의 출력이 1.0.92에서 잰 JSON 모양이 아닙니다.';

export function parseDu(stdout: string): DuResult | ReadFailure {
  const j = parseJson(stdout);
  const totalBytes = isObj(j) ? num(j.total_bytes) : undefined;
  if (!isObj(j) || totalBytes === undefined) return fail(DU_SHAPE, stdout);
  // A shape it cannot read is a failure, never an empty list (pre-merge review): renamed entry keys, a non-array or null
  // would otherwise read as "nothing there". A key grok did not print at all is left out, not shown as empty.
  const dirs = j.top_level_dirs;
  if (dirs !== undefined && !(Array.isArray(dirs) && dirs.every((d) => isObj(d) && typeof d.name === 'string' && num(d.bytes) !== undefined))) {
    return fail(DU_SHAPE, stdout);
  }
  if (j.worktrees !== undefined && !Array.isArray(j.worktrees)) return fail(DU_SHAPE, stdout);
  const topLevelDirs = Array.isArray(dirs) ? dirs.map((d: Record<string, unknown>) => ({ name: d.name as string, bytes: d.bytes as number })) : undefined;
  const schemaVersion = optNum(j.schema_version);
  const grokHome = optStr(j.grok_home);
  const rootFilesBytes = optNum(j.root_files_bytes);
  const registry = optStr(j.registry);
  if (schemaVersion === 'unreadable' || grokHome === 'unreadable' || rootFilesBytes === 'unreadable' || registry === 'unreadable') {
    return fail(DU_SHAPE, stdout);
  }
  return {
    ok: true,
    ...(schemaVersion === undefined ? {} : { schemaVersion }),
    ...(grokHome === undefined ? {} : { grokHome }),
    totalBytes,
    ...(topLevelDirs === undefined ? {} : { topLevelDirs }),
    ...(rootFilesBytes === undefined ? {} : { rootFilesBytes }),
    ...(Array.isArray(j.worktrees) ? { worktrees: j.worktrees } : {}),
    ...(registry === undefined ? {} : { registry }),
  };
}

// Colour codes (CSI sequences): grok reads CLICOLOR_FORCE and FORCE_COLOR, and buildGrokEnv passes the caller's env through
// (pre-merge review). Each part is bounded by its own character class, so stripping is linear.
const ANSI_CSI_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]{0,32}[ -/]{0,8}[@-~]`, 'g');
const stripAnsi = (s: string) => s.replace(ANSI_CSI_RE, '');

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
  /** grok's report said "Dry run: no changes made." — a report without that line is a failure, never a preview. */
  dryRun: true;
  deadRecords: number;
  expiredWorktrees: number;
  skippedGuarded: number;
  /** Lines of no measured kind in the report — shown, not dropped (at most 20): the three counts may not be all of it. */
  unparsedLines?: string[];
  /** Set when unparsedLines was cut: how many such lines there were. */
  unparsedLineCount?: number;
  /** The report as grok printed it. */
  report: string;
}

// The lines of grok 1.0.92's report (contract §18), compared trimmed: the dry-run line, and three counts under
// "GC report:", each after its label.
const GC_DRY_RUN_LINE = 'Dry run: no changes made.';
const GC_REPORT_HEADING = 'GC report:';
const GC_LABELS = {
  deadRecords: 'Dead records removed:',
  expiredWorktrees: 'Expired worktrees removed:',
  skippedGuarded: 'Skipped (guarded):',
} as const;
const GC_COUNT_RE = /^[ \t]*(\d{1,12})$/;

export function parseGcReport(stdout: string): GcPreview | ReadFailure {
  const lines = stripAnsi(stdout).split(/\r?\n/).map((l) => l.trim());
  const shape = 'grok worktree gc --dry-run의 보고가 1.0.92에서 잰 모양이 아닙니다.';
  // The counts are shown only as a preview grok itself called a dry run (pre-merge review): without that line, they are
  // not presented at all.
  if (!lines.includes(GC_DRY_RUN_LINE)) return fail(shape, stdout);
  // All three, each on exactly one line and a plain number, as 1.0.92 printed them. A count it cannot read, a missing or
  // renamed one, or a second report would otherwise drop a number or show the wrong one (pre-merge re-check).
  const counts = {} as Record<keyof typeof GC_LABELS, number>;
  for (const [k, label] of Object.entries(GC_LABELS) as [keyof typeof GC_LABELS, string][]) {
    const found = lines.filter((l) => l.startsWith(label));
    const m = found.length === 1 ? GC_COUNT_RE.exec(found[0].slice(label.length)) : null;
    if (!m) return fail(shape, stdout);
    counts[k] = Number(m[1]);
  }
  // Any other line rides along, so the three counts are not taken for the whole report (pre-merge re-check 2).
  const extra = lines.filter((l) => l !== '' && l !== GC_DRY_RUN_LINE && l !== GC_REPORT_HEADING
    && !Object.values(GC_LABELS).some((label) => l.startsWith(label)));
  return {
    ok: true, dryRun: true, ...counts,
    ...(extra.length === 0 ? {} : { unparsedLines: extra.slice(0, SHOWN_MAX) }),
    ...(extra.length > SHOWN_MAX ? { unparsedLineCount: extra.length } : {}),
    report: stdout,
  };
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
  /** grok's other stderr lines — shown, not dropped (at most 20). Beside an empty list they fail the read instead. */
  otherStderr?: string[];
  /** Set when otherStderr was cut: how many such lines there were. */
  otherStderrCount?: number;
  /** search: grok's own "Total: N". Whether it counts the shown entries or every match was not measured. */
  total?: number;
  /** Lines grok printed that are none of the measured kinds — shown, not dropped (at most 20). */
  unparsedLines?: string[];
  /** Set when unparsedLines was cut: how many such lines there were. */
  unparsedLineCount?: number;
}

// A line that starts with a session id, the id not being the head of a longer token.
const SESSION_LINE_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![0-9a-z-])/i;
const CONTINUATION_RE = /^[ \t]+\S/;
// What grok 1.0.92 printed besides the session lines (contract §18), by action, each matched as printed (trimmed):
// - list: "No sessions found." alone when there was nothing, and above rows a group label "(no label)" and the header
//   (its columns compared with the padding collapsed — the widths follow the content);
// - search: one "Total: N" after the entries — "Total: 0" alone when nothing matched.
const EMPTY_LINE = 'No sessions found.';
const NO_LABEL = '(no label)';
const LIST_HEADER = 'SESSION ID CREATED UPDATED SOURCE SUMMARY';
const isListHeader = (t: string) => t.split(/[ \t]+/).join(' ') === LIST_HEADER;
const TOTAL_RE = /^Total: (0|[1-9]\d{0,8})$/;

/**
 * Each session line by its id. A table it cannot read is a failure, never an empty list (pre-merge review, MAJOR): with
 * no entry read, only the action's measured empty output passes — list "No sessions found.", search "Total: 0" — and a
 * stderr line of no measured kind beside it fails too. Beside entries, every line of no measured kind rides along
 * (unparsedLines, otherStderr) instead of vanishing.
 */
export function parseSessions(stdout: string, stderr: string, action: SessionsAction): SessionsRead | ReadFailure {
  const sessions: SessionEntry[] = [];
  const unparsed: string[] = [];
  let total: number | undefined;
  let tableLines = 0;
  let emptyLines = 0;
  let current: SessionEntry | undefined;
  for (const line of stripAnsi(stdout).split(/\r?\n/)) {
    const m = SESSION_LINE_RE.exec(line);
    if (m) {
      current = { id: m[1], lines: [line] };
      sessions.push(current);
      continue;
    }
    if (current && CONTINUATION_RE.test(line)) {
      current.lines.push(line);
      continue;
    }
    current = undefined;
    const t = line.trim();
    if (t === '') continue;
    if (action === 'list' && (t === NO_LABEL || isListHeader(t))) { tableLines += 1; continue; }
    // The empty-list line is the answer when nothing else came; beside rows it contradicts them, so it rides along.
    if (action === 'list' && t === EMPTY_LINE) emptyLines += 1;
    const tm = action === 'search' && total === undefined ? TOTAL_RE.exec(t) : null;
    if (tm) { total = Number(tm[1]); continue; }
    unparsed.push(t);
  }
  const errLines = stripAnsi(stderr).split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '');
  const warnings = errLines.filter((l) => /^warning:/i.test(l));
  const otherStderr = errLines.filter((l) => !/^warning:/i.test(l));
  if (sessions.length === 0) {
    const measuredEmpty = tableLines === 0 && (action === 'list'
      ? emptyLines > 0 && unparsed.length === emptyLines
      : total === 0 && unparsed.length === 0);
    if (!measuredEmpty) return fail('grok sessions의 출력을 1.0.92에서 잰 모양으로 읽지 못했습니다.', stdout);
    // A stderr line of no measured kind makes "no sessions" a guess (pre-merge re-check): an error beside the empty list.
    if (otherStderr.length > 0) {
      return fail('grok sessions가 빈 목록과 함께 stderr에 1.0.92에서 잰 적 없는 줄을 남겨, 빈 목록으로 보지 않습니다.', stdout);
    }
    return { ok: true, count: 0, sessions, warnings, ...(total === undefined ? {} : { total }) };
  }
  return {
    ok: true,
    count: sessions.length,
    sessions,
    warnings,
    ...(otherStderr.length === 0 ? {} : { otherStderr: otherStderr.slice(0, SHOWN_MAX) }),
    ...(otherStderr.length > SHOWN_MAX ? { otherStderrCount: otherStderr.length } : {}),
    ...(total === undefined ? {} : { total }),
    ...(unparsed.length === 0 ? {} : { unparsedLines: unparsed.slice(0, SHOWN_MAX) }),
    ...(unparsed.length > SHOWN_MAX ? { unparsedLineCount: unparsed.length } : {}),
  };
}

// ---------------------------------------------------------------- running

/** grok's own words on a failed run: the text after the first `Error:`/`error:` line's prefix (clap writes `error:`). */
export function grokErrorMessage(stderr: string): string | undefined {
  for (const line of stripAnsi(stderr).split(/\r?\n/)) {
    const m = /^(?:Error|error):[ \t]*(\S.*)$/.exec(line.trim());
    if (m) return m[1].trim();
  }
  return undefined;
}

async function runRead<T extends { ok: true }>(
  run: RunGrokCli,
  mode: AuthMode,
  args: string[],
  opts: { cwd?: string; timeoutMs?: number },
  what: string,
  parse: (stdout: string, stderr: string, result: GrokCliResult) => T | ReadFailure,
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
      message: `${what} 실행이 실패했습니다(exit ${result.exitCode ?? '없음'})${grokSays ? ` — grok: ${grokSays}` : '.'}`,
      ...(result.stderrTail ? { stderrTail: result.stderrTail } : {}),
    };
  }
  if (!out) return { ok: false, message: `${what}의 출력을 읽지 못했습니다.` };
  if (out.cutShort) {
    return { ok: false, message: `${what}의 출력이 끝까지 오지 않았습니다 — 상한에 걸렸거나, grok이 끝난 뒤에도 무엇인가가 출력을 쥐고 있었습니다.` };
  }
  const parsed = parse(out.stdout, out.stderr, result);
  // A read that fails on grok's output keeps grok's stderr: a warning there may be why (pre-merge re-check).
  if (isFailure(parsed) && parsed.stderrTail === undefined && result.stderrTail) return { ...parsed, stderrTail: result.stderrTail };
  return parsed;
}

const isFailure = (r: { ok: boolean }): r is ReadFailure => r.ok === false;

export function readSessionUsage(
  run: RunGrokCli,
  mode: AuthMode,
  input: { sessionId: string; turn?: number; cwd?: string; timeoutMs?: number },
): Promise<SessionUsage | ReadFailure> {
  if (!isSessionId(input.sessionId)) return Promise.resolve(fail('session_id는 세션 UUID여야 합니다(위임 결과의 sessionId).'));
  // Safe integers only: past them String() prints an exponent ("1e+21"), not a turn number. The tool's schema (zod 4's
  // .int()) refuses those already; this is the read's own check beside it (Grok falsification of bundle 5, row 7).
  if (input.turn !== undefined && !(Number.isSafeInteger(input.turn) && input.turn >= 1)) {
    return Promise.resolve(fail('turn은 1 이상의 정수입니다.'));
  }
  return runRead(run, mode, sessionUsageArgs(input.sessionId, input.turn), input, 'grok usage',
    (stdout) => parseSessionUsage(stdout, input.turn));
}

export function readGrokDu(run: RunGrokCli, mode: AuthMode, input: { cwd?: string; timeoutMs?: number }): Promise<DuResult | ReadFailure> {
  return runRead(run, mode, duArgs(), input, 'grok du', (stdout) => parseDu(stdout));
}

/**
 * The longest age the gc preview takes, in days (100 years). The tool's max_age_days is any positive number — zod takes
 * 1e19 and 1e300 (measured with 4.6.7) — and 24 × 1e300 hours would reach grok as "2.4e+301h". Bounded, the hours stay a
 * decimal integer: 36500 days is 876000h.
 */
export const GC_MAX_AGE_DAYS = 36500;

export function previewGrokGc(
  run: RunGrokCli,
  mode: AuthMode,
  input: { cwd?: string; maxAgeDays?: number; timeoutMs?: number },
): Promise<GcPreview | ReadFailure> {
  const days = input.maxAgeDays ?? PRUNE_DEFAULT_MAX_AGE_DAYS;
  if (!(Number.isFinite(days) && days > 0 && days <= GC_MAX_AGE_DAYS)) {
    return Promise.resolve(fail(`grok_gc_preview의 max_age_days는 0보다 크고 ${GC_MAX_AGE_DAYS}일까지입니다.`));
  }
  return runRead(run, mode, gcPreviewArgs(days), input, 'grok worktree gc --dry-run', (stdout) => parseGcReport(stdout));
}

export async function readGrokSessions(
  run: RunGrokCli,
  mode: AuthMode,
  input: { action: SessionsAction; query?: string; limit?: number; all?: boolean; cwd?: string; timeoutMs?: number },
): Promise<(SessionsRead & { action: SessionsAction; scope: 'folder' | 'all'; cwd: string }) | ReadFailure> {
  const problem = sessionsInputProblem(input.action, input);
  if (problem) return fail(problem);
  const args = sessionsArgs(input.action, { limit: input.limit ?? SESSIONS_LIMIT_DEFAULT, all: input.all, query: input.query });
  const scope = input.action === 'list' && input.all === true ? 'all' : 'folder';
  // `cwd` is the folder runGrokCli resolved and grok ran in — the folder the list covers (pre-merge review: with cwd
  // omitted the caller could not tell which folder it was).
  return runRead(run, mode, args, input, `grok sessions ${input.action}`, (stdout, stderr, result) => {
    const r = parseSessions(stdout, stderr, input.action);
    return r.ok ? { ...r, action: input.action, scope, cwd: result.cwd } : r;
  });
}
