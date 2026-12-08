// 지구본 옆 창의 작은 카드(보기 화면 6단계): 큰 카드(card.js)의 앞면 그림 + 뒷면 글을 한 화면에.
// - 가린 말은 여기서 눌러도 열리고, 큰 카드와 같은 기록(localStorage)을 쓴다.
// - 그림은 아직 색을 찾지 않았으면 흑백. 긁기는 큰 카드에서만(그림을 누르면 큰 카드가 열린다).
// - 열린 말 중 다른 카드로 이어지는 말(문)은 한 번 더 누르면 그 카드로.
// - 글은 모두 textContent로만 넣는다.

import { splitText, metaLine, loadCardState, saveCardState } from './card.js';

const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소' };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** 카드의 대표 그림(있으면): main 우선, 없으면 갤러리 첫 장 */
export function mainImage(card) {
  const list = (card.images || []).filter((im) => im && typeof im.src === 'string' && im.src);
  return list.find((im) => im.main) || list.find((im) => (im.use || []).includes('gallery')) || null;
}

/**
 * @param card CONTRACT 형식 카드
 * @param h { onOpen(id) 큰 카드 열기, placeholder(card) 그림 없을 때 요소 }
 */
export function createCardPeek(card, h = {}) {
  const st = loadCardState(card.id);
  const hidden = Array.isArray(card.hidden) ? card.hidden : [];
  const im = mainImage(card);
  const noAlter = !!(im && im.no_alter);
  const root = el('div', `peek t-${card.type}`);

  const placeholder = () => (h.placeholder && h.placeholder(card)) || el('span', 'peek-ph', TYPE_KO[card.type] || '');
  // 그림: 누르면 큰 카드(긁기·갤러리·뒷면 이어진 카드)
  const pic = el('button', 'peek-pic');
  pic.type = 'button';
  pic.setAttribute('aria-label', `${card.name_ko} 큰 카드로 보기`);
  if (im) {
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.src = im.src;
    img.className = card.type === 'place' ? 'fit-contain' : 'fit-cover';
    img.onerror = () => { img.remove(); pic.classList.add('no-img'); pic.prepend(placeholder()); };
    pic.append(img);
  } else {
    pic.classList.add('no-img');
    pic.append(placeholder());
  }
  pic.append(el('span', 'peek-type', TYPE_KO[card.type] || ''));
  const hint = el('span', 'peek-hint');
  pic.append(hint);
  pic.addEventListener('click', () => h.onOpen && h.onOpen(card.id));

  const name = el('h2', 'peek-name', card.name_ko);
  const meta = el('p', 'peek-meta', metaLine(card));
  if (!meta.textContent) meta.hidden = true;

  const text = el('p', 'peek-text');
  const done = new Set();
  for (const part of splitText(card.kid_text || '', hidden)) {
    if (part.text != null) { text.append(part.text); continue; }
    const hd = hidden[part.index];
    done.add(part.index);
    const chip = el('button', 'peek-hide');
    chip.type = 'button';
    chip.append(el('span', 'peek-hide-word', part.hide), el('span', 'peek-hide-lid'));
    if (hd.to) chip.classList.add('door');
    const isOpen = st.opened.has(part.index);
    if (isOpen) chip.classList.add('open');
    chip.setAttribute('aria-label', isOpen ? part.hide : '가린 말, 눌러서 열기');
    chip.addEventListener('click', () => {
      if (!st.opened.has(part.index)) {
        st.opened.add(part.index);
        saveCardState(card.id, st);
        chip.classList.add('open', 'just');
        chip.setAttribute('aria-label', part.hide);
        setTimeout(() => chip.classList.remove('just'), 700);
        update();
        return;
      }
      if (hd.to && h.onOpen) h.onOpen(hd.to);
    });
    text.append(chip);
  }
  // 글 안에 없는 말은 찾은 것으로 친다(큰 카드와 같이)
  hidden.forEach((_, i) => { if (!done.has(i)) st.opened.add(i); });

  function update() {
    const left = hidden.filter((_, i) => !st.opened.has(i)).length;
    const colored = st.colored || (noAlter && left === 0);
    root.classList.toggle('colored', colored);
    root.classList.toggle('ready', !colored && left === 0);
    if (colored) hint.textContent = '';
    else if (left > 0) hint.textContent = `숨은 말 ${left}개를 찾아요`;
    else hint.textContent = noAlter ? '눌러서 별 받기' : '눌러서 색 찾기';
    hint.hidden = !hint.textContent;
  }
  update();

  root.append(pic, name, meta, text);
  return root;
}
