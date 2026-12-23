// 묶음 놀이: '차례로 놓기'와 '골라 담기'를 한 틀로(시안: _worktrees/play-sample-shots/가이드.md).
// 판과 오답은 playdata.js가 만든다. 빈 자리에 카드를 놓고 '다 했어요'를 누른다.
// 누르면 귤색 테두리 자리(다음 자리)로 가고, 끌면 원하는 자리로 간다. 놓은 카드를 누르면 되돌아온다.
import { KOREA } from './bundledata.js';
import { lineCap } from './playdata.js';

const NS = 'http://www.w3.org/2000/svg';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const icon = (id) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'tt-icon'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<use href="/kids-hub/shared/icons.svg#i-${id}"/>`; return s; };
/** 놀이 그림(놀이 단추와 도장이 같이 씀). Flow 그림이 올 때까지 자리만 비워 둔다(임시 그림은 배포본에 넣지 않음) */
const ART = { order: '', pick: '' };
export function art(kind, cls) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ART[kind];
  return s;
}
export function stamp(kind) { const n = el('span', 'pl-stamp'); n.append(art(kind, 'pl-art')); return n; }
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** play: { kind, ask, hub, make(fits) → 판들 }. 차례 판 = 바른 차례의 id, 골라 담기 판 = { right, cards }
 *  h: { lookup, pic(card, small), yearOf(card), story(판들) → [[id, 까닭]], name, fan(), onDone(), onClose() } */
export function startPlay(play, h) {
  const order = play.kind === 'order';
  const root = el('section', `pl ${play.kind}`);
  root.setAttribute('aria-label', order ? '차례로 놓기' : '골라 담기');
  const back = el('button', 'tt-btn tt-round tt-bare pl-back'); back.type = 'button'; back.setAttribute('aria-label', '묶음으로'); back.append(icon('back'));
  const hint = el('button', 'tt-btn tt-round tt-bare pl-hint'); hint.type = 'button'; hint.setAttribute('aria-label', '도와줘요'); hint.append(icon('hint'));
  const ask = el('h1', 'pl-ask', order ? '먼저 일어난 일부터' : play.ask);
  const dots = el('span', 'pl-dots');
  const head = el('div', 'pl-head');
  const top = el('header', 'pl-top'); top.append(back, head, hint);
  const board = el('div', 'pl-board');
  const say = el('p', 'pl-say'); say.setAttribute('aria-live', 'polite');
  head.append(ask, dots, say);
  const done = el('button', 'tt-btn tt-go pl-done', '다 했어요'); done.type = 'button';
  const foot = el('footer', 'pl-foot'); foot.append(done);
  root.append(top, board, foot);
  document.body.append(root);
  document.body.classList.add('pl-on');

  let round = 0, slots = [], holes = [], cards = [], right = [], phase = 'play', lockUntil = 0, helped = 0, timer = 0;
  const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  const cardIn = (box) => box.querySelector('.pl-card');
  const free = () => slots.filter((s) => !cardIn(s));
  function aim(s) { // 다음에 놓일 자리
    const t = s && !cardIn(s) ? s : free()[0];
    slots.forEach((n) => n.classList.toggle('next', phase === 'play' && n === t));
  }
  const paint = () => { aim(slots.find((s) => s.classList.contains('next'))); done.disabled = phase === 'play' && free().length > 0; };

  /** 카드를 다른 자리로. 그림 칸이 날아가는 것처럼(FLIP) */
  function move(card, to, from) {
    const p = card.firstChild;
    const a = from || p.getBoundingClientRect();
    to.append(card);
    card.style.transform = '';
    if (calm.matches) return;
    const b = p.getBoundingClientRect();
    card.style.zIndex = 5;
    const o = card.getBoundingClientRect();
    card.style.transformOrigin = `${b.left - o.left}px ${b.top - o.top}px`;
    card.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16, 1, .3, 1)' })
      .finished.finally(() => { card.style.zIndex = ''; });
  }
  const homeOf = (card) => holes[cards.indexOf(card)];
  function put(card, slot, rect) {
    const was = card.parentElement, old = cardIn(slot);
    if (old === card) return move(card, slot, rect);
    if (old) move(old, slots.includes(was) ? was : homeOf(old)); // 이미 놓인 카드와 자리 바꾸기
    move(card, slot, rect);
  }
  const fixed = (card) => card.classList.contains('ok');
  function tap(card) {
    if (phase !== 'play' || fixed(card) || card.classList.contains('gone')) return;
    say.textContent = '';
    if (slots.includes(card.parentElement)) { const s = card.parentElement; move(card, homeOf(card)); aim(s); } else {
      const s = slots.find((n) => n.classList.contains('next'));
      if (!s) return;
      put(card, s);
    }
    paint();
  }
  function grip(card) { // 누르기와 끌기를 한 손짓으로. 10px 넘게 움직이면 끌기
    let d = null, last = 0;
    card.addEventListener('pointerdown', (e) => {
      if (d || phase !== 'play' || fixed(card) || card.classList.contains('gone')) return;
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
      card.setPointerCapture(e.pointerId);
    });
    card.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      const x = e.clientX - d.x, y = e.clientY - d.y;
      if (!d.on && Math.hypot(x, y) < 10) return;
      d.on = true;
      card.classList.add('drag');
      card.style.transform = `translate(${x}px, ${y}px) scale(1.06)`;
    });
    const up = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const dragged = d.on;
      d = null; last = performance.now();
      if (!dragged) { if (e.type === 'pointerup') tap(card); return; }
      card.classList.remove('drag');
      const r = card.firstChild.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const near = slots.map((s) => { const q = s.getBoundingClientRect(); return [s, Math.max(q.left - cx, cx - q.right, q.top - cy, cy - q.bottom, 0)]; })
        .filter(([s, far]) => far < 36 && !(cardIn(s) && fixed(cardIn(s)))).sort((a, b) => a[1] - b[1])[0];
      if (e.type === 'pointerup' && near) put(card, near[0], r); else move(card, homeOf(card), r);
      paint();
    };
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', up);
    card.addEventListener('click', () => { if (performance.now() - last > 700) tap(card); }); // 키보드·읽어 주기. 손가락은 위에서 이미 받았다
  }

  function deal() {
    clearTimeout(timer);
    phase = 'play'; helped = 0; say.textContent = ''; done.textContent = '다 했어요'; hint.hidden = false;
    root.classList.remove('won');
    [...dots.children].forEach((n, i) => { n.classList.toggle('on', i === round); n.classList.toggle('past', i < round); });
    const r = play.rounds[round];
    right = order ? r : r.right;
    let ids = shuffle(order ? r : r.cards);
    if (order && ids.every((id, i) => id === r[i])) ids = [...ids.slice(1), ids[0]]; // 처음부터 맞게 놓이지 않게
    const line = el('div', 'pl-slots');
    slots = right.map((_, i) => { const s = el('div', 'pl-slot'); s.addEventListener('click', (e) => { if (e.target === s && phase === 'play') aim(s); }); s.dataset.i = i; return s; });
    line.append(...slots);
    const tray = el('div', 'pl-tray');
    cards = ids.map((id) => {
      const c = h.lookup(id), n = el('button', 'pl-card');
      n.type = 'button'; n.dataset.id = id; n.setAttribute('aria-label', c.name_ko); // 이름이 '…'로 줄어도 읽어 주기는 온전히
      const p = h.pic(c, false); p.classList.add('colored');
      n.append(p, el('span', 'pl-name', c.name_ko));
      if (order) n.append(el('span', 'pl-year', h.yearOf(c)));
      grip(n);
      return n;
    });
    holes = cards.map((n) => { const q = el('div', 'pl-hole'); q.append(n); return q; });
    tray.append(...holes);
    const place = el('div', 'pl-place');
    if (!order && play.hub) {
      const hub = el('div', 'pl-hub');
      if (play.hub === 'korea') hub.innerHTML = `<svg viewBox="0 0 ${KOREA.w} ${KOREA.h}" aria-hidden="true"><path d="${KOREA.d}"/></svg>`;
      else { const p = h.pic(h.lookup(play.hub), false); p.classList.add('colored'); hub.append(p); }
      place.append(hub);
    }
    place.append(line);
    board.style.setProperty('--n', slots.length);
    board.style.setProperty('--m', cards.length);
    board.dataset.m = cards.length;
    board.style.setProperty('--lines', lineCap(cards.length));
    board.replaceChildren(place, tray);
    paint();
  }

  const isRight = (card, i) => (order ? card.dataset.id === right[i] : right.includes(card.dataset.id));
  function mark(card) { card.classList.add('ok'); card.parentElement.classList.add('ok'); const k = el('span', 'pl-ok'); k.append(icon('check')); card.firstChild.after(k); }
  function check() {
    const bad = [];
    slots.forEach((s, i) => { const c = cardIn(s); if (fixed(c)) return; if (isRight(c, i)) mark(c); else bad.push(c); });
    if (!bad.length) return win();
    // 틀린 것만 제자리로. 빨간색·X표 없이, 살짝 기울었다 돌아간다
    phase = 'back';
    paint();
    const ok = slots.length - bad.length;
    say.textContent = ok ? `${ok}장 맞았어요!` : '다시 놓아 볼까요?';
    bad.forEach((c) => c.classList.add('oops'));
    later(() => { bad.forEach((c) => { c.classList.remove('oops'); move(c, homeOf(c)); }); phase = 'play'; paint(); }, calm.matches ? 300 : 900);
  }
  function win() {
    phase = 'won'; lockUntil = performance.now() + 700;
    root.classList.add('won'); hint.hidden = true;
    say.textContent = '';
    done.textContent = round < play.rounds.length - 1 ? '다음 판' : '이야기 보기';
    paint();
  }
  function help() {
    if (phase !== 'play') return;
    const out = cards.filter((c) => !fixed(c) && !c.classList.contains('gone'));
    if (order) {
      if (!helped) { // 첫 도움: 아직 안 맞은 맨 앞 카드를 제자리에
        const i = slots.findIndex((s) => !(cardIn(s) && fixed(cardIn(s))));
        const c = cards.find((n) => n.dataset.id === right[i]);
        put(c, slots[i]); mark(c);
      } else { // 그다음: 남은 카드 하나의 해를 잠깐
        const rest = out.filter((c) => homeOf(c).contains(c));
        const c = (rest.length ? rest : out)[(helped - 1) % (rest.length || out.length)];
        c.classList.add('peek'); setTimeout(() => c.classList.remove('peek'), 3500);
      }
    } else { // 오답 하나를 흐리게. 하나는 남긴다
      const w = out.filter((c) => !right.includes(c.dataset.id));
      if (w.length > 1) { const c = w[0]; if (!homeOf(c).contains(c)) move(c, homeOf(c)); c.classList.add('gone'); }
    }
    helped += 1;
    paint();
    if (!free().length && slots.every((s) => fixed(cardIn(s)))) win();
  }

  // ---- 이야기 한 바퀴: 카드가 차례대로 커지며 이름·해·까닭. 누르면 바로 다음 ----
  function story() {
    phase = 'story';
    root.classList.add('telling');
    dots.replaceChildren(); say.remove(); ask.textContent = h.name;
    const big = el('div', 'pl-big');
    const mini = el('div', 'pl-mini');
    const tale = h.story(play.rounds);
    const small = tale.map(([id]) => { const p = h.pic(h.lookup(id), true); p.classList.add('colored'); mini.append(p); return p; });
    board.replaceChildren(big, mini);
    foot.hidden = true;
    let i = -1;
    const next = () => {
      i += 1; lockUntil = performance.now() + 500;
      if (i >= tale.length) return end();
      const [id, why] = tale[i], c = h.lookup(id);
      const p = h.pic(c, false); p.classList.add('colored');
      const words = el('div', 'pl-words');
      words.append(el('p', 'pl-bigname', c.name_ko), el('p', 'pl-bigyear', h.yearOf(c)), el('p', 'pl-why', why || ''));
      big.replaceChildren(p, words);
      if (!calm.matches) big.animate([{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)' });
      small.forEach((n, k) => { n.classList.toggle('on', k === i); n.classList.toggle('past', k < i); });
      if (!calm.matches) later(next, 2600 + (why ? why.length * 90 : 0));
    };
    board.onclick = () => { if (phase === 'story' && performance.now() > lockUntil) next(); };
    next();
  }
  function end() {
    clearTimeout(timer);
    phase = 'end'; lockUntil = performance.now() + 700;
    root.classList.remove('telling'); root.classList.add('ended');
    const fan = h.fan(); fan.classList.add('pl-fan'); fan.append(stamp(play.kind));
    board.replaceChildren(fan);
    foot.hidden = false; done.textContent = '좋아요'; done.disabled = false;
    h.onDone();
  }
  function close() { clearTimeout(timer); root.remove(); document.body.classList.remove('pl-on'); removeEventListener('popstate', close); h.onClose(); }
  done.addEventListener('click', () => {
    if (performance.now() < lockUntil) return; // 빠르게 두 번 눌러 다음 판까지 넘어가지 않게
    if (phase === 'play') check();
    else if (phase === 'won') { lockUntil = performance.now() + 700; if (round < play.rounds.length - 1) { round += 1; deal(); } else story(); }
    else if (phase === 'end') close();
  });
  hint.addEventListener('click', help);
  back.addEventListener('click', close);
  addEventListener('popstate', close);

  // 이름이 칸에 드나: 그 판 장수(m)로 카드 칸을 한 번 깔아 폭을 재고, 같은 글꼴의 자로 줄 수를 센다
  const widths = {};
  const ruler = el('span', 'pl-name pl-ruler');
  root.append(ruler);
  function holeW(m) {
    if (widths[m] == null) {
      const tray = el('div', 'pl-tray');
      tray.append(...Array.from({ length: m }, () => el('div', 'pl-hole')));
      board.style.setProperty('--m', m); board.dataset.m = m;
      board.replaceChildren(el('div', 'pl-place'), tray);
      widths[m] = tray.firstChild.getBoundingClientRect().width;
    }
    return widths[m];
  }
  const word = el('span', 'pl-name pl-word');
  root.append(word);
  function fits(c, m) {
    const w = holeW(m);
    if (w < 56) return false; // 짧은 화면의 7·8장 판은 카드가 48px까지 작아진다. 아이 손가락에 너무 작아 장수를 줄인다
    // 낱말 하나가 칸보다 넓으면 가운데서 끊긴다('셰익스피/어'). 소수점 차이로도 끊기니 1px 여유를 둔다
    for (const t of c.name_ko.split(' ')) { word.textContent = t; if (word.getBoundingClientRect().width > w - 1) return false; }
    ruler.style.width = `${w}px`;
    ruler.textContent = c.name_ko;
    return Math.round(ruler.getBoundingClientRect().height / parseFloat(getComputedStyle(ruler).lineHeight)) <= lineCap(m);
  }
  const begin = () => {
    play.rounds = play.make(fits);
    ruler.remove(); word.remove();
    if (play.rounds.length > 1) dots.append(...play.rounds.map(() => el('i')));
    deal();
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(begin, begin);
}
