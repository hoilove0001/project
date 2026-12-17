# v2 기획서 — 몽글 단어숲 (몽글공방 동물 친구들 적용판)

작성: 세션 2 Claude 총괄, 2026-12-13. 품질 기준은 `docs/quality-standard.md`, 기능 기준은 `../PRD.md` v1.2입니다.
v1의 학습 규칙(PRD 6·7장, 별점, 혼동쌍, `?check`)은 그대로 두고, 화면·캐릭터·인터랙션·보상만 새로 만듭니다.

## 1. 제품 한 줄

초3 학생이 숲길을 따라 걷듯 레벨과 활동을 고르고, 활동마다 맡은 몽글 친구가 듣기·생각하기·놀람·기쁨으로 반응하며, 모은 별로 숨어 있던 숲 친구를 도감에 하나씩 만나는 단어 연습 앱.

## 2. 캐릭터 배치 (최종 결정)

| 화면·활동 | 캐릭터 (id) | 이유 |
| --- | --- | --- |
| 시작(소리 확인)·홈·레벨 지도·활동 숲길 | 솔밤이 `solbami` (레서판다, 숲길 안내원) | 길 안내 역할 그대로 |
| 플래시카드 | 달퐁 `dalpong` (롭이어 토끼, 하루 기록가) | 수첩에 적어 두는 역할 |
| 듣고 고르기 | 보롱 `borong` (사막여우, 큰 귀) | 큰 귀 → 잘 듣기 |
| 짝 맞추기 | 물빛 `mulbit` (수달, 보물 보관인) | 짝 지은 카드를 보물처럼 모음 |
| 문장 빈칸(문맥 학습) | 노아리 `noari` (흰머리오목눈이, 우편배달부) | 편지 속 빠진 단어 채우기 |
| 결과(별 세기) | 점솔 `jeomsol` (고슴도치, 수량 점검원) | 별 개수 세기 |
| 교사 점검 `?check` | 송울 `songul` (천산갑, 흔적 감정가) | 돋보기로 점검 |
| 친구 도감 | 소나무 `sonamu` (하늘다람쥐, 목표 수집가) | 모으기 |

나머지 8종(새벽·도람·포동·후추·두실·두박·파도롱·바다미)은 도감에서 별을 모으면 만나는 "숨은 친구"입니다.

## 3. 상태 연결 규칙

| 상황 | 상태 | 문구 원칙 |
| --- | --- | --- |
| 화면에 들어옴, 첫 방문 | `default` | 다음에 할 행동 한 가지 ("단어를 듣고 골라 보세요") |
| 낭독 중·대기 중·데이터 준비 중 | `thinking` | 무엇을 기다리는지 ("잘 들어 보세요") |
| 오답, 입력 누락, 소리 없음 | `surprised` | 꾸짖지 않음, 다시 할 행동 ("다른 단어도 들어 볼까요?") |
| 정답, 완료, 새 친구 | `happy` | 짧은 칭찬 + 다음 행동 |

- 캐릭터는 단어보다 작게, 화면 가장자리(말풍선 포함)에 둡니다. 단어 카드가 시선의 중심입니다.
- 말풍선 문구는 시각 표시만 하고 TTS로 읽지 않습니다(영어 낭독과 겹치지 않게). 화면 읽기 프로그램에는 `aria-live="polite"`로 전달합니다.
- 이미지 `alt`는 키트의 상태별 alt를 그대로 씁니다. 장식용 반복 이미지(도감 썸네일 목록 등)는 이름을 텍스트로 함께 주고 alt를 짧게 합니다.

## 4. 화면 흐름

```
[시작: 소리 확인(솔밤이)] → [숲길 지도: 레벨 1 / 레벨 2 (솔밤이)] → [활동 숲길: 4개 활동 정거장]
      → [활동 진행(담당 친구)] → [결과(점솔) + 새 친구 알림] → 다시 하기 / 다른 활동 / 처음으로
[친구 도감(소나무)] 상단 막대에서 언제든 열기     [교사 점검 ?check (송울)]
```

- 상단 막대: 앱 이름, [처음으로], [친구 도감 ★N], [소리 켜기/끄기]. 모든 화면에 [처음으로](PRD 5.4).
- 시작 화면의 음성 점검 흐름, "Please tell your teacher" 화면, 교사 우회는 v1 동작을 그대로 유지합니다.

## 5. 인터랙션 목록

길이는 `quality-standard.md`의 마이크로 인터랙션 기준(대부분 150~400ms, 큰 전환 500ms 이하)을 따릅니다. 모든 항목은 `prefers-reduced-motion: reduce`이거나 앱 설정 [움직임 줄이기]가 켜지면 아래 대체 동작으로 바뀝니다.

| # | 인터랙션 | 기본 동작 | 줄임 모드 대체 |
| --- | --- | --- | --- |
| I1 | 캐릭터 누르기 | 살짝 튀어 오르고 다음 포즈로 바뀌며 짧은 말(캐릭터 소개·응원) | 포즈와 말만 바뀜(움직임 없음) |
| I2 | 숲길 지도 | 레벨이 숲길 위 정거장으로 놓이고, 고르면 솔밤이가 그 정거장으로 이동 | 이동 없이 바로 선택 표시 |
| I3 | 정답 입자 | 잎·별 입자 12~16개가 0.6초 안에 퍼짐 | 입자 없음, 정답 테두리·체크 표시만 |
| I4 | 연속 정답 | 처음 시도 정답 3·5·7·10번째에 "연속 N번" 배지 | 배지만(튀는 효과 없음) |
| I5 | 친구 도감 | 별을 모으면 숨은 친구 해금, 새 친구 등장 카드(뒤집기), localStorage 저장 | 뒤집기 대신 페이드 없이 바로 표시 |
| I6 | 문장 빈칸 끌어다 놓기 | 보기 칩을 빈칸으로 드래그(포인터), 누르기만 해도 같은 결과 | 동일(드래그는 선택 사항, 누르기·Enter가 기본) |
| I7 | 3D 카드 뒤집기 | 플래시카드·짝 맞추기 카드가 Y축으로 뒤집힘(300~400ms) | 뒤집기 대신 즉시 면 교체 |
| I8 | 효과음 켜기·끄기 | 상단 막대 토글, WebAudio로 만든 짧은 소리(외부 파일 없음), 설정 저장 | 해당 없음 |
| I9 | 화면 전환 | 들어오는 화면이 살짝 올라오며 나타남(250ms 이하) | 즉시 교체 |
| I10 | 포인터 시차 | 홈·지도 배경 나무층이 포인터를 따라 몇 px 이동(마우스 기기만) | 끔 |
| I11 | 진행 막대 | 문제 번호와 함께 숲길 발자국이 하나씩 채워짐 | 동일(애니메이션 없음) |
| I12 | 결과 별 세기 | 점솔이 별을 하나씩 세며 별이 차례로 켜짐 | 한 번에 표시 |

## 6. 모듈과 파일 소유

| 파일 | 담당 | 내용 |
| --- | --- | --- |
| `index.html`, `css/app.css`, `css/mongle.css`(키트 팔레트), `js/ui.js`(새 UI 도우미), `js/app.js` | Claude | 화면, 스타일, 캐릭터 연출, 인터랙션 |
| `js/tts.js` | Claude (v1 유지) | 변경 최소 |
| `js/data.js`, `tests/data.test.js` | Codex (v1 유지) | 변경 없음. 회귀 테스트만 추가 |
| `js/characters.js`, `tests/characters.test.js` | Codex | 캐릭터 목록·상태·문구 어댑터 |
| `js/progress.js`, `tests/progress.test.js` | Codex | 별 저장, 해금 규칙, 설정, 연속 정답 |
| `tools/check-assets.js`, `tests/assets.test.js` | Codex | 참조 파일 존재·용량 예산 검사 |
| `tests/regression.test.js` | Codex | 혼동쌍·별점 회귀 |

### 6.1 `js/characters.js` 계약 (전역 `SWChars`, UMD)

- 데이터는 파일 안에 넣습니다(`file://`에서 JSON을 읽을 수 없음). 원본: `docs/kit-ref/characters.json`.
- `SWChars.ids` → 16개 id 배열(키트 순서).
- `SWChars.get(id)` → `{ id, name, english, species, role, description, palette:{field,ink,tint}, states:{default|happy|thinking|surprised:{label, action, alt}} }`. 없는 id면 `null`.
- `SWChars.src(id, state, size)` → 상대 경로. `size`는 `'sm'`(256, 기본) 또는 `'lg'`(512). 예: `src('borong','happy','sm')` → `assets/characters/borong-happy-256.webp`, `src('borong','default','lg')` → `assets/characters/borong.webp`. 잘못된 state는 `default`로.
- `SWChars.srcset(id, state)` → `"…-256.webp 256w, ….webp 512w"`.
- `SWChars.alt(id, state)` → 키트 상태별 alt.
- `SWChars.CAST` → `{ start, home, levels, activities, flash, listen, match, context, result, check, collection }` → id (2장 표).
- `SWChars.stateFor(event)` → `enter|idle→default`, `listening|waiting|loading→thinking`, `wrong|missing|novoice→surprised`, `correct|complete|unlock|streak→happy`. 모르는 event는 `default`.
- `SWChars.line(scene, event, opts)` → `{ id, state, text }`. `scene`은 CAST 키, `event`는 위 이벤트 + `tap`. `opts.rng`(테스트용 난수), `opts.count`(연속 정답 수), `opts.name`(새 친구 이름). 각 (scene,event)에 문구 2~4개, 쉬운 한국어, 40자 이하, 오답 문구에 "틀렸", "땡", "아니야" 같은 단어 금지, 다음 행동을 포함. `tap`은 그 캐릭터 소개(키트 description 요약)와 응원 문구를 번갈아.
- `SWChars.nextPose(current)` → 캐릭터 누르기용 상태 순환 `default→happy→thinking→surprised→default`.

### 6.2 `js/progress.js` 계약 (전역 `SWProgress`, UMD)

- 개인정보 없음: 이름·기기 정보 저장 금지. 저장 키 `mongle-wordforest-v1` 하나.
- `SWProgress.create(storage, opts)` → 저장소 객체. `storage`는 localStorage 모양(`getItem/setItem/removeItem`)이거나 `null`(메모리만). 읽기·쓰기 예외(사생활 보호 모드, 용량 초과)와 깨진 JSON, 다른 버전은 기본값으로 복구하고 앱을 멈추지 않습니다.
- 상태: `{ version:1, stars:0, rounds:0, best:{ 'L1:listen':3, … }, met:[id…], unlocked:[id…], fresh:[id…], settings:{ sound:true, reduceMotion:false } }`
- `store.get()` → 상태 복사본.
- `store.recordRound({ level, activity, stars, completed })` → `{ gained, total, newlyUnlocked:[id], best }`. 별 활동은 받은 별(1~3)을 더하고, 플래시카드 완료는 별 1개로 셉니다(결과 화면 표시는 PRD대로 "완료"). `completed:false`면 아무것도 더하지 않음.
- 해금 규칙(순수 함수 `SWProgress.unlockOrder`, `SWProgress.thresholdFor(id)`): 활동 담당 8종은 처음부터 "만난 친구". 숨은 8종은 누적 별 3·6·10·15·21·28·36·45개에서 순서대로 해금(새벽→도람→포동→후추→두실→두박→파도롱→바다미).
- `store.nextUnlock()` → `{ id, need }` 또는 `null`(모두 해금).
- `store.markSeen(id)` → `fresh`에서 제거.
- `store.setSetting(key, value)` (`sound`, `reduceMotion`만 허용).
- `store.reset()` → 기본값(교사 점검 화면에서만 사용).
- `SWProgress.streak()` → `{ hit(firstTry) → { count, milestone } , reset() }`. 처음 시도 정답이면 count+1, 아니면 0. milestone은 3·5·7·10에서 그 수, 아니면 0.

### 6.3 에셋 규칙

- `assets/characters/`에는 키트 WebP만(256·512) 둡니다. PNG 금지.
- `<img>`에 `width`·`height`를 쓰고, 화면 밖·도감 썸네일은 `loading="lazy"`, `decoding="async"`. 큰 표시에는 `srcset`.
- 예산: 256 WebP 한 장 20KB 이하, 512 WebP 한 장 60KB 이하, `assets/characters` 합계 4MB 이하, 첫 화면에서 받는 이미지 합계 300KB 이하.

## 7. 연구원님 결정 필요 (추천 기본값으로 진행 중)

| # | 내용 | PRD 조항 | 추천 기본값(적용함) |
| --- | --- | --- | --- |
| D1 | 별·도감 진행을 기기에 저장 | 2.2 "진도·점수 저장 제외" | 이 기기 브라우저(localStorage)에만, 이름 없이 별 합계·판 수·활동별 최고 별·해금 목록·설정만 저장(키 1개). 교사 점검 화면에 [기록 지우기]. 공용 태블릿이면 반 전체가 함께 모으는 도감이 됨 |
| D2 | 플래시카드 완료를 도감 별 1개로 셈 | 6.1 "별 없이 완료" | 결과 화면은 "완료"만, 도감 진행 문구에만 +1 |
| D3 | 효과음 켜기·끄기 설정 저장 | 6.0 "정답 효과음" | 기본 켬, 설정만 저장 |
| D4 | 짝 맞추기 카드 뒷면 색 구분(소리=청록, 단어=노랑) | 미정(v1 남은 결정) | v1처럼 구분 유지 + 아이콘·글자로도 구분 |
| D5 | 문장 빈칸 끌어다 놓기 | 6.4는 "고른다" | 누르기가 기본, 끌어다 놓기는 추가 방법 |

## 7-1. 브라우저 지원 하한 (1회차 교차 검토 뒤 결정)

iPadOS·Safari 14.5 이상, Chrome·Edge·Whale 90 이상. 근거: 캐릭터 그림이 WebP(Safari 14부터), flex `gap`(Safari 14.1부터). 그보다 옛 기기에서는 그림 대신 alt와 이름이 보이며 학습 흐름은 동작해야 합니다. 교사가 기기 점검(PRD 7.5) 때 함께 확인합니다.

## 8. 통과 조건

`docs/quality-standard.md`의 채점표 85점 이상, 모든 범주 70% 이상, Blocker 0건, `node --test` 전부 통과, 콘솔 오류 0건.
