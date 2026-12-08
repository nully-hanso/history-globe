// 카드 합본(data/cards.json, CONTRACT.md '카드' 절)을 읽어 id로 찾는 표를 만든다.
// 옛 id(aliases)로 찾아도 새 카드가 나온다. 파일이 아직 없으면 null.

/**
 * @param {string} base  저장소 뿌리까지의 경로('' 또는 '../')
 * @returns {Promise<null | { cards, rels, tags, get(id), resolve(id) }>}
 */
export async function loadCards(base = '', url = 'data/cards.json') {
  let data;
  try {
    const res = await fetch(base + url, { cache: 'no-cache' });
    if (!res.ok) return null;
    data = await res.json();
  } catch {
    return null;
  }
  return indexCards(data);
}

/** 합본 객체에서 찾기 표를 만든다(시험·데모용으로 따로 씀) */
export function indexCards(data) {
  const cards = Array.isArray(data) ? data : data.cards || [];
  const byId = new Map(cards.map((c) => [c.id, c]));
  const alias = new Map(Object.entries((data && data.alias) || {}));
  for (const c of cards) for (const a of c.aliases || []) if (!alias.has(a)) alias.set(a, c.id);
  const resolve = (id) => (byId.has(id) ? id : alias.get(id) || null);
  return {
    cards,
    rels: (data && data.rels) || null,
    tags: (data && data.tags) || null,
    resolve,
    get: (id) => byId.get(resolve(id)) || null,
  };
}
