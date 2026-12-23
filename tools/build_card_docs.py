#!/usr/bin/env python3
"""카드 목록 문서와 카드 내용 문서를 만든다(한소쌤이 읽고 확인할 때 쓰는 문서).

    python3 -I tools/build_card_docs.py

출력:
  content/review/cards-list.md                 모든 카드 한 줄씩(상태·종류·이름·때·id). 미확인이 먼저.
  content/review/cards-content-{people,events,nations,places,relics}.md   카드 글 전체(상태 표시와 함께)
상태: 확인함 = content/cards/review-state.json checked, 숨김 = hide 또는 hide: 꼬리표, 나머지 = 미확인.
Supabase에서 방금 체크한 것은 tools/pull_checks.py로 가져온 뒤에 문서에 나온다.
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cards_lib import ROOT, hide_reason, load_cards, load_review_state  # noqa: E402

OUT = os.path.join(ROOT, "content", "review")
TYPES = [("person", "people", "인물"), ("event", "events", "사건"), ("nation", "nations", "나라"), ("place", "places", "장소"), ("relic", "relics", "유물")]
ORDER = {"미확인": 0, "숨김": 1, "확인함": 2}


def status(c, st):
    if hide_reason(c, st["hide"]):
        return "숨김"
    return "확인함" if c["id"] in st["checked"] else "미확인"


def cell(s):
    return str(s or "").replace("|", "\\|").replace("\n", " ")


def src(s):
    if isinstance(s, str):
        return s
    if isinstance(s, dict):
        return " — ".join(x for x in (s.get("title") or s.get("name"), s.get("url")) if x)
    return ""


def text_of(v):
    if v is None or v == "" or v == []:
        return ""
    if isinstance(v, (str, int, float)):
        return str(v)
    if isinstance(v, list):
        return "\n".join(t for t in (text_of(x) for x in v) if t)
    if isinstance(v, dict):
        return "\n".join(f"{k}: {t}" for k, t in ((k, text_of(x)) for k, x in v.items()) if t)
    return ""


FIELDS = [
    ("hanja", "한자", lambda c, n: c.get("hanja")),
    ("role", "역할", lambda c, n: c.get("role")),
    ("when", "때", lambda c, n: (c.get("when") or {}).get("text")),
    ("period", "기간", lambda c, n: c.get("period")),
    ("where", "곳", lambda c, n: (c.get("where") or {}).get("text")),
    ("place_text", "곳(장소)", lambda c, n: c.get("place_text")),
    ("capital_ko", "수도", lambda c, n: c.get("capital_ko")),
    ("kid_text", "카드 글", lambda c, n: c.get("kid_text")),
    ("story", "이어진 이야기", lambda c, n: text_of(c.get("story"))),
    ("fact", "사실 한 줄", lambda c, n: c.get("fact")),
    ("note", "짧은 한 줄", lambda c, n: c.get("note")),
    ("influence_note", "영향", lambda c, n: c.get("influence_note")),
    ("hidden", "가린 말", lambda c, n: ", ".join(h.get("text", "") for h in c.get("hidden") or [])),
    ("links", "이어진 카드", lambda c, n: "\n".join(
        f"{n.get(l.get('to'), l.get('to'))}" + (f" ({l['note']})" if l.get("note") else "") for l in c.get("links") or [])),
    ("tags", "꼬리표", lambda c, n: ", ".join(c.get("tags") or [])),
    ("sources", "근거", lambda c, n: "\n".join(t for t in (src(s) for s in c.get("sources") or []) if t)),
    ("more", "더 볼거리", lambda c, n: "\n".join(t for t in (src(s) for s in c.get("more") or []) if t)),
    ("review_note", "메모", lambda c, n: c.get("review_note")),
]
SKIP = {"id", "type", "name_ko", "images", "reviewed", "aliases", "qids", "lineage", "members", "iso"}
KNOWN = {f[0] for f in FIELDS}


def main():
    cards = load_cards()
    st = load_review_state()
    names = {c["id"]: c["name_ko"] for c in cards}
    os.makedirs(OUT, exist_ok=True)
    counts = {s: sum(1 for c in cards if status(c, st) == s) for s in ORDER}
    head = (f"> 자동으로 만든 문서예요(`python3 -I tools/build_card_docs.py`). 손으로 고치지 마세요.\n"
            f"> 상태는 `content/cards/review-state.json` 기준이에요. 앱에서 방금 체크한 것은 `tools/pull_checks.py`로 가져온 뒤에 여기 나와요.\n\n"
            f"전체 {len(cards)}장 · **미확인 {counts['미확인']}** · 확인함 {counts['확인함']} · 숨김 {counts['숨김']}\n")
    lines = ["# 카드 목록", "", head]
    for t, fname, ko in TYPES:
        part = sorted((c for c in cards if c["type"] == t), key=lambda c: ORDER[status(c, st)])
        if not part:
            continue
        lines += [f"## {ko} {len(part)}장 ([내용 문서](cards-content-{fname}.md))", "",
                  "| 상태 | 이름 | 때 | id |", "|---|---|---|---|"]
        for c in part:
            s = status(c, st)
            lines.append(f"| {'**미확인**' if s == '미확인' else s} | {cell(c['name_ko'])} | "
                         f"{cell((c.get('when') or {}).get('text') or c.get('period'))} | `{c['id']}` |")
        lines.append("")
    with open(os.path.join(OUT, "cards-list.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    for t, fname, ko in TYPES:
        part = [c for c in cards if c["type"] == t]
        out = [f"# 카드 내용 · {ko} {len(part)}장", "", head.replace(f"전체 {len(cards)}장", f"모든 종류 {len(cards)}장"),
               "[카드 목록으로](cards-list.md)", ""]
        for c in part:
            s = status(c, st)
            mark = "🟧 미확인" if s == "미확인" else ("✅ 확인함" if s == "확인함" else f"⛔ 숨김 ({hide_reason(c, st['hide'])})")
            out += [f"## {c['name_ko']}", "", f"{mark} · `{c['id']}`", ""]
            for key, label, get in FIELDS:
                v = get(c, names)
                if v:
                    out.append(f"- **{label}**: " + str(v).replace("\n", "<br>"))
            for k, v in c.items():
                if k in KNOWN or k in SKIP:
                    continue
                t2 = text_of(v)
                if t2:
                    out.append(f"- **{k}**: " + t2.replace("\n", "<br>"))
            out.append("")
        with open(os.path.join(OUT, f"cards-content-{fname}.md"), "w", encoding="utf-8") as f:
            f.write("\n".join(out))
    print(f"cards-list.md + 내용 문서 4개 · 미확인 {counts['미확인']}, 확인함 {counts['확인함']}, 숨김 {counts['숨김']}")


if __name__ == "__main__":
    main()
