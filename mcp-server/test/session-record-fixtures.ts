/*
 * Lines in the shape grok 1.0.116 writes to a session's updates.jsonl (MEASURED 2026-12-21: 407 local sessions, 60,090
 * lines, and a run against a loopback fake model — docs/specs/grok-cli-contract.md §23). Built here rather than copied,
 * because the real files carry the maintainer's paths.
 */
export const SID = '11111111-2222-4333-8444-555555555555';
export const line = (update: Record<string, unknown>, method = 'session/update', sessionId = SID) =>
  JSON.stringify({ timestamp: 1797855185, timestamp_us: 1797855185288296, method, params: { sessionId, update, _meta: { totalTokens: 15 } } });
export const meta = (name: string, kind: string, readOnly: boolean) =>
  ({ 'x.ai/tool': { version: 1, name, kind, namespace: 'grok_build', label: name, read_only: readOnly } });
export const toolCall = (id: string, name: string, kind: string, readOnly: boolean, rawInput: Record<string, unknown>) =>
  line({ sessionUpdate: 'tool_call', toolCallId: id, title: name, rawInput, _meta: meta(name, kind, readOnly) });
export const progress = (id: string, path: string) =>
  line({ sessionUpdate: 'tool_call_update', toolCallId: id, kind: 'edit', title: `Write \`${path}\``, locations: [{ path }] });
export const finished = (id: string, status: 'completed' | 'failed', rawOutput: Record<string, unknown> = { type: 'SearchReplace' }) =>
  line({ sessionUpdate: 'tool_call_update', toolCallId: id, status, rawOutput });
export const thought = (text: string) => line({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text } });
export const message = (text: string) => line({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });
export const user = (text: string) => line({ sessionUpdate: 'user_message_chunk', content: { type: 'text', text } });
export const hook = () => line({ sessionUpdate: 'hook_annotation', message: 'Hooks loaded with 1 error.', kind: 'load_errors' }, '_x.ai/session/update');
/** A completed write of `path` by grok's `write` tool, as three lines: the call, its progress, its completion. */
export const wrote = (id: string, path: string) =>
  [toolCall(id, 'write', 'write', false, { file_path: path, content: 'x' }), progress(id, path), finished(id, 'completed')].join('\n');
