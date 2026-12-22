# 하네스 점검 결함 수정 (nereus 0.38.0, nereus-game 0.6.7)

## 결함과 수정
- PowerShell 호출이 PreToolUse 가드를 거치지 않았다. matcher 와 셸 판정에 PowerShell 을 넣고, `tools:["Bash"]` 규칙을 PowerShell 에도 적용한다. `Remove-Item` 계열의 루트·홈 재귀 삭제 규칙을 더한다. nereus-game 의 NDA 가드도 같다.
- 실패한 명령은 PostToolUse 가 아니라 PostToolUseFailure 로 온다. 이를 관찰해 "실패→통과" 신호를 살린다.
- 프롬프트에 섞인 하네스 주입문(Orca 안내, system-reminder, 자동 실행 프롬프트)을 떼고 교정·라우팅을 판정한다.
- 라우트에 `ignore` 를 둬 "예외 없이", "영상 요약" 같은 표현으로 발화하지 않게 한다.
- 설정 경로는 `claudeDir()` 하나로 구한다. `CLAUDE_CONFIG_DIR` 을 따른다.
- 트랜스크립트 폴더 이름은 영숫자가 아닌 글자를 모두 `-` 로 바꾼다.
- CI 의 두 스킬 스캐너를 별도 잡으로 나누고 SkillEvaluator 를 병렬로 돌린다. 실패를 숨기지 않고 경고로 낸다.
- 테스트가 `/r` 에 상태 파일을 남기지 않게 하고, 제한 시간을 20초로 늘린다.

## Non-Goals
SkillEvaluator 를 차단 게이트로 만드는 일(기존 지적 정리가 먼저다). 가드는 실수 방지용이며 보안 경계가 아니다.
