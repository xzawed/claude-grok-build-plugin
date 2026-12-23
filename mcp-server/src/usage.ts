import { readFileSync } from 'node:fs';
import type { HistoryEntry } from './history.js';
import { defaultHistoryPath } from './history.js';

export interface RecentEntry {
  ts: string;
  status: string;
  mode: string;
  billing: string;
  cwd: string;
  promptPreview: string;
  /** Present when the run returned a grok sessionId (use with resume). */
  sessionId?: string;
  /** 'grok_cli' for passthrough turns (A2); absent for delegate/plan/verify. */
  via?: string;
}

/** Most recent history row that still has a grok sessionId (for --resume). */
export interface LastSessionHint {
  sessionId: string;
  ts: string;
  cwd: string;
  status: string;
  promptPreview: string;
}

export interface UsageInsights {
  /** completed / total * 100, null if total === 0 */
  successRatePct: number | null;
  /** subscription billing count / total * 100, null if total === 0 */
  subscriptionBillingPct: number | null;
  /** One-line human summary for Claude/user (Korean). */
  headline: string;
  /** Short actionable tips (0–3). */
  tips: string[];
}

export interface UsageSummary {
  total: number;
  /** A111: the history file is there and could not be read, so every count here is zero for want of an answer. */
  unreadable?: HistoryUnreadable;
  byMode: { subscription: number; api: number; unknown: number };
  byBilling: { subscription: number; metered_api: number; unknown: number };
  byStatus: { completed: number; auth_error: number; timeout: number; grok_error: number; cancelled: number; unknown: number };
  counts: { plan: number; check: number; worktree: number };
  totalFilesChanged: number;
  firstTs?: string;
  lastTs?: string;
  recent: RecentEntry[];
  insights: UsageInsights;
  /** Newest entry with sessionId in the filtered set (cwd filter applies). */
  lastSession?: LastSessionHint;
}

/**
 * Pure: scan history newest-first for a row that has sessionId.
 * Prefer completed runs when choosing among the same recency? No — newest with any
 * sessionId wins (partial runs may still be resumable on grok's side).
 */
/**
 * One directory is one directory, however it was spelled when the row was written.
 *
 * MEASURED 2026-09-05 on a real 1779-row history: exact string equality hid 386 rows (21.7%).
 * A single project had four spellings (`f:\…\Mathless`, `F:\…`, `f:/…`, `F:/…`) because different
 * sessions pass the cwd differently, so `/grok:status` in that project reported 205 delegations or
 * 37 or 28 depending on which spelling the caller happened to use — and a 72.7% success rate next
 * to a 36.7% one for the same work.
 *
 * Separator and trailing slash never carry meaning. Case does on POSIX, so `/srv/A` and `/srv/a`
 * must stay two directories.
 *
 * Case folding keys off the SHAPE of the path, not the host: a drive letter or a backslash means
 * the row was written on Windows, where case is not identity. Keying off the host instead was
 * wrong in a way CI caught — the same history file read on Linux (CI, WSL, a synced home) split
 * back into separate projects, so the dashboard's answer depended on where you opened it.
 */
export function normalizeCwd(cwd: string, platform: string = process.platform): string {
  // Quadratic backtracking measured 2026-09-25 (A43): `/\/+$/` retries every slash in a run that
  // is not a suffix. The lookbehind accepts only the start of a real trailing run.
  const unified = cwd.split('\\').join('/').replace(/(?<!\/)\/+$/, '');
  const windowsShaped = /^[a-z]:/i.test(unified) || cwd.includes('\\');
  return windowsShaped || platform === 'win32' ? unified.toLowerCase() : unified;
}

// A40 (MEASURED 2026-09-25): a history row is untyped JSON. A non-string `cwd` (null was the one
// that shipped) made normalizeCwd throw and took both dashboards down whenever the caller passed a
// cwd. Not a directory match — the row stays in the unscoped total, which counts every parsed row.
const sameCwd = (a: unknown, b: string): boolean =>
  typeof a === 'string' && normalizeCwd(a) === normalizeCwd(b);

export function latestResumableSession(
  entries: HistoryEntry[],
  opts: { cwd?: string } = {},
): LastSessionHint | undefined {
  const filtered = opts.cwd ? entries.filter((e) => sameCwd(e.cwd, opts.cwd!)) : entries;
  for (let i = filtered.length - 1; i >= 0; i--) {
    const e = filtered[i];
    if (typeof e.sessionId === 'string' && e.sessionId.length > 0) {
      return {
        sessionId: e.sessionId,
        ts: e.ts,
        cwd: e.cwd,
        status: e.status,
        promptPreview: e.promptPreview,
      };
    }
  }
  return undefined;
}

/** Pure: build persuasion-oriented insights from already-aggregated counts. */
export function buildUsageInsights(s: Omit<UsageSummary, 'insights' | 'recent' | 'firstTs' | 'lastTs'> & {
  firstTs?: string;
  lastTs?: string;
  /** The cwd these counts were filtered to, when they were. Absent means "the whole file". */
  scopedToCwd?: string;
  /**
   * Rows in the WHOLE file, before `scopedToCwd` filtered them. Absent when the caller did not
   * say — and then this function must not claim anything about other paths, because the tally it
   * was handed is the filtered one and contains no evidence either way.
   */
  totalUnscoped?: number;
  unreadable?: HistoryUnreadable;
}): UsageInsights {
  if (s.unreadable) {
    return {
      successRatePct: null,
      subscriptionBillingPct: null,
      headline: `위임 이력 파일을 읽지 못했습니다(${s.unreadable.code}): ${s.unreadable.path} — 이력이 없다는 뜻이 아닙니다.`,
      tips: ['그 경로가 읽을 수 있는 일반 파일인지(권한·잠금·크기) 확인하세요. 위임 자체는 이력 없이도 동작합니다.'],
    };
  }
  if (s.total <= 0) {
    // A17 (docs/10, MEASURED 2026-09-06): with 1858 rows on disk, a cwd-scoped call that
    // matched none of them still said "아직 위임 이력이 없습니다" and pointed at `/grok:setup`.
    // That reads as data loss and sends the user to re-run setup on a working install. Zero
    // under a filter and zero overall are different facts, so they now read differently.
    return s.scopedToCwd !== undefined
      ? {
        successRatePct: null,
        subscriptionBillingPct: null,
        // FOUND BY GROK (2026-09-22): the A17 fix separated "zero here" from "zero everywhere",
        // then asserted the second half regardless — a first-ever user was told their other
        // history was intact when none existed anywhere. Say only what the caller supplied.
        headline: s.totalUnscoped === undefined
          ? `이 디렉터리(${s.scopedToCwd}) 기준 위임 이력이 없습니다.`
          : s.totalUnscoped > 0
            ? `이 디렉터리(${s.scopedToCwd}) 기준 위임 이력이 없습니다 — 다른 경로에 ${s.totalUnscoped}건이 있습니다.`
            : `위임 이력이 없습니다 (이 디렉터리뿐 아니라 전체가 비어 있습니다).`,
        tips: [
          'cwd 없이 `/grok:usage`를 호출하면 전체 이력을 봅니다.',
          '경로는 정확히 일치해야 합니다 — 위임할 때 넘긴 절대 경로와 같은지 확인하세요.',
        ],
      }
      : {
        successRatePct: null,
        subscriptionBillingPct: null,
        headline: '아직 위임 이력이 없습니다. `/grok:setup` 후 샘플 위임으로 첫 성공을 만들어 보세요.',
        tips: [
          '저리스크 작업(테스트 백필·보일러플레이트)에 `/grok:tests` 또는 `/grok:boilerplate`를 써 보세요.',
          '구독 모드면 응답 `billing: "subscription"`을 확인하세요.',
        ],
      };
  }
  const completed = s.byStatus.completed;
  // A106: a run its caller withdrew neither succeeded nor failed, so it is outside the rate.
  const judged = s.total - s.byStatus.cancelled;
  const successRatePct = judged > 0 ? Math.round((completed / judged) * 1000) / 10 : null;
  const subscriptionBillingPct = Math.round((s.byBilling.subscription / s.total) * 1000) / 10;
  const tips: string[] = [];
  // `=== s.total`, not `subscription === 0`: the latter left `byBilling.unknown` rows out of the
  // reckoning and still said "모든" (FOUND BY GROK, 2026-09-22). Unclassified rows are reachable —
  // readHistory accepts any plain object and accumulate has an `unknown` bucket for exactly that.
  if (s.byBilling.metered_api > 0 && s.byBilling.metered_api === s.total) {
    tips.push('모든 위임이 종량제(metered_api)입니다. 구독을 쓰려면 서버의 `GROK_BUILD_AUTH_MODE`가 api가 아닌지 확인하세요 — 이 태그는 그 설정만 따릅니다.');
  } else if (s.byBilling.metered_api > 0) {
    tips.push(`종량제 위임 ${s.byBilling.metered_api}건이 있습니다. 가능하면 구독 모드로 통일해 과금을 단순화하세요.`);
  }
  if (successRatePct !== null && successRatePct < 70) {
    tips.push('성공률이 낮습니다. 범위를 줄이거나 `/grok:plan` 후 위임, 위험 작업은 worktree:true를 권장합니다.');
  }
  if (s.counts.worktree === 0 && s.total >= 3) {
    tips.push('아직 worktree 격리를 쓰지 않았습니다. 큰 변경은 worktree로 버리기 쉽게 맡기세요.');
  }
  // The fallback praise never read the subscription count, so two unclassified rows reached it
  // with zero subscription runs on record (FOUND BY GROK, 2026-09-22). Praise the thing the tally
  // actually shows; otherwise say what is true, which is that nothing here is classified.
  if (tips.length === 0 && s.byBilling.subscription === 0) {
    tips.push(
      `위임 ${s.total}건의 과금 구분을 읽을 수 없습니다 — 이력 파일의 행이 손상됐거나 손으로 편집됐을 수 있습니다.`,
    );
  }
  if (tips.length === 0) {
    tips.push(
      '구독 워커를 잘 쓰고 있습니다. 이어서 작업할 때 recent.sessionId로 `resume`하면 멀티턴 맥락을 이어갈 수 있습니다.',
    );
  }
  const headline =
    `위임 ${s.total}건 · ${successRatePct === null ? '모두 취소됨' : `성공률 ${successRatePct}%`}${judged > 0 && s.byStatus.cancelled > 0 ? ` (취소 ${s.byStatus.cancelled}건 제외)` : ''} · 구독 과금 ${subscriptionBillingPct}%` +
    (s.byBilling.metered_api > 0 ? ` · 종량제 ${s.byBilling.metered_api}건` : '');
  return {
    successRatePct,
    subscriptionBillingPct,
    headline,
    tips: tips.slice(0, 3),
  };
}

type UsageAccumulator = Pick<
  UsageSummary,
  'byMode' | 'byBilling' | 'byStatus' | 'counts' | 'totalFilesChanged'
>;

// Counts one entry into the running summary. A malformed-but-parseable entry (unexpected
// mode/status) is counted as `unknown` rather than thrown or dropped.
//
// A27 (docs/10, MEASURED 2026-09-12): dropping it was the bug. `total` is every parsed row,
// so a silently-skipped row made the breakdowns stop summing to `total` — and since
// successRatePct and subscriptionBillingPct both divide by `total`, that understated both
// whenever completed > 0. Counting it keeps the original "never throw" intent and makes the
// foreign row visible instead of letting it move a headline number. Reachable via version
// skew: history.jsonl is append-only and outlives any installed build.
function accumulate(summary: UsageAccumulator, e: HistoryEntry): void {
  if (e.mode === 'subscription' || e.mode === 'api') summary.byMode[e.mode] += 1;
  else summary.byMode.unknown += 1;
  if (e.billing === 'subscription' || e.billing === 'metered_api') summary.byBilling[e.billing] += 1;
  else summary.byBilling.unknown += 1;
  if (e.status === 'completed' || e.status === 'auth_error' || e.status === 'timeout' || e.status === 'grok_error'
    || e.status === 'cancelled') {
    summary.byStatus[e.status] += 1;
  } else {
    summary.byStatus.unknown += 1;
  }
  if (e.plan) summary.counts.plan += 1;
  if (e.check) summary.counts.check += 1;
  if (e.worktreePath) summary.counts.worktree += 1;
  // Coerce to a finite number: a corrupted/hand-edited entry with a string filesCount would
  // otherwise trigger string concatenation and corrupt the running total (`??` only guards null).
  summary.totalFilesChanged += typeof e.filesCount === 'number' && Number.isFinite(e.filesCount) ? e.filesCount : 0;
}

// Pure aggregation of delegation history. `cwd` filters to one project; `limit` bounds
// the `recent` list. Never throws.
export function summarizeHistory(
  history: HistoryEntry[] | HistoryRead,
  opts: { cwd?: string; limit?: number } = {},
): UsageSummary {
  const { entries, unreadable }: HistoryRead = Array.isArray(history) ? { entries: history } : history;
  const filtered = opts.cwd ? entries.filter((e) => sameCwd(e.cwd, opts.cwd!)) : entries;
  const limit = opts.limit ?? 10;

  const base = {
    total: filtered.length,
    byMode: { subscription: 0, api: 0, unknown: 0 },
    byBilling: { subscription: 0, metered_api: 0, unknown: 0 },
    byStatus: { completed: 0, auth_error: 0, timeout: 0, grok_error: 0, cancelled: 0, unknown: 0 },
    counts: { plan: 0, check: 0, worktree: 0 },
    totalFilesChanged: 0,
  };

  let firstTs: string | undefined;
  let lastTs: string | undefined;
  for (const e of filtered) {
    accumulate(base, e);
    // ISO timestamps compare correctly with < / >. A string only: `<` converts an object, and a row
    // holding `{"toString":0}` has no conversion — it threw and took both dashboards down (pre-merge review).
    if (typeof e.ts === 'string' && e.ts) {
      if (firstTs === undefined || e.ts < firstTs) firstTs = e.ts;
      if (lastTs === undefined || e.ts > lastTs) lastTs = e.ts;
    }
  }

  // limit <= 0 ⇒ no recent (guard against slice(-0) returning the whole array).
  const recent = (limit > 0 ? filtered.slice(-limit) : []).reverse().map((e): RecentEntry => {
    const row: RecentEntry = {
      ts: e.ts, status: e.status, mode: e.mode, billing: e.billing, cwd: e.cwd, promptPreview: e.promptPreview,
    };
    if (e.sessionId) row.sessionId = e.sessionId;
    if (e.via) row.via = e.via;
    return row;
  });

  const summary: UsageSummary = {
    ...base,
    recent,
    insights: buildUsageInsights({ ...base, firstTs, lastTs, scopedToCwd: opts.cwd, totalUnscoped: entries.length, unreadable }),
  };
  if (unreadable) summary.unreadable = unreadable;
  if (firstTs !== undefined) { summary.firstTs = firstTs; summary.lastTs = lastTs; }
  const lastSession = latestResumableSession(filtered);
  if (lastSession) summary.lastSession = lastSession;

  return summary;
}

/** Why the history could not be read: the file, and the error's own code. */
export interface HistoryUnreadable { path: string; code: string }
export interface HistoryRead { entries: HistoryEntry[]; unreadable?: HistoryUnreadable }

// Reads the JSONL history log, tolerantly: a missing file is an empty history, malformed lines are skipped. Never throws.
// A111 (docs/10, MEASURED 2026-12-23): every other failure (no permission, a folder there, too large for a string) used to be
// an empty history too, and both dashboards told a user with a full log "아직 위임 이력이 없습니다" and to run setup.
export function readHistory(path: string = defaultHistoryPath()): HistoryRead {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? 'unknown';
    return code === 'ENOENT' ? { entries: [] } : { entries: [], unreadable: { path, code } };
  }
  const entries: HistoryEntry[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const v: unknown = JSON.parse(line);
      // Only accept plain objects; a valid-JSON null/scalar/array line is treated as
      // malformed and skipped, so the summary pipeline never dereferences a non-entry.
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        entries.push(v as HistoryEntry);
      }
    } catch {
      /* skip malformed line */
    }
  }
  return { entries };
}
