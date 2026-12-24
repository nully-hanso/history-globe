// 동전 긁기: 흑백 덮개를 긁어 컬러로. 큰 카드(card.js 앞면)와 카드 도감 무대(cardbook.js 큰 그림)가 같이 쓴다.
// - 그림이 있으면 흑백 캔버스를 덮고, 처음 덮였던 점의 CLEAR_AT만큼 긁으면 끝(onDone).
// - 그림이 없으면(빈 자리 그림·나라 지도) 덮개는 투명하고 긁은 획만 센다: onProgress(0~1), PH_STROKES번이면 끝.
// 저장(색 찾음)은 부르는 쪽이 onDone에서 한다.

export const CLEAR_AT = 0.55; // 이만큼 긁으면 나머지는 저절로 컬러
export const PH_STROKES = 60; // 그림 없는 카드: 이만큼 긁으면 컬러

/** 덮개 픽셀(data = RGBA)에서 불투명한 점의 자리(바이트 위치) 목록. 긁은 정도는 이 점들만 보고 잰다. */
export function opaqueCells(data, w, h, step = 12) {
  const out = [];
  for (let y = step / 2; y < h; y += step) {
    for (let x = step / 2; x < w; x += step) {
      const at = (Math.floor(y) * w + Math.floor(x)) * 4;
      if (data[at + 3] >= 40) out.push(at);
    }
  }
  return out;
}

/** 처음 덮였던 점 가운데 지금 투명해진(긁힌) 몫. 셀 점이 없으면 1 */
export function clearedRatio(data, cells) {
  if (!cells || !cells.length) return 1;
  let clear = 0;
  for (const at of cells) if (data[at + 3] < 40) clear++;
  return clear / cells.length;
}

/** 그림을 그릴 자리: CSS object-fit(cover/contain) + object-position(ax, ay 0~1) + padding(pad, 폭의 몫)과 같게 */
export function fitRect(nw, nh, w, h, { fit = 'cover', ax = 0.5, ay = 0.5, pad = 0 } = {}) {
  const p = pad * w;
  const cw = w - 2 * p;
  const ch = h - 2 * p;
  const r = (fit === 'contain' ? Math.min : Math.max)(cw / nw, ch / nh);
  const dw = nw * r;
  const dh = nh * r;
  return { x: p + (cw - dw) * ax, y: p + (ch - dh) * ay, w: dw, h: dh };
}

/** 잠긴 그림의 대비·밝기: app/tokens.css --hg-locked-k, --hg-locked-b와 같은 값(시험이 맞춰 본다) */
export const LOCKED_CONTRAST = 0.35;
export const LOCKED_BRIGHT = 1.15;
/** CSS filter: grayscale(1) contrast(k) brightness(b)와 같은 셈(BT.709 밝기 → 가운데를 두고 k배 → b배). 0~255 */
export function lockedValue(r, g, b, k = LOCKED_CONTRAST, br = LOCKED_BRIGHT) {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return Math.min(255, Math.max(0, ((y - 127.5) * k + 127.5) * br));
}

/** 이미지 한 장을 잠긴 모습(--hg-locked)의 캔버스로(긁기 덮개). 같은 출처 그림만. */
function grayCanvas(img, w, h, place) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const r = fitRect(img.naturalWidth, img.naturalHeight, w, h, place);
  ctx.drawImage(img, r.x, r.y, r.w, r.h);
  const d = ctx.getImageData(0, 0, w, h);
  const p = d.data;
  for (let k = 0; k < p.length; k += 4) {
    // 다른 화면의 잠긴 그림(CSS --hg-locked)과 같은 모습: 긁으면 그 모습에서 원본으로 넘어간다
    if (p[k + 3] === 0) continue; // 투명한 곳(장소 그림 바탕)은 그대로
    p[k] = p[k + 1] = p[k + 2] = lockedValue(p[k], p[k + 1], p[k + 2]);
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/**
 * 긁기 판을 만든다.
 * @param stage 누르는 곳(동전도 여기 들어간다)
 * @param view 덮개 캔버스가 덮는 상자(stage와 같거나 stage를 꽉 채운 안 상자)
 * @param o { place: fitRect 옵션(그림 자리), can() 지금 긁어도 되나, onProgress(t), onDone() }
 * @returns { cover(img|null) 덮개 깔기, clear() 서서히 걷기, drop() 바로 지우기, destroy(), moved }
 */
export function createScratch(stage, view, o = {}) {
  const ac = new AbortController();
  const on = (type, fn) => stage.addEventListener(type, fn, { signal: ac.signal });
  let s = null;     // 그린 덮개 { canvas, ctx, w, h, dpr, img, cells, last, moves, done, redo, gone }
  let cur = null;   // 지금 깐 캔버스(그리기 전에도)

  const coin = document.createElement('div');
  coin.className = 'hcard-coin';
  coin.hidden = true;
  stage.append(coin);

  function cover(img) {
    drop();
    const canvas = document.createElement('canvas');
    canvas.className = 'hcard-scratch';
    view.append(canvas);
    cur = canvas;
    const ready = () => {
      if (cur !== canvas) return; // 그새 다른 그림으로 바뀌었다
      // offsetWidth: 여는 움직임(확대 transform) 중에도 실제 크기로 잰다
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(view.offsetWidth * dpr));
      const h = Math.max(1, Math.round(view.offsetHeight * dpr));
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (img) ctx.drawImage(grayCanvas(img, w, h, o.place), 0, 0);
      // 크기가 바뀌어 다시 깔 때 빈 자리 긁은 양은 이어 간다
      s = { canvas, ctx, w, h, dpr, img, last: null, moves: 0, done: s && s.canvas === canvas ? s.done : 0, redo: ready };
      // 처음에 덮여 있던(불투명한) 점만 센다. 투명 바탕이 많은 그림도 그 바탕은 '이미 긁힌 것'이 아니다
      if (img) s.cells = opaqueCells(ctx.getImageData(0, 0, w, h).data, w, h);
    };
    if (!img || img.complete) requestAnimationFrame(ready);
    else img.addEventListener('load', ready, { once: true });
  }

  function drop() {
    if (cur) cur.remove();
    cur = null;
    s = null;
    coin.hidden = true;
  }

  function clear() {
    coin.hidden = true;
    if (cur) cur.classList.add('gone');
    if (s) s.gone = true;
  }

  // 크기가 바뀌면(아이패드 돌리기 등) 아직 다 긁지 않았으면 새 덮개로 다시 깐다
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (!s || s.gone) return;
    if (s.w !== Math.max(1, Math.round(view.offsetWidth * s.dpr)) || s.h !== Math.max(1, Math.round(view.offsetHeight * s.dpr))) s.redo();
  }) : null;
  if (ro) ro.observe(view);

  function scratchAt(x, y) {
    if (!s || s.gone) return;
    const rad = s.w * 0.085;
    s.ctx.globalCompositeOperation = 'destination-out';
    s.ctx.lineCap = 'round';
    s.ctx.lineWidth = rad * 2;
    s.ctx.beginPath();
    if (s.last) s.ctx.moveTo(s.last[0], s.last[1]); else s.ctx.moveTo(x, y);
    s.ctx.lineTo(x, y);
    s.ctx.stroke();
    s.last = [x, y];
    if (!s.img) {
      s.done += 1;
      if (o.onProgress) o.onProgress(Math.min(1, s.done / PH_STROKES));
      if (s.done >= PH_STROKES && o.onDone) o.onDone();
      return;
    }
    if (++s.moves % 8 === 0 && clearedRatio(s.ctx.getImageData(0, 0, s.w, s.h).data, s.cells) >= CLEAR_AT && o.onDone) o.onDone();
  }

  // 동전(긁개): 손가락 아래를 따라다닌다
  let dragging = false;
  let moved = false;
  function local(e) {
    const r = view.getBoundingClientRect();
    // 화면 위 크기(transform 포함)를 실제 크기로 되돌린다
    const k = r.width ? view.offsetWidth / r.width : 1;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
  }
  on('pointerdown', (e) => {
    moved = false;
    if (!cur || (o.can && !o.can())) return;
    dragging = true;
    stage.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    coin.hidden = false;
    coin.style.transform = `translate(${x}px, ${y}px)`;
    if (s) { s.last = null; scratchAt(x * s.dpr, y * s.dpr); }
    e.preventDefault();
    e.stopPropagation(); // 긁는 손짓이 바깥의 '옆으로 밀어 넘기기'가 되지 않게
  });
  on('pointermove', (e) => {
    if (!dragging) return;
    moved = true;
    const [x, y] = local(e);
    coin.style.transform = `translate(${x}px, ${y}px)`;
    if (s) scratchAt(x * s.dpr, y * s.dpr);
  });
  const end = () => { dragging = false; coin.hidden = true; if (s) s.last = null; };
  on('pointerup', end);
  on('pointercancel', end);

  function destroy() {
    ac.abort();
    if (ro) ro.disconnect();
    drop();
    coin.remove();
  }

  return { cover, clear, drop, destroy, get moved() { return moved; } };
}
