# tasks — montage-render-review

- [x] T1. 렌더 후 자기검토 절차와 출처 표기, 버전 0.39.0
  - Files: Create `tests/skills/montage-render-review.test.ts`, `plugins/nereus/LICENSES/MIT-cinetic.txt` · Modify `plugins/nereus/skills/montage/SKILL.md`, `plugins/nereus/NOTICE`, `plugins/nereus/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`
  - Interfaces: 없음
  - Steps:
    - [x] 실패 테스트 작성: `tests/skills/montage-render-review.test.ts`
    - [x] 실패 확인: Run `npx vitest run montage-render-review` · Expected: FAIL
    - [x] 최소 구현: SKILL.md 절, NOTICE·LICENSES, 버전
    - [x] 통과 확인: Run `npm test` · Expected: PASS
  - Grade: 중 — 절차 문서와 실제 명령 검증
  - Done when: `npm test` 통과, 절의 ffmpeg/ffprobe 명령이 샘플 영상에서 실행되고, `.github/skillspector/scan-all.sh` 통과

RED 실행은 확인하지 못했다(첫 실행이 의존성 미설치로 실패). 변경 전 SKILL.md 에는 해당 절이 없다.

## Global Constraints
ffmpeg/ffprobe 만 사용. 완료 게이트 파일(gate.mjs·integrity.mjs·config.mjs·finish/SKILL.md) 수정 금지. push·배포 금지.
