// node app/scrollable.test.mjs
// 폰·iPad에서 손가락으로 세로로 밀리려면 그 칸이 .scroll 안에 있어야 한다(shell.js preventPageGestures가 그 밖의 touchmove를 막는다).
// 그래서 CSS에서 세로로 넘칠 수 있는 칸(overflow 또는 overflow-y가 auto/scroll)은 JS에서 만들 때 'scroll' 클래스를 붙여야 한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
// [CSS, 그 칸을 만드는 파일들]. 만드는 꼴: el('div', '…'), x.className = '…', class="…"
for (const [css, files] of [['bundles.css', ['bundles.js']], ['style.css', ['main.js', 'panel.js', 'eventbar.js', '../index.html', '../cards.html']]]) {
  const src = read(css).replace(/\/\*[\s\S]*?\*\//g, '');
  const vertical = new Set();
  for (const [, sel, body] of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/overflow(-y)?\s*:\s*(auto|scroll)/.test(body)) continue;
    for (const one of sel.split(',')) {
      const last = one.trim().split(/\s+/).pop(); // 넘치는 것은 맨 끝 선택자
      const m = last.match(/^\.([\w-]+)/);
      if (m) vertical.add(m[1]);
    }
  }
  assert.ok(vertical.size >= 3, `${css}: 세로로 넘치는 칸을 못 찾음`);
  for (const js of files) {
    const code = read(js);
    for (const cls of vertical) {
      const made = [
        ...code.matchAll(new RegExp(`el\\('\\w+', \`?'?([^'\`)]*\\b${cls}\\b[^'\`)]*)`, 'g')),
        ...code.matchAll(new RegExp(`className = '([^']*\\b${cls}\\b[^']*)'`, 'g')),
        ...code.matchAll(new RegExp(`class="([^"]*\\b${cls}\\b[^"]*)"`, 'g')),
      ].map((m) => m[1]).filter((c) => c.split(/\s+/).includes(cls)); // panel-peek 같은 다른 이름은 빼고
      for (const c of made) assert.ok(/(^|\s)scroll(-x)?(\s|$)/.test(c), `${js}: '${c}'에 scroll 클래스가 없어 폰에서 세로로 안 밀려요`);
    }
  }
}
console.log('scrollable ok');
