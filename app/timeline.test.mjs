// 연도 막대: 창을 옮겨도 바늘은 창 안 같은 자리(2026-12-15). node app/timeline.test.mjs
import assert from 'node:assert/strict';
import { detailPos, detailYear } from './years.js';
globalThis.location ??= { search: '', hostname: 'example.org' }; // config.js가 주소를 읽는다
const { windowLeft } = await import('./timeline.js');

// 창은 막대 밖으로 나가지 않고 폭은 그대로
assert.equal(windowLeft(50, 100, 24, 524), 50);
assert.equal(windowLeft(-30, 100, 24, 524), 24);
assert.equal(windowLeft(480, 100, 24, 524), 424);

// 창 안 10% 자리의 해는 창을 옮겨도 10% 자리에 남는다
const f = detailPos(1410, 1400, 1500);
for (const [a, b] of [[1400, 1500], [1600, 1700], [-500, -400]]) {
  const y = detailYear(f, a, b);
  assert.ok(Math.abs(detailPos(y, a, b) - f) < 0.02, `${a}~${b}: ${y}`);
}
console.log('timeline.test ok');
