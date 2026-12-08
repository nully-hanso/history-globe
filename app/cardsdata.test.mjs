// 실행: node app/cardsdata.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCards, cardToPin } from './cardsdata.js';

const raw = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const r = readCards(raw);
assert.ok(r, '합본을 읽어야 한다');

// 사건·지은 장소만 핀, 자연 장소·인물·나라는 아님
const types = new Set(r.pins.map((p) => p.card.type));
assert.deepEqual([...types].sort(), ['event', 'place']);
assert.ok(r.pins.every((p) => p.card.kind !== 'nature'));
assert.ok(r.pins.every((p) => Number.isInteger(p.year) && p.year !== 0));
assert.ok(r.pins.some((p) => p.id === 'l-cheomseongdae' && p.kind === 'place'));
assert.ok(r.pins.some((p) => p.id === 'e-salsu-612' || p.card.tags.includes('page:korea')), '한국사 사건도 핀');

// 자연 장소는 따로(어느 해에나)
assert.ok(r.nature.length > 0 && r.nature.every((p) => p.kind === 'nature' && p.year === null));

// 옛 사건 id → 장소
assert.equal(r.alias.get('e-giza-pyramid-2560'), 'l-giza-pyramid');
assert.ok(r.pins.some((p) => p.id === 'l-giza-pyramid'));

// 나라 설명: qid로 찾고 옛 모양 필드가 있다
const d = r.descriptions.get('Q28405');
assert.ok(d && d.name_ko === '고조선' && typeof d.kid_text === 'string' && Array.isArray(d.more));

// 틀린 카드는 버린다
assert.equal(cardToPin({ id: 'e-x', type: 'event', name_ko: 'x', when: { from: 0 }, where: { lat: 1, lng: 1 } }), null);
assert.equal(cardToPin({ id: 'p-x', type: 'person', name_ko: 'x', when: { from: 1 }, where: { lat: 1, lng: 1 } }), null);
assert.equal(readCards({ cards: [] }), null);
console.log(`cardsdata: 핀 ${r.pins.length}, 나라 설명 ${r.descriptions.size} — 통과`);
