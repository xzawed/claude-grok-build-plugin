# 09. 범위 · 잔여 · “다음 할 일”이 반복되는 이유

이 문서는 **이 저장소(claude-grok-build-plugin) 안에서 무엇이 끝났는지**,  
**왜 체크리스트에 항목이 계속 남아 보이는지**,  
**에이전트가 다음에 무엇을 하면 안 되는지**의 SSOT다.

진행 Phase 체크: `docs/06-roadmap.md`  
제품 왜: `docs/00-product-vision.md`  
세션 즉시 컨텍스트: 루트 `CLAUDE.md`

---

## 1. 한 줄 결론

**이 플러그인 레포의 의도된 제품 범위(다리 + 협업 표면 + first-mile + 소비자 계약/키트)는 완료다 (최신 릴리스 `v0.2.73`).**  
남아 있는 문구는 “미구현 기능 백로그”가 아니라 **다른 레포 / 사람 손 / 의도적 보류**다.

> ⚠️ **범위가 끝난 것과 고장난 데가 없는 것은 다르다.** 2026-09-05 기능 감사(배포 번들 53개
> 항목 실행 + 독립 재실행)가 **열린 결함 20건**을 찾았다. 그 목록은
> **`docs/10-service-audit-queue.md`** 가 SSOT다 — 이 문서의 “polish 금지”는 그 큐에 적용되지
> 않는다. 큐에 있는 것은 발명된 일이 아니라 실측된 고장이다.

**Ship 상태 (핸드오프):** 배포 버전의 SSOT는 `mcp-server/package.json`이고, GitHub Releases
Latest는 그 버전의 태그여야 한다 — 확인은 `gh release list`. 이 줄에 버전을 박아두지 않는 이유는
그렇게 했을 때 두 번 연속으로 낡았기 때문이다 (릴리스를 끊기 전에 이미 끊은 것처럼 적혀 있었다).
이용자: marketplace 갱신 후 `claude plugin list` → enabled, `/grok:status`의 `serverVersion`이
`package.json` 버전과 같은지 확인.

> 의존성 보안 패치는 **범위 재개가 아니다** — 제품 표면은 그대로다. 배포물 위생은 상시 유지보수이고,
> 여기서 "다음 할 일"이 생기지 않는다.

에이전트가 “다음 작업”을 물을 때마다 새 polish PR을 만드는 것은 **잔여가 끝나지 않아서가 아니라**,  
로드맵에 **이 레포 밖 항목**이 열려 있고, 세션이 그걸 다시 “할 일”로 해석하기 때문이다.

---

## 2. 왜 잔여가 반복적으로 남아 보이나

| 원인 | 설명 |
|---|---|
| **범위 경계 혼동** | “오케스트레이터 실배선”은 **소비자 레포** 작업이다. 이 플러그인은 MCP 계약·헬퍼·예제만 제공한다. 체크박스를 이 레포에서 영원히 못 닫는다. |
| **자동화 불가** | Claude Code **GUI** 설치·클릭 풀 e2e는 CI/헤드리스로 대체 불가. 프로세스 하네스 e2e(`hook-e2e`)까지가 이 레포 한계다. |
| **의도적 보류** | ACP 연동은 재검토 트리거 전까지 **보류** (Claude Code가 ACP 클라이언트가 아님). 미완 ≠ 다음에 구현. |
| **완료 정의 없음** | “다음 할 일” 문구만 있고 **done 조건**이 없으면, 에이전트는 매 세션 polish를 발명한다 (status, resume, review…). |
| **핸드오프 문구 관성** | `CLAUDE.md`에 같은 잔여 세 줄을 두면, 머지를 아무리 해도 **다음 세션도 같은 세 줄을 본다**. |

### 잔여 ≠ 기술 부채 전부

- **이 레포 기술 부채(닫을 수 있음):** 테스트·dist 동기·문서 불일치 → CI로 이미 상당 부분 게이트.
- **제품 백로그(새 기능):** 원할 때만 연다. 기본 상태는 “열지 않음”.
- **외부/수동/보류:** 체크리스트에 두되 **이 레포 PR로 닫지 않는다**.

---

## 3. 이 레포에서 완료된 것 (요약)

| 영역 | 상태 |
|---|---|
| Phase 1–3 안전 다리 (auth 투트랙, delegate/plan/verify, worktree, usage, hook) | ✅ |
| Phase 3.5 협업 표면 (routing skill, presets, session/resume, worktree lifecycle) | ✅ |
| Phase 4 라우팅 엔진 + nextAction + consumer kit + `/grok:review` | ✅ (실배선은 소비자) |
| Phase 5 first-mile (docs/08, tour, skills, agent) | ✅ |
| 신뢰 게이트 (CI Node 22, hook e2e, tool-surface, billingMismatch, version SSOT) | ✅ |
| 오너 목표 E: config.toml 모델별 키 경고 (`billingCaveat`, 막지 않음) | ✅ v0.2.33 (`docs/specs/2026-09-24-config-model-keys-billing-caveat.md`) |
| A35: 상대 경로 `GROK_HOME`을 grok처럼 grok의 작업 폴더 기준으로 (오너 선택 "grok과 같게 풀기") | ✅ v0.2.34 (계약 §8, `docs/releases/v0.2.34.md`) |
| A36: Windows에서 grok이 **여는** 이름으로 세션을 찾는다(점·공백 정규화), 끝 공백은 원인을 말한다 | ✅ v0.2.35 (계약 §8, `docs/releases/v0.2.35.md`) |
| A37~A48: 2026-09-25 전체 감사(SonarQube·Grok)가 찾은 12건 — 가림·prune·긴 프롬프트·타임아웃·정규식 등 | ✅ v0.2.36 (`docs/releases/v0.2.36.md`) |
| 같은 감사의 문서 항목 8건(아래 §4 E) + A49(커밋하고 실패한 실행·옮겨 간 resume가 커밋을 말하지 않았다) | ✅ v0.2.37 (`docs/releases/v0.2.37.md`) |
| A50: plan이 셸·편집·쓰기·MCP 거부 규칙을 넘긴다 — 사용자 허용 규칙이 승인한 쓰기·커밋·push·MCP 호출을 plan이 돌리던 것 | ✅ v0.2.39 (계약 §6, `docs/releases/v0.2.39.md`) |
| A51: `billingCaveat`이 `[model_providers.<id>]`에서 물려받은 키도 알린다 — 그 키로 요청이 나가는데 `billing: "subscription"`만 말하던 것 | ✅ v0.2.40 (계약 §10 "`[model_providers]` 상속", `docs/releases/v0.2.40.md`) |
| A52: `grok_cli`가 grok이 프롬프트로 읽을 맨 단어를 플래그 뒤에서도 spawn 없이 거부한다 — `-w`·`-r`·`-c`·`--always-approve`·`--` 뒤의 맨 단어가 인증 확인도 이력도 없는 대화형 턴이 되던 것 · A62: 숨은 `--print`(`-p`의 별칭) 프롬프트 실행도 hook이 막고 이력이 적는다 · A57: `/grok:cli`·`/grok:memory` 안내가 프롬프트 없이 지우는 서브커맨드와 `memory_v2`의 삭제 범위를 말한다 | ✅ v0.2.42 (계약 §9·§15·§16, `docs/releases/v0.2.42.md`) |
| A64: `/grok:memory` 안내가 범위를 확인받을 때(사용자가 동의하기 전에) grok 버전·설정과 상관없이 범위마다 폴더 전체가 지워질 수 있다고 말한다 — grok 1.0.50이 `memory-v2/` 범위 폴더를 통째로 지우는데 global `MEMORY.md` 한 파일이라고 말하던 것 · A65: `/grok:cli` 안내와 `grok_cli` 도구 설명이 `-f`/`--force`도, grok의 출력이 권하더라도 지우는 범위를 넓히는 플래그도 사용자 확인 없이 붙이지 않는다고 말한다 | ✅ v0.2.43 (계약 §9·§15, `docs/releases/v0.2.43.md`) |
| A59: grok이 모델 요청에서 일부(프롬프트의 가운데나 @로 붙인 파일의 뒷부분)를 뺀 실행이 그 사실을 `message`로 말한다(이 실행의 파일을 가려내지 못하면 그랬을 수 있다고) — 이 턴의 grok 기록이 "파일을 넘기지 못했다"고 적었으면 빠진 부분이 모델에 닿지 않았다는 것까지(Windows에서 그 파일 경로가 260자 이상이면 그렇게 됐다); 오너 판단으로 경고만이고 status는 그대로 · A67: `hooks.json` 설명이 인증 확인을 면제받는 `grok_cli` 호출을 "read-only queries"라 부르지 않는다 | ✅ v0.2.44 (계약 §1 ③, `docs/releases/v0.2.44.md`) |
| A56: grok이 받지 않는 `auth.json`(`{}`·0바이트·잘린 파일·레거시 키)에 "준비됨"이라 하던 것을 "세션 파일 있음 — 검증 안 함"으로 — `ok`·게이트는 그대로, 파일 내용 읽기·이력 규칙은 오너 판단(§4.F) | ✅ v0.2.45 (`docs/releases/v0.2.45.md`) |
| A69: 인코딩 255바이트 초과 cwd 세션을 resume하면 래퍼가 grok의 slug-해시 폴더 이름을 cwd로 말하고 "그 디렉터리에서 작업했다"고 거짓 안내하던 것을 — 폴더의 `.cwd`를 읽어 실제 cwd를 말하고, 못 읽으면 무주장(slug 금지), git 귀속·continue 위치도 같은 함수라 함께 | ✅ v0.2.46 (계약 §12, `docs/releases/v0.2.46.md`) |
| 의존성 보안 경보 9건: `grok_cli`의 `args`에 길이 상한이 없어, 문자열이 아닌 원소를 수백만 개 담은 호출 하나가 서버 메모리를 1GB 가까이 올리거나 수 분간 응답을 막던 것(zod GHSA-mrhx-c7xc-m3w5)을 — zod 4.6.7과 상한 256으로 · 같은 릴리스가 fast-uri·body-parser·ip-address·@vitest/mocker 경보도 닫았다 | ✅ v0.2.47 (`docs/releases/v0.2.47.md`) |
| A68: 서버가 세션을 거절하면 grok이 헤드리스로도 브라우저 로그인을 열고 말없이 기다려, 위임이 `timeout_ms`를 다 쓰고 `timeout`(그리고 없는 세션의 resume 권유)으로 끝나던 것을 — grok 로그의 그 한 줄을 보는 순간 멈춰 `auth_error`로. 버릴 홈 프로브는 로그인이 시작되면 grok의 트리째(win32에서 브라우저까지) 멈추고, `workerMarker`는 API 루프백으로 다시 본다(1.0.62의 STOP의 원인 — 계약 §7 E) | ✅ v0.2.48 (`docs/releases/v0.2.48.md`) |
| A79: grok이 도움말의 `cursor-worker`를 `worker`로 바꾼 뒤(1.0.67·1.0.70 — 옛 이름은 숨은 별칭으로 남았다) 거부 목록이 옛 이름만 쥐어, `grok_cli`가 `-p` 실행과 표에 없던 새 플래그 `--add-dir` 뒤에서 `worker start`(이 PC를 Cursor private worker로 등록하는 leader)를 띄우던 것을 — 두 이름 모두, 그리고 같은 부류의 숨은 `workspace`도 거부. probe가 숨은 서브커맨드를 `completions bash`로 조사해 스냅샷·테스트가 보게 했고(전엔 `--help`만 봐 둘을 놓쳤다), 1.0.70 표면을 다시 재 새 플래그 열 개를 표에 넣었다 | ✅ v0.2.49 (계약 머리 "1.0.70 표면"·§16, `docs/releases/v0.2.49.md`) |
| A77: grok 1.0.70이 `--cwd`를 canonicalize해 작업 폴더 마지막 성분 끝의 점·공백을 구분자 유무와 무관하게 다듬는데(≤1.0.44는 구분자 끝이면 안 다듬었다), 플러그인의 홈 예측이 그 1.0.44 예외를 쥐고 있어 `grok_build_status`·`grok_auth_check`의 `ready`와 hook이 grok이 쓰지 않는 홈(`X\w..\h` vs grok의 `X\w\h`)을 가리키던 것을 — `win32FolderAsEntered`가 항상 다듬게. 프로브(`grokFound`)도 raw 철자로 chdir 못 하던 것을 진입 가능한 cwd에서 띄우게 고쳤다(`probe:home` 68→0) | ✅ v0.2.50 (계약 §8, `docs/releases/v0.2.50.md`) |
| A53·A54·A55: grok이 시작도 못 한 실행(깨진 `config.toml`·갱신 실패·시작 전 캡·샌드박스 거부)이 미리 정한 세션 id를 `/grok:resume`으로 권하고, 시작 전에 거부된 resume이 "그 폴더에서 작업했다"고 하며, 샌드박스 안내가 원인·출처를 짚지 못하던 것을 — id는 grok이 세션 폴더를 만들었을 때만, 시작 전 거부에는 그 안내 없이, 거부 메시지는 사유·출처(요청·`GROK_SANDBOX`·이어간 세션·config.toml)와 통하는 해결책으로. 1.0.70으로 다시 잰 뒤 고쳤다(win32·Linux 컨테이너, 쿼터 0) | ✅ v0.2.51 (계약 §11–§13, `docs/releases/v0.2.51.md`) |
| §4 F "프롬프트 없는 대화형 실행" · A63: `grok_cli`가 서브커맨드도 프롬프트도 없는 실행(`-w <이름>`·`-c`·`-r <id>`·`--always-approve`·`--` 단독)을 spawn했다 — grok이 대화형 UI를 열어 보낼 것 없이 시간 제한까지 매달렸고(이을 세션이 없는 `-c`는 바로 오류) `-w`는 저장소에 worktree를 남겼다. 숨은 `--memory-flush`는 1.0.44에서 이전 세션의 프롬프트를 실은 대화형이 아닌 요청을 인증 확인도 이력도 없이 보냈다(A63). 이제 둘 다 spawn 없이 거부한다 — `--memory-flush`는 프롬프트 플래그가 없으면 서브커맨드가 있어도(도움말·버전은 그대로). 1.0.70으로 다시 잰 뒤 고쳤다(쿼터 0) | ✅ v0.2.52 (계약 §16, `docs/releases/v0.2.52.md`) |
| A60: plan의 네 거부 규칙이 grok 1.0.13·1.0.30에서는 예약·백그라운드 도구를 막지 않아, plan이 반복 예약 작업을 만들고 백그라운드 workflow를 시작하고도 `completed`·`planWroteFiles: false`로 아무것도 말하지 않던 것(그 세션을 이은 승인 실행은 예약 작업을 돌려 파일을 썼다)을 — 모든 plan이 거부 규칙 바로 뒤에 `--disallowed-tools scheduler_create,scheduler_delete,scheduler_list,workflow`를 넘겨 네 도구를 모델에 내놓지 않게 했다. 1.0.70은 거부 규칙이 이미 막았다 — 옛 grok과 앞으로의 grok을 위한 이중 방어다. 버릴 폴더에 받은 1.0.13·1.0.30과 설치된 1.0.70으로 고치기 전과 뒤를 쟀다(쿼터 0) | ✅ v0.2.53 (계약 §6, `docs/releases/v0.2.53.md`) |
| §4 F "끝에 점·공백이 붙은 Windows 작업 폴더": Node의 폴더 확인은 이름 그대로 찾고 grok은 Windows 정규화로 다른 폴더를 열어 — `w`만 있으면 `w.`·`w `는 "폴더 없음"으로 거절됐고(grok이라면 `w`에서 일했다), `\\?\`로 만든 `w.`가 `w` 옆에 있으면 확인은 `w.`에서 통과하고 grok은 `w`에서 일했고, `w.`만 있으면 확인은 통과하고 "spawn grok ENOENT"가 grok 설치를 탓했던 것을 — Windows가 이름을 바꾸는 경로는 존재 확인보다 먼저 거부하고 grok이 열 폴더와 그 폴더가 있는지를 말하게 했다(위임·plan·검증과 `grok_cli`). `\\?\`로 가리킨 이름 그대로의 그런 폴더도 거부한다 — `\\?\`로도 작업 폴더가 되지 못했다(머지 전 검토가 찾았다). 1.0.70의 `inspect`로 grok이 쓰는 폴더를 재서 확인했다(쿼터 0) | ✅ v0.2.54 (계약 §8, `docs/releases/v0.2.54.md`) |
| A80·A81·A82·A83: grok 1.0.92가 프롬프트 플래그의 값과 단어를 이어 보내고 `-p`의 값을 선택으로 바꾸고(`-`로 시작하는 떨어진 토큰은 값이 아니다) 프롬프트 단어 뒤의 서브커맨드 이름까지 프롬프트로 읽고 숨은 플래그를 여럿 더하자, `grok_cli`의 위임 이력이 보낸 질의와 달랐고(A80), 도움말·버전만 찍고 끝난 실행을 완료된 위임으로 남겼고(A81), 헤드리스로 도는 `Say -p`·`Say --single`을 맨 단어로 거부했고(A82), 모르는 숨은 플래그 뒤의 `Say sessions`가 인증 확인도 기록도 없이 대화형 턴으로 돌았다(A83) — 기록이 grok이 보낸 질의를 남기고(표에 없는 플래그를 지난 단어는 `--` 뒤만), 출력만 하고 끝나는 실행은 기록하지 않고, 끝에 선 프롬프트 플래그의 실행은 돌리며 인증 훅이 막고, 숨은 플래그를 다시 분류하고(목록은 계약 §16) 표에 없는 플래그가 첫 단어 앞에 있으면 거부한다. `--system-prompt-file`을 값 플래그로 읽는다(쿼터 0으로 잼) | ✅ v0.2.55 (계약 §16, `docs/releases/v0.2.55.md`) |
| MCP 2.0(SDK v2) 이중 프로토콜: stdio 하나가 2025 계열과 2026-07-28을 받고(`serveStdio`), Node.js 20 하한을 처음 밝히고(Node 18에서는 한 줄 안내 뒤 exit 1), 배포 검사 도구가 SDK 없이 두 계열을 말하고 채점하며(`rpc-era.mjs`), 번들 옆에 제3자 라이선스 고지를 둔다 — 실측 매트릭스 13행 | ✅ v0.2.56 (`docs/04` "두 프로토콜 계열", `docs/releases/v0.2.56.md`) |
| 읽기 보강(2차 순서 5번): `grok_build_usage`의 `session_id`(세션 하나의 토큰·`modelCalls`·모델), `grok_build_worktree`의 `grok_du`·`grok_gc_preview`(grok 자신의 홈과 gc 미리보기), 새 도구 `grok_build_sessions`(세션 목록·검색, 읽기 전용) — 모델 호출 0(1.0.92 실측) | ✅ v0.2.58 (`docs/specs/2026-11-29-read-tools-design.md`, `docs/releases/v0.2.58.md`) |
| 위임의 시간 예산(오너 목표 2026-12-21, §4 J): 도구별 기본 `timeout_ms` — delegate 600초·verify 900초·plan 1200초(전에는 셋 다 180초), 설명이 잰 p50·p95를 싣고, timeout 문장은 멈춘 예산이 그 도구의 기본값보다 짧을 때만 기본값 이상으로 이어가기를 첫 수로 말한다 | ✅ v0.2.65 (`docs/specs/2026-12-22-delegation-time-budget.md`, `docs/releases/v0.2.65.md`) |
| Grok의 미디어 도구(오너 승인 설계 2026-12-21 §6.5·6.6, §4 J): 모든 실행이 미디어 도구 넷을 빼고(plan은 A60의 넷과 한 인자로), `allow_media`가 delegate·verify에서 이미지 둘만 열며, 결과가 `mediaFiles`와 사용량·확인·실존 인물 문장을 싣는다. `npm run probe:media`가 설치된 grok으로 다시 잰다 | ✅ v0.2.66 (`docs/releases/v0.2.66.md`, 계약 §24) |
| A89·A90(2026-12-22 README 감사, 오너가 Claude·Grok 합의안을 승인): `/grok:route`가 "(no execution)"이라면서 사람의 승인이 필요한 작업이면 plan(실제 grok 실행)을 묻지 않고 먼저 돌리던 것을 — plan을 알리고 묻고 멈추게 하고(라우팅 스킬은 이미 Grok을 청하거나 동의한 턴만 묻지 않고 plan을 돌린다), 인증 사전 확인이 거절한 delegate·plan·verify 응답이 문장 하나뿐이라 `mode`·`billing`이 없던 것(절대 원칙 1)을 `{ status: "blocked", reason, mode, billing, message }`로 | ✅ v0.2.67 (`docs/releases/v0.2.67.md`) |
| A91–A97(2026-12-23 전체 코드 감사, 오너 승인): 실패한 실행에서 먼저 멈추는 안내, worktree의 비ASCII 파일 이름, verify 자기점검의 거짓 경고, 스위치 뒤 `inspect`의 머리, 커밋 없는 저장소의 `diff`, `/grok:update`·`/grok:plan`의 문장 | ✅ v0.2.68 (`docs/releases/v0.2.68.md`) |
| A100–A105(2026-12-23 서비스 감사, 오너 승인): worktree `apply`의 패치가 사용자의 diff 설정과 무관하고, 실패하면 대상을 되돌리고, 서브모듈·중첩 저장소의 작업은 이름을 대고 거절하며, `prune`은 저장소를 찾을 수 없는 worktree를 지우지 않는다 | ✅ v0.2.69 (`docs/releases/v0.2.69.md`) |
| A106·A107·A115(2026-12-23 서비스 감사, 오너 승인): 호출 취소·stdin 닫기·서버 신호에 grok을 멈춘다, 실행되지 않은 위임은 이력에 남기지 않는다 | ✅ v0.2.70 (`docs/releases/v0.2.70.md`) |
| A108–A111·A117(같은 감사, 오너 승인): 함께 돈 실행의 변경을 단정하지 않는다, 하위 폴더의 `worktree: true`는 그 하위 폴더에서, `GROK_AUTH_PATH`를 따르는 인증 확인, 읽지 못한 이력의 까닭, 이력의 잘린 줄 | ✅ v0.2.71 (`docs/releases/v0.2.71.md`) |
| A112–A114·A116·A118–A121(같은 감사, 오너 승인): `grok_cli`의 거부가 놓치던 인자 순서와 숨은 `memory serve`, 이력의 가림 빈틈, 긴 답의 상한, worktree의 인덱스와 분리된 HEAD의 커밋, 숨은 플래그 열, 유지보수 도구의 대기, CI 액션의 고정 | ✅ v0.2.72 (`docs/releases/v0.2.72.md`) |
| A122(2026-12-23 README 점검, 오너 승인): 세션 파일의 자리를 정하는 `GROK_AUTH_PATH`·`GROK_HOME`이 있으면 로그인 안내가 그 변수와, 같은 값으로 설정한 터미널에서 로그인해야 한다는 것을 말한다. README 두 판을 v0.2.68–v0.2.72의 동작에 맞췄다 | ✅ v0.2.73 (`docs/releases/v0.2.73.md`) |
| 신뢰 게이트 v0.2.17 (툴 핸들러 in-memory e2e, 배포 프론트매터, 태그·릴리스 검사, marketplace.json) | ✅ |
| 플랫폼 실측 (Win32 핵심 경로, sandbox/unauth 문서화) | ✅ (GUI 클릭 e2e 제외) |

현재 버전 원천: `mcp-server/package.json` · `.claude-plugin/plugin.json` (일치 테스트 있음).

---

## 4. 남아 있는 항목 — 분류 (닫는 방법)

### A. 이 레포 밖 (소비자 / 다른 제품)

| 항목 | 닫는 방법 |
|---|---|
| 외부 Task Manager가 MCP를 **실제로** 호출·배포 | **오케스트레이터 저장소**에서 `docs/07` + `examples/orchestrator-consumer.md`를 구현·연동 PR |
| 특정 제품 monorepo에 플러그인 번들 정책 | 그 제품의 설치/릴리즈 파이프라인 |

→ 이 레포 체크박스: **“계약·키트 제공 완료”**. “실배선 완료”는 **소비자 레포 이슈**로 옮긴다.

### B. 수동 운영 (사람 + Claude Code UI)

| 항목 | 닫는 방법 |
|---|---|
| 마켓플레이스 설치 → `/grok:setup` → 샘플 위임 클릭 경로 | 아래 **수동 수락 체크리스트**를 릴리즈 때 1회 실행·기록 |
| 실제 SuperGrok 구독 환경 billing 확인 | 사람 계정으로 `/grok:status` + 1회 delegate |

→ “CI 녹색” ≠ “UI 클릭 검증”. 후자는 **릴리즈 의식**이지 무한 개발 백로그가 아니다.

### C. 의도적 보류 (재검토 트리거 전 구현 금지)

| 항목 | 재검토 트리거 |
|---|---|
| ACP 직접 연동 | Claude Code가 ACP **클라이언트**가 되거나, 오케스트레이터가 MCP 불가·ACP 전용, 또는 실시간 액션 승인이 필수 요건 |

상세: `docs/06-roadmap.md` Phase 4 Slice B ACP 절.

### D. 명시적 스코프 제외 (하지 않음)

자동 커밋/PR, 호출별 `authMode` 오버라이드 — `docs/06` · `docs/00`.

### E. 2026-09-25 전체 감사의 문서 항목 — v0.2.37에서 처리

감사는 코드 결함(A37~A48, v0.2.36)과 함께 **작업 문서**의 문제도 보고했다. v0.2.36 동안은 오너 결정을 기다렸고, 2026-09-28
오너의 "잔여 및 후속작업을 Grok과 함께 수행" 지시로 v0.2.37에서 모두 처리했다(무엇을 어떻게는 `docs/releases/v0.2.37.md`).
이 항목들을 고치다 코드 결함 하나(A49)를 더 찾았다.

| 항목 | 어디 | 결과 |
|---|---|---|
| 배포 프롬프트가 `resumedCwd`를, `/grok:plan` 밖에서는 `committed`를 보지 않는다 | `commands/`·`skills/`·`agents/` | ✅ |
| `inspect`가 "마지막 4,000자"라고 말하지만 코드는 앞부분을 남긴다 | `commands/inspect.md` | ✅ |
| worktree 안내에 `force` 게이트가 없다 | `commands/worktree.md` | ✅ |
| 서브에이전트에게 "승인을 기다리라"고 하고 `tools` 제한이 없다 | `agents/grok-worker.md` | ✅ (grok 도구를 이름으로 적은 허용 목록 — 서버 단위 패턴은 아무것도 풀지 못했고 거부 목록은 셸을 남겼다, 실측) |
| 영구적인 `billingMismatch`에 "멈춰라" | `skills/grok-routing`·`agents/grok-worker.md` | ✅ |
| `CLAUDE.md` 길이(목표 200줄)와 8a 절의 `git show origin/main:<path>`가 Git Bash에서 `.`로 시작하는 경로면 실패 | `CLAUDE.md` | ✅ (상세는 `docs/11`로 이관, 200줄 상한은 테스트가 본다) |
| "실행하지 말 것" 계획 문서가 실행 스킬을 필수로 단다 | `docs/plans/` | ✅ |
| `max_turns`·worktree `force` 필드가 명세에 없다 | `docs/04` | ✅ |

### F. 2026-09-30 grok 1.0.44 재측정이 남긴 오너 판단

결함 큐(`docs/10` A)에 넣지 않은 것들이다 — 결함이 아니거나, 고치려면 이미 정한 것을 뒤집어야 한다. 여섯 행 모두 정했다(2026-11-04·05). grok 쪽 사실의 원천은
계약 `docs/specs/grok-cli-contract.md`의 해당 절이다 — 첫 행의 새 사실들은 래퍼 쪽이라 그 행이 원천이다(grok 쪽 규칙 R1·R2와 2026-11-04의 측정은 계약 §8).

| 항목 | 잰 것 | 정할 것 |
|---|---|---|
| 끝에 점·공백이 붙은 Windows 작업 폴더 | v0.2.35가 "하지 않는 것"으로 둔 거절이다(`docs/releases/v0.2.35.md`). 새로 잰 것: 거절 메시지가 경로도 끝 문자도 말하지 않아 없는 폴더와 같은 문장이다. `\\?\` 도구로 만든 `w.` 폴더가 `w` 옆에 있으면 확인은 grok이 쓰지 않는 폴더에서 통과한다(드물다). `grok_cli`도 같은 확인을 쓴다. 2026-11-04 1.0.70으로 다시 잼: `w.`만 있으면 확인은 통과하고 spawn이 "spawn grok ENOENT"로 끝나 grok 설치를 탓했다, 뒤에 성분이 더 오는 `m.`도 같은 규칙(R1)이다(계약 §8) | **정했다**(2026-11-04 — 권장안): Windows가 이름을 바꾸는 경로는 존재 확인보다 먼저 거부하고, 메시지가 grok이 열 폴더와 그 폴더가 있는지를 말한다. 폴더를 대신 풀어 보내지는 않는다(호출자가 말하지 않은 곳에서 일하게 된다). `\\?\`·`//?/` 경로는 접두사를 뗀 같은 경로로 판단하고(`\\?\`로 친 경로는 이름 그대로의 폴더가 있을 때만) `\\.\` 경로는 그대로 둔다 — v0.2.54(`delegate.ts`의 `win32RenamedCwdMessage`, `docs/releases/v0.2.54.md`) |
| 절대 원칙 #1의 괄호와 커밋 문구 | "`--always-approve`가 없으면 아무 파일도 바꾸지 않는다"는 허용 규칙과 `[ui] permission_mode`가 없을 때만 참이다(계약 §6; 그 괄호의 `Cancelled`는 0.2.x 값이고 1.0.x는 `cancelled`다). "grok은 … 자동 커밋은 하지 않는다"도 grok이 실행 중 커밋할 수 있으니(A49, `committed`) 주어가 플러그인이어야 맞다 — README 두 판·SECURITY.md·`commands/tour.md`는 그렇게 고쳤다 | **정했다**(2026-11-05 — 오너가 2026-11-04에 남은 판단을 권장안대로 맡겼다): 정책은 그대로 두고 사실만 바로잡는다. `CLAUDE.md` 원칙 #1과 `docs/11`의 사본은 이제 사용자 허용 규칙·grok의 `[ui] permission_mode`가 승인하지 않은 호출이 `stopReason: cancelled`로 취소된다고 말한다. 그 둘과 계약 §5는 자동 커밋을 하지 않는 주어를 플러그인으로 두고(grok에는 커밋하지 말라고 이르고, 잰 폴더의 HEAD가 움직이면 `committed`로 알린다), 격리를 grok의 `--worktree`(위임 도구는 넘기지 않는다)가 아니라 래퍼의 `worktree: true`로 적는다 |
| `auth.json` 내용을 읽을지 | grok은 `{}`·0바이트·잘린 파일을 "not authenticated"로 본다(계약 §7 D). 래퍼는 `docs/02` 정책 3·5대로 파일이 있는지만 보고, v0.2.45부터 "세션 파일 있음 — 검증 안 함"이라 말한다(A56, `docs/releases/v0.2.45.md`) | **정했다**(2026-11-05 — 권장안, 같은 위임): 읽지 않는다 — `docs/02` 정책 3·5(존재만 보고, 만료·무효는 사후에 grok의 응답으로 안다)를 유지한다. grok이 받지 않는 파일 모양(`{}`·0바이트·잘린 파일 — 계약 §7 D)을 래퍼가 따로 판정하면 grok이 받는 모양이 바뀔 때 낡는다. 이력으로 not ready를 정하는 규칙은 모델 키만 거부된 경우(B7)에 멀쩡한 세션을 막을 수 있다. B7을 재서 다른 사실이 나오면 다시 연다 |
| `billingCaveat`이 보지 않는 경로 | 세션이 있으면 `managed_config.toml`·`requirements.toml`의 모델 키와 `extra_headers`·`env_http_headers`·`GROK_CONFIG` 오버레이의 `Authorization`이 제목 생성 요청에 실렸다. 세션이 없으면 `managed_config.toml`의 키는 주 턴에도 실렸다(계약 §10) | **정했다**(2026-11-05 — 권장안, 같은 위임): 제외를 유지한다 — 조직 배포 계층(`managed_config.toml`·`requirements.toml`)과 `extra_headers`·`env_http_headers`·`GROK_CONFIG` 오버레이의 `Authorization`은 보지 않는다. 세션이 있으면 이것들은 제목 생성 요청에만 실렸고, 주 턴에 실린 것은 세션이 없을 때의 `managed_config.toml` 키 하나다(1.0.44). 모델 표(`[model."<id>"]`)의 `extra_headers`는 1.0.70에서 모양 넷을 갈라 쟀다(2026-11-05, 쿼터 0, 모양마다 두 번 같았다 — 계약 §10). 그 `Authorization`이 주 턴에 실린 것은 모델에 자체 `api_key`도 있을 때뿐이었고, caveat가 그 모델을 `api_key`로 알렸다. `api_key` 없이 `base_url`과 헤더를 둔 모델, `base_url`만 둔 모델, 헤더만 둔 모델은 주 턴에 세션 JWT를 실었다(앞의 둘은 그 `base_url`로 — 그 세션 토큰이 가는 곳은 §4 J). 조직 배포 계층·`[models]`의 `extra_headers`·`env_http_headers`·오버레이는 1.0.70에서 다시 재지 않았다. 실세션의 제목 요청이 어느 모델로 나가는지(`docs/10` B10)를 잰 뒤에, 또는 caveat가 알리지 않는 모델의 주 턴에 세션이 아닌 자격증명이 실리는 모양이 재지면 다시 본다 |
| `grok_cli`가 넘기는 `--debug-file` | grok 1.0.41·1.0.44는 그 로그에 자격증명을 평문으로 남겼다 — 무엇이 남는지는 상태에 따라 달랐다. 1.0.70은 잰 세 상태(만료 전 세션, 모델 자체 키와 `extra_headers`의 `Authorization`, api 모드의 env 키)에서 모두 평문이 없고 `[REDACTED]`가 있었다(2026-11-04) — 상태별로는 계약 §10·`SECURITY.md` | **정했다**(2026-11-04 — 오너가 남은 판단을 권장안대로 맡겼다): 프롬프트나 서브커맨드와 함께면 거부하지 않고 문서로 둔다(그것만 있는 실행은 아래 행의 거부에 걸린다). 잰 1.0.70의 상태는 모두 가렸고, 거부하면 사용자가 청한 디버그 수단만 잃는다. v0.2.52부터 `commands/cli.md`가 사용자가 청하지 않으면 붙이지 말고 로그를 저장소 밖에 두라고 말한다. 재지 않은 상태(만료된 세션)나 새 grok에서 평문이 다시 재지면 다시 연다 |
| 프롬프트 없는 대화형 `grok_cli` 실행(A52 수정이 남긴 것) | A52의 수정은 프롬프트가 될 맨 단어만 막는다. `-w <이름>`·`--always-approve` 단독은 모델 요청 없이 캡까지 매달렸고 `-w`는 grok worktree를 남겼다 — 1.0.70에서도 같았고 `--` 단독도 그랬다(2026-11-04). grok 쪽 사실은 계약 §16 "프롬프트 없는 대화형 실행" | **정했다**(2026-11-04 — 권장안): 서브커맨드도 프롬프트 플래그도 없고 도움말·버전도 아닌 실행은 spawn 없이 거부한다 — v0.2.52(`grok-cli.ts`의 `promptlessRun`, `docs/releases/v0.2.52.md`). `docs/10` A63(`--memory-flush`)은 같은 릴리스의 따로 둔 거부로 닫혔다 — 프롬프트 플래그가 없으면 서브커맨드가 있어도(`memoryFlushRun`) |

### G. 오너가 연 새 기능 후보

`.claude/skills/repo-scope`의 E(새 기능)다. 오너가 목표를 말하고 할 일로 남기라고 했다. 착수는 그 문서의 "오너 판단"이 정해지고
완료 기준을 쓴 뒤다. 무엇을 왜 하는지는 할 일 문서가 원천이다 — 여기 옮겨 적지 않는다.

| 후보 | 할 일 문서 | 상태 |
|---|---|---|
| Claude Code mods — 서버 JSON을 보여 주는 표시 층(과금 상태줄, 완료 토스트 등), 별도 opt-in 플러그인 | `docs/plans/2026-10-11-claude-mods-backlog.md` | 보류 — 2026-11-04 권장안(오너가 맡겼다): API가 early access를 벗어나거나 오너가 P0 범위와 배포 위치를 정할 때 다시 본다(`docs/plans/2026-11-04-residual-plan.md`) |
| Grok CLI 기능 보강 — usage 읽기·웹 검색 끄기·verify 출력 스키마 등(Grok이 이끈 검토 세 라운드), `probe:contract`의 도움말 본문 비교 | `docs/plans/2026-10-12-grok-enhancement-backlog.md` | 2026-11-04 권장안(오너가 맡겼다)대로 결함 묶음 뒤에 착수했다 — `probe:contract`의 도움말 본문 비교는 **나갔다**(2026-11-05, 유지보수 도구라 릴리스 없음). 읽기 보강(usage 읽기·`du`·`gc` 미리보기·`sessions`)도 **나갔다**(v0.2.58). 나머지는 저마다 완료 기준을 쓴 뒤 — 순서는 `docs/plans/2026-11-04-residual-plan.md`(2026-11-29 오너가 받은 "2차 순서"의 3·5·6·7번 묶음) |
| MCP 2.0(SDK v2) 이중 프로토콜 | `docs/plans/2026-11-28-mcp-v2-dual-protocol-plan.md`(설계 `docs/specs/2026-11-28-mcp-v2-dual-protocol-design.md`) | **나갔다** — 구현 PR 셋(v0.2.55·v0.2.56·README 개편, 2026-11-28·29). 계획 문서는 SHIPPED |

### H. 2026-10-17 SonarCloud 검토가 남긴 오너 판단

SonarCloud의 마지막 분석(2026-09-23 — 검토 시점)과, 같은 프로파일로 로컬 SonarQube에서 다시 잰 eae57ea의 지적 중 등급을 정하거나 결함을
숨길 수 있는 56건을 Grok과 판정했다 — 실제 결함은 없었고, 재현하다 찾은 과금 프로브의 충돌(A70)과 보강 셋은 #180이 고쳤다. 지적별 판정과 붙여 넣을 사유의
원천은 `docs/specs/2026-10-17-sonarcloud-review.md`다. 남는 것은 오너 계정에서만 할 수 있는 일과 범위 결정이다.

⚠️ **2026-12-07부터 SonarCloud를 쓰지 않는다(오너).** 아래 표는 그 전의 기록이다. 분석이 없다고 행을 다시 열지 않고, 수락 기록의 CI 칸에도 SonarCloud를 적지 않는다.

| 항목 | 잰 것 | 정할 것 |
|---|---|---|
| 자동 분석 | 2026-10-17에 `autoscanEnabled: false`였고, 분석은 2026-08-08·2026-09-23 두 번뿐이었다. 2026-10-21에 오너가 다시 켜자 그날 `09710c4`가 분석됐다. 2026-10-27에는 `autoscanEnabled: true`인데 마지막 분석도 마지막 분석 작업(성공)도 그 10-21의 것이고 작업 큐는 비어 있다 — 그 뒤 `main`에 들어간 커밋(v0.2.45–v0.2.47의 `src`·`dist` 변경 포함)에는 분석이 없다(공개 API — `autoscanEnabled`는 `navigation/component`, 분석은 `project_analyses/search`·`project_branches/list`·`ce/component`). PR #183–#197의 머리 커밋에는 GitHub Actions의 체크만 있고 커밋 상태는 없다 — SonarCloud의 것은 없다. 2026-11-02에는 2026-10-30 02:15:29 UTC의 분석이 그때 `main` 끝이던 `0700899`(2026-10-29 01:48 UTC 커밋)에 있었다 — 10-21 뒤 첫 분석이고, 그 작업(`REPORT`, 성공)은 커밋 하루 뒤에 제출됐다. 2026-11-02에 `main`에 들어간 `091bce9`(08:14:49 UTC)·`33f51d6`(08:50:00 UTC)에는 12:00 UTC까지 분석이 없었다 — 마지막 분석과 마지막 분석 작업은 여전히 10-30의 것이고 작업 큐는 비어 있었다. 같은 날 GitHub REST(`commits/{sha}/check-suites`)로 보면 `main`의 최근 커밋 12개(`5c979c2`–`33f51d6`)에도, SonarCloud가 분석한 커밋 넷(`65a42a8`·`fa0d493`·`09710c4`·`0700899`)에도 SonarQubeCloud 앱의 check suite가 없었다 — 있는 것은 `github-actions`의 것과 run이 0개인 `claude`·`railway-app`(커밋에 따라 `cursor`도)의 것뿐이다. checks 권한이 있는 설치된 앱의 suite는 run이 없어도 push 때 생긴다 — 그 셋과 SonarQubeCloud 앱 모두 그 권한이 있고(`apps/{slug}`), `33f51d6`에서는 그 셋과 `github-actions`의 suite가 커밋 2–3초 뒤에 생겼다. 같은 계정의 SCAManager·KeyCloakSDK 최신 커밋(`73128c1`·`a5015b2`)에는 `sonarqubecloud`의 것이 있었다 — `73128c1`에서는 suite가 커밋 2초 뒤에, 그 run은 6분 넘게 뒤에 왔다. 그 뒤 2026-11-02에 오너가 그 앱의 저장소 접근에 이 레포를 더했다. 그다음 첫 push인 `b4d43e6`(13:05:14 UTC 커밋)에는 `sonarqubecloud` suite가 13:05:19 UTC에 생겼다 — 앞서 본 이 레포의 커밋에는 없던 것이다. 그 커밋의 PR #209를 13:05:48 UTC에 열자 SonarCloud가 13:05:58 UTC에 분석을 시작해 13:06:12 UTC에 `SonarCloud Code Analysis` 체크를 성공으로 끝냈고, SonarCloud에 PR 209의 분석(게이트 OK)이 남았다(`project_pull_requests/list`). 그 뒤 `main`에 들어간 커밋 넷(`49f3ccd`·`95a83e8`·`c60916e`·`5e8d4d4`)에는 모두 커밋 7–9초 뒤의 분석이 있다 — 분석 시각은 `project_analyses/search`, 커밋 시각은 git과 GitHub REST(`commits/{sha}`)가 같은 값이다(2026-11-04). 그동안 `main`에 분석 없이 남은 커밋은 없다 | 다시 켜는 것은 **정했다**(오너, 2026-10-21). push가 분석을 시작하지 않던 것은 위 앱의 저장소 접근에 이 레포를 더한(오너, 2026-11-02) 뒤로 **풀렸다**: 그 뒤 push에 앱의 suite가 붙었고, 브랜치 push 때는 suite만 생겼다가 PR을 열자 분석이 시작됐으며, `main` push는 넷 모두 몇 초 안에 분석됐다. 오너도 2026-11-04에 잘 분석된다고 확인했다. 10-30 분석이 무엇으로 시작됐는지는 재지 않았다. **2026-12-07 — 오너가 SonarCloud를 쓰지 않는다고 했다.** 그래서 2026-11-29의 `a2da840` 뒤로 분석이 없는 것은 이 행을 다시 여는 사유가 아니다. v0.2.61의 PR 커밋 둘과 머지 커밋에도 SonarCloud check run이 없었고, 익명 API는 프로젝트 키에 "*not found*"를 돌려줬다. 다시 쓰기로 하면 앱의 저장소 접근과 자동 분석부터 다시 잰다. `.sonarcloud.properties`와 `sonarcloud-config.test.ts`는 그때를 위해 남겨 둔다 — 그 테스트는 SonarCloud 없이 돈다 |
| 판정된 지적의 해소 | 신뢰성 D는 `S2871`(오탐)에서, 보안 C는 MAJOR 취약점 `S2245`(Accepted — 보안 용도가 아니다)와 `S6505`(#180에서 고침)에서 나왔다. 2026-10-21 분석에는 그 뒤에 더한 코드의 지적(`S3403` 등)도 붙었다. 2026-10-30 분석은 유지보수 스크립트(`mcp-server/scripts/`)의 새 지적 5건 — `S2871`·`S3403`·`S4036` 셋, v0.2.48–v0.2.50 커밋이 쓴 줄 — 으로 신규 코드 신뢰성 D·보안 B, 게이트 ERROR였다(2026-11-02 적용 전, 공개 API `qualitygates/project_status`·`issues/search`). 적용 뒤에는 열린 버그·취약점이 0건이고 게이트가 OK였다(같은 날, 같은 API) | **정했다**(2026-10-21 — 오너가 맡겼다): 2026-10-21 분석의 지적을 판정표대로 지적마다 두었고(규칙째로는 두지 않았다) 품질 게이트가 OK가 됐다 — 무엇을 어떻게는 스펙의 "적용 (2026-10-21)". 2026-10-30 분석의 새 5건도 2026-11-02에 오너가 맡겨 같은 식으로 두었다 — 스펙의 "2026-10-30 분석의 새 지적" |
| `.claude/tools` 분석 | JS 분석기는 목록에 둔 폴더 자신의 이름이나 그 아래(파일 이름까지)의 이름이 점으로 시작하는 파일을 읽지 않고, 파일을 하나씩 이름으로 두면 읽는다 — 그 폴더 위쪽의 점 폴더는 상관없고, 이름이 `.github`인 폴더는 어느 깊이에서도 점 이름으로 치지 않는다(로컬 SonarQube 26.10, 2026-10-17·18 — 서버의 파일별 측정값; `.github`은 #181 2차 검토가 찾았고 유지보수자가 따로 쟀다). 텍스트·비밀 분석은 git이 있으면(SonarCloud처럼) 거꾸로 그런 점 이름 아래 파일을 읽고, 그 밖에서는 언어가 있거나 `sonar.text.inclusions`(기본값에 `.md`가 없다)에 맞는 파일만 읽는다. 어느 쪽이든 분석기의 기본 제외는 먼저 걸린다 — SonarJS는 `dist` 폴더를 기본으로 빼서, 목록에 있는 `mcp-server/dist`의 번들은 색인되지 않는다(그 원본 `mcp-server/src`는 분석되고, `hiding-characters.test.ts`는 번들도 읽는다). #180의 목록은 `.claude`·`.claude-plugin`을 폴더째 두어 `.claude/tools`의 `.mjs` 셋이 기본값(`.`)일 때처럼 JS 분석 밖이었다(2026-09-23 분석의 파일 목록에도 없었다). 2026-10-18에 점 폴더 안의 파일을 하나씩 이름으로 두자 그 셋이 분석됐지만(같은 트리에서 JS가 읽는 파일 +3), `.claude/skills`의 SKILL.md 둘이 숨은 유니코드를 찾는 텍스트 규칙 밖으로 나갔다(텍스트 분석 파일 −2 — 심어 둔 닫지 않은 RLO와 태그 문자를 #180의 목록만 잡았다; #181 검토와 유지보수자가 따로 쟀다). 배포되는 프롬프트 파일(`skills/`·`commands/`·`agents/`)은 어느 목록에서도 그 규칙 밖이었다. `sonar.text.inclusions`는 문서가 `.sonarcloud.properties`에 쓸 수 있다고 적은 키가 아니고, 문서는 와일드카드를 허용하지 않는다 — 기댈 수 없다. 크기와 새 지적은 스펙 | **정했다**(오너, 2026-10-18 — 권장안): 점 폴더 안의 파일은 하나씩 이름으로 둔다. 텍스트 규칙에서 빠진 것은 `hiding-characters.test.ts`가 모든 추적 파일을 CI마다 읽어 메운다(#181 검토가 그 손실을 찾았고 유지보수자가 메웠다). 파일이 늘면 목록에 항목 하나를 더하고, 목록의 폴더가 점 이름 아래에 파일을 남기면 `sonarcloud-config.test.ts`가 실패한다. 늘어난 지적 4건의 판정은 스펙 |

### I. 2026-10-26 v0.2.47 보안 릴리스가 남긴 오너 판단

| 항목 | 잰 것 | 정할 것 |
|---|---|---|
| MCP SDK의 `maxToolInputElements` | v0.2.47은 측정된 경로(`grok_cli`의 상한 없는 `args`)를 zod 4.6.7과 상한 256으로 닫았다(`docs/releases/v0.2.47.md`). 도구 입력 스키마의 배열은 그것 하나다(`server.ts`의 `z.array`). SDK 1.32.1의 `McpServer` 옵션 `maxToolInputElements`는 도구 인자의 원소 수를 스키마 검증 전에 세어 넘으면 거절한다 — 이 서버는 켜지 않았다(주지 않으면 세지 않는다) | **정했다**(2026-10-26 — 오너가 열린 판단을 권장안대로 하라고 맡겼고, 유지보수자의 권장안이 이것이다): 켜지 않는다. 남은 측정된 경로가 없는데 켜면 번들이 바뀌어 릴리스가 된다. 도구에 배열을 더하면 상한을 둔다(`server.ts`의 `GROK_CLI_MAX_ARGS` 주석). 상한 없는 배열이 다시 생기거나 SDK의 메시지 검증에서 같은 증폭이 재지면 다시 연다 |

### J. 2026-11-04 남은 작업 정리가 남긴 오너 판단

순서와 방법의 권고는 `docs/plans/2026-11-04-residual-plan.md`다. 여기는 그 일을 하다 새로 생긴 판단만 둔다.

| 항목 | 잰 것 | 정할 것 |
|---|---|---|
| Grok 사용량 소진(HTTP 402) 안내 | 2026-11-04 세션의 v0.2.51 MCP로 위임 넷(남은 작업 논의 둘과 사용량 확인 둘 — 위임 이력)이 *Grok Build usage balance exhausted*(402)로 끝났다 — `status: "grok_error"`, `message`는 grok의 원문("*Internal error: { … API error (status 402 Payment Required) … }*"), `billing: "subscription"` 그대로, 세션 id가 돌아왔다. env의 종량제 키로 넘어가지 않았다(구독 모드는 env의 두 키를 지운다 — 절대 원칙 #1). 래퍼의 안내는 없다 — 다시 해도 같다는 말도, 종량제로 넘어가지 않았다는 말도 없다. 결함으로 연 것은 아니다(오보가 아니다) | **정했다**(2026-11-05 — 오너, 선택지 "알아보고 안내 (권장)"): 402를 알아보고 "구독의 Grok Build 사용량이 소진됐다 — 다시 시도해도 같다, 종량제로 넘어가지 않았다"를 말하게 한다. 새 기능이라 완료 기준을 먼저 쓰고 쿼터 0(가짜 402)으로 잰다 — `docs/plans/2026-11-04-residual-plan.md` "2차 순서" 3번(routing 스킬 한 줄과 한 릴리스). **나갔다** — v0.2.57: 위임·plan·verify와 `grok_cli`가 `paymentRequired: true`와 그 안내를 싣는다. 끝 문장은 env의 두 키로 넘어가지 않았다는 것으로 좁혔다 — 설정의 모델 키는 grok이 구독 세션보다 먼저 쓰기 때문이다(계약 §10). 같은 응답에 `billingCaveat`가 있으면 그 키의 402일 수 있다고 덧붙인다(`docs/releases/v0.2.57.md`, 모양은 계약 §17) |
| 키 없는 모델의 `base_url`로 가는 세션 토큰 | 2026-11-05 §4 F의 `billingCaveat` 행을 정하려고 잰 것이다(1.0.70, win32, 쿼터 0, 합성 세션, http 루프백, 모양마다 두 번 같았다 — 계약 §10). `config.toml`의 모델 표에 `base_url`을 두고 자체 `api_key`·`env_key`도 `model_provider`도 두지 않은 모델(헤더를 둔 것과 안 둔 것 둘)은 주 턴을 그 `base_url`로 보내며 사용자의 구독 세션 JWT를 실었다. `grok_build_status`·`billingCaveat`는 말하지 않는다 — caveat는 과금을 묻는 장치라 키(자체 키나 `model_provider`로 물려받은 키)가 없는 모델은 알리지 않는다. grok 쪽 동작이고 래퍼의 결함은 아니다(사용자 설정) | **정했다**(2026-11-05 — 오너): 문서로 둔다 — `SECURITY.md`의 알려진 제한에 적은 그대로이고, `grok_build_status`·`billingCaveat`는 바꾸지 않는다. 다른 버전과 https 엔드포인트, `model_provider`로 이은 경우는 재지 않았다 — 그런 모양에서 다른 결과가 재지거나, 오너가 status에서 알리기를 청하면 다시 연다 |
| 요청 한도·용량 초과(HTTP 429) 안내 | 2026-12-21 Grok 상담 위임 둘(세션의 MCP, grok 1.0.116)이 xAI의 429(*resource-exhausted: The model is currently at capacity …*)로 끝났다 — `status: "grok_error"`, `message`는 grok이 가운데를 잘라 찍은 원문("*… Please try again in a f...e tier …*"), 세션 id가 돌아왔다. 일시적이라는 말도, env의 종량제 키로 넘어가지 않았다는 말도 없었다. grok은 429를 찍을 때 상태 코드를 싣지 않는다(계약 §22). 402처럼 오보는 아니어서 결함으로 열지 않았다 | **정했다**(2026-12-21 — 오너, 선택지 "Add guidance like 402 (Recommended)"): 402처럼 알아보고 안내한다 — 새 기능이라 완료 기준을 먼저 쓰고 쿼터 0(가짜 429)으로 잰다. **나갔다** — v0.2.63: 위임·plan·verify와 `grok_cli`가 `rateLimited: true`와 기다렸다 다시 시도하라는 안내(용량 초과면 몇 분, 아니면 따옴표 안의 말이 대는 시간)를 싣고, 구독 모드의 끝 문장은 402와 같다. 같은 응답에 `billingCaveat`가 있으면 그 키로 보낸 요청의 거절일 수 있다고 덧붙인다. 말에 429의 표시가 없는 본문(`{"error":"Too many requests"}`)은 알아보지 않는다(`docs/releases/v0.2.63.md`, 모양은 계약 §22) |
| 긴 요청·timeout의 빈 결과·Grok의 미디어 도구 | 2026-12-21 오너의 질문("요청이 너무 크면 컨텍스트를 잃는가", "SQLite가 필요한가", "Imagine을 쓸 수 있는가")을 이 머신의 기록으로 쟀다 — 기록된 위임 650건 가운데 101건이 호출자의 예산에서 `timeout`으로 끝났고 grok은 그때 아직 일하고 있었다. 결과는 "timeout_ms를 늘려"뿐이었고, git 밖에서는 `filesChanged`가 grok이 무엇을 했든 `[]`였다. 파일 본문을 붙인 verify는 느렸고 쓰지 않은 파일을 썼다고 했다. grok 1.0.116은 위임에 미디어 도구(`image_gen` 등)를 제시한다. 설계 `docs/specs/2026-12-21-oversized-request-and-media-design.md` | **정했다**(2026-12-21 — 오너, 설계 승인): SQLite 없음, Imagine MCP 서버 없음, 미디어는 일반 위임에서 기본으로 끄고 `allow_media`로 켠다(이미지 먼저), timeout 스냅샷이 먼저다. **일부 나갔다** — v0.2.64: timeout의 `partial`, 모든 결말의 `filesWritten`(grok 자신의 세션 기록 — 계약 §23), git 밖·자기점검 불일치 안내, 도구 설명·라우팅 스킬의 크기 안내와 20,000자 넘는 요청의 안내(`docs/releases/v0.2.64.md`). **다 나갔다** — v0.2.66: 미디어 도구 기본 끔(모든 실행이 `--disallowed-tools` 인자 하나), `allow_media`(delegate·verify — 이미지 둘만), `mediaFiles`와 그 문장, `npm run probe:media`, 계약 §24(`docs/releases/v0.2.66.md`). 남은 것은 설계 §7 ⑩의 출시 뒤 사후 측정(게이트 아님) |
| 위임의 시간 예산 | 위 행의 기록으로: 끝난 실행의 p95가 delegate 426초·verify 697초·plan 846초인데(plan은 호출자가 준 900초 예산에 잘렸다 — 46건이 902초에 아직 일하는 중) 기본값은 셋 다 180초였고, v0.2.64는 "예산을 늘리기보다 나누라"고 했다. 호출자는 650건 중 647건에서 `timeout_ms`를 직접 줬다 — 설명과 timeout 문장이 다음 예산을 정한다. `docs/10` B1(편집 런이 캡까지 매달리는가)은 진짜 편집 timeout 1건이 매달린 게 아니라 예산이 모자랐던 것으로 좁혀져 있었다 | **정했다**(2026-12-21 — 오너, 원문 "시간제한은 늘려주시는것을 권장합니다", "Grok과 함께 후속작업을 수행해주세요"): B1을 재는 대신 예산을 늘린다. Claude와 Grok의 두 라운드(`CONSENSUS: FULL`)로 값과 문장을 정했다 — 도구별 기본값 delegate 600,000·verify 900,000·plan 1,200,000, 설명이 잰 p50·p95와 "한 작업에는 적어도 기본값", timeout 문장은 멈춘 예산이 그 도구의 기본값보다 짧을 때만 "기본값 이상으로 이어가기"를 첫 수로(그 이상에서는 올리는 사다리를 열지 않는다). 자동 연장은 그대로 하지 않는다. 설계와 완료 조건 `docs/specs/2026-12-22-delegation-time-budget.md`. **나갔다** — v0.2.65(`docs/releases/v0.2.65.md`) |

---

## 5. 릴리스 수락

### 5a. 헤드리스 수락 — 먼저 이것을 돌린다 (자동)

```bash
node .claude/tools/accept-release.mjs            # 설치된 플러그인 캐시를 채점
node .claude/tools/accept-release.mjs --repo     # 설치본 없이 이 레포의 dist를 채점
node .claude/tools/accept-release.mjs --version 0.2.21   # 특정 캐시 버전을 채점
```

**왜 아래 GUI 체크리스트보다 먼저인가:** 실행 중인 Claude Code 세션은 시작할 때의 MCP 프로세스를
물고 있다. 갱신 직후 GUI로 클릭하면 **옛 번들을 수락**하게 된다 — v0.2.17 런이 그 함정을 기록했고,
그 이후 모든 릴리스는 배포 번들을 직접 구동해 수락했다. 이 스크립트가 그 절차다.

채점 대상은 **캐시 안의 번들**이다(사용자가 실제로 실행하는 것). 레포의 `dist/`도, 세션의 MCP도 아니다.
채점하는 서버와 hook은 grok을 찾을 수 없는 env와 버릴 폴더에서 뜨므로 grok을 spawn하지 않고 **구독 쿼터를 쓰지 않는다** —
수정 전 번들을 채점할 때도 그렇다. 2026-11-05 전에는 서버가 이 스크립트의 env와 폴더를 그대로 물려받아, 로그인된
유지보수자의 홈에서 옛 번들(태그 v0.1.0·v0.2.18·v0.2.20)이 grok을 띄웠고, plan 프로브·`grok_cli ["sesions"]`·v0.1.0의
위임은 모델 요청까지 갔다(A61).
같은 env 덕에 이 머신에 grok이 있든 없든 판정이 같다(A76). 무엇을 어떻게 쟀는지는 도구 머리말이 원천이다.
위임 프로브에 실은 `best_of_n`은 두 번째 멈춤이다(그 장치가 없으면 0.2.21 채점이 실제 위임으로 새어 30초를
태웠다 — 작성 중 실측).

통과하면 exit 0, 하나라도 실패하면 exit 1이다. 실패는 보통 둘 중 하나다 — 캐시가 낡았거나
(marketplace update → plugin update 재실행), 나간 수정이 회귀했거나.

### 5b. GUI 수동 체크리스트 (사람)

5a가 green인 뒤에 실행. 결과를 아래 "실행 기록"에 남기면(`CHANGELOG.md`에는 한 줄) “GUI e2e 잔여”는
**운영 절차로 전환**된 것이다.

1. Claude Code에서 마켓플레이스 설치: `grok@grok-marketplace` → `/reload-plugins`
2. `/grok:status` — `ready`, `billing`, `serverVersion` 확인
3. `/grok:setup` 또는 status가 가리키는 로그인 안내 (필요 시 터미널 `grok login`)
4. `/grok:route` — `nextAction` 표시
5. throwaway cwd에서 작은 `/grok:delegate` — `billing` 기대값, `filesChanged`, **커밋 없음**
6. `/grok:review` 흐름으로 diff 검토
7. (선택) worktree 위임 → list/diff/apply 또는 discard
8. PreToolUse: 로그아웃/미설치 시나리오는 가능하면 재현; 불가 시 `npm test`의 `hook-e2e`로 대체 인정

> **5a가 2·4·8단계를 이미 기계로 덮는다.** 남았던 것은 **“재시작한 세션이 이 번들을 로드하는가”**
> 하나였고(`docs/10` B4), 그것도 2026-09-06에 닫혔다 — 사람의 클릭이 아니라 **갱신 뒤 새로 시작된**
> **세션**이 확인한다. `/grok:status`의 몸통은 `grok_build_status` 호출 한 줄이므로
> (`commands/status.md`), 새 세션에서 그 도구가 `mcp-server/package.json`과 같은 `serverVersion`을
> 돌려주면 그것이 증거다. 확인할 수 없는 것은 **갱신 직후의 그** 세션뿐이다 — 세션은 자기가 시작할
> 때의 MCP 프로세스를 물고 있다. 나머지 단계는 의심될 때 사람이 눈으로 보는 용도로 남긴다.

> ⚠️ **단, `serverVersion` 한 줄은 증거의 시작이지 끝이 아니다** (v0.2.24 런에서 Grok이 두 번
> 반증했다 — 아래 실행 기록). 그 문자열은 프로세스가 스스로 골라 내보낸 것이고 디렉터리 이름도
> 바이트 신원이 아니므로, 함께 재야 닫힌다: ① 캐시 번들의 개행 정규화 sha256 = **태그 blob**
> (`origin/main`이 아니다 — 릴리스 뒤 docs 커밋이 붙으면 갈라진다) ② `Win32_Process`(또는 `ps`)로
> **세션 프로세스**의 시작 시각이 캐시 mtime보다 뒤인지 — 자식 MCP만 재면 세션을 잰 것이 아니다.

**이 레포 CI가 이미 대신하는 것:** 유닛·typecheck·dist 동기·hook 서브프로세스 e2e·tool 이름 surface.

### 실행 기록 — v0.2.17 (2026-09-04)

2~8단계를 **배포 산출물에 직접** 실행했다. GUI 슬래시 커맨드가 아니라 `.mcp.json`이 하는 것과
같은 방식으로 `mcp-server/dist/index.js`를 stdio로 띄우고 툴을 호출했다 — 이 세션의 MCP는
갱신 전 0.2.11 프로세스를 물고 있어서, 그대로 클릭했다면 **낡은 번들을 수락**하게 된다.

| 단계 | 결과 |
|---|---|
| 2 `grok_auth_check` | `ok` · `mode/billing: subscription` · **`serverVersion: 0.2.17`** |
| 4 `grok_build_route` | `risk: MEDIUM` + `nextAction`(plan 선행 + 휴먼 게이트) 정상 |
| 5 delegate (throwaway cwd) | `completed` · `billing: subscription` · `filesChanged: [a.txt]` · **커밋 없음**(`git log`에 init 하나) |
| 6 diff 검토 | `-hello / +hi` 한 줄, 지시 외 변경 없음 |
| 7 worktree | 격리 확인(cwd는 `hello` 그대로) → `list` → `diff`(`diffStat: a.txt \| 1 +`) → `apply`(커밋 없이 반영) → `remove`(동반 브랜치 삭제) |
| 8 PreToolUse hook | 배포 `dist/hook.js` 직접 실행: 정상 인증 → 무출력(allow) / `GROK_BUILD_AUTH_MODE=subscription` + 격리 `GROK_HOME` → **deny**(`grok login` 안내) / `GROK_BIN_DIR`을 빈 디렉터리로 둔 미설치 시뮬레이션 → **deny**(설치 안내) |

집계도 일관됐다 — `grok_build_usage`: 위임 2건, 성공률 100%, **구독 과금 100%**.

**남아 있던 1단계 칸 — 2026-09-05에 닫혔다.** 재시작된 세션에서 플러그인이 띄운 MCP 서버의
`grok_build_status`(= `/grok:status`의 구동부)가 **`serverVersion: 0.2.17`**, `ready: true`,
`billing: subscription`을 반환했다. 즉 마켓플레이스 설치본이 실제로 로드돼 돌고 있고, 낡은
0.2.11 프로세스는 재시작으로 사라졌다. **v0.2.17 런은 이것으로 열린 칸 없이 끝났다.**

> 다음 릴리스에서 이 체크리스트를 다시 돌릴 때는 `serverVersion`이 `mcp-server/package.json`과
> 같은지만 보면 된다 — 다르면 마켓플레이스 클론이 낡았거나(`autoUpdate: false`) 세션이 옛
> 프로세스를 물고 있는 것이다.

### 실행 기록 — v0.2.21 (2026-09-06)

설치본을 `0.2.17 → 0.2.21`로 갱신했다(마켓플레이스 클론 먼저 — `autoUpdate: false`라 클론이
낡으면 `plugin update`가 새 버전을 보지 못한다). `claude plugin list` = Version **0.2.21** ·
Status enabled. 캐시에 `0.2.21` 디렉터리가 새로 생겼다(`0.2.7`·`0.2.11`·`0.2.17` 옆에).

**채점은 세션의 MCP가 아니라 새로 캐시된 번들을 직접 띄워서 했다.** 이 세션은 갱신 전 0.2.17
프로세스를 물고 있으므로, 그대로 클릭했다면 낡은 번들을 수락하게 된다 — v0.2.17 런에서 배운 것과
같은 이유다. 레포의 `dist/`도 아니다: 사용자가 실제로 실행하는 것은 **캐시 안의 번들**이다.

| 확인 | 캐시 번들 실측 결과 |
|---|---|
| 번들 신원 | `serverInfo` = `{"name":"grok-build","version":"0.2.21"}` — stdio 직접 기동 |
| ① hook이 무장됐는가 (A7) | env 없는 그대로 + 세션 없음 → 캐시의 `dist/hook.js`가 **deny**(`grok login` 안내). 0.2.17 번들에서는 무출력(allow)이었다 |
| ② serverVersion (B4 일부) | `grok_auth_check` → `serverVersion: 0.2.21` · `ok: true` · `mode: subscription` |
| ③ 한 단어 오타 (A11) | `grok_cli {"args":["sesions"]}` → `status: blocked` · `isError: true` · **675ms** (전에는 60초 timeout) |
| ④ cwd 스코프 headline (A17) | 이력 없는 디렉터리 → "이 디렉터리(…) 기준 위임 이력이 없습니다 — 다른 경로의 이력은 그대로 있습니다." |

④까지 통과했으므로 v0.2.18의 만료 세션 분류와 v0.2.19의 라우터 위험 게이트도 이 번들 안에 있다
(둘 다 유닛으로 고정돼 있고 `npm test` 555건이 머지 전 CI에서 green이었다).

**남은 칸 하나 — GUI 슬래시 커맨드 경로 (`docs/10` B4).** 갱신 후에도 **실행 중이던 세션은 옛
프로세스를 물고 있다.** 그래서 그 세션의 `/grok:status`는 여전히 0.2.17을 말했다 — 갱신이 안 된
것이 아니라 프로세스가 안 바뀐 것이다. **이 칸은 아래 v0.2.22 런에서 닫혔다.**

### 실행 기록 — v0.2.22 (2026-09-06) · B4가 닫힌 런

**갱신 뒤 새로 시작된 세션**에서 실행했다. 그 점이 이 런의 전부다 — 세션이 시작할 때 띄운 MCP
프로세스가 곧 채점 대상이므로, 갱신 이후에 시작된 세션에서는 B4가 **세션 안에서** 측정된다.
`claude plugin list` = `grok@grok-marketplace` Version **0.2.22** · Status enabled.

| 단계 | 결과 |
|---|---|
| 5a 헤드리스 | `accept-release.mjs` → 캐시(`…/grok/0.2.22`) **10/10 통과** |
| 2 `/grok:status` (**B4**) | 세션의 플러그인 MCP로 `grok_build_status` → `ready: true` · `subscription` · **`serverVersion: 0.2.22`** = `mcp-server/package.json`. 버전 키 캐시이므로 이 답은 0.2.22 디렉터리에서만 나온다 |
| 4 `/grok:route` | `risk: LOW` · `worker: grok` · `nextAction.phase: call_mcp_tool` |
| 5 delegate (throwaway cwd) | `completed` · `billing: subscription` · `filesChanged: [a.txt]` |
| 6 diff 검토 | `-hello / +hi` 한 줄뿐 · 추가 파일 없음 · **`git log`에 init 하나 = 커밋 없음** |
| 집계 | `grok_build_usage` → 위임 1건 · 성공률 100% · 구독 과금 100% |
| 8 PreToolUse | 5a가 덮는다 — 로그아웃 상태 위임 **deny**(A7) / 읽기 전용 `grok_cli` **allow**(A2) |

**B4 결론을 Grok에게 반증시켰다** (`CLAUDE.md` "5번 조리법"). 5개 공격 전부 실패 → `CLAIM_SOUND`.
가장 날카로운 지적은 **“`claude plugin list`만으로는 못 닫는다”** 였다 — 설치된 것과 세션이 말하고
있는 프로세스는 다르기 때문이고, 닫는 것은 오직 세션 안에서 읽은 `serverVersion`이다. 이 구분이
B4의 핵심이므로 위 표의 2단계도 그렇게 적혀 있다.

### 실행 기록 — v0.2.23 (2026-09-06)

머지 → **즉시** 태그·릴리스 → 클론 갱신 → 설치본 갱신(`0.2.22 → 0.2.23`, `plugin list` enabled)
→ 캐시 채점 순으로 돌렸다. 캐시의 두 번들이 레포 `dist`와 **바이트 동일**(sha256 앞 16자리 일치)이라,
어느 쪽을 채점해도 같은 산출물이다.

| 확인 | 결과 |
|---|---|
| 5a 헤드리스 | `accept-release.mjs` → 캐시(`…/grok/0.2.23`) **10/10 통과** |
| 번들 신원 | `grok_auth_check` → `ok` · `subscription` · **`serverVersion: 0.2.23`** |
| **A24가 실제로 나갔나** | 캐시의 `dist/hook.js`, 로그아웃 상태: `["-p2+2"]`·`["-p/tmp/x"]`·`["-pfoo.txt"]` 전부 **deny** (0.2.22에서는 셋 다 allow였다) · `["sessions","list"]`는 **allow** 유지 |
| 4 `/grok:route` | `risk: LOW` · `worker: grok` · `nextAction.phase: call_mcp_tool` |
| 5 delegate (throwaway cwd) | `completed` · `billing: subscription` · `filesChanged: [a.txt]` · sessionId 있음 |
| 6 diff 검토 | `-hello / +hi` 한 줄뿐 · 추가 파일 없음 · **`git log`에 init 하나 = 커밋 없음** |
| 집계 (**A25 경로**) | 그 디렉터리로 필터 → 1건 · 성공률 100% · 구독 과금 100% · `recent[0].cwd`가 그 디렉터리를 정확히 지목 |

**그리고 이 런이 B4의 규칙을 자기 자신에게 증명했다.** 갱신을 수행한 이 세션의 플러그인 MCP는
`grok_build_status`에 **`serverVersion: 0.2.22`로** 답했다 — 설치본과 캐시가 `0.2.23`인데도.
갱신 실패가 아니라 그 세션이 시작할 때 띄운 프로세스가 그대로이기 때문이고, 정확히 그래서
GUI 경로는 **다음 세션**이 확인한다. 같은 응답의 `lastSession`은 방금 끝난 수락 위임을 올바른
cwd와 함께 가리켰다 — 이력은 파일에서 매번 새로 읽으므로 프로세스에 고정되지 않는다는 뜻이다.

**그 한 줄이 닫혔다 (2026-09-06, 갱신 뒤 새로 시작된 세션).** 그 세션의 플러그인 MCP는
`grok_build_status`에 **`serverVersion: 0.2.23`으로** 답했다 — `mcp-server/package.json`과 동일.
같은 세션에서 `accept-release.mjs`를 다시 돌려 설치본 캐시 번들이 여전히 **10/10**임을 재확인했고,
`.claude-plugin/plugin.json`·`package-lock.json`·`src/version.ts` 폴백 리터럴까지 네 곳이 모두
`0.2.23`으로 일치한다. **v0.2.23 수락은 이로써 완결이며, 사람이 할 일은 남아 있지 않다.**

즉 B4의 규칙이 두 세션에 걸쳐 양방향으로 실측됐다 — 갱신한 세션은 옛 번호(`0.2.22`)를,
그 다음 세션은 새 번호(`0.2.23`)를 말한다. 다음 릴리스도 같은 순서로 닫는다.

### 실행 기록 — v0.2.24 (2026-09-12) · 8단계를 처음 적용한 런

이 런부터 `CLAUDE.md` "작업 수행 방법" **8단계(수행 후 검증 + 과정 감사)가** 적용된다. 차이는
하나다 — **머지가 됐다는 것을 로그가 아니라 내용으로, 그것도 두 번 이상 서로 다른 방법으로 본다.**

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | ⚠️ 1차 방법이 `.claude/…` 두 파일을 **MISSING으로 오보**했다. Git Bash(MSYS)가 `origin/main:.claude/…` 인자를 `originmain;.claude	ools…`로 경로 변환한 탓이다. `git grep` · `MSYS_NO_PATHCONV=1` · blob 해시 직접 조회 **세 방법 전부 실재 확인** — 머지 누락이 아니라 하네스 오류였다 |
| 태그·릴리스 | 머지 직후 `v0.2.24` 태그 + 릴리스(**Latest**), `check-release-tag.mjs` ok |
| 설치본 갱신 | 클론 먼저 → `plugin update` → `plugin list` **0.2.24 · enabled** |
| 번들 신원 | 캐시의 두 번들 = `origin/main` 커밋 blob (개행 정규화 후 sha256 일치) |
| 5a 헤드리스 | `accept-release.mjs` → 캐시 **10/10** |
| **A27 재현 (캐시 번들 직접)** | 적대적 이력 6형태 → **0 INCONSISTENT** (수정 전 10중 4 INCONSISTENT) |
| **A26 재현** | 잘못된 모드 → **296ms · exit 1 · 진단 출력** (수정 전 240초 정지, 120초 캡에서는 진단 소실) |
| 회귀 없음 | 실제 349행 이력: 세 breakdown 전부 total과 일치, `unknown` 3개 모두 **0** — 정상 데이터는 그대로다 |
| B4 (양방향 재실측) | 갱신을 수행한 세션은 설치본이 0.2.24인데도 `serverVersion: 0.2.23`이라 답했다 — 규칙대로다 |

**Grok에게 이 수락 주장 자체를 공격시켰다** (`CLAUDE.md` "5번 조리법"): 증거 9개를 주고 5개 주장을
판정시켜 **`ACCEPTANCE_SOUND`**(5/5 TRUE). 가장 날카로운 것은 **가장 약한 증거를 정확히 고른 것**이다 —
"갱신한 세션이 0.2.23을 말한다"는 항목은 **산출물에 대해 아무것도 증명하지 않으며** 규칙을 보여줄
뿐이다. 그리고 "설치본이 0.2.24다"만으로는 부족하고 **캐시 바이트·10/10·캐시 번들 재현**이
닫는다는 구분도 정확히 짚었다 — v0.2.22 런에서 배운 것과 같은 구분이다.

**마지막 칸 — 2026-09-12, 새 세션이 닫았다. v0.2.24 런은 열린 칸 없이 끝났다.**
갱신 뒤 새로 시작된 세션(claude.exe pid 61828, 15:23:44 시작)의 `grok_build_status`가
`serverVersion: 0.2.24` · `ready: true` · `billing: subscription`을 반환했다.

⚠️ **그 자기보고 한 줄로 닫지 않았다 — Grok이 두 번 반증했기 때문이다.** 절차는 `CLAUDE.md`
"5번 조리법"과 8(b)(모든 findings는 두 번째 독립 방법으로 재도출)이고, 라운드마다 증거를 보강해
다시 물었다.

| 라운드 | Grok 판정 | 무엇이 부족하다고 했나 | 그래서 무엇을 더 쟀나 |
|---|---|---|---|
| 1 (증거 5개) | `CLAIM_NOT_CLOSED` | 내용 동일성이 **릴리스 시점의 문서 기록**일 뿐, 지금 도는 프로세스가 읽은 바이트를 가리키지 않는다 | 캐시 두 번들의 개행 정규화 sha256을 **지금** 재서 커밋 blob과 대조 |
| 2 (증거 6개) | `CLAIM_NOT_CLOSED` | ① `origin/main` ≠ **태그** — 릴리스 뒤 docs 커밋(10613d1)이 붙어 둘이 갈라져 있다 ② 잰 것은 **자식 MCP 프로세스**이지 세션이 아니다 | 태그 blob 직접 대조 + `git ls-tree v0.2.24 mcp-server/dist/` 로 비교 대상 전체 열거 + 부모 claude.exe 시작 시각 |
| 3 (증거 7개) | **`CLAIM_CLOSED`** | "no gap survives" | — |

실측값(2라운드가 요구한 것들):

| 확인 | 값 |
|---|---|
| 태그 v0.2.24 | 커밋 `6f2c56f` — HEAD `10613d1`과 다르지만 `git diff --stat`는 CHANGELOG·CLAUDE.md·docs/09뿐 |
| dist blob id (태그 = HEAD) | `index.js` `0306350a…` · `hook.js` `bb092d41…` — 양쪽 **동일 객체** |
| 태그의 `mcp-server/dist/` 전체 | 정확히 두 파일. 비교 안 된 세 번째 번들은 **없다** |
| 캐시 = 태그 blob (CR 제거 sha256) | `index.js` `0cc3fc56…` · `hook.js` `a39474cc…` — 일치. 원바이트 크기 차(859060 vs 835448)는 Windows 체크아웃 CRLF |
| 로드 순서 | 캐시 mtime 13:23:08 → 세션 15:23:44 → MCP 자식 15:23:45. 릴리스 발행은 13:22:52(로컬). 로드 이후 파일 쓰기 없음 = 지금 잰 바이트가 로드된 바이트 |
| 규칙 재확인 (밖에서) | 같은 캐시 루트에서 `0.2.23` 번들을 도는 node 프로세스 **11개**가 그대로 있다 — 전부 더 일찍 시작된 claude.exe의 자식이다. "세션은 시작 시점 프로세스를 문다"를 플러그인 밖 `Win32_Process`로 재측정한 셈 |

> **남겨둘 정확한 한계:** `hook.js`는 MCP 커맨드라인에 없다 — 위 대조는 그 파일이 **디스크에서
> 태그 blob과 같다**까지이고, 이 세션의 PreToolUse가 그것을 로드했다는 증명은 아니다(그쪽은
> `hook-e2e`와 `accept-release.mjs`가 덮는다). Grok이 3라운드에서 이 구분을 명시하고 통과시켰다.

### 감사 라운드 종료 — 2026-09-23 · 은닉성 감사, `mcp-server/src/` 전수

**이 라운드는 닫혔다.** v0.2.27에서 시작해 v0.2.30까지, `mcp-server/src/`의 모든 파일이
한 번씩 판정을 받았다. 현황의 원천은 **여기 목록이 아니라 소스의 마커**다:

```bash
grep -rlnE "FOUND BY GROK|AUDITED BY GROK" mcp-server/src/
```

**결과의 모양:** 결함이 나온 곳은 `env.ts`·`server.ts`(툴 설명)·`worktree.ts`·`usage.ts`·
`status.ts`·`hook.ts`(주석 근거)였고, **판정을 받고 깨끗했던 곳이 더 많았다** —
`auth.ts`·`hook.ts`(decideHook)·`orchestrator.ts`·`routing.ts`·`grok-cli.ts`(runGrokCli)·
`grok-result.ts`·`server.ts`(runAndRecord)·기동 이음매(`config.ts`+`index.ts`+`version.ts`).
깨끗한 쪽이 많다는 것이 결함 쪽이 잡음이 아니라는 증거다.

**마커가 없는 넷 — 감사한 척하지 않는다.** 위 `grep`은 이 넷을 비워서 돌려주므로, 그 이유를
여기 적어둔다. (개수가 어긋나면 이 표가 낡은 것이다 — 2026-09-23 실측: 판정 15 / 미해당 4.)

| 파일 | 왜 해당 없음인가 |
|---|---|
| `types.ts` | 타입 선언만. 실행되는 동작이 없어 "선언하지 않은 일을 하는가"를 물을 대상이 없다 |
| `index.ts` | 기동 이음매로 `config.ts`와 **함께** 판정받았다 (한 파일만 떼면 질문이 성립하지 않는다) |
| `version.ts` | 같은 기동 이음매의 세 번째 조각. 판정은 `config.ts`의 마커에 적혀 있다 |
| `hook-entry.ts` | IO 글루. 그 fail-open은 `hook.ts`의 catch와 **같은 것**이고, 거기서 판정받았다 |

⚠️ **다음 감사는 여기서 이어받되, 같은 질문을 다시 묻지 말 것.** 마커에 그때 던진 주장과 판정이
같이 적혀 있다. 새 질문을 던지는 것과 닫힌 질문을 다시 여는 것은 다르다 — 후자를 하려면
`CHANGELOG`의 근거부터 읽는다.

⚠️ **이 라운드가 배운 것 셋.** ① 완결성은 *무엇을 봤는가*가 아니라 **무엇을 아직 안 봤는가**로
판단한다(v0.2.28은 v0.2.27이 안 본 곳에서 나왔다). ② **깨끗하다는 사실도 데이터이고, 기록하지
않으면 사라진다**(v0.2.30에서 그 결함을 내가 직접 만들었다). ③ Grok의 답이 **참이면서 결함이
아닐 수 있다** — `auth.ts`가 그랬고, 구분하지 못하면 없는 일을 만든다.

### 실행 기록 — v0.2.73 (2026-12-24) · 로그인 안내가 어디서 로그인할지까지 말한다 A122

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | PR #276을 머리 `42c1534`에 고정해 squash-merge했다(`d7e3ad1`, 00:35:02 KST). 머지된 트리와 검토한 머리의 차이는 없다 |
| CI·검토 | `42c1534`에서 세 작업(ubuntu·windows, Node 20)과 보안 검토가 green이다. Bugbot의 Low 하나(앞 공백이 붙은 폴더 경로)는 고치지 않았다 — 값 하나에 잘못이 둘 겹친 경우이고, 공백부터 고치라는 첫 안내가 맞으며 그다음 답이 폴더를 말한다 |
| 태그·릴리스 | 태그는 머지 28초 뒤(00:35:30 KST, → `d7e3ad1`), GitHub 릴리스는 42초 뒤(00:35:44 KST)다. 본문은 태그 파일과 같다(끝의 줄바꿈은 빼고 비교했다). `check-release-tag.mjs`의 답은 "*0.2.73 is tagged and released*"다 |
| 설치본 갱신 | Claude Code 2.1.357·grok 1.0.116. 마켓플레이스를 갱신한 뒤 `claude plugin update`가 **0.2.72 → 0.2.73**이라고 알렸다. 캐시 폴더 시각은 00:36:35 KST다. 캐시의 `index.js`(`cdd1d94`)·`hook.js`(`4270382`)가 줄바꿈을 맞추면 태그 blob과 같다 |
| 5a 헤드리스 | `accept-release` 레포 29/29(그 뒤 머지 전까지 바뀐 것은 `commands/`의 문구뿐이다), 캐시 29/29 |
| 재현 | 캐시 번들에 버릴 홈으로 네 요청을 보냈다(쿼터 0): 없는 파일과 폴더를 가리키는 `GROK_AUTH_PATH`의 `grok_auth_check`, `grok_cli ["login"]`, hook. 넷 다 고친 대로다 |

**마지막 칸 — 2026-12-24, 헤드리스 새 세션이 닫았다.** 앞의 넷과 같은 방법이다. 세션(pid 65348)의 시작은 00:37:02.409142 KST로 캐시 폴더(00:36:35.408)보다 뒤이고, 그 직계 MCP
자식(pid 48816, 00:37:03.910834)의 명령줄은 `node …/grok-marketplace/grok/0.2.73/mcp-server/dist/index.js`였다. 도구의 결과는 `serverVersion: 0.2.73`·`ready: true`·
`billing: subscription`이다. Claude 비용은 USD 0.0095이다.

**과정에서 버린 Grok 판정 둘.** 하나는 파일을 읽은 기록 없이 1턴에 "읽고 썼다"고 답했고 판정 파일이 없었다. 하나는 묶음을 새로 복사하는 명령이 시간 한도를 넘겨 뒤로 밀린 사이에
시작해 옛 파일을 읽을 수 있었다 — 복사가 끝난 것을 확인한 다음에 묻는다. 둘 다 다시 물었다.

### 실행 기록 — v0.2.72 (2026-12-23) · 남은 감사 결함을 닫는다 A112–A114·A116·A118–A121

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | PR #273을 머리 `335f870`에 고정해 squash-merge했다(`4d94e88`, 13:07:30 KST). 머지된 트리와 검토한 머리의 차이는 없다 |
| CI·검토 | `335f870`에서 세 작업(ubuntu·windows, Node 20), Cursor Bugbot, 보안 검토가 green이고 지적은 없다. `release-tag-check`를 머지 전에 이 브랜치에서 돌렸다: 새로 고정한 액션 둘은 돌았고, 태그가 없어 마지막 단계만 실패했다(예상대로다) |
| 태그·릴리스 | 태그는 머지 13초 뒤(13:07:43 KST, → `4d94e88`), GitHub 릴리스는 28초 뒤(13:07:58 KST)다. 본문은 태그 파일과 같다(끝의 줄바꿈은 빼고 비교했다). `check-release-tag.mjs`의 답은 "*0.2.72 is tagged and released*"다 |
| 산출물 동일성 | 태그·`origin/main`의 dist blob이 같다: `index.js` `a4a6540`, `hook.js` `36dd417`, `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다) |
| 설치본 갱신 | Claude Code 2.1.357·grok 1.0.116. 마켓플레이스를 갱신한 뒤 `claude plugin update`가 **0.2.71 → 0.2.72**라고 알렸다. 캐시 폴더 시각은 13:08:37 KST다. 캐시 dist 셋이 줄바꿈을 맞추면 태그 blob과 같다 |
| 5a 헤드리스 | `accept-release` 레포 29/29(머지 전 같은 트리), 캐시 29/29 |
| 재현 | 릴리스 노트 표의 다섯 요청을 캐시 번들로 다시 보냈다(버릴 홈, 쿼터 0). 다섯 다 고친 대로다 |

**마지막 칸 — 2026-12-23, 헤드리스 새 세션이 닫았다.** 앞의 셋과 같은 방법이다. 세션(pid 30520)의 시작은 13:08:56.045032 KST로 캐시 폴더(13:08:37.827)보다 뒤이고, 그 직계 MCP
자식(pid 57868, 13:08:56.733016)의 명령줄은 `node …/grok-marketplace/grok/0.2.72/mcp-server/dist/index.js`였다. 도구의 결과는 `serverVersion: 0.2.72`·`ready: true`·
`billing: subscription`이다. Claude 비용은 USD 0.0071이다.

### 실행 기록 — v0.2.71 (2026-12-23) · 위임이 말하는 것이 사실과 같다 A108–A111·A117

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | PR #272를 머리 `5eacf17`에 고정해 squash-merge했다(`1a27f17`, 12:03:42 KST). 머지된 트리와 검토한 머리의 차이는 없다 |
| CI·검토 | `5eacf17`에서 세 작업(ubuntu·windows, Node 20)이 green이다. Bugbot은 앞의 머리에서 셋을 짚어 모두 고쳤고, 이 머리에서 하나를 더 짚었다: `continue`가 도는 동안 시작한 새 실행도 세션을 나눠 쓰는 것으로 센다. 일부러 둔 것이다 — `continue`는 뜬 뒤에야 가장 최근 세션을 고르므로 막 시작한 실행의 세션일 수 있다. 값은 틀리지 않고 덜 말할 뿐이다(PR에 답했다) |
| 태그·릴리스 | 태그는 머지 13초 뒤(12:03:55 KST, → `1a27f17`), GitHub 릴리스는 28초 뒤(12:04:10 KST)다. 본문은 태그 파일과 같다(끝의 줄바꿈은 빼고 비교했다). `check-release-tag.mjs`의 답은 "*0.2.71 is tagged and released*"다 |
| 산출물 동일성 | 태그·`origin/main`의 dist blob이 같다: `index.js` `42e16dd`, `hook.js` `e2dee4b`, `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다) |
| 설치본 갱신 | Claude Code 2.1.356·grok 1.0.116. 마켓플레이스를 갱신한 뒤 `claude plugin update`가 **0.2.70 → 0.2.71**이라고 알렸다. 캐시 폴더 시각은 12:04:54 KST다. 캐시 dist 셋이 줄바꿈을 맞추면 태그 blob과 같다 |
| 5a 헤드리스 | `accept-release` 레포 29/29(머지 전 같은 트리), 캐시 29/29 |

**마지막 칸 — 2026-12-23, 헤드리스 새 세션이 닫았다.** 앞의 둘과 같은 방법이다. 세션(pid 44492)의 시작은 12:05:07.051839 KST로 캐시 폴더(12:04:54.904)보다 뒤이고, 그 직계 MCP
자식(pid 65952, 12:05:07.663697)의 명령줄은 `node …/grok-marketplace/grok/0.2.71/mcp-server/dist/index.js`였다. 도구의 결과는 `serverVersion: 0.2.71`·`ready: true`·
`billing: subscription`이다. Claude 비용은 USD 0.0071이다.

### 실행 기록 — v0.2.70 (2026-12-23) · 호출자가 떠나면 grok도 멈춘다 A106·A107·A115

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | PR #271을 머리 `5e207e8`에 고정해 squash-merge했다(`2aacc60`, 10:17:49 KST). 머지된 트리와 검토한 머리의 차이는 없다 |
| CI·검토 | `5e207e8`에서 세 작업(ubuntu·windows, Node 20)과 Cursor Bugbot이 green이고 지적은 없다 |
| 태그·릴리스 | 태그는 머지 12초 뒤(10:18:01 KST, → `2aacc60`), GitHub 릴리스는 26초 뒤(10:18:15 KST)다. REST 응답의 본문은 태그 파일과 바이트로 같다. `check-release-tag.mjs`의 답은 "*0.2.70 is tagged and released*"다 |
| 산출물 동일성 | 태그·`origin/main`의 dist blob이 같다: `index.js` `6eefe5a`, `hook.js` `7104474`, `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다) |
| 설치본 갱신 | Claude Code 2.1.356·grok 1.0.116. 마켓플레이스 클론의 HEAD가 `2aacc60`이 된 뒤 `claude plugin update`가 **0.2.69 → 0.2.70**이라고 알렸다. 캐시 폴더 시각은 10:19:13 KST다. 캐시 dist 셋이 `git hash-object --path`로 태그 blob과 같다 |
| 5a 헤드리스 | `accept-release` 레포 29/29(머지 전 같은 트리), 캐시 29/29 |
| 진짜 grok의 취소 | 릴리스 노트가 재지 않았다고 남긴 것이다. 캐시 번들로 파일 40개를 하나씩 쓰는 위임을 시작하고, 파일을 쓰는 중에 `notifications/cancelled`를 보냈다(구독 사용량을 조금 썼다). grok이 58 ms 뒤에 사라졌고, 취소 3초 뒤와 11초 뒤의 파일 수가 28로 같다. 이력에 `cancelled` 행이 남았고 서버는 0으로 끝났다 |

**마지막 칸 — 2026-12-23, 헤드리스 새 세션이 닫았다.** v0.2.69와 같은 방법이다. 세션(pid 61516)의 시작은 10:19:18.919849 KST로 캐시 폴더(10:19:13.960)보다 뒤이고, 그 직계 MCP
자식(pid 66588, 10:19:19.866920)의 명령줄은 `node …/grok-marketplace/grok/0.2.70/mcp-server/dist/index.js`였다. 도구의 결과는 `serverVersion: 0.2.70`·`ready: true`·
`billing: subscription`이다. Claude 비용은 USD 0.0065다.

### 실행 기록 — v0.2.69 (2026-12-23) · 서비스 감사의 worktree 결함 A100–A105, Grok 반증 HOLDS·Bugbot 지적 넷 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 감사 보고 뒤 "Grok과 함께 수행해주세요. 머지 권한 승인합니다"라고 했다. PR #270을 머리 `8ab67ff`에 고정해 squash-merge했다(`bdccb12`, 10:02:49 KST). 머지된 트리와 검토한 머리의 차이는 없다 |
| CI·검토 | `8ab67ff`에서 세 작업(ubuntu·windows, Node 20)과 Cursor Bugbot이 green이다. 앞의 두 머리에서 Bugbot이 지적 넷을 냈고, 셋은 맞았다. 넷째는 말한 경로(시간 초과)는 일어나지 않았지만 바깥에서 죽은 git으로 같은 일이 일어나 고쳤다. 처분은 릴리스 노트의 검증 절에 있다 |
| 태그·릴리스 | 태그는 머지 12초 뒤(10:03:01 KST, → `bdccb12`), GitHub 릴리스는 26초 뒤(10:03:15 KST)다. REST 응답의 본문은 태그 파일과 바이트로 같다. `check-release-tag.mjs`의 답은 "*0.2.69 is tagged and released*"다 |
| 산출물 동일성 | 태그·`origin/main`·PR 머리의 dist blob이 같다: `index.js` `cf8f885`, `hook.js` `4288b3e`, `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다) |
| 설치본 갱신 | Claude Code 2.1.356·grok 1.0.116. 마켓플레이스 클론의 HEAD가 `bdccb12`가 된 뒤 `claude plugin update`가 **0.2.68 → 0.2.69**라고 알렸다. 캐시 폴더 시각은 10:04:15 KST다. 캐시 dist 셋이 `git hash-object --path`로 태그 blob과 같다 |
| 5a 헤드리스 | `accept-release` 레포 29/29(머지 전 같은 트리), 캐시 29/29 |
| 배포 번들 재현 | 감사가 결함을 재현한 입력 여섯을 캐시 번들에 다시 보냈다(쿼터 0). 모두 릴리스 노트의 표와 같다 |

**마지막 칸 — 2026-12-23, 헤드리스 새 세션이 닫았다.** v0.2.68과 같은 방법이다(`claude -p`, 2.1.356, `claude-haiku-5-5`). 세션(pid 40072)의 시작은 10:04:50.081541 KST로 캐시
폴더보다 뒤이고, 그 직계 MCP 자식(pid 55376, 10:04:50.782725)의 명령줄은 `node …/grok-marketplace/grok/0.2.69/mcp-server/dist/index.js`였다. 도구의 결과는 `serverVersion: 0.2.69`·
`ready: true`·`billing: subscription`이다. Claude 비용은 USD 0.0070이다.

### 실행 기록 — v0.2.68 (2026-12-23) · 전체 코드 감사가 연 A91–A97, Grok 반증 3회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 감사 뒤 "네 Grok과 함께 작업을 수행하길 원합니다. 머지 및 릴리즈 권한 승인합니다."라고 했다. 배포 파일을 바꾸지 않는 PR #267(A98·A99, 테스트 빈틈)을 먼저 머지했고(`d3c42df`, 머리의 트리와 같다), PR #268을 머리에 고정해 squash-merge했다(`7502774`, 02:19:15 KST). 머지된 트리 `fbb60d1…`은 검토한 머리의 트리와 같다 — git으로도 GitHub REST로도 |
| CI·검토 | PR #268 머리에서 세 작업(ubuntu·windows, 필수가 아닌 Node 20)이 green, Cursor Bugbot과 Security Reviewer가 pass이고 지적은 없었다 |
| Grok 반증 | 정적 분석, 파일을 그대로, 주장 하나씩. 자기점검 주장(A93)은 3회차에 HOLDS, 커맨드 문서(A91·A96·A97)는 2회차에 HOLDS였다. worktree(A92·A95)·`keepsHead`(A94)·정리 묶음은 마지막 회차에서 동작 주장이 모두 맞고 주석만 틀렸다 — 고친 주석 셋은 3회차가 다시 읽었고, stderr 꼬리 상수와 `routing.ts`는 다시 묻지 않았다. 처분은 릴리스 노트의 검증 절에 있다 |
| 변이 | 고친 곳마다 심은 변이 14개가 모두 잡혔고 변이 없는 기준선은 통과했다. 처음에는 `remove`의 `dirty` 판정 하나가 살아남아 테스트를 더했다 |
| 태그·릴리스 | `v0.2.68` 태그는 머지 13초 뒤(02:19:28 KST, → `7502774`), GitHub 릴리스는 27초 뒤(02:19:42 KST)다. REST 응답의 본문은 태그 파일과 바이트로 같다. `scripts/check-release-tag.mjs`의 답은 "*0.2.68 is tagged and released*"다 |
| 산출물 동일성 | 태그·`origin/main`의 dist blob이 같다: `index.js` `c84e2e3`, `hook.js` `617a503`, `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다) |
| 설치본 갱신 | Claude Code 2.1.355·grok 1.0.116. 마켓플레이스 클론의 HEAD가 `7502774`가 된 뒤 `claude plugin update`가 **0.2.67 → 0.2.68**이라고 알렸다. 캐시 폴더 시각은 02:20:33 KST다 |
| 캐시 바이트 신원 | 캐시 dist 셋이 `git hash-object --path`로 태그 blob과 같다. 원바이트는 CR만큼 길다(`index.js` 1,156,730, CR 27,973) |
| 5a 헤드리스 | `accept-release` 레포 29/29, 캐시 29/29(`serverVersion=0.2.68`, 두 프로토콜 계열) |
| 배포 번들 재현 | 릴리스 노트 "잰 것"의 입력을 캐시 번들에 다시 보냈다(쿼터 0). A92의 `diff`·`remove`, A95, A94의 셋 모두 노트의 표와 같다 |

**마지막 칸 — 2026-12-23, 헤드리스 새 세션이 닫았다.** v0.2.67과 같은 방법으로 `claude -p`를 띄웠다(Claude Code 2.1.355, `claude-haiku-5-5`, 허용 도구는
`grok_build_status` 하나). 세션 자신(pid 52184)의 시작은 `Win32_Process`로 02:21:05.041125 KST — 캐시 폴더보다 뒤다. 그 직계 MCP 자식(pid 64324, 02:21:06.202252)의 명령줄은
`node …/grok-marketplace/grok/0.2.68/mcp-server/dist/index.js`였다. 도구의 원래 결과는 `serverVersion: 0.2.68`·`ready: true`·`billing: subscription`이고, Claude Code의 디버그 로그도
그 연결을 버전 0.2.68, `protocolEra: modern`(2026-07-28)으로 적었다. Claude 비용은 USD 0.0072다.

### 실행 기록 — v0.2.67 (2026-12-22) · `/grok:route`의 승인 관문과 사전 확인 거절의 `blocked`(A89·A90 — 오너가 승인한 Claude·Grok 합의안), Grok 반증 9회차·Bugbot 지적 넷 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 같은 날 머지·릴리스 권한을 줬다("머지 및 릴리즈 권한 승인합니다."). PR #265 머리 `78939bc`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge했다(`1546b85`, 2026-12-22 22:11:34 KST — PR의 `mergedAt`). `1546b85`의 트리 `f587980e…`은 `78939bc`의 트리와 같다. git으로도, GitHub REST(`commits/main`의 `commit.tree.sha`)로도 같다. squash 커밋의 본문은 준비한 파일이다 |
| CI | `78939bc`에서 세 작업이 green이다(ubuntu·windows와, 필수가 아닌 Node 20). Cursor Bugbot은 앞의 네 머리에 Medium 지적을 하나씩 남겼고 넷 다 맞았다(처분은 릴리스 노트의 검증 절). 다섯째 머리 `78939bc`에서는 pass였고 새 지적은 없었다. Security Reviewer는 첫 머리에서 pass였다. 머지 커밋 `1546b85`도 세 작업 green이다 |
| 태그·릴리스 | 머지 21초 뒤 `v0.2.67` 태그를 달았다(annotated — tagger 시각 22:11:55 KST, → `1546b85`). GitHub 릴리스는 머지 59초 뒤 올라갔다(Latest — `releases/latest`가 `v0.2.67`, draft·prerelease 아님, `published_at` 22:12:33 KST). 본문은 태그 안의 LF 원본을 임시 파일로 꺼내 올렸다. REST 응답의 본문은 태그 파일과 문자 단위로 같다(8,331자, CR 0, 맨 `#숫자` 0 — `--jq` 출력은 끝에 줄바꿈 하나를 더하니 바이트로 비교하지 말 것). `scripts/check-release-tag.mjs`의 답은 "*0.2.67 is tagged and released*"다. `release tag check` 워크플로를 손으로 돌려 success였고(run 51067513657), 머지 커밋에 "*declared version is tagged and released*" check가 success다 |
| 산출물 동일성 | 태그·`origin/main`·PR 머리의 dist blob이 같다: `index.js` `73df9a4`, `hook.js` `1551034`, `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다). v0.2.66에 비해 dist에서 바뀐 것은 버전 폴백, `RECORD_SIGNALS` 문장, 거절 객체뿐이다. 첫 커밋 뒤의 네 커밋은 명령·스킬·문서·테스트만 바꿨고, 매번 다시 빌드해도 dist가 그대로였다 |
| 설치본 갱신 | Claude Code 2.1.354·grok 1.0.116(최신 — `update --check`). `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 태그 커밋 `1546b85`로 올렸다. 이어서 `claude plugin update grok@grok-marketplace`가 **0.2.66 → 0.2.67**이라고 알렸다. 캐시 `0.2.67/` 폴더 시각은 22:13:55 KST다 |
| 캐시 바이트 신원 | 캐시 dist는 태그 blob과 같다. `git hash-object --path`로도, 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)으로도 세 파일 모두 위 blob이다. 원바이트는 CR 수만큼 길다: `index.js` 1,155,771(CR 27,978), `hook.js` 17,012(CR 346), `THIRD_PARTY_NOTICES.md` 35,790(CR 663) |
| 5a 헤드리스 | `accept-release` 레포 29/29(머지된 것과 dist가 같은 빌드), 캐시 29/29(`serverVersion=0.2.67`, 두 프로토콜 계열, 채점한 번들은 `…\grok\0.2.67`) |
| 배포 번들 재현 — A90 | 캐시의 `mcpcall.mjs`로 캐시 번들을 몰았다. 쿼터 0이다: 버릴 빈 홈, 빈 작업 폴더, API 키 변수를 지웠다. 결과:<br>• 구독, 빈 `GROK_HOME`, delegate → `status: "blocked"`, `not_logged_in`, `mode`·`billing` `subscription`. 문장은 v0.2.66과 같다.<br>• api, 키 없음, plan → `blocked`, `no_api_key`, `api`·`metered_api`.<br>• grok을 `PATH`에서 뺀 verify(api)와 delegate(구독) → `blocked`, `grok_not_installed`, 각 모드의 `billing`.<br>작업 폴더와 홈은 끝까지 비어 있었다. 하네스 메모: 처음에는 `GROK_BIN_DIR`만 빈 폴더로 두었는데, grok이 `PATH`(`~/.grok/bin`)에 남아 있어 그 경우가 `no_api_key`로 나왔다. `GROK_BIN_DIR`은 찾을 곳을 더할 뿐 `PATH`를 지우지 않는다(`env.ts`) |
| 배포 번들 재현 — A89 | 설치본으로 헤드리스 `/grok:route` 한 번(`--plugin-dir` 없이, 구독, 절대 경로의 빈 `GROK_HOME`, 머지 전 측정과 같은 프로젝트·과제·허용 도구). init의 플러그인은 `…\grok\0.2.67`(0.2.67)이다. route 결과는 `requiresHumanGateBeforeDelegate: true`·`plan_then_grok`였다. `grok_build_plan`·`grok_cli` 호출은 없었다. 답은 `grok_build_plan`(또는 `/grok:plan`)을 다음 단계로 이름 대고, 과금되는 실제 실행이며(중앙값 약 300초) 파일을 건드리지 않는다는 보장이 없다고 말한 뒤 물었다. 홈과 프로젝트는 그대로였다. Claude 비용은 USD 0.34다. 머지 전 측정(릴리스 노트 "잰 것")은 브랜치의 작업 트리로 쟀고, 그 뒤 Grok 반증이 스킬 2단계에 "처음 맞는 것을 쓴다"와 `blocked` 문장을 더했다 — 이 실행이 나간 파일로 다시 잰 것이다 |
| 독립 재도출 | 머지·트리는 git과 GitHub REST 둘로, 바이트는 `git hash-object`와 따로 짠 blob 계산 둘로, 버전은 도구의 응답과 Claude Code 자신의 디버그 로그 둘로(아래) 확인했다. 머지 전 검토는 Grok 반증 9회차(정적 분석, `effort: low`, 판정 파일을 디스크에서 확인)와 Cursor Bugbot 지적 넷이었고, 처분은 릴리스 노트의 검증 절과 PR #265 본문에 있다 |

**마지막 칸 — 2026-12-22, 헤드리스 새 세션이 닫았다(`serverVersion`·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.67 캐시 폴더 22:13:55 KST) 뒤 새 세션을
`claude -p`로 띄웠다(Claude Code 2.1.354, 모델 haiku — init 기록은 `claude-haiku-5-5`). 띄우는 방법은 v0.2.66 수락과 같다:
- 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지웠다.
- 자동 갱신을 껐다(`DISABLE_AUTOUPDATER=1`).
- 버릴 git 저장소(빈 커밋 하나)에서 띄웠다.
- 허용한 도구는 `grok_build_status` 하나였고, 세션은 그것을 한 번 불렀다.

그 세션에서 잰 것:
- 도구의 원래 결과(stream-json): `serverVersion: 0.2.67`·`ready: true`·`billing: subscription`. 세션의 답도 "0.2.67"이었다.
- init 기록은 `plugin:grok:grok-build`를 `connected`로, 플러그인 경로를 `…\grok\0.2.67`로 적었다.
- Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.67"}`·`"protocolEra":"modern"`·`"negotiatedProtocolVersion":"2026-07-28"`로 적었다.
- 세션 자신(claude.exe, pid 58488)의 시작 시각은 `Win32_Process`의 `CreationDate` 22:15:18.334301 KST다. 세션이 도는 동안 매번 폴링했고 모두 같은 값이었다.
- 그 세션의 직계 MCP 자식(pid 10672, 22:15:19.335921 시작)의 명령줄은 `node …/.claude/plugins/cache/grok-marketplace/grok/0.2.67/mcp-server/dist/index.js`였다(홈 경로는 줄였다).
- 세션이 끝난 뒤 세션과 그 자식은 하나도 남지 않았다. Claude 비용은 USD 0.0071이다.

감시 스크립트는 이 세션이 다시 짰다(세션 스크래치 — v0.2.66의 것은 그 세션 스크래치와 함께 사라졌다). 이 기록을 쓴 세션은 갱신 전에 시작했다.

### 실행 기록 — v0.2.66 (2026-12-22) · 미디어 도구 기본 끔·`allow_media`(§4 J — 오너 승인 설계), 변이 바닥·Grok 반증 둘 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 같은 날 머지·릴리스 권한을 줬다("머지및 릴리즈 권한을 승인합니다."). PR #261은 #260 위에 쌓여 있었다. #260이 머지된 뒤 `git rebase --onto`로 `main` 위에 옮겼는데, 트리는 옮기기 전 머리(`d805355`)와 같았다(`git diff`가 비었다). 그다음 base를 `main`으로 바꾸고 `--force-with-lease`로 올렸다. 머리 `c100f12`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge했다(`71c7374`, 2026-12-22 07:44:51 KST — PR의 `mergedAt`). `71c7374`의 트리 `f545d9f1…`은 `c100f12`의 트리와 같다. git으로도, GitHub REST(`commits/main`의 `commit.tree.sha`)로도 같다. squash 커밋의 본문은 준비한 파일(`--body-file`)이다 |
| CI | `c100f12`에서 세 작업이 green이다(ubuntu·windows와, 필수가 아닌 Node 20). CI는 `main`으로 가는 PR에서만 돌아서 쌓여 있던 동안은 돌지 않았다. Cursor Bugbot과 Security Reviewer는 첫 머리 `eb45d4b`에서 pass였고 지적은 없었다. 옮긴 머리에서 Bugbot은 skipping이었다. 머지 커밋 `71c7374`도 세 작업 green이다 |
| 태그·릴리스 | 머지 25초 뒤 `v0.2.66` 태그를 달았다(annotated — tagger 시각 07:45:16 KST, → `71c7374`). GitHub 릴리스는 머지 38초 뒤 올라갔다(Latest — `releases/latest`가 `v0.2.66`, draft·prerelease 아님, `published_at` 07:45:29 KST). 본문은 태그 안의 LF 원본을 임시 파일로 꺼내 올렸다. REST 응답의 본문은 태그 파일과 문자 단위로 같다(4,951자, CR 0, 맨 `#숫자` 0). `scripts/check-release-tag.mjs`의 답은 "*0.2.66 is tagged and released*"다. `release tag check` 워크플로를 손으로 돌려 success였고(run 50918386843), 머지 커밋에 "*declared version is tagged and released*" check가 success다 |
| 산출물 동일성 | 태그·`origin/main`·PR 머리의 dist blob이 같다: `index.js` `bf6f7ff`, `hook.js` `f180c65`, `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다). 범프 커밋이 dist에서 바꾼 것은 버전 폴백 한 줄뿐이다 |
| 설치본 갱신 | Claude Code 2.1.354·grok 1.0.116(최신 — `update --check`). `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 태그 커밋 `71c7374`로 올렸다. 이어서 `claude plugin update grok@grok-marketplace`가 **0.2.65 → 0.2.66**이라고 알렸다. 캐시 `0.2.66/` 폴더 시각은 07:46:24 KST다 |
| 캐시 바이트 신원 | 캐시 dist는 **태그 blob**과 같다. `git hash-object --path`로도, 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)으로도 세 파일 모두 위 blob이다. 원바이트는 CR 수만큼 길다: `index.js` 1,155,641(CR 27,972), `hook.js` 17,012(CR 346), `THIRD_PARTY_NOTICES.md` 35,790(CR 663) |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(머지 전 마지막 빌드), 캐시 **29/29**(`serverVersion=0.2.66`, 두 프로토콜 계열, 채점한 번들은 `…\grok\0.2.66`) |
| 배포 번들 재현 | `npm run probe:media`를 캐시의 `mcpcall.mjs`로 돌려(`--mcpcall`, 진짜 grok 1.0.116, 버릴 홈, 합성 인증, 첫 턴에 `image_gen`을 지시하는 루프백 가짜 모델, 쿼터 0) 종료 0이었다. 결과:<br>• delegate·verify — 도구 23개 제시, 미디어 0개, 강제한 `image_gen`은 "*Tool not found*".<br>• plan — 19개 제시, 미디어·예약 도구 0개.<br>• `allow_media` delegate·verify — 25개 제시, `image_gen`·`image_edit` 둘만. `image_gen`은 실행을 시도했고("*No API key is set for <루프백>*"), `mediaFiles` []와 이미지 문장이 실렸다.<br>머지 전 마지막 빌드의 결과와 같다. v0.2.64 번들은 같은 프로브에서 종료 1이었다(릴리스 노트). v0.2.65의 timeout 경우도 이 캐시 번들에서 다시 쳤다: verify 25초 → `timeout`, "*timeout_ms를 900000(900초) 이상으로*", 모델 POST 둘은 답을 받지 못했다 |
| 독립 재도출 | 머지·트리는 git과 GitHub REST 둘로, 바이트는 `git hash-object`와 따로 짠 blob 계산 둘로, 버전은 도구의 응답과 Claude Code 자신의 디버그 로그 둘로 확인했다. 머지 전 검토는 세 가지였다: 변이 바닥(19개 모두 잡힘), Grok 반증 둘(정적 분석, `effort: low`, argv·결과 모두 HOLDS — 각 1회차는 내 발췌가 모자라 UNDETERMINED·FAILS였다), 실제 쿼터의 이미지 한 장(⑧). 처분은 릴리스 노트의 검증 절과 PR #261 본문에 있다 |

**마지막 칸 — 2026-12-22, 헤드리스 새 세션이 닫았다(`serverVersion`·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.66 캐시 폴더 07:46:24 KST) 뒤 새 세션을
`claude -p`로 띄웠다(Claude Code 2.1.354, 모델 haiku — init 기록은 `claude-haiku-5-5`). 띄우는 방법은 v0.2.64 수락과 같다:
- 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지웠다.
- 자동 갱신을 껐다(`DISABLE_AUTOUPDATER=1`).
- 버릴 git 저장소(빈 커밋 하나)에서 띄웠다.
- 허용한 도구는 `grok_build_status` 하나였고, 세션은 그것을 한 번 불렀다.

그 세션에서 잰 것:
- 도구의 원래 결과(stream-json): `serverVersion: 0.2.66`·`ready: true`·`billing: subscription`. 세션의 답도 "0.2.66"이었다.
- init 기록은 `plugin:grok:grok-build`를 `connected`로 적었다.
- Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.66"}`·`"protocolEra":"modern"`·`"negotiatedProtocolVersion":"2026-07-28"`로 적었다.
- 세션 자신(claude.exe, pid 50988)의 시작 시각은 `Win32_Process`의 `CreationDate` 07:47:34.438998 KST다. 세션이 도는 동안 두 번 폴링했고 두 번 다 같은 값이었다.
- 그 세션의 직계 MCP 자식(pid 38052, 07:47:35.428914 시작)의 명령줄은 `node …/.claude/plugins/cache/grok-marketplace/grok/0.2.66/mcp-server/dist/index.js`였다(홈 경로는 줄였다).
- 세션이 끝난 뒤 세션과 그 자식은 하나도 남지 않았다. Claude 비용은 USD 0.0074다.

감시 스크립트는 이 세션이 짰다(세션 스크래치). 이 기록을 쓴 세션은 갱신 전에 시작했다.

### 실행 기록 — v0.2.65 (2026-12-22) · 위임의 시간 예산(§4 J — 오너 목표), 변이 바닥·Grok 반증 둘 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 시간제한을 늘리라는 목표를 준 뒤(2026-12-21), 2026-12-22에 머지·릴리스 권한을 줬다("머지및 릴리즈 권한을 승인합니다."). PR #260 머리 `79f8252`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge했다(`e0b1877`, 2026-12-22 07:40:05 KST — PR의 `mergedAt`). `e0b1877`의 트리 `68076f20…`은 `79f8252`의 트리와 같다. git으로도, GitHub REST(`commits/e0b1877`의 `commit.tree.sha`)로도 같다. squash 커밋의 본문은 준비한 파일이다 |
| CI | `79f8252`에서 세 작업이 green이다(ubuntu·windows와, 필수가 아닌 Node 20). Cursor Bugbot과 Security Reviewer는 pass였고 리뷰 지적은 없었다. 머지 커밋 `e0b1877`도 세 작업 green이다 |
| 태그·릴리스 | 머지 29초 뒤 `v0.2.65` 태그를 달았다(annotated — tagger 시각 07:40:34 KST, → `e0b1877`). GitHub 릴리스는 머지 42초 뒤 올라갔다(`published_at` 07:40:47 KST, draft·prerelease 아님, 그때 Latest). 본문은 태그 안의 LF 원본이다. REST 응답의 본문은 태그 파일과 문자 단위로 같다(3,535자, CR 0, 맨 `#숫자` 0). `scripts/check-release-tag.mjs`의 답은 "*0.2.65 is tagged and released*"다 |
| 산출물 동일성 | 태그·`origin/main`·PR 머리의 dist blob이 같다: `index.js` `73d34fb`, `hook.js` `cd02141`, `THIRD_PARTY_NOTICES.md` `4f8df65` |
| 설치본 갱신 | Claude Code 2.1.354·grok 1.0.116. 마켓플레이스 갱신이 클론의 HEAD를 `e0b1877`로 올렸다. 이어서 `claude plugin update`가 **0.2.64 → 0.2.65**라고 알렸다. 캐시 `0.2.65/` 폴더 시각은 07:42:15 KST다 |
| 캐시 바이트 신원 | 캐시 dist는 **태그 blob**과 같다. `git hash-object --path`로도, 따로 짠 blob-id 계산으로도 세 파일 모두 위 blob이다. `index.js`는 1,150,633바이트(CR 27,934)다 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(머지 전 마지막 빌드), 캐시 **29/29**(`serverVersion=0.2.65`, 채점한 번들은 `…\grok\0.2.65`) |
| 배포 번들 재현 | 캐시의 `mcpcall.mjs`로 캐시 번들을 몰았다(진짜 grok 1.0.116, 버릴 홈, 합성 인증, POST에 답하지 않는 루프백, 쿼터 0). 결과:<br>• verify 25초 → `timeout`, "*① … timeout_ms를 900000(900초) 이상으로 …*".<br>• plan 25초 → `timeout`, 1200000.<br>• 두 응답 모두 "늘리기보다"는 0이다.<br>PR 머리의 같은 경우와 같다. v0.2.64 번들은 같은 경우에 "*예산을 늘리기보다 나누는 편이*"라고 했다 |
| 마지막 칸 | 따로 재지 않았다. 4분 뒤 v0.2.66으로 갱신했고(캐시 폴더 07:46:24 KST), 새 세션 검사는 위 v0.2.66 기록이 했다 |
| 독립 재도출 | 머지·트리는 git과 REST 둘로, 바이트는 두 blob 계산으로 확인했다. 머지 전 검토는 둘이었다: 변이 바닥(13개 모두 잡힘), Grok 반증 둘(연결 여섯 경로, 문장 분기와 경계 — 모두 HOLDS). 처분은 릴리스 노트와 PR #260 본문에 있다 |

### 실행 기록 — v0.2.64 (2026-12-21) · timeout의 `partial`·`filesWritten`과 크기 안내(§4 J — 오너 승인 설계), 변이 바닥·Grok 반증·PR 리뷰 두 차례 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 설계 제안을 승인하며 머지 권한을 줬다("네 제안내용을 승인합니다. Grok과 함께 후속작업을 수행해주세요. 머지 권한을 승인합니다."). PR #258(커밋 여덟 — 마지막 `58cd145`)을 머리에 고정해(`--match-head-commit`, 전체 SHA — 짧은 SHA는 GraphQL이 거절했다) squash-merge했다(`feae58c`, 2026-12-21 22:52:32 KST — PR의 `mergedAt`). `feae58c`의 트리(`43b5a0c7…`) = `58cd145`의 트리다 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같다. squash 커밋의 본문은 준비한 파일(`--body-file`)이다 |
| CI | `58cd145`에서 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 Cursor Bugbot pass. 첫 머리(`a8f6243`)와 둘째(`932a3ba`)에서 Bugbot이 하나씩 짚었다 — 드라이브 경로(`C:\…\verdict.md`가 콜론에서 끊겨 기록이 보여 주는 쓰기를 경고), 그리고 그 수정이 낳은 회귀(`~alice/…`). 둘 다 실패하는 테스트로 먼저 재현하고 고쳐 스레드에 답했다. 머지 커밋 `feae58c`도 세 작업 green이다 |
| 태그·릴리스 | 머지 51초 뒤 `v0.2.64`(annotated — tagger 시각 22:53:23 KST, → `feae58c`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.64`, draft·prerelease 아님, `published_at` 22:53:36 KST — 머지 64초 뒤). 본문은 태그 안의 LF 원본을 임시 파일로 꺼내 올렸다 — REST 응답의 본문이 태그 파일과 문자 단위로 같다(7,088자, CR 0; `gh … --jq .body` 사본은 jq의 줄바꿈 하나만큼 길었다). 노트의 맨 `#숫자`는 0이다. `scripts/check-release-tag.mjs`는 "*0.2.64 is tagged and released*", `release tag check` 워크플로를 손으로 돌려 success(run 50816350460), 머지 커밋에 "*declared version is tagged and released*" check가 success다 |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `5df4098`, `hook.js` `3766016`(버전 폴백 한 줄), `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다). PR 머리의 dist는 머지 전 마지막 빌드를 그대로 커밋한 것이고, 그 앞의 `npm ci` 뒤 빌드는 잰 번들과 sha256이 같았다 |
| 설치본 갱신 | Claude Code 2.1.353·grok 1.0.116: `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 태그 커밋 `feae58c`로 올렸다 → `claude plugin update grok@grok-marketplace`가 **0.2.63 → 0.2.64**라고 알렸다(이 머신의 캐시에는 0.2.60·0.2.62·0.2.63·0.2.64 폴더가 있다). 캐시 `0.2.64/` 폴더 시각 22:54:47 KST |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,149,200(CR 27,923), `hook.js` 17,012(CR 346), `THIRD_PARTY_NOTICES.md` 35,790(CR 663) |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(머지 전 마지막 빌드) · 캐시 **29/29**(`serverVersion=0.2.64`, 두 프로토콜 계열, 채점한 번들은 `…\grok\0.2.64`) |
| 배포 번들 재현 | 캐시 번들(`…/grok/0.2.64/mcp-server/dist/index.js`)을 그 경로 그대로 띄워 릴리스 노트의 경우 넷을 쳤다(진짜 grok 1.0.116, 버릴 홈, 합성 인증, Responses 형식의 루프백 가짜 모델, 쿼터 0). git 밖 verify timeout: `partial`(도구 호출 2, 마지막 메시지, 추론 끝 4,028자)과 `filesWritten` [notes.md], `filesChanged` []. git 안 delegate timeout: `filesChanged`·`filesWritten` 모두 [notes.md], `committed: false`. git 밖에서 쓴 verify: `filesWritten` [verdict.md]와 git 안내. 쓰지 않고 썼다고 한 verify: `filesWritten` []와 자기점검 경고. 머지 전 마지막 빌드의 같은 경우 넷과 같고, v0.2.63 번들은 같은 경우에 `filesChanged` []와 옛 문구뿐이었다 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로, 바이트는 `git hash-object`와 따로 짠 blob 계산으로, 버전은 도구의 응답과 Claude Code 자신의 디버그 로그로 확인했다. 머지 전 검토는 변이 바닥(29개 중 동치 하나를 뺀 28개, PR 리뷰 수정의 5·6개 모두), Grok 반증 다섯(정적 분석, `effort: low`, 모두 HOLDS — 읽기·자기점검·연결 셋, 리뷰 수정 둘)과 실제 쿼터 한 번(git 밖 verify — `filesWritten` [verdict.md])이었다. 처분은 릴리스 노트의 검증 절과 PR #258 본문에 있다 |

**마지막 칸 — 2026-12-21, 헤드리스 새 세션이 닫았다(`serverVersion`·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.64 캐시 폴더 22:54:47 KST) 뒤 새 세션을
`claude -p`로 띄웠다(Claude Code 2.1.353, 모델 haiku — init 기록은 `claude-haiku-5-5`). v0.2.63 수락과 같이 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·
`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄웠고, 그 세션이
`grok_build_status`를 한 번 불렀다(허용 도구는 그것 하나). 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.64`·`ready: true`·
`billing: subscription`이었고 세션의 답도 "0.2.64"였다. init 기록은 `plugin:grok:grok-build`를 `connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는
그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.64"}`·`"protocolEra":"modern"`·`"negotiatedProtocolVersion":"2026-07-28"`로 적었다. 세션
자신(claude.exe, pid 52628)의 시작 시각은 `Win32_Process`의 `CreationDate` 22:56:27.235879 KST다 — 세션이 도는 동안 네 번 폴링해 모두 같은 값이었다. 그 세션의
직계 MCP 자식(pid 8524, 22:56:28.322571 시작)의 명령줄은 `node …/.claude/plugins/cache/grok-marketplace/grok/0.2.64/mcp-server/dist/index.js`였다(홈 경로는
줄였다). 세션과 그 자식은 끝난 뒤 하나도 남지 않았다. Claude 비용은 USD 0.0075다. 감시 스크립트는 이 세션이 짰다(세션 스크래치). 이 기록을 쓴 세션은 갱신 전에 시작했다.

### 실행 기록 — v0.2.63 (2026-12-21) · 429 안내(§4 J — 새 기능), 독립 리뷰 두 차례와 Grok 반증 세 회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 같은 날 후속 작업을 Grok과 함께 하라며 머지 권한을 줬고("후속작업을 Grok과 함께 수행을 해주세요. 머지 권한을 승인합니다."), 그 작업 중의 429를 두고 "Add guidance like 402 (Recommended)"를 골랐다(§4 J). PR #255(커밋 하나 — `b9cd494`)를 머리에 고정해(`--match-head-commit`, 전체 SHA) squash-merge했다(`eb0cabb`, 2026-12-21 16:35:14 KST — PR의 `mergedAt`). `eb0cabb`의 트리(`dd921f06…`) = `b9cd494`의 트리다 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같다. squash 커밋의 본문은 준비한 파일(`--body-file`)이다 |
| CI | `b9cd494`에서 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 Cursor Bugbot·Security Reviewer pass, 인라인·대화 댓글과 리뷰 0. 머지 커밋 `eb0cabb`도 세 작업 green이다(run 50752504437) |
| 태그·릴리스 | 머지 18초 뒤 `v0.2.63`(annotated — tagger 시각 16:35:32 KST, → `eb0cabb`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.63`, draft·prerelease 아님, `published_at` 16:35:46 KST — 머지 32초 뒤). 본문은 태그 안의 LF 원본(`git show v0.2.63:docs/releases/v0.2.63.md`)을 임시 파일로 꺼내 올렸다 — REST 응답의 본문이 태그 파일과 문자 단위로 같다(8,412자, CR 0). `gh … -q .body`로 받은 사본은 jq가 끝에 붙인 줄바꿈 하나만큼 길었다 — 원래 JSON으로 다시 비교했다. 노트의 맨 `#숫자`는 0이다(`handoff-version.test.ts`). `scripts/check-release-tag.mjs`는 "*0.2.63 is tagged and released*", `release tag check` 워크플로를 손으로 돌려 success(run 50753198046), 머지 커밋에 "*declared version is tagged and released*" check가 success다 |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `d6fbccc`, `hook.js` `0fb4403`(버전 폴백 한 줄만 바뀌었다), `THIRD_PARTY_NOTICES.md` `4f8df65`(바뀌지 않았다). PR 머리의 dist는 머지 전 마지막 빌드(`npm ci` 뒤)를 그대로 커밋한 것이고, 독립 리뷰어도 소스에서 다시 빌드해 바이트가 같음을 두 번 확인했다 |
| 설치본 갱신 | Claude Code 2.1.353·grok 1.0.116: `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 태그 커밋 `eb0cabb`로 올렸다 → `claude plugin update grok@grok-marketplace`가 **0.2.62 → 0.2.63**이라고 알렸다(이 머신의 캐시에는 0.2.60·0.2.62·0.2.63 폴더가 있다). 캐시 `0.2.63/` 생성 16:36:55.261 KST(`birthtime`) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,131,937(CR 27,563), `hook.js` 17,012(CR 346), `THIRD_PARTY_NOTICES.md` 35,790(CR 663) |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(머지 전 마지막 빌드 — `serverVersion=0.2.63`, 두 프로토콜 계열) · 캐시 **29/29**(`serverVersion=0.2.63`, 채점한 번들은 `…\grok\0.2.63`) |
| 배포 번들 재현 | 캐시 안의 `.claude/tools/mcpcall.mjs`(제 옆의 캐시 번들을 띄운다)로 릴리스 노트의 경우 13번을 쳤다(진짜 grok 1.0.116, 버릴 홈, 합성 세션, 주 턴에만 429로 답하는 루프백, 쿼터 0 — capacity: 위임·plan·verify·`grok_cli`·api 모드 위임·설정 키 위임; JSON이 아닌 본문: 위임·`grok_cli`·api 모드 `grok_cli`; "Too many requests"·404: 위임·`grok_cli`). capacity는 모두 `rateLimited: true`와 "요청을 받은 모델 API가 용량을 넘어 … 몇 분 기다린 뒤에", JSON이 아닌 본문은 일반 머리와 시간을 대지 않는 문장, api 모드는 종량제를 말하지 않고, 설정 키 실행에는 `RATE_LIMIT_CAVEAT_NOTE`가 붙었다. "Too many requests"와 404는 grok의 원문 그대로다. 머지 전 마지막 빌드의 같은 경우 12쌍과 status·`rateLimited`·billing·`message`가 모두 같았다. 주 턴 요청은 429마다 넷, 404마다 셋이었고 남은 grok 프로세스는 0이다 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 버전은 도구의 응답과 Claude Code 자신의 디버그 로그로 확인했다. 머지 전 검토는 독립 리뷰 두 차례(첫 차례 BLOCKER·MAJOR 0, MINOR 3·NIT 6 모두 반영; 다시 보기 아홉 모두 해결, 새 NIT 둘 반영)와 Grok 반증 세 회차였다(정적 분석, `effort: low`). 1회차 FAILS는 어느 호출도 넘기지 않는 입력(날 stdout) 위의 판정이었다 — 내 프롬프트의 말이 틀렸고, 호출 지점을 그대로 준 2회차는 HOLDS(여섯 행), 마지막 문구를 판정한 3회차는 HOLDS(다섯 주장)였다. 변이 33개는 모두 잡혔다. 처분은 릴리스 노트의 검증 절과 PR #255 본문에 있다 |

**마지막 칸 — 2026-12-21, 헤드리스 새 세션이 닫았다(`serverVersion`·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.63 캐시 폴더 생성 16:36:55.261 KST) 뒤 새 세션을
`claude -p`로 띄웠다(Claude Code 2.1.353, 모델 haiku — init 기록은 `claude-haiku-5-5`). v0.2.62 수락과 같이 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·
`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄웠고, 그 세션이
`grok_build_status`를 한 번 불렀다(그 앞의 `ToolSearch`는 도구 정의를 불러온 것이다). 429 경로는 위 "배포 번들 재현" 칸이 캐시 번들로 쳤으므로 grok 턴은 돌리지
않았다. 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.63`·`ready: true`·`billing: subscription`이었다. init 기록은 `plugin:grok:grok-build`를
`connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.63"}`·
`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`로 적었다. 세션 자신(claude.exe, pid 40484)의 시작 시각은 `Win32_Process`의 `CreationDate`
16:39:47.470116 KST다 — 세션이 도는 동안 두 번 폴링해 두 번 같은 값이었다. 그 세션의 직계 MCP 자식(pid 25448, 16:39:49.117888 시작 — 첫 폴링에서 봤고, 둘째
폴링 때는 이미 끝났다)의 명령줄은 `node …/.claude/plugins/cache/grok-marketplace/grok/0.2.63/mcp-server/dist/index.js`였다(홈 경로는 줄였다). 세션과 그
자식은 끝난 뒤 하나도 남지 않았다. Claude 비용은 USD 0.0075다. 감시와 stream 판독기는 이 세션이 v0.2.62 수락과 같은 방식으로 짰다(세션 스크래치). 이 기록을
쓴 세션은 갱신 전에 시작했다.

### 실행 기록 — v0.2.62 (2026-12-21) · A88(grok 1.0.116의 `--fork`), 계약 차이 작업과 Grok 반증 두 회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 grok 1.0.116 계약 차이 작업을 PR·머지·새 릴리스까지 맡겼다(2026-12-21 — "Grok과 함께 계약 차이 작업도 진행해주세요", 머지·릴리스 권한은 같은 날 앞서 줬다). PR #252(커밋 하나 — `503cc22`)를 머리에 고정해(`--match-head-commit`, 전체 SHA) squash-merge했다(`ec8f699`, 2026-12-21 14:46:05 KST — PR의 `mergedAt`). `ec8f699`의 트리(`063455ab…`) = `503cc22`의 트리다 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `a9901f9`이다. squash 커밋의 본문은 준비한 파일(`--body-file`)이다 |
| CI | `503cc22`에서 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 Cursor Bugbot·Security Reviewer pass, 인라인·대화 댓글 0. 머지 커밋 `ec8f699`도 세 작업 green이다(run 50737741110) |
| 태그·릴리스 | 머지 20초 뒤 `v0.2.62`(annotated — tagger 시각 14:46:25 KST, → `ec8f699`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.62`, draft·prerelease 아님, `published_at` 14:46:39 KST — 머지 34초 뒤). 본문은 태그 안의 LF 원본(`git show v0.2.62:docs/releases/v0.2.62.md`, 8,666바이트)을 임시 파일로 꺼내 올렸고, REST 응답의 본문은 CR 0이다. 노트의 맨 `#숫자`는 0이다. 게시 뒤 제목만 한 번 고쳤다 — 한글 제목으로 올렸다가 앞 릴리스들처럼 커밋 제목의 영문으로 바꿨다(본문은 손대지 않았다). `scripts/check-release-tag.mjs`는 "*0.2.62 is tagged and released*", `release tag check` 워크플로를 손으로 돌려 success(run 50738343337), 머지 커밋에 "*declared version is tagged and released*" check가 success다 |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `be49b9b`(개행을 맞춘 sha256 `f0a947be…`), `hook.js` `9b1ec8a`(`530e36cd…`), `THIRD_PARTY_NOTICES.md` `4f8df65`(`59553d6c…`, 바뀌지 않았다). PR 머리의 dist는 머지 전 마지막 빌드를 그대로 커밋한 것이다 |
| 설치본 갱신 | Claude Code 2.1.353·grok 1.0.116: `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 태그 커밋 `ec8f699`로 올렸다(옛 HEAD는 적지 않았다) → `claude plugin update grok@grok-marketplace`가 **0.2.60 → 0.2.62**라고 알렸다(이 머신의 캐시에는 0.2.60·0.2.62 폴더만 있다). 캐시 `0.2.62/` 생성 14:47:56.673 KST(`birthtime`) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,128,592 = 1,101,058 + CR 27,534, `hook.js` 17,012 = 16,666 + CR 346, `THIRD_PARTY_NOTICES.md` 35,790 = 35,127 + CR 663 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(`ec8f699`에 있는 메인 체크아웃) · 캐시 **29/29**(`serverVersion=0.2.62`, 채점한 번들은 `…\grok\0.2.62`) |
| 배포 번들 재현 | 캐시 안의 `.claude/tools/mcpcall.mjs`(캐시 번들을 띄운다)로 릴리스 노트의 페이로드 여섯을 쳤다(진짜 grok 1.0.116, 버릴 홈, 합성 세션, 404 루프백, 쿼터 0). `--fork nosuch sessions list`·`--fork - sessions list`는 `ok`("*No sessions found.*", 요청 하나), `--fork -- sessions list`·`--fork sessions list`·`--fork nosuch`는 `blocked`(요청 0), `-p hi --fork nosuch there`의 이력 행은 "*hi there*"다. 같은 페이로드에 v0.2.61 번들은 앞의 둘을 `blocked`로, 이력을 "*hi*"로 냈다. 캐시 번들의 개행을 맞춘 sha256은 머지 전 최종 빌드와 같은 `f0a947be5cee`이고, 결과도 그 빌드와 같다 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 버전은 도구의 응답과 Claude Code 자신의 디버그 로그로 확인했다. 머지 전 검토는 Grok 반증 두 회차였다(정적 분석, `effort: low`). 1회차는 모양 18가지에서 구멍을 찾지 못했지만, 거부가 spawn으로 바뀌는 꼴을 좁게 적은 세 번째 주장을 깨뜨렸다. 그 두 모양(`--fork --debug sessions list`·`--fork nosuch -w wt sessions list`)을 grok 1.0.116에서 재 보니 `sessions list`만 돌았다. 그래서 코드는 그대로 두고 테스트에 더했다. 2회차(20가지)는 CLAIM HOLDS였다. 처분은 릴리스 노트의 검증 절과 PR #252 본문에 있다 |

**마지막 칸 — 2026-12-21, 헤드리스 새 세션이 닫았다(`serverVersion`·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.62 캐시 폴더 생성 14:47:56.673 KST) 뒤 새 세션을
`claude -p`로 띄웠다(Claude Code 2.1.353, 모델 haiku — init 기록은 `claude-haiku-5-5`). 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·`CLAUDECODE`·`CLAUDE_PID`·
`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄웠고, 그 세션이 `grok_build_status`를 한 번 불렀다
(그 앞의 `ToolSearch`는 도구 정의를 불러온 것이다). 이번 릴리스의 기능은 `grok_cli`의 인자 읽기라 grok 턴은 돌리지 않았다 — 그것은 위 "배포 번들 재현" 칸이
캐시 번들로 쳤다. 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.62`·`ready: true`·`billing: subscription`이었다(결과 본문은 JSON 안의
JSON이라 처음 짠 판독기가 빈 값을 냈다 — 원래 stream을 직접 읽어 확인했다). init 기록은 `plugin:grok:grok-build`를 `connected`로 적었고, Claude Code 자신의
디버그 로그(`--debug-file`)는 그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.62"}`·`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`로
적었다. 세션 자신(claude.exe, pid 43956)의 시작 시각은 `Win32_Process`의 `CreationDate` 14:49:33.648620 KST다 — 세션이 도는 동안 다섯 번 폴링해 읽힌 값은
이것 하나였다. 그 세션의 직계 MCP 자식(pid 14768, 14:49:35.390332 시작 — 네 번 봄)의 명령줄은
`node …/.claude/plugins/cache/grok-marketplace/grok/0.2.62/mcp-server/dist/index.js`였다(홈 경로는 줄였다). 세션과 그 자식은 끝난 뒤 하나도 남지 않았다.
Claude 비용은 USD 0.0074다. 감시와 stream 판독기는 v0.2.61 수락과 같은 방식으로 이 세션이 짰다(세션 스크래치). 이 기록을 쓴 세션은 갱신 전에 시작했다.

### 실행 기록 — v0.2.61 (2026-12-07) · A87(grok 1.0.104의 `mcp login`), Grok 반증 대신 유지보수자의 자체 검증 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | A87은 잔여 계획의 상시 승인 밖이라 오너에게 물었고, 오너가 승인했다(2026-12-07). 그래서 PR #245(커밋 둘 — `6f1f1c4`·`2ac27e5`)를 draft에서 풀고 머리 `2ac27e5`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge했다(`ff345fe`, 2026-12-07 18:18:57 KST — PR의 `mergedAt`). `ff345fe`의 트리(`577bf602…`) = `2ac27e5`의 트리다 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `a2da840`이다. 음성 대조로 `6f1f1c4`의 트리와는 달랐다. squash 커밋의 제목과 본문은 준비한 것(`--subject`, `--body-file`)과 같다(끝 개행을 걷고 비교) |
| CI | `2ac27e5`에서 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20). 머지 커밋 `ff345fe`도 세 작업 green이다(마지막인 windows가 18:21:01 KST에 끝났다). ⚠️ SonarCloud check run은 `6f1f1c4`·`2ac27e5`·`ff345fe` 어디에도 없다. 마지막 분석은 `a2da840`(2026-11-29 22:35:25 UTC)이고, 그 프로젝트 키를 익명 API에 물으니 "*not found*"였다. 이 기록을 쓸 때는 원인을 재지 못했는데, 같은 날 오너가 SonarCloud를 쓰지 않는다고 확인했다(§4 H). 필수 검사가 아니라 머지를 막지 않았다 |
| 태그·릴리스 | 머지 15초 뒤 `v0.2.61`(annotated — tagger 시각 18:19:12 KST, → `ff345fe`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.61`, draft·prerelease 아님, `published_at` 18:19:16 KST — 머지 19초 뒤). 본문은 태그 안의 LF 원본(`git show v0.2.61:docs/releases/v0.2.61.md`, 8,996바이트, CR 0)을 임시 파일로 꺼내 올렸다. REST 응답의 본문은 CR 0이고 그 파일과 바이트까지 같다(`--jq`가 붙인 끝 개행 하나만 다르다 — 게시 뒤 편집 0회). 노트의 맨 `#숫자`는 0이다. `release tag check` 워크플로를 손으로 돌려 success, 머지 커밋에도 "*declared version is tagged and released*" check가 있다 |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `bc658b2`(개행을 맞춘 sha256 `102a327a…`), `hook.js` `54ed8b0`(`e8694c23…`), `THIRD_PARTY_NOTICES.md` `4f8df65`(`59553d6c…`). PR 머리의 dist는 머지 전 마지막 빌드를 그대로 커밋한 것이다 |
| 설치본 갱신 | Claude Code 2.1.337·grok 1.0.104: `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 `c96ce77`에서 태그 커밋 `ff345fe`로 올렸고 → `claude plugin update grok@grok-marketplace` **0.2.58 → 0.2.61**(이 머신의 캐시에는 0.2.59·0.2.60 폴더가 없다 — 둘은 다른 PC에서 수락했다), 캐시 `0.2.61/` 생성 18:19:58.295 KST |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,128,582 = 1,101,048 + CR 27,534, `hook.js` 17,012 = 16,666 + CR 346, `THIRD_PARTY_NOTICES.md` 35,790 = 35,127 + CR 663 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(`ff345fe`에 있는 메인 체크아웃) · 캐시 **29/29**(`serverVersion=0.2.61`, 채점한 번들은 `…\grok\0.2.61`) |
| 배포 번들 재현 | 캐시 안의 `.claude/tools/mcpcall.mjs`(캐시 번들을 띄운다)로 쿼터 0인 둘을 쳤다. ① 원래 재현(진짜 grok 1.0.104, 버릴 홈, 루프백의 가짜 MCP·OAuth 서버): 0.7초 만에 `blocked`, 문구는 `grok mcp login`을 대고, 로그인 요청 0건, 표식을 가진 프로세스 0개. 같은 페이로드에 v0.2.60 번들은 20초 `timeout`으로 끝났고 Chrome이 남았다(계약 §21). ② 가짜 grok으로 모양 32가지: 어긋남 0, 거부 25가지 모두 `grok mcp login`을 댔고, 7가지는 spawn됐다. 둘 다 머지 전 최종 번들의 결과와 같다 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로, 바이트는 `git hash-object`와 따로 짠 blob 계산으로, 버전은 도구의 응답과 Claude Code 자신의 디버그 로그로 확인했다. 프로세스는 아래 마지막 칸이다. 머지 전 검토는 리뷰어도 Grok도 없이 유지보수자가 직접 했다 — Grok에 쓸 토큰이 없어 오너가 2026-12-07에 그렇게 지시했다. 그 검증(grok의 접두어·대소문자 확인, 모양 32가지, 변이 9/9, 원래 재현)은 문구 결함 하나를 찾았고 `2ac27e5`에서 고쳤다: 불확실한 파스가 최상위 `grok login`을 댔다. 처분은 릴리스 노트의 검증 절과 PR #245 본문이다 |

**마지막 칸 — 2026-12-07, 헤드리스 새 세션이 닫았다(`serverVersion`·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.61 캐시 폴더 생성 18:19:58.295 KST) 뒤 새 세션을
`claude -p`로 띄웠다(Claude Code 2.1.337, 모델 haiku — init 기록은 `claude-haiku-5-5`). 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·`CLAUDECODE`·`CLAUDE_PID`·
`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄웠고, 그 세션이 `grok_build_status`를 한 번 불렀다
(그 앞의 `ToolSearch`는 도구 정의를 불러온 것이다). 이번 릴리스의 기능은 grok을 띄우지 않는 거부라 grok 턴은 돌리지 않았다 — 그 거부는 위 "배포 번들 재현" 칸이
캐시 번들로 쳤다. 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.61`·`ready: true`·`billing: subscription`이었다. init 기록은
`plugin:grok:grok-build`를 `connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.61"}`·
`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`로 적었다. 세션 자신(claude.exe)의 시작 시각은 `Win32_Process`의 `CreationDate`
18:21:22.407719 KST다 — 세션이 도는 동안 일곱 번 폴링해 읽힌 값은 이것 하나였다. 그 세션의 직계 MCP 자식(pid 43652, 18:21:23.418609 시작 — 다섯 번 봄)의
명령줄은 `node …/.claude/plugins/cache/grok-marketplace/grok/0.2.61/mcp-server/dist/index.js`였다(홈 경로는 줄였다). 세션의 자식은 끝난 뒤 하나도 남지 않았다.
Claude 비용은 USD 0.0084다. 감시와 stream 판독기는 v0.2.60 수락과 같은 방식으로 이 세션이 짰다(세션 스크래치). 이 기록을 쓴 세션(2026-12-07 17:35:02 KST
시작)은 갱신 전에 시작해 0.2.58 캐시의 MCP(pid 36984)를 물고 있다.

### 실행 기록 — v0.2.60 (2026-11-29) · 위임 옵션 셋(2차 순서 6번), 머지 전 리뷰 1회·재확인 둘과 Grok 반증 두 회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너의 2차 순서 머지 위임(2026-11-29 — 잔여 계획의 머리, 6번 묶음)으로 PR #241(커밋 여섯 — `e8d3f47`·`0f366fb`·`016e6e7`·`450c32d`·`68558e2`·`07da8d5`)을 머리 `07da8d5`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge(`7e7282c`, 2026-11-29 22:53:22 KST — PR의 `mergedAt`). `7e7282c`의 트리(`5114274d…`) = `07da8d5`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `f1551b5`다. squash 커밋의 제목과 본문은 준비한 것(`--subject`, `--body-file`)과 글자까지 같다 |
| CI | `07da8d5` 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 SonarCloud success. 머지 커밋 `7e7282c`의 CI green(세 작업 — 마지막인 windows가 22:56:14 KST에 끝났다), SonarCloud success(22:54:09 KST — 머지 47초 뒤) |
| 태그·릴리스 | 머지 5초 뒤 `v0.2.60`(annotated — tagger 시각 22:53:27 KST, → `7e7282c`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.60`, draft·prerelease 아님, `published_at` 22:53:34 KST — 머지 12초 뒤). 본문은 태그 안의 LF 원본(`git show v0.2.60:docs/releases/v0.2.60.md`)을 임시 파일로 꺼내 올렸다 — REST 응답에서 CR 0, 그 파일과 같다(끝 개행을 걷고 비교; 게시 뒤 편집 0회). 노트의 맨 `#숫자`는 0이다. `release tag check` 워크플로를 손으로 돌려 success |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `058bdb3…`(개행을 맞춘 sha256 `75cb22dc…`), `hook.js` `aaff751…`(`a3184f76…`), `THIRD_PARTY_NOTICES.md` `4f8df65…`(`59553d6c…`). 머지 전에 다시 빌드해 같은 blob을 얻었다 |
| 설치본 갱신 | Claude Code 2.1.332·grok 1.0.92(같은 세션의 v0.2.59 수락 때 맞췄다): `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 `d25ef73`에서 태그 커밋 `7e7282c`로 올렸고 → `claude plugin update grok@grok-marketplace` **0.2.59 → 0.2.60**, 캐시 `0.2.60/` 생성 22:54:22.826 KST |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,127,057 = 1,099,532 + CR 27,525, `hook.js` 17,012 = 16,666 + CR 346, `THIRD_PARTY_NOTICES.md` 35,790 = 35,127 + CR 663 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(`7e7282c`에 있는 깨끗한 메인 체크아웃) · 캐시 **29/29**(`serverVersion=0.2.60`, 채점한 번들은 `…\grok\0.2.60`) — A14 칸(plan의 필드 = verify의 필드에서 `disable_web_search`를 뺀 것)도 캐시 번들에서 통과했다 |
| 배포 번들 재현 | 캐시 안의 `.claude/tools/mcpcall.mjs`(캐시 번들을 띄운다)로 쿼터 0인 둘: 혼자 준 `fork_session`은 `isError`·`grok_error`·"*fork_session 은 resume 또는 continue 와 함께만 …*"(spawn 없음), plan에 준 `disable_web_search`는 "*Unrecognized key: "disable_web_search"*"로 거절. 앞의 거절은 위임 이력에 `grok_error` 한 행(프롬프트 "x")을 남겼다 — 위임 도구는 spawn 전 거절까지 모든 결과를 기록한다(`runAndRecord`, 전과 같다). 세 기능의 실모델 재현은 머지 전 실세션 3턴(릴리스 노트 "측정 2")이고, 배포 경로의 verify는 아래 마지막 칸이 다시 쳤다 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 버전은 도구의 응답과 Claude Code 자신의 디버그 로그로; 프로세스는 아래 마지막 칸. 머지 전 검토는 새 리뷰어 1회차(`0f366fb`: MAJOR 1·MINOR 1·NIT 4 — MAJOR는 포크와 A59, 실세션 포크의 바이트로 두 번째 확인을 한 뒤 고쳤다)와 재확인 둘(`016e6e7`: NIT 3 → `450c32d`+노트: MINOR 1·NIT 1, 모두 `Review OK: Yes`)이다. 마지막 MINOR(동등하다고 적은 변이가 동등하지 않음)는 그 배치의 테스트를 더해 하네스로 그 변이가 잡히는 것을 확인한 뒤 `07da8d5`에서 닫았다. Grok 반증은 두 회차 — 포크에서 래퍼가 만든 id를 쓰는 일곱 곳 HOLDS(남긴 질문 하나는 쿼터 0으로 재서 닫았다), 포크의 A59 경로 다섯 곳 HOLDS(NOT_SHOWN 셋은 그 코드를 원문으로 더해 같은 세션을 이었다). 변이는 `e8d3f47`에서 21개, `450c32d`에서 수정을 겨냥한 9개가 모두 잡혔다. 처분은 릴리스 노트의 검증 절과 PR #241 본문이다 |

**마지막 칸 — 2026-11-29, 헤드리스 새 세션이 닫았다(`serverVersion`·verify 1회·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.60 캐시 폴더 생성
22:54:22.826 KST) 뒤 `claude -p`(Claude Code 2.1.332, 모델 haiku — init 기록은 `claude-haiku-5-5`)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·`CLAUDECODE`·
`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄운 새 세션이 `grok_build_status`를
한 번, 이번 릴리스의 기능을 끝까지 타도록 `grok_build_verify`를 한 번(그 폴더에 `hello.txt`를 내용 `ok`로) 불렀다(그 앞의 `ToolSearch`는 도구 정의를 불러온
것이다). 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.60`·`ready: true`·`billing: subscription`이었고, verify는 `status: completed`·
`billing: subscription`·`filesChanged: ["hello.txt"]`·`committed: false`에 `verification`(체크리스트 둘 — `pass`·`not_run`, 위험 없음)을 실었으며 `summary`는
JSON이 아니라 그 답을 펼친 글이었다(HEAD도 그대로, 파일은 2바이트 `ok`, grok 토큰 101,587, `grok-4.7-build`). init 기록은 `plugin:grok:grok-build`를
`connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.60"}`·
`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`로 적었다. 세션 자신(claude.exe pid 67048)의 시작 시각은 `Win32_Process`의 `CreationDate`
22:55:50.450370 KST다 — 세션이 도는 동안 62번 읽어 모두 같았다(하네스의 시계는 그보다 0.4초 앞). 그 세션의 직계 MCP 자식(pid 41780, 22:55:52.394763 시작 —
59번 읽음)의 명령줄은 `node …/.claude/plugins/cache/grok-marketplace/grok/0.2.60/mcp-server/dist/index.js`였다(홈 경로는 줄였다). 같은 감시는 캐시의
`dist/hook.js`(pid 42372)와, 세션의 자식이 아닌 0.2.60 서버 하나(pid 82208, 부모 pid 27000 — 계약 §14의 grok 워커가 플러그인을 로드한 것으로 보인다)도 봤다.
모두 끝난 뒤 남지 않았다. Claude 비용은 USD 0.0100이다. 감시와 stream 판독기는 v0.2.59 수락 때 이 세션이 짠 것이다(세션 스크래치). 이 기록을 쓴 세션
(2026-11-29 17:44 KST 시작)은 갱신 전에 시작해 0.2.54 캐시의 MCP를 물고 있다 — 이 세션의 Grok 반증 위임도 그 MCP로 갔다(반증은 번들을 재는 일이 아니다).

### 실행 기록 — v0.2.59 (2026-11-29) · A84·A85·A86(2차 순서 4번이 연 것과 v0.2.58 재확인이 짚은 것), 다른 PC에서 마친 머지 전 검토 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너가 연 세 결함의 한 릴리스(2026-11-29 — "A84로 열고 6번 앞에 고침", "둘 다 열고 6번 앞에 고침", "한 릴리스(v0.2.59)로 묶음")를 잔여 계획의 머지 위임대로, PR #239(커밋 여섯 — `c8c8640`·`4fe98e7`·`8b7a919`·`97308f1`·`028a9da`·`0c621df`)를 머리 `0c621df`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge(`d25ef73`, 2026-11-29 20:02:16 KST — PR의 `mergedAt`). `d25ef73`의 트리(`d4cf086b…`) = `0c621df`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `c96ce77`이다. squash 커밋의 제목과 본문은 준비한 것(`--subject`, `--body-file`)과 글자까지 같다. 브랜치의 첫 세 커밋은 첫 PC의 세션이, 뒤의 셋은 이 기록을 쓴 세션이 다른 PC에서 만들었다 |
| CI | `0c621df` 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 SonarCloud success. 머지 커밋 `d25ef73`의 CI green(세 작업 — 마지막인 windows가 20:05:09 KST에 끝났다), SonarCloud success(20:03:01 KST — 머지 45초 뒤) |
| 태그·릴리스 | 머지 14초 뒤 `v0.2.59`(annotated — tagger 시각 20:02:30 KST, → `d25ef73`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.59`, draft·prerelease 아님, `published_at` 20:02:36 KST — 머지 20초 뒤). 본문은 태그 안의 LF 원본(`git show v0.2.59:docs/releases/v0.2.59.md`)을 임시 파일로 꺼내 올렸다 — REST 응답에서 CR 0, 그 파일과 같다(끝 개행을 걷고 비교; 게시 뒤 편집 0회). 노트의 맨 `#숫자`는 0이다. `release tag check` 워크플로를 손으로 돌려 success |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `da267cd…`(개행을 맞춘 sha256 `ad4d10ae…`), `hook.js` `46c46b2…`(`7a54d2cb…`), `THIRD_PARTY_NOTICES.md` `4f8df65…`(`59553d6c…`). 머지 전에 다시 빌드해 같은 blob을 얻었다(`8b7a919`와 그 뒤 — 뒤의 세 커밋은 문장 사이의 주석·테스트·문서만 바꿨다) |
| 설치본 갱신 | Claude Code 2.1.332(최신 — `claude update`)·grok 1.0.92(세션 시작 때 1.0.89였다 — `update --check --json`이 1.0.92를 보여 `grok_cli ["update"]`로 올렸고, `npm run probe:contract`는 `drifted: false`·`snapshotBehindLatest: false`): `claude plugin marketplace update grok-marketplace`가 클론의 HEAD를 `f79efec`에서 태그 커밋 `d25ef73`로 올렸고 → `claude plugin update grok@grok-marketplace` **0.2.54 → 0.2.59**, 캐시 `0.2.59/` 생성 20:03:39.720 KST |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,119,592 = 1,092,214 + CR 27,378, `hook.js` 17,012 = 16,666 + CR 346, `THIRD_PARTY_NOTICES.md` 35,790 = 35,127 + CR 663 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(`d25ef73`에 있는 깨끗한 메인 체크아웃) · 캐시 **29/29**(`serverVersion=0.2.59`, 채점한 번들은 `…\grok\0.2.59`) |
| 배포 번들 재현 | A84의 두 검색을 **캐시 안의** `.claude/tools/mcpcall.mjs`(자기 위치의 `mcp-server/dist/index.js` — 곧 캐시 번들을 띄운다)로 쳤다(쿼터 0). `["sessions","search","--","-p x"]`는 `status: "ok"`·exit 0(`Total: 0`), `["sessions","search","--","-p","x"]`는 `status: "error"`·exit 2 — grok 자신이 clap에서 "*unexpected argument 'x' found*"로 거절했다(`sessions search`는 질의 하나를 받는다). 둘 다 `promptRun`이 없고, 위임 이력은 2089행 그대로다. 같은 바이트인 레포 번들로도 같은 답이었다. A85·A86은 실세션·루프백이 있어야 재는 것이라 다시 재지 않았다 — 캐시 바이트가 태그 blob이라는 것과 머지 전의 측정(릴리스 노트 "측정 2")이 근거다 |
| 정정 — 태그 안의 릴리스 노트 한 줄 | 검증 절의 "다른 PC에서 A84의 두 검색을 … 둘 다 `status: "ok"`"는 틀렸다: 두 번째 검색은 위처럼 `status: "error"`·exit 2다. 래퍼의 판정(`promptRun` 없음, 이력 행 0)과 "측정 2"의 표는 맞다. 하네스 오류의 메커니즘: 머지 전에 응답에서 필드를 뽑던 grep이 응답 안의 JSON 문자열(따옴표가 이스케이프된다)에 맞지 않아 두 페이로드 모두 0줄을 냈고, 원문은 첫 페이로드만 읽었다 — **0줄을 낸 추출은 아무것도 증명하지 않는다; 원문을 페이로드마다 읽는다.** 릴리스 본문은 태그의 바이트 그대로 두었다(v0.2.58 기록처럼, 태그 뒤에 안 것은 기록에 둔다) |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 버전은 도구의 응답과 Claude Code 자신의 디버그 로그로; 프로세스는 아래 마지막 칸. 머지 전 검토(다른 PC)는 첫 PC의 리뷰어 1회차·Grok 1회차(둘 다 `4fe98e7`) 뒤에, 새 리뷰어의 재확인 셋(`8b7a919`: 일곱 지적 처리·NIT 2 → `97308f1`: NIT 2 → `028a9da`: NIT 1, 모두 `Review OK: Yes` — 마지막 NIT은 `git show`로 확인해 `0c621df`에서 고쳤다)과 Grok 반증 2회차(`8b7a919`의 바뀐 A85 코드, 일곱 경로 모두 HOLDS — 세션 `08ae4600…`, 166,770 토큰)다. 테스트 수는 vitest가 모은 이름을 `main`과 비교해 셌다(27개). 변이는 따로 짠 하네스로 다시 쟀다(17개 — 처음 15개가 잡혔고, 살아남은 둘은 테스트의 빈칸이라 `97308f1`에서 메웠다; 다시 돌리자 둘 다 새 테스트에 잡혔다). 처분은 릴리스 노트의 검증 절과 PR #239 본문이다 |

**마지막 칸 — 2026-11-29, 헤드리스 새 세션이 닫았다(`serverVersion`·위임 1회·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.59 캐시 폴더 생성
20:03:39.720 KST) 뒤 `claude -p`(Claude Code 2.1.332, 모델 haiku — init 기록은 `claude-haiku-5-5`)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*` 열·`CLAUDECODE`·
`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄운 새 세션이 `grok_build_status`를
한 번, `grok_build_delegate`를 한 번(그 폴더에 `hello.txt`를 내용 `ok`로) 불렀다(그 앞의 `ToolSearch`는 도구 정의를 불러온 것이다). 도구의 원래 결과
(stream-json)에서 status는 `serverVersion: 0.2.59`·`ready: true`·`billing: subscription`이었고, 위임은 `status: completed`·`billing: subscription`·
`filesChanged: ["hello.txt"]`·`committed: false`였다(HEAD도 그대로, 파일은 2바이트 `ok`, grok 토큰 96,891, `grok-4.7-build`). init 기록은
`plugin:grok:grok-build`를 `connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을 `"serverVersion":{"name":"grok-build","version":"0.2.59"}`·
`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`로 적었다. 세션 자신(claude.exe pid 80696)의 시작 시각은 `Win32_Process`의 `CreationDate`
20:07:00.434378 KST다 — 세션이 도는 동안 41번 읽어 모두 같았다(하네스의 시계는 그보다 0.4초 앞). 그 세션의 직계 MCP 자식(pid 90404, 20:07:02.758591
시작 — 39번 읽음)의 명령줄은 `node …/.claude/plugins/cache/grok-marketplace/grok/0.2.59/mcp-server/dist/index.js`였다(홈 경로는 줄였다). 같은 감시는
캐시의 `dist/hook.js`(PreToolUse hook, pid 91096)와, 세션의 자식이 아닌 0.2.59 서버 하나(pid 68972, 부모 pid 90716 — 감시는 부모의 이름을 적지 않았다;
grok은 설치된 Claude 플러그인을 자기 워커에 로드한다 — 계약 §14)도 봤다. 모두 끝난 뒤 남지 않았다. Claude 비용은 USD 0.0098이다. 감시(`Win32_Process`를 0.5초마다
읽는 PowerShell)와 stream 판독기는 이 세션이 새로 짰다(세션 스크래치 — 레포에 없다). 이 기록을 쓴 세션(2026-11-29 17:44 KST 시작)은 갱신 전에 시작해
0.2.54 캐시의 MCP를 물고 있다 — 재시작 전까지 옛 번들이다. 이 세션의 grok 갱신과 Grok 반증 위임도 그 MCP로 갔다(반증은 번들을 재는 일이 아니다).

### 실행 기록 — v0.2.58 (2026-11-29) · 읽기 보강(2차 순서 5번), 머지 전 리뷰 1회·재확인 넷과 Grok 반증 다섯 회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너의 2차 순서 머지 위임(2026-11-29 — 잔여 계획의 머리, 5번 묶음)으로 PR #237(커밋 일곱)을 머리 `5752288`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge(`ba8785a`, 2026-11-29 10:16:29 KST — PR의 `mergedAt`). `ba8785a`의 트리(`28d4bd8c…`) = `5752288`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `8ce84de`다. squash 커밋의 제목과 본문은 준비한 것(`--subject`, `--body-file`)과 글자까지 같다(기본 squash 메시지가 브랜치의 커밋 메시지를 모으기 때문이다 — v0.2.57 기록) |
| CI | `5752288` 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 SonarCloud pass. 머지 커밋 `ba8785a`의 CI green(세 작업 — 마지막인 windows가 10:19:35 KST에 끝났다), SonarCloud success(머지 59초 뒤) |
| 태그·릴리스 | 머지 23초 뒤 `v0.2.58`(annotated — 태그 객체 `cc95811…`의 tagger 시각 10:16:52 KST, → `ba8785a`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.58`, draft·prerelease 아님, `publishedAt` 10:16:55 KST — 머지 26초 뒤). 본문은 태그 안의 LF 원본(`git show v0.2.58:docs/releases/v0.2.58.md`)을 임시 파일로 꺼내 올렸다(`CONTRIBUTING.md` Release 3) — REST 응답에서 CR 0, 그 파일과 글자까지 같다(끝 개행을 걷고 비교; 게시 뒤 편집 0회). 노트의 맨 `#숫자`는 0이다. `release tag check` 워크플로를 손으로 돌려 success(`ok: 0.2.58 is tagged and released as v0.2.58`) |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `9299542…`(개행을 맞춘 sha256 `d0a07f5b…`), `hook.js` `6bb0109…`(`6f30afef…`), `THIRD_PARTY_NOTICES.md` `4f8df65…`(`59553d6c…`). 마지막 재확인(`5752288` — src·dist가 `d30ea55`와 같다)이 다시 빌드해 같은 blob을 얻었다 |
| 설치본 갱신 | Claude Code 2.1.332·grok 1.0.92(둘 다 최신 — `claude update`·`update --check --json`): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고(갱신 전에 잰 HEAD는 `d255569`) HEAD는 태그 커밋 `ba8785a`다 → `claude plugin update grok@grok-marketplace` **0.2.57 → 0.2.58**, 캐시 `0.2.58/` 생성 10:18:28.004 KST(설치 기록의 `lastUpdated` 10:18:28.730) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,117,826 = 1,090,457 + CR 27,369, `hook.js` 17,012 = 16,666 + CR 346, `THIRD_PARTY_NOTICES.md` 35,790 = 35,127 + CR 663 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(`ba8785a`에 있는 깨끗한 메인 체크아웃) · 캐시 **29/29**(`serverVersion=0.2.58`, 채점한 번들은 `…\grok\0.2.58`) |
| 배포 번들 재현 | 1번 재현(쿼터 0 하네스 — 버릴 홈에 합성 세션과 실제 세션 둘을 시드로 두고, grok의 API 주소 둘을 요청을 적는 404 루프백으로 — 릴리스 노트 "측정")을 설치 캐시 번들에 돌렸다. 하네스 로그가 몬 번들의 경로(`…\grok\0.2.58\mcp-server\dist\index.js`)와 개행을 맞춘 sha256(`d0a07f5b…`, 태그 blob과 같다)을 적는다. 열세 경우 모두 머지 전 최종 번들의 측정과 같다 — 모델 경로 요청 0, 이력 행 0, usage·du 요청 0, gc 미리보기 GET 넷(설정·번들), sessions GET 하나. 실제 출력(sessions의 list·all·search, gc 보고)에는 `unparsedLines`·`otherStderr`가 없다. 남은 프로세스 0. 음성 대조는 같은 하네스로 잰 v0.2.57 번들이다(입력 검증 오류·enum 밖·없는 도구) |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 재현은 v0.2.57 번들(음성 대조)·머지 전 최종 번들·캐시 번들을 같은 하네스로 비교했다; 접속 계열은 Claude Code 자신의 디버그 로그로; 프로세스는 아래 마지막 칸. 머지 전 검토는 리뷰어 1명(BLOCKER 0·MAJOR 1·MINOR 7·NIT 9)과 수정 라운드마다의 재확인 넷(MINOR 4·NIT 6 → MINOR 2·NIT 5 → MINOR 1·NIT 1 → 0 — 첫 재확인은 수정 커밋 둘을 함께 봤다)이다. 고치지 않은 셋은 이유를 달았다 — 이 읽기들을 `probe:contract`에 넣자는 제안(그 probe는 도움말을 읽고, 출력 모양 probe는 시드 세션이 필요한 따로의 변경이다), `runGrokCli`의 프롬프트 감지가 `--` 뒤도 보는 것(공유 코드라 오너에게 A84 후보로 알렸다), 되풀이된 잰 줄. 처분은 릴리스 노트의 검증 절과 PR #237 본문이다. 마지막 재확인(`5752288`, 0건 — src·dist가 `d30ea55`와 바이트까지 같다)은 태그 안의 릴리스 노트에는 없고, 머지 뒤 PR #237 본문의 Review 절 끝에 덧붙였다. Grok 반증은 한 세션(`c1ed4584…`)의 다섯 회차 — 1회차 FAILS(`turn`의 지수 표기: 코드를 고쳤고, 같은 지수 모양이 `max_age_days`의 36500일 상한으로 이어졌다; 다른 세 행은 주장의 문구를 바로잡았다), 2회차 HOLDS, 3회차 FAILS(`Total`의 철자: 코드를 고쳤다), 4회차 FAILS(색 코드의 두 행 — 주장의 문구를 바로잡았다), 5회차 HOLDS(그 5회차가 읽은 코드는 머지까지 바뀌지 않았다). 변이 112개 모두 잡혔다(기준선 70 통과·양성 대조 9 실패) |

**마지막 칸 — 2026-11-29, 헤드리스 새 세션이 닫았다(`serverVersion`·위임 1회·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.58 캐시 폴더 생성
10:18:28.004 KST) 뒤 `claude -p`(Claude Code 2.1.332, 모델 haiku — init 기록은 `claude-haiku-5-5`)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·
`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄운 새 세션이
`grok_build_status`를 한 번, `grok_build_delegate`를 한 번(그 폴더에 `hello.txt`를 내용 `ok`로) 불렀다(그 앞의 `ToolSearch`는 도구 정의를
불러온 것이다). 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.58`·`ready: true`·`billing: subscription`이었고, 위임은
`status: completed`·`billing: subscription`·`filesChanged: ["hello.txt"]`·`committed: false`였다(HEAD도 그대로, grok 토큰 88,686, `grok-4.7-build`).
init 기록은 `plugin:grok:grok-build`를 `connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을
`"serverVersion":{"name":"grok-build","version":"0.2.58"}`·`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`로 적었다. 세션 자신
(claude.exe pid 30700)의 시작 시각은 `Win32_Process`의 `CreationDate` 10:20:09.105084 KST다 — 세션이 도는 동안 35번 읽어 모두 같았다(하네스가
띄운 시계는 0.005초 앞). 그 세션의 직계 MCP 자식(pid 49024, 10:20:10.344354 시작 — 34번 읽음)의 명령줄은
`node …/.claude/plugins/cache/grok-marketplace/grok/0.2.58/mcp-server/dist/index.js`였다(홈 경로는 줄였다). 둘 다 끝난 뒤 남지 않았다. Claude 비용은
USD 0.0107이다. 하네스는 v0.2.56의 것을 그대로 썼다. 이 기록을 쓴 세션(claude.exe pid 30344, 2026-11-28 10:52:58 KST 시작)은 갱신 전에 시작해
0.2.56 캐시의 MCP(pid 23980, 2026-11-29 01:36:05 KST부터)를 물고 있다 — 재시작 전까지 옛 번들이다. 이 세션의 Grok 반증 위임도 그 MCP로
갔다(반증은 번들을 재는 일이 아니다).

### 실행 기록 — v0.2.57 (2026-11-29) · 402 안내(2차 순서 3번), 머지 전 리뷰 1회·재확인 셋과 Grok 반증 두 세션 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너의 2차 순서 머지 위임(2026-11-29 — 잔여 계획의 머리, 3번 묶음)으로 PR #235(커밋 넷)를 머리 `0987e20`에 고정해(`--match-head-commit`, 전체 SHA) squash-merge(`d255569`, 2026-11-29 05:41:51 KST — PR의 `mergedAt`). `d255569`의 트리(`ff139cbb…`) = `0987e20`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `838f68b`다. squash 커밋의 제목과 본문은 준비한 것(`--subject`, `--body-file`)과 글자까지 같다. 직접 넘긴 까닭: 이 저장소의 기본 squash 메시지는 브랜치의 커밋 메시지를 모으는데(`squash_merge_commit_message=COMMIT_MESSAGES`), 첫 커밋 메시지에는 머지 전 검토가 바로잡은 문장이 남아 있었다 |
| CI | `0987e20` 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 SonarCloud pass. 머지 커밋 `d255569`의 CI green(세 작업 — 마지막인 windows가 05:44:44 KST에 끝났다), SonarCloud success(머지 48초 뒤) |
| 태그·릴리스 | 머지 18초 뒤 `v0.2.57`(annotated — 태그 객체 `70c4059…`의 tagger 시각 05:42:09 KST, → `d255569`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.57`, draft·prerelease 아님, `publishedAt` 05:42:13 KST — 머지 22초 뒤). 처음 올린 본문에는 CR이 178개 있었다. autocrlf 체크아웃의 노트 파일(CRLF)을 `--notes-file`로 그대로 올렸기 때문이다. v0.2.52부터의 기록은 본문이 태그의 파일과 바이트까지 같은지 보고, v0.2.52–v0.2.56의 본문은 CR이 0이다(v0.2.51까지의 49개 중 43개는 본문에 CR이 있다 — 2026-11-29에 릴리스 55개를 REST로 셌다). 태그 안의 LF 원본(`git show v0.2.57:docs/releases/v0.2.57.md`)으로 한 번 다시 올려 CR 0, 그 파일과 글자까지 같다(끝 개행을 걷고 비교) — 게시 뒤 편집 1회. 노트의 맨 `#숫자`는 0이다(PR은 절대 주소). `check-release-tag.mjs`가 ok, `release tag check` 워크플로를 손으로 돌려 success(`d255569`) |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `da72305…`(개행을 맞춘 sha256 `83d6a2e2…`), `hook.js` `2fec96c…`(`f85480f1…`), `THIRD_PARTY_NOTICES.md` `4f8df65…`(`59553d6c…`). 두 번째 재확인(`9dc8285` — `0987e20`과 dist가 같다)이 다시 빌드해 같은 blob을 얻었다 |
| 설치본 갱신 | Claude Code 2.1.332·grok 1.0.92(둘 다 최신 — `claude update`·`update --check --json`): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고(갱신 전에 잰 HEAD는 `9997b1d`) HEAD는 태그 커밋 `d255569`다 → `claude plugin update grok@grok-marketplace` **0.2.56 → 0.2.57**, 캐시 `0.2.57/` 생성 05:43:50.851 KST(설치 기록의 `lastUpdated` 05:43:51.625) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,097,466 = 1,070,434 + CR 27,032, `hook.js` 17,012 = 16,666 + CR 346, `THIRD_PARTY_NOTICES.md` 35,790 = 35,127 + CR 663. 개행을 맞춘 sha256도 태그 blob과 같다 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(`d255569`를 분리 체크아웃한 워크트리) · 캐시 **29/29**(`serverVersion=0.2.57`, 채점한 번들은 `…\grok\0.2.57`) |
| 배포 번들 재현 | 1번 재현(쿼터 0 하네스 — 버릴 홈의 합성 세션, grok의 API 주소 둘을 루프백으로, 주 턴에 402 본문 넷 — 릴리스 노트 "재현")을 설치 캐시 번들에 돌렸다 — 하네스 로그가 몬 번들의 경로(`…\grok\0.2.57\mcp-server\dist\index.js`)와 개행을 맞춘 sha256(`83d6a2e2…`, 태그 blob과 같다)을 적는다(첫 캐시 실행의 결과에는 그것이 없어, 그 줄을 더해 다시 돌렸다). 열다섯 경우 모두 머지 전 최종 번들의 측정과 같다: 402 열둘은 `paymentRequired: true`와 새 안내(경우마다 `POST /v1/responses` 셋이 402), 404 대조 둘은 그대로, 키 없는 api 위임은 서버의 키 확인에서 멈춘다. 남은 프로세스 0. 음성 대조는 같은 하네스로 잰 v0.2.56 번들이다(원문 "Internal error: {…}") |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 재현은 v0.2.56 번들(음성 대조)·머지 전 최종 번들·캐시 번들을 같은 하네스로 비교했다; 접속 계열은 Claude Code 자신의 디버그 로그로; 프로세스는 아래 마지막 칸. 머지 전 검토는 리뷰어 1명(BLOCKER 0·MAJOR 1·MINOR 6·NIT 4)과 수정 라운드마다의 새 재확인 셋(MINOR 2·NIT 6 → NIT 3 → 거짓 문장 0·선택 NIT 4 — 셋은 고치고 하나는 이유를 달아 두었다)이고, 처분은 릴리스 노트의 검증 절과 PR #235 본문. Grok 반증 두 세션 — 첫 구현 2회차 HOLDS(`d27104fb…` — 1회차는 FAILS: 빈 plan 갈래는 코드로 고쳤고, 다른 두 행은 주장의 문구를 바로잡았다), 리뷰 수정분 5회차 HOLDS(`28defbce…` — 그 5회차가 읽은 코드는 머지까지 바뀌지 않았다) |

**마지막 칸 — 2026-11-29, 헤드리스 새 세션이 닫았다(`serverVersion`·위임 1회·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.57 캐시 폴더 생성
05:43:50.851 KST) 뒤 `claude -p`(Claude Code 2.1.332, 모델 haiku — init 기록은 `claude-haiku-5-5`)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·
`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄운 새 세션이
`grok_build_status`를 한 번, `grok_build_delegate`를 한 번(그 폴더에 `hello.txt`를 내용 `ok`로) 불렀다(그 앞의 `ToolSearch`는 도구 정의를
불러온 것이다). 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.57`·`ready: true`·`billing: subscription`이었고, 위임은
`status: completed`·`billing: subscription`·`filesChanged: ["hello.txt"]`·`committed: false`였다(HEAD도 그대로, grok 토큰 88,696, `grok-4.7-build`).
init 기록은 `plugin:grok:grok-build`를 `connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을
`"serverVersion":{"name":"grok-build","version":"0.2.57"}`·`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`로 적었다. 세션 자신
(claude.exe pid 44436)의 시작 시각은 `Win32_Process`의 `CreationDate` 05:45:58.759284 KST다 — 세션이 도는 동안 37번 읽어 모두 같았다(하네스가
띄운 시계는 0.005초 앞). 그 세션의 직계 MCP 자식(pid 4992, 05:45:59.771122 시작 — 35번 읽음)의 명령줄은
`node …/.claude/plugins/cache/grok-marketplace/grok/0.2.57/mcp-server/dist/index.js`였다(홈 경로는 줄였다). 둘 다 끝난 뒤 남지 않았다. Claude 비용은
USD 0.0106이다. 하네스는 v0.2.56의 것을 그대로 썼다. 이 기록을 쓴 세션(claude.exe pid 30344, 2026-11-28 10:52:58 KST 시작)은 갱신 전에 시작해
0.2.56 캐시의 MCP(pid 23980)를 물고 있다 — 재시작 전까지 옛 번들이다. 그 MCP는 2026-11-29 01:36:05 KST에 새로 떴다(0.2.56 캐시의
`.in_use/30344`도 그때 생겼다). v0.2.56 기록이 적은 이 세션의 0.2.54 MCP는 그 전의 것이다.

### 실행 기록 — v0.2.56 (2026-11-28) · MCP 2.0(SDK v2) 이중 프로토콜, 머지 전 리뷰 1회·좁은 재확인 네 번과 Grok 반증 두 번 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너의 상시 승인(MCP 2.0 계획의 PR — 설계 §10)으로 PR #231(커밋 하나)을 머리 `d6afca7`에 고정해(`--match-head-commit` — 전체 SHA여야 한다: 짧은 SHA는 GraphQL이 거절했고 머지는 일어나지 않았다) squash-merge(`e142082`, 2026-11-28 23:44:49 KST — PR의 `mergedAt`; 짧은 SHA의 거절은 내가 실행한 콘솔에서 본 것이다). `e142082`의 트리(`3affb9c8…`) = `d6afca7`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `9bfb5fd`다. squash 커밋 메시지는 준비한 파일(제목은 `--subject`, 본문은 `--body-file`)과 글자까지 같다 |
| CI | `d6afca7` 세 작업 green(ubuntu·windows와 필수가 아닌 Node 20)과 SonarCloud pass(게이트 OK, 핫스폿 0). 머지 커밋 `e142082`의 CI green(세 작업), SonarCloud는 `main`의 `e142082`를 분석했다(분석 시각은 머지 8초 뒤, 게이트 OK) |
| 태그·릴리스 | 머지 13초 뒤 `v0.2.56`(annotated — 태그 객체 `177974a…`의 tagger 시각 23:45:02 KST, → `e142082`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.56`, draft·prerelease 아님, `publishedAt` 23:45:16 — 머지 27초 뒤). 게시한 본문은 REST 응답에서 CR이 0이고 태그의 `docs/releases/v0.2.56.md`와 글자까지 같았다(끝 개행을 걷고 비교). 그 노트에 맨 `#8`(매트릭스 8행을 가리킨 것)이 하나 있어 릴리스 페이지가 무관한 PR #8로 링크했다 — 이 기록의 PR이 `main`의 노트를 "매트릭스 8행"으로 고쳤고, 본문은 그 파일과 같게 한 번 고쳤다(게시 뒤 편집 1회; 태그 안의 사본은 그대로다). 앞 기록들이 손으로 세던 이 조건은 이제 `handoff-version.test.ts`가 지킨다. `check-release-tag.mjs`가 ok(`e142082`를 체크아웃한 워크트리에서), `release tag check` 워크플로를 손으로 돌려 success |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `0044f12…`(개행을 맞춘 sha256 `d062d62e…`), `hook.js` `86fbc02…`(`5d2f985f…`), `THIRD_PARTY_NOTICES.md` `4f8df65…`(`59553d6c…`). 머지 전 마지막 확인들이 다시 빌드해 같은 blob을 얻었다(`dist/` 차이 0) |
| 설치본 갱신 | Claude Code 2.1.332·grok 1.0.92(그때 둘 다 최신 — `claude update`·`update --check --json`가 그렇게 답했다): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고(갱신 전 HEAD `ca08ab4`는 갱신 직전에 `git rev-parse`로 쟀다 — 클론을 새로 받아 reflog에는 남지 않는다) HEAD는 태그 커밋 `e142082`다 → `claude plugin update grok@grok-marketplace` **0.2.55 → 0.2.56**, 캐시 `0.2.56/` 생성 23:45:59.351 KST(설치 기록의 `lastUpdated` 23:46:00.253) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object --path`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 세 파일 모두 위 blob이다. 원바이트는 CR만큼 길다: `index.js` 1,092,799 = 1,065,846 + CR 26,953, `hook.js` 17,012 = 16,666 + CR 346, `THIRD_PARTY_NOTICES.md` 35,790 = 35,127 + CR 663. §5b ①의 개행 정규화 sha256도 태그와 같다 |
| 5a 헤드리스 | `accept-release` 레포 **29/29**(2025 16 + 2026-07-28 13 — `e142082`를 분리 체크아웃한 워크트리) · 캐시 **29/29**(`serverVersion=0.2.56`, 채점한 번들은 `…\grok\0.2.56`; 이 레포가 선언한 버전이라 2026 계열이 필수) |
| 배포 번들 재현 | 두 계열 테스트 네 파일(`dual-era-bundle`·`rpc-era`·`stdio-limit`·`stdin-eof`)을 `GROK_BUILD_TEST_DIST`로 설치 캐시 번들에 돌려 **47/47** 통과(쿼터 0 — 격리 홈, 위임은 가짜 grok). 음성 대조로 v0.2.55 캐시 번들에 돌리면 26개 실패·21개 통과 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 재현은 음성 대조를 뒀다; 접속 계열은 매트릭스 8행(머지 전, stdio 중계)과 아래 마지막 칸(Claude Code 자신의 디버그 로그) 둘로; 프로세스는 아래 마지막 칸. 머지 전 검토는 리뷰어 1명(BLOCKER·MAJOR 0, MINOR 6·NIT 10)과 그 수정의 좁은 재확인 네 번(NIT 8·메모 1 → NIT 4 → NIT 1 → 새 지적 0)이고, 모두 처리했다 — 처분은 릴리스 노트의 검증 절과 PR #231 본문. 앞의 세 번은 머지한 커밋의 노트와 메시지에 있고, 머지한 커밋 `d6afca7` 그대로를 본 네 번째는 그 커밋 안에 들 수 없어 머지 뒤 PR #231 본문에 더했다. Grok 반증 두 번 — 검사 도구의 주장 14/14, 수정 뒤 17/17 `CLAIM_HOLDS`(그 판정이 읽은 세 파일은 뒤로 바뀌지 않았다) |

**마지막 칸 — 2026-11-28, 헤드리스 새 세션이 닫았다(`serverVersion`·위임 1회·§5b의 두 조건, 그리고 접속 계열).** 갱신(0.2.56 캐시 폴더 생성
23:45:59.351 KST) 뒤 `claude -p`(Claude Code 2.1.332, 모델 haiku — init 기록은 `claude-haiku-5-5`)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·
`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 git 저장소(빈 커밋 하나)에서 띄운 새 세션이
`grok_build_status`를 한 번, `grok_build_delegate`를 한 번(그 폴더에 `hello.txt`를 내용 `ok`로) 불렀다(그 앞의 `ToolSearch`는 도구 정의를
불러온 것이다). 도구의 원래 결과(stream-json)에서 status는 `serverVersion: 0.2.56`·`ready: true`·`billing: subscription`이었고, 위임은
`status: completed`·`billing: subscription`·`filesChanged: ["hello.txt"]`·`committed: false`였다(HEAD도 그대로, grok 토큰 88,573, `grok-4.7-build`).
init 기록은 `plugin:grok:grok-build`를 `connected`로 적었고, Claude Code 자신의 디버그 로그(`--debug-file`)는 그 연결을
`"protocolEra":"modern","negotiatedProtocolVersion":"2026-07-28"`·`serverVersion` 0.2.56으로 적었다 — 설치본에 새 실세션이 2026-07-28 계열로
붙었다. 세션 자신(claude.exe pid 47616)의 시작 시각은 `Win32_Process`의 `CreationDate` 23:48:35.219278 KST다 — 세션이 도는 동안 34번 읽어
모두 같았다(하네스가 띄운 시계는 0.006초 앞). 그 세션의 직계 MCP 자식(pid 56168, 23:48:36.265995 시작 — 32번 읽음)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.56/mcp-server/dist/index.js`였다. 둘 다 끝난 뒤 남지 않았다. Claude 비용은
USD 0.0106이다. 하네스는 v0.2.55의 것에 위임과 디버그 로그를 더해 새로 짰다. 이 기록을 쓴 세션(claude.exe pid 30344, 2026-11-28 10:52:58 KST
시작)은 갱신 전에 시작해 0.2.54 캐시의 MCP(pid 39380)를 물고 있다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.55 (2026-11-28) · A80–A83(grok 1.0.92), 머지 전 검토 일곱 차례와 Grok 반증 여섯 번 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너의 상시 승인(MCP 2.0 계획의 PR — 설계 §10)으로 PR #229(커밋 하나)를 머리 `2342767`에 고정해(`--match-head-commit`) squash-merge(`ca08ab4`, 2026-11-28 19:31:30 KST). `ca08ab4`의 트리(`fc79ccfc…`) = `2342767`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `a25ff5e`다. squash 커밋은 준비한 메시지에서 GitHub가 두 가지만 바꿨다 — 제목 끝에 ` (#229)`를 붙였고, `Co-Authored-By` 트레일러를 끝으로 옮겨 `Co-authored-by`로 다시 적었다(그래서 `Claude-Session` 뒤에 온다). 제목 줄과 트레일러를 빼면 글자까지 같다 |
| CI | `2342767` 두 작업 green(ubuntu 1m19s·windows 2m9s)과 SonarCloud pass. 머지 커밋 `ca08ab4`의 CI green(ubuntu·windows), SonarCloud는 머지 41초 뒤 `main`의 `ca08ab4`를 분석했다(pass) |
| 태그·릴리스 | 머지 14초 뒤 `v0.2.55`(annotated — 태그 객체 `50d660c…`의 tagger 시각 19:31:44 KST, → `ca08ab4`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.55`, draft·prerelease 아님, 머지 33초 뒤 게시). 본문은 REST 응답에서 CR이 0이고 태그의 `docs/releases/v0.2.55.md`와 글자까지 같다(비교는 끝 개행을 걷고 — jq가 하나 붙인다) — 게시 뒤 편집이 없다(노트의 `#숫자`·마크다운 링크·URL은 0). `check-release-tag.mjs`가 ok, `release tag check` 워크플로를 손으로 돌려 success |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `3a587a7…`(개행을 맞춘 sha256 `82301555…`), `hook.js` `dc25588…`(`0f814e9e…`). 머지 전 마지막 두 확인이 다시 빌드해 같은 blob을 얻었다 |
| 설치본 갱신 | Claude Code 2.1.332·grok 1.0.92(둘 다 최신 — `claude update`·`update --check --json`): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고(갱신 전에 잰 HEAD는 `f79efec` — 클론을 새로 받아 reflog에는 남지 않는다) HEAD는 태그 커밋 `ca08ab4`다 → `claude plugin update grok@grok-marketplace` **0.2.54 → 0.2.55**, 캐시 `0.2.55/` 생성 19:32:43.613 KST(설치 기록의 `lastUpdated` 19:32:44.419) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 둘 다 `index.js` `3a587a7…`·`hook.js` `dc25588…`. 원바이트는 CR만큼 길다: `index.js` 1,059,216 = 1,030,975 + CR 28,241, `hook.js` 17,012 = 16,666 + CR 346. §5b ①의 개행 정규화 sha256도 태그와 같다(`82301555…`·`0f814e9e…`) |
| 5a 헤드리스 | `accept-release` 레포 **16/16**(`ca08ab4`를 체크아웃한 워크트리 — 이 기록을 쓰기 전) · 캐시 **16/16**(`serverVersion=0.2.55`, 채점한 번들은 `…\grok\0.2.55`) |
| 배포 번들 재현 | 1단계의 하네스(쿼터 0 — 버릴 홈의 합성 세션, grok의 API 주소 둘을 모든 요청에 404로 답하는 루프백으로, grok 1.0.92, win32)의 일곱 모드 41행을 설치 캐시 번들과 태그 트리의 번들로 돌려 행마다 기계로 대조했다 — 41행 모두 같다(`grok_cli`의 상태, grok이 보낸 질의, 이력 미리보기, 남은 프로세스). grok이 질의를 보낸 모든 행에서 이력이 그 질의와 같고(A80), 도움말·버전 실행은 행을 남기지 않고(A81), 끝에 선 프롬프트 플래그는 돌고 기록되고(A82), 표에 없는 플래그의 모양은 spawn 없이 거부되고(A83), 오타 플래그 행(`--modle grok-4 -p Fix`)은 "Fix"다. 대조기는 같은 모양을 앞 PR 머리 `5337d4b`의 번들(`git archive 5337d4b`로 푼 트리 — 그 dist blob이 `5337d4b`의 것과 같다, `index.js` `8bb5844…`)로 잰 결과에 대 보면 4행이 다르다고 잡는다(음성 대조). 하네스가 남긴 프로세스 0 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 재현은 태그 트리 번들의 결과와 행마다 기계로 대조하고 음성 대조를 뒀다; 프로세스는 아래 마지막 칸. 머지 전 검토 일곱 차례의 처분과 Grok 반증 여섯 번(5·6회차가 최종 동작의 거부 규칙과 이력 미리보기에 `CLAIM_HOLDS`)은 릴리스 노트의 검증 절과 PR #229 본문 |

**마지막 칸 — 2026-11-28, 헤드리스 새 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 갱신(0.2.55 캐시 폴더 생성 19:32:43.613 KST) 뒤
`claude -p`(Claude Code 2.1.332, 모델 haiku — init 기록은 `claude-haiku-5-5`)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·`CLAUDECODE`·`CLAUDE_PID`·
`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 버릴 폴더에서 띄운 새 세션이 `grok_build_status`를 한 번 불렀고(그 앞의
`ToolSearch`는 도구 정의를 불러온 것이다), 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.55`·`ready: true`·`billing: subscription`이 있었다.
init 기록은 `plugin:grok:grok-build`를 `connected`로 적었다. 세션 자신(claude.exe pid 42704)의 시작 시각은 `Win32_Process`의 `CreationDate`
19:38:54.618914 KST다 — 세션이 도는 동안 9번 읽어 모두 같았다(하네스가 띄운 시계는 0.005초 앞). 그 세션의 직계 MCP 자식(pid 33880,
19:38:55.715042 시작 — 7번 읽음)의 명령줄은 `node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.55/mcp-server/dist/index.js`였다.
둘 다 끝난 뒤 남지 않았다. 하네스는 v0.2.52·v0.2.54의 마지막 칸과 같은 방법으로 새로 짰다(그 둘의 스크래치 하네스는 남아 있지 않다). 이 기록을
쓴 세션(claude.exe pid 30344, 2026-11-28 10:52:58 시작)은 갱신 전에 시작해 0.2.54 캐시의 MCP를 물고 있다 — 재시작 전까지 옛 번들이다.

### 머지 뒤 Grok 반증 — v0.2.52–v0.2.54와 유지보수 도구 둘 (2026-11-05) · 다섯 모두 HOLDS

세 릴리스와 유지보수 도구 두 PR(PR #220 `accept-release`, PR #222 `probe:contract` 본문 비교 — `docs/plans/2026-11-04-residual-plan.md`
1차 순서의 3·6번, 릴리스 없음)은 Grok 사용량이 소진돼(402) 5단계를 보류한 채 나갔다. 사용량이 돌아온 2026-11-05 저녁에 `CLAUDE.md`
5단계 조리법으로 했다 — 그때 `main` `f79efec`의 코드를 빈 폴더에 그대로 떼어 주고(그 `src`는 `v0.2.54` 태그와 주석만 다르고 번들은
같다 — 판정한 코드가 배포된 동작이다), 버전과 방법을 붙인 잰 사실, 주장 하나, 행마다 채울 표와 반례 행 셋까지, 마지막 줄 enum,
`STATIC ANALYSIS ONLY`와 `WRITE … verdict.md and stop`, 모델 `grok-4.7-build`·effort low(오너의 구독 사용량). 세 릴리스의 노트는
"이 릴리스의 코드를 그대로" 준다고 했다. 다섯 모두 `f79efec` 하나로 준 것은 판정이 같기 때문이다 — 행들이 닿는 코드는 각 릴리스의
것과 같고, 뒤 릴리스가 더한 것은 행들이 닿지 않는 작업 폴더 확인(v0.2.54)과 주석뿐이다. 판정 원문은 이 머신의 grok 세션 기록에
남아 있다 — 2026-11-29에 다섯 세션을 다시 읽어 아래 판정과 같음을 확인했다(그날 스크래치의 `verdict.md`는 남아 있지 않다).

| 무엇 | 준 코드 | 주장 | 판정 | grok 세션 |
|---|---|---|---|---|
| v0.2.52 — 프롬프트 없는 대화형 실행과 `--memory-flush` | `grok-cli.ts`·`prompt-flags.ts` 전체 | `runGrokCli`는 서브커맨드도 프롬프트 플래그도 도움말·버전도 없는 실행과, 프롬프트 플래그·도움말·버전 없이 `--` 앞에 선 `--memory-flush`(서브커맨드가 있어도)를 spawn 없이 `blocked`로 돌려주고, 그 두 규칙은 프롬프트 플래그나 도움말·버전이 있는 실행과 `--memory-flush` 없는 아는 헤드리스 서브커맨드는 막지 않는다 | 14행 모두 맞고 반례 없음 — **HOLDS** | `4a674836-51a2-47a1-978a-aae7bf1462a6` |
| v0.2.53 — plan의 예약·백그라운드 도구 넷 | `server.ts` L249–344, `delegate.ts` L934–1149·L1495–1543·L2400–2584 | 모든 `grok_build_plan` 시작은 `--permission-mode plan`·`PLAN_DENY_ARGS`·`PLAN_DISALLOWED_TOOLS_ARGS`를 정의대로 싣고, 뒤의 어떤 인자(`extraArgs`·프롬프트·`--session-id`·`--sandbox`)도 그것을 빼거나 뒤집지 못하며, delegate·verify의 시작은 `--disallowed-tools`·`--disallowedTools`를 싣지 않는다 | 11행 모두 맞고 반례 없음 — **HOLDS** | `7ae4b58a-b5a5-4c01-a119-4d8484df571a` |
| v0.2.54 — Windows가 이름을 바꾸는 작업 폴더 | `env.ts` 전체, `delegate.ts` L850–909·L2400–2426, `grok-cli.ts` L731–886 | win32에서 grok이 일할 폴더와 존재 확인이 찾는 폴더가 다를 때(또는 이름 그대로의 폴더가 작업 폴더일 수 없을 때)만 grok 시작과 존재 확인 전에 grok이 열 폴더를 말하며 거부하고, 둘이 같은 폴더로 보는 경로는 거부하지 않으며, 다른 플랫폼은 그대로다 | 14행 모두 맞고 반례 없음 — **HOLDS** | `a631de0c-2629-491b-b7e5-190a3b27968b` |
| PR #220 — `accept-release`가 grok을 찾을 수 없는 곳에서 채점(A61·A76) | `accept-release.mjs` 전체 | 이 머신의 env가 무엇이든 이 도구가 띄운 서버·hook은 실행할 수 있는 grok을 띄우지 못한다 — PATH(변수 이름의 대소문자와 무관)·`GROK_BIN_DIR`·홈의 `.grok/bin`·시작 폴더·탐침의 cwd 어디로도, Windows와 POSIX 모두; 그것을 되돌리는 변수나 폴더를 넘기는 호출 자리도 없다 | 1회차 **FAILS**(13번 행 — A17 탐침의 cwd `%TEMP%\accept-no-history-here`는 도구가 만들지 않는다). 내가 준 사실 F1(탐침마다 그 cwd에서 grok을 띄운다)이 너무 넓었다 — 잼: 태그 53개 모두에서 `grok_build_usage` 처리기는 `readHistory`·`summarizeHistory`만 부르고 프로세스를 띄우지 않는다. 그 폴더에 둔, 시작을 기록하는 `grok.exe` 대역은 v0.2.54(16/16)·v0.1.0·v0.2.18·v0.2.20 채점에서 0번 불렸다(부모의 `NoDefaultCurrentDirectoryInExePath`를 지우고; 양성 대조는 같은 조건의 이름 spawn이 1번, 부모에 그 변수를 두면 ENOENT). 그 사실로 같은 세션 2회차 — **HOLDS** | `ad848a8a-fb79-4bde-9e97-99da45eba349` |
| PR #222 — `probe:contract`의 도움말 본문 비교 | `probe-contract-drift.mjs`·`help-bodies.mjs`·`nested-subcommands.mjs`·`synthetic-auth.mjs`·`contract-snapshot.json` | (a) 쪽의 낱말이 바뀌면(`[env: NAME=…]`의 값 밖) 바뀐 쪽으로 알려 drift가 되고, (b) 못 읽은 쪽·해시 없는 스냅숏·`--no-auto-update` 거절은 "비교하지 않음"으로 알리며, (c) 유지보수자 셸의 변수 값은 쪽 해시에도 스냅숏에도 닿지 않는다 | 1회차 **FAILS**(4번 행 — `]`를 품은 값 `[env: X=a]b]`는 꼬리가 해시에 남는다). 그것은 `help-bodies.mjs`가 그 옆에 적어 둔 안전한 쪽(그 쪽은 바뀐 것으로만 읽힌다)이다. 2회차는 주장 (c)를 읽기 env(`START_ENV`에 버릴 홈을 더한 것) 밖의 변수로 좁혀 물었다 — 잼: probe가 1.0.70에서 읽는 68쪽의 변수 이름은 여섯(`CURSOR_API_KEY`, `CURSOR_WORKER_*` 셋, `GROK_AGENT_SECRET`, `GROK_SANDBOX`)이고 모두 그 밖이다. 같은 세션 2회차 — **HOLDS**(`]`는 거짓 변화만 더하고, 자격증명 둘을 포함한 여섯은 읽기 env에 들지 않는다). Grok이 남긴 단서 — 읽기 env에 드는 `START_ENV`의 여덟 값(PATH·임시 폴더 등, 자격증명이 아니다)은 `]`를 품으면 꼬리가 해시에 남을 수 있고, `--update`가 그 해시를 적는다 | `34d527a3-2c72-442f-97c5-d5682a8725a9` |

PR #220의 재판정을 재다 Windows spawn의 함정 하나를 찾았다. 셸 없이 이름으로 띄운 프로그램을 작업 폴더에서 먼저 찾을지는 spawn하는
프로세스 자신의 `NoDefaultCurrentDirectoryInExePath`가 정하고, spawn에 넘기는 `env`는 상관없다. 셸을 거치면(`shell: true`) 찾는 것은
그 셸이라 넘긴 env가 정한다(머지 전 검토가 찾았다).

2026-11-29에 다시 쟀다. Node 22.18.0, Windows 11, 쿼터 0이고, PATH에 없는 버릴 폴더에 `hostname.exe`를 다른 이름으로 복사해 그 이름으로
spawn했다.
- 셸 없이: 부모에 값이 있으면 자식 env에서 빼도 ENOENT였고, 부모에 없으면 자식 env에 넣어도 찾아 돌았다.
- `shell: true`로: 거꾸로였다.
- 없는 이름은 ENOENT였다(음성 대조).

규칙은 `CLAUDE.md` 플랫폼 줄이다. 같은 날 남은 작업을 Grok과 두 라운드
논의했다 — 그 결과와 2026-11-29의 2차 순서는 `docs/plans/2026-11-04-residual-plan.md`의 머리다.

### 실행 기록 — v0.2.54 (2026-11-05) · §4 F(Windows 작업 폴더), 머지 전 검토 3회차 뒤(Grok 반증은 머지 뒤 — HOLDS)

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #218(커밋 하나)을 머리 `4a4d193`에 고정해(`--match-head-commit`) squash-merge(`2ed5520`, 2026-11-05 07:37:10 KST). `2ed5520`의 트리(`c0076c17…`) = `4a4d193`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `6db65cb`다. squash 본문은 준비한 파일과 끝 개행만 다르다. 승인은 이 머리에 받았다 |
| CI | `4a4d193` 두 작업 green(ubuntu 1m17s·windows 1m57s)과 SonarCloud 분석 pass(게이트 OK). 머지 커밋 `2ed5520`의 CI green, SonarCloud는 머지 9초 뒤 `main`의 `2ed5520`을 분석했다(게이트 OK) |
| 태그·릴리스 | 머지 22초 뒤 `v0.2.54`(annotated, 태그 객체 `0d33b3f…` → `2ed5520`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.54`, draft·prerelease 아님, 머지 34초 뒤 게시). 본문은 REST 응답의 JSON에서 CR이 0이고 태그의 `docs/releases/v0.2.54.md`와 글자까지 같다 — 게시 뒤 편집이 없다(`#숫자`·마크다운 링크·URL이 0 — 머지 전과 태그의 노트에서 셌다). `release tag check` 워크플로를 손으로 돌려 success |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `08fa2b6…`(개행을 맞춘 sha256 `88d74b2a…` — 머지 전 재측정이 결과 파일에 적은 번들), `hook.js` `c55b89b…`(v0.2.53과는 버전 리터럴 한 줄만 다르다) |
| 설치본 갱신 | Claude Code 2.1.318·grok 1.0.70(둘 다 최신): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고 HEAD는 태그 커밋 `2ed5520`이다 → `claude plugin update grok@grok-marketplace` **0.2.53 → 0.2.54**, 캐시 `0.2.54/` 생성 07:38:59.365 KST(설치 기록의 `lastUpdated` 07:39:00.345) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 둘 다 `index.js` `08fa2b6…`·`hook.js` `c55b89b…`. 원바이트는 CR만큼 길다: `index.js` 1,054,447 = 1,026,278 + CR 28,169, `hook.js` 16,047 = 15,718 + CR 329. §5b ①의 개행 정규화 sha256도 태그와 같다(`88d74b2a…`·`ae99313a…`) |
| 5a 헤드리스 | `accept-release` 레포 **16/16** · 캐시 **16/16**(`serverVersion=0.2.54`, 채점한 번들은 `…\grok\0.2.54`) |
| 배포 번들 재현 | 1단계의 하네스(쿼터 0 — 버릴 홈의 합성 세션, grok의 API 주소 둘을 모든 요청에 404로 답하는 루프백으로, grok 1.0.70, win32; 배치 A(`w`만)·B(`w`와 이름 그대로의 `w.`)·C(`w.`만)·M(`m\w`만)과 장치 경로 행)를 설치 캐시 번들로 다시 돌렸다. 40행 모두 머지 전 최종 번들의 결과와 같다 — grok이 일하는 폴더와 종료 코드, `grok_cli`의 상태·종료 코드·`inspect` 폴더·메시지, 위임의 상태·메시지 전문(실행 폴더 경로만 바꿔 놓고)·spawn 여부. 새 메시지로 거부한 24행과 "없음"으로 거부한 4행은 요청 0, spawn된 12행은 루프백의 404로 끝났다. 대조기는 v0.2.53 캐시의 결과에 대 보면 24행이 다르다고 잡는다(음성 대조). 하네스가 남긴 프로세스 0 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 재현은 머지 전 최종 번들의 결과 파일과 행마다 기계로 대조했다(두 결과 파일 모두 하네스가 잰 번들의 정규화 sha256 `88d74b2a…`를 적었다); 프로세스는 아래 마지막 칸. 머지 전 검토 세 회차의 처분은 릴리스 노트의 검증 절(1·2회차)과 PR #218 본문(3회차까지). Grok 반증(5단계)은 머지 때 사용량 소진(402)으로 오너가 보류했고(릴리스 노트), 사용량이 돌아온 2026-11-05에 해 HOLDS다(위 "머지 뒤 Grok 반증") |

**마지막 칸 — 2026-11-05, 헤드리스 새 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 갱신(0.2.54 캐시 폴더 생성 07:38:59.365 KST) 뒤
`claude -p`(Claude Code 2.1.318, 모델 haiku)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고
자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 띄운 새 세션이 `grok_build_status`를 한 번 불렀고(그 앞의 `ToolSearch`는 도구 정의를 불러온 것이다),
도구의 원래 결과(stream-json)에 `serverVersion: 0.2.54`·`ready: true`·`billing: subscription`이 있었다. init 기록은 `plugin:grok:grok-build`를
`connected`로 적었다. 세션 자신(claude.exe pid 51080)의 시작 시각은 `Win32_Process`의 `CreationDate` 07:41:54.669220 KST다 — 세션이 도는 동안
11번 읽어 모두 같았다(하네스가 띄운 시계는 0.038초 앞). 그 세션의 직계 MCP 자식(pid 30020, 07:41:56.113833 시작 — 10번 읽음)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.54/mcp-server/dist/index.js`였다. 둘 다 끝난 뒤 남지 않았다. 하네스와 방법은
v0.2.52의 마지막 칸과 같다. 이 기록을 쓴 세션(2026-11-04 09:04:26 시작)은 갱신 전에 시작해 0.2.51 캐시의 MCP를 물고 있다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.53 (2026-11-04) · A60, 머지 전 검토 3회차 뒤(Grok 반증은 머지 뒤 — HOLDS)

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #216(커밋 하나)을 머리 `095adf0`에 고정해(`--match-head-commit`) squash-merge(`c69ac19`, 2026-11-04 21:51:46 KST). `c69ac19`의 트리(`93af5868…`) = `095adf0`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `d3904e2`다. squash 본문은 준비한 파일과 끝 개행만 다르다. 승인은 이 머리에 받았다 |
| CI | `095adf0` 두 작업 green(ubuntu 1m6s·windows 1m48s)과 SonarCloud 분석 pass(게이트 OK). 머지 커밋 `c69ac19`의 CI green, SonarCloud는 머지 8초 뒤 `main`의 `c69ac19`를 분석했다(게이트 OK) |
| 태그·릴리스 | 머지 14초 뒤 `v0.2.53`(annotated, 태그 객체 `a733bba…` → `c69ac19`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.53`, draft·prerelease 아님, 머지 19초 뒤 게시). 본문은 REST 응답의 JSON에서 CR이 0이고 태그의 `docs/releases/v0.2.53.md`와 글자까지 같다 — 게시 뒤 편집이 없다(`#숫자`·마크다운 링크가 0임을 게시 전 확인). `release tag check` 워크플로를 손으로 돌려 success |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `ed0e6e2…`(개행을 맞춘 sha256 `bcb7094c…` — 머지 전 재측정이 결과 파일에 적은 번들), `hook.js` `48161ef…` |
| 설치본 갱신 | Claude Code 2.1.318·grok 1.0.70(둘 다 최신): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고 HEAD는 태그 커밋 `c69ac19`다 → `claude plugin update grok@grok-marketplace` **0.2.52 → 0.2.53**, 캐시 `0.2.53/` 생성 21:52:41.713 KST(설치 기록의 `lastUpdated` 21:52:42.532) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 둘 다 `index.js` `ed0e6e2…`·`hook.js` `48161ef…`. 원바이트는 CR만큼 길다: `index.js` 1,052,163 = 1,024,021 + CR 28,142, `hook.js` 16,047 = 15,718 + CR 329. §5b ①의 개행 정규화 sha256도 태그와 같다(`bcb7094c…`·`a252b3ae…`) |
| 5a 헤드리스 | `accept-release` 레포 **16/16** · 캐시 **16/16**(`serverVersion=0.2.53`, 채점한 번들은 `…\grok\0.2.53`) |
| 배포 번들 재현 | 1단계의 하네스(쿼터 0 — 도구 호출 하나를 강제하는 가짜 chat-completions 모델, 버릴 홈·합성 세션, 버릴 git 저장소, win32; 옛 grok은 버릴 폴더에 받은 바이너리를 `GROK_BIN_DIR`로 주고 번들이 띄운 버전을 같은 서버의 `grok_cli ["--version"]`으로 확인)를 설치 캐시 번들로 다시 돌렸다. `scheduler_create`·`workflow`를 강제한 plan 두 호출이 1.0.13(도구 21개)·1.0.30(22개)·1.0.70(22개) 모두 네 도구 없이, 도구 호출 없이 `completed`·`planWroteFiles: false`·`committed: false`로 끝났다 — 여섯 실행 모두 머지 전 최종 번들의 결과와 같다. 하네스가 남긴 프로세스 0 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 재현은 머지 전 최종 번들의 결과 파일과 실행마다 기계로 대조했다(두 결과 파일 모두 하네스가 잰 번들의 정규화 sha256 `bcb7094c…`를 적었다); 프로세스는 아래 마지막 칸. 머지 전 검토 세 회차의 처분은 릴리스 노트의 검증 절과 PR #216 본문. Grok 반증(5단계)은 머지 때 사용량 소진(402)으로 오너가 보류했고(릴리스 노트), 사용량이 돌아온 2026-11-05에 해 HOLDS다(위 "머지 뒤 Grok 반증") |

**마지막 칸 — 2026-11-04, 헤드리스 새 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 갱신(0.2.53 캐시 폴더 생성 21:52:41.713 KST) 뒤
`claude -p`(Claude Code 2.1.318, 모델 haiku)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·`CLAUDECODE`·`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고
자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 띄운 새 세션이 `grok_build_status`를 한 번 불렀고(그 앞의 `ToolSearch`는 도구 정의를 불러온 것이다),
도구의 원래 결과(stream-json)에 `serverVersion: 0.2.53`·`ready: true`·`billing: subscription`이 있었다. init 기록은 `plugin:grok:grok-build`를
`connected`로 적었다. 세션 자신(claude.exe pid 74568)의 시작 시각은 `Win32_Process`의 `CreationDate` 21:54:15.095031 KST다 — 세션이 도는 동안
9번 읽어 모두 같았다(하네스가 띄운 시계는 0.232초 앞). 그 세션의 직계 MCP 자식(pid 75864, 21:54:18.155207 시작 — 7번 읽음)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.53/mcp-server/dist/index.js`였다. 둘 다 끝난 뒤 남지 않았다. 하네스와 방법은
v0.2.52의 마지막 칸과 같다. 이 기록을 쓴 세션(09:04:26 시작)은 갱신 전에 시작해 0.2.51 캐시의 MCP를 물고 있다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.52 (2026-11-04) · §4 F·A63, 머지 전 검토 3회차 뒤(Grok 반증은 머지 뒤 — HOLDS)

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #214(커밋 하나)를 머리 `a9f787f`에 고정해(`--match-head-commit`) squash-merge(`cdd56ec`, 2026-11-04 19:54:04 KST). `cdd56ec`의 트리(`07d7576e…`) = `a9f787f`의 트리 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같고, 부모는 `99b52fd`다. squash 본문은 준비한 파일과 끝 개행만 다르다. ⚠️ 승인은 머리 `8748347`에 받았고, 그 뒤 승인과 함께 온 오너의 결정(Grok 검토 보류)을 적은 문장 셋(`CLAUDE.md`·계획·릴리스 노트, +5 −3)을 같은 커밋에 고쳐 넣었다 — 리뷰어 재검토 없이 `npm test`·`typecheck`·렌더 구조로 확인했다(PR 본문) |
| CI | `a9f787f` 두 작업 green(ubuntu 1m23s·windows 2m37s)과 SonarCloud 분석 pass(게이트 OK). 머지 커밋 `cdd56ec`의 CI green, SonarCloud는 머지 7초 뒤 `main`의 `cdd56ec`를 분석했다(게이트 OK) |
| 태그·릴리스 | 머지 36초 뒤 `v0.2.52`(annotated, 태그 객체 `e4aae29…` → `cdd56ec`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.52`, draft·prerelease 아님, 머지 49초 뒤 게시). 본문은 REST 응답의 JSON에서 CR이 0이고 태그의 `docs/releases/v0.2.52.md`와 바이트까지 같다 — 게시 뒤 편집이 없다(`#숫자`·마크다운 링크가 0임을 게시 전 확인). `release tag check` 워크플로를 손으로 돌려 success |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `aa7d919…`(sha256 `9163443d…` — 머지 전 재측정이 결과 파일에 적은 번들), `hook.js` `4eae483…` |
| 설치본 갱신 | Claude Code 2.1.318·grok 1.0.70(둘 다 최신): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고("Replacing the existing marketplace clone…") HEAD는 태그 커밋 `cdd56ec`다 → `claude plugin update grok@grok-marketplace` **0.2.51 → 0.2.52**, 캐시 `0.2.52/` 생성 19:55:42.059 KST(설치 기록의 `lastUpdated` 19:55:42.917) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`(이 레포의 개행 변환)와 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 git blob sha1)이 둘 다 `index.js` `aa7d919…`·`hook.js` `4eae483…`. 원바이트는 CR만큼 길다: `index.js` 1,051,725 = 1,023,587 + CR 28,138, `hook.js` 16,047 = 15,718 + CR 329. §5b ①의 개행 정규화 sha256도 태그와 같다(`9163443d…`·`cf313051…`) |
| 5a 헤드리스 | `accept-release` 레포 **16/16** · 캐시 **16/16**(`serverVersion=0.2.52`, 채점한 번들은 `…\grok\0.2.52`) |
| 배포 번들 재현 | 1단계의 하네스(쿼터 0 — 버릴 홈·합성 세션·모든 요청에 404로 답하는 API 루프백, 15초 캡, 버릴 git 저장소, grok 1.0.70, win32)를 설치 캐시 번들로 다시 돌렸다. 15모양 모두 머지 전 최종 번들의 결과와 상태·종료 코드·요청 수·worktree 증감·hook 판정·거부 메시지(결과 파일이 적는 앞 160자)가 같다: 거부할 열하나(`-w probewt`, `--always-approve`, `-c` 두 번, `--`, `-mp`, `--memory-flush` 넷, `-w dashboard`)는 0–2ms에 `blocked`·요청 0·worktree 그대로, `--version`은 `ok`, `-p` 실행 둘(`--debug-file`을 곁들인 것 포함)은 spawn돼 루프백의 404로 `error`였고 디버그 파일에 합성 자격증명은 없었다. 빈 `args`는 전과 같은 오류다. 하네스가 남긴 프로세스 0 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 따로 짠 blob 계산으로; 재현은 머지 전 최종 번들의 결과 파일과 모양마다 기계로 대조했다(결과 파일이 적은 번들 sha256 — 캐시는 CRLF라 원바이트 `caafe812…`, 정규화하면 `9163443d…`); 프로세스는 아래 마지막 칸. 머지 전 검토 세 회차의 처분은 릴리스 노트의 검증 절과 PR #214 본문. Grok 반증(5단계)은 머지 때 사용량 소진(402)으로 오너가 보류했고(릴리스 노트), 사용량이 돌아온 2026-11-05에 해 HOLDS다(위 "머지 뒤 Grok 반증") |

**마지막 칸 — 2026-11-04, 헤드리스 새 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 갱신(0.2.52 캐시 폴더 생성 19:55:42.059 KST) 뒤
`claude -p`(Claude Code 2.1.318, 모델 haiku — 확인할 것은 세션이 로드한 MCP다)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·`CLAUDECODE`·
`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 띄운 새 세션이 `grok_build_status`를 한 번 불렀고(그 앞의
`ToolSearch`는 도구 정의를 불러온 것이다), 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.52`·`ready: true`·`billing: subscription`이
있었다. 그 세션의 init 기록은 `plugin:grok:grok-build`를 `connected`로 적었다. 세션 자신(claude.exe pid 73464)의 시작 시각은
`Win32_Process`의 `CreationDate` 20:01:34.242055 KST다 — 세션이 도는 동안 13번 읽어 모두 같았다(하네스가 띄운 시계는 0.233초 앞). 그 세션의 직계
MCP 자식(pid 78552, 20:01:35.781177 시작 — 12번 읽음)의 명령줄은 `node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.52/mcp-server/dist/index.js`였다.
둘 다 끝난 뒤 남지 않았다. 캐시 dist = 태그 blob은 위 표의 "캐시 바이트 신원" 칸이다. 이 기록을 쓴 세션(09:04:26 시작)은 갱신 전에 시작해
0.2.51 캐시의 MCP를 물고 있다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.51 (2026-11-03) · A53·A54·A55, Grok 반증 HOLDS·머지 전 검토 3회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #210을 squash-merge(`95a83e8` — `--match-head-commit`으로 검토 머리 `b7d43b0`에 묶었다). `95a83e8`의 트리(`f4648c7b…`)가 `b7d43b0`의 트리와 같다 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같은 값이다. squash 본문은 준비한 파일과 글자까지 같다 |
| CI | 검토 머리 `b7d43b0` 두 작업 green(ubuntu 49s·windows 2m10s)과 SonarCloud 분석 pass, 머지 커밋 `95a83e8` 두 작업 green |
| 태그·릴리스 | `v0.2.51`(annotated, 태그 객체 → `95a83e8`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.51`, draft·prerelease 아님). 본문은 16,886바이트(CRLF, CR 129)이고 개행을 맞추면 `docs/releases/v0.2.51.md`와 같다 — 게시 뒤 편집이 없다(`#숫자` 자동링크·마크다운 상대 링크가 0임을 게시 전 확인) |
| 산출물 동일성 | 태그 = `origin/main` = 설치 캐시의 dist는 **개행 정규화** 기준으로 같다(캐시는 win32라 CRLF). `git hash-object`로 캐시 dist blob = 태그 blob — `index.js` `4fef12b…`, `hook.js` `e287300…`. 원바이트는 CR만큼 길다: `index.js` 1,048,105 = 1,019,999 + CR 28,106, `hook.js` 16,047 = 15,718 + CR 329 |
| 설치본 갱신 | Claude Code 2.1.316·grok 1.0.70(둘 다 최신): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고 HEAD는 태그 커밋 `95a83e8`다 → `claude plugin update grok@grok-marketplace` **0.2.50 → 0.2.51**, 캐시 `0.2.51/` 생성(2026-11-03 10:48:58 KST) |
| 5a 헤드리스 | `accept-release` 레포 **16/16** · 캐시 **16/16**(`serverVersion=0.2.51`, 채점한 번들은 `…\grok\0.2.51`) |
| 배포 번들 재현 | 1단계 페이로드를 설치 캐시 번들로 다시 쳤다(쿼터 0 — 버릴 홈·합성 세션·모든 요청에 404로 답하는 API 루프백, 로그인 0회). win32: A53의 시작 전 네 모양(깨진 `config.toml` delegate·plan, 갱신이 실패한 만료 세션, 1 ms 캡)은 응답·이력·`lastSession`에 id가 없고 resume 약속도 없다; 대조군(모델 요청까지 간 실행, 모르는 `--model`, 실행 도중 캡)은 id를 그대로 둔다(캡은 약속도). A55: 다른 폴더에서 시작 전에 거부된 resume(프로필 변경 delegate·plan·verify, 깨진 설정, 만료, env가 준 프로필)은 응답·이력 어디에도 `resumedCwd`가 없고, 1 ms 캡은 "작업했을 수 있습니다", 시작한 resume은 "작업했습니다". A54 ①: 프로필 변경 거부 여덟 arm이 모두 전용 메시지를 냈다. Linux 컨테이너(bubblewrap 없음·root 14 arm, 있음·uid 1000 5 arm): 모두 머지 전 번들과 상태·id가 같고, 거부 메시지가 사유(bubblewrap 없음·namespace·모르는 프로필)와 출처(요청·`GROK_SANDBOX`·config.toml 경로)를 댄다 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 캐시 blob 대조로. 결함의 사실은 두 번째 방법으로도 재도출했다 — 시작 전 거부 동안 세션 폴더의 파일이 바이트까지 그대로인지, 원시 grok의 stdout 바이트, 플러그인이 설치된 홈의 stderr 첫 줄, Linux의 검사 순서(계약 §11–§13). 지적과 처분은 `docs/releases/v0.2.51.md`의 검증 절. **마지막 칸**(갱신 뒤 새 세션의 `serverVersion` 0.2.51과 §5b ② 세션 자신의 시작 시각)은 이 세션이 0.2.51 이전 MCP를 물고 있어 새 세션 몫이다 |

**마지막 칸 — 2026-11-03, 갱신 뒤 시작된 대화형 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 이 기록을 쓴 세션(claude.exe pid 54060,
2026-11-03 22:06:58.768 KST 시작 — `Win32_Process`의 `CreationDate`, VS Code 터미널의 대화형 세션)은 갱신(0.2.51 캐시 폴더 생성 같은 날
10:48:57.596 KST, 번들 파일의 수정 시각 10:48:54, 설치 기록의 `lastUpdated` 10:48:58.583) 11시간 18분 뒤에 시작했다. Claude Code 2.1.317과
grok 1.0.70(둘 다 최신)이었다. 이 세션에서 다시 친 `claude plugin marketplace update grok-marketplace`는 클론을 `c60916e`(= `origin/main`)로
새로 받았고, `claude plugin update grok@grok-marketplace`는 "already at the latest version (0.2.51)"이었다 — 설치 기록(`gitCommitSha`
`95a83e8`, `lastUpdated`)과 캐시 폴더의 파일 시각은 그대로다. 그 세션이 플러그인 MCP로 부른 `grok_build_status`가
`serverVersion: 0.2.51`·`ready: true`·`billing: subscription`을 돌려줬다. 그 세션의 직계 MCP 자식(pid 18380, 22:07:03.939 시작)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.51/mcp-server/dist/index.js`였다. 도구 결과에는 pid가 없어
v0.2.46·v0.2.50처럼 호출을 그 프로세스에 묶었다: 호출 하나의 앞뒤로 플러그인 MCP 셋의 읽기 카운터를 `Win32_Process`로 읽으면 18380만
움직였고(2,582,434바이트·312회 — 이 도구가 읽는 위임 이력 파일은 1,987,999바이트다) 나머지 둘(claude.exe pid 52000과 Cursor.exe가 띄운 것)은
0이었다. 증가량이 이력 파일보다 커서 그 구간의 다른 읽기를 배제하지는 못한다(v0.2.46과 같은 한계). 그 앞뒤 비교의 첫 판독은 틀렸다 —
PowerShell 5.1의 `ConvertFrom-Json`은 JSON 배열을 파이프라인에 객체 하나로 내보내서 `@(…)`로 감싸면 한 겹 더 싸인다. 저장한 원자료와 대조해
잡았고, 풀어서 다시 읽은 값이 원자료와 같다. 캐시 dist = 태그 blob(`4fef12b…`·`e287300…`)은 위 표의 "산출물 동일성" 칸이고, 이 세션에서
`git hash-object`로 다시 재도 같았다.

### 실행 기록 — v0.2.50 (2026-10-29) · A77, Grok 반증 1회차 HOLDS·리뷰어 1회차(ship) 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #204를 squash-merge(`e50750c`). `e50750c`의 트리(`11cee68b…`)가 검토한 머리 `1aa3a50`의 트리와 같다 — git과 GitHub REST(`commits/main`의 `commit.tree.sha`)가 같은 값이다 |
| CI | 검토 머리 `1aa3a50`(= PR #204) 두 작업 green(ubuntu 1m25s·windows 2m9s), 머지는 ready 전환 뒤 |
| 태그·릴리스 | `v0.2.50`(annotated, 태그 객체 → `e50750c`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.50`, draft·prerelease 아님). 본문은 5,635바이트(CRLF, CR 58)이고 태그에 얼린 `docs/releases/v0.2.50.md`는 `main`과 글자까지 같다 — 게시 뒤 편집이 없다(`#숫자` 자동링크·마크다운 상대 링크가 0임을 게시 전 확인, v0.2.49의 `#1` 전례를 피함) |
| 산출물 동일성 | 태그 = `origin/main` = 설치 캐시의 dist는 **개행 정규화** 기준으로 같다(바이트 신원이 아니다 — 캐시는 win32라 CRLF). `git hash-object`(이 레포의 개행 변환)로 캐시 dist blob = 태그 blob — `index.js` `82519f8…`, `hook.js` `5970156…`. 원바이트는 CR만큼 길다: `index.js` 1,037,902 = 1,009,901 + CR 28,001, `hook.js` 16,047 = 15,718 + CR 329. 로컬 재빌드의 `git diff`는 CR만 달라(`--ignore-cr-at-eol` 비어 있음) dist가 소스에서 재현됨을 보였고, CI ubuntu의 dist 검사도 green이다 |
| 설치본 갱신 | Claude Code 2.1.312·grok 1.0.70(둘 다 최신): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고("Replacing the existing marketplace clone…") HEAD는 태그 커밋 `e50750c`다 → `claude plugin update grok@grok-marketplace` **0.2.49 → 0.2.50**, 캐시 `0.2.50/` 생성 |
| 5a 헤드리스 | `accept-release` 레포 **16/16** · 캐시 **16/16**(`serverVersion=0.2.50`, 채점한 번들은 `…\grok\0.2.50`) |
| 배포 번들 재현 | A77은 홈 예측(`grokHomeFor`) 결함이라 `grok_build_status`·`grok_auth_check`의 `ready`와 hook에만 보인다(위임은 그런 폴더를 "폴더 없음"으로 거절). 원 재현은 `npm run probe:home`(소스를 esbuild로 묶어 그 머신의 grok에 묻는다) — grok 1.0.70에서 **728·0·68 → 728·0·0**(1.0.41·1.0.44와 같다). 머지된 트리가 검토 트리와 바이트까지 같고 캐시 dist = 태그 blob이라 고친 `grokHomeFor`가 설치 번들에 그대로 있다 — accept-release 캐시의 A35(상대 홈을 작업 폴더 기준으로 풀어 `ready`가 그렇게 말한다)·A36이 그 0.2.50 번들에서 green이다 |
| 독립 재도출 | 머지·태그·릴리스는 git과 GitHub REST 둘로; 바이트는 `git hash-object`와 캐시 blob 대조로. A77 규명은 `probe:home`과 **다른 방법**으로도 했다 — 로그 오라클(grok이 `<home>/logs`를 만든 폴더를 `\\?\`로 읽음)로 grok 1.0.70이 `--cwd X\w..\`·`X\w .\`를 `X\w`로 canonicalize함을 직접 재고, env 수정 뒤 남은 16회가 프로브 `grokFound`의 `cwd:folder` chdir ENOENT(현재 Node, 리터럴 폴더가 있어도)임을 spawn 실측으로 가렸다. 실패-먼저는 옛 코드에서 새 단언이 빨강임을 기계로 확인. Grok 반증 1회차 CLAIM_HOLDS(P1–P8), 리뷰어 1회차 ship(BLOCKER·MAJOR 0; MINOR=버전 미분기 수용, NIT 2 반영)의 처분은 PR #204 본문. **마지막 칸**(갱신 뒤 새 세션의 `serverVersion` 0.2.50과 §5b ② 세션 자신의 시작 시각)은 이 세션이 0.2.50 이전 MCP를 물고 있어 새 세션 몫이다 |

**마지막 칸 — 2026-11-02, 갱신 뒤 시작된 대화형 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 이 기록을 쓴 세션(claude.exe pid 48780,
2026-11-02 12:56:13.815 KST 시작 — `Win32_Process`의 `CreationDate`, VS Code 터미널의 대화형 세션)은 갱신(0.2.50 캐시 폴더 생성 2026-10-29
10:05:52 KST, 번들 파일 10:05:43) 나흘 뒤에 시작했다. 그 세션이 플러그인 MCP로 부른 `grok_build_status`가 `serverVersion: 0.2.50`·`ready: true`·
`billing: subscription`을 돌려줬다. 그 세션의 직계 MCP 자식(pid 37892, 12:56:18.756 시작)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.50/mcp-server/dist/index.js`였다. 도구 결과에는 pid가 없어 v0.2.46처럼
호출을 그 프로세스에 묶었다: 호출 하나의 앞뒤로 플러그인 MCP 일곱의 읽기 카운터를 `Win32_Process`로 읽으면 37892만 움직였고(2,534,642바이트·
304회 — 이 도구가 읽는 위임 이력 파일은 1,940,148바이트다) 나머지 여섯은 0이었다. 증가량이 이력 파일보다 커서 그 구간의 다른 읽기를 배제하지는
못한다(v0.2.46과 같은 한계). 캐시 dist = 태그 blob(`82519f8…`·`5970156…`)은 위 표의 "산출물 동일성" 칸이고, 이 세션에서 `git hash-object`로
다시 재도 같았다.

### 실행 기록 — v0.2.49 (2026-10-28) · A79, 머지 전 검토 2회차(재검토 CLEAN)·Grok 반증 2회차·자동 보안 리뷰 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #202를 squash-merge(`e9f8f08`, 2026-10-28 23:04:39 KST). `e9f8f08`의 트리(`1e455c3d…`)가 검토한 머리 `e0a8e9a`의 트리와 같다 — git과 GitHub REST(`commits/e9f8f08`의 `commit.tree.sha`)가 같은 값이다 |
| CI | 검토 머리 `e0a8e9a` 두 작업 green(ubuntu 14:03:18Z·windows 14:04:14Z UTC), 머지 직전 mergeStateStatus CLEAN |
| 태그·릴리스 | 머지 30초 뒤 `v0.2.49`(annotated, 태그 객체 `622d7ca…` → `e9f8f08`) + GitHub 릴리스(Latest — `releases/latest`가 `v0.2.49`, draft·prerelease 아님, 머지 34초 뒤 게시), `check-release-tag.mjs` **ok**. 저장된 본문은 6,297자(CRLF — REST 응답의 JSON 본문에 CR·LF 각 93개)이고, LF로 바꾸면 `main`의 `docs/releases/v0.2.49.md`(6,204자)와 글자까지 같다. ⚠️ 본문의 `절대 원칙 #1`은 게시 뒤 발견해 소스와 게시 본문 모두 `원칙 1`로 고쳤다 — `#1`은 GitHub가 PR #1 링크로 바꾼다(`CONTRIBUTING` "Release" 1단계, 테스트 없음). 태그에 얼린 `v0.2.49.md`에는 `#1`이 남아 6,205자다(그 한 글자만 다르다) |
| 산출물 동일성 | 태그 = `origin/main` = 설치 캐시의 dist는 **개행 정규화** 기준으로 같다(바이트 신원이 아니다 — 캐시는 win32라 CRLF다). `git hash-object`(이 레포의 개행 변환)로 캐시 dist blob = 태그 blob — `index.js` `7f6439b…`, `hook.js` `530e118…`. 원바이트는 CR만큼 길다: `index.js` 1,038,029 = 1,010,026 + CR 28,003, `hook.js` 16,174 = 15,843 + CR 331. §5b ①의 개행 정규화 sha256도 태그와 같다 — `index.js` `36419ca…`, `hook.js` `7111593…`. 따로 파일마다 blob sha1을 다시 계산하니(CRLF→LF 후) 캐시 전체가 태그의 트리와 **262/262** 같다(개행 정규화 기준) |
| 설치본 갱신 | Claude Code 2.1.312·grok 1.0.70(둘 다 최신): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고("Replacing the existing marketplace clone…") 그 HEAD는 태그 커밋 `e9f8f08`다 → `claude plugin update grok@grok-marketplace` **0.2.48 → 0.2.49**, 캐시 `0.2.49/` 생성 |
| 5a 헤드리스 | `accept-release` 레포 **16/16** · 캐시 **16/16**(`serverVersion=0.2.49`, 채점한 번들은 `…\grok\0.2.49`) |
| 배포 번들 재현 | A79의 차단은 spawn **전**이라(거부 목록·프롬프트 규칙) grok을 띄우지 않는다 — 설치된 **0.2.49 캐시** 번들로 `grok_cli`에 `["worker","start"]`·`["cursor-worker","start"]`·`["workspace","start"]`·`["--harness","x","worker","start"]`·`["anyword","--harness","x","worker","start"]`를 쳤고 모두 `blocked`(grok 0건, 쿼터 0, 실제 계정 무접촉). 대조: 머지 전 네트워크 없는 컨테이너에서 설치된 **0.2.48** 번들은 `["-p","hi","worker","start"]`와 `["--add-dir","sessions","worker","start"]`를 spawn해 20초 캡까지 돌렸다(`docs/releases/v0.2.49.md` 재현 표). grok 1.0.70이 그 모양에 worker leader를 띄우는 것은 직접 실행으로 쟀다(exit 124 + leader 부팅 로그) |
| 독립 재도출 | 두 번째 방법은 모두 유지보수자가 했다: 머지·태그·릴리스 — git과 GitHub REST; 바이트 — `git hash-object`와 따로 짠 파일별 blob 계산(262/262); grok 쪽 — 설치 캐시 재현과 컨테이너 대조·직접 실행. Grok 반증 2회차(1회차 CLAIM_BROKEN은 내가 준 facts의 과장 — clap은 `-` 시작 토큰을 값으로 받지 않고 exit 2 — 에서 나온 오탐, 실측으로 정정하고 파서를 조인 뒤 2회차 11경로 HOLDS)와 검토자 2회차(재검토: BLOCKER·MAJOR·MINOR 0), 자동 보안 리뷰(첫 파서 수정의 fail-open 지적 → 문서화된 `VALUE_FLAGS`만 신뢰로 재수정, 회귀 가드)의 처분은 PR #202 본문 |

**마지막 칸 — 0.2.49로는 닫지 못하고 넘어갔다(2026-11-02).** 이 기록을 쓴 세션은 갱신 전에 시작해 0.2.48 이전 MCP를 물고 있어, 갱신 뒤 **새** 세션의 `serverVersion`·그 MCP 자식의 명령줄 버전 디렉터리·세션 프로세스 자신의 시작 시각(`docs/09` §5b ② — `Win32_Process`나 `ps`로, 하네스가 띄운 시각으로 대신하지 않는다)은 재지 못했다. 재시작 전까지 옛 번들이다(v0.2.48 기록의 마지막 칸과 같은 이유). 2026-10-29 10:05 KST에 설치본이 0.2.50으로 넘어갔다(시각은 위 v0.2.50 마지막 칸의 캐시 폴더 생성). 그 사이 0.2.49를 로드한 세션은 있었다 — 다른 저장소에서 연 세션의 기록(시각이 적힌 첫 기록 2026-10-28 23:34:22 KST)에 플러그인 `grok_auth_check`가 23:43:08 KST에 `serverVersion: 0.2.49`를 돌려준 것이 남아 있다. 그 세션의 프로세스는 끝나 §5b ②(세션 프로세스 자신의 시작 시각)는 잴 수 없다 — 2026-11-02에 명령줄이 0.2.49를 가리키는 프로세스는 이름으로 거르지 않은 `Win32_Process` 조회에서 0이었고, 살아 있는 `claude.exe`는 모두 2026-10-30 14:27 이후에 시작한 것이었다. 그 변경(A79의 차단)은 0.2.50에 그대로 있다(`v0.2.49`..`v0.2.50`의 `mcp-server/src` 차이는 `env.ts`·`version.ts`뿐): 위 v0.2.50의 마지막 칸을 닫은 세션이 플러그인 MCP로 부른 `grok_cli ["worker","start"]`가 `blocked`(`exitCode: null`)였다.

### 실행 기록 — v0.2.48 (2026-10-27) · A68

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #199를 머리 `56cc66b`에 고정해(`--match-head-commit`) squash-merge(`daf85f6`, 2026-10-27 22:58:45 KST). `daf85f6`의 트리 = `56cc66b`의 트리(`4cab29e…`) — git과 GitHub REST가 같다. 그 전에 같은 방법으로 PR #198을 `fa23e6e`로 머지했고(20:46:53 KST, 트리 = 검토 머리 `cd31346`), #199에는 그것을 병합해 CHANGELOG의 같은 날짜 제목을 하나로 합쳤다 |
| CI | `56cc66b` 두 작업 green |
| 태그·릴리스 | 머지 35초 뒤 `v0.2.48`(annotated, 태그 객체 `88e135d…` → `daf85f6`) + GitHub 릴리스(Latest, draft·prerelease 아님, 머지 39초 뒤 게시), `check-release-tag.mjs` **ok**. 저장된 본문은 8,001자(CRLF — REST 응답의 본문에 CR·LF 각 111개)이고, CRLF를 LF로 바꾸면 태그의 `docs/releases/v0.2.48.md`(7,890자)와 글자까지 같다. 본문에 `#번호`는 없다. ⚠️ 개행은 REST 응답의 JSON 본문에서 센다 — 텍스트로 받은 출력에 `grep -c CR`을 하면 글자 `CR`이 든 줄을 세어 0이 나온다(이 기록의 초안이 그렇게 틀렸다) |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `e352afc…`, `hook.js` `380ddc9…` |
| 설치본 갱신 | Claude Code 2.1.311(grok 1.0.70 — 둘 다 최신): `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고("Replacing the existing marketplace clone…", 체크아웃 23:00:50 KST) HEAD는 태그 커밋 `daf85f6`다 → `claude plugin update grok@grok-marketplace` **0.2.47 → 0.2.48**, 캐시 `0.2.48/` 생성 23:02:19.505 |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`(이 레포의 개행 변환)로. 따로 짠 blob-id 계산(파일마다 git blob sha1 — 텍스트는 CRLF를 LF로 바꾼 뒤)으로는 캐시 전체가 dist를 포함해 태그의 트리와 261/261 같다(`.in_use` 표식은 뺐다). §5b ①의 개행 정규화 sha256도 태그 blob과 같다 — `index.js` `6273269…`, `hook.js` `6e281ba…`(이 기록을 쓰며 쟀다 — 캐시 파일의 mtime은 클론의 체크아웃 시각 23:00:50 그대로다: 복사가 보존한 것) |
| 5a 헤드리스 | `accept-release` 레포 **16/16** · 캐시 **16/16**(`serverVersion=0.2.48`, 채점한 번들은 `…\grok\0.2.48`) |
| 배포 번들 재현 | 설치된 **캐시** 번들로 1번 재현을 다시 쳤다(쿼터 0 — 서버가 거절하는 합성 세션, 홈이 될 수 있는 곳은 모두 버릴 폴더, grok 1.0.70): `grok_build_delegate`(`"Say ok."`, `timeout_ms` 30000)가 4,854ms(이력 행의 `durationMs`)에 `auth_error`와 브라우저 로그인 안내로 끝났고 `sessionId`가 없다. 대조군인 설치된 **0.2.47 캐시** 번들은 같은 호출에 30,359ms 뒤 `timeout`과 `sessionId`를 냈다(머지 전 재현과 같은 모양 — 그 재현에서는 그 `sessionId`의 세션 폴더가 없었다: 릴리스 노트의 재현 표. 이번에는 폴더를 보지 않았다). 두 실행 모두 서버의 명령줄은 그 캐시 폴더의 `dist/index.js`였고, 실제 `~/.grok/auth.json`은 그대로였다 |
| 독립 재도출 | 두 번째 방법은 모두 유지보수자가 했다: 머지·태그·릴리스 — git과 GitHub REST(`commits/daf85f6`·`commits/56cc66b`의 트리, `releases/latest`); 바이트 — 위의 세 계산; 프로세스 — 아래 마지막 칸의 두 경로. 머지 전 검토(검토자 셋과 재검토·확인 여섯)와 Grok 반증 여섯 회차의 처분은 PR #199 본문 |

**마지막 칸 — 2026-10-27, 헤드리스 새 세션이 `serverVersion`과 §5b ①을 닫았다. ②가 이름 대는 방법(`Win32_Process`나 `ps`로 세션 프로세스의 시작 시각)으로는 재지 않았다 — 세션은 이 측정이 갱신 뒤에 띄웠고, 그 시각은 띄우기 직전 하네스의 시계다.** 갱신(0.2.48 캐시 폴더 생성 23:02:19) 뒤
`claude -p`(Claude Code 2.1.311, 모델 haiku — 확인할 것은 세션이 로드한 MCP다)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·`CLAUDECODE`·
`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 23:11:03.577에 띄운 새 세션(claude.exe pid 16148 — 이 측정이
띄웠으니 갱신 뒤에 시작했다)이 `grok_build_status`를 한 번 불렀고, 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.48`·`ready: true`·
`billing: subscription`이 있었다. 그 세션의 직계 MCP 자식(pid 11732, 23:11:05.035 시작)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.48/mcp-server/dist/index.js`였다 — 세션이 도는 동안
`Win32_Process`와, 따로 Windows API(Toolhelp32 스냅숏, `GetProcessTimes`, `NtQueryInformationProcess`의 명령줄 클래스(60))로 약 0.7~0.9초
간격으로 16번 읽었고(그 자식은 두 경로에서 14번씩 보였다), 시작 시각은 마이크로초 자리까지 같았다(WMI 쪽 `.0356450`, API 쪽
`.0356452` — WMI 쪽 값은 이 실행에서 읽은 서로 다른 13개가 모두 일곱째 자리가 0이다). API 쪽은 Reflection.Emit로 메모리에만 정의했다 — 첫 실행(23:08)은 API 쪽 기록이 0줄이었고, 뒤의
자체 시험에서 그때 쓰던 `Add-Type`이 DLL을 쓰지 못했다(%TEMP%와 스크래치 폴더 모두 접근 거부). 고친 뒤 새 세션으로 다시 쟀다. 캐시
dist = 태그 blob은 위 표의 "캐시 바이트 신원" 칸이다. 이 기록을 쓴 세션은 갱신 전에 시작해 0.2.47 MCP를 물고 있다 — 재시작 전까지 옛
번들이다.

### 실행 기록 — v0.2.47 (2026-10-26) · zod GHSA-mrhx-c7xc-m3w5와 의존성 경보 9건

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 PR #196(커밋 하나 `4635b7d`)을 머리에 고정해(`--match-head-commit`) squash-merge(`5c979c2`, 2026-10-26 23:32:17 KST). `5c979c2`의 트리 = `4635b7d`의 트리(`d8e6151…`) — git과 GitHub REST가 같다 |
| CI | `4635b7d` 두 작업 green |
| 태그·릴리스 | 머지 12초 뒤 `v0.2.47`(annotated, 태그 객체 `22d26ce…` → `5c979c2`) + GitHub 릴리스(Latest, draft·prerelease 아님, 머지 17초 뒤 게시), `check-release-tag.mjs` **ok**. 저장된 본문은 4,334자(CRLF), 렌더된 본문의 이슈·PR 링크 0, 개행 정규화 뒤 태그의 `docs/releases/v0.2.47.md`와 같다. 머지 뒤 Dependabot 열린 경보는 0건이고, 대체된 Dependabot PR 190은 닫았다 |
| 산출물 동일성 | 태그 = `origin/main` = PR 머리의 dist blob — `index.js` `8f41099…`, `hook.js` `6d93d95…` |
| 설치본 갱신 | 23:33 KST, Claude Code 2.1.310: `claude plugin marketplace update grok-marketplace`가 클론을 새로 받았고("Replacing the existing marketplace clone…") HEAD는 태그 커밋 `5c979c2`다 → `claude plugin update grok@grok-marketplace` **0.2.46 → 0.2.47**, 캐시 `0.2.47/` 생성 23:33:16.838. 설치 기록의 `gitCommitSha`는 `5c979c2`(신원의 증거로 쓰지 않는다) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`(이 레포의 개행 변환)로. 따로 짠 blob-id 계산(파일마다 git blob sha1 — 텍스트는 CRLF를 LF로 바꾼 뒤)으로는 캐시 전체가 dist를 포함해 태그의 트리와 254/254 같다 — 이번에는 클론이 태그 커밋이다 |
| 5a 헤드리스 | `accept-release` 레포 **16/16**(머지 전 브랜치 — 트리는 머지 커밋과 같다; Node 18.20.8로 띄운 번들도) · 캐시 **16/16**(`serverVersion=0.2.47`) |
| 배포 번들 재현 | 설치된 **캐시** 번들로 1번 재현을 다시 쳤다(쿼터 0 — 검증에서 거절돼 grok은 뜨지 않는다): `args`에 숫자 100,000·1,000,000·5,000,000개 → 모두 218바이트의 "Too big: expected array to have <=256 items"(23·82·506ms). 대조군인 설치된 **0.2.46 캐시** 번들은 같은 100,000개에 4,889,055바이트 오류(545ms) |
| 독립 재도출 | 두 번째 방법은 모두 유지보수자가 했다: 머지·태그 — git과 GitHub REST(`pulls/196`, 두 커밋의 트리, `git/ref/tags` → `git/tags`); 바이트 — 위의 두 계산; 프로세스 — 아래 마지막 칸의 두 API. 머지 전 Grok 반증의 판정은 `RELEASE_SOUND`였다(PR #196 본문) |

**마지막 칸 — 2026-10-26, 헤드리스 새 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 갱신(0.2.47 캐시 폴더 생성 23:33:16) 뒤
`claude -p`(Claude Code 2.1.310, 모델 haiku — 확인할 것은 세션이 로드한 MCP다)로, 부모 세션이 넣은 변수(`CLAUDE_CODE_*`·`CLAUDECODE`·
`CLAUDE_PID`·`CLAUDE_EFFORT`)를 지우고 자동 갱신을 끈 채(`DISABLE_AUTOUPDATER=1`) 띄운 새 세션(claude.exe pid 45140, 23:42:05.079 시작)이
`grok_build_status`를 한 번 불렀고, 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.47`·`ready: true`·`billing: subscription`이
있었다. 그 세션의 직계 MCP 자식(pid 46712, 23:42:08.580 시작)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.47/mcp-server/dist/index.js`였다 — 세션이 도는 동안
`Win32_Process`(약 0.7–1.4초 간격)와, 따로 Windows API(Toolhelp32 스냅숏, `GetProcessTimes`, `NtQueryInformationProcess`의 명령줄
클래스(60), 약 0.3–0.4초 간격)로 되풀이해 읽어 시작 시각이 밀리초까지 같았다. 캐시 dist = 태그 blob은 위 표의 "캐시 바이트 신원" 칸이다. 이 기록을 쓴 세션은 갱신 전에 시작해 0.2.46
MCP를 물고 있다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.46 (2026-10-23 릴리스, 2026-10-26 수락) · A69

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | PR #188(커밋 둘)을 squash-merge(`ad90fff`, 2026-10-23 21:39:09 KST). `ad90fff`의 트리 = PR 최종 머리 `84be3c3`의 트리(`89ba62d…`) — squash가 빠뜨린 것 없음. 첫 커밋 `df59db8`은 ubuntu CI에서 실패했고 둘째 커밋이 그것을 고쳤다(무엇을 왜는 `ad90fff`의 커밋 메시지) |
| CI | 최종 `84be3c3` 두 작업 green |
| 태그·릴리스 | 머지 16초 뒤 `v0.2.46`(annotated, 태그 객체 `a8567f0…` → `ad90fff`) + GitHub 릴리스(Latest, draft·prerelease 아님), `check-release-tag.mjs` **ok**. 저장된 본문은 2,316자(CRLF, 한도 125,000 안), 렌더된 본문의 이슈·PR 링크 0, 개행 정규화 뒤 태그의 `docs/releases/v0.2.46.md`와 같다 |
| 산출물 동일성 | 태그 = PR 최종 머리 = `origin/main`(`d214a3c` — 태그 뒤의 커밋 다섯은 dist를 바꾸지 않았다)의 dist blob — `index.js` `8fefb33…`, `hook.js` `dffd80a…` |
| 설치본 갱신 | 2026-10-26 앞 세션이 README "Updating" 1·2단계로 **0.2.44 → 0.2.46**(0.2.45는 이 머신에 설치되지 않았다 — 아래 v0.2.45). 그 세션의 기록으로는 Claude Code 2.1.310의 `claude plugin marketplace update`가 클론을 pull하지 않고 새로 받았다 — 클론 HEAD는 태그가 아니라 `d214a3c`(로컬 변경 없음). 캐시 `0.2.46/` 생성 20:04:10 KST(번들 파일 20:04:03), 설치 기록의 `lastUpdated` 20:04:11, `gitCommitSha`는 `d214a3c`(신원의 증거로 쓰지 않는다) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`(이 레포의 개행 변환)와, 따로 짠 blob-id 계산(CRLF를 LF로 바꾼 뒤 sha1) 둘 다 `8fefb33…`·`dffd80a…`. Claude Code의 `.in_use/<pid>` 표식 넷을 빼면 캐시 전체는 `d214a3c`의 트리와 253/253 같고, 태그와는 240개가 같고 11개가 다르고 2개가 더 있다 — 정확히 `git diff v0.2.46 d214a3c`의 13개다. 그중 실행 중에 읽히는 것은 `mcp-server/package.json` 하나다(`version.ts`가 `version`을 읽는다) — 다른 것은 `typecheck` 스크립트뿐이고 `version`은 0.2.46이다. 나머지 열둘(문서·테스트·과금 프로브·분석과 테스트의 설정)의 이름은 두 번들 어디에도 없다 |
| 5a 헤드리스 | `accept-release` 레포 **15/15** · 캐시 **15/15**(`serverVersion=0.2.46`). 이 기록과 함께 더한 A56 칸(아래 v0.2.45)으로는 레포 **16/16** · 캐시 **16/16**이고, 같은 스크립트로 0.2.44 캐시를 채점하면 A56 칸만 실패한다(15/16 — 대조군) |
| 배포 번들 재현 | 설치된 **캐시** 번들로 1번 재현을 다시 쳤다(쿼터 0 — 버릴 `GROK_HOME`의 `{}` auth.json, 위임 이력이 실제 이력에 남지 않게 버릴 `USERPROFILE`; grok 1.0.70은 네 번 모두 3초 안에 인증 오류로 끝났고 로그에 브라우저 인증 흐름이 없었다): long-cwd 세션 폴더(`aaaa-4d506a2863e2f73d` + `.cwd`)를 다른 폴더에서 resume하면 `resumedCwd`가 `.cwd`의 실제 경로이고, 그 세션 자신의 폴더에서 resume하면 폴더 주장이 없다. 같은 하네스를 아직 디스크에 있는 **0.2.44 캐시** 번들에 치면 두 경우 모두 slug 이름을 폴더로 말한다(자기 폴더에서도) — 대조군 |
| 독립 재도출 | 두 번째 방법은 모두 유지보수자가 했다: 머지·태그·릴리스 — git과 GitHub REST(`pulls/188`, `commits/…`의 트리, `git/ref/tags` → `git/tags` deref, `releases/latest`); 바이트 — 위의 두 계산; 프로세스 — 아래 마지막 칸의 두 API. 그 원래 출력(명령과 함께)을 빈 폴더에 그대로 두고 Grok이 수락 주장 12개를 정적으로 반증했다 — 1회차는 C10(아래 v0.2.45의 "설치된 적 없다")을 NOT_CLOSED로 냈고(node 조회가 명령줄에 `grok-marketplace`가 있는 것만 걸러, 0.2.45 번들을 돌린 프로세스가 없다는 것을 보이지 못했다), 마지막 칸의 가장 약한 고리로 "도구 결과를 세션의 MCP 자식에 묶는 것이 파일 머리말뿐"을 짚었다. 주장을 고치고 두 증거(아래)를 더한 2회차는 `ACCEPTANCE_SOUND`였다 |

**마지막 칸 — 2026-10-26, 갱신 뒤 시작된 대화형 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 이 기록을 쓴 세션(claude.exe pid 17152,
20:44:23.759 KST 시작 — 갱신 40분 뒤, VS Code 터미널의 대화형 세션)이 플러그인 MCP로 부른 `grok_build_status`가 `serverVersion: 0.2.46`·
`ready: true`·`billing: subscription`을 돌려줬고, `authMessage`는 v0.2.45의 새 문구였다. 그 세션의 직계 MCP 자식(pid 52352, 20:44:25.679
시작)의 명령줄은 `node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.46/mcp-server/dist/index.js`였다 — `Win32_Process`와,
따로 Windows API(Toolhelp32 스냅숏, `GetProcessTimes`, `NtQueryInformationProcess`의 명령줄 클래스(60))로 읽어 밀리초까지 같았다. 도구
결과에는 pid가 없어, 호출을 그 프로세스에 직접 묶었다: 호출 하나의 앞뒤로 플러그인 MCP 넷의 I/O 카운터를 `Win32_Process`로 읽으면
52352만 움직였다(읽기 2,259,954바이트 — 두 번 재서 같은 값; 이 도구가 읽는 위임 이력 파일이 1,796,541바이트다), 나머지 셋은 0. 그 두
번째 호출의 반환값은 증거 파일에 산문으로만 적혔고(원래 JSON은 첫 호출의 것), 읽기 증가량이 이력 파일보다 커서 그 구간의 다른 읽기를
배제하지는 못한다 — Grok이 2회차에 남긴 한계다. 캐시 dist = 태그 blob은 위 표의 "캐시 바이트 신원" 칸이다. 갱신 전에 시작된 세션
셋(20:02:14·20:03:13·20:03:39)의 MCP 자식은 0.2.44를 물고 있었다 — 재시작 전까지 옛 번들이다. ⚠️ Claude Code가 캐시 폴더에 두는
`.in_use/<pid>` 표식은 로드 신원의 증거가 아니다: 그 세 세션의 pid가 0.2.44와 0.2.46 두 폴더 모두에 있었다. 그리고 버전별 node 수는
부모를 따라 세야 한다 — 옛 세션의 grok 워커가 다시 띄운 사본(계약 §14)은 최신 캐시 0.2.46을 띄웠다(20:49~20:50 KST의 `Win32_Process`
조회 두 번 — 그 워커가 끝나 다시 잴 수는 없다).

### 실행 기록 — v0.2.45 (2026-10-23 릴리스) · A56, 이 머신에 설치되지 않은 릴리스

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | PR #187(커밋 하나 `2fbcfaa`)을 squash-merge(`dc2531c`, 2026-10-23 20:51:15 KST). `dc2531c`의 트리 = `2fbcfaa`의 트리(`79f7f25…`) |
| CI | `2fbcfaa` 두 작업 green |
| 태그·릴리스 | 머지 42초 뒤 `v0.2.45`(annotated, 태그 객체 `03b47b5…` → `dc2531c`) + GitHub 릴리스(draft·prerelease 아님), `check-release-tag.mjs`(`RELEASE_CHECK_VERSION=0.2.45`) **ok**. 저장된 본문은 2,413자(CRLF), 렌더된 본문의 이슈·PR 링크 0, 개행 정규화 뒤 태그의 `docs/releases/v0.2.45.md`와 같다 |
| 산출물 동일성 | 태그 = PR 머리의 dist blob — `index.js` `8373bb6…`, `hook.js` `c4442c6…` |
| 설치본 갱신 | **이 머신에는 설치되지 않았다.** 캐시에 `0.2.45/`가 없고, 0.2.44 폴더는 0.2.46 갱신 순간(`.orphaned_at` 2026-10-26 20:04:11.025 KST)에야 버려졌다 — 설치본은 0.2.44에서 0.2.46으로 바로 갔다. 플러그인 MCP는 캐시의 번들을 띄우므로 플러그인으로 0.2.45를 로드한 세션은 없다(레포의 0.2.45 번들은 10-23 수정 작업 때 재현·채점에 쓰였다). 이 수락에서 0.2.45 번들을 돌린 것은 아래 태그 워크트리의 채점뿐이고(끝나고 지웠다), 필터 없는 node 조회(45개)에도 0.2.45를 가리키는 것은 없었다 |
| 5a 헤드리스 | 캐시가 없어 캐시 채점은 없다. 태그 `v0.2.45`로 뽑은 워크트리의 번들(`serverVersion=0.2.45`)에 그 태그의 `accept-release --repo` **15/15** |
| 배포 번들 재현 | 이 릴리스의 변경은 0.2.46에 들어 있어(`dc2531c`는 `ad90fff`의 부모) 설치된 **0.2.46 캐시** 번들로 1번 재현을 다시 쳤다(쿼터 0 — `grok_auth_check`는 grok을 띄우지 않는다): 버릴 `GROK_HOME`의 `auth.json` = `{}`에 `grok_auth_check`·`grok_build_status`가 `ok`·`ready: true`와 "구독 세션 파일이 있습니다 — 유효성은 검증하지 않았습니다.", hook은 허용 그대로. 같은 하네스를 **0.2.44 캐시** 번들에 치면 "구독 세션 인증 준비됨."(결함). 대조군(`auth.json` 없음)은 두 번들 모두 `not_logged_in`·hook deny |
| `accept-release` A56 칸 | ⚠️ 계획(`docs/plans/2026-09-30-handoff-plan.md` 완료 조건)이 이 수정에 요구한 `accept-release` 칸을 이 릴리스는 더하지 않았다 — 이 수락에서 찾아(Grok도 같은 결론) 오너 승인으로 이 기록과 함께 더했다: 버릴 `GROK_HOME`의 `{}`에 `ok: true`, "검증"이 있고 "준비됨"이 없는 문구, hook 허용. 설치 확인은 버릴 `GROK_BIN_DIR`의 빈 `grok` 파일로 넘겨 실제 설치와 무관하고, grok을 띄우지 않아 어느 번들에서도 쿼터 0이다. Grok 반증 1회차는 `CHECK_BROKEN`(grok을 찾을 수 없는 머신에서는 고친 번들도 이 칸에서 실패한다; 주석이 win32에서 설치 폴더를 HOME이 정한다고 했다), 둘을 고친 2회차는 `CHECK_SOUND`. grok을 찾을 수 없게 한 채점에서 이 칸은 통과했다 — 그 채점에서 옛 칸 A2·A35·A36은 실제 설치에 기대어 실패한다(이 변경 밖) |
| 독립 재도출 | v0.2.46과 같은 두 번째 방법(git과 GitHub REST의 `pulls/187`·트리·태그 deref, 두 해시 계산)이고, Grok의 정적 반증이 이 표의 머지·태그·릴리스·dist·5a·재현과 "설치된 적 없다"를 모두 CLOSED로 냈다(후자는 2회차) |

**마지막 칸 — 0.2.45로는 닫을 수 없다**(설치된 적이 없다). 그 변경은 위 v0.2.46의 마지막 칸에서 새 세션의 `authMessage`로 보였다.

### 실행 기록 — v0.2.44 (2026-10-15) · A59·A67, 머지 전 검토 26회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인 뒤 PR #178을 Ready로 바꿔 squash-merge(`6923f8d`) — 머리를 `--match-head-commit`으로 고정하지는 않았고, 직전에 읽은 머리 `cb71fa7`과 그 CI 두 작업 green을 본 뒤 머지했다. `origin/main`(`6923f8d`) 트리 = `cb71fa7`의 트리(`1ba8292…`) — squash가 빠뜨린 것 없음. 머지 메시지는 그 커밋 메시지에 `(#178)`를 붙인 것이고, GitHub가 공동 작성자 줄을 끝으로 옮겼다. 브랜치는 회차마다 한 커밋으로 고쳐 올렸고, 마지막 `cb71fa7`은 26회차에서 깨끗했다. 회차별 내용은 PR 본문 |
| CI | 푸시한 머리마다 두 작업 green — 최종 `cb71fa7` 양쪽 green |
| 태그·릴리스 | 머지 직후 `v0.2.44` (annotated, 태그 객체 `29431a1…` → `6923f8d`) + GitHub 릴리스(Latest, draft 아님), `check-release-tag.mjs` **ok**. 저장된 본문은 36,116자(CRLF, 한도 125,000 안), 렌더된 본문의 이슈 링크 0, 개행 정규화 뒤 태그의 `docs/releases/v0.2.44.md`와 같다 |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = PR 최종 커밋(`cb71fa7`)의 blob — `index.js` `857b3ea…`, `hook.js` `63b99bb…` |
| 설치본 갱신 | 클론 먼저(로컬 변경 없음을 보고 `git merge --ff-only origin/main` → HEAD `6923f8d`, autoUpdate:false라 git으로) → `claude plugin marketplace update grok-marketplace` → `claude plugin update grok@grok-marketplace` **0.2.43 → 0.2.44**, 캐시에 `0.2.44/` 생성(00:53:00 KST). `installed_plugins.json`의 `gitCommitSha`는 이번에도 `6923f8d`로 바뀌었다(신원의 증거로 쓰지 않는다) |
| 캐시 바이트 신원 | 캐시 = **태그 blob** — `git hash-object`가 `index.js` `857b3ea…`·`hook.js` `63b99bb…`·`hooks/hooks.json` `cd12186…`(A67이 바꾼 설명)로 태그와 같다. v0.2.43에서 바뀐 파일 45개(`commands/` 10·`agents/grok-worker.md`·`skills/grok-routing/SKILL.md`의 배포 프롬프트 12곳과 예제 포함)도 모두 캐시에 있고 개행 정규화 뒤 태그와 같다 |
| 5a 헤드리스 | `accept-release` 레포 **15/15** · 캐시 **15/15**(`serverVersion=0.2.44`) |
| 배포 번들 재현 | 설치된 **캐시** 번들(하네스의 `A59_SERVER`로 지정)로 1번 재현의 경계 두 경우를 다시 쳤다(쿼터 0 — 버릴 홈, 합성 인증, 루프백 응답, grok 1.0.52): 99,976바이트 프롬프트에는 아무 말이 없고, 99,977바이트는 이 실행의 `prompt_0.txt`를 짚어 grok이 전문을 따로 저장했다고 말한다 — 레포 번들로 잰 단계 4와 같다 |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(모두 성립): 머지 내용·태그·릴리스·dist blob — 검증자, GitHub REST(`pulls/178` merged·`merge_commit_sha` `6923f8d`·커밋 1개 `cb71fa7`, 두 커밋의 트리 `1ba8292…`와 머지 커밋의 부모 `90d8d8c`, 태그 객체 `29431a1…`가 `6923f8d`로 deref, `releases/latest` = v0.2.44 draft=false)와 Python `hashlib`로 개행 정규화 sha256 다섯 출처(태그·main·REST 원문·캐시·클론) 일치(`index` `2c0d3ab…`, `hook` `b68f11f…`, `hooks.json` `a0ebdf3…`). 설치본 — 검증자가 클론의 `.git/HEAD`와 `refs/heads/main`(`6923f8d`)을 파일로 직접 읽고, 캐시의 `package.json`·`plugin.json`(0.2.44)을 Python `json`으로. 릴리스 본문 — 검증자가 게시 본문(CRLF 36,116자)과 REST로 받은 태그의 `.md`를 개행 정규화 뒤 비교(같다), 렌더된 `body_html`의 이슈·PR 링크 0(커밋 SHA 링크 일곱은 렌더된다). 5a — 검증자는 다시 돌리지 않았다(유지보수자가 레포·캐시 15/15). 배포 번들 재현 — 유지보수자가 캐시 번들로 한 번(검증자 재도출 없음). 마지막 칸 — 아래 |

**마지막 칸 — 2026-10-15, 헤드리스 새 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 갱신(0.2.44 캐시 폴더 생성 00:53:00 KST) 뒤
`claude -p`(Claude Code 2.1.299)로 띄운 새 세션(claude.exe pid 41004, 00:55:17 시작 — 부모 세션이 넣은 환경 변수를 지우고 자동 갱신을 끈
채로)이 `grok_build_status`를 한 번 불렀고, 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.44`가 있었다. 그 세션의 직계 MCP 자식(pid
47696, 00:55:18 시작)의 명령줄은 `node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.44/mcp-server/dist/index.js`였다
(`Win32_Process`를 세션이 도는 동안 0.25초 간격으로 읽었다). 캐시 dist = 태그 blob은 위 표의 "캐시 바이트 신원" 칸이다. 검증자가 01:04:28에
같은 플래그와 환경으로 따로 띄운 세션(claude.exe pid 42832)도 같았다: 원래 결과에 `serverVersion: 0.2.44`, 직계 MCP 자식(pid 22736,
01:04:29 시작)의 명령줄 `…/grok/0.2.44/mcp-server/dist/index.js`. 검증자는 프로세스 사실을 WMI가 아닌 Windows API(Toolhelp32 스냅숏,
`NtQueryInformationProcess`의 명령줄 질의와 PEB 읽기)로 읽었다. 유지보수자가 띄운 세션의 pid(41004)는 스크립트의 화면 출력에만 남아
검증자가 다시 읽을 수 없었고, 그 세션의 도구 결과와 MCP 자식(47696)의 명령줄은 남은 파일(stream-json, 자식 목록, 세션 기록)로 확인했다.
유지보수자가 00:56에 `Win32_Process`로 node 명령줄을 버전별로 센 조회에서, 이미 떠 있던 세션의 MCP 둘(이 기록을 쓴 세션의 것
포함)은 0.2.43을 물고 있었다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.43 (2026-10-12) · A64·A65, 머지 전 검토 10회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | 오너 승인으로 머리를 고정(`--match-head-commit`)해 squash-merge — 첫 시도는 앞 7자만 맞는 40자 SHA를 손으로 적어 GitHub가 거절했고(머지 없음), `git rev-parse HEAD`로 다시 고정했다. `origin/main`(`0ce9567`) 트리 = PR #174 최종 커밋(`5dd1d67`)의 트리(`711497a…`) — squash가 빠뜨린 것 없음. 브랜치는 회차마다 한 커밋으로 다시 squash했고, 머지 메시지는 그 커밋 메시지에 `(#174)`를 붙인 것이다. 1 ~ 3회차는 MINOR까지(BLOCKER·MAJOR 0), 4 ~ 10회차는 NIT만 냈고, 마지막 `5dd1d67`은 10회차에서 깨끗했다(NIT 하나는 PR 본문에만 있었다). 회차별 내용은 PR 본문 |
| CI | 푸시한 머리마다 두 작업 green — 최종 `5dd1d67` 양쪽 green |
| 태그·릴리스 | 머지 직후 `v0.2.43` (annotated, `0ce9567`) + GitHub 릴리스(Latest), `check-release-tag.mjs` **ok**. 저장된 본문은 5,574자(CRLF, 한도 125,000 안), `#n` 자동 링크 0, 개행 정규화 뒤 태그의 `docs/releases/v0.2.43.md`와 같다 |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = PR 최종 커밋(`5dd1d67`)의 blob — `index.js` `557f165…`, `hook.js` `df0482d…` |
| 설치본 갱신 | 클론 먼저(로컬 변경 없음을 보고 `git merge --ff-only origin/main` → HEAD `0ce9567`, autoUpdate:false라 git으로) → `claude plugin marketplace update grok-marketplace` → `claude plugin update grok@grok-marketplace` **0.2.42 → 0.2.43**, 캐시에 `0.2.43/` 생성(11:22:07 KST). `installed_plugins.json`의 `gitCommitSha`는 이번엔 `0ce9567`로 바뀌었다(v0.2.37엔 옛 커밋 그대로였다 — 어느 쪽이든 신원의 증거로 쓰지 않는다) |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`가 `index.js` `557f165…`·`hook.js` `df0482d…`로 태그와 같다. 바뀐 안내 셋(`commands/memory.md`·`commands/cli.md`·`skills/grok-routing/SKILL.md`)도 캐시와 태그의 개행 정규화 sha256이 같다 |
| 5a 헤드리스 | `accept-release` 레포 **15/15** · 캐시 **15/15**(`serverVersion=0.2.43`) |
| 배포 번들 재현 | 설치된 **캐시** 번들로 1번 재현을 다시 쳤다(쿼터 0, 버릴 홈, grok 1.0.50): `grok_cli ["memory","clear","--global","-y"]` → `status: "ok"`, `Cleared: global memory`, `memory-v2/global/`만 사라지고 옛 `memory/MEMORY.md`와 워크스페이스 폴더는 남았다. `grok_cli ["worktree","rm","<일반 폴더>"]` → `status: "error"`, "pass -f to remove it anyway", 폴더와 파일 둘 그대로. 도구의 응답은 1번과 같다 — 이 릴리스가 바꾼 것은 그 응답을 두고 Claude가 할 말이다. 캐시 번들에 stdio로 직접 물은 `tools/list`는 `serverInfo` 0.2.43, 도구 9개, `grok_cli` 설명 1,932자에 새 문장의 세 구절이 있고 "Read-only subcommands are neither"는 없다(`.claude/tools/mcpcall.mjs list`는 도구 이름만 출력한다 — 처음엔 그 출력에서 구절을 찾아 0건이 나왔고, 번들에 `tools/list`를 직접 물어 다시 쟀다) |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(모두 성립): 머지 내용·태그·릴리스·dist blob — 검증자, GitHub REST(`pulls/174` merged·`merge_commit_sha` `0ce9567`·커밋 1개, `commits/0ce9567`·`/5dd1d67`의 트리 `711497a…`와 부모 `703006d` 일치, 태그 객체 `3171ae1…`가 `0ce9567`로 deref, `releases/latest` = v0.2.43 draft=false)와 Python `hashlib`로 개행 정규화 sha256 세 출처(태그·main·캐시) 일치(`index` `8baa05c…`, `hook` `63f674c…`, 안내 셋 `79f84e9…`·`f0585b0…`·`c61fcce…`). 캐시 파일은 태그 바이트의 LF를 CRLF로 바꾼 것과 바이트까지 같다(`index.js` 941,281 = 915,914 + CR 25,367). 설치본 — 검증자가 클론의 `.git/HEAD`와 `refs/heads/main`(`0ce9567`)을 파일로 직접 읽고, 캐시의 `package.json`·`plugin.json`(0.2.43)을 Python `json`으로. 릴리스 본문 — 검증자가 게시 본문(CRLF 5,574자)과 태그의 `.md`를 개행 정규화 뒤 비교(같다), `#n` 0, 렌더된 `body_html`의 이슈 링크 0. 도구 표면 — 검증자가 자기 stdio 클라이언트로 캐시 번들의 `tools/list`(도구 9개, `grok_cli` 설명 1,932자, 새 문장의 세 구절이 각 한 번, 옛 문장 0, 그때 자식 프로세스 0). 5a — 검증자는 다시 돌리지 않았다(유지보수자가 레포·캐시 15/15). 배포 번들 재현 — 유지보수자가 캐시 번들로 한 번(검증자 재도출 없음). 마지막 칸 — 아래. 검토는 에이전트가 했고 회차별 내용은 PR 본문에 있다 — GitHub의 review 객체는 0개라, API로 보이는 것은 "머지 때의 머리"까지다 |

**마지막 칸 — 2026-10-12, 헤드리스 새 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 갱신(0.2.43 캐시 폴더 생성 11:22:07 KST) 뒤
`claude -p`(Claude Code 2.1.296)로 띄운 새 세션(claude.exe pid 26424, 11:26:45 시작)이 `grok_build_status`를 한 번 불렀고, 도구의
원래 결과(stream-json)에 `serverVersion: 0.2.43`이 있었다. 그 세션의 직계 MCP 자식(pid 45380, 11:26:47 시작)의 명령줄은
`node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.43/mcp-server/dist/index.js`였다(`Win32_Process`를 세션이 도는
동안 0.25초 간격으로 읽었다). 캐시 dist = 태그 blob은 위 표의 "캐시 바이트 신원" 칸이다. 검증자가 11:38:57에 따로 띄운 세션(pid 54516 —
부모 세션이 넣은 환경 변수를 지우고 자동 갱신을 끈 채로)도 같았다: 원래 결과에 `serverVersion: 0.2.43`, 직계 MCP 자식(pid 53752)의
명령줄 `…/grok/0.2.43/mcp-server/dist/index.js`. 검증자는 프로세스 사실을 WMI가 아닌 Windows API(Toolhelp32 스냅숏, `GetProcessTimes`,
`NtQueryInformationProcess`의 명령줄 클래스(60))로 읽었고, 그 값은 `Win32_Process`와 마이크로초까지 같았다. 유지보수자가 띄운 세션은
검증자가 볼 때 이미 끝나 다시 읽을 수 없었다. 유지보수자(11:27)와 검증자(11:36)의 조회에서 이미 떠 있던 세션 여섯(유지보수자 세션
포함)은 0.2.42 MCP 자식을 물고 있었다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.42 (2026-10-09) · A52·A57·A62, 머지 전 검토 3회차 뒤(2회차가 연 BLOCKER 포함)

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`(`08da4f4`) 트리 = PR #168 최종 커밋(`5bbf07b`)의 트리(`c3aed38…`) — squash가 빠뜨린 것 없음. 커밋 넷: `3b627b7`(릴리스) → `d44b8f4`(1회차) → `264460b`(2회차, 1회차가 연 `wrap` BLOCKER 수정) → `5bbf07b`(3회차, 문서·테스트·주석 — 파서 로직 무변경, `grok-cli.ts` 비주석 diff 0줄). 3회차 코드·반례 검토는 `264460b`에서 결함을 못 찾았고(반례는 어떤 비-헤드리스도 spawn 못 시킴), `5bbf07b`은 로직 무변경이라 마지막 커밋 검토자 하나가 표면 문구·새 테스트를 봤다("머지 가능") |
| CI | 푸시한 머리마다 두 작업 green — 최종 `5bbf07b` 양쪽 green |
| 태그·릴리스 | 머지 직후 `v0.2.42` (annotated, `08da4f4`) + GitHub 릴리스(Latest), `check-release-tag.mjs` **ok**. 본문은 11,973자(CRLF, 한도 125,000 안; 20,496바이트), `#n` 자동 링크 0, 저장된 본문 = 태그의 `docs/releases/v0.2.42.md`(개행 정규화 뒤) |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = PR 최종 커밋(`5bbf07b`)의 blob — `index.js` `a6e622d…`, `hook.js` `2c48dce…`(둘 다) |
| 설치본 갱신 | 클론 먼저(`git reset --hard origin/main` → HEAD `08da4f4`, autoUpdate:false라 git으로) → `claude plugin marketplace update` → `claude plugin update grok@grok-marketplace` **0.2.41 → 0.2.42**, 캐시에 `0.2.42/` 생성 |
| 캐시 바이트 신원 | 캐시 dist = **태그 blob** — `git hash-object`가 `index.js` `a6e622d…`·`hook.js` `2c48dce…`로 태그와 같고, 개행 정규화 sha256도 세 출처(태그·main·캐시) 일치(`index` `4bbbed1…`, `hook` `8ea0fee…`) |
| 5a 헤드리스 | `accept-release` 레포 **15/15** · 캐시 **15/15**(`serverVersion=0.2.42`) |
| 배포 번들 재현 | 설치된 **캐시** 번들(`…/0.2.42/…/dist/index.js`)을 쿼터 0 하네스(버릴 홈·합성 세션·401 루프백)로 몰아 2회차 BLOCKER를 다시 쳤다: `["anyword","wrap","echo","<표식>","-p","ignore"]`는 spawn 없이 `blocked`(요청·이력·worktree 0; `wrap`은 해롭지 않은 `echo`), 프롬프트 플래그 없는 같은 모양·`anyword dashboard`도 `blocked`, `sessions search wrap`(인자로서의 `wrap`)은 `ok`로 돈다. 머지 직전 `264460b` 번들로도 같았고, 1회차 `d44b8f4` 번들에서는 이 모양이 spawn했다(status ok·promptRun·이력 1 — 회귀 증거) |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(모두 성립): 머지 내용·태그·릴리스·dist blob — 검증자, GitHub REST(`commits/08da4f4`·`/5bbf07b`의 트리 `c3aed38…` 일치, `pulls/168` merged·merge_commit, 태그 객체 `6bcf3b57…`가 `08da4f4`로 deref, `releases/latest` = v0.2.42 draft=false)와 Python `hashlib`(`git hash-object` 아닌 두 번째 방법)로 정규화 sha256(index `4bbbed1…`, hook `8ea0fee…`) 세 출처 일치. 설치본 — 검증자가 클론 `rev-parse HEAD`(`08da4f4`)와 캐시의 `package.json`·`plugin.json`(0.2.42)로. 릴리스 본문 — 검증자가 태그의 `.md`와 게시 본문을 개행 정규화 뒤 바이트 비교(같다, `#n` 0). 5a — 검증자는 따로 돌리지 않았고(유지보수자가 레포·캐시 15/15), 캐시 채점의 `serverVersion=0.2.42`가 그 증거다. 배포 번들 재현 — 유지보수자가 캐시 번들로 한 번(검증자 재도출 없음). 마지막 칸 — 아래 |

**마지막 칸 — 2026-10-12, v0.2.42 갱신 뒤에 시작된 세션이 닫았다(`serverVersion`과 §5b의 두 조건).** 0.2.42 캐시 폴더 생성(2026-10-09 14:52:01 KST) 뒤,
v0.2.43 갱신 전에 시작된 유지보수자 세션(claude.exe pid 4628, 2026-10-11 23:51:08 시작)이 플러그인 로더가 띄운 자기 MCP로
`grok_build_status`를 불러 `serverVersion: 0.2.42`를 받았다 — v0.2.43 갱신 뒤에 부른 것이라, 세션이 시작할 때의 MCP를 문다는 규칙도
함께 보였다. 그 세션의 직계 MCP 자식(pid 4368)의 명령줄은 `node C:/Users/dirtc/.claude/plugins/cache/grok-marketplace/grok/0.2.42/mcp-server/dist/index.js`였고
(`Win32_Process`), 그 캐시의 dist는 그날 다시 재도 태그 blob(`a6e622d…`·`2c48dce…`)과 같았다. 같은 조회에서 2026-10-11 22:03 ~
2026-10-12 00:17에 시작된 다른 세션 다섯도 모두 0.2.42 MCP 자식을 물고 있었다. 검증자가 프로세스 사실을 위 v0.2.43 칸과 같은 Windows
API로 다시 읽었고(자식 4368은 부모보다 2.33초 뒤에 시작했다 — 부모 PID의 재사용이 아니다), 0.2.42 캐시 dist가 v0.2.42 태그 바이트의 LF를
CRLF로 바꾼 것과 같음을 GitHub REST와 Python `hashlib`로 봤다. 그 세션의 `serverVersion: 0.2.42`는 유지보수자 한 번의 관찰이다 — 검증자는
그 세션의 MCP를 부를 수 없다.

### 실행 기록 — v0.2.41 (2026-10-09) · MCP SDK 1.32.1, 머지 전 검토 6회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`(`90af326`) 트리 = PR #166 최종 커밋(`087ca3a`)의 트리(`4da88b7…`) — squash가 빠뜨린 것 없음. `087ca3a`는 6회차 재검토(`68a21bc` 대상, 결함 없음)의 사소한 지적 하나를 검토자 문구 그대로 넣은 한 단어 수정이고 따로 다시 검토하지 않았다. 머지는 직전에 읽은 머리(`087ca3a`)에 고정했다(`--match-head-commit` — GitHub에는 남지 않는다). 그 전에 main(#165 `b15a87a`)을 브랜치에 병합하며 CHANGELOG 충돌 하나를 양쪽 모두 살려 풀었다 |
| CI | 푸시한 머리마다(7회, 최종 `087ca3a` 포함) 두 작업 green — `2278fd8`은 병합 커밋과 함께 올라가 따로 돌지 않았다 |
| 태그·릴리스 | 머지 직후 `v0.2.41` (annotated, `90af326`) + GitHub 릴리스, `check-release-tag.mjs` **ok**. 본문은 LF로 저장됐다(노트를 `git show`로 꺼내 넘겨 전 릴리스들과 달리 LF다). ⚠️ 첫 본문의 "(#31–#33)"을 GitHub가 같은 번호의 옛 PR로 자동 링크했다(검증자가 찾았다) — 노트와 릴리스 본문을 "(31–33번)"으로 고쳤다. 고친 본문은 5,237자(CRLF로 세면 5,328자, 한도 안)이고, 렌더된 링크는 세 GHSA 권고뿐이며, 저장된 본문 = 이 PR의 노트다 |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = PR 최종 커밋의 blob = 마지막으로 검토한 `68a21bc`의 blob (`94d6d62…` / `950bcf4…`) |
| 설치본 갱신 | 클론 먼저(`claude plugin marketplace update` 뒤 클론 HEAD `90af326`) → `0.2.40 → 0.2.41`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **15/15** · 캐시 **15/15**(`serverVersion=0.2.41`) — A21·A14 칸은 이 릴리스에서 고친 것 |
| 배포 번들 재현 | 설치된 캐시 번들을 stdio로 직접 몰아(쿼터 0, `grok_build_route`와 인자 검증만) 동작 변화 셋을 다시 쟀다: 인자 검증 오류가 이슈마다 한 줄이고, `arguments` 없는 route 호출이 돌고, 줄바꿈까지 정확히 10,485,760바이트인 줄은 응답을 받고 1바이트 더는 그것도 뒤 요청도 무응답이었다(프로세스는 12초 동안 살아 있었다 — win32 Node 22.18). 10.1 MiB 줄은 응답 없이 exit 0 |
| 의존성 경보 | Dependabot #31–#33은 머지 시각에 fixed, 열린 경보 0, main 락파일의 `npm audit` 0 |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(여기 적은 것만 — 모두 성립): 머지 내용·태그·릴리스·dist blob — 검증자, git 객체와 GitHub REST API(PR의 head·merge 커밋, 커밋의 부모·트리, 태그 객체, contents의 sha). CI — 검증자, 커밋마다 check run·suite(머리 7개 green, `2278fd8`은 suite 없음). 릴리스 본문 — 검증자가 첫 본문(5,238자)을 그때 main의 노트와 바이트로 비교(같다)하고 렌더된 페이지의 링크를 셌다(위 ⚠️). 고친 본문은 머지 전 검토자가 다시 쟀다 — 저장된 본문 = 이 PR의 노트(바이트), 렌더(`POST /markdown`)와 릴리스 페이지 모두 링크는 세 GHSA뿐. 설치본 — 검증자가 클론의 HEAD·트리, `installed_plugins.json`(0.2.41), `plugin list`로. 캐시 blob — 검증자, .NET SHA1. 5a — 검증자가 **같은** `accept-release` 두 명령을 다시 돌려 15/15(같은 방법의 반복). 배포 번들 재현 — 검증자가 자기 클라이언트로 캐시 번들을 몰아 같은 결과(정확한 경계는 ASCII와 한글 줄 둘 다). 의존성 경보 — 검증자, REST·GraphQL로 열린 경보 0, 락파일 사본으로 `npm audit` 0. 마지막 칸 — 검증자가 따로 띄운 세션(아래). 머지 고정(`--match-head-commit`)은 GitHub에 남지 않아 확인하지 못했다(머리는 머지 때까지 `087ca3a`였다) |

**마지막 칸 — 2026-10-09, 헤드리스 새 세션이 닫았다(§5b의 두 조건).** 갱신(0.2.41 캐시 폴더 생성 10:00:14 KST, 그 dist 파일
10:00:17) 뒤 `claude -p`로 띄운 새 세션(10:04:10 시작)이 `grok_build_status`를 불렀고, 도구의 원래 결과(stream-json)에
`serverVersion: 0.2.41`이 있었다. 그 세션의 직계 MCP 자식의 명령줄은 `…/grok-marketplace/grok/0.2.41/mcp-server/dist/index.js`였다
(`Win32_Process`). 검증자가 10:16:57에 따로 띄운 세션도 같았고(원래 결과 `serverVersion: 0.2.41`), 그쪽은 MCP 자식의 명령줄을 세
방법(`Win32_Process`, PEB 읽기, `NtQueryInformationProcess`의 명령줄 클래스(60))으로 읽어 일치를 봤다. 유지보수자가 띄운 그
헤드리스 세션은 검증자가 볼 때 이미 끝나 그 시작 시각과 MCP 자식을 다시 읽을 수 없었고, 그 대화 기록의 원래 결과가 0.2.41이었다.
검증자의 프로세스 조회(10:16)에서 이미 떠 있던 VS Code 세션 둘(유지보수자가 작업하던 세션 포함)은 0.2.39 MCP 자식을 물고
있었다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.40 (2026-10-09) · A51, 머지 전 검토 3회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`(`c67a486`) 트리 = PR #164 최종 커밋(`f9340d5`)의 트리(`ce1e4d0…`) — squash가 빠뜨린 것 없음. ⚠️ `f9340d5`는 3회차 검토(`2da8f4e` 대상)의 지적을 고친 커밋(테스트·주석·문서 — 번들은 그대로)이고 머지 전에 다시 검토하지 않았다(머지 뒤 검토는 CHANGELOG). 머지는 직전에 읽은 머리(`f9340d5`)에 고정했고(`--match-head-commit` — GitHub에는 남지 않는다), squash 메시지는 네 커밋 메시지를 잇지 않고 최종 상태로 정리해 넣었다 |
| CI | 푸시한 머리 커밋마다(4회, 최종 `f9340d5` 포함) 두 작업 green |
| 태그·릴리스 | 머지 직후 `v0.2.40` (annotated, `c67a486`) + GitHub 릴리스, `check-release-tag.mjs` **ok**. 본문은 CRLF 기준 5,320자(한도 안), 링크 없음. 저장된 본문 = main의 노트(개행 정규화 뒤) |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = PR 최종 커밋의 blob = 마지막으로 검토한 `2da8f4e`의 blob (`20bd0ba…` / `f724b66…`) |
| 설치본 갱신 | 클론 먼저(`claude plugin marketplace update` 뒤 클론 HEAD `c67a486`) → `0.2.39 → 0.2.40`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **15/15** · 캐시 **15/15**(`serverVersion=0.2.40`) — 새 A51 칸 포함 |
| 배포 번들 재현 | A51 하네스를 설치된 캐시의 `mcpcall.mjs`에 겨눠 102가지(89 + 반례 검토의 가설 13)를 `grok_build_status`로 다시 쟀다 — 설계상 차이 셋 밖의 불일치 0, 가짜 값 누출 0. 같은 캐시로 루프백 위임 셋: 제공자의 `api_key`·`env_key`를 물려받는 두 모양은 caveat을 싣고 막히지 않았고(요청에 그 제공자 키가 실렸다) 이력 행에는 caveat이 없었다. 자체 `env_key`가 물려받기를 막는 모양은 caveat이 없었다 |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(여기 적은 것만 — 모두 성립): 머지 내용·태그·릴리스·dist blob — 검증자, GitHub REST API(PR의 head·merge 커밋과 커밋 수, 커밋의 부모·트리, 태그 객체, contents·trees의 sha). 릴리스 본문 — 검증자가 저장된 본문과 main의 노트를 개행 정규화 뒤 비교(같다; 저장된 본문은 CRLF 5,320자, 링크 없음). 설치본 — 검증자가 클론의 `.git/HEAD`·`refs/heads/main`·`FETCH_HEAD`(`c67a486`)와 `installed_plugins.json`(0.2.40), 클론·캐시의 `plugin.json`·`package.json`으로. 캐시 blob — 검증자, PowerShell/.NET SHA1. 5a — 검증자가 **같은** `accept-release` 두 명령을 다시 돌려 15/15(같은 방법의 반복). 마지막 칸 — 검증자가 따로 띄운 세션 둘(아래). 배포 번들 재현은 다시 재지 않았다 — 유지보수자의 한 번뿐이다 |

**마지막 칸 — 2026-10-09, 헤드리스 새 세션이 닫았다(§5b의 두 조건).** 갱신(0.2.40 캐시 디렉터리 생성 05:10:45 KST) 뒤
`claude -p`로 띄운 새 세션(05:12:03 시작)이 `grok_build_status`를 불렀고, 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.40`이
있었다. 그 세션을 조상으로 둔 MCP 자식의 명령줄은 `…/grok-marketplace/grok/0.2.40/mcp-server/dist/index.js`였다(`Win32_Process`).
검증자가 05:20에 따로 띄운 세션 둘(VS Code에 든 `claude.exe`와 PATH의 `claude`, 서로 다른 빌드)도 같았고, 그쪽은 MCP 자식의
명령줄을 세 방법(PEB 읽기, `NtQueryInformationProcess`의 명령줄 클래스(60), `Win32_Process`)으로 읽어 일치를 봤다. 그 조회(05:21)와 유지보수자의 재조회
모두에서 이미 떠 있던 세션 둘(유지보수자 세션 포함)은 0.2.39 MCP 자식을 물고 있었다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.39 (2026-10-05) · A50, 머지 전 검토 5회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`(`b43bfa5`) 트리 = 검토를 마친 PR #162 최종 커밋(`c05d46a`)의 트리(`fb880d9…`) — squash가 빠뜨린 것 없음 |
| CI | 푸시한 머리 커밋마다(5회, 최종 `c05d46a` 포함) 두 작업 green |
| 태그·릴리스 | 머지 직후 `v0.2.39` (annotated, `b43bfa5`) + GitHub 릴리스, `check-release-tag.mjs` **ok**. 본문은 CRLF 기준 4,203자(한도 안), 링크 없음. 저장된 본문 = main의 노트(개행 정규화 뒤) |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = 검토한 커밋의 blob (`b988081…` / `e8bb1dd…`) |
| 설치본 갱신 | 클론 먼저(`claude plugin marketplace update` 뒤 클론 HEAD `b43bfa5`) → `0.2.38 → 0.2.39`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **14/14** · 캐시 **14/14**(`serverVersion=0.2.39`) |
| 배포 번들 재현 | 같은 하네스를 설치된 캐시에 겨눠 A50 시나리오를 쿼터 0으로 다시 쳤다(그중 한 번은 프로세스 표본으로 그 캐시의 `mcpcall.mjs`와 0.2.39 `dist/index.js`가 뜬 것을 봤다; 나머지는 어느 사본이 떴는지 기록이 없지만 두 dist는 개행 정규화 뒤 같다). push·`gh`·MCP 거부(1.0.13·1.0.44·1.0.46), 쓰기·커밋 거부(1.0.46), 파일 읽기는 되고 `git status`는 거부(1.0.46). 부수 효과는 모두 0 |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(여기 적은 것만 — 모두 성립): 머지 내용·태그·릴리스·dist blob — 검증자, GitHub REST API(커밋의 트리, PR의 head·merge 커밋, 태그 객체, contents·trees의 sha). 릴리스 본문 — 검증자가 저장된 본문과 main의 노트를 개행 정규화 뒤 비교(같다; 저장된 본문은 CRLF, 링크 없음). 설치본 — 검증자가 클론의 `.git/HEAD`·`refs/heads/main`(`b43bfa5`)·reflog와 `installed_plugins.json`(0.2.39)으로. 캐시 blob — 검증자, PowerShell/.NET SHA1. 5a — 검증자가 **같은** `accept-release` 두 명령을 다시 돌려 14/14(같은 방법의 반복). 배포 번들 재현 — 검증자가 0.2.39·0.2.38 캐시 번들의 plan argv를 정적으로 읽고(0.2.39에만 `PLAN_DENY_ARGS`), 실행 산출물(bare 원격의 ref, 가짜 `gh`·MCP의 기록, 저장소 로그)을 직접 읽었다. 마지막 칸 — 검증자가 따로 띄운 세션(아래) |

**마지막 칸 — 2026-10-05, 헤드리스 새 세션이 닫았다(§5b의 두 조건).** 갱신(0.2.39 캐시 디렉터리 생성 06:55:06 KST) 뒤
`claude -p`로 띄운 새 세션(06:58:32 시작)이 `grok_build_status`를 불렀고, 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.39`가
있었다. 그 세션을 조상으로 둔 MCP 자식의 명령줄은 `…/grok-marketplace/grok/0.2.39/mcp-server/dist/index.js`였다(`Win32_Process`).
검증자가 07:09:47 KST에 따로 띄운 세션도 같았고, 그쪽은 프로세스를 WMI 없이(NT API) 읽고 WMI로 교차 확인했다. 그 조회에서
2026-09-30에 시작된 세션 둘은 0.2.37 MCP 자식을 물고 있었다 — 재시작 전까지 옛 번들이다.

### 실행 기록 — v0.2.38 (2026-10-04) · fast-uri 3.1.8, 머지 전 검토 2회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`(`ca6936a`) 트리 = 검토를 마친 PR #160 최종 커밋(`d5c43dc`)의 트리(`ed63590…`) — squash가 빠뜨린 것 없음 |
| CI | 푸시한 머리 커밋마다(3회, 최종 `d5c43dc` 포함) 두 작업 green |
| 태그·릴리스 | 머지 직후 `v0.2.38` (annotated, `ca6936a`) + GitHub 릴리스, `check-release-tag.mjs` **ok**. 본문은 CRLF 기준 3,167자(한도 안), 링크 없음 |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = 검토한 커밋의 blob (`41aa485…` / `fd295ca…`) |
| 설치본 갱신 | 클론 먼저(`claude plugin marketplace update` 뒤 클론 HEAD `ca6936a`) → `0.2.37 → 0.2.38`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **14/14** · 캐시 **14/14**(`serverVersion=0.2.38`) |
| 배포 번들 재현 | 설치된 두 캐시에서 3.1.8에만 있는 줄(고정 문자열)이 0.2.37 **0**, 0.2.38 **1**. 권고의 예제를 npm 패키지로 돌렸다 — 3.1.7은 `parse("//%41.com").host`가 `A.com`이고 `equal("//%41.com","//a.com")`이 `false`, 3.1.8은 `a.com`·`true` |
| 경보·PR | 경보 #30은 머지 8초 뒤(12:16:13Z) fixed, #157은 2분 뒤(12:18:21Z) Dependabot이 닫았다 |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(여기 적은 것만 — 모두 성립): 머지 내용·태그·릴리스·dist blob — 검증자, GitHub REST API(커밋의 트리, 태그 객체, contents의 sha). 릴리스 본문 — 검증자가 저장된 본문과 main의 노트를 개행 정규화 뒤 비교(개행만 다르고 같다; 저장된 본문은 CRLF, main의 노트 blob은 LF). 설치본 — 검증자가 클론의 `.git/HEAD`가 가리키는 `refs/heads/main`(`ca6936a`)과 `installed_plugins.json`(0.2.38)으로. 캐시 blob — 검증자, PowerShell/.NET SHA1. 5a — 검증자가 **같은** `accept-release` 두 명령을 다시 돌려 14/14(같은 방법의 반복). 배포 번들 재현 — 검증자가 Select-String·IndexOf로 같은 0/1을 얻었고, 각 캐시 번들에서 떼어 낸 fast-uri 코드로 권고의 예제를 돌려 0.2.37 `A.com`·`false`, 0.2.38 `a.com`·`true`. 경보·PR — 검증자, GraphQL과 #157의 이벤트(봇이 닫았다). 마지막 칸 — 검증자가 따로 띄운 세션(아래) |

**마지막 칸 — 2026-10-04, 헤드리스 새 세션이 닫았다(§5b의 두 조건).** 갱신(0.2.38 캐시 디렉터리 생성 21:17:11 KST) 뒤
`claude -p`로 띄운 새 세션(21:18:55 시작)이 `grok_build_status`를 불렀고, 도구의 원래 결과(stream-json)에 `serverVersion: 0.2.38`이
있었다. 그 세션을 조상으로 둔 MCP 자식의 명령줄은 `…/grok-marketplace/grok/0.2.38/mcp-server/dist/index.js`였다(`Win32_Process`).
검증자가 21:39:33 KST에 따로 띄운 세션도 같았고, 그쪽은 프로세스를 WMI 없이(NT API) 읽고 WMI로 교차 확인했다. 유지보수자의 그
`Win32_Process` 조회(21:18:55–21:19:15)에서는 이미 떠 있던 세션 둘(유지보수자 세션 포함)이 0.2.37 MCP 자식을 물고 있었다 — 재시작
전까지 옛 번들이다.

### 실행 기록 — v0.2.37 (2026-09-28) · 감사의 문서 항목과 A49, 머지 전 검토 11회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`(`4844f0c`) 트리 = 검토를 마친 PR #150 최종 커밋(`7e8e8f5`)의 트리(`d23e8631…`) — squash가 빠뜨린 것 없음 |
| CI | 푸시한 머리 커밋마다(12회, 최종 `7e8e8f5` 포함) 두 작업 green — PR 트리거라 PR의 커밋 25개 중 나머지 13개는 그 자체로는 CI가 돌지 않았다 |
| 태그·릴리스 | 머지 직후 `v0.2.37` (annotated, `4844f0c`) + GitHub 릴리스, `check-release-tag.mjs` **ok**. 본문은 CRLF 기준 17,436자(한도 안), 링크 없음. 머지 뒤 굵은 글씨 하나가 렌더되지 않아(닫는 `**`가 `)` 뒤·글자 앞) 노트를 고치고 릴리스 본문을 main의 노트로 갱신했다(06:35:11Z) — 태그 안의 파일과는 그 한 곳만 다르다 |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** = 검토한 커밋의 blob (`2d1e95c…` / `ecfadd5…`) |
| 설치본 갱신 | 클론 먼저 → `0.2.36 → 0.2.37`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **14/14** · 캐시 **14/14**(`serverVersion=0.2.37`) |
| 배포 번들 재현 | 태그를 `git archive`로 떠 컨테이너에서 대역 grok(커밋 뒤 exit 1·캡 초과·완료)으로 쳤다(쿼터 0). v0.2.37은 세 결말 모두 `committed: true`·이력 `committed: true`이고, 안내가 폴더와 이전 커밋을 작은따옴표로 이름 댄다. 같은 조건의 v0.2.36은 exit 1·캡 초과에서 `committed`가 결과에도 이력 행에도 없었다(이력 행 자체는 남았다) |
| 독립 재도출 | 다시 잰 것과 누가 무엇으로(여기 적은 것만 — 모두 성립): 머지 내용·태그·dist blob·**갱신 전** 릴리스 본문 — 검증자, GitHub REST API. 설치본 갱신 — 검증자가 `claude plugin list`(0.2.37 enabled)와 마켓플레이스 클론 HEAD(`4844f0c`)로. 캐시 blob — 검증자, .NET SHA1과 `git hash-object --no-filters`. 마지막 칸 — 검증자가 따로 띄운 세션(도구의 원래 결과를 stream-json으로)과 NT API 프로세스 조회. 5a — 검증자가 **같은** `accept-release` 두 명령을 다시 돌려 14/14(같은 방법의 반복). 배포 번들 재현 — 기록 검토자가 같은 태그 아카이브(바이트가 `git archive`와 같음을 확인)로 다시 돌려 같은 결과. **갱신 뒤** 릴리스 본문(위 태그·릴리스 칸) — 갱신 직후 유지보수자가, 이어 #152의 기록 검토가 다른 비교로 main의 노트와 같고 태그 파일과 한 줄 다름을 확인(검증자는 갱신 전에 끝났다). CI — GitHub의 run 기록이 원천이고, #151·#152의 기록 검토가 그 기록을 다시 읽었다(run 12개, 모두 green) |

**마지막 칸 — 2026-09-28, 헤드리스 새 세션이 닫았다(§5b의 두 조건).** 갱신(0.2.37 캐시 디렉터리 생성 15:08:13) 뒤
`claude -p`로 띄운 새 세션(15:09:14 시작)이 `grok_build_status`를 불러 `serverVersion=0.2.37 ready=true billing=subscription`이라고
답했고(모델의 한 줄 답), 그 세션을 부모로 둔 MCP 자식의 명령줄은 `…/grok-marketplace/grok/0.2.37/mcp-server/dist/index.js`였다
(`Win32_Process`, 조상 사슬로 그 세션을 확인). 검증자가 15:14:32에 따로 띄운 세션도 같았고, 그쪽은 도구의 원래 결과를
stream-json으로 잡았다(NT API 조회). 그 시각 이미 떠
있던 세션 셋은 0.2.35 프로세스를 물고 있었다 — 재시작 전까지 옛 번들이다.

⚠️ **`installed_plugins.json`의 `gitCommitSha`는 설치된 커밋의 증거가 아니다.** 갱신 뒤 `version`·`installPath`·
`lastUpdated`는 0.2.37이었는데 `gitCommitSha`는 옛 커밋(`4a460ca`, PR #95)을 가리켰다 — `claude plugin update`가 이 칸을
고치지 않는 것으로 보인다. 신원은 위처럼 캐시 blob과 새 세션의 명령줄로 잰다.

### 실행 기록 — v0.2.36 (2026-09-28) · 전체 감사의 결함 12건(A37~A48), 머지 전 검토 27회차 뒤

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`(`274c090`) 트리 = 검토를 마친 PR #148 최종 커밋(`854fd3d`)의 트리(`06348151…`) — squash가 빠뜨린 것 없음 |
| CI | 이 브랜치의 첫 CI(27회차 내내 푸시되지 않았다)에서 windows가 A38 실제 git 테스트 하나를 떨어뜨렸다 — 러너 TEMP의 8.3 짧은 이름. 재현 뒤 테스트를 고쳐 두 작업 green(`CHANGELOG` 118) |
| 태그·릴리스 | 머지 직후 `v0.2.36` (annotated) + GitHub 릴리스, `check-release-tag.mjs` **ok**. 본문은 한도(125,000자) 안이고, 옮긴 회차별 기록으로 가는 절대 링크가 릴리스 페이지에서 열린다(HTTP 200) |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (`9b9464c…` / `eaaa273…`) |
| 설치본 갱신 | 클론 먼저 → `0.2.35 → 0.2.36`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **14/14** · 캐시 **14/14** |
| 배포 번들 재현 | 캐시 안의 `mcpcall.mjs`로(쿼터 0): A44 — 영어 `token` 작업이 `HIGH`·Claude 유지. A46 — 하네스가 먼저 넘어졌다: `mcpcall.mjs`가 인자의 `timeout_ms`에 30초를 더해 자기 타이머로 쓰는데 3e9가 32비트를 넘어 1ms가 됐다(A46이 제품에서 고친 모양 그대로 — 다음 릴리스에서 고친다). 제품의 거절은 테스트가 고정한다 |

**마지막 칸 — 2026-09-28, 헤드리스 새 세션이 닫았다. 이번에는 §5b의 두 조건을 모두 쟀다.** 갱신(캐시 디렉터리 생성
00:34:19) 뒤 `claude -p`로 띄운 새 세션(00:35:08 시작)의 `grok_build_status`가 `serverVersion=0.2.36 ready=true
billing=subscription caveat=none`을 돌려줬고, 그 세션을 부모로 둔 MCP 자식의 명령줄은
`…/grok-marketplace/grok/0.2.36/mcp-server/dist/index.js`였다(`Win32_Process`). 캐시 = 태그 blob은 위에서 두 방법으로 쟀다.

### 실행 기록 — v0.2.35 (2026-09-25) · Windows에서 grok이 여는 이름으로 세션을 찾는 런

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main` 트리 해시 = 검토를 마친 PR 최종 커밋(`1454ef2`)의 트리(`d447e2c…`) — squash가 빠뜨린 것 없음 |
| 태그·릴리스 | 머지 직후 `v0.2.35` (annotated) + GitHub 릴리스(Latest), `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (`b8b3ad6…` / `c1fe99e…`) |
| 설치본 갱신 | 클론 먼저 → `0.2.34 → 0.2.35`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **14/14** · 캐시 **14/14** (새 `A36` 칸 포함 — 수정 없는 0.2.34 설치본은 그 칸만 실패, 13/14) |
| **끝단 (A36)** | 합성 세션으로 grok과 나란히(쿼터 0): `GROK_HOME=<dir>.` → grok "logged in", 번들 `ok: true` / `<dir> ` → grok "not authenticated", 번들 `not_logged_in` + 공백을 말하는 메모. `npm run probe:home` 728회, 건너뜀 0, 불일치 0 |

**마지막 칸 — 2026-09-25, 헤드리스 새 세션이 닫았다.** 갱신 뒤 `claude -p`로 띄운 새 세션의 `grok_build_status`가
`serverVersion=0.2.35 ready=true billing=subscription caveat=none`을 돌려줬다. 캐시 = 태그 blob은 위에서 두 방법으로 쟀다.
⚠️ **이번 런은 세션 프로세스의 명령줄·시작 시각(§5b의 두 번째 조건)을 재지 않았다** — 새 세션의 자기보고, 버전 키 캐시에
0.2.35만 설치된 목록, 캐시 = 태그 blob으로 닫았다. 명령줄까지 보려면 다음 세션에서 떠 있는 MCP 자식의 경로를 확인하면 된다.

### 실행 기록 — v0.2.34 (2026-09-25) · 상대 경로 `GROK_HOME`을 grok처럼 푸는 런

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main` 트리 해시 = 검토를 마친 브랜치 최종 커밋(`e1c1fec`)의 트리(`3ad4495…`) — squash가 빠뜨린 것 없음 |
| 태그·릴리스 | 머지 직후 `v0.2.34` (annotated) + GitHub 릴리스, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (`d74a1ea…` / `ab0aa7e…`) |
| 설치본 갱신 | 클론 먼저 → `0.2.33 → 0.2.34`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **13/13** · 캐시 **13/13** (새 `A35` 검사 포함 — 수정 없는 0.2.33 설치본은 그 칸만 실패, 12/13) |
| **끝단 (A35)** | 설치된 0.2.34 번들로 원 재현 스크립트를 다시 돌렸다(합성 세션·가짜 키, 쿼터 0). hook 통과, status `ready: true` + caveat + 메모, 위임은 작업 폴더에서 grok을 띄움(합성 401 → `auth_error`). 가상 폴더에 세션을 심어 둬도 worktree 위임은 268 ms에 거절되고 worktree는 0개. `grok_cli --cwd`는 통과, `--cwd`가 없으면 거부하며 확인한 홈을 말함 |

**마지막 칸 — 2026-09-25, 헤드리스 새 세션이 닫았다.** `claude -p`로 새 세션을 띄웠다. claude.exe 73544(00:11:03 시작,
캐시 갱신 뒤)의 MCP 자식 49676이 `…/grok/0.2.34/mcp-server/dist/index.js`로 떴고, 그 세션의 `grok_build_status`가
`serverVersion=0.2.34 ready=true billing=subscription caveat=none`을 돌려줬다. 캐시 = 태그 blob은 위에서 쟀다 — §5b 조건
전부. **v0.2.34 런은 열린 칸 없이 끝났다.**
⚠️ **하네스 오류:** 첫 시도는 MCP 명령줄을 역슬래시만 맞는 정규식으로 찾아 아무것도 못 봤다(세션 답은 같았다). 이 명령줄은
`…\grok\0.2.34/mcp-server/…`처럼 **구분자가 섞여** 있다 — 구분자에 무관한 패턴으로 다시 쟀다.
⚠️ **관측:** 같은 시각 다른 세션이 띄운 grok 워커(worktree 리뷰 위임)가 이 플러그인의 **0.2.34 사본**을 자식으로 띄웠다 —
grok은 설치된 플러그인을 워커에 로드한다(계약 §14). 그 사본이 스스로 거절하려면 위임한 세션의 서버가 0.2.32 이상이라
`GROK_BUILD_WORKER`를 붙여야 한다(A34). 그 grok은 확인 전에 끝나 위임한 서버의 버전은 재지 못했다. 그 시각 0.2.31 서버가
다섯, 0.2.32가 하나 떠 있었다 — **옛 세션은 재시작해야** A34 보호와 이 릴리스를 받는다.

### 실행 기록 — v0.2.33 (2026-09-24) · 설정 파일의 모델별 키를 `billing` 옆에 알리는 런

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main` 트리 해시 = 검토를 마친 브랜치 최종 커밋의 트리(`0b24646…`) — squash가 빠뜨린 것 없음 |
| 태그·릴리스 | 머지 직후 `v0.2.33` (annotated) + GitHub 릴리스, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (`6f85e49…` / `cb21acb…`) |
| 설치본 갱신 | 클론 먼저 → `0.2.32 → 0.2.33`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 blob id = **태그 blob** — `git hash-object --path`와 직접 계산(CRLF→LF 뒤 sha1), 두 방법 일치 |
| 5a 헤드리스 | `accept-release` 레포 **12/12** · 캐시 **12/12** (새 `caveat` 검사 포함 — 기능 없는 0.2.32 설치본은 그 칸만 실패, 11/12) |
| **끝단 (`billingCaveat`)** | 캐시 수락의 `caveat` 칸: 임시 홈에 둔 가짜 모델 키를 status가 보고하고 값은 싣지 않음(쿼터 0). 합성 `GROK_HOME` 실측(배포 번들): status가 모델 둘을 보고, 위임은 막히지 않고 401로 끝나며 caveat를 싣고, 이력 행엔 없음 |
| 회귀 재측정 (Linux) | `config.toml`이 FIFO·`/dev/zero` 링크: 머지 전 검토 이전 번들은 status 8초·route 3초 무응답 → 태그와 같은 blob의 번들은 70ms·2ms(`config_unreadable`) |

**마지막 칸 — 2026-09-24, 헤드리스 새 세션이 닫았다.** 갱신한 세션(MCP pid 21468)은 여전히 `…/grok/0.2.31/…`을
물고 있어서 `claude -p`로 **새 세션**을 띄웠다. claude.exe 23628(21:17:44 시작, 캐시 갱신 직후)의 MCP 자식 22244가
`…/grok/0.2.33/mcp-server/dist/index.js`로 떴고, 그 세션의 `grok_build_status`가
`serverVersion=0.2.33 ready=true billing=subscription caveat=none`을 돌려줬다. 이 머신의 실제 설정에는 살아 있는
모델별 키가 없다는 뜻이며, 모델 이름은 출력하지 않게 했다. 캐시 = 태그 blob은 위에서 쟀다 — §5b 조건 전부.
**v0.2.33 런은 열린 칸 없이 끝났다.** ⚠️ 그 시각 떠 있던 세션 6개(0.2.31 다섯, 0.2.32 하나)는 **재시작해야**
0.2.32의 A34 보호와 0.2.33의 경고를 받는다 — 세션은 시작할 때의 MCP 프로세스를 문다.

### 실행 기록 — v0.2.32 (2026-09-24) · 워커가 다시 띄운 사본이 거절하는 것을 끝단에서 본 런

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`을 `git grep`으로 21항목(가드·거절·배선·번들·probe·수락 검사·버전·문서) |
| 태그·릴리스 | 머지 직후 `v0.2.32` (annotated) + GitHub 릴리스, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (`61f3bc8…` / `54ea178…`) |
| 설치본 갱신 | 클론 먼저 → `0.2.31 → 0.2.32`, `plugin list` enabled |
| 캐시 바이트 신원 | 개행 정규화 git blob id = **태그 blob** (`index.js`·`hook.js` 둘 다) |
| 5a 헤드리스 | `accept-release` 레포 **11/11** · 캐시 **11/11** (새 A34 검사 포함) |
| **끝단 (A34)** | 바깥 0.2.32(`mcpcall.mjs`) → 워커가 로드한 **설치된 `…/0.2.32/…` 사본**의 `grok_build_delegate` 호출 → grok 이벤트 `success: false`, **2ms**, `reason: inside_grok_worker`. 중첩 이력 행 0, 대상 디렉터리 파일 0. 수정 전(재현 M2c)은 `success: true`, 10.7초, 파일 생성 |
| 전제 감시 | `probe:contract`의 `workerMarker` → `reached: true` (1.0.30 win32, 1.0.41 Linux) |

**마지막 칸 — 2026-09-24, 헤드리스 새 세션이 닫았다.** 갱신한 세션(MCP pid 21468)은 여전히 `…/grok/0.2.31/…`를
물고 있어서, 사람의 재시작 대신 `claude -p`로 **새 세션**을 하나 띄웠다: claude.exe 36332(17:30 시작, 캐시 갱신
01:57 이후)의 MCP 자식 57164가 `…/grok/0.2.32/mcp-server/dist/index.js`로 떴고, 그 세션의 `grok_build_status`가
`serverVersion=0.2.32 ready=true billing=subscription`을 돌려줬다. 캐시 = 태그 blob은 위에서 쟀다 — §5b 조건 전부.
**v0.2.32 런은 열린 칸 없이 끝났다.** ⚠️ **A34 보호는 재시작한 세션부터 작동한다** — 표식은 바깥 서버가
붙이므로, 0.2.31 프로세스를 문 세션의 워커는 설치본이 0.2.32여도 표식 없이 뜬다.

### 실행 기록 — v0.2.31 (2026-09-23) · 못 잰다고 적어둔 것을 Docker로 잰 런

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main` 6항목 (신호 배열·앵커·dist 인라인·A33 테스트·계약 §13·릴리스 노트) |
| 태그·릴리스 | 머지 직후 `v0.2.31` (annotated) + GitHub 릴리스 |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (양쪽) |
| 설치본 갱신 | 클론 먼저 → `0.2.30 → 0.2.31` |
| **캐시 바이트 신원** | 개행 정규화 sha256(캐시) = **태그 blob** (`index.js`·`hook.js` 둘 다) |
| 5a 헤드리스 | `accept-release` **레포 10/10 · 캐시 10/10** |
| 라이브 재현 | **캐시 번들**을 리눅스 컨테이너에서 띄워 A33 재현 페이로드 재타격 — 처리군이 `GROK_SANDBOX`를 지목, 통제군 불변 |
| 번들 자기보고 | 캐시 번들의 `grok_build_status` → **`serverVersion: 0.2.31`** |

**마지막 칸(새 세션)은 이번에도 남았고, 이번엔 그 이유를 직접 봤다.** `Win32_Process`로 재보니
이 세션이 물고 있는 MCP는 `…/grok/**0.2.25**/mcp-server/dist/index.js` 3개(시작 09-21~22)였다.
즉 이 세션의 `/grok:status`는 갱신 실패가 아니라 **6개 릴리스 전 프로세스**를 말한다.
**프로세스 명령줄이 `serverVersion` 자기보고보다 강한 증거라는 규칙이 여기서 실물로 확인됐다** —
자기보고만 봤다면 "왜 안 올라갔지"로 잘못 읽었을 것이다.

**마지막 칸 — 2026-09-24, 새 세션이 닫았다. v0.2.31 런은 열린 칸 없이 끝났다.** §5b의 조건을 모두 쟀다:

| 확인 | 값 |
|---|---|
| 세션 프로세스 | claude.exe pid 32896, 00:08:03 시작 → 자식 MCP pid 21468의 명령줄이 `…/grok/0.2.31/…` |
| 로드 순서 | 캐시 mtime 09-23 22:49:37 → 세션 시작 09-24 00:08:03 |
| 캐시 = 태그 blob | 개행 정규화 git blob id가 태그와 일치 — `index.js` `511453f…` · `hook.js` `d4b5403…` (`origin/main`도 같은 객체, blob의 CR 0개) |
| 자기보고 | 그 세션의 `grok_build_status` → `serverVersion: 0.2.31` · `ready: true` · `subscription` |
| 5a 재확인 | `accept-release` 레포 10/10 · 캐시 10/10 |

그리고 어제 세션을 붙잡고 있던 `0.2.25` 프로세스는 사라졌다 — 떠 있는 플러그인 MCP 6개가 전부 `0.2.31`이었다.
**이 점검이 A34를 찾았다:** 그중 하나의 부모가 claude.exe가 아니라 **grok.exe**였다(계약 §14).

### 실행 기록 — v0.2.29 (2026-09-22) · 집계가 받은 데이터보다 많이 말했다

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main` 6항목 (`totalUnscoped` 수용·호출부 전달·metered 조건·칭찬 조건·한글·버전) |
| 태그·릴리스 | 머지 직후 `v0.2.29`, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (양쪽) |
| 설치본 갱신 | 클론 먼저 → `0.2.28 → 0.2.29` |
| 5a 헤드리스 | `accept-release` 캐시 **10/10** (번들이 `0.2.29` 보고) |
| **라이브 확인** | 스코프 호출이 "다른 경로에 **907건**" — 같은 순간 비필터 total도 907 |

### 실행 기록 — v0.2.28 (2026-09-22) · remove가 지우라고 하지 않은 브랜치

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main` 6항목 (가드·`-d` 유지·새 테스트·픽스처 현실화·한글 보존·버전) |
| 태그·릴리스 | 머지 직후 `v0.2.28`, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (양쪽) |
| 설치본 갱신 | 클론 먼저 → `0.2.27 → 0.2.28` |
| 5a 헤드리스 | `accept-release` 캐시 **10/10** (번들이 `0.2.28` 보고) |

**이 릴리스는 v0.2.27 감사가 보지 않은 곳에서 나왔다.** 그 감사는 `env.ts`·`server.ts`만 Grok에게
보여줬고, `worktree.ts`(858줄, 유일하게 되돌릴 수 없는 삭제)는 손대지 않았다.

⚠️ **모듈별 감사 현황의 원천은 소스의 마커이고, 마커는 둘이다** —
`grep -rlnE "FOUND BY GROK|AUDITED BY GROK" mcp-server/src/`. 여기 목록을 적으면 낡는다.
**2026-09-23 정정:** 이 줄은 처음에 `FOUND BY GROK` 하나만 원천이라고 적었고 **그게 거짓이었다** —
그 마커는 결함이 나왔을 때만 남으므로, 깨끗하게 감사한 모듈이 미감사로 보였다(`auth.ts`·`hook.ts`가
실제로 그랬다). v0.2.30부터 **결함 없음도 `AUDITED BY GROK <날짜>, no finding` + 던진 주장 + 판정으로
그 자리에 남긴다.**

### 실행 기록 — v0.2.27 (2026-09-22) · 은닉성·고아·불필요 감사

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`을 **내용으로** 8항목 확인 (env.ts 근거·키 삭제 유지·description 3건·상수 제거·가드·샘플 인용·한글 보존·버전) |
| 태그·릴리스 | 머지 직후 `v0.2.27`, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main` dist blob = **태그 blob** (양쪽) |
| 설치본 갱신 | 클론 먼저 → `0.2.26 → 0.2.27` |
| 캐시 번들 신원 | 캐시 = 태그 blob, 개행 정규화 sha256 **둘 다 일치** |
| 5a 헤드리스 | `accept-release` 캐시 **10/10** (번들이 `0.2.27` 보고) |
| 사용자 변경 도달 확인 | 캐시 번들에 새 고지 문구 **3건** (툴 description) |

**감사가 무엇을 봤고 무엇을 안 봤는지가 이 기록의 요점이다.** Grok에게 보여준 것은 `env.ts`와
`server.ts`뿐이었다. **`worktree.ts`(858줄, 되돌릴 수 없는 삭제)는 보지 않았고**, 바로 다음
후속작업이 거기서 결함을 찾았다(v0.2.28). 감사의 완결성은 "무엇을 봤는가"가 아니라
**"무엇을 아직 안 봤는가"** 로 판단한다.

⚠️ **하네스가 2번 틀렸다.** ① 문서 링크 검사기가 dangling **194건**을 냈는데 전부 오탐이었다 —
레포 루트 기준 경로를 문서 자신의 디렉터리 기준으로 풀었다. 고치니 5건, 그 5건도 이름이 바뀌기 전
파일을 "만들어라"라고 적은 과거 계획서라 **실제 dangling은 0건**. ② heredoc 역슬래시 함정을
**세 번 더** 밟았다.

### 실행 기록 — v0.2.26 (2026-09-22) · Grok 4.7 / grok CLI 1.0.30 대응

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`을 **내용으로** 확인 — 9개 항목(A28\~A32·B1\~B3·probe) 전부 존재, 버전 사이트 6곳 모두 `0.2.26` |
| 태그·릴리스 | 머지 직후 `v0.2.26` 태그 + 릴리스, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main`의 dist blob = **태그 v0.2.26의 blob** (`8f8592c…` / `6e48e66…`) |
| 설치본 갱신 | 클론 먼저 → `plugin update` **0.2.25 → 0.2.26** → `plugin list` 확인 |
| 캐시 번들 신원 | 캐시 = **태그 blob**, 개행 정규화 sha256 **둘 다 일치** |
| 5a 헤드리스 | `accept-release.mjs` 레포 **10/10** · 캐시 **10/10** (번들이 `0.2.26` 보고) |
| **A29 재현** | `["--minimal","cursor-worker","--help"]` — 수정 전 **spawn(exit 0)** → 지금 `blocked` |
| **A30 재현** | `["usage","<id>"]` — 수정 전 `blocked` → 지금 `ok`(exit 0), 실토큰·비용 반환 |
| **A28 재현** | `["-cp","Say ok and stop."]` — 수정 전 history **delta 0** → 지금 **delta 1** |
| **A32 재현** | 커밋을 요구한 같은 프롬프트 — 수정 전 HEAD 이동 + `filesChanged: []` → 지금 HEAD 불변, `committed: false`, `filesChanged: ["f.txt"]`, `model: grok-4.7-build` |
| **B1 재현** | 20초 타임아웃이 `sessionId` 반환 → **같은 id로 재개 성공**(grok이 맥락 유지) |

**남은 한 칸 — 새 세션의 `serverVersion`.** 이번에는 그 칸이 왜 남는지를 **직접 증거로** 남긴다:
`Win32_Process`로 본 이 세션의 MCP 프로세스(PID 24148)는 **2026-09-21 22:22:38**에 시작됐고
명령줄이 문자 그대로 `…/grok/0.2.25/…`를 가리킨다. 캐시 번들 mtime은 **2026-09-22 22:49:04**다.
그래서 이 세션의 `grok_build_status`는 `0.2.25`를 말한다 — **갱신 실패가 아니라 프로세스 고정이고,
명령줄의 버전 디렉터리가 자기보고 문자열보다 강한 증거다.** 다음 세션이 `grok_build_status`를 한 번
부르면 닫힌다.

**감사 방법:** 실측 프로브 9회 + 배포 번들 호출 8회, 코드·문서·테스트 **11축 병렬 감사**(에이전트
124개, 실패 0), 후보 112건 중 **101건이 적대적 검증 통과**(9건 기각·2건 보류), Grok 교차검증 6회.

⚠️ **Grok이 두 번 나를 교정했다.** ① `-cp`를 "인증 게이트도 통과"라고 보고했는데 `mayRunTurn`의
두 번째 경로가 `BOOLEAN_SHORTS`를 안 본다고 반증했다 — 배포된 `dist/hook.js`로 확인(빈 `GROK_HOME`
→ `deny`). 내 근거는 "인증된 상태에서 실행이 성공했다"였고 그건 게이트 미작동의 증거가 아니다.
② A32 접미사 초판이 `do NOT stage changes`까지 말해 스테이징만 요청한 작업을 거부했다 — 스테이징은
porcelain에 `M `로 보이고 HEAD도 안 움직여 검토 게이트를 우회하지 않는다. 좁혔다.

⚠️ **하네스가 3번 틀렸다.** ① 동시 실행 중인 감사 에이전트가 공용 스크래치패드에 쓴 파일이
`filesChanged`에 섞인 것을 결함으로 의심했다 — 래퍼는 정확했다. ② `--always-approve` 필요성
재측정은 사용자 `config.toml`의 `permission_mode = "always-approve"`가 오염시켜 **이 머신에서
측정 불가**다(계약 §6에 기록). ③ heredoc 역슬래시 함정을 **두 번 더** 밟았다 — A31이 고친 죽은
정규식과 같은 원인이다.

⚠️ **릴리스 체크리스트가 두 번 연속 실패했다.** `CONTRIBUTING`이 "테스트 없는 3곳, 이 목록이
잡는 유일한 수단"이라 적어둔 사이트들이 이미 낡아 있었다 — `package-lock.json` **0.2.24**(v0.2.25도
놓쳤다), `docs/03-plugin-spec.md` **0.2.23**. `handoff-version.test.ts`로 셋 다 묶었고, 나갔던
드리프트를 다시 주입해 **가드가 실제로 잡는 것**까지 확인했다.

### 실행 기록 — v0.2.25 (2026-09-13) · 감사가 연 결함 5건을 닫은 런

| 단계 | 결과 |
|---|---|
| 머지 내용 검증 | `origin/main`을 **내용으로** 두 방법(`git show` · `git grep`/`ls-tree`) 확인 — `realpathDeepest` 존재, 신규 3파일 존재, **낡은 문구 3개(F1·F2·F4 리터럴) 전부 사라짐** |
| 태그·릴리스 | 머지 직후 `v0.2.25` 태그 + 릴리스, `check-release-tag.mjs` **ok** |
| 산출물 동일성 | `origin/main`의 dist blob = **태그 v0.2.25의 blob** (`e52e9af…`) |
| 설치본 갱신 | 클론 먼저 → `plugin update` → `plugin list` **0.2.25** |
| 캐시 번들 신원 | 캐시 = 태그 blob, 개행 정규화 sha256 **둘 다 일치** |
| 5a 헤드리스 | `accept-release.mjs` 레포 **10/10** · 캐시 **10/10** (번들이 `0.2.25` 보고) |
| **F4 재현 (라이브)** | 같은 페이로드가 수정 전 **정확히 240초** 사망 → 수정 후 **606초에 `completed`**. 캐시 사본도 `930000ms`·"harness cap" 메시지 확인 |
| **F5 재현 (캐시 번들)** | 번들에 `realpathDeepest` 로직 존재, **옛 공동 catch 형태 없음**. 유닛 회귀 3건(심볼릭 링크·없는 leaf·win32 대소문자)은 CI의 ubuntu·windows 양쪽에서 통과 |

**감사 방법:** 네 항목군(릴리스 산출물 · 코드 · 문서의 실측 근거 · 고아/연결점)을 훑고, findings마다
**두 가지 독립 방법**으로 재도출한 뒤 **재검증 2회**(작업트리 / **새 클론**)를 돌렸다. F4는 3회
(소스 상수 · 실측 시간 · 상수를 1ms로 바꾼 대조). 적대적 리뷰가 F5를 찾았고(`GUARD_HAS_A_HOLE`),
수정본을 다시 물어 **`FIX_CLOSES_IT`** 을 받았다.

⚠️ **하네스가 5번 틀렸다 — 진짜 결함과 같은 수다.** 그중 둘은 새 함정이라 `CHANGELOG`에 남겼다:
**발췌를 리뷰시킬 때 끝 경계를 먼저 확인할 것**(`return` 직전에서 잘린 발췌가 "함수가 반환하지
않는다"는 오판을 만들었다 — Grok이 먼저 "잘린 것 같다"고 말해 잡혔다), **소스를 셸 문자열
이스케이프로 고치지 말 것**(`version.ts`를 깨뜨렸다 — `CLAUDE.md`가 이미 경고한 함정).

**남은 칸 하나:** 갱신 뒤 **새로 시작된 세션**의 `grok_build_status`가 `serverVersion: 0.2.25`를
말하는 것. 사람이 아니라 다음 세션이 닫는다 — 그리고 자기보고만으로는 부족하다는 §5b의 두 조건
(태그 blob 해시 · 세션 프로세스 시각)도 함께 본다.

---

## 6. 에이전트 규칙 (잔여 반복 방지)

1. **“다음 작업” 기본값 = 없음.** 사용자가 목표를 주기 전에는 polish PR을 열지 않는다.
2. 잔여를 말할 때 반드시 분류한다: **A 소비자 / B 수동 / C 보류 / D 제외 / E 새 기능(명시 요청 시)**.
3. A·B·C는 **이 레포 코드 PR로 닫지 않는다.** 문서 포인터만 갱신한다.
4. 새 기능은 `docs/00` 본질과 충돌하지 않을 때만, **done 정의를 먼저** 쓴 뒤 구현한다.
5. `CLAUDE.md` “다음 할 일”에는 **이 레포에서 당장 코딩할 항목만** 둔다. 없으면  
   `이 레포 범위 완료 — 외부/수동/보류는 docs/09` 한 줄.

---

## 7. 관련 링크

| 문서 | 역할 |
|---|---|
| `docs/06-roadmap.md` | Phase 체크리스트 |
| `docs/07-orchestrator-integration.md` | 소비자 기계 계약 |
| `examples/orchestrator-consumer.md` | 복사 의사코드 |
| `docs/08-getting-started-with-grok.md` | 사람 first-mile |
| `CONTRIBUTING.md` | tool 추가 시 dist/버전 규칙 |
