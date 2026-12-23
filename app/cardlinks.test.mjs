// 실행: node app/cardlinks.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardLinks, overlap, distKm, storedLinks } from './cardlinks.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = raw.cards;
const by = new Map(cards.map((c) => [c.id, c]));
const links = (id) => cardLinks(by.get(id), cards, { rels: raw.rels });
const ids = (gs) => gs.flatMap((g) => g.items.map((i) => i.id));

assert.equal(overlap([1545, 1598], [1592, 1598]), 6);
assert.ok(overlap([1, 10], [20, 30]) < 0);
assert.ok(Math.abs(distKm({ where: { lat: 37.5, lng: 127 } }, { where: { lat: 35.1, lng: 129 } }) - 320) < 30);

// 2026-12-12 결정: 같은 때라는 이유만으로 잇는 칩은 없다(같은 때 다른 곳은 연표 단추로)
// 이순신: 저장된 두 해전 + 그때 있던 나라. 같은 때 살았던 사람·다른 지역 칩은 없다
const sun = links('p-i-sunsin');
assert.deepEqual(sun.map((g) => g.key), ['rel', 'here']);
assert.ok(ids(sun).includes('e-hansando-1592'));
assert.ok(sun[1].items.some((i) => i.type === 'nation' && i.word === '그때 있던 나라'));
const TIME_ONLY = ['같은 때 살았어요', '그때 살았어요', '살았을 때 일어났어요', '비슷한 때 일어났어요', '같은 해에 일어났어요', '같은 시대예요', '그때 일어났어요'];
for (const c of cards) {
  if (c.reviewed !== true) continue;
  const gs = cardLinks(c, cards, { rels: raw.rels });
  assert.ok(gs.every((g) => g.key === 'rel' || g.key === 'here'), `${c.id}: 같은 때 다른 곳 묶음이 남아 있어요`);
  for (const g of gs.filter((x) => x.key === 'here')) {
    for (const i of g.items) assert.ok(!TIME_ONLY.includes(i.word), `${c.id} → ${i.id}: 때만 같은 칩 '${i.word}'`);
  }
}
// 동아시아 이웃 나라는 계산 칩이 아니라 저장된 흐름 링크로: 살수 대첩 ↔ 수나라
assert.ok(storedLinks(by.get('e-salsu-612'), raw.rels).some((s) => s.id === 'n-sui'));
assert.ok(storedLinks(by.get('n-sui'), raw.rels).some((s) => s.id === 'e-salsu-612'));
// 삼국 통일 흐름: 문무왕 → 태종 무열왕(아버지), 태종 무열왕 → 김유신
assert.ok(ids(links('p-munmu')).includes('p-taejong-muyeol'));
assert.ok(ids(links('p-taejong-muyeol')).includes('p-gim-yusin'));

// 한 카드가 두 번 나오지 않고, 자기 자신은 없고, 검토 안 된 카드는 없다
for (const c of cards) {
  if (c.reviewed !== true) continue;
  const all = ids(cardLinks(c, cards, { rels: raw.rels }));
  assert.equal(new Set(all).size, all.length, c.id);
  assert.ok(!all.includes(c.id), c.id);
  assert.ok(all.every((id) => by.get(id) && by.get(id).reviewed === true), c.id);
}

// 저장된 관계는 back(반대쪽 말)도 읽는다
assert.ok(storedLinks(by.get('n-gaya'), raw.rels).some((s) => s.id === 'p-gimsuro' && s.word === '세운 사람'));

// 종교·책 카드로 이어진다: 석가모니→불교, 노자→『도덕경』
assert.ok(ids(links('p-buddha')).includes('e-buddhism-begins'));
assert.ok(ids(links('p-laozi')).includes('e-daodejing'));

// 이어진 카드가 하나도 없는 검토된 카드 수를 본다(때만 같은 칩을 뺀 뒤 흐름 링크로 채울 일거리)
const reviewed = cards.filter((c) => c.reviewed === true);
const none = reviewed.filter((c) => ids(cardLinks(c, cards, { rels: raw.rels })).length === 0);
assert.ok(none.length / reviewed.length < 0.05, `이어진 카드가 없는 카드 ${none.length}장`);
console.log('cardlinks ok');

// 나라의 유물은 임금이 많아도 '이어진 카드' 맨 앞에(2026-12-23)
{
  const raw = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
  const js = raw.cards.find((c) => c.id === 'n-joseon');
  const [g] = cardLinks(js, raw.cards, { rels: raw.rels });
  if (g.items[0].id !== 'l-relic-moon-jar') throw new Error('조선 카드의 첫 이어진 카드가 달항아리가 아니에요');
}
