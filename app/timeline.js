// 연도 막대 2줄 (D7).
//  - 전체 막대: -3400..2024 비선형. 구간 창을 끌어 옮기고, 양 끝을 끌어 넓이를 바꾼다(최소 20년).
//  - 확대 막대: 구간 창을 선형으로 펼침. 둥근 손잡이로 1년 단위. 위에 한국사 시대 띠.
//  - ◀ ▶ : ±1년, 길게 누르면 반복.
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

export function createTimeline(els, init, cb) {
  const { overview, overviewCanvas, ovWindow, detail, detailCanvas, handle, bubble, prevBtn, nextBtn } = els;
  let year = init.year;
  let win = { ...init.window };
  let eras = [];
  let dirty = { ov: true, detail: true, handle: true };
  let raf = 0;
  let nudging = 0; // ◀ ▶ 를 누르고 있는 수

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
    schedule({ detail: true, handle: true });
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
    schedule({ handle: true });
    if (fire) cb.onYear(year);
  }

  // ---- 그리기: 전체 막대 ----
  function drawOverview() {
    const { ctx, w, h } = setupCanvas(overviewCanvas);
    const trackY = Math.round(h * 0.42);
    const x0 = PAD, x1 = w - PAD;
    // 끝 글자
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = 'rgba(205, 220, 245, 0.55)';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText('옛날', x0, 13);
    ctx.textAlign = 'right';
    ctx.fillText('지금', x1, 13);
    // 길
    ctx.fillStyle = 'rgba(150, 178, 225, 0.16)';
    roundRect(ctx, x0, trackY - 4, x1 - x0, 8, 4);
    ctx.fill();
    // 한국사 시대(옅게)
    eras.forEach((e, k) => {
      const a = ovX(Math.max(e.from, MIN_YEAR)), b = ovX(Math.min(e.to, MAX_YEAR));
      ctx.fillStyle = SAFE_COLOR.test(e.color) ? e.color : ERA_FALLBACK[k % ERA_FALLBACK.length];
      ctx.globalAlpha = 0.45;
      ctx.fillRect(a, trackY - 2, Math.max(1, b - a), 4);
      ctx.globalAlpha = 1;
    });
    // 작은 눈금: 간격이 6px 이상인 단위만
    ctx.strokeStyle = 'rgba(200, 215, 245, 0.22)';
    ctx.lineWidth = 1;
    const drawn = new Set();
    for (const step of [1000, 500, 100, 50, 10]) {
      for (let v = Math.ceil(MIN_YEAR / step) * step; v <= MAX_YEAR; v += step) {
        const y = v === 0 ? 1 : v;
        if (drawn.has(y) || y < MIN_YEAR) continue;
        const gap = ovX(clampYear(addYears(y, step))) - ovX(y);
        if (gap < 6) continue;
        drawn.add(y);
        const x = Math.round(ovX(y)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, trackY + 6);
        ctx.lineTo(x, trackY + (step >= 500 ? 12 : 9));
        ctx.stroke();
      }
    }
    // 큰 눈금 + 글자 (겹치면 건너뜀)
    ctx.font = `500 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(215, 228, 250, 0.72)';
    let lastRight = -Infinity;
    for (const y of OVERVIEW_TICKS) {
      const x = ovX(y);
      const label = y === 1 ? '1년' : formatYearShort(y);
      const tw = ctx.measureText(label).width;
      if (x - tw / 2 < lastRight + 10 || x - tw / 2 < x0 - 6 || x + tw / 2 > x1 + 6) continue;
      ctx.fillText(label, x, h - 6);
      ctx.strokeStyle = 'rgba(215, 228, 250, 0.45)';
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, trackY + 6);
      ctx.lineTo(Math.round(x) + 0.5, trackY + 14);
      ctx.stroke();
      lastRight = x + tw / 2;
    }
  }

  // ---- 그리기: 확대 막대 ----
  function drawDetail() {
    const { ctx, w, h } = setupCanvas(detailCanvas);
    const x0 = PAD, x1 = w - PAD;
    const bandY = 6, bandH = 28;
    const trackY = 54;
    // 시대 띠
    ctx.font = `700 14px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    eras.forEach((e, k) => {
      if (e.to < win.from || e.from > win.to) return;
      const a = Math.max(x0, dtX(Math.max(e.from, win.from)));
      const b = Math.min(x1, dtX(Math.min(e.to, win.to)));
      if (b - a < 2) return;
      const color = SAFE_COLOR.test(e.color) ? e.color : ERA_FALLBACK[k % ERA_FALLBACK.length];
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.82;
      roundRect(ctx, a + 1, bandY, b - a - 2, bandH, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
      const tw = ctx.measureText(e.name).width;
      if (tw + 12 <= b - a) {
        ctx.fillStyle = textOn(color);
        ctx.fillText(e.name, (a + b) / 2, bandY + bandH / 2 + 1);
      }
    });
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
    ctx.font = `500 13px ${FONT}`;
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
      ctx.fillText(label, x, h - 8);
    }
  }

  function placeOverlays() {
    // 구간 창
    const a = ovX(win.from), b = ovX(win.to);
    const vw = Math.max(b - a, MIN_WIN_PX);
    const left = (a + b) / 2 - vw / 2;
    ovWindow.style.transform = `translateX(${left.toFixed(1)}px)`;
    ovWindow.style.width = `${vw.toFixed(1)}px`;
    // 손잡이
    handle.style.transform = `translateX(${dtX(year).toFixed(1)}px)`;
    bubble.textContent = formatYear(year);
    handle.setAttribute('aria-valuenow', String(year));
    handle.setAttribute('aria-valuetext', formatYear(year));
  }

  // ---- 전체 막대 조작 ----
  let ovDrag = null;
  overview.addEventListener('pointerdown', (e) => {
    if (ovDrag) return;
    e.preventDefault();
    const rect = overview.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const a = ovX(win.from), b = ovX(win.to);
    const vw = Math.max(b - a, MIN_WIN_PX);
    const vl = (a + b) / 2 - vw / 2, vr = vl + vw;
    const inner = Math.min(EDGE, vw / 3);
    let mode;
    if (x >= vl - EDGE && x <= vl + inner) mode = 'left';
    else if (x >= vr - inner && x <= vr + EDGE) mode = 'right';
    else if (x > vl && x < vr) mode = 'move';
    else {
      // 창 밖을 누르면 그 자리로 창을 옮기고 이어서 끌 수 있게
      const c = toIndex(ovYearAt(x));
      const s = span();
      setWindowIdx(Math.round(c - s / 2), Math.round(c - s / 2) + s);
      mode = 'move';
    }
    const anchor = toIndex(ovYearAt(x));
    // 끝을 잡을 때: 손가락과 실제 끝 사이 거리(px)를 기억해 둔다. 안 그러면 잡는 순간 끝이 손가락으로 튄다
    const grabDx = mode === 'left' ? ovX(win.from) - x : mode === 'right' ? ovX(win.to) - x : 0;
    ovDrag = { id: e.pointerId, mode, anchor, grabDx, fromOff: toIndex(win.from) - anchor, toOff: toIndex(win.to) - anchor, rectLeft: rect.left };
    overview.setPointerCapture(e.pointerId);
    ovWindow.classList.add('active');
  });
  overview.addEventListener('pointermove', (e) => {
    if (!ovDrag || e.pointerId !== ovDrag.id) return;
    const x = e.clientX - ovDrag.rectLeft;
    const i = toIndex(ovYearAt(x + ovDrag.grabDx));
    if (ovDrag.mode === 'move') {
      const s = ovDrag.toOff - ovDrag.fromOff;
      setWindowIdx(i + ovDrag.fromOff, i + ovDrag.fromOff + s);
    } else if (ovDrag.mode === 'left') {
      setWindowIdx(Math.min(i, toIndex(win.to) - MIN_WINDOW_SPAN), toIndex(win.to));
    } else {
      setWindowIdx(toIndex(win.from), Math.max(i, toIndex(win.from) + MIN_WINDOW_SPAN));
    }
  });
  const ovEnd = (e) => {
    if (!ovDrag || e.pointerId !== ovDrag.id) return;
    ovDrag = null;
    ovWindow.classList.remove('active');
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
