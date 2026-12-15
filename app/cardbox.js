// 카드 크게 보기: 연표에서 카드를 누르면 화면 가운데 카드 한 장(app/card.js 부품)을 연다.
// - 카드 안의 '문'(이어진 말·이어진 카드)을 누르면 같은 자리에서 그 카드로 바뀌고, '뒤로'로 돌아온다.
//   2026-12-10 사용자: 키워드로 옮겨 가면 어디서 왔는지 모르고 돌아갈 길이 없었다 →
//   카드 위에 지나온 길(박혁거세 › 신라 › …)을 보이고, 이름을 누르면 그 카드로 돌아간다.
//   '뒤로'에는 돌아갈 카드 이름을 쓰고, 돌아가면 그 카드의 뒷면(누른 자리)으로 돌아온다.
// - '지구본에서 보기'는 그 카드의 때·곳으로 지구본을 옮긴다(main.js가 한다).
// - 바깥(어두운 곳)이나 닫기, Esc로 닫는다.
// - open(card, { nav: [id…] })이면 카드를 옆으로 밀어 그 목록의 앞·다음 카드로 간다(카드 도감 폰 화면만 쓴다).

import { createCard } from './card.js';
import { checkChip, checkButton } from './checkui.js';

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/**
 * @param root 비어 있는 상자 요소(hidden)
 * @param h { lookup(id)→카드|null, linksOf(card)→이어진 카드 묶음(app/cardlinks.js), rels()→rel 말 표, onGlobe(card), onTimeline(card)→연표를 그 해에, onShow(id), beforeClose(cardEl, id)→Promise, placeholder(card)→요소|null }
 */
export function createCardBox(root, h) {
  root.classList.add('cardbox');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const slot = el('div', 'cardbox-slot');
  const bar = el('div', 'cardbox-bar');
  const backBtn = el('button', 'cardbox-btn', '◀ 뒤로');
  const globeBtn = el('button', 'cardbox-btn primary', '지구본에서 보기');
  const closeBtn = el('button', 'cardbox-btn', '닫기');
  // 차례로 보기(퀴즈 끝 '나온 카드 다시 보기'): open(card, { queue: [id…] })이면 '다음 카드'가 생긴다
  const nextBtn = el('button', 'cardbox-btn primary cardbox-next', '다음 카드 ›');
  for (const b of [backBtn, globeBtn, nextBtn, closeBtn]) b.type = 'button';
  // 확인 상태(2026-12-12): 카드 왼쪽 위 '미확인' 표시 + 관리자 '확인했어요' 단추(관리자가 아니면 숨김)
  let checkBtn = el('span');
  bar.append(backBtn, globeBtn, nextBtn, checkBtn, closeBtn);
  // 지나온 길: 처음 연 카드부터 지금 카드까지. 둘 이상일 때만 보인다
  const trail = el('nav', 'cardbox-trail');
  trail.setAttribute('aria-label', '지나온 카드');
  trail.hidden = true;
  root.append(trail, slot, bar);

  let current = null;
  let currentCard = null; // createCard가 돌려준 것(뒤집힘 상태를 읽고 쓴다)
  const history = []; // [{ id, flipped, why }] why = 다음 카드로 건너간 까닭(관계 말)
  let queue = [];
  let qpos = -1; // 차례에서 지금 몇 번째(이어진 카드로 건너가도 그대로)
  let nav = [];
  let npos = -1; // 밀어 넘기기 목록에서 지금 몇 번째(이어진 카드로 건너가도 그대로)

  function show(card, o = {}) {
    current = card;
    const c = createCard(card, {
      lookup: h.lookup,
      rels: h.rels(),
      placeholder: h.placeholder,
      linksOf: h.linksOf,
      onTimeline: h.onTimeline ? (c) => h.onTimeline(c) : null,
      onOpenCard: (id, why) => {
        const next = h.lookup(id);
        if (!next) return;
        history.push({ id: current.id, flipped: !!(currentCard && currentCard.el.classList.contains('flipped')), why: why || '' });
        show(next);
      },
    });
    currentCard = c;
    if (o.flipped) {
      // 돌아올 때는 뒤집는 움직임 없이 바로 뒷면
      c.el.classList.add('no-anim');
      c.flip(true);
      requestAnimationFrame(() => requestAnimationFrame(() => c.el.classList.remove('no-anim')));
    }
    slot.replaceChildren(c.el, checkChip(card.id, { float: true }));
    const nb = checkButton(card.id, 'cardbox-btn');
    checkBtn.replaceWith(nb);
    checkBtn = nb;
    renderTrail();
    // 카드 아래 덧붙임(퀴즈의 '옛날에는 어땠을까?' 시대 지도 등). h.extra(card)가 요소를 주면
    const more = h.extra && h.extra(card);
    if (more) { more.classList.add('cardbox-extra'); slot.append(more); }
    slot.classList.toggle('has-extra', !!more);
    root.setAttribute('aria-label', card.name_ko);
    backBtn.hidden = !history.length;
    if (history.length) {
      const prev = h.lookup(history[history.length - 1].id);
      backBtn.textContent = prev ? `◀ ${prev.name_ko}` : '◀ 뒤로';
      backBtn.setAttribute('aria-label', prev ? `${prev.name_ko} 카드로 돌아가기` : '뒤로');
    }
    globeBtn.hidden = !hasPlace(card);
    nextBtn.hidden = !(qpos >= 0 && qpos < queue.length - 1);
    if (!nextBtn.hidden) nextBtn.textContent = `다음 카드 › ${qpos + 2}/${queue.length}`;
    if (h.onShow) h.onShow(card.id);
  }

  function hasPlace(c) {
    return !!(c.where && Number.isFinite(c.where.lat) && Number.isFinite(c.where.lng));
  }

  function open(card, o = {}) {
    // 닫는 움직임 중에 다시 열면 그 닫기는 취소(끝나도 새 카드를 지우지 않게)
    closeToken++;
    closing = false;
    root.classList.remove('closing');
    history.length = 0;
    queue = Array.isArray(o.queue) ? o.queue.slice() : [];
    qpos = queue.indexOf(card.id);
    nav = Array.isArray(o.nav) ? o.nav : [];
    npos = nav.indexOf(card.id);
    root.hidden = false;
    show(card);
    closeBtn.focus({ preventScroll: true });
  }

  // h.beforeClose(cardEl) → Promise: 닫기 전 움직임(카드 모아보기의 '제자리로 줄어들기'). 없으면 바로 닫는다.
  let closing = false;
  let closeToken = 0;
  function finish() {
    root.hidden = true;
    root.classList.remove('closing');
    slot.replaceChildren();
    trail.replaceChildren();
    trail.hidden = true;
    current = null;
    currentCard = null;
    closing = false;
  }
  function close() {
    if (root.hidden || closing) return;
    const cardEl = slot.firstElementChild;
    if (!h.beforeClose || !cardEl) { finish(); return; }
    closing = true;
    root.classList.add('closing');
    const t = ++closeToken;
    let p;
    try { p = Promise.resolve(h.beforeClose(cardEl, current && current.id)); } catch { p = Promise.resolve(); }
    // 움직임이 멈춰도 닫히게 안전망
    Promise.race([p, new Promise((r) => setTimeout(r, 900))]).catch(() => {}).then(() => { if (t === closeToken) finish(); });
  }

  function renderTrail() {
    trail.replaceChildren();
    trail.hidden = !history.length;
    if (!history.length) return;
    // 길면 앞쪽을 줄인다(처음 카드 … 마지막 셋)
    const steps = history.map((s, i) => ({ ...s, i }));
    const shown = steps.length > 4 ? [steps[0], null, ...steps.slice(-3)] : steps;
    for (const s of shown) {
      if (!s) { trail.append(el('span', 'cardbox-trail-gap', '…')); continue; }
      const c = h.lookup(s.id);
      const b = el('button', 'cardbox-trail-step', c ? c.name_ko : s.id);
      b.type = 'button';
      b.setAttribute('aria-label', `${c ? c.name_ko : ''} 카드로 돌아가기`);
      b.addEventListener('click', () => goBack(s.i));
      trail.append(b);
      // 건너간 까닭(관계 말)을 화살표 아래 작게
      const arrow = el('span', 'cardbox-trail-arrow');
      arrow.append(el('span', 'cardbox-trail-why', s.why || ''), el('span', 'cardbox-trail-ar', '›'));
      trail.append(arrow);
    }
    trail.append(el('span', 'cardbox-trail-now', current.name_ko));
    // 오른쪽 끝(지금 카드)이 보이게
    trail.scrollLeft = trail.scrollWidth;
  }
  /** 지나온 길의 i번째 카드로 돌아간다(그 뒤 길은 지운다) */
  function goBack(i) {
    const s = history[i];
    if (!s) return;
    history.length = i;
    const c = h.lookup(s.id);
    if (c) show(c, { flipped: s.flipped });
  }

  backBtn.addEventListener('click', () => goBack(history.length - 1));
  globeBtn.addEventListener('click', () => { if (current) h.onGlobe(current); });
  nextBtn.addEventListener('click', () => {
    // 이어진 카드로 건너갔다가도 '다음 카드'는 차례의 다음 카드로
    const c = h.lookup(queue[qpos + 1]);
    if (!c) return;
    qpos += 1;
    history.length = 0;
    show(c);
  });
  // 옆으로 밀기 → 앞·다음 카드(긁기는 scratch.js가 pointerdown을 멈춰 여기로 오지 않는다)
  let sw = null;
  slot.addEventListener('pointerdown', (e) => { sw = npos >= 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  slot.addEventListener('pointerup', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    const quick = performance.now() - sw.t < 600;
    sw = null;
    if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const c = h.lookup(nav[npos + (dx < 0 ? 1 : -1)]);
    if (!c) return;
    npos += dx < 0 ? 1 : -1;
    history.length = 0;
    show(c);
  });
  slot.addEventListener('pointercancel', () => { sw = null; });
  closeBtn.addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) close(); });

  return { open, close, get isOpen() { return !root.hidden; } };
}
