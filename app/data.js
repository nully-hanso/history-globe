// 데이터 읽기: manifest → 연도 조각(필요할 때만), names, 나라 기간(spans), 한국사 오버레이, 설명·사건·시대 띠.
//
// dev-fixtures/ (작은 견본 데이터) 쓰는 법:
//  - ?fixtures=1 이면 늘 견본을 쓴다.
//  - data/manifest.json 을 못 읽으면, 개발 중일 때만(?dev=1, localhost·127.x·파일로 열기) 견본으로 돌아간다.
//  - 배포된 화면(GitHub Pages)에서는 견본으로 몰래 바꾸지 않고 "지도를 불러오지 못했어요"를 띄운다.
//  dev-fixtures/ 폴더는 저장소에 같이 올라가도 되지만, 배포 화면에서 저절로 쓰이는 일은 없다.

import { versioned, PATHS, FORCE_FIXTURES, DEV, ALLOW_FIXTURE_FALLBACK } from './config.js';
import { isValidYear, yearDiff } from './years.js';
import { parseRelation, relationLine } from './relations.js';
import { d3Geometry, itemArea, itemBBox, bboxContainsPoint } from './geo.js';
import { readCards } from './cardsdata.js';

const MAX_CACHED_CHUNKS = 8;
const QID_RE = /^Q\d+$/;
const SAFE_PATH_RE = /^[\w\-./]+$/;

function safeRelPath(p) {
  return typeof p === 'string' && SAFE_PATH_RE.test(p) && !p.includes('..') && !p.startsWith('/');
}

async function fetchJSON(url) {
  try {
    const res = await fetch(versioned(url));
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

function validManifest(m) {
  return m && Array.isArray(m.chunks) && m.chunks.length > 0 &&
    m.chunks.every((c) => isValidYear(c.from) && isValidYear(c.to) && c.from <= c.to && safeRelPath(c.file));
}

function validGeometry(g) {
  return g && (g.type === 'Polygon' || g.type === 'MultiPolygon') && Array.isArray(g.coordinates) && g.coordinates.length > 0;
}

/** GeoJSON feature → 화면용 항목. 잘못된 것은 null */
function makeItem(f, isKorea) {
  const p = (f && f.properties) || {};
  if (!f || !validGeometry(f.geometry)) return null;
  const id = p.id != null ? String(p.id) : '';
  const from = Number(p.from);
  const to = Number(p.to);
  if (!id || !isValidYear(from) || !isValidYear(to) || from > to) return null;
  return {
    id: isKorea ? `korea:${id}` : id,
    qid: typeof p.qid === 'string' && QID_RE.test(p.qid) ? p.qid : null,
    name: typeof p.name === 'string' ? p.name : '',
    nameKo: typeof p.name_ko === 'string' ? p.name_ko : null,
    type: !isKorea && p.type === 'RELATION' ? 'RELATION' : 'POLITY',
    from,
    to,
    korea: isKorea,
    sources: isKorea && Array.isArray(p.sources) ? p.sources : null,
    geometry: f.geometry,
    // _d3g, _bbox, _area, _paths: 처음 쓸 때 계산해 둔다(geo.js, globe.js)
  };
}

function validDescription(d) {
  return d && typeof d.qid === 'string' && QID_RE.test(d.qid);
}

function validEvent(e) {
  return e && typeof e.id === 'string' && typeof e.name_ko === 'string' && isValidYear(e.year) &&
    Number.isFinite(e.lat) && Number.isFinite(e.lng) && Math.abs(e.lat) <= 90 && Math.abs(e.lng) <= 180;
}

/**
 * content/name_overrides.json 정리: { "Q123": "이름", "name:English Name": "이름" } → Map.
 * 키는 QID 또는 "name:영어 이름", 값은 빈칸이 아닌 글(80자까지)만 남긴다. 파일이 없거나 틀리면 빈 Map.
 */
export function readOverrides(raw) {
  const out = new Map();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'string') continue;
    const name = v.trim();
    if (!name || name.length > 80) continue;
    if (QID_RE.test(k)) out.set(k, name);
    else if (k.startsWith('name:') && k.length > 5) out.set(`name:${k.slice(5).trim()}`, name);
  }
  return out;
}

/**
 * 화면 이름 고르기(순수 함수, 시험용으로 따로 둔다).
 * 보이는 설명 name_ko → 고침표(QID) → 고침표("name:영어") → 한국사 name_ko → names.json → 영어 이름 → fallback
 * @param o { curated, qid, en, koreaName, names, overrides(Map), fallback }
 */
export function resolveName(o) {
  const ok = (v) => typeof v === 'string' && v.trim() !== '';
  if (ok(o.curated)) return o.curated;
  const ov = o.overrides;
  if (ov && o.qid && ov.has(o.qid)) return ov.get(o.qid);
  if (ov && ok(o.en) && ov.has(`name:${o.en.trim()}`)) return ov.get(`name:${o.en.trim()}`);
  if (ok(o.koreaName)) return o.koreaName;
  if (o.qid && o.names && ok(o.names[o.qid])) return o.names[o.qid];
  if (ok(o.en)) return o.en;
  return o.fallback == null ? '' : o.fallback;
}

function validEra(e) {
  return e && typeof e.name === 'string' && isValidYear(e.from) && isValidYear(e.to) && e.from <= e.to;
}

/** 내용 파일: 진짜가 있으면 진짜. 견본 데이터로 돌 때만 견본 내용으로 대신한다. */
async function loadContentFile(name, dataSource) {
  if (!FORCE_FIXTURES) {
    const real = await fetchJSON(`${PATHS.real.content}${name}`);
    if (Array.isArray(real)) return { list: real, source: 'real' };
  }
  if (dataSource === 'fixture') {
    const fx = await fetchJSON(`${PATHS.fixture.content}${name}`);
    if (Array.isArray(fx)) return { list: fx, source: 'fixture' };
  }
  return { list: [], source: 'none' };
}

export async function loadData() {
  let source = 'fixture';
  let base = PATHS.fixture.data;
  let manifest = null;
  if (!FORCE_FIXTURES) {
    const m = await fetchJSON(`${PATHS.real.data}manifest.json`);
    if (validManifest(m)) { manifest = m; source = 'real'; base = PATHS.real.data; }
    else if (!ALLOW_FIXTURE_FALLBACK) throw new Error('manifest를 읽을 수 없어요'); // 배포 화면: 견본으로 바꾸지 않는다
  }
  if (!manifest) {
    const m = await fetchJSON(`${PATHS.fixture.data}manifest.json`);
    if (!validManifest(m)) throw new Error('manifest를 읽을 수 없어요');
    manifest = m;
  }
  const koreaPath = safeRelPath(manifest.korea) ? manifest.korea : 'korea/korea.geojson';
  // 카드 합본(data/cards.json)이 있으면 사건·장소 핀과 나라 설명은 카드에서 읽는다. 없거나 틀리면 옛 파일
  const cardsP = FORCE_FIXTURES ? Promise.resolve(null) : fetchJSON(`${PATHS.real.data}cards.json`).then(readCards);
  const fromCards = (name) => cardsP.then((c) => (c ? { list: [], source: 'cards' } : loadContentFile(name, source)));
  const [names, spans, korea, desc, events, eras, overrides] = await Promise.all([
    fetchJSON(`${base}names.json`),
    fetchJSON(`${base}spans.json`), // 없어도 된다(tools/build_spans.py가 만든다)
    fetchJSON(`${base}${koreaPath}`),
    fromCards('descriptions.json'),
    fromCards('events.json'),
    loadContentFile('eras.json', source),
    FORCE_FIXTURES ? null : fetchJSON(`${PATHS.real.content}name_overrides.json`), // 없어도 된다
  ]);
  const cards = await cardsP;
  return new DataStore({ source, base, manifest, names, spans, korea, desc, events, eras, overrides, cards });
}

/** spans.json → Map(qid → [from, to]). 잘못된 줄은 버린다 */
function readSpans(spans) {
  const out = new Map();
  if (!spans || typeof spans !== 'object' || Array.isArray(spans)) return out;
  for (const [qid, v] of Object.entries(spans)) {
    if (QID_RE.test(qid) && Array.isArray(v) && isValidYear(v[0]) && isValidYear(v[1]) && v[0] <= v[1]) out.set(qid, [v[0], v[1]]);
  }
  return out;
}

class DataStore {
  constructor({ source, base, manifest, names, spans, korea, desc, events, eras, overrides, cards }) {
    this.source = source;
    this.base = base;
    this.dataset = typeof manifest.dataset === 'string' ? manifest.dataset : '';
    this.chunks = manifest.chunks.slice().sort((a, b) => a.from - b.from);
    this.names = names && typeof names === 'object' && !Array.isArray(names) ? names : {};
    this.overrides = readOverrides(overrides); // 이름 고침표(content/name_overrides.json)
    this.items = new Map(); // id → 항목 (조각 사이 중복 제거)
    this.cache = new Map(); // 조각 번호 → { status, promise, ids }
    this.lru = [];
    this.onChunkLoaded = null;

    this.spans = readSpans(spans); // Cliopatria: QID → [가장 이른 from, 가장 늦은 to]

    this.koreaItems = [];
    this.koreaSpans = new Map(); // 한국사: QID → [가장 이른 from, 가장 늦은 to] (조각마다 기간이 나뉘어 있음)
    if (korea && Array.isArray(korea.features)) {
      for (const f of korea.features) {
        const it = makeItem(f, true);
        if (!it) continue;
        this.koreaItems.push(it);
        if (it.qid) {
          const cur = this.koreaSpans.get(it.qid);
          if (!cur) this.koreaSpans.set(it.qid, [it.from, it.to]);
          else { if (it.from < cur[0]) cur[0] = it.from; if (it.to > cur[1]) cur[1] = it.to; }
        }
      }
    }

    this.cards = cards ? cards.byId : new Map(); // id → 카드(합본이 없으면 비어 있다)
    this.alias = cards ? cards.alias : new Map(); // 옛 사건 id → 장소 카드 id
    this.cardRels = cards ? cards.rels : {}; // rel 화면 말
    this.cardTags = cards ? cards.tags : {}; // 태그 정의(시대 기간·색)
    this.descriptions = cards ? cards.descriptions : new Map();
    if (!cards) for (const d of desc.list) if (validDescription(d)) this.descriptions.set(d.qid, d);
    this.events = (cards ? cards.pins : events.list).filter(validEvent);
    this.nature = cards ? cards.nature : []; // 자연 장소 핀(어느 해에나)
    this.eras = eras.list.filter(validEra);
    this.contentSources = { descriptions: desc.source, events: events.source, eras: eras.source };
  }

  // ---- 조각 ----
  chunkIndexOf(year) {
    let lo = 0;
    let hi = this.chunks.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const c = this.chunks[mid];
      if (year < c.from) hi = mid - 1;
      else if (year > c.to) lo = mid + 1;
      else return mid;
    }
    return -1;
  }

  /** @param retry true면 실패했던 조각을 바로 다시 읽는다(자동 재시도) */
  ensureChunk(i, retry = false) {
    if (i < 0 || i >= this.chunks.length) return Promise.resolve(null);
    this.touch(i);
    const hit = this.cache.get(i);
    if (hit && !(hit.status === 'error' && (retry || Date.now() - hit.t > 5000))) return hit.promise; // 실패는 5초 뒤 다시 시도
    const entry = { status: 'loading', ids: new Set(), promise: null, t: Date.now() };
    entry.promise = fetchJSON(`${this.base}${this.chunks[i].file}`).then((fc) => {
      if (this.cache.get(i) !== entry) return entry; // 그새 버려졌거나 다시 읽기 시작함
      if (!fc || !Array.isArray(fc.features)) {
        entry.status = 'error';
        entry.t = Date.now();
        return entry;
      }
      for (const f of fc.features) {
        const it = makeItem(f, false);
        if (!it) continue;
        if (!this.items.has(it.id)) this.items.set(it.id, it); // 같은 id는 처음 것을 그대로 쓴다
        entry.ids.add(it.id);
      }
      entry.status = 'ready';
      this.evict();
      if (this.onChunkLoaded) this.onChunkLoaded(i);
      return entry;
    });
    this.cache.set(i, entry);
    return entry.promise;
  }

  /** 연도가 조각 위쪽 절반이면 다음 조각, 아래쪽이면 이전 조각을 미리 읽는다 */
  preloadNeighbor(year) {
    const i = this.chunkIndexOf(year);
    if (i < 0) return;
    const c = this.chunks[i];
    const upper = yearDiff(c.from, year) > yearDiff(year, c.to);
    const j = upper ? i + 1 : i - 1;
    if (j < 0 || j >= this.chunks.length || this.cache.has(j)) return;
    const run = () => this.ensureChunk(j);
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 1500 });
    else setTimeout(run, 300);
  }

  touch(i) {
    const k = this.lru.indexOf(i);
    if (k >= 0) this.lru.splice(k, 1);
    this.lru.push(i);
  }

  /** 오래 안 쓴 조각부터 버린다. 읽는 중인 조각은 건너뛰되 목록에는 남겨서 다 읽은 뒤에 버릴 수 있게 한다 */
  evict() {
    while (this.lru.length > MAX_CACHED_CHUNKS) {
      const k = this.lru.findIndex((j) => { const e = this.cache.get(j); return !e || e.status !== 'loading'; });
      if (k < 0) break; // 모두 읽는 중: 다음에 다 읽으면 다시 부른다
      const [old] = this.lru.splice(k, 1);
      const entry = this.cache.get(old);
      if (!entry) continue;
      this.cache.delete(old);
      for (const id of entry.ids) {
        let used = false;
        for (const e of this.cache.values()) if (e.ids.has(id)) { used = true; break; }
        if (!used) this.items.delete(id);
      }
    }
  }

  /**
   * 그해 보이는 나라. 조각이 아직 없으면 ready:false.
   * 한국사 오버레이가 우선이고, 같은 QID의 Cliopatria 나라는 빼서 한 번만 칠한다(D18).
   */
  visibleAt(year) {
    const i = this.chunkIndexOf(year);
    const entry = i >= 0 ? this.cache.get(i) : null;
    if (i >= 0 && (!entry || entry.status === 'loading')) return { ready: false, polities: [], relations: [] };
    const korea = this.koreaItems.filter((k) => k.from <= year && year <= k.to);
    const koreaQids = new Set(korea.map((k) => k.qid).filter(Boolean));
    const polities = korea.slice();
    const relations = [];
    if (entry && entry.status === 'ready') {
      for (const id of entry.ids) {
        const it = this.items.get(id);
        if (!it || it.from > year || year > it.to) continue;
        if (it.type === 'RELATION') relations.push(it);
        else if (!(it.qid && koreaQids.has(it.qid))) polities.push(it);
      }
    }
    return { ready: true, failed: !!entry && entry.status === 'error', polities, relations };
  }

  // ---- 이름·설명 ----
  /** 보여도 되는 설명 (reviewed:true, 또는 ?dev=1) */
  descFor(qid) {
    if (!qid) return null;
    const d = this.descriptions.get(qid);
    if (!d) return null;
    return d.reviewed === true || DEV ? d : null;
  }

  /** 이름 순서: 보이는 설명 name_ko → 고침표(QID) → 고침표(영어 이름) → 한국사 name_ko → names.json → 영어 이름 */
  displayName(item) {
    const d = this.descFor(item.qid);
    return resolveName({
      curated: d ? d.name_ko : null,
      qid: item.qid,
      en: item.name,
      koreaName: item.nameKo,
      names: this.names,
      overrides: this.overrides,
      fallback: '이름 모를 나라',
    });
  }

  /** 고침표 이름만: QID → "name:영어" 순. 없으면 null (찾기 결과처럼 따로 이름이 있는 곳에서 쓴다) */
  overrideName(qid, en) {
    if (qid && this.overrides.has(qid)) return this.overrides.get(qid);
    if (typeof en === 'string' && en.trim() && this.overrides.has(`name:${en.trim()}`)) return this.overrides.get(`name:${en.trim()}`);
    return null;
  }

  /** QID(와 영어 이름)만 아는 나라의 이름: 고침표 → names.json. 없으면 null */
  nameForQid(qid, en) {
    const ov = this.overrideName(qid, en);
    if (ov) return ov;
    return qid && typeof this.names[qid] === 'string' && this.names[qid].trim() ? this.names[qid] : null;
  }

  /**
   * 나라 전체 기간 [from, to]. 조각 하나의 from/to는 그 모양이 쓰인 기간일 뿐이라 쓰지 않는다.
   * 한국사 QID 기간 → spans.json(Cliopatria QID 기간) 순. 없으면 null(기간 줄을 숨긴다).
   */
  spanFor(item) {
    if (!item || !item.qid) return null;
    return this.koreaSpans.get(item.qid) || this.spans.get(item.qid) || null;
  }

  /**
   * 영어 이름 → 화면 이름. 보이는 나라 → 보이는 묶음 RELATION "(이름)" → 읽어 둔 모든 항목 순으로 찾는다.
   */
  nameFromEnglish(en, visible) {
    const hit = visible.polities.find((p) => p.name === en);
    if (hit) return this.displayName(hit);
    const byName = this.overrideName(null, en); // 고침표에 영어 이름이 있으면 그것
    if (byName) return byName;
    const rel = visible.relations.find((r) => r.name === `(${en})` && r.qid && this.nameForQid(r.qid));
    if (rel) return this.nameForQid(rel.qid);
    for (const it of this.items.values()) {
      if (it.name === en && it.qid && this.nameForQid(it.qid)) return this.nameForQid(it.qid);
    }
    return en;
  }

  /**
   * "○○의 영향 아래" 한 줄 (최선의 추정, 문서 참고).
   * 1) 설명의 influence_note
   * 2) 누른 자리를 덮는 RELATION (조각 파일에는 MemberOf/Components 칸이 없어 이름으로만 읽는다)
   * 3) 속국·동맹·연합은 누른 나라가 이름에 나오는 당사자일 때만,
   *    묶음 "(British Empire)"은 누른 나라가 묶음보다 작을 때만(넓이 비교) 말한다.
   */
  influenceFor(item, coords, visible) {
    const d = this.descFor(item.qid);
    if (d && typeof d.influence_note === 'string' && d.influence_note.trim()) return d.influence_note.trim();
    if (!visible || !visible.relations.length || !globalThis.d3) return null;
    if (!coords) return null;
    const pt = [coords.lng, coords.lat];
    const cands = visible.relations.filter((r) => bboxContainsPoint(itemBBox(r), pt[0], pt[1]) && d3.geoContains(d3Geometry(r), pt));
    const rank = { subject: 0, alliance: 1, union: 1, group: 2, member: 2 };
    const parsed = cands.map((r) => ({ r, rel: parseRelation(r.name) }))
      .filter((x) => x.rel)
      .sort((a, b) => rank[a.rel.kind] - rank[b.rel.kind]); // 속국 관계를 먼저
    const selfKo = this.displayName(item);
    let selfArea = null;
    for (const { r, rel } of parsed) {
      if (rel.kind === 'member') {
        if (selfArea === null) selfArea = itemArea(item);
        if (selfArea >= itemArea(r)) continue; // 묶음보다 크면 그 안의 나라가 아니다
      }
      // 묶음 RELATION은 자기 QID의 한국어 이름을 먼저 쓴다
      const ko = (en) => (rel.kind === 'member' && en === rel.group && r.qid && this.nameForQid(r.qid, en))
        ? this.nameForQid(r.qid, en)
        : this.nameFromEnglish(en, visible);
      const line = relationLine(rel, item.name, ko, selfKo);
      if (line) return line;
    }
    return null;
  }

  eventsNear(year, half) {
    return this.events.filter((e) => (e.reviewed === true || DEV) && Math.abs(yearDiff(e.year, year)) <= half);
  }

  /** 카드 찾기(옛 id도). 검토 전이면 ?dev=1에서만 */
  cardById(id) {
    const c = this.cards.get(this.alias.get(id) || id);
    return c && (c.reviewed === true || DEV) ? c : null;
  }

  /** 지구본 핀: 그해 근처 사건·장소 + 자연 장소(언제나) */
  pinsNear(year, half) {
    return this.eventsNear(year, half).concat(this.nature.filter((e) => e.reviewed === true || DEV));
  }

  /** 핀 찾기. 장소로 합친 옛 사건 id도 찾아온다 */
  eventById(id) {
    const real = this.alias.get(id) || id;
    return this.events.find((e) => e.id === real) || this.nature.find((e) => e.id === real) || null;
  }
}
