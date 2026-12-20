# 흐름별 테스트 생성

이 스킬의 `scripts/flow-cases.mjs`는 선택한 위험을 순서가 고정된 사례로 펼친다. 스킬 디렉터리에서 다음처럼 테스트에 옮길 단계를 확인한다. Claude와 Codex 모두 같은 파일을 사용한다.

```sh
node --input-type=module -e 'import {flowCases} from "./scripts/flow-cases.mjs"; for (const c of flowCases("T3 초안 저장", ["rapid-submit","leave"])) console.log(c.name, c.steps)'
```

프로젝트의 §2 위치에 각 순서를 독립 테스트로 작성한다. Flutter와 Spring도 같은 순서를 해당 언어로 구현한다. 예를 들어 Spring에서는 별도 클라이언트로 동일 요청을 보내고 Testcontainers의 실제 행 수를 읽는다. 화면 복귀나 앱 재시작을 서버 테스트로 확인할 수 없으면 클라이언트 러너에서 실행하거나 미실행으로 기록한다.

Playwright에서는 생성기를 테스트 헬퍼로 복사해 다음처럼 등록할 수 있다. 프로젝트에 맞게 `createDraftDriver`를 구현한다. 기존 정상 테스트가 있으면 normal 등록은 생략한다. 개인 플러그인 설치 경로에 의존하지 않는다.

```js
import { test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { registeredFlowCases } from "./helpers/flow-cases.mjs";
import { createDraftDriver } from "./helpers/draft-driver.mjs";

const tasks = readFileSync("tasks.md", "utf8"); // 현재 등록한 태스크 파일 경로 사용
for (const c of registeredFlowCases(tasks, "POST /drafts", ["rapid-submit", "leave"])) {
  test(c.name, async ({ page }) => {
    await c.run(await createDraftDriver(page, c.risk));
  });
}
```

- submit은 실제 입력만 끝내고 반환한다. pending은 가짜 서버가 응답을 보류한 신호를 기다린다. 두 번째 입력 시 버튼이 비활성이면 그 상태를 단언하고 같은 위치에 포인터 입력을 보낸다. 자동 대기로 활성화 이후에 클릭하거나 강제 클릭으로 비활성을 우회하지 않는다.
- leave와 returnToFlow는 실제 화면 이동과 복귀다. stop과 restart는 로컬 영속 데이터만 유지하고 실행 상태를 새로 만든다. offline과 online은 테스트 연결만 바꾼다. queued는 실패나 대기 상태를 확인한다. 수동 재시도가 필요하면 online에서 복구 후 수행한다.
- release는 차단한 응답을 풀고 서버 처리 완료를 확인한다. verify는 최종 화면과 저장소·이벤트 기록을 스펙과 대조한다. cleanup은 실패한 시도에서도 보류를 풀고 격리 자원을 정리한다.
- 응답 지연이 없는 로컬 저장은 쓰기 경계에서 멈춘다. 읽기 전용 흐름 등에서 위 단계가 맞지 않으면 해당 상태 전이에 맞춰 테스트를 직접 작성한다. 생성 목록만으로는 실행 증거가 되지 않는다.
