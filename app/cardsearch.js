// 카드 모아보기의 찾기(2026-12-09 사용자 요청). 지구본 찾기와 같은 낱말 맞추기(match.js)와 같은 창 모양(.search-*)을 쓴다.
// 찾는 것: 보이는 카드 이름. 나라 카드는 지구본 찾기 목록(data/search.json)의 다른 이름·영어 이름도 함께(같은 QID).
// 한글 입력(IME): 'input'·'compositionend'에서 찾기만 하고 조합 중에는 입력칸 값을 건드리지 않는다. 글은 textContent로만.

import { versioned, PATHS } from './config.js';
import { buildIndex, searchIndex } from './match.js';

const LIMIT = 12;
const TYPE_KO = { event: '사건', person: '인물', nation: '나라', place: '장소', relic: '유물' };
const TAG_CLS = { event: 'event', place: 'event', nation: '', person: 'person' };

/** 카드 → 찾기 항목. altByQid: QID → [다른 이름(한국어), 영어 이름] */
export function cardEntries(cards, altByQid = new Map()) {
  const out = [];
  for (const c of cards) {
    if (!c || typeof c.name_ko !== 'string' || !c.name_ko) continue;
    const names = [{ text: c.name_ko, lang: 'ko' }];
    if (c.type === 'nation' && Array.isArray(c.qids)) {
      for (const q of c.qids) for (const n of altByQid.get(q) || []) if (n.text !== c.name_ko) names.push(n);
    }
    out.push({ id: c.id, ko: c.name_ko, type: c.type, when: (c.when && c.when.text) || '', names, size: c.type === 'nation' ? 1 : 0 });
  }
  return out;
}

/** search.json의 나라 목록 → QID별 다른 이름 */
export function altNames(raw) {
  const m = new Map();
  if (!raw || !Array.isArray(raw.polities)) return m;
  for (const p of raw.polities) {
    if (!p || typeof p.qid !== 'string') continue;
    const list = m.get(p.qid) || [];
    const add = (text, lang) => { if (typeof text === 'string' && text && !list.some((x) => x.text === text)) list.push({ text, lang }); };
    add(p.ko, 'ko');
    for (const a of Array.isArray(p.alt) ? p.alt : [p.alt]) add(a, 'ko');
    add(p.en, 'en');
    m.set(p.qid, list);
  }
  return m;
}

/**
 * @param els { button, backdrop, input, list, msg, close }
 * @param opts { cards: () => 보이는 카드 목록, onPick: (id) => void }
 */
export function createCardSearch(els, opts) {
  const { button, backdrop, input, list, msg, close } = els;
  let index = null;
  let alts = null; // search.json을 읽으면 나라 다른 이름을 더해 색인을 다시 만든다
  let results = [];
  let isOpen = false;

  function ensureIndex() {
    if (!index) index = buildIndex(cardEntries(opts.cards(), alts || undefined));
    return index;
  }
  function loadAlts() {
    if (alts) return;
    alts = new Map();
    fetch(versioned(`${PATHS.real.data}search.json`))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((j) => { alts = altNames(j); index = null; if (isOpen) render(); });
  }
  function setMsg(text) { msg.textContent = text; msg.hidden = !text; }

  function render() {
    const q = input.value;
    list.textContent = '';
    results = [];
    if (!q.trim()) { setMsg('카드 이름을 써 보세요. 예: 세종대왕, 고구려, 첨성대'); return; }
    results = searchIndex(ensureIndex(), q, LIMIT);
    if (!results.length) { setMsg('찾는 카드가 없어요'); return; }
    setMsg('');
    results.forEach((r, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'result';
      const name = document.createElement('span');
      name.className = 'result-name';
      name.textContent = r.ko;
      const tag = document.createElement('span');
      tag.className = `result-tag ${TAG_CLS[r.type] || ''}`;
      tag.textContent = TYPE_KO[r.type] || '';
      const era = document.createElement('span');
      era.className = 'result-era';
      era.textContent = r.when;
      b.append(name, tag, era);
      b.addEventListener('click', () => pick(i));
      li.appendChild(b);
      list.appendChild(li);
    });
  }
  function pick(i) {
    const r = results[i];
    if (!r) return;
    setOpen(false);
    opts.onPick(r.id);
  }
  function fit() {
    const vv = window.visualViewport;
    backdrop.style.setProperty('--vv-top', `${vv ? Math.max(0, vv.offsetTop) : 0}px`);
    backdrop.style.setProperty('--vv-h', `${vv ? vv.height : window.innerHeight}px`);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => { if (isOpen) fit(); });
    window.visualViewport.addEventListener('scroll', () => { if (isOpen) fit(); });
  }
  function setOpen(on) {
    if (on === isOpen) return;
    isOpen = on;
    backdrop.hidden = !on;
    button.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) {
      input.value = '';
      fit();
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      render();
      loadAlts();
    } else {
      input.blur();
      window.scrollTo(0, 0);
    }
  }
  button.addEventListener('click', () => setOpen(!isOpen));
  close.addEventListener('click', () => setOpen(false));
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) setOpen(false); });
  input.addEventListener('input', render);
  input.addEventListener('compositionend', render);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return; }
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (results.length) pick(0); }
  });
  return { get isOpen() { return isOpen; }, close: () => setOpen(false) };
}
