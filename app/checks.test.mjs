// 실행: node app/checks.test.mjs
import assert from 'node:assert/strict';
import { mergeChecks } from './checkmerge.js';

// 파일도 줄도 없으면 모두 미확인
assert.equal(mergeChecks(null, null).size, 0);
assert.equal(mergeChecks({ checked: {}, hide: {} }, []).size, 0);

// 파일의 확인
const m1 = mergeChecks({ checked: { 'p-sejong': { at: '2026-12-13' }, 'bad id': {} } }, []);
assert.deepEqual([...m1.keys()], ['p-sejong']);

// Supabase 줄이 파일 위에 덮인다(거둔 확인은 지운다)
const m2 = mergeChecks({ checked: { 'p-sejong': { at: 'a' }, 'e-x': { at: 'b' } } }, [
  { card_id: 'p-sejong', checked: false, checked_at: 'c' },
  { card_id: 'l-jongmyo', checked: true, checked_at: 'd' },
  { card_id: 'nope', checked: true },
]);
assert.deepEqual([...m2.keys()].sort(), ['e-x', 'l-jongmyo']);
assert.equal(m2.get('l-jongmyo').at, 'd');
console.log('checks.test: 통과');
