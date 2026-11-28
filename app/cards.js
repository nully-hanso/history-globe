// 대륙 이동 버튼 6개: 누르면 카메라가 그 대륙으로 간다.
// (예전에는 대륙마다 작은 지도를 그렸지만, 화면이 복잡해서 이름 버튼만 남겼다. 2026-11-29 사용자 요청)

export function createCards(listEl, continents, handlers) {
  const buttons = continents.map((c) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.dataset.id = c.id;
    btn.textContent = c.name;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => handlers.onSelect(c));
    listEl.appendChild(btn);
    return { c, btn };
  });

  return {
    setSelected(id) {
      for (const { c, btn } of buttons) {
        const on = c.id === id;
        btn.classList.toggle('selected', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    },
  };
}
