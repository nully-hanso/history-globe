// 찾기 창: 위쪽 🔍 찾기 → 패널 자리 위에 큰 입력칸 + 결과 목록(최대 12개).
// 색인은 data/search.json(tools/build_search.py)을 처음 열 때 한 번 읽는다.
// 한글 입력(IME): 'input'과 'compositionend'에서 찾기만 하고, 조합 중에는 입력칸 값을 절대 건드리지 않는다.
// 글은 모두 textContent로만 넣는다.

import { versioned, PATHS } from './config.js';
import { isValidYear, formatYear, formatRange } from './years.js';
import { buildIndex, searchIndex } from './match.js';

const LIMIT = 12;
const QID_RE = /^Q\d+$/;

function validPolity(p) {
  return p && (p.qid === null || (typeof p.qid === 'string' && QID_RE.test(p.qid))) && typeof p.ko === 'string' && p.ko &&
    isValidYear(p.from) && isValidYear(p.to) && p.from <= p.to && isValidYear(p.best) &&
    Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}

/**
 * @param els { button, backdrop, input, list, msg, close }
 * @param opts {
 *   ready: () => 데이터(설명·사건)를 다 읽었는가,
 *   polityName: (entry) => 화면 이름(검토된 설명 이름 → 색인 ko),
 *   eventFor: (id) => 보여도 되는 사건(reviewed 또는 ?dev=1) 또는 null,
 *   onPick: (result) => 고른 결과 { kind:'polity', ... } | { kind:'event', id, ... },
 *   onOpenChange: (open) => 열고 닫을 때 }
 */
export function createSearch(els, opts) {
  const { button, backdrop, input, list, msg, close } = els;
  let raw = null; // search.json
  let loading = null;
  let failed = false;
  let index = null;
  let indexWithEvents = false;
  let results = [];
  let isOpen = false;

  function load() {
    if (raw || loading) return loading || Promise.resolve(raw);
    failed = false;
    loading = fetch(versioned(`${PATHS.real.data}search.json`))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((j) => {
        loading = null;
        if (j && Array.isArray(j.polities)) raw = j;
        else failed = true;
        return raw;
      });
    return loading;
  }

  /** 색인 만들기. 사건은 데이터(events.json)와 맞춰 보이는 것만, 이름·연도·자리는 읽어 둔 사건 것을 쓴다 */
  function ensureIndex() {
    const withEvents = opts.ready();
    if (index && (indexWithEvents || !withEvents)) return index;
    const entries = [];
    if (raw) {
      for (const p of raw.polities) {
        if (!validPolity(p)) continue;
        const names = [{ text: p.ko, lang: 'ko' }];
        // alt: 다른 한국어 이름(문자열 하나 또는 여러 개)
        const alts = Array.isArray(p.alt) ? p.alt : [p.alt];
        for (const a of alts) if (typeof a === 'string' && a) names.push({ text: a, lang: 'ko' });
        if (typeof p.en === 'string' && p.en) names.push({ text: p.en, lang: 'en' });
        entries.push({
          kind: 'polity', qid: p.qid, ko: p.ko, en: typeof p.en === 'string' ? p.en : '',
          from: p.from, to: p.to, best: p.best, lat: p.lat, lng: p.lng, size: Number(p.area) || 0, names,
        });
      }
      if (withEvents && Array.isArray(raw.events)) {
        for (const e of raw.events) {
          const ev = e && typeof e.id === 'string' ? opts.eventFor(e.id) : null;
          if (!ev) continue;
          entries.push({ kind: 'event', place: ev.kind === 'place', id: ev.id, ko: ev.name_ko, year: ev.year, lat: ev.lat, lng: ev.lng, size: 0, names: [{ text: ev.name_ko, lang: 'ko' }] });
        }
      }
    }
    index = buildIndex(entries);
    indexWithEvents = withEvents;
    return index;
  }

  function setMsg(text) {
    msg.textContent = text;
    msg.hidden = !text;
  }

  function render() {
    const q = input.value;
    list.textContent = '';
    results = [];
    if (!raw) {
      setMsg(failed ? '찾기 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.' : '찾기 목록을 불러오는 중…');
      return;
    }
    if (!q.trim()) {
      setMsg('나라·사건·장소 이름을 써 보세요. 예: 고구려, 당, 첨성대');
      return;
    }
    results = searchIndex(ensureIndex(), q, LIMIT);
    if (!results.length) { setMsg('찾는 이름이 없어요'); return; }
    setMsg('');
    results.forEach((r, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'result';
      const name = document.createElement('span');
      name.className = 'result-name';
      name.textContent = r.kind === 'polity' ? opts.polityName(r) : r.ko;
      const era = document.createElement('span');
      era.className = 'result-era';
      era.textContent = r.kind === 'polity' ? formatRange(r.from, r.to) : formatYear(r.year);
      const tag = document.createElement('span');
      tag.className = `result-tag ${r.kind}`;
      tag.textContent = r.kind === 'polity' ? '나라' : (r.place ? '장소' : '사건');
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
    opts.onPick(r);
  }

  // ---- 키보드가 올라와도 가려지지 않게: 보이는 화면(visualViewport) 높이를 CSS 변수로 ----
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
      input.value = ''; // 열 때만 비운다(조합 중이 아님)
      fit();
      // iPad에서 키보드가 뜨려면 누른 동작 안에서 바로 focus 해야 한다
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      render();
      if (!raw) load().then(() => { if (isOpen) render(); });
    } else {
      input.blur();
      window.scrollTo(0, 0); // 키보드 때문에 밀린 화면을 되돌린다
    }
    if (opts.onOpenChange) opts.onOpenChange(on);
  }

  button.addEventListener('click', () => setOpen(!isOpen));
  close.addEventListener('click', () => setOpen(false));
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) setOpen(false); });
  input.addEventListener('input', render);
  input.addEventListener('compositionend', render);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return; }
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (results.length) pick(0);
    }
  });
  document.addEventListener('keydown', (e) => { if (isOpen && e.key === 'Escape') setOpen(false); });

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    get isOpen() { return isOpen; },
    /** 데이터를 다 읽으면 사건까지 넣어 색인을 다시 만든다. 열려 있으면 결과도 바로 다시 그린다 */
    invalidate() {
      index = null;
      if (isOpen) render();
    },
    /** search.json을 미리 읽는다(이름표 자리 힌트 등). 읽은 내용 또는 null */
    preload() { return load(); },
  };
}
