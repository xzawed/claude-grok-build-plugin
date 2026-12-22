# Orchestrator consumer kit

Copy-paste reference for an external Task Manager (or Claude session) that uses this
plugin’s MCP tools. **Authoritative contract:** [`docs/07-orchestrator-integration.md`](../docs/07-orchestrator-integration.md).

Pure helpers ship in the plugin source (`mcp-server/src/routing.ts`,
`mcp-server/src/orchestrator.ts`) and are covered by unit tests + fixtures in
[`docs/specs/samples/route-decision-examples.json`](../docs/specs/samples/route-decision-examples.json).

## Invariants (never break)

1. No per-call `authMode` — server `GROK_BUILD_AUTH_MODE` only.
2. No auto-commit / auto-PR after Grok edits.
3. If `nextAction.phase === "handle_with_claude"` (or `worker === "claude"`), **do not** call Grok tools.
4. Observe `billing` on every Grok result (`subscription` vs `metered_api`), and pass any
   `billingCaveat.message` to a human — it is a warning, never a reason to stop the loop.
5. Prefer structured `signals` over free-text alone.
6. Pass a completed result's `message` to a human whenever there is one (v0.2.44) — besides a commit
   notice it can say that the prompt, with any files it @-mentions or skill it invokes, was too long for grok — its
   request to the model left out part of the prompt or of what grok added to it.

## Minimal loop (TypeScript-shaped pseudocode)

```ts
type ExpectedBilling = "subscription" | "metered_api";

async function runTask(task: {
  title: string;
  prompt: string;
  cwd: string; // absolute
  signals?: Record<string, boolean>;
}, expectedBilling: ExpectedBilling) {
  const decision = await mcp.call("grok_build_route", {
    task: task.title,
    signals: task.signals,
    metered_billing: expectedBilling === "metered_api",
  });

  const step = decision.nextAction; // planNextAction(decision)

  if (step.phase === "handle_with_claude") {
    return runClaudeAgent(task);
  }

  let approved = true;
  if (step.requiresHumanGateBeforeDelegate) {
    const plan = await mcp.call("grok_build_plan", {
      prompt: task.prompt,
      cwd: task.cwd,
    });
    // v0.2.67 (A90): a plan the auth pre-check refused never ran, so there is nothing to approve — relay and stop.
    if (plan.status === "blocked") {
      notifyHuman(plan.message);
      return plan;
    }
    // A plan passes deny rules for the shell, edits, writes and MCP tools, but grok is the one honouring
    // them: if planWroteFiles or committed is true, the tree changed before anyone approved — show it.
    // Show plan.message too whenever there is one (v0.2.44): it can say grok's request to the model left out
    // part of the prompt or of what grok added to it, so the plan may not cover the whole prompt.
    approved = await humanOrClaudeApproves(plan);
    if (!approved) return runClaudeAgent(task);
    // afterPlanGate(true, decision) → usually grok_build_delegate + worktree
  }

  // After approval the plan step is SPENT. Reusing step.tool here re-calls grok_build_plan and
  // never delegates — step.tool is exactly what held "grok_build_plan" on this branch. The
  // in-plugin afterPlanGate computes it, but no MCP tool returns it and the package is private —
  // reimplement: next.tool is "grok_build_verify" when suggestedTool is, else "grok_build_delegate".
  const next = afterPlanGate(approved, decision);   // grok_build_verify or grok_build_delegate
  const tool = step.requiresHumanGateBeforeDelegate
    ? next.tool
    : step.tool ?? decision.suggestedTool ?? "grok_build_delegate";
  const result = await mcp.call(tool, {
    prompt: task.prompt,
    cwd: task.cwd,
    worktree: step.worktree ?? decision.suggestedFlags?.worktree,
    // never pass authMode
  });

  // observeBilling(result.billing, expectedBilling)
  if (result.billing !== expectedBilling) {
    throw new Error(`billing mismatch: ${result.billing}`);
  }
  // v0.2.67 (A90): the auth pre-check refused before grok started — grok is not installed, not signed in, or api mode
  // has no key (`reason` says which). The refusal names mode and billing too, so the comparison above still runs, but a
  // matching tag is not proof grok ran: nothing did, so this call changed nothing and has no session (the tree may
  // still hold an earlier run's uncommitted edits — they are not this result's). Relay and stop.
  if (result.status === "blocked") {
    notifyHuman(result.message);
    return result;
  }
  // v0.2.33: grok's config.toml can give a model its own key (and, reported since v0.2.40, one it
  // inherits from [model_providers.<id>]), which grok uses before the subscription session.
  // `billing` cannot see that, so the server reports it separately.
  // Tell a human; do not stop.
  if (result.billingCaveat) notifyHuman(result.billingCaveat.message);

  // A run that did not complete (auth_error, timeout, grok_error) may still have left edits (filesChanged) — review them,
  // do not retry blindly.
  if (result.status !== "completed") notifyHuman(result.message);
  // v0.2.57: the model API refused the turn with HTTP 402. `message` says whether the subscription's Grok Build usage
  // ran out (xAI's words "usage balance exhausted") — and, beside billingCaveat, that a model's own key may be the one
  // refused. The same request gets the same answer until a human says the usage or billing problem is resolved, so
  // stop sending work rather than retrying.
  if (result.paymentRequired === true) pauseQueueUntilHuman();
  // v0.2.63: the model API refused the turn as rate limited (HTTP 429 — xAI's `resource-exhausted`, such as the model
  // being "at capacity"). Right away the same request is likely to get the same answer, so requeue it later instead of
  // retrying now: minutes for "at capacity", longer if the words quoted in `message` name a longer wait. Beside
  // billingCaveat, `message` adds that the refusal may have been of a request sent with a model's own key.
  if (result.rateLimited === true) requeueLater(task, { minutes: 5 });
  // v0.2.64: a timeout stopped grok mid-work. `partial` (tool calls, last message, the end of grok's reasoning summary —
  // an unfinished snapshot, not a verdict) and `filesWritten` say what it had done when the record could be read. Review
  // filesWritten. Then, as `message` lists: a single task stopped below the tool's default budget (delegate 600000,
  // verify 900000, plan 1200000) can resume its session with at least that default. A many-part task is split, one
  // claim or task per call, independent ones in parallel. Or the session is resumed to have grok write up what it
  // found. Past the default, do not requeue with a still larger timeout_ms. filesWritten can ride on every ending but
  // auth_error, outside git too; absent means the record could not be read, not "no files".
  if (result.status === "timeout") await reviewFiles(result.filesWritten ?? result.filesChanged);
  // v0.2.37 (A49): grok can commit although the wrapper never does. Its files are then GONE from
  // filesChanged — an empty list is not "nothing changed". `message` names the folder whose HEAD
  // moved and the commit it moved from; review that range there, never `git show HEAD` elsewhere.
  // `committed` absent means it could not be checked (a folder git could not read, or a
  // resume/continue whose folder was not known before the run) — not "no commit".
  if (result.committed === true) await reviewCommit(result.message);
  // v0.2.44 (A59): a completed result can carry `message` too — e.g. the prompt, with any files it @-mentions or skill
  // it invokes, was too long for grok and its request to the model left out part of the prompt or of what grok added
  // to it (docs/04 "A59"). The two branches above already relayed it on a failed run and a commit.
  if (result.status === "completed" && result.committed !== true && result.message) notifyHuman(result.message);
  // The folder grok ran in (a timed-out run may have stopped before doing anything there; a run grok refused before
  // starting has no resumedCwd). resumedCwd first: it is set only when the session's folder is
  // not the one grok was started in, and grok's --resume overrides --cwd — a worktree run that
  // resumes such a session leaves the worktree untouched.
  const reviewIn = result.resumedCwd ?? result.worktreePath ?? task.cwd;
  await reviewDiff(reviewIn, result.filesChanged); // /grok:review — never auto-commit

  // Multi-turn: later resume via result.sessionId or usage.lastSession.sessionId
  return result;
}
```

## Fixture-backed expectations

| Example name | worker | nextAction |
|---|---|---|
| `bulk_low_risk` | `grok` | `call_mcp_tool` → `grok_build_verify` |
| `bulk_delegate` | `grok` | `call_mcp_tool` → `grok_build_delegate` |
| `security_beats_bulk` | `claude` | `handle_with_claude` |
| `vague_task` | `plan_then_grok` | plan + human gate |
| `metered_strict` | `plan_then_grok` | plan + human gate |

Run the same assertions in CI: `mcp-server/test/routing.test.ts` loads the JSON fixtures.

## Claude Code slash path (human-in-the-loop)

```
/grok:status  → ready? billing? lastSession? nextSteps (and billingMismatch / billingCaveat)
/grok:route   → read nextAction
/grok:plan    → if gate required
/grok:delegate or /grok:verify
/grok:review  → quality gate
/grok:resume  → multi-turn (lastSession.sessionId)
/grok:usage   → billing mix + lastSession
```

## What this repo does **not** do

- Wire your multi-agent orchestrator process for you (lives in the consumer repo).
- ACP transport (deferred; MCP remains the supported path).
