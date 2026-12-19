// 퀴즈가 쓰는 자료를 data/cards.json(카드 합본)에서 만든다. 퀴즈 화면은 옛 모양 그대로 읽는다.
// - 나라: 오늘의 나라 카드(iso 있음) → { iso, name_ko, capital_ko, region(대륙), kid_text, center }
// - 랜드마크: 어느 장소를 문제로 낼지는 content/quiz/landmarks.json(퀴즈 고르기 목록)이 정하고, 이름·나라·글은 장소 카드에서.
// - 인물: 인물 카드 → { id, name_ko, hanja, life, era, role, songs, reviewed, kid_text, pic, face }
// 카드가 없거나 모양이 틀리면 null(퀴즈가 옛 파일로 돌아간다). 순수 함수(시험: node app/quizcards.test.mjs).

// 카드 지역 → 퀴즈 대륙(보기 고를 때 '가까운 나라' 묶음)
const CONTINENT = {
  korea: '아시아', 'east-asia': '아시아', 'south-asia': '아시아', 'middle-east': '아시아',
  europe: '유럽', africa: '아프리카', americas: '아메리카', oceania: '오세아니아',
};

// 카드 where는 땅 가운데라 수도와 대륙이 다른 나라만 고친다(러시아: 땅 가운데는 시베리아, 수도 모스크바는 유럽)
const CONTINENT_BY_ISO = { RU: '유럽' };

const str = (s) => (typeof s === 'string' && s.trim() ? s : null);

function tagValues(card, prefix) {
  return (Array.isArray(card.tags) ? card.tags : [])
    .filter((t) => typeof t === 'string' && t.startsWith(prefix)).map((t) => t.slice(prefix.length));
}

/** 그림 그린 인물 그림(색칠·스티커용 illustration)을 퀴즈 그림으로. 없으면 대표 그림 */
function personImage(card) {
  const ims = Array.isArray(card.images) ? card.images : [];
  return ims.find((im) => im && im.kind === 'illustration') || ims.find((im) => im && im.main) || null;
}

export function countryFromCard(c) {
  if (!c || c.type !== 'nation' || typeof c.iso !== 'string' || !/^[A-Z]{2}$/.test(c.iso)) return null;
  if (!str(c.name_ko) || !str(c.capital_ko)) return null;
  if (Array.isArray(c.tags) && c.tags.includes('quiz:hold')) return null; // 퀴즈에 아직 넣지 않은 나라(2026-12-18, CONTRACT.md tags)
  const w = c.where || {};
  return {
    iso: c.iso,
    id: c.id,
    name_ko: c.name_ko,
    capital_ko: c.capital_ko,
    region: CONTINENT_BY_ISO[c.iso] || CONTINENT[w.region] || null,
    kid_text: str(c.kid_text) || '',
    center: Number.isFinite(w.lat) && Number.isFinite(w.lng) ? [w.lat, w.lng] : null,
    reviewed: c.reviewed === true,
  };
}

export function personFromCard(c) {
  if (!c || c.type !== 'person' || !str(c.name_ko)) return null;
  const im = personImage(c);
  return {
    id: c.id,
    name_ko: c.name_ko,
    hanja: str(c.hanja),
    life: (c.when && str(c.when.text)) || null,
    era: tagValues(c, 'era:')[0] || null,
    role: str(c.role),
    songs: tagValues(c, 'song:'),
    reviewed: c.reviewed === true,
    kid_text: str(c.kid_text) || '',
    pic: im ? im.src : null,
    face: im && Array.isArray(im.face) ? im.face : null,
  };
}

/** 장소 카드 → 옛 content/landmarks.json 한 줄 모양(카드 뒷면이 쓰는 칸만) */
export function landmarkFullFromCard(c, shortId) {
  return {
    id: shortId,
    card: c.id,
    name: c.name_ko,
    place: str(c.place_text),
    line: str(c.kid_text),
    note: str(c.note),
    fact: str(c.fact),
    region: c.where ? c.where.region : null,
    yearText: c.when ? str(c.when.text) : null,
    reviewed: c.reviewed === true,
  };
}

/**
 * @param raw data/cards.json, quizLandmarks content/quiz/landmarks.json의 landmarks 배열(고르기 목록)
 * @returns { countries, landmarks, people, lmFull: Map } | null
 */
export function quizFromCards(raw, quizLandmarks) {
  if (!raw || !Array.isArray(raw.cards) || !raw.cards.length) return null;
  const byId = new Map();
  for (const c of raw.cards) if (c && typeof c.id === 'string') byId.set(c.id, c);
  const countries = [];
  const people = [];
  for (const c of byId.values()) {
    const k = countryFromCard(c);
    if (k) countries.push(k); // 옛 퀴즈처럼 검토 표시와 상관없이(국기·수도는 널리 확립된 사실만 담음)
    const p = personFromCard(c);
    if (p) people.push(p);
  }
  if (!countries.length) return null;
  const nameOfIso = new Map(countries.map((k) => [k.iso, k.name_ko]));
  const landmarks = [];
  const lmFull = new Map();
  for (const q of Array.isArray(quizLandmarks) ? quizLandmarks : []) {
    if (!q || typeof q.id !== 'string') continue;
    const c = byId.get(`l-${q.id}`);
    if (!c || c.type !== 'place' || c.reviewed !== true) continue;
    const iso = typeof c.iso === 'string' ? c.iso : q.iso;
    landmarks.push({ id: q.id, card: c.id, name_ko: c.name_ko, iso, country_ko: nameOfIso.get(iso) || q.country_ko || null });
    lmFull.set(q.id, landmarkFullFromCard(c, q.id));
  }
  return { countries, landmarks, people, lmFull };
}
