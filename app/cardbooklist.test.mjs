// node app/cardbooklist.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildList, countOf, borrowedImages, tabOf, mainImage, groupOf } from './cardbooklist.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const cards = raw.cards;
const byId = new Map(cards.map((c) => [c.id, c]));
const visible = (c) => c.reviewed === true;

// 묶음 나누기
assert.equal(tabOf({ type: 'person' }), 'person');
assert.equal(tabOf({ type: 'event' }), 'event');
assert.equal(tabOf({ type: 'place' }), 'place');
assert.equal(tabOf({ type: 'nation' }), 'nation');

// 인물: 종류가 맞고, 때 순서 (옛 'pe'는 인물로)
const pe = buildList(cards, { tab: 'person', visible, tags: raw.tags });
assert.ok(pe.length > 100);
assert.ok(pe.every((c) => c.type === 'person'));
assert.deepEqual(buildList(cards, { tab: 'pe', visible, tags: raw.tags }).map((c) => c.id), pe.map((c) => c.id));
const ev = buildList(cards, { tab: 'event', visible, tags: raw.tags });
assert.ok(ev.length > 50 && ev.every((c) => c.type === 'event'));
const ys = pe.map((c) => c.when && Number.isInteger(c.when.from) ? c.when.from : null).filter((y) => y != null);
for (let i = 1; i < ys.length; i++) assert.ok(ys[i - 1] <= ys[i], `때 순서: ${ys[i - 1]} > ${ys[i]}`);

// 한국 + 세계 = 모두
const k = buildList(cards, { tab: 'event', filter: 'korea', visible });
const w = buildList(cards, { tab: 'event', filter: 'world', visible });
assert.equal(k.length + w.length, ev.length); // 세계 인물 50명은 아직 검토 전이라 인물 '세계'는 비어 있을 수 있다
assert.ok(k.length > 0 && w.length > 0);

// 장소: 우리나라가 앞, 건축 + 자연 = 모두
const pn = buildList(cards, { tab: 'place', visible });
assert.ok(pn.every((c) => c.type === 'place'));
assert.equal(pn[0].where && pn[0].where.region, 'korea');
const bu = buildList(cards, { tab: 'place', filter: 'built', visible });
const na = buildList(cards, { tab: 'place', filter: 'nature', visible });
assert.equal(bu.length + na.length, pn.length);
// 장소 '세계유산': 세계유산 표시가 있는 장소만, 우리나라가 앞
const he = buildList(cards, { tab: 'place', filter: 'heritage', visible });
assert.ok(he.length > 0 && he.every((c) => c.type === 'place' && c.heritage));
assert.equal(he.length, pn.filter((c) => c.heritage).length);
assert.equal(he[0].where && he[0].where.region, 'korea');
assert.equal(buildList(cards, { tab: 'place', filter: 'heritage', visible: () => true }).length, cards.filter((c) => c.type === 'place' && c.heritage).length);
// 나라: 우리나라가 앞, 한국 + 세계 = 모두
const nat = buildList(cards, { tab: 'nation', visible });
assert.ok(nat.every((c) => c.type === 'nation'));
assert.equal(nat[0].where && nat[0].where.region, 'korea');
assert.equal(buildList(cards, { tab: 'nation', filter: 'korea', visible }).length + buildList(cards, { tab: 'nation', filter: 'world', visible }).length, nat.length);

// 내 모음
const colored = new Set([pe[0].id, pe[3].id, pn[0].id]);
assert.deepEqual(buildList(cards, { tab: 'person', filter: 'mine', colored, visible }).map((c) => c.id).sort(), [pe[0].id, pe[3].id].sort());
assert.deepEqual(countOf(cards, { tab: 'person', colored, visible }), { got: 2, total: pe.length });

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

// 줄 묶음: 시대(A 세계 공통, B '한국' 거르기)·대륙. 줄 안에서 한 묶음이 두 번 끊겨 나오지 않는다
assert.equal(groupOf({ when: { from: 1397 } }, { tab: 'person' }), '중세');
assert.equal(groupOf({ when: { from: 1397 } }, { tab: 'person', filter: 'korea' }), '조선');
assert.equal(groupOf({ when: { from: -57 } }, { tab: 'event', filter: 'korea' }), '삼국');
assert.equal(groupOf({ when: { from: -58 } }, { tab: 'event', filter: 'korea' }), '선사·고조선');
assert.equal(groupOf({ when: { from: 1945 } }, { tab: 'event' }), '현대');
assert.equal(groupOf({}, { tab: 'person' }), '그 밖');
assert.equal(groupOf({ where: { region: 'europe' } }, { tab: 'place' }), '유럽');
for (const tab of ['person', 'event', 'place', 'nation']) {
  for (const filter of ['all', 'korea', 'world']) {
    const o = { tab, filter, visible, tags: raw.tags };
    const runs = [];
    for (const c of buildList(cards, o)) { const g = groupOf(c, o); if (runs[runs.length - 1] !== g) runs.push(g); }
    assert.equal(new Set(runs).size, runs.length, `${tab}/${filter} 묶음이 끊김: ${runs.join(' ')}`);
  }
}
console.log('cardbooklist 묶음: 통과');
