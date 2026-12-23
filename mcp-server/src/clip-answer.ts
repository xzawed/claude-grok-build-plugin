import type { DelegateResult } from './types.js';

/**
 * The most characters of one text of grok's answer that go into a response — grok_cli's ceiling (MAX_STDOUT_CHARS). A116: a
 * longer answer filled the caller's context, or was refused by it together with the rest of the result.
 */
export const MAX_ANSWER_CHARS = 100_000;

/** The head and the tail of a text over the ceiling: an answer opens with what it did and ends with its outcome. */
function clip(text: string): string {
  if (text.length <= MAX_ANSWER_CHARS) return text;
  const mark = `\n\n[… 가운데 생략: 전체 ${text.length}자 …]\n\n`;
  const half = Math.floor((MAX_ANSWER_CHARS - mark.length) / 2);
  // A cut between the two halves of a surrogate pair leaves neither.
  const head = text.slice(0, half).replace(/[\uD800-\uDBFF]$/, '');
  const tail = text.slice(-half).replace(/^[\uDC00-\uDFFF]/, '');
  return head + mark + tail;
}

/** The result as the response carries it. For the response alone: the history's redactor has to see the whole text. */
export function clipAnswer(result: DelegateResult): DelegateResult {
  const { summary, message, verification } = result;
  const cutSummary = summary !== undefined && summary.length > MAX_ANSWER_CHARS;
  if (!cutSummary && (message?.length ?? 0) <= MAX_ANSWER_CHARS && (verification?.summary.length ?? 0) <= MAX_ANSWER_CHARS) return result;
  const where = result.sessionId ? ` 전문은 \`/grok:export ${result.sessionId}\`로 볼 수 있습니다.` : '';
  const note = `grok의 답이 길어 앞뒤만 실었습니다(글마다 최대 ${MAX_ANSWER_CHARS}자).${where}`;
  return {
    ...result,
    ...(summary !== undefined ? { summary: clip(summary) } : {}),
    ...(cutSummary ? { summaryTotalChars: summary.length } : {}),
    ...(verification ? { verification: { ...verification, summary: clip(verification.summary) } } : {}),
    message: message ? `${clip(message)} ${note}` : note,
  };
}
