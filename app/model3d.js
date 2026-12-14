// 장소 카드의 3D 모형 보기(옛 랜드마크 화면의 돌려 보기를 옮겨 옴). 모형이 있는 장소 카드(model)만.
// - three r185 + GLTFLoader(index.html import map). 처음 열 때 받고, 닫으면 모두 버린다(지구본과 메모리를 나눠 쓰므로).
// - 한 손가락: 돌리기(좌우)·오르내리기(위아래), 두 손가락: 옮기기(패닝)+벌려 확대, 휠: 확대, 마우스 오른쪽·Shift 끌기: 옮기기.
//   손을 떼고 3초 뒤 저절로 돈다(움직임 줄이기 설정이면 안 돔).
//   패닝은 한소쌤이 여러 번 요청했는데 빠졌던 것(2026-12-14). 크게 보기에서는 빼지 말 것(model3d.test.mjs가 막음).
// - 크게 보기(2026-12-14): 키 1m 아이 피규어를 건물 옆에 실제 비율(model_info.height_m)로 세우고,
//   아이 눈높이(0.9m)에서 건물을 올려다보는 시점으로 시작한다. '처음 보기' 단추로 돌아온다.
// - 그리기는 필요할 때만: 손으로 돌리는 동안 매 프레임, 저절로 돌 때 약 30fps, 숨겨지면 멈춘다.
// - 출처가 다른 모형도 한결같이 보이게(2026-12-13): 크기·바닥·가운데·조명은 여기서 모두 같게, 재질은 tidy()가 모두 무광으로,
//   빛을 받지 않는 재질(unlit, 스캔 모형에 흔함)은 빛을 받는 재질로 바꾼다. 파일 쪽 규칙은 tools/model_pipeline.mjs.
// - 모형 출처·이용 조건(card.model_info.credit)을 화면 한쪽에 작게 밝힌다(이미지 출처 표기와 같은 방식).

const H = 2; // 모형 높이(장면 단위)
const BASE_FOV = 32;
const AUTO_SPEED = 0.32;
const IDLE_MS = 3000;
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 1.7;
const PHI_MIN = 0.02;
const PHI_MAX = 1.35;
const clampPhi = (v, min = PHI_MIN) => Math.min(PHI_MAX, Math.max(min, v));
const KID_M = 1; // 피규어 키(m)
const EYE_M = 0.9; // 아이 눈높이(m)

/** 두 손가락 가운데 점이 움직인 만큼 보는 점을 화면 평면으로 옮길 양(장면 단위). dist: 카메라 거리, fovDeg, hPx: 화면 높이 */
export function panStep(dxPx, dyPx, dist, fovDeg, hPx) {
  const perPx = (2 * dist * Math.tan((fovDeg * Math.PI) / 360)) / Math.max(1, hPx);
  return { right: -dxPx * perPx, up: dyPx * perPx };
}

/** 크게 보기 시작 시점: 눈높이 eyeY에서 보는 점(targetY)을 올려다보는 오르내림 각 */
export function eyePhi(eyeY, targetY, dist) {
  return Math.asin(Math.max(-0.99, Math.min(0.99, (eyeY - targetY) / Math.max(1e-6, dist))));
}
const SAFE_MODEL = /^app\/models\/[\w-]+(\.draco)?\.glb$/;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** 화면에 밝힐 모형 출처 한 줄(예: "3D 모형: 한소쌤 (AI 생성 + 블렌더 모델링)") */
export function modelCredit(card) {
  const mi = card && card.model_info;
  if (!mi || typeof mi.credit !== 'string' || !mi.credit.trim()) return '';
  const lic = mi.license && mi.license !== 'own' ? ` · ${mi.license}` : '';
  return `3D 모형: ${mi.credit.trim()}${lic}`;
}

/** 이 카드에 3D 모형이 있는가(경로 검사 포함) */
export function hasModel(card) {
  return !!(card && card.type === 'place' && typeof card.model === 'string' && SAFE_MODEL.test(card.model));
}

/**
 * @param root 빈 상자 요소(hidden). 열면 화면을 덮는다.
 * @param opts { versioned(url)→url, inline: 화면을 덮지 않고 root 칸 안에서(제목·닫기 없음, Esc 안 받음),
 *                onReady(card): 모형이 올라옴, onFail(card): 못 읽음, zoom: 처음 거리 배율(기본 1) }
 */
export function createModelViewer(root, opts = {}) {
  const inline = !!opts.inline;
  root.classList.add('model3d');
  if (inline) root.classList.add('model3d-inline');
  else {
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
  }
  const stage = el('div', 'model3d-stage');
  const canvas = el('canvas', 'model3d-canvas');
  canvas.tabIndex = 0;
  const msg = el('div', 'model3d-msg');
  const hint = el('div', 'model3d-hint', inline ? '손가락으로 돌려 보세요' : '한 손가락: 돌리기 · 두 손가락: 옮기기·확대');
  const credit = el('div', 'model3d-credit');
  const kidTag = el('div', 'model3d-kidtag', '키 1m 아이');
  kidTag.hidden = true;
  stage.append(canvas, msg, hint, credit, kidTag);
  const head = el('div', 'model3d-head');
  const title = el('h2', 'model3d-title');
  const closeBtn = el('button', 'cardbox-btn', '닫기');
  closeBtn.type = 'button';
  const homeBtn = el('button', 'cardbox-btn model3d-home', '처음 보기');
  homeBtn.type = 'button';
  const btns = el('div', 'model3d-btns');
  btns.append(homeBtn, closeBtn);
  head.append(title, btns);
  if (inline) root.append(stage);
  else root.append(head, stage);

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let three = null; // { THREE, renderer, scene, camera, target, loader }
  let current = null; // 장면에 올린 모형
  let seq = 0;
  const view = { theta: 0.45, phi: 0.3, zoom: 1, vel: 0, fitDist: 8, minDist: 0, lastInput: -1e9, phiMin: PHI_MIN };
  let heightM = 0; // 지금 모형의 실제 높이(m). 0이면 피규어·눈높이 시점 없음
  let figure = null;
  let panLast = null; // 두 손가락·오른쪽 끌기 옮기기의 지난 점
  const pointers = new Map();
  let pinch0 = null;
  let dragLast = null;
  let raf = 0;
  let lastT = 0;
  let lastDraw = 0;
  let forceDraw = true;
  let ro = null;

  function say(text) { msg.textContent = text || ''; msg.hidden = !text; }

  async function init() {
    const [THREE, { GLTFLoader }] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.15;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.02, 100);
    scene.add(camera);
    scene.add(new THREE.HemisphereLight(0xe4f3ff, 0xc9b08a, 1.9));
    const target = new THREE.Object3D();
    target.position.set(0, H * 0.45, 0);
    scene.add(target);
    const key = new THREE.DirectionalLight(0xfff3e2, 2.3);
    key.position.set(2.2, 3.0, 0.6);
    key.target = target;
    camera.add(key);
    const rim = new THREE.DirectionalLight(0xcfe6ff, 1.3);
    rim.position.set(-2.5, 2.5, -9);
    rim.target = target;
    camera.add(rim);
    return { THREE, renderer, scene, camera, target, loader: new GLTFLoader() };
  }

  /** 환경맵이 없으니 금속감을 빼고 거칠게. 금 재질만 금빛. 빛을 안 받는 재질은 빛을 받게, 스스로 빛나는 것은 끈다 */
  function tidy(rootObj) {
    const { THREE } = three;
    const lit = (m) => {
      if (!m || !m.isMeshBasicMaterial) return m;
      const n = new THREE.MeshStandardMaterial({ name: m.name, map: m.map, color: m.color, vertexColors: m.vertexColors,
        side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest });
      m.dispose();
      return n;
    };
    rootObj.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.material = Array.isArray(o.material) ? o.material.map(lit) : lit(o.material);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.name === 'gold') {
          m.color = new THREE.Color(0xe9b13a);
          if ('metalness' in m) m.metalness = 0.15;
          if ('roughness' in m) m.roughness = 0.38;
          if (m.emissive) m.emissive = new THREE.Color(0x4a2e00);
        } else {
          if ('metalness' in m) m.metalness = 0;
          if ('roughness' in m) m.roughness = 1;
          if (m.emissive) { m.emissive.setRGB(0, 0, 0); m.emissiveMap = null; }
        }
      }
    });
  }

  /** 높이를 H로, 바닥을 y=0에, 가운데를 원점에 */
  function normalize(sceneObj) {
    const { THREE } = three;
    const wrap = new THREE.Group();
    wrap.add(sceneObj);
    const box = new THREE.Box3().setFromObject(sceneObj);
    const size = box.getSize(new THREE.Vector3());
    const k = H / Math.max(1e-6, size.y);
    sceneObj.scale.setScalar(k);
    const c = box.getCenter(new THREE.Vector3());
    sceneObj.position.set(-c.x * k, -box.min.y * k, -c.z * k);
    wrap.userData.radiusXZ = (Math.hypot(size.x, size.z) * k) / 2;
    return wrap;
  }

  function fit() {
    if (!three || !current) return;
    const { camera } = three;
    const vfov = (BASE_FOV * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const r = current.userData.radiusXZ || 0.6;
    view.fitDist = Math.max((H * 0.62) / Math.tan(vfov / 2), (r * 1.05) / Math.tan(hfov / 2)) + r * 0.2;
    view.minDist = Math.max(r, H * 0.6) * 1.2 + 0.05;
  }

  function resize() {
    if (!three) return;
    const r = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    three.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    three.renderer.setSize(w, h, false);
    three.camera.aspect = w / h;
    three.camera.updateProjectionMatrix();
    fit();
    wake(true);
  }

  function draw() {
    const { renderer, scene, camera, target } = three;
    const m = Math.min(1, view.minDist / view.fitDist);
    const d = view.fitDist * Math.max(view.zoom, m);
    const fov = view.zoom >= m ? BASE_FOV
      : (2 * Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) * (view.zoom / m)) * 180) / Math.PI;
    if (Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const c = target.position;
    if (!inline) { view.phiMin = Math.asin(Math.max(-0.99, (groundEye() - c.y) / d)); view.phi = clampPhi(view.phi, view.phiMin); }
    const cp = Math.cos(view.phi);
    camera.position.set(c.x + d * cp * Math.sin(view.theta), c.y + d * Math.sin(view.phi), c.z + d * cp * Math.cos(view.theta));
    camera.lookAt(c.x, c.y, c.z);
    renderer.render(scene, camera);
    // 피규어 머리 위에 작은 이름표(큰 건물에서는 피규어가 점만 해서 찾기 어렵다)
    if (figure) {
      camera.updateMatrixWorld();
      const p = figure.getWorldPosition(new three.THREE.Vector3());
      p.y += sceneM() * 1.05;
      p.project(camera);
      const on = p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
      kidTag.hidden = !on;
      if (on) kidTag.style.transform = `translate(${((p.x + 1) / 2) * canvas.clientWidth}px, ${((1 - p.y) / 2) * canvas.clientHeight}px) translate(-50%, -100%)`;
    }
  }

  function wake(force) {
    if (force) forceDraw = true;
    if (!raf && !document.hidden && three && !root.hidden) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function frame(t) {
    raf = 0;
    if (!three || root.hidden) return;
    const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000));
    lastT = t;
    const interacting = pointers.size > 0;
    const idle = t - view.lastInput > IDLE_MS;
    let moving = interacting;
    if (!interacting && Math.abs(view.vel) > 0.01) {
      view.theta += view.vel * dt;
      view.vel *= Math.pow(0.04, dt);
      moving = true;
    } else if (!interacting) view.vel = 0;
    const auto = !interacting && idle && !reduceMotion && current;
    if (auto) view.theta += AUTO_SPEED * dt;
    if (moving || forceDraw || (auto && t - lastDraw >= 32)) { draw(); lastDraw = t; forceDraw = false; }
    if (moving || auto || (!idle && current)) raf = requestAnimationFrame(frame);
  }
  function touch() { view.lastInput = performance.now(); wake(); }
  const sceneM = () => (heightM > 0 ? H / heightM : 0); // 1m가 장면에서 얼마인가
  const groundEye = () => (sceneM() ? Math.max(0.004, EYE_M * sceneM()) : 0.02);
  const curDist = () => view.fitDist * Math.max(view.zoom, Math.min(1, view.minDist / view.fitDist));
  function pan(dx, dy) {
    if (!three || inline) return;
    const { THREE, camera, target } = three;
    const st = panStep(dx, dy, curDist(), camera.fov, canvas.clientHeight);
    const r = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const u = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    target.position.addScaledVector(r, st.right).addScaledVector(u, st.up);
    const lim = ((current && current.userData.radiusXZ) || 1) * 1.3 + 0.3;
    const p = target.position;
    p.x = Math.max(-lim, Math.min(lim, p.x));
    p.z = Math.max(-lim, Math.min(lim, p.z));
    p.y = Math.max(0, Math.min(H * 1.15, p.y));
  }
  /** 처음 시점: 크게 보기는 아이 눈높이에서 올려다보기, 칸 안 보기는 예전처럼 */
  function home() {
    Object.assign(view, { theta: 0.45, phi: 0.3, zoom: opts.zoom || 1, vel: 0 });
    if (!three) return;
    three.target.position.set(0, H * 0.45, 0);
    if (!inline && sceneM()) {
      three.target.position.y = H * 0.5;
      view.zoom = 1.12;
      view.phi = eyePhi(groundEye(), H * 0.5, curDist());
    }
    wake(true);
  }
  const centroid = () => { const ps = [...pointers.values()]; return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length }; };
  // 큰 건물(에펠탑 330m)에서도 1m 피규어까지 당겨 볼 수 있게, 크게 보기는 피규어 키의 4배 거리까지 허용
  const zoomMin = () => (sceneM() ? Math.min(ZOOM_MIN, (4 * sceneM()) / view.fitDist) : ZOOM_MIN);
  const setZoom = (z) => { view.zoom = Math.min(ZOOM_MAX, Math.max(zoomMin(), z)); };
  const pinchDist = () => { const [a, b] = [...pointers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };

  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 Safari */ }
    view.vel = 0;
    touch();
    if (pointers.size === 1 && !inline && (e.button === 2 || e.shiftKey)) { panLast = { x: e.clientX, y: e.clientY }; dragLast = null; }
    else if (pointers.size === 1) dragLast = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (pointers.size === 2) { pinch0 = { d: pinchDist(), zoom: view.zoom }; dragLast = null; panLast = inline ? null : centroid(); }
    hint.classList.add('is-gone');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    touch();
    if (pointers.size >= 2 && pinch0) {
      const d = pinchDist();
      if (d > 0) setZoom(pinch0.zoom * (pinch0.d / d));
      if (panLast) { const m = centroid(); pan(m.x - panLast.x, m.y - panLast.y); panLast = m; }
    } else if (panLast) {
      pan(e.clientX - panLast.x, e.clientY - panLast.y);
      panLast = { x: e.clientX, y: e.clientY };
    } else if (dragLast) {
      const now = performance.now();
      const dth = -((e.clientX - dragLast.x) / Math.max(200, canvas.clientWidth)) * Math.PI * 1.6;
      view.theta += dth;
      view.phi = clampPhi(view.phi + ((e.clientY - dragLast.y) / Math.max(200, canvas.clientHeight)) * Math.PI * 0.9, view.phiMin);
      const dt = Math.max(1, now - dragLast.t) / 1000;
      view.vel = view.vel * 0.4 + (dth / dt) * 0.6;
      dragLast = { x: e.clientX, y: e.clientY, t: now };
    }
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = null;
    panLast = null;
    if (pointers.size === 1) {
      const [p] = pointers.values();
      dragLast = { x: p.x, y: p.y, t: performance.now() };
      view.vel = 0;
    } else if (pointers.size === 0) {
      if (!dragLast || performance.now() - dragLast.t > 80) view.vel = 0;
      view.vel = Math.max(-6, Math.min(6, view.vel));
      dragLast = null;
    }
    touch();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', (e) => { if (pointers.has(e.pointerId)) up(e); });
  canvas.addEventListener('contextmenu', (e) => { if (!inline) e.preventDefault(); });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); touch(); setZoom(view.zoom * Math.exp(e.deltaY * 0.0015)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') view.theta -= 0.2;
    else if (e.key === 'ArrowRight') view.theta += 0.2;
    else if (e.key === 'ArrowUp') view.phi = clampPhi(view.phi + 0.12, view.phiMin);
    else if (e.key === 'ArrowDown') view.phi = clampPhi(view.phi - 0.12, view.phiMin);
    else return;
    e.preventDefault();
    touch();
    wake(true);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(true); });

  function disposeObj(o) {
    o.traverse((x) => {
      if (!x.isMesh) return;
      if (x.geometry) x.geometry.dispose();
      for (const m of Array.isArray(x.material) ? x.material : [x.material]) {
        if (!m) continue;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) if (m[k]) m[k].dispose();
        m.dispose();
      }
    });
  }

  async function open(card) {
    if (!hasModel(card)) return;
    const my = ++seq;
    root.hidden = false;
    title.textContent = card.name_ko;
    root.setAttribute('aria-label', `${card.name_ko} 3D 모형`);
    credit.textContent = modelCredit(card);
    credit.hidden = !credit.textContent;
    hint.classList.remove('is-gone');
    const hm = card.model_info && card.model_info.height_m;
    heightM = !inline && typeof hm === 'number' && hm > 0 ? hm : 0;
    home();
    say('모형을 불러오는 중…');
    try {
      if (!three) three = await init();
    } catch (e) {
      if (my === seq) { say('이 기기에서는 3D 모형을 볼 수 없어요.'); if (opts.onFail) opts.onFail(card); }
      return;
    }
    if (my !== seq) return;
    if (!ro && 'ResizeObserver' in window) { ro = new ResizeObserver(() => resize()); ro.observe(stage); }
    resize();
    const url = opts.versioned ? opts.versioned(card.model) : card.model;
    three.loader.load(url, (gltf) => {
      if (my !== seq || !three) { disposeObj(gltf.scene); return; }
      tidy(gltf.scene);
      if (current) { three.scene.remove(current); disposeObj(current); }
      current = normalize(gltf.scene);
      three.scene.add(current);
      figure = heightM ? makeFigure(current) : null;
      if (figure) current.add(figure); else kidTag.hidden = true;
      fit();
      home();
      say('');
      wake(true);
      if (opts.onReady) opts.onReady(card);
    }, (ev) => {
      if (my === seq && ev && ev.lengthComputable && ev.total) say(`모형을 불러오는 중… ${Math.round((ev.loaded / ev.total) * 100)}%`);
    }, () => { if (my === seq) { say('모형을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'); if (opts.onFail) opts.onFail(card); } });
    if (!inline) canvas.focus({ preventScroll: true });
  }

  /** 키 1m 아이 피규어(장면 단위로 줄임). 처음 보는 쪽에서 건물 바닥 상자 바로 바깥, 조금 옆에 세운다 */
  function makeFigure(wrap) {
    const { THREE } = three;
    const k = sceneM() * KID_M; // 피규어 키(장면 단위)
    const g = new THREE.Group();
    g.name = 'kid-figure';
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 });
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 14), mat(0x2f4d7a));
    legs.position.y = 0.21;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.33, 14), mat(0xf2b134));
    body.position.y = 0.58;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), mat(0xf3c9a0));
    head.position.y = 0.87;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x2b2118));
    hair.position.y = 0.885;
    g.add(legs, body, head, hair);
    g.scale.setScalar(k);
    const box = new THREE.Box3().setFromObject(wrap);
    const u = { x: Math.sin(0.45 + 0.35), z: Math.cos(0.45 + 0.35) };
    const t = Math.min(box.max.x / Math.max(1e-6, Math.abs(u.x)), box.max.z / Math.max(1e-6, Math.abs(u.z)));
    const gap = Math.max(k * 0.6, 0.002);
    g.position.set(u.x * (t + gap), 0, u.z * (t + gap));
    g.rotation.y = Math.atan2(-u.x, -u.z); // 건물 쪽을 본다
    return g;
  }

  function close() {
    seq++;
    root.hidden = true;
    cancelAnimationFrame(raf);
    raf = 0;
    pointers.clear();
    if (three) {
      if (current) { three.scene.remove(current); disposeObj(current); current = null; }
      three.renderer.dispose();
      three = null;
    }
    if (ro) { ro.disconnect(); ro = null; }
  }

  closeBtn.addEventListener('click', close);
  homeBtn.addEventListener('click', () => { home(); touch(); canvas.focus({ preventScroll: true }); });
  // 카드 상자 위에 열리므로 Esc는 이것만 닫는다(먼저 잡아 멈춤)
  if (!inline) document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) { e.stopPropagation(); close(); } }, true);

  return { open, close, get isOpen() { return !root.hidden; } };
}
