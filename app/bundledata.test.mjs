// node app/bundledata.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUNDLES, KINDS, KOREA, bundleOf, bundleUrl, cardsOf, flowFrame, startText } from './bundledata.js';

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
    const frame = flowFrame(ids.map((id) => by.get(id).where));
    for (const id of ids) {
      const [x, y] = frame.at(by.get(id).where);
      assert.ok(x > 0 && x < KOREA.w && y > 0 && y < KOREA.h, `${id}가 지도 밖`);
    }
  }
  if (b.kind === 'same') {
    // 같은 때 묶음: 모든 카드의 때가 그 시기와 겹치고, 세계지도에 놓을 자리가 있어야 한다
    const [s, e] = b.span;
    for (const id of ids) {
      const w = by.get(id).when;
      assert.ok(Number.isFinite(w?.from), `${b.id}: ${id}에 때가 없어요`);
      assert.ok(w.from <= e && (w.to ?? w.from) >= s, `${b.id}: ${id}(${w.from}~${w.to})가 ${s}~${e}와 안 겹쳐요`);
      assert.ok(Number.isFinite(by.get(id).where?.lat) && Number.isFinite(by.get(id).where?.lng), `${b.id}: ${id}에 자리가 없어요`);
    }
    for (const id of Object.keys(b.met)) assert.ok(b.world.includes(id), `${b.id}: met의 ${id}가 세계 카드에 없어요`);
  }
  if (b.ties) for (const [p, q] of b.ties) {
    assert.ok(ids.indexOf(p) >= 0 && ids.indexOf(p) < ids.indexOf(q), `${p} → ${q}`);
  }
}
assert.equal(cardsOf(BUNDLES.find((b) => b.id === 'joseon-kings')).length, 27);
// 흐름 지도: 한반도 안이면 한반도 지도, 하얼빈·상하이·안시성처럼 밖이 있으면 넓은 지도
assert.equal(flowFrame([{ lat: 37.5, lng: 127 }, { lat: 35.1, lng: 129 }]).wide, false);
assert.equal(flowFrame([{ lat: 45.76, lng: 126.65 }, { lat: 31.22, lng: 121.47 }]).wide, true);
const wf = flowFrame([{ lat: 45.76, lng: 126.65 }, { lat: 31.22, lng: 121.47 }]);
assert.ok(Math.abs(wf.at({ lat: 37.5, lng: 127 })[0] - (wf.k / 100) * (127 - 124) * 79 - Number(wf.korea.match(/translate\(([-\d.]+)/)[1])) < 0.01); // 한반도 테두리와 점이 같은 자리
for (const id of ['independence', 'samguk-unification']) assert.ok(BUNDLES.find((b) => b.id === id)); 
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
// 화면 말(2026-12-23 부모): '같은 때' → '같은 시기'
assert.equal(KINDS.same, '같은 시기');
for (const b of BUNDLES.filter((x) => x.kind === 'same')) assert.ok(!/때$/.test(b.name), `${b.name}: 묶음 이름도 '시기'로`);
{
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.ok(read('../index.html').includes('같은 시기 다른 곳에서는'));
  assert.ok(read('./bundles.js').includes("same: '같은 시기'") && read('./bundles.js').includes('같은 시기예요'));
  assert.ok(read('./cardlinks.js').includes("'같은 시기에 있던 나라'"));
}
