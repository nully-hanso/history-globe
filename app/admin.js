// 관리자 카드 확인 화면(admin.html).
// - 관리자로 로그인했을 때만 연다(Supabase admins 표. 막는 것은 Supabase가 하고, 이 화면은 안내만 한다).
// - data/cards.json의 모든 카드를 글 그대로 보여 주고, 카드마다 '확인했어요'를 누르면 Supabase에 저장한다.
// - '앱 화면에서 보기'는 카드 도감(cards.html?card=…)을 연다. 거기서도 관리자면 같은 단추가 있다.

import { versioned } from './config.js';
import { loadConfig, enabled, currentSession } from './account.js';
import { loadChecks, isChecked, onChecksChange, isLive } from './checks.js';
import { checkChip, checkButton } from './checkui.js';

const $ = (id) => document.getElementById(id);
const TYPE_KO = { person: '인물', event: '사건', nation: '나라', place: '장소', relic: '유물' };
const PAGE = 40;
const F = { status: 'todo', type: 'all', q: '' };
let cards = [];
let byId = new Map();
let shown = 0;
let list = [];

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
}

// 보여 줄 칸(이름표, 값 만들기). 여기 없는 글 칸도 아래 '그 밖'으로 다 보인다(새 칸이 생겨도 빠지지 않게).
const SKIP = new Set(['id', 'type', 'name_ko', 'images', 'back', 'now_in', 'reviewed', 'aliases', 'model', 'qids', 'lineage', 'members']);
function srcText(s) {
  if (typeof s === 'string') return s;
  if (!s || typeof s !== 'object') return '';
  return [s.title || s.name, s.url].filter(Boolean).join(' — ');
}
const FIELDS = [
  ['hanja', '한자', (c) => c.hanja],
  ['role', '역할', (c) => c.role],
  ['when', '때', (c) => c.when && c.when.text],
  ['period', '기간', (c) => c.period],
  ['where', '곳', (c) => c.where && c.where.text],
  ['place_text', '곳(장소)', (c) => c.place_text],
  ['capital_ko', '수도', (c) => c.capital_ko],
  ['kid_text', '카드 글', (c) => c.kid_text, true],
  ['story', '이어진 이야기', (c) => (Array.isArray(c.story) ? c.story.join('\n') : c.story), true],
  ['fact', '사실 한 줄', (c) => c.fact],
  ['note', '짧은 한 줄', (c) => c.note],
  ['influence_note', '영향', (c) => c.influence_note],
  ['hidden', '가린 말', (c) => (c.hidden || []).map((h) => h.text).join(', ')],
  ['links', '이어진 카드', (c) => (c.links || []).map((l) => `${(byId.get(l.to) || {}).name_ko || l.to}${l.note ? ` (${l.note})` : ''}`).join('\n')],
  ['tags', '꼬리표', (c) => (c.tags || []).join(', ')],
  ['sources', '근거', (c) => (c.sources || []).map(srcText).filter(Boolean).join('\n')],
  ['more', '더 볼거리', (c) => (c.more || []).map(srcText).filter(Boolean).join('\n')],
  ['review_note', '메모', (c) => c.review_note],
];
const KNOWN = new Set(FIELDS.map((f) => f[0]));

function valueText(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(valueText).filter(Boolean).join('\n');
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => { const t = valueText(x); return t ? `${k}: ${t}` : ''; }).filter(Boolean).join('\n');
  return '';
}

function cardEl(c) {
  const box = el('article', 'adcard');
  box.dataset.id = c.id;
  if (isChecked(c.id)) box.classList.add('is-ok');
  const head = el('div', 'adcard-head');
  head.append(el('span', 'adtype', TYPE_KO[c.type] || c.type), el('h3', null, c.name_ko), checkChip(c.id));
  if (c.reviewed !== true) head.append(el('span', 'adhid', '숨김(화면에 안 보임)'));
  head.append(el('span', 'adid', c.id));
  const fields = el('div', 'adfields');
  for (const [, label, get, main] of FIELDS) {
    const t = get(c);
    if (!t) continue;
    const row = el('div', main ? 'adfield main' : 'adfield');
    row.append(el('b', null, label), el('span', null, t));
    fields.append(row);
  }
  for (const [k, v] of Object.entries(c)) {
    if (KNOWN.has(k) || SKIP.has(k)) continue;
    const t = valueText(v);
    if (!t) continue;
    const row = el('div', 'adfield');
    row.append(el('b', null, k), el('span', null, t));
    fields.append(row);
  }
  const actions = el('div', 'adactions');
  const view = el('a', 'adbtn', '앱 화면에서 보기');
  view.href = `cards.html?card=${encodeURIComponent(c.id)}`;
  actions.append(checkButton(c.id, 'adbtn'), view);
  box.append(head, fields, actions);
  return box;
}

function match(c) {
  if (F.type !== 'all' && c.type !== F.type) return false;
  const ok = isChecked(c.id);
  if (F.status === 'todo' && ok) return false;
  if (F.status === 'done' && !ok) return false;
  if (F.q) {
    const q = F.q.toLowerCase();
    if (!(c.name_ko.toLowerCase().includes(q) || c.id.includes(q))) return false;
  }
  return true;
}

function renderCount() {
  const total = cards.length;
  const done = cards.filter((c) => isChecked(c.id)).length;
  $('count').textContent = `확인 ${done} / 전체 ${total}장 · 이 목록 ${list.length}장${isLive() ? '' : ' · 저장소 파일만 읽음(Supabase에 닿지 못함)'}`;
  $('bar').style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
}

function renderList() {
  list = cards.filter(match);
  shown = 0;
  $('list').replaceChildren();
  renderMore();
  renderCount();
}
function renderMore() {
  const part = list.slice(shown, shown + PAGE);
  shown += part.length;
  $('list').append(...part.map(cardEl));
  $('more').hidden = shown >= list.length;
  if (!list.length) $('list').append(el('p', 'adcount', '여기에 맞는 카드가 없어요.'));
}

function chips(rootId, items, key) {
  const root = $(rootId);
  root.replaceChildren();
  for (const [v, label] of items) {
    const b = el('button', 'adbtn', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(F[key] === v));
    b.addEventListener('click', () => { F[key] = v; chips(rootId, items, key); renderList(); });
    root.append(b);
  }
}

async function main() {
  const cfg = await loadConfig();
  if (!enabled(cfg)) { $('gateMsg').textContent = '계정 기능이 아직 연결되지 않았어요(supabase/README.md).'; return; }
  const s = await currentSession({ recheckAdmin: true });
  if (!s || !s.admin) {
    $('gateMsg').textContent = s ? '관리자 아이디로 로그인해야 열 수 있어요.' : '먼저 로그인해 주세요.';
    $('gateLink').hidden = false;
    return;
  }
  $('gate').hidden = true;
  $('main').hidden = false;
  const res = await fetch(versioned('data/cards.json'));
  const raw = await res.json();
  cards = (raw.cards || []).filter((c) => c && c.id && c.name_ko);
  byId = new Map(cards.map((c) => [c.id, c]));
  await loadChecks();
  chips('status', [['todo', '미확인'], ['done', '확인함'], ['all', '전체']], 'status');
  chips('types', [['all', '모든 종류'], ['person', '인물'], ['event', '사건'], ['nation', '나라'], ['place', '장소'], ['relic', '유물']], 'type');
  $('q').addEventListener('input', () => { F.q = $('q').value.trim(); renderList(); });
  $('more').addEventListener('click', renderMore);
  // 체크하면 목록에서 바로 빼지 않는다(방금 누른 카드가 사라지면 헷갈림). 테두리 색과 숫자만 바꾼다.
  onChecksChange(() => {
    document.querySelectorAll('.adcard').forEach((n) => n.classList.toggle('is-ok', isChecked(n.dataset.id)));
    renderCount();
  });
  renderList();
}
main();
