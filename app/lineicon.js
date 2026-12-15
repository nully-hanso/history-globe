// 작은 선 그림 아이콘(처음으로 단추와 같은 굵기). 화면 틀에는 이모지 대신 이것만 쓴다.
// 24×24, 선 currentColor, 굵기 2.2, 둥근 끝. quiz.js·puzzle.js가 함께 쓴다.

export function svgEl(tag, attrs = {}) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

const PATHS = {
  cards: ['M8 3.5h9.5a1.5 1.5 0 0 1 1.5 1.5v13', 'M5 7h9.5A1.5 1.5 0 0 1 16 8.5v11A1.5 1.5 0 0 1 14.5 21H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 7z'],
  note: ['M6 3.5h11.5A1.5 1.5 0 0 1 19 5v14.5a1.5 1.5 0 0 1-1.5 1.5H6z', 'M6 3.5v17.5', 'M10 8.5h5.5', 'M10 12.5h5.5'],
  star: ['M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  cross: ['M6.5 6.5l11 11', 'M17.5 6.5l-11 11'],
  repeat: ['M4.5 11a7.5 7.5 0 0 1 13-4.6L19.5 8.5', 'M19.5 3.8v4.7h-4.7', 'M19.5 13a7.5 7.5 0 0 1-13 4.6L4.5 15.5', 'M4.5 20.2v-4.7h4.7'],
  bulb: ['M9.5 18h5', 'M10.5 21h3', 'M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z'],
  puzzle: ['M4 7.5h4.2a2.5 2.5 0 1 1 5 0H17v4.2a2.5 2.5 0 1 1 0 5V20H4z'],
  book: ['M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z', 'M12 6.5V20'],
  lock: ['M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
  picture: ['M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5z', 'M3.5 16.5l5-5 4 4 2.5-2.5 5.5 5', 'M14 9a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'],
  gift: ['M5 11h14v8.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z', 'M3.5 7.5h17V11h-17z', 'M12 7.5v13', 'M12 7.5C10.5 4 7 3.5 7 5.5s3 2 5 2', 'M12 7.5c1.5-3.5 5-4 5-2s-3 2-5 2'],
  sparkle: ['M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z', 'M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z'],
  back: ['M15 5l-7 7 7 7'],
  next: ['M9 5l7 7-7 7'],
};

/** name: PATHS의 이름, filled: 안을 채움, cls: 크기를 정하는 class(퀴즈 'qline-ico', 퍼즐 'pz-ico') */
export function lineIcon(name, filled = false, cls = 'qline-ico') {
  const s = svgEl('svg', { viewBox: '0 0 24 24', class: cls, 'aria-hidden': 'true' });
  const fill = filled ? 'currentColor' : 'none';
  for (const d of PATHS[name] || []) s.appendChild(svgEl('path', { d, fill, stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  return s;
}
