---
name: image
description: "Generate images and text with Gemini (free web session on mac, API key on Windows); --transparent removes the background. 트리거: \"이미지 만들어\", \"아이콘\", \"배너\"."
---

# image

## 실행 (스크립트를 쓴다. 클라이언트를 직접 짜지 않는다)
```bash
S="${CLAUDE_PLUGIN_ROOT}/skills/image/scripts/gemini_cli.py"
python3 "$S" models                                        # 모델·쿼터
python3 "$S" ask   --prompt "..."                          # 텍스트
python3 "$S" image --prompt-file p.txt --file ref.png --out ./out --name icon   # 이미지
python3 "$S" image ... --backend api                        # API 강제
python3 "$S" image --prompt "flat orca icon" --out ./assets --name orca --transparent   # 투명 배경(크로마키)
python3 "$S" image --prompt "product photo" --out ./assets --name cup --transparent=rembg  # 사진형은 rembg
python3 "${CLAUDE_PLUGIN_ROOT}/skills/image/scripts/chrome_cookies.py"          # (macOS) 쿠키 자동 갱신
pbpaste | node "${CLAUDE_PLUGIN_ROOT}/skills/image/scripts/cookies-import.mjs" -   # (Windows/Linux) 확장 Export → 쿠키 파일
python3 "${CLAUDE_PLUGIN_ROOT}/skills/image/scripts/remove_watermark.py" out/icon.png  # 워터마크 인페인팅
```
첫 실행 시 venv(`<nereus 설정 디렉터리>/cache/gemini-venv`)를 만들고 `gemini_webapi`, `google-genai`를 설치한다. `browser_cookie3`는 Keychain 프롬프트에 걸리므로 절대 설치하지 않는다.

## 투명 배경 에셋 (`--transparent[=chroma|rembg] [--bg white|magenta|green]`)
이전 모델은 알파 채널을 내지 못해서 스킬이 두 단계로 만든다. (2026-12-09 실측: 웹 세션이 "fully transparent background" 프롬프트만으로 RGBA PNG 를 내기도 한다 — 아래 Nano Banana 3 절. 그 경로는 스파클 마크가 반투명으로 남고 매번 보장되지 않으니, 알파를 확인해 비면 이 크로마키 경로로 돌아온다.)
1. 프롬프트에 "단색 순백(또는 지정 색) 배경, 그림자 없음, 피사체 하나, 가장자리 선명, 테두리 미접촉" 조건을 자동으로 붙여 생성.
2. 로컬에서 배경을 제거해 `<name>_alpha.png`를 추가 저장. 원본도 남긴다.

| 방법 | 언제 | 비고 |
|---|---|---|
| `chroma` (기본) | 평면 아이콘, 로고, 벡터풍, 단색 배경이 확실할 때 | 의존성 없음(OpenCV). 색 번짐 보정 포함. 측정: 피사체 90% 완전 불투명 |
| `rembg` | 사진형, 털·머리카락, 배경이 완전 단색이 아닐 때 | u2net 모델 ~170MB 첫 실행 시 다운로드. 평면 아이콘에는 내부가 반투명해질 수 있어 비추천 |

- 피사체가 흰색이면 `--bg magenta`로 배경색을 바꿔 생성한다. 반투명 유리·의도된 그림자는 결과가 나쁘니 사용자에게 알린다.
- 워터마크는 배경 영역에 찍히므로 배경 제거와 함께 사라진다. SynthID 비가시 워터마크는 남는다.
- 단독 실행: `python3 "${CLAUDE_PLUGIN_ROOT}/skills/image/scripts/cutout.py" in.png --method chroma --bg white`
- macOS에서 rembg 종료 시 onnxruntime mutex 오류가 찍힐 수 있다. 파일은 그 전에 저장되며 무해하다.

## Nano Banana 3 (2026-12-08 공개) — 무엇이 무료 웹에서 되고 무엇이 API 전용인가

웹 세션 실측(2026-12-09, 기능별 1회 시도라 표본이 작다 — 웹 모델은 예고 없이 바뀔 수 있다. Orca 내장 브라우저, 무료 계정 — 화면이 모델 이름을 알려 주지 않으므로 "웹 세션이 지금 하는 일"로만 적는다):

| 기능 | 웹(무료) | 근거·방법 |
|---|---|---|
| 투명 배경 PNG | **된다** | 프롬프트에 "fully transparent background" — RGBA PNG 가 내려온다(알파 79% 0). 우하단 스파클 마크는 반투명으로 남는다. [예제](examples/nb3-web-transparent.png) |
| 객체 단위 편집 | **된다** | 원본을 첨부하고 "바꿀 것 하나 + 나머지는 그대로". 코 색만 바꿨고 변경 픽셀 0.16%. [전](examples/nb3-web-edit-before.png)→[후](examples/nb3-web-edit-after.png) |
| 캐릭터 일관성 | **첨부 참조로 된다** | 같은 캐릭터를 첨부하고 새 포즈를 요청 — 스타일·색·비율 유지. 보장은 아니니 결과를 눈으로 확인 |
| 업스케일(2K·4K·8K) | **웹 미확인 → API 전용** | `image_config.task: "upscale"`. 무료 경로에서 시도하지 않는다 |
| 마스크 편집·레이어 분해·**SVG**(이름 붙은 레이어·편집 가능 텍스트) | **API 전용(유료)** | 아래 SVG 옵트인 |

웹 경로는 평소대로 `gemini-web` 스킬(Orca 브라우저)로 돌린다. 편집 프롬프트 요령: 바꿀 것 하나만 말하고 "그 밖은 전부 그대로(same background, same framing)"를 붙인다.

## 유료 SVG 옵트인 (`gemini-nano-banana-3`) — 기본 경로가 아니다

레이어가 이름으로 나뉘고 텍스트가 편집 가능한 **SVG** 는 웹에서 안 된다. 그때만, **사용자가 비용을 승인했을 때만** 쓴다.
무료 웹 경로로 되는 일(투명 PNG·객체 편집)을 이쪽으로 돌리지 않는다.

```bash
N="${CLAUDE_PLUGIN_ROOT}/skills/image/scripts/nb3-svg.mjs"
node "$N" estimate --size 1K --layers 4          # 1) 예상 비용(상한) 을 본다 — 키·네트워크 불필요
# 2) 사용자에게 금액을 보여 주고 승인을 받는다 (승인 없이는 3 이 막힌다)
node "$N" generate --prompt "..." --size 1K --layers 4 --approve-usd <사용자가 승인한 금액> --out ./assets --name mark
```
- **게이트**: `--approve-usd` 가 예상 비용 이상이 아니면 요청을 보내지 않는다(종료 3). `nereus:video` 처럼 **매 생성 전에** 금액을 보여 주고 승인받는다. 이전 승인은 다음 생성에 이월되지 않는다.
- **키**: `GEMINI_API_KEY`(또는 `_FILE`)를 CredStore 에 등록하고 `creds_run` 으로 자식 프로세스 env 에만 주입한다. 값을 출력·로그·커밋에 남기지 않는다. 키가 없으면 건너뛰고(종료 4) 안내만 한다 — 발급·등록은 사용자 몫이다.
- **요금**(공식, 2026-12-09 확인): 1K $0.0336 · 2K $0.0504 · 4K $0.113 · 8K $0.3402 /장, 무료 티어 없음. SVG 는 별도 요율 없이 텍스트 $7.50/1M·이미지 $30/1M 을 공유 → 레이어당 과금이 문서에 없어 추정은 ×1.5 여유를 둔 **대략값**이다(thinking 토큰·레이어별 과금이 문서에 없어 상한 보장은 못 한다). 예상의 2배를 넘는 승인 금액은 오입력으로 막는다. 사용자가 말한 금액만 `--approve-usd` 에 쓴다. 요금표는 `nb3-svg.mjs` 한 곳에만 둔다.
- 요청 형식: Interactions API(`POST /v1beta/interactions`, 헤더 `x-goog-api-key`·`Api-Revision: 2026-05-20`). `task: "svg_layering"` 문자열과 응답 구조는 **문서 요약 기준이라 실호출로 확정 전**이다 — 오너 승인 뒤 실제 1건 시험이 남아 있다(테스트는 모킹만 한다).
- 응답에 SVG·이미지가 없으면 성공으로 보고하지 않고, 과금됐을 수 있으니 키를 지운 원본을 `<name>_raw-response.json` 으로 남긴다. 저장한 SVG 는 모델 출력이므로 웹에 넣기 전에 `<script>`·`on*` 속성을 확인한다. 레이어 PNG 번호는 응답 순서이며 평면 미리보기를 포함할 수 있다.

## 영상·립싱크·오디오는 여기가 아니다 — `nereus:video`

Gemini 웹세션은 **이미지만** 만든다. 텍스트→영상·이미지→영상·립싱크·음악은
`nereus:video` 가 Muapi 로 한다(**유료 키** `MUAPI_API_KEY`).

**무료 이미지 경로를 유료로 바꾸지 않는다.** 이미지는 계속 웹세션이 기본이다.
유료 경로는 웹세션이 **못 하는 것**에만 쓴다.

모델 카탈로그(537종)는 `muapi-models.json`, 로더는 `scripts/muapi-catalog.mjs`,
호출은 `scripts/muapi-client.mjs`. 출처는 [Open-Generative-AI](https://github.com/Anil-matcha/Open-Generative-AI)(MIT).

## 백엔드 (`--backend auto|web|api`, 설정 `image.backend`)
- **web**: 로그인된 Gemini 웹 세션. 무료. macOS에서 Chrome 쿠키(`__Secure-1PSID`, `__Secure-1PSIDTS`)를 자동으로 읽고, 세션이 죽으면 스스로 다시 읽는다.
- **api**: `GEMINI_API_KEY`로 google-genai 호출. 이미지 모델 `gemini-2.5-flash-image`. 소액 과금.
- **auto**: macOS→web, 그 외→키 있으면 api, 없으면 쿠키 파일이 있을 때만 web, 아니면 안내 후 종료.

### Windows/Linux 쿠키 (App-Bound Encryption 우회 아님)
Chrome 127+ 는 쿠키 키를 SYSTEM 권한 Elevation Service 가 들고 **서명된 chrome.exe 만** 복호화하게 한다.
그래서 `chrome_cookies.py`(macOS Keychain 방식)를 Windows 로 옮길 길이 없다 — 정당한 경로는 브라우저
안에서 `chrome.cookies` API 를 쓰는 **확장 프로그램**뿐이다(App-Bound 와 무관하고 HTTPOnly 도 읽는다).

확장 설치는 자동화할 수 없다(웹스토어 확장은 CLI 설치 불가). `Export` 이후를 스크립트가 받는다:
```bash
C="${CLAUDE_PLUGIN_ROOT}/skills/image/scripts/cookies-import.mjs"
node "$C" ~/Downloads/google.com_cookies.txt   # Get cookies.txt LOCALLY (Netscape)
pbpaste | node "$C" -                          # Cookie-Editor (Export 는 클립보드에 복사한다)
```
포맷은 확장자가 아니라 **내용으로** 판별한다(JSON 배열 / `{name: value}` / Netscape, `#HttpOnly_` 접두 포함).
`__Secure-1PSID`(`g.` 시작)와 `__Secure-1PSIDTS`(`sidts-` 시작) 두 개만 골라 검증 후 `0600` 으로 쓴다.
값은 출력하지 않는다 — 이름과 길이만 보고한다.

**남는 제약**: Chrome 이 `__Secure-1PSIDTS` 를 주기적으로 회전시키므로 `SESSION DEAD` 가 나면
다시 Export 해야 한다. 확장은 그 회전을 해결하지 못한다. 재추출이 번거로우면 `GEMINI_API_KEY`(api 백엔드)가
원리적으로 이 문제가 없다.
- 쿠키 파일 위치: macOS `~/.config/nereus/secrets/gemini-web-cookies.json`, Windows `%APPDATA%\nereus\secrets\...`. 이 파일은 시크릿이다. 내용을 출력하지 않는다.

## 운영 지식 (실측)
- **세션 사망**: `SESSION DEAD`로 종료 코드 2. Chrome에서 gemini.google.com 로그인 상태를 확인. 여러 이미지를 만들 때는 한 프로세스 안에서(재인증 반복 방지).
- **공인 인물 거부는 비결정적**: 같은 프롬프트·첨부가 두 번 실패하고 세 번째 성공한 적 있음. 프롬프트를 바꾸지 말고 재시도(`--retries` 기본 5). 전부 실패하면 실패라고 보고한다.
- **첨부는 슬롯 수만큼**: 아이콘(폰 1개)은 첫 첨부만 쓰고, 배너(폰 3개)는 3개를 쓴다.
- **워터마크**: 모든 생성 이미지 우하단에 스파클 마크. 위치가 매번 바뀌므로 고정 박스로 지우지 말 것. 권장은 디자인 단계에서 그 구석에 배지나 여백을 예약해 **덮는 것**. 인페인팅은 평면 배경에서만 깨끗하다. SynthID 비가시 워터마크는 어떤 방법으로도 남으니 "깨끗하다"고 말하지 않는다.
- 출력 타입 `GeneratedImage`(생성)와 `WebImage`(웹에서 가져온 사진)를 구분한다. "generate"라는 말이 없으면 후자가 올 수 있다.
