// 실행: node app/quizcards.test.mjs — 카드에서 만든 퀴즈 자료가 옛 파일과 같은지 본다
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quizFromCards } from './quizcards.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url)));
const raw = read('data/cards.json');
const oldC = read('content/quiz/countries.json').countries;
const oldL = read('content/quiz/landmarks.json').landmarks;
const oldP = read('content/korea/people.json');
const q = quizFromCards(raw, oldL);
assert.ok(q);

// 나라: 같은 iso·이름·수도·글
assert.equal(q.countries.length, oldC.length);
const textDiff = [];
for (const o of oldC) {
  const n = q.countries.find((c) => c.iso === o.iso);
  assert.ok(n, o.iso);
  assert.equal(n.name_ko, o.name_ko);
  assert.equal(n.capital_ko, o.capital_ko);
  if (n.kid_text !== o.kid_text) textDiff.push(o.iso);
}
const regionDiff = oldC.filter((o) => q.countries.find((c) => c.iso === o.iso).region !== o.region).map((o) => o.iso);
assert.ok(regionDiff.length === 0, `대륙이 달라진 나라: ${regionDiff}`);

// 랜드마크: 고르기 목록 그대로, 이름·나라 같음
assert.equal(q.landmarks.length, oldL.length);
for (const o of oldL) {
  const n = q.landmarks.find((l) => l.id === o.id);
  assert.ok(n, o.id);
  assert.equal(n.name_ko, o.name_ko);
  assert.equal(n.iso, o.iso);
  assert.ok(q.lmFull.get(o.id).line);
}

// 인물: 그림·얼굴·시대·생몰 같음
for (const o of oldP) {
  const n = q.people.find((p) => p.id === o.id);
  assert.ok(n, o.id);
  for (const k of ['name_ko', 'role', 'era', 'life', 'kid_text']) assert.equal(n[k] ?? null, o[k] ?? null, `${o.id} ${k}`);
  assert.equal(n.pic ?? null, o.pic ?? null, `${o.id} pic`);
  assert.deepEqual(n.face ?? null, o.face ?? null, `${o.id} face`);
  assert.equal(n.reviewed, o.reviewed === true, `${o.id} reviewed`);
}
console.log(`글이 다른 나라: ${textDiff.join(",") || "없음"}`);
console.log(`quizcards: 나라 ${q.countries.length}, 랜드마크 ${q.landmarks.length}, 인물 ${q.people.length} — 옛 파일과 같음(대륙 다른 나라: ${regionDiff.join(',') || '없음'})`);
