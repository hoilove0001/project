# Codex 작업 v2-2 — 교차 검토 1회차 반영 (로직 모듈 수정)

`docs/review-v2-round-1-claude.md`를 읽으세요. Claude 쪽 code-reviewer가 v2-1 결과를 검토했습니다(높음 0·중간 5·낮음 5).
고칠 수 있는 파일은 v2-1과 같습니다: `js/characters.js`, `js/progress.js`, `tools/check-assets.js`, `tests/characters.test.js`, `tests/progress.test.js`, `tests/assets.test.js`, `tests/regression.test.js`. 그 밖의 파일(`js/app.js`, `js/ui.js`, `index.html`, `css/`)은 Claude가 작업 중이니 건드리지 마세요.

## 고칠 것

1. (#1) `progress.js` 여러 탭 안전: 상태를 바꾸는 함수(`recordRound`, `markSeen`, `setSetting`, `reset`)는 쓰기 직전에 저장소를 다시 읽고 그 위에 변경을 적용. 읽기 실패 시 메모리 상태 사용. `store.reload()` 공개(저장소에서 다시 읽어 메모리 갱신, 상태 복사본 반환). `SWProgress.KEY`로 저장 키 공개(앱이 `storage` 이벤트에서 비교). 저장소 하나를 공유하는 store 두 개 테스트(검토서 재현 3가지 모두).
2. (#2) `js/characters.js`, `js/progress.js`에서 `??`, `?.`, 객체 전개·나머지(`...obj`) 제거(배열 전개도 가능하면 제거). 목표 문법: 사파리 12·크롬 70에서 동작. `const/let`, 화살표 함수, 템플릿 문자열은 괜찮습니다. 테스트 하나 추가: `js/*.js` 전체에 `??`, `?.` 문자열이 코드에 없음(주석 제외 정도면 충분).
3. (#3) check-assets: 대소문자 무시로 `assets/characters/` 참조를 찾고, 실제 파일 경로와 대소문자까지 다르면 오류.
4. (#4) `/`로 시작하는 절대 경로 참조는 오류("file://와 GitHub Pages 하위 경로에서 깨짐"). 기존 테스트 68줄 기대값을 실패로 바꾸기.
5. (#5) check-assets에 정적 검사 추가: `index.html`과 `js/*.js`가 만드는 `<img`(HTML 문자열 또는 `setAttribute`/속성 대입은 판정이 어려우니 index.html의 `<img` 태그만)에 `width`·`height`가 있는지. 첫 화면 300KB 예산은 총괄이 브라우저로 측정하니 넣지 않아도 됩니다.
6. (#6) `reset()`과 `recordRound()`, `setSetting()`, `markSeen()`은 저장 성공 여부를 알 수 있게: 반환 객체에 `saved: true|false` 추가(reset은 `{ saved, state }` 반환). 계약 문서와 다르게 반환 모양이 바뀌는 부분은 보고에 적으세요. 별 20개가 저장된 상태에서 removeItem·setItem이 모두 실패하는 reset 테스트.
7. (#7) `recordRound`가 객체가 아니면 0 결과(`gained:0`), `completed !== true`면 아무것도 더하지 않음, 레벨은 `Number(level)`로 정규화해 1·2만 허용.
8. (#8) 문구: 캐릭터가 "나에게 박수"라고 말하는 문구 → "스스로에게 박수" 등 아이를 칭찬하는 말로. 화면과 무관한 행동("손을 쭉 펴 봐요") 제거. 시작 화면 소리 확인 문구는 "들렸으면 ‘네’를 눌러요"처럼 화면 버튼 이름을 그대로.
9. (#9) check-assets: `js/` 하위 폴더까지 읽기, 모든 `.html` 읽기. `js/characters.js` 밖에서 `assets/characters/` 문자열을 직접 쓰면 경고(실패는 아님, 출력에 표시).
10. (#10) 테스트 보강: null 입력, JSON `null`·`[]`·`42`, `assets.test.js` 폴더 대소문자, `characters.test.js` 탭 번갈아 테스트를 모듈 상태와 무관하게(필요하면 `SWChars._resetTapCycle()` 같은 테스트용 초기화 함수 노출 대신 결정적 설계로).

## 끝나면

`node --test`와 `node tools/check-assets.js`를 실행하고 페인에 보고하세요. 첫 줄 앞부분은 정확히 이 모양:

```
CODEX-V2-2 결과 | tests: <통과 수> pass, <실패 수> fail | assets: <ok 또는 fail>
고친 것: 검토 번호별 한 줄
반환 모양이 바뀐 함수: …
못 한 것·확인 필요: …
```
