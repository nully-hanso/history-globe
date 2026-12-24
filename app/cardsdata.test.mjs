// 실행: node app/cardsdata.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCards, cardToPin, stickerSrc, placePins, sameAsQid } from './cardsdata.js';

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
// 세계 명소: 보이는 장소·자연만, 스티커 그림은 images[].use의 'sticker'로만 고르고 스티커 핀이 앞
assert.equal(stickerSrc({ images: [{ src: 'a.webp', use: ['gallery'] }, { src: 'b.webp', use: ['gallery', 'sticker'] }] }), 'b.webp');
assert.equal(stickerSrc({ images: [{ src: 'a.webp', use: ['gallery'] }] }), null);
assert.equal(stickerSrc({}), null);
const places = placePins(r.pins.concat(r.nature), (p) => p.reviewed === true);
assert.ok(places.every((p) => (p.kind === 'place' || p.kind === 'nature') && p.reviewed === true));
const firstPin = places.findIndex((p) => !p.sticker);
assert.ok(firstPin > 0 && places.slice(firstPin).every((p) => !p.sticker), '스티커 핀이 앞');
assert.equal(places.find((p) => p.id === 'l-cheomseongdae').sticker, 'app/landmarks/cand/cheomseongdae.webp');
console.log(`cardsdata: 명소 ${places.length}(스티커 ${firstPin}) — 통과`);
console.log(`cardsdata: 핀 ${r.pins.length}, 나라 설명 ${r.descriptions.size} — 통과`);

// 스페인 본토(Q29)는 스페인 제국 기간에만 제국으로 읽는다
assert.equal(sameAsQid('Q29', 1691, 1695), 'Q80702');
assert.equal(sameAsQid('Q29', 1840, 1872), 'Q80702');
assert.equal(sameAsQid('Q29', 1976, 2024), 'Q29', '지금의 스페인은 그대로');
assert.equal(sameAsQid('Q1044536', 1890, 1894), 'Q1044536', '왕정복고는 자기 카드');
