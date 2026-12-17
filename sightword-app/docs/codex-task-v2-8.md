# Codex 작업 v2-8 — 4회차(연구원님 승인, 저장 로직만)

3회차에서 남은 저장 결함을 고칩니다. 근거 문서는 둘입니다.
- `docs/review-v2-round-3-claude.md`: 로직 검토 높음 3, 중간 2, 낮음 3
- `docs/review-v2-round-3-codex.md`: 네 검토의 위험 1~3, 9

**고칠 파일은 `js/progress.js`와 `tests/progress.test.js`뿐입니다.** `js/app.js`와 다른 화면 파일은 건드리지 마세요. 그래서 app.js가 쓰는 반환 모양은 그대로 둡니다.
- `recordRound`는 `gained, total, newlyUnlocked, best, saved`를 돌려줍니다.
- `reset(expected)`는 `saved, conflict, state`를 돌려줍니다.
- `markSeen`·`setSetting`은 `saved`를 돌려줍니다.

## 할 일
1. **초기화 기준 고정**(로직 높음 1·2, 중간 1, Codex 위험 1)
   - 초기화 표시에 **교사가 확인한 작성자별 순번**(확인한 저장값의 누계)을 함께 저장하세요.
   - 각 탭은 그 순번보다 뒤인 자기 쓰기를 다시 적용합니다. 알림 순서와 `crossed` 조건에 기대지 마세요.
   - 3탭 경합과 "마지막 확인 뒤 `setItem` 직전" 끼어들기에서도 유실이 없어야 합니다.
   - 확인한 두 번째 초기화 뒤 교사가 보지 못한 판이 되살아나는 경우도 없어야 합니다. 이미 지운 세대의 쓰기를 그 다음 세대 너머로 재적용하지 마세요.
2. **빈 키에서 `reset()`**(로직 중간 2): 지울 것이 없으면 세대를 올리지 말거나, 빈 표시를 써서 다른 탭이 알림을 받게 하세요.
3. **저장 문자열 증가 제한**(로직 높음 3)
   - 같은 탭이 새로 고칠 때는 작성자 id를 `sessionStorage`로 유지하세요. 복제된 탭이 같은 id를 쓰지 않게 감지해야 합니다.
   - 더 쓸 일이 확실히 없는 항목을 압축하는 규칙을 두세요.
   - 크기 시험을 추가하세요. 하루 10회 열기 × 3년, 판수 36 이상인 배열형 항목을 포함하고, 20KB 이하를 보장해야 합니다.
4. **쓰기가 막힌 탭의 미저장 판**(Codex 위험 3): 다른 탭의 변경을 읽어 메모리를 교체할 때도 아직 저장하지 못한 내 변경분을 유지하세요. 다음 쓰기에서 합칩니다.
5. **변화 없는 `markSeen`·`setSetting`**(로직 낮음 1, Codex 위험 9): 다른 탭이 이미 같은 값을 저장했으면 `{ saved: true, unchanged: true }`를 반환하세요. 저장소 예외일 때만 `saved: false`입니다.
6. **회귀 시험**
   - 위 경우를 `tests/progress.test.js`에 고정하세요.
   - 검토자의 재현·무작위 교차 스크립트를 실행해 결과를 보고하세요. 위치는 `C:\Users\User\AppData\Local\Temp\claude\s\200199292220\scratchpad\qa\r4-*.js`이고, 사용법은 각 파일 첫 줄에 있습니다.
     - 최소 `node r4-lost-after-reset.js`, `node r4-reset-semantics.js`, `node r4-resurrect.js`, `node r4-empty-key-reset.js`, `node r4-size.js`, `node r4-noop-warning.js`
     - `node r4-fuzz.js 2000 1 3`
   - 그 폴더의 스크립트는 고치지 말고, 필요하면 복사해 쓰세요.
7. `node --test`, `node tools/check-assets.js`를 실행하세요.
8. 브라우저 확인이 필요하면 8097 포트에서 직접 띄웠다가 닫으세요. 8095는 Claude 총괄이 씁니다. 메모리가 부족하니 브라우저는 하나만 쓰세요.

## 보고 (첫 줄 앞부분은 정확히 이 모양)
```
CODEX-V2-8 결과 | tests: <통과 수> pass, <실패 수> fail
고친 것: … (r4 스크립트별 결과 포함)
못 한 것·확인 필요: …
```
