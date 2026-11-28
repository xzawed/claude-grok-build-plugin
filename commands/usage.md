---
description: Show Grok delegation usage summary (counts, billing, recent)
---

Call `grok_build_usage` and present the summary as a short table. Emphasize the
**billing split** (`byBilling`: subscription vs metered_api) and plan/verify usage
(`counts.plan` / `counts.check`), plus `total` delegations and `totalFilesChanged`. If
`total` is 0, say there are no recorded delegations yet.

When **`lastSession.sessionId`** (or a `recent` row with `sessionId`) is present, mention
that the user can continue with **`/grok:resume`** or `grok_build_delegate` + `resume`
(do not invent IDs).

If the user asks how many tokens a session used, call `grok_build_usage` with that
**`session_id`** (and `turn` for one turn). It runs `grok usage` locally and returns
`inputTokens`, `outputTokens`, `totalTokens`, `modelCalls` and the model. Present them as
grok reports them: `inputTokens` already includes `cachedReadTokens`, `reasoningTokens` is
part of `outputTokens`, and `totalTokens` already sums them, so never add them up again.
There is no dollar figure on purpose — a subscription run's cost number is not a charge. On
`ok: false`, relay the `message`.

Note for the user if they ask where this comes from: it is `~/.grok-build/history.jsonl`,
appended once per delegation, and each row carries the first ~200 characters of that
delegation's prompt. Known secret shapes are redacted before writing, but that is pattern
matching, not a guarantee. Deleting the file clears the history and breaks nothing else.
