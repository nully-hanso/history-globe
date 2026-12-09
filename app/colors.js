// keep in sync with tools/build_regions.py (hash32, 칸 순서·STEP) — 시대 지도 색 배정이 같아야 한다. 칸의 색 값은 지구본 디자인 체계로 바꿨고(2026-12-09), 퀴즈 지도(app/regions)는 옛 장난감 색을 그대로 쓴다.
// 나라마다 늘 같은 색: qid(없으면 id)를 해시해 고른다.
// colorFor = 예전 파스텔(한국사 화면 등), toyColor = 지구본·목록의 장난감 지구본 팔레트(이웃끼리 다른 색).

function hash32(str) {
  let h = 2166136261; // FNV-1a
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

const cache = new Map();

/** key → { r,g,b } 지구본용 파스텔, { mr,mg,mb } 카드용 차분한 색 */
export function colorFor(key) {
  const k = key || '?';
  let c = cache.get(k);
  if (c) return c;
  const h = hash32(k);
  const hue = (h % 360 + ((h >>> 9) % 7) * 51.4) % 360; // 고르게 퍼지도록
  const light = 0.55 + ((h >>> 17) % 8) / 100; // 0.55..0.62 (밝은 지형 위에서도 구분되게)
  const [r, g, b] = hslToRgb(hue, 0.72, light);
  const [mr, mg, mb] = hslToRgb(hue, 0.34, 0.56);
  c = { r, g, b, mr, mg, mb };
  cache.set(k, c);
  return c;
}

export function rgba(c, a, muted = false) {
  return muted
    ? `rgba(${c.mr}, ${c.mg}, ${c.mb}, ${a})`
    : `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
}

/** 테두리용: 같은 색을 조금 밝게 */
export function strokeOf(c, a) {
  const lift = (v) => Math.round(v + (255 - v) * 0.45);
  return `rgba(${lift(c.r)}, ${lift(c.g)}, ${lift(c.b)}, ${a})`;
}

export function colorKey(item) {
  return item.qid || item.id;
}

// ---- 장난감 지구본 팔레트: 이웃 나라끼리 같은 색이 되지 않게 고른다 ----
// 나라마다 '자기 색'(QID 해시 → 팔레트 칸)이 있고, 늘 그 색을 먼저 쓴다(같은 나라 = 시대가 바뀌어도 같은 색).
// 이미 칠한 이웃이 같은 색이면 그때만 정해진 순서로 다음 칸을 고른다. 칠하는 순서는 넓은 나라부터(같은 해 = 늘 같은 결과).

// 디자인 체계(2026-12-09): 같은 12칸 색상, 채도 30%·흰 글 5:1 이상. 칸 순서는 그대로(나라 색 배정 유지)
const PALETTE_HEX = ['#B47474', '#A87C5D', '#978251', '#6E8F4D', '#4D8F84', '#588BA4', '#7481B4', '#8F7AB8', '#B16F9B', '#B37282', '#4F9265', '#A770B2'];
export const PALETTE = PALETTE_HEX.map((h) => {
  const n = parseInt(h.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = (v) => Math.round(v * 0.62 + 128 * 0.38); // 카드용 차분한 색
  return { r, g, b, mr: m(r), mg: m(g), mb: m(b) };
});
const NP = PALETTE.length;
const SKY = PALETTE_HEX.indexOf('#588BA4'); // 바다와 가장 비슷한 칸
const STEP = 5; // 12와 서로소: 다음 칸을 고를 때 모든 칸을 한 번씩 돈다

const assigned = new Map(); // 색 키 → 팔레트 칸 (마지막으로 칠한 목록 기준)

/** 지구본 나라 색. 이웃 고르기 결과가 있으면 그 색, 없으면 자기 색 */
export function toyColor(key) {
  const k = key || '?';
  const i = assigned.has(k) ? assigned.get(k) : hash32(k) % NP;
  return PALETTE[i];
}

const CELL = 0.5; // 도: 경계 꼭짓점이 같은 칸에 있으면 맞닿은 나라
function cellsOf(item) {
  if (item._cells) return item._cells;
  const set = new Set();
  const g = item.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const add = (lng, lat) => set.add(Math.floor(lng / CELL) * 1000 + Math.floor(lat / CELL));
  for (const poly of polys) for (const ring of poly) {
    if (!Array.isArray(ring)) continue;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      add(p[0], p[1]);
      const q = ring[i + 1];
      if (!q) continue;
      // 긴 변은 칸 크기마다 점을 더 찍는다(곧은 국경선이 칸을 건너뛰지 않게)
      const steps = Math.floor(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / CELL);
      if (steps > 0 && steps < 400) for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        add(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
      }
    }
  }
  item._cells = set;
  return set;
}

const insideCache = new Map(); // 'a|b' → a(작은 나라)가 b 안에 들어 있나 (모양은 바뀌지 않으므로 계속 쓴다)

/**
 * 지금 지구본에 넣을 나라 목록으로 색을 다시 고른다. 목록이 바뀔 때만 부른다.
 * geo: { bbox(item) → [w,s,e,n], area(item), contains(item, [lng,lat]) }
 */
export function assignToyColors(items, geo) {
  // 1) 색 키(QID)별로 묶기
  const groups = new Map();
  for (const it of items) {
    const k = colorKey(it) || '?';
    let gr = groups.get(k);
    if (!gr) { gr = { key: k, items: [], area: 0, korea: false }; groups.set(k, gr); }
    gr.items.push(it);
    if (it.korea) gr.korea = true;
    gr.area += geo.area(it) || 0;
  }
  // 2) 이웃 찾기: 경계 칸을 같이 쓰면 이웃
  const owners = new Map(); // 칸 → 색 키들
  const nb = new Map();
  for (const gr of groups.values()) nb.set(gr.key, new Set());
  for (const gr of groups.values()) {
    for (const it of gr.items) for (const c of cellsOf(it)) {
      let o = owners.get(c);
      if (!o) { o = []; owners.set(c, o); }
      if (o[o.length - 1] !== gr.key && !o.includes(gr.key)) o.push(gr.key);
    }
  }
  for (const o of owners.values()) {
    if (o.length < 2) continue;
    for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) { nb.get(o[i]).add(o[j]); nb.get(o[j]).add(o[i]); }
  }
  // 3) 안에 들어 있는 작은 나라(경계가 안 닿는 섬·속국)도 이웃으로: 상자가 통째로 들어가면 꼭짓점 하나로 확인
  const all = items.slice();
  for (const a of all) {
    const ba = geo.bbox(a);
    if (ba[0] > ba[2]) continue;
    for (const b of all) {
      if (a === b) continue;
      const ka = colorKey(a) || '?', kb = colorKey(b) || '?';
      if (ka === kb || nb.get(ka).has(kb)) continue;
      const bb = geo.bbox(b);
      if (bb[0] > bb[2] || ba[0] < bb[0] || ba[2] > bb[2] || ba[1] < bb[1] || ba[3] > bb[3]) continue;
      const ck = `${a.id}|${b.id}`;
      let inside = insideCache.get(ck);
      if (inside === undefined) {
        const g = a.geometry;
        const p = g.type === 'Polygon' ? g.coordinates[0][0] : g.coordinates[0][0][0];
        inside = !!(p && geo.contains(b, p));
        if (insideCache.size > 20000) insideCache.clear();
        insideCache.set(ck, inside);
      }
      if (inside) { nb.get(ka).add(kb); nb.get(kb).add(ka); }
    }
  }
  // 4) 넓은 나라부터 칠하기
  const order = [...groups.values()].sort((x, y) => (y.area - x.area) || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  const pick = new Map();
  for (const gr of order) {
    const used = new Set();
    for (const n of nb.get(gr.key)) if (pick.has(n)) used.add(pick.get(n));
    // 한국사 나라(작은 반도)는 바다와 비슷한 하늘색을 피한다(바다에 묻혀 안 보이지 않게)
    if (gr.korea) used.add(SKY);
    const own = hash32(gr.key) % NP;
    let idx = own;
    for (let s = 0; s < NP && used.has(idx); s++) idx = (own + (s + 1) * STEP) % NP;
    if (used.has(idx)) idx = own; // 12색이 다 막힌 드문 경우: 자기 색
    pick.set(gr.key, idx);
  }
  for (const [k, i] of pick) assigned.set(k, i);
  if (assigned.size > 3000) { // 오래된 것 정리(지금 목록 것만 남김)
    for (const k of assigned.keys()) if (!pick.has(k)) assigned.delete(k);
  }
  return pick;
}
