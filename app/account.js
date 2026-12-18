// 회원·관리자 계정 (Supabase). 라이브러리 없이 fetch로 Supabase의 공개 REST만 쓴다.
// - 설정: app/account-config.json { supabaseUrl, supabaseKey(공개 키: anon 또는 publishable), idDomain }.
//   비어 있으면 계정 기능은 꺼진다(enabled() = false). 비밀 키(service_role 등)는 절대 넣지 않는다.
// - 아이디: 개인정보를 적게 받으려고 이메일 대신 아이디만 받는다. Supabase는 이메일 모양이 필요해서
//   '아이디@idDomain'으로 바꿔 보낸다(그 주소로 메일은 가지 않는다. Supabase에서 이메일 확인을 꺼 둔다).
// - idDomain이 비어 있으면 새 아이디 만들기는 꺼지고, 로그인은 이메일로 한다.
//   틈틈의 세계와 같은 Supabase 프로젝트를 쓸 때가 이 경우다(가족 계정 이메일로 로그인, 2026-12-16).
// - 관리자: Supabase의 admins 표에 있는 사람. 표에 넣는 일은 한소쌤이 Supabase 화면에서 직접 한다(supabase/README.md).
// - 로그인 정보는 이 기기 localStorage 'historyGlobeAccount'에 둔다('hg'로 시작하지 않아 아이/어른 기록 나누기와 상관없다).
// - 틈틈의 세계 로그인(2026-12-18): 같은 주소(nully-hanso.github.io)라 localStorage를 같이 쓴다. 틈틈의 세계(supabase-js v2)가
//   'sb-<프로젝트>-auth-token'에 둔 로그인을 읽기만 해서 먼저 쓴다. 새로 받기(refresh)는 하지 않는다
//   (받으면 refresh 토큰이 바뀌어 틈틈의 세계 쪽 로그인이 풀린다). 만료됐으면 틈틈의 세계를 한 번 열어 달라고 안내한다.
//   관리자인지는 'historyGlobeHubAdmin' {uid, admin}에 따로 기억한다(틈틈의 세계 칸에는 절대 쓰지 않는다).

import { versioned } from './config.js';

const KEY = 'historyGlobeAccount';
export const ID_RE = /^[a-z0-9_]{3,20}$/;

let cfgP = null;
let cfgNow = null; // 읽은 설정(cachedSession이 기다리지 않고 쓴다)
/** 설정 읽기(한 번). 못 읽으면 꺼진 설정 */
export function loadConfig() {
  cfgP ||= fetch(versioned('app/account-config.json'))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((c) => ({
      url: typeof c.supabaseUrl === 'string' ? c.supabaseUrl.trim().replace(/\/+$/, '') : '',
      key: typeof c.supabaseKey === 'string' ? c.supabaseKey.trim() : '',
      idDomain: typeof c.idDomain === 'string' ? c.idDomain.trim().replace(/^@/, '') : '',
    }))
    .then((c) => (cfgNow = c));
  return cfgP;
}

/** 새 아이디 만들기를 받나(아이디용 주소가 있을 때만) */
export function signupOpen(cfg) {
  return !!(cfg && cfg.idDomain);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** 로그인 칸에 적은 것 → Supabase에 보낼 이메일. '@'가 있으면 이메일 그대로, 없으면 아이디로 본다 */
export function loginEmail(input, domain) {
  const v = String(input || '').trim().toLowerCase();
  if (v.includes('@')) return EMAIL_RE.test(v) ? v : null;
  return idToEmail(v, domain);
}

/** 계정 기능이 켜져 있나(주소·공개 키가 있음) */
export function enabled(cfg) {
  return !!(cfg && /^https:\/\/[^/]+$/.test(cfg.url) && cfg.key);
}

/** 아이디 → Supabase에 보낼 이메일 모양. 아이디가 틀리면 null */
export function idToEmail(id, domain) {
  const v = String(id || '').trim().toLowerCase();
  if (!ID_RE.test(v) || !domain) return null;
  return `${v}@${domain}`;
}

/** supabase-js v2 기본 저장 칸 이름: 'sb-' + 주소 첫 마디 + '-auth-token' */
export function hubKey(url) {
  const m = /^https:\/\/([^./]+)\./.exec(String(url || ''));
  return m ? `sb-${m[1]}-auth-token` : null;
}

/**
 * 틈틈의 세계 로그인 글(JSON) → 이 앱의 로그인 모양 { hub, id, email, uid, access, exp, admin }.
 * 만료(60초 안 남음 포함)면 { hub: true, expired: true, email }. 없거나 깨졌으면 null.
 */
export function parseHub(raw, now = Date.now()) {
  let j;
  try { j = JSON.parse(raw || 'null'); } catch (e) { return null; }
  if (!j || typeof j.access_token !== 'string' || !j.access_token || !j.user || typeof j.user.id !== 'string') return null;
  const email = typeof j.user.email === 'string' ? j.user.email : '';
  const exp = Number(j.expires_at) * 1000;
  if (!(exp > now + 60_000)) return { hub: true, expired: true, email };
  return { hub: true, id: email, email, uid: j.user.id, access: j.access_token, exp, admin: false };
}

const HUB_ADMIN = 'historyGlobeHubAdmin';
function readHub(cfg) {
  const k = cfg && hubKey(cfg.url);
  let raw = null;
  try { raw = k && localStorage.getItem(k); } catch (e) { /* 저장소 없음 */ }
  const h = parseHub(raw);
  if (h && !h.expired) {
    try {
      const a = JSON.parse(localStorage.getItem(HUB_ADMIN) || 'null');
      if (a && a.uid === h.uid) h.admin = !!a.admin;
    } catch (e) { /* 기억 없음 */ }
  }
  return h;
}
/** 틈틈의 세계 로그인 상태(만료 포함, 네트워크 없이). 계정 화면 안내용 */
export async function hubStatus() {
  const cfg = await loadConfig();
  return enabled(cfg) ? readHub(cfg) : null;
}

function readSession() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
}
function writeSession(s) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch (e) { /* 저장소가 없으면 이번 화면에서만 */ }
  listeners.forEach((f) => { try { f(s); } catch (e) { /* 다른 화면 오류는 무시 */ } });
}
const listeners = new Set();
/** 로그인 상태가 바뀌면 부른다 */
export function onAccountChange(f) { listeners.add(f); return () => listeners.delete(f); }

function fromAuth(j, id) {
  if (!j || !j.access_token || !j.user) return null;
  return {
    id: id || (j.user.user_metadata && j.user.user_metadata.username) || '',
    uid: j.user.id,
    access: j.access_token,
    refresh: j.refresh_token,
    exp: Date.now() + (Number(j.expires_in) || 3600) * 1000,
    admin: false,
  };
}

/** Supabase가 돌려준 오류 → 아이가 봐도 되는 말 */
export function errorText(j, status) {
  const code = (j && (j.error_code || j.code || j.error)) || '';
  const msg = (j && (j.msg || j.message || j.error_description)) || '';
  if (code === 'user_already_exists' || /already registered/i.test(msg)) return '이미 있는 아이디예요. 다른 아이디를 써 주세요.';
  if (code === 'invalid_credentials' || /invalid login/i.test(msg)) return '아이디(이메일)나 비밀번호가 맞지 않아요.';
  if (code === 'weak_password' || /password/i.test(msg) && /least|short|weak/i.test(msg)) return '비밀번호를 더 길게 만들어 주세요(6자 넘게).';
  if (code === 'email_address_invalid') return '계정 설정의 아이디용 주소(idDomain)를 Supabase가 받지 않아요. supabase/README.md를 봐 주세요.';
  if (code === 'email_not_confirmed') return 'Supabase에서 이메일 확인을 꺼야 해요. supabase/README.md를 봐 주세요.';
  if (code === 'signup_disabled') return '지금은 새 아이디를 만들 수 없어요.';
  if (status === 429) return '잠깐 뒤에 다시 해 주세요.';
  return msg ? `잘 안 됐어요: ${msg}` : '잘 안 됐어요. 인터넷 연결을 확인해 주세요.';
}

async function authPost(cfg, path, body, token) {
  const headers = { apikey: cfg.key, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${cfg.url}/auth/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  } catch (e) {
    return { ok: false, status: 0, json: null };
  }
  let json = null;
  try { json = await res.json(); } catch (e) { /* 본문 없음 */ }
  return { ok: res.ok, status: res.status, json };
}

/** 관리자인지 묻기(admins 표에서 내 줄을 읽을 수 있으면 관리자) */
async function askAdmin(cfg, s) {
  try {
    const r = await fetch(`${cfg.url}/rest/v1/admins?select=user_id&user_id=eq.${encodeURIComponent(s.uid)}`, {
      headers: { apikey: cfg.key, Authorization: `Bearer ${s.access}` },
    });
    if (!r.ok) return false;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) {
    return false;
  }
}

/** 새 아이디 만들기 → { ok, error } */
export async function signUp(id, password) {
  const cfg = await loadConfig();
  if (!enabled(cfg)) return { ok: false, error: '계정 기능이 아직 연결되지 않았어요.' };
  if (!cfg.idDomain) return { ok: false, error: '계정 설정에 아이디용 주소(idDomain)가 없어요. supabase/README.md를 봐 주세요.' };
  const email = idToEmail(id, cfg.idDomain);
  if (!email) return { ok: false, error: '아이디는 영어 소문자·숫자·밑줄(_)로 3~20자예요.' };
  if (String(password || '').length < 6) return { ok: false, error: '비밀번호는 6자 넘게 만들어 주세요.' };
  const r = await authPost(cfg, 'signup', { email, password, data: { username: id.trim().toLowerCase() } });
  if (!r.ok) return { ok: false, error: errorText(r.json, r.status) };
  const s = fromAuth(r.json, id.trim().toLowerCase());
  if (!s) return { ok: false, error: 'Supabase에서 이메일 확인을 꺼야 바로 쓸 수 있어요. supabase/README.md를 봐 주세요.' };
  s.admin = await askAdmin(cfg, s);
  writeSession(s);
  return { ok: true, session: s };
}

/** 로그인 → { ok, error } */
export async function signIn(id, password) {
  const cfg = await loadConfig();
  if (!enabled(cfg)) return { ok: false, error: '계정 기능이 아직 연결되지 않았어요.' };
  const email = loginEmail(id, cfg.idDomain);
  if (!email) return { ok: false, error: cfg.idDomain ? '아이디는 영어 소문자·숫자·밑줄(_)로 3~20자예요.' : '가족 계정 이메일을 적어 주세요.' };
  const r = await authPost(cfg, 'token?grant_type=password', { email, password });
  if (!r.ok) return { ok: false, error: errorText(r.json, r.status) };
  const s = fromAuth(r.json, id.trim().toLowerCase());
  if (!s) return { ok: false, error: errorText(r.json, r.status) };
  s.admin = await askAdmin(cfg, s);
  writeSession(s);
  return { ok: true, session: s };
}

/** 로그아웃(이 기기) */
export async function signOut() {
  const cfg = await loadConfig();
  const s = readSession();
  writeSession(null);
  if (s && enabled(cfg)) await authPost(cfg, 'logout', {}, s.access);
}

/**
 * 지금 로그인(만료됐으면 새로 받는다). 없으면 null.
 * @param o { recheckAdmin } true면 관리자 여부를 다시 묻는다(관리자 화면을 열 때)
 */
export async function currentSession(o = {}) {
  const cfg = await loadConfig();
  if (!enabled(cfg)) return null;
  const h = readHub(cfg);
  if (h && !h.expired) {
    let known = false;
    try { known = (JSON.parse(localStorage.getItem(HUB_ADMIN) || 'null') || {}).uid === h.uid; } catch (e) { /* 없음 */ }
    if (!known || o.recheckAdmin) {
      const admin = await askAdmin(cfg, h);
      const changed = admin !== h.admin;
      h.admin = admin;
      try { localStorage.setItem(HUB_ADMIN, JSON.stringify({ uid: h.uid, admin })); } catch (e) { /* 이번 화면에서만 */ }
      if (changed) listeners.forEach((f) => { try { f(h); } catch (e) { /* 다른 화면 오류는 무시 */ } });
    }
    return h;
  }
  let s = readSession();
  if (!s || !s.refresh) return null;
  if (Date.now() > s.exp - 60_000) {
    const r = await authPost(cfg, 'token?grant_type=refresh_token', { refresh_token: s.refresh });
    if (!r.ok) {
      if (r.status >= 400 && r.status < 500) writeSession(null); // 로그인이 풀림
      return null;
    }
    const n = fromAuth(r.json, s.id);
    if (!n) return null;
    n.admin = await askAdmin(cfg, n);
    s = n;
    writeSession(s);
  } else if (o.recheckAdmin) {
    const admin = await askAdmin(cfg, s);
    if (admin !== s.admin) { s = { ...s, admin }; writeSession(s); }
  }
  return s;
}

/** 저장된 로그인(네트워크 없이, 화면 첫 그리기용). 틈틈의 세계 로그인이 살아 있으면 그것 */
export function cachedSession() {
  const h = readHub(cfgNow);
  return h && !h.expired ? h : readSession();
}
