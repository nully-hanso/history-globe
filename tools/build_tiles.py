#!/usr/bin/env python3
"""지구본 바다 덮개 타일을 만든다(바다는 불투명 파랑, 땅은 투명).

- 타일은 나라 면보다 조금 위에 떠서 바다 쪽으로 삐져나온 나라 면을 가린다. 그래서 해안선은 나라 자료가
  아니라 이 타일이 그린다(나라 면을 고운 해안선으로 자르면 자료가 47MB → 264MB로 늘어서 이렇게 함).
  땅 자리는 투명이라 아래의 나라 면, 나라가 없는 곳은 밑바탕 구(base.webp, 두 색)가 보인다.

- 원본: Natural Earth 1:10m 벡터(땅 ne_10m_land, 작은 섬 ne_10m_minor_islands, 호수 ne_10m_lakes).
  raw/ne10m/ 에 두거나 --src 로 폴더를 준다. 없으면 받는 방법을 알려 주고 멈춘다.
- 호수는 넓이 LAKE_MIN_KM2(기본 2000㎢) 이상인 자연 호수만 그린다. 저수지(Reservoir)는 뺀다(요즘 만든 것이고,
  작은 호수는 지구본에서 파란 얼룩으로만 보여서. 2026-12-08 사용자 요청). --lake-min 으로 바꾼다.
- 산·숲·고도 표현은 넣지 않는다(2026-12-08 사용자 결정). 해안선만 고운 선으로 그린다.
- 웹 메르카토르 z/x/y, 512px WebP(globe.gl 타일 엔진은 고도로 단계를 고르므로 512px이면 한 단계 더 선명).
- 2배로 그려 줄여서(안티에일리어싱) 해안선이 계단지지 않게 한다.
출력: data/tiles/{z}/{x}/{y}.webp, data/tiles/base.webp(밑바탕 정거원통), data/tiles/meta.json
쓰는 것: python3 -I tools/build_tiles.py [--max-zoom 6] [--src raw/ne10m]
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "tiles")
TILE = 512
SS = 2  # 슈퍼샘플 배율
SEA = (0x30, 0x88, 0xD2)  # 지금 장난감 지구본 바다의 중간값
LAND = (0xF3, 0xE9, 0xD2)  # 크림색 땅(옛 값)
# 밑바탕 구 그림 색: 디자인 체계(2026-12-09) 남색 바다·푸른 회색 땅. 덮개 타일은 SEA로 굽고 앱이 재질 색으로 #0F1B42까지 내린다(globe.js SEA_TINT).
BASE_SEA = (0x0F, 0x1B, 0x42)
BASE_LAND = (0x33, 0x40, 0x5F)
MAX_LAT = 85.0511287798
QUALITY = 82
BASE_W = 2048  # 밑바탕 구 그림 폭
BLOCK = 8  # 한 번에 그리는 타일 묶음(8×8): 큰 대륙 다각형을 타일마다 다시 그리지 않게
NE_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
FILES = ["ne_10m_land", "ne_10m_minor_islands", "ne_10m_lakes"]


LAKE_MIN_KM2 = 2000
R_KM = 6371.0


def ring_km2(r):
    """경위도 고리 넓이(㎢, 구면 근사)"""
    a = 0.0
    for i in range(len(r) - 1):
        x1, y1 = r[i][:2]
        x2, y2 = r[i + 1][:2]
        a += math.radians(x2 - x1) * (2 + math.sin(math.radians(y1)) + math.sin(math.radians(y2)))
    return abs(a * R_KM * R_KM / 2)


def features(src, name, lake_min):
    """원본 한 파일의 feature들. 호수는 큰 자연 호수만"""
    d = json.load(open(os.path.join(src, name + ".geojson"), encoding="utf-8"))
    for f in d["features"]:
        if "lakes" in name:
            pr = f.get("properties") or {}
            if pr.get("featurecla") == "Reservoir":
                continue
            km2 = sum(ring_km2(p[0]) - sum(ring_km2(h) for h in p[1:]) for p in polys(f["geometry"]))
            if km2 < lake_min:
                continue
        yield f


def log(*a):
    print(*a, flush=True)


def polys(geom):
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return geom["coordinates"]
    return []


def load(src, lake_min=LAKE_MIN_KM2):
    """[(kind, [ring ndarray(N,2) in unit merc], bbox, area)] kind: 'land' | 'lake'"""
    shapes = []
    for name in FILES:
        path = os.path.join(src, name + ".geojson")
        if not os.path.exists(path):
            sys.exit(f"없음: {path}\n받기: curl -o {path} {NE_URL}{name}.geojson")
        kind = "lake" if "lakes" in name else "land"
        for f in features(src, name, lake_min):
            for p in polys(f["geometry"]):
                rings = []
                for r in p:
                    a = np.array([c[:2] for c in r], dtype=np.float64)
                    lat = np.clip(a[:, 1], -MAX_LAT, MAX_LAT)
                    s = np.sin(np.radians(lat))
                    rings.append(np.column_stack(((a[:, 0] + 180.0) / 360.0,
                                                  0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi))))
                o = rings[0]
                bbox = (o[:, 0].min(), o[:, 1].min(), o[:, 0].max(), o[:, 1].max())
                shapes.append((kind, rings, bbox, (bbox[2] - bbox[0]) * (bbox[3] - bbox[1])))
    # 큰 것 먼저(호수 속 섬이 호수 위에 오도록), 호수는 땅 다음
    shapes.sort(key=lambda s: (s[0] == "lake", -s[3]))
    log(f"  모양 {len(shapes)}개, 꼭짓점 {sum(len(r) for s in shapes for r in s[1])}")
    return shapes


def render_base(src, w, lake_min=LAKE_MIN_KM2):
    """빈 타일 자리 밑에 깔 정거원통 그림(w×w/2). 타일이 오기 전·지운 직후에 검은 구멍 대신 보인다."""
    m = Image.new("L", (w * SS, w * SS // 2), 0)
    dr = ImageDraw.Draw(m)
    sx = w * SS / 360.0
    for name in FILES:
        kind = "lake" if "lakes" in name else "land"
        for f in features(src, name, lake_min):
            for p in polys(f["geometry"]):
                for i, r in enumerate(p):
                    if len(r) < 3:
                        continue
                    a = np.array([c[:2] for c in r], dtype=np.float64)
                    pts = np.column_stack(((a[:, 0] + 180.0) * sx, (90.0 - a[:, 1]) * sx)).ravel().tolist()
                    outer = i == 0
                    dr.polygon(pts, fill=(255 if kind == "land" else 0) if outer else (0 if kind == "land" else 255))
    m = m.resize((w, w // 2), Image.LANCZOS)
    # 땅을 약 4px(80km) 넓힌다: 나라 면과 고운 해안선 사이 틈(덮개 타일은 투명)이 바다색이 아니라 땅색으로 보이게.
    # 바다는 덮개 타일이 그리므로 이 그림의 바다는 타일이 오기 전에만 잠깐 보인다.
    m = m.filter(ImageFilter.MaxFilter(9))
    return Image.composite(Image.new("RGB", m.size, BASE_LAND), Image.new("RGB", m.size, BASE_SEA), m)


def render_block(shapes, z, bx, by, bn):
    """bn×bn 타일 묶음을 땅 마스크(L, 2배 크기)로 한 번에 그린다"""
    n = 2 ** z
    size = TILE * SS * bn
    x0, y0 = bx / n, by / n
    x1, y1 = (bx + bn) / n, (by + bn) / n
    scale = TILE * SS * n
    pad = 2 / scale
    m = Image.new("L", (size, size), 0)
    dr = ImageDraw.Draw(m)
    for kind, rings, b, _ in shapes:
        if b[2] < x0 - pad or b[0] > x1 + pad or b[3] < y0 - pad or b[1] > y1 + pad:
            continue
        for i, r in enumerate(rings):
            if len(r) < 3:
                continue
            outer = i == 0
            fill = (255 if kind == "land" else 0) if outer else (0 if kind == "land" else 255)
            pts = ((r - (x0, y0)) * scale).ravel().tolist()
            dr.polygon(pts, fill=fill)
    return m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-zoom", type=int, default=6)
    ap.add_argument("--base-only", action="store_true", help="밑바탕 그림(base.webp)만 다시 만든다")
    ap.add_argument("--src", default=os.path.join(ROOT, "raw", "ne10m"))
    ap.add_argument("--lake-min", type=float, default=LAKE_MIN_KM2, help="이보다 작은 호수(㎢)는 그리지 않는다")
    a = ap.parse_args()
    t0 = time.time()
    log("[1] 원본 읽기", a.src)
    shapes = load(a.src, a.lake_min)
    os.makedirs(OUT, exist_ok=True)
    same = {}  # 바다뿐·땅뿐 타일은 같은 바이트를 쓴다
    stats = []
    sea_img = Image.new("RGBA", (TILE, TILE), SEA + (255,))
    land_img = Image.new("RGBA", (TILE, TILE), SEA + (0,))  # 땅은 투명. 색 면은 바다색 하나로 두어 압축이 작다(alphaTest라 섞이지 않음)
    for z in ([] if a.base_only else range(a.max_zoom + 1)):
        n = 2 ** z
        bn = min(n, BLOCK)
        cnt = {"files": 0, "sea": 0, "land": 0, "coast": 0, "bytes": 0}
        for bx in range(0, n, bn):
            for by in range(0, n, bn):
                m = render_block(shapes, z, bx, by, bn)
                for dx in range(bn):
                    x = bx + dx
                    os.makedirs(os.path.join(OUT, str(z), str(x)), exist_ok=True)
                    for dy in range(bn):
                        y = by + dy
                        t = TILE * SS
                        tm = m.crop((dx * t, dy * t, (dx + 1) * t, (dy + 1) * t))
                        lo, hi = tm.getextrema()
                        path = os.path.join(OUT, str(z), str(x), f"{y}.webp")
                        if hi == 0 or lo == 255:
                            kind = "sea" if hi == 0 else "land"
                            if kind not in same:
                                (sea_img if kind == "sea" else land_img).save(path, "WEBP", quality=QUALITY, method=4,
                                                                              alpha_quality=100)
                                same[kind] = open(path, "rb").read()
                            else:
                                open(path, "wb").write(same[kind])
                            cnt[kind] += 1
                        else:
                            tm = tm.resize((TILE, TILE), Image.LANCZOS)
                            Image.composite(land_img, sea_img, tm).save(path, "WEBP", quality=QUALITY, method=4,
                                                                        alpha_quality=100)
                            cnt["coast"] += 1
                        cnt["files"] += 1
                        cnt["bytes"] += os.path.getsize(path)
        stats.append({"z": z, **cnt})
        log(f"  z{z}: {cnt['files']}장 (바다 {cnt['sea']}, 땅 {cnt['land']}, 해안 {cnt['coast']}) "
            f"{cnt['bytes'] / 1024 / 1024:.2f} MB  ({time.time() - t0:.0f}s)")
    if a.base_only:
        stats = json.load(open(os.path.join(OUT, "meta.json"), encoding="utf-8"))["stats"]
    base = render_base(a.src, BASE_W, a.lake_min)
    base.save(os.path.join(OUT, "base.webp"), "WEBP", quality=QUALITY, method=6)
    log(f"  base.webp {BASE_W}x{BASE_W // 2} {os.path.getsize(os.path.join(OUT, 'base.webp')) / 1024:.0f} KB")
    meta = {
        "source": "Natural Earth 1:10m (ne_10m_land, ne_10m_minor_islands, ne_10m_lakes)",
        "projection": "web-mercator", "tile": TILE, "minZoom": 0, "maxZoom": a.max_zoom,
        "lakes": f"자연 호수 {a.lake_min:g}㎢ 이상(저수지 빼고)",
        "base": "base.webp", "sea": "#%02X%02X%02X" % SEA, "land": "#%02X%02X%02X" % LAND, "stats": stats,
    }
    json.dump(meta, open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    tot = sum(s["bytes"] for s in stats)
    log(f"합계 {sum(s['files'] for s in stats)}장, {tot / 1024 / 1024:.1f} MB")


if __name__ == "__main__":
    main()
