// globe.gl 지구본. polygonsData/pathsData/htmlElementsData는 id 집합이 바뀔 때만 다시 넣는다(D15).
//
// RELATION 점선: globe.gl 폴리곤 테두리는 점선을 못 그린다. 그래서 RELATION은 폴리곤으로 칠하지 않고
// paths 층(pathDashLength/pathDashGap)으로 진짜 점선을 그린다. paths 층의 점선 길이는 '꼭짓점 순번' 기준이라
// 링을 같은 간격(0.5° 고정)으로 다시 찍어서 점선 간격이 고르게 보이도록 한다.
// 짧은 링(둘레 6° 미만)은 0.5°로 찍으면 모양이 뭉개지므로 원래 꼭짓점을 그대로 쓴다(점을 늘리지 않음).
//
// HTML 층(CSS2D) 하나에 사건 핀(kind:'pin')과 나라 이름표(kind:'label')를 함께 넣는다(globe.gl 2.46.2는 HTML 층이 하나뿐).
// 지구 뒤쪽 항목은 globe.gl이 알아서 숨긴다(카메라가 움직일 때마다 isBehindGlobe 검사, 소스로 확인).
// CSS2DRenderer가 매 프레임 바깥 요소의 style.transform·display·zIndex를 덮어쓰므로
// 이름표 숨김은 클래스(.off → display:none)로 하고, 핀은 renderOrder를 높여 이름표보다 위에 둔다.

import { GLOBE, DEV } from './config.js';
import { toyColor, colorKey, rgba, assignToyColors } from './colors.js';
import { d3Geometry, itemBBox, itemArea } from './geo.js';
import { placeGreedy, textWidth, placePinLabels, clusterPoints } from './labels.js';

const RELATION_COLOR = 'rgba(40, 52, 90, 0.85)'; // 밝은 장난감 지구본 위에서 보이도록 진한 남색 점선
// 바다 타일(#3088D2로 구워짐)을 디자인 체계 바다색 #0F1B42로: 재질 색 곱하기(선형 공간 비율)
const SEA_TINT = (() => {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const from = [0x30, 0x88, 0xd2], to = [0x0f, 0x1b, 0x42];
  return from.map((f, i) => lin(to[i]) / lin(f));
})();
const BORDER_COLOR = 'rgba(255, 255, 255, 0.35)'; // 나라 경계: 옅은 흰 선(디자인 체계: 선은 적게)
const SELECT_OUTLINE = 'rgba(255, 255, 255, 1)';
const SELECT_STROKE = 3.2; // 고른 나라 둘레: 굵은 흰 선(paths 층)
const RELATION_STROKE = 2.4; // 굵은 선(1px 선은 나라 색 위에서 안 보였다)
const RESAMPLE_STEP = 0.5; // 도
const SHORT_RING = RESAMPLE_STEP * 12; // 이보다 짧은 링은 다시 찍지 않는다
const PIN_LABELS_MAX = 10; // 이름을 늘 보이는 핀은 이만큼까지(고른 핀 빼고). 자리가 없는 핀은 이름 없이 점만
// 핀·이름표도 지표에 붙인다(바다 덮개 바로 위). 높이 떠 있으면 화면 가장자리에서 실제 자리보다 바깥으로 밀려 보인다
const PIN_ALT = 0.0015;
const LABEL_ALT = 0.0015;
const LABEL_FONT = '600 14px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
const LABEL_FONT_SEL = '700 16px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
const PIN_BOX = 30; // 핀 점 둘레(px): 이름표가 이 자리를 덮지 않게
const PIN_CLUSTER = 34; // 화면에서 이보다 가까운 핀은 숫자 묶음 핀 하나로 보인다(확대하면 저절로 풀린다)
// 핀 이름(.pin-label) 자리: 핀(44px) 위쪽 끝에서 36px 아래 = 점 가운데에서 14px 아래부터. style.css와 맞춘다
const PIN_LABEL_TOP = 14;
const PIN_LABEL_FONT = '600 12.5px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
const PIN_LABEL_FONT_SEL = '700 14px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';

function sameIds(prev, next) {
  if (prev.size !== next.size) return false;
  for (const id of next) if (!prev.has(id)) return false;
  return true;
}

/** 링을 고른 간격으로 다시 찍고 점선 길이를 계산 */
function relationPaths(item) {
  if (item._paths) return item._paths;
  const d3 = globalThis.d3;
  const polys = item.geometry.type === 'Polygon' ? [item.geometry.coordinates] : item.geometry.coordinates;
  const out = [];
  polys.forEach((poly, pi) => poly.forEach((ring, ri) => {
    if (!Array.isArray(ring) || ring.length < 3) return;
    const segs = [];
    let total = 0;
    for (let k = 0; k < ring.length - 1; k++) {
      const len = (d3.geoDistance(ring[k], ring[k + 1]) * 180) / Math.PI;
      segs.push(len);
      total += len;
    }
    if (total <= 0) return;
    const id = `${item.id}#${pi}.${ri}`;
    if (total < SHORT_RING) {
      // 짧은 링: 원래 꼭짓점 그대로. 점선은 꼭짓점 순번 기준이라 대략 8토막으로 나눈다
      out.push({ id, item, pts: ring, dash: 1 / 9, gap: 0.75 / 9, total });
      return;
    }
    const pts = [];
    let seg = 0;
    let segStart = 0;
    for (let t = 0; t < total; t += RESAMPLE_STEP) {
      while (seg < segs.length - 1 && segStart + segs[seg] < t) { segStart += segs[seg]; seg++; }
      const f = segs[seg] > 0 ? (t - segStart) / segs[seg] : 0;
      pts.push(d3.geoInterpolate(ring[seg], ring[seg + 1])(Math.min(1, Math.max(0, f))));
    }
    pts.push(pts[0]);
    out.push({ id, item, pts, total, resampled: true });
  }));
  item._paths = out;
  return out;
}

/**
 * @param opts 세계 명소 지구본(?view=places)용: { cluster: 묶는 거리(px), pinBox: 핀 자리(px), labelsMax: 늘 보이는 핀 이름 수 }.
 *   없으면 보통 지구본 값 그대로.
 */
export function createGlobe(container, handlers, opts = {}) {
  const clusterPx = opts.cluster || PIN_CLUSTER;
  const pinBox = opts.pinBox || PIN_BOX;
  const labelsMax = opts.labelsMax || PIN_LABELS_MAX;
  const Globe = globalThis.Globe;
  if (!Globe) throw new Error('globe.gl을 불러오지 못했어요');

  let selectedId = null;
  let polyIds = new Set();
  let pathIds = new Set();
  let pinIds = new Set();
  const pins = new Map(); // 사건 id → { kind:'pin', id, lat, lng, alt, el } (같은 객체를 계속 쓴다)
  let pinList = [];
  const labelObjs = new Map(); // 나라 id → { kind:'label', id, lat, lng, alt, el, text, w } (같은 객체를 계속 쓴다)
  let labelList = [];
  let layoutTimer = 0;

  const lift = (c, f) => ({ r: Math.round(c.r + (255 - c.r) * f), g: Math.round(c.g + (255 - c.g) * f), b: Math.round(c.b + (255 - c.b) * f) });
  const capColor = (it) => {
    const c = toyColor(colorKey(it));
    return it.id === selectedId ? rgba(lift(c, 0.22), GLOBE.selectedCapAlpha) : rgba(c, GLOBE.capAlpha);
  };
  const strokeColor = () => BORDER_COLOR;
  // 점선 길이: 고도에 맞춰 바꾼다(화면에서 길이가 거의 같게). globe.gl 점선은 경로 길이에 대한 비율이고,
  // 다시 찍은 링은 점 간격이 고르므로 비율 = 토막 길이(도) / 링 길이(도).
  let dashDeg = 1.1;
  const dashLen = (p) => (p.resampled ? Math.min(dashDeg, p.total / 18) / p.total : p.dash);
  const dashGap = (p) => (p.resampled ? (Math.min(dashDeg, p.total / 18) * 0.75) / p.total : p.gap);
  function updateDash(pov) {
    const raw = Math.max(0.02, Math.min(1.1, pov.altitude * GLOBE.dashPerAltitude));
    const q = Math.pow(2, Math.round(Math.log2(raw) * 2) / 2); // √2 단계로만 바꾼다(매 움직임마다 다시 그리지 않게)
    if (q === dashDeg) return;
    dashDeg = q;
    g.pathDashLength((p) => dashLen(p)).pathDashGap((p) => dashGap(p)); // 새 함수 → 다시 계산
  }
  const altitude = (it) => (it.id === selectedId ? GLOBE.selectedAltitude : it.korea ? GLOBE.koreaAltitude : GLOBE.polityAltitude);

  const dpr = Math.min(2, window.devicePixelRatio || 1); // D22
  const g = new Globe(container, {
    animateIn: false,
    waitForGlobeReady: false,
    // 레티나(배율 2)에서는 계단이 거의 안 보이므로 안티앨리어싱을 꺼서 채우기 부담을 줄인다
    rendererConfig: { antialias: dpr < 2, alpha: true, powerPreference: 'default' },
  });
  g.renderer().setPixelRatio(dpr);

  g.backgroundColor('rgba(0,0,0,0)')
    .showAtmosphere(true)
    .atmosphereColor('#9CC8FF') // 디자인 체계: 남색 밤하늘 위 지구 둘레 림라이트
    .atmosphereAltitude(0.12)
    // 나라(POLITY)
    .polygonsTransitionDuration(0)
    // globe.gl도 d3처럼 바깥 고리 = 시계 방향으로 읽는다. RFC 7946(반시계) 그대로 넣으면
    // "지구 전체 - 그 나라"가 칠해지므로 d3용 사본을 쓴다.
    .polygonGeoJsonGeometry((it) => d3Geometry(it))
    .polygonCapColor(capColor)
    .polygonSideColor(() => null) // 옆면 없음: 낮은 고도라 필요 없고 가볍다
    .polygonStrokeColor(strokeColor)
    .polygonAltitude(altitude)
    // 면 삼각형 간격(도). 10°로 거칠게 하면 큰 나라(원나라 등)에서 평평한 삼각형이 지구 표면 아래로
    // 파고들어 지형이 둥근 무늬로 비친다(늘어짐 ≈ R·θ²/8). 5°면 늘어짐이 고도보다 충분히 작다.
    .polygonCapCurvatureResolution(GLOBE.capCurvatureDeg)
    .polygonLabel(() => '') // 기본 툴팁(HTML 문자열)을 쓰지 않는다
    // 탭 판정은 아래 직접 처리한다(globe.gl의 클릭은 빠른 탭을 끌기로 오인하거나 hover가 늦어 빈 바다로 올 때가 있음)
    // RELATION 점선
    .pathsData([])
    .pathPoints('pts')
    .pathPointLat((p) => p[1])
    .pathPointLng((p) => p[0])
    .pathResolution(2)
    .pathStroke((p) => (p.sel ? SELECT_STROKE : RELATION_STROKE))
    .pathColor((p) => (p.sel ? SELECT_OUTLINE : RELATION_COLOR))
    .pathPointAlt((pt) => (pt.length > 2 ? pt[2] : GLOBE.relationAltitude)) // 고른 나라 둘레 점은 [경도, 위도, 고도]
    .pathDashLength(dashLen)
    .pathDashGap(dashGap)
    .pathTransitionDuration(0)
    .pathLabel(() => '')
    // 사건 핀 + 나라 이름표 (한 층)
    .htmlElementsData([])
    .htmlElement('el')
    .htmlAltitude('alt')
    .htmlTransitionDuration(0)
    // 매 프레임(50ms마다) hover 광선 검사를 끈다. 탭은 아래에서 직접 판정한다.
    // toGlobeCoords는 이 설정과 상관없이 그때그때 광선을 쏴서 구한다(three-render-objects
    // intersectingObjects는 enablePointerInteraction을 보지 않음 — globe.gl 2.46.2 소스로 확인).
    // 사건 핀은 CSS2D 층의 HTML 버튼이라 이 설정과 상관없이 눌린다.
    .enablePointerInteraction(false);

  // ---- 장난감 지구본 겉모습: 반짝임 없는 무광 + 고르게 밝은 빛 ----
  // 기본 빛(회색 주변광 + 북극 위 방향광)은 남쪽이 어둡고 북쪽이 하얗게 날아간다.
  // 흰 주변광을 주로 쓰고, 약한 방향광을 카메라 쪽에 두어 가운데가 살짝 밝은 둥근 느낌만 남긴다.
  // 방향광 자리는 카메라가 움직일 때(onZoom)만 옮긴다(매 프레임 일 없음).
  const mat = g.globeMaterial();
  if (mat) {
    if ('shininess' in mat) mat.shininess = 0;
    if (mat.specular && mat.specular.set) mat.specular.set(0x000000);
  }
  let keyLight = null;
  {
    const [amb, dir] = g.lights();
    if (amb && dir && amb.color && dir.position) {
      amb.color.set(0xffffff);
      amb.intensity = Math.PI * 0.78;
      dir.intensity = Math.PI * 0.24;
      keyLight = dir;
    }
  }
  const aimLight = () => { if (keyLight) keyLight.position.copy(g.camera().position); };
  aimLight();

  if (DEV) globalThis.__hgGlobe = g; // 개발용(?dev=1): 콘솔에서 지구본 상태 보기

  // ---- 탭 직접 판정: 거의 안 움직이고(8px) 짧게(600ms) 닿았다 떨어지면 탭 → 그 자리의 위경도로 넘긴다 ----
  const TAP_MOVE_PX = 8;
  const TAP_MS = 600;
  let down = null;
  container.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) { down = null; return; } // 두 손가락(확대)은 탭이 아니다
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });
  container.addEventListener('pointermove', (e) => {
    if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_MOVE_PX) down = null;
  });
  container.addEventListener('pointercancel', () => { down = null; });
  container.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    if (!d || e.pointerId !== d.id || performance.now() - d.t > TAP_MS) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_MOVE_PX) return;
    const hit = pinAt(e.clientX, e.clientY);
    if (hit) { tapPin(hit.id, hit.el); return; }
    const r = container.getBoundingClientRect();
    const coords = g.toGlobeCoords(e.clientX - r.left, e.clientY - r.top);
    // 지구 밖(우주)을 누르면 coords가 없다. 작은 나라 고르기를 돕도록 화면 자리도 함께 넘긴다
    handlers.onTap(coords, { x: e.clientX - r.left, y: e.clientY - r.top });
  });

  const controls = g.controls();
  controls.minDistance = g.getGlobeRadius() * 1.12;
  controls.maxDistance = g.getGlobeRadius() * 5;

  /** 나라·점선 목록(id 집합)이 지금 지구본과 다른가: 다를 때만 무거운 다시 그리기가 일어난다 */
  function needsFeatures(polities, relations) {
    if (polities.length !== polyIds.size || relations.length !== pathIds.size) return true;
    for (const p of polities) if (!polyIds.has(p.id)) return true;
    for (const r of relations) if (!pathIds.has(r.id)) return true;
    return false;
  }

  const colorGeo = {
    bbox: itemBBox,
    area: itemArea,
    contains: (item, pt) => globalThis.d3.geoContains(d3Geometry(item), pt),
  };
  let polyList = [];
  let relationList = [];
  let outline = []; // 고른 나라 둘레(굵은 흰 선)

  /** 고른 나라 둘레 선: 원래 꼭짓점 그대로 한 줄(점선 아님) */
  function outlineOf(item) {
    if (!item) return [];
    if (item._outline) return item._outline;
    const polys = item.geometry.type === 'Polygon' ? [item.geometry.coordinates] : item.geometry.coordinates;
    const out = [];
    polys.forEach((poly, pi) => {
      const ring = poly[0];
      if (!Array.isArray(ring) || ring.length < 3) return;
      const alt = GLOBE.selectedOutlineAltitude;
      out.push({ id: `sel:${item.id}#${pi}`, sel: true, pts: ring.map((c) => [c[0], c[1], alt]), dash: 1, gap: 0 });
    });
    item._outline = out;
    return out;
  }

  function pushPaths() {
    g.pathsData(relationList.concat(outline));
  }

  function setFeatures(polities, relations) {
    const nextPoly = new Set(polities.map((p) => p.id));
    if (!sameIds(polyIds, nextPoly)) {
      polyIds = nextPoly;
      polyList = polities;
      // 이웃끼리 같은 색이 되지 않게 색을 먼저 고른 뒤 넣는다(목록이 바뀔 때만)
      try { assignToyColors(polities, colorGeo); } catch (e) { if (DEV) console.warn('[globe] 색 고르기 실패', e); }
      g.polygonsData(polities);
      g.polygonCapColor(capColor); // 같은 나라 객체가 남아 있어도 새 색이 들게
      // 고른 나라가 빠지면 selectedId도 비운다: 다시 나타나 같은 id로 고를 때 테두리가 돌아오게
      if (selectedId && !nextPoly.has(selectedId)) { selectedId = null; if (outline.length) { outline = []; pushPaths(); } }
    }
    const nextPath = new Set(relations.map((r) => r.id));
    if (!sameIds(pathIds, nextPath)) {
      pathIds = nextPath;
      relationList = relations.flatMap(relationPaths);
      pushPaths();
    }
  }

  /** 화면 자리(clientX/Y) 가까이(손가락 폭)의 보이는 핀. 묶음에 숨은 핀은 빼고, 고른 핀·가까운 핀 먼저 */
  const PIN_HIT = 24;
  function pinAt(cx, cy) {
    let best = null;
    for (const pin of pins.values()) {
      const el = pin.el;
      if (!el.isConnected || el.classList.contains('in-cluster')) continue;
      const dot = el.querySelector('.pin-dot');
      const r = (dot || el).getBoundingClientRect();
      if (!r.width) continue; // 지구 뒤로 넘어가 숨은 핀
      if (el.style.display === 'none' || getComputedStyle(el).visibility === 'hidden') continue;
      const d = Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2));
      const reach = Math.max(PIN_HIT, r.width / 2 + 6);
      if (d <= reach && (!best || d < best.d)) best = { id: pin.id, el, d };
    }
    return best;
  }
  function tapPin(id, el) {
    const pin = pins.get(id);
    // 묶음 머리 핀이면 묶음 전체를 알린다(main.js가 목록으로 펼친다)
    if (pin && pin.group && pin.group.length > 1 && handlers.onClusterTap) {
      const dot = el.querySelector('.pin-dot') || el;
      const r = dot.getBoundingClientRect();
      handlers.onClusterTap(pin.group.slice(), { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    } else handlers.onEventTap(id);
  }

  function makePin(ev) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'pin k-' + (ev.kind || 'event');
    el.setAttribute('aria-label', ev.name_ko);
    const dot = document.createElement('span');
    dot.className = 'pin-dot';
    if (ev.sticker) {
      // 세계 명소: 점 대신 장난감 모형 그림. 지구 뒤로 넘어가 숨은(display:none) 그림은 lazy라 받지 않는다
      el.classList.add('has-sticker');
      const img = document.createElement('img');
      img.className = 'pin-sticker';
      // 작은 그림(128px, tools/sticker_thumbs.py)을 먼저 쓴다: 원본 480px 수십 장은 오래된 iPad에 무겁다. 없으면 원본
      const small = ev.sticker.replace('/landmarks/cand/', '/landmarks/sticker-128/');
      img.src = small;
      if (small !== ev.sticker) img.addEventListener('error', () => { img.src = ev.sticker; }, { once: true });
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.draggable = false;
      dot.appendChild(img);
    }
    const label = document.createElement('span');
    label.className = 'pin-label';
    label.textContent = ev.name_ko;
    // 묶음 핀일 때 숫자(layoutLabels가 채운다)
    const count = document.createElement('span');
    count.className = 'pin-count';
    dot.appendChild(count);
    el.append(dot, label);
    // 손가락은 핀에 걸리지 않고 지구본(캔버스)으로 바로 간다: 두 손가락 확대 중에 핀이 눌리지 않게.
    // 핀 누르기는 아래 탭 처리(한 손가락, 거의 안 움직임)에서 화면 자리로 찾는다. 키보드(Enter)는 click으로.
    el.style.pointerEvents = 'none';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      tapPin(ev.id, el);
    });
    return el;
  }

  /** HTML 층에 핀 + 이름표를 다시 넣는다(목록이 바뀔 때만 부른다). 겹침 검사는 조금 뒤에 한 번 */
  function pushHtml() {
    g.htmlElementsData(pinList.concat(labelList));
    scheduleLayout(40); // globe.gl이 다음 틱에 CSS2D 객체를 만든 뒤
  }

  // 핀 진하기(ev.fade 0~1): 그해에 가까운 사건일수록 진하게, 보이는 범위 끝으로 갈수록 흐리게(뚝 생기고 사라지지 않게)
  function applyFade(events) {
    for (const ev of events) {
      const pin = pins.get(ev.id);
      if (!pin) continue;
      const f = Number.isFinite(ev.fade) ? ev.fade : 1;
      pin.el.style.opacity = f >= 0.999 ? '' : String(Math.max(0.35, f).toFixed(2));
    }
  }

  function setEvents(events) {
    const next = new Set(events.map((e) => e.id));
    if (sameIds(pinIds, next)) { applyFade(events); return; }
    pinIds = next;
    // 이름을 보일지·어디에 둘지는 layoutLabels가 겹침을 보고 정한다
    pinList = events.map((ev) => {
      let pin = pins.get(ev.id);
      if (!pin) { pin = { kind: 'pin', id: ev.id, name: ev.name_ko, sticker: !!ev.sticker, lat: ev.lat, lng: ev.lng, alt: PIN_ALT, el: makePin(ev) }; pins.set(ev.id, pin); }
      pin.lat = ev.lat;
      pin.lng = ev.lng;
      return pin;
    });
    applyFade(events);
    pushHtml();
  }

  // ---- 나라 이름표 ----
  function makeLabel() {
    const el = document.createElement('div');
    el.className = 'glabel off'; // 겹침 검사 전에는 숨겨 둔다(잠깐 겹쳐 보이지 않게)
    el.setAttribute('aria-hidden', 'true'); // 화면 읽기는 패널이 맡는다
    const t = document.createElement('span');
    t.className = 'glabel-text';
    el.appendChild(t);
    return el;
  }

  /**
   * 이름표 목록 바꾸기. list: [{ id, lat, lng, text, selected, korea }] (앞 순서일수록 먼저 놓는다)
   * 같은 id면 같은 요소를 다시 쓴다. id 집합이 같으면 층을 다시 넣지 않고 글·클래스·겹침만 고친다.
   */
  function setLabels(list) {
    const prev = new Set(labelList.map((l) => l.id));
    const next = [];
    for (const it of list) {
      let o = labelObjs.get(it.id);
      if (!o) {
        o = { kind: 'label', id: it.id, lat: it.lat, lng: it.lng, alt: LABEL_ALT, el: makeLabel(), text: '', sel: null, w: 0 };
        labelObjs.set(it.id, o);
      }
      if (o.text !== it.text || o.sel !== !!it.selected) {
        o.text = it.text;
        o.sel = !!it.selected;
        o.el.firstChild.textContent = it.text;
        o.w = textWidth(it.text, o.sel ? LABEL_FONT_SEL : LABEL_FONT, o.sel ? 16 : 14);
      }
      o.el.classList.toggle('selected', !!it.selected);
      o.el.classList.toggle('korea', !!it.korea);
      next.push(o);
    }
    // 오래 안 쓰는 요소는 버린다(메모리)
    if (labelObjs.size > 400) {
      const keep = new Set(next.map((o) => o.id));
      for (const id of labelObjs.keys()) if (!keep.has(id)) labelObjs.delete(id);
    }
    labelList = next;
    if (sameIds(prev, new Set(next.map((o) => o.id)))) scheduleLayout(0);
    else pushHtml();
  }

  function scheduleLayout(ms) {
    clearTimeout(layoutTimer);
    layoutTimer = setTimeout(layoutLabels, ms);
  }

  /** 겹침 검사: 핀 자리를 먼저 막고, 이름표를 앞 순서부터 놓는다. 겹치거나 지구 뒤면 .off */
  function layoutLabels() {
    layoutTimer = 0;
    const pov = g.pointOfView();
    const center = [pov.lng, pov.lat];
    const horizon = Math.acos(1 / (1 + pov.altitude));
    const d3 = globalThis.d3;
    const front = (o) => d3.geoDistance([o.lng, o.lat], center) < horizon;
    // 1) 핀 이름표: 고른 핀 → 나머지 순서로, 점·다른 이름표와 겹치지 않는 자리(가까이 → 옆으로 빼고 선)
    const rect = container.getBoundingClientRect();
    const bounds = { w: rect.width, h: rect.height };
    const shown = [];
    for (const pin of pinList) {
      const obj = pin.__threeObjHtml; // globe.gl이 데이터에 붙여 둔 CSS2D 객체: 핀을 이름표 위로
      if (obj) obj.renderOrder = 1;
      if (!front(pin)) { setPinLabel(pin, null); continue; }
      const p = g.getScreenCoords(pin.lat, pin.lng, PIN_ALT);
      shown.push({ pin, x: p.x, y: p.y, sel: pin.el.classList.contains('selected') });
    }
    // 가까운 핀은 묶음 핀 하나로: 머리(고른 핀이 있으면 그것, 없으면 첫 핀)를 묶음 가운데로 옮기고 숫자를 단다.
    // 나머지 핀은 숨긴다. 이름표는 혼자 선 핀과 고른 핀에만 붙인다(긴 연결선 없음).
    const heads = [];
    for (const g0 of clusterPoints(shown, clusterPx)) {
      const members = g0.map((i) => shown[i]);
      const head = members.find((o) => o.sel) || members[0];
      const cx = members.reduce((a, o) => a + o.x, 0) / members.length;
      const cy = members.reduce((a, o) => a + o.y, 0) / members.length;
      for (const o of members) {
        if (o === head) continue;
        o.pin.group = null;
        setPinCluster(o.pin, 'hidden');
        setPinLabel(o.pin, null);
      }
      if (members.length > 1) {
        head.pin.group = members.map((o) => o.pin.id);
        head.px = Math.round(cx - head.x); head.py = Math.round(cy - head.y);
        setPinCluster(head.pin, 'head', members.length, head.px, head.py);
        head.x = cx; head.y = cy;
        head.n = members.length;
      } else {
        head.pin.group = null;
        head.px = 0; head.py = 0;
        setPinCluster(head.pin, null);
      }
      heads.push(head);
    }
    // 고른 핀 → 화면 가운데 가까운 핀 순서로 이름 자리를 준다(보고 있는 곳이 먼저)
    const focus = { x: bounds.w / 2, y: bounds.h / 2 };
    const dist = (o) => Math.hypot(o.x - focus.x, o.y - focus.y);
    const order = heads.slice().sort((a, b) => (b.sel - a.sel) || (dist(a) - dist(b)));
    let budget = labelsMax;
    const want = order.map((o) => {
      if (o.n > 1 && !o.sel) return null; // 묶음은 숫자만
      if (o.pin.sticker && !o.sel) return null; // 스티커는 그림이 이름 대신
      if (!o.sel && budget <= 0) return null;
      const text = o.n > 1 ? `${o.pin.name} 외 ${o.n - 1}` : o.pin.name || '';
      o.pin.el.querySelector('.pin-label').textContent = text;
      const size = o.sel ? 14 : 12.5;
      const w = textWidth(text, o.sel ? PIN_LABEL_FONT_SEL : PIN_LABEL_FONT, size) + (o.sel ? 18 : 14);
      const h = o.sel ? 22 : 19;
      o.w = w; o.h = h;
      if (!o.sel) budget--;
      return { x: o.x, y: o.y, w, h, force: o.sel };
    });
    const spots = placePinLabels(want, heads, pinBox, bounds);
    const obstacles = heads.map((o) => ({ x: o.x, y: o.y, w: pinBox, h: pinBox }));
    order.forEach((o, i) => {
      const at = spots[i];
      setPinLabel(o.pin, at, o.px, o.py);
      if (at) obstacles.push({ x: o.x + at.dx, y: o.y + at.dy, w: o.w, h: o.h });
    });
    const boxes = labelList.map((o) => {
      if (!front(o)) return null;
      const p = g.getScreenCoords(o.lat, o.lng, LABEL_ALT);
      return { x: p.x, y: p.y, w: o.w + 6, h: o.sel ? 22 : 19, force: o.sel };
    });
    const kept = placeGreedy(boxes, obstacles);
    labelList.forEach((o, i) => o.el.classList.toggle('off', !kept.has(i)));
  }

  /** 핀 이름표 자리 쓰기. at이 null이면 이름을 숨긴다(고른 핀은 CSS가 늘 보인다) */
  function setPinLabel(pin, at, px = 0, py = 0) {
    const el = pin.el;
    el.classList.toggle('labeled', !!at);
    if (!at) return;
    el.style.setProperty('--lx', `${Math.round(px + at.dx)}px`);
    el.style.setProperty('--ly', `${Math.round(py + at.dy)}px`);
  }

  /** 묶음 표시: 'head'면 점을 묶음 가운데(--px, --py)로 옮기고 숫자, 'hidden'이면 숨김, null이면 보통 핀 */
  function setPinCluster(pin, role, n = 0, px = 0, py = 0) {
    const el = pin.el;
    el.classList.toggle('cluster', role === 'head');
    el.classList.toggle('in-cluster', role === 'hidden');
    el.style.setProperty('--px', `${role === 'head' ? px : 0}px`);
    el.style.setProperty('--py', `${role === 'head' ? py : 0}px`);
    const c = el.querySelector('.pin-count');
    if (c) c.textContent = role === 'head' ? String(n) : '';
    el.setAttribute('aria-label', role === 'head' ? `${pin.name} 등 ${n}개 모음` : pin.name);
    if (role !== 'head') el.querySelector('.pin-label').textContent = pin.name;
  }

  function setSelected(id) {
    if (id === selectedId) return;
    selectedId = id;
    // 접근자를 다시 넣으면 색·고도만 갱신된다(모양은 그대로 재사용)
    g.polygonCapColor(capColor).polygonStrokeColor(strokeColor).polygonAltitude(altitude);
    const item = id ? polyList.find((p) => p.id === id) : null;
    const next = outlineOf(item);
    if (next !== outline && (next.length || outline.length)) { outline = next; pushPaths(); }
  }

  function setSelectedEvent(id) {
    for (const [eid, pin] of pins) pin.el.classList.toggle('selected', eid === id);
    if (pinList.length) scheduleLayout(0); // 고른 핀을 묶음에서 꺼내고 이름 자리를 다시 고른다
  }

  /** 바탕 그림 한 장(세계 명소: 장난감 지형 그림). url이 없으면 바다색 구 + 위경도 선 */
  function setTexture(url) {
    g.globeImageUrl(url || null);
    if (url) return;
    const m = g.globeMaterial();
    if (m && m.color) m.color.set(GLOBE.fallbackColor);
    g.showGraticules(true);
  }

  // ---- 바다 덮개 타일 ----
  // globe.gl 2.46.2 타일 엔진: 카메라 고도로 단계를 고르고(8/2^i ≤ 고도), 웹 메르카토르 z/x/y를 읽는다.
  // 타일은 바다만 불투명하고 땅은 투명하다(tools/build_tiles.py). 타일 층 전체를 나라 면보다 위(GLOBE.seaMaskAltitude)로
  // 띄워서, 바다로 삐져나온 나라 면을 가리고 해안선을 타일이 그리게 한다. 투명한 땅 자리는 alphaTest로 버려서
  // 깊이도 안 쓰므로 아래 나라 면이 그대로 보인다.
  // 타일을 켜면 globe.gl이 바탕 구(globeImageUrl)를 숨긴다. 대신 타일 엔진 안의 검은 안쪽 구에
  // 바탕 구 재질(두 색 밑바탕 그림)을 입혀서, 나라가 없는 땅과 타일이 오기 전 자리에 보이게 한다(소스로 확인).
  let tileEngine = null;
  let tilesAdded = 0;
  let lastTileAt = 0;
  /**
   * 처음 보이는 바다 타일이 다 붙을 때까지 기다린다(2026-12-09: 시작 그림이 걷힌 뒤 타일이 조각조각 올라오던 것).
   * 새 타일이 quietMs 동안 안 오면 끝, 아무리 늦어도 maxMs에 끝(느린 망에서도 시작은 한다).
   */
  function tilesSettled(quietMs = 350, maxMs = 4000) {
    const t0 = performance.now();
    return new Promise((resolve) => {
      const tick = () => {
        const now = performance.now();
        if (now - t0 >= maxMs || (tilesAdded > 0 && now - lastTileAt >= quietMs)) { resolve(); return; }
        setTimeout(tick, 100);
      };
      tick();
    });
  }
  function findTileEngine() {
    if (tileEngine) return tileEngine;
    g.scene().traverse((o) => { if (!tileEngine && 'thresholds' in o && 'tileUrl' in o && o.isGroup) tileEngine = o; });
    return tileEngine;
  }
  function setTiles(t, version) {
    g.globeImageUrl(version(t.base)); // 밑바탕 그림 → 바탕 구 재질(globeMaterial)에 읽힌다
    g.globeTileEngineUrl((x, y, l) => version(`${t.dir}${l}/${x}/${y}.webp`))
      .globeTileEngineMaxLevel(t.maxLevel);
    const eng = findTileEngine();
    if (!eng) { if (DEV) console.warn('[globe] 타일 엔진을 못 찾음'); return; }
    const back = eng.children.find((o) => o.isMesh && o.material && o.material.isMeshBasicMaterial);
    if (back) {
      back.material = g.globeMaterial();
      back.rotation.y = -Math.PI / 2; // 바탕 구와 같은 방향(본초 자오선이 Z축)
      // 안쪽 구는 지표보다 조금 아래(0.995R)에 둔다. 지표에 붙이면 큰 나라 면의 평평한 삼각형이 그 아래로 파고들어
      // 땅색 얼룩이 보인다. 밑바탕은 해안 근처가 넓게 땅색이고 바다는 덮개가 그리므로, 낮아서 생기는 어긋남은 안 보인다.
      back.scale.setScalar(0.995 / (0.99 * (1 + GLOBE.seaMaskAltitude)));
    }
    eng.scale.setScalar(1 + GLOBE.seaMaskAltitude);
    g.globeCurvatureResolution(GLOBE.tileCurvatureDeg); // 타일이 곡면을 따라 휘는 간격(기본 4°는 늘어짐이 나라 면 높이만큼 커서)
    // 타일 엔진은 그림을 다 읽은 타일을 add()로 붙인다: 그때 재질을 '땅은 버리기'로 바꾼다
    const seaColorProto = (g.lights().find((l) => l && l.color) || {}).color || null;
    const add = eng.add.bind(eng);
    eng.add = (...objs) => {
      tilesAdded += objs.length;
      lastTileAt = performance.now();
      for (const o of objs) {
        const m = o && o !== back && o.material;
        if (m && m.map) {
          m.alphaTest = 0.5; m.transparent = false; m.needsUpdate = true;
          // 타일 바다 #3088D2 → 디자인 체계 바다 #0F1B42. 엔진이 타일 재질 color를 null로 비우므로(지구본 재질도 null)
          // 빛의 Color를 복제해 새로 만든다. 모든 단계의 타일이 여기로 오므로 확대해도 바다색이 같다.
          if (!m.color && seaColorProto) m.color = seaColorProto.clone();
          if (m.color) m.color.setRGB(SEA_TINT[0], SEA_TINT[1], SEA_TINT[2]);
          // 확대하면 엔진은 아래 단계 타일을 depthWrite=false로 뒤에 남긴다. 덮개에서는 그 거친 바다가
          // 고운 타일의 투명한 땅 자리로 비쳐 보이므로, 뒤로 밀린 타일은 아예 그리지 않는다.
          let dw = m.depthWrite;
          Object.defineProperty(m, 'depthWrite', { get: () => dw, set: (v) => { dw = v; m.visible = v !== false; }, configurable: true });
        }
      }
      return add(...objs);
    };
  }
  // 쌓인 타일 비우기: 돌리는 동안에 비우면 모든 타일이 한꺼번에 사라졌다 다시 와서 깜빡인다.
  // 그래서 손을 떼고 잠시 뒤(움직임이 없을 때)에만, 많이 쌓였을 때만 비운다.
  let trimTimer = 0;
  function trimTiles() {
    clearTimeout(trimTimer);
    trimTimer = setTimeout(() => {
      const eng = findTileEngine();
      if (eng && eng.children.length > GLOBE.maxTileMeshes + 1) g.globeTileEngineClearCache();
    }, 2500);
  }

  // 카메라 가까운 면(near): globe.gl은 0.05로 고정한다. 멀리서 보면 깊이 정밀도가 모자라
  // 나라 면(0.0006R)과 바다 덮개(0.0013R) 사이가 0.07 단위인데 깊이 칸은 약 0.15 단위라 둘이 번갈아 보이며 깜빡였다.
  // 카메라와 지표 사이 거리에 맞춰 near를 키워 정밀도를 되찾는다(가까이 가면 다시 작아진다).
  function fitNear() {
    const cam = g.camera();
    const R = g.getGlobeRadius();
    const near = Math.max(0.05, (cam.position.length() - R) * 0.3);
    if (Math.abs(cam.near - near) / cam.near < 0.05) return;
    cam.near = near;
    cam.updateProjectionMatrix();
  }

  // 세로로 긴 칸: 지구본 크기는 칸 높이를 따르므로(세로 시야각), 폭보다 많이 높으면 시야각을 넓혀
  // 지구본이 폭에 맞는 크기로 보이게 한다(옆 창이 위에 떠서 열리므로 칸은 화면 아래까지 길다)
  let baseFov = 0;
  function resize(w, h, offsetX, offsetY = 0) {
    g.width(w).height(h).globeOffset([offsetX, offsetY]);
    const cam = g.camera();
    if (!baseFov) baseFov = cam.fov;
    const ref = Math.min(h, w * 1.0);
    const fov = 2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) * (h / ref)) * (180 / Math.PI);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  // 카메라 움직임 알림: globe.gl onZoom은 하나만 받으므로 여기서 나눠 준다
  const zoomFns = [];
  const emitZoom = (pov) => { aimLight(); fitNear(); trimTiles(); updateDash(pov); for (const fn of zoomFns) fn(pov); };
  g.onZoom(emitZoom);
  let flyTimer = 0;

  function flyTo(pov, ms = GLOBE.cameraMs) {
    // 날아가는 동안에는 onZoom이 없다: 가까이 갈 곳에 맞춰 near를 미리 줄여 둔다(지표가 잘리지 않게)
    if (pov && Number.isFinite(pov.altitude)) {
      const cam = g.camera();
      const near = Math.max(0.05, pov.altitude * g.getGlobeRadius() * 0.3);
      if (near < cam.near) { cam.near = near; cam.updateProjectionMatrix(); }
    }
    g.pointOfView(pov, ms);
    aimLight();
    // 프로그램으로 옮길 때는 onZoom이 오지 않는다: 다 옮긴 뒤 한 번 알린다(이름표 다시 고르기 등)
    clearTimeout(flyTimer);
    flyTimer = setTimeout(() => emitZoom(g.pointOfView()), ms + 60);
  }

  return {
    setFeatures, needsFeatures, setEvents, setLabels, setSelected, setSelectedEvent, setTexture, setTiles, tilesSettled, resize, flyTo,
    pointOfView: () => g.pointOfView(),
    /** 경도·위도 → 지구본 칸 안 화면 좌표 {x, y} */
    screenOf: (lat, lng) => g.getScreenCoords(lat, lng, 0),
    onZoom: (fn) => { zoomFns.push(fn); },
    canvas: () => g.renderer().domElement,
    pause: () => g.pauseAnimation(),
    resume: () => g.resumeAnimation(),
  };
}
