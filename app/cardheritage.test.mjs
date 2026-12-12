// 실행: node app/cardheritage.test.mjs
// 유네스코 세계유산 표시(2026-12-12): 등재 줄, 등재 이름, 세계유산이 된 까닭, 접힌 판 이름
import assert from 'node:assert/strict';
import { heritageLine, heritageName, heritageWhy, storyTitle } from './card.js';

assert.equal(heritageLine({ year: 1995 }), '유네스코 세계유산 · 1995년 등재');
assert.equal(heritageLine({ year: 2015, parts: 8 }), '유네스코 세계유산 · 2015년 등재 · 모두 8곳');
assert.equal(heritageLine({ year: 2015, parts: 1 }), '유네스코 세계유산 · 2015년 등재');
assert.equal(heritageLine(null), '');
assert.equal(heritageLine({}), '');

assert.equal(heritageName({ name_ko: '경주역사유적지구' }, { name_ko: '첨성대' }), '경주역사유적지구');
assert.equal(heritageName({ name_ko: '종묘' }, { name_ko: '종묘' }), '');
assert.equal(heritageName(undefined, { name_ko: '종묘' }), '');

assert.equal(heritageWhy({ heritage: { why: ' 까닭이에요. ' } }), '까닭이에요.');
assert.equal(heritageWhy({ heritage: {} }), '');
assert.equal(heritageWhy({}), '');

assert.equal(storyTitle({ story: '이야기예요.' }), '이어진 이야기');
assert.equal(storyTitle({ heritage: { why: '까닭' } }), '세계유산이 된 까닭');

console.log('cardheritage: ok');
