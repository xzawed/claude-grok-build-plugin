# Changelog

무엇이 언제 바뀌었는지의 **색인**이다. 항목 하나는 작업일(`## YYYY-MM-DD`, 최신이 위) 아래 `- `로 시작하는 한 줄이고,
무엇이 바뀌었는지와 원천만 적는다(300자 이하). 경위·수치·검토 회차는 원천에 쓴다: 릴리스는 `docs/releases/v<버전>.md`,
수락은 `docs/09` §5, 결함은 `docs/10`(고치면 그 릴리스 노트), 결정 근거는 `docs/specs/`·`docs/plans/`, 다시 밟을 함정은
`CLAUDE.md`에 한 줄. 원천이 따로 없는 작업(결함 0건인 감사 같은)은 그 한 줄이 기록이다.

항목은 평문 한 줄이다 — 줄을 나누지 않고, 제목·목록·인용 같은 블록 표기로 시작하지 않고, HTML·문자 참조(`&…;`)·이미지·
`$$`를 쓰지 않는다(`details`·`div`·`table`·`img`처럼 자기 항목 밖까지 닿을 수 있는 태그, `id`·`name` 속성, 주석·처리
명령·선언·CDATA, 문자 참조는 백틱 안에서도 안 된다 — 꺾쇠 없이 쓴다). 글자 사이에 붙여 쓴 `~` 둘은 `A50~A57, A59~A60`처럼
취소선이 될 수 있으니 범위의 `~`는 띄어 쓴다.

**옮기기 전의 항목 106개(2026-07-25 ~ 2026-10-09)는 맨 아래 "옮긴 항목 색인"에 날짜와 제목만 남겼다.** 제목의 `~`를
GitHub가 취소선으로 짝지으면 색인에는 `\~`로 적었다. 전문은 `docs/history/<작업일>.md`에 같은 제목으로, 글자 그대로
있다(옮긴 뒤로 고치지 않는다). 다른 문서가 "`CHANGELOG.md` v0.2.35"·"`CHANGELOG.md` 2026-09-12"처럼 가리키면 색인에서 그
버전·날짜를 찾아 그 파일로 간다(한 버전에 릴리스와 수락 두 줄이 있으면 제목으로 고른다). "CHANGELOG 57"·"CHANGELOG 19번"처럼
번호만 대면 그 문서가 다루는 릴리스 항목 안의 목록 번호다 — `docs/releases/v0.2.36-review.md`·`docs/09`의 번호는 v0.2.36
항목, `docs/releases/v0.2.37.md`의 번호는 v0.2.37 항목. 왜 이렇게 나눴는지는 `docs/specs/2026-10-09-changelog-index-design.md`.

**2026-10-09 ~ 2026-10-29의 한 줄 항목 58개(17일치)는 2026-11-28에 `docs/history/2026-10-09_2026-10-29.md`로 글자 그대로
옮기고, "옮긴 한 줄 항목 색인"에 날짜만 남겼다.** 날짜로 가리키면 그 색인에서 날짜를 찾아 그 파일의 같은 `## 날짜` 절로
가고, 버전으로 가리키면 그 파일에서 버전을 찾는다. 2026-10-09는 두 색인에 다 있다 — 그날 옮긴 여러 줄 항목은
`docs/history/2026-10-09.md`, 그날 새로 쓴 한 줄 항목은 새 파일이다. 왜 이렇게 옮겼는지는
`docs/specs/2026-11-28-changelog-second-move-out.md`.

지금 상태는 루트 `CLAUDE.md`, 제품 본질은 `docs/00-product-vision.md`. 이 머리말과 파일의 모양은
`mcp-server/test/changelog-shape.test.ts`가 지킨다.

## 2026-12-24

- v0.2.73 수락 — 레포·캐시 29/29, 고친 안내를 캐시 번들로 다시 확인, 새 헤드리스 세션에서 `serverVersion` 0.2.73(`docs/09` §5).
- v0.2.73 릴리스 — 세션 파일의 자리를 정하는 변수가 있으면 로그인 안내가 그 변수와 로그인할 터미널을 말한다(A122), README 두 판을 v0.2.68 ~ v0.2.72의 동작에 맞췄다(`docs/releases/v0.2.73.md`).

## 2026-12-23

- `docs/10` §A의 제목과 닫힌 항목 범위를 본문에 맞췄다 — v0.2.72가 A121까지 닫은 뒤에도 "8건"과 "A1–A105"로 남아 있었다(문서만, 릴리스 없음).
- v0.2.72 수락 — 레포·캐시 29/29, 고친 다섯을 캐시 번들로 다시 확인, 새 헤드리스 세션에서 `serverVersion` 0.2.72(`docs/09` §5).
- v0.2.72 릴리스 — 서비스 감사가 연 나머지 여덟을 닫았다: `grok_cli`의 거부가 놓치던 두 경우와 숨은 플래그, 이력의 가림 빈틈, 긴 답의 상한, worktree의 인덱스와 분리된 HEAD의 커밋, 유지보수 도구와 CI(A112 ~ A114, A116, A118 ~ A121 — `docs/releases/v0.2.72.md`).
- v0.2.71 수락 — 레포·캐시 29/29, 새 헤드리스 세션에서 `serverVersion` 0.2.71(`docs/09` §5).
- v0.2.71 릴리스 — 결과가 실제와 다른 것을 말하던 다섯을 고쳤다: 함께 돈 실행의 변경, 하위 폴더의 `worktree: true`, `GROK_AUTH_PATH`, 읽지 못한 이력, 이력의 잘린 줄(A108 ~ A111, A117 — `docs/releases/v0.2.71.md`).
- v0.2.70 수락 — 레포·캐시 29/29, 진짜 grok의 위임을 취소해 바로 멈추는 것을 확인, 새 헤드리스 세션에서 `serverVersion` 0.2.70(`docs/09` §5).
- v0.2.70 릴리스 — 호출이 취소되거나 클라이언트·서버가 끝나면 grok도 멈춘다. 실행되지 않은 위임은 이력에 남지 않는다(A106, A107, A115 — `docs/releases/v0.2.70.md`).
- v0.2.69 수락 — 레포·캐시 29/29, 감사의 재현 여섯을 캐시 번들로 다시 확인, 새 헤드리스 세션에서 `serverVersion` 0.2.69(`docs/09` §5).
- v0.2.69 — A100 ~ A105를 닫았다: worktree `apply`가 사용자의 diff 설정에 흔들리지 않고, 실패하면 대상을 되돌리고, 서브모듈·중첩 저장소의 작업을 이름으로 대고 거절하며, `prune`은 저장소를 찾을 수 없는 worktree를 지우지 않는다. 원천 `docs/releases/v0.2.69.md`.
- 서비스 감사(Claude 에이전트 다섯, 재현, Grok 반증 여섯) — `docs/10` §A에 A100 ~ A121을 열었다. 구성은 `docs/01`과 같고, 배포·과금·hook·이력의 동시 기록에서는 결함이 없었다.
- v0.2.68 수락 — 머지 트리 = 검토 머리, 릴리스 본문 = 태그 파일, dist = 태그 = 캐시, `accept-release` 레포·캐시 29/29, 캐시 번들의 재현이 릴리스 노트와 같다, 새 세션의 `serverVersion` 0.2.68. 원천 `docs/09` §5.
- v0.2.68 — A91 ~ A97을 닫았다: 실패한 실행에서 먼저 멈추는 안내, worktree `diffStat`·삭제 거부의 한글 파일 이름, verify의 거짓 쓰기 경고, 스위치 뒤 `inspect`의 머리, 커밋 없는 저장소의 `diff` 목록, `/grok:update`·`/grok:plan`의 문장. 원천 `docs/releases/v0.2.68.md`.
- 전체 코드 감사(Claude·Grok 교차 검증 4차) — `docs/10` §A에 A91 ~ A97을 열고, 유지보수 도구의 A98(`probe:contract --update`가 grok을 못 읽고도 스냅샷을 덮음)·A99(맨 `tsc`가 번들을 덮음)를 고쳤다. 변이 25개로 확인한 테스트 빈틈도 메웠다. 배포 파일은 그대로라 릴리스는 없다.

## 2026-12-22

- v0.2.67 수락 — 머지 트리 = 검토 머리, 릴리스 본문 = 태그 파일, dist = 태그 = 캐시, `accept-release` 레포·캐시 29/29, 캐시 번들의 A90·A89 재현, 새 세션의 `serverVersion` 0.2.67. 원천 `docs/09` §5.
- v0.2.67 — A89·A90을 닫았다(오너가 Claude·Grok 합의안을 승인): `/grok:route`는 승인 관문에서 plan을 돌리지 않고 알린 뒤 묻는다. 인증 사전 확인의 거절은 `status: "blocked"`와 `mode`·`billing`을 싣는다(절대 원칙 1). 원천 `docs/releases/v0.2.67.md`.
- `docs/10` §A에 A89·A90을 열었다 — `/grok:route`는 "실행 없음"이라는 설명과 달리 plan을 먼저 돌릴 수 있다(A89). 인증 사전 확인이 거절한 위임 응답에는 `mode`·`billing`이 없다(A90, v0.2.66 번들로 쿼터 0 재현). 고칠 쪽은 오너가 정한다. 문서만이라 릴리스는 없다.
- README 감사(EN·KO, Grok 교차 검증) — 코드와 어긋난 곳을 맞췄다: 다이어그램의 `grok_build_sessions`, 위임 argv의 `--disallowed-tools`, 승인 관문에서 plan을 먼저 도는 `/grok:route`, 이력의 요약 미리보기, 429·`billingMismatch` 안내, 실측 버전(Claude Code 2.1.354·grok 1.0.116), 폴더 구조. 문서만이라 릴리스는 없다.
- v0.2.65·v0.2.66 수락 — 머지 트리 = 검토 머리, 릴리스 본문 = 태그 파일, dist = 태그 = 캐시, `accept-release` 레포·캐시 29/29, 캐시 번들의 재현이 릴리스 노트와 같다, 새 세션의 `serverVersion` 0.2.66. 원천 `docs/09` §5.
- v0.2.66 — 행동 변화: Grok의 미디어 도구 넷을 모든 실행에서 기본으로 빼고, `allow_media`(delegate·verify)가 이미지 둘만 열며 결과에 `mediaFiles`와 사용량·확인 문장을 싣는다. `npm run probe:media`(쿼터 0)가 다시 잰다 — 오너 승인 설계 2026-12-21 §6.5·6.6, 계약 §24. 원천 `docs/releases/v0.2.66.md`.
- v0.2.65 — 오너 목표: 위임 도구별 기본 `timeout_ms`(delegate 600초·verify 900초·plan 1200초, 전에는 180초), 설명이 잰 p50·p95를 싣고, timeout 문장은 기본값보다 짧은 예산에서만 기본값 이상으로 이어가기를 권한다 — Claude·Grok 합의, `docs/09` §4 J. 원천 `docs/releases/v0.2.65.md`.

## 2026-12-21

- v0.2.64 수락 — 머지 트리 `43b5a0c7` = 검토 머리, 태그·릴리스 Latest(본문 = 태그 파일, CR 0), dist = 태그 = 캐시(blob `5df4098`·`3766016`·`4f8df65`), `accept-release` 레포·캐시 29/29, 캐시 번들의 경우 넷이 릴리스 노트와 같다, 새 세션의 `serverVersion` 0.2.64. 원천 `docs/09` §5.
- v0.2.64 — 새 기능: timeout이 grok 자신의 세션 기록에서 그때까지 한 일(`partial`)과 쓴 파일(`filesWritten` — git 밖에서도, 모든 결말)을 싣고, git 밖·verify 자기점검 불일치를 안내하며, 도구 설명이 잰 크기 안내를 싣는다 — 오너 승인 설계 2026-12-21, 계약 §23. 원천 `docs/releases/v0.2.64.md`.
- CI(#250, 오너가 Cursor로 연 PR): PR의 지난 실행은 새 커밋이 취소하고(main 실행은 커밋마다 따로), job마다 시간 한도(8·5·5분, 최근 40회 최대 181 s)를 둔다. 옛 커밋의 재실행이 최신 커밋의 필수 검사를 취소한 것을 Grok이 짚고 이 PR에서 재현했다 — 첫 시도만 취소한다(Grok 2회차 HOLDS). 근거는 `ci.yml` 주석.
- `vite` 8.4.4로 올려 Dependabot 경보 58(치명, 개발 범위)을 닫았다 — 바뀐 락 항목 23개가 모두 dev이고 다시 빌드해도 번들은 그대로라 릴리스는 없다, Grok 반증 HOLDS(#253). 같은 날의 "후속 작업 점검"은 열린 PR을 보지 않아 이 둘을 놓쳤다 — `repo-scope` 1단계에 넣었다.
- v0.2.63 수락 — 머지 트리 `dd921f06` = 검토 머리, 태그·릴리스 Latest(본문 = 태그 파일, CR 0), dist = 태그 = 캐시(blob `d6fbccc`·`0fb4403`·`4f8df65`), `accept-release` 레포·캐시 29/29, 캐시 번들의 429 재현 13번이 머지 전 빌드와 같다, 새 세션의 `serverVersion` 0.2.63. 원천 `docs/09` §5.
- v0.2.63 — 새 안내 하나: xAI가 요청 한도·용량 초과(HTTP 429, `resource-exhausted`)로 거절한 턴을 위임·plan·verify·`grok_cli`가 알아보고 `rateLimited: true`와 기다렸다 다시 시도하라는 안내를 싣는다 — 그날의 실제 사례, 오너 결정 `docs/09` §4 J, 계약 §22. 원천 `docs/releases/v0.2.63.md`.
- 후속 작업 점검(Grok과 각자 판정) — grok 1.0.116 최신·`probe:contract` 드리프트 없음, `docs/10` A 0건, 보류 항목의 재검토 조건(실시간 진행·mods·ACP)은 Claude Code 2.1.353까지의 changelog에서 발동하지 않았고 B8은 ProjFS가 없다. 둘 다 `AGENT_WORK_NOW: NONE`(grok 세션 `7bd9ec77`). 그 상담이 처음 두 번 429로 끝난 것이 위 줄의 사례다.
- v0.2.62 수락 — 머지 트리 `063455ab` = 검토 머리, 태그·릴리스 Latest(CR 0), dist = 태그 = 캐시(blob `be49b9b`·`9b1ec8a`·`4f8df65`), `accept-release` 레포·캐시 29/29, 캐시 번들의 `--fork` 재현이 릴리스 노트와 같다, 새 세션의 `serverVersion` 0.2.62. Grok 반증 두 회차(2회차 HOLDS). 원천 `docs/09` §5.
- v0.2.62 — 결함 하나: `grok_cli`가 grok 1.0.116의 새 플래그 `--fork`(값이 선택)를 몰라 `--fork <id> sessions list`를 거부하고 `-p hi --fork <id> there`의 이력에 "hi"만 적었다(A88). `OPTIONAL_VALUE_FLAGS`에 넣고 스냅샷과 계약 §15·§16을 1.0.116에 맞췄다. 원천 `docs/releases/v0.2.62.md`.
- 테스트 9개에 60 s 한도를 줬다 — Windows PC의 전체 병렬 실행에서 기본 5 s가 A8의 실제 git 테스트 셋(`worktree.test.ts`)을 세 번 모두 2–3개씩 떨어뜨렸고(단독 2.1–2.3 s, 부하에서 최대 7.2 s), 부하에서 2.5 s를 넘긴 다른 여섯도 같이 올렸다. 고친 뒤 기본 설정 전체 실행 3번 모두 실패 0, Grok 반증 HOLDS. 근거는 각 테스트의 주석. 번들은 그대로라 릴리스는 없다.

## 2026-12-07

- SonarCloud를 쓰지 않는다(오너) — 11-29 뒤 분석이 없는 것은 그 때문이다. §4 H 행은 다시 열지 않고, 수락 기록의 CI 칸에도 적지 않는다. 설정 파일과 그 테스트는 다시 쓸 때를 위해 남겼다. 원천 `docs/09` §4 H.
- `cross-spawn` 7.1.2로 올려 Dependabot 경보 3건(55–57, 개발 범위)을 닫았다 — 락파일만 바꿨고, 다시 빌드해도 번들은 그대로라 릴리스는 없다(#246).
- v0.2.61 수락 — 머지 트리 `577bf602` = 검토 머리, 태그·릴리스 Latest(CR 0), dist = 태그 = 캐시(blob `bc658b2`·`54ed8b0`·`4f8df65`), `accept-release` 레포·캐시 29/29, 캐시 번들의 A87 재현은 `blocked`·요청 0건, 새 세션의 `serverVersion` 0.2.61. Grok 반증 대신 자체 검증. SonarCloud 분석 없음. 원천 `docs/09` §5.
- v0.2.61 — 결함 하나: `grok_cli`가 grok 1.0.104의 `mcp login`(MCP 서버의 브라우저 로그인)을 spawn 없이 거부한다(A87 — 배포 번들에서는 브라우저를 열고 시간 제한까지 기다렸고, 그 브라우저가 호출 뒤에도 남았다). 계약 스냅샷을 1.0.104로 갱신했다(계약 §16 끝·§21). 원천 `docs/releases/v0.2.61.md`.

## 2026-11-30

- 2차 순서 7번(실시간 진행) 보류 — 오너가 대화형 화면에서 확인했더니 서버의 진행 알림이 보이지 않았다(헤드리스는 11-29에 쟀다). 에이전트 몫의 묶음은 끝났고 2번·8번은 오너 몫이다. 원천 기능 보강 할 일 문서 "실시간 진행".

## 2026-11-29

- 2차 순서 7번(실시간 진행)을 잰 데서 멈춤 — grok의 두 스트리밍 형식은 줄을 결과 전에 보내지만(계약 §20), Claude Code의 헤드리스에는 진행 알림이 보이지 않았고 대화형 화면은 미확인; 2분 넘는 호출의 결과 유실은 재현되지 않음. 원천 기능 보강 할 일 문서 "실시간 진행".
- v0.2.60 수락 — 머지 트리 `5114274d` = 검토 머리(git·REST), 태그·릴리스 Latest(본문은 태그의 LF 원본 — CR 0), dist = 태그 = 캐시(blob `058bdb3`·`aaff751`·`4f8df65`), `accept-release` 레포·캐시 29/29, 새 세션이 2026-07-28로 붙어 `serverVersion` 0.2.60·verify 1회 완료(`verification` 실림). 원천 `docs/09` §5.
- v0.2.60 — 위임 옵션 셋: delegate·verify의 `disable_web_search`, verify의 고정 `--json-schema`(`verification` 필드, 읽은 답을 펼친 `summary`), resume·continue의 `fork_session`(새 id, 원래 세션 그대로). 쿼터 0과 실모델 3턴으로 쟀다. 원천 `docs/releases/v0.2.60.md`.
- v0.2.59 수락 — 머지 트리 `d4cf086b` = 검토 머리(git·REST), 태그·릴리스 Latest(본문은 태그의 LF 원본 — CR 0), dist = 태그 = 캐시(blob `da267cd`·`46c46b2`·`4f8df65`), `accept-release` 레포·캐시 29/29, 새 세션이 2026-07-28로 붙어 `serverVersion` 0.2.59·위임 1회 완료. 태그 안의 노트 한 줄(두 검색 모두 ok)은 틀렸다. 원천 `docs/09` §5.
- v0.2.59 — 결함 셋: `--` 뒤의 검색어를 `grok_cli`가 prompt run으로 세지 않는다(A84). 실세션 측정(B7·B10)으로, `billingCaveat` 옆의 401 `auth_error`에 "거부된 것이 그 키일 수 있다"를 붙이고(A85) caveat가 다른 모델 위임의 부속 요청에도 그 키가 실릴 수 있다고 말한다(A86). 원천 `docs/releases/v0.2.59.md`.
- v0.2.58 수락 — 머지 트리 `28d4bd8c` = 검토 머리(git·REST), 태그·릴리스 Latest(본문은 태그의 LF 원본 — CR 0), dist = 태그 = 캐시(개행 정규화; blob `9299542`·`6bb0109`·`4f8df65`), `accept-release` 레포·캐시 29/29, 캐시 번들의 쿼터 0 하네스 13경우가 머지 전 최종 번들과 같음, 새 세션이 2026-07-28로 붙어 `serverVersion` 0.2.58과 위임 1회 완료. 원천 `docs/09` §5.
- v0.2.58 — 읽기 보강: `grok_build_usage`의 `session_id`(grok 세션 하나의 토큰·`modelCalls`·모델), `grok_build_worktree`의 `grok_du`·`grok_gc_preview`(grok 자신의 홈과 gc 미리보기), 새 도구 `grok_build_sessions`(세션 목록·검색, 읽기 전용). 모두 모델 호출 0(1.0.92 실측), 이력 행 없음. 원천 `docs/releases/v0.2.58.md`.
- v0.2.57 수락 — 머지 트리 `ff139cbb` = 검토 머리(git·REST), 태그·릴리스 Latest(CRLF로 올라간 본문을 태그의 LF 원본으로 다시 올림), dist = 태그 = 캐시(개행 정규화; blob `da72305`·`2fec96c`·`4f8df65`), `accept-release` 레포·캐시 29/29, 캐시 번들의 402 하네스 15경우가 머지 전 최종 번들과 같음, 새 세션이 2026-07-28로 붙어 위임 1회 완료. 원천 `docs/09` §5.
- v0.2.57 — 모델 API가 HTTP 402로 거절한 턴을 알아본다: 위임·plan·verify와 `grok_cli`가 `paymentRequired: true`와 함께, 무엇이 일어났는지와 다시 해도 같다는 것, 구독 모드에서는 env의 종량제 키로 넘어가지 않았다는 것을 말한다(`billingCaveat`가 있으면 그 키의 402일 수 있다고 덧붙인다). routing 스킬에 그 처분과 백그라운드 `grok-worker` 한 줄. 원천 `docs/releases/v0.2.57.md`.
- 2026-11-05의 Grok 반증 다섯(v0.2.52–v0.2.54, `accept-release`, `probe:contract` 본문 비교 — 모두 HOLDS)과 남은 작업 논의를 기록하고, 오너가 받은 2차 순서와 머지 위임을 계획에 적었다; MCP 2.0 계획은 SHIPPED로, `CLAUDE.md`의 Windows spawn 줄은 다시 잰 사실로 고쳤다. 릴리스 없음. 원천 `docs/09` §5·`docs/plans/2026-11-04-residual-plan.md`.
- README·README.ko를 다시 썼다 — 테마를 따르는 배너, Mermaid 구조도·순서도, 새 설치의 실제 `grok_build_status` 결과 그림, 요구 사항·MCP 도구·프로토콜·문서 지도 표; 표는 `readme-tables.test.ts`가, 그림은 `readme-status-figure.test.ts`가 코드와 대조한다. MCP 2.0 계획의 마지막 PR. 원천 `docs/plans/2026-11-28-mcp-v2-dual-protocol-plan.md`.

## 2026-11-28

- v0.2.56 수락 — 머지 트리 `3affb9c8` = 검토 머리(git·REST), 태그·릴리스 Latest(노트의 맨 `#8`을 고치고 본문을 맞춤), dist = 태그 = 캐시(개행 정규화; blob `0044f12`·`86fbc02`·`4f8df65`), `accept-release` 레포·캐시 29/29, 캐시 번들의 두 계열 테스트 47/47, 새 세션이 2026-07-28로 붙어 위임 1회 완료. 원천 `docs/09` §5.
- v0.2.56 — MCP 2.0(SDK v2) 이중 프로토콜: stdio 하나가 2025 계열과 2026-07-28을 받고, Node.js 20 하한을 밝히고(Node 18은 한 줄 안내 뒤 exit 1), 배포 검사 도구가 두 계열로 채점하고, 번들 옆에 제3자 라이선스 고지를 둔다. 원천 `docs/releases/v0.2.56.md`.
- v0.2.55 수락 — 머지 트리 `fc79ccfc` = 검토 머리(git·REST), 태그·릴리스 Latest(본문 = 노트, 게시 뒤 편집 없음), dist = 태그 = 캐시(개행 정규화; blob `3a587a7`·`dc25588`), `accept-release` 레포·캐시 16/16, 1단계 재현 41행이 캐시 번들에서 태그 트리와 같다. 마지막 칸은 헤드리스 새 세션이 닫았다. 원천 `docs/09` §5.
- v0.2.55 — grok 1.0.92에 맞췄다: `grok_cli` 기록이 grok이 보낸 질의를 남기고(A80), 도움말·버전만 찍고 끝나는 실행은 기록하지 않으며(A81), 헤드리스로 도는 `Say -p`를 돌리고 인증 훅이 막고(A82), 새 숨은 플래그 열다섯을 분류하고 표에 없는 플래그가 첫 단어 앞에 선 실행은 거부해 그 뒤로 새던 대화형 턴을 막는다(A83). 원천 `docs/releases/v0.2.55.md`.
- CHANGELOG의 2026-10-09 ~ 2026-10-29 한 줄 항목 58개(17일치)를 `docs/history/2026-10-09_2026-10-29.md`로 글자 그대로 옮기고 날짜 색인을 남겼다(오너 2026-11-05 결정). 원천 `docs/specs/2026-11-28-changelog-second-move-out.md`.
- `hono` 4.13.23·`@hono/node-server` 2.1.11로 올려 Dependabot 경보 7건(48–54)을 닫았다 — 락파일만 바꿨고 번들은 그대로다(#225).
- 라이선스를 MIT에서 Apache-2.0으로 바꿨다가(#224) 오너 결정으로 MIT로 되돌렸다(#226) — 매니페스트 둘과 `docs/03` 예시에 `license: MIT`가 남는다.
- MCP 2.0(SDK v2) 이중 프로토콜 도입을 설계·계획했다(오너 승인·착수). 원천 `docs/specs/2026-11-28-mcp-v2-dual-protocol-design.md`·`docs/plans/2026-11-28-mcp-v2-dual-protocol-plan.md`.

## 2026-11-05

- 키 없는 모델의 `base_url`로 가는 세션 토큰은 문서로 둔다(오너). 원천 `docs/09` §4 J.
- `probe:contract`가 도움말 쪽(두 단계까지)의 본문 해시도 비교해, 이름 밖의 변화(A64·A65의 사각)를 `drifted`로 알린다. 릴리스 없음. 원천 `docs/plans/2026-10-12-grok-enhancement-backlog.md`.
- grok 1.0.70이 키 없는 모델(자체 `api_key`·`env_key`도 `model_provider`도 없다)의 `base_url`로 구독 세션 토큰을 보낸 것을 `SECURITY.md`의 알려진 제한과 `docs/09` §4 J(알릴지 — 오너 판단)에 적었다. 원천 계약 §10.
- `docs/09` §4 F의 남은 판단 셋을 권장안대로 정했다 — 절대 원칙 #1은 정책을 두고 사실만 바로잡았고(승인되지 않은 호출이 `cancelled`로 취소된다, 자동 커밋을 하지 않는 주어는 플러그인), `auth.json` 내용은 읽지 않으며(B7이 다른 사실을 보이면 다시 연다), `billingCaveat`가 조직 배포 계층과 헤더의 `Authorization`을 보지 않는 제외는 유지한다(모델별 `extra_headers`는 1.0.70으로 갈라 쟀다). 릴리스 없음. 원천 `docs/09` §4 F.
- A61·A76 — `accept-release`가 모든 서버와 hook을 grok을 찾을 수 없는 env와 버릴 폴더에서 띄운다: 옛 번들 채점이 유지보수자의 grok을 띄우던 것(태그 v0.1.0·v0.2.18·v0.2.20에서 6·3·3번, 모델 요청까지)과 grok 없는 머신에서 칸 넷이 틀리게 판정하던 것(13/16, A7은 설치 안내의 거부로 통과)을 닫았다. 릴리스 없음. 원천 `.claude/tools/accept-release.mjs` 머리말.
- v0.2.54 수락 — 머지 트리 `c0076c17` = 검토 머리(git·REST), 태그·릴리스 Latest(본문 = 노트, 게시 뒤 편집 없음), dist = 태그 = 캐시(개행 정규화; blob `08fa2b6`·`c55b89b`), `accept-release` 레포·캐시 16/16, 1단계 재현 40행이 캐시 번들에서 머지 전과 같다. 마지막 칸은 헤드리스 새 세션이 닫았다. 원천 `docs/09` §5.

## 2026-11-04

- v0.2.54 — Windows에서 작업 폴더 경로에 Windows가 떼어 내는 점·공백이 있으면(`C:\task.`, `C:\a.\task`) 위임·`grok_cli`가 존재 확인보다 먼저 거부하고 grok이 열 폴더를 말한다 — 래퍼는 이름 그대로 확인하고 grok은 다른 폴더를 열었다(`docs/09` §4 F). 원천 `docs/releases/v0.2.54.md`.
- v0.2.53 수락 — 머지 트리 `93af5868` = 검토 머리(git·REST), 태그·릴리스 Latest(본문 = 노트, 게시 뒤 편집 없음), dist = 태그 = 캐시(개행 정규화; blob `ed0e6e2`·`48161ef`), `accept-release` 레포·캐시 16/16, 1단계 재현(세 버전의 plan 두 호출)이 캐시 번들에서 머지 전과 같다. 마지막 칸은 헤드리스 새 세션이 닫았다. 원천 `docs/09` §5.
- v0.2.53 — 모든 plan이 거부 규칙 뒤에 `--disallowed-tools scheduler_create,scheduler_delete,scheduler_list,workflow`를 넘겨 grok의 예약·백그라운드 도구를 뺀다 — grok 1.0.13·1.0.30에서는 거부 규칙이 그 도구를 막지 않아 plan이 반복 예약 작업과 백그라운드 workflow를 만들고도 말하지 않았다(A60). 원천 `docs/releases/v0.2.53.md`.
- v0.2.52 수락 — 머지 트리 `07d7576e` = 검토 머리(git·REST), 태그·릴리스 Latest(본문 = 노트, 게시 뒤 편집 없음), dist = 태그 = 캐시(개행 정규화; blob `aa7d919`·`4eae483`), `accept-release` 레포·캐시 16/16, 1단계 재현 15모양이 캐시 번들에서 머지 전과 같다. 마지막 칸은 헤드리스 새 세션이 닫았다. 원천 `docs/09` §5.
- B8(진짜 Grove) — Linux(Docker, 공식 설치 grok 1.0.70)에는 grove 바이너리가 없어 Grove 게이트의 `worktree create`가 copy worktree로 물러나고 프로세스·마운트를 남기지 않았다. 진짜 Grove는 Client-ProjFS를 켠 win32(오너)나 macOS에서 잰다. 원천 계약 §15, `docs/10` B8.
- v0.2.52 — `grok_cli`가 서브커맨드도 프롬프트도 없는 실행(`-w <이름>`·`-c`·`-r <id>`·`--always-approve`·`--` 단독)을 spawn 없이 거부한다 — `-w`·`--always-approve`·`--` 단독이 보낼 것 없는 대화형 UI로 시간 제한까지 매달렸고 `-w`는 worktree를 남겼다(`docs/09` §4 F). 프롬프트 플래그 없는 `--memory-flush`도 거부해 A63을 닫았다. 원천 `docs/releases/v0.2.52.md`.
- SonarCloud — SonarQubeCloud 앱의 저장소 접근에 이 레포를 더한 뒤 `main`에 들어간 커밋 넷(`49f3ccd`·`95a83e8`·`c60916e`·`5e8d4d4`)이 모두 커밋 7–9초 뒤에 분석됐다. `docs/09` §4 H가 열어 둔 조건(`main` push의 분석)을 닫았다. 원천 `docs/09` §4 H.

## 2026-11-03

- v0.2.51 수락의 마지막 칸 — 갱신 뒤 시작된 대화형 세션이 `serverVersion` 0.2.51, 0.2.51 캐시를 띄운 MCP 자식, 세션 자신의 시작 시각(§5b ②)으로 닫았다. 원천 `docs/09` §5.
- v0.2.51 수락 — 머지 트리 `f4648c7b` = 검토 머리(git·REST), 태그·릴리스 Latest(본문 CRLF = 노트 정규화, 게시 뒤 편집 없음), dist = 태그 = 캐시(개행 정규화; blob `4fef12b`·`e287300`), `accept-release` 레포·캐시 16/16, 1단계 재현을 캐시 번들로 다시 쳤다(win32·Linux). 마지막 칸은 새 세션 몫. 원천 `docs/09` §5.
- v0.2.51 — 시작도 못 한 실행에 세션 id와 resume 약속을 주지 않고(A53), 시작 전에 거부된 resume에 "그 폴더에서 작업했다"를 붙이지 않으며(A55), 샌드박스 거부가 사유·출처·통하는 해결책을 말한다(A54). grok 1.0.70으로 win32·Linux에서 다시 잰 뒤 고쳤다. 원천 `docs/releases/v0.2.51.md`.

## 2026-11-02

- SonarCloud — 오너가 SonarQubeCloud GitHub 앱의 저장소 접근에 이 레포를 더했다. 그다음 첫 push(`b4d43e6`)에 앱의 check suite가 처음 생겼고, 그 PR은 연 지 10초 만에 SonarCloud 분석이 시작돼 24초 만에 끝났다(게이트 OK). 원천 `docs/09` §4 H.
- SonarCloud — 10-30 분석의 새 지적 5건을 오너 위임으로 판정대로 두었다(오탐 2·수용 3, 지적마다 사유 코멘트). 열린 버그·취약점 0건과 게이트 OK는 공개 API로 다시 읽었다. 2026-11-02의 두 `main` push에는 12:00 UTC까지 분석도 SonarQubeCloud 앱의 check suite도 없었다. 원천 `docs/specs/2026-10-17-sonarcloud-review.md`, push는 `docs/09` §4 H.
- v0.2.50 수락의 마지막 칸 — 갱신 뒤 시작된 대화형 세션이 `serverVersion` 0.2.50, 0.2.50 캐시를 띄운 MCP 자식, 세션 자신의 시작 시각(§5b ②)으로 닫았다. v0.2.49의 마지막 칸은 0.2.49로 닫지 못하고 넘어갔다(A79 차단은 그 세션에서 `blocked`). 원천 `docs/09` §5.
- SonarCloud — 10-21 뒤 첫 분석(10-30, `0700899`)이 유지보수 스크립트의 새 지적 5건(v0.2.48–v0.2.50이 쓴 줄)으로 게이트를 ERROR로 만들었다. 판정(오탐 2·수용 3)과 키는 `docs/specs/2026-10-17-sonarcloud-review.md`, 적용은 오너 계정 — `docs/09` §4 H.

## 옮긴 한 줄 항목 색인 — 2026-10-09 ~ 2026-10-29

전문은 `docs/history/2026-10-09_2026-10-29.md`에 날짜마다 같은 `## YYYY-MM-DD` 절로, 글자 그대로 있다.

- 2026-10-29
- 2026-10-28
- 2026-10-27
- 2026-10-26
- 2026-10-25
- 2026-10-24
- 2026-10-23
- 2026-10-21
- 2026-10-19
- 2026-10-18
- 2026-10-17
- 2026-10-15
- 2026-10-14
- 2026-10-13
- 2026-10-12
- 2026-10-11
- 2026-10-09

## 옮긴 항목 색인 — 2026-07-25 ~ 2026-10-09

### 2026-10-09 — 전문 `docs/history/2026-10-09.md`

- v0.2.42 수락 — 머지 트리 = 검토 tip, dist=태그=캐시 blob, 캐시 15/15; 새 세션 칸만 남겼다(누가 무엇으로는 `docs/09` §5)
- v0.2.42 — `grok_cli`가 게이트 없는 턴을 돌리던 두 길(A52 플래그 뒤의 맨 단어, A62 `--print`)과 확인 안내(A57)
- v0.2.41 수락 — 새 세션과 그 MCP 자식이 0.2.41을 돌렸고, 수락 사실을 다시 쟀다(누가 무엇으로는 `docs/09` §5)
- v0.2.41 — MCP SDK 1.32.1, 락파일의 권고 셋 (GHSA-6qxp-vccf-f47h · GHSA-jqcg-44mw-7w3h · GHSA-68fv-2mgg-jv7q)
- v0.2.40 머지 뒤 검토 — 검토 없이 머지된 마지막 커밋에서 주석 결함 하나와 테스트 공백 하나 (번들은 그대로)
- A61 열림 — 계획의 "후보"(옛 번들 채점이 쿼터를 쓸 수 있다)를 재서 기록만 했다
- v0.2.40 수락 — 새 세션과 그 MCP 자식이 0.2.40을 돌렸고, 수락 사실을 다시 쟀다(누가 무엇으로는 `docs/09` §5)
- v0.2.40 — `billingCaveat`이 `[model_providers]`에서 물려받은 키를 놓치던 결함 (A51)

### 2026-10-05 — 전문 `docs/history/2026-10-05.md`

- v0.2.39 수락 — 새 세션과 그 MCP 자식이 0.2.39를 돌렸고, 수락 사실을 다시 쟀다(누가 무엇으로는 `docs/09` §5)

### 2026-10-04 — 전문 `docs/history/2026-10-04.md`

- v0.2.39 — `/grok:plan`이 사용자 허용 규칙대로 쓰기·커밋·push를 하던 결함 (A50)
- v0.2.38 수락 — 새 세션과 그 MCP 자식이 0.2.38을 돌렸고, 수락 사실을 다시 쟀다(누가 무엇으로는 `docs/09` §5)
- v0.2.38 — fast-uri 3.1.8, 번들 안에 있던 권고 하나 (GHSA-hrr3-gc8f-f4qj)

### 2026-09-30 — 전문 `docs/history/2026-09-30.md`

- 다음 세션 계획 — fast-uri 권고가 먼저, 그다음 열린 결함 9건
- grok 1.0.44 계약 재측정 — 1.0.44가 깬 것은 없었고, 그 전부터 있던 결함 9건(A50~A57, A59)을 열었다

### 2026-09-28 — 전문 `docs/history/2026-09-28.md`

- v0.2.37 수락 — 새 세션과 그 MCP 자식이 0.2.37을 돌렸고, 수락 사실을 다시 쟀다(누가 무엇으로는 `docs/09` §5)
- v0.2.37 — 감사의 문서 항목 8건, 커밋이 보고되지 않던 결함 (A49)
- v0.2.36 수락 — 마지막 칸까지, 이번에는 세션 프로세스의 명령줄도 쟀다

### 2026-09-25 — 전문 `docs/history/2026-09-25.md`

- v0.2.36 — 전체 감사가 찾은 결함 12건 (A37~A48)
- v0.2.35 — Windows에서 grok이 여는 이름으로 세션을 찾는다; 끝 공백은 원인을 말한다 (A36)

### 2026-09-24 — 전문 `docs/history/2026-09-24.md`

- v0.2.34 — 상대 경로 `GROK_HOME`을 grok처럼 grok이 실행될 폴더 기준으로 푼다 (A35)
- v0.2.33 — config.toml의 모델별 키를 `billing` 옆에 알린다 (오너 목표 E)
- 후속 — v0.2.32 마지막 칸, B6 닫힘, 이 머신과 계약을 1.0.41로
- B4 닫힘 — 인증된 턴에서 Linux 샌드박스는 실제로 쓰기를 막는다
- v0.2.32 — 워커가 우리 플러그인을 다시 불러와 또 다른 Grok을 띄울 수 있었다 (A34)
- v0.2.32 수락 — 거절을 끝단에서 봤다
- v0.2.31 수락 — 마지막 칸을 새 세션이 닫았다

### 2026-09-23 — 전문 `docs/history/2026-09-23.md`

- probe:contract가 두 번째 질문을 하게 됐다 — "새 사용자는 무엇을 받나"
- v0.2.31 — 못 잰다고 적어둔 것을 재러 갔더니, 결함은 우리 쪽에 있었다 (A33)
- 릴리스 게이트가 확인하지 못한 것을 단정했다
- 최소 런타임이 번들러 안에만 있었다 — 그리고 격리 프로브는 깨끗했다
- 배포되는 나머지 도구도 봤다 — 이웃의 약속이 침묵을 덮고 있었다
- 감사 범위를 감사했다 — 배포되는데 한 번도 안 본 코드
- 감사 라운드 종료 — `mcp-server/src/` 전수 판정
- v0.2.30 — 남은 모듈을 다 보고, 깨끗한 것도 기록했다

### 2026-09-22 — 전문 `docs/history/2026-09-22.md`

- v0.2.29 — 집계가 받은 데이터보다 많이 말했다
- v0.2.28 — remove가 지우라고 하지 않은 브랜치를 지웠다
- v0.2.27 — 감사: 은닉성 코드 · 고아 문서 · 불필요한 내용
- v0.2.26 — Grok 4.7 / grok CLI 1.0.30 대응 (A28\~A32 · B1\~B3 · probe:contract)
- 왜 17개 릴리스를 아무도 못 봤나 — `npm run probe:contract` (C)
- Grok 4.7가 실제로 바꾼 것 — 긴 실행을 견디게 만들기 (B1~B3)
- Grok 4.7 / grok CLI 1.0.30 대응 — 결함 5건 (A28~A32)

### 2026-09-13 — 전문 `docs/history/2026-09-13.md`

- v0.2.25 — 강도 높은 전체 감사: 결함 5건 (F1~F5)
- B3 — 콘솔은 브라우저 자동화로 읽을 수 없다. 우회는 하지 않는다

### 2026-09-12 — 전문 `docs/history/2026-09-12.md`

- B3 계측기 프로브를 레포에 남겼다 (`npm run probe:metered`) — 버전은 올리지 않는다
- 승인받은 변경을 재현 단계에서 중단했다 — "산문 리뷰는 매달린다"가 오늘은 재현되지 않는다
- B1을 코퍼스로 좁혔다 — "편집 런이 매달린다"는 근거가 없다
- B5(win32 손자 프로세스 정리)를 닫았다 — 답은 "정리된다"가 아니라 **조건부**다
- v0.2.24 수락의 마지막 칸 — 새 세션이 닫았다, 단 Grok이 두 번 반려한 뒤에
- 개발 의존성 보안 패치 — vitest GHSA-82fw-gwwq-j7x9
- 같은 날 감사 — 결함 0건, 그러나 증거는 남긴다
- 잔여 검토 — 열린 코드 작업 0건, 문서 드리프트 1건
- 2차 검증 — 핸드오프 파일의 기계 검증 가능한 주장을 테스트로 고정
- v0.2.24 — 안정성·신뢰성 감사 7라운드 (A26·A27)
- 절차 — 8단계(수행 후 검증 + 과정 감사)를 필수로 넣었다
- 수락 실행 기록 — v0.2.24 (릴리스 아님) · 8단계 첫 적용

### 2026-09-06 — 전문 `docs/history/2026-09-06.md`

- 수락 실행 기록 — v0.2.23 (릴리스 아님)
- v0.2.23 — 붙여 쓴 프롬프트도 프롬프트다 (릴리스+전체 코드 감사 A24·A25)
- 수락 실행 기록 — v0.2.22 · `docs/10` B4가 닫혔다 (릴리스 아님)
- v0.2.22 — 광고한 계약을 실제로 지키게 한다 (전체 감사 A21~A23)
- v0.2.21 — 감사 큐 A7~A20 (큐가 비었다)

### 2026-09-05 — 전문 `docs/history/2026-09-05.md`

- v0.2.20 — 감사 큐 A1~A5
- 문서 — 지금 이 레포에서 일하는 방법을 적었다 (Grok과 합의)
- 세션 핸드오프 — 감사 결과를 레포에 남긴다 (릴리스 아님)
- v0.2.19 — 서비스 감사가 찾은 네 가지 실패
- v0.2.18 — 만료 세션은 폐기된다, 그리고 우리는 정반대를 안내했다

### 2026-09-04 — 전문 `docs/history/2026-09-04.md`

- 수락 실행 기록 — v0.2.17 (릴리스 아님)
- v0.2.17 — 게이트를 지키던 것이 아무것도 없던 자리

### 2026-09-03 — 전문 `docs/history/2026-09-03.md`

- v0.2.16 — 문서가 코드와 반대로 말하던 곳들
- v0.2.15 — 취약점 6건, 그중 4건은 실제로 배포되고 있었다
- v0.2.14 — 아무도 열지 않았던 곳
- v0.2.13 — 감사: 재현되지 않은 것은 고치지 않았다

### 2026-09-02 — 전문 `docs/history/2026-09-02.md`

- v0.2.12 — 계약을 다시 재고 나서야 보인 것들

### 2026-08-24 — 전문 `docs/history/2026-08-24.md`

- Docs — README 가독성 재구성 + 코드와 어긋난 문장 교정

### 2026-08-23 — 전문 `docs/history/2026-08-23.md`

- Fix — v0.2.10의 회귀와 미완성 절반 (v0.2.11)
- Fix — 자원 누수 수리 (v0.2.10)
- Fix — SonarCloud 오버롤 기준 보안·정확성 수리 (v0.2.9)

### 2026-08-15 — 전문 `docs/history/2026-08-15.md`

- Fix — 분류기 오탐 + 이력/env 보안 위생 (v0.2.8)

### 2026-08-14 — 전문 `docs/history/2026-08-14.md`

- Docs — README를 v0.2.7 배포 표면에 맞춤
- Fix — Grok Build CLI 1.0.3 / Grok 4.6 헤드리스 계약 (v0.2.7)

### 2026-08-09 — 전문 `docs/history/2026-08-09.md`

- Ops — GitHub 표면 정리 + 머지 게이트 강화 (제품 변경 없음)
- Ops — `npm ci` 조건 정정 (실측 사고)
- Security — 추적되던 서드파티 자격증명 제거 (PR #53)

### 2026-08-08 — 전문 `docs/history/2026-08-08.md`

- Security — 번들에 인라인된 `fast-uri` 패치 (v0.2.6)

### 2026-07-29 — 전문 `docs/history/2026-07-29.md`

- Ops — 의존성 PR의 dist 재빌드는 에이전트 소유 (배포 변경 없음)

### 2026-07-28 — 전문 `docs/history/2026-07-28.md`

- Ops — maintainer surface + shipped consistency (v0.2.5)

### 2026-07-25 — 전문 `docs/history/2026-07-25.md`

- Fix — hooks.json schema (v0.2.4) — plugin failed to load
- Release — v0.2.3 (GitHub Release for end users)
- Docs — close in-repo residual loop
- Fix/Feat — pack integrity + billingMismatch (v0.2.3)
- Feat — status dashboard (v0.2.2)
- Release — v0.2.1 consumer kit
- Feat — orchestrator nextAction + post-delegate review
- Test — PreToolUse hook harness e2e
- Feat — session resume provenance + auth surface + dep hygiene
- Fix — MCP server version SSOT
- Fix — P1 reliability (apply untracked + timeout auth)
- Feat — first-mile Grok starting point
- Fix — unauth / expired-session signals (modern grok)
- Docs/fix — sandbox profiles measured + tests
- Fix — Windows platform hardening
- Chore — Phase 4 Slice B (CI + contract hardening)
- Feat — Phase 4 Slice A (routing engine)
- Feat — Phase 3.5 Slice C (worktree lifecycle + usage insights)
- Feat — Phase 3.5 Slice B (stable delegate quality)
- Feat — Phase 3.5 Slice A (routing skill · presets · setup)
- Docs — 제품 본질 · 세션 핸드오프
