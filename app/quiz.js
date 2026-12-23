// 퀴즈: 국기·수도·랜드마크·한국사 인물. 세 개 중 하나를 고른다.
// - 오늘의 문제: 날짜로 정해지는 5문제(하루에 한 번, 다 풀면 스티커 하나).
// - 갈래별 10문제: 7개 이상 맞히면 스티커 하나(이번 판에 맞힌 카드 중에서 고른다).
// - 답하면 문제 칸이 제자리에서 뒤집혀 정답이 된다. 누르면 카드 모아보기·지구본과 같은 큰 카드(app/card.js)가 열리고,
//   거기서 이어진 카드로 넘나든다. 나라 카드는 아래에 '옛날에는 어땠을까?' 시대 지도가 붙는다.
//   (카드 합본이 없을 때만 옛 퀴즈 카드 뒷면을 쓴다)
// - 판이 끝나면 '나온 카드 다시 보기'(틀린 카드 먼저)가 큰 단추.
// - 모은 카드는 카드 도감에서 본다. 기억노트(헷갈려요=틀린 문제, 두 번 연달아 맞히면 기억했어요로), 스티커판 3개(app/stickers.js).
// - 문제 고르기는 기억 주기(app/srs.js): 틀린 문제는 곧 다시(같은 판에서도 몇 문제 뒤 한 번 더), 맞힌 문제는 점점 길게 쉬었다가.
// - 순위표·연속 일수는 넣지 않는다(6살용). 기록은 이 기기에만(localStorage 'hg-quiz', v:2).
// - 글은 모두 textContent로만 넣는다.

import { DEV, versioned } from './config.js';
import { checkVersion, preventPageGestures } from './shell.js';
import { quizFromCards } from './quizcards.js';
import { silhouetteSvg } from './nopic.js';
import { loadNationMaps, nationMapOf, nationMapEl } from './nationmap.js';
import { createCardBox } from './cardbox.js';
import { makeLinker } from './cardlinks.js';
import { RELS, josa, coloredIds } from './card.js';
import { bundleOf, bundleUrl } from './bundledata.js';
import { lineIcon, svgEl } from './lineicon.js';
import { initPuzzle } from './puzzle.js';
import { initStickers, stickerNode, stickerBook, confetti } from './stickers.js';
import { normalizeStore, takePending } from './quizstore.js';
import { knownItems, review, planRound, dueCount, dueText, srsKey } from './srs.js';

const $ = (id) => document.getElementById(id);
const KEY = 'hg-quiz';
const STICKERS = ['🦁', '🐯', '🐼', '🦊', '🐳', '🦄', '🐢', '🦉', '🐬', '🦒', '🐘', '🦋', '🚀', '🏰', '🗽', '🗼', '🛕', '🏯', '⛩️', '🗿', '🌋', '🧭', '🛶', '⛵', '🚂', '✈️', '🎈', '🌈', '⭐', '🌍'];
const RM = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const D = { countries: [], landmarks: [], lmFull: new Map(), people: [], eras: [], kEras: [], cards: new Map(), rels: RELS };

// ---------- 기록 ----------
// v1: { stickers:[이모지], daily }  →  v2: 그대로 두고 칸을 더한다(옛 스티커는 '보너스 스티커'로 자유판에서 쓴다).
function loadStore() {
  let s;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
  return normalizeStore(s, Date.now());
}
function saveStore() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* 저장 못 해도 퀴즈는 된다 */ }
  shareWithCardbook();
}
// 카드 도감(cards.html)과 나누는 기록(2026-12-09: 퀴즈 안 '카드 모음'을 카드 도감으로 합침).
// hg-quiz-cards = { got: [퀴즈로 모은 카드 id], pool: { 카드 id: 그 카드를 모으는 퀴즈 갈래 } }
const SHARE_KEY = 'hg-quiz-cards';
function shareWithCardbook() {
  if (!D.countries || !D.countries.length) return;
  const pool = {};
  for (const c of D.countries) if (c.id) pool[c.id] = 'flag';
  for (const l of D.landmarks) { const id = cardIdOf({ kind: 'landmark', id: l.id }); if (id) pool[id] = 'landmark'; }
  for (const x of D.people) if (x.id) pool[x.id] = 'person';
  const got = [];
  for (const k of ['country', 'landmark', 'person']) for (const id of store.cards[k]) { const cid = cardIdOf({ kind: k, id }); if (cid) got.push(cid); }
  try { localStorage.setItem(SHARE_KEY, JSON.stringify({ got, pool })); } catch (e) { /* 그만 */ }
}
let store = loadStore();

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function allStickers() {
  return [
    ...store.picks.map((p) => ({ uid: p.uid, kind: p.kind, id: p.id })),
    ...store.stickers.map((s, i) => ({ uid: `e${i}`, kind: 'emoji', id: s })),
  ];
}
function updateCount() { $('stickerCount').textContent = String(store.picks.length + store.stickers.length); }
function giveEmoji() {
  const s = STICKERS[store.stickers.length % STICKERS.length];
  store.stickers.push(s);
  saveStore();
  updateCount();
  return { uid: `e${store.stickers.length - 1}`, kind: 'emoji', id: s };
}
function givePick(ref) {
  store.seq += 1;
  const p = { uid: `s${store.seq}`, kind: ref.kind, id: ref.id };
  store.picks.push(p);
  saveStore();
  updateCount();
  return p;
}

// 카드 모음·오답노트
function cardRefOf(qkind, id) {
  return { kind: qkind === 'flag' || qkind === 'capital' ? 'country' : qkind, id };
}
function collect(ref) {
  const list = store.cards[ref.kind];
  if (list && !list.includes(ref.id)) list.push(ref.id);
}
function noteResult(qkind, id, right) {
  const i = store.wrong.findIndex((w) => w.kind === qkind && w.id === id);
  if (right) {
    if (i < 0) return;
    const w = store.wrong[i];
    w.rightStreak = (w.rightStreak || 0) + 1;
    if (w.rightStreak >= 2) store.wrong.splice(i, 1); // 두 번 연달아 맞히면 졸업
  } else if (i < 0) {
    store.wrong.push({ kind: qkind, id, wrongCount: 1, rightStreak: 0 });
  } else {
    store.wrong[i].wrongCount = (store.wrong[i].wrongCount || 0) + 1;
    store.wrong[i].rightStreak = 0;
  }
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
const pickOne = (arr, r) => arr[Math.floor(r() * arr.length)];
/** 오답 보기: 같은 대륙에서 먼저 고른다(너무 쉽지 않게). 모자라면 전체에서 채운다. */
function nearOthers(pool, answer, n, key, regionOf, r) {
  const rest = pool.filter((x) => key(x) !== key(answer));
  const same = shuffle(rest.filter((x) => regionOf(x) === regionOf(answer)), r);
  const out = same.slice(0, n);
  if (out.length < n) out.push(...shuffle(rest.filter((x) => !out.includes(x)), r).slice(0, n - out.length));
  return out;
}

// ---------- 그림 ----------
function flagOf(iso) {
  return String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
/** 국기 그림(app/flags/xx.svg). 없으면 이모지 국기 */
function flagNode(iso, cls = '') {
  const box = el('span', `qflag ${cls}`);
  box.setAttribute('aria-hidden', 'true');
  const emoji = () => { box.textContent = flagOf(iso); box.classList.add('emoji'); };
  if (!/^[A-Z]{2}$/.test(iso || '')) { emoji(); return box; }
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  img.addEventListener('error', () => { img.remove(); emoji(); }, { once: true });
  // 세로가 긴 국기(네팔)는 칸 폭에 맞추면 칸 위아래로 튀어나온다(2026-12-09 기억노트).
  // 가로:세로 4:3 틀 높이를 넘지 않게 폭을 줄인다.
  img.addEventListener('load', () => {
    const r = img.naturalHeight / img.naturalWidth;
    if (Number.isFinite(r) && r > 0.75) img.style.width = `${(75 / r).toFixed(1)}%`;
  }, { once: true });
  img.src = versioned(`app/flags/${iso.toLowerCase()}.svg`);
  box.appendChild(img);
  return box;
}
/** 그림 경로 검사: 같은 사이트 안의 상대 경로 그림 파일만 (없으면 null → 이모지로) */
function safePic(s) {
  s = typeof s === 'string' ? s.trim() : '';
  return /^[a-z0-9][\w\-./]*\.(webp|png|jpe?g)$/i.test(s) && !s.includes('..') && !s.includes('//') ? s : null;
}
function personPic(p) { return safePic(p.pic); }
function landmarkPic(l) { return /^[a-z0-9-]+$/.test(l.id || '') ? `app/landmarks/cand/${l.id}.webp` : null; }
function imgNode(src, cls, fallbackText) {
  const box = el('div', cls);
  if (!src) { box.appendChild(el('span', 'qpic-fallback', fallbackText)); return box; }
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  img.addEventListener('error', () => { img.remove(); box.appendChild(el('span', 'qpic-fallback', fallbackText)); }, { once: true });
  img.src = versioned(src);
  box.appendChild(img);
  return box;
}
/** 동그라미 얼굴(people.json face: [가운데 x, 가운데 y, 얼굴 폭], korea.js와 같은 자르기) */
function faceNode(p, cls = '') {
  const box = el('span', `qface ${cls}`);
  box.setAttribute('aria-hidden', 'true');
  const src = personPic(p);
  if (!src) { box.classList.add('nopic'); box.appendChild(silhouetteSvg()); return box; }
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  const f = Array.isArray(p.face) && p.face.length === 3 && p.face.every((v) => Number.isFinite(v) && v > 0 && v < 1) ? p.face : null;
  if (f) {
    const w = 46 / Math.max(f[2], 0.05);
    const cy = f[1] - 0.35 * f[2] * (600 / 804);
    img.className = 'qface-crop';
    img.style.width = `${w}%`;
    img.style.left = `${50 - f[0] * w}%`;
    img.style.top = `${50 - cy * w * (804 / 600)}%`;
  }
  img.addEventListener('error', () => { img.remove(); box.classList.add('nopic'); box.appendChild(silhouetteSvg()); }, { once: true });
  img.src = versioned(src);
  box.appendChild(img);
  return box;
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

// ---------- 자료 찾기 ----------
const countryBy = (iso) => D.countries.find((c) => c.iso === iso) || null;
const landmarkBy = (id) => D.landmarks.find((l) => l.id === id) || null;
const personBy = (id) => D.people.find((p) => p.id === id) || null;
const LM_REGION = { 'east-asia': '아시아', korea: '아시아', 'middle-east': '아시아', europe: '유럽', africa: '아프리카', americas: '아메리카', oceania: '오세아니아' };
function landmarkRegion(l) {
  return countryBy(l.iso)?.region || LM_REGION[D.lmFull.get(l.id)?.region] || null;
}
function refName(ref) {
  if (ref.kind === 'country') return countryBy(ref.id)?.name_ko || '';
  if (ref.kind === 'landmark') return landmarkBy(ref.id)?.name_ko || '';
  if (ref.kind === 'person') return personBy(ref.id)?.name_ko || '';
  return '';
}
function refExists(ref) { return !!refName(ref); }
const kEraBy = (id) => D.kEras.find((e) => e.id === id) || null;

// ---------- 문제 만들기 ----------
// 문제 = { kind, id, card:{kind,id}, ask, answer, options[], optionIsos?, clue? }
const MAKERS = {
  flag(r, id) {
    const a = id ? countryBy(id) : pickOne(D.countries, r);
    if (!a) return null;
    const others = nearOthers(D.countries, a, 2, (c) => c.iso, (c) => c.region, r);
    return { kind: 'flag', id: a.iso, card: cardRefOf('flag', a.iso), ask: '어느 나라 국기일까요?', answer: a.name_ko, options: shuffle([a, ...others], r).map((c) => c.name_ko) };
  },
  capital(r, id) {
    const a = id ? countryBy(id) : pickOne(D.countries, r);
    if (!a) return null;
    const others = nearOthers(D.countries, a, 2, (c) => c.capital_ko, (c) => c.region, r);
    return { kind: 'capital', id: a.iso, card: cardRefOf('capital', a.iso), title: a.name_ko, ask: `${a.name_ko}의 수도는 어디일까요?`, answer: a.capital_ko, options: shuffle([a, ...others], r).map((c) => c.capital_ko) };
  },
  landmark(r, id) {
    const a = id ? landmarkBy(id) : pickOne(D.landmarks, r);
    if (!a) return null;
    const reg = landmarkRegion(a);
    const self = { iso: a.iso, name_ko: a.country_ko, region: reg };
    const others = nearOthers(D.countries, self, 2, (c) => c.iso, (c) => c.region, r);
    const opts = shuffle([self, ...others], r);
    // 이름은 묻는 글에 넣지 않는다(그림이 실마리)
    return { kind: 'landmark', id: a.id, card: cardRefOf('landmark', a.id), ask: '그림 속 이곳은 어느 나라에 있을까요?', answer: a.country_ko, options: opts.map((c) => c.name_ko), optionIsos: opts.map((c) => c.iso) };
  },
  person(r, id) {
    const usable = D.people;
    const a = id ? personBy(id) : pickOne(usable, r);
    if (!a) return null;
    const sameEra = usable.filter((p) => p.era === a.era && p.id !== a.id);
    const pool = sameEra.length >= 2 ? sameEra : usable.filter((p) => p.id !== a.id);
    const others = shuffle(pool, r).slice(0, 2);
    return { kind: 'person', id: a.id, card: cardRefOf('person', a.id), ask: '이 사람은 누구일까요?', clue: maskName(a), answer: a.name_ko, options: shuffle([a, ...others], r).map((p) => p.name_ko) };
  },
};

const MODES = [
  { id: 'flag', name: '국기', icon: '🚩', desc: '국기를 보고 나라 맞히기' },
  { id: 'capital', name: '수도', icon: '🏙️', desc: '나라의 수도 맞히기' },
  { id: 'landmark', name: '랜드마크', icon: '🗼', desc: '그림 속 건물은 어느 나라에?' },
  { id: 'person', name: '한국사 인물', icon: '📜', desc: '얼굴을 보고 인물 맞히기' },
];

/** 갈래마다 낼 수 있는 문제 id 목록 */
function poolsFor(mode) {
  const all = {
    flag: D.countries.map((c) => c.iso),
    capital: D.countries.map((c) => c.iso),
    landmark: D.landmarks.map((l) => l.id),
    person: D.people.map((p) => p.id),
  };
  if (mode === 'mix') return all;
  return all[mode] ? { [mode]: all[mode] } : {};
}

/** 오답노트 항목을 기억 주기 순서로: 때가 된 것·상자 낮은 것 먼저 */
function noteOrder(items) {
  const rec = (w) => store.srs[srsKey(w.kind, w.id)] || { b: 0, due: 0 };
  return items.slice().sort((a, b) => rec(a).due - rec(b).due || rec(a).b - rec(b).b);
}

/** 기억노트 두 칸: 지금 데이터에 없는 카드(빠진 인물 등)는 세지도 내지도 않는다. 기록은 지우지 않는다(데이터가 돌아올 수 있다) */
function noteShaky() { return noteOrder(store.wrong.filter((w) => refExists(cardRefOf(w.kind, w.id)))); }
function noteKnown() { return knownItems(store.srs, store.wrong).filter((x) => MAKERS[x.kind] && refExists(cardRefOf(x.kind, x.id))); }

/** mode: 갈래 id | 'mix' | 'note'(오답노트 항목들). daily면 그날 고른 문제를 적어 두고 다시 쓴다 */
function makeRound(mode, n, seed, daily = false) {
  const r = seed ? rng(seed) : Math.random;
  const now = Date.now();
  const out = [];
  let picks;
  if (mode === 'note') picks = noteShaky().slice(0, n);
  else if (daily && store.dailyPlan && store.dailyPlan.date === today()) picks = store.dailyPlan.items;
  else picks = planRound(store.srs, poolsFor(mode), n * 2, now, r); // 넉넉히 골라 같은 답 겹침을 걸러 낸다
  const seen = new Set();
  for (const p of picks) {
    if (out.length >= n) break;
    const q = MAKERS[p.kind] ? MAKERS[p.kind](r, p.id) : null;
    if (!q) continue;
    const k = `${q.kind}:${q.answer}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(q);
  }
  if (daily && !(store.dailyPlan && store.dailyPlan.date === today())) {
    store.dailyPlan = { date: today(), items: out.map((q) => ({ kind: q.kind, id: q.id })) };
    saveStore();
  }
  return out;
}

// ---------- 화면 도우미 ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function btn(cls, text, onClick, label) {
  const b = el('button', cls, text);
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}
/** 제자리 뒤집기: 반쯤 돌려 감추고 → 내용 바꾸고 → 마저 돌려 보인다 (움직임 줄이기면 엷게 바뀜) */
function flipSwap(node, swap) {
  return new Promise((resolve) => {
    const wait = (cls, next) => {
      let done = false;
      const fin = () => { if (done) return; done = true; next(); };
      node.addEventListener('animationend', fin, { once: true });
      setTimeout(fin, 450);
      node.classList.add(cls);
    };
    wait('q-turn-out', () => {
      swap();
      node.classList.remove('q-turn-out');
      wait('q-turn-in', () => { node.classList.remove('q-turn-in'); resolve(); });
    });
  });
}
function screen(cls) {
  const main = $('main');
  closeOverlay();
  main.textContent = '';
  main.scrollTop = 0;
  main.className = `qmain scroll ${cls || ''}`;
  return main;
}
function backRow(title, onBack, backText = '퀴즈 처음으로') {
  const row = el('div', 'qbar');
  row.append(btn('qback', `‹ ${backText}`, onBack), el('h2', 'qbar-title', title));
  return row;
}

// ---------- 시대 지도(app/regions) ----------
const REG = { index: null, cache: new Map() };
const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i;
function regionListed(iso) { return !!REG.index?.[iso]; }
function bboxCenter(b) {
  if (!Array.isArray(b) || b.length !== 4) return null;
  const [w, so, e, n] = b.map(Number);
  if (![w, so, e, n].every(Number.isFinite) || Math.abs(so) > 90 || Math.abs(n) > 90) return null;
  return { lat: (so + n) / 2, lng: (w + e) / 2 };
}
async function getRegion(iso) {
  if (!/^[A-Z]{2}$/.test(iso || '') || !regionListed(iso)) return null;
  if (REG.cache.has(iso)) return REG.cache.get(iso);
  const p = fetch(versioned(`app/regions/${iso.toLowerCase()}.json`))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || !Array.isArray(j.stops) || !j.stops.length) return null;
      j.stops = j.stops.filter((s) => s && Array.isArray(s.shapes) && Number.isInteger(s.year) && s.year !== 0);
      return j.stops.length ? j : null;
    })
    .catch(() => null);
  REG.cache.set(iso, p);
  return p;
}
function countryCenter(c, reg) {
  const fromBox = reg ? bboxCenter(reg.bbox) : null;
  if (fromBox) return fromBox;
  return Array.isArray(c.center) ? { lat: c.center[0], lng: c.center[1] } : null;
}

/** 나라 카드 뒷면의 시대 지도: 지금 국경(점선) 위에 그때의 나라들 + 슬라이더 */
async function eraMap(c, host) {
  const reg = await getRegion(c.iso);
  if (!reg || !host.isConnected) { host.remove(); return; }
  host.textContent = '';
  host.appendChild(el('p', 'qera-title', '옛날에는 어땠을까?'));
  const svg = svgEl('svg', { viewBox: typeof reg.viewBox === 'string' ? reg.viewBox : '0 0 400 300', class: 'qera-map', role: 'img' });
  svg.appendChild(svgEl('rect', { x: -1000, y: -1000, width: 3000, height: 3000, class: 'qera-sea' }));
  const vb = svg.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) svg.style.aspectRatio = `${vb[2]} / ${vb[3]}`;
  if (typeof reg.land === 'string') svg.appendChild(svgEl('path', { d: reg.land, class: 'qera-land', 'fill-rule': 'evenodd' }));
  const layers = svgEl('g');
  svg.appendChild(layers);
  if (typeof reg.modern === 'string') svg.appendChild(svgEl('path', { d: reg.modern, class: 'qera-modern' }));
  const label = svgEl('text', { class: 'qera-label', 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
  svg.appendChild(label);
  host.appendChild(svg);
  const now = el('p', 'qera-now');
  const note = el('p', 'qera-note');
  const center = countryCenter(c, reg);
  const link = el('a', 'qbtn qera-link', '🌍 지구본에서 크게 보기');
  link.target = '_blank';
  link.rel = 'noopener';
  let cur = null;
  function show(i) {
    const st = reg.stops[i];
    const g = svgEl('g', { class: 'qera-layer' });
    let main = null;
    for (const sh of st.shapes) {
      if (!sh || typeof sh.d !== 'string') continue;
      const fill = typeof sh.color === 'string' && COLOR_RE.test(sh.color.trim()) ? sh.color.trim() : '#c9a86a';
      const path = svgEl('path', { d: sh.d, fill, 'fill-rule': 'evenodd', class: sh.main ? 'qera-shape main' : 'qera-shape' });
      g.appendChild(path);
      if (sh.main && !main) main = { path, name: sh.name_ko };
    }
    if (!main && st.shapes[0]) main = { path: g.firstChild, name: st.shapes[0].name_ko };
    layers.appendChild(g);
    if (cur && !RM()) {
      const old = cur;
      g.style.opacity = '0';
      void g.getBoundingClientRect();
      g.style.opacity = '1';
      old.style.opacity = '0';
      setTimeout(() => old.remove(), 320);
    } else if (cur) cur.remove();
    cur = g;
    label.textContent = main && typeof main.name === 'string' ? main.name : '';
    try {
      const b = main && main.path ? main.path.getBBox() : null;
      if (b && b.width) { label.setAttribute('x', b.x + b.width / 2); label.setAttribute('y', b.y + b.height / 2); }
      else { label.setAttribute('x', vb[0] + vb[2] / 2 || 200); label.setAttribute('y', vb[1] + vb[3] / 2 || 150); }
    } catch (e) { label.setAttribute('x', 200); label.setAttribute('y', 150); }
    svg.setAttribute('aria-label', `${st.label || ''} 무렵의 지도${label.textContent ? `, ${label.textContent}` : ''}`);
    now.textContent = typeof st.label === 'string' ? st.label : `${st.year}년`;
    note.textContent = typeof st.note === 'string' ? st.note : '';
    if (center) link.href = `index.html?year=${st.year}&lat=${center.lat.toFixed(2)}&lng=${center.lng.toFixed(2)}`;
    else link.href = `index.html?year=${st.year}`;
    slider.value = String(i);
    slider.setAttribute('aria-valuetext', now.textContent);
  }
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(reg.stops.length - 1);
  slider.step = '1';
  slider.className = 'qera-slider';
  slider.setAttribute('aria-label', '시대 고르기');
  slider.style.setProperty('--n', String(Math.max(1, reg.stops.length - 1)));
  slider.addEventListener('input', () => show(Number(slider.value)));
  const ticks = el('div', 'qera-ticks');
  reg.stops.forEach((st, i) => {
    const t = btn('qera-tick', '', () => show(i), typeof st.label === 'string' ? st.label : `${st.year}년`);
    ticks.appendChild(t);
  });
  host.append(now, el('div', 'qera-slide', null), note, link);
  host.querySelector('.qera-slide').append(slider, ticks);
  if (reg.stops.length < 2) host.querySelector('.qera-slide').hidden = true;
  show(reg.stops.length - 1);
}

// ---------- 카드(앞면·뒷면) ----------
function cardFront(ref, box) {
  box.className = `qcv-face front k-${ref.kind}`;
  if (ref.kind === 'country') {
    const c = countryBy(ref.id);
    box.append(flagNode(c.iso, 'qcv-flag'), el('h3', 'qcv-name', c.name_ko));
  } else if (ref.kind === 'landmark') {
    const l = landmarkBy(ref.id);
    box.append(imgNode(landmarkPic(l), 'qcv-pic', '🏛️'), el('h3', 'qcv-name', l.name_ko));
    const where = el('p', 'qcv-sub');
    where.append(flagNode(l.iso, 'qflag-sm'), document.createTextNode(` ${l.country_ko}`));
    box.appendChild(where);
  } else {
    const p = personBy(ref.id);
    box.append(imgNode(personPic(p), 'qcv-portrait', '🧑'), el('h3', 'qcv-name', p.name_ko));
    if (p.life) box.appendChild(el('p', 'qcv-sub', p.life));
  }
  box.appendChild(el('p', 'qcv-hint', '눌러서 뒤집기 ↻'));
}
function cardBack(ref, box) {
  box.className = `qcv-face back k-${ref.kind}`;
  if (ref.kind === 'country') {
    const c = countryBy(ref.id);
    const info = el('div', 'qcv-info');
    const head = el('div', 'qcv-head');
    head.append(flagNode(c.iso, 'qflag-sm'), el('h3', 'qcv-title', c.name_ko));
    const chips = el('div', 'qcv-chips');
    chips.append(el('span', 'qchip', `수도 ${c.capital_ko}`), el('span', 'qchip', `${c.region}`));
    info.append(head, chips, el('p', 'qcv-text', c.kid_text || ''));
    const map = el('div', 'qera');
    map.appendChild(el('p', 'qera-loading', ''));
    box.append(info, map);
    box.classList.add('has-map');
    eraMap(c, map).then(() => { if (!map.isConnected && !box.querySelector('.qera')) box.classList.remove('has-map'); });
  } else if (ref.kind === 'landmark') {
    const l = landmarkBy(ref.id);
    const full = D.lmFull.get(l.id) || {};
    const head = el('div', 'qcv-head');
    head.append(imgNode(landmarkPic(l), 'qcv-thumb', '🏛️'), el('h3', 'qcv-title', l.name_ko));
    box.appendChild(head);
    const chips = el('div', 'qcv-chips');
    const where = el('span', 'qchip');
    where.append(flagNode(l.iso, 'qflag-sm'), document.createTextNode(` ${full.place || l.country_ko}`));
    chips.appendChild(where);
    if (full.yearText) chips.appendChild(el('span', 'qchip', `🕰️ ${full.yearText}`));
    box.appendChild(chips);
    if (full.line) box.appendChild(el('p', 'qcv-text', full.line));
    if (full.note && full.note !== full.line) box.appendChild(el('p', 'qcv-text dim', full.note));
    if (full.fact) box.appendChild(el('p', 'qcv-text dim', full.fact));
    const a = el('a', 'qbtn qcv-link', '장소 카드 보기 →');
    a.href = `index.html?card=${encodeURIComponent(`l-${l.id}`)}`;
    a.target = '_blank';
    a.rel = 'noopener';
    box.appendChild(a);
  } else {
    const p = personBy(ref.id);
    const head = el('div', 'qcv-head');
    head.append(faceNode(p, 'qface-md'), el('h3', 'qcv-title', p.name_ko));
    box.appendChild(head);
    const chips = el('div', 'qcv-chips');
    const era = kEraBy(p.era);
    if (era) chips.appendChild(el('span', 'qchip', `${era.name}`));
    if (p.role) chips.appendChild(el('span', 'qchip', p.role));
    if (p.life) chips.appendChild(el('span', 'qchip', p.life));
    box.append(chips, el('p', 'qcv-text', p.kid_text));
    const a = el('a', 'qbtn qcv-link', '이 인물 더 알아보기 →');
    a.href = `index.html?card=${encodeURIComponent(p.id)}`;
    a.target = '_blank'; // 새 탭으로: 퀴즈 판을 잃지 않게
    a.rel = 'noopener';
    box.appendChild(a);
  }
}
/** 카드 합본에 이 문제의 큰 카드가 있나 */
const hasBigCard = (ref) => { const id = cardIdOf(ref); return !!(id && lookupCard(id)); };
/** 정답 칸. 큰 카드가 있으면 누르면 큰 카드가 열리고(open), 없으면 옛 뒷면으로 뒤집힌다(flip) */
function cardView(ref, cls = '') {
  if (!cls.includes('modal') && hasBigCard(ref)) {
    const card = el('div', `qcv ${cls}`);
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `${refName(ref)} 카드 보기`);
    const face = el('div');
    cardFront(ref, face);
    face.querySelector('.qcv-hint').textContent = '눌러서 카드 보기';
    card.appendChild(face);
    const open = () => openCard(ref);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); open(); }
    });
    return { el: card, flip: open, big: true };
  }
  const card = el('div', `qcv ${cls}`);
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  const face = el('div');
  card.appendChild(face);
  let side = 'front';
  let busy = false;
  const name = refName(ref);
  function render() {
    face.textContent = '';
    (side === 'front' ? cardFront : cardBack)(ref, face);
    card.classList.toggle('is-back', side === 'back');
    card.setAttribute('aria-label', side === 'front' ? `${name} 카드 앞면. 눌러서 뒤집기` : `${name} 카드 뒷면. 눌러서 앞면 보기`);
  }
  async function flip() {
    if (busy) return;
    busy = true;
    await flipSwap(card, () => { side = side === 'front' ? 'back' : 'front'; render(); });
    busy = false;
  }
  card.addEventListener('click', (e) => { if (!e.target.closest('a, button, input, .qera')) flip(); });
  card.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); flip(); }
  });
  render();
  return { el: card, flip };
}

// ---------- 겹쳐 뜨는 창 ----------
let overlayEl = null;
function closeOverlay() { if (overlayEl) { overlayEl.remove(); overlayEl = null; } }
function overlay(cls, label) {
  closeOverlay();
  const o = el('div', `qoverlay ${cls}`);
  o.setAttribute('role', 'dialog');
  o.setAttribute('aria-modal', 'true');
  o.setAttribute('aria-label', label);
  const box = el('div', 'qoverlay-box');
  o.appendChild(box);
  o.addEventListener('click', (e) => { if (e.target === o) closeOverlay(); });
  document.body.appendChild(o);
  overlayEl = o;
  return box;
}
/** 퀴즈 문제 카드 → 카드 합본의 카드 id(나라 카드·장소 카드·인물 카드) */
function cardIdOf(ref) {
  if (!ref) return null;
  if (ref.kind === 'country') return countryBy(ref.id)?.id || null;
  if (ref.kind === 'landmark') return landmarkBy(ref.id)?.card || D.lmFull.get(ref.id)?.card || null;
  if (ref.kind === 'person') return personBy(ref.id)?.id || null;
  return null;
}
const quizCardIds = () => new Set([...D.countries.map((c) => c.id), ...D.landmarks.map((l) => l.card), ...D.people.map((p) => p.id)]);
let quizIds = new Set();
/** 큰 카드에서 열어도 되는 카드: 검토된 카드 + 퀴즈에 나오는 카드(국기·수도 문제의 나라는 검토 전이어도 낸다) */
function lookupCard(id) {
  const c = D.cards.get(id);
  return c && (c.reviewed === true || quizIds.has(id)) ? c : null;
}
let cardBox = null;
function ensureCardBox() {
  if (cardBox || !D.cards.size) return cardBox;
  let root = document.getElementById('cardBox');
  if (!root) { root = el('div'); root.id = 'cardBox'; root.hidden = true; document.body.appendChild(root); }
  cardBox = createCardBox(root, {
    lookup: lookupCard,
    rels: () => D.rels,
    linksOf: makeLinker(() => D.cards.values(), { rels: D.rels, visible: (c) => c.reviewed === true }),
    // 그림 없는 카드의 빈 자리: 인물은 실루엣, 나라는 시대 지도 조각(카드 모아보기와 같게)
    placeholder: (c) => (c.type === 'person' ? silhouetteSvg() : c.type === 'nation' && nationMapOf(c.id) ? nationMapEl(c.id, { caption: true }) : null),
    onGlobe: (c) => { location.href = `index.html?view=globe&card=${encodeURIComponent(c.id)}`; },
    onTimeline: (c) => { location.href = bundleUrl(bundleOf(c.id), c.id); },
    onShow: () => {},
    // 나라 카드: 아래에 '옛날에는 어땠을까?' 시대 지도(퀴즈에만 있던 것)
    extra: (c) => {
      if (c.type !== 'nation' || !c.iso) return null;
      const k = countryBy(c.iso);
      if (!k || !REG.index) return null;
      const map = el('div', 'qera qera-box');
      map.appendChild(el('p', 'qera-loading', ''));
      eraMap(k, map);
      return map;
    },
  });
  return cardBox;
}
/** 카드 열기. queue(카드 ref 목록)를 주면 '다음 카드'로 차례로 본다 */
function openCard(ref, queue = null) {
  if (!refExists(ref)) return;
  const id = cardIdOf(ref);
  const box = id && lookupCard(id) && ensureCardBox();
  if (box) {
    closeOverlay();
    const ids = queue ? queue.map(cardIdOf).filter((x) => x && lookupCard(x)) : null;
    box.open(lookupCard(id), ids ? { queue: ids } : {});
    return;
  }
  // 카드 합본이 없을 때(옛 파일로 돌아간 경우): 옛 퀴즈 카드
  const ov = overlay('qcard-modal', `${refName(ref)} 카드`);
  const cv = cardView(ref, 'modal');
  const row = el('div', 'qrow');
  row.append(btn('qbtn ghost', '↻ 뒤집기', cv.flip), btn('qbtn', '닫기', closeOverlay));
  ov.append(cv.el, row);
  cv.el.focus();
}
function confirmBox(text, sub, yes, no, onYes) {
  const box = overlay('qconfirm', text);
  box.append(el('p', 'qconfirm-text', text), el('p', 'qconfirm-sub', sub));
  const row = el('div', 'qrow');
  const keep = btn('qbtn', no, closeOverlay);
  row.append(keep, btn('qbtn ghost', yes, () => { closeOverlay(); onYes(); }));
  box.appendChild(row);
  keep.focus();
}

// ---------- 처음 화면 ----------
function moreBtn(icon, name, sub, fn, label) {
  const b = el('button', 'qmore-btn');
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  const ic = el('span', 'qmore-icon');
  if (typeof icon === 'string') ic.textContent = icon; else ic.appendChild(icon);
  b.append(ic, el('span', 'qmore-name', name), el('span', 'qmore-sub', sub));
  b.addEventListener('click', fn);
  return b;
}
function totalCards() { return D.countries.length + D.landmarks.length + D.people.length; }
/** 갈래 카드 그림: 이모지 대신 그 갈래에서 모을 진짜 카드 그림(국기·건물·얼굴) */
const MODE_ART = { flag: ['KR', 'FR', 'BR'], capital: ['JP'], landmark: 'eiffel-tower', person: 'p-sejong' };
function modeArt(id) {
  const art = el('span', `qmode-art a-${id}`);
  art.setAttribute('aria-hidden', 'true');
  if (id === 'flag') {
    MODE_ART.flag.forEach((iso, k) => art.appendChild(flagNode(iso, `qmode-flag f${k}`)));
  } else if (id === 'capital') {
    art.appendChild(flagNode(MODE_ART.capital[0], 'qmode-flag f1'));
    const pin = svgEl('svg', { viewBox: '0 0 24 32', class: 'qmode-pin' });
    pin.appendChild(svgEl('path', { d: 'M12 1C6 1 1.5 5.4 1.5 11.2 1.5 19 12 31 12 31s10.5-12 10.5-19.8C22.5 5.4 18 1 12 1z' }));
    pin.appendChild(svgEl('circle', { cx: 12, cy: 11, r: 4.2, class: 'qmode-pin-dot' }));
    art.appendChild(pin);
  } else if (id === 'landmark') {
    const l = landmarkBy(MODE_ART.landmark) || D.landmarks[0];
    art.appendChild(imgNode(l ? landmarkPic(l) : null, 'qmode-pic', ''));
  } else {
    const p = personBy(MODE_ART.person) || D.people[0];
    if (p) art.appendChild(faceNode(p, 'qmode-face'));
  }
  return art;
}
/** 갈래마다 모은 카드 수 (국기·수도는 같은 나라 카드) */
function modeGot(id) {
  if (id === 'flag' || id === 'capital') return [store.cards.country.length, D.countries.length];
  if (id === 'landmark') return [store.cards.landmark.length, D.landmarks.length];
  return [store.cards.person.length, D.people.length];
}
/** 글 앞에 아이콘을 붙인 요소 */
function withIcon(tag, cls, name, text, filled = false) {
  const n = el(tag, cls);
  n.append(lineIcon(name, filled), document.createTextNode(text));
  return n;
}
let puzzle = null;
let pzTile = null;
/** 퍼즐 칸의 진행: 조각 수는 바로, 그림 수는 퍼즐 목록을 읽은 뒤 */
function fillPuzzleTile() {
  const b = pzTile;
  if (!b || !puzzle) return;
  const show = (s) => {
    const text = s.total ? `조각 ${s.pieces}개 · 그림 ${s.done}/${s.total}` : `조각 ${s.pieces}개`;
    b.querySelector('.qmode-desc').textContent = text;
    b.setAttribute('aria-label', `퍼즐 그림책: ${text}`);
  };
  show(puzzle.summary());
  puzzle.load().then(() => { if (b.isConnected) show(puzzle.summary()); }, () => {});
}
let homeDay = null; // 첫 화면을 그린 날(밤새 켜 둔 뒤 돌아오면 다시 그린다)
function home() {
  homeDay = today();
  const main = screen('is-home');
  const wrap = el('div', 'qhome');
  pendingPick(wrap);
  const htop = el('div', 'qhero');
  const ht = el('h2', 'qhero-title');
  ht.append(el('span', 'qhero-text', '퀴즈'));
  const logo = document.createElement('img');
  logo.className = 'qhero-logo'; logo.alt = ''; logo.src = versioned('app/home/quiz.webp');
  ht.appendChild(logo);
  htop.appendChild(ht);
  wrap.appendChild(htop);

  // 오늘의 문제: 카드 다섯 장(뒷면)이 오늘 풀 문제. 다 풀면 앞면(별)으로
  const daily = el('section', 'qdaily');
  const done = store.daily === today();
  const fan = el('div', `qdaily-fan${done ? ' done' : ''}`);
  fan.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < 5; k++) { const c = el('span', 'qdaily-card', done ? '' : '?'); if (done) c.appendChild(lineIcon('star', true)); fan.appendChild(c); }
  const dtext = el('div', 'qdaily-text');
  dtext.append(el('h2', 'qdaily-title', done ? '오늘 문제를 다 풀었어요!' : '오늘의 문제 5개'),
    el('p', 'qdaily-sub', done ? '내일 새 문제가 나와요. 아래에서 더 풀어 볼까요?' : '다 풀면 스티커를 하나 받아요.'));
  const dueN = dueCount(store.srs, poolsFor('mix'), Date.now());
  if (dueN) dtext.appendChild(withIcon('p', 'qdaily-due', 'repeat', `다시 볼 때가 된 문제 ${dueN}개가 먼저 나와요.`));
  daily.append(fan, dtext);
  if (!done) daily.appendChild(btn('qbtn big qdaily-go', '시작하기', () => play('mix', 5, `daily-${today()}`, true)));
  wrap.appendChild(daily);

  const grid = el('div', 'qmodes');
  for (const m of MODES) {
    const b = el('button', `qmode m-${m.id}`);
    b.type = 'button';
    const [got, all] = modeGot(m.id);
    const meter = el('span', 'qmode-meter');
    const bar = el('span', 'qmode-bar');
    const fill = el('span', 'qmode-fill');
    fill.style.width = `${all ? Math.round((got / all) * 100) : 0}%`;
    bar.appendChild(fill);
    meter.append(bar, el('span', 'qmode-got', `${got}/${all}`));
    b.append(modeArt(m.id), el('span', 'qmode-name', m.name), el('span', 'qmode-desc', m.desc), meter);
    b.setAttribute('aria-label', `${m.name}: ${m.desc}. 카드 ${all}장 중 ${got}장 모았어요`);
    b.addEventListener('click', () => play(m.id, 10));
    grid.appendChild(b);
  }
  wrap.appendChild(grid);
  wrap.appendChild(el('p', 'qnote', '10문제 중 7개 이상 맞히면 스티커를 하나 골라요.'));

  // 놀이: 퍼즐 그림책(app/puzzle.js). 다음 놀이도 이 칸에 더한다
  if (puzzle) {
    const sec = el('section', 'qplay');
    sec.appendChild(el('h2', 'qsec-title', '놀이'));
    const pg = el('div', 'qmodes');
    const b = el('button', 'qmode m-puzzle');
    b.type = 'button';
    const art = el('span', 'qmode-art');
    art.setAttribute('aria-hidden', 'true');
    art.appendChild(lineIcon('puzzle'));
    b.append(art, el('span', 'qmode-name', '퍼즐 그림책'), el('span', 'qmode-desc'));
    b.addEventListener('click', () => puzzle.open());
    pg.appendChild(b);
    sec.appendChild(pg);
    wrap.appendChild(sec);
    pzTile = b;
    fillPuzzleTile();
  }

  const got = store.cards.country.length + store.cards.landmark.length + store.cards.person.length;
  const shakyN = noteShaky().length;
  const more = el('div', 'qmore');
  more.append(
    // 퀴즈로 모은 카드는 카드 도감에서 본다(퀴즈 안 '카드 모음' 페이지는 카드 도감으로 합침)
    moreBtn(lineIcon('cards'), '카드 도감', `퀴즈로 ${got} / ${totalCards()}장`, () => { location.href = 'cards.html'; }, `카드 도감, 퀴즈로 ${got}장 모았어요`),
    moreBtn(lineIcon('note'), '기억노트', `맞힘 ${noteKnown().length} · 틀림 ${shakyN}`, () => noteBook(), `기억노트, 헷갈리는 문제 ${shakyN}개`),
    moreBtn(lineIcon('star'), '스티커 책', `${store.picks.length + store.stickers.length}개`, stickerBook, '스티커 책'),
  );
  wrap.appendChild(more);
  main.appendChild(wrap);
}

// ---------- 풀기 ----------
function play(mode, n, seed, isDaily = false) {
  const day = today(); // 자정을 넘겨 끝내도 시작한 날의 문제로 적는다
  const qs = makeRound(mode, n, seed, isDaily);
  if (!qs.length) { home(); return; }
  let i = 0;
  let score = 0;
  const rightCards = [];
  const seen = []; // 이번 판에 나온 카드 { kind, id, right } (끝에 '나온 카드 다시 보기')
  const base = qs.length; // 다시 묻는 문제(retry)는 점수에 넣지 않는다
  const need = Math.ceil(base * 0.7);

  function quit() {
    if (i === 0 && !(stage && stage.dataset.answered)) { home(); return; }
    confirmBox('그만할까요?', '그만하면 이번 판 점수는 사라져요. 모은 카드는 남아요.', '그만하기', '계속 풀기', home);
  }
  let stage = null;

  // 위 줄: 이번 판 문제 수(base)만큼 작은 카드 칸. 다시 묻는 문제는 칸을 늘리지 않고 '다시' 표만 단다
  const marks = []; // base 문제마다 true(맞음)/false(틀림)
  function head() {
    const h = el('div', 'qprogress');
    const q = qs[i];
    const pos = Math.min(marks.length, base - 1);
    const qb = btn('qquit', '', quit, '퀴즈 그만하기');
    qb.appendChild(lineIcon('cross'));
    h.append(qb);
    const slots = el('div', 'qdots');
    slots.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < base; k++) {
      const st = k < marks.length ? (marks[k] ? ' done right' : ' done wrong') : (k === marks.length && !q.retry ? ' now' : '');
      const dot = el('span', `qdot${st}`);
      if (k < marks.length) dot.appendChild(lineIcon(marks[k] ? 'check' : 'cross'));
      slots.appendChild(dot);
    }
    h.appendChild(slots);
    h.appendChild(q.retry ? el('span', 'qcount is-retry', '다시 풀기') : el('span', 'qcount', `${pos + 1} / ${base}`));
    return h;
  }

  function questionPic(q) {
    const box = el('div', `qq-pic k-${q.kind}`);
    if (q.kind === 'flag' || q.kind === 'capital') {
      box.appendChild(flagNode(q.id, 'qq-flag'));
      if (q.title) box.appendChild(el('p', 'qq-title', q.title));
    } else if (q.kind === 'landmark') {
      box.appendChild(imgNode(landmarkPic(landmarkBy(q.id)), 'qq-landmark', '🏛️'));
    } else {
      box.appendChild(imgNode(personPic(personBy(q.id)), 'qq-portrait', '🧑'));
    }
    return box;
  }

  function show() {
    const q = qs[i];
    const main = screen('is-play');
    const wrap = el('div', 'qplay');
    wrap.appendChild(head());
    stage = el('section', `qstage k-${q.kind}`);
    // 왼쪽 칸(그림)만 뒤집혀 정답 카드가 된다. 위 줄·보기 칸은 그대로 있다.
    const left = el('div', 'qq-left');
    const pic = questionPic(q);
    // 문제 그림 = 이름을 가린 카드 앞면. 답하면 뒤집혀 이름이 드러난다
    if (q.kind !== 'capital') {
      const tag = el('span', 'qq-name', '?');
      tag.setAttribute('aria-hidden', 'true');
      pic.appendChild(tag);
    }
    left.appendChild(pic);
    const side = el('div', 'qq-side');
    if (q.retry) side.appendChild(withIcon('p', 'qretry', 'repeat', '아까 틀린 문제예요. 다시 풀어 봐요!'));
    const ask = el('h2', 'qask', q.ask);
    side.appendChild(ask);
    const clue = q.clue ? el('p', 'qclue', q.clue) : null;
    if (clue) side.appendChild(clue);
    const opts = el('div', 'qopts');
    const shownAt = performance.now();
    q.options.forEach((o, k) => {
      const b = el('button', 'qopt');
      b.type = 'button';
      b.dataset.v = o;
      if (q.optionIsos) b.appendChild(flagNode(q.optionIsos[k], 'qopt-flag'));
      b.appendChild(el('span', 'qopt-text', o));
      b.appendChild(el('span', 'qopt-mark', ''));
      tapOption(b, () => answer(b, o), shownAt);
      opts.appendChild(b);
    });
    side.appendChild(opts);
    stage.append(left, side);
    wrap.appendChild(stage);
    main.appendChild(wrap);

    function answer(b, o) {
      if (stage.dataset.answered) return;
      stage.dataset.answered = '1';
      const right = o === q.answer;
      if (q.retry) {
        // 같은 판 다시 묻기: 기억 기록은 그대로(10분 뒤 다음 판에서 또 나온다), 맞히면 카드만 모은다
        if (right) collect(q.card);
      } else {
        marks.push(right);
        if (right) { score++; rightCards.push(q.card); collect(q.card); }
        if (!seen.some((x) => x.kind === q.card.kind && x.id === q.card.id)) seen.push({ ...q.card, right });
        noteResult(q.kind, q.id, right);
        review(store.srs, q.kind, q.id, right, Date.now());
        if (!right) {
          // 틀린 문제는 세 문제 뒤(판 끝이면 맨 끝)에 한 번 더. 보기 순서는 새로 섞는다
          const again = MAKERS[q.kind] ? MAKERS[q.kind](Math.random, q.id) : null;
          if (again) { again.retry = true; qs.splice(Math.min(i + 3, qs.length), 0, again); }
        }
      }
      saveStore();
      for (const x of opts.children) {
        x.disabled = true;
        x.classList.remove('pressed');
        const mark = x.querySelector('.qopt-mark');
        if (x.dataset.v === q.answer) { x.classList.add('right'); mark.appendChild(lineIcon('check')); x.setAttribute('aria-label', `${x.dataset.v}, 정답`); }
        else if (x === b) { x.classList.add('wrong'); mark.appendChild(lineIcon('cross')); x.setAttribute('aria-label', `${x.dataset.v}, 틀렸어요`); }
      }
      // 보기 칸: 묻는 글 자리에 결과, 아래에 뒤집기·다음 (뒤집히지 않는다)
      const badge = el('div', `qa-badge ${right ? 'right' : 'wrong'}`);
      badge.setAttribute('role', 'status');
      const bm = el('span', 'qa-mark');
      bm.appendChild(lineIcon(right ? 'check' : 'bulb'));
      if (right) badge.append(bm, el('span', 'qa-text', '맞았어요!'));
      else badge.append(bm, el('span', 'qa-text', `정답은 ${q.answer}${josa(q.answer, '이에요', '예요')}`));
      ask.replaceWith(badge);
      if (clue) clue.remove();
      const cv = cardView(q.card, 'in-stage');
      const last = i + 1 >= qs.length;
      const row = el('div', 'qa-row');
      const flipB = btn('qbtn ghost', cv.big ? '카드 보기' : '뒤집기', cv.flip, cv.big ? `${refName(q.card)} 카드 보기` : '카드 뒤집기');
      flipB.prepend(lineIcon('cards'));
      flipB.disabled = true;
      const next = btn('qbtn big next', last ? '결과 보기 ›' : '다음 ›', () => { i++; if (i < qs.length) show(); else result(); }, last ? '결과 보기' : '다음 문제');
      row.append(flipB, next);
      side.appendChild(row);
      if (right) confetti(stage);
      setTimeout(() => {
        if (!stage.isConnected) return;
        flipSwap(left, () => {
          left.textContent = '';
          left.classList.add('is-card');
          // '정답!' 꽃장식은 옆의 '맞았어요!'와 같은 말이라 뺐다(2026-12-09 다시 디자인)
          left.appendChild(cv.el);
        }).then(() => { flipB.disabled = false; });
      }, right ? 500 : 800);
    }
  }

  function result() {
    const main = screen('is-result');
    const card = el('section', 'qresult');
    // 제목 위 작은 말(결과·오늘의 문제)과 큰 숫자를 빼고, 제목 한 줄이 어떤 판인지까지 말한다(2026-12-09)
    const what = isDaily ? `오늘의 문제 ${base}개` : mode === 'note' ? `헷갈린 문제 ${base}개` : `${base}문제`;
    card.appendChild(el('h2', 'qresult-score', `${what} 중 ${score}개 맞혔어요`));
    const stars = Math.round((score / base) * 5);
    const sr = el('p', 'qstars');
    for (let k = 0; k < 5; k++) { const st = el('span', `qstar${k < stars ? ' on' : ''}`); st.appendChild(lineIcon('star', true)); sr.appendChild(st); }
    sr.setAttribute('aria-label', `별 5개 중 ${stars}개`);
    sr.setAttribute('role', 'img');
    card.appendChild(sr);
    let earn = false;
    if (isDaily && store.daily !== day) { store.daily = day; saveStore(); earn = true; }
    else if (!isDaily && mode !== 'note' && score >= need) earn = true;
    const pickArea = el('div', 'qpick');
    card.appendChild(pickArea);
    const row = el('div', 'qrow');
    if (earn) {
      const uniq = [];
      for (const c of rightCards) if (!uniq.some((u) => u.kind === c.kind && u.id === c.id)) uniq.push(c);
      if (uniq.length) {
        // 앞판에서 못 고른 스티커가 남아 있으면 덮어쓰기 전에 첫 후보를 준다
        const left = takePending(store, refExists);
        if (left) givePick(left);
        const owned = (c) => store.picks.some((p) => p.kind === c.kind && p.id === c.id);
        const fresh = uniq.filter((c) => !owned(c));
        const refs = (fresh.length ? fresh : uniq).slice(0, 10).map((c) => ({ kind: c.kind, id: c.id }));
        store.pending = refs;
        saveStore();
        stickerChoice(pickArea, refs);
      } else {
        const got = giveEmoji();
        pickArea.append(stickerNode(got, 'qsticker-new'), el('p', 'qresult-sub', '보너스 스티커를 받았어요!'));
      }
    } else if (!isDaily && mode !== 'note') {
      pickArea.appendChild(el('p', 'qresult-sub', `${base}문제 중 ${need}개 이상 맞히면 스티커를 받아요. 다시 해 볼까요?`));
    }
    // 나온 카드 다시 보기: 틀린 카드 먼저. 큰 단추는 이것 하나, 나머지는 작게
    const again = [...seen.filter((x) => !x.right), ...seen.filter((x) => x.right)].filter(refExists);
    if (again.length) {
      const sec = el('div', 'qagain');
      sec.appendChild(el('p', 'qagain-t', again.some((x) => !x.right) ? '이번에 나온 카드 · 틀린 카드부터' : '이번에 나온 카드'));
      const strip = el('div', 'qagain-strip');
      for (const x of again) {
        const b = el('button', `qtile qagain-tile${x.right ? '' : ' was-wrong'}`);
        b.type = 'button';
        b.setAttribute('aria-label', `${refName(x)} 카드 보기${x.right ? '' : ', 틀린 문제'}`);
        b.append(tileVisual(x), el('span', 'qtile-name', refName(x)));
        b.addEventListener('click', () => openCard(x, again));
        strip.appendChild(b);
      }
      sec.appendChild(strip);
      card.appendChild(sec);
      const ab = btn('qbtn big', '나온 카드 다시 보기', () => openCard(again[0], again));
      ab.prepend(lineIcon('cards'));
      row.appendChild(ab);
    }
    const small = el('div', 'qrow qrow-small');
    if (!isDaily && mode !== 'note') small.appendChild(btn('qbtn ghost', '한 번 더 풀기', () => play(mode, n)));
    if (mode === 'note' && noteShaky().length) small.appendChild(btn('qbtn ghost', '기억노트 보기', () => noteBook()));
    small.appendChild(btn('qbtn ghost', '퀴즈 처음으로', home));
    card.append(row, small);
    main.appendChild(card);
  }

  show();
}

/** 보기 누르기: 같은 보기에서 눌렀다 떼고(12px 넘게 움직이면 취소), 문제가 뜬 뒤 0.35초 동안은 무시한다.
 *  키보드(Enter/Space)는 click(detail 0)으로 받는다. */
function tapOption(b, onAnswer, shownAt) {
  let down = null;
  const cancel = () => { down = null; b.classList.remove('pressed'); };
  b.addEventListener('pointerdown', (e) => {
    if (b.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (performance.now() - shownAt < 350) return;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY };
    b.classList.add('pressed');
  });
  b.addEventListener('pointermove', (e) => {
    if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 12) cancel();
  });
  b.addEventListener('pointerup', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const r = b.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    const ok = inside && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12;
    cancel();
    if (ok) onAnswer();
  });
  b.addEventListener('pointercancel', cancel);
  b.addEventListener('pointerleave', cancel);
  b.addEventListener('click', (e) => { if (e.detail === 0 && performance.now() - shownAt >= 350) onAnswer(); });
}

/** 못 고르고 나간 스티커가 있으면 host 맨 앞에 고르기 칸을 먼저 보여 준다. */
function pendingPick(host) {
  if (!store.pending) return;
  const refs = store.pending.filter((r) => r && refExists(r));
  if (!refs.length) { store.pending = null; saveStore(); return; }
  const area = el('div', 'qpick');
  stickerChoice(area, refs);
  host.appendChild(area);
}

/** 이번 판에 맞힌 카드 중에서 스티커 하나 고르기 */
function stickerChoice(host, refs) {
  host.appendChild(el('p', 'qpick-title', '스티커를 하나 골라요!'));
  const grid = el('div', 'qpick-grid');
  for (const ref of refs) {
    const st = { kind: ref.kind, id: ref.id };
    const b = el('button', 'qpick-btn');
    b.type = 'button';
    b.setAttribute('aria-label', `${refName(ref)} 스티커 고르기`);
    b.append(stickerNode(st, 'qst-lg'), el('span', 'qpick-name', refName(ref)));
    b.addEventListener('click', () => {
      const got = givePick(ref);
      store.pending = null;
      saveStore();
      host.textContent = '';
      host.append(stickerNode(got, 'qsticker-new'), el('p', 'qresult-sub', `${refName(ref)} 스티커를 받았어요!`),
        btn('qbtn', '스티커판에 붙이러 가기', stickerBook));
    });
    grid.appendChild(b);
  }
  host.appendChild(grid);
}

// ---------- 카드 그림(기억노트 칸) ----------
function tileVisual(ref) {
  if (ref.kind === 'country') return flagNode(ref.id, 'qtile-flag');
  if (ref.kind === 'landmark') return imgNode(landmarkPic(landmarkBy(ref.id)), 'qtile-pic', '🏛️');
  return faceNode(personBy(ref.id), 'qtile-face');
}
// ---------- 기억노트(옛 오답노트) ----------
// 2026-12-09 사용자: 오답노트를 기억노트로. 퀴즈로 푼 문제를 '헷갈려요'(틀린 문제)와 '기억했어요'(맞힌 문제)로 나눠 본다.
// 헷갈려요 = store.wrong(두 번 연달아 맞히면 빠진다, 기록은 예전과 같다). 기억했어요 = 기억 주기 기록 중 맞힌 것(srs.js knownItems).
const KNAME = { flag: '국기', capital: '수도', landmark: '랜드마크', person: '인물' };
function noteBook(tab) {
  const main = screen('is-list');
  const wrap = el('div', 'qlist');
  wrap.appendChild(backRow('기억노트', home));
  const shaky = noteShaky();
  const known = noteKnown();
  const now = Date.now();
  if (tab !== 'shaky' && tab !== 'known') tab = shaky.length || !known.length ? 'shaky' : 'known';
  const tabs = el('div', 'qtabs');
  tabs.setAttribute('role', 'tablist');
  for (const [id, name, n] of [['shaky', '헷갈려요', shaky.length], ['known', '기억했어요', known.length]]) {
    const b = btn(`qtab t-${id}${id === tab ? ' on' : ''}`, `${name} ${n}`, () => noteBook(id));
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', id === tab ? 'true' : 'false');
    tabs.appendChild(b);
  }
  wrap.appendChild(tabs);
  const top = el('div', 'qnote-top');
  const grid = el('div', 'qtiles');
  if (tab === 'shaky') {
    top.appendChild(el('p', 'qnote-lead', shaky.length
      ? `틀린 문제 ${shaky.length}개예요. 두 번 연달아 맞히면 '기억했어요'로 옮겨 가요.`
      : '헷갈리는 문제가 없어요. 틀린 문제가 생기면 여기에 적어 둘게요.'));
    if (shaky.length) top.appendChild(btn('qbtn big', '다시 풀어보기', () => play('note', Math.min(10, shaky.length))));
    for (const w of shaky) {
      const ref = cardRefOf(w.kind, w.id);
      const b = el('button', 'qtile');
      b.type = 'button';
      b.setAttribute('aria-label', `${refName(ref)} 카드 보기, ${KNAME[w.kind]} 문제, 틀린 횟수 ${w.wrongCount}`);
      b.append(tileVisual(ref), el('span', 'qtile-name', refName(ref)), el('span', 'qtile-meta', `${KNAME[w.kind]} · 틀림 ${w.wrongCount}`));
      const dots = el('span', 'qtile-streak');
      for (let k = 0; k < 2; k++) dots.appendChild(el('span', k < (w.rightStreak || 0) ? 'on' : ''));
      b.appendChild(dots);
      const when = dueText(store.srs[srsKey(w.kind, w.id)], now);
      if (when) b.appendChild(el('span', 'qtile-due', when));
      b.addEventListener('click', () => openCard(ref));
      grid.appendChild(b);
    }
  } else {
    top.appendChild(el('p', 'qnote-lead', known.length
      ? `맞힌 문제 ${known.length}개예요. 잊을 때쯤 퀴즈에 다시 나와요.`
      : '아직 맞힌 문제가 없어요. 퀴즈를 풀면 여기에 모여요.'));
    for (const x of known) {
      const ref = cardRefOf(x.kind, x.id);
      const right = Math.max(1, x.rec.n - x.rec.w);
      const b = el('button', 'qtile is-known');
      b.type = 'button';
      b.setAttribute('aria-label', `${refName(ref)} 카드 보기, ${KNAME[x.kind]} 문제, 맞힌 횟수 ${right}`);
      b.append(tileVisual(ref), el('span', 'qtile-name', refName(ref)), el('span', 'qtile-meta', `${KNAME[x.kind]} · 맞힘 ${right}`));
      const when = dueText(x.rec, now);
      if (when) b.appendChild(el('span', 'qtile-due', when));
      b.addEventListener('click', () => openCard(ref));
      grid.appendChild(b);
    }
  }
  wrap.append(top, grid);
  main.appendChild(wrap);
}

// ---------- 시작 ----------
async function boot() {
  initStickers({ D, RM, allStickers, backRow, btn, countryBy, countryCenter, el, faceNode, flagNode, getRegion, home, imgNode, kEraBy, landmarkBy, landmarkPic, moreBtn, openCard, pendingPick, personBy, refExists, refName, saveStore, screen, store });
  checkVersion();
  preventPageGestures();
  updateCount();
  try {
    const getJSON = (u) => fetch(versioned(u)).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
    const [cards, l, eras, ke] = await Promise.all([
      getJSON('data/cards.json').catch(() => null),
      getJSON('content/quiz/landmarks.json'), // 어느 장소를 문제로 낼지(고르기 목록)
      getJSON('content/eras.json').catch(() => []),
      getJSON('content/korea/eras.json').catch(() => ({ eras: [] })),
    ]);
    // 카드 합본에서 나라·장소·인물을 만든다. 합본이 없거나 틀리면 옛 파일
    let q = quizFromCards(cards, l.landmarks);
    if (!q) {
      const [c, p, lf] = await Promise.all([
        getJSON('content/quiz/countries.json'),
        getJSON('content/korea/people.json'),
        getJSON('content/landmarks.json').catch(() => []),
      ]);
      q = { countries: c.countries, landmarks: l.landmarks, people: p, lmFull: new Map((Array.isArray(lf) ? lf : []).filter((x) => x && x.id).map((x) => [x.id, x])) };
    }
    if (cards && Array.isArray(cards.cards)) {
      for (const c of cards.cards) if (c && typeof c.id === 'string' && !D.cards.has(c.id)) D.cards.set(c.id, c);
      if (cards.rels && typeof cards.rels === 'object') D.rels = { ...RELS, ...cards.rels };
      loadNationMaps(versioned).catch(() => {});
    }
    D.countries = q.countries;
    D.landmarks = q.landmarks;
    D.people = q.people.filter((x) => x.reviewed === true && x.kid_text && x.role !== '이야기 속 인물' && x.role !== '모둠' && personPic(x));
    D.lmFull = q.lmFull;
    D.eras = Array.isArray(eras) ? eras.filter((e) => Number.isInteger(e.from) && Number.isInteger(e.to)) : [];
    D.kEras = Array.isArray(ke.eras) ? ke.eras : [];
    quizIds = quizCardIds();
  } catch (e) {
    $('statusText').textContent = '퀴즈를 불러오지 못했어요. 다시 열어 주세요.';
    $('status').hidden = false;
    return;
  }
  // 스티커 단추는 데이터를 다 읽은 뒤에: 빈 데이터로 열면 스티커가 '없는 것'으로 보여 기록에서 지워진다
  $('stickersBtn').addEventListener('click', stickerBook);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && homeDay && homeDay !== today() && $('main').classList.contains('is-home')) home();
  });
  // 시대 지도 목록이 있는지 (없으면 시대 지도 칸은 숨김)
  await fetch(versioned('app/regions/index.json')).then((r) => (r.ok ? r.json() : null)).then((j) => { REG.index = j; }).catch(() => {});
  shareWithCardbook();
  // 퍼즐 그림책: 컬러 카드 3장 = 조각 하나. 밑그림 문제는 이미 읽은 카드(D.cards)로
  puzzle = initPuzzle({
    coloredCount: () => coloredIds().length,
    dataUrl: versioned('data/puzzles.json'),
    cards: () => [...D.cards.values()].filter((c) => c.reviewed === true || DEV),
    onClose: fillPuzzleTile,
  });
  // 카드 도감의 '퀴즈로 모으기'(quiz.html?play=flag|capital|landmark|person): 바로 그 갈래 10문제
  const want = new URLSearchParams(location.search).get('play');
  if (want && MODES.some((m) => m.id === want)) { play(want, 10); return; }
  home();
}

boot();
