// What grok prints when xAI refuses the model turn as rate limited (HTTP 429).
//
// THE REAL CASE, 2026-12-21: two subscription delegations through this session's MCP (grok 1.0.116, win32) ended so.
// grok's own log recorded the refusal as `API error (status 429 Too Many Requests): resource-exhausted: The model is
// currently at capacity due to high demand. Please try again in a few minutes, or use a higher service tier for priority
// processing: …` with `"kind":"rate_limited"` and `"status_code":429`. What grok PRINTED kept xAI's code and words but not
// the status, and cut the middle of the words to "f...e". REAL_STDERR_429 is what the wrapper got on stderr (its
// rawStderrTail); the first line is another plugin's hook warning on that machine, not part of the refusal.
//
// MEASURED the same day, quota 0: grok 1.0.116, win32, a synthetic session in a throwaway home, and grok's two API base
// URLs (GROK_CLI_CHAT_PROXY_BASE_URL, GROK_XAI_API_BASE_URL) on a loopback. The loopback answered 404 to every request
// except the model turn (POST /v1/responses), which got HTTP 429. The delegate's argv (`--always-approve --cwd <dir>
// --single … --output-format json`) exited 1 with an error envelope on stdout and the same words after `Error: ` on stderr.
// `-p` with no output format left stdout empty and stderr the same. grok sent the turn four times before it gave up.
// - Body {"code":"resource-exhausted","error":"The model is currently at capacity …"}: CAPACITY_WORDS, the real case word
//   for word, the cut included.
// - A body that is not JSON: grok's own words, REQUEST_FAILED_429.
// - Body {"error":"Too many requests"}: the server's words alone, TOO_MANY_WORDS. Nothing in it says 429.
export const CAPACITY_WORDS = 'resource-exhausted: The model is currently at capacity due to high demand. Please try again in a f...e tier for priority processing: https://docs.x.ai/developers/advanced-api-usage/priority-processing';
export const ENVELOPE_429_CAPACITY = `${JSON.stringify({ type: 'error', message: CAPACITY_WORDS, cwd: '/tmp/proj' })}\n`;
export const STDERR_429_CAPACITY = `Error: ${CAPACITY_WORDS}\n`;
export const REAL_STDERR_429 = `Hooks loaded with 1 error. See /hooks or grok inspect.\nError: ${CAPACITY_WORDS}\n`;

export const REQUEST_FAILED_429 = 'Request failed (HTTP 429).';
export const ENVELOPE_429_PLAIN = `${JSON.stringify({ type: 'error', message: REQUEST_FAILED_429, cwd: '/tmp/proj' })}\n`;
export const STDERR_429_PLAIN = `Error: ${REQUEST_FAILED_429}\n`;

export const TOO_MANY_WORDS = 'Too many requests';
export const ENVELOPE_429_TOO_MANY = `${JSON.stringify({ type: 'error', message: TOO_MANY_WORDS, cwd: '/tmp/proj' })}\n`;
export const STDERR_429_TOO_MANY = `Error: ${TOO_MANY_WORDS}\n`;

// NOT printed by grok 1.0.116 for a 429: grok's own status line, in the block it prints for a 402 and a 404 (measured —
// payment-402-fixtures.ts) and the line its log holds for this 429. Kept so a grok that prints a 429 that way is named too.
export const RATE_LIMIT_LINE = 'Internal error: {\n  "message": "API error (status 429 Too Many Requests): Too many requests",\n  "http_status": 429\n}';
