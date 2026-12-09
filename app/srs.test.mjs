// 기억 주기(app/srs.js) 시험: node app/srs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { review, planRound, cleanSrs, seedFromWrong, dueText, dueCount, LEARN_MS, srsKey } from './srs.js';

const T0 = new Date(2026, 11, 8, 15, 0).getTime();
const DAY = 86400000;
function seq(seed = 1) { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; }

test('틀리면 상자 0, 10분 뒤 다시', () => {
  const s = {};
  const r = review(s, 'flag', 'KR', false, T0);
  assert.equal(r.b, 0);
  assert.equal(r.due, T0 + LEARN_MS);
  assert.equal(r.w, 1);
});

test('처음 맞히면 상자 2(3일 뒤 0시), 맞힐수록 간격이 길어진다', () => {
  const s = {};
  let r = review(s, 'flag', 'KR', true, T0);
  assert.equal(r.b, 2);
  assert.equal(r.due, new Date(2026, 11, 11).getTime());
  r = review(s, 'flag', 'KR', true, r.due);
  assert.equal(r.b, 3);
  assert.equal(r.due, new Date(2026, 11, 18).getTime());
  for (let k = 0; k < 10; k++) r = review(s, 'flag', 'KR', true, r.due);
  assert.equal(r.b, 6);
});

test('틀린 뒤 맞히면 상자 1(내일), 또 맞히면 상자 2', () => {
  const s = {};
  review(s, 'person', 'p-a', false, T0);
  let r = review(s, 'person', 'p-a', true, T0 + LEARN_MS);
  assert.equal(r.b, 1);
  assert.equal(r.due, new Date(2026, 11, 9).getTime());
  r = review(s, 'person', 'p-a', true, r.due);
  assert.equal(r.b, 2);
});

test('판 고르기: 때 된 문제 먼저(60%까지), 나머지는 새 문제', () => {
  const s = {};
  for (const id of ['A', 'B', 'C', 'D', 'E']) review(s, 'flag', id, false, T0 - DAY);
  review(s, 'flag', 'F', true, T0); // 아직 때가 아님
  const ids = 'ABCDEFGHIJKLMNOP'.split('');
  const plan = planRound(s, { flag: ids }, 5, T0, seq());
  assert.equal(plan.length, 5);
  assert.equal(plan.filter((p) => p.why === 'due').length, 3);
  assert.equal(plan.filter((p) => p.why === 'new').length, 2);
  assert.ok(!plan.some((p) => p.id === 'F'));
  assert.equal(new Set(plan.map((p) => p.id)).size, 5);
});

test('새 문제가 없으면 남은 때 된 문제, 그다음 곧 때가 될 문제로 채운다', () => {
  const s = {};
  review(s, 'flag', 'A', false, T0 - DAY);
  review(s, 'flag', 'B', true, T0);
  review(s, 'flag', 'C', true, T0); review(s, 'flag', 'C', true, T0);
  const plan = planRound(s, { flag: ['A', 'B', 'C'] }, 3, T0, seq());
  assert.deepEqual(plan.map((p) => p.id).sort(), ['A', 'B', 'C']);
  const whyB = plan.find((p) => p.id === 'B').why;
  assert.equal(whyB, 'early');
});

test('섞인 판: 새 문제는 여러 갈래에서 나온다', () => {
  const pools = { flag: 'ABCDEFGHIJ'.split(''), person: 'abcdefghij'.split('') };
  const plan = planRound({}, pools, 10, T0, seq(7));
  assert.equal(plan.length, 10);
  assert.ok(plan.some((p) => p.kind === 'flag') && plan.some((p) => p.kind === 'person'));
});

test('옛 오답노트 옮기기·기록 다듬기', () => {
  const s = seedFromWrong(cleanSrs({ 'flag:KR': { b: 9, due: 5 }, bad: 1, 'x:y': null }), [
    { kind: 'capital', id: 'FR', wrongCount: 2, rightStreak: 1 },
    { kind: 'flag', id: 'KR', wrongCount: 1, rightStreak: 0 },
  ], T0);
  assert.equal(s['flag:KR'].b, 6);
  assert.equal(s['flag:KR'].due, 5);
  assert.deepEqual(s['capital:FR'], { b: 1, due: T0, n: 3, w: 2 });
  assert.equal(Object.keys(s).length, 2);
  assert.equal(dueCount(s, { flag: ['KR'], capital: ['FR', 'DE'] }, T0), 2);
});

test('다시 낼 때 글', () => {
  assert.equal(dueText({ due: T0 }, T0), '지금 다시 풀 수 있어요');
  assert.equal(dueText({ due: T0 + LEARN_MS }, T0), '조금 뒤에 다시');
  assert.equal(dueText({ due: new Date(2026, 11, 9).getTime() }, T0), '내일 다시');
  assert.equal(dueText({ due: new Date(2026, 11, 11).getTime() }, T0), '3일 뒤에 다시');
  assert.equal(srsKey('flag', 'KR'), 'flag:KR');
});

test('기억노트: 맞힌 문제는 기억했어요, 오답노트에 남은 문제는 빠진다', async () => {
  const { knownItems } = await import('./srs.js');
  const s = {};
  review(s, 'flag', 'KR', true, T0); // 처음 맞힘 → 상자 2
  review(s, 'person', 'p-sejong', false, T0); // 틀림 → 상자 0
  review(s, 'landmark', 'colosseum', false, T0);
  review(s, 'landmark', 'colosseum', true, T0 + LEARN_MS); // 틀린 뒤 한 번 맞힘 → 상자 1, 아직 오답노트
  const wrong = [{ kind: 'person', id: 'p-sejong' }, { kind: 'landmark', id: 'colosseum' }];
  const k = knownItems(s, wrong);
  assert.deepEqual(k.map((x) => `${x.kind}:${x.id}`), ['flag:KR']);
  // 오답노트에서 졸업하면 기억했어요로
  const k2 = knownItems(s, [{ kind: 'person', id: 'p-sejong' }]);
  assert.deepEqual(k2.map((x) => `${x.kind}:${x.id}`), ['landmark:colosseum', 'flag:KR']);
});
