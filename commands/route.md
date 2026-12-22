---
description: Recommend Claude vs Grok for a task (no execution)
---

Call MCP tool `grok_build_route` with the user's task as `task` and any known signals.
This tool **only recommends** — it does not run Grok, edit files, or change billing.

Present:
- `risk` (LOW / MEDIUM / HIGH)
- `worker` (`claude` | `grok` | `plan_then_grok`)
- `reasons`, `suggestedTool`, `suggestedFlags`, `safetyNotes`
- **`nextAction`** — machine step (`handle_with_claude` | `call_mcp_tool` + tool/flags). Prefer this over re-deriving the plan.

If `nextAction.phase` is `call_mcp_tool` and `requiresHumanGateBeforeDelegate` is true, do **not** call
`grok_build_plan`, and do **not** follow `nextAction.instruction`'s order to call it — that sentence is for an
orchestrator. This command ends at the recommendation: name the next step as `grok_build_plan` or `/grok:plan`,
say that a plan is a real Grok run (it carries `billing`; completed plans measured p50 300 s) and is not
guaranteed read-only, ask whether to run it, and stop. If a plan result is already in the conversation and its
`planWroteFiles` or `committed` is `true`, the tree changed before any approval — say so first.
If `worker` is `grok` or `plan_then_grok`, ask before editing tools unless the user already asked to delegate.
After edits, use **`/grok:review`**. Never auto-commit.
