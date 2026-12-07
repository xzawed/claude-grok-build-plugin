---
description: Manage Grok's MCP server configurations
---

Call `grok_cli` with `args` starting `["mcp", ...]` plus the user's subcommand/flags
(`list`, `add`, `remove`, `enable`, `disable`, `doctor` — measured on 1.0.13; `list-tools <NAME>` — 1.0.104). Present `stdoutTail`; on error show `stderrTail`. If
`status` is `blocked`, relay the `message`. Note the reported `billing` (the configured
mode, not an observed charge).

`mcp login <NAME>` is refused without running: it opens a browser sign-in and waits for a person (A87). Tell the
user to run `grok mcp login <NAME>` in their own terminal. That is also what grok's `list-tools` error says to do for a
server that needs sign-in.
