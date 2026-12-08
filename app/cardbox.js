// 카드 크게 보기: 연표에서 카드를 누르면 화면 가운데 카드 한 장(app/card.js 부품)을 연다.
// - 카드 안의 '문'(이어진 말·이어진 카드)을 누르면 같은 자리에서 그 카드로 바뀌고, '뒤로'로 돌아온다.
// - '지구본에서 보기'는 그 카드의 때·곳으로 지구본을 옮긴다(main.js가 한다).
// - 바깥(어두운 곳)이나 닫기, Esc로 닫는다.

import { createCard } from './card.js';

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/**
 * @param root 비어 있는 상자 요소(hidden)
 * @param h { lookup(id)→카드|null, linksOf(card)→이어진 카드 묶음(app/cardlinks.js), rels()→rel 말 표, onGlobe(card), onShow(id), hasModel(card), onModel(card), beforeClose(cardEl, id)→Promise, placeholder(card)→요소|null }
 */
export function createCardBox(root, h) {
  root.classList.add('cardbox');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const slot = el('div', 'cardbox-slot');
  const bar = el('div', 'cardbox-bar');
  const backBtn = el('button', 'cardbox-btn', '◀ 뒤로');
  const globeBtn = el('button', 'cardbox-btn primary', '🌏 지구본에서 보기');
  const modelBtn = el('button', 'cardbox-btn', '🧊 3D로 돌려 보기');
  const closeBtn = el('button', 'cardbox-btn', '닫기');
  // 차례로 보기(퀴즈 끝 '나온 카드 다시 보기'): open(card, { queue: [id…] })이면 '다음 카드'가 생긴다
  const nextBtn = el('button', 'cardbox-btn primary cardbox-next', '다음 카드 ›');
  for (const b of [backBtn, globeBtn, modelBtn, nextBtn, closeBtn]) b.type = 'button';
  bar.append(backBtn, globeBtn, modelBtn, nextBtn, closeBtn);
  root.append(slot, bar);

  let current = null;
  const history = [];
  let queue = [];
  let qpos = -1; // 차례에서 지금 몇 번째(이어진 카드로 건너가도 그대로)

  function show(card) {
    current = card;
    const c = createCard(card, {
      lookup: h.lookup,
      rels: h.rels(),
      placeholder: h.placeholder,
      linksOf: h.linksOf,
      onOpenCard: (id) => {
        const next = h.lookup(id);
        if (!next) return;
        history.push(current.id);
        show(next);
      },
    });
    slot.replaceChildren(c.el);
    // 카드 아래 덧붙임(퀴즈의 '옛날에는 어땠을까?' 시대 지도 등). h.extra(card)가 요소를 주면
    const more = h.extra && h.extra(card);
    if (more) { more.classList.add('cardbox-extra'); slot.append(more); }
    slot.classList.toggle('has-extra', !!more);
    root.setAttribute('aria-label', card.name_ko);
    backBtn.hidden = !history.length;
    globeBtn.hidden = !hasPlace(card);
    modelBtn.hidden = !(h.hasModel && h.hasModel(card));
    nextBtn.hidden = !(qpos >= 0 && qpos < queue.length - 1);
    if (!nextBtn.hidden) nextBtn.textContent = `다음 카드 › ${qpos + 2}/${queue.length}`;
    if (h.onShow) h.onShow(card.id);
  }

  function hasPlace(c) {
    return !!(c.where && Number.isFinite(c.where.lat) && Number.isFinite(c.where.lng));
  }

  function open(card, o = {}) {
    history.length = 0;
    queue = Array.isArray(o.queue) ? o.queue.slice() : [];
    qpos = queue.indexOf(card.id);
    root.hidden = false;
    show(card);
    closeBtn.focus({ preventScroll: true });
  }

  // h.beforeClose(cardEl) → Promise: 닫기 전 움직임(카드 모아보기의 '제자리로 줄어들기'). 없으면 바로 닫는다.
  let closing = false;
  function finish() {
    root.hidden = true;
    root.classList.remove('closing');
    slot.replaceChildren();
    current = null;
    closing = false;
  }
  function close() {
    if (root.hidden || closing) return;
    const cardEl = slot.firstElementChild;
    if (!h.beforeClose || !cardEl) { finish(); return; }
    closing = true;
    root.classList.add('closing');
    let p;
    try { p = Promise.resolve(h.beforeClose(cardEl, current && current.id)); } catch { p = Promise.resolve(); }
    // 움직임이 멈춰도 닫히게 안전망
    Promise.race([p, new Promise((r) => setTimeout(r, 900))]).catch(() => {}).then(finish);
  }

  backBtn.addEventListener('click', () => {
    const id = history.pop();
    const c = id && h.lookup(id);
    if (c) show(c);
  });
  globeBtn.addEventListener('click', () => { if (current) h.onGlobe(current); });
  modelBtn.addEventListener('click', () => { if (current && h.onModel) h.onModel(current); });
  nextBtn.addEventListener('click', () => {
    // 이어진 카드로 건너갔다가도 '다음 카드'는 차례의 다음 카드로
    const c = h.lookup(queue[qpos + 1]);
    if (!c) return;
    qpos += 1;
    history.length = 0;
    show(c);
  });
  closeBtn.addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) close(); });

  return { open, close, get isOpen() { return !root.hidden; } };
}
