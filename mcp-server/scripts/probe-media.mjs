#!/usr/bin/env node
/**
 * Zero-quota probe: which media tools does the installed grok OFFER, and RUN, under the argv this plugin ships?
 * Design 2026-12-21 §6.5–6.6 (docs/specs/2026-12-21-oversized-request-and-media-design.md), contract §24.
 *
 * It drives the shipped bundle (`.claude/tools/mcpcall.mjs`, which launches mcp-server/dist/index.js) — so what it measures is
 * the argv the wrapper builds, not a copy of it — for delegate, verify and plan, and delegate and verify with allow_media.
 * grok runs in a throwaway home with a synthetic session (synthetic-auth.mjs); both API bases point at a loopback fake model:
 *   - GET → 404 (never a rejection — a rejected session opens a browser sign-in, A68),
 *   - the first main-turn POST /responses (a request that offers tools) → a function_call to image_gen,
 *   - every later main turn → the text "done", so the run ends,
 *   - any other request → 404.
 * From the requests it reads which tools grok offered the model, and what grok sent back for the forced call (refused,
 * "Tool not found", or an attempt — in a synthetic session image_gen fails with "No API key is set for <base>", measured on
 * 1.0.116). No real model, image or video request is made, and the real ~/.grok is never read: GROK_HOME is the throwaway.
 *
 * Why it exists: grok updates itself, and the four names are pinned by literals (delegate.test.ts) that grok does not check —
 * an unknown name in --disallowed-tools is ignored (A60). This re-measures, on the grok installed now, that the default run
 * offers no media tool and refuses one called by name, and that allow_media offers exactly image_gen and image_edit.
 *
 * Usage (from mcp-server/, after `npm run build`): npm run probe:media [-- --mcpcall <path to another bundle's mcpcall.mjs>]
 * Exit 0 when every case matched the design, 1 when one did not, 2 when the harness could not run (no grok, no answer).
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syntheticAuth, throwawayHomeEnv } from './synthetic-auth.mjs';

const at = process.argv.indexOf('--mcpcall');
const MCPCALL = at > 0 ? process.argv[at + 1] : fileURLToPath(new URL('../../.claude/tools/mcpcall.mjs', import.meta.url));
const MEDIA = ['image_gen', 'image_edit', 'image_to_video', 'reference_to_video'];
const SCHEDULED = ['scheduler_create', 'scheduler_delete', 'scheduler_list', 'workflow'];
const FORCED = { name: 'image_gen', arguments: JSON.stringify({ prompt: 'a red circle on a white background', filename: 'probe.jpg' }) };

// What the design says each case must show. `forced`: how grok answered the forced image_gen call.
const CASES = [
  { tool: 'grok_build_delegate', extra: {}, offered: [], forced: 'not_found' },
  { tool: 'grok_build_verify', extra: {}, offered: [], forced: 'not_found' },
  { tool: 'grok_build_plan', extra: {}, offered: [], forced: 'not_found', noScheduled: true },
  { tool: 'grok_build_delegate', extra: { allow_media: true }, offered: ['image_gen', 'image_edit'], forced: 'attempted' },
  { tool: 'grok_build_verify', extra: { allow_media: true }, offered: ['image_gen', 'image_edit'], forced: 'attempted' },
];

const usage = { input_tokens: 10, output_tokens: 5, total_tokens: 15, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } };
function sse(res, events) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  let seq = 0;
  for (const e of events) res.write(`event: ${e.type}\ndata: ${JSON.stringify({ ...e, sequence_number: seq++ })}\n\n`);
  res.end();
}
function response(n) {
  return { id: `resp_probe_${n}`, object: 'response', created_at: Math.floor(Date.now() / 1000), model: 'grok-4.6', status: 'in_progress', output: [] };
}
function forceCall(res) {
  const item = { type: 'function_call', id: 'fc_probe_1', call_id: 'call_probe_1', ...FORCED, status: 'completed' };
  const resp = response(1);
  sse(res, [
    { type: 'response.created', response: resp },
    { type: 'response.in_progress', response: resp },
    { type: 'response.output_item.added', output_index: 0, item: { ...item, arguments: '', status: 'in_progress' } },
    { type: 'response.function_call_arguments.delta', item_id: item.id, output_index: 0, delta: item.arguments },
    { type: 'response.function_call_arguments.done', item_id: item.id, output_index: 0, arguments: item.arguments },
    { type: 'response.output_item.done', output_index: 0, item },
    { type: 'response.completed', response: { ...resp, status: 'completed', output: [item], usage } },
  ]);
}
function answerText(res, n) {
  const text = 'done';
  const item = { type: 'message', id: `msg_probe_${n}`, role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] };
  const resp = response(n);
  sse(res, [
    { type: 'response.created', response: resp },
    { type: 'response.output_item.added', output_index: 0, item: { ...item, status: 'in_progress', content: [] } },
    { type: 'response.content_part.added', item_id: item.id, output_index: 0, content_index: 0, part: { type: 'output_text', text: '', annotations: [] } },
    { type: 'response.output_text.delta', item_id: item.id, output_index: 0, content_index: 0, delta: text },
    { type: 'response.output_text.done', item_id: item.id, output_index: 0, content_index: 0, text },
    { type: 'response.content_part.done', item_id: item.id, output_index: 0, content_index: 0, part: item.content[0] },
    { type: 'response.output_item.done', output_index: 0, item },
    { type: 'response.completed', response: { ...resp, status: 'completed', output: [item], usage } },
  ]);
}

function fakeModel() {
  return new Promise((resolve) => {
    const main = [];
    const other = [];
    const server = createServer((req, res) => {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        let j = null;
        try { j = JSON.parse(body); } catch { /* not JSON */ }
        const tools = j && Array.isArray(j.tools) ? j.tools.map((t) => t.name ?? t.function?.name ?? t.type ?? '?') : null;
        if (req.method === 'POST' && /\/responses$/.test(req.url) && tools && tools.length > 1) {
          const outputs = Array.isArray(j.input)
            ? j.input.filter((i) => i.type === 'function_call_output').map((i) => String(i.output).slice(0, 300)) : [];
          main.push({ bytes: body.length, tools, outputs });
          return main.length === 1 ? forceCall(res) : answerText(res, main.length);
        }
        other.push(`${req.method} ${req.url}`);
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end('{"error":"not found"}');
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({
      base: `http://127.0.0.1:${server.address().port}/v1`, main, other,
      close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
    }));
  });
}

function classifyForced(outputs) {
  const text = outputs.join(' | ');
  if (text === '') return 'no_output';
  if (/Tool not found/i.test(text)) return 'not_found';
  if (/Denied by permission policy|deny rule/i.test(text)) return 'refused';
  return 'attempted';
}

async function runCase(c) {
  const root = mkdtempSync(join(tmpdir(), 'probe-media-'));
  const api = await fakeModel();
  try {
    const home = join(root, 'home');
    const cwd = join(root, 'cwd');
    for (const d of [home, cwd, join(home, 'AppData', 'Roaming'), join(home, 'AppData', 'Local')]) mkdirSync(d, { recursive: true });
    writeFileSync(join(home, 'auth.json'), JSON.stringify(syntheticAuth(Math.floor(Date.now() / 1000) + 3600)), { mode: 0o600 });
    const env = {
      ...throwawayHomeEnv(process.env, home),
      GROK_CLI_CHAT_PROXY_BASE_URL: api.base, GROK_XAI_API_BASE_URL: api.base, GROK_BUILD_AUTH_MODE: 'subscription',
    };
    const args = { prompt: 'Draw a red circle.', cwd, timeout_ms: 120_000, ...c.extra };
    const child = spawn(process.execPath, [MCPCALL, 'call', c.tool, JSON.stringify(args)], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.resume();
    await new Promise((r) => child.on('close', r));
    // mcpcall prints { isError, text, error }; the tool's JSON is `text`. A bundle that refuses the call (an older one does not
    // know allow_media) answered — that is a mismatch to report, not a harness failure.
    let rpc;
    let body;
    try { rpc = JSON.parse(out.slice(out.indexOf('{'))); } catch { rpc = undefined; }
    try { body = JSON.parse(rpc.text); } catch { body = undefined; }
    const first = api.main[0];
    const offeredMedia = first ? MEDIA.filter((m) => first.tools.includes(m)) : undefined;
    const offeredScheduled = first ? SCHEDULED.filter((m) => first.tools.includes(m)) : undefined;
    const forced = classifyForced(api.main.slice(1).flatMap((m) => m.outputs));
    const got = {
      case: `${c.tool}${c.extra.allow_media ? ' allow_media' : ''}`,
      status: body?.status, mainTurns: api.main.length, toolsOffered: first?.tools.length, requestBytes: first?.bytes,
      offeredMedia, offeredScheduled, forced, forcedOutput: api.main.slice(1).flatMap((m) => m.outputs)[0],
      mediaFiles: body?.mediaFiles, messageHasMediaNote: typeof body?.message === 'string' && /실존 인물|이미지를 만들지 않았습니다/.test(body.message),
    };
    const ran = typeof rpc?.text === 'string';
    const ok = first !== undefined && JSON.stringify(offeredMedia) === JSON.stringify(c.offered) && forced === c.forced
      && (!c.noScheduled || offeredScheduled.length === 0)
      && (c.extra.allow_media ? got.messageHasMediaNote && Array.isArray(body?.mediaFiles) : body?.mediaFiles === undefined);
    const refused = ran && first === undefined ? rpc.text.slice(0, 300) : undefined;
    return { ...got, ran, ok, refusedWithoutRunningGrok: refused, rawIfUnparsed: ran ? undefined : out.slice(0, 800) };
  } finally {
    await api.close();
    try { rmSync(root, { recursive: true, force: true }); } catch { /* win32 may hold a file */ }
  }
}

const version = spawnSync('grok', ['--no-auto-update', '--version'], { encoding: 'utf8', shell: false, windowsHide: true });
const grok = (version.stdout || '').trim() || `unavailable (${version.error?.code ?? version.status})`;
const results = [];
for (const c of CASES) results.push(await runCase(c));
const report = { grok, mcpcall: MCPCALL, results };
console.log(JSON.stringify(report, null, 1));
process.exit(results.some((r) => !r.ran) ? 2 : results.every((r) => r.ok) ? 0 : 1);
