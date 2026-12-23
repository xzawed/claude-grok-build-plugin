---
description: Sign in to Grok (guides the one-time terminal login)
---

Grok's login is interactive — browser OAuth blocks, and even `--device-auth` prints a
device-code URL and then blocks polling for authorization, so this environment can't
surface the URL in time. Tell the user to run login **in their own terminal** (one-time).

If Claude Code runs with `GROK_AUTH_PATH` (or else `GROK_HOME`) set, that variable decides where the session is kept:

1. If its value is a problem, they fix it first and restart Claude Code: a `GROK_AUTH_PATH` that names a folder instead of
   a file; a value that is only whitespace (they remove the variable); or, unless they mean it that way, a value that is
   relative (on Windows also a path with no drive) or has whitespace at either end.
2. If it is still set, `GROK_AUTH_PATH` (or else `GROK_HOME`) must have the same value in the terminal where they log in: a login without it
   lands elsewhere and is not used.

Then they run:

- Normal: `grok login`
- Headless/remote: `grok login --device-auth` (then open the printed URL + enter the code)

After they finish, they can confirm with `/grok:setup`. Do NOT call `grok_cli` for login —
it will be refused (`status: "blocked"`) for this reason.
