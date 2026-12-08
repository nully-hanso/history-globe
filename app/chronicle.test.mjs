// 실행: node app/chronicle.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layoutLanes } from './chronicle.js';
import { cardSpan } from './cardsdata.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = raw.cards.filter((c) => c.reviewed);
const lanes = layoutLanes(cards, { from: 1206, to: 1686 }, 800, raw.tags);
assert.equal(lanes[0].region, 'korea', '우리나라 줄이 맨 위');
const ids = lanes.flatMap((l) => l.items.map((i) => i.card.id));
assert.ok(ids.includes('p-sejong') && ids.includes('n-joseon'));
// 같은 칸에서 칩이 겹치지 않는다
for (const l of lanes) {
  const rows = new Map();
  for (const it of l.items) {
    const list = rows.get(it.row) || [];
    for (const o of list) assert.ok(it.x >= Math.max(o.x + o.w, o.x2), `${it.card.id}·${o.card.id} 겹침`);
    list.push(it); rows.set(it.row, list);
  }
  for (const it of l.items) assert.ok(it.x >= 0 && it.x + it.w <= 800 + 0.01);
}
// 창 밖 카드는 빠진다
assert.ok(!ids.includes('n-gojoseon'));
// 생몰년이 없으면 시대 기간
assert.deepEqual(cardSpan({ when: { from: null, to: null }, tags: ['era:goryeo'] }, raw.tags), [raw.tags['era:goryeo'].from, raw.tags['era:goryeo'].to]);
assert.deepEqual(cardSpan({ when: { from: null, to: 1450 } }), [1450, 1450]);
console.log(`chronicle: 줄 ${lanes.length}, 카드 ${ids.length} — 통과`);
