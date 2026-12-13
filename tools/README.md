# 데이터 만드는 도구 (tools/)

`data/`의 국경 조각, 목록, 한국어 이름, 지형 그림을 만드는 스크립트입니다.
화면이 실행될 때는 외부 호출이 없고, 여기서 미리 만든 파일만 읽습니다.

## 빌드 번호 올리기 (`bump_build.py`)

배포할 때 `python3 -I tools/bump_build.py` 한 번이면 `version.json`과 BUILD를 쓰는 모든 화면 HTML(지금 index·home·cards·quiz)이 함께 다음 번호(한국 날짜 `YYYY.MM.DD-N`)로 바뀝니다. 손으로 다섯 곳을 고치지 않습니다. `--set 번호`로 직접 정하고, `--sync`는 version.json 값을 다시 퍼뜨리기만, `--check`는 CI가 돌리는 불일치 검사입니다(하나라도 다르면 실패 → 아이패드가 옛 화면을 보는 일을 막음).

## 한 번에 다시 만들기

프로젝트 폴더(`history-globe/`)에서:

```bash
python3 -I tools/build_korea_globe.py  # 지구본용 한국사 영토(해안 쪽만 넓힘). build_data 앞뒤 어디서든, 바뀌면 다시
python3 -I tools/build_data.py      # 전체 다시 만들기 (위키데이터는 캐시 사용, 약 1분)
python3 -I tools/validate_data.py   # 검사 (RESULT: OK 가 나와야 함)
python3 -I tools/build_tiles.py     # 바다 덮개 타일 (해안선이 바뀔 때만, 약 3분)
```

- **바다 덮개 타일(2026-12-08):** 지구본의 해안선은 `data/tiles/`의 타일이 그립니다. 바다만 불투명한 타일을
  나라 면보다 위에 띄워서 바다로 삐져나온 나라 면을 가립니다. 그래서 `build_data.py`는 해안을 자르지 않습니다
  (옛 방식은 `--coast-clip`). 원본: `raw/ne10m/`에 Natural Earth 1:10m `ne_10m_land`, `ne_10m_minor_islands`,
  `ne_10m_lakes`, `ne_10m_coastline` geojson (github.com/nvkelso/natural-earth-vector 의 geojson/ 폴더).

- **한국사 데이터(`data/korea/korea.geojson`)가 생기거나 바뀌면 위 두 줄을 그대로 다시 실행**하면 됩니다.
  파일이 없으면 자르기 단계는 건너뛰고 로그에 알려 줍니다.
- 다운로드 파일을 읽으므로 Python은 항상 `-I`(격리 모드)로 실행합니다.

### 선택 사항

| 옵션 | 뜻 |
|---|---|
| `--reuse-simplified` | 단순화 결과(`raw/work/02_simplified.geojson`)를 다시 써서 1~3단계를 건너뜀(한국사만 바뀌었을 때 빠름) |
| `--interval 15000` | 단순화 강도(미터). 크면 더 거칠고 가벼움. 기본 15000 |
| `--composites relation\|polity\|drop` | 괄호 묶음 나라 처리. 기본 `relation`(테두리만) |
| `--korea 경로` | 한국사 파일 경로 바꾸기(시험용) |
| `--korea-qid overlap\|trim\|all` | 한국사와 같은 QID인 Cliopatria 나라를 겹치는 연도에만 뺄지(`overlap`), 거기에 더해 한국사 기간 앞뒤 30년 안에 남은 조각도 뺄지(기본 `trim`), 모든 연도에서 뺄지(`all`) |
| `--offline` | 위키데이터를 부르지 않고 캐시만 씀 |
| `--skip-relief` | 지형 그림 단계 건너뜀 |

## 준비물

- Python 3 표준 라이브러리 + Pillow (WebP 지원)
- Node.js + mapshaper: `cd tools && npm i` (`package.json`에 mapshaper가 적혀 있음)
- 원본 파일(git에 넣지 않음, `raw/`):

| 파일 | 주소 | 라이선스 |
|---|---|---|
| `raw/cliopatria/cliopatria.geojson.zip` (47MB) | https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/v0.2.2/cliopatria.geojson.zip | CC BY 4.0 |
| `raw/ne1/NE1_50M_SR_W.zip` (88MB) | https://naciscdn.org/naturalearth/50m/raster/NE1_50M_SR_W.zip | 퍼블릭 도메인 |

## 단계

1. **압축 풀기**: `raw/*/extracted/`에 풉니다(이미 있으면 건너뜀).
2. **정리**: Cliopatria 행마다 `{id, qid, name, type, from, to}`로 바꿉니다.
   - `id` = `c` + 원본 행 번호(버전 고정이라 안정적). 한국사 때문에 연도가 나뉜 조각은 `c123_1`, `c123_2`.
   - `qid` = `Wikidata` 칸을 `"Q123"` 꼴로. 없으면 `null`(원본에 1행).
   - 한 나라가 시기마다 여러 행(연도 구간이 다른 모양)으로 나뉘어 있으며, 행마다 따로 feature로 둡니다.
3. **단순화**: mapshaper `-simplify visvalingam weighted interval=15000 keep-shapes`. 레이어 전체를 한 번에 단순화해서 이웃 나라와 맞닿은 경계가 같이 움직입니다(틈이 덜 생김).
4. **한국사 자르기(D18)**: 아래 "한국사 자르기 방법" 참고.
5. **다듬기**: 좌표 소수점 2자리, 150km² 미만 조각과 300km² 미만 구멍 삭제(나라마다 가장 큰 조각은 남김).
6. **조각 나누기**: 옛날은 넓게, 현대는 좁게 나누고 한 파일이 1.2MB를 넘으면 반으로 더 나눕니다. 한 나라가 여러 조각에 걸치면 그 조각마다 들어갑니다. `data/manifest.json`도 씁니다.
7. **한국어 이름**: 위키데이터 `wbgetentities`(한 번에 50개, 2초 간격, User-Agent `history-globe-build/0.1`). 응답은 `raw/wikidata_cache/`에 저장해서 다시 실행할 때는 새 번호만 묻습니다. 한국어 라벨이 있는 번호만 `data/names.json`에 넣습니다.
8. **지형 그림**: NE1_50M_SR_W(10800×5400)를 2048×1024 WebP(품질 82)로 줄입니다. 색은 손대지 않았습니다.
9. **측정**: 대표 연도별 나라 수·점 수·크기를 출력하고 `raw/work/stats.json`에 저장합니다.

## 원본 데이터에서 확인한 것 (Cliopatria v0.2.2)

- 13,246행. 칸: `Name, FromYear, ToYear, Area, Type, Wikipedia, Wikidata, SeshatID, Components, MemberOf`.
- `Type`: POLITY 12,869행, RELATION 377행.
- 연도는 정수, 기원전은 음수. 구간은 양 끝 포함(예: −3400~−3201 다음 행이 −3200부터).
- **0년 문제**: `FromYear = 0`은 없고, `ToYear = 0`이 5행(Yuezhi, Parthian Empire, Indo-Scythians, Indo-Greeks, Roman Empire). 모두 다음 행이 1년에 시작하므로 0을 −1로 고칩니다.
- **괄호 묶음 나라**: 이름이 괄호로 시작하는 POLITY 1,365행(43개, 예: "(British Empire)", "(Holy Roman Empire)", "(Warring States China)")은 `Components`에 적힌 나라들을 합친 모양이라, 그대로 칠하면 구성국과 겹쳐 두 번 칠해집니다. 구성국은 모두 같은 시기에 따로 들어 있음을 확인했습니다. 그래서 기본값으로 RELATION(점선 테두리)으로 바꿉니다.
- RELATION의 `Wikidata`는 관계 자체가 아니라 종속국이나 군주(사람)를 가리키는 경우가 있습니다(예: 동군연합 → "프리드리히 2세"). 화면에서 RELATION 이름을 보일 때 주의.
- 같은 위키데이터 번호를 여러 이름이 쓰는 경우가 120개 있습니다(예: "Phoenicia"와 "(Phoenician Empire)").

## 한국사 자르기 방법 (D18)

`data/korea/korea.geojson`의 feature마다 `from`/`to`가 있으므로 연도를 맞춰 자릅니다.

1. Cliopatria feature 하나에 대해, 연도가 겹치고 경계 상자가 겹치는(또는 같은 QID인) 한국사 feature를 찾습니다.
2. 그 한국사 feature들의 시작 연도와 (끝 연도+1)에서 Cliopatria feature의 연도 구간을 나눕니다(0년 건너뜀). 나뉜 각 구간 안에서는 덮는 한국사 feature가 바뀌지 않습니다.
3. 구간마다:
   - 그 구간의 한국사 feature 중 **같은 QID**가 있으면 그 구간은 뺍니다(두 번 칠하지 않음).
   - 아니면 그 구간을 덮는 한국사 폴리곤들을 mapshaper `-erase`로 빼냅니다. 같은 한국사 조합끼리 묶어 한 번에 처리합니다(`raw/work/korea/`).
4. 결과가 반올림 뒤에도 앞 구간과 똑같으면 다시 합쳐서 조각 수를 줄입니다.
5. 다 지워진 조각은 버립니다. 잘못된 한국사 feature(연도 0, from>to, 폴리곤 아님)는 경고만 내고 건너뜁니다.
6. 잘라낸 뒤 남은 넓이가 1,500km² 미만이면 경계 오차로 생긴 부스러기로 보고 버립니다.
7. 로그 끝에 "한국사가 그리는 나라인데 Cliopatria 조각이 남은 연도" 목록이 나옵니다. 두 자료의 시작·끝 연도가 달라서 생기는 것으로, 기본값 `trim`이 한국사 기간 앞뒤 30년(`TRIM_GAP_YEARS`) 안의 조각을 빼므로, 보통은 목록이 비어 있습니다. 그보다 긴 기간(예: 한국사 데이터가 그리지 않는 시기)은 Cliopatria 조각을 그대로 씁니다.

시험용 한국사 파일로 확인함: 겹치는 연도의 Cliopatria 점이 한국사 폴리곤 안에 하나도 남지 않고, 같은 QID(고구려)는 그 연도에 빠짐.

## 파일

| 파일 | 내용 |
|---|---|
| `build_data.py` | 전체 파이프라인 |
| `validate_data.py` | 계약(CONTRACT.md) 검사: 조각 이음, 필수 속성, from≤to, 0년 없음, 조각 크기, 누락 |
| `package.json` | mapshaper 버전 고정 |
| `raw/work/` | 중간 결과(git 제외) |

## 나라 기간 목록 (`build_spans.py` → `data/spans.json`)

조각 파일의 `from`/`to`는 그 모양이 쓰인 기간이라 나라 전체 기간이 아닙니다(예: 고려 993~1257).
화면의 "대략 X ~ Y" 줄은 같은 QID의 POLITY feature를 모두 모은 가장 이른 `from` ~ 가장 늦은 `to`를 씁니다.

```bash
python3 -I tools/build_spans.py   # build_data.py 로 조각을 다시 만든 뒤에 실행
```

- 표준 라이브러리만 씁니다. 출력: `{"Q9683": [623, 910], ...}` (RELATION은 넣지 않음).
- 파일이 없어도 화면은 돌아갑니다. 그때는 큐레이션 설명의 `period`만 보이고, 없으면 기간 줄을 숨깁니다.
- 한국사 나라는 화면이 `data/korea/korea.geojson`에서 QID별로 따로 계산하고, 그 값을 먼저 씁니다.

## 찾기 목록 (`build_search.py` → `data/search.json`)

화면의 "🔍 찾기"가 쓰는 색인입니다. 찾기 창을 처음 열 때 한 번 읽습니다(약 195KB, gzip 약 60KB).

```bash
python3 -I tools/build_search.py   # 조각·한국사·names·설명·사건이 바뀌면 다시 실행
```

- 표준 라이브러리만 씁니다. 읽기만 하는 파일: `data/chunks/*.json`(POLITY만), `data/korea/korea.geojson`, `data/names.json`, `content/descriptions.json`(이름), `content/events.json`.
- 나라: QID마다 한 줄(여러 행을 합침), QID가 없으면 영어 이름마다 한 줄(`"qid": null`).
  `{"qid", "ko", "en"?, "alt"?, "from", "to", "lat", "lng", "best", "area"}`
  - `from`/`to`: 같은 QID POLITY 행 전체 기간. 한국사 QID는 korea.geojson 행만 써서 기간·대표 연도·자리를 정합니다(화면 spanFor와 같은 기준).
  - `best`: 넓이가 가장 큰 행의 가운데 해(그 행 기간 안, 0년 없음). 지금 해가 기간 밖이면 이 해로 옮깁니다.
  - `lat`/`lng`: 그 행의 가장 큰 조각 안쪽 점(평면 무게중심 → 안에 없으면 12×12 격자 표본 → 꼭짓점 평균). 소수점 2자리.
  - `area`: 그 행 넓이(천 km², 램버트 등적 근사). 같은 점수일 때 큰 나라를 앞에 보이는 데만 씁니다.
  - `ko`: 한국사 name_ko → names.json → 설명 name_ko → 영어 이름. `alt`: 설명 name_ko가 ko와 다를 때만(찾기 낱말로만 씀. 화면 이름은 검토된 설명일 때만 설명 이름).
  - `en`: ko와 같거나 없으면 뺍니다.
- 사건: 모두 넣습니다 `{"id", "ko", "year", "lat", "lng"}`. 화면이 events.json과 id로 맞춰 보고, 배포 화면에서는 `reviewed: true`만, `?dev=1`이면 모두 보여 줍니다.
- 파일이 없거나 못 읽으면 찾기 창에 "찾기 목록을 불러오지 못했어요"가 나오고 나머지는 그대로 돌아갑니다.

## 부모 검토 서버 (`review_server.py` → `review.html`)

부모가 아이용 글을 읽어 보고 `reviewed`를 켜거나 글을 고치는 화면(`review.html`)을 **맥에서 저장까지** 하려고 쓰는 작은 서버입니다.

```bash
python3 -I tools/review_server.py              # http://127.0.0.1:8771/review.html
python3 -I tools/review_server.py --port 8772  # 포트를 바꿀 때
python3 -I tools/review_server.py --selftest   # 임시 폴더에서 검사만(진짜 content/는 건드리지 않음)
```

- 표준 라이브러리만 씁니다. `127.0.0.1`에만 묶여서 같은 와이파이의 iPad에서는 열리지 않습니다.
  iPad(또는 GitHub Pages)에서 `review.html`을 열면 **보기 전용**이 되고, 확인·고친 내용은 "내려받기"로 JSON 파일을 받아 보냅니다.
- 프로젝트 폴더를 정적으로 보여 줍니다(모든 응답 `Cache-Control: no-store`). 폴더 밖·숨김 경로(`.git`, `.claude`, `content/.backup` 등)는 404.
- API
  - `GET /api/ping` → `{"ok": true, "app": "history-globe-review"}` (화면이 이것으로 저장 가능 여부를 정함)
  - `POST /api/save?file=descriptions|events&base=<sha256>` (base 필수, 없으면 428) — 본문은 그 파일 **전체** JSON 목록.
    검사(목록·객체·`qid`/`id` 있음·중복 없음·`reviewed`는 true/false·글 칸은 빈칸 아님·기존 항목이 빠지지 않음)
    → 예전 파일을 `content/.backup/<file>-<시각>.json`으로 복사 → 같은 폴더 임시 파일에 쓰고 `os.replace`.
    `base`(화면이 읽었을 때의 sha256)가 지금 파일과 다르면 409(그새 다른 사람이 바꿈).
  - 쓸 수 있는 파일은 `content/descriptions.json`, `content/events.json` 두 개뿐입니다(`eras.json`은 보기만).
- 다른 웹사이트가 브라우저를 통해 저장하지 못하게 `Host`(127.0.0.1/localhost:포트)와 `Origin`을 검사합니다.
- 저장하면 JSON을 `indent=2`, UTF-8 그대로(`ensure_ascii=False`), 끝 줄바꿈으로 다시 씁니다.
- `content/.backup/`은 `.gitignore`에 들어 있습니다. 가끔 지워도 됩니다.
- `.claude/launch.json`에 넣을 때(리드가 추가):
  ```json
  { "name": "history-globe-review", "runtimeExecutable": "python3",
    "runtimeArgs": ["-I", "tools/review_server.py"], "port": 8771 }
  ```

### 2026.11.29-4 바뀐 점 (검토 서버·검토 화면·합치기)

- `POST /api/save`는 이제 `base`가 **꼭** 있어야 합니다. 없으면 `428`(화면을 새로 고친 뒤 다시).
- 백업은 파일마다 **새것 30개**만 남깁니다(`<file>-YYYYmmdd-HHMMSS-ffffff.json` 모양만 정리, `*-merge-*` 백업은 그대로).
- 검토 화면 저장: 보내기 직전의 항목별 내용을 기준으로 삼아, 저장하는 동안 또 고친 항목은 계속 '바뀜'으로 남습니다.
  저장 중에는 버튼이 막힙니다. 고치는 칸에 '고친 글 넣기'를 안 누른 글이 있으면 저장을 거절하고, 창을 닫을 때도 묻습니다.
- 저장 실패 시(서버 모드) 그 파일의 **내려받기** 버튼이 나타납니다. `409`(그새 파일이 바뀜)이면 **다시 맞추기**가 나타나서
  서버 파일을 새로 읽고, 내가 바꾼 항목의 바뀐 칸만 키(`qid`/`id`)로 찾아 다시 얹습니다(다시 '바뀜'이 됨 → 확인 후 저장).

## 검증 결과 합치기 (`merge_reviews.py`)

```bash
python3 -I tools/merge_reviews.py --dry-run   # 무엇이 바뀔지 보기만
python3 -I tools/merge_reviews.py             # 적용 + content/.backup/에 *-merge-* 백업
python3 -I tools/merge_reviews.py --reapply   # applied/ 안의 파일까지 일부러 다시 적용(부모가 고친 글을 덮어쓸 수 있음)
```

- **한 번만 적용**: 문제 없이 적용한 `content/review/*.json`은 `content/review/applied/<이름>-<시각>.json`으로 옮겨집니다.
  다시 실행해도 예전 검증 결과가 부모 결정(검토 화면에서 고친 글, `reviewed`)을 덮어쓰지 않습니다.
  A/B/C 검증 파일은 이미 반영되어 2026.11.29-4에서 `applied/`로 옮겼습니다.
- 바꿀 값 검사: `year`/`from`/`to`는 0이 아닌 정수, `lat` -90~90, `lng` -180~180, `name_ko`·`period`·`kid_text`는 빈칸 아닌 글자,
  `influence_note`·`wiki_ko`는 글자 또는 null. 틀린 값은 건너뛰고 '문제'로 알리며, 문제가 있던 파일은 `applied/`로 옮기지 않습니다
  (고친 뒤 다시 실행. 그 파일의 문제없는 항목은 다시 적용됩니다).

## 링크 허용 목록 메모: `doi.org` (받아들인 위험)

- `config.js MORE_LINK_HOSTS`의 `doi.org`는 DOI 해석기라서 **다른 사이트(논문 출판사)로 넘겨 줍니다**.
  넘어가는 곳을 미리 알 수 없지만, 부모용 '더 볼거리'·근거에서 논문을 여는 데 꼭 필요하고
  링크는 길게 눌러야만 열리며(아이가 실수로 열기 어렵다) 새 창(noopener)으로 열리므로 그대로 둡니다(검토에서 받아들임).

## 3D 모형 넣기 (`model_pipeline.mjs`)
다른 곳에서 받은 모형을 앱 기준(높이 방향, 면 1만 2천, 텍스처 1024 JPEG, 무광, 색 보정, 2MB 이하)에 맞춰요. 준비: `cd tools && npm ci`.
- `node tools/model_pipeline.mjs check app/models/*.glb` — 용량·면·텍스처·밝기·채도와 기준 통과 여부.
- `node tools/model_pipeline.mjs make 원본(.glb/.gltf/.obj) app/models/이름.glb [--zup] [--turn 90] [--tris 12000] [--tex 1024]`.
기준과 이유, 넣는 순서는 `content/review/model-decisions.md`.
