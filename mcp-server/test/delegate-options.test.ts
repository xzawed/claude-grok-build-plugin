// Bundle 6 of the residual plan's second order (docs/specs/2026-11-29-delegate-options-design.md): --disable-web-search on
// delegate/verify, verify's fixed --json-schema, and --fork-session. The grok facts these tests pin were MEASURED
// 2026-11-29 on grok 1.0.13, 1.0.30 and 1.0.92 (win32, quota 0 — a mock chat-completions model with its own fake key, a
// synthetic session in a throwaway GROK_HOME, both API bases on a 404 loopback):
// - --disable-web-search removed web_search from the tools offered (26 -> 25 on 1.0.92), and a web_search call the model
//   made anyway came back "Tool not found: web_search" with no Responses API request;
// - --json-schema went out as response_format json_schema (strict); the envelope carried structuredOutput, or
//   structuredOutput: null with structuredOutputError, and grok asked the model no second time;
// - --resume <id> --fork-session ran under a new id and left the original session's files untouched; with --session-id
//   beside it grok took that id; --session-id on a plain resume exited 1.
import { describe, expect, it } from 'vitest';
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  runDelegate, VERIFY_OUTPUT_SCHEMA, VERIFY_PROMPT_SUFFIX, readVerifyReport, renderVerifyReport, ARGV_PROMPT_LIMIT_WIN32_UNITS,
  NO_COMMIT_PROMPT_SUFFIX, VERIFY_ERROR_MAX_CHARS, VERIFY_ERROR_MESSAGE_CHARS, capText, type SpawnFn, type DelegateDeps,
} from '../src/delegate.js';
import { parseGrokResult } from '../src/grok-result.js';
import type { DelegateInput } from '../src/types.js';

const emptyIndex = { listSessionDirs: () => [], sessionDirHasId: () => false };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Over = Partial<DelegateInput> & Record<string, unknown>;

async function run(over: Over, stdout = JSON.stringify({ text: 'done', stopReason: 'end_turn' }), extra: Partial<DelegateDeps> = {}) {
  let args: string[] = [];
  let spawned = 0;
  const spawn: SpawnFn = async (a) => {
    spawned += 1;
    args = a;
    return { code: 0, stdout, stderr: '', timedOut: false };
  };
  const result = await runDelegate('subscription', { prompt: 'x', cwd: '/tmp/proj', ...over } as DelegateInput, {
    spawn, dirExists: () => true, gitChangedFiles: () => [], sessionsIndex: emptyIndex, ...extra,
  });
  return { result, args, spawned };
}

const valueAfter = (args: string[], flag: string) => {
  const i = args.indexOf(flag);
  return i < 0 ? undefined : args[i + 1];
};

describe('disable_web_search → --disable-web-search', () => {
  it('passes the flag once when true, on a delegation and on a verification', async () => {
    for (const over of [{ disableWebSearch: true }, { disableWebSearch: true, check: true }]) {
      const { args } = await run(over);
      expect(args.filter((a) => a === '--disable-web-search')).toHaveLength(1);
    }
  });

  it('leaves argv as it was when false or absent', async () => {
    const base = (await run({})).args;
    for (const over of [{}, { disableWebSearch: false }]) {
      const { args } = await run(over);
      expect(args).not.toContain('--disable-web-search');
      // Same argv apart from the minted session id.
      expect(args.filter((a) => !UUID_V4.test(a))).toEqual(base.filter((a) => !UUID_V4.test(a)));
    }
  });

  it('refuses a non-boolean without spawning (runDelegate is also called directly, not only through the schema)', async () => {
    const { result, spawned } = await run({ disableWebSearch: 'yes' as unknown as boolean });
    expect(result.status).toBe('grok_error');
    expect(result.message).toMatch(/disable_web_search/);
    expect(spawned).toBe(0);
  });
});

describe('verify passes VERIFY_OUTPUT_SCHEMA as --json-schema', () => {
  it('every verify run carries the fixed schema as one argument', async () => {
    for (const over of [{ check: true }, { check: true, resumeSessionId: 'sess-1' }, { check: true, continueSession: true }]) {
      const { args } = await run(over);
      expect(args.filter((a) => a === '--json-schema')).toHaveLength(1);
      expect(JSON.parse(valueAfter(args, '--json-schema')!)).toEqual(VERIFY_OUTPUT_SCHEMA);
    }
  });

  it('a delegation and a plan carry no schema', async () => {
    for (const over of [{}, { plan: true }]) {
      expect((await run(over)).args).not.toContain('--json-schema');
    }
  });

  it('the schema is strict-shaped: every object closed, every property required', () => {
    expect(VERIFY_OUTPUT_SCHEMA.type).toBe('object'); // or the walk below checks nothing
    const walk = (s: Record<string, unknown>): void => {
      if (s.type === 'object') {
        expect(s.additionalProperties).toBe(false);
        const props = s.properties as Record<string, Record<string, unknown>>;
        expect([...(s.required as string[])].sort()).toEqual(Object.keys(props).sort());
        Object.values(props).forEach(walk);
      }
      if (s.type === 'array') walk(s.items as Record<string, unknown>);
    };
    walk(VERIFY_OUTPUT_SCHEMA as unknown as Record<string, unknown>);
  });

  it('the suffix names the fields and still ends on "Do not commit" (A32)', () => {
    for (const field of ['summary', 'checklist', 'remainingRisks', 'pass|fail|not_run']) expect(VERIFY_PROMPT_SUFFIX).toContain(field);
    expect(VERIFY_PROMPT_SUFFIX.trim().split('\n').at(-1)).toMatch(/^Do not commit\./);
  });

  // A39 sized the win32 prompt limit for an all-quote prompt (each `"` becomes `\"`) plus grok's other arguments; the schema
  // is a long argument of its own. The whole command line of a verify run at that limit, with every option filled, must
  // still fit in 32,767 UTF-16 units. Quoting as Node's win32 spawn does it (libuv quote_cmd_arg).
  it('a verify run at the win32 prompt limit, every option filled, still fits one command line', async () => {
    const quote = (a: string): string => {
      if (a.length > 0 && !/[\s"]/.test(a)) return a;
      let out = '"';
      let slashes = 0;
      for (const ch of a) {
        if (ch === '\\') { slashes += 1; continue; }
        if (ch === '"') { out += '\\'.repeat(slashes * 2 + 1) + '"'; slashes = 0; continue; }
        out += '\\'.repeat(slashes) + ch;
        slashes = 0;
      }
      return out + '\\'.repeat(slashes * 2) + '"';
    };
    const suffixLength = VERIFY_PROMPT_SUFFIX.length;
    const prompt = '"'.repeat(ARGV_PROMPT_LIMIT_WIN32_UNITS - suffixLength);
    // Absolute on the host running the test (a C:\ path is not absolute on Linux CI, and the run would be refused first).
    const longCwd = (process.platform === 'win32' ? 'C:\\' : '/') + 'd'.repeat(240);
    const { args } = await run({
      check: true, prompt, cwd: longCwd, resumeSessionId: 'a'.repeat(128), forkSession: true, disableWebSearch: true,
      model: 'm'.repeat(128), effort: 'e'.repeat(128), sandbox: 's'.repeat(128), maxTurns: 999999,
    });
    expect(args.some((a) => a.startsWith('--single='))).toBe(true);
    const exe = 'C:\\Users\\' + 'u'.repeat(64) + '\\.grok\\bin\\grok.exe';
    const line = [exe, ...args].map(quote).join(' ');
    expect(line.length).toBeLessThan(32_767);
  });
});

describe('a completed verify run carries its checklist as fields', () => {
  // The structuredOutput a real verify run returned (2026-11-29, grok 1.0.92, grok-4.7-build, through this bundle — the
  // design's measurement 1). That run's envelope text held three JSON objects: two progress notes and this final answer.
  const report = {
    summary: 'Created hello.txt in this folder. Its content is the two letters ok. No other files were changed.',
    checklist: [
      { item: 'Re-read hello.txt', result: 'pass', note: 'The file is one line and the line is ok.' },
      { item: 'Run project tests or typecheck', result: 'not_run', note: 'This folder has only hello.txt. There is no test suite or typecheck config.' },
    ],
    remainingRisks: [],
  };
  const stackedText = '{"summary":"Creating hello.txt…","checklist":[],"remainingRisks":[]}\n\n{"summary":"Wrote hello.txt…","checklist":[],"remainingRisks":[]}\n\n'
    + JSON.stringify(report);
  const envelope = (over: Record<string, unknown>) => JSON.stringify({ text: stackedText, stopReason: 'end_turn', ...over });

  it('structuredOutput in the schema shape becomes verification, and summary is that answer as text', async () => {
    const { result } = await run({ check: true }, envelope({ structuredOutput: report }));
    expect(result.status).toBe('completed');
    expect(result.verification).toEqual(report);
    expect(result.verificationError).toBeUndefined();
    expect(result.summary).toBe([
      'Created hello.txt in this folder. Its content is the two letters ok. No other files were changed.',
      '',
      'Verification checklist:',
      '- [pass] Re-read hello.txt — The file is one line and the line is ok.',
      '- [not_run] Run project tests or typecheck — This folder has only hello.txt. There is no test suite or typecheck config.',
      'Remaining risks: none',
    ].join('\n'));
    expect(result.summary).not.toContain('{"summary"');
    expect(result.message).toBeUndefined();
  });

  it('renderVerifyReport lists the risks, and says so when the checklist is empty', () => {
    const text = renderVerifyReport({ summary: 'S', checklist: [], remainingRisks: ['a', 'b'] });
    expect(text).toBe(['S', '', 'Verification checklist:', '- (none)', 'Remaining risks:', '- a', '- b'].join('\n'));
  });

  it('when the answer could not be read, summary is grok\'s own text as it came', async () => {
    const { result } = await run({ check: true }, envelope({ structuredOutput: null, structuredOutputError: 'model output was not valid JSON' }));
    expect(result.summary).toBe(stackedText);
  });

  it('grok\'s structuredOutputError becomes verificationError and a message; the run is still completed', async () => {
    const err = 'output does not match the required schema: "maybe" is not one of ["pass","fail","not_run"]';
    const { result } = await run({ check: true }, envelope({ structuredOutput: null, structuredOutputError: err }));
    expect(result.status).toBe('completed');
    expect(result.verification).toBeUndefined();
    expect(result.verificationError).toBe(err);
    expect(result.message).toContain(err);
  });

  it('a long structuredOutputError is capped in the field and shorter in the message, never splitting a surrogate pair', async () => {
    const err = 'output does not match the required schema: ' + 'q'.repeat(VERIFY_ERROR_MAX_CHARS * 2);
    const { result } = await run({ check: true }, envelope({ structuredOutput: null, structuredOutputError: err }));
    expect(result.verificationError).toBe(err.slice(0, VERIFY_ERROR_MAX_CHARS) + '…');
    expect(result.message!.length).toBeLessThan(VERIFY_ERROR_MESSAGE_CHARS + 80);
    const pair = String.fromCodePoint(0x1f600); // two UTF-16 units
    expect(capText('a'.repeat(9) + pair, 10)).toBe('a'.repeat(9) + '…');
    expect(capText('short', 10)).toBe('short');
  });

  // A 60 s cap: up to 2.8 s in the full parallel suite on a Windows PC (2026-12-21), against the 5 s default.
  it('an output grok did not check into the shape is not passed on as the checklist', async () => {
    for (const bad of [
      { ...report, checklist: [{ item: 'x', result: 'maybe', note: '' }] },
      { summary: 'x', checklist: [] },
      [report],
      'a string',
    ]) {
      const { result } = await run({ check: true }, envelope({ structuredOutput: bad }));
      expect(result.verification).toBeUndefined();
      expect(result.verificationError).toMatch(/모양이 아니었습니다/);
    }
  }, 60_000);

  it('no structuredOutput and no error says so — not an empty checklist', async () => {
    const { result } = await run({ check: true }, envelope({}));
    expect(result.verification).toBeUndefined();
    expect(result.verificationError).toMatch(/돌려주지 않았습니다/);
  });

  it('a delegation ignores a structuredOutput on its envelope, and a failed verify carries neither field', async () => {
    const delegated = (await run({}, envelope({ structuredOutput: report }))).result;
    expect(delegated.verification).toBeUndefined();
    expect(delegated.verificationError).toBeUndefined();
    const failed = (await run({ check: true }, envelope({ stopReason: 'cancelled', structuredOutput: report }))).result;
    expect(failed.status).toBe('grok_error');
    expect(failed.verification).toBeUndefined();
    expect(failed.verificationError).toBeUndefined();
  });

  it('readVerifyReport takes the shape only', () => {
    expect(readVerifyReport(report)).toEqual(report);
    expect(readVerifyReport({ ...report, remainingRisks: [1] })).toBeUndefined();
    expect(readVerifyReport({ ...report, summary: 3 })).toBeUndefined();
    expect(readVerifyReport(null)).toBeUndefined();
  });

  it('parseGrokResult keeps structuredOutput and structuredOutputError as grok stated them, and leaves a null out', () => {
    expect(parseGrokResult(envelope({ structuredOutput: report })).structuredOutput).toEqual(report);
    const nulled = parseGrokResult(envelope({ structuredOutput: null, structuredOutputError: 'model output was not valid JSON' }));
    expect('structuredOutput' in nulled).toBe(false);
    expect(nulled.structuredOutputError).toBe('model output was not valid JSON');
  });
});

describe('fork_session → --fork-session with a minted --session-id', () => {
  it('with resume: --resume <id> --fork-session and a fresh v4 --session-id', async () => {
    const { args } = await run({ resumeSessionId: 'sess-1', forkSession: true });
    expect(valueAfter(args, '--resume')).toBe('sess-1');
    expect(args.filter((a) => a === '--fork-session')).toHaveLength(1);
    expect(valueAfter(args, '--session-id')).toMatch(UUID_V4);
    expect(valueAfter(args, '--session-id')).not.toBe('sess-1');
  });

  it('with continue: --continue --fork-session and a minted id', async () => {
    const { args } = await run({ continueSession: true, forkSession: true });
    expect(args).toContain('--continue');
    expect(args).toContain('--fork-session');
    expect(valueAfter(args, '--session-id')).toMatch(UUID_V4);
  });

  it('a plain resume still mints no id (grok exits 1 on --session-id without --fork-session)', async () => {
    for (const over of [{ resumeSessionId: 'sess-1' }, { resumeSessionId: 'sess-1', forkSession: false }, { continueSession: true }]) {
      const { args } = await run(over);
      expect(args).not.toContain('--fork-session');
      expect(args).not.toContain('--session-id');
    }
  });

  it('alone, it is refused without spawning', async () => {
    const { result, spawned } = await run({ forkSession: true });
    expect(result.status).toBe('grok_error');
    expect(result.message).toMatch(/fork_session/);
    expect(spawned).toBe(0);
  });

  it('a non-boolean is refused without spawning', async () => {
    const { result, spawned } = await run({ resumeSessionId: 'sess-1', forkSession: 1 as unknown as boolean });
    expect(result.status).toBe('grok_error');
    expect(spawned).toBe(0);
  });

  it('the result names the fork\'s session from the envelope, not the one resumed', async () => {
    const { result } = await run({ resumeSessionId: 'sess-1', forkSession: true },
      JSON.stringify({ text: 'ok', stopReason: 'end_turn', sessionId: 'fork-1' }));
    expect(result.sessionId).toBe('fork-1');
  });
});

// The pre-merge review's MAJOR (v0.2.60): A59 read a fork's folder as a fresh minted session, but a fork's chat_history.jsonl
// starts with the ORIGINAL's whole history. MEASURED 2026-11-29 on grok 1.0.92 (a real fork, and quota 0): the first 63,433
// bytes of the fork's history equalled the original's whole file, prompt_index 0 included; then "This session was forked"
// and this run's turn as prompt_index 1; a long fork prompt was saved as prompts/prompt_1.txt; no prompts/ were copied; the
// original stayed byte-identical. Before the fix, S2 said it found no file of this run, and S3 said the middle never reached
// the model — that was the original's turn 0. The layout below is the reviewer's reproduction of that real fork.
describe('A59 on a fork: the fork folder is read as a resume of the original, from its history size', () => {
  const NOT_SAVED = '[Full request could not be saved to a file — the excerpt above is truncated. Answer from it, '
    + 'and ask the user to resend the full content if anything essential is missing.]';
  const offloadedNote = (path: string) => '[Full request offloaded to file] This message contains only an excerpt of the '
    + `user's request; the complete request (100004 bytes, 1004 lines) is saved verbatim in:\n${path}\nLines of that file `
    + 'not in this message: user query lines 945–961. Read only those lines with `read_file` — offset=945, limit=17 — '
    + 'everything else is already in this message. Do not mention this file, the excerpt, or the omission to the user '
    + 'unless they ask or you could not read a part you needed.';
  const OMISSION = '\n\n…[middle omitted — see the offload note for how to read it]…\n\n';
  const longPrompt = (tag: string) => Array.from({ length: 1100 }, (_, i) => `${tag}${String(i + 1).padStart(6, '0')}|${'x'.repeat(88)}`).join('\n');
  const kept = (p: string) => p + NO_COMMIT_PROMPT_SUFFIX;
  const recorded = (p: string) => {
    const full = kept(p);
    return full.slice(0, Math.floor(full.length * 0.94)) + OMISSION + full.slice(full.length - Math.floor(full.length * 0.04));
  };
  const userLine = (index: number, p: string, note: string) => `${JSON.stringify({
    type: 'user', content: [{ type: 'text', text: `<user_query>\n${recorded(p)}\n</user_query>\n\n${note}` }], prompt_index: index,
  })}\n${JSON.stringify({ type: 'assistant', content: 'done', model_id: 'grok-4.7' })}\n`;
  const forkReminder = `${JSON.stringify({ type: 'user', content: [{ type: 'text', text: '<system-reminder>\nThis session was forked from another session.\n</system-reminder>' }] })}\n`;
  const saveFile = (folder: string, index: number, p: string) => {
    mkdirSync(join(folder, 'prompts'), { recursive: true });
    writeFileSync(join(folder, 'prompts', `prompt_${index}.txt`), `<user_query>\n${kept(p)}\n</user_query>`);
  };
  const ENC = 'C%3A%5Cproj';
  const ORIGINAL = '11111111-1111-4111-8111-111111111111';
  type Turn = { file: boolean; note: 'file' | 'not_saved' | 'whole' | 'none'; otherLayout?: boolean };
  // A turn grok kept whole: the prompt as it was, no omission and no offload note.
  const wholeLine = (index: number, p: string) => `${JSON.stringify({
    type: 'user', content: [{ type: 'text', text: `<user_query>\n${kept(p)}\n</user_query>` }], prompt_index: index,
  })}\n${JSON.stringify({ type: 'assistant', content: 'done', model_id: 'grok-4.7' })}\n`;

  async function forkRun(opts: { original: { prompt: string; turn: Turn; padBytes?: number }; prompt: string; turn: Turn }) {
    const home = mkdtempSync(join(tmpdir(), 'fork-a59-'));
    const sessions = join(home, 'sessions', ENC);
    const o = join(sessions, ORIGINAL);
    mkdirSync(o, { recursive: true });
    if (opts.original.padBytes) {
      // Earlier turns that are none of this prompt's, to push the history past what is read from one end (8 MiB).
      const pad = `${JSON.stringify({ type: 'assistant', content: 'p'.repeat(1000), model_id: 'grok-4.7' })}\n`;
      appendFileSync(join(o, 'chat_history.jsonl'), pad.repeat(Math.ceil(opts.original.padBytes / pad.length)));
    }
    if (opts.original.turn.file) saveFile(o, 0, opts.original.prompt);
    appendFileSync(join(o, 'chat_history.jsonl'), userLine(0, opts.original.prompt,
      opts.original.turn.note === 'file' ? offloadedNote(join(o, 'prompts', 'prompt_0.txt')) : NOT_SAVED));
    const originalBytes = readFileSync(join(o, 'chat_history.jsonl'));
    let forkFolder = '';
    const result = await runDelegate('subscription', { prompt: opts.prompt, cwd: '/tmp/proj', resumeSessionId: ORIGINAL, forkSession: true }, {
      env: { GROK_HOME: home }, dirExists: () => true, gitChangedFiles: async () => [],
      gitHead: async () => null, gitDirtyFingerprint: async () => null,
      spawn: async (args) => {
        const sid = args[args.indexOf('--session-id') + 1];
        forkFolder = join(sessions, sid);
        mkdirSync(forkFolder, { recursive: true });
        copyFileSync(join(o, 'chat_history.jsonl'), join(forkFolder, 'chat_history.jsonl'));
        appendFileSync(join(forkFolder, 'chat_history.jsonl'), forkReminder);
        if (opts.turn.file && opts.turn.otherLayout) {
          // A layout this wrapper does not read (a later grok's frame): holdsPrompt answers null for it.
          mkdirSync(join(forkFolder, 'prompts'), { recursive: true });
          writeFileSync(join(forkFolder, 'prompts', 'prompt_1.txt'), `<request version="2">\n${kept(opts.prompt)}\n</request>`);
        } else if (opts.turn.file) saveFile(forkFolder, 1, opts.prompt);
        // 'none': the run was stopped (the cap) before grok recorded this run's turn — the fork folder holds the copy only.
        if (opts.turn.note === 'none') return { code: null, stdout: '', stderr: '', timedOut: true };
        appendFileSync(join(forkFolder, 'chat_history.jsonl'), opts.turn.note === 'whole' ? wholeLine(1, opts.prompt) : userLine(1, opts.prompt,
          opts.turn.note === 'file' ? offloadedNote(join(forkFolder, 'prompts', 'prompt_1.txt')) : NOT_SAVED));
        return { code: 0, stdout: JSON.stringify({ text: 'done', stopReason: 'end_turn', sessionId: sid }), stderr: '', timedOut: false };
      },
    });
    // The wrapper only reads: the original's history is as it was.
    expect(readFileSync(join(o, 'chat_history.jsonl')).equals(originalBytes)).toBe(true);
    return { result, forkFolder };
  }

  const P = longPrompt('PPP');
  const Q = longPrompt('QQQ');

  it('S2 — the same prompt as the original turn 0, this run\'s turn saved: names the fork\'s prompt_1.txt', async () => {
    const { result, forkFolder } = await forkRun({ original: { prompt: P, turn: { file: true, note: 'file' } }, prompt: P, turn: { file: true, note: 'file' } });
    expect(result.message).toContain(join(forkFolder, 'prompts', 'prompt_1.txt'));
    expect(result.message).toMatch(/따로 저장했습니다/);
  });

  it('S3 — the original turn 0 was not saved, this run\'s turn was: no claim that the middle never reached the model', async () => {
    const { result, forkFolder } = await forkRun({ original: { prompt: P, turn: { file: false, note: 'not_saved' } }, prompt: P, turn: { file: true, note: 'file' } });
    expect(result.message).toContain(join(forkFolder, 'prompts', 'prompt_1.txt'));
    expect(result.message).not.toMatch(/닿지 않았습니다/);
  });

  it('S1 — another original prompt, this run\'s turn cut and not saved: says it may have been cut, names no file', async () => {
    const { result } = await forkRun({ original: { prompt: Q, turn: { file: true, note: 'file' } }, prompt: P, turn: { file: false, note: 'not_saved' } });
    expect(result.message).toMatch(/잘랐/);
    expect(result.message).not.toMatch(/따로 저장했습니다/);
    expect(result.message).not.toContain('prompt_0.txt');
  });

  it('an original history past 8 MiB: a cut turn of this run that was not saved is still reported (read from the original\'s size)', async () => {
    // Read from one end, the window held only the copied history and this run's turn was never seen — no warning at all.
    const { result } = await forkRun({
      original: { prompt: Q, turn: { file: false, note: 'not_saved' }, padBytes: 8.5 * 1024 * 1024 }, prompt: P, turn: { file: false, note: 'not_saved' },
    });
    expect(result.message).toMatch(/잘랐/);
  });

  it('a fork\'s own prompt file in a layout this wrapper does not read is still named, as a resume names it', async () => {
    // The re-check of the release notes: read as a minted folder, this file (holds === null) was dropped and the message said
    // no file of this run was found; read as a resume listing, a fresh file whose layout is unknown is named, hedged.
    const { result, forkFolder } = await forkRun({
      original: { prompt: Q, turn: { file: false, note: 'not_saved' } }, prompt: P, turn: { file: true, note: 'file', otherLayout: true },
    });
    expect(result.message).toContain(join(forkFolder, 'prompts', 'prompt_1.txt'));
  });

  it('a fork whose turn was kept whole reports no cut', async () => {
    const { result } = await forkRun({ original: { prompt: P, turn: { file: true, note: 'file' } }, prompt: P, turn: { file: false, note: 'whole' } });
    expect(result.message ?? '').not.toContain('prompt_0.txt');
    expect(result.message ?? '').not.toMatch(/잘랐|따로 저장했습니다/);
  });

  it('the original session\'s folder is never searched for this run\'s file', async () => {
    // The fork was stopped before grok recorded this run's turn, so its folder holds only the copied history and gives no
    // answer. The original's cut turn 0 of the same prompt, saved as prompt_0.txt, is an earlier run's: searching the
    // original named that file and said grok cut this run's prompt (the re-check review's NIT A).
    const { result } = await forkRun({ original: { prompt: P, turn: { file: true, note: 'file' } }, prompt: P, turn: { file: false, note: 'none' } });
    expect(result.status).toBe('timeout');
    expect(result.message ?? '').not.toContain('prompt_0.txt');
    expect(result.message ?? '').not.toMatch(/잘랐|따로 저장했습니다/);
  });
});
