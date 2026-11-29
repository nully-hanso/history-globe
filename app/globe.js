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
import { colorFor, colorKey, rgba, strokeOf } from './colors.js';
import { d3Geometry } from './geo.js';
import { placeGreedy, textWidth } from './labels.js';
import { LANDMARKS, threeFrom } from './landmarks3d.js';

const RELATION_COLOR = 'rgba(255, 245, 220, 0.95)';
const RELATION_STROKE = 2.4; // 굵은 선(1px 선은 나라 색 위에서 안 보였다)
const RESAMPLE_STEP = 0.5; // 도
const SHORT_RING = RESAMPLE_STEP * 12; // 이보다 짧은 링은 다시 찍지 않는다
const PIN_LABELS_MAX = 6; // 핀이 이만큼 이하일 때만 이름을 늘 보인다
const PIN_ALT = 0.012;
const LABEL_ALT = 0.01;
const LABEL_FONT = '600 14px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
const LABEL_FONT_SEL = '700 16px "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
const PIN_BOX = 30; // 핀 점 둘레(px): 이름표가 이 자리를 덮지 않게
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
      out.push({ id, item, pts: ring, dash: 1 / 9, gap: 0.75 / 9 });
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
    const dashDeg = Math.min(1.1, total / 18);
    out.push({ id, item, pts, dash: dashDeg / total, gap: (dashDeg * 0.75) / total });
  }));
  item._paths = out;
  return out;
}

export function createGlobe(container, handlers) {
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

  const capColor = (it) => {
    const c = colorFor(colorKey(it));
    return rgba(c, it.id === selectedId ? GLOBE.selectedCapAlpha : GLOBE.capAlpha);
  };
  const strokeColor = (it) => (it.id === selectedId ? 'rgba(255, 255, 255, 0.95)' : strokeOf(colorFor(colorKey(it)), 0.75));
  const altitude = (it) => (it.id === selectedId ? GLOBE.selectedAltitude : it.korea ? GLOBE.koreaAltitude : GLOBE.polityAltitude);

  const dpr = Math.min(2, window.devicePixelRatio || 1); // D22
  const g = new Globe(container, {
    animateIn: false,
    waitForGlobeReady: false,
    // 레티나(배율 2)에서는 계단이 거의 안 보이므로 안티앨리어싱을 꺼서 채우기 부담을 줄인다
    rendererConfig: { antialias: dpr < 2, alpha: true, powerPreference: 'default' },
  });
  g.renderer().setPixelRatio(dpr);
  if (DEV) window.__hgGlobe = g; // 개발용 살펴보기

  g.backgroundColor('rgba(0,0,0,0)')
    .showAtmosphere(true)
    .atmosphereColor('#8cc2ff')
    .atmosphereAltitude(0.17)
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
    .pathPointAlt(GLOBE.relationAltitude)
    .pathResolution(2)
    .pathStroke(RELATION_STROKE)
    .pathColor(() => RELATION_COLOR)
    .pathDashLength('dash')
    .pathDashGap('gap')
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

  // 3D 랜드마크(objects 층). 모형은 처음 보일 때 한 번만 만든다
  const T = threeFrom(g);
  const lmMeshes = new Map();
  let lmKey = '';
  let lmEvents = new Set();
  let lmList = [];
  // 지구본 카메라는 늘 지구 가운데를 내려다봐서, 똑바로 선 모형은 위에서 본 점처럼 보인다.
  // 북쪽이 위인 보통 화면에서 3/4 모습으로 보이도록 모형을 남쪽(화면 아래)으로 55° 눕힌다.
  g.objectLat('lat').objectLng('lng').objectAltitude(() => GLOBE.koreaAltitude)
    .objectRotation(() => ({ x: -55 }))
    .objectThreeObject((d) => {
      if (!lmMeshes.has(d.id)) lmMeshes.set(d.id, d.build(T));
      return lmMeshes.get(d.id);
    })
    .objectsData([]);
  function setLandmarks(year) {
    const list = LANDMARKS.filter((l) => year >= l.from);
    const key = list.map((l) => l.id).join(',');
    if (key === lmKey) return;
    lmKey = key;
    lmEvents = new Set(list.map((l) => l.event));
    lmList = list;
    pinIds = new Set(['\u0000']); // 핀 자리를 다시 계산하게
    g.objectsData(list);
  }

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

  function setFeatures(polities, relations) {
    const nextPoly = new Set(polities.map((p) => p.id));
    if (!sameIds(polyIds, nextPoly)) {
      polyIds = nextPoly;
      g.polygonsData(polities);
    }
    const nextPath = new Set(relations.map((r) => r.id));
    if (!sameIds(pathIds, nextPath)) {
      pathIds = nextPath;
      g.pathsData(relations.flatMap(relationPaths));
    }
  }

  function makePin(ev) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'pin';
    el.setAttribute('aria-label', ev.name_ko);
    const dot = document.createElement('span');
    dot.className = 'pin-dot';
    const label = document.createElement('span');
    label.className = 'pin-label';
    label.textContent = ev.name_ko;
    el.append(dot, label);
    el.style.pointerEvents = 'auto';
    // 지구본 쪽 클릭 처리로 넘어가지 않게 막는다
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => { e.stopPropagation(); handlers.onEventTap(ev.id); });
    return el;
  }

  /** HTML 층에 핀 + 이름표를 다시 넣는다(목록이 바뀔 때만 부른다). 겹침 검사는 조금 뒤에 한 번 */
  function pushHtml() {
    g.htmlElementsData(pinList.concat(labelList));
    scheduleLayout(40); // globe.gl이 다음 틱에 CSS2D 객체를 만든 뒤
  }

  function setEvents(events) {
    // 3D 모형이 서 있는 사건은 핀을 그리지 않는다(핀이 모형을 가린다. 모형을 누르면 그 사건이 열린다)
    events = events.filter((e) => !lmEvents.has(e.id));
    const next = new Set(events.map((e) => e.id));
    if (sameIds(pinIds, next)) return;
    pinIds = next;
    // 핀이 적으면 이름을 늘 보이고, 많으면 고른 핀만 보인다(어수선하지 않게)
    const labeled = events.length <= PIN_LABELS_MAX;
    pinList = events.map((ev) => {
      let pin = pins.get(ev.id);
      if (!pin) { pin = { kind: 'pin', id: ev.id, name: ev.name_ko, lat: ev.lat, lng: ev.lng, alt: PIN_ALT, el: makePin(ev) }; pins.set(ev.id, pin); }
      pin.el.classList.toggle('labeled', labeled);
      // 3D 모형 바로 옆의 다른 사건 핀은 모형 밑동을 가리지 않게 남쪽으로 조금 비켜 놓는다
      const lm = lmList.find((l) => Math.abs(l.lat - ev.lat) < 0.8 && Math.abs(l.lng - ev.lng) < 0.8);
      pin.lat = lm ? lm.lat - 0.9 : ev.lat;
      pin.lng = ev.lng;
      return pin;
    });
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
    const obstacles = [];
    for (const pin of pinList) {
      const obj = pin.__threeObjHtml; // globe.gl이 데이터에 붙여 둔 CSS2D 객체: 핀을 이름표 위로
      if (obj) obj.renderOrder = 1;
      if (!front(pin)) continue;
      const p = g.getScreenCoords(pin.lat, pin.lng, PIN_ALT);
      obstacles.push({ x: p.x, y: p.y, w: PIN_BOX, h: PIN_BOX });
      // 이름이 보이는 핀(이름을 늘 보이는 때·고른 핀)은 그 이름 자리도 막아 둔다
      const sel = pin.el.classList.contains('selected');
      if (sel || pin.el.classList.contains('labeled')) {
        const size = sel ? 14 : 12.5;
        const w = textWidth(pin.name || '', sel ? PIN_LABEL_FONT_SEL : PIN_LABEL_FONT, size) + (sel ? 18 : 14);
        const h = sel ? 22 : 19;
        obstacles.push({ x: p.x, y: p.y + PIN_LABEL_TOP + h / 2, w, h });
      }
    }
    const boxes = labelList.map((o) => {
      if (!front(o)) return null;
      const p = g.getScreenCoords(o.lat, o.lng, LABEL_ALT);
      return { x: p.x, y: p.y, w: o.w + 6, h: o.sel ? 22 : 19, force: o.sel };
    });
    const kept = placeGreedy(boxes, obstacles);
    labelList.forEach((o, i) => o.el.classList.toggle('off', !kept.has(i)));
  }

  function setSelected(id) {
    if (id === selectedId) return;
    selectedId = id;
    // 접근자를 다시 넣으면 색·고도만 갱신된다(모양은 그대로 재사용)
    g.polygonCapColor(capColor).polygonStrokeColor(strokeColor).polygonAltitude(altitude);
  }

  function setSelectedEvent(id) {
    for (const [eid, pin] of pins) pin.el.classList.toggle('selected', eid === id);
    if (labelList.length) scheduleLayout(0); // 고른 핀의 이름 자리가 바뀌었다
  }

  function setTexture(url) {
    if (url) g.globeImageUrl(url);
    else {
      g.globeImageUrl(null);
      const m = g.globeMaterial();
      if (m && m.color) m.color.set(GLOBE.fallbackColor);
      g.showGraticules(true);
    }
  }

  function resize(w, h, offsetX, offsetY = 0) {
    g.width(w).height(h).globeOffset([offsetX, offsetY]);
  }

  // 카메라 움직임 알림: globe.gl onZoom은 하나만 받으므로 여기서 나눠 준다
  const zoomFns = [];
  const emitZoom = (pov) => { for (const fn of zoomFns) fn(pov); };
  g.onZoom(emitZoom);
  let flyTimer = 0;

  function flyTo(pov, ms = GLOBE.cameraMs) {
    g.pointOfView(pov, ms);
    // 프로그램으로 옮길 때는 onZoom이 오지 않는다: 다 옮긴 뒤 한 번 알린다(이름표 다시 고르기 등)
    clearTimeout(flyTimer);
    flyTimer = setTimeout(() => emitZoom(g.pointOfView()), ms + 60);
  }

  return {
    setFeatures, needsFeatures, setEvents, setLabels, setSelected, setSelectedEvent, setTexture, resize, flyTo,
    pointOfView: () => g.pointOfView(),
    /** 경도·위도 → 지구본 칸 안 화면 좌표 {x, y} */
    screenOf: (lat, lng) => g.getScreenCoords(lat, lng, 0),
    setLandmarks,
    /** 3D 보기 창에 쓸 three 생성자(장면·카메라·그리기·빛은 지구본 것에서 꺼낸다) */
    three: () => ({
      ...T,
      Scene: g.scene().constructor,
      Camera: g.camera().constructor,
      Renderer: g.renderer().constructor,
      Lights: g.lights().map((l) => l.constructor),
    }),
    onZoom: (fn) => { zoomFns.push(fn); },
    height: () => g.height(),
    canvas: () => g.renderer().domElement,
    pause: () => g.pauseAnimation(),
    resume: () => g.resumeAnimation(),
  };
}
