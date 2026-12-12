// 카드 한 장(사건·인물·나라·장소 공통). 형식은 CONTRACT.md '카드' 절.
// 놀이 순서:
//   1) 앞면: 대표 이미지는 흑백. 작은 미리보기로 다른 이미지를 고를 수 있다(갤러리).
//   2) 뒤집으면 설명. 가릴 말(hidden) 2~3개가 덮여 있고, 누르면 열린다.
//      열린 말 중 다른 카드로 이어지는 말(to)은 '문'이 되어, 한 번 더 누르면 그 카드로 간다.
//   3) 모두 열면 앞면으로 돌아가 흑백 그림을 동전으로 긁어 컬러로 만든다.
//      한 번 컬러가 되면 계속 컬러(모음과 연결: localStorage + onCollect).
//   그림이 없는 카드는 빈 자리 그림(opts.placeholder, 실루엣·아이콘)을 같은 방법으로 긁는다.
//   '더 자세히 보기'(more) 바깥 링크는 길게 눌러야(어른 확인) 열린다.

import { storedLinks } from './cardlinks.js';

const STORE = 'hg.cards.v1';
const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소' };
const KIND_KO = {
  photo: '사진', portrait: '초상화', artwork: '옛 그림', relic: '유물', map: '지도', illustration: '그림',
};
// rel 화면 말(CONTRACT.md 'links와 rel'). data/cards.json의 rels가 있으면 그것을 쓴다.
export const RELS = {
  founded: { ko: '세웠어요', back_ko: '세운 사람' },
  ruled: { ko: '다스렸어요', back_ko: '다스린 사람' },
  led: { ko: '이끌었어요', back_ko: '이끈 사람' },
  took_part: { ko: '함께했어요', back_ko: '함께한 사람' },
  made: { ko: '만들었어요', back_ko: '만든 사람' },
  built: { ko: '지었어요', back_ko: '지은 사람·나라' },
  happened_at: { ko: '여기서 일어났어요', back_ko: '여기서 일어난 일' },
  met: { ko: '만났어요', back_ko: '만났어요' },
};
const MAX_RELATED = 6;
const CLEAR_AT = 0.55; // 이만큼 긁으면 나머지는 저절로 컬러
const HOLD_MS = 1200;  // 어른 확인 길게 누르기

// ---------- 저장(모음과 같이 쓰는 상태) ----------
function loadAll() {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
}
function loadState(id) {
  const s = loadAll()[id] || {};
  return { opened: new Set(s.opened || []), colored: !!s.colored };
}
function saveState(id, st) {
  const all = loadAll();
  // 찾은 말·색은 늘기만 한다. 다른 화면(큰 카드)이 먼저 저장한 것을 옛 사본(옆 창 작은 카드)이 지우지 않게 합친다.
  // st도 같이 고쳐서, 옛 사본은 다음 저장 때 최신을 따라잡는다.
  const old = all[id] || {};
  for (const i of old.opened || []) st.opened.add(i);
  st.colored = st.colored || !!old.colored;
  all[id] = { opened: [...st.opened], colored: st.colored };
  try { localStorage.setItem(STORE, JSON.stringify(all)); } catch { /* 저장 못 해도 놀이는 계속 */ }
}
/** 옆 창 카드(cardpeek.js)가 큰 카드와 같은 기록을 쓰게. saveCardState는 cardstate.test.mjs만 쓴다 */
export { loadState as loadCardState, saveState as saveCardState };
/** 모음 화면용: 컬러로 만든 카드 id 목록 */
export function coloredIds() {
  return Object.entries(loadAll()).filter(([, s]) => s.colored).map(([id]) => id);
}
/** 시험·데모용 */
export function resetCardState(id) {
  const all = loadAll();
  if (id) delete all[id]; else for (const k of Object.keys(all)) delete all[k];
  localStorage.setItem(STORE, JSON.stringify(all));
}

// ---------- 작은 도우미 ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** kid_text를 [{text}|{hide, index}] 조각으로 나눈다. hidden[].text는 글 안에 그대로 있다(검사가 보장). */
export function splitText(text, hidden) {
  const marks = [];
  hidden.forEach((h, index) => {
    const at = text.indexOf(h.text);
    if (at >= 0) marks.push({ at, end: at + h.text.length, index });
  });
  marks.sort((a, b) => a.at - b.at);
  const out = [];
  let i = 0;
  for (const m of marks) {
    if (m.at < i) continue; // 겹치면 앞의 것만
    if (m.at > i) out.push({ text: text.slice(i, m.at) });
    out.push({ hide: text.slice(m.at, m.end), index: m.index });
    i = m.end;
  }
  if (i < text.length) out.push({ text: text.slice(i) });
  return out;
}

/** 카드의 대표 그림(main 우선, 없으면 갤러리 첫 장) */
/** 이어진 이야기(story)를 문단으로. 빈 줄·앞뒤 빈칸은 버린다 */
export function storyParts(story) {
  if (typeof story !== 'string') return [];
  return story.split(/\n+/).map((t) => t.trim()).filter(Boolean);
}
/** 아직 안 연 가린 말이 이야기에 나오면(답이 미리 보이면) 단추를 감춘다 */
export function storySpoils(story, hidden, shownWords) {
  if (typeof story !== 'string') return false;
  return (hidden || []).some((h, i) => h && h.text && !shownWords.has(i) && story.includes(h.text));
}

/** 세계유산 표시 한 줄(2026-12-12): '유네스코 세계유산 · 1995년 등재 · 모두 8곳'. 표시가 없으면 '' */
export function heritageLine(h) {
  if (!h || !Number.isInteger(h.year)) return '';
  const bits = ['유네스코 세계유산', `${h.year}년 등재`];
  if (Number.isInteger(h.parts) && h.parts > 1) bits.push(`모두 ${h.parts}곳`);
  return bits.join(' · ');
}
/** 등재 이름이 카드 이름과 다를 때만 그 이름(예: 첨성대 → 경주역사유적지구) */
export function heritageName(h, card) {
  const n = h && typeof h.name_ko === 'string' ? h.name_ko.trim() : '';
  return n && n !== ((card && card.name_ko) || '').trim() ? n : '';
}
/** 세계유산이 된 까닭(접힌 판 끝에 보인다) */
export function heritageWhy(card) {
  const w = card && card.heritage && card.heritage.why;
  return typeof w === 'string' && w.trim() ? w.trim() : '';
}

export function mainImage(card) {
  const list = ((card && card.images) || []).filter((im) => im && typeof im.src === 'string' && im.src);
  return list.find((im) => im.main) || list.find((im) => (im.use || []).includes('gallery')) || null;
}

/** 아직 안 연 가린 말의 답이 되는 카드인지(그 말로 이어지는 카드, 이름이 그 말과 겹치는 카드). 큰 카드·카드 도감이 같이 쓴다 */
export function spoilsAnswer(hidden, shownWords, name, id) {
  const n = (name || '').trim();
  return hidden.some((h, i) => {
    if (shownWords.has(i)) return false;
    if (h.to && h.to === id) return true;
    const t = (h.text || '').trim();
    return t.length >= 2 && n.length >= 2 && (n.includes(t) || t.includes(n));
  });
}

/**
 * 가린 말 덮개를 글(textEl)에 넣는다. 큰 카드·옆 창 작은 카드·카드 도감이 같이 쓴다.
 * 2026-12-11 사용자: 볼 때마다 물음표로 덮인 채 시작하고, 누르면 다시 열린다(반복 놀이).
 * 기록(st.opened)은 '찾은 적 있음'(색 찾기 진행)에만 쓰고, 화면에서 열림은 이번에 연 말(돌려주는 Set)로 따진다.
 * 덮인 말을 누르면 연다(처음 찾은 말이면 기록). 열린 말에 이어진 카드(to)가 있으면 다음 누름에 onDoor(to).
 * @param cls 'hcard-hide' | 'peek-hide' (모양: -word, -lid)
 * 그림을 바꾸지 않는 카드(no_alter)는 숨은 말을 다 찾으면 모은 카드(colored)로 저장한다. 어느 화면에서 찾든 같은 기록.
 * @param on { onOpen(index, fresh), onDoor(id), onFound() 그 저장을 대신할 때(큰 카드: 축하 + onCollect) }
 * @returns 이번에 연 말 번호 Set(글 안에 없어 덮개가 없는 말은 처음부터 열린 것으로 넣는다)
 */
export function hideChips(textEl, card, st, cls, on = {}) {
  const hidden = Array.isArray(card.hidden) ? card.hidden : [];
  const shown = new Set();
  const chipped = new Set();
  for (const part of splitText(card.kid_text || '', hidden)) {
    if (part.text != null) { textEl.append(part.text); continue; }
    const h = hidden[part.index];
    chipped.add(part.index);
    const chip = el('button', cls);
    chip.type = 'button';
    chip.dataset.index = part.index;
    chip.append(el('span', `${cls}-word`, part.hide), el('span', `${cls}-lid`));
    if (h.to) chip.classList.add('door');
    chip.setAttribute('aria-label', '가린 말, 눌러서 열기');
    chip.addEventListener('click', () => {
      if (shown.has(part.index)) { if (h.to && on.onDoor) on.onDoor(h.to); return; }
      shown.add(part.index);
      const fresh = !st.opened.has(part.index);
      if (fresh) { st.opened.add(part.index); saveState(card.id, st); }
      chip.classList.add('open', 'just');
      chip.setAttribute('aria-label', part.hide);
      setTimeout(() => chip.classList.remove('just'), 700);
      const im = mainImage(card);
      if (!st.colored && im && im.no_alter && hidden.every((_, i) => st.opened.has(i))) {
        if (on.onFound) on.onFound(); else { st.colored = true; saveState(card.id, st); }
      }
      if (on.onOpen) on.onOpen(part.index, fresh);
    });
    textEl.append(chip);
  }
  // 글 안에 없거나 앞의 말과 겹쳐 덮개를 못 만든 말은 찾은 것으로 친다(검사가 막지만, 놀이가 멈추지 않게)
  hidden.forEach((_, i) => { if (!chipped.has(i)) { st.opened.add(i); shown.add(i); } });
  return shown;
}

/** 덮개에서 불투명한 점의 자리(바이트 위치) 목록. 긁은 정도는 이 점들만 보고 잰다. */
function sampleCells(ctx, w, h, step = 12) {
  const d = ctx.getImageData(0, 0, w, h).data;
  const out = [];
  for (let y = step / 2; y < h; y += step) {
    for (let x = step / 2; x < w; x += step) {
      const at = (Math.floor(y) * w + Math.floor(x)) * 4;
      if (d[at + 3] >= 40) out.push(at);
    }
  }
  return out;
}

/** 이미지 한 장을 흑백 캔버스로(긁기 덮개). 같은 출처 그림만. */
function grayCanvas(img, w, h, fit) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  // object-fit(cover/contain)과 같은 자리에 그린다
  const r = (fit === 'contain' ? Math.min : Math.max)(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * r;
  const dh = img.naturalHeight * r;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  const d = ctx.getImageData(0, 0, w, h);
  const p = d.data;
  for (let k = 0; k < p.length; k += 4) {
    // 살짝 바랜 종이 느낌의 흑백(완전 회색보다 따뜻하게)
    if (p[k + 3] === 0) continue; // 투명한 곳(장소 모형 그림 바탕)은 그대로
    const y = 0.299 * p[k] + 0.587 * p[k + 1] + 0.114 * p[k + 2];
    const v = 28 + y * 0.84;
    p[k] = v + 6; p[k + 1] = v + 3; p[k + 2] = v - 4;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/**
 * 카드 하나를 만든다.
 * @param {object} card  CONTRACT 형식 카드
 * @param {object} opts
 *   base: 이미지 경로 앞에 붙일 말(데모 페이지가 app/ 안에 있을 때 '../')
 *   lookup(id): 다른 카드 찾기(문·이어진 카드의 이름). card.data.js의 index.get
 *   names: { id: name_ko } lookup이 없을 때 쓰는 이름표
 *   rels: rel 화면 말 표(없으면 RELS)
 *   placeholder(card): 그림 없을 때 넣을 요소(실루엣·아이콘). 없으면 종류 글자.
 *   onOpenCard(id): 열린 문·이어진 카드를 눌렀을 때
 *   linksOf(card): 이어진 카드 묶음 [{key,title,items:[{id,word,type}]}] (app/cardlinks.js)
 *   onTimeline(card): '연표에서 이 때 보기'를 눌렀을 때(해가 적힌 카드만 단추가 생긴다)
 *   카드에 story가 있으면 본문 아래 '이어진 이야기' 단추 → 뒷면 위에 덮는 판(안에서만 밀어 봄)
 *   onCollect(id): 처음 컬러가 되었을 때
 */
export function createCard(card, opts = {}) {
  const longHint = takeLongHint(); // 카드 앞 긴 안내는 처음 몇 장만(아래 takeLongHint)
  const base = opts.base || '';
  const names = opts.names || {};
  const rels = opts.rels || RELS;
  const nameOf = (id) => {
    const c = opts.lookup && opts.lookup(id);
    return (c && c.name_ko) || names[id] || null;
  };
  const fit = card.type === 'place' ? 'contain' : 'cover'; // 장소 모형 그림은 투명 바탕이라 자르지 않는다
  const st = loadState(card.id);
  const hidden = card.hidden || [];
  const images = (card.images || []).filter((im) => im.main || (im.use || []).includes('gallery'));
  const mainIdx = Math.max(0, images.findIndex((im) => im.main));
  // 원본 그대로 보여야 하는 대표 이미지(공식 캐릭터 등): 흑백·긁기 없이 컬러로.
  // 이때 완료 표현은 '찾았어요' 별 표시(모음에는 똑같이 들어간다).
  const noAlter = !!(images[mainIdx] && images[mainIdx].no_alter);

  const root = el('div', `hcard t-${card.type} fit-${fit}${noAlter ? ' no-alter' : ''}`);
  root.dataset.id = card.id;
  const flip = el('div', 'hcard-flip');
  const front = el('section', 'hcard-face hcard-front');
  const back = el('section', 'hcard-face hcard-back');
  flip.append(front, back);
  root.append(flip);

  // ===== 앞면 =====
  const tag = el('div', 'hcard-type', TYPE_KO[card.type] || '');
  const stage = el('div', 'hcard-stage');
  const view = el('div', 'hcard-view');
  stage.append(view);
  const badge = el('div', 'hcard-after', '나중에 그린 그림');
  const credit = el('div', 'hcard-credit');
  const hint = el('div', 'hcard-hint');
  stage.append(badge, hint);

  const title = el('div', 'hcard-title');
  title.append(el('h2', 'hcard-name', card.name_ko));
  if (card.hanja) title.append(el('span', 'hcard-hanja', card.hanja));
  if (card.type === 'nation' && card.iso) {
    const flag = new Image();
    flag.className = 'hcard-flag';
    flag.alt = '';
    flag.src = `${base}app/flags/${String(card.iso).toLowerCase()}.svg`;
    flag.onerror = () => flag.remove();
    title.prepend(flag);
  }
  const meta = el('div', 'hcard-meta', metaLine(card));

  const thumbs = el('div', 'hcard-thumbs');
  const flipBtn = el('button', 'hcard-flipbtn');
  flipBtn.type = 'button';
  flipBtn.setAttribute('aria-label', '카드 뒤집기');
  flipBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6M4 20v-5h5"/></svg>';

  front.append(tag, stage, credit, title, meta, thumbs, flipBtn);

  // ----- 대표 이미지 + 긁기 -----
  let shown = mainIdx;
  let scratch = null; // { canvas, ctx, done }

  function showImage(i) {
    shown = i;
    view.replaceChildren();
    scratch = null;
    const im = images[i];
    if (!im || !im.src) {
      // 그림이 없거나(빈 자리) 데모용 자리표시
      const ph = el('div', 'hcard-ph');
      if (im && im.placeholder_text) ph.append(el('span', 'hcard-ph-note', im.placeholder_text));
      // 대신 넣을 그림을 못 받으면(null) 종류 글자: append(null)은 'null' 글자가 된다
      else ph.append((opts.placeholder && opts.placeholder(card)) || el('span', 'hcard-ph-letter', TYPE_KO[card.type]));
      view.append(ph);
      if (i === mainIdx) setupScratch(ph, null);
    } else {
      const img = new Image();
      // no_alter: 자르지도 바꾸지도 않는다(비율 그대로, 남는 자리는 여백)
      img.className = im.no_alter ? 'hcard-img whole' : 'hcard-img';
      img.alt = im.caption || card.name_ko;
      img.src = base + im.src;
      img.draggable = false;
      if (im.face && fit === 'cover' && !im.no_alter) img.style.objectPosition = `${im.face[0] * 100}% ${Math.min(100, im.face[1] * 100 + 10)}%`;
      view.append(img);
      if (i === mainIdx && !noAlter) setupScratch(img, img);
    }
    badge.hidden = !(im && im.after);
    credit.textContent = im ? [im.caption, im.credit || im.holder].filter(Boolean).join(' · ') : '';
    for (const [k, b] of [...thumbs.children].entries()) b.classList.toggle('on', k === i);
    updateHint();
  }

  /** 대표 그림 위에 흑백 덮개를 깐다. img가 null이면 빈 자리 그림을 회색으로 덮는다. */
  function setupScratch(target, img) {
    root.classList.toggle('colored', st.colored);
    if (st.colored) return;
    const canvas = el('canvas', 'hcard-scratch');
    view.append(canvas);
    const ready = () => {
      // offsetWidth: 여는 움직임(확대 transform) 중에도 실제 크기로 잰다
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(view.offsetWidth * dpr));
      const h = Math.max(1, Math.round(view.offsetHeight * dpr));
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (img) ctx.drawImage(grayCanvas(img, w, h, fit), 0, 0);
      else {
        // 빈 자리: 그림 자체를 CSS로 회색 처리하고, 덮개는 종이 결만
        ctx.fillStyle = 'rgba(232, 226, 214, 0.0)';
        ctx.fillRect(0, 0, w, h);
      }
      scratch = { canvas, ctx, w, h, dpr, img, last: null, moves: 0, done: scratch && scratch.done, redo: ready };
      // 처음에 덮여 있던(불투명한) 점만 센다. 장소 모형처럼 투명 바탕이 많으면 그 바탕은 '이미 긁힌 것'이 아니다
      if (img) scratch.cells = sampleCells(ctx, w, h);
    };
    if (!img || img.complete) requestAnimationFrame(ready);
    else img.addEventListener('load', ready, { once: true });
  }

  // 크기가 바뀌면(아이패드 돌리기 등) 아직 색을 안 찾았으면 새 덮개로 다시 깐다
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      const s = scratch;
      if (!s || st.colored) return;
      if (s.w !== Math.max(1, Math.round(view.offsetWidth * s.dpr)) || s.h !== Math.max(1, Math.round(view.offsetHeight * s.dpr))) s.redo();
    }).observe(view);
  }

  function canScratch() { return !noAlter && !st.colored && hidden.every((_, i) => st.opened.has(i)) && shown === mainIdx; }

  function scratchAt(x, y) {
    const s = scratch;
    if (!s) return;
    const rad = s.w * 0.085;
    s.ctx.globalCompositeOperation = 'destination-out';
    s.ctx.lineCap = 'round';
    s.ctx.lineWidth = rad * 2;
    s.ctx.beginPath();
    if (s.last) s.ctx.moveTo(s.last[0], s.last[1]); else s.ctx.moveTo(x, y);
    s.ctx.lineTo(x, y);
    s.ctx.stroke();
    s.last = [x, y];
    // 빈 자리 그림은 덮개 대신 '긁은 양'만 센다
    if (!s.img) {
      s.done = (s.done || 0) + 1;
      paintPlaceholder(Math.min(1, s.done / 60));
      if (s.done >= 60) finishColor();
      return;
    }
    if (++s.moves % 8 === 0 && clearedRatio() >= CLEAR_AT) finishColor();
  }

  function paintPlaceholder(t) {
    root.style.setProperty('--ph-color', t.toFixed(2));
  }

  function clearedRatio() {
    const { ctx, w, h, cells } = scratch;
    if (!cells || !cells.length) return 1;
    const d = ctx.getImageData(0, 0, w, h).data;
    let clear = 0;
    for (const at of cells) if (d[at + 3] < 40) clear++;
    return clear / cells.length;
  }

  function finishColor() {
    if (st.colored) return;
    if (noAlter) root.classList.add('just-found');
    st.colored = true;
    saveState(card.id, st);
    root.classList.add('colored', 'just-colored');
    paintPlaceholder(1);
    coin.hidden = true;
    if (scratch) scratch.canvas.classList.add('gone');
    setTimeout(() => root.classList.remove('just-colored', 'just-found'), 1600);
    updateHint();
    if (opts.onCollect) opts.onCollect(card.id);
  }

  // 동전(긁개) — 손가락 아래를 따라다닌다
  const coin = el('div', 'hcard-coin');
  coin.hidden = true;
  stage.append(coin);

  let dragging = false;
  let moved = false;
  function local(e) {
    const r = view.getBoundingClientRect();
    // 화면 위 크기(transform 포함)를 실제 크기로 되돌린다
    const k = r.width ? view.offsetWidth / r.width : 1;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
  }
  stage.addEventListener('pointerdown', (e) => {
    moved = false;
    if (!canScratch()) return;
    dragging = true;
    stage.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    coin.hidden = false;
    coin.style.transform = `translate(${x}px, ${y}px)`;
    if (scratch) { scratch.last = null; scratchAt(x * scratch.dpr, y * scratch.dpr); }
    e.preventDefault();
  });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    moved = true;
    const [x, y] = local(e);
    coin.style.transform = `translate(${x}px, ${y}px)`;
    if (scratch) scratchAt(x * scratch.dpr, y * scratch.dpr);
  });
  const end = () => { dragging = false; coin.hidden = true; if (scratch) scratch.last = null; };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);

  // 앞면 그림을 그냥 누르면(긁을 때가 아니면) 뒤집는다
  stage.addEventListener('click', () => {
    if (moved) return;
    if (!canScratch()) setFlipped(true);
    else { hint.classList.remove('go'); void hint.offsetWidth; hint.classList.add('go'); } // 긁을 때: 안내를 한 번 더 흔든다
  });
  flipBtn.addEventListener('click', () => setFlipped(true));

  // 미리보기(갤러리): 2장 이상일 때만
  if (images.length > 1) {
    images.forEach((im, i) => {
      const b = el('button', 'hcard-thumb');
      b.type = 'button';
      b.setAttribute('aria-label', im.caption || KIND_KO[im.kind] || `그림 ${i + 1}`);
      if (im.src) {
        const t = new Image();
        t.src = base + im.src;
        if (im.no_alter) t.className = 'whole';
        t.alt = '';
        t.draggable = false;
        b.append(t);
      } else b.append(el('span', 'hcard-thumb-ph', KIND_KO[im.kind] || ''));
      if (i === mainIdx) b.classList.add('main');
      b.addEventListener('click', () => showImage(i));
      thumbs.append(b);
    });
  } else thumbs.hidden = true;

  function updateHint() {
    const left = hidden.length - st.opened.size;
    hint.className = 'hcard-hint';
    if (st.colored || shown !== mainIdx) { hint.textContent = ''; return; }
    if (left > 0) {
      // 긴 안내는 처음 몇 장에서만. 익숙해지면 '숨은 말 N개'만(개수 정보는 그대로)
      hint.textContent = !longHint ? `숨은 말 ${left}개`
        : noAlter ? `뒷면의 숨은 말 ${left}개를 찾아요` : `뒷면의 숨은 말 ${left}개를 찾으면 색이 돌아와요`;
    } else if (!noAlter) {
      hint.textContent = '동전으로 긁어서 색을 찾아요!';
      hint.classList.add('go');
    }
  }

  // ===== 뒷면 =====
  const bhead = el('div', 'hcard-bhead');
  bhead.append(el('span', 'hcard-type', TYPE_KO[card.type] || ''), el('h3', 'hcard-bname', card.name_ko));
  const dots = el('div', 'hcard-dots');
  bhead.append(dots);

  const text = el('p', 'hcard-text');
  const shownWords = hideChips(text, card, st, 'hcard-hide', {
    onOpen(_, fresh) {
      renderDots();
      updateHint();
      // 다 찾았으면 잠깐 뒤 앞면으로(no_alter는 onFound에서 이미 모았다)
      if (fresh && hidden.every((__, i) => st.opened.has(i)) && (noAlter || !st.colored)) {
        setTimeout(() => { allDone.hidden = false; }, 500);
      }
    },
    onFound: finishColor, // no_alter: 긁기 없이 바로 완료
    onDoor: (id) => opts.onOpenCard && opts.onOpenCard(id),
  });
  if (!hidden.length) text.classList.add('plain');

  const allDone = el('button', 'hcard-alldone');
  allDone.type = 'button';
  allDone.innerHTML = noAlter
    ? '<span class="hcard-star-ic" aria-hidden="true"></span><span>모두 찾았어요! 앞면을 볼까요?</span>'
    : '<span class="hcard-coin-ic" aria-hidden="true"></span><span>모두 찾았어요! 앞면을 긁어 볼까요?</span>';
  allDone.hidden = true;
  allDone.addEventListener('click', () => { allDone.hidden = true; setFlipped(false); });

  // 이어진 이야기(2026-12-12 결정 5): 본문(3~4문장)은 늘 보이고, 손 링크의 까닭 같은 긴 이야기는 접어 둔다.
  // 펼치면 뒷면 위에 판을 덮고, 판 안에서만 위아래로 민다. 판이 열린 동안 카드 손짓(뒤집기·더 보기·닫기 키)은 쉰다.
  // 세계유산(2026-12-12): 이야기가 없어도 '세계유산이 된 까닭'이 있으면 같은 판으로 연다
  const story = storyParts(card.story).length || heritageWhy(card) ? makeStory(card, () => storyBtn && storyBtn.focus()) : null;
  const storyBtn = story ? el('button', 'hcard-storybtn') : null;
  if (storyBtn) {
    storyBtn.type = 'button';
    storyBtn.setAttribute('aria-expanded', 'false');
    storyBtn.innerHTML = '<span class="hcard-storybtn-ic" aria-hidden="true"></span>';
    storyBtn.append(el('span', null, storyTitle(card)));
    storyBtn.addEventListener('click', () => story.open(storyBtn));
  }

  // 유네스코 세계유산 표시: 등재 해와 '인류에게 남긴 의미'(등재 기준 이름표). 본문 바로 아래
  const whc = makeHeritage(card);

  // 열린 문 목록(다른 카드로)
  const doors = el('div', 'hcard-doors');
  function renderDoors() {
    if (storyBtn) storyBtn.hidden = storySpoils(card.story, hidden, shownWords);
    // 등재 이름에 아직 안 연 가린 말이 들어 있으면(답이 미리 보이면) 그 줄만 감춘다
    if (whc && whc.name) whc.name.hidden = storySpoils(whc.name.textContent, hidden, shownWords);
    doors.replaceChildren();
    hidden.forEach((h, i) => {
      if (!h.to || !shownWords.has(i)) return;
      const d = el('button', 'hcard-door');
      d.type = 'button';
      d.innerHTML = '<span class="hcard-door-ic" aria-hidden="true"></span>';
      d.append(el('span', null, nameOf(h.to) || h.text));
      d.addEventListener('click', () => opts.onOpenCard && opts.onOpenCard(h.to));
      doors.append(d);
    });
    renderRelated();
  }

  // 이어진 카드: 처음부터 보인다(카드 하나에서 다른 카드로 넘나들기).
  // 묶음은 opts.linksOf(card)가 주면 그것(저장된 관계 + 때·곳 계산, app/cardlinks.js), 없으면 저장된 관계만.
  // 아직 안 연 가린 말의 답이 되는 카드(그 말로 이어지는 카드, 이름이 그 말과 겹치는 카드)는 열 때까지 숨긴다.
  const related = el('div', 'hcard-related');
  const TO_KO = { event: '사건', person: '인물', nation: '나라', place: '장소' };
  function relatedGroups() {
    if (opts.linksOf) return opts.linksOf(card) || [];
    const items = storedLinks(card, rels).map((r) => {
      const c = opts.lookup && opts.lookup(r.id);
      return { id: r.id, word: r.word, type: c ? c.type : '' };
    });
    return items.length ? [{ key: 'rel', title: '이어진 카드', items: items.slice(0, MAX_RELATED) }] : [];
  }
  function renderRelated() {
    related.replaceChildren();
    const doorIds = new Set(hidden.filter((h, i) => h.to && shownWords.has(i)).map((h) => h.to));
    for (const g of relatedGroups()) {
      const items = g.items.filter((r) => !doorIds.has(r.id) && nameOf(r.id) && !spoilsAnswer(hidden, shownWords, nameOf(r.id), r.id));
      if (!items.length) continue;
      // 2026-12-10 사용자: 왜 이어졌는지가 안 보이면 아이가 연결을 짐작할 수 없다(박혁거세–예수–클레오파트라).
      // 그래서 묶음마다 한 줄 제목(무슨 까닭으로 모였는지)을 보이고, 칩마다 이름 아래 관계 말을 작게 쓴다.
      const box = el('div', `hcard-relgroup g-${g.key}`);
      box.setAttribute('role', 'group');
      const head = groupHead(g, card);
      box.setAttribute('aria-label', head);
      box.append(el('div', 'hcard-relhead', head));
      // 같은 종류(나라·인물·사건·장소)끼리 한 줄: 처음 나온 순서대로 종류를 모으고, 종류가 바뀌면 줄을 바꾼다
      const kinds = [...new Set(items.map((r) => r.type || 'x'))];
      const sorted = kinds.flatMap((k) => items.filter((r) => (r.type || 'x') === k));
      let lastKind = null;
      for (const r of sorted) {
        if (lastKind && (r.type || 'x') !== lastKind) box.append(el('i', 'hcard-rel-br'));
        lastKind = r.type || 'x';
        const b = el('button', `hcard-rel to-${r.type || 'x'}`);
        b.type = 'button';
        const why = chipWord(g, r);
        b.setAttribute('aria-label', `${nameOf(r.id)} ${why} ${TO_KO[r.type] || ''} 카드 보기`.trim());
        b.append(el('span', 'hcard-rel-n', nameOf(r.id)));
        if (why) b.append(el('span', 'hcard-rel-w', why));
        b.addEventListener('click', () => { if (opts.onOpenCard) opts.onOpenCard(r.id, r.word || why); });
        box.append(b);
      }
      related.append(box);
    }
  }

  function renderDots() {
    dots.replaceChildren(...hidden.map((_, i) => el('i', shownWords.has(i) ? 'on' : '')));
    renderDoors();
  }

  // 어른과 함께: 더 자세히 보기(길게 누르기)
  const foot = el('div', 'hcard-foot');
  const flipBack = el('button', 'hcard-flipbtn');
  flipBack.type = 'button';
  flipBack.setAttribute('aria-label', '앞면 보기');
  flipBack.innerHTML = flipBtn.innerHTML;
  flipBack.addEventListener('click', () => setFlipped(false));

  const more = card.more || [];
  const sources = card.sources || [];
  if (more.length || sources.length) {
    const hold = el('button', 'hcard-hold');
    hold.type = 'button';
    hold.innerHTML = '<span class="hcard-hold-ring" aria-hidden="true"></span><span>어른과 함께 더 보기</span>';
    const sheet = el('div', 'hcard-sheet');
    sheet.hidden = true;
    sheet.append(el('div', 'hcard-sheet-t', '더 자세히 보기 (바깥 누리집으로 나가요)'));
    const list = [...more, ...sources.filter((s) => !more.some((m) => m.url === s.url)).map((s) => ({ ...s, kind: 'source' }))];
    for (const m of list) {
      const a = el('a', 'hcard-link');
      a.href = m.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.append(el('span', 'hcard-link-t', m.title));
      if (m.note) a.append(el('span', 'hcard-link-n', m.note));
      sheet.append(a);
    }
    const close = el('button', 'hcard-sheet-x', '닫기');
    close.type = 'button';
    close.addEventListener('click', () => { sheet.hidden = true; });
    sheet.append(close);

    let timer = null;
    const start = (e) => {
      e.preventDefault();
      hold.classList.add('holding');
      timer = setTimeout(() => { hold.classList.remove('holding'); sheet.hidden = false; }, HOLD_MS);
    };
    const stop = () => { clearTimeout(timer); hold.classList.remove('holding'); };
    hold.addEventListener('pointerdown', start);
    hold.addEventListener('pointerup', stop);
    hold.addEventListener('pointerleave', stop);
    hold.addEventListener('pointercancel', stop);
    hold.addEventListener('contextmenu', (e) => e.preventDefault());
    foot.append(hold);
    back.append(sheet);
  }
  foot.append(flipBack);

  // 글·문·이어진 카드는 가운데 칸에서 위아래로 밀어 본다(카드 크기는 그대로)
  // scroll: 페이지 손가락 막기(shell.js preventPageGestures)가 이 칸의 밀기는 놓아 준다
  const bbody = el('div', 'hcard-bbody scroll');
  bbody.append(text);
  if (whc) bbody.append(whc.box);
  if (storyBtn) bbody.append(storyBtn);
  bbody.append(allDone, doors, related);
  // 2026-12-12 결정: 같은 때 다른 곳 칩 대신, 연표를 이 카드의 해에 맞춰 연다
  if (opts.onTimeline && card.when && Number.isFinite(card.when.from)) {
    const tl = el('button', 'hcard-timeline');
    tl.type = 'button';
    tl.innerHTML = '<span class="hcard-timeline-ic" aria-hidden="true"></span>';
    tl.append(el('span', null, '연표에서 이 때 보기'));
    tl.setAttribute('aria-label', `연표에서 ${card.when.text || '이 때'} 보기`);
    tl.addEventListener('click', () => opts.onTimeline(card));
    bbody.append(tl);
  }
  // 아래에 더 있으면 끝을 흐리게(밀어 보라는 표시)
  const markMore = () => bbody.classList.toggle('more-below', bbody.scrollTop + bbody.clientHeight < bbody.scrollHeight - 4);
  bbody.addEventListener('scroll', markMore, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(markMore).observe(bbody);
  const relObs = new MutationObserver(markMore);
  relObs.observe(related, { childList: true });
  back.prepend(bhead, bbody, foot);
  if (story) back.append(story.panel);

  function setFlipped(on) {
    if (!on && story) story.close();
    root.classList.toggle('flipped', on);
    if (!on) updateHint();
  }

  renderDots();
  showImage(mainIdx);
  if (noAlter && !st.colored && hidden.every((_, i) => st.opened.has(i))) finishColor();
  if (!images.length) paintPlaceholder(st.colored ? 1 : 0);

  return {
    el: root,
    flip: setFlipped,
    get state() { return { opened: [...st.opened], colored: st.colored }; },
  };
}

/** 접힌 판의 이름: 이야기가 있으면 '이어진 이야기', 세계유산 까닭만 있으면 그 이름 */
export function storyTitle(card) {
  return storyParts(card && card.story).length ? '이어진 이야기' : '세계유산이 된 까닭';
}

/** 세계유산 표시 상자. 표시가 없으면 null. name은 등재 이름 줄(없으면 null) */
function makeHeritage(card) {
  const h = card.heritage;
  const line = heritageLine(h);
  if (!line) return null;
  const box = el('div', 'hcard-whc');
  const t = el('div', 'hcard-whc-t');
  t.innerHTML = '<span class="hcard-whc-ic" aria-hidden="true"></span>';
  t.append(el('span', null, line));
  box.append(t);
  const nm = heritageName(h, card);
  const name = nm ? el('div', 'hcard-whc-name', nm) : null;
  if (name) box.append(name);
  if (h.danger === true) box.append(el('div', 'hcard-whc-danger', '지금은 위험에 처한 세계유산이에요'));
  const crit = (Array.isArray(h.criteria) ? h.criteria : []).filter((c) => c && typeof c.ko === 'string' && c.ko);
  if (crit.length) {
    const list = el('ul', 'hcard-whc-crit');
    list.setAttribute('aria-label', '세계유산이 된 기준');
    for (const c of crit) list.append(el('li', null, c.ko));
    box.append(list);
  }
  return { box, name };
}

/** 이어진 이야기 판: 뒷면 위에 덮는다. 안의 글만 밀어 보고, 판 밖으로 손짓이 새지 않게 막는다 */
function makeStory(card, onClosed) {
  const title = storyTitle(card);
  const panel = el('div', 'hcard-story');
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', `${card.name_ko || ''} ${title}`.trim());
  const head = el('div', 'hcard-story-head');
  head.append(el('div', 'hcard-story-t', title));
  const x = el('button', 'hcard-story-x', '접기');
  x.type = 'button';
  head.append(x);
  const body = el('div', 'hcard-story-body scroll');
  const parts = storyParts(card.story);
  for (const t of parts) body.append(el('p', null, t));
  const why = heritageWhy(card);
  if (why) {
    if (parts.length) body.append(el('h4', 'hcard-story-sub', '세계유산이 된 까닭'));
    body.append(el('p', null, why));
  }
  panel.append(head, body);
  // 판 안의 누르기·밀기는 카드(긁기·뒤집기)와 바깥 상자(넘기기·닫기)로 올라가지 않는다
  for (const type of ['pointerdown', 'pointerup', 'click']) panel.addEventListener(type, (e) => e.stopPropagation());
  let opener = null;
  // Esc는 상자를 닫기 전에 판부터 접는다(문서 단계에서 먼저 받는다)
  const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); } };
  function open(btn) {
    opener = btn || null;
    panel.hidden = false;
    body.scrollTop = 0;
    panel.closest('.hcard')?.classList.add('story-open');
    if (opener) opener.setAttribute('aria-expanded', 'true');
    document.addEventListener('keydown', onKey, true);
    x.focus({ preventScroll: true });
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    panel.closest('.hcard')?.classList.remove('story-open');
    if (opener) opener.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', onKey, true);
    onClosed && onClosed();
  }
  x.addEventListener('click', close);
  return { panel, open, close, get isOpen() { return !panel.hidden; } };
}

/** 받침이 있으면 a, 없으면 b(이/가, 은/는). 괄호 등 한글이 아닌 끝 글자는 앞 한글로 보고, 한글이 없으면 b */
export function josa(word, a, b) {
  const m = String(word || '').match(/[가-힣](?=[^가-힣]*$)/);
  if (!m) return b;
  return (m[0].charCodeAt(0) - 0xac00) % 28 ? a : b;
}
/** 묶음 한 줄 제목: 이 카드들이 왜 모였는지 */
export function groupHead(g, card) {
  const n = card.name_ko || '';
  if (g.key === 'rel') return `${n}${josa(n, '과', '와')} 이어진 일`;
  if (g.key === 'here') {
    if (card.type === 'nation') return '이 땅에서';
    if (card.type === 'place') return '이곳 둘레에서';
    return '그때 가까이에서';
  }
  return g.title || '';
}
/** 칩 이름 아래 작은 말 */
function chipWord(g, r) {
  return r.word || '';
}

/** 앞면 이름 아래 한 줄(종류마다 다름) */
export function metaLine(card) {
  const w = card.when && card.when.text;
  const at = card.where && card.where.text;
  switch (card.type) {
    case 'person': return [card.role, w].filter(Boolean).join(' · ');
    case 'event': return [w, at].filter(Boolean).join(' · ');
    case 'nation': return [card.period || w, card.capital_ko && `수도 ${card.capital_ko}`].filter(Boolean).join(' · ');
    case 'place': return [card.place_text, w || card.fact].filter(Boolean).join(' · ');
    default: return w || '';
  }
}

/** 카드 앞 긴 안내('뒷면의 숨은 말 … 찾으면 색이 돌아와요')를 보여 줄 차례인지. 큰 카드를 연 횟수로 처음 3번만 */
const LONG_HINT_KEY = 'hg-card-hint-n';
const LONG_HINT_TIMES = 3;
function takeLongHint() {
  try {
    const n = Number(localStorage.getItem(LONG_HINT_KEY)) || 0;
    if (n >= LONG_HINT_TIMES) return false;
    localStorage.setItem(LONG_HINT_KEY, String(n + 1));
    return true;
  } catch (e) { return true; }
}
