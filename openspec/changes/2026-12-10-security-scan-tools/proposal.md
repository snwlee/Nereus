# 외부 보안 도구 2개 옵트인 경로 (security-scan-tools)

## Problem

nereus `security` 에이전트는 변경분만 본다. 사용자가 "저장소 전체를 한 번 훑어 달라"고 할 때 쓸 가벼운 스캐너가 없다(cloudflare security-audit 은 여러 시간짜리 6단계 감사다).
실행 중인 웹앱을 밖에서 점검하는 경로도 없다. 둘 다 이미 잘 만든 외부 도구가 있으니 만들지 않고 안내만 한다.

## Goals

- **0security**(0sec-labs/0security, MIT OR Apache-2.0): 사용자가 원할 때 저장소 전체 스캔. `0security scan <경로> --format json -o <파일>`.
  - strix 옆 옵트인 경로로 둔다. 결과는 security 판정 규칙(경계·결과 없으면 LOW, 배포 의존은 needs_validation)으로 다시 거른다.
  - 모델 키가 없으면 무료 패턴 스캐너 결과만 "not verified" 로 내고 종료 코드 2 — 그대로 미검증 단서로 다룬다.
  - 설치: 공식 문서의 `curl … | bash` 를 쓰지 않는다(`tests/skills/no-pipe-install.test.ts`). 릴리스 바이너리를 `gh release download` 로 받고 `gh attestation verify` + `checksums.txt` sha256 대조 후 PATH 에 둔다. Docker 이미지(`ghcr.io/0sec-labs/0security`)는 대안.
  - npm 의 `0security` 는 공식 게시본이 아니다(2026-12-10 레지스트리 404, 상류 코드에만 이름이 있다). 이름 선점 위험이 있으니 npm 으로 설치하지 않는다.
  - 모델 키는 CredStore 에 넣고 `creds_run` 으로 주입한다.
- **Claude-BugHunter**(elementalsouls/Claude-BugHunter, MIT, 85개 스킬): setup 외부 플러그인 안내에 옵트인으로 추가.
  - 설치 전 nereus:skill-audit(SkillSpector) 필수. 본인 소유·허가받은 대상의 웹앱 블랙박스 점검에만.
  - security 에이전트에는 한 줄 안내만. 공격 기법·페이로드는 Nereus 문서로 옮기지 않는다.
- **Decepticon**(BitterSecurity/Decepticon, Apache-2.0, Docker 로 띄우는 자율 레드팀 에이전트): 오너 결정(2026-12-10)으로 setup 외부 도구 안내에만 옵트인.
  - 넣는 것은 네 가지뿐: 링크, 한 줄 설명, 설치법, 범위 문구(본인 소유이거나 서면 허가받은 대상에만, 격리된 환경에서).
  - 공식 설치는 `curl … | bash`·`irm … | iex` 뿐이라 "받아서 → 전문을 읽고 → 실행" 으로 적는다.
  - security 에이전트·review 흐름에는 연결하지 않는다.

## Non-Goals

- 두 도구의 소스 vendoring, 실제 내려받기·실행 검증.
- 변경분 리뷰를 0security 로 바꾸는 것 — 지금처럼 security 에이전트가 한다.
- Decepticon 을 security 에이전트·review 흐름에 연결하는 것.

## Design

| 영역 | 변경 |
|---|---|
| `agents/security.md` | 필수 스킬 절에 0security 옵트인(저장소 전체 스캔·재판정·미검증) + BugHunter 한 줄 |
| `skills/setup/SKILL.md` §3 | 0security 설치(릴리스 바이너리 검증 절차, npm 금지, 키는 creds_run), Claude-BugHunter(skill-audit 선행, 범위 문구, 마켓플레이스 명령), Decepticon(링크·설명·받아서 읽고 실행·범위) |
| `skills/setup/scripts/detect.mjs` | 선택 도구 `0security` 한 줄(설치 명령은 `gh release download`) |
| `tests/skills/security-tools.test.ts` | 위 문구 고정 |
| 버전 | nereus 0.36.0 |

## Alternatives Considered

| 안 | 버린 이유 |
|---|---|
| 공식 `install.sh` 를 "받아서 → 읽고 → 실행" 으로 안내 | 가능하지만 스크립트가 ~/.0/bin 을 만들고 Foxguard 까지 받는다. 바이너리 하나를 직접 검증하는 쪽이 더 짧고 보이는 게 많다 |
| npm 전역 설치 | 레지스트리에 공식 패키지가 없다. 남이 선점하면 그대로 실행된다 |
| BugHunter 스킬을 nereus 에 복사 | 85개 스킬·공격 기법 문서의 유지 부담과 범위 문제. 마켓플레이스로 갱신되게 둔다 |

## Risks & Limits

- 0security Windows 바이너리는 상류가 실험적이라고 적는다. Windows 는 Docker 이미지를 권한다.
- `gh attestation verify` 는 gh 2.49+ 와 로그인이 필요하다. 안 되면 sha256 대조만 하고 그 사실을 사용자에게 알린다.
- BugHunter 설치는 HackerOne 토큰을 물을 수 있다 — 비워 둬도 된다. 넣으려면 CredStore 로.
