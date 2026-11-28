#!/usr/bin/env python3
"""한국사 페이지 검토 파일(content/review/K*.json)을 content/korea/로 합친다.

- person → content/korea/people.json (people-list.json 순서대로)
- event  → content/korea/events.json
- era    → content/korea/eras.json 의 kid_text / sources
- 근거 주소 검사: 한국민족문화대백과(encykorea) 주소는 실제로 열어 제목에 이름(또는 members 중 하나·사건 이름 낱말)이
  들어 있는지 본다. 결과는 content/korea/.source-check.json 에 쌓아 두고 다시 묻지 않는다.
  근거가 하나도 통과하지 못하거나 review_note에 '확인 필요'가 있으면 reviewed:false(공개 보류).
사용: python3 tools/merge_korea.py [--no-net]
"""
import glob
import json
import os
import re
import sys
import time
import html as htmllib
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = os.path.join(ROOT, "content", "korea")
CACHE = os.path.join(ROOT, "raw", "work", "korea-source-check.json")  # 공개 저장소 밖(raw/는 gitignore)
UA = "history-globe-review/0.1"
NO_NET = "--no-net" in sys.argv

PERSON_FIELDS = ["id", "name_ko", "hanja", "born", "died", "life", "era", "role", "songs", "members",
                 "kid_text", "events", "sources", "more", "review_note"]
EVENT_FIELDS = ["id", "name_ko", "year", "lat", "lng", "kid_text", "sources", "more", "review_note"]


def load(p, default=None):
    try:
        return json.load(open(p, encoding="utf-8"))
    except FileNotFoundError:
        return default


cache = {k: v for k, v in load(CACHE, {}).items() if isinstance(v, dict)}


def page_title(url):
    if url in cache:
        return cache[url]
    if NO_NET:
        return None
    try:
        # 파이썬 기본 인증서 묶음이 없는 환경이 있어 curl로 읽는다
        out = subprocess.run(["curl", "-s", "-L", "--max-time", "20", "-A", UA, url], capture_output=True, check=True)
        html = htmllib.unescape(out.stdout[:300000].decode("utf-8", "replace"))
        if not html:
            raise RuntimeError("empty")
        m = re.search(r"<title[^>]*>(.*?)</title>", html, re.S)
        og = re.search(r'property="og:title"\s+content="([^"]*)"', html)
        h = re.findall(r"<h[12][^>]*>(.*?)</h[12]>", html, re.S)[:3]
        t = " | ".join(x for x in [m and m.group(1), og and og.group(1)] + [re.sub("<[^>]+>", "", x) for x in h] if x)
        t = re.sub(r"\s+", " ", t).strip()[:300]
        body = re.sub(r"<script.*?</script>|<style.*?</style>", " ", html, flags=re.S)
        body = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", body))[:80000]
        t = {"title": t, "body": body}
    except Exception as e:  # noqa
        t = f"!ERR {type(e).__name__}"
    cache[url] = t
    time.sleep(0.6)
    return t


def keys_for(item):
    """제목에서 찾을 낱말: 이름(공백·'대왕' 등 떼고), 한자, members"""
    names = [item.get("name_ko") or ""] + list(item.get("members") or [])
    out = set()
    for n in names:
        n = re.sub(r"\(.*?\)", "", n).strip()
        for w in re.split(r"[\s·과와]+", n):
            w = re.sub(r"(대왕|여왕|선생|황후|대첩|의거|운동|사건|의)$", "", w)
            if len(w) >= 2:
                out.add(w)
    if item.get("hanja"):
        out.add(item["hanja"])
    return out


def check_sources(item):
    """(통과한 근거 수, 검사한 근거 수, 메모)"""
    ok = tried = 0
    notes = []
    for s in item.get("sources") or []:
        url = s.get("url") if isinstance(s, dict) else None
        if not url or "encykorea.aks.ac.kr/Article/" not in url:
            continue
        tried += 1
        t = page_title(url)
        if t is None:
            continue
        if isinstance(t, str):
            notes.append(f"열리지 않음: {url}")
            continue
        keys = keys_for(item)
        if any(k in t["title"] for k in keys) or any(t["body"].count(k) >= 2 for k in keys):
            ok += 1
        else:
            notes.append(f"내용에 이름이 없음: {url} → {t['title'][:40]}")
    return ok, tried, notes


def main():
    plist = load(os.path.join(K, "people-list.json"))
    order = {p["id"]: i for i, p in enumerate(plist["people"])}
    eras_doc = load(os.path.join(K, "eras.json"))
    people, events, report = {}, {}, []
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "review", "K*.json"))):
        doc = load(path)
        for it in doc.get("items", []):
            kind = it.get("kind")
            if kind == "era":
                for e in eras_doc["eras"]:
                    if e["id"] == it.get("id") and it.get("kid_text"):
                        e["kid_text"] = it["kid_text"]
                        e["sources"] = it.get("sources") or []
                continue
            if kind not in ("person", "event"):
                continue
            ok, tried, notes = check_sources(it)
            fields = PERSON_FIELDS if kind == "person" else EVENT_FIELDS
            rec = {k: it.get(k) for k in fields if it.get(k) is not None}
            need = "확인 필요" in (it.get("review_note") or "")
            passed = ok > 0 or (tried == 0 and bool(it.get("sources")))
            rec["reviewed"] = bool(passed and not need)
            if not rec["reviewed"]:
                report.append(f"보류 {it.get('id')} {it.get('name_ko')}: " + ("; ".join(notes) or ("확인 필요 표시" if need else "근거 없음")))
            elif notes:
                report.append(f"참고 {it.get('id')}: " + "; ".join(notes))
            (people if kind == "person" else events)[rec["id"]] = rec
        json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False, indent=0)

    # 사람이 고른 사건 id가 실제로 있는지
    gev = {e["id"] for e in load(os.path.join(ROOT, "content", "events.json"), [])}
    for p in people.values():
        missing = [e for e in p.get("events", []) if e not in events and e not in gev]
        if missing:
            report.append(f"참고 {p['id']}: 없는 사건 id {missing} → 뺌")
            p["events"] = [e for e in p["events"] if e not in missing]
    # 한국사 페이지에 보일 지구본 사건 목록에 새로 쓰인 지구본 사건 더하기
    used = {e for p in people.values() for e in p.get("events", []) if e in gev}
    ge = eras_doc.get("globe_events", [])
    eras_doc["globe_events"] = ge + sorted(used - set(ge) - set(eras_doc.get("not_korea", [])))

    plist_out = sorted(people.values(), key=lambda p: order.get(p["id"], 10 ** 6))
    json.dump(plist_out, open(os.path.join(K, "people.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(sorted(events.values(), key=lambda e: e["year"]), open(os.path.join(K, "events.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(eras_doc, open(os.path.join(K, "eras.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    missing = [p["name_ko"] for p in plist["people"] if p["id"] not in people]
    pub = sum(1 for p in people.values() if p["reviewed"])
    print(f"사람 {len(people)} (공개 {pub}), 사건 {len(events)} (공개 {sum(1 for e in events.values() if e['reviewed'])})")
    print(f"아직 없는 사람 {len(missing)}: {', '.join(missing[:40])}{' …' if len(missing) > 40 else ''}")
    open(os.path.join(K, "MERGE-REPORT.txt"), "w", encoding="utf-8").write("\n".join(report) + "\n")
    print(f"보고 {len(report)}줄 → content/korea/MERGE-REPORT.txt")


if __name__ == "__main__":
    main()
