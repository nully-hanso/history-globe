// 카드 모아보기(cards.html): 지구본·연표가 '연결'을 따라가는 화면이라면, 여기는 그림을 크게 한 장씩 오래 보는 화면.
// - 두 묶음: 인물·사건 / 장소·나라. 아래 카드 줄에서 고르고, 큰 그림 옆에 이야기(가린 말은 눌러서 열기).
// - 그림은 아직 색을 찾지 않았으면 흑백. 이야기의 숨은 말을 다 찾으면 무대 그림 위에서 바로 동전으로 긁어 컬러로(app/scratch.js).
//   큰 카드에만 있던 이미지 출처·다른 그림 고르기·'어른과 함께 더 보기'도 무대에 있다.
// - 폰 세로(600px 이하)는 무대 없이 카드 줄만: 카드를 누르면 큰 카드(cardbox)가 열리고, 옆으로 밀면 줄의 앞·다음 카드.
// - 그림이 없는 사건·나라는 이어진 카드의 그림(인물 얼굴·장소)을 빌려 와 보여 준다. 나라는 국기도.
// - 글은 모두 textContent로만 넣는다.

import { DEV, versioned } from './config.js';
import { checkVersion, preventPageGestures, showFatal, enableDragScroll } from './shell.js';
import { hideChips, metaLine, coloredIds, loadCardState, saveCardState, spoilsAnswer, creditOf, fillCredit, makeMore, RELS, whoLine, fitWho, secretWho, showBig, cutOut } from './card.js';
import { createScratch } from './scratch.js';
import { createCardBox } from './cardbox.js';
import { makeLinker } from './cardlinks.js';
import { silhouetteSvg } from './nopic.js';
import { loadNationMaps, nationMapOf, nationMapEl } from './nationmap.js';
import { createCardSearch } from './cardsearch.js';
import { bundleOf, bundleUrl, startText } from './bundledata.js';
import { TABS, FILTERS, OLD_TABS, tabOf, buildList, countOf, mainImage, borrowedImages, groupOf } from './cardbooklist.js';

const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소', relic: '유물' };
const PREF = 'hg.cardbook.v1';
const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// 폰 세로: 무대를 숨기고 카드를 누르면 큰 카드(style.css 아래 탭 막대와 같은 조건)
const phoneMq = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
const phone = () => phoneMq.matches;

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

/** 큰 카드가 닫히며 돌아갈 곳: 폰은 카드 줄의 고른 카드, 아니면 무대 그림 */
function backTarget() {
  return phone() ? $('cbshelf').querySelector('.cbthumb.on .cbthumb-pic') : stagePicEl();
}

/** 큰 카드를 from 자리에서 커지며 연다. nav = 옆으로 밀어 넘길 카드 id 목록 */
function openBig(c, from, nav) {
  cardBox.open(c, nav ? { nav } : {});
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
  $('cbcount').textContent = $('cbpickcount').textContent = `모은 카드 ${got} / ${total}`;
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
    img.className = cutOut(im) ? 'fit-contain' : 'fit-cover';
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

// 나라는 1,500장이 넘어 고른 대륙 하나만 줄에 만든다('내 모음'은 모은 것을 한눈에 보게 모두). 앞·다음 카드는 list 전체를 따라간다
let shelfGroup = null;
const oneGroup = () => state.tab === 'nation' && state.filter !== 'mine';
const groupNow = (c) => groupOf(c, { tab: state.tab, filter: state.filter, tags });

function renderShelf() {
  const nav = $('cbshelf');
  nav.replaceChildren();
  const jump = $('cbjump');
  jump.replaceChildren();
  jumpPinned = -1;
  let lastGroup = null;
  for (const c of list) {
    // 묶음(시대·대륙)이 바뀌는 곳에 이름표, 위 줄에는 그 묶음으로 건너가는 단추
    const g = groupNow(c);
    const shown = !oneGroup() || g === shelfGroup;
    if (g !== lastGroup) {
      lastGroup = g;
      const sep = el('span', 'cbshelf-sep', g);
      if (shown) nav.append(sep);
      const j = el('button', 'cbjump-b', g);
      const ji = jump.children.length;
      j.type = 'button';
      // 바로 건너뛴다(수천 px를 부드럽게 미끄러지면 오래 걸린다)
      j.addEventListener('click', () => {
        const [o, sc] = shelfAxis();
        if (oneGroup()) {
          shelfGroup = g;
          renderShelf();
          nav[sc] = 0;
          jump.children[ji].focus(); // 단추를 새로 만들었으므로
          return;
        }
        jumpPinned = ji;
        nav[sc] = sep[o] - nav[o] - 4;
        markJump();
      });
      jump.append(j);
    }
    if (!shown) continue;
    const b = el('button', `cbthumb t-${c.type}`);
    b.type = 'button';
    b.dataset.id = c.id;
    if (colored.has(c.id)) b.classList.add('colored');
    const pic = el('span', 'cbthumb-pic');
    pic.append(thumbFor(c));
    b.append(pic, el('span', 'cbthumb-name', c.name_ko));
    const y = c.when && c.when.text;
    if (y) b.append(el('span', 'cbthumb-year', startText(y))); // '기원전 9~5세기'가 '기원전 9'로 잘리지 않게
    b.addEventListener('click', () => {
      if (!phone()) { select(c.id, { from: pic }); return; }
      select(c.id, { scroll: false });
      openBig(c, pic, list.map((x) => x.id));
    });
    nav.append(b);
  }
  if (!list.length) nav.append(el('p', 'cbempty', state.filter === 'mine'
    ? '아직 모은 카드가 없어요. 카드의 숨은 말을 다 찾고, 그림을 동전으로 긁어 색을 찾아 보세요.'
    : '보여 줄 카드가 없어요.'));
  $('cbjump').hidden = jump.children.length < 2;
  markShelf();
  markJump();
}

/** 줄을 밀면 지금 보이는 묶음 단추에 불을 켠다. 단추로 건너가면 그 단추(줄 끝이라 끝까지 못 밀려도) */
let jumpPinned = -1;
/** 카드 줄이 미는 쪽: 폰은 위아래(여러 줄), 아니면 옆으로 */
const shelfAxis = () => (phone() ? ['offsetTop', 'scrollTop'] : ['offsetLeft', 'scrollLeft']);
function markJump() {
  litJump();
  // 고르기 단추에는 지금 보이는 묶음 이름. 거르개를 켰으면 그 이름도
  const on = $('cbjump').querySelector('[aria-pressed="true"]');
  const f = state.filter === 'all' ? '' : FILTERS[state.tab].find((x) => x.id === state.filter)?.label;
  $('cbpickname').textContent = [f, on && !$('cbjump').hidden ? on.textContent : ''].filter(Boolean).join(' · ') || FILTERS[state.tab][0].label;
}
function litJump() {
  const nav = $('cbshelf');
  if (oneGroup()) { for (const b of $('cbjump').children) b.setAttribute('aria-pressed', String(b.textContent === shelfGroup)); return; }
  if (jumpPinned >= 0) { [...$('cbjump').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === jumpPinned))); return; }
  const [o, sc] = shelfAxis();
  const at = nav[sc] + nav[o] + 8;
  const seps = [...nav.querySelectorAll('.cbshelf-sep')];
  let k = 0;
  seps.forEach((s, i) => { if (s[o] <= at) k = i; });
  [...$('cbjump').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
}

function markShelf(scroll = false, behavior = 'smooth') {
  if (scroll) jumpPinned = -1; // 다른 카드로 옮겨 가면 보이는 묶음을 다시 따른다
  for (const b of $('cbshelf').querySelectorAll('.cbthumb')) {
    const on = b.dataset.id === state.id;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'true' : 'false');
    if (on && scroll) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior });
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

// 무대 그림: 고른 그림 번호(카드가 바뀌면 대표 그림부터)와 긁기 판
let picShown = { id: null, i: 0 };
let stageScratch = null;

function renderPic(c) {
  if (stageScratch) { stageScratch.destroy(); stageScratch = null; }
  const box = $('cbpic');
  box.replaceChildren();
  box.className = `cbpic t-${c.type}`;
  box.style.removeProperty('--ph-color');
  // 큰 카드(card.js)와 같은 그림 목록·대표 그림
  const images = (c.images || []).filter((im) => im && im.src && (im.main || (im.use || []).includes('gallery')));
  const mainIdx = Math.max(0, images.findIndex((im) => im.main));
  if (picShown.id !== c.id) picShown = { id: c.id, i: mainIdx };
  const idx = images[picShown.i] ? picShown.i : mainIdx;
  const im = images[idx] || null;
  const st = loadCardState(c.id);
  const allFound = (c.hidden || []).every((_, i) => st.opened.has(i));
  const noAlter = !!(images[mainIdx] && images[mainIdx].no_alter);
  // no_alter: 긁기 없이 숨은 말을 다 찾으면 모은 카드(큰 카드와 같이)
  if (noAlter && allFound && !st.colored) { st.colored = true; saveCardState(c.id, st); refreshColored(); }
  const isColored = st.colored; // 모은 카드: 저장된 색만(no_alter도 숨은 말을 다 찾아야)
  box.classList.toggle('colored', isColored || noAlter); // no_alter 그림은 늘 원본 그대로
  const canScratch = !isColored && !noAlter && allFound && idx === mainIdx;
  let doneAt = Infinity; // 이 자리에서 색을 찾은 때
  let scratchArea = null; // [누르는 곳, 덮개가 덮는 곳, 덮을 그림|null]

  if (im) {
    const main = el('div', 'cbpic-main');
    main.setAttribute('role', 'img');
    main.setAttribute('aria-label', c.name_ko);
    if (im.no_alter) main.classList.add('keep'); // no_alter 그림은 바꾸지 않는다. 그 밖의 그림은 모으기 전엔 흑백(큰 카드와 같이)
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.src = im.src;
    img.className = cutOut(im) ? 'fit-contain' : 'fit-cover';
    main.append(img);
    const fig = el('div', 'cbpic-fig');
    fig.append(main);
    box.append(fig);
    // 그림 자리를 그림 비율에 맞춘다(여백 상자 없이). 넓은 그림이면 그림 칸도 넓게(대표 그림 기준: 넘겨도 칸이 안 움직인다)
    const fit = () => {
      if (!img.naturalWidth) return;
      const ar = img.naturalWidth / img.naturalHeight;
      main.style.setProperty('--ar', ar.toFixed(4));
      if (idx !== mainIdx) return;
      $('cbstage').style.setProperty('--ar', ar.toFixed(4)); // 가로: 그림 칸 폭(대표 그림 기준이라 다른 그림을 봐도 칸이 안 움직인다)
      $('cbstage').classList.toggle('wide', ar > 1.05); // 가로: 그림 칸을 넓게
      $('cbstage').classList.toggle('long', ar > 1.6); // 세로: 그림이 한 줄을 다 쓴다
    };
    if (img.complete) fit(); else img.addEventListener('load', fit, { once: true });
    img.addEventListener('error', () => { if (idx === mainIdx) $('cbstage').classList.remove('wide', 'long'); }, { once: true }); // 앞 카드의 칸 폭이 남지 않게
    if (im.who) {
      box.classList.add('has-who');
      const who = whoLine(im, c.id, secretWho(c, st));
      fig.append(who);
      fitWho(who, img, main);
    }
    if (canScratch) scratchArea = [main, main, img];
    main.addEventListener('click', () => (!canScratch || performance.now() - doneAt > 600) && showBig({ // 긁을 때가 아니면 그림을 눌러 크게. 색을 막 찾은 손짓의 끝은 빼고
      items: images.map((g) => ({
        src: g.src, alt: g.caption || c.name_ko, text: creditOf(g), gray: !loadCardState(c.id).colored && !g.no_alter,
        place: { fit: 'contain', ay: 1, pad: cutOut(g) ? 0.06 : 0 }, who: g.who && whoLine(g, c.id, secretWho(c, st)),
      })),
      at: idx, stage: main, onTurn: (i) => { picShown = { id: c.id, i }; renderPic(c); },
    }));
  } else if (c.type === 'nation' && nationMapOf(c.id)) {
    // 나라: 그 시대 지도 조각을 큰 그림으로, 국기가 있으면 왼쪽 위에. 긁으면 지도에 색이 돌아온다(--ph-color)
    const main = el('div', 'cbpic-main cbpic-map');
    main.append(nationMapEl(c.id, { caption: true }));
    const fig = el('div', 'cbpic-fig');
    fig.append(main);
    box.append(fig);
    $('cbstage').classList.add('wide', 'long');
    if (c.iso) fig.append(flagImg(c, 'cbpic-flag-corner'));
    if (canScratch) scratchArea = [main, main, null];
  } else {
    // 그림이 없는 카드: 국기 + 이어진 카드의 그림을 빌려 온다(나라는 빌리지 않는다)
    const lent = c.type === 'nation' ? [] : borrowedImages(c, lookup, 3);
    $('cbstage').classList.add('wide', 'long');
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
        img.className = cutOut(l.image) ? 'fit-contain' : 'fit-cover';
        b.append(img, el('span', 'cbpic-face-name', l.card.name_ko));
        b.addEventListener('click', () => select(l.card.id, { from: img, via: true }));
        row.append(b);
      }
      wrap.append(row);
    } else if (!(c.type === 'nation' && c.iso)) {
      const ph = el('div', 'cbpic-ph');
      ph.append(c.type === 'person' ? silhouetteSvg({ label: c.name_ko }) : el('span', 'cbpic-ph-word', TYPE_KO[c.type] || ''));
      wrap.append(ph);
    }
    box.append(wrap);
    if (c.type !== 'nation') box.append(el('span', 'cbpic-after', '아직 이 카드의 그림이 없어요'));
    // 큰 카드의 빈 자리처럼 그림 칸 전체를 긁는다(긁은 획만 센다)
    if (canScratch) scratchArea = [box, box, null];
  }

  // 그림 아래: 안내 · 다른 그림 고르기 · 이미지 출처
  const foot = el('div', 'cbpic-foot');
  const hint = el('span', 'cbpic-hint');
  const left = (c.hidden || []).filter((_, i) => !st.opened.has(i)).length;
  if (isColored) hint.textContent = '★ 모은 카드';
  else if (left > 0) hint.textContent = `숨은 말 ${left}개를 찾아요`;
  else if (canScratch) { hint.textContent = '동전으로 긁어서 색을 찾아요!'; hint.classList.add('ready'); }
  else hint.hidden = true; // 다른 그림을 보는 중
  foot.append(hint);
  if (images.length > 1) {
    const row = el('div', 'cbpic-thumbs');
    images.forEach((g, i) => {
      const b = el('button', 'cbpic-thumb');
      b.type = 'button';
      b.setAttribute('aria-label', g.caption || `그림 ${i + 1}`);
      b.setAttribute('aria-pressed', String(i === idx));
      if (i === mainIdx) b.classList.add('main');
      if (g.no_alter) b.classList.add('keep');
      const t = new Image();
      t.alt = '';
      t.decoding = 'async';
      t.loading = 'lazy';
      t.src = g.src;
      b.append(t);
      b.addEventListener('click', () => { picShown = { id: c.id, i }; renderPic(c); });
      row.append(b);
    });
    foot.append(row);
  }
  const credit = creditOf(im);
  if (credit) {
    const line = el('span', 'cbpic-credit');
    fillCredit(line, im, lookup, (id) => select(id, { via: true }));
    foot.append(line);
  }
  (box.querySelector('.cbpic-fig') || box).append(foot);

  if (scratchArea) {
    const [area, view, img] = scratchArea;
    box.classList.add('scratch');
    const sc = createScratch(area, view, {
      can: () => performance.now() - doneAt < 600, // 색을 찾은 뒤에는 밀기·크게 보기에 길을 내준다. 막 찾은 뒤 잠깐은 아직 긁는 손짓으로(다음 카드로 넘어가지 않게)
      place: cutOut(im) ? { fit: 'contain', pad: 0.06 } : { fit: 'contain', ay: 1 }, // cardbook.css .cbpic-main img와 같은 자리
      onProgress: (t) => box.style.setProperty('--ph-color', t.toFixed(2)),
      onDone() {
        const s2 = loadCardState(c.id);
        if (s2.colored) return;
        doneAt = performance.now();
        s2.colored = true;
        saveCardState(c.id, s2);
        sc.clear();
        box.style.setProperty('--ph-color', '1');
        box.classList.add('colored');
        hint.textContent = '★ 모은 카드';
        hint.classList.remove('ready');
        refreshColored();
      },
    });
    sc.cover(img);
    // 긁을 수 있다는 표시: 글 대신 그림 귀퉁이에서 기다리는 동전. 만지면 손가락 아래 동전으로 바뀐다
    const wait = el('span', 'cbpic-coin');
    wait.setAttribute('aria-hidden', 'true');
    view.append(wait);
    area.addEventListener('pointerdown', () => wait.remove(), { once: true });
    stageScratch = sc;
  }
}


// ---------- 이야기 ----------
function renderInfo(c) {
  const box = $('cbinfo');
  box.replaceChildren();
  box.className = `cbinfo scroll peek t-${c.type}`;
  const body = el('div', 'cbinfo-body');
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
  box.append(body);
  body.append(head, el('h2', 'cbinfo-name', c.name_ko));
  const meta = metaLine(c);
  if (meta) body.append(el('p', 'cbinfo-meta', meta));
  // 2026-12-15 사용자: '카드 열기'(큰 카드)는 뺐다. 숨은 말을 다 찾으면 무대 그림을 바로 긁는다

  // 가린 말: 작은 카드(cardpeek)와 같은 방식·같은 기록
  const hidden = Array.isArray(c.hidden) ? c.hidden : [];
  const st = loadCardState(c.id);
  const text = el('p', 'cbinfo-text peek-text');
  const shownWords = hideChips(text, c, st, 'peek-hide', {
    onOpen() { refreshColored(); renderPic(c); renderRels(); }, // 모은 수(no_alter는 다 찾으면 모음), 남은 말 수, 답이 되는 이어진 카드
    onDoor: (id) => { if (lookup(id)) select(id, { via: true }); },
  });
  body.append(text);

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
    acts.append(linkBtn('지구본에서 보기', `index.html?view=globe&card=${encodeURIComponent(c.id)}`, 'index'));
  }
  const bundle = bundleOf(c.id);
  if (bundle) acts.append(linkBtn('모음집에서 보기', bundleUrl(bundle, c.id), 'bundles'));
  // 퀴즈로 모으는 카드(퀴즈 안 '카드 모음'을 여기로 합침): 모았으면 표시, 아직이면 그 퀴즈로 가는 단추
  const q = quizInfo(c);
  if (q && q.got) body.append(el('p', 'cbquiz-got', '퀴즈로 모은 카드예요'));
  else if (q) acts.append(linkBtn(`${QUIZ_KO[q.mode]} 퀴즈로 모으기`, `quiz.html?play=${q.mode}`, 'quiz'));
  // 어른과 함께 더 보기(큰 카드 뒷면과 같은 길게 누르기)
  const more = makeMore(c);
  if (more) acts.append(more.hold);
  box.append(acts);
  if (more) box.append(more.sheet);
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

/** icon = 위 막대에서 같은 화면으로 가는 단추의 그림을 그대로 쓴다 */
function linkBtn(label, href, icon) {
  const a = el('a', 'cardbox-btn', label);
  const ico = document.querySelector(`.snav a[href^="${icon}"] svg`);
  if (ico) a.prepend(ico.cloneNode(true)); // 폰에서는 CSS가 숨긴다(폰 화면은 그대로)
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
  let redraw = false;
  if (t !== state.tab) {
    state.tab = t;
    state.filter = 'all';
    renderTabs();
    renderFilters();
    list = buildList(byId.values(), { tab: state.tab, filter: state.filter, colored, visible, tags });
    redraw = true;
    renderCount();
  } else if (!list.some((x) => x.id === id)) {
    // 거르개 밖의 카드로 가면 거르개를 푼다
    state.filter = 'all';
    renderFilters();
    list = buildList(byId.values(), { tab: state.tab, filter: state.filter, colored, visible, tags });
    redraw = true;
  }
  const g = groupNow(c);
  if (redraw || (oneGroup() && g !== shelfGroup)) { shelfGroup = g; renderShelf(); }
  state.id = id;
  state.ids[state.tab] = id;
  savePrefs();
  markShelf(scroll);
  if (phone()) return; // 폰: 무대가 없다(큰 카드는 부르는 쪽이 연다)
  renderPic(c);
  renderInfo(c);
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
  renderCount();
  const keep = wantId || state.id;
  // 처음 열 때는 그림이 있는 카드부터(그림을 크게 보는 화면이므로)
  const first = (keep && list.find((c) => c.id === keep)) || list.find((c) => mainImage(c) || borrowedImages(c, lookup, 1).length || (c.type === 'nation' && nationMapOf(c.id))) || list[0];
  shelfGroup = first ? groupNow(first) : null;
  renderShelf();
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
  if (phone()) {
    // 폰: 주소의 ?card=(바로 열기)는 한 번만
    const u = new URL(location.href);
    if (u.searchParams.has('card')) { u.searchParams.delete('card'); history.replaceState(null, '', u); }
    return;
  }
  const c = lookup(state.id);
  if (c) { renderPic(c); renderInfo(c); }
}

// 큰 그림을 옆으로 밀면 앞·다음 카드
function setupSwipe() {
  const stage = $('cbstage');
  let start = null;
  stage.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY, t: performance.now() };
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
  const mapsReady = loadNationMaps(versioned).then((ok) => {
    if (!ok) return;
    if (state.tab === 'nation') { renderShelf(); markShelf(true, 'auto'); } // 다시 만들면 고른 카드로 미끄러져 가던 것이 끊기므로 바로 놓는다
    const cur = lookup(state.id);
    if (cur && cur.type === 'nation' && !phone()) renderPic(cur);
  });
  cardBox = createCardBox($('cardBox'), {
    lookup,
    rels: () => rels,
    linksOf: (c) => linksOf(c),
    onGlobe: (c) => { location.href = `index.html?view=globe&card=${encodeURIComponent(c.id)}`; },
    onTimeline: (c) => { location.href = bundleUrl(bundleOf(c.id), c.id); },
    onShow: () => {},
    // 큰 카드의 빈 자리 그림: 나라는 지도 조각(긁으면 색이 돌아온다)
    placeholder: (c) => (c.type === 'person' ? silhouetteSvg() : c.type === 'nation' && nationMapOf(c.id) ? nationMapEl(c.id, { caption: true }) : null),
    // 닫을 때: 큰 카드 안에서 다른 카드로 건너갔으면 그 카드를 무대에 놓고, 무대 그림 자리로 줄어든다
    beforeClose: (cardEl, id) => {
      if (id && id !== state.id && lookup(id)) select(id);
      return zoomTo(cardEl.querySelector('.hcard') || cardEl, backTarget());
    },
  });
  // 큰 카드가 닫히면(hidden) 모음 상태를 다시 읽는다
  new MutationObserver(() => { if ($('cardBox').hidden) afterCardBox(); })
    .observe($('cardBox'), { attributes: true, attributeFilter: ['hidden'] });

  $('cbprev').addEventListener('click', () => step(-1));
  $('cbnext').addEventListener('click', () => step(1));
  document.addEventListener('keydown', (e) => {
    if (cardBox.isOpen || (cardSearch && cardSearch.isOpen)) return;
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
  // 고르기 판(iPad): 단추로 열고, 묶음을 고르거나 밖을 누르면 닫힌다
  const openPick = (on) => {
    if (!on && $('cbbar').contains(document.activeElement)) $('cbpick').focus(); // 닫히는 판 안에 초점이 갇히지 않게
    $('cbbar').classList.toggle('open', on);
    $('cbpick').setAttribute('aria-expanded', String(on));
  };
  $('cbpick').addEventListener('click', () => openPick(!$('cbbar').classList.contains('open')));
  $('cbjump').addEventListener('click', (e) => { if (e.target.closest('button')) openPick(false); });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#cbbar, #cbpick')) openPick(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openPick(false); });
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
  // 폰: ?card=로 오면 그 카드의 큰 카드를 바로 연다
  // (나라 카드는 지도 조각이 큰 카드의 그림이므로 지도를 다 읽은 뒤)
  if (wantCard && phone()) mapsReady.finally(() => { if (!cardBox.isOpen) openBig(wantCard, backTarget(), list.map((x) => x.id)); });
  // 돌리거나 폭이 바뀌어 폰 ↔ 넓은 화면: 넓어지면 무대를 다시 그린다, 줄 위치는 처음으로
  phoneMq.addEventListener('change', () => {
    const c = lookup(state.id);
    if (!phone() && c) { renderPic(c); renderInfo(c); }
    markShelf(true);
  });
}

main();
