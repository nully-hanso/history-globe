// 우리나라 역사 페이지: 시대별 한반도 지도(영토 + 사건 번호 핀) + 인물(무대 + 목록).
// - 인물은 지도에 찍지 않는다(한 곳에 묶이지 않고, 출생지도 불확실한 경우가 많아서). 사건과 서로 이어 준다.
// - 글은 모두 textContent로만 넣는다. 공개(reviewed:true)된 것만 보인다(?dev=1이면 모두).
// - 주소: ?era=goryeo | ?year=1446 | ?p=p-sejong | ?e=e-hunminjeongeum-1446 (값은 모두 검사)

import { versioned, DEV } from './config.js';
import { formatYear, addYears, toIndex } from './years.js';
import { normalizeMore, normalizeSources, makeLongPressLink } from './panel.js';
import { checkVersion, preventPageGestures, enableDragScroll } from './shell.js';
import { colorFor, rgba, strokeOf } from './colors.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);

const D = { eras: [], people: [], events: [], desc: new Map(), terr: [], views: {} };
const S = { tab: 'map', era: null, peopleAll: false, year: 0, sel: null, back: [], songOnly: false };

// ---------- 불러오기 ----------
async function getJSON(url, fallback) {
  try {
    const r = await fetch(versioned(url));
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    if (fallback !== undefined) return fallback;
    throw e;
  }
}

const shown = (x) => x && (x.reviewed === true || DEV);

async function load() {
  const [eras, people, kev, gev, desc, terr, views] = await Promise.all([
    getJSON('content/korea/eras.json'),
    getJSON('content/korea/people.json', []),
    getJSON('content/korea/events.json', []),
    getJSON('content/events.json', []),
    getJSON('content/descriptions.json', []),
    getJSON('data/korea/page/territories.json'),
    getJSON('data/korea/page/views.json'),
  ]);
  D.eras = eras.eras;
  const want = new Set(eras.globe_events || []);
  const globe = gev.filter((e) => want.has(e.id) && shown(e)).map((e) => ({ ...e, onGlobe: true }));
  D.events = [...globe, ...kev.filter(shown)].sort((a, b) => a.year - b.year);
  D.people = people.filter(shown);
  for (const d of desc) if (shown(d) && d.qid) D.desc.set(d.qid, d);
  D.terr = terr.features;
  D.views = views;
}

const eraById = (id) => D.eras.find((e) => e.id === id) || null;
const eraOfYear = (y) => D.eras.find((e) => y >= e.from && y <= e.to) || null;
const eventById = (id) => D.events.find((e) => e.id === id) || null;
const personById = (id) => D.people.find((p) => p.id === id) || null;
const eventsOfEra = (era) => D.events.filter((e) => e.year >= era.from && e.year <= era.to);
const peopleOfEra = (era) => D.people.filter((p) => p.era === era.id);
const peopleOfEvent = (id) => D.people.filter((p) => Array.isArray(p.events) && p.events.includes(id));

// ---------- 작은 도우미 ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function svg(tag, attrs) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}
function eraRange(era) {
  return era.to >= 2024 ? `${formatYear(era.from)} ~ 지금` : `${formatYear(era.from)} ~ ${formatYear(era.to)}`;
}
function firstSyllable(name) {
  const m = name.match(/[가-힣]/);
  return m ? m[0] : name.slice(0, 1);
}

// ---------- 시대 연표 막대 ----------
// 12개 시대를 한 줄 막대로 나란히(아이패드에서는 밀지 않아도 다 보인다). 폰처럼 좁으면 옆으로 밀어 본다.
function shortYear(y) {
  return y < 0 ? `기원전 ${-y}` : String(y);
}

function renderEras() {
  const nav = $('eras');
  nav.textContent = '';
  if (S.tab === 'people') {
    const all = el('button', 'kera-all', '모든 시대');
    all.type = 'button';
    all.setAttribute('aria-pressed', S.peopleAll ? 'true' : 'false');
    all.addEventListener('click', () => { S.peopleAll = true; renderEras(); renderPeople(); });
    nav.appendChild(all);
  }
  const bar = el('div', 'ktl');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '시대 연표');
  for (const era of D.eras) {
    const b = el('button', 'ktl-seg');
    b.type = 'button';
    b.style.setProperty('--era', era.color);
    b.append(el('span', 'ktl-name', era.name), el('span', 'ktl-year', shortYear(era.from)));
    const on = era.id === S.era && !(S.tab === 'people' && S.peopleAll);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', `${era.name}, ${eraRange(era)}`);
    b.addEventListener('click', () => {
      S.peopleAll = false;
      if (S.tab === 'people') { S.era = era.id; S.year = era.year; renderEras(); renderPeople(); return; }
      goEra(era.id);
    });
    bar.appendChild(b);
  }
  nav.appendChild(bar);
  const cur = bar.querySelector('[aria-pressed="true"]');
  if (cur && nav.scrollWidth > nav.clientWidth) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function goEra(id, year) {
  const era = eraById(id);
  if (!era) return;
  S.era = id;
  S.year = year != null ? year : era.year;
  S.back = [];
  S.sel = { kind: 'era', id };
  renderEras();
  buildMap();
  renderPanel();
  syncUrl();
}

// 지도를 옆으로 밀면 앞뒤 시대로. 왼쪽으로 밀면(다음 장) 뒤 시대, 오른쪽으로 밀면 앞 시대.
// 지도는 움직이거나 확대되지 않으므로 겹치는 몸짓이 없다. 핀·나라 누르기와 헷갈리지 않게
// 가로로 60px 넘게, 세로보다 1.5배 넘게, 0.7초 안에 민 것만 넘김으로 친다. 넘긴 뒤 따라오는 click은 버린다.
function stepEra(dir) {
  const i = D.eras.findIndex((e) => e.id === S.era);
  const next = D.eras[i + dir];
  if (!next) { slideMap(dir, true); return; }
  goEra(next.id);
  slideMap(dir, false);
}

function slideMap(dir, edge) {
  const root = M && M.root;
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.remove('kslide-next', 'kslide-prev', 'kbump-next', 'kbump-prev');
  void root.getBoundingClientRect(); // 같은 애니메이션을 다시 시작하게
  root.classList.add(`${edge ? 'kbump' : 'kslide'}-${dir > 0 ? 'next' : 'prev'}`);
}

function wireSwipe() {
  const box = $('map');
  let sw = null;
  let eatClickUntil = 0;
  box.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button > 0) { sw = null; return; } // 두 손가락이면 넘기지 않는다
    sw = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  });
  const end = (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    const dt = e.timeStamp - sw.t;
    sw = null;
    if (e.type !== 'pointerup' || S.tab !== 'map') return;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 700) {
      eatClickUntil = performance.now() + 400;
      stepEra(dx < 0 ? 1 : -1);
    }
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('click', (e) => {
    if (performance.now() < eatClickUntil) { e.stopPropagation(); e.preventDefault(); }
  }, true);
}

// ---------- 지도 ----------
let M = null; // { view, root, gTerr, gPins, gLabel, k }

function project(view, lng, lat) {
  return [
    ((lng - view.west) / (view.east - view.west)) * view.w,
    ((view.north - lat) / (view.north - view.south)) * view.h,
  ];
}

function polys(g) {
  return g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
}

function pathOf(view, g) {
  let d = '';
  for (const poly of polys(g)) {
    for (const ring of poly) {
      ring.forEach(([lng, lat], i) => {
        const [x, y] = project(view, lng, lat);
        d += `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
      });
      d += 'Z';
    }
  }
  return d;
}

/** 가장 큰 바깥 고리의 무게중심(이름 자리) */
function anchorOf(view, g) {
  let best = null;
  for (const poly of polys(g)) {
    const pts = poly[0].map(([lng, lat]) => project(view, lng, lat));
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const c = x0 * y1 - x1 * y0;
      a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
    }
    if (!a) continue;
    if (!best || Math.abs(a) > best.a) best = { a: Math.abs(a), x: cx / (3 * a), y: cy / (3 * a) };
  }
  return best;
}

function buildMap() {
  const era = eraById(S.era);
  const view = D.views[era.view] || D.views.near;
  const box = $('map');
  box.textContent = '';
  const root = svg('svg', { viewBox: `0 0 ${view.w} ${view.h}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': `${era.name} 지도` });
  root.appendChild(svg('image', { href: versioned(`data/korea/page/${view.file}`), x: 0, y: 0, width: view.w, height: view.h }));
  const gTerr = svg('g', { class: 'kterr' });
  const gLabel = svg('g', { class: 'klabels' });
  const gPins = svg('g', { class: 'kpins' });
  root.append(gTerr, gLabel, gPins);
  box.appendChild(root);
  const note = el('p', 'kmap-note');
  note.hidden = true;
  box.appendChild(note);
  M = { view, root, gTerr, gLabel, gPins, note, k: 1 };
  measure();
  setupYear(era);
  drawYear();
}

function measure() {
  if (!M) return;
  const r = $('map').getBoundingClientRect();
  M.k = Math.min(r.width / M.view.w, r.height / M.view.h) || 1;
  M.root.style.setProperty('--u', String(1 / M.k)); // 화면 1px = 지도 몇 단위
}

function drawYear() {
  if (!M) return;
  const { view, gTerr, gLabel } = M;
  const y = S.year;
  gTerr.textContent = '';
  gLabel.textContent = '';
  const live = D.terr.filter((f) => y >= f.from && y <= f.to);
  for (const f of live) {
    const c = colorFor(f.qid || f.id);
    const p = svg('path', { d: pathOf(view, f.geometry), fill: rgba(c, 0.42), stroke: strokeOf(c, 0.95), 'fill-rule': 'evenodd' });
    p.classList.add('kterr-shape');
    if (S.sel && S.sel.kind === 'polity' && S.sel.id === f.qid) p.classList.add('on');
    p.addEventListener('click', () => select({ kind: 'polity', id: f.qid, fid: f.id }));
    gTerr.appendChild(p);
  }
  // 이름: 같은 나라 조각이 여럿이면 가장 큰 것에만
  const byQ = new Map();
  for (const f of live) {
    const a = anchorOf(view, f.geometry);
    if (!a) continue;
    const cur = byQ.get(f.qid);
    if (!cur || a.a > cur.a.a) byQ.set(f.qid, { f, a });
  }
  const era0 = eraById(S.era);
  const pins = eventsOfEra(era0).map((ev) => project(view, ev.lng, ev.lat));
  const r = 15 / M.k;
  for (const { f, a } of byQ.values()) {
    // 사건 핀에 가리면 이름을 아래로 비켜 놓는다
    let ly = a.y;
    for (let i = 0; i < 4 && pins.some(([px, py]) => Math.abs(px - a.x) < r * 2.6 && Math.abs(py - ly) < r * 1.6); i++) ly += r * 1.9;
    const t = svg('text', { x: a.x, y: ly, class: 'kterr-name' });
    t.textContent = f.name_ko;
    gLabel.appendChild(t);
  }
  const era = eraById(S.era);
  M.note.hidden = live.length > 0;
  M.note.textContent = y < -300 ? '이때의 영토는 기록이 적어 그리지 않았어요.' : '';
  if (!live.length && !M.note.textContent) M.note.hidden = true;
  $('yLabel').textContent = formatYear(y);
  drawPins(era);
  updateTrack();
}

/** 지도 칸에서 5도 넘게 벗어난 곳 */
function farAway(view, ev) {
  return ev.lng < view.west - 5 || ev.lng > view.east + 5 || ev.lat < view.south - 5 || ev.lat > view.north + 5;
}

function drawPins(era) {
  const { view, gPins } = M;
  gPins.textContent = '';
  const u = 1 / M.k;
  const r = 13 * u;
  const placed = [];
  eventsOfEra(era).forEach((ev, i) => {
    if (farAway(view, ev)) return; // 베를린처럼 아주 먼 곳은 핀 없이 목록에만
    let [x0, y0] = project(view, ev.lng, ev.lat);
    const off = x0 < 0 || y0 < 0 || x0 > view.w || y0 > view.h;
    x0 = Math.max(r * 1.4, Math.min(view.w - r * 1.4, x0));
    y0 = Math.max(r * 1.4, Math.min(view.h - r * 1.4, y0));
    // 겹치면 제자리를 중심으로 해바라기 씨 모양으로 비켜 놓는다(가까운 자리부터)
    let x = x0, y = y0;
    for (let k = 1; k < 60 && placed.some(([px, py]) => Math.hypot(px - x, py - y) < r * 2.15); k++) {
      const ang = k * 2.39996;
      const dist = r * 1.25 * Math.sqrt(k);
      x = Math.max(r, Math.min(view.w - r, x0 + Math.cos(ang) * dist));
      y = Math.max(r, Math.min(view.h - r, y0 + Math.sin(ang) * dist));
    }
    placed.push([x, y]);
    if (Math.hypot(x - x0, y - y0) > r * 0.6) {
      // 비켜 놓은 핀은 제자리와 가는 선으로 잇는다
      gPins.insertBefore(svg('line', { class: 'kpin-leader', x1: x0, y1: y0, x2: x, y2: y }), gPins.firstChild);
      gPins.insertBefore(svg('circle', { class: 'kpin-dot', cx: x0, cy: y0, r: r * 0.28 }), gPins.firstChild);
    }
    const g = svg('g', { class: 'kpin', transform: `translate(${x.toFixed(1)},${y.toFixed(1)})`, role: 'button', tabindex: '0', 'aria-label': ev.name_ko });
    if (off) g.classList.add('off');
    if (ev.year > S.year) g.classList.add('later');
    if (S.sel && S.sel.kind === 'event' && S.sel.id === ev.id) g.classList.add('on');
    g.appendChild(svg('circle', { r }));
    const t = svg('text', { class: 'kpin-n' });
    t.textContent = String(i + 1);
    g.appendChild(t);
    if (g.classList.contains('on')) {
      const lb = svg('text', { class: 'kpin-label', x: r * 1.35, y: 0 });
      lb.textContent = off ? `${ev.name_ko} (지도 밖)` : ev.name_ko;
      g.appendChild(lb);
    }
    g.addEventListener('click', (e) => { e.stopPropagation(); select({ kind: 'event', id: ev.id }); });
    gPins.appendChild(g);
  });
  // 고른 핀을 맨 위로
  const on = gPins.querySelector('.kpin.on');
  if (on) gPins.appendChild(on);
}

// ---------- 해 고르기 막대 ----------
// 1년씩 움직이면 뜻이 없으니, '지점'으로만 움직인다.
// 지점 = 시대 시작 + 지도가 바뀌는 해(나라가 생긴 해, 없어진 다음 해) + 이 시대 사건의 해.
// 사건 지점은 지도 핀과 같은 색·번호, 지도만 바뀌는 지점은 작은 눈금. 자리는 햇수에 맞추되 겹치지 않게 벌린다.
const PAD = 18; // 막대 양끝 여백(손잡이 반지름 + 2)
const Y = { pts: [], xs: [], W: 0, drag: false, era: null };

function yearPoints(era) {
  const m = new Map();
  const add = (y) => {
    if (y < era.from || y > era.to) return null;
    if (!m.has(y)) m.set(y, { year: y, map: false, evs: [] });
    return m.get(y);
  };
  add(era.from);
  for (const f of D.terr) {
    if (f.from > era.from && f.from <= era.to) add(f.from).map = true;
    const end = addYears(f.to, 1);
    if (f.to >= era.from && end <= era.to) add(end).map = true;
  }
  eventsOfEra(era).forEach((ev, i) => add(ev.year).evs.push({ n: i + 1, ev }));
  return [...m.values()].sort((a, b) => a.year - b.year);
}

/** 햇수 비례 자리를 잡고, 이웃끼리 최소 간격(gaps[i] = i-1과 i 사이)만큼 벌린다 */
function spread(raw, gaps, W) {
  const n = raw.length;
  const x = raw.slice();
  for (let i = 1; i < n; i++) x[i] = Math.max(x[i], x[i - 1] + gaps[i]);
  x[n - 1] = Math.min(x[n - 1], W);
  for (let i = n - 2; i >= 0; i--) x[i] = Math.min(x[i], x[i + 1] - gaps[i + 1]);
  return x;
}

function layoutTrack() {
  const track = $('yTrack');
  const era = Y.era;
  const pts = Y.pts;
  const box = $('yMarks');
  box.textContent = '';
  Y.W = Math.max(0, track.clientWidth - PAD * 2);
  if (!era || pts.length < 2 || !Y.W) { Y.xs = pts.map(() => 0); return; }
  const span = Math.max(1, toIndex(era.to) - toIndex(era.from));
  const raw = pts.map((p) => ((toIndex(p.year) - toIndex(era.from)) / span) * Y.W);
  const want = pts.map((p, i) => {
    if (!i) return 0;
    const a = pts[i - 1].evs.length > 0, b = p.evs.length > 0;
    return a && b ? 24 : a || b ? 16 : 9;
  });
  const total = want.reduce((s, g) => s + g, 0);
  const k = Math.min(1, Y.W / total);
  Y.xs = spread(raw, want.map((g) => g * k), Y.W);
  track.classList.toggle('dense', k < 0.92);
  pts.forEach((p, i) => {
    const m = el('span', p.evs.length ? 'kmark ev' : 'kmark map');
    if (p.evs.length) m.appendChild(el('b', null, String(p.evs[0].n)));
    m.style.left = `${Y.xs[i].toFixed(1)}px`;
    box.appendChild(m);
  });
}

/** 지점이 아닌 해(주소로 바로 온 해)도 자리를 낼 수 있게 이웃 지점 사이를 나눈다 */
function xOfYear(y) {
  const { pts, xs, W } = Y;
  if (!pts.length) return 0;
  const i = pts.findIndex((p) => p.year >= y);
  if (i === 0) return xs[0];
  if (i > 0 && pts[i].year === y) return xs[i];
  const a = i < 0 ? pts.length - 1 : i - 1;
  const y0 = pts[a].year, x0 = xs[a];
  const y1 = i < 0 ? Y.era.to : pts[i].year, x1 = i < 0 ? Math.max(W, x0) : xs[i];
  const t = y1 === y0 ? 0 : (toIndex(y) - toIndex(y0)) / (toIndex(y1) - toIndex(y0));
  return x0 + (x1 - x0) * t;
}

const prevPoint = () => { for (let i = Y.pts.length - 1; i >= 0; i--) if (Y.pts[i].year < S.year) return Y.pts[i]; return null; };
const nextPoint = () => Y.pts.find((p) => p.year > S.year) || null;

function updateTrack() {
  const track = $('yTrack');
  const live = Y.pts.length >= 2;
  const y = S.year;
  const x = xOfYear(y);
  const cur = Y.pts.find((p) => p.year === y);
  $('yThumb').style.left = `${(PAD + x).toFixed(1)}px`;
  $('yFill').style.width = `${x.toFixed(1)}px`;
  const thumb = $('yThumb');
  thumb.classList.toggle('ev', !!(cur && cur.evs.length));
  // 같은 해 사건이 여럿이면 고른 사건 번호를, 아니면 첫 사건 번호를
  const pick = cur && (cur.evs.find((e) => S.sel && S.sel.kind === 'event' && S.sel.id === e.ev.id) || cur.evs[0]);
  thumb.dataset.n = pick ? String(pick.n) : '';
  $('yTip').textContent = formatYear(y);
  const marks = $('yMarks').children;
  Y.pts.forEach((p, i) => {
    const m = marks[i];
    if (!m) return;
    m.classList.toggle('on', p.year === y);
    m.classList.toggle('later', p.year > y);
  });
  const names = cur ? cur.evs.map((e) => e.ev.name_ko).join(', ') : '';
  track.setAttribute('aria-valuenow', String(y));
  track.setAttribute('aria-valuetext', names ? `${formatYear(y)}, ${names}` : formatYear(y));
  $('yPrev').disabled = !live || !prevPoint();
  $('yNext').disabled = !live || !nextPoint();
}

function setupYear(era) {
  Y.era = era;
  Y.pts = yearPoints(era);
  const live = Y.pts.length >= 2;
  const track = $('yTrack');
  track.hidden = !live;
  track.setAttribute('aria-valuemin', String(era.from));
  track.setAttribute('aria-valuemax', String(era.to));
  $('ySpan').hidden = live;
  $('ySpan').textContent = live ? '' : `${eraRange(era)} · 이 시대엔 지도가 그대로예요`;
  $('yPrev').classList.toggle('gone', !live);
  $('yNext').classList.toggle('gone', !live);
  layoutTrack();
  updateTrack();
}

function setYear(y, commit = true, follow = true) {
  const era = eraById(S.era);
  S.year = Math.max(era.from, Math.min(era.to, Math.round(y)));
  if (follow) followYear(); // 슬라이더가 멈춘 지점의 사건을 설명 칸에 바로 (끄는 중에도)
  drawYear();
  if (commit) syncUrl();
}

/** 슬라이더 지점 → 설명 칸. 사건이 있는 해면 그 해 첫 사건, 아니면(시대 첫머리·영토만 바뀐 해) 시대 설명.
 *  데이터는 이미 메모리에 있어 바로 그린다. 끄는 동안 깜빡이지 않게 등장 효과는 빼고, 뒤로 기록도 남기지 않는다. */
function followYear() {
  const pt = Y.pts.find((p) => p.year === S.year);
  const sel = pt && pt.evs.length ? { kind: 'event', id: pt.evs[0].ev.id } : { kind: 'era', id: S.era };
  if (S.sel && S.sel.kind === sel.kind && S.sel.id === sel.id) return;
  S.back = [];
  S.sel = sel;
  renderPanel(false);
}

function wireTrack() {
  const track = $('yTrack');
  const nearest = (clientX) => {
    const x = clientX - track.getBoundingClientRect().left - PAD;
    let best = 0;
    Y.xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(Y.xs[best] - x)) best = i; });
    return Y.pts[best];
  };
  const move = (e) => {
    const p = nearest(e.clientX);
    if (p && p.year !== S.year) setYear(p.year, false);
  };
  const end = () => {
    if (!Y.drag) return;
    Y.drag = false;
    track.classList.remove('dragging');
    syncUrl();
  };
  track.addEventListener('pointerdown', (e) => {
    if (Y.pts.length < 2 || e.button > 0) return;
    e.preventDefault();
    track.classList.add('by-pointer'); // 손가락으로 잡았을 때는 초점 테두리를 그리지 않는다
    track.focus({ preventScroll: true });
    try { track.setPointerCapture(e.pointerId); } catch (_) { /* 없어도 된다 */ }
    Y.drag = true;
    track.classList.add('dragging');
    move(e);
  });
  track.addEventListener('pointermove', (e) => { if (Y.drag) move(e); });
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);
  track.addEventListener('lostpointercapture', end);
  track.addEventListener('keydown', (e) => {
    track.classList.remove('by-pointer');
    if (Y.pts.length < 2) return;
    let p = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown') p = prevPoint();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp') p = nextPoint();
    else if (e.key === 'Home') p = Y.pts[0];
    else if (e.key === 'End') p = Y.pts[Y.pts.length - 1];
    else return;
    e.preventDefault();
    if (p) setYear(p.year);
  });
  $('yPrev').addEventListener('click', () => { const p = prevPoint(); if (p) setYear(p.year); });
  $('yNext').addEventListener('click', () => { const p = nextPoint(); if (p) setYear(p.year); });
  new ResizeObserver(() => { layoutTrack(); updateTrack(); }).observe(track);
}

// ---------- 인물 ----------
// 인물 탭: 왼쪽(폰은 위) '무대'에 고른 인물 한 명을 크게, 오른쪽(폰은 아래) 목록에서 고른다.
// 그림은 인물 기록의 pic(예: app/korea/people/p-sejong.webp)에서. 없거나 못 불러오면 첫 글자 동그라미.

/** pic 값 검사: 같은 사이트 안의 상대 경로 그림 파일만 */
function picOf(p) {
  const s = typeof p.pic === 'string' ? p.pic.trim() : '';
  return /^[a-z0-9][\w\-./]*\.(webp|png|jpe?g)$/i.test(s) && !s.includes('..') && !s.includes('//') ? s : null;
}

/** 인물 그림(또는 첫 글자 동그라미). cls: 'kpic-stage'(무대) | 'kpic-thumb'(목록) */
function personPic(p, cls) {
  const era = eraById(p.era);
  const box = el('span', `kpic ${cls}`);
  box.style.setProperty('--era', era ? era.color : '#667');
  box.setAttribute('aria-hidden', 'true');
  const fallback = () => {
    box.textContent = '';
    box.classList.add('nopic');
    box.appendChild(el('span', 'kpic-syl', firstSyllable(p.name_ko)));
  };
  const src = picOf(p);
  if (!src) { fallback(); return box; }
  const img = document.createElement('img');
  img.className = 'kpic-img';
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  if (cls === 'kpic-thumb') {
    img.loading = 'lazy';
    // face: [가운데 x, 가운데 y (그림 폭·높이 대비), 얼굴 폭 (그림 폭 대비)] → 동그라미에 얼굴이 크게 오게 자른다
    const f = Array.isArray(p.face) && p.face.length === 3 && p.face.every((v) => Number.isFinite(v) && v > 0 && v < 1) ? p.face : null;
    if (f) {
      const w = 46 / Math.max(f[2], 0.05);            // 얼굴이 동그라미 폭의 46% (모자·머리까지 보이게)
      const cy = f[1] - 0.35 * f[2] * (600 / 804);    // 가운데를 얼굴보다 조금 위로
      img.classList.add('kpic-face');
      img.style.width = `${w}%`;
      img.style.left = `${50 - f[0] * w}%`;
      img.style.top = `${50 - cy * w * (804 / 600)}%`;
    }
  }
  img.addEventListener('error', fallback, { once: true });
  img.src = versioned(src);
  box.appendChild(img);
  return box;
}

/** 지금 목록에 보일 인물: [{ era, list }] (모든 시대면 시대마다, 노래 거르기 반영) */
function peopleGroups() {
  const eras = S.peopleAll ? D.eras : [eraById(S.era)].filter(Boolean);
  const out = [];
  for (const era of eras) {
    let list = peopleOfEra(era);
    if (S.songOnly) list = list.filter((p) => Array.isArray(p.songs) && p.songs.length);
    if (list.length) out.push({ era, list });
  }
  return out;
}

function personRow(p) {
  const b = el('button', 'kprow');
  b.type = 'button';
  b.dataset.id = p.id;
  const body = el('span', 'kprow-body');
  const name = el('span', 'kprow-name', p.name_ko);
  if (Array.isArray(p.songs) && p.songs.length) {
    const s = el('span', 'kprow-song', '🎵');
    s.title = '노래에 나와요';
    name.appendChild(s);
  }
  body.appendChild(name);
  if (p.role) body.appendChild(el('span', 'kprow-role', p.role));
  if (p.life) body.appendChild(el('span', 'kprow-life', p.life));
  b.append(personPic(p, 'kpic-thumb'), body);
  b.addEventListener('click', () => pickPerson(p.id));
  return b;
}

/** 목록과 무대를 함께 다시 그린다. 고른 사람이 목록에 없으면 첫 사람을 고른다. */
function renderPeople() {
  const groups = peopleGroups();
  const flat = groups.flatMap((g) => g.list);
  const cur = S.sel && S.sel.kind === 'person' ? S.sel.id : null;
  if (!cur || !flat.some((p) => p.id === cur)) {
    S.sel = flat.length ? { kind: 'person', id: flat[0].id } : { kind: 'era', id: S.era };
  }
  S.back = [];

  const box = $('pGrid');
  box.textContent = '';
  for (const { era, list } of groups) {
    const sec = el('section', 'kplist-group');
    sec.style.setProperty('--era', era.color);
    if (S.peopleAll) sec.appendChild(el('h2', 'kplist-era', era.name));
    for (const p of list) sec.appendChild(personRow(p));
    box.appendChild(sec);
  }
  if (!flat.length) box.appendChild(el('p', 'kempty', D.people.length ? '이 시대에는 아직 인물이 없어요.' : '인물 이야기를 준비하고 있어요.'));
  $('pCount').textContent = flat.length ? `${flat.length}명` : '';
  box.scrollTop = 0;
  markRow(true);
  renderStage();
  syncUrl();
}

/** 고른 줄 표시. scroll이면 목록 칸 안에서만 보이게 굴린다(폰에서 페이지가 들썩이지 않게) */
function markRow(scroll) {
  const box = $('pGrid');
  const id = S.sel && S.sel.kind === 'person' ? S.sel.id : null;
  let on = null;
  for (const r of box.querySelectorAll('.kprow')) {
    const yes = r.dataset.id === id;
    r.classList.toggle('on', yes);
    if (yes) { r.setAttribute('aria-current', 'true'); on = r; } else r.removeAttribute('aria-current');
  }
  if (!on || !scroll || box.scrollHeight <= box.clientHeight + 1) return;
  const head = S.peopleAll ? (box.querySelector('.kplist-era') || {}).offsetHeight || 0 : 0;
  const top = on.offsetTop;
  const bottom = top + on.offsetHeight;
  if (top < box.scrollTop + head + 4) box.scrollTop = Math.max(0, top - head - 8);
  else if (bottom > box.scrollTop + box.clientHeight - 4) box.scrollTop = bottom - box.clientHeight + 8;
}

/** 목록에서 한 사람 고르기: 뒤로 기록 없이 무대만 바꾼다 */
function pickPerson(id) {
  const same = S.sel && S.sel.kind === 'person' && S.sel.id === id;
  S.back = [];
  S.sel = { kind: 'person', id };
  markRow(false);
  if (!same) renderStage();
  syncUrl();
  // 폰(무대 아래에 목록)에서는 그림이 보이게 무대로 올라간다
  if (matchMedia('(max-width: 600px)').matches) {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('peopleTab').scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
  }
}

/** 무대: 큰 그림 + 이름·한자·역할·시대·생몰년·이야기·관련 사건·노래·부모용 */
function renderStage(dir = 0) {
  const root = $('pStage');
  root.textContent = '';
  root.classList.remove('fade', 'empty', 'slide-next', 'slide-prev');
  const p = S.sel && S.sel.kind === 'person' ? personById(S.sel.id) : null;
  if (!p) {
    const era = eraById(S.era);
    root.classList.add('empty');
    root.style.setProperty('--era', era ? era.color : '#667');
    const box = el('div', 'kstage-empty');
    box.appendChild(el('div', 'kstage-empty-ico', '🔍'));
    const some = era && peopleOfEra(era).length > 0;
    let msg = '인물 이야기를 준비하고 있어요.';
    if (D.people.length) msg = S.songOnly && some ? '이 시대에는 노래에 나오는 사람이 없어요.' : '이 시대에는 아직 인물 이야기가 없어요.';
    box.appendChild(el('p', 'kstage-empty-text', msg));
    box.appendChild(el('p', 'kstage-empty-hint', S.songOnly && some ? '노래 거르기를 끄면 다른 사람들을 볼 수 있어요.' : '아래에서 다른 시대를 골라 보세요.'));
    root.appendChild(box);
    return;
  }
  const era = eraById(p.era);
  root.style.setProperty('--era', era ? era.color : '#667');
  void root.offsetWidth; // 바꿀 때마다 살짝 나타나게
  root.classList.add(dir > 0 ? 'slide-next' : dir < 0 ? 'slide-prev' : 'fade');

  const fig = el('figure', 'kstage-pic');
  const frame = el('div', 'kstage-frame');
  frame.appendChild(personPic(p, 'kpic-stage'));
  fig.appendChild(frame);

  const info = el('div', 'kstage-info scroll');
  const body = el('div', 'kstage-body');
  info.appendChild(body);
  const head = el('div', 'panel-head');
  if (p.role) head.appendChild(el('span', 'panel-kicker', p.role));
  if (era) {
    const e = el('span', 'panel-kicker kera-tag', era.name);
    e.style.setProperty('--era', era.color);
    head.appendChild(e);
  }
  if (Array.isArray(p.songs) && p.songs.length) {
    const which = p.songs.map((x) => (x === '100' ? '100명' : x === '40' ? '40명' : null)).filter(Boolean).join('·');
    head.appendChild(el('span', 'panel-kicker ksong', `🎵 ${which} 노래`));
  }
  const title = el('h2', 'panel-title kstage-name', p.name_ko);
  if (p.hanja) title.appendChild(el('span', 'khanja', ` ${p.hanja}`));
  body.append(head, title);
  if (p.life) body.appendChild(el('div', 'panel-period', p.life));
  body.appendChild(el('p', 'panel-text', p.kid_text || ''));
  if (Array.isArray(p.members) && p.members.length) body.appendChild(section('누가 있나요', [el('p', 'kmembers', p.members.join(' · '))]));
  const evs = (p.events || []).map(eventById).filter(Boolean);
  if (evs.length) body.appendChild(section('관련 사건 · 지도에서 보기', evs.map((ev) => chip(`${ev.name_ko} · ${formatYear(ev.year)}`, () => openEvent(ev.id), 'klink kev'))));
  body.appendChild(parentBlock(p, p.sources, p.more, p.review_note));

  root.append(fig, info);

  // 이전/다음 인물 화살표 (맨 앞·맨 뒤에서는 그 쪽 화살표를 그리지 않는다) + 이웃 그림 미리 받기
  const flat = peopleGroups().flatMap((g) => g.list);
  const i = flat.findIndex((o) => o.id === p.id);
  if (i > 0) root.appendChild(stepButton(-1));
  if (i >= 0 && i < flat.length - 1) root.appendChild(stepButton(1));
  for (const n of [flat[i - 1], flat[i + 1]]) {
    const src = n && picOf(n);
    if (src) new Image().src = versioned(src);
  }
}

function stepButton(dir) {
  const b = el('button', `kstep ${dir < 0 ? 'kstep-prev' : 'kstep-next'}`, dir < 0 ? '‹' : '›');
  b.type = 'button';
  b.setAttribute('aria-label', dir < 0 ? '이전 인물' : '다음 인물');
  b.addEventListener('click', () => stepPerson(dir));
  return b;
}

/** 지금 목록(시대·노래 거르기 반영) 순서로 이웃 인물에게 간다. 끝에서는 아무 일도 없다. 기록은 replaceState로만 바꾼다 */
function stepPerson(dir) {
  if (S.tab !== 'people' || !S.sel || S.sel.kind !== 'person') return false;
  const flat = peopleGroups().flatMap((g) => g.list);
  const i = flat.findIndex((o) => o.id === S.sel.id);
  const n = flat[i + dir];
  if (i < 0 || !n) return false;
  S.back = [];
  S.sel = { kind: 'person', id: n.id };
  markRow(true);
  renderStage(dir);
  syncUrl();
  return true;
}

/** 인물 무대 좌우 밀기(가로로 뚜렷할 때만) + 화살표 키 */
function wirePersonSwipe() {
  const box = $('pStage');
  let sw = null;
  let eatClickUntil = 0;
  box.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button > 0 || e.target.closest('.kstep')) { sw = null; return; }
    sw = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  });
  const end = (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    const dt = e.timeStamp - sw.t;
    sw = null;
    if (e.type !== 'pointerup' || S.tab !== 'people') return;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 2000) {
      eatClickUntil = performance.now() + 400;
      stepPerson(dx < 0 ? 1 : -1);
    }
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('click', (e) => {
    if (performance.now() < eatClickUntil) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  document.addEventListener('keydown', (e) => {
    if (S.tab !== 'people' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    if (stepPerson(e.key === 'ArrowRight' ? 1 : -1)) e.preventDefault();
  });
}

// ---------- 설명 패널 ----------
function select(sel, push = true) {
  if (S.tab === 'people') { if (sel.kind === 'person') pickPerson(sel.id); return; }
  if (push && S.sel && !(S.sel.kind === sel.kind && S.sel.id === sel.id)) S.back.push(S.sel);
  if (S.back.length > 20) S.back.shift();
  S.sel = sel;
  if (S.tab === 'map' && M) drawYear();
  renderPanel();
  syncUrl();
}

function chip(text, onClick, cls = 'klink') {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function section(title, items) {
  const s = el('section', 'ksec');
  s.appendChild(el('h3', 'ksec-head', title));
  const ul = el('div', 'ksec-list');
  for (const it of items) ul.appendChild(it);
  s.appendChild(ul);
  return s;
}

function parentBlock(p, sources, more, note) {
  const frag = document.createDocumentFragment();
  const m = normalizeMore(more);
  if (m.length) {
    const det = el('details', 'more');
    det.appendChild(el('summary', 'more-sum', '더 볼거리'));
    const ul = el('ul', 'more-list');
    for (const it of m) {
      const li = el('li', 'more-item');
      const head = el('div', 'more-head');
      if (it.kindLabel) head.appendChild(el('span', `more-kind k-${it.kind}`, it.kindLabel));
      head.appendChild(el('span', 'more-title', it.title));
      li.appendChild(head);
      if (it.note) li.appendChild(el('p', 'more-note', it.note));
      if (it.href) li.appendChild(makeLongPressLink(it.href));
      ul.appendChild(li);
    }
    det.appendChild(ul);
    frag.appendChild(det);
  }
  const src = normalizeSources(sources, 4);
  if (src.length || note) {
    const det = el('details', 'more evidence');
    det.appendChild(el('summary', 'more-sum', '부모용 · 근거 자료'));
    const ul = el('ul', 'more-list');
    if (note) ul.appendChild(el('li', 'more-item more-note', note));
    for (const s of src) {
      const li = el('li', 'more-item');
      li.appendChild(el('span', 'more-title', s.title));
      if (s.href) li.appendChild(makeLongPressLink(s.href));
      ul.appendChild(li);
    }
    det.appendChild(ul);
    frag.appendChild(det);
  }
  return frag;
}

function globeLink(href, text) {
  const a = el('a', 'kglobe', text);
  a.href = href;
  return a;
}

function eventGlobeHref(ev) {
  return ev.onGlobe ? `./?event=${encodeURIComponent(ev.id)}` : `./?year=${ev.year}&lat=${ev.lat}&lng=${ev.lng}`;
}

function openEvent(id) {
  const ev = eventById(id);
  if (!ev) return;
  const era = eraOfYear(ev.year);
  // 인물 탭에서 오면 지도가 아직 없거나 다른 시대 것일 수 있어 새로 만든다
  const fromPeople = S.tab !== 'map';
  if (fromPeople) setTab('map', false);
  if (era && (fromPeople || !M || era.id !== S.era)) {
    S.era = era.id;
    renderEras();
    S.year = ev.year;
    buildMap();
  } else if (ev.year !== S.year) setYear(ev.year, false, false);
  select({ kind: 'event', id });
}

function renderPanel(fade = true) {
  const root = $('panel');
  root.textContent = '';
  root.classList.remove('fade');
  if (fade) {
    void root.offsetWidth;
    root.classList.add('fade');
  }
  root.scrollTop = 0;
  if (S.back.length) {
    root.appendChild(chip('← 뒤로', () => { const prev = S.back.pop(); if (prev) select(prev, false); }, 'kback-btn'));
  }
  const sel = S.sel || { kind: 'era', id: S.era };
  const head = el('div', 'panel-head');
  const title = el('h2', 'panel-title');
  const period = el('div', 'panel-period');
  const text = el('p', 'panel-text');
  root.append(head, title, period, text);

  if (sel.kind === 'era') {
    const era = eraById(sel.id) || eraById(S.era);
    head.appendChild(el('span', 'panel-kicker', '시대'));
    title.textContent = era.name;
    period.textContent = eraRange(era);
    text.textContent = era.kid_text || '이 시대 이야기를 준비하고 있어요.';
    const evs = eventsOfEra(era);
    const view = D.views[era.view] || D.views.near;
    if (evs.length) root.appendChild(section('이 시대의 사건', evs.map((ev, i) => chip(farAway(view, ev) ? `🌏 ${ev.name_ko}` : `${i + 1}  ${ev.name_ko}`, () => openEvent(ev.id), 'klink kev'))));
    const ps = peopleOfEra(era);
    if (ps.length) {
      const items = ps.slice(0, 12).map((p) => chip(p.name_ko, () => select({ kind: 'person', id: p.id }), 'klink kperson'));
      if (ps.length > 12) items.push(chip(`인물 ${ps.length}명 모두 →`, () => setTab('people'), 'klink kmore'));
      root.appendChild(section('이 시대의 인물', items));
    }
    root.appendChild(globeLink(`./?year=${S.year}`, `🌏 ${formatYear(S.year)}, 그때 세계는?`));
    root.appendChild(parentBlock(era, era.sources, era.more, null));
    return;
  }

  if (sel.kind === 'event') {
    const ev = eventById(sel.id);
    if (!ev) return;
    head.appendChild(el('span', 'panel-kicker', '사건'));
    title.textContent = ev.name_ko;
    period.textContent = formatYear(ev.year);
    text.textContent = ev.kid_text;
    const same = D.events.filter((o) => o.year === ev.year && o.id !== ev.id);
    if (same.length) root.appendChild(section('같은 해의 다른 사건', same.map((o) => chip(o.name_ko, () => select({ kind: 'event', id: o.id }), 'klink kev'))));
    const ps = peopleOfEvent(ev.id);
    if (ps.length) root.appendChild(section('이 사건의 사람들', ps.map((p) => chip(p.name_ko, () => select({ kind: 'person', id: p.id }), 'klink kperson'))));
    root.appendChild(globeLink(eventGlobeHref(ev), '🌏 그때 세계는?'));
    root.appendChild(parentBlock(ev, ev.sources, ev.more, ev.review_note));
    return;
  }

  if (sel.kind === 'person') {
    const p = personById(sel.id);
    if (!p) return;
    const era = eraById(p.era);
    if (p.role) head.appendChild(el('span', 'panel-kicker', p.role));
    if (era) {
      const e = el('span', 'panel-kicker kera-tag', era.name);
      e.style.setProperty('--era', era.color);
      head.appendChild(e);
    }
    if (p.songs && p.songs.length) {
      const which = p.songs.map((x) => (x === '100' ? '100명' : x === '40' ? '40명' : null)).filter(Boolean).join('·');
      head.appendChild(el('span', 'panel-kicker ksong', `🎵 ${which} 노래`));
    }
    title.textContent = p.name_ko;
    if (p.hanja) title.appendChild(el('span', 'khanja', ` ${p.hanja}`));
    period.textContent = p.life || '';
    text.textContent = p.kid_text;
    if (Array.isArray(p.members) && p.members.length) root.appendChild(section('누가 있나요', [el('p', 'kmembers', p.members.join(' · '))]));
    const evs = (p.events || []).map(eventById).filter(Boolean);
    if (evs.length) root.appendChild(section('관련 사건 · 지도에서 보기', evs.map((ev) => chip(`${ev.name_ko} · ${formatYear(ev.year)}`, () => openEvent(ev.id), 'klink kev'))));
    root.appendChild(parentBlock(p, p.sources, p.more, p.review_note));
    return;
  }

  if (sel.kind === 'polity') {
    const d = D.desc.get(sel.id);
    const f = D.terr.find((t) => t.qid === sel.id && S.year >= t.from && S.year <= t.to) || D.terr.find((t) => t.qid === sel.id);
    head.appendChild(el('span', 'panel-kicker', '나라'));
    title.textContent = (d && d.name_ko) || (f && f.name_ko) || '';
    period.textContent = (d && d.period) || '';
    text.textContent = (d && d.kid_text) || '';
    if (f && f.confidence === 'low') root.appendChild(el('p', 'panel-note', '이 시기의 경계는 기록이 적어 대략 그렸어요.'));
    root.appendChild(parentBlock(d || {}, d && d.evidence, d && d.more, null));
  }
}

// ---------- 보기 바꾸기 ----------
function setTab(tab, render = true) {
  S.tab = tab;
  for (const b of document.querySelectorAll('.ktabs [role="tab"]')) b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
  $('mapTab').hidden = tab !== 'map';
  $('peopleTab').hidden = tab !== 'people';
  document.body.classList.toggle('k-people', tab === 'people');
  $('kapp').classList.toggle('scroll', tab === 'people'); // 폰 인물 탭은 페이지를 위아래로 민다
  if (tab === 'people') S.peopleAll = false;
  renderEras();
  if (tab === 'people') renderPeople();
  else if (render) { buildMap(); renderPanel(); } // 인물 탭에서는 설명 칸을 그리지 않았으니 다시
  syncUrl();
}

function syncUrl() {
  const q = new URLSearchParams();
  if (DEV) q.set('dev', '1');
  if (S.tab === 'people') q.set('tab', 'people');
  if (S.sel && S.sel.kind === 'person') q.set('p', S.sel.id);
  else if (S.sel && S.sel.kind === 'event') q.set('e', S.sel.id);
  else q.set('era', S.era);
  if (S.sel && S.sel.kind !== 'person') q.set('year', String(S.year));
  history.replaceState(null, '', `?${q}`);
}

function readUrl() {
  const q = new URLSearchParams(location.search);
  const ID = /^[a-z0-9-]{2,60}$/;
  const p = q.get('p');
  const e = q.get('e');
  const eraQ = q.get('era');
  const yRaw = q.get('year');
  const y = yRaw != null && /^-?\d{1,4}$/.test(yRaw) ? Number(yRaw) : null;
  const tab = q.get('tab') === 'people' ? 'people' : 'map';
  return { p: p && ID.test(p) ? p : null, e: e && ID.test(e) ? e : null, era: eraQ && ID.test(eraQ) ? eraQ : null, y, tab };
}

// ---------- 시작 ----------
function wire() {
  for (const b of document.querySelectorAll('.ktabs [role="tab"]')) b.addEventListener('click', () => { if (S.tab !== b.dataset.tab) setTab(b.dataset.tab); });
  wireTrack();
  wireSwipe();
  wirePersonSwipe();
  $('songOnly').addEventListener('click', () => {
    S.songOnly = !S.songOnly;
    $('songOnly').setAttribute('aria-pressed', S.songOnly ? 'true' : 'false');
    renderPeople();
  });
  let t = 0;
  new ResizeObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => { if (M && S.tab === 'map') { measure(); drawYear(); } }, 80);
  }).observe($('map'));
}

async function boot() {
  checkVersion();
  preventPageGestures();
  enableDragScroll($('eras'));
  wire();
  try {
    await load();
  } catch (e) {
    $('statusText').textContent = '불러오지 못했어요. 다시 열어 주세요.';
    $('status').hidden = false;
    return;
  }
  const u = readUrl();
  const person = u.p && personById(u.p);
  const ev = u.e && eventById(u.e);
  let era = (u.era && eraById(u.era)) || (u.y != null && eraOfYear(u.y)) || (ev && eraOfYear(ev.year)) || (person && eraById(person.era)) || D.eras[0];
  S.era = era.id;
  S.year = u.y != null && u.y >= era.from && u.y <= era.to ? u.y : ev ? ev.year : era.year;
  S.sel = person ? { kind: 'person', id: person.id } : ev ? { kind: 'event', id: ev.id } : { kind: 'era', id: era.id };
  S.tab = u.tab;
  setTab(u.tab === 'people' ? 'people' : 'map', false);
  if (S.tab === 'map') { buildMap(); renderPanel(); }
}

boot();
