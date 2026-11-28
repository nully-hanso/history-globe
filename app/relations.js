// RELATION(속국·동맹·연합) 이름을 읽어 "○○의 영향 아래" 같은 한 줄로 바꾼다.
// Cliopatria의 RELATION 이름 예:
//   "(Joseon nominally subject to Ming Dynasty)"
//   "(Alliance between Han Dynasty and Xiongnu)"
//   "(Personal union of Crown of Aragon with Crown of Castile)"
//   "(British Empire)"  ← 묶음(그 안의 나라들이 속한 큰 나라·연합)
// 처음 보는 꼴이면 components("A;B")로 대신하고, 괄호 이름이면 '묶음'으로 본다.

export function parseRelation(name, components) {
  const n = String(name || '').trim().replace(/^\(/, '').replace(/\)$/, '');
  let m = /^(.+?) (?:nominally )?subject to (.+)$/i.exec(n);
  if (m) return { kind: 'subject', subject: m[1].trim(), overlord: m[2].trim() };
  m = /^Alliance between (.+?) and (.+)$/i.exec(n);
  if (m) return { kind: 'alliance', parties: [m[1].trim(), m[2].trim()] };
  m = /^Personal union of (.+?) with (.+)$/i.exec(n);
  if (m) return { kind: 'union', parties: [m[1].trim(), m[2].trim()] };
  const parts = String(components || '').split(';').map((s) => s.trim()).filter(Boolean);
  if (parts.length) return { kind: 'group', parties: parts };
  if (/^\(.+\)$/.test(String(name || '').trim()) && n) return { kind: 'member', group: n };
  return null;
}

/** 받침이 있으면 b, 없으면 a. 한글이 아니면 "a(b)" */
export function josa(word, a, b) {
  const ch = String(word || '').trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${a}(${b})`;
  return code % 28 === 0 ? a : b;
}

const norm = (s) => String(s || '').toLowerCase().replace(/^the /, '').trim();

/**
 * 관계 한 줄 만들기. 누른 나라가 그 관계의 당사자일 때만 말한다.
 * @param rel parseRelation 결과
 * @param selfName 누른 나라의 영어 이름(데이터 원문)
 * @param ko 영어 이름 → 화면 이름 함수
 * @param selfKo 누른 나라의 화면 이름(같은 이름이면 말하지 않음)
 */
export function relationLine(rel, selfName, ko, selfKo = null) {
  if (!rel) return null;
  const me = norm(selfName);
  const say = (en) => {
    const k = ko(en);
    return selfKo && k === selfKo ? null : k;
  };
  if (rel.kind === 'member') {
    // 묶음 안에 있다는 것은 부르는 쪽에서 넓이로 확인한다
    if (norm(rel.group) === me) return null;
    const g = say(rel.group);
    return g ? `${g}에 속함` : null;
  }
  if (rel.kind === 'subject') {
    if (norm(rel.subject) !== me) return null; // 본국이거나 관계없는 나라
    const o = say(rel.overlord);
    return o ? `${o}의 영향 아래` : null;
  }
  if (!rel.parties.some((p) => norm(p) === me)) return null;
  const others = rel.parties.filter((p) => norm(p) !== me).map(ko);
  if (!others.length) return null;
  const list = others.join('·');
  const last = others[others.length - 1];
  if (rel.kind === 'alliance') return `${list}${josa(last, '와', '과')} 동맹`;
  if (rel.kind === 'union') return `${list}${josa(last, '와', '과')} 한 왕실로 묶임`;
  return `${list}${josa(last, '와', '과')} 함께 묶임`;
}
