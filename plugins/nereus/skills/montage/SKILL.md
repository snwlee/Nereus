---
name: montage
description: 여러 씬짜리 영상 제작은 OpenMontage 파이프라인으로 한다 — 무료·유료 공통. 장면별 비용 승인 → 생성 → 렌더 후 자기검토. 유료 생성 게이트(video-gate)와 사이트 잔액 기준 예산(budget). 트리거 "생일 영상", "광고 영상", "영상 제작", "스토리보드", "OpenMontage".
---

# montage

nereus:common 규칙을 따른다. 이 스킬은 **제작 절차**다. 생성 도구는 공급자(아래 표)가 맡는다.

## 0. 언제 여기로 오나

| 요청 | 어디서 |
|---|---|
| 여러 씬을 이어 붙이는 영상 (기념·광고·설명·뮤직비디오·몽타주), 1분 이상, 스토리보드가 필요한 것 | **이 스킬 → OpenMontage** |
| 클립 **한 개** 생성 (t2v·i2v·립싱크) | `nereus:video` (단발) |
| 효과음 (합성·무료 검색·배치·크레딧) | `nereus:sfx` |
| 이미지 한 장 | `nereus:image` (무료) |
| 이미 있는 HyperFrames 프로젝트의 한 장면 수정 | `hyperframes` 계열 직접 |

**무료냐 유료냐로 나누지 않는다. 규모로 나눈다.** OpenMontage 는 무료 경로(스톡 푸티지·오픈 아카이브,
piper TTS, HyperFrames/Remotion 모션그래픽)와 유료 경로(Higgsfield·fal·Kling·Seedance·Veo)를 같은
파이프라인에 태운다. 공급자는 도구이고, 승인·비용·검토는 파이프라인이 한다.

## 1. 설치 (한 번)

```bash
git clone https://github.com/calesthio/OpenMontage.git ~/OpenMontage   # 내장 디스크. 외장 SSD 는 npm postinstall 이 반쪽으로 끝난 전례가 있다
cd ~/OpenMontage && make setup
```

라이선스는 **AGPLv3**. 결과 영상은 상관없지만, OpenMontage 코드를 고쳐 서비스로 배포하면 소스 공개 의무가 생긴다.

키는 `~/OpenMontage/.env` 에 **사람이 직접** 넣는다(nereus 는 시크릿 파일을 편집하지 않는다):

| 공급자 | 변수 | 비고 |
|---|---|---|
| Higgsfield | `HIGGSFIELD_KEY=<id>:<secret>` (또는 `HIGGSFIELD_API_KEY`+`HIGGSFIELD_API_SECRET`) | OpenMontage 기본 지원 (`tools/video/higgsfield_video.py`), `estimate_cost` 있음 |
| fal / Atlas Cloud / Kling / Ark(Seedance) | README 의 `.env` 절 | 선택 |
| **Muapi** | — | **OpenMontage 가 지원하지 않는다.** 필요하면 `tools/` 에 어댑터를 붙이거나, 단발 클립만 `nereus:video` 로 만들어 에셋으로 넣는다 |
| Gemini 웹세션 이미지 | — | OpenMontage 밖. `nereus:image` 로 만든 파일을 에셋으로 넣는다 (무료) |

## 2. 절차

1. **AGENT_GUIDE.md → PROJECT_CONTEXT.md 를 먼저 읽는다.** 파이프라인을 즉흥으로 만들지 않는다.
2. **스타일을 고른다.** 고르지 않으면 매번 같은 기본 문법(키네틱 타이포·중앙 정렬 카드)이 나온다.
   ```bash
   S="node ${CLAUDE_PLUGIN_ROOT}/skills/montage/scripts/styles.mjs"
   $S pick "luxury hotel gala invitation" --commercial     # 영문 키워드 — 카탈로그의 uses 가 영문이다
   $S show art-deco                                         # 고른 스타일의 STYLE.md 경로와 본문
   ```
   후보 3~5 개를 사용자에게 보이고 하나를 고른다. 고른 STYLE.md 의 **규칙**(팔레트 논리·타이포·모션 품질·카메라 문법·함정)을
   스토리보드의 장면 지시로 옮긴다. DEMO.md 의 줄거리·소품은 옮기지 않는다. 광고·상업이면 `--commercial` 을 꼭 붙인다.
3. **파이프라인을 고른다** (`pipeline_defs/`). 레퍼런스 영상이 있으면 그걸 붙여 분석부터 한다.
   분석은 `rea-video` 로 한다(`$S companion rea-video`) — 장면마다 실사·AI·코드 판정과 컷 타이밍이 VIDEO.md 로 나온다. 리메이크 계획의 유료 모델 제안은 그대로 따르지 않고 4·5단계 비용 승인을 거친다.
4. **제안 단계에서 총비용을 사용자에게 보인다.** 공급자 `estimate_cost` 합계 + 재시도 여유.
5. **스토리보드 승인 게이트(Backlot)** — 장면별 테이크·프롬프트·장당 비용. 사용자가 승인하기 전엔 생성하지 않는다.
   사용자가 PC 를 못 보면 스토리보드를 사용자가 볼 수 있는 곳(공유 페이지 등)에 띄운다.
6. 생성 → 조립 → **효과음은 `nereus:sfx`**(합성 → Openverse → 유료 폴백, 정점을 컷에 맞춰 믹스, `SOUNDS.md`) → **렌더 후 자기검토**(아래 절). 통과 전에는 "완성"이라 하지 않는다.

### 렌더 후 자기검토

렌더 중간물이 아니라 **내보낸 파일**(`$V`)로 한다. 세 항목의 관찰 결과를 적어 사용자에게 함께 보낸다. 확인하지 못한 항목이 있으면 "완성"이 아니다.

아래는 **한 셸 호출로 통째로** 실행한다(나눠 돌리면 변수가 사라져 검사가 거짓 통과한다).
```bash
V=out.mp4; O=$(mktemp -d); echo "$O"
D=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$V")           # 영상 스트림 길이 (오디오가 더 길 수 있다)
case "$D" in ''|N/A) D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V") ;; esac
# 1. 휴대폰 폭 프레임: 처음 · 중간 · 끝 직전
n=1; for t in 1 $(echo "$D" | awk '{print $1/2, $1-0.5}'); do
  ffmpeg -v error -ss "$t" -i "$V" -frames:v 1 -vf scale=390:-2 "$O/phone$n.png"; test -s "$O/phone$n.png" || echo "phone$n 실패"; n=$((n+1)); done
# 2. 늘어지는 구간
ffmpeg -hide_banner -i "$V" -map 0:v:0 -vf freezedetect=n=-60dB:d=2 -f null - 2>&1 | grep freeze_   # 출력 없음 = 2초 이상 완전 정지 없음 · freeze_end 없음 = 끝까지 정지
ffmpeg -v error -i "$V" -vf "fps=1,scale=160:-2,tile=6x5" -fps_mode vfr "$O/sheet%02d.png"              # 한 장 = 30초
# 3. 파일 직접 검사
ffprobe -v error -count_frames -select_streams v:0 \
  -show_entries stream=codec_name,width,height,avg_frame_rate,duration,nb_read_frames,pix_fmt,color_range,color_space,color_transfer,color_primaries \
  -of default=nw=1 "$V"
ffprobe -v error -select_streams a -show_entries stream=codec_name,duration -of csv=p=0 "$V"          # 출력이 없으면 오디오 없음
ffmpeg -hide_banner -i "$V" -vn -af volumedetect,silencedetect=n=-50dB:d=2 -f null - 2>&1 | grep -E '_volume|silence_'   # 오디오가 있을 때
ffmpeg -v error -xerror -i "$V" -f null -                                                              # 전체 디코드, 출력이 없어야 한다
for p in 0.5 0.9; do                                                                                   # 탐색 재생
  ffmpeg -v error -ss "$(echo "$D $p" | awk '{print $1*$2}')" -i "$V" -frames:v 1 "$O/seek$p.png"; test -s "$O/seek$p.png" || echo "seek $p 실패"; done
```

**1. 소리 없이, 휴대폰 폭에서** — `phone*.png` 를 눈으로 본다. 내레이션·음악의 도움은 없다고 친다.
- phone1: **처음 약속**이 읽히는가(무슨 영상이고 왜 볼지)
- phone2: **중간 근거**가 읽히는가(약속을 뒷받침하는 실물·결과)
- phone3: **끝에 남는 것**이 읽히는가(이름·메시지·행동)

글자가 안 읽히면 키우거나 줄여 다시 렌더한다. 읽는 시간은 한 장으로 알 수 없으니 콘택트 시트에서 글자가 몇 초 떠 있는지도 센다.

**2. 늘어지는 구간** — 정지 구간 출력과 1초 간격 콘택트 시트(`sheet*.png`)에서 거의 안 변하는 구간(타이머·커서·작은 부분만 움직임)도 찾는다.
찾은 구간마다 시각과 판정을 적는다: **의도한 쉼**(읽을 시간, 큰 장면 직전의 정적, 1~1.5초 끝 고정)이면 둔다. 아니면 더 일찍 자르거나 다음 사건을 당긴다. 흔들림·배경 맥동으로 때우지 않는다. 2초는 찾는 기준이지 합격선이 아니다.

**3. 파일 직접 검사** — 렌더러 로그나 설정값을 믿지 않는다.

| 항목 | 맞아야 하는 것 |
|---|---|
| 길이 | 영상 `duration` = 스토리보드 길이, 오디오 `duration` 과도 비슷 |
| 디코드 프레임 수 | `nb_read_frames` ≈ 영상 `duration` × `avg_frame_rate` |
| 크기 | 주문한 `width`×`height` |
| 색 | 웹 H.264 면 `yuv420p` · `tv` · `bt709` 셋. `unknown` 은 보고한다. seek 프레임의 색이 원본 소재와 다르지 않은가 |
| 오디오 | 있어야 하면 있고 무음이 아니며, `silence_` 구간은 의도한 것인지 판정한다. 무음 영상이면 스트림 유무가 주문과 같다 |
| 탐색 재생 | 전체 디코드 오류 없음, 중간·끝 쪽 seek 에서 프레임이 나온다 |

ffmpeg 는 브라우저·휴대폰 플레이어의 재생과 소리의 질까지는 확인하지 못한다. 그 부분은 안 봤다고 적는다.

검수 방법 출처: [Leonxlnx/cinetic](https://github.com/Leonxlnx/cinetic) (MIT). 방법만 가져와 다시 썼고 코드·스킬은 넣지 않았다.

### 스타일 출처와 동반 도구

스타일 카탈로그는 **Lemo-Opuscar**(MIT, 스타일 67종, 2026-10-30 기준)다. **플러그인으로 설치하지 않는다** — 설치하면
그 스킬이 영상 요청을 가로챈다. 고르기에는 `styles/` 만 필요하니 얇게 받는다:
```bash
H=~/.local/share/nereus/montage/lemo-opuscar            # 다른 곳이면 NEREUS_LEMO
git clone --depth 1 --filter=blob:none --sparse https://github.com/lemomo-ai/lemo-opuscar "$H"
git -C "$H" sparse-checkout set styles                  # 134MB. 렌더러까지 받으면 수백 MB + 샘플 1.4GB
$S doctor                                               # 현재 커밋과 스타일 수
```
커밋은 고정하지 않는다 — 주마다 스타일이 늘어난다. 경로를 외우지 않고 `styles/*/style.json` 을 읽는다.
스타일은 Opus 5.5 에 맞춰 쓰였고 Lemo 자체 렌더러(canvas/WebGL)를 전제로 한다. HyperFrames 로 옮기면 3D·셰이더 계열은 품질이 떨어질 수 있다.
데모 영상 샘플(CC BY 4.0)을 쓰면 크레딧을 납품물에 넣는다.

릴스(Web Lab AI, 2026-10)가 함께 소개한 도구는 정책으로 판정한다 — `$S companion <이름> [--commercial] [--named] [--paid-key]`:

| 도구 | 판정 | 이유 |
|---|---|---|
| Lemo-Opuscar | allow | MIT, 키 불필요. 라이브러리로만 |
| Collage B-roll | 키 없으면 block · 있으면 conditional | Gemini 유료 영상 생성 — video-gate·budget 승인, 정지 이미지는 `nereus:image` |
| Claude Animation Base | 광고 block · 비상업 conditional | Clawd(Anthropic 마스코트) 상표. 자체 캐릭터로 바꿔 엔진·가이드만 참고 |
| onetake | 광고 block · 비상업이고 사용자가 지명했을 때만 conditional | PolyForm Noncommercial. 전역 설치하면 promo 요청을 HyperFrames 에서 가로챈다 |
| rea-video | allow | Apache-2.0. **레퍼런스 영상 분석**(장면별 실사·AI·코드 판정, VIDEO.md). 리메이크 계획대로 유료 생성하면 video-gate·budget |
| OmniVoice | allow | Apache-2.0 로컬 TTS, 한국어 포함. piper 보다 자연스러운 내레이션이 필요할 때. 실존 인물 목소리 복제는 본인 동의가 있을 때만 |
| fish-speech | 광고 block · 비상업 allow | Fish Audio Community License — 상업은 연매출 USD 500,000 미만만. 판정할 수 없으니 광고면 OmniVoice |
| text-to-lottie | allow | MIT. 로고·아이콘 모션을 Lottie JSON 으로 — 장면 에셋으로 넣는다 |

광고 모드(`--commercial`)의 `pick` 은 Clawd 가 나오는 `living-screencast` 를 후보에서 뺀다.
근거: `docs/research/2026-10-30-video-style-skills.md`, `docs/research/2026-12-02-starred-repos-adoption.md`

## 3. 유료 생성 게이트 (video-gate + budget)

`pre-tool-guard` 가 모든 유료 생성 호출을 본다. 돈은 **추정이 아니라 공급자 사이트의 잔액 차이**로 잰다.

**구조 규칙 (video-gate)**
- 유료 API 를 부르는 **배치 스크립트**(파일 안에 `higgsfield_client`·`hf.subscribe`·`api.muapi.ai`·`fal` 등)를 OpenMontage 밖에서 실행 → **차단**
- OpenMontage 체크아웃(`AGENT_GUIDE.md`+`pipeline_defs/`) 안의 유료 호출은 파이프라인 = 배치로 본다

**돈 규칙 (budget)** — 단발 호출(인라인, `muapi-cli generate`, 유료 생성 MCP)과 배치 모두
1. 프로젝트에 예산이 있어야 한다: `.nereus/budget.json`
2. 사이트 잔액을 **20분 안에** 확인했어야 한다 (`freshMinutes`)
3. 사용액(시작 잔액 − 최신 잔액)이 예산 미만이어야 한다
4. 배치는 **비용 계획**(`plan`)이 있어야 하고, 계획이 남은 예산 안이어야 한다

```bash
B="node plugins/nereus/skills/montage/scripts/budget.mjs"   # 프로젝트 루트에서 실행
$B init --limit 10          # 사용자에게 예산을 묻고 정한다. 시작 잔액은 사이트에서 자동으로 읽는다
$B prices                   # 사이트 가격표(정가, "from" 최저가) — 해상도·길이에 따라 더 비쌀 수 있다
$B plan --usd 3.4 --note "Kling 3.0 pro 1080p 5s × 8컷"   # 합계를 사용자에게 보인 뒤 기록
$B balance                  # 생성 전후로 잔액을 다시 읽는다 → 실제 단가가 드러난다
$B status
```

**Orca 브라우저로 조회한다.** `orca tab profile list --json`에서 사용자가 지정한 프로필 ID를
`NEREUS_ORCA_PROFILE`에 설정한다. 잔액 조회에는 사용자가 확인한 공급자 계정 식별자(예: 이메일)를
`NEREUS_HIGGSFIELD_ACCOUNT`에 설정한다. 전용 백그라운드 탭에서 청구 페이지의 계정 표시
(`Account: …` 또는 `Signed in as …`)와 잔액을 함께 확인한 뒤 탭을 닫는다.
공개 가격표는 지정 프로필만 있으면 읽을 수 있다.

Orca 미설치, 로그인 만료, 프로필·계정 미확인 등으로 읽을 수 없으면 종료코드 3과 함께 수동 안내가 나온다.
사용자에게 대시보드 잔액을 물어 시작 시 `init --limit <USD> --balance <USD>`, 이후 `balance --set <USD>`로 기록한다.

**단가를 믿는 순서:** 잔액 차이(실측) > 사이트 가격표 > OpenMontage `estimate_cost`(코드에 박힌 값, 갱신 안 됨).

**해제는 사용자 승인으로만 한다.** 사용자가 "이번 한 번 그냥 돌려"라고 명시하면 그 사유를
`.nereus/video-gate-override` 에 한 줄로 적고 다시 실행한다. 한 번 통과하면 파일은 사라진다(예산 검사도 이번만 건너뛴다).
에이전트가 스스로 사유를 지어 오버라이드를 만들지 않는다.

설정 (`.nereus/config.json` 또는 `~/.config/nereus/config.json`):

```json
{ "videoGate": { "enforce": "block", "freshMinutes": 20 } }
```

`enforce`: `block`(기본) · `warn`(통과시키되 경고) · `off`.

## 4. 이 게이트가 생긴 사고 (2026-09 엄마 생신 영상)

- 4K 이미지 배치로 선불 보너스를 소진 — 단가를 잔액으로 재기 전에 배치를 돌렸다 (→ 잔액 실측·비용 계획 규칙)
- 비어 있는 기준 폴더를 가리킨 채 인물 i2v 를 유료로 생성 — 결과에 주인공이 없었다
- 파라미터를 확인하려던 "탐색 요청"이 네 번 실제 과금 작업으로 접수됐다 — **유료 엔드포인트로 탐색하지 않는다**
- 렌더가 155초에서 잘렸고, 앞 27초가 무음이었고, 음악이 효과음보다 9dB 작았다 — 자기검토가 없었다

전부 "장면별 비용 승인"과 "렌더 후 자기검토"가 있었으면 생성 전에·전달 전에 걸렸을 일이다.
