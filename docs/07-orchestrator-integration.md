# 07. 오케스트레이터 통합 계약

Phase 4 Slice A: 외부 멀티에이전트 오케스트레이터(또는 Claude 세션)가 Grok Build를
**저비용 병렬 워커**로 고를 때 쓰는 기계 계약이다.

정책 서사: `docs/05-routing-policy.md`  
구현: `mcp-server/src/routing.ts` (`routeTask`)  
MCP: `grok_build_route` (추천만 — spawn/과금 없음)

## 흐름

```
Task Manager
  → grok_build_route({ task?, signals?, metered_billing? })
  → RouteDecision + nextAction
  → switch nextAction.phase:
       handle_with_claude → Claude only (no Grok tools)
       call_mcp_tool → call nextAction.tool (+ flags)
         if requiresHumanGateBeforeDelegate: plan → approve → afterPlanGate → edit tool
  → observe billing on every Grok result
  → review diff (/grok:review); never auto-commit
```

구현 헬퍼 (순수 함수, spawn 없음):

| 함수 | 파일 | 용도 |
|---|---|---|
| `routeTask` | `routing.ts` | 위험도·워커 추천 |
| `planNextAction` | `orchestrator.ts` | 즉시 다음 스텝 |
| `afterPlanGate` | `orchestrator.ts` | plan 승인/거절 후 스텝 |
| `observeBilling` | `orchestrator.ts` | 결과 `billing` 관측 |

MCP `grok_build_route` 응답은 `routeTask` 결과에 **`nextAction: planNextAction(decision)`** 을
붙여 반환한다.

## RouteDecision (JSON)

| 필드 | 의미 |
|---|---|
| `risk` | `LOW` \| `MEDIUM` \| `HIGH` |
| `worker` | `claude` \| `grok` \| `plan_then_grok` |
| `reasons` | 한국어 근거 문자열 배열 |
| `suggestedTool` | 다음 MCP tool 이름 (claude면 없음) |
| `suggestedFlags` | `{ worktree?, check? }` |
| `safetyNotes` | 커밋/과금 주의 |
| `nextAction` | (`grok_build_route`만) 기계 실행 스텝 — 아래 |

## signals (권장)

오케스트레이터가 태스크를 분류할 때 boolean으로 넘긴다. 텍스트만 넘기면 키워드 힌트만
쓰이며 **모호하면 MEDIUM/HIGH 쪽으로 기운다** (fail closed toward Claude).

HIGH를 켜면 LOW 신호보다 항상 우선: `architecture`, `security`, `regulated`,
`monorepoWide`, `finalReview`.

## 하지 않는 것

- `grok_build_route`가 위임을 실행하지 않음
- 호출별 `authMode` 오버라이드 없음
- 자동 커밋/PR 없음

## nextAction (JSON)

| 필드 | 의미 |
|---|---|
| `phase` | `handle_with_claude` \| `call_mcp_tool` |
| `tool?` | `grok_build_plan` \| `grok_build_delegate` \| `grok_build_verify` |
| `worktree?` / `check?` | 다음 호출 플래그 힌트 |
| `requiresHumanGateBeforeDelegate?` | true면 plan 승인 전 편집 tool 금지 |
| `instruction` | 오케스트레이터/에이전트용 한 줄 지시 |

## 연동 체크리스트

1. 오케스트레이터 Task schema에 `signals` 필드 추가
2. 실행 전 `grok_build_route` 호출
3. **`nextAction.phase === "handle_with_claude"`** 이면 Grok tool 호출 금지  
   (또는 `worker === "claude"`)
4. `requiresHumanGateBeforeDelegate` 이면 plan → 승인 → (편집 tool). plan 결과의 `planWroteFiles`나 `committed`가 `true`면
   승인 전에 이미 작업 트리가 바뀐 것이다 — 그것부터 사람에게 알린다(plan은 셸·편집·쓰기·MCP 거부 규칙을 넘기지만 지키는 것은
   grok이다 — `docs/04` §2b). plan 결과에 `message`가 있으면 승인하는 사람에게도 보여 준다 — grok이 모델 요청에서 프롬프트나 @로
   붙인 파일의 일부를 뺐다면 plan이 작업 전체를 다루지 못했을 수 있다(A59). plan 결과가 `status: "blocked"`면 아무것도
   실행되지 않았다 — 승인할 plan이 없으니 `message`를 사람에게 전달하고 멈춘다(5단계)
5. 위임 후 **`billing` 필드 관측** (`observeBilling` 또는 동등 로직). `billingCaveat`가 있으면 그
   `message`를 사람에게 전달한다 — 흐름은 멈추지 않는다(v0.2.33, `docs/04`). `billing`이 기대값과 같다는 것은 grok이
   돌았다는 증거가 아니다 — `isError`와 `status`를 먼저 읽는다. `status: "blocked"`면 인증 사전 확인이 grok을 띄우기 전에
   거절한 것이다(`reason`이 `grok_not_installed`·`not_logged_in`·`no_api_key` 중 하나, A90 — `docs/04` §2 "구현 개요"):
   `message`를 사람에게 전달하고 그 작업을 멈춘다. 실행이 없었으니 이 호출이 바꾼 것은 없다 — 작업 트리에 남은 변경은 이 결과의
   것이 아니다(이전 실행이 커밋하지 않고 남긴 편집일 수 있다)
6. 결과 diff는 QA/사람 게이트 (`/grok:review` 권장) — **자동 커밋 없음**. 검토할 폴더는 `resumedCwd` → `worktreePath` →
   요청한 `cwd` 순이다(`resumedCwd`는 세션 폴더가 grok을 띄운 폴더와 다를 때만 실리고, `--resume`이 `--cwd`를 덮어쓰므로
   worktree에서 그런 세션을 resume하면 worktree는 비어 있다). `committed: true`면 grok이 커밋한 것이라 그 파일은 `filesChanged`에 없다 — `message`가 말하는 폴더와
   커밋 범위를 검토한다; `committed`가 없으면 확인하지 못한 것이지 "커밋 없음"이 아니다(v0.2.37, A49). 완료가 아닌 `status`
   (`auth_error`·`timeout`·`grok_error`)도 편집을 남겼을 수 있다 — `blocked`는 예외다, grok이 실행되지 않았다. 완료 결과에도 `message`가 실릴 수 있다 — 있으면 사람에게 보여 준다: 프롬프트가(@로 붙인 파일과 함께)
   grok에게 너무 길어 모델 요청에서 프롬프트나 붙인 파일의 일부를 뺐다면 그렇다고(확인하지 못했으면 그랬을 수 있다고) 거기 적혀 있고, 그때 결과는 프롬프트 전체를 반영하지
   못했을 수 있다. 안내가 없다고 잘리지 않았다는 뜻은 아니다 — 언제 보지 못하는지는 `docs/04` "A59"
7. 멀티턴 후속은 history `lastSession.sessionId` + `resume` (`/grok:resume`)
8. `paymentRequired: true`면 모델 API가 그 턴을 HTTP 402로 거절한 것이다. 구독에서 xAI가 "usage balance exhausted"라고 했으면
   Grok Build 사용량이 소진된 것이다. 같은 응답에 `billingCaveat`가 있으면 설정의 모델 자체 키 계정의 402일 수 있다 — `message`가 그렇게
   덧붙인다. 그대로 다시 보내도 같은 답이 오니, 사람이 사용량·결제 문제가 풀렸다고 할 때까지 위임 큐를 멈추고 `message`를
   전달한다(v0.2.57, `docs/04`). 상태는 `grok_error` 그대로다.
9. `rateLimited: true`면 모델 API가 그 턴을 요청 한도·용량 초과로 거절한 것이다(HTTP 429 — xAI의 `resource-exhausted`, 예를 들어
   모델이 "at capacity"). 곧바로 다시 보내면 같은 답일 가능성이 크니, 그 작업은 기다린 뒤에 다시 넣는다 — 용량 초과면 몇 분,
   `message`가 따옴표로 실은 말이 기다릴 시간을 대면 그만큼. 같은 응답에 `billingCaveat`가 있으면 설정의 모델 자체 키로 보낸
   요청의 거절일 수 있다 — `message`가 그렇게 덧붙인다. 상태는 `grok_error` 그대로다(v0.2.63, `docs/04`). 429인데 grok이 찍은 말에 그 표시가 없으면(서버의 말만 있는 본문)
   이 필드는 없고 `message`는 grok의 원문이다.
10. `status: "timeout"`이면 grok이 아직 일하는 중에 예산이 끝난 것이다. 세션 기록을 읽었으면 `partial`(그때까지의 도구 호출 수·마지막
    메시지·추론 요약의 끝 — 판정이 아니다)과 `filesWritten`이 실린다. `filesWritten`부터 검토하고 `message`가 드는 수를 따른다 — 멈춘
    예산이 그 도구의 기본값(delegate 600,000·verify 900,000·plan 1,200,000)보다 짧았던 한 작업은 세션을 이어 기본값 이상으로, 여러 갈래
    작업은 한 호출에 주장·작업 하나로 나눠 독립인 것은 병렬로, 또는 세션을 이어 정리를 요청한다. 기본값 이상에서 멈춘 것을 더 큰 예산으로
    다시 넣지 않는다(v0.2.64·`docs/specs/2026-12-22-delegation-time-budget.md`, `docs/04` "세션 기록에서 읽는 것"). `filesWritten`은 auth_error가 아닌 모든 결말에 실릴 수 있다 — git 밖에서도 grok의 쓰기·편집 도구가 쓴 파일이고, 없으면 "읽지
    못했다"이지 "쓴 파일이 없다"가 아니다. 실행 전에 거절된 `blocked`는 결말이 아니다 — 실행이 없어 이 필드도 없다.

## 의사코드 (Task Manager)

**루프 본문은 [`examples/orchestrator-consumer.md`](../examples/orchestrator-consumer.md)
"Minimal loop"에 한 벌만 둔다.** 여기 사본을 두었을 때 같은 버그를 두 번 고쳤고
(`docs/releases/v0.2.14.md`), 그 뒤 두 사본이 **같은 스코프 버그**를 함께 갖고 있었다.

계약이 규정하는 것은 코드가 아니라 아래 두 규칙이다 — 소비자는 어떤 언어로 구현하든 이것을 지킨다.

- **plan 단계는 1회용이다.** 휴먼 게이트를 통과한 뒤 `step.tool`을 재사용하면
  `grok_build_plan`을 다시 부르고 **영원히 위임하지 않는다** — 그 분기에서 `step.tool`이 쥐고
  있던 값이 정확히 `"grok_build_plan"`이기 때문이다. 승인 후 호출할 tool은
  `suggestedTool`이 `grok_build_verify`면 그것, 아니면 `grok_build_delegate`다.
  거절되면 `handle_with_claude`로 돌아간다.
  (`afterPlanGate`가 in-plugin으로 같은 계산을 하지만 **어떤 MCP tool도 반환하지 않고**
  패키지는 `private`이라 외부 소비자가 직접 구현한다. tool 선택 외에 두 플래그도 함께 정한다 —
  `worktree = suggestedFlags?.worktree ?? true`, `check = tool === "grok_build_verify" ||
  !!suggestedFlags?.check`.)
- **호출별 `authMode`는 없다.** `billing`은 서버 설정에서 파생되므로 소비자는 기대값과
  대조만 하고(`result.billing === expectedBilling`), 자동 커밋하지 않는다. 이 대조는 과금 경로의 확인이지 실행 여부가
  아니다 — 실행 전에 거절된 응답(`status: "blocked"`)도 같은 `billing`을 싣는다. 실행 여부는 `isError`·`status`가 말한다.

## 픽스처 · 예제

| 자산 | 용도 |
|---|---|
| [`docs/specs/samples/route-decision-examples.json`](specs/samples/route-decision-examples.json) | `risk`/`worker`/**`nextAction`** 기대값 |
| `mcp-server/test/routing.test.ts` | 픽스처 기계 검증 |
| [`examples/orchestrator-consumer.md`](../examples/orchestrator-consumer.md) | 소비자 복사 의사코드 + 슬래시 경로 |

## 안전 불변식 (소비자도 지킬 것)

| 불변식 | 위반 시 |
|---|---|
| route 결과가 `claude`면 Grok tool 호출 금지 | 잘못된 위임·보안 사고 위험 |
| 자동 커밋/PR 금지 | 품질 게이트 우회 |
| 서버 `GROK_BUILD_AUTH_MODE`만으로 과금 | 호출별 모드 누수 |
| 요청 한 줄을 10 MiB보다 넉넉히(64 KiB 이상) 작게 둔다 — JSON 이스케이프 뒤의 바이트로(`docs/04` "요청 한 줄은 10 MiB까지") | 그 요청과 그 뒤 요청, 처리 중이던 요청까지 응답이 없고 서버를 더 쓸 수 없다(v0.2.41부터) |
| `billing` 필드를 기대 모드와 비교 (`observeBilling`) | 서버 `GROK_BUILD_AUTH_MODE`가 소비자 기대와 다른 불일치를 놓침. 태그 아래 누수(per-model `api_key`/`env_key`, `[model_providers]`에서 물려받은 키, `base_url` redirect)는 이 비교로 탐지되지 않는다 — config.toml의 모델별 키와 물려받은 키는 결과의 **`billingCaveat`** 가 따로 알린다(v0.2.33, 상속은 v0.2.40, `docs/04`). 소비자는 그 필드를 사람에게 전달하되 그것으로 흐름을 멈추지 않는다 |
