# 영상 렌더 후 자기검토에 검수 항목 추가 (nereus 0.39.0)

## Goals
- `nereus:montage` 의 렌더 후 자기검토를 확인 가능한 절차로 만든다: 무음·휴대폰 폭 보기, 늘어지는 구간 점검, 내보낸 파일 직접 검사.
- ffmpeg/ffprobe 만 쓴다. 새 의존성 없음.

## 출처
Leonxlnx/cinetic (MIT), commit 3f7836b6b7b49f09c4b9768d8930b1ca8004164b 의 검수 방법만 참고. 스킬·스크립트·플러그인은 가져오지 않고 문장은 새로 썼다. NOTICE·LICENSES 표기. (오너 결정, 아이템 927)

## Non-Goals
cinetic 도입, 자동 판정 스크립트, 점수·임계값 게이트, 완료 게이트 변경.
