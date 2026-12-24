// node app/playdata.test.mjs
// 모음집 놀이의 화면 없는 부분(app/playdata.js): 겹치는 카드 거르기, 오답 고르기, 판 만들기
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BUNDLES, cardsOf } from './bundledata.js';
import { PLAY_OF, playOf, isOpen, parsePlay, orderCards, orderClashes, orderRounds, pickRight, pickWrongPool, pickRounds, GAP, ASK, CROWD, storyYear } from './playdata.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const by = new Map(raw.cards.map((c) => [c.id, c]));
const lookup = (id) => by.get(id);
const B = (id) => BUNDLES.find((b) => b.id === id);
const everything = new Set(by.keys()); // 다 모은 아이(연습 모드와 같다)
let seed = 7;
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sp = (id) => { const w = by.get(id).when; return [w.from, w.to ?? w.from]; };

// 묶음마다 놀이 하나. 사건 → 차례, 사람·같은 때·유물·화가·음악가 → 골라 담기. 나머지는 없음
for (const id of Object.keys(PLAY_OF)) assert.ok(B(id), `${id} 묶음이 없음`);
for (const b of BUNDLES) {
  if (b.kind === 'flow') assert.equal(playOf(b), 'order', b.id);
  if (b.kind === 'people' || b.kind === 'same') assert.equal(playOf(b), 'pick', b.id);
}
for (const id of ['korea-line', 'joseon-kings', 'korea-relics', 'to-space', 'letters-books', 'nature']) assert.equal(playOf(B(id)), null, id);

// 다 모으면 열림, 연습 주소
const imjin = B('imjin');
assert.equal(isOpen(imjin, new Set()), false);
assert.equal(isOpen(imjin, new Set(cardsOf(imjin).slice(1))), false);
assert.equal(isOpen(imjin, new Set(cardsOf(imjin))), true);
assert.equal(isOpen(imjin, new Set(), true), true);
assert.deepEqual(parsePlay('?play=sejong'), { id: 'sejong', practice: true });
assert.equal(parsePlay('?play=nature'), null);
assert.equal(parsePlay(''), null);

// ----- 차례로 놓기 -----
assert.ok(!orderCards(imjin, lookup).some((c) => c.id === 'e-imjin-1592'), "'임진왜란'은 다른 카드를 품어 빠진다");
assert.deepEqual(orderClashes(orderCards(imjin, lookup)), [['e-hansando-1592', 'e-jinju-1592']]);
const SIZES = { imjin: [3, 4], 'samguk-unification': [3, 4], 'goryeo-defenders': [3, 4, 5], independence: [3, 4, 6] };
for (const [id, sizes] of Object.entries(SIZES)) {
  for (let k = 0; k < 50; k++) {
    const rounds = orderRounds(B(id), lookup, r);
    assert.deepEqual(rounds.map((x) => x.length), sizes, id);
    for (const ids of rounds) {
      for (let i = 1; i < ids.length; i++) assert.ok(sp(ids[i - 1])[1] < sp(ids[i])[0], `${id}: ${ids[i - 1]}·${ids[i]} 차례가 하나로 안 정해짐`);
      assert.ok(ids.every((x) => by.get(x).type !== 'person'), id);
    }
  }
}

// ----- 골라 담기 -----
const sejong = B('sejong');
assert.deepEqual(pickRight(sejong), ['p-jang-yeongsil', 'p-sin-sukju', 'p-i-cheon', 'p-bak-yeon']);
const sp1 = pickWrongPool(sejong, lookup, everything, BUNDLES);
for (const bad of ['p-hwang-hui', 'p-maeng-sasaeng', 'p-gim-siseup', 'p-sejo', 'p-i-sunsin', 'p-sejong']) assert.ok(!sp1.includes(bad), `세종 묶음 오답에 ${bad}`);
assert.ok(sp1.includes('p-jeong-yakyong'));
const jp = pickWrongPool(B('jeongjo'), lookup, everything, BUNDLES);
for (const bad of ['p-an-junggeun', 'p-bak-jiwon', 'p-sin-yunbok', 'p-jang-yeongsil']) assert.ok(!jp.includes(bad), `정조 묶음 오답에 ${bad}`);
assert.ok(jp.includes('p-i-sunsin'));
// 모든 골라 담기 묶음: 오답은 맞는 카드가 아니고, 때로 가르는 묶음은 GAP년 넘게 떨어진다
for (const b of BUNDLES.filter((x) => playOf(x) === 'pick')) {
  const pool = pickWrongPool(b, lookup, everything, BUNDLES);
  assert.ok(pool.length >= 2, `${b.id}: 오답 후보 ${pool.length}`);
  for (const id of pool) assert.ok(!cardsOf(b).includes(id), `${b.id}: ${id}`);
  if (b.kind === 'same') for (const id of pool) { const s = sp(id); assert.ok(s[1] < b.span[0] - GAP || s[0] > b.span[1] + GAP, `${b.id}: ${id}`); }
}
assert.ok(pickWrongPool(B('painters'), lookup, everything, BUNDLES).every((id) => cardsOf(B('musicians')).includes(id)));
// 오답은 모은 카드에서만, 2장보다 적으면 잠김
assert.deepEqual(pickRounds(sejong, lookup, new Set(cardsOf(sejong)), BUNDLES), { locked: true, need: 2 });
assert.deepEqual(pickRounds(sejong, lookup, new Set([...cardsOf(sejong), 'p-jeong-yakyong']), BUNDLES), { locked: true, need: 1 });
const two = pickRounds(sejong, lookup, new Set([...cardsOf(sejong), 'p-jeong-yakyong', 'p-gim-hongdo']), BUNDLES, r);
assert.equal(two.locked, false);
assert.equal(two.rounds.length, 1, '사람 묶음은 한 판');
assert.deepEqual([...two.rounds[0].right].sort(), [...pickRight(sejong)].sort());
assert.deepEqual([...two.rounds[0].wrong].sort(), ['p-gim-hongdo', 'p-jeong-yakyong']);
const g = pickRounds(B('goryeo-time'), lookup, everything, BUNDLES, r);
assert.deepEqual(g.rounds.map((x) => [x.right.length, x.wrong.length]), [[3, 2], [5, 3]]);
for (const x of g.rounds) assert.equal(new Set(x.cards).size, x.cards.length);
// 물음: 골라 담기 묶음마다 한 줄, 그림은 있는 카드
for (const b of BUNDLES.filter((x) => playOf(x) === 'pick')) {
  assert.ok(ASK[b.id]?.[0], `${b.id}: 물음이 없음`);
  const hub = ASK[b.id][1];
  assert.ok(hub === null || by.get(hub)?.reviewed || (/^app\/img\/play\/[a-z-]+\.webp$/.test(hub) && existsSync(new URL(`../${hub}`, import.meta.url))), `${b.id}: 물음 그림 ${hub}`);
}
// 좁은 판(CROWD장 이상): 판의 이름이 모두 칸에 들 때만 8장, 아니면 장수를 줄인다
const short = (c, m) => (m >= CROWD ? c.name_ko.length <= 6 : true); // 시험용: 화면은 .pl-hole 폭으로 잰다
for (let k = 0; k < 30; k++) {
  const x = pickRounds(B('goryeo-time'), lookup, everything, BUNDLES, r, short).rounds;
  assert.ok(x[0].cards.length < CROWD);
  const big = x[1];
  assert.ok(big.cards.every((id) => short(by.get(id), big.cards.length)), big.cards.join());
  const okRight = pickRight(B('goryeo-time')).filter((id) => short(by.get(id), 8)).length;
  assert.equal(big.cards.length, okRight >= 5 ? 8 : 6);
}
// 차례 판: 세 줄에 들지 않는 카드는 다른 카드로 바꿀 수 있으면 뺀다(판 크기는 그대로)
const lng = 'e-provisional-government-1919';
for (let k = 0; k < 30; k++) {
  const x = orderRounds(B('independence'), lookup, r, (c, m) => !(c.id === lng && m < CROWD));
  assert.deepEqual(x.map((y) => y.length), [3, 4, 6]);
  assert.ok(!x[0].includes(lng) && !x[1].includes(lng), '바꿀 수 있는 판에 긴 이름');
}
// 물음 그림의 카드는 답에 없다
assert.ok(!pickRight(B('goryeo-time')).includes('n-goryeo'));
assert.ok(!pickRight(B('sejong-time')).includes('p-sejong'));
// 오답은 맞는 카드들의 주된 그림 갈래(세종 묶음은 찰흙 그림)를 먼저: 다 모은 아이에게 옛 사진 오답이 나오지 않는다
for (let k = 0; k < 30; k++) {
  const w = pickRounds(sejong, lookup, everything, BUNDLES, r).rounds[0].wrong;
  assert.ok(w.every((id) => by.get(id).images?.[0]?.kind === 'illustration'), w.join());
}
// 세종이 살던 때: 맞는 카드도 찰흙 그림을 먼저(흰 바탕 유물이 정답으로 튀지 않게)
for (let k = 0; k < 30; k++) for (const x of pickRounds(B('sejong-time'), lookup, everything, BUNDLES, r).rounds) assert.ok(x.right.every((id) => by.get(id).images?.[0]?.kind === 'illustration'), x.right.join());
// 짧은 화면: 8장 판에서 맞는 이름이 모자라면 장수를 줄인다(5+3 → 5+2 → 4+2)
{
  const tight = (c, m) => m <= 6 || c.name_ko.length <= 3; // 8·7장 판에는 세 글자 이름만 든다고 치면
  const g = pickRounds(B('goryeo-time'), lookup, everything, BUNDLES, r, tight).rounds;
  assert.deepEqual(g.map((x) => [x.right.length, x.wrong.length]), [[3, 2], [4, 2]]);
  const s7 = pickRounds(sejong, lookup, everything, BUNDLES, r, (c, m) => m <= 6).rounds;
  assert.deepEqual(s7.map((x) => [x.right.length, x.wrong.length]), [[4, 2]], '사람 묶음은 오답을 줄여 6장');
  // 6장 판에도 안 드는 맞는 이름(작은 폰의 '안토니오 비발디')이 많으면 4장 판까지 줄여 든 이름만 낸다
  const wide = (c, m) => m <= 4 || c.name_ko.length <= 3;
  for (let k = 0; k < 30; k++) for (const x of pickRounds(B('musicians'), lookup, everything, BUNDLES, r, wide).rounds) assert.ok(x.cards.every((id) => wide(by.get(id), x.cards.length)), x.cards.map((id) => by.get(id).name_ko).join());
}
// 차례 판: 바꿀 수 없는 긴 이름이 끼는 '모두' 판은 한 장 줄이고, 같은 크기가 된 판은 하나만(고려를 지킨 사람들 3·4·5 → 3·4)
{
  const x = orderRounds(B('goryeo-defenders'), lookup, r, (c, m) => !(c.id === 'e-tripitaka-koreana-1251' && m >= 5));
  assert.deepEqual(x.map((y) => y.length), [3, 4]);
}
// 이름만으로 맞아 보이는 오답은 뺀다: 고려 판의 조선 임금(고려에도 같은 이름), 세종 판의 당 태종, 정조 판의 조선 건국, 삼국 판의 삼국사기
{
  const pool = (id) => pickWrongPool(B(id), lookup, everything, BUNDLES).map((x) => by.get(x).name_ko);
  const g = pool('goryeo-time');
  for (const n of ['인종', '명종', '현종', '숙종', '경종', '헌종', '고종', '순종']) assert.ok(!g.includes(n), `고려 판 오답에 ${n}`);
  assert.ok(g.includes('효종'), '고려에 없던 이름은 그대로');
  assert.ok(!pool('sejong-time').some((n) => /태종|조선/.test(n)));
  assert.ok(!pool('sejong').includes('당 태종'));
  assert.ok(!pool('jeongjo-time').includes('조선 건국'));
  assert.ok(!pool('samguk-time').some((n) => /삼국사기|후백제|후삼국/.test(n)));
}
// 이야기 화면의 해: 사람은 산 때, 산 때를 모르면 카드 자료부터 빈칸, 사건·나라는 시작 무렵
{
  assert.equal(storyYear(by.get('p-jang-yeongsil')), '');
  for (const c of by.values()) assert.ok(!['생몰년 미상', '생몰년을 알 수 없어요'].includes(c.when && c.when.text), `${c.id} 모른다는 말이 남음`);
  assert.equal(storyYear(by.get('p-sin-sukju')), '1417~1475');
  assert.equal(storyYear(by.get('e-imjin-1592')), '1592년');
  assert.equal(storyYear({ type: 'person', when: { text: '고려 후기' } }), '고려 후기');
}
// 나라를 세운 사람들·우리나라의 장군: 오답은 때가 아니라 하는 일로(임금 ↔ 세운 사람, 칼을 들지 않은 사람 ↔ 장군)
{
  const f = pickWrongPool(B('founders'), lookup, everything, BUNDLES);
  assert.ok(f.length >= 2 && f.every((id) => by.get(id).role === '임금' && !cardsOf(B('founders')).includes(id)));
  assert.ok(!f.includes('p-taejong'), '조선을 세울 때 함께한 태종은 오답으로 헷갈림');
  assert.ok(!f.includes('p-gojong'), '대한제국을 세운 고종');
  const g = pickWrongPool(B('generals'), lookup, everything, BUNDLES);
  assert.ok(g.length >= 2 && g.every((id) => !['장군', '스님', '의병·독립운동가'].includes(by.get(id).role)));
  assert.ok(!g.includes('p-choe-museon'));
  assert.ok(!g.includes('p-i-cheon'), '무과에 붙은 장군이자 과학자 이천');
}
console.log('playdata ok');
