#!/usr/bin/env python3
"""나라 카드의 '그 시대 지도 조각' → data/nation_maps.json (카드 모아보기 cards.html이 쓴다).

    python3 -I tools/build_nation_maps.py          # 만들기
    python3 -I tools/build_nation_maps.py --check  # 지금 파일이 카드·지도와 맞는지만 본다(다르면 1)

나라 카드(qids)마다 그 나라가 있던 기간의 가운데 해에 지구본이 그리는 땅을 찾는다.
- 우리나라 옛 나라: data/korea/korea_globe.geojson(지구본 한국사 영토)을 먼저 본다.
- 그 밖: data/chunks/*.json(Cliopatria). 가운데 해에 없으면 기간 안에서 가장 넓은 때.
- 지금도 있는 나라(국기가 있거나 때가 '~ 현재')는 지도의 마지막 해, 곧 지금 땅으로 그린다.
땅 모양은 화면용으로 줄인다(더글러스-퍼커, 나라 크기에 맞춘 허용 오차, 소수 둘째 자리).
글자는 넣지 않는다. 화면은 지구본 바탕 그림(data/relief_toy.webp) 위에 이 땅을 칠한다.
"""
import json
import math
import os
import sys

sys.dont_write_bytecode = True
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(DATA, "nation_maps.json")
# 바다 건너 땅을 빼고 본토만 크게 보일 나라: 카드 id → (서, 남, 동, 북). 땅 조각의 가운데가 이 안에 있는 것만 남긴다
# 본토가 따로 나뉜 제국: 그 기간의 조각은 제국 QID로 읽는다. keep in sync with app/cardsdata.js SAME_AS
SAME_AS = [("Q29", "Q80702", 1492, 1898)]  # 스페인 왕국 → 스페인 제국(2026-12-24 사용자)


def same_as(qid, a, b):
    for q, to, x, y in SAME_AS:
        if q == qid and a <= y and b >= x:
            return to
    return qid


MAINLAND = {"n-france": (-6, 41, 10, 52)}  # 프랑스 본토와 코르시카(2026-12-24 사용자 결정)


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def span(card, tags):
    w = card.get("when") or {}
    ok = lambda y: isinstance(y, int) and y != 0  # noqa: E731
    a, b = w.get("from"), w.get("to")
    if ok(a) or ok(b):
        a = a if ok(a) else b
        b = b if ok(b) else a
        return (min(a, b), max(a, b))
    for t in card.get("tags") or []:
        e = tags.get(t) or {}
        if t.startswith("era:") and ok(e.get("from")) and ok(e.get("to")):
            return (e["from"], e["to"])
    return None


def is_today(card):
    return bool(card.get("iso")) or "현재" in ((card.get("when") or {}).get("text") or "")


def polys(geom):
    if not geom:
        return []
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return geom["coordinates"]
    return []


def ring_area(r):
    s = 0.0
    for i in range(len(r) - 1):
        s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
    return abs(s) / 2


def geom_area(geom):
    return sum(ring_area(p[0]) for p in polys(geom) if p)


def dp(points, tol):
    """더글러스-퍼커(되풀이 대신 쌓기)"""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = points[a]
        bx, by = points[b]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy)
        best, bi = -1.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / L if L else math.hypot(px - ax, py - ay)
            if d > best:
                best, bi = d, i
        if best > tol and bi > 0:
            keep[bi] = True
            stack.append((a, bi))
            stack.append((bi, b))
    return [p for p, k in zip(points, keep) if k]


def simplify(geoms, tol, min_area):
    rings = []
    for geom in geoms:
        for p in polys(geom):
            if not p or ring_area(p[0]) < min_area:
                continue
            r = dp([(x, y) for x, y in p[0]], tol)
            if len(r) >= 4:
                rings.append([[round(x, 2), round(y, 2)] for x, y in r])
    return rings


def bbox(rings):
    xs = [x for r in rings for x, _ in r]
    ys = [y for r in rings for _, y in r]
    w, e = min(xs), max(xs)
    # 날짜변경선을 걸치면(러시아·몽골 제국 등) 서경을 +360 해서 좁은 쪽을 쓴다
    xs2 = [x + 360 if x < 0 else x for x in xs]
    if max(xs2) - min(xs2) < e - w - 1:
        for r in rings:
            for pt in r:
                if pt[0] < 0:
                    pt[0] = round(pt[0] + 360, 2)
        w, e = min(xs2), max(xs2)
    return [round(w, 2), round(min(ys), 2), round(e, 2), round(max(ys), 2)]


def build():
    raw = load(os.path.join(DATA, "cards.json"))
    tags = raw.get("tags") or {}
    manifest = load(os.path.join(DATA, "manifest.json"))
    chunks = sorted(manifest["chunks"], key=lambda c: c["from"])
    korea = load(os.path.join(DATA, "korea", "korea_globe.geojson"))["features"]

    # qid → [(from, to, geom)] (Cliopatria 조각 모두 한 번만 읽는다)
    want = set()
    nations = [c for c in raw["cards"] if c.get("type") == "nation" and c.get("qids")]
    for c in nations:
        want.update(c["qids"])
    clio = {}
    seen = set()  # 같은 땅이 여러 조각 파일에 거듭 들어 있다. 겹쳐 담으면 화면(evenodd)에서 칠이 지워진다
    for ch in chunks:
        for f in load(os.path.join(DATA, ch["file"]))["features"]:
            p = f.get("properties") or {}
            q = same_as(p.get("qid"), p.get("from"), p.get("to"))
            if q in want and p.get("type", "POLITY") == "POLITY" and p["id"] not in seen:
                seen.add(p["id"])
                clio.setdefault(q, []).append((p["from"], p["to"], f["geometry"]))
    kor = {}
    for f in korea:
        p = f.get("properties") or {}
        if p.get("qid") in want:
            kor.setdefault(p["qid"], []).append((p["from"], p["to"], f["geometry"]))

    out = {}
    for c in sorted(nations, key=lambda c: c["id"]):
        sp = span(c, tags)
        mid = round((sp[0] + sp[1]) / 2) if sp else None
        if mid == 0:
            mid = 1
        if is_today(c):
            mid = manifest["maxYear"]
        pick = None
        for src in (kor, clio):
            cands = [x for q in c["qids"] for x in src.get(q, [])]
            if not cands:
                continue
            if mid is not None:
                at = [x for x in cands if x[0] <= mid <= x[1]]
                if at:
                    pick = (mid, [x[2] for x in at])
                    break
            inside = [x for x in cands if sp and x[1] >= sp[0] and x[0] <= sp[1]] or cands
            best = max(inside, key=lambda x: geom_area(x[2]))
            y = min(max(mid if mid is not None else best[0], best[0]), best[1])
            pick = (y, [x[2] for x in inside if x[0] <= y <= x[1]] or [best[2]])
            break
        if not pick:
            continue
        year, geoms = pick
        area = sum(geom_area(g) for g in geoms)
        size = math.sqrt(max(area, 1e-6))
        rings = simplify(geoms, tol=max(0.03, size * 0.01), min_area=area * 0.002)
        box = MAINLAND.get(c["id"])
        if box:
            rings = [r for r in rings if box[0] <= sum(x for x, _ in r) / len(r) <= box[2] and box[1] <= sum(y for _, y in r) / len(r) <= box[3]]
        if not rings:
            continue
        out[c["id"]] = {"year": year, "bbox": bbox(rings), "rings": rings}
    return {"note": "tools/build_nation_maps.py가 만든다. 손으로 고치지 말 것.", "maps": out}


def main():
    data = build()
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        old = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
        if old != text:
            print("data/nation_maps.json이 카드·지도와 다릅니다. python3 -I tools/build_nation_maps.py를 돌려 주세요.")
            sys.exit(1)
        print(f"나라 지도 조각 {len(data['maps'])}개: 맞음")
        return
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    print(f"나라 지도 조각 {len(data['maps'])}개 → {os.path.relpath(OUT, ROOT)} ({len(text) // 1024} KB)")


if __name__ == "__main__":
    main()
