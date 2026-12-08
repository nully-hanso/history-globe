// node app/cardbooklist.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildList, countOf, borrowedImages, tabOf, mainImage } from './cardbooklist.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const cards = raw.cards;
const byId = new Map(cards.map((c) => [c.id, c]));
const visible = (c) => c.reviewed === true;

// 묶음 나누기
assert.equal(tabOf({ type: 'person' }), 'pe');
assert.equal(tabOf({ type: 'event' }), 'pe');
assert.equal(tabOf({ type: 'place' }), 'pn');
assert.equal(tabOf({ type: 'nation' }), 'pn');

// 인물·사건: 종류가 맞고, 때 순서
const pe = buildList(cards, { tab: 'pe', visible, tags: raw.tags });
assert.ok(pe.length > 100);
assert.ok(pe.every((c) => c.type === 'person' || c.type === 'event'));
const ys = pe.map((c) => c.when && Number.isInteger(c.when.from) ? c.when.from : null).filter((y) => y != null);
for (let i = 1; i < ys.length; i++) assert.ok(ys[i - 1] <= ys[i], `때 순서: ${ys[i - 1]} > ${ys[i]}`);

// 한국 + 세계 = 모두
const k = buildList(cards, { tab: 'pe', filter: 'korea', visible });
const w = buildList(cards, { tab: 'pe', filter: 'world', visible });
assert.equal(k.length + w.length, pe.length);
assert.ok(k.length > 0 && w.length > 0);

// 장소·나라: 우리나라가 앞
const pn = buildList(cards, { tab: 'pn', visible });
assert.ok(pn.every((c) => c.type === 'place' || c.type === 'nation'));
assert.equal(pn[0].where && pn[0].where.region, 'korea');
const nat = buildList(cards, { tab: 'pn', filter: 'nation', visible });
const bu = buildList(cards, { tab: 'pn', filter: 'built', visible });
const na = buildList(cards, { tab: 'pn', filter: 'nature', visible });
assert.equal(nat.length + bu.length + na.length, pn.length);

// 내 모음
const colored = new Set([pe[0].id, pe[3].id, pn[0].id]);
assert.deepEqual(buildList(cards, { tab: 'pe', filter: 'mine', colored, visible }).map((c) => c.id).sort(), [pe[0].id, pe[3].id].sort());
assert.deepEqual(countOf(cards, { tab: 'pe', colored, visible }), { got: 2, total: pe.length });

// 그림 빌리기: 그림이 없는 사건은 이어진 카드 그림을 빌린다(그림 없는 사건이 남아 있을 때만)
const bare = cards.filter((c) => c.type === 'event' && !mainImage(c) && borrowedImages(c, (id) => byId.get(id)).length);
for (const hm of bare) {
  const b = borrowedImages(hm, (id) => byId.get(id));
  assert.ok(b.length >= 1 && b.length <= 3, hm.id);
}
// 그림이 있는 사건(훈민정음 반포)은 자기 그림이 대표
assert.ok(mainImage(byId.get('e-hunminjeongeum-1446')));
assert.deepEqual(borrowedImages(null, () => null), []);

console.log('cardbooklist: ok');
