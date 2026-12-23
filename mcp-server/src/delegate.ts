import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { constants, statSync, lstatSync, existsSync, readdirSync, readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { lstat, open, readlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, resolve, win32 } from 'node:path';
import { buildGrokEnv, grokHome, grokHomeFor, signInAdvice, win32FolderAsEntered } from './env.js';
import { normalizeCwd } from './usage.js';
import { isSuccessfulStopReason, parseGrokResult } from './grok-result.js';
import { Flight, OTHER_RUN_NOTE, ownPaths } from './overlap.js';
import { createDelegationWorktree, type DelegationWorktree } from './worktree.js';
import { parsePorcelain, STATUS_ARGS, untrackedPaths } from './git-porcelain.js';
import { startSignInWatch, signInLogForRun } from './sign-in-watch.js';
import { readSessionRecord, updatesSize, type SessionRecord } from './session-record.js';
import type {
  AuthMode, Billing, DelegateInput, DelegateResult, GrokResult, TimeoutPartial, VerifyChecklistItem, VerifyReport,
} from './types.js';

const execFileAsync = promisify(execFile);

// Auth-failure detection (high-specificity; avoid ordinary code/output false positives).
//
// MEASURED 2026-07-13 (docs/specs/grok-cli-contract.md §7): missing session sometimes
// starts device-OAuth on stderr and BLOCKS → wrapper timeout. For timed-out runs, ONLY
// these high-specificity stderr markers reclassify as auth_error (never scan stdout —
// partial thoughts/code can mention "grok login" and false-positive).
//
// MEASURED 2026-07-25 (isolated USERPROFILE/HOME, no API key, Windows): modern grok often
// exits immediately with JSON {"type":"error","message":"Not signed in..."} — no timeout.
// That path uses looksLikeAuthFailure on non-timeout branches.
export const DEVICE_AUTH_SIGNALS = [
  /accounts\.x\.ai\/oauth2\/device/i,
  /waiting for authorization/i,
];
// MEASURED 2026-09-05 (1.0.13, win32, isolated GROK_HOME holding a REJECTED auth.json —
// contract §7 path C): an expired/revoked session does NOT wait and does NOT say "not signed
// in". It exits 1 after ~25-30s (contract §7 C records 10-20 s to first output for the same
// measurement; the raw timings were not kept) with a 401 envelope whose only auth wording is "Invalid or
// expired credentials", followed by xAI's boilerplate "Your session is still signed in ... no
// need to run /login". Without the last signal below, that classified as grok_error and handed
// the user advice that is the exact opposite of what they must do. Re-measured 2026-09-30: on
// 1.0.41/1.0.44 the envelope arrives in about 2-5 s (1.95-5.3 s), and the trailer is printed only when
// grok cannot clear the rejected credential (contract §7 D) — `invalid or expired credentials` is still
// the one signal these envelopes match. NOT SO on 1.0.62, 1.0.67 and 1.0.70 (win32, 2026-10-27, contract §7 E): a session
// the server rejects before its expiry makes grok begin a browser sign-in and wait, printing nothing — sign-in-watch.ts
// stops that run (A68). An expired session whose refresh fails still ended with "Not signed in" on 1.0.70.
//
// Non-timeout auth text (parse fail, type:error JSON, non-EndTurn). Broad 401/403 still
// excluded — this matches the credential phrase, not the status code.
// A85: the last one is also read alone (saysCredentialRefused) — the only one of these that a refused config.toml model key
// and a rejected session both produce; the others say the session is missing (or, `set the xai_api_key`, that api mode's key is).
const CREDENTIAL_REFUSED_SIGNAL = /invalid or expired credentials/i;
export const AUTH_ERROR_SIGNALS = [
  /not signed in/i,
  /not authenticated/i,
  /grok login --device-code/i,
  /grok login/i,
  /set the xai_api_key/i,
  CREDENTIAL_REFUSED_SIGNAL,
];

/**
 * A85: whether grok's auth evidence is "invalid or expired credentials" — a credential grok sent was refused. A refused
 * config.toml model key ends that way (MEASURED 2026-11-29 in the owner's real session, grok 1.0.92: a fake key on the run's
 * model, the session fine — contract §7 D), and so does a rejected session (1.0.13–1.0.44, contract §7 C/D). The other auth
 * signals say the session is missing, and a sign-in grok began (A68) or a device-code wait until the cap is grok asking for
 * a login itself: there "the key may be the one refused" would point the wrong way (the pre-merge review).
 */
export function saysCredentialRefused(...chunks: string[]): boolean {
  return CREDENTIAL_REFUSED_SIGNAL.test(chunks.filter(Boolean).join('\n'));
}

// A33 — MEASURED 2026-09-23 (Linux/Docker, grok 1.0.41), the Linux half of docs/10 B4.
//
// grok fails CLOSED on a sandbox it cannot enforce: it prints one line and exits 1 with an
// empty stdout, BEFORE it ever contacts the API. That is good behaviour by grok, but it lands
// in the "no envelope" branch below, which used to answer "output could not be interpreted" —
// a cause nobody established, for three different real failures.
//
// What makes it worth its own signal rather than a generic pointer: `--sandbox` has an env
// alias (`[env: GROK_SANDBOX=]`), so a delegation that passed NO sandbox option still dies
// this way if the operator's shell happens to export it. Measured: with GROK_SANDBOX unset
// the same call reached auth; with GROK_SANDBOX=workspace it never started; with
// GROK_SANDBOX=off it reached auth again. The caller cannot guess that from "could not be
// interpreted", and the variable is not in the request they sent.
//
// stderr ONLY, deliberately. These phrases are ordinary English that a successful run's
// assistant text could easily contain, and misreading that as a sandbox refusal would hand
// the user a remedy for a problem they do not have.
//
// The bwrap line is anchored to the start of the WHOLE stderr, not to any line (`m` flag).
// FOUND BY GROK reviewing this fix: with `m`, a delegation in which grok itself ran a
// `bwrap ...` command as a tool call and forwarded its stderr matched — grok HAD started, and
// the user was told it had refused to. A refusal preceded by other output now degrades to the
// generic message instead, which names no cause. That is the direction to fail in: this whole
// item exists because a message asserted a cause nobody established.
export const SANDBOX_ERROR_SIGNALS = [
  /sandbox could not enforce/i,
  /sandbox profile resolve failed/i,
  /refusing to start with denied paths unprotected/i,
  /sandbox initialization failed/i,
  /^\s*bwrap: /i,
];

/** Pure: does this run's stderr say grok refused to start over its sandbox? */
export function looksLikeSandboxRefusal(stderr: string): boolean {
  return SANDBOX_ERROR_SIGNALS.some((re) => re.test(stderr || ''));
}

/**
 * A54 — where the sandbox profile of a refused run can have come from. MEASURED 2026-11-03 (grok 1.0.70, win32 and a Linux
 * container, quota 0; contract §11, §13): a fresh run takes `--sandbox` (the request's `sandbox`) over `GROK_SANDBOX` over
 * `$GROK_HOME/config.toml`'s `[sandbox] profile` (a project's `.grok/config.toml` was not applied), and `sandbox: "off"`
 * wins over both; a resume keeps the profile its session was made with and does not apply config.toml at all — another
 * profile, `off` included, is refused as a change (`RESUME_PROFILE_MISMATCH` — checked before the sandbox is applied, Linux),
 * and the stored one applies when neither the request nor the env names one; a `--continue` the same. The config file is
 * named, never read — reading its value is a change the A54 plan left to an owner goal (docs/plans/2026-09-30-handoff-plan.md, A54).
 */
export interface SandboxSources {
  /** The request's `sandbox` (already a SAFE_CLI_TOKEN). */
  request?: string;
  /** `GROK_SANDBOX` in the env grok runs with — grok reads it itself (`--sandbox`'s env alias). */
  env?: string;
  /** A resume or continue. */
  resumed: boolean;
  /** `config.toml` of the grok home this run used, when it can be named. */
  configPath?: string;
}

/**
 * A54: what a run's sandbox could come from (see SandboxSources). GROK_SANDBOX as grok gets it: on win32 a variable's name
 * is case-insensitive (the child sees `Grok_Sandbox` as GROK_SANDBOX), so the first key matching regardless of case;
 * elsewhere the exact name. Empty counts as unset. The config file is named for the home grok runs with (A35), never read.
 */
export function sandboxSourcesFor(
  input: DelegateInput, env: NodeJS.ProcessEnv, cwd: string, platform: NodeJS.Platform = process.platform,
): SandboxSources {
  const key = platform === 'win32' ? Object.keys(env).find((k) => k.toUpperCase() === 'GROK_SANDBOX') : 'GROK_SANDBOX';
  const fromEnv = key === undefined ? undefined : env[key];
  let configPath: string | undefined;
  try { configPath = join(grokHomeFor(env, cwd, platform), 'config.toml'); } catch { /* the home cannot be named */ }
  return {
    ...(input.sandbox ? { request: input.sandbox } : {}),
    ...(fromEnv ? { env: fromEnv } : {}),
    resumed: input.resumeSessionId !== undefined || input.continueSession === true,
    ...(configPath === undefined ? {} : { configPath }),
  };
}

/**
 * A54/A55 — grok refusing to resume a session under a profile other than the one it was made with. MEASURED: before the
 * model (no request), exit 1, nothing on stdout; 1.0.13/1.0.44 wrote "profile 'X' — it was created with 'Y'", 1.0.70
 * "profile 'X': it was created with 'Y'". Anchored to the start of the WHOLE stderr, no `m` flag — the A33 lesson: a line
 * grok forwarded from a tool must not read as grok's own refusal. Once grok has loaded a moved session it prints
 * "Session … found locally (originally in …)" first (measured on a resume that started), so a refusal after that line is
 * not this one.
 */
export const RESUME_PROFILE_MISMATCH = /^\s*(?:error:\s*)?cannot resume this session under sandbox profile '/i;

/** A profile name as it may appear in a message: a SAFE_CLI_TOKEN, else undefined (an env value can hold anything). */
function shownProfile(name: string | undefined): string | undefined {
  return name !== undefined && SAFE_CLI_TOKEN.test(name) ? name : undefined;
}

/** Pure: the two profiles of a resume grok refused over a profile change — the one it was given and the session's. */
export function resumeProfileMismatch(stderr: string): { given?: string; session?: string } | undefined {
  if (!RESUME_PROFILE_MISMATCH.test(stderr || '')) return undefined;
  const line = stderr.trimStart().split('\n', 1)[0];
  return {
    given: shownProfile(/under sandbox profile '([^'\r\n]*)'/i.exec(line)?.[1]),
    session: shownProfile(/it was created with '([^'\r\n]*)'/i.exec(line)?.[1]),
  };
}

/**
 * A54 ①: the message for a resume grok refused over a profile change. Names sit where no particle follows them, and are
 * shown only when safe — the parse already keeps only those, and this asks again so no caller can make it print another.
 * The session's own profile resumes it only where that profile can be applied (pre-merge review): on Linux a `workspace`
 * session resumed where bubblewrap could not run was refused by the sandbox with it, and as a change with `off` — so unless
 * the session is known to be `off`, that condition is said (its own sentence, so it reads on every way named before it),
 * and a refused `off` leads with the new session, the one way that ran. The server's env is fixed when its host starts it,
 * so removing the variable means starting the server again — Claude Code or another host (docs/07).
 */
export function resumeProfileMessage(m: { given?: string; session?: string }, src: SandboxSources): string {
  const givenName = shownProfile(m.given);
  const sessionName = shownProfile(m.session);
  const made = sessionName === undefined ? '이 세션은 다른 sandbox 프로필로 만들어졌고' : `이 세션의 sandbox 프로필은 '${sessionName}'이고`;
  const got = givenName === undefined ? '이번 실행은 다른 프로필을 받았습니다' : `이번 실행이 받은 프로필은 '${givenName}'입니다`;
  const lead = 'grok이 이 세션을 이어가기를 **시작 전에 거부**했습니다 (모델 호출 전이라 과금 없음). '
    + `${made} resume은 그 프로필로만 이어갈 수 있는데, ${got}.`;
  const from = src.request !== undefined
    ? ' 이 프로필은 요청의 `sandbox`에서 왔습니다.'
    : src.env !== undefined
      ? ' 요청은 `sandbox`를 넘기지 않았고, 이 프로필은 서버 환경변수 `GROK_SANDBOX`에서 왔습니다 — grok이 스스로 읽으므로 grok의 '
        + '"Omit --sandbox" 안내대로 `sandbox`를 빼는 것만으로는 풀리지 않습니다.'
      : ' 요청도 `GROK_SANDBOX`도 프로필을 주지 않았습니다 — 그 프로필이 어디서 왔는지는 래퍼가 알 수 없습니다.';
  const unset = src.request === undefined && src.env !== undefined
    ? ' — 또는 그 변수를 지우고 이 MCP 서버를 다시 띄우세요(Claude Code라면 재시작)'
    : '';
  const where = sessionName !== 'off'
    ? ` ${unset ? '어느 쪽이든 ' : ''}이 환경이 그 프로필을 적용할 수 있을 때만 이어집니다(Linux에서 deny 목록이 있는 프로필은 bubblewrap이 필요합니다).`
    : '';
  const resumeIt = sessionName !== undefined
    ? ` 이 세션을 이어가려면 \`sandbox: "${sessionName}"\`를 넘기세요(요청의 \`sandbox\`가 \`GROK_SANDBOX\`를 이깁니다)${unset}.${where}`
    : ` 이 세션을 이어가려면 세션이 만들어진 프로필을 \`sandbox\`로 넘기세요${unset}.${where}`;
  const fresh = ' 받은 프로필로 돌려야 한다면 resume 없이 새 세션으로 시작하세요.';
  return givenName === 'off' ? `${lead}${from}${fresh}${resumeIt}` : `${lead}${from}${resumeIt}${fresh}`;
}

/**
 * A54 ②③ (A33's message, by cause and source). The causes are told apart by grok's own words (measured 1.0.41, 1.0.44,
 * 1.0.70): an unknown profile ("sandbox profile resolve failed: Custom sandbox profile 'X' not found" — then the
 * deny-list sentence), bubblewrap missing ("bwrap exec failed: No such file or directory" — another exec failure, a
 * permission one say, is not "not installed": pre-merge review), a namespace bubblewrap could not make (stderr opening
 * with a `bwrap: ` line about the namespace — root and uid 1000 word it differently, both with "namespace"). A cause is
 * named only when those words name exactly one (Grok's falsification of the first version: any leading `bwrap:` line was
 * called a namespace refusal); anything else names no cause and points at rawStderrTail, as before. Order cannot decide.
 */
export function sandboxRefusalMessage(stderr: string, src: SandboxSources): string {
  const text = stderr || '';
  const unknownName = /sandbox profile resolve failed: custom sandbox profile '([^'\r\n]*)' not found/i.exec(text);
  const found: Array<'unknown' | 'missing' | 'namespace'> = [];
  if (unknownName) found.push('unknown');
  if (/bwrap exec failed: no such file or directory/i.test(text)) found.push('missing');
  if (/^\s*bwrap: [^\n]*namespace/i.test(text)) found.push('namespace');
  const cause = found.length === 1 ? found[0] : 'other';
  const reason = {
    unknown: ` 찾지 못한 프로필: ${shownProfile(unknownName?.[1]) === undefined ? '(이름 생략)' : `'${shownProfile(unknownName?.[1])}'`} — `
      + `내장 프로필(${KNOWN_SANDBOX_PROFILES.join('·')})이 아니고 sandbox.toml에도 정의돼 있지 않습니다.`,
    missing: ' 이 프로필은 deny 목록이 있어 Linux에서 bubblewrap이 필요한데, bubblewrap(bwrap)을 실행하지 못했습니다(설치돼 있지 않습니다).',
    namespace: ' bubblewrap이 새 namespace를 만들지 못했습니다 — 이 환경(권한 없는 컨테이너 등)이 namespace를 허용하지 않습니다.',
    other: ' 정확한 사유는 rawStderrTail에 있습니다.',
  }[cause];
  // A resume can take no other profile (§11), so for it the only way on with an unknown name is to define that name again.
  const enable = {
    unknown: src.resumed ? '그 이름을 sandbox.toml에 다시 정의하세요' : '그 이름을 sandbox.toml에 정의하거나 내장 프로필을 쓰세요',
    missing: '그 프로필로 돌리려면 bubblewrap을 설치하세요(`apt install -y bubblewrap`)',
    namespace: '그 프로필로 돌리려면 namespace를 허용하는 환경에서 실행하세요',
    other: '그 프로필을 적용할 수 있는 환경에서 실행하세요',
  }[cause];
  const env = shownProfile(src.env);
  const request = shownProfile(src.request);
  const source = src.request !== undefined
    ? (request === undefined ? ' 프로필은 요청의 `sandbox`에서 왔습니다.' : ` 프로필은 요청의 \`sandbox: "${request}"\`에서 왔습니다.`)
    : src.env !== undefined
      ? ` 요청은 \`sandbox\`를 넘기지 않았고, 프로필은 서버 환경변수 \`GROK_SANDBOX\`${env === undefined ? '' : `(값 "${env}")`}에서 `
        + '왔습니다 — grok이 스스로 읽습니다.'
      : src.resumed
        ? ' 요청도 `GROK_SANDBOX`도 프로필을 주지 않았으니 이어간 세션에 저장된 프로필입니다 — resume은 세션이 만들어진 프로필을 씁니다.'
        : ` 요청도 \`GROK_SANDBOX\`도 프로필을 주지 않았으니 grok 설정 파일${src.configPath === undefined ? '' : `(${src.configPath})`}의 `
          + '`[sandbox] profile`일 수 있습니다.';
  const remedy = src.resumed
    ? ' resume은 세션이 만들어진 프로필로만 이어갈 수 있어, 세션이 `off`로 만들어진 게 아니라면 `sandbox: "off"`로도 이어갈 수 없습니다 — '
      + `${enable}. 아니면 resume 없이 새 세션으로 시작하세요(새 세션에는 \`sandbox: "off"\`가 통합니다).`
    : ' `sandbox: "off"`를 넘기면 이 프로필 없이 돕니다(요청의 `sandbox`가 `GROK_SANDBOX`·config.toml을 이깁니다)'
      + (src.request === undefined && src.env !== undefined ? ' — 또는 `GROK_SANDBOX`를 지우고 이 MCP 서버를 다시 띄우세요(Claude Code라면 재시작)' : '')
      + (src.request === undefined && src.env === undefined ? ' — 또는 그 파일의 `[sandbox] profile`을 고치세요' : '')
      + `. ${enable}.`;
  return `grok이 샌드박스 프로필을 적용하지 못해 **시작을 거부**했습니다 (모델 호출 전이라 과금 없음).${reason}${source}${remedy}`;
}

/**
 * A55 — did grok refuse before it began? Its stderr OPENS with one of the startup refusals measured on 1.0.70: the
 * profile change of a resume, a config it could not load ("Error: Failed to load config"), no usable session ("Error: Not
 * signed in" — that ending also prints an error envelope on stdout, so stdout is not the test), and the sandbox refusals
 * (A33's words, here at the very start). In each the session's folder was left byte for byte as it was, and a resume that
 * did start grew its chat_history.jsonl (the second method). Never after the cap or a sign-in: a capped run may have
 * started and left partial edits, which the resume note must keep naming. Anchored like RESUME_PROFILE_MISMATCH — a
 * moved resume that started prints its relocation line first. Measured with Claude Code plugins installed too (grok
 * loads them, contract §14): nothing reached stderr ahead of these. The sandbox lines are A33's words for a refusal, its
 * fourth — `sandbox initialization failed`, not seen on 1.0.70 — included, so that for the measured shapes a message saying
 * grok refused to start does not sit beside one saying it worked in a folder. A33 itself matches four of its five words
 * anywhere in stderr, so a refusal printed after another line would still get both — not seen on 1.0.70 (pre-merge review).
 */
const STARTUP_REFUSALS = [
  RESUME_PROFILE_MISMATCH,
  /^\s*error: failed to load config\b/i,
  /^\s*error: not signed in\b/i,
  /^\s*error: this sandbox could not enforce\b/i,
  /^\s*error: sandbox profile resolve failed\b/i,
  /^\s*bwrap: /i,
  /^\s*(?:error:\s*)?sandbox initialization failed\b/i,
];

/** Pure (A55): stderr opens with a startup refusal, and neither the cap nor a sign-in ended the run. */
export function refusedBeforeStart(r: { stderr: string; timedOut: boolean; signInStarted?: boolean }): boolean {
  if (r.timedOut || r.signInStarted) return false;
  return STARTUP_REFUSALS.some((re) => re.test(r.stderr || ''));
}

/** Pure: does combined text look like an auth failure (non-timeout paths). */
export function looksLikeAuthFailure(...chunks: string[]): boolean {
  const text = chunks.filter(Boolean).join('\n');
  if (!text) return false;
  return AUTH_ERROR_SIGNALS.some((re) => re.test(text))
    || DEVICE_AUTH_SIGNALS.some((re) => re.test(text));
}

/** Pure: timed-out run reclassifies to auth only on device-flow markers in stderr. */
export function isTimedOutDeviceAuth(stderr: string): boolean {
  return DEVICE_AUTH_SIGNALS.some((re) => re.test(stderr || ''));
}

/** `env` is the server's own: it says where a login has to land (A122 — signInAdvice). */
export function authNeededMessage(
  mode: AuthMode, opts?: { timedOutDeviceFlow?: boolean }, env: NodeJS.ProcessEnv = process.env,
): string {
  if (mode === 'subscription') {
    return `구독 세션 인증이 필요/만료됐습니다${opts?.timedOutDeviceFlow ? ' (grok이 재로그인을 기다리다 타임아웃)' : ''}. ${signInAdvice(env).text}`;
  }
  return 'API 인증에 실패했습니다. `XAI_API_KEY`가 유효한지 확인하세요.';
}

/**
 * A68: the run ended because grok began an interactive browser sign-in (sign-in-watch.ts) and the wrapper stopped it.
 * The window grok opened may still be on screen; signing in there completes nothing — the grok that would have received
 * the callback is gone — so the advice is the usual terminal login.
 */
export function signInStartedMessage(mode: AuthMode): string {
  return 'grok이 인증에 실패해 브라우저 로그인을 시작했으므로 래퍼가 기다리지 않고 grok을 멈췄습니다 — 브라우저에 로그인 창이 '
    + `열렸을 수 있으며, 그 창에서 로그인해도 이 실행은 이어지지 않으니 닫아도 됩니다. ${authNeededMessage(mode)}`;
}

// docs/09 §4 J (owner, 2026-11-05: recognise it and say what it means) — xAI refusing a model turn for payment, HTTP 402.
// MEASURED 2026-11-29 on grok 1.0.92 (win32, quota 0, a loopback answering the model turn 402 — test/payment-402-fixtures.ts):
// - grok exits 1 with an error envelope. Its message is grok's own line `API error (status 402 Payment Required): <the
//   server's words>`, inside an `Internal error: {…, "http_status": 402}` block.
// - stderr carries the same block after `Error: `; with `-p` and no output format, stderr only.
// - The words were xAI's own on 2026-11-04: "Grok Build usage balance exhausted", for four subscription delegations
//   (grok 1.0.70).
// Read only from a run that FAILED — its error envelope's text and its stderr — never from a completed run's summary,
// which can quote anything (a task about HTTP status codes). The match is on grok's own line, so prose that merely
// mentions 402 does not match.
//
// Bounded on purpose. The first version's `[^)]*` rescanned to the end of the input from every "API error (status 402"
// that no ")" follows: quadratic, 4 s on 440 000 characters (pre-merge review, measured; the stderr cap is 1 MB). grok's
// status text is two words, so 100 characters is room to spare. The words are read across escaped quotes (`\"` inside
// the inner JSON), up to 2000 units (a unit is one character or one escape pair — longer words are cut there, never inside
// an escape), and each escape loses its backslash (`\"` reads as `"`, `\n` as `n`: a JSON decode it is not, and the
// effect is only on the quoted words). The two alternatives cannot match the same character, so this stays linear.
const PAYMENT_LINE_RE = /API error \(status 402\b[^)\n]{0,100}\):((?:[^"\\\n]|\\.){0,2000})/;
const PAYMENT_STATUS_RE = /"http_status":\s{0,20}402\b/;

/** Pure: the words grok's 402 line quotes — `''` when only the status is there — or undefined when there is none. */
export function paymentRequiredReason(...chunks: string[]): string | undefined {
  const text = chunks.filter(Boolean).join('\n');
  const line = PAYMENT_LINE_RE.exec(text);
  if (line) return line[1].replace(/\\(.)/g, '$1').trim();
  return PAYMENT_STATUS_RE.test(text) ? '' : undefined;
}

/** `s` without its trailing dots and whitespace — a loop: an end-anchored regex for this is quadratic (as in A59). */
function trimEndDotsAndSpace(s: string): string {
  let end = s.length;
  while (end > 0 && (s[end - 1] === '.' || /\s/.test(s[end - 1]))) end -= 1;
  return s.slice(0, end);
}

/**
 * The guidance for a 402, quoting the words grok's line carried.
 * - "The usage is exhausted" only when those words say so. Otherwise it says the model API refused for payment.
 * - "Not metered" only in subscription mode, and only about what buildGrokEnv guarantees: the env's two metered keys
 *   (XAI_API_KEY, GROK_CODE_XAI_API_KEY) never reach grok there. A config.toml model key is billingCaveat's to report;
 *   the server adds PAYMENT_CAVEAT_NOTE when the same response carries one (pre-merge review's MAJOR).
 * - In api mode the request may have used either credential, so the message claims neither that the subscription's
 *   usage ran out nor that nothing was metered.
 */
export function paymentRequiredMessage(mode: AuthMode, reason: string): string {
  const shown = trimEndDotsAndSpace(reason);
  const words = shown ? ` — "${shown}"` : '';
  if (mode === 'subscription') {
    const head = /usage balance exhausted/i.test(reason)
      ? `구독의 Grok Build 사용량이 소진됐습니다(HTTP 402${words}). 사용량이 돌아올 때까지 다시 시도해도 같습니다.`
      : `요청을 받은 모델 API가 HTTP 402(Payment Required)로 거절했습니다${words}. 구독의 사용량·결제 상태가 바뀔 때까지 다시 시도해도 같을 가능성이 큽니다.`;
    return `${head} env의 종량제 키(XAI_API_KEY·GROK_CODE_XAI_API_KEY)로 넘어가지 않았습니다 — 구독 모드는 그 둘을 grok에 넘기지 않습니다.`;
  }
  return `요청을 받은 모델 API가 HTTP 402(Payment Required)로 거절했습니다${words}. 그대로 다시 시도해도 같을 가능성이 큽니다 — `
    + '이 요청이 쓴 자격증명(구독 세션이나 API 키)의 사용량·결제 상태를 확인하세요.';
}

/**
 * Added to the 402 guidance by the server (runAndRecord) when the same response carries billingCaveat: grok's config
 * gives some model its own key, or could not be checked, and grok uses such a key before the subscription session
 * (contract §10). A run on such a model may have been refused on that key's account — so the note also says the opening
 * "구독" judgement may not hold then (the pre-merge re-check: without that, the note contradicted the opening sentence).
 */
export const PAYMENT_CAVEAT_NOTE = '다만 이 응답의 billingCaveat대로 grok 설정이 어떤 모델에 자체 키를 주거나 그 설정을 확인하지 못했다면, '
  + '이 실행이 그 모델로 돌았을 때는 위의 "구독" 판단이 맞지 않을 수 있습니다 — 이 402는 그 키의 계정에서 왔을 수 있습니다.';

// docs/09 §4 J (owner, 2026-12-21: say what a 429 is, as the 402) — xAI refusing a model turn as rate limited, HTTP 429.
// THE REAL CASE: two subscription delegations on 2026-12-21 (grok 1.0.116, win32). grok's own log recorded the refusal as
// `API error (status 429 Too Many Requests): resource-exhausted: The model is currently at capacity …`, kind
// `rate_limited`. What grok PRINTED — the error envelope and stderr — kept xAI's code and words but not the status, and
// cut the middle of the words to "f...e".
// MEASURED the same day, quota 0 (test/rate-limit-429-fixtures.ts — a loopback answered the model turn 429; grok sent the
// turn four times, then exited 1):
// - {"code":"resource-exhausted","error":…} printed `resource-exhausted: <words>` — the real case, word for word;
// - a body that is not JSON printed grok's own `Request failed (HTTP 429).`;
// - {"error":"Too many requests"} printed the words alone. Nothing there says 429, so it is not named: the run keeps
//   grok's words, as before.
// Unlike the 402, grok printed no `API error (status 429 …)` line and no `"http_status": 429`. Both are read anyway, as
// grok's own status line in the form it prints a 402 and a 404 in, so a grok that prints a 429 that way is named too.
// Read only from a FAILED run, as the 402 is. xAI's code and grok's words must start a line, or follow grok's `Error: `
// there (as stderr carries them; the envelope's text is read the same way). Inside another status's block
// (`API error (status 500 …): resource-exhausted: …`) they are that status's, and prose that quotes them mid-line is not
// grok's report.
// Bounded and linear: each pattern starts at a line start or a fixed literal and reads at most 2000 characters on.
const RATE_LIMIT_LINE_RE = /API error \(status 429\b[^)\n]{0,100}\):((?:[^"\\\n]|\\.){0,2000})/;
const RATE_LIMIT_STATUS_RE = /"http_status":\s{0,20}429\b/;
const RESOURCE_EXHAUSTED_RE = /(?:^|\n)(?:Error: )?(resource-exhausted:[^\n]{0,2000})/i;
const REQUEST_FAILED_429_RE = /(?:^|\n)(?:Error: )?Request failed \(HTTP 429\)/;
/** grok's own fixed words for a 429 whose body is not JSON — they never name a wait. */
const GROK_429_WORDS = 'Request failed (HTTP 429).';

/**
 * Pure: the words a 429 refusal carried — xAI's code with its words, grok's own words, or `''` when only the status is
 * there — or undefined when the text shows none.
 */
export function rateLimitedReason(...chunks: string[]): string | undefined {
  const text = chunks.filter(Boolean).join('\n');
  const line = RATE_LIMIT_LINE_RE.exec(text);
  if (line) return line[1].replace(/\\(.)/g, '$1').trim();
  const code = RESOURCE_EXHAUSTED_RE.exec(text);
  if (code) return code[1].slice(0, 2000).trim();
  if (REQUEST_FAILED_429_RE.test(text)) return GROK_429_WORDS;
  return RATE_LIMIT_STATUS_RE.test(text) ? '' : undefined;
}

/**
 * The guidance for a 429, quoting the words it carried.
 * - "Over capacity" only when the words say "at capacity"; otherwise a rate limit or capacity refusal from "the API that
 *   took the request" — grok_cli reads every failed run, and grok prints `Request failed (HTTP 429)` for a request that
 *   was not the model's too, so the general head does not say "model" (pre-merge review, NIT).
 * - Wait before retrying: an immediate retry is likely to get the same answer. Minutes only for an over-capacity refusal
 *   — xAI's own words for it say "try again in a few minutes" (grok's log; grok's print cut that part). Any other 429 may
 *   name a wait of its own ("resets in 5 hours"), so the message defers to the quoted words instead of contradicting them
 *   (pre-merge review, MINOR) — unless they are none, or grok's own fixed words, which never name one (re-check, NIT).
 *   It names no number of retries grok made — that is grok's to change.
 * - "Not metered" as the 402's: only in subscription mode, and only about the env's two metered keys (buildGrokEnv).
 *   A config.toml model key is billingCaveat's to report; the server adds RATE_LIMIT_CAVEAT_NOTE beside one.
 */
export function rateLimitedMessage(mode: AuthMode, reason: string): string {
  const shown = trimEndDotsAndSpace(reason);
  const words = shown ? ` — "${shown}"` : '';
  const capacity = /at capacity/i.test(reason);
  const head = capacity
    ? `요청을 받은 모델 API가 용량을 넘어 이 요청을 거절했습니다(rate limit${words}).`
    : `요청을 받은 API가 요청 한도·용량 초과(rate limit)로 이 요청을 거절했습니다${words}.`;
  const wait = capacity
    ? ' 곧바로 다시 보내면 같은 답일 가능성이 크니, 몇 분 기다린 뒤에 다시 시도하세요.'
    : shown && reason !== GROK_429_WORDS
      ? ' 곧바로 다시 보내면 같은 답일 가능성이 크니, 기다린 뒤에 다시 시도하세요 — 따옴표 안의 말이 기다릴 시간을 말하면 그만큼 기다리세요.'
      : ' 곧바로 다시 보내면 같은 답일 가능성이 크니, 기다린 뒤에 다시 시도하세요.';
  if (mode === 'subscription') {
    return `${head}${wait} env의 종량제 키(XAI_API_KEY·GROK_CODE_XAI_API_KEY)로 넘어가지 않았습니다 — 구독 모드는 그 둘을 grok에 넘기지 않습니다.`;
  }
  return `${head}${wait} 계속되면 이 요청이 쓴 자격증명(구독 세션이나 API 키)의 요청 한도를 확인하세요.`;
}

/**
 * Added to the 429 guidance by the server beside billingCaveat, as PAYMENT_CAVEAT_NOTE is to the 402's. Neutral between
 * an over-capacity refusal and an account limit — capacity is not an account's limit (pre-merge review, NIT).
 */
export const RATE_LIMIT_CAVEAT_NOTE = '다만 이 응답의 billingCaveat대로 grok 설정이 어떤 모델에 자체 키를 주거나 그 설정을 확인하지 못했다면, '
  + '이 실행이 그 모델로 돌았을 때는 이 거절이 구독 세션이 아니라 그 키로 보낸 요청에 대한 것이었을 수 있습니다.';

export type ModelRefusal = { paymentRequired: true; message: string } | { rateLimited: true; message: string };

/**
 * The fields for a failed run the model API refused, read from the text given: the 402's, else the 429's, else
 * undefined. The 402 first: its status line is explicit, while the 429 is mostly read from xAI's code and words.
 */
export function modelRefusal(mode: AuthMode, ...chunks: string[]): ModelRefusal | undefined {
  const payment = paymentRequiredReason(...chunks);
  if (payment !== undefined) return { paymentRequired: true, message: paymentRequiredMessage(mode, payment) };
  const limit = rateLimitedReason(...chunks);
  if (limit !== undefined) return { rateLimited: true, message: rateLimitedMessage(mode, limit) };
  return undefined;
}

/**
 * Added by the server (runAndRecord) to an auth_error marked credentialRefused when the same response carries
 * billingCaveat, as the 402 note is. A85 (docs/10 B7 — MEASURED 2026-11-29 in the owner's real session: grok 1.0.92, a
 * container-only login, a relay in front of xAI's API): with a fake key on the run's model in config.toml, the turn
 * carrying that key got 401 ("Invalid or expired credentials … upstream=PermissionDenied"), while the title request of the
 * same run went out on the session and got 200 — the session was fine, and "grok login" alone sent the user the wrong way.
 * grok's own text said "Your session is still signed in … no need to run /login", with "Auth: Oidc" in its diagnostics
 * although the refused request carried the key.
 * The note claims "may" only: the wrapper does not see which credential grok sent. It speaks for a run on that model, as
 * the 402 note does: a key on a model the run did not use ended no run in auth_error (B10 — the title request it rode on was
 * refused, and the run completed). An inherited key is the provider table's, not the model's (the pre-merge review).
 */
export const AUTH_CAVEAT_NOTE = '다만 이 응답의 billingCaveat대로 grok 설정이 어떤 모델에 자체 키를 주거나 그 설정을 확인하지 못했다면, '
  + '이 실행이 그 모델로 돌았을 때는 거부된 자격증명이 구독 세션이 아니라 그 키일 수 있습니다 — grok은 그 키를 세션보다 먼저 씁니다. '
  + '`grok login` 전에 그 키(그 모델 절의 api_key·env_key, 물려받은 키면 [model_providers."…"]의 키)가 맞는지 먼저 확인하세요.';

export interface SpawnResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  // True when the process could not be started at all (ENOENT/EACCES/bad cwd), as
  // opposed to a normal exit — lets runDelegate give an actionable message.
  spawnError?: boolean;
  // True when the read stopped at the exit grace before stdout ended — something grok started still held it (A41):
  // the output may end mid-text. Absent when stdout reached its end.
  cutShort?: boolean;
  // A68: true when grok's log said this grok began an interactive sign-in and the run was stopped there (not by the cap —
  // `timedOut` stays false). Absent otherwise.
  signInStarted?: boolean;
  // A106: true when the caller's signal ended the run — not the cap (`timedOut` stays false). Absent otherwise.
  stopped?: boolean;
}

export type SpawnFn = (
  args: string[], cwd: string, env: NodeJS.ProcessEnv, timeoutMs: number, signal?: AbortSignal,
) => Promise<SpawnResult>;

export type GitChangedFilesFn = (cwd: string) => string[] | Promise<string[]>;
export type DirExistsFn = (cwd: string) => boolean;
/** Hash of the working tree's dirty state, or null when it cannot be determined. */
export type GitDirtyFingerprintFn = (cwd: string) => Promise<string | null>;
/** A32: current commit id, or null when there is no repo/HEAD to read. */
export type GitHeadFn = (cwd: string) => Promise<string | null>;

export interface DelegateDeps {
  spawn?: SpawnFn;
  /** A106: aborts when the caller withdraws the call or goes away; grok is stopped then. */
  signal?: AbortSignal;
  /** A3: where grok keeps its sessions, so a resume that relocates the work can be seen. */
  sessionsIndex?: SessionsIndex;
  gitChangedFiles?: GitChangedFilesFn;
  gitDirtyFingerprint?: GitDirtyFingerprintFn;
  gitHead?: GitHeadFn;
  dirExists?: DirExistsFn;
  env?: NodeJS.ProcessEnv;
  createWorktree?: (cwd: string) => Promise<DelegationWorktree>;
  /** Injected for tests; defaults to `process.platform`. Asked only by the working-folder check (residual plan 2b). */
  platform?: NodeJS.Platform;
}

// A3 (docs/10, MEASURED 2026-09-05): `--resume` OVERRIDES `--cwd`. A delegation asking for dirA
// while resuming a session born in dirB wrote a.txt into dirB and came back `completed` with
// `filesChanged: []` — the caller was told nothing, and the history row said dirA.
//
// grok keeps sessions at <grokHome>/sessions/<url-encoded cwd>/<sessionId>, so the owning
// directory is recoverable. This reads a layout this repo does NOT own and grok updates itself
// (1.0.5 -> 1.0.13 mid-session, measured), so every failure here must yield NO claim rather than a
// wrong one: an unreadable or renamed layout simply restores the old, silent behaviour.
export interface SessionsIndex {
  /** Raw (still url-encoded) directory names under <grokHome>/sessions. */
  listSessionDirs: () => string[];
  sessionDirHasId: (encodedDir: string, sessionId: string) => boolean;
  /** A59: the session's own folder on disk. An index without it makes no claim about what grok did with a prompt. */
  sessionFolder?: (encodedDir: string, sessionId: string) => string;
  /**
   * A69: the cwd grok writes to `<dir>/.cwd` when the url-encoded cwd topped 255 bytes and grok named
   * the dir `<slug>-<16hex>` instead (contract §12). Undefined when there is no readable, absolute cwd
   * there. The index owns this fs read (regular file, size cap) so resolveSessionCwd stays pure and mockable.
   */
  readLongNameCwd?: (encodedDir: string) => string | undefined;
}

// A69 (contract §12): beside a `<slug>-<16hex>` session dir grok writes the real cwd to `.cwd` in
// UTF-8. Read it defensively — a regular file within a sane size, absolute once a trailing newline is
// dropped — else make no claim. This reads a layout grok owns, so any surprise yields undefined, never
// a wrong directory. A path cannot contain a newline, so stripping trailing ones is loss-free.
const DOT_CWD_MAX_BYTES = 8192;
function readLongNameCwdFile(path: string): string | undefined {
  try {
    const st = lstatSync(path);
    if (!st.isFile() || st.size > DOT_CWD_MAX_BYTES) return undefined;
    const cwd = readFileSync(path, 'utf8').replace(/[\r\n]+$/, '');
    return win32.isAbsolute(cwd) ? cwd : undefined;
  } catch {
    return undefined;
  }
}

// `baseDir` is the folder grok runs in: a relative GROK_HOME — sessions included — resolves there
// (A35, measured on 1.0.41). Without it the old behaviour stands.
export function defaultSessionsIndex(env: NodeJS.ProcessEnv = process.env, baseDir?: string): SessionsIndex {
  const root = join(baseDir === undefined ? grokHome(env) : grokHomeFor(env, baseDir), 'sessions');
  return {
    listSessionDirs: () => {
      try { return readdirSync(root); } catch { return []; }
    },
    sessionDirHasId: (dir, id) => {
      try { return existsSync(join(root, dir, id)); } catch { return false; }
    },
    sessionFolder: (dir, id) => join(root, dir, id),
    readLongNameCwd: (dir) => readLongNameCwdFile(join(root, dir, '.cwd')),
  };
}

/** The raw (still encoded) name of the directory holding a session, or undefined. */
function findSessionDir(sessionId: string | undefined, index: SessionsIndex): string | undefined {
  if (!sessionId) return undefined;
  return index.listSessionDirs().find((dir) => index.sessionDirHasId(dir, sessionId));
}

/** The directory a session belongs to, or undefined when it cannot be established. */
export function resolveSessionCwd(sessionId: string | undefined, index: SessionsIndex): string | undefined {
  const dir = findSessionDir(sessionId, index);
  if (dir === undefined) return undefined;
  let decoded: string;
  try { decoded = decodeURIComponent(dir); } catch { return undefined; }
  // A normal session dir name is encodeURIComponent(cwd), so the decode IS the cwd. A69 (contract
  // §12): once that encoding tops 255 bytes grok names the dir `<slug>-<16hex>` and stores the cwd in
  // `<dir>/.cwd` instead. The slug-hash is not a path, so the decode is not absolute — then read
  // `.cwd`; a missing/unreadable/non-absolute one makes no claim, never the slug (which v0.2.45
  // reported as the cwd, falsely saying grok worked there). The test is `win32.isAbsolute` because its
  // rule is a superset of posix's (a leading `/` counts too), so a real cwd of either flavour is taken
  // as a cwd on either host, while the slug — absolute on neither — still falls through to `.cwd`.
  if (win32.isAbsolute(decoded)) return decoded;
  return index.readLongNameCwd?.(dir);
}

/**
 * Same directory, however it was spelled. The request goes out with forward slashes and grok
 * stores backslashes, so a raw string compare would call every Windows resume a relocation.
 */
export function sameDirectory(a: string, b: string): boolean {
  return normalizeCwd(a) === normalizeCwd(b);
}
export function billingFor(mode: AuthMode): Billing {
  return mode === 'api' ? 'metered_api' : 'subscription';
}

/**
 * Caps for the subprocess output defaultSpawn accumulates in memory. It buffers the whole
 * stream, so an unbounded run (a huge `grok export`, a `--debug` flood through grok_cli) grows
 * the MCP server heap until V8 throws inside the 'data' handler and takes the server with it.
 * The execFileAsync siblings in this file and in worktree.ts already bound themselves at 16MB;
 * these match that convention.
 */
export const STDOUT_CAP_BYTES = 16 * 1024 * 1024;
// Only the last 500-1000 chars of stderr are ever surfaced (rawStderrTail), so 1MB is generous.
export const STDERR_CAP_BYTES = 1024 * 1024;

/**
 * Append `chunk` to `buf` without letting it pass `limit`.
 * `head` keeps the earliest bytes — stdout carries the result JSON, and a small valid object
 * must survive intact no matter what follows it.
 * `tail` keeps the latest bytes — only the end of stderr is ever read.
 */
export function appendBounded(
  buf: string,
  chunk: string,
  limit: number,
  keep: 'head' | 'tail',
): string {
  if (!chunk) return buf;
  if (keep === 'tail') {
    const joined = buf + chunk;
    return joined.length > limit ? joined.slice(-limit) : joined;
  }
  if (buf.length >= limit) return buf;
  const room = limit - buf.length;
  return buf + (chunk.length > room ? chunk.slice(0, room) : chunk);
}
/** A46: the longest delay a Node timer holds — beyond it the delay silently becomes 1 ms. */
export const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * A41: once grok itself has EXITED, how long its descendants may keep our pipes open. The call used
 * to settle on 'close' — every holder of grok's stdout/stderr gone — so a grandchild grok left behind
 * held a 2 s cap open for 8.1 s (measured) and turned a clean exit into `timedOut`; on win32, where the
 * cap kills grok alone, for as long as the grandchild lived. Output grok wrote before exiting is
 * already in the pipe and is read during this grace.
 */
export const EXIT_GRACE_MS = 2_000;

/** What a bounded run watches besides its own pipes (A68). */
export interface SpawnWatch {
  /** grok's log file — when a line in it says THIS grok began an interactive sign-in, the run is stopped there. */
  signInLog?: string;
  /** How often that file is read (tests pass a short one). */
  pollMs?: number;
  /** A106: the caller's own word that the run is no longer wanted. */
  signal?: AbortSignal;
}

/** The bounded subprocess runner behind `defaultSpawn`; the command is a parameter so tests can run it. */
export function spawnBounded(
  command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, timeoutMs: number,
  graceMs: number = EXIT_GRACE_MS, watch: SpawnWatch = {},
): Promise<SpawnResult> {
  return new Promise((resolve) => {
    if (watch.signal?.aborted) {
      resolve({ code: null, stdout: '', stderr: '', timedOut: false, stopped: true });
      return;
    }
    // A68: the watch takes the log's size BEFORE the spawn, so the line grok writes cannot be behind its starting point.
    // Once grok has exited its pid is no longer matched — win32 reuses pids, and the exit grace runs on (pre-merge review).
    let signInStarted = false;
    let onSignIn = () => {};
    const signIn = watch.signInLog
      ? startSignInWatch(watch.signInLog, () => (exitCode === undefined ? child?.pid : undefined), () => onSignIn(), watch.pollMs)
      : undefined;
    // detached (POSIX) makes grok a process-group leader so a timeout can kill its
    // whole subtree (git/LSP/sub-agents), not just the grok PID leaving orphans.
    // stdin is /dev/null on purpose: this wrapper is headless-only (prompts arrive as
    // --single=/--prompt-file argv), and a live stdin pipe turns any grok confirmation prompt into
    // a wait for input that nothing will ever write — measured on 1.0.5 and re-measured on
    // 1.0.13 (2026-09-03) under an isolated GROK_HOME: `memory clear` without -y sat on
    // "Are you sure? [y/N]" until the 10 s cap killed it, having cleared nothing. With stdin
    // at EOF the same run printed the prompt then "Cancelled." and exited 0 in ~1 s, leaving
    // the file in place — an unguarded prompt fails fast instead of hanging.
    let child: ChildProcess;
    try {
      child = spawn(command, args, {
        cwd, env,
        detached: process.platform !== 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      // A39: spawn THROWS, instead of emitting 'error', for ENAMETOOLONG / E2BIG and for a NUL in an
      // argument — measured: a 40,000-char prompt on win32 left the promise rejected past every
      // classification, and the caller got a bare "spawn ENAMETOOLONG" with no mode or billing.
      signIn?.stop();
      resolve({ code: -1, stdout: '', stderr: e instanceof Error ? e.message : String(e), timedOut: false, spawnError: true });
      return;
    }
    const { stdout: outPipe, stderr: errPipe } = child;
    if (!outPipe || !errPipe) {
      // Out of file descriptors (EMFILE) spawn neither throws nor starts: it returns a child with NO
      // pipes and emits 'error' on the next tick. Nothing may touch the pipes, and that 'error' needs a
      // listener — without one it ended the whole server (pre-merge review, measured under `ulimit -n`).
      let reason = 'grok could not be started: no stdio pipes';
      child.on('error', (err) => { reason = err.message; });
      signIn?.stop();
      setImmediate(() => resolve({ code: -1, stdout: '', stderr: reason, timedOut: false, spawnError: true }));
      return;
    }
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let started = false;
    let settled = false;
    let stopped = false;
    let exitCode: number | null | undefined;
    let grace: NodeJS.Timeout | undefined;
    // setEncoding routes chunks through a StringDecoder that buffers partial multi-byte
    // UTF-8 across 'data' events, so CJK/emoji spanning a chunk boundary is not garbled.
    outPipe.setEncoding('utf8');
    errPipe.setEncoding('utf8');
    // The child's own events report every outcome; a pipe's 'error' adds nothing but must be heard.
    // Measured (re-review, win32): with an existing cwd of 260+ characters the child emits ENOENT and its
    // pipes then emit ENOTCONN — unheard, that 'error' ended the whole MCP server.
    outPipe.on('error', () => { /* reported through the child */ });
    errPipe.on('error', () => { /* reported through the child */ });
    const killTree = () => {
      try {
        if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch {
        try { child.kill('SIGKILL'); } catch { /* already gone */ }
      }
    };
    const settle = (result: SpawnResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (grace) clearTimeout(grace);
      signIn?.stop();
      watch.signal?.removeEventListener('abort', onAbort);
      resolve({ ...result, ...(signInStarted ? { signInStarted: true } : {}), ...(stopped ? { stopped: true } : {}) });
    };
    // Once grok has exited — or the cap has fired — the call ends within `graceMs` whatever still holds
    // the pipes: descendants are taken down as the cap would have (POSIX; win32 reaches grok alone —
    // the documented limit), then reading stops. Started from the cap too, so a kill that FAILS (the
    // 'error' after start is ignored below) cannot leave the call waiting for an exit that never comes.
    const startGrace = (code: number | null) => {
      if (grace) return;
      grace = setTimeout(() => {
        // Stdout read to its end before now is whole, whatever still holds stderr (round 22: a grandchild holding
        // only stderr had a whole output marked cut short) — unless the cap killed grok, which `timedOut` says.
        const stdoutEnded = outPipe.readableEnded;
        killTree();
        outPipe.destroy();
        errPipe.destroy();
        // Otherwise what was read may end mid-text — a descendant can be printing when the grace runs out (v0.2.36
        // pre-merge review, round 21: grok_cli recorded 17 of 30 characters of a key as a run's summary).
        settle({ code: exitCode === undefined ? code : exitCode, stdout, stderr, timedOut, ...(stdoutEnded ? {} : { cutShort: true }) });
      }, graceMs);
    };
    const timer = setTimeout(() => { timedOut = true; killTree(); startGrace(null); }, Math.min(timeoutMs, MAX_TIMEOUT_MS));
    // A68: stopped where the cap would stop it, without the cap's verdict — grok was not slow, it was waiting for a person.
    // The cap is cleared so `timedOut` keeps meaning "the cap fired". On win32 this ends grok alone (the documented limit
    // above): a browser grok opened stays, and if it holds the pipes the grace ends the read (measured: the throwaway-profile
    // Chrome grok 1.0.62 launched held them until it was closed).
    onSignIn = () => {
      if (settled || signInStarted || stopped) return;
      signInStarted = true;
      clearTimeout(timer);
      killTree();
      startGrace(null);
    };
    // A106: stopped where the cap would stop it, and only while grok runs: once it has exited or another stop has begun, the
    // run keeps the ending it earned, and its pid may already belong to another process.
    const onAbort = () => {
      if (settled || timedOut || signInStarted || exitCode !== undefined) return;
      stopped = true;
      clearTimeout(timer);
      killTree();
      startGrace(null);
    };
    watch.signal?.addEventListener('abort', onAbort, { once: true });
    outPipe.on('data', (d) => { stdout = appendBounded(stdout, String(d), STDOUT_CAP_BYTES, 'head'); });
    errPipe.on('data', (d) => { stderr = appendBounded(stderr, String(d), STDERR_CAP_BYTES, 'tail'); });
    child.on('spawn', () => { started = true; });
    child.on('exit', (code) => {
      exitCode = code;
      clearTimeout(timer); // grok is gone: nothing left for the cap to kill, and it did not time out
      startGrace(code);
    });
    child.on('close', (code) => settle({ code: exitCode === undefined ? code : exitCode, stdout, stderr, timedOut }));
    child.on('error', (err) => {
      // 'error' also fires when a KILL fails; only a process that never started is a spawn error.
      if (started) return;
      settle({ code: -1, stdout, stderr: stderr || err.message, timedOut, spawnError: true });
    });
  });
}

export const defaultSpawn: SpawnFn = (args, cwd, env, timeoutMs, signal) => spawnBounded('grok', args, cwd, env, timeoutMs,
  EXIT_GRACE_MS, { ...defaultSpawnWatch(env, cwd), signal });

/**
 * A68: what a production run watches — the log of the grok this spawn starts, its home asked for the spawn folder as
 * the rest of the wrapper asks (A35·A36). No log when the home cannot be named; then nothing is watched and the run ends
 * as it did before A68. A `grok_cli` run whose `--cwd` moves a relative GROK_HOME is watched in the wrong log — it ends at
 * its cap, as before.
 */
export function defaultSpawnWatch(env: NodeJS.ProcessEnv, cwd: string): SpawnWatch {
  try { return { signInLog: signInLogForRun(env, cwd) }; } catch { return {}; }
}

/**
 * Round 3: on Windows a start from a working folder of 259 or more characters fails, and Node reports it as
 * `spawn grok ENOENT` — "not found": grok_cli said to check the install or PATH, and delegate passed on the
 * bare `spawn grok ENOENT`. Measured with node itself, spawnBounded and spawnSync alike: 258 characters
 * start, 259 do not. From 260 the pipes also emitted ENOTCONN, which ended the server until round 2 heard it.
 */
export const WIN32_CWD_MAX = 258;
// A plain UNC folder (`\\server\share\…`) fails from 259 like a drive path. An extended-length `\\?\` folder
// fails at exactly 259 characters, prefix counted, and from 260 when its 8.3 short form is 259 or more — so on a
// volume without short names, from 259 like a drive path (round 6, every length from 250 to 272 probed three times
// on two volumes; round 4's samples — 254, 260–265 and 274 — all started on C:, a volume with short names, and never
// tried 259, and round 5's "never under 259 without the prefix" was one folder shape whose short name happened to
// save the prefix's four characters). Node cannot read the short form, so from 259 a `\\?\` folder gets a hint
// that names both causes.
const EXTENDED_PATH = '\\\\?\\';

/**
 * The code of a start that failed, read from Node's fixed wording: `spawn <file> <CODE>` when the failure comes as
 * an 'error' event (ENOENT, EACCES, EAGAIN, EMFILE, ENFILE), `spawn <CODE>` when spawn throws it (EPERM, EFTYPE,
 * UNKNOWN, ELOOP, ENAMETOOLONG, E2BIG, …). Anything else has no code, and its text is not searched for one: a NUL
 * in an argument is a TypeError that QUOTES the argument, and a prompt about "the ENOENT in loader.ts" from a long
 * folder got the long-folder hint (round 7; an argument holding "EACCES" read as the install in grok_cli).
 */
export function spawnErrorCode(stderr: string): string | undefined {
  return /^spawn (?:\S+ )?([A-Z][A-Z0-9]*)$/.exec(stderr.trim())?.[1];
}

export function longCwdHint(cwd: string, stderr: string, platform: NodeJS.Platform = process.platform): string | undefined {
  if (platform !== 'win32' || cwd.length <= WIN32_CWD_MAX || spawnErrorCode(stderr) !== 'ENOENT') return undefined;
  if (cwd.startsWith(EXTENDED_PATH)) {
    return `작업 폴더 경로가 ${cwd.length}자입니다 — Windows는 \\\\?\\ 경로도 ${WIN32_CWD_MAX + 1}자에서, 그보다 길면 짧은(8.3) `
      + `이름이 ${WIN32_CWD_MAX + 1}자 이상일 때 프로세스를 시작하지 못하고, 그 실패를 ENOENT로 알립니다. `
      + 'grok 설치/PATH가 맞다면 더 짧은 경로에서 실행하세요.';
  }
  return `작업 폴더 경로가 ${cwd.length}자입니다 — Windows는 ${WIN32_CWD_MAX + 1}자 이상인 작업 폴더에서 프로세스를 `
    + '시작하지 못하고, 그 실패를 ENOENT로 알립니다. 더 짧은 경로에서 실행하세요.';
}

function startFailureMessage(cwd: string, stderr: string): string {
  return `Grok Build 프로세스를 시작할 수 없습니다: ${longCwdHint(cwd, stderr) ?? stderr}`.trim();
}

// The parser lives in git-porcelain.ts (shared with worktree.ts); re-exported here because this
// module is where callers and tests have always found it.
export { parsePorcelain };

export const defaultGitChangedFiles: GitChangedFilesFn = async (cwd) => {
  try {
    // -uall, not git's default: without it an untracked DIRECTORY collapses to one `?? dir/`
    // entry, so every file grok creates inside a new directory is invisible here. Worse, once
    // that directory is in the before-snapshot too, before and after are byte-identical and the
    // diff reports nothing changed — and since this plugin never commits, the directory stays
    // untracked for every follow-up delegation into the same cwd.
    const { stdout } = await execFileAsync(
      'git',
      ['-C', cwd, ...STATUS_ARGS],
      { encoding: 'utf8', timeout: 10_000, maxBuffer: 16 * 1024 * 1024 },
    );
    return parsePorcelain(stdout as string);
  } catch {
    return []; // not a git repo, git unavailable, timeout, or huge output
  }
};

/**
 * A42: how much of the untracked set one fingerprint reads. EVERY untracked file is `lstat`ed — its size
 * and mtime go into the hash — and the first UNTRACKED_HASH_MAX_FILES (in listing order) also have their
 * CONTENT read while the byte budget lasts. So a rewrite anywhere is seen through size or mtime; within
 * the first files and the budget it is seen even when size and mtime are put back. What is left unseen
 * (round 3 measured each): past the first files or the budget, a rewrite of the same size whose mtime was
 * restored (or fell in the same tick of a coarse clock); a write THROUGH an untracked symlink (the link is
 * hashed, not what it points at); an edit below the top of an untracked nested repo (git lists the repo,
 * not its files); on Linux, a name that is not UTF-8 (git's bytes are decoded, so the lstat misses).
 *
 * History: the unbounded read stat'ed and read every file one at a time — 20,000 of them (an unignored
 * node_modules) took 7.2–8.4 s per fingerprint, twice per plan run, outside timeout_ms. The first cap then
 * read NOTHING past the first files, and in that very layout every source file sorts after node_modules/:
 * a plan that edited an untracked src/feature.ts reported planWroteFiles:false (re-review). Stat-ing all
 * 20,000 costs about 0.15 s (measured on win32).
 */
export const UNTRACKED_HASH_MAX_FILES = 1_000;
const UNTRACKED_HASH_BUDGET_BYTES = 32 * 1024 * 1024;
const UNTRACKED_READ_BATCH = 32;

/**
 * A fingerprint of the working tree, used only to answer "did a read-only run write anything?".
 *
 * `diffChangedFiles` cannot answer that on its own: it is a set difference over PATHS, so a run
 * that edits a file which was ALREADY dirty produces before === after and reports nothing. That is
 * precisely the common case here — plan-before-delegate on work in progress — so the path list
 * would go quiet exactly when the answer matters most.
 *
 * Hashing the porcelain listing plus `git diff HEAD` covers both halves: the listing catches new
 * and deleted paths (including untracked, via -uall), the diff catches content changes to paths
 * that were already listed.
 *
 * A42: … except untracked ones — `git diff HEAD` never shows an untracked file, so a plan that
 * rewrote a file that was ALREADY untracked produced the same fingerprint (reproduced in review).
 * Their contents are hashed too. Porcelain paths are relative to the repository ROOT, not to `cwd`
 * (git documents this for --porcelain), hence --show-toplevel.
 *
 * Returns null when the cwd is not a git repo — then nothing can be verified, and callers must say
 * so rather than reporting a clean tree.
 */
export const defaultGitDirtyFingerprint = async (
  cwd: string, maxUntrackedFiles: number = UNTRACKED_HASH_MAX_FILES,
): Promise<string | null> => {
  try {
    const [status, diff, top] = await Promise.all([
      execFileAsync('git', ['-C', cwd, ...STATUS_ARGS],
        { encoding: 'utf8', timeout: 10_000, maxBuffer: 16 * 1024 * 1024 }),
      execFileAsync('git', ['-C', cwd, 'diff', 'HEAD'],
        { encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 * 1024 }),
      execFileAsync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', timeout: 10_000 }),
    ]);
    // Only the line end comes off: a folder name may END in a space, and `.trim()` took it — every
    // stat then failed and both fingerprints hashed the same `(unreadable)` (pre-merge review, Linux).
    const root = (top.stdout as string).replace(/\r?\n$/, '');
    return createHash('sha256')
      .update(status.stdout as string)
      .update('|separator|')
      .update(diff.stdout as string)
      .update('|separator|')
      .update(await untrackedState(root, status.stdout as string, maxUntrackedFiles))
      .digest('hex');
  } catch {
    return null; // not a git repo, no HEAD yet, git unavailable, timeout, huge output, or any other git error
  }
};

async function untrackedState(root: string, statusZ: string, maxFiles: number): Promise<string> {
  const hash = createHash('sha256');
  let budget = UNTRACKED_HASH_BUDGET_BYTES;
  const paths = untrackedPaths(statusZ);
  for (let i = 0; i < paths.length; i += UNTRACKED_READ_BATCH) {
    const batch = paths.slice(i, i + UNTRACKED_READ_BATCH);
    // lstat, not stat: a symlink is hashed by its target text (as git keeps it), never read through.
    // Through `/proc/self/pagemap` stat said "regular file, size 0" and the read never ended — 10 GiB in
    // 30 s on Linux (re-review).
    const stats = await Promise.all(batch.map((rel) => lstat(join(root, rel)).catch(() => null)));
    // The budget is spent in listing order, so the same tree always reads the same files.
    const bodies = await Promise.all(batch.map((rel, k): Promise<Buffer | string | null> | null => {
      const st = stats[k];
      if (!st) return null;
      if (st.isSymbolicLink()) return readlink(join(root, rel)).catch(() => null);
      if (i + k >= maxFiles || !st.isFile() || st.size > budget) return null;
      budget -= st.size;
      return readExactly(join(root, rel), st.size);
    }));
    batch.forEach((rel, k) => {
      const st = stats[k];
      const body = bodies[k];
      hash.update(rel).update('\0');
      if (st) hash.update(`${st.size}:${st.mtimeMs}`);
      else hash.update('(unreadable)'); // vanished or locked: still a stable, comparable token
      if (body !== null) hash.update('\0').update(body);
      hash.update('\0');
    });
  }
  return hash.digest('hex');
}

// The path was lstat'ed as a regular file, but it can change before the open. Swapped for a FIFO, a
// blocking open waited for a writer — 28 s and counting on Linux, outside timeout_ms, and the process then
// ignored process.exit (round 3). So: open without blocking and without following a link, then read only
// what is still a regular file. win32 has neither flag (and no such swap); `?? 0` leaves them out there.
const READ_FLAGS = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOFOLLOW ?? 0);

/** The first `size` bytes — what stat said. `readFile` reads to the end, and a file may lie about it. */
export async function readExactly(path: string, size: number): Promise<Buffer | null> {
  try {
    const fh = await open(path, READ_FLAGS);
    try {
      if (!(await fh.stat()).isFile()) return null;
      const buf = Buffer.alloc(size);
      let got = 0;
      while (got < size) {
        const { bytesRead } = await fh.read(buf, got, size - got, got);
        if (bytesRead === 0) break;
        got += bytesRead;
      }
      return buf.subarray(0, got);
    } finally {
      await fh.close();
    }
  } catch {
    return null;
  }
}

/**
 * A32: the commit id, so a delegation that committed can be NAMED rather than inferred.
 *
 * `filesChanged` cannot see a commit — it is a porcelain set difference, and committing cleans
 * the tree, so a run that edited a tracked file and then committed it reports an empty list
 * (MEASURED 2026-09-22: grok committed `f.txt` and porcelain no longer listed it). HEAD is the
 * one thing a commit cannot move without changing.
 *
 * Returns null outside a git repo or before the first commit — then nothing can be verified, and
 * the caller must say "unknown" rather than "did not commit".
 *
 * WHAT `committed: false` DOES NOT PROMISE (found by Grok reviewing this detector, 2026-09-22).
 * Only this directory's own HEAD is read, so these leave it unmoved and report false:
 *   - a commit on another ref (side branch, `git commit-tree`, `git stash`)
 *   - a commit followed by `git reset`/checkout back to the pre-run id
 *   - a commit inside a nested repository or submodule under this cwd
 * `git stash` is the one of these an ordinary, non-evasive agent might actually reach for, and it
 * also empties the porcelain listing, so `filesChanged` goes quiet with it. Left uncovered on
 * purpose: the threat here is an over-eager worker committing its own work on the branch it was
 * given, which HEAD does catch. Widening this to every ref would cost a `for-each-ref` scan on
 * every delegation to defend against evasion that is not the failure mode being guarded.
 */
export const defaultGitHead: GitHeadFn = async (cwd) => {
  try {
    const { stdout } = await execFileAsync('git', ['-C', cwd, 'rev-parse', 'HEAD'],
      { encoding: 'utf8', timeout: 10_000, maxBuffer: 1024 * 1024 });
    const head = (stdout as string).trim();
    return head.length > 0 ? head : null;
  } catch {
    return null; // not a git repo, no commits yet, git unavailable, or timeout
  }
};

export const defaultDirExists: DirExistsFn = (cwd) => {
  try { return statSync(cwd).isDirectory(); } catch { return false; }
};

/**
 * Residual plan 2b, docs/09 §4 F: on Windows a working folder can name one folder to this wrapper and another to grok.
 * Node's fs looks the name up literally — it goes through `\\?\`, which skips Windows' path normalization — while grok
 * opens `--cwd` through that normalization: the last segment loses its trailing spaces and dots, and a segment followed
 * by another loses one lone trailing dot (`win32FolderAsEntered` in env.ts, rules R2 and R1 — the same ones the home
 * lookup follows). MEASURED 2026-11-04 (grok 1.0.70, win32, quota 0; `grok --cwd <path> inspect --json` reports the
 * folder grok uses) through the shipped v0.2.53 bundle:
 *   - only `w` exists: `w.`, `w..`, `w `, `w. `, `w.\`, `w \` were refused as missing, although grok works in `w`
 *     for every one of them (and in `m\w` for a middle `m.\w`, refused the same way);
 *   - `w` and a folder literally named `w.` (made through `\\?\`) both exist: `w.` and `w.\` passed the check on the
 *     literal folder while grok worked in `w` (git, which the snapshots run as `git -C <cwd>`, reads `w` too — only
 *     the existence check saw the literal folder);
 *   - only the literal `w.` exists: `w.` passed the check and the spawn then failed as "spawn grok ENOENT", which
 *     blames the grok installation for a folder name.
 * So such a path is refused before anything else, naming the folder grok would use and whether it exists. It is never
 * rewritten to that folder: that would run grok somewhere the caller did not name. Other platforms are left alone.
 *
 * Device paths (pre-merge review, re-measured): Node re-prefixes drive and UNC paths only. A `\\.\` path it leaves
 * as it is, so Windows normalizes it for the check and for grok alike — left alone. A path typed with `\\?\` both
 * Node's check and grok look up literally, but the folder a process then works in is the renamed one: beside a
 * literal `w.`, `--cwd \\?\…\w.` ran grok in `w`; with only the literal `w.` grok exited 1 ("os error 2") and the spawn
 * failed with ENOENT; with only `w`, grok exited 1 too — the literal name is missing, which the existence check
 * already says. A folder whose literal name has a segment R1/R2 would rename — `w.`, `w..`, `w `, a middle `m.` —
 * cannot be any process's working folder through either spelling; a middle `m ` or `m..` starts fine. `//?/`, which
 * Node resolves to `\\?\`, grok opens normalized (`//?/…/w.` ran in `w` while the check found no literal `w.`), so it
 * is judged like a drive path. `win32FolderAsEntered` leaves `\\?\` untouched, so the rule is read on the same path
 * without the prefix, resolved like any other (a UNC share root gets its trailing separator either way — round 2 found
 * it refused when one side had it and the other not); the refusal is the same sentence.
 */
export function win32RenamedCwdMessage(
  cwd: string, platform: NodeJS.Platform = process.platform, dirExists: DirExistsFn = defaultDirExists,
): string | undefined {
  if (platform !== 'win32') return undefined;
  const resolved = win32.resolve(cwd);
  if (resolved.startsWith('\\\\.\\')) return undefined;
  let given = resolved;
  if (resolved.startsWith('\\\\?\\')) {
    // The same path without the prefix: \\?\C:\… -> C:\…, \\?\UNC\s\h\… -> \\s\h\…; any other \\?\ form is left alone.
    const plain = /^\\\\\?\\UNC\\/i.test(resolved) ? `\\\\${resolved.slice(8)}`
      : /^\\\\\?\\[A-Za-z]:\\/.test(resolved) ? resolved.slice(4) : undefined;
    if (plain === undefined) return undefined;
    given = win32.resolve(plain);
  }
  const entered = win32FolderAsEntered(given);
  if (entered === given) return undefined;
  const literalExists = dirExists(cwd);
  // Typed `\\?\`: grok looks the literal name up too, so a missing literal folder is the existence check's to report.
  if (cwd.startsWith('\\\\?\\') && !literalExists) return undefined;
  const there = dirExists(entered) ? '그 폴더는 있습니다' : '그 폴더는 없습니다';
  const literal = literalExists
    ? ` 이 이름 그대로의 폴더도 있지만 그런 이름은 \`\\\\?\\\` 경로로도 프로세스의 작업 폴더가 되지 못해, grok은 그곳에서 일하지 않습니다.`
    : '';
  return `작업 폴더 경로의 성분 끝에 Windows가 떼어 내는 점·공백이 있습니다: '${cwd}'. Windows와 grok은 이 경로를 `
    + `'${entered}'로 엽니다(${there}).${literal} 이 래퍼는 다른 폴더로 바꿔 보내지 않습니다 — `
    + `그 폴더가 맞으면 '${entered}'를 그대로 주세요.`;
}

interface ClassifyCtx {
  mode: AuthMode;
  billing: Billing;
  timeoutMs: number;
  filesChanged: string[];
  worktreePath?: string;
  planWroteFiles?: boolean;
  committed?: boolean;
  /** Each folder whose HEAD moved, and from what — the commit notice names them (A49 round 2). */
  moved: MovedHead[];
  /** A108: another run shared a folder and something moved there: `otherRunNote` says so, and no other sentence guesses. */
  otherRun: boolean;
  /**
   * B1: the id this wrapper minted, for an ending whose envelope named none (timeout, parse failure) — A53: only once grok
   * has made that session (its folder is under <GROK_HOME>/sessions); undefined otherwise, and for a resume/continue.
   * Asked lazily: an ending whose envelope names its session never reads the index.
   */
  mintedSession: () => string | undefined;
  /** A54: where a sandbox profile can have come from, for the refusal messages. */
  sandbox: SandboxSources;
  /** What this run appended to its session record (session-record.ts) — undefined when it could not be read. */
  record: SessionRecord | undefined;
}

// Safe tokens for opt-in CLI flags (model / effort / session id / sandbox profile).
// Hyphen allowed (built-in sandbox profile `read-only`). Reject shell-ish chars.
// Length cap avoids pathological argv. Exported for unit tests.
export const SAFE_CLI_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._@+/-]{0,127}$/;
// `BEST_OF_N_MIN`/`MAX` lived here until 2026-09-22. They were the 0.2.x range check for
// `--best-of-n`, which CLI 1.0 removed (2026-08-14). Since then `validateDelegateOptions` rejects
// ANY `bestOfN` outright, so the bounds were read by nothing: measured, two occurrences in the
// whole repo — their own declarations — and zero in the shipped bundle, esbuild having dropped
// them. They are named here only so the next reader does not reintroduce a range check for a flag
// that no longer exists.

/**
 * A32: appended to EVERY run, because the no-auto-commit invariant applied to none of them.
 *
 * The only anti-commit sentence this file had lived in VERIFY_PROMPT_SUFFIX, which is sent only
 * when `input.check` is set — and `check` is not even an input on `grok_build_delegate`, so no
 * caller could reach it. MEASURED 2026-09-22: asked to commit, grok 1.0.30 committed. Given this
 * suffix and the same prompt, it made the edit and refused the commit.
 *
 * Deliberately NOT `--rules` (1.0.30, measured working): a suffix cannot break any CLI version.
 * (`--rules` is in 1.0.13's `--help` too — re-checked 2026-10-04; the 2026-09-22 note that the
 * 1.0.13 snapshot lacked it was wrong.)
 *
 * Instruction is persuasion. `committed` (git HEAD before/after) is the part that verifies.
 *
 * FOUND BY GROK reviewing the first version of this constant: it also said "do NOT stage changes",
 * which refuses a task that legitimately asks only to stage. Staging protects nothing here —
 * MEASURED 2026-09-22: a staged edit still appears in `git status --porcelain -uall` (as `M ` in
 * the index column, which is what `filesChanged` reads) and HEAD does not move, so the diff-review
 * gate is fully intact. The invariant is about COMMITS. Widening it past what it protects just
 * makes the wrapper refuse work the user asked for.
 */
export const NO_COMMIT_PROMPT_SUFFIX = [
  '',
  '---',
  'Constraint for this run: do NOT create a git commit. Leave your work uncommitted so a human can',
  'review the diff first. If the task asked for a commit, make the edit and say that committing is',
  'not permitted here. Staging is fine.',
].join('\n');

/**
 * A50: passed right after `--permission-mode plan`, and only there.
 *
 * `--permission-mode plan` is not a write barrier. Headless grok runs every tool call the user's own
 * allow rules approve — grok's `[permission] allow`, remembered approvals, and Claude Code's
 * `~/.claude/settings.json` — and cancels only the rest. MEASURED 2026-09-30 (grok 1.0.41/1.0.44) and
 * again 2026-10-04 through the shipped v0.2.38 bundle on 1.0.44 and 1.0.46, with a mock model forcing
 * the calls: a plan run pushed to a remote, called `gh api` and an MCP tool, and still returned
 * `completed` with `planWroteFiles: false` and `committed: false` — none of those effects is visible to
 * the tree checks. These four rules closed every measured path (contract §1, §6) — except
 * `scheduler_create` and `workflow` on grok 1.0.13/1.0.30, which PLAN_DISALLOWED_TOOLS_ARGS removes (A60).
 *
 * The cost, accepted by the owner on 2026-10-04: a plan cannot run read-only shell commands such as
 * `git status` either. Reading files still works. `web_fetch`, `web_search`, image and video generation
 * and `send_feedback` were not measured. Scheduled and background tools were (2026-10-04/05):
 * 1.0.44/1.0.46/1.0.70 refuse `scheduler_create` and `workflow` ("deny rule on edit"), but on 1.0.13/1.0.30
 * these rules do not cover them, and a task a plan scheduled there ran when an approving run resumed the
 * session (contract §6) — see PLAN_DISALLOWED_TOOLS_ARGS.
 *
 * Rule names are case-sensitive and grok drops an unknown one without a word (`bash`, `Bsh` —
 * contract §1), so the spelling is pinned by a test against literals. `--deny` is in `grok --help`
 * from 1.0.13 (the oldest version this wrapper still supports, measured 2026-10-04) through 1.0.46,
 * so it cannot make a plan exit 2 the way an unknown flag would. `planWroteFiles` and `committed`
 * stay: they are facts about the run, whatever the current grok does with these rules.
 */
export const PLAN_DENY_ARGS: readonly string[] = ['--deny', 'Bash', '--deny', 'Edit', '--deny', 'Write', '--deny', 'MCPTool(*)'];

/**
 * A60: passed right after PLAN_DENY_ARGS, and only there — every plan removes grok's scheduled and
 * background tools by name.
 *
 * MEASURED 2026-11-04 through the shipped v0.2.52 bundle with a mock model forcing the calls (quota 0,
 * throwaway homes): on grok 1.0.13 and 1.0.30 the deny rules above did not cover them — a plan's
 * `scheduler_create` answered "Scheduled task created (… every 1 minute)" for a durable task and
 * `workflow` started a background workflow, while the result said `completed` with
 * `planWroteFiles: false`. Earlier (2026-10-04/05) a task a plan scheduled there ran and wrote files when
 * an approving run resumed the session (contract §6). 1.0.70 refused both ("deny rule on edit"); this
 * keeps a plan from scheduling anything on the versions where those rules do not reach, and if a later
 * grok moves these tools out from under them.
 *
 * All four names, never a subset: on 1.0.44-era builds a partial set failed session start with
 * "Requirements unsatisfied" (`GrokBuild:scheduler_delete`), and on 1.0.30 a set with one misspelt name
 * failed it with "unsatisfied requirements" (`GrokBuild:scheduler_create`), while this whole set started a
 * plan on 1.0.13, 1.0.30, 1.0.44, 1.0.46 and 1.0.70 with none of the four offered to the model (contract §6).
 * grok does not refuse an unknown name: 1.0.13 says nothing, and 1.0.70 only warns on stderr ("… names no
 * tool, so it removes nothing"), which a completed plan's result does not carry — so a renamed tool would
 * stay in unnoticed, and the spelling is pinned by a test against literals.
 *
 * It removes tools; it cannot clear a loop a session already holds. On 1.0.30 a plan that resumed a
 * session an older bundle's plan had scheduled in got that loop restored ("These loops are still scheduled
 * despite the restart"), with no tool left to list or delete it (contract §6).
 */
export const PLAN_DISALLOWED_TOOLS_ARGS: readonly string[] = [
  '--disallowed-tools', 'scheduler_create,scheduler_delete,scheduler_list,workflow',
];

/**
 * Design 2026-12-21 §6.5 (owner-approved; MEASURED 2026-12-21, grok 1.0.116, win32, quota 0 — a synthetic session and a fake
 * model forcing the calls): grok offers a delegation four media tools and runs them, and one real image_gen made an image
 * under the subscription (design §1.2); under plan it offers them and refuses them ("deny rule on edit"). A removed tool is
 * not offered, and a call to it by name ends "Tool not found: image_gen". So every run removes them unless the caller passes
 * allow_media — an image spends the same weekly usage as coding, and the caller did not ask for one; for a plan the four
 * definitions are 9.7 KB of every request (42,929 B → 33,268 B).
 *
 * The names are pinned by literals in delegate.test.ts: grok does not refuse an unknown name (A60), so a renamed tool would
 * stay in unnoticed — `npm run probe:media` re-measures what the installed grok offers.
 */
export const MEDIA_DISALLOWED_TOOLS_ARGS: readonly string[] = [
  '--disallowed-tools', 'image_gen,image_edit,image_to_video,reference_to_video',
];
/** allow_media: video stays out of scope (design §6.5). Removing only these two started a session normally on 1.0.116. */
export const VIDEO_DISALLOWED_TOOLS_ARGS: readonly string[] = ['--disallowed-tools', 'image_to_video,reference_to_video'];

/**
 * The tools a run removes — always one `--disallowed-tools` argument. A plan's carries A60's names and the media names
 * together: a repeated `--disallowed-tools` merged its lists on 1.0.116 (design §6.5), but a grok that kept only the last
 * one would put the scheduled and background tools back into a plan, and one argument depends on no such behaviour.
 */
export function disallowedToolsArgs(input: Pick<DelegateInput, 'plan' | 'allowMedia'>): readonly string[] {
  if (input.plan) return [PLAN_DISALLOWED_TOOLS_ARGS[0], `${PLAN_DISALLOWED_TOOLS_ARGS[1]},${MEDIA_DISALLOWED_TOOLS_ARGS[1]}`];
  return input.allowMedia === true ? VIDEO_DISALLOWED_TOOLS_ARGS : MEDIA_DISALLOWED_TOOLS_ARGS;
}

/**
 * Appended when `input.check` is set. CLI 1.0 removed `--check` (2026-08-14). Since bundle 6 (docs/specs/2026-11-29-delegate-
 * options-design.md) a verify run also passes `--json-schema` with VERIFY_OUTPUT_SCHEMA, so the final reply is asked for in
 * that schema's fields; "Do not commit" stays the last instruction (A32 — check runs carry no other no-commit suffix).
 */
export const VERIFY_PROMPT_SUFFIX = [
  '',
  '---',
  'After you finish the task, verify your own work before ending the turn:',
  '1. Re-read every file you changed.',
  '2. Run the project\'s relevant tests or typecheck if they exist and are cheap; if none, say so.',
  '3. End with your Verification checklist as the final reply, in the required JSON: summary (what you changed), checklist '
    + '(one entry per check: item, result pass|fail|not_run, note), and remainingRisks (an empty list when there are none).',
  'Do not commit. Do not start unrelated work.',
].join('\n');

/**
 * The fixed output schema of every verify run (`--json-schema`). MEASURED 2026-11-29 on grok 1.0.13, 1.0.30 and 1.0.92
 * (quota 0, a mock model): grok sends it as `response_format: {type: "json_schema", json_schema: {name: "structured_output",
 * schema, strict: true}}` on the turn, checks the answer itself, and puts the result on the envelope — `structuredOutput`,
 * or `structuredOutputError` with no second model call. `strict` wants every object closed and every property required, so
 * "no risks" is an empty list, not a missing field. Callers choose no schema here (the enhancement backlog: a caller's
 * schema would be a second contract).
 */
export const VERIFY_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    checklist: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          item: { type: 'string' },
          result: { type: 'string', enum: ['pass', 'fail', 'not_run'] },
          note: { type: 'string' },
        },
        required: ['item', 'result', 'note'],
        additionalProperties: false,
      },
    },
    remainingRisks: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'checklist', 'remainingRisks'],
  additionalProperties: false,
} as const;

const CHECK_RESULTS: ReadonlySet<string> = new Set(['pass', 'fail', 'not_run']);

/**
 * grok's `structuredOutput` read as VERIFY_OUTPUT_SCHEMA's shape, or undefined when it is not that shape. grok checked it
 * against the schema already (measured); this is the backstop for a grok that did not, so a value it cannot read is never
 * passed on as if it were the checklist (the read-tools rule of v0.2.58: output it cannot read is a failure, never empty).
 */
export function readVerifyReport(v: unknown): VerifyReport | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.summary !== 'string' || !Array.isArray(o.checklist) || !Array.isArray(o.remainingRisks)) return undefined;
  const checklist: VerifyChecklistItem[] = [];
  for (const c of o.checklist) {
    if (typeof c !== 'object' || c === null || Array.isArray(c)) return undefined;
    const e = c as Record<string, unknown>;
    if (typeof e.item !== 'string' || typeof e.result !== 'string' || !CHECK_RESULTS.has(e.result) || typeof e.note !== 'string') {
      return undefined;
    }
    checklist.push({ item: e.item, result: e.result as VerifyChecklistItem['result'], note: e.note });
  }
  if (!o.remainingRisks.every((r) => typeof r === 'string')) return undefined;
  return { summary: o.summary, checklist, remainingRisks: o.remainingRisks as string[] };
}

/**
 * A verify run's `summary` when its final answer was read: that answer's summary and checklist as text. MEASURED 2026-11-29
 * in a real session (grok 1.0.92, grok-4.7-build, through this bundle): under the strict schema every assistant message
 * followed it — the envelope's `text` held three JSON objects, two progress notes before tool calls and the final answer, and
 * `structuredOutput` was the last. Passing that text on would make `summary` a stack of JSON instead of the readable text
 * with its checklist that docs/04 promises; the fields themselves are in `verification`.
 */
export function renderVerifyReport(r: VerifyReport): string {
  const lines = [r.summary, '', 'Verification checklist:'];
  for (const c of r.checklist) lines.push(`- [${c.result}] ${c.item}${c.note ? ` — ${c.note}` : ''}`);
  if (r.checklist.length === 0) lines.push('- (none)');
  if (r.remainingRisks.length === 0) lines.push('Remaining risks: none');
  else lines.push('Remaining risks:', ...r.remainingRisks.map((x) => `- ${x}`));
  return lines.join('\n');
}

/**
 * grok's structuredOutputError can quote the model's answer, and its length was never measured (the pre-merge review): the
 * field keeps at most VERIFY_ERROR_MAX_CHARS of it and the message, which a caller shows to the user, a shorter part.
 */
export const VERIFY_ERROR_MAX_CHARS = 1000;
export const VERIFY_ERROR_MESSAGE_CHARS = 300;
export function capText(s: string, max: number): string {
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1); // never leave half of a surrogate pair
  return `${cut}…`;
}

/** What a completed verify run adds from the envelope: the checklist as fields, or why it could not be read. */
function verificationOf(parsed: GrokResult): Pick<DelegateResult, 'verification' | 'verificationError'> {
  if (parsed.structuredOutputError !== undefined) return { verificationError: capText(parsed.structuredOutputError, VERIFY_ERROR_MAX_CHARS) };
  if (parsed.structuredOutput === undefined) {
    return { verificationError: 'grok이 구조화된 검증 결과(structuredOutput)를 돌려주지 않았습니다 — summary에 grok의 글이 있습니다.' };
  }
  const report = readVerifyReport(parsed.structuredOutput);
  return report
    ? { verification: report }
    : { verificationError: 'grok의 structuredOutput이 검증 체크리스트의 모양이 아니었습니다 — summary에 grok의 글이 있습니다.' };
}

/** Measured 2026-08-14: `grok models` lists grok-4.6 / grok-4.5. `grok-build` is unknown. */
export const RETIRED_MODEL_ALIASES: Readonly<Record<string, null>> = {
  'grok-build': null,
};

/**
 * Built-in grok `--sandbox` profiles (measured from grok user-guide 18-sandbox.md,
 * 2026-07-25). Custom names from ~/.grok/sandbox.toml are still allowed if they
 * match SAFE_CLI_TOKEN. Enforcement is Linux Landlock / macOS Seatbelt; on Windows
 * the flag may be accepted without kernel enforcement (headless `--sandbox workspace`
 * returned EndTurn on Win32NT 2026-07-25).
 */
export const KNOWN_SANDBOX_PROFILES = [
  'off',
  'workspace',
  'devbox',
  'read-only',
  'strict',
] as const;

/** Paths that appear in `after` but not in `before` (set difference). */
export function diffChangedFiles(before: string[], after: string[]): string[] {
  if (before.length === 0) return after.slice();
  const prior = new Set(before);
  return after.filter((p) => !prior.has(p));
}

export type ValidateDelegateOptionsResult =
  | { ok: true; extraArgs: string[] }
  | { ok: false; message: string };

/**
 * Validate opt-in CLI strength fields and build extra argv. Fail closed (no spawn) on bad input.
 * Does not include base flags (--no-auto-update, -p, etc.).
 */
export function validateDelegateOptions(input: DelegateInput): ValidateDelegateOptionsResult {
  const extraArgs: string[] = [];

  if (input.model !== undefined) {
    if (typeof input.model !== 'string' || !SAFE_CLI_TOKEN.test(input.model)) {
      return { ok: false, message: 'model 값이 올바르지 않습니다 (영숫자·._@+/- 및 하이픈, 1–128자).' };
    }
    // Object.hasOwn, not `in`: `in` walks the prototype chain, so a model literally named
    // "toString"/"constructor"/… matched and silently dropped --model.
    if (!Object.hasOwn(RETIRED_MODEL_ALIASES, input.model)) {
      extraArgs.push('--model', input.model);
    }
  }
  if (input.effort !== undefined) {
    if (typeof input.effort !== 'string' || !SAFE_CLI_TOKEN.test(input.effort)) {
      return { ok: false, message: 'effort 값이 올바르지 않습니다 (영숫자·._@+/- 및 하이픈, 1–128자).' };
    }
    extraArgs.push('--effort', input.effort);
  }
  // B2: a work budget, as opposed to `timeout_ms`, which is a wall clock enforced by SIGKILL.
  // MEASURED 2026-09-22 on 1.0.30: `--max-turns 1` on a three-file task wrote the first file and
  // stopped — exit 1, stopReason `cancelled`, stderr "Error: max turns reached". That classifies
  // as grok_error here, with the partial edits still reported in filesChanged, which is the
  // honest shape: the run did not finish and the caller can see exactly how far it got.
  if (input.maxTurns !== undefined) {
    if (typeof input.maxTurns !== 'number' || !Number.isInteger(input.maxTurns) || input.maxTurns < 1) {
      return { ok: false, message: 'max_turns 는 1 이상의 정수여야 합니다.' };
    }
    extraArgs.push('--max-turns', String(input.maxTurns));
  }
  // ⚠️ LOAD-BEARING FOR `.claude/tools/accept-release.mjs`, which ships to every user.
  //
  // That tool promises "spawns no grok process and spends no subscription quota". It keeps the
  // promise first by starting its servers where grok cannot be found (docs/10 A61), and second by
  // sending `best_of_n: 2` on its delegate/plan/verify probes. `best_of_n` is a DECLARED input
  // (server.ts strengthFields), so it passes the tool schema and is stopped HERE — measured
  // 2026-09-23 through the shipped bundle, which returned this branch's message. Soften this to a
  // warning, or drop it as dead 1.0-compat code, and the second stop is gone: a grok that tool's
  // servers reached some other way would run three real billed delegations.
  //
  // The two files never import each other, so the link is a test:
  // delegate.test.ts "the acceptance tool still relies on this rejection to stay quota-free"
  // reads the probe payloads out of that tool, so changing them there fails here.
  if (input.bestOfN !== undefined) {
    return {
      ok: false,
      message:
        'best_of_n 은 Grok Build CLI 1.0에서 제거되었습니다 (--best-of-n 없음). ' +
        '한 번 위임하거나 Grok 내부 subagent에 맡기세요.',
    };
  }
  if (input.resumeSessionId !== undefined && input.continueSession) {
    return { ok: false, message: 'resume 과 continue 는 동시에 쓸 수 없습니다.' };
  }
  if (input.resumeSessionId !== undefined) {
    if (typeof input.resumeSessionId !== 'string' || !SAFE_CLI_TOKEN.test(input.resumeSessionId)) {
      return { ok: false, message: 'resume 세션 ID가 올바르지 않습니다.' };
    }
    extraArgs.push('--resume', input.resumeSessionId);
  }
  if (input.continueSession) {
    extraArgs.push('--continue');
  }
  // Bundle 6 (docs/specs/2026-11-29-delegate-options-design.md), MEASURED 2026-11-29 on 1.0.13, 1.0.30 and 1.0.92 (quota 0):
  // --fork-session resumes the conversation under a new id and leaves the original session's files untouched; grok refuses
  // it without a session to resume from, so it is refused here first, without spawning.
  if (input.forkSession !== undefined && typeof input.forkSession !== 'boolean') {
    return { ok: false, message: 'fork_session 은 true 또는 false 여야 합니다.' };
  }
  if (input.forkSession === true) {
    if (input.resumeSessionId === undefined && !input.continueSession) {
      return { ok: false, message: 'fork_session 은 resume 또는 continue 와 함께만 쓸 수 있습니다 — 이어받을 세션이 있어야 포크합니다.' };
    }
    extraArgs.push('--fork-session');
  }
  // Same measurement: the flag removes grok's built-in web_search from the tools the model is offered, and grok refuses a
  // call to it ("Tool not found: web_search") — its Responses API request is not sent. MCP tools the user configured for
  // grok go through search_tool/use_tool and are not affected. The plan tool does not declare the field.
  if (input.disableWebSearch !== undefined && typeof input.disableWebSearch !== 'boolean') {
    return { ok: false, message: 'disable_web_search 는 true 또는 false 여야 합니다.' };
  }
  if (input.disableWebSearch === true) {
    extraArgs.push('--disable-web-search');
  }
  // Design 2026-12-21 §6.5: the argument itself is disallowedToolsArgs (every run carries one). The plan tool does not declare
  // the field; a direct caller that passes it to a plan is told so rather than ignored.
  if (input.allowMedia !== undefined) {
    if (input.plan) {
      return { ok: false, message: 'allow_media 는 plan 에서 쓸 수 없습니다 — plan 은 미디어 도구를 언제나 뺍니다.' };
    }
    if (typeof input.allowMedia !== 'boolean') {
      return { ok: false, message: 'allow_media 는 true 또는 false 여야 합니다.' };
    }
  }
  if (input.sandbox !== undefined) {
    if (typeof input.sandbox !== 'string' || !SAFE_CLI_TOKEN.test(input.sandbox)) {
      return {
        ok: false,
        message:
          `sandbox 프로필 이름이 올바르지 않습니다. 내장: ${KNOWN_SANDBOX_PROFILES.join(', ')} ` +
          '(또는 sandbox.toml 커스텀 이름; 영숫자·._@+/-·하이픈).',
      };
    }
  }

  return { ok: true, extraArgs };
}

function withSession(result: DelegateResult, sessionId?: string): DelegateResult {
  if (sessionId) result.sessionId = sessionId;
  return result;
}

/**
 * B3: carry the run's own accounting onto the result.
 *
 * Applied to every branch that managed to PARSE an envelope, not just the successful one — a run
 * that ended `cancelled` (a --max-turns cap, a plan refusal) still spent those tokens, and a
 * caller deciding whether to retry needs to know what the attempt cost in turns.
 */
function withUsage(result: DelegateResult, parsed: GrokResult): DelegateResult {
  if (parsed.tokens) result.tokens = parsed.tokens;
  if (parsed.turns !== undefined) result.turns = parsed.turns;
  if (parsed.model) result.model = parsed.model;
  return result;
}

/**
 * The human half of a plan result — `planWroteFiles`/`committed` are the machine half. A commit
 * comes first: its edits are gone from the working tree, so pointing at `git status`/`git diff` (the
 * dirty-tree message) would send the reader to look where nothing is.
 */
function planMessage(
  planWroteFiles: boolean | undefined, committed: boolean | undefined, moved: MovedHead[], worktreePath: string | undefined,
  otherRun: boolean,
): { message?: string } {
  if (committed === true) return { message: commitNotice(moved, worktreePath, true) };
  if (planWroteFiles === true) return { message: PLAN_WROTE_MESSAGE };
  // A108: the reading did not fail, another run shared it — otherRunNote says so.
  if (planWroteFiles === undefined && !otherRun) {
    // A49 round 2: "the cwd is not a git repo" was the only reason given, and after A49 it was often false — the folder
    // left unread can be the one a resume ran in, or the requested cwd may be a repo that grok never worked in. Round 2
    // of the pre-merge review: the fingerprint is also null when git times out or its output is too large, while HEAD
    // still reads (`committed: false` beside "not a repo") — so the causes are possibilities, never an assertion. Round 3:
    // any git error does it too (measured: a missing blob), which the list left out — "git failed" covers them all.
    return {
      message:
        'plan 실행 중 파일이 변경됐는지 확인할 수 없었습니다 (grok이 일했을 수 있는 폴더의 작업 트리를 읽지 못했습니다 — '
        + 'git 저장소가 아니거나, 커밋이 없거나, git이 실패했거나(오류·출력 한도) 제시간에 답하지 못했을 수 있습니다). '
        + 'plan 모드가 쓰기를 막아준다고 가정하지 말고 직접 확인하세요.',
    };
  }
  return {};
}

const PLAN_WROTE_MESSAGE =
  '⚠️ plan은 읽기 전용이어야 하지만 작업 트리가 변경됐습니다. '
  + '커밋 전에 `git status`/`git diff`로 직접 확인하세요. 격리가 필요하면 '
  + '`grok_build_delegate`를 `worktree: true`로 쓰세요.';

/**
 * How a timed-out run can be picked up: by the session id it returns (the wrapper minted it and grok made that session —
 * B1, A53), by the session the caller resumed, by `continue`, or not at all (a cap before grok began left no session).
 */
export type TimeoutNext = 'session' | 'resume' | 'continue' | 'none';

/** The most of a timed-out run's last message `partial` carries — measured, the longest was 1,302 characters. */
export const PARTIAL_MESSAGE_MAX_CHARS = 2_000;
/** The most of the END of a timed-out run's reasoning summaries `partial` carries (measured p50 79,183 characters whole). */
export const PARTIAL_REASONING_MAX_CHARS = 4_000;
/** What `partial.reasoningTail` is, stated in the value itself: a reader may see the text without the field's documentation. */
export const REASONING_LABEL = '[Grok의 추론 요약 — 검증된 판정이 아님] ';

/**
 * The budget a delegation gets when the caller passes no `timeout_ms` (docs/specs/2026-12-22-delegation-time-budget.md).
 * The owner asked to raise the limit (2026-12-21); Claude and Grok agreed these in two rounds. MEASURED on 650 recorded
 * delegations (2026-11-25..12-21): completed runs took p95 426 s (delegate), 697 s (verify) and 846 s (plan) — the old
 * shared 180 s default was under the median of verify (219 s) and plan (301 s). The plan curve is cut by the 900 s budgets
 * callers gave (83 plans finished past 600 s, dense up to 916 s; 46 were still working at 902 s), so plan gets one more
 * 300 s step. Callers passed timeout_ms on 647 of 650 calls: the tool description and the timeout sentence, which name
 * these values, are what move the next budget. grok_cli keeps its own 60 s.
 */
export const DEFAULT_TIMEOUT_MS = { delegate: 600_000, verify: 900_000, plan: 1_200_000 } as const;

/** The default budget of the tool this input came from — a plan, a verify (`check`), or a delegate. */
export function defaultTimeoutMs(input: Pick<DelegateInput, 'plan' | 'check'>): number {
  return input.plan ? DEFAULT_TIMEOUT_MS.plan : input.check ? DEFAULT_TIMEOUT_MS.verify : DEFAULT_TIMEOUT_MS.delegate;
}

/**
 * The timeout sentence (design 2026-12-21 §6.2; next moves per docs/specs/2026-12-22-delegation-time-budget.md).
 * MEASURED: every one of 101 recorded timeouts ended at the caller's timeout_ms with grok still working. It says what
 * happened and where grok's work is, then the next moves, branching on the budget that ended the run against that
 * tool's default (`defaultMs`): below it, a one-task run is first told to resume with at least the default — a resume
 * keeps the work and context already spent; at or above it no raise is offered, so a stopped run does not climb a
 * ladder (a long task is told to start high by the tool description). Either way a many-part request is told to split
 * (four claims: 428 s in one verify, at most 170 s one per call in parallel), and the session can be asked to write up.
 * The session handle is offered only where one exists (v0.2.37 pre-merge review; A53).
 */
export function timeoutMessage(timeoutMs: number, next: TimeoutNext, recordRead: boolean, defaultMs: number): string {
  const happened = `Grok Build 작업이 ${Math.round(timeoutMs / 1000)}초 예산(timeout_ms) 안에 끝나지 않아 래퍼가 멈췄습니다 — `
    + '그때 grok은 아직 일하는 중이었습니다.';
  const kept = recordRead
    ? ' 그때까지 grok이 한 일은 partial(도구 호출 수, 마지막 메시지, 추론 요약의 끝)에, 쓴 파일은 filesWritten에 있습니다 — '
      + '끝난 판정이 아니라 미완료 스냅샷입니다.'
    : ' 그때까지 grok이 한 일은 grok의 세션 기록에서 읽지 못했습니다 — 한 일이 없었다는 뜻이 아닙니다.';
  const resume = next === 'session' ? 'sessionId로 이어서(`/grok:resume`)'
    : next === 'resume' ? 'resume한 세션을 다시 resume해'
      : next === 'continue' ? 'continue로 이어서' : undefined;
  const atLeast = `timeout_ms를 ${defaultMs}(${Math.round(defaultMs / 1000)}초) 이상으로`;
  const below = timeoutMs < defaultMs;
  const split = '서로 독립인 부분이 여럿이었다면 나눠 병렬 호출로 보내세요(주장 넷을 한 호출로 428초, 하나씩 병렬로 최대 170초)';
  const paths = '다음 요청에는 파일 본문을 붙이지 말고 경로를 주세요';
  if (!resume) {
    return `${happened}${kept} 이어갈 세션이 없습니다(grok이 세션을 만들기 전에 멈췄거나 세션을 찾지 못했습니다). 다시 보낼 때는 `
      + `서로 독립인 부분은 나눠 병렬 호출로 보내고, 파일 본문을 붙이지 말고 경로를 주세요`
      + `${below ? `. 한 작업이면 ${atLeast} 주세요` : ''}.`;
  }
  const writeUp = `또는 ${resume} "조사를 멈추고 지금까지 알아낸 것을 정리하라"고 요청하세요`;
  const moves = below
    ? [`한 작업이었다면 ${resume} ${atLeast} 주세요 — 이어가면 grok이 한 일과 맥락이 남습니다`, split, writeUp, paths]
    : [split, writeUp, paths];
  const marks = ['①', '②', '③', '④'];
  return `${happened}${kept} 다음 수: ${moves.map((m, i) => `${marks[i]} ${m}.`).join(' ')}`;
}

/** How much a result carries in `rawStderrTail`, on every path. */
const RAW_STDERR_TAIL_CHARS = 500;

/** The last `max` characters, after "…" when cut — never starting on the second half of a surrogate pair. */
function tailText(s: string, max: number): string {
  if (s.length <= max) return s;
  let cut = s.slice(s.length - max);
  const first = cut.charCodeAt(0);
  if (first >= 0xdc00 && first <= 0xdfff) cut = cut.slice(1);
  return `…${cut}`;
}

/** A timed-out run's snapshot from its session record — capped, and its reasoning labelled as unverified. */
function partialOf(record: SessionRecord): TimeoutPartial {
  const partial: TimeoutPartial = { incomplete: true, toolCalls: record.toolCalls };
  if (record.lastMessage !== undefined) partial.lastMessage = capText(record.lastMessage, PARTIAL_MESSAGE_MAX_CHARS);
  if (record.reasoning !== undefined) partial.reasoningTail = REASONING_LABEL + tailText(record.reasoning, PARTIAL_REASONING_MAX_CHARS);
  return partial;
}

/** A folder whose HEAD moved across the run, and the commit it moved from. */
interface MovedHead { dir: string; before: string }

/**
 * A32: what a run that moved HEAD tells the caller. A49 round 2 (pre-merge review, three reviewers): it used to say
 * `git show HEAD` and `git reset --soft HEAD~1` with no folder — for a worktree run, or a resume that worked in its
 * session's folder, run in the project those commands show and UNDO THE USER'S OWN COMMIT; and HEAD~1 undoes one commit
 * of however many grok made. So it names each folder whose HEAD moved and the commit it moved from, and says that a
 * worktree's commit is on its branch, where `grok_build_worktree` diff/apply (uncommitted changes only) do not see it.
 */
function commitNotice(moved: MovedHead[], worktreePath: string | undefined, plan: boolean): string {
  const lead = plan
    ? '⚠️ plan은 읽기 전용이어야 하지만 이 실행이 git 커밋을 만들었습니다(또는 HEAD를 다른 커밋으로 옮겼습니다). '
    : '⚠️ 이 위임이 git 커밋을 만들었습니다(또는 HEAD를 다른 커밋으로 옮겼습니다). ';
  const folders = moved.map(({ dir, before }) => {
    const inWorktree = worktreePath !== undefined && sameDirectory(dir, worktreePath)
      ? ' 이 폴더는 격리 worktree라 커밋은 그 브랜치에 있고, `grok_build_worktree` diff/apply는 커밋된 내용을 가져오지 않습니다.'
      : '';
    const undo = '(브랜치가 바뀌었다면 reset 대신 원래 브랜치로 checkout).';
    const quoted = shellDir(dir);
    // No inline command for a folder no quoting survives in both shells — it is named, and the commands are to be run
    // inside it (see shellDir).
    const how = quoted
      ? `\`git -C ${quoted} log --stat ${before}..HEAD\`로 확인하고, 의도한 커밋이 아니라면 \`git -C ${quoted} reset --soft ${before}\`로 `
        + `되돌리세요${undo}`
      : `그 폴더 안에서 \`git log --stat ${before}..HEAD\`로 확인하고, 의도한 커밋이 아니라면 그 폴더 안에서 \`git reset --soft ${before}\`로 `
        + `되돌리세요${undo} (폴더 이름에 따옴표나 제어 문자가 있어 명령에 폴더를 넣지 않았습니다.)`;
    return `${dir}의 HEAD가 ${before.slice(0, 12)}에서 움직였습니다 — ${how}${inWorktree}`;
  });
  return `${lead}이 래퍼는 자동 커밋을 하지 않으며, 커밋된 파일은 작업 트리에서 사라져 filesChanged가 과소보고합니다. `
    + folders.join(' ');
}

/**
 * v0.2.37 pre-merge review, round 2: a folder as it goes into a command the reader will paste — or undefined when no
 * form is read literally by both shells a Claude Code user pastes into (Git Bash and PowerShell). MEASURED on a4005a3
 * with the notice's own text in both: inside DOUBLE quotes `a$b` became `a` (and `reset --soft` undid the user's commit
 * in a clone at `a`), `$(…)` ran, a backtick became an escape, and a trailing backslash left the quote open (bash) or,
 * with a space in the path, folded the rest of the command into -C (PowerShell 5.1 re-quoting a native argument).
 * Single quotes are literal in both. On win32 the path goes out with forward slashes, which git accepts, so no
 * backslash is left to meet a quote; a POSIX backslash is an ordinary name character and is kept.
 *
 * A single quote itself has no quoting that works in both (bash has no escape inside '…', PowerShell doubles it), and
 * PowerShell also ends a single-quoted string on the typographic quotes U+2018..U+201B; a control character breaks the
 * line the command is shown on. cmd.exe is not served — it has no single quotes, and Claude Code runs Bash or PowerShell.
 *
 * Round 3: a rooted win32 path with no drive (`\Users\…`, which `isAbsolute` accepts) went out as `/Users/…`, and Git
 * Bash's path conversion rewrote that to `C:/Program Files/Git/Users/…` (measured: exit 128, HEAD untouched). It now
 * gets the root it was resolved against — the server cwd's drive, or its share when that cwd is UNC — as `dirExists`
 * and the spawn resolved it. UNC (`\\…`) keeps its two leading slashes, which Git Bash leaves alone.
 */
export function shellDir(dir: string, platform: NodeJS.Platform = process.platform): string | undefined {
  const rooted = platform === 'win32' && /^[\\/](?![\\/])/.test(dir) ? win32.resolve(dir) : dir;
  const path = platform === 'win32' ? rooted.split('\\').join('/') : dir;
  for (const ch of path) {
    const c = ch.codePointAt(0)!;
    if (ch === "'" || (c >= 0x2018 && c <= 0x201b) || c < 0x20 || c === 0x7f) return undefined;
  }
  return `'${path}'`;
}

// Turns a completed (non-spawn-error) grok spawn result into a DelegateResult:
// timeout → parse (auth_error/grok_error) → plan-success → EndTurn success/failure.
function classifySpawnResult(r: SpawnResult, input: DelegateInput, ctx: ClassifyCtx): DelegateResult {
  const {
    mode, billing, timeoutMs, filesChanged, worktreePath, planWroteFiles, committed, mintedSession,
  } = ctx;

  // B1: a killed or unparseable run printed no envelope, so `sid` below never exists for it.
  // The minted id is the only handle those branches can offer — and they are precisely the
  // expensive ones (82 of the owner's 845 recorded delegations timed out with nothing to resume).
  // A53: a handle only to a session grok made — see ClassifyCtx.mintedSession.
  const handle = (res: DelegateResult): DelegateResult => {
    if (!res.sessionId) {
      const minted = mintedSession();
      if (minted) res.sessionId = minted;
    }
    return res;
  };

  // A68: grok began an interactive sign-in and was stopped there (sign-in-watch.ts) — ahead of the cap, which may also
  // have been reported. grok had started no session (measured, 1.0.70: no session folder; 1.0.52 wrote the turn first), and
  // `handle` offers the minted id only when that folder exists (A53).
  if (r.signInStarted) {
    return handle({
      status: 'auth_error', mode, billing, message: signInStartedMessage(mode),
      ...(r.stderr ? { rawStderrTail: r.stderr.slice(-RAW_STDERR_TAIL_CHARS) } : {}), filesChanged, worktreePath,
    });
  }

  if (r.timedOut) {
    // Device-OAuth block → timeout (2026-07-13). stderr-only device markers — never stdout.
    if (isTimedOutDeviceAuth(r.stderr)) {
      return handle({
        status: 'auth_error', mode, billing,
        message: authNeededMessage(mode, { timedOutDeviceFlow: true }),
        rawStderrTail: (r.stderr || '').slice(-RAW_STDERR_TAIL_CHARS), filesChanged, worktreePath,
      });
    }
    // Design 2026-12-21 §6.2: what grok had done when the budget ran out, from its own record — status stays timeout.
    const next: TimeoutNext = mintedSession() !== undefined ? 'session'
      : input.forkSession === true ? 'none'
        : input.resumeSessionId !== undefined ? 'resume' : input.continueSession ? 'continue' : 'none';
    return handle({
      status: 'timeout', mode, billing,
      message: timeoutMessage(timeoutMs, next, ctx.record !== undefined, defaultTimeoutMs(input)),
      filesChanged, worktreePath,
      ...(ctx.record ? { partial: partialOf(ctx.record) } : {}),
    });
  }

  // A106: ahead of the envelope — a kill can leave a whole one behind, and this run was still not finished.
  if (r.stopped) {
    return handle({
      status: 'cancelled', mode, billing, message: CANCELLED_RUN_MESSAGE, filesChanged, worktreePath,
      ...(ctx.record ? { partial: partialOf(ctx.record) } : {}),
    });
  }

  let parsed;
  try {
    parsed = parseGrokResult(r.stdout);
  } catch {
    const tail = (r.stderr || r.stdout).slice(-RAW_STDERR_TAIL_CHARS);
    if (looksLikeAuthFailure(r.stderr, r.stdout)) {
      return handle({
        status: 'auth_error', mode, billing, message: authNeededMessage(mode),
        rawStderrTail: tail, filesChanged, worktreePath,
        ...(saysCredentialRefused(r.stderr, r.stdout) ? { credentialRefused: true as const } : {}),
      });
    }
    // docs/09 §4 J: xAI refused the turn for payment (402) or as rate limited (429) — modelRefusal. After auth, because a
    // rejected credential is the auth branch's. Ahead of the profile and sandbox readings, because a run that reached the
    // model API was stopped by neither. stderr only, as with A33 below.
    const refusal = modelRefusal(mode, r.stderr);
    if (refusal) {
      return handle({
        status: 'grok_error', mode, billing, ...refusal,
        rawStderrTail: tail, filesChanged, worktreePath,
      });
    }
    // A54 ①: a resume refused over a profile change — the profile it got, where from, and the flag that resumes it. Ahead
    // of A33 (whose words this refusal does not contain); resume/continue only, as only they carry a session's profile.
    const mismatch = input.resumeSessionId !== undefined || input.continueSession ? resumeProfileMismatch(r.stderr) : undefined;
    if (mismatch) {
      return handle({
        status: 'grok_error', mode, billing, message: resumeProfileMessage(mismatch, ctx.sandbox),
        rawStderrTail: tail, filesChanged, worktreePath,
      });
    }
    // A33: auth is checked first on purpose — a 401 means the run REACHED the model layer, so
    // whatever the sandbox did, it is not what stopped it.
    if (looksLikeSandboxRefusal(r.stderr)) {
      return handle({
        status: 'grok_error', mode, billing, message: sandboxRefusalMessage(r.stderr, ctx.sandbox),
        rawStderrTail: tail, filesChanged, worktreePath,
      });
    }
    // A33: the old text here named a cause this branch never established. All the code knows is
    // that the run ended without a result envelope — stdout may have been malformed, or (far
    // more often, measured) empty because grok died before producing one. Point at the evidence
    // instead of inventing an explanation for it.
    return handle({
      status: 'grok_error', mode, billing,
      message: 'Grok Build가 결과를 반환하지 않았습니다 (출력에 결과 envelope이 없음). 실제 사유는 rawStderrTail을 확인하세요.',
      rawStderrTail: tail, filesChanged, worktreePath,
    });
  }

  const sid = parsed.sessionId;

  // B3: every branch below has a PARSED envelope, so every one of them can report what the run
  // spent. `finish` exists so a future branch cannot be added that quietly drops it — the old
  // shape (`withSession({...}, sid)` at each site) is exactly how `sessionId` came to be missing
  // from the pre-parse branches.
  const finish = (res: DelegateResult) => handle(withUsage(withSession(res, sid), parsed));

  // Auth on the measured error envelope only — never scan successful assistant text.
  // A completed/plan summary can mention `grok login` (docs, comments) without being unauth.
  if (parsed.isError && looksLikeAuthFailure(r.stderr, r.stdout, parsed.text)) {
    return finish({
      status: 'auth_error', mode, billing,
      message: authNeededMessage(mode),
      rawStderrTail: (r.stderr || '').slice(-RAW_STDERR_TAIL_CHARS) || undefined,
      filesChanged, worktreePath,
      ...(saysCredentialRefused(r.stderr, r.stdout, parsed.text) ? { credentialRefused: true as const } : {}),
    });
  }

  // Other CLI error envelopes (not auth) — never treat as a successful plan/delegate.
  if (parsed.isError) {
    // docs/09 §4 J: the measured 402 and 429 land here, in the envelope's text and on stderr (modelRefusal).
    const refusal = modelRefusal(mode, parsed.text ?? '', r.stderr);
    if (refusal) {
      return finish({
        status: 'grok_error', mode, billing, ...refusal,
        rawStderrTail: (r.stderr || '').slice(-RAW_STDERR_TAIL_CHARS) || undefined,
        filesChanged, worktreePath,
      });
    }
    return finish({
      status: 'grok_error', mode, billing,
      message: (parsed.text || 'Grok Build가 오류로 종료했습니다.').trim(),
      rawStderrTail: (r.stderr || '').slice(-RAW_STDERR_TAIL_CHARS) || undefined,
      filesChanged, worktreePath,
    });
  }

  // Plan mode: 1.0.3 ends `end_turn` + text and does not edit; 0.2.x used `Cancelled` + text.
  // Any parsed result WITH text is a successful plan (not an error). A42: both returns go through
  // `finish` — they used withSession, so a plan never reported what it spent (B3) and a plan whose
  // envelope named no session lost the id it was started under (B1).
  if (input.plan) {
    const planText = (parsed.text ?? '').trim();
    if (!planText) {
      // docs/09 §4 J: an empty plan whose stderr carries a 402 or 429 refusal failed on that, not on the plan — stderr only,
      // as the unfinished-run check below (the Grok falsification found this branch returned first).
      const refusal = modelRefusal(mode, r.stderr);
      if (refusal) {
        return finish({
          status: 'grok_error', mode, billing, ...refusal,
          rawStderrTail: r.stderr.slice(-RAW_STDERR_TAIL_CHARS) || undefined,
          filesChanged, worktreePath,
        });
      }
      return finish({
        status: 'grok_error', mode, billing, message: 'Grok Build가 계획을 반환하지 않았습니다.', filesChanged, worktreePath,
      });
    }
    // A plan that edited the tree is still a plan the caller asked for, so the status stays
    // `completed` — but it must never look clean. `planWroteFiles` is the machine signal and the
    // message is the human one, because a caller reading only `status` would otherwise proceed to
    // delegate on top of writes it does not know happened.
    //
    // C1: these two messages used to ASSERT that grok 1.0.13 ignores `--permission-mode plan`.
    // That was measured then; on 1.0.30 (re-measured 2026-09-22) plan refused the write (no file
    // created, stopReason `cancelled`), and whether the version or the allow rules of the day made
    // that difference can no longer be told — allow rules approved writes under plan on 1.0.41/1.0.44
    // too (contract §6). Since A50 a plan also carries PLAN_DENY_ARGS, and since A60 PLAN_DISALLOWED_TOOLS_ARGS for
    // the scheduled and background tools those rules missed on grok 1.0.13/1.0.30;
    // the check stays exactly as it is anyway, and only the blame was removed. A
    // user-facing string must not pin a version claim about a CLI that updates itself, because
    // `planWroteFiles === true` is a fact about THIS run whatever the current grok does with the flag.
    return finish({
      status: 'completed', mode, billing, summary: parsed.text, filesChanged, worktreePath,
      planWroteFiles,
      ...(committed === undefined ? {} : { committed }),
      ...planMessage(planWroteFiles, committed, ctx.moved, worktreePath, ctx.otherRun),
    });
  }

  // Exit code is 0 even on cancel — success is decided by stopReason
  // (1.0 `end_turn` or legacy `EndTurn`; see isSuccessfulStopReason).
  // Non-success: only stderr auth markers (same rule as timeout — do not scan text).
  if (!isSuccessfulStopReason(parsed.stopReason)) {
    if (looksLikeAuthFailure(r.stderr)) {
      return finish({
        status: 'auth_error', mode, billing,
        message: authNeededMessage(mode),
        rawStderrTail: r.stderr.slice(-RAW_STDERR_TAIL_CHARS) || undefined,
        filesChanged, worktreePath,
        ...(saysCredentialRefused(r.stderr) ? { credentialRefused: true as const } : {}),
      });
    }
    // docs/09 §4 J: a 402 or 429 grok reported on stderr (modelRefusal) — stderr only, as the auth check above, never the
    // envelope's text. This shape was not measured (the measured 402 and 429 are error envelopes); grok's text is the evidence.
    const refusal = modelRefusal(mode, r.stderr);
    if (refusal) {
      return finish({
        status: 'grok_error', mode, billing, ...refusal,
        rawStderrTail: r.stderr.slice(-RAW_STDERR_TAIL_CHARS) || undefined,
        filesChanged, worktreePath,
      });
    }
    return finish({
      status: 'grok_error', mode, billing,
      message: `Grok Build가 완료되지 않았습니다 (stopReason: ${parsed.stopReason || 'unknown'}). ${parsed.text}`.trim(),
      rawStderrTail: r.stderr.slice(-RAW_STDERR_TAIL_CHARS) || undefined,
      filesChanged, worktreePath,
    });
  }

  // Bundle 6: a verify run asked for VERIFY_OUTPUT_SCHEMA, so its checklist comes back as fields when grok could read the
  // answer in that shape — and when it could not, the run still completed (the edits happened), so it says why beside it.
  // `summary` stays text with the checklist in it (docs/04; docs/07's consumers read it): the final answer rendered when it
  // was read (renderVerifyReport — grok's own text was a stack of JSON, measured), grok's own text when it was not.
  const verify = input.check ? verificationOf(parsed) : {};
  const summary = verify.verification ? renderVerifyReport(verify.verification) : (parsed.text || '(no summary)');
  const commitMessage = committed === true ? commitNotice(ctx.moved, worktreePath, false) : undefined;
  const message = verify.verificationError !== undefined
    ? joinMessage(commitMessage, `검증 체크리스트를 필드로 읽지 못했습니다: ${capText(verify.verificationError, VERIFY_ERROR_MESSAGE_CHARS)}`)
    : commitMessage;
  return finish({
    status: 'completed', mode, billing,
    summary,
    filesChanged, worktreePath,
    // A32: `committed` is stated whenever it could be read, so a caller can gate on the machine
    // signal instead of parsing prose. The message fires only on true — a run that behaved needs
    // no warning, and undefined means unverifiable, which must not read as either answer.
    ...(committed === undefined ? {} : { committed }),
    ...verify,
    ...(message === undefined ? {} : { message }),
  });
}

/**
 * A49 (docs/10, MEASURED 2026-09-28 through the v0.2.36 bundle with a stand-in grok that committed and then ended): the
 * branches above state `committed` on completed runs only. A grok that committed and then exited 1 came back as
 * `grok_error`, one that ran past the cap as `timeout` — neither with `committed`, neither message naming the commit, and
 * the history row recorded nothing. Every shipped prompt stops on a non-completed status and shows only the message, so
 * a commit, which bypasses the diff-review gate, went unreported exactly when the run also failed. HEAD is read around
 * every spawn that ran, so the fact exists whatever the ending: state it on every status, `false` included ("could be
 * read" — as A32 says of completed runs), and name a commit after the failure's own message, which stays first.
 * A49 round 2: the plan's `planWroteFiles` had the same gap (measured around every plan spawn, reported on a completed
 * plan only) — a plan that rewrote a file and then timed out said nothing. It is stated on every ending too.
 */
function noteMeasurements(result: DelegateResult, m: {
  committed: boolean | undefined; planWroteFiles: boolean | undefined; moved: MovedHead[];
  worktreePath: string | undefined; plan: boolean;
}): DelegateResult {
  let out = result;
  if (m.committed !== undefined && out.committed === undefined) {
    out = { ...out, committed: m.committed };
    if (m.committed) out.message = joinMessage(out.message, commitNotice(m.moved, m.worktreePath, m.plan));
  }
  if (m.plan && m.planWroteFiles !== undefined && out.planWroteFiles === undefined) {
    out = { ...out, planWroteFiles: m.planWroteFiles };
    if (m.planWroteFiles && !m.committed) out.message = joinMessage(out.message, PLAN_WROTE_MESSAGE);
  }
  return out;
}

const joinMessage = (first: string | undefined, next: string): string => (first ? `${first} ${next}` : next);

/**
 * A39: how long a prompt may be and still go on argv, per platform — a longer one reaches grok through
 * `--prompt-file`. That file puts the whole prompt on disk for the run, so the bound stays close to what
 * argv can carry (the first limit, 8,000 everywhere, sent far more through it — pre-merge review).
 * Measured 2026-09-25 with `--single=<prompt>` as one argument:
 *   win32  ONE command line of at most 32,767 UTF-16 units, and quoting can double an argument (each
 *          `"` becomes `\"`): an all-quote prompt started at 16,300 and failed at 20,000; plain ASCII
 *          and Hangul started at 32,000. 15,000 is sized for that doubled worst case plus grok's other
 *          arguments — so plain text between 15,000 and about 32,000 units takes the file although argv
 *          would hold it. A 40,000-char prompt could not start at all (ENAMETOOLONG).
 *   Linux  one argument of at most 131,072 BYTES (MAX_ARG_STRLEN): 131,060 started and 131,072 failed
 *          (E2BIG); 60,000 Hangul characters (180 KB) failed. Almost exact here: the ~60 bytes between
 *          131,000 and what started take the file although argv held them.
 *   macOS  NOT measured. It limits the total of arguments and environment (ARG_MAX), not one argument,
 *          so the Linux figure is conservative there: prompts from 131,000 bytes up to that total take
 *          the file although argv would likely hold them.
 */
export const ARGV_PROMPT_LIMIT_WIN32_UNITS = 15_000;
export const ARGV_PROMPT_LIMIT_POSIX_BYTES = 131_000;

export function promptFitsArgv(prompt: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32'
    ? prompt.length <= ARGV_PROMPT_LIMIT_WIN32_UNITS
    : Buffer.byteLength(prompt, 'utf8') <= ARGV_PROMPT_LIMIT_POSIX_BYTES;
}

type PromptArgv = { ok: true; args: string[]; dir?: string } | { ok: false; message: string };

function promptArgv(prompt: string): PromptArgv {
  // `--single=<value>`, not `-p <value>`: as a bare option value clap refuses anything
  // starting with `-`, so a prompt like "- Refactor the module" exited 2 with empty stdout
  // and no model call, which this wrapper then reported as unparseable grok output.
  // Measured 1.0.13: `-p "- Refactor"` → exit 2; `"--single=- Refactor"` → exit 0, and the
  // equals form is identical for ordinary, multi-line and quoted prompts.
  if (promptFitsArgv(prompt)) return { ok: true, args: [`--single=${prompt}`] };
  // `--prompt-file` takes the text, a leading `-` included (contract §1, measured 2026-09-22); like `--single=`, grok
  // trims leading and trailing whitespace from it (measured 2026-09-30).
  // The file holds the whole prompt, so it goes in a private directory (0700 from mkdtemp), is
  // written 0600, and is removed as soon as the run returns.
  let dir: string | undefined;
  try {
    dir = mkdtempSync(join(tmpdir(), 'grok-prompt-'));
    const file = join(dir, 'prompt.txt');
    writeFileSync(file, prompt, { encoding: 'utf8', mode: 0o600 });
    return { ok: true, args: ['--prompt-file', file], dir };
  } catch (e) {
    if (dir) {
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
    }
    const cause = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `긴 프롬프트(${prompt.length}자)를 임시 파일로 grok에 넘기지 못했습니다: ${cause}` };
  }
}

/** The run, then the prompt file removed whatever happened: it holds the whole prompt (contract §1, Grok's review). */
async function spawnThenRemove(
  spawnFn: SpawnFn, args: string[], cwd: string, env: NodeJS.ProcessEnv, timeoutMs: number, promptDir: string | undefined,
  signal: AbortSignal | undefined,
): Promise<SpawnResult> {
  try {
    return await spawnFn(args, cwd, env, timeoutMs, signal);
  } finally {
    if (promptDir) {
      try { rmSync(promptDir, { recursive: true, force: true }); } catch { /* a scanner may hold it on win32 */ }
    }
  }
}

/**
 * A59 (docs/10; contract §1 ③ — MEASURED 2026-09-30 on grok 1.0.41/1.0.44 and 2026-10-12/13 on 1.0.50 and 1.0.52,
 * win32 and Linux, zero quota, a loopback recording what grok sent the model): a prompt of 99,977 bytes or more, counted
 * after grok trims its ends, is not sent whole. grok writes it to <session>/prompts/prompt_<N>.txt (N is the turn's
 * prompt_index, so a resumed or continued turn writes prompt_1, prompt_2…) and sends the model the beginning, the end and a
 * note — a pointer to the missing lines in that file, or, when it could not hand the file over (on win32 every path of
 * 260+ characters), that the excerpt is all there is. Either way the result said `completed` and nothing else, and grok's
 * file note tells the model not to mention the omission to the user. Files the prompt @-mentions count too, and when
 * they overflow the request grok keeps the prompt whole (up to about 75 KB) and cuts the files at their end (MEASURED on
 * 1.0.52, review round 8); so does the block of a skill the prompt invokes as `/name`, which repeats the prompt twice
 * (MEASURED on 1.0.52, review round 13: a 52,010-byte prompt and a 3 KB skill were cut).
 *
 * This adds a warning to `message`, and only that (owner, 2026-10-12): status, isError and the history row stay as they
 * were. An auth_error gets none: on the measured path the first request was refused before the model saw anything, and a
 * run that ends in auth_error has to be repeated after a login — that run reports it. Other failures after grok wrote the
 * file and the turn do get it — 1.0.52 ends a refused session in a timeout (review round 6), a 429 ends in an error, a
 * 500 in a timeout (round 7) — so the sentences speak of what grok put in its request, not of what the model got. A
 * continue that ends with no envelope names no session and gets none.
 * - The gate (mayBeCut) counts the string handed to grok — suffix in, untrimmed. Trimming only removes bytes, so this
 *   never counts less than grok did, except for what grok adds to the prompt and counts too (MEASURED, rounds 7 and 13):
 *   a prompt that may mention a file (MENTION) or invoke a skill (mayInvokeSkill) is looked at whatever its size. The same
 *   gate decides whether a listing is taken before the spawn, where the folder can be named then (below).
 * - Files an @-mention attached follow the frame in a reminder block — in the prompt file after "\n</user_query>", in the
 *   history line before grok's note, on turns grok did not cut as well (MEASURED on 1.0.50 and 1.0.52, review round 7).
 *   grok numbers each line of an attached file (MEASURED on 1.0.52), so neither the block nor grok's note holds a line
 *   that starts with the closing tag; the prompt can. So the last such line ends the query. The block's end is its end
 *   tag after an empty line — its other empty lines, between entries and in an empty file's, are followed by other tags;
 *   in a history line it has lost that end where grok cut the files, and grok's note follows the cut after an empty line
 *   (MEASURED on 1.0.52, review round 8). No comparison reads the block. grok's note is the last of its marks that starts
 *   a line after the query — a mark an attached file quotes sits inside a numbered line (review round 10).
 * - A skill the prompt invokes follows the frame in its own block, ahead of any reminder: "\n<skill_information>\n" up to
 *   a line "</skill_information>", in the prompt file and the history line (MEASURED on 1.0.52, review round 13). grok
 *   runs `/name` as a skill only where the trimmed prompt starts with it, in any case; the block holds the skill's text
 *   and the prompt again, twice, unnumbered. So for a prompt that may invoke one the query ends where that block opens,
 *   and what follows the query is read after the block's last line that starts with its end tag: grok kept that end when
 *   it cut the block's middle (its note names "skill instructions lines …"), and neither the reminder after it nor the
 *   note holds such a line. Such a turn needs a known mark to be cut, as after a reminder; one with no line that starts
 *   with the end tag is never whole (a prompt that quotes that line at a line start stands in for a lost one — a later
 *   layout's case: grok kept the end on 1.0.52, review round 14). In a history line a block that kept its end is not
 *   read; one that lost it is (below). In a prompt file that ends in the attached files' block, a frame that holds
 *   the two lines that open a skill's block is not taken for another prompt's by its length where this prompt may
 *   invoke a skill, and, for any prompt, a frame of exactly this prompt that they follow is not taken for this prompt's
 *   (holdsPrompt).
 * - The prompt is compared as grok keeps it (MEASURED): its ends trimmed of Unicode White_Space, as Rust's trim() does —
 *   space, TAB, LF, VT, FF, CR, U+0085, U+00A0, U+1680, U+2003, U+2028 and U+3000 went from the front; U+200B and the
 *   controls tried outside White_Space (U+0001, U+001B, U+007F) stayed. A leading run of White_Space and U+FEFF is left out
 *   of every side of a comparison (leadTrimmed): grok versions differ inside it. Nothing else changes: a CRLF or a lone CR
 *   inside stays as it was in the file and in the history. Removing more than that let a prompt that differs only in its
 *   spacing pass for this one (review round 3).
 * - A prompt file is this run's when this run wrote it and it holds this prompt. grok saves the whole request in it
 *   verbatim, "<user_query>\n" + prompt + "\n</user_query>" (MEASURED), so the file says whose prompt it is. The recorded
 *   query does not: it is the beginning, a short omission mark and the end, and every prompt ends in the same suffix — two
 *   prompts that differ only in lines grok left out were recorded alike (MEASURED). Two runs can share a session at once
 *   (MEASURED: a second resume ran to completion and recorded its turn while the first waited for the model), and two that
 *   start together get the same prompt_index, the later file replacing the earlier one (MEASURED on 1.0.50 and 1.0.52: two
 *   resumes 23–24 ms apart both wrote prompt_1).
 * - In the folder of the id minted for this run, this run's turn is prompt_index 0 — a concurrent --continue can join
 *   that session, and its turns come later — so prompt_0.txt is this run's unless holdsPrompt finds it cannot hold this
 *   prompt (too short, or grok's frame around text without this prompt in it or longer than this prompt's file can be).
 *   One that holds this prompt with more around it still is (a later layout, or a run that joined in the same instant
 *   with a prompt containing this one: the file holds this prompt whole), and so is one that holds less of it at an end
 *   (a grok that trims more than this wrapper does — or, not told apart, a joined run whose prompt is part of this one).
 *   With line 0 recorded, no other number's file is this run's; without it (a later grok that numbers otherwise) the
 *   content decides there too (review round 5).
 * - "This run wrote it": against a listing taken before the spawn wherever the folder can be named then (a minted id
 *   holds nothing yet; a resume the index finds — a new name, or one rewritten by a rewound session that reuses a number).
 *   Otherwise by its time (writtenByTime): from the spawn, minus 100 ms for a file system's coarser clock (file times
 *   trailed the process clock by up to 3.45 ms, review round 3) or 2 s for a time in whole seconds (FAT keeps 2-second
 *   times), to 3 s after the check (FAT may round a time up; later is a skewed clock). A file dated before that is an
 *   earlier run's — the same prompt re-sent right after an earlier run put that run's file 1.4–1.5 s before this one's
 *   (MEASURED); with whole-second times both files fall inside it and both are named, attributed to nothing.
 * - Exactly one such file is named as this run's — unless another cut turn of this prompt, among the lines read, left no
 *   file: the same prompt sent at once by another run, whose file this may be, so it is named without being called this
 *   run's (review round 4); nor when a later turn of this prompt was kept whole: this run's turn may be that one — grok
 *   cuts a prompt by the files it @-mentions too, and those change between runs (review round 9). Under a listing any
 *   other turn of this prompt kept whole counts, the lines read being those grok appended during the run (below; review
 *   round 10: two resumes of one prompt at once, the files grown between their reads). A number has a file only by one
 *   read here — under a listing, one written during the run, so a turn recorded during the run over an older file left
 *   none (review round 5). In the minted folder with line 0 recorded only that line is looked at, here and below. More
 *   than one such file (the same prompt sent at once) are named without calling any of them this run's.
 * - What grok's request told the model is grok's note on that file's turn — the last of its marks that starts a line
 *   after the query, in the query's own text part — on the latest chat_history.jsonl line of that prompt_index whose
 *   query can be this prompt (whole, or at least 1,000 characters of its beginning and of its end with a short mark
 *   between). No such line: nothing is said about what the request held. That line holds the prompt whole and no note
 *   follows it, nor a block that lost its end: grok cut neither the prompt nor its files, and nothing is said at all.
 *   Otherwise the line shows what grok left out — the prompt's middle where the query is cut; the files' end where grok's
 *   file note names attached lines ("attached context lines …", MEASURED on 1.0.52), or its not-saved note follows a
 *   block that lost its end before it — where the prompt may mention a file (MENTION) and the attached files' tag comes
 *   before the note (review rounds 11–12: an @ that attaches nothing, such as an annotation, is no file, and a quoted tag
 *   where nothing could be attached is none) — and the sentence for grok's file note or its not-saved note names that
 *   (a note on a line that shows neither: "part of the request"); with no note this wrapper knows, no part is named —
 *   such a line is no proof of a cut, as a shorter look-alike prompt recorded whole matches it the same way (Grok's
 *   step-5 follow-up on review round 9). Never inferred from the path's length: the 260 rule is grok-version behaviour
 *   (measured 1.0.41 to 1.0.52) that a later grok can drop, and the joined path is not grok's own for a \\?\ home, a `.`
 *   segment or an 8.3 name (Grok, rounds 1–2).
 * - The history is read from its size before the spawn where a listing was taken — the lines written during the run,
 *   however much follows them (review round 4: a turn further back than the last 8 MiB was not seen) — and otherwise in its
 *   last 8 MiB. That rests on grok appending to it (MEASURED: when a second run found the first run's turn unanswered,
 *   grok added a reminder line after it and left that turn's line as it was); one shorter than before the spawn is read in
 *   its last 8 MiB, where lines from before the run pass for ones written during it under the listing rules below — an
 *   earlier turn of this prompt can then doubt this run's file, or decide whether a run whose own turn shows no cut gets
 *   the hedged sentence or nothing (review rounds 12–13). A line counts as cut only when grok's note follows the query — a
 *   known mark, or, where what follows the query opens with neither a reminder nor a skill's block, any text (review round
 *   7: a note in other words); grok adds a note only when it cut (MEASURED). Where it opens with one, text that holds no
 *   known mark is no note: a later layout's trailer would otherwise read as a cut on every mention (review rounds 9–10),
 *   and a block that lost its end with no known mark after the query (a later layout, or a reworded note) leaves the line
 *   neither cut nor whole (review round 9).
 * - No file of this run:
 *   - a line of this prompt holds it whole and — without a listing — has a higher prompt_index than any cut line of it,
 *     or — under one — no line of it is cut: grok did not cut it, nothing is said, and other runs' files are theirs
 *     (review round 10: cut on an earlier run, the files made smaller as the advice says, kept whole on this one; round
 *     11: under a listing the lines read are those grok appended during the run, so their order does not say which is
 *     this run's). A cut line after it may be this run's: the files an @-mention prompt attaches can grow between runs,
 *     so grok cuts one run's request and not another's (review round 9);
 *   - in the minted folder, turn 0 says the file was not saved: what grok left out was lost (prompt_0.txt is missing or
 *     cannot hold this prompt, whatever another run's file holds — review round 5);
 *   - otherwise, named without calling them this run's: outside the minted folder, the files that hold this prompt but
 *     were not written during the run where no listing could tell (a skewed clock, an earlier turn of the same prompt —
 *     such a file is read only when a line of this prompt carries its number), and those written during the run that
 *     could not be read for the prompt;
 *   - none of those but a cut line of this prompt (in the minted folder with line 0 recorded, turn 0's) — its file
 *     replaced, or never written: the same sentence without a file. Where a listing was taken only lines written during
 *     the run count, so a run grok refused before its turn says nothing (review round 4).
 * - Not covered: a continue that ends with no envelope names no session, so nothing is looked for. Without a listing (a
 *   continue, a resume the index did not find before the spawn, a run whose envelope names another session) the last
 *   8 MiB can hold an earlier cut turn of the same prompt — a run grok refused before its turn then gets the hedged
 *   sentence, and if that turn's file is gone, this run's own file is named without being called this run's. Runs that
 *   send one session the same prompt, or prompts that differ only where grok cuts, at the same time can be told another
 *   one's file or note when one of them failed before its turn or grok gave two of them one number (review rounds 5–6:
 *   nothing a run sees tells them apart) — or nothing, where grok's record lost the earlier run's line in that race
 *   (MEASURED once on 1.0.52, review round 9's final re-run: only the later run's turn was left, and its file). Without
 *   a listing an earlier whole turn of this prompt does not doubt the file, so two such runs at once can give the one
 *   grok kept whole the other's file and note, and a later whole turn silences the one grok cut that left no file
 *   (review rounds 10–11). Turns are ordered by prompt_index: a rewound session that records a lower number after a
 *   higher one is ordered by number, not by time (not measured — rewind is not reachable headless). In the minted folder
 *   without line 0, a joined run's whole turn of this prompt doubts this run's own prompt_0.txt (the hedge stays true).
 *   A history that shrank during the run is read in its last 8 MiB, as above (not seen: grok appended).
 *   The last mark that starts a line decides, so one in text grok put after its note would (none follows the note on
 *   1.0.52, MEASURED by review round 11). A grok that cuts below 99,977 bytes a prompt the gate does not take, or
 *   rewrites the prompt's content (its line ends, say), is not recognised: nothing is said — or, where
 *   the rewrite falls only in what grok left out of the recorded query, the hedged sentence without a file. Files grok
 *   never attached are not seen: it attaches the first 32 files a prompt @-mentions and drops the rest with no note and
 *   no file (MEASURED on 1.0.52, review round 9), so nothing is said of them, and a saved file holds the files grok
 *   attached, not every file the prompt names. Where what follows the query opens with a reminder or a skill's block, a
 *   note in other words or one that does not start a line leaves the turn not cut: neither cut nor whole where the query
 *   is cut or a block lost its end (this run's file is named without saying what grok's request held, and without one
 *   that turn says nothing), whole where both are whole. Where the block's end changed, a not-saved note, which does not
 *   say what grok left out, names the files' end. A skill's block that lost its end (a later layout) is read for grok's
 *   note, its text and the prompt in it too; a prompt that may invoke a skill and quotes the two lines that open the
 *   block ends its query there, so that turn is not this prompt's. Outside the minted folder a prompt file with a skill's
 *   block is named without being called this run's.
 */
export const OFFLOAD_MIN_BYTES = 99_977;
const OFFLOADED_MARK = '[Full request offloaded to file]';
const NOT_SAVED_MARK = '[Full request could not be saved to a file';
const QUERY_START = '<user_query>';
const QUERY_END = '</user_query>';
/** How grok frames the prompt in a prompt file and around the query in a history line (measured on 1.0.50 and 1.0.52). */
const FRAME_START = `${QUERY_START}\n`;
const FRAME_END = `\n${QUERY_END}`;
/**
 * What grok puts after the frame when the prompt @-mentions files (MEASURED on 1.0.50 and 1.0.52, review round 7): a
 * reminder block holding each file — inline, or a placeholder when it is too large — in the prompt file after
 * "\n</user_query>", and in the history line between that tag and grok's note. Its own end is the end tag after an empty
 * line (BLOCK_END): the block has empty lines between its entries and in an empty file's, but grok numbers each attached
 * line, so no other empty line is followed by that tag (review round 9); in a history line grok drops it with the files'
 * end when it cut them (MEASURED on 1.0.52, review round 8).
 */
const REMINDER_OPEN = '<system-reminder>';
const ATTACHED_START = `\n\n${REMINDER_OPEN}\n`;
const ATTACHED_END = '</system-reminder>';
const BLOCK_END = `\n\n${ATTACHED_END}`;
/** What grok's file note says when it left attached files' lines out (MEASURED on 1.0.52: "attached context lines …"). */
const ATTACHED_LINES = 'attached context lines';
/** The tag that holds the attached files inside that block (MEASURED on 1.0.50 and 1.0.52: "\n\n<attached_files>\n\n"). */
const ATTACHED_FILES = '<attached_files>';
/** How much of a prompt file that ends in that block is read beyond the frame: room for the attached files. */
const ATTACHED_ROOM_BYTES = 8 * 1024 * 1024;
/**
 * A prompt that may @-mention a file: grok counts the block it attaches, so such a prompt can be cut under 99,977 bytes
 * (MEASURED on 1.0.52: 99,976 bytes and a mentioned file were cut, review round 7). grok attached the file named by the
 * word after an @ that no letter, digit or underscore precedes — not x@f, _@f, 1@f or an @ after a Hangul or accented
 * letter; it did after a space, a TAB, U+3000, ":", ".", "#", "/", "-", "@" and at the start (MEASURED on 1.0.52) — and
 * it skips White_Space between the @ and the word: a space or two, a TAB, U+00A0, U+3000, U+0085, a line break and an
 * empty line all attached the word after them (MEASURED on 1.0.52, review round 13: "@ f.txt" attached f.txt). This
 * blocks fewer characters than grok and skips what \s does (U+0085, no \s, is a \S itself), so it errs toward looking:
 * a prompt it matches is looked at whatever its size.
 */
const MENTION = /(?<![\p{L}\p{Nd}_])@\s*\S/u;
/** The line that opens a skill's block after the frame, and its end tag (MEASURED on 1.0.52, review round 13). */
const SKILL_OPEN = '<skill_information>\n';
const SKILL_END = '</skill_information>';

/**
 * Where a skill's block opens after the query: the first "\n</user_query>" from `start` that the block's opening line
 * follows — after however many line breaks and spaces, as a reminder may follow it (opensWithReminder; review round 14:
 * matched only as grok 1.0.52 lays it out, one more line break read every uncut skill turn as cut). The first, not the
 * last: the block repeats the prompt and holds the skill's text, either of which can quote both lines. -1: none.
 */
function skillSeam(text: string, start: number): number {
  for (let at = text.indexOf(FRAME_END, start); at >= 0; at = text.indexOf(FRAME_END, at + FRAME_END.length)) {
    let i = at + FRAME_END.length;
    while (i < text.length && (text[i] === '\n' || text[i] === '\r' || text[i] === ' ' || text[i] === '\t')) i += 1;
    if (text.startsWith(SKILL_OPEN, i)) return at;
  }
  return -1;
}

/**
 * A prompt that may invoke a skill: grok runs `/name …` as the user-invocable skill of that name where the trimmed prompt
 * starts with it — after leading spaces or a U+FEFF and in any case, not on a later line or after other words — and
 * counts its block, which repeats the prompt twice (MEASURED on 1.0.52, review round 13: 35 bytes and a 120 KB skill,
 * 52,010 bytes and a 3 KB one were cut). Commands and Claude Code's skills get the same block — a command file in grok's
 * home or ~/.claude/commands, a skill in ~/.claude/skills, a `/user:` name (MEASURED on 1.0.44, 1.0.50 and 1.0.52, review
 * rounds 14–15). A "/" that names no skill only makes the wrapper look.
 */
function mayInvokeSkill(prompt: string): boolean {
  return leadTrimmed(prompt).startsWith('/');
}

/** Whether grok may have cut this prompt: 99,977 bytes or more as handed to it, or what grok may have added to it. */
function mayBeCut(prompt: string): boolean {
  return Buffer.byteLength(prompt, 'utf8') >= OFFLOAD_MIN_BYTES || MENTION.test(prompt) || mayInvokeSkill(prompt);
}
/** How much of chat_history.jsonl is read: what was written after its size before the spawn, or its end. */
const HISTORY_READ_BYTES = 8 * 1024 * 1024;
/** How long before the spawn a file of this run may be dated where no listing was taken, when its time is in whole
 * seconds — FAT keeps 2-second times. */
const MTIME_SLACK_MS = 2_000;
/** The same for a finer time: a file system stamps with a coarser clock than the one this process reads. */
const FILE_CLOCK_LAG_MS = 100;
/** How long after the check a file of this run may be dated — FAT may round a time up; later is a skewed clock. */
const CLOCK_TOLERANCE_MS = 3_000;
/** The longest omission mark grok may put between the beginning and the end it kept (measured: 65, line breaks in). */
const OMISSION_MAX_CHARS = 200;
/** The least of the prompt a cut query keeps at each end: grok kept about 94 KB and 4 KB (measured). A shorter match is
 * a query that only shares a first label and the wrapper's suffix — a one-line seed passed (found fixing review round 3). */
const KEPT_MIN_CHARS = 1_000;
/** What a prompt file may hold beyond the prompt: its <user_query> lines (27 bytes measured), with room for a later
 * layout's additions (review round 4: 2,000 bytes more inside the frame were taken for another prompt's file). */
const PROMPT_FILE_SLACK_BYTES = 64 * 1024;
/** How much shorter than this prompt a file may be and still hold it — grok may trim the ends a little differently. */
const PROMPT_END_SLACK_BYTES = 1024;
/** How many of the files a sentence that attributes nothing names — the latest. */
const NAMED_FILES_MAX = 3;
const PROMPT_FILE = /^prompt_(\d+)\.txt$/;

/** 'unattributed': files that could be this run's prompt file, none of them known to be — or none at all. */
export type OffloadTold = 'not_saved' | 'file' | 'unknown' | 'unattributed';

/** Unicode White_Space: what Rust's str::trim() takes off both ends. */
function isWhiteSpace(code: number): boolean {
  return (code >= 0x09 && code <= 0x0d) || code === 0x20 || code === 0x85 || code === 0xa0 || code === 0x1680
    || (code >= 0x2000 && code <= 0x200a) || code === 0x2028 || code === 0x2029 || code === 0x202f || code === 0x205f
    || code === 0x3000;
}

/**
 * The text without its leading run of White_Space and U+FEFF. grok versions differ inside that run (MEASURED): 1.0.50
 * keeps every U+FEFF and trims only what comes before the first; 1.0.52 drops a U+FEFF at the start, trims, then drops
 * one more — so of a space, a U+FEFF and a space 1.0.50 keeps the U+FEFF and a space, 1.0.52 a space. No comparison
 * looks at that run (review round 5: a U+FEFF then a blank first line lost grok's note).
 */
function leadTrimmed(text: string): string {
  let start = 0;
  while (start < text.length && (isWhiteSpace(text.charCodeAt(start)) || text.charCodeAt(start) === 0xfeff)) start += 1;
  return start === 0 ? text : text.slice(start);
}

/**
 * What UTF-8 gave grok (a lone surrogate is U+FFFD) with both ends trimmed of White_Space — Rust's trim(), and so the
 * most of the prompt a measured grok keeps: 1.0.50 stops at a U+FEFF and keeps it and all after it, 1.0.52 keeps less.
 * A loop, not a regex: a `[…]+$` alternative backtracks over a long inner run of spaces (review round 4: 160,000 of them
 * took 14.7 s and held the server).
 */
function trimmedOfWhiteSpace(prompt: string): string {
  const text = Buffer.from(prompt, 'utf8').toString('utf8');
  let start = 0;
  let end = text.length;
  while (end > start && isWhiteSpace(text.charCodeAt(end - 1))) end -= 1;
  while (start < end && isWhiteSpace(text.charCodeAt(start))) start += 1;
  return text.slice(start, end);
}

/** The prompt as compared: trimmedOfWhiteSpace without its leading run of White_Space and U+FEFF (leadTrimmed). */
export function keptByGrok(prompt: string): string {
  return leadTrimmed(trimmedOfWhiteSpace(prompt));
}

/**
 * Whether a file's time puts it within the run, where no listing was taken: from the spawn — minus 100 ms for a time
 * finer than seconds (a file system's coarser clock), 2 s for one in whole seconds (FAT) — to 3 s after the check.
 */
export function writtenByTime(mtimeMs: number, spawnedAtMs: number, checkedAtMs: number): boolean {
  const slack = mtimeMs % 1000 === 0 ? MTIME_SLACK_MS : FILE_CLOCK_LAG_MS;
  return mtimeMs >= spawnedAtMs - slack && mtimeMs <= checkedAtMs + CLOCK_TOLERANCE_MS;
}

/**
 * Whether a recorded query can be this prompt: the same, or — grok cut it — at least the prompt's first and last
 * KEPT_MIN_CHARS with a short mark between. Of the mark only its length is assumed, so another prompt can pass (one that
 * differs only where grok cut): this pairs a note with a file already known to be this run's, and says no more than
 * "may have been cut" without one.
 */
function isThisPrompt(query: string, prompt: string): boolean {
  if (query === prompt) return true;
  if (query.length >= prompt.length) return false;
  let head = 0;
  while (head < query.length && query.charCodeAt(head) === prompt.charCodeAt(head)) head += 1;
  let tail = 0;
  while (tail < query.length - head
    && query.charCodeAt(query.length - 1 - tail) === prompt.charCodeAt(prompt.length - 1 - tail)) tail += 1;
  return head >= KEPT_MIN_CHARS && tail >= KEPT_MIN_CHARS && query.length - head - tail <= OMISSION_MAX_CHARS;
}

/**
 * What grok's record of a turn shows it left out of its request: the prompt's middle (the recorded query is cut), the end
 * of the attached files (their block is cut off — MEASURED on 1.0.52, review round 8), or both.
 */
export interface CutParts { prompt: boolean; files: boolean }

/**
 * What grok added to the prompt that a sentence names as long with it: the files an @-mention attached, the block of a
 * skill the prompt invoked (review round 13).
 */
export interface Added { files: boolean; skill: boolean }

/**
 * How the sentences name what grok left out — unnamed when grok's note follows a turn that shows neither cut. `skill`:
 * a skill's block was part of what was long, so where neither the prompt nor the files were cut the advice is about it —
 * and about the prompt, which the block holds twice besides the skill's text (review round 14: a 52 KB prompt and a 3 KB
 * skill, where shortening the skill could not help).
 */
function cutWords(cut: CutParts | undefined, skill: boolean): { put: string; putPast: string; lost: string; advice: string } {
  const prompt = cut === undefined || cut.prompt;
  const files = cut?.files === true;
  const advice = files
    ? '프롬프트를 나누거나, 붙이는 파일을 줄이거나 @ 없이 경로만 적어 grok이 직접 읽게 해 다시 실행하세요.'
    : skill && !prompt
      ? '프롬프트나 /로 부른 스킬을 줄이거나, 그 스킬 없이 다시 실행하세요.'
      : '프롬프트를 나누거나, 긴 자료는 작업 폴더의 파일로 두고 그 경로를 프롬프트에 적어 다시 실행하세요.';
  if (prompt && files) {
    return {
      put: '요청에 프롬프트의 앞부분과 끝부분만 넣고 @로 붙인 파일의 뒷부분은 빼고',
      putPast: '요청에 프롬프트의 앞부분과 끝부분만 넣고 @로 붙인 파일의 뒷부분은 뺐으며',
      lost: '프롬프트의 가운데와 붙인 파일의 뒷부분은 모델에 닿지 않았습니다',
      advice,
    };
  }
  if (files) {
    return {
      put: '요청에서 @로 붙인 파일의 뒷부분을 빼고', putPast: '요청에서 @로 붙인 파일의 뒷부분을 뺐고',
      lost: '붙인 파일의 뒷부분은 모델에 닿지 않았습니다', advice,
    };
  }
  if (prompt) {
    return {
      put: '요청에 앞부분과 끝부분만 넣고', putPast: '요청에 앞부분과 끝부분만 넣었고',
      lost: '프롬프트의 가운데는 모델에 닿지 않았습니다', advice,
    };
  }
  return { put: '요청을 줄이고', putPast: '요청을 줄였고', lost: '요청의 일부는 모델에 닿지 않았습니다', advice };
}

/**
 * The sentence for a run whose request grok cut: what the files and grok's record of this run show, and no more. The record
 * says what grok put in its request to the model, not that the model got it — a request refused or never answered is
 * recorded the same way (review round 7: a 429 and a 500), so the sentences speak of the request. `cut` is what the
 * record of the tied turn shows grok left out (undefined: the prompt's middle, as before attached files were seen);
 * `added` what the subject names besides the prompt — by default the attached files, where grok cut them or under the
 * boundary, where only what grok added can have taken the request over it.
 */
export function offloadNote(
  promptBytes: number, files: readonly string[], told: OffloadTold, cut?: CutParts,
  added: Added = { files: cut?.files === true || promptBytes < OFFLOAD_MIN_BYTES, skill: false },
): string {
  const size = `프롬프트(${promptBytes.toLocaleString('en-US')}바이트)`;
  const subject = added.skill && added.files ? `${size}와 /로 부른 스킬, @로 붙인 파일이`
    : added.skill ? `${size}와 /로 부른 스킬이` : added.files ? `${size}와 @로 붙인 파일이` : `${size}가`;
  const { put, putPast, lost, advice } = cutWords(cut, added.skill);
  const unconfirmed = '이 실행의 프롬프트가 잘렸는지와 모델이 프롬프트를 다 받았는지는 확인하지 못했습니다.';
  if (told === 'unattributed' && files.length === 0) {
    return `${subject} 길어 grok이 잘랐을 수 있습니다 — 이 세션의 grok 기록에 이 프롬프트로 보이는 잘린 턴이 있지만 이 실행이 쓴 `
      + `파일을 찾지 못해, ${unconfirmed}`;
  }
  if (told === 'unattributed') {
    const shown = files.slice(-NAMED_FILES_MAX);
    const more = files.length > shown.length ? ` 외 ${files.length - shown.length}개` : '';
    return `${subject} 길어 grok이 잘랐을 수 있습니다 — 이 세션에 grok이 프롬프트 전문을 저장한 파일이 있지만(${shown.join(', ')}${more}) `
      + `그중 이 실행이 쓴 것을 하나로 가려내지 못해, ${unconfirmed}`;
  }
  if (files.length === 0) {
    return `${subject} 길어 grok이 잘랐습니다 — 이 실행의 grok 기록에 따르면 grok은 모델에 보낼 ${putPast} 전문을 파일로 넘기지 `
      + `못했습니다: ${lost}. ${advice}`;
  }
  const saved = `${subject} 길어 grok이 전문을 ${files[0]}에 따로 저장했습니다`;
  // After "@로 붙인 파일" a bare "그 파일" reads as the attached file: name the saved one (review round 9).
  const savedFile = cut?.files === true ? '저장한 파일' : '그 파일';
  if (told === 'not_saved') {
    return `${saved} — 이 실행의 grok 기록에 따르면 grok은 모델에 보낼 ${putPast} ${savedFile}은 넘기지 못했습니다: ${lost}. ${advice}`;
  }
  if (told === 'file') {
    return `${saved} — 이 실행의 grok 기록에 따르면 grok은 모델에 보낼 ${put} 빠진 줄은 ${savedFile}에서 읽으라고 적었습니다. `
      + '모델이 그 줄을 읽었는지는 확인하지 않았습니다.';
  }
  return `${saved}. 모델이 프롬프트를 다 받았는지는 확인하지 못했습니다.`;
}

/**
 * A session's own folder, when the index can name one. The id is joined into a path, so only a single path segment is
 * an id (review round 2: an envelope's `../../..` read a history outside sessions/).
 */
function sessionFolderOf(sessionId: string | undefined, index: SessionsIndex): string | undefined {
  if (sessionId === undefined || sessionId === '.' || sessionId === '..' || /[\\/]/.test(sessionId)) return undefined;
  const dir = findSessionDir(sessionId, index);
  return dir === undefined || !index.sessionFolder ? undefined : index.sessionFolder(dir, sessionId);
}

/**
 * Where this run's part of its session record starts, settled before the spawn (design 2026-12-21 §6.1) — undefined where
 * it cannot be: a `continue` names its session only after the run. A fresh run reads its minted session from byte 0; a
 * resume reads its session's folder from the record's size now. A fork runs under the minted id, and MEASURED on grok
 * 1.0.116 (2026-12-21, quota 0) its record begins with the original's lines rewritten to the fork's id — same length, so
 * it starts at the original's size (as A59 reads a fork's chat_history.jsonl); a start that is no line boundary there is
 * unread (session-record.ts), never guessed.
 */
interface RecordStart { fromByte: number; folder?: string }
function recordStartFor(
  mintedSessionId: string | undefined, input: DelegateInput, index: SessionsIndex,
): RecordStart | undefined {
  if (input.forkSession === true) {
    const original = sessionFolderOf(input.resumeSessionId, index);
    return mintedSessionId === undefined || original === undefined ? undefined : { fromByte: updatesSize(original) };
  }
  if (mintedSessionId !== undefined) return { fromByte: 0 };
  const folder = sessionFolderOf(input.resumeSessionId, index);
  return folder === undefined ? undefined : { fromByte: updatesSize(folder), folder };
}

/**
 * This run's part of its session record, after the spawn. The minted session's folder is the one grok made during the run,
 * found through `mintedDir` (the lookup the minted handle shares — asked once, A53); an index that cannot name folders is
 * not listed at all.
 */
async function readRunRecord(
  start: RecordStart | undefined, mintedSessionId: string | undefined, index: SessionsIndex,
  mintedDir: () => string | undefined,
): Promise<SessionRecord | undefined> {
  if (start === undefined) return undefined;
  let folder = start.folder;
  if (folder === undefined) {
    if (mintedSessionId === undefined || !index.sessionFolder) return undefined;
    const dir = mintedDir();
    folder = dir === undefined ? undefined : index.sessionFolder(dir, mintedSessionId);
  }
  return folder === undefined ? undefined : readSessionRecord(folder, start.fromByte);
}

function promptFileNames(folder: string): string[] {
  try { return readdirSync(join(folder, 'prompts')).filter((name) => PROMPT_FILE.test(name)); } catch { return []; }
}

/** A prompt file's size and time — a regular file only (a link or a folder by that name is not grok's file). */
function stampOf(path: string): { stamp: string; mtimeMs: number } | undefined {
  try {
    const st = lstatSync(path);
    return st.isFile() ? { stamp: `${st.size}:${st.mtimeMs}`, mtimeMs: st.mtimeMs } : undefined;
  } catch {
    return undefined;
  }
}

/** The size of a session's chat_history.jsonl before the spawn — 0 when there is none yet, or it is no regular file. */
function historySize(folder: string): number {
  try {
    const st = lstatSync(join(folder, 'chat_history.jsonl'));
    return st.isFile() ? st.size : 0;
  } catch {
    return 0;
  }
}

/** What one session's folder held before the spawn: each prompt file with its size and time, and the history's size. */
interface OffloadSnapshot { sessionId: string; minted: boolean; files: ReadonlyMap<string, string>; historyBytes: number }

/**
 * The listing taken before the spawn, wherever the folder can be named then — undefined otherwise. A minted id can hold
 * nothing yet; a resume's folder is listed. It speaks for its own session id only.
 *
 * A fork (v0.2.60) is a resume in a new folder. MEASURED 2026-11-29 on grok 1.0.92 (quota 0, and a real fork's files): the
 * fork's chat_history.jsonl starts with the original's whole history, byte for byte (its prompt_index 0 turn included),
 * then "This session was forked" and this run's turn as the NEXT prompt_index; the fork writes its own offloaded prompt as
 * prompts/prompt_1.txt after a one-turn original, and copies none of the original's prompts/. So a resume's listing is the
 * right one, taken for the fork's id: no prompt files yet, and the history read from the original's size — never "turn 0
 * of a minted folder", which read the copied turn as this run's (the pre-merge review's MAJOR). A continue's fork names its
 * original only after the run, so it gets no listing, as a plain continue does.
 */
function offloadSnapshot(
  mintedSessionId: string | undefined, resumeSessionId: string | undefined, index: SessionsIndex, fork = false,
): OffloadSnapshot | undefined {
  if (fork) {
    const original = sessionFolderOf(resumeSessionId, index);
    if (mintedSessionId === undefined || original === undefined) return undefined;
    return { sessionId: mintedSessionId, minted: false, files: new Map(), historyBytes: historySize(original) };
  }
  if (mintedSessionId !== undefined) return { sessionId: mintedSessionId, minted: true, files: new Map(), historyBytes: 0 };
  const folder = sessionFolderOf(resumeSessionId, index);
  if (folder === undefined || resumeSessionId === undefined) return undefined;
  const files = new Map<string, string>();
  for (const name of promptFileNames(folder)) {
    const s = stampOf(join(folder, 'prompts', name));
    if (s) files.set(name, s.stamp);
  }
  return { sessionId: resumeSessionId, minted: false, files, historyBytes: historySize(folder) };
}

/**
 * A regular file, opened as readExactly opens one, handed to `read` with its size and a reader of byte ranges; null
 * when it cannot be read. lstat first: win32 has neither O_NOFOLLOW nor O_NONBLOCK, so the flags alone would follow a
 * link there (Grok, step 5). Only the file itself is checked — a linked GROK_HOME has to keep working.
 */
async function readRegular<T>(
  path: string, read: (size: number, range: (start: number, length: number) => Promise<string>) => Promise<T>,
): Promise<T | null> {
  try {
    if (!(await lstat(path)).isFile()) return null;
    const fh = await open(path, READ_FLAGS);
    try {
      const st = await fh.stat();
      if (!st.isFile()) return null;
      return await read(st.size, async (start, length) => {
        const buf = Buffer.alloc(length);
        let got = 0;
        while (got < length) {
          const { bytesRead } = await fh.read(buf, got, length - got, start + got);
          if (bytesRead === 0) break;
          got += bytesRead;
        }
        return buf.toString('utf8', 0, got);
      });
    } finally {
      await fh.close();
    }
  } catch {
    return null;
  }
}

/**
 * The part of chat_history.jsonl to look at: what was written after `fromByte` (its size before the spawn), up to
 * HISTORY_READ_BYTES of it — or, without that or when the file shrank, its last HISTORY_READ_BYTES. A cut first line is
 * dropped: it is cut JSON.
 */
function readHistory(path: string, fromByte: number | undefined): Promise<string | null> {
  return readRegular(path, async (size, range) => {
    if (fromByte !== undefined && fromByte <= size) {
      const start = Math.max(0, fromByte - 1); // the byte before tells whether `fromByte` starts a line
      const text = await range(start, Math.min(size, fromByte + HISTORY_READ_BYTES) - start);
      return start > 0 ? text.slice(text.indexOf('\n') + 1) : text;
    }
    const length = Math.min(size, HISTORY_READ_BYTES);
    const text = await range(size - length, length);
    return length < size ? text.slice(text.indexOf('\n') + 1) : text;
  });
}

/**
 * Whether a prompt file holds this prompt (as grok keeps it). true: grok's frame around exactly this prompt — followed,
 * when the prompt @-mentions files, by the block grok attaches them in (review round 7). false: a file too short to hold
 * it (empty, or cut off while written), that frame around nothing or around something without this prompt in it, or a
 * frame longer than this prompt's can be. In a file that ends in the attached files' block, the two lines a skill's
 * block opens with make two of these null: for a prompt that may invoke a skill, a frame longer than this prompt's can
 * be that holds them (it may have ended in the block — review rounds 14–15); for any prompt, a frame around exactly
 * this prompt that they follow (the file's frame may go on to them — review round 16). null: unreadable, another layout
 * (a later grok's), a file with the block too long to read, or this prompt with something around it — more inside the
 * frame, or less at the ends than this wrapper trims (review rounds 3–4).
 */
async function holdsPrompt(path: string, prompt: string, minBytes: number, maxBytes: number): Promise<boolean | null> {
  type Seen = { kind: 'short' } | { kind: 'long'; framed: boolean } | { kind: 'text'; text: string; attached: boolean };
  const seen = await readRegular<Seen>(path, async (size, range) => {
    if (size < minBytes) return { kind: 'short' };
    // A file that ends in the block of attached files is read whole, with room for them: its frame ends at the last
    // "\n</user_query>" followed by the block's opening, which a prompt can quote before it (review round 8: read only up
    // to the bound, a quote of that pair in another run's longer prompt was taken for the frame's end).
    if (size >= ATTACHED_END.length && await range(size - ATTACHED_END.length, ATTACHED_END.length) === ATTACHED_END) {
      return size > maxBytes + ATTACHED_ROOM_BYTES ? { kind: 'long', framed: false }
        : { kind: 'text', text: await range(0, size), attached: true };
    }
    if (size > maxBytes) {
      const framed = await range(0, FRAME_START.length) === FRAME_START
        && await range(size - FRAME_END.length, FRAME_END.length) === FRAME_END;
      return { kind: 'long', framed };
    }
    return { kind: 'text', text: await range(0, size), attached: false };
  });
  if (seen === null) return null;
  if (seen.kind === 'short') return false;
  if (seen.kind === 'long') return seen.framed ? false : null;
  let { text } = seen;
  let past = false;
  if (seen.attached) {
    const at = text.lastIndexOf(FRAME_END + ATTACHED_START);
    if (at < 0) return null;
    text = text.slice(0, at + FRAME_END.length);
    // The frame is bounded as a file without the block is: longer than this prompt's can be is another prompt's — but,
    // where this prompt may invoke a skill, not a frame that holds the two lines a skill's block opens with: the block's
    // copies of the prompt and the skill's text are not numbered, so a quote there of the frame's end and the attached
    // files' opening ended the frame inside the block — longer than this prompt's can be, and this run's own file was
    // denied (review round 14). The two lines past the frame do not count: a frame cut before the block is part of the
    // file's real one, so one longer than this prompt's can be is another prompt's (review round 15: such a file was
    // named as perhaps this run's). Under the bound it is compared as any frame is: the two lines may be the prompt's own
    // quote, with no block (review round 15: a prompt that starts with a path was not tied to its file), and a frame that
    // ends in a block holds this prompt at its start, or is another prompt's.
    const skilled = mayInvokeSkill(prompt) && skillSeam(text, FRAME_START.length) >= 0;
    if (Buffer.byteLength(text, 'utf8') > maxBytes) return text.startsWith(FRAME_START) && !skilled ? false : null;
    // The two lines after the frame as cut: the file's frame may go on to them. A block that repeats no prompt (a later
    // layout's) leaves a prompt's own quote of the pair the last one, and another prompt that begins with this one and
    // quotes it was cut to exactly this prompt's frame and tied to this run (review round 16). Any prompt: one that
    // cannot invoke a skill gets no block, so the two lines there are never its own file's.
    past = skillSeam(seen.text, at + FRAME_END.length) >= 0;
  }
  if (text.length < FRAME_START.length + FRAME_END.length || !text.startsWith(FRAME_START) || !text.endsWith(FRAME_END)) {
    return null;
  }
  const inner = leadTrimmed(text.slice(FRAME_START.length, text.length - FRAME_END.length));
  if (inner === prompt) return past ? null : true;
  if (inner === '') return false; // an empty frame holds no prompt, however short this one is (review round 8)
  return inner.includes(prompt) || prompt.includes(inner) ? null : false;
}

/** The text of the content part that holds the query — grok's note follows the query in that same part. */
function queryPart(content: unknown): string | undefined {
  if (typeof content === 'string') return content.includes(QUERY_START) ? content : undefined;
  if (!Array.isArray(content)) return undefined;
  for (const part of content) {
    const text = (part as { text?: unknown } | null)?.text;
    if (typeof text === 'string' && text.includes(QUERY_START)) return text;
  }
  return undefined;
}

/**
 * grok's note in what follows the query: the last of its marks there that starts a line, and where it starts. The query,
 * which can quote either note, is not read (Grok, round 2); an attached file's lines are numbered (MEASURED on 1.0.52),
 * so a mark one quotes never starts a line (review round 10: read after a block's last empty line instead, a note
 * followed by an empty line was missed, and one with an empty line inside it).
 */
function lastNote(text: string): { told: OffloadTold; at: number } {
  const where = (mark: string) => {
    const at = text.lastIndexOf(`\n${mark}`);
    return at >= 0 ? at : text.startsWith(mark) ? 0 : -1;
  };
  const offloaded = where(OFFLOADED_MARK);
  const notSaved = where(NOT_SAVED_MARK);
  if (offloaded < 0 && notSaved < 0) return { told: 'unknown', at: -1 };
  return notSaved > offloaded ? { told: 'not_saved', at: notSaved } : { told: 'file', at: offloaded };
}

/** Whether what follows the query opens with a reminder block, after however many line breaks and spaces. */
function opensWithReminder(rest: string): boolean {
  let i = 0;
  while (i < rest.length && (rest[i] === '\n' || rest[i] === '\r' || rest[i] === ' ' || rest[i] === '\t')) i += 1;
  return rest.startsWith(REMINDER_OPEN, i);
}

/**
 * A user turn grok recorded: its prompt_index, whether its query can be this prompt (isThisPrompt), whether grok kept
 * this prompt and its attached files whole (the query is this prompt, no note follows it, nor a block that lost its
 * end), whether grok cut the turn (its note follows — review round 4: a shorter prompt recorded whole was read as cut;
 * round 8: grok cut the attached files of a prompt it kept whole), what it cut, what grok's note says, and what grok
 * added to the prompt there (attached files, a skill's block — review round 13). A turn whose block lost its end with no
 * known mark after it is neither whole nor cut (review round 9).
 */
interface RecordedTurn {
  index: number; mine: boolean; whole: boolean; cut: boolean; parts: CutParts; told: OffloadTold; added: Added;
}

/**
 * The user turns grok recorded in a session's chat_history.jsonl (readHistory), last first, each matched against
 * `prompt` (as grok keeps it); null when the file cannot be read. A turn's prompt_index only pairs it with a file the
 * folder lists, so no number builds a path (review round 1: 1e400 once named prompt_Infinity.txt).
 */
async function recordedTurns(folder: string, prompt: string, fromByte: number | undefined): Promise<RecordedTurn[] | null> {
  const text = await readHistory(join(folder, 'chat_history.jsonl'), fromByte);
  if (text === null) return null;
  const mentions = MENTION.test(prompt);
  const invokes = prompt.startsWith('/'); // the prompt as grok keeps it: mayInvokeSkill
  const turns: RecordedTurn[] = [];
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (!lines[i].includes('"prompt_index"')) continue;
    let entry: { type?: unknown; prompt_index?: unknown; content?: unknown } | null;
    try { entry = JSON.parse(lines[i]); } catch { continue; }
    const promptIndex = entry?.prompt_index;
    if (entry?.type !== 'user' || typeof promptIndex !== 'number') continue;
    const part = queryPart(entry.content);
    if (part === undefined) continue;
    const start = part.indexOf(QUERY_START) + QUERY_START.length;
    // The query ends at the last closing tag that starts a line: the prompt can quote one, but neither grok's note nor
    // the block of attached files after it holds one — grok numbers each attached line (MEASURED on 1.0.52, review
    // rounds 7–8: a file whose lines are grok's tags left them all inside numbered lines). A skill's block repeats the
    // prompt unnumbered, so for a prompt that may invoke a skill the query ends where that block opens (review round 13).
    const seam = invokes ? skillSeam(part, start) : -1;
    const end = seam >= 0 ? seam : part.lastIndexOf(FRAME_END);
    if (end < start) continue; // no closing tag: nothing is known to follow the query
    let query = part.slice(start, end);
    if (query.startsWith('\n')) query = query.slice(1); // the frame's own line break
    query = leadTrimmed(query);
    // After it: a skill's block where the prompt invoked one, read past its last line that starts with the end tag —
    // grok kept that end when it cut the block's middle, and nothing after it holds such a line (MEASURED on 1.0.52,
    // review round 13); then reminder blocks — the one of attached files, if the prompt mentioned files, on turns grok did
    // not cut as well — then grok's note (lastNote). Where grok cut the attached files, their block has lost its end
    // before the note (MEASURED on 1.0.52, review round 8). When what follows the query opens with either block, only a
    // known mark makes the turn cut — anything else there is a later layout or a reworded note — and a block that lost its
    // end is never whole (review rounds 9–10: the first would otherwise hedge on every mention, the second hide this run's
    // file; round 13: on every skill). When it opens otherwise, any text is grok's note (review round 7: one in words this
    // wrapper does not know).
    let rest = part.slice(end + FRAME_END.length);
    const skill = seam >= 0;
    let skillOpen = false;
    if (skill) {
      const close = rest.lastIndexOf(`\n${SKILL_END}`);
      if (close >= 0) rest = rest.slice(close + 1 + SKILL_END.length);
      else skillOpen = true;
    }
    const { told, at } = lastNote(rest);
    const before = at < 0 ? rest : rest.slice(0, at);
    const reminder = opensWithReminder(rest);
    const filesOpen = reminder && !before.includes(BLOCK_END);
    const cut = told !== 'unknown' || (!skill && !reminder && rest.trim() !== '');
    // What was left out: the prompt's middle where the query is cut; the files' end where grok's file note names
    // attached lines, or — its not-saved note naming none — where their block lost its end before it. Only a turn of a
    // prompt that may mention a file (MENTION matches more than grok attaches) whose attached files' tag comes before the
    // note had files attached: each guard alone let a turn name files never attached (review round 11: an @Override in a
    // long prompt; round 12: a reminder quoting the tag ahead of the note of a prompt with no @).
    const attached = mentions && before.includes(ATTACHED_FILES);
    const files = attached && (told === 'file' ? rest.includes(ATTACHED_LINES, at) : told === 'not_saved' && filesOpen);
    turns.push({
      index: promptIndex,
      mine: isThisPrompt(query, prompt),
      whole: query === prompt && !skillOpen && !filesOpen && !cut,
      cut,
      parts: { prompt: query !== prompt, files },
      told,
      added: { files: attached, skill },
    });
  }
  return turns;
}

/**
 * A59: the file grok cut this run's prompt into and what grok told the model; with no file known to be this run's, the
 * files that could be — or none — attributed to nothing. undefined when there is nothing to say. `shown`: what grok
 * added to the prompt on the tied turn, or on any turn of this prompt read when none is tied — undefined without one.
 */
async function findOffload(
  index: SessionsIndex, sessionIds: Array<string | undefined>, snapshot: OffloadSnapshot | undefined,
  spawnedAtMs: number, prompt: string, mostKeptBytes: number,
): Promise<{ files: string[]; told: OffloadTold; cut?: CutParts; shown?: Added } | undefined> {
  const promptBytes = Buffer.byteLength(prompt, 'utf8');
  // A file holds at most what a grok keeps of the prompt — 1.0.50 keeps a U+FEFF and all after it, which the comparison
  // leaves out (review round 6: 70 KiB of spaces after it), but no blank run before it (round 7) — plus frame and room.
  const maxBytes = mostKeptBytes + PROMPT_FILE_SLACK_BYTES;
  for (const sessionId of new Set(sessionIds.filter((id): id is string => id !== undefined))) {
    const folder = sessionFolderOf(sessionId, index);
    if (folder === undefined) continue;
    const listing = snapshot !== undefined && snapshot.sessionId === sessionId ? snapshot : undefined;
    const minted = listing?.minted === true;
    const checkedAtMs = Date.now();
    const fresh = (name: string, now: { stamp: string; mtimeMs: number }) => (listing
      ? listing.files.get(name) !== now.stamp
      : writtenByTime(now.mtimeMs, spawnedAtMs, checkedAtMs));
    // The latest line of each prompt_index whose query can be this prompt (a rewound session records a number again).
    const lines = new Map<number, RecordedTurn>();
    for (const turn of await recordedTurns(folder, prompt, listing?.historyBytes) ?? []) {
      if (turn.mine && !lines.has(turn.index)) lines.set(turn.index, turn);
    }
    // The files written during the run and those of this prompt's turns, each read for this prompt.
    const held: Array<{ path: string; index: number; fresh: boolean; holds: boolean | null }> = [];
    for (const name of promptFileNames(folder)) {
      const path = join(folder, 'prompts', name);
      const now = stampOf(path);
      if (now === undefined) continue;
      const n = Number(PROMPT_FILE.exec(name)?.[1]);
      const written = fresh(name, now);
      // An older file is read only where no listing says it was there before the spawn, and a line of this prompt names it.
      if (!written && (listing !== undefined || !lines.has(n))) continue;
      held.push({
        path, index: n, fresh: written,
        // At least the frame and one byte, however short the prompt (review round 8: an empty file passed for a short one's).
        holds: await holdsPrompt(path, prompt,
          Math.max(promptBytes - PROMPT_END_SLACK_BYTES, FRAME_START.length + FRAME_END.length + 1), maxBytes),
      });
    }
    // A number has a file only by one read here: written during the run, or — without a listing — named by a line of this
    // prompt. Under a listing a turn recorded during the run whose number holds only an older file left none of its own
    // (review round 5).
    const filed = new Set(held.map((file) => file.index));
    // In the minted folder this run's turn is 0: prompt_0.txt is its file unless it cannot hold this prompt, and with line
    // 0 recorded no other number's file is (review round 5). The content decides there only without line 0 (a later grok
    // that numbers otherwise).
    const zero = minted ? held.find((file) => file.fresh && file.index === 0) : undefined;
    const mine = zero !== undefined && zero.holds !== false ? [zero]
      : minted && lines.has(0) ? []
        : held.filter((file) => file.fresh && file.holds === true);
    const turns = minted && lines.has(0) ? [lines.get(0)!] : [...lines.values()];
    // Another cut turn of this prompt whose number has no file: the same prompt sent at once by another run, and the one
    // file found may be that run's (review round 4). A turn of this prompt kept whole: this run's may be that one — grok
    // cuts a prompt with @-mentions by its files too, which change between runs (review round 9). Without a listing only
    // a later one counts, an earlier one being an earlier run's as likely; under a listing the lines read were appended
    // during the run, so any does (review round 10: two resumes of one prompt at once, the files grown in between).
    const doubted = mine.length === 1
      && turns.some((turn) => turn.index !== mine[0].index
        && ((turn.cut && !filed.has(turn.index)) || (turn.whole && (listing !== undefined || turn.index > mine[0].index))));
    if (mine.length === 1) {
      const line = lines.get(mine[0].index);
      if (line?.whole) return undefined; // grok kept the prompt and its files whole: nothing was cut
      if (!doubted) return { files: [mine[0].path], told: line?.told ?? 'unknown', cut: line?.parts, shown: line?.added };
    }
    // A turn of this prompt kept whole says nothing was cut — unless another was cut: without a listing a later one, by
    // prompt_index as above (review round 9: kept whole on an earlier run, its files cut on this one; round 10: cut on an
    // earlier run, the files made smaller as the advice says, kept whole on this one); under a listing any, since the
    // lines read were appended during the run and either may be this run's (review round 11).
    const lastCut = turns.reduce((most, turn) => (turn.cut && turn.index > most ? turn.index : most), -1);
    if (mine.length === 0
      && turns.some((turn) => turn.whole && (listing === undefined ? turn.index > lastCut : lastCut < 0))) return undefined;
    // No file is this run's. In the minted folder line 0 is this run's own turn: its note that the file was not saved means
    // what grok left out was lost, whatever any prompt_0.txt or another run's file holds (review round 5).
    if (minted && turns[0]?.index === 0 && turns[0].told === 'not_saved') {
      return { files: [], told: 'not_saved', cut: turns[0].parts, shown: turns[0].added };
    }
    const shown = turns.length === 0 ? undefined
      : { files: turns.some((turn) => turn.added.files), skill: turns.some((turn) => turn.added.skill) };
    const files = minted ? mine : held.filter((file) => file.holds === true || (file.fresh && file.holds === null));
    if (files.length > 0) {
      return { files: files.map((file) => file.path).sort((a, b) => fileNumber(a) - fileNumber(b)), told: 'unattributed', shown };
    }
    if (turns.some((turn) => turn.cut)) return { files: [], told: 'unattributed', shown };
  }
  return undefined;
}

const fileNumber = (path: string): number => Number(PROMPT_FILE.exec(basename(path))?.[1] ?? 0);

/** A59: the warning for a run whose request grok cut — appended after every other notice. */
async function noteOffload(
  result: DelegateResult, prompt: string, index: SessionsIndex, sessionIds: Array<string | undefined>,
  snapshot: OffloadSnapshot | undefined, spawnedAtMs: number,
): Promise<DelegateResult> {
  if (!mayBeCut(prompt) || result.status === 'auth_error') return result;
  const promptBytes = Buffer.byteLength(prompt, 'utf8');
  const found = await findOffload(index, sessionIds, snapshot, spawnedAtMs, keptByGrok(prompt),
    Buffer.byteLength(trimmedOfWhiteSpace(prompt), 'utf8'));
  if (found === undefined) return result;
  // The subject names what grok's record shows it added to the prompt: the attached files where grok cut them, a skill's
  // block wherever it shows one (the block holds the prompt twice), and — under the boundary, where the prompt alone was
  // not long — the files it shows; with no record, or one that shows neither under the boundary, what the prompt may have
  // added (review rounds 13–14).
  const under = promptBytes < OFFLOAD_MIN_BYTES;
  const mentions = MENTION.test(prompt);
  const invokes = mayInvokeSkill(prompt);
  const files = found.cut?.files === true || (under && (found.shown ? found.shown.files : mentions));
  const skill = found.shown ? found.shown.skill : under && invokes;
  const added = under && !files && !skill ? { files: mentions, skill: invokes } : { files, skill };
  return { ...result, message: joinMessage(result.message, offloadNote(promptBytes, found.files, found.told, found.cut, added)) };
}

/**
 * Design 2026-12-21 §6.3: where git could not read a folder grok may have worked in, `filesChanged` is [] whatever grok did
 * (measured on the v0.2.63 bundle — notes.md written outside a repository, filesChanged []). Say where grok's own record
 * puts its writes, and how far that record reaches. Only when the record was read: unread, `filesWritten` is absent, which
 * docs/04 defines as "could not read" — a sentence then would point at nothing (and fired on every unread run outside git).
 */
function gitUnreadNote(record: SessionRecord): string {
  const why = '(저장소가 아니거나, 커밋이 없거나, git이 실패했을 수 있습니다)';
  const reach = '셸 명령·MCP 도구·하위 에이전트가 쓴 파일은 그 기록에 잡히지 않습니다';
  return record.writes.length > 0
    ? `이 폴더는 git으로 읽지 못해${why} filesChanged가 비어 있을 수 있습니다 — grok 자신의 기록에 따른 이 실행의 쓰기는 `
      + `filesWritten에 있습니다(${reach}).`
    : `이 폴더는 git으로 읽지 못해${why} filesChanged로는 확인되지 않습니다 — grok 자신의 기록에는 grok의 쓰기·편집 도구 `
      + `호출이 없었습니다(${reach}).`;
}

/**
 * Design 2026-12-21 §6.4: a request this long gets one line of what was measured about pasting — never a refusal. MEASURED
 * (real verify runs, grok 1.0.116): one claim with its file pasted in (42,238 characters) took 374 s against 81–170 s for
 * grok reading the file itself, and reported a verdict.md it never wrote; four files pasted (118,266) took 521 s and 2.1×
 * the tokens of grok reading them. The longest of 650 recorded delegations was about 10,000 characters.
 */
export const LARGE_REQUEST_CHARS = 20_000;
export function largeRequestNote(chars: number): string {
  return `요청이 ${chars.toLocaleString('en-US')}자입니다 — 실측(2026-12-21)에서 파일 본문을 요청에 붙인 호출은 grok이 경로를 받아 `
    + '직접 읽은 호출보다 느리고 토큰이 더 들었으며, 한 번은 쓰지 않은 파일을 썼다고 보고했습니다. 다음에는 본문 대신 경로를 주세요.';
}

/**
 * Design 2026-12-21 §6.5: what an allow_media run says about its images, given `mediaFiles` (undefined when grok's record
 * could not be read). MEASURED (one real image, grok 1.0.116, subscription, no API key in the env): grok saved it in the
 * session folder as `images/probe.jpg`, and `filesChanged` was empty — the file is not in the working folder. How much of the
 * weekly usage it took cannot be seen on this machine; xAI's FAQ puts images on the same usage as coding. A run that made
 * none says only that.
 */
export function mediaNote(mode: AuthMode, media: Array<{ path: string }> | undefined): string {
  if (media !== undefined && media.length === 0) return 'allow_media였지만 이 실행은 이미지를 만들지 않았습니다(grok의 세션 기록).';
  const where = media === undefined
    ? '이 실행의 기록을 읽지 못해 mediaFiles가 없습니다 — grok이 만든 이미지는 작업 폴더가 아니라 grok 세션 폴더의 images/에 '
      + '저장됩니다. 남기려면 작업 폴더로 복사하세요'
    : `만든 이미지 ${media.length}개는 작업 폴더가 아니라 grok 세션 폴더에 있습니다(mediaFiles) — 남기려면 작업 폴더로 복사하세요`;
  const usage = mode === 'api'
    ? 'api 모드에서는 이미지 생성도 그 API 키로 종량 과금됩니다(billing: metered_api)'
    : '이미지 생성은 코딩과 같은 xAI 구독의 주간 사용량을 씁니다(xAI FAQ — 얼마나 차감됐는지는 여기서 잴 수 없습니다)';
  return `${where}. ${usage}. 쓰기 전에 이미지를 직접 열어 확인하세요(Claude Code의 Read 도구는 이미지 파일을 보여 줍니다). `
    + '실존 인물을 그 사람의 동의 없이 닮게 만들지 마세요.';
}

/**
 * Design 2026-12-21 §6.5: which credential grok's image tools use was not measured — a synthetic session's image_gen failed
 * with "No API key is set for <base>", which looks like a lookup by address. So beside billingCaveat an allow_media run says
 * its images may be billed to that key. Advice only, as the caveat is: nothing is blocked (billingCaveat design 2026-09-24).
 */
export const MEDIA_CAVEAT_NOTE = '이 응답의 billingCaveat대로 grok 설정이 어떤 모델에 자체 키를 주거나 그 설정을 확인하지 못했다면, '
  + '이미지 요청이 그 키로 청구될 수 있습니다 — 이미지 도구가 어느 자격증명을 쓰는지는 재지 않았습니다.';

/**
 * Spelled like files, and never a file a self-check wrote: product names, and code a checklist quotes (`console.log` — a
 * `.log` file's spelling). Compared lower-cased.
 */
const NOT_FILE_NAMES: ReadonlySet<string> = new Set([
  'node.js', 'next.js', 'vue.js', 'nuxt.js', 'express.js', 'three.js', 'd3.js', 'chart.js', 'socket.io', 'asp.net',
  'console.log', 'res.json', 'req.json', 'response.json', 'request.json',
]);
/**
 * The extensions a claimed file may have — a warning names only what reads as a file. A dotted code name (`path.join`,
 * `expect.toEqual`, `JSON.parse`) has none of them, so "wrote tests using expect.toEqual" names nothing; a file with an
 * extension not listed is missed, which leaves the message as it was before this check.
 */
const FILE_EXTENSIONS: ReadonlySet<string> = new Set([
  'md', 'markdown', 'mdx', 'txt', 'rst', 'adoc', 'tex', 'json', 'jsonl', 'json5', 'yaml', 'yml', 'toml', 'ini', 'cfg',
  'conf', 'csv', 'tsv', 'xml', 'html', 'htm', 'css', 'scss', 'sass', 'less', 'js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts',
  'tsx', 'vue', 'svelte', 'py', 'pyi', 'ipynb', 'rb', 'go', 'rs', 'java', 'kt', 'kts', 'scala', 'swift', 'c', 'h', 'cc',
  'cpp', 'cxx', 'hpp', 'hh', 'cs', 'fs', 'php', 'pl', 'lua', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'graphql',
  'gql', 'proto', 'dart', 'ex', 'exs', 'erl', 'hs', 'ml', 'r', 'jl', 'clj', 'tf', 'hcl', 'lock', 'log', 'patch', 'diff',
  'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'gradle', 'mk', 'cmake', 'nix', 'zig', 'sol',
]);
/**
 * A93: a claim is a sentence that OPENS with the write and goes on to the file — "Wrote verdict.md", "Created the report in
 * out/a.md". Any file name beside any write word used to count, so a pass that cited `x.test.ts:338` near "write and exit 0"
 * was told grok had not written that file, and "Re-read verdict.md after writing" was a claim too. In the 126 passes this
 * repository's own verify runs had returned (2026-12-23) every true claim had this shape, bar two that named the file first
 * ("Only verdict.md was created"). Those are missed on purpose: a miss leaves the message as it was, a false warning tells
 * the caller to doubt good work (v0.2.64).
 */
const CLAIM_OPENS = /^(?:write|wrote|create|created|save|saved)\s+(?:(?:the|a|an|its|new|full|final|file|files|report|results?|verdict|summary|notes|output|to|in|into|as|at)\s+){0,6}/i;
/** A line break, or a mark before a space — so `verdict.md` stays whole. */
const SENTENCE_END = /[.;!?](?=\s)|\n/;
/** More files count only when the list runs to the end of the sentence: "Created a.ts, b.ts:12 shows it" wrote one. */
const NEXT_IN_LIST = /^[`'"*)]*(?:,\s*(?:and\s+)?|\s+and\s+)/i;
const LIST_ENDS = /^[`'"*)]*[.;!?]?\s*$/;
/**
 * A name with an extension (a letter, then up to seven more), optionally inside a path; the extension is checked after. A
 * drive (`C:` before a separator) and a home `~` stay part of the name — cut there, `C:\…\verdict.md` was claimed as the
 * rooted `\…\verdict.md` (PR review, Cursor Bugbot).
 */
const NAMED_FILE = /^[`'"*(]*((?:[A-Za-z]:(?=[\\/]))?[\w.\\/~-]*\w\.([A-Za-z][A-Za-z0-9]{0,7})\b)/;
/** What follows the name in the same word: `:338` cites a line of the file, and `://` makes the word an address. */
const NOT_THE_FILE = /^(?::\d|[^\s,]*:\/\/)/;

/** The files a verify run's self-check says it wrote (A93). */
export function claimedWrites(report: VerifyReport): string[] {
  const names = new Set<string>();
  for (const c of report.checklist) {
    if (c.result !== 'pass') continue;
    for (const sentence of [c.item, c.note].flatMap((text) => text.split(SENTENCE_END))) {
      const said = sentence.trimStart();
      const opens = CLAIM_OPENS.exec(said);
      if (!opens) continue;
      const listed: string[] = [];
      let rest = said.slice(opens[0].length);
      for (let m = NAMED_FILE.exec(rest); m; m = NAMED_FILE.exec(rest)) {
        rest = rest.slice(m[0].length);
        const file = FILE_EXTENSIONS.has(m[2].toLowerCase()) && !NOT_FILE_NAMES.has(m[1].toLowerCase())
          && !NOT_THE_FILE.test(rest) && !m[1].includes('://');
        listed.push(file ? m[1] : '');
        const next = NEXT_IN_LIST.exec(rest);
        if (!next) break;
        rest = rest.slice(next[0].length);
      }
      for (const name of LIST_ENDS.test(rest) ? listed : listed.slice(0, 1)) if (name) names.add(name);
    }
  }
  return [...names];
}

/**
 * Whether a claimed name is one grok's record says it wrote (the path ends in it, at a segment boundary) or is on disk in a
 * folder it worked in. A leading home segment (`~`, `~alice` — a home folder, whatever it is called), `./` or separator is
 * dropped before the record comparison: a rooted name no written path ends in after a `/` would warn about a write the
 * record shows. That makes the comparison looser — a missed warning leaves the message as it was before this check, a
 * false one tells the caller to doubt a write grok made.
 */
function shownWritten(name: string, written: readonly string[], dirs: readonly string[], platform: NodeJS.Platform): boolean {
  const norm = (p: string) => { const s = p.split('\\').join('/'); return platform === 'win32' ? s.toLowerCase() : s; };
  const n = norm(name).replace(/^~[^/]*(?=\/)/, '').replace(/^(?:\.?\/)+/, '');
  if (written.some((w) => { const x = norm(w); return x === n || x.endsWith(`/${n}`); })) return true;
  try {
    return isAbsolute(name) ? existsSync(name) : dirs.some((d) => existsSync(join(d, name)));
  } catch {
    return true; // a name the file system refuses is no evidence either way
  }
}

/**
 * Design 2026-12-21 §6.2–6.3 on the result: where git could not read, the pointer to `filesWritten`; on a completed verify
 * whose record was read, a warning for a `pass` that claims a file neither the record nor the disk shows — measured once
 * (variant C, a real verify with the file pasted in): no write call, no file, and the self-check said it wrote and re-read
 * it. `status` stays `completed`: grok finished, and the message is enough for the caller to notice.
 */
function noteSessionRecord(
  result: DelegateResult, record: SessionRecord | undefined,
  o: { gitUnread: boolean; dirs: string[]; platform: NodeJS.Platform },
): DelegateResult {
  if (result.status === 'auth_error') return result;
  let out = result;
  // A timeout's own sentence already says where grok's work is, or that it could not be read.
  if (o.gitUnread && record !== undefined && result.status !== 'timeout') {
    out = { ...out, message: joinMessage(out.message, gitUnreadNote(record)) };
  }
  if (record !== undefined && result.status === 'completed' && result.verification !== undefined) {
    const missing = claimedWrites(result.verification).filter((name) => !shownWritten(name, record.writes, o.dirs, o.platform));
    if (missing.length > 0) {
      const names = missing.slice(0, NAMED_FILES_MAX).map((name) => `\`${name}\``).join(', ');
      out = {
        ...out,
        message: joinMessage(out.message, `⚠️ grok의 자기점검은 파일을 썼다고(pass) 했지만, grok의 세션 기록에 그 쓰기 호출이 없고 `
          + `작업 폴더에도 그 파일이 없습니다: ${names}. 그 항목은 확인되지 않았습니다 — 결과를 쓰기 전에 직접 확인하세요.`),
      };
    }
  }
  return out;
}

/**
 * Whether a plan run wrote. undefined (not false) when the cwd is not a git repo: nothing was verified,
 * and saying "nothing changed" there would be the same silent lie this field exists to end. A42: a plan
 * that COMMITTED wrote files too — its edits left the porcelain listing and `git diff HEAD` exactly as they
 * were, so the fingerprint alone called it clean.
 */
function planWrote(
  committed: boolean | undefined, filesChanged: string[], prints: Array<[string | null, string | null]>,
): boolean | undefined {
  if (committed === true || filesChanged.length > 0) return true;
  return changedIn(prints);
}

/**
 * A before/after reading taken in every folder grok may have worked in: `true` if any readable one changed, otherwise
 * `undefined` if any could not be read, and `false` only when every one was read and none changed.
 *
 * A49: HEAD (and the plan fingerprint) used to be read in the REQUESTED folder only. A `resume` runs where the session
 * lives (grok's --resume overrides --cwd — A3), so a commit made there left the requested HEAD alone and the result said
 * `committed: false`, "verified", about a folder grok never worked in. `filesChanged` already read both (A3).
 */
/** HEAD, and on a plan run the dirty-tree fingerprint, of each folder in order — one call per reading, in sequence. */
async function readFolders(
  folders: string[], plan: boolean,
  gitHead: (cwd: string) => Promise<string | null>,
  gitDirtyFingerprint: (cwd: string) => Promise<string | null>,
): Promise<Array<{ head: string | null; print: string | null }>> {
  const states: Array<{ head: string | null; print: string | null }> = [];
  for (const dir of folders) states.push({ head: await gitHead(dir), print: plan ? await gitDirtyFingerprint(dir) : null });
  return states;
}

function changedIn(pairs: Array<[string | null, string | null]>): boolean | undefined {
  let unread = false;
  for (const [before, after] of pairs) {
    if (before === null || after === null) unread = true;
    else if (before !== after) return true;
  }
  return unread ? undefined : false;
}

/** A106: for the history and for a client that still reads it — a cancelled call gets no answer. */
export const CANCELLED_RUN_MESSAGE = '호출이 취소되어 grok을 멈췄습니다. 그때까지 grok이 쓴 것은 폴더에 그대로 있습니다.';

export async function runDelegate(
  mode: AuthMode,
  input: DelegateInput,
  deps: DelegateDeps = {},
): Promise<DelegateResult> {
  const flight = new Flight();
  try {
    return await runInFlight(mode, input, deps, flight);
  } finally {
    flight.end();
  }
}

async function runInFlight(
  mode: AuthMode, input: DelegateInput, deps: DelegateDeps, flight: Flight,
): Promise<DelegateResult> {
  const spawnFn = deps.spawn ?? defaultSpawn;
  const gitChangedFiles = deps.gitChangedFiles ?? defaultGitChangedFiles;
  const gitDirtyFingerprint = deps.gitDirtyFingerprint ?? defaultGitDirtyFingerprint;
  const gitHead = deps.gitHead ?? defaultGitHead;
  const dirExists = deps.dirExists ?? defaultDirExists;
  const billing = billingFor(mode);

  // Validate cwd before spawning: a relative path would resolve against the MCP
  // server's own cwd (not the user's project), and a missing dir yields an opaque
  // spawn error. Fail early with an actionable, mode/billing-tagged message.
  if (!isAbsolute(input.cwd)) {
    return { status: 'grok_error', mode, billing, notStarted: true, message: 'cwd는 절대 경로여야 합니다.' };
  }
  // Residual plan 2b: a Windows path whose name Windows renames is a different folder for grok — see the function.
  const renamed = win32RenamedCwdMessage(input.cwd, deps.platform ?? process.platform, dirExists);
  if (renamed !== undefined) {
    return { status: 'grok_error', mode, billing, notStarted: true, message: renamed };
  }
  if (!dirExists(input.cwd)) {
    return { status: 'grok_error', mode, billing, notStarted: true, message: 'cwd 디렉토리가 존재하지 않거나 디렉토리가 아닙니다.' };
  }

  const timeoutMs = input.timeoutMs ?? defaultTimeoutMs(input);
  const createWorktree = deps.createWorktree ?? ((c: string) => createDelegationWorktree(c));

  // Validate opt-in CLI strengths before any worktree/spawn side effects.
  const options = validateDelegateOptions(input);
  if (!options.ok) {
    return { status: 'grok_error', mode, billing, notStarted: true, message: options.message };
  }

  // Opt-in isolation: run grok in a fresh wrapper-created worktree (grok's own
  // --worktree is a headless no-op). grok edits effectiveCwd, and filesChanged is
  // derived there, so in worktree mode every change is grok's (precise attribution).
  // A creation failure fails the delegation — we never silently edit cwd instead.
  let effectiveCwd = input.cwd;
  let worktreePath: string | undefined;
  if (input.worktree && !deps.signal?.aborted) {
    try {
      const made = await createWorktree(input.cwd);
      worktreePath = made.path;
      effectiveCwd = made.workIn; // A109: the caller's subfolder, not always the worktree's root
    } catch (e) {
      // Carry the real cause: a bulk-timeout SIGTERM on a large checkout is not the same
      // problem as "this is not a git repo", and guessing sends the user the wrong way.
      const cause = e instanceof Error ? e.message : String(e);
      return {
        status: 'grok_error', mode, billing, notStarted: true,
        message: `worktree 생성에 실패했습니다 (${cause}) — cwd가 커밋이 있는 git 저장소인지 확인하세요.`,
      };
    }
  }

  // Snapshot dirty paths before spawn so filesChanged can exclude pre-existing dirt
  // (after \ before). Plan runs snapshot the tree too. A plan is meant not to edit, so the point is not to
  // report edits but to CATCH them. grok 1.0.13 wrote under --permission-mode plan and 1.0.30 refused
  // (re-measured 2026-09-22), and the user's own allow rules approved writes under plan on 1.0.41/1.0.44
  // (contract §6) until A50 made every plan carry PLAN_DENY_ARGS. The check does not move with any of
  // that — the CLI updates itself, so this must not depend on which behaviour today's grok has.
  // Read at the worktree's own folder: git answers for the whole repository either way, and that is the folder results name.
  const measuredCwd = worktreePath ?? effectiveCwd;
  flight.enter(measuredCwd); // A108: before the first reading
  const beforeFiles = await gitChangedFiles(measuredCwd);

  // Built only now: grok runs in effectiveCwd, and a relative GROK_HOME resolves there (A35).
  const sessionsIndex = deps.sessionsIndex ?? defaultSessionsIndex(deps.env ?? process.env, effectiveCwd);

  // A3: `--resume` overrides `--cwd`, so a resumed session writes into ITS directory, not ours.
  // Resolve that before the spawn — only then can the delta there be attributed to this run.
  // `--continue` names no session up front, so it is handled after the spawn, with a warning but
  // no file claim: an after-only listing would blame this run for whatever was already dirty.
  const resumeOwner = input.resumeSessionId
    ? resolveSessionCwd(input.resumeSessionId, sessionsIndex)
    : undefined;
  const resumedElsewhere = resumeOwner && !sameDirectory(resumeOwner, effectiveCwd) ? resumeOwner : undefined;
  if (resumedElsewhere) flight.enter(resumedElsewhere);
  const beforeResumed = resumedElsewhere ? await gitChangedFiles(resumedElsewhere) : undefined;
  // A32: HEAD on every run, not just plan — a commit hides its own edits from `filesChanged`, so the delegations that
  // most need the check are ordinary ones. A49: in every folder grok may work in — a resume's own folder is where its
  // commit or write lands. Plan runs also fingerprint the dirty tree (A42).
  const workFolders = resumedElsewhere ? [measuredCwd, resumedElsewhere] : [measuredCwd];
  const before = await readFolders(workFolders, input.plan === true, gitHead, gitDirtyFingerprint);

  const env = buildGrokEnv(mode, deps.env ?? process.env);
  // A32: the no-commit constraint rides on every run. VERIFY_PROMPT_SUFFIX already ends with
  // "Do not commit", so adding both would repeat the instruction — `check` runs get that one.
  const prompt = input.check
    ? `${input.prompt}${VERIFY_PROMPT_SUFFIX}`
    : `${input.prompt}${NO_COMMIT_PROMPT_SUFFIX}`;
  /*
   * B1: name the session BEFORE the run, so a run that never prints an envelope still leaves a
   * handle. MEASURED 2026-09-22 on 1.0.30: a caller-minted v4 UUID is accepted and echoed back,
   * and a run SIGKILLed at 25s still left a full session under it (chat_history.jsonl 54KB,
   * listed by `grok sessions list`). Without this, the only runs with no handle were the ones
   * that cost the most — 82 of the owner's 845 recorded delegations timed out, none resumable.
   *
   * Not minted for a plain resume/continue: `grok --help` says `-s` is legal with those only alongside
   * `--fork-session` — MEASURED 2026-11-29 on 1.0.13, 1.0.30 and 1.0.92: a resume with `--session-id` and no fork exits 1
   * ("--session-id can only be used with --continue or --resume if --fork-session is also specified."). A fork is minted:
   * the same measurement saw grok take the minted id as the fork's and make that session folder, so a fork that never
   * prints an envelope keeps a handle too (A53 still offers it only once that folder exists).
   */
  const mintedSessionId = ((input.resumeSessionId === undefined && !input.continueSession) || input.forkSession === true)
    ? randomUUID()
    : undefined;

  // A106: withdrawn while the folder was being prepared. Nothing below waits before the spawn, so this is the last moment to ask.
  if (deps.signal?.aborted) {
    return { status: 'cancelled', mode, billing, notStarted: true, message: 'grok을 시작하기 전에 호출이 취소됐습니다.', worktreePath };
  }

  const promptArgs = promptArgv(prompt);
  if (!promptArgs.ok) {
    return { status: 'grok_error', mode, billing, notStarted: true, message: promptArgs.message, worktreePath };
  }

  // A59: a prompt grok may cut. The prompt files its session folder already holds, wherever that folder can be named now —
  // none under a freshly minted id, the listing of a resume the index finds — so a file an earlier turn left is never
  // taken for this run's. A continue's session is named only after the run.
  const offloadsBefore = mayBeCut(prompt)
    ? offloadSnapshot(mintedSessionId, input.resumeSessionId, sessionsIndex, input.forkSession === true)
    : undefined;

  const args = [
    '--no-auto-update',
    ...(input.plan ? ['--permission-mode', 'plan', ...PLAN_DENY_ARGS] : ['--always-approve']),
    ...disallowedToolsArgs(input),
    '--cwd', effectiveCwd,
    ...promptArgs.args, '--output-format', 'json',
    // Bundle 6: every verify run asks for its checklist in VERIFY_OUTPUT_SCHEMA (one argument — spawn passes it without a shell).
    ...(input.check ? ['--json-schema', JSON.stringify(VERIFY_OUTPUT_SCHEMA)] : []),
    ...(mintedSessionId ? ['--session-id', mintedSessionId] : []),
    ...(input.sandbox ? ['--sandbox', input.sandbox] : []),
    ...options.extraArgs,
  ];

  // Design 2026-12-21 §6.1: where this run's part of its session record will start — the sizes are read now, before grok
  // appends.
  if (input.resumeSessionId !== undefined) flight.resumes(input.resumeSessionId, input.forkSession === true);
  else if (input.continueSession && input.forkSession !== true) flight.continues();
  const recordStart = recordStartFor(mintedSessionId, input, sessionsIndex);

  const spawnedAt = Date.now();
  flight.ran(true);
  const r = await spawnThenRemove(spawnFn, args, effectiveCwd, env, timeoutMs, promptArgs.dir, deps.signal);

  if (r.spawnError) {
    flight.ran(false);
    return {
      status: 'grok_error', mode, billing, notStarted: true,
      message: startFailureMessage(effectiveCwd, r.stderr),
      rawStderrTail: r.stderr.slice(-RAW_STDERR_TAIL_CHARS) || undefined,
      worktreePath,
    };
  }

  // Surfacing changed files on abort paths is required by the safety model: grok can
  // leave partial edits even when it does not finish. Delta = after \ before so
  // pre-dirty unrelated files are not attributed to Grok (pre-dirty files Grok also
  // edits may under-report — use worktree:true for full attribution on dirty trees).
  const requestedDelta = diffChangedFiles(beforeFiles, await gitChangedFiles(measuredCwd));
  // Union of both directories: the caller asked about a run, not about a path, and with a
  // relocated resume the requested cwd is precisely the one with nothing in it.
  const deltas = beforeResumed
    ? [requestedDelta, diffChangedFiles(beforeResumed, await gitChangedFiles(resumedElsewhere!))]
    : [requestedDelta];
  const filesChanged = deltas.flat();
  // A32: undefined (not false) when either read failed — outside a git repo nothing was verified,
  // and "did not commit" would be the same silent lie `planWroteFiles` exists to end. A49: in every folder grok may
  // have worked in (changedIn).
  const after = await readFolders(workFolders, input.plan === true, gitHead, gitDirtyFingerprint);
  flight.treeRead();

  // A53 (docs/10; re-measured 2026-11-03 on grok 1.0.70, win32 and Linux, quota 0): grok makes the session folder for the
  // minted id only once it starts — a config it could not load, an expired session whose refresh failed, a cap before it
  // began and a sandbox it refused left none, and the id the wrapper still handed back sent /grok:resume to a session that
  // was never there. A capped run that had started kept its folder (B1, 1.0.30 and 1.0.70), and so did one whose model id
  // grok rejected (1.0.70 — that session resumed). So the folder decides, looked for in every encoded directory with no
  // decoding (`findSessionDir` — A69's long names included), after the run (grok makes it during the run), once.
  let mintedFound: { dir: string | undefined } | undefined;
  const mintedDir = (): string | undefined => (mintedFound ??= { dir: findSessionDir(mintedSessionId, sessionsIndex) }).dir;
  const mintedSession = (): string | undefined => (mintedDir() !== undefined ? mintedSessionId : undefined);
  // Design 2026-12-21 §6.1–6.3: what grok's own record says this run did. Not after a sign-in grok began (A68 — no session,
  // no model request).
  const record = r.signInStarted ? undefined : await readRunRecord(recordStart, mintedSessionId, sessionsIndex, mintedDir);
  // A108: after the record, too — a resume that began before this can be in it.
  flight.end();
  const shared = workFolders.map((dir) => flight.sharedIn(dir));
  const sandbox = sandboxSourcesFor(input, env, effectiveCwd);
  // A108: what moved in a repository another run shared is this run's only where grok's record of this run says so.
  const readings = workFolders.map((dir, i): FolderReading => ({
    dir, before: before[i], after: after[i], delta: deltas[i], shared: shared[i],
    own: shared[i] ? ownPaths(deltas[i], dir, flight.sharesSession ? [] : resolveWrites(resumedElsewhere ?? effectiveCwd, record?.writes), deps.platform ?? process.platform) : deltas[i],
  }));
  const committed = changedIn(readings.map(claimedHead));
  const planWroteFiles = input.plan ? planWrote(committed, readings.flatMap((f) => f.own), readings.map(claimedPrint)) : undefined;
  const moved = movedHeads(readings.filter((f) => !f.shared));
  const otherRun = otherRunNote(readings, input.plan === true, committed, planWroteFiles);
  const measured = noteMeasurements(classifySpawnResult(r, input, {
    mode, billing, timeoutMs, filesChanged, worktreePath, planWroteFiles, committed, moved, mintedSession, sandbox, record,
    otherRun: otherRun !== undefined,
  }), { committed, planWroteFiles, moved, worktreePath, plan: input.plan === true });
  const mixedRecord = flight.sharesSession && record !== undefined && record.writes.length > 0
    ? '⚠️ 같은 세션을 이어 갔거나 이어 갔을 수 있는 다른 실행이 함께 돌았습니다 — filesWritten에 그 실행의 쓰기가 섞였을 수 있습니다.'
    : undefined;
  const classified = [otherRun, mixedRecord].reduce<DelegateResult>(
    (res, note) => (note === undefined ? res : { ...res, message: joinMessage(res.message, note) }), measured);
  // §6.3: the files grok wrote, by its own record, on every ending but an auth_error — beside filesChanged, never merged:
  // the two come from different sources and miss different files.
  // §6.5: an allow_media run's images, from the same record and on the same endings.
  const result = record && classified.status !== 'auth_error'
    ? { ...classified, filesWritten: record.writes, ...(input.allowMedia === true ? { mediaFiles: record.media } : {}) }
    : classified;
  // A68: grok worked nowhere and sent no model request (1.0.52's record in contract §1 ③; 1.0.70's log, 2026-10-27) — so no
  // "it worked in that folder" note for a resume, and no note about what a model request left out. The minted id is on
  // only when grok did create that session (A53, above).
  if (r.signInStarted) return result;
  // A55: a resume grok refused before it began worked in no folder, so it gets no "it worked in that folder" note — the
  // moved session's folder stays named only by a run that may have started (a cap included, said as "may have").
  const started = result.status === 'completed' || !refusedBeforeStart(r);
  const annotated = noteSessionRecord(annotateResumedCwd(result, input, effectiveCwd,
    { resumeOwner, resumedElsewhere, started, timedOut: r.timedOut === true }, sessionsIndex), record,
  // HEAD as read, not `committed` as claimed: undefined where a folder's could not be read (no repository, no commit, git failed).
  { gitUnread: changedIn(readings.map((f) => [f.before.head, f.after.head])) === undefined,
    dirs: [...new Set([effectiveCwd, ...workFolders])], platform: deps.platform ?? process.platform });
  // A fork leaves the original session's folder untouched (measured — contract §19), so that folder is not searched for
  // this run's prompt file: its turns and files are an earlier run's, and the fork's folder holds this run's.
  const offloaded = await noteOffload(annotated, prompt, sessionsIndex,
    [mintedSessionId, annotated.sessionId, input.forkSession === true ? undefined : input.resumeSessionId],
    offloadsBefore, spawnedAt);
  // §6.5: what this run's images are and where they are — still about this run, so before the advice for the next request.
  const pictured = input.allowMedia === true && offloaded.status !== 'auth_error'
    ? { ...offloaded, message: joinMessage(offloaded.message, mediaNote(mode, offloaded.mediaFiles)) }
    : offloaded;
  // Last, after what happened to this run: advice for the next request, counted on the caller's own prompt.
  return pictured.status !== 'auth_error' && input.prompt.length > LARGE_REQUEST_CHARS
    ? { ...pictured, message: joinMessage(pictured.message, largeRequestNote(input.prompt.length)) }
    : pictured;
}

/** The folders whose HEAD was read before and after and changed — what a commit notice names. */
function movedHeads(readings: FolderReading[]): MovedHead[] {
  return readings.flatMap(({ dir, before, after }) => (
    before.head !== null && after.head !== null && before.head !== after.head ? [{ dir, before: before.head }] : []));
}

/** What git said about one folder grok may have worked in, before and after the run. */
interface FolderReading {
  dir: string;
  before: { head: string | null; print: string | null };
  after: { head: string | null; print: string | null };
  /** Newly dirty paths, and those of them that are this run's: all of them, unless another run shared the repository. */
  delta: string[];
  own: string[];
  shared: boolean;
}

/** `writes` as grok recorded them, a relative one from the folder grok ran in. */
const resolveWrites = (cwd: string, writes: readonly string[] | undefined): string[] => (writes ?? []).map((w) => resolve(cwd, w));

/*
 * A108: a HEAD or a tree that moved while another run shared the repository moved for one of the two, and git cannot say
 * which. It reads as "could not be checked" (changedIn's null), never as this run's and never as "did not happen".
 */
const UNCLAIMED: [null, null] = [null, null];
const claimedHead = ({ shared, before, after }: FolderReading): [string | null, string | null] => (
  shared && before.head !== after.head ? UNCLAIMED : [before.head, after.head]);
const claimedPrint = ({ shared, before, after, delta }: FolderReading): [string | null, string | null] => (
  shared && (before.print !== after.print || delta.length > 0) ? UNCLAIMED : [before.print, after.print]);

/** The sentence for what a shared repository leaves open; undefined when nothing does. */
function otherRunNote(
  readings: FolderReading[], plan: boolean, committed: boolean | undefined, planWroteFiles: boolean | undefined,
): string | undefined {
  const notes = readings.filter((f) => f.shared).flatMap((f) => {
    const foreign = f.delta.filter((p) => !f.own.includes(p));
    const [head] = movedHeads([f]);
    const treeOnly = plan && f.own.length === 0 && foreign.length === 0 && f.before.print !== f.after.print;
    if (foreign.length === 0 && head === undefined && !treeOnly) return [];
    const names = foreign.slice(0, NAMED_FILES_MAX).map((p) => `\`${p}\``).join(', ');
    const more = foreign.length > NAMED_FILES_MAX ? ` 외 ${foreign.length - NAMED_FILES_MAX}개` : '';
    const dir = shellDir(f.dir);
    return [[
      `⚠️ ${OTHER_RUN_NOTE}(${f.dir}).`,
      foreign.length > 0 ? `filesChanged의 ${names}${more}은(는) 이 실행의 쓰기로 확인되지 않아 그 실행이 쓴 것일 수 있습니다(셸 명령·MCP 도구·하위 에이전트가 쓴 파일은 grok의 기록에 없어 확인할 수 없습니다).` : '',
      head ? `HEAD가 ${head.before.slice(0, 12)}에서 움직였지만 어느 실행의 커밋인지 알 수 없${committed === undefined ? '어 committed를 싣지 않았습니다' : '습니다'} — `
        + `${dir ? `\`git -C ${dir} log --stat ${head.before}..HEAD\`` : `그 폴더 안에서 \`git log --stat ${head.before}..HEAD\``}로 확인하세요.` : '',
      plan && planWroteFiles === undefined ? 'plan이 썼는지는 가릴 수 없어 planWroteFiles를 싣지 않았습니다.' : '',
      '실행마다 따로 보려면 `worktree: true`로 위임하세요.',
    ].filter(Boolean).join(' ')];
  });
  return notes.length > 0 ? notes.join(' ') : undefined;
}

/**
 * A3: state the relocation instead of leaving the caller to infer it from an empty list.
 *
 * For `--resume` the directory is already known (resolved before the spawn). For `--continue` the
 * session id only comes back in grok's output, so it is resolved here — and reported WITHOUT a
 * file claim, because there is no before-snapshot of that directory to subtract.
 */
function annotateResumedCwd(
  result: DelegateResult,
  input: DelegateInput,
  requestedCwd: string,
  where: { resumeOwner: string | undefined; resumedElsewhere: string | undefined; started: boolean; timedOut: boolean },
  sessionsIndex: SessionsIndex,
): DelegateResult {
  const continued = input.continueSession ? resolveSessionCwd(result.sessionId, sessionsIndex) : undefined;
  const owner = where.resumedElsewhere ?? (continued && !sameDirectory(continued, requestedCwd) ? continued : undefined);
  let out = located(input, where.resumeOwner, continued, requestedCwd) ? result : unverified(result);
  // A55: no note, and no resumedCwd, for a run grok refused before it began — it worked nowhere. A capped run keeps both,
  // but as "may have": the cap can fall before grok began (measured with timeout_ms: 1 — its session files untouched).
  if (owner && where.started) {
    const why = '(grok의 --resume이 --cwd를 덮어씁니다)';
    const did = where.timedOut
      ? `그 디렉터리에서 작업했을 수 있습니다 ${why} — 시간 초과로 멈춰, 시작했는지는 알 수 없습니다`
      : `그 디렉터리에서 작업했습니다 ${why}`;
    const note = `resume한 세션은 ${owner}에 속해 있어 grok이 요청한 cwd(${requestedCwd})가 아니라 ${did}.`;
    out = { ...out, resumedCwd: owner, message: joinMessage(out.message, note) };
  }
  return out;
}

/**
 * Was every folder grok worked in measured before and after? A plain run works where it was asked; a `resume` works in
 * its session's folder, known before the spawn only when the session was found (then both folders were read); a
 * `continue` names its session only after the run, so only a session found in the requested folder is covered.
 *
 * A49 round 2 (pre-merge review, found by two reviewers): the first A49 fix demoted `false` only for a `continue` that
 * resolved ELSEWHERE. A `continue` that ended with no envelope (no session id to resolve), or a `resume` whose session
 * was not in the index, kept `committed: false` read from the requested folder — and since A49 states `committed` on
 * failed endings, that became a new "verified: no commit" (measured on the bundle: the continued folder had a commit).
 */
function located(input: DelegateInput, resumeOwner: string | undefined, continued: string | undefined, requestedCwd: string): boolean {
  if (input.resumeSessionId !== undefined) return resumeOwner !== undefined;
  if (input.continueSession) return continued !== undefined && sameDirectory(continued, requestedCwd);
  return true;
}

/** "Unchanged" where grok did not demonstrably work verifies nothing: a `false` becomes "could not check", and says so. */
function unverified(result: DelegateResult): DelegateResult {
  if (result.committed !== false && result.planWroteFiles !== false) return result;
  const { committed, planWroteFiles, ...rest } = result;
  return {
    ...rest,
    ...(committed === true ? { committed } : {}),
    ...(planWroteFiles === true ? { planWroteFiles } : {}),
    message: joinMessage(result.message,
      '이 실행이 어느 폴더에서 일했는지 실행 전에 알 수 없어(세션을 찾지 못했거나 continue가 다른 폴더로 이어졌습니다) '
      + 'grok이 커밋·쓰기를 했는지 확인하지 못했습니다 — `committed`가 없다는 것은 "커밋 없음"이 아닙니다.'),
  };
}
