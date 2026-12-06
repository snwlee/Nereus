# Direction 브리프 · 디자인 리뷰 상태

Nereus 사용자가 구현 전 방향 확인과 구현 후 화면 확인의 진행 상태를 빠르게 구분할 수 있는 패널이다. 어두운 녹색 바탕 위에 리뷰 단계를 차분하게 정리하고 보라색은 현재 상태와 키보드 포커스에만 쓴다. 시스템 글꼴에서 굵은 32/40px 제목과 보통 굵기의 16/24px 보조·본문을 조합한다. 8px·24px 간격과 얇은 구분선을 적용한다.

직접 만든 시간표 레퍼런스에서 캡처 색상을 측정하고 글자 크기와 간격을 추정했다. 원본의 상호작용과 모션은 미관찰이다. 예제에서는 포커스와 정보 펼침을 새로 설계했다. [스타일 규칙과 근거](reference-style-demo-reference-style.md)

![배율 1로 캡처한 온실 관람 시간표](reference-style-demo-source.png)

편집할 [HTML 예제](reference-style-demo-reference-example.html)의 `:root`에 색상·타입·간격이 들어 있다.

shape에서 제목과 상태의 읽기 순서, 좁은 폭의 행 배치, 포커스 대비를 확인한다.

## 실행 근거

- 디자인 진입의 `page-kind.mjs`는 이 요청을 `app`, `default`로 분류했다. 레퍼런스를 뺀 같은 브리프에서도 동일한 빌더로 진행하고 추출을 건너뛰었다.
- `design-feedback.mjs prompt direction --brief docs/design/reference-style-demo-brief.md`가 이 브리프를 방향 프롬프트에 포함하는 것을 확인했다.
- Orca 기본 프로필에서 320px 폭의 가로 넘침이 없었고, Tab으로 이동한 뒤 Enter로 열고 Space로 닫혔다. [320px 펼침 화면](reference-style-demo-320.png)
