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
 * 지도 한 장(캔버스). 크기는 놓인 자리를 따라가고, 자리가 바뀌면 다시 그린다.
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
  const draw = () => {
    const m = nationMapOf(id);
    if (!m || !tex) return;
    if (cap) cap.textContent = `${yearWord(m.year)} 땅`;
    drawMap(canvas, m, o.pad || 1.7);
  };
  if (maps && tex) requestAnimationFrame(draw);
  else if (ready) ready.then(() => requestAnimationFrame(draw));
  if ('ResizeObserver' in window) {
    let last = '';
    new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      const k = `${Math.round(r.width)}x${Math.round(r.height)}`;
      if (k !== last && r.width > 0) { last = k; draw(); }
    }).observe(canvas);
  }
  return box;
}

function drawMap(canvas, m, pad) {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(r.width * dpr);
  const H = Math.round(r.height * dpr);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const [w, s, e, n] = m.bbox;
  const cx = (w + e) / 2;
  const cy = (s + n) / 2;
  const spanX = Math.max(e - w, 7) * pad;
  const spanY = Math.max(n - s, 5) * pad;
  const k = Math.min(W / spanX, H / spanY); // 화면 점 / 1도
  const lng0 = cx - W / 2 / k;
  let top = cy + H / 2 / k;
  // 극 너머로 나가지 않게
  if (top > 90) top = 90;
  if (top - H / k < -90) top = Math.min(90, -90 + H / k);

  // 바탕: 텍스처(경도 -180~180)를 필요한 만큼 옆으로 이어 붙인다
  const tw = tex.naturalWidth;
  const th = tex.naturalHeight;
  ctx.fillStyle = '#9fd3f0';
  ctx.fillRect(0, 0, W, H);
  for (const off of [-360, 0, 360]) {
    const a = Math.max(-180 + off, lng0);
    const b = Math.min(180 + off, lng0 + W / k);
    if (b <= a) continue;
    const lat1 = Math.min(90, top);
    const lat2 = Math.max(-90, top - H / k);
    const sx = ((a - off + 180) / 360) * tw;
    const sw = ((b - a) / 360) * tw;
    const sy = ((90 - lat1) / 180) * th;
    const sh = ((lat1 - lat2) / 180) * th;
    ctx.drawImage(tex, sx, sy, sw, sh, (a - lng0) * k, (top - lat1) * k, (b - a) * k, (lat1 - lat2) * k);
  }
  // 바깥은 살짝 흐리게(나라 땅이 먼저 보이게)
  ctx.fillStyle = 'rgba(255, 252, 244, 0.28)';
  ctx.fillRect(0, 0, W, H);

  ctx.beginPath();
  for (const ring of m.rings) {
    ring.forEach(([x, y], i) => {
      const px = (x - lng0) * k;
      const py = (top - y) * k;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    });
    ctx.closePath();
  }
  ctx.fillStyle = 'rgba(139, 84, 214, 0.5)';
  ctx.fill('evenodd');
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 3 * dpr;
  ctx.stroke();
  ctx.strokeStyle = '#5b2aa6';
  ctx.lineWidth = 1.3 * dpr;
  ctx.stroke();
}
