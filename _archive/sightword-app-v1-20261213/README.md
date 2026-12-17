# Sight Words · 영어 단어 소풍 (초3 sight word 학습 웹앱)

PRD v1.2(`../PRD.md`) 1차 버전 구현. 서버·데이터베이스·외부 CDN 없이 HTML·CSS·JavaScript와 `words.csv`만으로 동작한다.

## 로컬에서 열기

1. 이 폴더의 **`로컬에서-열기.cmd`** 를 더블클릭 → 브라우저에 `http://localhost:8080/` 이 열린다.
   (Node.js 또는 Python 필요. 창을 닫으면 앱도 닫힌다. 다른 컴퓨터에서는 접속할 수 없다.)
2. 교사용 점검 화면: 주소 끝에 `?check` → `http://localhost:8080/?check`
3. `index.html`을 바로 더블클릭하면 브라우저가 `words.csv` 읽기를 막는다. 이때는 화면 안내대로 `words.csv`를 직접 고르면 된다.

## 파일

| 파일 | 내용 | 작성 |
|---|---|---|
| `index.html` | 화면 틀 | Claude |
| `css/tokens.css` | Meadow Picnic 디자인 시스템 토큰(원본 복사) | 디자인 키트 |
| `css/app.css` | 화면 스타일, Andika 글꼴 연결 | Claude |
| `js/data.js` | CSV 읽기·검증(PRD 4.5), 혼동 쌍, 문제 출제, 별 계산 | Codex |
| `js/tts.js` | 음성 선택·대기·재생 취소·실패 시 다음 음성(PRD 7장) | Claude |
| `js/app.js` | 시작·레벨·활동 4종·결과·교사 점검 화면 | Claude |
| `tests/data.test.js` | 데이터 로직 자동 테스트 (`node --test`) | Codex |
| `fonts/` | Andika(SIL OFL 1.1) — 라이선스 `fonts/OFL-Andika.txt` | |
| `words.csv` | 단어·예문·해석·오답 보기 (교사가 수정) | 교사 |
| `serve.js`, `로컬에서-열기.cmd` | 로컬 미리보기용 | Claude |

## 단어 수정

`words.csv`를 엑셀에서 고친 뒤 **CSV UTF-8(쉼표로 분리)** 로 저장 → 브라우저 새로고침 → `?check`에서 단어 수와 경고 확인 (PRD 11장).

## 테스트

```
node --test
```

## 디자인 메모

- 색·질감·버튼 모양은 `meadow-picnic-design-system-v1`의 토큰을 썼다.
- `island-post-web-kit-v2`(동물의 숲 캐릭터 팬 일러스트)는 **넣지 않았다.** 캐릭터 권리가 Nintendo에 있고 키트 문서도 공개 서비스 사용에 별도 권한이 필요하다고 적고 있어, 학생에게 공개할 앱에는 맞지 않는다.
- 짝 맞추기 카드 뒷면은 소리(청록)·단어(노랑)로 색을 나눴다. 초3이 소리 카드를 먼저 듣고 같은 단어 카드를 찾게 하려는 설계이며, PRD에 정해지지 않은 부분이라 교사 확인이 필요하다.
