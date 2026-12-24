# 완료 게이트가 건너뛰던 파일 검사 (nereus 0.39.1)

## 결함과 수정
- 비ASCII 경로: `ls-files` 를 `-z` 로 읽고 `core.quotepath=false` 로 diff 헤더 인용을 끈다.
- NUL 이 든 staged·커밋 소스: git 이 바이너리로 본 파일 중 알려진 바이너리 확장자가 아닌 것은 `--text` 로 본문을 받는다.
- 200,000자 초과 미추적 파일: 검사한다. 파일당 10MB·합계 50MB 를 넘으면 `unscanned` 로 차단한다.
- git 출력이 1MB 에서 잘리던 것: 버퍼를 256MB 로 늘리고 실패하면 `unscanned` 로 차단한다.

- 리뷰에서 나온 것: git 실패·읽기 실패를 `unscanned` 로 차단, 저장소 루트 기준 실행, 인용되는 파일명 차단, rename 한 NUL 소스는 바뀐 줄만 검사.

## Non-Goals
검사 정규식 변경. 미추적 중첩 git 저장소의 내용. 추적 diff 전체의 합계 상한.
