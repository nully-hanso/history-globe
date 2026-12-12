// 실행: node app/importmap.test.mjs
// 각 페이지의 'BUILD 주소로 받을 모듈' 목록(mods)이 그 페이지가 실제로 불러오는 모듈과 같은지.
// 목록에서 빠진 모듈은 ?v=BUILD 없이 받아져, 배포 뒤 아이패드가 옛 판을 캐시에서 꺼내 새 판과 섞는다(페이지가 안 열림).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const PAGES = { 'index.html': 'main', 'home.html': 'home', 'cards.html': 'cardbook', 'quiz.html': 'quiz', 'account.html': 'accountpage', 'admin.html': 'admin' };

function deps(mod, seen = new Set()) {
  if (seen.has(mod)) return seen;
  seen.add(mod);
  for (const m of read(`app/${mod}.js`).matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([\w-]+)\.js['"]/g)) deps(m[1], seen);
  return seen;
}

for (const [page, entry] of Object.entries(PAGES)) {
  const list = read(page).match(/var mods = \[(.*?)\]/);
  assert.ok(list, `${page}: mods 목록이 없어요`);
  const mods = new Set([...list[1].matchAll(/'([\w-]+)'/g)].map((m) => m[1]));
  const need = deps(entry);
  const missing = [...need].filter((m) => !mods.has(m));
  const extra = [...mods].filter((m) => !need.has(m));
  assert.deepEqual(missing, [], `${page}: mods에 넣어야 해요`);
  assert.deepEqual(extra, [], `${page}: 이 페이지가 쓰지 않는 모듈이에요(빼 주세요)`);
}
console.log('importmap.test: 통과');
