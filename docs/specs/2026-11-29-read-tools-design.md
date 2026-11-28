# 설계: 읽기 보강 — 세션 사용량, grok 홈의 du·gc 미리보기, `grok_build_sessions` (2차 순서 5번)

> **상태 — 2026-11-29 작성, v0.2.58로 구현(`docs/releases/v0.2.58.md`).** 남은 작업 계획(`docs/plans/2026-11-04-residual-plan.md`)의 2차 순서 5번이다. 할 일은 기능 보강
> 할 일 문서(`docs/plans/2026-10-12-grok-enhancement-backlog.md`)의 세 항목이다:
> - P1 usage 읽기;
> - P2 `du --json`·`worktree gc --dry-run`;
> - P2 `sessions list`·`sessions search`.
>
> 2026-11-29 오너가 아래 1.0.92 측정을 보고 정했다. 네 읽기를 모두 넣고, sessions는 새 도구로 둔다(선택지 "넷 다 넣음 (권장)"과
> "새 도구 grok_build_sessions (권장)").

## 왜

지금도 `grok_cli`로 돌릴 수 있는 읽기를 구조화한다. 원문 대신 필요한 필드만 돌려주고, 위험한 플래그는 래퍼가 막고, 위임 이력에는 행을
남기지 않는다. 계획의 목표는 모델 호출 0이고, 지켜보며 잰다.

## 1.0.92에서 잰 것 (2026-11-29, win32, 쿼터 0)

**조건.**
- 버릴 홈에 합성 세션을 두고, 이 셸의 GROK_*·XAI_* 변수를 모두 뺐다.
- grok의 API 주소 둘은 모든 요청을 기록하고 404로 답하는 루프백으로 돌렸다.
- 시드는 이 머신의 실제 세션 둘이다. 이 세션이 돌린 Grok 반증 실행이라 사용자 비밀은 없고, 원래의 인코딩된 폴더 이름 그대로 복사했다.
- 실제 홈에서는 둘만 돌렸다: `du --json`(요청 0)과 `sessions list -n 3 --all`(인증된 GET 하나).
- 모든 경우에 끝난 뒤 남은 grok 프로세스는 0이었다.

| 명령 | 결과 | 루프백 요청 |
|---|---|---|
| `usage <id>` | exit 0, JSON. `sessionId`·`updatedAt`·`session`(토큰·`modelCalls`·`costUsdTicks`·`turnCount`·`primaryModelId`·`modelUsage`)·`turns`(턴마다 같은 필드) | 0 |
| `usage <id> <턴>` | exit 0, 같은 JSON에 그 턴 하나 | 0 |
| `usage -- <id>` | exit 0, 같은 JSON | 0 |
| `usage <id> --json` | exit 2. `--json`은 요금제 한도용이라 세션 id와 함께 쓸 수 없다 | 0 |
| `usage <없는 id>` | exit 1, "Error: Session '…' not found." | 0 |
| `usage <id> 99` | exit 1, "Error: Turn 99 not found in session '…'." | 0 |
| `du --json` | exit 0, JSON `schema_version` 3. `grok_home`·`total_bytes`·`top_level_dirs`·`worktrees`·`registry` 등 | 0 |
| `worktree gc --dry-run --max-age 7d` (또는 `12h`, 또는 `--max-age` 없이) | exit 0, 글. "Dry run: no changes made." 뒤에 "Dead records removed: N"·"Expired worktrees removed: N"·"Skipped (guarded): N" | 시작 때 GET 넷(`/v1/settings` 둘, `/v1/bundle/archive`, `/v1/subagents/bundle`) |
| `worktree gc --dry-run --max-age 7` | exit 1, "invalid duration: 7 (expected e.g. 7d, 24h, 30m, 60s)". GET 넷은 그 전에 나간다 | 4 |
| `sessions list -n 5`, `--all`을 붙여도 | exit 0, 표. "(no label)" 줄, 머리 "SESSION ID CREATED UPDATED SOURCE SUMMARY", 줄마다 UUID로 시작한다. 기본은 현재 폴더의 세션만이고, `--all`은 모든 폴더 | `GET /v1/sessions/search` 하나. 클라우드 세션을 묻는 것이고, 실패하면 stderr에 경고("couldn't list cloud sessions: …")를 남기고 exit 0 |
| `sessions list -n 0` | exit 0, "No sessions found." | 1 |
| `sessions search -n 5 -- <q>` | exit 0. 항목마다 "<UUID> (score: …)  <날짜>" 줄과 들여 쓴 요약·발췌 줄, 끝에 "Total: N". 현재 폴더만 찾는다 — 다른 폴더에서는 "Total: 0" | 1 |
| `sessions search -n 5 -- -STATIC` | exit 0, `-`로 시작하는 검색어도 `--` 뒤에서는 검색어다 | 1 |
| `sessions search -STATIC` (`--` 없이) | exit 2, clap이 `-S`를 플래그로 읽는다 | 0 |

- 실제 홈: `du --json`은 같은 스키마였다(이 머신의 grok 워크트리는 0개). `sessions list`는 같은 표였다(클라우드 조회가 성공해 경고가 없다).
- 모델 경로(`/responses`·`/chat/completions`)를 부른 명령은 없다 — 모델 호출 0이다.
- 모델 카탈로그(`/v1/models`)를 물은 명령도 없다. 그래서 거절된 세션의 로그인 경로(계약 §7 E)가 그 요청에서 시작되지는 않는다.
- **401(완료 기준 4, 같은 날 잼).** 루프백이 읽기의 그 요청에만 401로 답했다(`/v1/sessions/search`, gc는 `/v1/settings`). grok은
  probe들의 A68 정지(`scripts/sign-in-stop.mjs`)를 건 채 직접 띄웠다. 세 경우 모두 로그인을 시작하지 않았고, `auth.json`은 그대로이며,
  exit 0이었다. 남은 프로세스는 0이다.
  - `sessions list`: stderr에 "warning: couldn't list cloud sessions: session search: Your auth token is invalid or expired. Run
    `grok login` to re-authenticate."를 남기고 로컬 세션을 그대로 찍었다.
  - `sessions search`: 같은 경고("warning: remote session search failed: …")를 남기고 로컬 결과를 찍었다.
  - `worktree gc --dry-run`: 경고 없이 같은 보고를 찍었다.
- 1.0.92의 `grok usage`는 세션 id를 빼면 요금제의 사용량 한도를 찍는다("needs Grok's background service"). 이 묶음 밖이다(아래 "하지
  않는 것").

## 설계

**공통.** 네 읽기 모두 `runGrokCli` 위에서 돈다. 그래서 다음을 그대로 물려받는다:
- 거부 단어와 프롬프트 판별;
- cwd 검증(절대 경로, win32에서 이름이 바뀌는 경로, 존재);
- `buildGrokEnv`와 맨 앞의 `--no-auto-update`;
- 시간 제한과 로그인 감시(A68).

`runGrokCli`의 결과에서 stdout은 잘린다. 그래서 내부 콜백(`onOutput`)을 더해 잘리기 전의 stdout·stderr를 읽는다. 함수라서 MCP 입력으로는
넘어올 수 없고, `grok_cli`의 표면은 바뀌지 않는다. 읽기는 위임 이력에 행을 남기지 않는다 — 잘못 남긴 행은 `lastSession`을 오염시킨다(A53).
사용자 입력은 검증한 뒤 인자 배열로만 넘긴다.

### 1. `grok_build_usage` — `session_id`, `turn`

- **입력.** `session_id`는 UUID 꼴만 받는다(대소문자 무관). 다른 것은 spawn 없이 거부한다. `turn`은 양의 정수이고, `session_id`와 함께만
  쓴다. 실행은 `grok usage -- <id> [turn]`이다.
- **돌려주는 것.** `session_id`가 있으면 위임 이력 요약 대신 그 세션(또는 그 턴)의 수만 돌려준다:
  - `sessionId`·`updatedAt`, 그리고 `turn`을 줬으면 그 번호;
  - `model`(`primaryModelId`);
  - 토큰: `inputTokens`·`cachedReadTokens`·`cacheCreationTokens`·`outputTokens`·`reasoningTokens`·`totalTokens`;
  - `modelCalls`;
  - 모델별 같은 수(`byModel`).
- **싣지 않는 것.** 달러(`costUsdTicks`)는 청구가 아니고, `turnCount`는 턴이 모델 호출이 아니라서다(기능 보강 문서).
- **토큰 함정**은 도구 설명과 `docs/04`에 둔다(계약 §2):
  - `inputTokens`는 캐시 읽기를 포함한다;
  - `reasoningTokens`는 `outputTokens`의 일부다;
  - `totalTokens`에 다시 더하지 않는다.
- **`cwd`.** grok이 실행될 폴더다. 상대 `GROK_HOME`은 그 폴더를 따른다(A35). 없으면 서버의 작업 폴더다.
- **실패.** 없는 세션이나 턴은 `ok: false`와 grok의 말을 돌려준다. 출력이 JSON이 아니면 `ok: false`와 원문의 끝을 돌려준다.

### 2. `grok_build_worktree` — `grok_du`, `grok_gc_preview`

이 둘은 래퍼의 워크트리(`~/.grok-build/worktrees`)가 아니라 grok 자신의 홈과 워크트리를 읽는다. 그 차이를 이름(`grok_` 접두사)과 설명에 둔다.
`cwd`는 다른 동작처럼 필수이고, grok이 실행될 폴더다.

- **`grok_du`.** `grok du --json`을 돌린다.
  - 고른 필드만 돌려준다: `schemaVersion`·`grokHome`·`totalBytes`·`topLevelDirs`·`rootFilesBytes`·`worktrees`(grok이 준 그대로)·`registry`.
  - `--clean`·`--clean-orphaned`·`--yes`는 넘기지 않는다.
- **`grok_gc_preview`.** `grok worktree gc --dry-run --max-age <시간>h`를 돌린다.
  - `max_age_days`(기본 7)를 시간으로 바꿔 넘기고, 최소는 1h다. 1.0.92는 단위 없는 수를 거부한다.
  - 돌려주는 것: `dryRun`(보고에서 "Dry run: no changes made." 줄을 봤는지)·`deadRecords`·`expiredWorktrees`·`skippedGuarded`, 그리고
    `report`(원문).
  - `-f`/`--force`는 넘기지 않는다.
  - 시작 때 xAI API에 인증된 GET을 낸다는 것을 설명에 둔다.

### 3. `grok_build_sessions` (새 도구)

- **입력.**
  - `action`: `list` | `search`.
  - `query`: search에 필수다. 비지 않은 한 줄이고 200자까지다. `--` 뒤에 넘기므로 `-`로 시작해도 플래그가 되지 않는다.
  - `limit`: 1–100, 기본 20(grok과 같다).
  - `all`: list만. 모든 폴더의 세션이다.
  - `cwd`: grok이 실행되고 목록이 좁혀지는 폴더다. 없으면 서버의 작업 폴더다.
  - 삭제는 없다. `/grok:sessions`의 삭제는 `grok_cli`로 남는다.
- **돌려주는 것.**
  - `sessions`: UUID로 시작하는 줄마다 `{ id, lines }`. `lines`는 그 줄과 이어지는 들여 쓴 줄이고, 원문 그대로다.
  - `count`;
  - `warnings`: stderr의 `warning:` 줄(클라우드 조회 실패 등);
  - `scope`(`folder` | `all`)와 `cwd`.
- **풀어 쓰지 않는 것.** 열 이름이나 날짜는 풀지 않는다. 표 모양은 grok이 바꿀 수 있고, 안정적인 것은 id 줄이다(기능 보강 문서의 "잴 것").
- **설명에 둘 것.** 클라우드 세션을 묻는 인증된 GET 하나를 xAI API에 보낸다. 모델 호출은 아니다.
- grok-worker 에이전트의 허용 목록에 넣는다(읽기 전용).

### 4. `accept-release` A17·A21

- **A17.** 정해진 폴더 `%TEMP%\accept-no-history-here` 대신 도구가 만든 빈 폴더를 쓰고, 끝나면 지운다. usage가 grok을 띄울 수 있게
  된 뒤로는 예측 가능한 폴더를 쓰지 않는다(계획).
- **A21.** 도구 목록에 `grok_build_sessions`를 넣되, 서버가 그 도구를 내세울 때만 넣는다. 옛 번들도 채점하기 때문이다.

## 하지 않는 것

- **요금제의 사용량 한도**(세션 id 없는 `grok usage`). 1.0.92의 새 기능이고 "Grok's background service"가 필요하다. 3번 묶음의
  "사용량이 돌아왔는지 알리지 않는다"와 닿지만, 범위 밖이고 재지 않았다 — 오너께 알린다.
- `du --clean`·`--clean-orphaned`, `worktree gc`의 실제 실행과 `-f`, `sessions delete`.
- status에 붙이기(기능 보강 문서), 위임마다 `grok usage`를 띄워 붙이기, 표의 열을 풀기.

## 완료 기준

1. 네 읽기가 위 설계대로 돈다. 버릴 홈·시드·루프백으로 배포 번들을 몰아 재면(쿼터 0) 모델 경로 요청 0, 남은 프로세스 0, 이력 행 0이다.
2. 잘못된 `session_id`, `session_id` 없는 `turn`, 빈 `query`, 범위 밖 `limit`은 spawn 없이 거부한다. 위험 플래그(`--clean*`·`--yes`·
   `-f`·`delete`)는 어떤 입력으로도 argv에 오지 않는다 — 테스트가 argv를 리터럴로 비교한다.
3. 실패는 `ok: false`·`isError: true`와 grok의 말이다. 없는 세션이나 턴을 래퍼가 꾸며 말하지 않는다.
4. 거절된 세션(401 루프백)에서 sessions·gc 읽기가 로그인을 시작하는지 잰다. 시작하면 `grok_cli`와 같은 안내로 끝난다(로그인 감시).
5. 문서를 맞춘다:
   - 도구 수(9→10)를 말하는 곳 전부;
   - `docs/04`의 세 절, 명령 셋(`/grok:sessions`·`/grok:usage`·`/grok:worktree`), README 두 판;
   - 계약의 1.0.92 읽기 명령 절, 기능 보강 문서와 계획의 "나간 것", `docs/09`, CHANGELOG, 릴리스 노트.
6. 검증의 바닥:
   - 새 테스트가 `main`의 소스에서 실패한다;
   - 변이가 모두 잡힌다 — 기준선 통과와 양성 대조 실패를 먼저 본다;
   - `npm test`·typecheck·`accept-release --repo`가 만점이다;
   - 리뷰어 기준(BLOCKER·MAJOR 0, 모든 지적 처분)과 Grok 반증 HOLDS.

## 측정 (머지 전·뒤)

- **머지 전.** 위 하네스를 배포 번들(`mcpcall`)로 다시 돌린다. 새 판과, 음성 대조인 v0.2.57을 비교한다(v0.2.57에서는 `session_id`가 모르는
  키이고, 새 동작은 enum 밖이며, 새 도구는 없다).
- **401.** 위 "1.0.92에서 잰 것"의 401 줄이다. 번들을 거치지 않고 grok을 직접 띄워, probe들의 A68 정지를 건 채 쟀다. 번들을
  거치면 grok은 손자가 되고, win32의 래퍼 정지는 grok만 멈춰 브라우저가 남을 수 있기 때문이다. 셋 다 로그인을 시작하지 않았으니,
  번들에서도 그 길은 열리지 않는다. 경고는 sessions의 `warnings`로 나온다.
- **머지 뒤.** 같은 하네스를 설치 캐시에 돌린다.
