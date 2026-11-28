# 데이터 출처와 라이선스

이 앱의 지도 데이터는 아래 자료를 바탕으로 만들었습니다.

## 세계 국경: Cliopatria v0.2.2

- 자료: *Cliopatria – A geospatial database of world-wide political entities from 3400 BCE to 2024 CE*
- 만든 곳: Seshat Global History Databank
- 버전: v0.2.2 (Git 태그 `v0.2.2`)
- 주소: https://github.com/Seshat-Global-History-Databank/cliopatria
- 라이선스: CC BY 4.0 (크리에이티브 커먼즈 저작자표시 4.0 국제) — https://creativecommons.org/licenses/by/4.0/deed.ko
- **변경함(단순화·분할·한국사 영역 잘라냄)**
  - 경계선 점을 줄여 단순화하고, 좌표를 소수점 2자리로 줄였습니다.
  - 아주 작은 섬 조각과 작은 구멍을 지웠습니다(나라마다 가장 큰 조각은 남김).
  - 연도 구간별 파일로 나눴습니다.
  - 한국사 영토(`data/korea/korea.geojson`)가 덮는 자리는 해당 연도에 한해 잘라냈고, 같은 나라(같은 위키데이터 번호)는 그 연도에 빼고 한국사 영토로 그립니다.
  - 괄호로 묶인 묶음 나라(예: "(British Empire)")는 색칠하지 않고 테두리(RELATION)로 바꿨습니다.
  - 끝 연도가 0년으로 적힌 5개 행은 기원전 1년(−1)으로 고쳤습니다(0년은 없음).

## 지형 그림: Natural Earth

- 자료: Natural Earth I with Shaded Relief and Water, 1:50m (`NE1_50M_SR_W`)
- 주소: https://www.naturalearthdata.com/
- 라이선스: 퍼블릭 도메인 (Made with Natural Earth)
- 변경함: 2048×1024로 줄이고 WebP로 저장했습니다.

## 나라 이름(한국어): 위키데이터

- 자료: Wikidata 한국어 라벨 (`data/names.json`)
- 주소: https://www.wikidata.org/
- 라이선스: CC0 1.0 (퍼블릭 도메인) — https://creativecommons.org/publicdomain/zero/1.0/deed.ko

## 한국사 영토

- `data/korea/SOURCES.md`를 따릅니다(한국사 담당이 작성).
