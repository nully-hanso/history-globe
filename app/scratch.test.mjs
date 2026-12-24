// 실행: node app/scratch.test.mjs
// 동전 긁기 셈(app/scratch.js): 덮였던 점만 세고, 그림 자리는 CSS object-fit·position·padding과 같다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { opaqueCells, clearedRatio, fitRect, CLEAR_AT, LOCKED_CONTRAST, LOCKED_BRIGHT, lockedValue } from './scratch.js';

// 잠긴 그림: 긁기 캔버스와 CSS(--hg-locked)가 같은 값이어야 화면마다 같은 카드가 같게 보인다
const near = (a, b, m, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${m || ''} ${a} ≈ ${b}`);
const tok = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
assert.equal(Number(tok.match(/--hg-locked-k:\s*([\d.]+)/)[1]), LOCKED_CONTRAST, 'tokens.css --hg-locked-k = scratch.js LOCKED_CONTRAST');
assert.equal(Number(tok.match(/--hg-locked-b:\s*([\d.]+)/)[1]), LOCKED_BRIGHT, 'tokens.css --hg-locked-b = scratch.js LOCKED_BRIGHT');
near(lockedValue(0, 0, 0), 95.3, '검정 → 어두운 회색', 0.01);
near(lockedValue(255, 255, 255), 197.94, '흰색 → 밝은 회색', 0.01);
near(lockedValue(255, 255, 255, 1, 1), 255);
near(lockedValue(0, 0, 0, 1, 1), 0);
near(lockedValue(0, 255, 0, 1, 1), 0.7152 * 255, 'CSS grayscale와 같은 BT.709 밝기');
near(lockedValue(127.5, 127.5, 127.5, 0.5, 1), 127.5, '대비를 줄여도 가운데 회색은 그대로');
near(lockedValue(255, 255, 255, 0.5, 1), 191.25);


// 24×24 덮개: 왼쪽 절반만 불투명(투명 바탕은 '이미 긁힌 것'으로 세지 않는다)
const w = 24, h = 24;
const data = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) data[(y * w + x) * 4 + 3] = 255;
const cells = opaqueCells(data, w, h, 6);
assert.equal(cells.length, 8, '6칸 간격 4×4 점 가운데 왼쪽 절반');
assert.equal(clearedRatio(data, cells), 0);

// 위쪽 절반을 긁으면 덮였던 점의 절반
for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x++) data[(y * w + x) * 4 + 3] = 0;
assert.equal(clearedRatio(data, cells), 0.5);
assert.ok(clearedRatio(data, cells) < CLEAR_AT, '절반은 아직 다 긁은 것이 아니다');
assert.equal(clearedRatio(data, []), 1, '셀 점이 없으면 다 긁은 것');

// 기본(가운데 cover) = 예전 card.js 계산
assert.deepEqual(fitRect(200, 100, 100, 100), { x: -50, y: 0, w: 200, h: 100 });
// contain + 아래 붙이기(cardbook.css fit-cover: object-position 50% 100%)
assert.deepEqual(fitRect(100, 50, 100, 100, { fit: 'contain', ay: 1 }), { x: 0, y: 50, w: 100, h: 50 });
// contain + padding 폭의 10%(CSS padding %는 폭 기준)
assert.deepEqual(fitRect(100, 100, 100, 200, { fit: 'contain', pad: 0.1 }), { x: 10, y: 60, w: 80, h: 80 });
console.log('scratch.test: 통과');
