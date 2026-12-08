// 그해 사건 버튼 줄(옛 대륙 버튼 자리): 지구본에 보이는 사건·장소 핀을 이름 버튼으로 늘어놓는다.
// - 핀이 몰려도 이름으로 바로 고를 수 있게(6살은 작은 점보다 버튼을 더 쉽게 누른다).
// - 순서: 우리나라 → 때 순서. 자연 장소(언제나)는 끝에. 누르면 그 핀으로 날아가 연다.
// - 목록이 같으면 다시 그리지 않는다(끄는 동안 자주 불려서).
// - 글은 textContent로만 넣는다.

const KIND = { event: '사건', place: '장소', nature: '자연' };

export function createEventBar(root, h) {
  let ids = '';
  const btns = new Map();

  /** @param pins 지금 지구본 핀 목록, isKorea(pin)→bool, yearText(pin)→글 */
  function render(pins) {
    const list = pins.slice().sort((a, b) => {
      const na = a.kind === 'nature' ? 1 : 0;
      const nb = b.kind === 'nature' ? 1 : 0;
      return (na - nb) || (h.isKorea(b) - h.isKorea(a)) || ((a.year ?? 0) - (b.year ?? 0));
    });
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
    for (const pin of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `card evbtn k-${pin.kind}`;
      b.dataset.id = pin.id;
      const name = document.createElement('span');
      name.className = 'evbtn-name';
      name.textContent = pin.name_ko;
      const sub = document.createElement('span');
      sub.className = 'evbtn-sub';
      sub.textContent = `${KIND[pin.kind] || '사건'} · ${h.yearText(pin)}`;
      b.append(name, sub);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => h.onPick(pin));
      root.appendChild(b);
      btns.set(pin.id, b);
    }
  }

  function setSelected(id) {
    for (const [k, b] of btns) {
      const on = k === id;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  return { render, setSelected };
}
