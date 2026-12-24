// 실행: node app/cardstory.test.mjs
// 이어진 이야기(story, 2026-12-12): 문단 나누기와, 아직 안 연 가린 말이 나오면 단추를 감추는지
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storyParts, storySpoils, metaLine } from './card.js';

assert.deepEqual(storyParts('첫 문단이에요.\n\n 둘째 문단이에요. \n'), ['첫 문단이에요.', '둘째 문단이에요.']);
assert.deepEqual(storyParts(''), []);
assert.deepEqual(storyParts(undefined), []);

const hidden = [{ text: '김유신' }, { text: '당나라' }];
const story = '김유신의 누이 문희가 김춘추와 혼인했어요.';
assert.equal(storySpoils(story, hidden, new Set()), true, '안 연 말이 나오면 감춘다');
assert.equal(storySpoils(story, hidden, new Set([0])), false, '그 말을 열면 보인다');
assert.equal(storySpoils('가린 말이 없는 이야기', hidden, new Set()), false);
assert.equal(storySpoils(undefined, hidden, new Set()), false);

// 카드 자료의 story는 글이고 600자를 넘지 않는다(검사 도구와 같은 규칙)
const cards = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url))).cards;
for (const c of cards) {
  if (!('story' in c)) continue;
  assert.equal(typeof c.story, 'string', c.id);
  assert.ok(c.story.trim() && c.story.length <= 600, c.id);
}
// 앞면 메타: 이야기 속 인물은 때 칸 하나만(2026-12-24)
const P = (role, w) => metaLine({ type: 'person', role, when: { text: w } });
assert.equal(P('이야기 속 인물', '소설 속 인물'), '소설 속 인물');
assert.equal(P('이야기 속 인물', '이야기 속 인물'), '이야기 속 인물');
assert.equal(P('왕', '1850~1900'), '왕 · 1850~1900');
console.log('cardstory ok');
