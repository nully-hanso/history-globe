# 받아 올 3D 모형 목록

작업 환경이 아래 사이트(공공데이터포털·OpenGameArt·Zenodo·Hugging Face)에 접속하지 못해서 직접 받지 못했어요. 한소쌤이 받아 주시면 넣는 일은 이어서 할 수 있어요.

**넘겨주는 방법:** 받은 파일(압축 그대로 가능)을 저장소의 `raw/models-in/` 폴더에 넣고(이 폴더는 깃에 올라가지 않아요), 로컬 Claude Code에 "content/review/model-downloads.md대로 모형 넣어줘"라고 하면 돼요. 넣는 순서는 `content/review/model-decisions.md` 5번에 있어요.

받기 전에 다운로드 페이지의 이용허락이 아래와 같은지 한 번 더 봐 주세요. 상업적 이용 또는 변경이 막혀 있으면(NC, ND, 공공누리 제2~4유형) 받지 않아요.

## A. 가입 없이 받을 수 있는 것 (먼저)

| 모형 | 카드 | 받는 곳 | 이용허락 | 형식 | 메모 |
|---|---|---|---|---|---|
| 다보탑 3D 데이터 | `l-dabotap` | [공공데이터포털 15150537](https://www.data.go.kr/data/15150537/fileData.do) | 공공누리 제1유형 | OBJ | 지금 다보탑 모형을 바꿀지 비교할 후보. 지금 파일은 지우지 않아요 |
| 치첸이트사 엘 카스티요 | `l-chichen-itza` | [OpenGameArt](https://opengameart.org/content/chichen-itza-el-castillo) `chichenitza.zip` | CC0 | 압축(34MB) | 만든 사람 elopez7 |
| 피사의 사탑 | `l-pisa-tower` | [Zenodo 10336268](https://zenodo.org/records/10336268) `f0456bc36bdc4bfd8890f0dfdaf86656.glb` | CC BY 4.0 | GLB(2.6MB) | 만든 사람 Aglaiapoulida. Sketchfab 원본과 같은 모형이고, Sketchfab 쪽 이용허락도 2026-12-13에 CC BY 4.0으로 확인 |

Zenodo는 Sketchfab의 CC 모형을 옮겨 둔 곳(Objaverse)이라 가입 없이 받을 수 있어요. 파일 이름의 32자리가 Sketchfab 주소 끝 번호와 같으면 같은 모형이에요.

## B. Sketchfab 대신 받을 곳 (2026-12-13 다시 찾음)

Sketchfab 계정 연결이 되지 않아 4개를 가입 없이 받을 수 있는 곳에서 다시 찾았어요. 모두 Zenodo(Sketchfab의 CC 모형을 옮겨 둔 곳)이고, 이용허락은 Zenodo 페이지에서 확인했어요.

| 모형 | 카드 | 받는 곳 | 이용허락 | 형식 | 메모 |
|---|---|---|---|---|---|
| 스톤헨지 | `l-stonehenge` | [Zenodo 10229605](https://zenodo.org/records/10229605) `7e7febabef2045a68755cc39c8c7c91f.glb` | CC BY 4.0 | GLB(13.9MB) | 처음 고른 Sketchfab 모형과 같은 파일(번호 같음). 만든 사람 gsxn |
| 타지마할 | `l-taj-mahal` | [Zenodo 10334151](https://zenodo.org/records/10334151) | CC BY 4.0 | GLB(1.1MB) | 처음 고른 것과 다른 모형. 만든 사람 choi4641 |
| 기자 피라미드 | `l-giza-pyramid` | [Zenodo 10313356](https://zenodo.org/records/10313356) `b30a5047bd1e4b28a10e438df2bc1428.glb` | CC BY 4.0 | GLB(39MB) | 동영상으로 만든 사진 측량 모형이라 피라미드 세 개와 주변이 함께 있을 수 있어요. 받은 뒤 큰 피라미드만 남길지 봐요. 만든 사람 pierre391 |

**로컬 Claude Code가 먼저 해 볼 것 (처음 고른 모형):** Objaverse(Sketchfab CC 모형 80만 개를 모은 공개 자료, Hugging Face에 있고 가입 없이 받기 가능)에 처음 고른 모형이 들어 있으면 그게 더 나아요. `pip install objaverse` 후 `objaverse.load_objects(uids=[...])`로 아래 번호를 받아 보고, 같이 받는 정보(`load_annotations`)의 license가 CC BY 또는 CC0일 때만 써요. 들어 있는지는 제가 확인하지 못했어요.
- 피라미드 `4a251113722f4d969b6cf2ca5f35c502`(ianicolo)
- 타지마할 `82ed9638a1f24d24b7bd301e3bcff57a`(Mihir)
- 에펠탑 `3a1c5d841d424ee8a8c18ae077473e41`(Jonathan To)

## C. 끝까지 마땅한 걸 못 찾은 것 (나중에 Fab에서)

| 모형 | 카드 | 이유 |
|---|---|---|
| 에펠탑 | `l-eiffel-tower` | Zenodo에 있는 것은 초등학생이 만든 아주 단순한 모형(19KB), 색 없는 3D 프린트용(3.5MB, 안테나 없음), 주변까지 담긴 155MB 측량본뿐이에요. 위 Objaverse에서 Jonathan To 모형이 나오지 않으면 Fab에서 찾아요 |

같은 이유로 맞지 않았던 피라미드 후보: Zenodo 10332373(68KB, 단순), 10336627(내부 통로 설명용 모형).

## 넣지 않은 것

- 비영리(NC)·유료 모형, 이용 조건이 불분명한 Fab의 국가유산 모형(조사 문서 기준).
- 창덕궁 사정기비각(공공데이터포털 15114612, 공공누리 제1유형): 받을 수는 있지만 카드가 없는 작은 건물이라 이번엔 넣지 않아요.
- 모아이(peel-3d, CC BY): 실물이 아닌 복제품 스캔이라 보류. 넣고 싶으면 말씀해 주세요.
