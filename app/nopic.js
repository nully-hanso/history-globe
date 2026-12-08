// 그림이 아직 없는 인물 자리에 쓰는 온몸 실루엣(임시).
// - 인물 그림과 같은 4등신 서 있는 모습. 연락처 아이콘처럼 머리·어깨만 보이지 않게 발끝까지 그린다.
// - 성별·시대를 드러내는 모자나 옷차림은 넣지 않는다(그림 없는 인물이 여성·근현대 인물이 많아서).
// - 색은 시대 색(korea.js)을 받고, 없으면 따뜻한 회갈색.

const NS = 'http://www.w3.org/2000/svg';

function node(tag, attrs = {}) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

/**
 * 실루엣 SVG. viewBox 75×100(인물 그림과 같은 3:4).
 * opts.color: 채우기 색, opts.label: 읽어 주기용 이름
 */
export function silhouetteSvg(opts = {}) {
  const color = opts.color || '#8a7560';
  const svg = node('svg', { viewBox: '0 0 75 100', class: 'nopic-fig' });
  if (opts.label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `${opts.label} (그림 준비 중)`); }
  else svg.setAttribute('aria-hidden', 'true');
  // 바닥 그림자
  svg.append(node('ellipse', { cx: 37.5, cy: 92, rx: 17, ry: 2.6, fill: 'rgba(80, 55, 30, 0.16)' }));
  const g = node('g');
  g.style.fill = color; // style로 넣어야 color-mix() 같은 CSS 색도 먹는다
  // 머리(4등신: 키 약 76 중 머리 19)
  g.append(node('circle', { cx: 37.5, cy: 25, r: 9.5 }));
  // 몸: 어깨에서 넓어지는 긴 옷, 소매는 옷 옆으로 살짝
  g.append(node('path', {
    d: 'M31 35.5 Q37.5 33.5 44 35.5 L49 38.5 Q52 40 53 44 L57 64 Q57.6 67 55 67.5 L52.6 67.8 L55 86 Q55.3 88.2 53 88.2 L22 88.2 Q19.7 88.2 20 86 L22.4 67.8 L20 67.5 Q17.4 67 18 64 L22 44 Q23 40 26 38.5 Z',
  }));
  // 발
  g.append(node('ellipse', { cx: 31.5, cy: 89.3, rx: 4.6, ry: 2 }), node('ellipse', { cx: 43.5, cy: 89.3, rx: 4.6, ry: 2 }));
  svg.append(g);
  // 옷깃 한 줄(밝은 선)로 앞뒤를 알 수 있게
  svg.append(node('path', { d: 'M33 36.5 L37.5 46 L42 36.5', fill: 'none', stroke: 'rgba(255, 248, 234, 0.55)', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  return svg;
}
