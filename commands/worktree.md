---
description: List, diff, apply, remove, or prune Grok isolation worktrees
---

Use the MCP tool `grok_build_worktree` (preferred over raw `grok_cli worktree` for
wrapper-managed trees under `~/.grok-build/worktrees`).

1. **list** — `action: "list"`, `cwd` = absolute repo path. Show paths/branches.
2. **diff** — `action: "diff"`, `cwd`, `worktree_path` from a prior delegate with `worktree: true`.
3. **apply** — `action: "apply"` to copy uncommitted worktree diff into `cwd` via `git apply`.
   **Never commit.** Tell the user to review the working tree. If apply fails, do not force.
   It is all or nothing. `notApplied` names submodule folders and nested git repositories whose
   work a patch cannot carry; nothing was written. Show them, move that work by hand with the
   user's consent, take it out of the worktree, then apply again. If the message says files could
   not be restored, show those files and the folder holding their originals first.
4. **remove** — `action: "remove"` only for paths under `~/.grok-build/worktrees` (tool enforces).
   It **refuses** a worktree with uncommitted or unreadable state unless `force: true`. Never pass
   `force: true` on your own: on a refusal, run `diff`, show it, and pass `force: true` only after
   the user explicitly confirms discarding that work. This plugin never commits, so work deleted
   that way cannot be recovered — offer `apply` first.
   It also deletes the companion `grok/<name>` branch with `git branch -d`, so isolated runs stop
   accumulating branches. `-d` (not `-D`) means git refuses when the branch holds unmerged
   commits; the tool then reports `branchDeleted: false` and leaves it for the user.
5. **prune** — `action: "prune"`, `cwd`, optional `max_age_days` (default 7). **Dry run unless**
   `apply: true`. Show the `candidates` list first and let the user decide.
   - `createdDaysAgo` is the age of the directory itself, i.e. when it was **created**. Editing a
     file inside it does not refresh that, so do not present it as "unused for N days".
   - A candidate with `dirty: true` holds uncommitted work, or a commit that no branch has
     (`strandedCommit`: `git branch <name> <commit>` keeps it); `apply` skips those and reports them
     in `skippedDirty`. To remove one anyway, use `action: "remove"` on it explicitly, after
     `action: "diff"`.
   - `owner` is the repo that registered the tree. The base dir is global, so trees from other
     projects appear here too; prune removes each through its own owner.
   - `orphan: true` (after `apply`: `skippedOrphan`) means the repository was not found: deleted,
     renamed, or on a drive that is not connected. Git cannot say whether work is left inside, so
     prune never deletes one. List the files in it for the user; only after they confirm that
     tree, use `action: "remove"` with `force: true` on it.

Always use absolute paths. On error, show the tool `message`. Remind: no auto-commit.

Note: grok's own `grok worktree gc` does **not** see these trees — it tracks a different set.
Use this tool, not that one, for anything under `~/.grok-build/worktrees`.

To look at **grok's own** home and worktrees instead (not the wrapper's), there are two reads.
`cwd` is the absolute folder grok runs in.
- `action: "grok_du"` returns what `~/.grok` uses on disk: `totalBytes`, `topLevelDirs`, grok's
  own `worktrees`. A field grok did not print is left out; say it is unknown, not empty.
- `action: "grok_gc_preview"`, with optional `max_age_days`, returns what grok's own gc *would*
  remove: `deadRecords`, `expiredWorktrees`, `skippedGuarded` and the raw `report`.
  - It is always a dry run, and the tool refuses `apply` or `force` beside it.
  - If the user wants grok's gc to really run, tell them to run `grok worktree gc` in their
    terminal; never with `-f` unless they ask.
  - It starts grok, which sends authenticated requests to xAI's API for its settings and bundles.
    That is not a model call.
  - A report without grok's dry-run line or its three counts is a failure; show its `outputTail`
    instead of numbers.
  - If `unparsedLines` is there, show those lines too: grok's report said more than the three
    counts.
