// 실행: node app/nationmap.test.mjs
// 나라 땅 모양(app/nationmap.js): 지구본에서 정면으로 본 모양이고, 정면 하나로 안 보이는 나라만 평평한 지도
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { front, unfront, placeNation } from './nationmap.js';

const { maps } = JSON.parse(readFileSync(new URL('../data/nation_maps.json', import.meta.url)));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

// 갔다가 돌아온다(날짜 변경선·극 가까이도)
for (const [lng, lat, lng0, lat0] of [[127, 37, 128, 36], [-175, 66, 170, 62], [30, 85, 10, 70], [-60, -50, -70, -30]]) {
  const p = front(lng, lat, lng0, lat0);
  const [d, back] = unfront(p.x, p.y, lat0);
  near(back, lat);
  near((((d + lng0 - lng) % 360) + 540) % 360 - 180, 0);
}
assert.equal(unfront(1, 1, 0), null, '지구 밖');

const wide = (id) => { const p = placeNation(maps[id]); return p.w / p.h; };
const [w, s, e, n] = maps['n-finland'].bbox;
assert.ok((e - w) / (n - s) > 1.1 && wide('n-finland') < 0.65, '핀란드는 세로로 길다');
assert.equal(placeNation(maps['n-russia']).globe, true);
assert.equal(placeNation(maps['n-france']).globe, true, '오늘날 프랑스는 본토와 코르시카만(tools/build_nation_maps.py MAINLAND)');
assert.equal(placeNation(maps['n-british-empire']).globe, false, '바다 건너 땅이 지구 반대편까지 있는 나라');
console.log('nationmap.test: 통과');
