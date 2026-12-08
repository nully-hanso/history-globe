#!/usr/bin/env python3
"""history-globe data pipeline (re-runnable end to end).

Run from anywhere (always with -I, since it reads downloaded files):

    python3 -I tools/build_data.py

Steps (see tools/README.md for the Korean description):
  1. unzip     raw/*.zip -> raw/*/extracted/          (skipped if already extracted)
  2. normalize Cliopatria -> CONTRACT properties {id,qid,name,type,from,to}
  3. simplify  mapshaper (Visvalingam weighted, keep-shapes) on the whole layer
  3b. coast    (--coast-clip only) clip to land traced from the NE1 relief. Off by default since 2026-12-08:
               the globe's sea-mask tiles (tools/build_tiles.py) cover the ~7 km Cliopatria coast staircase.
  4. korea     time-aware clip of data/korea/korea.geojson (D18), skipped if missing
  5. clean     drop tiny parts/holes, round to 0.01 deg
  6. chunk     data/chunks/*.json + data/manifest.json
  7. names     Wikidata Korean labels -> data/names.json (cached in raw/wikidata_cache/)
  8. relief    NE1_50M_SR_W -> data/relief.webp (4096x2048)
  9. stats     per-year vertex / size report

Only Python stdlib + Pillow + local mapshaper (tools/node_modules) are used.
"""

import argparse
import hashlib
import json
import math
import os
import shutil
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

# ---------------------------------------------------------------- paths
TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
RAW = os.path.join(ROOT, "raw")
DATA = os.path.join(ROOT, "data")
WORK = os.path.join(RAW, "work")

CLIO_ZIP = os.path.join(RAW, "cliopatria", "cliopatria.geojson.zip")
CLIO_DIR = os.path.join(RAW, "cliopatria", "extracted")
CLIO_GEOJSON = os.path.join(CLIO_DIR, "cliopatria.geojson")
NE1_ZIP = os.path.join(RAW, "ne1", "NE1_50M_SR_W.zip")
NE1_DIR = os.path.join(RAW, "ne1", "extracted")
NE1_TIF = os.path.join(NE1_DIR, "NE1_50M_SR_W", "NE1_50M_SR_W.tif")
WD_CACHE_DIR = os.path.join(RAW, "wikidata_cache")
WD_LABELS = os.path.join(WD_CACHE_DIR, "labels_ko.json")
KOREA_DEFAULT = os.path.join(DATA, "korea", "korea.geojson")
MAPSHAPER = os.path.join(TOOLS, "node_modules", "mapshaper", "bin", "mapshaper")

DATASET = "Cliopatria v0.2.2"
MIN_YEAR, MAX_YEAR = -3400, 2024

# --------------------------------------------------------------- tunables
SIMPLIFY_INTERVAL_M = 8000  # 15000에서 낮춤(국경이 덜 각지게, 2026-11-29)    # mapshaper -simplify interval (meters)
PRECISION = 2                  # decimal places in output coordinates (0.01 deg ~ 1.1 km)
PART_MIN_KM2 = 150.0           # drop polygon parts smaller than this (largest part always kept)
HOLE_MIN_KM2 = 300.0           # drop holes smaller than this
CHUNK_MAX_BYTES = 1_200_000    # auto-split chunks bigger than this
TRIM_GAP_YEARS = 30            # --korea-qid trim: drop korea-polity leftovers within this many years of the korea span
KOREA_SLIVER_KM2 = 1500.0      # after the korea erase, drop pieces whose remaining area is smaller

# Base chunk ranges: coarse for antiquity, fine for modern times.
# Each tuple: (from, to_inclusive, step). Year 0 does not exist.
CHUNK_PLAN = [
    (-3400, -1001, 2400),   # one chunk (very few polities)
    (-1000, -1, 250),
    (1, 1499, 100),         # 1-99 is handled as a short first chunk (see build_chunk_ranges)
    (1500, 1799, 50),
    (1800, 1899, 25),
    (1900, 2024, 10),
]

SAMPLE_YEARS = [-3400, -2000, -500, -1, 1, 500, 1000, 1500, 1800, 1900, 1950, 2000, 2024]

USER_AGENT = "history-globe-build/0.1"


def log(*a):
    print(*a, flush=True)


# ------------------------------------------------------------ year helpers
def next_year(y):
    return 1 if y == -1 else y + 1


def prev_year(y):
    return -1 if y == 1 else y - 1


def years_between(a, b):
    """Number of years in [a, b] inclusive, skipping year 0."""
    n = b - a + 1
    if a < 0 < b:
        n -= 1
    return n


# ------------------------------------------------------------ geo helpers
R_KM = 6371.0088


def ring_area_km2(ring):
    """Approximate absolute area of a lon/lat ring (spherical excess formula)."""
    if len(ring) < 4:
        return 0.0
    s = 0.0
    for i in range(len(ring) - 1):
        lon1, lat1 = ring[i][0], ring[i][1]
        lon2, lat2 = ring[i + 1][0], ring[i + 1][1]
        s += math.radians(lon2 - lon1) * (2 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2)))
    return abs(s * R_KM * R_KM / 2.0)


def polygons_of(geom):
    if not geom:
        return []
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return list(geom["coordinates"])
    return []


def make_geom(polys):
    polys = [p for p in polys if p]
    if not polys:
        return None
    if len(polys) == 1:
        return {"type": "Polygon", "coordinates": polys[0]}
    return {"type": "MultiPolygon", "coordinates": polys}


def count_vertices(geom):
    n = 0
    for poly in polygons_of(geom):
        for ring in poly:
            n += len(ring)
    return n


def bbox_of(geom):
    xs0 = ys0 = math.inf
    xs1 = ys1 = -math.inf
    for poly in polygons_of(geom):
        for ring in poly[:1]:
            for x, y in ((p[0], p[1]) for p in ring):
                if x < xs0: xs0 = x
                if x > xs1: xs1 = x
                if y < ys0: ys0 = y
                if y > ys1: ys1 = y
    return (xs0, ys0, xs1, ys1)


def bbox_hit(a, b):
    return not (a[2] < b[0] or b[2] < a[0] or a[3] < b[1] or b[3] < a[1])


def rnd(v):
    r = round(v, PRECISION)
    if r == 0:
        return 0
    if r == int(r):
        return int(r)
    return r


def clean_geometry(geom):
    """Round coords, drop degenerate rings, tiny holes and tiny parts.

    The largest part of a feature is always kept so small island polities
    never disappear (same idea as mapshaper keep-shapes)."""
    polys_out = []
    for poly in polygons_of(geom):
        rings = []
        for ri, ring in enumerate(poly):
            pts = []
            for p in ring:
                q = [rnd(p[0]), rnd(p[1])]
                if not pts or pts[-1] != q:
                    pts.append(q)
            if len(pts) >= 2 and pts[0] != pts[-1]:
                pts.append(list(pts[0]))
            if len(pts) < 4 or len(set(map(tuple, pts))) < 3:
                if ri == 0:
                    rings = []
                    break
                continue
            rings.append(pts)
        if not rings:
            continue
        outer, holes = rings[0], rings[1:]
        holes = [h for h in holes if ring_area_km2(h) >= HOLE_MIN_KM2]
        polys_out.append([outer] + holes)
    if not polys_out:
        return None
    areas = [ring_area_km2(p[0]) for p in polys_out]
    biggest = max(range(len(polys_out)), key=lambda i: areas[i])
    kept = [p for i, p in enumerate(polys_out) if i == biggest or areas[i] >= PART_MIN_KM2]
    return make_geom(kept)


# ------------------------------------------------------------- io helpers
def read_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path, obj, compact=True):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        if compact:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(obj, f, ensure_ascii=False, indent=2)
            f.write("\n")
    os.replace(tmp, path)


def fc(features):
    return {"type": "FeatureCollection", "features": features}


def feature_bytes(feat):
    return len(json.dumps(feat, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))


def run_mapshaper(args, quiet=False):
    if not os.path.exists(MAPSHAPER):
        sys.exit("mapshaper not found. Run: cd tools && npm i mapshaper")
    cmd = ["node", "--max-old-space-size=8192", MAPSHAPER] + args
    if not quiet:
        log("  $ mapshaper " + " ".join(os.path.relpath(a, ROOT) if os.path.isabs(a) else a for a in args))
    r = subprocess.run(cmd, cwd=TOOLS, capture_output=True, text=True)
    if quiet and r.returncode == 0:
        return
    if r.stdout.strip():
        log("    " + r.stdout.strip().replace("\n", "\n    "))
    if r.stderr.strip():
        log("    " + r.stderr.strip().replace("\n", "\n    "))
    if r.returncode != 0:
        sys.exit("mapshaper failed (%d)" % r.returncode)


# ================================================================ steps
def step_unzip():
    log("[1] unzip")
    for z, d, probe in ((CLIO_ZIP, CLIO_DIR, CLIO_GEOJSON), (NE1_ZIP, NE1_DIR, NE1_TIF)):
        if os.path.exists(probe):
            log("  already extracted:", os.path.relpath(probe, ROOT))
            continue
        if not os.path.exists(z):
            log("  MISSING archive:", os.path.relpath(z, ROOT), "(see tools/README.md for the download URL)")
            continue
        os.makedirs(d, exist_ok=True)
        with zipfile.ZipFile(z) as zf:
            for name in zf.namelist():
                # refuse path traversal
                target = os.path.realpath(os.path.join(d, name))
                if not target.startswith(os.path.realpath(d) + os.sep):
                    sys.exit("unsafe path in zip: " + name)
            zf.extractall(d)
        log("  extracted", os.path.relpath(z, ROOT))


def norm_qid(v):
    if v is None:
        return None
    s = str(v).strip()
    if not s:
        return None
    s = s.rsplit("/", 1)[-1].upper()
    if s.startswith("Q") and s[1:].isdigit():
        return "Q" + str(int(s[1:]))
    return None


def norm_year(v, is_from):
    y = int(v)
    if y == 0:
        # Cliopatria v0.2.2 has 5 rows with ToYear = 0 (BCE segment ending right before 1 CE).
        # Year 0 does not exist: an end year 0 means -1, a start year 0 would mean 1.
        y = 1 if is_from else -1
    return y


def step_normalize(composites):
    log("[2] normalize")
    src = read_json(CLIO_GEOJSON)
    feats = src["features"]
    out = []
    stats = {"rows": len(feats), "POLITY": 0, "RELATION": 0, "composite_rows": 0,
             "year0_fixed": 0, "no_qid": 0, "no_geom": 0, "vertices": 0, "dropped_composites": 0}
    for i, f in enumerate(feats):
        p = f.get("properties") or {}
        g = f.get("geometry")
        if not g or g.get("type") not in ("Polygon", "MultiPolygon"):
            stats["no_geom"] += 1
            continue
        name = str(p.get("Name") or "").strip()
        typ = str(p.get("Type") or "POLITY").strip().upper()
        if typ not in ("POLITY", "RELATION"):
            typ = "POLITY"
        is_composite = typ == "POLITY" and name.startswith("(") and bool(p.get("Components"))
        if is_composite:
            stats["composite_rows"] += 1
            if composites == "drop":
                stats["dropped_composites"] += 1
                continue
            if composites == "relation":
                typ = "RELATION"
        fy0, ty0 = int(p["FromYear"]), int(p["ToYear"])
        fy, ty = norm_year(fy0, True), norm_year(ty0, False)
        if (fy, ty) != (fy0, ty0):
            stats["year0_fixed"] += 1
        if fy > ty:
            log("  WARN from>to, skipped:", i, name, fy, ty)
            continue
        qid = norm_qid(p.get("Wikidata"))
        if qid is None:
            stats["no_qid"] += 1
        stats[typ] += 1
        stats["vertices"] += count_vertices(g)
        out.append({"type": "Feature",
                    "properties": {"id": "c%d" % i, "qid": qid, "name": name, "type": typ,
                                   "from": fy, "to": ty},
                    "geometry": g})
    os.makedirs(WORK, exist_ok=True)
    write_json(os.path.join(WORK, "01_normalized.geojson"), fc(out))
    log("  ", json.dumps(stats))
    return stats


def step_simplify(interval):
    log("[3] simplify (interval=%dm)" % interval)
    src = os.path.join(WORK, "01_normalized.geojson")
    dst = os.path.join(WORK, "02_simplified.geojson")
    run_mapshaper(["-i", src, "string-fields=id,qid,name,type",
                   "-simplify", "visvalingam", "weighted", "interval=%d" % interval, "keep-shapes",
                   "-o", dst, "format=geojson", "precision=0.0001"])
    return dst


# ----------------------------------------------------------- coast clip
LAND = os.path.join(WORK, "land.geojson")
LAND_INTERVAL_M = 5000  # 땅 모양 단순화. 2000이면 해안 꼭짓점이 너무 많아 조각이 1.5MB를 넘는다


def step_land():
    """NE1 지형 그림에서 땅 모양을 뽑는다(바다는 고른 파란색). 한 번 만들면 다시 쓴다."""
    if os.path.exists(LAND):
        return LAND
    log("[3b] land mask from NE1")
    import numpy as np
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    a = np.asarray(Image.open(NE1_TIF).convert("RGB")).astype(np.int16)
    H, W, _ = a.shape
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    land = ~((B - R > 60) & (B > 185) & (G - R > 35))
    # 줄마다 땅 덩어리를 찾고, 바로 위 줄과 같은 덩어리는 이어 붙여 직사각형으로
    dx, dy = 360.0 / W, 180.0 / H
    rects, open_ = [], {}
    for y in range(H + 1):
        cur = {}
        if y < H:
            d = np.diff(np.concatenate(([0], land[y].view(np.int8), [0])))
            for s0, e0 in zip(np.where(d == 1)[0].tolist(), np.where(d == -1)[0].tolist()):
                cur[(s0, e0)] = open_.pop((s0, e0), y)
        rects += [(s0, e0, y0, y) for (s0, e0), y0 in open_.items()]
        open_ = cur
    feats = []
    for s0, e0, y0, y1 in rects:
        x0, x1, t, b = -180 + s0 * dx, -180 + e0 * dx, 90 - y0 * dy, 90 - y1 * dy
        feats.append({"type": "Feature", "properties": {}, "geometry": {"type": "Polygon", "coordinates": [
            [[x0, b], [x1, b], [x1, t], [x0, t], [x0, b]]]}})
    rects_path = os.path.join(WORK, "land_rects.geojson")
    write_json(rects_path, fc(feats))
    run_mapshaper(["-i", rects_path, "-dissolve", "-simplify", "visvalingam", f"interval={LAND_INTERVAL_M}", "keep-shapes",
                   "-filter-slivers", "min-area=30km2", "-o", LAND, "format=geojson", "precision=0.001"])
    os.remove(rects_path)
    return LAND


COAST_BATCH = 250          # features per mapshaper -clip run (see step_coast)
COAST_RETRY_RATIO = 0.8    # clipped/original area below this -> re-clip that feature alone
COAST_RETRY_MIN_KM2 = 2000.0
COAST_RETRY_SMALL_KM2 = PART_MIN_KM2  # step_coast retries from here up (smaller ones are dropped by the cleanup anyway)


def step_coast(simplified):
    """Clip every feature to the land mask, then simplify once over the whole layer.

    mapshaper -clip on the whole 13k-feature layer silently loses big parts of some features
    (e.g. India's mainland 1947-2024, French/Spanish mainlands) when many overlapping polygons are
    in one run. Small batches avoid most of it; any feature that still lost much area is re-clipped
    alone (a single-feature run is always correct)."""
    log("[3b] clip to coast")
    dst = os.path.join(WORK, "02c_coast.geojson")
    land = step_land()
    feats = read_json(simplified)["features"]
    tmp = os.path.join(WORK, "coast_tmp")
    if os.path.isdir(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp)
    fields = "string-fields=id,qid,name,type"

    def clip(batch, tag):
        src = os.path.join(tmp, tag + "_in.geojson")
        res = os.path.join(tmp, tag + "_out.geojson")
        write_json(src, fc(batch))
        run_mapshaper(["-i", src, fields, "-clip", land, "-o", res, "format=geojson", "precision=0.001"],
                      quiet=True)
        # 결과가 비면 mapshaper는 빈 GeometryCollection을 쓴다(features 없음)
        return {f["properties"]["id"]: f.get("geometry") for f in read_json(res).get("features", [])}

    clipped = {}
    for i in range(0, len(feats), COAST_BATCH):
        clipped.update(clip(feats[i:i + COAST_BATCH], "b%04d" % (i // COAST_BATCH)))
    log("  batch clip done: %d features in batches of %d" % (len(feats), COAST_BATCH))
    retried = fixed = 0
    for f in feats:
        fid = f["properties"]["id"]
        a = geom_area_km2(f["geometry"])
        if a < COAST_RETRY_SMALL_KM2:
            continue
        g = clipped.get(fid)
        if g and geom_area_km2(g) >= COAST_RETRY_RATIO * a:
            continue
        retried += 1
        g1 = clip([f], "one")
        g1 = g1.get(fid)
        if g1 and geom_area_km2(g1) > (geom_area_km2(g) if g else 0) * 1.05:
            clipped[fid] = g1
            fixed += 1
    log("  re-clipped alone: %d features lost >%d%% area, %d recovered" % (
        retried, round((1 - COAST_RETRY_RATIO) * 100), fixed))
    merged = os.path.join(tmp, "merged.geojson")
    write_json(merged, fc([{"type": "Feature", "properties": f["properties"], "geometry": clipped[f["properties"]["id"]]}
                           for f in feats if clipped.get(f["properties"]["id"])]))
    # 자른 뒤 한 번 더 단순화(나라 경계와 해안이 만나는 곳에 생긴 잔 꼭짓점 정리). 좌표는 나중에 0.01°로 반올림한다.
    run_mapshaper(["-i", merged, fields, "-simplify", "visvalingam", "weighted", f"interval={SIMPLIFY_INTERVAL_M}",
                   "keep-shapes", "-o", dst, "format=geojson", "precision=0.001"])
    shutil.rmtree(tmp)
    return {f["properties"]["id"]: f["geometry"] for f in read_json(dst)["features"] if f.get("geometry")}


def load_korea(path):
    if not os.path.exists(path):
        return None
    try:
        k = read_json(path)
    except Exception as e:  # noqa
        log("  WARN korea.geojson unreadable (%s) -> clip skipped" % e)
        return None
    good = []
    for i, f in enumerate(k.get("features") or []):
        p = f.get("properties") or {}
        g = f.get("geometry")
        try:
            fy, ty = int(p.get("from")), int(p.get("to"))
        except (TypeError, ValueError):
            log("  WARN korea feature %d (%s): bad from/to, ignored" % (i, p.get("id")))
            continue
        if fy == 0 or ty == 0 or fy > ty:
            log("  WARN korea feature %d (%s): year 0 or from>to, ignored" % (i, p.get("id")))
            continue
        if not g or g.get("type") not in ("Polygon", "MultiPolygon"):
            log("  WARN korea feature %d (%s): not a polygon, ignored" % (i, p.get("id")))
            continue
        kid = str(p.get("id") or "k%d" % i)
        good.append({"id": kid, "qid": norm_qid(p.get("qid")), "from": fy, "to": ty,
                     "geometry": g, "bbox": bbox_of(g)})
    log("  korea features usable: %d" % len(good))
    return good


def split_ranges(a, b, cuts):
    """Split [a,b] at the given start-years (each cut c starts a new piece)."""
    cs = sorted(set(c for c in cuts if a < c <= b))
    pieces, s = [], a
    for c in cs:
        pieces.append((s, prev_year(c)))
        s = c
    pieces.append((s, b))
    return pieces


def geom_area_km2(geom):
    return sum(ring_area_km2(poly[0]) - sum(ring_area_km2(h) for h in poly[1:]) for poly in polygons_of(geom))


def step_korea(features, korea_path, qid_mode="overlap"):
    log("[4] korea clip")
    korea = load_korea(korea_path)
    if korea is None:
        log("  %s not found -> skipped (rerun this script once it exists)" % os.path.relpath(korea_path, ROOT))
        return features, {"applied": False}
    if not korea:
        return features, {"applied": False}

    kdir = os.path.join(WORK, "korea")
    if os.path.isdir(kdir):
        shutil.rmtree(kdir)
    os.makedirs(kdir)

    out = []
    groups = {}          # key(tuple of korea ids) -> list of piece features
    stats = {"applied": True, "split_features": 0, "dropped_same_qid": 0, "erased_pieces": 0,
             "fully_erased": 0, "slivers_dropped": 0}
    korea_qids = {k["qid"] for k in korea if k["qid"]}
    kby = {k["id"]: k for k in korea}
    for f in features:
        p = f["properties"]
        a, b = p["from"], p["to"]
        if qid_mode == "all" and p["qid"] in korea_qids:
            # korea data is authoritative for this polity in every year
            stats["dropped_same_qid"] += 1
            continue
        fb = bbox_of(f["geometry"])
        rel = [k for k in korea if k["from"] <= b and k["to"] >= a and
               (bbox_hit(fb, k["bbox"]) or (p["qid"] and p["qid"] == k["qid"]))]
        if not rel:
            out.append(f)
            continue
        cuts = []
        for k in rel:
            cuts.append(k["from"])
            if k["to"] < MAX_YEAR:
                cuts.append(next_year(k["to"]))
        pieces = split_ranges(a, b, cuts)
        if len(pieces) > 1:
            stats["split_features"] += 1
        for (pa, pb) in pieces:
            active = [k for k in rel if k["from"] <= pa and k["to"] >= pb]
            if p["qid"] and any(k["qid"] == p["qid"] for k in active):
                stats["dropped_same_qid"] += 1
                continue
            np_ = dict(p, **{"from": pa, "to": pb, "_src": p["id"]})
            nf = {"type": "Feature", "properties": np_, "geometry": f["geometry"]}
            hit = [k["id"] for k in active if bbox_hit(fb, k["bbox"])]
            if hit:
                groups.setdefault(tuple(sorted(hit)), []).append(nf)
            else:
                out.append(nf)

    for gi, (key, feats) in enumerate(sorted(groups.items())):
        for j, nf in enumerate(feats):
            nf["properties"]["_pid"] = "%d" % j
        tgt = os.path.join(kdir, "g%03d_target.geojson" % gi)
        clip = os.path.join(kdir, "g%03d_clip.geojson" % gi)
        res = os.path.join(kdir, "g%03d_out.geojson" % gi)
        write_json(tgt, fc(feats))
        write_json(clip, fc([{"type": "Feature", "properties": {"id": k},
                              "geometry": kby[k]["geometry"]} for k in key]))
        run_mapshaper(["-i", tgt, "string-fields=id,qid,name,type,_src,_pid",
                       "-erase", clip,
                       "-o", res, "format=geojson", "precision=0.0001"])
        got = {f2["properties"]["_pid"]: f2 for f2 in read_json(res)["features"]}
        for nf in feats:
            r = got.get(nf["properties"]["_pid"])
            # same mapshaper multi-feature bug as in step_coast: a big feature can lose its mainland
            # when erased together with many others. Re-erase it alone when it lost much area.
            a0 = geom_area_km2(nf["geometry"])
            a1 = geom_area_km2(r["geometry"]) if r and r.get("geometry") else 0.0
            if a0 >= COAST_RETRY_MIN_KM2 and a1 < COAST_RETRY_RATIO * a0:
                one = os.path.join(kdir, "g%03d_one_in.geojson" % gi)
                one_out = os.path.join(kdir, "g%03d_one_out.geojson" % gi)
                write_json(one, fc([nf]))
                run_mapshaper(["-i", one, "string-fields=id,qid,name,type,_src,_pid", "-erase", clip,
                               "-o", one_out, "format=geojson", "precision=0.0001"], quiet=True)
                r1 = read_json(one_out)["features"]
                r = r1[0] if r1 else None
            if r is None or not r.get("geometry"):
                stats["fully_erased"] += 1
                continue
            if geom_area_km2(r["geometry"]) < KOREA_SLIVER_KM2:
                stats["slivers_dropped"] += 1
                continue
            stats["erased_pieces"] += 1
            nf["geometry"] = r["geometry"]
            out.append(nf)
    if qid_mode == "trim":
        # Drop leftover Cliopatria pieces of korea-drawn polities that sit just outside the
        # korea year span (date-convention mismatches, e.g. Goguryeo 669-675), but keep long
        # stretches korea.geojson does not draw (e.g. early Silla before 356).
        span = {}
        for k in korea:
            if k["qid"]:
                lo, hi = span.get(k["qid"], (k["from"], k["to"]))
                span[k["qid"]] = (min(lo, k["from"]), max(hi, k["to"]))
        kept = []
        stats["trimmed_edge_pieces"] = 0
        for f2 in out:
            p2 = f2["properties"]
            s = span.get(p2["qid"])
            if s and p2["from"] >= s[0] - TRIM_GAP_YEARS and p2["to"] <= s[1] + TRIM_GAP_YEARS:
                stats["trimmed_edge_pieces"] += 1
                continue
            kept.append(f2)
        out = kept
    log("  ", json.dumps(stats))
    # Report Cliopatria pieces of polities that korea.geojson also draws (date mismatches)
    left = sorted((f["properties"]["from"], f["properties"]["to"], f["properties"]["name"], f["properties"]["qid"])
                  for f in out if f["properties"]["qid"] in korea_qids)
    if left:
        log("  NOTE Cliopatria pieces kept for polities that korea.geojson also draws "
            "(years not covered by korea for that QID):")
        for a, b, n, q in left:
            log("     %6d..%-6d %s (%s)" % (a, b, n, q))
    return out, stats


def finalize_ids(features):
    """Merge consecutive pieces of one source feature that ended up identical,
    then give split pieces unique ids (c123_1, c123_2...)."""
    by_src = {}
    plain = []
    for f in features:
        src = f["properties"].pop("_src", None)
        f["properties"].pop("_pid", None)
        if src is None:
            plain.append(f)
        else:
            by_src.setdefault(src, []).append(f)
    for src, pcs in by_src.items():
        pcs.sort(key=lambda f: f["properties"]["from"])
        merged = []
        for f in pcs:
            if merged:
                m = merged[-1]
                if (next_year(m["properties"]["to"]) == f["properties"]["from"]
                        and m["geometry"] == f["geometry"]):
                    m["properties"]["to"] = f["properties"]["to"]
                    continue
            merged.append(f)
        if len(merged) == 1:
            merged[0]["properties"]["id"] = src
        else:
            for n, f in enumerate(merged, 1):
                f["properties"]["id"] = "%s_%d" % (src, n)
        plain.extend(merged)
    return plain


# ----------------------------------------------------------- chunking
def chunk_name(a, b):
    def t(y):
        return ("m%d" % -y) if y < 0 else ("%d" % y)
    return "chunks/%s_%s.json" % (t(a), t(b))


def build_chunk_ranges():
    ranges = []
    for a, b, step in CHUNK_PLAN:
        s = a
        if a == 1 and step == 100:
            ranges.append((1, 99))
            s = 100
        while s <= b:
            e = min(s + step - 1, b)
            if s < 0 < e:
                e = -1
            ranges.append((s, e))
            s = next_year(e)
    return ranges


def features_in(features, a, b):
    return [f for f in features if f["properties"]["from"] <= b and f["properties"]["to"] >= a]


def split_range(a, b):
    """Split a year range into two halves (year 0 aware)."""
    n = years_between(a, b)
    half = n // 2
    y = a
    for _ in range(half - 1):
        y = next_year(y)
    return (a, y), (next_year(y), b)


def step_chunk(features):
    log("[6] chunk")
    for f in features:
        f["_bytes"] = feature_bytes({k: v for k, v in f.items() if k != "_bytes"})
    queue = build_chunk_ranges()
    final = []
    while queue:
        a, b = queue.pop(0)
        sub = features_in(features, a, b)
        size = sum(f["_bytes"] for f in sub) + 40
        if size > CHUNK_MAX_BYTES and years_between(a, b) >= 2:
            r1, r2 = split_range(a, b)
            queue[0:0] = [r1, r2]
            continue
        final.append((a, b, sub, size))
    chunk_dir = os.path.join(DATA, "chunks")
    if os.path.isdir(chunk_dir):
        for fn in os.listdir(chunk_dir):
            if fn.endswith(".json"):
                os.remove(os.path.join(chunk_dir, fn))
    os.makedirs(chunk_dir, exist_ok=True)
    manifest_chunks = []
    report = []
    for a, b, sub, _ in final:
        name = chunk_name(a, b)
        clean = [{"type": "Feature", "properties": f["properties"], "geometry": f["geometry"]}
                 for f in sorted(sub, key=lambda f: (f["properties"]["from"], f["properties"]["id"]))]
        path = os.path.join(DATA, name)
        write_json(path, fc(clean))
        sz = os.path.getsize(path)
        manifest_chunks.append({"from": a, "to": b, "file": name})
        report.append((name, a, b, len(clean), sz, sum(count_vertices(f["geometry"]) for f in clean)))
    manifest = {"dataset": DATASET, "minYear": MIN_YEAR, "maxYear": MAX_YEAR,
                "chunks": manifest_chunks,
                # 지구본은 해안 쪽으로 넓힌 사본을 쓴다(tools/build_korea_globe.py). 없으면 원본
                "korea": "korea/korea_globe.geojson" if os.path.exists(os.path.join(DATA, "korea", "korea_globe.geojson"))
                else "korea/korea.geojson"}
    write_json(os.path.join(DATA, "manifest.json"), manifest, compact=False)
    for f in features:
        f.pop("_bytes", None)
    for r in report:
        log("  %-28s %6d..%-6d feats=%4d  %8.1f KB  verts=%d" % (r[0], r[1], r[2], r[3], r[4] / 1024, r[5]))
    log("  total chunks: %d, total size %.2f MB" % (len(report), sum(r[4] for r in report) / 1048576))
    return report


# ----------------------------------------------------------- names
def ssl_context():
    """Verified TLS context. python.org builds on macOS often lack a CA bundle,
    so fall back to the system bundle (/etc/ssl/cert.pem). Verification stays on."""
    ctx = ssl.create_default_context()
    if not ctx.get_ca_certs():
        for cafile in ("/etc/ssl/cert.pem", "/usr/local/etc/openssl/cert.pem"):
            if os.path.exists(cafile):
                ctx = ssl.create_default_context(cafile=cafile)
                break
    return ctx


_SSL = None


def wd_fetch(ids):
    global _SSL
    if _SSL is None:
        _SSL = ssl_context()
    params = {"action": "wbgetentities", "ids": "|".join(ids), "props": "labels",
              "languages": "ko", "format": "json", "maxlag": "5"}
    url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=60, context=_SSL) as r:
                body = r.read().decode("utf-8")
            data = json.loads(body)
            if "error" in data:
                code = data["error"].get("code")
                if code == "maxlag":
                    time.sleep(5 * (attempt + 1))
                    continue
                raise RuntimeError("wikidata error: %s" % data["error"])
            return body, data
        except urllib.error.HTTPError as e:
            ra = e.headers.get("Retry-After") if e.headers else None
            wait = int(ra) if ra and ra.isdigit() else 5 * (2 ** attempt)
            log("    retry in %ds (%s)" % (wait, e))
            time.sleep(wait)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            wait = 3 * (2 ** attempt)
            log("    retry in %ds (%s)" % (wait, e))
            time.sleep(wait)
    raise RuntimeError("wikidata fetch failed for %d ids" % len(ids))


def step_names(features, offline):
    log("[7] names")
    qids = sorted({f["properties"]["qid"] for f in features if f["properties"]["qid"]},
                  key=lambda q: int(q[1:]))
    os.makedirs(WD_CACHE_DIR, exist_ok=True)
    labels = read_json(WD_LABELS) if os.path.exists(WD_LABELS) else {}
    todo = [q for q in qids if q not in labels]
    log("  unique qids: %d, cached: %d, to fetch: %d" % (len(qids), len(qids) - len(todo), len(todo)))
    if todo and offline:
        log("  --offline: not fetching %d qids" % len(todo))
        todo = []
    for i in range(0, len(todo), 50):
        batch = todo[i:i + 50]
        body, data = wd_fetch(batch)
        h = hashlib.sha1("|".join(batch).encode()).hexdigest()[:12]
        with open(os.path.join(WD_CACHE_DIR, "resp_%s.json" % h), "w", encoding="utf-8") as fh:
            fh.write(body)
        ents = data.get("entities") or {}
        found = {}
        for key, e in ents.items():
            lab = ((e.get("labels") or {}).get("ko") or {}).get("value")
            found[key] = lab
            red = e.get("redirects")
            if red and red.get("from"):
                found[red["from"]] = lab
        for q in batch:
            labels[q] = found.get(q)
        write_json(WD_LABELS, labels, compact=False)
        log("    fetched %d/%d" % (min(i + 50, len(todo)), len(todo)))
        time.sleep(2.0)  # be polite to the Wikidata API
    names = {q: labels[q] for q in qids if labels.get(q)}
    write_json(os.path.join(DATA, "names.json"), names, compact=False)
    n_feat = len(features)
    n_feat_ko = sum(1 for f in features if f["properties"]["qid"] in names)
    n_feat_q = sum(1 for f in features if f["properties"]["qid"])
    st = {"qids": len(qids), "qids_with_ko": len(names),
          "qid_ko_pct": round(100.0 * len(names) / max(1, len(qids)), 1),
          "features": n_feat, "features_with_qid": n_feat_q,
          "features_with_ko": n_feat_ko,
          "feature_ko_pct": round(100.0 * n_feat_ko / max(1, n_feat), 1)}
    log("  ", json.dumps(st))
    return st


# ----------------------------------------------------------- relief
RELIEF_W = 4096

def step_relief(quality):
    log("[8] relief")
    try:
        from PIL import Image, features as pil_features
    except ImportError:
        log("  Pillow not available -> skipped")
        return None
    if not os.path.exists(NE1_TIF):
        log("  missing", os.path.relpath(NE1_TIF, ROOT), "-> skipped")
        return None
    if not pil_features.check("webp"):
        log("  Pillow has no WebP support -> skipped")
        return None
    Image.MAX_IMAGE_PIXELS = None
    with Image.open(NE1_TIF) as im:
        log("  source: %s %s %s" % (im.size, im.mode, im.info.get("compression")))
        im = im.convert("RGB")
        # 10800x5400 -> Lanczos to RELIEF_W x RELIEF_W/2 (4096: 확대해도 덜 흐리게. iPad GPU 한도 안)
        f = max(1, im.width // RELIEF_W)
        if f > 1:
            im = im.reduce(f)
        im = im.resize((RELIEF_W, RELIEF_W // 2), Image.LANCZOS)
        out = os.path.join(DATA, "relief.webp")
        os.makedirs(DATA, exist_ok=True)
        im.save(out, "WEBP", quality=quality, method=6)
    sz = os.path.getsize(out)
    log("  data/relief.webp %dx%d q=%d -> %.1f KB" % (RELIEF_W, RELIEF_W // 2, quality, sz / 1024))
    return sz


# ----------------------------------------------------------- stats
def step_stats(features, chunk_report):
    log("[9] per-year stats (features active in that year)")
    rows = []
    for y in SAMPLE_YEARS:
        act = [f for f in features if f["properties"]["from"] <= y <= f["properties"]["to"]]
        v = sum(count_vertices(f["geometry"]) for f in act)
        b = len(json.dumps(fc(act), ensure_ascii=False, separators=(",", ":")).encode())
        npol = sum(1 for f in act if f["properties"]["type"] == "POLITY")
        ch = next((r for r in chunk_report if r[1] <= y <= r[2]), None)
        rows.append({"year": y, "features": len(act), "polity": npol, "vertices": v,
                     "bytes": b, "chunk": ch[0] if ch else None, "chunk_bytes": ch[4] if ch else None})
        log("  %6d  feats=%4d (POLITY %4d)  verts=%7d  json=%7.1f KB  chunk=%s (%.0f KB)" % (
            y, len(act), npol, v, b / 1024, ch[0] if ch else "-", (ch[4] / 1024) if ch else 0))
    write_json(os.path.join(WORK, "stats.json"), rows, compact=False)
    return rows


# ================================================================ main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--interval", type=int, default=SIMPLIFY_INTERVAL_M, help="simplify interval in meters")
    ap.add_argument("--composites", choices=["relation", "polity", "drop"], default="relation",
                    help="what to do with Cliopatria composite polities like '(British Empire)'")
    ap.add_argument("--korea", default=KOREA_DEFAULT, help="path to korea.geojson")
    ap.add_argument("--korea-qid", choices=["overlap", "trim", "all"], default="trim",
                    help="overlap: drop korea-QID features only in overlapping years; trim (default): also drop leftovers within TRIM_GAP_YEARS of the korea span; all: drop in every year")
    ap.add_argument("--offline", action="store_true", help="do not call Wikidata (use cache only)")
    ap.add_argument("--skip-relief", action="store_true")
    ap.add_argument("--coast-clip", action="store_true",
                    help="NE1 땅 마스크로 해안을 자른다(옛 방식). 기본은 자르지 않는다: 지구본의 바다 덮개 타일"
                         "(tools/build_tiles.py)이 나라 면 위에서 해안선을 그린다(2026-12-08)")
    ap.add_argument("--relief-quality", type=int, default=82)
    ap.add_argument("--reuse-simplified", action="store_true",
                    help="reuse raw/work/02_simplified.geojson (skip normalize+simplify)")
    args = ap.parse_args()

    t0 = time.time()
    step_unzip()
    simplified = os.path.join(WORK, "02_simplified.geojson")
    if not (args.reuse_simplified and os.path.exists(simplified)):
        step_normalize(args.composites)
        step_simplify(args.interval)
    else:
        log("[2-3] reusing", os.path.relpath(simplified, ROOT))
    feats = read_json(simplified)["features"]
    coast = step_coast(simplified) if args.coast_clip else {}
    if not args.coast_clip:
        log("[3b] coast clip skipped (바다 덮개 타일이 해안을 그림)")
    kept = 0
    for f in feats:  # 바다에만 있던 조각(작은 섬 나라)은 자르지 않고 그대로 둔다
        g = coast.get(f["properties"].get("id"))
        if g: f["geometry"] = g
        else: kept += 1
    log("  coast clip: %d features, %d left as they were (no land under them)" % (len(feats), kept))
    for f in feats:  # mapshaper may emit null props as missing
        p = f["properties"]
        p["qid"] = p.get("qid") or None
        p["from"], p["to"] = int(p["from"]), int(p["to"])
    feats = [f for f in feats if f.get("geometry")]

    feats, _ = step_korea(feats, args.korea, args.korea_qid)

    log("[5] clean (round to %d decimals, parts<%gkm2, holes<%gkm2)" % (PRECISION, PART_MIN_KM2, HOLE_MIN_KM2))
    cleaned = []
    dropped = 0
    for f in feats:
        g = clean_geometry(f["geometry"])
        if g is None:
            dropped += 1
            continue
        f["geometry"] = g
        cleaned.append(f)
    # merge unchanged split pieces back together (compared after rounding) and assign ids
    feats = finalize_ids(cleaned)
    out = []
    for f in feats:
        p = f["properties"]
        out.append({"type": "Feature",
                    "properties": {"id": p["id"], "qid": p["qid"], "name": p["name"], "type": p["type"],
                                   "from": p["from"], "to": p["to"]},
                    "geometry": f["geometry"]})
    out.sort(key=lambda f: (f["properties"]["from"], f["properties"]["id"]))
    log("  features: %d (dropped empty: %d), vertices total: %d" % (
        len(out), dropped, sum(count_vertices(f["geometry"]) for f in out)))

    report = step_chunk(out)
    step_names(out, args.offline)
    if not args.skip_relief:
        step_relief(args.relief_quality)
    step_stats(out, report)
    log("done in %.0fs" % (time.time() - t0))


if __name__ == "__main__":
    main()
