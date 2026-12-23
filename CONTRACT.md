# 팀 약속 (파일 소유와 데이터 형식)

기획서: `spec-history-globe.md` (결정 D1~D24). 시안: `design/mockup-dark-v2.png`.
모든 경로는 `history-globe/` 기준이다. **각 담당은 자기 소유 경로에만 쓴다.** 다른 담당의 파일은 읽기만 한다.

| 담당 | 쓰는 경로 |
|---|---|
| 데이터 | `tools/`, `raw/`(git 제외), `data/manifest.json`, `data/chunks/`, `data/names.json`, `data/relief.webp`, `data/ATTRIBUTION.md` |
| 화면 | `index.html`, `app/`(js, css), `manifest.webmanifest`, `dev-fixtures/`, `.claude/launch.json` |
| 내용 | `content/descriptions.json`, `content/events.json`, `content/eras.json`, `content/landmarks.json`, `content/README.md` |
| 한국사 | `data/korea/` (korea.geojson, SOURCES.md, 작업 메모) |
| 카드 데이터 | `content/cards/`, `data/cards.json`, `tools/{cards_lib,build_cards,validate_cards}.py`, 이 문서의 '카드' 절. 옮긴 뒤에는 아래 '옮기는 동안'의 옛 형식 파일도 빌드가 쓴다 |

## 공통 규칙
- 연도는 정수. 기원전은 음수, 기원후는 양수, **0년은 없다**. 범위는 양 끝 포함 (`from ≤ y ≤ to`).
- 나라를 가리키는 키는 **위키데이터 QID**(예: `"Q28179"`)다. 없으면 `null`.
- **빌드 번호**는 `version.json` 하나가 원본이다. 화면 HTML의 `const BUILD`는 손으로 고치지 않고 `python3 -I tools/bump_build.py`(다음 번호로 올리고 모든 HTML에 퍼뜨림)로 바꾼다. CI가 `--check`로 불일치를 막는다.
- 글은 모두 UTF-8 JSON. 한국어 이름은 한국 교과서 표기를 따른다(동해, 고구려·발해는 한국사).

## data/manifest.json
```json
{
  "dataset": "Cliopatria v0.2.2",
  "minYear": -3400, "maxYear": 2024,
  "chunks": [ { "from": -3400, "to": -1001, "file": "chunks/m3400_m1001.json" } ],
  "korea": "korea/korea.geojson"
}
```
- `chunks`는 연도 순서이고 서로 이어진다(빈틈 없음). 옛날은 넓게, 현대는 좁게 나눈다.
- 한 나라의 존속 기간이 여러 조각에 걸치면 그 조각마다 들어간다.

## data/chunks/*.json (GeoJSON FeatureCollection)
feature.properties:
```json
{ "id": "c123", "qid": "Q12544", "name": "Byzantine Empire", "type": "POLITY", "from": 395, "to": 1453 }
```
- `type`: `"POLITY"`(색칠) 또는 `"RELATION"`(점선 테두리).
- 좌표는 오래된 iPad에서 돌아갈 만큼 단순화한다. 좌표는 소수점 2자리 정도까지만 남긴다.
- 한국사 영토(`data/korea/korea.geojson`)가 덮는 자리는 잘라낸다(D18). 한국사 파일이 없으면 자르지 않고 진행한다.

## data/names.json
`{ "Q12544": "비잔티움 제국", ... }`. 위키데이터 한국어 라벨이고, 없는 QID는 넣지 않는다.

## data/relief.webp
정거원통도법(가로:세로 = 2:1) 4096×2048, 음영 지형 컬러 그림. 지구본 텍스처로 쓴다.

## data/korea/korea.geojson
feature.properties:
```json
{
  "id": "k-goguryeo-475", "qid": "Q28370", "name_ko": "고구려",
  "from": 427, "to": 551,
  "sources": [ { "title": "…", "publisher": "국사편찬위원회 우리역사넷", "url": "…", "note": "어느 서술을 근거로 경계를 정했는지" } ],
  "confidence": "high | medium | low"
}
```
- 같은 나라라도 시기에 따라 영토가 다르면 feature를 나눈다(`from`/`to`로 구분).
- 경계는 아이용 지도 수준으로 대략 그리되, 범위의 근거는 문헌을 따른다. 남의 지도를 따라 그리지 않는다.

## content/descriptions.json
```json
[ { "qid": "Q28370", "name_ko": "고구려", "period": "기원전 37년 ~ 668년",
    "kid_text": "3~4문장, 9살이 읽는 해요체(아래 '글 기준')", "wiki_ko": "https://ko.wikipedia.org/wiki/고구려",
    "influence_note": null, "reviewed": false } ]
```
- `reviewed: false`면 화면에 보이지 않는다(`?dev=1`이면 보인다). 카드에서 만든 파일에서는 이 값을 빌드가 '숨김이 아님'으로 채운다(아래 '확인 상태').

## content/events.json
```json
[ { "id": "e-salsu-612", "name_ko": "살수 대첩", "year": 612, "lat": 39.6, "lng": 125.6,
    "kid_text": "…", "sources": ["…"], "reviewed": false } ]
```

## content/landmarks.json (랜드마크 화면)
```json
[ { "id": "cheomseongdae", "name": "첨성대", "country": "대한민국", "place": "대한민국 경주", "iso": "KR",
    "region": "east-asia", "lat": 35.835, "lon": 129.219, "kind": "built",
    "year": 632, "yearText": "632~647년 무렵(선덕여왕 때)", "yearBasis": "year가 무슨 해인지", "era": "신라", "fact": null,
    "note": "한 줄", "line": "아이용 1~3문장", "event": "e-…(있을 때만)",
    "sources": [ { "title": "…", "url": "…" } ], "reviewed": false, "check": "부모용 메모" } ]
```
- `kind`: `"built"`(지은 것: year·yearText·era) 또는 `"nature"`(자연: year·yearText·era는 null, 대신 `fact`).
- `region`: config.js CONTINENTS id. 남·동남아시아는 `east-asia`, 튀르키예·이란·이라크는 `middle-east`, 이집트는 `africa`.
- `year`는 정렬·'몇 년 전' 계산용. 정확한 해가 없으면 대표값을 쓰고 `yearBasis`에 밝힌다. `iso`는 여러 나라에 걸치면 하나만, 없으면 `null`.
- `reviewed: false`면 부모 검토 전. 확인은 관리자 화면(`admin.html`)에서 한다(아래 '확인 상태').

## content/eras.json (확대 막대 위 한국사 시대 띠)
```json
[ { "name": "삼국", "from": -57, "to": 676, "color": "#…" } ]
```

## 화면이 기대하는 것
- 화면은 `data/manifest.json`을 읽고, 현재 연도에 맞는 조각만 불러온다.
- 데이터가 아직 없으면 `dev-fixtures/`의 작은 견본으로 돌아가야 한다(화면 담당이 만든다).
- 이름 표시 순서: 큐레이션 설명의 `name_ko` → `names.json` → 영어 `name`.

## 카드 도감 (cards.html, app/cardbook.js, 2026-12-15)
- 색 찾기 규칙은 큰 카드와 같다: 숨은 말(`hidden`)을 모두 찾은 뒤 대표 그림의 흑백 덮개를 동전으로 긁어 `CLEAR_AT`(0.55)만큼 지우면 컬러, 그림이 없는 카드(빈 자리 그림·나라 지도)는 `PH_STROKES`(60)번 긁으면 컬러. `no_alter` 그림은 긁지 않고 숨은 말을 다 찾으면 모은 카드. 긁기는 `app/scratch.js`(`createScratch`, 셈은 `opaqueCells`·`clearedRatio`·`fitRect`)를 큰 카드(`app/card.js`)와 도감 무대가 같이 쓴다. 기록은 둘 다 localStorage `hg.cards.v1`(`{ id: { opened, colored } }`, 늘기만 함).
- 넓은 화면(폰 세로가 아닌 모든 화면): 무대 = 큰 그림 + 이야기. 이야기 안의 가린 말을 눌러 열고, 다 찾으면 무대 그림 위에서 바로 긁는다('카드 열기' 단추와 그림 눌러 큰 카드 열기는 없앴다). 그림 아래에 이미지 출처 한 줄, 그림이 2장 이상이면 작은 그림 단추(대표 외의 그림은 컬러 그대로, 긁기는 대표 그림만), 이야기 아래 '어른과 함께 더 보기'(길게 누르기, `makeMore`).
- 폰 세로(`max-width: 600px` + 세로): 무대 없이 거르개와 카드 줄(3칸, 위아래로 밀기)만. 카드를 누르면 큰 카드(`app/cardbox.js`)가 열리고, 큰 카드를 옆으로 밀면 지금 줄의 앞·다음 카드(`open(card, { nav: [id…] })`, 도감 폰만 씀). 닫으면 줄의 그 카드로 돌아가고 컬러가 되었으면 별·컬러로 바뀐다. `cards.html?card=<id>`는 그 카드의 큰 카드를 바로 연다(닫으면 주소에서 뺀다).

## 퍼즐 그림책 (data/puzzles.json, app/puzzle.js, 2026-12-15)
- 퀴즈 첫 화면(quiz.html) '놀이' 칸(갈래 카드 아래, 아래 바로가기 위)의 '퍼즐 그림책' 카드가 여는 전체 화면 층(2026-12-15 도감에서 옮김). 칸에는 '조각 N개 · 그림 N/전체'를 보이고, 닫으면 새로 센다. 놀이를 더하면 같은 칸에 카드를 더한다. 컬러 카드 3장 = 조각 1개, 그림 하나 = 조각 9개. 그림은 목록 순서대로 열린다. 퍼즐 단계 n은 순서대로 3,3,4,4,5,5,6,6,7,7,8,8 하고 8에서 멈춘다(폰 600px 이하는 5까지, `gridSize`). 칸은 그림 모양을 따른다(2026-12-16, `gridDims(index, ar, small)`): ar = 너비/높이, 가로 = round(n·√ar), 세로 = round(n/√ar), 각각 3 ~ n+2(폰은 6까지)로 자른다 — 조각이 거의 정사각형, 모두 n×n개쯤, 정사각형 그림은 n×n. 단계 3은 네모 조각, 4부터 볼록·오목. 목록 단추의 'N조각'은 그림을 읽은 뒤 채운다.
- `data/puzzles.json`(손으로 쓰는 파일): `{ "books": [{ "id", "title" }], "puzzles": [{ "id", "card", "src", "title", "book", "made", "look": [3~5문장], "spot": [0~3개], "credit" }] }`. `src`·`credit`은 그 카드의 대표 이미지(`kind: artwork`, `no_alter` 아님) 값 그대로 — `app/puzzle.test.mjs`가 `data/cards.json`과 맞는지 본다. 그림책 장의 글은 카드 글이 아니라 '그림 읽기'(2026-12-15): `made` = 언제·어디서·누가 만든 작품인지 한 줄, `look` = 이 이미지에서 보이는 것·볼 곳·아이 질문, `spot` = '찾아보세요' 거리. 이 이미지(자른 모양 그대로)를 보고 쓰고, 근거는 `content/review/picture-book/그림-읽기-출처.md`. 책을 늘리려면 `books`에 더하고 퍼즐의 `book`을 그 id로.
- 기록: localStorage `hg.puzzle.v1` = `{ "done": [퍼즐 id] }`(다 맞춘 그림). `hg.cards.v1`은 읽기만 한다(컬러 장 수).
- 그림책 보기: 표지(책 이름·그림 수) 다음에 그림이 한 장씩. 넓은 가로 화면(`WIDE_BOOK`)은 펼친 두 쪽(왼쪽 그림, 오른쪽 그림 읽기, 쪽 번호 2v-1·2v)이고 3D로 넘어간다. 세로·좁은 화면은 한 쪽(그림 위, 글 아래). 앞뒤 단추·←/→·옆으로 밀기로 넘긴다. 움직임 줄이기면 흐려지며 바뀐다. 셈은 `stepView`·`pageNums`·`swipeDir`.
- 다 맞춘 그림은 목록 칸과 그림책 장의 '다시 맞추기'로 또 맞춘다(그림책 장은 그대로). 맞추는 동안 받침 오른쪽 위에 완성 그림 미리보기(늘 공짜, 누르고 있으면 커짐, 닫기 단추로 숨기고 '완성 그림'으로 다시). 조각은 그 구석을 비우고 놓인다.
- 밑그림(판 위 흐린 흑백)은 판 바로 아래 단추. 그 그림 카드 `kid_text`의 가릴 말(`hidden[].text`) 하나를 빈칸으로 한 문제(정답 + 다른 카드의 가릴 말 2개)를 맞히면 15초 동안 보인다(`makeQuiz`). 틀리면 다른 문제(가릴 말이 하나면 고를 말만 다시 섞기). 한 판에서 3분이 지나거나 판 위에 8번 헛놓으면 한 번 공짜(`helpDue`). 카드 목록은 `initPuzzle({ cards })`로 quiz.js가 이미 읽은 카드(`D.cards`, 검토된 것만)를 넘긴다(cards.json을 다시 읽지 않음). 저장하는 것 없음.
- API: `initPuzzle({ coloredCount, dataUrl, cards, onClose })` → `{ open(), load(), summary(), refresh(), isOpen }`. 단추는 부르는 쪽이 만들고 `open()`을 부른다. `summary()` = `{ pieces, done, total }`(목록을 `load()`로 읽기 전엔 total 0). 층을 닫으면 `onClose()`.
- 아이콘: 화면 틀에 이모지를 쓰지 않는다. `app/lineicon.js`의 `lineIcon(name, filled, cls)`(24×24 선, 굵기 2.2) — 퀴즈는 class `qline-ico`, 퍼즐은 `pz-ico`. 새 그림은 이 파일 `PATHS`에 더한다.

## 세계 명소 지구본 (index.html?view=places, 2026-12-21)
- 첫 화면 '세계 명소' 카드가 여는 지구본. 장소 카드(`type: place`, built·nature)만 보인다: 연도 막대·그해 목록·옆 창·나라 색과 경계·종류 단추·찾기·'나라 이름'이 없다(main.js `PLACES`, `body.places` CSS). 나라 조각은 읽지 않는다. 바탕은 `PATHS.relief`(data/relief_toy.webp) 한 장(`globe.setTexture(url)`), 바다 타일은 쓰지 않는다.
- 핀 목록 = `placePins(data.events + data.nature, 보임)`(app/cardsdata.js, 시험 cardsdata.test.mjs). 보임 = `reviewed === true`(?dev=1이면 모두). 스티커 그림은 `stickerSrc(card)` = `images[]` 중 `use`에 `"sticker"`가 든 첫 그림 — 있으면 56px 그림 핀(`.pin.has-sticker`), 없으면 보통 장소 핀 + 이름. 코드 없이 cards.json에 스티커 그림만 더하면 바뀐다. 스티커 핀이 목록 앞(묶음 머리가 그림이 되게).
- 묶음은 보통 지구본의 핀 묶음 그대로(`createGlobe(el, handlers, { cluster: 52, pinBox: 52, labelsMax: 40 })`): 화면에서 52px보다 가까우면 숫자 달린 머리 하나, 확대하면 풀린다. 묶음을 누르면 '○○ 등 N개' 목록 + '가까이 보기'. 스티커는 이름표를 달지 않는다(그림이 이름 대신).
- 핀·목록을 누르면 큰 카드(`cardBox.open`)가 바로 열린다(읽기 → 숨은 말 → 긁기 → 모으기, 기록은 `hg.cards.v1` 그대로). 큰 카드의 '지구본에서 보기'는 그 자리로 날아가기만, '모음집에서 보기'는 그 카드가 든 묶음을 `bundles.html?b=&card=` 로 그 카드 자리에서 연다(든 묶음이 없으면 단추 없음). 2026-12-23 연표를 카드 모음집으로 바꿈: 위 막대·첫 화면의 '연표'는 '모음집', 옛 주소 `index.html?view=list[&card=]`는 모음집으로 보낸다(연표 코드는 남겨 둠).
- 기억하지 않는다: `hg-view`·`hg-resume-v1`·`hg-globe-off2`에 쓰지 않고, 종류 끄기(`hg-globe-off2`)도 따르지 않는다(자연 장소도 보임). 보통 지구본은 그대로.
- 스티커는 작은 그림 `app/landmarks/sticker-128/<같은 이름>.webp`(긴 쪽 128px)를 먼저 쓰고, 없으면 원본(`app/landmarks/cand/`, 480px)으로 대신한다(globe.js). 새 스티커를 넣으면 `python3 -I tools/sticker_thumbs.py`를 한 번 돌린다(CI가 `--check`로 빠진 것을 잡는다).
---

# 카드 (2026-12 재설계, 2026-12-08 확정)

설계 문서: 「세계사 지구본 카드 구조 재설계안」. 카드 4종(사건·인물·나라·장소)이 같은 뼈대를 쓴다.
**이 절과 `content/cards/`, `data/cards.json`의 형식은 '카드 데이터 기반' 담당만 고친다.** 다른 담당은 읽기만 하고, 필드가 더 필요하면 요청한다.

## 파일과 흐름
```
content/cards/events.json   ┐
content/cards/people.json   │  손으로 고치는 원본 (카드 배열, id 순서는 자유)
content/cards/nations.json  │
content/cards/places.json   ┘  (+ places-heritage.json: 세계유산으로 새로 넣은 장소, 모양은 places.json과 같다)
content/cards/heritage.json    세계유산 표시(카드 id → 등재 사실, 아래 '세계유산' 절)
        │  python3 -I tools/build_cards.py      (검사: tools/validate_cards.py)
        ├─▶ data/cards.json            화면이 읽는 합본 (반대 방향 링크·계산 필드 포함)
        └─▶ 옛 형식 파일(아래 '옮기는 동안')  지금 화면이 그대로 돌게
```
- 원본으로 옮긴 뒤에는 **옛 형식 파일을 손으로 고치지 않는다**. 검토 표시(`reviewed`)·이미지(`images`)도 `content/cards/`에 쓴다. 빌드는 지난번에 쓴 옛 파일의 지문(`content/cards/_legacy/written.json`)과 비교해, 누가 손으로 고쳤으면 덮지 않고 멈춘다.
- `content/cards/_legacy/`는 옛 형식 파일을 글자 하나 다르지 않게 다시 만들기 위한 나머지 칸(옛 퀴즈 글 등)이다. 손대지 않는다. 옛 출력을 끄면 지운다.

## 공통 필드 (4종 모두)
```json
{
  "id": "e-salsu-612",
  "type": "event",
  "name_ko": "살수 대첩",
  "when":  { "from": 612, "to": 612, "text": "612년", "basis": null },
  "where": { "lat": 39.6, "lng": 125.6, "region": "korea", "text": "청천강 하류(대략)" },
  "kid_text": "9살이 읽는 3~4문장, 220자 안쪽, 해요체",
  "hidden": [ { "text": "을지문덕", "to": "p-eulji-mundeok" } ],
  "images": [],
  "links": [ { "to": "n-goguryeo", "rel": "…" } ],
  "tags": ["era:samguk", "page:korea"],
  "sources": [ { "title": "한국민족문화대백과사전 「살수대첩」", "url": "https://…" } ],
  "more": [],
  "reviewed": false,
  "review_note": null
}
```
| 필드 | 규칙 |
|---|---|
| `id` | 접두사 `e-` 사건, `p-` 인물, `n-` 나라, `l-` 장소, `l-relic-` 유물 + 영문 소문자·숫자·하이픈. **지금 쓰는 사건·인물 id는 그대로.** 랜드마크는 지금 id 앞에 `l-`. 한 번 정한 id는 바꾸지 않는다(링크가 끊긴다). |
| `type` | `event` · `person` · `nation` · `place` · `relic`(유물, 2026-12-23). id 접두사와 맞아야 한다. |
| `name_ko` | 한국 교과서 표기. |
| `when` | `from`/`to`는 정수 연도(기원전 음수, 0년 없음, 양 끝 포함). 모르면 `null`(인물 생몰년 등). 지금도 있는 나라는 `to: null`, `text`에 '현재'. 오늘의 나라(퀴즈에서 온 나라)는 `when: null`. 한 해면 `from = to`. `text`는 아이에게 보이는 말("기원전 2560년 무렵"), `basis`는 그 숫자를 고른 근거(부모용). 자연 장소는 `when: null`. |
| `where` | `lat`/`lng` 소수점 3자리까지. `region`은 `korea` `east-asia` `south-asia` `middle-east` `europe` `africa` `americas` `oceania` 중 하나. 인물은 주된 활동지 한 곳, 나라는 수도(없으면 중심). `text`는 위치 설명(선택). |
| `kid_text` | 3~4문장, 220자 안쪽, 해요체(2026-12-12부터 9살 기준, 아래 '글 기준'). 더 할 이야기는 `story`로. 220자를 넘으면 검사 오류, 5문장 이상이면 경고. |
| `hidden` | 카드를 뒤집었을 때 가려 둘 말 **2~3개**. `text`는 `kid_text` 안에 글자 그대로 있어야 하고, 화면은 **처음 나오는 자리**를 가린다(서로 겹치면 오류). `to`는 그 말이 가리키는 다른 카드 id(되도록 채움, 맞는 카드가 없으면 `null`). 비어 있으면(`[]`) 가리기 없이 보인다. |
| `images` | 사진·그림 목록(아래 '이미지'). 비어 있어도 공개할 수 있다. 흑백은 화면이 만든다(컬러 원본만 저장). |
| `links` | 손으로 잇는 관계. **한쪽에만 적는다**(아래 rel 표의 방향대로). 반대쪽은 빌드가 만든다. 카드당 6개 안팎. |
| `tags` | `era:<한국사 시대 id>`(`content/korea/eras.json`의 id), `song:100`·`song:40`, `page:korea`(지금 한국사 화면에 나오는 것, 옛 파일 나누기에도 씀), `hide:priority`(2026-12 우선순위 정리로 화면에서 빼 둔 카드. `reviewed:false`와 함께 쓰고, 카드는 지우지 않음), `quiz:hold`(오늘의 나라 카드를 퀴즈(국기·수도)에 아직 넣지 않음. 2026-12-18 나라 설명 채우기로 생긴 나라에 붙임. 빼면 퀴즈에 들어감, `app/quizcards.js`·`tools/build_cards.py`). 목록은 `content/cards/tags.json`. |
| `sources` | `{title, url}` 배열. 직접 열어 본 주소만. |
| `more` | '더 자세히 보기' 바깥 링크 `{title, url, kind, note}`. `kind`: `encyclopedia`(사전) · `museum`(박물관·소장처) · `heritage`(국가유산·유네스코) · `official`(공식 누리집) · `video`(EBS 등 영상) · `view`(사진·현장 보기) · `map` · `paper`(논문) · `wiki`. 카드당 3개 안팎, 직접 열어 본 주소만. 아이가 바로 열지 않게 화면은 부모 확인(길게 누르기 등) 뒤에 연다. 나라의 옛 `wiki_ko`는 여기로 옮긴다(`kind: wiki`). |
| `story` | (선택, 2026-12-12) **이어진 이야기**. 본문(`kid_text`) 아래 접힌 단추를 누르면 뒷면 위에 덮는 판에 보인다(판 안에서만 위아래로 밀고, 열린 동안 카드 손짓은 쉰다). 손 링크의 까닭처럼 본문에 다 못 담는 흐름을 쓴다. 문단은 줄바꿈으로 나눈다. 600자까지, `kid_text`와 같으면 안 된다. 아직 안 연 가린 말이 이야기에 나오면 그 말을 열 때까지 단추를 감춘다. 없으면 칸을 뺀다. |
| `reviewed`, `review_note` | `reviewed`는 **화면에 쓰지 않는다**(2026-12-12, 아래 '확인 상태'). 지난 기록으로만 남긴다. `review_note`는 부모용 메모. |

시간 축('같은 때 다른 곳')과 장소 축('이곳에서는')은 **저장하지 않고** `when`·`where`로 계산한다.

## 확인 상태 (2026-12-12)

한소쌤: "전체 카드 미확인으로 해줘. 내가 내용 꼼꼼히 보면서 체크 한 건 사실상 거의 없어." → 카드 글 파일과 **따로** 둔다.

- `content/cards/review-state.json` = `{ "checked": { 카드 id: { "at": 시각 } }, "hide": { 카드 id: "뺀 까닭" } }`.
- **숨김**: 화면에서 뺄 카드. `hide`에 적거나, 카드에 `hide:`로 시작하는 꼬리표(예: `hide:priority`, 카드 개선 6단계에서 뺀 인물)를 단다. 둘 중 하나면 숨긴다. 빌드가 `data/cards.json`과 옛 형식 파일의 `reviewed`를 `false`로 써서 화면에서 뺀다(`?dev=1`에서는 '숨김' 배지로 보임). 카드 원본의 `reviewed: false`로는 더 이상 숨겨지지 않는다.
- **확인(checked)**: 한소쌤이 관리자 화면에서 체크한 카드. 관리자 화면은 `app/checks.js`가 이 파일 위에 Supabase `card_checks` 표를 덮어 읽는다. 확인은 화면에 보이는지와 상관없다. 앱 카드(큰 카드·도감·지구본 옆 창)에는 2026-12-23부터 '미확인'/'확인함' 표시가 없고, `?dev=1`의 '숨김' 배지만 남는다.
- 체크는 관리자만 `admin.html`(목록)에서 한다(카드 크게 보기·도감·지구본 옆 창의 '확인했어요' 단추는 2026-12-23에 뺌). 로그인은 틈틈의 세계에서 하고 지구본은 그 로그인을 읽기만 한다(`app/account.js`, 2026-12-18). 관리자에게만 지구본 ⋯ 메뉴에 '카드 확인'. 상태는 `account.html`, 연결은 `supabase/README.md`.
- 저장소로 가져오기: `tools/pull_checks.py` → `tools/build_card_docs.py`(카드 목록 `content/review/cards-list.md`, 내용 `content/review/cards-content-*.md`). GitHub Actions '확인 체크 가져오기'가 둘을 함께 돌린다.
- Claude 세션은 `checked`를 손으로 채우지 않는다(한소쌤이 직접 확인했다는 뜻이라서).

**2026-12-12 결정(이어진 카드 줄이기)**: 같은 때라는 이유만으로 잇는 계산 칩은 카드에 보이지 않는다(같은 지역 '같은 때 살았어요'·'살았을 때 일어났어요'·'같은 시대예요', 다른 지역 '같은 때 다른 곳' 모두). 남는 계산 칩은 '그때 있던 나라'·'지금은 이 나라'·장소의 '가까이'·나라의 '이 땅에서'·옛 나라의 '같은 시기에 있던 나라'. 같은 때 다른 곳은 카드의 **'연표에서 이 때 보기'** 단추가 연표를 그 해로 연다. 삼국 통일처럼 흐름이 있는 사이, 중국·일본 등 이웃 나라와 분명히 이어진 사건(살수 대첩–수나라, 병자호란–청나라 등)은 `links`에 손으로 적는다. 손 링크마다 **잇는 까닭이 두 카드 가운데 한쪽 `kid_text`나 `story`에 보여야** 한다.

## 글 기준 (2026-12-12, 9살)
보는 사람을 6살에서 **9살**로 바꿨다(2026-12-12 사용자 결정). 쉬운 말로 바꾸다 사실이 흐려지면 안 된다는 것이 바꾼 까닭이다. `content/korea/GUIDE.md`·`content/review/GUIDE.md`·`content/README.md`는 이 절을 따른다.

- **길이**: `kid_text`는 3~4문장, 220자 안쪽, 해요체. 더 할 이야기는 `story`(이어진 이야기, 600자까지)에 쓴다.
- **정확성**: 무엇을 했는지(행위)를 빼지 않는다. 쉬운 낱말로 바꿀 때 뜻이 달라지지 않는지 근거와 다시 맞춰 본다. 숫자·날짜는 근거와 같게.
- **사망·희생**: 죽음이 그 사람의 삶이나 한 일과 이어질 때(희생, 순교, 처형, 암살, 싸움터에서의 죽음 등)는 누가, 왜, 어떻게 되었는지를 한 문장으로 분명히 쓴다(목숨을 잃었어요, 처형되었어요, 죽임을 당했어요). 죽음이 그 사람을 더 선명하게 보여 주지 않으면 짧고 담담하게 쓰고, 사인을 둘러싼 논쟁이나 떠도는 이야기는 옮기지 않는다(예: 이준 '헤이그에서 갑자기 목숨을 잃었고, 정확한 이유는 몰라요'). 한소쌤 기준(2026-12-12): "죽음이 그 인물을 더 선명하게 만들지 않는다면 표현도 너무 선명할 필요는 없다." 고문·처형 방식 같은 장면은 그리지 않는다. '세상을 떠났어요'는 병이나 나이로 숨진 경우에만 쓴다. 전쟁도 '물리쳤어요'만 쓰지 말고 무엇이 일어났는지를 쓴다.
- **손 링크의 까닭**: `links`마다 왜 이어졌는지가 두 카드 가운데 한쪽의 `kid_text`나 `story`에 보여야 한다.
- **유명한 말** (네 갈래):

| 갈래 | 쓰는 법 | 예 |
|---|---|---|
| 기록에 남은 말 | 근거를 열어 확인하고 그대로 쓴다. 근거는 `sources`에 | 이순신 "신에게는 아직 열두 척의 배가 있습니다" |
| 남의 말이지만 그 사람 덕에 유명해진 말 | 넣되 원래 누구의 말인지 함께 쓴다 | 소크라테스 "너 자신을 알라"(델포이 신전에 새겨진 말) |
| 전해지기만 하는 말 | "~라고 전해져요" | |
| 그 사람을 오해하게 하는 말 | 대사로 넣지 않는다. 아주 유명한 오해만 바로잡는 문장으로 | 마리 앙투아네트 "케이크를 먹으면 되지" |

- **이야기 속 인물**: 지어낸 인물은 첫 문장에 '이야기 속 인물'임을 밝힌다(홍길동, 이수일과 심순애처럼). 실제 인물이 소설로 유명하면(현장·유비·제갈량) 『서유기』·『삼국지연의』의 이야기와 역사 사실을 구분해 쓴다.
- **전설**: 지금처럼 "~라고 전해져요". 건국자의 생몰년이 전승이면 그렇다고 밝힌다.
- **일화**: 근거 백과에 없다는 것만으로 일화를 빼지 않는다(한소쌤 결정, 2026-12-12). 아이들이 책에서 자주 만나는 일화는 기록(실록 등)으로 확인되면 출처를 `sources`에 두고 그대로, 전해지기만 하면 "~라고 전해져요"를 붙여 `story`에 넣는다(예: 황희 누렁소, 맹사성 피리). 사실과 다르다고 밝혀진 이야기만 빼거나 바로잡는 문장으로 쓴다. 사망을 둘러싼 떠도는 이야기는 위 사망·희생 기준을 따른다.
- **그대로인 것**: 우리나라(대한민국) 기준, 교과서 수준의 평가, 평가가 엇갈리는 점은 `more`·`review_note`로. 그림 규칙(`content/korea/PEOPLE-STYLE.md`)은 바꾸지 않는다.
- 이 기준으로 고친 카드는 `reviewed`를 그대로 두고, 묶음마다 `content/review/rewrite-NN.md` 대조표(고치기 전·후, 바뀐 사실, 근거)로 사용자가 모든 카드를 본다.

## 종류별 필드
**사건 `event`** — 공통만.

**인물 `person`**
```json
{ "hanja": "乙支文德", "role": "장군", "members": null }
```
- `when.from`/`to` = 태어난 해/죽은 해, `when.text` = 지금의 `life`.
- `members` = 묶음 인물(사육신 등)의 이름 목록, 아니면 `null`.
- `hanja`는 한자 또는 원어 이름(세계 인물).

**나라 `nation`** — 역사 속 나라와 오늘의 나라를 한 종류로.
```json
{ "qids": ["Q28370"], "iso": null, "capital_ko": null,
  "period": "기원전 37년 ~ 668년", "influence_note": null,
  "lineage": null }
```
- `qids` = 지구본 영토와 잇는 위키데이터 번호(여러 개 가능: 돌궐처럼 데이터가 둘로 나뉜 경우). 영토가 없으면 `[]`.
- `iso`·`capital_ko` = 오늘의 나라만(국기는 `iso`로 화면이 찾는다).
- `lineage` = **교과서가 계보로 가르치는 나라만** 손으로 잇는 하위 연표. 오늘의 나라 카드에 옛 나라 id를 시간 순서로 적는다(예: 대한민국 `n-korea` → `["n-gojoseon", "n-buyeo", "n-goguryeo", "n-baekje", "n-silla", "n-gaya", "n-balhae", "n-unified-silla", "n-hubaekje", "n-taebong", "n-goryeo", "n-joseon", "n-korean-empire", "n-japanese-occupation", "n-usamgi"]`, 중국 `n-china` → 상·진·한·수·당·송·원·명·청). 계보 연표는 한국·중국 두 나라만 둔다. 겹치는 시대가 있으면 그대로 적고 화면이 줄을 나눈다. 나머지는 `null`.
- 사라진 나라의 **'지금은 어느 나라 땅'**은 저장하지 않는다. 빌드가 `where` 좌표가 오늘 어느 나라 안인지 계산해 `now_in`에 넣는다.

**장소 `place`**
```json
{ "kind": "built", "fact": null, "note": "한 줄", "place_text": "대한민국 경주", "iso": "KR" }
```
- `kind`: `built`(지은 것) / `nature`(자연, `when: null`, 대신 `fact`).
- 지금 `landmarks.json`의 `year`·`yearText`·`yearBasis` → `when.from`·`when.text`·`when.basis`, `check` → `review_note`, `line` → `kid_text`.
- **3D 모형은 뺐다(2026-12-14, 한소쌤 결정).** 받은 모형·생성 모형이 사진보다 흐려 보이고, 장소를 돌아다니는 체험은 그래픽 투자가 커서 지금은 하지 않는다. 키 재기(1m 아이와 견주기)도 일단 뺐다. 카드에 `model`·`model_info`를 넣으면 검사가 막는다. 되살릴 때는 git 기록(PR #85까지)과 `content/review/model-decisions.md`를 본다.
- 옛 `era` 글("신라", "로마 제국")은 옛 파일에만 남긴다(시대·나라는 `when`·`where`로 계산).
- 사건과 겹치던 10곳(피라미드·만리장성·병마용·콜로세움·파르테논·에펠탑·파나마 운하·불국사·경복궁·화성)은 장소 카드 하나로 합쳤다. 옛 사건 id는 `aliases`에 남겨 옛 링크가 그대로 찾아온다: `"aliases": ["e-giza-pyramid-2560"]`.

## 이미지 (`images`, 4종 공통)
교과서·박물관에서 만나는 이미지를 먼저 쓴다. 카드에는 **대표 이미지 1장**을 보이고, 작은 미리보기를 눌러 나머지를 고르는 갤러리로 본다.
```json
"images": [
  { "src": "app/img/p-sejong/portrait.webp", "main": true,
    "kind": "portrait", "made": { "year": null, "text": "(예시) 조선 뒤에 그린 영정" }, "after": true,
    "caption": "(예시) 세종 영정", "holder": "(소장처)",
    "source": { "title": "…", "url": "https://…" },
    "license": "공공누리 제1유형", "credit": "(소장처) 소장",
    "face": null, "use": ["gallery"] },
  { "src": "app/korea/people/p-sejong.webp", "main": false,
    "kind": "illustration", "made": { "year": 2026, "text": "한소쌤 Flow 그림" }, "after": true,
    "license": "own", "face": [0.5, 0.24, 0.16], "use": ["coloring", "sticker"] }
]
```
위 예는 교과서·박물관 영정을 찾은 뒤의 모습이다(영정이 대표, Flow 그림은 색칠공부·스티커).

| 필드 | 규칙 |
|---|---|
| `src` | 저장소 안 경로(webp). 밖 주소를 바로 걸지 않는다(사라지거나 막힌다). |
| `main` | 카드 앞면·긁기에 쓰는 대표 이미지. `gallery` 용도 이미지가 있으면 그중 **정확히 1장** `true`. 갤러리 이미지가 없으면(색칠공부 그림만 있으면) 카드는 그림 없이 보인다. |
| `kind` | `photo`(사진) · `portrait`(초상화·영정) · `artwork`(그 밖의 옛 그림·조각) · `relic`(유물·유적 사진) · `map`(지도) · `illustration`(우리가 만든 그림). |
| `made`, `after` | 이미지를 만든 때. `after: true` = 그 사람·일보다 **나중에 만든 것**(상상해서 그린 영정, 후대 그림). 화면은 이 값으로 표시를 붙이지 않는다. 대신 그림 아래 출처 한 줄(`app/card.js` creditOf)에 `caption · made.text · credit`(credit이 "위키미디어 커먼스"뿐이면 `holder 소장`)을 쓴다. `kind: illustration`이고 `made.text`에 만든 도구(Flow·Higgsfield·나노바나나·생성·AI)가 적힌 것은 `caption · AI 생성 이미지`. 사람이 손으로 그린 illustration은 `made.text`에 도구 이름을 쓰지 않는다. 카드 앞면은 짧게(credit 빼고, CC BY 계열·공공누리는 credit을 남김), 크게 보기·카드 도감은 전체. |
| `card` | (선택) 그림 속 유물의 카드 id(`l-relic-…`). 있으면 그림 아래 이름이 그 카드로 가는 단추가 된다. |
| `caption`, `holder` | 아이에게 보일 이름, 소장처(박물관 등). |
| `source`, `license`, `credit` | 가져온 곳, 이용 조건(`public-domain`, `CC BY 4.0`, `CC BY-SA 4.0`, `공공누리 제1유형`~`제4유형`, `Attribution only`(커먼스 {{Attribution only license}}: 작가 표기만 하면 변형·상업 이용 가능, CC BY와 같은 수준), `own` 등 `tools/cards_lib.py`의 목록 안에서. 공공누리 제2·4유형과 NC는 상업적 이용 금지), 화면에 밝힐 말. 이용 조건을 확인하지 못한 이미지는 넣지 않는다. |
| `no_alter` | `true`면 화면이 **원본 그대로** 보인다: 흑백·긁기·자르기·색 바꾸기 없이 컬러 원본, 비율 그대로(남는 자리는 여백). 이용 조건이 변경 금지(공공누리 제3·4유형, CC BY-ND·BY-NC-ND)인 이미지는 이 칸이 `true`여야 하고, 색칠공부·스티커로 쓸 수 없다. 다른 이미지는 빼거나 `false`. 예: 김대건 신부 — 당진시 캐릭터(공공누리 제4유형) |
| `face` | 얼굴 자리 `[x, y, 반지름]`(0~1). 인물 이미지에만, 모르면 `null`. |
| `use` | `gallery`(카드 갤러리) · `coloring`(색칠공부) · `sticker`(스티커). **당대 그림이 없는 인물은 Flow 그림을 대표(`main`)로 쓴다**(`["gallery", "coloring", "sticker"]`). 교과서·박물관 이미지를 찾으면 그것을 대표로 바꾸고 Flow 그림은 색칠공부·스티커로 남긴다. |

## links와 rel (18개)
| rel | 방향 (적는 쪽 → 가리키는 쪽) | 화면 말 (앞 / 반대쪽) | 예 |
|---|---|---|---|
| `founded` | 인물 → 나라 | 세웠어요 / 세운 사람 | 왕건 → 고려 |
| `ruled` | 인물 → 나라 | 다스렸어요 / 다스린 사람 | 세종 → 조선 |
| `led` | 인물 → 사건 | 이끌었어요 / 이끈 사람 | 이순신 → 한산도 대첩 |
| `took_part` | 인물 → 사건 | 함께했어요 / 함께한 사람 | 유관순 → 3·1 운동 |
| `made` | 인물 → 사건 | 만들었어요 / 만든 사람 | 세종 → 훈민정음 창제 |
| `built` | 인물·나라 → 장소 | 지었어요 / 지은 사람·나라 | 김대성 → 불국사 |
| `happened_at` | 사건 → 장소 | 여기서 일어났어요 / 여기서 일어난 일 | 3·1 운동 → 탑골 공원 |
| `met` | 인물 → 인물 | 만났어요·겨뤘어요 (양쪽 같음) | 을지문덕 → 수 양제 |
| `opposed` | 인물 → 사건 | 맞섰어요 / 맞선 사람 | 최익현 → 을사늑약 |
| `lived_through` | 인물 → 사건 | 겪었어요 / 겪은 사람 | 이중섭 → 6·25 전쟁 |
| `in_reign` | 인물 → 사건 | 이 임금 때 일어났어요 / 그때 임금 | 의자왕 → 황산벌 싸움 |
| `served` | 인물 → 사건·장소·나라 | 힘을 보탰어요 / 힘을 보탠 사람 | 박제가 → 규장각 |
| `kept` | 인물 → 사건·장소 | 지켰어요 / 지킨 사람 | 전형필 → 훈민정음(해례본) |
| `honored_in` | 인물 → 사건·장소 | 기려졌어요 / 기린 사람 | 광개토 대왕 → 광개토대왕릉비 |
| `paved` | 인물 → 사건 | 바탕을 놓았어요 / 바탕을 놓은 사람 | 김유신 → 신라의 삼국 통일(673년에 세상을 떠남, 통일은 676) |
| `began` | 인물 → 사건 | 처음에 이끌었어요 / 처음에 이끈 사람 | 마젤란 → 배로 지구를 한 바퀴 돌다(1521년에 세상을 떠남, 돌아온 해는 1522) |
| `from` | 인물 → 나라 | 이 나라 사람이에요 / 이 나라 사람 | 우륵 → 가야 |
| `relic_of` | 유물 → 나라 | 이 나라 유물이에요 / 이 나라 유물 | 비파형 동검 → 고조선 |
| `related` | 어느 카드든 | 이어져 있어요 (양쪽 같음). **`note` 필수**: 어떻게 이어지는지 한 줄 | 김병연 → 홍경래의 난(할아버지가 항복) |
- 앞 8개로 시작했다가, '함께했어요'로는 사실과 맞지 않는 연결을 빼지 않고 살리려고 8개를 더했다(2026-12-08 사용자 결정: 정보를 빼기보다 잇는 방식을 늘린다). `related`는 다른 rel이 맞지 않을 때만 쓴다.
- 인물이 살아 있을 때 일어난 일이어야 하는 관계(`led`, `took_part`, `made`, `opposed`, `lived_through`, `in_reign`)는 생몰년과 연도를 검사한다.
- 사건의 해(`when.from`)보다 먼저 세상을 떠난 인물은 `led`·`took_part`에 `note`를 붙여 넘기지 않고, 사실에 맞는 `paved`(앞일을 이뤄 바탕을 놓음)나 `began`(시작해 이끌다 도중에 세상을 떠남)으로 잇는다(2026-12-09). 이 둘은 거꾸로, 인물이 사건 해에 살아 있었으면 오류다.
- 목록 밖 rel, 방향이 틀린 종류 짝은 검사에서 오류다. rel을 늘리려면 이 표부터 고친다.
- 링크 하나는 확인할 사실 하나다. 근거가 카드의 `sources`에 없으면 링크에 `"source": {title, url}`을 붙인다.
- 링크에 붙일 수 있는 말: `note`(어떻게 이어지는지 부모용 한 줄. 예: 김유신은 통일 완성 전에 세상을 떠남), `check`(Claude가 의심하고 사용자 확인을 기다리는 링크). 연도 모순은 `check`가 있을 때만 경고로 보고, `note`만으로는 오류다(rel을 사실에 맞게 바꾼다).

## data/cards.json (빌드 결과, 화면이 읽는 것)
```json
{ "built": "2026-12-08", "rels": { "led": { "ko": "이끌었어요", "back_ko": "이끈 사람" } },
  "tags": { "era:goryeo": { "name": "고려", "from": 918, "to": 1391, "color": "#…" } },
  "cards": [ { …원본 필드…, "back": [ { "from": "p-yi-sun-sin", "rel": "led" } ], "now_in": "n-korea" } ] }
```
- `back` = 다른 카드가 이 카드를 가리킨 링크(빌드가 만듦). `now_in` = 좌표가 오늘 속한 나라 카드 id(계산, 바다·모름은 `null`).
- `aliases`로 들어온 옛 id도 찾을 수 있게 `"alias": { "e-giza-pyramid-2560": "l-giza-pyramid" }` 표를 함께 둔다.

## 세계유산 (content/cards/heritage.json, 2026-12-12)
유네스코 세계유산인 장소 카드에 등재 사실과 '인류에게 남긴 의미'를 붙인다. 카드 원본(`places.json`)은 건드리지 않고 이 파일 하나에 모은다.
```json
{ "criteria": { "i": "사람 솜씨의 걸작이에요", …, "x": "귀한 생물이 많이 살아요" },
  "sites": [ { "card": "l-jongmyo", "whc": 738, "name_ko": "종묘", "year": 1995, "criteria": ["iv"],
               "category": "cultural", "parts": 8, "danger": true, "why": "…" } ] }
```
- `criteria`(맨 위): 등재 기준 i~x의 9살 이름표. 화면은 카드마다 이 이름표를 칩으로 보인다.
- `sites[]`: `card` 장소 카드 id, `whc` 유네스코 목록 번호, `name_ko` 등재 이름(카드 이름과 다르면 화면에 함께 보인다. 아직 안 연 가린 말이 들어 있으면 그 줄은 열 때까지 감춘다), `year` 등재 해, `criteria` 기준(i~vi 문화, vii~x 자연), `category` cultural·natural·mixed, `parts` 여러 곳을 묶은 유산이면 모두 몇 곳(선택), `danger` 지금 위험에 처한 유산이면 true(선택), `why` 세계유산이 된 까닭 1~2문장·120자까지(선택, 새로 넣은 카드에는 꼭). `why`는 '이어진 이야기' 판 끝에 '세계유산이 된 까닭'으로 보이고, 이야기가 없는 카드는 그 이름의 단추로 연다. 가릴 말이 들어가면 오류.
- 근거: 번호·해·기준·묶음 수만 유네스코 목록 페이지에서 사실로 옮긴다. 유네스코의 설명 글·사진·자료 파일은 옮기지 않는다. 카드 글은 국가유산청·한국민족문화대백과사전 등을 보고 새로 쓴다.
- 연표 자리는 카드의 `when`(지은 때)을 쓴다. 등재 해는 표시에만.
- `data/cards.json`의 카드에는 빌드가 `"heritage": { whc, name_ko, year, category, criteria: [{id, ko}], parts?, danger?, why? }`로 넣는다.
- 검사: 없는 카드·장소가 아닌 카드, 같은 카드 두 번, 기준·종류가 맞지 않음, 해가 1978년 전, `places-heritage.json` 카드인데 이 파일에 없음(모두 오류).

## 검사 (tools/validate_cards.py) — 오류면 빌드 중단
- id 겹침·접두사·형식, `type`과 접두사 불일치
- `links[].to`, `hidden[].to`, `lineage`, `aliases`가 없는 id를 가리킴
- rel 목록 밖, 종류 짝 틀림, 같은 링크 두 번
- 연도: `from > to`, 0년. 인물이 태어나기 전이나 죽은 뒤의 사건에 `led`/`took_part`/`made` 등 살아 있을 때 관계(오류, `note`로 넘길 수 없음). 사건 해에 살아 있던 인물의 `paved`/`began`(오류). 인물이 살던 때와 나라의 때가 겹치지 않는 `founded`/`ruled`(오류). 생몰년이 `null`이면 그 검사는 건너뛴다.
- `hidden[].text`가 `kid_text`에 없음, 4개 이상(경고)
- `region`·`tags`가 목록 밖, 좌표 범위 밖
- 이미지: `main`이 0장·2장 이상, `src` 파일 없음, `license` 목록 밖·빈 값(오류)
- 경고만: `where` 비어 있음, `sources` 비어 있음, `hidden` 비어 있음

## 옮기는 동안 (옛 형식 파일)
`build_cards.py`가 지금 화면이 읽는 파일을 **지금과 같은 모양 그대로** 계속 만든다: `content/events.json`, `content/korea/events.json`(`page:korea` 태그), `content/korea/people.json`, `content/descriptions.json`, `content/quiz/countries.json`, `content/landmarks.json`. 장소로 합친 10곳은 옛 `events.json`에도 사건으로 다시 써 준다. 옛 `people.json`의 `pic`·`face`는 `kind: illustration` 이미지에서 채운다(지금 화면 유지). 화면이 모두 `data/cards.json`으로 옮겨지면 이 출력을 끈다.
