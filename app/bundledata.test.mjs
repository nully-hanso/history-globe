// node app/bundledata.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUNDLES, KINDS, KOREA, bundleOf, bundleUrl, cardsOf, onKorea, startText } from './bundledata.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const by = new Map(raw.cards.map((c) => [c.id, c]));
for (const b of BUNDLES) {
  assert.ok(KINDS[b.kind], b.id);
  const ids = cardsOf(b);
  assert.equal(new Set(ids).size, ids.length, `${b.id}: 같은 카드가 두 번`);
  for (const id of [...ids, ...b.face]) assert.ok(by.get(id)?.reviewed, `${b.id}: ${id}가 없거나 숨긴 카드`);
  if (b.kind === 'flow') {
    assert.equal(b.why.length, ids.length - 1, `${b.id}: 까닭 수`);
    ids.reduce((a, id) => { const y = by.get(id).when.from; assert.ok(y >= a, `${b.id}: ${id} 차례`); return y; }, -Infinity);
    for (const id of ids) {
      const [x, y] = onKorea(by.get(id).where.lat, by.get(id).where.lng);
      assert.ok(x > 0 && x < KOREA.w && y > 0 && y < KOREA.h, `${id}가 지도 밖`);
    }
  }
  if (b.ties) for (const [p, q] of b.ties) {
    assert.ok(ids.indexOf(p) >= 0 && ids.indexOf(p) < ids.indexOf(q), `${p} → ${q}`);
  }
}
assert.equal(cardsOf(BUNDLES.find((b) => b.id === 'joseon-kings')).length, 27);
assert.equal(startText('기원전 9~5세기 무렵'), '기원전 9세기');
assert.equal(startText('발해 때(698년 ~ 926년)'), '발해 때');
assert.equal(startText('1592년 ~ 1598년'), '1592년');
assert.equal(startText('기원전 2333년'), '기원전 2333년');
assert.equal(bundleOf('p-sejong').id, 'sejong'); // 앞에 놓인 묶음이 먼저
assert.equal(bundleOf('l-relic-juryeonggu').id, 'korea-relics');
assert.equal(bundleOf('p-jang-yeongsil').id, 'sejong');
assert.equal(bundleOf('n-nope'), null);
assert.equal(bundleUrl(bundleOf('e-noryang-1598'), 'e-noryang-1598'), 'bundles.html?b=imjin&card=e-noryang-1598');
console.log('bundledata ok');
