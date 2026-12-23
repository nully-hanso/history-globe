// 카드 하나에서 다른 카드로 넘나드는 길(이어진 카드). 순수 함수(시험: node app/cardlinks.test.mjs).
// 2026-12-08 결정: 사람·사실 관계는 카드 links(저장), 때·곳 연결은 계산.
// 2026-12-12 결정: 같은 때라는 이유만으로 잇는 칩은 뺀다(흐름이 없는 연결이 개연성을 떨어뜨림).
//   같은 때 다른 곳은 카드의 '연표에서 이 때 보기' 단추가 맡는다. 삼국 통일처럼 흐름이 있는 것은 저장된 links로.
// 묶음 두 개:
//   1) rel   '이어진 카드'  저장된 links + 남이 나를 가리킨 back (관계 말 그대로)
//   2) here  '그때 그곳'(나라 '이 땅에서', 장소 '이곳 둘레')
//            그때 가까이 있던 나라, 지금의 나라, 장소는 가까운 곳, 나라는 지금 이 땅의 장소·옛 나라·사람·일,
//            옛 나라는 같은 때 이웃 나라. 때만 같은 인물·사건 칩(같은 때 살았어요 등)과 '같은 시대예요'는 없다.

import { cardSpan } from './cardsdata.js';

export const REGION_KO = {
  korea: '우리나라', 'east-asia': '동아시아', 'south-asia': '남·동남아시아', 'middle-east': '서아시아',
  europe: '유럽', africa: '아프리카', americas: '아메리카', oceania: '오세아니아',
};
const FALLBACK_RELS = {};
// now_in은 카드 자리(where) 기준이라 인물은 '활동한 곳', 사건은 '일어난 곳'으로 말한다
const NOW_WORD = { nation: '지금은 이 나라', person: '활동한 곳은 지금', event: '일어난 곳은 지금', place: '지금은 이 나라에' };
const HERE_TITLE = { nation: '이 땅에서', place: '이곳 둘레' };
const ALIVE_FROM = 1900;
const MAX = { rel: 8, nation: 2, near: 4 };

/** 카드에 적힌 해(시대 꼬리표로 짐작한 것 말고) */
function ownSpan(c) {
  const w = c && c.when;
  if (!w) return null;
  // 인물은 태어난 해와 죽은 해가 다 있어야 '같은 때'를 말한다(한쪽만 알면 시대 꼬리표로)
  const ok = (y) => Number.isInteger(y) && y !== 0;
  // 죽은 해가 비어 있고 1900년 뒤에 태어난 사람은 지금 살아 있는 사람으로 본다(말랄라 등)
  if (c.type === 'person' && ok(w.from) && w.to == null && w.from >= ALIVE_FROM) return [w.from, new Date().getFullYear()];
  if (c.type === 'person' && !(ok(w.from) && ok(w.to))) return null;
  return cardSpan({ when: w }, {});
}
function hasPoint(c) {
  return !!(c && c.where && Number.isFinite(c.where.lat) && Number.isFinite(c.where.lng));
}
/** 두 점 사이 거리(km) */
export function distKm(a, b) {
  if (!hasPoint(a) || !hasPoint(b)) return Infinity;
  const r = Math.PI / 180;
  const dLat = (b.where.lat - a.where.lat) * r;
  const dLng = (b.where.lng - a.where.lng) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.where.lat * r) * Math.cos(b.where.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(s)));
}
/** 겹친 햇수(겹치지 않으면 음수) */
export function overlap(a, b) {
  return Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
}
const regionOf = (c) => (c && c.where && c.where.region) || null;

/** 해 순서로 늘어놓고 n개를 고루(처음·끝 포함) 고른다. 해 없는 카드는 뒤에 */
function spread(arr, n) {
  const key = (c) => { const s = ownSpan(c); return s ? s[0] : Infinity; };
  const a = arr.slice().sort((x, y) => key(x) - key(y) || (x.id < y.id ? -1 : 1));
  if (a.length <= n) return a;
  const out = [];
  for (let i = 0; i < n; i++) out.push(a[Math.round((i * (a.length - 1)) / (n - 1 || 1))]);
  return [...new Set(out)];
}

/** 저장된 관계: 내가 적은 links(앞 말) + 남이 나를 가리킨 back(반대쪽 말) */
export function storedLinks(card, rels = FALLBACK_RELS) {
  const out = [];
  const seen = new Set();
  for (const l of card.links || []) {
    if (!l || !l.to || seen.has(l.to)) continue;
    seen.add(l.to);
    out.push({ id: l.to, word: (rels[l.rel] && rels[l.rel].ko) || '' });
  }
  for (const b of card.back || []) {
    if (!b || !b.from || seen.has(b.from)) continue;
    seen.add(b.from);
    out.push({ id: b.from, word: (rels[b.rel] && rels[b.rel].back_ko) || '' });
  }
  return out;
}

/**
 * @param card 고른 카드
 * @param all  모든 카드(배열 또는 Map 값)
 * @param o { rels, tags(시대 꼬리표 표), visible(c)→보여도 되나(기본: reviewed) }
 * @returns [{ key, title, items:[{ id, word, type }] }] 빈 묶음은 뺀다
 */
export function cardLinks(card, all, o = {}) {
  if (!card) return [];
  const list = Array.isArray(all) ? all : [...all];
  const byId = new Map(list.map((c) => [c.id, c]));
  const visible = o.visible || ((c) => c.reviewed === true);
  const used = new Set([card.id]);
  const ok = (c) => c && !used.has(c.id) && visible(c);
  const item = (c, word) => { used.add(c.id); return { id: c.id, word, type: c.type }; };
  const groups = [];

  // 1) 저장된 관계
  const rel = [];
  // 나라의 유물은 맨 앞에(임금이 많은 나라는 8장 안에 못 들어 길이 끊긴다)
  const isRelic = (s) => card.type === 'nation' && (byId.get(s.id) || {}).type === 'relic';
  for (const s of storedLinks(card, o.rels || FALLBACK_RELS).sort((a, b) => isRelic(b) - isRelic(a))) {
    const c = byId.get(s.id);
    if (ok(c) && rel.length < MAX.rel) rel.push(item(c, s.word));
  }
  if (rel.length) groups.push({ key: 'rel', title: '이어진 카드', items: rel });

  const span = ownSpan(card);
  const region = regionOf(card);
  const here = [];

  // 2-1) 그때 가까이 있던 나라(해가 적힌 옛 나라만). 나라 카드는 아래에서 따로
  if (span && card.type !== 'nation') {
    const ns = list.filter((c) => c.type === 'nation' && ok(c) && regionOf(c) === region && ownSpan(c)
      && overlap(ownSpan(c), span) >= 0 && distKm(card, c) <= 1500)
      .sort((a, b) => distKm(card, a) - distKm(card, b));
    for (const n of ns.slice(0, MAX.nation)) here.push(item(n, '그때 있던 나라'));
  }
  // 2-2) 지금의 나라
  if (card.now_in) {
    const n = byId.get(card.now_in);
    if (ok(n)) here.push(item(n, NOW_WORD[card.type] || '지금은 이 나라에'));
  }

  if (card.type === 'place') {
    // 장소: 가까운 곳(100km 안)의 사건·인물·장소. 때와 상관없이 '가까이'만 말한다
    const near = list.filter((c) => c.type !== 'nation' && c.type !== 'relic' && ok(c) && distKm(card, c) <= 100)
      .sort((a, b) => distKm(card, a) - distKm(card, b));
    const word = { event: '가까이에서 일어났어요', person: '가까이에서 활동했어요', place: '가까이 있어요' };
    for (const c of near.slice(0, MAX.near)) here.push(item(c, word[c.type]));
    // 가까운 것이 없으면(자연 장소 등) 같은 지역의 다른 장소
    if (!near.length && region) {
      const same = list.filter((c) => c.type === 'place' && ok(c) && regionOf(c) === region)
        .sort((a, b) => distKm(card, a) - distKm(card, b));
      for (const c of same.slice(0, 2)) here.push(item(c, `${REGION_KO[region] || ''}의 다른 곳`.trim()));
    }
  } else if (card.type === 'nation') {
    // 나라: 지금 이 나라에 있는 장소(now_in이 이 나라)
    const places = list.filter((c) => c.type === 'place' && c.now_in === card.id && ok(c))
      .sort((a, b) => distKm(card, a) - distKm(card, b));
    for (const c of places.slice(0, MAX.near)) here.push(item(c, '이 나라에 있어요'));
    // 지금 이 나라 땅(now_in)의 옛 나라·사람·일: 시대가 고루 나오게 해 순서대로 골라 띄엄띄엄
    // 옛 나라는 카드에 적힌 계보(lineage: 한국·중국)가 있으면 그것만. 없으면 now_in(땅 가운데가 지금 이 나라)
    const onLand = (type) => spread(list.filter((c) => c.type === type && c.now_in === card.id && ok(c)), MAX.near - 1);
    const line = Array.isArray(card.lineage) ? card.lineage.map((id) => byId.get(id)).filter(ok) : null;
    if (line && line.length) for (const c of spread(line, MAX.near)) here.push(item(c, '이 땅의 옛 나라'));
    else for (const c of onLand('nation')) here.push(item(c, '옛날 이 땅에 있던 나라'));
    for (const c of onLand('person')) here.push(item(c, '이 땅에서 살았어요'));
    for (const c of onLand('event')) here.push(item(c, '이 땅에서 일어났어요'));
    // 옛 나라: 같은 지역에서 그때 있던 이웃 나라. 지금 나라(iso)는 위로 충분
    if (span && !card.iso) {
      const same = (c) => ok(c) && regionOf(c) === region && ownSpan(c) && overlap(ownSpan(c), span) >= 0;
      const ns = list.filter((c) => c.type === 'nation' && same(c) && distKm(card, c) <= 1500)
        .sort((a, b) => distKm(card, a) - distKm(card, b));
      for (const c of ns.slice(0, MAX.nation)) here.push(item(c, '같은 시기에 있던 나라'));
    }
  }
  if (here.length) groups.push({ key: 'here', title: HERE_TITLE[card.type] || '그때 그곳', items: here });

  return groups;
}

/** 같은 카드를 다시 열 때 다시 계산하지 않게(카드 목록은 한 번 읽으면 바뀌지 않는다) */
export function makeLinker(getAll, o = {}) {
  const memo = new Map();
  let list = null;
  return (card) => {
    if (!card) return [];
    if (!memo.has(card.id)) {
      if (!list) list = [...getAll()];
      memo.set(card.id, cardLinks(card, list, o));
    }
    return memo.get(card.id);
  };
}
