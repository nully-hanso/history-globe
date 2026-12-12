// 카드 모아보기(cards.html): 지구본·연표가 '연결'을 따라가는 화면이라면, 여기는 그림을 크게 한 장씩 오래 보는 화면.
// - 두 묶음: 인물·사건 / 장소·나라. 아래 카드 줄에서 고르고, 큰 그림 옆에 이야기(가린 말은 눌러서 열기).
// - 그림은 아직 색을 찾지 않았으면 흑백. 그림을 누르면 큰 카드(card.js)가 열려 긁어서 컬러로 만든다.
// - 그림이 없는 사건·나라는 이어진 카드의 그림(인물 얼굴·장소)을 빌려 와 보여 준다. 나라는 국기도.
// - 3D 모형이 있는 장소는 '3D로 돌려 보기'(옛 랜드마크 화면 방식, model3d.js).
// - 글은 모두 textContent로만 넣는다.

import { DEV, versioned } from './config.js';
import { checkVersion, preventPageGestures, showFatal, enableDragScroll } from './shell.js';
import { hideChips, metaLine, coloredIds, loadCardState, spoilsAnswer, RELS } from './card.js';
import { createCardBox } from './cardbox.js';
import { checkChip, checkButton } from './checkui.js';
import { makeLinker } from './cardlinks.js';
import { createModelViewer, hasModel } from './model3d.js';
import { silhouetteSvg } from './nopic.js';
import { loadNationMaps, nationMapOf, nationMapEl } from './nationmap.js';
import { createCardSearch } from './cardsearch.js';
import { TABS, FILTERS, OLD_TABS, tabOf, buildList, countOf, mainImage, borrowedImages, groupOf } from './cardbooklist.js';

const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소' };
const PREF = 'hg.cardbook.v1';
const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * 커지며 나타나기: target을 from(작은 그림 자리)에서 제자리까지 키운다(FLIP).
 * 비율은 한 가지로(그림이 찌그러지지 않게), 가운데를 맞춰 옮긴다.
 */
function zoomFrom(from, target, ms = 420) {
  if (reduceMotion || !from || !target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (!a.width || !b.width || !b.height) return;
  const s = Math.max(0.05, Math.min(a.width / b.width, a.height / b.height));
  const dx = a.left + a.width / 2 - (b.left + b.width / 2);
  const dy = a.top + a.height / 2 - (b.top + b.height / 2);
  target.style.transition = 'none';
  target.style.transformOrigin = '50% 50%';
  target.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
  target.style.opacity = '0.6';
  void target.offsetWidth; // 처음 자리를 그리게
  target.style.transition = `transform ${ms}ms cubic-bezier(0.2, 0.85, 0.25, 1), opacity ${Math.round(ms * 0.6)}ms ease-out`;
  target.style.transform = '';
  target.style.opacity = '';
  const done = () => { target.style.transition = ''; target.style.transformOrigin = ''; };
  target.addEventListener('transitionend', done, { once: true });
  setTimeout(done, ms + 100);
}

/**
 * 줄어들며 사라지기: target을 제자리에서 to(그림 자리)까지 줄인다. 끝나면 풀리는 Promise.
 */
function zoomTo(target, to, ms = 360) {
  if (reduceMotion || !target || !to) return Promise.resolve();
  const a = target.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (!a.width || !b.width || !a.height) return Promise.resolve();
  const s = Math.max(0.05, Math.min(b.width / a.width, b.height / a.height));
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  return new Promise((resolve) => {
    target.style.transformOrigin = '50% 50%';
    target.style.transition = `transform ${ms}ms cubic-bezier(0.5, 0, 0.75, 0.2), opacity ${ms}ms ease-in`;
    void target.offsetWidth;
    target.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
    target.style.opacity = '0.2';
    target.addEventListener('transitionend', () => resolve(), { once: true });
    setTimeout(resolve, ms + 80);
  });
}

/** 지금 무대의 그림 자리(큰 카드가 돌아갈 곳) */
function stagePicEl() {
  return $('cbpic').querySelector('.cbpic-main img, .cbpic-lent, .cbpic-ph');
}

/** 큰 카드를 from 자리에서 커지며 연다 */
function openBig(c, from) {
  cardBox.open(c);
  const card = $('cardBox').querySelector('.hcard');
  zoomFrom(from, card, 460);
}

let byId = new Map();
let rels = RELS;
let tags = {};
let state = { tab: 'person', filter: 'all', id: null };
let list = [];
let colored = new Set();
let cardBox = null;
let cardSearch = null;
let modelViewer = null;
let inlineModel = null; // 그림 칸 안 3D
let modelFor = null;    // 지금 칸 안에 올린 카드 id
let picMode = false;    // 사용자가 '그림으로'를 골랐으면 3D를 띄우지 않는다(묶음 안에서 유지)

const visible = (c) => c.reviewed === true || DEV;
let linksOf = () => [];
const lookup = (id) => {
  const c = byId.get(id);
  return c && visible(c) ? c : null;
};

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF)) || {};
    if (TABS[p.tab]) state.tab = p.tab;
    if (p.ids && typeof p.ids === 'object') state.ids = p.ids;
  } catch { /* 처음 */ }
  if (!state.ids) state.ids = {};
}
function savePrefs() {
  try { localStorage.setItem(PREF, JSON.stringify({ tab: state.tab, ids: state.ids })); } catch { /* 괜찮다 */ }
}

// ---------- 위 막대: 묶음 탭 + 모은 수 ----------
function renderTabs() {
  const nav = $('cbtabs');
  nav.replaceChildren();
  for (const [k, t] of Object.entries(TABS)) {
    const b = el('button', 'cbtab', t.label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(k === state.tab));
    b.addEventListener('click', () => { if (k !== state.tab) setTab(k); });
    nav.append(b);
  }
}
function renderCount() {
  const { got, total } = countOf(byId.values(), { tab: state.tab, colored, visible, tags });
  $('cbcount').textContent = `모은 카드 ${got} / ${total}`;
}

// ---------- 거르개 ----------
function renderFilters() {
  const box = $('cbfilters');
  box.replaceChildren();
  for (const f of FILTERS[state.tab]) {
    const b = el('button', 'cbfilter', f.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(f.id === state.filter));
    b.addEventListener('click', () => { state.filter = f.id; refreshList(); });
    box.append(b);
  }
}

// ---------- 카드 줄 ----------
function thumbFor(c) {
  const im = mainImage(c);
  if (im) {
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.loading = 'lazy';
    img.src = im.src;
    img.className = c.type === 'place' ? 'fit-contain' : 'fit-cover';
    return img;
  }
  // 나라: 그 시대 지도 조각(사용자 결정: 나라 카드는 지도 + 국기)
  if (c.type === 'nation' && nationMapOf(c.id)) return nationMapEl(c.id, { pad: 1.5 });
  if (c.type === 'nation' && c.iso) return flagImg(c, 'cbthumb-flag');
  const lent = c.type === 'nation' ? null : borrowedImages(c, lookup, 1)[0];
  if (lent) {
    const w = el('span', 'cbthumb-lent');
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.loading = 'lazy';
    img.src = lent.image.src;
    w.append(img);
    return w;
  }
  if (c.type === 'person') return silhouetteSvg();
  return el('span', 'cbthumb-ph', TYPE_KO[c.type] || '');
}

function renderShelf() {
  const nav = $('cbshelf');
  nav.replaceChildren();
  const jump = $('cbjump');
  jump.replaceChildren();
  jumpPinned = -1;
  const go = { tab: state.tab, filter: state.filter, tags };
  let lastGroup = null;
  for (const c of list) {
    // 묶음(시대·대륙)이 바뀌는 곳에 이름표, 위 줄에는 그 묶음으로 건너가는 단추
    const g = groupOf(c, go);
    if (g !== lastGroup) {
      lastGroup = g;
      const sep = el('span', 'cbshelf-sep', g);
      nav.append(sep);
      const j = el('button', 'cbjump-b', g);
      const ji = jump.children.length;
      j.type = 'button';
      // 바로 건너뛴다(수천 px를 부드럽게 미끄러지면 오래 걸린다)
      j.addEventListener('click', () => { jumpPinned = ji; nav.scrollLeft = sep.offsetLeft - nav.offsetLeft - 4; markJump(); });
      jump.append(j);
    }
    const b = el('button', `cbthumb t-${c.type}`);
    b.type = 'button';
    b.dataset.id = c.id;
    if (colored.has(c.id)) b.classList.add('colored');
    const pic = el('span', 'cbthumb-pic');
    pic.append(thumbFor(c));
    b.append(pic, el('span', 'cbthumb-name', c.name_ko));
    const y = c.when && c.when.text;
    if (y) b.append(el('span', 'cbthumb-year', String(y).split('~')[0].trim()));
    b.addEventListener('click', () => select(c.id, { from: pic }));
    nav.append(b);
  }
  if (!list.length) nav.append(el('p', 'cbempty', state.filter === 'mine'
    ? '아직 모은 카드가 없어요. 그림을 눌러 카드를 열고, 숨은 말을 찾아 색을 찾아 보세요.'
    : '보여 줄 카드가 없어요.'));
  $('cbjump').hidden = jump.children.length < 2;
  markShelf();
  markJump();
}

/** 줄을 밀면 지금 보이는 묶음 단추에 불을 켠다. 단추로 건너가면 그 단추(줄 끝이라 끝까지 못 밀려도) */
let jumpPinned = -1;
function markJump() {
  const nav = $('cbshelf');
  if (jumpPinned >= 0) { [...$('cbjump').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === jumpPinned))); return; }
  const at = nav.scrollLeft + nav.offsetLeft + 8;
  const seps = [...nav.querySelectorAll('.cbshelf-sep')];
  let k = 0;
  seps.forEach((s, i) => { if (s.offsetLeft <= at) k = i; });
  [...$('cbjump').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
}

function markShelf(scroll = false) {
  if (scroll) jumpPinned = -1; // 다른 카드로 옮겨 가면 보이는 묶음을 다시 따른다
  for (const b of $('cbshelf').querySelectorAll('.cbthumb')) {
    const on = b.dataset.id === state.id;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'true' : 'false');
    if (on && scroll) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }
}

// ---------- 큰 그림 ----------
function flagImg(c, cls) {
  const f = new Image();
  f.className = cls;
  f.alt = '';
  f.src = `app/flags/${String(c.iso).toLowerCase()}.svg`;
  f.onerror = () => f.remove();
  return f;
}

function renderPic(c) {
  const box = $('cbpic');
  box.replaceChildren();
  box.className = `cbpic t-${c.type}`;
  const im = mainImage(c);
  const isColored = colored.has(c.id); // 모은 카드: 저장된 색만(no_alter도 숨은 말을 다 찾아야)
  const noAlter = !!(im && im.no_alter);
  box.classList.toggle('colored', isColored || noAlter); // no_alter 그림은 늘 원본 그대로

  if (im) {
    const open = el('button', 'cbpic-main');
    open.type = 'button';
    open.setAttribute('aria-label', `${c.name_ko} 큰 카드 열기`);
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.src = im.src;
    img.className = c.type === 'place' ? 'fit-contain' : 'fit-cover';
    open.append(img);
    open.addEventListener('click', () => openBig(c, img));
    box.append(open);
    if (im.after) box.append(el('span', 'cbpic-after', '나중에 그린 그림'));
  } else if (c.type === 'nation' && nationMapOf(c.id)) {
    // 나라: 그 시대 지도 조각을 큰 그림으로, 국기가 있으면 왼쪽 위에
    const open = el('button', 'cbpic-main cbpic-map');
    open.type = 'button';
    open.setAttribute('aria-label', `${c.name_ko} 큰 카드 열기`);
    const map = nationMapEl(c.id, { caption: true });
    open.append(map);
    open.addEventListener('click', () => openBig(c, map));
    box.append(open);
    if (c.iso) box.append(flagImg(c, 'cbpic-flag-corner'));
  } else {
    // 그림이 없는 카드: 국기 + 이어진 카드의 그림을 빌려 온다(나라는 빌리지 않는다)
    const lent = c.type === 'nation' ? [] : borrowedImages(c, lookup, 3);
    const wrap = el('div', 'cbpic-lent');
    if (c.type === 'nation' && c.iso) wrap.append(flagImg(c, 'cbpic-flag'));
    if (lent.length) {
      wrap.append(el('p', 'cbpic-lent-cap', ({ event: '이 일에 나오는 카드', person: '이 사람과 이어진 카드', place: '이 곳과 이어진 카드' })[c.type] || '이 나라와 이어진 카드'));
      const row = el('div', 'cbpic-lent-row');
      for (const l of lent) {
        const b = el('button', `cbpic-face t-${l.card.type}`);
        b.type = 'button';
        if (colored.has(l.card.id)) b.classList.add('colored');
        const img = new Image();
        img.alt = '';
        img.decoding = 'async';
        img.src = l.image.src;
        img.className = l.card.type === 'place' ? 'fit-contain' : 'fit-cover';
        b.append(img, el('span', 'cbpic-face-name', l.card.name_ko));
        b.addEventListener('click', () => select(l.card.id, { from: img, via: true }));
        row.append(b);
      }
      wrap.append(row);
    } else if (!(c.type === 'nation' && c.iso)) {
      const ph = el('button', 'cbpic-ph');
      ph.type = 'button';
      ph.append(c.type === 'person' ? silhouetteSvg({ label: c.name_ko }) : el('span', 'cbpic-ph-word', TYPE_KO[c.type] || ''));
      ph.addEventListener('click', () => openBig(c, ph));
      wrap.append(ph);
    }
    box.append(wrap);
    if (c.type !== 'nation') box.append(el('span', 'cbpic-after', '아직 이 카드의 그림이 없어요'));
  }

  const hint = el('span', 'cbpic-hint');
  const st = loadCardState(c.id);
  const left = (c.hidden || []).filter((_, i) => !st.opened.has(i)).length;
  if (isColored) hint.textContent = '★ 모은 카드';
  else if (left > 0) hint.textContent = `숨은 말 ${left}개를 찾아요`;
  else { hint.textContent = noAlter ? '그림을 눌러 별 받기' : '그림을 눌러 색 찾기'; hint.classList.add('ready'); }
  box.append(hint);

  // 3D 모형: 그림 칸 안에서 바로 돌린다. '그림으로'·'크게' 단추
  if (hasModel(c)) {
    const bar = el('div', 'cbpic-3dbar');
    const toggle = el('button', 'cbpic-3d', picMode ? '3D로 돌려 보기' : '그림으로');
    toggle.type = 'button';
    toggle.addEventListener('click', () => { picMode = !picMode; modelFor = null; renderPic(c); });
    bar.append(toggle);
    if (!picMode) {
      const big = el('button', 'cbpic-3d', '⤢ 크게');
      big.type = 'button';
      big.setAttribute('aria-label', '3D 모형 크게 보기');
      big.addEventListener('click', () => modelViewer.open(c));
      bar.append(big);
    }
    box.append(bar);
  }
  show3d(hasModel(c) && !picMode ? c : null, isColored || noAlter);
}

/** 그림 칸 안 3D 켜고 끄기. 같은 카드면 다시 읽지 않는다 */
function show3d(c, isColored) {
  const host = $('cbmodel');
  host.classList.toggle('colored', !!isColored);
  if (!c) {
    if (modelFor) { inlineModel.close(); modelFor = null; }
    host.hidden = true;
    $('cbpic').classList.remove('has3d');
    return;
  }
  if (modelFor === c.id) {
    if (!host.hidden && host.dataset.ready === c.id) {
      $('cbpic').classList.add('has3d');
      setBadge3d();
    }
    return;
  }
  modelFor = c.id;
  host.dataset.ready = '';
  inlineModel.open(c);
}
function setBadge3d() {
  const b = $('cbpic').querySelector('.cbpic-after');
  if (b) b.textContent = '3D · 손가락으로 돌려 보기';
}

// ---------- 이야기 ----------
function renderInfo(c) {
  const box = $('cbinfo');
  box.replaceChildren();
  box.className = `cbinfo scroll peek t-${c.type}`;
  const head = el('div', 'cbinfo-head');
  // 링크로 건너왔으면 앞 카드로 돌아가는 단추(큰 카드의 '◀ 이름'과 같은 말)
  const prev = trail.length ? lookup(trail[trail.length - 1]) : null;
  if (prev) {
    const back = el('button', 'cbinfo-back', `◀ ${prev.name_ko}`);
    back.type = 'button';
    back.setAttribute('aria-label', `${prev.name_ko} 카드로 돌아가기`);
    back.addEventListener('click', () => select(trail.pop(), { back: true }));
    head.append(back);
  }
  head.append(el('span', 'cbinfo-type', TYPE_KO[c.type] || ''));
  if (c.type === 'nation' && c.iso) head.append(flagImg(c, 'cbinfo-flag'));
  head.append(checkChip(c.id)); // 확인 상태(2026-12-12): '미확인' / '확인함'
  box.append(head, el('h2', 'cbinfo-name', c.name_ko));
  box.append(checkButton(c.id, 'cbinfo-check')); // 관리자만 보임
  const meta = metaLine(c);
  if (meta) box.append(el('p', 'cbinfo-meta', meta));
  // 2026-12-12 사용자: '카드 열기'가 글 아래에 있어 내려야 보여 불편 → 이름·때 바로 아래, 글 위로.
  // 나머지 단추(지구본·연표에서 보기, 퀴즈)는 그대로 글 아래
  const openBtn = el('button', 'cardbox-btn primary cbopen', '카드 열기');
  openBtn.type = 'button';
  openBtn.addEventListener('click', () => openBig(c, stagePicEl() || openBtn));
  box.append(openBtn);

  // 가린 말: 작은 카드(cardpeek)와 같은 방식·같은 기록
  const hidden = Array.isArray(c.hidden) ? c.hidden : [];
  const st = loadCardState(c.id);
  const text = el('p', 'cbinfo-text peek-text');
  const shownWords = hideChips(text, c, st, 'peek-hide', {
    onOpen() { refreshColored(); renderPic(c); renderRels(); }, // 모은 수(no_alter는 다 찾으면 모음), 남은 말 수, 답이 되는 이어진 카드
    onDoor: (id) => { if (lookup(id)) select(id, { via: true }); },
  });
  box.append(text);

  // 이어진 카드: 누르면 그 카드로(묶음이 다르면 묶음도 바뀐다)
  // 저장된 관계 + 때·곳으로 계산한 연결(app/cardlinks.js). 가린 말의 답이 되는 카드는 그 말을 열 때까지 숨긴다
  const relRow = el('div', 'cbrels');
  function renderRels() {
    const rel = linksOf(c).flatMap((g) => g.items).filter((r) => lookup(r.id) && !spoilsAnswer(hidden, shownWords, lookup(r.id).name_ko, r.id));
    relRow.replaceChildren();
    relRow.hidden = !rel.length;
    for (const r of rel) {
      const o = lookup(r.id);
      const b = el('button', `cbrel t-${o.type}`);
      b.type = 'button';
      // 2026-12-10 사용자: 왜 이어졌는지 보이게(큰 카드와 같이). 이름 아래 관계 말을 작게
      b.append(el('span', 'cbrel-n', o.name_ko));
      if (r.word) {
        b.append(el('span', 'cbrel-w', r.word));
        b.setAttribute('aria-label', `${o.name_ko} ${r.word}`);
      }
      b.addEventListener('click', () => select(o.id, { via: true }));
      relRow.append(b);
    }
  }
  renderRels();
  box.append(relRow);

  const acts = el('div', 'cbacts');
  const w = c.where;
  if (w && Number.isFinite(w.lat) && Number.isFinite(w.lng)) {
    acts.append(linkBtn('지구본에서 보기', `index.html?view=globe&card=${encodeURIComponent(c.id)}`));
  }
  acts.append(linkBtn('연표에서 보기', `index.html?view=list&card=${encodeURIComponent(c.id)}`));
  // 퀴즈로 모으는 카드(퀴즈 안 '카드 모음'을 여기로 합침): 모았으면 표시, 아직이면 그 퀴즈로 가는 단추
  const q = quizInfo(c);
  if (q && q.got) box.append(el('p', 'cbquiz-got', '🎯 퀴즈로 모은 카드예요'));
  else if (q) acts.append(linkBtn(`🎯 ${QUIZ_KO[q.mode]} 퀴즈로 모으기`, `quiz.html?play=${q.mode}`));
  box.append(acts);
}

// ---------- 퀴즈로 모으는 카드(quiz.js가 hg-quiz-cards에 적는다) ----------
const QUIZ_KO = { flag: '국기', landmark: '랜드마크', person: '인물' };
function quizInfo(c) {
  let rec = null;
  try { rec = JSON.parse(localStorage.getItem('hg-quiz-cards')); } catch { rec = null; }
  let mode = rec && rec.pool && typeof rec.pool[c.id] === 'string' ? rec.pool[c.id] : null;
  // 퀴즈를 한 번도 안 열었으면 기록이 없다: 국기가 있는 나라 카드만 국기 퀴즈로 안내
  if (!rec && c.type === 'nation' && c.iso) mode = 'flag';
  if (!mode || !QUIZ_KO[mode]) return null;
  return { mode, got: !!(rec && Array.isArray(rec.got) && rec.got.includes(c.id)) };
}

function linkBtn(label, href) {
  const a = el('a', 'cardbox-btn', label);
  a.href = href;
  return a;
}

// ---------- 고르기 ----------
// 작은 카드에서 링크(숨은 말·이어진 카드·빌린 그림)로 건너간 길. 아래 줄·화살표·묶음·찾기로 고르면 새로 시작
const trail = [];
function select(id, { scroll = true, from = null, via = false, back = false } = {}) {
  const c = lookup(id);
  if (!c) return;
  if (via) { if (state.id && state.id !== id) trail.push(state.id); } else if (!back) trail.length = 0;
  const t = tabOf(c);
  if (t !== state.tab) {
    state.tab = t;
    state.filter = 'all';
    renderTabs();
    renderFilters();
    list = buildList(byId.values(), { tab: state.tab, filter: state.filter, colored, visible, tags });
    renderShelf();
    renderCount();
  } else if (!list.some((x) => x.id === id)) {
    // 거르개 밖의 카드로 가면 거르개를 푼다
    state.filter = 'all';
    renderFilters();
    list = buildList(byId.values(), { tab: state.tab, filter: state.filter, colored, visible, tags });
    renderShelf();
  }
  state.id = id;
  state.ids[state.tab] = id;
  savePrefs();
  renderPic(c);
  renderInfo(c);
  markShelf(scroll);
  // 아래 줄에서 고르면 그 작은 그림 자리에서 큰 그림으로 커진다
  if (from) zoomFrom(from, $('cbpic').querySelector('.cbpic-main, .cbpic-lent'));
  const u = new URL(location.href);
  u.searchParams.set('card', id);
  u.searchParams.delete('tab');
  history.replaceState(null, '', u);
}

function step(d) {
  if (!list.length) return;
  const i = list.findIndex((c) => c.id === state.id);
  const n = list[(i < 0 ? 0 : i + d + list.length) % list.length];
  if (n) select(n.id);
}

function setTab(tab) {
  state.tab = tab;
  state.filter = 'all';
  renderTabs();
  refreshList(state.ids[tab]);
}

function refreshList(wantId) {
  colored = new Set(coloredIds());
  list = buildList(byId.values(), { tab: state.tab, filter: state.filter, colored, visible, tags });
  renderFilters();
  renderShelf();
  renderCount();
  const keep = wantId || state.id;
  // 처음 열 때는 그림이 있는 카드부터(그림을 크게 보는 화면이므로)
  const first = (keep && list.find((c) => c.id === keep)) || list.find((c) => mainImage(c) || borrowedImages(c, lookup, 1).length || (c.type === 'nation' && nationMapOf(c.id))) || list[0];
  if (first) select(first.id);
  else { $('cbpic').replaceChildren(); $('cbinfo').replaceChildren(); }
}

function refreshColored() {
  colored = new Set(coloredIds());
  renderCount();
  for (const b of $('cbshelf').querySelectorAll('.cbthumb')) b.classList.toggle('colored', colored.has(b.dataset.id));
}
/** 큰 카드를 닫은 뒤: 긁어서 컬러가 된 카드를 다시 그린다 */
function afterCardBox() {
  refreshColored();
  const c = lookup(state.id);
  if (c) { renderPic(c); renderInfo(c); }
}

// 큰 그림을 옆으로 밀면 앞·다음 카드
function setupSwipe() {
  const stage = $('cbstage');
  let start = null;
  stage.addEventListener('pointerdown', (e) => {
    // 3D 모형을 돌리는 손가락은 카드 넘기기가 아니다
    start = e.target.closest('.model3d') ? null : { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  stage.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const quick = performance.now() - start.t < 600;
    start = null;
    if (quick && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  stage.addEventListener('pointercancel', () => { start = null; });
}

async function main() {
  preventPageGestures();
  checkVersion();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
  loadPrefs();

  let raw;
  try {
    const r = await fetch(versioned('data/cards.json'));
    if (!r.ok) throw new Error(String(r.status));
    raw = await r.json();
  } catch (e) {
    showFatal('카드를 읽지 못했어요. 잠시 뒤 다시 열어 주세요.');
    return;
  }
  for (const c of raw.cards || []) if (c && typeof c.id === 'string' && !byId.has(c.id)) byId.set(c.id, c);
  if (raw.rels && typeof raw.rels === 'object') rels = { ...RELS, ...raw.rels };
  if (raw.tags && typeof raw.tags === 'object') tags = raw.tags;
  linksOf = makeLinker(() => byId.values(), { rels, visible });
  const alias = raw.alias || {};

  // 나라 지도 조각: 다 읽으면 카드 줄과 지금 카드를 다시 그린다(먼저 다른 카드부터 보이게 기다리지 않음)
  loadNationMaps(versioned).then((ok) => {
    if (!ok) return;
    renderShelf();
    const cur = lookup(state.id);
    if (cur && cur.type === 'nation') renderPic(cur);
  });
  modelViewer = createModelViewer($('modelBox'), { versioned });
  inlineModel = createModelViewer($('cbmodel'), {
    versioned,
    inline: true,
    zoom: 1.18, // 칸이 낮아 꼭대기가 잘리지 않게 조금 물러서서
    onReady: (c) => {
      if (c.id !== modelFor) return;
      $('cbmodel').dataset.ready = c.id;
      $('cbpic').classList.add('has3d');
      setBadge3d();
    },
    onFail: (c) => {
      if (c.id !== modelFor) return;
      inlineModel.close();
      $('cbmodel').hidden = true;
      $('cbpic').classList.remove('has3d');
    },
  });
  cardBox = createCardBox($('cardBox'), {
    lookup,
    rels: () => rels,
    linksOf: (c) => linksOf(c),
    hasModel,
    onModel: (c) => modelViewer.open(c),
    onGlobe: (c) => { location.href = `index.html?view=globe&card=${encodeURIComponent(c.id)}`; },
    onTimeline: (c) => { location.href = `index.html?view=list&card=${encodeURIComponent(c.id)}`; },
    onShow: () => {},
    // 큰 카드의 빈 자리 그림: 나라는 지도 조각(긁으면 색이 돌아온다)
    placeholder: (c) => (c.type === 'person' ? silhouetteSvg() : c.type === 'nation' && nationMapOf(c.id) ? nationMapEl(c.id, { caption: true }) : null),
    // 닫을 때: 큰 카드 안에서 다른 카드로 건너갔으면 그 카드를 무대에 놓고, 무대 그림 자리로 줄어든다
    beforeClose: (cardEl, id) => {
      if (id && id !== state.id && lookup(id)) select(id);
      return zoomTo(cardEl.querySelector('.hcard') || cardEl, stagePicEl());
    },
  });
  // 큰 카드가 닫히면(hidden) 모음 상태를 다시 읽는다
  new MutationObserver(() => { if ($('cardBox').hidden) afterCardBox(); })
    .observe($('cardBox'), { attributes: true, attributeFilter: ['hidden'] });

  $('cbprev').addEventListener('click', () => step(-1));
  $('cbnext').addEventListener('click', () => step(1));
  document.addEventListener('keydown', (e) => {
    if (cardBox.isOpen || !$('modelBox').hidden || (cardSearch && cardSearch.isOpen)) return;
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  });
  // 찾기: 보이는 카드 이름(나라는 지구본 찾기 목록의 다른 이름도). 고르면 그 카드의 묶음으로 가서 보여 준다
  cardSearch = createCardSearch({
    button: $('searchBtn'), backdrop: $('search'), input: $('searchInput'),
    list: $('searchList'), msg: $('searchMsg'), close: $('searchClose'),
  }, {
    cards: () => [...byId.values()].filter(visible),
    onPick: (id) => select(id),
  });
  setupSwipe();
  enableDragScroll($('cbshelf'));
  let jumpRaf = 0;
  $('cbshelf').addEventListener('pointerdown', () => { jumpPinned = -1; });
  $('cbshelf').addEventListener('wheel', () => { jumpPinned = -1; }, { passive: true });
  $('cbshelf').addEventListener('scroll', () => { if (!jumpRaf) jumpRaf = requestAnimationFrame(() => { jumpRaf = 0; markJump(); }); }, { passive: true });
  enableDragScroll($('cbfilters'));

  const p = new URLSearchParams(location.search);
  let want = p.get('card');
  if (want && alias[want]) want = alias[want];
  const wantCard = want && lookup(want);
  if (wantCard) state.tab = tabOf(wantCard);
  else if (TABS[p.get('tab')] || OLD_TABS[p.get('tab')]) state.tab = TABS[p.get('tab')] ? p.get('tab') : OLD_TABS[p.get('tab')];
  renderTabs();
  refreshList(wantCard ? wantCard.id : state.ids[state.tab]);
}

main();
