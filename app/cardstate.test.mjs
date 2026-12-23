// 실행: node app/cardstate.test.mjs
// 카드 기록(찾은 말·색)은 늘기만 한다: 옛 사본이 저장해도 다른 화면이 먼저 남긴 기록이 지워지지 않는다.
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const { loadCardState, saveCardState } = await import('./card.js');

const stale = loadCardState('x');          // 옆 창 작은 카드가 먼저 읽어 둔 사본(빈 기록)
const big = loadCardState('x');            // 큰 카드: 다 찾고 긁어서 컬러
big.opened.add(0); big.opened.add(1); big.colored = true;
saveCardState('x', big);

stale.opened.add(0);                       // 옛 사본에서 말 하나를 누름
saveCardState('x', stale);

const now = loadCardState('x');
assert.deepEqual([...now.opened].sort(), [0, 1]);
assert.equal(now.colored, true);
assert.equal(stale.colored, true, '옛 사본도 최신을 따라잡는다');
console.log('cardstate.test: 통과');

// 그림 크게 보기 크기: 화면 안에, 원본까지만(작은 원본은 카드 안 크기까지), X와 안 겹치게
{
  const { bigSize } = await import('./card.js');
  const box = { w: 422, h: 413 };
  assert.deepEqual(bigSize(395, 518, 1180, 740, box), { w: 395, h: 518 }); // 원본보다 크게 안 늘림
  assert.deepEqual(bigSize(332, 265, 1180, 740, box), { w: 422, h: 337 }); // 카드에서 보던 것보다 작아지지 않음
  assert.equal(bigSize(1400, 626, 1180, 740, box).w, 1148); // 가로 그림은 위아래를 비운 칸
  assert.equal(bigSize(600, 804, 1180, 740, box).h, 708); // 세로 그림은 양옆을 비운 칸
}

// 겹친 그림: 앞은 제자리, 뒤는 바깥 끝만 peek만큼 보이고 반대쪽으로는 나오지 않는다(세로 앞 + 가로 뒤에서도)
{
  const { deckSpot } = await import('./card.js');
  const front = { w: 332, h: 444 };
  assert.deepEqual(deckSpot(0, front, front, 29), { x: 0, scale: 1, dim: 0 });
  for (const full of [{ w: 332, h: 221 }, { w: 332, h: 462 }, { w: 941, h: 628 }]) {
    const s = deckSpot(1, full, front, 29);
    const half = (full.w * s.scale) / 2;
    assert.equal(Math.round(s.x + half - front.w / 2), 29);
    assert.ok(s.x - half >= -front.w / 2 - 0.5);
    assert.ok(Math.round(deckSpot(-1, full, front, 29).x + s.x) === 0);
  }
}
