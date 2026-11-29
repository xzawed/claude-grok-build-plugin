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
- 실제 홈에서는 둘만 돌렸다: `du --json`과 `sessions list -n 3 --all`. 루프백이 없어 요청은 기록하지 않았다 — 요청 수는 버릴 홈에서
  잰 것이다.
- 남은 프로세스는 실행마다 셌다. 버릴 홈의 측정은 이름이 `grok`으로 시작하는 프로세스의 전후 차이를, 번들과 401·로그아웃 측정은
  명령줄에 그 실행의 표식(버릴 폴더 경로)이 든 프로세스를 PowerShell에서 셌다. 모두 0이었다. 머지 전 리뷰어는 모든 프로세스의 전후
  스냅숏으로 다시 세어 같은 답을 얻었다.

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
- **모두-401과 로그아웃(머지 전 리뷰가 연 질문, 같은 날 잼).** 거절된 세션은 모든 요청에 401을 받는다. 그래서 루프백이 모든 요청에
  401로 답하는 경우와, `auth.json`이 없는 경우를 같은 방법으로 쟀다. 네 명령 모두 로그인을 시작하지 않았고 exit 0이었다.
  - 로그아웃이면 sessions는 인증 헤더 없이 묻고 로컬 세션을 찍었고, gc는 요청을 하나도 보내지 않았다.
  - 그래서 읽기에는 위임 같은 사전 인증 확인을 두지 않는다. 로그아웃이어도 로컬 세션은 읽을 수 있다.
- **검색어(머지 전 리뷰가 연 질문).** 요청의 전체 URL을 기록했다. list는 `/v1/sessions/search?limit=100`, search는 거기에
  `&query=<검색어>`를 붙인다 — 검색어가 xAI API로 간다. `-n`과 상관없이 `limit=100`이다.
- **"Total: N".** 시드 둘을 한 폴더에 두고 `-n 1`과 `-n 5`로 찾았다. 둘 다 1이었다(찾은 것이 하나였다). 그래서 보여 준 수인지 모든
  일치인지는 가르지 못했다.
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
  - 모델별 같은 수(`byModel`). grok의 출력에 `modelUsage`가 없으면 빼고, 읽을 수 없는 `modelUsage`는 실패다 — 빈 `byModel`은 "돈 모델이
    없다"는 말이 된다(머지 전 리뷰의 원칙을 이 읽기에도 맞췄다).
  - 그 밖의 선택 필드도 같다. grok이 찍지 않았거나 `null`로 찍은 것은 빼고, 다른 형으로 찍은 것은 실패다(머지 전 재검토).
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
  - 읽을 수 없는 모양은 빈 목록이 아니라 실패다(머지 전 리뷰): 배열이 아니거나 `null`인 `worktrees`·`top_level_dirs`, 항목의 키가 바뀐
    `top_level_dirs`. 두 키가 없으면 필드를 빼서, "워크트리가 없다"거나 "폴더가 없다"고 말하지 않는다.
  - 나머지 필드는 usage와 같다: 찍지 않았거나 `null`이면 빼고, 다른 형이면 실패다.
  - `--clean`·`--clean-orphaned`·`--yes`는 넘기지 않는다.
- **`grok_gc_preview`.** `grok worktree gc --dry-run --max-age <시간>h`를 돌린다.
  - `max_age_days`(기본 7)를 시간으로 바꿔 넘기고, 최소는 1h다. 1.0.92는 단위 없는 수를 거부한다.
  - 36500일(100년)을 넘으면 실행하지 않고 거절한다. 스키마는 양수면 다 받는데(zod 4.6.7은 1e300도 받았다), 그만큼 큰 시간은 지수
    표기(`2.4e+301h`)로 grok에 간다 — Grok 반증이 `turn`의 같은 모양을 짚은 뒤 찾았다.
  - 돌려주는 것: `dryRun: true`·`deadRecords`·`expiredWorktrees`·`skippedGuarded`, 그리고 `report`(원문).
  - 보고에 "Dry run: no changes made." 줄이 없으면 실패다. 그 줄 없는 개수를 미리보기로 보이지 않는다(머지 전 리뷰).
  - 세 개수는 1.0.92처럼 저마다 한 줄에 하나의 수로 있어야 한다. 빠지거나, 이름이 바뀌거나, 읽을 수 없는 수거나, 두 번 나오면
    실패다 — 하나를 빼고 보이거나 틀린 수를 보이지 않는다(머지 전 재검토).
  - 보고의 그 밖의 줄은 `unparsedLines`로 싣는다(20줄까지, 잘랐으면 `unparsedLineCount`). 세 개수를 보고의 전부로 보이지 않게
    한다(머지 전 재검토 2회차).
  - `-f`/`--force`는 넘기지 않는다.
  - 시작 때 xAI API에 GET(설정·번들)을 낸다는 것을 설명에 둔다.

### 3. `grok_build_sessions` (새 도구)

- **입력.**
  - `action`: `list` | `search`.
  - `query`: search에 필수다. 비지 않은 한 줄이고 200자까지다. `--` 뒤에 넘기므로 `-`로 시작해도 플래그가 되지 않는다.
  - `limit`: 1–100, 기본 20(grok과 같다).
  - `all`: list만. 모든 폴더의 세션이다.
  - `cwd`: grok이 실행되고 목록이 좁혀지는 폴더다. 없으면 서버의 작업 폴더다.
  - 삭제는 없다. `/grok:sessions`의 삭제는 `grok_cli`로 남는다.
- **돌려주는 것.**
  - `sessions`: UUID로 시작하는 줄마다 `{ id, lines }`. `lines`는 그 줄과 바로 이어지는 들여 쓴 줄이고, 원문 그대로다(색 코드는 뗀다).
  - `count`;
  - `warnings`: stderr의 `warning:` 줄(클라우드 조회 실패 등). stderr의 다른 줄은 `otherStderr`로 싣는다;
  - `scope`(`folder` | `all`)와 `cwd`(runGrokCli가 정한, grok이 실제로 돈 폴더);
  - search의 `total`("Total: N" — 1.0.92의 철자 그대로, 콜론 뒤 빈칸 하나와 앞에 0을 덧붙이지 않은 수);
  - `unparsedLines`: 잰 적 없는 종류의 줄. 버리지 않고 싣는다.
  - `unparsedLines`·`otherStderr`는 20줄까지다. 잘랐으면 `unparsedLineCount`·`otherStderrCount`가 원래 줄 수를 말한다.
- **잰 줄만 잰 줄로 본다.** list에서 표의 줄로 보는 것은 잰 머리글(열 이름이 같은 줄, 칸 넓이는 따지지 않는다)과 "(no label)"뿐이다.
  다른 괄호 줄은 행 옆에서도 `unparsedLines`로 간다 — 아니면 "(18 more sessions not shown)" 같은 말이 사라진다(머지 전 재검토).
- **읽지 못하면 실패(머지 전 리뷰의 MAJOR).** 읽은 항목이 없을 때 빈 목록으로 받는 것은 그 action의 잰 빈 출력뿐이다 — list는
  "No sessions found.", search는 "Total: 0". 그 밖의 줄이 있거나, "Total: N"이 0보다 큰데 하나도 읽지 못하면 실패다. 들여 쓴 행이나
  색 코드처럼 1.0.92에서 보지 못한 모양을 "세션 없음"으로 말하지 않기 위해서다.
  - 표 머리글과 그룹 라벨("(no label)")도 "그 밖의 줄"이다. 1.0.92는 그 둘을 행 위에만 찍었고, 세션이 없는 폴더에는 "No sessions
    found."를 찍었다(실측). 그래서 행 없이 그 둘만 있으면 실패다.
  - 다른 action의 빈 출력도 그 action에서는 잰 적이 없다. list는 "Total:"을 찍지 않았고, search는 "No sessions found."를 찍지 않았다.
  - 1.0.92는 "Total:" 줄을 한 번 찍었다. 두 번째 "Total:" 줄은 잰 적 없는 종류의 줄로 본다. 새 합계로 읽으면 "Total: 3" 뒤의
    "Total: 0"이 빈 목록이 된다. "Total:0"·"Total: 00" 같은 다른 철자도 잰 적 없는 줄이다(Grok 반증 3회차).
  - 아무 줄도 없는(비었거나 빈 줄뿐인) stdout도 실패다. 잰 빈 출력은 둘 다 그 사실을 말하는 줄을 찍었다.
  - 빈 목록 옆에 잰 적 없는 stderr 줄(오류 등)이 있으면 실패다. 행 옆의 "No sessions found."는 행과 어긋나는 줄이라
    `unparsedLines`로 간다.
  - grok의 출력을 읽지 못한 실패는 grok의 stderr 끝(`stderrTail`)을 싣는다. 그곳의 경고가 까닭일 수 있다.
- **풀어 쓰지 않는 것.** 열 이름이나 날짜는 풀지 않는다. 표 모양은 grok이 바꿀 수 있고, 안정적인 것은 id 줄이다(기능 보강 문서의 "잴 것").
- **설명에 둘 것.** 클라우드 세션을 묻는 GET 하나를 xAI API에 보낸다(세션이 있으면 인증된다). search는 그 요청에 검색어를 싣는다. 모델
  호출은 아니다.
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
   `-f`·`delete`)는 어떤 입력으로도 `--` 앞의 argv에 오지 않는다 — 테스트가 argv를 리터럴로 비교한다. `--` 뒤의 검색어는 grok이
   검색어로 읽는다(`delete`라는 검색어도 그렇다).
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
- **401과 로그아웃.** 위 "1.0.92에서 잰 것"의 401 줄과 모두-401·로그아웃 줄이다.
  - 번들을 거치지 않고 grok을 직접 띄워, probe들의 A68 정지를 건 채 쟀다. 번들을 거치면 grok은 손자가 되고, win32의 래퍼 정지는 grok만
    멈춰 브라우저가 남을 수 있기 때문이다.
  - 세 조건(그 요청만 401, 모두 401, `auth.json` 없음) 모두 로그인을 시작하지 않았다.
  - 번들은 같은 grok을 같은 인자로, `buildGrokEnv`의 env로 띄운다. 번들을 거친 401·로그아웃 측정은 하지 않았다.
  - 로그인이 시작되는 경우는 `runGrokCli`의 로그인 감시가 `grok_cli`와 같은 안내로 끝낸다. 경고는 sessions의 `warnings`로 나온다.
- **머지 뒤.** 같은 하네스를 설치 캐시에 돌린다.
