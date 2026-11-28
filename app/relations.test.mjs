// 실행: node app/relations.test.mjs
import assert from 'node:assert/strict';
import { parseRelation, josa, relationLine } from './relations.js';

const ko = (n) => ({ 'Ming Dynasty': '명나라', 'Han Dynasty': '한나라', Xiongnu: '흉노' }[n] || n);

assert.deepEqual(parseRelation('(Joseon nominally subject to Ming Dynasty)'),
  { kind: 'subject', subject: 'Joseon', overlord: 'Ming Dynasty' });
assert.deepEqual(parseRelation('(Western Xia subject to Great Jin)'),
  { kind: 'subject', subject: 'Western Xia', overlord: 'Great Jin' });
assert.deepEqual(parseRelation('(Alliance between Han Dynasty and Xiongnu)'),
  { kind: 'alliance', parties: ['Han Dynasty', 'Xiongnu'] });
assert.deepEqual(parseRelation('(Personal union of Crown of Aragon with Crown of Castile)'),
  { kind: 'union', parties: ['Crown of Aragon', 'Crown of Castile'] });
assert.deepEqual(parseRelation('(Spring and Autumn States)', 'Jin;Chu'),
  { kind: 'group', parties: ['Jin', 'Chu'] });
assert.deepEqual(parseRelation('(British Empire)'), { kind: 'member', group: 'British Empire' });
assert.equal(parseRelation('Something'), null);
assert.equal(parseRelation(''), null);
assert.equal(relationLine(parseRelation('(British Empire)'), 'Jamaica', () => '대영 제국'), '대영 제국에 속함');
assert.equal(relationLine(parseRelation('(Kingdom of France)'), 'Kingdom of France', (n) => n), null);

assert.equal(josa('흉노', '와', '과'), '와');
assert.equal(josa('명나라', '와', '과'), '와');
assert.equal(josa('당', '와', '과'), '과');
assert.equal(josa('Rome', '와', '과'), '와(과)');

assert.equal(relationLine(parseRelation('(Joseon nominally subject to Ming Dynasty)'), 'Joseon', ko), '명나라의 영향 아래');
assert.equal(relationLine(parseRelation('(Joseon nominally subject to Ming Dynasty)'), 'Ming Dynasty', ko), null);
assert.equal(relationLine(parseRelation('(Alliance between Han Dynasty and Xiongnu)'), 'Xiongnu', ko), '한나라와 동맹');
assert.equal(relationLine(null, 'x', ko), null);
// 당사자가 아니면 말하지 않는다
assert.equal(relationLine(parseRelation('(Joseon nominally subject to Ming Dynasty)'), 'Jurchens', ko), null);
assert.equal(relationLine(parseRelation('(Alliance between Han Dynasty and Xiongnu)'), 'Wusun', ko), null);
// 대소문자 차이는 같은 나라로 본다
assert.equal(relationLine(parseRelation('(Jaffna kingdom subject to Vijayanagara Empire)'), 'Jaffna Kingdom', (n) => n), 'Vijayanagara Empire의 영향 아래');
// 화면 이름이 같으면(같은 나라의 다른 표기) 말하지 않는다
assert.equal(relationLine(parseRelation('(Holy Roman Empire)'), 'Holy Roman Empire (Habsburg)', () => '신성 로마 제국', '신성 로마 제국'), null);

console.log('relations.test: 통과');
