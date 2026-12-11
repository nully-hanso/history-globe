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
