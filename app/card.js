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
import { createScratch, fitRect } from './scratch.js';
import { bundleOf } from './bundledata.js';

const STORE = 'hg.cards.v1';
const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소', relic: '유물' };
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
/** 옆 창 카드(cardpeek.js)·카드 도감 무대가 큰 카드와 같은 기록을 쓰게. saveCardState는 도감 무대 긁기와 cardstate.test.mjs가 쓴다 */
export { loadState as loadCardState, saveState as saveCardState };
/** 모음 화면용: 컬러로 만든 카드 id 목록 */
export function coloredIds() {
  return Object.entries(loadAll()).filter(([, s]) => s.colored).map(([id]) => id);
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

/**
 * 카드 하나를 만든다.
 * @param {object} card  CONTRACT 형식 카드
 * @param {object} opts
 *   base: 이미지 경로 앞에 붙일 말(데모 페이지가 app/ 안에 있을 때 '../')
 *   lookup(id): 다른 카드 찾기(문·이어진 카드의 이름)
 *   names: { id: name_ko } lookup이 없을 때 쓰는 이름표
 *   rels: rel 화면 말 표(없으면 RELS)
 *   placeholder(card): 그림 없을 때 넣을 요소(실루엣·아이콘). 없으면 종류 글자.
 *   onOpenCard(id): 열린 문·이어진 카드를 눌렀을 때
 *   linksOf(card): 이어진 카드 묶음 [{key,title,items:[{id,word,type}]}] (app/cardlinks.js)
 *   onTimeline(card): '연표에서 이 때 보기'를 눌렀을 때(해가 적힌 카드만 단추가 생긴다)
 *   카드에 story가 있으면 본문 아래 '이어진 이야기' 단추 → 뒷면 위에 덮는 판(안에서만 밀어 봄)
 *   onCollect(id): 처음 컬러가 되었을 때
 */
/** 투명 바탕 모형 그림(app/landmarks/…)인가. 자르지 않고 가운데에 둔다. 그 밖의 그림은 칸을 꽉 채운다 */
export const cutOut = (im) => !!(im && im.src && im.src.includes('landmarks/'));

/** 카드 앞면 칸에서 그림의 자리(fitRect 옵션). 화면·긁기 덮개·크게 보기가 같이 쓴다. face = 가운데보다 위나 아래를 보여 줄 때의 기준점 */
export function placeOf(im) {
  if (im && im.who) return { fit: 'contain', ay: 1 };
  if (im && im.no_alter) return { fit: 'contain', pad: 0.03 };
  if (cutOut(im)) return { fit: 'contain', pad: 0.04 };
  const f = im && im.face;
  return { fit: 'cover', ax: f ? f[0] : 0.5, ay: f ? Math.min(1, f[1] + 0.1) : 0.5 };
}

export function createCard(card, opts = {}) {
  const longHint = takeLongHint(); // 카드 앞 긴 안내는 처음 몇 장만(아래 takeLongHint)
  const base = opts.base || '';
  const names = opts.names || {};
  const rels = opts.rels || RELS;
  const nameOf = (id) => {
    const c = opts.lookup && opts.lookup(id);
    return (c && c.name_ko) || names[id] || null;
  };
  const st = loadState(card.id);
  const hidden = card.hidden || [];
  const images = (card.images || []).filter((im) => im.main || (im.use || []).includes('gallery'));
  const mainIdx = Math.max(0, images.findIndex((im) => im.main));
  // 원본 그대로 보여야 하는 대표 이미지(공식 캐릭터 등): 흑백·긁기 없이 컬러로.
  // 이때 완료 표현은 '찾았어요' 별 표시(모음에는 똑같이 들어간다).
  const noAlter = !!(images[mainIdx] && images[mainIdx].no_alter);

  const root = el('div', `hcard t-${card.type}${noAlter ? ' no-alter' : ''}`);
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
  const credit = el('div', 'hcard-credit');
  const hint = el('div', 'hcard-hint');
  const zoom = el('button', 'hcard-zoom'); // 표시 겸 키보드용 단추. 손가락은 그림 어디를 눌러도 된다
  zoom.type = 'button';
  zoom.setAttribute('aria-label', '그림 크게 보기');
  zoom.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
  stage.append(zoom, hint);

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
  flipBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6M4 20v-5h5"/></svg><span>뒤집기</span>';

  // 아래 줄: 왼쪽은 작은 그림들(없으면 때·곳), 오른쪽은 뒤집기. 글과 단추가 겹치지 않는다
  const low = el('div', 'hcard-low');
  if (images.length > 1) { front.append(tag, stage, credit, title, meta, low); low.append(thumbs, flipBtn); }
  else { front.append(tag, stage, credit, title, low); low.append(meta, flipBtn); }

  // ----- 대표 이미지 + 긁기 -----
  let shown = mainIdx;

  function showImage(i) {
    shown = i;
    sc.drop();
    view.replaceChildren();
    const im = images[i];
    stage.querySelector('.pic-who')?.remove();
    root.classList.toggle('has-who', !!(im && im.who));
    root.classList.toggle('fit-contain', cutOut(im));
    if (!im || !im.src) {
      // 그림이 없거나(빈 자리) 데모용 자리표시
      const ph = el('div', 'hcard-ph');
      if (im && im.placeholder_text) ph.append(el('span', 'hcard-ph-note', im.placeholder_text));
      // 대신 넣을 그림을 못 받으면(null) 종류 글자: append(null)은 'null' 글자가 된다
      else ph.append((opts.placeholder && opts.placeholder(card)) || el('span', 'hcard-ph-letter', TYPE_KO[card.type]));
      view.append(ph);
      if (i === mainIdx) setupScratch(null);
    } else {
      const img = new Image();
      // no_alter: 자르지도 바꾸지도 않는다(비율 그대로, 남는 자리는 여백)
      img.className = im.no_alter ? 'hcard-img whole' : i === mainIdx ? 'hcard-img' : 'hcard-img later'; // later: 대표가 아닌 그림, 모으기 전엔 흑백(card.css)
      img.alt = im.caption || card.name_ko;
      img.src = base + im.src;
      img.draggable = false;
      const at = placeOf(im);
      if (at.fit === 'cover') img.style.objectPosition = `${at.ax * 100}% ${at.ay * 100}%`;
      view.append(img);
      if (i === mainIdx && !noAlter) setupScratch(img);
      if (im.who) { const who = whoLine(im, card.id, secretWho(card, st)); stage.append(who); fitWho(who, img, view); }
    }
    fillCredit(credit, im, opts.lookup, (id) => opts.onOpenCard && opts.onOpenCard(id, '이 나라 유물'), { short: true });
    for (const [k, b] of [...thumbs.children].entries()) b.classList.toggle('on', k === i);
    updateHint();
  }

  /** 대표 그림 위에 흑백 덮개를 깐다(app/scratch.js). img가 null이면 빈 자리 그림: 긁은 만큼 --ph-color */
  function setupScratch(img) {
    root.classList.toggle('colored', st.colored);
    if (!st.colored) sc.cover(img);
  }

  function canScratch() { return !noAlter && !st.colored && hidden.every((_, i) => st.opened.has(i)) && shown === mainIdx; }

  function paintPlaceholder(t) {
    root.style.setProperty('--ph-color', t.toFixed(2));
  }

  function finishColor() {
    if (st.colored) return;
    if (noAlter) root.classList.add('just-found');
    st.colored = true;
    saveState(card.id, st);
    root.classList.add('colored', 'just-colored');
    paintPlaceholder(1);
    sc.clear();
    setTimeout(() => root.classList.remove('just-colored', 'just-found'), 1600);
    updateHint();
    if (opts.onCollect) opts.onCollect(card.id);
  }

  // 긁기(동전·덮개·긁은 정도)는 app/scratch.js
  const sc = createScratch(stage, view, { place: placeOf(images[mainIdx]), can: canScratch, onProgress: paintPlaceholder, onDone: finishColor });

  // 앞면 그림을 그냥 누르면(긁을 때가 아니면) 크게 본다. 그림이 없는 카드는 뒤집는다
  stage.addEventListener('click', () => {
    if (sc.moved) return;
    if (!canScratch()) {
      if (images[shown] && images[shown].src) openBig();
      else setFlipped(true);
    }
    else { hint.classList.remove('go'); void hint.offsetWidth; hint.classList.add('go'); } // 긁을 때: 안내를 한 번 더 흔든다
  });
  flipBtn.addEventListener('click', () => setFlipped(true));
  for (const t of [title, meta]) t.addEventListener('click', () => setFlipped(true));

  function openBig() {
    const list = images.map((im, i) => ({ im, i })).filter((x) => x.im.src);
    // 그림이 카드 칸에 놓인 모양(잘린 자리). 여닫을 때 그 자리에서 커지고 줄어든다
    const spot = (m) => ({ ...placeOf(m), foot: m.who ? stage.clientHeight - view.clientHeight : 0 });
    showBig({
      items: list.map(({ im: m }) => ({ src: base + m.src, alt: m.caption || card.name_ko, text: creditOf(m), gray: !st.colored && !m.no_alter, place: spot(m), who: m.who && whoLine(m, card.id, secretWho(card, st)) })),
      at: list.findIndex((x) => x.i === shown),
      stage,
      onTurn: (k) => showImage(list[k].i), // 넘겨 본 그림이 카드에도 남아, 닫으면 그 자리로 돌아간다
    });
  }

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
    zoom.hidden = canScratch() || !(images[shown] && images[shown].src);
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
      stage.querySelector('.pic-who')?.dispatchEvent(new Event('found'));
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
  const TO_KO = { event: '사건', person: '인물', nation: '나라', place: '장소', relic: '유물' };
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

  const more = makeMore(card);
  if (more) {
    foot.append(more.hold);
    back.append(more.sheet);
  }
  foot.append(flipBack);

  // 글·문·이어진 카드는 가운데 칸에서 위아래로 밀어 본다(카드 크기는 그대로)
  // scroll: 페이지 손가락 막기(shell.js preventPageGestures)가 이 칸의 밀기는 놓아 준다
  const bbody = el('div', 'hcard-bbody scroll');
  bbody.append(text);
  if (whc) bbody.append(whc.box);
  if (storyBtn) bbody.append(storyBtn);
  bbody.append(allDone, doors, related);
  // 2026-12-23 연표를 카드 모음집으로 바꿈: 이 카드가 든 묶음이 있으면 그 묶음을 연다(없으면 단추 없음)
  const bundle = opts.onTimeline && bundleOf(card.id);
  if (bundle) {
    const tl = el('button', 'hcard-timeline');
    tl.type = 'button';
    tl.innerHTML = '<svg class="hcard-timeline-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7" height="9.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="10.5" width="7" height="9.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 7.5c4 0 7.5-.5 7.5 3M6.5 13.5c0 3.5 3.5 3 7.5 3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
    tl.append(el('span', null, '모음집에서 보기'));
    tl.setAttribute('aria-label', `카드 모음집 '${bundle.name}'에서 보기`);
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
    root.classList.remove('peek-back');
    root.classList.toggle('flipped', on);
    if (!on) updateHint();
  }

  renderDots();
  showImage(mainIdx);
  if (noAlter && !st.colored && hidden.every((_, i) => st.opened.has(i))) finishColor();
  if (!images.length) paintPlaceholder(st.colored ? 1 : 0);
  if (longHint) root.classList.add('peek-back'); // 처음 몇 장은 열릴 때 살짝 돌아 뒷면이 있음을 보인다

  return {
    el: root,
    flip: setFlipped,
    get state() { return { opened: [...st.opened], colored: st.colored }; },
  };
}

/** AI로 만든 그림: 우리가 만든 illustration이고 made.text에 만든 도구가 적힘. 사람이 손으로 그린 illustration은 도구 이름을 쓰지 않는다 */
export const AI_MADE = /Flow|Higgsfield|나노바나나|생성|\bAI\b/i;
export const isAi = (im) => !!im && im.kind === 'illustration' && AI_MADE.test((im.made && im.made.text) || '');

/** 그림 출처 한 줄: 설명 · 만든 때와 만든 이(made.text) · 출처(찍은 이·이용 조건 또는 소장처). AI 그림은 설명 · AI 생성 이미지.
 *  short(카드 앞면, 두 줄까지): 출처는 빼되, 출처를 밝혀야 쓰는 그림(CC BY 계열·공공누리)은 남긴다. 전체는 크게 보기·카드 도감에 */
export function creditOf(im, { short = false } = {}) {
  if (!im) return '';
  if (isAi(im)) return [im.caption, 'AI\u00a0생성\u00a0이미지'].filter(Boolean).join(' · ');
  const holder = im.holder && im.holder !== '미상' ? `${im.holder} 소장` : '';
  let where = im.credit || holder;
  if (/^위키미디어 커먼스/.test(where) && holder) where = holder; // 올린 곳보다 소장처
  let made = (im.made && im.made.text) || '';
  if (made === '미확인' || (where && where.includes(made))) made = '';
  if (im.license) where = where.replace(im.license, im.license.replace(/ /g, '\u00a0')); // 'CC BY 3.0'이 줄 끝에서 갈라지지 않게
  const mustName = /^(CC BY|Attribution|공공누리)/.test(im.license || ''); // 출처를 밝혀야 쓰는 그림. CC0·public-domain만 뺄 수 있다
  return [im.caption, made, short && !mustName ? '' : where].filter(Boolean).join(' · ');
}

/** 크게 볼 크기: W×H 안에 다 들어오는 가장 큰 크기. 작은 그림은 원본의 1.6배까지만(더 키우면 흐리다. 다만 카드 안에서 보던 것보다 작아지지는 않게) */
export function bigSize(nw, nh, W, H, card) {
  const k = Math.min(W / nw, H / nh, Math.max(1.6, Math.min(card.w / nw, card.h / nh)));
  return { w: Math.round(nw * k), h: Math.round(nh * k) };
}

/** 두 손가락으로 얼마까지 커지나: 원본의 2배 크기까지. 적어도 2배, 많아도 4배 */
export const zoomMax = (nw, w) => Math.max(2, Math.min(4, (2 * nw) / w));

/** 커진 그림의 가운데 자리(한 축). 칸(0~room)보다 크면 빈 곳이 생기지 않게 막고, 작으면 제자리(home) */
export const holdIn = (c, size, room, home) => (size > room ? Math.max(room - size / 2, Math.min(size / 2, c)) : Math.max(size / 2, Math.min(room - size / 2, home)));

/** 여럿이 나온 사진 아래의 이름: im.who = 왼쪽부터 [{ id, name, x }] (x는 사진 폭에서의 자리 0~1). secret(w)이면 아직 '?' */
export function whoLine(im, me, secret) {
  const box = el('div', 'pic-who');
  for (const w of im.who) {
    const t = el('span', w.id === me ? 'me' : '');
    t.style.left = `${w.x * 100}%`;
    box.append(t);
  }
  const fill = () => im.who.forEach((w, i) => { box.children[i].textContent = secret(w) ? '?' : w.name; });
  fill();
  box.addEventListener('found', fill);
  return box;
}

/** 이름 줄을 사진이 그려진 폭에 맞춘다(사진은 view 안에 자르지 않고 아래에 붙는다) */
export function fitWho(box, img, view) {
  const lay = () => { if (img.naturalWidth) box.style.width = `${fitRect(img.naturalWidth, img.naturalHeight, view.clientWidth, view.clientHeight, { fit: 'contain' }).w}px`; };
  img.addEventListener('load', lay);
  new ResizeObserver(lay).observe(view);
}

/** 아직 못 찾은 숨은 말의 답인가(이 카드의 이름은 늘 보인다) */
export const secretWho = (card, st) => (w) => !st.colored && w.id !== card.id && (card.hidden || []).some((h, i) => h.to === w.id && !st.opened.has(i));

/** 그림 크게 보기: 카드의 그림이 그 자리에서 커져 화면을 채운다. 누르거나 X·Esc로 닫으면 카드로 돌아간다(커진 그림은 눌러도 닫히지 않는다).
 *  옆으로 밀면 다음 그림. 두 손가락으로 벌리면 커지고, 커진 동안에는 한 손가락으로 움직인다(넘기기는 쉰다) */
export function showBig({ items, at, stage, onTurn }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = el('dialog', 'hbig');
  box.setAttribute('aria-label', '그림 크게 보기');
  box.tabIndex = -1;
  const deck = el('div', 'hbig-deck');
  const x = el('button', 'tt-btn tt-round tt-bare hbig-x');
  x.type = 'button';
  x.setAttribute('aria-label', '카드로 돌아가기');
  x.innerHTML = '<svg class="tt-icon" aria-hidden="true"><use href="/kids-hub/shared/icons.svg#i-close"/></svg>';
  const pages = items.map((it) => {
    const pic = el('div', `hbig-pic${it.gray ? ' gray' : ''}`);
    const img = new Image();
    img.alt = it.alt;
    img.draggable = false;
    img.onload = size;
    img.src = it.src;
    pic.append(img);
    const text = el('p', 'hbig-text', it.text);
    deck.append(pic, text);
    if (it.who) deck.append(it.who);
    return { pic, img, text, who: it.who, w: 0, h: 0, y: 0 };
  });
  const last = items.length - 1;
  const dots = el('div', 'hbig-dots');
  if (last) for (const _ of items) dots.append(el('i'));
  box.append(deck, dots, x);
  document.body.append(box);
  box.showModal();
  box.focus({ focusVisible: false }); // X가 아니라 상자에 초점: 손가락으로 쓸 때 X에 테두리가 생기지 않게
  const openedAt = performance.now(); // 아이가 빠르게 두 번 누르면 둘째 누르기가 바로 닫지 않게: 열린 뒤 0.5초 안의 누르기는 받지 않는다(두 번 누르기는 0.44초 간격까지 나옴)

  let cur = at;  // 앞에 있는 그림
  let pos = at;  // 지금 자리(미는 동안 소수)
  let z = 1;     // 지금 그림이 커진 정도
  let c = { x: 0, y: 0 }; // 커진 그림의 가운데 자리
  let raf = 0;
  let W = 0;
  let H = 0;
  let foot = 0;  // 화면 맨 아래 안전 자리
  function size() {
    W = deck.clientWidth;
    H = deck.clientHeight;
    const pad = getComputedStyle(deck);
    const top = parseFloat(pad.paddingTop);
    foot = parseFloat(pad.paddingBottom);
    const card = { w: stage.offsetWidth, h: stage.offsetHeight };
    for (const p of pages) {
      if (!p.img.naturalWidth) continue;
      const nameH = p.who ? p.who.offsetHeight : 0;
      const room = H - top - foot - dots.offsetHeight - p.text.offsetHeight - nameH;
      Object.assign(p, bigSize(p.img.naturalWidth, p.img.naturalHeight, W, room, card));
      p.y = top + room / 2;
      p.pic.style.borderRadius = p.w >= W - 1 ? '0' : '';
      p.text.style.bottom = `${foot + dots.offsetHeight}px`;
    }
    zoomTo(z, c);
  }
  const max = () => zoomMax(pages[cur].img.naturalWidth, pages[cur].w);
  function zoomTo(k, at2) {
    const p = pages[cur];
    if (!p.w) return;
    z = k;
    // 이름 줄이 있으면 그 위까지만 그림 자리
    const room = p.who && z > 1 ? H - foot - p.who.offsetHeight : H;
    c = { x: holdIn(at2.x, p.w * z, W, W / 2), y: holdIn(at2.y, p.h * z, room, p.y) };
    draw();
  }
  function draw() {
    box.classList.toggle('zoomed', z > 1);
    pages.forEach((p, i) => {
      const k = i === cur ? z : 1;
      const cx = i === cur && z !== 1 ? c.x : W / 2 + (i - pos) * (W + 24);
      const cy = i === cur && z !== 1 ? c.y : p.y;
      // scale은 작게 그려 둔 그림을 늘려 흐려질 수 있다. 크기를 바꿔 원본에서 다시 그리게 한다
      p.pic.style.width = `${p.w * k}px`;
      p.pic.style.height = `${p.h * k}px`;
      p.pic.style.transform = `translate(${cx - (p.w * k) / 2}px, ${cy - (p.h * k) / 2}px)`;
      p.text.style.opacity = String(Math.max(0, 1 - 3 * Math.abs(i - pos)));
      if (p.who) {
        // 이름은 사진 바로 아래에서 사람을 따라 옆으로 움직이고, 사진이 화면보다 커지면 화면 아래에 머문다
        const top = Math.min(cy + (p.h * k) / 2, H - foot - p.who.offsetHeight);
        p.who.style.width = `${p.w * k}px`;
        p.who.style.transform = `translate(${cx - (p.w * k) / 2}px, ${top}px)`;
      }
      p.pic.setAttribute('aria-hidden', String(i !== cur));
      p.text.setAttribute('aria-hidden', String(i !== cur));
      if (dots.children[i]) dots.children[i].classList.toggle('on', i === cur);
    });
  }
  /** t 0→1 동안 f(부드러운 t)를 부른다 */
  function run(ms, f) {
    cancelAnimationFrame(raf);
    const t0 = performance.now();
    const step = (now) => {
      const t = still ? 1 : Math.min(1, Math.max(0, now - t0) / ms);
      f(1 - (1 - t) ** 3);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function turn(k) {
    cur = Math.max(0, Math.min(last, k));
    const from = pos;
    run(320, (t) => { pos = from + (cur - from) * t; draw(); });
  }
  function glide(k, to) {
    const z0 = z;
    const c0 = z0 === 1 ? { x: W / 2, y: pages[cur].y } : c;
    run(240, (t) => zoomTo(t === 1 ? k : z0 + (k - z0) * t, { x: c0.x + (to.x - c0.x) * t, y: c0.y + (to.y - c0.y) * t }));
  }
  /** 화면의 점 m이 그 자리에 머물게 k배로 키울 때의 가운데 */
  const around = (m, k, z0, c0) => ({ x: m.x - ((m.x - c0.x) * k) / z0, y: m.y - ((m.y - c0.y) * k) / z0 });
  const center = () => (z === 1 ? { x: W / 2, y: pages[cur].y } : c);
  const ro = new ResizeObserver(size);
  ro.observe(deck);
  size();

  // 손가락 하나: 처음 크기에서는 넘기기, 커졌으면 움직이기. 둘: 키우고 줄이기
  const fingers = new Map();
  let drag = null;  // { x, y, pos, c, t }
  let pinch = null; // { d, m, z, c }
  let moved = false;
  const grab = (p) => { drag = { x: p.x, y: p.y, pos, c: center(), t: performance.now() }; };
  box.addEventListener('pointerdown', (e) => {
    if (fingers.size === 0) moved = false; // X인지 보기 전에 지운다: 민 뒤 X 첫 누름이 '민 것'으로 먹히지 않게
    if (e.target.closest('.hbig-x') || fingers.size === 2) return;
    cancelAnimationFrame(raf);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) { grab(fingers.get(e.pointerId)); return; }
    // 둘째 손가락: 넘기던 중이면 가까운 그림에 세우고 확대로
    const [a, b] = [...fingers.values()];
    pos = cur;
    drag = null;
    moved = true;
    for (const id of fingers.keys()) box.setPointerCapture(id);
    pinch = { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, z, c: center() };
    draw();
  });
  box.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    if (pinch) {
      const [a, b] = [...fingers.values()];
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const k = Math.max(0.85, Math.min(max() * 1.1, (pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d)); // 끝에서 조금 더 갔다가 놓으면 돌아온다
      const to = around(pinch.m, k, pinch.z, pinch.c);
      zoomTo(k, { x: to.x + m.x - pinch.m.x, y: to.y + m.y - pinch.m.y });
      return;
    }
    if (!drag) return;
    const dx = f.x - drag.x;
    const dy = f.y - drag.y;
    if (!moved && Math.hypot(dx, z !== 1 ? dy : 0) < 8) return;
    if (!moved) box.setPointerCapture(e.pointerId);
    moved = true;
    if (z !== 1) { zoomTo(z, { x: drag.c.x + dx, y: drag.c.y + dy }); return; }
    if (!last) return;
    // 넘기기: 손가락을 따라 넘어가고, 놓으면 가까운 그림으로. 처음·마지막에서 더 밀면 조금 따라오다 돌아간다
    let p = drag.pos - dx / (W + 24);
    if (p < 0) p *= 0.15; else if (p > last) p = last + (p - last) * 0.15;
    pos = p;
    draw();
  });
  const drop = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (pinch) {
      pinch = null;
      if (z < 1.05) glide(1, { x: W / 2, y: pages[cur].y });
      else if (z > max()) glide(max(), around({ x: W / 2, y: H / 2 }, max(), z, c));
      const [f] = fingers.values(); // 남은 손가락으로 이어서 움직인다
      if (f && z >= 1.05) grab(f);
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const quick = Math.abs(dx) > 30 && performance.now() - drag.t < 300;
    drag = null;
    if (z !== 1 && z < 1.05) glide(1, { x: W / 2, y: pages[cur].y }); // 제자리로 돌아오던 중에 손을 댔으면 마저 돌아간다
    if (z === 1) turn(quick && e.type === 'pointerup' ? cur - Math.sign(dx) : Math.abs(pos - cur) > 0.15 ? cur + Math.sign(pos - cur) : cur);
  };
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);

  /** 카드 안 그림 자리에서 본 모양(잘린 만큼 clip) */
  function fromCard(img, how) {
    const s = stage.getBoundingClientRect();
    const b = img.getBoundingClientRect();
    if (!b.width || !s.width) return null;
    const f = fitRect(img.naturalWidth, img.naturalHeight, s.width, s.height - (how.foot || 0), how);
    const k = f.w / b.width;
    const cut = (v) => `${Math.max(0, v / k)}px`;
    return {
      transform: `translate(${s.left + f.x - b.left}px, ${s.top + f.y - b.top}px) scale(${k})`,
      clipPath: `inset(${cut(-f.y)} ${cut(f.x + f.w - s.width)} ${cut(f.y + f.h - s.height)} ${cut(-f.x)} round ${14 / k}px)`,
    };
  }
  const flat = { transform: 'none', clipPath: 'inset(0 round 0px)' };
  const move = { duration: still ? 1 : 340, easing: 'cubic-bezier(.16, 1, .3, 1)' };
  const first = pages[at].img;
  const go = () => {
    size();
    const f = fromCard(first, items[at].place);
    if (f) first.animate([f, flat], move);
    box.classList.add('on');
  };
  if (first.complete) go(); else first.addEventListener('load', go, { once: true });

  let closing = false;
  function close() {
    if (closing) return;
    closing = true;
    cancelAnimationFrame(raf);
    const { img } = pages[cur];
    const was = img.getBoundingClientRect(); // 커진 채로 닫아도 보던 자리에서 줄어든다
    pos = cur;
    z = 1;
    draw();
    if (cur !== at) onTurn(cur);
    box.classList.remove('on');
    const b = img.getBoundingClientRect();
    const f = fromCard(img, items[cur].place);
    const a = f ? img.animate([{ ...flat, transform: `translate(${was.left - b.left}px, ${was.top - b.top}px) scale(${was.width / b.width})` }, f], { ...move, duration: still ? 1 : 240, fill: 'forwards' })
      : box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still ? 1 : 200, fill: 'forwards' });
    const end = () => { ro.disconnect(); document.removeEventListener('keydown', onKey, true); box.remove(); };
    a.finished.then(end, end);
  }
  // Esc는 카드 상자를 닫기 전에 크게 보기부터 닫는다
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); }
    if (z === 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); turn(cur + (e.key === 'ArrowRight' ? 1 : -1)); }
  };
  document.addEventListener('keydown', onKey, true);
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  // 커진 그림은 눌러도 닫지 않는다: 움직이려고 댄 손가락에 닫히지 않게
  box.addEventListener('click', (e) => {
    if (e.target.closest('.hbig-x')) { close(); return; }
    if (performance.now() - openedAt < 500) return;
    if (moved) { moved = false; return; } // 민 것은 누른 것이 아니다
    if (z < 1.05 || !pages[cur].pic.contains(e.target)) close();
  });
}

/** 그림 설명 줄을 채운다. 그림 속 유물에 카드가 있으면(images[].card) 설명이 그 카드로 가는 단추가 된다 */
export function fillCredit(box, im, lookup, onOpen, opts) {
  const text = creditOf(im, opts);
  box.replaceChildren(text);
  if (!im || !im.card || !lookup || !lookup(im.card)) return;
  const b = el('button', 'relic-link', im.caption);
  b.type = 'button';
  b.setAttribute('aria-label', `${im.caption} 유물 카드 보기`);
  b.addEventListener('click', () => onOpen(im.card));
  box.replaceChildren(b, text.slice(im.caption.length));
}

/** '어른과 함께 더 보기': 길게 누르면(어른 확인) 바깥 링크 판이 열린다. 링크가 없으면 null. 큰 카드 뒷면·카드 도감 이야기 */
export function makeMore(card) {
  const more = card.more || [];
  const sources = card.sources || [];
  if (!more.length && !sources.length) return null;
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
  return { hold, sheet };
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
    case 'person': return /속 인물$/.test(w || '') ? w : [...new Set([card.role, w].filter(Boolean))].join(' · '); // 이야기 속 인물(심청, 이수일과 심순애)은 때 칸 하나만
    case 'relic':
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
