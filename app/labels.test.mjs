// 실행: node app/labels.test.mjs — 핀 묶기와 이름표 자리
import assert from 'node:assert/strict';
import { placePinLabels, clusterPoints } from './labels.js';

const box = (p, a, w, h) => ({ l: p.x + a.dx - w / 2, r: p.x + a.dx + w / 2, t: p.y + a.dy - h / 2, b: p.y + a.dy + h / 2 });
const overlap = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

// 가까운 핀은 한 묶음(사슬), 먼 핀은 따로
const g = clusterPoints([{ x: 100, y: 100 }, { x: 120, y: 100 }, { x: 145, y: 100 }, { x: 300, y: 300 }], 34);
assert.deepEqual(g, [[0, 1, 2], [3]]);

// 혼자 선 핀 둘: 이름표는 서로·점과 겹치지 않고 점 바로 옆(30px 안)
const pins = [{ x: 300, y: 300 }, { x: 300, y: 360 }];
const at = placePinLabels(pins.map((p) => ({ ...p, w: 110, h: 19 })), pins, 30, { w: 800, h: 600 });
assert.ok(at.every(Boolean));
const rects = at.map((a, i) => box(pins[i], a, 110, 19));
assert.ok(!overlap(rects[0], rects[1]));
for (const a of at) assert.ok(Math.abs(a.dy) <= 30 && Math.abs(a.dx) <= 80, '가까이');

// 화면 밖으로는 놓지 않는다(아래 끝 핀은 위로)
const edge = placePinLabels([{ x: 400, y: 590, w: 80, h: 19 }], [{ x: 400, y: 590 }], 30, { w: 800, h: 600 });
assert.ok(edge[0].dy < 0);
console.log('labels: 핀 묶기·이름표 자리 — 통과');
