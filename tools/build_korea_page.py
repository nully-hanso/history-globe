#!/usr/bin/env python3
"""한국사 페이지(korea.html)용 영토 파일을 만든다.

- data/korea/korea.geojson(손으로 그린 한국사 영토, ~1947)을 그대로 쓰고
- 1948년 뒤 대한민국·북한은 Cliopatria 조각(data/chunks)에서 가져온다.
  대한민국에는 우리나라 기준대로 제주·울릉도·독도를 더한다(data/korea/build_korea.py의 ISLANDS).
- 좌표는 소수 셋째 자리까지 줄인다.
출력: data/korea/page/territories.json
"""
import importlib.util
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "korea", "page", "territories.json")

spec = importlib.util.spec_from_file_location("build_korea", os.path.join(ROOT, "data", "korea", "build_korea.py"))
bk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bk)

NAMES = {"Q884": "대한민국", "Q423": "북한"}


def rnd(geom):
    def r(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], 3), round(c[1], 3)]
        return [r(x) for x in c]
    return {"type": geom["type"], "coordinates": r(geom["coordinates"])}


def polys(geom):
    return geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]


def main():
    korea = json.load(open(os.path.join(ROOT, "data", "korea", "korea.geojson"), encoding="utf-8"))
    feats = []
    for f in korea["features"]:
        p = f["properties"]
        feats.append({"id": p["id"], "qid": p["qid"], "name_ko": p["name_ko"], "from": p["from"], "to": p["to"],
                      "confidence": p.get("confidence"), "geometry": rnd(f["geometry"])})

    seen = set()
    manifest = json.load(open(os.path.join(ROOT, "data", "manifest.json"), encoding="utf-8"))
    for ch in manifest["chunks"]:
        if ch["to"] < 1948:
            continue
        d = json.load(open(os.path.join(ROOT, "data", ch["file"]), encoding="utf-8"))
        for f in d["features"]:
            p = f["properties"]
            if p.get("qid") not in NAMES or p["id"] in seen:
                continue
            seen.add(p["id"])
            geom = f["geometry"]
            if p["qid"] == "Q884":
                ps = polys(geom)
                for key in ("JEJU", "ULLEUNG", "DOKDO"):
                    ring = [list(pt) for pt in bk.ISLANDS[key]]
                    if ring[0] != ring[-1]:
                        ring.append(ring[0])
                    ps.append([ring])
                geom = {"type": "MultiPolygon", "coordinates": ps}
            feats.append({"id": p["id"], "qid": p["qid"], "name_ko": NAMES[p["qid"]], "from": max(1948, p["from"]),
                          "to": p["to"], "confidence": "high", "geometry": rnd(geom)})

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fp:
        json.dump({"features": feats}, fp, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(feats)} features -> {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) // 1024} KB)")


if __name__ == "__main__":
    main()
