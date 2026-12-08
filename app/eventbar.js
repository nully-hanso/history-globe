// 그해 사건 버튼 줄(옛 대륙 버튼 자리): 지금 보이는 사건·장소 핀과 그때 살았던 인물을 이름 버튼으로.
// - 무리(사건·장소·자연·인물)마다 제목을 눌러 접었다 폈다 한다. 접힌 상태는 기기에 기억한다.
// - 순서: 우리나라 → 때 순서. 누르면 h.onPick(item).
// - 목록이 같으면 다시 그리지 않는다(끄는 동안 자주 불려서).
// - 글은 textContent로만 넣는다.

const GROUPS = [
  ['event', '사건'], ['place', '장소'], ['nature', '자연'], ['person', '인물'],
];
const KEY = 'hg-evbar-closed';

function loadClosed() {
  // 처음에는 '자연'(언제나 있는 곳, 해마다 같은 목록)만 접어 둔다
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return new Set(Array.isArray(v) ? v : ['nature']);
  } catch (e) { return new Set(['nature']); }
}

export function createEventBar(root, h) {
  let ids = '';
  const btns = new Map();
  const closed = h.groups === false ? new Set() : loadClosed();
  let selectedId = null;

  function saveClosed() {
    try { localStorage.setItem(KEY, JSON.stringify([...closed])); } catch (e) { /* 이번만 */ }
  }

  function button(item) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `card evbtn k-${item.kind}`;
    b.dataset.id = item.id;
    const name = document.createElement('span');
    name.className = 'evbtn-name';
    name.textContent = item.name_ko;
    const sub = document.createElement('span');
    sub.className = 'evbtn-sub';
    sub.textContent = h.yearText(item);
    b.append(name, sub);
    b.setAttribute('aria-pressed', item.id === selectedId ? 'true' : 'false');
    b.classList.toggle('selected', item.id === selectedId);
    b.addEventListener('click', () => h.onPick(item));
    btns.set(item.id, b);
    return b;
  }

  /** @param items 핀(kind event|place|nature)과 인물(kind person) 목록 */
  function render(items) {
    const list = items.slice().sort((a, b) => (h.isKorea(b) - h.isKorea(a)) || ((a.year ?? 0) - (b.year ?? 0)));
    const key = list.map((p) => p.id).join('|');
    if (key === ids) return;
    ids = key;
    root.replaceChildren();
    btns.clear();
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'evbar-empty';
      p.textContent = '이 때의 사건이 아직 없어요';
      root.appendChild(p);
      return;
    }
    if (h.groups === false) { for (const it of list) root.appendChild(button(it)); return; }
    for (const [kind, label] of GROUPS) {
      const its = list.filter((it) => it.kind === kind);
      if (!its.length) continue;
      const sec = document.createElement('section');
      sec.className = `evgroup g-${kind}`;
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'evgroup-head';
      const t = document.createElement('span');
      t.textContent = `${label} ${its.length}`;
      const arrow = document.createElement('span');
      arrow.className = 'evgroup-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      head.append(t, arrow);
      const body = document.createElement('div');
      body.className = 'evgroup-body';
      for (const it of its) body.appendChild(button(it));
      const setOpen = (open) => {
        sec.classList.toggle('closed', !open);
        body.hidden = !open;
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      setOpen(!closed.has(kind));
      head.addEventListener('click', () => {
        const open = closed.has(kind);
        if (open) closed.delete(kind); else closed.add(kind);
        saveClosed();
        setOpen(open);
      });
      sec.append(head, body);
      root.appendChild(sec);
    }
  }

  function setSelected(id) {
    selectedId = id;
    for (const [k, b] of btns) {
      const on = k === id;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on && !b.closest('[hidden]')) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  return { render, setSelected };
}
