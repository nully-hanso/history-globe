// "같은 때 다른 곳에서는": 나라나 사건을 고르면 같은 시기 다른 지역의 사건·나라를 몇 개 이어서 보여 준다.
// - 지역은 경도·위도로 대충 나눈다(교과서 단원 정도: 동아시아·남아시아·동남아시아·중앙아시아·중동·유럽·아프리카·아메리카·오세아니아).
// - 사건: 고른 해에서 가까운 것(옛날일수록 넓게 본다), 다른 지역 우선, 지역마다 하나, 최대 2개.
// - 나라: 지금 지도에 있는 나라 중 검토된 설명이 있는 나라 우선(없으면 한글 이름이 있는 큰 나라), 다른 지역마다 하나, 최대 3개.

import { yearDiff } from './years.js';

const HANGUL = /[가-힣]/;

/** 점(경도, 위도)이 속한 지역 이름 */
export function regionOf(lng, lat) {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < -30) return '아메리카';
  if (lng >= 110 && lat < -10) return '오세아니아';
  if (lng > 150 || (lng >= 141 && lat < 0)) return '오세아니아';
  // 아나톨리아 북부(비잔티움·콘스탄티노폴리스)는 교과서 흐름대로 유럽으로 본다
  if (lat >= 36 && lng >= -30 && (lng < 26 || (lat >= 38 && lng < 45) || (lat >= 42 && lng < 46))) return '유럽';
  if (lng >= -30 && lng < 35 && lat < 37) return '아프리카';
  if (lng >= 35 && lng < 52 && lat < 12) return '아프리카';
  if (lng >= 26 && lng < 62 && lat < 42) return '중동';
  if (lng >= 46 && lng < 92 && lat >= 36) return '중앙아시아';
  if (lng >= 78 && lng < 104 && lat >= 27) return '동아시아'; // 티베트 고원(토번)은 당과 함께 배운다
  if (lng >= 62 && lng < 92 && lat < 36) return '남아시아';
  if (lng >= 92 && lat < 22) return '동남아시아';
  if (lng >= 92) return '동아시아';
  return null;
}

/** 사건을 이어 볼 범위(±햇수): 지금에 가까울수록 좁게. 1950년 ±10, 1500년 ±42, 500년 ±122, 기원전 500년 ±200 */
export function relatedWindow(year) {
  return Math.max(10, Math.min(300, Math.round(Math.abs(2025 - year) * 0.08)));
}

/** "같은 해" / "30년 전" / "120년 뒤" */
export function relativeYear(target, base) {
  const d = yearDiff(base, target); // target - base
  if (d === 0) return '같은 해';
  return d < 0 ? `${-d}년 전` : `${d}년 뒤`;
}

/**
 * @param o {
 *   year, region,                 고른 것의 해와 지역
 *   selfQid, selfEventId, selfKorea, 고른 것(빼고 고른다). selfKorea가 아니면 그때의 우리나라를 맨 앞에
 *   events,                       공개된 사건 전체
 *   polities,                     지금 지도에 있는 나라
 *   anchor(item) → [lng, lat], area(item), name(item) → 화면 이름, curated(qid) → 검토된 설명이 있나
 * }
 * @returns [{ kind:'event', ev, region, when } | { kind:'polity', item, region, lat, lng, name }]
 */
export function pickRelated(o) {
  const out = [];
  const used = new Set(o.region ? [o.region] : []);

  // 사건: 가까운 해부터, 다른 지역마다 하나
  const win = relatedWindow(o.year);
  const evs = o.events
    .filter((e) => e.id !== o.selfEventId && Math.abs(yearDiff(e.year, o.year)) <= win)
    .map((e) => ({ e, r: regionOf(e.lng, e.lat), d: Math.abs(yearDiff(e.year, o.year)) }))
    .sort((a, b) => a.d - b.d);
  const evUsed = new Set(used);
  for (const { e, r } of evs) {
    if (out.length >= 2) break;
    if (!r || evUsed.has(r)) continue;
    evUsed.add(r);
    out.push({ kind: 'event', ev: e, region: r, when: relativeYear(e.year, o.year) });
  }

  // 나라: 같은 QID는 가장 넓은 조각 하나만. 검토된 설명 있는 나라 → 한글 이름 있는 나라, 각각 넓은 순
  const byQid = new Map();
  for (const p of o.polities) {
    const key = p.qid || `id:${p.id}`;
    if (p.qid && p.qid === o.selfQid) continue;
    const cur = byQid.get(key);
    if (!cur || o.area(p) > o.area(cur)) byQid.set(key, p);
  }
  // 우리나라 기준: 고른 것이 한국사가 아니면, 그때의 우리나라(한국사 영토 중 가장 넓은 것)를 맨 앞에 둔다
  let maxPolities = 3;
  if (!o.selfKorea) {
    const kr = [...byQid.values()].filter((p) => p.korea).sort((a, b) => o.area(b) - o.area(a))[0];
    const name = kr && o.name(kr);
    if (kr && name) {
      const [lng, lat] = o.anchor(kr);
      out.unshift({ kind: 'polity', item: kr, region: '우리나라', lat, lng, name });
      byQid.delete(kr.qid || `id:${kr.id}`);
      maxPolities = 2; // 모두 합쳐 5개를 넘지 않게
    }
  }
  const cands = [];
  for (const p of byQid.values()) {
    const name = o.name(p);
    if (!name || !HANGUL.test(name)) continue;
    const [lng, lat] = o.anchor(p);
    const r = regionOf(lng, lat);
    if (!r || used.has(r)) continue;
    cands.push({ p, name, r, lng, lat, cur: p.qid && o.curated(p.qid) ? 1 : 0, a: o.area(p) });
  }
  cands.sort((a, b) => b.cur - a.cur || b.a - a.a);
  let n = 0;
  for (const c of cands) {
    if (n >= maxPolities) break;
    if (used.has(c.r)) continue;
    used.add(c.r);
    n++;
    out.push({ kind: 'polity', item: c.p, region: c.r, lat: c.lat, lng: c.lng, name: c.name });
  }
  return out;
}
