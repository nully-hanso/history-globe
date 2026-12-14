#!/usr/bin/env python3
"""카드 원본 검사 (CONTRACT.md '카드' 절).

    python3 -I tools/validate_cards.py          # 오류·경고 모두 보이기, 오류가 있으면 끝 코드 1
    python3 -I tools/validate_cards.py -q       # 경고는 개수만

오류: 없는 id를 가리킴, rel 목록 밖·종류 짝 틀림, 연도 모순, 형식 틀림 → 빌드가 멈춘다.
경고: 비어 있는 칸(자리·근거·가릴 말) → 채워 나갈 목록.
"""
import os
import re
import sys

sys.dont_write_bytecode = True

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cards_lib import validate_review_state  # noqa: E402
from cards_lib import (ALIVE_RELS, BEFORE_DEATH_RELS, CARDS, EXTRA_FILES, IMAGE_KINDS, NO_ALTER_LICENSES, IMAGE_USES, LICENSES, MORE_KINDS, PREFIX, REGIONS, RELS, ROOT,  # noqa
                       WHC_CATEGORIES, WHC_CRITERIA, load, load_cards, load_heritage)

KID_MAX = 220  # kid_text 글자 수 한도(2026-12-12, 9살 기준 3~4문장)
KID_SENT_MAX = 4
SENT_END = re.compile(r"[.!?](?=[\s\"'”’」』)]|$)")
STORY_MAX = 600  # 이어진 이야기 글자 수 한도(판 안에서 밀어 보지만 아이가 읽을 만큼)
ID_RE = re.compile(r"^[a-z]-[a-z0-9]+(-[a-z0-9]+)*$")
COMMON = ["id", "type", "name_ko", "when", "where", "kid_text", "hidden", "images", "links", "tags", "sources",
          "more", "reviewed", "review_note"]
EXTRA = {
    "event": [],
    "person": ["hanja", "role", "members"],
    "nation": ["qids", "iso", "capital_ko", "period", "influence_note", "lineage"],
    "place": ["kind", "fact", "note", "place_text", "iso", "model", "aliases"],
}


def is_year(v):
    return v is None or (isinstance(v, int) and not isinstance(v, bool) and v != 0)


def validate(cards):
    E, W = [], []
    tagdef = load(os.path.join(CARDS, "tags.json"), {"prefixes": {}, "values": {}})
    eras = {e["id"] for e in load(os.path.join(ROOT, "content", "korea", "eras.json"))["eras"]}
    by = {}
    for c in cards:
        cid = c.get("id", "?")
        if cid in by:
            E.append(f"{cid}: id가 두 번 있어요")
        by[cid] = c
    alias = {}
    for c in cards:
        for a in c.get("aliases") or []:
            if a in by or a in alias:
                E.append(f"{c['id']}: aliases {a}가 다른 카드 id와 겹쳐요")
            alias[a] = c["id"]

    def resolve(i):
        return by.get(alias.get(i, i))

    for c in cards:
        cid, t = c.get("id", "?"), c.get("type")
        if t not in PREFIX:
            E.append(f"{cid}: type '{t}'는 event·person·nation·place 중 하나여야 해요")
            continue
        if not ID_RE.match(cid) or not cid.startswith(PREFIX[t]):
            E.append(f"{cid}: id 형식(접두사 {PREFIX[t]} + 영문 소문자·숫자·하이픈)이 아니에요")
        for f in COMMON + EXTRA[t]:
            if f not in c:
                E.append(f"{cid}: '{f}' 칸이 없어요")
        if not c.get("name_ko"):
            E.append(f"{cid}: name_ko가 비었어요")
        if not c.get("kid_text"):
            E.append(f"{cid}: kid_text가 비었어요")
        else:
            kt = c["kid_text"]
            if len(kt) > KID_MAX:
                E.append(f"{cid}: kid_text가 {len(kt)}자예요({KID_MAX}자까지, 더 할 이야기는 story로)")
            ns = len(SENT_END.findall(kt.strip()))
            if ns > KID_SENT_MAX:
                W.append(f"{cid}: kid_text가 {ns}문장이에요({KID_SENT_MAX}문장 권장)")
        # 이어진 이야기(선택, 2026-12-12): 본문 아래 접힌 판에 보이는 글. 문단은 줄바꿈으로 나눈다
        if "story" in c:
            sv = c["story"]
            if not isinstance(sv, str) or not sv.strip():
                E.append(f"{cid}: story는 비어 있지 않은 글이어야 해요(없으면 칸을 빼요)")
            elif len(sv) > STORY_MAX:
                E.append(f"{cid}: story가 {len(sv)}자예요({STORY_MAX}자까지)")
            elif sv.strip() == (c.get("kid_text") or "").strip():
                E.append(f"{cid}: story가 kid_text와 같아요")
        if not isinstance(c.get("reviewed"), bool):
            E.append(f"{cid}: reviewed는 true/false")

        # 때
        w = c.get("when")
        if w is not None:
            fr, to = w.get("from"), w.get("to")
            if not is_year(fr) or not is_year(to):
                E.append(f"{cid}: when.from/to는 0이 아닌 정수 또는 null")
            elif fr is not None and to is not None and fr > to:
                E.append(f"{cid}: when.from {fr} > to {to}")
        elif t in ("event",):
            E.append(f"{cid}: 사건에는 when이 있어야 해요")
        # 곳
        wh = c.get("where")
        if wh is None:
            W.append(f"{cid} {c.get('name_ko')}: where(자리)가 비었어요")
        else:
            lat, lng = wh.get("lat"), wh.get("lng")
            if not (isinstance(lat, (int, float)) and -90 <= lat <= 90 and isinstance(lng, (int, float))
                    and -180 <= lng <= 180):
                E.append(f"{cid}: where.lat/lng 범위 밖")
            if wh.get("region") not in REGIONS:
                E.append(f"{cid}: region '{wh.get('region')}'는 목록 밖")
        # 가릴 말
        hid = c.get("hidden") or []
        spans = []
        for h in hid:
            i = (c.get("kid_text") or "").find(h.get("text") or "\0")
            if not h.get("text") or i < 0:
                E.append(f"{cid}: 가릴 말 '{h.get('text')}'가 kid_text에 없어요")
                continue
            if any(a < i + len(h["text"]) and i < b for a, b in spans):
                E.append(f"{cid}: 가릴 말 '{h['text']}'가 다른 가릴 말과 겹쳐요")
            spans.append((i, i + len(h["text"])))
            if h.get("to") is not None and not resolve(h["to"]):
                E.append(f"{cid}: 가릴 말 '{h['text']}'의 to {h['to']}가 없는 카드예요")
        if len(hid) > 3:
            W.append(f"{cid}: 가릴 말이 {len(hid)}개(2~3개 권장)")
        if not hid:
            W.append(f"{cid} {c.get('name_ko')}: 가릴 말이 없어요")
        # 이미지
        imgs = c.get("images") or []
        gal = [i for i in imgs if "gallery" in (i.get("use") or [])]
        if gal and sum(1 for i in gal if i.get("main")) != 1:
            E.append(f"{cid}: 갤러리 이미지 중 대표(main)는 정확히 1장이어야 해요")
        for im in imgs:
            src = im.get("src") or ""
            if not src or src.startswith("http") or not os.path.isfile(os.path.join(ROOT, src)):
                E.append(f"{cid}: 이미지 {src}가 저장소에 없어요")
            if im.get("kind") not in IMAGE_KINDS:
                E.append(f"{cid}: 이미지 kind '{im.get('kind')}'는 목록 밖")
            if im.get("license") not in LICENSES:
                E.append(f"{cid}: 이미지 {src} 이용 조건 '{im.get('license')}'가 목록 밖이거나 비었어요")
            if im.get("license") in NO_ALTER_LICENSES:
                if im.get("no_alter") is not True:
                    E.append(f"{cid}: 이미지 {src}는 '{im['license']}'(변경 금지)라 no_alter: true가 있어야 해요")
                if set(im.get("use") or []) & {"coloring", "sticker"}:
                    E.append(f"{cid}: 이미지 {src}는 변경 금지라 색칠공부·스티커로 쓸 수 없어요")
            if not set(im.get("use") or []) or not set(im.get("use")) <= IMAGE_USES:
                E.append(f"{cid}: 이미지 {src} use는 gallery·coloring·sticker 중에서")
            if im.get("license") != "own" and not (im.get("source") or {}).get("url"):
                E.append(f"{cid}: 이미지 {src}에 가져온 곳(source.url)이 없어요")
        # 태그
        for tg in c.get("tags") or []:
            p, _, v = tg.partition(":")
            if p == "era":
                if v not in eras:
                    E.append(f"{cid}: 태그 {tg} — content/korea/eras.json에 없는 시대")
            elif p not in tagdef["prefixes"] or (p in tagdef["values"] and v not in tagdef["values"][p]):
                E.append(f"{cid}: 태그 {tg}가 tags.json 목록 밖")
        # 근거·더 보기
        if not c.get("sources"):
            W.append(f"{cid} {c.get('name_ko')}: 근거(sources)가 비었어요")
        for s in c.get("sources") or []:
            if not isinstance(s, dict) or not s.get("title"):
                E.append(f"{cid}: 근거는 {{title, url}} 모양이어야 해요")
        for m in c.get("more") or []:
            if not m.get("url"):
                E.append(f"{cid}: 더 보기 '{m.get('title')}'에 주소가 없어요")
            if m.get("kind") and m["kind"] not in MORE_KINDS:
                E.append(f"{cid}: 더 보기 kind '{m['kind']}'는 목록 밖")
        # 3D 모형과 그 출처(2026-12-13): 모형이 있으면 model_info(출처·이용 조건)가 반드시 있어야 한다
        if t == "place":
            md, mi = c.get("model"), c.get("model_info")
            if md is not None:
                if not re.match(r"^app/models/[\w-]+\.glb$", md) or not os.path.isfile(os.path.join(ROOT, md)):
                    E.append(f"{cid}: 3D 모형 {md}가 저장소에 없거나 경로 모양(app/models/이름.glb)이 아니에요")
                if not isinstance(mi, dict):
                    E.append(f"{cid}: 3D 모형이 있으면 model_info(credit·license·source·changed)가 있어야 해요")
                else:
                    if not isinstance(mi.get("credit"), str) or not mi["credit"].strip():
                        E.append(f"{cid}: model_info.credit(화면에 밝힐 만든 사람·출처)가 비었어요")
                    lic = mi.get("license")
                    if lic not in LICENSES:
                        E.append(f"{cid}: model_info.license '{lic}'는 목록 밖(비상업·확인 못 한 모형은 넣지 않아요)")
                    elif lic in NO_ALTER_LICENSES:
                        E.append(f"{cid}: model_info.license '{lic}'는 변경 금지라 줄이거나 다듬은 모형에 쓸 수 없어요")
                    elif lic == "공공누리 제2유형":
                        E.append(f"{cid}: model_info.license '{lic}'는 상업적 이용 금지라 모형에 쓸 수 없어요")
                    src = mi.get("source")
                    if lic != "own" and not (isinstance(src, dict) and src.get("title") and src.get("url")):
                        E.append(f"{cid}: 남이 만든 모형은 model_info.source에 {{title, url}}(받은 페이지)가 있어야 해요")
                    if lic != "own" and not mi.get("changed"):
                        E.append(f"{cid}: 남이 만든 모형은 model_info.changed(앱에 맞춰 무엇을 바꿨는지)를 적어요")
                    hm = mi.get("height_m")  # 실제 높이(m): 3D 크게 보기의 1m 아이 피규어 크기를 맞춘다(2026-12-14)
                    if isinstance(hm, bool) or not isinstance(hm, (int, float)) or not 0.5 <= hm <= 1000:
                        E.append(f"{cid}: model_info.height_m(모형의 실제 높이, m)이 있어야 해요")
                    for k in mi:
                        if k not in ("credit", "license", "source", "changed", "height_m"):
                            E.append(f"{cid}: model_info에 모르는 칸 '{k}'")
            elif mi is not None:
                E.append(f"{cid}: 모형이 없는데 model_info가 있어요")
        # 나라 계보
        for n in c.get("lineage") or []:
            if not resolve(n) or resolve(n)["type"] != "nation":
                E.append(f"{cid}: lineage의 {n}가 나라 카드가 아니에요")
        # 링크
        seen = set()
        for ln in c.get("links") or []:
            to, rel = ln.get("to"), ln.get("rel")
            key = (to, rel)
            if key in seen:
                E.append(f"{cid}: 링크 {rel} → {to}가 두 번 있어요")
            seen.add(key)
            tgt = resolve(to)
            if not tgt:
                E.append(f"{cid}: 링크 → {to}가 없는 카드예요")
                continue
            if rel not in RELS:
                E.append(f"{cid}: rel '{rel}'는 목록 밖")
                continue
            src_t, dst_t = RELS[rel][0], RELS[rel][1]
            if t not in src_t or tgt["type"] not in dst_t:
                E.append(f"{cid}: {rel}는 {'/'.join(sorted(src_t))} → {'/'.join(sorted(dst_t))}만 이어요 "
                         f"(지금 {t} → {tgt['type']} {to})")
                continue
            # 연도 모순 (링크에 note·check가 있으면 사람이 이유를 적은 것이라 경고로만)
            cw, tw = c.get("when") or {}, tgt.get("when") or {}
            if ln.get("check"):
                W.append(f"{cid} → {to}: 확인할 링크 — {ln['check']}")
            # 산 때와 맞지 않는 연결은 note로 넘기지 않는다: 사실에 맞는 rel(paved·began 등)로 바꾼다.
            # 사용자 확인을 기다리는 check만 경고로 둔다.
            sink = W if ln.get("check") else E
            if rel == "related" and not ln.get("note"):
                E.append(f"{cid}: related 링크({to})에는 어떻게 이어지는지 note가 있어야 해요")
            if rel in ALIVE_RELS and t == "person" and tgt["type"] == "event" and tw.get("from") is not None:
                y = tw["from"]
                if cw.get("from") is not None and y < cw["from"]:
                    sink.append(f"{cid}: 태어나기 전({cw['from']}) 사건 {to}({y})에 {rel}")
                if cw.get("to") is not None and y > cw["to"]:
                    sink.append(f"{cid}: 죽은 뒤({cw['to']}) 사건 {to}({y})에 {rel}")
            if rel in BEFORE_DEATH_RELS and t == "person" and tgt["type"] == "event" and tw.get("from") is not None:
                y = tw["from"]
                if cw.get("from") is not None and y < cw["from"]:
                    sink.append(f"{cid}: 태어나기 전({cw['from']}) 사건 {to}({y})에 {rel}")
                if cw.get("to") is None or y <= cw["to"]:
                    sink.append(f"{cid}: {rel}는 사건 {to}({y}) 전에 세상을 떠난 인물만 써요. 살아 있었으면 led·took_part")
            if rel in ("founded", "ruled") and tw.get("from") is not None:
                b, d = cw.get("from"), cw.get("to")
                nf, nt = tw["from"], tw.get("to") or 9999
                if (b is not None and b > nt) or (d is not None and d < nf):
                    sink.append(f"{cid}: 산 때({b}~{d})와 나라 {to}({nf}~{nt})가 겹치지 않아요")
        if len(c.get("links") or []) > 10:
            W.append(f"{cid}: 링크가 {len(c['links'])}개(6개 안팎 권장)")
    he, hw = validate_heritage(by, load_heritage())
    return E + he, W + hw


WHY_MAX = 120  # 세계유산이 된 까닭(1~2문장)
NATURAL = {"vii", "viii", "ix", "x"}


def validate_heritage(by, her):
    """content/cards/heritage.json 검사 (CONTRACT.md '세계유산' 절)."""
    E, W = [], []
    crit = her.get("criteria") or {}
    if crit and (set(crit) != set(WHC_CRITERIA) or not all(isinstance(v, str) and v.strip() for v in crit.values())):
        E.append("heritage.json: criteria는 i~x 열 개 모두에 이름표(글자)가 있어야 해요")
    new_ids = {c["id"] for n in EXTRA_FILES.get("place", [])
               for c in load(os.path.join(CARDS, n + ".json"), []) or []}
    seen = set()
    for s in her.get("sites") or []:
        cid = s.get("card")
        tag = f"heritage.json {cid}"
        c = by.get(cid)
        if not c or c.get("type") != "place":
            E.append(f"{tag}: 장소 카드가 아니거나 없는 카드예요")
            continue
        if cid in seen:
            E.append(f"{tag}: 두 번 있어요")
        seen.add(cid)
        if not (isinstance(s.get("whc"), int) and s["whc"] > 0):
            E.append(f"{tag}: whc(유네스코 번호)는 양의 정수")
        if not (isinstance(s.get("year"), int) and 1978 <= s["year"] <= 2100):
            E.append(f"{tag}: year(등재 해)는 1978년부터")
        if not isinstance(s.get("name_ko"), str) or not s["name_ko"].strip():
            E.append(f"{tag}: name_ko(등재 이름)가 비었어요")
        cr = s.get("criteria")
        cat = s.get("category")
        if cat not in WHC_CATEGORIES:
            E.append(f"{tag}: category는 cultural·natural·mixed")
        if not isinstance(cr, list) or not cr or any(x not in WHC_CRITERIA for x in cr) or len(set(cr)) != len(cr):
            E.append(f"{tag}: criteria는 i~x 가운데 하나 이상")
        elif cat in WHC_CATEGORIES:
            nat = [x for x in cr if x in NATURAL]
            if (cat == "cultural" and nat) or (cat == "natural" and len(nat) != len(cr)) or \
                    (cat == "mixed" and (not nat or len(nat) == len(cr))):
                E.append(f"{tag}: category {cat}와 criteria {cr}가 맞지 않아요(i~vi 문화, vii~x 자연)")
            if cr != sorted(cr, key=WHC_CRITERIA.index):
                W.append(f"{tag}: criteria를 i~x 순서로")
        if s.get("parts") is not None and not (isinstance(s["parts"], int) and s["parts"] >= 2):
            E.append(f"{tag}: parts(모두 몇 곳)는 2 이상의 정수 또는 빼기")
        if "danger" in s and not isinstance(s["danger"], bool):
            E.append(f"{tag}: danger는 true/false")
        hidden = [h.get("text") for h in c.get("hidden") or [] if h.get("text")]
        why = s.get("why")
        if why is not None:
            if not isinstance(why, str) or not why.strip():
                E.append(f"{tag}: why는 비어 있지 않은 글(없으면 칸을 빼요)")
            elif len(why) > WHY_MAX:
                E.append(f"{tag}: why가 {len(why)}자예요({WHY_MAX}자까지)")
            else:
                for h in hidden:
                    if h in why:
                        E.append(f"{tag}: why에 가릴 말 '{h}'가 나와 답이 미리 보여요")
        elif cid in new_ids:
            W.append(f"{tag}: 새로 넣은 세계유산 카드에 why(세계유산이 된 까닭)가 없어요")
    for cid in sorted(new_ids - seen):
        E.append(f"{cid}: 세계유산으로 넣은 카드인데 heritage.json에 없어요")
    return E, W


def main():
    cards = load_cards()
    E, W = validate(cards)
    E2, W2 = validate_review_state(cards)
    E, W = E + E2, W + W2
    quiet = "-q" in sys.argv
    if not quiet:
        for w in W:
            print("경고:", w)
    for e in E:
        print("오류:", e)
    print(f"오류 {len(E)}개, 경고 {len(W)}개")
    sys.exit(1 if E else 0)


if __name__ == "__main__":
    main()
