// node app/cardsearch.test.mjs
import assert from 'node:assert/strict';
globalThis.location ??= { search: '', href: 'http://x/', hostname: 'x' };
const { cardEntries, altNames } = await import('./cardsearch.js');
const { buildIndex, searchIndex } = await import('./match.js');

const cards = [
  { id: 'p-sejong', type: 'person', name_ko: '세종대왕', when: { text: '1397~1450' } },
  { id: 'n-tang', type: 'nation', name_ko: '당', qids: ['Q9683'], when: { text: '618~907' } },
  { id: 'l-cheom', type: 'place', name_ko: '첨성대', when: { text: '7세기' } },
];
const alts = altNames({ polities: [{ qid: 'Q9683', ko: '당나라', alt: ['당 왕조'], en: 'Tang dynasty' }] });
const idx = buildIndex(cardEntries(cards, alts));
assert.equal(searchIndex(idx, '세종')[0].id, 'p-sejong');
assert.equal(searchIndex(idx, '당나라')[0].id, 'n-tang');
assert.equal(searchIndex(idx, 'tang')[0].id, 'n-tang');
assert.equal(searchIndex(idx, '첨성')[0].id, 'l-cheom');
assert.equal(searchIndex(idx, '첨서')[0].id, 'l-cheom'); // 입력 중인 글자
assert.equal(searchIndex(idx, '없는이름').length, 0);
console.log('cardsearch ok');
