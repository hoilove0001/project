# Codex 작업 v2-6 — 재작업 3회차 (마지막 회차): 저장 순서 보장

네가 쓴 `docs/review-v2-round-2-codex.md`의 **H2, M1(저장소 쪽), L3(데이터 쪽)**을 고칩니다. 3회차가 지시서상 마지막 재작업이므로 이번에 끝나야 합니다.
같은 시간에 Claude 쪽이 `js/app.js`, `js/ui.js`, `js/tts.js`, `css/`, `index.html`을 고칩니다. 그 파일들은 건드리지 마세요.

## 고칠 파일
`js/progress.js`, `js/data.js`, `tests/progress.test.js`, `tests/data.test.js` (필요하면 `tests/regression.test.js`)

## 할 일
1. **H2**: 알림 전에 다음 쓰기(설정 변경·markSeen·다음 판)가 끼어들어도, `saved:true`를 받은 모든 판·별·최고 기록·해금이 결국 하나도 사라지지 않게 하세요. "마지막 변경 하나만 기억"하는 구조 대신 순서와 상관없이 합쳐지는 구조를 권합니다(예: 탭별 누적 기록을 키 1개 안에 두고 합산하거나, 알림마다 내 메모리 상태와 새 값을 교환·결합·멱등으로 병합 후 다르면 다시 쓰기). 방식은 네가 고르되 아래를 지키세요.
   - 저장 키는 `SWProgress.KEY` 하나(v2-spec D1). 저장 문자열은 평소 사용(하루 여러 판, 1년)에서 20KB 이하로 유지하고, 그 상한을 테스트로 고정.
   - 공개 API는 동기 그대로: `get, reload, recordRound, nextUnlock, markSeen, setSetting, reset`. 반환 모양(`gained, total, newlyUnlocked, best, saved`)도 유지. Web Locks 같은 비동기 API에 의존하지 말 것(하한 iPadOS 14.5).
   - 예전 형식(v2 1·2회차가 저장한 값)을 읽으면 그대로 이어받아야 합니다(마이그레이션 테스트).
   - 회귀 테스트: 리뷰의 재현 순서 그대로(독립 VM 또는 store 2개, A 0개 읽음 → B 듣기 3개 저장 → A 플래시 1개 저장 → 알림 전 A 효과음 끔 → 알림 처리) 뒤 2판·4개·새벽 해금. 알림 순서를 바꾼 변형 2개 이상도 추가.
2. **M1**: `reset(expected)`를 추가하세요. `expected`는 교사가 확인한 `get()` 결과입니다. 쓰기 직전 다시 읽은 저장값의 전체 진행(별·판·최고·해금·met·fresh·설정)이 `expected`와 다르면 지우지 말고 `{ saved: false, conflict: true, state: get() }`를 반환합니다. 같으면 지우고 `{ saved: true, state }`. 인자 없이 부르면 지금처럼 동작(호환). 초기화 뒤 다른 탭이 옛 기록을 되살리지 않는 기존 보장도 유지하세요. app.js는 Claude 쪽이 `reset(확인한 스냅샷)`으로 바꿉니다.
3. **L3**: `SWData.availability()`의 각 활동 결과에 `usable`(혼동쌍 제외 후 수)을 추가하세요. `count`는 원본 수 그대로. 리뷰 예(`the, his, two, too`만 있을 때 레벨 2 짝 맞추기 → usable 3)로 테스트.
4. `node --test`, `node tools/check-assets.js` 실행.

## 보고 (첫 줄 앞부분은 정확히 이 모양)
```
CODEX-V2-6 결과 | tests: <통과 수> pass, <실패 수> fail
고친 것: …
못 한 것·확인 필요: …
```
