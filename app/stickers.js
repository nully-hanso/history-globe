// 퀴즈 스티커: 스티커 책과 스티커판 셋(지도판·시대판·자유판). quiz.js에서 떼어 냄(2026-12-09).
// 기록(store.picks·stickers·boards)은 quiz.js의 store를 그대로 쓴다. 글은 모두 textContent로만 넣는다.
// quiz.js가 initStickers()로 도우미를 넘겨 준다(이 파일은 quiz.js를 import하지 않는다: 서로 부르기 고리 없게).

let D, RM, allStickers, backRow, btn, countryBy, countryCenter, el, faceNode, flagNode, getRegion, home, imgNode, kEraBy, landmarkBy, landmarkPic, moreBtn, openCard, pendingPick, personBy, refExists, refName, saveStore, screen, store;
export function initStickers(ctx) {
  ({ D, RM, allStickers, backRow, btn, countryBy, countryCenter, el, faceNode, flagNode, getRegion, home, imgNode, kEraBy, landmarkBy, landmarkPic, moreBtn, openCard, pendingPick, personBy, refExists, refName, saveStore, screen, store } = ctx);
}

// ---------- 스티커 ----------
export function stickerNode(st, cls = '') {
  const box = el('span', `qst k-${st.kind} ${cls}`);
  if (st.kind === 'country') box.appendChild(flagNode(st.id, 'qst-flag'));
  else if (st.kind === 'landmark') {
    const l = landmarkBy(st.id);
    box.appendChild(imgNode(l ? landmarkPic(l) : null, 'qst-pic', '🏛️'));
  } else if (st.kind === 'person') {
    const p = personBy(st.id);
    box.appendChild(p ? faceNode(p, 'qst-face') : el('span', 'qpic-fallback', '🧑'));
  } else box.appendChild(el('span', 'qst-emoji', st.id));
  return box;
}
function stickerLabel(st) { return st.kind === 'emoji' ? '보너스 스티커' : refName(st); }
function stickerUsable(st) { return st.kind === 'emoji' || refExists(st); }

export function stickerBook() {
  const main = screen('is-list');
  const wrap = el('div', 'qlist');
  wrap.appendChild(backRow('스티커 책', home));
  pendingPick(wrap);
  const all = allStickers().filter(stickerUsable);
  wrap.appendChild(el('p', 'qnote-lead', `모은 스티커 ${all.length}개`));
  const boards = el('div', 'qboards');
  boards.append(
    moreBtn('🗺️', '지도판', '나라·랜드마크를 제자리에', () => board('map')),
    moreBtn('📜', '시대판', '인물을 그 시대에', () => board('era')),
    moreBtn('🎨', '자유판', '마음대로 꾸미기', () => board('free')),
  );
  wrap.appendChild(boards);
  const grid = el('div', 'qbook');
  for (const s of all) {
    const b = el('button', 'qbook-item');
    b.type = 'button';
    b.setAttribute('aria-label', stickerLabel(s));
    b.appendChild(stickerNode(s, 'qst-md'));
    if (s.kind !== 'emoji') b.addEventListener('click', () => openCard(s));
    else b.disabled = true;
    grid.appendChild(b);
  }
  if (!all.length) grid.appendChild(el('p', 'qbook-empty', '아직 없어요. 퀴즈를 풀어 모아 봐요!'));
  wrap.appendChild(grid);
  main.appendChild(wrap);
}

// ---------- 스티커판 ----------
// 끌기: 손가락/마우스 모두 Pointer Events. 트레이 스티커는 가로로 밀면 트레이가 넘어가고(touch-action: pan-x),
// 위로 끌면 스티커가 따라온다.
function trayDrag(node, st, onDrop) {
  node.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const id = e.pointerId;
    const sx = e.clientX;
    const sy = e.clientY;
    let ghost = null;
    const move = (ev) => {
      if (ev.pointerId !== id) return;
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
        ghost = stickerNode(st, 'qghost');
        document.body.appendChild(ghost);
        node.classList.add('lifted');
      }
      ghost.style.left = `${ev.clientX}px`;
      ghost.style.top = `${ev.clientY}px`;
    };
    const end = (ev, ok) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      node.classList.remove('lifted');
      if (ghost) { ghost.remove(); if (ok) onDrop(ev.clientX, ev.clientY); }
    };
    const up = (ev) => end(ev, true);
    const cancel = (ev) => end(ev, false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  });
}
function celebrate(host, x, y) {
  if (RM()) {
    const g = el('span', 'qglow');
    g.style.left = `${x}px`; g.style.top = `${y}px`;
    host.appendChild(g);
    setTimeout(() => g.remove(), 700);
    return;
  }
  const marks = ['⭐', '✨', '🎉', '⭐', '✨', '💫', '⭐', '✨'];
  marks.forEach((m, k) => {
    const s = el('span', 'qburst', m);
    const a = (k / marks.length) * Math.PI * 2;
    s.style.left = `${x}px`; s.style.top = `${y}px`;
    s.style.setProperty('--dx', `${Math.cos(a) * 56}px`);
    s.style.setProperty('--dy', `${Math.sin(a) * 56}px`);
    host.appendChild(s);
    setTimeout(() => s.remove(), 800);
  });
}
/** 맞혔을 때 가벼운 색종이 (움직임 줄이기면 안 함) */
export function confetti(host) {
  if (RM()) return;
  const colors = ['#ffd36b', '#ff8fa3', '#7fe0a0', '#8fc8ff', '#c9a0ff'];
  for (let k = 0; k < 26; k++) {
    const c = el('span', 'qconfetti');
    c.style.left = `${8 + Math.random() * 84}%`;
    c.style.background = colors[k % colors.length];
    c.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
    c.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
    c.style.animationDelay = `${Math.random() * 0.25}s`;
    host.appendChild(c);
    setTimeout(() => c.remove(), 1700);
  }
}
function toast(host, text) {
  const t = el('p', 'qtoast', text);
  t.setAttribute('role', 'status');
  host.appendChild(t);
  setTimeout(() => t.remove(), 1800);
}

function boardShell(kind, title) {
  const main = screen('is-board');
  const wrap = el('div', 'qboard-screen');
  const bar = backRow(title, stickerBook, '스티커 책');
  wrap.appendChild(bar);
  const area = el('div', 'qboard-area');
  const surface = el('div', `qboard qboard-${kind}`);
  area.appendChild(surface);
  const tray = el('div', 'qtray scroll-x');
  tray.setAttribute('aria-label', '붙일 스티커');
  wrap.append(area, tray);
  main.appendChild(wrap);
  return { bar, area, surface, tray };
}
/** 판을 영역 안에 비율 맞춰 넣는다 */
let fitPrev = null; // 판은 한 번에 하나: 앞 판의 resize 듣기를 떼야 떠난 판이 메모리에 남지 않는다
function fitBoard(area, surface, ratio, onFit) {
  if (fitPrev) window.removeEventListener('resize', fitPrev);
  const fit = () => {
    if (!surface.isConnected) { window.removeEventListener('resize', fit); fitPrev = null; return; }
    const r = area.getBoundingClientRect();
    let w = r.width;
    let h = w / ratio;
    if (h > r.height) { h = r.height; w = h * ratio; }
    surface.style.width = `${Math.floor(w)}px`;
    surface.style.height = `${Math.floor(h)}px`;
    if (onFit) onFit();
  };
  fit();
  window.addEventListener('resize', fit);
  fitPrev = fit;
}
function fillTray(tray, list, makeDrop, emptyText) {
  tray.textContent = '';
  if (!list.length) { tray.appendChild(el('p', 'qtray-empty', emptyText)); return; }
  for (const st of list) {
    const n = stickerNode(st, 'qst-tray');
    n.setAttribute('role', 'img');
    n.setAttribute('aria-label', `${stickerLabel(st)} 스티커, 끌어서 붙이기`);
    trayDrag(n, st, makeDrop(st));
    tray.appendChild(n);
  }
}

function board(kind) {
  if (kind === 'map') mapBoard();
  else if (kind === 'era') eraBoard();
  else freeBoard();
}

// 지도판: 정거원통 세계 지도(data/relief_toy.webp, 경도 -180~180, 위도 90~-90) 위 자리에 맞춰 붙인다
async function mapBoard() {
  const { area, surface, tray } = boardShell('map', '지도판');
  surface.setAttribute('aria-label', '세계 지도판');
  fitBoard(area, surface, 2);
  const mine = allStickers().filter((s) => (s.kind === 'country' || s.kind === 'landmark') && refExists(s));
  // 자리(경위도)
  const pos = new Map();
  await Promise.all(mine.map(async (s) => {
    if (s.kind === 'landmark') {
      const f = D.lmFull.get(s.id);
      if (f && Number.isFinite(f.lat) && Number.isFinite(f.lon)) pos.set(s.uid, { lat: f.lat, lng: f.lon });
    } else {
      const c = countryBy(s.id);
      const reg = await getRegion(s.id);
      const p = countryCenter(c, reg);
      if (p) pos.set(s.uid, p);
    }
  }));
  if (!surface.isConnected) return;
  const xy = (p) => ({ x: ((p.lng + 180) / 360) * 100, y: ((90 - p.lat) / 180) * 100 });
  const slots = new Map();
  for (const s of mine) {
    const p = pos.get(s.uid);
    if (!p) continue;
    const { x, y } = xy(p);
    const slot = el('div', 'qslot');
    slot.style.left = `${x}%`;
    slot.style.top = `${y}%`;
    surface.appendChild(slot);
    slots.set(s.uid, slot);
    if (store.boards.map[s.uid]) placeOnSlot(s, slot);
  }
  function placeOnSlot(s, slot) {
    slot.classList.add('filled');
    slot.textContent = '';
    const n = stickerNode(s, 'qst-placed');
    const b = el('button', 'qplaced');
    b.type = 'button';
    b.setAttribute('aria-label', `${stickerLabel(s)} 카드 보기`);
    b.appendChild(n);
    b.addEventListener('click', () => openCard(s));
    slot.appendChild(b);
  }
  const refill = () => fillTray(tray, mine.filter((s) => slots.has(s.uid) && !store.boards.map[s.uid]), (s) => (x, y) => {
    const slot = slots.get(s.uid);
    const sr = slot.getBoundingClientRect();
    const br = surface.getBoundingClientRect();
    const cx = sr.left + sr.width / 2;
    const cy = sr.top + sr.height / 2;
    const near = Math.max(48, br.width * 0.06);
    if (Math.hypot(x - cx, y - cy) <= near) {
      store.boards.map[s.uid] = true;
      saveStore();
      placeOnSlot(s, slot);
      celebrate(surface, cx - br.left, cy - br.top);
      refill();
    } else {
      slot.classList.remove('hint');
      void slot.offsetWidth;
      slot.classList.add('hint');
      toast(area, '반짝이는 자리에 붙여 봐요!');
    }
  }, mine.length ? '모두 붙였어요! 🎉' : '나라나 랜드마크 스티커를 모으면 여기에 나와요.');
  refill();
}

// 시대판: content/eras.json 시대 띠. 인물 스티커는 자기 시대 칸에 붙는다
function personBand(p) {
  const ke = kEraBy(p.era);
  const y = ke ? ke.year : null;
  if (y == null) return -1;
  return D.eras.findIndex((e) => y >= e.from && y <= e.to);
}
function eraBoard() {
  const { area, surface, tray } = boardShell('era', '시대판');
  surface.setAttribute('aria-label', '한국사 시대판');
  fitBoard(area, surface, 2.2);
  const bands = D.eras.map((e) => {
    const b = el('div', 'qband');
    b.style.setProperty('--era', /^#[0-9a-f]{3,8}$/i.test(e.color || '') ? e.color : '#5b7fa6');
    const head = el('div', 'qband-head');
    head.append(el('span', 'qband-name', e.name), el('span', 'qband-year', e.from < 0 ? `기원전 ${-e.from}` : `${e.from}`));
    const cells = el('div', 'qband-cells');
    b.append(head, cells);
    surface.appendChild(b);
    return { b, cells };
  });
  const mine = allStickers().filter((s) => s.kind === 'person' && refExists(s));
  function place(s) {
    const k = personBand(personBy(s.id));
    if (k < 0) return;
    const btnP = el('button', 'qplaced');
    btnP.type = 'button';
    btnP.setAttribute('aria-label', `${stickerLabel(s)} 카드 보기`);
    btnP.appendChild(stickerNode(s, 'qst-band'));
    btnP.addEventListener('click', () => openCard(s));
    bands[k].cells.appendChild(btnP);
  }
  for (const s of mine) if (store.boards.era[s.uid]) place(s);
  const refill = () => fillTray(tray, mine.filter((s) => !store.boards.era[s.uid] && personBand(personBy(s.id)) >= 0), (s) => (x, y) => {
    const k = personBand(personBy(s.id));
    const br = surface.getBoundingClientRect();
    const inside = y >= br.top && y <= br.bottom;
    const hit = inside ? bands.findIndex(({ b }) => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right; }) : -1;
    if (hit === k) {
      store.boards.era[s.uid] = true;
      saveStore();
      place(s);
      const r = bands[k].b.getBoundingClientRect();
      celebrate(surface, r.left - br.left + r.width / 2, y - br.top);
      refill();
    } else {
      const band = bands[k].b;
      band.classList.remove('hint');
      void band.offsetWidth;
      band.classList.add('hint');
      toast(area, `${D.eras[k].name} 시대 칸에 붙여 봐요!`);
    }
  }, mine.length ? '모두 붙였어요! 🎉' : '인물 스티커를 모으면 여기에 나와요.');
  refill();
}

// 자유판: 배경 고르기, 아무 데나 붙이기, 크기(두 손가락 또는 +/−), 휴지통으로 끌면 떼기
const BGS = [
  { id: 'sky', name: '하늘' }, { id: 'grass', name: '풀밭' }, { id: 'night', name: '밤하늘' },
  { id: 'sand', name: '모래' }, { id: 'map', name: '지도' },
];
function freeBoard() {
  const { bar, area, surface, tray } = boardShell('free', '자유판');
  const F = store.boards.free;
  surface.setAttribute('aria-label', '자유판');
  const setBg = (id) => { surface.dataset.bg = BGS.some((b) => b.id === id) ? id : 'sky'; };
  setBg(F.bg);
  const pick = el('div', 'qbg-pick');
  for (const b of BGS) {
    const x = btn(`qbg qbg-${b.id}${F.bg === b.id ? ' on' : ''}`, b.name, () => {
      F.bg = b.id; saveStore(); setBg(b.id);
      for (const y of pick.children) y.classList.toggle('on', y === x);
    }, `배경 ${b.name}`);
    pick.appendChild(x);
  }
  bar.appendChild(pick);
  const views = new Set(); // 판 크기가 바뀌면 이모지 글자 크기를 다시 맞춘다
  fitBoard(area, surface, 1.9, () => views.forEach((v) => layout(v)));
  const bin = el('div', 'qbin', '🗑️');
  bin.setAttribute('aria-label', '휴지통: 여기로 끌면 떼어져요');
  surface.appendChild(bin);
  const byUid = new Map(allStickers().filter(stickerUsable).map((s) => [s.uid, s]));
  // 지금 못 쓰는 스티커(데이터를 못 읽었거나 빠진 인물)는 그리지만 않고 기록에는 남긴다. 다음에 돌아오면 다시 보인다
  F.items = F.items.filter((it) => Number.isFinite(it.x) && Number.isFinite(it.y));
  let selected = null;
  let topZ = 2;
  const tools = el('div', 'qtools');
  tools.hidden = true;
  const clampS = (s) => Math.max(0.05, Math.min(0.32, s));
  const resize = (d) => { if (!selected) return; selected.it.s = clampS(selected.it.s * d); layout(selected); saveStore(); placeTools(); };
  tools.append(btn('qtool', '−', () => resize(1 / 1.2), '작게'), btn('qtool', '+', () => resize(1.2), '크게'));
  surface.appendChild(tools);
  function layout(v) {
    v.node.style.left = `${v.it.x * 100}%`;
    v.node.style.top = `${v.it.y * 100}%`;
    v.node.style.width = `${v.it.s * 100}%`;
    v.node.style.fontSize = `${Math.round(v.it.s * (surface.clientWidth || 800) * 0.8)}px`;
  }
  function placeTools() {
    if (!selected) { tools.hidden = true; return; }
    tools.hidden = false;
    tools.style.left = `${selected.it.x * 100}%`;
    tools.style.top = `${Math.min(0.9, selected.it.y + selected.it.s * 1.9 * 0.5 + 0.02) * 100}%`;
  }
  function select(v) {
    if (selected) selected.node.classList.remove('on');
    selected = v;
    if (v) v.node.classList.add('on');
    placeTools();
  }
  function addItem(it) {
    const st = byUid.get(it.uid);
    const node = stickerNode(st, 'qst-free');
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `${stickerLabel(st)} 스티커`);
    const v = { it, node };
    views.add(v);
    layout(v);
    surface.insertBefore(node, bin);
    const ptrs = new Map();
    let start = null;
    node.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      node.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      select(v);
      const br = surface.getBoundingClientRect();
      const pts = [...ptrs.values()];
      start = { it: { ...it }, br, pts: pts.map((p) => ({ ...p })), dist: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0 };
      node.style.zIndex = String(++topZ); // 맨 위로 (DOM을 옮기면 포인터 잡기가 풀리므로 z-index로)
    });
    node.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId) || !start) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...ptrs.values()];
      if (pts.length > 1 && start.dist > 0) {
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        it.s = clampS(start.it.s * (d / start.dist));
      } else if (pts.length === 1 && start.pts.length === 1) {
        it.x = Math.max(0, Math.min(1, start.it.x + (pts[0].x - start.pts[0].x) / start.br.width));
        it.y = Math.max(0, Math.min(1, start.it.y + (pts[0].y - start.pts[0].y) / start.br.height));
        const b = bin.getBoundingClientRect();
        bin.classList.toggle('over', e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom);
      }
      layout(v);
      placeTools();
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      const b = bin.getBoundingClientRect();
      const overBin = e.type === 'pointerup' && ptrs.size === 0 && e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
      bin.classList.remove('over');
      if (overBin) {
        F.items = F.items.filter((x) => x !== it);
        views.delete(v);
        node.remove();
        select(null);
        saveStore();
        refill();
        return;
      }
      // 손가락 하나가 남으면 거기서부터 다시 끌기
      const pts = [...ptrs.values()];
      start = pts.length ? { it: { ...it }, br: surface.getBoundingClientRect(), pts: pts.map((p) => ({ ...p })), dist: 0 } : null;
      saveStore();
    };
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    return v;
  }
  surface.addEventListener('pointerdown', (e) => { if (e.target === surface) select(null); });
  for (const it of F.items) if (byUid.has(it.uid)) addItem(it);
  const refill = () => fillTray(tray, [...byUid.values()].filter((s) => !F.items.some((it) => it.uid === s.uid)), (s) => (x, y) => {
    const br = surface.getBoundingClientRect();
    if (x < br.left || x > br.right || y < br.top || y > br.bottom) return;
    const it = { uid: s.uid, x: (x - br.left) / br.width, y: (y - br.top) / br.height, s: 0.1 };
    F.items.push(it);
    saveStore();
    select(addItem(it));
    refill();
  }, byUid.size ? '스티커를 모두 붙였어요!' : '퀴즈를 풀어 스티커를 모아 봐요!');
  refill();
}
