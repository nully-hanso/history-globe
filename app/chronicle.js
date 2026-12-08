// 연표 보기: 연도 막대의 구간 창 안에 있는 카드(사건·인물·나라·장소)를 때 순서로 지역 줄에 늘어놓는다.
// - 가로 = 연도 막대의 구간 창(0년 없음). 지금 해는 노란 세로 선.
// - 줄 순서: 우리나라 → 동아시아 → … (CONTRACT 'where.region'). 줄 안에서 겹치면 아래 칸으로 내린다.
// - 인물·나라처럼 기간이 있는 카드는 이름 아래 가는 띠로 기간을 보인다(창 밖은 잘림).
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
const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소' };
const TYPE_ORDER = { event: 0, place: 1, person: 2, nation: 3 };
const ROW_H = 46; // 한 칸 높이(px)
const GAP = 8; // 같은 칸에서 카드 사이 최소 간격(px)
const PAD = 10;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** 이름 길이로 칩 넓이 어림(글자 재기 없이 빠르게). 한글 한 자 ≈ 16.5px(굵은 15px), 점·여백 46px */
function chipWidth(name) { return Math.min(240, 46 + [...name].length * 16.5); }

/**
 * 구간 창 안의 카드를 지역별로 나누고 칸을 정한다(순수 함수, 화면 없이 시험 가능).
 * @param cards 카드 목록, win {from,to}, width 가로 px, tags 태그 정의
 * @returns [{ region, name, items: [{ card, span, x, x2, w, row }], rows }]
 */
export function layoutLanes(cards, win, width, tags = {}) {
  const i0 = toIndex(win.from);
  const n = Math.max(1, toIndex(win.to) - i0);
  const inner = Math.max(1, width - PAD * 2);
  const xOf = (y) => PAD + ((toIndex(y) - i0) / n) * inner;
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
    // 일찍 시작한 것부터, 같은 해면 사건 → 장소 → 인물 → 나라
    list.sort((a, b) => a.span[0] - b.span[0] || TYPE_ORDER[a.card.type] - TYPE_ORDER[b.card.type]);
    const rowEnds = [];
    for (const it of list) {
      const from = Math.max(it.span[0], win.from);
      const to = Math.min(it.span[1], win.to);
      it.w = chipWidth(it.card.name_ko);
      // 칩은 시작 해에 놓되 오른쪽 끝을 넘지 않게
      it.x = Math.max(PAD, Math.min(xOf(from), PAD + inner - it.w));
      it.x2 = Math.max(it.x, xOf(to));
      const end = Math.max(it.x + it.w, it.x2) + GAP;
      let row = rowEnds.findIndex((e) => e <= it.x);
      if (row < 0) { row = rowEnds.length; rowEnds.push(end); } else rowEnds[row] = end;
      it.row = row;
    }
    out.push({ region, name, items: list, rows: rowEnds.length });
  }
  return out;
}

/**
 * @param root 연표를 넣을 요소
 * @param h { onCard(card), visible(card)→bool }
 */
// 연표 거르개: 한국사 화면의 '인물 탭'·'노래에 나오는 사람만'을 여기로 옮겼다
export const FILTERS = [
  ['all', '모두', () => true],
  ['korea', '우리나라', (c) => !!(c.where && c.where.region === 'korea')],
  ['person', '인물', (c) => c.type === 'person'],
  ['song', '🎵 노래 속 인물', (c) => Array.isArray(c.tags) && c.tags.some((t) => typeof t === 'string' && t.startsWith('song:'))],
];
export const filterOf = (id) => FILTERS.find((f) => f[0] === id) || FILTERS[0];

const TYPES_KEY = 'hg-off-types'; // 지구본 위 종류 단추와 같은 기록
const LANES_KEY = 'hg-chr-closed-lanes';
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
 * @param h { onCard(card), visible(card)→bool, onFilter(id),
 *            setWindow(from,to), moveYear(y), hold(on) — 연도 막대로 이어 주는 손잡이 }
 */
export function createChronicle(root, h) {
  let selected = null;
  let filter = 'all';
  let last = null; // [cards, win, year, tags]
  let curYear = 0;
  const offTypes = loadSet(TYPES_KEY);
  const closedLanes = loadSet(LANES_KEY);

  function width() { return Math.max(200, root.clientWidth - 18); }

  function render(cards, win, year, tags) {
    last = [cards, win, year, tags];
    curYear = year;
    const keepY = root.scrollTop;
    root.replaceChildren();
    const W = width();
    const sc = scaleOf(win, W);
    const keep = filterOf(filter)[2];
    const shown = cards.filter((c) => h.visible(c) && keep(c) && !offTypes.has(c.type));
    const lanes = layoutLanes(shown, win, W, tags);

    const top = el('div', 'chr-top');
    const head = el('div', 'chr-head');
    head.append(el('span', 'chr-range', `${formatYear(win.from)} ~ ${formatYear(win.to)}`));
    const legend = el('span', 'chr-legend');
    legend.setAttribute('role', 'group');
    legend.setAttribute('aria-label', '종류 켜고 끄기');
    for (const t of ['event', 'place', 'person', 'nation']) {
      const b = el('button', `chr-key t-${t}`, TYPE_KO[t]);
      b.type = 'button';
      b.setAttribute('aria-pressed', offTypes.has(t) ? 'false' : 'true');
      b.addEventListener('click', () => {
        if (offTypes.has(t)) offTypes.delete(t); else offTypes.add(t);
        saveSet(TYPES_KEY, offTypes);
        rerender();
      });
      legend.append(b);
    }
    head.append(legend);
    const bar = el('div', 'chr-filters');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '거르기');
    for (const [id, name] of FILTERS) {
      const b = el('button', 'chr-filter', name);
      b.type = 'button';
      b.setAttribute('aria-pressed', id === filter ? 'true' : 'false');
      b.addEventListener('click', () => setFilter(id));
      bar.append(b);
    }
    top.append(head, bar);
    root.append(top);

    const body = el('div', 'chr-body');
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
      name.append(el('span', null, `${lane.name} · ${lane.items.length}`), el('span', 'chr-lane-arrow'));
      name.addEventListener('click', () => {
        if (closedLanes.has(lane.region)) closedLanes.delete(lane.region); else closedLanes.add(lane.region);
        saveSet(LANES_KEY, closedLanes);
        rerender();
      });
      sec.append(name);
      if (closed) { body.append(sec); continue; }
      const track = el('div', 'chr-track');
      track.style.height = `${lane.rows * ROW_H + 6}px`;
      for (const t of ticks) {
        const g = el('div', 'chr-grid');
        g.style.left = `${sc.x(t)}px`;
        track.append(g);
      }
      track.append(nowLine(sc.x(year)));
      for (const it of lane.items) {
        const c = it.card;
        const topPx = it.row * ROW_H + 3;
        if (it.x2 > it.x + it.w) {
          const sp = el('div', `chr-span t-${c.type}`);
          sp.style.left = `${it.x}px`;
          sp.style.width = `${it.x2 - it.x}px`;
          sp.style.top = `${topPx + 36}px`;
          track.append(sp);
        }
        const b = el('button', `chr-chip t-${c.type}`);
        b.type = 'button';
        b.dataset.id = c.id;
        b.style.left = `${it.x}px`;
        b.style.top = `${topPx}px`;
        b.style.maxWidth = `${it.w}px`;
        b.append(el('span', 'chr-dot'), el('span', 'chr-name', c.name_ko));
        b.setAttribute('aria-label', `${TYPE_KO[c.type]} ${c.name_ko}, ${(c.when && c.when.text) || formatYear(it.span[0])}`);
        if (c.id === selected) b.classList.add('selected');
        b.addEventListener('click', () => { if (!moved) h.onCard(c); });
        track.append(b);
      }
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
    const knob = el('div', 'chr-knob', formatYear(year));
    knob.style.left = `${sc.x(year)}px`;
    knob.setAttribute('role', 'slider');
    knob.setAttribute('aria-label', '지금 해: 끌어서 옮기기');
    axisIn.append(knob);
    axis.append(axisIn);
    root.append(axis);
    root.scrollTop = keepY;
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
    if (k) { k.style.left = x; k.textContent = formatYear(y); }
  }

  // ---- 손으로 다루기 ----
  // 한 손가락(마우스) 가로 끌기 = 옆으로 옮기기, 두 손가락 = 넓히기·좁히기, 노란 선·손잡이 끌기 = 해 옮기기.
  const pts = new Map();
  let mode = null; // 'pan' | 'pinch' | 'year'
  let start = null;
  let moved = false; // 끌었으면 칩 누름(click)은 무시
  const trackLeft = () => {
    const t = root.querySelector('.chr-track') || root.querySelector('.chr-axis-in');
    return t ? t.getBoundingClientRect().left : root.getBoundingClientRect().left;
  };
  const winIdx = () => [toIndex(last[1].from), toIndex(last[1].to)];

  function begin(m) {
    mode = m;
    if (h.hold) h.hold(true);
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
      if (mode !== 'pinch') { if (mode) end(); begin('pinch'); }
      start.d = Math.max(20, Math.abs(p.x - q.x));
      moved = true;
    }
  });

  root.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !last) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const W = width();
    if (mode === 'year') {
      const sc = scaleOf(last[1], W);
      const y = fromIndex(Math.round(sc.idx(e.clientX - trackLeft())));
      h.moveYear(Math.max(last[1].from, Math.min(last[1].to, y)));
      return;
    }
    if (mode === 'pinch' && pts.size >= 2) {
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
    if (pts.size === 0) end();
    else if (mode === 'pinch' && pts.size === 1) {
      // 한 손가락만 남으면 거기서부터 옆으로 옮기기
      const [p] = [...pts.values()];
      end();
      start = { x: p.x, y: p.y, win: winIdx() };
    }
  };
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);
  // 끌기가 끝난 직후의 click은 칩을 열지 않는다
  root.addEventListener('click', (e) => { if (moved && e.target.closest('.chr-chip')) { e.stopPropagation(); e.preventDefault(); } moved = false; }, true);

  // iPad Safari 두 손가락(제스처 이벤트): pointer가 끊겨도 넓히기·좁히기는 되게
  let gStart = null;
  root.addEventListener('gesturestart', (e) => {
    if (!last) return;
    e.preventDefault();
    const sc = scaleOf(last[1], width());
    gStart = { win: winIdx(), anchor: sc.idx(e.clientX - trackLeft()), x: e.clientX - trackLeft() };
    if (mode !== 'pinch') { if (mode) end(); begin('pinch'); }
  });
  root.addEventListener('gesturechange', (e) => {
    if (!gStart || !last) return;
    e.preventDefault();
    const span0 = gStart.win[1] - gStart.win[0];
    const span1 = Math.max(20, span0 / Math.max(0.05, e.scale));
    const inner = Math.max(1, width() - PAD * 2);
    const a = gStart.anchor - ((gStart.x - PAD) / inner) * span1;
    setWin(a, a + span1);
  });
  root.addEventListener('gestureend', () => { gStart = null; if (mode === 'pinch' && !pts.size) end(); });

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
    selected = id;
    for (const b of root.querySelectorAll('.chr-chip')) b.classList.toggle('selected', b.dataset.id === id);
  }

  function setFilter(id) {
    filter = filterOf(id)[0];
    if (h.onFilter) h.onFilter(filter);
    rerender();
  }

  return { render, setSelected, setFilter, setYear, filter: () => filter, busy: () => !!mode };
}
