## ADDED Requirements

### Requirement: 렌더 비평 뒤 조건이 맞을 때만 마지막 미세조정을 선택적으로 연다

오너가 렌더 비평 뒤에도 어색하다고 하거나 같은 지적이 2회 이상 반복되면 미세조정 절차를 안내해야 한다(MUST). 조건이 없으면 건너뛴다. 기존 direction·visual 게이트와 레퍼런스 추출 흐름은 바뀌지 않는다.

#### Scenario: DOM 화면
- **WHEN** 조건이 맞고 대상이 DOM 화면이다
- **THEN** impeccable live 의 변형별 조절값(최대 4개)과 화면 주석으로 조정하고, 수락값은 carbonize 로 소스에 굳힌다

#### Scenario: DOM 밖 결과물
- **WHEN** 대상이 three.js·canvas 등이다
- **THEN** 개발 서버 전용 임시 조절 패널로 값 2~6개를 노출하고, 확정값을 상수로 굳힌 뒤 패널을 프로덕션 빌드에서 제외한다
