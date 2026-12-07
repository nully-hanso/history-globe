#!/usr/bin/env python3
"""나라 카드용 '이 땅이 시대에 따라 어떻게 바뀌었나' 작은 지도 데이터를 미리 계산한다.

입력  data/manifest.json + data/chunks/*.json (Cliopatria), data/korea/korea.geojson,
      data/names.json, content/name_overrides.json, content/descriptions.json,
      content/quiz/countries.json
출력  app/regions/<iso 소문자>.json, app/regions/index.json

쓰는 법
  python3 tools/build_regions.py                 # 54개 나라 전부
  python3 tools/build_regions.py --iso KR,EG     # 일부만
  python3 tools/build_regions.py --iso JO --out /tmp/x   # 목록에 없는 요르단은 EXTRA 로 시험용
  python3 tools/build_regions.py --cache /tmp/c.pkl      # 1차 계산(점유율) 결과를 저장·재사용

방법 (shapely 없이 numpy 만 쓴다)
  1) 2024년 조각에서 수도를 덮는 나라 = '지금 나라'. 본토 조각들로 상자(bbox)를 정한다.
  2) 후보 해(1700년까지 50년, 이후 25년 간격 + 2024)마다 각 나라가 '지금 나라' 안쪽을 얼마나 덮는지
     격자(160x120)에 칠해 센다. 가장 많이 덮는 나라가 그 해의 주인공.
  3) 주인공이 바뀌는 첫 해들을 8~10개 고르고, 그 해의 모양을 상자로 자르고 단순화해 SVG 경로로 쓴다.
색은 app/colors.js 의 장난감 지구본 팔레트와 같은 해시(FNV-1a, QID 우선)를 쓴다.
SVG 경로는 fill-rule="evenodd" 로 칠해야 구멍이 맞다.
"""
import argparse
import json
import math
import os
import pickle
import re
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
OUT_DEFAULT = ROOT / 'app' / 'regions'

VB_W = 400
GRID = 2.5            # 점유율 격자 한 칸(px)
PAD = 0.30            # 나라 상자 양옆 여백(변의 30%)
SNAP = 0.25           # 그리기 전 점 솎기(px)
NOTE_EMPTY = '이때는 기록에 남은 나라가 없어요'
NOW = 2024

# 수도 (위도, 경도): 널리 확립된 값
CAPITALS = {
    'KR': (37.57, 126.98), 'JP': (35.68, 139.69), 'CN': (39.90, 116.40), 'MN': (47.92, 106.92),
    'VN': (21.03, 105.85), 'TH': (13.76, 100.50), 'PH': (14.60, 120.98), 'ID': (-6.21, 106.85),
    'MY': (3.14, 101.69), 'IN': (28.61, 77.21), 'PK': (33.69, 73.05), 'NP': (27.72, 85.32),
    'IR': (35.69, 51.39), 'IQ': (33.31, 44.36), 'SA': (24.71, 46.68), 'TR': (39.93, 32.86),
    'KZ': (51.17, 71.43), 'GB': (51.51, -0.13), 'FR': (48.86, 2.35), 'DE': (52.52, 13.40),
    'IT': (41.90, 12.50), 'ES': (40.42, -3.70), 'PT': (38.72, -9.14), 'GR': (37.98, 23.73),
    'RU': (55.76, 37.62), 'UA': (50.45, 30.52), 'PL': (52.23, 21.01), 'CZ': (50.08, 14.44),
    'HU': (47.50, 19.04), 'AT': (48.21, 16.37), 'BE': (50.85, 4.35), 'NL': (52.37, 4.90),
    'DK': (55.68, 12.57), 'SE': (59.33, 18.07), 'NO': (59.91, 10.75), 'FI': (60.17, 24.94),
    'IE': (53.35, -6.26), 'EG': (30.04, 31.24), 'MA': (34.02, -6.84), 'KE': (-1.29, 36.82),
    'ET': (9.03, 38.74), 'NG': (9.08, 7.40), 'GH': (5.60, -0.19), 'US': (38.91, -77.04),
    'CA': (45.42, -75.70), 'MX': (19.43, -99.13), 'CU': (23.11, -82.37), 'BR': (-15.79, -47.88),
    'AR': (-34.60, -58.38), 'CL': (-33.45, -70.67), 'PE': (-12.05, -77.04), 'CO': (4.71, -74.07),
    'AU': (-35.28, 149.13), 'NZ': (-41.29, 174.78),
}
# 퀴즈 목록에 없지만 시험 삼아 돌려 볼 수 있는 나라 (--iso 로 직접 지정할 때만)
EXTRA = {'JO': ('요르단', (31.95, 35.93))}

# 본토 상자를 자동으로 못 맞추는 나라는 손으로 [서, 남, 동, 북]
CORE_OVERRIDE = {
    'NO': [4.3, 57.8, 31.5, 71.3],   # 스발바르 제외
}

PALETTE_HEX = ['#FF8A80', '#FFB74D', '#FFE066', '#AEEA7F', '#5FD3B5', '#64C3F5',
               '#8E9CFF', '#C59BFF', '#FF9AD5', '#F4A988', '#9ED8C3', '#D6C2FF']
NP = len(PALETTE_HEX)
STEP = 5
QID_RE = re.compile(r'^Q\d+$')


# ---------------------------------------------------------------- 이름·색
def hash32(s):
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


class Namer:
    """app/data.js 의 resolveName 과 같은 순서: 보이는 설명 → 고침표(QID) → 고침표(name:영어) → 한국사 → names.json → 영어"""

    def __init__(self):
        self.names = json.load(open(DATA / 'names.json', encoding='utf-8'))
        raw = json.load(open(ROOT / 'content' / 'name_overrides.json', encoding='utf-8'))
        self.ov = {}
        for k, v in raw.items():
            if not isinstance(v, str) or not v.strip() or len(v.strip()) > 80:
                continue
            if QID_RE.match(k):
                self.ov[k] = v.strip()
            elif k.startswith('name:') and len(k) > 5:
                self.ov['name:' + k[5:].strip()] = v.strip()
        self.cur = {}
        for d in json.load(open(ROOT / 'content' / 'descriptions.json', encoding='utf-8')):
            if d.get('reviewed') is True and isinstance(d.get('name_ko'), str) and d['name_ko'].strip():
                self.cur[d['qid']] = d['name_ko']

    def __call__(self, rec):
        qid, en, ko = rec['qid'], rec['name'], rec.get('name_ko')
        if qid and qid in self.cur:
            return self.cur[qid]
        if qid and qid in self.ov:
            return self.ov[qid]
        if en and en.strip() and ('name:' + en.strip()) in self.ov:
            return self.ov['name:' + en.strip()]
        if ko and ko.strip():
            return ko
        if qid and self.names.get(qid, '').strip():
            return self.names[qid]
        if en and en.strip():
            return en
        return '이름 모를 나라'


def pick_colors(shapes):
    """shapes: 넓은 순서의 [{key, bbox}]. 자기 칸이 이웃과 겹치면 정해진 순서로 다음 칸."""
    used_by = []
    out = []
    for s in shapes:
        bx = s['bbox']
        used = set()
        for ob, idx in used_by:
            if bx[0] - 3 <= ob[2] and ob[0] <= bx[2] + 3 and bx[1] - 3 <= ob[3] and ob[1] <= bx[3] + 3:
                used.add(idx)
        own = hash32(s['key']) % NP
        idx = own
        for k in range(NP):
            if idx not in used:
                break
            idx = (own + (k + 1) * STEP) % NP
        if idx in used:
            idx = own
        used_by.append((bx, idx))
        out.append(PALETTE_HEX[idx])
    return out


# ---------------------------------------------------------------- 기하
def ring_area(a):
    x, y = a[:, 0], a[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def to_ring(coords):
    a = np.asarray(coords, dtype=np.float64)[:, :2]
    if len(a) > 1 and a[0, 0] == a[-1, 0] and a[0, 1] == a[-1, 1]:
        a = a[:-1]
    return a


def feature_polys(geom):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    out = []
    for p in polys:
        rings = [to_ring(r) for r in p if len(r) >= 4]
        if rings:
            out.append(rings)
    return out


def pip(rings, x, y):
    inside = False
    for r in rings:
        x1, y1 = r[:, 0], r[:, 1]
        x2, y2 = np.roll(x1, -1), np.roll(y1, -1)
        cond = (y1 > y) != (y2 > y)
        with np.errstate(divide='ignore', invalid='ignore'):
            xi = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
        if np.count_nonzero(cond & (x < xi)) % 2 == 1:
            inside = not inside
    return inside


def fill_mask(rings, nx, ny, cell):
    """짝홀 규칙으로 칸 중심이 안쪽인 칸을 True 로. rings: px 좌표 (n,2) 배열 목록"""
    parts = []
    for r in rings:
        if len(r) < 3:
            continue
        b = np.roll(r, -1, axis=0)
        parts.append(np.column_stack([r[:, 0], r[:, 1], b[:, 0], b[:, 1]]))
    if not parts:
        return np.zeros((ny, nx), dtype=bool)
    e = np.concatenate(parts)
    e = e[e[:, 1] != e[:, 3]]
    if len(e) == 0:
        return np.zeros((ny, nx), dtype=bool)
    x1, y1, x2, y2 = e[:, 0], e[:, 1], e[:, 2], e[:, 3]
    lo, hi = np.minimum(y1, y2), np.maximum(y1, y2)
    j0 = np.maximum(np.ceil(lo / cell - 0.5).astype(int), 0)
    j1 = np.minimum(np.ceil(hi / cell - 0.5).astype(int) - 1, ny - 1)
    cnt = np.maximum(j1 - j0 + 1, 0)
    total = int(cnt.sum())
    if total == 0:
        return np.zeros((ny, nx), dtype=bool)
    idx = np.repeat(np.arange(len(cnt)), cnt)
    offs = np.arange(total) - np.repeat(np.cumsum(cnt) - cnt, cnt)
    j = j0[idx] + offs
    yc = (j + 0.5) * cell
    x = x1[idx] + (yc - y1[idx]) * (x2[idx] - x1[idx]) / (y2[idx] - y1[idx])
    order = np.lexsort((x, j))
    j, x = j[order], x[order]
    # 한 줄 안의 순번이 짝수인 교차점이 시작, 바로 다음이 끝
    first = np.r_[True, j[1:] != j[:-1]]
    gstart = np.maximum.accumulate(np.where(first, np.arange(len(j)), 0))
    rank = np.arange(len(j)) - gstart
    k = np.nonzero((rank % 2 == 0))[0]
    k = k[k + 1 < len(j)]
    k = k[j[k + 1] == j[k]]
    row = j[k]
    c0 = np.maximum(np.ceil(x[k] / cell - 0.5).astype(int), 0)
    c1 = np.minimum(np.ceil(x[k + 1] / cell - 0.5).astype(int) - 1, nx - 1)
    ok = c1 >= c0
    diff = np.zeros((ny, nx + 1), dtype=np.int32)
    np.add.at(diff, (row[ok], c0[ok]), 1)
    np.add.at(diff, (row[ok], c1[ok] + 1), -1)
    return np.cumsum(diff, axis=1)[:, :nx] > 0


def snap_ring(a):
    """px 링의 가까운 점 솎기"""
    q = np.round(a / SNAP)
    keep = np.r_[True, np.any(q[1:] != q[:-1], axis=1)]
    a = a[keep]
    if len(a) > 1 and np.all(np.round(a[0] / SNAP) == np.round(a[-1] / SNAP)):
        a = a[:-1]
    return a


def clip_ring(pts, w, h):
    """Sutherland-Hodgman: 사각형 [0,w]x[0,h] 로 자르기"""
    def clip(pts, inside, inter):
        out = []
        if not pts:
            return out
        prev = pts[-1]
        pin = inside(prev)
        for cur in pts:
            cin = inside(cur)
            if cin:
                if not pin:
                    out.append(inter(prev, cur))
                out.append(cur)
            elif pin:
                out.append(inter(prev, cur))
            prev, pin = cur, cin
        return out

    def ix(xc):
        return lambda p, q: (xc, p[1] + (q[1] - p[1]) * (xc - p[0]) / (q[0] - p[0]))

    def iy(yc):
        return lambda p, q: (p[0] + (q[0] - p[0]) * (yc - p[1]) / (q[1] - p[1]), yc)

    pts = [tuple(p) for p in pts]
    pts = clip(pts, lambda p: p[0] >= 0, ix(0))
    pts = clip(pts, lambda p: p[0] <= w, ix(w))
    pts = clip(pts, lambda p: p[1] >= 0, iy(0))
    pts = clip(pts, lambda p: p[1] <= h, iy(h))
    return np.array(pts, dtype=np.float64) if len(pts) >= 3 else None


def dp_open(pts, tol):
    n = len(pts)
    if n <= 2:
        return pts
    keep = np.zeros(n, dtype=bool)
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = pts[i], pts[j]
        seg = pts[i + 1:j]
        d = b - a
        L = math.hypot(d[0], d[1])
        if L == 0:
            dist = np.hypot(seg[:, 0] - a[0], seg[:, 1] - a[1])
        else:
            dist = np.abs(d[0] * (seg[:, 1] - a[1]) - d[1] * (seg[:, 0] - a[0])) / L
        m = int(np.argmax(dist))
        if dist[m] > tol:
            k = i + 1 + m
            keep[k] = True
            stack.append((i, k))
            stack.append((k, j))
    return pts[keep]


def simplify_ring(a, tol):
    if len(a) <= 4:
        return a
    far = int(np.argmax(np.hypot(a[:, 0] - a[0, 0], a[:, 1] - a[0, 1])))
    if far == 0:
        return a
    A = dp_open(a[:far + 1], tol)
    B = dp_open(np.vstack([a[far:], a[:1]]), tol)
    return np.vstack([A[:-1], B[:-1]])


def fmt(v):
    s = ('%.1f' % v)
    if s.endswith('.0'):
        s = s[:-2]
    if s == '-0':
        s = '0'
    return s


def path_d(rings):
    """링 목록 → SVG 경로. 첫 링은 절대, 나머지는 앞 링 시작점 기준 상대(m), 꼭짓점은 소수 1자리 반올림 값의 차이."""
    out = []
    origin = None
    for r in rings:
        q = np.round(r * 10).astype(np.int64)
        # 같은 점이 이어지면 뺀다
        keep = np.r_[True, np.any(q[1:] != q[:-1], axis=1)]
        q = q[keep]
        if len(q) < 3:
            continue
        if origin is None:
            out.append('M%s %s' % (fmt(q[0, 0] / 10), fmt(q[0, 1] / 10)))
        else:
            out.append('m%s %s' % (fmt((q[0, 0] - origin[0]) / 10), fmt((q[0, 1] - origin[1]) / 10)))
        origin = q[0]
        dq = np.diff(q, axis=0)
        out.append(' '.join('%s %s' % (fmt(a / 10), fmt(b / 10)) for a, b in dq))
        out.append('z')
    # 'M..' 뒤 좌표는 암묵적 L, 'm..' 뒤 좌표는 암묵적 l(상대)이라 상대 좌표 차이로 쓴다.
    return ''.join(s if s[0] in 'Mmz' else ('l' + s) for s in out).replace('M', 'M', 1)


# ---------------------------------------------------------------- 자료 읽기
RAW_CLIO = ROOT / 'raw' / 'cliopatria' / 'extracted' / 'cliopatria.geojson'
# data/chunks 에서 본토 조각이 통째로 빠진 나라(섬 3개만 남음): 원본 Cliopatria 에서 모양을 되살린다.
RAW_PATCH_QIDS = {'Q668': 1947}   # 인도: 1947년부터


class Chunks:
    patch = {}

    def __init__(self, need_patch=False):
        if need_patch and RAW_CLIO.exists():
            d = json.load(open(RAW_CLIO, encoding='utf-8'))
            for f in d['features']:
                p = f['properties']
                q = p.get('Wikidata')
                if q in RAW_PATCH_QIDS and p.get('FromYear', 0) >= RAW_PATCH_QIDS[q] and f.get('geometry'):
                    Chunks.patch[(q, p['FromYear'], p['ToYear'])] = f['geometry']
            del d
        m = json.load(open(DATA / 'manifest.json', encoding='utf-8'))
        self.list = m['chunks']
        kg = json.load(open(DATA / 'korea' / 'korea.geojson', encoding='utf-8'))
        self.korea = [self.make(f, True) for f in kg['features']]
        self.korea = [r for r in self.korea if r]

    def index_of(self, year):
        for i, c in enumerate(self.list):
            if c['from'] <= year <= c['to']:
                return i
        return -1

    @staticmethod
    def make(f, is_korea=False):
        p = f.get('properties') or {}
        if not f.get('geometry') or (not is_korea and p.get('type') == 'RELATION'):
            return None
        qid = p.get('qid') if isinstance(p.get('qid'), str) and QID_RE.match(p.get('qid')) else None
        rid = str(p.get('id'))
        if qid and (qid, p.get('from'), p.get('to')) in Chunks.patch:
            f = dict(f, geometry=Chunks.patch[(qid, p['from'], p['to'])])
        return {
            'id': ('korea:' + rid) if is_korea else rid, 'qid': qid, 'name': p.get('name') or '',
            'name_ko': p.get('name_ko') if is_korea else None,
            'key': qid or ('korea:' + rid if is_korea else rid),
            'from': p['from'], 'to': p['to'], 'geom': f['geometry'], 'polys': None, 'bb': None,
        }

    def load(self, i):
        d = json.load(open(DATA / self.list[i]['file'], encoding='utf-8'))
        recs = [self.make(f) for f in d['features']]
        return [r for r in recs if r]

    def alive(self, feats, year):
        """그해 보이는 나라: 한국사 오버레이가 먼저, 같은 QID 의 Cliopatria 조각은 뺀다(app/data.js visibleAt 과 같다)"""
        kor = [k for k in self.korea if k['from'] <= year <= k['to']]
        kq = {k['qid'] for k in kor if k['qid']}
        out = kor[:]
        for r in feats:
            if r['from'] <= year <= r['to'] and not (r['qid'] and r['qid'] in kq):
                out.append(r)
        return out


def polys_of(rec):
    if rec['polys'] is None:
        rec['polys'] = feature_polys(rec['geom'])
        xs = np.concatenate([r[:, 0] for p in rec['polys'] for r in p[:1]])
        ys = np.concatenate([r[:, 1] for p in rec['polys'] for r in p[:1]])
        rec['bb'] = (xs.min(), ys.min(), xs.max(), ys.max())
    return rec['polys']


# ---------------------------------------------------------------- 나라 틀
class Frame:
    """한 나라의 상자·투영"""

    def __init__(self, iso, name_ko, cap, core_polys_bbox):
        self.iso, self.name_ko, self.cap = iso, name_ko, cap
        x0, y0, x1, y1 = core_polys_bbox
        cw, ch = x1 - x0, y1 - y0
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        c = math.cos(math.radians(max(-80, min(80, cy))))
        # 여백은 30%에서 시작해, 지구 가장자리(위도 ±84, 경도 ±180)를 넘어 나라가 잘리면 줄인다
        for pad in (PAD, 0.2, 0.12, 0.06, 0.02, 0.0):
            w = max(cw * (1 + 2 * pad), 8.0)
            h = max(ch * (1 + 2 * pad), 6.0)
            w0, h0 = w, h
            if w * c / h < 4 / 3:
                w = 4 / 3 * h / c
            else:
                h = w * c * 3 / 4
            lat0 = max(-84.0, min(84.0 - h, cy - h / 2))
            lng0 = max(-180.0, min(180.0 - w, cx - w / 2))
            mx, my = 0.5 * pad * cw, 0.5 * pad * ch   # 세계 가장자리에 붙은 쪽이 아니면 여백이 남아 있어야 한다
            ok = (h <= 168 and w <= 360
                  and (x0 - lng0 >= mx or lng0 <= -179.99) and (lng0 + w - x1 >= mx or lng0 + w >= 179.99)
                  and (y0 - lat0 >= my or lat0 <= -83.99) and (lat0 + h - y1 >= my or lat0 + h >= 83.99))
            clamped = abs(lat0 - (cy - h / 2)) > 1e-6 or abs(lng0 - (cx - w / 2)) > 1e-6
            if clamped and (w > 1.5 * w0 or h > 1.5 * h0):
                ok = False   # 세계 가장자리에 막혀 비율만 맞추려고 하늘만 늘어나는 경우
            if ok:
                break
        h = min(h, 168.0)
        w = min(w, 360.0)
        self.bbox = [lng0, lat0, lng0 + w, lat0 + h]
        self.w, self.h = w, h
        self.c = math.cos(math.radians(lat0 + h / 2))
        ratio = w * self.c / h
        self.vh = int(round(max(200, min(520, VB_W / ratio))))
        self.nx = int(round(VB_W / GRID))
        self.ny = int(round(self.vh / GRID))
        self.core = core_polys_bbox
        self.modern_mask = None

    def px(self, a):
        out = np.empty_like(a)
        out[:, 0] = (a[:, 0] - self.bbox[0]) / self.w * VB_W
        out[:, 1] = (self.bbox[3] - a[:, 1]) / self.h * self.vh
        return out

    def overlaps(self, bb):
        b = self.bbox
        return not (bb[2] < b[0] or bb[0] > b[2] or bb[3] < b[1] or bb[1] > b[3])


def px_polys(rec, fr):
    """feature → 이 나라 px 좌표의 [[링,…],…] (점 솎은 것). 상자 밖 조각은 뺀다."""
    out = []
    b = fr.bbox
    for p in polys_of(rec):
        ex = p[0]
        if ex[:, 0].max() < b[0] or ex[:, 0].min() > b[2] or ex[:, 1].max() < b[1] or ex[:, 1].min() > b[3]:
            continue
        rings = []
        for r in p:
            s = snap_ring(fr.px(r))
            if len(s) >= 3:
                rings.append(s)
        if rings:
            out.append(rings)
    return out


def polys_area(pp):
    return sum(abs(ring_area(p[0])) for p in pp)


# ---------------------------------------------------------------- 1) 지금 나라와 상자
def find_modern(chunks, countries):
    i = chunks.index_of(NOW)
    feats = chunks.alive(chunks.load(i), NOW)
    feats = [r for r in feats if not r['id'].startswith('korea:')]  # 지금 나라는 Cliopatria 2024 조각에서
    frames = {}
    for iso, (name, cap) in countries.items():
        lat, lng = cap
        hit = None
        for r in feats:
            polys_of(r)
            bb = r['bb']
            if not (bb[0] <= lng <= bb[2] and bb[1] <= lat <= bb[3]):
                continue
            for pi, p in enumerate(r['polys']):
                if pip(p, lng, lat):
                    a = abs(ring_area(p[0]))
                    if hit is None or a < hit[2]:
                        hit = (r, pi, a)
        if hit is None:  # 수도가 어느 조각에도 안 들면 가장 가까운 꼭짓점
            best = None
            for r in feats:
                polys_of(r)
                for pi, p in enumerate(r['polys']):
                    d = float(np.min(np.hypot(p[0][:, 0] - lng, p[0][:, 1] - lat)))
                    if best is None or d < best[0]:
                        best = (d, r, pi)
            hit = (best[1], best[2], 0)
            print('  [경고] %s: 수도가 2024 나라 안에 없어 가장 가까운 %s 로 정함' % (iso, best[1]['name']), file=sys.stderr)
        r, seed, _ = hit
        parts = r['polys']
        areas = [abs(ring_area(p[0])) for p in parts]
        tot = sum(areas) or 1.0

        def bbox_of(p):
            e = p[0]
            return [e[:, 0].min(), e[:, 1].min(), e[:, 0].max(), e[:, 1].max()]

        cur = bbox_of(parts[seed])
        chosen = {seed}
        changed = True
        while changed:
            changed = False
            for k in sorted(range(len(parts)), key=lambda k: -areas[k]):
                if k in chosen or areas[k] < 0.005 * tot:
                    continue
                pb = bbox_of(parts[k])
                gx = max(0.0, pb[0] - cur[2], cur[0] - pb[2])
                gy = max(0.0, pb[1] - cur[3], cur[1] - pb[3])
                thr = 0.15 * max(cur[2] - cur[0], cur[3] - cur[1]) + 3.0
                merged = [min(cur[0], pb[0]), min(cur[1], pb[1]), max(cur[2], pb[2]), max(cur[3], pb[3])]
                if math.hypot(gx, gy) <= thr and merged[2] - merged[0] <= 70 and merged[3] - merged[1] <= 45:
                    cur = merged
                    chosen.add(k)
                    changed = True
        if iso in CORE_OVERRIDE:
            cur = CORE_OVERRIDE[iso]
        fr = Frame(iso, name, cap, cur)
        fr.modern_key = r['key']
        fr.modern_name = r['name']
        fr.modern_rec = r
        frames[iso] = fr
    # 지금 나라 격자 마스크 + 윤곽
    for fr in frames.values():
        pp = px_polys(fr.modern_rec, fr)
        fr.modern_pp = pp
        rings = [r for p in pp for r in p]
        fr.modern_mask = fill_mask(rings, fr.nx, fr.ny, GRID)
        fr.modern_n = int(fr.modern_mask.sum())
    return frames


# ---------------------------------------------------------------- 2) 해마다 점유율 / 모양
def candidate_years():
    ys = list(range(-3400, 1700, 50)) + list(range(1700, 2000, 25)) + [2000, NOW]
    return ys


def shares_at(frame, alive):
    """그해 각 나라가 '지금 나라' 안을 덮는 비율 {key: 0..1}. 작은(위에 그려지는) 나라가 이긴다."""
    own = np.full((frame.ny, frame.nx), -1, dtype=np.int32)
    items = []
    for rec in alive:
        polys_of(rec)
        if not frame.overlaps(rec['bb']):
            continue
        pp = px_polys(rec, frame)
        if not pp:
            continue
        items.append((polys_area(pp), rec, pp))
    items.sort(key=lambda t: -t[0])
    keys = []
    for n, (a, rec, pp) in enumerate(items):
        m = fill_mask([r for p in pp for r in p], frame.nx, frame.ny, GRID)
        own[m] = n
        keys.append(rec['key'])
    res = {}
    mm = frame.modern_mask
    if frame.modern_n == 0:
        return res
    vals = own[mm]
    for n, k in enumerate(keys):
        cnt = int(np.count_nonzero(vals == n))
        if cnt:
            res[k] = res.get(k, 0) + cnt / frame.modern_n
    return res


def shapes_at(frame, alive, namer):
    """그해 상자 안 나라들: [{key,name_ko,rings(px, 잘린 것),area,bbox}] 넓은 순서"""
    items = []
    box_area = VB_W * frame.vh
    for rec in alive:
        polys_of(rec)
        if not frame.overlaps(rec['bb']):
            continue
        pp = px_polys(rec, frame)
        if not pp:
            continue
        rings_out = []
        area = 0.0
        biggest = (0.0, None)
        for p in pp:
            ex = clip_ring(p[0], VB_W, frame.vh) if not _inside(p[0], frame) else p[0]
            if ex is None:
                continue
            ea = abs(ring_area(ex))
            if ea <= 0:
                continue
            group = [(ea, ex)]
            sub = 0.0
            for hole in p[1:]:
                hr = clip_ring(hole, VB_W, frame.vh) if not _inside(hole, frame) else hole
                if hr is None:
                    continue
                ha = abs(ring_area(hr))
                if ha >= 0.002 * box_area:
                    group.append((ha, hr))
                    sub += ha
            area += ea - sub
            if ea > biggest[0]:
                biggest = (ea, ex)
            if ea >= 0.005 * box_area:
                rings_out.extend(g[1] for g in group)
        items.append({'rec': rec, 'rings': rings_out, 'area': area, 'biggest': biggest[1], 'big_area': biggest[0]})
    # 같은 key 합치기
    merged = {}
    for it in items:
        k = it['rec']['key']
        if k in merged:
            m = merged[k]
            m['rings'] += it['rings']
            m['area'] += it['area']
            if it['big_area'] > m['big_area']:
                m['big_area'], m['biggest'] = it['big_area'], it['biggest']
        else:
            merged[k] = {'key': k, 'rec': it['rec'], 'rings': list(it['rings']), 'area': it['area'],
                         'big_area': it['big_area'], 'biggest': it['biggest']}
    out = list(merged.values())
    out.sort(key=lambda m: -m['area'])
    for m in out:
        m['name_ko'] = namer(m['rec'])
    return out


def _inside(a, frame):
    return a[:, 0].min() >= 0 and a[:, 0].max() <= VB_W and a[:, 1].min() >= 0 and a[:, 1].max() <= frame.vh


# ---------------------------------------------------------------- 3) 장면 고르기
def year_label(y):
    if y >= NOW:
        return '지금'
    if y < 0:
        return '기원전 %d년쯤' % (-y)
    if y < 1000:
        return '서기 %d년쯤' % y
    return '%d년쯤' % y


def dominant(share, min_cover=0.08):
    if not share:
        return None
    k = max(share, key=lambda k: share[k])
    if sum(share.values()) < min_cover:
        return None
    return k


def choose_stops(years, dom, lo=8, hi=10):
    """주인공이 바뀌는 첫 해를 모으고, 너무 많으면 짧은 것부터 합치고, 적으면 긴 구간을 나눈다."""
    step = {}
    for i, y in enumerate(years):
        step[y] = (years[i + 1] - y) if i + 1 < len(years) else 1
    runs = []
    for y in years:
        k = dom[y]
        if runs and runs[-1]['key'] == k:
            runs[-1]['end'] = y + step[y]
        else:
            runs.append({'key': k, 'start': y, 'end': y + step[y]})
    # 처음 '기록 없음' 구간은 너무 먼 옛날(-3400)이 아니라 천 년 전쯤 보여 준다
    if runs and runs[0]['key'] is None and len(runs) > 1:
        r0 = runs[0]
        rep = max(r0['start'], min(r0['end'] - 50, -1000))
        r0['start'] = min(candidate_snap(rep), r0['end'] - 25)
    # 맨 마지막 구간의 시작이 2024와 너무 가까우면(=거의 같은 모양) 2024 로 대신한다
    if runs and NOW - runs[-1]['start'] < 30 and len(runs) > 1 and runs[-1]['start'] != NOW:
        runs[-1]['start'] = NOW

    if runs[-1]['start'] != NOW:  # 2024 장면은 따로 하나 더 들어가므로 그만큼 자리를 비워 둔다
        lo -= 1
        hi -= 1

    def dur(r):
        return r['end'] - r['start']

    # 깜박이는 아주 짧은 구간(<=25년) 먼저 정리
    def drop_short(limit):
        while len(runs) > lo and len(runs) > 2:
            cand = [i for i in range(len(runs) - 1) if dur(runs[i]) <= limit and not (runs[i]['key'] is None and i == 0)]
            if not cand:
                break
            runs.pop(min(cand, key=lambda i: dur(runs[i])))

    drop_short(25)
    while len(runs) > hi:
        cand = [i for i in range(len(runs) - 1)]
        runs.pop(min(cand, key=lambda i: (dur(runs[i]), -i)))
    # 이웃한 같은 주인공은 하나로
    j = 0
    while j + 1 < len(runs):
        if runs[j]['key'] == runs[j + 1]['key']:
            runs[j]['end'] = runs[j + 1]['end']
            runs.pop(j + 1)
        else:
            j += 1
    stops = [r['start'] for r in runs]
    # 아주 짧으면(예: 늦게 기록이 시작된 나라) 오래 이어진 구간을 둘로 나눈다
    cset = set(years)
    while len(stops) < lo:
        best = None
        for i, r in enumerate(runs):
            nxt = stops[i + 1] if i + 1 < len(stops) else NOW
            gap = nxt - stops[i]
            if r['key'] is None or gap < 100:
                continue
            if best is None or gap > best[0]:
                best = (gap, i)
        if best is None:
            break
        i = best[1]
        nxt = stops[i + 1] if i + 1 < len(stops) else NOW
        mid = candidate_snap((stops[i] + nxt) // 2)
        if mid <= stops[i] or mid >= nxt or mid in stops:
            break
        runs.insert(i + 1, {'key': runs[i]['key'], 'start': mid, 'end': runs[i]['end']})
        runs[i]['end'] = mid
        stops.insert(i + 1, mid)
    if NOW not in stops:
        stops.append(NOW)
    return sorted(stops)


def candidate_snap(y):
    ys = candidate_years()
    return min(ys, key=lambda c: (abs(c - y), c))


# ---------------------------------------------------------------- 실행
LAND_FILE = ROOT / 'raw' / 'work' / 'land.geojson'   # build_data.py 가 Natural Earth 래스터에서 만든 육지 윤곽


def load_land():
    if not LAND_FILE.exists():
        print('  [경고] 육지 윤곽(%s)이 없어 land 칸을 비웁니다' % LAND_FILE, file=sys.stderr)
        return None
    d = json.load(open(LAND_FILE, encoding='utf-8'))
    geoms = d['geometries'] if d.get('type') == 'GeometryCollection' else [f['geometry'] for f in d['features']]
    polys = []
    for g in geoms:
        polys += g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    return {'geom': {'type': 'MultiPolygon', 'coordinates': polys}, 'polys': None, 'bb': None}


def land_rings(fr, land):
    if land is None:
        return []
    box = VB_W * fr.vh
    out = []
    for p in px_polys(land, fr):
        for i, r in enumerate(p):
            c = r if _inside(r, fr) else clip_ring(r, VB_W, fr.vh)
            if c is None:
                continue
            if abs(ring_area(c)) >= (0.0008 if i == 0 else 0.002) * box:
                out.append(c)
            elif i == 0:
                break   # 작은 섬이면 그 안의 호수도 버린다
    return out


def load_countries(only):
    cs = json.load(open(ROOT / 'content' / 'quiz' / 'countries.json', encoding='utf-8'))['countries']
    out = {}
    for c in cs:
        iso = c['iso']
        if iso not in CAPITALS:
            print('수도 좌표 없음:', iso, file=sys.stderr)
            continue
        out[iso] = (c['name_ko'], CAPITALS[iso])
    for iso in (only if only else list(EXTRA)):
        if iso not in out and iso in EXTRA:
            out[iso] = EXTRA[iso]
    if only:
        out = {k: v for k, v in out.items() if k in only}
    return out


def run_pass(chunks, jobs, fn):
    """jobs: {year: [iso,...]}. 조각 파일을 하나씩 읽으며 fn(iso, year, alive) 를 부른다."""
    by_chunk = {}
    for y, isos in jobs.items():
        by_chunk.setdefault(chunks.index_of(y), {})[y] = isos
    for n, ci in enumerate(sorted(by_chunk)):
        feats = chunks.load(ci)
        for y, isos in sorted(by_chunk[ci].items()):
            alive = chunks.alive(feats, y)
            for iso in isos:
                fn(iso, y, alive)
        del feats
        if n % 20 == 0:
            print('  조각 %d/%d' % (n + 1, len(by_chunk)), file=sys.stderr, flush=True)


def build_one(fr, stops_data, namer, tol_start=0.5, soft=40_000, hard=60_000):
    """stops_data: [{year, label, shapes:[{key,name_ko,rings,bbox,main}], note}] → (json 문자열, dict)"""
    modern_rings = [r for p in fr.modern_pp for r in _clip_all(p, fr)]
    tol = tol_start
    shape_cap = 14
    while True:
        modern_d = path_d([simplify_ring(r, tol) for r in modern_rings])
        land_d = path_d([simplify_ring(r, tol * 1.2) for r in fr.land])
        stops = []
        for sd in stops_data:
            shapes = []
            sel = sd['shapes'][:shape_cap]
            if not any(s['main'] for s in sel):
                sel += [s for s in sd['shapes'] if s['main']]
            colors = pick_colors([{'key': s['key'], 'bbox': s['bbox']} for s in sel])
            for s, col in zip(sel, colors):
                rings = [simplify_ring(r, tol) for r in s['rings']]
                rings = [r for r in rings if len(r) >= 3]
                d = path_d(rings)
                if not d:
                    continue
                shapes.append({'name_ko': s['name_ko'], 'color': col, 'd': d, 'main': bool(s['main'])})
            stops.append({'year': sd['year'], 'label': sd['label'], 'shapes': shapes,
                          'note': NOTE_EMPTY if not shapes else None})
        doc = {
            'iso': fr.iso, 'name_ko': fr.name_ko,
            'bbox': [round(v, 3) for v in fr.bbox],
            'viewBox': '0 0 %d %d' % (VB_W, fr.vh),
            'modern': modern_d,
            'land': land_d,
            'stops': stops,
        }
        text = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
        size = len(text.encode('utf-8'))
        if size <= soft or tol >= 4.0:
            if size > hard and shape_cap > 6:
                shape_cap -= 2
                continue
            return text, doc, tol
        tol *= 1.3


def _clip_all(p, fr):
    out = []
    for r in p:
        c = r if _inside(r, fr) else clip_ring(r, VB_W, fr.vh)
        if c is not None:
            out.append(c)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--iso', help='쉼표로 나눈 나라 코드(없으면 54개 전부)')
    ap.add_argument('--out', default=str(OUT_DEFAULT))
    ap.add_argument('--cache', help='1차 점유율 결과 저장/재사용 파일(pkl)')
    args = ap.parse_args()
    only = [s.strip().upper() for s in args.iso.split(',')] if args.iso else None
    countries = load_countries(only)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    chunks = Chunks(need_patch=('IN' in countries))
    namer = Namer()

    print('1) 지금 나라·상자 찾기', file=sys.stderr)
    frames = find_modern(chunks, countries)
    land = load_land()
    for fr in frames.values():
        fr.land = land_rings(fr, land)
    for iso, fr in frames.items():
        print('  %s %s 지금나라=%s 상자=%s vh=%d' % (iso, fr.name_ko, fr.modern_name, [round(float(v), 1) for v in fr.bbox], fr.vh), file=sys.stderr)

    years = candidate_years()
    shares = {}
    cache = Path(args.cache) if args.cache else None
    if cache and cache.exists():
        shares = pickle.load(open(cache, 'rb'))
        shares = {k: v for k, v in shares.items() if k in frames}
    todo = [iso for iso in frames if iso not in shares]
    if todo:
        print('2) 해마다 점유율 (%d개 나라 x %d해)' % (len(todo), len(years)), file=sys.stderr)
        for iso in todo:
            shares[iso] = {}
        jobs = {y: list(todo) for y in years}

        def f1(iso, y, alive):
            shares[iso][y] = shares_at(frames[iso], alive)

        run_pass(chunks, jobs, f1)
        if cache:
            old = pickle.load(open(cache, 'rb')) if cache.exists() else {}
            old.update(shares)
            pickle.dump(old, open(cache, 'wb'))

    print('3) 장면 고르기', file=sys.stderr)
    chosen = {}
    doms = {}
    for iso, fr in frames.items():
        dom = {y: dominant(shares[iso][y]) for y in years}
        doms[iso] = dom
        chosen[iso] = choose_stops(years, dom)
    jobs = {}
    for iso, ys in chosen.items():
        for y in ys:
            jobs.setdefault(y, []).append(iso)
    raw = {iso: {} for iso in frames}

    def f2(iso, y, alive):
        fr = frames[iso]
        shp = shapes_at(fr, alive, namer)
        dk = doms[iso][y]
        sel = []
        for s in shp:
            if not s['rings'] and not (s['key'] == dk and s['biggest'] is not None):
                continue
            rings = s['rings'] or [s['biggest']]
            allp = np.vstack(rings)
            sel.append({'key': s['key'], 'name_ko': s['name_ko'], 'rings': rings,
                        'bbox': (allp[:, 0].min(), allp[:, 1].min(), allp[:, 0].max(), allp[:, 1].max()),
                        'main': s['key'] == dk and dk is not None, 'area': s['area']})
        raw[iso][y] = sel

    print('4) 모양 뽑기 (%d해)' % len(jobs), file=sys.stderr)
    run_pass(chunks, jobs, f2)

    index = {}
    total = 0
    for iso, fr in frames.items():
        stops_data = []
        for y in chosen[iso]:
            sel = raw[iso].get(y, [])
            stops_data.append({'year': y, 'label': year_label(y), 'shapes': sel})
        text, doc, tol = build_one(fr, stops_data, namer)
        path = out_dir / ('%s.json' % iso.lower())
        path.write_text(text, encoding='utf-8')
        size = len(text.encode('utf-8'))
        total += size
        index[iso] = {'stops': len(doc['stops']), 'bytes': size}
        print('  %s %-8s 장면 %2d개 %6.1fKB (허용오차 %.2f) %s' % (
            iso, fr.name_ko, len(doc['stops']), size / 1024, tol,
            ' '.join(str(s['year']) for s in doc['stops'])), file=sys.stderr)
    # index.json 은 나라 전체를 돌릴 때만 새로 쓴다(일부만 돌리면 기존 것에 합친다)
    ip = out_dir / 'index.json'
    if ip.exists() and only:
        try:
            old = json.load(open(ip, encoding='utf-8'))
            old.update(index)
            index = old
        except Exception:
            pass
    ip.write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('끝: %d개 나라, 합계 %.1fKB' % (len(frames), total / 1024), file=sys.stderr)


if __name__ == '__main__':
    main()
