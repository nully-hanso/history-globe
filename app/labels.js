// 지구본 위 나라 이름표 고르기 (globe.gl HTML 층에 사건 핀과 함께 넣는다. 그리기는 globe.js).
//  - 이름표 자리(labelAnchor): search.json의 QID 자리(가장 큰 조각 안이면) → 가장 큰 조각의 무게중심 → 그 조각 밖이면 격자 표본 → 꼭짓점 평균. 항목마다 한 번만 계산(item._anchor).
//  - 고르기(pickLabels): 지구 앞쪽에 있고 화면에서 너무 작지 않은 나라를 넓이 순으로 최대 24개.
//    고른 나라와 한국사 나라는 넓이가 조금 작아도 넣는다.
//  - 겹침(placeGreedy): 화면 좌표로 앞 순서부터 놓고 겹치면 숨긴다(사건 핀 자리는 먼저 막아 둔다).
// 매 프레임 하지 않는다: 보이는 나라 목록이 바뀔 때, 지구본을 돌리거나 확대하고 멈췄을 때만(main.js).

import { d3Geometry, itemArea } from './geo.js';

export const MAX_LABELS = 24;
const FOV_TAN = Math.tan((50 / 2) * Math.PI / 180); // globe.gl 카메라 세로 시야 50°
const MIN_PX = 30; // 이보다 작게 보이는 나라는 이름을 달지 않는다
const MIN_PX_KOREA = 12; // 한국사 나라는 작아도
const LIMB_MARGIN = 0.12; // 지구 가장자리 근처(라디안)는 이름이 찌그러져 보여 뺀다

function partArea(d3, poly) {
  return d3.geoArea({ type: 'Polygon', coordinates: poly });
}

/** 격자 표본: 안에 든 점 가운데 이웃(3x3)이 가장 많이 안에 든 점, 같으면 기준점에 가까운 점 */
function gridInterior(d3, part, ref) {
  const [[w, s], [e0, n]] = d3.geoBounds(part);
  const e = e0 < w ? e0 + 360 : e0; // 날짜변경선을 넘는 상자
  const N = 12;
  const ok = [];
  for (let i = 0; i < N; i++) {
    ok.push([]);
    for (let j = 0; j < N; j++) {
      let x = w + ((e - w) * (i + 0.5)) / N;
      if (x > 180) x -= 360;
      const y = s + ((n - s) * (j + 0.5)) / N;
      ok[i].push(d3.geoContains(part, [x, y]) ? [x, y] : null);
    }
  }
  let best = null;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const p = ok[i][j];
      if (!p) continue;
      let score = 0;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (ok[i + di] && ok[i + di][j + dj]) score++;
      const d = d3.geoDistance(p, ref);
      if (!best || score > best.score || (score === best.score && d < best.d)) best = { score, d, p };
    }
  }
  return best ? best.p : null;
}

// ---- 미리 정해 둔 자리(data/search.json의 QID별 lat/lng: 가장 넓었던 해의 가장 큰 조각 안쪽 점) ----
// 이 점이 지금 항목의 가장 큰 조각 안에 들면(geoContains 한 번) 그대로 쓰고, 아니면 아래 계산으로 돌아간다.
const anchorHints = new Map(); // qid → [경도, 위도]
let hintGen = 0; // 힌트가 들어오면 올라간다: 그 전에 계산한 자리는 한 번만 다시 본다

/** search.json polities 목록을 받아 QID별 자리를 기억한다 */
export function setAnchorHints(polities) {
  if (!Array.isArray(polities)) return;
  for (const p of polities) {
    if (!p || typeof p.qid !== 'string' || !/^Q\d+$/.test(p.qid)) continue;
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) continue;
    anchorHints.set(p.qid, [p.lng, p.lat]);
  }
  hintGen++;
}

/** 이름표 자리 [경도, 위도]. 처음 한 번만 계산해 item._anchor에 둔다(힌트가 새로 들어오면 한 번 더) */
export function labelAnchor(item) {
  if (item._anchor && item._anchorGen === hintGen) return item._anchor;
  if (item._anchor && !(item.qid && anchorHints.has(item.qid))) { item._anchorGen = hintGen; return item._anchor; }
  const d3 = globalThis.d3;
  const g = d3Geometry(item);
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let part = null;
  let max = -1;
  for (const poly of polys) {
    if (!Array.isArray(poly) || !poly.length) continue;
    const a = partArea(d3, poly);
    if (a > max) { max = a; part = poly; }
  }
  let pt = null;
  const hint = item.qid ? anchorHints.get(item.qid) : null;
  if (part && hint && d3.geoContains({ type: 'Polygon', coordinates: part }, hint)) pt = hint;
  else if (item._anchor) pt = item._anchor; // 힌트가 맞지 않으면 전에 계산한 자리 그대로
  else if (part) {
    const geo = { type: 'Polygon', coordinates: part };
    const c = d3.geoCentroid(geo);
    if (Number.isFinite(c[0]) && Number.isFinite(c[1]) && d3.geoContains(geo, c)) pt = c;
    else pt = gridInterior(d3, geo, Number.isFinite(c[0]) ? c : part[0][0]);
    if (!pt) {
      // 꼭짓점 평균(마지막 수단)
      const ring = part[0];
      let sx = 0, sy = 0;
      for (const p of ring) { sx += p[0]; sy += p[1]; }
      pt = [sx / ring.length, sy / ring.length];
    }
  } else pt = [0, 0];
  item._anchor = pt;
  item._anchorGen = hintGen;
  return pt;
}

/** 넓이(스테라디안)인 나라가 카메라 높이 altitude에서 화면에 대략 몇 px로 보이는가(지구 앞면 가운데 기준) */
export function estimatePx(area, altitude, viewH) {
  return (Math.sqrt(Math.max(0, area)) * viewH) / (2 * FOV_TAN * Math.max(0.05, altitude));
}

/**
 * 이름을 달 나라 고르기.
 * @param polities 보이는 나라 목록
 * @param o { pov:{lat,lng,altitude}, viewH, selectedId, max }
 * @returns [{ item, lng, lat, selected }] 앞 순서일수록 먼저 놓는다(고른 나라 → 한국사 → 넓은 나라)
 */
export function pickLabels(polities, o) {
  const d3 = globalThis.d3;
  const max = o.max || MAX_LABELS;
  const alt = o.pov.altitude;
  const center = [o.pov.lng, o.pov.lat];
  const horizon = Math.acos(1 / (1 + alt)) - LIMB_MARGIN; // 카메라에서 보이는 지구 앞면 반지름(각)
  const front = (it) => d3.geoDistance(labelAnchor(it), center) < horizon;
  const out = [];
  const used = new Set();
  const push = (it) => {
    if (used.has(it.id)) return;
    used.add(it.id);
    const [lng, lat] = labelAnchor(it);
    out.push({ item: it, lng, lat, selected: it.id === o.selectedId });
  };
  const sel = o.selectedId && polities.find((p) => p.id === o.selectedId);
  if (sel && front(sel)) push(sel);
  for (const k of polities) {
    if (k.korea && out.length < max && estimatePx(itemArea(k), alt, o.viewH) >= MIN_PX_KOREA && front(k)) push(k);
  }
  // 넓이 순(넓이는 항목마다 한 번만 계산된다). 앞면 검사는 넓은 것부터 필요한 만큼만
  const byArea = polities.slice().sort((a, b) => itemArea(b) - itemArea(a));
  for (const it of byArea) {
    if (out.length >= max) break;
    if (used.has(it.id)) continue;
    if (estimatePx(itemArea(it), alt, o.viewH) < MIN_PX) break; // 이 뒤로는 모두 더 작다
    if (front(it)) push(it);
  }
  return out;
}

/**
 * 겹침 없이 놓기(앞 순서부터). boxes: [{x, y, w, h, force?}] (x, y = 가운데). obstacles: 먼저 막아 둘 상자.
 * force인 상자(고른 나라)는 겹쳐도 놓는다.
 * @returns 놓인 상자의 번호 집합
 */
export function placeGreedy(boxes, obstacles = [], pad = 3) {
  const placed = obstacles.map((b) => ({ l: b.x - b.w / 2, r: b.x + b.w / 2, t: b.y - b.h / 2, b: b.y + b.h / 2 }));
  const kept = new Set();
  boxes.forEach((b, i) => {
    if (!b) return;
    const r = { l: b.x - b.w / 2 - pad, r: b.x + b.w / 2 + pad, t: b.y - b.h / 2 - pad, b: b.y + b.h / 2 + pad };
    const hit = placed.some((p) => r.l < p.r && r.r > p.l && r.t < p.b && r.b > p.t);
    if (hit && !b.force) return;
    placed.push(r);
    kept.add(i);
  });
  return kept;
}

// ---- 글자 폭 재기(캔버스 한 개를 같이 쓴다. 이름마다 한 번만) ----
let measureCtx = null;
const widthCache = new Map();
export function textWidth(text, font, sizePx) {
  const key = `${font}|${text}`;
  if (widthCache.has(key)) return widthCache.get(key);
  let w = 0;
  try {
    if (!measureCtx && typeof document !== 'undefined') measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) { measureCtx.font = font; w = measureCtx.measureText(text).width; }
  } catch (e) { w = 0; }
  if (!w) w = [...text].reduce((s, ch) => s + (ch.charCodeAt(0) > 0x2e80 ? sizePx : sizePx * 0.58), 0); // 대략(한글은 정사각형)
  if (widthCache.size > 2000) widthCache.clear();
  widthCache.set(key, w);
  return w;
}

// ---- 핀 이름표 자리(겹치면 옆으로 빼고 선으로 잇기) ----
// 자리 후보: 핀 바로 아래 → 위 → 오른쪽 → 왼쪽 → (선으로 잇는) 조금 먼 8방향 → 더 먼 8방향.
// 가까운 4자리는 선 없이, 먼 자리는 핀 점에서 이름표 가장자리까지 선(lead)을 긋는다.
const PIN_GAP = 14; // 점 가운데에서 이름표까지(가까운 자리)
const LEAD_R = [44, 72, 104]; // 먼 자리: 점 가운데에서 이름표 가장자리까지 거리(px)
const LEAD_DIRS = [90, 30, 150, -30, -150, -90, 0, 180].map((d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]);

/** 이름표 가운데 자리 후보 [dx, dy, lead] (화면 y는 아래가 +) */
export function pinLabelSpots(w, h) {
  const out = [
    [0, PIN_GAP + h / 2, false],
    [0, -(PIN_GAP + h / 2), false],
    [PIN_GAP + w / 2, 0, false],
    [-(PIN_GAP + w / 2), 0, false],
  ];
  for (const r of LEAD_R) {
    for (const [cx, cy] of LEAD_DIRS) out.push([Math.round(cx * r) + Math.sign(Math.round(cx * 100)) * (w / 2), Math.round(cy * r) + Math.sign(Math.round(cy * 100)) * (h / 2), true]);
  }
  return out;
}

/**
 * 핀 이름표 놓기(앞 순서부터). 핀 점·이미 놓은 이름표·화면 밖과 겹치지 않는 첫 후보를 고른다.
 * @param labels [{ x, y, w, h, force }] 핀 화면 자리와 이름표 크기(null이면 건너뜀). force면 자리가 없어도 아래에 둔다
 * @param dots [{ x, y }] 모든 보이는 핀 점, dotBox 점 둘레(px), bounds { w, h } 화면 크기
 * @returns [{ dx, dy, lead } | null] dx·dy = 핀에서 이름표 가운데까지
 */
export function placePinLabels(labels, dots, dotBox, bounds, pad = 3) {
  const placed = dots.map((d) => ({ l: d.x - dotBox / 2, r: d.x + dotBox / 2, t: d.y - dotBox / 2, b: d.y + dotBox / 2 }));
  const hits = (r) => placed.some((p) => r.l < p.r && r.r > p.l && r.t < p.b && r.b > p.t);
  return labels.map((b) => {
    if (!b) return null;
    for (const [dx, dy, lead] of pinLabelSpots(b.w, b.h)) {
      const cx = b.x + dx;
      const cy = b.y + dy;
      const r = { l: cx - b.w / 2 - pad, r: cx + b.w / 2 + pad, t: cy - b.h / 2 - pad, b: cy + b.h / 2 + pad };
      if (bounds && (r.l < 0 || r.t < 0 || r.r > bounds.w || r.b > bounds.h)) continue;
      if (hits(r)) continue;
      placed.push(r);
      return { dx, dy, lead };
    }
    if (!b.force) return null;
    const dy = PIN_GAP + b.h / 2;
    placed.push({ l: b.x - b.w / 2, r: b.x + b.w / 2, t: b.y + dy - b.h / 2, b: b.y + dy + b.h / 2 });
    return { dx: 0, dy, lead: false };
  });
}

/** 선: 점 가장자리(반지름 r0)에서 이름표 가장자리까지. { len, angle(도) } */
export function leadLine(dx, dy, w, h, r0 = 10) {
  const d = Math.hypot(dx, dy);
  if (d < 1) return { len: 0, angle: 0 };
  // 이름표 가운데에서 가장자리까지 같은 방향 거리
  const s = Math.min(dx ? (w / 2) / Math.abs(dx) : Infinity, dy ? (h / 2) / Math.abs(dy) : Infinity);
  return { len: Math.max(0, d * (1 - Math.min(1, s)) - r0), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/**
 * 거의 같은 자리의 핀(화면에서 minDist보다 가까움)을 둥글게 벌려 놓는다. 점마다 { px, py } 옮김.
 * 묶음의 첫 핀 자리를 가운데로, 위에서부터 시계 방향으로 고르게 놓는다. 혼자인 핀은 { 0, 0 }.
 */
export function spreadClusters(points, minDist = 22) {
  const n = points.length;
  const group = new Array(n).fill(-1);
  const groups = [];
  for (let i = 0; i < n; i++) {
    if (group[i] >= 0) continue;
    const g = [i];
    group[i] = groups.length;
    // 묶음에 든 핀 중 하나와 가까우면 같은 묶음(사슬)
    for (let k = 0; k < g.length; k++) {
      const a = points[g[k]];
      for (let j = i + 1; j < n; j++) {
        if (group[j] >= 0) continue;
        if (Math.hypot(points[j].x - a.x, points[j].y - a.y) < minDist) { group[j] = groups.length; g.push(j); }
      }
    }
    groups.push(g);
  }
  const out = points.map(() => ({ px: 0, py: 0 }));
  for (const g of groups) {
    if (g.length < 2) continue;
    const cx = g.reduce((s, i) => s + points[i].x, 0) / g.length;
    const cy = g.reduce((s, i) => s + points[i].y, 0) / g.length;
    const r = Math.max(minDist * 0.75, (minDist * g.length) / (2 * Math.PI) + 4);
    g.forEach((i, k) => {
      const a = -Math.PI / 2 + (2 * Math.PI * k) / g.length;
      out[i] = { px: Math.round(cx + r * Math.cos(a) - points[i].x), py: Math.round(cy + r * Math.sin(a) - points[i].y) };
    });
  }
  return out;
}
