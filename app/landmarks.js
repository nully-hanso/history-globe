// 랜드마크 화면: 지역 칩으로 거르고, 옆으로 미는 카드 한 줄에서 하나를 골라 3D 모형을 손가락으로 돌려 본다.
// - 랜드마크를 더하려면 LANDMARKS에 한 줄(지역 region 포함)과 app/models/의 GLB만 더하면 된다. 칩·카드는 저절로 생긴다.
// - three r185 + GLTFLoader(import map, index.html과 같은 판). 처음 필요할 때 받는다.
// - 모형은 한 번 받으면 기억해 두고(바꿔 볼 때 다시 받지 않게), 화면을 떠날 때 모두 버린다.
// - 그리기는 필요할 때만: 손으로 돌리는 동안은 매 프레임, 저절로 돌 때는 약 30fps, 숨겨지면 멈춘다.

import { checkVersion, preventPageGestures } from './shell.js';
import { BUILD, DEV, PATHS, versioned } from './config.js';

preventPageGestures();
checkVersion();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

const NOW_YEAR = 2026;
const V = `?v=${encodeURIComponent(BUILD)}`;

/**
 * 3D 모형이 있는 랜드마크(app/models/<id>.glb). 이름·해·이야기 등 글은 모두 content/landmarks.json에서 가져온다.
 * - 3D 모형이 생기면 여기 id만 더한다. 카드 그림은 모두 app/landmarks/cand/<id>.webp(Flow 장난감 모형 그림, 투명 바탕).
 */
const MODELS = ['cheomseongdae', 'dabotap', 'stbasil', 'notredame'];
const ACCS = ['honey', 'sky', 'coral', 'mint', 'grape'];
/**
 * 랜드마크 화면의 지역 칩(지구본 화면 대륙 칩과 따로, D26). lat·lon·zoom은 작은 지구본이 그 지역을 볼 때의 자리.
 * zoom 1 = 지구본 전체, 클수록 가까이(대한민국은 한반도가 칸을 채우게)
 */
const LREGIONS = [
  { id: 'korea', name: '대한민국', lat: 37.3, lon: 127.6, zoom: 5 },
  { id: 'east-asia', name: '동아시아', lat: 34, lon: 112, zoom: 1.7 },
  { id: 'south-asia', name: '동남·남아시아', lat: 13, lon: 98, zoom: 1.6 },
  { id: 'europe', name: '유럽', lat: 47, lon: 12, zoom: 1.8 },
  { id: 'middle-east', name: '중동', lat: 31, lon: 42, zoom: 1.8 },
  { id: 'africa', name: '아프리카', lat: 2, lon: 20, zoom: 1.2 },
  { id: 'americas', name: '아메리카', lat: 10, lon: -78, zoom: 1.0 },
  { id: 'oceania', name: '오세아니아', lat: -30, lon: 155, zoom: 1.4 },
];
const REGION_BY = new Map(LREGIONS.map((r) => [r.id, r]));

/**
 * content/landmarks.json → 화면 목록. 3D → 그림(검토 끝) → 그림자(검토 전) 순서.
 * - kind: 'model'(3D), 'image'(그림 + 이야기), 'silhouette'(그림자 + 이름 숨김)
 * - 검토 전(reviewed:false) 글은 숨긴다(?dev=1이면 보임). 3D 모형은 늘 보인다.
 */
async function buildList() {
  let rows = [];
  try {
    const r = await fetch(versioned('content/landmarks.json'));
    if (r.ok) rows = await r.json();
  } catch (e) { console.warn('[landmarks] 랜드마크 목록을 못 읽었어요', e); }
  if (!Array.isArray(rows)) rows = [];
  const models = [];
  const images = [];
  const sils = [];
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || typeof row.name !== 'string') continue;
    const lm = {
      id: row.id, name: row.name, country: row.country || '', place: row.place || row.country || '',
      region: REGION_BY.has(row.region) ? row.region : 'east-asia',
      lat: Number(row.lat), lon: Number(row.lon), nature: row.kind === 'nature',
      year: Number.isFinite(row.year) ? row.year : null, yearText: row.yearText || '', era: row.era || '',
      fact: row.fact || '', note: row.note || '', line: row.line || '',
      pic: `app/landmarks/cand/${row.id}.webp${V}`,
    };
    const shown = row.reviewed === true || DEV;
    if (MODELS.includes(row.id)) {
      models.push(Object.assign(lm, { kind: 'model', model: `app/models/${row.id}.glb${V}` }));
    } else if (shown) {
      images.push(Object.assign(lm, { kind: 'image' }));
    } else {
      sils.push(Object.assign(lm, { kind: 'silhouette', acc: 'mist' }));
    }
  }
  models.sort((a, b) => MODELS.indexOf(a.id) - MODELS.indexOf(b.id));
  [...models, ...images].forEach((lm, i) => { lm.acc = ACCS[i % ACCS.length]; });
  return [...models, ...images, ...sils];
}
let ALL_ITEMS = [];

// ---------- 글자 ----------
/** 지금부터 몇 년 전인지 아이에게 말하기 좋은 수로(1,000년 넘으면 100 단위, 아니면 10 단위) */
function yearsAgo(year) {
  const d = NOW_YEAR - year;
  const step = d >= 1000 ? 100 : 10;
  return (Math.round(d / step) * step).toLocaleString('ko-KR');
}

const $ = (id) => document.getElementById(id);
const els = {
  regions: $('lregions'), shelf: $('lshelf'), info: $('linfo'), text: $('ltext'), gbtn: $('lgbtn'), gbtnText: $('lgbtnText'),
  globe: $('lglobe'), gcanvas: $('lgcanvas'), gcap: $('lgcap'), name: $('lname'), place: $('lplace'), chip: $('lchip'),
  note: $('lnote'), line: $('lline'), view: $('lview'), canvas: $('lcanvas'),
  loading: $('lloading'), loadingText: $('lloadingText'), msg: $('lmsg'), msgText: $('lmsgText'),
  retry: $('lretry'), hint: $('lhint'), pic: $('lpic'), badge: $('lbadge'), big: $('lbig'),
};

const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-7.2 7-12.5A7 7 0 0 0 5 9.5C5 14.8 12 22 12 22z" fill="currentColor"/><circle cx="12" cy="9.5" r="2.6" fill="#fff"/></svg>';
const CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 7v5l3.4 2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

const LEAF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M5 19l8-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2 8.8-9.4" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- 지역 칩 + 카드 한 줄 ----------
const ALL = 'all';
let region = ALL;

/** 랜드마크가 있는 지역만, 지구본 화면과 같은 순서로. 앞에 '전체' */
function regionList() {
  const list = [{ id: ALL, name: '전체', count: ALL_ITEMS.length }];
  for (const c of LREGIONS) {
    const n = ALL_ITEMS.filter((lm) => lm.region === c.id).length;
    if (n) list.push({ id: c.id, name: c.name, count: n });
  }
  return list;
}

function renderRegions() {
  for (const r of regionList()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lregion';
    b.dataset.region = r.id;
    b.setAttribute('aria-pressed', 'false');
    const name = document.createElement('span');
    name.textContent = r.name;
    const count = document.createElement('span');
    count.className = 'lregion-n';
    count.textContent = String(r.count);
    count.setAttribute('aria-label', `${r.count}곳`);
    b.append(name, count);
    b.addEventListener('click', () => setRegion(r.id, true));
    els.regions.appendChild(b);
  }
}

function renderCards() {
  for (const lm of ALL_ITEMS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `lcard c-${lm.acc} k-${lm.kind}`;
    b.dataset.id = lm.id;
    b.dataset.region = lm.region;
    b.setAttribute('aria-pressed', 'false');
    // 그림과 이름이 한 바탕색 위에. 3D 카드는 모서리에 '3D' 표시
    b.innerHTML = `<span class="lcard-art"><img class="lcard-img" alt="" loading="lazy" decoding="async" draggable="false"></span><span class="lcard-check">${CHECK}</span><span class="lcard-name"></span>`
      + (lm.kind === 'model' ? '<span class="lcard-3d" aria-hidden="true">3D</span>' : '');
    b.querySelector('.lcard-img').src = lm.pic;
    const nm = b.querySelector('.lcard-name');
    if (lm.kind !== 'silhouette') nm.textContent = lm.name;
    else {
      // 그림자 카드: 이름은 숨기고 '?' + '준비 중'
      nm.innerHTML = '<span class="lcard-q" aria-hidden="true">?</span><span class="lcard-soon">준비 중</span>';
      b.setAttribute('aria-label', `준비 중인 랜드마크 (${lm.country})`);
    }
    b.addEventListener('click', () => select(lm.id));
    els.shelf.appendChild(b);
  }
  els.shelf.addEventListener('scroll', updateMore, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(updateMore).observe(els.shelf);
}

/** 지역을 바꾼다: 그 지역 카드만 보이게. 모형은 그대로(다시 받지 않게) */
function setRegion(id, fromTap) {
  region = regionList().some((r) => r.id === id) ? id : ALL;
  for (const b of els.regions.children) b.setAttribute('aria-pressed', b.dataset.region === region ? 'true' : 'false');
  for (const c of els.shelf.children) c.hidden = region !== ALL && c.dataset.region !== region;
  if (fromTap) els.shelf.scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  updateMore();
  if (miniGlobe.open) miniGlobe.showRegion(region, fromTap);
}

/** 줄 끝에 더 볼 카드가 남아 있으면 오른쪽을 흐리게(‘더 있어요’ 신호) */
function updateMore() {
  const sh = els.shelf;
  const more = sh.scrollWidth - sh.clientWidth - sh.scrollLeft > 4;
  sh.classList.toggle('is-more', more);
}

/** 고른 카드가 줄 안에 보이게 */
function revealCard(id) {
  const c = [...els.shelf.children].find((x) => x.dataset.id === id);
  if (!c || c.hidden) return;
  const sh = els.shelf;
  const l = c.offsetLeft - sh.offsetLeft;
  if (l < sh.scrollLeft || l + c.offsetWidth > sh.scrollLeft + sh.clientWidth) {
    sh.scrollTo({ left: Math.max(0, l - 12), behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}

function renderInfo(lm) {
  const sil = lm.kind === 'silhouette';
  els.info.dataset.acc = lm.acc;
  els.info.dataset.kind = lm.kind;
  // 그림자: 이름은 숨기고 나라·지역만(어른이 함께 맞혀 보게)
  els.name.textContent = sil ? '어떤 랜드마크일까요?' : lm.name;
  els.place.innerHTML = PIN;
  const regionName = (REGION_BY.get(lm.region) || {}).name;
  els.place.append(document.createTextNode(sil && regionName ? `${lm.place} · ${regionName}` : lm.place));
  els.chip.innerHTML = '';
  if (!sil && lm.nature && lm.fact) {
    // 자연: 해 대신 한 줄 사실
    const text = document.createElement('span');
    text.className = 'lchip-text';
    const top = document.createElement('span');
    top.className = 'lchip-when';
    top.textContent = lm.fact;
    text.append(top);
    els.chip.innerHTML = LEAF;
    els.chip.append(text);
  } else if (!sil && !Number.isFinite(lm.year) && lm.yearText) {
    // 지은 때를 모르는 곳(학설이 갈림): '지금부터 약 ~년 전' 없이 글만
    const text = document.createElement('span');
    text.className = 'lchip-text';
    const top = document.createElement('span');
    top.className = 'lchip-when';
    top.textContent = lm.yearText;
    top.style.whiteSpace = 'normal'; // 긴 글이라 줄바꿈 허용
    text.append(top);
    els.chip.innerHTML = CLOCK;
    els.chip.append(text);
  } else if (!sil && Number.isFinite(lm.year)) {
    // 칩은 두 줄로 정해 둔다: [해 · 나라/왕조] / [지금부터 약 ~년 전]. 마디 안에서는 줄이 바뀌지 않는다
    const top = document.createElement('span');
    top.className = 'lchip-when';
    const y = document.createElement('b');
    y.textContent = lm.yearText;
    top.append(y);
    if (lm.era) top.append(document.createTextNode(` · ${lm.era}`));
    const ago = document.createElement('span');
    ago.className = 'lchip-ago';
    ago.textContent = `지금부터 약 ${yearsAgo(lm.year)}년 전`;
    const text = document.createElement('span');
    text.className = 'lchip-text';
    text.append(top, ago);
    els.chip.innerHTML = CLOCK;
    els.chip.append(text);
  }
  els.chip.hidden = !els.chip.childNodes.length;
  els.note.textContent = sil ? '' : lm.note;
  els.line.textContent = sil ? '곧 만나요! 그림자를 보고 어디일지 생각해 봐요.' : lm.line;
  // 지구본에서 볼 때도 이름과 나라가 보이게(그림자는 이름 대신 물음)
  els.gcap.innerHTML = '<b class="lgcap-name"></b><span class="lgcap-place"></span>';
  els.gcap.firstChild.textContent = sil ? '어떤 랜드마크일까요?' : lm.name;
  els.gcap.lastChild.textContent = lm.country || lm.place;
  if (miniGlobe.open) miniGlobe.point(lm);
  for (const b of els.shelf.children) b.setAttribute('aria-pressed', b.dataset.id === lm.id ? 'true' : 'false');
}

/** 3D가 없는 랜드마크: 무대에 큰 그림(또는 그림자)을 띄운다 */
function showPicture(lm) {
  const on = !!lm && lm.kind !== 'model';
  els.view.classList.toggle('is-pic', on);
  els.view.classList.toggle('is-sil', on && lm.kind === 'silhouette');
  els.pic.hidden = !on;
  els.badge.hidden = !on;
  if (!on) return;
  if (els.pic.dataset.id !== lm.id) {
    els.pic.dataset.id = lm.id;
    els.pic.removeAttribute('src');
    els.pic.src = lm.pic;
  }
  els.badge.textContent = lm.kind === 'silhouette' ? '어떤 랜드마크일까요? 곧 만나요' : '3D는 준비 중이에요';
}

function showLoading(on, text) {
  els.loading.hidden = !on;
  if (text) els.loadingText.textContent = text;
}
function showMessage(text, canRetry) {
  els.msg.hidden = !text;
  els.msgText.textContent = text || '';
  els.retry.hidden = !canRetry;
  if (text) els.hint.classList.add('is-gone');
}

// ---------- 3D ----------
const H = 2; // 모형 높이(장면 단위)
const BASE_FOV = 32; // 화면에 꼭 맞을 때의 카메라 시야각(확대를 깊게 하면 이 각을 좁힌다)
let three = null; // { THREE, loader, renderer, scene, camera, ground, ... }
let libFailed = false;
const modelCache = new Map(); // id → Promise<THREE.Object3D>
let current = null; // 지금 무대에 올린 모형
let currentId = null;
let selectToken = 0;
let currentPick = null; // 마지막으로 고른 랜드마크(모형을 다 받기 전에도)

async function initThree() {
  if (three) return three;
  let THREE, GLTFLoader;
  try {
    [THREE, { GLTFLoader }] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]);
  } catch (e) {
    libFailed = true;
    throw Object.assign(new Error('lib'), { kind: 'lib' });
  }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (e) {
    throw Object.assign(new Error('webgl'), { kind: 'webgl' });
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // 색을 덜 바래게(ACES보다 돌·지붕 색이 산뜻)
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.02, 100);
  scene.add(camera);

  // 빛: 밝은 하늘빛(위)·흙빛(아래) 반구광 + 카메라를 따라다니는 주광 + 뒤쪽 테두리 빛
  scene.add(new THREE.HemisphereLight(0xe4f3ff, 0xc9b08a, 1.9));
  const target = new THREE.Object3D();
  target.position.set(0, H * 0.45, 0);
  scene.add(target);
  const key = new THREE.DirectionalLight(0xfff3e2, 2.3);
  key.position.set(2.2, 3.0, 0.6); // 카메라 기준 오른쪽 위
  key.target = target;
  camera.add(key);
  const rim = new THREE.DirectionalLight(0xcfe6ff, 1.3);
  rim.position.set(-2.5, 2.5, -9); // 카메라 기준 모형 뒤 왼쪽 위
  rim.target = target;
  camera.add(rim);

  // 바닥의 부드러운 그림자 원
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(30,50,70,0.42)');
  grad.addColorStop(0.6, 'rgba(30,50,70,0.16)');
  grad.addColorStop(1, 'rgba(30,50,70,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(c);
  shadowTex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.002;
  ground.renderOrder = -1;
  scene.add(ground);

  three = { THREE, loader: new GLTFLoader(), renderer, scene, camera, target, ground, shadowTex };
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showMessage('3D 그림이 잠깐 멈췄어요. 화면을 다시 열어 주세요.', false);
  });
  bindControls();
  resize();
  return three;
}

/** 재질 손질: 환경맵이 없으니 금속감을 빼고 거칠게. 성 바실리의 금 십자가만 금빛으로 */
function tidyMaterials(root) {
  const { THREE } = three;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.name === 'gold') {
        m.color = new THREE.Color(0xe9b13a);
        if ('metalness' in m) m.metalness = 0.15;
        if ('roughness' in m) m.roughness = 0.38;
        if (m.emissive) m.emissive = new THREE.Color(0x4a2e00);
      } else {
        if ('metalness' in m) m.metalness = 0;
        if ('roughness' in m) m.roughness = 1;
      }
    }
  });
}

/** 높이를 H로, 바닥을 y=0에, 가운데를 원점에. glTF 정면(+Z)이 처음에 카메라를 본다 */
function normalize(gltfScene) {
  const { THREE } = three;
  const wrap = new THREE.Group();
  wrap.add(gltfScene);
  const box = new THREE.Box3().setFromObject(gltfScene);
  const size = box.getSize(new THREE.Vector3());
  const k = H / Math.max(1e-6, size.y);
  gltfScene.scale.setScalar(k);
  const c = box.getCenter(new THREE.Vector3());
  gltfScene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  wrap.userData.footprint = Math.max(size.x, size.z) * k; // 바닥 너비
  wrap.userData.radiusXZ = Math.hypot(size.x, size.z) * k / 2; // 돌 때 차지하는 반지름
  return wrap;
}

function loadModel(lm, onProgress) {
  if (!modelCache.has(lm.id)) {
    const p = new Promise((ok, fail) => {
      three.loader.load(lm.model, (gltf) => {
        tidyMaterials(gltf.scene);
        ok(normalize(gltf.scene));
      }, (ev) => {
        if (ev && ev.lengthComputable && ev.total) onProgress(ev.loaded / ev.total);
      }, fail);
    });
    p.catch(() => modelCache.delete(lm.id)); // 실패하면 다음에 다시 받게
    modelCache.set(lm.id, p);
  }
  return modelCache.get(lm.id);
}

// ---------- 돌리기·확대 ----------
const view = {
  theta: 0.45, // 옆으로 돈 각(0이면 정면)
  phi: 0.3, // 내려다보는 각(약 17°)
  zoom: 1, // 1 = 화면에 꼭 맞게
  vel: 0, // 손을 뗀 뒤 남은 돌림 빠르기(라디안/초)
  fitDist: 8,
  lastInput: -1e9,
  off: { x: 0, y: 0, z: 0 }, // 옮기기: 카메라가 바라보는 점을 모형 가운데에서 이만큼 옮긴다(두 손가락으로 끌기)
};
const AUTO_SPEED = 0.32; // 저절로 도는 빠르기(라디안/초)
const IDLE_MS = 3000;
const ZOOM_MIN = 0.25; // 약 4배 확대. 모형 안으로 들어가지 않게 가까이 가는 건 멈추고, 그다음은 시야각을 좁혀 당겨 본다
const ZOOM_MAX = 1.7;
const PHI_MIN = 0.02; // 거의 눈높이(땅 밑으로는 안 감)
const PHI_MAX = 1.35; // 약 77° 하늘에서 내려다보기
const clampPhi = (v) => Math.min(PHI_MAX, Math.max(PHI_MIN, v));
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const pointers = new Map();
let pinch0 = null;
let dragLast = null;

function bindControls() {
  const cv = els.canvas;
  // 키보드: ←→ 돌리기, ↑↓ 카메라 오르내리기
  if (!cv.hasAttribute('tabindex')) cv.tabIndex = 0;
  cv.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft') view.theta -= 0.2;
    else if (k === 'ArrowRight') view.theta += 0.2;
    else if (k === 'ArrowUp') view.phi = clampPhi(view.phi + 0.12);
    else if (k === 'ArrowDown') view.phi = clampPhi(view.phi - 0.12);
    else return;
    e.preventDefault();
    view.vel = 0;
    touch();
    wake(true);
    els.hint.classList.add('is-gone');
  });
  cv.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 Safari */ }
    view.vel = 0;
    touch();
    // 마우스: 오른쪽 단추나 Shift를 누른 채 끌면 옮기기
    panMouse = pointers.size === 1 && (e.button === 2 || e.shiftKey);
    if (pointers.size === 1) dragLast = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (pointers.size === 2) { pinch0 = { d: pinchDist(), zoom: view.zoom, mid: pinchMid() }; dragLast = null; }
    els.hint.classList.add('is-gone');
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    touch();
    if (pointers.size >= 2 && pinch0) {
      const d = pinchDist();
      if (d > 0) setZoom(pinch0.zoom * (pinch0.d / d));
      const m = pinchMid(); // 두 손가락 가운데가 움직인 만큼 옮기기
      panBy(m.x - pinch0.mid.x, m.y - pinch0.mid.y);
      pinch0.mid = m;
    } else if (dragLast && panMouse) {
      panBy(e.clientX - dragLast.x, e.clientY - dragLast.y);
      dragLast = { x: e.clientX, y: e.clientY, t: performance.now() };
      view.vel = 0;
    } else if (dragLast) {
      const now = performance.now();
      const w = Math.max(200, cv.clientWidth);
      const dx = e.clientX - dragLast.x;
      const dy = e.clientY - dragLast.y;
      const dth = -(dx / w) * Math.PI * 1.6;
      view.theta += dth;
      const h = Math.max(200, cv.clientHeight);
      view.phi = clampPhi(view.phi + (dy / h) * Math.PI * 0.9); // 위아래로 끌면 카메라가 오르내림
      const dt = Math.max(1, now - dragLast.t) / 1000;
      view.vel = view.vel * 0.4 + (dth / dt) * 0.6;
      dragLast = { x: e.clientX, y: e.clientY, t: now };
    }
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = null;
    if (pointers.size === 1) {
      const [p] = pointers.values();
      dragLast = { x: p.x, y: p.y, t: performance.now() };
      view.vel = 0;
    } else if (pointers.size === 0) {
      if (!dragLast || performance.now() - dragLast.t > 80) view.vel = 0; // 멈췄다 뗐으면 관성 없음
      view.vel = Math.max(-6, Math.min(6, view.vel));
      dragLast = null;
    }
    touch();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('lostpointercapture', (e) => { if (pointers.has(e.pointerId)) up(e); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    touch();
    setZoom(view.zoom * Math.exp(e.deltaY * 0.0015));
  }, { passive: false });
}
let panMouse = false;
function pinchMid() {
  const [a, b] = [...pointers.values()];
  return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
}
/** 화면에서 (dx, dy) 픽셀 끈 만큼 모형이 손가락을 따라오게, 바라보는 점을 반대로 옮긴다 */
function panBy(dx, dy) {
  if (!three || (!dx && !dy)) return;
  const { camera } = three;
  const m = Math.min(1, (view.minDist || 0) / view.fitDist);
  const d = view.fitDist * Math.max(view.zoom, m);
  const h = Math.max(1, els.canvas.clientHeight);
  const k = (2 * d * Math.tan((camera.fov * Math.PI) / 360)) / h; // 픽셀 하나가 장면에서 몇 단위인지
  const st = Math.sin(view.theta), ct = Math.cos(view.theta), sp = Math.sin(view.phi), cp = Math.cos(view.phi);
  const o = view.off;
  // 화면 오른쪽 = (cosθ, 0, -sinθ), 화면 위 = (-sinφ·sinθ, cosφ, -sinφ·cosθ)
  o.x += -dx * k * ct + dy * k * (-sp * st);
  o.y += dy * k * cp;
  o.z += dx * k * st + dy * k * (-sp * ct);
  // 모형 밖으로 너무 멀리 가지 않게
  const lim = Math.max(H, (current && current.userData.radiusXZ) || 0.6) * 0.9;
  const len = Math.hypot(o.x, o.y, o.z);
  if (len > lim) { o.x *= lim / len; o.y *= lim / len; o.z *= lim / len; }
  wake(true);
}
function pinchDist() {
  const [a, b] = [...pointers.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
}
function setZoom(z) { view.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)); }
function touch() { view.lastInput = performance.now(); wake(); }

function fit() {
  if (!three || !current) return;
  const { camera } = three;
  const vfov = (BASE_FOV * Math.PI) / 180;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  const r = current.userData.radiusXZ || 0.6;
  const dv = (H * 0.62) / Math.tan(vfov / 2); // 위아래가 들어가게(여백 조금)
  const dh = (r * 1.05) / Math.tan(hfov / 2); // 돌 때도 옆이 거의 잘리지 않게
  view.fitDist = Math.max(dv, dh) + r * 0.2;
  // 이보다 가까이 가면 카메라가 모형 안으로 들어간다
  view.minDist = Math.max(r, H * 0.6) * 1.2 + 0.05;
}

function resize() {
  if (!three) return;
  const { renderer, camera } = three;
  const r = els.view.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width));
  const h = Math.max(1, Math.round(r.height));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fit();
  wake(true);
}

// ---------- 그리기 고리 ----------
let raf = 0;
let lastT = 0;
let lastDraw = 0;
let forceDraw = true;
function wake(force) {
  if (force) forceDraw = true;
  if (!raf && !document.hidden) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
}
function frame(t) {
  raf = 0;
  if (!three) return;
  const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000));
  lastT = t;
  const interacting = pointers.size > 0;
  const idle = t - view.lastInput > IDLE_MS;
  let moving = interacting;
  if (!interacting && Math.abs(view.vel) > 0.01) {
    view.theta += view.vel * dt;
    view.vel *= Math.pow(0.04, dt); // 관성이 부드럽게 줄어든다
    moving = true;
  } else if (!interacting) {
    view.vel = 0;
  }
  const auto = !interacting && idle && !reduceMotion && current;
  if (auto) view.theta += AUTO_SPEED * dt;
  // 저절로 돌 때는 약 30fps로 아낀다
  const due = moving || forceDraw || (auto && t - lastDraw >= 32);
  if (due) { draw(); lastDraw = t; forceDraw = false; }
  if (moving || auto || (!idle && current)) raf = requestAnimationFrame(frame);
}
function draw() {
  const { renderer, scene, camera, target } = three;
  // 확대: 먼저 다가가고, 더 가까이 못 가면 시야각을 좁혀 당겨 본다
  const m = Math.min(1, (view.minDist || 0) / view.fitDist);
  const d = view.fitDist * Math.max(view.zoom, m);
  const fov = view.zoom >= m ? BASE_FOV
    : (2 * Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) * (view.zoom / m)) * 180) / Math.PI;
  if (Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const cp = Math.cos(view.phi);
  const c = target.position, o = view.off;
  camera.position.set(
    c.x + o.x + d * cp * Math.sin(view.theta),
    c.y + o.y + d * Math.sin(view.phi),
    c.z + o.z + d * cp * Math.cos(view.theta),
  );
  camera.lookAt(c.x + o.x, c.y + o.y, c.z + o.z);
  renderer.render(scene, camera);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(true);
});
// 크게 보기: 칩·카드·이야기를 숨기고 무대가 화면을 채운다(무대 크기가 바뀌면 ResizeObserver가 다시 맞춘다)
const lapp = document.querySelector('.lapp');
function setBig(on) {
  lapp.classList.toggle('is-big', on);
  els.big.setAttribute('aria-pressed', String(on));
  els.big.setAttribute('aria-label', on ? '작게 보기' : '크게 보기');
}
els.big.addEventListener('click', () => setBig(!lapp.classList.contains('is-big')));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lapp.classList.contains('is-big')) setBig(false); });
if ('ResizeObserver' in window) new ResizeObserver(() => resize()).observe(els.view);
else window.addEventListener('resize', resize);

// ---------- 작은 지구본: 고른 랜드마크가 어디 있는지 ----------
// 설명 칸의 '지구본에서 보기'를 누르면 설명 대신 보인다. 장난감 지구본 바탕(PATHS.relief)에 핀 하나.
// 그리기는 돌아가는 동안·손으로 돌리는 동안만. 처음 열 때 three를 받는다(3D 무대와 같은 모듈).
const miniGlobe = {
  open: false, g: null, anim: 0, lm: null, zoom: 1, base: 4.4,
  async init() {
    if (this.g) return this.g;
    const THREE = await import('three');
    const renderer = new THREE.WebGLRenderer({ canvas: els.gcanvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
    camera.position.set(0, 0, this.base);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8e4f0, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(-2, 2, 4);
    scene.add(sun);
    const globe = new THREE.Group();
    scene.add(globe);
    const tex = await new Promise((ok, fail) => new THREE.TextureLoader().load(versioned(PATHS.relief), ok, undefined, fail));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshLambertMaterial({ map: tex }));
    globe.add(ball);
    // 다른 랜드마크: 작은 점(흰 점 + 남색 테두리). 지금 지역 밖은 흐리게
    const dotGeo = new THREE.CircleGeometry(1, 20);
    const rimGeo = new THREE.CircleGeometry(1.45, 20);
    const matOn = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const matOff = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, toneMapped: false });
    const rimOn = new THREE.MeshBasicMaterial({ color: 0x1b2350, toneMapped: false });
    const rimOff = new THREE.MeshBasicMaterial({ color: 0x1b2350, transparent: true, opacity: 0.3, toneMapped: false });
    const dots = [];
    for (const lm of ALL_ITEMS) {
      const n = this.vec(THREE, lm);
      if (!n) continue;
      const d = new THREE.Group();
      const rim = new THREE.Mesh(rimGeo, rimOn);
      const core = new THREE.Mesh(dotGeo, matOn);
      core.position.z = 0.05; // 테두리 위로(점은 아주 작게 줄여 쓰므로 단위가 크다)
      d.add(rim, core);
      d.position.copy(n).multiplyScalar(1.002);
      d.lookAt(n.clone().multiplyScalar(2));
      d.userData = { id: lm.id, region: lm.region, n, rim, core };
      globe.add(d);
      dots.push(d);
    }
    // 지금 랜드마크: 큰 핀(땅에 꽂힌 막대 + 산호색 머리 + 흰 테두리 원)
    const pin = new THREE.Group();
    const red = new THREE.MeshLambertMaterial({ color: 0xff5a4e, emissive: 0x5a0d08 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 10), new THREE.MeshLambertMaterial({ color: 0x5b6676 }));
    stem.position.y = 0.08;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 14), red);
    head.position.y = 0.18;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.055, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    pin.add(stem, head, ring);
    globe.add(pin);
    this.g = { THREE, renderer, scene, camera, globe, pin, tex, ball, dots, mats: { matOn, matOff, rimOn, rimOff } };
    this.bind();
    if ('ResizeObserver' in window) new ResizeObserver(() => this.resize()).observe(els.globe);
    this.resize();
    return this.g;
  },
  /** 위도·경도 → 지구본 겉면의 점(반지름 1) */
  vec(THREE, lm) {
    if (!Number.isFinite(lm.lat) || !Number.isFinite(lm.lon)) return null;
    const la = THREE.MathUtils.degToRad(lm.lat), lo = THREE.MathUtils.degToRad(lm.lon);
    return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
  },
  bind() {
    const cv = els.gcanvas;
    const ptrs = new Map();
    let drag = null, pinch = null, moved = 0;
    cv.addEventListener('pointerdown', (e) => {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      cancelAnimationFrame(this.anim); this.anim = 0;
      if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY }; moved = 0; }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.zoom }; drag = null; moved = 99; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 0) this.setZoom(pinch.z * (d / pinch.d));
        this.draw();
      } else if (drag) {
        const g = this.g.globe;
        const k = 3.2 / Math.max(160, cv.clientWidth) / this.zoom;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        moved += Math.abs(dx) + Math.abs(dy);
        g.rotation.y += dx * k;
        g.rotation.x = Math.max(-1.4, Math.min(1.4, g.rotation.x + dy * k));
        drag = { x: e.clientX, y: e.clientY };
        this.draw();
      }
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (ptrs.size === 0) {
        if (drag && moved < 8 && e.type === 'pointerup') this.tap(e.clientX, e.clientY);
        drag = null;
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.002)); this.draw(); }, { passive: false });
  },
  /** 탭한 자리에서 가장 가까운 점(손가락 크기 반경 안, 앞면만)을 고른다 */
  tap(cx, cy) {
    const { THREE, camera, dots, globe } = this.g;
    const r = els.gcanvas.getBoundingClientRect();
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    let best = null, bestD = 26;
    globe.updateMatrixWorld();
    for (const d of dots) {
      d.getWorldPosition(v);
      w.copy(v).normalize();
      if (w.dot(camera.position.clone().sub(v).normalize()) < 0.15) continue; // 뒤쪽
      v.project(camera);
      const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height;
      const dist = Math.hypot(sx - cx, sy - cy);
      if (dist < bestD) { bestD = dist; best = d.userData.id; }
    }
    if (best && best !== currentPick) select(best);
  },
  setZoom(z) {
    this.zoom = Math.min(9, Math.max(0.85, z));
    this.applyZoom();
  },
  applyZoom() {
    if (!this.g) return;
    const { camera, pin, dots } = this.g;
    const dist = 1 + (this.base - 1) / this.zoom;
    camera.position.set(0, 0, dist);
    camera.near = Math.max(0.005, (dist - 1) * 0.2);
    camera.updateProjectionMatrix();
    // 핀·점은 화면에서 늘 비슷한 크기로
    const k = (dist - 1) / (this.base - 1);
    pin.scale.setScalar(Math.max(0.12, k));
    const dr = 0.02 * Math.max(0.12, k);
    for (const d of dots) d.scale.setScalar(dr);
  },
  resize() {
    if (!this.g) return;
    const r = els.gcanvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    this.g.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.g.renderer.setSize(w, h, false);
    this.g.camera.aspect = w / h;
    // 지구본 전체가 칸의 짧은 쪽에 꼭 맞게
    this.base = 4.4 * (w >= h ? 1 : h / w);
    this.applyZoom();
    this.draw();
  },
  /** 지역 칩에 맞춰 점을 진하게/흐리게 */
  tint(regionId) {
    const { dots, mats } = this.g;
    for (const d of dots) {
      const on = regionId === ALL || d.userData.region === regionId;
      d.userData.core.material = on ? mats.matOn : mats.matOff;
      d.userData.rim.material = on ? mats.rimOn : mats.rimOff;
      d.visible = d.userData.id !== (this.lm && this.lm.id);
    }
  },
  /** (lat, lon)이 앞으로 오고 zoom만큼 다가가게 부드럽게 돌린다 */
  goTo(lat, lon, zoom) {
    const { THREE, globe } = this.g;
    const la = THREE.MathUtils.degToRad(lat), lo = THREE.MathUtils.degToRad(lon);
    // 회전(Y 먼저, 다음 X): 이 자리가 카메라(+Z) 쪽으로. 멀리서 볼 때는 자리를 조금 위에 둬 핀이 비스듬히 보이게
    let ty = -Math.PI / 2 - lo;
    const tx = zoom < 2 ? la - 0.42 / Math.max(1, zoom) : la - 0.02;
    const y0 = globe.rotation.y, x0 = globe.rotation.x, z0 = this.zoom;
    ty = y0 + Math.atan2(Math.sin(ty - y0), Math.cos(ty - y0)); // 짧은 쪽으로
    cancelAnimationFrame(this.anim);
    if (reduceMotion) { globe.rotation.set(tx, ty, 0); this.setZoom(zoom); this.draw(); return; }
    const t0 = performance.now(), dur = 1000;
    const step = (t) => {
      const u = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - u, 3);
      globe.rotation.set(x0 + (tx - x0) * e, y0 + (ty - y0) * e, 0);
      this.setZoom(Math.exp(Math.log(z0) + (Math.log(zoom) - Math.log(z0)) * e));
      this.draw();
      this.anim = u < 1 ? requestAnimationFrame(step) : 0;
    };
    this.anim = requestAnimationFrame(step);
  },
  /** 랜드마크 자리에 핀을 꽂고 그 지역 크기로 다가간다 */
  point(lm) {
    this.lm = lm;
    if (!this.g || !lm) return;
    const { THREE, pin } = this.g;
    const n = this.vec(THREE, lm);
    if (!n) return;
    pin.position.copy(n);
    pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    this.tint(region);
    const r = REGION_BY.get(lm.region);
    // 대한민국처럼 가까이 보는 지역은 지역 가운데를 보여 줘 몰려 있는 점이 한눈에 들어오게
    if (r && r.zoom >= 3) this.goTo(r.lat, r.lon, r.zoom);
    else this.goTo(lm.lat, lm.lon, (r && r.zoom) || 1);
  },
  /** 지역 칩을 눌렀을 때: 그 지역 가운데로(전체면 지금 랜드마크로, 지구본 전체가 보이게) */
  showRegion(id, fromTap) {
    if (!this.g) return;
    this.tint(id);
    if (!fromTap) { this.draw(); return; }
    const r = REGION_BY.get(id);
    if (r) this.goTo(r.lat, r.lon, r.zoom);
    else if (this.lm) this.goTo(this.lm.lat, this.lm.lon, 1);
  },
  draw() { if (this.g && this.open) this.g.renderer.render(this.g.scene, this.g.camera); },
  async setOpen(on, lm) {
    this.open = on;
    els.globe.hidden = !on;
    els.text.hidden = on;
    els.gbtn.setAttribute('aria-pressed', String(on));
    els.gbtnText.textContent = on ? '설명 보기' : '지구본에서 보기';
    els.info.classList.toggle('is-globe', on);
    if (!on) { cancelAnimationFrame(this.anim); this.anim = 0; return; }
    try {
      const first = !this.g;
      await this.init();
      if (first && lm) this.g.globe.rotation.set(0.3, -Math.PI / 2 - ((lm.lon + 70) * Math.PI) / 180, 0); // 옆에서 돌아오며 보이게
      this.resize();
      this.point(lm);
    } catch (e) {
      console.warn('[landmarks] 지구본을 못 열었어요', e);
      els.gcap.textContent = '지구본을 열지 못했어요. 인터넷을 확인해 주세요.';
    }
  },
};
els.gbtn.addEventListener('click', () => {
  const lm = ALL_ITEMS.find((x) => x.id === currentPick);
  miniGlobe.setOpen(!miniGlobe.open, lm);
});

// ---------- 고르기 ----------
async function select(id) {
  const lm = ALL_ITEMS.find((x) => x.id === id) || ALL_ITEMS[0];
  currentPick = lm.id;
  renderInfo(lm);
  revealCard(lm.id);
  // 주소에 기억(뒤로 가기 기록은 늘리지 않음)
  try {
    const u = new URL(location.href);
    u.searchParams.set('l', lm.id);
    history.replaceState(null, '', u.toString());
  } catch (e) { /* 무시 */ }
  if (lm.kind !== 'model') {
    // 3D가 없는 랜드마크: 받던 모형은 잊고(토큰), 무대의 모형을 내리고 그림을 띄운다. three.js는 받지 않는다
    ++selectToken;
    showLoading(false);
    showMessage('');
    if (three && current) { three.scene.remove(current); current = null; currentId = null; wake(true); }
    showPicture(lm);
    return;
  }
  showPicture(null);
  if (lm.id === currentId && current) return;
  const token = ++selectToken;
  showMessage('');
  if (libFailed) { showMessage('3D 도구를 받지 못했어요. 인터넷을 확인하고 다시 해 봐요.', true); return; }

  if (!three) showLoading(true, '불러오는 중…'); // three.js를 받는 동안에도 기다리는 표시
  try {
    await initThree();
  } catch (e) {
    showLoading(false);
    if (e.kind === 'webgl') showMessage('이 기기에서는 3D 그림을 열 수 없어요. 이야기는 그대로 읽을 수 있어요.', false);
    else showMessage('3D 도구를 받지 못했어요. 인터넷을 확인하고 다시 해 봐요.', true);
    return;
  }
  if (token !== selectToken) return;

  // 지금 모형을 내린다(기억해 둔 모형이라 지우지 않는다)
  if (current) { three.scene.remove(current); current = null; currentId = null; wake(true); }
  const cached = modelCache.has(lm.id);
  if (!cached) showLoading(true, '불러오는 중…');
  let model;
  try {
    model = await loadModel(lm, (f) => {
      if (token === selectToken) showLoading(true, `불러오는 중… ${Math.round(f * 100)}%`);
    });
  } catch (err) {
    console.warn('[landmarks] 모형을 못 읽었어요', lm.model, err);
    if (token === selectToken) {
      showLoading(false);
      showMessage('모형을 불러오지 못했어요. 인터넷을 확인하고 다시 해 봐요.', true);
    }
    return;
  }
  if (token !== selectToken) return;
  showLoading(false);
  current = model;
  currentId = lm.id;
  three.scene.add(model);
  const fp = model.userData.footprint || 1;
  three.ground.scale.set(fp * 1.5, fp * 1.5, 1);
  view.theta = 0.45;
  view.phi = 0.18;
  view.zoom = 1;
  view.off = { x: 0, y: 0, z: 0 };
  view.vel = 0;
  view.lastInput = -1e9; // 바로 천천히 돌기 시작
  fit();
  wake(true);
}

els.retry.addEventListener('click', () => {
  libFailed = false;
  const id = currentId || new URLSearchParams(location.search).get('l');
  currentId = null;
  select(id);
});

// 화면을 떠날 때: 기억해 둔 모형의 기하·재질·텍스처와 그리기 판을 모두 버린다
function disposeAll() {
  if (!three) return;
  cancelAnimationFrame(raf);
  for (const p of modelCache.values()) {
    p.then((root) => {
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry && o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) m[k] && m[k].dispose();
          m.dispose();
        }
      });
    }).catch(() => {});
  }
  modelCache.clear();
  three.ground.geometry.dispose();
  three.ground.material.dispose();
  three.shadowTex.dispose();
  three.renderer.dispose();
  three = null;
}
function disposeGlobe() {
  const g = miniGlobe.g;
  if (!g) return;
  cancelAnimationFrame(miniGlobe.anim);
  g.scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  g.tex.dispose();
  g.renderer.dispose();
  miniGlobe.g = null;
}
window.addEventListener('pagehide', (e) => { if (!e.persisted) { disposeAll(); disposeGlobe(); } });

// ---------- 시작 ----------
// 사건 목록(events.json)을 읽은 뒤 카드를 만든다(해·이야기는 거기서만 가져온다)
(async () => {
  ALL_ITEMS = await buildList();
  renderRegions();
  renderCards();
  // ?l=id 로 바로 열면 그 랜드마크의 지역 칩을 고른다. 없으면 '전체'
  const first = ALL_ITEMS.find((x) => x.id === new URLSearchParams(location.search).get('l'));
  setRegion(first ? first.region : ALL, false);
  select(first ? first.id : ALL_ITEMS[0].id);
  requestAnimationFrame(() => revealCard(currentPick));
})();
