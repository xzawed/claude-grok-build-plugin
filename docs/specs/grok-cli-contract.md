# grok CLI 계약 (실측)

- 플랫폼 Windows 11. 방법: `grok --help`, `grok models`, scratch git + 플러그인 `runDelegate` 실경로
- 측정 이력: 2026-07-12 against **0.2.93** → 2026-08-14 against **1.0.3** → 2026-09-02 against
  **1.0.13 (5e9a58528b76) [stable]** → 2026-09-22 against **1.0.30 (04b7ffed98c6) [stable]** →
  2026-09-24 against **1.0.41 (4220f3b224a6) [stable]** → 2026-09-30 against **1.0.44 (5b807183dd79) [stable]**
  (둘 다 이 머신 갱신 + 스냅샷 갱신) → 2026-10-12 against **1.0.50 (c58f321264ba) [stable]** (이 머신은 2026-10-11에
  갱신, 스냅샷은 2026-10-12에 갱신) → 2026-10-28 against **1.0.70 (f50904eaee6c) [stable]** (이 머신은 2026-10-25에 갱신,
  스냅샷은 2026-10-28에 갱신 — 머리 "1.0.70 표면") → 2026-11-28 against **1.0.92 (b06756fd6256) [stable]** (이 머신 갱신과
  스냅샷 갱신이 같은 날 — §16 끝 "1.0.92 재측정") → 2026-12-07 against **1.0.104 (c886b8920efa) [stable]** (이 머신 갱신과
  스냅샷 갱신이 같은 날 — §16 끝 "1.0.104 재측정", §21) → 2026-12-21 against **1.0.116 (d45bc0d81417) [stable]** (이 머신 갱신과
  스냅샷 갱신이 같은 날 — §16 끝 "1.0.116 재측정").
  아래 본문의 "1.0.3에서 제거됨" 류 서술은 **유래**를 적은 것이라 그대로 유효하다 — 바꾸지 말 것.

> **유효 버전은 절마다 다르다.** 헤더의 버전 하나로 문서 전체를 대표시키면, 일부만 재실측했을 때
> 나머지까지 검증된 것처럼 읽힌다 (실제로 1.0.3 헤더가 1.0.5·1.0.13까지 유효한 것처럼 읽혔다).
> 재측정한 절만 날짜를 올린다(절 제목의 날짜는 원측정이다).

| 절 | 마지막 실측 | 버전 |
|---|---|---|
| §1 헤드리스 호출 형태 | 2026-09-30 · 2026-10-04 · 2026-10-12 · 2026-10-13 · 2026-10-14 | 1.0.44 (win32: 배포 번들 위임·§1 argv 원시 실행·`--prompt-file` ASCII·한글) · Linux delegate 봉투는 1.0.41 · `--rules`의 1.0.13 `--help` 재확인은 2026-10-04 · ③ 오프로드는 1.0.50(win32 — `--prompt-file` 경계·공백 처리·CRLF·한글·resume/continue 파일 이름·경로 길이·도구 호출 줄·한 세션의 동시 실행·같은 순간의 두 resume·기록이 같은 두 프롬프트; Linux Docker — `--single=`·`--prompt-file` 경계·앞 공백·532자 경로)과 1.0.52(win32 원시 실행 — 경계·공백 처리·CRLF·한글·작업 폴더와 경로 길이·같은 순간의 두 resume·앞의 U+FEFF 묶음(1.0.50으로도 쟀다), 1.0.52에서만 잰 깎기 집합·제어 문자·짝 없는 CR; win32 배포 번들 — resume/continue 파일 이름·도구 호출 줄·한 세션의 동시 실행·기록이 같은 두 프롬프트; Linux Docker — `--single=`·`--prompt-file` 경계·앞 공백·532자 경로. 1.0.50과 달라진 것은 앞 U+FEFF 처리와 거절된 세션) · @로 붙인 파일의 블록과 그 안의 `<attached_files>` 태그, 넘칠 때의 자르기, 거절된 세션은 1.0.50·1.0.52, 그 경계·줄 번호·붙이는 `@`의 철자·붙이는 개수(32)·폴더와 PNG·429·500·안내 뒤에 오는 것·되감기, `@` 뒤의 공백과 `/`로 부른 스킬의 블록은 1.0.52(win32), 명령과 Claude Code 쪽 스킬의 같은 블록은 1.0.44·1.0.50·1.0.52(win32) |
| §2 출력 스키마 | 2026-09-30 | 1.0.44 (win32 원시 봉투 2개 — `thought`는 선택) |
| §3 변경 파일 탐지 | 2026-09-02 | 1.0.13 |
| §4 종료 코드 | 2026-09-30 | 1.0.44 (성공·권한 취소 모두 exit 0; `--max-turns` 취소의 exit 1은 1.0.30) |
| §5 안전 모델 | 2026-09-02 | 1.0.13 |
| §6 부수 확인 | 2026-09-30 · 2026-10-04~05 · 2026-11-04 | 1.0.44·1.0.41 (**허용 규칙이 없으면** plan이 쓰기를 취소한다 — 규칙이 있으면 쓴다). 거부 규칙(래퍼가 v0.2.39부터 넘긴다)은 1.0.13·1.0.30·1.0.44·1.0.46에서 잰 경로를 막았다 — 예약·백그라운드 도구 중 `scheduler_create`·`workflow`는 1.0.44·1.0.46에서만(A60) · 그 둘과 `--disallowed-tools` 변이는 1.0.70에서도 (거부 규칙이 막았다, win32 가짜 모델) · 1.0.13·1.0.30에서 v0.2.52 번들의 plan이 둘을 돌렸고, 네 도구를 빼는 v0.2.53 번들에서는 1.0.13·1.0.30·1.0.70 모두 제시되지 않았다(2026-11-04) |
| §7 auth 만료 신호 | 2026-09-30 · 2026-10-27 · 2026-11-29 | 1.0.44 (win32 B·C1·C2, 1.0.41 A/B; C2 문구 변경 — 트레일러는 경로에 따라) · E는 1.0.62·1.0.67·1.0.70 (win32, 합성 세션 — 거절된 세션의 브라우저 로그인, 1.0.70은 B·C1·`{}`도) · D의 "실세션에서 모델 키만 거부되면"은 1.0.92 (Linux 컨테이너, **실세션**) |
| §8 grok home 위치 | 2026-09-30 · 2026-10-27 · 2026-10-29 · 2026-11-04 | 1.0.44 (`probe:home` 728·0·0, 분류별 표·폴백 없음·`USERPROFILE`이 1.0.41과 같다) · 바이너리 위치는 1.0.13 · `probe:home`만 1.0.70 (728·0·68 → A77 수정 뒤 728·0·0 — `--cwd` canonicalize가 구분자 끝도 다듬는다, v0.2.50) · 작업 폴더 자체가 바뀌는 것(`inspect`의 `cwd`)은 2026-11-04에 1.0.70으로 (v0.2.54) |
| §9 확인 프롬프트 · stdin | 2026-09-30 · 2026-10-09 · 2026-10-12 | 1.0.44 · 일부 1.0.41 (`memory clear`는 그대로; 나머지 셋은 `[y/N]`이 없다 — 1.0.41로도 잰 것은 절 본문) · 단일 플러그인 uninstall·`memory_v2` 삭제 범위는 2026-10-09 두 번째 하네스로 다시 쟀다(1.0.44) · `memory clear`가 지우는 대상은 2026-10-12에 1.0.50과 1.0.44로 다시 쟀다(1.0.50의 대상은 잰 설정 7가지 모두에서 `memory-v2/` 범위 폴더 — A64) |
| §10 인증 우선순위 | 2026-09-30 · 2026-11-04 · 2026-11-05 · 2026-11-29 · 2026-12-23 | 1.0.44 (자격 env·설정 키 모양·플러그인 감지 대조, 1.0.41 A/B) · 토큰 발급기(`GROK_AUTH_PROVIDER_COMMAND`)·`GROK_AUTH_PATH`·`GROK_DISABLE_API_KEY_AUTH`는 1.0.30·1.0.41 · 앞부분은 1.0.13 · `--debug-file`의 세 상태(가렸다)와 `extra_headers` `Authorization` 곁 관찰, 헤더와 `base_url`을 가른 네 모양만 1.0.70 (win32, 합성 세션) · 제목 요청의 모델과 그 키(실세션)는 1.0.92 (Linux 컨테이너) · `GROK_AUTH_PATH`의 경로 규칙은 1.0.116 (win32, 합성 세션), `grok login`이 쓰는 자리도 1.0.116 (win32, 가짜 발급자) |
| §11 resume × sandbox | 2026-09-30 · 2026-11-03 | 1.0.44 (win32 실세션) · 1.0.70 (win32·Linux, 합성 세션 — 플래그·env·config의 순서, 저장된 프로필, 거부 문장의 구두점) |
| §12 resume × cwd | 2026-09-30 · 2026-11-03 | 1.0.44 (win32 실세션) · 1.0.70 (win32, 합성 세션 — 원격 복원, 세션 폴더가 생기는 결말) |
| §13 sandbox on **Linux** | 2026-09-30 · 2026-11-03 | 1.0.44 (**Linux에서 잰 절**, 합성 세션 — 인증된 쓰기 표는 1.0.41) · 1.0.70 (Linux, 합성 세션 — 출처·사유별 거부) |
| §14 워커가 **이 플러그인을** 로드 | 2026-09-30 · 2026-10-12 · 2026-10-17 · 2026-10-27 | 1.0.13·1.0.30 (win32, 세션 기록) · 1.0.30 (win32 실측) · 1.0.41 (Linux 실측) · 1.0.44 (`workerMarker` win32·Linux) · 1.0.50 (`workerMarker` win32 — 머리 "1.0.50 표면") · 1.0.62 (`workerMarker` win32: `reached` true, 그 실행은 STOP — 원인은 §7 E) · 1.0.62·1.0.70 (`workerMarker` win32, API 루프백: `reached` true) |
| §15 `grok worktree create` | 2026-09-30 · 2026-10-09 · 2026-10-12 · 2026-11-04 · 2026-11-05 · 2026-12-21 | 1.0.44 (win32; Grove 게이트는 Linux 가짜 데몬 1회) · `-w`와 맨 단어 항목은 2026-10-09에 배포 번들로 다시 쟀다 · `worktree rm`이 grok worktree가 아닌 폴더를 지우는지는 2026-10-12에 1.0.44·1.0.50으로 쟀다(A65) · Linux 공식 설치에 grove가 없어 게이트가 copy로 물러나는 것은 2026-11-04에 1.0.70으로 쟀다(B8) · probe가 읽는 쪽과 그보다 깊은 쪽의 수, 쪽에 찍히는 환경변수 값은 2026-11-05에 1.0.44·1.0.50·1.0.70으로 쟀다 · `worktree rm`이 grok worktree가 아닌 폴더를 `-f`로도 거부하는 것은 2026-12-21에 1.0.104·1.0.116으로 쟀다(win32, 버릴 홈 — §16 끝 "1.0.116 재측정") |
| §16 인자 해석 — 맨 단어·프롬프트 플래그·숨은 플래그 | 2026-10-09 · 2026-10-12 · 2026-10-28 · 2026-11-04 · 2026-11-28 · 2026-11-29 | 1.0.44 (win32, 버릴 홈·합성 세션·401 루프백; 숨은 플래그는 clap 탐침 둘) · 숨은 플래그의 분류만 2026-10-12에 1.0.50으로 다시 갈랐다(1.0.44와 같다) · 2026-10-28에 1.0.70으로 다시 갈랐다(win32 — 표에 없던 플래그 열 개, 머리 "1.0.70 표면") · 프롬프트 없는 대화형 실행과 `--memory-flush`는 2026-11-04에 1.0.70으로 (win32, 404 루프백) · 2026-11-28에 1.0.92로 다시 쟀다 — 문법이 바뀐 곳은 절 끝 "1.0.92 재측정"이 이긴다(win32, 404 루프백) · 값 플래그 뒤의 `--`는 2026-11-29에 1.0.92로(win32, 404 루프백) · 1.0.104의 도움말 변화와 시스템 프롬프트 플래그 셋의 값 여부는 2026-12-07에(win32, 1.0.92와 글자 비교·clap 탐침 — 절 끝 "1.0.104 재측정") · 1.0.116의 `--fork`와 바뀐 도움말 둘은 2026-12-21에(win32, 1.0.104와 글자 비교·clap 탐침·404 루프백·가짜 모델 — 절 끝 "1.0.116 재측정") · 숨은 플래그 열과 `memory serve`는 2026-12-23에 1.0.116으로(win32, 버릴 홈·404 루프백 — 절 끝 "1.0.116의 숨은 표면") |
| §17 HTTP 402 — 결제·사용량으로 거절된 턴 | 2026-11-04 · 2026-11-29 | 1.0.70 (실제 구독 위임 넷의 응답 — `docs/09` §4 J) · 1.0.92 (win32, 버릴 홈·합성 세션, 주 턴에만 402로 답하는 루프백 — 오류 봉투·stderr·본문 모양 넷과 404 대조) |
| §18 읽기 명령 — `usage`·`du`·`worktree gc --dry-run`·`sessions` | 2026-11-29 | 1.0.92 (win32, 버릴 홈·합성 세션·실제 세션 둘을 시드로, 모든 요청을 기록하는 404 루프백; 실제 홈에서는 `du --json`과 `sessions list` 하나) |
| §19 위임 옵션 — `--disable-web-search`·`--json-schema`·`--fork-session` | 2026-11-29 | 1.0.13·1.0.30·1.0.92 (win32, 쿼터 0 — 가짜 모델·합성 세션·404 루프백) · 1.0.92 실세션 3턴(배포 번들) |
| §20 스트리밍 출력 형식 — `streaming-json`·`streaming-messages-json` | 2026-11-29 | 1.0.92 (win32, 쿼터 0 — §19와 같은 방법; 래퍼는 쓰지 않는다) |
| §21 `grok mcp login` | 2026-12-07 | 1.0.104 (win32, 버릴 홈·가짜 MCP + OAuth 루프백, 쿼터 0 — 배포 번들 v0.2.60과 고친 번들) |
| §22 HTTP 429 — 요청 한도·용량 초과로 거절된 턴 | 2026-12-21 | 1.0.116 (실제 구독 위임 둘의 응답과 grok 로그 · win32, 버릴 홈·합성 세션, 주 턴에만 429로 답하는 루프백 — 본문 넷, 배포 번들 v0.2.62와 고친 번들) |
| §23 세션 기록 `updates.jsonl` — 한 실행이 한 일 | 2026-12-21 | 1.0.116 (win32 — 이 머신의 로컬 세션 407개·60,090줄의 모양 스캔(읽기 전용), 가짜 모델·버릴 홈으로 포크 기록·timeout, 배포 번들 v0.2.63과 고친 번들; 실제 timeout 92건 재생(읽기 전용); 실세션 verify 하나) |

> **1.0.41 표면 (2026-09-24, Docker, 쿼터 0):** `probe:contract`를 컨테이너에서 돌린 결과 플래그·
> 서브커맨드는 1.0.30 스냅샷과 **동일**하고 `--no-auto-update`도 수용된다 — `NON_HEADLESS`/
> `KNOWN_SUBCOMMANDS` 재분류는 필요 없다. 모델 목록은 두 개(`grok-4.7`, `grok-4.7-build-fast`)가
> 빠져 보였지만 **미인증 상태에서 잰 값**이었다 — 합성 인증 세션은 1.0.30·1.0.41 모두
> `Available: grok-4.6, grok-4.5`만 말했고, **인증된 1.0.41**의 `grok models`는 `grok-4.7`(기본)·
> `grok-4.7-build-fast`·`grok-4.6`·`grok-4.5`로 probe의 모델 diff가 **0**이었다(2026-09-24). 목록은 인증 상태를 따른다.
> **같은 날 이 머신을 1.0.41로 올리고**(`grok update --version 1.0.41`) 스냅샷을 갱신했다 — 표면 diff 0,
> `--strict` 녹색, `drifted`·`snapshotBehindLatest` 둘 다 `false`. 머신이 먼저, 스냅샷이 나중이다: 순서를
> 바꾸면 이 머신이 갱신될 때까지 `drifted`가 참이 된다.

> **1.0.44 표면 (2026-09-30, 쿼터 0):** 이 머신을 1.0.44로 올리고(`grok update --version 1.0.44`) `probe:contract`를
> 돌렸다 — 플래그·서브커맨드·인증된 모델 목록이 1.0.41 스냅샷과 같고 `--no-auto-update`도 수용된다. 도움말을 모든
> 서브커맨드에 대해 깊이 3까지 떠서 비교하니(win32) 차이는 중첩 서브커맨드 `worktree create` 하나였다(§15). Linux
> 컨테이너(미인증)는 서브커맨드 한 단계까지 비교해 같은 한 줄이었다(그 probe는 미인증이라 모델 목록 차이를 냈다). 당시
> probe는 최상위만 비교해 이것을 보지 못했다 — 이제는 서브커맨드 한 단계 아래 목록도 스냅샷과 비교한다
> (`scripts/nested-subcommands.mjs`). 스냅샷은 그 뒤에 갱신했다(`drifted`·`snapshotBehindLatest` 둘 다 `false`).
> ⚠️ **버전 줄 끝의 `[stable]`/`[alpha]`는 바이너리를 말하지 않는다.** grok은 `<GROK_HOME>/version.json`에 캐시한
> `stable_version`과 비교해 붙인다 — 파일이 없으면 꼬리표가 없고, 캐시가 바이너리보다 오래됐으면 `[alpha]`, 같거나
> 새로우면 `[stable]`이다. 이 머신(grok 설정의 `auto_update = false`)에서 1.0.44는 `grok update --version` 직후 `[alpha]`,
> `grok update --check`가 캐시를 갱신한 뒤 `[stable]`이었다. 채널은 `grok update --check --json`의 `channel`로 본다. probe는
> 이제 끝의 `[<글자>]`를 빼고 버전을 비교한다(`scripts/published-version.mjs`의 `versionMoved`) — 전에는 꼬리표만 바뀌어도
> `versionMoved`가 참이었다.

> **1.0.50 표면 (2026-10-12, win32, 쿼터 0):** 이 머신은 2026-10-11에 1.0.50으로 올렸다. `probe:contract`는 플래그·서브커맨드·
> 중첩 서브커맨드·인증된 모델 목록(이 머신은 로그인돼 있다)이 1.0.44 스냅샷과 같고, `--no-auto-update`도 수용되며, `workerMarker`도 닿았다고 보고했다.
> 스냅샷은 그 뒤에 갱신했다(`drifted`·`snapshotBehindLatest` 둘 다 `false`, `--strict` exit 0). probe가 보지 않는 곳은 따로 쟀다 —
> 1.0.44 바이너리는 갱신이 `~/.grok/bin`에 남긴 `grok.exe.old`다(버전 줄의 커밋 해시 `5b807183dd79`가 옛 스냅샷과 같다). 두 바이너리를
> 버릴 홈(`GROK_HOME`·`HOME`·`USERPROFILE`·`APPDATA`·`LOCALAPPDATA`)에서 돌렸다 — 옛 바이너리를 실제 홈에서 돌리지 않는다.
> - **도움말.** 최상위부터 서브커맨드 세 단계까지 `--help`를 떴다(버전마다 78쪽, 같은 버전을 두 번 떠도 같았다). 최상위 `--help`는
>   바이트까지 같고, 다른 쪽은 다섯이다: `clone`(`--redirect-dir` 설명), `du`(`--clean`·`--clean-orphaned` 설명), `memory clear`
>   (`--workspace`·`--global` 설명이 "*the whole … scope directory*"가 됐다 — 동작도 바뀌었다, §9), `worktree`(`rm` 설명), `worktree rm`
>   (설명, 비어 있던 `-f` 설명 — "*… Also remove a path that is not a grok worktree …*" — 그리고 새 플래그 `--keep-store`; 동작은 §15).
>   `du`·`worktree`·`worktree rm`의 새 설명은 Grove 데몬을 말한다(`clone`은 리다이렉트 허용 목록 설명만 바뀌었다) — 진짜 Grove로 잴
>   곳은 `docs/10` B8이다.
> - **숨은 플래그.** §16의 clap 탐침 둘로 후보 705개(두 바이너리에서 뽑은 `--…` 문자열, 플러그인의 플래그 표 — `grok-cli.ts`·
>   `prompt-flags.ts` — 의 항목, 영문 한 글자 단축 52개)를 두 버전에서 갈랐다. 버전 줄을 빼면 결과가 같았다 — 표의 항목은 모두
>   수용되고 값 여부와 정식 이름이 그대로이며, 표에 없는 플래그는 하나도 수용되지 않았다. 바이너리에 `--…` 문자열로 들어 있지 않은
>   플래그는 이 방법으로 찾지 못한다. 첫 후보 목록은 셸 `echo`로 만들어 `-n`·`-E`가 echo의 옵션으로 먹혀 빠졌다 — 둘을 다시 쟀다.

> **1.0.70 표면 (2026-10-28, 쿼터 0):** 이 머신은 2026-10-25에 1.0.70으로 올랐다(`grok.exe`의 시각). `probe:contract`는 플래그 `--add-dir`이
> 늘고 서브커맨드 `cursor-worker`가 `worker`로 바뀌었다고 보고했다(중첩: `worker`의 `start`·`status`·`stop`에 `controller`가 더해졌고
> `leader worker`가 새로 있다). 인증된 모델 목록은 같고 `--no-auto-update`도 수용되며 `workerMarker`도 닿았다. 스냅샷은 아래를 분류한 뒤 갱신했다.
> - **`worker`는 `cursor-worker`다 — 그리고 옛 이름은 숨은 채 남아 있다.** 도움말 첫 줄이 "*Run this machine as a Cursor private worker*"이고
>   `start`는 "*Run a leader in this terminal until Ctrl+C*"다. 도움말의 이름은 1.0.52(`cursor-worker`)와 1.0.67(`worker` — `--add-dir`도 있다)
>   사이에서 바뀌었다(그 사이 버전은 재지 않았다). 다만 **1.0.70도 `cursor-worker`를 숨은 별칭으로 받는다** — `grok cursor-worker --help`가
>   exit 0으로 같은 worker 도움말을 찍고(최상위 `--help`에는 0번), `completions bash`가 두 이름을 모두 적는다. 새 옵션 가운데
>   `--on-session-start <COMMAND>`·`--on-session-end <COMMAND>`와 `controller --spawn <PATH>`는 이 호스트에서 명령을 돈다. 세션 없는 오프라인
>   Linux 컨테이너(버릴 `GROK_HOME`, `RUST_LOG=info`)에서 `worker start`는 leader를 띄우고(`leader.lock`) 부팅 때 Cursor worker를 시작하려다
>   "*cursor worker did not start at leader boot error=at least one door must be planned: set [cursor_worker] worker_dirs or any_repo =
>   true*"를 남긴 채 멈출 때까지 돌았다(8초에 멈췄다). `-p hi worker start`와 `--add-dir sessions worker start`도 같았다 — 최상위 `-p`는
>   서브커맨드 앞에서 무시되고(§15의 `-p "x" worktree create`와 같다), `--add-dir`은 `sessions`를 값으로 받는다. `-p hi`만으로는 약 1초에
>   `Not signed in`(exit 1), `worker status`는 leader가 없다며 exit 1이었다. 플러그인은 v0.2.49부터 두 이름을 모두 거부한다(A79 — 그 전에는
>   위의 두 모양을 spawn했다, `docs/releases/v0.2.49.md`).
> - **`workspace`도 같은 부류다(숨은 서브커맨드).** 도움말 첫 줄 "*Expose this workspace to the Computer Hub (via the leader)*", 하위
>   `start`·`pause`·`resume`·`stop`. 1.0.50·1.0.52·1.0.70 모두 최상위 `--help`에는 없고 `completions bash`에만 있다(1.0.50–1.0.52 도움말:
>   "*Disabled by default and enabled server-side per account; set `GROK_WORKSPACE_COMMAND=1`…*"). 오프라인에서 `workspace start`는
>   "*Could not load your settings for `grok workspace`*"로 exit 1, env를 줘도 leader를 요구했다. 계정에 작용하므로 v0.2.49가 `NON_HEADLESS`에
>   넣었다(A79). `completions bash`의 최상위 이름 가운데 두 집합 어디에도 없던 유일한 이름이었다(`cursor-worker`는 `NON_HEADLESS`, 별칭
>   `disk-usage`·`v`는 `KNOWN_SUBCOMMANDS`).
> - **도움말.** 1.0.50과 1.0.70의 `--help`를 최상위부터 서브커맨드 세 단계까지 떴다(Linux 컨테이너, 78쪽과 84쪽). 맞물리는 78쪽 모두 글이
>   달랐는데 대개 서식이다(`--leader-socket` 설명이 짧아지고 `-h` 줄에 "*(see more with 'grok help …')*"가 붙었다). 쪽마다 플래그(이름과 값
>   자리표시)와 서브커맨드 목록만 비교하면 다른 곳은 `worker`/`cursor-worker` 쪽들, `leader`(중첩 `worker`가 생겼다), 최상위(`--add-dir`,
>   `worker`)다. 최상위 `--allow`의 설명은 compat 별칭으로 `--allowedTools`에 더해 `--allowed-tools`도 댄다. (이 도움말 비교는 숨은 서브커맨드를
>   못 본다 — 그것은 `completions bash`로 따로 본다, 위.)
> - **숨은 플래그.** §16의 clap 탐침 둘을 win32 1.0.70에서 버릴 홈으로 다시 돌렸다 — 후보 8,128개. 1.0.50 때의 출처(바이너리의 `--…` 문자열,
>   플러그인 표의 항목, 한 글자 단축 52개 — 780개)에 둘을 더했다: 바이너리의 케밥 문자열(clap은 긴 이름을 대시 없이 둔다)과, 잇달아 적힌
>   `--a--b--c`를 나눈 이름. 앞의 셋만으로는 아래 넷(`--conversation-history-file`·`--endless-retries`·`--exclude-workspace-context`·
>   `--retry-all-inference-errors`)을, 케밥 문자열로도 `--harness`를 놓쳤다. 표의 항목은 모두 수용되고 값 여부가 그대로였다. 표에 없는데 수용된
>   것은 열 개이고 v0.2.49에서 모두 표에 넣었다: `--add-dir <DIR>`과 `--allowed-tools`(`--allow`의 별칭)는 `VALUE_FLAGS`, 값을 받는
>   `--background-shell-timeout <SECS>`·`--conversation-history-file <PATH>`·`--harness <HARNESS>`·`--header <HEADER>`·`--mode <MODE>`(값은
>   `ask` 하나)는 `HIDDEN_VALUE_FLAGS`, 스위치 `--endless-retries`·`--exclude-workspace-context`·`--retry-all-inference-errors`는 `BOOLEAN_FLAGS`.
>   같은 열 개를 Linux 컨테이너에서 1.0.50·1.0.52·1.0.70으로 다시 갈랐다: 1.0.50은 하나도 받지 않았고 1.0.52는 `--allowed-tools`만 받았으며,
>   1.0.70의 분류는 win32와 같았다 — 모두 1.0.50 뒤에 생겼다(위 1.0.50의 "표에 없는 플래그는 수용되지 않았다"는 그대로다).
>   바이너리의 설명으로는 `--add-dir`·`--allowed-tools` 밖의 여덟이 모두 데몬 세션에서만 듣는다("*headless, daemon sessions only*", 또는
>   "*only when the session runs on the daemon*"). `--header`는 "*Header to add to each turn's model requests, as 'Name: Value'*",
>   `--conversation-history-file`은 "*File of prior messages the first prompt carries*", `--mode`는 대화 모드(`ask`)다 — 프롬프트 자체를 싣는
>   플래그는 없다. 그 밖의 동작은 재지 않았다. 특히 `--header`로 `Authorization`을 실은 턴이 어떻게 과금되는지는 재지 않았다 — 구독 모드의
>   env 정제(절대 원칙 #1)는 인자를 보지 않는다.

이 문서는 [Task 0](../plans/2026-07-12-phase1-two-track-mvp.md)에서 시작했다.

> ⚠️ **CLI는 스스로 업데이트된다.** 2026-09-02 세션 도중 `1.0.5 → 1.0.13`으로 자동 갱신된 것이
> 실측됐다(바이너리 mtime). 즉 이 문서의 버전은 "사용자 머신에 있는 버전"이 아니라 "마지막으로
> 재실측한 버전"이다. 계약에 의존하는 코드는 스냅샷이 낡는 것을 전제로 설계한다 —
> `grok-cli.ts`의 거부 목록(denylist)이 값-플래그 목록의 **완전성**에 의존하지 않는 이유가 이것이다(모르는 플래그는 파스를
> 불확실하게 만들어 모든 위치를 훑는다 — 닫힌 쪽). 단 거부 목록도 프롬프트 규칙(A52)도 **목록의 각 값 플래그가 여전히 값을
> 받는다**는 것은 전제한다 — 값 플래그가 스위치로 바뀌면 둘 다 그 뒤의 서브커맨드를 놓쳐 열린 쪽으로 실패한다. 프롬프트
> 규칙은 거기에 더해 표 전체에 기댄다 — 방향은 `grok-cli.ts`의 표 주석이 원천이다.
>
> ⚠️ **grok 1.0.50의 최상위 `--help`는 1.0.44와 바이트까지 같다**(2026-10-12). 최상위 플래그·서브커맨드 표는 그래서 둘에
> 유효하고, 숨은 플래그(§16)도 1.0.50에서 다시 갈라 같았다. **서브커맨드의 도움말은 다섯 쪽이 다르다**(위 "1.0.50 표면") —
> 2026-10-09에 여기 적었던 범위 "(최상위·서브커맨드 한 단계)"는 이 1.0.50(c58f321264ba)에서 맞지 않는다(한 단계에서도 `clone`·`du`·
> `worktree`가 다르다). 2026-10-09에 어느 빌드를 비교했는지와 그 덤프는 남아 있지 않다.
>
> ⚠️ **그리고 이 문서는 *최신*보다도 뒤처질 수 있다 — 그건 `drifted`와 다른 질문이다.**
> 2026-09-23 실측: 설치 스크립트가 *"Fetching latest stable version… Installing Grok **1.0.41**"*
> 이라 말하는 동안 개발 머신도 스냅샷도 **1.0.30**이었고 probe는 `drifted: false`였다. 그 답은
> 옳다 — probe의 질문은 "이 머신의 CLI가 스냅샷에서 벗어났는가"이기 때문이다(Grok 판정:
> 헤더는 딱 그만큼만 주장한다). **"새 사용자가 받는 것과 계약이 맞는가"는 별개이고, 이제
> `snapshotBehindLatest`가 그것을 답한다** — 설치 스크립트가 읽는 것과 **같은 채널 포인터**
> (`https://x.ai/cli/<channel>`)를 읽으므로 두 번째 출처가 생기지 않는다.
> **셋을 구분한다:** `true`(뒤처짐) · `false`(일치) · `null`(**못 물어봤다** — 사유 동반).
> 일부러 `--strict`를 깨뜨리지 않는다: grok은 자주 릴리스하므로 그걸로 게이트를 붉히면 늑대를
> 외치는 게이트가 된다. 이 절의 1.0.30이 왜 1.0.41이 아닌지(플랫폼인지 미갱신인지)는 그 자체로는
> **미규명**이었고, 같은 날 win32에서 채널 포인터가 동일하게 `1.0.41`을 돌려주어 **플랫폼 차이가
> 아님**이 확인됐다 — 이 머신이 갱신되지 않았을 뿐이다.
> 2026-10-09에도 같았다 — stable은 1.0.50, 이 머신은 1.0.44였고 probe는 `drifted: false`·`snapshotBehindLatest: true`였다
> (`docs/history/2026-10-09.md`). 이 머신은 2026-10-11에야 1.0.50으로 올렸다. **이 머신은 스스로 따라가지 않는다:** grok 설정이
> `auto_update = false`이고, 래퍼는 spawn마다 `--no-auto-update`를 붙인다(절대 원칙 3 — 그대로 둔다; 갱신은 명시적 단계다). 그래서
> 오너 규칙이 생겼다(`CLAUDE.md` 현재 상태).

## 1. 헤드리스 호출 형태 (정정됨)

**확정 호출:**
```
grok --no-auto-update --always-approve --cwd <DIR> "--single=<PROMPT>" --output-format json
```

- `-p, --single <PROMPT>`(1.0.92는 `[<PROMPT>]` — §16 끝 "1.0.92 재측정") — 단일턴 헤드리스, stdout에 결과 출력 후 종료. ✓ 값은 `--single=<PROMPT>` 등호 형태로 붙인다 — bare 옵션 값에는 clap이 `-`로 시작하는 문자열을 거부해 `-p "- Refactor"`가 exit 2(빈 stdout, 모델 호출 없음)로 죽었다 (v0.2.13에서 정정, 1.0.13 실측).
- `--output-format <plain|json|streaming-json|streaming-messages-json>` [기본 plain].
  **`json` 권장** (아래 §2). 1.0 `streaming-json`은 `thought`/`text`/`end` 외에
  `available_commands`/`usage`/`tool_call`이 올 수 있다 — 이 플러그인은 쓰지 않는다.
- `--cwd <DIR>` — 작업 디렉토리. (`cd` 대신 사용해 셸 이슈 회피.)
- `--no-auto-update` — **헬프에 없지만 에러 없이 수용됨**(exit 0). 붙여도 안전. 절대 원칙 #3 유지 가능.
- **`--always-approve` — 헤드리스 편집에 필수.** 없으면 승인을 기다리다 취소될 수 있다.
- **제거됨 (1.0.3, exit 2):** `--check`, `--best-of-n`. verify는 프롬프트 접미사로 대체.
- **`--worktree`는 헤드리스 `-p`에서 worktree를 만들지 않는다** (헬프·실측). 래퍼가
  `git worktree add` 한다.
- 기본 모델은 **여기 박아두지 않는다.** 원천은 `grok models`뿐이고, 카탈로그는 스스로 움직인다
  (2026-08-14 `grok-4.6` → 2026-09-22 `grok-4.7` 기본 + `grok-4.7-build-fast` 티어 신설).
  `grok-build`는 여전히 unknown이라 `--model`을 생략한다.
  ⚠️ **카탈로그 id ≠ 실행 id** (2026-09-22 실측): `-m grok-4.7`로 돌려도 응답의 `modelUsage` 키는
  `grok-4.7-build`이고, 그 이름은 `grok models` 목록에 아예 없다. "어느 모델이 돌았나"의
  원천은 카탈로그가 아니라 **응답 봉투**다.
- **`--session-id <UUID>`** (2026-09-22 실측): 호출자가 실행 **전에** 세션 이름을 정할 수 있다.
  v4 UUID 수용(grok 자신의 id는 v7 모양이지만 헬프는 "valid UUID"만 요구), 봉투에 그대로 되돌아오고,
  **25초에 SIGKILL된 런도 그 id로 온전한 세션을 남긴다**(`chat_history.jsonl` 54KB, `sessions list`에
  요약까지 표시). `--resume`/`--continue`와는 `--fork-session` 없이는 **불법**이다(헬프).
- **`--max-turns <N>`** (2026-09-22 실측): `--max-turns 1`이 3파일 과제를 첫 파일에서 끊고
  **exit 1 + `cancelled` + stderr `Error: max turns reached`**, 부분 편집은 남는다. 시간이 아니라
  작업량 상한.
- **`--prompt-file <PATH>`** (2026-09-22 실측): 첫 글자가 `-`인 프롬프트도 그대로 통과한다.
  즉 §1의 equals-form 회피가 필요 없는 경로가 생겼다. 단 채택하려면 임시 파일이 `--sandbox`
  프로필 안에 있어야 하고, 프롬프트 전문이 담긴 **잔존 파일이 시크릿 노출면**이 된다(Grok 리뷰 지적).
  **v0.2.36부터 플랫폼별 한도를 넘는 프롬프트에만 쓴다(A39)** — 그 아래는 잰 `--single=` 그대로다. 한도의 값,
  그 실측(플랫폼마다 무엇을 쟀고 무엇을 재지 않았는지), argv로 되던 길이 중 어디가 파일로 옮겨 갔는지는
  `delegate.ts`의 `promptFitsArgv` 주석이 원천이다 — 여기 옮겨 적지 않는다.
  grok 쪽 실측 2026-09-25(win32, grok-4.7-build; CLI는 같은 날 `grok --version`으로 **1.0.41**): 9,134자 ASCII 프롬프트(유일한
  지시는 맨 끝)를 `--prompt-file`로 넘기자 정확히 따랐다 — 파일 전문이 프롬프트로 읽혔다. 파일은 비공개 `mkdtemp`
  폴더에 쓰고(POSIX에서 0600 — win32에서는 모드가 권한을 정하지 않는다) 실행이 끝나면 지운다(남은 폴더 0).
  **재지 않은 것(grok 쪽):** Linux·macOS에서 grok이 `--prompt-file`을 읽는지, ASCII가 아닌 프롬프트를 Linux·macOS에서 파일로
  넘긴 경우(win32는 2026-09-30에 쟀다 — 아래), 모든 플랫폼에서 `--sandbox`와 `--prompt-file`의 조합(파일이 프로필 밖이면 막힐
  수 있다 — 위 Grok 지적). argv 한도 쪽에서 잰 것과 재지 않은 것은 그 주석이다.
  **1.0.44 (2026-09-30, win32):** `--prompt-file`로 ASCII(배포 번들, 한도 초과 2회 — 17,801·15,133 units, 세션 기록으로
  확인)와 **한글**(합성 세션, 16,000자 NFC·29,000자 — 뒤쪽은 CRLF·탭·NFD·한자·이모지 포함, 세션 기록과 가짜 모델이 받은
  요청 본문으로 확인)이 그대로 도착했다. 한도는 no-commit 접미사를 붙인 **뒤의** 길이에 적용된다(14,900 + 233 > 15,000 →
  파일). 알아 둘 것 셋:
  ① grok은 모든 프롬프트의 **앞뒤 유니코드 공백을 깎는다**(`--single=`·`--prompt-file` 모두, 1.0.41도 같다; 래퍼는 접미사가
  끝을 채우므로 앞쪽만 보인다).
  ② 헤드리스 실행마다 따로 나가는 제목 생성 요청은 질문의 앞 8,000바이트만 싣는다(1.0.44에서만 쟀다; 합성 세션의 대체
  카탈로그에서 그 모델은 grok-4.6이었고, 실세션의 제목 모델은 재지 않았다).
  ③ 프롬프트가 **99,977바이트**에 이르면(바이트 기준 — 한글이면 약 3만 3천 자) grok은 전문을
  `<GROK_HOME>/sessions/<인코딩된 cwd>/<id>/prompts/prompt_0.txt`에 쓰고 모델에는 앞 약 94KB·뒤 약 4KB와 안내만 보낸다(1.0.41도
  같다). 안내는 그 파일의 절대 경로와 빠진 줄의 `read_file` offset/limit을 준다 — 안내대로 읽는 가짜 모델은 빠진 줄을 정확히
  받았다(실모델이 따르는지는 재지 않았다). **win32에서 그 파일 경로가 260자 이상이면**(259자 성공·260자 실패, MAX_PATH) grok은
  파일을 `\\?\` 경로로 온전히 쓴 뒤 권한을 거는 `SetNamedSecurityInfoW`를 보통 경로로 불러 실패하고(ERROR_INVALID_NAME, os error
  123 — 호출과 반환값은 디버거로 확인했다; grok은 같은 호출을 auth.json에도 쓰고 그쪽 메시지는 소유자 전용 권한을 말한다 —
  `prompt_0.txt`에 무엇을 거는지와 결과 ACL은 읽지 않았다), 파일 안내를 버린 채 "저장하지 못했다"는 안내만 보낸다. 가운데가 모델에 닿지 않는다. 경로 길이 = `GROK_HOME` 길이 + 인코딩된 cwd
  길이 + 68이고, 인코딩에서 `:`·`\`·공백은 3자, 한글 한 글자는 9자가 된다. 래퍼는 그때도 `completed`를 돌려주었다(A59) — 이제는
  status를 그대로 두고 `message`로 알린다(`docs/04` "A59", 판정의 원천은 `delegate.ts`의 A59 주석).
  **1.0.50 재측정 (2026-10-12, 쿼터 0 — 루프백이 grok의 모델 요청을 받아 적고 Responses 스트림으로 답했다; 무엇을 어디서 쟀는지는
  괄호 안):** 경계는 그대로다(99,976은 그대로, 99,977은 파일 — win32 `--prompt-file`, Linux Docker `--single=`·`--prompt-file`; win32에서는
  작업 폴더와 `GROK_HOME` 길이를 바꿔도 같았다). 세는 것은 grok이 앞뒤 공백을 **깎은 뒤**의 UTF-8 바이트다 — 앞에 붙인 공백·LF·U+0085는
  깎여 세지 않았고 U+FEFF·U+200B는 남아 셌으며(win32 — Linux는 앞 공백 하나만 쟀고 같았다; 받은 요청의 `<user_query>` 머리에서도 같은 것이
  보였다), JavaScript `trim()`은 U+FEFF를 깎고 U+0085를 남겨 둘 다 반대다. 한글은 바이트로 센다(win32). 파일에는 `<user_query>` 줄로 감싼
  프롬프트가 들어가고(크기 = 바이트 + 27), 이름은 그 턴의 `prompt_index`를 따른다 — resume한 턴은 `prompt_1.txt`, 이어서 continue한 턴은
  `prompt_2.txt`였고 둘 다 세션이 처음 생긴 폴더 아래였다(win32; `chat_history.jsonl`의 user 항목이 `prompt_index`를 싣는다). 도구를 부른
  턴은 user 줄 뒤에 `tool_calls`가 든 assistant 줄과 `prompt_index` 없는 `type: "tool_result"` 줄을 남긴다(win32, 2026-10-13). **한 세션을
  두 실행이 함께 쓸 수 있다** — 첫 resume이 모델 답을 기다리는 동안 같은 세션의 둘째 resume이 끝까지 돌며 제 턴(`prompt_index` 2)을
  남겼다(win32, 2026-10-13). 파일 안내는 모델에게 "*Do not mention this file, the excerpt, or the omission to the user unless they
  ask or you could not read a part you needed.*"라고 덧붙인다. 260자 이상에서 보내는 안내는 "*[Full request could not be saved to a
  file — the excerpt above is truncated. Answer from it, and ask the user to resend the full content if anything essential is
  missing.]*"이고, 파일은 그때도 온전한 크기로 디스크에 있었다(win32). Linux는 파일 경로 532자에서도 파일 안내를 보냈다 — 260자
  실패는 win32의 것이다. macOS는 재지 않았다.
  기록된 질의는 잘린 앞부분·생략 표시·끝부분뿐이라 다른 프롬프트와 글자 그대로 같을 수 있다 — grok이 빼는 가운데의 한 줄만 다른 두
  프롬프트로 한 세션을 동시에 resume하자 두 user 줄의 질의가 같았고, 파일만 달랐다(win32, 2026-10-13). 프롬프트 안의 CRLF는 파일과
  기록에 그대로 남는다 — grok이 바꾸는 것은 앞뒤 공백뿐이었다(win32 `--prompt-file`, 2026-10-13). 같은 세션을 23 ms 간격으로 resume한 두
  실행은 둘 다 `prompt_index` 1을 받았고, 나중에 쓴 실행의 파일이 앞 실행의 `prompt_1.txt`를 덮었다 — 앞 실행의 모델이 받은 안내는 다른
  실행의 프롬프트를 담은 파일을 가리킨다(win32, 2026-10-13; 3초 간격의 두 resume은 서로 다른 번호를 받았다).
  **1.0.52 재측정 (2026-10-13, 쿼터 0, 같은 루프백):** 원시 실행으로 잰 경계(99,976/99,977)·한글·앞 공백·LF·U+0085 깎기·U+200B·작업 폴더
  길이·경로 길이(259자는 파일 안내, 260자는 "저장하지 못했다")·CRLF·파일의 틀(바이트 + 27)·같은 순간의 두 resume(24 ms 간격, 같은 번호)은
  1.0.50과 같았고(win32), Linux Docker의 `--single=`·`--prompt-file` 경계·앞 공백·532자 경로의 파일 안내도 같았다. 배포 번들로 잰 resume·continue
  턴의 `prompt_1`·`prompt_2`, 도구 호출 줄, 한 세션의 동시 실행, 기록이 같은 두 프롬프트도 같았다(win32). 배포 번들로 같은 순간에 resume한
  두 위임은 1.0.52에서 열세 번 가운데 열두 번 두 user 줄을 남겼고, 한 번(검토 9라운드 뒤의 재측정)은 나중 실행의 user 줄만 남겼다 —
  앞 실행의 턴 줄이 기록에서 사라졌고(그 실행의 요청도 잘려 같은 `prompt_1.txt`를 가리켰다), 두 실행의 assistant 줄은 남았다. 오프로드에서 달라진 것은 앞의 U+FEFF다(거절된 세션의 처리도 달라졌다 — 아래) — 1.0.52는
  맨 앞의 U+FEFF 하나를 지우고, 앞뒤 공백을 깎은 뒤, 맨 앞의 U+FEFF 하나를 더 지운다: U+FEFF 하나를 붙인 99,979바이트는 잘리지 않았고,
  U+FEFF·LF, LF·U+FEFF, U+FEFF 둘, U+FEFF·LF·U+FEFF는 다 지워졌으며, U+FEFF 셋이면 하나, LF·U+FEFF·LF면 LF 하나, 공백·U+FEFF·공백이면 공백
  하나가 남았다(파일과 기록에 같게). 1.0.50은 같은 묶음에서 U+FEFF를 하나도 지우지 않고 그 앞의 공백만 깎았다. 1.0.52에서 더 쟀다(win32):
  앞의 TAB·VT·FF·CR·U+00A0·U+1680·U+2003·U+2028·U+3000도 깎였고, Unicode 공백이 아닌 제어 문자 셋(U+0001·U+001B·U+007F)은 남아 셌다 —
  Rust `trim()`이 깎는 집합(Unicode White_Space)과 맞는다. 줄 끝이 짝 없는 CR인 프롬프트도 파일과 기록에 CR 그대로 남았다.
  **@로 붙인 파일 (2026-10-13, 쿼터 0, 같은 루프백):** 프롬프트가 `@경로`로 파일을 붙이면 grok은 그 내용을 — 5,000 토큰을 넘을 것 같으면
  `skipped="true"`와 그 한도를 적은 자리 표시를 — `<system-reminder>` … `</system-reminder>` 블록에 담아 `</user_query>` 뒤에 둔다: 파일에는
  틀 뒤에, 기록의 user 줄에는 그 태그와 grok의 안내 사이에, grok이 자르지 않은 턴에도(1.0.50·1.0.52, win32). 붙인 파일과 자리 표시는 그
  블록 안의 `<attached_files>` 태그에 든다(1.0.50·1.0.52; 자리 표시만 든 블록은 질의가 잘린 턴에서도 닫힌 채였다 — 1.0.52, 검토
  12라운드). 폴더(`@sub`·`@sub/`)와 PNG를 가리키는 `@`는 아무것도 붙이지 않았다(1.0.52, win32, 검토 12라운드 — 질의가 잘린 턴에서는
  `@sub`만 쟀다). 붙이는 것은 바로 앞이 글자·숫자·`_`가 아닌 `@` 뒤의 낱말(다음 공백까지)이 가리키는 파일이고, `@`와 낱말 사이의 공백은
  건너뛴다 — 공백 하나·둘, TAB, U+0085·U+00A0·U+3000, 줄바꿈, 빈 줄 뒤의 낱말도 붙였다(1.0.52, win32, 검토 13라운드: `@ f.txt`가
  `f.txt`를 붙였다). `x@f`·`_@f`·`1@f`·`가@f`·`é@f`는 붙이지 않았고 공백·TAB·U+3000·`:`·`.`·`#`·`/`·`-`·`@` 뒤와 줄 머리의 `@f`는
  붙였으며, `@f,`·`(@f)`·`` `@f` ``·`'@f'`·`"@f"`·`[@f]`도 붙이지 않았다(1.0.52, win32 — 뒤의 부호까지 파일 이름으로 읽는다: 뒤에 공백이
  오는 `(@f`는 붙였다, 검토 13라운드). 붙이는 것은 앞의 32개까지다 — 33번째부터는 안내도 파일도 없이
  버린다: 1 KB 파일 32개는 다 붙었고 33개·100개는 32개였으며, 3 KB 파일 40개는 파일에 32개·요청에 30개였다(1.0.52, win32, 검토
  9라운드에 검토자가 재고 32개·33개를 한 번 더 쟀다). 붙인 파일은 줄마다 번호(`1→`)가 붙어, 그 안의 태그는 줄 안에만 온다
  — 줄이 `</user_query>`·빈 줄·`<system-reminder>`인 파일도 그랬다(1.0.52, win32). 블록은 빈 줄 뒤의 `</system-reminder>`로 끝난다(블록
  안의 다른 빈 줄 — 항목 사이, 빈 파일의 항목 안 — 뒤에는 다른 태그가 온다). 경계는
  그 블록까지 센다 — 99,976바이트 질의에 6만 바이트 파일(자리 표시가 됐다)을 붙이자 잘렸다(1.0.52, win32). **붙인 파일이 요청을 넘치면**
  grok은 질의를 통째로 두고(75,355바이트까지 통째였고 97 KB 질의는 75.5 KB쯤으로 잘렸다) 붙인 파일을 뒤에서 자른다 — 생략 표시 없이,
  기록의 user 줄에서는 블록이 줄 중간에서 끝을 잃은 채 끊기고 그 뒤에 안내가 붙는다("attached context lines 1061–1253", 질의도 잘렸으면
  "user query lines …; attached context lines …", 260자 이상이면 "저장하지 못했다"). 파일에는 그때도 요청 전문(끝까지 닫힌 블록)이 들어간다
  (1.0.52, win32 — 97바이트 프롬프트와 18 KB 파일 여섯, 50 KB 프롬프트와 15 KB 파일 넷; 검토 8라운드에서 두 검토자가 재고 한 번 더 쟀다).
  1.0.50도 같게 잘랐다(win32, 검토 9라운드 — 72바이트·50,057바이트 프롬프트: 질의는 통째로, 블록은 끝을 잃은 채, 260자를 넘는 경로라
  "저장하지 못했다").
  **`/`로 부른 스킬 (2026-10-13·2026-10-14, 쿼터 0, 같은 루프백 — 검토 13–15라운드):** 깎은 프롬프트의 맨 앞이 `/이름`이면(대소문자는 가리지 않고, 다른
  낱말이나 다음 줄 뒤에서는 아니다) grok은 그 이름의 `user-invocable: true` 스킬을 부르고, 파일과 기록의 user 줄에서 `</user_query>` 바로
  뒤 — reminder 블록보다 앞 — 에 `<skill_information>` 줄로 열고 `</skill_information>` 줄로 닫는 블록을 둔다. 그 안에는 스킬 본문(줄
  번호가 없다)과 프롬프트가 두 번 더 든다. 경계는 그 블록까지 센다 — 35바이트 프롬프트와 120 KB 스킬, 52,010바이트 프롬프트와 3 KB
  스킬이 잘렸고, 안내는 "skill instructions lines …"를 적었으며 블록의 끝 줄은 남았다(1.0.52, win32). 명령과 Claude Code 쪽 스킬도 같은
  블록을 받는다 — grok 홈의 `commands/*.md`와 `~/.claude/commands/*.md`의 명령 파일(프런트매터 없이도), `~/.claude/skills`의 스킬,
  `/user:이름`, `$ARGUMENTS`를 쓰는 스킬(1.0.44·1.0.50·1.0.52, win32 — `~/.claude/commands`의 명령 파일은 검토 14라운드에 세 판에서,
  나머지는 14라운드에 1.0.52에서, 15라운드에 1.0.44·1.0.50에서 쟀다. 120 KB 명령·스킬은 세 판 모두 같은 안내로 잘렸다. 작업 폴더의
  `.grok/skills`에 둔 스킬은 세 판 모두 블록을 받지 않았다 — 그 까닭은 재지 않았다). 120 KB
  스킬과 18 KB 파일 여섯은 안내가 "skill instructions lines …; attached context lines …"로 둘 다 적었고, 10–60 KB 스킬과 같은 파일들은
  파일만 잘렸다(1.0.52).
  **모델 요청이 실패해도** 파일과 턴은 그 전에 쓰인다 — 루프백이 429를 주자 grok은 한 번 더 보낸 뒤 오류로 끝냈고(exit 1, 래퍼는
  `grok_error`), 500에는 spawn 뒤 2초쯤에 처음 보내고 4·8·18·36·66초쯤에 다시 보내다 90초 timeout에 걸렸다(1.0.52, win32, 검토 7라운드). 거절된 세션에서 1.0.52는
  턴을 쓴 뒤 모델 요청을 보내지 않고 브라우저 로그인을 기다렸다(1.0.50은 요청 두 번 뒤 2.6초 만에 exit 1 — 래퍼의 `auth_error`; 1.0.62·
  1.0.67·1.0.70은 §7 E — A68). **grok의 안내 뒤에는** 아무것도 오지 않았다 — 할 일 목록은 도구 결과에 남고, 배경 작업이 끝났다는 알림은 따로 된
  합성 user 줄이다(1.0.52, win32, 검토 11라운드). 세션 되감기는 헤드리스로 닿지 않는다 — `grok agent stdio`가 "Method not found"를
  돌려줬다(같은 라운드).
  ⚠️ 래퍼는 이 레이아웃에 기댄다 — 이 레포가 소유하지 않는 모양이다: `prompts/prompt_<N>.txt`의 이름(N = 그 턴의 `prompt_index`)과 틀
  (`<user_query>` 줄 사이에 grok이 지키는 그대로의 프롬프트), `chat_history.jsonl`의 user 줄(`type`·`prompt_index`·`content`), `</user_query>`
  뒤의 붙인 파일 블록(그 끝과, grok이 파일을 자를 때 기록에서 그 끝을 잃는 것), 붙인 파일의 줄 번호(질의의 끝과 블록의 끝이 줄 머리의
  태그로, 안내가 줄 머리의 표시로 가려지는 것은 이 번호 덕이다), 블록 안의 `<attached_files>` 태그(붙인 파일이 있었다는 표시), `/`로 부른
  스킬의 블록(그것을 여는 두 줄과 줄 머리의 끝 태그 — 기록 줄에서는 번호가 없는 그 안을 끝 태그가 남아 있으면 읽지 않고, 프롬프트
  파일에서는 그 안의 사본과 인용이 틀이 끝나는 곳과 그 뒤의 두 줄을 정할 수 있다), 두 안내 문구와 그것이 줄 머리에서 시작한다는 것, 안내 뒤에 줄 머리의 표시가 오지 않는다는 것, 파일 안내의 `attached context lines`, grok이 그
  기록에 덧붙인다는 것, 그리고 위의 깎기(앞의 공백·U+FEFF 묶음은 버전마다 다르다). 이것들로
  어느 파일을 이 실행의 것으로 말하고 무엇을 말하는지는 `docs/04` "A59"가, 판정과 그 근거는 `delegate.ts`의 A59 주석이 원천이다 — 여기
  옮겨 적지 않는다. 모양이 바뀌면: user 줄의 모양이 바뀌어 줄을 찾지 못하면 래퍼는 이 실행 동안 쓰인 파일만 이 실행의 것으로 말하고, grok이
  요청에 무엇을 넣었는지와 실행 밖 시각의 파일은 말하지 않는다. 안내 문구만 바뀌면 줄은 찾으므로 grok이 요청에 무엇을 넣었는지만 말하지
  않는다 — 다만 질의 바로 뒤가 reminder 블록이나 스킬 블록으로 열리는 턴은 알아보는 표시가 있어야 잘린 턴이라, 그런 턴은 잘린 턴이 아니게 된다: 질의가
  잘렸거나 블록이 끝을 잃었으면 통째인 턴도 아니어서 이 실행의 파일이 없으면 그 턴으로는 아무 말도 하지 않고, 둘 다 온전하면 통째인 턴이
  되어 이 실행의 파일이 있어도 아무 말도 하지 않는다. 안내가 줄 머리에서 시작하지 않게 돼도 같다. 안내 뒤에 줄 머리의 표시가 오게 되면 그
  마지막 표시가 안내로 읽힌다. `<attached_files>` 태그의 이름이 바뀌면 붙인 파일을 뺐다고는 말하지 않는다(질의가 잘렸으면 프롬프트의
  가운데, 아니면 요청의 일부). 스킬 블록을 여는 두 줄의 모양이 바뀌면(그 사이의 줄바꿈·공백은 reminder처럼 건너뛴다) 스킬을 부른 턴마다
  잘린 턴으로 읽혀 단정하지 않는 문장이 붙고, 끝 태그 줄을 찾지 못하면 그 턴은 통째인 턴이 아니며 블록 안의 글도 안내를 찾는 데 읽힌다 —
  다만 프롬프트가 그 끝 태그를 줄 머리에 인용하면 블록 안의 그 인용이 끝으로 읽힌다(1.0.52는 끝 줄을 남겼다). grok이 기록에 덧붙이지 않고 다시 써 실행
  전보다 짧아지면 래퍼는 그 끝 8 MiB를 읽어 그 안의 앞 실행 줄도 실행 동안의 것으로 친다 — 그 앞 실행 턴이 이 실행의 파일을 의심하게
  하거나, 잘린 것이 보이지 않는 이 실행에 단정하지 않는 문장을 붙이거나 거둘 수 있다.
  기록 안 블록의 끝 모양만 바뀌면 그 블록은 끝을 잃은 것으로 읽혀, 표시가 없는 턴은 잘린 턴도 통째인 턴도 아니다 — 이 실행의 파일이
  있으면 그 이름과 "확인하지 못했다"만, 없으면 그 턴으로는 아무 말도 하지 않는다. 다만 "넘기지 못했다"는 안내는 무엇을 뺐는지 적지 않아
  블록이 끝을 잃었는지로만 붙인 파일을 가리므로, 그런 턴에서는 붙인 파일도 뺐다고 말할 수 있다. 블록 뒤에 다른 reminder 블록이나 다른
  글이 와도 표시가 없으면 잘린 턴이 아니다. 줄 번호가 없어지면 붙인 파일 안의 태그 줄이 질의나 블록의 끝으로, 그 파일이 인용한 표시가
  안내로 읽힐 수 있다. 파일 안의 모양이(붙인
  파일 블록의 모양도) 바뀌면 붙인 id의 세션에서는 `prompt_0.txt`를 이 실행의 것으로 말하고, 다른 세션에서는 실행 동안 생긴 파일의 이름만
  단정하지 않고 댄다 — 다만 이 프롬프트보다 1 KiB 넘게 짧은 파일과, 틀의 두 끝을 지킨 채 grok이 지킬 수 있는 것보다 64 KiB 넘게 긴 파일은
  이 프롬프트를 담을 수 없는 것으로 보고 이름을 대지 않는다. 파일 이름이 바뀌면 파일을 찾지 못한다 — 붙인 id의 세션에서 0번 턴이 "넘기지
  못했다"고 적었으면 그것만, 이 프롬프트의 잘린 줄이 있으면 단정하지 않는 문장만 말하고, 폴더가 바뀌면 아무 말도 하지 않는다. grok이
  프롬프트의 내용을 바꾸거나(줄 끝 따위) 래퍼가 @로 파일을 붙였을 수 있다고 보지 않는 프롬프트를 99,977바이트보다 작은 데서 자르기 시작하면
  래퍼는 알아보지 못해 아무 말도 하지 않는다 — 바꾼 곳이 기록된 질의에서 grok이 뺀 부분뿐이면 단정하지 않는 문장을 파일 없이 말한다.
- **`--rules <RULES>`** (2026-09-22 실측): 시스템 프롬프트에 규칙을 덧붙인다. 커밋 금지 규칙을
  주면 grok이 편집만 하고 커밋을 거부한다. 1.0.13 `--help`에도 있다(2026-10-04 재확인 — 2026-09-22의 "1.0.13 스냅샷에는
  없다"는 틀렸다). 래퍼는 그래도 프롬프트 접미사를 쓴다 — 접미사는 어떤 CLI 버전도 깨지 않는다.
- ⚠️ **`--tools` / `--disallowed-tools`는 이름을 검증하지 않는다** (2026-09-22 실측): 존재하지
  않는 툴 이름을 줘도 exit 0, 에러 없음. 안전장치로 쓰면 **오타 하나가 조용히 무력화**된다.
  2026-09-30(1.0.44·1.0.41, 가짜 모델 — `monitor` 도구의 셸과 `Bsh`는 1.0.44에서만)에 더 쟀다: `--disallowed-tools`는 내부 id를 받는다 — 세션 기록에 보이는 이름
  `run_terminal_command`는 조용히 무시되고 `run_terminal_cmd`여야 한다(그래도 `monitor` 도구의 셸이 남는다). `--tools`에
  오타 하나가 있으면 **셸·쓰기를 포함한 19개짜리 세트로 돌아간다**(열린 쪽으로 실패; 도구 플래그가 없을 때의 기본은 25개).
  `--deny <RULE>`(반복 가능, 별칭
  `--disallowedTools`)의 규칙 이름은 대소문자를 가리고 틀린 이름(`bash`, `Bsh`)은 경고 없이 버려진다. `--agent`의 틀린 이름은
  디버그 로그에 WARN만 남기고 기본 에이전트로 돈다. `--no-subagents`는 헤드리스에서 효과가 없었다. plan에서 무엇이 무엇을
  막는지는 §6.

## 2. 출력 스키마 (정정됨 — 플랜 가정과 다름)

### `--output-format json` (권장): 단일 JSON 객체
```json
{
  "text": "Creating `hi.txt` ... Created `hi.txt` with the content `hey`.",
  "stopReason": "end_turn",
  "sessionId": "01a00048-...",
  "requestId": "c66d6378-...",
  "thought": "The user wants me to create ...",
  "usage": { "input_tokens": 19690, "output_tokens": 37 },
  "num_turns": 1,
  "modelUsage": { "grok-4.6-build": { "inputTokens": 19690, "outputTokens": 37 } }
}
```
- `text` — 어시스턴트 최종 텍스트(요약으로 사용). `thought` — 추론(요약에서 제외).
- **성공 판정은 `stopReason`.** 1.0.3 관측값: **`"end_turn"`**(정상 완료). 0.2.x는
  `"EndTurn"`. 플러그인은 둘 다 성공으로 본다 (`isSuccessfulStopReason`).
  `"cancelled"` / `"Cancelled"` 는 실패.
- 1.0은 `usage` / `num_turns` / `modelUsage` / `total_cost_usd`를 붙인다. **1.0.30에서는 항상
  붙었고(2026-09-22 실측), 플러그인은 v0.2.26부터 이것을 읽는다** — `tokens`·`turns`·`model`로
  결과와 이력에 싣는다(B3). 1.0.30 봉투 전문:

```json
"usage": { "input_tokens": 25641, "cache_read_input_tokens": 27648,
           "cache_creation_input_tokens": 0, "output_tokens": 270,
           "reasoning_tokens": 158, "total_tokens": 53559 },
"num_turns": 2,
"total_cost_usd": 0.02268684, "total_cost_usd_ticks": 226868400,
"modelUsage": { "grok-4.7-build": { "inputTokens": 25641, "outputTokens": 270,
                                    "cacheReadInputTokens": 27648, "cacheCreationInputTokens": 0,
                                    "modelCalls": 2, "costUSD": 0.02268684 } }
```

  ⚠️ **합산 함정 3개 (2026-09-22 직접 검증):**
  ① `input_tokens`와 `cache_read_input_tokens`는 **분리된 값**이다 — 합(53289)이 바로
  `grok usage <id>`가 말하는 `inputTokens`다. 그 위에 캐시를 또 더하면 이중계상.
  ② `total_tokens` = in + cacheRead + cacheCreation + out (53559). 우리가 다시 계산하지 않는다.
  ③ `reasoning_tokens`(158)는 `output_tokens`(270)의 **부분집합**이라 더하면 안 된다.
  그리고 `total_cost_usd_ticks` = `total_cost_usd` × 10¹⁰ (같은 수의 고정소수점 표현).
- ⚠️ **`total_cost_usd`는 플러그인이 노출하지 않는다.** **실측 2026-08-15 / 재확인 2026-09-22:**
  세션 토큰만 있고 `XAI_API_KEY` UNSET인 **구독** 실행도 `total_cost_usd`를 낸다. 봉투에는 어느
  과금인지 말하는 필드가 **없다** — `billing`은 서버 `GROK_BUILD_AUTH_MODE`만 따른다. 구독 사용자에게
  이 숫자를 "비용"으로 보여주면 일어나지 않은 청구를 말하는 것이다. 숫자가 필요하면
  `grok usage <SESSION_ID>`.
- 파서 = `JSON.parse(stdout)`. 토큰 이어붙이기 불필요.
- **1.0.44 (2026-09-30, win32, 원시 봉투 2개):** 최상위 키·`usage` 키·`modelUsage` 필드가 위 1.0.30 봉투와 같았다 —
  단 **`thought`는 한 번 빠졌다**(키 9개). 플러그인은 `thought`를 읽지 않는다. 호출자가 준 `--session-id`는 봉투에
  그대로 돌아왔다. (위 발췌에서 빠져 있던 `cacheCreationInputTokens`를 이번에 넣었다 — 1.0.13 샘플과 1.0.30 픽스처에도 있었다.)
  헤드리스 실행마다 따로 나가는 제목 생성 요청은 `modelCalls`에 세지 않았다 — 제목이 생성된 1.0.44 실세션 실행에서 봉투와
  `usage.json`의 `modelCalls`는 1이었다. 그 요청이 쿼터에 잡히는지는 `docs/10` B3와 같은 벽이다.

### `--output-format streaming-json`: JSONL, 토큰 조각

전체 캡처: [`samples/grok-streaming-json-sample.jsonl`](samples/grok-streaming-json-sample.jsonl)
(131줄). 아래는 그것을 줄인 것이다 — **2026-09-22 감사에서 이 파일을 가리키는 것이 레포 전체에
하나도 없다는 것이 실측됐다.** 플러그인이 이 포맷을 쓰지 않으므로 코드가 참조할 일은 없지만,
지우는 대신 인용한다: 아래 요약이 실제 출력과 일치하는지 확인할 수 있는 유일한 근거다.

```
{"type":"thought","data":"The"}
{"type":"text","data":"Creating"}
...
{"type":"end","stopReason":"EndTurn","sessionId":"...","requestId":"..."}
```
- 이벤트 타입은 **`thought` / `text` / `end` 뿐**. `data`는 토큰 조각(단어 단위)이라 이어붙여야 함.
- **`tool_use`/`file_edit` 같은 도구·파일 변경 이벤트가 전혀 없다.** (플랜의 `file_edit`/`result`
  가정은 틀림.)

→ 스트리밍이 불필요하므로 **MVP는 `--output-format json`을 쓴다** (파싱 단순, 동일 정보).

## 3. 변경 파일 탐지 (정정됨)

grok 출력(json/streaming-json 어느 쪽도)에 **변경 파일 목록이 없다.** 따라서:

- 변경 파일은 **git으로 도출**한다. 플러그인은 spawn **전후** `git -C <cwd> -c core.quotepath=false status --porcelain -z -uall` 차집합(`diffChangedFiles`, after \\ before)이다.
- ⚠️ MCP 서버는 grok stdout을 **메모리로만** 캡처해야 한다. stdout을 cwd 안 파일로 리다이렉트하면
  그 파일이 `git status`에 잡혀 오탐이 된다. (현 delegate 설계는 메모리 캡처라 OK.)
- cwd가 git 저장소가 아니면 `filesChanged`는 빈 배열.
- ⚠️ **알려진 한계:** 위임 전부터 dirty였던 경로를 grok이 더 고치면 under-report된다. 정밀 귀속이 필요하면 `worktree: true`.

## 4. 종료 코드 (정정됨 — 중요)

**exit code는 성공/취소 모두 0이었다.** `--permission-mode acceptEdits`로 아무것도 못 하고
`Cancelled`된 경우에도 exit 0. → **`r.code !== 0`만으로 실패를 판정하면 안 된다.**
성공 여부는 `isSuccessfulStopReason` — 1.0.3 `"end_turn"` 또는 레거시 `"EndTurn"`.

**1.0.44 (2026-09-30):** 성공은 exit 0이고, `--permission-mode plan`에서 권한 취소로 끝난 실행도 exit 0이었다
(`stopReason: "cancelled"`). 1.0.30의 `--max-turns` 취소는 exit 1이었다(§1) — 원인 차이인지 버전 차이인지는 가르지
않았다(`--max-turns`는 1.0.44에서 재지 않았다). 어느 쪽이든 플러그인은 exit 코드로 판정하지 않는다.

## 5. 안전 모델에 미치는 영향 (결정 완료 — Phase 1 MVP(0.1.0)에 배포됨)

기존 설계는 "`--always-approve`를 기본으로 쓰지 않는다(안전)"였으나, 실측 결과
**헤드리스로 실제 편집을 하려면 `--always-approve`(혹은 그에 준하는 권한 모드)가 필수**다.
따라서 안전 모델을 다음으로 이동했다 — **승인·배포 완료**(절대 원칙 #1, `delegate.ts`):
- grok은 대상 `cwd`(또는 래퍼의 `worktree: true` 격리)에서 편집하고, **플러그인은 자동 커밋하지 않는다**(grok에는 커밋하지 말라고
  이르고, 잰 폴더의 HEAD가 움직이면 `committed`로 알린다 — A32·A49)
- Claude/사람이 diff를 검토한 뒤에만 커밋
- 선택: `--sandbox <PROFILE>`(파일시스템/네트워크 제한), 래퍼의 `worktree: true`로 작업 격리(위임 도구는 grok의 `--worktree`를
  넘기지 않는다)

## 6. 부수 확인 (기존 미검증 주장 검증됨)

- **`--worktree`(git worktree 격리) 플래그 실재** — 다만 헤드리스 `-p`에서는 no-op이라 래퍼가 `git worktree add` 한다.
- **0.2.93:** `--best-of-n` + `--agent/--agents`가 병렬 탐색 근거였다.
- **1.0.3에서 삭제, 1.0.13에서도 그대로:** `--check` / `--best-of-n` (exit 2). 플러그인은 `best_of_n`을 spawn 없이 거절한다.
- `--agent <NAME>`·`--no-subagents`는 **1.0.13 `--help`에 실재한다**(2026-09-03 실측) — 다만 이 래퍼는 넘기지 않는다.
- `--sandbox`(env `GROK_SANDBOX`), `--permission-mode`(default|acceptEdits|auto|dontAsk|
  bypassPermissions|plan), `grok agent stdio|headless|serve`(ACP류) 존재.
- ✅ **1.0.30에서 `--permission-mode plan`은 다시 쓰기를 막는다 (2026-09-22 실측).** 같은 스크래치
  저장소에 "파일을 만들어라"를 헤드리스로 줬더니 **파일이 생기지 않았고 `stopReason: cancelled`**
  로 끝났다. 아래 1.0.13 문단과 **정반대**다.
- ✅ **1.0.41에서도 막는다 (2026-09-24 실측, win32).** 같은 과제의 plan 실행에서 grok은 `write` 도구를
  **호출했고**, 권한 요청이 `` User cancelled the execution for tool `write` ``로 거부됐다 — "안 썼다"가 아니라
  "쓰려다 막혔다"를 세션 기록으로 확인했다. 응답은 `planWroteFiles: false`·`filesChanged: []`.
  **1.0.44도 같았다**(2026-09-30, win32, 배포 번들과 원시 실행 각 1회, 같은 취소 문장·같은 권한 이벤트).
  ⚠️ 그렇다고 `planWroteFiles`를 지우면 안 된다. 이 절의 역사가 보여주는 것은 "plan이 안전하다"가
  아니라 **이 동작을 버전으로 단정할 수 없다**는 것이다(1.0.3 막음 → 1.0.13 안 막음 → 1.0.30·1.0.41·1.0.44 막음. 1.0.13의
  "안 막음"이 버전 때문이었는지 그때의 허용 규칙 때문이었는지는 이제 가를 수 없고, 허용 규칙이 있으면 1.0.41·1.0.44도 쓴다 —
  아래 마지막 항목).
  CLI는 스스로 업데이트하므로, 사용자 머신의 grok이 어느 쪽인지 이 문서는 알 수 없다. 탐지는
  **이번 실행의 사실**이라 버전과 무관하게 유효하다.
  ⚠️ 또한 이 머신에서는 `--always-approve` 없이도 편집이 되는데, 그것은 사용자
  `~/.grok/config.toml`에 `[ui] permission_mode = "always-approve"`가 있기 때문이다 —
  **이 머신에서 §5 안전 모델은 재측정할 수 없다.** 아래 1.0.13 기록은 그대로 둔다:
- ⚠️ **`--permission-mode plan`은 1.0.13에서 쓰기를 막지 않았다 (2026-09-05 실측).**
  1.0.3에서는 `end_turn` + text로 끝나며 파일을 쓰지 않았는데(0.2.x는 `Cancelled` + text),
  1.0.13 헤드리스 `--single=`에서는 **파일을 생성한다** — 플러그인 경유·플러그인 없이 직접
  실행 양쪽에서 재현. `--sandbox read-only`·`--sandbox strict`도 win32에서 막지 못했고,
  `--always-approve`를 빼도 썼다. 즉 **1.0.13에는 쓰기를 막는 플래그가 없다**; 봉쇄 수단은
  격리(`--worktree`/버릴 cwd)뿐이다. 플러그인은 막을 수 없으므로 **탐지해서 보고**한다 —
  `grok_build_plan`이 before/after porcelain + `git diff HEAD` 해시를 비교해
  `planWroteFiles`로 알린다(v0.2.19). 성공 판정은 여전히 text 유무.
- ⚠️ **plan은 쓰기를 막는 장치가 아니다 (2026-09-30, 1.0.44·1.0.41 동일).** 위의 "막는다"는 **허용 규칙이 없을 때**의
  사실이다. `--permission-mode plan`은 `default`와 같은 묻기 정책이고(1.0.44 문서는 "Accepted for compatibility"라 부른다;
  grok이 스스로 들어가는 쓰기 차단 plan 모드는 `enter_plan_mode`로 따로 있다), 헤드리스에는 물을 사람이 없어 승인되지 않은
  호출이 취소될 뿐이다. 승인된 호출은 plan에서도 돈다 — grok `config.toml`의 `[permission] allow`, 기억된 승인
  (`permission.toml`), 그리고 **Claude Code의 `~/.claude/settings.json`**(`permissions.allow`,
  `defaultMode: bypassPermissions`/`acceptEdits`; `grok inspect --json`의 `permissions.sources`에 보인다).
  - 실모델로 배포 번들의 `grok_build_plan`을 돌리니 `Write` 허용 하나로 파일이 생겼다(규칙이 없는 대조군은 취소).
  - 가짜 모델(도구 호출을 강제한다)로는 권한 계층이 `search_replace`·`git commit`·`git push`·`gh api`·MCP 도구·PowerShell
    쓰기·`monitor` 도구의 셸·하위 에이전트의 쓰기까지 승인했다. push·`gh`·MCP는 `planWroteFiles`·`committed`에 보이지 않는다.
  - win32의 `--sandbox read-only`는 아무것도 막지 않았고 경고도 없었다. `>` 리다이렉트는 시도한 여섯 허용 형태 모두에서
    승인되지 않았다.
  - grok 설정의 `[ui] permission_mode = "always-approve"`는 `--permission-mode default`·`plan`을 주면 쓰기를 승인하지 않았다 —
    같은 설정에서 두 모드의 쓰기는 취소됐고, 플래그가 없으면 썼다(1.0.41·1.0.44, 가짜 모델; 다른 모드 값은 재지 않았다).
  - `worktree`는 가두지 않는다(1.0.44, 가짜 모델). worktree에서 시작한 plan도 `git push` 허용 규칙대로 push했다 — HOME 안에 둔
    linked worktree(`<HOME>\w`, 174자)와 HOME 밖 linked worktree 둘 다. worktree 안을 가리킨 `Write`(절대 경로)는 worktree에
    떨어졌고, worktree 밖을 가리킨 쓰기는 재지 않았다(cwd 밖 쓰기가 막히는 것을 본 것은 Linux 커널 샌드박스뿐이다 — §13,
    샌드박스가 없으면 파일 도구·셸 모두 cwd 밖에 썼다). 배포 번들의 worktree plan(worktree 경로 212자)이 아무것도 하지 않은 것은
    경로 탓으로 보인다 — 래퍼의 배치(`<HOME>\.grok-build\worktrees\<이름>`)를 215자로 재현하니 grok 디버그 로그가 `git repo
    discovery failed unexpectedly error=path too long` 뒤에 `allow deferred to confirmation floor`를 남겼고 호출은 취소됐다.
  - 모델이 처음 부른 쓰기·셸 도구가 취소되면 헤드리스 턴이 끝난다(`num_turns` 1) — 그때 돌아오는 것은 의도 한 줄이거나
    오류다(파일을 만들라는 과제 세 번으로 봤다; 읽기 도구만 쓰는 실행은 끊기지 않는다).
  - 닫는 옵션: `--deny Bash --deny Edit --deny Write --deny MCPTool(*)`가 잰 경로를 전부 막았다(1.0.41·1.0.44, 거부 뒤에도
    턴은 이어진다). 대가로 `git status` 같은 읽기 셸도 막힌다. 규칙 이름은 대소문자를 가리고 틀린 이름은 경고 없이 버려진다.
    이 규칙 밖의 도구(`web_fetch`·`web_search`·이미지·영상 생성·`send_feedback`)는 재지 않았다(예약·백그라운드 도구는 이 절 마지막 항목).
  - 래퍼 대응(A50, v0.2.39): 모든 plan spawn이 `--permission-mode plan` 바로 뒤에 이 네 규칙을 넘긴다(`delegate.ts`의
    `PLAN_DENY_ARGS`). 2026-10-04에 배포 번들과 가짜 모델로 다시 쟀다(사용자식 허용 규칙을 버릴 홈의 `~/.claude/settings.json`에).
    v0.2.38 번들은 1.0.44·1.0.46 모두 push·`gh api`·MCP 호출을 돌렸고 결과는 `completed`·`planWroteFiles: false`·
    `committed: false`였다. 고친 번들은 1.0.13·1.0.30·1.0.44·1.0.46 모두 셸("deny rule on bash"), 쓰기와 하위
    에이전트(`spawn_subagent`도 "deny rule on edit"), MCP("deny rule on mcp")를 거부했고 파일 읽기는 됐다. `--deny`는 1.0.13·1.0.30
    `--help`에도 있다(같은 날, 스크래치에 받은 바이너리). `grok_cli`는 원시 통로라(`--no-auto-update`만 덧붙인다) 거기서 넘긴
    `--permission-mode plan`에는 이 규칙이 붙지 않는다.
  - 예약·백그라운드 도구(2026-10-04~05, 가짜 모델): `scheduler_create`·`workflow`는 1.0.44·1.0.46에서 "deny rule on edit"로
    거부됐지만 1.0.13·1.0.30에서는 네 규칙 아래에서도 돌았다. 허용 규칙 없이 잰 것은 `scheduler_create`다 — 1.0.13은 배포 번들
    한 번·직접 실행 두 번, 1.0.30은 직접 실행 세 번이다. 유지보수자의 직접 실행 두 번(버전마다 한 번)은 grok 설정에
    `[ui] permission_mode = "always-approve"`가 있었고, 나머지 넷(배포 번들 한 번, 머지 전 검토의 직접 실행 세 번)의 plan에는 그
    줄도 허용 규칙도 없었다. `workflow`는 `*` 허용 아래에서만 쟀다. `monitor`는 네 버전 모두 "deny rule on bash"였다.
    plan이 만든 durable 예약 작업은 plan 세션의 `resources_state.json`에 남고 결과는 `completed`·`planWroteFiles: false`다 — 머지 전
    검토가 고친 번들과 grok 직접 실행으로, 유지보수자가 같은 plan 모드·네 거부 규칙의 grok 직접 실행으로 쟀다. 그 세션을
    `--always-approve`로 resume하면 grok이 그 작업을 하위 에이전트로 발화해 파일을 썼다 — 1.0.13은 다섯 번 모두(고친 번들 셋,
    거부 규칙이 없던 v0.2.38 번들 하나(허용 `*`), grok 직접 실행 하나), 1.0.30은 세 번 중 두 번(고친 번들 하나와 grok 직접 실행
    하나; 고친 번들의 다른 한 번은 루프가 복원됐지만 실행이 끝날 때까지 발화하지 않았다). 새 세션은 발화하지 않았다(1.0.13에서
    한 번 쟀다). 이어가기 쪽은 모두 머지 전 검토가 쟀다.
    plan argv에 `--disallowed-tools scheduler_create,scheduler_delete,scheduler_list,workflow`를 더한 변이는 네 버전 모두
    `completed`였고 네 도구가 모델에 제시되지 않았다. 이 묶음의 일부만 넣은 변이는 세션 초기화가 "Requirements unsatisfied"
    (`GrokBuild:scheduler_delete`)로 실패했다(머지 전 검토, 고친 번들 변이). 래퍼 대응(A60, v0.2.53)은 이 절 마지막 항목.
  - **1.0.70 (2026-11-04, win32, 쿼터 0):** 가짜 모델(`[model.mock]`, `api_backend = "chat_completions"` — 도구 호출 하나를 강제한다),
    버릴 홈의 합성 세션. 배포 번들 v0.2.51의 `grok_build_plan`(네 거부 규칙)에서 두 도구는 제시됐고(도구 26개), 부르면 둘 다
    "*Tool `…` was not executed: Denied by permission policy: deny rule on edit*"였다 — `scheduler_create`는 `interval`·`prompt`·
    `durable: true`, `workflow`는 인라인 스크립트 변형으로 불렀다. plan은 `completed`·`planWroteFiles: false`였고, plan 세션 폴더에
    `resources_state.json`(1.0.13·1.0.30에서 예약 작업이 남던 파일)이 생기지 않았다 — 홈 전체에 그 이름의 파일이 없었다. 같은 argv로
    grok을 직접 띄워도 같았다. 그 argv에 네 도구의 `--disallowed-tools`를 더하면 exit 0·`end_turn`에 도구
    22개, 넷 다 없었다. `--disallowed-tools scheduler_create` 하나만 더하면 exit 0·`end_turn`에 도구 23개 — `scheduler_create`·
    `scheduler_delete`·`scheduler_list`가 함께 빠지고 `workflow`는 남았다. 위의 "Requirements unsatisfied"는 1.0.70에서 나지 않았다.
  - **1.0.13·1.0.30 다시, 그리고 래퍼 대응 (2026-11-04, win32, 쿼터 0, A60 → v0.2.53):** 같은 가짜 모델·버릴 홈·합성 세션으로, 옛 바이너리는
    x.ai의 배포 경로에서 버릴 폴더로 받아(`grok-<버전>-windows-x86_64.exe`) 그 폴더를 `GROK_BIN_DIR`로 줬다 — 번들이 띄운 grok의 버전은
    같은 서버의 `grok_cli ["--version"]`으로 확인했다. 배포 번들 **v0.2.52**의 `grok_build_plan`(네 거부 규칙): 1.0.13(도구 25개)과
    1.0.30(26개) 모두 네 도구가 제시됐고, `scheduler_create`(`interval`·`prompt`·`durable: true`)는 "*Scheduled task created (ID: …, every
    1 minute).*", `workflow`(인라인 스크립트)는 "*Workflow 'a60probe' started in the background. …*"였다 — 결과는 넷 다 `completed`·
    `planWroteFiles: false`. 1.0.70은 둘 다 "deny rule on edit"(위 항목과 같다). 이번에는 plan 세션 폴더에 `resources_state.json`이 없었다 —
    예약 작업은 1.0.13에서는 그 세션의 `chat_history.jsonl`·`updates.jsonl`에만, 1.0.30에서는 그 둘과 `resume_status.json`(`loops` — id,
    `interval_secs: 60`, 프롬프트)에 남았다(위 2026-10-04~05의 파일 위치와 다르다). 래퍼는 v0.2.53부터 모든 plan에 `--disallowed-tools scheduler_create,scheduler_delete,scheduler_list,workflow`를 거부 규칙 바로
    뒤에 넘긴다(`delegate.ts`의 `PLAN_DISALLOWED_TOOLS_ARGS`, 철자는 `delegate.test.ts`의 리터럴 비교). 고친 번들로 같은 두 호출을 다시 치면
    1.0.13(도구 21개)·1.0.30(22개)·1.0.70(22개) 모두 네 도구가 제시되지 않았고, 도구 호출 없이 plan이 `completed`로 끝났다. 같은 서버에서
    plan 한 번 뒤 그 세션을 `resume`(id)으로, 또는 `continue`로 잇는 plan도 세 버전 모두 같은 세션에서 `completed`였고 어느 요청에도 네
    도구가 제시되지 않았다 — `--disallowed-tools`는 `--resume`·`--continue`와 함께 받아들여졌다.
    - **세션에 이미 남은 반복 작업은 plan에도 복원된다(1.0.30).** v0.2.52 번들의 plan이 1.0.30에서 남긴 세션을 v0.2.53 번들의 plan으로
      이으면(resume) grok이 그 작업을 복원해 모델 요청에 "*This session was resumed after the previous process exited. … These loops are still
      scheduled despite the restart: …*"를 넣었고 `resume_status.json`은 사라졌다. 네 도구는 제시되지 않았다 — plan은 그 작업을 보거나
      지울 수 없다. 1.0.13(그 파일이 없다)·1.0.70(옛 plan이 거부됐다)에서는 그 문구가 없었다. 머지 전 검토가 먼저 쟀고 유지보수자가 따로 짠
      하네스로 다시 쟀다. 그 작업이 발화하는지는 가리지 못했다 — 머지 전 검토의 80초 턴에서는 그 plan에서도 승인 실행 대조군에서도
      발화하지 않았다.
    - **없는 이름.** `--disallowed-tools`에 없는 이름을 주면 1.0.70은 stderr에 "*warning: --disallowed-tools "scheduler_creat" names no tool, so
      it removes nothing*"을 쓰고 exit 0(`no_such_tool_xyz` 하나도 같다), 1.0.13은 말없이 exit 0이었다. 1.0.30은 없는 이름 하나는 말없이
      받았지만, 네 이름 중 하나만 틀린 묶음(`scheduler_creat,…`)에서는 세션 시작이 "*unsatisfied requirements*"(`GrokBuild:scheduler_create`)로
      exit 1이었다 — 위 1.0.44 시절의 일부 묶음과 같은 실패다. 성공한 plan의 결과에는 grok의 stderr가 실리지 않으므로 1.0.70의 경고도 사용자에게
      가지 않는다.
    - 머지 전 검토가 더 잰 것(재도출은 하지 않았다): 이 플래그를 단 plan으로 위임 세션을 이어도(resume·continue — 1.0.13·1.0.30·1.0.70),
      `--prompt-file`·`sandbox: read-only`·worktree plan을 돌려도(1.0.13·1.0.70) 네 도구가 제시되지 않았고, v0.2.53 plan 세션을 승인
      실행(`grok_build_delegate`의 `resume`)으로 이으면 네 도구가 다시 제시됐다(1.0.13·1.0.30·1.0.70에서 25·26·26개). 제시되지 않은 도구를
      모델이 불러도 1.0.13·1.0.30은 "*Tool not found*"였다.

## 7. 인증 만료/부재 신호 (+ 2026-07 플랜 정정 요약)

- Task 6 delegate 인자: `['--no-auto-update','--always-approve','--cwd',cwd,'--single='+prompt,'--output-format','json']`
- Task 4: `summarizeStreamingJson` → `parseGrokResult(stdout): { text, stopReason }` (JSON.parse 기반)
- Task 6: 성공=`isSuccessfulStopReason` (`end_turn`/`EndTurn`); 실패 분류는 stopReason + stderr 신호; `filesChanged`는
  spawn 전후 porcelain 차집합
- Global constraint: `streaming-json` → `json`; `--always-approve` 필수(안전 모델 §5)
- 인증 만료/부재 신호 — **세 경로가 관측됨** (A는 1.0.13에서 재현되지 않음):

  **A. 2026-07-13 (auth.json 치움, keyring 폴백 있을 수 있음):** 일부 환경에서 device-OAuth
  stderr + 블록 대기 → 래퍼 **timeout**. 신호: `accounts.x.ai/oauth2/device`,
  `Waiting for authorization` → timeout 분기에서 `auth_error`.

  **B. 2026-07-25 (격리 `USERPROFILE`/`HOME`, API 키 없음, Windows 실측):** 즉시 종료.
  ```
  stdout: {"type":"error","message":"Not signed in. ... grok login --device-code ... XAI_API_KEY ..."}
  stderr: Error: Not signed in. ...
  exit: 1
  ```
  → `parseGrokResult`가 `isError`/`stopReason: Error`로 파싱, `looksLikeAuthFailure` /
  `AUTH_ERROR_SIGNALS`(`not signed in`, `grok login --device-code`, …)로 **`auth_error`**.

  재현(실 홈 손상 없음): `cd mcp-server && npm run probe:unauth`. **2026-09-02 재실측(1.0.13):**
  B 봉투 그대로 — exit 1, `notSignedIn` 신호 매칭. 단 격리는 `HOME`/`USERPROFILE`이 아니라
  **`GROK_HOME`으로 고정해야** 한다(§8). 프로브는 `process.env`를 펼치므로 개발자 머신에
  `GROK_HOME`이 있으면 격리가 뚫려 **실제 세션으로 과금**됐다 — 실측으로 확인하고 고쳤다.

  **C. 2026-09-05 (1.0.13, win32) — 세션 "만료"는 대기가 아니라 폐기다.** A·B는 세션의
  **부재**만 측정한다. 만료는 auth.json이 **있는데 거부되는** 경우이고 CLI 안에서 다른
  경로다. 재현: `cd mcp-server && npm run probe:expired`(1.0.62·1.0.67·1.0.70의 C2는 아래 E — 로그인이 시작되면 프로브가 멈추고 적는다) (합성 auth.json을 격리
  `GROK_HOME`에 쓴다 — 실 `~/.grok`은 읽지도 쓰지도 않는다). 3회 연속 동일:

  | 변형 | auth.json | 결과 (exit 1, 첫 출력 10~20초) |
  |---|---|---|
  | C1 | `expires_at` 과거 + 갱신 실패 | `Not signed in.` — **B와 같은 봉투** |
  | C2 | `expires_at` 미래 + 서버가 거부 | `Unauthorized (401) … Invalid or expired credentials` |
  | B  | 파일 없음 (대조군) | `Not signed in.` |

  - **어떤 변형도 device-OAuth를 띄우거나 기다리지 않는다** — A 경로(블록 → wrapper timeout)는
    1.0.13에서 재현되지 않았다. 만료 세션의 답은 **폐기**다. 만료 순간을 사람이 캡처해 줄
    필요가 사라졌다.
  - ⚠️ **C2 봉투에는 옛 auth 신호가 하나도 없다.** `not signed in`도 `grok login`도 없고,
    오히려 xAI의 상용구가 *"Your session is still signed in … no need to run /login"* 이라고
    **정반대**를 말한다. `AUTH_ERROR_SIGNALS`에 `invalid or expired credentials`를 넣기 전에는
    이 경로가 `grok_error`로 분류돼 **그 문장이 그대로 사용자 안내가 됐다**(v0.2.18에서 수정).
    401/403 상태코드 자체는 여전히 신호가 아니다 — 매칭하는 것은 자격증명 문구다.
  - 프로브 주의: auth.json 항목 키는 `<oidc_issuer>::<oidc_client_id>`이고, 그 UUID는
    항목의 `oidc_client_id`와 같다(사용자 id가 **아니다**). 다른 UUID로 쓰면 CLI가 항목을
    찾지 못해 세 변형이 전부 B로 무너지고, 프로브는 조용히 `probe:unauth`의 사본이 된다.

  **D. 2026-09-30 (1.0.44, win32; 1.0.41로 A/B — B·C1은 바이트 동일, C2는 `Version:`만 다름).** 세 변형 모두
  exit 1이고 device-OAuth도 대기도 없다. 첫 출력은 약 2–5초(1.95–5.3초)이고 종료는 그 뒤 0.03–0.13초다(위 표의 10–20초는 1.0.13
  기록이다 — 같은 날의 코드 주석은 보고까지 약 25–30초라 적었고, 원자료는 남지 않았다).
  - B·C1: 서로 바이트가 같고 위 B 문구 그대로다.
  - C2(요지 — 줄바꿈과 열 맞춤은 ` / `로, 괄호 안은 `…`로 줄였다): `Internal error: "Unauthorized (401) from
    https://cli-chat-proxy.grok.com/v1/responses: Invalid or expired credentials (auth_kind=…, x_xai_token_auth=xai-grok-cli,
    upstream=…, reason=…) / Model: grok-4.6 / Auth: ApiKey / Version: 1.0.44 / Available: grok-4.6, grok-4.5"`. 괄호 안은
    실행마다 다르다(`bearer`/`PermissionDenied` 또는 `none`/`Unauthenticated`). 이 경로에는 1.0.13 봉투의 트레일러
    (*"… no need to run /login"*)가 없다.
  - ⚠️ **트레일러가 없어진 것이 아니다.** grok이 거부된 자격증명을 **지우지 못하는** 경로에서는 1.0.44에도 나온다 —
    Linux `strict` 프로필(bwrap 동작)의 401이 `Auth: Oidc`와 함께 그 문장을 달았고 auth.json은 그대로였다(§13). 모델·제공자
    키만 거부되고 세션이 남는 경로(`docs/10` B7의 모양)도 1.0.44에서 같은 트레일러를 냈다 — 주 턴에만 401을 주는 루프백으로
    봤고, xAI의 실제 401 본문에 래퍼가 무엇을 말하는지는 재지 않았다. 그래서 `invalid or expired credentials` 신호를 지우면
    안 된다는 규칙과 그 이유는 그대로다.
  - 또 하나의 401 문구: `Auth recovery succeeded but 4 authenticated inference requests were still rejected (401); giving up
    after 3 retries` — 합성 세션으로 한 위임에서 나왔다(새 실행은 win32·Linux, resume은 win32; 1.0.41·1.0.44 — §10의 가짜 토큰
    발급기 경로에서도 같은 문구다). 래퍼는 이것을 원문 메시지 그대로 `grok_error`로 낸다 — 로그인 안내가 없다. 실계정에서 어떤
    상태가 이 문구를 내는지는 `docs/10` B9.
  - **실세션에서 모델 키만 거부되면 (2026-11-29, 1.0.92 — `docs/10` B7을 닫은 측정, 방법은 §10의 실세션 항목과 같다).**
    - 실행 모델(grok-4.7)의 `[model."grok-4.7"]`에 가짜 `api_key`를 두었다. 그 키를 실은 주 턴만 401이었고, 같은 실행의 제목 요청은
      세션으로 200이었다 — 세션은 멀쩡했다.
    - xAI의 401 본문: `{"error":"Invalid or expired credentials (auth_kind=bearer, x_xai_token_auth=xai-grok-cli,
      upstream=PermissionDenied, reason=no auth context)"}`.
    - grok이 직접 낸 말(exit 1): `Internal error: {"message": "Unauthorized (401) from …/v1/responses: Invalid or expired credentials
      (…) / Model: grok-4.7 / Auth: Oidc / Version: 1.0.92 / Available: … / Authentication is temporarily unavailable (often a network
      blip right after wake). Your session is still signed in and will recover automatically — retry in a few seconds; no need to
      run /login.", "http_status": 401}`.
    - ⚠️ 진단 줄의 `Auth: Oidc`는 틀린 쪽을 가리킨다 — 거부된 요청은 모델 키를 실었다. "잠깐 기다리면 낫는다"도 맞지 않는다(설정을
      고치기 전에는 같다). B9의 "Auth recovery succeeded …" 문구는 나오지 않았다.
    - 배포 번들(v0.2.58)은 이것을 `auth_error`와 "구독 세션 인증이 필요/만료됐습니다 … `grok login`"으로 냈고, 같은 응답의
      `billingCaveat`는 grok-4.7의 키를 짚고 있었다. v0.2.59부터는 그 caveat가 있고 근거가 이 `invalid or expired credentials`일 때
      "이 실행이 그 모델로 돌았다면 거부된 자격증명은 그 키일 수 있다"를 덧붙인다(A85). 세션이 없다는 다른 신호("Not signed in" 등)와
      grok이 스스로 시작한 로그인에는 붙이지 않는다. `invalid or expired credentials` 신호를 지우면 안 된다는 규칙은 그대로다 —
      세션이 거부된 경우도 같은 신호다.
  - grok이 받지 않는 auth.json 모양(1.0.44, `grok models`로 판별): `{}`·0바이트·잘린 파일·다른 `<issuer>::<client_id>` 키는
    모두 "not authenticated"이고, grok은 이 파일들을 지우지 않는다. 레거시 scope 항목(`https://accounts.x.ai/sign-in`)은
    아직 읽는다 — 가짜 토큰이 거부되자 로그에 "entry removed"를 남기고도 파일에는 그대로 두었다. 래퍼의 사전 확인은 파일이
    있는지만 보므로 이 모양들에 "준비됨"이라고 답한다(`docs/10` A56).
  - 분류는 그대로다: B·C1은 `not signed in` 등으로, C2는 `invalid or expired credentials` 하나로 `auth_error`가
    된다(배포 번들로 확인).
  - **grok은 C1·C2 뒤에 `<GROK_HOME>/auth.json`을 지운다**(로그 `file deleted (no scopes left)`) — 위 "폐기"를 파일로
    본 것이다. 합성 C2는 액세스 토큰과 리프레시 토큰이 둘 다 거부된 경우다.

  **E. 2026-10-27 (win32; grok 1.0.62·1.0.67·1.0.70; 쿼터 0 — 합성 세션, 모든 홈을 버릴 폴더로) — 서버가 거절한 세션에서
  grok은 브라우저 로그인을 열고 사람을 기다린다(`docs/10` A68 — v0.2.48에서 고쳤다).** 위 D의 C2(1.0.44에서 exit 1)가 이 세 버전에서는
  그렇게 끝나지 않는다 — 1.0.52도 기다렸다는 기록이 §1 ③에 있다.
  - **경로(`<GROK_HOME>/logs/unified.jsonl` — 1.0.62·1.0.67·1.0.70의 로그가 같은 순서다).** 시작 때의 모델 카탈로그 요청이 실패하고
    grok이 그것을 서버의 거절로 읽는다(`refresh_reason: "ServerRejected"` — 상태 코드는 로그에 없다) → OIDC 갱신이 `invalid_grant` →
    `auth.permanent_failure`("Your session has expired. Run `grok login` to sign in again.") → auth.json 삭제 → 시작 단계 `eager_auth`가
    `cached_token`을 못 찾고 `grok.com`으로 → 한 줄 `{"…","pid":<grok의 pid>,…,"msg":"auth: inline auth flow","ctx":{"method":"grok.com",
    "headless":false,"reauth":false,"use_oauth":true}}` → 13–22 ms 뒤 기본 브라우저가 `auth.x.ai/oauth2/authorize`로 열린다(spawn 뒤
    2.1–4.7초 — 1.0.62 4회·1.0.67 1회·1.0.70 15회, 1.0.70은 2.1–2.6초; `redirect_uri`는 `http://127.0.0.1:<port>/callback`). 그 뒤
    stdout·stderr에 아무것도 없이 기다린다 — 세 버전 모두 340초(상한)까지 끝나지 않았다(1.0.70의 `docs/user-guide/02-authentication.md`가
    말하는 300초 로그인 상한을 넘겨서도). 같은 문서대로 헤드리스의 `RUST_LOG` 기본값은 `off`다 — `RUST_LOG=info`면 같은 줄이 stderr에도 나온다.
  - **MCP 서버는 그 전에 뜨지 않는다** — 플러그인을 구성한 위 20회 모두 플러그인 출처 서버가 0번 떴다. 같은 합성 세션도 아무 서버가 거절하지
    않으면(`GROK_CLI_CHAT_PROXY_BASE_URL`·`GROK_XAI_API_BASE_URL`을 404만 답하는 루프백으로) 세션을 그대로 열고 MCP 서버를 띄운 뒤 모델
    요청의 404로 exit 1(약 3초)이었다. 500만 답하는 루프백에서는 MCP 서버를 띄우고 모델 요청을 다시 보내며(간격 1.7–35초) 240초(상한)까지
    끝나지 않았다(1.0.62·1.0.70).
  - **막는 스위치는 찾지 못했다**(1.0.70, 각 1회 이상): `CI=true`·`BROWSER=none`·`DISPLAY=`·`SSH_CONNECTION`·`RUST_LOG=info`·
    `GROK_LOGIN_DEVICE_FLOW=1`·`=true`·`--no-ask-user`·`--oauth`·`--force-login` 모두 같은 줄(`headless:false`, 전송 `loopback`,
    `source=cli`)과 브라우저였다.
  - **브라우저를 열지 않는 경우**(1.0.70): 세션 파일이 없거나 `{}`면, 그리고 `expires_at`이 지나 갱신도 실패하는 세션(위 C1)이면 약 2초에
    `Not signed in`으로 exit 1. 거절된 세션의 `grok models`는 exit 0(약 3초, auth.json은 지운다).
  - **로그인 콜백**(1.0.62): 루프백 콜백에 거부(`error=access_denied`)를 주면 `OIDC authentication failed: access_denied …`, 가짜 코드를
    주면 `OIDC token exchange failed: HTTP 400 … invalid_grant`로 각각 exit 1이었고 MCP 서버는 뜨지 않았다.
  - **브라우저는 grok의 자식으로 뜨고 grok의 env를 물려받는다.** 버릴 `USERPROFILE`·`LOCALAPPDATA`면 Chrome은 버릴 폴더에 새 프로필로
    따로 떴다(그 Chrome 자식의 `--user-data-dir`가 버릴 폴더). 그 브라우저가 grok의 stdout·stderr 파이프를 붙잡았다 — 1.0.62를 12초에
    죽였는데 `close`는 브라우저를 죽인 27.8초였다.
  - **2026-10-17의 `probe:contract` STOP(`sessionAccepted`: exit 0, 표식 도달, 파이프는 125.6초에 닫힘).** 1.0.62 바이너리(공식 배포,
    X Corp. 서명)로 그 단계를 같은 조건으로 다시 쟀다: 거절된 세션은 MCP 서버 없이 기다렸고, 거부·가짜 코드는 exit 1이었고, MCP
    서버는 세션이 받아들여진 뒤에만 떴다. 그 격리에서 세션을 받아들이게 하는 길로 잰 것은 grok이 연 브라우저로 사람이 로그인하는 것
    하나다 — 그리고 오너가 그날 그 창에서 로그인했다고 확인했다(2026-10-27; 그날의 로그는 남지 않았다). 그래서 `workerMarker`는 이제 API 주소를
    루프백으로 돌리고, 합성 세션 프로브는 로그인이 시작되면 grok의 트리째(win32에서 그 브라우저까지) 멈춘다(`scripts/sign-in-stop.mjs`).

## 8. grok home 위치 — `GROK_HOME`, 그리고 win32의 `USERPROFILE` (2026-09-02, 1.0.13)

grok README: `GROK_HOME — Override config directory (default: ~/.grok)`.

```
grok --no-auto-update du --json                    → grok_home: C:\Users\dirtc\.grok
GROK_HOME=<tmp> grok --no-auto-update du --json    → grok_home: <tmp>
grok --no-auto-update models                       → "You are logged in with grok.com."
GROK_HOME=<tmp> grok --no-auto-update models       → "You are not authenticated."
```

- **폴백이 없다.** `GROK_HOME` 아래 `auth.json`이 없으면, `~/.grok/auth.json`이 멀쩡해도
  미인증이다(2026-09-30에 1.0.44·1.0.41로 다시 같았다). 따라서 auth 탐지는 반드시 `GROK_HOME`을 따라가야 한다 (`env.ts` `grokHome`·`grokHomeFor`,
  `auth.ts` `authFilePath`).
- **상대 경로 `GROK_HOME`은 grok의 작업 폴더 기준으로 풀린다 — 묻는 쪽 프로세스가 아니다**
  (2026-09-24, 1.0.41, win32, `grok du --json`, 쿼터 0). `P`는 grok을 띄운 폴더다:
  ```
  GROK_HOME=rel-home            (P에서)           → grok_home: P\rel-home
  GROK_HOME=rel-home  --cwd F   (P에서)           → grok_home: F\rel-home    ← 플래그가 이긴다
  GROK_HOME=~/.x                (P에서)           → grok_home: P\~\.x        ← ~를 풀지 않는다
  ```
  grok은 시작할 때 이것을 절대 경로로 굳힌다(`du`가 절대 경로로 답한다). 그래서 grok 대신 홈을 찾는 곳 —
  인증 사전 확인·`billingCaveat`·세션 색인·hook — 은 모두 **grok이 실행될 폴더**를 기준으로 물어야 한다
  (`grokHomeFor`, docs/10 A35 — v0.2.33까지는 서버·hook 자기 폴더 기준이라, 세션이 `<작업 폴더>/rel-home`에 있는
  위임을 "로그인 필요"로 거절했다). 위임은 `--cwd <작업 폴더>`로, worktree 위임은 `--cwd <새 worktree>`로
  grok을 띄운다. `grok_cli`는 사용자 인자를 그대로 넘기므로 인자에 `--cwd`가 있으면 tool의 `cwd`는 grok의
  폴더를 말하지 않는다. `grok login`도 실행된 폴더 기준으로 홈을 잡는다 — `grok login --help`만으로 `P\rel-home`이
  생겼다(네트워크 없음; 실제 로그인은 재지 않았다). 폴더마다 다른 홈을 쓰는 사용자는 그 폴더에서 로그인해야 한다.
- **Windows에서는 드라이브 없는 루트 경로(`\x`, `/x`)도 폴더를 따라간다** (2026-09-24, 1.0.41, `grok du`):
  ```
  GROK_HOME=\p\gh   (C:에서)                     → grok_home: C:\p\gh
  GROK_HOME=\p\gh   (D:에서)                     → grok_home: D:\p\gh
  GROK_HOME=\p\gh   (C:에서, --cwd <D: 폴더>)     → grok_home: D:\p\gh
  GROK_HOME=/p/gh   (C:에서 / D:에서)             → grok_home: C:\p\gh / D:\p\gh
  ```
  Node의 `isAbsolute`는 이것을 절대 경로라 부르므로, 플러그인은 `grokHomeDependsOnFolder`로 따로 가린다
  (v0.2.34 머지 전 반례 검토가 찾았고 이 표로 재현). 드라이브와 루트가 다 있으면(`C:\x`) 한 곳이다. **UNC도 한
  곳이다**(2026-09-25, 재검토자가 재고 두 번째로 다시 쟀다): `GROK_HOME=\\localhost\<share>` → `grok_home`이 그대로.
  공유 없이 서버만 쓴 `\\localhost`·`//localhost`는 grok이 exit 1 "*cannot stat … (os error 161)*"로 거부한다.
  판정은 "절대 경로가 아니거나 구분자 **하나**로 시작"이다 — 첫 판은 끝 구분자 없는 공유 루트를 폴더 의존으로 잘못 봐
  main이 거부하던 호출을 통과시켰다(재검토가 찾음, `CHANGELOG.md` v0.2.34).
- **`grok du`의 `grok_home`은 grok이 세션을 찾는 곳이 아니다 — Windows 경로 정규화 (2026-09-25, 1.0.41, 쿼터 0).**
  `du`는 홈을 다듬어 보고하지만(`"<dir>\h "` → `<dir>\h`), 세션은 `<GROK_HOME>\auth.json`을 **보통의 Win32 경로로**
  연다. 그래서 여기서 쓰는 오라클은 `du`가 아니라, 합성 세션을 둔 `grok models`("You are logged in" / "not
  authenticated")와 위임 모양의 헤드리스 실행("Not signed in" / 401)이다 — 둘은 함께 잰 모든 칸에서 일치했다.
  이름이 점·공백으로 끝나는 실제 폴더를 포함해 손으로 고른 81가지와 생성한 357가지(세션 위치 2곳씩, 714회)에서
  grok의 조회는 규칙 둘로 전부 설명됐다:
  ```
  R1  뒤에 성분이 더 오는 성분은 끝의 점이 정확히 하나일 때 그 점을 잃는다   h. → h, "h ." → "h ", h..·h... 그대로
  R2  grok의 작업 폴더는 마지막 성분 끝의 공백·점을 잃는다   "w " "w." "w.." "w. " → w  (1.0.70; ≤1.0.44는 구분자로 끝나면 아니었다 — A77)
  끝 공백은 어느 쪽도 아니다: GROK_HOME="<dir>\h " → grok은 "<dir>\h \auth.json"을 찾고 Not signed in
  \\?\ 는 정규화되지 않는다. \\.\ · //?/ · UNC(\\localhost\C$\…)는 된다
  끝의 탭·CR·LF, 드라이브 경로 앞의 공백 → du·models exit 1 (os error 123)
  빈 값("") → 미설정과 같다(기본 홈). 공백뿐인 값(" ") → 미설정이 아니다: du exit 1, models "not authenticated"
  ```
  cmd에서 `set GROK_HOME=C:\x && …`는 `"C:\x "`를, `set GROK_HOME= && …`는 `" "`를 넣는다(`set "GROK_HOME=C:\x"`는 공백 없음, 실측).
  Node의 fs는 드라이브·UNC 경로를 `\\?\`로 바꿔 정규화를 건너뛴다(`\\.\`는 그대로 두므로 Windows가 정규화한다) —
  그래서 플러그인은 grok 대신 찾을 때 R1·R2를 적용하고, 끝 공백은 그대로 둔 채 그렇다고 말한다(`env.ts` `grokHome`·
  `grokHomeFor`·`grokHomeNote`, `docs/10` A36 → v0.2.35). **재측정: `npm run probe:home`**(win32, 쿼터 0 — 합성 세션 +
  `grok models`, 두 배치 × 생성한 표기; 2026-09-25에 1.0.41로 728회, 건너뜀 0, 불일치 0; 2026-09-30에 1.0.44로 다시
  728·0·0이고 분류별 표가 1.0.41과 같았다). 수치의 이력은 `CHANGELOG.md` v0.2.35. **2026-10-27, 1.0.70: 728·0·68** — 불일치는 모두
  `relative`(256회 중 68회)이고 다른 분류는 0이었다. **2026-10-29에 A77로 규명·수정했다:** grok 1.0.70은 `--cwd`를 canonicalize해
  마지막 성분 끝의 점·공백을 **구분자 유무와 무관하게** 다듬는다(로그 오라클로 직접 재 `--cwd X\w..\`·`X\w .\`·`X\w.. .\`가 모두
  `X\w\h`로 열림을 확인; ≤1.0.44는 구분자로 끝나면 안 다듬었다 — R2의 그 예외가 1.0.70에서 사라졌다). 플러그인의 `win32FolderAsEntered`가
  그 예외를 쥐고 있어 `X\w..\h`를 예측했고, v0.2.50이 예외를 없애(항상 다듬음) `env.ts`를 grok과 맞췄다. 프로브의 `grokFound`는
  grok을 `cwd: folder`(raw)로 띄웠는데 현재 Node가 `w .\`·`w.. .\` 철자로 chdir하지 못해(리터럴 폴더가 있어도 spawn ENOENT) env 수정
  뒤에도 16회(모두 P 배치)를 거짓 "못 찾음"으로 남겼다 — 홈은 `--cwd`가 정하므로(위) 프로브를 진입 가능한 cwd에서 띄우고 시험 폴더는
  `--cwd`로만 넘기게 고쳤다. 그 뒤 **728·0·0**(1.0.41·1.0.44와 같다). `docs/10` A77(닫힘), `docs/releases/v0.2.50.md`.
  A35의 상대 경로·드라이브 없는 루트·`--cwd`가 이김은 이 세션 조회로도 다시 맞았다. `~`를 풀지 않음은 `du`로만 쟀다.
  **작업 폴더 자체도 같은 규칙으로 바뀐다(2026-11-04, 1.0.70, win32, 쿼터 0):** `grok --cwd <경로> inspect --json`의 `cwd`가 grok이
  쓰는 폴더다. `w`만 있으면 `w.`·`w..`·`w `·`w. `·`w.\`·`w \` 모두 `w`였고(R2), `m\w`만 있으면 `m.\w`는 `m\w`였다(R1). `w`와 `\\?\`로
  만든 `w.`가 함께 있어도 `w.`·`w.\`는 `w`였고, `w.`만 있으면 모든 철자가 exit 1이었다(`m .\w`·`m..\w`도 그 폴더가 없어 exit 1).
  Node 22의 `statSync`는 드라이브·UNC 경로의 같은 철자를 이름 그대로 찾는다(`\\?\`을 붙인다 — 결과가 `\\?\` 경로와 같다) — 그래서
  래퍼의 존재 확인과 grok이 다른 폴더를 봤다. `git -C <경로>`(git 2.45, Windows)는 grok처럼 정규화된 폴더를 읽었다. 장치 경로(머지 전
  검토가 쟀고 유지보수자가 다시 쟀다): `\\.\`은 Node가 다시 붙이지 않아 양쪽이 같이 정규화했다. `\\?\`로 친 경로는 grok도 이름 그대로
  먼저 찾지만 작업 폴더는 바뀐 폴더였다 — `w`와 이름 그대로의 `w.`가 함께 있으면 `--cwd \\?\…\w.`의 `cwd`는 `w`였고, 이름 그대로의 `w.`만
  있거나 `w`만 있으면 exit 1("os error 2")이었다. Node가 `\\?\`로 푸는 `//?/`는 grok이 정규화해 열었다(`w`만 있어도 `//?/…/w.`의 `cwd`가
  `w`). 성분 끝에 점·공백이 있는 이름 그대로의 폴더(`w.`·`w..`·`w `·중간 `m.`)는 `\\?\`로도 프로세스의 작업 폴더가 되지 못했다(그런
  폴더만 있으면 Node의 spawn이 ENOENT; 이름이 바뀌지 않는 중간 `m `·`m..`은 정상). 래퍼는 v0.2.54부터 `win32FolderAsEntered`의 답이
  경로와 다르면 존재 확인보다 먼저 거부한다 — `\\?\`·`//?/` 경로는 접두사를 뗀 같은 경로로 재고, `\\?\`로 친 경로는 이름 그대로의 폴더가
  있을 때만(`win32RenamedCwdMessage`, `docs/releases/v0.2.54.md`).
  남은 불일치 하나: `\??\`로 시작하는 `GROK_HOME`은 grok이 받아들이지만 Node의 fs는 그 경로를 조회하지 못해 플러그인은
  "로그인 필요"라 답한다(반례 검토, 같은 날 — 사람이 쓰는 표기가 아니고 거짓 거절 쪽이라 두었다). 2026-09-30(1.0.44)에
  긴 경로로 다시 재 보니 grok도 `models`만 로그인됐다고 할 뿐, 위임 모양의 헤드리스 실행은 os error 206으로 세션을 만들지
  못했다 — 그 경로에서는 거짓 거절이 아니다. 짧은 경로는 재지 않았다.
  v0.2.34 때 이 줄은 "끝 공백은 grok이 버린다"였고 `du` 하나로 쟀다.
- **`--cwd`의 약어는 받지 않는다:** `--cw <F>` → exit 2 *"unexpected argument '--cw' found"*(같은 날). 그래서 hook은
  `--cwd`·`--cwd=`만 보면 된다.
- **`HOME`은 grok home을 움직이지 못하지만, win32의 `USERPROFILE`은 움직인다** (`GROK_HOME` 미설정 시;
  2026-09-24, 1.0.41 — 2026-09-30에 1.0.44로 다시 같았다):
  ```
  HOME만 바꿈                      → grok_home 불변
  USERPROFILE만 바꿈               → grok_home: <USERPROFILE>\.grok
  HOME=a, USERPROFILE=b            → grok_home: b\.grok
  ```
  ⚠️ 2026-09-02의 이 줄은 "`HOME`/`USERPROFILE`은 움직이지 못한다"였지만, 그때 적은 명령 두 줄
  (`env -u HOME -u GROK_HOME …`, `env -u GROK_HOME HOME=<tmp> …`)은 **`HOME`만** 바꿨다 — `USERPROFILE`은 잰 적
  없이 같이 적혔다. 플러그인의 기본값(`os.homedir()`)도 win32에서 `USERPROFILE`을 읽으므로 둘은 일치한다.
  POSIX에서 무엇이 홈을 정하는지는 미측정이다.
- **바이너리는 따라 움직이지 않는다.** install.sh는 `BIN_DIR="${GROK_BIN_DIR:-$HOME/.grok/bin}"`이고
  `GROK_HOME`을 읽지 않는다. `GROK_HOME=<tmp>`로 옮겨도 `where grok`은 `~/.grok/bin/grok.exe` 그대로.
  → `grokBinDir`가 `grokHome`과 **독립인 것이 옳다**.
- 기본값이 겹쳐 보이는 이유는 둘 다 `~/.grok`을 기본으로 쓰기 때문일 뿐, 종속 관계가 아니다.
- 플러그인 소유 디렉토리 `~/.grok-build`(worktrees·history)는 grok 설정이 아니므로
  `GROK_HOME`을 따르지 **않는다**.

## 9. 확인 프롬프트 — 헤드리스에서 stdin은 열려 있으면 안 된다 (2026-09-02, 1.0.13)

`memory clear`는 `Are you sure? [y/N]`를 띄운다. 동일 argv, stdio만 다르게 실측:

```
stdin=pipe    → 25098ms, 타임아웃 강제 종료, exit null, 아무것도 안 지워짐
stdin=ignore  →   428ms, exit 0, "Are you sure? [y/N] Cancelled."
```

이 래퍼는 헤드리스 전용(프롬프트는 `-p`/`--prompt-file` argv로 전달)이라 stdin을 `ignore`로
둔다 → `defaultSpawn`. 실제로 지우려면 `-y`가 필요하다 (`commands/memory.md`).

**1.0.44 (2026-09-30):** `memory clear`는 위와 같다 — stdin을 닫으면 247ms에 `Are you sure? [y/N] Cancelled.`, 아무것도 안
지운다(1.0.41도 같다). `-y`를 주면 `[y/N]` 줄을 찍지 않고 지운다(1.0.41도 같다). 파이프에 `y`를 쓰면 지우므로 답은 콘솔이 아니라
stdin에서 읽는다. 배포 번들의 A9 탐지는 `cancelled: true`를 낸다. `[memory_v2] enabled = true`면 `memory-v2/` 아래 폴더를 통째로
지운다(`--all -y`는 `topics/`·`observations/`·`archive/`까지; 파이프와 memory_v2는 1.0.44에서만 쟀다). **2026-09-02에 이 자리에
적었던 문장 — `plugin install`(`--trust`)·`plugin uninstall`(`--confirm`)·`doctor fix`(`--yes`)에도 "같은 형태의 프롬프트가 있다" —
은 1.0.44에서 맞지 않는다**(`plugin install` 말고는 1.0.41로도 쟀다; 1.0.13에서 셋을 잰 기록은 없다). 헤드리스에서 셋 다
`[y/N]`을 띄우지 않았다:
- `plugin uninstall`은 저장소에 플러그인이 **하나뿐이면 `--confirm` 없이 바로 지운다**(exit 0, 배포 번들로도 `ok`). 여럿이면
  exit 1로 `--confirm`을 요구한다.
- `plugin install`은 `--trust` 없이 exit 1로 안내만 한다(로컬 폴더에서 설치하는 경우로 쟀다, 1.0.44).
- `doctor fix`는 고칠 것이 없으면 exit 0으로 끝난다(`No automatic fixes are available here.` — win32·Linux, 1.0.44). 고칠 것을
  지정한 `doctor fix ssh-wrap`은 win32에서 "not available on Windows"로 exit 1이고, Linux에서는 미리보기 뒤 exit 1 *"Cannot apply
  this fix without confirmation. Run it in an interactive terminal or add `--yes`"* — stdin이 아니라 터미널을 요구한다(둘 다
  1.0.41·1.0.44).

어느 것도 열린 파이프에 매달리지 않았다.

**2026-10-09 두 번째 방법 (새 하네스, 1.0.44, 배포 번들 v0.2.41, 버릴 홈).** `HOME`·`USERPROFILE`·`GROK_HOME`·`APPDATA`·
`LOCALAPPDATA`를 버릴 폴더로 옮겼고, 그 폴더의 `.claude/settings.json`이 `inspect --json`의 `permissions.sources`에 나타나는
것으로 grok이 옮긴 홈을 읽는 것을 확인했다(실제 홈의 플러그인·메모리 파일은 전후 해시가 같았다).
- `grok_cli ["plugin","uninstall","<이름>"]`은 `plugin install <폴더> --trust`로 넣은 플러그인과 로컬 마켓플레이스에서 이름으로
  넣은 플러그인을 모두 `ok`·exit 0·`cancelled` 없이 지웠다(`plugin list --json`에서 사라지고 설치 폴더도 지워졌다). 마켓플레이스에서
  넣은 플러그인은 저마다 제 `repo_key`를 받았다. `--trust` 없는 `plugin install`은 exit 1 안내였다.
- 여러 플러그인이 든 저장소(위의 `--confirm` 경우)는 그 모양을 만들지 못해 다시 재지 않았다 — 마켓플레이스 색인
  (`.grok-plugin/`·`.claude-plugin/marketplace.json`)이 든 폴더는 `plugin install`의 소스가 아니었다(*"no plugins found in the source"*).
- `memory clear`: `[memory_v2] enabled = true`면 `--global -y`와 `--all -y`가 저마다 `<GROK_HOME>/memory-v2/global/`을
  통째로(`MEMORY.md`·`topics/`·`observations/`·`archive/`·색인 DB) 지우고 `memory/MEMORY.md`는 남겼다. 꺼져 있으면 `--all -y`가
  `memory/MEMORY.md`만 지웠다(둘 다 그 작업 폴더의 워크스페이스 메모리는 없었다 — 워크스페이스 쪽은 재지 않았다). `-y` 없는
  `--all`은 지울 경로를 `The following will be deleted:` 아래 찍고 `Cancelled.`로 끝났다(`cancelled: true`).

래퍼 안내는 v0.2.42에서 이 사실대로 고쳤다 — `commands/cli.md`(지우기·설치·설정 변경은 보내기 **전에** 범위를 확인한다; 확인
프롬프트는 안전장치가 아니다)·`commands/memory.md`(`memory_v2`의 삭제 범위).

**2026-10-12 — 1.0.50에서 `memory clear`가 지우는 대상이 바뀌었다 (win32, 1.0.44와 나란히, 버릴 홈, 쿼터 0).** 두 바이너리를 같은 합성
레이아웃 셋(옛 `memory/`와 `memory-v2/`가 둘 다 있는 홈, 옛 것만, 새 것만 — 범위마다 grok이 만들지 않는 이름의 파일을 하나씩 섞었다)과
설정 7가지(설정 없음, `[memory] enabled = true`, `[memory_v2] enabled = true`, 둘 다 `false`, `GROK_MEMORY=0`, `GROK_MEMORY=1`,
`--no-memory`)에서 `-y` 없이 한 번, `-y`로 한 번 돌렸다(252회; 작업 폴더는 이 레포와 이름·`origin`이 같은 새 git 저장소, 임시 폴더 아래).
grok 안내가 임시 폴더에서는 메모리가 꺼진다고 해서, 작업 폴더를 임시 폴더 밖에 둔 `-y` 없는 실행(설정 7가지 × 범위 셋)과 `-y`(설정
없음)도 두 버전에서 돌렸다 — 대상이 같았다.
- **1.0.50:** 잰 설정 7가지 모두에서 대상이 `memory-v2/`의 범위 폴더였고, 있으면 통째로 지웠다 — 기본(워크스페이스)은
  `memory-v2/workspaces/<프로젝트>-<hash8>/`, `--global`은 `memory-v2/global/`, `--all`은 둘 다. 폴더 자체와 그 안의 grok이 만들지 않는
  이름의 파일까지 사라졌고, 옛 `memory/`는 어느 경우에도 남았다. 옛 트리만 있는 홈은 "*Nothing to clear: no memory files found.*"였다. 1.0.50이 버릴 홈에 써 둔 사용자 안내
  (`<GROK_HOME>/docs/user-guide/13-memory.md`)도 "*`clear` deletes the whole scope directory under `~/.grok/memory-v2/`*"라고 하고, 옛
  `memory/`의 노트는 워크스페이스를 처음 열 때 한 번 `topics/`로 가져온 뒤 쓰지 않는다고 말한다.
- **1.0.44:** 대상을 바꾼 것은 `[memory_v2] enabled = true` 하나였다(`[memory]`·`GROK_MEMORY`·`--no-memory`는 바꾸지 않았다). 켜면 위와
  같은 `memory-v2/` 범위 폴더, 아니면 옛 트리다 — 기본은 `memory/<프로젝트>-<hash8>/` 폴더를 통째로(grok이 만들지 않는 이름의 파일까지),
  `--global`은 `memory/MEMORY.md` 한 파일. 새 트리만 있는 홈에서 꺼져 있으면 "Nothing to clear"였다.
- **워크스페이스는 저장소 단위다.** 이름이 다른 폴더라도 `origin`이 같으면 같은 `<프로젝트>-<hash8>`를 찍었고, 이름이 같아도 `origin`이
  다르거나 git이 아니면 그것을 찍지 않았다(두 버전, 임시 폴더 밖). 1.0.50의 안내도 같은 저장소의 클론·worktree가 한 워크스페이스 범위를
  쓴다고 한다.
- **`-y` 없는 실행과 `-y`.** 두 버전 모두 `-y` 없는 실행은 지울 경로를 "*The following will be deleted:*" 아래 찍고 `Cancelled.`로
  끝났다 — 범위마다 폴더 경로 하나(`--all`이면 둘)이고, `[memory_v2]`를 켜지 않은 1.0.44의 global 범위만 파일 경로(`memory/MEMORY.md`)다.
  짝지은 `-y`가 지운 것은 그 경로(폴더면 안의 전부)와 같았다.
  다른 프로젝트의 워크스페이스는 어느 경우에도 남았다. 배포 번들 v0.2.42의 `grok_cli`로 1.0.50에서도 같았다 — 설정 파일 없는 홈에서
  `["memory","clear","--global","-y"]`가 `memory-v2/global/`을 지우고 `memory/MEMORY.md`는 남겼다.
- **재지 않은 것:** Linux·macOS, 관리형 원격 설정, 대화형으로 `y`를 답한 경우, 지운 뒤 다음 세션이 옛 `memory/`의 노트를 다시 가져오는지.
- `commands/memory.md`는 v0.2.42까지 대체로 1.0.44의 도움말을 따라 1.0.50에서 지워지는 것을 실제보다 좁게 말했다(A64). v0.2.43부터는
  범위를 확인받을 때(사용자가 동의하기 전에) 버전·설정과 상관없이 범위마다 폴더 전체가 지워질 수 있다고 말하고, 위 측정을 버전을 붙여
  적으며, `-y` 없이 보내 지울 목록을 보지 말라고 한다(`docs/releases/v0.2.43.md`).

## 10. 인증 우선순위 — 세션이 있으면 env 키는 **쓰이지 않는다** (2026-09-02, 1.0.13)

절대 원칙 #1(구독 모드에서 API 키 env 제거)의 근거를 실측했다. **원칙은 유지되지만, 오래
적혀 있던 근거는 1.0.13에서 사실이 아니다.**

### 잘못된 측정법 — `grok models`는 요청 인증을 말해주지 않는다

```
grok --no-auto-update models                          → "You are logged in with grok.com."
XAI_API_KEY=xai-BOGUS… grok --no-auto-update models   → "You are using XAI_API_KEY."
GROK_CODE_XAI_API_KEY=xai-BOGUS… grok … models        → "You are using XAI_API_KEY."
```

이 상태 문구는 **env에 변수가 있느냐**만 보고한다. 이걸 근거로 "키가 우선"이라고 결론내면
틀린다. 실제 요청이 어느 자격증명으로 나가는지는 별개다.

### 결정적 실측 — 실제 요청을 걸어본다

같은 env(가짜 키 존재 + 유효 세션)로 진짜 한 턴을 돌린다:

```
XAI_API_KEY=xai-BOGUS… grok --no-auto-update -p "Say ok." --output-format json --debug-file dbg.log
→ exit 0, stopReason "end_turn", text "ok"     (401이 아니다)
```

디버그 로그가 순서를 그대로 보여준다:
```
phase=eager_auth
auth: authenticate request method=cached_token
auth: cached_token handler set api_key (SessionToken)
authenticate response: auth_mode "Oidc", <계정>
```
→ **`auth_type=SessionToken`. API 키는 시도조차 되지 않는다.** `xai-` + 80자로 형식을 맞춘
무효 키로 반복해도 동일하게 세션으로 나갔다 — 즉 "형식이 틀려서 무시된 것"이 아니다.

**측정 범위(이 밖으로 일반화 금지):** 헤드리스 `-p … --output-format json` 5가지 형태에서
전부 `auth_type=SessionToken` / `method=cached_token`, exit 0 — ① 기본 ② `-m grok-4.5`
③ `--permission-mode plan` ④ 연속 2회차(캐시 상태) ⑤ `XAI_API_KEY` 대신
`GROK_CODE_XAI_API_KEY`. 어떤 로그에도 `auth_type=ApiKey` / `has_api_key`가 없었다.
**미측정:** `-p` 밖의 서브커맨드, 만료된 세션, `--resume`.

### 문서 두 곳이 서로 반대다 — 실측은 user-guide 쪽이다

| 출처 | 문장 | 실측과 |
|---|---|---|
| `~/.grok/README.md` L111 (퀵스타트) | *"The API key takes precedence over browser credentials."* | **불일치** |
| `~/.grok/docs/user-guide/02-authentication.md` L53 | *"Grok uses the API key as a fallback when no session token is active. If you have already signed in interactively, the stored session token takes precedence."* | **일치** |
| 같은 문서 L289–291 (전역 순서) | ① per-model `api_key`/`env_key` → ② **세션 토큰** → ③ `XAI_API_KEY` 폴백 | **일치** |

README 한 줄은 "아직 로그인 안 한 CI 환경" 맥락의 퀵스타트 문장이다. 전역 우선순위의
정본은 user-guide다.

### per-model `api_key`는 실제로 세션을 이긴다 (실측)

격리 `GROK_HOME` + 세션 복사 + `config.toml`에 per-model 키를 넣고 측정:
```
[model."grok-4.6"]        ← 따옴표 필수 (아래 함정)
api_key = "<bogus>"
→ debug: has_api_key=true, auth_type=ApiKey, model_byok="byok", 401
```
→ **env 정제로는 막을 수 없다.** 막는 것은 여전히 범위 밖이다. **v0.2.33부터는 감지해서 알린다**
(`billingCaveat`, 막지 않음) — 설계·완료 조건은 `docs/specs/2026-09-24-config-model-keys-billing-caveat.md`,
그 감지를 잰 결과는 이 절 끝 "플러그인의 감지".

⚠️ **TOML 함정:** `[model.grok-4.6]`은 dotted key로 파싱돼 `model.grok-4` + 필드 `6`이 되고
설정이 **조용히 무시**된다(`grok inspect`가 `key=grok-4 field=6` 경고). 반드시
`[model."grok-4.6"]`처럼 따옴표로 감싼다. README의 예시 자체가 같은 함정을 안고 있다.

### 그래서 원칙 #1은 왜 유지되나 — 근거를 바꾼다

env 정제의 정당성은 "키가 세션을 이긴다"가 **아니다**(1.0.13에서 반증됨). 정당성은:

1. **구독 모드는 종량제 자격증명을 아예 쥐지 않는다는 정책 보장**이다. 세션이 없거나 만료된
   순간 env 키는 폴백 경로가 되고(user-guide ③), 그때 구독 모드 실행이 조용히 종량제로
   넘어갈 수 있다. 키를 지우면 그런 실행은 조용히 과금되는 대신 `auth_error`로 **명시적으로
   실패**한다(§7-B). 이건 우선순위 문제가 아니라 실패 모드 선택 문제다.
2. 문서가 서로 반대이고 CLI는 스스로 업데이트된다. 관측되지 않은 조합(유효한 실키)에
   플러그인의 과금 정확성을 걸지 않는다.

**미측정으로 남는 것:** *유효한* 실제 API 키. 안전상 주입하지 않았다. 세션이 있을 때 grok이
키를 시도조차 하지 않는 것은 확인했지만, 유효 키에서 코드 경로가 갈릴 가능성은 배제하지
못한다. 위 1번 정당성은 그 결과와 무관하게 성립한다.

### 자격증명의 출처는 API 키 둘보다 넓다 (2026-09-24, 1.0.30·1.0.41)

- **`GROK_AUTH_PROVIDER_COMMAND`** — grok README가 문서화한 외부 토큰 발급기. 실측(가짜 발급기, 쿼터 0):
  합성 `auth.json`이 있는데도 grok은 **세션을 열 때 발급기를 불렀고**, 그 토큰으로 추론을 네 번 재시도한 뒤
  401로 끝냈다("Auth recovery succeeded but 4 authenticated inference requests were still rejected" — 같은 문구는 2026-09-30에
  발급기 없이 합성 세션의 위임(새 실행·resume)에서도 나왔다, §7 D). README는
  401 뒤 `GROK_AUTH_EXPIRED=1`을 붙여 다시 부르는 헤드리스 갱신 계약도 적는다. 즉 **발급기가 진짜면 거부될
  세션이 인증된다.**
- 그래서 **실계정에 닿으면 안 되는 프로브**(`probe-expired-session`, `worker-marker-probe`)는 부모 env의
  `GROK_*`·`XAI_*`를 **전부** 지운다(`scripts/synthetic-auth.mjs`의 `isolatedGrokEnv`). 플러그인 본체의
  구독 모드(`buildGrokEnv`)는 원칙 #1대로 종량제 키 둘만 지운다 — 그것으로 충분한지를 아래에서 쟀다.

**구독 모드에서 다른 변수가 API 키(종량제) 자격증명이 되는가 — `docs/10` B6의 답 (2026-09-24, 1.0.30·1.0.41).**
방법: 새 `GROK_HOME`, 부모의 `GROK_*`·`XAI_*` 제거, 시험할 변수만 **가짜 값**으로(쿼터 0). 판별은 grok 자신의
디버그 로그로 한다 — `auth_type=ApiKey`/`has_api_key=true`, 또는 `api.x.ai/v1/models`의 "Incorrect API key".
⚠️ 서버 401의 `auth_kind`나 세션 없을 때의 `auth_type=ApiKey`는 판별자가 아니다(아무것도 없어도 찍힌다 — 대조군).

| 변수 / 경로 | 결과 |
|---|---|
| `XAI_API_KEY`, `GROK_CODE_XAI_API_KEY` | **API 키로 전송된다** (시작 시 모델 목록 조회) — 플러그인이 지운다 |
| `GROK_DEPLOYMENT_KEY` | 관리 정책(managed config) 조회와 텔레메트리 인증에만 쓰인다. 모델 API·추론에는 **안 쓰인다** |
| `GROK_ALPHA_TEST_KEY`, `GROK_LOCAL_AUTH`, `GROK_AGENT_SECRET`, `GROK_AUTH_PROVIDER_ACCESS_TOKEN`(단독) | 아무 데도 보내지 않았다 |
| `GROK_AUTH_PATH` | 세션 파일 위치를 바꾼다 — **세션** 인증(종량제 아님). 규칙(2026-12-23, 1.0.116, win32, 합성 세션, `grok models`): **파일**을 가리키고, 있으면 홈의 `auth.json`은 보지 않는다. 상대 값은 `--cwd` 기준(프로세스 폴더·홈이 아니다), `~`는 풀리지 않는다, 폴더를 가리키면 세션이 없다, 빈 값은 없는 것과 같다. 이름 끝의 공백·점과 폴더 성분 끝의 점 하나는 떼고 연다; 끝의 탭·구분자와 앞의 공백은 떼지 않는다. **`grok login`도 이 파일에 쓴다**(2026-12-23, 1.0.116, win32 — `GROK_OIDC_ISSUER`·`GROK_OIDC_CLIENT_ID`로 가리킨 루프백의 가짜 발급자, 버릴 홈, 로그인을 끝까지): 없는 폴더는 만들고 홈에는 `auth.json`을 만들지 않는다; 변수가 있는 폴더를 가리키면 exit 1로 끝나고 아무것도 쓰지 않는다; 변수가 없으면 `GROK_HOME` 아래에 쓴다(A122) |
| `GROK_CONFIG` / `GROK_CONFIG_PATH` 오버레이의 모델별 `api_key` | **버려진다** (세션만 쓰임 — 문서의 허용 목록과 일치) |
| `GROK_AUTH` | 문서에 없는 인라인 인증 저장소. auth.json 형식을 포함한 5가지 형식이 전부 파싱 실패 → 파일로 대체. **스키마 미상 — 미측정** |
| **`config.toml` 모델별 `api_key` / `env_key`(이름이 가리키는 변수)** | **세션이 있어도 쓰인다**(`auth_type=ApiKey`) — 1.0.13 결론이 현재도 유효. env 정제로 못 막는다. ⚠️ 판별력 주석(같은 날 뒤에 잼): 이 환경의 합성 세션에서는 `auth_type=ApiKey`가 자체 키 없는 모델에도 찍혔다. 1.0.41에서 모델을 가르는 판별자는 아래 "플러그인의 감지"의 `model_byok`다. 실세션 기준의 결론은 1.0.13 측정에 있다 |
| 위 설정 키 + `GROK_DISABLE_API_KEY_AUTH=1` | **여전히 쓰인다** — 이 스위치는 세션이 없을 때의 API 키 *로그인*만 거부한다. 대책이 아니다 |

즉 **env만으로 생기는 우발적 종량제 폴백은 두 키뿐이고 플러그인이 지운다.** 남는 경로는 사용자가 `config.toml`에
직접 적은 모델별 키이며(2026-09-30에 더 잰 경로 — `[model_providers]`로 물려받는 키, 제목 생성 요청에 실리는 키 — 는
아래 "1.0.44 재측정", 물려받는 규칙은 아래 "`[model_providers]` 상속"), 막는 것은 범위 밖이다(Grok 반증은 `env_key`가 가리키는
변수를 "env가 관여하는 경로"로 짚었다 — 맞지만 뿌리는 같은 설정 파일이다). 알리는 것은 v0.2.33에서 했고 물려받는 키까지 넓힌 것은
A51이다 — 아래. 미측정: `GROK_AUTH`의 올바른
스키마, 유효한 자격증명에서의 동작(`GROK_OAUTH2_*`·`GROK_OIDC_*`는 2026-09-30에 가짜 값으로 쟀다 — 아래).

### 1.0.44 재측정 — 새 자격 env는 없다 (2026-09-30, win32; 1.0.41로 A/B 동일)

- **이름 비교.** 두 바이너리에서 env 이름을 바이트 수준으로 뽑아 비교했다. 1.0.44에만 있는 이름은 셋 —
  `GROK_ARTIFACTS_BIND_REMOUNT`, `GROK_FILE_ACCELERATION`, `GROK_FILE_ACCELERATION_ROUTES` — 이고 자격증명이 아니다.
  사라진 이름은 없다. 자격증명처럼 보이는 이름 46개와 바이너리에 내장된 환경 변수 표는 두 버전이 같다.
- **대조 실험.** 새 이름 셋, 위 표가 분류하지 않은 자격증명 모양 이름 30개(`GROK_OAUTH2_*`·`GROK_OIDC_*` 포함), 이미
  분류한 이름 6개를 가짜 값으로 세 세션 상태(만료 전이지만 서버가 거부하는 합성 세션·세션 없음·갱신이 실패하는 만료
  세션)에서 대조군과
  비교했다. 방법은 둘이다 — grok의 디버그 로그, 그리고 `GROK_XAI_API_BASE_URL`·`GROK_CLI_CHAT_PROXY_BASE_URL`을
  127.0.0.1로 돌려 요청의 `Authorization`을 받아 적는 루프백 캡처. **API 키로 전송되는 env는 여전히
  `XAI_API_KEY`·`GROK_CODE_XAI_API_KEY` 둘뿐이고**, 구독 모드가 둘을 지운다는 것도 배포 번들로 끝단까지 확인했다.
  issuer와 client id를 함께 주면(OIDC·OAuth2) grok은 grok.com 세션을 버리고 기업 OIDC 로그인으로 가서 실패한다(닫힌
  쪽). `GROK_LOCAL_AUTH`는 세션 파일도 무시하게 만든다.
- **판별자 주의.** 세션이 있는 상태에서는 디버그 로그에 env 키의 판별자가 없다 — 그 상태에서 로그는 눈이 멀었다.
  모든 요청에 401로 답한 루프백에서는 1.0.41·1.0.44 모두, 세션의 `/v1/models`·`/v1/settings`가 401을 받은 **뒤에** env 키가
  `GET /v1/api-key`(키 확인 요청)로 나갔다. 서버가 거부하지 않은 세션에서도 그런지는 재지 않았으므로 위 1.0.13의 실세션
  결론("시도조차 되지 않는다")은 그대로 둔다. 갱신이 실패하는 만료 세션에서는 env 키가 `/v1/models`·`/v1/api-key`로 나갔고
  (추론 요청에 실리는 것은 보지 못했다), 세션이 없을 때는 드물게 추론까지 그 키로 갔다(실제 네트워크에서 `XAI_API_KEY`를 보낸
  1.0.44 실행 중 win32 7회에 1회, Linux 백수십 회에 14회 — 14회는 다섯 배치에 몰렸고 나머지는 모델 목록 확인에서 멈췄다; 1.0.41은
  두 번 모두 멈췄지만 실행이 적어 버전 차이로 읽지 않는다. 같은 조건에서 `GROK_CODE_XAI_API_KEY`를 보낸 실행(1.0.44 8회, 1.0.41 2회)은 모두 모델
  목록 확인에서 멈췄다 — 이 역시 실행이 적어 두 키의 차이로 읽지 않는다) — 원칙 #1이 막는 폴백 경로가 있다는 뜻이다.
- `GROK_DEPLOYMENT_KEY`는 프록시의 비추론 엔드포인트(`/v1/deployment/config`, `/v1/bundle/archive`,
  `/v1/feedback/config`)에만 Bearer로 실렸다.
- `GROK_INSTRUMENTATION`(값과 무관)과 `GROK_LOG_SAMPLING=true`는 디버그 로그에서 키 요청 줄을 지운다 — 키는 그대로
  나가므로 이 판별자를 쓸 때는 둘을 비워야 한다(Linux 1.0.44, 세션 없음 — 재도출 한 번으로만 봤다).
- `--debug-file`이 무엇을 평문으로 남기는지는 아래 "1.0.44 재측정"의 마지막 항목.

### 플러그인의 감지 — grok이 같은 파일을 어떻게 읽는지와 대조 (2026-09-24, 1.0.41)

`billingCaveat`(v0.2.33)는 `$GROK_HOME/config.toml`을 grok과 **같은 해석으로** 읽어야 맞다. 합성 `GROK_HOME`(가짜 세션·
가짜 키, 쿼터 0)에 네 형태를 넣고 grok 자신에게 물었다. 판별자는 디버그 로그의 **`model_byok`** 이다 —
`auth_type=ApiKey`는 세 모델 모두에 찍혀 판별자가 아니다(위 대조군 주의 그대로).

| `config.toml` | grok 1.0.41 | 플러그인 |
|---|---|---|
| `[model."grok-4.7"]` + `api_key` | `model_byok="byok"` | 보고 |
| `[model.grok-4.6]` + `api_key` (따옴표 없음) | `grok inspect`: `configWarnings` `key=grok-4 field=6 unknown-field` — 무시 | 보고 안 함 |
| `env_key = ["미설정", "설정됨"]` | `byok`, 둘째 변수의 값을 읽음 | 보고(`envVar`=둘째) |
| `env_key = "XAI_API_KEY"` (구독 모드가 지움) | `model_byok="not_byok"` | 보고 안 함 |

- ⚠️ **`--debug-file` 로그는 자격증명을 평문으로 남긴다.** 이 날(1.0.41, 위 합성 세션 설정)에는 쓰인 모델의 키 값이 남았다
  (인라인 키 1회, env 값 1회, 안 쓰인 모델은 0) — 2026-09-30 재측정의 만료 전 합성 세션과는 다른 결과다. 무엇이 남는지는 아래
  1.0.44 재측정의 마지막 항목이 원천이다. 플러그인은 이
  플래그를 쓰지 않는다. 재측정은 **가짜 키로만** 하고 로그는 스크래치에 둔다.
- **`model`이 배열 표(`[[model]]`)이면 grok은 모델 재정의를 전부 무시한다** — `inspect`: `modelSection not-a-table`
  `` `model` must be a table of [model.<id>] entries, got array; all model overrides ignored ``. 그 뒤의 `[model."grok-4.7"]`
  (TOML상 배열 마지막 원소의 하위 표)에 적은 키도 쓰이지 않았다(`model_byok` 없음, 1.0.41). 플러그인도 보고하지 않는다.
- **깨진 `config.toml`이면 grok은 실행하지 않는다** — "Failed to load config: TOML parse error at line N", exit 1,
  모델 호출 없음(1.0.41). 그래서 판독기가 무효 TOML을 너그럽게 읽어도 청구될 실행이 없다. `grok inspect`는 같은
  파일에 exit 0을 낸다 — 설정이 유효하다는 증거로 쓰지 말 것.

**1.0.44 재측정 (2026-09-30, 합성 세션·가짜 키, 판별자 둘 — `model_byok`와 루프백으로 받은 요청 헤더; 1.0.41 A/B 동일, 따로
적은 것 빼고):**
- 위 표의 네 줄은 그대로다. 단 넷째 줄의 `model_byok="not_byok"`는 키가 있는 다른 모델이 같은 파일에 있고 세션이 없을 때만
  찍혔다(따로 둔 파일에 합성 세션이면 `model_byok` 줄 자체가 없다). 합성 세션의 대체 카탈로그에는 grok-4.7이 없어서 첫째 줄의
  grok-4.7은 사용자 정의 모델로 쟀다. **따옴표 없는 `[model.grok-4.6]`** — 1.0.44 문서가 예시로 쓰는 형태 — 도 여전히
  무시된다(`configWarnings` `key=grok-4 field=6`, 키가 요청에 실리지 않는다). 문서를 베낀 사용자의 키는 요청에 실리지 않으니
  플러그인의 침묵이 맞다.
- 새로 잰 모양: dotted key 세 가지·인라인 표 두 가지 → byok, 플러그인이 보고한다. 점 없는 `[model.<id>]`도 byok이고 보고한다
  (1.0.44에서만 쟀다). 프로젝트 `.grok/config.toml`의 모델 키는 신뢰한 폴더에서도 쓰이지 않았다(같은 파일의 `[permission]`은
  읽었다) — 설계 문서의 제외가 이제 실측이다. 깨진 TOML은 요청 없이 1초 안에(0.25~0.75초) 끝난다. 판독기가 너그럽게 받는
  무효 TOML은 과잉 보고다(요청이 없다).
- **놓쳤던 것 하나(A51):** `[model_providers.<id>]`의 `api_key`·`env_key`를 `model_provider = "<id>"`로 물려받은 모델은 그 키로
  요청이 나가는데(`model_byok="byok"`, 요청 헤더에 키; 청구는 관측하지 않았다) v0.2.39까지의 플러그인은 알리지 않았다. 발견은 요청
  헤더와 배포 번들 위임으로 했고, 두 번째 방법(grok의 디버그 로그 `model_byok`와 배포 번들 `grok_build_status`의 대조)으로 `api_key`
  모양을 다시 확인했다. 무엇이 물려받아지는지는 아래 "`[model_providers]` 상속"이 원천이다.
- 헤드리스 실행마다 따로 나가는 제목 생성 요청은 합성 세션의 대체 카탈로그에서 grok-4.6으로 나갔고, grok-4.6에 키가 있으면 주
  턴의 모델과 무관하게 그 키를 실었다. **실세션에서도 그렇다 (2026-11-29, 1.0.92, Linux 컨테이너 — `docs/10` B10을 닫은 측정).**
  - 방법: 오너의 컨테이너 전용 로그인(§13의 방법), xAI의 두 API 주소 앞에 요청을 적는 중계. 중계는 경로·모델·상태와 "심은 가짜 키를
    실었나"만 적었다.
  - 그 계정의 카탈로그는 grok-4.7(기본)·grok-4.7-build-fast·grok-4.6·grok-4.5였다.
  - 위임마다 주 턴(grok-4.7, 도구 28개)과 별도로 grok-4.6 요청이 하나 나갔다(도구 1개, `max_output_tokens` 1024).
  - grok-4.6에만 가짜 키를 두자 그 요청이 grok-4.7 위임에서 그 키를 싣고 401을 받았다. 주 턴은 세션으로 200, 위임은 완료였다.
  - 그래서 `billingCaveat`는 "다른 모델로 도는 위임의 부속 요청에도 실릴 수 있다"를 말한다(A86, v0.2.59). 모델 이름은 메시지에
    넣지 않는다 — 어느 부속 요청이 어느 모델로 가는지는 grok이 바꿀 수 있다.

  세션이 있으면 `managed_config.toml`·`requirements.toml`의
  모델 키, `[models]`·`[model.<id>]`의 `extra_headers`, `env_http_headers`, `GROK_CONFIG` 오버레이의 `models.extra_headers`에 둔
  `Authorization`도 이 제목 요청에만 실렸다. 세션이 없으면 `managed_config.toml`의 키는 주 턴에도 실렸다(1.0.44에서만 쟀다). 플러그인은 설계상 이
  경로들을 보지 않는다 — 그 제외는 이 사실 위에서도 유지하기로 정했다(2026-11-05, 근거와 다시 볼 조건은 `docs/09` §4 F).
- `--debug-file`(1.0.41·1.0.44, 합성·가짜 자격증명으로 봤다): 남은 자격증명은 새 세션 요청을 적는 줄(`NewSessionRequest`)에
  평문으로 있었고, 무엇이 남는지는 상태에 따라 달랐다.
  - 만료 전 세션: 세션 JWT 한 번(요청에 모델 키가 실려도 그 키는 없었다; 서버가 모든 요청을 거부해 grok이 세션을 버린 경우에도 JWT).
    같은 줄에 `[models]`·`[model.<id>]`의 `extra_headers`나 `GROK_CONFIG` 오버레이의 `models.extra_headers`에 둔 `Authorization`
    값도 함께 남았다(만료된 세션에서는 재지 않았다).
  - 만료돼 갱신이 실패한 세션: 주 턴 모델에 자체 키가 있으면 그 키, 없으면 만료된 세션 JWT(주 턴은 자격증명 없이 나갔다 — 다른
    모델의 키로 세션까지 간 실행에서 두 버전 각 1회).
  - 세션 없음: 주 턴 요청에 실린 키 — 주 턴 모델의 자체 키(`config.toml`, 그리고 1.0.44에서만 잰 `managed_config.toml`), 그 모델이
    `[model_providers.<id>]`에서 물려받은 키(1.0.44), 추론까지 간 env의 `XAI_API_KEY`(1.0.44). 주 턴에 실린 키가 없으면 아무것도
    남지 않았다(`api_key: None`, 두 버전 각 2회).
  - 모델 목록 확인에만 쓰인 env 키와 제목 요청에만 실린 모델 키는 남지 않았다. 2026-09-24 기록(1.0.41, 합성 세션)은 쓰인 모델의
    키를 봤다 — 만료 전 세션의 결과와 다르고, 그 차이는 가르지 않았다(위 "플러그인의 감지").
- **1.0.70은 가렸다 (2026-11-04, win32, 배포 번들 v0.2.51의 `grok_cli`로 `--debug-file <로그> -p …`, 쿼터 0).** 버릴 홈의 만료 전 합성
  세션, grok의 API 주소 둘을 모든 요청에 404로 답하는 루프백으로 돌렸다. 세 상태 모두 로그(약 58–63 KB)에 자격증명이 평문으로 없었다 —
  만료 전 세션(세션 JWT 0번), 기본 모델로 둔 `[model."<id>"]`의 가짜 `api_key`와 그 모델의 `extra_headers` `Authorization`(둘 다 0번),
  api 모드의 가짜 `XAI_API_KEY`(세션 없음, 0번). 루프백이 `Authorization` 헤더로 받은 것은 세션 JWT(제목 요청 둘), 그 모델의
  `extra_headers` 값(주 턴), api 모드의 env 키다 — 쓰인 자격증명이 로그에 평문으로 남지 않았다. 모델 자체 `api_key`는 요청에 실리지
  않았으므로(헤더가 대신했다) 그 키의 증거는 로그의 0번과 `SamplerConfig`의 `api_key: Some("[REDACTED]")`뿐이다. `NewSessionRequest`
  줄의 `SamplerConfig`는 세 상태 모두 그 모양이었고 `extra_headers`의 값은 모두 `"[REDACTED]"`였다. 만료돼 갱신이 실패하는 세션은
  재지 않았다(갱신 요청이 실제 인증 서버로 간다). 래퍼는 프롬프트나 서브커맨드와 함께 온 이 플래그를 거부하지 않는다(그것만 있는
  실행은 v0.2.52의 프롬프트 없는 실행 거부에 걸린다, §16) — 판단과 안내(`commands/cli.md`)는 `docs/09` §4 F.
  - 같은 실행의 곁 관찰(각 1회): `base_url`과 자체 `api_key`, `extra_headers` `Authorization`을 함께 둔 모델은 주 턴에 그 헤더 값을
    실었다(`api_key`는 실리지 않았다). 자격증명이 `extra_headers` `Authorization`뿐인 모델(`api_key`·`base_url` 없음)은 주 턴에
    세션 JWT를 실었고, `grok_build_status`는 그 홈에 `billingCaveat`를 내지 않았다.
  - **헤더와 `base_url`을 가른 측정 (2026-11-05, 1.0.70, win32, 쿼터 0).** 배포 번들 v0.2.54의 `grok_cli -p`로, 버릴 홈의 만료 전
    합성 세션, grok의 API 주소 둘과 모델의 `base_url`을 저마다 모든 요청에 404로 답하는 루프백 둘(http)에 두고, 모양마다 두 번
    돌려 두 번 같았다. 헤더는 모델 표의 `extra_headers`만 썼다(`[models]` 쪽은 재지 않았다). 제목 요청 둘(grok-4.6)은 넷 모두
    grok API로 세션 JWT를 실었다. 이 넷에서 헤더가 주 턴에 실린 것은 모델에 자체 `api_key`도 있을 때뿐이다. ⚠️ 모델 표에 직접
    `base_url`을 두고 자체 `api_key`·`env_key`도 `model_provider`도 두지 않으면 grok은 사용자의 세션 JWT를 그 주소로 보냈다(아래
    둘째·셋째 모양) — 아래 "`[model_providers]` 상속"의 fail-closed(1.0.44·1.0.46, `model_provider`로 이었으나 config.toml 키가 없는
    모델: env로 바꾼 엔드포인트에서는 주 턴과 제목 요청에 `Authorization`이 없었고, 제공자의 `base_url`에서는 fail-closed 표식만
    봤다)와는 설정 모양도 버전도 다르다. 판단은 `docs/09` §4 J. 주 턴(grok-4.7, `/v1/chat/completions`)은 모양마다 이랬다:
    - `base_url`·자체 `api_key`·`extra_headers` `Authorization`: `base_url`로 헤더 값. `billingCaveat`는 그 모델을 `api_key`로 알렸다.
    - `api_key` 없이 `base_url`과 헤더: `base_url`로 **세션 JWT**(헤더 값이 아니다). caveat 없음.
    - `base_url`만: `base_url`로 세션 JWT. caveat 없음.
    - 헤더만(`base_url` 없음): grok API로 세션 JWT. caveat 없음.

### `[model_providers]` 상속 — 모델이 무엇을 물려받나 (2026-10-09, win32, 1.0.44·1.0.46)

방법: 만료 전 합성 세션, 역할마다 다른 가짜 키, `GROK_XAI_API_BASE_URL`·`GROK_CLI_CHAT_PROXY_BASE_URL`을 127.0.0.1로 돌린 루프백 —
주 턴 추론 요청에만 401, 나머지는 404라 grok이 합성 세션을 버리지 않고, 키 없는 모델은 주 턴에 세션을 싣는다. 판별자는 첫 주 턴
요청과 제목 요청의 `Authorization`이고, 두 번째 시야로 디버그 로그의 `config model override applied` 줄(`has_api_key`·`env_key`·
`auth_provider`·`model_provider`)과 `grok inspect --json`의 `configWarnings`를 봤다. 89가지 모양(대조군 둘 포함)을 버전마다 한 번씩
돌렸고 두 버전의 주 턴·제목 자격증명이 모두 같았다. 셋(`-m grok-4.7`, 사용자 정의 모델, `-m` 없음)을 빼고 `-m grok-4.6`이다.
같은 날 루프백 없이(실제 xAI 엔드포인트 — 가짜 자격증명이라 거부되고 쿼터 0) 40가지를 1.0.44·1.0.46에서 다시 돌려, 디버그 로그가 그
모델의 자격증명을 무엇으로 풀었는지 봤다(`resolved credentials … auth_type`, `model_byok`, override 줄의 `auth_provider`). 루프백에서
주 턴에 `Authorization`이 없던 30가지 전부와 대조군·`base_url` 모양이고, 두 버전이 모두 같았다. 키가 실리던 대조군은 `auth_type=ApiKey`와
`model_byok="byok"`였다 — 합성 세션에서 `auth_type` 하나는 판별자가 아니므로(위 "플러그인의 감지") 이 대조가 아래 판독의 근거다. 이쪽은
요청 헤더로 재지 않았다.

| 모델 표 `[model."<id>"]`에 `model_provider = "<p>"`가 있을 때 | 주 턴의 자격증명 |
|---|---|
| 모델 자체 `api_key`(공백뿐이 아닌 문자열) | 그 키 — 제공자 것은 쓰지 않는다 |
| 모델 자체 `env_key`가 빈 문자열이 아닌 이름을 하나라도 가진다(문자열, 또는 문자열만 든 배열) | 모델의 변수만 본다 — 값이 공백뿐이 아닌 첫 변수. 없으면 **config.toml 키 없음**(제공자 키로 넘어가지 않는다) |
| 위 둘 다 아님 — `api_key`가 없거나 `""`·공백뿐·문자열 아님, `env_key`가 없거나 `""`·`[]`·`[""]`·문자열도 배열도 아님·문자열 아닌 원소가 섞인 배열(inspect `invalid-value`, 필드 무시) | 제공자의 `api_key`(공백뿐이 아닌 것), 없으면 제공자 `env_key`에서 값이 공백뿐이 아닌 첫 변수. 둘 다 없으면 **config.toml 키 없음** |

- **config.toml 키 없음**일 때 무엇이 나가는지는 엔드포인트가 정한다. grok의 기본 엔드포인트에서는 디버그 로그가 그 모델의
  자격증명을 세션으로 풀었다(`resolved credentials … auth_type=SessionToken`, `model_byok` 없음 — 그런 30가지 모두, 두 버전).
  엔드포인트가 사용자 지정이면 override 줄에 `auth_provider="model_provider:<p> (fail-closed)"`가 붙는다: 위 루프백(env로 바꾼
  엔드포인트)에서는 주 턴과 제목 요청에 `Authorization`이 없었고, 제공자의 `base_url`(풀리지 않는 호스트라 요청 헤더는 재지 않았다)에서도
  같은 표식이 붙었다. inspect 경고의 "otherwise fails closed on a custom endpoint"가 이것이다. 어느 쪽에서도 config.toml 키를 썼다는
  표시는 없었다(기본 엔드포인트는 디버그 로그, 루프백은 요청 헤더로 봤다).
- **제공자 id**는 문자열 그대로 맞춘다 — 대소문자를 가리고(`"A51P"`는 `[model_providers.a51p]`가 아니다) 앞뒤 공백을 깎지 않는다.
  `[model_providers.""]`가 있으면 `model_provider = ""`도 물려받는다. 따옴표 없는 `[model_providers.a.b]`는 제공자 `a`의 모르는 필드
  `b`다(inspect `unknown-field`) — `"a.b"`는 정의되지 않은 제공자, `"a"`는 키 없는 제공자다. 정의되지 않은 제공자를 가리키면 inspect가
  `references [model_providers.<p>], which is not defined; provider defaults are not applied — the model uses its own credential if
  set, otherwise fails closed on a custom endpoint`를 내고, 모델 자체 자격증명이 있으면 그것, 없으면 config.toml 키 없음이었다.
- **버려지는 제공자.** 제공자 표의 필드 하나라도 해석에 실패하면(`api_key = 1`, `env_key = ["X", 1]`, `max_request_bytes = "big"`)
  그 제공자 전체를 버린다(inspect "provider skipped, inheriting models resolve with defaults") — 물려받던 모델은 config.toml 키 없음이었고,
  모델 자체 키가 있으면 그것을 썼다. 모르는 필드는 무시되고 제공자는 쓰였다. `[[model_providers]]`가 있으면 제공자를 전부 버린다
  ("all model providers ignored").
- **물려받기는 `model_provider`를 적은 모델에만 있다.** 참조되지 않은 제공자, 참조 없는 `[model_providers.xai]`, `[models]`의
  `model_provider`(inspect: 모르는 키)는 세션이었다. 문자열이 아닌 `model_provider`(`1`, `["a51p"]`)는 필드가 무시돼 세션이었다. 한
  제공자를 여러 모델이 물려받고(`-m grok-4.7`로 잼), 카탈로그에 없는 사용자 정의 모델도 물려받는다.
- **읽지 않는 것이 맞는 모양(같은 날, 머지 전 반례 검토의 가설을 루프백으로 잼, 두 버전 같음).** 루트의 `model_provider`(Codex식
  기본 제공자)는 inspect가 모르는 키라 하고 세션이었다. 표 없이 가리킨 `openai`·`anthropic`·`openrouter`·`xai`는 정의되지 않은
  제공자였고, 같은 이름의 env 변수(`OPENAI_API_KEY` 등)를 두어도 키를 싣지 않았다. `apiKey`·`api-key`·`envKey`·`modelProvider`와
  `[modelProviders]`는 모르는 필드·키로 무시됐다.
- **표기.** 루트 dotted key, 루트 inline 표, `[model_providers]` 아래 inline 표, literal 문자열, 따옴표 친 점·공백 id, 모델 표 뒤에 온
  제공자 표 모두 물려받았다.
- **공백.** 변수 값이 공백뿐이면 grok은 설정되지 않은 것으로 본다 — 모델 자체 `env_key`에서도 그렇다(배열이면 다음 변수로 가고,
  제공자가 없는 모델의 변수가 그것뿐이면 세션이었다). 공백뿐인 모델 `api_key`도 없는 것이다(제공자가 없으면 세션). 변수 **이름**은
  깎지 않는다 — `env_key = "   "`인 모델은 자기 자격증명이 있는 것으로 쳐져 물려받지 않았다. 공백은 ASCII 스페이스로만 쟀다.
- win32에서 제공자 `env_key`의 변수 이름도 대소문자를 가리지 않는다. 구독 모드가 지우는 `XAI_API_KEY`를 가리키는 제공자는
  config.toml 키 없음이었다(지우지 않으면 그 값이 실렸다).
- 제목 요청은 제목 모델(합성 세션의 대체 카탈로그에서 grok-4.6)이 물려받는 모델이면 같은 키를 실었다. `-m` 없이 돌리면 주 턴은
  grok-4.5로 세션, 제목은 grok-4.6으로 제공자 키였다 — 위 "1.0.44 재측정"의 제목 요청 항목과 같은 벽이다.
- **플러그인(v0.2.40, A51):** `config-keys.ts`가 이 표대로 판정한다 — 제공자 표(`model_providers/<id>/api_key|env_key`)와
  링크(`model/<id>/model_provider`, 문자열만)를 읽고, 모델 자체 자격증명이 없을 때만 물려받는다. 모델 자체 `env_key`의 공백뿐인 값과
  문자열 아닌 원소가 섞인 배열도 이 실측대로 읽는다. v0.2.39는 공백뿐인 값을 설정된 것으로 보고 섞인 배열을 그 문자열들로 읽어,
  grok이 세션을 썼거나 `Authorization` 헤더가 없던 모양에 오경보를 냈고(셋), 앞 변수가 공백뿐이고 뒤 변수가 설정된 배열에서는 앞 변수를,
  섞인 배열이 제공자 키를 물려받는 모양에서는 모델 변수를 댔다(둘). 판독기는 제공자 표의 다른 필드를 검증하지 않으므로, grok이 버리는
  제공자 표도 키가 적혀 있으면 보고한다 — 키가 실리지 않는 쪽의 과잉 보고다. win32의 변수 이름은 Windows처럼 글자마다 접어 비교한다
  — 문자열 전체를 소문자로 바꾸던 v0.2.39는 그리스어 대문자 시그마로 끝나는 이름을 놓쳤다(머지 전 반례 검토가 ntdll의
  `RtlUpcaseUnicodeChar` 표와 대조해 찾았다; grok이 OS 조회를 쓴다는 것은 ASCII 이름으로만 쟀다). 글자마다 접으면 Windows가 같다고
  보는 쌍은 모두 같게 본다(반대 방향 — 켈빈 기호와 K 같은 드문 글자, BMP 한 글자 기준 212쌍 — 은 여기서만 같다). 그리고 접기 묶음
  안의 철자 가운데 **어느 하나라도** 값이 있으면 설정된 것으로 본다 — 어느 철자가 grok에 닿는지는 Node의 spawn(대소문자 묶음마다
  하나만 남긴다)과 Windows의 비교가 정하므로, 정확한 철자를, 없으면 묶음의 첫 철자를 보던 v0.2.39는 그 철자가 비어 있을 때 옆의
  설정된 철자를 놓쳤다(머지 전 재검토가 자식 프로세스의 OS 조회와 대조해 찾았다). 설치된 서버의 env에서 한 묶음의 철자들이 서로
  다른 값을 갖는 것은 켈빈 기호 같은 드문 글자 쌍뿐이다 — win32의 `process.env`는 부모가 ASCII 대소문자만 다른 두 이름을 넘기면
  키는 둘 다 나열하지만 값은 OS 조회라 둘 다 같은 값을 읽고, 대입하면 있던 키의 값이 바뀐다(2026-10-09 실측). 이 차이들은 과잉
  보고만 만들지만 이름에 그치지 않는다 — 공백인 `XK` 옆에 켈빈 기호 철자가 설정돼 있으면 grok이 `XK`만 찾아 config.toml 키 없이
  보내는 모델(그때 무엇이 나가는지는 위 "config.toml 키 없음"·"공백" 항목)을 보고하고, 다음 이름까지 설정돼 있으면
  grok이 쓰는 그 이름 대신 `XK`를 댄다(v0.2.40 머지 뒤 검토가 찾아 자식 프로세스의 OS 조회로 재현했다).

## 11. resume × sandbox — 세션의 프로필은 고정이다 (2026-09-03, 1.0.13)

`grok_build_delegate`/`verify`는 `resume`과 `sandbox`를 각각 옵셔널 입력으로 받고 같은 argv에
싣는다. 그 조합이 grok에서 어떻게 끝나는지 실측했다 — 스크래치 git repo, 헤드리스 `-p`.

```
grok --sandbox workspace -p "Say ok." --output-format json
  → end_turn, sessionId 01a064fd-…            (세션 생성, 프로필 workspace로 고정)

grok --resume <id> --sandbox read-only -p "…"  → exit 1, stdout 0바이트, stderr:
  error: cannot resume this session under sandbox profile 'read-only' — it was created
  with 'workspace'. Omit --sandbox to resume with 'workspace', or start a new session
  to use 'read-only'.

grok --resume <id> --sandbox workspace -p "…"  → end_turn  (같은 프로필은 허용)
grok --resume <id> -p "…"                      → end_turn  (생략 시 저장된 프로필로 재개)
```

즉 **프로필은 세션 수명 동안 고정**이며 다른 값으로 재개하면 거부된다(설치본 user-guide
`18-sandbox.md` "Resuming Sessions"와 일치).

**래퍼에서의 귀결 (코드 변경 불필요):** exit 1 + 빈 stdout이므로 `parseGrokResult`가 던지고,
stderr에 device-flow 마커가 없어 auth로 오분류되지 않는다 → `grok_error`,
message *"Grok Build가 결과를 반환하지 않았습니다 (출력에 결과 envelope이 없음). 실제 사유는 rawStderrTail을
확인하세요."*(v0.2.31부터 — 그 전에는 "Grok Build 출력을 해석할 수 없습니다."), 그리고 **`rawStderrTail`에 grok의
안내 문구가 그대로 실린다**(191바이트 = 189자로 500자 컷 안). 즉 호출자는 무엇을 고쳐야 하는지 받는다 — 별도 가드를
넣지 않은 이유다. ⚠️ 그 전제는 호출자가 `sandbox`를 넘긴 경우에만 맞는다 — 아래 `GROK_SANDBOX`. v0.2.51부터는 이 거부에 전용
메시지가 있다(A54 — 아래 1.0.70).

**1.0.44 (2026-09-30, win32 실세션):** 같은 프로필로 재개하면 `end_turn`, 다른 프로필이면 같은 거부 문장(exit 1,
stdout 0바이트, 모델 호출 전). 새로 잰 것:
- `--sandbox` 없이 만든 세션은 `sandbox_profile: "off"`로 저장되고 `off`도 고정이다 — `--sandbox workspace`로 재개하면
  같은 모양으로 거부된다(`--sandbox off`는 통과). 세션 사본으로 잰 1.0.41도 같았다.
- 플래그 없이 **`GROK_SANDBOX`만으로도** 같은 검사를 받는다(`workspace` 세션에 `GROK_SANDBOX=read-only` → 거부). 이때
  grok의 *"Omit --sandbox"* 안내는 맞지 않는다 — 호출자는 이미 생략했고, v0.2.50까지의 래퍼 응답 어디에도 `GROK_SANDBOX`가 없었다(A54).
  세션 폴더와 다른 cwd에서 이렇게 거부되면 v0.2.50까지의 래퍼는 시작도 안 한 실행에 "그 폴더에서 작업했다"를 붙였다(A55). 둘 다 v0.2.51에서 고쳤다.

**1.0.70 (2026-11-03, win32와 Linux 컨테이너, 합성 세션 + 모두 404로 답하는 API 루프백 — 쿼터 0):** 같은 검사가 그대로이고 문장의
구두점만 바뀌었다 — `… under sandbox profile 'read-only': it was created with 'workspace'. …`(1.0.44의 `—`가 `:`). 세션의 프로필은
`<세션 폴더>/summary.json`의 `sandbox_profile`에 있다(`--sandbox` 없이 만든 세션은 `off`). 새로 잰 것:
- 플래그가 env를 이긴다: `read-only` 세션에 `GROK_SANDBOX=workspace`만이면 거부, `--sandbox read-only`를 더하면 시작했다. `--sandbox off`를
  더하면 거부됐다 — resume은 `off`로 바꾸는 것도 거부한다(플래그만 `off`여도 같다). `GROK_SANDBOX` 없이는 시작했다.
- `$GROK_HOME/config.toml`의 `[sandbox] profile`은 resume에 적용되지 않았다 — `read-only`·`off` 세션에 `workspace`를 적어도 시작했다
  (win32·Linux). 새 실행에는 적용된다(win32에서 그 실행의 세션이 `workspace`로 저장됐다; Linux의 거부는 §13).
- Linux: bwrap이 도는 곳(`--privileged`)에서 만든 `workspace` 세션을 bwrap을 못 쓰는 곳(namespace 거부·미설치)에서 이어가면, 요청도 env도
  프로필을 주지 않아도 저장된 프로필이 적용돼 §13의 거부로 끝났다. 거기에 `--sandbox off`나 `GROK_SANDBOX=off`를 주면 프로필 변경으로
  거부됐다 — 그 세션은 그곳에서 이어갈 수 없다. 다른 폴더에서 이어가도 같았고, stderr는 재배치 줄 없이 그 거부 문장으로 시작했다(네 경우 모두).
- win32에서는 모르는 프로필 이름(`zzz-not-a-profile`, 플래그나 env)이 거부되지 않았다 — 그 실행은 모델 요청까지 갔다(Linux는 해석 오류로
  죽는다, §13).
- 프로필 변경 거부는 모델 요청 전이고 stdout이 비어 있다(원시 grok, exit 1, 0바이트). 시작한 resume은 stderr 첫 줄에 `Session <id> found locally
  (originally in <폴더>)`를 찍고(다른 폴더의 세션일 때), 거부는 그 줄 없이 거부 문장이 먼저다. Claude Code 플러그인이 설치된 홈(탐침
  플러그인과 이 레포를 등록한 버릴 `CLAUDE_CONFIG_DIR` — grok은 시작한 실행에서 그 MCP 서버를 띄웠다, §14)에서도 거부의 stderr는 거부 문장
  한 줄이었다(win32·Linux). Linux에서 다른 프로필을 준 resume은 샌드박스 적용보다 이 검사가 먼저였다 — bwrap 없는 곳에서 `off` 세션에
  `--sandbox workspace`를 주면 §13의 거부가 아니라 이 거부다. 모르는 이름(`zzz-not-a-profile`)을 줘도 §13의 해석 오류보다 이 거부가 먼저였다
  (`off`·`workspace` 세션) — resume에서 해석 오류는 세션 자신의 프로필 이름이 풀리지 않을 때만 날 수 있다. `--continue`도 `config.toml`의
  다른 프로필을 따르지 않고 세션의 프로필로 시작했다. 다른 폴더에서 이어간 거부, 그리고 깨진
  `config.toml`·"Not signed in"으로 끝난 이어가기는 세션 폴더의 파일을 바이트까지 그대로 두었고, 시작한 이어가기는 `chat_history.jsonl`을
  늘렸다(두 번째 방법). "Not signed in"은 stdout에도 오류 봉투를 찍는다(220바이트).

래퍼(v0.2.51): 이 거부에 세션 프로필·받은 값·출처(요청의 `sandbox`, 없으면 `GROK_SANDBOX`)와 이어가는 플래그(`sandbox: "<세션 프로필>"` —
그 프로필을 적용할 수 있는 곳에서만 이어진다; `off`는 세션이 `off`일 때만)를 말하고, stderr가 시작 전 거부로 **시작하는** 이어가기에는 `resumedCwd`·"그 디렉터리에서 작업했습니다"를 싣지
않는다 — 실행 전에 세션 폴더를 찾은 resume이 시간 초과하면 싣되 "작업했을 수 있습니다"로 말한다(1 ms 캡은 세션 파일을 건드리기 전이었다;
시간 초과한 continue는 세션 id가 없어 싣지 않는다; A54·A55 — `docs/releases/v0.2.51.md`).

## 12. resume × cwd — `--resume`이 `--cwd`를 덮어쓴다 (2026-09-05, 1.0.13)

세션은 **자기가 태어난 디렉터리에 묶인다.** 버릴 git repo 두 개로 실측:

```
delegate {prompt:"Create b.txt …", cwd:<dirB>}                  → completed, b.txt in dirB, sessionId S
delegate {prompt:"Create a.txt …", cwd:<dirA>, resume:S}        → completed
  실제 결과: a.txt는 **dirB**에 생성됨. dirA는 비어 있음.
  0.2.19 응답: filesChanged: []  ← 요청한 cwd만 봤으므로 아무 신호도 없었다
```

즉 `--cwd dirA`는 무시된다. grok이 세션을 어디에 두는지는 파일시스템에 드러난다 —
`<grokHome>/sessions/<url-encoded cwd>/<sessionId>/` (win32 실측: 디렉터리 이름은
`C%3A%5CUsers%5C…`, 즉 `encodeURIComponent`된 **백슬래시** 경로. 요청은 슬래시로 나가므로
비교 전에 정규화해야 한다). **인코딩한 이름이 255바이트를 넘으면** 그 이름을 쓰지 않는다 — 폴더는 `<slug>-<16자리 hex>`
(예: `aaaa-4d506a2863e2f73d`, slug는 마지막 경로 조각의 ASCII 부분으로 보인다)이고, 그 안의 `.cwd` 파일에 cwd가 UTF-8로
든다(1.0.52, win32, 2026-10-14, 쿼터 0 — 인코딩 240·250·254·255바이트는 인코딩한 이름 그대로, 256·260·300·400바이트는
slug-해시와 `.cwd`). 래퍼는 폴더 이름을 `decodeURIComponent`로만 풀어, 그런 세션을 resume하면 slug-해시를 cwd로 말한다
(결함 A69 — `docs/10`).

**래퍼에서의 귀결 (v0.2.20, `docs/10` A3):** `resume`이 주어지면 spawn **전에** 그 세션의
소유 디렉터리를 찾아, 다르면 그쪽 디렉터리의 porcelain 델타도 함께 잰다. 결과에는
`resumedCwd`와 한국어 경고가 붙는다. `--continue`는 사전에 세션을 특정할 수 없어 실행 후
`resumedCwd`와 경고만 붙고 파일 주장은 하지 않는다(그 디렉터리의 before 스냅샷이 없으므로
기존 dirty를 이 실행의 결과로 돌릴 수 없다).

⚠️ 이 조회는 **이 레포가 소유하지 않은 레이아웃**을 읽는다. 못 찾으면 아무 주장도 하지 않고
0.2.19 이전과 동일하게 조용히 지나간다 — 틀린 주장보다 무주장이 낫다.

**1.0.44 (2026-09-30, win32 실세션):** 그대로 재현됐다 — a.txt는 dirB에 생겼고, v0.2.37은 `resumedCwd`·경고를 맞게
붙였다. 두 번째 방법(재개한 세션에서 셸로 현재 폴더를 찍게 함)도 dirB를 가리켰다. 레이아웃도 같다. 새로 본 것:
- 재배치될 때 grok은 stderr에 `Session <id> found locally (originally in <folder>)`를 찍는다(1.0.41도 같다). 성공하면
  래퍼는 stderr를 보이지 않는다.
- 세션 루트에는 폴더별 디렉터리 옆에 `session_search.sqlite`(세션별 cwd와 내용의 색인)가 있고, 폴더별 디렉터리에는
  `prompt_history.jsonl`이 있다. 래퍼의 조회는 둘이 있어도 세션을 찾았다.
- 로컬에 없는 id로 `--resume`하면 grok은 `Session "<id>" not found locally, restoring conversation from remote...`를 찍고
  원격 복원을 한 번 시도한 뒤 끝난다(exit 1, 모델 요청 없음). 합성 토큰에서는 인증 오류였고 실토큰에서의 결과는 재지 않았다.
  v0.2.50까지의 래퍼가 시작도 못 한 실행의 id를 이어가라고 권하면 이 경로로 갔다(A53 — v0.2.51에서 고쳤다).

**1.0.70 (2026-11-03, win32, 합성 세션 + 모두 404로 답하는 API 루프백, 쿼터 0):** 재배치와 `Session <id> found locally (originally in
<폴더>)` 줄은 그대로다. 로컬에 없는 id의 `--resume`은 `… not found locally, restoring conversation from remote...` 다음 줄에
`Fetching session record — Loading restore metadata from the registry`를 찍고 레지스트리 요청(루프백의 404)에 실패해 끝났다(`Failed to restore session from remote: … session get failed: 404 Not Found`, 모델
요청 없음). 세션 폴더는 grok이 시작해야 생긴다 — 깨진 `config.toml`, 갱신이 실패한 만료 세션("Not signed in"), 시작 전 캡(`timeout_ms: 1`),
Linux의 샌드박스 거부(§13)는 미리 정한 `--session-id`의 폴더를 남기지 않았고(delegate·plan), 실행 도중 캡(답하지 않는 모델 요청, 20초)과
모르는 `--model`("Couldn't set model")은 폴더를 남겼다 — 뒤의 것은 이어가기도 됐다(모델 요청까지 갔다). 래퍼는 v0.2.51부터 그 폴더가
있을 때만 미리 정한 id를 돌려준다(A53).

## 13. sandbox는 Linux에서 **fail-closed**다 (2026-09-23, 1.0.41, Docker/Debian bookworm)

> **win32가 아닌 곳에서 잰 절이다(§14 일부도 그렇다).** 다른 절의 win32 관찰을 여기에,
> 여기 관찰을 다른 절에 옮기지 말 것 — 강제 주체가 아예 다르다(win32는 커널 강제가 없다, §6).

- **`--sandbox <PROFILE>`은 고정 enum이 아니다.** `--help`에 `[possible values:]`가 없고
  (`--permission-mode`에는 있다), 이름은 `~/.grok/sandbox.toml`·`.grok/sandbox.toml`에서
  해석된다. 모르는 이름은 `error: sandbox profile resolve failed: Custom sandbox profile 'X'
  not found`로 죽는다. `off`·`none`은 프로파일 해석 없이 통과한다.
- **deny 목록이 있는 프로파일은 bubblewrap을 요구하고, 없으면 실행을 거부한다.**
  `workspace`로 실측: `error: this sandbox could not enforce its deny list on Linux: bwrap exec
  failed: No such file or directory (os error 2). Install bubblewrap with 'apt install -y
  bubblewrap'. **Refusing to start with denied paths unprotected.**` — exit 1, stdout 0바이트.
  bwrap이 있어도 user namespace가 막히면 `bwrap: Creating new namespace failed: Operation not
  permitted`로 같은 자리에서 죽는다. 바이너리 문자열에 Landlock 폴백 경로가 있지만
  (`Falling back to Landlock sandbox`), deny 목록은 Landlock만으로 못 하므로 여기서는
  폴백하지 않는다.
- **이 검사는 요청보다 먼저다.** 같은 호출이 sandbox 없이는 401까지 갔고, `GROK_SANDBOX=workspace`
  에서는 모델에 닿지도 못했다. 즉 샌드박스 거부는 **과금되지 않는다** — 그래서 자격증명 없이
  잴 수 있었다(합성 `auth.json`으로 서버 게이트만 통과시킴). 자격증명을 아예 안 건드리는 것은 아니다: 거부
  경로에서도 grok은 auth.json을 읽고(로그 `AuthManager::new auth.json load result`) `GROK_HOME`에 `hooks/`·`logs/`
  따위를 만든다. auth.json을 쓰거나 요청을 보내지는 않는다(2026-09-30, 1.0.44).
- ⚠️ **env 별칭이 곧 함정이다.** `--sandbox`는 `[env: GROK_SANDBOX=]`를 갖는다. 호출자가
  아무것도 넘기지 않아도 오퍼레이터 셸의 `GROK_SANDBOX` 하나가 위임 결과를 바꾼다.
  4-arm 실측(통제=미설정 → auth_error, 처리=`workspace` → 시작 거부, 파라미터=동일,
  통제2=`off` → auth_error로 복귀)으로 **원인이 그 변수임이 확정**됐다. 래퍼 대응은 A33.
- **bwrap이 정상 동작할 때 응답은 샌드박스를 전혀 보고하지 않는다.** 4-arm을 `--privileged`로
  다시 돌리면 네 응답이 `sessionId`만 빼고 바이트 동일하다. 즉 **위임이 샌드박스 안에서 돌았는지
  아닌지를 호출자는 응답으로 알 수 없다.** 이것을 응답에 싣지 않는 이유는 `docs/10` B4 주석이
  원천이다 — "값이 전달됐다"와 "제약이 작동했다"는 다른 주장이기 때문이다.
- **인증된 턴에서 쓰기는 실제로 막힌다 (2026-09-24, 1.0.41, `--privileged`로 bwrap 동작).** 컨테이너
  전용 로그인(별도 Docker 볼륨의 `GROK_HOME`, 측정 뒤 로그아웃·볼륨 삭제)으로 같은 4단계 과제를 두
  arm으로 돌렸다:

  | 쓰기 | `sandbox: workspace` | `sandbox: off` (통제) |
  |---|---|---|
  | cwd 안 (grok 파일 도구) | 성공 | 성공 |
  | `/srv` (파일 도구) | **실패** `Permission denied (os error 13)` | 성공 |
  | `/srv` (셸 `echo >`) | **실패** `Permission denied` | 성공 |
  | `/tmp` (파일 도구) | 성공 — 프로파일이 허용 | 성공 |

  통제가 전부 성공했으니 막은 것은 권한이 아니라 샌드박스다. **파일 도구와 셸이 똑같이 막힌다.**
  `/tmp`는 `workspace`가 허용한다. 그리고 두 arm 모두 응답의 `filesChanged`는 `["inside.txt"]`뿐이었다 —
  cwd 밖의 쓰기는 샌드박스가 없어도 `filesChanged`에 나타나지 않는다(차집합이 cwd 기준이다).
- **1.0.44 (2026-09-30, Docker, 합성 세션 — 인증된 쓰기 표는 재지 않았다):** 네 arm이 그대로 재현되고, 거부 문구가
  같은 컨테이너의 1.0.41과 바이트 동일했다(401 봉투는 `Version:`만 다르다). 배포 번들은 거부마다 `GROK_SANDBOX`를
  말하는 A33 메시지를 냈다. 새로 잰 것:
  - namespace 거부 문구는 **uid에 따라 다르다**: root는 `bwrap: Creating new namespace failed: Operation not permitted`
    한 줄(62바이트), uid 1000은 Debian 문구 `bwrap: No permissions to create new namespace, likely because the kernel does
    not allow non-privileged user namespaces. …` 한 줄이다. 둘 다 `Refusing to start` 문장이 없고, 시작에 붙은
    `^\s*bwrap: ` 신호로만 A33이 된다.
  - `$GROK_HOME/config.toml`의 `[sandbox] profile = "workspace"`도 env·플래그 없이 같은 거부를 낸다(`--sandbox off`가
    이긴다). `<cwd>/.grok/config.toml`의 같은 키는 적용되지 않았다. 즉 호출자가 모르는 곳이 `GROK_SANDBOX` 하나가 아니다 —
    그런데 v0.2.50까지의 A33 메시지는 원인으로 `GROK_SANDBOX`만 말하고 `[sandbox] profile`은 말하지 않았다(A54; 메시지의 첫 해결책
    `sandbox: "off"`는 통한다). 거부된 실행의 응답·이력에는 래퍼가 미리 정한 세션 id가 남았는데 그 id로는 세션이 없다(A53). 둘 다 v0.2.51에서 고쳤다.
  - 모르는 프로필 이름은 해석 오류 뒤에 `the required bwrap plan could not be prepared … Refusing to start with denied
    paths unprotected.`로 죽는다(bwrap이 동작해도).
  - `strict` 프로필은 bwrap이 동작해도 401의 모양이 다르다 — `Auth: Oidc`에 *"… no need to run /login"* 트레일러가
    붙고 auth.json이 남는다(§7 D).
  - bwrap이 동작하면 grok은 `<GROK_HOME>/sessions/sandbox-events.jsonl`에 `ProfileApplied`(`enforced: true`, 허용
    경로 목록)를 남긴다. 응답은 여전히 아무것도 말하지 않는다 — B4 판정(응답에 "제약이 작동했다"를 싣지 않는다)은
    그대로다.
- **1.0.70 (2026-11-03, Docker — `node:22-bookworm`에 설치 스크립트로 넣은 1.0.70, bubblewrap 0.8.0 유무·root와 uid 1000·
  `--privileged` 유무, 합성 세션과 모두 404로 답하는 API 루프백 — 인증된 쓰기 표는 재지 않았다):** 거부 문구가 1.0.44와 같다(설치
  안내는 백틱이다 — 위 1.0.41 인용은 작은따옴표로 옮겨 적었지만, 그때의 응답을 그대로 담은 테스트 fixture(`delegate.test.ts`의 A33)는 백틱이다).
  namespace 거부도 root·uid 1000의 두 문장 그대로다. 출처별로 다시 쟀다:
  `--sandbox workspace`·`GROK_SANDBOX=workspace`·`$GROK_HOME/config.toml`의 `[sandbox] profile = "workspace"`가 모두 같은 거부를 냈고
  `<cwd>/.grok/config.toml`은 적용되지 않았다. `--sandbox off`가 env와 config를 이겼고 `GROK_SANDBOX=off`가 config를 이겼다
  (`read-only`도 deny 목록이 있어 bwrap 없이는 거부된다 — 어느 출처가 이겼는지 stderr는 말하지 않는다). 모르는 프로필은 요청·env·config
  어디서 와도 해석 오류 뒤 `Refusing to start`로 죽었다(bwrap이 돌아도). 거부된 새 실행은 미리 정한 `--session-id`의 세션 폴더를 남기지
  않았다(§12). resume의 저장된 프로필은 §11. 래퍼(v0.2.51)는 A33 메시지에 사유(모르는 프로필·bubblewrap 없음·namespace 거부)와
  출처(요청·`GROK_SANDBOX`·이어간 세션·config.toml 경로 — 값은 읽지 않는다)를 대고, `sandbox: "off"`는 새 실행에만 권한다(A54).

재현 환경(2026-09-23에 쓴 형태 — 어느 플래그가 필요한지는 아래 조건에 따라 다르다):

```
docker run --rm --network host --privileged \
  -v <scratch>:/probe:ro -v <repo>:/repo:ro <image> bash /probe/e2e.sh
```

- 2026-09-23에는 `--network host`가 **필수**였다. 이 머신의 브리지 네트워크는 UDP 53이 블랙홀이라 컨테이너
  DNS가 죽었다(호스트 리졸버가 `198.18.0.33`/`127.0.0.1`). 2026-09-30에는 기본 브리지에서 `api.x.ai`가 풀렸고
  컨테이너 안 `grok update`도 됐다 — 머신 상태에 따라 다르므로, DNS가 죽으면 `--network host`. BuildKit은
  `--network host`를 빌드 스텝에 적용하지 않으므로 **빌드 타임에 네트워크를 쓰지 말 것** — grok 설치는 런타임에
  하고 `docker commit`으로 굳힌다. `deb.debian.org`는 이 리졸버에서 해석되지 않는다
  (`mirror.kakao.com`은 된다).
- `--privileged`가 없으면 **root로 도는** bwrap이 새 namespace를 못 만든다(seccomp/apparmor unconfined로도 안 됨 —
  실측). 없는 상태가 곧 "bwrap 실패" 케이스라 그것대로 쓸모는 있다. 2026-09-30에 더 잰 것: 그 조건에서 root의
  `unshare -U`·`bwrap --unshare-user`는 성공하고 `unshare -m`은 실패했다 — grok은 root일 때 user namespace 없이 bwrap을
  부르는 것으로 보인다. uid 1000은 seccomp·apparmor unconfined만으로 동작했고, root는 거기에 `--cap-add SYS_ADMIN`을 더하면
  `--privileged` 없이 동작했다.

## 14. grok은 설치된 Claude Code 플러그인을 **자기 것으로 로드한다 — 이 플러그인까지** (2026-09-24)

> 이 플러그인이 띄우는 **모든 워커 안에 이 플러그인의 MCP 서버 사본이 뜬다.** 래퍼 대응은 A34
> (`GROK_BUILD_WORKER`, `docs/04` "워커 안에서는…"). 근거는 세 층이다: 세션 기록(win32, 1.0.13 —
> 이 머신은 2026-09-13에 1.0.30이 됐다 — 과 1.0.30에 걸침), 실측 1.0.30 win32, 실측 1.0.41 Linux.
> **plan 모드 동작은 허용 규칙에 따라 다르고 버전으로 단정할 수 없으므로(§6) 아래 수치는 버전을 붙여 읽을 것.**

- **무엇을 로드하나.** `grok inspect --json`의 `externalCompat.cells`에서 vendor `claude`의
  `skills·rules·agents·mcps·hooks·sessions`가 모두 `enabled: true (source: default)`다. 설치된 `grok`
  플러그인에서 MCP `grok-build`(도구 9), 스킬 29(커맨드 27 + 스킬 2), 에이전트 `grok:grok-worker`,
  `hooks/hooks.json`을 가져간다. 전역 `~/.claude/CLAUDE.md`도 projectInstructions로 읽는다.
- **어디서 찾나.** `~/.claude/plugins/installed_plugins.json`(`installPath`)과 `~/.claude/settings.json`
  (`enabledPlugins`). 1.0.41 컨테이너에 이 두 파일만 만들어(installPath = 레포) 같은 로드를
  재현했다 — `grok mcp doctor`가 레포 번들에 붙어 도구 9개를 봤다.
- **정말 뜬다 (win32).** 워커 `grok.exe`의 자식으로 `node …/grok/0.2.31/mcp-server/dist/index.js`가
  뜨는 것을 프로세스 트리에서 4회 봤다. **MCP를 구성한 세션은 전부** `grok-build`를 시작했다
  (2026-09-24 기록 937개 중 932개. 나머지 5개는 MCP를 구성하기 전에 끝났거나 MCP를 구성하지 않은
  하위 세션이다 — 문서 검토자 재계수).
- **env는 그대로 넘어간다 — A34가 기대는 유일한 전제다.** 실제 사본과 같은 조건으로 쟀다: **헤드리스
  `--single` 세션**이 **플러그인 출처** MCP 서버를 띄울 때 부모의 `GROK_BUILD_WORKER=1`이 도달했다 —
  1.0.30 win32, 1.0.41 Linux(샌드박스 없음 / `GROK_SANDBOX=workspace` bwrap 둘 다). 합성 `auth.json`이라
  세션은 MCP 서버를 띄운 뒤 첫 요청이 401로 끝나 쿼터를 쓰지 않았다(1.0.30·1.0.41). 이 측정이 곧
  `npm run probe:contract`의 `workerMarker`다(`scripts/worker-marker-probe.mjs`)
  — grok이 업데이트로 이 동작을 바꾸면 거기서 `reached: false`가 되고 `--strict`가 실패한다. 1.0.62·1.0.67·1.0.70에서 거절된 세션은
  MCP 서버보다 먼저 브라우저 로그인을 연다(§7 E, win32) — 그래서 그 단계는 API 주소 둘을 404만 답하는 루프백으로 돌려 세션이 거절되지 않게
  하고, 모델 요청의 404로 끝난다(쿼터 0). 2026-10-27에 1.0.62·1.0.70 모두 `reached: true`(약 2.6초, 브라우저 없음). 서버 설정에 `env` 블록이 있어도
  **대체가 아니라 합쳐진다** — api 모드용 `"env": { "GROK_BUILD_AUTH_MODE": "api" }`를 둔 프로브가
  설정값과 부모의 `GROK_BUILD_WORKER=1`을 둘 다 받았다(doctor, 1.0.30). 이 probe는 부모 env의
  `GROK_*`·`XAI_*`를 전부 지우고 돈다 — 토큰 발급기가 합성 세션을 진짜로 인증할 수 있기 때문이다(§10 끝).
  grok이 exit 0으로 끝나면 `sessionAccepted`로 보고한다 — 루프백은 턴에 답하지 않으니, 턴이 다른 곳(격리를 뚫은 자격증명)에서 끝났거나
  grok이 이제 실패한 요청에도 exit 0으로 끝난다는 뜻이고 어느 쪽인지 알기 전엔 다시 돌리지 않는다. 브라우저 로그인을 시작하면 grok의
  트리째(win32에서 그 브라우저까지) 멈추고 `signInStarted`로, 플러그인 서버를 아예 안 띄우면 `blind`로 보고하며 셋 다 `--strict`를 실패시킨다.
- **끄는 스위치는 이 플러그인을 못 끈다.** 바이너리 문자열에 `GROK_CLAUDE_{SKILLS,RULES,AGENTS,MCPS,
  HOOKS,SESSIONS}_ENABLED`가 있다(헬프에는 없다). `GROK_CLAUDE_MCPS_ENABLED=0`은 셀을 `false (env)`로
  바꾸고 `~/.claude.json` 출처 서버를 `compatibilityStatus: disabled`로 만들지만, **플러그인 출처
  서버는 이 플러그인을 포함해 그대로 로드된다.**
- **워커는 실제로 부른다.** 형태는 메타도구 `use_tool` + `tool_name: "grok-build__grok_build_delegate"`
  (먼저 `search_tool`로 찾는다). 실사용 기록에서 3회(09-06·07·12, **셋 다 1.0.13**) 나왔고, 전부
  리뷰형 프롬프트를 `grok_build_verify`로 다시 넘기려 한 것이다. 1회는 worktree로 격리된 런에서
  **본 저장소** cwd를 지목했다.
- **권한 게이트는 모드가 가른다.** plan(`yolo_mode: false`)은 헤드리스에서 MCP `use_tool`을 취소했다
  ("User cancelled…", 6/6). 그중 이 플러그인 도구 3회와 context7 1회는 **1.0.13**, 1.0.30에서는
  context7 2회만 관측됐다 — 1.0.30의 plan이 **이 플러그인 도구를** 막는 것은 직접 보지 못했다.
  `--always-approve`(`yolo_mode: true`)는 실행한다(context7 9/9, 1.0.13·1.0.30 혼재 / 재현 1/1, 1.0.30).
  grok이 MCP 도구 호출에 주는 제한은 `timeout_sec: 6000`이다.
- **재현 (A34 이전 번들).** 바깥 delegate는 `filesChanged: []`를 돌려줬고, 그 사이 중첩 런이 다른
  디렉터리에 파일을 쓰고 자기 이력 행을 남겼다(10.5초, `mcp_tool_call_completed success: true`).
- **수정 후 끝단 (0.2.32).** 같은 요청의 중첩 호출이 `blocked / inside_grok_worker`로 거절됐다 — win32
  1.0.30(설치된 0.2.32 사본, 2ms, `success: false`)과 Linux 1.0.41(인증된 컨테이너, 설치본 자리에 레포 번들)
  둘 다. 중첩 이력 행·대상 디렉터리 파일 0.
- **grok 쪽 결함 — 8 KiB를 넘는 메시지.** grok의 stdio MCP 디코더가 이 서버의 `tools/list` 응답
  (한 줄, 12,625바이트)을 **바이트 8192에서 잘라** 뒷조각을 새 메시지로 해석한다
  (`mcp_transport_decode_error: data did not match any variant of untagged enum JsonRpcMessage`, 샘플이
  정확히 그 오프셋에서 시작) → 연결 타임아웃(1.0.13은 `65s`, 1.0.30은 `70s`). 2026-09-24 기록 937개 기준
  **해석 오류 335개(36%)**, **연결 실패 294개(31%)** 이고 그중 292개가 해석 오류를 동반했다(문서 검토자
  재계수 — 초판은 두 수를 섞어 "약 35%, 70초"라 적었다). 우리 출력은 정상이다(LF 2개, CR·U+2028·U+2029
  0개). **이 결함이 A34를 간헐적으로 가렸다** — 재현이 두 번 실패한 이유다. 첫 턴은 MCP 초기화를
  기다리지 않는다(서버 시작 0.16초 뒤 `turn_started`).
- ⚠️ **세션 기록을 grep하는 사람을 위한 함정.** grok 자신의 내부 네임스페이스가 1.0.30에서는 `grok_build`다
  (모든 도구 호출의 `_meta` — 제품명이 Grok Build다). 이 플러그인의 도구 이름으로 넓게 grep하면
  전부 걸린다(1471건 오탐 실측). 1.0.41 세션 하나에서는 같은 자리가 `opencode`였다(관측 1회) — **네임스페이스에
  기대지 말고** `use_tool`의 `tool_name`으로 좁힐 것. 기록 위치:
  `~/.grok/sessions/<cwd 인코딩>/<id>/{events,updates}.jsonl`.
- **헤드리스 워커는 데몬을 남기지 않았다.** 이 세션의 워커 실행 11회에서 `leader` 등 호출보다 오래
  사는 grok 프로세스는 0개였다 — 표식이 데몬을 타고 사용자 셸로 새는 경로는 보이지 않았다.
- **1.0.44 (2026-09-30).** `probe:contract`의 `workerMarker`가 win32(호스트)와 Linux(컨테이너)에서 모두
  `reached: true`였다. 같은 날 plan 실행의 워커는 설치된 0.2.37 사본(도구 9개)을 띄웠고 Claude Code 훅도 돌렸다 — 전역
  `session_start`에 더해 다른 플러그인(security-guidance, awesome-statusline)의 훅까지. 1.0.41의 기준 세션(2026-09-24)은 전역
  `session_start` 훅만 기록했는데, 그 차이가 버전 때문인지 그 뒤 설치한 플러그인 때문인지는 가르지 않았다. 이 머신의 훅은
  한 실행의 세 이벤트에서 각각 1.9~3.7초 걸렸다(실행당 합계는 재지 않았다).
- **아직 측정 안 된 것:** 이 플러그인의 PreToolUse 훅(matcher는 Claude 식 이름
  `mcp__plugin_grok_grok-build__…`)이 grok 안에서 발화하는가. `installed_plugins.json`의 한 플러그인에
  scope별 항목이 여러 개(버전이 다름) 있을 때 grok이 어느 설치본을 고르는가 — A34의 보호는 grok이
  **고른 설치본**의 버전을 따른다.

## 15. `grok worktree create` — 1.0.44에 생긴 중첩 서브커맨드 (2026-09-30)

> 당시 `probe:contract`는 최상위 플래그·서브커맨드만 비교해 이것을 보지 못했다. 1.0.41과 1.0.44의 도움말을 모든
> 서브커맨드에 대해 깊이 3까지 떠서 비교하니(win32) 차이는 이것 하나였고, Linux 컨테이너는 서브커맨드 한 단계까지 비교해
> 같은 한 줄이었다. 이제 probe는 서브커맨드 한 단계 아래 목록도 스냅샷과 비교한다(`scripts/nested-subcommands.mjs` — 스냅샷의
> `worktree` 하위 목록만 1.0.41 상태로 되돌리면 `worktree create`를 보고한다; 중첩 목록이 없는 옛 스냅샷에는 "비교하지 않음"이라고
> 말하고, `--help`를 읽지 못한 부모도 그렇게 말한다). 그보다 깊은 단계는 여전히 보지 않고, 플래그 이름은 최상위 쪽의 것만 비교한다.
> 2026-11-05부터는 그 두 단계까지 쪽마다 본문의 해시도 비교해, 본문이 바뀐 쪽을 이름이 그대로여도 댄다(`scripts/help-bodies.mjs` —
> 옛 1.0.44·1.0.50으로 돌리면 1.0.50 표면의 다섯 쪽을 그대로 댄다). 쪽은 버릴 홈과, 셸에서 grok이 시작하는 데 필요한 것만 둔 env에서
> 읽는다 — 옵션을 정하는 환경변수가 셸에 있으면 grok이 그 값을 쪽에 찍기 때문이다(1.0.70: `[env: GROK_AGENT_SECRET=<값>]`은 평문,
> `CURSOR_API_KEY`는 값을 숨긴다). 더 깊은 쪽(1.0.44에서 열둘, 1.0.70에서 열여섯 — `plugin marketplace …`·`worktree db …`·
> `worktree redirect …`, 1.0.70은 `leader worker …`도)은 보지 않는다.

`grok worktree create [NAME] [--ref <REF>]` — *"Create a worktree the way `grok -w` does, without starting a session"*.

- **헤드리스이고 인증도 모델 호출도 없다.** 빈 `GROK_HOME`에서도 exit 0이었다. ACP 트래픽은 `initialize`와
  `x.ai/git/worktree/create_from_worktree_sync` 한 번뿐이고, 세션 폴더도 이력 행도 생기지 않는다(0.7~3.1초). 기본
  설정에서는 호출보다 오래 사는 프로세스가 없었다 — `[cli] use_leader = true`나 `--leader-socket`을 줘도 그랬다.
- **어디에 만드나.** `<GROK_HOME>/worktrees/<폴더>/<날짜>-<8hex>`(이름을 주면 `<NAME>`)에 만들고
  `<GROK_HOME>/worktrees.db`에 적는다. 새 홈에서는 원본 저장소에 등록된 detached worktree(Linked)이고, 설정이
  Standalone이면 제 `.git`과 `main`을 가진 사본(원본에 등록되지 않음)이다 — 이 머신의 계정은 원격 설정으로
  Standalone이 된다. 어느 쪽도 원본 저장소에 브랜치를 만들지 않는다. 지우는 것은 `grok worktree rm <id>`(id는
  `grok worktree list --json`)이고, 빈 상위 폴더가 남는다.
- **플러그인에서의 분류.** 분류는 최상위 서브커맨드로만 하므로 `worktree`(`KNOWN_SUBCOMMANDS`)를 물려받는다.
  `grok_cli {args:["worktree","create"]}`는 `ok`로 통과하고, hook은 턴을 쓰지 않는 호출이라 인증 확인 없이 허용한다 —
  기본 설정에서는 의도한 분류다(Grove 게이트는 아래). `grok_build_worktree`의 `list`는 grok의 Linked worktree를 detached
  항목으로 보여 주고, `remove`는 `~/.grok-build/worktrees` 밖이라 거부한다.
- 최상위의 프롬프트·세션 플래그를 서브커맨드 **앞에** 두면 1.0.44는 조용히 무시한다(`-p "x" worktree create`는 만들기만
  한다 — hook은 `-p`를 턴 가능성으로 보고 로그인되지 않았으면 막는다. 로그인돼 있으면 통과시키고, 래퍼는 턴이 없는 실행을
  `promptRun`으로 적는다 — 해가 없는 과잉 처리다). **뒤에** 두면 clap이 exit 2로 거부한다.
- ⚠️ **Grove 게이트가 켜져 있으면 호출보다 오래 사는 프로세스가 생긴다.** `GROK_WORKTREE_TYPE=grove`로 Linux
  컨테이너에서(가짜 grove 데몬으로 한 번) 쟀더니 grok이 `grove daemon --foreground`를 제 세션으로 띄우고 죽이지 않은
  채 exit 0했다. 배포 번들의 `grok_cli`는 `ok`를 돌려줬다(stderr 끝에만 흔적이 있다). 게이트는 기본값이 꺼져 있고
  (`grove_worktree=false`), 이 win32 호스트에는 Client-ProjFS가 없어 spawn 전에 건너뛰었다. A29 기준으로는 NON_HEADLESS
  쪽이지만 최상위 분류로는 이것만 가려낼 수 없다. 진짜 grove로 재는 것은 `docs/10` B8.
- **Linux 공식 설치에는 진짜 grove가 없다 (2026-11-04, 1.0.70, Docker `node:22-bookworm`, 버릴 `GROK_HOME`·세션 없음).** 설치
  스크립트가 받은 `~/.grok/bin`에는 `grok`·`agent`(둘 다 같은 바이너리로의 링크)뿐이었다 — win32 설치에는 `grove.exe`·
  `grove-credential.exe`·`grove-fsmonitor.exe`가 있다. 새 저장소에서 `GROK_WORKTREE_TYPE=grove grok worktree create`는 `/dev/fuse`와
  `SYS_ADMIN`을 주고 fuse 패키지 없이 돌리면 "*Requested Grove; using copy because grove-fuse: /dev/fuse or fusermount is missing.*",
  fuse3(3.14.0, `fusermount3`)를 넣고 네트워크를 끄고 돌리면 "*… the Grove daemon declined or was unreachable.*"를 내고 copy
  worktree(`creation_mode: "copy"`)를 만든 채 exit 0이었다. 5초 뒤 남은 프로세스도 FUSE 마운트도 없었고(게이트를 끈 대조군도 남은 프로세스가 없었다),
  grok의 `logs/unified.jsonl`은 grove를 말하지 않았다. 그래서 Linux 공식 설치로는 B8을 잴 수 없다 — 남은 곳은 Client-ProjFS를 켠
  win32(기능을 켜는 데 관리자 권한이 든다 — 오너)나 macOS NFS다.
- ⚠️ 이 명령의 모양이 `grok -w`를 부르게 만든다: `grok_cli ["-w","worktree","create"]`는 `worktree create` 서브커맨드가
  아니다 — clap은 `-w`의 선택 값을 서브커맨드 이름보다 앞세워(`-w sessions list`도 worktree `sessions` + 프롬프트 `list`)
  이름이 `worktree`인 grok worktree를 만들고, 그 안에서 **프롬프트 `create`를 보내는 대화형 세션**을 연다. 대화형 UI는 TTY가
  없어도 시작 4초쯤 만에 맨 프롬프트를 모델에 보낸다(요청의 `x-grok-client-mode: interactive`). worktree는 Linked 설정이면
  저장소에 등록된 채 남는다(합성 세션·401 루프백으로만 쟀다). 래퍼는 v0.2.42부터 이렇게 프롬프트가 될 맨 단어를 spawn 없이
  거부한다(A52 — `docs/04` §5). 2026-10-09에 배포 번들 v0.2.41로 다시 쟀다(1.0.44, 15초 캡): `--always-approve`·`--worktree <이름>`·
  `-w<이름>`·`-w worktree`·`-r <세션 id>`·`-c`·`--continue`·`--debug`·`--` 뒤의 맨 단어가 대화형 요청 본문에 실렸고, `promptRun`도
  이력 행도 없었으며, `-w`는 worktree를 남겼다. 새 홈의 첫 `-w <이름>` 호출은 캡 전에 아무것도 보내지 않았다. 인자를 읽는 나머지
  규칙은 §16.
- **`worktree rm`은 grok worktree가 아닌 폴더도 지운다 (2026-10-12, win32, 1.0.44·1.0.50, 버릴 홈).** 임시 폴더 안에 파일 둘이 든
  일반 폴더를 만들어 그 경로를 줬다. 1.0.44는 `-f` 없이도 지웠다(`removed: …`, exit 0 — `--dry-run`도 `would remove`). 1.0.50은 `-f` 없이는 거부했고
  ("*not a grok worktree: …; pass -f to remove it anyway*", exit 1, 폴더 그대로) `-f`를 주면 지웠다(`--dry-run -f`는 "*would remove …
  (unsaved work unknown: not a git worktree)*"). 배포 번들 v0.2.42의 `grok_cli`로 1.0.50에서도 같았다 — 첫 호출은 `status: error`이고
  그 권유가 `stderrTail`로 왔으며, `-f`를 붙인 호출은 `ok`로 폴더를 지웠다. `worktree`는 `KNOWN_SUBCOMMANDS`라 둘 다 그대로 넘어간다.
  안내 쪽 결함(A65)은 v0.2.43에서 고쳤다 — `commands/cli.md`와 `grok_cli` 도구 설명이 `-f`/`--force`와, grok의 출력이 권하더라도
  지우는 범위를 넓히는 플래그를 사용자 확인 없이 붙이지 않는다고 말하고, `commands/cli.md`는 `worktree rm`을 worktree인지 알아보는 데
  쓰지 말라고 한다(1.0.44는 첫 호출에 지웠다 — `docs/releases/v0.2.43.md`).
  **1.0.104·1.0.116은 `-f`로도 지우지 않는다(2026-12-21, win32, 버릴 홈).** 같은 모양의 폴더(파일 둘)에 `-f` 없이, `-f`로,
  `--dry-run -f`로 모두 exit 1과 "*hub error: not a grok worktree: …; grok removes only worktrees it made*"를 냈고 폴더는 그대로였다.
  1.0.104 바이너리는 버릴 폴더에 받아 같은 하네스로 돌렸다. 바뀐 것은 1.0.104 이전이고 언제인지는 재지 않았다. 1.0.116의 `-f` 도움말은
  "*A worktree with a mount in it, such as a file a sandbox profile hides, is left as it is.*"를 더했다. 마운트가 든 worktree는
  재지 않았다(샌드박스 마운트가 필요하고, win32는 샌드박스를 커널로 강제하지 않는다). 안내(`commands/cli.md`)는 그대로 둔다 — `-f`를
  사용자 확인 없이 붙이지 말라는 것은 옛 버전에서도, 지우는 범위를 정하는 플래그로서도 맞다.

## 16. 인자 해석 — 맨 단어·프롬프트 플래그·숨은 플래그 (2026-10-09, 1.0.44)

> v0.2.42의 프롬프트 규칙(A52, `grok-cli.ts`의 `parseGrokArgs`)이 기대는 사실이다. win32, 버릴 홈(`HOME`·`USERPROFILE`·
> `GROK_HOME`·`APPDATA`·`LOCALAPPDATA`)·합성 세션·모든 요청에 401인 루프백으로 쟀고(쿼터 0), 대부분은 그 PR의 머지 전 검토가
> 먼저 찾고 유지보수자가 다른 하네스로 다시 쟀다.

- **맨 단어.** usage는 `grok [OPTIONS] [PROMPT] [COMMAND]`이다. 첫 맨 토큰이 서브커맨드 이름이면 서브커맨드, 아니면 PROMPT이고,
  `-p` 없는 PROMPT는 대화형 UI를 열어 모델에 보낸다(§15). PROMPT 뒤의 서브커맨드는 서브커맨드로 돈다 — `fix the bug sessions list`와
  `fixword version`은 모델 요청 없이 그 서브커맨드만 돌았고, `dashboard`면 그 TUI가 PROMPT를 모델에 보냈다
  (`["--client-identifier=foo","mike twelve","dashboard"]`, POST 2건에 그 단어). **`wrap`이면 로컬 명령이 돈다** —
  `["anyword","wrap","echo","<표식>","-p","ignore"]`는 `anyword`를 버리고 `echo <표식>`을 PTY로 실행했다(요청 0; 해롭지 않은
  `echo`로 실측). 그래서 거부 목록은 COMMAND 자리의 비-헤드리스 서브커맨드도 잡는다(래퍼는 v0.2.42부터 — A52 2회차, `docs/04` §5).
- **`-r`·`-w`의 선택 값**은 `-`로 시작하지 않는 다음 토큰이다 — 서브커맨드 이름이어도(§15), 그리고 `-` 하나도: `-w - sessions list`와
  `-r - sessions list`는 `sessions list`를 돌렸다.
- **`--`.** 그 뒤 첫 단어가 PROMPT이고(`-- fixword`는 대화형 요청 POST 2건), 둘째 단어는 "*unrecognized subcommand*"로 exit 2였다
  (`-- fix the`). 값을 받는 플래그 바로 뒤의 `--`(`--model -- sessions`·`-m -- sessions`·`--cwd -- sessions`)는 clap이 그 플래그에
  값이 없다며("*a value is required for '--model \<MODEL>' but none was supplied*", `--cwd`면 `'--cwd <CWD>'`) exit 2 — `--`를 값으로
  받지도, 뒤 단어를 프롬프트로 보내지도 않았다(요청 0).
- **프롬프트 플래그와 PROMPT는 함께 못 쓴다.** `-p "say ok" fixword`·`--single=… fixword`·`--prompt-file … fixword`·
  `--prompt-json … fixword`·`fixword -p …`는 모두 "*the argument '--single \<PROMPT>' cannot be used with '[PROMPT]'*"(또는 그
  플래그 이름)으로 exit 2, 요청 0이었다.
- **도움말·버전은 무엇이 곁에 있든 찍고 끝난다.** `--help sesions`·`sesions --help`·`-h x`는 도움말, `--version x`·`-v x`·`-V x`는
  버전을 찍고 exit 0, 요청 0이었다. `-V`는 `--version`의 별칭이다(`-V --version`은 *"cannot be used multiple times"*).
- **`--help`에 없는 플래그.** clap 탐침 둘로 갈랐다 — 값을 받으면 `F --version`이 "*a value is required*"로 실패하고 `F=x --version`이
  버전을 찍는다; 스위치면 그 반대(*"unexpected value"*). clap이 오류에 정식 이름을 대서 별칭도 드러났다.
  - 값: `--print`(= `--single`, 프롬프트 플래그 — A62: v0.2.42부터 hook과 기록이 프롬프트 실행으로 본다), `--append-system-prompt`(= `--rules`), `--load <SESSION_ID>`,
    `--client-identifier <ID>`, `--storage-mode <MODE>`, `--installer <VALUE>`, `--compaction-mode <MODE>`,
    `--compaction-detail <DETAIL>`, `--hunk-tracker-mode <MODE>`, `--background-wait-timeout <SECS>`(숫자).
  - 스위치: `--yolo`·`--dangerously-skip-permissions`(= `--always-approve`), `--trust`·`--trust-folder`(= `--trust`),
    `--memory-flush`(A63 — 아래 "프롬프트 없는 대화형 실행"), `--no-wait-for-background`, `--fs-read`, `--fs-write`, `--terminal`, `--todo-gate`,
    `--log-sampling`, `--force-login`, `--no-ask-user`, `--experimental-memory`, `--no-memory`, `--leader`, `--no-leader`, `-V`.
  - **1.0.50 (2026-10-12):** 같은 탐침 둘로 1.0.44·1.0.50을 다시 갈랐고 버전 줄을 빼면 결과가 같았다 — 위 분류는 1.0.50에도 그대로이고,
    플러그인의 플래그 표에 없는 플래그는 수용되지 않았다. 후보의 수와 출처, 방법의 한계는 머리의 "1.0.50 표면".
  - **1.0.70 (2026-10-28):** 위 분류는 그대로이고, 값 `--background-shell-timeout <SECS>`·`--conversation-history-file <PATH>`·
    `--harness <HARNESS>`·`--header <HEADER>`·`--mode <MODE>`, 스위치 `--endless-retries`·`--exclude-workspace-context`·
    `--retry-all-inference-errors`가 새로 있다(도움말에 있는 새 값 플래그 `--add-dir`과 별칭 `--allowed-tools`는 따로). 넓힌 후보와 각 설명은
    머리의 "1.0.70 표면".
- **프롬프트 없는 대화형 실행.** `-w <이름>`·`--always-approve` 단독은 대화형 UI를 열어 모델 요청(POST) 없이 GET만 보내다 캡(15초)까지
  매달렸고, `-w`는 worktree를 남겼다(Linked 설정이면 저장소에 등록된 채). `-c` 단독은 이어갈 세션이 없는 홈에서 바로 exit 1이었다.
  배포 번들 v0.2.41과 v0.2.42 번들 모두 그대로 spawn했다.
  - **1.0.70 (2026-11-04, win32, 배포 번들 v0.2.51, 버릴 홈·합성 세션·모든 요청에 404인 루프백, 15초 캡, 쿼터 0):** 같았다 —
    `-w probewt`(요청 16건, POST 0)·`--always-approve`(13건, POST 0)·`--` 단독(13건, POST 0)이 캡까지 매달렸고(요청은 1건씩을 빼고
    모두 `x-grok-client-mode: interactive`), `-w`는 저장소에 worktree를 등록한 채 남겼다(`git worktree list` 1 → 2). `-c` 단독은 "*No session found for current directory*"로 바로 exit 1이었다
    (같은 폴더에서 `-p` 실행이 404로 실패한 뒤에도).
  - **A63의 `--memory-flush`.** 1.0.44에서는 `-p` 세션 하나를 만든 홈에서 `["--experimental-memory","-c","--memory-flush"]`가 exit 0으로
    끝나며 이전 세션의 프롬프트를 실은 대화형이 아닌 POST 1건을 보냈다(배포 번들 v0.2.42, 401 루프백; `promptRun`·이력 행 없음, 로그인
    없는 홈에서 hook 통과). 1.0.70에서는 세 설정 — 맨 `-p` 시드, `--experimental-memory`를 붙인 시드, `config.toml`의 `[memory]`·
    `[memory_v2]` `enabled = true` — 모두에서 두 모양(`--experimental-memory -c --memory-flush`, `-c --memory-flush`)이 "*memory flush
    skipped: Memory is turned off for this session.*"으로 exit 1, POST 0이었다. 요청마다 모드를 적은 하네스는 첫 설정(맨 `-p` 시드)
    하나였고, 거기서 대화형 UI는 열리지 않았다 — 요청 9건 중 8건이 `x-grok-client-mode: headless`였고 1건은 그 헤더가 없었다(위 세
    모양은 `interactive`). 시드 턴은 모두 404로 실패했다 — 턴이 끝까지
    간 세션은 재지 않았다. 서브커맨드와 함께 쓰면 1.0.70은 그 서브커맨드만 돌렸다 — `["--memory-flush","sessions","list"]`는 세션
    목록을 찍고 exit 0(요청 1건, POST 0, 플러시 문구 없음), `["--experimental-memory","-c","--memory-flush","version"]`은 버전만 찍었다
    (요청 0). 다른 버전은 그 모양을 재지 않았다. 철자를 줄이거나 바꾼 `--memory-f`·`--memory`·`--memory_flush`는 1.0.70의 clap이
    "*unexpected argument … a similar argument exists: '--memory-flush'*"로 거부했다(exit 2, 버릴 홈에서 grok 직접 실행) — 접두어를
    추론하지 않는다.
  - 래퍼는 v0.2.52부터 위치 인자가 없고(`--` 뒤에도) 프롬프트 플래그도 없으며 도움말·버전도 아닌 실행을 spawn 없이 거부한다
    (`grok-cli.ts`의 `promptlessRun` — `docs/09` §4 F의 판단, `docs/04` §5). `--memory-flush`는 따로 — `--` 앞에 있고 프롬프트 플래그가
    없으면 서브커맨드가 있어도 거부한다(`memoryFlushRun`, A63). 같은 모양을 다시 보낸 v0.2.52 번들의 결과는 `docs/releases/v0.2.52.md`.

### 1.0.92 재측정 (2026-11-28)

> win32, grok 1.0.92(b06756fd6256). 버릴 `HOME`·`GROK_HOME`·`CLAUDE_CONFIG_DIR`, 합성 세션(`scripts/synthetic-auth.mjs`), 두 API
> URL을 404 루프백으로, stdin 없음(grok_cli처럼), 사례마다 20초 상한과 로그인 감시. 대조군은 `--single "Say ok." --output-format json`이
> `/v1/responses`로 POST 3건, `sessions list`가 POST 0건. 한 묶음을 두 번 돌려 같았고, 사용자 질의는 루프백이 받은 POST 본문에서 읽었다.

- **문법** — `Usage: grok [OPTIONS] [PROMPT]... [COMMAND]`, `-p, --single [<PROMPT>]`(값이 선택이 됐다).
- **맨 단어 뒤의 단어는 서브커맨드 이름까지 PROMPT다.** `fixword version`·`fix the bug sessions list`·`hello world`는 대화형 UI가 그
  문장 전체를 모델에 보냈다(POST 3건씩, 상한까지). `-- fix the`도 "fix the"를 보냈다. 위의 "PROMPT 뒤의 서브커맨드는 서브커맨드로
  돈다"와 `--` 뒤 둘째 단어의 "*unrecognized subcommand*"(exit 2)는 1.0.44의 사실이다. 래퍼는 맨 단어를 거부한다(A52). 다만 표에
  없는 플래그 뒤에서 오른쪽에 서브커맨드 이름이 보이면 물러나던 규칙은 이 사실로 구멍이 됐다 — `--new-session-id <uuid> Say sessions`·
  `-H 'X-A: b' Say sessions`·`--plan Say sessions`가 대화형으로 "Say sessions"를 보냈고, v0.2.54 번들은 셋을 기록도 인증 확인도 없이
  spawn했다(A83, 아래 "숨은 플래그").
- **프롬프트 플래그와 PROMPT는 이어 붙는다** — 위의 "함께 못 쓴다"(exit 2) 대신, 플래그의 값과 위치 인자(`--` 뒤도)를 명령줄
  순서대로 공백 하나로 이어 보낸다. `--single Say ok.`·`Say --single ok.`·`--single Say -- ok.`·`-pSay ok.`·`--single=Say ok.`·
  `--print Say ok.`는 "Say ok.", `-p Say it ok.`는 "Say it ok."를 보냈다(A80 — 래퍼의 기록이 이 문장을 남긴다, `promptGrokSends`).
  예외: 플래그 값 뒤의 첫 위치 인자가 grok의 서브커맨드면 거절한다 — `-p x version`·`-p x sessions list`·`-p x models`는 "*`version`
  is a grok command, so it would run and drop the prompt; put `--` before the prompt's words*"(exit 2, 요청 0). 값이 선택인 `-w`·`-r`은
  `-`로 시작하는 다음 토큰을 받지 않으므로 프롬프트 플래그 바로 앞에서는 값이 없다: git 저장소에서 `-w -p Fix it`은 "Fix it",
  `--worktree --single Add tests`는 "Add tests"를 보냈다.
- **`-p`·`--single`은 다음 토큰을 서브커맨드 이름이어도 값으로 받는다** — `-p sessions`·`--single sessions`는 "sessions",
  `-p sessions list`는 "sessions list"를 보냈다. 다음 토큰이 없으면 stdin에서 읽는다: `-p`·`--single` 단독과 `--memory-flush -p`는
  "*grok: -p -: prompt is empty*"(exit 1, 요청 0). 앞에 PROMPT 단어가 있으면 그 단어가 프롬프트다 — `Say -p`·`Say --single`·`Say
  --print`는 "Say", `Say ok. -p`는 "Say ok.", `--memory-flush Say -p`는 "Say"를 헤드리스로 보냈다(A82 — 래퍼가 맨 단어로 거부하던
  실행; 1.0.70은 "*a value is required*", exit 2). 서브커맨드 뒤에서는 아니다: `sessions list --single`·`sessions search -p`는
  "*unexpected argument*"(exit 2, 요청 0).
- **떨어진 다음 토큰이 `-`로 시작하면 `-p`·`--single`·`--print`의 값이 아니다**(`-` 하나는 stdin이라 값이다) — 플래그는 값 없이
  남고 위치 인자가 프롬프트다. `-p --always-approve Say`·`--single --output-format json Say`·`--print --always-approve Say`·`Say --single
  --always-approve`는 "Say", `-p -- Say --output-format json`은 "Say --output-format json", `--memory-flush -p -- x`는 "x"를 헤드리스로
  보냈다. `-p --help`·`--single --version`·`-p -h`·`-p -v`·`--single -V`·`-cp --help`·`-p --help x`·`--print --help`는 도움말이나 버전을
  찍고 exit 0(요청 0). `-p --always-approve`·`-p --`·`-p -`는 "*prompt is empty*"(exit 1), `-p - Say`는 "*`-p -` reads the prompt from
  stdin, so it can't come with prompt words*"(exit 2). 붙인 값은 무엇으로 시작하든 값이다(`-p=--help`는 "--help"를 보냈다).
  `--prompt-file`·`--prompt-json`은 여전히 값이 필요하다("*a value is required*", exit 2). 1.0.70은 `-`로 시작하는 경우를 모두 "*a
  value is required for '--single <PROMPT>'*"(exit 2, 요청 0)로 끝냈다. 래퍼는 이 규칙을 `promptFlagTakes`(`prompt-flags.ts`)로 읽는다
  (A80·A81 — 그 전에는 그 토큰을 값으로 읽어 `-p --help`를 완료된 위임으로, `-p --always-approve Say`를 "--always-approve"로 기록했다).
- **`--memory-flush`·`--no-memory`가 도움말에 나온다** — "*Wait for memory capture before a headless run exits*", "*Disable cross-session
  memory for this process*". `--memory-flush` 단독은 "*--memory-flush without a prompt requires --resume/-r or --continue/-c*"(exit 1,
  요청 0), `-c --memory-flush`는 세션 없는 폴더에서 "*No session found for current directory*"(exit 1, GET 9·POST 0),
  `--memory-flush sessions list`는 서브커맨드만 돌렸다. 이어 갈 세션이 있을 때는 재지 않았다 — 래퍼의 거부(A63)는 그대로다.
- **`--system-prompt-file <PATH>`**(새 값 플래그, "*Override the agent's system prompt with the text of a file*") — 단독이면 대화형
  UI가 열려 보낼 것 없이 상한까지 있었다(GET 17·POST 0, 모두 `interactive`). `-p`와 함께면 턴이 돈다(POST 3). 래퍼는 v0.2.54도
  단독 실행을 spawn 없이 거부했지만(배포 번들로 실측) 값인 `sys.txt`를 프롬프트 단어로 읽은 안내였다 — 이 판부터 값 플래그로 읽어
  "프롬프트 없는 실행"으로 거부한다(`promptlessRun`).
- **`usage`** — `grok usage [OPTIONS] [SESSION_ID] [TURN]`, 새 `--json`. 세션 id가 없으면 요금제 한도를 보인다지만(도움말: "*needs
  Grok's background service*") 이 머신에서는 "*`grok usage` can't show your plan's usage here yet. Run /usage inside grok instead.*"
  (exit 1, 요청 0)였고 남은 grok 프로세스는 없었다 — 분류는 그대로다.
- **`sessions list --all`** — 새 불리언("*Include sessions from every folder and repository, not only this one's*"). 래퍼는 서브커맨드
  단위로 분류하므로 바꿀 것이 없다.
- **숨은 플래그(A83)** — 1.0.44·1.0.70과 같은 방법으로 clap이 스스로 가르게 했다: `F --version`이 버전을 찍으면 스위치, "*a value
  is required for '<이름> <값>'*"이면 값 플래그; `F=x --version`은 그 반대이고, 그 오류가 대는 이름이 별칭의 원 이름이다(2026-11-28,
  쿼터 0). 후보는 세 곳에서 모았다 — ① 바이너리의 `--이름` 철자 중 표에 없는 332개와 모든 한 글자, ② `grok completions bash`가 적는
  최상위 플래그 89개(숨은 것 포함, 별칭은 빠진다), ③ 바이너리가 플래그 이름 **바로 뒤에 구분자 없이** 붙여 저장한 별칭
  (`disable-indexing` + `warm-request-context` + `skip-worktree-setup` + `show-thinking` + "Spellings…", `no-auto-update` +
  `disable-auto-update` — ①은 이것을 못 보고, 머지 전 재검토가 clap의 "*a similar argument exists*" 안내로 찾았다). ③은 그 뒤 기계로도
  훑었다: 표준 이름 80개 바로 뒤의 덩어리 중 여섯 자 이상이고 하이픈이 있는 621개를 통째로 긴 플래그로 넣어 clap의 안내가 지목하는 이름을
  받고, 그 이름이 덩어리의 머리면 잘라 내고 다시 물었다(grok 호출 641회). 안내가 지목한 67개는 모두 표에 있었다 — 위 별칭 여섯도 그
  가운데 있다. 하이픈 없는 한 단어 별칭은 이 훑기 밖이고, ①은 그중 `--`가 붙은 철자로 바이너리에 남은 것만 본다(`--workspace`가
  그렇게 잡혔다) — 재검토가 하이픈 없는 덩어리까지 넣어 더 넓게 훑었고(덩어리 2,035개, grok 호출 2,102회), 찾은 89개는 모두 표에
  있었다. 정식 이름과 떨어져 저장된 숨은 한 단어 별칭까지 다 덮는 방법은 없다. 표에 없던 것은 모두
  새것이다(1.0.70은 "*unexpected argument*"): 값 플래그 `--new-session-id`(→ `--session-id`)·`--workspace`(→ `--cwd`)·
  `--worktree-base`(→ `--worktree-ref`)·`-H`(→ `--header`), 스위치 `--auto-review`·`--force`·`--plan`·`--single-turn`(→
  `--no-wait-for-background`)·`-f`(`-fx`는 `-x`에서 실패 — 스위치 묶음)·`--disable-indexing`과 그 별칭 `--warm-request-context`·
  `--skip-worktree-setup`·`--show-thinking`("*Accepted and ignored*")·`--disable-auto-update`(→ `--no-auto-update`)·
  `--stream-partial-output`(→ `--include-partial-messages`). `grok-cli.ts`의 표에 넣었고, `-f`는 `prompt-flags.ts`의 `BOOLEAN_SHORTS`에도
  (`-fp Say`는 `-f -p Say`), `--workspace`는 훅의 `runFolder`가 `--cwd`처럼 읽는다. 1.0.70의 `-e`는 사라졌다("*unexpected argument*").
  1.0.92의 값 플래그는 `-`로 시작하는 토큰을 값으로 받지 않는다(`--header -p --version`·`--model -p --version` → "*a value is
  required*", `--cwd -x --version` → "*unexpected argument '-x'*"). 맨 `--`도 같다 — `--model -- -p x`·`-m -- -p x`·`--cwd -- -p x`·
  `--model -- sessions list`는 "*a value is required for '--model \<MODEL>' but none was supplied*"(`--cwd`면 `'--cwd <CWD>'`)로
  exit 2, 요청 0이었다(2026-11-29, 쿼터 0 — v0.2.59 머지 전 리뷰가 grok을 직접, 유지보수자가 배포 번들의 `grok_cli`로; 대조
  `sessions search -- "-p x"`는 exit 0, GET 1). 1.0.44의 `--` 항목과 같다. 래퍼의 파스(`parseGrokArgs`)는 그 `--`를 플래그의 값으로
  읽으므로, 뒤에 `-p`가 있으면 그 실행을 prompt run으로 기록한다 — grok이 거절할 실행을 어떻게 기록하느냐만 정한다(A84, `docs/04` §5). 표에 없는 플래그가 첫 단어 앞에 있으면 래퍼는 이제 거부한다(A83): 그 플래그가 값을 받는지에 따라 grok이 읽는 첫
  단어와 프롬프트가 갈리는데, 두 읽기를 흉내 내던 규칙은 검토마다 새 구멍이 나왔다(표에 없는 플래그 둘, 묶음 안 스위치 뒤의 값 글자,
  `--` 앞에 남는 단어가 없는 경우). 1.0.92에는 그런 플래그가 없으므로 지금 쓰는 실행에는 차이가 없다.
- `worker`·`cursor-worker`의 새 옵션(`--run-mcp-servers`·`--mcp-tool-timeout`·`--data-dir`·`--wait`)은 비헤드리스 거부 대상이라
  영향이 없다. 도움말 본문 해시가 59쪽에서 바뀐 것은 대부분 모든 쪽에 나오는 전역 옵션 하나(leader 소켓)의 설명이 바뀐 탓이다(54쪽).

### 1.0.104 재측정 (2026-12-07)

> win32, grok 1.0.104(c886b8920efa). `probe:contract`가 짚은 쪽(최상위·`mcp`·`wrap`)을 1.0.92와 글자로 비교했다. 1.0.92 바이너리는
> grok의 `downloads` 폴더에 남아 있던 것을 버릴 폴더에 복사해 버릴 홈에서만 돌렸다. 플래그의 값 여부는 위와 같은 clap 탐침으로 쟀다(쿼터 0).

- **`--system-prompt <PROMPT_OR_PATH>`가 제 줄을 얻었다** — "*Override the agent's system prompt with a file's text, or with the value
  itself*". 1.0.92에서는 `--system-prompt-override`의 "*compat alias*"였다. `--system-prompt`·`--system-prompt-override`·`--system-prompt-file`
  셋 모두 값을 받는다(맨 이름 + `--version` → "*a value is required*", `=x` → 버전). 셋 다 이미 `VALUE_FLAGS`에 있어 바꿀 것이 없다. 프롬프트
  플래그(`-p`의 별칭)도 아니다.
- **`--tools`·`--disallowed-tools`가 "*repeatable; the lists join*"이 됐다**(도움말). plan은 `--disallowed-tools`를 상수 하나
  (`PLAN_DISALLOWED_TOOLS_ARGS`)로 한 번만 넘기므로 영향이 없다. 반복했을 때의 동작은 재지 않았다.
- **`--output-format`에 `stream-json`, `--sandbox`에 `enabled`·`disabled`가 더해졌다**(도움말; clap은 둘 다 받는다). 래퍼의 위임은
  `--output-format json`이다. `sandbox` 입력은 이름 형식 검사만 거쳐 그대로 넘어가며, 두 값의 의미는 재지 않았다.
- `wrap`은 tmux 붙여 넣기 문구만, `--add-dir`은 설명 문구만 바뀌었다. `wrap`은 거부 대상이다.
- **새 중첩 서브커맨드 `mcp list-tools`·`mcp login`** — §21.

### 1.0.116 재측정 (2026-12-21)

> win32, grok 1.0.116(d45bc0d81417). `probe:contract`가 짚은 것은 새 플래그 `--fork`와 바뀐 쪽 둘(최상위·`worktree rm`)이다 —
> 서브커맨드·모델 목록은 그대로다. 1.0.104 바이너리를 `https://x.ai/cli/grok-1.0.104-windows-x86_64.exe`에서 버릴 폴더에 받아(버전 줄
> `grok 1.0.104 (c886b8920efa)`, 최상위·`worktree rm` 쪽의 해시가 1.0.104 스냅샷과 같다) 버릴 홈에서만 돌리고 글자로 비교했다.
> 모든 실행은 쿼터 0이다: 버릴 홈(부모의 `GROK_*`·`XAI_*` 제거), 합성 세션, grok의 API 주소 둘을 모든 요청을 적고 404로 답하는
> 루프백에, 프롬프트 실행에는 그 루프백 위의 가짜 chat-completions 모델(`[model.mock]`, 자체 가짜 키)을 두었다.

- **최상위 쪽은 한 줄만 늘었다** — `--fork [<SESSION_ID_OR_TITLE>]` "*Fork a session by ID or title into a new session, or the most
  recent if omitted*". `worktree rm` 쪽은 `-f` 설명에 마운트 문장 하나가 붙었다(§15).
- **`--fork`는 값이 선택이다** — `--resume`과 같다. clap 탐침: `--fork --version`과 `--fork=x --version`이 둘 다 버전을 찍고 exit 0
  (대조: 스위치 `--fork-session=x`는 "*unexpected value*", 값 플래그 `--model --version`은 "*a value is required*", 둘 다 exit 2;
  `--resume`·`--resume=x`는 둘 다 exit 0). 1.0.104는 `--fork`에 "*unexpected argument '--fork' found*"(exit 2)다.
- **다음 낱말을 서브커맨드 이름이어도 값으로 먹고, 맨 `-`도 먹는다** — `--fork sessions --help`는 최상위 쪽을, `--fork - sessions
  --help`는 `sessions` 쪽을 찍었다(`--resume sessions --help`도 최상위 쪽). `--fork --help`는 최상위 쪽.
- **서브커맨드와 함께면 서브커맨드만 돈다** — `--fork nosuch sessions list`는 "*No sessions found.*"(exit 0, GET 하나, 세션 없음)로
  `--resume nosuch sessions list`와 같았다. 머지 전 Grok 반증이 짚은 두 모양도 같았다 — `--fork --debug sessions list`(`-`로
  시작하는 낱말은 값이 아니다)와 `--fork nosuch -w wt sessions list`가 각각 세션 검색 GET 하나로 `sessions list`만 돌았고, `--resume`을
  같은 자리에 둔 대조도 그랬다(git 저장소가 아닌 작업 폴더).
- **프롬프트 실행은 원래 대화를 이은 새 세션이다** — 실제로 만든 세션 하나를 시드로 `-p hi --fork <id> there`와 `--fork <id> -p hi
  there`가 둘 다 exit 0으로 새 세션 id와 새 세션 폴더를 냈고, 주 턴의 요청은 원래 대화의 사용자 질의 뒤에 "*hi there*"를 실었다 —
  값은 프롬프트의 낱말이 아니다. 없는 세션이면 `-p hi --fork nosuch`가 "*Session does not exist: no session id or title matched
  "nosuch"*"(exit 1, GET 여섯, POST 없음), 값이 없으면 `--fork -p hi`가 "*--resume and --fork require a valid session ID or session
  title in a headless run*"(exit 1, 요청 없음)으로 끝난다. 래퍼 위임의 `fork_session`은 `--resume`에 붙는 스위치 `--fork-session`이라
  이 플래그와 무관하다(§19).
- **래퍼(A88, v0.2.62):** `--fork`를 `OPTIONAL_VALUE_FLAGS`에 넣었다. 그 전(v0.2.61)에는 어느 표에도 없어 배포 번들의 `grok_cli`가
  `["--fork","nosuch","sessions","list"]`·`["--fork","-","sessions","list"]`를 모르는 플래그 뒤의 실행으로 거부했고(A83),
  `["-p","hi","--fork","nosuch","there"]`의 위임 이력 행은 "*hi*"만 적었다(세션이 있으면 grok이 보내는 것은 위처럼 "*hi there*"다). 거부 목록은 `VALUE_FLAGS`만
  읽으므로 `--fork`가 있으면 지금처럼 모든 위치 인자를 훑는다.

### 1.0.116의 숨은 표면 (2026-12-23)

> win32, grok 1.0.116(d45bc0d81417), 버릴 홈·합성 세션·404 루프백, 쿼터 0. 후보는 `grok completions bash`다 — `--help`에 없는 것도 적는다(별칭 일부는
> 빠진다). 이때부터 `probe:contract`가 그 목록 둘(최상위 플래그, 서브커맨드의 하위 명령)을 스냅샷과 견준다.

- **값 플래그 일곱:** `--exclude-tools`·`--api-key`·`--auth-token`·`--image`·`--plugin-dir`·`--min-version`·`--statsig-overrides`.
  - `--api-key`·`--auth-token`은 아무것도 바꾸지 않는다. grok이 스스로 "*set nothing. This build has no sign-in that reads them*"이라고 하고, 세션이 있으면 요청이 그
    세션으로 갔다. 종량제로 새는 길이 아니다.
  - `--exclude-tools Bash`는 "*removes nothing on this route*"로 거절되고, 없는 파일을 준 `--image`도 거절된다.
- **스위치 셋:** `--cloud`·`--background`·`-b`. 셋 다 "*deprecated*"라며 exit 1로 끝나고 요청이 없다.
- **`memory serve`** — "*Serve memory to this user's grok processes over a local socket until idle*". 호출보다 오래 사는 서버다. 실행하지 않고 도움말만 읽었다. 래퍼는
  거부한다(`NESTED_BLOCKED`, A113).
- **값 플래그는 `-`로 시작하는 토큰을 값으로 받지 않는다** — `-p --model sessions login --help`가 `login`의 쪽을 찍었다. `--model`은 `-p`의 값이 아니고 `sessions`가 `--model`의
  값이다. 래퍼의 거부 목록도 그렇게 읽는다(A112).

## 17. HTTP 402 — xAI가 결제·사용량으로 거절한 턴 (2026-11-04 · 2026-11-29)

2026-11-04에 실제 구독의 위임 넷이 xAI의 402로 끝났다(1.0.70, v0.2.51 번들 — `docs/09` §4 J). 2026-11-29에 같은 모양을 쿼터 0으로
다시 만들었다.
- 조건: win32, grok 1.0.92, 버릴 홈의 합성 세션.
- grok의 API 주소 둘(`GROK_CLI_CHAT_PROXY_BASE_URL`·`GROK_XAI_API_BASE_URL`)을 루프백으로 돌렸다.
- 루프백은 주 턴(`POST /v1/responses`)만 402로 답했고, 나머지(`/v1/models`·`/v1/settings` 등)는 404로 답했다.

- **위임의 argv**(`--always-approve --cwd … --single=… --output-format json`): exit 1.
  - stdout은 오류 봉투 하나다: `{"type":"error","message":"Internal error: {…}","cwd":"…"}`.
  - 그 `message` 안은 `"message": "API error (status 402 Payment Required): <본문의 말>"`과 `"http_status": 402`다.
  - stderr는 같은 블록 앞에 `Error: `가 붙는다.
  - `-p`(출력 형식 없음)는 stdout이 비고 stderr만 같다.
- **본문이 줄이 되는 법.**
  - `{"error":"Grok Build usage balance exhausted"}`는 2026-11-04에 xAI가 보낸 줄을 글자까지 재현했다.
  - 말 앞에 붙는 값이 있다: 곁의 `code`(`{"code":"Payment Required","error":…}` → `Payment Required: …`)와, 중첩된 `type`
    (`{"error":{"message":…,"type":"insufficient_quota","code":"usage_exhausted"}}` → `insufficient_quota: …` — 중첩된 `code`는 줄에 닿지
    않았다).
  - JSON이 아닌 본문은 grok 자신의 말 `Request failed (HTTP 402).`로 바뀐다.
  - 본문 넷 모두 v0.2.57 번들로도 다시 쟀다(`docs/releases/v0.2.57.md`의 표).
- **대조.** 모두 404로 답하면 같은 모양에 `status 404 Not Found`와 `"http_status": 404`가 든다.
- **래퍼가 읽는 곳.** 이 줄(`API error (status 402 …):`)이나 `"http_status": 402`를, 실패한 실행의 오류 봉투와 stderr에서만 읽는다.
  읽으면 `paymentRequired`로 알린다(v0.2.57, `delegate.ts`의 `paymentRequiredReason`). 실세션에서 xAI가 다른 말을 보내면 안내는
  "사용량 소진"이 아니라 "402로 거절"로 물러난다.

## 18. 읽기 명령 — `usage`·`du`·`worktree gc --dry-run`·`sessions` (2026-11-29, 1.0.92)

**조건.** win32, 쿼터 0이다.
- 버릴 홈에 합성 세션을 두고, GROK_*·XAI_* 변수를 모두 뺐다.
- grok의 API 주소 둘은 모든 요청을 기록하고 404로 답하는 루프백으로 돌렸다.
- 이 머신의 실제 세션 둘(Grok 반증 실행)을 원래의 인코딩된 폴더 이름 그대로 시드로 복사했다.
- 실제 홈에서는 둘만 돌렸다: `du --json`과 `sessions list -n 3 --all`.
- 모든 경우에 끝난 뒤 남은 grok 프로세스는 0이었고, 모델 경로를 부른 명령은 없다.

전체 표와 결정은 `docs/specs/2026-11-29-read-tools-design.md`이고, 원문은 `mcp-server/test/read-tools-fixtures.ts`에 있다.

- **`usage <SESSION_ID> [TURN]`.** 세션의 토큰을 JSON으로 찍는다. 요청은 0이다.
  - 모양: `sessionId`·`updatedAt`·`session`(`inputTokens`·`outputTokens`·`cachedReadTokens`·`cacheCreationTokens`·
    `reasoningTokens`·`totalTokens`·`modelCalls`·`costUsdTicks`·`turnCount`·`primaryModelId`·`modelUsage`)·`turns`(턴마다 같은 필드와
    `turnNumber`·`endedAt`). 턴을 주면 `turns`에 그 턴 하나다.
  - `--json`은 요금제 한도용이다. 세션 id와 함께 쓰면 exit 2("cannot be used with '--json'")이고, 세션 id 없이 쓰면 요금제의 사용량
    한도를 찍는다("needs Grok's background service" — 재지 않았다).
  - 없는 세션은 exit 1("Error: Session '…' not found."), 없는 턴도 exit 1("Error: Turn N not found in session '…'.")이다.
  - `usage -- <id>`도 같다. 토큰 함정은 §2의 "합산 함정 3개"다.
- **`du --json`.** JSON `schema_version` 3을 찍는다. 요청은 0이다. 키: `grok_home`·`total_bytes`·`top_level_dirs`(`name`·`bytes`)·
  `root_files_bytes`·`worktrees`·`registry`·`registry_path`·`unclassified_reason`("grok has no grove daemon client on this platform") 등.
  `--clean`·`--clean-orphaned`는 Grove 데몬에 정리를 요청하고, `--yes`는 되돌릴 수 없는 정리를 확인한다.
- **`worktree gc --dry-run [--max-age <기간>]`.** 글을 찍는다: "Dry run: no changes made." 뒤에 "GC report:"와 "Dead records removed: N"·
  "Expired worktrees removed: N"·"Skipped (guarded): N".
  - `--max-age` 없이는 아무것도 만료되지 않는다(도움말).
  - 기간에는 단위가 있어야 한다 — `7d`·`12h`는 되고, `7`은 exit 1("invalid duration: 7 (expected e.g. 7d, 24h, 30m, 60s)")이다.
  - 시작 때 GET 넷을 보낸다: `/v1/settings` 둘, `/v1/bundle/archive`, `/v1/subagents/bundle`. 단위 없는 기간으로 실패할 때도 그 전에
    나간다. `-f`/`--force`는 보호 장치(살아 있는 프로세스·열린 세션·보호 경로)를 건너뛴다.
- **`sessions list [-n N] [--all]`·`sessions search [-n N] <QUERY>`.** 표나 목록을 글로 찍고, `--json`은 없다.
  - list: "(no label)" 줄, 머리 "SESSION ID CREATED UPDATED SOURCE SUMMARY", 그리고 세션마다 UUID로 시작하는 줄. 기본은 현재 폴더의
    세션만이고, `--all`은 모든 폴더다. `-n 0`은 "No sessions found."이다.
  - search: 항목마다 "<UUID> (score: …)  <날짜>" 줄과 들여 쓴 요약·발췌 줄, 끝에 "Total: N". 현재 폴더만 찾고, `--all`이 없다.
  - `--` 뒤의 검색어는 `-`로 시작해도 검색어다. `--` 없는 `-STATIC`은 exit 2다(clap이 `-S`를 플래그로 읽는다).
  - 둘 다 클라우드 세션을 묻는 GET 하나를 보낸다.
    - list는 `/v1/sessions/search?limit=100`, search는 `/v1/sessions/search?limit=100&query=<검색어>`다. 검색어가 xAI API로 간다. `-n`과
      상관없이 `limit=100`이다.
    - 세션이 있으면 `authorization` 헤더가 붙고, `auth.json`이 없으면(로그아웃) 붙지 않는다.
    - 실패하면 stderr에 "warning: couldn't list cloud sessions: …"(search는 "warning: remote session search failed: …")를 남기고 exit 0으로
      로컬 세션을 찍는다. 실제 홈에서는 경고 없이 같은 표였다.
  - search의 "Total: N"은 시드 둘을 한 폴더에 둔 `-n 1`·`-n 5`에서 모두 1이었다(찾은 것이 하나뿐이었다). 그래서 보여 준 수인지 모든
    일치인지는 가르지 못했다.
  - gc는 로그아웃이면 요청을 하나도 보내지 않았다.
- **래퍼가 쓰는 곳.** v0.2.58의 `grok_build_usage`(`session_id`), `grok_build_worktree`(`grok_du`·`grok_gc_preview`),
  `grok_build_sessions`(`read-tools.ts`).
- **거절된 세션.** 로그인 경로(§7 E)는 시작 때의 모델 카탈로그 요청에서 시작되는데, 이 명령들은 `/v1/models`를 묻지 않았다.
  - 읽기의 그 요청에 401로 답해도(`/v1/sessions/search`, gc는 `/v1/settings`) 셋 다 로그인을 시작하지 않았다. `auth.json`은
    그대로였고 exit 0이었다(A68 정지를 건 채 잼).
  - 모든 요청에 401로 답해도, 그리고 `auth.json`이 없어도(로그아웃) 네 명령(`usage`·`du`·gc·sessions) 모두 로그인을 시작하지 않았고
    exit 0이었다. 모두-401의 gc는 GET 셋(설정 둘·번들 하나)에서 멈췄다.
  - sessions는 stderr에 "…: Your auth token is invalid or expired. Run `grok login` to re-authenticate."를 남기고 로컬 세션을 찍었다.
  - gc는 같은 보고를 찍었다.

## 19. 위임 옵션 — `--disable-web-search`·`--json-schema`·`--fork-session` (2026-11-29)

잔여 계획 2차 순서 6번의 "잴 것"이다(설계 `docs/specs/2026-11-29-delegate-options-design.md`, 래퍼 대응 v0.2.60).

**방법 (쿼터 0).** grok을 직접 띄웠다. 버릴 `GROK_HOME`에 합성 세션과, 자체 가짜 키를 가진 가짜 모델(`[models] default = "mock"`,
`[model.mock]`의 `api_backend = "chat_completions"`, 루프백 `/v1` — 요청 본문을 그대로 적고 대본대로 답하거나 도구 호출을 강제한다)을 두고, grok의
API 주소 둘은 모두 404로 답하는 루프백으로 돌렸다(A68 함정). 1.0.92와, x.ai의 배포 경로(`https://x.ai/cli/grok-<버전>-windows-x86_64.exe`)에서
버릴 폴더로 받은 1.0.13·1.0.30. 세 플래그는 세 버전의 도움말에 모두 있고, 아래는 세 버전에서 같았다(도구 수만 1.0.13 25개, 나머지 26개).

- **`--disable-web-search`.** 모델에 제시되는 도구에서 `web_search` 하나가 빠진다. 이름이 `web_fetch`인 도구는 어느 버전의 목록에도 없다.
  가짜 모델이 `web_search` 호출을 강제하면: 플래그 없이는 grok이 실행해 Responses API(`POST /v1/responses`)로 요청을 하나 더 보냈고(루프백이라
  404 — "*Tool `web_search` failed: Responses API returned 404*"), 플래그가 있으면 "*Failed to parse arguments for tool `web_search`: Tool not found:
  web_search*"로 거부하고 그 요청을 보내지 않았다. `search_tool`·`use_tool`(사용자가 설정한 MCP 서버의 도구)은 그대로다.
- **`--json-schema <S>`.** 주 턴 요청에 `response_format: {type: "json_schema", json_schema: {name: "structured_output", schema: S, strict: true}}`가
  실린다(도구는 그대로 제시). 봉투: 맞는 답이면 `structuredOutput: <객체>`; JSON이 아니면 `structuredOutput: null`·`structuredOutputError: "model output
  was not valid JSON: …"`; 스키마에 어긋나면 `"output does not match the required schema: …"`(1.0.92). 어느 쪽이든 다시 묻지 않는다 — 모델 호출 1,
  exit 0, `end_turn`. `text`는 모델의 글 그대로다.
- **`--fork-session`.** `--resume <id> --fork-session`은 새 id로 돌고 원래 세션 폴더의 파일은 sha256까지 그대로다(1.0.92에서 파일 16개). 포크의 주 턴은
  원래 대화(메시지 일곱)를 이어 보냈다. `--session-id <uuid>`를 곁에 주면 grok이 그 id를 포크의 id로 쓰고 그 이름의 폴더를 만든다. 다른 `--cwd`를
  주어도 포크는 원래 세션의 폴더에서 돈다(봉투의 `cwd`). 포크 없는 `--resume` + `--session-id`는 exit 1 — "*--session-id can only be used with
  --continue or --resume if --fork-session is also specified.*" `--continue --fork-session --session-id <uuid>`(1.0.92)도 그 id로 돌았고, 이어받은 대화를
  보냈으며, 포크 폴더는 이어받은 세션과 같은 작업 폴더 키 아래에 생겼고, 이어받은 세션의 파일은 그대로였다 — 래퍼가 continue 뒤 새 id로 세션의 폴더를
  찾아도(`resolveSessionCwd`) 같은 폴더가 나온다(v0.2.60 머지 전 Grok 반증이 남긴 질문).

**실세션 3턴 (1.0.92, 배포 번들 — 빌드한 v0.2.60 후보, 버릴 git 저장소).**
1. `grok_build_verify`("hello.txt에 ok"): `completed`·`filesChanged: ["hello.txt"]`·`committed: false`, `structuredOutput`이 스키마 모양(체크리스트 둘 —
   `pass`·`not_run`, 위험 없음). ⚠️ 스키마 아래 모델의 **모든** 메시지가 JSON이었다 — 봉투의 `text`에 진행 메모 둘(도구 호출 앞)과 마지막 답, JSON
   셋이 빈 줄로 이어져 있었고 `structuredOutput`은 마지막 것이었다(102,977 토큰, 4턴). 래퍼가 `summary`를 그 글 대신 마지막 답을 펼친 글로 두는 이유다.
2. `grok_build_delegate` + `disable_web_search`("웹을 한 번 검색하라, 못 하면 NO_WEB"): `completed`, 답은 NO_WEB. 세션의 `tool_definitions.json`은 도구 25개,
   `web_search` 없음; 대화 기록에 `web_search`는 0번. 모델은 `search_tool`("web search")을 불렀고, 그것은 이 머신의 사용자 MCP 도구(웹 검색이 아닌 것)를
   돌려줬다 — MCP 경로가 그대로라는 실세션의 확인이다(48,452 토큰).
3. 1의 세션을 `fork_session: true`로 이어 한 턴: 새 `sessionId`(래퍼가 만든 v4 id 그대로), 앞선 대화를 기억했고("hello.txt"), 원래 세션 폴더의 파일 18개는
   sha256까지 그대로였다. 포크 폴더는 원래 세션과 같은 작업 폴더 키 아래에 생겼다(27,691 토큰).

**포크의 기록과 떼어 둔 프롬프트(A59, 1.0.92 — 실세션 포크의 파일, 그리고 쿼터 0).** 포크의 `chat_history.jsonl`은 원래 세션의 기록 **전체**로 시작한다 —
실세션 포크에서 앞의 63,433바이트가 원래 파일 전체와 바이트까지 같았다(그 `prompt_index: 0` 턴 포함). 그 뒤에 "*This session was forked from another
session.*" 안내와 이 실행의 턴이 **다음** `prompt_index`(1)로 온다(`rewind_points.jsonl`도 1). 120 KB 프롬프트(`--prompt-file`)로 만든 원래 세션에는
`prompts/prompt_0.txt`가 생겼지만 포크 폴더에는 `prompts/`가 복사되지 않았다. 포크 자신의 120 KB 프롬프트는 원래가 짧든 길든 `prompts/prompt_1.txt`로
쓰였다. 원래 세션의 파일은 그대로였다. 그래서 래퍼(v0.2.60)는 포크 폴더를 resume처럼 읽는다 — 프롬프트 파일 목록은 비어 있고, 기록은 원래 기록의 크기부터
읽는다. 첫 구현은 래퍼가 만든 id라 새 세션으로 보아 복사된 턴 0을 이 실행의 것으로 읽었다(v0.2.60 머지 전 리뷰의 MAJOR).

재지 않은 것: 1.0.13·1.0.30의 스키마 위반 문구; 1.0.13·1.0.30에서 포크와 떼어 둔 프롬프트; 사용자 MCP 서버의 웹 도구.

## 20. 스트리밍 출력 형식 — `streaming-json`·`streaming-messages-json` (2026-11-29, 1.0.92)

잔여 계획 2차 순서 7번(실시간 진행)의 "잴 것"이다. 방법은 §19와 같다(쿼터 0 — 가짜 모델·합성 세션·404 루프백). 가짜 모델은 주 턴에 `list_dir` 호출 하나를 강제하고
답마다 1.5초 기다린 뒤 "ok"로 끝냈고, 하네스는 stdout 조각이 도착한 시각을 적었다. 래퍼는 지금 쓰지 않는다 — 위임은 `--output-format json`이다(§2).

| 형식 | 줄 | 도착 | 줄의 종류(순서대로) |
|---|---|---|---|
| `streaming-json` | 11 | 조각 11개, 5.0초 → 8.6초(전체 8.7초) | `available_commands` 셋, `usage`, `tool_call`, `tool_call_update` 둘, `text`, `available_commands`, `usage`, `end` |
| `streaming-messages-json` | 5 | 조각 4개, 2.9초 → 5.1초 | `system`(subtype `init` — `session_id`·`model`·`cwd`), `assistant`(`tool_use`), `user`(`tool_result`), `assistant`, `result` |
| `streaming-messages-json` + `--include-partial-messages` | 17 | 조각 5개, 2.8초 → 4.7초 | 위에 `stream_event`(`message_start`·`content_block_start` 같은 델타) 열둘이 더해진다 |

- 두 형식 모두 줄을 최종 결과 **전에** 차례로 보낸다 — 기능 보강 할 일 문서의 "최종 결과 전에 줄이 오지 않으면 버린다"에 걸리지 않는다.
- `streaming-json`의 마지막 `end` 줄은 `stopReason`·`sessionId`·`requestId`·`cwd`·`usage`를 싣는다(봉투의 `text`는 `text` 줄들에 있다).
  `streaming-messages-json`의 마지막 `result` 줄은 `subtype`·`is_error`·`num_turns`·`result`(답의 글)·`stop_reason`·`usage`를 싣는다.
- 재지 않은 것: 실모델에서의 줄의 수와 간격, `--json-schema`와의 조합, 1.0.92보다 옛 grok, 줄이 아주 긴 도구 결과. 진행을 사용자가 볼 경로(Claude Code 쪽)는
  기능 보강 할 일 문서의 "실시간 진행"이 원천이다.

## 21. `grok mcp login` — 1.0.104에 생긴 MCP 서버 브라우저 로그인 (2026-12-07)

> win32, grok 1.0.104(c886b8920efa), 기본 브라우저 Chrome. 버릴 `HOME`·`USERPROFILE`·`GROK_HOME`·`APPDATA`·`LOCALAPPDATA`
> (`throwawayHomeEnv`), xAI 세션 없음(쿼터 0). 루프백에 가짜 MCP + OAuth 서버를 띄워 모든 요청을 적었다. `/mcp`는 401과
> `WWW-Authenticate: Bearer resource_metadata=…`로 답했고, 보호 자원·인가 서버 메타데이터를 내고 동적 등록을 받았다.
> `grok mcp add <이름> http://127.0.0.1:<포트>/mcp`로 버릴 홈에 등록한 뒤 배포 번들(`.claude/tools/mcpcall.mjs`)의 `grok_cli`로 불렀다.
> 정리는 이 실행의 표식(서버 이름·client_id에 넣은 nonce)을 제 명령줄에 가진 `grok.exe`·`chrome.exe`의 트리만 멈췄다.

`grok mcp login [OPTIONS] <NAME>` — *"Sign in to an MCP server in the browser"*. 같은 판에 `mcp list-tools <NAME>`
(*"List the tools of an MCP server and their argument names"*)도 생겼다.

- **사람을 기다린다.** v0.2.60 번들의 `grok_cli {args:["mcp","login",<이름>], timeout_ms:20000}`은 grok을 spawn했다. grok은 1.2초에
  보호 자원·인가 서버 메타데이터를 읽고 `/register`로 등록했다(`client_name: "Grok"`, `redirect_uri`는 루프백의 `/callback`). stderr에
  "*Open this URL to sign in to MCP '<이름>':*"과 인가 URL을 찍고 **Chrome을 제 자식으로** 그 URL로 열었다. 1~2초 간격으로 훑은 프로세스에서
  2.7초에 보였고, 7.8초에 그 Chrome이 `/authorize`를 요청했다(시간은 하네스 시작부터). 그 뒤로는 콜백을 기다리며 아무것도 보내지 않았다. 호출은 20초 상한에서 `status: "timeout"`,
  `exitCode: null`로 끝났고, `stderrTail`에는 grok이 죽어 콜백을 받을 수 없게 된 URL만 남았다.
- **브라우저가 호출보다 오래 산다.** 호출이 끝났을 때 grok이 연 Chrome(주 프로세스와 crashpad)이 살아 있었다. win32의 시간 제한은 grok만
  죽이기 때문이다(CLAUDE.md Gotchas의 `killTree`). 버릴 홈이 아니면 그 창은 사용자의 브라우저에 열린다 — 재지 않았다.
- **같은 서버에 대한 다른 `mcp` 명령은 브라우저를 열지 않았다.** `mcp list-tools <이름>`은 메타데이터를 읽은 뒤 "*MCP '<이름>' requires
  authentication. Please run: grok mcp login <이름>. …*"로 exit 1(4.5초)이었다. `mcp doctor`는 "*handshake failed (… Auth required …)*"를
  보고하고 끝났고(`/authorize` 요청 없음), `mcp list`는 요청 없이 exit 0이었다.
- **`mcp` 뒤에 오는 플래그.** `completions bash`에 따르면 `mcp`와 `mcp login`은 `--debug`·`--debug-file`·`--leader-socket` 외에 숨은 전역
  플래그 `--api-key`·`--auth-token`·`--min-version`·`--statsig-overrides`·`--disable-indexing`·`--show-thinking`을 받는다. `mcp`의 하위 명령
  이름에는 별칭이 없다.
- **플러그인에서의 분류.** 최상위 분류로는 `mcp`(`KNOWN_SUBCOMMANDS`)를 물려받아 통과했다. 사람을 기다리고, 호출보다 오래 사는 것을 남기고,
  계정에 로그인하므로 A29의 기준으로는 거부할 쪽이다. 래퍼는 `mcp` 뒤의 위치 인자 어디에 있는 `login`이든 spawn 없이 거부한다(A87, `docs/04` §5).
  같은 페이로드를 고친 번들로 다시 보내니 0.7초(하네스 시작부터)에 `blocked`였고, 가짜 서버가 받은 요청과 표식을 가진 프로세스가 둘 다 0이었다.
- 재지 않은 것: 버릴 홈이 아닌 실제 브라우저 프로필에서의 동작, 사람이 로그인을 끝까지 마친 경우, 인증이 필요한 MCP 서버를 둔 채의 헤드리스
  위임(`-p`)이 브라우저를 여는지.

## 22. HTTP 429 — xAI가 요청 한도·용량 초과로 거절한 턴 (2026-12-21, 1.0.116)

**실제 사례.** 2026-12-21에 이 머신의 실제 구독 위임 둘(Grok 상담 — 세션의 MCP, grok 1.0.116, win32)이 이렇게 끝났다.
- grok 자신의 로그(`<GROK_HOME>/logs/unified.jsonl`)는 그 거절을 `turn.terminal_failure`로 적었다: `"error_type":"rate_limited"`,
  `"status_code":429`, 메시지 `API error (status 429 Too Many Requests): resource-exhausted: The model is currently at capacity due to high
  demand. Please try again in a few minutes, or use a higher service tier for priority processing: https://docs.x.ai/developers/advanced-api-usage/priority-processing`.
  그 앞의 `shell.turn.inference_retry`(`"kind":"rate_limited"`, `"max_retries":15`)는 첫 위임에 하나, 둘째 위임에 셋이었다.
- grok이 **찍은** 것(오류 봉투와 stderr)은 xAI의 코드와 말을 남기되 상태 코드는 없었고, 말의 가운데를 `f...e`로 잘랐다:
  `resource-exhausted: The model is currently at capacity due to high demand. Please try again in a f...e tier for priority processing: https://…`.
  래퍼(v0.2.62까지)는 그것을 `grok_error`의 `message`로 그대로 냈다.

**쿼터 0 재현(같은 날).** win32, grok 1.0.116, 버릴 홈의 합성 세션. grok의 API 주소 둘(`GROK_CLI_CHAT_PROXY_BASE_URL`·
`GROK_XAI_API_BASE_URL`)을 루프백으로 돌렸고, 루프백은 주 턴(`POST /v1/responses`)만 429로, 나머지는 404로 답했다(§17과 같은 방법).
- 위임의 argv(`--always-approve --cwd … --single … --output-format json`): exit 1. stdout은 오류 봉투 `{"type":"error","message":<말>,"cwd":…}`
  하나이고, stderr는 `Error: <말>`이다. `-p`(출력 형식 없음)는 stdout이 비고 stderr만 같다. 주 턴은 네 번 나갔다(약 2초 안에).
- **본문이 말이 되는 법.** 402(§17)의 `Internal error: {… "http_status": 402}` 블록과 달리, 429의 말에는 상태 코드가 없다.
  - `{"code":"resource-exhausted","error":"The model is currently at capacity …"}` → `resource-exhausted: <말>`. 실제 사례와 글자까지 같다 —
    `f...e` 잘림도 grok이 한 것이다. `retry-after: 1` 헤더를 붙여도 출력은 같았다.
  - JSON이 아닌 본문 → grok 자신의 말 `Request failed (HTTP 429).`
  - `{"error":"Too many requests"}` → `Too many requests`. 429라는 표시가 없다.
- **대조.** 모두 404로 답하면 같은 모양에 `Internal error: {… "API error (status 404 Not Found): not found", "http_status": 404}`가 든다.
- **래퍼가 읽는 곳(v0.2.63).** 실패한 실행의 오류 봉투 문장과 stderr에서 줄 머리(grok의 `Error: ` 뒤도 — stderr가 그렇게 싣는다)의 `resource-exhausted:`(대소문자 무관)와
  `Request failed (HTTP 429)`, 그리고 grok의 상태 줄 `API error (status 429 …)`·`"http_status": 429`를 읽어 `rateLimited`로 알린다
  (`delegate.ts`의 `rateLimitedReason`). 뒤의 둘은 1.0.116이 429에 찍지 않았다 — 402·404를 찍는 모양이라 함께 읽는다. 말만 있는 본문은 알아보지
  못한다. grok의 로그는 상태를 적지만 래퍼는 분류에 그 로그를 쓰지 않는다(그 로그는 계약이 아니다 — `sign-in-watch.ts`가 기대는 한 줄 밖은).
- 재지 않은 것: xAI가 실제로 `{"error":…}`만 보내는 429(요청 수 한도 등), 다른 버전의 출력 모양, grok이 다시 보내는 횟수와 간격이 본문·헤더에 따라
  달라지는지.

## 23. 세션 기록 `updates.jsonl` — 한 실행이 한 일 (2026-12-21, 1.0.116)

grok의 **내부 형식**이다 — 문서화된 계약이 아니고, CLI가 스스로 업데이트되면 바뀔 수 있다. 래퍼(v0.2.64, `session-record.ts`)는 아래 모양만
알아보고, 모르는 것은 "읽지 못했다"로 친다(추측하지 않는다). 쓰는 곳은 `docs/04` "세션 기록에서 읽는 것".

**스캔(읽기 전용).** 이 머신의 로컬 세션 407개, 60,090줄(`<GROK_HOME>/sessions/<인코딩된 cwd>/<id>/updates.jsonl`; 스캔 시점 grok 1.0.116).
- **줄.** 한 줄에 JSON 하나: `{ timestamp, timestamp_us, method, params: { sessionId, update: { sessionUpdate, … } } }`. `method`는
  `session/update` 또는 `_x.ai/session/update`. 줄끝은 LF다(래퍼는 CR도 떼어 낸다).
- **도구 호출.** `sessionUpdate: "tool_call"` 줄이 `toolCallId`·`title`·`rawInput`과 `_meta["x.ai/tool"]`(`{ name, kind, read_only }`)을
  싣고, 같은 id의 `tool_call_update` 줄이 `status`(`completed`·`failed`)·`rawOutput`·`locations`를, 때로 `rawInput`·`_meta`도 싣는다.
  백엔드 웹 검색의 `tool_call`에는 `x.ai/tool` 메타가 없다.
- **파일 쓰기.** 쓰기 도구는 `write`(`kind: "write"`)와 `search_replace`(`kind: "edit"`), 둘 다 `read_only: false`다(래퍼는 종류로 가리고
  명시된 `read_only: true`만 뺀다 — 표시가 빠진 grok에서 쓰기를 "없음"으로 읽지 않으려고). `rawInput.file_path`는
  235건 모두 절대 경로였다. 파일 쓰기로 적히지 않는 것: `run_terminal_command`(`kind: "execute"`), MCP 도구 `use_tool`, 하위 에이전트
  `spawn_subagent`(`kind: "task"`) — 그것들이 쓴 파일은 이 기록으로 알 수 없다.
- **이미지.** `image_gen`의 `rawOutput`은 `{ type: "ImageGen", path, filename, session_folder: "images" }`다(`allow_media` 실행의 결과는
  이것을 `mediaFiles`로 싣는다 — §24).
- **메시지·추론.** `agent_message_chunk`·`agent_thought_chunk`는 이 스캔에서 한 줄이 한 조각 전체였다 — 같은 종류가 잇달아 온 줄은 0이었다.
  래퍼는 잇단 같은 종류를 이어 붙이고, 다른 줄이 끼면 새 조각으로 친다.

**한 실행의 부분.** grok은 기록에 덧붙이기만 했다. 새 세션(`--session-id`)은 실행 동안 파일을 만들고, resume은 기존 파일 끝에 덧붙인다.
- **포크(쿼터 0, 가짜 모델·버릴 홈).** `--resume <id> --fork-session`의 새 기록은 원래 기록의 줄을 포크의 id로 바꿔 쓴 사본으로 시작한다 —
  id 길이가 같아 바이트 길이도 같았다(1,913 = 1,913). 그래서 포크의 부분은 원래 기록의 크기에서 시작한다(A59가 `chat_history.jsonl`을
  읽는 것과 같다 — §19).
- **continue**는 어느 세션에 붙을지 실행 뒤에야 알아 래퍼가 읽지 않는다.

**잰 결과.** v0.2.63 번들은 git 밖 verify의 timeout에 `filesChanged: []`와 "범위를 줄이거나 timeout_ms를 늘려"만 돌려줬다(가짜 모델 —
grok은 notes.md를 썼다). 고친 번들은 같은 실행에 `partial`(도구 호출 2, 마지막 메시지, 추론의 끝)과 `filesWritten`(notes.md)을 돌려줬고,
git 저장소 안에서도 같았다(`filesChanged`에도 notes.md). 실제 timeout 92건(세션 id가 남은 것 전부)을 그 실행의 시간 창까지 자른 기록으로
재생하니 모두 읽혔고(예외 0, 최대 38.5 ms), 도구 호출 수는 92건 모두 원시 줄의 `"sessionUpdate":"tool_call"` 수와 같았다. 실세션 verify
하나(git 밖, verdict.md를 쓰라는 요청)는 `filesChanged: []`·`filesWritten: [verdict.md]`였다.
- 재지 않은 것: 1.0.116이 아닌 버전의 모양, 덧붙은 부분이 32 MiB를 넘는 실행(래퍼는 읽지 않는다), 한 세션에 두 실행이 함께 덧붙일 때.

## 24. 미디어 도구 — `image_gen`·`image_edit`·`image_to_video`·`reference_to_video` (2026-12-21~22, 1.0.116)

grok 1.0.116은 위임에 미디어 도구 넷을 제시한다. 래퍼는 v0.2.66부터 그것을 기본으로 빼고(`--disallowed-tools`), `allow_media: true`일 때만
이미지 둘을 연다(설계 `docs/specs/2026-12-21-oversized-request-and-media-design.md` §6.5, 오너 승인). 아래는 모두 1.0.116, win32에서 쟀다.

**권한 동작(쿼터 0 — 합성 세션, 버릴 홈, 가짜 모델이 `image_gen` 호출을 지시; 설계 §1.2).**
- 일반 위임(`--always-approve`): 넷 모두 제시되고(27개 중 4개) 허가·실행된다. 합성 세션의 `image_gen`은 "*No API key is set for <base>, so the
  request wasn't sent*"로 실패한다 — 요청을 보내지 않는다.
- plan(`--permission-mode plan`과 §6의 거부 규칙): 넷 모두 제시되고(23개 중 4개) "*Denied by permission policy: deny rule on edit*"로
  거부된다 — 실행되지 않는다.
- `--disallowed-tools`로 뺀 도구는 제시되지 않고, 모델이 이름으로 부르면 "*Failed to parse arguments for tool `image_gen`: Tool not found:
  image_gen*"으로 끝난다. 영상 둘만 빼도 세션은 정상으로 시작한다(A60의 예약 도구 묶음 같은 연동은 보이지 않았다).
- 같은 플래그를 두 번 주면 목록이 합쳐졌다. 래퍼는 이것에 기대지 않는다 — plan은 A60의 넷과 미디어 넷을 **한 인자**로 넘긴다(`delegate.ts`의
  `disallowedToolsArgs`): 마지막 것만 지키는 grok이라면 예약 도구가 plan에 돌아오기 때문이다.
- 미디어 넷의 정의는 plan 요청 하나에서 9.7 KB였다(42,929 B → 33,268 B).

**배포 번들로 다시 잼(`npm run probe:media`, 2026-12-22, 쿼터 0).** 프로브는 `.claude/tools/mcpcall.mjs`로 번들의 delegate·verify·plan을
몰고, 가짜 모델이 첫 턴에 `image_gen`을 지시한다.

| 번들 | delegate·verify | plan | `allow_media` delegate·verify |
|---|---|---|---|
| v0.2.64 | 미디어 넷 제시, `image_gen` 실행 시도 | 넷 제시, 거부 | 스키마가 거절("Unrecognized key") |
| v0.2.66 | 미디어 0개(23개 제시), Tool not found | 미디어·예약 도구 0개(19개 제시), Tool not found | `image_gen`·`image_edit`만(25개 제시), 실행 시도, `mediaFiles: []` |

**구독 실이미지(실제 쿼터, env에 API 키 없음).**
- 설계 §1.2의 1장(2026-12-21, 래퍼 밖): 성공, 생성 5초·전체 17초·48,669 토큰, 파일은 세션 폴더의 `images/probe.jpg`, `filesChanged`는 비었다.
- 2026-12-22, v0.2.66 번들(`allow_media: true`, git 밖 빈 폴더): `completed`, `billing: "subscription"`, 24초, 79,250 토큰(캐시 읽기 51,968),
  `mediaFiles`의 `path`가 `<GROK_HOME>\sessions\<인코딩된 cwd>\<id>\images\probe-media.jpg`, `sessionPath`가 `images/probe-media.jpg`였고 그 경로에
  68,236바이트 JPEG(빨간 원)가 있었다. `filesChanged`·`filesWritten`은 비었다.
- 주간 사용량에서 얼마가 차감됐는지는 이 머신에서 볼 수 없다(`docs/10` B3 — `grok usage`는 헤드리스로 플랜 사용량을 내주지 않는다, §16).

**`--max-turns`(쿼터 0, 가짜 모델 — 설계 §1.1).** 한도에서 멈추면 exit 1, `stopReason: "max_turn_requests"`, 그때까지 모든 턴의 텍스트가
`result`에 담긴다. 래퍼는 그 텍스트를 `grok_error`의 `message`로 전한다.

- 재지 않은 것: 이미지 도구가 어느 자격증명을 쓰는지(`config.toml`에 모델 키가 있을 때 — 래퍼는 `billingCaveat` 옆에서 그렇게 말한다),
  `image_edit`의 실제 실행, 1.0.116이 아닌 버전의 이름·동작. 이름이 바뀌어도 grok은 모르는 이름을 거절하지 않으므로(A60) `npm run probe:media`가
  잡는다.
