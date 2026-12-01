// 앱 껍데기: BUILD 자동 새로고침(D19), 화면 확대·튕김 막기, 출처 시트, 오류 안내.

import { BUILD, PATHS } from './config.js';
import { bindLongPress } from './panel.js';

const SAFE_REL = /^[\w\-./]+$/;

/** 출처 시트 링크 주소 검사: https 주소, 또는 같은 사이트 안의 상대 경로(근거 문헌 목록 등)만 */
function sheetUrl(href) {
  if (typeof href !== 'string' || !href) return null;
  try {
    if (href.startsWith('https://')) return new URL(href).href;
    if (SAFE_REL.test(href) && !href.includes('..') && !href.startsWith('/')) return new URL(href, location.href).href;
  } catch (e) { /* 잘못된 주소 */ }
  return null;
}

/** version.json의 build가 다르면 한 번만 새로 연다(sessionStorage로 반복 방지) */
export async function checkVersion() {
  if (BUILD === 'dev') return;
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const j = await res.json();
    if (!j || typeof j.build !== 'string' || j.build === BUILD) return;
    const key = 'hg-reloaded-for';
    if (sessionStorage.getItem(key) === j.build) return; // 이미 한 번 시도함
    sessionStorage.setItem(key, j.build);
    const u = new URL(location.href);
    u.searchParams.set('b', j.build); // 주소를 바꿔 예전 index.html 캐시를 건너뛴다
    location.replace(u.toString());
  } catch (e) {
    // 오프라인이거나 저장소를 못 쓰면 그냥 지금 판으로 계속
  }
}

/** 페이지 핀치 확대·스크롤 튕김 막기. 지구본·막대는 각자 pointer 이벤트로 처리한다 */
export function preventPageGestures() {
  const block = (e) => e.preventDefault();
  document.addEventListener('gesturestart', block, { passive: false });
  document.addEventListener('gesturechange', block, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 || !e.target.closest('.scroll, .scroll-x')) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', block, { passive: false });
  document.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('a')) e.preventDefault();
  });
}

export function setupAttribution() {
  const sheet = document.getElementById('sheet');
  const open = document.getElementById('openSheet');
  const close = document.getElementById('closeSheet');
  const set = (on) => {
    sheet.hidden = !on;
    open.setAttribute('aria-expanded', on ? 'true' : 'false');
  };
  open.addEventListener('click', () => set(sheet.hidden));
  close.addEventListener('click', () => set(false));
  sheet.addEventListener('click', (e) => { if (e.target === sheet) set(false); });

  // 바깥 링크도 부모용 링크처럼 길게 눌러야 열린다(아이가 앱 밖으로 나가지 않게, D21)
  for (const btn of sheet.querySelectorAll('.sheet-link')) {
    bindLongPress(btn, () => sheetUrl(btn.dataset.href));
  }

  // 근거 문헌 목록·데이터 출처 파일이 있으면 링크를 보여 준다
  for (const [id, path] of [['koreaSources', PATHS.koreaSources], ['dataAttribution', PATHS.attribution]]) {
    const btn = document.getElementById(id);
    fetch(path, { method: 'HEAD', cache: 'no-store' }).then((r) => {
      if (r.ok) { btn.dataset.href = path; btn.closest('li').hidden = false; }
    }).catch(() => {});
  }
}

/** 더보기(폰): 나라 이름 켜고 끄기·출처·판 번호. 실제 일은 위 막대의 원래 버튼(#labelsBtn, #openSheet)이 한다 */
export function setupMoreMenu() {
  const btn = document.getElementById('moreBtn');
  const menu = document.getElementById('moreMenu');
  const labels = document.getElementById('moreLabels');
  const sheetBtn = document.getElementById('moreSheet');
  const origLabels = document.getElementById('labelsBtn');
  const origSheet = document.getElementById('openSheet');
  if (!btn || !menu) return;
  document.getElementById('moreBuild').textContent = `판 ${BUILD}`;
  const syncLabels = () => {
    const on = origLabels.getAttribute('aria-pressed') !== 'false';
    labels.setAttribute('aria-pressed', on ? 'true' : 'false');
    labels.querySelector('.more-state').textContent = on ? '켜짐' : '꺼짐';
  };
  const set = (on, refocus) => {
    menu.hidden = !on;
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { syncLabels(); labels.focus(); } else if (refocus) btn.focus();
  };
  btn.addEventListener('click', () => set(menu.hidden));
  menu.addEventListener('click', (e) => { if (e.target === menu) set(false); });
  document.addEventListener('keydown', (e) => { if (!menu.hidden && e.key === 'Escape') set(false, true); });
  labels.addEventListener('click', () => { origLabels.click(); syncLabels(); });
  sheetBtn.addEventListener('click', () => {
    set(false);
    origSheet.click();
    document.getElementById('closeSheet').focus();
  });
}

export function showFatal(message) {
  const box = document.getElementById('fatal');
  document.getElementById('fatalMsg').textContent = message;
  box.hidden = false;
}

document.getElementById('fatalReload')?.addEventListener('click', () => location.reload());

/**
 * 가로로 밀어 보는 줄(대륙 버튼, 한국사 연표 막대). iPad Safari에서 페이지 터치를 막아 둔 탓에
 * 기본 가로 스크롤이 안 먹는 경우가 있어, 손가락으로 끄는 만큼 직접 scrollLeft를 옮긴다.
 * 8px 넘게 끌면 끌기로 보고, 그 뒤의 click은 막는다(버튼이 눌리지 않게). 넘칠 때만 움직인다.
 */
export function enableDragScroll(el) {
  let start = null;
  let dragged = false;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    if (el.scrollWidth <= el.clientWidth + 1) return;
    start = { x: e.clientX, left: el.scrollLeft, id: e.pointerId, t: e.timeStamp, lastX: e.clientX, v: 0 };
    dragged = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    if (!dragged && Math.abs(dx) > 8) {
      dragged = true;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 Safari */ }
    }
    if (dragged) {
      el.scrollLeft = start.left - dx;
      const dt = Math.max(1, e.timeStamp - start.t);
      start.v = (e.clientX - start.lastX) / dt;
      start.lastX = e.clientX;
      start.t = e.timeStamp;
    }
  });
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    // 손을 뗄 때 조금 더 미끄러지게
    let v = start.v * 16;
    start = null;
    if (!dragged || Math.abs(v) < 1) return;
    const step = () => {
      el.scrollLeft -= v;
      v *= 0.92;
      if (Math.abs(v) > 0.5) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; }
  }, true);
}
