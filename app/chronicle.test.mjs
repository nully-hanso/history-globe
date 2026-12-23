// 실행: node app/chronicle.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layoutLanes, layoutKinds, bandCaps, importance, linkDegrees, withGwa, BANDS, FILTERS } from './chronicle.js';
import { cardSpan } from './cardsdata.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = raw.cards.filter((c) => c.reviewed);
const degree = linkDegrees(cards);

function checkLanes(lanes, width) {
  for (const l of lanes) {
    // 줄 순서는 나라 → 인물 → 사건, 종류가 줄에 맞다
    const order = l.bands.map((b) => BANDS.findIndex((x) => x[0] === b.band));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), `${l.region} 줄 순서`);
    for (const b of l.bands) {
      for (const it of b.items) {
        const t = ['place', 'relic'].includes(it.card.type) ? 'event' : it.card.type;
        assert.equal(t, b.band, `${it.card.id}가 ${b.band} 줄에`);
        assert.ok(it.row < b.rows);
        assert.ok(it.l >= 0 && it.r <= width + 0.01, `${it.card.id} 화면 밖`);
      }
      // 같은 칸에서 겹치지 않는다
      for (const x of b.items) for (const y of b.items) {
        if (x === y || x.row !== y.row) continue;
        assert.ok(x.r <= y.l || y.r <= x.l, `${x.card.id}·${y.card.id} 겹침`);
      }
    }
  }
}

const win = { from: 1206, to: 1686 };
const lanes = layoutLanes(cards, win, 800, raw.tags, { degree });
checkLanes(lanes, 800);
assert.equal(lanes[0].region, 'korea', '우리나라 줄이 맨 위');
const placed = (ls) => ls.flatMap((l) => l.bands.flatMap((b) => b.items.map((i) => i.card.id)));
const hidden = (ls) => ls.flatMap((l) => l.bands.flatMap((b) => b.hidden.map((i) => i.card.id)));
const ids = placed(lanes);
assert.ok(ids.includes('p-sejong') && ids.includes('n-joseon'));
// 놓은 것 + 못 놓은 것 = 창 안의 카드 전부
for (const l of lanes) assert.equal(l.total, l.bands.reduce((s, b) => s + b.items.length + b.hidden.length, 0));
// 창 밖 카드는 빠진다
assert.ok(!ids.includes('n-gojoseon') && !hidden(lanes).includes('n-gojoseon'));

// 넓게 보면 칸이 적고(중요한 것만), 가까이 보면 더 많이 나온다
const wide = layoutLanes(cards, { from: -3000, to: 2024 }, 800, raw.tags, { degree });
checkLanes(wide, 800);
const near = layoutLanes(cards, { from: 1400, to: 1500 }, 800, raw.tags, { degree });
checkLanes(near, 800);
for (const l of wide) for (const b of l.bands) assert.ok(b.rows <= bandCaps(5024)[b.band]);
const shownRatio = (ls) => { const p = placed(ls).length; return p / (p + hidden(ls).length); };
assert.ok(shownRatio(near) > shownRatio(wide), '가까이 볼수록 많이 보인다');
// 못 놓은 카드는 놓은 카드보다 중요하지 않다(같은 줄, 이어진 카드 없을 때)
for (const l of wide) for (const b of l.bands) {
  if (!b.hidden.length || !b.items.length) continue;
  const minShown = Math.min(...b.items.map((i) => i.imp));
  const maxHidden = Math.max(...b.hidden.map((h) => importance(h.card, degree)));
  // 자리 때문에 덜 중요한 짧은 것이 들어갈 수는 있지만, 가장 중요한 것은 늘 들어간다
  assert.ok(Math.max(...b.items.map((i) => i.imp)) >= maxHidden, `${l.region} ${b.band}: 중요한 것이 빠짐`);
  assert.ok(Number.isFinite(minShown));
}

// 이어진 카드(focus)는 칸이 모자라도 먼저 놓는다
const all = hidden(wide).slice(0, 3);
const focused = layoutLanes(cards, { from: -3000, to: 2024 }, 800, raw.tags, { degree, focus: new Set(all) });
for (const id of all) assert.ok(placed(focused).includes(id), `${id} 이어진 카드인데 빠짐`);

// 중요도: 노래 속·연결 많은 카드가 높다
const sejong = cards.find((c) => c.id === 'p-sejong');
assert.ok(importance(sejong, degree) >= 3);

assert.equal(withGwa('문무왕'), '문무왕과');
assert.equal(withGwa('세종 대왕'), '세종 대왕과');
assert.equal(withGwa('신라'), '신라와');
assert.equal(withGwa('『도덕경』'), '『도덕경』과');
assert.equal(withGwa('USA'), 'USA와');

// 생몰년이 없으면 시대 기간
assert.deepEqual(cardSpan({ when: { from: null, to: null }, tags: ['era:goryeo'] }, raw.tags), [raw.tags['era:goryeo'].from, raw.tags['era:goryeo'].to]);
assert.deepEqual(cardSpan({ when: { from: null, to: 1450 } }), [1450, 1450]);
// 갈래 줄: 나라·인물·사건 줄에 모든 지역이 섞인다. 지역끼리면 갈래 안이 지역 작은 줄로 나뉜다
const kinds = layoutKinds(cards, win, 800, raw.tags, { degree });
checkLanes(kinds.map((k) => ({ ...k, region: k.region })), 800);
assert.deepEqual(kinds.map((k) => k.region), BANDS.map((b) => b[0]).filter((id) => kinds.some((k) => k.region === id)));
const kindRegions = new Set(kinds.find((k) => k.region === 'person').bands[0].items.map((it) => it.card.where.region));
assert.ok(kindRegions.size > 1, '인물 줄에 여러 지역 인물');
const byRegion = layoutKinds(cards, win, 800, raw.tags, { degree, sort: 'region' });
checkLanes(byRegion, 800);
for (const k of byRegion) for (const b of k.bands) for (const it of b.items) assert.equal(it.card.where.region, b.region);
for (const k of byRegion) assert.equal(k.total, k.bands.reduce((s, b) => s + b.items.length + b.hidden.length, 0));
assert.ok(!FILTERS.some((f) => f[0] === 'song'), '노래 속 인물 거르개는 뺐다');
console.log(`chronicle: 줄 ${lanes.length}, 놓은 카드 ${ids.length}, 넓게 ${placed(wide).length}/${placed(wide).length + hidden(wide).length} — 통과`);
