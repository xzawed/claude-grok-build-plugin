# 설계: 위임 옵션 보강 — 웹 검색 끄기, verify의 고정 출력 스키마, 세션 포크 (2차 순서 6번)

> **상태 — 2026-11-29 작성, v0.2.60으로 구현(`docs/releases/v0.2.60.md`).** grok 쪽 사실의 원천은 계약 §19다. 실세션 측정 1이 `summary`의 처리를
> 바꿨다(아래 설계 2). 남은 작업 계획(`docs/plans/2026-11-04-residual-plan.md`)의 2차 순서 6번이다. 할 일은 기능 보강
> 할 일 문서(`docs/plans/2026-10-12-grok-enhancement-backlog.md`)의 세 항목이다:
> - P1 `--disable-web-search`(delegate·verify만);
> - P1 verify 출력의 `--json-schema`(고정 스키마);
> - P2 `--fork-session`.
>
> 범위·적용 도구·"잴 것"은 그 할 일 문서가 정했고(2026-11-05 오너 판단 2: "둘 다 1턴씩"), 묶음과 순서는 2026-11-29 오너가 받은 2차 순서다.
> 같은 날 오너는 이 묶음을 기준을 채우면 머지까지 하도록 맡겼다(잔여 계획의 머리).

## 왜

셋 다 위임이 grok에 넘기는 인자를 바꾼다. 호출자는 지금 `grok_cli`로만 이 플래그들을 넘길 수 있는데, 그 길에는 위임의 결과 구조(파일 변경,
커밋 감지, `billing`, 이력)가 없다.
- **웹 검색 끄기:** 저장소 밖의 정보를 끌어오지 않아야 하는 위임(재현성, 보안 검토)을 위해서다.
- **verify 스키마:** 자기검증 체크리스트를 글이 아니라 필드로 받아 오케스트레이터가 읽게 하려는 것이다.
- **포크:** 앞선 세션의 맥락을 이어받되 그 세션을 건드리지 않고 다른 방향을 시도하려는 것이다.

## 잰 것 (2026-11-29, win32, 쿼터 0)

grok을 직접 띄웠다. 버릴 `GROK_HOME`에 합성 세션과, 자체 가짜 키를 가진 가짜 모델(`[model.mock]`, `api_backend = "chat_completions"`, 루프백
`/v1`)을 두었다. grok의 API 주소 둘(`GROK_CLI_CHAT_PROXY_BASE_URL`·`GROK_XAI_API_BASE_URL`)은 모두 404로 답하는 루프백으로 돌렸다(A68 함정 —
`docs/plans/2026-09-30-handoff-plan.md` "측정 도구"). 1.0.92(이 머신의 설치)와, x.ai의 배포 경로에서 버릴 폴더로 받은 1.0.13·1.0.30으로 쟀다.
세 버전의 결과가 같았다(도구 수만 다르다: 1.0.13 25개, 1.0.30·1.0.92 26개).

| 무엇 | 결과 |
|---|---|
| `--disable-web-search`가 빼는 것 | 모델에 제시되는 도구에서 `web_search` 하나(26 → 25). 이름이 `web_fetch`인 도구는 어느 버전의 목록에도 없다 |
| 그래도 모델이 `web_search`를 부르면 | 플래그 없이는 grok이 실행해 xAI Responses API(`POST /v1/responses`)로 요청을 하나 더 보냈다. 플래그가 있으면 "*Failed to parse arguments for tool `web_search`: Tool not found: web_search*"로 거부하고 그 요청을 보내지 않았다 |
| MCP 도구 경로 | `search_tool`·`use_tool`은 사용자가 grok에 설정한 MCP 서버의 도구를 찾고 부른다. 플래그는 그 경로를 바꾸지 않는다(버릴 홈에는 MCP 서버가 없어 그 안의 웹 도구는 재지 않았다) |
| `--json-schema <S>`가 보내는 것 | 주 턴 요청의 `response_format: {type: "json_schema", json_schema: {name: "structured_output", schema: S, strict: true}}`. 도구는 그대로 제시된다 |
| 모델의 답이 스키마에 맞으면 | 봉투에 `structuredOutput: <객체>`. `text`는 모델이 쓴 글 그대로(JSON) |
| 맞지 않으면 | 다시 묻지 않는다 — 모델 호출 1, exit 0, `end_turn`. `structuredOutput: null`과 `structuredOutputError`: JSON이 아니면 "*model output was not valid JSON: …*", 스키마에 어긋나면 "*output does not match the required schema: …*"(1.0.92) |
| `--resume <id> --fork-session` | 새 세션 id로 돈다. 원래 세션 폴더의 파일 16개는 sha256이 하나도 바뀌지 않았다. 포크의 주 턴은 원래 세션의 대화(메시지 일곱)를 이어 보냈다 |
| 포크 + `--session-id <uuid>` | grok이 그 id를 포크의 id로 썼고 그 이름의 세션 폴더가 생겼다 |
| 포크 + 다른 `--cwd` | 포크는 원래 세션의 폴더에서 돌았다(봉투의 `cwd`) — `--resume`이 `--cwd`를 덮어쓰는 것과 같다 |
| 포크 없는 `--resume` + `--session-id` | exit 1, "*--session-id can only be used with --continue or --resume if --fork-session is also specified.*" — `delegate.ts`가 resume에서 id를 만들지 않는 이유 그대로다 |

실모델 1턴씩(셋 — 잔여 계획 2차 순서 6번의 "3턴")은 구현 뒤 배포 번들로 잰다(아래 "측정").

## 설계

### 1. `disable_web_search` — `grok_build_delegate`·`grok_build_verify`

- opt-in `boolean`. `true`면 argv에 `--disable-web-search`. `grok_build_plan`에는 두지 않는다(할 일 문서) — plan의 입력 스키마가 받지 않으므로
  주면 A21대로 거절된다.
- 설명은 잰 만큼만 말한다: grok의 내장 웹 검색 도구를 빼고 그 호출을 grok이 거부한다. 사용자가 grok에 설정한 MCP 도구는 그대로다.

### 2. verify의 고정 출력 스키마

- `grok_build_verify`(곧 `check: true`)의 모든 실행이 `--json-schema <VERIFY_OUTPUT_SCHEMA>`를 넘긴다. 호출자가 고르는 스키마는 없다(할 일
  문서 — plan에 호출자 스키마를 두는 것은 합의되지 않았다).
- 스키마는 `strict`에 맞게 모든 객체가 `additionalProperties: false`이고 모든 속성이 필수다:
  `summary`(글), `checklist`(`item`·`result` — `pass`·`fail`·`not_run` — ·`note`의 배열), `remainingRisks`(글의 배열).
- `VERIFY_PROMPT_SUFFIX`의 마지막 지시는 그 필드를 채우라고 말한다("Do not commit"은 그대로 둔다).
- 응답:
  - `summary`는 글이고 체크리스트를 담는다 — `docs/04`의 약속이고 소비자(`docs/07`)가 읽는다. 첫 설계는 grok의 글 그대로였는데, 실세션 측정 1에서
    스키마 아래 모델의 **모든** 메시지가 JSON이었다(봉투의 `text`에 진행 메모 둘과 마지막 답, JSON 셋). 그래서 구조화된 답을 읽었을 때는 그 마지막 답의
    요약과 체크리스트를 글로 펼친 것(`renderVerifyReport`)을, 읽지 못했을 때는 grok의 글 그대로를 `summary`로 둔다.
  - 완료된 verify에 봉투의 `structuredOutput`이 있고 위 모양이면 `verification: { summary, checklist, remainingRisks }`를 싣는다.
  - 봉투에 `structuredOutputError`가 있으면 `verificationError`에 grok의 문장을 싣고, 같은 내용을 `message`에 짧게 알린다.
  - `structuredOutput`이 위 모양이 아니면(grok이 스키마를 검증하지 않은 경우의 보험) `verification`을 싣지 않고 `verificationError`에 그렇다고
    쓴다 — 읽지 못한 것을 빈 값으로 내지 않는다(v0.2.58의 읽기 규칙과 같다).
  - 실패한 실행(`grok_error`·`timeout`·`auth_error`)에는 싣지 않는다.

### 3. `fork_session` — `grok_build_delegate`·`grok_build_plan`·`grok_build_verify`

- opt-in `boolean`. `resume` 또는 `continue`와 함께만 쓴다 — 홀로 주면 spawn 없이 거절한다("fork_session은 resume 또는 continue와 함께만").
- argv에 `--fork-session`을 넣고, 래퍼가 만든 `--session-id <v4 UUID>`도 넣는다. 그러면 포크가 시작 전에 이름을 가진다 — 끝내 봉투를 찍지
  못한 실행에도 핸들이 남는다(B1). 그 핸들은 지금처럼 grok이 그 세션 폴더를 만들었을 때만 돌려준다(A53).
- 응답의 `sessionId`는 포크의 id다. 원래 세션은 그대로다(잰 것). 포크는 원래 세션의 폴더에서 돌므로 `resumedCwd`와 그 안내, 커밋 감지
  (`committed`)의 폴더는 지금의 resume 규칙 그대로다.

## 하지 않는 것

- plan의 웹 검색 끄기, plan·delegate의 호출자 스키마(할 일 문서).
- 사용자가 설정한 MCP 웹 도구를 끄는 것 — 플래그가 하지 않고, 래퍼가 grok의 MCP 설정을 바꾸는 것은 "계정이나 머신을 바꾸는 명령" 기각과 같은 쪽이다.
- `structuredOutput`이 없을 때 글에서 체크리스트를 대신 파싱하는 것 — 글은 `summary`에 그대로 있다.
- `forkedFrom` 같은 새 필드 — 호출자가 원래 id를 이미 안다.

## 완료 기준

1. delegate·verify가 `disable_web_search: true`에 `--disable-web-search`를 넘기고, plan은 그 필드를 거절한다. 없거나 `false`면 argv가 지금과 같다.
2. verify의 모든 실행이 `--json-schema`에 고정 스키마를 넘긴다. delegate·plan은 넘기지 않는다.
3. 완료된 verify의 봉투에 맞는 `structuredOutput`이 있으면 응답에 `verification`이 있고 `summary`는 그 답을 펼친 글이다. `structuredOutputError`가
   있으면 `verificationError`와 `message`가 있다. 모양이 다르면 `verification` 없이 `verificationError`다. 읽지 못했을 때 `summary`는 grok의 글 그대로다.
4. `fork_session`은 resume·continue와 함께면 `--fork-session`과 `--session-id <UUID>`를 넘기고, 홀로면 spawn 없이 거절된다. 포크의 핸들은
   그 세션 폴더가 있을 때만 돌려준다.
5. 세 필드가 `docs/04`, 배포 커맨드(`commands/delegate.md`·`verify.md`·`resume.md` — `plan.md`는 resume을 안내하지 않아 그대로), README의 도구 표에
   맞게 적힌다. 계약에 새 절(§19)이 이 측정을 원천으로 둔다. `accept-release`의 A14 칸(plan의 필드 = verify의 필드)은 `disable_web_search` 하나를 빼고
   비교한다 — 옛 번들에는 그 필드가 없어 규칙이 같다.
6. 실모델 3턴(아래)이 각 기능을 확인한다 — 하나라도 기대와 다르면 그 기능을 빼거나 설계를 고친 뒤 다시 잰다.
7. `CLAUDE.md` "작업 수행 방법" 5–8단계(리뷰·Grok 반증·preflight·수락)와 잔여 계획의 머지 기준(BLOCKER·MAJOR 0, 모든 지적 처리, CI 녹색).

## 측정 (머지 전 — 실모델, 배포 번들, 묶음 전체 3턴)

버릴 git 저장소에서 `.claude/tools/mcpcall.mjs`로, 실제 구독 세션으로 한다.
1. **verify 스키마:** 작은 편집 과제를 `grok_build_verify`로 — `filesChanged`가 맞고, `verification`이 있으며 `checklist`가 비지 않았는지.
2. **웹 검색 끄기:** "웹을 한 번 검색하라, 할 수 없으면 NO_WEB이라고 답하라"를 `disable_web_search: true`로 — grok 세션 기록에 `web_search` 호출이
   없거나 거부됐는지, 답이 그것을 말하는지.
3. **포크:** 1의 세션을 `fork_session: true`로 이어 한 턴 — 새 `sessionId`이고, 원래 세션 폴더의 파일이 바뀌지 않았는지(sha256).

**결과(2026-11-29, 1.0.92 — 전문은 계약 §19).** 셋 다 기대대로였다: 1은 `verification`(체크리스트 둘)과 `hello.txt`, 2는 `web_search` 없는 도구 25개와 NO_WEB,
3은 새 id(래퍼가 만든 id)와 그대로인 원래 세션(파일 18개). 1이 `summary`의 처리를 바꿨다(위 설계 2). grok 토큰은 102,977·48,452·27,691이다.

**머지 전 리뷰의 MAJOR — 포크와 A59.** 첫 구현은 포크 폴더를 래퍼가 만든 id라 새 세션으로 보았다. 그러나 포크의 `chat_history.jsonl`은 원래 세션의 기록 전체로
시작하고, 이 실행의 턴은 다음 번호다(계약 §19 — 실세션 포크의 파일과 쿼터 0 측정). 그래서 긴 프롬프트의 포크에서 잘린 프롬프트 안내가 이 실행의 파일을 못 찾거나,
원래 세션의 턴 0을 이 실행의 것으로 읽어 "가운데가 모델에 닿지 않았다"고 잘못 말했다. 고친 뒤 포크 폴더는 resume처럼 읽힌다 — 프롬프트 파일 목록은 비어 있고
(복사되지 않는다), 기록은 원래 기록의 크기부터 읽는다 — 그리고 원래 세션의 폴더는 찾지 않는다(포크가 건드리지 않는다). 이 실행의 턴이 잘렸는데 저장되지 않은
경우는 resume과 같은 문장("잘랐을 수 있습니다")이다. 포크 전용 갈래는 더하지 않았다 — 열네 번 검토된 A59 판정을 건드리지 않으려는 것이고, 같은 폴더에서 다른
`continue`가 실행 중인 포크를 최신 세션으로 이어받을 수도 있어(재지 않았다) 단정할 근거도 없다.
