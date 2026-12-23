/**
 * How long the audit harness waits for one JSON-RPC answer.
 *
 * Lives in its own module so `mcp-server/test/mcpcall-timeout.test.ts` can pin the rule without
 * importing `mcpcall.mjs` — importing that would spawn a server as a side effect.
 *
 * MEASURED 2026-09-13: `mcpcall.mjs` used a bare 240 s timer and never read the tool arguments,
 * so a delegation asking for `timeout_ms: 900000` was cut at exactly 240 s and reported
 * "TRANSPORT FAILURE: timeout on tools/call" — a message that cannot be told apart from a server
 * hang or a slow model. `docs/10` names this harness as THE way to reproduce defects against the
 * shipped bundle, so anything it cannot measure silently becomes "not reproducible".
 */

/*
 * AUDITED BY GROK 2026-09-23, no finding — read as the cap half of mcpcall.mjs. Junk input (0, negative,
 * NaN, Infinity, non-numeric) falls back rather than being trusted, the result never drops below
 * the default, and the margin makes the SERVER's structured timeout win the race so the operator
 * gets `status: "timeout"` instead of a transport error. harnessCapMessage keeps a harness give-up
 * distinguishable from a server hang — which is the whole of what F4 got wrong.
 */
/** What a call with no opinion of its own gets. Unchanged from before the fix. */
export const DEFAULT_RPC_TIMEOUT_MS = 240_000;

/**
 * What the server gives a call that names no timeout_ms (src/delegate.ts DEFAULT_TIMEOUT_MS; the test compares them). A120:
 * without these the harness gave up at 240 s on a run the server would have let go on for 600 to 1200 s.
 */
const TOOL_BUDGET_MS = new Map([['grok_build_delegate', 600_000], ['grok_build_verify', 900_000], ['grok_build_plan', 1_200_000]]);

/**
 * Added on top of the tool's own cap. The server turns ITS cap into a structured
 * `status: "timeout"` result, which tells the operator far more than a transport error, so the
 * harness must lose that race deliberately. The margin covers spawn, git work around the run,
 * and teardown.
 */
export const RPC_TIMEOUT_MARGIN_MS = 30_000;

/**
 * Timeout for one RPC.
 *
 * Only `tools/call` can carry a caller cap; `initialize` and `tools/list` keep the default.
 * Junk (0, negative, NaN, Infinity, non-numeric) is ignored rather than trusted, and the result
 * never drops below the default — a tool asking for 5 s must not leave the harness 5 s to spawn
 * a server, connect, and get an answer back.
 */
export function rpcTimeoutMs(method, args, toolName) {
  if (method !== 'tools/call') return DEFAULT_RPC_TIMEOUT_MS;
  const raw = args && typeof args === 'object' ? args.timeout_ms : undefined;
  const asked = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  const wanted = asked ?? TOOL_BUDGET_MS.get(toolName);
  if (wanted === undefined) return DEFAULT_RPC_TIMEOUT_MS;
  return Math.min(MAX_TIMER_MS, Math.max(DEFAULT_RPC_TIMEOUT_MS, wanted + RPC_TIMEOUT_MARGIN_MS));
}

/**
 * The longest delay a Node timer holds; a longer one fires after 1 ms (TimeoutOverflowWarning). MEASURED 2026-09-28:
 * `timeout_ms: 3e9` made this harness give up after 1 ms and report a transport failure before the server could
 * refuse the value — the shape A46 fixed in the server, left here. The server refuses anything above it anyway.
 */
export const MAX_TIMER_MS = 2_147_483_647;

/** The message a harness-side give-up must carry, so it cannot be read as a server hang. */
export function harnessCapMessage(method, ms) {
  return `timeout on ${method} after ${ms}ms — harness cap, not the server. `
    + 'If the tool takes timeout_ms and the call legitimately needs longer, pass a larger one.';
}

/**
 * What mcpcall says when its own timer fires. Only a `tools/call` can carry a server-side cap of its own — `timeout_ms`,
 * on the tools that take it (delegate, plan, verify, grok_cli), which rpcTimeoutMs lets win — so only there is the
 * give-up the harness's and not the server's. Any other method — `initialize`, `server/discover`, `tools/list` — simply
 * got no reply, and no tool argument lengthens it (review of PR #231: a silent discover read "…harness cap, not the
 * server. Pass a larger timeout_ms…").
 */
export function harnessTimeoutMessage(method, ms) {
  return method === 'tools/call' ? harnessCapMessage(method, ms) : `${method}: no reply within ${ms} ms`;
}
