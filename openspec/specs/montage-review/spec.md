# montage-review Specification

## Purpose
영상을 전달하기 전에 내보낸 파일을 확인 가능한 절차로 검토한다. 방법은 Leonxlnx/cinetic(MIT)을 참고했다.

## Requirements

### Requirement: 렌더 후 자기검토는 확인 가능한 세 항목을 거쳐야 한다
<!-- id: montage-review.checks -->
<!-- entities: RenderReview -->
<!-- enforced: tests/skills/montage-render-review.test.ts -->

The system MUST satisfy the following. `nereus:montage` 의 렌더 후 자기검토는 (1) 소리 없이 휴대폰 폭에서 처음 약속·중간 근거·끝에 남는 것을 읽고,
(2) 화면 변화가 없는 긴 구간을 찾아 의도한 쉼인지 판단하고, (3) 내보낸 파일의 길이·디코드된 프레임 수·크기·색·오디오 유무·탐색 재생을 직접 검사해야 한다.
도구는 ffmpeg/ffprobe 만 쓴다.

#### Scenario: 기록
- **WHEN** 렌더가 끝나 검토한다
- **THEN** 세 항목의 관찰 결과가 남고, 하나라도 확인하지 못했으면 "완성"이라 하지 않는다
