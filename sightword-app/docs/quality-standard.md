# 상용 품질 기준 — 몽글 단어숲 v2 (초3 sight word 웹앱)

작성: 세션 2 Claude 총괄, 2026-12-13. WebSearch(standard)로 조사한 공개 기준을 이 앱(초3, 학교 태블릿·크롬북·PC, 오프라인 정적 웹앱)에 맞게 수치로 옮겼습니다.
이 문서는 v1(세션 1)과 v2(세션 2)를 같은 잣대로 채점하는 데 씁니다. 채점은 측정 근거가 있는 항목만 점수를 줍니다.

## 1. 기준표

| ID | 항목 | 기준값 | 측정 방법 | 출처 |
| --- | --- | --- | --- | --- |
| A1 | 글자 대비 (WCAG 1.4.3, AA) | 본문 4.5:1 이상, 큰 글자(24px 또는 18.66px 굵게) 3:1 이상 | axe-core `color-contrast` 위반 0 | https://webaim.org/standards/wcag/wcag22 |
| A2 | 비텍스트 대비 (1.4.11, AA) | 버튼 경계·아이콘·초점 표시 3:1 이상 | 스크린샷에서 대표 색 대비 계산, axe | https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/ |
| A3 | 대상 크기 (2.5.8 AA 24px / 2.5.5 AAA 44px, Apple HIG 44pt, Android 48dp) | 학생이 누르는 모든 대상 44×44 CSS px 이상(AGENTS 규칙), 예외 없이 24px 이상 | Playwright로 모든 `button, a, [role=button], input` 크기 수집 | https://developer.apple.com/design/tips · https://support.google.com/accessibility/android/answer/7101858 · https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/ |
| A4 | 초점 보임·가려지지 않음 (2.4.7, 2.4.11 AA) | 모든 조작 요소에 3:1 이상 초점 표시, 상단 막대 등에 가려지지 않음 | 키보드(Tab)만으로 한 바퀴, 각 초점 스크린샷 확인 | https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/ |
| A5 | 키보드 조작 (2.1.1 A) | 시작~결과~도감~점검까지 전 기능 키보드로 가능, 초점 갇힘 없음 | Playwright 키보드 시나리오(Tab/Shift+Tab/Enter/Space) | https://webaim.org/standards/wcag/wcag22 |
| A6 | 끌기 대안 (2.5.7 AA) | 끌어다 놓기는 누르기 한 번(또는 두 번)으로도 같은 결과 | 코드 검토 + 누르기만으로 문맥 학습 한 판 | https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements |
| A7 | 움직임 (2.3.3 AAA 기법 C39·SCR40, 2.2.2 A, 2.3.1 A) | `prefers-reduced-motion: reduce`와 앱 토글에서 장식 움직임 끔·줄임, 5초 넘는 자동 움직임 없거나 멈춤 가능, 초당 3회 넘는 깜빡임 없음 | `emulateMedia({reducedMotion:'reduce'})` 후 애니메이션 목록 확인, 코드 검토 | https://w3.org/WAI/WCAG21/Understanding/animation-from-interactions · https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide · https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html |
| A8 | 이름·역할·언어 (1.1.1, 3.1.2, 4.1.2) | 이미지 alt, 버튼 이름, 영어에 `lang="en"`, 상태 변화는 `aria-live`로 전달 | axe 전체 규칙 위반 0 (serious·critical은 Blocker) | https://webaim.org/standards/wcag/wcag22 |
| P1 | LCP | 2.5초 이하(좋음), 4초 초과는 나쁨 | Lighthouse(모바일·데스크톱) | https://web.dev/articles/defining-core-web-vitals-thresholds |
| P2 | CLS | 0.1 이하 | Lighthouse, 이미지 width·height 명시 확인 | https://web.dev/articles/defining-core-web-vitals-thresholds |
| P3 | INP(실험실에서는 TBT로 대신) | INP 200ms 이하 목표, Lighthouse TBT 200ms 이하 | Lighthouse TBT | https://web.dev/articles/defining-core-web-vitals-thresholds |
| P4 | Lighthouse 점수 | 성능·접근성·권장사항 90점 이상(초록 구간 90~100) | `npx lighthouse` 로컬 서버 대상, 모바일·데스크톱 | https://developer.chrome.com/docs/lighthouse/performance/performance-scoring |
| P5 | 외부 요청·용량 | 런타임 외부 요청 0건, 첫 화면 이미지 300KB 이하, 캐릭터 WebP 256px 20KB·512px 60KB 이하 | 네트워크 기록, `node tools/check-assets.js` | PRD 8장, `docs/v2-spec.md` 6.3 |
| P6 | 안정성 | 콘솔 오류 0건, 모든 대기에 종료 감시, 저장소 예외에도 동작 | 콘솔 수집, 가짜 TTS·무음 TTS·localStorage 차단 시나리오 | AGENTS.md 기술 규칙 |
| K1 | 아동 앱 개인정보·광고 (Apple Kids 1.3, Google Play 가족 정책) | 개인정보 수집 0, 제3자 분석·광고 0, 외부 링크·구매 없음 | 코드 검토, 네트워크 기록 | https://developer.apple.com/app-store/review/guidelines/ · https://support.google.com/googleplay/android-developer/answer/9893335 |
| K2 | Teacher Approved 관점 | 나이에 맞는 내용, 설계·매력(즐거움), 학습 보강, 방해 요소 없음 | 전문가 검토(채점표 L·D) | https://play.google.com/console/about/programs/teacherapproved/ |
| L1 | 능동(Four Pillars 1) | 매 문제 학생이 듣고 판단해 고름(단순 탭 반복 아님) | 활동 설계 검토 | https://www.psychologicalscience.org/publications/educational-apps.html |
| L2 | 몰입(Pillar 2) | 학습을 가리는 장식 없음: 캐릭터·효과가 단어 카드보다 작고 짧음, 효과는 정답 뒤에만 | 스크린샷에서 단어 카드와 캐릭터 면적 비교, 효과 길이 | 같은 출처 + https://pmc.ncbi.nlm.nih.gov/articles/PMC8916741 |
| L3 | 의미(Pillar 3) | 예문·해석으로 단어를 문맥에 연결, 숲길 이야기로 목적 제시 | 활동 검토 | 같은 출처 |
| L4 | 사회적 상호작용(Pillar 4) | 결과 화면에서 친구·선생님과 나누기 권유, 교사 점검 화면 | 화면 검토 | 같은 출처 |
| L5 | 보상 설계 | 말로 구체적 칭찬, 별·도감은 노력에 따라 늘기만 함, 시간 압박·잃는 장치·무작위 뽑기 없음 | 코드·화면 검토 | https://www.edutopia.org/blog/praise-motivational-kids-apps-carolina-nugent · https://pmc.ncbi.nlm.nih.gov/articles/PMC10448467 · https://arxiv.org/pdf/2203.16175 |
| L6 | 상용 단어앱 공통 기능 | 누르면 듣기, 진행 표시, 오답 다시 보기, 보상·기록, 소리 설정 | 기능 목록 대조 | https://www.splashlearn.com/blog/best-sight-word-apps-for-kids/ · https://www.educationalappstore.com/best-apps/5-best-sight-words-apps-to-help-your-children |
| U1 | 사용성 (Nielsen 10 휴리스틱) | 10개 각각 위반 없음 또는 경미 | 휴리스틱 평가 표 | https://www.nngroup.com/articles/ten-usability-heuristics/ |
| M1 | 마이크로 인터랙션 길이 | 작은 반응 100~200ms, 카드·모달 200~400ms, 500ms 넘는 UI 전환 없음(축하 입자는 0.6초 이내) | CSS·JS의 duration 값 수집 | https://nngroup.com/articles/animation-duration |
| R1 | 반응형 | 1366×768, 1024×768, 768×1024, 390×844에서 가로 스크롤·겹침·잘림 없음 | Playwright 스크린샷 + `scrollWidth <= innerWidth` | PRD 8장 |
| R2 | 큰 화면·배율 채움 (연구원님 지적, 2회차 추가) | 연구원님 PC(2560×1600, 배율 150% → 1707×930·1707×1067, DPR 1.5)와 1920×1080·1280×800·1180×820·820×1180에서 주 콘텐츠 가로 85% 이상, 활동 화면 세로 80% 이상 채움, 활동 화면 핵심 조작이 스크롤 없이 보임 | Playwright(deviceScaleFactor 1.5) 채움 비율 측정 | 연구원님 요청 |

## 2. 100점 채점표

| 범주 | 배점 | 세부 (점수) |
| --- | --- | --- |
| F. 기능 정확성·PRD 준수 | 20 | 활동 4종 끝까지(8), 별 A·B와 혼동쌍(4), TTS 규칙(취소·2번 낭독·감시·음성 없음 화면)(4), `?check`·CSV 경고·우회(2), `node --test` 전부 통과(2) |
| A. 접근성 WCAG 2.2 AA | 20 | axe 위반 0(6), 대상 크기 A3(3), 키보드·초점 A4·A5(5), 대비 A1·A2(2), 끌기 대안·움직임 A6·A7(4) |
| P. 성능·안정성 | 15 | Lighthouse 성능 모바일·데스크톱 90+(5), LCP·CLS·TBT(3), 외부 요청 0·용량 예산(3), 콘솔 오류 0·예외 내성(4) |
| L. 학습 설계·보상 | 15 | Four Pillars L1~L4(8), 보상 설계 L5(4), 공통 기능 L6(3) |
| U. 사용성 | 10 | Nielsen 10 휴리스틱 각 1점 |
| D. 캐릭터·시각 디자인 | 10 | 키트 충실(그림·alt·팔레트·역할)(3), 상태 연결 규칙(3), 시각 완성도·일관성(2), 반응형 R1(2) |
| I. 인터랙션 | 10 | I1~I12 구현 수(5), 줄임 모드 대체(3), 길이 기준 M1(2) |
| 합계 | 100 | |

점수 규칙: 측정 근거가 없으면 0점, 부분 충족은 비례 감점. Lighthouse 점수가 90 미만이면 1점 낮을 때마다 0.5점씩 감점(해당 항목 안에서). axe 위반은 종류 하나당 2점 감점(6점 한도).

## 3. 통과선

- 총점 85점 이상
- 모든 범주 70% 이상 (F 14, A 14, P 10.5, L 10.5, U 7, D 7, I 7)
- Blocker 0건
- `node --test` 전부 통과
- 콘솔 오류 0건

## 4. Blocker 정의 (하나라도 있으면 점수와 관계없이 불합격)

1. 활동 4종 중 하나라도 시작~결과까지 진행할 수 없음(가짜 TTS 기준)
2. 키보드만으로 핵심 흐름(시작→활동 한 판→결과)을 끝낼 수 없음
3. axe serious·critical 위반
4. 콘솔 오류 발생 또는 런타임 외부 요청
5. PRD 핵심 규칙 위반: 혼동쌍 동시 출제, 별 기준 오류, 이전 음성 미취소로 겹침, 음성 없음 화면 누락
6. 소리가 나지 않거나 저장소가 막힌 기기에서 화면이 멈춤
7. 학생 개인정보 수집, island-post 등 타사 IP 사용, 초당 3회 넘는 깜빡임
8. 테스트 실패 또는 건너뛴 테스트·TODO

## 5. 측정 도구와 절차

- 서버: 앱 폴더 `node serve.js`(127.0.0.1). 측정이 끝나면 직접 띄운 서버와 브라우저를 닫습니다.
- 브라우저: Playwright MCP(Chromium). 소리가 꺼져 있으므로 흐름 시험은 가짜 speechSynthesis를 주입하고, 무음 경로는 실제 Chromium 그대로 확인합니다.
- axe-core: 총괄 scratchpad에 설치해 페이지에 주입(앱 폴더에 넣지 않음). 화면마다(시작·지도·활동 4종·결과·도감·점검) 실행합니다.
- Lighthouse: scratchpad에서 `npx lighthouse http://127.0.0.1:<port>/ --preset=desktop` 및 기본(모바일) 실행.
- 독립 판정: 채점 후 oh-my-claudecode:verifier에 코드와 측정 결과만 주고 총괄 결론은 주지 않습니다.
