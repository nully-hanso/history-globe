// 계정 화면(account.html): 로그인 / 새 아이디 만들기 / 로그아웃. 관리자면 '카드 확인하러 가기'.
import { loadConfig, enabled, signIn, signUp, signOut, currentSession, cachedSession } from './account.js';

const $ = (id) => document.getElementById(id);
let mode = 'in';

function setMode(m) {
  mode = m;
  $('tabIn').setAttribute('aria-pressed', String(m === 'in'));
  $('tabUp').setAttribute('aria-pressed', String(m === 'up'));
  $('submit').textContent = m === 'in' ? '로그인' : '새 아이디 만들기';
  $('pw').autocomplete = m === 'in' ? 'current-password' : 'new-password';
  msg('');
}
function msg(t, kind = '') { $('msg').textContent = t; $('msg').dataset.kind = kind; }

function render(s) {
  $('signedIn').hidden = !s;
  $('signedOut').hidden = !!s;
  if (!s) return;
  $('who').textContent = `${s.id || '이름 없는 아이디'}로 로그인했어요`;
  $('role').textContent = s.admin ? '관리자예요. 카드마다 확인 체크를 할 수 있어요.' : '일반 아이디예요.';
  $('adminLink').hidden = !s.admin;
}

async function main() {
  const cfg = await loadConfig();
  if (!enabled(cfg)) { $('off').hidden = false; return; }
  render(cachedSession());
  render(await currentSession({ recheckAdmin: true }));
  $('tabIn').addEventListener('click', () => setMode('in'));
  $('tabUp').addEventListener('click', () => setMode('up'));
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('uid').value.trim().toLowerCase();
    const pw = $('pw').value;
    $('submit').disabled = true;
    msg(mode === 'in' ? '로그인하는 중…' : '만드는 중…');
    const r = mode === 'in' ? await signIn(id, pw) : await signUp(id, pw);
    $('submit').disabled = false;
    if (!r.ok) { msg(r.error); return; }
    $('pw').value = '';
    msg('');
    render(r.session);
  });
  $('signOut').addEventListener('click', async () => { await signOut(); render(null); });
}
main();
