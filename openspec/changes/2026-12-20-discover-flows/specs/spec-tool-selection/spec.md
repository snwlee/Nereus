## ADDED Requirements

### Requirement: 기존 프로젝트 흐름 후보
spec SHALL 진입점과 라우트 및 테스트의 위치와 검증 공백을 보고하고 선택된 흐름만 등록한다.

#### Scenario: 선택 재실행
- **WHEN** 같은 후보를 같은 작업 문서에 두 번 등록하면
- **THEN** 기존 내용은 보존되고 미완료 [flow] 하나만 추가된다.
