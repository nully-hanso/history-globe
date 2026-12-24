// 나라 카드의 '그 시대 지도 조각': 지구본 바탕 그림(data/relief_toy.webp, 정거원통) 위에
// 그 나라 땅(data/nation_maps.json, tools/build_nation_maps.py)을 칠한 작은 지도. 글자는 넣지 않는다.
// 카드 모아보기(cards.html)의 큰 그림·카드 줄·큰 카드(빈 자리 그림)에서 쓴다.

let maps = null;
let tex = null;
let ready = null;

/** 지도 자료와 바탕 그림을 한 번만 읽는다. 끝나면 true(못 읽으면 false) */
export function loadNationMaps(versioned = (u) => u) {
  if (ready) return ready;
  const json = fetch(versioned('data/nation_maps.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const img = new Promise((resolve) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = versioned('data/relief_toy.webp');
  });
  ready = Promise.all([json, img]).then(([j, im]) => {
    maps = j && j.maps && typeof j.maps === 'object' ? j.maps : null;
    tex = im;
    return !!(maps && tex);
  });
  return ready;
}

export function nationMapOf(id) {
  return (maps && maps[id]) || null;
}

/** 해 → '1644년 무렵', '기원전 214년 무렵' */
export function yearWord(y) {
  return y < 0 ? `기원전 ${-y}년 무렵` : `${y}년 무렵`;
}

/**
 * 지도 한 장(캔버스). 화면에 보일 때 그린다(나라 카드 줄이 수백 장이라). 크기는 놓인 자리를 따라가고, 자리가 바뀌면 다시 그린다.
 * @param id 나라 카드 id
 * @param o { caption: 아래 '○○년 무렵 땅' 표시, pad: 둘레 여유 배율 }
 */
export function nationMapEl(id, o = {}) {
  const box = document.createElement('div');
  box.className = 'nmap';
  const canvas = document.createElement('canvas');
  canvas.className = 'nmap-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);
  let cap = null;
  if (o.caption) {
    cap = document.createElement('span');
    cap.className = 'nmap-cap';
    box.append(cap);
  }
  let seen = false;
  let last = '';
  const draw = () => {
    const m = nationMapOf(id);
    const k = `${canvas.offsetWidth}x${canvas.offsetHeight}`;
    if (!seen || !m || !tex || !canvas.offsetWidth || k === last) return;
    last = k;
    if (cap) cap.textContent = `${yearWord(m.year)} 땅`;
    drawMap(canvas, m, o.pad || 1.7);
  };
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; draw(); }).observe(canvas);
  if (ready) ready.then(draw);
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(canvas);
  return box;
}

const RAD = Math.PI / 180;

/** 지구본에서 (lng0, lat0)을 정면으로 본 자리(정사영, 지구 반지름 1). z ≤ 0이면 지구 뒤쪽 */
export function front(lng, lat, lng0, lat0) {
  const d = (lng - lng0) * RAD;
  const a = lat * RAD;
  const b = lat0 * RAD;
  return {
    x: Math.cos(a) * Math.sin(d),
    y: Math.sin(a) * Math.cos(b) - Math.cos(a) * Math.sin(b) * Math.cos(d),
    z: Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(d),
  };
}

/** front의 반대: 화면 자리(지구 반지름 1) → [lng - lng0, lat]. 지구 밖이면 null */
export function unfront(x, y, lat0) {
  const q = 1 - x * x - y * y;
  if (q < 0) return null;
  const z = Math.sqrt(q);
  const b = lat0 * RAD;
  return [
    Math.atan2(x, z * Math.cos(b) - y * Math.sin(b)) / RAD,
    Math.asin(Math.max(-1, Math.min(1, y * Math.cos(b) + z * Math.sin(b)))) / RAD,
  ];
}

const FAR = Math.cos(75 * RAD); // 가운데에서 75도 넘게 떨어진 땅이 있으면(바다 건너 식민지) 정면 하나로 다 보이지 않는다

/** 나라 땅을 놓는 법: { globe 정면인가, at(lng, lat) → [x, y], back(x, y) → [lng, lat]|null, w, h, cx, cy } (자리는 지구 반지름 1, y는 위쪽이 +) */
export function placeNation(m) {
  const [w, s, e, n] = m.bbox;
  const lng0 = (w + e) / 2;
  const lat0 = (s + n) / 2;
  const globe = m.rings.every((g) => g.every(([x, y]) => front(x, y, lng0, lat0).z > FAR));
  const c = Math.cos(lat0 * RAD);
  const at = globe
    ? (x, y) => { const p = front(x, y, lng0, lat0); return [p.x, p.y]; }
    : (x, y) => [(x - lng0) * RAD * c, (y - lat0) * RAD]; // 평평한 지도: 가운데 위도에 맞춰 가로만 줄인다
  const back = globe
    ? (x, y) => { const p = unfront(x, y, lat0); return p && [p[0] + lng0, p[1]]; }
    : (x, y) => { const lat = y / RAD + lat0; return Math.abs(lat) > 90 ? null : [x / RAD / c + lng0, lat]; };
  let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (const g of m.rings) {
    for (const p of g) {
      const [x, y] = at(p[0], p[1]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  return { globe, at, back, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

// 그릴 때마다 쓰고 버리는 캔버스 둘은 하나씩만 두고 다시 쓴다(화면을 빨리 여러 번 돌리면 쌓여 메모리가 모자랐다)
let srcC = null;
let outC = null;
/** 바탕 그림을 놓는 법(p)대로 펴서 W×H 캔버스로. 텍스처는 필요한 만큼만 떼어 쓴다. 돌려준 캔버스는 다음 그리기 전에 바로 써야 한다 */
function reliefOf(p, k, W, H) {
  const lls = new Float32Array(W * H * 2);
  let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
  for (let j = 0, i = 0; j < H; j++) {
    for (let q = 0; q < W; q++, i += 2) {
      const g = p.back((q + 0.5 - W / 2) / k + p.cx, (H / 2 - j - 0.5) / k + p.cy);
      if (!g) { lls[i] = NaN; continue; }
      lls[i] = g[0]; lls[i + 1] = g[1];
      if (g[0] < a0) a0 = g[0]; if (g[0] > a1) a1 = g[0];
      if (g[1] < b0) b0 = g[1]; if (g[1] > b1) b1 = g[1];
    }
  }
  const tw = tex.naturalWidth;
  const th = tex.naturalHeight;
  a0 -= 0.2; a1 += 0.2; b0 = Math.max(-90, b0 - 0.2); b1 = Math.min(90, b1 + 0.2);
  // 떼어 낼 조각의 크기: 텍스처보다도, 나올 그림의 2배보다도 크지 않게(작은 지도에서 자글거리지 않게 줄여 뗀다)
  const sw = Math.max(2, Math.round(Math.min(((a1 - a0) / 360) * tw, W * 2)));
  const sh = Math.max(2, Math.round(Math.min(((b1 - b0) / 180) * th, H * 2)));
  const src = (srcC ||= document.createElement('canvas'));
  src.width = sw; src.height = sh; // 크기를 다시 주면 비워진다
  const sc = src.getContext('2d', { willReadFrequently: true });
  for (let off = Math.floor((a0 + 180) / 360) * 360; off - 180 < a1; off += 360) {
    const a = Math.max(a0, off - 180);
    const b = Math.min(a1, off + 180);
    if (b <= a) continue;
    sc.drawImage(tex, ((a - off + 180) / 360) * tw, ((90 - b1) / 180) * th, ((b - a) / 360) * tw, ((b1 - b0) / 180) * th, ((a - a0) / (a1 - a0)) * sw, 0, ((b - a) / (a1 - a0)) * sw, sh);
  }
  const s = sc.getImageData(0, 0, sw, sh).data;
  const out = (outC ||= document.createElement('canvas'));
  out.width = W; out.height = H;
  const oc = out.getContext('2d');
  const d = oc.createImageData(W, H);
  const o = d.data;
  for (let i = 0, t = 0; i < lls.length; i += 2, t += 4) {
    if (Number.isNaN(lls[i])) continue; // 지구 밖
    const u = Math.max(0, Math.min(sw - 1.001, ((lls[i] - a0) / (a1 - a0)) * sw - 0.5));
    const v = Math.max(0, Math.min(sh - 1.001, ((b1 - lls[i + 1]) / (b1 - b0)) * sh - 0.5));
    const x = u | 0; const y = v | 0; const fx = u - x; const fy = v - y;
    const z = (y * sw + x) * 4;
    for (let c = 0; c < 3; c++) {
      o[t + c] = (s[z + c] * (1 - fx) + s[z + 4 + c] * fx) * (1 - fy) + (s[z + sw * 4 + c] * (1 - fx) + s[z + sw * 4 + 4 + c] * fx) * fy;
    }
    o[t + 3] = 255;
  }
  oc.putImageData(d, 0, 0);
  return out;
}

function drawMap(canvas, m, pad) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.offsetWidth;
  const ch = canvas.offsetHeight;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const p = placeNation(m);
  const k = Math.min(cw / (Math.max(p.w, 7 * RAD) * pad), ch / (Math.max(p.h, 5 * RAD) * pad)); // 화면 px / 지구 반지름

  ctx.fillStyle = p.globe ? '#9fd3f0' : '#2883d3'; // 지구 밖은 하늘색, 평평한 세계 지도의 위아래는 바다색
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(reliefOf(p, k, cw, ch), 0, 0, cw, ch); // 바탕은 부드러운 그림이라 1배로도 충분하다
  // 바깥은 살짝 흐리게(나라 땅이 먼저 보이게)
  ctx.fillStyle = 'rgba(255, 252, 244, 0.28)';
  ctx.fillRect(0, 0, cw, ch);

  const px = (x, y) => { const q = p.at(x, y); return [cw / 2 + (q[0] - p.cx) * k, ch / 2 - (q[1] - p.cy) * k]; };
  ctx.beginPath();
  for (const ring of m.rings) {
    ring.forEach(([x, y], i) => {
      if (!i) { ctx.moveTo(...px(x, y)); return; }
      // 긴 직선 국경은 지구를 따라 휘게 3도마다 끊는다
      const [ax, ay] = ring[i - 1];
      const n = Math.ceil(Math.max(Math.abs(x - ax), Math.abs(y - ay)) / 3) || 1;
      for (let j = 1; j <= n; j++) ctx.lineTo(...px(ax + ((x - ax) * j) / n, ay + ((y - ay) * j) / n));
    });
    ctx.closePath();
  }
  ctx.fillStyle = 'rgba(139, 84, 214, 0.5)';
  ctx.fill('evenodd');
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#5b2aa6';
  ctx.lineWidth = 1.3;
  ctx.stroke();
}
