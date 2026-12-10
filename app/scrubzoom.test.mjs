// 실행: node app/scrubzoom.test.mjs — 끄는 속도로 펼치고 접기
import assert from 'node:assert/strict';
import { createScrubZoom, speedLimits } from './scrubzoom.js';

// 손가락을 speed(px/초)로 ms 동안 움직인다(16ms마다 한 번)
function run(g, s, speed, ms, jitter = 0) {
  let out;
  for (let k = 0; k < ms / 16; k++) {
    s.t += 16;
    s.x += (speed * 16) / 1000 + (k % 2 ? jitter : -jitter);
    out = g.update(s.t, s.x);
  }
  return out;
}

// 기준은 막대 폭에 따라: 폰(340px)은 낮게, 아이패드(1000px)는 높게
assert.deepEqual(speedLimits(340), { slow: 40, fast: 220 });
assert.deepEqual(speedLimits(1000), { slow: 90, fast: 500 });

{
  // 아이패드: 빨리 끌면 전체 시대 그대로
  const g = createScrubZoom(1000);
  const s = { t: 0, x: 100 };
  g.start(0, 100);
  assert.equal(run(g, s, 600, 800), false, '빠르면 안 펼침');
  // 멈추면 잠시 뒤 펼침(바로는 아님)
  assert.equal(run(g, s, 0, 150), false, '멈춘 지 얼마 안 되면 아직');
  assert.equal(run(g, s, 0, 400), true, '멈추면 펼침');
  // 천천히 끌어도 펼친 채(빠름 기준 밑)
  assert.equal(run(g, s, 200, 1000), true, '천천히는 펼친 채');
  // 손을 떼지 않고 빨리 끌면 다시 전체 시대
  assert.equal(run(g, s, 900, 250), false, '빨라지면 접음');
}

{
  // 처음부터 천천히 끌면 펼침
  const g = createScrubZoom(1000);
  const s = { t: 0, x: 100 };
  g.start(0, 100);
  assert.equal(run(g, s, 50, 600), true, '천천히 끌면 펼침');
}

{
  // 흔들리는 손(중간 속도 + 떨림)은 펼친 상태에서 깜빡이지 않는다
  const g = createScrubZoom(1000);
  const s = { t: 0, x: 100 };
  g.start(0, 100);
  run(g, s, 0, 500);
  assert.equal(g.zoomed, true);
  let flips = 0, prev = true;
  for (let i = 0; i < 60; i++) {
    const z = run(g, s, i % 2 ? 300 : 120, 50, 1.5);
    if (z !== prev) flips++;
    prev = z;
  }
  assert.equal(flips, 0, '중간 속도 흔들림에 그대로');
}

{
  // 순간 튐(한 번 휙)으로는 접지 않는다
  const g = createScrubZoom(1000);
  const s = { t: 0, x: 100 };
  g.start(0, 100);
  run(g, s, 0, 500);
  s.t += 16; s.x += 30; // 16ms에 30px 한 번
  assert.equal(g.update(s.t, s.x), true, '한 번 튀어도 그대로');
  assert.equal(run(g, s, 60, 300), true);
}

{
  // 접은 직후 바로 멈춰도 곧바로 다시 펼치지 않는다(유지 시간)
  const g = createScrubZoom(1000);
  const s = { t: 0, x: 100 };
  g.start(0, 100);
  run(g, s, 0, 500);
  run(g, s, 1200, 200);
  assert.equal(g.zoomed, false);
  assert.equal(run(g, s, 0, 200), false, '접은 직후엔 그대로');
  assert.equal(run(g, s, 0, 500), true, '조금 뒤 다시 펼침');
}

{
  // 폰: 막대 끝에서 끝(340px)을 1초에 끌면 접힌다
  const g = createScrubZoom(340);
  const s = { t: 0, x: 20 };
  g.start(0, 20);
  run(g, s, 0, 500);
  assert.equal(g.zoomed, true);
  assert.equal(run(g, s, 340, 300), false, '폰에서도 빨리 끌면 접힘');
}

console.log('scrubzoom ok');
