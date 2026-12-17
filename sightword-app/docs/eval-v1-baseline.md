# v1 기준선 측정 (세션 1 결과물, `../_archive/sightword-app-v1-20261213`)

측정: 세션 2 Claude 총괄, 2026-12-13. v2와 같은 도구(axe-core 4.14.1, Lighthouse 13.8.0, playwright-core 1.66.0 + 시스템 Chrome, 가짜 speechSynthesis)로 측정했습니다.
스크린샷·원자료: `C:\Users\User\Desktop\천성재\82. 에이전트 군단 만들기 멀티플렉서 빌드캠프(강사 코난쌤 한준구)\.playwright-mcp\v1-eval\` (화면 6개 × 해상도 4개, `report.json`)

| 측정 | 결과 |
| --- | --- |
| Lighthouse 모바일 | 성능 99 · 접근성 100 · 권장사항 100 (LCP 2.0초, CLS 0, TBT 20ms) |
| Lighthouse 데스크톱 | 성능 100 · 접근성 100 · 권장사항 100 (LCP 0.5초, CLS 0, TBT 0ms) |
| axe (1366×768, 화면 6개) | 시작 0 · 레벨 `color-contrast` serious 2곳(#7a766c on #f6f6ee 4.17:1) · 활동 선택 같은 위반 4곳 · 듣고 고르기 0 · 결과 0 · 점검 `color-contrast` serious 4곳(#de6a6c on #fff 3.28:1) + `page-has-heading-one` |
| 44px 미만 조작 대상 | 0개 (4개 해상도 전부) |
| 가로 넘침 | `?check` 390×844에서 428px > 390px |
| 콘솔 오류·페이지 오류·외부 요청 | 0 · 0 · 0 |
| 듣고 고르기 한 판(가짜 TTS, 모두 정답) | 끝까지 진행, 별 3개, "처음에 맞힌 문제 10 / 10" |

참고: Lighthouse 접근성 100점은 첫 화면만 검사한 값이고, 화면별 axe 검사에서는 대비 위반이 나왔습니다. v2 채점도 화면별 axe를 기준으로 합니다.
