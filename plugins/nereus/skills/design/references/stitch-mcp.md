# Stitch MCP — 방향 후보 단계의 옵트인 경로

Google Stitch 로 화면 시안을 뽑아 **방향 후보**의 재료로 쓰는 경로다. **원할 때만** 쓴다. 기본 흐름(0단계 generate → 1단계 direction → 2단계 visual)은 바뀌지 않는다.

- Stitch 결과는 **후보**다. 그대로 구현하지 않고, 브리프에 이미지로 붙여 direction 비평(impeccable shape)을 받는다. 렌더 비평 게이트도 그대로다.
- 시안은 아이디어용이다. 화면을 그대로 베끼지 않는다([reference-sources.md](reference-sources.md)의 원칙과 같다).

## 연결 정보 (공식 SDK 저장소 `google-labs-code/stitch-sdk` 기준, 2026-12-09 확인)

| 항목 | 값 |
|---|---|
| 전송 | 원격 HTTP MCP |
| 엔드포인트 | `https://stitch.googleapis.com/mcp` |
| 인증 | API 키를 `X-Goog-Api-Key` 헤더로 보낸다 (OAuth 는 `Authorization: Bearer` + `X-Goog-User-Project`) |
| 키 발급 | Stitch 앱의 설정에서 API key 를 만든다 — **오너 몫** |

출처: `google-labs-code/stitch-sdk` 의 README(`baseUrl` 기본값)와 `_autodocs/endpoints.md`(인증 헤더). 공식 문서 페이지(`stitch.withgoogle.com/docs/mcp/setup`)는 클라이언트 렌더링이라 자동 조회가 막힌다. 위 값은 공식 SDK 문서에서 확인했다. 오너가 Stitch 앱에서 키를 만들 때 메뉴 이름이 다르면 그 화면을 따른다.

## 키 — CredStore 에서만

- CredStore 항목: `design.stitch-api-key` (**아직 등록되어 있지 않다 — 오너가 키를 만든 뒤 항목과 파일을 만든다.** 항목이 없으면 키 없음으로 보고 건너뛴다)
  · (kind `file`, env `STITCH_API_KEY_FILE`). 값은 파일에 있고 이 저장소 어디에도 쓰지 않는다.
- 상태는 `creds_describe` / `creds_check`(MCP) 로 본다. 값은 반환되지 않는다. 키 값을 읽거나 출력·복사·로그에 남기지 않는다.
- 헤더는 `scripts/stitch-headers.mjs` 가 키 파일에서 만들어 MCP 클라이언트에만 넘긴다. 파일 권한이 소유자 전용(600·400)이 아니면 거절한다(Windows 는 권한 비트가 없어 검사하지 않는다).

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/design/scripts/stitch-headers.mjs" status   # key-present(0) / key-missing(3). 값은 출력하지 않는다
```

## 키가 없을 때 — 건너뛴다

`status` 가 `key-missing`(종료코드 3)이면 **이 경로를 건너뛰고** 0단계 generate 로 진행한다. 실패로 멈추지 않는다. 그리고 한 번만 알린다:

> Stitch 경로는 건너뛰었다. 오너가 Stitch 앱에서 API 키를 만들어 CredStore `design.stitch-api-key` 에 넣어야 쓸 수 있다.

키 생성과 CredStore 등록은 오너 몫이다. 이 일이 아니면 막히지 않는 나머지를 먼저 끝낸다.

## 비용 승인 게이트

Google 의 Stitch 확장 안내는 MCP 사용을 무료로 설명하지만, 월 생성 한도는 공식 문서로 확정되지 않았고 유료 플랜이 예고되어 있다. 그래서:

- 과금·유료 한도·크레딧 차감이 **화면이나 응답에 보이면** 생성 호출 전에 멈추고 오너에게 비용 승인을 받는다. 승인 전에는 생성 도구를 호출하지 않는다.
- 생성 중 한도·결제 오류(402·429 등)가 나오면 즉시 멈추고 오너에게 묻는다.
- 과금 표시가 없어도 한 세션에서 생성 호출은 필요한 만큼만(후보 3개 이내) 쓴다.

## 보낼 내용

Stitch 프롬프트는 외부(Google)로 나간다. 출시 전 기밀·고객 정보·비공개 제품 세부는 오너 승인 없이 넣지 않는다.

## MCP 설정

### Claude Code

`headersHelper` 가 헤더를 연결 시점에 만든다(키를 설정 파일에 넣지 않는다). 프로젝트 `.mcp.json` 또는 `claude mcp add-json`:

```json
{
  "mcpServers": {
    "stitch": {
      "type": "http",
      "url": "https://stitch.googleapis.com/mcp",
      "headersHelper": "node \"<nereus 설치 경로>/skills/design/scripts/stitch-headers.mjs\" headers"
    }
  }
}
```

`<nereus 설치 경로>` 는 설치된 nereus 플러그인 디렉터리의 절대 경로다(버전이 경로에 들어 있으면 업그레이드 뒤 다시 맞춘다). 헬퍼 명령에도 `STITCH_API_KEY_FILE=<키 파일 경로>` 를 앞에 붙인다. `STITCH_API_KEY_FILE` 은 MCP 클라이언트가 헬퍼를 띄울 때 환경에 없을 수 있다. 헬퍼 명령 앞에 키 파일 **경로**를 지정한다(`creds_where` 로 확인한 경로이며 값이 아니다): `STITCH_API_KEY_FILE=<경로> node ...`. 키가 없으면 헬퍼가 종료코드 3 으로 끝난다. 이 서버를 등록하기 전에 `status` 로 먼저 확인하고, 키가 없으면 등록하지 않는다.

### Codex

Codex 의 사용자 설정 파일(config.toml)에 추가한다:

```toml
[mcp_servers.stitch]
url = "https://stitch.googleapis.com/mcp"
http_headers_helper = "STITCH_API_KEY_FILE=<키 파일 경로> node /절대경로/plugins/nereus/skills/design/scripts/stitch-headers.mjs headers"
```

`http_headers_helper` 는 Codex 설정 스키마(`openai/codex` 의 `codex-rs/config/src/mcp_types.rs`)에 있는 필드이며, 헤더 JSON 을 출력하는 로컬 명령이다. 이 필드는 최신 Codex 에만 있을 수 있다. 설치된 Codex 가 모르는 키라며 무시하면 Stitch 는 Codex 에서 쓰지 않고 건너뛴다(대안인 `env_http_headers` 는 키를 환경변수에 올려야 해서 파일 전용 원칙과 맞지 않아 쓰지 않는다). 명령줄에 키를 넣지 않는다(프로세스 목록에 보일 수 있다). 헬퍼는 `STITCH_API_KEY_FILE` 만 읽는다. 해당 env 는 CredStore 가 가리키는 파일 경로이며 값이 아니다.

## 쓰는 순서

연결 값은 SDK 문서 기준이라 공식 페이지로 재확인되지 않았다. 처음 연결한 뒤 도구 목록 조회로 인증이 되는지 확인하고, 안 되면 값을 확정하지 말고 오너에게 알린다.

1. 방향 후보 단계에서 오너가 Stitch 를 원할 때만 시작한다.
2. `status` 로 키 확인 → 없으면 건너뛰기 안내.
3. 있으면 비용 게이트 확인 후 `stitch` MCP 로 화면 시안 생성.
4. 시안 이미지를 `.nereus/design/` 에 저장하고 [reference-style.md](reference-style.md) 흐름에 레퍼런스로 넘긴다.
5. direction 브리프에 붙여 비평받는다.
