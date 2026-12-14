# 받아 올 3D 모형 목록

> **2026-12-14: 3D 모형은 앱에서 뺐어요(한소쌤 결정).** 사진보다 흐려 보이고, 돌아다니는 체험은 그래픽 투자가 커서예요. 이 문서는 나중에 되살릴 때를 위한 기록이에요.

작업 환경이 아래 사이트(공공데이터포털·OpenGameArt·Zenodo·Sketchfab)에서 파일을 받지 못해서 직접 받지 못했어요. 한소쌤이 받아 주시면 넣는 일은 이어서 할 수 있어요.

**넘겨주는 방법:** 받은 파일(압축 그대로 가능)을 저장소의 `raw/models-in/` 폴더에 넣고(이 폴더는 깃에 올라가지 않아요), 로컬 Claude Code에 "content/review/model-downloads.md대로 모형 넣어줘"라고 하면 돼요. 넣는 순서는 `content/review/model-decisions.md` 5번에 있어요.

받기 전에 다운로드 페이지의 이용허락이 아래와 같은지 한 번 더 봐 주세요. 상업적 이용 또는 변경이 막혀 있으면(NC, ND, 공공누리 제2~4유형) 받지 않아요.

**받은 결과 (2026-12-14, 로컬 Claude Code):** A의 네 개를 받았어요. 받는 페이지의 이용허락은 모두 아래 표와 같았어요(다보탑 공공누리 제1유형, 치첸이트사 CC0, 피사·스톤헨지 Zenodo·Sketchfab 모두 CC BY 4.0).
- 피사의 사탑 → `app/models/pisa.glb`, 치첸이트사 → `app/models/chichenitza.glb`(Blender로 FBX→GLB).
- 스톤헨지 → `app/models/stonehenge.glb`. 들판이 넓어 돌이 아주 작게 보여서 돌 둘레 23m 밖을 잘라 냈어요. Sketchfab의 만든 사람 표시 이름은 "Graphic solutions"(계정 hermes3)이고, Zenodo에는 gsxn으로 적혀 있어요.
- 다보탑 → `app/models/dabotap-scan.glb`로 바꿨어요(한소쌤 결정, 2026-12-14). 스캔에 둘레 바닥이 함께 있고 거꾸로 누워 있어서 바닥을 잘라 내고 세운 뒤 1,070만 면을 1만 5천 면으로 줄였어요. 예전 `app/models/dabotap.glb`는 지우지 않았어요.
- B 세 개는 Sketchfab 로그인 없이 받았어요(2026-12-14). Sketchfab의 CC 모형을 모아 둔 Objaverse가 Hugging Face(`allenai/objaverse`)에도 있어서, 같은 32자리 번호의 GLB를 받았어요. 이용허락은 Sketchfab 페이지에서 세 개 모두 CC BY 4.0으로 다시 확인했어요.
  - 기자의 대피라미드 → `app/models/giza.glb`: 둘레의 땅을 잘라 냈어요.
  - 타지마할 → `app/models/tajmahal.glb`: 넓은 바닥판을 뺐어요. 색 텍스처가 없는 흰 모형이에요(대리석이라 그대로 씀). C의 예비(choi464, Zenodo 10334151)도 받아 봤는데 역시 텍스처가 없고 정원이 길게 붙어 있어서 쓰지 않았어요.
  - 에펠탑 → `app/models/eiffel.glb`: 바닥의 위성 사진 판을 뺐어요.

## A. 가입 없이 받을 수 있는 것 (먼저)

| 모형 | 카드 | 받는 곳 | 이용허락 | 형식 | 메모 |
|---|---|---|---|---|---|
| 다보탑 3D 데이터 | `l-dabotap` | [공공데이터포털 15150537](https://www.data.go.kr/data/15150537/fileData.do) | 공공누리 제1유형 | OBJ | 지금 다보탑 모형을 바꿀지 비교할 후보. 지금 파일은 지우지 않아요 |
| 치첸이트사 엘 카스티요 | `l-chichen-itza` | [OpenGameArt](https://opengameart.org/content/chichen-itza-el-castillo) `chichenitza.zip` | CC0 | 압축(34MB) | 만든 사람 elopez7 |
| 피사의 사탑 | `l-pisa-tower` | [Zenodo 10336268](https://zenodo.org/records/10336268) `f0456bc36bdc4bfd8890f0dfdaf86656.glb` | CC BY 4.0 | GLB(2.6MB) | 만든 사람 Aglaiapoulida. Sketchfab 원본과 같은 모형이고, Sketchfab 쪽 이용허락도 2026-12-13에 CC BY 4.0으로 확인 |
| 스톤헨지 | `l-stonehenge` | [Zenodo 10229605](https://zenodo.org/records/10229605) `7e7febabef2045a68755cc39c8c7c91f.glb` | CC BY 4.0 | GLB(13.9MB) | Sketchfab 원본 [Stonehenge England - VR](https://sketchfab.com/3d-models/stonehenge-england-vr-7e7febabef2045a68755cc39c8c7c91f)과 같은 파일(번호 같음). 만든 사람 gsxn. 둘 중 받기 쉬운 곳 하나에서 받으면 돼요 |

Zenodo는 Sketchfab의 CC 모형을 옮겨 둔 곳(Objaverse)이라 가입 없이 받을 수 있어요. 파일 이름의 32자리가 Sketchfab 주소 끝 번호와 같으면 같은 모형이에요.

## B. Sketchfab에서 받을 것 (한소쌤, 로그인 필요)

받을 형식은 **GLB**예요. Sketchfab 모형 페이지의 "Download 3D Model"을 누르면 나오는 목록에서 "Autoconverted format"의 GLB를 고르세요(없으면 glTF zip). 이용허락은 2026-12-13에 각 페이지에서 다시 확인했어요.

| 모형 | 카드 | Sketchfab 페이지 이름 | 만든 사람 | 이용허락 | 형식 | 메모 |
|---|---|---|---|---|---|---|
| 기자의 대피라미드 | `l-giza-pyramid` | [The Great Pyramid of Giza](https://sketchfab.com/3d-models/the-great-pyramid-of-giza-4a251113722f4d969b6cf2ca5f35c502) | ianicolo | CC BY 4.0 | GLB | 36만 면, 넣을 때 줄여요 |
| 타지마할 | `l-taj-mahal` | [3D Taj mahal](https://sketchfab.com/3d-models/3d-taj-mahal-82ed9638a1f24d24b7bd301e3bcff57a) | Mihir (@hacked909) | CC BY 4.0 | GLB | 19만 면 |
| 에펠탑 | `l-eiffel-tower` | [Eiffel Tower - Toshueyi 3D Model](https://sketchfab.com/3d-models/eiffel-tower-toshueyi-3a1c5d841d424ee8a8c18ae077473e41) | Joanthan To (@jonathanto99) | CC BY 4.0 | GLB | 2천 면. 단순한 모양이라 다른 모형과 어울리는지 넣은 뒤 봐요 |

받을 때 페이지의 이용허락이 "CC Attribution"인지 한 번 더 봐 주세요. 받은 GLB는 위 A와 같이 `raw/models-in/`에 넣으면 돼요.

## C. 예비 (가입 없이, Zenodo)

B에서 받은 모형이 앱에 어울리지 않을 때 대신 써요.

| 모형 | 카드 | 받는 곳 | 만든 사람 | 이용허락 | 형식 | 메모 |
|---|---|---|---|---|---|---|
| 타지마할 | `l-taj-mahal` | [Zenodo 10334151](https://zenodo.org/records/10334151) | choi4641 | CC BY 4.0 | GLB(1.1MB) | B와 다른 모형 |
| 기자 피라미드 | `l-giza-pyramid` | [Zenodo 10313356](https://zenodo.org/records/10313356) | pierre391 | CC BY 4.0 | GLB(39MB) | 사진 측량본이라 피라미드 세 개와 주변이 함께 있을 수 있어요 |

에펠탑은 예비가 없어요. Zenodo에 있는 것은 아주 단순한 모형(19KB), 색 없는 3D 프린트용(3.5MB), 주변까지 담긴 155MB 측량본뿐이라 맞지 않았어요. 피라미드 후보 중 Zenodo 10332373(68KB, 단순)과 10336627(내부 통로 설명용)도 맞지 않았어요.

## 넣지 않은 것

- 비영리(NC)·유료 모형, 이용 조건이 불분명한 Fab의 국가유산 모형(조사 문서 기준).
- 창덕궁 사정기비각(공공데이터포털 15114612, 공공누리 제1유형): 받을 수는 있지만 카드가 없는 작은 건물이라 이번엔 넣지 않아요.
- 모아이(peel-3d, CC BY): 실물이 아닌 복제품 스캔이라 보류. 넣고 싶으면 말씀해 주세요.
