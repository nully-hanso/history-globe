// 나라마다 늘 같은 색: qid(없으면 id)를 해시해 파스텔 색을 고른다.

function hash32(str) {
  let h = 2166136261; // FNV-1a
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

const cache = new Map();

/** key → { r,g,b } 지구본용 파스텔, { mr,mg,mb } 카드용 차분한 색 */
export function colorFor(key) {
  const k = key || '?';
  let c = cache.get(k);
  if (c) return c;
  const h = hash32(k);
  const hue = (h % 360 + ((h >>> 9) % 7) * 51.4) % 360; // 고르게 퍼지도록
  const light = 0.55 + ((h >>> 17) % 8) / 100; // 0.55..0.62 (밝은 지형 위에서도 구분되게)
  const [r, g, b] = hslToRgb(hue, 0.72, light);
  const [mr, mg, mb] = hslToRgb(hue, 0.34, 0.56);
  c = { r, g, b, mr, mg, mb };
  cache.set(k, c);
  return c;
}

export function rgba(c, a, muted = false) {
  return muted
    ? `rgba(${c.mr}, ${c.mg}, ${c.mb}, ${a})`
    : `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
}

/** 테두리용: 같은 색을 조금 밝게 */
export function strokeOf(c, a) {
  const lift = (v) => Math.round(v + (255 - v) * 0.45);
  return `rgba(${lift(c.r)}, ${lift(c.g)}, ${lift(c.b)}, ${a})`;
}

export function colorKey(item) {
  return item.qid || item.id;
}
