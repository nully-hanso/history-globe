// node app/puzzle.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  piecesFrom, cardsToNextPiece, revealedOf, gridSize, gridDims, snapped, makeEdges, pieceEdges, piecePath,
  rng, seedOf, bookPages, loadDone, markDone, STORE, REVEAL_ORDER,
  makeQuiz, helpDue, HELP_AFTER_MS, HELP_AFTER_MISSES, stepView, pageNums, swipeDir,
} from './puzzle.js';

// 조각: 컬러 카드 3장마다 1개
assert.equal(piecesFrom(0), 0);
assert.equal(piecesFrom(2), 0);
assert.equal(piecesFrom(3), 1);
assert.equal(piecesFrom(29), 9);
assert.equal(cardsToNextPiece(0), 3);
assert.equal(cardsToNextPiece(4), 2);
assert.equal(cardsToNextPiece(5), 1);

// 그림은 차례대로, 9조각씩
assert.equal(revealedOf(0, 0), 0);
assert.equal(revealedOf(0, 4), 4);
assert.equal(revealedOf(0, 12), 9);
assert.equal(revealedOf(1, 12), 3);
assert.equal(revealedOf(2, 12), 0);
assert.deepEqual([...REVEAL_ORDER].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);

// 단계: 3,3,4,4,5,5,6,6,7,7,8,8,8,8 / 폰은 5까지
assert.deepEqual([...Array(14).keys()].map((i) => gridSize(i)), [3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 8, 8]);
assert.deepEqual([...Array(10).keys()].map((i) => gridSize(i, true)), [3, 3, 4, 4, 5, 5, 5, 5, 5, 5]);

// 칸: 그림 모양을 따른다. 정사각형이면 n×n
for (let i = 0; i < 14; i++) assert.deepEqual(gridDims(i, 1), { cols: gridSize(i), rows: gridSize(i) });
assert.deepEqual(gridDims(5, NaN), { cols: 5, rows: 5 });
assert.deepEqual(gridDims(13, 1.6), { cols: 10, rows: 6 }); // 단계 8에서 멈춤, 넓은 그림은 가로가 더 많다
assert.deepEqual(gridDims(13, 1 / 1.6), { cols: 6, rows: 10 });
assert.deepEqual(gridDims(0, 4), { cols: 5, rows: 3 }); // 아주 넓어도 3 ~ n+2
for (let i = 0; i < 14; i++) for (const ar of [0.3, 0.6, 0.8, 1, 1.25, 1.6, 2, 3]) {
  const { cols, rows } = gridDims(i, ar);
  const n = gridSize(i);
  assert.ok(cols >= 3 && rows >= 3 && cols <= n + 2 && rows <= n + 2);
  if (ar >= 0.6 && ar <= 1.6) assert.ok(Math.abs(cols * rows - n * n) <= 2 * n + 1, `${i} ${ar}`); // 보통 비율이면 조각 수 ≈ n×n (아주 길면 3 ~ n+2에 잘려 적어진다)
  const ph = gridDims(i, ar, true);
  assert.ok(ph.cols <= 6 && ph.rows <= 6 && ph.cols * ph.rows <= 30); // 폰
}
assert.deepEqual(gridDims(13, 1.6, true), { cols: 6, rows: 4 });

// 붙기
assert.ok(snapped(100, 100, 108, 104, 10));
assert.ok(!snapped(100, 100, 112, 100, 10));

// 같은 씨앗 = 같은 모양
assert.deepEqual(makeEdges(6, 4, rng(seedOf('pz-a'))), makeEdges(6, 4, rng(seedOf('pz-a'))));

// 단계 3은 네모(4×3이어도): 모든 변이 곧고 path에 곡선이 없다
const e3 = makeEdges(4, 3, rng(1), false);
for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
  const e = pieceEdges(e3, r, c);
  assert.deepEqual(Object.values(e), [0, 0, 0, 0]);
  assert.ok(!piecePath(e, 50, 40, 15).includes('C'));
}

// 단계 4부터: 바깥은 곧고, 이웃끼리 볼록/오목이 맞물리고, 안쪽 변은 모두 볼록이나 오목
for (const [nc, nr] of [[4, 4], [5, 5], [7, 7], [7, 4], [3, 6]]) {
  const E = makeEdges(nc, nr, rng(seedOf('n' + nc + nr)));
  let curved = 0;
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
    const e = pieceEdges(E, r, c);
    if (r === 0) assert.equal(e.top, 0);
    if (c === 0) assert.equal(e.left, 0);
    if (r === nr - 1) assert.equal(e.bottom, 0);
    if (c === nc - 1) assert.equal(e.right, 0);
    if (c < nc - 1) { assert.equal(e.right, -pieceEdges(E, r, c + 1).left); assert.notEqual(e.right, 0); }
    if (r < nr - 1) { assert.equal(e.bottom, -pieceEdges(E, r + 1, c).top); assert.notEqual(e.bottom, 0); }
    const d = piecePath(e, 60, 45, 14);
    assert.match(d, /^M14 14.*Z$/);
    curved += (d.match(/C/g) || []).length;
  }
  assert.equal(curved, 8 * (nr * (nc - 1) + (nr - 1) * nc)); // 안쪽 변 하나에 곡선 4개씩, 양쪽 조각에서
}

// 맞물리는 선이 정말 같은 자리: (0,0) 오른쪽과 (0,1) 왼쪽을 판 좌표로 옮겨 곡선 점을 비교
{
  const w = 60, h = 45, pad = 14;
  const seam = (d, ox) => {
    const a = d.match(/-?\d+(\.\d+)?/g).map(Number);
    const out = [];
    for (let i = 0; i < a.length; i += 2) {
      const x = a[i] - pad + ox; // 판 좌표. 곧은 변(0, w, 2w) 위의 점은 빼고 볼록·오목의 점만
      if ([0, w, 2 * w].every((k) => Math.abs(x - k) > 0.5)) out.push(`${Math.round(x)},${Math.round(a[i + 1])}`);
    }
    return out;
  };
  for (const s of [1, -1]) {
    const A = seam(piecePath({ top: 0, right: s, bottom: 0, left: 0 }, w, h, pad), 0);
    const B = seam(piecePath({ top: 0, right: 0, bottom: 0, left: -s }, w, h, pad), w);
    assert.ok(A.length >= 8); // 볼록·오목의 곡선 점
    assert.deepEqual(new Set(A), new Set(B), '맞물린 선의 점이 같아야 해요');
  }
}

// 그림책 장과 기록
const mem = new Map();
const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
assert.equal(loadDone(store).size, 0);
markDone('pz-b', store);
markDone('pz-a', store);
markDone('pz-a', store);
assert.deepEqual([...loadDone(store)].sort(), ['pz-a', 'pz-b']);
assert.ok(!mem.has('hg.cards.v1'));
assert.equal(STORE, 'hg.puzzle.v1');
mem.set(STORE, '{broken');
assert.equal(loadDone(store).size, 0);
const ps = [{ id: 'pz-a', book: 'art' }, { id: 'pz-b', book: 'art' }, { id: 'pz-c', book: 'map' }];
assert.deepEqual(bookPages(ps, new Set(['pz-b', 'pz-a', 'pz-c']), 'art').map((p) => p.id), ['pz-a', 'pz-b']);

// 그림책 넘기기: 0 = 표지, 1~n = 그림. 끝에서는 안 넘어감
assert.equal(stepView(0, -1, 3), null);
assert.equal(stepView(0, 1, 3), 1);
assert.equal(stepView(3, 1, 3), null);
assert.equal(stepView(2, -1, 3), 1);
assert.equal(stepView(1, -1, 3), 0);
// 쪽 번호: 표지는 없음, 펼친 두 쪽은 (2v-1, 2v), 한 쪽은 v
assert.deepEqual(pageNums(0, true), []);
assert.deepEqual(pageNums(0, false), []);
assert.deepEqual(pageNums(1, true), [1, 2]);
assert.deepEqual(pageNums(3, true), [5, 6]);
assert.deepEqual(pageNums(3, false), [3]);
// 밀기: 왼쪽으로 밀면 다음, 오른쪽이면 앞, 짧거나 세로면 그대로
assert.equal(swipeDir(-80, 10), 1);
assert.equal(swipeDir(80, -10), -1);
assert.equal(swipeDir(-30, 0), 0);
assert.equal(swipeDir(-80, 70), 0);
assert.equal(swipeDir(0, 0), 0);

// data/puzzles.json: 카드의 대표 옛 그림을 그대로(주소·밝힐 말), 책이 있고, 그림 읽기(look 3~5문장, spot 0~3개, made)
const root = new URL('..', import.meta.url);
const data = JSON.parse(readFileSync(new URL('data/puzzles.json', root), 'utf8'));
const cards = new Map(JSON.parse(readFileSync(new URL('data/cards.json', root), 'utf8')).cards.map((c) => [c.id, c]));
const books = new Set(data.books.map((b) => b.id));
assert.ok(data.puzzles.length >= 6);
assert.equal(new Set(data.puzzles.map((p) => p.id)).size, data.puzzles.length);
for (const p of data.puzzles) {
  const c = cards.get(p.card);
  assert.ok(c, `${p.id}: 카드 ${p.card}가 없어요`);
  assert.equal(c.reviewed, true, `${p.id}: 보이는 카드여야 해요`);
  // 카드의 대표 그림이 아니어도 되지만, 그 카드에 있는 바꿔도 되는 옛 그림이어야 한다
  const im = (c.images || []).find((x) => x.src === p.src);
  assert.ok(im && im.kind === 'artwork' && !im.no_alter, `${p.id}: 카드에 있는 바꿔도 되는 옛 그림이어야 해요`);
  // 밝힐 말은 대조 점검으로 고칠 수 있지만, CC 라이선스 표기는 빠지면 안 된다
  assert.ok(typeof p.credit === 'string' && p.credit.trim(), `${p.id}: credit`);
  const cc = String(im.license || '').match(/CC[\w\s.-]*?\d\.\d/);
  if (cc) assert.ok(p.credit.includes(cc[0].trim()), `${p.id}: credit에 ${cc[0]} 표기`);
  assert.ok(readFileSync(new URL(p.src, root)).length > 0);
  assert.ok(books.has(p.book), `${p.id}: 책 ${p.book}`);
  assert.ok(typeof p.title === 'string' && p.title);
  assert.ok(!('story' in p), `${p.id}: story는 look으로 바뀌었어요`);
  assert.ok(Array.isArray(p.look) && p.look.length >= 3 && p.look.length <= 5, `${p.id}: 그림 읽기 3~5문장`);
  assert.ok(Array.isArray(p.spot || []) && (p.spot || []).length <= 3, `${p.id}: 찾아보세요 3개까지`);
  assert.ok(typeof p.made === 'string' && p.made, `${p.id}: made`);
  for (const t of [...p.look, ...(p.spot || []), p.made]) assert.ok(typeof t === 'string' && t.trim() && t.length <= 120, `${p.id}: 짧은 글`);
}

// 공짜 밑그림: 3분 또는 헛놓기 8번, 이번 판에 한 번만
assert.ok(!helpDue({ ms: HELP_AFTER_MS - 1, misses: HELP_AFTER_MISSES - 1, used: false }));
assert.ok(helpDue({ ms: HELP_AFTER_MS, misses: 0, used: false }));
assert.ok(helpDue({ ms: 0, misses: 8, used: false }));
assert.ok(!helpDue({ ms: HELP_AFTER_MS * 2, misses: 20, used: true }));

// 밑그림 문제: 가릴 말 하나를 빈칸으로, 정답 + 다른 카드의 가릴 말 2개(겹침 없이)
{
  const card = { kid_text: '고구려는 강한 나라예요. 광개토 대왕이 땅을 넓혔어요.', hidden: [{ text: '고구려' }, { text: '광개토 대왕' }] };
  const pool = ['백제', '신라', '백제', '고구려', '대왕', '로마'];
  for (let s = 1; s < 40; s++) {
    const q = makeQuiz(card, pool, rng(s));
    assert.ok(['고구려', '광개토 대왕'].includes(q.answer));
    assert.equal(q.choices.length, 3);
    assert.equal(new Set(q.choices).size, 3);
    assert.ok(q.choices.includes(q.answer));
    assert.ok(!q.choices.includes('대왕') || q.answer !== '광개토 대왕'); // 정답과 겹치는 말은 빼기
    assert.ok(q.text.includes('＿＿＿') && !q.text.includes(q.answer));
    assert.ok(!q.text.includes('. ')); // 한 문장만
    // 틀리면 다른 말
    assert.notEqual(makeQuiz(card, pool, rng(s + 99), q.answer).answer, q.answer);
  }
  // 가릴 말이 하나면 같은 말로 다시(고를 말만 섞기)
  const one = { kid_text: '정선이 인왕산을 그렸어요.', hidden: [{ text: '정선' }] };
  assert.equal(makeQuiz(one, pool, rng(3), '정선').answer, '정선');
  // 낼 수 없으면 null
  assert.equal(makeQuiz(one, ['백제'], rng(3)), null);
  assert.equal(makeQuiz({ kid_text: '글', hidden: [] }, pool, rng(3)), null);
  assert.equal(makeQuiz(undefined, pool, rng(3)), null);
}
// 실제 퍼즐 카드 모두 문제가 나온다
{
  const all = [...cards.values()].filter((c) => c.reviewed);
  for (const p of data.puzzles) {
    const pool = all.filter((c) => c.id !== p.card).flatMap((c) => (c.hidden || []).map((h) => h.text));
    assert.ok(makeQuiz(cards.get(p.card), pool, rng(7)), `${p.id}: 밑그림 문제`);
  }
}
console.log('puzzle.test: 통과');
