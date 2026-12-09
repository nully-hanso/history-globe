// 앱 설정. BUILD 값의 원본은 version.json, HTML의 `const BUILD`는 tools/bump_build.py가 퍼뜨린다.

export const BUILD = globalThis.HG_BUILD || 'dev';

const params = new URLSearchParams(location.search);
export const DEV = params.get('dev') === '1';
export const FORCE_FIXTURES = params.get('fixtures') === '1';

/** 개발 환경(localhost·127.x·[::1]·*.localhost·파일로 열기)인가 */
const host = location.hostname;
export const IS_LOCAL = host === '' || host === 'localhost' || host === '[::1]' || host === '::1' ||
  /^127(\.\d{1,3}){3}$/.test(host) || host.endsWith('.localhost');
/** data/manifest.json을 못 읽을 때 dev-fixtures/로 돌아가도 되는가(배포 화면에서는 안 됨) */
export const ALLOW_FIXTURE_FALLBACK = DEV || FORCE_FIXTURES || IS_LOCAL;

/** 모든 데이터 주소에 ?v=BUILD 를 붙인다 */
export function versioned(url) {
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(BUILD)}`;
}

export const PATHS = {
  real: { data: 'data/', content: 'content/' },
  fixture: { data: 'dev-fixtures/data/', content: 'dev-fixtures/content/' },
  relief: 'data/relief_toy.webp', // 장난감 지구본 바탕(맑은 파랑 바다 + 크림색 땅). 퀴즈·랜드마크가 쓴다. 원본 위성 지형은 data/relief.webp
  // 세계 지구본: 바다 덮개 타일(바다만 불투명) + 밑바탕 두 색 그림(tools/build_tiles.py, Natural Earth 1:10m 해안선, 웹 메르카토르 512px)
  tiles: { dir: 'data/tiles/', base: 'data/tiles/base.webp', maxLevel: 6 },
  koreaSources: 'data/korea/SOURCES.md',
  attribution: 'data/ATTRIBUTION.md',
};

export const START = { year: 645, window: { from: 420, to: 900 } };
export const MIN_WINDOW_SPAN = 20;

// 대륙 카드: bbox = [서, 남, 동, 북], 카메라 = pointOfView
export const CONTINENTS = [
  { id: 'east-asia', name: '동아시아', bbox: [72, 8, 150, 55], pov: { lat: 36, lng: 118, altitude: 1.55 } },
  { id: 'europe', name: '유럽', bbox: [-12, 34, 45, 71], pov: { lat: 50, lng: 14, altitude: 1.5 } },
  { id: 'middle-east', name: '중동', bbox: [24, 10, 66, 44], pov: { lat: 29, lng: 45, altitude: 1.55 } },
  { id: 'africa', name: '아프리카', bbox: [-20, -36, 53, 38], pov: { lat: 3, lng: 18, altitude: 1.9 } },
  { id: 'americas', name: '아메리카', bbox: [-170, -56, -30, 72], pov: { lat: 12, lng: -82, altitude: 2.4 } },
  { id: 'oceania', name: '오세아니아', bbox: [110, -48, 180, 0], pov: { lat: -24, lng: 142, altitude: 1.8 } },
];
export const START_CONTINENT = 'east-asia';

// 지구본 표현
export const GLOBE = {
  // 층 높이(지구 반지름 배). 층마다 높이가 다르면 화면 가장자리에서 겹침이 어긋나 보인다(시차).
  // 그래서 모든 층을 얇게 붙이고 순서만 지킨다: 나라 < 한국사 < 고른 나라 < 점선 < 고른 둘레 < 바다 덮개.
  // 높이 차 0.0001 ≈ 0.6km. 대신 면·타일이 지구 곡면을 따라 휘는 간격을 촘촘히 해서(아래 두 값) 평평한
  // 삼각형이 아래 층으로 파고들지 않게 한다(늘어짐 ≈ R·θ²/8: 2.5° → 0.00024, 2° → 0.00015).
  polityAltitude: 0.0006,
  koreaAltitude: 0.0007,
  capCurvatureDeg: 2.5,
  tileCurvatureDeg: 2,
  selectedAltitude: 0.0008,
  relationAltitude: 0.0009, // 점선은 나라 색 위로
  selectedOutlineAltitude: 0.001,
  capAlpha: 0.8, // 디자인 체계: 채도 낮은 나라 색에 바다·바탕이 살짝 비치게
  selectedCapAlpha: 0.97,
  fallbackColor: '#0F1B42', // 바탕 그림이 없을 때 바다색 구(디자인 체계 바다)
  cameraMs: 1100,
  // 같은 확대 단계에서 돌아다니면 타일이 계속 쌓인다(globe.gl은 줌 아웃할 때만 지움).
  // 512px 타일 한 장 ≈ 1.3MB(그래픽 메모리) → 이만큼 넘으면 한 번 비운다(빈 자리는 밑바탕 구가 잠깐 보임)
  maxTileMeshes: 160,
  // 바다 덮개 타일 높이: 위의 모든 층보다 위. 해안선은 이 타일이 그린다
  seaMaskAltitude: 0.0013,
  // 점선 한 토막 길이(도) = 고도 × 이 값. 확대해도 화면에서 길이가 거의 같게(지금 시작 화면 고도 1.55에서 약 1.1°)
  dashPerAltitude: 0.7,
};

/** 사건 핀이 보이는 범위(±햇수): 확대 막대 폭에 따라 */
export function eventWindow(spanYears) {
  return Math.max(5, Math.min(150, Math.round(spanYears / 12)));
}

export const LONG_PRESS_MS = 600;
export const ALLOWED_LINK_PREFIX = 'https://ko.wikipedia.org/';

/**
 * '더 볼거리'(more)·사건 근거 링크로 열어도 되는 사이트(https, 정확히 이 이름만. 하위 주소는 따로 적는다).
 * 여기 없는 주소는 제목·한 줄 설명만 보이고 링크는 만들지 않는다.
 */
export const MORE_LINK_HOSTS = [
  'ko.wikipedia.org', 'en.wikipedia.org',
  'encykorea.aks.ac.kr',
  'contents.history.go.kr', 'db.history.go.kr', 'www.history.go.kr', 'sillok.history.go.kr', 'www.wikidata.org',
  'nahf.or.kr', 'www.nahf.or.kr',
  'kci.go.kr', 'www.kci.go.kr',
  'scienceon.kisti.re.kr',
  'dbpia.co.kr', 'www.dbpia.co.kr',
  'riss.kr', 'www.riss.kr',
  'doi.org',
  'www.britannica.com',
  'nasa.gov', 'www.nasa.gov',
  'unesco.org', 'whc.unesco.org',
  'heritage.go.kr', 'www.heritage.go.kr', 'www.khs.go.kr',
  'emuseum.go.kr', 'www.museum.go.kr',
];
