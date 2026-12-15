// 퍼즐 그림책(cards.html 안의 전체 화면 층). 보상 길 1 (2026-12-15 사용자 결정).
// - 컬러 카드 3장 = 퍼즐 조각 1개. 그림 하나는 조각 9개(컬러 카드 27장)면 열린다. 그림은 차례대로 열린다.
// - 다 열린 그림은 직소 퍼즐로 맞춘다. 뒤 그림일수록 칸이 많다(3,3,4,4,5,5,6,…, 폰은 5×5까지).
//   3×3은 네모 조각, 4×4부터는 볼록·오목 조각(이웃끼리 같은 선, 바깥은 곧은 선). 돌리기 없음.
// - 다 맞춘 그림은 그림책(명화 그림책 등, data/puzzles.json의 book)의 한 장이 된다.
// - 기록은 'hg.puzzle.v1'({ done: [퍼즐 id] })에만. 'hg.cards.v1'은 읽기만(cardbook.js가 컬러 장 수를 넘겨준다).
// - 글은 모두 textContent로만 넣는다.

export const STORE = 'hg.puzzle.v1';
export const CARDS_PER_PIECE = 3;
export const PIECES_PER_PICTURE = 9;
export const PHONE_MAX_GRID = 5;
// 잠긴 그림에서 조각이 드러나는 차례(가운데부터)
export const REVEAL_ORDER = [4, 0, 8, 2, 6, 1, 7, 3, 5];

// ---------- 셈(화면 없이 시험하는 부분) ----------
export const piecesFrom = (colored) => Math.floor(Math.max(0, colored) / CARDS_PER_PIECE);
export const cardsToNextPiece = (colored) => CARDS_PER_PIECE - (Math.max(0, colored) % CARDS_PER_PIECE);
/** 그림 index에 드러난 조각 수(0~9) */
export const revealedOf = (index, pieces) => Math.min(PIECES_PER_PICTURE, Math.max(0, pieces - PIECES_PER_PICTURE * index));
/** 그림 index의 퍼즐 칸 수(n×n의 n). small = 폰 크기 화면 */
export const gridSize = (index, small = false) => Math.min(small ? PHONE_MAX_GRID : Infinity, 3 + Math.floor(index / 2));
export const snapped = (x, y, tx, ty, tol) => Math.hypot(x - tx, y - ty) <= tol;

/** 같은 그림은 늘 같은 조각 모양이 되게: 글자 → 씨앗 → 0~1 난수(mulberry32) */
export function seedOf(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 조각 사이 선의 모양. v[r][c] = (r,c)와 (r,c+1) 사이, h[r][c] = (r,c)와 (r+1,c) 사이.
 * +1 = 앞 조각(왼쪽·위)이 볼록, -1 = 오목. 3×3 이하는 모두 곧은 선(0).
 */
export function makeEdges(n, rand = Math.random) {
  const pick = () => (n < 4 ? 0 : rand() < 0.5 ? 1 : -1);
  const v = Array.from({ length: n }, () => Array.from({ length: n - 1 }, pick));
  const h = Array.from({ length: n - 1 }, () => Array.from({ length: n }, pick));
  return { n, v, h };
}
/** 조각 (r,c)의 네 변: 0 곧음, 1 볼록, -1 오목 */
export function pieceEdges({ n, v, h }, r, c) {
  return {
    top: r === 0 ? 0 : 0 - h[r - 1][c],
    right: c === n - 1 ? 0 : v[r][c],
    bottom: r === n - 1 ? 0 : h[r][c],
    left: c === 0 ? 0 : 0 - v[r][c - 1],
  };
}

// 볼록 하나: 변을 따라 u(0~1), 바깥으로 v(짧은 칸 길이 배). u ↔ 1-u 대칭이라 이웃이 거꾸로 그려도 같은 선
const KNOB = [
  ['L', [0.35, 0]],
  ['C', [0.40, 0], [0.42, 0.05], [0.39, 0.12]],
  ['C', [0.35, 0.22], [0.40, 0.28], [0.50, 0.28]],
  ['C', [0.60, 0.28], [0.65, 0.22], [0.61, 0.12]],
  ['C', [0.58, 0.05], [0.60, 0], [0.65, 0]],
];
export const KNOB_PAD = 0.3; // 볼록이 칸 밖으로 나가는 만큼(짧은 칸 길이 배)

/** 조각 테두리 SVG path. 칸 w×h, 둘레 여백 pad(볼록 자리) 안쪽에 그린다 */
export function piecePath(e, w, h, pad) {
  const T = Math.min(w, h);
  const f = (n) => Math.round(n * 10) / 10;
  const sides = [
    [e.top, pad, pad, 1, 0, 0, -1, w],
    [e.right, pad + w, pad, 0, 1, 1, 0, h],
    [e.bottom, pad + w, pad + h, -1, 0, 0, 1, w],
    [e.left, pad, pad + h, 0, -1, -1, 0, h],
  ];
  let d = `M${f(pad)} ${f(pad)}`;
  for (const [s, x0, y0, dx, dy, nx, ny, L] of sides) {
    const pt = ([u, k]) => `${f(x0 + dx * u * L + nx * k * s * T)} ${f(y0 + dy * u * L + ny * k * s * T)}`;
    if (s) for (const [cmd, ...ps] of KNOB) d += cmd + ps.map(pt).join(' ');
    d += 'L' + pt([1, 0]);
  }
  return d + 'Z';
}

/** 그림책 한 권의 장: 다 맞춘 퍼즐을 데이터 순서대로 */
export const bookPages = (puzzles, done, bookId) => puzzles.filter((p) => p.book === bookId && done.has(p.id));

export function loadDone(store = globalThis.localStorage) {
  try {
    const s = JSON.parse(store.getItem(STORE));
    return new Set(s && Array.isArray(s.done) ? s.done.filter((x) => typeof x === 'string') : []);
  } catch { return new Set(); }
}
export function markDone(id, store = globalThis.localStorage) {
  const done = loadDone(store); // 다른 창에서 더한 것을 지우지 않게 다시 읽어 합친다
  done.add(id);
  try { store.setItem(STORE, JSON.stringify({ done: [...done] })); } catch { /* 못 적어도 놀이는 계속 */ }
  return done;
}

// ---------- 화면 ----------
const NS = 'http://www.w3.org/2000/svg';
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function btn(cls, text, onClick) {
  const b = el('button', cls, text);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  return b;
}
const cssUrl = (src) => `url(${JSON.stringify(src)})`;
function loadImg(src) {
  return new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = fail;
    im.src = src;
  });
}

/**
 * button: 도감 위 막대의 '퍼즐 그림책' 단추(안에 .pz-open-n 조각 수 자리), coloredCount: 컬러 카드 수를 돌려주는 함수,
 * dataUrl: data/puzzles.json 주소(?v=BUILD 붙인 것. config.js는 node 시험에서 못 읽어 여기서 받는다)
 */
export function initPuzzle({ button, coloredCount, dataUrl }) {
  const layer = el('div', 'pz');
  layer.hidden = true;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', '퍼즐 그림책');
  const head = el('header', 'pz-head');
  const back = btn('pz-back', '◀ 퍼즐 목록', () => showHome());
  back.hidden = true;
  const title = el('h2', 'pz-title');
  const chip = el('span', 'pz-chip');
  const close = btn('pz-close', '닫기', () => closeLayer());
  head.append(back, title, chip, close);
  const body = el('div', 'pz-body');
  layer.append(head, body);
  document.body.append(layer);

  let data = null;
  let cleanup = null;
  let onKey = null;
  let returnFocus = null;

  function refresh() {
    const n = piecesFrom(coloredCount());
    const num = button.querySelector('.pz-open-n');
    if (num) num.textContent = String(n);
    button.setAttribute('aria-label', `퍼즐 그림책, 조각 ${n}개`);
    chip.textContent = `🧩 조각 ${n}개`;
  }

  async function open() {
    returnFocus = document.activeElement;
    layer.hidden = false;
    refresh();
    if (!data) {
      body.replaceChildren(el('p', 'pz-msg', '그림을 가져오고 있어요…'));
      try {
        const r = await fetch(dataUrl);
        if (!r.ok) throw new Error(String(r.status));
        data = await r.json();
      } catch {
        body.replaceChildren(el('p', 'pz-msg', '퍼즐을 읽지 못했어요. 잠시 뒤 다시 열어 주세요.'));
        return;
      }
    }
    showHome();
    close.focus();
  }
  function closeLayer() {
    if (cleanup) { cleanup(); cleanup = null; }
    layer.hidden = true;
    body.replaceChildren();
    if (returnFocus && returnFocus.focus) returnFocus.focus();
  }
  button.addEventListener('click', open);
  document.addEventListener('keydown', (e) => {
    if (layer.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLayer(); } else if (onKey) onKey(e);
  });

  function setView(name, text) {
    if (cleanup) { cleanup(); cleanup = null; }
    onKey = null;
    layer.dataset.view = name;
    back.hidden = name === 'home';
    title.textContent = text;
    body.replaceChildren();
    refresh();
  }

  // ---- 목록: 그림마다 3×3 칸(드러난 조각만 보임) ----
  function showHome() {
    setView('home', '🧩 퍼즐 그림책');
    const colored = coloredCount();
    const pieces = piecesFrom(colored);
    const done = loadDone();
    const home = el('div', 'pz-home scroll');
    home.append(el('p', 'pz-lead', '컬러 카드 3장마다 퍼즐 조각이 하나 생겨요. 조각 9개가 모이면 그림 하나를 맞출 수 있어요!'));
    const books = el('div', 'pz-books');
    for (const b of data.books) {
      const k = bookPages(data.puzzles, done, b.id).length;
      books.append(btn('pz-bookbtn', `📖 ${b.title} · ${k}장`, () => showBook(b.id, 0)));
    }
    home.append(books);
    const grid = el('div', 'pz-grid');
    const nowAt = Math.floor(pieces / PIECES_PER_PICTURE); // 조각을 모으는 중인 그림
    data.puzzles.forEach((p, i) => {
      const rev = revealedOf(i, pieces);
      const tile = el('div', 'pz-tile');
      const mini = el('div', 'pz-mini');
      const shown = new Set(REVEAL_ORDER.slice(0, rev));
      for (let k = 0; k < 9; k++) {
        const cell = el('span', 'pz-cell');
        if (shown.has(k)) {
          cell.style.backgroundImage = cssUrl(p.src);
          cell.style.backgroundPosition = `${(k % 3) * 50}% ${Math.floor(k / 3) * 50}%`;
        } else cell.classList.add('hid');
        mini.append(cell);
      }
      loadImg(p.src).then((im) => { mini.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`; }, () => {});
      tile.append(mini, el('h3', 'pz-tile-title', rev > 0 ? p.title : '비밀 그림'));
      const n = gridSize(i, small());
      if (done.has(p.id)) {
        tile.classList.add('done');
        const at = bookPages(data.puzzles, done, p.book).findIndex((x) => x.id === p.id);
        tile.append(btn('pz-tile-btn', '📖 그림책에서 보기', () => showBook(p.book, at)));
      } else if (rev === PIECES_PER_PICTURE) {
        tile.classList.add('ready');
        tile.append(btn('pz-tile-btn primary', `🧩 퍼즐 맞추기 · ${n * n}조각`, () => showPlay(i)));
      } else if (i === nowAt) {
        tile.append(el('p', 'pz-tile-n', `조각 ${rev} / 9`));
        tile.append(el('p', 'pz-tile-hint', `컬러 카드 ${cardsToNextPiece(colored)}장 더 모으면 조각 하나!`));
      } else {
        tile.classList.add('locked');
        tile.append(el('p', 'pz-tile-hint', '🔒 앞 그림을 먼저 모아요'));
      }
      grid.append(tile);
    });
    home.append(grid);
    body.append(home);
  }

  // ---- 퍼즐 맞추기 ----
  async function showPlay(i) {
    const p = data.puzzles[i];
    const n = gridSize(i, small());
    setView('play', p.title);
    const tools = el('div', 'pz-tools');
    const guide = btn('pz-guide', '밑그림 보기');
    guide.setAttribute('aria-pressed', 'false');
    const status = el('span', 'pz-status');
    status.setAttribute('aria-live', 'polite');
    tools.append(guide, status);
    const area = el('div', 'pz-area');
    const board = el('div', 'pz-board');
    area.append(board);
    body.append(tools, area);
    guide.addEventListener('click', () => {
      const on = guide.getAttribute('aria-pressed') !== 'true';
      guide.setAttribute('aria-pressed', String(on));
      board.classList.toggle('guide', on);
    });

    let img;
    try { img = await loadImg(p.src); } catch {
      area.replaceChildren(el('p', 'pz-msg', '그림을 읽지 못했어요.'));
      return;
    }
    if (layer.dataset.view !== 'play' || !area.isConnected) return; // 기다리는 동안 다른 화면으로 갔다
    board.style.backgroundImage = cssUrl(p.src);
    const edges = makeEdges(n, rng(seedOf(p.id)));
    const pieces = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) pieces.push({ r, c, placed: false, x: 0, y: 0, el: null });
    let L = null;
    let zTop = 10;
    let drag = null;
    const uid = seedOf(p.id + Date.now()).toString(36);
    const left = () => pieces.filter((pc) => !pc.placed).length;
    const say = () => { status.textContent = `${pieces.length - left()} / ${pieces.length} 조각`; };

    function makePiece(pc, k) {
      const { cw, ch, pad, bw, bh } = L;
      const W = cw + 2 * pad;
      const H = ch + 2 * pad;
      const d = piecePath(pieceEdges(edges, pc.r, pc.c), cw, ch, pad);
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('class', 'pz-piece' + (pc.placed ? ' placed' : ''));
      s.setAttribute('width', W);
      s.setAttribute('height', H);
      s.setAttribute('viewBox', `0 0 ${W} ${H}`);
      s.dataset.k = k;
      const defs = document.createElementNS(NS, 'defs');
      const clip = document.createElementNS(NS, 'clipPath');
      clip.id = `pz-${uid}-${k}`;
      const cp = document.createElementNS(NS, 'path');
      cp.setAttribute('d', d);
      clip.append(cp);
      defs.append(clip);
      const im = document.createElementNS(NS, 'image');
      im.setAttribute('href', p.src);
      im.setAttribute('x', pad - pc.c * cw);
      im.setAttribute('y', pad - pc.r * ch);
      im.setAttribute('width', bw);
      im.setAttribute('height', bh);
      im.setAttribute('preserveAspectRatio', 'none');
      im.setAttribute('clip-path', `url(#${clip.id})`);
      const edge = document.createElementNS(NS, 'path');
      edge.setAttribute('d', d);
      edge.setAttribute('class', 'pz-hit');
      s.append(defs, im, edge);
      s.style.zIndex = pc.placed ? 1 : ++zTop;
      return s;
    }
    const put = (pc) => { pc.el.style.transform = `translate(${pc.x - L.pad}px, ${pc.y - L.pad}px)`; };

    function layout() {
      const W = area.clientWidth;
      const H = area.clientHeight;
      if (!W || !H) return;
      const wide = W >= H * 1.1;
      const reg = wide ? { x: 0, y: 0, w: W * 0.58, h: H } : { x: 0, y: 0, w: W, h: H * 0.6 };
      const tray = wide ? { x: reg.w, y: 0, w: W - reg.w, h: H } : { x: 0, y: reg.h, w: W, h: H - reg.h };
      const ar = img.naturalWidth / img.naturalHeight;
      const m = 14;
      let bw = reg.w - 2 * m;
      let bh = bw / ar;
      if (bh > reg.h - 2 * m) { bh = reg.h - 2 * m; bw = bh * ar; }
      const bx = reg.x + (reg.w - bw) / 2;
      const by = reg.y + (reg.h - bh) / 2;
      const cw = bw / n;
      const ch = bh / n;
      const pad = Math.ceil(Math.min(cw, ch) * KNOB_PAD);
      L = { W, H, bx, by, bw, bh, cw, ch, pad };
      Object.assign(board.style, { left: `${bx}px`, top: `${by}px`, width: `${bw}px`, height: `${bh}px` });
      area.querySelectorAll('.pz-piece').forEach((s) => s.remove());
      // 받침(tray)에 고르게 섞어 놓는다. 받침이 작으면 조금씩 겹친다
      const loose = pieces.filter((pc) => !pc.placed).sort(() => Math.random() - 0.5);
      const tw = Math.max(cw, tray.w - pad * 2);
      const th = Math.max(ch, tray.h - pad * 2);
      const cols = Math.max(1, Math.round(Math.sqrt((loose.length * tw * ch) / (th * cw))));
      const rows = Math.max(1, Math.ceil(loose.length / cols));
      const slot = (i, len, size, count) => (count > 1 ? (i * (len - size)) / (count - 1) : (len - size) / 2);
      loose.forEach((pc, i) => {
        pc.x = tray.x + pad + slot(i % cols, tw, cw, cols) + (Math.random() - 0.5) * pad;
        pc.y = tray.y + pad + slot(Math.floor(i / cols), th, ch, rows) + (Math.random() - 0.5) * pad;
      });
      pieces.forEach((pc, k) => {
        if (pc.placed) { pc.x = bx + pc.c * cw; pc.y = by + pc.r * ch; }
        pc.el = makePiece(pc, k);
        area.append(pc.el);
        put(pc);
      });
    }

    function lock(pc) {
      pc.placed = true;
      pc.x = L.bx + pc.c * L.cw;
      pc.y = L.by + pc.r * L.ch;
      put(pc);
      pc.el.classList.add('placed', 'snap');
      pc.el.style.zIndex = 1;
      setTimeout(() => pc.el && pc.el.classList.remove('snap'), 450);
      if (navigator.vibrate) navigator.vibrate(12);
      say();
      if (!left()) win();
    }

    function win() {
      markDone(p.id);
      board.classList.add('guide', 'whole');
      const box = el('div', 'pz-win');
      box.append(el('p', 'pz-win-big', '🎉 다 맞췄어요!'), el('p', 'pz-win-sub', '그림책에 새 그림이 한 장 들어갔어요.'));
      const acts = el('div', 'pz-win-acts');
      const at = bookPages(data.puzzles, loadDone(), p.book).findIndex((x) => x.id === p.id);
      acts.append(btn('pz-tile-btn primary', '📖 그림책 보기', () => showBook(p.book, at)), btn('pz-tile-btn', '퍼즐 목록', () => showHome()));
      box.append(acts);
      setTimeout(() => { if (area.isConnected) area.append(box); }, 500);
    }

    area.addEventListener('pointerdown', (e) => {
      const s = e.target.closest && e.target.closest('.pz-piece');
      if (!s || drag) return;
      const pc = pieces[+s.dataset.k];
      if (!pc || pc.placed) return;
      e.preventDefault();
      drag = { pc, id: e.pointerId, ox: e.clientX - pc.x, oy: e.clientY - pc.y };
      try { area.setPointerCapture(e.pointerId); } catch { /* 괜찮다 */ }
      s.style.zIndex = ++zTop;
      s.classList.add('lift');
    });
    area.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { pc } = drag;
      pc.x = Math.min(L.W - L.cw / 2, Math.max(-L.cw / 2, e.clientX - drag.ox));
      pc.y = Math.min(L.H - L.ch / 2, Math.max(-L.ch / 2, e.clientY - drag.oy));
      put(pc);
    });
    const drop = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { pc } = drag;
      drag = null;
      pc.el.classList.remove('lift');
      const tol = Math.min(L.cw, L.ch) * 0.3;
      if (snapped(pc.x, pc.y, L.bx + pc.c * L.cw, L.by + pc.r * L.ch, tol)) lock(pc);
    };
    area.addEventListener('pointerup', drop);
    area.addEventListener('pointercancel', drop);

    layout();
    say();
    let t = 0;
    const onResize = () => { clearTimeout(t); t = setTimeout(() => { if (!drag) layout(); }, 150); };
    window.addEventListener('resize', onResize);
    cleanup = () => { window.removeEventListener('resize', onResize); clearTimeout(t); };
  }

  // ---- 그림책: 다 맞춘 그림이 한 장씩 ----
  function showBook(bookId, at = 0) {
    const book = data.books.find((b) => b.id === bookId) || data.books[0];
    setView('book', `📖 ${book.title}`);
    const pages = bookPages(data.puzzles, loadDone(), book.id);
    const wrap = el('div', 'pz-book');
    if (data.books.length > 1) {
      const tabs = el('div', 'pz-booktabs');
      for (const b of data.books) {
        const t = btn('pz-booktab', b.title, () => showBook(b.id, 0));
        t.setAttribute('aria-pressed', String(b.id === book.id));
        tabs.append(t);
      }
      wrap.append(tabs);
    }
    body.append(wrap);
    if (!pages.length) {
      wrap.append(el('p', 'pz-msg', '아직 그림책이 비어 있어요. 퍼즐을 다 맞추면 한 장씩 늘어나요.'));
      return;
    }
    let k = Math.max(0, Math.min(pages.length - 1, at));
    const page = el('article', 'pz-page');
    const nav = el('div', 'pz-pagenav');
    const prev = btn('pz-flip', '◀', () => go(-1));
    prev.setAttribute('aria-label', '앞 장');
    const next = btn('pz-flip', '▶', () => go(1));
    next.setAttribute('aria-label', '다음 장');
    const num = el('span', 'pz-pagenum');
    nav.append(prev, num, next);
    wrap.append(page, nav);

    function render(dir = 0) {
      const p = pages[k];
      const pic = el('div', 'pz-page-pic');
      const im = new Image();
      im.alt = p.title;
      im.decoding = 'async';
      im.src = p.src;
      pic.append(im);
      const text = el('div', 'pz-page-text scroll');
      text.append(el('h3', 'pz-page-title', p.title));
      for (const line of p.story || []) text.append(el('p', 'pz-page-line', line));
      if (p.credit) text.append(el('p', 'pz-page-credit', `그림: ${p.credit}`));
      page.replaceChildren(pic, text);
      page.classList.remove('turn-l', 'turn-r');
      if (dir) { void page.offsetWidth; page.classList.add(dir > 0 ? 'turn-r' : 'turn-l'); }
      num.textContent = `${k + 1} / ${pages.length}`;
      prev.disabled = k === 0;
      next.disabled = k === pages.length - 1;
    }
    function go(d) {
      const j = k + d;
      if (j < 0 || j >= pages.length) return;
      k = j;
      render(d);
    }
    let start = null;
    page.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; });
    page.addEventListener('pointerup', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    });
    page.addEventListener('pointercancel', () => { start = null; });
    onKey = (e) => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); };
    render();
  }

  refresh();
  return { refresh, get isOpen() { return !layer.hidden; } };
}

const small = () => !!(window.matchMedia && window.matchMedia('(max-width: 600px)').matches);
