// 카드 모아보기(cards.html)의 목록 계산. 화면(DOM) 없이 시험할 수 있게 따로 둔다.
// - 다섯 묶음: 인물 / 사건 / 장소 / 나라(사용자 요청 2026-12-08) / 유물(2026-12-23).
// - 거르개: 인물·사건 = 시대순·한국·세계·내 모음, 장소 = 대륙·건축·자연·세계유산·내 모음, 나라 = 대륙·한국·세계·내 모음.
// - 그림이 없는 사건·나라 카드는 이어진 카드의 그림(인물 얼굴, 장소 그림)을 빌려 큰 그림 자리에 쓴다.

import { mainImage } from './card.js';

export const TABS = {
  person: { label: '인물', types: ['person'] },
  event: { label: '사건', types: ['event'] },
  place: { label: '장소', types: ['place'] },
  nation: { label: '나라', types: ['nation'] },
  relic: { label: '유물', types: ['relic'] },
};
/** 장소·나라는 대륙 순서로 줄 세우고 대륙 이름표를 단다 */
export const BY_REGION = new Set(['place', 'nation']);
/** 옛 주소·저장값(?tab=pe|pn) */
export const OLD_TABS = { pe: 'person', pn: 'place' };

const TIME_FILTERS = [
  { id: 'all', label: '시대순' },
  { id: 'korea', label: '한국' },
  { id: 'world', label: '세계' },
  { id: 'mine', label: '내 모음' },
];
export const FILTERS = {
  person: TIME_FILTERS,
  event: TIME_FILTERS,
  place: [
    { id: 'all', label: '대륙' },
    { id: 'built', label: '건축' },
    { id: 'nature', label: '자연' },
    // 유네스코 세계유산 표시(heritage)가 있는 장소만(사용자 요청 2026-12-12)
    { id: 'heritage', label: '세계유산' },
    { id: 'mine', label: '내 모음' },
  ],
  nation: [
    { id: 'all', label: '대륙' },
    { id: 'korea', label: '한국' },
    { id: 'world', label: '세계' },
    { id: 'mine', label: '내 모음' },
  ],
  relic: TIME_FILTERS.filter((f) => f.id === 'all' || f.id === 'mine'), // 아직 우리나라 것뿐이라 한국·세계는 나누지 않는다
};

// 장소·나라는 대륙(지역) 순서로 줄 세운다. 우리나라가 먼저.
const REGION_ORDER = ['korea', 'east-asia', 'south-asia', 'middle-east', 'europe', 'africa', 'americas', 'oceania'];
export const REGION_KO = {
  korea: '우리나라', 'east-asia': '동아시아', 'south-asia': '남·동남아시아', 'middle-east': '서아시아',
  europe: '유럽', africa: '아프리카', americas: '아메리카', oceania: '오세아니아',
};

export function tabOf(card) {
  if (!card) return null;
  for (const [k, t] of Object.entries(TABS)) if (t.types.includes(card.type)) return k;
  return null;
}

// 대표 그림 고르기는 큰 카드·옆 창 카드와 같은 것(card.js)
export { mainImage };

/** 줄 세울 해(없으면 아주 큰 수 → 뒤로) */
function startYear(card, tags = {}) {
  const w = card.when || {};
  const ok = (y) => Number.isInteger(y) && y !== 0;
  if (ok(w.from)) return w.from;
  if (ok(w.to)) return w.to;
  for (const t of card.tags || []) {
    const e = tags[t];
    if (typeof t === 'string' && t.startsWith('era:') && e && ok(e.from)) return e.from;
  }
  return 1e6;
}

function regionRank(card) {
  const r = card.where && card.where.region;
  const i = REGION_ORDER.indexOf(r);
  return i < 0 ? REGION_ORDER.length : i;
}

function isKorea(card) {
  return !!(card.where && card.where.region === 'korea') || (card.tags || []).includes('page:korea');
}

/**
 * @param cards 카드 목록(또는 Map.values())
 * @param o { tab, filter, colored: Set(id), visible(card)→bool, tags }
 */
export function buildList(cards, o = {}) {
  const tab = TABS[o.tab] ? o.tab : TABS[OLD_TABS[o.tab]] ? OLD_TABS[o.tab] : 'person';
  const types = TABS[tab].types;
  const filter = o.filter || 'all';
  const colored = o.colored || new Set();
  const visible = o.visible || (() => true);
  const tags = o.tags || {};
  const out = [];
  for (const c of cards) {
    if (!c || !types.includes(c.type) || !visible(c)) continue;
    if (filter === 'mine' && !colored.has(c.id)) continue;
    if (filter === 'korea' && !isKorea(c)) continue;
    if (filter === 'world' && isKorea(c)) continue;
    if (filter === 'built' && !(c.type === 'place' && c.kind !== 'nature')) continue;
    if (filter === 'nature' && !(c.type === 'place' && c.kind === 'nature')) continue;
    if (filter === 'nation' && c.type !== 'nation') continue;
    if (filter === 'heritage' && !c.heritage) continue;
    out.push(c);
  }
  const byTime = (a, b) => startYear(a, tags) - startYear(b, tags) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (BY_REGION.has(tab)) out.sort((a, b) => regionRank(a) - regionRank(b) || byTime(a, b));
  else out.sort(byTime);
  return out;
}

// 아래 카드 줄 묶음(2026-12-12 사용자: 줄이 너무 길어 찾기 어렵다).
// 인물·사건: 시대. '한국' 거르기면 우리 역사 시대 이름(B), 그 밖에는 세계 공통 5묶음(A). 장소·나라: 대륙.
// 줄 세우는 해(startYear)와 같은 해로 가르므로 묶음이 줄 안에서 끊기지 않는다. [이 해 전까지, 이름]
const ERA_WORLD = [[500, '고대'], [1500, '중세'], [1800, '근세'], [1945, '근대'], [Infinity, '현대']];
const ERA_KOREA = [[-57, '선사·고조선'], [676, '삼국'], [918, '남북국'], [1392, '고려'], [1876, '조선'], [1945, '근대'], [Infinity, '현대']];

/** 카드의 줄 묶음 이름 */
export function groupOf(card, o = {}) {
  if (BY_REGION.has(o.tab)) {
    const r = (card.where && card.where.region) || 'etc';
    return REGION_KO[r] || '그 밖';
  }
  const y = startYear(card, o.tags || {});
  if (y >= 1e6) return '그 밖';
  for (const [end, name] of (o.filter === 'korea' ? ERA_KOREA : ERA_WORLD)) if (y < end) return name;
  return '그 밖';
}

/** 모은 수 / 전체 수(이 묶음, 보이는 카드만) */
export function countOf(cards, o = {}) {
  const all = buildList(cards, { ...o, filter: 'all' });
  const colored = o.colored || new Set();
  return { got: all.filter((c) => colored.has(c.id)).length, total: all.length };
}

/**
 * 그림이 없는 카드에 빌려 올 그림: 이어진 카드(links + back) 중 그림이 있는 것.
 * 사건은 인물 먼저, 나라는 인물·장소. 많아야 max장.
 * @returns [{ card, image }]
 */
export function borrowedImages(card, lookup, max = 3) {
  if (!card || typeof lookup !== 'function') return [];
  const ids = [];
  for (const l of card.links || []) if (l && l.to) ids.push(l.to);
  for (const b of card.back || []) if (b && b.from) ids.push(b.from);
  const seen = new Set();
  const people = [];
  const others = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const c = lookup(id);
    const im = c && mainImage(c);
    if (!im) continue;
    (c.type === 'person' ? people : others).push({ card: c, image: im });
  }
  return [...people, ...others].slice(0, max);
}
