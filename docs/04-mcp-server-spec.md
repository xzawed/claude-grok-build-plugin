# 04. MCP 서버 스펙

## 서버 레벨 설정

`.mcp.json`의 `env`(또는 프로세스 env)로 전달하는 `GROK_BUILD_AUTH_MODE`가 서버
기동 시 `resolveAuthMode()`로 읽힌다.

- `subscription`(기본, 미설정 시) — grok subprocess env에서 `XAI_API_KEY`·
  `GROK_CODE_XAI_API_KEY` 제거
- `api`(opt-in) — env의 위 두 키를 grok subprocess에 그대로 통과
- 그 외 값 — 서버 기동 시 에러로 즉시 실패(fail fast), 잘못된 값으로 조용히
  구독/API 어느 쪽으로도 새지 않게 함
- **호출별 오버라이드는 없다** — 모드는 서버 인스턴스 하나에 고정. 근거:
  `docs/02-auth-strategy.md`, `docs/specs/2026-07-12-two-track-auth-design.md`

### 워커 안에서는 모든 tool이 거절한다 (`GROK_BUILD_WORKER`, A34)

이 서버가 띄우는 모든 grok에는 env `GROK_BUILD_WORKER=1`이 붙는다(`env.ts`의 `buildGrokEnv`).
grok은 설치된 Claude Code 플러그인을 자기 것으로 로드하므로, 워커 안에서 **이 서버의 사본**이
그 env를 물려받아 뜬다. 그 사본은 10개 tool을 목록에 그대로 두되, 인자가 유효한 호출이면 무엇이든
`isError: true`와 `{"status":"blocked","reason":"inside_grok_worker","message":…}`로 답하고
**아무것도 실행하지 않는다**(grok spawn 없음, 이력 행 없음). 인자 검증 실패는 그보다 먼저 검증
오류로 돌아온다. 거절 문구는 변수 이름을 말하지 않는다 — 읽는 쪽이 워커 모델이기 때문이다.

- 왜: 워커가 이 서버로 또 다른 grok을 띄워 **다른 디렉터리**를 고르면, 그 편집은 바깥 위임 결과의
  `filesChanged`에 보이지 않는다. 실측과 grok 쪽 로드 동작은 `docs/specs/grok-cli-contract.md` §14가
  원천이다.
- 숨기지 않고 거절하는 이유: 도구가 없으면 워커가 그것을 찾느라 턴을 태운다(실측 10턴).
- **닫는 범위:** 이 플러그인의 tool을 거치는 경로뿐이다. `--always-approve` 워커는 셸을 쥐고 있어
  `grok`을 직접 실행할 수 있다 — 그것은 이 플러그인의 표면이 아니며, 이 변경은 경계가 아니다.
- **작동 조건:** 사본은 grok이 **로드한 설치본**이다. 표식을 붙이는 쪽(워커를 띄운 서버)과 거절하는
  쪽(그 설치본) 둘 다 0.2.32 이상이어야 한다 — 플러그인 갱신 뒤 **재시작한 세션부터** 보호된다.
- **전제의 감시:** 표식 상속은 grok의 동작이다. `npm run probe:contract`의 `workerMarker`가 매번 다시
  재고, 표식이 도달하지 않으면 `--strict`가 실패한다. 그 단계가 합성 세션을 거절되지 않게 하는 방법과 이유는 계약 §14(A68).
- `GROK_BUILD_WORKER=1`인 셸에서 Claude Code를 띄우면 이 플러그인의 모든 tool이 거절한다. 워커가
  처음 띄운 에디터나 터미널 멀티플렉서에서 연 셸은 그 변수를 물려받을 수 있다.

### 요청 한 줄은 10 MiB까지 (MCP SDK의 stdio 기본값, v0.2.41부터)

서버는 stdio로 JSON-RPC를 한 줄씩 읽는다. v0.2.41이 번들한 MCP SDK(한도는 1.30.0부터)는 읽을 때마다 아직 줄바꿈이 오지 않은
앞부분에 새로 읽은 덩어리를 더해 보고, 그것이 10 MiB(10 × 1024 × 1024 = 10,485,760바이트)를 넘으면 버퍼를 버리고 전송을 닫는다.
그 전 번들(SDK 1.29.0)에는 한도가 없었다. 아래는 2026-10-09 실측이다(win32의 Node 22.18, 머지 전 검토의 Linux 컨테이너 Node 22.23·20.20과
stdin highWaterMark를 64 KiB로 바꾼 win32). 첫 두 항목은 `test/stdio-limit.test.ts`가 배포 번들로 CI의 두 플랫폼에서 지키고, 나머지는 관찰이다.
SDK v2(2.4.0)도 같은 상수를 쓴다(`STDIO_DEFAULT_MAX_BUFFER_SIZE` = 10 × 1024 × 1024 — `serveStdio`가 기본값으로 연다). 2026-11-28에
v2 번들로 다시 쟀다(win32, Node 22.18): 두 프로토콜 계열 모두 경계와 결말이 같고, 그 테스트가 두 계열로 지킨다. 2026-07-28 계열의 줄에는
요청마다 붙는 `params._meta`(약 190바이트 — `clientInfo`에 따라 다르다; 이 레포의 도구에서 182~193바이트)도 센다.

- **경계.** 따로 쓴 줄은 줄바꿈까지 정확히 10,485,760바이트면 응답을 받고, 1바이트 더 길면 받지 못한다. 바이트는 클라이언트가 보낸
  줄 그대로 — JSON 이스케이프 뒤의 UTF-8로 — 센다(`JSON.stringify`라면 한글 한 글자 3바이트, 따옴표·줄바꿈 2바이트).
- **그 뒤.** 전송이 닫히면 그 요청과 그 뒤 요청에 응답도 오류도 없다 — 이 서버는 그 오류를 기록하지 않는다. 한도를 크게(512 KiB)
  넘은 줄은 그것만으로 프로세스를 exit 0으로 끝낸다.
- **처리 중이던 요청.** 그 응답도 버려진다(머지 전 검토가 핸들러 하나만 늦춘 번들 사본으로 쟀다). 전송이 닫히면 SDK가 요청마다의 중단
  신호를 울리고, 서버는 그때 돌던 grok을 멈춘다(A106 — 아래 "호출자가 떠나면").
- **프로세스가 끝나는 때.** 전송이 닫히면 stdin은 멈추지만 Node는 스트림 highWaterMark만큼 더 받아 둔다 — 닫힌 뒤 들어온
  바이트(그 줄의 나머지든 다음 요청이든)가 그만큼 차면 exit 0으로 끝났고, 모자라면 응답 없이 살아 있었다. 그 값은 서버를 실행하는
  Node의 기본값이다 — Node 22·24는 win32에서 16 KiB, 그 밖에서 64 KiB이고 Node 20은 16 KiB다(Node 소스의 `defaultHighWaterMarkBytes`;
  잰 값은 win32 22.18 16 KiB, Linux 22.23 64 KiB, Linux 20.20 16 KiB이고, win32에서 64 KiB로 바꾸면 Linux 22.23과 같은 문턱이
  나왔다). 512 KiB 넘은 줄은 잰 모든 Node에서 끝났다. 돌던 핸들러가 있으면 그 뒤에 끝난다. 어느 쪽이든 그 서버는 더 쓸 수 없다.
- **같은 읽기의 다음 메시지.** 검사는 줄마다가 아니라 읽기(최대 64 KiB)마다다 — 줄바꿈이 든 읽기에 함께 온 뒤 바이트도 센다. 몇
  바이트 작으면 되는지는 읽기가 끊기는 자리와 뒤 요청 크기에 달렸다(Linux 컨테이너 Node 22.23: 200바이트 작은 요청 + 300바이트 요청 →
  둘 다 무응답; win32 Node 22.18: 100바이트 작은 요청 + 작은 요청 → 응답, 앞에 요청이 하나 더 붙으면 무응답). 64 KiB 이상 작은 줄만 끊기는 자리와 상관없이
  응답을 받았다. 프롬프트를 직접 넣는 오케스트레이터(`docs/07`)는 한 요청을 10 MiB보다 64 KiB 이상 작게 둔다.
- SDK를 올려 경계가 움직이거나 서버가 그 오류를 기록하기 시작하면 이 절과 그 테스트를 같이 고친다.

### 두 프로토콜 계열 (MCP SDK v2)

서버는 `@modelcontextprotocol/server`(SDK v2)의 `serveStdio`로 stdio 하나에서 두 계열을 받는다(`legacy: 'reject'`는 주지 않는다).
연결의 계열은 여는 교환이 정한다. 설계와 근거는 `docs/specs/2026-11-28-mcp-v2-dual-protocol-design.md`.

- **2025 계열.** `initialize`(protocolVersion을 협상한다 — 2024-11-05로 여는 옛 클라이언트도 받는다) → `notifications/initialized`.
- **2026-07-28 계열.** `initialize`가 없다. 첫 요청 `server/discover`가 `supportedVersions: ["2026-07-28"]`와 capabilities를 돌려주고,
  요청마다 `params._meta`에 `io.modelcontextprotocol/protocolVersion`·`clientInfo`·`clientCapabilities`를 싣는다(응답의 `_meta`에는 서버
  정보). SDK v1로 만든 번들은 `server/discover`에 −32601 "Method not found"로 답한다.
- **Claude Code가 고르는 계열.** 2.1.332는 서버를 한 번 띄우고 `server/discover`(2026-07-28)를 먼저 보낸다 — 이 번들에는 그 계열로
  붙고, SDK v1 번들에는 같은 프로세스에서 `initialize`(2025-11-25)로 돌아간다(2026-11-28, stdio 중계로 첫 교환을 기록해 잼).
- **두 계열에서 같은 것.** 도구 10개와 입력 스키마, 결과 모양(`isError`·`mode`·`billing`), capabilities(`tools.listChanged: true`),
  워커 안의 거절, 요청 한도(위). `test/dual-era-bundle.test.ts`가 배포 번들로 지킨다.
- **SDK v1 번들과 달라진 것과 같은 것** (두 계열 공통, 2026-11-28 v0.2.55 번들과 대조해 실측 — 다섯 항목 모두 v2 쪽을
  `test/dual-era-bundle.test.ts`(stdin은 `test/stdin-eof.test.ts`)가 지킨다):
  - 없는 도구 이름은 JSON-RPC 오류 −32602("Tool <이름> not found")로 답한다. v1은 같은 문구를 `isError` 결과로 돌려줬다.
  - 입력 검증 실패는 지금처럼 `isError` 결과다. 문구는 앞의 "MCP error -32602: "가 빠지고, 경로가 있는 오류는 `<경로>: <메시지>`로
    (v1은 `<메시지> at <경로>`), 오류가 여럿이면 쉼표로(v1은 줄바꿈) 잇는다 — `{task: 123, bogus: 1}`이면
    `Input validation error: Invalid arguments for tool grok_build_route: task: Invalid input: expected string, received number, Unrecognized key: "bogus"`.
  - 광고하는 입력 스키마의 `$schema`가 draft-07에서 `https://json-schema.org/draft/2020-12/schema`로 바뀌었고, 도구마다 붙던
    `execution: {"taskSupport": "forbidden"}`이 없다. 그 밖의 필드는 두 번들의 아홉 도구 모두 같다(v0.2.55와 v0.2.56을 비교한 것이다 —
    열째 도구 `grok_build_sessions`는 v0.2.58에서 생겼다).
  - `params` 없는 `tools/call`(2025 계열 — 2026 요청에는 늘 `_meta`가 실린다)은 −32602("Invalid tools/call request: …")다; v1은
    −32603. 그 밖의 모양이 틀린 프레임 — JSON이 아닌 줄, `jsonrpc`가 없는 요청, 문자열이 아닌 `method`, 문자열 `params`, 배치 — 은
    **v1과 같이** 답 없이 버리고, 서버는 다음 요청에 답한다.
  - 클라이언트가 stdin을 닫으면, 그때 아직 끝나지 않은 호출은 답을 받지 못한다 — 위임만이 아니라 git을 도는 `worktree`처럼
    비동기로 답하는 호출 모두다(전송이 이미 닫혔다; v1은 답을 썼다). 위임이면 그 grok을 멈추고 이력을 쓴 뒤 code 0으로 끝난다(A106 —
    그 전까지는 grok이 끝날 때까지 살았다). 그러니 요청을 한꺼번에 쓰는 클라이언트도 답을 다 읽을 때까지 stdin을
    열어 둔다. 그 테스트는 위임으로 두 계열에서 잰다.
- **호출자가 떠나면 grok도 멈춘다**(A106·A107). 답을 받을 쪽이 없는 grok이 편집과 사용량을 계속하지 않게 한다.
  - 떠나는 길은 셋이다: 클라이언트가 그 요청에 `notifications/cancelled`를 보낸다(Claude Code 2.1.356은 중단할 때 보낸다 — 실측), stdin을 닫는다(세션이 끝날 때),
    서버가 SIGINT·SIGTERM·SIGHUP을 받는다. grok을 띄우는 모든 도구가 같다.
  - 시간 예산이 찼을 때와 같은 방식으로 멈춘다(POSIX는 프로세스 그룹, win32는 grok 하나). 그때까지의 편집은 폴더에 남고, 이력에는 `status: "cancelled"`가 남으며,
    프롬프트 임시 파일은 지워진다. 답은 나가지 않는다 — 두 계열 모두 취소된 요청에는 답하지 않는다.
  - grok이 스스로 끝난 뒤에 온 취소는 그 실행의 결말을 바꾸지 않는다. grok을 띄우기 전에 온 취소는 아무것도 띄우지 않고 이력도 남기지 않는다.
  - 신호를 받은 서버는 130·143·129로 끝난다. 5초 안에 정리되지 않거나 두 번째 신호가 오면 바로 끝난다. SIGKILL과 전원 차단은 막을 수 없다. win32에서 다른 프로세스가
    서버를 종료시키면 신호가 오지 않지만, grok도 함께 끝난다(실측).
- **배포되는 검사 도구.** `.claude/tools/`는 SDK 없이 원시 JSON-RPC 줄로 두 계열을 말한다(`rpc-era.mjs`). `accept-release.mjs`는
  검사를 계열마다 돌리고, `mcpcall.mjs`는 `--era legacy|modern`을 받는다.

## Tool 목록

구현 SSOT: `mcp-server/src/server.ts` (10 tools). 번들 존재는 `test/tool-surface.test.ts`가 검증.

| # | Tool | 역할 |
|---|---|---|
| 1 | `grok_auth_check` | 인증만 |
| 2 | `grok_build_delegate` | 위임 편집 |
| 2b | `grok_build_plan` | 계획 미리보기 (셸·편집·쓰기·MCP 거부 규칙을 넘긴다; 읽기 전용 보장은 아니다 — §2b) |
| 3 | `grok_build_verify` | 위임 + 자기검증 프롬프트 (CLI 1.0에 `--check` 없음) |
| 4 | `grok_build_usage` | 이력 집계 |
| 4a | `grok_build_status` | 대시보드 (auth+usage, 구독 모드면 `billingCaveat`) |
| 4b | `grok_build_worktree` | worktree 수명 (+ grok 자신의 홈 읽기 둘, v0.2.58) |
| 4c | `grok_build_route` | 추천 + `nextAction` |
| 4d | `grok_build_sessions` | grok의 세션 목록·검색 (읽기 전용, v0.2.58) |
| 5 | `grok_cli` | 서브커맨드 패스스루 |

### 1. `grok_auth_check`

인증 상태만 확인. 위임을 실행하지 않는다.

**Input:** `{ cwd? }` — grok이 실행될 절대 경로(optional, v0.2.34). 상대 경로 `GROK_HOME`은 그 폴더 기준으로
풀린다 — grok이 그렇게 풀기 때문이다(계약 §8, docs/10 A35). 없으면 서버 자신의 폴더 기준이다.

**Output:**
```typescript
{
  ok: boolean;
  mode: "subscription" | "api";   // 현재 활성 모드
  billing: "subscription" | "metered_api";  // 모드에서 기대되는 과금 경로
  serverVersion: string;          // mcp-server/package.json 버전 (SSOT)
  reason?: "grok_not_installed" | "not_logged_in" | "no_api_key";
  message: string;   // 사용자에게 그대로 보여줄 한국어 안내 문구
  grokHomeNote?: string;  // GROK_HOME이 폴더에 따라 달라질 때(상대 경로; Windows는 드라이브 없는 \x도) — 이 답이 어느 폴더의 홈 기준인지 (v0.2.34) · 앞뒤에 공백 문자가 있을 때 — grok은 그 문자까지 경로로 쓴다 (v0.2.35) · 상대 경로 GROK_AUTH_PATH일 때 — 이 답이 어느 파일 기준인지 (v0.2.71)
}
```

**구현 개요 (`checkAuth`, `mcp-server/src/auth.ts`):**
1. 모든 응답에 `billing`(모드 매핑) + `serverVersion`(`getServerVersion`)을 부착
2. `where grok`(Windows) / `command -v grok`(POSIX)로 설치 여부 확인 → 없으면
   `grok_not_installed`
3. 모드 분기:
   - `subscription`: `authFilePath(env, 폴더)`(=`GROK_HOME`||`~/.grok` 아래 `auth.json`; 상대 `GROK_HOME`은
     grok이 실행될 폴더 기준) 존재 여부 확인 → 없으면 `not_logged_in`. `GROK_AUTH_PATH`가 있으면 그 파일만 본다(A110, v0.2.71 —
     `grokAuthPath`; 규칙은 계약 §10). 거절의 `message`는 세션의 자리를 정하는 변수를 말하고, `auth_error`의 `message`도
     그렇다(A122, v0.2.73 — `signInAdvice`)
   - `api`: env에 `XAI_API_KEY` 또는 `GROK_CODE_XAI_API_KEY` 존재 여부 확인 →
     없으면 `no_api_key`
4. 통과하면 `ok: true` 반환 (구독 모드의 스모크 테스트는 여기서 하지 않음 —
   비용/지연 문제, `docs/02-auth-strategy.md` 참고)

`grok_build_delegate`도 실행 전에 동일한 `checkAuth`를 선행 실행해, 인증 실패 시
subprocess를 아예 띄우지 않고 `status: "blocked"` 거절 객체로 답한다(아래 §2 "구현 개요"의 사전 확인 거절, A90).
그 확인은 **grok이 실행될 폴더**를 기준으로 한다(A35, v0.2.34): 보통은 `cwd`이고, `worktree: true`면
grok이 `--cwd <새 worktree>`로 뜨므로 `~/.grok-build/worktrees` 아래의 새 폴더다. 그 폴더는 아직 없으므로
**호출마다 새 이름의 가상 폴더**로 묻는다(`newWorktreeStandIn` — 고정 이름이면 누군가 미리 만들어 둘 수 있다,
Grok 반증·실측). 상대 `GROK_HOME`이 새 worktree 안(새 checkout)을 가리키면 세션이 있을 수 없어 worktree를
만들기 전에 거절되고, 밖으로 나가는 경로(`../x`)면 이름과 무관한 그 실제 경로를 확인한다. `cwd`가 저장소의 하위 폴더면 가상 폴더에도
그 하위 경로를 붙인다(A109, v0.2.71).
`billingCaveat`도 같은 폴더 기준으로 읽는다. 상대 `GROK_HOME`에서 거절되면 `message` 뒤에 `grokHomeNote`가 붙어
어느 홈을 봤는지 말한다 — `grok login` 안내만으로는 로그인이 사용자 터미널의 폴더에 떨어지기 때문이다.
Windows에서는 grok이 **여는** 이름으로 찾는다 — grok의 파일 접근은 Windows 경로 정규화를 거치고(점 하나로 끝나는
성분은 그 점을 잃고, 작업 폴더는 끝의 공백·점을 잃는다) Node의 fs는 거치지 않기 때문이다(A36, v0.2.35, 계약 §8).
`GROK_HOME` 끝의 공백은 grok도 그대로 쓰므로 여전히 "로그인 필요"이고, 이때는 `grokHomeNote`가 그 공백을 말한다.

---

### 2. `grok_build_delegate`

실제 작업 위임. 아래는 실제 구현(`mcp-server/src/delegate.ts`, `server.ts`)의
입출력 스키마다 — 필드명은 camelCase 그대로 JSON으로 반환된다(스네이크케이스
아님).

**Input** (MCP tool 파라미터; snake_case 노출 필드 포함):
```typescript
{
  prompt: string;          // grok에게 전달할 작업 지시문 (영어 권장 — 토큰 효율)
  cwd: string;              // 작업 대상 디렉토리 (절대경로)
  timeout_ms?: number;      // 기본값은 도구별 — delegate 600000 · verify 900000 · plan 1200000(`DEFAULT_TIMEOUT_MS`;
                            // 2026-12-22 전에는 셋 다 180000). 최대 2147483647 — 더 긴 타이머는 즉시 터지므로 거절(A46).
                            // 설명은 도구별 기본값, 잰 p50·p95, "한 작업에는 적어도 기본값", "여러 갈래는 병렬로 나눈다"를 싣는다
                            // (docs/specs/2026-12-22-delegation-time-budget.md)
  worktree?: boolean;       // opt-in: 격리 worktree에서 실행 (아래 "격리" 참고)
  sandbox?: string;         // opt-in: grok --sandbox <profile> (safe token만)
  // Phase 3.5 Slice B — opt-in CLI strengths (invalid → no spawn, grok_error)
  max_turns?: number;       // --max-turns: n턴 뒤 깔끔히 멈추고 부분 편집은 남긴다 (프로세스를 죽이는 timeout_ms와 달리 작업량의 상한)
  model?: string;           // --model
  effort?: string;          // --effort
  best_of_n?: number;       // rejected: CLI 1.0 removed --best-of-n (no spawn)
  resume?: string;          // --resume <sessionId>; exclusive with continue
  continue?: boolean;       // --continue; exclusive with resume
  // v0.2.60 (docs/specs/2026-11-29-delegate-options-design.md) — opt-in, measured on grok 1.0.13·1.0.30·1.0.92
  fork_session?: boolean;   // --fork-session + 래퍼가 만든 --session-id: resume·continue와 함께만(홀로면 spawn 없이 거절)
  disable_web_search?: boolean; // --disable-web-search: delegate·verify만(plan의 스키마는 거절한다)
  // v0.2.66 (docs/specs/2026-12-21-oversized-request-and-media-design.md §6.5) — 아래 "미디어 도구"
  allow_media?: boolean;    // delegate·verify만: true면 image_gen·image_edit를 연다(영상 둘은 그대로 뺀다). plan의 스키마는 거절한다
}
```
- **`fork_session`.** 이어받은 세션의 대화를 **새 세션 id**로 잇고 원래 세션은 그대로 둔다(실세션에서 원래 세션 폴더의 파일 18개가 하나도
  바뀌지 않았다). 래퍼가 `--session-id`로 새 id를 미리 정하므로(grok은 `--fork-session` 옆에서만 받는다 — 포크 없는 resume에 주면 exit 1)
  봉투를 찍지 못한 실행에도 핸들이 남는다(B1, A53 규칙 그대로). 응답의 `sessionId`가 그 포크의 id다. 포크는 원래 세션의 폴더에서 돈다
  (`--resume`이 `--cwd`를 덮어쓰는 것과 같다) — `resumedCwd`와 그 안내가 그대로 적용된다. 잰 범위: resume 포크는 1.0.13·1.0.30·1.0.92,
  continue 포크는 1.0.92. 포크의 기록은 원래 기록 전체로 시작하므로, 잘린 프롬프트 안내(A59)는 포크 폴더를 resume처럼 원래 기록의 크기부터 읽는다(계약 §19).
- **`disable_web_search`.** grok의 내장 웹 검색 도구 `web_search`를 모델에 제시하지 않고, 모델이 그래도 부르면 grok이 "*Tool not found:
  web_search*"로 거부한다(그 Responses API 요청은 나가지 않았다). 사용자가 grok에 설정한 MCP 도구는 `search_tool`·`use_tool`로 그대로
  닿는다 — 실세션에서 `search_tool`이 사용자의 MCP 도구를 돌려줬다. 그 안에 웹 도구가 있으면 이 플래그는 막지 않는다. grok의 셸 도구
  (`run_terminal_command`)도 남는다(플래그를 준 도구 목록에 있었다) — 네트워크 격리가 아니다; 그것은 `sandbox`다.

계획만 세우고 실행하지 않는 흐름은 `grok_build_delegate`의 `mode` 필드가 아니라 별도
tool `grok_build_plan`으로 구현돼 있다(아래 §2b 참고 — Phase 3 완료).

**Output (성공):**
```typescript
{
  status: "completed";
  mode: "subscription" | "api";           // 서버에 설정된 인증 모드 (관측값 아님)
  billing: "subscription" | "metered_api"; // 과금 방식 — 항상 mode와 함께 반환해 투명성 확보
  summary: string;          // grok --output-format json의 text 필드. 100,000자를 넘으면 앞뒤만 싣고 가운데에 표시를 둔다(A116)
  summaryTotalChars?: number; // 잘랐을 때만: 원래 길이. message가 전문을 보는 명령을 말한다. message와 verification.summary도 같은 상한이다
  filesChanged: string[];   // spawn 전후 git porcelain 스냅샷의 차집합 (after \ before).
                            // 위임 중 새로 dirty 된 경로만. pre-dirty 파일은 제외(이미 dirty인
                            // 파일을 grok이 더 고친 경우 under-report 가능 → worktree 권장). 같은 저장소에서 다른
                            // 실행이 함께 돌았으면 그 실행의 파일도 들어 있을 수 있고 message가 말한다(A108, 아래)
  worktreePath?: string;    // worktree:true였을 때 격리 worktree의 루트 (사람이 검토·병합; grok은 cwd에 해당하는 하위 폴더에서 일한다)
  sessionId?: string;       // grok JSON sessionId (없으면 이 실행에 붙인 id — grok이 그 세션 폴더를 만들었을 때만, A53) — 이후 resume에 사용
  resumedCwd?: string;      // resume/continue이 다른 디렉터리에서 실행됐을 때만 (계약 §12, docs/10 A3) — grok이 시작 전에 거부한
                            // 실행(stderr가 시작 전 거부 문장으로 시작한다 — A55)에는 없다; 세션을 찾은 resume의 timeout에는 있다(grok이
                            // 시작했을 수 있다 — 안내는 "작업했을 수 있습니다"), 세션 id가 없는 continue의 timeout에는 없다
  committed?: boolean;      // A32: 실행 중 HEAD가 움직였으면 true(diff 검토 게이트가 우회됐다). 읽지 못하면 생략. A49: grok이 실행된
                            // 모든 status에서(실패·timeout도 — true면 message에 커밋 안내: 실패 메시지 뒤, resume 위치 안내 앞에
                            // 움직인 폴더와 이전 커밋, 그 폴더에서 확인·되돌리는 명령 — 폴더는 작은따옴표 안, win32는 `/`로(`\`나 `/`
                            // 하나로 시작하면 서버 cwd의 루트 — 드라이브, UNC cwd면 그 공유 — 를 붙인다; UNC 폴더는 그대로);
                            // 작은따옴표(', U+2018~U+201B)·ASCII 제어 문자(U+0000~U+001F, U+007F)가 든
                            // 폴더는 명령에 넣지 않고 이름을 대며 "그 폴더 안에서" 칠 `git log --stat`·
                            // `git reset --soft`를 준다), 찾은 resume 세션 폴더의 HEAD도 읽는다; grok이 일한 폴더를 실행 전에 모르면
                            // (세션을 못 찾은 resume, continue — 같은 폴더로 밝혀진 경우 말고) false를 쓰지 않는다(planWroteFiles도
                            // 같다 — 그리고 plan은 확인할 수 있으면 모든 결말에 planWroteFiles를 싣는다)
  tokens?: { input?: number; cacheRead?: number; output?: number; reasoning?: number; total?: number }; // 각 칸은 grok이 적었을 때만
  turns?: number;           // B3: grok 봉투가 적은 사용량·턴 수·모델(1.0.30+) — 이 레포가 계산한 값이 아니다
  model?: string;           //     plan 결과에도 실린다(v0.2.36, A42)
  filesWritten?: string[];  // v0.2.64: grok 자신의 세션 기록에 따라 이 실행에서 grok의 쓰기·편집 도구가 끝낸 파일(grok이 적은 경로 그대로,
                            // 끝난 순서, 중복 없이). git 밖에서도 실린다 — filesChanged와 합치지 않는다(둘은 출처가 다르고 놓치는 것이
                            // 다르다). 셸 명령·MCP 도구·하위 에이전트가 쓴 파일은 들어 있지 않다. 없으면 "읽지 못했다"이지 "쓴 파일이
                            // 없다"가 아니다(아래 "세션 기록에서 읽는 것")
  mediaFiles?: { path: string; sessionPath?: string }[]; // v0.2.66: allow_media 실행만 — 이 실행에서 grok이 만든 이미지(같은 기록에서).
                            // 작업 폴더가 아니라 grok 세션 폴더에 있다(path는 절대 경로, sessionPath는 "images/probe.jpg" 꼴).
                            // 만들지 않았으면 [], 기록을 읽지 못했으면 없다. auth_error에는 없다(아래 "미디어 도구")
  message?: string;         // 완료에도 실릴 수 있다 — 있으면 보여 준다. 이 순서로 이어 붙는다: 커밋 안내(위 committed), 확인하지 못한
                            // 폴더(A49), 함께 돈 다른 실행(A108 — 아래), resume 위치(resumedCwd), git으로 읽지 못한 폴더의 filesWritten 안내와 verify 자기점검 경고
                            // (v0.2.64 — 아래 "세션 기록에서 읽는 것"), grok이 요청에서 프롬프트나 붙인 파일, 부른 스킬의 일부를 뺀
                            // 일(A59 — 아래), allow_media 실행의 이미지 안내(v0.2.66), 20,000자를 넘는 요청의 안내(v0.2.64)
}
```

**A108 — 함께 돈 실행(v0.2.71).** `filesChanged`·`committed`·`planWroteFiles`는 저장소 전체를 실행 앞뒤로 읽은 차이다. 같은 서버의 다른 grok
실행(위임·plan·verify, `grok_cli`의 프롬프트 실행)이 그 사이 같은 저장소에 있었으면(하위 폴더, 안에 든 저장소 포함 — `overlap.ts`) 변경이 어느 쪽 것인지 git은
말하지 못한다. 그때 HEAD가 움직였으면 `committed`를, 작업 트리가 움직였고 grok의 이 실행 기록에 그 쓰기가 없으면 `planWroteFiles`를 **싣지 않는다**. 아무것도
움직이지 않았으면 전처럼 `false`다. `filesChanged`는 잰 그대로 두고 `message`가 이 실행의 쓰기로 확인되지 않은 파일(셋까지)과 움직인 HEAD를 말한다. 같은 세션을 함께
이어 간 실행이 있으면(어느 세션을 이었는지 끝나야 아는 `continue`도 같은 저장소에 있었으면) `filesWritten`도 섞였을 수 있다고 말한다. 다른 서버 프로세스(다른 Claude Code 세션)의 실행은 알지 못한다.

**A59 — grok이 자른 요청:** grok은 앞뒤 공백을 깎은 프롬프트가(@로 붙인 파일이나 `/`로 부른 스킬이 있으면 grok이 덧붙이는 그
블록까지 세어 — 스킬 블록은 프롬프트를 두 번 더 담는다) 99,977바이트 이상이면 요청 전문을 세션의 `prompts/prompt_<N>.txt`에 쓰고 모델에
보낼 요청에는 앞부분·끝부분과 안내만 넣는다 — 붙인 파일이 요청을 넘치면 프롬프트는 통째로(약 75 KB까지) 두고 붙인 파일의 뒷부분을
뺀다(계약 §1 ③). 래퍼는 grok에 넘긴 문자열(접미사 포함, 깎지 않은 UTF-8 바이트)이 그 이상이거나, 프롬프트가 @로 파일을 붙였을 수
있거나(앞이 글자·숫자·`_`가 아닌 `@` — 그 뒤의 공백은 grok처럼 건너뛰고, grok이 붙이는 것보다 넓게 잡는다) 스킬을 불렀을 수 있으면(앞의
공백·U+FEFF 묶음을 뺀 프롬프트가 `/`로 시작한다) 다음과 같이 한다 — 안내는 `message` 끝에 붙고, status·`isError`·이력은 바꾸지 않는다(오너 판단, 경고만).
아래에서 **잘린 턴**은 질의 뒤에 grok의 안내가 붙은 턴이다 — 안내는 질의 뒤에서 줄 머리로 시작하는 grok의 마지막 표시이고(붙인 파일의
줄은 번호로 시작하므로 그 파일이 인용한 표시는 줄 머리에 오지 않는다), 질의 바로 뒤가 reminder 블록이나 스킬 블록으로 열리지 않을 때만
다른 글도 안내로 친다. 스킬 블록은 줄 번호가 없어 끝 태그가 남아 있으면 그 안(스킬 본문과 거기 다시 담긴 프롬프트)은 읽지 않고 그 끝 태그 뒤부터 보며(@로 붙인
파일의 블록으로 끝나는 프롬프트 파일에서는, 스킬을 부를 수 있는 프롬프트라면 틀이 스킬 블록을 여는 두 줄을 담을 때 틀의 길이만으로 다른
프롬프트의 파일로 치지 않고(블록 안의 인용이 틀의 끝으로 읽힐 수 있다), 어느 프롬프트든 이 프롬프트를 그대로 담은 틀 뒤에 그 두 줄이 오면
그 파일이 이 프롬프트를 담았다고 단정하지 않는다 — 파일의 틀이 그 두 줄까지 이어질 수 있다. 둘 다 모르는 것으로 치고, 이 실행에 붙인 id의
세션의 `prompt_0.txt`는 아래대로 담을 수 없는 것만 아니면 이 실행의 것이다), 질의
끝과 블록 사이의 줄바꿈·공백은 reminder처럼 건너뛰고, `/`로
시작하는 프롬프트의 질의는 그 블록이 열리는 곳에서 끝난다. **통째인 턴**은 질의가 이 프롬프트 그대로이고 안내도, 끝을 잃은 블록도
뒤따르지 않는 턴이다. 끝을 잃은 블록 뒤에 표시가 없는 턴은 둘 다 아니다. 끝을 잃은 스킬 블록은(나중 레이아웃 — 1.0.52는 그 끝을
남긴다) 그 안도 안내를 찾아 읽는다 — 스킬 본문이나 프롬프트 사본이 인용한 표시가 안내로 읽힐 수 있다.

- **이 실행의 파일**이 하나면 그 경로와, 그 파일의 턴에 grok이 남긴 기록(`chat_history.jsonl`)이 말하는 것 — grok이 요청에 넣은 것이지
  모델이 받은 것이 아니다: grok이 파일을 넘기지 못했다고 적었으면 빠진 것이 모델에 닿지 않았다고, 그 파일에서 읽으라고 적었으면 "빠진
  줄은 저장한 파일에서 읽으라고 적었다"(붙인 파일을 뺐을 때 — 아니면 "그 파일에서"), 그 기록을 찾지 못했거나 안내 문구를 알아보지
  못했으면 "모델이 다 받았는지는 확인하지 못했다"만(빠진 것은 말하지 않는다). 앞의 둘은 빠진 것을 그 턴이 보여 주는 대로 말한다 — 기록된 질의가 잘렸으면 프롬프트의 가운데,
  grok의 파일 안내가 붙인 파일의 줄(`attached context lines`)을 가리키거나 "넘기지 못했다"는 안내가 끝을 잃은 블록 뒤에 오면 — 프롬프트가
  @로 파일을 붙였을 수 있고(위의 `@`) 붙인 파일의 태그(`<attached_files>`)가 안내 앞에 있을 때만(아무것도 붙이지 않는 `@Override` 같은
  애너테이션은 파일이 아니고, `@`가 없는 프롬프트에서 reminder가 인용한 태그도 그렇다) — 그 파일들의 뒷부분, 둘 다면 둘 다, 둘 다 아니면 요청의 일부("넘기지 못했다"에서는 "요청의 일부는 … 닿지 않았다", 파일 안내에서는 "요청을
  줄이고"). 스킬 블록에서 잘린 것은 따로 말하지 않는다 — 프롬프트의 가운데나 파일의 뒷부분과 함께 잘렸으면 그것만 말한다(주어는 스킬을 댄다). 문장의 "프롬프트(N바이트)"는 grok에 넘긴 문자열의 크기라 래퍼의 접미사가
  들어 있다(짧은 프롬프트에서는 그 대부분이 접미사다). 주어는 grok이 프롬프트에 덧붙여 함께 길었던 것도 댄다 — 그 턴의 기록이 보여 주는
  "/로 부른 스킬"과, 잘렸거나 경계 아래에서 붙어 있던 "@로 붙인 파일"(기록이 없거나 둘 다 보여 주지 않으면 경계 아래에서는 프롬프트가
  덧붙였을 수 있는 것). 스킬 블록만 잘린 턴의 "넘기지 못했다" 문장은 프롬프트나 스킬을 줄이거나 스킬 없이 다시 실행하라고 한다(블록에는 프롬프트가 두 번 더 든다). 이 실행의 파일은 이 실행 동안 쓰였고 grok이 지키는 그대로의 이 프롬프트(앞뒤 공백을 깎은 것 — grok 버전마다 다르게 다루는 앞의
  공백·U+FEFF 묶음은 양쪽에서 뺀다)를 담은 `prompt_<N>.txt`다(@로 붙인 파일의 블록은 틀 뒤에 있어도 된다). 이 실행에 붙인 id의 세션에서는 `prompt_0.txt`가 이
  프롬프트를 담을 수 없는 것만 아니면(끝을 더 담았거나 덜 담았어도) 이 실행의 것이고, 0번 줄이 기록돼 있으면 그 줄과 `prompt_0.txt`만
  본다. 다만 읽은 기록에 이 프롬프트의 다른 잘린 턴이 제 파일 없이 있으면(같은 프롬프트를 다른 실행이 함께 보냈다 — 그 파일은 그 실행의
  것일 수 있다), 또는 이 프롬프트의 통째인 턴이 더 나중에 있으면(@로 붙인 파일은 실행 사이에 커질 수 있어, 같은 프롬프트가 한
  실행에서는 통째로 가고 다른 실행에서는 파일이 잘린다 — 이 실행의 턴이 그쪽일 수 있다) 그 파일은 아래처럼 이름만 댄다. spawn 전 목록이
  있는 실행에서는 더 앞의 통째인 턴도 그렇다 — 그때 읽는 기록은 grok이 실행 동안 덧붙인 줄이다(같은 프롬프트로 함께 resume한 두 실행).
- 붙인 id의 세션에서 이 실행의 것으로 말할 파일이 없고 0번 턴이 "넘기지 못했다"고 적었으면 경로 없이, 그 턴이 보여 주는 빠진 것이 닿지
  않았다고.
- 이 실행의 파일을 하나로 가려내지 못하면(같은 프롬프트를 두 실행이 함께 보냈다, spawn 전 목록이 없는 실행에서 이 프롬프트를 담은 파일의
  시각이 실행 밖이다, 붙인 id의 세션 밖에서 실행 동안 생긴 파일을 읽지 못했다) 후보 파일의 이름을 최근 것 셋까지 대고 이 실행의 것이라
  단정하지 않는다. 후보는 없고 이 프롬프트로 보이는 잘린 턴만 있으면(같은 순간에 시작한 두 실행이 같은 번호를 받아 파일이 덮였을 때 —
  실측) 같은 문장을 파일 없이.
- 이 실행의 파일이 하나이고 그 턴이, 또는 이 실행의 파일이 없고 이 프롬프트의 턴 하나가 통째인 턴이면(grok이 프롬프트도 붙인 파일도
  자르지 않았다) 아무 말도 하지 않는다 — 이 실행의 파일이 없을 때는, spawn 전 목록이 없으면 그 턴의 번호가 이 프롬프트의 어느 잘린
  턴보다도 뒤일 때만(앞 실행에서 파일이 잘려, 안내대로 파일을 줄여 다시 보낸 실행), 있으면 이 프롬프트의 잘린 턴이 하나도 없을 때만(읽는
  기록이 실행 동안 덧붙은 줄이라, 순서로는 어느 턴이 이 실행의 것인지 모른다).
- 끝을 잃은 블록 뒤에 알아보는 안내 문구가 없는 턴(나중 grok의 다른 배치, 또는 다른 말로 바뀐 안내)은 잘린 턴도 통째인 턴도 아니다 —
  이 실행의 파일이 있으면 그 이름과 "확인하지 못했다"만, 없으면 그 턴으로는 아무 말도 하지 않는다. 질의 바로 뒤가 reminder 블록이나
  스킬 블록으로 열리는 턴에서는 표시가 없는 다른 글이 안내가 아니다.

파일 내용으로 가리는 것은 한 세션을 두 실행이 함께 쓸 수 있고, 세션 기록의 질의는 잘린 앞뒤뿐이라 다른 프롬프트와 같아 보일 수 있어서다.
spawn 전 목록이 있는 실행(새 세션, 색인이 찾은 resume)은 그때의 기록 크기 뒤에 적힌 줄만 보므로, grok이 턴을 시작하기 전에 거부한 resume은
아무 말도 하지 않는다(기록이 그보다 짧아졌으면 끝 8 MiB를 읽는다 — 그 안의 앞 실행 턴이 이 실행의 파일을 의심하게 하거나, 잘린 것이
보이지 않는 이 실행에 단정하지 않는 문장을 붙이거나 거둘 수 있다. grok은 덧붙이기만 했다). 안내가 없다고
잘리지 않았다는 뜻은 아니다: `auth_error`(잰 경로에서는 첫 요청이 거부돼 모델이 아무것도 받지 않았다 — 로그인 뒤 다시 한 실행이 알린다)와
시작하지 못한 실행에는 싣지 않고, 봉투 없이 끝난 continue와 세션 폴더를 이름 댈 수 없는 실행은 볼 곳이 없다. 같은 순간에 같은 세션을
resume한 두 실행에서 grok이 앞 실행의 턴 줄까지 기록에서 잃으면(1.0.52에서 한 번 쟀다) 그 실행은 볼 것이 없다. spawn 전 목록이 없는
실행(continue 따위)에서는 같은 프롬프트를 함께 보낸 다른 실행의 더 나중 통째인 턴이, 제 파일을 남기지 못한 이 실행의 잘린 턴을 조용하게
한다. grok은 @로 붙인 파일 가운데 앞의 32개만 붙이고 나머지는 안내도 파일도 없이 버린다(1.0.52 실측) — 래퍼는 그것을 보지 못하고,
그때 저장된 "전문"은 grok이 붙인 파일까지의 요청이다. 거꾸로 grok이 파일과 턴을 쓴 뒤 실패한 실행에는 안내가 붙는다 — grok 1.0.52는 거절된 세션을 응답 없는 대기로 바꿔 `timeout`으로
끝나게 하고, 429·500 응답으로 끝난 실행도 같다. 그래서 문장은 grok이 요청에 넣은 것을 말한다. 판정과 그 근거는 `delegate.ts`의 A59 주석이 원천이다.

**Output (실패):**
```typescript
{
  status: "auth_error" | "timeout" | "grok_error";
  mode: "subscription" | "api";
  billing: "subscription" | "metered_api";
  message: string;          // 실패의 자기 문장이 먼저, 그 뒤에 성공과 같은 순서로 안내(A59는 auth_error가 아닌, grok이 실행된 결말에만, 맨 끝)
  rawStderrTail?: string;   // 마지막 500자 정도만 — 전체 로그 덤프 금지 (토큰 낭비)
  filesChanged?: string[];  // timeout·비-EndTurn(예: Cancelled)·파싱 실패 시에도, grok이
                            // 중단 전에 남긴 부분 편집을 검토할 수 있게 함께 반환한다(동일 delta).
  worktreePath?: string;    // worktree 생성 이후 실패면 함께 반환 (해당 worktree 정리용)
  sessionId?: string;       // grok이 적은 id, 없으면 이 실행에 붙인 id(B1) — timeout·파싱 실패에도. 붙인 id는 grok이 그 세션
                            // 폴더(<GROK_HOME>/sessions/*/<id>)를 만들었을 때만(A53 — 시작 전에 끝난 실행에는 없다; 실행 도중의 캡에는
                            // 있다). resume/continue 실행에는 붙인 id가 없다
  tokens?: {…}; turns?: number; model?: string; // 봉투를 파싱한 실패만(오류 봉투, 성공이 아닌 stopReason,
                            // 빈 plan) — 성공과 같은 모양, grok이 적었을 때만. timeout·파싱 실패에는 없다
  partial?: {               // v0.2.64: timeout에만, grok의 세션 기록을 읽었을 때만 — 그때까지 grok이 한 일(끝난 판정이 아니다)
    incomplete: true;
    toolCalls: number;      // 이 실행에서 시작된 도구 호출 수
    lastMessage?: string;   // 마지막 메시지(앞 2,000자)
    reasoningTail?: string; // 추론 요약의 끝 4,000자, 앞에 "[Grok의 추론 요약 — 검증된 판정이 아님] "
  };
  filesWritten?: string[];  // v0.2.64: 성공과 같다 — auth_error에는 없다
  mediaFiles?: { path: string; sessionPath?: string }[]; // v0.2.66: 성공과 같다(allow_media 실행만) — auth_error에는 없다
  paymentRequired?: boolean; // v0.2.57: 모델 API가 이 실행의 요청을 HTTP 402로 거절했을 때만 true로 실린다(status는 grok_error).
                            // message가 무엇이 일어났는지와, 다시 시도해도 같다는 것을 말한다. 구독 모드에서는 env의 종량제 키
                            // (XAI_API_KEY·GROK_CODE_XAI_API_KEY)로 넘어가지 않았다는 것도 말한다. 같은 응답에 billingCaveat가
                            // 있으면 그 402가 설정의 모델 자체 키 계정에서 왔을 수 있다는 문장이 붙는다. 읽는 곳은 실패한 실행의
                            // 오류 봉투와 stderr뿐이다(아래 "에러 메시지", 계약 §17)
  rateLimited?: boolean;    // v0.2.63: 모델 API가 이 실행의 요청을 요청 한도·용량 초과(HTTP 429 — xAI의 resource-exhausted)로
                            // 거절했을 때만 true로 실린다(status는 grok_error). message가 무엇이 일어났는지와 기다린 뒤에 다시
                            // 시도하라는 것을 말하고(용량 초과면 몇 분), 구독 모드에서는 402와 같은 env 키 문장이 붙는다. 같은 응답에
                            // billingCaveat가 있으면 그 키로 보낸 요청의 거절일 수 있다는 문장이 붙는다. 읽는 곳은 402와 같다(아래
                            // "에러 메시지", 계약 §22)
}
```

### 세션 기록에서 읽는 것 — `partial`·`filesWritten` (v0.2.64)

설계 `docs/specs/2026-12-21-oversized-request-and-media-design.md` §6.1~6.4. 기록된 위임 650건 가운데 101건이 호출자의 예산에서
`timeout`으로 끝났는데 grok은 그때 아직 일하고 있었고, 결과는 "범위를 줄이거나 timeout_ms를 늘려"뿐이었다. 또 git 저장소가 아닌 폴더에서는
`filesChanged`가 grok이 무엇을 했든 `[]`였다(v0.2.63 번들, 가짜 모델로 잼 — notes.md를 쓰고도 `[]`). 그래서 실행이 끝난 뒤 grok
자신의 세션 기록 `<GROK_HOME>/sessions/<인코딩된 cwd>/<id>/updates.jsonl`에서 **이 실행이 덧붙인 부분만** 읽는다(`session-record.ts`,
모양은 계약 §23).

- **어디부터 읽나 — spawn 전에 정한다.** 새 실행은 붙인 id의 기록을 0바이트부터, 색인이 찾은 resume은 그때의 기록 크기부터, 포크는 원래
  세션 기록의 크기부터(포크의 기록은 원래 기록과 같은 길이의 사본으로 시작한다 — 1.0.116에서 쿼터 0으로 잼). continue는 어느 세션인지
  실행 뒤에야 알아 읽지 않고, 세션을 찾지 못한 resume도 읽지 않는다. 시작점이 줄 경계가 아니거나, 기록이 정규 파일이 아니거나(링크는
  따라가지 않는다), 덧붙은 부분이 32 MiB를 넘거나, 알아보는 줄이 하나도 없으면 읽지 못한 것으로 친다 — 추측하지 않는다.
- **`filesWritten`.** grok의 도구 메타가 쓰기(`kind` `write`·`edit` — 잰 것은 모두 `read_only: false`였다. 종류가 정하고 `read_only: true`만
  빼므로, grok이 그 표시를 빼도 "쓰기가 없었다"가 되지 않는다)라고 적은 호출 가운데 이 부분에서 `completed`로 끝난
  것의 `file_path`(없으면 `target_file`). auth_error를 뺀 모든 결말에 싣는다. 셸 명령(`run_terminal_command`)·MCP 도구(`use_tool`)·하위
  에이전트(`spawn_subagent`)가 쓴 파일은 grok의 기록이 쓰기로 적지 않으므로 들어 있지 않다. **없으면 "읽지 못했다"이고, `[]`면 "기록에
  그런 호출이 없었다"다.**
- **`partial`(timeout에만).** `incomplete: true`, 시작된 도구 호출 수, 마지막 메시지(앞 2,000자), 추론 요약의 끝(4,000자, 앞에
  "[Grok의 추론 요약 — 검증된 판정이 아님] ") — 미완료 스냅샷이지 판정이 아니다. 실측 재생(읽기 전용): 세션 id가 남은 timeout 92건 모두
  읽혔고(예외 0, 한 건 최대 38.5 ms), 80건이 도구 호출 1개 이상, 76건이 추론 요약 2,000자 이상이었다. 나머지 12건은 모델의 첫 응답을
  기다리다 끝난 실행이다(기록 2~10 KB).
- **timeout 문장.** 무엇이 실행을 멈췄는지(래퍼의 예산 — grok은 아직 일하는 중이었다), grok이 한 일이 어디 있는지(읽지 못했으면 "읽지
  못했습니다 — 한 일이 없었다는 뜻이 아닙니다"), 그리고 다음 수 — 멈춘 예산을 그 도구의 기본값과 견줘 가른다
  (`docs/specs/2026-12-22-delegation-time-budget.md`). 이어갈 세션이 있으면(붙인 id → `/grok:resume`, resume → 그 세션을 다시
  resume, continue → continue로): 예산이 기본값보다 짧았으면 ① 한 작업이었다면 그 세션을 이어 `timeout_ms`를 기본값 이상으로(값을
  댄다) ② 독립인 부분이 여럿이었다면 나눠 병렬로(주장 넷을 한 verify로 428초, 하나씩 병렬로 최대 170초) ③ 또는 이어서 "조사를 멈추고
  지금까지 알아낸 것을 정리하라" ④ 다음 요청에는 본문 대신 경로. 기본값 이상이었으면 늘리라는 줄 없이 ①②③(나누기·정리·경로) — 멈출
  때마다 올리는 사다리를 열지 않는다. 이을 세션이 없으면(시작 전에 멈췄거나 포크·세션을 못 찾은 resume) 그렇게 말하고 나누기와 경로,
  기본값보다 짧았으면 기본값 이상으로. v0.2.64의 "여러 갈래 요청은 예산을 늘리기보다 나누는 편이 빨랐다"는 없앴다.
- **git으로 읽지 못한 폴더.** HEAD를 읽지 못한 폴더가 있고(`committed`가 없다 — 저장소가 아니거나 커밋이 없거나 git이 실패했다) 기록을
  읽었으면, timeout이 아닌 결말의 `message`가 `filesWritten`을 가리킨다(쓰기가 없으면 "기록에 grok의 쓰기·편집 도구 호출이 없었다") —
  기록이 보지 못하는 것(셸·MCP·하위 에이전트)도 함께 말한다. 기록을 읽지 못했으면 문장을 붙이지 않는다(가리킬 `filesWritten`이 없다).
- **verify 자기점검 경고.** 끝난 verify에서, 기록을 읽었고 `verification.checklist`의 `pass` 항목이 파일을 썼다고 말하는데 — 항목이나
  note의 한 문장이 쓰기 동사(write·wrote·create·created·save·saved)로 시작하고 파일 이름(알려진 확장자 — 코드 이름 `path.join`·`expect.toEqual`과
  `console.log` 따위는 뺀다. 구분자 앞의 드라이브 `C:`와 `~`는 이름에 든다)이 그 목적어로 이어질 때다. 뒤따르는 이름은 쉼표·and 목록이 문장
  끝까지 갈 때만 세고, 줄 인용(`x.ts:12`)과 주소는 세지 않는다(A93, v0.2.68 — 놓치는 쪽을 택한다) — 그 이름이 `filesWritten`의 어느 경로의 끝(경로 마디
  경계에서, 구분자 무관, win32는 대소문자 무관, 이름 앞의 홈 마디 `~`·`~user`와 `./`·구분자는 떼고)도 아니고 작업
  폴더(또는 절대 경로)에도 없으면, `message`가 그 이름(셋까지)을 대며 확인되지 않았다고 경고한다. status는 `completed` 그대로다.
  근거: 실제 verify에서 파일 본문을 붙인 요청이 쓰기 호출도 파일도 없이 verdict.md를 썼다고 `pass`했다(2026-12-21, 변형 C).
- **20,000자를 넘는 요청.** 그대로 실행하고, 결과의 `message` 맨 끝에 붙여 넣기에 대해 잰 것 한 문장을 덧붙인다(auth_error에는 없다).
  거절하지 않는다. 기록된 위임 650건 가운데 가장 긴 요청은 약 10,000자였다.
- 위임 이력(`history.jsonl`)에는 둘 다 남지 않는다(`buildHistoryEntry`는 허용 목록이다).

### 미디어 도구 — 기본으로 끄고 `allow_media`로 이미지만 연다 (v0.2.66)

grok 1.0.116은 위임에 미디어 도구 넷(`image_gen`·`image_edit`·`image_to_video`·`reference_to_video`)을 제시하고, 일반 위임에서는 허가·실행한다
(계약 §24). 이미지는 코딩과 같은 주간 사용량을 쓰고 호출자가 청한 것이 아니므로, 모든 실행이 `--disallowed-tools`로 넷을 뺀다 — 뺀 도구는
제시되지 않고 이름으로 불러도 "Tool not found"로 끝난다. **행동 변화:** 전에는 일반 위임이 미디어 도구를 쓸 수 있었다.

- **인자는 늘 하나.** delegate·verify는 `image_gen,image_edit,image_to_video,reference_to_video`, `allow_media: true`면
  `image_to_video,reference_to_video`. plan은 A60의 예약 도구 넷과 미디어 넷을 **한** `--disallowed-tools`로 넘긴다 — 같은 플래그를 두 번 주면
  1.0.116은 목록을 합쳤지만, 마지막 것만 지키는 grok이라면 예약 도구가 plan에 돌아온다. 철자는 `delegate.test.ts`의 리터럴이 지킨다.
- **`allow_media`.** delegate·verify만 받는다. plan의 스키마는 거절하고(strict — A21), `runDelegate`를 바로 부른 호출도 plan에서는 spawn 없이
  거절한다. 불리언이 아니면 거절한다.
- **`mediaFiles`.** 세션 기록의 `image_gen`·`image_edit` 결과(`rawOutput.type`이 `Image…`)에서 `path`와 `session_folder/filename`을 읽는다.
  `filesWritten`과 같은 기록·같은 결말이다(auth_error 밖, 읽지 못하면 없다). 위임 이력에는 남지 않는다(허용 목록).
- **문장.** `allow_media` 실행의 `message`가 말한다: 만든 이미지 수와, 작업 폴더가 아니라 grok 세션 폴더에 있으니 남기려면 복사하라는 것
  (기록을 읽지 못했으면 이미지가 세션 폴더의 `images/`에 저장된다는 것), 쓰는 사용량(구독: 코딩과 같은 주간 사용량 — 차감량은 잴 수 없다;
  `api`: 그 키로 종량 과금), 쓰기 전에 직접 열어 확인하라는 것, 실존 인물을 동의 없이 닮게 만들지 말라는 것. 이미지를 만들지 않았으면 그것만
  말한다. `billingCaveat` 옆에서는 이미지 요청이 그 키로 청구될 수 있다는 문장(`MEDIA_CAVEAT_NOTE`)을 덧붙인다 — 이미지 도구가 어느
  자격증명을 쓰는지는 재지 않았다. 막지는 않는다.
- **다시 재기.** `npm run probe:media`(쿼터 0)가 설치된 grok으로 다섯 경우를 배포 번들로 재고, 설계와 다르면 0이 아닌 값으로 끝난다.

### `billingCaveat` — config.toml의 모델별 키 (v0.2.33)

구독 모드에서 `grok_build_delegate`·`grok_build_plan`·`grok_build_verify` 결과(성공·실패 모두)와
`grok_build_status`에 붙는 선택 필드다. `billing`은 모드에서 파생된 태그라 grok 설정 파일을 보지 못한다.
그런데 `$GROK_HOME/config.toml`에서 자체 키를 가진 모델, 그리고 자체 자격증명 없이 `model_provider`로
`[model_providers.<id>]`의 키를 물려받는 모델은 구독 세션보다 먼저 그 키로 호출된다(실측: 계약 §10, 상속은
"`[model_providers]` 상속"). 그래서 그 사실을 `billing` 옆에 따로 적는다.

```typescript
billingCaveat?:
  | { reason: "config_model_keys"; configPath: string; message: string;
      models: { model: string; via: "api_key" | "env_key"; envVar?: string }[];
      modelsOmitted?: number }   // models는 최대 20개(CAVEAT_MODEL_LIMIT), 나머지 개수
  | { reason: "config_unreadable"; configPath: string; message: string };
```

- `config_model_keys` — 조건은 셋 중 하나다. 모델 표에 공백뿐이 아닌 `api_key`가 있거나, `env_key`가 가리키는
  변수가 **grok이 받을 env**에서 공백뿐이 아닌 값을 가진 경우, 또는 그런 자체 자격증명이 없는 모델이
  `model_provider`로 가리킨 `[model_providers.<id>]`에 같은 조건의 `api_key`·`env_key`가 있는 경우다(A51).
  `env_key`에 빈 문자열이 아닌 변수 이름을 하나라도 적은 모델(문자열, 또는 문자열만 든 배열)은 그 변수가
  비어 있어도 물려받지 않는다 — grok이 그때 제공자 키를 쓰지 않는다(계약 §10). 구독 모드가 지우는 `XAI_API_KEY`를
  가리키는 모델·제공자는 보고하지 않는다. `via`는 자격증명의 종류(`api_key`·`env_key`)이고 물려받은 것이어도 같다.
  어느 제공자에서 왔는지는 `message`에만 적는다.
  `envVar`는 변수 **이름**이고, 키와 변수의 값은 어디에도 싣지 않는다.
  배열 표(`[[model]]`·`[[model_providers]]` 등) 아래의 표는 모델·제공자 표로 보지 않는다 — grok도 그때는 재정의를
  전부 무시한다(계약 §10).
  `models`는 최대 20개이고, 넘치면 나머지 개수를 `modelsOmitted`로 센다. 조용히 버리지 않는다. 200자를 넘는
  모델 id·변수 이름·제공자 id는 잘라서 `…`를 붙인다 — caveat는 모든 응답에 실리므로 크기가 유계여야 한다.
- `message`는 그 키가 그 모델로 도는 위임뿐 아니라, 다른 모델로 도는 위임에서 grok이 그 모델로 보내는 부속 요청(제목
  생성 같은)에도 실릴 수 있다고 말한다(A86, v0.2.59). 실세션에서 grok-4.7 위임의 제목 요청이 grok-4.6에 둔 키를 실었다(계약 §10).
  모델 이름은 메시지에 넣지 않는다 — 어느 부속 요청이 어느 모델로 가는지는 grok이 바꿀 수 있다.
- 같은 응답이 `auth_error`이고 grok의 근거가 "*invalid or expired credentials*"(401)였으면 서버가 메시지 끝에 `AUTH_CAVEAT_NOTE`를
  붙인다(A85, v0.2.59). 이 실행이 그 모델로 돌았다면 거부된 자격증명은 구독 세션이 아니라 그 키일 수 있으니, `grok login` 전에 그 키
  (그 모델 절의 `api_key`·`env_key`, 물려받은 키면 `[model_providers."…"]`의 키)를 확인하라는 것이다. 실세션에서 모델 키만 거부되고
  세션은 멀쩡했는데 안내는 `grok login`이었다(계약 §7 D). 402의 `PAYMENT_CAVEAT_NOTE`와 같은 모양이고, `config_unreadable`에도 붙는다.
  - 그 401 문구는 거부된 모델 키와 거부된 세션이 함께 내는 유일한 인증 신호다. 다른 신호("*Not signed in*"·"*not authenticated*"·
    "`grok login`"·device code)는 세션이 없다는 말이다. grok이 시작한 브라우저 로그인(A68)과 상한까지의 device code 대기는 grok이
    스스로 로그인을 청한 것이다. 둘 다 "세션이 아니라 그 키"가 거꾸로 가리키므로 붙이지 않는다(v0.2.59 머지 전 리뷰).
  - 근거는 delegate가 내부 표식 `credentialRefused`(`saysCredentialRefused`)로 서버에 넘긴다. 서버는 그것을 이력과 응답에서 뗀다 —
    응답 필드가 아니다.
  - 키가 부속 요청에서만 거부된 실행(주 턴의 모델에는 키가 없었다)은 `auth_error`로 끝나지 않았다(B10 — 그 제목 요청이 401을 받고도
    위임은 완료됐다). 그래서 메모는 "이 실행이 그 모델로 돌았을 때"만 말한다.
- `config_unreadable` — 파일을 읽거나 해석하지 못했다는 뜻이다. "키 없음"이 아니라 "확인 못 함"이다.
  **정규 파일이 아니거나(FIFO·장치·디렉터리) 1 MiB를 넘으면 열지 않고** 이것으로 답한다. FIFO를 그냥 읽던
  첫 버전은 서버 전체를 멈췄다(머지 전 검토, Linux 실측). 파일이 없으면 caveat도 없다.
- **막지 않는다.** 실행 여부·`status`·`isError`는 caveat와 무관하다. 이력(`history.jsonl`)에도 싣지 않는다.
  api 모드에서는 붙지 않는다. 위임 3종에서는 grok을 띄우기 **전에** 읽는다. 인증 사전 점검에서
  멈춘 호출에는 붙지 않는다.
- 설계·완료 조건·하지 않는 것: `docs/specs/2026-09-24-config-model-keys-billing-caveat.md`.

### 격리 (`worktree` / `sandbox`, opt-in)

- ⚠️ `resume`과 `sandbox`를 함께 줄 때: 세션의 sandbox 프로필은 **생성 시점에 고정**되어
  다른 프로필로 재개하면 grok이 exit 1로 거부한다(1.0.13·1.0.44·1.0.70 실측) — 서버 환경의 `GROK_SANDBOX`가 준 프로필도 같고,
  `off`로 바꾸는 것도 거부된다. 래퍼는 이를 `grok_error`로 보고하며 `rawStderrTail`에 grok의 안내가 그대로 실린다. v0.2.51부터
  `message`는 세션 프로필·받은 값·출처(요청의 `sandbox`, 없으면 `GROK_SANDBOX`)와 이어가는 플래그 `sandbox: "<세션 프로필>"`을
  말한다 — 그 프로필을 이 환경이 적용할 수 있을 때만 이어진다(A54). grok의 "Omit --sandbox"는 `GROK_SANDBOX`가 프로필을 준
  경우에는 통하지 않는다. 실측: `docs/specs/grok-cli-contract.md` §11.
- `worktree: true` — 래퍼가 `git worktree add`(HEAD 기준, 새 브랜치 `grok/<name>`)로 만든
  격리 worktree에서 grok을 실행한다(`worktree.ts`의 `createDelegationWorktree`). `cwd`가 저장소의 하위 폴더면 worktree 안의 같은
  하위 폴더에서 띄운다(A109, v0.2.71 — HEAD에 없으면 만들고, HEAD의 그 자리가 파일이나 링크면 grok을 띄우지 않고 실패한다). grok의 `--worktree`
  플래그는 헤드리스에서 무시되므로 쓰지 않는다. 변경은 cwd가 아니라 worktree에 들어가며,
  `filesChanged`는 그 worktree의 before/after delta다(보통 before 비어 전부 grok 변경).
  응답에 `worktreePath`를 실어 사람/Claude가 검토·병합한다. ⚠️ worktree는 HEAD 기준이라 grok은
  cwd의 미커밋 변경을 못 본다. 생성 실패 시 `grok_error`로 실패(조용히 cwd 편집하지 않음).
  정리는 수동 — `grok_build_worktree` `action: "remove"`(`/grok:worktree remove`)를 쓴다.
  grok 자체 `worktree gc`는 grok의 트래커만 보므로 래퍼가 만든 `~/.grok-build/worktrees`
  트리를 인식하지 못한다(실측 2026-08-23: 래퍼 트리 37개가 있는데도 `grok worktree list`
  → "No worktrees found"). 누적은 알려진 한계.
- `sandbox: "<profile>"` — grok에 `--sandbox <profile>` 전달(safe token 검증; `read-only` 허용).
  **내장 프로필 (실측 문서 2026-07-25):** `off` · `workspace` · `devbox` · `read-only` · `strict`.
  상세·플랫폼: `docs/specs/2026-07-25-sandbox-profiles.md`. Linux/macOS 커널 강제; Windows는
  플래그 수용 확인됐으나 강제 여부는 가정하지 말 것.

**구현 개요:**
```typescript
const args = [
  "--no-auto-update", "--always-approve", "--cwd", cwd,
  // `-p <value>`가 아니라 `--single=<value>`: bare 옵션 값에는 clap이 `-`로 시작하는 문자열을
  // 거부해 "- Refactor …" 프롬프트가 exit 2로 죽었다 (v0.2.13, 1.0.13 실측).
  // A39: 플랫폼별 한도(`promptFitsArgv`)를 넘는 프롬프트는 argv 대신
  // `--prompt-file <비공개 임시 파일>`(POSIX에서 0600, 실행 뒤 삭제).
  `--single=${prompt}`, "--output-format", "json",
];
// detached(POSIX)로 프로세스그룹 리더 생성 → 타임아웃 시 grok과 **같은 그룹의** 자식까지 SIGKILL
// (자기 그룹을 만든 손자와 win32의 손자는 남을 수 있다 — `docs/06` "플랫폼 지원");
// stdout/stderr는 setEncoding('utf8')로 멀티바이트 청크 경계 손상 방지.
const r = await spawnBounded("grok", args, effectiveCwd, buildGrokEnv(mode, deps.env), timeoutMs);
```
- **`--always-approve`는 항상 붙인다** — 사용자 설정과 상관없이 헤드리스 편집이 이뤄지게 하려면 필수다.
  없으면 사용자 허용 규칙·grok의 `[ui] permission_mode`가 승인하지 않은 호출은 취소되고(`--permission-mode default`·`plan`에서는
  `[ui] permission_mode`도 승인하지 않았다 — 계약 §6) grok이 `stopReason: "cancelled"`로 끝나 그런 호출로는 파일이
  바뀌지 않는다(실측, `docs/specs/grok-cli-contract.md`; 규칙이 승인한 호출은 돈다 — 계약 §6). 대신 **자동 커밋은
  하지 않는다** — Claude/사람이 diff를 검토한 뒤에만 커밋(`docs/05-routing-policy.md`).
- 실행 전 `checkAuth(mode, ...)`로 인증을 선행 확인 — 실패 시 subprocess를 아예
  띄우지 않고 `isError: true`로 아래 **사전 확인 거절** 객체를 반환한다(이력에도 남기지 않는다):
  ```typescript
  {
    status: "blocked";        // "실행 전에 거절됨" — 위 실패 Output의 status 합집합에 없다, 아무것도 실행되지 않았다
    reason: "grok_not_installed" | "not_logged_in" | "no_api_key";
    mode: "subscription" | "api";
    billing: "subscription" | "metered_api";  // 설정된 mode에서 파생(billingFor) — 관측값이 아니다
    message: string;          // 안내 문장; not_logged_in이면 그 뒤에 grokHomeNote(있을 때)
  }
  ```
  `exitCode`·`cwd`·`filesChanged`·`billingCaveat`는 없다 — 설명할 실행이 없다. 모양은 워커 안 거절
  (`inside_grok_worker`)에 `mode`·`billing`을 더한 것이다. 전에는 `message` 문장 하나만 텍스트로 돌려줘
  "모든 `grok_build_delegate` 응답은 `mode`·`billing`을 명시한다"(절대 원칙 1)가 이 경로에서 거짓이었다(A90, v0.2.67).
  ⚠️ `billing`이 기대값과 같다는 것은 grok이 돌았다는 증거가 아니다 — `isError`와 `status`를 먼저 본다.
- `r.timedOut`이면 기본 `status: "timeout"`(설정 가능한 타임아웃, 기본 delegate 600초·verify 900초·plan 1200초, 초과 시
  SIGKILL). 단, 타임아웃 런의 stderr에 device-OAuth 플로우 마커(`DEVICE_AUTH_SIGNALS`)가
  보이면 `timeout`이 아니라 `auth_error`로 분류한다(아래 "분류 순서" 참고). grok이 끝난(또는 캡이
  터진) 뒤에는 자손이 파이프를 쥐고 있어도 호출이 `EXIT_GRACE_MS` 안에 끝난다(A41 — 전에는 그 자손이 사는 동안).
- stdout을 `JSON.parse`해 단일 객체(`{ text, stopReason, ... }`)로 파싱(`grok-result.ts`).
  **exit code는 성공/취소 모두 0**이라 신뢰하지 않는다 — **`isSuccessfulStopReason`
  (`end_turn` 또는 레거시 `EndTurn`)** 일 때만 성공으로 판정하고, 그 외(`cancelled` 등)는
  `status: "grok_error"`로 분류. 계약: `docs/specs/grok-cli-contract.md`.
- **브라우저 로그인 (A68):** 서버가 세션을 거절하면 grok은 헤드리스로도 브라우저 로그인을 열고 아무것도 출력하지 않은 채
  사람을 기다린다(계약 §7 E — 1.0.62·1.0.67·1.0.70, win32 실측). 래퍼는 grok이 그 시작을 적는 로그 한 줄(`<GROK_HOME>/logs/unified.jsonl`의
  `auth: inline auth flow` — 측정한 모양(`src: "shell"`, `ctx.reauth: true`가 아님)이고, 아직 살아 있는 그 grok의 pid이며, 감시를 시작한 뒤의
  시각인 것)을 실행 동안 읽고, 보이면 grok을 멈춰(win32에서는 grok만 — 연 브라우저는 남는다) `status: "auth_error"`로 끝낸다(`sign-in-watch.ts`).
  `message`는 grok이 브라우저 로그인을 시작해 멈췄다는 것, 열린 창은 닫아도 된다는 것, 그리고 모드별 인증 안내다. `sessionId`는 그 세션
  폴더가 있을 때만 싣는다(A53의 확인 — 1.0.70은 세션을 만들지 않았고, 1.0.52는 턴을 먼저 썼다: 계약 §1 ③). resume의 "그 폴더에서
  작업했다"와 A59 안내도 붙이지 않는다. 그 로그는 grok의 내부 형식이라 맞지 않게 되면 전처럼 캡까지 기다린다. `grok_cli`는 같은 경우
  `status: "error"`(`exitCode: null`)와 같은 `message`다.
- 분류 순서(`classifySpawnResult`): 코드가 보는 순서는 ⓪ 브라우저 로그인(위) → `auth_error` ① 타임아웃 → stderr에
  `DEVICE_AUTH_SIGNALS`가 보이면 `auth_error`, 아니면 `timeout` ② 파싱 실패(JSON.parse 예외)
  → stderr/stdout에 auth 신호가 있으면 `auth_error`, 없으면 `grok_error` — resume·continue의 stderr가 프로필 변경 거부로
  시작하면 세션 프로필·받은 값·출처·이어가는 플래그를 대는 메시지(A54 ①), stderr에 샌드박스 거부 신호가 있으면 사유(모르는
  프로필·bubblewrap 없음·namespace 거부)와 출처(요청 `sandbox`·`GROK_SANDBOX`·이어간 세션·config.toml 경로)를 대는 메시지(A33·A54) ③ **파싱된 에러 봉투**
  (`parsed.isError` + `looksLikeAuthFailure(stderr, stdout, text)`) → `auth_error` ④ 그 외
  `parsed.isError` → `grok_error` ⑤ 비-성공 stopReason → **stderr에만** auth 신호가 있으면
  `auth_error`. **실측으로 도는 주 경로는 ③**이다 — 세션 부재와 갱신도 실패하는 만료(C1)는 grok이 기다리지 않고
  에러 봉투를 낸 뒤 exit 1로 끝난다(계약 §7 B~D, 1.0.70도 — §7 E). 서버가 거절한 세션(C2)은 1.0.13·1.0.41·1.0.44·1.0.50에서
  그렇게 끝났고(계약 §7 C·D, §1 ③), 1.0.52에서는 브라우저 로그인을 기다렸으며(§1 ③), 1.0.62·1.0.67·1.0.70에서는 ⓪이다(계약 §7 E). ①의 device-OAuth 블록 경로는 1.0.13에서
  **재현되지 않았고** 보험으로 남겨둔 것이다. 신호 목록(`AUTH_ERROR_SIGNALS`)은 여기 옮겨 적지
  않는다 — 원천은 `mcp-server/src/delegate.ts`, 실측 근거는
  `docs/specs/grok-cli-contract.md` §7이다. `401`/`403`/`unauthorized`/`logged in` 같은 광범위
  토큰은 일반 grok 출력(예: HTTP 403을 반환하는 코드)에 오탐을 내 제외한다 — 매칭하는 것은
  상태코드가 아니라 자격증명 문구다. 1차 방어선은 여전히 실행 전 `checkAuth`.
- 실행 전 검증: `cwd`가 절대경로가 아니거나 존재하지 않는 디렉토리면 subprocess를
  띄우지 않고 `grok_error`(mode/billing 태그 포함)로 즉시 반환한다. grok을 시작하지 못한 이런 거절은 이력에 남지 않는다(A115 —
  없는 `cwd`, 거절된 옵션, worktree 생성 실패, grok 실행 실패). ⚠️ 단 `GROK_HOME`이 폴더에 따라 달라지면(상대
  경로 등, A35) 그보다 먼저 도는 인증 사전 확인이 **없는 폴더 아래의 홈**을 보고 "로그인 필요"로 거절한다 — 메시지
  뒤의 `grokHomeNote`가 그 없는 폴더를 가리킨다(v0.2.34의 알려진 한계). Windows에서 경로에 Windows가 이름을 바꾸는
  성분이 있는 `cwd` — 마지막 성분 끝의 점·공백(`C:\task.`, `C:\task \`), 뒤에 성분이 더 오는 성분의 점 하나(`C:\a.\task`) — 는
  v0.2.54부터 존재 확인보다 먼저 거부한다(`win32RenamedCwdMessage`): Node의 확인은 드라이브·UNC 경로를 이름 그대로 찾고(`\\?\`을
  붙인다) grok은 Windows 정규화로 다른 폴더(`C:\task.`는 `C:\task`, `C:\a.\task`는 `C:\a\task`)를 열어, 같은 경로가 두 쪽에 다른
  폴더였다. 메시지는 grok이 열 폴더와 그 폴더가 있는지를 말하고, 그 이름 그대로의 폴더(`\\?\`로 만든 것)도 있으면 grok이 그곳에서
  일하지 않는다고 말한다 — 대신 그 폴더로 바꿔 보내지는 않는다. `\\?\`·`//?/` 경로는 접두사를 뗀 같은 경로로 판단한다(Windows는 그런
  작업 폴더도 바뀐 폴더로 연다 — 이름이 바뀔 성분이 있는 이름 그대로의 폴더는 `\\?\`로도 작업 폴더가 되지 못했다, 실측). `\\?\`로 친
  경로는 grok도 이름 그대로 먼저 찾으므로 그 폴더가 없으면 존재 확인의 "없음"에 맡긴다. `\\.\` 경로와 POSIX는 그대로다(실측과 이전
  동작은 `docs/releases/v0.2.54.md`). grok 프로세스를
  아예 시작하지 못하면(ENOENT/EACCES, 그리고 `spawn`이 동기로 던지는 ENAMETOOLONG 등 — A39) 불투명한
  "출력 해석 불가"가 아니라 별도의 "프로세스를 시작할 수 없습니다" 메시지로 분류한다.
- `filesChanged`는 grok 출력이 아니라 `git -C cwd -c core.quotepath=false status
  --porcelain -z`에서 도출한다(리네임은 새 경로만 — 작업 트리 쪽 ` R`도(A45) — 공백/유니코드 경로 보존). git
  저장소가 아니면 빈 배열. **성공뿐 아니라 timeout·비-EndTurn·파싱 실패 시에도**
  중단 전 부분 편집을 검토할 수 있게 함께 반환한다. git 호출은 비동기(execFile,
  타임아웃/maxBuffer)라 이벤트 루프를 막지 않는다. 원본 grok stdout 전체를 Claude에게
  그대로 넘기지 않는다 — CLAUDE.md의 코딩 컨벤션 참고.

---

## 위임 이력 로깅 (`history.ts`)

`grok_build_delegate`가 `runDelegate`를 실행한 뒤(즉 pre-check를 통과한 실제 위임만),
`server.ts`가 `recordDelegation(input, result, { ts, durationMs })`을 호출해
`~/.grok-build/history.jsonl`에 JSONL 한 줄을 append한다. 용도는 provenance —
"이 변경이 Claude 것인지 Grok Build 것인지" 추적(`docs/05-routing-policy.md`).

- **서버 내부 기록**(PostToolUse hook 아님): 구조화된 `DelegateResult`에서 곧바로
  `HistoryEntry`를 만들므로(`buildHistoryEntry` — 통째 복사가 아니라 필드 선별)
  응답 엔벨로프 파싱이 필요 없고, hook 비활성화와 무관하게 항상 남는다.
- **cwd 밖(사용자 전역)** 에 기록해 위임된 리포의 `git status`/`filesChanged`를
  오염시키지 않는다.
- **자격증명·env·`rawStderrTail`은 절대 기록하지 않는다**(절대 원칙 #4). prompt·summary는
  `redactSecrets`(`history.ts`)로 가린 뒤 200자로 truncate한다. **무엇을 덮는지는 그 함수가 원천이다**
  (`SECURITY.md`는 사용자용 요약) — 형태 목록을 여기 두지 않는다(두 곳에 적었다가 한쪽이 낡았다). 가림은 프롬프트
  전문에 도는 선형 시간 규칙이다(A43). ⚠️ **마스킹은 완화이지 보장이 아니다** — 알려진 형태만 덮는다.
- `filesChanged`는 100개로 cap(`filesTruncated`/`filesCount`로 표기).
- **로깅은 실패해도 위임을 깨지 않는다**(`recordDelegation` 전체 try/catch swallow).
- pre-check 인증 실패(grok 미실행)는 위임이 아니므로 기록하지 않는다.
- **동시성(알려진 한계):** `appendFileSync`(O_APPEND)로 한 줄씩 append한다. 단일 프로세스는
  안전하지만, 여러 Claude Code 세션이 동시에 같은 `~/.grok-build/history.jsonl`에 append하고
  한 줄이 4KB(PIPE_BUF)를 넘으면 macOS·네트워크 FS에서 인터리브가 발생할 수 있다(크래시는
  아님 — `readHistory`가 손상 줄을 조용히 건너뛰어 사용량 요약이 소폭 과소집계될 뿐).
  베스트-에포트 provenance라 락 없이 알려진 한계로 둔다.

**`HistoryEntry` (1행):**
```typescript
{
  ts: string;              // ISO 8601 UTC
  mode: "subscription" | "api";
  billing: "subscription" | "metered_api";
  status: "completed" | "timeout" | "auth_error" | "grok_error" | "cancelled"; // cancelled: 호출자가 취소했거나 떠났다(A106)
  cwd: string;             // 위임 대상 (프로젝트별 추적)
  promptPreview: string;   // ≤200자, 공백 정규화. grok_cli 행은 grok이 보내는 질의(A80) — 표에 없는 플래그를 지나서는 그 값일 수 없는 단어(프롬프트 플래그의 값, `--` 뒤)만
  summaryPreview?: string; // ≤200자 (summary 있을 때만; grok_cli 행은 출력이 잘리지 않았고 읽기가 끝에 닿았을 때만 — `max_chars`(기본 4,000자)로 자른 출력은 비밀의 이름 뒤에서 시작하거나 값 안에서 끝날 수 있고, 캡이나 종료 유예로 끊긴 출력은 값 안에서 끝날 수 있다)
  filesChanged: string[];  // ≤100
  filesTruncated: boolean;
  filesCount: number;      // 실제 개수
  durationMs: number;      // runDelegate 벽시계
  worktreePath?: string;   // worktree 격리 실행 시에만
  sandbox?: string;        // --sandbox 프로파일 지정 시에만
  plan?: boolean;          // grok_build_plan(plan:true) 마커
  check?: boolean;         // grok_build_verify 마커 (프롬프트 자기검증)
  sessionId?: string;      // grok JSON sessionId — 이후 resume 힌트 (자격증명 아님)
  via?: "grok_cli";        // grok_cli 패스스루가 쓴 행에만 (A2); 없으면 delegate/plan/verify
  model?: string;          // B3: 실행이 기록한 모델 (1.0.30+)
  totalTokens?: number;    // B3: grok의 usage.total_tokens (이 레포가 합산한 값이 아니다)
  committed?: true;        // A32: HEAD가 움직였을 때만 — A49부터 실행 전후로 읽은 폴더 어디서든(요청 cwd 또는 worktree,
                           // 그리고 실행 전에 찾은 resume의 세션 폴더). continue의 폴더는 실행 뒤에야 알아 읽지 않는다
  resumedCwd?: string;     // v0.2.37: resume/continue이 grok을 띄운 폴더(worktree면 worktreePath, 아니면 cwd)가 아닌 곳에서
                           // 실행됐을 때 그 폴더 (결과의 resumedCwd — 시간 초과한 실행은 그 전에 멈췄을 수 있다) — worktree에서 요청 cwd의
                           // 세션을 resume하면 cwd와 같다; 시작 전에 거부된 실행의 행에는 없다(v0.2.51, A55)
}
```

### 2b. `grok_build_plan`

작업 접근 방식을 먼저 받아보는 미리보기. 셸·편집·쓰기·MCP 거부 규칙을 넘기지만 **읽기전용 보장은 아니다** — 아래 경고를 볼 것.
`grok_build_delegate` 전에 접근 방식을 확인하는 용도. 내부적으로
`runDelegate(plan: true)`를 재사용한다.

- **Input:** delegate·verify와 **동일한 필드 집합** — `{ prompt, cwd, timeout_ms?, worktree?, sandbox?,
  max_turns?, model?, effort?, best_of_n?, resume?, continue?, fork_session? }` (v0.2.21~; `fork_session`은 v0.2.60). 둘만 다르다:
  `disable_web_search`(v0.2.60 — 기능 보강 할 일 문서)와 `allow_media`(v0.2.66 — plan은 미디어 도구를 언제나 뺀다)는 받지 않는다 — strict
  스키마라 주면 버리지 않고 거절한다(A21). 이전에는 앞의 셋만 받고 나머지를
  **조용히 버렸다**(스키마는 `additionalProperties: false`를 광고하면서 거부는 하지 않았다 — docs/10 A14).
  `worktree`는 plan의 편집을 원본 작업 트리에서 떼어 놓는다(worktree 안을 가리킨 쓰기는 worktree에 떨어졌다) — 단 가두지는
  않는다: cwd 밖 쓰기를 막는 장치는 worktree에 없고(막히는 것을 본 것은 Linux의 `sandbox`뿐이다), 그런 쓰기와 push·`gh`·MCP 같은
  바깥 효과는 결과에 보이지 않는다. 거부 규칙이 없던 때 push는 worktree에서도 됐다(계약 §6).
- **동작:** `--always-approve` 대신 `--permission-mode plan`과 거부 규칙 `--deny Bash --deny Edit --deny Write --deny MCPTool(*)`를
  넘긴다(v0.2.39~, A50). `--permission-mode plan`만으로는 승인되지 않은 호출이 취소될 뿐이고, 사용자 허용 규칙(grok 설정·
  `~/.claude/settings.json`)이 승인한 쓰기·커밋·push·MCP 호출은 돌았다(계약 §6). 네 규칙은 `scheduler_create`·`workflow`(아래)를 빼고
  잰 경로를 전부 막았다 — 셸("deny rule on bash"), 쓰기와 하위 에이전트("deny rule on edit"), MCP("deny rule on mcp"); grok
  1.0.13·1.0.30·1.0.44·1.0.46, 배포 번들과 가짜 모델로 2026-10-04 측정. 대가로 `git status` 같은 읽기 셸도 거부되고 파일 읽기는
  된다. `web_fetch`·`web_search`·이미지·영상 생성·`send_feedback`은 재지 않았다. 예약·백그라운드 도구도 쟀다: `monitor`는 네
  버전 모두 거부됐고("deny rule on bash"), `scheduler_create`·`workflow`는 1.0.44·1.0.46(그리고 2026-11-04에 1.0.70)에서 거부됐지만("deny rule on edit")
  1.0.13·1.0.30에서는 이 규칙에 걸리지 않아, plan이 남긴
  예약 작업(`scheduler_create`)이 그 세션을 이은 승인 실행에서 돌았다. 그래서 v0.2.53부터 모든 plan은 거부 규칙 바로 뒤에
  `--disallowed-tools scheduler_create,scheduler_delete,scheduler_list,workflow`도 넘겨 네 도구를 모델에 내놓지 않게 한다(A60,
  `PLAN_DISALLOWED_TOOLS_ARGS` — 1.0.13·1.0.30·1.0.70에서 네 도구가 제시되지 않고 plan이 끝났다, 계약 §6). 넷은 묶음째다 — 일부만
  넣은 변이는 1.0.44 시절 빌드에서, 한 이름의 철자가 틀린 묶음은 1.0.30에서 세션 시작이 실패했다. 세션에 이미 남은 반복 작업은 지우지
  못한다(1.0.30에서 옛 plan의 작업이 그 세션을 이은 plan에 복원됐다 — 계약 §6). `grok_cli`로 `--permission-mode plan`을 직접 넘긴 실행은 원시 통로라
  이 규칙도 도구 제거도 붙지 않는다(§5). ⚠️ 규칙을 지키는 것은 grok이고 CLI는 스스로 업데이트된다(버전을 여기
  단정하지 않는다). 그래서 **숨기지 않는다**: plan 런도 delegate와 같은 before/after
  porcelain 차집합으로 `filesChanged`를 채우고, 거기에 더해 `git diff HEAD`와 **untracked 파일
  내용**(A42)의 해시를 비교해 **이미 더티했던 파일의 추가 편집**까지 잡는다(경로 차집합만으로는
  before=after라 놓친다). untracked 파일은 **모두** 크기·수정 시각을 보고, 목록 앞쪽 `UNTRACKED_HASH_MAX_FILES`개 중
  32 MiB 예산 안의 정규 파일은 내용까지 읽는다. 심볼릭 링크는 따라가지 않고 가리키는 경로로 센다. **못 보는 것:** 개수·예산
  밖에서 크기가 같고 수정 시각까지 되돌린 재작성, untracked 링크를 **통해** 무시되거나 저장소 밖에 있는 파일에 쓴 것,
  untracked 중첩 저장소의 맨 위 아래에서의 편집(git이 저장소 하나로 적는다), Linux에서 UTF-8이 아닌 이름(재작성을
  놓친다). 반대로 수정 시각만 바꿔도(`touch`) 쓰기로 센다. 비용은 untracked 파일 수에 비례하고 plan마다 두 번, timeout
  밖에서 든다(실측은 릴리스 노트 v0.2.36). HEAD가 움직였으면(커밋) 그것도
  쓰기다 — `committed: true`와 함께.
  결과에 `planWroteFiles`: `true`(변경됨·경고 message 동반) / `false`(변경 없음 확인) /
  생략(확인 불가 — 다른 실행이 함께 돌았거나(A108 — §2), 작업 트리를 읽지 못했거나(저장소 아님·커밋 없음·git 실패·시간 초과일 수 있다) grok이 일한 폴더를 실행 전에
  몰랐다(세션을 못 찾은 resume, continue). 완료된 plan이면 message가 가능한 원인을 말한다. 생략은 "쓰지 않음"이 아니다).
  plan 성공 판정은 파싱 성공 + 오류 엔벨로프 아님 +
  text 존재. plan 결과도 `tokens`/`turns`/`model`/`sessionId`를 싣는다(A42). grok이 요청에서 프롬프트나 @로 붙인 파일의
  일부를 뺐으면 완료된 plan의 `message`에도 A59 안내가 맨 끝에 붙는다(§2).
- 인증/과금/이력 로깅 경로는 delegate와 동일(이력엔 `plan: true` 마커).

### 3. `grok_build_verify`

작업을 위임하되 grok이 **스스로 검증**하게 한다. CLI 1.0은 `--check`를 거절하므로
(`unexpected argument`, 2026-08-14 실측) `--always-approve`만 붙이고 프롬프트 뒤에
고정 영문 검증 지시(`VERIFY_PROMPT_SUFFIX`)를 덧붙인다.

- **Input:** delegate와 동일 (`prompt`, `cwd`, `timeout_ms?`, `worktree?`, `sandbox?`,
  `max_turns?`, `model`/`effort`/`best_of_n`/`resume`/`continue`). `best_of_n`은 값이 있으면 spawn 없이 거절.
- **동작:** 성공 판정·`filesChanged`는 delegate와 동일(편집함). `summary`에 grok의
  자기검증 체크리스트가 포함된다. 내부적으로 `runDelegate({ check: true })` 재사용. 이력엔
  `check: true` 마커. `fork_session`·`disable_web_search`도 delegate처럼 받는다(v0.2.60), `allow_media`도(v0.2.66).
- **고정 출력 스키마 (v0.2.60 — `docs/specs/2026-11-29-delegate-options-design.md`).** 모든 verify 실행이 `--json-schema`로
  `VERIFY_OUTPUT_SCHEMA`를 넘긴다: `{ summary: string, checklist: [{ item, result: "pass"|"fail"|"not_run", note }], remainingRisks: string[] }`
  (strict — 모든 객체가 닫히고 모든 속성이 필수). grok은 그것을 `response_format`(json_schema, strict)으로 보내고, 답을 스스로 검사해
  봉투에 `structuredOutput` 또는 `structuredOutputError`를 싣는다 — 맞지 않아도 다시 묻지 않는다(1.0.13·1.0.30·1.0.92, 쿼터 0).
  - 완료된 실행에 그 모양의 `structuredOutput`이 있으면 `verification: { summary, checklist, remainingRisks }`를 싣고, `summary`는 그
    마지막 답의 요약과 체크리스트를 글로 펼친 것이다. 실세션에서는 스키마 아래 모델의 **모든** 메시지가 JSON이었다 — 봉투의 `text`에 진행
    메모 둘과 마지막 답, JSON 셋이 이어져 있었다(grok 1.0.92) — 그 글을 그대로 넘기면 `summary`가 JSON 더미가 된다.
  - 읽지 못하면(grok의 `structuredOutputError`, 봉투에 둘 다 없음, 모양이 다른 값) `verification` 없이 `verificationError`와 `message`를
    싣고, `summary`는 grok의 글 그대로다. 실패한 실행(`grok_error`·`timeout`·`auth_error`)에는 둘 다 없다.
  - v0.2.64: `pass` 항목이 쓴 파일을 대는데 `filesWritten`에도 디스크에도 없으면 `message`가 경고한다(status는 그대로 — 위 "세션
    기록에서 읽는 것"의 "verify 자기점검 경고").
- ⚠️ 로드맵 초안의 "독립 `/verify`(샌드박스 빌드/테스트/스크린샷·영상)"와 구 `--check`
  플래그는 1.0 CLI에 **없다**.

### 4. `grok_build_usage`

`~/.grok-build/history.jsonl`(Phase 2 이력)을 집계하는 **읽기전용** 요약. `session_id`가 없으면 grok 호출·인증
없음(로컬 로그만 읽음) — 있으면 아래처럼 `grok usage`를 부른다. 과금 투명성(절대 원칙 #1)과 직결.

- **Input:** `{ cwd?, limit? }` (cwd로 프로젝트별 필터, limit=recent 개수 기본 10)
- **Output:** `UsageSummary` — `total`, `byMode`, `byBilling`(구독 vs 종량제 강조),
  `byStatus`(취소는 `cancelled` — 성공률의 분모에서 뺀다), `counts`(plan/check/worktree 사용 횟수), `totalFilesChanged`,
  `firstTs`/`lastTs`, `recent`(최근순, `sessionId?` 포함 가능),
  **`lastSession?`**(cwd 필터 내 최신 `sessionId` 힌트 — `/grok:resume`용),
  **`insights`**(성공률·구독 과금 비중·headline·tips).
  파일 없으면 `total: 0` + 온보딩용 insights. 파일이 있는데 읽지 못했으면 `unreadable: { path, code }`를 싣고 headline이 그
  까닭을 말한다(A111, v0.2.71 — 이력이 없다는 뜻이 아니다).
- 구현: `usage.ts`의 `readHistory` + `summarizeHistory` + `buildUsageInsights`.
  슬래시 커맨드 `/grok:usage`.
- **`session_id`(v0.2.58 — opt-in, `docs/specs/2026-11-29-read-tools-design.md`).** 세션 UUID를 주면 이력 요약 대신
  `grok usage -- <id> [turn]`을 돌려 그 세션(`turn`을 주면 그 턴)의 수만 돌려준다.
  - grok 1.0.92에서 요청 0이었다(쿼터 0, 실측). 위임 이력에는 행을 남기지 않는다(A53).
  - **Input:** `session_id`(UUID 꼴만 — 아니면 spawn 없이 거절), `turn?`(양의 정수, `session_id`와 함께만), `cwd?`(grok이 실행될
    절대 폴더 — 상대 `GROK_HOME`이 그 폴더를 따른다). `limit`과 함께 쓰면 거절한다.
  - **Output:** `{ ok: true, sessionId, updatedAt?, turn?, model?, inputTokens, cachedReadTokens?, cacheCreationTokens?,
    outputTokens, reasoningTokens?, totalTokens, modelCalls, byModel? }`. `byModel`은 grok의 출력에 `modelUsage`가 없으면 빠지고,
    읽을 수 없는 `modelUsage`(객체가 아니거나 `null`이거나 항목의 수가 빠진 것)는 빈 값이 아니라 실패다. 그 밖의 `?` 필드는 grok이
    찍지 않았거나 `null`로 찍었으면 빠지고, 다른 형(수 자리의 글자 등)으로 찍었으면 실패다. 토큰 함정(계약 §2):
    - `inputTokens`는 `cachedReadTokens`를 포함한다;
    - `reasoningTokens`는 `outputTokens`의 일부다;
    - `totalTokens`에 다시 더하지 않는다.
  - 달러(`costUsdTicks`)와 `turnCount`는 싣지 않는다 — 구독 실행의 비용 숫자는 청구가 아니고, 턴은 모델 호출이 아니다.
  - **실패:** `{ ok: false, message }`(`isError: true`) — 없는 세션·턴은 grok의 말("Session '…' not found.")을 싣는다.

### 4a. `grok_build_status`

**한 번에** 인증 + 사용량 대시보드. **spawn 없음 · 편집 없음.**  
구현: `checkAuth` + `summarizeHistory` + `configBillingCaveat`(`config-keys.ts` — 구독 모드에서
grok의 `config.toml`을 **읽기만** 한다) + `buildStatusSnapshot` (`status.ts`).

- **Input:** `{ cwd? }` (절대 경로, optional) — usage 필터이자, 상대 `GROK_HOME`을 푸는 폴더(v0.2.34, §1과 같음)
- **Output:** `StatusSnapshot` — `ready`, `mode`, `billing`, `serverVersion`, `authMessage`,
  optional **`billingMismatch`** (subscription 모드인데 이력에 metered_api),
  optional **`billingCaveat`** (config.toml의 모델별 키 — 위 §2의 `billingCaveat` 절),
  optional **`grokHomeNote`** (`GROK_HOME`이 폴더에 따라 달라질 때 — 상대 경로, Windows는 드라이브 없는 `\x`도 —
  이 대시보드가 어느 폴더의 홈 기준인지; 또는 `GROK_HOME` 앞뒤에 공백 문자가 있을 때 — v0.2.35; 또는 `GROK_AUTH_PATH`가 상대 경로일 때 — v0.2.71),
  `usageHeadline`, rates, `lastSession?`, `tips`, **`nextSteps`**
- `isError`는 **항상 false**다 — 읽기 전용 진단이 완전한 페이로드를 냈으면 호출은 성공한 것이고,
  "인증 안 됨"은 그 답의 한 **필드**(`ready`·`authMessage`·`reason`)이지 답을 못 낸 게 아니다.
  (v0.2.21~. 이전에는 `!auth.ok`였고, isError로 버리는 소비자가 13개 필드를 통째로 잃었다 — docs/10 A10.
  `grok_auth_check`는 의도적으로 그대로다: 출력 전체가 판정이라 잃을 다른 필드가 없다.)
- 슬래시: `/grok:status`

### 4b. `grok_build_worktree`

래퍼 관리 worktree 수명 주기. **자동 커밋 없음.** 구현: `worktree.ts`.

- **Input:** `{ action: "list"|"diff"|"apply"|"remove"|"prune"|"grok_du"|"grok_gc_preview", cwd: string, worktree_path?: string, max_age_days?: number, apply?: boolean, force?: boolean }`
- **list** — `git worktree list --porcelain` (cwd 절대경로 필수)
- **diff** — worktree uncommitted 파일 + 통계. 서브모듈 폴더 안의 파일도 목록에 넣는다(worktree는 서브모듈을 체크아웃하지 않아 `git status`에는
  보이지 않는다 — A102). apply가 옮기지 못하는 폴더가 있으면 `message`가 이름을 댄다. 통계만 만들지 못하면(커밋이 없는 저장소) 목록은 그대로 `ok: true`로 돌려주고
  `message`가 까닭을 말한다(A95)
- **apply** — worktree의 인덱스를 임시 폴더에 복사해 거기에 `git add -A`한 변경(untracked 신규 파일 포함)을
  cwd에 `git apply --check` → `git apply` (커밋 안 함). worktree의 인덱스는 건드리지 않는다 — 인덱스에만 있는 것(Windows의 실행 비트)이 남는다(A118).
  대상이 실행 비트를 담지 못하면(`core.fileMode=false`) `message`가 그 파일과 `git add --chmod=+x`를 말한다. `filesChanged`는 이름을 바꾼 파일의 옛 이름도 담는다.
  - 패치는 plumbing(`diff-index`)으로 만든다 — 사용자의 `diff.*`·`color.*`·`apply.whitespace` 설정과 textconv·외부 diff가 내용이나
    경로를 바꾸지 않는다(A100).
  - **전부 아니면 전무다.** 패치로 옮길 수 없는 작업 — 서브모듈 안의 변경, 다른 커밋으로 옮겨진 서브모듈(`git apply`는 exit 0을 주고도
    옮기지 않는다), grok이 만든 중첩 저장소 — 이 있으면 아무것도 쓰지 않고 `ok: false`와 `notApplied: string[]`(그 폴더들)를
    돌려준다(A102·A103).
  - 쓰다가 실패하면(다른 프로그램이 잡고 있는 파일 등) 대상 파일을 적용 전으로 되돌리고 `message`가 그렇게 말한다. 되돌리지 못한
    파일이 있으면 그 이름과 원본 사본을 남긴 폴더를 말한다(A101).
- **remove** — 커밋되지 않았거나 상태를 읽을 수 없는 worktree는 `force: true`가 아니면 **거절**한다.
  `force`(remove 전용)는 미커밋 작업이 남아 있어도 지운다. 이 플러그인은 커밋하지 않으므로 그 작업은
  복구할 수 없다 — 먼저 diff 또는 apply. 파일은 깨끗해도 분리된 HEAD가 어느 브랜치·태그·원격 추적 브랜치에도 없는 커밋이면 같은 까닭으로
  거절하고, 커밋과 `git branch`를 말한다(A118). 소유 레포를 찾을 수 없는 고아는 이 래퍼가 만든 이름일 때만 `force`로 폴더째 지운다(A104). 통과한 뒤에야 `git worktree remove --force`를 실행한다.
  경로는 `~/.grok-build/worktrees` **하위만** 허용.
  이어서 동반 브랜치 `grok/<name>`을 `git branch -d`로 지운다 — `-D`가 아니라 `-d`이므로
  머지되지 않은 커밋이 있으면 git이 거절하고, 그 경우 `branchDeleted: false`로 보고만 한다.
- **prune** — `~/.grok-build/worktrees` 아래에서 `max_age_days`(기본 7)보다 오래 전에 **만들어진**
  트리를 찾는다. 나이는 디렉토리 mtime이라 **생성 시각**이지 마지막 사용 시각이 아니다
  (중첩 파일을 고쳐도 부모 mtime은 안 바뀐다) — 그래서 `createdDaysAgo`라는 이름을 쓴다.
  **기본은 dry run**, `apply: true`일 때만 지운다. 안전장치 두 가지:
  (a) **미커밋 변경이나 어느 브랜치에도 없는 커밋이 있는 트리는 절대 지우지 않는다**(`skippedDirty`로 보고; 그 커밋은 후보의
  `strandedCommit`) — 적용하지 않은
  grok 작업을 나이만 보고 날리지 않기 위해서다.
  (b) base dir는 **전역**인데 `git worktree remove`는 **레포별**이므로, 각 트리의 `.git` 파일에서
  `gitdir:`을 읽어 **등록한 레포**를 찾아 그쪽에서 제거한다. 하나가 실패해도 나머지는
  계속한다(`removed` / `skippedOrphan` / `skippedDirty` / `failed`).
  (c) **소유 레포를 찾을 수 없는 고아는 지우지 않고 `skippedOrphan`으로 보고한다**(A104) — 레포가 지워진 것과 이름이 바뀌었거나
  드라이브가 빠진 것을 구별할 수 없고, 안에 적용하지 않은 작업이 남았는지도 물을 수 없다. 버릴 것은 `remove`에 `force: true`로
  하나씩 지운다.
- **grok 자신의 홈 읽기 둘(v0.2.58 — `docs/specs/2026-11-29-read-tools-design.md`).** 래퍼의 worktree가 아니라 grok의
  홈(`~/.grok`)과 grok 자신의 worktree를 읽는다. `cwd`는 grok이 실행될 폴더다. `apply`·`force`를 함께 주면 spawn 없이 거절한다.
  - **grok_du** — `grok du --json`. `{ ok: true, schemaVersion?, grokHome?, totalBytes, topLevelDirs?, rootFilesBytes?,
    worktrees?, registry? }`.
    - `worktrees`는 grok이 준 그대로다. `worktrees`와 `topLevelDirs`는 grok의 출력에 그 키가 없으면 빠진다.
    - 읽을 수 없는 모양은 빈 목록이 아니라 실패다 — 배열이 아니거나 `null`인 `worktrees`·`top_level_dirs`, 키가 바뀐 `top_level_dirs`
      항목. 나머지 `?` 필드는 grok이 찍지 않았거나 `null`로 찍었으면 빠지고, 다른 형으로 찍었으면 실패다.
    - `--clean`·`--clean-orphaned`·`--yes`는 넘기지 않는다. 1.0.92에서 요청 0.
  - **grok_gc_preview** — `grok worktree gc --dry-run --max-age <시간>h`.
    - `max_age_days`(기본 7, 36500일까지)를 시간으로 바꿔 넘긴다(최소 1h — 1.0.92는 단위 없는 수를 거부한다). 상한은 큰 수의 시간이
      지수 표기(`2.4e+301h`)로 가지 않게 한다.
    - `{ ok: true, dryRun: true, deadRecords, expiredWorktrees, skippedGuarded, unparsedLines?, unparsedLineCount?, report }`. 보고에
      "Dry run: no changes made." 줄이 없으면 미리보기로 보이지 않고 실패다. 세 개수도 1.0.92처럼 저마다 한 줄에 하나의 수로 있어야
      한다 — 빠지거나, 이름이 바뀌거나, 읽을 수 없는 수(`2 (1 in use)`, `1,234`)거나, 두 번 나오면 실패다.
    - 보고의 그 밖의 줄(잰 적 없는 종류 — 다른 개수, 오류 줄 등)은 `unparsedLines`로 싣는다. 세 개수가 보고의 전부가 아닐 수 있다는
      표시다. 20줄까지 싣고, 잘랐으면 `unparsedLineCount`가 원래 줄 수를 말한다.
    - `-f`/`--force`는 넘기지 않는다.
    - grok이 시작하며 xAI API에 GET을 보낸다 — 설정 둘과 번들 둘. 세션이 있으면 인증되고, 401이면 셋에서 멈춘다. 로그아웃이면 하나도
      보내지 않았다(1.0.92 실측 — 모델 호출은 아니다).
- 슬래시: `/grok:worktree`

### 4c. `grok_build_route`

Claude vs Grok 추천만. **spawn 없음 · 파일 편집 없음 · 과금 영향 없음.**  
구현: `routing.ts` `routeTask` + `orchestrator.ts` `planNextAction`.  
계약: `docs/07-orchestrator-integration.md`.

- **Input:** `{ task?, signals?, metered_billing? }`
- **Output:** `RouteDecision` 필드 + **`nextAction`** (`phase`, `tool?`, flags, `instruction`)
  — `risk`, `worker`, `reasons`, `suggestedTool?`, `suggestedFlags?`, `safetyNotes`
- HIGH 신호(security/architecture/…)는 LOW보다 항상 우선 → `worker: "claude"`
- 슬래시: `/grok:route` · 위임 후 검수: `/grok:review`

### 4d. `grok_build_sessions`

grok 자신의 세션 기록을 읽는다 — 목록과 검색. **읽기 전용, 삭제 없음**(삭제는 `grok_cli`의 `sessions delete`로 남는다 — 그
확인 규칙과 함께). v0.2.58, 2026-11-29 오너가 정한 새 도구(`docs/specs/2026-11-29-read-tools-design.md`). 구현: `read-tools.ts`.

- **Input:** `{ action: "list"|"search", query?: string, limit?: number, all?: boolean, cwd?: string }`.
  - `query`는 search에만 쓰고, search에는 필수다. 비지 않은 한 줄, 200자까지. `--` 뒤에 넘기므로 `-`로 시작해도 검색어다.
  - `limit`은 1–100, 기본 20(grok과 같다).
  - `all`은 list에만 쓴다(모든 폴더). search는 grok이 그 폴더의 세션만 찾는다.
  - `cwd`는 grok이 실행되고 목록·검색이 좁혀지는 절대 폴더다. 없으면 서버의 작업 폴더다.
- **실행:** list는 `grok sessions list -n <limit> [--all]`, search는 `grok sessions search -n <limit> -- <query>`.
- **Output:** `{ ok: true, action, scope: "folder"|"all", cwd, count, sessions: [{ id, lines }], warnings, otherStderr?,
  otherStderrCount?, total?, unparsedLines?, unparsedLineCount? }`.
  - `cwd`는 grok이 실제로 돈 폴더다 — 목록이 그 폴더의 것이다.
  - `lines`는 id로 시작하는 줄과 바로 이어지는 들여 쓴 줄이고, grok이 찍은 그대로다(색 코드는 뗀다). 열·날짜는 풀지 않는다 — 표
    모양은 grok이 바꿀 수 있고, 안정적인 것은 id 줄이다.
  - `warnings`는 stderr의 `warning:` 줄이다(클라우드 조회 실패, 거절된 세션의 "token is invalid or expired" 등). 그래도 로컬 세션은
    돌아온다. stderr의 다른 줄은 `otherStderr`로 싣는다 — 말이 바뀐 경고도 사라지지 않는다.
  - `total`은 search의 "Total: N"이다(1.0.92가 찍은 철자 그대로 — 콜론 뒤 빈칸 하나, 앞에 0을 덧붙이지 않은 수). 보여 준 수인지 모든
    일치인지는 재지 않았다. list는 `total`을 싣지 않는다.
  - `unparsedLines`는 잰 적 없는 종류의 줄이다. 버리지 않고 싣는다. 표의 줄로 보는 것은 잰 머리글(열 이름이 같은 줄)과 "(no label)"
    뿐이다 — 다른 괄호 줄이나 행 옆의 "No sessions found."도 여기로 간다.
  - `unparsedLines`·`otherStderr`는 20줄까지 싣고, 잘랐으면 `unparsedLineCount`·`otherStderrCount`가 원래 줄 수를 말한다.
  - 읽은 항목이 없을 때 빈 목록으로 받는 것은 그 action의 잰 빈 출력뿐이다 — list는 "No sessions found.", search는 "Total: 0". 그 밖은
    실패다 — 읽지 못한 표를 "세션 없음"으로 말하지 않는다. 빈 stdout, 행 없는 머리글·그룹 라벨, 다른 action의 빈 출력도 실패다.
    빈 목록 옆에 잰 적 없는 stderr 줄(오류 등)이 있어도 실패다.
- **네트워크:** 부를 때마다 클라우드 세션을 묻는 GET 하나(`/v1/sessions/search?limit=100`)를 xAI API에 보낸다. search는 그 요청에
  검색어를 싣는다(`&query=…`). 세션이 있으면 인증 헤더가 붙고, 로그아웃이면 붙지 않는다. 401이든 로그아웃이든 브라우저 로그인은
  시작하지 않았다(1.0.92 실측 — 모델 호출은 아니다). 위임 이력에는 행을 남기지 않는다.
- **실패:** `{ ok: false, message, outputTail?, stderrTail? }`(`isError: true`). 입력이 action에 맞지 않으면 spawn 없이 거절한다.
  grok의 출력을 읽지 못한 실패도 grok의 stderr 끝을 싣는다 — 그곳의 경고가 까닭일 수 있다.
- id는 `grok_build_delegate`의 `resume`과 `grok_build_usage`의 `session_id`에 쓴다. 슬래시: `/grok:sessions`.

### 5. `grok_cli`

임의의 grok 서브커맨드를 **빌링 안전 env**로 실행하는 범용 passthrough. `/grok:*` 유틸
커맨드(sessions/export/memory/inspect/models/mcp/logout/update/
version/trace)와 `/grok:cli` raw passthrough의 구동부다. `login`은 이 목록에서 제외 —
항상 차단되어 터미널 직접 실행으로 안내한다. 구현: `grok-cli.ts`의
`runGrokCli`(`mcp-server/src/grok-cli.ts`).

> ⚠️ **프롬프트를 실은 passthrough는 진짜 위임이다** (2026-09-05 A1~A5 감사, `docs/10`).
> `args`에 `-p`·`--single`(숨은 별칭 `--print` — A62, 계약 §16)·`--prompt-file`·`--prompt-json`이 있으면 그 실행은 파일을 고치고
> 구독 턴을 쓴다 — 따라서 **pre-delegate 인증 hook 게이트를 받고**(matcher에 `grok_cli` 포함; 단 상대 경로
> `GROK_HOME`에서는 hook이 grok의 폴더를 알 때 — `cwd`가 있고 인자에 `--cwd`가 없을 때 — 만 확인한다. 그 밖에는
> 통과시키고, `runGrokCli`에는 서버 확인이 없으므로 grok 자신의 확인만 남는다 — A35)
> **`recordDelegation`으로 이력에 남는다**(`via: "grok_cli"`, `filesChanged` 포함). 응답에는
> `promptRun`·`filesChanged`가 붙는다.
> `--` 뒤의 토큰은 글자일 뿐이다 — 프롬프트 플래그처럼 보여도(`sessions search -- "-p x"`의 검색어) prompt run이 아니고 이력에
> 남지 않는다(A84, v0.2.59 — v0.2.58은 그 검색을 완료된 위임 행으로 남겼다). `--`의 자리는 이 도구의 다른 규칙이 읽는 파스(플래그 표)로
> 정한다. 그 파스는 값 플래그 바로 뒤의 `--`를 그 플래그의 값으로 읽지만, grok 1.0.92는 그런 실행을 clap에서 거절한다("*a value is
> required …*", exit 2, 요청 0 — 계약 §16 "1.0.92 재측정"). 그래서 그 읽기는 grok이 거절할 실행을 어떻게 기록하느냐만 정한다 —
> `--model -- -p x`는 prompt run으로 기록된다. hook 게이트(`mayRunTurn`)는 `--`의 자리를 따지지 않고 그 뒤도 세어 로그인을 요구한다. 덜
> 막아 쿼터를 확인 없이 쓰는 쪽보다 더 막는 쪽을 고른 그 설계대로다 — 값 플래그 뒤의 `--`를 grok이 거절한다는 것은 잰 플래그(`--model`·
> `--cwd`)의 사실이고, 게이트는 스스로 바뀌는 CLI의 그런 스냅샷에 기대지 않는다.
> 프롬프트 없는 서브커맨드(`sessions`/`models`/`inspect`/`--version`)는 **둘 다 해당 없음** — 턴을 쓰지
> 않고, 로그아웃 상태를 진단하려고 치는 명령을 막으면 안 되기 때문이다. 다만 그중에도 지우는 것이 있다
> (`sessions delete`·`memory clear`·`worktree rm`) — 보내기 전에 범위를 확인하고, 사용자가 청하지 않은
> `-y`·`--yes`·`-f`·`--force`는 붙이지 않는다(도구 설명과 `commands/cli.md`, v0.2.43부터).
> 그래도 감사 가능한 코딩 작업의 기본은 `grok_build_delegate`다 (worktree 격리·plan·구조화 결과).
> 여기서 넘긴 `--permission-mode plan`에는 `grok_build_plan`의 거부 규칙도 도구 제거도 붙지 않는다 — 인자는 그대로 간다(§2b, A50·A60).

**Input:**
```typescript
{
  args: string[];        // grok에 넘길 인자 배열 (예: ["sessions"], ["models"], ["inspect", "--json"]) — 1~256개(v0.2.47~: 상한이 없던 배열은 원소마다 검증 이슈를 쌓아 서버를 멈출 수 있었다, docs/releases/v0.2.47.md)
  cwd?: string;          // 실행 디렉토리 (기본 process.cwd())
  timeout_ms?: number;   // 기본 60000 (60초). 최대 2147483647 (A46)
  max_chars?: number;    // stdout 예산 상향 (기본 4000, 상한 100000) — 문서 전체가 필요할 때만 (v0.2.21~)
}
```

**Output (`GrokCliResult`):**
```typescript
{
  status: "ok" | "error" | "blocked" | "timeout" | "cancelled"; // cancelled: 호출 자체가 취소됐다(A106) — 아래 cancelled 필드와 다르다
  exitCode: number | null;  // 정상 종료 시 grok exit code, blocked/timeout이면 null
  stdoutTail?: string;      // stdout 끝부분만 (전체 덤프 금지 — 토큰 절약, 컷 4,000자)
  stdoutTruncated?: boolean;   // stdoutTail이 잘린 "꼬리"인지 (v0.2.14~)
  stdoutTotalChars?: number;   // 잘렸을 때 원본 전체 길이 (v0.2.14~)
  stdoutKept?: "head" | "tail";  // 잘렸을 때 어느 쪽을 남겼는지 (v0.2.21~ — inspect/help는 head, 앞에 스위치가 와도(A94); 프롬프트 실행은 tail)
  stdoutCutShort?: boolean;    // 출력이 글 중간에서 끝날 수 있음 — 캡에 걸렸거나(읽은 것과 상관없이 — grok을 죽였다), grok이
                               // 끝난 뒤 유예가 지나도록 grok이 띄운 것이 stdout을 쥐었다(A41; stderr만 쥔 것은 해당하지 않는다) (v0.2.36~)
  stderrTail?: string;      // stderr 끝부분만
  mode: "subscription" | "api";            // 서버에 설정된 인증 모드 (관측값 아님)
  billing: "subscription" | "metered_api"; // 과금 방식 — mode와 함께 항상 보고 (투명성)
  cancelled?: boolean;      // 확인 프롬프트가 무응답으로 취소됨 = 아무것도 안 바뀜 (v0.2.21~)
  paymentRequired?: boolean; // v0.2.57: 실패한 실행(status "error" — 0이 아닌 종료나 종료 코드 없음)의 stderr에 HTTP 402 줄이
                            // 있을 때만 true로 실린다 — message는 delegate와 같은 안내. grok_cli는 billingCaveat를 싣지 않으므로
                            // (v0.2.33 범위 — docs/specs/2026-09-24-config-model-keys-billing-caveat.md) 덧붙임도 없다:
                            // 설정이 그 모델에 자체 키를 주었다면 그 402는 그 키의 계정에서 왔을 수 있다(grok_build_status가 알린다)
  rateLimited?: boolean;    // v0.2.63: 실패한 실행의 stderr에 HTTP 429 거절(xAI의 resource-exhausted 등 — 아래 "에러 메시지")이
                            // 있을 때만 true로 실린다 — message는 delegate와 같은 안내, 402처럼 덧붙임은 없다
  message?: string;         // blocked/timeout/error/cancelled/402/429 안내 문구 (한국어)
}
```

- **브라우저 로그인 (A68):** grok이 헤드리스로 브라우저 로그인을 시작하면(서버가 세션을 거절했을 때 — 계약 §7 E) 그 자리에서 멈추고
  `status: "error"`, `exitCode: null`, delegate와 같은 `message`를 돌려준다 — 판정은 delegate 절의 "브라우저 로그인"과 같다.

- **빌링 안전 env:** delegate와 동일하게 `buildGrokEnv(mode, env)`를 통과시킨다 —
  subscription 모드면 `XAI_API_KEY`·`GROK_CODE_XAI_API_KEY`를 제거하고 grok bin을 PATH
  앞에 붙인다(절대 원칙 #1 준수). 어느 서브커맨드든 구독/종량제 경로가 delegate와 일치하며,
  설정된 `mode`와 그로부터 파생된 `billing`을 결과에 함께 보고한다 (관측값 아님).
- **비-헤드리스 denylist(`status: "blocked"`):** 헤드리스로 돌릴 수 없는 서브커맨드
  — `dashboard`·`agent`(서버 모드)·`leader`·`completions`·`wrap`·`cursor-worker`(A29)와 그것의 새 이름 `worker`·숨은
  `workspace`(A79; 둘 다 `completions bash`로 조사), 그리고 `login`·`import`
  — 은 spawn하지 않고 안내/`blocked`를 반환한다(행 방지). `login`은
  `--device-auth`를 포함해 **항상 차단**된다(버퍼드 spawn이 device-code URL을 제때 못 내보내고
  블록되므로 — `grok-cli.ts`의 `isBlockedGrokCommand`가 `sub === 'login'`이면 무조건 차단).
  `/grok:login`은 `grok_cli`를 호출하지 않고 터미널 로그인만 안내한다.
- **`mcp login`(`status: "blocked"`, A87):** 분류는 최상위 서브커맨드로 하므로 `mcp`의 하위 명령은 `mcp`를 따라 통과하는데,
  grok 1.0.104가 더한 `mcp login <이름>`("*Sign in to an MCP server in the browser*")은 예외로 거부한다. 배포 번들 v0.2.60으로
  잰 결과는 이렇다. grok은 브라우저를 제 자식으로 열고 사람을 기다렸고, 호출은 시간 제한에 `timeout`과 이미 죽은 로그인 URL로 끝났으며,
  그 브라우저는 호출 뒤에도 남았다(계약 §21). `mcp` 뒤의 위치 인자를 모두 본다. grok은 `mcp` 뒤에 숨은 전역 값 플래그
  (`--api-key <K>` 등)를 받는데, 그 값이 `login` 앞 자리에 들어가기 때문이다. 그래서 이름이 `login`인 서버를 다루는 명령과
  `mcp help login`도 거부된다(실패 시 닫는 쪽). 같은 서버에 대한 `mcp list-tools`·`mcp doctor`는 브라우저를 열지 않고
  인증이 필요하다고만 알렸다. 그 둘과 `list`·`add`·`remove`·`enable`·`disable`은 그대로 돈다.
- **`memory serve`(`status: "blocked"`, A113):** `completions bash`에만 나오는 숨은 명령이다. 도움말은 "*Serve memory to this user's grok
  processes over a local socket until idle*" — 호출보다 오래 사는 서버라 `mcp login`과 같은 방법으로 거부한다.
- **값을 받는 플래그 뒤의 옵션(A112):** grok은 `-`로 시작하는 토큰을 값으로 주지 않는다(계약 §16). 거부 목록도 그렇게 읽는다 —
  `-p --model sessions login`의 서브커맨드는 `login`이다.
- **프롬프트가 될 맨 단어(`status: "blocked"`, A11·A52):** grok은 서브커맨드가 아닌 첫 위치 인자를 프롬프트로 받는다. `-p` 없는
  프롬프트는 어느 쪽이든 거부한다 — 혼자면 대화형 UI가 열려 실측에서 그 단어를 모델에 보냈고(인증 hook도 위임 이력도 거치지 않는 턴),
  grok 1.0.92는 뒤의 단어를 서브커맨드 이름까지 그 프롬프트에 붙여 보낸다(`hello world`·`fix the bug sessions list` 실측 — 1.0.70까지는
  뒤에 다른 인자가 있으면 오류로 끝났다, `sesions list` → exit 2). 그래서 그런 단어는 spawn 없이 거부한다. 인자는 grok이 받는 플래그의 표(`--help`에 있는 것과 숨은 것 — `grok-cli.ts`의
  `parseGrokArgs`)로 읽는다: `--x=y`는 제 값을 품고, 값을 받는 플래그는 다음 토큰을, 값이 선택인 `-r`/`-w`/`--fork`는 옵션이 아닌 다음 토큰을
  (서브커맨드 이름이어도) 값으로 먹으며, 앞에 위치 인자가 없는 `--` 뒤 첫 단어는 프롬프트다(사실은 계약 §16). 표에 없는
  플래그가 첫 단어 앞에 있으면 거부한다 — 그 플래그가 값을 받는지에 따라 grok이 읽는 첫 단어와 프롬프트가 갈린다(A83: 1.0.92는 프롬프트
  단어 뒤의 서브커맨드 이름까지 프롬프트로 읽는다). 분류될 때까지 그런 실행은 터미널에서 한다. 거부 목록은 프롬프트 뒤 COMMAND 자리(`anyword wrap …`)의 비-헤드리스
  서브커맨드도 잡는다 — 첫 위치 인자가 서브커맨드가 아니면 둘째 자리도 본다. 거부하지 않는 것: 프롬프트 플래그(`-p` 등)를 실은 실행 —
  grok 1.0.92는 플래그의 값과 맨 단어를 이어 한 프롬프트로 헤드리스로 보내고(1.0.70까지는 함께 받지 않고 exit 2였다), 그 실행은 hook이
  막고 이력이 적는다 —, 그리고 도움말·버전(`--help`·`-h`·`--version`·`-v`·`-V`, grok은 찍고 끝난다).
- **프롬프트 플래그 없는 `--memory-flush`(`status: "blocked"`, v0.2.52 — A63):** 숨은 스위치 `--memory-flush`는 1.0.44에서 메모리가
  켜져 있으면 이전 세션의 프롬프트를 실은 대화형이 아닌 요청을 보냈다 — 인증 hook도 위임 이력도 거치지 않았다(계약 §16). `--` 앞에 그것이
  있고 프롬프트 플래그가 없으면 서브커맨드가 있어도 spawn 없이 거부한다 — 서브커맨드와 함께면 1.0.70은 그 서브커맨드만 돌렸지만
  다른 버전은 재지 않았다.
  프롬프트 플래그가 있으면 hook이 막고 이력이 적는 프롬프트 실행이라 그대로 두고, 도움말·버전도 그대로 둔다.
- **서브커맨드도 프롬프트도 없는 실행(`status: "blocked"`, v0.2.52 — `docs/09` §4 F):** 위치 인자가 하나도 없고(`--` 뒤에도
  없고) 프롬프트 플래그도 없으며 도움말·버전도 아닌 실행 — `-w <이름>`·`-c`·`-r <id>`·`--always-approve`·`--` 단독, 값 플래그만
  있는 실행 — 에서 grok은 보낼 것 없는 대화형 UI를 연다(이을 세션이 없는 `-c`는 바로 오류로 끝났다). 실측에서
  `-w <이름>`·`--always-approve`·`--` 단독은 모델 요청 없이 시간 제한까지 매달렸고 `-w`는 저장소에 grok worktree를 남겼다
  (계약 §16). 그래서 spawn 없이 거부한다. 인자는 위와 같은 `parseGrokArgs`로 읽으므로 값과 선택 값은 위치 인자가 아니고, 표에
  없는 플래그만 있는 실행도 거부된다 — 찍고 끝나는 새 플래그라면 표에 넣을 때까지 거부되고, 메시지는 터미널을 가리킨다. 맨 단어
  규칙과는 겹치지 않는다(그쪽은 위치 인자가 있어야 한다). 거부 목록과는 겹칠 수 있다 — 거부 목록은 `-w`·`-r`·`--fork`나 숨은 플래그의
  값을 위치 인자로 읽으므로(`["-w","dashboard"]`) 먼저 도는 거부 목록의 메시지를 받는다.
- **timeout(`status: "timeout"`):** `timeout_ms` 초과 시 프로세스를 종료하고 안내 반환.
  기본 60초 — 대개 짧은 조회성 명령이라 위임 도구들(600–1200초)보다 짧게 잡았다.
- 항상 `--no-auto-update`를 앞에 붙여 실행한다(절대 원칙 #3). grok stdout/stderr는
  끝부분만 잘라 반환한다(토큰 절약, 코딩 컨벤션 — raw 덤프 금지).

## 프롬프트 작성 원칙 (MCP 서버 → grok CLI)

- Claude가 넘기는 `prompt`는 위임 목적에 맞게 구체적이어야 한다. 애매한 "고쳐줘"
  류의 지시는 Grok Build도 Claude Code와 동일하게 요약만 반환하고 실제 변경을
  안 하는 경우가 있다 — "전체 파일을 다시 출력하라"는 식의 명시적 지시가 필요할 때가 있음.
- 프롬프트에 이미 CLAUDE.md/AGENTS.md 컨벤션이 있다는 걸 전제하고 중복 설명을
  넣지 않는다 (Grok Build가 자동으로 읽으므로 토큰 낭비).

## 에러 메시지 문구 가이드 (한국어, 과장 없이)

- 인증 실패 (구독 모드): "구독 로그인이 필요합니다. 터미널에서 `grok login`을
  실행한 뒤 다시 시도하세요."
- 인증 실패 (API 모드, 키 없음): "API 모드입니다. `XAI_API_KEY` 환경변수를 설정한
  뒤 다시 시도하세요."
- 인증 실패 (API 모드, 위임 중 감지): "API 인증에 실패했습니다. `XAI_API_KEY`가
  유효한지 확인하세요."
- 타임아웃(v0.2.64, `delegate.ts`의 `timeoutMessage`): "Grok Build 작업이 {N}초 예산(timeout_ms) 안에 끝나지 않아 래퍼가
  멈췄습니다 — 그때 grok은 아직 일하는 중이었습니다." 뒤에 grok이 한 일이 있는 곳(`partial`·`filesWritten`, 또는 읽지 못했다는 것)과
  다음 수 — 멈춘 예산이 그 도구의 기본값보다 짧았으면 기본값 이상으로 이어가기가 첫 수다. 위 "세션 기록에서 읽는 것".
- CLI 미설치/PATH 누락: `GROK_NOT_INSTALLED_MESSAGE` — POSIX는 `curl … install.sh`,
  Windows는 `irm https://x.ai/cli/install.ps1 | iex` (`auth.ts` `grokNotInstalledMessage`).
- cwd 오류: "cwd는 절대 경로여야 합니다." / "cwd 디렉토리가 존재하지 않거나
  디렉토리가 아닙니다." (`GROK_HOME`이 폴더에 따라 달라지면 없는 폴더는 그 전에 "로그인 필요"로 거절될 수 있다 —
  위 "실행 전 검증") / Windows에서 이름이 바뀌는 경로: "작업 폴더 경로의 성분 끝에 Windows가 떼어 내는 점·공백이
  있습니다: …"(grok이 열 폴더와 그 폴더가 있는지를 말한다 — 위 "실행 전 검증"; `grok_cli`도 같은 문장)
- grok 프로세스 시작 실패: "Grok Build 프로세스를 시작할 수 없습니다: {stderr}"
- HTTP 402(v0.2.57, `delegate.ts`의 `paymentRequiredMessage`). grok 줄의 말을 따옴표로 싣는다 — 보통 서버(xAI)의 말이고, JSON이
  아닌 본문이면 grok 자신의 말("Request failed (HTTP 402)")이다. 말은 2000단위(글자 하나나 `\x` 이스케이프 한 쌍)까지 싣고, 끝의
  점·공백은 뗀다:
  - 구독 모드, 그 말이 사용량 소진("usage balance exhausted")일 때: "구독의 Grok Build 사용량이 소진됐습니다(HTTP 402 — "…"). 사용량이
    돌아올 때까지 다시 시도해도 같습니다. env의 종량제 키(XAI_API_KEY·GROK_CODE_XAI_API_KEY)로 넘어가지 않았습니다 — 구독 모드는 그
    둘을 grok에 넘기지 않습니다."
  - 구독 모드의 다른 402: "요청을 받은 모델 API가 HTTP 402(Payment Required)로 거절했습니다 — "…". 구독의 사용량·결제 상태가 바뀔 때까지
    다시 시도해도 같을 가능성이 큽니다."이고, 끝 문장은 위와 같다.
  - api 모드: 같은 거절 문장 뒤에 "그대로 다시 시도해도 같을 가능성이 큽니다 — 이 요청이 쓴 자격증명(구독 세션이나 API 키)의
    사용량·결제 상태를 확인하세요."가 온다. 어느 자격증명을 썼는지 래퍼가 모르므로(계약 §10), 구독 사용량이 소진됐다고도 종량제가
    아니라고도 말하지 않는다.
  - 같은 응답에 `billingCaveat`가 있으면(delegate·plan·verify) 서버가 끝에 `PAYMENT_CAVEAT_NOTE`를 붙인다 — grok 설정이 어떤 모델에
    자체 키를 주거나 확인되지 않았다면, 그 모델로 돈 실행에는 앞 문장의 "구독" 판단이 맞지 않을 수 있고 그 402는 그 키의 계정에서
    왔을 수 있다. "env의 종량제 키"라는 말은 `buildGrokEnv`가 보장하는 것만 말한다: 설정의 모델 키는 grok이 구독 세션보다 먼저
    쓴다(계약 §10).
  - `auth_error`도 같다: 같은 응답에 `billingCaveat`가 있고 grok의 근거가 "*invalid or expired credentials*"였으면 서버가 끝에
    `AUTH_CAVEAT_NOTE`를 붙인다(A85 — 위 `billingCaveat` 절).
- HTTP 429(v0.2.63, `delegate.ts`의 `rateLimitedMessage`). 모델 API가 그 턴을 요청 한도·용량 초과로 거절했다. grok이 찍은 말을
  따옴표로 싣는다(2000자까지, 끝의 점·공백은 뗀다). 실패한 실행의 오류 봉투 문장과 stderr에서 다음 중 하나를 읽는다(계약 §22):
  xAI의 코드로 시작하는 줄 `resource-exhausted: …`(대소문자 무관), grok 자신의 말 `Request failed (HTTP 429)`(줄 머리), grok의 상태 줄
  `API error (status 429 …)`이나 `"http_status": 429`. 앞의 둘은 grok의 `Error: ` 뒤에도 읽는다. 402가 함께 있으면 402가 먼저다:
  - 그 말에 "at capacity"가 있으면: "요청을 받은 모델 API가 용량을 넘어 이 요청을 거절했습니다(rate limit — "…"). 곧바로 다시
    보내면 같은 답일 가능성이 크니, 몇 분 기다린 뒤에 다시 시도하세요." — "몇 분"은 xAI가 그 거절에 붙이는 말("try again in a few
    minutes" — grok의 로그; grok이 찍은 말에서는 잘렸다)을 따른다.
  - 아니면: "요청을 받은 API가 요청 한도·용량 초과(rate limit)로 이 요청을 거절했습니다 — "…". 곧바로 다시 보내면 같은 답일 가능성이
    크니, 기다린 뒤에 다시 시도하세요 — 따옴표 안의 말이 기다릴 시간을 말하면 그만큼 기다리세요." 래퍼는 얼마나 기다릴지 모르므로
    시간을 대지 않는다. 따옴표에 실을 말이 없거나 grok 자신의 고정된 말("Request failed (HTTP 429)" — 시간을 대지 않는다)이면
    "… 기다린 뒤에 다시 시도하세요."로 끝난다. "모델"이라고 하지 않는 것은 grok이 모델이 아닌 요청의 429에도 같은
    `Request failed (HTTP 429)`를 찍을 수 있고 `grok_cli`는 실패한 모든 실행을 읽기 때문이다.
  - 그 뒤에 구독 모드는 402와 같은 끝 문장(env의 종량제 키로 넘어가지 않았다)이 오고, api 모드는 "계속되면 이 요청이 쓴
    자격증명(구독 세션이나 API 키)의 요청 한도를 확인하세요."가 온다.
  - 같은 응답에 `billingCaveat`가 있으면(delegate·plan·verify) 서버가 끝에 `RATE_LIMIT_CAVEAT_NOTE`를 붙인다 — 그 모델로 돈
    실행이면 이 거절이 구독 세션이 아니라 그 키로 보낸 요청에 대한 것이었을 수 있다.
  - grok 1.0.116은 429를 찍을 때 상태 코드를 싣지 않는다(계약 §22). 그래서 서버의 말만 있는 본문(예: `{"error":"Too many requests"}`
    → "Too many requests")은 알아보지 않고 grok의 원문이 그대로 나간다.
