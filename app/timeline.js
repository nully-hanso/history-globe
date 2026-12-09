// 연도 막대 한 줄 (2026-12-09 사용자 결정: 두 줄 → 한 줄).
//  - 막대: -3400..2024 비선형 + 한국사 시대 띠. 노란 바늘 = 지금 해, 노란 테두리 창 = 확대 범위(양 끝을 끌어 넓이).
//    바늘 둘레 옅은 띠 = 지구본에 핀이 보이는 범위(cb.bandHalf), 작은 점 = 사건 해(setMarks). 점이 띠에 들면 핀이 생긴다.
//  - 끌면 바늘(해)이 손가락을 따라가고 창이 같이 움직인다. 끄는 중 잠깐 멈추면 막대가 창 범위로 크게 펼쳐져(1년 단위)
//    손을 뗄 때까지 그대로. 창 안을 톡 누르면 바늘 쪽으로 ±1년.
//  - ◀ ▶ : ±1년, 길게 누르면 반복(폰에서는 숨김).
//  - 옛 확대 막대(#detail)는 숨겨 두고 코드만 남는다.
// 끄는 동안 onYear/onWindow를 계속 부르고, 손을 떼면 onCommit을 한 번 부른다.

import {
  MIN_YEAR, MAX_YEAR, toIndex, fromIndex, addYears, clampYear, formatYear, formatYearShort,
  overviewPos, overviewYear, detailPos, detailYear, niceStep, tickYears, OVERVIEW_TICKS,
} from './years.js';
import { MIN_WINDOW_SPAN } from './config.js';

const PAD = 24; // 막대 안쪽 여백(px): 끝에서도 손잡이를 잡을 수 있게
const EDGE = 22; // 구간 창 끝 잡는 폭
const MIN_WIN_PX = 26; // 구간 창이 너무 좁아도 이만큼은 보이게
const FONT = '"Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';

function setupCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function roundRect(ctx, x, y, w, h, r) {
  w = Math.max(0, w); h = Math.max(0, h); // 막대가 숨겨져(연표 보기) 폭이 0일 때
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 색의 밝기로 글자색(어두운/밝은) 고르기 */
function textOn(hex) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#fff';
  let s = m[1];
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1b2436' : '#ffffff';
}

const SAFE_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const ERA_FALLBACK = ['#8fb3e8', '#e8b98f', '#a6d39b', '#d9a0c8', '#e3d48a', '#9fd6d2'];
const JU = '#F6B031'; // 디자인 체계 귤색(app/tokens.css --hg-ju): 지금 해·핀 범위
const BAR_BG = [0x13, 0x20, 0x4a]; // 막대 바탕(--hg-night-1)
const ERA_ALPHA = 0.8;

/**
 * 시대 띠 색(디자인 체계 v1): 색상은 그대로, 채도는 30% 이하로 낮추고, 80% 불투명도로 막대 남색이 비치게 칠했을 때
 * 흰 글과 대비 5:1 이상이 되도록 밝기를 내린다. 띠 위 글은 늘 흰색.
 */
const toneCache = new Map();
function lum(r, g, b) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}
export function eraTone(hex) {
  if (toneCache.has(hex)) return toneCache.get(hex);
  let s6 = hex.slice(1);
  if (s6.length === 3) s6 = s6.split('').map((c) => c + c).join('');
  const r = parseInt(s6.slice(0, 2), 16) / 255, g = parseInt(s6.slice(2, 4), 16) / 255, b = parseInt(s6.slice(4, 6), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l0 = (mx + mn) / 2;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
  const s = Math.min(0.3, s0);
  let out = hex;
  for (let l = 0.75; l > 0.05; l -= 0.005) {
    const c = hslToRgb(h, s, l);
    const m = c.map((v, i) => ERA_ALPHA * v + (1 - ERA_ALPHA) * BAR_BG[i]);
    if ((1.05) / (lum(m[0], m[1], m[2]) + 0.05) >= 5) {
      out = '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      break;
    }
  }
  toneCache.set(hex, out);
  return out;
}

export function createTimeline(els, init, cb) {
  const { overview, overviewCanvas, ovWindow, detail, detailCanvas, handle, bubble, prevBtn, nextBtn } = els;
  let year = init.year;
  let win = { ...init.window };
  let eras = [];
  let dirty = { ov: true, detail: true, handle: true };
  let raf = 0;
  let nudging = 0; // ◀ ▶ 를 누르고 있는 수
  let marks = []; // 사건 해(점)
  let zoom = false; // 끄는 중 멈춰서 창 범위로 펼친 상태

  // 접근성: 슬라이더 범위(값은 placeOverlays에서)
  handle.setAttribute('aria-valuemin', String(MIN_YEAR));
  handle.setAttribute('aria-valuemax', String(MAX_YEAR));

  // ---- 좌표 ----
  const ovWidth = () => overview.clientWidth - PAD * 2;
  const ovX = (y) => PAD + overviewPos(y) * ovWidth();
  const ovYearAt = (x) => overviewYear((x - PAD) / ovWidth());
  const dtWidth = () => detail.clientWidth - PAD * 2;
  const dtX = (y) => PAD + detailPos(y, win.from, win.to) * dtWidth();
  const dtYearAt = (x) => detailYear((x - PAD) / dtWidth(), win.from, win.to);
  const span = () => toIndex(win.to) - toIndex(win.from);
  // 펼친 상태(zoom)의 좌표: 창을 막대 폭에 선형으로
  const zX = (y) => PAD + detailPos(y, win.from, win.to) * ovWidth();
  const zYearAt = (x) => detailYear((x - PAD) / ovWidth(), win.from, win.to);
  const barX = (y) => (zoom ? zX(y) : ovX(y));
  const bandHalf = () => (cb.bandHalf ? cb.bandHalf(span()) : 0);

  function schedule(parts) {
    Object.assign(dirty, parts);
    if (!raf) raf = requestAnimationFrame(render);
  }

  function render() {
    raf = 0;
    if (dirty.ov) drawOverview();
    if (dirty.detail) drawDetail();
    if (dirty.ov || dirty.handle || dirty.detail) placeOverlays();
    dirty = { ov: false, detail: false, handle: false };
  }

  // ---- 상태 바꾸기 ----
  let extHold = false; // 연표에서 끄는 중
  function setWindowIdx(a, b, fire = true) {
    const iMin = toIndex(MIN_YEAR);
    const iMax = toIndex(MAX_YEAR);
    if (b - a < MIN_WINDOW_SPAN) b = a + MIN_WINDOW_SPAN;
    if (a < iMin) { b += iMin - a; a = iMin; }
    if (b > iMax) { a -= b - iMax; b = iMax; }
    a = Math.max(a, iMin);
    const next = { from: fromIndex(a), to: fromIndex(b) };
    if (next.from === win.from && next.to === win.to) return;
    win = next;
    // 전체 막대 그림(눈금·시대)은 창과 상관없다: 창 테두리(오버레이)만 옮기고 캔버스는 다시 그리지 않는다
    schedule({ ov: true, detail: true, handle: true });
    if (fire) cb.onWindow({ ...win });
    // 현재 연도는 늘 창 안에
    if (year < win.from) setYear(win.from);
    else if (year > win.to) setYear(win.to);
  }

  function setYear(y, fire = true) {
    const ny = clampYear(y, MIN_YEAR, MAX_YEAR);
    if (ny === year) return;
    year = ny;
    // 창 밖이면 폭을 그대로 두고 창을 민다
    const i = toIndex(year);
    if (i < toIndex(win.from)) setWindowIdx(i, i + span());
    else if (i > toIndex(win.to)) setWindowIdx(i - span(), i);
    schedule({ ov: true, handle: true });
    if (fire) cb.onYear(year);
  }

  // ---- 그리기: 한 줄 막대 ----
  function eraColor(e, k) { return eraTone(SAFE_COLOR.test(e.color) ? e.color : ERA_FALLBACK[k % ERA_FALLBACK.length]); }

  function drawOverview() {
    const { ctx, w, h } = setupCanvas(overviewCanvas);
    const x0 = PAD, x1 = w - PAD;
    const bandY = 7, bandH = Math.max(18, Math.min(26, h - 34));
    const dotY = bandY + bandH + 6;
    const lo = zoom ? win.from : MIN_YEAR, hi = zoom ? win.to : MAX_YEAR;
    // 바탕 길(시대가 없는 때도 보이게)
    ctx.fillStyle = 'rgba(150, 178, 225, 0.12)';
    roundRect(ctx, x0, bandY, x1 - x0, bandH, 7);
    ctx.fill();
    // 시대 띠(이름은 들어갈 때만)
    ctx.font = `700 ${zoom ? 14 : 12.5}px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    eras.forEach((e, k) => {
      if (e.to < lo || e.from > hi) return;
      const a = Math.max(x0, barX(Math.max(e.from, lo)));
      const b = Math.min(x1, barX(Math.min(e.to, hi)));
      if (b - a < 1.5) return;
      const color = eraColor(e, k);
      ctx.fillStyle = color;
      ctx.globalAlpha = ERA_ALPHA;
      roundRect(ctx, a + 0.5, bandY, b - a - 1, bandH, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
      const tw = ctx.measureText(e.name).width;
      if (tw + 10 <= b - a) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(e.name, (a + b) / 2, bandY + bandH / 2 + 1);
      }
    });
    // 핀이 보이는 범위(바늘 ± bandHalf)
    const half = bandHalf();
    if (half > 0) {
      const a = Math.max(x0, barX(clampYear(addYears(year, -half)))), b = Math.min(x1, barX(clampYear(addYears(year, half))));
      ctx.fillStyle = 'rgba(246, 176, 49, 0.22)';
      ctx.fillRect(a, 3, Math.max(2, b - a), h - 6);
    }
    // 사건 점
    for (const y of marks) {
      if (y < lo || y > hi) continue;
      const x = barX(y);
      const inBand = half > 0 && Math.abs(toIndex(y) - toIndex(year)) <= half;
      ctx.fillStyle = inBand ? JU : 'rgba(225, 235, 252, 0.5)';
      ctx.beginPath();
      ctx.arc(x, dotY, inBand ? 2.6 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // 눈금 글자
    ctx.font = `500 12px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(215, 228, 250, 0.7)';
    let lastRight = -Infinity;
    const ticks = zoom ? tickYears(win.from, win.to, niceStep(span(), x1 - x0, 76)) : OVERVIEW_TICKS;
    for (const y of ticks) {
      const x = barX(y);
      const label = y === 1 ? '1년' : zoom && y > 0 ? `${y}` : formatYearShort(y);
      const tw = ctx.measureText(label).width;
      if (x - tw / 2 < lastRight + 10 || x - tw / 2 < x0 - 6 || x + tw / 2 > x1 + 6) continue;
      ctx.fillText(label, x, h - 4);
      lastRight = x + tw / 2;
    }
    // 바늘(지금 해)
    const nx = Math.round(barX(year)) + 0.5;
    ctx.strokeStyle = JU;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(nx, 2);
    ctx.lineTo(nx, h - 16);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // ---- 그리기: 확대 막대 ----
  function drawDetail() {
    const { ctx, w, h } = setupCanvas(detailCanvas);
    const x0 = PAD, x1 = w - PAD;
    // 얇은 모양(높이 70 미만, 지구본 보기 두 줄의 아래 줄): 시대 띠 없이 길·눈금·연도 글자만(눈금자)
    const thin = h < 70;
    const bandY = 6, bandH = 28;
    const trackY = thin ? 14 : 54;
    // 시대 띠
    if (!thin) {
    ctx.font = `700 14px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    eras.forEach((e, k) => {
      if (e.to < win.from || e.from > win.to) return;
      const a = Math.max(x0, dtX(Math.max(e.from, win.from)));
      const b = Math.min(x1, dtX(Math.min(e.to, win.to)));
      if (b - a < 2) return;
      const color = eraColor(e, k);
      ctx.fillStyle = color;
      ctx.globalAlpha = ERA_ALPHA;
      roundRect(ctx, a + 1, bandY, b - a - 2, bandH, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
      const tw = ctx.measureText(e.name).width;
      if (tw + 12 <= b - a) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(e.name, (a + b) / 2, bandY + bandH / 2 + 1);
      }
    });
    }
    // 길
    ctx.fillStyle = 'rgba(150, 178, 225, 0.18)';
    roundRect(ctx, x0, trackY - 3, x1 - x0, 6, 3);
    ctx.fill();
    // 눈금
    const sp = span();
    const pxPerYear = (x1 - x0) / Math.max(1, sp);
    const step = niceStep(sp, x1 - x0, 76);
    const minor = step >= 10 ? step / 5 : step >= 2 ? 1 : 0;
    if (minor && minor * pxPerYear >= 5) {
      ctx.strokeStyle = 'rgba(200, 215, 245, 0.22)';
      for (const y of tickYears(win.from, win.to, minor)) {
        const x = Math.round(dtX(y)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, trackY + 6);
        ctx.lineTo(x, trackY + 11);
        ctx.stroke();
      }
    }
    ctx.font = `${thin ? 600 : 500} 13px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    for (const y of tickYears(win.from, win.to, step)) {
      const x = dtX(y);
      ctx.strokeStyle = 'rgba(215, 228, 250, 0.5)';
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, trackY + 6);
      ctx.lineTo(Math.round(x) + 0.5, trackY + 15);
      ctx.stroke();
      const label = y < 0 ? formatYearShort(y) : `${y}년`;
      const tw = ctx.measureText(label).width;
      if (x - tw / 2 < 2 || x + tw / 2 > w - 2) continue;
      ctx.fillStyle = 'rgba(215, 228, 250, 0.75)';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, h - (thin ? 4 : 8));
    }
  }

  function placeOverlays() {
    // 구간 창
    const a = ovX(win.from), b = ovX(win.to);
    const vw = Math.max(b - a, MIN_WIN_PX);
    const left = (a + b) / 2 - vw / 2;
    ovWindow.style.transform = `translateX(${left.toFixed(1)}px)`;
    ovWindow.style.width = `${vw.toFixed(1)}px`;
    ovWindow.style.opacity = zoom ? '0' : '';
    overview.setAttribute('aria-valuenow', String(year));
    overview.setAttribute('aria-valuetext', formatYear(year));
    // 손잡이
    handle.style.transform = `translateX(${dtX(year).toFixed(1)}px)`;
    bubble.textContent = formatYear(year);
    handle.setAttribute('aria-valuenow', String(year));
    handle.setAttribute('aria-valuetext', formatYear(year));
  }

  // ---- 막대 조작 ----
  // 창 양 끝: 넓이 바꾸기. 그 밖: 바늘이 손가락을 따라가고(창도 같이) 멈추면 펼침(zoom). 창 안 톡: ±1년
  overview.setAttribute('role', 'slider');
  overview.setAttribute('aria-label', '연도 막대: 끌어서 해 옮기기, 노란 창 끝을 끌어 범위 바꾸기');
  overview.setAttribute('aria-valuemin', String(MIN_YEAR));
  overview.setAttribute('aria-valuemax', String(MAX_YEAR));
  const HOLD_MS = 450;
  let ovDrag = null;
  let holdTimer = 0;
  let zRaf = 0;
  function setZoom(on) {
    if (zoom === on) return;
    zoom = on;
    overview.classList.toggle('zoomed', on);
    schedule({ ov: true, handle: true });
  }
  function armHold() {
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { if (ovDrag && ovDrag.mode === 'scrub') setZoom(true); }, HOLD_MS);
  }
  // 끄는 동안 노란 창은 화면 폭을 그대로 둔다(2026-12-09 사용자 결정). 막대가 로그 눈금이라
  // 창이 담는 햇수는 옛날일수록 길고 지금에 가까울수록 짧아진다(기록 밀도에 맞음).
  function scrubTo(x) {
    if (zoom) { setYear(zYearAt(x)); return; }
    const wpx = ovDrag && ovDrag.wpx ? ovDrag.wpx : Math.max(ovX(win.to) - ovX(win.from), MIN_WIN_PX);
    const x0 = PAD, x1 = PAD + ovWidth();
    let l = x - wpx / 2, r = x + wpx / 2;
    if (l < x0) { r += x0 - l; l = x0; }
    if (r > x1) { l -= r - x1; r = x1; }
    setWindowIdx(toIndex(ovYearAt(Math.max(x0, l))), toIndex(ovYearAt(r)));
    setYear(ovYearAt(x));
  }
  function zoomEdgePan() {
    zRaf = 0;
    if (!ovDrag || !zoom) return;
    const x = ovDrag.lastX;
    const over = x < PAD ? -1 : x > overview.clientWidth - PAD ? 1 : 0;
    if (!over) return;
    const d = Math.max(1, Math.round(span() * 0.006)) * over;
    setWindowIdx(toIndex(win.from) + d, toIndex(win.to) + d);
    setYear(over < 0 ? win.from : win.to);
    zRaf = requestAnimationFrame(zoomEdgePan);
  }
  overview.addEventListener('pointerdown', (e) => {
    if (ovDrag) return;
    e.preventDefault();
    const rect = overview.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const a = ovX(win.from), b = ovX(win.to);
    const vw = Math.max(b - a, MIN_WIN_PX);
    const vl = (a + b) / 2 - vw / 2, vr = vl + vw;
    const inner = Math.min(EDGE, vw / 4);
    let mode;
    if (x >= vl - EDGE && x <= vl + inner && Math.abs(x - ovX(year)) > 8) mode = 'left';
    else if (x >= vr - inner && x <= vr + EDGE && Math.abs(x - ovX(year)) > 8) mode = 'right';
    else mode = 'scrub';
    const inside = x > vl && x < vr;
    const grabDx = mode === 'left' ? ovX(win.from) - x : mode === 'right' ? ovX(win.to) - x : 0;
    ovDrag = { id: e.pointerId, mode, grabDx, rectLeft: rect.left, startX: x, lastX: x, moved: false, inside, wpx: Math.max(b - a, MIN_WIN_PX) };
    overview.setPointerCapture(e.pointerId);
    ovWindow.classList.add('active');
    // 창 밖을 누르면 바로 그리로(창 안은 끌기 시작하거나 톡으로 끝날 때까지 기다린다)
    if (mode === 'scrub' && !inside) { ovDrag.moved = true; scrubTo(x); }
    if (mode === 'scrub') armHold();
  });
  overview.addEventListener('pointermove', (e) => {
    if (!ovDrag || e.pointerId !== ovDrag.id) return;
    const x = e.clientX - ovDrag.rectLeft;
    const dx = x - ovDrag.lastX;
    if (!ovDrag.moved && Math.abs(x - ovDrag.startX) < 6) return;
    ovDrag.moved = true;
    ovDrag.lastX = x;
    if (ovDrag.mode === 'scrub') {
      if (Math.abs(dx) > 2) armHold(); // 움직이는 동안은 펼치지 않는다
      scrubTo(x);
      if (zoom && !zRaf && (x < PAD || x > overview.clientWidth - PAD)) zRaf = requestAnimationFrame(zoomEdgePan);
      return;
    }
    const i = toIndex(ovYearAt(x + ovDrag.grabDx));
    if (ovDrag.mode === 'left') setWindowIdx(Math.min(i, toIndex(win.to) - MIN_WINDOW_SPAN), toIndex(win.to));
    else setWindowIdx(toIndex(win.from), Math.max(i, toIndex(win.from) + MIN_WINDOW_SPAN));
  });
  const ovEnd = (e) => {
    if (!ovDrag || e.pointerId !== ovDrag.id) return;
    const d = ovDrag;
    ovDrag = null;
    clearTimeout(holdTimer);
    if (zRaf) { cancelAnimationFrame(zRaf); zRaf = 0; }
    ovWindow.classList.remove('active');
    // 창 안을 톡: 바늘 쪽으로 1년
    if (d.mode === 'scrub' && !d.moved && d.inside && e.type === 'pointerup') setYear(addYears(year, d.startX < ovX(year) ? -1 : 1));
    setZoom(false);
    cb.onCommit();
  };
  overview.addEventListener('pointerup', ovEnd);
  overview.addEventListener('pointercancel', ovEnd);

  // ---- 확대 막대 조작 ----
  let dtDrag = null;
  let edgeRaf = 0;
  function edgePan() {
    edgeRaf = 0;
    if (!dtDrag) return;
    const x = dtDrag.lastX;
    const over = x < PAD ? -1 : x > detail.clientWidth - PAD ? 1 : 0;
    if (!over) return;
    // 끝을 넘어 끌면 창을 그쪽으로 천천히 민다
    const d = Math.max(1, Math.round(span() * 0.006)) * over;
    setWindowIdx(toIndex(win.from) + d, toIndex(win.to) + d);
    setYear(over < 0 ? win.from : win.to);
    edgeRaf = requestAnimationFrame(edgePan);
  }
  detail.addEventListener('pointerdown', (e) => {
    if (dtDrag) return;
    e.preventDefault();
    const rect = detail.getBoundingClientRect();
    dtDrag = { id: e.pointerId, rectLeft: rect.left, lastX: e.clientX - rect.left };
    detail.setPointerCapture(e.pointerId);
    handle.classList.add('active');
    setYear(dtYearAt(dtDrag.lastX));
  });
  detail.addEventListener('pointermove', (e) => {
    if (!dtDrag || e.pointerId !== dtDrag.id) return;
    dtDrag.lastX = e.clientX - dtDrag.rectLeft;
    setYear(dtYearAt(dtDrag.lastX));
    if (!edgeRaf && (dtDrag.lastX < PAD || dtDrag.lastX > detail.clientWidth - PAD)) edgeRaf = requestAnimationFrame(edgePan);
  });
  const dtEnd = (e) => {
    if (!dtDrag || e.pointerId !== dtDrag.id) return;
    dtDrag = null;
    if (edgeRaf) { cancelAnimationFrame(edgeRaf); edgeRaf = 0; }
    handle.classList.remove('active');
    cb.onCommit();
  };
  detail.addEventListener('pointerup', dtEnd);
  detail.addEventListener('pointercancel', dtEnd);

  // ---- ◀ ▶ (길게 누르면 반복) ----
  function bindNudge(btn, dir) {
    let timer = 0;
    let active = null;
    const stop = (e) => {
      if (active === null || (e && e.pointerId !== active)) return;
      active = null;
      nudging--;
      clearTimeout(timer);
      timer = 0;
      btn.classList.remove('active');
      cb.onCommit();
    };
    btn.addEventListener('pointerdown', (e) => {
      if (active !== null) return;
      e.preventDefault();
      active = e.pointerId;
      nudging++;
      btn.setPointerCapture(e.pointerId);
      btn.classList.add('active');
      setYear(addYears(year, dir));
      let n = 0;
      const repeat = () => {
        n++;
        setYear(addYears(year, dir * (n > 25 ? 5 : 1))); // 오래 누르면 5년씩
        timer = setTimeout(repeat, n > 8 ? 60 : 110);
      };
      timer = setTimeout(repeat, 450);
    });
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointercancel', stop);
    // 키보드(Enter/Space)
    btn.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      setYear(addYears(year, dir));
      cb.onCommit();
    });
  }
  bindNudge(prevBtn, -1);
  bindNudge(nextBtn, +1);

  // 키보드 화살표(개발·데스크톱용)
  let keyHeld = false;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    e.preventDefault();
    keyHeld = true;
    setYear(addYears(year, (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1)));
  });
  window.addEventListener('keyup', (e) => {
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && keyHeld) { keyHeld = false; cb.onCommit(); }
  });

  // ---- 바깥에서 부르는 것 ----
  return {
    setEras(list) {
      eras = list.slice().sort((a, b) => a.from - b.from);
      schedule({ ov: true, detail: true });
    },
    resize() { schedule({ ov: true, detail: true, handle: true }); },
    /** 사건 해(막대 위 작은 점) */
    setMarks(list) { marks = [...new Set(list.filter(Number.isFinite))].sort((a, b) => a - b); schedule({ ov: true }); },
    setYear(y) { setYear(y, false); },
    /**
     * 찾기 등에서 한 해로 바로 옮기기. 그해가 확대 막대 창 밖이면 창을 그해 가운데로 옮긴다
     * (폭은 지금 폭을 40~600년 사이로 맞춰 쓴다). onYear/onWindow를 부르고 끝에 onCommit을 한 번 부른다.
     */
    jumpTo(y) {
      const ny = clampYear(y, MIN_YEAR, MAX_YEAR);
      if (ny < win.from || ny > win.to) {
        const s = Math.max(MIN_WINDOW_SPAN * 2, Math.min(600, span()));
        const a = Math.round(toIndex(ny) - s / 2);
        setWindowIdx(a, a + s);
      }
      setYear(ny);
      cb.onCommit();
    },
    /** 연표에서 끌기·두 손가락 줌: 창을 바로 옮긴다(onWindow). 손을 떼면 commit() */
    setWindow(from, to) { setWindowIdx(Math.round(toIndex(from)), Math.round(toIndex(to))); },
    /** 연표의 노란 선 끌기: 해를 바꾼다(onYear). 손을 떼면 commit() */
    moveYear(y) { setYear(Math.round(y)); },
    /** 바깥(연표)에서 끄는 중이라고 알린다. false로 끝낼 때 onCommit을 한 번 부른다 */
    hold(on) {
      extHold = !!on;
      if (!on) cb.onCommit();
    },
    get year() { return year; },
    get window() { return { ...win }; },
    get span() { return span(); },
    /** 손으로 끄는 중인가(막대·◀▶·화살표 키). 이때는 무거운 일을 미루고 손을 뗄 때(onCommit) 한다 */
    get dragging() { return !!(ovDrag || dtDrag || nudging > 0 || keyHeld || extHold); },
  };
}
