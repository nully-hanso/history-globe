// 연표 보기: 연도 막대의 구간 창 안에 있는 카드(사건·인물·나라·장소)를 때 순서로 지역 줄에 늘어놓는다.
// - 가로 = 구간 창(왼쪽 끝 from ~ 오른쪽 끝 to, 0년 없음). 지금 해는 세로 선.
// - 줄 순서: 우리나라 → 동아시아 → … (CONTRACT 'where.region'). 줄 안에서 겹치면 아래 칸으로 내린다.
// - 인물·나라처럼 기간이 있는 카드는 이름 아래 가는 띠로 기간을 보인다(창 밖은 잘림).
// - 다시 그리기는 손을 뗄 때(commit)와 연표를 켤 때만(끄는 동안에는 하지 않는다).
// - 글은 모두 textContent로만 넣는다.

import { toIndex, formatYear } from './years.js';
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

export function createChronicle(root, h) {
  let selected = null;
  let filter = 'all';
  let last = null;

  function render(cards, win, year, tags) {
    last = [cards, win, year, tags];
    root.replaceChildren();
    const width = root.clientWidth - 8;
    const keep = filterOf(filter)[2];
    const shown = cards.filter((c) => h.visible(c) && keep(c));
    const lanes = layoutLanes(shown, win, width, tags);
    const head = el('div', 'chr-head');
    head.append(el('span', 'chr-range', `${formatYear(win.from)} ~ ${formatYear(win.to)}`));
    const legend = el('span', 'chr-legend');
    for (const t of ['event', 'place', 'person', 'nation']) legend.append(el('span', `chr-key t-${t}`, TYPE_KO[t]));
    head.append(legend);
    root.append(head);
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
    root.append(bar);
    if (!lanes.length) {
      root.append(el('p', 'chr-empty', '이 때의 카드가 아직 없어요. 연도 막대의 창을 넓혀 보세요.'));
      return;
    }
    const i0 = toIndex(win.from);
    const n = Math.max(1, toIndex(win.to) - i0);
    const nowX = 10 + ((toIndex(year) - i0) / n) * Math.max(1, width - 20);
    for (const lane of lanes) {
      const sec = el('section', `chr-lane r-${lane.region}`);
      sec.append(el('h3', 'chr-lane-name', `${lane.name} · ${lane.items.length}`));
      const track = el('div', 'chr-track');
      track.style.height = `${lane.rows * ROW_H + 6}px`;
      const now = el('div', 'chr-now');
      now.style.left = `${nowX}px`;
      track.append(now);
      for (const it of lane.items) {
        const c = it.card;
        const top = it.row * ROW_H + 3;
        if (it.x2 > it.x + it.w) {
          const bar = el('div', `chr-span t-${c.type}`);
          bar.style.left = `${it.x}px`;
          bar.style.width = `${it.x2 - it.x}px`;
          bar.style.top = `${top + 36}px`;
          track.append(bar);
        }
        const b = el('button', `chr-chip t-${c.type}`);
        b.type = 'button';
        b.dataset.id = c.id;
        b.style.left = `${it.x}px`;
        b.style.top = `${top}px`;
        b.style.maxWidth = `${it.w}px`;
        b.append(el('span', 'chr-dot'), el('span', 'chr-name', c.name_ko));
        b.setAttribute('aria-label', `${TYPE_KO[c.type]} ${c.name_ko}, ${(c.when && c.when.text) || formatYear(it.span[0])}`);
        if (c.id === selected) b.classList.add('selected');
        b.addEventListener('click', () => h.onCard(c));
        track.append(b);
      }
      sec.append(track);
      root.append(sec);
    }
  }

  function setSelected(id) {
    selected = id;
    for (const b of root.querySelectorAll('.chr-chip')) b.classList.toggle('selected', b.dataset.id === id);
  }

  function setFilter(id) {
    filter = filterOf(id)[0];
    if (h.onFilter) h.onFilter(filter);
    if (last) render(...last);
  }

  return { render, setSelected, setFilter, filter: () => filter };
}
