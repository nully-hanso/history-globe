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

// 이순신: 저장된 두 해전 + 조선 + 같은 때 사람 + 다른 지역
const sun = links('p-i-sunsin');
assert.deepEqual(sun.map((g) => g.key), ['rel', 'here', 'world']);
assert.ok(ids(sun).includes('e-hansando-1592'));
assert.ok(sun[1].items.some((i) => i.type === 'nation'), '그때 있던 나라');
assert.ok(sun[1].items.some((i) => i.type === 'person' && i.word === '같은 때 살았어요'));
// 같은 때 살았어요: 실제로 해가 겹친다
for (const i of sun[1].items.filter((x) => x.word === '같은 때 살았어요')) {
  const w = by.get(i.id).when;
  assert.ok(w.from <= 1598 && w.to >= 1545, i.id);
}
// 다른 곳은 지역마다 하나, 우리나라가 아닌 곳
const regs = sun[2].items.map((i) => by.get(i.id).where.region);
assert.equal(new Set(regs).size, regs.length);
assert.ok(!regs.includes('korea'));

// 세계 인물은 우리나라를 먼저 잇는다
const leo = links('p-leonardo-da-vinci');
const w = leo.find((g) => g.key === 'world');
assert.equal(by.get(w.items[0].id).where.region, 'korea');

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

// 살아 있는 사람(죽은 해 비어 있고 1900년 뒤 출생)도 '같은 때'로 잇는다
assert.ok(links('p-malala').some((g) => g.key === 'world'));
// 종교·책 카드로 이어진다: 석가모니→불교, 노자→『도덕경』
assert.ok(ids(links('p-buddha')).includes('e-buddhism-begins'));
assert.ok(ids(links('p-laozi')).includes('e-daodejing'));

// 거의 모든 검토된 카드가 둘 이상 이어진다
const reviewed = cards.filter((c) => c.reviewed === true);
const thin = reviewed.filter((c) => ids(cardLinks(c, cards, { rels: raw.rels })).length < 2);
assert.ok(thin.length / reviewed.length < 0.05, `이어진 카드가 적은 카드 ${thin.length}장`);
console.log('cardlinks ok');
