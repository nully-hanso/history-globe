// 앱 시작과 연결: 연도 막대 → 데이터 → 지구본·카드·패널.

import './compact.js'; // 지구본 화면 단순하게: 있던 요소를 옮긴다. main.js 본문보다 먼저 돌아야 해서 맨 앞
import { d3Geometry, itemBBox, itemArea, bboxContainsPoint, bboxIntersects } from './geo.js';
import { makeGate } from './gate.js';
import { BUILD, DEV, PATHS, START, CONTINENTS, START_CONTINENT, GLOBE, versioned, eventWindow } from './config.js';
import { formatYear, formatRange, isValidYear, yearDiff } from './years.js';
import { loadData } from './data.js';
import { createGlobe } from './globe.js';
import { createTimeline } from './timeline.js';
import { createEventBar } from './eventbar.js';
import { createPanel, normalizeSources } from './panel.js';
import { checkVersion, preventPageGestures, setupAttribution, setupMoreMenu, showFatal, enableDragScroll } from './shell.js';
import { pickLabels, labelAnchor, setAnchorHints } from './labels.js';
import { createSearch } from './search.js';
import { bundleOf, bundleUrl } from './bundledata.js';
import { pickRelated, regionOf } from './related.js';
import { createChronicle, filterOf } from './chronicle.js';
import { createCardPeek } from './cardpeek.js';
import { silhouetteSvg } from './nopic.js';
import { createCardBox } from './cardbox.js';
import { makeLinker } from './cardlinks.js';
import { cardSpan, placePins } from './cardsdata.js';
import { checkWord, isAdminNow, onChecksChange } from './checkui.js';
import { isChecked, setChecked } from './checks.js';

// index.html의 감시 타이머에게 "모듈이 제대로 실행됨"을 알린다(못 받으면 12초 뒤 오류 안내)
window.__hgBooted = true;
try { sessionStorage.removeItem('hg-watchdog'); } catch (e) { /* 저장소를 못 써도 괜찮다 */ }

// 시작 그림(app/splash.js)의 진행 막대에 보내는 신호. 시작 그림이 없으면 아무 일도 없다.
// 모듈 실행 0.3 → 지형 그림·데이터가 하나씩 오면 +0.3씩 → 첫 해의 나라를 지구본에 그리면 'hg:ready'
let splashSteps = 0;
function splashStep() {
  splashSteps++;
  window.__hgProgress = Math.min(0.9, 0.3 * splashSteps);
  try { window.dispatchEvent(new Event('hg:progress')); } catch (e) { /* 옛 브라우저면 그만 */ }
}
function splashReady() {
  if (window.__hgGlobeReady) return;
  window.__hgGlobeReady = true;
  try { window.dispatchEvent(new Event('hg:ready')); } catch (e) { /* 옛 브라우저면 그만 */ }
}
splashStep();

const $ = (id) => document.getElementById(id);

// 세계 명소 지구본(?view=places, 첫 화면 '세계 명소' 카드): 장소 카드만 스티커·이름 핀으로. 연도 막대·나라 색·그해 목록 없음.
// 핀을 누르면 큰 카드가 바로 열린다. 화면 바꾸기(지구본·연표)는 그 주소로 새로 연다(보이는 것이 통째로 달라서).
const PLACES = new URLSearchParams(location.search).get('view') === 'places';
if (PLACES) document.body.classList.add('places');

let data = null;
let globe = null;
let eventBar = null;
let clusterPop = null;
let panel = null;
let timeline = null;
let visible = { ready: false, polities: [], relations: [] };
let selection = null; // { kind:'polity', item, coords } | { kind:'event', id }
let selectedContinent = START_CONTINENT;
let ignoreZoomUntil = 0;
let search = null;
let shownPolities = []; // 지금 지구본에 넣어 둔 나라 목록(끄는 동안에는 visible보다 늦을 수 있다)

// ---- 상태 글자 (불러오는 중 / 기록이 적어요 / 못 불러옴 + 다시 불러오기) ----
const statusEl = $('status');
const statusText = $('statusText');
const statusBtn = $('statusRetry');
let statusAction = null;
statusBtn.addEventListener('click', () => { if (statusAction) statusAction(); });
/** @param action 있으면 '다시 불러오기' 버튼을 보이고 누르면 부른다 */
function setStatus(text, action = null) {
  // 연표 보기에서는 지구본의 '지도를 불러오는 중'·'기록이 적어요'를 띄우지 않는다(연표와 상관없는 말).
  // 처음 읽기 실패(다시 불러오기 단추)는 그대로 보인다
  if (viewMode === 'list' && !action && data) text = '';
  statusText.textContent = text || '';
  statusAction = action;
  statusBtn.hidden = !action;
  statusEl.classList.toggle('has-action', !!action);
  statusEl.hidden = !text;
}

// ---- 갱신: rAF로 묶고, 지구본은 id 집합이 바뀔 때만 다시 넣는다 ----
let updRaf = 0;
let commitPending = false;
let chunkTimer = 0;
let chunkWanted = -1;
let retryTimer = 0; // 실패한 조각 자동 재시도
let retryChunk = -1;
// 끄는 동안 지구본 폴리곤 교체는 180ms에 한 번까지(뒤따르는 갱신 하나는 꼭 한다). 손을 떼면 바로.
const featGate = makeGate(180);
let featTimer = 0;
// 탭한 자리 다시 찾기(polityAt)는 끄는 동안 250ms에 한 번까지
const selGate = makeGate(250);
let selTimer = 0;
let reliefDone = false; // 시작 그림 신호용: 지형 그림을 읽었다(실패도 끝남)
let featuresDone = false; // 첫 해의 나라를 지구본에 넣었다
let sparse = false; // "이 시기는 기록이 적어요" (끄는 동안에는 지난 값을 그대로 쓴다)

function requestUpdate() {
  if (!updRaf) updRaf = requestAnimationFrame(doUpdate);
}

function requestChunk(i, immediate) {
  if (i < 0) return;
  const load = () => {
    chunkWanted = -1;
    data.ensureChunk(i).then(() => { requestUpdate(); });
  };
  if (immediate) { clearTimeout(chunkTimer); load(); return; }
  if (chunkWanted === i) return;
  chunkWanted = i;
  clearTimeout(chunkTimer);
  chunkTimer = setTimeout(load, 150); // 빨리 지나가는 조각은 읽지 않는다
}

/** 실패한 조각: 5초 뒤 그 해가 아직 그 조각이면 다시 읽는다 */
function scheduleRetry(i) {
  if (retryTimer && retryChunk === i) return;
  clearTimeout(retryTimer);
  retryChunk = i;
  retryTimer = setTimeout(() => {
    retryTimer = 0;
    retryChunk = -1;
    if (data.chunkIndexOf(timeline.year) !== i) return; // 다른 해로 옮겨 갔다
    data.ensureChunk(i, true).then(() => requestUpdate());
  }, 5000);
}

/** 선택한 대륙 상자 안에 보이는 나라가 없거나, 전체가 3개 이하면 '기록이 적어요' */
function computeSparse(v) {
  if (v.polities.length <= 3) return true;
  const c = selectedContinent && CONTINENTS.find((x) => x.id === selectedContinent);
  if (!c) return false;
  return !v.polities.some((p) => bboxIntersects(itemBBox(p), c.bbox));
}

/** @returns 지금 해의 나라 목록이 준비됐는가(조각을 다 읽었고 실패하지 않음) */
function doUpdate() {
  updRaf = 0;
  if (!data) return false;
  if (PLACES) {
    // 해와 상관없는 핀만: 나라 조각은 읽지 않는다. 목록이 같으면 setEvents가 다시 넣지 않는다
    globe.setEvents(placePins(data.events.concat(data.nature), (p) => p.reviewed === true || DEV));
    setStatus('');
    if (reliefDone) splashReady(); else featuresDone = true;
    return true;
  }
  const year = timeline.year;
  const dragging = timeline.dragging;
  const committing = commitPending && !dragging; // 다시 끌기 시작했으면 카드 등은 다음 손 뗄 때로 미룬다
  const v = data.visibleAt(year);
  if (!v.ready) {
    setStatus('지도를 불러오는 중…');
    requestChunk(data.chunkIndexOf(year), committing);
    return false;
  }
  visible = v;

  // 지구본: 목록이 바뀔 때만, 끄는 동안에는 180ms에 한 번까지
  // 종류 단추로 나라를 끄면 나라 면·이름표 없이 핀만
  const pols = offKinds.has('nation') ? [] : v.polities;
  const rels = offKinds.has('nation') ? [] : v.relations;
  if (globe.needsFeatures(pols, rels)) {
    const now = performance.now();
    const wait = dragging ? featGate.wait(now) : 0;
    if (wait === 0) {
      clearTimeout(featTimer);
      featTimer = 0;
      featGate.mark(now);
      globe.setFeatures(pols, rels);
      shownPolities = pols;
      requestLabels(); // 나라 목록이 바뀐 때만. 끄는 동안에는 requestLabels가 미뤄 두고 손을 뗄 때 한 번 한다
    } else if (!featTimer) {
      featTimer = setTimeout(() => { featTimer = 0; requestUpdate(); }, wait);
    }
  }
  const half = eventWindow(timeline.span);
  const events = data.pinsNear(year, half).filter((e) => !offKinds.has(e.kind));
  // 핀 진하기: 바늘에 가까울수록 진하게(자연 장소처럼 해가 없는 핀은 그대로)
  globe.setEvents(events.map((e) => (Number.isFinite(e.year) && e.kind !== 'nature'
    ? { ...e, fade: 1 - 0.65 * Math.min(1, Math.abs(yearDiff(e.year, year)) / Math.max(1, half)) ** 1.5 } : e)));
  eventBar.render(offKinds.has('person') ? events : events.concat(peopleAt(year, half)));
  // 고른 사건이 보이는 범위를 벗어나면 선택을 푼다
  if (selection && selection.kind === 'event' && !events.some((e) => e.id === selection.id)) clearSelection();

  if (!dragging) sparse = computeSparse(v);
  if (v.failed) {
    setStatus('지도를 불러오지 못했어요 · 잠시 뒤 다시 시도해요');
    scheduleRetry(data.chunkIndexOf(year));
  } else if (sparse) setStatus('이 시기는 기록이 적어요');
  else setStatus('');
  if (!v.failed && reliefDone) splashReady(); else if (!v.failed) featuresDone = true;

  keepSelection(committing);
  if (committing) {
    commitPending = false;
    refreshRelated(); // 손을 뗀 해 기준으로 '같은 때 다른 곳' 다시 고르기
    renderList();
    data.preloadNeighbor(year);
    announceYear(year);
    if (labelsStale) requestLabels(); // 끄는 동안 미뤄 둔 이름표를 한 번에
  }
  if (DEV) devLine();
  return !v.failed;
}

/** 화면 읽기 프로그램: 연도는 손을 뗄 때만 알린다(끄는 동안 계속 읽지 않게) */
function announceYear(year) {
  const live = $('yearLive');
  if (live) live.textContent = formatYear(year);
}

/** 손을 뗄 때: 조각 읽기·'같은 때 다른 곳'·이름표를 한 번에 */
function commit() {
  commitPending = true;
  // 끄는 동안 걸어 둔 조각 읽기 타이머는 버리고, 지금 해의 조각을 바로 읽는다
  clearTimeout(chunkTimer);
  chunkTimer = 0;
  chunkWanted = -1;
  if (data) {
    const i = data.chunkIndexOf(timeline.year);
    const v = data.visibleAt(timeline.year);
    if (!v.ready || v.failed) requestChunk(i, true); // 실패했던 조각은 5초 뒤부터 다시 시도
  }
  requestUpdate();
}

/** 연도가 바뀌어 선택한 나라가 사라지면: 같은 QID → 그 자리에 지금 있는 나라 → 처음 화면 순으로 옮긴다 */
function keepSelection(force = false) {
  if (!selection || selection.kind !== 'polity') return;
  const cur = selection.item;
  if (cur && visible.polities.includes(cur)) { globe.setSelected(cur.id); return; }
  if (!visible.ready) return; // 조각을 읽는 중에는 잠깐 기다린다
  let next = cur && cur.qid && visible.polities.find((p) => p.qid === cur.qid);
  if (!next) {
    // 그 자리 다시 찾기는 손을 뗄 때 또는 250ms에 한 번까지(매 프레임 하지 않는다)
    const now = performance.now();
    const wait = force ? 0 : selGate.wait(now);
    if (wait > 0) {
      if (!selTimer) selTimer = setTimeout(() => { selTimer = 0; requestUpdate(); }, wait);
      return;
    }
    selGate.mark(now);
    next = polityAt(selection.coords);
  }
  if (next) {
    selection.item = next;
    syncListSelection();
    globe.setSelected(next.id);
    showPolity(next, selection.coords, false);
    requestLabels();
  } else if (selection.item) {
    // 그 자리가 이 해에는 비어 있다: 탭한 자리는 기억해 두고, 나라가 다시 나타나면 이어서 보여 준다
    selection.item = null;
    globe.setSelected(null);
    requestLabels();
    panel.show({
      kicker: '이 자리',
      title: '이 해에는 기록이 없어요',
      text: '막대를 옮기면 이 자리에 있던 나라가 다시 나와요.',
    });
    panel.setRelated([]);
  }
}

// ---- 패널 ----
function showIdle(animate = true) {
  panel.show({
    idle: true,
    kicker: '곧곳의 역사',
    title: viewMode === 'list' ? '카드를 눌러 보세요' : offKinds.has('nation') ? '핀을 눌러 보세요' : '나라를 눌러 보세요',
    text: viewMode === 'list' ? '연표에서 사건·인물·나라·장소를 누르면 카드가 열려요.'
      : offKinds.has('nation') ? '지구본의 핀이나 왼쪽 목록을 누르면 이야기가 나와요. 위의 \'나라\' 단추로 나라를 다시 켤 수 있어요.'
        : '지구본에서 색칠된 나라를 누르면 이야기가 나와요.',
    note: viewMode === 'list' ? '연표를 옆으로 밀면 옛날·지금으로, 두 손가락으로 벌리면 더 긴 시간이 보여요. 노란 선은 끌어서 옮겨요.' : '아래 막대를 끌면 옛날로, 지금으로 갈 수 있어요.',
  }, animate);
  panel.setRelated([]);
  showHint();
}

// ---- 안내 말풍선: 아무것도 안 고른 때의 안내 창 대신. 화면을 처음 만지면 사라진다(보기마다 세션에 한 번) ----
let hintEl = null;
function showHint() {
  const mode = viewMode === 'list' ? 'list' : 'globe';
  const key = `hg-hint-${mode}`;
  try { if (sessionStorage.getItem(key)) { if (hintEl) hintEl.classList.add('gone'); return; } } catch (e) { /* 그냥 보인다 */ }
  if (!hintEl) {
    hintEl = document.createElement('div');
    hintEl.className = 'hint';
    hintEl.setAttribute('aria-hidden', 'true'); // 같은 글은 (숨은) 안내 창이 화면 읽기로 읽힌다
    $('stage').appendChild(hintEl);
    const dismiss = (e) => {
      if (!hintEl || hintEl.classList.contains('gone')) return;
      if (e && e.target.closest && e.target.closest('.top, .timeline')) return; // 위 막대·연도 막대 누름은 세지 않는다
      hintEl.classList.add('gone');
      try { sessionStorage.setItem(`hg-hint-${hintEl.dataset.mode}`, '1'); } catch (err) { /* 이번만 */ }
    };
    $('stage').addEventListener('pointerdown', dismiss, true);
  }
  const title = mode === 'list' ? '카드를 눌러 보세요' : offKinds.has('nation') ? '핀을 눌러 보세요' : '나라나 핀을 눌러 보세요';
  const note = mode === 'list' ? '옆으로 밀면 옛날·지금, 두 손가락으로 벌리면 더 긴 시간' : '아래 막대를 끌면 옛날로, 지금으로';
  hintEl.dataset.mode = mode;
  hintEl.replaceChildren();
  const b = document.createElement('b'); b.textContent = title;
  const sm = document.createElement('small'); sm.textContent = note;
  hintEl.append(b, sm);
  hintEl.classList.remove('gone');
}

// ---- 같은 때 다른 곳에서는 ----
let relatedItems = [];

function curatedQid(qid) {
  const d = data.descFor(qid);
  return !!(d && d.reviewed === true && typeof d.kid_text === 'string' && d.kid_text.trim());
}

/** 고른 나라·사건을 기준으로 다른 지역의 같은 때 사건·나라를 고른다 */
function refreshRelated() {
  if (!data || !panel) return;
  let base = null;
  if (selection && selection.kind === 'polity' && selection.item) {
    const [lng, lat] = labelAnchor(selection.item);
    base = { year: timeline.year, region: regionOf(lng, lat), selfQid: selection.item.qid, selfEventId: null, selfKorea: !!selection.item.korea };
  } else if (selection && selection.kind === 'event') {
    const ev = data.eventById(selection.id);
    if (ev) base = { year: ev.year != null ? ev.year : timeline.year, region: regionOf(ev.lng, ev.lat), selfQid: null, selfEventId: ev.id, selfKorea: isKoreaPoint(ev.lat, ev.lng) };
  }
  if (!base) { relatedItems = []; panel.setRelated([]); return; }
  relatedItems = pickRelated({
    ...base,
    events: data.eventsNear(base.year, 300),
    polities: visible.polities,
    anchor: labelAnchor,
    area: itemArea,
    name: (p) => data.displayName(p),
    curated: curatedQid,
  });
  panel.setRelated(relatedItems.map((r) => (r.kind === 'event'
    ? { kind: 'event', tag: r.region, title: r.ev.name_ko, sub: `${kindWord(r.ev)} · ${formatYear(r.ev.year)} (${r.when})` }
    : { kind: 'polity', tag: r.region, title: r.name, sub: periodLine(r.item, data.descFor(r.item.qid)) || '나라' })), onRelatedPick);
}

/** 넓은 나라일수록 높이서 본다(1.4~1.8). 나라를 못 찾았으면 가장 낮게 */
function polityAltitude(item) {
  return Math.max(1.4, Math.min(1.8, 1.2 + Math.sqrt(item ? itemArea(item) : 0) * 1.2));
}

function onRelatedPick(i) {
  const r = relatedItems[i];
  if (!r || !data) return;
  if (r.kind === 'event') { goToResult({ kind: 'event', id: r.ev.id }); return; }
  if (!visible.polities.includes(r.item)) { refreshRelated(); return; } // 그새 해가 바뀌었다
  flyToPoint(r.lat, r.lng, polityAltitude(r.item));
  selectPolity(r.item, { lat: r.lat, lng: r.lng });
}

function wikiSearch(name) {
  return `https://ko.wikipedia.org/w/index.php?search=${encodeURIComponent(name)}`;
}

function sourcesLine(item) {
  if (!item.korea || !Array.isArray(item.sources) || !item.sources.length) return null;
  // 글 속 주소(https://…)는 화면에 그대로 쓰지 않는다(normalizeSources가 뺀다)
  const parts = normalizeSources(item.sources, 2).map((s) => [s.publisher, s.title].filter(Boolean).join(' · ')).filter(Boolean);
  return parts.length ? `영토 근거: ${parts.join(' / ')}` : null;
}

/** 기간 줄: 보이는 설명의 period → QID 전체 기간 "대략 X ~ Y" → 없으면 숨김. (조각 하나의 from/to는 쓰지 않는다) */
function periodLine(item, d) {
  if (d && typeof d.period === 'string' && d.period.trim()) return d.period.trim();
  const span = data.spanFor(item);
  return span ? `대략 ${formatRange(span[0], span[1])}` : '';
}

function showPolity(item, coords, animate = true) {
  const name = data.displayName(item);
  const d = data.descFor(item.qid); // 검토 전(reviewed:false)이면 null (?dev=1 제외)
  const curated = d && typeof d.kid_text === 'string' && d.kid_text.trim();
  panel.show({
    key: `p:${item.qid || item.id}`, // 같은 나라면 더 볼거리·근거 목록을 접지 않는다
    kicker: item.korea ? '한국사' : '나라',
    badge: badgeFor(d, d && d.id),
    title: name,
    period: periodLine(item, d),
    influence: data.influenceFor(item, coords, visible),
    text: curated ? d.kid_text : '',
    note: curated ? '' : '아직 준비된 이야기가 없어요. 지도에 보이는 땅은 이 기간의 모습이에요.',
    more: d ? d.more : null, // 보이는 설명일 때만(검토 전이면 d가 null)
    evidence: d ? d.evidence : null, // 근거 자료(부모용, 접힌 목록)
    link: (d && d.wiki_ko) || wikiSearch(name),
    sources: sourcesLine(item),
    dev: DEV ? `${item.id} · ${item.qid || 'QID 없음'} · ${item.name}` : '',
    actions: d && d.id ? cardActions(d.id) : null,
    peek: d && d.id && curated ? peekFor(d.id) : null,
  }, animate);
  // 끄는 동안(animate=false)에는 손을 뗄 때(commit) 한 번에 고른다
  if (animate || !timeline.dragging) refreshRelated();
}

/** 옆 창 작은 카드: 같은 카드면 만든 것을 다시 쓴다(연도를 끄는 동안 다시 만들면 열린 말 효과가 끊긴다) */
let peekCache = { id: null, node: null };
function peekFor(id) {
  const c = id && data.cardById(id);
  if (!c) return null;
  if (peekCache.id !== c.id) {
    peekCache = {
      id: c.id,
      node: createCardPeek(c, {
        onOpen: (to) => openCard(to),
        placeholder: (card) => (card.type === 'person' ? silhouetteSvg() : null),
      }),
    };
  }
  return peekCache.node;
}

/**
 * 옆 창 배지(2026-12-12 확인 상태): 숨긴 카드(?dev=1에서만 보임)는 '숨김', 관리자가 확인하지 않은 카드는 '미확인'.
 * 카드 원본의 reviewed는 화면용 '보여도 됨'이다(빌드가 review-state.json hide로 정한다).
 */
let badgeId = null; // 옆 창 배지가 가리키는 카드(확인 상태를 다 읽으면 다시 칠한다)
function badgeFor(o, id) {
  badgeId = null;
  if (!o) return '';
  if (o.reviewed !== true) return '숨김';
  badgeId = id || null;
  return id ? checkWord(id) : '';
}
onChecksChange(() => {
  const b = document.querySelector('.panel-badge');
  if (!b || !badgeId) return;
  b.textContent = checkWord(badgeId);
  b.hidden = !b.textContent;
});

/** 패널 단추: 카드로 보기(관리자면 '확인했어요') */
function cardActions(id) {
  const c = data.cardById(id);
  if (!c) return null;
  const out = [{ label: '큰 카드로 보기', primary: true, onClick: () => openCard(c.id) }];
  if (isAdminNow()) {
    out.push({
      label: isChecked(c.id) ? '✓ 확인함 (누르면 취소)' : '확인했어요',
      onClick: async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = '저장 중…';
        const r = await setChecked(c.id, !isChecked(c.id));
        b.disabled = false;
        b.textContent = r.ok ? (isChecked(c.id) ? '✓ 확인함 (누르면 취소)' : '확인했어요') : r.error;
        const badge = document.querySelector('.panel-badge');
        if (badge && r.ok && badgeId === c.id) { badge.textContent = checkWord(c.id); badge.hidden = !badge.textContent; }
      },
    });
  }
  return out;
}

/** 핀·사건 버튼의 해 글자 */
function pinYearText(p) { return p.yearText || (p.year != null ? formatYear(p.year) : ''); }

/** 핀 종류 말: 사건 / 장소 */
function kindWord(ev) { return ev.kind === 'place' || ev.kind === 'nature' ? '장소' : '사건'; }

function showEvent(ev) {
  const shown = ev.reviewed === true || DEV;
  panel.show({
    key: `e:${ev.id}`,
    kicker: kindWord(ev),
    badge: badgeFor(ev, ev.id),
    title: ev.name_ko,
    period: pinYearText(ev),
    text: shown && typeof ev.kid_text === 'string' ? ev.kid_text : '',
    more: shown ? ev.more : null,
    // 사건 근거(sources): 글자면 주소를 빼고 보이고, 허용된 주소면 길게 눌러 '자료 보기'
    evidence: ev.sources,
    link: ev.wiki_ko || wikiSearch(ev.name_ko),
    dev: DEV ? ev.id : '',
    actions: shown ? cardActions(ev.id) : null,
    peek: shown ? peekFor(ev.id) : null,
  });
  refreshRelated();
}

/** 탭한 좌표에 있는 나라(겹치면 한국사 영토 → 더 작은 나라 우선). 경계 상자로 먼저 걸러 geoContains를 줄인다 */
function polityAt(coords) {
  if (!coords || !visible.polities.length) return null;
  const d3 = globalThis.d3;
  const pt = [coords.lng, coords.lat];
  const hits = visible.polities.filter((p) => bboxContainsPoint(itemBBox(p), pt[0], pt[1]) && d3.geoContains(d3Geometry(p), pt));
  if (!hits.length) return null;
  hits.sort((a, b) => (b.korea ? 1 : 0) - (a.korea ? 1 : 0) || itemArea(a) - itemArea(b));
  return hits[0];
}

// 화면에서 아주 작게 보이는 나라(도시 국가·섬 나라·작은 문명)는 손가락으로 정확히 누르기 어렵다.
// 누른 자리에서 TAP_SLOP_PX 안에 화면 크기 SMALL_PX 미만인 나라의 이름 자리가 있으면 그 나라를 고른다
// (바다를 눌렀거나, 큰 나라 가장자리를 눌렀어도). 가장 가까운 것 하나.
const TAP_SLOP_PX = 24;
const SMALL_PX = 40;
function smallPolityNear(screen) {
  if (!screen || !visible.polities.length || !globe.screenOf) return null;
  const pov = globe.pointOfView();
  const rad = Math.PI / 180;
  const facing = (lat, lng) => Math.sin(lat * rad) * Math.sin(pov.lat * rad) + Math.cos(lat * rad) * Math.cos(pov.lat * rad) * Math.cos((lng - pov.lng) * rad) > 0.2;
  let best = null;
  for (const p of visible.polities) {
    const [lng, lat] = labelAnchor(p);
    if (!facing(lat, lng)) continue;
    const a = globe.screenOf(lat, lng);
    const d = Math.hypot(a.x - screen.x, a.y - screen.y);
    if (d > TAP_SLOP_PX || (best && d >= best.d)) continue;
    const [w, s, e, n] = itemBBox(p);
    const c1 = globe.screenOf(s, w);
    const c2 = globe.screenOf(n, e);
    if (Math.hypot(c1.x - c2.x, c1.y - c2.y) >= SMALL_PX) continue;
    best = { item: p, coords: { lat, lng }, d };
  }
  return best;
}

/** 앞에 고른 강조(나라 테두리·이름표, 핀, 사건 버튼)를 모두 끈다. 고르는 길마다 먼저 부른다 */
function resetHighlights() {
  const hadPolity = selection && selection.kind === 'polity';
  globe.setSelected(null);
  globe.setSelectedEvent(null);
  eventBar.setSelected(null);
  if (hadPolity) requestLabels();
}

function selectPolity(item, coords) {
  resetHighlights();
  selection = { kind: 'polity', item, coords };
  syncListSelection();
  globe.setSelected(item.id);
  showPolity(item, coords);
  requestLabels();
}

function selectEvent(id) {
  const ev = data.eventById(id);
  if (!ev) return;
  showKind(ev.kind); // 찾기·주소·되살리기로 꺼진 종류의 핀을 골라도 바로 풀리지 않게
  resetHighlights();
  selection = { kind: 'event', id: ev.id }; // 옛 id로 왔어도 카드 id로
  syncListSelection();
  globe.setSelectedEvent(ev.id);
  eventBar.setSelected(ev.id);
  closeClusterPop();
  showEvent(ev);
}

function clearSelection(animate = true) {
  resetHighlights();
  selection = null;
  syncListSelection();
  showIdle(animate);
}

// ---- 나라 이름표 (지구본 위) ----
// 다시 고르는 때: 지구본 나라 목록이 바뀔 때, 고른 나라가 바뀔 때, 돌리기·확대가 멈추고 200ms 뒤, 화면 크기가 바뀔 때.
// 매 프레임 하지 않는다. 지구 뒤로 넘어간 이름표는 그 사이 globe.gl이 알아서 숨긴다.
const LABELS_KEY = 'hg-labels';
let labelsOn = true;
try { labelsOn = localStorage.getItem(LABELS_KEY) !== '0'; } catch (e) { /* 저장소를 못 쓰면 켜 둔다 */ }
let labelTimer = 0;
let labelsStale = false; // 막대를 끄는 동안 미뤄 둔 이름표 다시 고르기

function requestLabels(delay = 0) {
  // 연도 막대를 끄는 동안에는 고르지 않는다(무겁다). 손을 뗄 때(doUpdate의 commit) 한 번 한다
  if (timeline && timeline.dragging) { labelsStale = true; return; }
  labelsStale = false;
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => { labelTimer = 0; refreshLabels(); }, delay);
}

function refreshLabels() {
  if (!globe) return;
  if (!labelsOn || !data || !shownPolities.length) { globe.setLabels([]); return; }
  const selId = selection && selection.kind === 'polity' && selection.item ? selection.item.id : null;
  const picks = pickLabels(shownPolities, { pov: globe.pointOfView(), viewH: $('stage').clientHeight || 600, selectedId: selId });
  globe.setLabels(picks.map((p) => ({
    id: p.item.id, lat: p.lat, lng: p.lng, text: data.displayName(p.item), selected: p.selected, korea: p.item.korea,
  })));
}

function setupLabelToggle() {
  const btn = $('labelsBtn');
  const sync = () => {
    // 글은 '나라 이름' 그대로, 켜짐·꺼짐은 aria-pressed로만(꺼지면 CSS가 줄을 긋는다)
    btn.setAttribute('aria-pressed', labelsOn ? 'true' : 'false');
  };
  sync();
  btn.addEventListener('click', () => {
    labelsOn = !labelsOn;
    try { localStorage.setItem(LABELS_KEY, labelsOn ? '1' : '0'); } catch (e) { /* 이번만 */ }
    sync();
    requestLabels();
  });
}

// ---- 찾기 ----
let jumpSeq = 0;

/** 찾기 결과의 화면 이름: 검토된(또는 ?dev=1) 설명 이름 → 고침표(QID → 영어 이름) → 색인 이름 */
function searchName(entry) {
  const d = data && entry.qid ? data.descFor(entry.qid) : null;
  if (d && typeof d.name_ko === 'string' && d.name_ko) return d.name_ko;
  const ov = data ? data.overrideName(entry.qid, entry.en) : null;
  return ov || entry.ko;
}

/** 점이 들어 있는 대륙 카드(있으면)를 강조한다 */
function continentAt(lat, lng) {
  return CONTINENTS.find((c) => lng >= c.bbox[0] && lng <= c.bbox[2] && lat >= c.bbox[1] && lat <= c.bbox[3]) || null;
}

function flyToPoint(lat, lng, altitude) {
  const c = continentAt(lat, lng);
  selectedContinent = c ? c.id : null;
  ignoreZoomUntil = performance.now() + GLOBE.cameraMs + 300;
  globe.flyTo({ lat, lng, altitude }, GLOBE.cameraMs);
  requestUpdate(); // '기록이 적어요'를 새 대륙 기준으로
}

/** 그해 조각을 읽고 visible을 지금 해로 맞춘다(rAF를 기다리지 않고 바로 한 번 갱신) */
async function settleYear() {
  // 조각 읽기가 실패하면 두 번까지 바로 다시 읽는다. 돌려주는 값: 그해 나라 목록이 준비됐는가
  for (let attempt = 0; attempt < 3; attempt++) {
    const i = data.chunkIndexOf(timeline.year);
    if (i >= 0) await data.ensureChunk(i, attempt > 0);
    if (updRaf) { cancelAnimationFrame(updRaf); updRaf = 0; }
    if (doUpdate()) return true;
  }
  return false;
}

/** 지금 보이는 나라 중 이 QID의 가장 넓은 것 */
function largestWithQid(qid) {
  return visible.polities.filter((p) => p.qid === qid).sort((a, b) => itemArea(b) - itemArea(a))[0] || null;
}

/** 고른 결과의 나라 찾기: 그 자리(polityAt)가 같은 나라면 그것 → 같은 QID의 보이는 나라(가장 넓은 것) → QID 없으면 그 자리 나라 */
function findPolity(r, coords) {
  const hit = polityAt(coords);
  if (r.qid) {
    if (hit && hit.qid === r.qid) return { item: hit, coords };
    const same = largestWithQid(r.qid);
    if (same) {
      const [lng, lat] = labelAnchor(same);
      return { item: same, coords: { lat, lng } };
    }
    return null;
  }
  if (hit && hit.name === r.en) return { item: hit, coords };
  const byName = visible.polities.find((p) => !p.qid && p.name === r.en);
  if (byName) { const [lng, lat] = labelAnchor(byName); return { item: byName, coords: { lat, lng } }; }
  return hit ? { item: hit, coords } : null;
}

/** 찾은 해의 지도 조각을 끝내 못 읽었을 때 */
function showLoadFail(title) {
  panel.show({ kicker: '찾기', title, text: '이 해의 지도를 불러오지 못했어요. 잠시 뒤 다시 찾아 주세요.' });
}

async function goToResult(r) {
  if (!data || !globe) return;
  const seq = ++jumpSeq;
  // 앞에 고른 것을 먼저 푼다(깜빡임 없이): 옮기는 동안 예전 나라·핀이 강조된 채 남지 않게
  if (selection) clearSelection(false);
  if (r.kind === 'polity') {
    const y = timeline.year;
    const jumped = y < r.from || y > r.to;
    if (jumped) timeline.jumpTo(r.best);
    const ok = await settleYear();
    if (seq !== jumpSeq) return; // 그새 다른 것을 골랐다
    if (!ok) { showLoadFail(searchName(r)); return; }
    let found = findPolity(r, { lat: r.lat, lng: r.lng });
    if (!found && !jumped && timeline.year !== r.best) {
      // 기간 안이지만 이 해 지도에는 없다(자료의 빈 해 등): 가장 넓었던 해로 옮겨 다시 찾는다
      timeline.jumpTo(r.best);
      const ok2 = await settleYear();
      if (seq !== jumpSeq) return;
      if (!ok2) { showLoadFail(searchName(r)); return; }
      found = findPolity(r, { lat: r.lat, lng: r.lng });
    }
    const target = found ? found.coords : { lat: r.lat, lng: r.lng };
    flyToPoint(target.lat, target.lng, polityAltitude(found && found.item));
    if (found) selectPolity(found.item, found.coords);
    else {
      clearSelection();
      panel.show({ kicker: '찾기', title: searchName(r), text: '이 해의 지도에서 이 나라를 찾지 못했어요. 막대를 조금 옮겨 보세요.' });
    }
    return;
  }
  // 사건: 그해로 옮기고, 보이면 고른다
  const ev = data.eventById(r.id);
  if (!ev || !(ev.reviewed === true || DEV)) return;
  if (ev.year != null && ev.year !== timeline.year) timeline.jumpTo(ev.year); // 자연 장소는 해를 옮기지 않는다
  const ok = await settleYear();
  if (seq !== jumpSeq) return;
  if (!ok) { showLoadFail(ev.name_ko); return; }
  flyToPoint(ev.lat, ev.lng, 1.5);
  // 핀이 보이는 범위(eventsNear) 안이면 고른다. 범위 밖이면 그 자리로만 옮긴다
  if (data.pinsNear(timeline.year, eventWindow(timeline.span)).some((e) => e.id === ev.id)) selectEvent(ev.id);
}

// ---- 주소로 바로 가기 (부모 검토 화면의 '앱에서 보기') ----
// ?year=Y&lat=..&lng=..&qid=Q.. 또는 ?event=id. 값은 모두 검사하고, 틀린 값은 무시한다.
const DEEP_QID_RE = /^Q\d+$/;

function numParam(p, key) {
  const raw = p.get(key);
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

// ---- 다른 화면에 다녀와도 보던 자리 그대로(2026-12-10 사용자: '기억하는 쪽이 좋아') ----
// 화면을 떠날 때(pagehide·숨김) 해·확대 창·지구본 눈높이·고른 것을 sessionStorage에 두고,
// 주소에 갈 곳(?card= ?event= ?year= …)이 없이 다시 열리면(화면 바꾸기·첫 화면 카드) 되살린다.
// 탭(앱)을 새로 열면 sessionStorage가 비어 처음 해로 시작한다.
const RESUME_KEY = 'hg-resume-v1';
const RESUME_PASS = new Set(['view', 'b', 'r', 'dev']); // 이것만 있는 주소는 '그냥 열기'로 본다

function saveResume() {
  if (!timeline || !data) return;
  let sel = null;
  if (selection && selection.kind === 'polity' && selection.item) {
    const c = selection.coords || {};
    sel = { kind: 'polity', qid: selection.item.qid || null, lat: c.lat, lng: c.lng };
  } else if (selection && (selection.kind === 'event' || selection.kind === 'card')) {
    sel = { kind: selection.kind, id: selection.id };
  }
  const pov = globe ? globe.pointOfView() : null;
  try {
    sessionStorage.setItem(RESUME_KEY, JSON.stringify({ year: timeline.year, win: timeline.window, pov, sel }));
  } catch (e) { /* 저장소를 못 쓰면 처음 해로 */ }
}

function readResume() {
  try {
    const s = JSON.parse(sessionStorage.getItem(RESUME_KEY));
    return s && typeof s === 'object' && Number.isInteger(s.year) && isValidYear(s.year) ? s : null;
  } catch (e) { return null; }
}

async function restoreResume() {
  const s = readResume();
  if (!s) return;
  const seq = ++jumpSeq;
  const w = s.win;
  if (w && Number.isFinite(w.from) && Number.isFinite(w.to) && w.from < w.to && s.year >= w.from && s.year <= w.to) {
    timeline.setWindow(w.from, w.to);
  }
  if (s.year !== timeline.year) timeline.jumpTo(s.year);
  else commit();
  const ok = await settleYear();
  if (seq !== jumpSeq) return;
  const pov = s.pov;
  if (pov && [pov.lat, pov.lng, pov.altitude].every(Number.isFinite)) {
    ignoreZoomUntil = performance.now() + 400;
    const cont = continentAt(pov.lat, pov.lng);
    selectedContinent = cont ? cont.id : null;
    globe.flyTo({ lat: pov.lat, lng: pov.lng, altitude: pov.altitude }, 0);
  }
  const sel = s.sel;
  if (!sel || !ok) return;
  if (sel.kind === 'event' && data.pinsNear(timeline.year, eventWindow(timeline.span)).some((e) => e.id === sel.id)) {
    selectEvent(sel.id);
  } else if (sel.kind === 'card') {
    const c = data.cardById(sel.id);
    if (c) showCardInPanel(c);
  } else if (sel.kind === 'polity' && Number.isFinite(sel.lat) && Number.isFinite(sel.lng)) {
    const coords = { lat: sel.lat, lng: sel.lng };
    let hit = polityAt(coords);
    if (hit && sel.qid && hit.qid !== sel.qid) hit = null;
    if (!hit && sel.qid) hit = largestWithQid(sel.qid);
    if (hit) selectPolity(hit, coords);
  }
}

async function applyDeepLink() {
  const p = new URLSearchParams(location.search);
  if ([...p.keys()].every((k) => RESUME_PASS.has(k))) { await restoreResume(); return; }
  // ?card=id: 그 카드를 크게 연다(퀴즈·검토 화면의 '카드 보기'). 때·곳이 있으면 뒤의 지구본도 그리로
  const cardId = p.get('card');
  if (cardId) {
    const c = data.cardById(cardId);
    if (!c) return;
    // 카드 모아보기의 '지구본에서 보기'(?view=globe&card=): 큰 카드 없이 그 나라·핀을 고른 채 그 자리로(2026-12-09 사용자)
    // '연표에서 보기'(?view=list&card=): 그 때로 옮겨 연표에서 고르고 옆 창에 작은 카드
    const go = p.get('view');
    if (go === 'globe') { await showCardOnGlobe(c); return; }
    if (go === 'list') { showCardInList(c); return; }
    openCard(c.id);
    if (data.eventById(c.id)) await goToResult({ kind: 'event', id: c.id });
    return;
  }
  // ?f=korea|person|song: 연표 거르개(한국사 화면에서 옮겨 온 '인물'·'노래 속 인물')
  const f = p.get('f');
  if (f && filterOf(f)[0] === f) chronicle.setFilter(f);
  // ?korea=1 (첫 화면 '한국사', 옛 korea.html 주소): 한반도로 가까이. ?era=goryeo면 그 시대 가운데 해로
  if (p.get('korea') === '1' || p.has('era')) {
    if (!f) chronicle.setFilter('korea');
    const era = data.cardTags && data.cardTags[`era:${p.get('era')}`];
    const yq = numParam(p, 'year');
    const y = yq != null && Number.isInteger(yq) && isValidYear(yq) ? yq
      : era && Number.isFinite(era.from) && Number.isFinite(era.to) ? midYear(era.from, era.to) : null;
    const seq = ++jumpSeq;
    if (y != null && y !== timeline.year) timeline.jumpTo(y);
    await settleYear();
    if (seq !== jumpSeq) return;
    flyToPoint(KOREA_POV.lat, KOREA_POV.lng, KOREA_POV.altitude);
    return;
  }
  const evId = p.get('event');
  if (evId) {
    const ev = data.eventById(evId);
    if (ev) await goToResult({ kind: 'event', id: ev.id });
    return;
  }
  const yRaw = numParam(p, 'year');
  const year = yRaw != null && Number.isInteger(yRaw) && isValidYear(yRaw) ? yRaw : null;
  const lat = numParam(p, 'lat');
  const lng = numParam(p, 'lng');
  const hasPt = lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const qidRaw = p.get('qid');
  const qid = qidRaw && DEEP_QID_RE.test(qidRaw) ? qidRaw : null;
  if (year == null && !hasPt && !qid) return;
  const y = year != null ? year : timeline.year;
  const ko = (qid && (data.descFor(qid)?.name_ko || data.nameForQid(qid))) || '이 자리';
  if (hasPt) {
    // 찾기 결과와 같은 길: 그해로 옮기고 → 그 자리(같은 QID 우선)의 나라를 고른다
    await goToResult({ kind: 'polity', qid, en: undefined, ko, from: y, to: y, best: y, lat, lng });
    return;
  }
  // 자리 없이 연도(와 QID)만: 그해로 옮기고, 같은 QID 나라가 보이면 가장 넓은 것을 고른다
  const seq = ++jumpSeq;
  if (y !== timeline.year) timeline.jumpTo(y);
  await settleYear();
  if (seq !== jumpSeq || !qid) return;
  const same = largestWithQid(qid);
  if (!same) return;
  const [alng, alat] = labelAnchor(same);
  flyToPoint(alat, alng, 1.6);
  selectPolity(same, { lat: alat, lng: alng });
}

// ---- 연표 보기 (지구본 ↔ 연표, 연도 막대·고른 것은 같이 쓴다) ----
const VIEW_KEY = 'hg-view';
let viewMode = 'globe';
let chronicle = null;
let cardBox = null;

/** 지금 고른 것의 카드 id(사건·장소 핀은 그 id, 나라는 설명의 카드 id) */
function selectedCardId() {
  if (selection && (selection.kind === 'event' || selection.kind === 'card')) return selection.id;
  if (selection && selection.kind === 'polity' && selection.item) {
    const d = data && data.descFor(selection.item.qid);
    return d && d.id ? d.id : null;
  }
  return null;
}

function syncListSelection() {
  if (chronicle) chronicle.setSelected(selectedCardId());
}

/** 연표 다시 그리기: 연표를 켤 때와 막대에서 손을 뗄 때만 */
/** 연표를 끄는 동안(창이 바뀔 때) 한 프레임에 한 번 다시 그린다 */
let listRaf = 0;
function requestListRender() {
  if (viewMode !== 'list' || listRaf) return;
  listRaf = requestAnimationFrame(() => { listRaf = 0; renderList(); });
}

function renderList() {
  if (viewMode !== 'list' || !chronicle || !data) return;
  chronicle.render([...data.cards.values()], timeline.window, timeline.year, data.cardTags);
  syncListSelection();
}

function setView(mode, save = true) {
  viewMode = mode === 'list' ? 'list' : 'globe';
  $('app').classList.toggle('mode-list', viewMode === 'list');
  $('listview').hidden = viewMode !== 'list';
  for (const b of $('viewSwitch').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', b.dataset.view === viewMode ? 'true' : 'false');
  }
  if (save) { try { localStorage.setItem(VIEW_KEY, viewMode); } catch (e) { /* 이번만 */ } }
  if (!selection && panel) showIdle(false);
  if (globe) { syncRunning(); if (viewMode === 'globe') { layout(); requestUpdate(); } }
  if (timeline) timeline.resize(); // 지구본 보기는 막대 두 줄, 연표는 한 줄: 캔버스 크기가 바뀐다
  renderList();
}

/** 카드의 때·곳으로 지구본에서 보기: 핀이면 핀을, 나라면 그 영토를, 인물이면 그 자리로 */
async function showCardOnGlobe(card) {
  setView('globe');
  const pin = data.eventById(card.id);
  if (pin) { goToResult({ kind: 'event', id: pin.id }); return; }
  const span = cardSpan(card, data.cardTags);
  const qid = card.type === 'nation' && Array.isArray(card.qids) ? card.qids[0] : null;
  const w = card.where;
  const hasPt = w && Number.isFinite(w.lat) && Number.isFinite(w.lng);
  if (!span) { if (hasPt) flyToPoint(w.lat, w.lng, 1.5); return; }
  // 나라는 기간 가운데, 인물은 태어난 해(없으면 아는 해)
  const y = card.type === 'nation' ? midYear(span[0], span[1]) : span[0];
  if (qid && hasPt) {
    await goToResult({ kind: 'polity', qid, en: undefined, ko: card.name_ko, from: span[0], to: span[1], best: y, lat: w.lat, lng: w.lng });
    return;
  }
  const seq = ++jumpSeq;
  if (selection) clearSelection(false);
  if (y !== timeline.year) timeline.jumpTo(y);
  await settleYear();
  if (seq !== jumpSeq) return;
  if (hasPt) flyToPoint(w.lat, w.lng, 1.4);
}

/** 세계 명소: 해를 옮기지 않고 그 자리로만 날아간다 */
function placeOnGlobe(card) {
  const w = card.where;
  if (w && Number.isFinite(w.lat) && Number.isFinite(w.lng)) flyToPoint(w.lat, w.lng, 0.9);
}

/** 카드의 때로 연도 막대를 옮기고 연표에서 그 카드를 고른다(옆 창에 작은 카드) */
function showCardInList(card) {
  setView('list');
  const span = cardSpan(card, data.cardTags);
  if (span) {
    const w = timeline.window;
    if (span[1] < w.from || span[0] > w.to) timeline.jumpTo(card.type === 'nation' ? midYear(span[0], span[1]) : span[0]);
  }
  showCardInPanel(card);
  renderList();
}

function midYear(a, b) {
  const y = Math.round((a + b) / 2);
  return y === 0 ? 1 : y;
}

let linker = null;
/** 이어진 카드(큰 카드·연표가 같이 쓴다). data는 boot에서 늦게 읽히므로 처음 부를 때 만든다 */
function linksOf(c) {
  if (!data) return [];
  linker ||= makeLinker(() => data.cards.values(), { rels: data.cardRels, visible: (x) => x.reviewed === true || DEV });
  return linker(c);
}
function setupViewSwitch() {
  chronicle = createChronicle($('listview'), {
    setWindow: (from, to) => timeline.setWindow(from, to),
    moveYear: (y) => timeline.moveYear(y),
    hold: (on) => timeline.hold(on),
    visible: (c) => c.reviewed === true || DEV,
    onCard: (c) => showCardInPanel(c), // 가운데 팝업 대신 옆 창에(사용자 요청)
    linksOf: (c) => linksOf(c), // 누르면 이어진 카드만 밝게(큰 카드의 '이어진 카드'와 같은 계산)
    onClear: () => clearSelection(),
    // 나라 카드: 지구본에 땅이 그려지는 때(한국사 영토 → Cliopatria 기간). 없으면 null(막대 전체 진하게)
    mapSpan: (c) => (data && Array.isArray(c.qids) && c.qids.length ? data.spanFor({ qid: c.qids[0] }) : null),
  });
  cardBox = createCardBox($('cardBox'), {
    lookup: (id) => data.cardById(id),
    rels: () => data.cardRels,
    linksOf: (c) => linksOf(c), // data를 읽은 뒤 처음 부를 때 만든다
    onGlobe: (c) => { cardBox.close(); if (PLACES) placeOnGlobe(c); else showCardOnGlobe(c); },
    // 연표 대신 카드 모음집(2026-12-23): 그 카드가 든 묶음을 그 카드 자리에서 연다
    onTimeline: (c) => { location.href = bundleUrl(bundleOf(c.id), c.id); },
    onShow: (id) => chronicle.setSelected(id),
  });
  $('viewSwitch').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (b && PLACES) location.href = `index.html?view=${b.dataset.view}`;
    else if (b) setView(b.dataset.view);
  });
  // 연표는 카드 모음집으로 옮겼다(2026-12-23, ?view=list는 index.html 머리에서 모음집으로 보냄): 늘 지구본으로.
  // 연표 코드(setView('list'), chronicle.js)는 남겨 둔다
  setView('globe', false);
  if (PLACES) for (const b of $('viewSwitch').querySelectorAll('button')) b.setAttribute('aria-pressed', 'false');
}

/** 카드 한 장 크게 열기(연표에서 누를 때) */
/** 연표에서 고른 카드: 옆 창에 작은 카드로. '지구본에서 보기'로 그 때·곳에 간다 */
function showCardInPanel(c) {
  const shown = c.reviewed === true || DEV;
  resetHighlights();
  selection = { kind: 'card', id: c.id };
  syncListSelection();
  const actions = cardActions(c.id) || [];
  const w = c.where;
  if (w && Number.isFinite(w.lat) && Number.isFinite(w.lng)) {
    actions.splice(1, 0, { label: '지구본에서 보기', onClick: () => showCardOnGlobe(c) });
  }
  panel.show({
    key: `c:${c.id}`,
    badge: badgeFor(c, c.id),
    title: c.name_ko,
    text: shown ? c.kid_text : '',
    peek: shown ? peekFor(c.id) : null,
    actions,
    dev: DEV ? c.id : '',
  });
  relatedItems = [];
  panel.setRelated([]);
}

function openCard(id) {
  const c = data && data.cardById(id);
  if (c) cardBox.open(c);
}

/** 화면이 안 보이거나 목록 보기일 때는 지구본 그리기를 멈춘다(배터리) */
function syncRunning() {
  if (!globe) return;
  if (document.hidden || viewMode === 'list') globe.pause();
  else globe.resume();
}

const KOREA_POV = { lat: 37.4, lng: 127.6, altitude: 0.8 };

// ---- 보이는 종류 켜고 끄기(지구본 위 단추) ----
const KINDS = [['nation', '나라'], ['event', '사건'], ['place', '장소'], ['nature', '자연'], ['person', '인물']];
// 2026-12-09 사용자: 지구본은 '나라'가 늘 켜진 채로 시작. 연표의 갈래 켜기(hg-off-types)와 기록을 나눈다
// (연표에서 나라 줄을 끄면 지구본 나라도 꺼져 있던 것). '나라'는 기억하지 않고, 나머지 종류만 기억한다.
// 2026-12-21 사용자: 핀은 사건·장소만 켜진 채로 시작(아이는 종류 단추를 안 씀). 자연은 카드에서 만나기.
// 키를 새로 바꿔 예전에 저장된 값 대신 모두 이 기본값에서 다시 시작한다.
const OFF_KEY = 'hg-globe-off2', OFF_DEFAULT = ['nature'];
const offKinds = (() => {
  try { const v = JSON.parse(localStorage.getItem(OFF_KEY)); return new Set(Array.isArray(v) ? v.filter((k) => k !== 'nation') : OFF_DEFAULT); } catch (e) { return new Set(OFF_DEFAULT); }
})();
function setupKindBar() {
  const root = $('kindbar');
  if (!root) return;
  // 늘 보이는 것은 '보이기' 단추 하나. 누르면 종류 단추가 펼쳐진다(하나라도 꺼져 있으면 단추에 표시)
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'kind-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg><span>보이기</span>';
  const syncToggle = () => toggle.classList.toggle('some-off', offKinds.size > 0);
  toggle.addEventListener('click', () => {
    const open = !root.classList.contains('open');
    root.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  syncToggle();
  root.appendChild(toggle);
  for (const [k, label] of KINDS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `kindbtn k-${k}`;
    b.textContent = label;
    const sync = () => b.setAttribute('aria-pressed', offKinds.has(k) ? 'false' : 'true');
    sync();
    b.addEventListener('click', () => {
      if (offKinds.has(k)) offKinds.delete(k); else offKinds.add(k);
      try { localStorage.setItem(OFF_KEY, JSON.stringify([...offKinds].filter((x) => x !== 'nation'))); } catch (e) { /* 이번만 */ }
      sync();
      syncToggle();
      if (k === 'nation' && selection && selection.kind === 'polity') clearSelection();
      else if (k === 'nation' && !selection) showIdle(false);
      requestUpdate();
      requestLabels();
    });
    root.appendChild(b);
  }
}

/** 꺼 둔 종류를 켠다(단추를 누른 것과 똑같이: 단추 모양·기억도 같이) */
function showKind(k) {
  if (!offKinds.has(k)) return;
  const b = document.querySelector(`#kindbar .k-${k}`);
  if (b) b.click(); else { offKinds.delete(k); requestUpdate(); }
}

/** 그해에 살았던 인물(사건 버튼 줄의 '인물' 무리). 인물은 지구본 핀이 없다 */
let peopleCache = { year: null, list: [] };
function peopleAt(year, half = 0) {
  // 사건 핀과 같은 범위: 산 기간이 [해 - half, 해 + half]에 걸치면
  const key = `${year}|${half}`;
  if (peopleCache.year === key) return peopleCache.list;
  const out = [];
  for (const c of data.cards.values()) {
    if (c.type !== 'person' || !(c.reviewed === true || DEV)) continue;
    const span = cardSpan(c, data.cardTags);
    if (!span || yearDiff(year, span[0]) > half || yearDiff(span[1], year) > half) continue;
    const w = c.where || {};
    out.push({
      id: c.id, kind: 'person', name_ko: c.name_ko, year: span[0], card: c,
      yearText: c.role || formatRange(span[0], span[1]),
      lat: Number.isFinite(w.lat) ? w.lat : null, lng: Number.isFinite(w.lng) ? w.lng : null,
    });
  }
  peopleCache = { year: key, list: out };
  return out;
}

/** 한반도 언저리(우리나라 사건을 버튼 줄 앞에 둔다) */
function isKoreaPoint(lat, lng) {
  if (lat == null || lng == null) return false;
  return lat > 33 && lat < 43.5 && lng > 124 && lng < 131.5;
}

// ---- 묶음 핀 펼치기: 숫자 핀을 누르면 그 자리 사건 버튼을 작은 창으로 ----
function closeClusterPop() {
  if (!clusterPop) return;
  clusterPop.remove();
  clusterPop = null;
}

function openClusterPop(ids, pt) {
  closeClusterPop();
  const pins = ids.map((id) => data.eventById(id)).filter(Boolean);
  if (!pins.length) return;
  const pop = document.createElement('div');
  pop.className = 'cluster-pop scroll';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', `이 자리 ${pins.length}개`);
  // 목록을 연 그 터치의 click이 손가락 밑에 새로 뜬 항목에 떨어지면 카드가 열려 버린다(터치 뒤 mouse·click이 뒤따름).
  // 목록 안에서 새로 손가락·마우스를 댄 뒤의 click만 받는다. 키보드 누름(detail 0)은 그대로
  let touched = false;
  pop.addEventListener('pointerdown', () => { touched = true; }, true);
  pop.addEventListener('click', (e) => { if (!touched && e.detail > 0) { e.stopPropagation(); e.preventDefault(); } }, true);
  const bar = createEventBar(pop, {
    isKorea: (p) => isKoreaPoint(p.lat, p.lng),
    yearText: (p) => pinYearText(p).replace(/\s*\([^)]*\)\s*$/, ''), // 한 줄 목록: 끝의 괄호 풀이는 뺀다(카드 글은 그대로)
    onPick: (p) => { if (PLACES) { closeClusterPop(); openCard(p.id); } else selectEvent(p.id); },
    groups: false,
  });
  bar.render(pins);
  const zoom = document.createElement('button');
  zoom.type = 'button';
  zoom.className = 'cluster-zoom';
  zoom.textContent = '가까이 보기';
  zoom.addEventListener('click', () => {
    const lat = pins.reduce((a, p) => a + p.lat, 0) / pins.length;
    const lng = pins.reduce((a, p) => a + p.lng, 0) / pins.length;
    closeClusterPop();
    flyToPoint(lat, lng, Math.max(0.25, globe.pointOfView().altitude / 3));
  });
  pop.appendChild(zoom);
  document.body.appendChild(pop);
  // 누른 자리 옆에, 화면 밖으로 나가지 않게. 위는 머리줄(틈틈의 세계 문 포함) 아래까지만
  const head = document.querySelector('header.top');
  const minY = (head ? head.getBoundingClientRect().bottom : 0) + 8;
  pop.style.maxHeight = `${Math.max(160, Math.min(window.innerHeight * 0.6, window.innerHeight - minY - 8))}px`;
  const r = pop.getBoundingClientRect();
  const x = Math.min(window.innerWidth - r.width - 8, Math.max(8, pt.x - r.width / 2));
  const y = pt.y + 24 + r.height < window.innerHeight ? pt.y + 24 : Math.max(minY, pt.y - 24 - r.height);
  pop.style.left = `${x}px`;
  pop.style.top = `${y}px`;
  clusterPop = pop;
}

document.addEventListener('pointerdown', (e) => {
  if (clusterPop && !clusterPop.contains(e.target) && !e.target.closest('.pin')) closeClusterPop();
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeClusterPop(); });

// ---- 대륙(처음 자리·'기록이 적어요' 기준. 버튼은 없앴다) ----
function selectContinent(c, ms = GLOBE.cameraMs) {
  selectedContinent = c.id;
  ignoreZoomUntil = performance.now() + ms + 300;
  globe.flyTo(c.pov, ms);
  requestUpdate(); // '기록이 적어요'를 그 대륙 기준으로 다시 본다
}

function watchCamera() {
  let last = 0;
  // 돌리기·확대가 멈추고 200ms 뒤 이름표를 다시 고른다(움직이는 동안 계속 미뤄진다)
  globe.onZoom(() => requestLabels(200));
  globe.onZoom((pov) => {
    const now = performance.now();
    if (!selectedContinent || now < ignoreZoomUntil || now - last < 200) return;
    last = now;
    const c = CONTINENTS.find((x) => x.id === selectedContinent);
    // 손으로 돌려서 그 대륙에서 멀어지면 강조를 끈다
    if (c && globalThis.d3 && d3.geoDistance([pov.lng, pov.lat], [c.pov.lng, c.pov.lat]) > 0.7) {
      selectedContinent = null;
      requestUpdate();
    }
  });
}

// ---- 배치 ----
function layout() {
  const stage = $('stage');
  const gEl = $('globe');
  const w = gEl.clientWidth;
  const h = gEl.clientHeight;
  const nav = $('cards').getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  const ox = 0;
  let oy = 0;
  if (stage.clientHeight > stage.clientWidth) {
    // 세로: 지구본 칸은 패널 위쪽만(CSS). 위의 대륙 버튼 줄만큼 조금 아래로
    oy = (nav.bottom - sr.top) / 2;
  }
  // 가로: 지구본은 화면 한가운데(2026-12-09 한소쌤 '조금 오른쪽으로 치우쳐 있다'). 예전엔 왼쪽 사건 목록만큼 오른쪽으로 비켰다.
  // 옆 창은 지구본 위에 떠서 열리므로 여기서 비키지 않는다.
  globe.resize(w, h, ox, oy);
  stage.style.setProperty('--globe-cx', `${(w / 2 + ox).toFixed(0)}px`); // 상태 글자를 지구본 가운데에
  timeline.resize();
  requestLabels(100);
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function devLine() {
  const el = $('devline');
  el.hidden = false;
  const i = data.chunkIndexOf(timeline.year);
  el.textContent = `데이터: ${data.source}${data.dataset ? ` (${data.dataset})` : ''} · 조각 ${i + 1}/${data.chunks.length}` +
    ` · 나라 ${visible.polities.length} · 점선 ${visible.relations.length}` +
    ` · 설명 ${data.contentSources.descriptions} · 사건 ${data.contentSources.events} · 시대 ${data.contentSources.eras}`;
}

/** 위 막대 해 표시. 기원전은 '기원전'을 따로 감싸 폰에서는 작은 글씨로 위에 얹는다(위 막대가 넘치지 않게) */
function setReadout(y) {
  const el = $('yearReadout');
  if (y < 0) {
    const era = document.createElement('span');
    era.className = 'ro-era';
    era.textContent = '기원전 ';
    el.replaceChildren(era, `${-y}년`);
  } else {
    el.textContent = formatYear(y);
  }
}

// ---- 시작 ----
async function boot() {
  // es-module-shims(오래된 Safari)로 실행되면 defer 라이브러리보다 먼저 올 수 있다: 문서 해석이 끝날 때까지 기다린다
  if (document.readyState === 'loading') {
    await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }
  $('build').textContent = BUILD;
  checkVersion();
  preventPageGestures();
  setupAttribution();
  setupMoreMenu();

  timeline = createTimeline({
    overview: $('overview'),
    overviewCanvas: $('overviewCanvas'),
    ovWindow: $('ovWindow'),
    detail: $('detail'),
    detailCanvas: $('detailCanvas'),
    handle: $('handle'),
    bubble: $('bubble'),
    prevBtn: $('nudgePrev'),
    nextBtn: $('nudgeNext'),
  }, START, {
    onYear: (y) => {
      if (timeline && timeline.dragging) jumpSeq++; // 아이가 막대를 끌면 기다리던 찾기 이동은 멈춘다
      setReadout(y); requestUpdate(); if (chronicle && viewMode === 'list') chronicle.setYear(y);
    },
    onWindow: () => { requestUpdate(); requestListRender(); },
    onCommit: commit,
    bandHalf: (span) => eventWindow(span), // 핀이 보이는 범위(사건 핀과 같은 계산)
  });
  setReadout(START.year);

  panel = createPanel($('panel'));
  showIdle();
  setupLabelToggle();
  setupKindBar();
  $('cards').classList.add('evbar');
  $('cards').setAttribute('aria-label', '그해 사건');
  eventBar = createEventBar($('cards'), {
    isKorea: (pin) => isKoreaPoint(pin.lat, pin.lng),
    yearText: pinYearText,
    onPick: (it) => {
      if (it.kind === 'person') { showCardInPanel(it.card); eventBar.setSelected(it.id); return; }
      flyToPoint(it.lat, it.lng, 1.5);
      selectEvent(it.id);
    },
  });

  if (!globalThis.Globe || !globalThis.d3 || typeof globalThis.d3.geoContains !== 'function') {
    showFatal('지구본 프로그램을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
    return;
  }
  try {
    globe = createGlobe($('globe'), {
      onEventTap: (id) => (PLACES ? openCard(id) : selectEvent(id)),
      onClusterTap: (ids, pt) => openClusterPop(ids, pt),
      // 탭한 자리의 나라를 직접 찾는다. 없으면(바다 등) 선택을 푼다
      onTap: (coords, screen) => {
        if (PLACES || offKinds.has('nation')) { clearSelection(); return; }
        const near = smallPolityNear(screen);
        if (near) { selectPolity(near.item, near.coords); return; }
        const hit = coords && polityAt(coords);
        if (hit) selectPolity(hit, coords);
        else clearSelection();
      },
    }, PLACES ? { cluster: 52, pinBox: 52, labelsMax: 40 } : undefined); // 스티커(56px)끼리 많이 겹치면 묶는다
  } catch (e) {
    showFatal('이 기기에서 지구본을 그릴 수 없어요.');
    return;
  }
  search = createSearch({
    button: $('searchBtn'),
    backdrop: $('search'),
    input: $('searchInput'),
    list: $('searchList'),
    msg: $('searchMsg'),
    close: $('searchClose'),
  }, {
    ready: () => !!data,
    polityName: searchName,
    eventFor: (id) => {
      const ev = data && data.eventById(id);
      return ev && (ev.reviewed === true || DEV) ? ev : null;
    },
    onPick: (r) => { goToResult(r); },
  });
  globe.canvas().addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showFatal('지구본 그림이 멈췄어요.');
  });

  layout();
  new ResizeObserver(() => layout()).observe($('stage'));
  const startC = CONTINENTS.find((c) => c.id === START_CONTINENT);
  selectContinent(startC, 0);
  watchCamera();

  // 화면이 안 보일 때는 그리기를 멈춘다(배터리). 세로 화면도 이제 쓴다
  setupViewSwitch();
  // (위 막대의 '한국사'·'퀴즈' 버튼은 없앴다. 테마는 첫 화면 home.html에서 고르고, 위 막대에는 '처음으로'만 둔다)
  document.addEventListener('visibilitychange', () => { syncRunning(); if (!document.hidden) checkVersion(); });
  syncRunning();

  // 바탕: 두 색 타일(밑바탕 그림을 먼저 읽어 본다. 없으면 바다색 구)
  loadImage(versioned(PLACES ? PATHS.relief : PATHS.tiles.base)).then(async (img) => {
    if (img && PLACES) globe.setTexture(img.src);
    else if (img) { globe.setTiles(PATHS.tiles, versioned); if (viewMode !== 'list') await globe.tilesSettled(); }
    else globe.setTexture(null);
    reliefDone = true;
    splashStep();
    if (featuresDone) splashReady();
  });

  setStatus('지도를 불러오는 중…');
  try {
    data = await loadData();
    splashStep();
  } catch (e) {
    setStatus('지도를 불러오지 못했어요', () => location.reload());
    return;
  }
  timeline.setEras(data.eras);
  // 막대 위 사건 점: 지구본 핀이 되는 사건·장소의 해(자연 장소는 언제나 보여 빼고)
  timeline.setMarks(data.events.filter((e) => e.reviewed === true || DEV).map((e) => e.year));
  search.invalidate(); // 사건까지 넣어 다시 만든다
  // 찾기 목록(search.json)을 미리 읽어 나라 이름표 자리 힌트로도 쓴다(QID별 한 점)
  search.preload().then((raw) => {
    if (raw && Array.isArray(raw.polities)) { setAnchorHints(raw.polities); requestLabels(); }
  }).catch(() => { /* 힌트 없이도 이름표는 그대로 */ });
  commit();
  if (PLACES) return; // 보던 자리 기억·주소로 바로 가기는 보통 지구본 것
  addEventListener('pagehide', saveResume);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveResume(); });
  applyDeepLink().catch(() => { /* 주소 값이 틀려도 앱은 그대로 */ });
}

boot();
