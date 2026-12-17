# Codex 작업 v2-4 — 재작업 2회차 (progress.js 두 탭 동시 저장)

`docs/eval-v2-round-1.md`(1회차 82.5점, 미달)와 네가 쓴 `docs/review-v2-round-1-codex.md`의 "두 탭의 동시 저장이 한 판과 해금을 덮어쓸 수 있음" 항목을 다시 보세요.
같은 시간에 Claude 쪽이 `js/app.js`, `js/ui.js`, `js/tts.js`, `css/`, `index.html`을 고칩니다. 그 파일들은 건드리지 마세요.

## 고칠 파일
`js/progress.js`, `tests/progress.test.js` (필요하면 `tests/regression.test.js`)

## 할 일
1. 두 store가 같은 저장소를 공유할 때, 한쪽의 `recordRound`가 다른 쪽이 그 사이 저장한 별·최고 기록·해금·fresh를 잃지 않게 하세요. 쓰기 직전 다시 읽고 "증가분만 적용"하는 방식(별 += gained, best = max, unlocked/fresh/met = 합집합, rounds += 1, settings는 바뀐 키만)으로 병합하세요. `reset`만 전체를 덮어씁니다.
2. 반환 모양(`gained, total, newlyUnlocked, best, saved`, reset의 `{ saved, state }`)은 바꾸지 마세요. app.js가 그대로 씁니다.
3. 테스트: 교차 검토에서 재현한 순서(Node 메모리 저장소 공유 store 2개, 번갈아 recordRound·setSetting·markSeen)로 별 합계·해금 목록이 합쳐지는지, reset 뒤 다른 store가 옛 상태를 되살리지 않는지(쓰기 직전 다시 읽기).
4. `node --test`, `node tools/check-assets.js` 실행.

## 보고 (첫 줄 앞부분은 정확히 이 모양)
```
CODEX-V2-4 결과 | tests: <통과 수> pass, <실패 수> fail
고친 것: …
못 한 것·확인 필요: …
```
