# 세계사 지구본 (history-globe)

아이와 함께 보는 iPad용(가로·세로) 3D 세계사 지도예요. 연도 막대를 옮기면 그 해의 나라 영토가 지구본에 그려지고, 나라나 사건을 누르면 아이에게 읽어 주기 좋은 짧은 설명이 나와요.

- 연도 막대 2줄: 위는 기원전 3400년~지금을 비선형으로, 아래는 고른 구간을 1년 단위로 보여 줘요.
- 대륙 버튼 6개: 누르면 지구본이 그 대륙으로 돌아가요.
- 지구본 | 목록 보기: 목록에서는 그해의 나라와 사건을 지역별 칸으로 보여 줘요(연도 막대는 같아요).
- 같은 때 다른 곳에서는: 나라나 사건을 고르면 그때의 우리나라와 다른 지역의 사건·나라를 이어서 보여 줘요.
- 한반도 영토는 국사편찬위원회·한국민족문화대백과사전 등의 서술을 근거로 직접 그렸어요(`data/korea/SOURCES.md`).
- 한국사: 첫 화면 '한국사'는 지구본을 한반도 가까이 연다(`index.html?korea=1`, `&era=goryeo`). 인물은 연표 보기의 '우리나라'·'인물'·'🎵 노래 속 인물' 거르개로 본다. 옛 `korea.html` 주소는 같은 내용을 여는 새 주소로 넘긴다.
- 퀴즈(`quiz.html`, 위 막대 '퀴즈'): 국기·수도·랜드마크·한국사 인물을 세 개 중에서 골라요. 날마다 '오늘의 문제' 5개, 갈래별 10문제(7개 넘게 맞히면 스티커). 기록은 이 기기에만 남아요. 문제 자료는 `content/quiz/`.
- 모든 카드는 화면에 보이고, 한소쌤이 확인하지 않은 카드에는 '미확인' 표시가 붙어요. 뺄 카드는 `content/cards/review-state.json`의 `hide`로 숨겨요(`?dev=1`이면 숨긴 것도 보여요). CONTRACT.md '확인 상태'.
- 계정: 처음 화면 아래 '계정'(account.html)에서 틈틈의 세계 가족 계정(이메일)으로 로그인해요. 관리자는 '카드 확인'(admin.html)에서 카드를 하나씩 확인해요. 연결 방법은 `supabase/README.md`.

## 실행

```bash
python3 -m http.server 8770
```
그 뒤 `http://localhost:8770`을 열어요.

## 데이터 다시 만들기

`tools/README.md`를 보세요. 원본 데이터(`raw/`)는 저장소에 넣지 않아요.

## 한국사 페이지 내용

- 지침: `content/korea/GUIDE.md`, 인물 목록: `content/korea/people-list.json`
- 검토 파일(`content/review/K*.json`)을 `python3 tools/merge_korea.py`로 합쳐요. 한국민족문화대백과 근거 주소를 실제로 열어 이름이 나오는지 확인하고, 통과하지 못하거나 '확인 필요' 표시가 있으면 공개하지 않아요(`content/korea/MERGE-REPORT.txt`).
- 한반도 바탕 지도는 Natural Earth 지형 그림을 잘라 썼고(`data/korea/page/`), 영토는 `python3 tools/build_korea_page.py`로 만들어요.

## 출처

- 세계 국경: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria) v0.2.2, Seshat Global History Databank, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 단순화·분할하고 한국사 영역을 잘라냈어요.
- 지형 그림: [Natural Earth](https://www.naturalearthdata.com/) (퍼블릭 도메인)
- 나라 이름: [Wikidata](https://www.wikidata.org/) (CC0)
- 한반도 영토 근거 문헌: `data/korea/SOURCES.md`
- 자세한 출처: `data/ATTRIBUTION.md`
- 앱 아이콘과 디자인 시안: Google Flow로 만들었어요(`design/`).

## 아이 기록 / 어른 테스트 기록

- 첫 화면 제목 '세계사 지구본'을 1.2초 길게 누르면 '누구 기록으로 쓸까요?' 창이 열려요. '어른 테스트'로 바꾸면 퀴즈·카드 긁기 기록과 화면 설정이 따로 쌓이고, 아이 기록은 건드리지 않아요.
- 테스트 중에는 모든 화면에 귤색 테두리와 위 가운데 '테스트 중' 표가 보여요. 표를 누르면 같은 창이 열려요.
- 만든 곳: `app/profile.js`(모든 화면 HTML이 다른 스크립트보다 먼저 읽음). 테스트일 때 'hg'로 시작하는 localStorage 칸을 '이름~test' 칸으로 돌려 써서, 화면 모듈은 고치지 않아도 돼요.
