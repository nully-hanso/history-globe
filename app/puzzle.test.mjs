// node app/puzzle.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  piecesFrom, cardsToNextPiece, revealedOf, gridSize, snapped, makeEdges, pieceEdges, piecePath,
  rng, seedOf, bookPages, loadDone, markDone, STORE, REVEAL_ORDER,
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

// 칸 수: 3,3,4,4,5,5,6,6,7,7 / 폰은 5까지
assert.deepEqual([...Array(10).keys()].map((i) => gridSize(i)), [3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
assert.deepEqual([...Array(10).keys()].map((i) => gridSize(i, true)), [3, 3, 4, 4, 5, 5, 5, 5, 5, 5]);

// 붙기
assert.ok(snapped(100, 100, 108, 104, 10));
assert.ok(!snapped(100, 100, 112, 100, 10));

// 같은 씨앗 = 같은 모양
assert.deepEqual(makeEdges(5, rng(seedOf('pz-a'))), makeEdges(5, rng(seedOf('pz-a'))));

// 3×3은 네모: 모든 변이 곧고 path에 곡선이 없다
const e3 = makeEdges(3, rng(1));
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  const e = pieceEdges(e3, r, c);
  assert.deepEqual(Object.values(e), [0, 0, 0, 0]);
  assert.ok(!piecePath(e, 50, 40, 15).includes('C'));
}

// 4×4부터: 바깥은 곧고, 이웃끼리 볼록/오목이 맞물리고, 안쪽 변은 모두 볼록이나 오목
for (const n of [4, 5, 7]) {
  const E = makeEdges(n, rng(seedOf('n' + n)));
  let curved = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const e = pieceEdges(E, r, c);
    if (r === 0) assert.equal(e.top, 0);
    if (c === 0) assert.equal(e.left, 0);
    if (r === n - 1) assert.equal(e.bottom, 0);
    if (c === n - 1) assert.equal(e.right, 0);
    if (c < n - 1) { assert.equal(e.right, -pieceEdges(E, r, c + 1).left); assert.notEqual(e.right, 0); }
    if (r < n - 1) { assert.equal(e.bottom, -pieceEdges(E, r + 1, c).top); assert.notEqual(e.bottom, 0); }
    const d = piecePath(e, 60, 45, 14);
    assert.match(d, /^M14 14.*Z$/);
    curved += (d.match(/C/g) || []).length;
  }
  assert.equal(curved, 4 * 4 * (n - 1) * n); // 안쪽 변 하나에 곡선 4개씩, 양쪽 조각에서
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

// data/puzzles.json: 카드의 대표 옛 그림을 그대로(주소·밝힐 말), 책이 있고, 이야기 2~3줄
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
  const im = (c.images || []).find((x) => x.main);
  assert.ok(im && im.kind === 'artwork' && !im.no_alter, `${p.id}: 대표 이미지가 바꿔도 되는 옛 그림이어야 해요`);
  assert.equal(p.src, im.src, `${p.id}: src`);
  assert.equal(p.credit, im.credit, `${p.id}: credit`);
  assert.ok(readFileSync(new URL(p.src, root)).length > 0);
  assert.ok(books.has(p.book), `${p.id}: 책 ${p.book}`);
  assert.ok(typeof p.title === 'string' && p.title);
  assert.ok(Array.isArray(p.story) && p.story.length >= 2 && p.story.length <= 3, `${p.id}: 이야기 2~3줄`);
}
console.log('puzzle.test: 통과');
