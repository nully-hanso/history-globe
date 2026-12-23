// node app/ailabel.test.mjs
// 그림 위 표시: AI로 만든 그림만 'AI 생성 이미지', 나중에 만든 옛 그림·초상·사진·유물은 '나중에 그린 그림'(app/card.js afterLabel)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterLabel } from './card.js';

const d = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const ims = (Array.isArray(d) ? d : d.cards).flatMap((c) => c.images || []);
const ill = ims.filter((im) => im.after && im.kind === 'illustration');
const old = ims.filter((im) => im.after && im.kind !== 'illustration');
assert.ok(ill.length >= 600 && old.length >= 80, `${ill.length} / ${old.length}`);
for (const im of ill) assert.equal(afterLabel(im), 'AI 생성 이미지', `${im.src}: illustration인데 made.text에 만든 도구가 없음(${im.made && im.made.text})`);
for (const im of old) assert.equal(afterLabel(im), '나중에 그린 그림', im.src);
// 사람이 손으로 그린 illustration·당대 그림
assert.equal(afterLabel({ after: true, kind: 'illustration', made: { text: '한소쌤이 연필로 그린 그림' } }), '나중에 그린 그림');
assert.equal(afterLabel({ after: true, kind: 'portrait', made: { text: 'AI로 복원한 초상' } }), '나중에 그린 그림');
assert.equal(afterLabel({ after: false, kind: 'illustration', made: { text: 'Flow' } }), '');
assert.equal(afterLabel(null), '');
console.log('ailabel ok', ill.length, old.length);
