// 실행: node app/labels.test.mjs — 핀 이름표 자리(겹치면 옆으로 빼고 선)
import assert from 'node:assert/strict';
import { placePinLabels, leadLine } from './labels.js';

const box = (p, a, w, h) => ({ l: p.x + a.dx - w / 2, r: p.x + a.dx + w / 2, t: p.y + a.dy - h / 2, b: p.y + a.dy + h / 2 });
const overlap = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

// 거의 같은 자리의 핀 3개: 이름표가 서로·점과 겹치지 않고, 하나는 바로 아래, 나머지는 옆으로
const pins = [{ x: 300, y: 300 }, { x: 304, y: 302 }, { x: 298, y: 306 }];
const labels = pins.map((p) => ({ ...p, w: 110, h: 19 }));
const at = placePinLabels(labels, pins, 30, { w: 800, h: 600 });
assert.ok(at.every(Boolean), '모두 자리를 찾음');
assert.ok(at.some((a) => a.lead), '겹친 핀은 옆으로 빼고 선');
const rects = at.map((a, i) => box(pins[i], a, 110, 19));
for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) assert.ok(!overlap(rects[i], rects[j]), `${i}·${j} 겹침`);
for (const r of rects) for (const p of pins) assert.ok(!overlap(r, { l: p.x - 15, r: p.x + 15, t: p.y - 15, b: p.y + 15 }), '점과 겹침');

// 화면 밖으로는 놓지 않는다(아래 끝 핀은 위로)
const edge = placePinLabels([{ x: 400, y: 590, w: 80, h: 19 }], [{ x: 400, y: 590 }], 30, { w: 800, h: 600 });
assert.ok(edge[0].dy < 0);

// 선 길이: 오른쪽으로 60px 뺀 80px 이름표 → 가장자리까지 60-40, 점 반지름 10 빼고 10
const ln = leadLine(60, 0, 80, 19);
assert.equal(Math.round(ln.len), 10); assert.equal(ln.angle, 0);
console.log('labels: 핀 이름표 자리 — 통과');

// 같은 자리 핀 두 개는 벌려 놓는다(점끼리 22px 이상)
import { spreadClusters } from './labels.js';
const pts = [{ x: 100, y: 100 }, { x: 100, y: 100 }, { x: 300, y: 300 }];
const sp = spreadClusters(pts, 22);
const p0 = { x: 100 + sp[0].px, y: 100 + sp[0].py };
const p1 = { x: 100 + sp[1].px, y: 100 + sp[1].py };
assert.ok(Math.hypot(p0.x - p1.x, p0.y - p1.y) >= 22, '벌림');
assert.deepEqual(sp[2], { px: 0, py: 0 }, '혼자인 핀은 그대로');
console.log('labels: 같은 자리 핀 벌리기 — 통과');
