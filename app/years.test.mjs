// 실행: node app/years.test.mjs
import assert from 'node:assert/strict';
import * as Y from './years.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (e) { console.error(`✗ ${name}`); throw e; }
}

test('toIndex / fromIndex: 0년 건너뛰기', () => {
  assert.equal(Y.toIndex(-2), -2);
  assert.equal(Y.toIndex(-1), -1);
  assert.equal(Y.toIndex(1), 0);
  assert.equal(Y.toIndex(2), 1);
  assert.equal(Y.fromIndex(-1), -1);
  assert.equal(Y.fromIndex(0), 1);
  assert.equal(Y.fromIndex(1), 2);
  for (let y = -3400; y <= 2024; y++) {
    if (y === 0) continue;
    assert.equal(Y.fromIndex(Y.toIndex(y)), y);
  }
  for (let i = -3400; i <= 2023; i++) assert.notEqual(Y.fromIndex(i), 0);
});

test('isValidYear', () => {
  assert.equal(Y.isValidYear(0), false);
  assert.equal(Y.isValidYear(1.5), false);
  assert.equal(Y.isValidYear(-57), true);
  assert.equal(Y.isValidYear(918), true);
});

test('addYears / yearDiff', () => {
  assert.equal(Y.addYears(-1, 1), 1);
  assert.equal(Y.addYears(1, -1), -1);
  assert.equal(Y.addYears(-5, 10), 6);
  assert.equal(Y.yearDiff(-1, 1), 1);
  assert.equal(Y.yearDiff(-57, 918), 974);
  assert.equal(Y.yearDiff(918, 918), 0);
});

test('clampYear', () => {
  assert.equal(Y.clampYear(-9999), Y.MIN_YEAR);
  assert.equal(Y.clampYear(9999), Y.MAX_YEAR);
  assert.equal(Y.clampYear(0), 1);
});

test('formatYear / formatRange', () => {
  assert.equal(Y.formatYear(-57), '기원전 57년');
  assert.equal(Y.formatYear(918), '918년');
  assert.equal(Y.formatYear(-1), '기원전 1년');
  assert.equal(Y.formatYearShort(-3000), '기원전 3000');
  assert.equal(Y.formatYearShort(500), '500');
  assert.equal(Y.formatRange(-37, 668), '기원전 37년 ~ 668년');
  assert.equal(Y.formatRange(1948, 2024), '1948년 ~ 지금');
});

test('overviewPos: 양 끝과 단조 증가', () => {
  assert.ok(Math.abs(Y.overviewPos(Y.MIN_YEAR)) < 1e-12);
  assert.ok(Math.abs(Y.overviewPos(Y.MAX_YEAR) - 1) < 1e-12);
  let prev = -1;
  for (let y = -3400; y <= 2024; y += 7) {
    if (y === 0) continue;
    const p = Y.overviewPos(y);
    assert.ok(p > prev, `monotonic at ${y}`);
    prev = p;
  }
});

test('overviewPos: 옛날은 압축, 현대는 넓게', () => {
  const ancient = Y.overviewPos(-2000) - Y.overviewPos(-3000); // 1000년
  const modern = Y.overviewPos(2000) - Y.overviewPos(1900); // 100년
  assert.ok(modern > ancient, `100 modern years (${modern}) wider than 1000 ancient (${ancient})`);
  // 기원전 전체가 막대의 절반을 넘지 않는다
  assert.ok(Y.overviewPos(-1) < 0.4);
});

test('overviewYear: overviewPos의 역함수 (±1년)', () => {
  for (let y = -3400; y <= 2024; y += 13) {
    if (y === 0) continue;
    const back = Y.overviewYear(Y.overviewPos(y));
    assert.ok(Math.abs(Y.yearDiff(y, back)) <= 1, `${y} -> ${back}`);
    assert.notEqual(back, 0);
  }
  assert.equal(Y.overviewYear(-1), Y.MIN_YEAR);
  assert.equal(Y.overviewYear(2), Y.MAX_YEAR);
  for (let p = 0; p <= 1; p += 0.001) assert.notEqual(Y.overviewYear(p), 0);
});

test('detailPos / detailYear: 선형, 0년 건너뜀', () => {
  assert.equal(Y.detailPos(-10, -10, 10), 0);
  assert.equal(Y.detailPos(10, -10, 10), 1);
  assert.equal(Y.detailYear(0, -10, 10), -10);
  assert.equal(Y.detailYear(1, -10, 10), 10);
  // -10..10 은 19칸(인덱스 -10..9). 중간은 0이 아닌 해
  for (let p = 0; p <= 1; p += 0.01) assert.notEqual(Y.detailYear(p, -10, 10), 0);
  for (let y = -10; y <= 10; y++) {
    if (y === 0) continue;
    assert.equal(Y.detailYear(Y.detailPos(y, -10, 10), -10, 10), y);
  }
});

test('niceStep', () => {
  assert.equal(Y.niceStep(20, 1000, 60), 2);
  assert.equal(Y.niceStep(500, 1000, 80), 50);
  assert.equal(Y.niceStep(5000, 1000, 80), 500);
  assert.equal(Y.niceStep(10, 1000, 60), 1);
});

test('tickYears: 0 자리는 1년, step=1이면 0 제외', () => {
  assert.deepEqual(Y.tickYears(-200, 200, 100), [-200, -100, 1, 100, 200]);
  assert.deepEqual(Y.tickYears(-2, 2, 1), [-2, -1, 1, 2]);
  assert.deepEqual(Y.tickYears(601, 699, 50), [650]);
  assert.deepEqual(Y.tickYears(-399, -101, 100), [-300, -200]);
});

test('normalizeWindow: 최소 폭 20년과 범위', () => {
  let w = Y.normalizeWindow(600, 605);
  assert.equal(Y.yearDiff(w.from, w.to), 20);
  w = Y.normalizeWindow(-3400, -3399);
  assert.equal(w.from, -3400);
  assert.equal(Y.yearDiff(w.from, w.to), 20);
  w = Y.normalizeWindow(2020, 2024);
  assert.equal(w.to, 2024);
  assert.equal(Y.yearDiff(w.from, w.to), 20);
  w = Y.normalizeWindow(-5, 5);
  assert.ok(Y.yearDiff(w.from, w.to) >= 20);
  assert.notEqual(w.from, 0);
  assert.notEqual(w.to, 0);
  w = Y.normalizeWindow(800, 400);
  assert.deepEqual(w, { from: 400, to: 800 });
});

console.log(`years.test: ${passed}개 통과`);
