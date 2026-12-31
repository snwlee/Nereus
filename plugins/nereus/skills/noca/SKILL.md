---
name: noca
description: "Optional NVIDIA NOCA QA only when explicitly requested by name. NOCA로 QA를 요청할 때만 사용한다."
---

# NVIDIA NOCA

Claude와 Codex 모두 이 문서 기준 상대 경로로 같은 Node 어댑터를 사용한다. 단순 언급·부정·모호한 요청에는 실행하지 않는다. 기본 computer-use 판정, [flow] 회귀와 review 게이트는 유지한다. NOCA 단계에는 일반 E2E 자동 재시도를 적용하지 않는다.

## 실행 전

1. [시나리오 양식](../e2e/references/scenario.md)으로 정상·예상 밖 사례와 별도 판정자를 정한다. 한 번에 한 사례만 다룬다.
2. 소유자가 지정한 전용 OpenShell native 샌드박스와 이미 연결된 Multipass 테스트 VM 한 대의 ID를 받는다. 기존 도구·게이트웨이·모델 경로, 테스트 전용 계정, 스냅샷과 복구, 호스트 공유·실서비스 접근 차단, 네트워크 허용 목록, 다른 작업·연결 변경이 없는 독점 사용을 확인한다. 설치·생성·재연결·호스트 대체는 금지한다.
3. NOCA 자체 실행 기록과 모델 전송까지 검토한다. 원문 화면·로그 보존을 막을 수 없거나 정책이 불명확하면 실행하지 않는다. 명령 인수는 프로세스 목록과 기록에 보일 수 있어 합성 데이터만 쓴다. 자격 증명, 개인정보, 실제 입력 원문을 넘기지 않는다.

## 사용법

이 스킬 폴더에서 실행한다. 예시 ID는 실제로 지정받은 ID와 새 작업 ID로 바꾼다. ID는 소문자 영숫자로 시작하고 하이픈 포함 63자 이내다. 지시문은 1,000자 이내의 한 줄이며 공백만 있거나 첫 내용이 하이픈이거나 제어·서식 문자가 있으면 차단한다.

```sh
node scripts/noca.mjs qa-box qa-vm cart-01 'Inspect the empty demo cart'
node scripts/noca.mjs qa-box qa-vm cart-01 'Inspect the empty demo cart' check
```

기본 dry-run은 입력만 검사한다. check는 기존 VM 서비스에 접속하므로 대상 조회가 허용된 경우에만 실행한다. ready-unverified는 연결 준비만 뜻한다. 모델 비용과 권한, 테스트 전용 여부는 사람이 별도로 확인한다.

대상 쌍·작업 ID·정확한 지시문·허용 조작과 비용 상한을 제시한다. **사용자가 이번 실행과 비용을 각각 승인한 뒤에만** 같은 인수에 순서대로 `run --isolated-test-only --approved --cost-approved`를 붙인다. 플래그는 승인 사실을 전달한다. 에이전트가 스스로 승인하거나 이전 승인을 재사용하지 않는다. 어댑터는 준비 검사를 반복한다. 도구 권한은 매번 사람이 검토하고 자동 승인하지 않는다.

## 판정과 중단

- blocked-*는 해당 단계에서 중단한다. submission-unknown은 이미 시작했을 수 있다. 다시 제출하지 않는다.
- started-unverified와 응답 유실 모두 운영자가 격리 환경에서 `noca task status qa-box --task-id cart-01`로 확인한다. 원문 출력을 전달하거나 저장하지 않는다. 연결 변경·권한 초과 시 중단하고 담당자에게 알린다.
- 독립 판정과 복구를 기록할 때까지 미검증이다. 단일 VM에서 정상·예외 재현, 비용 제한, 기록 폐기, 초기화와 독립 판정을 검증한 후에만 별도 승인으로 병렬 확장을 검토한다. 각 작업에 별도 VM·샌드박스·데이터와 총비용 제한이 필요하다. 현재 병렬 실행은 지원하지 않는다.

## 호환 기준

[NVIDIA NOCA v0.0.2 Quickstart](https://github.com/NVIDIA/NOCA/blob/v0.0.2/hosted_docs/docs/quickstart/index.mdx)와 [CLI 소스](https://github.com/NVIDIA/NOCA/tree/0807956d52a0da2664259973ceb5d1e9122dd00f/cmd)의 version.go, vm.go, vm_services.go, sandbox.go, task.go를 기준으로 한다. 해당 릴리스 커밋만 허용한다. NOCA의 Codex 런타임은 기본 도구 승인을 생략하므로 제외한다.
