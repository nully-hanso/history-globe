// '미확인' 표시와 관리자 '확인' 단추(카드 크게 보기·지구본 옆 창·카드 도감이 함께 쓴다).
// - 표시: 확인 안 된 카드에 '미확인'(귤색), 확인된 카드에 '확인함'. 모든 표시는 한 번에 고쳐진다
//   (문서 안의 [data-hg-check] 요소를 다시 칠하므로 화면마다 구독할 필요가 없다).
// - 단추: 관리자로 로그인했을 때만 보인다. 누르면 Supabase에 저장(app/checks.js setChecked).

import { loadChecks, isChecked, onChecksChange, setChecked } from './checks.js';
import { cachedSession, currentSession, onAccountChange } from './account.js';

const CSS = `
.hg-chk{display:inline-flex;align-items:center;gap:.25em;padding:.15em .6em;border-radius:999px;font-size:.78rem;font-weight:700;line-height:1.4;letter-spacing:0;white-space:nowrap;vertical-align:middle}
.hg-chk[data-state="todo"]{background:#f59e0b;color:#1f1300}
.hg-chk[data-state="ok"]{background:rgba(52,211,153,.18);color:#6ee7b7;border:1px solid rgba(110,231,183,.45)}
.cardbox-slot{position:relative}
.hg-chk-float{position:absolute;top:10px;left:10px;z-index:5;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.35)}
.hg-chk-btn{appearance:none;border:2px solid #f59e0b;background:#1f1300;color:#fde68a;border-radius:999px;padding:.45em 1em;font:inherit;font-weight:700;cursor:pointer}
.hg-chk-btn[data-on="1"]{border-color:#34d399;background:#052e1f;color:#a7f3d0}
.hg-chk-btn[disabled]{opacity:.55}
.hg-chk-btn[hidden]{display:none}
`;

let started = false;
function start() {
  if (started) return;
  started = true;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  onChecksChange(repaint);
  onAccountChange(repaint);
  loadChecks();
  currentSession({ recheckAdmin: true }).then(repaint).catch(() => {});
}

function isAdmin() {
  const s = cachedSession();
  return !!(s && s.admin);
}

function paintChip(n) {
  const ok = isChecked(n.dataset.hgCheck);
  n.dataset.state = ok ? 'ok' : 'todo';
  n.textContent = ok ? '확인함' : '미확인';
  n.title = ok ? '한소쌤이 확인한 카드예요' : '아직 확인하지 않은 카드예요';
}
function paintBtn(b) {
  const ok = isChecked(b.dataset.hgCheckBtn);
  b.hidden = !isAdmin();
  if (b.dataset.busy === '1') return;
  b.dataset.on = ok ? '1' : '0';
  b.textContent = ok ? '✓ 확인함 (누르면 취소)' : '확인했어요';
}
function repaint() {
  document.querySelectorAll('[data-hg-check]').forEach(paintChip);
  document.querySelectorAll('[data-hg-check-btn]').forEach(paintBtn);
}

/** '미확인'/'확인함' 표시 요소. float면 카드 왼쪽 위에 겹쳐 놓는다(부모가 position을 가져야 함) */
export function checkChip(id, o = {}) {
  start();
  const n = document.createElement('span');
  n.className = o.float ? 'hg-chk hg-chk-float' : 'hg-chk';
  n.dataset.hgCheck = id;
  paintChip(n);
  return n;
}

/** 관리자 '확인' 단추(관리자가 아니면 숨김). className을 덧붙일 수 있다 */
export function checkButton(id, cls = '') {
  start();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `hg-chk-btn ${cls}`.trim();
  b.dataset.hgCheckBtn = id;
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const want = !isChecked(id);
    b.dataset.busy = '1';
    b.disabled = true;
    b.textContent = '저장 중…';
    const r = await setChecked(id, want);
    b.dataset.busy = '0';
    b.disabled = false;
    paintBtn(b);
    if (!r.ok) {
      b.textContent = r.error;
      setTimeout(() => paintBtn(b), 2500);
    }
  });
  paintBtn(b);
  return b;
}

/** 지금 '미확인' 표시 글(옆 창 배지처럼 글자만 필요할 때). 불러오기 전에는 '미확인' */
export function checkWord(id) {
  start();
  return isChecked(id) ? '' : '미확인';
}

/** 상태가 바뀌면 부른다(글자 배지를 다시 그려야 하는 화면용) */
export { onChecksChange };
export function isAdminNow() { start(); return isAdmin(); }
