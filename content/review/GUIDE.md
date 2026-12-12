# 검증 담당 공통 지침 (2026-11-29 밤샘)

## 목적
content/descriptions.json(나라 70)과 content/events.json(사건 40)을 공개(reviewed:true)하기 전에 검증한다.
사용자(부모) 요청:
- 확인이 필요한 건 논문·공식 입장으로 검증한다.
- 국가별 의견이 다르면 **우리나라(대한민국) 기준**으로 잡는다. 예: 고구려·발해는 한국사, 동해, 독도, 일제 강점(식민 지배), 고조선 건국 연대는 '전해지는 해'로 표기.
- 문장은 **교과서에 실릴 수 있는 수준**으로: 사실 정확, 가치 판단은 교과서 수준의 일반적 서술만, 과장·추측 금지, 9살이 읽는 해요체 3~4문장(220자 안쪽). 글 기준 전체는 `CONTRACT.md`의 '글 기준 (2026-12-12, 9살)'(사망·희생을 분명히 쓰기, 유명한 말 네 갈래, 이야기 속 인물, 손 링크의 까닭).
- 다른 견해 중 중요한 관점(학계에서 비슷한 무게의 증거가 있는 견해, 다른 나라의 공식 입장, 다양성 관점)은 본문에 섞지 말고 `more`(더 볼거리)로 연결한다.

## 카드 글 다시 쓰기 대조표 (2026-12-12)
- 9살 기준으로 카드 글을 고칠 때는 `content/review/rewrite-NN.md`에 카드마다 고치기 전·후 글, 바뀐 사실, 근거(직접 열어 본 주소), 확인하지 못한 것을 남긴다. `reviewed`는 그대로 두고, 사용자가 묶음 하나씩 모든 카드를 본다. 확인을 받은 뒤 다음 묶음으로 간다.
- 자료마다 다른 사실(나이 등)은 카드의 `review_note`에 적는다.

## 근거 우선순위
1. 국사편찬위원회(우리역사넷 contents.history.go.kr, 한국사데이터베이스 db.history.go.kr), 동북아역사재단(nahf.or.kr), 국가유산청(heritage.go.kr / khs.go.kr), 국립중앙박물관(museum.go.kr, emuseum.go.kr)
2. 한국민족문화대백과사전(encykorea.aks.ac.kr, 한국학중앙연구원)
3. KCI 등재 논문(kci.go.kr), DOI가 있는 학술 논문(doi.org), 공신력 있는 백과(브리태니커), UNESCO(whc.unesco.org), NASA 등 공식 기관
4. 위키백과(ko/en)는 보조 근거로만. 위키백과만으로 결론 내지 않는다.
- 직접 열어서 확인한 페이지만 인용한다. 주소를 지어내지 않는다. 인용은 15단어 이하, 되도록 요약.
- 웹 요청은 일반 User-Agent("history-globe-review/0.1"), 천천히, 개인정보 넣지 않기.

## 결과 파일 (자기 그룹 파일에만 쓴다: content/review/<그룹>.json)
작업하면서 자주 저장한다(한도에 걸려 끊겨도 남도록). UTF-8, 올바른 JSON.
```json
{
  "group": "A",
  "updated": "2026-11-29T03:00",
  "items": [
    {
      "kind": "desc",                // desc | event | era
      "key": "Q28370",               // desc=qid, event=id, era=name
      "verdict": "ok",               // ok(그대로 공개) | fixed(고친 판으로 공개) | hold(공개 보류: 해결 못 한 사실 오류가 있을 때만)
      "changes": { "kid_text": "…", "period": "…" },   // 바꿀 필드만. desc: name_ko, period, kid_text, influence_note, wiki_ko / event: name_ko, year, lat, lng, kid_text, sources
      "more": [ { "title": "…", "url": "https://…", "kind": "official|paper|encyclopedia|view", "note": "한 줄: 무엇을 더 볼 수 있는지 / 어떤 다른 견해인지" } ],
      "evidence": [ { "title": "…", "publisher": "…", "url": "https://…", "note": "이 근거로 무엇을 확인했는지" } ],
      "review_note": "부모가 알면 좋은 점(없으면 null)",
      "decisions": [ "우리나라 기준으로 정한 것, 고른 연도 등 판단 기록" ]
    }
  ],
  "summary": "그룹 전체 요약(한국어)"
}
```
- 모든 항목에 evidence를 최소 1개(가능하면 공식·학술 1개 이상) 단다.
- `more`의 url은 다음 사이트만 링크로 보인다(그 밖은 제목만 보임): ko.wikipedia.org, encykorea.aks.ac.kr, contents.history.go.kr, db.history.go.kr, www.history.go.kr, nahf.or.kr, www.nahf.or.kr, kci.go.kr, www.kci.go.kr, scienceon.kisti.re.kr, dbpia.co.kr, www.dbpia.co.kr, riss.kr, www.riss.kr, doi.org, en.wikipedia.org, www.britannica.com, nasa.gov, www.nasa.gov, unesco.org, whc.unesco.org, heritage.go.kr, www.heritage.go.kr, www.khs.go.kr, emuseum.go.kr, www.museum.go.kr
- 기존 content/README.md의 ⚠️ 항목은 반드시 짚고 결론을 decisions에 적는다.
- descriptions.json / events.json / eras.json 자체는 고치지 않는다(리드가 병합).
