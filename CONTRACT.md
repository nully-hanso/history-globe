# 팀 약속 (파일 소유와 데이터 형식)

기획서: `spec-history-globe.md` (결정 D1~D24). 시안: `design/mockup-dark-v2.png`.
모든 경로는 `history-globe/` 기준이다. **각 담당은 자기 소유 경로에만 쓴다.** 다른 담당의 파일은 읽기만 한다.

| 담당 | 쓰는 경로 |
|---|---|
| 데이터 | `tools/`, `raw/`(git 제외), `data/manifest.json`, `data/chunks/`, `data/names.json`, `data/relief.webp`, `data/ATTRIBUTION.md` |
| 화면 | `index.html`, `app/`(js, css), `manifest.webmanifest`, `dev-fixtures/`, `.claude/launch.json` |
| 내용 | `content/descriptions.json`, `content/events.json`, `content/eras.json`, `content/landmarks.json`, `content/README.md` |
| 한국사 | `data/korea/` (korea.geojson, SOURCES.md, 작업 메모) |

## 공통 규칙
- 연도는 정수. 기원전은 음수, 기원후는 양수, **0년은 없다**. 범위는 양 끝 포함 (`from ≤ y ≤ to`).
- 나라를 가리키는 키는 **위키데이터 QID**(예: `"Q28179"`)다. 없으면 `null`.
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
    "kid_text": "2~3문장, 6살에게 읽어주는 말투", "wiki_ko": "https://ko.wikipedia.org/wiki/고구려",
    "influence_note": null, "reviewed": false } ]
```
- `reviewed: false`면 화면에 보이지 않는다. 부모가 검토한 뒤 `true`로 바꾼다. 단, 개발 중에는 `?dev=1`이면 미검토 항목도 보인다.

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
- `reviewed: false`면 부모 검토 전. 검토는 review.html(랜드마크 칸)에서 한다.

## content/eras.json (확대 막대 위 한국사 시대 띠)
```json
[ { "name": "삼국", "from": -57, "to": 676, "color": "#…" } ]
```

## 화면이 기대하는 것
- 화면은 `data/manifest.json`을 읽고, 현재 연도에 맞는 조각만 불러온다.
- 데이터가 아직 없으면 `dev-fixtures/`의 작은 견본으로 돌아가야 한다(화면 담당이 만든다).
- 이름 표시 순서: 큐레이션 설명의 `name_ko` → `names.json` → 영어 `name`.
