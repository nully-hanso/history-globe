// node app/door.test.mjs
// 틈틈의 세계 문(kids-hub/shared/tt.js)은 data-tt-bar가 없는 앱에서 왼쪽 위에 떠 있다(64px).
// 그래서 tt.js를 읽는 화면의 머리줄은 그만큼(var(--tt-home-w)) 비켜 서야 한다. 모음집 머리줄(.bdtop)이 빠져 뒤로 단추가 문에 가려졌었다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const css = readdirSync(new URL('app/', root)).filter((f) => f.endsWith('.css'))
  .map((f) => read(`app/${f}`).replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
const dodges = new Set(); // var(--tt-home-w)로 비켜 서는 클래스
for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  if (/padding-left\s*:\s*var\(--tt-home-w/.test(body)) for (const [, c] of sel.matchAll(/\.([\w-]+)/g)) dodges.add(c);
}
// 첫 화면(home)은 문 자리(위 왼쪽 64px)에 단추가 없다. 어른 화면(account·admin)은 아이 화면이 아니라 뺐다(따로 확인 안 함)
const SKIP = new Set(['account.html', 'admin.html', 'home.html']);
let n = 0;
for (const f of readdirSync(root).filter((f) => f.endsWith('.html') && !SKIP.has(f))) {
  const html = read(f);
  if (!html.includes('/kids-hub/shared/tt.js') || html.includes('data-tt-bar')) continue;
  const cls = (html.match(/class="(top-left|qtop|cbtop|bdtop|pztop)\b/) || [])[1];
  assert.ok(cls, `${f}: 문 옆 머리줄을 찾지 못함`);
  assert.ok(dodges.has(cls), `${f}: .${cls}가 padding-left: var(--tt-home-w)로 문을 비키지 않음`);
  n++;
}
assert.ok(n >= 4, `확인한 화면 ${n}개`);
// 모음집: 묶음 안에서는 문을 숨기고 그 자리에 뒤로 단추
assert.match(css, /\.bd-in \.tt-home\s*\{[^}]*display:\s*none/);
assert.match(read('app/bundles.js'), /classList\.toggle\('bd-in', !!now\)/);
// 큰 카드가 열린 동안 문을 숨긴다(네 화면이 함께 쓰는 cardbox.js·card.css)
assert.match(read('app/card.css'), /body\.card-open \.tt-home\s*\{[^}]*display:\s*none/);
const box = read('app/cardbox.js');
assert.match(box, /classList\.add\('card-open'\)/);
assert.match(box, /classList\.remove\('card-open'\)/);
console.log('door ok', n);
