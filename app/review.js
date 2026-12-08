// 부모 검토 화면 (review.html). 글은 모두 textContent로만 넣는다(innerHTML 쓰지 않음).
//
// - content/descriptions.json, content/events.json, content/landmarks.json을 읽어 카드로 보여 준다. eras.json은 보기만.
//   랜드마크는 글 칸 이름이 달라서(name·line·note) KINDS 표로 나눠 다룬다.
// - data/search.json으로 나라가 지도에 칠해진 기간과 '앱에서 보기' 자리를 찾는다.
// - '확인'(reviewed:true) / '다시 보기'(reviewed:false) / '글 고치기'(이름·기간·아이용 글).
// - tools/review_server.py로 열었으면(GET /api/ping) '저장'이 파일에 바로 쓴다.
//   그 밖(GitHub Pages 등)은 보기 전용: 바뀐 파일을 내려받아 보낸다.

import { formatYear, formatRange } from './years.js';
import { allowedLink, safeLink, normalizeSources } from './panel.js';

const FILES = ['descriptions', 'events', 'landmarks'];
/** 종류마다: 파일, 키 칸, 이름 칸, 아이 글 칸, '글 고치기'에서 고칠 칸 [칸, 이름표, 여러 줄?] */
const KINDS = {
  desc: { file: 'descriptions', idKey: 'qid', prefix: 'd', tag: '나라', nameKey: 'name_ko', textKey: 'kid_text',
    fields: [['name_ko', '이름 (name_ko)'], ['period', '기간 (period)'], ['kid_text', '아이가 듣는 글 (kid_text)', true]] },
  event: { file: 'events', idKey: 'id', prefix: 'e', tag: '사건', nameKey: 'name_ko', textKey: 'kid_text',
    fields: [['name_ko', '이름 (name_ko)'], ['kid_text', '아이가 듣는 글 (kid_text)', true]] },
  landmark: { file: 'landmarks', idKey: 'id', prefix: 'l', tag: '랜드마크', nameKey: 'name', textKey: 'line',
    fields: [['name', '이름 (name)'], ['note', '짧은 한 줄 (note)'], ['line', '아이가 듣는 글 (line)', true]] },
};
const KIND_OF_FILE = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v.file, k]));
/** 랜드마크: 지은 것은 yearText, 자연은 fact를 고친다 */
function editFields(it) {
  const f = KINDS[it.kind].fields.slice();
  if (it.kind === 'landmark') f.splice(1, 0, it.obj.kind === 'nature' ? ['fact', '사실 한 줄 (fact)'] : ['yearText', '언제 (yearText)']);
  return f;
}
const QID_RE = /^Q\d+$/;
const KIND_LABEL = { official: '공식', paper: '논문', encyclopedia: '사전', view: '다른 관점' };

const $ = (id) => document.getElementById(id);

const S = {
  server: false,
  files: {
    // name → { list, base(파일 sha256), snap: Map(key → 처음 JSON) }
  },
  items: [], // { kind:'desc'|'event', key, obj }
  spans: new Map(), // qid → search.json 나라 줄
  filter: { status: 'todo', kind: 'all', q: '' },
  edits: new Map(), // key → { values: { 칸: 글 }, error }
  saving: false, // 저장 중(버튼을 막는다)
  failed: new Set(), // 저장이 실패한 파일 이름: 서버 모드에서도 내려받기 버튼을 보인다
  conflict: false, // 409(다른 곳에서 파일이 바뀜): '다시 맞추기'를 보인다
};

// ---------- 작은 도구 ----------
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
}

function setMsg(text, kind = 'info') {
  const m = $('msg');
  m.textContent = text || '';
  m.dataset.kind = kind;
  m.hidden = !text;
}

async function sha256Hex(text) {
  try {
    if (!globalThis.crypto || !crypto.subtle) return null;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return null;
  }
}

/** 늘 새로 읽는다(검토 중 고친 내용이 캐시에 가리지 않게) */
async function fetchText(url) {
  const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

async function fetchJSONSoft(url) {
  try { return JSON.parse(await fetchText(url)); } catch (e) { return null; }
}

function keyOf(kind, obj) {
  return `${KINDS[kind].prefix}:${obj[KINDS[kind].idKey]}`;
}

function fileOf(kind) {
  return KINDS[kind].file;
}

function isDirty(it) {
  const f = S.files[fileOf(it.kind)];
  return f.snap.get(it.key) !== JSON.stringify(it.obj);
}

/** 고치는 칸이 열려 있고, 아직 '고친 글 넣기'를 안 누른 글이 있는가 */
function editPending(key, ed) {
  const it = S.items.find((x) => x.key === key);
  if (!it || !ed) return false;
  return editFields(it).some(([k]) => ed.values[k] !== str(it.obj[k]));
}

function pendingEdits() {
  let n = 0;
  for (const [key, ed] of S.edits) if (editPending(key, ed)) n++;
  return n;
}

function fileDirty(name) {
  const kind = KIND_OF_FILE[name];
  return !!S.files[name] && S.items.some((it) => it.kind === kind && isDirty(it));
}

function str(v) {
  return typeof v === 'string' ? v : '';
}

// ---------- 불러오기 ----------
async function ping() {
  try {
    const res = await fetch(`api/ping?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const j = await res.json();
    return !!(j && j.ok === true && j.app === 'history-globe-review');
  } catch (e) {
    return false;
  }
}

/** 랜드마크 파일은 없어도 화면이 열리게(빈 목록, 저장 안 함) */
async function loadFileSoft(name) {
  try { return await loadFile(name); } catch (e) { return null; }
}

async function loadFile(name) {
  const text = await fetchText(`content/${name}.json`);
  const list = JSON.parse(text);
  if (!Array.isArray(list)) throw new Error(`${name}.json이 목록이 아니에요`);
  return { list, base: await sha256Hex(text), snap: new Map() };
}

function rebuildItems() {
  S.items = [];
  const seen = new Set();
  for (const [kind, K] of Object.entries(KINDS)) {
    const f = S.files[K.file];
    if (!f) continue;
    f.snap = new Map();
    for (const obj of f.list) {
      if (!obj || typeof obj !== 'object') continue;
      if (kind === 'desc' && !(typeof obj.qid === 'string' && QID_RE.test(obj.qid))) continue;
      if (kind !== 'desc' && !(typeof obj.id === 'string' && obj.id)) continue;
      const key = keyOf(kind, obj);
      if (seen.has(key)) continue; // 같은 키가 두 번이면 첫 것만 (저장할 때 서버가 막는다)
      seen.add(key);
      f.snap.set(key, JSON.stringify(obj));
      S.items.push({ kind, key, obj });
    }
  }
}

async function load() {
  const [server, desc, events, landmarks, eras, search] = await Promise.all([
    ping(),
    loadFile('descriptions'),
    loadFile('events'),
    loadFileSoft('landmarks'),
    fetchJSONSoft('content/eras.json'),
    fetchJSONSoft('data/search.json'),
  ]);
  S.server = server;
  S.files.descriptions = desc;
  S.files.events = events;
  S.files.landmarks = landmarks;
  if (search && Array.isArray(search.polities)) {
    for (const p of search.polities) if (p && typeof p.qid === 'string') S.spans.set(p.qid, p);
  }
  rebuildItems();
  renderEras(Array.isArray(eras) ? eras : []);
}

// ---------- 그리기 ----------
function matches(it) {
  const f = S.filter;
  const o = it.obj;
  if (f.kind !== 'all' && f.kind !== it.kind) return false;
  if (f.status === 'todo' && o.reviewed === true) return false;
  if (f.status === 'done' && o.reviewed !== true) return false;
  if (f.status === 'dirty' && !isDirty(it)) return false;
  const q = f.q.trim().toLowerCase();
  if (!q) return true;
  const hay = [o.name_ko, o.kid_text, o.period, o.qid, o.id, o.review_note, o.influence_note, o.name, o.line, o.note, o.place, o.check]
    .filter((v) => typeof v === 'string').join(' ').toLowerCase();
  return hay.includes(q);
}

function renderList() {
  const list = $('list');
  list.textContent = '';
  const shown = S.items.filter(matches);
  $('shown').textContent = `${shown.length}개 보임`;
  if (!shown.length) {
    list.appendChild(el('p', 'rv-empty', '조건에 맞는 항목이 없어요.'));
  }
  for (const it of shown) list.appendChild(renderCard(it));
  renderStatus();
}

function replaceCard(it) {
  const old = document.querySelector(`[data-key="${CSS.escape(it.key)}"]`);
  if (old) old.replaceWith(renderCard(it));
  renderStatus();
}

function renderStatus() {
  const total = S.items.length;
  const done = S.items.filter((it) => it.obj.reviewed === true).length;
  $('counts').textContent = `검토 전 ${total - done} · 검토 완료 ${done}`;
  const dirtyN = S.items.filter(isDirty).length;
  const pend = pendingEdits();
  const dirty = $('dirty');
  dirty.hidden = dirtyN === 0 && pend === 0;
  const parts = [];
  if (dirtyN) parts.push(`바뀐 항목 ${dirtyN}개 · 아직 저장 안 됨`);
  if (pend) parts.push(`고치는 중 ${pend}개`);
  dirty.textContent = parts.join(' · ');
  const save = $('saveBtn');
  save.hidden = !S.server;
  save.disabled = S.saving || dirtyN === 0;
  save.textContent = S.saving ? '저장하는 중…' : '저장';
  // 보기 전용이면 늘, 서버 모드에서도 저장이 실패한 파일은 내려받아 살릴 수 있게
  const dl = (name) => !fileDirty(name) || (S.server && !S.failed.has(name));
  $('dlDesc').hidden = dl('descriptions');
  $('dlEvents').hidden = dl('events');
  $('dlLandmarks').hidden = dl('landmarks');
  const rb = $('rebaseBtn');
  if (rb) {
    rb.hidden = !(S.server && S.conflict);
    rb.disabled = S.saving;
  }
}

/** 링크 하나: 허용된 주소면 새 창 링크, 아니면 글자로만 + 안내 */
function linkOrText(cls, title, url, check = allowedLink) {
  const wrap = el('span', cls);
  const href = check(url);
  if (href) {
    const a = el('a', null, title || href);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    wrap.appendChild(a);
  } else {
    wrap.appendChild(el('span', null, title || str(url)));
    if (url) wrap.appendChild(el('span', 'rv-warn-inline', ' (허용 목록 밖 주소라 앱에서는 링크 없이 보여요)'));
  }
  return wrap;
}

function section(label) {
  const s = el('div', 'rv-sec');
  s.appendChild(el('div', 'rv-label', label));
  return s;
}

function appUrl(it) {
  const p = new URLSearchParams();
  p.set('dev', '1');
  const o = it.obj;
  if (it.kind === 'landmark') { p.set('card', `l-${o.id}`); return `index.html?${p}`; }
  if (it.kind === 'event') {
    p.set('event', o.id);
  } else {
    const sp = S.spans.get(o.qid);
    if (sp && Number.isInteger(sp.best)) p.set('year', String(sp.best));
    if (sp && Number.isFinite(sp.lat) && Number.isFinite(sp.lng)) { p.set('lat', String(sp.lat)); p.set('lng', String(sp.lng)); }
    p.set('qid', o.qid);
  }
  return `index.html?${p.toString()}`;
}

function renderCard(it) {
  const o = it.obj;
  const card = el('article', 'rv-card');
  card.dataset.key = it.key;
  if (o.reviewed === true) card.classList.add('done');
  const dirty = isDirty(it);
  if (dirty) card.classList.add('dirty');

  // 머리: 종류 · 상태 · 바뀜 · 키
  const head = el('div', 'rv-head');
  head.appendChild(el('span', `rv-tag ${it.kind}`, KINDS[it.kind].tag));
  head.appendChild(el('span', `rv-state ${o.reviewed === true ? 'ok' : 'todo'}`, o.reviewed === true ? '검토 완료' : '검토 전'));
  if (dirty) head.appendChild(el('span', 'rv-state changed', '바뀜'));
  head.appendChild(el('span', 'rv-key', o[KINDS[it.kind].idKey]));
  card.appendChild(head);

  card.appendChild(el('h2', 'rv-name', str(o[KINDS[it.kind].nameKey]) || '(이름 없음)'));

  // 기간·연도
  const when = el('div', 'rv-when');
  if (it.kind === 'desc') {
    when.appendChild(el('span', null, str(o.period) || '(기간 없음)'));
    const sp = S.spans.get(o.qid);
    if (sp && Number.isInteger(sp.from) && Number.isInteger(sp.to)) {
      when.appendChild(el('span', 'rv-sub', `지도에 칠해진 해: ${formatRange(sp.from, sp.to)}`));
    } else {
      when.appendChild(el('span', 'rv-sub warn', '지도 데이터에서 이 QID를 찾지 못했어요(눌러도 설명이 안 뜰 수 있어요)'));
    }
  } else if (it.kind === 'landmark') {
    if (o.kind === 'nature') when.appendChild(el('span', null, `자연 · ${str(o.fact) || '(fact 없음)'}`));
    else {
      when.appendChild(el('span', null, `${str(o.yearText) || '(yearText 없음)'} · ${str(o.era) || '(era 없음)'}`));
      if (Number.isInteger(o.year)) when.appendChild(el('span', 'rv-sub', `정렬용 year ${formatYear(o.year)}${str(o.yearBasis) ? ` (${o.yearBasis})` : ''}`));
    }
    when.appendChild(el('span', 'rv-sub', `${str(o.place) || str(o.country)} · ${str(o.region)} · ${o.lat}, ${o.lon}`));
  } else {
    when.appendChild(el('span', null, Number.isInteger(o.year) ? formatYear(o.year) : '(연도 없음)'));
    if (Number.isFinite(o.lat) && Number.isFinite(o.lng)) when.appendChild(el('span', 'rv-sub', `핀 자리 ${o.lat}, ${o.lng}`));
  }
  card.appendChild(when);

  // ⚠️ 검토 메모
  if (typeof o.review_note === 'string' && o.review_note.trim()) {
    card.appendChild(el('p', 'rv-note', `⚠️ ${o.review_note.trim()}`));
  }
  if (typeof o.check === 'string' && o.check.trim()) {
    card.appendChild(el('p', 'rv-note', `⚠️ ${o.check.trim()}`));
  }

  const ed = S.edits.get(it.key);
  if (ed) card.appendChild(renderEditor(it, ed));
  else {
    // 아이가 듣는 글
    if (it.kind === 'landmark') {
      const nt = section('짧은 한 줄 (note)');
      nt.appendChild(el('p', 'rv-influence', str(o.note) || '(없음)'));
      card.appendChild(nt);
    }
    const kid = section('아이가 듣는 글');
    kid.appendChild(el('p', 'rv-kid', str(o[KINDS[it.kind].textKey]) || '(글 없음)'));
    card.appendChild(kid);
  }

  if (typeof o.influence_note === 'string' && o.influence_note.trim()) {
    const inf = section('영향 한 줄');
    inf.appendChild(el('p', 'rv-influence', o.influence_note.trim()));
    card.appendChild(inf);
  }

  // 근거: 사건은 sources, 나라는 evidence. 글자 하나 또는 { title, url, publisher } 모두 받는다
  appendSources(card, '근거 (sources)', o.sources);
  appendSources(card, '근거 자료 (evidence)', o.evidence);

  // 더 볼거리
  if (Array.isArray(o.more) && o.more.length) {
    const sec = section('더 볼거리');
    const ul = el('ul', 'rv-more');
    for (const m of o.more) {
      const li = el('li');
      if (!m || typeof m !== 'object' || !str(m.title).trim()) {
        li.appendChild(el('span', 'rv-warn-inline', '제목이 없는 항목이라 앱에는 안 보여요'));
        ul.appendChild(li);
        continue;
      }
      const top = el('div', 'rv-more-top');
      if (Object.prototype.hasOwnProperty.call(KIND_LABEL, m.kind)) top.appendChild(el('span', `rv-kind k-${m.kind}`, KIND_LABEL[m.kind]));
      top.appendChild(linkOrText('rv-more-title', m.title.trim(), str(m.url)));
      li.appendChild(top);
      if (str(m.note).trim()) li.appendChild(el('p', 'rv-more-note', m.note.trim()));
      ul.appendChild(li);
    }
    sec.appendChild(ul);
    card.appendChild(sec);
  }

  // 위키백과
  if (str(o.wiki_ko)) {
    const w = el('div', 'rv-wiki');
    w.appendChild(el('span', 'rv-label-inline', '위키백과 '));
    w.appendChild(linkOrText('rv-wiki-link', decodeSafe(o.wiki_ko), o.wiki_ko, safeLink));
    card.appendChild(w);
  }

  // 버튼
  const act = el('div', 'rv-card-actions');
  if (!ed) {
    const ok = el('button', 'rv-btn primary', '확인');
    ok.type = 'button';
    ok.disabled = o.reviewed === true;
    ok.addEventListener('click', () => { o.reviewed = true; replaceCard(it); });
    const again = el('button', 'rv-btn', '다시 보기');
    again.type = 'button';
    again.disabled = o.reviewed !== true;
    again.addEventListener('click', () => { o.reviewed = false; replaceCard(it); });
    const edit = el('button', 'rv-btn', '글 고치기');
    edit.type = 'button';
    edit.addEventListener('click', () => {
      S.edits.set(it.key, { values: Object.fromEntries(editFields(it).map(([k]) => [k, str(o[k])])), error: '' });
      replaceCard(it);
      const ta = document.querySelector(`[data-key="${CSS.escape(it.key)}"] textarea`);
      if (ta) ta.focus();
    });
    act.append(ok, again, edit);
    if (dirty) {
      const undo = el('button', 'rv-btn ghost', '되돌리기');
      undo.type = 'button';
      undo.addEventListener('click', () => revert(it));
      act.appendChild(undo);
    }
  }
  const view = el('a', 'rv-btn ghost', '앱에서 보기');
  view.href = appUrl(it);
  view.target = '_blank';
  view.rel = 'noopener';
  act.appendChild(view);
  card.appendChild(act);
  return card;
}

/**
 * 근거 목록 한 칸: 제목, 펴낸 곳(작게), 주소. 글자 근거는 그 안의 주소를 글에서 빼고 따로 링크로 보인다.
 * 허용 목록 밖 주소는 링크 없이 글자로 + 안내(앱에서는 링크 없이 보인다).
 */
function appendSources(card, label, list) {
  if (!Array.isArray(list) || !list.length) return;
  const items = normalizeSources(list, 50);
  const sec = section(label);
  const ul = el('ul', 'rv-sources');
  for (const s of items) {
    const li = el('li');
    const check = (u) => allowedLink(u) || safeLink(u);
    li.appendChild(linkOrText('rv-src', s.title, s.url, check));
    if (s.publisher) li.appendChild(el('span', 'rv-sub', ` · ${s.publisher}`));
    ul.appendChild(li);
  }
  if (items.length < list.length) ul.appendChild(el('li', 'rv-warn-inline', `앱에 안 보이는 항목 ${list.length - items.length}개(글 없이 허용 목록 밖 주소만 있거나 모양이 틀림)`));
  sec.appendChild(ul);
  card.appendChild(sec);
}

function decodeSafe(url) {
  try { return decodeURI(url); } catch (e) { return url; }
}

/** 처음 읽은 내용으로 되돌린다(같은 객체를 그대로 고쳐서 파일 안 순서를 지킨다) */
function revert(it) {
  const snap = S.files[fileOf(it.kind)].snap.get(it.key);
  if (!snap) return;
  const orig = JSON.parse(snap);
  for (const k of Object.keys(it.obj)) delete it.obj[k];
  Object.assign(it.obj, orig);
  S.edits.delete(it.key);
  replaceCard(it);
}

function field(label, value, multiline, onInput) {
  const wrap = el('label', 'rv-field');
  wrap.appendChild(el('span', 'rv-label', label));
  const input = multiline ? el('textarea', 'rv-input') : el('input', 'rv-input');
  if (!multiline) input.type = 'text';
  else input.rows = 5;
  input.value = value;
  input.addEventListener('input', () => onInput(input.value));
  wrap.appendChild(input);
  return wrap;
}

function renderEditor(it, ed) {
  const box = el('div', 'rv-editor');
  const fields = editFields(it);
  for (const [k, label, multi] of fields) {
    box.appendChild(field(label, ed.values[k], !!multi, (v) => { ed.values[k] = v; renderStatus(); }));
  }
  const err = el('p', 'rv-error', ed.error || '');
  err.hidden = !ed.error;
  box.appendChild(err);
  const row = el('div', 'rv-card-actions');
  const apply = el('button', 'rv-btn primary', '고친 글 넣기');
  apply.type = 'button';
  apply.addEventListener('click', () => {
    const vals = {};
    const missing = [];
    for (const [k, label] of fields) {
      vals[k] = ed.values[k].trim();
      if (!vals[k]) missing.push(label.replace(/ \(.*\)$/, ''));
    }
    if (missing.length) {
      ed.error = `${missing.join(', ')}이(가) 비어 있어요.`;
      err.textContent = ed.error;
      err.hidden = false;
      return;
    }
    const o = it.obj;
    for (const [k] of fields) if (o[k] !== vals[k]) o[k] = vals[k];
    S.edits.delete(it.key);
    replaceCard(it);
  });
  const cancel = el('button', 'rv-btn', '그만두기');
  cancel.type = 'button';
  cancel.addEventListener('click', () => { S.edits.delete(it.key); replaceCard(it); });
  row.append(apply, cancel);
  box.appendChild(row);
  return box;
}

function renderEras(eras) {
  const box = $('eras');
  const ul = $('eraList');
  ul.textContent = '';
  for (const e of eras) {
    if (!e || typeof e.name !== 'string') continue;
    const li = el('li', 'rv-era');
    const sw = el('span', 'rv-swatch');
    if (typeof e.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(e.color)) sw.style.background = e.color;
    li.appendChild(sw);
    li.appendChild(el('span', 'rv-era-name', e.name));
    if (Number.isInteger(e.from) && Number.isInteger(e.to)) li.appendChild(el('span', 'rv-sub', formatRange(e.from, e.to)));
    ul.appendChild(li);
  }
  box.hidden = ul.children.length === 0;
}

// ---------- 저장 / 내려받기 ----------
/**
 * 저장: 보내기 직전에 항목마다 JSON을 찍어 두고(snapshot), 성공하면 '그 찍은 내용'을 새 기준으로 삼는다.
 * (저장하는 동안 또 고친 항목은 기준과 달라서 계속 '바뀜'으로 남는다.)
 */
async function save() {
  if (!S.server || S.saving) return;
  const pend = pendingEdits();
  if (pend) {
    setMsg(`고치는 중인 글이 ${pend}개 있어요. 그 카드에서 "고친 글 넣기"나 "그만두기"를 먼저 눌러 주세요.`, 'error');
    return;
  }
  S.saving = true;
  renderStatus();
  setMsg('저장하는 중…');
  let savedAny = false;
  try {
    for (const name of FILES) {
      if (!fileDirty(name)) continue;
      const f = S.files[name];
      const kind = KIND_OF_FILE[name];
      // 보내는 내용과 같은 순간의 항목별 JSON
      const snaps = new Map();
      for (const it of S.items) if (it.kind === kind) snaps.set(it.key, JSON.stringify(it.obj));
      const body = JSON.stringify(f.list);
      const q = new URLSearchParams({ file: name });
      if (f.base) q.set('base', f.base);
      const res = await fetch(`api/save?${q.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      let j = null;
      try { j = await res.json(); } catch (e) { /* 아래에서 안내 */ }
      if (!res.ok || !j || j.ok !== true) {
        const why = j && typeof j.error === 'string' ? j.error : `서버 응답 ${res.status}`;
        S.failed.add(name);
        if (res.status === 409) {
          S.conflict = true;
          setMsg(`${name}.json 저장 못 함: 그사이 다른 곳에서 파일이 바뀌었어요. "다시 맞추기"를 누르면 새 파일 위에 내가 바꾼 항목을 다시 얹어요. 아니면 내려받기로 지금 내용을 살려 두세요.`, 'error');
        } else {
          setMsg(`${name}.json 저장 못 함: ${why} · 내려받기로 지금 내용을 살려 둘 수 있어요.`, 'error');
        }
        return;
      }
      f.base = typeof j.hash === 'string' ? j.hash : null;
      for (const [key, snap] of snaps) f.snap.set(key, snap);
      S.failed.delete(name);
      savedAny = true;
    }
    S.conflict = false;
    setMsg(savedAny ? '저장했어요. 예전 파일은 content/.backup/에 남아 있어요.' : '저장할 것이 없어요.', 'ok');
  } catch (e) {
    for (const name of FILES) if (fileDirty(name)) S.failed.add(name);
    setMsg('저장 못 함: 검토 서버(tools/review_server.py)가 켜져 있는지 확인해 주세요. 내려받기로 지금 내용을 살려 둘 수 있어요.', 'error');
  } finally {
    S.saving = false;
    renderList();
  }
}

/** 항목 하나에서 처음 읽은 내용(orig)과 지금(cur) 사이에 바뀐 칸만 { 이름: 값 | undefined(지움) } */
function fieldChanges(orig, cur) {
  const out = {};
  for (const k of new Set([...Object.keys(orig), ...Object.keys(cur)])) {
    if (JSON.stringify(orig[k]) !== JSON.stringify(cur[k])) out[k] = cur[k];
  }
  return out;
}

/**
 * 다시 맞추기(저장 충돌 뒤): 두 파일을 서버에서 새로 읽고, 내가 바꾼 항목의 '바뀐 칸만' 키로 찾아 다시 얹는다.
 * 얹은 항목은 새 기준과 다르므로 다시 '바뀜'이 된다. 새 파일에 없는 키는 알려 준다.
 */
async function rebase() {
  if (!S.server || S.saving) return;
  S.saving = true;
  renderStatus();
  setMsg('서버 파일을 다시 읽는 중…');
  try {
    const local = new Map(); // key → 바뀐 칸
    for (const it of S.items) {
      if (!isDirty(it)) continue;
      const snap = S.files[fileOf(it.kind)].snap.get(it.key);
      local.set(it.key, fieldChanges(snap ? JSON.parse(snap) : {}, it.obj));
    }
    const [desc, events, landmarks] = await Promise.all([loadFile('descriptions'), loadFile('events'), loadFileSoft('landmarks')]);
    S.files.descriptions = desc;
    S.files.events = events;
    S.files.landmarks = landmarks;
    rebuildItems();
    const byKey = new Map(S.items.map((it) => [it.key, it]));
    const lost = [];
    let applied = 0;
    for (const [key, ch] of local) {
      const it = byKey.get(key);
      if (!it) { lost.push(key.slice(2)); continue; }
      for (const [k, v] of Object.entries(ch)) {
        if (v === undefined) delete it.obj[k];
        else it.obj[k] = JSON.parse(JSON.stringify(v));
      }
      applied++;
    }
    S.failed.clear();
    S.conflict = false;
    let msg = `서버 파일을 다시 읽고 내가 바꾼 항목 ${applied}개를 다시 얹었어요. 확인한 뒤 "저장"을 눌러 주세요.`;
    if (lost.length) msg += ` 새 파일에 없어서 못 얹은 항목: ${lost.join(', ')}`;
    setMsg(msg, lost.length ? 'error' : 'ok');
  } catch (e) {
    setMsg(`다시 읽지 못했어요: ${e && e.message ? e.message : e} · 내려받기로 지금 내용을 살려 두세요.`, 'error');
  } finally {
    S.saving = false;
    renderList();
  }
}

function download(name) {
  const f = S.files[name];
  const blob = new Blob([`${JSON.stringify(f.list, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  setMsg(`${name}.json을 내려받았어요. 이 파일을 보내 주면 반영할게요.`, 'ok');
}

// ---------- 거르기 ----------
function bindSeg(id, key) {
  const seg = $(id);
  const sync = () => {
    for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.v === S.filter[key] ? 'true' : 'false');
  };
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !seg.contains(b)) return;
    S.filter[key] = b.dataset.v;
    sync();
    renderList();
  });
  sync();
}

// ---------- 시작 ----------
async function boot() {
  if (document.readyState === 'loading') {
    await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
  }
  bindSeg('fStatus', 'status');
  bindSeg('fKind', 'kind');
  const text = $('fText');
  let t = 0;
  text.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { S.filter.q = text.value; renderList(); }, 150);
  });
  $('saveBtn').addEventListener('click', save);
  $('rebaseBtn').addEventListener('click', rebase);
  $('dlDesc').addEventListener('click', () => download('descriptions'));
  $('dlEvents').addEventListener('click', () => download('events'));
  $('dlLandmarks').addEventListener('click', () => download('landmarks'));
  window.addEventListener('beforeunload', (e) => {
    // 저장 안 한 항목, 또는 '고친 글 넣기'를 안 누른 고치는 칸이 있으면 묻는다
    if (S.items.some(isDirty) || pendingEdits() > 0) { e.preventDefault(); e.returnValue = ''; }
  });

  try {
    await load();
  } catch (e) {
    $('list').textContent = '';
    $('list').appendChild(el('p', 'rv-empty', `내용 파일을 읽지 못했어요. (${e && e.message ? e.message : e})`));
    return;
  }
  const banner = $('banner');
  banner.hidden = false;
  if (S.server) {
    banner.className = 'rv-banner ok';
    banner.textContent = '내 컴퓨터 검토 서버로 열었어요. "저장"을 누르면 content/ 파일에 바로 써요(예전 파일은 content/.backup/에 남아요).';
  } else {
    banner.className = 'rv-banner ro';
    banner.textContent = '이 화면은 보기 전용이에요. 확인·고치기를 한 뒤 "내려받기"로 바뀐 파일을 받아 보내 주세요.';
  }
  renderList();
}

boot();
