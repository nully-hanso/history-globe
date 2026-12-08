#!/usr/bin/env python3
"""세계 지구본용 한국사 영토(data/korea/korea_globe.geojson)를 만든다.

korea.geojson은 해안 기준점 약 70개로 손수 그린 그림이라, 지구본의 고운 해안선(바다 덮개 타일,
tools/build_tiles.py)과 견주면 해안 쪽에 땅색 틈이 생긴다. 바다 덮개가 바다를 가리므로 영토를
바다 쪽으로 넓혀도 보이지 않는다. 그래서 각 조각을 해안 근처에서만 넓혀 틈을 메운다.

조각마다:  더할 곳 = (조각을 BUF_M만큼 넓힌 것) ∩ (해안선에서 BUF_M 안쪽 띠) − (같은 시기의 다른 나라 면)
          결과 = 조각 ∪ 더할 곳
- 다른 나라 면: 시기가 겹치는 다른 한국사 조각 + 시기가 겹치는 Cliopatria 나라(data/chunks, 한국 둘레만).
  그래서 땅 위 국경은 그대로이고, 비어 있던 해안 쪽 땅과 바다만 늘어난다.
- korea.geojson과 korea.html(바다 덮개 없음)은 건드리지 않는다.
쓰는 것: python3 -I tools/build_korea_globe.py   (tools/build_data.py 뒤에)
필요: raw/ne10m/ne_10m_coastline.geojson, tools/node_modules/mapshaper
"""
import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")
DATA = os.path.join(ROOT, "data")
SRC = os.path.join(DATA, "korea", "korea.geojson")
OUT = os.path.join(DATA, "korea", "korea_globe.geojson")
COAST = os.path.join(ROOT, "raw", "ne10m", "ne_10m_coastline.geojson")
WORK = os.path.join(ROOT, "raw", "work", "korea_globe")
MAPSHAPER = os.path.join(TOOLS, "node_modules", "mapshaper", "bin", "mapshaper")
BBOX = (112.0, 28.0, 146.0, 50.0)  # 한국사 영토 둘레(서, 남, 동, 북)
BUF_M = 15000


def log(*a):
    print(*a, flush=True)


def ms(*args):
    r = subprocess.run(["node", "--max-old-space-size=4096", MAPSHAPER, "-quiet", *args],
                       capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("mapshaper 실패: " + " ".join(args) + "\n" + r.stderr)


def fc(feats):
    return {"type": "FeatureCollection", "features": feats}


def wj(path, obj):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def rj(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def bbox_of(geom):
    xs, ys = [], []
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    for p in polys:
        for r in p:
            for x, y, *_ in r:
                xs.append(x)
                ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def hit(a, b):
    return not (a[2] < b[0] or a[0] > b[2] or a[3] < b[1] or a[1] > b[3])


def overlap(a, b):
    return a[0] <= b[1] and b[0] <= a[1]


def main():
    for p in (SRC, COAST, MAPSHAPER):
        if not os.path.exists(p):
            sys.exit("없음: " + os.path.relpath(p, ROOT))
    if os.path.isdir(WORK):
        shutil.rmtree(WORK)
    os.makedirs(WORK)
    korea = rj(SRC)["features"]

    log("[1] 해안 띠 (해안선 ±%dm, 한국 둘레)" % BUF_M)
    band = os.path.join(WORK, "band.geojson")
    ms("-i", COAST, "-clip", "bbox=%g,%g,%g,%g" % BBOX, "-buffer", "radius=%d" % BUF_M,
       "-dissolve", "-o", band, "format=geojson", "precision=0.0001")

    log("[2] 한국 둘레의 Cliopatria 나라 면 (data/chunks)")
    manifest = rj(os.path.join(DATA, "manifest.json"))
    clio, seen = [], set()
    for c in manifest["chunks"]:
        for f in rj(os.path.join(DATA, c["file"]))["features"]:
            p = f["properties"]
            key = (p["id"], p["from"], p["to"])
            if key in seen or not f.get("geometry"):
                continue
            seen.add(key)
            b = bbox_of(f["geometry"])
            if hit(b, BBOX):
                clio.append((p["from"], p["to"], b, f))
    log("  %d개" % len(clio))

    log("[3] 조각마다 해안 쪽으로만 넓히기")
    out = []
    for i, k in enumerate(korea):
        p = k["properties"]
        span = (int(p["from"]), int(p["to"]))
        kb = bbox_of(k["geometry"])
        near = (kb[0] - 1, kb[1] - 1, kb[2] + 1, kb[3] + 1)
        others = [o for o in korea if o is not k and overlap(span, (int(o["properties"]["from"]), int(o["properties"]["to"])))
                  and hit(bbox_of(o["geometry"]), near)]
        others += [f for a, b, fb, f in clio if overlap(span, (a, b)) and hit(fb, near)]
        piece = os.path.join(WORK, "k%02d_piece.geojson" % i)
        oth = os.path.join(WORK, "k%02d_others.geojson" % i)
        add = os.path.join(WORK, "k%02d_add.geojson" % i)
        res = os.path.join(WORK, "k%02d_out.geojson" % i)
        wj(piece, fc([{"type": "Feature", "properties": {"k": 1}, "geometry": k["geometry"]}]))
        wj(oth, fc([{"type": "Feature", "properties": {}, "geometry": o["geometry"]} for o in others]))
        cmd = ["-i", piece, "-buffer", "radius=%d" % BUF_M, "-clip", band]
        if others:
            cmd += ["-erase", oth]
        ms(*cmd, "-o", add, "format=geojson", "precision=0.0001")
        ms("-i", piece, add, "combine-files", "-merge-layers", "force", "-dissolve",
           "-o", res, "format=geojson", "precision=0.001")
        r = rj(res)
        # 속성 없이 합치면 mapshaper는 FeatureCollection 대신 GeometryCollection을 쓴다
        geoms = [f["geometry"] for f in r.get("features", []) if f.get("geometry")] + r.get("geometries", [])
        g = geoms[0] if geoms else k["geometry"]
        out.append({"type": "Feature", "properties": p, "geometry": g})
        log("  %-22s 다른 면 %3d개" % (p.get("id"), len(others)))
    wj(OUT, fc(out))
    log("→ %s (%.0f KB)" % (os.path.relpath(OUT, ROOT), os.path.getsize(OUT) / 1024))


if __name__ == "__main__":
    main()
