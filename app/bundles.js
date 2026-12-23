// 카드 모음집(bundles.html): 카드를 이어진 흐름으로 묶어 보는 화면(2026-12-23 시안, 연표를 대신할 후보).
// - 첫 화면은 묶음 고르기(카드 석 장 부채), 묶음을 열면 종류마다 다른 모양: 흐름 = 지도 + 카드 줄, 계보 = 실로 이은 나라들,
//   사람들 = 가운데 한 사람과 둘레, 테마 = 모두 늘어놓기. 자료는 bundledata.js.
// - 아직 안 모은 카드는 카드 도감과 같이 흑백. 카드를 누르면 큰 카드(cardbox)가 열리고 묶음 차례로 밀어 넘긴다.
// - 주소 ?b=묶음id. 글은 모두 textContent로만 넣는다.

import { versioned } from './config.js';
import { checkVersion, preventPageGestures, showFatal, enableDragScroll } from './shell.js';
import { coloredIds, josa, RELS } from './card.js';
import { createCardBox } from './cardbox.js';
import { makeLinker } from './cardlinks.js';
import { mainImage } from './cardbooklist.js';
import { silhouetteSvg } from './nopic.js';
import { loadNationMaps, nationMapOf, nationMapEl } from './nationmap.js';
import { BUNDLES, KINDS, KOREA, bundleOf, cardsOf, onKorea, startText } from './bundledata.js';

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let byId = new Map();
let rels = RELS;
let colored = new Set();
let cardBox = null;
let now = null; // 열린 묶음
let redraw = () => {}; // 크기가 바뀌면 실을 다시 긋는다

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function sv(tag, attrs) {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}
const yearOf = (c) => startText(c.when && c.when.text);
const lookup = (id) => { const c = byId.get(id); return c && c.reviewed ? c : null; };

/** 카드 그림(없으면 나라 땅 지도 · 국기 · 사람 그림자) */
function pic(c) {
  const box = el('span', 'bd-pic');
  const im = mainImage(c);
  if (im) {
    const i = new Image();
    i.alt = ''; i.decoding = 'async'; i.draggable = false; i.src = im.src;
    box.append(i);
  } else if (nationMapOf(c.id)) box.append(nationMapEl(c.id, { pad: 1.3 }));
  else if (c.iso) {
    const f = new Image();
    f.alt = ''; f.className = 'bd-flag'; f.src = `app/flags/${c.iso.toLowerCase()}.svg`;
    box.append(f);
  } else box.append(silhouetteSvg());
  return box;
}
function open(id) { cardBox.open(lookup(id), { nav: cardsOf(now) }); }
function cardBtn(id, cls, sub) {
  const c = lookup(id);
  const b = el('button', `bd-card ${cls}`);
  b.type = 'button';
  b.dataset.id = id;
  b.classList.toggle('colored', colored.has(id));
  b.append(pic(c), el('span', 'bd-name', c.name_ko));
  if (sub) b.append(el('span', 'bd-year', sub));
  return b;
}
const gotOf = (b) => cardsOf(b).filter((id) => colored.has(id)).length;

// ---------- 묶음 고르기 ----------
function renderHome(main) {
  const list = el('div', 'bd-shelf');
  for (const b of BUNDLES) {
    const a = el('button', 'bd-bundle');
    a.type = 'button';
    const fan = el('span', 'bd-fan');
    for (const id of b.face) {
      const p = pic(lookup(id));
      p.classList.toggle('colored', colored.has(id));
      fan.append(p);
    }
    a.append(fan, el('span', 'bd-kind', KINDS[b.kind]), el('span', 'bd-title', b.name), el('span', 'bd-sub', `${gotOf(b)} / ${cardsOf(b).length}`));
    a.addEventListener('click', () => go(b.id));
    list.append(a);
  }
  main.append(list);
}

// ---------- 사건의 흐름: 지도 + 카드 줄 + 해 ----------
function renderFlow(main, b) {
  const wrap = el('div', 'bd-flow');
  const map = sv('svg', { class: 'bd-map', viewBox: `0 0 ${KOREA.w} ${KOREA.h}`, 'aria-hidden': 'true' });
  map.append(sv('path', { d: KOREA.d, class: 'bd-land' }));
  const pts = b.cards.map((id) => { const w = lookup(id).where; return onKorea(w.lat, w.lng); });
  const trail = sv('polyline', { class: 'bd-trail', points: '' });
  const pins = pts.map(([x, y]) => sv('circle', { cx: x, cy: y, r: 11, class: 'bd-pin' }));
  const here = sv('g', { class: 'bd-here' });
  here.append(sv('circle', { r: 38, class: 'bd-halo' }), sv('circle', { r: 17, class: 'bd-dot' }));
  map.append(trail, ...pins, here);

  const track = el('div', 'bd-track');
  const steps = [];
  const cards = b.cards.map((id, i) => {
    const n = cardBtn(id, 'big', null);
    n.addEventListener('click', () => (i === cur ? open(id) : center(i)));
    if (i) track.append(el('p', 'bd-why', b.why[i - 1]));
    track.append(n);
    const s = el('button', 'bd-step', yearOf(lookup(id)));
    s.type = 'button';
    s.setAttribute('aria-label', lookup(id).name_ko);
    s.addEventListener('click', () => center(i));
    steps.push(s);
    return n;
  });
  const rail = el('div', 'bd-rail');
  rail.append(...steps);
  wrap.append(map, track, rail);
  main.append(wrap);

  let cur = -1;
  const centerX = (n) => n.offsetLeft + n.offsetWidth / 2 - track.clientWidth / 2;
  function center(i) { track.scrollTo({ left: centerX(cards[i]), behavior: calm.matches ? 'auto' : 'smooth' }); }
  function mark() {
    let i = 0;
    cards.forEach((n, k) => { if (Math.abs(centerX(n) - track.scrollLeft) < Math.abs(centerX(cards[i]) - track.scrollLeft)) i = k; });
    if (i === cur) return;
    cur = i;
    cards.forEach((n, k) => n.classList.toggle('on', k === i));
    steps.forEach((n, k) => { n.classList.toggle('on', k === i); n.classList.toggle('past', k < i); });
    pins.forEach((n, k) => n.classList.toggle('past', k <= i));
    trail.setAttribute('points', pts.slice(0, i + 1).map((p) => p.join(',')).join(' '));
    here.style.transform = `translate(${pts[i][0]}px, ${pts[i][1]}px)`;
  }
  track.addEventListener('scroll', mark, { passive: true });
  enableDragScroll(track);
  redraw = () => { if (cur > 0) track.scrollLeft = centerX(cards[cur]); };
  here.style.transition = 'none'; // 처음 자리에는 날아오지 않고 바로 놓기
  mark();
  here.getBoundingClientRect();
  here.style.transition = '';
}

// ---------- 실 ----------
/** 두 요소를 잇는 부드러운 실. 가로로 놓였으면 옆에서 옆, 아니면 아래에서 위 */
function threadPath(a, z, box, tall) {
  const o = box.getBoundingClientRect();
  const p = (tall ? a.parentElement : a).getBoundingClientRect(); // 세로: 이름·연도 글자 아래에서 출발
  const q = z.getBoundingClientRect();
  const [x1, y1, x2, y2] = tall
    ? [p.left + p.width / 2 - o.left, p.bottom - o.top, q.left + q.width / 2 - o.left, q.top - o.top]
    : [p.right - o.left, p.top + p.height / 2 - o.top, q.left - o.left, q.top + q.height / 2 - o.top];
  const m = tall ? (y1 + y2) / 2 : (x1 + x2) / 2;
  return tall ? `M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2}` : `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
}

// ---------- 나라의 계보 ----------
function renderLine(main, b) {
  const wrap = el('div', 'bd-line');
  const scroll = el('div', 'bd-linescroll');
  const board = el('div', 'bd-board');
  const svg = sv('svg', { class: 'bd-threads', 'aria-hidden': 'true' });
  board.append(svg);
  const node = new Map();
  b.cols.forEach((col, x) => col.forEach(([id, y]) => {
    const n = cardBtn(id, 'mini', yearOf(lookup(id)));
    n.style.setProperty('--t', x + 1);
    n.style.setProperty('--s', y);
    n.addEventListener('click', () => pick(id));
    node.set(id, n);
    board.append(n);
  }));
  const ties = b.ties.map(([p, q, word]) => { const path = sv('path', { class: 'bd-thread' }); svg.append(path); return { p, q, word, path }; });
  const say = el('div', 'bd-say');
  scroll.append(board);
  wrap.append(scroll, say);
  main.append(wrap);
  enableDragScroll(scroll);

  function pick(id) {
    const on = ties.filter((t) => t.p === id || t.q === id);
    for (const [k, n] of node) { n.classList.toggle('on', k === id); n.classList.toggle('kin', on.some((t) => t.p === k || t.q === k)); }
    for (const t of ties) t.path.classList.toggle('on', on.includes(t));
    const words = el('div', 'bd-words');
    if (on.length) for (const t of on) {
      const l = el('p');
      l.append(el('b', null, `${lookup(t.p).name_ko} → ${lookup(t.q).name_ko}`), t.word);
      words.append(l);
    } else words.append(el('p', null, lookup(id).when.text));
    const go2 = el('button', 'tt-btn tt-go', `${lookup(id).name_ko} 카드`);
    go2.type = 'button';
    go2.addEventListener('click', () => open(id));
    say.replaceChildren(words, go2);
    requestAnimationFrame(() => showKin(id, on));
  }
  // 세로(폰·iPad 세로)에서는 고른 카드와 그 아래로 이어진 카드가 설명 칸에 가리지 않게 굴린다
  function showKin(id, on) {
    if (getComputedStyle(board).getPropertyValue('--tall').trim() !== '1') return;
    const s = scroll.getBoundingClientRect();
    const me = node.get(id).getBoundingClientRect();
    let bottom = me.bottom;
    for (const t of on) {
      const r = node.get(t.p === id ? t.q : t.p).getBoundingClientRect();
      if (r.top >= me.top) bottom = Math.max(bottom, r.bottom);
    }
    const up = me.top - 8 - s.top;
    const d = up < 0 ? up : Math.min(Math.max(bottom + 8 - s.bottom, 0), up);
    if (d) scroll.scrollBy({ top: d, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  redraw = () => {
    const tall = getComputedStyle(board).getPropertyValue('--tall').trim() === '1';
    svg.setAttribute('width', board.offsetWidth);
    svg.setAttribute('height', board.offsetHeight);
    for (const t of ties) t.path.setAttribute('d', threadPath(node.get(t.p).firstChild, node.get(t.q).firstChild, board, tall));
  };
  pick(b.first);
}

// ---------- 함께한 사람들 ----------
function renderPeople(main, b) {
  const board = el('div', 'bd-people');
  const svg = sv('svg', { class: 'bd-threads', 'aria-hidden': 'true' });
  const hub = cardBtn(b.hub, 'big hub', lookup(b.hub).when.text);
  hub.addEventListener('click', () => open(b.hub));
  board.append(svg, hub);
  const lines = b.mates.map(([id, word, made]) => {
    const m = el('div', 'bd-mate');
    const p = cardBtn(id, 'mid', null);
    p.addEventListener('click', () => open(id));
    const side = el('div', 'bd-mateside');
    side.append(el('p', null, word));
    if (made) {
      const t = cardBtn(made, 'made', null);
      t.addEventListener('click', () => open(made));
      side.append(t);
    }
    m.append(p, side);
    board.append(m);
    const path = sv('path', { class: 'bd-thread on' });
    svg.append(path);
    return { p, path };
  });
  main.append(board);
  redraw = () => {
    svg.setAttribute('width', board.offsetWidth);
    svg.setAttribute('height', board.offsetHeight);
    const o = board.getBoundingClientRect();
    const h = hub.firstChild.getBoundingClientRect();
    const tall = matchMedia('(orientation: portrait)').matches;
    const hb = hub.getBoundingClientRect().bottom - o.top;
    for (const { p, path } of lines) {
      const q = p.firstChild.getBoundingClientRect();
      const x1 = h.left + h.width / 2 - o.left, y1 = h.top + h.height / 2 - o.top;
      const x2 = q.left + q.width / 2 - o.left, y2 = q.top + q.height / 2 - o.top;
      const xl = q.left - 12 - o.left;
      // 세로: 가운데 사람 이름 아래에서 내려와 왼쪽 카드 줄 옆을 따라 내려간다(글 위를 지나지 않게)
      path.setAttribute('d', tall
        ? `M${x1} ${hb}C${x1} ${hb + 24} ${xl} ${hb + 8} ${xl} ${hb + 40}L${xl} ${y2}L${xl + 12} ${y2}`
        : `M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.max(y1, y2) + 14} ${x2} ${y2}`);
    }
  };
}

// ---------- 테마 ----------
function renderTheme(main, b) {
  const grid = el('div', 'bd-grid scroll');
  if (b.cards.length > 12) grid.classList.add('many');
  b.cards.forEach((id, i) => {
    const n = cardBtn(id, 'cell', b.numbered ? null : yearOf(lookup(id)));
    if (b.numbered) n.querySelector('.bd-name').prepend(el('i', 'bd-num', String(i + 1)));
    n.addEventListener('click', () => open(id));
    grid.append(n);
  });
  main.append(grid);
}

// ---------- 같은 때: 우리나라 카드 + 세계지도 위 제자리의 같은 때 카드 ----------
// 지도는 지구본 바탕 그림(정거원통)을 놓인 칸 크기에 맞춰 잘라 쓴다. 카드는 제자리에서 출발해 겹치면 서로 밀어내고, 제자리 점과 줄로 잇는다.
function renderSame(main, b) {
  const wrap = el('div', 'bd-same');
  const home = el('div', 'bd-samehome');
  const stage = el('div', 'bd-samemap');
  const inner = el('div', 'bd-sameinner');
  const world = sv('svg', { class: 'bd-world', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  world.append(sv('image', { href: versioned('data/relief_toy.webp'), x: -180, y: -90, width: 360, height: 180, preserveAspectRatio: 'none' }));
  const lines = sv('svg', { class: 'bd-samelines', 'aria-hidden': 'true' });
  inner.append(world, lines);
  stage.append(inner);
  const say = el('div', 'bd-say');
  wrap.append(home, stage, say);
  main.append(wrap);
  enableDragScroll(stage);

  const ko = lookup(b.home[0]).where; // 우리나라 자리(첫 카드)
  const here = el('span', 'bd-samehere');
  inner.append(here);
  const all = [];
  for (const id of b.home) {
    const n = cardBtn(id, 'mini', yearOf(lookup(id)));
    home.append(n);
    all.push({ id, n, w: ko, home: true });
  }
  for (const id of b.world) {
    const n = cardBtn(id, 'mini', lookup(id).type === 'nation' ? null : yearOf(lookup(id))); // 나라는 세운 해 대신 이름만(그때 있던 나라)
    const dot = el('span', 'bd-samedot');
    const line = sv('line', { class: 'bd-sameline' });
    lines.append(line);
    inner.append(dot, n);
    all.push({ id, n, w: lookup(id).where, dot, line });
  }
  let cur = null;
  function pick(id) {
    if (id === cur) return open(id);
    cur = id;
    const it = all.find((t) => t.id === id);
    for (const t of all) { t.n.classList.toggle('on', t === it); if (t.dot) t.dot.classList.toggle('on', t === it); t.line?.classList.toggle('on', t === it); }
    here.classList.toggle('on', it.home);
    const c = lookup(id);
    const words = el('div', 'bd-words');
    const p = el('p');
    p.append(el('b', null, c.name_ko), ` ${c.when.text}`);
    words.append(p);
    if (b.met[id]) words.append(el('p', 'bd-met', b.met[id]));
    else if (!it.home) { const k = lookup(b.home[0]).name_ko; words.append(el('p', null, `${k}${josa(k, '과', '와')} 같은 때예요`)); }
    const go2 = el('button', 'tt-btn tt-go', `${c.name_ko} 카드`);
    go2.type = 'button';
    go2.addEventListener('click', () => open(id));
    say.replaceChildren(words, go2);
  }
  for (const t of all) t.n.addEventListener('click', () => pick(t.id));
  say.append(el('p', 'bd-sayhint', `${b.name}, 세계 곳곳에서는 어떤 일이 있었을까요? 카드를 눌러 보세요`));

  redraw = () => {
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    // 모든 자리를 담는 경도·위도 칸(+여유) → 놓인 칸 모양에 맞게 넓힌다. 폰처럼 좁으면 옆으로 밀어 보게 더 넓게
    const pts = all.map((t) => t.w);
    let x0 = Math.min(...pts.map((w) => w.lng)) - 14, x1 = Math.max(...pts.map((w) => w.lng)) + 14;
    let y0 = Math.min(...pts.map((w) => w.lat)) - 10, y1 = Math.max(...pts.map((w) => w.lat)) + 12;
    if (y1 - y0 < 50) { const d = (50 - (y1 - y0)) / 2; y0 -= d; y1 += d; } // 카드가 위아래로 비킬 자리
    // 위도는 두 배까지만 늘인다(남극까지 늘어나 카드가 한쪽에 몰리지 않게). iPad는 옆으로 밀지 않고 한눈에,
    // 폰은 높이를 420px 아래로 줄이지 않고 옆으로 밀어 보기(처음엔 우리나라가 보이게)
    const asp = (x1 - x0) / (y1 - y0);
    const wide = W >= 700;
    const ih = Math.round(Math.min(H, wide ? (W / asp) * 2 : Math.max((W / asp) * 2, 420)));
    const iw = Math.round(wide ? W : Math.max(W, (ih * asp) / 2));
    if ((x1 - x0) / (y1 - y0) < iw / ih) { const d = ((y1 - y0) * iw / ih - (x1 - x0)) / 2; x0 -= d; x1 += d; }
    else { const d = ((x1 - x0) * ih / iw - (y1 - y0)) / 2; y0 = Math.max(-85, y0 - d); y1 = Math.min(85, y1 + d); }
    inner.style.width = `${iw}px`; inner.style.height = `${ih}px`;
    world.setAttribute('viewBox', `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`);
    lines.setAttribute('viewBox', `0 0 ${iw} ${ih}`);
    const at = (w) => [((w.lng - x0) / (x1 - x0)) * iw, ((y1 - w.lat) / (y1 - y0)) * ih];
    const [kx, ky] = at(ko);
    here.style.transform = `translate(${kx}px, ${ky}px)`;
    if (iw > W && !stage.dataset.seen) { stage.dataset.seen = '1'; stage.scrollLeft = kx - W + 80; }
    // 카드는 점 바로 위에서 출발 → 겹치는 둘을 덜 겹친 쪽으로 반씩 밀어내기를 되풀이(우리나라 점도 가리지 않게 한 장으로 셈)
    const box = all.filter((t) => !t.home).map((t) => { const [x, y] = at(t.w); return { t, px: x, py: y, w: t.n.offsetWidth, h: t.n.offsetHeight, x: x - t.n.offsetWidth / 2, y: y - t.n.offsetHeight - 10 }; });
    const fixed = { x: kx - 14, y: ky - 14, w: 28, h: 28, still: true };
    const gap = 12;
    for (let k = 0; k < 300; k++) {
      let moved = false;
      for (const a of box) for (const o of [...box, fixed]) {
        if (a === o) continue;
        const dx = Math.min(a.x + a.w, o.x + o.w) - Math.max(a.x, o.x) + gap, dy = Math.min(a.y + a.h, o.y + o.h) - Math.max(a.y, o.y) + gap;
        if (dx <= 0 || dy <= 0) continue;
        moved = true;
        const s = o.still ? 1 : 0.5;
        if (dx < dy) { const m = (a.x + a.w / 2 < o.x + o.w / 2 ? -dx : dx) * s; a.x += m; if (!o.still) o.x -= m; }
        else { const m = (a.y + a.h / 2 < o.y + o.h / 2 ? -dy : dy) * s; a.y += m; if (!o.still) o.y -= m; }
      }
      for (const a of box) { a.x = Math.min(Math.max(a.x, 4), iw - a.w - 4); a.y = Math.min(Math.max(a.y, 4), ih - a.h - 4); }
      if (!moved) break;
    }
    for (const a of box) {
      a.t.n.style.transform = `translate(${a.x}px, ${a.y}px)`;
      a.t.dot.style.transform = `translate(${a.px}px, ${a.py}px)`;
      const cx = Math.min(Math.max(a.px, a.x + 10), a.x + a.w - 10), cy = Math.min(Math.max(a.py, a.y + 10), a.y + a.h - 10);
      for (const [k, v] of Object.entries({ x1: a.px, y1: a.py, x2: cx, y2: cy })) a.t.line.setAttribute(k, v);
    }
  };
}

const VIEWS = { flow: renderFlow, line: renderLine, people: renderPeople, theme: renderTheme, same: renderSame };

function render() {
  colored = new Set(coloredIds());
  const q = new URLSearchParams(location.search);
  const card = q.get('card'); // 큰 카드의 '모음집에서 보기'·옛 연표 주소: 그 카드가 보이는 자리에서
  now = BUNDLES.find((b) => b.id === q.get('b')) || (card && bundleOf(card)) || null;
  redraw = () => {};
  const main = $('bdmain');
  main.replaceChildren();
  $('bdback').hidden = !now;
  $('bdhome').hidden = !!now;
  $('bdname').textContent = now ? now.name : '카드 모음집';
  $('bdnote').textContent = now ? now.sub : '';
  $('bdgot').textContent = now ? `모은 카드 ${gotOf(now)} / ${cardsOf(now).length}` : '';
  if (now) VIEWS[now.kind](main, now); else renderHome(main);
  redraw();
  const n = card && now && main.querySelector(`.bd-card[data-id="${CSS.escape(card)}"]`);
  // 계보는 그 카드를 고르고(누르기와 같음), 흐름은 그 카드로 넘기고, 나머지는 그 카드로 굴려 표시
  if (n) requestAnimationFrame(() => {
    if (now.kind === 'line' || now.kind === 'same') return n.click();
    if (now.kind !== 'flow') n.classList.add('here');
    n.scrollIntoView({ block: now.kind === 'flow' ? 'nearest' : 'center', inline: 'center' });
  });
}
function go(id) {
  history.pushState(null, '', id ? `?b=${id}` : location.pathname);
  render();
}

async function start() {
  preventPageGestures();
  checkVersion();
  let raw;
  try {
    const r = await fetch(versioned('data/cards.json'));
    if (!r.ok) throw new Error(String(r.status));
    raw = await r.json();
  } catch (e) {
    showFatal('카드를 읽지 못했어요. 잠시 뒤 다시 열어 주세요.');
    return;
  }
  byId = new Map(raw.cards.map((c) => [c.id, c]));
  rels = { ...RELS, ...raw.rels };
  await loadNationMaps(versioned);
  const linksOf = makeLinker(() => byId.values(), { rels, visible: (c) => c.reviewed === true });
  cardBox = createCardBox($('cardBox'), {
    lookup, linksOf, rels: () => rels,
    onGlobe: (c) => { location.href = `index.html?view=globe&card=${encodeURIComponent(c.id)}`; },
    placeholder: (c) => (c.type === 'person' ? silhouetteSvg() : nationMapOf(c.id) ? nationMapEl(c.id, { caption: true }) : null),
  });
  // 큰 카드에서 색을 찾고 돌아오면 그 카드만 컬러로(보던 자리는 그대로)
  new MutationObserver(() => {
    if (!$('cardBox').hidden) return;
    colored = new Set(coloredIds());
    for (const n of document.querySelectorAll('.bd-card')) n.classList.toggle('colored', colored.has(n.dataset.id));
    if (now) $('bdgot').textContent = `모은 카드 ${gotOf(now)} / ${cardsOf(now).length}`;
  }).observe($('cardBox'), { attributes: true, attributeFilter: ['hidden'] });
  $('bdback').addEventListener('click', () => go(null));
  window.addEventListener('popstate', render);
  new ResizeObserver(() => redraw()).observe($('bdmain'));
  if (document.fonts) document.fonts.ready.then(() => redraw());
  render();
}
start();
