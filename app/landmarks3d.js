// 지구본 위 3D 랜드마크(시험판: 첨성대).
// - three.js를 따로 받지 않고, globe.gl 안에 묶인 three의 생성자를 기본 물체(objectThreeObject 기본값)에서 꺼내 쓴다.
// - 모형은 국가유산청·Flow 도면의 비율(높이 약 9.2m, 아래 지름 약 4.9m, 위 지름 약 2.9m, 27단, 가운데 남쪽 창, 위에 2단 정자석)을
//   따라 직접 만든 단순한 덩어리. 지구본에서 보이도록 실제보다 아주 크게 키운다(높이 SCALE 단위, 지구 반지름 100).
// - 좌표계: globe.gl objects 층은 물체의 +Z를 하늘, +Y를 북쪽, +X를 동쪽으로 세운다(globe.gl 2.46.2 소스 확인).

const SCALE = 3.2; // 첨성대 전체 높이를 지구본 단위로(지구 반지름 100). 아이가 확대할 수 있는 가장 가까운 거리에서도 보이게 크게

/** globe.gl 기본 물체에서 three 생성자 꺼내기 */
export function threeFrom(g) {
  const proto = g.objectThreeObject();
  const geo = proto.geometry;
  return {
    Mesh: proto.constructor,
    BufferGeometry: Object.getPrototypeOf(geo.constructor.prototype).constructor,
    Attr: geo.attributes.position.constructor,
    Material: proto.material.constructor, // MeshLambertMaterial
  };
}

/** 삼각형 묶음: 위치·법선·색 배열에 더해 간다 */
function makeBuf() {
  return { p: [], n: [], c: [] };
}
function tri(buf, a, b, c, na, nb, nc, col) {
  buf.p.push(...a, ...b, ...c);
  buf.n.push(...na, ...nb, ...nc);
  for (let i = 0; i < 3; i++) buf.c.push(...col);
}
function quad(buf, a, b, c, d, n, col) {
  tri(buf, a, b, c, n, n, n, col);
  tri(buf, a, c, d, n, n, n, col);
}
/** 축에 나란한 상자(가운데 cx,cy, 바닥 z0, 크기 sx,sy,h) */
function box(buf, cx, cy, z0, sx, sy, h, col) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z1 = z0 + h;
  quad(buf, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col);
  quad(buf, [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [0, 0, -1], col);
  quad(buf, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col);
  quad(buf, [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [0, 1, 0], col);
  quad(buf, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], col);
  quad(buf, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0], col);
}
/** Z축을 도는 몸통(profile: [반지름, 높이] 아래→위). 단마다 색을 조금씩 바꿔 돌 쌓은 줄이 보이게 */
function lathe(buf, profile, seg, colorAt) {
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, z0] = profile[i];
    const [r1, z1] = profile[i + 1];
    const slope = (r0 - r1) / (z1 - z0); // 법선의 z 성분(안쪽으로 좁아지면 위를 조금 본다)
    const col = colorAt(i);
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const nl = Math.hypot(1, slope);
      const n0 = [c0 / nl, s0 / nl, slope / nl], n1 = [c1 / nl, s1 / nl, slope / nl];
      const p00 = [r0 * c0, r0 * s0, z0], p01 = [r0 * c1, r0 * s1, z0];
      const p10 = [r1 * c0, r1 * s0, z1], p11 = [r1 * c1, r1 * s1, z1];
      tri(buf, p00, p01, p11, n0, n1, n1, col);
      tri(buf, p00, p11, p10, n0, n1, n0, col);
    }
  }
}

function toMesh(T, buf) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Attr(buf.p, 3));
  geo.setAttribute('normal', new T.Attr(buf.n, 3));
  geo.setAttribute('color', new T.Attr(buf.c, 3));
  return new T.Mesh(geo, new T.Material({ vertexColors: true }));
}

/** 첨성대 (미터 단위로 그리고 SCALE로 줄인다) */
export function buildCheomseongdae(T) {
  const H = 9.2;
  const k = SCALE / H;
  const m = (v) => v * k;
  const buf = makeBuf();
  const stone = [0.86, 0.79, 0.64];
  const stone2 = [0.8, 0.72, 0.57];
  const dark = [0.16, 0.13, 0.1];
  // 기단 2단(정사각형)
  box(buf, 0, 0, 0, m(5.35), m(5.35), m(0.2), stone2);
  box(buf, 0, 0, m(0.2), m(5.0), m(5.0), m(0.2), stone);
  // 몸통: 아래는 거의 곧게, 위로 갈수록 오목하게 좁아지는 병 모양(27단)
  const z0 = 0.4, z1 = 8.5, courses = 27;
  const prof = [];
  for (let i = 0; i <= courses; i++) {
    const t = i / courses;
    const r = 2.465 - 1.04 * (1 - Math.pow(1 - t, 1.9)); // 4.93m → 2.85m
    prof.push([m(r), m(z0 + (z1 - z0) * t)]);
  }
  lathe(buf, prof, 28, (i) => (i % 2 ? stone : stone2));
  // 가운데 남쪽(−Y) 네모 창
  const wz = z0 + (z1 - z0) * (13 / 27);
  const rw = 2.465 - 1.04 * (1 - Math.pow(1 - 13.5 / 27, 1.9));
  box(buf, 0, -m(rw) + m(0.02), m(wz), m(1.0), m(0.12), m(1.0), dark);
  // 위 정자석 2단: 네모 틀(긴 돌 넷)
  const s = 3.06, w = 0.3, h = 0.3;
  for (let tier = 0; tier < 2; tier++) {
    const zt = m(z1 + tier * h);
    box(buf, 0, m(s / 2 - w / 2), zt, m(s), m(w), m(h), stone);
    box(buf, 0, -m(s / 2 - w / 2), zt, m(s), m(w), m(h), stone);
    box(buf, m(s / 2 - w / 2), 0, zt, m(w), m(s - 2 * w), m(h), stone2);
    box(buf, -m(s / 2 - w / 2), 0, zt, m(w), m(s - 2 * w), m(h), stone2);
  }
  return toMesh(T, buf);
}

// ---- GLB 모형 (사진으로 만든 3D 파일) ----
// three 모듈과 GLTFLoader는 처음 필요할 때만 받는다(index.html import map: globe.gl 안의 three와 같은 r185).
let libP = null;
function lib() {
  if (!libP) {
    libP = Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')])
      .then(([THREE, m]) => ({ THREE, loader: new m.GLTFLoader() }));
  }
  return libP;
}
const glbCache = new Map(); // 주소 → Promise<{ THREE, scene }>
function loadGlb(url) {
  if (!glbCache.has(url)) {
    glbCache.set(url, lib().then(({ THREE, loader }) => new Promise((ok, fail) => {
      loader.load(url, (gltf) => {
        gltf.scene.traverse((o) => {
          if (o.isMesh && o.material) {
            // 환경맵이 없어 금속 재질은 검게 나온다: 돌은 금속이 아니게
            if ('metalness' in o.material) o.material.metalness = 0;
            if ('roughness' in o.material) o.material.roughness = 1;
          }
        });
        ok({ THREE, scene: gltf.scene });
      }, undefined, fail);
    })));
  }
  return glbCache.get(url);
}
/**
 * GLB를 지구본 좌표에 맞춘다: glTF는 +Y가 위, 정면이 +Z → 회전해서 +Z가 하늘, 정면이 남쪽(−Y).
 * 바닥 가운데를 원점에 두고 높이를 SCALE로 맞춘다. 기하·재질은 캐시와 함께 쓴다(지우지 않는다).
 */
async function glbModel(url) {
  const { THREE, scene } = await loadGlb(url);
  const inner = scene.clone(true);
  inner.rotation.x = Math.PI / 2;
  const wrap = new THREE.Group();
  wrap.add(inner);
  wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrap);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -c.y, -box.min.z);
  wrap.scale.setScalar(SCALE / Math.max(1e-6, box.max.z - box.min.z));
  return wrap;
}
/** 빈 그릇을 바로 돌려주고, GLB가 오면 그 안에 넣는다. 못 받으면 손으로 만든 모형을 넣는다 */
function glbBuilder(url, fallback) {
  return (T) => {
    const holder = new T.Mesh(); // 기하가 비어 있어 보이지 않는 그릇
    glbModel(url)
      .then((m) => holder.add(m))
      .catch((err) => {
        console.warn('[landmarks3d] GLB를 못 읽어 단순 모형으로 바꿉니다', url, err);
        holder.add(fallback(T));
      });
    return holder;
  };
}

/** 지구본에 세울 랜드마크 목록. from: 이 해부터 보인다(사건 해) */
export const LANDMARKS = [
  // 모형: CC0 사진(Wikimedia Commons "Cheomseongdae Observatory 01.jpg")으로 Meshy 7에서 만들고, 닫힌 면으로 다시 감싸 삼각형 3,000개로 줄인 뒤 원본의 색·요철을 텍스처로 구움
  { id: 'cheomseongdae', name: '첨성대', event: 'e-cheomseongdae-632', lat: 35.8347, lng: 129.2190, from: 632,
    build: glbBuilder(`app/models/cheomseongdae.glb?v=${encodeURIComponent(globalThis.HG_BUILD || '')}`, buildCheomseongdae) },
];

/**
 * 3D로 돌려 보기 창: 모형 하나를 가운데 두고 손가락으로 돌린다(손을 떼면 천천히 저절로 돈다).
 * K: globe.three() — 장면·카메라·그리기·빛 생성자는 지구본 것을 그대로 쓴다.
 */
export function openViewer(K, lm) {
  const wrap = document.createElement('div');
  wrap.className = 'viewer3d';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-label', `${lm.name} 3D`);
  const head = document.createElement('div');
  head.className = 'viewer3d-head';
  const title = document.createElement('h2');
  title.textContent = lm.name;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'viewer3d-close';
  close.textContent = '닫기';
  head.append(title, close);
  const canvas = document.createElement('canvas');
  canvas.className = 'viewer3d-canvas';
  const hint = document.createElement('p');
  hint.className = 'viewer3d-hint';
  hint.textContent = '손가락으로 밀어서 돌려 보세요';
  wrap.append(head, canvas, hint);
  document.body.appendChild(wrap);

  const renderer = new K.Renderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new K.Scene();
  const [Ambient, Directional] = K.Lights;
  if (Ambient) scene.add(new Ambient(0xffffff, 0.8));
  if (Directional) {
    const sun = new Directional(0xffffff, 2.6);
    sun.position.set(3, -4, 6);
    scene.add(sun);
  }
  const holder = new K.Mesh(); // 빈 그릇(돌리기용)
  const model = lm.build(K);
  model.position.z = -SCALE / 2; // 가운데가 돌림 중심에 오게
  holder.add(model);
  holder.rotation.x = -Math.PI / 2 + 0.35; // +Z(하늘)를 화면 위로, 조금 내려다보게
  scene.add(holder);
  const cam = new K.Camera(35, 1, 0.1, 100);
  cam.position.set(0, 0, SCALE * 2.6);

  let spin = 0.6; // 저절로 도는 빠르기(라디안/초)
  let yaw = 0.4;
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw }; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 Safari */ } });
  canvas.addEventListener('pointermove', (e) => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) * 0.012; });
  const up = () => { drag = null; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  function size() {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    cam.aspect = r.width / Math.max(1, r.height);
    cam.updateProjectionMatrix();
  }
  size();
  window.addEventListener('resize', size);
  let last = performance.now();
  let raf = 0;
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!drag) yaw += spin * dt;
    holder.rotation.z = yaw; // 위아래 축(+Z)을 중심으로 돈다
    renderer.render(scene, cam);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function done() {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', size);
    // 모형의 기하·재질은 지구본과 함께 쓰므로 지우지 않는다. 이 창의 그리기 판만 버린다
    renderer.dispose();
    renderer.forceContextLoss();
    wrap.remove();
  }
  close.addEventListener('click', done);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) done(); });
}
