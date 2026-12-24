// data/cards.json(카드 4종 합본) → 지구본 화면이 쓰는 모양.
// - 사건 카드와 '지은 장소' 카드(때가 있는 것)는 그해 지구본 핀이 된다(kind: 'event' | 'place').
//   자연 장소(when 없음)는 어느 해에나 보이는 핀(kind: 'nature', year: null). 인물은 핀으로 찍지 않는다(활동지가 대략이라서).
// - 나라 카드는 qids로 지구본 영토와 이어져 나라 설명이 된다(옛 descriptions.json과 같은 모양).
// - 옛 사건 id(장소로 합친 10곳)는 alias 표로 찾아온다.
// 순수 함수만 둔다(시험: node app/cardsdata.test.mjs).

const QID_RE = /^Q\d+$/;
// 본토가 따로 나뉜 제국: 그 기간의 조각은 제국 QID로 읽는다(같은 색·이름·카드). [원래 QID, 제국 QID, 부터, 까지]
// keep in sync with tools/build_nation_maps.py SAME_AS (나라 카드 땅 지도)
export const SAME_AS = [['Q29', 'Q80702', 1492, 1898]]; // 스페인 왕국 → 스페인 제국(2026-12-24 사용자): Cliopatria는 본토를 따로 둔다

/** 조각 [from, to]가 합칠 기간에 걸치면 제국 QID, 아니면 그대로 */
export function sameAsQid(qid, from, to) {
  for (const [q, to2, a, b] of SAME_AS) if (q === qid && from <= b && to >= a) return to2;
  return qid;
}
const ID_RE = /^[elnp]-[a-z0-9-]+$/;

function finite(n) { return typeof n === 'number' && Number.isFinite(n); }
function str(s) { return typeof s === 'string' && s.trim() ? s : null; }

/** 위키백과 '더 자세히' 링크 하나(옛 wiki_ko 자리) */
function wikiOf(card) {
  const w = Array.isArray(card.more) ? card.more.find((m) => m && m.kind === 'wiki' && typeof m.url === 'string') : null;
  return w ? w.url : null;
}

function validCard(c) {
  return c && typeof c === 'object' && typeof c.id === 'string' && ID_RE.test(c.id) && str(c.name_ko);
}

/** 카드 하나 → 핀(사건 모양). 핀이 될 수 없으면 null */
export function cardToPin(c) {
  if (!validCard(c)) return null;
  const nature = c.type === 'place' && c.kind === 'nature';
  if (c.type !== 'event' && c.type !== 'place') return null;
  const w = c.when;
  const p = c.where;
  // 자연 장소는 때가 없어도 핀(언제나 있는 곳). 나머지는 정수 연도가 있어야 한다
  if (!nature && (!w || !Number.isInteger(w.from) || w.from === 0)) return null;
  if (!p || !finite(p.lat) || !finite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return null;
  return {
    id: c.id,
    kind: nature ? 'nature' : c.type === 'place' ? 'place' : 'event',
    name_ko: c.name_ko,
    year: nature ? null : w.from,
    yearText: nature ? '언제나 있는 곳' : str(w.text),
    lat: p.lat,
    lng: p.lng,
    region: str(p.region),
    kid_text: str(c.kid_text) || '',
    sources: Array.isArray(c.sources) ? c.sources : [],
    more: Array.isArray(c.more) ? c.more : [],
    wiki_ko: wikiOf(c),
    tags: Array.isArray(c.tags) ? c.tags : [],
    reviewed: c.reviewed === true,
    card: c,
  };
}

/** 나라 카드 → qid마다 설명 하나. 같은 qid가 둘이면 검토 끝난 쪽, 그다음 먼저 나온 쪽 */
export function cardsToDescriptions(cards) {
  const out = new Map();
  for (const c of cards) {
    if (!validCard(c) || c.type !== 'nation' || !Array.isArray(c.qids)) continue;
    const d = {
      id: c.id,
      name_ko: c.name_ko,
      period: str(c.period) || (c.when && str(c.when.text)) || null,
      kid_text: str(c.kid_text) || '',
      influence_note: str(c.influence_note),
      more: Array.isArray(c.more) ? c.more : [],
      evidence: Array.isArray(c.sources) ? c.sources : [],
      wiki_ko: wikiOf(c),
      reviewed: c.reviewed === true,
      card: c,
    };
    for (const q of c.qids) {
      if (typeof q !== 'string' || !QID_RE.test(q)) continue;
      const cur = out.get(q);
      if (!cur || (!cur.reviewed && d.reviewed)) out.set(q, { ...d, qid: q });
    }
  }
  return out;
}

/**
 * cards.json 전체를 읽어 화면용으로 나눈다. 모양이 틀리면 null(옛 파일로 돌아간다).
 * @returns { pins[](때 있는 핀), nature[](자연 장소 핀), descriptions: Map(qid→설명), byId: Map(id→카드), alias: Map(옛 id→새 id), rels, tags } | null
 */
export function readCards(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cards) || !raw.cards.length) return null;
  const byId = new Map();
  for (const c of raw.cards) if (validCard(c) && !byId.has(c.id)) byId.set(c.id, c);
  const pins = [];
  const nature = [];
  for (const c of byId.values()) {
    const pin = cardToPin(c);
    if (pin) (pin.kind === 'nature' ? nature : pins).push(pin);
  }
  pins.sort((a, b) => a.year - b.year || (a.id < b.id ? -1 : 1));
  const alias = new Map();
  if (raw.alias && typeof raw.alias === 'object') {
    for (const [from, to] of Object.entries(raw.alias)) if (typeof to === 'string' && byId.has(to)) alias.set(from, to);
  }
  const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  return { pins, nature, descriptions: cardsToDescriptions(byId.values()), byId, alias, rels: obj(raw.rels), tags: obj(raw.tags) };
}

/**
 * 연표에 놓을 때(정수 연도 [from, to]). 인물 생몰년이 하나만 있으면 그 해, 둘 다 없으면 시대 태그 기간.
 * 놓을 수 없으면 null.
 */
export function cardSpan(c, tags = {}) {
  const w = c && c.when;
  const ok = (y) => Number.isInteger(y) && y !== 0;
  if (w && (ok(w.from) || ok(w.to))) {
    const a = ok(w.from) ? w.from : w.to;
    const b = ok(w.to) ? w.to : a;
    return a <= b ? [a, b] : [b, a];
  }
  for (const t of (c && Array.isArray(c.tags) ? c.tags : [])) {
    const e = tags[t];
    if (typeof t === 'string' && t.startsWith('era:') && e && ok(e.from) && ok(e.to)) return [e.from, e.to];
  }
  return null;
}

/** 카드의 스티커 그림 주소: images 중 use에 'sticker'가 든 첫 그림. 없으면 null(새 스티커 그림은 cards.json에만 넣으면 된다) */
export function stickerSrc(c) {
  const im = c && Array.isArray(c.images)
    ? c.images.find((i) => i && typeof i.src === 'string' && i.src && Array.isArray(i.use) && i.use.includes('sticker'))
    : null;
  return im ? im.src : null;
}

/**
 * 세계 명소 지구본(?view=places)에 놓을 핀: 장소·자연 핀 중 visible(p)인 것만, sticker(주소|null)를 붙여서.
 * 스티커 있는 핀을 앞에 둔다: 묶음의 머리는 앞 순서 핀이라 묶음이 스티커 그림으로 보이게.
 */
export function placePins(pins, visible) {
  const out = pins.filter((p) => (p.kind === 'place' || p.kind === 'nature') && visible(p))
    .map((p) => ({ ...p, sticker: stickerSrc(p.card) }));
  return out.filter((p) => p.sticker).concat(out.filter((p) => !p.sticker));
}
