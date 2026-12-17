# 세션 2 인계 지시서 — 몽글 친구들을 적용한 상용 수준 v2와 최종 종합 평가

작성: 세션 1 Claude, 2026-12-13. 세션 1의 맥락이 35만 토큰으로 커져 새 세션에서 이어 가기로 했습니다.
너는 세션 2의 총괄(Claude)입니다. 연구원님의 요청 원문(1장)을 끝까지 수행하고, 마지막에 연구원님께 결과 → 근거 → 연구원님이 할 일 순서로 보고하세요.

## 0. 작업 환경

| 항목 | 값 |
| --- | --- |
| herdr 탭 | `w3:t5` "몽글 단어숲 v2" |
| 왼쪽 페인(너) | `w3:p8`, 작업 폴더는 82번 빌드캠프 폴더(메모리 `codex-pane-collab`가 자동으로 로드됨) |
| 오른쪽 페인(Codex) | `w3:p9`, `codex -C <앱 폴더> -s workspace-write`로 실행. 앱 폴더의 `AGENTS.md`를 읽은 새 세션 |
| 앱 폴더 | `C:\Users\User\Desktop\바이브코딩으로 만드는 나의 수업 웹앱\sightword-app` |
| v1 보존본 | `..\_archive\sightword-app-v1-20261213` (수정 금지, 비교 평가용) |
| 규칙 | 앱 폴더 `AGENTS.md`(공통), `CLAUDE.md`(총괄용) |
| 세션 1 기록 | `docs/session1-record.md` |
| 세션 1 탭 | `w3:t1`(Claude `w3:p1`, 이전 Codex `w3:p7`). 손대지 말 것 |

## 1. 연구원님 요청 원문

**요청 A** (첨부: `Forest-Atlas.html`, `Mongle-Forest-Friends.zip`, `Forest-Prompt-Review.md`, 이미지 `Forest-Friends.jpg`)

> 해당 캐릭터 기반으로 웹앱에 적용해주세요. 오른쪽 왼쪽 페인에 적절한 작업을 부여하여 웹앱을 만들어주세요. 만들고 나서 각각 검토를 하고 클로드 코드에서 해당 검토를 바탕으로 평가를 하여 웹앱의 퀄리티 및 평가를 수행하고 평가가 적절하지 않다면 다시 작업을 수행해서 원하는 퀄리티의 웹앱이 될 수 있도록 해주세요. 저는 개인적인 목적으로 사용하기는 하지만 상용 웹앱 수준을 원합니다. 상용 웹앱에 대한 기준 및 퀄리티를 파악하기 위하여 서치를 통해서 해당 웹앱에 대한 퀄리티 기준을 수립하고 이를 만족하기 위한 웹앱을 만들어주세요. 인터렉티브가 많으면 좋을 것 같습니다. 필요한 도구 및 규칙이 필요하다면 적극 적용해주세요

**요청 B**

> 새 세션에서 하는 것이 타당하다면 새 세션으로 진행해주세요. 그리고 최종적으로 지금까지 세션들을 종합 평가하여 최종 생성물을 만들어주세요

요청 해석: 왼쪽 페인은 Claude(너), 오른쪽 페인은 Codex입니다. 둘이 일을 나눠 만들고, 서로의 결과를 검토합니다. 총괄인 Claude가 그 검토와 측정 근거로 채점하고, 기준에 못 미치면 다시 작업시킵니다. "지금까지 세션들"은 v1을 만든 세션 1과 v2를 만드는 세션 2를 말합니다.

## 2. 입력 자료

모두 `C:\Users\User\Desktop\바이브코딩으로 만드는 나의 수업 웹앱\` 아래에 있습니다.

- `PRD.md`, `words.csv`: 기능 기준. v1이 이것을 구현했습니다.
- `Mongle-Forest-Friends.zip`: 몽글공방 동물 16종. 세션 1이 `C:\Users\User\AppData\Local\Temp\claude\s\307830274129\scratchpad\kits\mongle\Mongle-Forest-Friends\`에 풀어 두었지만 임시 폴더라 지워질 수 있으니, 없으면 zip을 다시 푸세요.
  - `kit/characters.json`: 16종 × 상태 4개(`default` 인사, `happy` 기쁨, `thinking` 생각, `surprised` 놀람). 필드는 id·name·english·species·role·description·greeting·alt·assets·palette(field/ink/tint)이고, 상태별로 label·emotion·action·useCase·alt·message·assets가 있습니다.
  - `assets/characters/{id}[-{state}][-256].webp|png`: 512px PNG·WebP와 256px WebP. 웹에서는 WebP만 복사해서 쓰면 됩니다.
  - `kit/mongle.js`(`window.Mongle`: characters, states, modes, assetPaths, markup), `kit/character.css`(`.mg-{id}` 팔레트, stamp·profile·message 형태), `README.md`, `design/CHARACTERS.md`(성격·역할·첫인사), `expressions.html`(검색 도감), `examples/note.*`(상태 전환 예제).
- `Forest-Atlas.html`: 이미지 128장을 넣은 단일 파일 도감. 크림 바탕(#faf7f0), 잉크색 #35253d, 둥근 파스텔 카드라는 분위기의 기준입니다.
- `Forest-Friends.jpg`: 16종 한눈에 보기.
- `Forest-Prompt-Review.md` 4장: 권장 적용법. 첫 방문은 기본, 검토는 생각, 입력 누락은 놀람, 성공은 기쁨으로 표시합니다. 안내 문구에는 실제로 다음에 할 행동을 쓰고, 키보드와 작은 화면을 지원합니다.
- IP 판단: 사용자가 받은 키트의 자체 설계·AI 생성 캐릭터이므로 사용해도 됩니다. 상표 조사는 하지 않았으므로 최종 보고에 그 한계를 적으세요. island-post(동물의 숲 팬아트)는 계속 쓰지 않습니다.

## 3. 단계와 통과 조건

각 단계의 산출물은 `docs/`에 파일로 남기세요. 세션이 끊겨도 이어 갈 수 있어야 합니다.

### A. 상용 품질 기준 수립 → `docs/quality-standard.md`

- WebSearch(standard)로 여러 주제를 한 번에 조사하세요. 주제: WCAG 2.2 AA(대비, 대상 크기, 초점, 움직임), Core Web Vitals와 Lighthouse 기준값, 아동용 앱 기준(Apple HIG·Kids 카테고리, Google Play 가족 정책·Teacher Approved), 교육용 앱 평가 틀(Hirsh-Pasek 등 2015 "Four Pillars": 능동·몰입·의미·사회적 상호작용), Nielsen 10가지 휴리스틱, 게임화와 보상 설계(아동 대상 과잉 보상 주의), 마이크로 인터랙션과 애니메이션 길이, 상용 단어 학습 앱의 공통 기능.
- 결과물 형식: 항목 | 기준값 | 측정 방법 | 출처 URL 표. 여기에 100점 채점표(범주별 배점), 통과선, Blocker 정의를 붙이세요.
- 권장 통과선: 총점 85점 이상, 모든 범주 70% 이상, Blocker 0건, `node --test` 전부 통과, 콘솔 오류 0건.

### B. 기획 → `docs/v2-spec.md`

- 캐릭터 배치(제안이며 최종 결정은 네가 내립니다): 길잡이·홈·레벨 지도는 솔밤이(숲길 안내원), 플래시카드는 달퐁(수첩), 듣고 고르기는 보롱(큰 귀), 짝 맞추기는 물빛(보물 보관), 문장 빈칸은 노아리(편지), 별 세기·결과는 점솔(수량 점검), 교사 점검은 송울(돋보기), 보상 도감은 소나무(목표 수집)가 맡습니다.
- 상태 연결: 화면에 들어오면 `default`, 낭독을 듣거나 기다리는 중이면 `thinking`, 오답이면 `surprised`(꾸짖지 않는 문구), 정답과 완료 때는 `happy`.
- 인터랙션 후보: 캐릭터를 누르면 반응하고 포즈가 바뀜, 숲길 지도 형태의 레벨·활동 선택, 정답 때 잎·별 입자 효과, 연속 정답 표시, 친구 도감(별을 모으면 친구 해금, localStorage 저장), 문장 빈칸을 끌어다 놓기(누르기로도 가능), 3D 카드 뒤집기, 효과음 켜기·끄기, 화면 전환 효과, 포인터에 따른 가벼운 시차 효과. 모두 reduced-motion일 때 줄이거나 끄는 대체 동작이 있어야 합니다.
- PRD와 충돌하는 항목은 "연구원님 결정 필요" 목록으로 따로 적고, 추천 기본값으로 진행하세요(그 때문에 작업을 멈추지 말 것).

### C. 분담 구현

- Claude(왼쪽): 화면, 스타일, 캐릭터 연출, 인터랙션(`index.html`, `css/`, `js/app.js`, 새 UI 모듈). 디자인은 oh-my-claudecode:designer 서브에이전트를 써도 됩니다.
- Codex(오른쪽): 로직 모듈과 테스트를 맡습니다. 예: 진행·보상 저장과 해금 규칙(`js/progress.js`), 캐릭터 상태·문구 어댑터(`js/characters.js`), 에셋 검사 스크립트(참조 파일 존재·용량 예산), 혼동쌍·별점 회귀 테스트. 지시는 `docs/codex-task-v2-N.md`에 쓰고, 페인에는 "그 파일을 읽고 수행" 한 줄만 보내세요.
- 에셋은 필요한 WebP만 `assets/characters/`로 복사하고, 이미지 크기를 명시하고, 화면 밖 이미지는 지연 로딩하세요.

### D. 교차 검토

- Codex는 Claude의 UI 코드를, Claude(또는 oh-my-claudecode:code-reviewer)는 Codex의 로직을 검토합니다. 결과는 `docs/review-v2-round-N-{codex|claude}.md`에 적습니다. 심각도와 근거(파일:줄, 재현 방법)를 붙이세요.

### E. 평가와 재작업 → `docs/eval-v2-round-N.md`

- 측정 근거를 모으세요. Playwright 스크린샷(1366×768, 1024×768, 768×1024, 390×844), 키보드만으로 한 바퀴 돌기, axe-core 결과(scratchpad에 설치하고 페이지에 주입), Lighthouse 점수(scratchpad에서 `npx lighthouse`, 로컬 서버 대상), 콘솔 오류 수, `node --test` 결과가 필요합니다.
- 채점표로 점수를 매긴 뒤 oh-my-claudecode:verifier에게 독립 판정을 받으세요. 판정에는 코드와 측정 결과를 주고, 네 결론은 주지 마세요.
- 통과선에 못 미치면 수정 과제를 나눠 다시 맡기세요. 최대 3회까지 반복하고, 그래도 미달이면 막힌 점을 그대로 보고하세요.

### F. 종합 평가와 최종 생성물 → `docs/final-evaluation.md`

- 세션 1과 세션 2를 같은 채점표로 비교하세요(v1 보존본도 채점). 과정 평가에는 분담, 교차 검토의 효과, 문제와 대응, 규칙 준수를 넣으세요.
- 최종 생성물은 `sightword-app/`입니다. README를 갱신하고, `로컬에서-열기.cmd`로 실행되는지 확인하세요. 남은 위험과 검증하지 못한 것(실제 소리, iPad·크롬북 실기기)도 적으세요.
- 연구원님께 보고할 때는 결과 → 근거 → 연구원님이 할 일 순서로 쓰고, 최종 파일 경로를 붙이세요.

## 4. 함정과 주의

- Codex 함정(메모리 `codex-pane-collab`): 보내기 전에 입력창이 떠 있는지 `herdr pane read`로 확인하세요. 끝 표시 정규식은 실제 보고에만 걸리게 만들고, 네트워크가 끊겨 멈추면 esc를 누르세요. 훅 신뢰 화면은 Claude가 승인할 수 없습니다.
- Playwright Chromium은 소리가 꺼져 있어 실제 TTS가 시작하지 않습니다. 흐름 시험에는 speechSynthesis 대역을 쓰세요(세션 1 방식). 또 CSS 애니메이션 타임라인이 멈춘 것처럼 보일 수 있습니다.
- Playwright 스크린샷은 작업 폴더(82번 폴더) 아래 `.playwright-mcp/`에만 저장됩니다.
- 이 PC는 메모리가 부족해 백그라운드 서버가 강제 종료된 적이 있습니다. 서버와 브라우저는 다 쓰면 닫고, 직접 띄운 프로세스만 종료하세요.
- 앱 폴더의 `.omx/`는 Codex 쪽 도구 로그입니다. 무시하고 최종 산출물에도 넣지 마세요.
- 외부 발송, 배포, 삭제는 연구원님 승인 없이 하지 마세요. GitHub Pages 배포는 제안만 합니다.
