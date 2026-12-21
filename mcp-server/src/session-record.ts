/**
 * What one grok run did, read from the session's own record (`updates.jsonl`) — the part this run appended.
 *
 * Why (docs/specs/2026-12-21-oversized-request-and-media-design.md §1.1): a delegation the caller's `timeout_ms` cut
 * returned only a session id — everything grok had read and concluded was lost (101 of 650 recorded calls; 80 of 92
 * timed-out runs had tool calls, messages and reasoning on record). And a run outside a git repository reported
 * `filesChanged: []` even when grok wrote a file there (measured on the v0.2.63 bundle).
 *
 * The record is grok's internal format, not a contract, and grok updates itself — so whatever this cannot recognise is
 * undefined ("could not read"), never an empty list ("did nothing"). Shape MEASURED on grok 1.0.116 (2026-12-21, 407
 * local sessions, 60,090 lines; contract §23): one JSON object per line, `params.update.sessionUpdate` naming the kind;
 * a `tool_call` line carries `toolCallId`, `rawInput` and `_meta["x.ai/tool"]` ({ name, kind, read_only }); its
 * `tool_call_update` lines carry `status` ("completed" | "failed") and `rawOutput`; message and reasoning text arrive as
 * `agent_message_chunk` / `agent_thought_chunk` with `content.text`, each line a whole piece (no two in a row, measured).
 *
 * A leaf module: node built-ins only, so a reader of it does not pull the delegation engine in.
 */
import { constants } from 'node:fs';
import { lstatSync } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { join } from 'node:path';

export const UPDATES_FILE = 'updates.jsonl';
/**
 * The most of the appended part read. MEASURED: one run appended at most 3.20 MB (536 completed runs; 3.14 MB for 92
 * timed out), so this is ten times that. Past it the reader gives up rather than read the end alone — a write and the
 * line that completes it could fall on either side of the cut, and the count would shrink without a word.
 */
export const UPDATES_READ_MAX_BYTES = 32 * 1024 * 1024;

/**
 * The tool kinds (`_meta["x.ai/tool"].kind`) that write a file named in `rawInput`: `write` and `search_replace` (`edit`),
 * both `read_only: false` (measured). The kind decides and only an explicit `read_only: true` vetoes: a grok that dropped the
 * flag would otherwise turn every write into "the record shows no write" — a claim, where the rule is to say less.
 */
const WRITE_KINDS: ReadonlySet<string> = new Set(['write', 'edit']);
/** `rawOutput.type` of a generated image: `ImageGen` (image_gen, measured); image_edit's success shape was not measured. */
const MEDIA_OUTPUT = /^Image/;

export interface MediaFile {
  /** Where grok saved it — inside grok's session folder (measured: `<session>/images/<filename>`). */
  path: string;
  /** Its place in the session folder, e.g. `images/probe.jpg`, when grok named both parts. */
  sessionPath?: string;
}

export interface SessionRecord {
  /** Tool calls the run started (distinct `tool_call` ids). */
  toolCalls: number;
  /**
   * Files grok's own write/edit tools changed, each once, in the order they completed. Files a shell command, an MCP tool or
   * a sub-agent wrote are not in it — those calls name no file here.
   */
  writes: string[];
  media: MediaFile[];
  /** The last message the model wrote in the run. Absent when it wrote none. */
  lastMessage?: string;
  /** Every reasoning summary of the run, in order, a blank line between. Absent when there was none. */
  reasoning?: string;
}

// As readExactly (delegate.ts): no blocking open of a FIFO, no following a link — win32 has neither flag.
const READ_FLAGS = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOFOLLOW ?? 0);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** `started`: its `tool_call` line is in the part read — an update also carries `rawInput` and the meta (measured). */
interface Call { meta?: Obj; rawInput?: Obj; completed: boolean; started: boolean }

/** The record of the lines given, or undefined when not one of them is a session update this reader knows. */
export function parseSessionRecord(text: string): SessionRecord | undefined {
  const calls = new Map<string, Call>();
  let anonymous = 0;
  let recognised = 0;
  const writes: string[] = [];
  const media: MediaFile[] = [];
  const messages: string[] = [];
  const thoughts: string[] = [];
  let previous: string | undefined;

  const callOf = (id: string): Call => {
    let c = calls.get(id);
    if (!c) { c = { completed: false, started: false }; calls.set(id, c); }
    return c;
  };
  const complete = (c: Call, rawOutput: unknown) => {
    if (c.completed) return;
    c.completed = true;
    const tool = c.meta;
    if (tool && tool.read_only !== true && WRITE_KINDS.has(str(tool.kind) ?? '')) {
      const path = str(c.rawInput?.file_path) ?? str(c.rawInput?.target_file);
      if (path !== undefined && !writes.includes(path)) writes.push(path);
    }
    if (isObj(rawOutput) && MEDIA_OUTPUT.test(str(rawOutput.type) ?? '')) {
      const path = str(rawOutput.path);
      if (path !== undefined && !media.some((m) => m.path === path)) {
        const folder = str(rawOutput.session_folder);
        const name = str(rawOutput.filename);
        media.push(folder !== undefined && name !== undefined ? { path, sessionPath: `${folder}/${name}` } : { path });
      }
    }
  };

  for (const raw of text.split('\n')) {
    const lineText = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (lineText === '') continue;
    let update: Obj | undefined;
    try {
      const entry: unknown = JSON.parse(lineText);
      const params = isObj(entry) ? entry.params : undefined;
      update = isObj(params) && isObj(params.update) ? params.update : undefined;
    } catch { update = undefined; }
    const kind = update ? str(update.sessionUpdate) : undefined;
    if (!update || kind === undefined) { previous = undefined; continue; }
    recognised += 1;
    const id = str(update.toolCallId);
    const toolMeta = isObj(update._meta) && isObj(update._meta['x.ai/tool']) ? update._meta['x.ai/tool'] : undefined;
    if (kind === 'tool_call') {
      if (id === undefined) anonymous += 1;
      const c: Call = id === undefined ? { completed: false, started: false } : callOf(id);
      c.started = true;
      c.meta ??= toolMeta;
      if (isObj(update.rawInput)) c.rawInput ??= update.rawInput;
      if (update.status === 'completed') complete(c, update.rawOutput);
    } else if (kind === 'tool_call_update' && id !== undefined) {
      const c = callOf(id);
      c.meta ??= toolMeta;
      if (isObj(update.rawInput)) c.rawInput ??= update.rawInput;
      if (update.status === 'completed') complete(c, update.rawOutput);
    } else if (kind === 'agent_message_chunk' || kind === 'agent_thought_chunk') {
      const piece = isObj(update.content) ? str(update.content.text) : undefined;
      if (piece !== undefined) {
        const into = kind === 'agent_message_chunk' ? messages : thoughts;
        // A grok that streams a message in several chunks writes them in a row: one piece of text.
        if (previous === kind && into.length > 0) into[into.length - 1] += piece;
        else into.push(piece);
      }
    }
    previous = kind;
  }
  if (recognised === 0) return undefined;
  // Ids seen only on updates (their tool_call line fell before this run's part) are not this run's calls to count.
  let started = anonymous;
  for (const c of calls.values()) if (c.started) started += 1;
  const record: SessionRecord = { toolCalls: started, writes, media };
  const last = messages.length > 0 ? messages[messages.length - 1] : '';
  if (last !== '') record.lastMessage = last;
  const reasoning = thoughts.filter((t) => t !== '').join('\n\n');
  if (reasoning !== '') record.reasoning = reasoning;
  return record;
}

/** The record's size before the spawn — where this run's part starts. 0 when there is none yet, or it is no regular file. */
export function updatesSize(folder: string): number {
  try {
    const st = lstatSync(join(folder, UPDATES_FILE));
    return st.isFile() ? st.size : 0;
  } catch {
    return 0;
  }
}

/**
 * The record of what was appended to `<folder>/updates.jsonl` after `fromByte`. undefined — "could not read", never "did
 * nothing" — when the file is missing or not a regular file, nothing was appended, it shrank since, `fromByte` does not
 * start a line (the file was rewritten, or a fork copied a different history — contract §23), more than `maxBytes` was
 * appended, or no line of it is a session update this reader knows.
 */
export async function readSessionRecord(
  folder: string, fromByte: number, maxBytes: number = UPDATES_READ_MAX_BYTES,
): Promise<SessionRecord | undefined> {
  const path = join(folder, UPDATES_FILE);
  try {
    if (!(await lstat(path)).isFile()) return undefined;
    const fh = await open(path, READ_FLAGS);
    try {
      const st = await fh.stat();
      if (!st.isFile() || st.size <= fromByte || st.size - fromByte > maxBytes) return undefined;
      const read = async (start: number, length: number): Promise<Buffer> => {
        const buf = Buffer.alloc(length);
        let got = 0;
        while (got < length) {
          const { bytesRead } = await fh.read(buf, got, length - got, start + got);
          if (bytesRead === 0) break;
          got += bytesRead;
        }
        return buf.subarray(0, got);
      };
      if (fromByte > 0 && (await read(fromByte - 1, 1))[0] !== 0x0a) return undefined;
      return parseSessionRecord((await read(fromByte, st.size - fromByte)).toString('utf8'));
    } finally {
      await fh.close();
    }
  } catch {
    return undefined;
  }
}
