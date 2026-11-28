// 목록 보기: 지구본 대신 그해의 나라·사건을 지역별 칸으로 보여 준다. 연도 막대는 그대로.
// - 다시 그리기는 손을 뗄 때(commit)와 목록을 켤 때만(끄는 동안에는 하지 않는다, D15와 같은 원칙).
// - 지역 순서: 우리나라가 있는 동아시아부터. 칸 안에서는 사건 → 우리나라 → 설명 있는 나라 → 넓은 순.
// - 한글 이름이 없는 작은 나라는 이름 대신 "그 밖의 나라 N곳"으로만 센다.

import { colorFor, colorKey, rgba } from './colors.js';
import { regionOf } from './related.js';

const HANGUL = /[가-힣]/;
export const REGION_ORDER = ['동아시아', '동남아시아', '남아시아', '중앙아시아', '중동', '유럽', '아프리카', '아메리카', '오세아니아'];

/**
 * @param root 목록을 넣을 요소
 * @param h { anchor(item)→[lng,lat], area(item), name(item), curated(qid), period(item), eventSub(ev), onPolity(item, coords), onEvent(ev) }
 */
const SHOW = 8; // 지역마다 처음에 보이는 개수(나머지는 '더 보기')

export function createListView(root, h) {
  let lastKeySel = null;
  const expanded = new Set(); // 펼친 지역(다시 그려도 유지)
  let last = null; // 마지막 render 인자(펼칠 때 다시 그리기용)

  function polityKey(p) { return `p:${p.qid || p.id}`; }

  /** @param polities 그해 지도에 있는 나라, events 보이는 사건, year 지금 해(머리말용) */
  function render(polities, events, yearLabel) {
    last = [polities, events, yearLabel];
    // 같은 QID는 가장 넓은 조각 하나만
    const byQid = new Map();
    for (const p of polities) {
      const k = polityKey(p);
      const cur = byQid.get(k);
      if (!cur || h.area(p) > h.area(cur)) byQid.set(k, p);
    }
    const groups = new Map(REGION_ORDER.map((r) => [r, { events: [], polities: [], others: 0 }]));
    for (const ev of events) {
      const g = groups.get(regionOf(ev.lng, ev.lat));
      if (g) g.events.push(ev);
    }
    for (const p of byQid.values()) {
      const [lng, lat] = h.anchor(p);
      const g = groups.get(regionOf(lng, lat));
      if (!g) continue;
      const name = h.name(p);
      if (!name || !HANGUL.test(name)) { g.others++; continue; }
      g.polities.push({ p, name, lng, lat, korea: !!p.korea, cur: p.qid && h.curated(p.qid) ? 1 : 0, a: h.area(p) });
    }

    root.textContent = '';
    const head = document.createElement('p');
    head.className = 'list-head';
    head.textContent = `${yearLabel}의 세계`;
    root.appendChild(head);
    const grid = document.createElement('div');
    grid.className = 'list-grid';
    root.appendChild(grid);

    for (const [region, g] of groups) {
      if (!g.events.length && !g.polities.length && !g.others) continue;
      const sec = document.createElement('section');
      sec.className = 'list-region';
      const h3 = document.createElement('h3');
      h3.className = 'list-region-name';
      h3.textContent = region;
      sec.appendChild(h3);
      const ul = document.createElement('ul');
      ul.className = 'list-items';
      let count = 0;
      let hiddenN = 0;
      const open = expanded.has(region);
      // 고른 항목은 접혀 있어도 보이게
      const keep = (key) => open || count < SHOW || key === lastKeySel;
      g.events.sort((a, b) => a.year - b.year);
      for (const ev of g.events) {
        if (!keep(`e:${ev.id}`)) { hiddenN++; continue; }
        count++;
        const btn = item(`e:${ev.id}`, ev.name_ko, h.eventSub(ev), 'event');
        btn.addEventListener('click', () => h.onEvent(ev));
        ul.appendChild(wrap(btn));
      }
      g.polities.sort((a, b) => (b.korea - a.korea) || (b.cur - a.cur) || (b.a - a.a));
      for (const c of g.polities) {
        if (!keep(polityKey(c.p))) { hiddenN++; continue; }
        count++;
        const btn = item(polityKey(c.p), c.name, h.period(c.p), c.korea ? 'korea' : 'polity', rgba(colorFor(colorKey(c.p)), 0.95, false));
        btn.addEventListener('click', () => h.onPolity(c.p, { lat: c.lat, lng: c.lng }));
        ul.appendChild(wrap(btn));
      }
      sec.appendChild(ul);
      if (hiddenN || open) {
        const tog = document.createElement('button');
        tog.type = 'button';
        tog.className = 'list-more';
        tog.textContent = open ? '접기' : `${hiddenN}곳 더 보기`;
        tog.addEventListener('click', () => {
          if (open) expanded.delete(region); else expanded.add(region);
          if (last) render(...last);
        });
        sec.appendChild(tog);
      }
      if (g.others) {
        const more = document.createElement('p');
        more.className = 'list-others';
        more.textContent = `그 밖의 나라 ${g.others}곳`;
        sec.appendChild(more);
      }
      grid.appendChild(sec);
    }
    if (!grid.children.length) {
      const empty = document.createElement('p');
      empty.className = 'list-empty';
      empty.textContent = '이 해에는 기록이 적어요.';
      grid.appendChild(empty);
    }
    setSelected(lastKeySel);
  }

  function wrap(btn) {
    const li = document.createElement('li');
    li.appendChild(btn);
    return li;
  }

  function item(key, title, sub, kind, color) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `list-item k-${kind}`;
    btn.dataset.key = key;
    const dot = document.createElement('span');
    dot.className = 'list-dot';
    dot.setAttribute('aria-hidden', 'true');
    if (color) dot.style.background = color;
    const t = document.createElement('span');
    t.className = 'list-title';
    t.textContent = title;
    btn.append(dot, t);
    if (sub) {
      const s = document.createElement('span');
      s.className = 'list-sub';
      s.textContent = sub;
      btn.appendChild(s);
    }
    return btn;
  }

  /** @param key 'p:Q…' | 'e:id' | null */
  function setSelected(key) {
    lastKeySel = key;
    for (const b of root.querySelectorAll('.list-item')) {
      const on = key != null && b.dataset.key === key;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  return { render, setSelected };
}
