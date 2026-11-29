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

export function showFatal(message) {
  const box = document.getElementById('fatal');
  document.getElementById('fatalMsg').textContent = message;
  box.hidden = false;
}

document.getElementById('fatalReload')?.addEventListener('click', () => location.reload());
