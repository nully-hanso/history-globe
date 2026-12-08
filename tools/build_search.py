#!/usr/bin/env python3
"""찾기 목록 만들기: data/chunks/*.json(POLITY) + data/korea/korea.geojson + data/names.json
+ content/descriptions.json(이름만, 읽기만) + data/cards.json(사건·장소 핀, 읽기만) → data/search.json
  (data/cards.json이 없으면 옛 content/events.json)

    python3 -I tools/build_search.py      # 프로젝트 폴더(history-globe/)에서. 표준 라이브러리만 쓴다.

출력 형식(좌표는 소수점 2자리):
{
  "polities": [ {"qid": "Q9683", "ko": "당나라", "en": "Tang Empire", "from": 618, "to": 907,
                 "lat": 34.1, "lng": 108.9, "best": 700, "area": 5400}, ... ],
  "events":   [ {"id": "e-salsu-612", "ko": "살수 대첩", "year": 612, "lat": 39.6, "lng": 125.6}, ... ]
}
- 나라는 QID마다 한 줄(여러 행을 합침). QID가 없는 나라는 이름마다 한 줄("qid": null).
- from/to: 같은 QID의 POLITY 행 전체 기간. 한국사 QID는 korea.geojson의 기간을 쓴다(화면의 spanFor와 같음).
- best: 그 나라가 가장 넓었던 행(넓이 최대)의 가운데 해(그 행 기간 안, 0년 없음). 찾아서 고르면 이 해로 옮긴다.
- lat/lng: 그 행의 가장 큰 조각 안쪽 점(무게중심 → 안에 없으면 격자 표본 → 꼭짓점 평균).
- area: 그 행의 넓이(천 km², 대략). 같은 점수일 때 큰 나라를 먼저 보이는 데만 쓴다.
- en은 ko와 같거나 없으면 뺀다.
- ko: 한국사 name_ko → content/name_overrides.json → names.json → 설명 name_ko(reviewed:true만) → 영어 이름.
  alt: 설명 name_ko, 고치기 전 names.json 이름 중 ko와 다른 것(하나면 문자열, 여럿이면 목록).
  (설명 이름은 검토 전이면 화면 이름으로 쓰지 않으므로 ko에는 마지막에 넣고, 찾기 낱말로만 alt에 둔다)
- 사건은 모두 넣는다(reviewed 여부는 화면이 카드와 맞춰 보고 정한다).
  카드에서는 사건 카드와 때가 있는 장소 카드(자연 장소 빼고)를 넣는다(app/cardsdata.js cardToPin과 같은 규칙).
"""

import glob
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
CONTENT = os.path.join(ROOT, 'content')
OUT = os.path.join(DATA, 'search.json')
R_KM = 6371.0088


def load(path, default=None):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def is_year(y):
    return isinstance(y, int) and not isinstance(y, bool) and y != 0


def to_index(y):
    return y - 1 if y > 0 else y


def from_index(i):
    return i + 1 if i >= 0 else i


def mid_year(a, b):
    """두 해의 가운데(0년 없음), a..b 안"""
    i = (to_index(a) + to_index(b)) // 2
    y = from_index(i)
    return min(max(y, a), b)


def polygons(geom):
    if not geom:
        return []
    t = geom.get('type')
    c = geom.get('coordinates') or []
    if t == 'Polygon':
        return [c]
    if t == 'MultiPolygon':
        return list(c)
    return []


def unwrap(ring):
    """날짜변경선을 넘는 고리: 경도를 이어지게 펼친다(앞 점과 180도 넘게 차이 나면 360을 더하거나 뺀다)"""
    out = []
    prev = None
    for p in ring:
        if not isinstance(p, (list, tuple)) or len(p) < 2:
            continue
        x, y = float(p[0]), float(p[1])
        if prev is not None:
            while x - prev > 180:
                x -= 360
            while x - prev < -180:
                x += 360
        out.append((x, y))
        prev = x
    return out


def ring_area(ring):
    """램버트 원통 등적 투영(x=경도 라디안, y=sin 위도)에서 신발끈 공식 → km² (부호 없음)"""
    n = len(ring)
    if n < 3:
        return 0.0
    s = 0.0
    for k in range(n):
        x1, y1 = ring[k]
        x2, y2 = ring[(k + 1) % n]
        s += math.radians(x1) * math.sin(math.radians(y2)) - math.radians(x2) * math.sin(math.radians(y1))
    return abs(s) / 2 * R_KM * R_KM


def poly_area(poly):
    rings = [unwrap(r) for r in poly]
    if not rings or len(rings[0]) < 3:
        return 0.0
    return max(0.0, ring_area(rings[0]) - sum(ring_area(r) for r in rings[1:]))


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def point_in_poly(x, y, rings):
    if not point_in_ring(x, y, rings[0]):
        return False
    return not any(point_in_ring(x, y, h) for h in rings[1:])


def ring_centroid(ring):
    """평면(경도, 위도) 무게중심. 넓이가 0이면 꼭짓점 평균"""
    a = cx = cy = 0.0
    n = len(ring)
    for k in range(n):
        x1, y1 = ring[k]
        x2, y2 = ring[(k + 1) % n]
        c = x1 * y2 - x2 * y1
        a += c
        cx += (x1 + x2) * c
        cy += (y1 + y2) * c
    if abs(a) < 1e-12:
        return (sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n)
    return (cx / (3 * a), cy / (3 * a))


def interior_point(poly):
    """조각 하나의 안쪽 점 (경도, 위도). 화면(app/labels.js)과 같은 순서로 찾는다"""
    rings = [unwrap(r) for r in poly]
    rings = [r for r in rings if len(r) >= 3]
    if not rings:
        return None
    # 구멍도 바깥 고리와 같은 경도 쪽으로 맞춘다
    base = rings[0][0][0]
    fixed = [rings[0]]
    for h in rings[1:]:
        shift = round((base - h[0][0]) / 360) * 360
        fixed.append([(x + shift, y) for x, y in h])
    rings = fixed
    outer = rings[0]
    cx, cy = ring_centroid(outer)
    if point_in_poly(cx, cy, rings):
        return (cx, cy)
    # 격자 표본: 안에 든 점 가운데 이웃(3x3)이 가장 많이 안에 든 점, 같으면 무게중심에 가까운 점
    xs = [p[0] for p in outer]
    ys = [p[1] for p in outer]
    w, e, s, n = min(xs), max(xs), min(ys), max(ys)
    N = 12
    grid = {}
    for i in range(N):
        for j in range(N):
            x = w + (e - w) * (i + 0.5) / N
            y = s + (n - s) * (j + 0.5) / N
            grid[(i, j)] = (x, y, point_in_poly(x, y, rings))
    best = None
    for (i, j), (x, y, ok) in grid.items():
        if not ok:
            continue
        score = sum(1 for di in (-1, 0, 1) for dj in (-1, 0, 1) if grid.get((i + di, j + dj), (0, 0, False))[2])
        d = (x - cx) ** 2 + (y - cy) ** 2
        key = (-score, d)
        if best is None or key < best[0]:
            best = (key, (x, y))
    if best:
        return best[1]
    # 꼭짓점 평균(마지막 수단)
    return (sum(xs) / len(xs), sum(ys) / len(ys))


def norm_lng(x):
    while x > 180:
        x -= 360
    while x < -180:
        x += 360
    return x


def row_shape(geom):
    """행 넓이(km²)와 가장 큰 조각의 안쪽 점"""
    polys = polygons(geom)
    areas = [poly_area(p) for p in polys]
    if not polys:
        return 0.0, None
    k = max(range(len(polys)), key=lambda i: areas[i])
    pt = interior_point(polys[k])
    return sum(areas), pt


def card_pins(raw):
    """data/cards.json → 옛 사건 모양 목록. 파일이 없거나 틀리면 None"""
    if not isinstance(raw, dict) or not isinstance(raw.get('cards'), list) or not raw['cards']:
        return None
    out = []
    for c in raw['cards']:
        if not isinstance(c, dict):
            continue
        if c.get('type') != 'event' and not (c.get('type') == 'place' and c.get('kind') != 'nature'):
            continue
        w, p = c.get('when') or {}, c.get('where') or {}
        out.append({'id': c.get('id'), 'name_ko': c.get('name_ko'), 'year': w.get('from'),
                    'lat': p.get('lat'), 'lng': p.get('lng')})
    return out


def main():
    manifest = load(os.path.join(DATA, 'manifest.json'))
    if not manifest:
        print('data/manifest.json 이 없어요', file=sys.stderr)
        return 1
    names = load(os.path.join(DATA, 'names.json'), {}) or {}
    overrides = load(os.path.join(CONTENT, 'name_overrides.json'), {}) or {}
    descs = load(os.path.join(CONTENT, 'descriptions.json'), []) or []
    events = card_pins(load(os.path.join(DATA, 'cards.json')))
    if events is None:
        events = load(os.path.join(CONTENT, 'events.json'), []) or []
    korea_path = manifest.get('korea') or 'korea/korea.geojson'
    korea = load(os.path.join(DATA, korea_path), {'features': []}) or {'features': []}

    # 부모가 검토한(reviewed:true) 설명의 이름만 쓴다(검토 전 이름이 찾기 목록에 새지 않게)
    curated = {d['qid']: d['name_ko'] for d in descs
               if isinstance(d, dict) and d.get('reviewed') is True and isinstance(d.get('qid'), str)
               and isinstance(d.get('name_ko'), str) and d['name_ko'].strip()}

    # ---- Cliopatria 행 (조각 사이 중복 id는 한 번만) ----
    rows = {}
    for c in manifest.get('chunks', []):
        fc = load(os.path.join(DATA, c['file']), {'features': []}) or {'features': []}
        for f in fc.get('features', []):
            p = f.get('properties') or {}
            if p.get('type') != 'POLITY' or not is_year(p.get('from')) or not is_year(p.get('to')):
                continue
            rid = str(p.get('id'))
            if rid in rows:
                continue
            rows[rid] = {'qid': p.get('qid') if isinstance(p.get('qid'), str) else None,
                         'name': p.get('name') or '', 'from': p['from'], 'to': p['to'], 'geometry': f.get('geometry')}

    # ---- 한국사 행 ----
    krows = []
    for f in korea.get('features', []):
        p = f.get('properties') or {}
        if not is_year(p.get('from')) or not is_year(p.get('to')) or p['from'] > p['to']:
            continue
        krows.append({'qid': p.get('qid') if isinstance(p.get('qid'), str) else None,
                      'name': p.get('name_ko') or '', 'name_ko': p.get('name_ko'),
                      'from': p['from'], 'to': p['to'], 'geometry': f.get('geometry')})
    korea_qids = {r['qid'] for r in krows if r['qid']}

    groups = {}
    korea_en = {}  # 한국사 나라의 영어 이름(찾기 낱말용)은 Cliopatria 행에서 빌린다
    for r in rows.values():
        key = r['qid'] or ('name:' + r['name'])
        if r['qid'] in korea_qids:
            if r['name'] and not r['name'].startswith('('):
                korea_en.setdefault(r['qid'], r['name'])
            continue  # 한국사 나라는 한국사 행으로만 (화면 spanFor와 같은 기준)
        groups.setdefault(key, {'rows': [], 'korea': False})['rows'].append(r)
    for r in krows:
        key = r['qid'] or ('korea:' + r['name'])
        groups.setdefault(key, {'rows': [], 'korea': True})['rows'].append(r)

    polities = []
    for key, g in groups.items():
        rs = g['rows']
        qid = rs[0]['qid']
        en = ''
        ko_korea = None
        for r in rs:
            if g['korea'] and r.get('name_ko'):
                ko_korea = ko_korea or r['name_ko']
            elif r['name'] and not r['name'].startswith('('):
                en = en or r['name']
        if g['korea'] and qid:
            en = korea_en.get(qid, '')
        if not g['korea'] and not en:
            continue
        # 가장 넓은 행
        best_row, best_area, best_pt = None, -1.0, None
        for r in rs:
            a, pt = row_shape(r['geometry'])
            if pt and a > best_area:
                best_row, best_area, best_pt = r, a, pt
        if not best_row:
            continue
        ov = (overrides.get(qid) if qid else None) or (overrides.get('name:' + en) if en else None)
        ko = ko_korea or ov or (names.get(qid) if qid else None) or (curated.get(qid) if qid else None) or en
        entry = {
            'qid': qid,
            'ko': ko,
            'en': en,
            'from': min(r['from'] for r in rs),
            'to': max(r['to'] for r in rs),
            'lat': round(best_pt[1], 2),
            'lng': round(norm_lng(best_pt[0]), 2),
            'best': mid_year(best_row['from'], best_row['to']),
            'area': int(round(best_area / 1000)),
        }
        if not entry['en'] or entry['en'] == ko:
            del entry['en']  # 화면은 없으면 ''로 읽는다(크기 줄이기)
        # 다른 한국어 이름(설명 이름, 고치기 전 위키데이터 이름)도 찾기 낱말로 둔다
        alts = []
        for a in ((curated.get(qid) if qid else None), (names.get(qid) if qid else None)):
            if a and a != ko and a not in alts:
                alts.append(a)
        if alts:
            entry['alt'] = alts[0] if len(alts) == 1 else alts
        polities.append(entry)
    polities.sort(key=lambda e: (e['qid'] is None, int(e['qid'][1:]) if e['qid'] else 0, e['ko']))

    evs = []
    for e in events:
        if not isinstance(e, dict) or not isinstance(e.get('id'), str) or not isinstance(e.get('name_ko'), str):
            continue
        if not is_year(e.get('year')) or not isinstance(e.get('lat'), (int, float)) or not isinstance(e.get('lng'), (int, float)):
            continue
        evs.append({'id': e['id'], 'ko': e['name_ko'], 'year': e['year'],
                    'lat': round(e['lat'], 2), 'lng': round(e['lng'], 2)})

    out = {'polities': polities, 'events': evs}
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(text)
    size = len(text.encode('utf-8'))
    noqid = sum(1 for p in polities if not p['qid'])
    print(f'data/search.json: 나라 {len(polities)}개(QID 없음 {noqid}), 사건 {len(evs)}개, {size / 1024:.1f} KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
