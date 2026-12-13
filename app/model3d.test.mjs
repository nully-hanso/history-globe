// 3D 모형 출처 한 줄(modelCredit)과 모형 있음 검사(hasModel). node app/model3d.test.mjs
import assert from 'node:assert/strict';
import { modelCredit, hasModel } from './model3d.js';

assert.equal(modelCredit({ model_info: { credit: '한소쌤 (AI 생성 + 블렌더 모델링)', license: 'own' } }), '3D 모형: 한소쌤 (AI 생성 + 블렌더 모델링)');
assert.equal(modelCredit({ model_info: { credit: 'ianicolo, Sketchfab', license: 'CC BY 4.0' } }), '3D 모형: ianicolo, Sketchfab · CC BY 4.0');
assert.equal(modelCredit({ model_info: { credit: '  ', license: 'CC0' } }), '');
assert.equal(modelCredit({}), '');
assert.equal(modelCredit(null), '');
assert.ok(hasModel({ type: 'place', model: 'app/models/dabotap.glb' }));
assert.ok(!hasModel({ type: 'place', model: 'https://example.com/x.glb' }));
assert.ok(!hasModel({ type: 'person', model: 'app/models/dabotap.glb' }));
console.log('model3d: ok');
