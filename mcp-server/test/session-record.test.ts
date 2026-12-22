import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseSessionRecord, readSessionRecord, updatesSize, UPDATES_FILE, UPDATES_READ_MAX_BYTES,
} from '../src/session-record.js';

import { line, meta, toolCall, progress, finished, thought, message, user, hook, wrote } from './session-record-fixtures.js';

const A = 'C:\\work\\proj\\notes.md';
const B = 'C:\\work\\proj\\verdict.md';

describe('parseSessionRecord — what one run did, from the lines it appended', () => {
  it('counts tool calls, lists completed writes and edits once each, and keeps the last message and every thought', () => {
    const text = [
      hook(),
      user('Check the claim.'),
      thought('Thought 1: reading.'),
      message('FINDING 1: the first file supports it.'),
      toolCall('call_1', 'write', 'write', false, { file_path: A, content: 'x' }),
      progress('call_1', A),
      finished('call_1', 'completed'),
      toolCall('call_2', 'read_file', 'read', true, { target_file: B }),
      finished('call_2', 'completed', { type: 'ReadFile' }),
      toolCall('call_3', 'search_replace', 'edit', false, { file_path: A, old_string: 'x', new_string: 'y' }),
      finished('call_3', 'completed'),
      toolCall('call_4', 'search_replace', 'edit', false, { file_path: B, old_string: 'q', new_string: 'r' }),
      finished('call_4', 'failed', { type: 'SearchReplace', NoMatchesFound: {} }),
      toolCall('call_5', 'run_terminal_command', 'execute', false, { command: 'echo hi > out.txt' }),
      finished('call_5', 'completed', { type: 'Bash' }),
      thought('Thought 2: still reading.'),
      message('FINDING 2: the second file too.'),
      toolCall('call_6', 'list_dir', 'list', true, { target_directory: 'C:\\work\\proj' }),
    ].join('\n');
    const r = parseSessionRecord(text);
    expect(r).toEqual({
      toolCalls: 6,
      writes: [A],
      media: [],
      lastMessage: 'FINDING 2: the second file too.',
      reasoning: 'Thought 1: reading.\n\nThought 2: still reading.',
    });
  });

  it('takes a write whose tool_call line has no path from target_file, and a later grok\'s meta from its first update', () => {
    const text = [
      line({ sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'write', rawInput: { target_file: B } }),
      line({ sessionUpdate: 'tool_call_update', toolCallId: 'c1', _meta: meta('write', 'write', false) }),
      finished('c1', 'completed'),
    ].join('\n');
    expect(parseSessionRecord(text)?.writes).toEqual([B]);
  });

  it('counts only calls whose tool_call line is in the part read — an update carries rawInput and meta too (measured)', () => {
    const text = [
      line({ sessionUpdate: 'tool_call_update', toolCallId: 'earlier', kind: 'edit', rawInput: { variant: 'Write', file_path: B },
        _meta: meta('write', 'write', false) }),
      finished('earlier', 'completed'),
      message('done'),
    ].join('\n');
    // The completion of an earlier run's write still names its file: the write completed in this part. It is not a call this run started.
    expect(parseSessionRecord(text)).toMatchObject({ toolCalls: 0, writes: [B] });
  });

  // Mutation floor (v0.2.64): the kind decides, an explicit read_only: true vetoes, and a file_path on another kind of call
  // (an MCP tool, a sub-agent, the shell) names no write — grok's record does not say that call wrote it.
  it('the write/edit kind decides: a missing read_only still writes, read_only: true does not, other kinds never do', () => {
    const noFlag = { 'x.ai/tool': { version: 1, name: 'write', kind: 'write', namespace: 'grok_build', label: 'write' } };
    const text = [
      line({ sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'write', rawInput: { file_path: A }, _meta: noFlag }),
      finished('c1', 'completed'),
      toolCall('c2', 'search_replace', 'edit', true, { file_path: B }),
      finished('c2', 'completed'),
      toolCall('c3', 'use_tool', 'mcp', false, { file_path: B, tool: 'fs_write' }),
      finished('c3', 'completed', { type: 'UseTool' }),
      toolCall('c4', 'spawn_subagent', 'task', false, { file_path: B, prompt: 'write it' }),
      finished('c4', 'completed', { type: 'Task' }),
      toolCall('c5', 'run_terminal_command', 'execute', false, { file_path: B, command: 'echo > b' }),
      finished('c5', 'completed', { type: 'Bash' }),
    ].join('\n');
    expect(parseSessionRecord(text)).toMatchObject({ toolCalls: 5, writes: [A] });
  });

  it('does not count a write that never completed (the run was cut before it finished)', () => {
    const text = [toolCall('c1', 'write', 'write', false, { file_path: A }), progress('c1', A)].join('\n');
    expect(parseSessionRecord(text)).toMatchObject({ toolCalls: 1, writes: [] });
  });

  it('lists a generated image by its path and its place in the session folder (grok 1.0.116 image_gen)', () => {
    const path = 'C:\\Users\\u\\.grok\\sessions\\enc\\sid\\images\\probe.jpg';
    const text = [
      toolCall('c1', 'image_gen', 'image_gen', false, { prompt: 'a red circle', filename: 'probe.jpg' }),
      finished('c1', 'completed', { type: 'ImageGen', path, filename: 'probe.jpg', session_folder: 'images' }),
      toolCall('c2', 'image_gen', 'image_gen', false, { prompt: 'again', filename: 'x.jpg' }),
      finished('c2', 'failed', { type: 'ImageGen' }),
    ].join('\n');
    expect(parseSessionRecord(text)).toMatchObject({ writes: [], media: [{ path, sessionPath: 'images/probe.jpg' }] });
  });

  it('joins consecutive message chunks into one message (a grok that streams them) and keeps only the last group', () => {
    const text = [message('old'), thought('t'), message('Hel'), message('lo')].join('\n');
    expect(parseSessionRecord(text)?.lastMessage).toBe('Hello');
    // A CRLF file's blank line is blank too: read as a broken line, it split the message and only "lo" was kept.
    expect(parseSessionRecord([message('Hel'), '', message('lo')].join('\r\n'))?.lastMessage).toBe('Hello');
  });

  it('skips a broken line, a cut last line, a CRLF ending and a line it does not know, and reads the rest', () => {
    const text = `${message('one')}\r\n{"not json\n${JSON.stringify({ hello: 'world' })}\n${message('two')}\n${message('thr').slice(0, 40)}`;
    expect(parseSessionRecord(text)).toMatchObject({ toolCalls: 0, lastMessage: 'two' });
  });

  it('recognises nothing → undefined, never an empty record', () => {
    expect(parseSessionRecord('')).toBeUndefined();
    expect(parseSessionRecord('\n\n')).toBeUndefined();
    expect(parseSessionRecord('{"a":1}\nnot json\n{"params":{"update":{"sessionUpdate":7}}}')).toBeUndefined();
  });

  it('leaves out a message or reasoning it never saw (absent, not empty)', () => {
    const r = parseSessionRecord(user('Check.'));
    expect(r).toEqual({ toolCalls: 0, writes: [], media: [] });
  });
});

describe('readSessionRecord — only what this run appended, from a regular file, under a cap', () => {
  const root = mkdtempSync(join(tmpdir(), 'session-record-'));
  afterAll(() => { rmSync(root, { recursive: true, force: true }); });
  let n = 0;
  const folder = () => { const f = join(root, `s${n += 1}`); mkdirSync(f); return f; };

  it('reads from the size before the spawn, so an earlier turn of a resumed session is not this run\'s', async () => {
    const f = folder();
    writeFileSync(join(f, UPDATES_FILE), `${toolCall('old', 'write', 'write', false, { file_path: B })}\n${finished('old', 'completed')}\n`);
    const from = updatesSize(f);
    appendFileSync(join(f, UPDATES_FILE), `${toolCall('new', 'write', 'write', false, { file_path: A })}\n${finished('new', 'completed')}\n`);
    expect(await readSessionRecord(f, from)).toMatchObject({ toolCalls: 1, writes: [A] });
    expect(await readSessionRecord(f, 0)).toMatchObject({ toolCalls: 2, writes: [B, A] });
  });

  it('size before the spawn is 0 when there is no file yet, or it is not a regular file', () => {
    const f = folder();
    expect(updatesSize(f)).toBe(0);
    mkdirSync(join(f, UPDATES_FILE));
    expect(updatesSize(f)).toBe(0);
    expect(updatesSize(join(root, 'missing'))).toBe(0);
  });

  it('cannot read → undefined: no file, a folder by that name, nothing appended, a file that shrank, a start inside a line', async () => {
    const f = folder();
    expect(await readSessionRecord(f, 0)).toBeUndefined();
    const g = folder();
    mkdirSync(join(g, UPDATES_FILE));
    expect(await readSessionRecord(g, 0)).toBeUndefined();
    const h = folder();
    writeFileSync(join(h, UPDATES_FILE), `${message('earlier')}\n`);
    expect(await readSessionRecord(h, updatesSize(h))).toBeUndefined(); // nothing appended: unknown, not "did nothing"
    expect(await readSessionRecord(h, updatesSize(h) + 10)).toBeUndefined(); // shrank (rewritten) since
    expect(await readSessionRecord(h, 5)).toBeUndefined(); // byte 5 does not start a line
    // Mutation floor (v0.2.64): with whole lines after the cut one, a start inside a line still reads nothing — the lines
    // after it would parse, and could be another run's.
    const k = folder();
    writeFileSync(join(k, UPDATES_FILE), `${message('earlier')}\n${wrote('c9', A)}\n${message('later')}\n`);
    expect(await readSessionRecord(k, 0)).toMatchObject({ writes: [A], lastMessage: 'later' });
    expect(await readSessionRecord(k, 5)).toBeUndefined();
  });

  it('a link by that name is not grok\'s file', async (ctx) => {
    const f = folder();
    const target = join(root, `target-${n}.jsonl`);
    writeFileSync(target, `${message('linked')}\n`);
    try { symlinkSync(target, join(f, UPDATES_FILE)); } catch { ctx.skip(); return; }
    expect(await readSessionRecord(f, 0)).toBeUndefined();
  });

  it('more appended than the cap → undefined, never the end alone (a write and its completion could be split)', async () => {
    const f = folder();
    writeFileSync(join(f, UPDATES_FILE), `${message('m'.repeat(200))}\n${thought('t')}\n${message('end')}\n`);
    expect(await readSessionRecord(f, 0, 100)).toBeUndefined();
    expect(await readSessionRecord(f, 0, 10_000)).toMatchObject({ lastMessage: 'end' });
    expect(UPDATES_READ_MAX_BYTES).toBe(32 * 1024 * 1024);
  });
});
