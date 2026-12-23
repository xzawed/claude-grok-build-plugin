---
description: Sign out of Grok and clear cached credentials
---

⚠️ **This is one-way from here.** Signing out clears the session token, and `/grok:login` cannot
sign back in — interactive login is refused by design (a buffered spawn cannot surface the
browser/device-code flow in time), so the only way back is `grok login` in a real terminal.
Until they do that, delegations have no session to authenticate with and fail.

**Ask first.** Say what will be lost and confirm the user wants it, in this turn, before calling
anything. Do not run logout as a step inside some larger task, and never to "reset" a problem —
if auth looks broken, `/grok:status` says what is actually wrong.

Once confirmed, call `grok_cli` with `args: ["logout"]`. Present `stdoutTail`; on error show
`stderrTail`. Then tell them plainly that credentials were cleared and that the way back is
`grok login` in their terminal. If Claude Code runs with `GROK_AUTH_PATH` (or else `GROK_HOME`) set, add:

1. If its value is a problem, they fix it first and restart Claude Code: a `GROK_AUTH_PATH` that names a folder instead of
   a file; a value that is only whitespace (they remove the variable); or, unless they mean it that way, a value that is
   relative (on Windows also a path with no drive) or has whitespace at either end.
2. If it is still set, `GROK_AUTH_PATH` (or else `GROK_HOME`) must have the same value in the terminal where they log in: a login without it
   lands elsewhere and is not used.
