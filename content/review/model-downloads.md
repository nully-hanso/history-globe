# 받아 올 3D 모형 목록

작업 환경이 아래 사이트(공공데이터포털·OpenGameArt·Zenodo)에 접속하지 못해서 직접 받지 못했어요. 한소쌤이 받아 주시면 넣는 일은 이어서 할 수 있어요.

**넘겨주는 방법:** 받은 파일(압축 그대로 가능)을 저장소의 `raw/models-in/` 폴더에 넣고(이 폴더는 깃에 올라가지 않아요), 로컬 Claude Code에 "content/review/model-downloads.md대로 모형 넣어줘"라고 하면 돼요. 넣는 순서는 `content/review/model-decisions.md` 5번에 있어요.

받기 전에 다운로드 페이지의 이용허락이 아래와 같은지 한 번 더 봐 주세요. 상업적 이용 또는 변경이 막혀 있으면(NC, ND, 공공누리 제2~4유형) 받지 않아요.

**받은 결과 (2026-12-13, 로컬 Claude Code):** A의 세 개를 받았어요. 받는 페이지의 이용허락은 모두 아래 표와 같았어요(다보탑 공공누리 제1유형, 치첸이트사 CC0, 피사 Zenodo·Sketchfab 모두 CC BY 4.0).
- 피사의 사탑 → `app/models/pisa.glb` (0.65MB, 1만 2천 면), 치첸이트사 → `app/models/chichenitza.glb` (0.74MB, Blender로 FBX→GLB). 두 카드에 `model`·`model_info`를 넣었어요.
- 다보탑 국가유산청 데이터(OBJ 1.5GB)는 비교 후보라 카드는 그대로 두고, 원본은 `raw/models-in/`에만 있어요.

## A. 가입 없이 받을 수 있는 것 (먼저)

| 모형 | 카드 | 받는 곳 | 이용허락 | 형식 | 메모 |
|---|---|---|---|---|---|
| 다보탑 3D 데이터 | `l-dabotap` | [공공데이터포털 15150537](https://www.data.go.kr/data/15150537/fileData.do) | 공공누리 제1유형 | OBJ | 지금 다보탑 모형을 바꿀지 비교할 후보. 지금 파일은 지우지 않아요 |
| 치첸이트사 엘 카스티요 | `l-chichen-itza` | [OpenGameArt](https://opengameart.org/content/chichen-itza-el-castillo) `chichenitza.zip` | CC0 | 압축(34MB) | 만든 사람 elopez7 |
| 피사의 사탑 | `l-pisa-tower` | [Zenodo 10336268](https://zenodo.org/records/10336268) `f0456bc36bdc4bfd8890f0dfdaf86656.glb` | CC BY 4.0 | GLB(2.6MB) | 만든 사람 Aglaiapoulida. Sketchfab 원본과 같은 모형이고, Sketchfab 쪽 이용허락도 2026-12-13에 CC BY 4.0으로 확인 |

Zenodo는 Sketchfab의 CC 모형을 옮겨 둔 곳(Objaverse)이라 가입 없이 받을 수 있어요. 파일 이름의 32자리가 Sketchfab 주소 끝 번호와 같으면 같은 모형이에요.

## B. Sketchfab에만 있을 수 있는 것

먼저 Zenodo 검색창에 Sketchfab 주소 끝의 32자리 번호를 넣어 보세요. 나오면 가입 없이 받으면 되고, 안 나오면 Sketchfab 가입이 필요해요. (작업 환경에서 Zenodo 검색이 막혀 이 네 개는 확인하지 못했어요.)

| 모형 | 카드 | Sketchfab 페이지 | 이용허락(조사 때) | 받을 형식 | 메모 |
|---|---|---|---|---|---|
| 기자의 대피라미드 | `l-giza-pyramid` | [ianicolo](https://sketchfab.com/3d-models/the-great-pyramid-of-giza-4a251113722f4d969b6cf2ca5f35c502) | CC BY | glTF(.glb) | 36만 면이라 크게 줄여요 |
| 스톤헨지 | `l-stonehenge` | [hermes3](https://sketchfab.com/3d-models/stonehenge-england-vr-7e7febabef2045a68755cc39c8c7c91f) | CC BY | glTF(.glb) | 35만 면 |
| 타지마할 | `l-taj-mahal` | [Mihir](https://sketchfab.com/3d-models/3d-taj-mahal-82ed9638a1f24d24b7bd301e3bcff57a) | CC BY | glTF(.glb) | 19만 면 |
| 에펠탑 | `l-eiffel-tower` | [Jonathan To](https://sketchfab.com/3d-models/eiffel-tower-toshueyi-3a1c5d841d424ee8a8c18ae077473e41) | CC BY | glTF(.glb) | 2천 면, 단순한 모양이라 다른 모형과 어울리는지 보고 정해요 |

Sketchfab에서 받을 때는 "glTF" 또는 "GLB"를 고르세요(원본 형식은 받지 않아도 돼요). 이용허락이 페이지에서 CC BY·CC0이 아니면 받지 말아 주세요.

## 넣지 않은 것

- 비영리(NC)·유료 모형, 이용 조건이 불분명한 Fab의 국가유산 모형(조사 문서 기준).
- 창덕궁 사정기비각(공공데이터포털 15114612, 공공누리 제1유형): 받을 수는 있지만 카드가 없는 작은 건물이라 이번엔 넣지 않아요.
- 모아이(peel-3d, CC BY): 실물이 아닌 복제품 스캔이라 보류. 넣고 싶으면 말씀해 주세요.
