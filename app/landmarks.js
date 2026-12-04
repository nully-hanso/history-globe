// 랜드마크 화면: 지역 칩으로 거르고, 옆으로 미는 카드 한 줄에서 하나를 골라 3D 모형을 손가락으로 돌려 본다.
// - 랜드마크를 더하려면 LANDMARKS에 한 줄(지역 region 포함)과 app/models/의 GLB만 더하면 된다. 칩·카드는 저절로 생긴다.
// - three r185 + GLTFLoader(import map, index.html과 같은 판). 처음 필요할 때 받는다.
// - 모형은 한 번 받으면 기억해 두고(바꿔 볼 때 다시 받지 않게), 화면을 떠날 때 모두 버린다.
// - 그리기는 필요할 때만: 손으로 돌리는 동안은 매 프레임, 저절로 돌 때는 약 30fps, 숨겨지면 멈춘다.

import { checkVersion, preventPageGestures } from './shell.js';
import { BUILD, CONTINENTS, versioned } from './config.js';

preventPageGestures();
checkVersion();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

const NOW_YEAR = 2026;
const V = `?v=${encodeURIComponent(BUILD)}`;

/**
 * 화면에 보여 줄 랜드마크. 더할 때는 아래 칸을 모두 채운다.
 * - region: 지구본 화면 대륙 칩과 같은 id(config.js CONTINENTS: east-asia·europe·middle-east·africa·americas·oceania)
 * - acc: 카드 색(honey·sky·coral·mint·grape), year: '지금부터 약 ~년 전' 계산에 쓰는 처음 지은 해
 * - era: 그때의 나라·왕조 이름(장소 줄과 겹치지 않게), note: 누가·왜 지었는지 짧게
 */
const LANDMARKS = [
  {
    id: 'cheomseongdae', name: '첨성대', region: 'east-asia', acc: 'honey', model: `app/models/cheomseongdae.glb${V}`,
    place: '대한민국 경주', era: '신라', yearText: '632년', year: 632, note: '선덕여왕 때 하늘을 살피려고 지었어요',
    line: '하늘의 별을 살피던 곳으로 알려진 돌탑이에요.',
    icon: '<svg class="lcard-ico" viewBox="0 0 60 70" aria-hidden="true"><rect x="9" y="61" width="42" height="6" rx="2" fill="#F4ECDC"/><path d="M14 61c0-14 4-26 9-38h14c5 12 9 24 9 38z" fill="#FFF6E2"/><g stroke="#D9C59E" stroke-width="1.6"><path d="M15 54h30M16.5 47h27M18.5 40h23M20.5 33h19M22.5 27h15"/></g><rect x="26" y="37" width="8" height="7" rx="1" fill="#6B5636"/><rect x="20" y="17" width="20" height="6" rx="1.5" fill="#F4ECDC"/><rect x="21.5" y="12" width="17" height="5" rx="1.5" fill="#FFF6E2"/><path d="M47 9l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8-2.1-1.9 2.8-.3z" fill="#fff"/></svg>',
  },
  {
    id: 'dabotap', name: '다보탑', region: 'east-asia', acc: 'sky', model: `app/models/dabotap.glb${V}`,
    place: '대한민국 경주', era: '통일 신라', yearText: '751년', year: 751, note: '김대성이 불국사를 지을 때 세웠어요',
    line: '10원짜리 동전에 있는 탑이에요. 돌사자가 네 마리 있었는데 지금은 한 마리만 남았어요.',
    icon: '<svg class="lcard-ico" viewBox="0 0 60 70" aria-hidden="true"><rect x="8" y="61" width="44" height="6" rx="2" fill="#EEF2FA"/><rect x="13" y="51" width="34" height="10" fill="#FFFFFF"/><g fill="#C9D3E8"><rect x="15" y="52" width="3" height="9"/><rect x="28.5" y="52" width="3" height="9"/><rect x="42" y="52" width="3" height="9"/></g><path d="M9 51h42l-4-5H13z" fill="#FFFFFF"/><rect x="18" y="38" width="24" height="8" fill="#F3F6FC"/><path d="M14 38h32l-3-4H17z" fill="#FFFFFF"/><path d="M21 34l9-8 9 8z" fill="#EEF2FA"/><rect x="24" y="22" width="12" height="5" rx="1" fill="#FFFFFF"/><path d="M30 22V8" stroke="#E2E8F4" stroke-width="2.6" stroke-linecap="round"/><g fill="#FFFFFF"><circle cx="30" cy="17" r="2.6"/><circle cx="30" cy="11" r="2.2"/></g></svg>',
  },
  {
    id: 'stbasil', name: '성 바실리 대성당', region: 'europe', acc: 'coral', model: `app/models/stbasil.glb${V}`,
    place: '러시아 모스크바 붉은 광장', era: '러시아 차르국', yearText: '1555~1561년', year: 1555, note: '이반 4세가 큰 승리를 기념해 지었어요',
    line: '알록달록한 양파 모양 지붕이 아홉 개나 있어요.',
    icon: '<svg class="lcard-ico" viewBox="0 0 60 70" aria-hidden="true"><rect x="7" y="61" width="46" height="6" rx="2" fill="#FFE2DA"/><rect x="11" y="42" width="38" height="19" fill="#FFF3EE"/><rect x="25" y="28" width="10" height="33" fill="#FFFFFF"/><path d="M30 6c5 5 7 9 7 13s-3 6-7 6-7-2-7-6 2-8 7-13z" fill="#FFD84D"/><path d="M15 26c4 4 6 7 6 10s-2.5 5-6 5-6-2-6-5 2-6 6-10z" fill="#5FC98E"/><path d="M45 26c4 4 6 7 6 10s-2.5 5-6 5-6-2-6-5 2-6 6-10z" fill="#5DB7F2"/><path d="M15 30c2 1 4 3 4.5 6M45 30c-2 1-4 3-4.5 6" stroke="#fff" stroke-width="1.6" fill="none" opacity=".7"/><path d="M30 2v5M28 4h4" stroke="#C98428" stroke-width="1.4" stroke-linecap="round"/><g fill="#E8B3A6"><rect x="14" y="48" width="4" height="7" rx="2"/><rect x="42" y="48" width="4" height="7" rx="2"/><rect x="28" y="44" width="4" height="8" rx="2"/></g></svg>',
  },
  {
    id: 'notredame', name: '노트르담 대성당', region: 'europe', acc: 'grape', model: `app/models/notredame.glb${V}`,
    place: '프랑스 파리', era: '프랑스 왕국', yearText: '1163~1345년', year: 1163, note: '180년 넘게 걸려 지었어요',
    line: '쌍둥이 탑과 둥근 장미창이 있는 성당이에요. 2019년 불이 났지만 고쳐서 2024년에 다시 문을 열었어요.',
    icon: `<img class="lcard-ico" src="app/landmarks/cand/notredame.webp${V}" alt="" aria-hidden="true">`,
  },
];
for (const lm of LANDMARKS) lm.kind = 'model';

/**
 * 아직 3D가 없는 후보(그림은 Google Flow로 만든 장난감 모형 그림, app/landmarks/cand/<id>.webp, 바탕은 투명).
 * - event: content/events.json의 사건 id. 그 사건이 reviewed:true이고 kid_text가 있으면 'image'(그림 + 이야기),
 *   아니면 'silhouette'(그림자 + 이름 숨김). 설명은 여기 쓰지 않는다: 해·이야기는 events.json에서만 가져온다.
 * - 3D 모형이 생기면 이 줄을 지우고 LANDMARKS에 한 줄을 더한다.
 * - iso → region은 아래 ISO_REGION(지구본 화면 대륙 칩 id와 같다).
 */
const CANDIDATES = [
  // [id, 이름, 나라, iso, 사건 id]
  ['giza-pyramid', '기자의 대피라미드', '이집트', 'EG', 'e-giza-pyramid-2560'],
  ['great-wall', '만리장성', '중국', 'CN', 'e-great-wall-qin-214'],
  ['terracotta-army', '진시황의 병마용', '중국', 'CN', 'e-terracotta-army-210'],
  ['forbidden-city', '자금성', '중국', 'CN', null],
  ['colosseum', '콜로세움', '이탈리아', 'IT', 'e-colosseum-80'],
  ['pisa-tower', '피사의 사탑', '이탈리아', 'IT', null],
  ['parthenon', '파르테논 신전', '그리스', 'GR', 'e-parthenon-432'],
  ['eiffel-tower', '에펠탑', '프랑스', 'FR', 'e-eiffel-tower-1889'],
  ['big-ben', '빅벤', '영국', 'GB', null],
  ['stonehenge', '스톤헨지', '영국', 'GB', null],
  ['statue-of-liberty', '자유의 여신상', '미국', 'US', null],
  ['golden-gate', '금문교', '미국', 'US', null],
  ['empire-state', '엠파이어 스테이트 빌딩', '미국', 'US', null],
  ['taj-mahal', '타지마할', '인도', 'IN', null],
  ['angkor-wat', '앙코르 와트', '캄보디아', 'KH', null],
  ['sydney-opera', '시드니 오페라 하우스', '오스트레일리아', 'AU', null],
  ['machu-picchu', '마추픽추', '페루', 'PE', null],
  ['moai', '모아이 석상', '칠레', 'CL', null],
  ['sagrada-familia', '사그라다 파밀리아', '스페인', 'ES', null],
  ['brandenburg-gate', '브란덴부르크 문', '독일', 'DE', null],
  ['christ-redeemer', '예수상(리우데자네이루)', '브라질', 'BR', null],
  ['panama-canal', '파나마 운하', '파나마', 'PA', 'e-panama-canal-1914'],
  ['bulguksa', '불국사', '대한민국', 'KR', 'e-bulguksa-751'],
  ['gyeongbokgung', '경복궁', '대한민국', 'KR', 'e-gyeongbokgung-1395'],
  ['hwaseong', '수원 화성', '대한민국', 'KR', 'e-hwaseong-1796'],
  ['namsan-tower', 'N서울타워', '대한민국', 'KR', null],
  ['lotte-tower', '롯데월드타워', '대한민국', 'KR', null],
  ['tokyo-skytree', '도쿄 스카이트리', '일본', 'JP', null],
  ['petra', '페트라', '요르단', 'JO', null],
  ['burj-khalifa', '부르즈 할리파', '아랍에미리트', 'AE', null],
  ['petronas-towers', '페트로나스 트윈 타워', '말레이시아', 'MY', null],
  ['marina-bay-sands', '마리나 베이 샌즈', '싱가포르', 'SG', null],
];
/** 나라 → 지구본 화면 대륙 칩(config.js CONTINENTS). 인도·동남아는 따로 칩이 없어 동아시아에 둔다 */
const ISO_REGION = {
  CN: 'east-asia', KR: 'east-asia', JP: 'east-asia', IN: 'east-asia', KH: 'east-asia', MY: 'east-asia', SG: 'east-asia',
  IT: 'europe', GR: 'europe', FR: 'europe', GB: 'europe', ES: 'europe', DE: 'europe', RU: 'europe',
  JO: 'middle-east', AE: 'middle-east',
  EG: 'africa',
  US: 'americas', PE: 'americas', CL: 'americas', BR: 'americas', PA: 'americas',
  AU: 'oceania',
};
const ACCS = ['honey', 'sky', 'coral', 'mint', 'grape'];

/** 기원전도 읽기 쉽게: -2560 → '기원전 2560년' */
function yearLabel(y) { return y < 0 ? `기원전 ${-y}년` : `${y}년`; }

/** events.json을 읽어 후보를 'image' / 'silhouette'로 나누고, 3D → 그림 → 그림자 순서로 하나의 목록을 만든다 */
async function buildList() {
  let events = [];
  try {
    const r = await fetch(versioned('content/events.json'));
    if (r.ok) events = await r.json();
  } catch (e) { console.warn('[landmarks] 사건 목록을 못 읽었어요', e); }
  const byId = new Map(Array.isArray(events) ? events.map((e) => [e && e.id, e]) : []);
  const images = [];
  const sils = [];
  for (const [id, name, country, iso, ev] of CANDIDATES) {
    const e = ev ? byId.get(ev) : null;
    const ok = e && e.reviewed === true && typeof e.kid_text === 'string' && e.kid_text.trim() && Number.isFinite(e.year);
    const lm = { id, name, country, place: country, region: ISO_REGION[iso] || 'east-asia', pic: `app/landmarks/cand/${id}.webp${V}` };
    if (ok) {
      Object.assign(lm, { kind: 'image', year: e.year, yearText: yearLabel(e.year), line: e.kid_text.trim() });
      images.push(lm);
    } else {
      sils.push(Object.assign(lm, { kind: 'silhouette', acc: 'mist' }));
    }
  }
  images.forEach((lm, i) => { lm.acc = ACCS[(i + 1) % ACCS.length]; });
  return [...LANDMARKS, ...images, ...sils];
}
let ALL_ITEMS = LANDMARKS;

// ---------- 글자 ----------
/** 지금부터 몇 년 전인지 아이에게 말하기 좋은 수로(1,000년 넘으면 100 단위, 아니면 10 단위) */
function yearsAgo(year) {
  const d = NOW_YEAR - year;
  const step = d >= 1000 ? 100 : 10;
  return (Math.round(d / step) * step).toLocaleString('ko-KR');
}

const $ = (id) => document.getElementById(id);
const els = {
  regions: $('lregions'), shelf: $('lshelf'), art: $('lart'), info: $('linfo'), name: $('lname'), place: $('lplace'), chip: $('lchip'),
  note: $('lnote'), line: $('lline'), view: $('lview'), canvas: $('lcanvas'),
  loading: $('lloading'), loadingText: $('lloadingText'), msg: $('lmsg'), msgText: $('lmsgText'),
  retry: $('lretry'), hint: $('lhint'), pic: $('lpic'), badge: $('lbadge'), big: $('lbig'),
};

const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-7.2 7-12.5A7 7 0 0 0 5 9.5C5 14.8 12 22 12 22z" fill="currentColor"/><circle cx="12" cy="9.5" r="2.6" fill="#fff"/></svg>';
const CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 7v5l3.4 2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2 8.8-9.4" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- 지역 칩 + 카드 한 줄 ----------
const ALL = 'all';
let region = ALL;

/** 랜드마크가 있는 지역만, 지구본 화면과 같은 순서로. 앞에 '전체' */
function regionList() {
  const list = [{ id: ALL, name: '전체', count: ALL_ITEMS.length }];
  for (const c of CONTINENTS) {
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
    if (lm.kind === 'model') {
      // 그림·표시는 위에서 정한 고정 글
      b.innerHTML = `<span class="lcard-art">${lm.icon}</span><span class="lcard-check">${CHECK}</span><span class="lcard-name"></span>`;
      b.querySelector('.lcard-name').textContent = lm.name;
    } else {
      b.innerHTML = `<span class="lcard-art"><img class="lcard-img" alt="" loading="lazy" decoding="async" draggable="false"></span><span class="lcard-check">${CHECK}</span><span class="lcard-name"></span>`;
      b.querySelector('.lcard-img').src = lm.pic;
      const nm = b.querySelector('.lcard-name');
      if (lm.kind === 'image') nm.textContent = lm.name;
      else {
        // 그림자 카드: 이름은 숨기고 '?' + '준비 중'
        nm.innerHTML = '<span class="lcard-q" aria-hidden="true">?</span><span class="lcard-soon">준비 중</span>';
        b.setAttribute('aria-label', `준비 중인 랜드마크 (${lm.country})`);
      }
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
  const regionName = (CONTINENTS.find((c) => c.id === lm.region) || {}).name;
  els.place.append(document.createTextNode(sil && regionName ? `${lm.place} · ${regionName}` : lm.place));
  els.chip.innerHTML = '';
  if (!sil && Number.isFinite(lm.year)) {
    // 칩은 두 줄로 정해 둔다: [해 · 나라/왕조] / [지금부터 약 ~년 전]. 마디 안에서는 줄이 바뀌지 않는다
    // 나라/왕조(era)는 확인한 이름이 있을 때만(그림 후보는 없음)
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
  els.note.textContent = lm.note || '';
  els.line.textContent = sil ? '곧 만나요! 그림자를 보고 어디일지 생각해 봐요.' : lm.line;
  els.art.className = `lart c-${lm.acc}${sil ? ' is-sil' : ''}`;
  if (lm.kind === 'model') els.art.innerHTML = lm.icon;
  else {
    els.art.innerHTML = '<img class="lart-img" alt="" decoding="async" draggable="false">';
    els.art.firstChild.src = lm.pic;
  }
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
    if (pointers.size === 1) dragLast = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (pointers.size === 2) { pinch0 = { d: pinchDist(), zoom: view.zoom }; dragLast = null; }
    els.hint.classList.add('is-gone');
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    touch();
    if (pointers.size >= 2 && pinch0) {
      const d = pinchDist();
      if (d > 0) setZoom(pinch0.zoom * (pinch0.d / d));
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
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    touch();
    setZoom(view.zoom * Math.exp(e.deltaY * 0.0015));
  }, { passive: false });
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
  camera.position.set(
    target.position.x + d * cp * Math.sin(view.theta),
    target.position.y + d * Math.sin(view.phi),
    target.position.z + d * cp * Math.cos(view.theta),
  );
  camera.lookAt(target.position);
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
window.addEventListener('pagehide', (e) => { if (!e.persisted) disposeAll(); });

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
