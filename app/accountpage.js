// 계정 화면(account.html): 로그인 / 새 아이디 만들기 / 로그아웃. 관리자면 '카드 확인하러 가기'.
// 틈틈의 세계와 같은 프로젝트(idDomain 비어 있음)면 로그인 칸 대신 상태만 보인다. 로그인·로그아웃은 틈틈의 세계에서 한다(2026-12-18).
import { loadConfig, enabled, signupOpen, signIn, signUp, signOut, currentSession, cachedSession, hubStatus } from './account.js';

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

function renderHub(s, h) {
  $('hub').hidden = false;
  const link = $('hubLink');
  if (s) {
    $('hubWho').textContent = `틈틈의 세계 가족 계정으로 로그인돼 있어요 (${s.email || s.id || '이메일 없음'})`;
    $('hubRole').textContent = s.admin ? '관리자예요. 카드마다 확인 체크를 할 수 있어요.' : '관리자가 아니에요.';
    link.hidden = !s.admin;
    link.href = 'admin.html';
    link.textContent = '카드 확인하러 가기';
    return;
  }
  $('hubWho').textContent = h && h.expired ? '틈틈의 세계를 한 번 열어 주세요' : '틈틈의 세계에서 로그인해 주세요';
  $('hubRole').textContent = h && h.expired ? '로그인이 오래돼서, 틈틈의 세계를 열면 다시 이어져요.' : '틈틈의 세계 가족 계정으로 로그인하면 여기서도 이어져요.';
  link.hidden = false;
  link.href = '../kids-hub/';
  link.textContent = '틈틈의 세계 열기';
}

async function main() {
  const cfg = await loadConfig();
  if (!enabled(cfg)) { $('off').hidden = false; return; }
  if (!signupOpen(cfg)) {
    // 틈틈의 세계와 같은 프로젝트: 로그인 칸 없이 상태만(먼저 기억한 값으로 그리고, 관리자 여부를 다시 물어 고친다)
    const h = await hubStatus();
    renderHub(cachedSession(), h);
    renderHub(await currentSession({ recheckAdmin: true }), h);
    return;
  }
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
