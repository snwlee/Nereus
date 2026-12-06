## Why

레퍼런스가 포함된 디자인 요청에서 이미지와 추상적인 설명만 넘기면 색상 역할, 간격과 상태의 근거가 direction에 남지 않는다. 재사용 가능한 규칙과 새 컴포넌트로 적용 범위를 확인한다.

## What Changes

- 기존 디자인 진입과 스펙의 direction 준비에 명시적 레퍼런스용 선택 절차를 연결한다.
- 추출한 토큰, 근거, 새 컴포넌트를 담은 HTML 및 direction 브리프 예제를 제공한다.

## Capabilities

### Modified Capabilities

- `design-builders`에 direction 전 선택형 레퍼런스 절차를 추가한다.

## Impact

`nereus:design`과 `nereus:spec` 문서 및 `docs/design/`에 적용한다. 기존 빌더, critique, 라우터, 훅 및 런타임 의존성은 그대로 쓴다.
