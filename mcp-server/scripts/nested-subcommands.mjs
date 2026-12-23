/**
 * Drift one level below grok's top-level subcommands — the surface probe-contract-drift.mjs could not see.
 *
 * MEASURED 2026-09-30: grok 1.0.44 added `grok worktree create` under the existing `worktree`. The probe
 * compared only the top-level `--help`, so it reported the CLI surface unchanged; a hand-run diff of every
 * subcommand's `--help` found it. This plugin classifies grok_cli calls by the top-level subcommand only, so
 * a nested addition inherits its parent's class without anyone deciding — the A29 question, one level down.
 *
 * Kept out of the probe for the same reason as published-version.mjs: the probe does its work at import time,
 * so only a separate module can be unit-tested.
 */

/**
 * Every root flag `grok completions bash` lists, hidden ones included, sorted (A119): `--help` leaves the hidden ones out, and
 * ten of them were in no table of src/grok-cli.ts.
 */
export function completionFlags(script) {
  const root = /^\s*grok\)\s*\n\s*opts="([^"]*)"/m.exec(script)?.[1] ?? '';
  return [...new Set(root.split(/\s+/).filter((word) => /^--?[A-Za-z]/.test(word)))].sort();
}

/**
 * The children `grok completions bash` lists under each subcommand, hidden ones and aliases included (A113: `memory serve`):
 * `{ memory: ['clear', 'serve'], 'plugin marketplace': [...] }`. The script writes a command as `grok__subcmd__<name>` with
 * every "-" of the name mangled the same way, so names are followed from the root, never cut out of that string.
 */
export function completionNested(script) {
  const edges = [...script.matchAll(/^\s*(grok[a-z0-9_]*),([a-z][a-z0-9-]*)\)\s*\n\s*cmd="([a-z0-9_]+)"/gm)];
  const names = new Map([['grok', '']]);
  const out = {};
  for (let found = true; found;) {
    found = false;
    for (const [, parent, child, cmd] of edges) {
      const canonical = cmd === `${parent}__subcmd__${child.replaceAll('-', '__subcmd__')}`;
      if (child === 'help' || !canonical || !names.has(parent) || names.has(cmd)) continue;
      names.set(cmd, `${names.get(parent)} ${child}`.trim());
      found = true;
    }
  }
  for (const [, parent, child] of edges) {
    const name = names.get(parent);
    if (name && child !== 'help') out[name] = [...new Set([...(out[name] ?? []), child])].sort();
  }
  return out;
}

/** `{ worktree: ['create', 'list'] }` -> `['worktree create', 'worktree list']`, sorted. */
export function flattenNested(nested) {
  const out = [];
  for (const [parent, children] of Object.entries(nested ?? {})) {
    for (const child of children ?? []) out.push(`${parent} ${child}`);
  }
  return out.sort();
}

/**
 * Nested subcommands added and removed between the snapshot and the CLI in front of us.
 *
 * Returns null — not an empty diff — when the snapshot has no nested map (it predates this check): "not
 * compared" must not read as "unchanged". A parent whose `--help` could not be read — now, or when the
 * snapshot was taken — is left out of the comparison, so a failed read is never reported as its children
 * being removed (unreadable now) or added (unreadable then). The caller names those parents as not compared.
 * A removed top-level subcommand is reported at both levels: as a subcommand and as each of its children.
 */
export function nestedDiff(wasNested, nowNested, unreadableNow = [], unreadableThen = []) {
  if (!wasNested || typeof wasNested !== 'object') return null;
  const skip = new Set([...(unreadableNow ?? []), ...(unreadableThen ?? [])]);
  const keep = (entry) => !skip.has(entry.split(' ')[0]);
  const was = new Set(flattenNested(wasNested).filter(keep));
  const now = new Set(flattenNested(nowNested).filter(keep));
  return {
    added: [...now].filter((x) => !was.has(x)),
    removed: [...was].filter((x) => !now.has(x)),
  };
}
