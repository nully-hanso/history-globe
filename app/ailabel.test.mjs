// node app/ailabel.test.mjs
// 그림 출처 한 줄(app/card.js creditOf): AI로 만든 그림은 '설명 · AI 생성 이미지', 진짜 자료는 '설명 · 만든 때·만든 이 · 출처'.
// '나중에 그린 그림' 같은 뭉뚱그린 말은 쓰지 않고, 이름을 밝혀야 쓰는 그림(CC BY 계열)은 카드 앞면에서도 찍은 이·이용 조건을 남긴다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creditOf as rawCredit, isAi } from './card.js';
// 'AI 생성 이미지'·이용 조건 안의 빈칸은 줄 끝에서 갈라지지 않게 \u00a0. 비교는 보통 빈칸으로
const creditOf = (...a) => rawCredit(...a).replace(/\u00a0/g, ' ');

const d = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const ims = (Array.isArray(d) ? d : d.cards).flatMap((c) => c.images || []).filter((im) => im.src);
const ill = ims.filter((im) => im.after && im.kind === 'illustration');
assert.ok(ill.length >= 600, `${ill.length}`);
for (const im of ill) assert.ok(isAi(im), `${im.src}: illustration인데 made.text에 만든 도구가 없음(${im.made && im.made.text})`);
for (const im of ims) {
  const full = creditOf(im), short = creditOf(im, { short: true });
  assert.ok(!/나중에 그린/.test(full), im.src);
  if (isAi(im)) assert.ok(full.endsWith('AI 생성 이미지'), im.src);
  else assert.ok(!full.includes('AI 생성 이미지'), im.src);
  if (/^(CC BY|공공누리)/.test(im.license || '') && im.credit) assert.ok(short.includes(im.credit), `${im.src}: 카드에서 찍은 이·이용 조건이 빠짐`);
  assert.ok(short.length <= full.length, im.src);
  // 이름·조건을 밝혀야 쓰는 그림은 출처 글에 그 조건(CC BY …·공공누리 …)을 적는다
  if (/^(CC BY|공공누리)/.test(im.license || '')) assert.ok((im.credit || '').includes(im.license), `${im.src}: 출처에 ${im.license}가 없음`);
}
// 예시
const turtle = { caption: '이순신 장군의 거북선 그림', made: { text: '1795년 『이충무공전서』 목판화' }, holder: '영국 박물관', credit: '위키미디어 커먼스', license: 'public-domain', kind: 'artwork', after: true };
assert.equal(creditOf(turtle), '이순신 장군의 거북선 그림 · 1795년 『이충무공전서』 목판화 · 영국 박물관 소장');
assert.equal(creditOf(turtle, { short: true }), '이순신 장군의 거북선 그림 · 1795년 『이충무공전서』 목판화');
const photo = { caption: '울돌목', made: { text: '2017년 촬영' }, credit: 'Jangg8962 · CC BY-SA 4.0', license: 'CC BY-SA 4.0', kind: 'photo', after: true };
assert.equal(creditOf(photo, { short: true }), '울돌목 · 2017년 촬영 · Jangg8962 · CC BY-SA 4.0');
assert.equal(creditOf({ caption: '세종', kind: 'illustration', made: { text: '한소쌤이 연필로 그린 그림' }, after: true }), '세종 · 한소쌤이 연필로 그린 그림');
assert.equal(creditOf({ caption: '최영', kind: 'portrait', made: { text: '미확인' }, holder: '국가유산청', credit: '국가유산청 소장' }), '최영 · 국가유산청 소장');
assert.equal(creditOf({ caption: '나정 숲', kind: 'photo', made: { text: '2015년 촬영' }, credit: '국가유산청 · 공공누리 제1유형', license: '공공누리 제1유형' }, { short: true }), '나정 숲 · 2015년 촬영 · 국가유산청 · 공공누리 제1유형');
assert.ok(rawCredit({ caption: 'x', kind: 'illustration', made: { text: 'Flow로 만든 그림' } }).endsWith('AI\u00a0생성\u00a0이미지'));
assert.ok(rawCredit({ caption: 'x', kind: 'photo', credit: 'a · CC BY 3.0', license: 'CC BY 3.0' }).endsWith('CC\u00a0BY\u00a03.0'));
assert.equal(creditOf(null), '');
console.log('credit ok', ill.length);
