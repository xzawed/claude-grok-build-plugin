/**
 * MCP tool registration and handlers.
 *
 * Split out of `index.ts` so the handlers are reachable from tests. `index.ts` stays a thin
 * entrypoint that resolves the auth mode and connects stdio — the same split `hook.ts` /
 * `hook-entry.ts` already uses.
 *
 * Why this exists (audit 3, 2026-09-03): the handlers used to be anonymous closures inside
 * `main()`, so nothing could call them. Measured: inverting `isError: result.status !==
 * 'completed'` to `isError: false` at all three delegate/plan/verify return sites left
 * typecheck clean and all 352 tests green. The `isError` mapping is the contract every MCP
 * client reads to decide whether a delegation failed, and it was pinned by nothing.
 *
 * Everything a handler reaches for arrives through `ServerDeps`, so a test can drive the real
 * registered tools over an in-memory transport without spawning grok or touching the home dir.
 */
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { checkAuth, defaultAuthDeps } from './auth.js';
import {
  runDelegate, defaultSpawn, MAX_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, PAYMENT_CAVEAT_NOTE, RATE_LIMIT_CAVEAT_NOTE, AUTH_CAVEAT_NOTE,
  MEDIA_CAVEAT_NOTE, billingFor,
} from './delegate.js';
import {
  runGrokCli, promptGrokSends, GROK_CLI_DEFAULT_TIMEOUT_MS, MAX_STDOUT_CHARS, STDOUT_TAIL_CHARS,
} from './grok-cli.js';
import { recordDelegation } from './history.js';
import { clipAnswer } from './clip-answer.js';
import { readHistory, summarizeHistory } from './usage.js';
import {
  listRepoWorktrees,
  diffGrokWorktree,
  applyGrokWorktree,
  removeGrokWorktree,
  pruneGrokWorktrees,
  newWorktreeStandIn,
  PRUNE_DEFAULT_MAX_AGE_DAYS,
} from './worktree.js';
import { routeTask } from './routing.js';
import { planNextAction } from './orchestrator.js';
import { buildStatusSnapshot } from './status.js';
import { configBillingCaveat } from './config-keys.js';
import { grokHomeNote } from './env.js';
import { isAbsolute } from 'node:path';
import { getServerVersion } from './version.js';
import {
  isSessionId, readSessionUsage, readGrokDu, previewGrokGc, readGrokSessions, sessionsInputProblem,
  SESSIONS_LIMIT_DEFAULT, SESSIONS_LIMIT_MAX, SESSIONS_QUERY_MAX, GC_MAX_AGE_DAYS,
} from './read-tools.js';
import type { AuthMode, DelegateStatus } from './types.js';

/**
 * Every side-effecting call a handler makes. Defaults are the real implementations; tests pass
 * fakes. Signatures are derived from the real functions so a change there breaks typecheck here
 * instead of drifting silently.
 */
export interface ServerDeps {
  /** `baseDir`: the folder grok will run in, when known — a relative GROK_HOME resolves there (A35). */
  checkAuth: (mode: AuthMode, baseDir?: string) => ReturnType<typeof checkAuth>;
  runDelegate: (
    mode: AuthMode,
    input: Parameters<typeof runDelegate>[1],
    signal?: AbortSignal,
  ) => ReturnType<typeof runDelegate>;
  recordDelegation: typeof recordDelegation;
  readHistory: () => ReturnType<typeof readHistory>;
  summarizeHistory: typeof summarizeHistory;
  buildStatusSnapshot: typeof buildStatusSnapshot;
  listRepoWorktrees: typeof listRepoWorktrees;
  diffGrokWorktree: typeof diffGrokWorktree;
  applyGrokWorktree: typeof applyGrokWorktree;
  removeGrokWorktree: typeof removeGrokWorktree;
  pruneGrokWorktrees: typeof pruneGrokWorktrees;
  routeTask: typeof routeTask;
  planNextAction: typeof planNextAction;
  runGrokCli: (
    mode: AuthMode,
    args: string[],
    opts?: Parameters<typeof runGrokCli>[3],
  ) => ReturnType<typeof runGrokCli>;
  /** Model keys in grok's config.toml — own or inherited (A51) — that would bill a "subscription" run elsewhere (v0.2.33). */
  billingCaveat: (mode: AuthMode, baseDir?: string) => ReturnType<typeof configBillingCaveat>;
  /** Set when "run grok login" alone may not help: GROK_HOME depends on the folder (A35 — the answer says which one), or has whitespace at either end (A36). */
  grokHomeNote: (baseDir?: string) => string | undefined;
  /** Injected so history timing is deterministic under test. */
  now: () => number;
  nowIso: () => string;
}

export const defaultServerDeps: ServerDeps = {
  checkAuth: (mode, baseDir) => checkAuth(mode, defaultAuthDeps(), baseDir),
  runDelegate: (mode, input, signal) => runDelegate(mode, input, { signal }),
  recordDelegation,
  readHistory: () => readHistory(),
  summarizeHistory,
  buildStatusSnapshot,
  listRepoWorktrees,
  diffGrokWorktree,
  applyGrokWorktree,
  removeGrokWorktree,
  pruneGrokWorktrees,
  routeTask,
  planNextAction,
  runGrokCli: (mode, args, opts) =>
    runGrokCli(mode, args, { spawn: defaultSpawn, env: process.env }, opts),
  billingCaveat: (mode, baseDir) => configBillingCaveat(mode, process.env, undefined, baseDir),
  grokHomeNote: (baseDir) => grokHomeNote(process.env, baseDir ?? process.cwd()),
  now: () => Date.now(),
  nowIso: () => new Date().toISOString(),
};

const json = (value: unknown, isError: boolean) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
  isError,
});

// A2: grok_cli reports its own status vocabulary; the history file speaks DelegateStatus. `blocked`
// is deliberately absent — it never spawns, so it never becomes a row.
const CLI_STATUS_TO_DELEGATE: Record<string, DelegateStatus> = {
  ok: 'completed', timeout: 'timeout', error: 'grok_error', cancelled: 'cancelled',
};

// zod GHSA-mrhx-c7xc-m3w5 (MEASURED 2026-10-26 through the shipped v0.2.46 bundle): grok_cli's `args` had
// no length cap, so an array of non-strings was parsed element by element with one issue each, and the SDK
// writes every issue into the error it returns — one call whose args held 1,000,000 numbers (~2 MB sent)
// took this server to 920 MB and came back as a 49.9 MB error; 5,000,000 held its event loop past five
// minutes. zod >= 4.6.6 fails a capped array on its length check before it parses any element, but only
// when the schema HAS a cap — the upgrade alone left the uncapped error at 6.3 MB for 100,000 elements
// (measured) — so the cap is half of the fix. 256 is far beyond any grok invocation (a subcommand and its
// flags). Keep a cap on any array a tool takes.
export const GROK_CLI_MAX_ARGS = 256;

export interface BuildServerOptions {
  /** A34: this process runs inside a grok worker that grok-build started (see env.ts). */
  insideWorker?: boolean;
}

// The refusal names the situation, not the switch: the reader is the worker model, and a message
// that spells out the variable reads as instructions for getting past it (review finding). People
// find the variable in docs/04 and the README troubleshooting table. `status: 'blocked'` is the
// vocabulary grok_cli already uses for "refused before anything ran"; `reason` is what a program
// (accept-release.mjs, the tests) keys on instead of the wording.
const INSIDE_WORKER_REFUSAL = {
  status: 'blocked',
  reason: 'inside_grok_worker',
  message:
    '이 grok-build 서버는 이 플러그인이 띄운 Grok 워커 안에서 실행 중이라 어떤 도구도 실행하지 않습니다. '
    + '여기서 또 다른 Grok을 띄우면 그 편집은 위임한 쪽이 검토하는 범위 밖에 남을 수 있고, 쿼터도 두 번 씁니다. '
    + '받은 작업은 이 도구 없이 직접 수행하세요.',
} as const;

// A49 (v0.2.37 pre-merge review): the tool descriptions are all a caller without the shipped skill sees, and they named
// neither signal — so an orchestrator or a bare session read an empty filesChanged as "nothing changed" after a commit.
// A59: the same holds for a request grok cut — the warning rides in `message` on a completed result too.
const COMMIT_SIGNALS = 'committed:true means grok made a git commit (this wrapper never does) — its files are then '
  + 'missing from filesChanged, and message names the folder and the commit to inspect or undo from; absent means it '
  + 'could not be checked, not "no commit" — or that another grok run was in the same repository and git cannot say whose '
  + 'it is; message then says so, and filesChanged may list that run\'s files. resumedCwd names the folder a resume/continue ran in instead of cwd — review '
  + 'there (a timed-out run may have stopped before doing anything; a run grok refused before starting has none). '
  + 'Show message whenever a result carries one, completed included: it can also say that the prompt, with any files '
  + 'it @-mentions or skill it invokes, was too long for grok — its request to the model left out part of the prompt '
  + 'or of what grok added to it — so the result may not reflect the whole prompt.';

// Design 2026-12-21 §6.2–6.4: the fields a timeout and a run outside git now carry, and how to size a request — the
// measurements behind it (101 of 650 recorded calls timed out at the caller's budget, grok still working; four claims in one
// verify 428 s against at most 170 s one per call in parallel; a pasted-file run that claimed a write it never made).
const RECORD_SIGNALS = 'A timeout carries partial — incomplete: true, toolCalls, lastMessage and reasoningTail (the end of '
  + 'grok\'s reasoning summary, not a verified verdict) — when grok\'s session record could be read. Every result but an '
  + 'auth_error or a blocked refusal (nothing ran) may carry filesWritten: the files grok\'s own write/edit tools wrote, '
  + 'by grok\'s session record, also outside a git repository where filesChanged is empty; files a shell command, an MCP '
  + 'tool or a sub-agent wrote are not in it, and an absent filesWritten means the record could not be read, not "no files".';
const SIZING_GUIDANCE = 'Sizing (measured 2026-12-21, grok 1.0.116): one claim or task per call, and independent ones as '
  + 'separate calls in parallel — four claims in one verify took 428 s, one per call in parallel at most 170 s; Claude Code '
  + 'moves a call that runs past 120 s to the background and reports its result when it ends. Give file paths for grok to '
  + 'read rather than pasting file bodies into the prompt: pasted bodies were slower and used more tokens, and one such run '
  + 'reported a file write it never made. After a timeout, its message gives the next moves: a single task cut short '
  + 'below the tool\'s default budget can resume the session with at least that default; a many-part request is split '
  + '(a larger budget alone did not finish those); or resume and ask grok to stop and write up what it has. ';
// Design 2026-12-21 §6.5: a behaviour change — before it, an ordinary delegation could run grok's media tools (measured).
const MEDIA_SIGNALS = 'Media: grok\'s media tools (image_gen, image_edit, image_to_video, reference_to_video) are off unless '
  + 'allow_media is true — then image_gen and image_edit are on, and the result lists the images grok made in mediaFiles '
  + '(they stay in grok\'s session folder). ';
// docs/specs/2026-12-22-delegation-time-budget.md — the owner asked to raise the limit; Claude and Grok agreed this text
// (Grok's round-2 edit). The defaults are delegate.ts DEFAULT_TIMEOUT_MS; callers chose timeout_ms on 647 of 650 recorded
// calls, so this sentence is what moves the budget a caller gives.
const TIMEOUT_MS_DESCRIPTION = `Default per tool: delegate ${DEFAULT_TIMEOUT_MS.delegate}, verify ${DEFAULT_TIMEOUT_MS.verify}, `
  + `plan ${DEFAULT_TIMEOUT_MS.plan}. Measured completed runs (2026-11/12): delegate p50 140 s, p95 430 s; verify p50 220 s, `
  + 'p95 700 s; plan p50 300 s, p95 850 s. Give one task at least the default; a long verify can pass 1200000. A long '
  + 'budget does not block: Claude Code moves a call past 120 s to the background. Split a many-part request into parallel '
  + 'calls — a larger budget alone did not finish those. At most 2147483647 (a longer timer fires at once — A46).';

export function buildServer(
  mode: AuthMode,
  deps: ServerDeps = defaultServerDeps,
  opts: BuildServerOptions = {},
): McpServer {
  const server = new McpServer({ name: 'grok-build', version: getServerVersion() });

  // A34 (docs/10, MEASURED 2026-09-24): inside a grok worker, EVERY tool refuses. The registration
  // method of THIS instance is swapped before anything registers, so each tool below keeps its
  // name, description and schema but gets the refusal as its handler — one door, and a tool added
  // later is covered without anyone remembering to. Three choices, each measured or argued:
  //   - all tools, not just the ones that start grok: worktree apply/remove act on the caller's
  //     tree from inside a run the caller is still waiting on, and nothing a worker legitimately
  //     needs lives here.
  //   - listed-and-refused, not hidden: with this server missing from its tools a worker searched
  //     for it for 10 turns and ~380k tokens (twice); a refusal that says why ends it in one call.
  //   - no history row: nothing ran, the same rule `blocked` follows.
  if (opts.insideWorker) {
    const refuseInsideWorker = async () => json(INSIDE_WORKER_REFUSAL, true);
    const registerOriginal = server.registerTool.bind(server);
    // MCP SDK v2: `Parameters<>` of the overloaded registerTool reads its LAST overload — the deprecated raw-shape one —
    // yet this compiles, and registerTool picks its path from the value it is given at run time (every config here
    // passes a `z.object(...).strict()`), so the refusal registers exactly like the real tool (worker-guard.test.ts
    // drives the bundle). Measured 2026-11-28; docs/specs/2026-11-28-mcp-v2-dual-protocol-design.md §6.2.
    server.registerTool = ((name: string, config: Parameters<McpServer['registerTool']>[1]) =>
      registerOriginal(name, config, refuseInsideWorker)) as McpServer['registerTool'];
  }

  // A21 (docs/10, MEASURED 2026-09-06 against the shipped bundle): every tool here PUBLISHES
  // `additionalProperties: false`, and before this change exactly one enforced it — grok_build_route,
  // which A1 had made `.strict()`. The other eight accepted an unknown key and silently dropped it,
  // so a misspelled field name produced a successful call with that field simply absent.
  //
  // Two of those fields cost a PROTECTION rather than a preference. Measured end to end:
  // delegate called with `worktreee` returned status completed with no worktreePath, and grok
  // edited the caller's working directory — the isolation was requested and silently not applied.
  // `sandbox` is the same shape (no filesystem/network profile; kernel-enforced on Linux/macOS);
  // Grok found that second one after I claimed worktree was the only one.
  //
  // Refusing is safe for a spec-compliant client: `_meta` belongs at the params level, where it
  // never reaches this object. Only `_meta` misplaced INSIDE arguments is refused (measured).
  //
  // Every z.object below therefore ends in `.strict()`. Keep it that way when adding a tool —
  // the schema we publish and the schema we enforce have to be the same schema.
  // A35: a folder to answer for. Only an absolute path names one — a relative cwd is refused before
  // anything runs, so there is no grok to agree with.
  const folderOf = (cwd: string | undefined) => (cwd !== undefined && isAbsolute(cwd) ? cwd : undefined);
  const noteFor = (base: string | undefined) => {
    try {
      return deps.grokHomeNote(base);
    } catch {
      return undefined;
    }
  };

  /** The grok runner of one request, for the reads that go through it (A106). */
  const cliFor = (signal: AbortSignal): ServerDeps['runGrokCli'] =>
    (m, args, opts) => deps.runGrokCli(m, args, { ...opts, signal });

  server.registerTool(
    'grok_auth_check',
    {
      description: 'Check whether Grok Build is authenticated for the active auth mode. Does not delegate. Pass the task\'s absolute cwd when GROK_HOME may be relative: grok resolves it against the folder it runs in.',
      inputSchema: z.object({
        cwd: z.string().optional().describe('Absolute folder grok would run in. A relative GROK_HOME resolves against it, as grok resolves it.'),
      }).strict(),
    },
    async ({ cwd }) => {
      const base = folderOf(cwd);
      const result = deps.checkAuth(mode, base);
      const note = noteFor(base);
      return json(note ? { ...result, grokHomeNote: note } : result, !result.ok);
    },
  );

  const strengthFields = {
    // B2: a WORK budget, next to timeout_ms's wall clock. Shared by delegate/plan/verify because
    // a runaway is a runaway whichever tool started it.
    max_turns: z.number().int().positive().optional().describe('Opt-in grok --max-turns <n>: stop cleanly after n agent turns, keeping partial edits. A bound on work, unlike timeout_ms which kills the process.'),
    model: z.string().optional().describe('Opt-in grok --model <id> (safe token only). Omit to follow the CLI default (grok-4.7 as of 2026-09-22).'),
    effort: z.string().optional().describe('Opt-in grok --effort <level> (safe token only).'),
    best_of_n: z.number().optional().describe('Removed in Grok CLI 1.0 — if set, the tool fails without spawning. Do not pass.'),
    resume: z.string().optional().describe('Opt-in --resume <sessionId> from a prior result.sessionId. Mutually exclusive with continue.'),
    continue: z.boolean().optional().describe('Opt-in --continue last session. Mutually exclusive with resume.'),
    fork_session: z.boolean().optional().describe('Opt-in --fork-session, with resume or continue only (refused without spawning otherwise): the run continues that session\'s conversation under a new session id, which the result\'s sessionId names, and leaves the original session as it was (measured: with resume on grok 1.0.13–1.0.92, with continue on 1.0.92). It runs in the original session\'s folder, as a resume does.'),
  };
  // Bundle 6: delegate and verify only — the enhancement backlog leaves it off plan, whose schema therefore refuses it (A21).
  const webSearchField = {
    disable_web_search: z.boolean().optional().describe('Opt-in grok --disable-web-search: removes grok\'s built-in web_search tool, and grok refuses a call to it (measured, grok 1.0.13–1.0.92). MCP tools you configured for grok are not affected, and grok\'s shell tool stays — this is not network isolation (see sandbox).'),
  };
  // Design 2026-12-21 §6.5 (owner-approved): delegate's and verify's only. Every run removes grok's media tools unless this is
  // true — then only image_to_video and reference_to_video stay removed (video is out of scope).
  const mediaField = {
    allow_media: z.boolean().optional().describe('Opt-in image tools: grok may use image_gen and image_edit in this run (the two video tools stay off). Without it every run removes grok\'s four media tools. Images are saved in grok\'s session folder, not the working folder — the result lists them in mediaFiles; copy one to keep it. They spend the same weekly usage as coding (xAI; how much is not measurable here). Look at each image before using it, and do not make a likeness of a real person without their consent.'),
  };

  /** delegate/plan/verify share one shape: auth pre-check → run → record → isError by status. */
  /*
   * AUDITED BY GROK 2026-09-23, no finding. Claim put to it: "a run that did not succeed can come back
   * from here without isError set." Verdict False — the only post-run return passes
   * `result.status !== 'completed'`, and the sole other return is the auth pre-check, which sets
   * the flag true (since A90 it returns a `blocked` object rather than a bare sentence; the flag is
   * unchanged). This is the contract CLAUDE.md warns can be inverted without the suite noticing
   * if these handlers are ever moved back into anonymous closures, so it is worth having judged.
   */
  // v0.2.33 (docs/specs/2026-09-24-config-model-keys-billing-caveat.md): advice about `billing`,
  // so it must never cost the run or the dashboard it annotates. The real detector already turns a
  // bad file into `config_unreadable` instead of throwing; this catch is the backstop for anything
  // else, and the one place where "could not ask" does end up as silence.
  const caveatFor = (m: AuthMode, base?: string) => {
    try {
      return deps.billingCaveat(m, base);
    } catch {
      return undefined;
    }
  };

  /*
   * A106: `signal` is the SDK's, one per request. It aborts on the client's `notifications/cancelled` and when the transport
   * closes (stdin ended, or index.ts closed it on a signal), and it is the only thing that stops a grok nobody waits for.
   */
  const runAndRecord = async (input: Parameters<typeof runDelegate>[1], signal: AbortSignal) => {
    // A35: ask about the folder grok will run in, since a relative GROK_HOME resolves there. That is
    // the task folder — except for a worktree run, whose grok works in a new folder under
    // ~/.grok-build/worktrees (runDelegate passes it as --cwd). Asking about the task folder there
    // said "ready", and grok then started in the worktree with no session.
    const base = input.worktree ? newWorktreeStandIn(folderOf(input.cwd)) : folderOf(input.cwd);
    const pre = deps.checkAuth(mode, base);
    if (!pre.ok) {
      // "Run grok login" alone does not help when the home depends on the folder — the login lands
      // wherever the user's terminal is — or when GROK_HOME carries whitespace grok keeps (A36). Say so —
      // only when the refusal IS about the session there (not "grok is not installed", not api mode's "no key").
      const note = pre.reason === 'not_logged_in' ? noteFor(base) : undefined;
      // A90 (docs/10, reproduced on the v0.2.66 bundle): this used to be the sentence alone, so the one response of these
      // tools that ran nothing named neither mode nor billing — absolute principle 1 says every response does. Now it is
      // INSIDE_WORKER_REFUSAL's shape plus the configured mode and the billing derived from it (not observed — nothing
      // ran). `blocked` is the repo's word for "refused before anything ran" (grok_cli, the worker refusal); it is not a
      // DelegateStatus, and no history row is written. No exitCode, cwd or billingCaveat: there was no run to describe.
      return json({
        status: 'blocked', reason: pre.reason, mode, billing: billingFor(mode),
        message: note ? `${pre.message} ${note}` : pre.message,
      }, true);
    }
    // Read before the spawn: the config that matters is the one grok starts with.
    const caveat = caveatFor(mode, base);
    const t0 = deps.now();
    // credentialRefused is the delegate's word to this function alone (A85): it goes into neither the record nor the response.
    // notStarted likewise (A115): no grok ran, so there is no run to record — `blocked` above writes no row either.
    const { credentialRefused, notStarted, ...result } = await deps.runDelegate(mode, input, signal);
    // History gets the run as it was; the caveat describes configuration, not the run.
    if (!notStarted) deps.recordDelegation(input, result, { ts: deps.nowIso(), durationMs: deps.now() - t0 });
    const answer = clipAnswer(result);
    const annotated = caveat ? { ...answer, billingCaveat: caveat } : answer;
    // docs/09 §4 J × v0.2.33: the 402 guidance speaks only for the env's metered keys; with a caveat beside it, the 402 may
    // have come from a config.toml model key's account (the pre-merge review's MAJOR — PAYMENT_CAVEAT_NOTE).
    // Appended to the message as it came; nothing of it is trimmed (the third Grok falsification found the first version did).
    // A85 (docs/10 B7, measured in the owner's real session): an auth_error beside such a caveat may be that key refused
    // while the session is fine, so "grok login" alone is not the answer — the same shape as the 402 note. Only where grok's
    // evidence was "invalid or expired credentials" (credentialRefused): the other auth signals say the session is missing,
    // or grok asked for a login itself, and there the note would point the wrong way (the pre-merge review).
    // docs/09 §4 J (2026-12-21): a 429 beside such a caveat may be the refusal of a request sent with that key —
    // RATE_LIMIT_CAVEAT_NOTE.
    const note = !caveat ? undefined
      : result.paymentRequired === true ? PAYMENT_CAVEAT_NOTE
        : result.rateLimited === true ? RATE_LIMIT_CAVEAT_NOTE
          : result.status === 'auth_error' && credentialRefused === true ? AUTH_CAVEAT_NOTE : undefined;
    // Design 2026-12-21 §6.5: an allow_media run beside the caveat — its images may be billed to that key. After the run's own
    // note, on every ending but an auth_error (grok made no image there).
    const mediaNote = caveat && input.allowMedia === true && result.status !== 'auth_error' ? MEDIA_CAVEAT_NOTE : undefined;
    const notes = [note, mediaNote].filter((n): n is string => n !== undefined).join(' ');
    const shown = notes ? { ...annotated, message: answer.message ? `${answer.message} ${notes}` : notes } : annotated;
    return json(shown, result.status !== 'completed');
  };

  server.registerTool(
    'grok_build_delegate',
    {
      description: 'Delegate a coding task to Grok Build; returns a summary, changed files (new during run), billing mode, and sessionId when present. ' + COMMIT_SIGNALS + ' ' + RECORD_SIGNALS + ' ' + SIZING_GUIDANCE + MEDIA_SIGNALS + 'In subscription mode the result may also carry billingCaveat: grok\'s config.toml gives some model its own key, or one it inherits from [model_providers.<id>], which grok uses before the subscription — or the file could not be checked (advice only — nothing is blocked). Records the run to ~/.grok-build/history.jsonl (timestamp, cwd, first ~200 chars of the prompt with known secret shapes redacted, files changed, sessionId) — grok_build_usage and grok_build_status read that back.',
      inputSchema: z.object({
        prompt: z.string().describe('Task instruction for grok (English recommended).'),
        cwd: z.string().describe('Absolute path of the working directory.'),
        timeout_ms: z.number().int().positive().max(MAX_TIMEOUT_MS).optional().describe(TIMEOUT_MS_DESCRIPTION),
        worktree: z.boolean().optional().describe('Run grok in a fresh isolated git worktree from HEAD; grok starts in the same subfolder of it as cwd is in its repository; changes land there (not in cwd) for review. Returns worktreePath (the worktree root).'),
        sandbox: z.string().optional().describe('grok --sandbox profile: off|workspace|devbox|read-only|strict (or custom from sandbox.toml). Linux/macOS kernel enforce; Windows may accept without full enforcement.'),
        ...strengthFields,
        ...webSearchField,
        ...mediaField,
      }).strict(),
    },
    async ({ prompt, cwd, timeout_ms, worktree, sandbox, model, effort, best_of_n, resume, continue: cont, max_turns,
      fork_session, disable_web_search, allow_media }, ctx) =>
      runAndRecord({
        prompt, cwd, timeoutMs: timeout_ms, worktree, sandbox,
        model, effort, bestOfN: best_of_n, resumeSessionId: resume, continueSession: cont,
        maxTurns: max_turns, forkSession: fork_session, disableWebSearch: disable_web_search, allowMedia: allow_media,
      }, ctx.mcpReq.signal),
  );

  server.registerTool(
    'grok_build_plan',
    {
      description: 'Ask Grok Build for a plan/approach for a task (passes --permission-mode plan with deny rules for the shell, edits, writes and MCP tools, so grok declines those calls even when the user\'s own allow rules approve them; reading files still works, and read-only shell commands such as git status are declined too. It also removes grok\'s scheduled and background tools — scheduler_create, scheduler_delete, scheduler_list, workflow — which the deny rules did not cover on older grok: a plan there created a recurring task and started a background workflow, measured). It also removes the media tools (image_gen, image_edit, image_to_video, reference_to_video): grok refuses them under plan anyway, and their definitions were 9.7 KB of every plan request. Use before grok_build_delegate to preview grok\'s approach; returns a plan summary. ⚠️ NOT guaranteed read-only: grok enforces the rules, not this wrapper, and the CLI self-updates — the response reports planWroteFiles and filesChanged, and those are facts about THIS run; check them before treating the tree as untouched. ' + COMMIT_SIGNALS + ' ' + RECORD_SIGNALS + ' ' + SIZING_GUIDANCE + 'May carry billingCaveat, as delegate does. Records the run to ~/.grok-build/history.jsonl (timestamp, cwd, first ~200 chars of the prompt with known secret shapes redacted, files changed, sessionId) — grok_build_usage and grok_build_status read that back.',
      // A14 (docs/10, MEASURED 2026-09-06): plan advertised three fields with
      // additionalProperties:false while delegate advertised ten, and zod STRIPPED the rest
      // rather than rejecting them — a call passing worktree:true and model:"grok-code" came
      // back isError false, status completed, no worktreePath. Accepted and silently dropped,
      // which breaks the contract in both directions: the schema promises a rejection and the
      // runtime gives neither that nor the behaviour.
      //
      // Spreading the fields is the direction that helps. `worktree` separates a plan's edits for
      // review; it is NOT containment — a plan started in a worktree still pushed per the user's allow
      // rule (contract §6). What keeps a plan from acting is grok honouring PLAN_DENY_ARGS (A50), and
      // planWroteFiles/committed report the run whatever grok did.
      inputSchema: z.object({
        prompt: z.string().describe('Task instruction for grok (English recommended).'),
        cwd: z.string().describe('Absolute path of the working directory.'),
        timeout_ms: z.number().int().positive().max(MAX_TIMEOUT_MS).optional().describe(TIMEOUT_MS_DESCRIPTION),
        worktree: z.boolean().optional().describe('Run grok in a fresh isolated git worktree from HEAD; grok starts in the same subfolder of it as cwd is in its repository; changes land there (not in cwd) for review. Returns worktreePath (the worktree root). It separates edits for review; it is not a sandbox.'),
        sandbox: z.string().optional().describe('grok --sandbox profile: off|workspace|devbox|read-only|strict (or custom from sandbox.toml). Linux/macOS kernel enforce; Windows may accept without full enforcement.'),
        ...strengthFields,
      }).strict(),
    },
    async ({ prompt, cwd, timeout_ms, worktree, sandbox, model, effort, best_of_n, resume, continue: cont, max_turns,
      fork_session }, ctx) =>
      runAndRecord({
        prompt, cwd, timeoutMs: timeout_ms, worktree, sandbox, plan: true,
        model, effort, bestOfN: best_of_n, resumeSessionId: resume, continueSession: cont,
        maxTurns: max_turns, forkSession: fork_session,
      }, ctx.mcpReq.signal),
  );

  server.registerTool(
    'grok_build_verify',
    {
      description: 'Delegate a task to Grok Build AND have it self-verify (appends a verification checklist instruction; returns the changes plus a verification report). Use for changes you want grok to validate. CLI 1.0 has no --check flag. Every verify run passes --json-schema with a fixed schema; when grok could read the final answer in it, a completed result carries verification: { summary, checklist: [{ item, result: pass|fail|not_run, note }], remainingRisks }, and summary is that answer\'s summary and checklist as text; otherwise verificationError with grok\'s reason (grok asks the model no second time) and summary is grok\'s own text (under the schema every message the model writes is JSON, so that text can hold several JSON objects — measured). When a checklist item marked pass says grok wrote a file that neither filesWritten nor the disk shows, message warns that the item is unconfirmed (status stays completed). ' + COMMIT_SIGNALS + ' ' + RECORD_SIGNALS + ' ' + SIZING_GUIDANCE + MEDIA_SIGNALS + 'May carry billingCaveat, as delegate does. Records the run to ~/.grok-build/history.jsonl (timestamp, cwd, first ~200 chars of the prompt with known secret shapes redacted, files changed, sessionId) — grok_build_usage and grok_build_status read that back.',
      inputSchema: z.object({
        prompt: z.string().describe('Task instruction for grok (English recommended).'),
        cwd: z.string().describe('Absolute path of the working directory.'),
        timeout_ms: z.number().int().positive().max(MAX_TIMEOUT_MS).optional().describe(TIMEOUT_MS_DESCRIPTION),
        worktree: z.boolean().optional().describe('Run grok in a fresh isolated git worktree from HEAD; grok starts in the same subfolder of it as cwd is in its repository; changes land there (not in cwd) for review. Returns worktreePath (the worktree root).'),
        sandbox: z.string().optional().describe('grok --sandbox profile: off|workspace|devbox|read-only|strict (or custom from sandbox.toml). Linux/macOS kernel enforce; Windows may accept without full enforcement.'),
        ...strengthFields,
        ...webSearchField,
        ...mediaField,
      }).strict(),
    },
    async ({ prompt, cwd, timeout_ms, worktree, sandbox, model, effort, best_of_n, resume, continue: cont, max_turns,
      fork_session, disable_web_search, allow_media }, ctx) =>
      runAndRecord({
        prompt, cwd, timeoutMs: timeout_ms, worktree, sandbox, check: true,
        model, effort, bestOfN: best_of_n, resumeSessionId: resume, continueSession: cont,
        maxTurns: max_turns, forkSession: fork_session, disableWebSearch: disable_web_search, allowMedia: allow_media,
      }, ctx.mcpReq.signal),
  );

  server.registerTool(
    'grok_build_usage',
    {
      description: 'Summarize Grok Build delegation history (~/.grok-build/history.jsonl): counts by mode/billing/status, plan/verify usage, files changed, recent runs, plus insights (success rate, subscription share, headline/tips). Read-only. '
        + 'With session_id it instead runs `grok usage <session id> [turn]` (local — grok 1.0.92 sent no request, measured) and returns that session\'s (or turn\'s) token counts, modelCalls and model: inputTokens already includes cachedReadTokens, reasoningTokens is part of outputTokens, and totalTokens already sums them — never add them up again. No dollar figure (a subscription run\'s cost number is not a charge) and no turn count (a turn is not a model call). Writes no history row.',
      inputSchema: z.object({
        cwd: z.string().optional().describe('Filter to delegations whose cwd matches (absolute path). With session_id: the absolute folder grok runs in (a relative GROK_HOME resolves there); default the server\'s working directory.'),
        limit: z.number().int().positive().optional().describe('Number of recent entries to include (default 10). Not with session_id.'),
        session_id: z.string().optional().describe('Opt-in: one grok session\'s usage instead of the history summary — a session UUID, such as the sessionId a delegation returned.'),
        turn: z.number().int().positive().optional().describe('With session_id: that turn\'s numbers only.'),
      }).strict(),
    },
    async ({ cwd, limit, session_id, turn }, ctx) => {
      if (session_id === undefined) {
        if (turn !== undefined) return json({ ok: false, message: 'turn은 session_id와 함께만 씁니다.' }, true);
        return json(deps.summarizeHistory(deps.readHistory(), { cwd, limit }), false);
      }
      if (limit !== undefined) return json({ ok: false, message: 'limit은 위임 이력 요약용이라 session_id와 함께 쓸 수 없습니다.' }, true);
      if (!isSessionId(session_id)) {
        return json({ ok: false, message: 'session_id는 세션 UUID여야 합니다(예: 위임 결과의 sessionId, grok_build_sessions가 돌려준 id).' }, true);
      }
      // Bundle 5 (docs/specs/2026-11-29-read-tools-design.md): no history row — a read is not a delegation (A53).
      const result = await readSessionUsage(cliFor(ctx.mcpReq.signal), mode, { sessionId: session_id, turn, cwd });
      return json(result, !result.ok);
    },
  );

  server.registerTool(
    'grok_build_status',
    {
      description:
        'One-shot readiness dashboard: auth (mode/billing/serverVersion) + usage insights + lastSession + nextSteps, plus billingCaveat in subscription mode when grok\'s config.toml gives some model its own key (or one inherited from [model_providers.<id>]) or could not be checked. Read-only — no grok spawn, no file edits.',
      inputSchema: z.object({
        cwd: z.string().optional().describe('Optional absolute cwd: filters usage history, and is the folder a relative GROK_HOME resolves against (as grok resolves it).'),
      }).strict(),
    },
    async ({ cwd }) => {
      const base = folderOf(cwd);
      const auth = deps.checkAuth(mode, base);
      const usage = deps.summarizeHistory(deps.readHistory(), { cwd, limit: 5 });
      // A10: this used to be `!auth.ok`, which reported a COMPLETE dashboard as a failed call —
      // measured in api mode with no key: isError true beside all thirteen fields populated,
      // nextSteps included. A consumer that discards on isError threw away the very answer that
      // tells it how to fix the auth it is complaining about. The call succeeded; "not ready" is
      // one FIELD of the answer (`ready`, `authMessage`, `reason`), not a failure to answer.
      // grok_auth_check deliberately keeps `!result.ok`: its whole output is the verdict, so
      // there is nothing else to lose and isError is the shortest true answer.
      return json(deps.buildStatusSnapshot(auth, usage, caveatFor(mode, base), noteFor(base)), false);
    },
  );

  server.registerTool(
    'grok_build_worktree',
    {
      description:
        'Manage wrapper-created git worktrees: list (repo worktrees), diff (uncommitted changes in a worktree), apply (patch onto cwd without commit — all or nothing: ok:false with notApplied names the submodule folders and nested git repositories whose work a patch cannot carry, and nothing was written; a write that failed half way is undone, and message says so or names the files it could not restore and where their originals are), remove (only under ~/.grok-build/worktrees; REFUSES a worktree with uncommitted or unreadable state unless force:true, and deletes the companion grok/<name> branch when it holds no unmerged commits), prune (report — or with apply, remove — worktrees older than max_age_days; dry run by default; a tree whose repository cannot be found is never deleted, only listed in skippedOrphan — it may be renamed or on an unplugged drive; look inside, then remove it by name with force:true). Never auto-commits. '
        + 'Two read-only actions look at GROK\'S OWN home (~/.grok) and grok\'s own worktrees instead, not the wrapper\'s: grok_du runs `grok du --json` (disk use; never --clean) and grok_gc_preview runs `grok worktree gc --dry-run --max-age <max_age_days, in hours>` — what grok\'s own gc would remove; it never runs gc for real and never passes -f. grok_gc_preview starts grok fully, which sends authenticated GETs to xAI\'s API for its settings and bundles (measured on grok 1.0.92 — no model call). A report grok did not call a dry run, or one without its three counts each on one line, is a failure, never a preview; any other report line rides along in unparsedLines, so the counts may not be all of it.',
      inputSchema: z.object({
        action: z.enum(['list', 'diff', 'apply', 'remove', 'prune', 'grok_du', 'grok_gc_preview']).describe('Lifecycle action, or one of the two reads of grok\'s own home (grok_du, grok_gc_preview).'),
        cwd: z.string().describe('Absolute path of the main repository. For grok_du and grok_gc_preview: the folder grok runs in (a relative GROK_HOME resolves there).'),
        worktree_path: z.string().optional().describe('Absolute worktree path (required for diff/apply/remove).'),
        max_age_days: z.number().positive().optional().describe(`prune and grok_gc_preview: age threshold in days (default ${PRUNE_DEFAULT_MAX_AGE_DAYS}; grok_gc_preview takes at most ${GC_MAX_AGE_DAYS}).`),
        apply: z.boolean().optional().describe('prune only: actually remove. Omitted or false = dry run that only reports candidates.'),
        force: z.boolean().optional().describe('remove only: delete even though the worktree still holds uncommitted work, or its repository cannot be found. This plugin never commits, so that work cannot be recovered — run diff or apply first.'),
      }).strict(),
    },
    async ({ action, cwd, worktree_path, max_age_days, apply, force }, ctx) => {
      if (action === 'grok_du' || action === 'grok_gc_preview') {
        // Bundle 5: these two only read. apply/force here would read as "make grok's gc run for real", which this tool
        // never does — refused rather than ignored.
        if (apply === true || force === true) {
          return json({ ok: false, message: `${action}는 읽기만 합니다 — apply·force를 함께 쓸 수 없습니다. grok의 정리를 실제로 하려면 터미널에서 grok을 직접 실행하세요.` }, true);
        }
        const result = action === 'grok_du'
          ? await readGrokDu(cliFor(ctx.mcpReq.signal), mode, { cwd })
          : await previewGrokGc(cliFor(ctx.mcpReq.signal), mode, { cwd, maxAgeDays: max_age_days });
        return json(result, !result.ok);
      }
      if (action === 'list') {
        const result = await deps.listRepoWorktrees(cwd);
        return json(result, !result.ok);
      }
      if (action === 'prune') {
        const result = await deps.pruneGrokWorktrees(cwd, { maxAgeDays: max_age_days, apply });
        return json(result, !result.ok);
      }
      if (!worktree_path) {
        return json({ ok: false, message: 'worktree_path가 필요합니다.' }, true);
      }
      if (action === 'diff') {
        const result = await deps.diffGrokWorktree(worktree_path);
        return json(result, !result.ok);
      }
      if (action === 'apply') {
        const result = await deps.applyGrokWorktree(cwd, worktree_path);
        return json(result, !result.ok);
      }
      // remove — A4: force is the caller saying, out loud, that unapplied work may be destroyed.
      const result = await deps.removeGrokWorktree(cwd, worktree_path, undefined, { force });
      return json(result, !result.ok);
    },
  );

  // Bundle 5 (docs/specs/2026-11-29-read-tools-design.md; the owner chose a tool of its own, 2026-11-29). Read-only: no
  // delete — `/grok:sessions` keeps that on grok_cli, under its confirmation rules.
  server.registerTool(
    'grok_build_sessions',
    {
      description: 'Read grok\'s own session records and return each session\'s id with the lines grok printed for it: list (the recent sessions of cwd\'s folder, or of every folder with all:true) or search (by keyword in summaries and first prompts — cwd\'s folder only, as grok searches). Read-only: never deletes. '
        + 'Each call sends one GET to xAI\'s API for cloud sessions, authenticated when grok holds a session (measured on grok 1.0.92 — no model call); search sends the query in it. When that fails, warnings says so and the local sessions still come back. '
        + 'The result names the folder grok ran in (cwd), search carries grok\'s total, and lines of a kind not seen from grok ride along — stdout\'s in unparsedLines, stderr\'s in otherStderr (20 each at most, with a count when cut). With no session read, only the action\'s measured empty output (list: "No sessions found."; search: "Total: 0") is an empty list; anything else is a failure, never an empty list. Writes no history row. An id fits grok_build_delegate\'s resume and grok_build_usage\'s session_id.',
      inputSchema: z.object({
        action: z.enum(['list', 'search']).describe('list: recent sessions; search: sessions matching query.'),
        query: z.string().optional().describe(`search only: one line, 1–${SESSIONS_QUERY_MAX} characters. Passed after --, so a leading - is part of the query.`),
        limit: z.number().int().min(1).max(SESSIONS_LIMIT_MAX).optional().describe(`Maximum sessions to show (default ${SESSIONS_LIMIT_DEFAULT}, as grok; at most ${SESSIONS_LIMIT_MAX}).`),
        all: z.boolean().optional().describe('list only: sessions from every folder and repository, not only cwd\'s.'),
        cwd: z.string().optional().describe('Absolute folder grok runs in — list and search cover its sessions. Default: the server\'s working directory.'),
      }).strict(),
    },
    async ({ action, query, limit, all, cwd }, ctx) => {
      const problem = sessionsInputProblem(action, { query, all, limit });
      if (problem) return json({ ok: false, message: problem }, true);
      const result = await readGrokSessions(cliFor(ctx.mcpReq.signal), mode, { action, query, limit, all, cwd });
      return json(result, !result.ok);
    },
  );

  server.registerTool(
    'grok_build_route',
    {
      description:
        'Recommend whether Claude or Grok should handle a task (LOW/MEDIUM/HIGH) and return nextAction (machine step). Pure decision — does NOT run grok, does NOT edit files, does NOT affect billing. For orchestrators and Claude before calling delegate.',
      // A1 (docs/10, MEASURED 2026-09-05): this schema already published
      // `additionalProperties: false`, but zod stripped unknown keys silently — `meteredBilling`
      // (camelCase) was accepted, ignored, and the metered strictness never applied. `.strict()`
      // makes the runtime match the contract we advertise. `destructive`/`production` are listed
      // so a Task Manager that KNOWS a task is destructive can still say so; switching them (or
      // any other danger key) OFF is refused by routing.ts, not here.
      inputSchema: z.object({
        task: z.string().optional().describe('Free-text task description (keyword hints).'),
        signals: z.object({
          bulk: z.boolean().optional(),
          lowRiskDomain: z.boolean().optional(),
          narrowScope: z.boolean().optional(),
          exploratory: z.boolean().optional(),
          architecture: z.boolean().optional(),
          security: z.boolean().optional(),
          regulated: z.boolean().optional(),
          monorepoWide: z.boolean().optional(),
          finalReview: z.boolean().optional(),
          destructive: z.boolean().optional(),
          production: z.boolean().optional(),
        }).strict().optional().describe('Structured signals from a Task Manager (preferred over keywords alone). An explicit false CANNOT switch off a danger the task text states — if you know better than the text, send signals WITHOUT task.'),
        metered_billing: z.boolean().optional().describe('True if this session is API/metered — stricter LOW bar.'),
      }).strict(),
    },
    async ({ task, signals, metered_billing }) => {
      const decision = deps.routeTask({ task, signals, meteredBilling: metered_billing });
      // nextAction: machine step for consumer Task Managers (docs/07). Pure; no spawn.
      return json({ ...decision, nextAction: deps.planNextAction(decision) }, false);
    },
  );

  server.registerTool(
    'grok_cli',
    {
      description: "Run an arbitrary Grok CLI subcommand (sessions, models, inspect, mcp, export, worktree, logout, memory, update, version, trace, or a raw passthrough) under the billing-safe env. Non-headless commands (dashboard/agent/leader/completions/wrap/worker/cursor-worker/workspace) and login (including --device-auth) are refused with guidance — run login in your terminal. So is mcp login, which opens a browser sign-in for an MCP server and waits for a person (measured: the browser outlived the call) — the user runs `grok mcp login <name>` in a terminal. The other mcp commands run, except that a server literally named login is refused too. A bare word grok would take as its PROMPT (a first argument that is not a subcommand, also behind -w/-r/-c/--always-approve/--) is refused without spawning: grok would treat it as a prompt — its interactive UI sent it to the model (measured) with no auth gate or history row; grok 1.0.92 also joins the words after it into that prompt (measured), where earlier versions ended a trailing word in an exit-2 error. A non-headless subcommand grok would run as the COMMAND after such a dropped word (anyword wrap <cmd>) is refused too. So is a run with no subcommand and no prompt at all (-w <name>, -c, -r <id>, --always-approve or a lone -- on their own, besides --help/--version): grok opens its interactive UI with nothing to send — measured, -w <name>, --always-approve and a lone -- hung to the time cap and -w left a grok worktree in the repo (a -c with no session to continue errored at once). And so is the hidden --memory-flush without a prompt flag, subcommand or not: on grok 1.0.44 it sent the earlier session's prompt to the model in a non-interactive request with no auth gate or history row. A passthrough that carries a prompt (-p / --single / --print / --prompt-file / --prompt-json) is a real grok turn: it is gated by the pre-delegate auth hook and recorded to delegation history with via='grok_cli'. Subcommands without a prompt are neither — they spend no turn, though some delete (memory clear can remove each memory scope as a whole folder; sessions delete removes a session; worktree rm removes a folder, which grok 1.0.44 did even for one that is not a worktree; plugin uninstall can remove a plugin at once, without asking), so confirm the scope with the user before sending one and never add -y/--yes/-f/--force they did not ask for, nor --confirm/--trust, nor a flag grok's own output suggests that widens what is deleted. A subcommand whose confirmation prompt went unanswered (no stdin means the default N) exits 0 and changes nothing: that is reported as cancelled=true, not as plain success. Prefer grok_build_delegate for coding tasks — it adds worktree isolation, plan mode and structured results. Arguments go to grok as given: a --permission-mode plan passed here carries none of grok_build_plan's deny rules or removed tools.",
      inputSchema: z.object({
        args: z.array(z.string()).min(1).max(GROK_CLI_MAX_ARGS).describe('grok subcommand + args, e.g. ["sessions","list"] or ["inspect","--json"]. At most 256.'),
        cwd: z.string().optional().describe('Working directory (absolute).'),
        timeout_ms: z.number().int().positive().max(MAX_TIMEOUT_MS).optional().describe(`Default ${GROK_CLI_DEFAULT_TIMEOUT_MS}. At most ${MAX_TIMEOUT_MS}.`),
        max_chars: z.number().int().positive().optional().describe(`Raise the stdout budget for this call (default ${STDOUT_TAIL_CHARS}, ceiling ${MAX_STDOUT_CHARS}). Only worth it when you need a whole document — \`grok inspect --json\` measured ~81 KB — and you accept the token cost.`),
      }).strict(),
    },
    async ({ args, cwd, timeout_ms, max_chars }, ctx) => {
      const t0 = deps.now();
      const result = await deps.runGrokCli(mode, args, { cwd, timeoutMs: timeout_ms, maxChars: max_chars, signal: ctx.mcpReq.signal });
      // A2 (docs/10): a passthrough carrying a prompt spends a subscription turn and edits files,
      // exactly like a delegation — MEASURED 2026-09-05, one such run wrote a2.txt while
      // history.jsonl stayed at 1790 lines, so /grok:usage and /grok:status underreported real use.
      // `blocked` never spawned, and a run with no prompt is not a delegation, so only prompt runs are rows.
      if (result.promptRun) {
        // A80: what grok 1.0.92 sends — the flag's value joined with the positionals in argv order (promptGrokSends).
        const prompt = promptGrokSends(args) ?? '';
        // A25 (docs/10, MEASURED 2026-09-06): this used to write `cwd ?? ''`, but runGrokCli
        // defaults an omitted cwd to process.cwd() — so a run that really happened in a directory
        // was filed under no directory at all, and `/grok:usage --cwd` and `/grok:status` could
        // never count it. Measured: two runs in ONE directory, unfiltered 2, filtered 1. The run
        // now reports the directory it used, so the default has a single definition (A7).
        // The summary is the output only when nothing was cut from it. A cut text can hold a secret the redactor
        // cannot tell from text: a kept tail that begins after a secret's name (v0.2.36 pre-merge review, round 19 —
        // measured with the bundle, 18 of 18 characters; v0.2.35 did the same), and a kept head that ends inside a
        // value, which the preview's whitespace fold then pulls into its 200 characters (round 20 — 13 of 30 of an
        // xAI key behind 3,962 spaces; round 19 had kept the head as safe) — and only when the read reached its end:
        // a run the cap ended, or one whose read stopped at the exit grace while a background child was printing,
        // is cut the same way (round 21 — 17 of 30, with the bundle; the grace is this release's, the cap as old as
        // grok_cli's history rows, v0.2.20).
        const whole = result.stdoutTail !== undefined && !result.stdoutTruncated && !result.stdoutCutShort;
        deps.recordDelegation(
          { prompt, cwd: result.cwd },
          {
            status: CLI_STATUS_TO_DELEGATE[result.status] ?? 'grok_error',
            mode: result.mode, billing: result.billing,
            filesChanged: result.filesChanged ?? [],
            ...(whole && result.stdoutTail ? { summary: result.stdoutTail } : {}),
          },
          { ts: deps.nowIso(), durationMs: deps.now() - t0, via: 'grok_cli' },
        );
      }
      // A10 (docs/10, MEASURED 2026-09-06): `blocked` used to go out with isError false, so a
      // consumer branching on isError alone read a REFUSED command as "success with no output"
      // — and a cancelled confirmation (A9) had exactly the same shape. isError answers "did
      // the thing you asked for happen?", and for both of those the answer is no.
      const didNotRun = result.status !== 'ok' || result.cancelled === true;
      return json(result, didNotRun);
    },
  );

  return server;
}
