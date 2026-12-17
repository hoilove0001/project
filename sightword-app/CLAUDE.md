@AGENTS.md

## Claude 총괄 추가 규칙

- 진행 지시는 `docs/handoff-session2.md`를 따릅니다.
- 품질 판정은 직접 하지 않고, `docs/quality-standard.md` 채점표와 독립 verifier 에이전트의 판정으로 합니다.
- 브라우저 확인이 끝나면 Playwright 브라우저와 직접 띄운 서버를 닫습니다(이 PC는 메모리가 부족해 백그라운드 작업이 강제 종료된 적이 있습니다).
