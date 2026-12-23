import type { MediaFile } from './session-record.js';

export type AuthMode = 'subscription' | 'api';
export type Billing = 'subscription' | 'metered_api';

export interface AuthCheckResult {
  ok: boolean;
  mode: AuthMode;
  /** Expected billing path for this mode (no spawn). */
  billing: Billing;
  /** MCP server version from package.json (SSOT). */
  serverVersion: string;
  reason?: 'grok_not_installed' | 'not_logged_in' | 'no_api_key';
  message: string;
}

/**
 * B3: token counts under grok's own names, each present only when grok stated it.
 *
 * `input` and `cacheRead` are disjoint parts of one input total — adding them to `total` would
 * double-count, and `reasoning` is a subset of `output`, so it is never an addend either
 * (measured on a real 1.0.30 envelope, 2026-09-22). `total` is grok's own figure, not ours.
 */
export interface GrokTokenUsage {
  input?: number;
  cacheRead?: number;
  output?: number;
  reasoning?: number;
  total?: number;
}

export interface GrokResult {
  text: string;
  stopReason: string;
  sessionId?: string;
  /** True when stdout was a grok JSON error object (`type: "error"`). */
  isError?: boolean;
  /** B3, 1.0.30+. Absent on older envelopes. */
  tokens?: GrokTokenUsage;
  /** B3, 1.0.30+: grok's `num_turns` for this run. */
  turns?: number;
  /** B3, 1.0.30+: the model the run RECORDED (`modelUsage` key), not the catalog default. */
  model?: string;
  /**
   * `--json-schema` runs (verify): grok's `structuredOutput` — the model's answer parsed and checked against the schema by
   * grok itself (1.0.13/1.0.30/1.0.92, docs/specs/2026-11-29-delegate-options-design.md). `null` on the envelope is kept
   * out: present only when grok gave a value.
   */
  structuredOutput?: unknown;
  /** grok's `structuredOutputError` when the answer was not JSON or broke the schema (grok asked no second time). */
  structuredOutputError?: string;
}

/** The checklist a verify run's fixed output schema asks for (VERIFY_OUTPUT_SCHEMA in delegate.ts). */
export interface VerifyChecklistItem {
  item: string;
  result: 'pass' | 'fail' | 'not_run';
  note: string;
}

export interface VerifyReport {
  summary: string;
  checklist: VerifyChecklistItem[];
  remainingRisks: string[];
}

export interface DelegateInput {
  prompt: string;
  cwd: string;
  timeoutMs?: number;
  worktree?: boolean;   // opt-in: run grok in a fresh wrapper-created git worktree
  sandbox?: string;     // opt-in: pass --sandbox <profile> to grok
  plan?: boolean;       // opt-in: plan preview (deny rules for the shell, edits, writes and MCP — A50)
  check?: boolean;      // opt-in: verify loop (prompt suffix; CLI 1.0 has no --check)
  /** Opt-in grok --model <id> (safe token only). */
  model?: string;
  /** Opt-in grok --effort <level> (safe token only). */
  effort?: string;
  /**
   * B2 (1.0.30): `--max-turns` — a bound on WORK, not wall clock. `timeoutMs` kills the process;
   * this stops the agent cleanly after N turns with its partial edits intact. Grok 4.7 is sold on
   * multi-hour runs, so a turn budget is the bound that scales with the model.
   */
  maxTurns?: number;
  /** Rejected: CLI 1.0 removed --best-of-n. Kept so callers get a grok_error, not a schema miss. */
  bestOfN?: number;
  /** Opt-in --resume <sessionId> (safe token only). Mutually exclusive with continueSession. */
  resumeSessionId?: string;
  /** Opt-in --continue (last session). Mutually exclusive with resumeSessionId. */
  continueSession?: boolean;
  /**
   * Opt-in --disable-web-search (delegate and verify only — the plan tool does not declare it). Removes grok's built-in
   * web_search tool, and grok refuses a call to it; MCP tools the user configured for grok are not affected.
   */
  disableWebSearch?: boolean;
  /**
   * Opt-in image tools (delegate and verify only — a plan refuses it). Without it every run removes grok's four media tools
   * (`--disallowed-tools`); with it only the two video tools stay removed, and the result carries `mediaFiles`
   * (docs/specs/2026-12-21-oversized-request-and-media-design.md §6.5).
   */
  allowMedia?: boolean;
  /**
   * Opt-in --fork-session, with resumeSessionId or continueSession only: the run continues that session's conversation
   * under a new session id the wrapper mints, and leaves the original session untouched (measured).
   */
  forkSession?: boolean;
}

/** `cancelled` (A106): the caller withdrew the call or went away, and grok was stopped. Seen in the history; no answer goes out. */
export type DelegateStatus = 'completed' | 'auth_error' | 'timeout' | 'grok_error' | 'cancelled';

/**
 * A timed-out run's snapshot of what grok had done when the caller's budget ended it — read from grok's own session record
 * (session-record.ts), so it is unfinished work, never a verdict (docs/specs/2026-12-21-oversized-request-and-media-design.md
 * §6.2). The files grok wrote are in the result's `filesWritten`, as on every other ending.
 */
export interface TimeoutPartial {
  /** Always true: grok was still working when it was stopped. */
  incomplete: true;
  /** Tool calls grok had started in this run. */
  toolCalls: number;
  /** The last message the model wrote, cut to PARTIAL_MESSAGE_MAX_CHARS. Absent when it wrote none. */
  lastMessage?: string;
  /**
   * The end of grok's reasoning summaries, at most PARTIAL_REASONING_MAX_CHARS, after REASONING_LABEL — measured, the run's
   * intermediate conclusions were there rather than in its messages (p50 243 characters). Absent when there was none.
   */
  reasoningTail?: string;
}

export interface DelegateResult {
  status: DelegateStatus;
  /**
   * A115: the call was refused, or withdrawn, before grok was started. The delegate's word to server.ts alone, which writes no
   * history row for it and leaves it out of the response.
   */
  notStarted?: true;
  mode: AuthMode;
  billing: Billing;
  summary?: string;
  /** A116: how long `summary` was, only when the response carries its head and tail (clip-answer.ts). */
  summaryTotalChars?: number;
  filesChanged?: string[];
  message?: string;
  rawStderrTail?: string;
  worktreePath?: string; // set when the delegation ran in an isolated worktree
  sessionId?: string;    // from grok JSON when present (resume later)
  /**
   * Resume/continue runs only, and only when it DIFFERS from the requested cwd: the directory
   * the resumed session actually belongs to, which is where grok works (A3, measured 2026-09-05 —
   * grok's --resume overrides --cwd; a timed-out run may have stopped before doing anything). Absent means
   * the run stayed where it was asked to, or the wrapper could not tell (a resume whose session is not in the index, a
   * continue that returned no session id — the message then says the folder could not be checked), or grok did not start
   * there (a refusal before starting — A55, a browser sign-in — A68).
   */
  resumedCwd?: string;
  /**
   * Plan runs only. `true` when the working tree changed during a plan run, which is meant not to
   * edit — a grok CLI 1.0.13 plan run wrote (measured 2026-09-05; `--sandbox read-only`/`strict` did
   * not stop it on win32), and the user's own allow rules approved writes under plan on 1.0.41/1.0.44
   * too (contract §6) until every plan carried deny rules (A50, PLAN_DENY_ARGS) — which grok, not this
   * wrapper, enforces. `false` means the tree was verified unchanged; `undefined` means it
   * could not be checked (cwd is not a git repo).
   */
  planWroteFiles?: boolean;
  /**
   * A32. `true` when git HEAD moved across the run — this wrapper never commits, so a moved HEAD
   * means grok did, and the diff-review gate every routing decision assumes was bypassed. It also
   * makes `filesChanged` under-report, because committing removes the edit from the porcelain
   * listing the set difference is taken over (measured 2026-09-22 on grok 1.0.30). `false` means
   * HEAD was verified unchanged; `undefined` means it could not be read (cwd is not a git repo,
   * or has no commit yet).
   */
  committed?: boolean;
  /**
   * B3 (1.0.30+): what the run actually spent and which model spent it, straight off grok's own
   * envelope. Absent on older CLIs and on branches that never parsed one (spawn failure, timeout
   * kill). Reported for failed runs too — a capped or cancelled run still spent those turns.
   *
   * No USD figure is carried on purpose. On a subscription login grok's cost number is not money
   * the user was charged, and `billing` (derived from the configured mode) is what answers that
   * question. `grok usage <SESSION_ID>` prints the figure for anyone who wants it.
   */
  tokens?: GrokTokenUsage;
  turns?: number;
  /** The model the run RECORDED, e.g. `grok-4.7-build` — not the catalog name `grok models` shows. */
  model?: string;
  /**
   * `true` when the model API refused the run's request with HTTP 402 (Payment Required). On a subscription with xAI's
   * words "Grok Build usage balance exhausted", that means the Grok Build usage is used up. `status` stays `grok_error`.
   * `message` then says what happened and that retrying gives the same answer. In subscription mode it also says the
   * env's metered keys were not used; beside billingCaveat the server adds that a config model key may be the one
   * refused. Absent otherwise (docs/09 §4 J; measured shapes in delegate.ts `paymentRequiredReason`).
   */
  paymentRequired?: boolean;
  /**
   * `true` when the model API refused the run's request as rate limited (HTTP 429 — xAI's `resource-exhausted`, "at
   * capacity"). `status` stays `grok_error`. `message` then says what happened and to wait before retrying (minutes when
   * at capacity). In subscription mode it also says the env's metered keys were not used; beside billingCaveat the server
   * adds that the refusal may have been of a request sent with a config model key. Absent otherwise — also for a 429
   * whose printed words say nothing of it (docs/09 §4 J; measured shapes in delegate.ts `rateLimitedReason`).
   */
  rateLimited?: boolean;
  /**
   * A completed verify run whose envelope carried grok's `structuredOutput` in the fixed schema's shape: the checklist as
   * fields. `summary` is then that answer rendered as text (renderVerifyReport), not grok's own text — which, under the
   * strict schema, held every message the model wrote as JSON (measured).
   */
  verification?: VerifyReport;
  /**
   * A completed verify run whose checklist could not be read as fields: grok's `structuredOutputError` (the answer was not
   * JSON, or broke the schema), or the wrapper's note that the structured output did not have the expected shape.
   */
  verificationError?: string;
  /** A timed-out run whose session record could be read: what grok had done when the budget ran out (TimeoutPartial). */
  partial?: TimeoutPartial;
  /**
   * The files grok's own write and edit tools wrote in this run, from grok's session record — reported outside a git
   * repository too, where `filesChanged` cannot see. Files written by a shell command, an MCP tool or a sub-agent are not
   * in it. Absent (not empty) when the record could not be read; never on an auth_error.
   */
  filesWritten?: string[];
  /**
   * An allow_media run only: the images grok made in this run, from its session record — they stay in grok's session folder
   * (`path`, absolute; `sessionPath`, e.g. `images/probe.jpg`). Empty when it made none; absent when the record could not be
   * read; never on an auth_error. Never in a history row (design §6.5).
   */
  mediaFiles?: MediaFile[];
  /**
   * Internal — never in a tool response or a history row. Set on an auth_error whose evidence was grok's "invalid or
   * expired credentials" (delegate.ts `saysCredentialRefused`, A85). runAndRecord (server.ts) reads it for
   * AUTH_CAVEAT_NOTE and takes it off.
   */
  credentialRefused?: true;
}
