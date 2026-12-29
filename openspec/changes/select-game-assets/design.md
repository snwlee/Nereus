기존 craft의 수직 슬라이스 전에는 목표와 예산만 정한다. asset이 후보 선별과 기록을 맡고 엔진 담당자가 같은 장면을 재생해 perf의 프레임 판정을 돌려준다. 기존 Patch, Blender, CREDITS.md 규칙을 유지한다. 문서 절차이며 구매·전송을 실행하거나 기술적으로 차단하는 훅은 추가하지 않는다.

공급처별 도우미는 검색과 취득을 분리한다. 게임별 부족분만 공개 검색어로 보내고 출처·조건·선택 파일과 측정 결과를 같은 자산 목록에 연결한다. OpenGame은 키 없는 REST를 사용하며 취득은 전용 임시 폴더로 제한한다.

SimReady는 실사 소품과 환경에 한한다. 공식 nvidia/simready-assets의 모델별 USD 진입점은 .metadata/com.nvidia.simready.root_usds.json에 있다. 루트만으로 의존 파일을 확정할 수 없어 USD 패키지는 복제하지 않는다. 대신 codepawl/simready-glb의 manifest.jsonl에서 glb/ 비용을 비교한다. 이 값은 다른 변형(engine, mobile, lods)이나 최종 게임 실측에 대입하지 않는다. 썸네일로 용도와 화풍을 검토하고, 두 저장소 리비전과 공식 패키지 조건·약관 전문 해시 및 변환본 HEAD의 버전·크기·객체 ID(Git blob 또는 LFS)를 대조한다. 변환본이 어떤 과거 USD 커밋에서 생성됐는지는 명시되지 않아 original은 검토한 공식 버전을 뜻한다. 동일 모델임을 확인하지 못하면 보류한다.
