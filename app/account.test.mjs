// 실행: node app/account.test.mjs
// 틈틈의 세계(supabase-js v2) 로그인 읽기: 저장 칸 이름, 글 읽기, 만료
import assert from 'node:assert/strict';

globalThis.location = { search: '', hostname: 'localhost' }; // config.js가 읽는다
const { hubKey, parseHub } = await import('./account.js');

assert.equal(hubKey('https://yoagradklsfqoomtykis.supabase.co'), 'sb-yoagradklsfqoomtykis-auth-token');
assert.equal(hubKey(''), null);
assert.equal(hubKey('http://x.supabase.co'), null);

const now = 1_800_000_000_000;
const sess = (expSec, extra = {}) => JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: expSec, user: { id: 'u1', email: 'mom@example.com' }, ...extra });

// 살아 있는 로그인
const h = parseHub(sess(now / 1000 + 3600), now);
assert.deepEqual(h, { hub: true, id: 'mom@example.com', email: 'mom@example.com', uid: 'u1', access: 'tok', exp: now + 3600_000, admin: false });
// 60초 안 남았으면 만료로 본다
assert.deepEqual(parseHub(sess(now / 1000 + 30), now), { hub: true, expired: true, email: 'mom@example.com' });
assert.equal(parseHub(sess(now / 1000 - 10), now).expired, true);
assert.equal(parseHub(sess(undefined), now).expired, true);
// 없음·깨짐·모양이 다름
assert.equal(parseHub(null, now), null);
assert.equal(parseHub('{oops', now), null);
assert.equal(parseHub('"str"', now), null);
assert.equal(parseHub(JSON.stringify({ access_token: 'tok' }), now), null);
assert.equal(parseHub(sess(now / 1000 + 3600, { user: { email: 'x' } }), now), null);

console.log('account.test: 통과');
