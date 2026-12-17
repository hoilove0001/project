# 교차 검토 v2 1회차 — Claude(oh-my-claudecode:code-reviewer)가 Codex 로직을 검토

검토일: 2026-12-13. 대상: `js/characters.js`, `js/progress.js`, `tools/check-assets.js`, `tests/characters.test.js`, `tests/progress.test.js`, `tests/assets.test.js`, `tests/regression.test.js`.
기준: `docs/v2-spec.md` 6.1~6.3, `AGENTS.md`, `../PRD.md` 2.2·3.4·6.5, `docs/kit-ref/characters.json`. 앱 파일은 고치지 않았고 재현은 scratchpad 임시 스크립트로 했습니다.

## 확인한 것
- `node --test` 67 통과, 실패·건너뛰기·TODO 0. `node tools/check-assets.js` 통과(128개, 3,252,714 B). 대상 파일 `node --check` 통과.
- 브라우저와 같은 vm 환경에서 새 전역은 `SWChars`, `SWProgress` 둘뿐.
- 캐릭터 데이터(16종 순서·이름·종·역할·소개·팔레트·상태 4개 label·action·alt·경로 128개)가 원본과 deepEqual로 일치.

## 발견 사항

| # | 심각도 | 제목 | 위치 | 근거·재현 | 고칠 방향 |
| --- | --- | --- | --- | --- | --- |
| 1 | 중간 | 탭 두 개면 별·친구·초기화 기록이 덮어써짐 | `js/progress.js:86, 88-94, 128, 143, 149` | create 때 한 번만 읽고 이후 메모리 전체를 씀. A에서 별 12개 → 옛 상태의 B에서 플래시 1판 → 저장 별 1개·해금 0명. B에서 설정만 바꿔도 A의 별이 0. A에서 기록 지운 뒤 B에서 한 판 하면 별이 되살아남 | 쓰기 직전 다시 읽고 변경 적용, `store.reload()` 공개, 앱은 `storage` 이벤트에서 reload, 저장소 공유 store 2개 테스트 |
| 2 | 중간 | ES2020 문법(`??`, `?.`) | `js/progress.js:26, 75, 80, 112` | 사파리 13.1(iOS 13.4) 미만·크롬 80 미만에서 구문 오류 → `SWProgress` 없음 → 첫 화면도 안 그려짐. 다른 파일은 더 낮은 문법 | 명시적 검사로 교체, `js/*.js`에 `??`·`?.` 없는지 테스트. `characters.js:11` 객체 나머지 문법도 같은 기준 검토 |
| 3 | 중간 | 폴더 대소문자가 다른 참조를 못 찾음 | `tools/check-assets.js:39` | `Assets/Characters/friend0.webp` 참조가 `ok:true`. GitHub Pages(리눅스)에서 404 | 대소문자 무시로 찾고 실제 경로와 정확히 비교해 다르면 오류 |
| 4 | 중간 | `/assets/characters/…` 절대 경로 통과 | `tools/check-assets.js:108`, `tests/assets.test.js:68` | 앞 `/`를 잘라 정상 처리. file://·Pages 프로젝트 사이트에서 깨짐. 테스트가 이 형태를 정상으로 굳힘 | `/`로 시작하는 참조는 오류, 테스트도 실패 기대로 |
| 5 | 중간 | "첫 화면 이미지 합계 300KB" 예산 미검사 | `tools/check-assets.js:9-11`, `docs/v2-spec.md:111` | 20KB·60KB·4MB만 검사. width·height·lazy·async 규칙도 미검사. (지시서 `codex-task-v2-1.md`가 이 예산을 빠뜨림 — 지시서 책임) | 첫 화면 이미지 검사 추가 또는 수동 항목 명시 |
| 6 | 낮음 | 기록 지우기 실패가 성공처럼 보임 | `js/progress.js:152-159` | 별 20개 저장 상태에서 removeItem·setItem 모두 예외 → reset()은 undefined, 메모리 0, 다시 열면 20 | 저장 성공 여부 반환, 앱이 실패 안내, 테스트 추가 |
| 7 | 낮음 | 잘못된 입력 처리 빈틈 | `js/progress.js:107, 114` | `recordRound(null)` TypeError, `completed:0`·`'no'`도 완료로 셈, 레벨 `'1'` 무시 | 객체 아니면 0 결과, `completed !== true`면 건너뜀 |
| 8 | 낮음 | 어색한 문구 | `js/characters.js:396, 375, 360, 256` | "나에게 박수를 쳐 줘요"는 캐릭터가 박수를 달라는 뜻으로 읽힘, "손을 쭉 펴 봐요"는 화면과 무관, "대답해 주세요"는 행동이 모호 | "스스로에게 박수", "들렸으면 ‘네’를 눌러요" 등 |
| 9 | 낮음 | check-assets 검사 범위 빈틈 | `tools/check-assets.js:14-21, 43-46` | 하위 폴더 js, 다른 HTML, 문자열 이어 붙인 경로, 백슬래시·이스케이프 경로 미검사(지금은 ui.js가 SWChars.src만 써서 실피해 없음) | 하위 폴더까지, `characters.js` 밖의 `assets/characters/` 직접 사용은 경고 |
| 10 | 낮음 | 테스트 빈틈 | `tests/progress.test.js`, `tests/assets.test.js:132`, `tests/characters.test.js:125-138` | 탭 두 개·기록 있는 초기화 실패·null 입력 테스트 없음, "대소문자 거부"가 파일 이름만 봄, 탭 번갈아 테스트가 모듈 상태에 의존(순서 민감), "다음 행동 포함" 미검증 | 테스트 추가·격리 |

## 잘된 점
- 캐릭터 테스트가 원본 JSON과 직접 대조(동어반복 아님), 반환 객체 동결.
- 해금 경계를 문턱마다 n−1·n 양쪽에서 확인, 늦은 해금 목록의 다중 해금도 시험.
- 불러올 때 계약 밖 필드(이름·기기 정보·`__proto__`) 버림, 저장 키 하나.
- 별 계산이 시계·난수에 기대지 않음을 vm 테스트로 증명.
- `regression.test.js`: 혼동쌍을 PRD 목록과 독립 대조, 시드 256개, 판 크기, 별 경계 5→6·8→9·3→4·6→7 확인.

## 요약
높음 0 · 중간 5 · 낮음 5. 계약 6.1·6.2 함수 이름·인자·반환·기본값은 충족. 6.3은 첫 화면 예산 검사 누락으로 일부 충족.
개인정보: 이름·기기 정보 저장 없음. `best`·`rounds`는 v2-spec 7장 D1 문구("별 합계와 해금 목록만")보다 넓음 → 총괄이 D1 문구를 실제 저장 범위에 맞게 고침.

## 총괄 조치
- 1~4, 6~8, 10과 9의 경고 기능 → Codex 작업 `docs/codex-task-v2-2.md`.
- 5 → 첫 화면 이미지 합계는 Lighthouse·네트워크 기록으로 총괄이 측정(평가 문서에 기록). check-assets에는 img 속성 규칙(width·height) 정적 검사만 추가.
- 1의 앱 쪽 `storage` 이벤트 연결 → 화면 담당(app.js).
