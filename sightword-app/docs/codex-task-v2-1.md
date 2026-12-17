# Codex 작업 v2-1 — 캐릭터 어댑터, 진행·보상 저장, 에셋 검사, 회귀 테스트

먼저 `AGENTS.md`와 `docs/v2-spec.md`(특히 2·3·6장)를 읽으세요. 계약은 v2-spec 6.1·6.2·6.3이 기준입니다.
같은 시간에 Claude가 `index.html`, `css/`, `js/app.js`, `js/ui.js`를 새로 만들고 있으니 그 파일들은 건드리지 마세요.

## 만들 파일 (이 파일들만 만들거나 고칩니다)

1. `js/characters.js` — 전역 `SWChars`(UMD, `module.exports`도 지원). v2-spec 6.1 계약 전부.
   - 데이터 원본은 `docs/kit-ref/characters.json`(16종). 런타임에 JSON을 읽지 말고 필요한 필드만 파일 안에 넣으세요(`file://`에서도 동작해야 함). description은 짧게 줄여도 됩니다.
   - `line(scene, event, opts)`의 문구는 초3이 읽는 쉬운 한국어로, 2장 표의 캐릭터 역할과 키트 성격(`docs/kit-ref/CHARACTERS.md`)에 맞게 직접 쓰세요. 40자 이하, 오답·놀람 문구에 꾸짖는 말 금지, 다음 행동 포함.
2. `js/progress.js` — 전역 `SWProgress`(UMD). v2-spec 6.2 계약 전부. 시계나 난수에 기대지 말고 결정적으로 동작하게.
3. `tools/check-assets.js` — Node 스크립트. `node tools/check-assets.js`로 실행.
   - `index.html`, `css/*.css`, `js/*.js` 안의 `assets/characters/…` 문자열 참조와, `SWChars.src`·`srcset`이 만들 수 있는 경로(16종 × 상태 4 × 크기 2) 전부가 실제로 있는지 확인.
   - 용량 예산(v2-spec 6.3): 256 WebP 20KB 이하, 512 WebP 60KB 이하, 폴더 합계 4MB 이하. PNG나 다른 형식 파일이 있으면 실패.
   - 결과를 사람이 읽을 수 있게 출력하고, 문제가 있으면 종료 코드 1. 다른 모듈에서 쓸 수 있게 검사 함수를 `module.exports`로도 내보내세요.
4. 테스트(Node 내장 `node --test`, 건너뛰기·TODO 금지)
   - `tests/characters.test.js`: 16종·상태 4개 완비, 경로 규칙, 잘못된 id·state 처리, CAST의 모든 id 존재, 모든 (scene,event) 문구가 40자 이하이고 금지어 없음, stateFor 매핑, nextPose 순환, rng 고정 시 결정적.
   - `tests/progress.test.js`: 기본값, 별 누적, 플래시 완료 +1, completed:false 무시, 임계값마다 정확히 한 명 해금(경계값 2→3, 44→45), 한 번에 여러 명 해금, nextUnlock, best 갱신(더 낮은 별로 덮어쓰지 않음), 깨진 JSON·다른 버전·getItem/setItem 예외·storage null 복구, setSetting 허용 키만, reset, streak 마일스톤.
   - `tests/assets.test.js`: 실제 폴더에 대해 check-assets 검사 함수가 통과하는지 + 가짜 폴더(임시 디렉터리)로 없는 파일·용량 초과·PNG를 잡아내는지.
   - `tests/regression.test.js`: `js/data.js`와 `words.csv`로 레벨 1·2 각각 시드 200개 이상 돌려 듣고 고르기 보기·짝 맞추기 판·문맥 학습 오답 보기에 혼동쌍이 함께 나오지 않음, 한 판 안 중복 없음, 판 크기(10·4·10), `starsA`·`starsB` 경계표(PRD 6.5) 전부.
   - 기존 `tests/data.test.js`는 그대로 통과해야 합니다. `js/data.js`는 고치지 마세요(버그를 찾으면 보고만).

## 끝나면

1. `node --test`와 `node tools/check-assets.js`를 실행하세요.
2. 페인에 아래 형식으로 짧게 보고하세요. 첫 줄 앞부분은 정확히 이 모양이어야 합니다(Claude가 이 줄로 끝을 감지합니다).

```
CODEX-V2-1 결과 | tests: <통과 수> pass, <실패 수> fail | assets: <ok 또는 fail>
만든 파일: …
못 한 것·확인 필요: …
data.js에서 발견한 문제(있으면): …
```
