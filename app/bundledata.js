// 카드 모음집(bundles.html)의 묶음 자료. 화면 없이 시험할 수 있게 따로 둔다(node app/bundledata.test.mjs).
// why·word: 두 카드가 왜 이어지는지 아이에게 보이는 한 줄. 두 카드의 글(kid_text·story)이나 그 묶음에서 확인되는 말만 쓴다.
// kind: flow 사건의 흐름(지도와 함께 차례로) / line 나라의 계보 / people 함께한 사람들 / theme 테마(모두 늘어놓기)
//       same 같은 때(우리나라 카드 옆에 세계지도 위 제자리의 같은 때 카드. 잇는 말은 '같은 때'까지만, 실제로 만난 것만 met에 까닭.
//       who: '…와 같은 때예요'의 이름, 없으면 첫 우리나라 카드)

/** 한반도 테두리(data/korea/korea_globe.geojson에서 단순하게). 자리 = ((경도-124)*79, (43.2-위도)*100) */
export const KOREA = { w: 560, h: 1020, d: 'M94 392L77 428L77 435L83 448L72 468L45 502L44 510L50 519L90 545L98 545L134 536L182 550L187 555L193 579L208 614L163 628L157 640L159 647L187 691L195 720L190 735L195 739L186 745L175 790L173 842L188 896L194 902L202 903L209 900L230 879L265 881L299 860L305 850L316 851L326 841L344 849L352 850L371 842L410 816L439 776L453 715L450 704L439 697L443 680L442 660L444 647L441 620L421 569L393 523L379 505L365 473L331 424L325 422L315 411L283 394L281 389L282 368L288 351L293 348L322 331L329 332L349 329L355 323L368 315L377 302L401 286L420 264L449 244L464 203L468 172L461 167L463 162L471 154L472 148L490 126L506 110L515 106L519 107L535 104L542 97L543 88L535 76L522 77L524 75L515 73L474 25L457 42L454 75L411 97L322 120L330 180L276 178L227 142L217 175L182 205L162 228L142 237L99 272L75 275L51 288L41 303L39 301L18 336L10 337L11 340L23 353L28 350L33 351L33 364L46 374L89 372L86 377L92 378L96 388L94 392ZM163 976L158 988L159 996L178 1013L183 1013L189 1010L209 1009L232 999L244 982L245 972L242 965L222 952L194 955L178 961L163 976ZM560 566L555 556L543 552L529 558L525 564L524 572L527 578L532 584L547 588L557 580L560 566Z' };
export const onKorea = (lat, lng) => [(lng - 124) * 79, (43.2 - lat) * 100];

export const KINDS = { flow: '사건의 흐름', line: '나라의 계보', people: '함께한 사람들', same: '같은 때', theme: '테마' }; // 첫 화면 줄 차례

export const BUNDLES = [
  {
    id: 'imjin', kind: 'flow', name: '임진왜란', sub: '1592년 ~ 1598년', face: ['e-myeongnyang-1597', 'p-i-sunsin', 'e-hansando-1592'],
    cards: ['e-imjin-1592', 'e-hansando-1592', 'e-jinju-1592', 'e-haengju-1593', 'e-myeongnyang-1597', 'e-noryang-1598'],
    why: [
      '땅에서 밀리던 조선, 바다에서는 이순신이 맞섰어요',
      '바다에 이어 땅에서도 진주성을 지켜 냈어요',
      '이듬해에는 권율과 백성들이 행주산성을 지켰어요',
      '4년 뒤 일본군이 다시 쳐들어왔어요. 남은 배는 열세 척!',
      '히데요시가 죽자 일본군이 물러나려 했어요',
    ],
  },
  {
    id: 'korea-line', kind: 'line', name: '고조선에서 대한민국까지', sub: '우리나라의 계보', face: ['n-goguryeo', 'n-gojoseon', 'n-joseon'],
    // 세로 칸 = 시간, 같은 칸 = 같은 무렵 함께 있던 나라. [카드, 줄(1~5)]
    cols: [
      [['n-buyeo', 1], ['n-gojoseon', 3]],
      [['n-goguryeo', 2], ['n-baekje', 3], ['n-gaya', 4], ['n-silla', 5]],
      [['n-balhae', 1], ['n-unified-silla', 5]],
      [['n-taebong', 2], ['n-hubaekje', 3]],
      [['n-goryeo', 3]], [['n-joseon', 3]], [['n-korean-empire', 3]], [['n-japanese-occupation', 3]], [['n-korea', 3]],
    ],
    // [앞, 뒤, 왜 이어졌는지]
    ties: [
      ['n-buyeo', 'n-goguryeo', '고구려를 세운 주몽은 부여에서 왔다고 전해져요'],
      ['n-goguryeo', 'n-balhae', '대조영이 고구려 사람들과 말갈 사람들을 모아 발해를 세웠어요'],
      ['n-goguryeo', 'n-taebong', '궁예가 세운 태봉의 처음 이름은 후고구려였어요'],
      ['n-baekje', 'n-hubaekje', '견훤이 옛 백제를 다시 일으키겠다며 세웠어요'],
      ['n-silla', 'n-unified-silla', '신라가 삼국 통일을 이루었어요'],
      ['n-taebong', 'n-goryeo', '신하들이 궁예를 몰아내고 왕건을 왕으로 세웠어요'],
      ['n-hubaekje', 'n-goryeo', '후백제는 936년 고려와 싸우다 져서 무너졌어요'],
      ['n-unified-silla', 'n-goryeo', '935년 신라가 끝나고 고려가 뒤를 이었어요'],
      ['n-goryeo', 'n-joseon', '이성계가 고려의 뒤를 이어 조선을 세웠어요'],
      ['n-joseon', 'n-korean-empire', '고종이 황제의 나라라고 알리며 이름을 바꾸었어요'],
      ['n-korean-empire', 'n-japanese-occupation', '1910년 일본에 나라를 빼앗겼어요'],
      ['n-japanese-occupation', 'n-korea', '1945년 광복을 맞고, 1948년 대한민국 정부가 세워졌어요'],
    ],
    first: 'n-goguryeo',
  },
  {
    id: 'sejong', kind: 'people', name: '세종과 함께한 사람들', sub: '1418년 ~ 1450년', face: ['p-jang-yeongsil', 'p-sejong', 'p-sin-sukju'],
    hub: 'p-sejong',
    // [사람, 세종과 어떻게 이어졌는지, 함께 남긴 것]
    mates: [
      ['p-jang-yeongsil', '노비였지만 솜씨를 인정받아 벼슬을 받았어요', 'e-jagyeongnu-1434'],
      ['p-sin-sukju', '집현전에서 훈민정음을 만드는 데 힘을 보탰어요', 'e-hunminjeongeum-1446'],
      ['p-i-cheon', '장영실과 함께 하늘을 살피는 기구를 만들었어요', 'e-honcheonui-1433'],
      ['p-bak-yeon', '함께 나라의 음악을 바로잡았어요', null],
    ],
  },
  {
    id: 'joseon-kings', kind: 'theme', name: '조선의 임금', sub: '첫째 태조부터 스물일곱째 순종까지', face: ['p-taejong', 'p-taejo', 'p-jeongjo'], numbered: true,
    cards: ['p-taejo', 'p-jeongjong', 'p-taejong', 'p-sejong', 'p-munjong', 'p-danjong', 'p-sejo', 'p-yejong', 'p-seongjong',
      'p-yeonsangun', 'p-jungjong', 'p-injong', 'p-myeongjong', 'p-seonjo', 'p-gwanghaegun', 'p-injo', 'p-hyojong', 'p-hyeonjong',
      'p-sukjong', 'p-gyeongjong', 'p-yeongjo', 'p-jeongjo', 'p-sunjo', 'p-heonjong', 'p-cheoljong', 'p-gojong', 'p-sunjong'],
  },
  {
    id: 'korea-relics', kind: 'theme', name: '우리나라의 유물', sub: '나라마다 하나씩, 아홉 가지', face: ['l-relic-horse-rider-vessel', 'l-relic-muryeong-guardian', 'l-relic-moon-jar'],
    cards: ['l-relic-bipa-dagger', 'l-relic-samjoko-ornament', 'l-relic-muryeong-guardian', 'l-relic-horse-rider-vessel', 'l-relic-gaya-armor',
      'l-relic-balhae-roof-tile', 'l-relic-juryeonggu', 'l-relic-goryeo-kundika', 'l-relic-moon-jar'],
  },
  // 같은 때: span = 그 시기(모든 카드의 때가 겹쳐야 함, bundledata.test). met = 실제로 만난 것만, 두 카드 글에 있는 말로
  {
    id: 'goryeo-time', kind: 'same', name: '고려가 있던 때', sub: '918년 ~ 1392년', span: [918, 1392], face: ['n-holy-roman-empire', 'n-goryeo', 'l-notredame'],
    home: ['n-goryeo', 'e-goryeo-celadon', 'e-tripitaka-koreana-1251', 'e-jikji-1377'],
    world: ['n-kingdom-of-england', 'n-kingdom-of-france', 'n-holy-roman-empire', 'l-notredame', 'n-byzantine', 'n-mongol-empire', 'n-song', 'l-angkor-wat'],
    met: {
      'n-mongol-empire': '몽골은 고려에 여러 번 쳐들어왔고, 고려 사람들은 도읍을 강화도로 옮겨 오랫동안 맞서 싸웠어요',
      'n-song': '송나라는 고려와도 배를 타고 오가며 책과 물건을 주고받았어요',
    },
  },
  {
    id: 'sejong-time', kind: 'same', name: '세종이 살던 때', sub: '1397년 ~ 1450년', span: [1397, 1450], face: ['p-gutenberg', 'p-sejong', 'l-machu-picchu'],
    home: ['p-sejong', 'e-jagyeongnu-1434', 'e-hunminjeongeum-1446'],
    world: ['n-kingdom-of-france', 'p-gutenberg', 'n-byzantine', 'n-ottoman', 'n-ming', 'n-aztec', 'n-inca', 'l-machu-picchu'],
    met: {},
  },
  {
    id: 'jeongjo-time', kind: 'same', name: '정조가 살던 때', sub: '1752년 ~ 1800년', span: [1752, 1800], face: ['e-magic-flute-1791', 'p-jeongjo', 'e-french-revolution-1789'],
    home: ['p-jeongjo', 'l-hwaseong', 'p-gim-hongdo', 'p-jeong-yakyong'],
    world: ['p-james-watt', 'p-edward-jenner', 'e-french-revolution-1789', 'l-brandenburg-gate', 'e-magic-flute-1791', 'e-us-independence-1776', 'n-qing'],
    met: {},
  },
  // ---- 더한 묶음 열 개(2026-12-23). 잇는 말은 두 카드 글에서 확인되는 말만 ----
  {
    id: 'samguk-unification', kind: 'flow', name: '삼국 통일', sub: '612년 ~ 676년', face: ['e-ansi-645', 'e-hwangsanbeol-660', 'e-salsu-612'],
    cards: ['e-salsu-612', 'e-ansi-645', 'e-hwangsanbeol-660', 'e-baekje-fall-660', 'e-samguk-unification-676'],
    why: [
      '수나라를 물리친 고구려에, 이번에는 당나라가 쳐들어왔어요',
      '안시성을 빼앗지 못한 당나라는 신라와 힘을 합쳐 먼저 백제로 향했어요',
      '황산벌에서 계백의 결사대가 진 뒤, 백제의 도읍 사비성이 무너졌어요',
      '고구려도 무너진 뒤, 신라는 한반도까지 차지하려는 당나라 군대를 몰아냈어요',
    ],
  },
  {
    id: 'goryeo-defenders', kind: 'flow', name: '고려를 지킨 사람들', sub: '993년 ~ 1273년', face: ['e-gwiju-1019', 'e-seohui-talk-993', 'e-sambyeolcho-1270'],
    cards: ['e-seohui-talk-993', 'e-gwiju-1019', 'e-cheoinseong-1232', 'e-tripitaka-koreana-1251', 'e-sambyeolcho-1270'],
    // 거란과의 싸움(993~1019)과 몽골과의 싸움(1231~)은 다른 전쟁: 사이 말에서 밝힌다
    why: [
      '26년 뒤, 거란이 10만 군사로 다시 쳐들어왔어요',
      '거란과는 그 뒤 평화롭게 지냈어요. 200년쯤 지나 이번에는 몽골이 쳐들어왔어요. 거란과는 다른 새 싸움이에요',
      '몽골과 싸우는 동안, 나라를 지키고 싶은 마음을 담아 나무판에 글자를 새겼어요',
      '오랜 싸움 끝에 고려가 몽골과 화해하자, 삼별초는 따르지 않고 계속 싸웠어요',
    ],
  },
  {
    // 대표 그림: 이 묶음 카드에는 클레이 그림이 없어 그때 사진·인쇄물을 쓴다(클레이 그림이 생기면 바꾸기)
    id: 'independence', kind: 'flow', name: '나라를 되찾기까지', sub: '1905년 ~ 1945년', face: ['e-samil-1919', 'e-liberation-1945', 'e-provisional-government-1919'],
    cards: ['e-eulsa-1905', 'e-harbin-1909', 'e-samil-1919', 'e-provisional-government-1919', 'e-bongodong-1920', 'e-yun-bonggil-1932', 'e-liberation-1945'],
    why: [
      '나라를 빼앗는 데 앞장선 이토 히로부미에게, 안중근이 하얼빈역에서 맞섰어요',
      '1910년 나라를 빼앗긴 뒤, 1919년 사람들이 다 함께 \'대한 독립 만세\'를 외쳤어요',
      '3·1 운동 뒤인 4월, 중국 상하이에 대한민국 임시정부가 세워졌어요',
      '이듬해, 홍범도 장군이 이끄는 독립군이 봉오동에서 크게 이겼어요',
      '임시정부가 세워진 상하이에서, 윤봉길이 일본군 기념식에 맞섰어요',
      '그 뒤 중국이 임시정부를 크게 도왔고, 끝까지 독립운동을 이어 간 끝에 광복을 맞았어요',
    ],
  },
  {
    id: 'jeongjo', kind: 'people', name: '정조와 함께한 사람들', sub: '1776년 ~ 1800년', face: ['p-gim-hongdo', 'p-jeongjo', 'p-jeong-yakyong'],
    hub: 'p-jeongjo',
    mates: [
      ['p-jeong-yakyong', '정조 임금 때 관리로 일하며 수원 화성을 설계했어요', 'l-hwaseong'],
      ['p-gim-hongdo', '정조는 그림에 관한 일은 모두 김홍도에게 맡길 만큼 아꼈어요', null],
      ['p-bak-jega', '신분 때문에 벼슬길이 막혔지만, 정조가 뽑아 규장각에서 책을 펴냈어요', 'e-gyujanggak-1776'],
    ],
  },
  {
    id: 'samguk-time', kind: 'same', name: '삼국이 있던 때', sub: '기원전 57년 ~ 668년', span: [-57, 668], who: '삼국', face: ['n-roman-empire', 'n-goguryeo', 'l-hagia-sophia'],
    home: ['n-goguryeo', 'n-baekje', 'n-silla', 'e-silla-gold-crown'],
    world: ['n-roman-empire', 'p-constantine-1', 'l-hagia-sophia', 'n-gupta', 'n-han', 'n-sui', 'n-tang', 'n-asuka-japan'],
    met: {
      'n-sui': '수나라는 고구려에 여러 번 쳐들어왔지만, 을지문덕 장군이 살수에서 크게 물리쳤어요',
      'n-tang': '당나라는 안시성에서 막혔고, 뒤에 신라와 손잡고 백제와 고구려를 무너뜨렸어요',
      'n-asuka-japan': '백제 성왕이 불상과 경전을 보내 일본에 불교가 전해졌어요',
    },
  },
  {
    id: 'to-space', kind: 'theme', name: '하늘을 날아 우주로', sub: '망원경에서 누리호까지', face: ['p-wright-brothers', 'e-nuri-2022', 'p-yuri-gagarin'],
    cards: ['e-galileo-telescope-1609', 'e-wright-flyer-1903', 'e-sputnik-1957', 'p-yuri-gagarin', 'e-apollo11-1969', 'e-nuri-2022'],
  },
  {
    id: 'letters-books', kind: 'theme', name: '글자와 책', sub: '쐐기 문자에서 인터넷까지', face: ['p-cai-lun', 'e-jikji-1377', 'p-sejong'],
    cards: ['e-cuneiform-3200', 'e-cai-lun-paper-105', 'e-jikji-1377', 'e-hunminjeongeum-1446', 'e-gutenberg-bible-1455', 'e-www-1991'],
  },
  {
    id: 'painters', kind: 'theme', name: '세계의 화가', sub: '우리나라와 세계의 화가 여덟 사람', face: ['p-van-gogh', 'p-gim-hongdo', 'p-monet'],
    cards: ['p-leonardo-da-vinci', 'p-michelangelo', 'p-jeong-seon', 'p-gim-hongdo', 'p-hokusai', 'p-monet', 'p-van-gogh', 'p-i-jungseop'],
  },
  {
    id: 'musicians', kind: 'theme', name: '세계의 음악가', sub: '비발디부터 슈베르트까지', face: ['p-bach', 'p-mozart', 'p-beethoven'],
    cards: ['p-vivaldi', 'p-bach', 'p-haydn', 'p-mozart', 'p-beethoven', 'p-schubert'],
  },
  {
    id: 'nature', kind: 'theme', name: '놀라운 자연', sub: '세계의 산과 사막, 우리 땅', face: ['l-everest', 'l-baekdusan', 'l-grand-canyon'],
    cards: ['l-everest', 'l-sahara', 'l-grand-canyon', 'l-uyuni-salt-flat', 'l-baekdusan', 'l-dokdo'],
  },
];

/** 사건의 흐름 지도 틀. 모든 자리가 한반도 지도 안이면 한반도 지도, 아니면 지구본 바탕 그림(relief_toy)을 잘라 쓰는 넓은 지도.
 *  넓은 지도도 한반도 지도와 같은 비율(경도 1° = 위도 1° × 0.79)과 같은 크기라 한반도 테두리를 그대로 겹쳐 그린다 */
export function flowFrame(places) {
  const ko = places.map((w) => onKorea(w.lat, w.lng));
  if (ko.every(([x, y]) => x > 20 && x < KOREA.w - 20 && y > 20 && y < KOREA.h - 20)) return { wide: false, at: (w) => onKorea(w.lat, w.lng) };
  const lngs = places.map((w) => w.lng), lats = places.map((w) => w.lat);
  let x0 = Math.min(...lngs) - 1.5, x1 = Math.max(...lngs) + 1.5, y0 = Math.min(...lats) - 1.5, y1 = Math.max(...lats) + 1.5;
  const want = KOREA.w / KOREA.h, cur = ((x1 - x0) * 0.79) / (y1 - y0);
  if (cur < want) { const d = (((y1 - y0) * want) / 0.79 - (x1 - x0)) / 2; x0 -= d; x1 += d; }
  else { const d = (((x1 - x0) * 0.79) / want - (y1 - y0)) / 2; y0 -= d; y1 += d; }
  const k = KOREA.h / (y1 - y0);
  return {
    wide: true, x0, y1, k,
    at: (w) => [(w.lng - x0) * k * 0.79, (y1 - w.lat) * k],
    korea: `translate(${(124 - x0) * 0.79 * k} ${(y1 - 43.2) * k}) scale(${k / 100})`, // 한반도 테두리 자리
    image: { x: (-180 - x0) * 0.79 * k, y: (y1 - 90) * k, width: 360 * 0.79 * k, height: 180 * k },
  };
}

/** 묶음의 카드 id(보이는 차례대로) */
export function cardsOf(b) {
  if (b.cards) return b.cards;
  if (b.cols) return b.cols.flat().map(([id]) => id);
  if (b.home) return [...b.home, ...b.world];
  return [b.hub, ...b.mates.flatMap(([p, , made]) => (made ? [p, made] : [p]))];
}

/** 그 카드가 든 첫 묶음(없으면 null). 큰 카드의 '모음집에서 보기'가 쓴다 */
export function bundleOf(id) {
  return BUNDLES.find((b) => cardsOf(b).includes(id)) || null;
}
/** 묶음을 그 카드가 보이는 자리에서 여는 주소 */
export const bundleUrl = (b, id) => `bundles.html?b=${b.id}&card=${encodeURIComponent(id)}`;

/** 카드 시기 글에서 시작 무렵만 짧게. 괄호를 먼저 빼고, '기원전 9~5세기'처럼 단위가 뒤에만 있으면 붙인다 */
export function startText(text) {
  const t = String(text || '').replace(/\(.*?\)/g, '').trim();
  const m = t.match(/^(.*?\d+)\s*~\s*[\d,]+\s*(세기|년)/);
  return m ? m[1] + m[2] : t.split('~')[0].trim();
}
