# 한 호출에 너무 큰 요청 · Grok 미디어 도구 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (오너 지시: 이 세션이 직접 구현하고 Grok이 반증한다).
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 타임아웃 때 Grok이 한 일을 돌려주고, Grok이 쓴 파일을 git 밖에서도 보고하고, 크기·예산 안내를 싣고(PR 1),
미디어 도구를 기본으로 끄고 `allow_media`로만 켠다(PR 2).

**Architecture:** 새 리프 모듈 `session-record.ts`가 grok 세션의 `updates.jsonl` 중 이번 실행이 덧붙인 부분을 읽어
`SessionRecord`를 만든다. `runDelegate`는 spawn 전에 읽을 세션과 시작 바이트를 정하고, spawn 뒤 그 기록을 `classifySpawnResult`에
넘겨 `partial`·`filesWritten`·안내 문장을 싣는다. 미디어는 argv 상수 둘과 입력 하나다.

**Tech Stack:** TypeScript, Node 20+, vitest, esbuild 번들(`dist/index.js` 커밋 대상).

**Spec:** `docs/specs/2026-12-21-oversized-request-and-media-design.md` (오너 승인 2026-12-21)

## Global Constraints

- 절대 원칙 1~4. 스냅샷·`filesWritten`·`mediaFiles`는 응답에만 — `history.jsonl`(`buildHistoryEntry`는 화이트리스트)에 싣지 않는다.
- grok 세션 기록은 grok 내부 형식(계약 아님). 못 알아보면 `undefined` — 빈 목록을 쓰지 않는다.
- 기록 읽기: 정규 파일만(`lstat` 뒤 `O_NOFOLLOW|O_NONBLOCK` 열기, win32는 플래그 없음), 덧붙은 부분 상한 32 MiB(넘으면 `undefined`), 끝부분만 읽기 금지.
- 요청을 크기·개수로 거절하지 않는다. 마감 연장·기본 `timeout_ms` 변경 없음(기본값 쪽은 2026-12-21 오너가 뒤집었다 —
  `docs/specs/2026-12-22-delegation-time-budget.md`).
- `--disallowed-tools` 미디어 철자는 `delegate.test.ts` 리터럴 비교로 지킨다. 영상 둘은 이번 범위 밖(언제나 뺀다).
- 소스 변경 → 번들 변경 → 버전 범프·머지 직후 태그. 다음 버전 번호는 범프 전에 `CLAUDE.md`·`CHANGELOG.md`·`docs/09`에 쓰지 않는다.
- 파일 내용은 Edit/Write로만 만든다(셸 heredoc·`node -e` 금지).

## 빌더 결정 (설계 §9)

- 필드: `partial: { incomplete: true, toolCalls, lastMessage?, reasoningTail? }`, 최상위 `filesWritten: string[]`(timeout에도
  최상위 — `partial` 안에 두 번 싣지 않는다), PR 2의 `mediaFiles: [{ path, sessionPath }]`, 입력 `allow_media`.
- 상한: `lastMessage` 2,000자(앞에서 자름, `capText`), `reasoningTail` 끝 4,000자 + 머리표 `[Grok의 추론 요약 — 검증된 판정이 아님] `.
- 판독기 위치: 새 리프 모듈 `mcp-server/src/session-record.ts`(node 내장만 import).
- 계약 절: `updates.jsonl` 형태는 PR 1이 기대므로 PR 1에서 쓴다. 미디어 절과 프로브 스크립트는 PR 2.
- 설계 PR 1·2(6.4 안내)를 합친다. 측정 스크립트는 `probe:contract`에 넣지 않고 별도 스크립트로 둔다(PR 2).
- 기록 형태(이 PC 407개 세션, 60,090줄, grok 1.0.116까지 실측): 쓰기 도구는 `write`(kind `write`)와 `search_replace`(kind
  `edit`), 둘 다 `read_only: false`, 경로는 `rawInput.file_path`(235건 모두 절대). 셸(`run_terminal_command`, kind `execute`)·MCP
  (`use_tool`)·하위 에이전트(`spawn_subagent`)의 쓰기는 잡히지 않는다. 메시지·추론 청크는 줄마다 통째 한 덩어리(연속 청크 0건).

## Review Focus

1. resume·fork·continue에서 엉뚱한 세션이나 이전 턴의 기록을 이번 실행 것으로 읽는다 → fork·continue는 시작 바이트를 모르면 읽지 않는다.
2. 기록을 못 읽었는데 `filesWritten: []`가 나간다 → `undefined`와 "읽지 못했다" 문장(테스트 3종).
3. 큰 `updates.jsonl`·잘린 마지막 줄·BOM·CRLF → 상한·줄 건너뛰기 테스트.
4. 자기점검 경고의 오탐(셸로 쓴 파일, `e.g.`) → 디스크 확인·불용어 테스트.
5. 미디어 플래그가 plan의 예약 도구 묶음과 합쳐져 세션이 시작되지 않는다 → 설치된 grok으로 쿼터 0 실측(PR 2).

---

## PR 1 — 기록 판독기 · 타임아웃 스냅샷 · filesWritten · 안내

### Task 1: `session-record.ts` 판독기

**Files:** Create `mcp-server/src/session-record.ts`, `mcp-server/test/session-record.test.ts`

**Interfaces — Produces:**
- `UPDATES_FILE = 'updates.jsonl'`, `UPDATES_READ_MAX_BYTES = 32 * 1024 * 1024`
- `interface MediaFile { path: string; sessionPath: string }`
- `interface SessionRecord { toolCalls: number; writes: string[]; media: MediaFile[]; lastMessage?: string; reasoning?: string }`
- `parseSessionRecord(text: string): SessionRecord | undefined` — 순수. 알아본 줄(`params.update.sessionUpdate`가 문자열)이 0이면 `undefined`.
- `updatesSize(folder: string): number` — spawn 전 크기, 없거나 정규 파일 아니면 0.
- `readSessionRecord(folder: string, fromByte: number): Promise<SessionRecord | undefined>`

- [ ] 실패하는 테스트: 1.0.116 실측 줄(위 형태)로 만든 텍스트 — `toolCalls`는 서로 다른 `tool_call` id 수; `writes`는 완료된
  write/edit의 경로(중복 제거, 처음 순서), 실패(`status: failed`)·셸·읽기 제외; `media`는 `rawOutput.type`이 `ImageGen`/`ImageEdit`인
  완료 갱신의 `path`와 `session_folder/filename`; `lastMessage`는 마지막 메시지 청크 묶음; `reasoning`은 추론 청크를 `\n\n`으로 이음.
  깨진 줄·잘린 마지막 줄은 건너뜀, 알아본 줄 0이면 `undefined`. 파일 테스트: 없음·디렉터리·심볼릭 링크(가능한 플랫폼)·`fromByte`보다
  작아진 파일·상한 초과(상한을 주입 인자로 낮춰 잰다) 모두 `undefined`; `fromByte` 이후만 읽음.
- [ ] `npx vitest run test/session-record.test.ts` → FAIL. 구현. → PASS. 커밋.

### Task 2: `runDelegate` 배선 · 타임아웃 `partial` · 새 타임아웃 문장

**Files:** Modify `src/types.ts`(`TimeoutPartial`, `DelegateResult.partial`·`filesWritten`), `src/delegate.ts`; Test `test/delegate.test.ts`

**Interfaces — Consumes:** Task 1. **Produces:** `PARTIAL_MESSAGE_MAX_CHARS = 2_000`, `PARTIAL_REASONING_MAX_CHARS = 4_000`,
`REASONING_LABEL`, `timeoutMessage(timeoutMs, next: 'minted' | 'resumed' | 'unknown', recordRead: boolean): string`(export).

> **구현에서 바뀐 것(v0.2.64).** `next`는 `'session' | 'resume' | 'continue' | 'none'`이 됐다 — continue에도 제 문구가 있고, 세션을 만들지 못한
> 포크는 `'none'`이다. 쓰기 규칙은 설계 §6.1의 `read_only === false`가 아니라 "종류(`write`·`edit`)가 정하고 명시된 `read_only: true`만 뺀다"다
> (변이 바닥에서 짚었다 — grok이 그 표시를 빼면 옛 규칙은 쓰기를 "없음"으로 읽는다). 근거 `docs/releases/v0.2.64.md`.

- 읽을 세션·시작 바이트(spawn 전): 새 실행 → 발급 id, 0. resume(fork 아님) → 찾은 세션 폴더, `updatesSize`. fork → Task 2 안에서
  쿼터 0 실측으로 정한다(원본 `updates.jsonl`을 복사하는지). continue → 읽지 않음. spawn 뒤 `sessionFolderOf`로 폴더를 다시 찾고 읽는다.
  `signInStarted`·`auth_error`에는 싣지 않는다.
- [ ] 실패하는 테스트(임시 세션 폴더 + 가짜 spawn이 `updates.jsonl`을 덧붙임): timeout → `partial.incomplete === true`,
  `toolCalls`, 최상위 `filesWritten`, `lastMessage` ≤ 2,000자, `reasoningTail` 머리표로 시작·≤ 4,000자+머리표; 메시지가 ① 이어서
  정리 ② 병렬로 나누기 ③ 경로 주기를 이 순서로 말하고 "timeout_ms를 늘려"를 권하지 않음. 기록 못 읽음(폴더 없음/파일 없음/상한 초과/형식
  불명) → `partial`·`filesWritten` 없음, 메시지에 "읽지 못했습니다". resume 폴더의 이전 바이트는 세지 않음. continue는 읽지 않음.
- [ ] FAIL 확인 → 구현 → PASS → 커밋.

### Task 3: `filesWritten` 전 결말 · git 밖 안내 · 자기점검 불일치

**Files:** Modify `src/delegate.ts`; Test `test/delegate.test.ts`

- completed·grok_error에도 기록을 읽었으면 `filesWritten`. `committed === undefined`(git이 HEAD를 못 읽음)이고 기록을 읽었으면 message에
  "filesChanged가 비어도 … filesWritten을 보라(셸·하위 에이전트·MCP 쓰기는 빠짐)".
- 자기점검: 완료된 verify의 `verification.checklist` 중 `result: 'pass'`이고 item·note가 쓰기 동사(write/wrote/written/create/
  created/save/saved, 대소문자 무시)와 확장자 있는 파일 이름을 담은 항목. 그 이름이 `filesWritten` 어느 경로의 끝과도 맞지 않고(구분자
  정규화, win32 대소문자 무시) 작업 폴더 기준으로 디스크에도 없으면 message에 경고. `status`는 그대로. 기록을 못 읽었으면 경고하지 않는다.
- [ ] 실패하는 테스트: 비-git 폴더(HEAD null)의 완료 verify가 `filesWritten: ['…/verdict.md']`와 안내를 싣는다; C형(체크리스트는
  `verdict.md`를 썼다는데 쓰기 호출 없음·디스크 없음) → 경고; 셸로 써서 디스크에 있으면 경고 없음; `e.g.`만 있는 항목 경고 없음.
- [ ] FAIL → 구현 → PASS → 커밋.

### Task 4: 크기·예산 안내 (설계 6.4)

**Files:** Modify `src/server.ts`(세 도구 설명·`timeout_ms` 설명), `src/delegate.ts`(`LARGE_REQUEST_CHARS = 20_000` 안내),
`skills/grok-routing/SKILL.md`; Test `test/server-tools.test.ts` 또는 `test/tool-surface.test.ts`, `test/delegate.test.ts`

- 설명 공통 상수 `SIZING_GUIDANCE`: 한 호출에 주장 하나, 독립 주장은 병렬 호출(Claude Code는 120초 뒤 백그라운드로 옮기고 알림으로
  돌려줌), 본문 대신 경로(실측: 붙인 쪽이 느리고 비쌌고 한 번은 하지 않은 쓰기를 보고). `timeout_ms`: 완료 verify p50 약 220초(60%가
  180초 초과), plan p50 약 300초, delegate p50 약 140초; 여러 갈래 요청은 예산보다 쪼개기.
- `input.prompt.length > 20_000`이면 auth_error 아닌 모든 결과 message 끝에 붙여넣기 실측 한 줄. 거절 없음.
- [ ] 실패하는 테스트 → 구현 → PASS → 커밋.

### Task 5: 문서 · 계약 절 · 측정 · 릴리스

- `docs/04`(`partial`·`filesWritten`, 타임아웃 문장, 안내), 계약 `docs/specs/grok-cli-contract.md` 새 절(`updates.jsonl` 형태 —
  1.0.116), README/README.ko 해당 줄, `docs/09` §4(이 기능의 자리), `docs/releases/<버전>.md`, `CHANGELOG.md`, 버전 범프(`version.ts`
  폴백 리터럴 포함), `npm run build`.
- 측정(설계 §7): ① 가짜 모델 e2e(배포 번들, 쿼터 0) — 파일 하나 쓰고 메시지·추론 뒤 예산 초과 → `partial`·`filesWritten`;
  ② 이 PC 타임아웃 80건 재연(읽기 전용, 근거 자료 `calls.json`), 건당 1초 안, `reasoningTail` 2,000자 이상 건수; ④ 비-git 폴더 verify
  가짜 모델 1회 + 실제 1회; ⑤ C형 가짜 모델. 결과 숫자는 릴리스 노트에.
- Grok 반증(조리법 5번, 한 주장씩), preflight, PR, CI, 머지, 태그, 릴리스, 수락(`docs/09` §5).

## PR 2 — 미디어 기본 끔 · `allow_media` · 계약 · 프로브

### Task 6: argv · 입력 · `mediaFiles`

**Files:** `src/delegate.ts`, `src/types.ts`, `src/server.ts`; Test `test/delegate.test.ts`, `test/server-tools.test.ts`

- `MEDIA_DISALLOWED_TOOLS_ARGS = ['--disallowed-tools', 'image_gen,image_edit,image_to_video,reference_to_video']`,
  `VIDEO_DISALLOWED_TOOLS_ARGS = ['--disallowed-tools', 'image_to_video,reference_to_video']`. plan: `PLAN_DISALLOWED_TOOLS_ARGS` 뒤에
  언제나 MEDIA. delegate·verify: 기본 MEDIA, `allowMedia === true`면 VIDEO. plan 스키마는 `allow_media`를 거절(strict).
- `allow_media` 실행: `mediaFiles`(판독기 `media`), message에 네 문장(세션 폴더·주간 사용량·직접 확인·실존 인물), `billingCaveat`가
  있으면 미디어가 그 키로 청구될 수 있다는 한 문장(server.ts `runAndRecord`).
- [x] argv 리터럴 테스트, `allow_media` 거절(plan)·불리언 검증, `mediaFiles` 테스트 → 구현 → 커밋. 빌더의 선택 하나: plan은 A60의 넷과
  미디어 넷을 **한** `--disallowed-tools` 인자로 넘긴다(반복 플래그가 합쳐지는 동작에 기대지 않으려고 — 계약 §24).

### Task 7: 계약 · 프로브 · 문서 · 측정 · 릴리스

- 계약 새 절(미디어 넷의 권한 동작, 반복 플래그 합쳐짐, `--max-turns` 결과, 구독 실이미지), 프로브 스크립트(가짜 모델 — 제시 도구
  목록·plan 거부)를 `mcp-server/scripts/`로, README·docs/04·릴리스 노트에 행동 변화.
- 측정: ⑦ 설치된 grok, 쿼터 0 — 일반 위임·verify·plan의 미디어 0개, `allow_media`는 `image_gen`·`image_edit` 둘. ⑧ 실제 1장(구독).
- Grok 반증, preflight, PR, CI, 머지, 태그, 릴리스, 수락. (2026-12-22: 측정 ⑦·⑧, Grok 반증 둘 HOLDS, preflight까지 — `docs/releases/v0.2.66.md`.)
