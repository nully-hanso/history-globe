// 퀴즈 기록 보존 시험: node app/quizstore.test.mjs
// 기록을 읽고 다듬고 다시 저장해도 스티커·스티커판·모은 카드·오답노트·기억 주기가 하나도 사라지지 않아야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeStore, STORE_V, takePending } from './quizstore.js';
import { review } from './srs.js';

const T0 = new Date(2026, 11, 9, 10, 0).getTime();
const roundTrip = (s) => normalizeStore(JSON.parse(JSON.stringify(s)), T0);

test('빈 기록·망가진 기록은 빈 칸으로 시작한다', () => {
  for (const raw of [null, undefined, [], 'x', 3]) {
    const s = normalizeStore(raw, T0);
    assert.deepEqual(s.stickers, []);
    assert.deepEqual(s.picks, []);
    assert.deepEqual(s.cards, { country: [], landmark: [], person: [] });
    assert.deepEqual(s.boards.free, { items: [], bg: 'sky' });
    assert.deepEqual(s.srs, {});
    assert.equal(s.v, STORE_V);
  }
});

test('v1 기록(이모지 스티커·오늘 푼 날)은 그대로 남는다', () => {
  const s = normalizeStore({ stickers: ['🦁', '🐯'], daily: '2026-12-08' }, T0);
  assert.deepEqual(s.stickers, ['🦁', '🐯']);
  assert.equal(s.daily, '2026-12-08');
  assert.equal(s.seq, 0);
});

test('스티커·스티커판·카드·오답노트·기억 주기는 읽고 저장해도 그대로', () => {
  const srs = {};
  review(srs, 'flag', 'KR', true, T0);
  review(srs, 'person', 'p-sejong', false, T0);
  const full = {
    v: 2, daily: '2026-12-09', seq: 3,
    stickers: ['🦄'],
    picks: [{ uid: 's1', kind: 'country', id: 'KR' }, { uid: 's2', kind: 'landmark', id: 'colosseum' }, { uid: 's3', kind: 'person', id: 'p-sejong' }],
    cards: { country: ['KR', 'FR'], landmark: ['colosseum'], person: ['p-sejong'] },
    wrong: [{ kind: 'person', id: 'p-sejong', wrongCount: 2, rightStreak: 1 }],
    boards: {
      map: { s1: { x: 0.4, y: 0.3 } },
      era: { s3: { era: 2 } },
      free: { bg: 'sea', items: [{ uid: 'e0', x: 0.2, y: 0.5, r: 10, z: 1 }] },
    },
    pending: [{ kind: 'country', id: 'FR' }],
    srs,
    dailyPlan: { date: '2026-12-09', items: [{ kind: 'flag', id: 'KR' }] },
  };
  const want = JSON.parse(JSON.stringify(full));
  let s = roundTrip(full);
  s = roundTrip(s);
  assert.deepEqual(s, want);
});

test('옛 오답노트만 있으면 기억 주기로 옮기되 오답노트도 남긴다', () => {
  const s = normalizeStore({ wrong: [{ kind: 'flag', id: 'FR', wrongCount: 3, rightStreak: 1 }] }, T0);
  assert.equal(s.wrong.length, 1);
  assert.deepEqual(s.srs['flag:FR'], { b: 1, due: T0, n: 4, w: 3 });
});

test('못 고른 스티커는 다음 판 스티커에 덮여 사라지지 않는다', () => {
  const s = normalizeStore({ pending: [{ kind: 'country', id: 'GONE' }, { kind: 'country', id: 'FR' }] }, T0);
  const ref = takePending(s, (r) => r.id !== 'GONE');
  assert.deepEqual(ref, { kind: 'country', id: 'FR' });
  assert.equal(s.pending, null);
  assert.equal(takePending(s, () => true), null);
  // quiz.js 결과 화면은 pending을 새 후보로 덮어쓰기 전에 남은 후보를 먼저 준다
  const src = readFileSync(new URL('./quiz.js', import.meta.url), 'utf8');
  const give = src.indexOf('if (left) givePick(left)');
  const take = src.indexOf('takePending(store, refExists)');
  const over = src.indexOf('store.pending = refs');
  assert.ok(take > 0 && give > take && over > give, 'quiz.js: takePending → givePick → store.pending = refs 순서');
});
