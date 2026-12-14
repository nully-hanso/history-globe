// 3D 모형 출처 한 줄(modelCredit)과 모형 있음 검사(hasModel). node app/model3d.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { modelCredit, hasModel, panStep, eyePhi } from './model3d.js';

assert.equal(modelCredit({ model_info: { credit: '한소쌤 (AI 생성 + 블렌더 모델링)', license: 'own' } }), '3D 모형: 한소쌤 (AI 생성 + 블렌더 모델링)');
assert.equal(modelCredit({ model_info: { credit: 'ianicolo, Sketchfab', license: 'CC BY 4.0' } }), '3D 모형: ianicolo, Sketchfab · CC BY 4.0');
assert.equal(modelCredit({ model_info: { credit: '  ', license: 'CC0' } }), '');
assert.equal(modelCredit({}), '');
assert.equal(modelCredit(null), '');
assert.ok(hasModel({ type: 'place', model: 'app/models/dabotap.glb' }));
assert.ok(!hasModel({ type: 'place', model: 'https://example.com/x.glb' }));
assert.ok(!hasModel({ type: 'person', model: 'app/models/dabotap.glb' }));

// 패닝: 손을 오른쪽으로 끌면 보는 점은 왼쪽(right<0), 아래로 끌면 위로(up>0). 거리에 비례
const a = panStep(100, 50, 4, 32, 800);
assert.ok(a.right < 0 && a.up > 0);
assert.ok(Math.abs(panStep(100, 0, 8, 32, 800).right / a.right - 2) < 1e-9);
// 눈높이(0.01)에서 위쪽 보는 점(1)을 보면 아래에서 올려다본다(음수 각)
assert.ok(eyePhi(0.01, 1, 5) < 0);
assert.ok(Math.abs(eyePhi(1, 1, 5)) < 1e-9);
// 패닝은 여러 번 요청했는데 빠졌던 기능(2026-12-14): 두 손가락 옮기기·처음 보기·피규어가 빠지면 실패
const src = fs.readFileSync(new URL('./model3d.js', import.meta.url), 'utf8');
for (const must of ['pan(m.x - panLast.x', "'처음 보기'", 'makeFigure', 'height_m']) assert.ok(src.includes(must), `model3d.js에서 빠짐: ${must}`);
console.log('model3d: ok');
