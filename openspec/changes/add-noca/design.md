## Decisions
v0.0.2 CLI를 인자 배열로 호출한다. dry-run은 오프라인이다. check와 run은 기존 Multipass VM과 OpenShell native 연결을 확인한다. Codex 런타임은 기본 도구 승인을 생략해 차단한다.
## Risks
NOCA는 실행 중 자체 기록을 만든다. 격리·보존 정책과 독점 사용을 사람이 먼저 확인한다. CLI의 연결 조회와 시작은 원자적이지 않다. 응답 유실 시 재시도 없이 상태를 확인한다.
