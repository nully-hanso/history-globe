// 이름 인장(전각 도장 느낌의 성명인). 그림이 아직 없는 인물 자리에 쓰는 임시 그림이다.
// - 붉은 네모 바탕에 이름을 하얗게 새긴 백문(白文) 인장.
// - 전통 성명인은 오른쪽 줄부터 읽지만, 아이가 읽기 쉽게 왼쪽부터 놓는다. 세 글자는 성을 왼쪽 한 줄에 길게 둔다.
// - 가장자리 닳음과 인주 얼룩은 이름에서 나온 씨앗으로 만들어서, 같은 사람은 늘 같은 모양이다.
// - 나중에 작가가 새긴 진짜 인영(印影) 그림이 생기면 그 그림으로 바꾼다.

const NS = 'http://www.w3.org/2000/svg';
const FONT = "'Nanum Myeongjo','Noto Serif KR','AppleMyungjo','Batang','Times New Roman',serif";
let uid = 0;

function hash(s) {
  let h = 2166136261;
  for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function node(tag, attrs = {}) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

/**
 * 글자들을 칸에 나눈다. 반환: [{ ch, x, y, w, h }] (0~1 좌표)
 * 아이가 읽기 쉽게 요즘 한글 순서(왼쪽에서 오른쪽, 위에서 아래)로 놓는다.
 * 1자: 통째 / 2자: 왼쪽·오른쪽 / 3자: 왼쪽 한 줄(성) + 오른쪽 두 칸 / 4자: 2×2 /
 * 5~6자: 3×2 / 7~9자: 3×3 (넘으면 9자에서 자름, 마지막 줄은 가운데로)
 */
export function sealLayout(chars) {
  const c = chars.slice(0, 9);
  const n = c.length;
  if (n === 0) return [];
  if (n === 1) return [{ ch: c[0], x: 0, y: 0, w: 1, h: 1 }];
  if (n === 2) return [{ ch: c[0], x: 0, y: 0, w: 0.5, h: 1 }, { ch: c[1], x: 0.5, y: 0, w: 0.5, h: 1 }];
  if (n === 3) {
    return [
      { ch: c[0], x: 0, y: 0, w: 0.5, h: 1 },
      { ch: c[1], x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { ch: c[2], x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ];
  }
  const cols = n === 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const w = 1 / cols;
  const h = 1 / rows;
  return c.map((ch, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols; // 마지막 줄 글자 수
    const col = i % cols;
    const x0 = (1 - inRow * w) / 2; // 모자란 줄은 가운데로
    return { ch, x: x0 + col * w, y: row * h, w, h };
  });
}

/** 이름에서 새길 글자: 띄어쓰기·괄호·기호를 빼고 한 글자씩 */
export function sealChars(name) {
  return [...String(name || '').replace(/\(.*?\)/g, '')].filter((ch) => /[\p{L}\p{N}]/u.test(ch));
}

/**
 * 인장 SVG를 만든다.
 * opts.rough: 가장자리 닳음·얼룩(작은 목록 그림에서는 false 권장)
 */
export function sealSvg(name, opts = {}) {
  const rough = opts.rough !== false;
  const seed = hash(String(name || ''));
  const id = `seal${++uid}`;
  const S = 100;       // 그림 좌표 한 변
  const pad = 9;       // 테두리 안쪽 여백
  const inner = S - pad * 2;
  const tilt = ((seed % 7) - 3) * 0.6; // -1.8° ~ 1.8°

  const svg = node('svg', { viewBox: `0 0 ${S} ${S}`, class: 'seal', role: 'img', 'aria-label': `${name} 이름 도장` });
  const defs = node('defs');
  if (rough) {
    // 가장자리: 잔물결로 테두리와 획을 조금 흔든다
    const f = node('filter', { id: `${id}-r`, x: '-5%', y: '-5%', width: '110%', height: '110%' });
    f.append(
      node('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.08, numOctaves: 2, seed: seed % 997, result: 'n' }),
      node('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 2.4, xChannelSelector: 'R', yChannelSelector: 'G' }),
    );
    // 인주 얼룩: 자잘한 점을 붉은 바탕에서 조금 덜어 낸다
    const m = node('filter', { id: `${id}-s`, x: '0', y: '0', width: '100%', height: '100%' });
    m.append(
      node('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.45, numOctaves: 3, seed: (seed >> 3) % 997, result: 't' }),
      node('feColorMatrix', { in: 't', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -11 7.6', result: 'a' }),
      node('feComposite', { in: 'SourceGraphic', in2: 'a', operator: 'in' }),
    );
    defs.append(f, m);
  }
  svg.append(defs);

  const g = node('g', { transform: `rotate(${tilt} 50 50)` });
  if (rough) g.setAttribute('filter', `url(#${id}-r)`);
  const ink = node('g');
  if (rough) ink.setAttribute('filter', `url(#${id}-s)`);

  // 붉은 바탕
  ink.append(node('rect', { x: 2, y: 2, width: S - 4, height: S - 4, rx: 4, class: 'seal-ink' }));

  // 새긴 글자(바탕색으로 덮어 '파낸' 것처럼)
  const cells = sealLayout(sealChars(name));
  const gap = cells.length > 4 ? 2 : 3;
  for (const c of cells) {
    const cx = pad + (c.x + c.w / 2) * inner;
    const cy = pad + (c.y + c.h / 2) * inner;
    const cw = c.w * inner - gap;
    const ch = c.h * inner - gap;
    const base = Math.min(cw, ch);
    // 길쭉한 칸은 글자를 늘이되 1.45배까지만(더 늘이면 획이 뭉개진다)
    const sx = Math.min(cw / base, 1.45);
    const sy = Math.min(ch / base, 1.45);
    const t = node('text', {
      x: 0, y: 0,
      'font-size': base * 1.04,
      'font-family': FONT,
      'font-weight': 900,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      class: 'seal-cut',
      'stroke-width': base * 0.035,
      'stroke-linejoin': 'round',
      transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`,
    });
    t.textContent = c.ch;
    ink.append(t);
  }
  g.append(ink);
  svg.append(g);
  return svg;
}
