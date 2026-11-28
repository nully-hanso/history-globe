# 한국사 페이지 내용 지침 (2026-11-29)

한국사 페이지(korea.html)는 시대별 한반도 지도 + 사건 핀 + 인물 카드로 이루어진다.
보는 사람: 6살 아이와 부모. 아이는 「한국을 빛낸 100명의 위인들」 노래를 다 외우고, 40위인 노래도 자주 들었다.

## 근거 (content/review/GUIDE.md와 같다)
1. 국사편찬위원회(우리역사넷 contents.history.go.kr, 한국사데이터베이스 db.history.go.kr) ← 가장 우선
2. 한국민족문화대백과사전(encykorea.aks.ac.kr), 국가유산청, 국립중앙박물관, 국가보훈부 공훈전자사료관(e-gonghun.mpva.go.kr)
3. KCI 논문, 브리태니커
4. 위키백과는 보조로만(노래 가사 목록 확인 등).
- 직접 열어 확인한 페이지만 인용한다. 주소를 지어내지 않는다. 인용은 짧게, 되도록 요약.
- 노래 가사는 옮겨 적지 않는다(저작권). 인물 이름 목록만 쓴다.
- 웹 요청은 일반 User-Agent, 천천히. 개인정보 넣지 않기.
- 한도가 빠듯하다: 인물마다 공식 근거 1개(한국민족문화대백과 인물 항목이면 충분)를 원칙으로, 논란이 있을 때만 더 연다.

## 쓰는 법
- 우리나라(대한민국) 기준, 교과서 수준. 6살에게 읽어 주는 해요체 2~3문장. 쉬운 낱말.
- 폭력·잔혹한 장면은 쓰지 않는다(전쟁은 "물리쳤어요", "지켜 냈어요" 정도). 숫자는 꼭 필요할 때만.
- 평가가 엇갈리는 점은 본문에 넣지 않고 `more`(더 볼거리) 또는 `review_note`(부모용)로.
- 전설·건국 신화(단군, 주몽, 박혁거세 등)는 "~라고 전해져요"로 쓴다.
- 생몰년이 불확실하면 `born`/`died`를 null로 두고 `life`에 "?~612년 무렵"처럼 적는다.
- 1948년 이후 정치인(대통령 등)과 살아 있는 사람은 넣지 않는다. 문화·과학·스포츠 인물은 고인에 한해 교과서·공식 평가가 정리된 사람만.

## 시대 id (era)
gojoseon 고조선 / yeoreo 여러 나라 / samguk 삼국과 가야 / nambuk 남북국 / goryeo 고려 /
joseon1 조선 전기(1392~1591) / joseon2 조선 후기(1592~1875) / gaehang 개항기·대한제국(1876~1910) /
ilje 일제 강점기(1910~1945) / gwangbok 광복과 정부 수립(1945~1949) / war 6·25 전쟁(1950~1953) / daehan 대한민국(1953~)
- 인물의 era는 주로 활동한 시대 하나.

## 결과 파일: content/review/<그룹>.json (자기 파일에만, 자주 저장)
```json
{
  "group": "K1",
  "items": [
    {
      "kind": "person",
      "id": "p-sejong",                 // p- + 로마자(국어 로마자 표기, 소문자, 하이픈)
      "name_ko": "세종 대왕",
      "hanja": "世宗",                   // 없으면 null
      "born": 1397, "died": 1450,       // 모르면 null
      "life": "1397~1450",              // 화면에 보일 글. 기원전은 "기원전 ○년"
      "era": "joseon1",
      "role": "임금",                    // 임금 | 왕비·왕족 | 장군 | 신하·관리 | 학자 | 스님 | 과학자·발명가 | 예술가 | 의병·독립운동가 | 상인·기업가 | 탐험가·외교관 | 교육자·사회운동가 | 체육인 | 그 밖
      "songs": ["100"],                 // "100" = 한국을 빛낸 100명의 위인들, "40" = 40위인 노래. 없으면 []
      "kid_text": "…",
      "events": ["e-hunminjeongeum-1446"],   // 관련 사건 id(아래 사건 목록 또는 새로 만든 사건)
      "sources": [ { "title": "한국민족문화대백과사전 「세종」", "url": "https://encykorea.aks.ac.kr/Article/E…" } ],
      "more": [ { "title": "…", "url": "…", "kind": "official|paper|encyclopedia|view", "note": "한 줄" } ],
      "review_note": null,              // 부모가 알면 좋은 점(논란, 전설 여부 등)
      "decisions": []                   // 판단 기록
    },
    {
      "kind": "event",
      "id": "e-wihwado-1388",           // e- + 이름 + 해
      "name_ko": "위화도 회군",
      "year": 1388,
      "lat": 40.08, "lng": 124.40,      // 일어난 곳. 정확하지 않으면 review_note에 '대략 위치'
      "kid_text": "…",
      "sources": [ … ],
      "review_note": null,
      "decisions": []
    }
  ],
  "summary": "한국어 요약"
}
```
- 사건은 인물과 이어지는 것만, 시대마다 너무 많지 않게(새 사건은 그룹당 15개 이하).
- 이미 있는 사건(아래)은 새로 만들지 말고 id를 쓴다.

## 이미 있는 한국사 사건 id
e-gwanggaeto-stele-414 광개토 대왕릉비 / e-salsu-612 살수 대첩 / e-cheomseongdae-632 첨성대 /
e-samguk-unification-676 삼국 통일 / e-bulguksa-751 불국사 / e-cheonghaejin-828 청해진 /
e-yungwan-9seong-1107 윤관의 동북 9성 / e-tripitaka-koreana-1251 팔만대장경 / e-jikji-1377 직지 /
e-gyeongbokgung-1395 경복궁 / e-cheugugi-1441 측우기 / e-hunminjeongeum-1446 훈민정음 /
e-hansando-1592 한산도 대첩 / e-hwaseong-1796 수원 화성 / e-daedongyeojido-1861 대동여지도 /
e-gyeonginseon-1899 경인선 / e-gukchae-bosang-1907 국채 보상 운동 / e-samil-1919 3·1 운동 /
e-provisional-government-1919 임시 정부 / e-cheongsanri-1920 청산리 대첩 / e-yuksip-1926 6·10 만세 /
e-gwangju-students-1929 광주 학생 항일 운동 / e-yun-bonggil-1932 윤봉길 의거 /
e-liberation-army-1940 한국광복군 / e-liberation-1945 8·15 광복 / e-moscow-conference-1945 /
e-joint-commission-1946 / e-north-south-talks-1948 남북 협상 / e-jeju-43-1948 / e-rok-government-1948 정부 수립 /
e-seoul-olympics-1988 서울 올림픽

## 추가 규칙 (목록 확정 뒤)
- 목록: content/korea/people-list.json. 자기 그룹(group 값)의 사람만 쓴다. 목록에 없는 사람을 더하지 않는다.
- 모둠 카드(members가 있는 항목: 강좌칠현·사육신·생육신·삼학사): role "모둠", `members`를 그대로 옮기고, kid_text는 모둠 전체를 설명(누가 왜 그렇게 불리는지). 사육신 등 처형 장면은 쓰지 않는다.
- 이야기 속 인물(role_hint): role "이야기 속 인물". 실제 사람이 아님을 첫 문장에 밝힌다.
- 이완용: 교과서 서술대로 사실만(을사늑약·한일 병합 조약에 앞장서 나라를 팔았다는 평가). 아이 말투로 담백하게.
- 시대 소개: 자기 그룹의 시대마다 kind "era" 항목 하나 — {"kind":"era","id":"goryeo","kid_text":"…(2~3문장)","sources":[…]}. 그 시대가 어떤 때였는지 교과서 단원 첫머리 수준.
- 노래 이름 확인은 끝났다(ko.wikipedia 표와 대조). songs 값은 목록 그대로 쓴다.
