import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { grokAuthPath, grokBinDir, grokHome, grokHomeFor, prependGrokBin, signInAdvice } from './env.js';
import { getServerVersion } from './version.js';
import type { AuthMode, AuthCheckResult, Billing } from './types.js';

function billingForMode(mode: AuthMode): Billing {
  return mode === 'api' ? 'metered_api' : 'subscription';
}

function baseAuthFields(mode: AuthMode): Pick<AuthCheckResult, 'mode' | 'billing' | 'serverVersion'> {
  return {
    mode,
    billing: billingForMode(mode),
    serverVersion: getServerVersion(),
  };
}

export interface AuthDeps {
  grokInstalled: () => boolean;
  /**
   * `baseDir` is the folder grok will run in, when the caller knows it (A35): a relative GROK_HOME
   * resolves against it, as grok resolves it. Without one, a relative value falls back to this
   * process's folder — the old behaviour, which is only right when the two coincide.
   */
  authFileExists: (baseDir?: string) => boolean;
  env: NodeJS.ProcessEnv;
}

/** Platform-aware install hint (shared by server + PreToolUse hook). */
export function grokNotInstalledMessage(platform: NodeJS.Platform = process.platform): string {
  const install = platform === 'win32'
    ? 'PowerShell: `irm https://x.ai/cli/install.ps1 | iex`'
    : '`curl -fsSL https://x.ai/cli/install.sh | bash`';
  return (
    'Grok Build CLI를 PATH에서 찾을 수 없습니다. 미설치면 ' +
    install +
    ' 로 설치하고, 이미 설치했다면 grok이 PATH에 포함된 터미널에서 Claude Code를 실행하세요. ' +
    '(Windows: 설치 후 새 터미널을 열거나 Claude Code를 재시작하세요.)'
  );
}

// Evaluated at load for the running OS — hook + server share this string.
export const GROK_NOT_INSTALLED_MESSAGE = grokNotInstalledMessage();

/**
 * Where grok keeps the subscription session token. Follows GROK_HOME (see `grokHome`) —
 * probing the default ~/.grok instead would deny a relocated user unrecoverably, since the
 * `grok login` we tell them to run writes to $GROK_HOME/auth.json.
 */
export function authFilePath(env: NodeJS.ProcessEnv, baseDir?: string): string {
  // A110: GROK_AUTH_PATH, when set, is the file, and the home's is not looked at.
  const named = grokAuthPath(env, baseDir ?? process.cwd());
  if (named !== undefined) return named;
  return join(baseDir === undefined ? grokHome(env) : grokHomeFor(env, baseDir), 'auth.json');
}

/**
 * Bounds for the grok-installed probe. Generous next to a normal PATH lookup (measured in
 * milliseconds) but finite, so one unreachable PATH entry cannot stall the gate.
 */
export const PROBE_TIMEOUT_MS = 5_000;
export const PROBE_MAX_BUFFER = 1024 * 1024;

/** Binary names under the grok install dir (Windows includes .exe/.cmd). */
export function grokBinNames(platform: NodeJS.Platform = process.platform): string[] {
  return platform === 'win32'
    ? ['grok.exe', 'grok.cmd', 'grok.bat', 'grok']
    : ['grok'];
}

/**
 * Pure-ish probe: PATH command lookup result and/or files under grok bin dir.
 * Used by defaultAuthDeps and unit-tested without spawning.
 */
export function resolveGrokInstalled(opts: {
  platform: NodeJS.Platform;
  binDir: string;
  fileExists: (p: string) => boolean;
  /** True when `where grok` / `command -v grok` succeeded. */
  pathLookupOk: boolean;
}): boolean {
  if (opts.pathLookupOk) return true;
  return grokBinNames(opts.platform).some((name) => opts.fileExists(join(opts.binDir, name)));
}

/*
 * AUDITED BY GROK 2026-09-22, no finding. Claim put to it: "this function can answer ok:true in a
 * situation where the run it approves will not work." Grok answered True and was right on the
 * facts — API mode approves on key PRESENCE, so an invalid key with no session behind it is
 * approved. That is not a defect and not hidden: A13 below records the measurement, states why no
 * validation call was added, and the returned message says the key was not validated, in both
 * branches. Recorded here so the next audit does not re-open a cleared question as new ground.
 */
export function checkAuth(mode: AuthMode, deps: AuthDeps, baseDir?: string): AuthCheckResult {
  const base = baseAuthFields(mode);
  if (!deps.grokInstalled()) {
    return { ok: false, ...base, reason: 'grok_not_installed', message: GROK_NOT_INSTALLED_MESSAGE };
  }
  if (mode === 'subscription') {
    if (!deps.authFileExists(baseDir)) {
      // A122: a login puts the session there only from a terminal that has the variable too.
      const advice = signInAdvice(deps.env);
      return {
        ok: false, ...base, reason: 'not_logged_in',
        message: deps.env.GROK_AUTH_PATH
          ? `GROK_AUTH_PATH가 가리키는 세션 파일이 없습니다: ${authFilePath(deps.env, baseDir)}. 이 변수가 있으면 grok은 홈의 auth.json을 보지 `
            + `않습니다. ${advice.text}`
            + (advice.fixFirst ? '' : ' 그 자리를 쓰려던 것이 아니면 값을 고치거나 변수를 지운 뒤 Claude Code를 재시작하세요.')
          : `구독 로그인이 필요합니다. ${advice.text}`,
      };
    }
    // A56 (docs/10, MEASURED 2026-10-23 through the shipped bundle): this branch only stats
    // auth.json (docs/02 policy 3·5), so it reported "준비됨"/ready for a file grok rejects — {},
    // 0-byte, truncated, or a stale <issuer>::<client_id> key — and the delegation then failed with
    // auth_error 2.5–4.7s later while the dashboard still read ready. Presence is what a stat can
    // test, so presence is what it says, mirroring api mode's A13 correction above; ok stays true.
    // Reading the file's contents, or ruling not-ready from history, would reverse docs/02 and is
    // owner judgment (docs/09 §4.F), so it is deliberately NOT done here.
    return { ok: true, ...base, message: '구독 세션 파일이 있습니다 — 유효성은 검증하지 않았습니다.' };
  }
  const hasKey = Boolean(deps.env.XAI_API_KEY || deps.env.GROK_CODE_XAI_API_KEY);
  if (!hasKey) {
    return {
      ok: false, ...base, reason: 'no_api_key',
      message: 'API 모드입니다. `XAI_API_KEY` 환경변수를 설정한 뒤 다시 시도하세요.',
    };
  }
  // A13 (docs/10, MEASURED 2026-09-06 through the shipped bundle): XAI_API_KEY set to
  // "not-a-real-key-at-all" produced ok:true and "API 키 인증 준비됨." — "ready" for a string
  // that is not a key. Nothing on this path ever contacts xAI, so readiness was a claim the
  // check had no way to make. Presence is what it tests, so presence is what it now says.
  //
  // No validation call was added: this is a read-only probe that runs before every gated call,
  // and a network round-trip here would be billable in exactly the mode where billing is the
  // thing the user is being careful about.
  //
  // The session note is the audit's sharper finding. With a dead key grok falls back to the
  // subscription session, so the run is NOT metered even though `billing` says metered_api
  // (billing is derived from mode by design — absolute principle #1 — never observed). When the
  // session file is sitting right there, saying so costs a stat call already in AuthDeps and
  // turns a silent surprise into a note.
  const message = deps.authFileExists(baseDir)
    ? 'API 키가 설정돼 있습니다 — 유효성은 검증하지 않았습니다. 구독 세션도 있으므로, 키가 거부되면 grok이 구독 세션으로 넘어가 실제로는 종량제로 청구되지 않을 수 있습니다.'
    : 'API 키가 설정돼 있습니다 — 유효성은 검증하지 않았습니다.';
  return { ok: true, ...base, message };
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

export function defaultAuthDeps(env: NodeJS.ProcessEnv = process.env): AuthDeps {
  return {
    grokInstalled: () => {
      // Probe with grok's install dir prepended to PATH so a GUI/Dock launch (minimal
      // PATH) still finds grok — matching the spawn env in buildGrokEnv.
      const probeEnv = prependGrokBin(env);
      let pathLookupOk = false;
      // Bounded like every other spawn in this server. This one was the exception, and it is
      // the one that runs before every gated call: `where.exe` walks the WHOLE of PATH even
      // after a match, so a single unreachable entry (a disconnected UNC share, a mapped drive
      // with the VPN off) stalled it for ~21s each time. On expiry the probe simply reports
      // "not found", which the file-existence fallback below can still overturn.
      const probeBounds = { timeout: PROBE_TIMEOUT_MS, maxBuffer: PROBE_MAX_BUFFER } as const;
      if (process.platform === 'win32') {
        // where.exe resolves .exe/.cmd/.bat; windowsHide avoids flash of console window.
        const probe = spawnSync('where.exe', ['grok'], {
          env: probeEnv, windowsHide: true, encoding: 'utf8', ...probeBounds,
        });
        pathLookupOk = probe.status === 0 && Boolean((probe.stdout || '').trim());
      } else {
        const probe = spawnSync('sh', ['-c', 'command -v grok'], { env: probeEnv, ...probeBounds });
        pathLookupOk = probe.status === 0;
      }
      // Fallback: install dir file check (PATH still broken / empty where output).
      return resolveGrokInstalled({
        platform: process.platform,
        binDir: grokBinDir(probeEnv),
        fileExists: existsSync,
        pathLookupOk,
      });
    },
    authFileExists: (baseDir) => isFile(authFilePath(env, baseDir)),
    env,
  };
}
