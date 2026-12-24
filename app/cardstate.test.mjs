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

// 그림 크게 보기: 칸을 꽉 채우고(작은 그림은 1.6배까지, 카드 안보다 작지 않게), 커진 그림은 칸에 빈 곳을 남기지 않는다
{
  const { bigSize, zoomMax, holdIn } = await import('./card.js');
  const box = { w: 295, h: 260 };
  assert.deepEqual(bigSize(1200, 906, 390, 600, box), { w: 390, h: 294 }); // 가로 그림: 폭 끝까지
  assert.deepEqual(bigSize(600, 804, 390, 667, box), { w: 390, h: 523 }); // 세로 그림
  assert.equal(bigSize(600, 804, 820, 1000, box).h, 1000); // iPad: 높이 끝까지
  assert.deepEqual(bigSize(150, 150, 820, 1000, { w: 200, h: 200 }), { w: 240, h: 240 }); // 작은 그림은 1.6배
  assert.deepEqual(bigSize(100, 100, 820, 1000, { w: 300, h: 300 }), { w: 300, h: 300 }); // 카드 안에서 보던 만큼은
  assert.equal(zoomMax(1200, 390), 4);
  assert.equal(zoomMax(150, 240), 2);
  assert.equal(holdIn(-999, 800, 390, 195), -10); // 오른쪽 끝에서 멈춤
  assert.equal(holdIn(999, 800, 390, 195), 400); // 왼쪽 끝에서 멈춤
  assert.equal(holdIn(999, 300, 390, 195), 195); // 칸보다 작으면 제자리
}
