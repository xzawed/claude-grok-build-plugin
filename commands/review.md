---
description: Review Grok output (diff gate — never auto-commit)
---

Post-delegation **quality gate**. Use after `grok_build_delegate` / `verify` / `resume`
(or when the user asks to review Grok's work).

If the last Grok result's `status` is `blocked`, the server refused before grok started (grok is not installed,
not signed in, or API mode has no key — `reason` says which): show its `message`. Nothing ran in that call, so it
changed nothing — do not review the tree as its work. Edits an earlier Grok run left uncommitted can still be
there (this plugin never commits). If that run's own result is still in the conversation, the steps below
review that result, not the blocked one — its `filesChanged`, `committed`, `worktreePath` and `resumedCwd` say
what to review and where. `grok_build_usage`'s `recent` carries no `filesChanged`, `committed`, `worktreePath` or
`resumedCwd`, so it cannot stand in for that result. Otherwise stop, and do not attribute the tree's changes to
any run.

## Steps

Every "result" below is the result you are reviewing: the last Grok result, or — after a `blocked` one — the
earlier result the paragraph above points to, never the refusal itself.

1. If you do not already have a result to review, call `grok_build_usage` with project `cwd`
   and note `recent[0]` / `lastSession` / insights. Do not invent `sessionId`s.
2. Inspect **working tree diff** for the files Grok touched (`filesChanged` from the result, or
   `git status` / `git diff` in the project). Prefer the listed paths; if
   worktree isolation was used, use `grok_build_worktree` diff/apply as needed.
   - `committed: true` on the result → grok committed (this plugin never does): the edits are in
     that commit, not the working tree. The result's `message` names the folder whose HEAD moved
     and the commit it moved from — review with the `git -C '<folder>' log --stat <before>..HEAD`
     it gives, in that folder only (a command without the folder, run in the project, would show
     the user's own commit when grok worked in a worktree or a resumed session's folder), and relay
     how to undo it. When the folder's name has a single-quote character (`'`, `‘`, `’`, `‚`, `‛`) or
     an ASCII control character (U+0000–U+001F, U+007F), the notice puts no folder in the command and
     says to run it inside that folder — run it there, never in another folder. An empty `filesChanged` does not mean nothing changed; an absent `committed` means
     the run could not be checked, not "no commit".
   - `resumedCwd` on the result → the resumed session belongs to that directory and grok ran
     there (a timeout may have stopped it first): review the diff in `resumedCwd`, not in the `cwd` that was passed.
   - A completed result can also carry a `message` — show it whenever there is one: besides the
     notices above, it can say that the prompt, with any files it @-mentions or skill it invokes, was too long for grok
     (its request to the model left out part of the prompt or of what grok added to it) — then review
     against the whole task, not only what the summary covers.
3. Check **billing** on the result:
   - SuperGrok / X Premium+ sessions should show `billing: "subscription"`.
   - Unexpected `metered_api` → the server is running with `GROK_BUILD_AUTH_MODE=api`; that
     setting alone decides the tag (subscription mode strips the API-key vars before spawn).
   - `billingCaveat` on the result → show its `message`. The tag cannot see grok's `config.toml`:
     a model given its own key there, or one it inherits from `[model_providers.<id>]`, may be
     billed to that key, `billing: "subscription"` or not. Report it; it is not a reason to stop
     the review.
4. Adversarial review (Claude owns this — do not re-delegate the review itself):
   - Correctness vs the original task
   - Security / secrets / dangerous defaults
   - Tests or docs left incomplete
   - Scope creep outside the request
5. Present a short verdict: **accept / fix-with-Claude / fix-with-Grok (`/grok:resume`)** /
   **discard** (worktree remove if isolated).
6. **Never commit or open a PR** unless the user explicitly asks after the review.

## Do not

- Auto-commit, auto-PR, or force-push
- Call Grok for HIGH-risk security/architecture final judgment without user intent
- Skip showing `filesChanged` / billing / `billingCaveat` when available
