// 퍼즐 그림책(quiz.html '놀이' 칸이 여는 전체 화면 층). 보상 길 1 (2026-12-15 사용자 결정).
// - 컬러 카드 3장 = 퍼즐 조각 1개. 그림 하나는 조각 9개(컬러 카드 27장)면 열린다. 그림은 차례대로 열린다.
// - 다 열린 그림은 직소 퍼즐로 맞춘다. 뒤 그림일수록 단계 n이 크다(3,3,4,4,5,5,6,6,7,7,8,8,8…, 8에서 멈춤, 폰은 5까지).
//   칸은 그림 모양을 따른다(2026-12-16): 가로세로비 ar = 너비/높이, 가로 = round(n·√ar), 세로 = round(n/√ar),
//   각각 3 ~ n+2(폰은 6까지)로 자른다. 조각이 거의 정사각형이고 모두 n×n개쯤. 정사각형 그림은 n×n 그대로.
//   단계 3은 네모 조각, 단계 4부터는 볼록·오목 조각(이웃끼리 같은 선, 바깥은 곧은 선). 돌리기 없음.
// - 다 맞춘 그림은 그림책(명화 그림책 등, data/puzzles.json의 book)의 한 장이 된다. 장 = 그림 + '그림 읽기'(look·spot·made).
// - 기록은 'hg.puzzle.v1'({ done: [퍼즐 id] })에만. 'hg.cards.v1'은 읽기만(부르는 쪽이 컬러 장 수를 넘겨준다).
// - 글은 모두 textContent로만 넣는다. 아이콘은 이모지 대신 선 그림(lineicon.js).
// - 다 맞춘 그림도 '다시 맞추기'로 또 할 수 있다(그림책 장은 그대로). 받침 구석에 완성 그림 미리보기(늘 공짜).
// - 밑그림(판 위 흐린 흑백)은 그 그림 카드의 빈칸 문제를 맞히면 15초. 3분이 지나거나 8번 헛놓으면 한 번 공짜.

import { lineIcon } from './lineicon.js';

export const STORE = 'hg.puzzle.v1';
export const CARDS_PER_PIECE = 3;
export const PIECES_PER_PICTURE = 9;
export const PHONE_MAX_GRID = 5;
export const MAX_GRID = 8;
export const PHONE_MAX_SIDE = 6;
// 잠긴 그림에서 조각이 드러나는 차례(가운데부터)
export const REVEAL_ORDER = [4, 0, 8, 2, 6, 1, 7, 3, 5];

// ---------- 셈(화면 없이 시험하는 부분) ----------
export const piecesFrom = (colored) => Math.floor(Math.max(0, colored) / CARDS_PER_PIECE);
export const cardsToNextPiece = (colored) => CARDS_PER_PIECE - (Math.max(0, colored) % CARDS_PER_PIECE);
/** 그림 index에 드러난 조각 수(0~9) */
export const revealedOf = (index, pieces) => Math.min(PIECES_PER_PICTURE, Math.max(0, pieces - PIECES_PER_PICTURE * index));
/** 그림 index의 퍼즐 단계 n(조각 수 ≈ n×n). small = 폰 크기 화면 */
export const gridSize = (index, small = false) => Math.min(small ? PHONE_MAX_GRID : MAX_GRID, 3 + Math.floor(index / 2));
/** 단계 n을 그림 가로세로비 ar(너비/높이)에 맞춰 가로 cols × 세로 rows로. 조각이 거의 정사각형 */
export function gridDims(index, ar, small = false) {
  const n = gridSize(index, small);
  const s = Math.sqrt(ar > 0 && Number.isFinite(ar) ? ar : 1);
  const hi = small ? Math.min(PHONE_MAX_SIDE, n + 2) : n + 2;
  const fit = (x) => Math.max(3, Math.min(hi, Math.round(x)));
  return { cols: fit(n * s), rows: fit(n / s) };
}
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
 * +1 = 앞 조각(왼쪽·위)이 볼록, -1 = 오목. tabs가 거짓(단계 3)이면 모두 곧은 선(0).
 */
export function makeEdges(cols, rows, rand = Math.random, tabs = true) {
  const pick = () => (!tabs ? 0 : rand() < 0.5 ? 1 : -1);
  const v = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, pick));
  const h = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, pick));
  return { cols, rows, v, h };
}
/** 조각 (r,c)의 네 변: 0 곧음, 1 볼록, -1 오목 */
export function pieceEdges({ cols, rows, v, h }, r, c) {
  return {
    top: r === 0 ? 0 : 0 - h[r - 1][c],
    right: c === cols - 1 ? 0 : v[r][c],
    bottom: r === rows - 1 ? 0 : h[r][c],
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

// ---- 밑그림 문제·도움 ----
export const GUIDE_SECONDS = 15;
export const HELP_AFTER_MS = 3 * 60 * 1000;
export const HELP_AFTER_MISSES = 8;
/** 공짜 밑그림을 내밀 때인가: 이번 판에서 아직 안 썼고, 3분이 지났거나 8번 헛놓았으면 */
export const helpDue = ({ ms, misses, used }) => !used && (ms >= HELP_AFTER_MS || misses >= HELP_AFTER_MISSES);

function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/**
 * 카드 kid_text의 가릴 말(hidden) 하나를 빈칸으로 한 문장 + 고를 말 3개(정답 + 다른 카드의 가릴 말 2개).
 * pool: 다른 카드들의 가릴 말. skip: 방금 낸 정답(가릴 말이 2개 이상이면 다른 말을 낸다). 낼 수 없으면 null.
 */
export function makeQuiz(card, pool, rand = Math.random, skip = null) {
  const text = (card && card.kid_text) || '';
  const words = [...new Set(((card && card.hidden) || []).map((h) => h && h.text).filter((w) => w && text.includes(w)))];
  if (!words.length) return null;
  const from = words.length > 1 ? words.filter((w) => w !== skip) : words;
  const answer = from[Math.floor(rand() * from.length)];
  const sentence = text.split(/(?<=[.!?])\s+/).find((x) => x.includes(answer)) || text;
  const near = (w) => words.includes(w) || sentence.includes(w) || w.includes(answer) || answer.includes(w);
  const others = shuffle([...new Set(pool)].filter((w) => typeof w === 'string' && w && !near(w)), rand).slice(0, 2);
  if (others.length < 2) return null;
  return { answer, text: sentence.split(answer).join('＿＿＿'), choices: shuffle([answer, ...others], rand) };
}

/** 그림책 한 권의 장: 다 맞춘 퍼즐을 데이터 순서대로 */
export const bookPages = (puzzles, done, bookId) => puzzles.filter((p) => p.book === bookId && done.has(p.id));
// 그림책 넘기기: 보는 자리 v = 0(표지), 1~n(그림 n장). 넓은 가로 화면은 v마다 두 쪽(왼쪽 그림, 오른쪽 그림 읽기)
export const WIDE_BOOK = '(orientation: landscape) and (min-width: 761px)'; // puzzle.css 펼친 두 쪽 조건과 같게
/** v에서 d만큼 넘긴 자리. 끝을 넘으면 null */
export const stepView = (v, d, n) => (v + d < 0 || v + d > n ? null : v + d);
/** 쪽 번호(표지는 없음). 넓은 화면 [왼쪽, 오른쪽], 좁은 화면 [한 쪽] */
export const pageNums = (v, wide) => (v <= 0 ? [] : wide ? [2 * v - 1, 2 * v] : [v]);
/** 손가락으로 민 거리 → 넘길 쪽(1 다음, -1 앞, 0 안 넘김). 가로로 충분히, 세로보다 많이 밀어야 */
export const swipeDir = (dx, dy, min = 50) => (Math.abs(dx) >= min && Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx < 0 ? 1 : -1) : 0);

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
const ico = (name) => lineIcon(name, false, 'pz-ico');
/** 아이콘 + 글. 요소 안을 바꾼다 */
function setLabel(n, name, text) {
  n.replaceChildren(...(name ? [ico(name)] : []), ...(text ? [document.createTextNode(text)] : []));
  return n;
}
/** 아이콘 붙은 단추. 글이 없으면 aria-label을 꼭 준다 */
function ibtn(cls, name, text, onClick, label) {
  const b = setLabel(btn(cls, null, onClick), name, text);
  if (label) b.setAttribute('aria-label', label);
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
 * coloredCount: 컬러 카드 수를 돌려주는 함수,
 * dataUrl: data/puzzles.json 주소(?v=BUILD 붙인 것. config.js는 node 시험에서 못 읽어 여기서 받는다),
 * cards: 보이는 카드 목록을 돌려주는 함수(밑그림 문제용. 부르는 쪽이 이미 읽은 것을 넘긴다),
 * onClose: 층을 닫은 뒤 부른다(부르는 쪽 진행 표시 새로 그리기).
 * 돌려주는 것: { open(), load(), summary() → { pieces, done, total }, refresh(), isOpen }
 */
export function initPuzzle({ coloredCount, dataUrl, cards = () => [], onClose = () => {} }) {
  const layer = el('div', 'pz');
  layer.hidden = true;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', '퍼즐 그림책');
  const head = el('header', 'pz-head');
  const back = ibtn('pz-back', 'back', '', () => showHome());
  back.append(el('span', 'btn-label', '퍼즐 목록')); // 폰: 글은 읽어 주기용으로만(style.css .btn-label), 제목 자리를 넓힌다
  back.hidden = true;
  const title = el('h2', 'pz-title');
  const chip = el('span', 'pz-chip');
  const close = ibtn('pz-close', 'cross', '닫기', () => closeLayer());
  head.append(back, title, chip, close);
  const body = el('div', 'pz-body');
  layer.append(head, body);
  document.body.append(layer);

  let data = null;
  let cleanup = null;
  let onKey = null;
  let returnFocus = null;

  function refresh() {
    setLabel(chip, 'puzzle', `조각 ${piecesFrom(coloredCount())}개`);
  }
  /** 퍼즐 목록을 한 번만 읽는다. 실패하면 다음에 다시 */
  let loading = null;
  function load() {
    if (!loading) {
      loading = fetch(dataUrl).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .then((j) => { data = j; return j; }, (e) => { loading = null; throw e; });
    }
    return loading;
  }
  /** 부르는 쪽 진행 표시용. total은 목록을 읽기 전엔 0 */
  function summary() {
    const done = loadDone();
    const list = data ? data.puzzles : [];
    return { pieces: piecesFrom(coloredCount()), done: list.filter((p) => done.has(p.id)).length, total: list.length };
  }

  async function open() {
    returnFocus = document.activeElement;
    layer.hidden = false;
    refresh();
    if (!data) {
      body.replaceChildren(el('p', 'pz-msg', '그림을 가져오고 있어요…'));
      try { await load(); } catch {
        body.replaceChildren(el('p', 'pz-msg', '퍼즐을 읽지 못했어요. 잠시 뒤 다시 열어 주세요.'));
        return;
      }
      if (layer.hidden) return; // 읽는 동안 닫았다
    }
    showHome();
    close.focus();
  }
  function closeLayer() {
    if (cleanup) { cleanup(); cleanup = null; }
    layer.hidden = true;
    body.replaceChildren();
    if (returnFocus && returnFocus.isConnected && returnFocus.focus) returnFocus.focus();
    onClose();
  }
  document.addEventListener('keydown', (e) => {
    if (layer.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLayer(); } else if (onKey) onKey(e);
  });

  function setView(name, text, icon = null) {
    if (cleanup) { cleanup(); cleanup = null; }
    onKey = null;
    layer.dataset.view = name;
    back.hidden = name === 'home';
    setLabel(title, icon, text);
    body.replaceChildren();
    refresh();
  }

  // ---- 목록: 그림마다 3×3 칸(드러난 조각만 보임) ----
  function showHome() {
    setView('home', '퍼즐 그림책', 'puzzle');
    const colored = coloredCount();
    const pieces = piecesFrom(colored);
    const done = loadDone();
    const home = el('div', 'pz-home scroll');
    home.append(el('p', 'pz-lead', '컬러 카드 3장마다 퍼즐 조각이 하나 생겨요. 조각 9개가 모이면 그림 하나를 맞출 수 있어요!'));
    const books = el('div', 'pz-books');
    for (const b of data.books) {
      const k = bookPages(data.puzzles, done, b.id).length;
      books.append(ibtn('pz-bookbtn', 'book', `${b.title} · ${k}장`, () => showBook(b.id)));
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
      let playBtn = null; // 조각 수는 그림 비율을 알아야 셀 수 있다
      loadImg(p.src).then((im) => {
        mini.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`;
        const { cols, rows } = gridDims(i, im.naturalWidth / im.naturalHeight, small());
        if (playBtn) setLabel(playBtn, 'puzzle', `퍼즐 맞추기 · ${cols * rows}조각`);
      }, () => {});
      tile.append(mini, el('h3', 'pz-tile-title', rev > 0 ? p.title : '비밀 그림'));
      if (done.has(p.id)) {
        tile.classList.add('done');
        const at = bookPages(data.puzzles, done, p.book).findIndex((x) => x.id === p.id);
        tile.append(ibtn('pz-tile-btn', 'book', '그림책에서 보기', () => showBook(p.book, at)), ibtn('pz-tile-btn', 'puzzle', '다시 맞추기', () => showPlay(i)));
      } else if (rev === PIECES_PER_PICTURE) {
        tile.classList.add('ready');
        playBtn = ibtn('pz-tile-btn primary', 'puzzle', '퍼즐 맞추기', () => showPlay(i));
        tile.append(playBtn);
      } else if (i === nowAt) {
        tile.append(el('p', 'pz-tile-n', `조각 ${rev} / 9`));
        tile.append(el('p', 'pz-tile-hint', `컬러 카드 ${cardsToNextPiece(colored)}장 더 모으면 조각 하나!`));
      } else {
        tile.classList.add('locked');
        tile.append(setLabel(el('p', 'pz-tile-hint'), 'lock', '앞 그림을 먼저 모아요'));
      }
      grid.append(tile);
    });
    home.append(grid);
    body.append(home);
  }

  // ---- 퍼즐 맞추기 ----
  async function showPlay(i) {
    const p = data.puzzles[i];
    setView('play', p.title);
    const replay = loadDone().has(p.id);
    const tools = el('div', 'pz-tools');
    const status = el('span', 'pz-status');
    const tip = el('span', 'pz-tip');
    tools.append(status, tip);
    tools.setAttribute('aria-live', 'polite');
    const area = el('div', 'pz-area');
    const board = el('div', 'pz-board');
    // 밑그림 단추: 판 바로 아래(layout()이 자리를 잡는다)
    const bar = el('div', 'pz-guidebar');
    const guide = btn('pz-guide', '밑그림 보기');
    guide.setAttribute('aria-pressed', 'false');
    const count = el('span', 'pz-count');
    bar.append(guide, count);
    // 완성 그림 미리보기(상자 뚜껑): 받침 구석. 누르고 있으면 커진다
    const lid = el('div', 'pz-lid');
    lid.setAttribute('role', 'img');
    lid.setAttribute('aria-label', '완성 그림 미리보기. 누르고 있으면 커져요');
    lid.style.backgroundImage = cssUrl(p.src);
    const lidHide = ibtn('pz-lid-x', 'cross', '', () => setLid(false), '미리보기 숨기기');
    lid.append(lidHide);
    const lidShow = ibtn('pz-lid-show', 'picture', '완성 그림', () => setLid(true));
    lidShow.hidden = true;
    area.append(board, bar, lid, lidShow);
    body.append(tools, area);
    function setLid(on) {
      lid.hidden = !on;
      lidShow.hidden = on;
      (on ? lidHide : lidShow).focus();
    }
    const unbig = () => lid.classList.remove('big');
    lid.addEventListener('pointerdown', (e) => {
      if (lidHide.contains(e.target)) return;
      e.preventDefault();
      try { lid.setPointerCapture(e.pointerId); } catch { /* 괜찮다 */ }
      lid.classList.add('big');
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lid.addEventListener(t, unbig);

    let img;
    try { img = await loadImg(p.src); } catch {
      area.replaceChildren(el('p', 'pz-msg', '그림을 읽지 못했어요.'));
      return;
    }
    if (layer.dataset.view !== 'play' || !area.isConnected) return; // 기다리는 동안 다른 화면으로 갔다
    board.style.backgroundImage = cssUrl(p.src);
    const G = gridDims(i, img.naturalWidth / img.naturalHeight, small());
    const edges = makeEdges(G.cols, G.rows, rng(seedOf(p.id)), gridSize(i, small()) > 3);
    const pieces = [];
    for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) pieces.push({ r, c, placed: false, x: 0, y: 0, el: null });
    let L = null;
    let zTop = 10;
    let drag = null;
    const uid = seedOf(p.id + Date.now()).toString(36);
    const left = () => pieces.filter((pc) => !pc.placed).length;
    const say = () => { status.textContent = `${pieces.length - left()} / ${pieces.length} 조각`; };

    // ---- 밑그림: 문제를 맞히면 15초. 오래 걸리면 한 번 공짜 ----
    const started = Date.now();
    let misses = 0;
    let free = false; // 공짜 한 번을 내밀었고 아직 안 씀
    let freeUsed = false;
    let guideLeft = 0;
    let guideTimer = 0;
    let quizBox = null;
    const label = () => { setLabel(guide, free ? 'gift' : null, free ? '밑그림 공짜로 보기' : '밑그림 보기'); };
    function guideOff() {
      clearInterval(guideTimer);
      guideLeft = 0;
      board.classList.remove('guide');
      guide.setAttribute('aria-pressed', 'false');
      count.textContent = '';
      label();
    }
    function guideOn() {
      board.classList.add('guide');
      guide.setAttribute('aria-pressed', 'true');
      guide.textContent = '밑그림 끄기';
      guideLeft = GUIDE_SECONDS;
      count.textContent = `${guideLeft}초`;
      clearInterval(guideTimer);
      guideTimer = setInterval(() => {
        guideLeft -= 1;
        if (guideLeft <= 0) guideOff(); else count.textContent = `${guideLeft}초`;
      }, 1000);
    }
    function checkHelp() {
      if (free || !left() || !helpDue({ ms: Date.now() - started, misses, used: freeUsed })) return;
      free = true;
      label();
      tip.textContent = '조금 도와줄까요? 밑그림을 공짜로 한 번 볼 수 있어요';
    }
    const helpTimer = setInterval(checkHelp, 5000);
    const card = cards().find((c) => c.id === p.card);
    const pool = () => cards().filter((c) => c.id !== p.card).flatMap((c) => (c.hidden || []).map((h) => h && h.text));
    function closeQuiz() { if (quizBox) { quizBox.remove(); quizBox = null; guide.focus(); } }
    function askQuiz(prev = null, note = '') {
      const q = makeQuiz(card, pool(), Math.random, prev);
      if (!q) { closeQuiz(); guideOn(); return; } // 문제를 낼 수 없는 카드면 그냥 보여 준다
      if (quizBox) quizBox.remove();
      quizBox = el('div', 'pz-quiz');
      quizBox.setAttribute('role', 'dialog');
      quizBox.setAttribute('aria-label', '밑그림 문제');
      quizBox.append(el('p', 'pz-quiz-head', `빈칸에 들어갈 말을 고르면 밑그림을 ${GUIDE_SECONDS}초 동안 볼 수 있어요`), el('p', 'pz-quiz-q', q.text));
      const acts = el('div', 'pz-quiz-acts');
      for (const w of q.choices) {
        acts.append(btn('pz-tile-btn', w, () => {
          if (w === q.answer) { closeQuiz(); guideOn(); } else askQuiz(q.answer, '아쉬워요! 다른 문제를 내 볼게요.');
        }));
      }
      quizBox.append(acts);
      const msg = el('p', 'pz-quiz-msg', note);
      msg.setAttribute('aria-live', 'polite');
      quizBox.append(msg, btn('pz-quiz-close', '그만둘래요', closeQuiz));
      area.append(quizBox);
      acts.firstChild.focus();
    }
    guide.addEventListener('click', () => {
      if (guideLeft) { guideOff(); return; }
      if (free) { free = false; freeUsed = true; tip.textContent = ''; guideOn(); return; }
      askQuiz();
    });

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
      const BAR = 56; // 판 아래 밑그림 단추 줄
      let bw = reg.w - 2 * m;
      let bh = bw / ar;
      if (bh > reg.h - 2 * m - BAR) { bh = reg.h - 2 * m - BAR; bw = bh * ar; }
      const bx = reg.x + (reg.w - bw) / 2;
      const by = reg.y + (reg.h - BAR - bh) / 2;
      Object.assign(bar.style, { left: `${reg.x + reg.w / 2}px`, top: `${by + bh + 6}px`, maxWidth: `${reg.w}px` });
      // 미리보기: 받침 오른쪽 위 구석. 조각은 그 구석을 비우고 놓는다
      let lw = Math.min(200, Math.max(72, W * 0.2));
      let lh = lw / ar;
      if (lh > 160) { lh = 160; lw = lh * ar; }
      Object.assign(lid.style, { left: `${W - lw - 14}px`, top: `${tray.y + 14}px`, width: `${lw}px`, height: `${lh}px` });
      lid.style.setProperty('--big', String(Math.max(1, Math.min((W * 0.75) / lw, (H * 0.85) / lh))));
      Object.assign(lidShow.style, { right: '8px', top: `${tray.y + 8}px` });
      if (wide) { tray.y += lh + 22; tray.h -= lh + 22; } else tray.w -= lw + 22;
      const cw = bw / G.cols;
      const ch = bh / G.rows;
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
      guideOff();
      closeQuiz();
      clearInterval(helpTimer);
      tip.textContent = '';
      bar.hidden = true;
      lid.hidden = true;
      lidShow.hidden = true;
      board.classList.add('guide', 'whole');
      const box = el('div', 'pz-win');
      box.append(setLabel(el('p', 'pz-win-big'), 'sparkle', '다 맞췄어요!'), el('p', 'pz-win-sub', replay ? '또 다 맞췄어요! 그림책에 잘 있어요.' : '그림책에 새 그림이 한 장 들어갔어요.'));
      const acts = el('div', 'pz-win-acts');
      const at = bookPages(data.puzzles, loadDone(), p.book).findIndex((x) => x.id === p.id);
      acts.append(ibtn('pz-tile-btn primary', 'book', '그림책 보기', () => showBook(p.book, at)), btn('pz-tile-btn', '퍼즐 목록', () => showHome()));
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
      if (snapped(pc.x, pc.y, L.bx + pc.c * L.cw, L.by + pc.r * L.ch, tol)) { lock(pc); return; }
      const cx = pc.x + L.cw / 2;
      const cy = pc.y + L.ch / 2;
      if (cx > L.bx && cx < L.bx + L.bw && cy > L.by && cy < L.by + L.bh) { misses += 1; checkHelp(); } // 판 위에 놓았지만 안 맞음
    };
    area.addEventListener('pointerup', drop);
    area.addEventListener('pointercancel', drop);

    layout();
    say();
    let t = 0;
    const onResize = () => { clearTimeout(t); t = setTimeout(() => { if (!drag) layout(); }, 150); };
    window.addEventListener('resize', onResize);
    cleanup = () => { window.removeEventListener('resize', onResize); clearTimeout(t); clearInterval(guideTimer); clearInterval(helpTimer); };
  }

  // ---- 그림책: 표지 + 다 맞춘 그림이 한 장씩 ----
  // 넓은 가로 화면은 펼친 두 쪽(왼쪽 그림, 오른쪽 그림 읽기)이고 오른쪽 쪽이 책처럼 넘어간다.
  // 세로·좁은 화면은 한 쪽(그림 위, 글 아래)이 왼쪽 끝을 축으로 넘어간다. 움직임 줄이기 설정이면 흐려지며 바뀐다.
  // at: 열 그림의 차례(bookPages 안 index). 없으면(-1) 표지부터.
  function showBook(bookId, at = -1) {
    const book = data.books.find((b) => b.id === bookId) || data.books[0];
    setView('book', book.title, 'book');
    const pages = bookPages(data.puzzles, loadDone(), book.id);
    const n = pages.length;
    const wrap = el('div', 'pz-book');
    if (data.books.length > 1) {
      const tabs = el('div', 'pz-booktabs');
      for (const b of data.books) {
        const t = btn('pz-booktab', b.title, () => showBook(b.id));
        t.setAttribute('aria-pressed', String(b.id === book.id));
        tabs.append(t);
      }
      wrap.append(tabs);
    }
    body.append(wrap);
    if (!n) {
      wrap.append(el('p', 'pz-msg', '아직 그림책이 비어 있어요. 퍼즐을 다 맞추면 한 장씩 늘어나요.'));
      return;
    }
    const wideMQ = window.matchMedia(WIDE_BOOK);
    const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let v = Math.max(0, Math.min(n, at + 1));
    const sheet = el('div', 'pz-sheet');
    const nav = el('div', 'pz-pagenav');
    const prev = ibtn('pz-flip', 'back', '', () => turn(-1), '앞 장');
    const next = ibtn('pz-flip', 'next', '', () => turn(1), '다음 장');
    const num = el('span', 'pz-pagenum');
    const again = ibtn('pz-tile-btn', 'puzzle', '다시 맞추기', () => showPlay(data.puzzles.indexOf(pages[v - 1])));
    nav.append(prev, num, next, again);
    wrap.append(sheet, nav);

    /** 자리 at의 펼친 면: { spread, l(그림 쪽), r(글 쪽) } */
    function build(at) {
      const spread = el('div', 'pz-spread');
      const l = el('section', 'pz-pg pz-pg-l');
      const r = el('section', 'pz-pg pz-pg-r');
      if (at === 0) {
        spread.classList.add('cover');
        l.classList.add('end');
        const c = el('div', 'pz-cover');
        c.append(lineIcon('book', false, 'pz-cover-ico'), el('h3', 'pz-cover-title', book.title),
          el('p', 'pz-cover-n', `그림 ${n}장`), el('p', 'pz-cover-hint', '옆으로 넘겨 보세요'));
        r.append(c);
      } else {
        const p = pages[at - 1];
        const pic = el('div', 'pz-pg-pic');
        const im = new Image();
        im.alt = p.title;
        im.decoding = 'async';
        im.draggable = false; // 그림을 끌면 밀기 대신 그림 끌기가 시작되지 않게
        im.src = p.src;
        pic.append(im);
        l.append(pic);
        const text = el('div', 'pz-pg-text scroll');
        text.append(el('h3', 'pz-page-title', p.title));
        if (p.made) text.append(el('p', 'pz-page-made', p.made));
        for (const line of p.look || []) text.append(el('p', 'pz-page-line', line));
        if (p.spot && p.spot.length) {
          const ul = el('ul', 'pz-spot');
          for (const s of p.spot) ul.append(el('li', null, s));
          text.append(setLabel(el('h4', 'pz-spot-head'), 'sparkle', '찾아보세요'), ul);
        }
        if (p.credit) text.append(el('p', 'pz-page-credit', `그림: ${p.credit}`));
        r.append(text);
      }
      const nums = pageNums(at, wideMQ.matches);
      if (nums.length === 2) l.append(el('span', 'pz-pgno', String(nums[0])));
      if (nums.length) r.append(el('span', 'pz-pgno', String(nums[nums.length - 1])));
      spread.append(l, r);
      return { spread, l, r };
    }
    function update() {
      num.textContent = v === 0 ? '표지' : `${v} / ${n}`;
      prev.disabled = v === 0;
      next.disabled = v === n;
      again.hidden = v === 0;
      if (pages[v]) new Image().src = pages[v].src; // 다음 그림 미리 받기
    }
    const face = (node, back = false) => { const f = el('div', back ? 'pz-face back' : 'pz-face'); f.append(node); return f; };

    let cur = build(v);
    sheet.append(cur.spread);
    update();
    let flip = null; // 넘어가는 중: { anim, end }
    function settle() { if (!flip) return; const f = flip; flip = null; f.anim.cancel(); f.end(); }
    function turn(d) {
      settle();
      const to = stepView(v, d, n);
      if (to == null) return;
      const old = cur;
      v = to;
      const nu = build(v);
      cur = nu;
      update();
      const leaf = el('div', 'pz-leaf');
      leaf.setAttribute('aria-hidden', 'true');
      let kf;
      if (reduce()) {
        sheet.replaceChildren(nu.spread);
        leaf.classList.add('whole');
        leaf.append(face(old.spread));
        kf = [{ opacity: 1 }, { opacity: 0 }];
      } else if (wideMQ.matches) {
        // 앞으로: 오른쪽 쪽이 왼쪽으로 넘어가고, 뒷면에 새 왼쪽 쪽. 뒤로는 거꾸로
        const under = el('div', 'pz-spread');
        if (d > 0) { under.append(old.l, nu.r); leaf.classList.add('r'); leaf.append(face(old.r), face(nu.l, true)); }
        else { under.append(nu.l, old.r); leaf.classList.add('l'); leaf.append(face(old.l), face(nu.r, true)); }
        sheet.replaceChildren(under);
        kf = [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${d > 0 ? -180 : 180}deg)` }];
      } else {
        // 한 쪽: 앞으로는 지금 쪽이 왼쪽 끝을 축으로 들려 넘어가고, 뒤로는 앞 쪽이 덮으며 돌아온다
        leaf.classList.add('whole');
        const gone = [{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: 'rotateY(-100deg)', opacity: 0.2 }];
        if (d > 0) { sheet.replaceChildren(nu.spread); leaf.append(face(old.spread)); kf = gone; }
        else { sheet.replaceChildren(old.spread); leaf.append(face(nu.spread)); kf = gone.reverse(); }
      }
      sheet.append(leaf);
      const end = () => { nu.spread.replaceChildren(nu.l, nu.r); sheet.replaceChildren(nu.spread); };
      const anim = leaf.animate(kf, { duration: reduce() ? 220 : 450, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)' });
      flip = { anim, end };
      anim.onfinish = () => { if (flip && flip.anim === anim) { flip = null; end(); } };
    }
    // 쪽 수·배치가 바뀌면(돌리기) 움직임 없이 다시 그린다
    const onMQ = () => { settle(); cur = build(v); sheet.replaceChildren(cur.spread); };
    wideMQ.addEventListener('change', onMQ);
    cleanup = () => { wideMQ.removeEventListener('change', onMQ); settle(); };

    let start = null;
    sheet.addEventListener('pointerdown', (e) => { start = e.target.closest('button') ? null : { x: e.clientX, y: e.clientY }; });
    sheet.addEventListener('pointerup', (e) => {
      if (!start) return;
      const d = swipeDir(e.clientX - start.x, e.clientY - start.y);
      start = null;
      if (d) turn(d);
    });
    sheet.addEventListener('pointercancel', () => { start = null; });
    onKey = (e) => { if (e.key === 'ArrowLeft') turn(-1); else if (e.key === 'ArrowRight') turn(1); };
  }

  refresh();
  return { open, load, summary, refresh, get isOpen() { return !layer.hidden; } };
}

const small = () => !!(window.matchMedia && window.matchMedia('(max-width: 600px)').matches);
