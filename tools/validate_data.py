#!/usr/bin/env python3
"""Validate data/ produced by tools/build_data.py against CONTRACT.md.

    python3 -I tools/validate_data.py

Exit code 0 = OK (warnings allowed), 1 = errors found.
Checks:
  - manifest fields, chunk order/contiguity (no gaps, no overlap, year 0 skipped),
    first/last chunk = minYear/maxYear
  - every chunk file exists, is a FeatureCollection, size limit
  - every feature: required props with right types, type in POLITY/RELATION,
    qid null or "Q<digits>", from <= to, no year 0, within min/max year,
    feature overlaps its chunk's range, geometry Polygon/MultiPolygon with closed rings,
    coordinates with <= 2 decimals and inside lon/lat bounds
  - every feature active in a chunk's range is present in that chunk (completeness)
  - ids unique per (id) across the dataset with consistent properties
  - names.json: keys are QIDs, values non-empty strings
  - relief.webp: 4096x2048 (if Pillow is available)
"""

import json
import os
import re
import sys

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
DATA = os.path.join(ROOT, "data")

CHUNK_LIMIT = 1_500_000
QID_RE = re.compile(r"^Q[1-9][0-9]*$")

errors = []
warnings = []


def err(msg):
    errors.append(msg)


def warn(msg):
    warnings.append(msg)


def next_year(y):
    return 1 if y == -1 else y + 1


def decimals_ok(v):
    if isinstance(v, int):
        return True
    s = repr(v)
    if "e" in s or "E" in s:
        return False
    return len(s.split(".")[1]) <= 2 if "." in s else True


def check_geometry(fid, g, stats):
    if not isinstance(g, dict) or g.get("type") not in ("Polygon", "MultiPolygon"):
        err("%s: geometry must be Polygon/MultiPolygon" % fid)
        return
    polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    if not polys:
        err("%s: empty geometry" % fid)
    for poly in polys:
        if not poly:
            err("%s: empty polygon" % fid)
        for ring in poly:
            if len(ring) < 4:
                err("%s: ring with < 4 positions" % fid)
            elif ring[0] != ring[-1]:
                err("%s: ring not closed" % fid)
            for pt in ring:
                stats["vertices"] += 1
                if len(pt) != 2:
                    err("%s: position must be [lon,lat]" % fid)
                    return
                x, y = pt
                if not (-180.5 <= x <= 180.5 and -90 <= y <= 90):
                    err("%s: coordinate out of range %s" % (fid, pt))
                    return
                if not (decimals_ok(x) and decimals_ok(y)):
                    stats["precision_bad"] += 1


REGION_LIMIT = 60 * 1024


def check_regions():
    """Every quiz country needs app/regions/<iso>.json: < 60 KB, non-empty modern path, last stop 2024, sane stop count."""
    cpath = os.path.join(ROOT, "content", "quiz", "countries.json")
    if not os.path.exists(cpath):
        return
    n = 0
    for c in json.load(open(cpath, encoding="utf-8"))["countries"]:
        iso = c["iso"].lower()
        p = os.path.join(ROOT, "app", "regions", iso + ".json")
        if not os.path.exists(p):
            err("regions/%s.json missing" % iso)
            continue
        size = os.path.getsize(p)
        if size >= REGION_LIMIT:
            err("regions/%s.json is %.1f KB (limit 60)" % (iso, size / 1024))
        try:
            d = json.load(open(p, encoding="utf-8"))
        except ValueError as e:
            err("regions/%s.json invalid JSON: %s" % (iso, e))
            continue
        stops = d.get("stops")
        if not isinstance(d.get("modern"), str) or not d["modern"].strip():
            err("regions/%s.json: empty modern path" % iso)
        if not isinstance(stops, list) or not 3 <= len(stops) <= 14:
            err("regions/%s.json: odd stop count %s" % (iso, len(stops) if isinstance(stops, list) else stops))
        elif stops[-1].get("year") != 2024:
            err("regions/%s.json: last stop year is %s, expected 2024" % (iso, stops[-1].get("year")))
        n += 1
    print("regions: %d/%d country files checked" % (n, len(json.load(open(cpath, encoding="utf-8"))["countries"])))


def main():
    man_path = os.path.join(DATA, "manifest.json")
    if not os.path.exists(man_path):
        print("ERROR: data/manifest.json missing")
        return 1
    man = json.load(open(man_path, encoding="utf-8"))
    for k in ("dataset", "minYear", "maxYear", "chunks", "korea"):
        if k not in man:
            err("manifest: missing key %r" % k)
    mn, mx = man.get("minYear"), man.get("maxYear")
    chunks = man.get("chunks") or []
    if not chunks:
        err("manifest: no chunks")

    # --- contiguity
    prev_to = None
    for i, c in enumerate(chunks):
        a, b, fn = c.get("from"), c.get("to"), c.get("file")
        if not (isinstance(a, int) and isinstance(b, int) and isinstance(fn, str)):
            err("chunk %d: bad from/to/file" % i)
            continue
        if a == 0 or b == 0:
            err("chunk %d: uses year 0" % i)
        if a > b:
            err("chunk %d: from > to" % i)
        if i == 0 and a != mn:
            err("first chunk starts at %s, minYear is %s" % (a, mn))
        if prev_to is not None and a != next_year(prev_to):
            err("chunk %d (%s..%s) does not follow previous end %s" % (i, a, b, prev_to))
        prev_to = b
    if chunks and prev_to != mx:
        err("last chunk ends at %s, maxYear is %s" % (prev_to, mx))

    # --- chunk contents
    seen = {}
    stats = {"vertices": 0, "precision_bad": 0}
    total_bytes = 0
    per_chunk = []
    all_features = {}
    for c in chunks:
        path = os.path.join(DATA, c["file"])
        if not os.path.exists(path):
            err("missing chunk file %s" % c["file"])
            continue
        sz = os.path.getsize(path)
        total_bytes += sz
        if sz > CHUNK_LIMIT:
            err("%s: %d bytes > %d" % (c["file"], sz, CHUNK_LIMIT))
        try:
            doc = json.load(open(path, encoding="utf-8"))
        except Exception as e:  # noqa
            err("%s: invalid JSON (%s)" % (c["file"], e))
            continue
        if doc.get("type") != "FeatureCollection" or not isinstance(doc.get("features"), list):
            err("%s: not a FeatureCollection" % c["file"])
            continue
        ids_here = set()
        for f in doc["features"]:
            p = f.get("properties") or {}
            fid = "%s:%s" % (c["file"], p.get("id"))
            for k, t in (("id", str), ("name", str), ("type", str), ("from", int), ("to", int)):
                if not isinstance(p.get(k), t) or isinstance(p.get(k), bool):
                    err("%s: property %r missing or not %s" % (fid, k, t.__name__))
            if "qid" not in p:
                err("%s: property 'qid' missing" % fid)
            elif p["qid"] is not None and not (isinstance(p["qid"], str) and QID_RE.match(p["qid"])):
                err("%s: bad qid %r" % (fid, p["qid"]))
            if p.get("type") not in ("POLITY", "RELATION"):
                err("%s: bad type %r" % (fid, p.get("type")))
            a, b = p.get("from"), p.get("to")
            if isinstance(a, int) and isinstance(b, int):
                if a == 0 or b == 0:
                    err("%s: year 0" % fid)
                if a > b:
                    err("%s: from > to" % fid)
                if a < mn or b > mx:
                    err("%s: years outside min/max" % fid)
                if not (a <= c["to"] and b >= c["from"]):
                    err("%s: does not overlap its chunk %s..%s" % (fid, c["from"], c["to"]))
            if p.get("id") in ids_here:
                err("%s: duplicate id inside chunk" % fid)
            ids_here.add(p.get("id"))
            key = p.get("id")
            sig = (p.get("qid"), p.get("name"), p.get("type"), a, b)
            if key in seen and seen[key] != sig:
                err("%s: id reused with different properties" % fid)
            if key not in seen:
                check_geometry(fid, f.get("geometry"), stats)
                all_features[key] = (a, b)
            seen[key] = sig
        per_chunk.append((c, ids_here, sz))

    # --- completeness: every feature must be in every chunk it overlaps
    missing = 0
    for c, ids_here, _ in per_chunk:
        for key, (a, b) in all_features.items():
            if a <= c["to"] and b >= c["from"] and key not in ids_here:
                missing += 1
                if missing <= 10:
                    err("feature %s (%s..%s) missing from %s" % (key, a, b, c["file"]))
    if missing > 10:
        err("... %d features missing from overlapping chunks in total" % missing)
    if stats["precision_bad"]:
        warn("%d coordinates have more than 2 decimals" % stats["precision_bad"])

    # --- names
    names_path = os.path.join(DATA, "names.json")
    n_names = 0
    if os.path.exists(names_path):
        names = json.load(open(names_path, encoding="utf-8"))
        n_names = len(names)
        for k, v in names.items():
            if not QID_RE.match(k):
                err("names.json: bad key %r" % k)
            if not isinstance(v, str) or not v.strip():
                err("names.json: empty label for %s" % k)
        qids = {s[0] for s in seen.values() if s[0]}
        if qids:
            print("names.json: %d labels, covers %.1f%% of %d QIDs in chunks" % (
                n_names, 100.0 * len(qids & set(names)) / len(qids), len(qids)))
    else:
        warn("data/names.json missing")

    # --- relief
    relief = os.path.join(DATA, "relief.webp")
    if os.path.exists(relief):
        try:
            from PIL import Image
            with Image.open(relief) as im:
                if im.size != (4096, 2048):
                    err("relief.webp is %s, expected 4096x2048" % (im.size,))
                print("relief.webp: %s %s, %.1f KB" % (im.size, im.format, os.path.getsize(relief) / 1024))
        except ImportError:
            print("relief.webp: %.1f KB (Pillow missing, size not checked)" % (os.path.getsize(relief) / 1024))
    else:
        warn("data/relief.webp missing")

    # --- korea reference
    kpath = os.path.join(DATA, man.get("korea", "korea/korea.geojson"))
    if not os.path.exists(kpath):
        warn("manifest.korea -> %s does not exist yet (Korea teammate)" % os.path.relpath(kpath, ROOT))

    check_regions()

    # --- summary
    types = {}
    for s in seen.values():
        types[s[2]] = types.get(s[2], 0) + 1
    print("manifest: %s, %s..%s, %d chunks, %.2f MB total" % (
        man.get("dataset"), mn, mx, len(chunks), total_bytes / 1048576))
    if per_chunk:
        big = max(per_chunk, key=lambda t: t[2])
        print("largest chunk: %s %.1f KB" % (big[0]["file"], big[2] / 1024))
    print("unique features: %d %s, vertices (unique features): %d" % (len(seen), types, stats["vertices"]))
    for w in warnings:
        print("WARN:", w)
    for e in errors[:50]:
        print("ERROR:", e)
    if len(errors) > 50:
        print("... %d errors total" % len(errors))
    print("RESULT:", "OK" if not errors else "FAILED (%d errors)" % len(errors))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
