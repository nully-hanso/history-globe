// 연표 보기(연결 보기): 연도 막대의 구간 창 안의 카드를 '나라 · 인물 · 사건' 갈래 줄에 늘어놓는다(layoutKinds).
// 2026-12-09 사용자 결정: 줄은 대륙이 아니라 갈래. 지역은 위 거르개 단추(여럿 고르기), 막대·점 왼쪽 색 띠로 구별.
//   눈 단추 안에서 갈래 켜고 끄기와 줄 세우기(중요한 것 먼저 / 지역끼리). 옛 지역 줄 배치(layoutLanes)는 시험용으로 남긴다.
// 2026-12-08 사용자 결정: 시간 순서 읽기는 카드 모아보기가 맡고, 연표는 카드끼리 이어진 것을 보는 화면.
// - 가로 = 연도 막대의 구간 창(0년 없음). 지금 해는 노란 세로 선.
// - 지역(우리나라 → 동아시아 → …) 안에서 종류마다 줄을 고정: 나라·인물은 기간만큼 긴 막대, 사건·장소는 점.
//   한 종류 줄은 몇 칸까지만 쌓는다(넓게 볼수록 적게). 자리가 모자라면 중요한 카드부터 놓고, 못 놓은 것은 작은 눈금으로만.
//   가까이 볼수록 칸 수가 늘고 자리가 넓어져 나머지가 나온다.
// - 카드를 누르면 그 카드와 이어진 카드(app/cardlinks.js, 큰 카드의 '이어진 카드'와 같은 계산)만 밝게 남고 선으로 잇는다.
//   이어진 카드는 칸이 모자라도 먼저 놓는다. 창 밖에 있는 것은 위에 단추로 → 누르면 그 때로 옮긴다.
// - 연표 자체를 끌어 옆으로 옮기고, 두 손가락(트랙패드는 ctrl+휠)으로 넓히고 좁힌다. 아래 전체 막대는 위치 안내.
//   세로는 보통 스크롤. 노란 선(지금 해)은 끌어서 옮긴다. 아래에 세부 연도 눈금, 뒤에 옅은 눈금선.
// - 지역 줄은 이름을 눌러 접고, 종류(사건·장소·인물·나라)는 위 단추로 켜고 끈다. 둘 다 기기에 기억.
// - 글은 모두 textContent로만 넣는다.

import { toIndex, fromIndex, formatYear, formatYearShort, niceStep, tickYears } from './years.js';
import { cardSpan } from './cardsdata.js';

export const LANES = [
  ['korea', '우리나라'], ['east-asia', '동아시아'], ['south-asia', '남·동남아시아'], ['middle-east', '중동'],
  ['europe', '유럽'], ['africa', '아프리카'], ['americas', '아메리카'], ['oceania', '오세아니아'],
];
const EYE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소', relic: '유물' };
// 지역 안의 줄: 위에서부터 나라 → 인물 → 사건(장소도 점이라 사건 줄에)
export const BANDS = [['nation', '나라'], ['person', '인물'], ['event', '사건']];
const bandOf = (t) => (t === 'place' || t === 'relic' ? 'event' : t);
const ROW_H = 36; // 한 칸 높이(px)
const BAND_GAP = 6; // 종류 줄 사이
const GAP = 6; // 같은 칸에서 카드 사이 최소 간격(px)
const PAD = 10;
const BAR_MIN = 10; // 아주 짧은 기간도 이만큼은 보이게

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** '…와/과': 받침이 있으면 '과'(끝 괄호는 건너뛰고, 한글로 끝나지 않으면 '와') */
export function withGwa(name) {
  const core = name.replace(/[\s『』「」()（）'"]+$/u, ''); // 『도덕경』 → 도덕경
  const code = core.charCodeAt(core.length - 1) - 0xac00;
  return `${name}${code >= 0 && code < 11172 && code % 28 ? '과' : '와'}`;
}

/** 이름 넓이 어림(글자 재기 없이 빠르게, 14px 굵은 글씨): 한글·한자 14.5px, 나머지 8px */
export function textWidth(name) {
  let w = 0;
  for (const ch of name) w += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u4e00-\u9fff]/.test(ch) ? 15 : 8.5;
  return Math.min(200, Math.ceil(w));
}

/**
 * 카드 중요도(데이터에 값이 없어 계산한다. 2026-12-08 기준):
 *  저장된 연결 수(내가 적은 것 + 남이 나를 가리킨 것, 5개까지) × 2
 *  + 세계사 인물 목록(world:) 2 + 임금·왕·황제 2 + 그림 있음 1
 *  + 나라 2(뼈대라서), 300년 넘게 간 나라 1 더
 * @param degree 카드 id → 연결 수(linkDegrees)
 */
export function importance(c, degree) {
  const tags = Array.isArray(c.tags) ? c.tags : [];
  let s = Math.min(5, (degree && degree.get(c.id)) || 0) * 2;
  if (tags.some((t) => typeof t === 'string' && t.startsWith('world:'))) s += 2;
  if (c.type === 'person' && /임금|왕|황제/.test(c.role || '')) s += 2;
  if (Array.isArray(c.images) && c.images.length) s += 1;
  if (c.type === 'nation') {
    s += 2;
    const w = c.when || {};
    if (Number.isInteger(w.from) && (Number.isInteger(w.to) ? w.to : new Date().getFullYear()) - w.from >= 300) s += 1;
  }
  return s;
}

/** 저장된 links를 양쪽으로 센다(카드 id → 연결 수) */
export function linkDegrees(cards) {
  const d = new Map();
  const add = (id) => d.set(id, (d.get(id) || 0) + 1);
  for (const c of cards) {
    const seen = new Set();
    for (const l of c.links || []) {
      if (!l || !l.to || seen.has(l.to)) continue;
      seen.add(l.to);
      add(c.id);
      add(l.to);
    }
  }
  return d;
}

/** 넓게 볼수록 한 종류 줄에 쌓는 칸 수를 줄인다(창 길이, 햇수) */
export function bandCaps(years) {
  if (years > 1500) return { nation: 2, person: 2, event: 1 };
  if (years > 500) return { nation: 3, person: 3, event: 2 };
  if (years > 150) return { nation: 3, person: 4, event: 3 };
  return { nation: 4, person: 6, event: 4 };
}

/** 한 줄(band)에 카드를 놓는다: 중요한 것부터 빈 칸에, 칸 수는 cap까지(이어진 카드가 많으면 8칸까지 늘림) */
function placeBand(its, band, capBase, { xOf, right, focus, degree, win }) {
  for (const it of its) {
    const c = it.card;
    it.imp = importance(c, degree) + (focus.has(c.id) ? 1000 : 0);
    const lw = textWidth(c.name_ko) + 28; // 점·여백
    if (band === 'event') {
      // 점은 시작 해에(창보다 먼저 시작해 창 안까지 이어지는 장소는 창 왼쪽 끝에). 이름은 점 오른쪽(오른쪽 끝에 닿으면 왼쪽)
      it.x = xOf(Math.max(it.span[0], win.from));
      it.x2 = it.x;
      it.lw = lw;
      it.lx = it.x + lw - 8 > right ? it.x - lw + 8 : it.x - 8;
      it.l = Math.min(it.lx, it.x - 8);
      it.r = Math.max(it.lx + lw, it.x + 8);
    } else {
      const from = Math.max(it.span[0], win.from);
      const to = Math.min(it.span[1], win.to);
      it.x = xOf(from);
      it.x2 = Math.max(it.x + BAR_MIN, xOf(to));
      it.lw = lw;
      // 이름은 막대 왼쪽에서 시작, 오른쪽 끝을 넘으면 끝에 맞춘다
      it.lx = Math.max(PAD, Math.min(it.x, right - lw));
      it.l = Math.min(it.x, it.lx);
      it.r = Math.max(it.x2, it.lx + lw);
    }
  }
  // 중요한 것부터(같으면 이른 것부터) 빈 칸을 찾는다. 칸 수는 caps까지
  const order = its.slice().sort((a, b) => b.imp - a.imp || a.span[0] - b.span[0] || (a.card.id < b.card.id ? -1 : 1));
  const rows = [];
  const placed = [];
  const hidden = [];
  const cap = Math.max(capBase, Math.min(8, order.filter((it) => it.imp >= 1000).length));
  for (const it of order) {
    let row = rows.findIndex((occ) => occ.every(([l, r]) => it.r + GAP <= l || it.l >= r + GAP));
    if (row < 0 && rows.length < cap) { row = rows.length; rows.push([]); }
    if (row < 0) { hidden.push({ card: it.card, x: it.x }); continue; }
    rows[row].push([it.l, it.r]);
    it.row = row;
    placed.push(it);
  }
  placed.sort((a, b) => a.row - b.row || a.x - b.x);
  return { band, rows: rows.length, items: placed, hidden };
}

/**
 * 구간 창 안의 카드를 지역·종류 줄에 놓는다(순수 함수, 화면 없이 시험 가능).
 * @param cards 카드 목록, win {from,to}, width 가로 px, tags 태그 정의
 * @param o { focus: Set(id) 먼저 놓을 카드(고른 카드와 이어진 카드), degree: linkDegrees 결과 }
 * @returns [{ region, name, total, bands: [{ band, rows, items: [{ card, span, x, x2, lx, lw, row, imp }], hidden: [{ card, x }] }] }]
 *   막대: x~x2 기간, 점: x가 점 가운데. lx·lw는 이름 자리. 같은 칸에서 [자리 왼쪽, 오른쪽]이 겹치지 않는다.
 */
export function layoutLanes(cards, win, width, tags = {}, o = {}) {
  const i0 = toIndex(win.from);
  const n = Math.max(1, toIndex(win.to) - i0);
  const inner = Math.max(1, width - PAD * 2);
  const right = PAD + inner;
  const xOf = (y) => PAD + ((toIndex(y) - i0) / n) * inner;
  const caps = bandCaps(win.to - win.from);
  const focus = o.focus || new Set();
  const degree = o.degree || linkDegrees(cards);
  const by = new Map(LANES.map(([id]) => [id, []]));
  for (const c of cards) {
    const region = c.where && by.has(c.where.region) ? c.where.region : null;
    if (!region) continue;
    const span = cardSpan(c, tags);
    if (!span || span[1] < win.from || span[0] > win.to) continue;
    by.get(region).push({ card: c, span });
  }
  const out = [];
  for (const [region, name] of LANES) {
    const list = by.get(region);
    if (!list.length) continue;
    const bands = [];
    for (const [band] of BANDS) {
      const its = list.filter((it) => bandOf(it.card.type) === band);
      if (!its.length) continue;
      bands.push(placeBand(its, band, caps[band], { xOf, right, focus, degree, win }));
    }
    out.push({ region, name, total: list.length, bands });
  }
  return out;
}

/**
 * 갈래(종류) 줄 배치(2026-12-09 사용자 결정): 줄은 나라 · 인물 · 사건(장소 포함) 갈래, 지역은 거르개.
 * sort 'imp'(중요한 것 먼저): 한 갈래 줄에 모든 지역을 섞어 중요한 것부터. 칸은 지역 줄의 두 배까지.
 * sort 'region'(지역끼리): 갈래 줄 안을 지역마다 작은 줄로 나눈다(band.label = 지역 이름).
 * 돌려주는 모양은 layoutLanes와 같다(region 자리에 갈래 id).
 */
export function layoutKinds(cards, win, width, tags = {}, o = {}) {
  const i0 = toIndex(win.from);
  const n = Math.max(1, toIndex(win.to) - i0);
  const inner = Math.max(1, width - PAD * 2);
  const right = PAD + inner;
  const xOf = (y) => PAD + ((toIndex(y) - i0) / n) * inner;
  const caps = bandCaps(win.to - win.from);
  const focus = o.focus || new Set();
  const degree = o.degree || linkDegrees(cards);
  const regionIds = new Set(LANES.map(([id]) => id));
  const by = new Map(BANDS.map(([id]) => [id, []]));
  for (const c of cards) {
    const region = c.where && regionIds.has(c.where.region) ? c.where.region : null;
    if (!region) continue;
    const span = cardSpan(c, tags);
    if (!span || span[1] < win.from || span[0] > win.to) continue;
    by.get(bandOf(c.type)).push({ card: c, span, region });
  }
  const out = [];
  for (const [kind, name] of BANDS) {
    const list = by.get(kind);
    if (!list.length) continue;
    const ctx = { xOf, right, focus, degree, win };
    let bands;
    if (o.sort === 'region') {
      bands = [];
      for (const [rid, rname] of LANES) {
        const its = list.filter((it) => it.region === rid);
        if (!its.length) continue;
        const b = placeBand(its, kind, caps[kind], ctx);
        b.label = rname;
        b.region = rid;
        bands.push(b);
      }
    } else {
      bands = [placeBand(list, kind, Math.min(8, caps[kind] * 2), ctx)];
    }
    out.push({ region: kind, name, total: list.length, bands, kind: true });
  }
  return out;
}

// 옛 연표 거르개 이름(주소 ?f=korea|person 받기용). 화면의 거르개는 지역 단추(여럿 고르기)와 갈래 켜기로 바뀌었다
export const FILTERS = [
  ['all', '모두', () => true],
  ['korea', '우리나라', (c) => !!(c.where && c.where.region === 'korea')],
  ['person', '인물', (c) => c.type === 'person'],
];
export const filterOf = (id) => FILTERS.find((f) => f[0] === id) || FILTERS[0];

const TYPES_KEY = 'hg-off-types'; // 연표 갈래 켜기(지구본은 2026-12-09부터 hg-globe-off로 따로)
const LANES_KEY = 'hg-chr-closed-kinds'; // 접은 갈래 줄
const REGIONS_KEY = 'hg-chr-regions'; // 고른 지역(비면 모든 곳)
export const SORTS = [['imp', '훑어보기'], ['region', '지역으로 모으기']];
const SORT_KEY = 'hg-chr-sort'; // 'imp' 중요한 것 먼저 | 'region' 지역끼리
function loadSet(key) {
  try { const v = JSON.parse(localStorage.getItem(key)); return new Set(Array.isArray(v) ? v : []); } catch (e) { return new Set(); }
}
function saveSet(key, set) {
  try { localStorage.setItem(key, JSON.stringify([...set])); } catch (e) { /* 이번만 */ }
}

/** 구간 창 + 가로 px → 해↔x 바꾸기(layoutLanes와 같은 식) */
export function scaleOf(win, width) {
  const i0 = toIndex(win.from);
  const n = Math.max(1, toIndex(win.to) - i0);
  const inner = Math.max(1, width - PAD * 2);
  return {
    x: (y) => PAD + ((toIndex(y) - i0) / n) * inner,
    idx: (x) => i0 + ((x - PAD) / inner) * n,
    perPx: n / inner,
  };
}

/**
 * @param root 연표를 넣을 요소(세로 스크롤)
 * @param h { onCard(card), visible(card)→bool, onFilter(id), linksOf(card)→[{items:[{id,word}]}], onClear(),
 *            setWindow(from,to), moveYear(y), hold(on) — 연도 막대로 이어 주는 손잡이 }
 */
export function createChronicle(root, h) {
  let selected = null;
  let filter = 'all';
  const regions = loadSet(REGIONS_KEY);
  let sortMode = (() => { try { return localStorage.getItem(SORT_KEY) === 'region' ? 'region' : 'imp'; } catch (e) { return 'imp'; } })();
  let onlyType = null; // 주소 ?f=person 으로 들어왔을 때만(기억하지 않음)
  const curSort = () => (sortMode === 'region' && regions.size === 1 ? 'imp' : sortMode);
  const keepCard = (c) => (!regions.size || (c.where && regions.has(c.where.region))) && (!onlyType || c.type === onlyType);
  let last = null; // [cards, win, year, tags]
  let curYear = 0;
  let degree = null; // 카드 목록은 한 번 읽으면 바뀌지 않는다
  let degreeOf = null;
  const offTypes = loadSet(TYPES_KEY);
  let legendOpen = false; // 눈 단추로 여는 종류 켜고 끄기
  const closedLanes = loadSet(LANES_KEY);

  function width() { return Math.max(200, root.clientWidth - 18); }

  /** 고른 카드와 이어진 카드: id → 관계 말 */
  function linkedOf(cards) {
    const m = new Map();
    if (!selected || !h.linksOf) return m;
    const card = cards.find((c) => c.id === selected);
    if (!card) return m;
    for (const g of h.linksOf(card) || []) for (const it of g.items || []) if (!m.has(it.id)) m.set(it.id, it.word || '');
    return m;
  }

  function render(cards, win, year, tags) {
    last = [cards, win, year, tags];
    curYear = year;
    if (degreeOf !== cards.length) { degree = linkDegrees(cards); degreeOf = cards.length; }
    const keepY = root.scrollTop;
    root.replaceChildren();
    const W = width();
    const sc = scaleOf(win, W);
    const shown = cards.filter((c) => h.visible(c) && keepCard(c) && !offTypes.has(c.type));
    const linked = linkedOf(cards);
    const focus = new Set(linked.keys());
    if (selected) focus.add(selected);
    const lanes = layoutKinds(shown, win, W, tags, { focus, degree, sort: curSort() });
    const on = linked.size > 0;

    const top = el('div', 'chr-top');
    const head = el('div', 'chr-head');
    // 범위 글자(420년 ~ 900년)는 아래 연도 막대가 이미 보여 주므로 화면 읽기 글로만
    head.setAttribute('aria-label', `${formatYear(win.from)} ~ ${formatYear(win.to)}`);
    // 종류 색 설명(켜고 끄기)은 눈 단추 안에 접어 둔다. 하나라도 꺼져 있으면 단추에 표시
    const eye = el('button', `chr-eye${offTypes.size || onlyType ? ' some-off' : ''}`);
    eye.type = 'button';
    eye.setAttribute('aria-label', '보이는 갈래와 줄 세우기 고르기');
    eye.setAttribute('aria-expanded', legendOpen ? 'true' : 'false');
    eye.innerHTML = EYE_SVG;
    eye.addEventListener('click', () => { legendOpen = !legendOpen; rerender(); });
    // 눈 단추 안: 갈래 켜고 끄기 + 줄 세우기
    const legend = el('span', `chr-legend${legendOpen ? ' open' : ''}`);
    const kinds = el('span', 'chr-keys');
    kinds.setAttribute('role', 'group');
    kinds.setAttribute('aria-label', '갈래 켜고 끄기');
    for (const t of ['nation', 'person', 'event', 'place']) {
      const b = el('button', `chr-key t-${t}`, TYPE_KO[t]);
      b.type = 'button';
      b.setAttribute('aria-pressed', offTypes.has(t) || (onlyType && onlyType !== t) ? 'false' : 'true');
      b.addEventListener('click', () => {
        if (onlyType) { onlyType = null; filter = 'all'; }
        if (offTypes.has(t)) offTypes.delete(t); else offTypes.add(t);
        saveSet(TYPES_KEY, offTypes);
        rerender();
      });
      kinds.append(b);
    }
    const sorts = el('span', 'chr-sorts');
    sorts.setAttribute('role', 'group');
    sorts.setAttribute('aria-label', '줄 세우기');
    // '지역끼리'는 지역을 둘 이상 볼 때만 뜻이 있다(2026-12-09 사용자): 하나만 고르면 단추를 숨기고 섞어 세운다
    const manyRegions = regions.size !== 1;
    for (const [id, name] of SORTS) {
      if (id === 'region' && !manyRegions) continue;
      const b = el('button', 'chr-sort', name);
      b.type = 'button';
      b.setAttribute('aria-pressed', curSort() === id ? 'true' : 'false');
      b.addEventListener('click', () => {
        sortMode = id;
        try { localStorage.setItem(SORT_KEY, id); } catch (e) { /* 이번만 */ }
        rerender();
      });
      sorts.append(b);
    }
    const note = el('span', 'chr-note');
    note.append(el('i', 'chr-stripe'), document.createTextNode('줄무늬: 나라는 있었지만 땅 넓이를 그릴 자료가 없는 때(지구본에 땅이 안 그려져요)'));
    legend.append(kinds, sorts, note);
    // 지역 거르개: 모든 곳 + 지역 단추(여럿 고르기). 지역 색 점은 막대·점 왼쪽 띠와 같은 색
    const bar = el('div', 'chr-filters');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '지역 거르기');
    const all = el('button', 'chr-filter', '모든 곳');
    all.type = 'button';
    all.setAttribute('aria-pressed', regions.size ? 'false' : 'true');
    all.addEventListener('click', () => { regions.clear(); saveSet(REGIONS_KEY, regions); rerender(); });
    bar.append(all);
    for (const [id, name] of LANES) {
      const b = el('button', `chr-filter rg-${id}`, name);
      b.type = 'button';
      b.setAttribute('aria-pressed', regions.has(id) ? 'true' : 'false');
      b.addEventListener('click', () => {
        if (regions.has(id)) regions.delete(id); else regions.add(id);
        if (regions.size === LANES.length) regions.clear();
        saveSet(REGIONS_KEY, regions);
        rerender();
      });
      bar.append(b);
    }
    const filterRow = el('div', 'chr-filterrow');
    filterRow.append(bar, eye);
    head.append(legend);
    top.append(filterRow, head);
    if (on) top.append(linkBar(cards, win, tags, linked));
    root.append(top);

    const body = el('div', `chr-body${on ? ' focus' : ''}`);
    // 뒤의 옅은 눈금선 자리(눈금 해)
    const step = niceStep(Math.max(1, toIndex(win.to) - toIndex(win.from)), W, 90);
    const ticks = tickYears(win.from, win.to, step);
    if (!lanes.length) {
      body.append(el('p', 'chr-empty', '이 때의 카드가 아직 없어요. 두 손가락으로 벌려 더 긴 시간을 보거나, 옆으로 밀어 보세요.'));
    }
    for (const lane of lanes) {
      const closed = closedLanes.has(lane.region);
      const sec = el('section', `chr-lane r-${lane.region}${closed ? ' closed' : ''}`);
      const name = el('button', 'chr-lane-name');
      name.type = 'button';
      name.setAttribute('aria-expanded', closed ? 'false' : 'true');
      const hiddenN = lane.bands.reduce((s, b) => s + b.hidden.length, 0);
      name.append(el('span', null, `${lane.name} · ${lane.total}`));
      if (hiddenN && !closed) {
        const more = el('span', 'chr-more', `+${hiddenN}`);
        more.title = `가까이 보면 ${hiddenN}개 더`;
        more.setAttribute('aria-label', `가까이 보면 ${hiddenN}개 더`);
        name.append(more);
      }
      name.append(el('span', 'chr-lane-arrow'));
      name.addEventListener('click', () => {
        if (closedLanes.has(lane.region)) closedLanes.delete(lane.region); else closedLanes.add(lane.region);
        saveSet(LANES_KEY, closedLanes);
        rerender();
      });
      sec.append(name);
      if (closed) { body.append(sec); continue; }
      const track = el('div', 'chr-track');
      let y0 = 0;
      const bandTops = [];
      for (const band of lane.bands) {
        if (band.label) y0 += 18; // 지역끼리: 지역 이름 자리
        bandTops.push(y0);
        y0 += Math.max(1, band.rows) * ROW_H + BAND_GAP;
      }
      track.style.height = `${y0 + 2}px`;
      for (const t of ticks) {
        const g = el('div', 'chr-grid');
        g.style.left = `${sc.x(t)}px`;
        track.append(g);
      }
      track.append(nowLine(sc.x(year)));
      lane.bands.forEach((band, bi) => {
        const bt = bandTops[bi];
        const bh = Math.max(1, band.rows) * ROW_H;
        const bg = el('div', `chr-band b-${band.band}`);
        bg.style.top = `${bt}px`;
        bg.style.height = `${bh}px`;
        track.append(bg);
        if (band.label) {
          const lb = el('div', `chr-band-label rg-${band.region}`, band.label);
          lb.style.top = `${bt - 17}px`;
          track.append(lb);
        }
        // 자리가 없어 못 놓은 카드: 줄 아래에 작은 눈금만
        for (const hd of band.hidden) {
          const m = el('div', `chr-hid t-${hd.card.type}${linked.has(hd.card.id) ? ' on' : ''}`);
          m.style.left = `${hd.x}px`;
          m.style.top = `${bt + bh - 6}px`;
          track.append(m);
        }
        for (const it of band.items) {
          const c = it.card;
          const rowTop = bt + it.row * ROW_H + 3;
          const rg = c.where && c.where.region ? ` rg-${c.where.region}` : '';
          const b = el('button', `chr-chip t-${c.type} ${band.band === 'event' ? 'is-dot' : 'is-bar'}${rg}`);
          b.type = 'button';
          b.dataset.id = c.id;
          let mapNote = '';
          if (band.band !== 'event') {
            // 기간 막대(창 밖은 잘림). 이름은 막대 위에 겹쳐 쓴다
            const sp = el('div', `chr-bar t-${c.type}${rg}`);
            sp.style.left = `${it.x}px`;
            sp.style.width = `${it.x2 - it.x}px`;
            sp.style.top = `${rowTop}px`;
            // 나라: 지구본에 땅이 그려지는 때(mapSpan)만 진하게, 그 밖(전해지는 때·땅 넓이 자료가 없는 때)은 줄무늬
            const ms = c.type === 'nation' && h.mapSpan ? h.mapSpan(c) : null;
            if (ms && (ms[0] > it.span[0] || ms[1] < it.span[1])) {
              const w0 = it.x2 - it.x;
              const xa = Math.max(0, Math.max(it.x, sc.x(Math.max(ms[0], win.from))) - it.x);
              const xb = Math.min(w0, Math.min(it.x2, sc.x(Math.min(ms[1], win.to))) - it.x);
              sp.classList.add('part-map');
              if (xb > xa) {
                const m = el('div', 'chr-map');
                m.style.left = `${xa}px`;
                m.style.width = `${xb - xa}px`;
                sp.append(m);
              }
              mapNote = `지구본에 땅이 그려지는 때 ${formatYear(ms[0])} ~ ${formatYear(ms[1])}`;
            }
            if (it.span[0] < win.from) sp.classList.add('cut-l');
            if (it.span[1] > win.to) sp.classList.add('cut-r');
            sp.dataset.id = c.id;
            if (on && (c.id === selected || linked.has(c.id))) sp.classList.add('lit');
            track.append(sp);
          } else if (it.lx < it.x - 8) b.classList.add('flip'); // 이름이 점 왼쪽
          b.style.left = `${it.lx}px`;
          b.style.top = `${rowTop}px`;
          b.style.width = `${it.lw}px`;
          b.append(el('span', 'chr-dot'), el('span', 'chr-name', c.name_ko));
          const word = linked.get(c.id);
          b.setAttribute('aria-label', `${TYPE_KO[c.type]} ${c.name_ko}, ${(c.when && c.when.text) || formatYear(it.span[0])}${word ? `, ${word}` : ''}${mapNote ? `, ${mapNote}` : ''}`);
          if (mapNote && !word) b.title = `줄무늬: 땅 넓이를 그릴 자료가 없는 때. ${mapNote}`;
          if (word) b.title = word;
          if (c.id === selected) b.classList.add('selected');
          if (on) b.classList.add(c.id === selected || linked.has(c.id) ? 'lit' : 'dim');
          b.addEventListener('click', () => { if (!moved) h.onCard(c); });
          track.append(b);
        }
      });
      sec.append(track);
      body.append(sec);
    }
    root.append(body);

    // 아래 세부 연도 눈금(늘 보이게 화면 아래에 붙는다) + 노란 선 손잡이
    const axis = el('div', 'chr-axis');
    const axisIn = el('div', 'chr-axis-in');
    for (const t of ticks) {
      const lab = el('span', 'chr-tick', formatYearShort(t));
      lab.style.left = `${sc.x(t)}px`;
      axisIn.append(lab);
    }
    // 노란 선 손잡이: 해 글자는 위 막대에 있으므로 쓰지 않는다(화면 읽기 글로만)
    const knob = el('div', 'chr-knob');
    knob.setAttribute('aria-valuetext', formatYear(year));
    knob.style.left = `${sc.x(year)}px`;
    knob.setAttribute('role', 'slider');
    knob.setAttribute('aria-label', '지금 해: 끌어서 옮기기');
    axisIn.append(knob);
    axis.append(axisIn);
    root.append(axis);
    root.scrollTop = keepY;
    if (on) drawLinks(body, linked);
  }

  /** 고른 카드 → 이어진 카드로 선을 긋는다(둘 다 화면에 있을 때) */
  function drawLinks(body, linked) {
    const from = body.querySelector(`.chr-chip.selected`);
    if (!from) return;
    const box = body.getBoundingClientRect();
    // 점이면 점 가운데, 막대면 막대 왼쪽 끝
    const anchor = (chip) => {
      const dot = chip.classList.contains('is-dot') ? chip.querySelector('.chr-dot') : null;
      const r = (dot || chip).getBoundingClientRect();
      return [dot ? r.left + r.width / 2 - box.left : r.left - box.left + 6, r.top - box.top + r.height / 2];
    };
    const [x0, y0] = anchor(from);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'chr-links');
    svg.setAttribute('width', `${box.width}`);
    svg.setAttribute('height', `${body.scrollHeight}`);
    svg.setAttribute('aria-hidden', 'true');
    for (const chip of body.querySelectorAll('.chr-chip.lit:not(.selected)')) {
      const [x1, y1] = anchor(chip);
      const path = document.createElementNS(NS, 'path');
      const bend = Math.max(24, Math.abs(y1 - y0) * 0.35);
      const mx = (x0 + x1) / 2;
      const my = Math.min(y0, y1) - (Math.abs(y1 - y0) < 8 ? bend : 0);
      path.setAttribute('d', `M${x0},${y0} Q${mx},${my} ${x1},${y1}`);
      path.setAttribute('class', `t-${(chip.className.match(/t-(\w+)/) || [])[1] || 'event'}`);
      svg.append(path);
    }
    body.prepend(svg);
  }

  /** 위 줄: 고른 카드 이름, 창 밖에 있는 이어진 카드(누르면 그 때로), 연결 보기 끝 */
  function linkBar(cards, win, tags, linked) {
    const wrap = el('div', 'chr-linkbar');
    const me = cards.find((c) => c.id === selected);
    const byId = new Map(cards.map((c) => [c.id, c]));
    const keep = keepCard;
    const outside = [];
    let here = 0;
    for (const id of linked.keys()) {
      const c = byId.get(id);
      if (!c || !h.visible(c)) continue;
      const span = cardSpan(c, tags);
      if (!span) continue;
      if (span[1] < win.from || span[0] > win.to || !keep(c) || offTypes.has(c.type)) outside.push({ c, span });
      else here += 1;
    }
    wrap.append(el('span', 'chr-linkbar-title', `${me ? withGwa(me.name_ko) : ''} 이어진 카드 ${here + outside.length}개`));
    outside.sort((a, b) => a.span[0] - b.span[0]);
    for (const { c, span } of outside) {
      const left = span[1] < win.from;
      const right = span[0] > win.to;
      const b = el('button', `chr-out t-${c.type}`);
      b.type = 'button';
      b.append(el('span', 'chr-dot'), el('span', null, `${left ? '← ' : ''}${c.name_ko}${right ? ' →' : ''}`));
      b.setAttribute('aria-label', `${c.name_ko}: ${left || right ? '그 때로 옮기기' : '거르개에 가려 있어요'}`);
      if (left || right) {
        b.addEventListener('click', () => {
          // 창 길이는 그대로, 그 카드가 가운데 오게
          const len = toIndex(win.to) - toIndex(win.from);
          const mid = (toIndex(span[0]) + toIndex(Math.min(span[1], span[0] + len * 0.6))) / 2;
          setWin(mid - len / 2, mid + len / 2);
        });
      } else b.disabled = true;
      wrap.append(b);
    }
    const x = el('button', 'chr-unlink', '연결 보기 끝');
    x.type = 'button';
    x.addEventListener('click', clearFocus);
    wrap.append(x);
    return wrap;
  }

  function clearFocus() {
    if (h.onClear) h.onClear(); else setSelected(null);
  }

  function nowLine(x) {
    const now = el('div', 'chr-now');
    now.style.left = `${x}px`;
    return now;
  }

  function rerender() { if (last) render(...last); }

  /** 해만 바뀔 때: 다시 그리지 않고 노란 선만 옮긴다 */
  function setYear(y) {
    curYear = y;
    if (!last) return;
    last[2] = y;
    const sc = scaleOf(last[1], width());
    const x = `${sc.x(y)}px`;
    for (const n of root.querySelectorAll('.chr-now')) n.style.left = x;
    const k = root.querySelector('.chr-knob');
    if (k) { k.style.left = x; k.setAttribute('aria-valuetext', formatYear(y)); }
  }

  // ---- 손으로 다루기 ----
  // 한 손가락(마우스) 가로 끌기 = 옆으로 옮기기, 두 손가락 = 넓히기·좁히기, 노란 선·손잡이 끌기 = 해 옮기기.
  const pts = new Map();
  let gStart = null; // iPad gesture 이벤트로 넓히는 중
  let mode = null; // 'pan' | 'pinch' | 'year'
  let start = null;
  let moved = false; // 끌었으면 칩 누름(click)은 무시
  let wasMoved = false;
  const trackLeft = () => {
    const t = root.querySelector('.chr-track') || root.querySelector('.chr-axis-in');
    return t ? t.getBoundingClientRect().left : root.getBoundingClientRect().left;
  };
  const winIdx = () => [toIndex(last[1].from), toIndex(last[1].to)];

  function begin(m) {
    // 이미 다루는 중이면(옮기다 두 손가락이 됨) 손 뗌(onCommit)을 사이에 끼우지 않고 방식만 바꾼다
    if (!mode && h.hold) h.hold(true);
    mode = m;
  }
  function end() {
    if (mode && h.hold) h.hold(false);
    mode = null;
    start = null;
  }
  function setWin(a, b) { h.setWindow(fromIndex(Math.round(a)), fromIndex(Math.round(b))); }

  root.addEventListener('pointerdown', (e) => {
    if (!last || e.button > 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      moved = false;
      const onYear = e.target.closest('.chr-now, .chr-knob');
      start = { x: e.clientX, y: e.clientY, win: winIdx(), id: e.pointerId };
      if (onYear) {
        begin('year');
        try { root.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 Safari */ }
        e.preventDefault();
      }
    } else if (pts.size === 2 && mode !== 'year') {
      const [p, q] = [...pts.values()];
      const W = width();
      const sc = scaleOf(last[1], W);
      const mid = (p.x + q.x) / 2 - trackLeft();
      start = { d: Math.max(20, Math.abs(p.x - q.x)), anchor: sc.idx(mid), win: winIdx() };
      if (mode !== 'pinch') begin('pinch');
      moved = true;
    }
  });

  // 움직임·뗌은 window에서 받는다: 끄는 동안 연표를 다시 그리면(replaceChildren) 손가락 아래 요소가 문서에서 빠져
  // 아이패드 Safari가 그 손가락의 pointer·gesture 이벤트를 root까지 올려 보내지 않던 것(두 손가락이 중간에 멈추던 원인)
  window.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !last) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const W = width();
    if (mode === 'year') {
      const sc = scaleOf(last[1], W);
      const y = fromIndex(Math.round(sc.idx(e.clientX - trackLeft())));
      h.moveYear(Math.max(last[1].from, Math.min(last[1].to, y)));
      return;
    }
    if (mode === 'pinch') {
      // 아이패드 Safari는 두 손가락을 gesture 이벤트로도 보낸다. 둘이 서로 다른 기준으로 창을 옮기면 떨리므로
      // gesture가 오면 그쪽만 쓴다. 한 손가락만 남아도 다 뗄 때까지 아무것도 옮기지 않는다(뜻밖의 옆 밀기 막기).
      if (gStart || pts.size < 2) return;
      const [p, q] = [...pts.values()];
      const d = Math.max(20, Math.abs(p.x - q.x));
      const span0 = start.win[1] - start.win[0];
      const span1 = Math.max(20, span0 * (start.d / d));
      const mid = (p.x + q.x) / 2 - trackLeft();
      const inner = Math.max(1, W - PAD * 2);
      const a = start.anchor - ((mid - PAD) / inner) * span1;
      setWin(a, a + span1);
      return;
    }
    if (!start || pts.size !== 1) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!mode) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        begin('pan');
        moved = true;
        try { root.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 Safari */ }
      } else return;
    }
    if (mode === 'pan') {
      const per = (start.win[1] - start.win[0]) / Math.max(1, W - PAD * 2);
      setWin(start.win[0] - dx * per, start.win[1] - dx * per);
    }
  });

  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size === 0 && !gStart) end();
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  // 두 손가락이거나 옮기는 중이면 브라우저 세로 스크롤이 끼어들지 않게(끼면 pointercancel로 손가락을 잃는다)
  root.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 || mode === 'pinch' || mode === 'pan' || mode === 'year') e.preventDefault();
  }, { passive: false });
  // 끌기가 끝난 직후의 click은 칩을 열지 않는다
  root.addEventListener('click', (e) => { wasMoved = moved; if (moved && e.target.closest('.chr-chip')) { e.stopPropagation(); e.preventDefault(); } moved = false; }, true);
  // 빈 자리를 누르면 연결 보기 끝(끌기 끝의 click은 빼고)
  root.addEventListener('click', (e) => {
    if (!selected || wasMoved) return;
    if (e.target.closest('button, .chr-axis, .chr-top')) return;
    if (e.target.closest('.chr-body')) clearFocus();
  });

  // iPad Safari 두 손가락(제스처 이벤트): pointer가 끊겨도 넓히기·좁히기는 되게
  root.addEventListener('gesturestart', (e) => {
    if (!last) return;
    e.preventDefault();
    const sc = scaleOf(last[1], width());
    if (mode === 'year') return; // 노란 선을 끄는 중에는 넓히기 없음
    gStart = { win: winIdx(), anchor: sc.idx(e.clientX - trackLeft()), x: e.clientX - trackLeft() };
    if (mode !== 'pinch') begin('pinch');
    moved = true;
  });
  window.addEventListener('gesturechange', (e) => {
    if (!gStart || !last) return;
    e.preventDefault();
    const span0 = gStart.win[1] - gStart.win[0];
    const span1 = Math.max(20, span0 / Math.max(0.05, e.scale));
    const inner = Math.max(1, width() - PAD * 2);
    const a = gStart.anchor - ((gStart.x - PAD) / inner) * span1;
    setWin(a, a + span1);
  });
  window.addEventListener('gestureend', () => { if (!gStart) return; gStart = null; if (mode === 'pinch' && !pts.size) end(); });
  // 손가락이 화면 밖으로 나가 pointerup이 안 오는 경우를 위해: 모든 손을 떼면 끝
  window.addEventListener('touchend', (e) => { if (!e.touches.length && mode) { gStart = null; pts.clear(); end(); } });

  // 휠: 옆으로 굴리기(또는 shift) = 옮기기, ctrl+휠(트랙패드 두 손가락 벌리기) = 넓히기·좁히기, 위아래 = 보통 스크롤
  let wheelTimer = 0;
  root.addEventListener('wheel', (e) => {
    if (!last) return;
    const horiz = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (!e.ctrlKey && !horiz) return;
    e.preventDefault();
    if (mode !== 'wheel') { if (mode) end(); begin('wheel'); }
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(end, 250);
    const W = width();
    const [a, b] = winIdx();
    if (e.ctrlKey) {
      const sc = scaleOf(last[1], W);
      const anchor = sc.idx(e.clientX - trackLeft());
      const k = Math.exp(e.deltaY * 0.01);
      setWin(anchor - (anchor - a) * k, anchor + (b - anchor) * k);
    } else {
      const per = (b - a) / Math.max(1, W - PAD * 2);
      const d = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * per;
      setWin(a + d, b + d);
    }
  }, { passive: false });

  function setSelected(id) {
    id = id || null;
    if (id === selected) return;
    selected = id;
    rerender(); // 이어진 카드만 밝게, 선 다시 긋기
    // 고른 카드가 세로로 화면 밖이면 보이게(위 붙은 줄·아래 눈금 높이를 빼고)
    const chip = id && root.querySelector('.chr-chip.selected');
    if (chip) {
      const r = root.getBoundingClientRect();
      const c = chip.getBoundingClientRect();
      const topH = (root.querySelector('.chr-top') || { offsetHeight: 0 }).offsetHeight;
      const lo = r.top + topH + 8;
      const hi = r.bottom - 52;
      if (c.top < lo || c.bottom > hi) root.scrollTop += c.top - (lo + hi) / 2 + c.height / 2;
    }
  }

  /** 옛 거르개 이름 받기(주소 ?f=): korea → 우리나라만, person → 인물만(이번만), all → 모두 */
  function setFilter(id) {
    filter = filterOf(id)[0];
    if (filter === 'korea') { regions.clear(); regions.add('korea'); onlyType = null; }
    else if (filter === 'person') onlyType = 'person';
    else { regions.clear(); onlyType = null; }
    saveSet(REGIONS_KEY, regions);
    if (h.onFilter) h.onFilter(filter);
    rerender();
  }

  return { render, setSelected, setFilter, setYear, filter: () => filter, busy: () => !!mode };
}
