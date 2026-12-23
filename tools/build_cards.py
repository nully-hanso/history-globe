#!/usr/bin/env python3
"""카드 원본 → 화면용 합본과 옛 형식 파일.

    python3 -I tools/build_cards.py            # 검사 → data/cards.json + 옛 형식 파일
    python3 -I tools/build_cards.py --check    # 쓰지 않고, 옛 형식 파일이 지금 것과 같은지만 본다

입력: content/cards/{events,people,nations,places,relics,tags}.json, content/cards/review-state.json(숨김), content/cards/_legacy/*.json,
      content/korea/eras.json(시대 태그 이름·색), data/chunks/2020_2024.json·data/korea/korea.geojson(지금 나라 땅)
출력: data/cards.json
      옛 형식(옮기는 동안): content/events.json, content/korea/events.json, content/korea/people.json,
      content/descriptions.json, content/quiz/countries.json, content/landmarks.json
"""
import datetime
import hashlib
import json
import os
import sys

sys.dont_write_bytecode = True

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cards_lib import (CARDS, LEGACY, RELS, ROOT, apply_review_state, load, load_cards, load_heritage,  # noqa: E402
                       norm_source, point_in_geom, save, validate_review_state)
import validate_cards  # noqa: E402

C = os.path.join(ROOT, "content")


# ── 계산 필드 ────────────────────────────────────────────────────────
def modern_shapes():
    feats = []
    man = load(os.path.join(ROOT, "data", "manifest.json"))
    last = man["chunks"][-1]
    for f in load(os.path.join(ROOT, "data", last["file"]))["features"]:
        p = f["properties"]
        if p.get("type") == "POLITY" and p.get("to", 0) >= man["maxYear"] and p.get("qid") and f["geometry"]:
            feats.append((p["qid"], f["geometry"]))
    kg = load(os.path.join(ROOT, "data", "korea", "korea.geojson"), {"features": []})
    for f in kg["features"]:
        p = f["properties"]
        if p.get("to", 0) >= man["maxYear"] and p.get("qid") and f["geometry"]:
            feats.insert(0, (p["qid"], f["geometry"]))
    return feats


def now_in(card, shapes, qid_to_nation):
    if card["type"] == "nation" and (card.get("iso") or (card.get("when") and card["when"].get("to") is None)):
        return None
    w = card.get("where") or {}
    if w.get("lat") is None:
        return None
    # 지구본 국경은 거칠어서 바닷가·섬이 빠진다: 제자리 → 둘레 0.1~0.4° 순서로 찾는다
    tries = [(0, 0)] + [(r * dx, r * dy) for r in (0.1, 0.2, 0.3, 0.4)
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1))]
    for dy, dx in tries:
        for qid, geom in shapes:
            if qid in qid_to_nation and point_in_geom(w["lng"] + dx, w["lat"] + dy, geom):
                return qid_to_nation[qid]
    return None


def build_bundle(cards):
    by = {c["id"]: c for c in cards}
    alias = {a: c["id"] for c in cards for a in c.get("aliases") or []}
    back = {c["id"]: [] for c in cards}
    for c in cards:
        for ln in c.get("links") or []:
            to = alias.get(ln["to"], ln["to"])
            back[to].append({"from": c["id"], "rel": ln["rel"]})
    qid_to_nation = {}
    for c in cards:  # 오늘의 나라: iso가 있거나, 지금도 있는 나라(북한 등)
        if c["type"] == "nation" and (c.get("iso") or (c.get("when") and c["when"].get("to") is None)):
            for q in c.get("qids") or []:
                qid_to_nation.setdefault(q, c["id"])
    shapes = modern_shapes()
    eras = {e["id"]: e for e in load(os.path.join(C, "korea", "eras.json"))["eras"]}
    tags_meta = {}
    for c in cards:
        for t in c.get("tags") or []:
            if t.startswith("era:") and t[4:] in eras:
                e = eras[t[4:]]
                tags_meta[t] = {"name": e["name"], "from": e["from"], "to": e["to"], "color": e["color"]}
    her = heritage_of(load_heritage())
    out = []
    for c in cards:
        o = dict(c)
        o["back"] = back[c["id"]]
        o["now_in"] = now_in(c, shapes, qid_to_nation)
        if c["id"] in her:
            o["heritage"] = her[c["id"]]
        out.append(o)
    return {
        "built": datetime.date.today().isoformat(),
        "rels": {k: {"ko": v[2], "back_ko": v[3]} for k, v in RELS.items()},
        "tags": dict(sorted(tags_meta.items())),
        "alias": alias,
        "cards": out,
    }, by


def heritage_of(h):
    """heritage.json → 카드 id마다 화면이 쓰는 세계유산 표시(기준 이름표를 풀어 넣는다)."""
    labels = h.get("criteria") or {}
    out = {}
    for s in h.get("sites") or []:
        d = {"whc": s["whc"], "name_ko": s["name_ko"], "year": s["year"], "category": s["category"],
             "criteria": [{"id": x, "ko": labels.get(x, "")} for x in s["criteria"]]}
        for k in ("parts", "danger", "why"):
            if s.get(k) not in (None, False, ""):
                d[k] = s[k]
        out[s["card"]] = d
    return out


# ── 옛 형식 파일 ─────────────────────────────────────────────────────
def keep_form(derived_sources, snap):
    """근거가 옮길 때와 같으면 옛 모양(글자 한 줄 등)을 그대로 돌려준다."""
    orig = snap.get("__orig_sources")
    if orig is not None and [norm_source(s) for s in orig] == derived_sources:
        return orig
    return derived_sources


# 카드 지역 → 퀴즈 대륙 (app/quizcards.js CONTINENT 와 같게)
QUIZ_CONTINENT = {"korea": "아시아", "east-asia": "아시아", "south-asia": "아시아", "middle-east": "아시아",
                  "europe": "유럽", "africa": "아프리카", "americas": "아메리카", "oceania": "오세아니아"}


def assemble(leg, key, derived_by_key):
    out = []
    for k in leg["order"]:
        if k not in derived_by_key:
            continue  # 카드에서 지운 항목
        snap = leg["extra"].get(k, {})
        d = derived_by_key[k]
        if "sources" in d:
            d["sources"] = keep_form(d["sources"], snap)
        if "evidence" in d:
            d["evidence"] = keep_form(d["evidence"], snap)
        merged = {}
        keys = leg["keys"].get(k, [])
        for f in keys:
            merged[f] = d[f] if f in d else snap.get(f)
        for f, v in d.items():
            if f not in merged and v not in (None, [], ""):
                merged[f] = v
        out.append(merged)
    for k, d in derived_by_key.items():  # 새로 생긴 카드는 뒤에
        if k not in leg["order"]:
            out.append({f: v for f, v in d.items() if v is not None})
    return out


def tag_vals(c, prefix):
    return [t[len(prefix):] for t in c.get("tags") or [] if t.startswith(prefix)]


def legacy_files(cards, by):
    out = {}
    alias_of, alias = {}, {}
    for c in cards:
        for a in c.get("aliases") or []:
            alias_of[c["id"]] = a
            alias[a] = c["id"]

    def ev(c):
        w = c.get("where") or {}
        return {"id": c["id"], "name_ko": c["name_ko"], "year": c["when"]["from"], "lat": w.get("lat"),
                "lng": w.get("lng"), "kid_text": c["kid_text"], "sources": c["sources"], "reviewed": c["reviewed"],
                "review_note": c.get("review_note"), "more": c.get("more")}

    # 사건
    lw = load(os.path.join(LEGACY, "events.json"))
    world, korea = {}, {}
    for c in cards:
        if c["type"] == "event":
            (korea if "korea" in tag_vals(c, "page:") else world)[c["id"]] = ev(c)
        elif c["type"] == "place" and c.get("aliases"):
            for a in c["aliases"]:
                if a in lw["order"]:
                    world[a] = {"id": a, "kid_text": c["kid_text"]}
    out["content/events.json"] = (assemble(lw, "id", world), 2)
    out["content/korea/events.json"] = (assemble(load(os.path.join(LEGACY, "korea-events.json")), "id", korea), 1)

    # 인물 (한국사 화면)
    pp = {}
    for c in cards:
        if c["type"] != "person" or "korea" not in tag_vals(c, "page:"):
            continue
        ill = next((i for i in c.get("images") or [] if i.get("kind") == "illustration"), None)
        cw = c.get("when") or {}
        era = tag_vals(c, "era:")
        pp[c["id"]] = {
            "id": c["id"], "name_ko": c["name_ko"], "hanja": c.get("hanja"), "life": cw.get("text") or None,
            "era": era[0] if era else None, "role": c.get("role"), "songs": tag_vals(c, "song:"),
            "kid_text": c["kid_text"],
            "events": [alias_of.get(ln["to"], ln["to"]) for ln in c.get("links") or []
                       if by.get(alias.get(ln["to"], ln["to"]), {}).get("type") in ("event", "place")],
            "sources": c["sources"], "more": c.get("more"), "review_note": c.get("review_note"),
            "reviewed": c["reviewed"], "pic": ill["src"] if ill else None, "face": ill.get("face") if ill else None,
            "born": cw.get("from"), "died": cw.get("to"), "members": c.get("members"),
        }
    out["content/korea/people.json"] = (assemble(load(os.path.join(LEGACY, "korea-people.json")), "id", pp), 1)

    # 나라 설명 (위키데이터 번호가 키)
    ld = load(os.path.join(LEGACY, "descriptions.json"))
    dd = {}
    for c in cards:
        if c["type"] != "nation" or not c.get("period") or not c.get("qids"):
            continue
        q = c["qids"][0]
        wiki = next((m["url"] for m in c.get("more") or [] if m.get("kind") == "wiki"), None)
        dd[q] = {"qid": q, "name_ko": c["name_ko"], "period": c["period"], "kid_text": c["kid_text"],
                 "wiki_ko": wiki, "influence_note": c.get("influence_note"), "reviewed": c["reviewed"],
                 "more": [m for m in c.get("more") or [] if m.get("kind") != "wiki"],
                 "review_note": c.get("review_note"), "evidence": c["sources"]}
    out["content/descriptions.json"] = (assemble(ld, "qid", dd), 2)

    # 퀴즈 나라
    lq = load(os.path.join(LEGACY, "quiz-countries.json"))
    qq = {}
    for c in cards:
        if c["type"] != "nation" or not c.get("iso"):
            continue
        if "quiz:hold" in (c.get("tags") or []):  # 퀴즈에 아직 넣지 않은 나라(app/quizcards.js와 같게)
            continue
        cwh = c.get("where") or {}
        d = {"iso": c["iso"], "name_ko": c["name_ko"], "capital_ko": c.get("capital_ko"),
             "kid_text": c["kid_text"], "center": [cwh.get("lat"), cwh.get("lng")]}
        if c.get("period"):  # 역사 나라와 합친 카드: 퀴즈 글·자리는 옛 파일 것을 쓴다
            d.pop("kid_text")
            d.pop("center")
        if c["iso"] not in lq["order"]:  # 새로 생긴 나라: 대륙을 app/quizcards.js 와 같은 규칙으로
            d = {"iso": d["iso"], "name_ko": d["name_ko"], "capital_ko": d["capital_ko"],
                 "region": QUIZ_CONTINENT.get(cwh.get("region")), **{k: v for k, v in d.items()
                                                                     if k in ("kid_text", "center")}}
        qq[c["iso"]] = d
    countries = assemble(lq, "iso", qq)
    top = {}
    for k in lq["top_keys"]:
        top[k] = countries if k == "countries" else lq["top"][k]
    out["content/quiz/countries.json"] = (top, 1)

    # 랜드마크
    ll = {}
    for c in cards:
        if c["type"] != "place":
            continue
        w, wh = c.get("where") or {}, c.get("when") or {}
        lid = c["id"][2:]
        ll[lid] = {"id": lid, "name": c["name_ko"], "place": c.get("place_text"), "iso": c.get("iso"),
                   "region": w.get("region"), "lat": w.get("lat"), "lon": w.get("lng"), "kind": c.get("kind"),
                   "year": wh.get("from"), "yearText": wh.get("text"), "yearBasis": wh.get("basis"),
                   "fact": c.get("fact"), "note": c.get("note"), "line": c["kid_text"], "sources": c["sources"],
                   "reviewed": c["reviewed"], "check": c.get("review_note"),
                   "event": (c.get("aliases") or [None])[0]}
    lleg = load(os.path.join(LEGACY, "landmarks.json"))
    for lid, d in ll.items():
        drop = set(lleg["extra"].get(lid, {}).get("__event_only_urls", []))
        d["sources"] = [x for x in d["sources"] if x.get("url") not in drop]
    out["content/landmarks.json"] = (assemble(lleg, "id", ll), 2)
    return out


def dump(data, indent):
    return json.dumps(data, ensure_ascii=False, indent=indent) + "\n"


def main():
    check = "--check" in sys.argv
    cards = load_cards()
    errors, warnings = validate_cards.validate(cards)
    for w in warnings[:20]:
        print("경고:", w)
    if len(warnings) > 20:
        print(f"경고 {len(warnings) - 20}개 더 (python3 -I tools/validate_cards.py 로 모두 보기)")
    if errors:
        for e in errors:
            print("오류:", e)
        sys.exit(f"오류 {len(errors)}개 — 빌드하지 않았어요.")
    rs_err, _ = validate_review_state(cards)
    if rs_err:
        for e in rs_err:
            print("오류:", e)
        sys.exit("확인 상태 파일(content/cards/review-state.json) 오류 — 빌드하지 않았어요.")
    # 화면용 reviewed = 숨김(review-state.json hide)이 아님. 카드 원본의 reviewed는 쓰지 않는다(2026-12-12).
    cards = apply_review_state(cards)
    bundle, by = build_bundle(cards)
    legacy = legacy_files(cards, by)
    changed = []
    stamp_path = os.path.join(LEGACY, "written.json")
    stamps = load(stamp_path, {}) or {}
    touched = []
    for rel, (data, indent) in legacy.items():
        path = os.path.join(ROOT, rel)
        with open(path, encoding="utf-8") as f:
            old = f.read()
        if rel in stamps and hashlib.sha1(old.encode()).hexdigest() != stamps[rel]:
            touched.append(rel)
        if json.loads(old) != data:
            changed.append(rel)
    if touched and not check and "--force" not in sys.argv:
        sys.exit("이 옛 형식 파일을 누군가 손으로 고쳤어요(지난 빌드 뒤): " + ", ".join(touched) +
                 "\n고친 내용을 content/cards/에 옮긴 뒤 다시 빌드하세요. 그냥 덮으려면 --force")
    if not check:
        for rel, (data, indent) in legacy.items():
            path = os.path.join(ROOT, rel)
            if rel in changed:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(dump(data, indent))
            with open(path, encoding="utf-8") as f:
                stamps[rel] = hashlib.sha1(f.read().encode()).hexdigest()
        save(stamp_path, stamps)
    if check:
        print("옛 형식 파일과 내용이 다른 것:", changed or "없음")
        sys.exit(1 if changed else 0)
    out_path = os.path.join(ROOT, "data", "cards.json")
    # 내용이 그대로면 'built' 날짜도 그대로 둔다(날이 바뀌었다고 CI '빌드 결과가 같은지'가 깨지지 않게).
    try:
        with open(out_path, encoding="utf-8") as f:
            prev = json.load(f)
        if {k: v for k, v in prev.items() if k != "built"} == {k: v for k, v in bundle.items() if k != "built"}:
            bundle["built"] = prev.get("built", bundle["built"])
    except (OSError, ValueError):
        pass
    save(out_path, bundle, indent=None)
    n = {t: sum(1 for c in cards if c["type"] == t) for t in ("event", "person", "nation", "place", "relic")}
    print(f"data/cards.json: 사건 {n['event']}, 인물 {n['person']}, 나라 {n['nation']}, 장소 {n['place']}, 유물 {n['relic']}, "
          f"링크 {sum(len(c.get('links') or []) for c in cards)}")
    print("내용이 바뀐 옛 형식 파일:", changed or "없음")


if __name__ == "__main__":
    main()
