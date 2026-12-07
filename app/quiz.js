// 퀴즈: 국기·수도·랜드마크·한국사 인물. 세 개 중 하나를 고른다.
// - 오늘의 문제: 날짜로 정해지는 5문제(하루에 한 번, 다 풀면 스티커 하나).
// - 갈래별 10문제: 7개 넘게 맞히면 스티커 하나.
// - 순위표·연속 일수는 넣지 않는다(6살용). 기록은 이 기기에만(localStorage).
// - 글은 모두 textContent로만 넣는다.

import { versioned } from './config.js';
import { checkVersion, preventPageGestures } from './shell.js';

const $ = (id) => document.getElementById(id);
const KEY = 'hg-quiz';
const STICKERS = ['🦁', '🐯', '🐼', '🦊', '🐳', '🦄', '🐢', '🦉', '🐬', '🦒', '🐘', '🦋', '🚀', '🏰', '🗽', '🗼', '🛕', '🏯', '⛩️', '🗿', '🌋', '🧭', '🛶', '⛵', '🚂', '✈️', '🎈', '🌈', '⭐', '🌍'];

const D = { countries: [], names: {}, landmarks: [], people: [] };

// ---------- 기록 ----------
function loadStore() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}
function saveStore(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 저장 못 해도 퀴즈는 된다 */ }
}
let store = loadStore();
store.stickers = store.stickers || [];
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function giveSticker() {
  const s = STICKERS[store.stickers.length % STICKERS.length];
  store.stickers.push(s);
  saveStore(store);
  $('stickerCount').textContent = String(store.stickers.length);
  return s;
}

// ---------- 무작위 ----------
function rng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, r = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function pickOthers(pool, answer, n, key, r) {
  return shuffle(pool.filter((x) => key(x) !== key(answer)), r).slice(0, n);
}

// ---------- 문제 만들기 ----------
function flagOf(iso) {
  return String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const MAKERS = {
  flag(r) {
    const a = D.countries[Math.floor(r() * D.countries.length)];
    const others = pickOthers(D.countries, a, 2, (c) => c.iso, r);
    return { kind: 'flag', big: flagOf(a.iso), ask: '어느 나라 국기일까요?', answer: a.name_ko, options: shuffle([a, ...others], r).map((c) => c.name_ko), after: `${a.name_ko}의 수도는 ${a.capital_ko}${josa(a.capital_ko, '이에요', '예요')}.` };
  },
  capital(r) {
    const a = D.countries[Math.floor(r() * D.countries.length)];
    const others = pickOthers(D.countries, a, 2, (c) => c.capital_ko, r);
    return { kind: 'capital', big: flagOf(a.iso), ask: `${a.name_ko}의 수도는 어디일까요?`, answer: a.capital_ko, options: shuffle([a, ...others], r).map((c) => c.capital_ko), after: null };
  },
  landmark(r) {
    const a = D.landmarks[Math.floor(r() * D.landmarks.length)];
    const pool = D.countries.map((c) => ({ iso: c.iso, name: c.name_ko }));
    const others = shuffle(pool.filter((c) => c.iso !== a.iso), r).slice(0, 2);
    const opts = shuffle([{ iso: a.iso, name: a.country_ko }, ...others], r);
    return { kind: 'landmark', big: '🏛️', img: landmarkPic(a), bigText: a.name_ko, ask: `${a.name_ko}${josa(a.name_ko, '은', '는')} 어느 나라에 있을까요?`, answer: a.country_ko, options: opts.map((c) => c.name), optionFlags: opts.map((c) => flagOf(c.iso)), after: null };
  },
  person(r) {
    const usable = D.people.filter((p) => p.kid_text && p.role !== '이야기 속 인물' && p.role !== '모둠' && personPic(p));
    const a = usable[Math.floor(r() * usable.length)];
    const sameEra = usable.filter((p) => p.era === a.era && p.id !== a.id);
    const pool = sameEra.length >= 2 ? sameEra : usable.filter((p) => p.id !== a.id);
    const others = shuffle(pool, r).slice(0, 2);
    return { kind: 'person', big: '🧑‍🏫', img: personPic(a), bigText: maskName(a), ask: '이 사람은 누구일까요?', answer: a.name_ko, options: shuffle([a, ...others], r).map((p) => p.name_ko), after: null, personId: a.id };
  },
};

/** 그림 경로 검사: 같은 사이트 안의 상대 경로 그림 파일만 (없으면 null → 이모지로) */
function safePic(s) {
  s = typeof s === 'string' ? s.trim() : '';
  return /^[a-z0-9][\w\-./]*\.(webp|png|jpe?g)$/i.test(s) && !s.includes('..') && !s.includes('//') ? s : null;
}
/** 인물 그림 (한국사 탭과 같은 그림) */
function personPic(p) { return safePic(p.pic); }
/** 랜드마크 그림 (랜드마크 탭 카드와 같은 장난감 모형 그림) */
function landmarkPic(l) { return /^[a-z0-9-]+$/.test(l.id || '') ? `app/landmarks/cand/${l.id}.webp` : null; }

/** 받침이 있으면 a, 없으면 b (괄호 등 한글이 아닌 끝 글자는 앞 한글로 본다) */
function josa(word, a, b) {
  const m = word.match(/[가-힣](?=[^가-힣]*$)/);
  if (!m) return b;
  return (m[0].charCodeAt(0) - 0xac00) % 28 ? a : b;
}

/** 설명 글에서 이름을 ○○로 가린다(이름 낱말과 한자, '대왕'·'선생님' 같은 꼬리 앞 이름까지) */
function maskName(p) {
  let t = p.kid_text.split(/(?<=[.!?요])\s+/).slice(0, 2).join(' ');
  const parts = new Set([p.name_ko, ...p.name_ko.split(/\s+/)].filter((w) => w.length >= 2 && !/^(대왕|여왕|선생|대사|장군)$/.test(w)));
  if (p.hanja) parts.add(p.hanja);
  for (const w of [...parts].sort((x, y) => y.length - x.length)) t = t.split(w).join('○○');
  // '○○는/○○은' 같은 조사가 받침 여부로 답을 흘리지 않게 바꾼다
  t = t.replace(/○○(?:\s*(?:선생님|대왕|임금|장군|대사|스님))?(은|는)/g, '이 사람은')
    .replace(/○○(?:\s*(?:선생님|대왕|임금|장군|대사|스님))?(이|가)(?=\s)/g, '이 사람이')
    .replace(/○○(?:\s*(?:선생님|대왕|임금|장군|대사|스님))?(을|를)/g, '이 사람을');
  return t;
}

const MODES = [
  { id: 'flag', name: '국기', icon: '🚩', desc: '국기를 보고 나라 맞히기' },
  { id: 'capital', name: '수도', icon: '🏙️', desc: '나라의 수도 맞히기' },
  { id: 'landmark', name: '랜드마크', icon: '🗼', desc: '유명한 건물은 어느 나라에?' },
  { id: 'person', name: '한국사 인물', icon: '📜', desc: '설명을 읽고 인물 맞히기' },
];

function makeRound(mode, n, seed) {
  const r = seed ? rng(seed) : Math.random;
  const out = [];
  const seen = new Set();
  for (let tries = 0; out.length < n && tries < n * 20; tries++) {
    const kind = mode === 'mix' ? MODES[Math.floor(r() * MODES.length)].id : mode;
    const q = MAKERS[kind](r);
    const k = `${q.kind}:${q.answer}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(q);
  }
  return out;
}

// ---------- 화면 ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function btn(cls, text, onClick) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function home() {
  const main = $('main');
  main.textContent = '';
  const daily = el('section', 'qdaily');
  const done = store.daily === today();
  daily.append(el('p', 'qkicker', '오늘의 문제'), el('h2', 'qdaily-title', done ? '오늘 문제를 다 풀었어요! ⭐' : '오늘의 문제 5개'));
  daily.appendChild(el('p', 'qdaily-sub', done ? '내일 새 문제가 나와요. 아래에서 더 풀어 볼까요?' : '다 풀면 스티커를 하나 받아요.'));
  if (!done) daily.appendChild(btn('qbig', '시작하기', () => play('mix', 5, `daily-${today()}`, true)));
  main.appendChild(daily);
  const grid = el('div', 'qmodes');
  for (const m of MODES) {
    const b = el('button', 'qmode');
    b.type = 'button';
    b.append(el('span', 'qmode-icon', m.icon), el('span', 'qmode-name', m.name), el('span', 'qmode-desc', m.desc));
    b.addEventListener('click', () => play(m.id, 10));
    grid.appendChild(b);
  }
  main.appendChild(grid);
  main.appendChild(el('p', 'qnote', '10문제 중 7개 넘게 맞히면 스티커를 받아요.'));
}

function play(mode, n, seed, isDaily = false) {
  const qs = makeRound(mode, n, seed);
  let i = 0;
  let score = 0;
  const main = $('main');

  function show() {
    const q = qs[i];
    main.textContent = '';
    main.scrollTop = 0;
    const head = el('div', 'qprogress');
    head.append(btn('qquit', '그만하기', home), el('span', 'qcount', `${i + 1} / ${qs.length}`));
    const dots = el('div', 'qdots');
    qs.forEach((_, k) => dots.appendChild(el('span', `qdot${k < i ? ' done' : ''}${k === i ? ' now' : ''}`)));
    head.appendChild(dots);
    main.appendChild(head);
    const card = el('section', `qcard k-${q.kind}`);
    if (q.img) {
      // 그림을 못 불러오면 원래 이모지로 바꾼다
      const fig = el('div', `qpic qpic-${q.kind}`);
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.draggable = false;
      img.addEventListener('error', () => fig.replaceWith(el('div', 'qbig-icon small', q.big)), { once: true });
      img.src = versioned(q.img);
      fig.appendChild(img);
      card.appendChild(fig);
    } else {
      card.appendChild(el('div', q.bigText ? 'qbig-icon small' : 'qbig-icon', q.big));
    }
    if (q.bigText) card.appendChild(el('p', q.kind === 'person' ? 'qclue' : 'qbig-text', q.bigText));
    card.appendChild(el('h2', 'qask', q.ask));
    const opts = el('div', 'qopts');
    q.options.forEach((o, k) => {
      const b = el('button', 'qopt');
      b.type = 'button';
      if (q.optionFlags) b.appendChild(el('span', 'qopt-flag', q.optionFlags[k]));
      b.appendChild(el('span', null, o));
      b.addEventListener('click', () => answer(b, o));
      opts.appendChild(b);
    });
    card.appendChild(opts);
    const fb = el('div', 'qfeedback');
    fb.hidden = true;
    card.appendChild(fb);
    main.appendChild(card);

    function answer(b, o) {
      const right = o === q.answer;
      if (right) score++;
      for (const x of opts.children) {
        x.disabled = true;
        const t = x.lastChild.textContent;
        if (t === q.answer) x.classList.add('right');
        else if (x === b) x.classList.add('wrong');
      }
      fb.hidden = false;
      fb.appendChild(el('p', 'qfb-main', right ? '맞았어요! 🎉' : `아쉬워요. 정답은 ${q.answer}${josa(q.answer, '이에요', '예요')}.`));
      if (q.after) fb.appendChild(el('p', 'qfb-sub', q.after));
      if (q.personId) {
        const a = el('a', 'qfb-link', '이 인물 더 알아보기 →');
        a.href = `korea.html?tab=people&p=${encodeURIComponent(q.personId)}`;
        fb.appendChild(a);
      }
      fb.appendChild(btn('qbig', i + 1 < qs.length ? '다음 문제' : '결과 보기', () => { i++; if (i < qs.length) show(); else result(); }));
    }
  }

  function result() {
    main.textContent = '';
    const card = el('section', 'qresult');
    card.appendChild(el('p', 'qkicker', isDaily ? '오늘의 문제' : '결과'));
    card.appendChild(el('h2', 'qresult-score', `${qs.length}문제 중 ${score}개 맞혔어요`));
    card.appendChild(el('p', 'qstars', '⭐'.repeat(Math.round((score / qs.length) * 5)) || '🌱'));
    let got = null;
    if (isDaily && store.daily !== today()) { store.daily = today(); saveStore(store); got = giveSticker(); }
    else if (!isDaily && score >= 7) got = giveSticker();
    if (got) {
      card.appendChild(el('div', 'qsticker-new', got));
      card.appendChild(el('p', 'qresult-sub', '스티커를 받았어요!'));
    } else if (!isDaily) {
      card.appendChild(el('p', 'qresult-sub', '7개 넘게 맞히면 스티커를 받아요. 다시 해 볼까요?'));
    }
    const row = el('div', 'qrow');
    if (!isDaily) row.appendChild(btn('qbig', '한 번 더', () => play(mode, n)));
    row.appendChild(btn('qbig ghost', '처음으로', home));
    card.appendChild(row);
    main.appendChild(card);
  }

  show();
}

function stickerBook() {
  const main = $('main');
  main.textContent = '';
  const card = el('section', 'qresult');
  card.appendChild(el('h2', 'qresult-score', `모은 스티커 ${store.stickers.length}개`));
  const grid = el('div', 'qbook');
  for (const s of store.stickers) grid.appendChild(el('span', 'qbook-item', s));
  if (!store.stickers.length) grid.appendChild(el('p', 'qresult-sub', '아직 없어요. 퀴즈를 풀어 모아 봐요!'));
  card.appendChild(grid);
  card.appendChild(btn('qbig ghost', '처음으로', home));
  main.appendChild(card);
}

async function boot() {
  checkVersion();
  preventPageGestures();
  $('stickerCount').textContent = String(store.stickers.length);
  $('stickersBtn').addEventListener('click', stickerBook);
  try {
    const [c, l, p] = await Promise.all([
      fetch(versioned('content/quiz/countries.json')).then((r) => r.json()),
      fetch(versioned('content/quiz/landmarks.json')).then((r) => r.json()),
      fetch(versioned('content/korea/people.json')).then((r) => r.json()),
    ]);
    D.countries = c.countries;
    D.landmarks = l.landmarks;
    D.people = p.filter((x) => x.reviewed === true);
  } catch (e) {
    $('statusText').textContent = '퀴즈를 불러오지 못했어요. 다시 열어 주세요.';
    $('status').hidden = false;
    return;
  }
  home();
}

boot();
