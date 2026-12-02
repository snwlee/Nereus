# GitHub 별표 저장소 — Nereus 채택 판정

확인일 **2026-12-02**. 대상: snwlee 별표 412개 중 Nereus 가 아직 쓰지 않는 후보 16개.
근거는 각 저장소를 얕게 clone 해 읽은 README·LICENSE·패키지 메타데이터(1차 자료)다. 스타 수는 별표 페이지 표시값.

## 1. 요약

- 16개 중 **9개 채택**(fish-speech 는 비상업 조건부), 7개 보류·제외. 채택은 전부 "참고 자료·정책 행·setup 행·동반 선언" 수준이고 코어 흐름은 바꾸지 않았다.
- 문서 파싱은 **anydoc**(MIT, npm 프리빌트)을 넣고 markitdown 은 넣지 않는다 — Nereus 런타임이 Node 라 Python 의존을 늘리지 않는다.
- 하네스 자체를 감싸는 도구(context-mode·microsandbox·CubeSandbox)는 훅·실행 경로가 겹쳐 실측 없이 넣지 않는다.

## 2. 질문과 답

1. **무엇을 하나** — 아래 비교표 "우리 스택 적합성"과 "붙인 곳" 열.
2. **건강한가** — 15개가 최근 6주 안에 커밋. diffusionstudio/lottie 만 2026-07-25.
3. **설치할 수 있나** — `curl | sh` 만 안내하는 것은 없었다. microsandbox 는 기본이 `curl | sh` 지만 brew 경로가 있다. CubeSandbox 는 KVM 리눅스 서버 전용, bumblebee 는 macOS·Linux 만.
4. **어디에 붙나** — design(참고 자료), research(문서 입력), montage(동반 정책), nereus-l10n(동반·storelisting), setup(도구 행).
5. **어떻게 붙이나** — 기존 선례를 따랐다: `references/*.md` 목록, `style-companions.mjs` 정책, `detect.mjs` 행, `nereus-extension.json` 의 `companions`.

## 3. 비교표

| 저장소 | 마지막 커밋 | 라이선스 | 스타 | 우리 스택 적합성 | Windows | 판정 | 붙인 곳 |
|---|---|---|---|---|---|---|---|
| firecrawl/anydoc | 2026-11-18 | MIT | 23.8k | 높음 — npm 프리빌트, Python 불필요 | O | **채택** | setup 행 · research §2.2 |
| microsoft/markitdown | 2026-12-01 | MIT | 199k | 중간 — Python 3.10+, 이미지 캡션·음성은 호스팅 서비스 | O | 제외 | anydoc 이 Office·PDF 를 덮는다. 이미지·오디오·YouTube 가 필요해지면 재검토 |
| VoltAgent/awesome-design-md | 2026-10-28 | MIT | 130k | 높음 — impeccable 과 같은 DESIGN.md 형식 | — (데이터) | **채택** | design `resource-directory.md` |
| Jakubantalik/transitions.dev | 2026-12-01 | 자체(상업 사용 무료, 재배포 금지) · 도구 MIT | 6.6k | 높음 — CSS + reduced-motion 블록 | O | **채택** (무료분만) | design `motion-refs.md` |
| diffusionstudio/lottie | 2026-07-25 | MIT | 5.9k | 중간 — Lottie JSON, Flutter `lottie` 로 재생 | O | **채택** | `motion-refs.md` · montage 정책 |
| JuneYaooo/rea-video | 2026-11-29 | Apache-2.0 | 15.4k | 높음 — montage 의 "레퍼런스 영상 분석" 빈칸 | O (ffmpeg·Python 3.10+) | **채택** | montage 정책 · 절차 3단계 |
| k2-fsa/OmniVoice | 2026-11-20 | Apache-2.0 | 17.6k | 중간 — 한국어 학습 8,609시간, torch 필요 | O (CUDA·CPU, Mac 은 mps) | **채택** (조건: 목소리 복제는 본인 동의) | montage 정책 |
| fishaudio/fish-speech | 2026-10-30 | Fish Audio Community License | 34k | 낮음 — 상업은 연매출 USD 500,000 미만만 | O | **조건부** (비상업만) | montage 정책 |
| ParthJadhav/app-store-screenshots | 2026-11-07 | MIT | 8.1k | 높음 — iOS·Android·Play 크기 PNG, 로케일 | O | **채택** | nereus-l10n `storelisting` §4.5 |
| epoko77-ai/im-not-ai | 2026-11-23 | MIT | 6.9k | 높음 — 한국어 번역투 윤문, Claude 마켓플레이스 | O | **채택** | nereus-l10n 동반 선언 |
| mksglu/context-mode | 2026-12-01 | Elastic License 2.0 | 34.7k | 낮음 — Node 24.15+, 모든 도구 출력에 훅 | O (Git Bash) | 보류 | rtk 와 역할이 겹친다. pre-tool-guard·observe 훅과 같은 지점을 잡는다 |
| superradcompany/microsandbox | 2026-12-01 | Apache-2.0 | 9.3k | 낮음 — 하네스가 아니라 실행 환경 | O | 보류 | `nereus:loop` 격리가 실제 요구가 되면 재검토 |
| TencentCloud/CubeSandbox | 2026-12-01 | (LICENSE 확인 못 함) | 13.5k | 없음 — KVM 다중 노드 서비스 | X | 제외 | 개인 하네스 범위 밖 |
| android/skills | 2026-11-23 | Apache-2.0 | 10.8k | 낮음 — 네이티브 Kotlin·Compose 중심 | O | 보류 | Flutter 의 android/ 에 맞는 건 play-policy·billing·permissions-security 정도. 앱 확장이 생기면 동반으로 |
| e2e-inc/e2e | 2026-12-01 | Apache-2.0 | 14.6k | 중간 — Playwright 위 자연어 스텝 | O | 보류 | `agent.assert` 는 매 실행 모델 호출 — 결정론 E2E 원칙과 충돌. 녹화 재생(strict-cache)은 볼 만함 |
| perplexityai/bumblebee | 2026-11-18 | Apache-2.0 | 5.2k | 낮음 — 사고 대응용 인벤토리 | X | 제외 | 개발 흐름이 아니라 보안 대응 도구 |

## 4. 추천 하나

**anydoc 을 먼저 설치한다** (`npm install -g @firecrawl/anydoc`). 채택 9개 중 유일하게 기존 흐름의 빈칸(받은 문서를 읽는 수단)을
메우고, 비용·의존성이 가장 작다.

리스크:
- README 벤치마크(anydoc 81, markitdown 65)는 **Firecrawl 이 직접 잰 것**이다. 독립 검증이 아니다.
- 스캔 PDF 의 `--ocr hosted` 는 문서 전체를 Firecrawl 로 보낸다 — research §2.2 와 setup note 에 승인 조건을 적었다.
- awesome-design-md 는 실존 브랜드의 디자인 정체성이다. 값을 그대로 옮기면 사칭 화면이 된다 — 구조만 빌리도록 적었다.
- transitions.dev 는 MIT 가 아니다. 상업 사용은 무료지만 컬렉션 재배포는 금지 — Nereus 저장소에 스니펫을 복사해 두지 않는다.

## 5. 출처 (전부 2026-12-02 확인)

- https://github.com/firecrawl/anydoc — README, LICENSE, `node/package.json`(0.2.5)
- https://github.com/microsoft/markitdown — README, `packages/markitdown/pyproject.toml`
- https://github.com/VoltAgent/awesome-design-md — README, `design-md/` 84개
- https://github.com/Jakubantalik/transitions.dev — README, LICENSE
- https://github.com/diffusionstudio/lottie — README, LICENSE
- https://github.com/JuneYaooo/rea-video — README, `.claude-plugin/marketplace.json`
- https://github.com/k2-fsa/OmniVoice — README, `docs/languages.md`
- https://github.com/fishaudio/fish-speech — README, LICENSE (Community License v1.0, 2026-10-13)
- https://github.com/ParthJadhav/app-store-screenshots — README
- https://github.com/epoko77-ai/im-not-ai — README.en.md, INSTALL.md, `.claude-plugin/plugin.json`(2.4.8)
- https://github.com/mksglu/context-mode — README, LICENSE
- https://github.com/superradcompany/microsandbox — README
- https://github.com/TencentCloud/CubeSandbox — README
- https://github.com/android/skills — README, 디렉터리 목록
- https://github.com/e2e-inc/e2e — README
- https://github.com/perplexityai/bumblebee — README
- npm registry: `@firecrawl/anydoc` 0.2.5 MIT, `transitions-dev` 0.3.0 MIT
