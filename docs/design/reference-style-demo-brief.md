# Direction 브리프 · 디자인 리뷰 상태

Nereus로 앱 화면을 만드는 개발자가 방향 리뷰와 화면 리뷰의 진행 상태를 확인하고, 다음 리뷰에 필요한 자료를 찾는 패널이다. 어두운 녹색 바탕에서 32/40px 굵은 제목, 16/24px 굵은 단계 이름, 16/24px 상태 순으로 읽는다. 현재 단계는 보라색 굵은 글자와 ‘확인 대기’ 문구로, 다음 단계는 중립색 보통 글자와 ‘구현 후 진행’ 문구로 표시한다. 패널과 행에 24px 여백을 두고, 행 안의 이름과 상태 사이를 최소 8px 띄운다. 공간이 좁아지면 상태를 다음 줄로 보내고 두 단계는 1px 선으로 구분한다.

직접 만든 시간표 레퍼런스에서 캡처 색상을 측정하고 글자 크기와 간격을 추정했다. 원본의 상호작용과 모션은 미관찰이다. 예제에서는 포커스와 정보 펼침을 새로 설계했다. [스타일 규칙과 근거](reference-style-demo-reference-style.md)

![배율 1로 캡처한 온실 관람 시간표](reference-style-demo-source.png)

편집할 [HTML 예제](reference-style-demo-reference-example.html)의 `:root`에 색상·타입·간격이 들어 있다.

‘리뷰에 필요한 자료’에서만 안내를 펼치고 접을 수 있다. Tab으로 포커스를 옮기면 2px 떨어진 3px 보라색 테두리가 나타난다. Enter와 Space로 토글하면 마커 방향이 바뀌고 안내가 나타나거나 숨겨진다. 정적 예제에는 데이터 로딩이나 오류 상태가 없다. shape에서 읽기 순서, 좁은 폭의 행 배치, 포커스 대비를 확인한다.

## 실행 근거

- 디자인 진입의 `page-kind.mjs`는 이 요청을 `app`, `default`로 분류했다. 레퍼런스를 뺀 같은 브리프에서도 동일한 빌더로 진행하고 추출을 건너뛰었다.
- `design-feedback.mjs prompt direction --brief docs/design/reference-style-demo-brief.md`가 이 브리프를 방향 프롬프트에 포함하는 것을 확인했다.
- Orca 기본 프로필에서 320·768·1440px 폭의 가로 넘침이 없었다. 320px에서 Tab으로 이동한 뒤 포커스 테두리가 표시됐고 Enter로 열고 Space로 닫혔다. [320px 펼침 화면](reference-style-demo-320.png)
