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
import { BUNDLES, KINDS, KOREA, NEAR, bundleOf, cardsOf, flowFrame, startText } from './bundledata.js';
import { ASK, isOpen, orderRounds, parsePlay, pickRounds, playOf, storyYear } from './playdata.js';
import { art, stamp, startPlay } from './play.js';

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
// 사람은 산 때(태어난 해만 쓰면 사건 해처럼 읽힘), 나라는 세운 해 없이 이름만(그때 있던 나라), 나머지는 시작 무렵
const sameSub = (c) => (c.type === 'person' ? c.when.text.replace(/\(.*?\)/g, '').trim() : c.type === 'nation' ? null : yearOf(c));
const lookup = (id) => { const c = byId.get(id); return c && c.reviewed ? c : null; };

/** 카드 그림(없으면 나라 땅 지도 · 국기 · 사람 그림자). small이면 작은 그림(tools/bundle_thumbs.py, 폭 300px) */
function pic(c, small) {
  const box = el('span', 'bd-pic');
  const im = mainImage(c);
  if (im) {
    const i = new Image();
    i.alt = ''; i.decoding = 'async'; i.draggable = false; i.loading = 'lazy';
    if (small) i.addEventListener('error', () => { i.src = im.src; }, { once: true }); // 작은 그림이 없으면 원본
    i.src = small ? `app/thumbs/${c.id}.webp` : im.src;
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
  b.append(pic(c, !/\b(big|few)\b/.test(cls)), el('span', 'bd-name', c.name_ko)); // 크게 보이는 카드만 원본
  if (sub) b.append(el('span', 'bd-year', sub));
  return b;
}
const gotOf = (b) => cardsOf(b).filter((id) => colored.has(id)).length;

// ---------- 묶음 고르기 ----------
// 처음엔 모든 묶음이 종류 구분 없이 이어진다. 종류 단추를 누르면 그 종류만, 다시 누르면 모두.
// 묶음을 보고 돌아와도 고른 종류와 보던 자리는 그대로
const KIND_BTN = { flow: '사건', line: '나라', people: '사람', same: '같은 시기', theme: '테마' }; // 폰에서 한 줄에 들어가는 짧은 이름
let kindOn = null;
let homeTop = 0;
function renderHome(main) {
  const list = el('div', 'bd-shelf scroll');
  const items = BUNDLES.map((b) => {
    const n = bundleBtn(b);
    list.append(n);
    return n;
  });
  // 묶음이 하나뿐인 종류는 고르면 화면이 비어 단추를 내지 않는다(그 묶음은 모두 볼 때 보임). 묶음이 늘면 저절로 나온다
  const kinds = Object.keys(KIND_BTN).filter((k) => BUNDLES.filter((b) => b.kind === k).length > 1);
  const btns = kinds.map((kind) => {
    const n = el('button', 'bd-kind', KIND_BTN[kind]);
    n.type = 'button';
    n.setAttribute('aria-label', KINDS[kind]);
    n.addEventListener('click', () => { kindOn = kindOn === kind ? null : kind; list.scrollTop = 0; paint(); });
    return n;
  });
  const paint = () => {
    btns.forEach((n, i) => n.setAttribute('aria-pressed', String(kinds[i] === kindOn)));
    items.forEach((n, i) => { n.hidden = !!kindOn && BUNDLES[i].kind !== kindOn; });
  };
  paint();
  $('bdkinds').replaceChildren(...btns);
  main.append(list);
  list.scrollTop = homeTop;
  list.addEventListener('scroll', () => { homeTop = list.scrollTop; }, { passive: true });
}
function bundleBtn(b) {
    const a = el('button', 'bd-bundle');
    a.type = 'button';
    const fan = el('span', 'bd-fan');
    for (const id of b.face) {
      const p = pic(lookup(id), true);
      p.classList.toggle('colored', colored.has(id));
      fan.append(p);
    }
    if (playOf(b) && stamped(b.id)) fan.append(stamp(playOf(b))); // 놀이를 끝낸 묶음
    a.append(fan, el('span', 'bd-title', b.name)); // 몇 장 모았는지는 묶음 안에서
    a.addEventListener('click', () => go(b.id));
    return a;
}

// ---------- 사건의 흐름: 지도 + 카드 줄 + 해 ----------
function renderFlow(main, b) {
  const wrap = el('div', 'bd-flow');
  const map = sv('svg', { class: 'bd-map', viewBox: `0 0 ${KOREA.w} ${KOREA.h}`, 'aria-hidden': 'true' });
  const frame = flowFrame(b.cards.map((id) => lookup(id).where));
  // 지도는 한 가지 그림체: 남색 땅. 하얼빈·상하이처럼 한반도 밖이 있으면 이웃 땅을 한 겹 어둡게 더 그린다
  const at = frame.korea ? { transform: frame.korea } : {};
  if (frame.wide) {
    map.classList.add('wide');
    map.append(sv('path', { d: NEAR, class: 'bd-near line', ...at }), sv('path', { d: NEAR, class: 'bd-near', ...at }));
  }
  map.append(sv('path', { d: KOREA.d, class: 'bd-land', ...at }));
  const pts = b.cards.map((id) => frame.at(lookup(id).where));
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
  rail.style.setProperty('--n', steps.length);
  const cap = el('div', 'bd-cap'); // 지금 카드의 이름·해·앞 카드에서 이어진 까닭을 한 자리에
  cap.setAttribute('aria-live', 'polite');
  wrap.append(map, track, cap, rail);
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
    const c = lookup(b.cards[i]);
    cap.replaceChildren(el('p', 'bd-capname', c.name_ko), el('p', 'bd-capyear', yearOf(c)), el('p', 'bd-why', i ? b.why[i - 1] : ''));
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
  const scroll = el('div', 'bd-linescroll scroll');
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
  scroll.style.touchAction = 'pan-y'; // 가로는 끌어서(enableDragScroll), 세로는 손가락으로(폰은 세로로 넘친다)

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
    let bottom = me.bottom, top = me.top;
    for (const t of on) {
      const r = node.get(t.p === id ? t.q : t.p).getBoundingClientRect();
      if (r.top >= me.top) bottom = Math.max(bottom, r.bottom); else top = Math.min(top, r.top); // 위로 이어진 카드도 가리지 않게
    }
    const up = top - 8 - s.top;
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
  const board = el('div', 'bd-people scroll');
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
  else if (b.cards.length <= 8) { grid.classList.add('few'); grid.style.setProperty('--cols', Math.ceil(b.cards.length / 2)); } // 6장은 3+3, 8장은 4+4(한 장만 남는 줄이 없게)
  b.cards.forEach((id, i) => {
    const n = cardBtn(id, b.cards.length <= 12 ? 'cell few' : 'cell', // 열두 장까지(아홉 장 3+3+3 포함)는 크게 놓여 원본
      b.numbered ? null : sameSub(lookup(id)) || yearOf(lookup(id)));
    if (b.numbered) n.querySelector('.bd-name').prepend(el('i', 'bd-num', String(i + 1)));
    n.addEventListener('click', () => open(id));
    grid.append(n);
  });
  main.append(grid);
}

/** 땅만 남긴 세계지도 한 장: 지구본 바탕 그림에서 바다(푸른 점)를 비우고 땅을 한 색으로. 한 번 만들어 같이 쓴다 */
let landUrl;
const landMap = () => (landUrl ??= (async () => {
  const im = new Image();
  im.src = versioned('data/relief_toy.webp');
  await im.decode();
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 1024;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0, c.width, c.height);
  x.clearRect(0, 850, c.width, 174); // 남극은 뺀다(밑동이 줄처럼 잘려 보인다)
  const d = x.getImageData(0, 0, c.width, c.height);
  const n = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hg-night-2').trim().slice(1), 16);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i + 3] = d.data[i + 3] && Math.max(0, Math.min(255, (d.data[i] - 110) * 3)); // 땅은 붉은 값이 230 안팎, 바다는 60 아래
    d.data[i] = n >> 16; d.data[i + 1] = (n >> 8) & 255; d.data[i + 2] = n & 255;
  }
  x.putImageData(d, 0, 0);
  return c.toDataURL('image/webp', 0.9); // webp를 못 만드는 브라우저(Safari)는 png로 준다
})().catch(() => { landUrl = null; return null; })); // 못 읽으면 땅 없이(밤하늘만). 다음에 열 때 다시
/** 세계지도 무대. all = 카드마다 { id, home, w(자리), p(화면 자리), dot }. place(box)는 점들이 box 안에 들어가는 가장 큰 배율로 놓는다 */
function worldStage(b) {
  const stage = el('div', 'bd-around');
  const map = el('div', 'bd-samemap');
  const world = sv('svg', { class: 'bd-world', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const tiles = [-540, -180, 180].map((x) => sv('image', { x, y: -90, width: 360.2, height: 180, preserveAspectRatio: 'none' })); // 태평양 너머도 이어지게
  landMap().then((u) => { if (u) for (const t of tiles) t.setAttribute('href', u); });
  world.append(...tiles);
  map.append(world);
  stage.append(map);
  const ko = lookup(b.home[0]).where; // 우리나라 자리(첫 카드)
  const dots = new Map(); // 같은 곳이면 점 하나를 같이 쓴다
  const all = [...b.home, ...b.world].map((id, i) => {
    const home = i < b.home.length;
    const w = home ? ko : lookup(id).where;
    const key = `${Math.round(w.lng)},${Math.round(w.lat)}`;
    if (!dots.has(key)) { const d = el('span', 'bd-samedot'); dots.set(key, d); stage.append(d); }
    return { id, home, w, dot: dots.get(key) };
  });
  const lngs = all.map((t) => t.w.lng), lats = all.map((t) => t.w.lat);
  const [x0, x1, y0, y1] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
  function place(box, k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0))) {
    const W = stage.clientWidth, H = stage.clientHeight;
    const cx = box.x + box.w / 2 - k * (x0 + x1) / 2, cy = box.y + box.h / 2 + k * (y0 + y1) / 2;
    world.setAttribute('viewBox', `${-cx / k} ${-cy / k} ${W / k} ${H / k}`);
    for (const t of all) { t.p = [cx + k * t.w.lng, cy - k * t.w.lat]; t.dot.style.transform = `translate(${t.p[0]}px, ${t.p[1]}px)`; }
  }
  return { stage, all, place };
}
/** 고른 카드의 이름·때·이어진 말 */
function sameWords(b, t) {
  const c = lookup(t.id);
  const words = el('div', 'bd-words');
  const p = el('p');
  p.append(el('b', null, c.name_ko), c.when.text);
  words.append(p);
  if (b.met[t.id]) words.append(el('p', 'bd-met', b.met[t.id]));
  else if (!t.home) { const k = b.who || lookup(b.home[0]).name_ko; words.append(el('p', null, `${k}${josa(k, '과', '와')} 같은 시기예요`)); }
  return words;
}
// ---------- 같은 때: 지도에 고른 카드 한 장, 아래에 모든 카드 ----------
// 고른 카드가 지도 위 제자리로 올라간다(실이 없어도 어디 일인지 보인다). 아래 줄은 서쪽에서 동쪽 순서라 지도와 좌우가 같다.
function renderSame(main, b) {
  const wrap = el('div', 'bd-same scroll');
  const { stage, all, place } = worldStage(b);
  const row = el('div', 'bd-samerow scroll-x');
  const say = el('div', 'bd-say');
  say.setAttribute('aria-live', 'polite');
  wrap.append(stage, say, row);
  main.append(wrap);
  const sorted = [...all].sort((a, z) => a.w.lng - z.w.lng);
  for (const t of sorted) {
    t.n = cardBtn(t.id, 'same', null);
    t.n.addEventListener('click', () => (t === cur ? open(t.id) : mark(t, true)));
    row.append(t.n);
  }
  row.style.setProperty('--n', all.length);
  enableDragScroll(row);
  row.style.touchAction = 'pan-y'; // 옆은 끌어서(enableDragScroll), 세로는 손가락으로(누인 폰은 화면이 세로로 민다). renderPeople과 같이
  let cur = null, hero = null;
  const phone = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
  function put() { // 고른 카드: 점 오른쪽에. 좁은 폰은 점 아래에
    const W = stage.clientWidth, H = stage.clientHeight, w = hero.offsetWidth, h = hero.offsetHeight, [x, y] = cur.p;
    hero.style.left = `${Math.max(12, Math.min(W - w - 12, phone.matches ? x - w / 2 : x + 20))}px`;
    hero.style.top = `${Math.max(0, Math.min(H - h, phone.matches ? y + 16 : y - h / 2))}px`;
  }
  function mark(t, move) {
    cur = t;
    for (const o of all) {
      o.n.classList.toggle('on', o === t);
      o.dot.classList.toggle('on', o.dot === t.dot);
      // 이름이 화면에 없으니 화면 읽기용 이름과 상태
      o.n.setAttribute('aria-label', `${lookup(o.id).name_ko}, ${o === t ? '지도에 보여요. 다시 누르면 카드가 열려요' : '누르면 지도에 보여요'}`);
    }
    if (hero) hero.remove();
    hero = cardBtn(t.id, 'big hero', null);
    hero.setAttribute('aria-label', `${lookup(t.id).name_ko} 카드 열기`);
    hero.addEventListener('click', () => open(t.id));
    stage.append(hero);
    say.replaceChildren(sameWords(b, t));
    redraw();
    row.scrollTo({ left: t.n.offsetLeft + t.n.offsetWidth / 2 - row.clientWidth / 2, behavior: move && !calm.matches ? 'smooth' : 'auto' });
  }
  redraw = () => {
    if (!cur) return;
    const W = stage.clientWidth, H = stage.clientHeight, w = hero.offsetWidth, h = hero.offsetHeight, m = 28;
    place(phone.matches ? { x: m, y: m, w: W - 2 * m, h: H - h - m - 24 } : { x: 56, y: m, w: W - 56 - w - 48, h: H - 2 * m }); // 고른 카드가 앉을 자리를 남긴다
    put();
  };
  mark(all[0]); // 우리나라 첫 카드를 고른 채로 연다
}

// ---------- 묶음 놀이 ----------
// 'hg'로 시작해 사람마다 나뉜다. { 묶음 id: [끝낸 날 'YYYY-MM-DD', …] } — 다시 하기(1·3·7·16일)가 이 날들을 쓴다
const PLAY_KEY = 'hg.play.v1';
const plays = () => { try { return JSON.parse(localStorage.getItem(PLAY_KEY)) || {}; } catch (e) { return {}; } };
const stamped = (id) => !!plays()[id];
const practice = parsePlay(location.search); // ?play=<묶음>: 부모 연습. 다 모으지 않아도 열리고, 아무것도 저장하지 않는다
const allIds = () => new Set(byId.keys());
function storyOf(b, rounds) { // 이야기 한 바퀴: 카드와 까닭(이미 묶음에 있는 말만)
  if (b.kind === 'flow') return b.cards.map((id, i) => [id, i ? b.why[i - 1] : '']);
  if (b.kind === 'people') return b.mates.map(([id, word]) => [id, word]);
  return rounds.at(-1).right.map((id) => [id, (b.met && b.met[id]) || '']);
}
function paintPlay() {
  $('bdplay')?.remove();
  const kind = playOf(now);
  if (!kind) return;
  const pr = !!(practice && practice.id === now.id);
  const need = cardsOf(now), miss = pr ? [] : need.filter((id) => !colored.has(id));
  const lock = kind === 'pick' && !miss.length && pickRounds(now, lookup, pr ? allIds() : colored, BUNDLES).need; // 오답이 모자라면 더 모을 장수
  const open2 = isOpen(now, colored, pr) && !lock;
  const p = { kind, pr };
  const word = kind === 'order' ? '차례로 놓기' : '골라 담기';
  const n = el('button', 'bd-play');
  n.id = 'bdplay'; n.type = 'button';
  n.classList.toggle('locked', !open2);
  n.append(art(p.kind, 'pl-art'), el('span', 't', word));
  if (!open2) {
    const pips = el('span', 'bd-pips');
    pips.style.setProperty('--c', need.length > 7 ? Math.ceil(need.length / 2) : need.length);
    pips.style.setProperty('--cp', Math.ceil(need.length / Math.ceil(need.length / 6))); // 폰의 64px 단추: 한 줄에 6칸까지, 줄마다 고르게
    pips.append(...need.map((id) => el('i', colored.has(id) ? 'got' : '')));
    n.append(pips);
    n.setAttribute('aria-label', `${word}, 카드 ${miss.length || lock}장 더 모으면 열려요`);
  }
  n.addEventListener('click', () => {
    if (open2) return playNow(now, p);
    const cs = [...document.querySelectorAll('#bdmain .bd-card:not(.hero)')].filter((c) => miss.includes(c.dataset.id)); // 아직 안 모은 카드가 반짝
    if (cs[0]) cs[0].scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    for (const c of cs) { c.classList.remove('want'); void c.offsetWidth; c.classList.add('want'); }
  });
  $('bdkinds').after(n);
}
function playNow(b, p) {
  const [ask, hub] = ASK[b.id] || [];
  const make = (fits) => (p.kind === 'order' ? orderRounds(b, lookup, Math.random, fits) : pickRounds(b, lookup, p.pr ? allIds() : colored, BUNDLES, Math.random, fits).rounds);
  startPlay({ kind: p.kind, ask, hub, make }, {
    name: b.name, lookup, pic, yearOf: storyYear, story: (rounds) => storyOf(b, rounds),
    fan: () => { const f = bundleBtn(b).querySelector('.bd-fan'); f.querySelector('.pl-stamp')?.remove(); return f; },
    onDone: () => {
      if (p.pr) return;
      const day = new Date().toLocaleDateString('sv'); // 'YYYY-MM-DD'(이 기기 날짜)
      try { localStorage.setItem(PLAY_KEY, JSON.stringify({ ...plays(), [b.id]: [...[].concat(plays()[b.id] || []), day] })); } catch (e) { /* 저장 못 하면 도장만 안 남는다 */ }
    },
    onClose: () => {},
  });
}

const VIEWS = { flow: renderFlow, line: renderLine, people: renderPeople, theme: renderTheme, same: renderSame };

function showGot() { // 폰은 '모은 카드'를 접고 숫자만
  $('bdgot').replaceChildren(...(now ? [el('span', null, '모은 카드 '), `${gotOf(now)} / ${cardsOf(now).length}`] : []));
}
function render() {
  colored = new Set(coloredIds());
  const q = new URLSearchParams(location.search);
  const card = q.get('card'); // 큰 카드의 '모음집에서 보기'·옛 연표 주소: 그 카드가 보이는 자리에서
  now = BUNDLES.find((b) => b.id === (q.get('b') || q.get('play'))) || (card && bundleOf(card)) || null;
  redraw = () => {};
  const main = $('bdmain');
  main.replaceChildren();
  $('bdback').hidden = !now;
  $('bdhome').hidden = !!now;
  $('bdkinds').hidden = !!now;
  document.body.classList.toggle('bd-in', !!now); // 묶음 안: 틈틈의 세계 문을 숨기고 그 자리에 뒤로(bundles.css)
  $('bdname').textContent = now ? now.name : '카드 모음집';
  $('bdnote').textContent = now ? now.sub : '';
  showGot();
  paintPlay();
  if (now) VIEWS[now.kind](main, now); else renderHome(main);
  redraw();
  const n = card && now && main.querySelector(`.bd-card:not(.hero)[data-id="${CSS.escape(card)}"]`);
  // 계보는 그 카드를 고르고(누르기와 같음), 흐름은 그 카드로 넘기고, 나머지는 그 카드로 굴려 표시
  if (n) requestAnimationFrame(() => {
    if (now.kind === 'line' || now.kind === 'same') return n.classList.contains('on') || n.click(); // 같은 때는 고른 카드를 또 누르면 큰 카드가 열린다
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
    showGot();
    paintPlay();
  }).observe($('cardBox'), { attributes: true, attributeFilter: ['hidden'] });
  $('bdback').addEventListener('click', () => go(null));
  window.addEventListener('popstate', render);
  new ResizeObserver(() => redraw()).observe($('bdmain'));
  if (document.fonts) document.fonts.ready.then(() => redraw());
  render();
  if (practice && now && now.id === practice.id) $('bdplay')?.click(); // 연습 주소는 놀이로 바로
}
start();
