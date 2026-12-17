# 몽글공방 · 동물 친구들

숲과 바다를 여행하는 동물 친구 16종을 양모 펠트 인형의 질감으로 만들었습니다. 작업용 원본 시트와 동물별 설정은 design 폴더에 있습니다. 그림은 각각 기본·기쁨·생각·놀람 네 가지 정지 포즈입니다. 원하는 모습을 한 장씩 쓰거나 페이지 안에서 상태에 따라 교체할 수 있습니다.

## 1. 바로 열기

압축을 모두 풀고 `index.html`을 엽니다. 별도 서버나 계정이 필요하지 않습니다.

- **캐릭터 고르기**에서 친구를 고른 뒤 표정과 표시 형태를 바꿔 보세요. 이미지 저장으로 투명 PNG 512px, WebP 512px 또는 256px를 받을 수 있습니다. HTML 복사 시 브라우저 권한이 제한되면 직접 복사 창이 열립니다.
- **동물 표정 도감**인 `expressions.html`에서는 ‘지도’, ‘수달’, ‘돋보기’처럼 동물이나 동작을 검색할 수 있습니다. 이미지를 누르면 작은 WebP를 저장하고, ‘선택’을 누르면 그 표정으로 편집 화면이 열립니다.
- **활용 예제**인 `examples/note.html`에서 집중할 일 한 가지를 써 보세요. 빈칸 제출 → 놀람, 작성 → 기본, 확인 → 생각, 다 했어요 → 기쁨이 연결됩니다. ‘완료 취소’와 ‘수정하기’로 다시 편집할 수 있습니다. 메모 한 건은 해당 브라우저 저장소에 남습니다. 저장이 제한되면 이 창에서만 유지됩니다.

## 2. 내 사이트에 적용하기

### 그림 한 장

원하는 PNG 또는 WebP 한 장을 이미지 폴더에 복사하고 경로를 맞춥니다.

```html
<img src="assets/characters/solbami-thinking.webp" width="144" height="144"
     alt="접이식 지도를 펼쳐 보는 레서판다 솔밤이">
```

### 카드와 말풍선

내 HTML 파일 옆에 `assets/`와 `kit/` 폴더를 복사하세요. 아래 스타일을 문서의 head에 연결하고 고르기 화면에서 복사한 HTML을 본문에 붙여 넣습니다. 복사한 조각만 표시할 때는 JS가 필요하지 않습니다.

```html
<link rel="stylesheet" href="kit/character.css">
```

### 웹 이벤트에 연결하기

같은 스타일을 연결하고 본문에 아래 예제를 넣으세요. 화면을 처음 열면 수달 물빛이 조개껍데기를 살피고 ‘확인 완료’를 누르면 두 앞발을 맞대며 웃습니다.

```html
<div id="helper" aria-live="polite"></div>
<button id="done" type="button">확인 완료</button>
<script src="kit/mongle.js"></script>
<script>
  const helper = document.getElementById("helper");
  function draw(state, message) {
    helper.innerHTML = Mongle.markup("mulbit", "message", { state, message });
  }
  draw("thinking", "내용을 한 번 더 살펴볼까요?");
  document.getElementById("done").addEventListener("click", () => {
    draw("happy", "확인했어요. 다음 단계로 가 볼까요?");
  });
</script>
```

- `Mongle.markup(id, mode, options)`가 지원하는 형태는 `stamp`(카드), `profile`(프로필), `message`(말풍선)입니다. 고르기 화면의 ‘원본’은 일반 picture 태그를 복사합니다.
- `state`에는 `default`, `happy`, `thinking`, `surprised`를 사용합니다. 말풍선의 `message`를 생략하면 상태별 예문이 표시됩니다. 실제 서비스에서는 처리 결과에 맞게 문구를 지정하세요.
- 하위 폴더에서는 CSS·JS 경로에 `../`를 붙이고 옵션에 `assetBase: "../assets/characters"`를 씁니다. 파일 위치만 필요하면 `Mongle.assetPaths("mulbit", "../assets/characters", "happy")`로 가져옵니다.
- 특정 선택을 바로 열려면 `index.html?character=solbami&state=thinking&mode=message`처럼 지정합니다.

## 3. 디자인과 데이터 수정

| 파일 | 쓸 때 |
| --- | --- |
| `kit/characters.json` | 캐릭터별 ID, 이름, 동물 종류(species), 역할, 컬러, 상태별 감정·동작·추천 장면·대사·대체 텍스트·이미지 경로를 불러올 때 |
| `kit/mongle.js`, `kit/character.css` | 외부 요청 없이 로컬에서 캐릭터를 표시할 때 |
| `design/CHARACTERS.md` | 16종의 설정과 원본 시트 위치를 볼 때 |
| `design/01-*.png`부터 `08-*.png` | AI로 생성한 두 줄짜리 원본 시트에서 디자인을 다듬거나 포즈를 추가할 때 |
| `design/generation-prompts.json` | 각 시트 제작에 사용한 영문 프롬프트 원문을 다시 쓸 때 |
| `PROMPT-REVIEW.md` | 기획 프롬프트와 평가 결과, 확장용 프롬프트를 확인할 때 |

이름과 대사 등을 바꾸려면 JSON의 해당 값을 수정하고 압축을 푼 최상위 폴더에서 `python -B tools/sync.py`를 실행하세요. Python 3.10 이상을 권장합니다. 웹용 데이터와 색상, 동물 표정 도감이 함께 갱신됩니다. 기본 인사와 이미지 정보는 `states.default`에서 자동 복사됩니다. 별도 단일 파일 도감도 다시 만들려면 `python -B tools/atlas.py`를 실행하세요. 설정집은 제작 당시의 기록입니다.

## 4. 동물별 ID

| 이름 | 종류 | ID | 담당 역할 |
| --- | --- | --- | --- |
| 솔밤이 | 레서판다 | `solbami` | 숲길 안내원 |
| 달퐁 | 롭이어 토끼 | `dalpong` | 하루 기록가 |
| 물빛 | 수달 | `mulbit` | 보물 보관인 |
| 새벽 | 물총새 | `saebyeok` | 강변 관찰자 |
| 도람 | 아기 사슴 | `doram` | 계절 달력지기 |
| 점솔 | 고슴도치 | `jeomsol` | 수량 점검원 |
| 포동 | 삼색고양이 | `podong` | 숲길 제빵사 |
| 후추 | 웰시코기 | `huchu` | 운동 짝꿍 |
| 소나무 | 하늘다람쥐 | `sonamu` | 목표 수집가 |
| 노아리 | 흰머리오목눈이 | `noari` | 숲속 우편배달부 |
| 두실 | 알파카 | `dusil` | 색실 배합가 |
| 두박 | 카피바라 | `dubak` | 산책 사진가 |
| 파도롱 | 아기 점박이물범 | `padorong` | 해안 길잡이 |
| 바다미 | 고래상어 | `badami` | 바닷길 설계자 |
| 송울 | 천산갑 | `songul` | 흔적 감정가 |
| 보롱 | 사막여우 | `borong` | 별빛 소원지기 |

## 5. 제작 범위

이 프로젝트를 위해 새 이름과 설정을 정하고 AI로 그림을 만들었습니다. 512px는 투명 캔버스의 출력 규격입니다. 원본 시트에 있는 각 물체의 긴 변은 약 300~440px로, 웹용으로 내보낼 때 크기와 여백을 통일했습니다. 원본 시트 8장과 제작 기록은 웹에서 실행할 때 따로 올릴 필요가 없습니다.

명칭과 디자인에 관한 상표 조사나 법률 검토는 수행하지 않았습니다. 직접 그린 스케치, 수정한 윤곽, 색이나 구성의 선택 등 본인이 새로 만든 부분을 보관하면 이후 작업 과정을 설명할 때 유용합니다. [한국저작권위원회 AI 활용 저작물 등록 안내](https://www.copyright.or.kr/information-materials/publication/research-report/view.do?brdctsno=54851) · [생성형 AI 결과물과 저작권 침해 판단](https://www.copyright.or.kr/gov/nuri/view.do?brdctsno=54252)
