// 모음집 놀이(2026-12-23 부모 승인): 다 모은 묶음마다 놀이 하나.
// - 차례로 놓기(order): 사건 묶음. 그림·이름만 보고 일어난 차례대로 놓는다
// - 골라 담기(pick): 사람·같은 때·유물·화가·음악가 묶음. 섞인 카드에서 맞는 것을 담는다
// 화면(app/play.js)이 쓰는 자료와 판 만들기. 순수 함수: 시험 node app/playdata.test.mjs
// 카드는 lookup(id) → 카드, 모은 카드는 Set(id). 무작위는 r()(0~1)로 받는다.
import { cardsOf, startText } from './bundledata.js';

/** 묶음 id → 놀이. 나라를 세운 사람들·우리나라의 장군은 사람 카드라 차례로 놓기가 안 돼 골라 담기. 여기 없는 묶음(나라의 계보, 조선의 임금, 우리나라의 유물, 하늘을 날아 우주로, 글자와 책, 놀라운 자연)은 아직 놀이 없음 */
export const PLAY_OF = {
  imjin: 'order', 'samguk-unification': 'order', 'goryeo-defenders': 'order', independence: 'order',
  sejong: 'pick', jeongjo: 'pick',
  'samguk-time': 'pick', 'goryeo-time': 'pick', 'sejong-time': 'pick', 'jeongjo-time': 'pick',
  painters: 'pick', musicians: 'pick', founders: 'pick', generals: 'pick',
};
// 우리나라의 유물은 뺌(부모, 2026-12-23): 우리 유물은 흰 배경, 다른 나라 문화유산은 풍경 그림이라 배경만 보고 답이 보인다.
// 같은 그림체의 다른 나라 유물 카드가 생기면 'korea-relics': 'pick'과 오답 규칙을 되살린다.
export const playOf = (b) => (b && PLAY_OF[b.id]) || null;

/** 골라 담기의 물음 한 줄과 물음 그림(카드 id, 또는 app/img/play의 Flow 그림 주소) */
export const ASK = {
  sejong: ['세종과 함께 일한 사람', 'p-sejong'],
  jeongjo: ['정조와 함께 일한 사람', 'p-jeongjo'],
  'samguk-time': ['삼국이 있던 시기', 'n-goguryeo'],
  'goryeo-time': ['고려가 있던 시기', 'n-goryeo'],
  'sejong-time': ['세종이 살던 시기', 'p-sejong'],
  'jeongjo-time': ['정조가 살던 시기', 'p-jeongjo'],
  painters: ['그림을 그린 사람', 'app/img/play/ask-painters.webp'],
  musicians: ['음악을 만든 사람', 'app/img/play/ask-musicians.webp'],
  founders: ['나라를 세운 사람', 'p-dangun'],
  generals: ['우리나라의 장군', 'p-eulji-mundeok'],
};

/** 다 모으면 열린다(판 1도 먼저 열지 않음). 연습(practice)이면 늘 열림 */
export const isOpen = (b, colored, practice = false) => practice || cardsOf(b).every((id) => colored.has(id));

/** 주소 ?play=<묶음 id>: 부모가 모으지 않아도 해 보는 연습. 화면은 이때 기록(srs·도장)을 남기지 않는다 */
export function parsePlay(search) {
  const id = new URLSearchParams(search).get('play');
  return id && PLAY_OF[id] ? { id, practice: true } : null;
}

const span = (c) => {
  const w = c && c.when;
  if (!w || w.from == null) return null;
  return [w.from, w.to == null ? w.from : w.to];
};
const meets = (a, b) => a[0] <= b[1] && b[0] <= a[1]; // 같은 해나 겹치는 기간
function shuffle(list, r) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- 차례로 놓기 ----------
/** 놓을 수 있는 카드: 때가 있고, 사람 카드가 아니고, 다른 카드를 통째로 품는 카드(임진왜란 1592~1598)가 아닌 것 */
export function orderCards(b, lookup) {
  const all = cardsOf(b).map(lookup).filter((c) => c && c.type !== 'person' && span(c));
  return all.filter((c) => {
    const s = span(c);
    return !all.some((o) => o !== c && s[0] <= span(o)[0] && span(o)[1] <= s[1] && s[1] > s[0]);
  });
}
/** 한 판에 같이 내면 답이 둘이 되는 짝(같은 해·겹치는 기간) */
export function orderClashes(cards) {
  const out = [];
  cards.forEach((a, i) => cards.slice(i + 1).forEach((b) => { if (meets(span(a), span(b))) out.push([a.id, b.id]); }));
  return out;
}
/** 서로 겹치지 않는 카드를 n장(모자라면 있는 만큼) 골라 차례대로 */
function pickApart(cards, n, r, fits = () => true) {
  const got = [];
  const mixed = shuffle(cards, r);
  for (const c of [...mixed.filter((c) => fits(c)), ...mixed.filter((c) => !fits(c))]) { // 이름이 칸에 드는 카드 먼저
    if (got.length >= n) break;
    if (!got.some((g) => meets(span(g), span(c)))) got.push(c);
  }
  return got.sort((a, b) => span(a)[0] - span(b)[0]);
}
/** 판들: 3장 → 4장 → 놓을 수 있는 만큼 모두(겹치는 짝은 하나씩). 크기가 같아지는 판은 뺀다. 각 판 = 맞는 차례의 카드 id */
export function orderRounds(b, lookup, r = Math.random, fits = () => true) {
  const cards = orderCards(b, lookup);
  const most = pickApart(cards, Infinity, () => 0).length;
  const sizes = [...new Set([3, 4, most].map((n) => Math.min(n, most)))].filter((n) => n >= 2);
  // 꼭 써야 해서 이름이 칸에 안 드는 카드가 끼면 그 판을 한 장씩 줄인다(짧은 화면에서 '팔만대장경'이 끊기지 않게). 크기가 같아진 판은 하나만
  const rounds = [];
  for (let n of sizes) {
    let got = pickApart(cards, n, r, (c) => fits(c, n));
    while (n > 3 && !got.every((c) => fits(c, n))) { n -= 1; got = pickApart(cards, n, r, (c) => fits(c, n)); }
    if (!rounds.some((x) => x.length === got.length)) rounds.push(got.map((c) => c.id));
  }
  return rounds;
}

// ---------- 골라 담기 ----------
export const GAP = 100; // 오답은 맞는 카드들의 때와 100년 넘게 떨어져야(6살에게 몇십 년 차이는 '같은 옛날')
export const MIN_WRONG = 2;

/** 맞는 카드 */
export function pickRight(b) {
  if (b.kind === 'people') return b.mates.map(([p]) => p);
  const hub = ASK[b.id] && ASK[b.id][1]; // 물음 그림의 카드는 답으로 내지 않는다(고려가 있던 때에 고려 카드)
  return (b.kind === 'same' ? [...b.home, ...b.world] : b.cards).filter((id) => id !== hub);
}
/** 그림 갈래(찰흙 그림·사진·초상화…). 오답이 맞는 카드들과 그림 갈래가 달라 보이면 그림만 보고 답을 안다 */
const lookOf = (c) => (c && c.images && c.images[0] && c.images[0].kind) || 'none';
/** 맞는 카드들의 때. 사람 묶음은 가운데 임금과 함께한 사람이 산 때 전부, 같은 때 묶음은 묶음의 때 */
function periodOf(b, lookup) {
  if (b.span) return b.span;
  const ss = [b.hub, ...pickRight(b)].map((id) => span(lookup(id))).filter(Boolean);
  return [Math.min(...ss.map((s) => s[0])), Math.max(...ss.map((s) => s[1]))];
}
const PAIR = { painters: 'musicians', musicians: 'painters' }; // 화가↔음악가는 때가 아니라 하는 일로 가른다
/** 때가 아니라 하는 일로 가르는 오답(사람 카드만). 나라를 세운 사람 ↔ 나라를 이어받은 임금, 장군 ↔ 칼을 들지 않은 사람(스님·의병은 싸운 사람도 있어 뺌) */
const WRONG_OF = {
  founders: (c) => c.role === '임금' && !['p-taejong', 'p-jeongjong', 'p-gojong'].includes(c.id), // 태조의 아들들은 조선을 세울 때 함께했고, 고종은 대한제국을 세움
  generals: (c) => ['학자', '예술가', '화가', '작가', '시인', '음악가', '작곡가', '과학자', '과학자·발명가', '발명가'].includes(c.role)
    && !['p-choe-museon', 'p-gim-busik', 'p-i-cheon'].includes(c.id), // 화약으로 왜구와 싸운 최무선, 군사를 이끈 김부식, 무과에 붙어 여진을 막은 이천
};
/** 이름만 보면 맞는 것 같아 맞게 골라도 틀렸다고 나오는 오답(2026-12-23). 고려 판의 조선 임금 '경종'은 고려에도 있던 이름 */
const LOOKALIKE = {
  'goryeo-time': /^(태조|혜종|정종|광종|경종|성종|목종|현종|덕종|문종|순종|선종|헌종|숙종|예종|인종|의종|명종|신종|희종|강종|고종|원종)$/,
  'sejong-time': /태종|조선/, // 당 태종(세종의 아버지가 태종), 고조선
  sejong: /태종/,
  'jeongjo-time': /조선/, // 조선 건국, 고조선
  'samguk-time': /삼국|고구려|백제|신라|가야/, // 삼국사기, 후백제, 후삼국 통일
};

/** 오답이 될 수 있는 카드(모은 카드에서만: 판의 카드가 모두 컬러여서 색으로 답이 보이지 않게) */
export function pickWrongPool(b, lookup, colored, all) {
  const mine = cardsOf(b);
  const from = [...colored].filter((id) => !mine.includes(id)).map(lookup).filter(Boolean);
  if (PAIR[b.id]) {
    const other = cardsOf(all.find((x) => x.id === PAIR[b.id]));
    return from.filter((c) => other.includes(c.id)).map((c) => c.id);
  }
  if (WRONG_OF[b.id]) return from.filter((c) => c.type === 'person' && WRONG_OF[b.id](c)).map((c) => c.id);
  const [lo, hi] = periodOf(b, lookup);
  const far = (c) => { const s = span(c); return s && (s[1] < lo - GAP || s[0] > hi + GAP); };
  const like = LOOKALIKE[b.id];
  return from.filter((c) => (b.kind !== 'people' || c.type === 'person') && far(c) && !(like && like.test(c.name_ko))).map((c) => c.id);
}

export const CROWD = 7; // 카드가 이만큼 이상인 판은 폰에서 칸이 좁아 이름 두 줄까지, 그보다 적으면 세 줄까지(넘으면 아래 그림과 겹침)
export const lineCap = (n) => (n >= CROWD ? 2 : 3);

/** 판들. 사람 묶음은 한 판(맞는 것 모두 + 오답 3), 나머지는 맞는 것 3 + 오답 2, 맞는 것 5 + 오답 3.
 *  오답이 MIN_WRONG보다 적으면 { locked: true, need }: 'n장 더 모으면 열려요'. 각 판 = { right, wrong, cards(섞음) }
 *  fits(card, m): 화면이 m장 판의 .pl-hole 폭으로 재어 주는 '이름이 lineCap(m)줄 안에 드나'. 맞는 카드는 드는 것 먼저, 오답은 드는 것만(모자라면 MIN_WRONG까지 채움).
 *  차례로 놓기(orderRounds)도 같은 fits로 드는 카드를 먼저 고르고, 그래도 넘치면 화면이 '…'로 줄인다(온전한 이름은 aria-label) */
export function pickRounds(b, lookup, colored, all, r = Math.random, fits = () => true) {
  const right = pickRight(b);
  const pool = pickWrongPool(b, lookup, colored, all);
  if (pool.length < MIN_WRONG) return { locked: true, need: MIN_WRONG - pool.length };
  // 판마다 [맞는 것, 오답] 크기 후보를 큰 것부터. 이름이 칸에 다 들어가는 첫 크기를 쓴다(짧은 화면에서는 장수를 줄여 칸을 넓힌다)
  const plan = b.kind === 'people' ? [[[right.length, 3], [right.length, 2]]] : [[[3, 2], [2, 2]], [[5, 3], [5, 2], [4, 2], [3, 2], [2, 2]]];
  const sizeOf = ([nr, nw]) => [Math.min(nr, right.length), Math.min(nw, pool.length)];
  const roomy = (opt) => { const [nr, nw] = sizeOf(opt), m = nr + nw; return right.filter((id) => fits(lookup(id), m)).length >= nr && pool.filter((id) => fits(lookup(id), m)).length >= nw; };
  const rounds = plan.map((opts) => {
    const [nr, nw] = sizeOf(opts.find(roomy) || opts.at(-1)); // 다 안 되면 가장 작은 판(넘치는 이름은 화면이 '…')
    const m = nr + nw;
    const ok = (id) => fits(lookup(id), m);
    const first = (ids) => [...ids.filter(ok), ...ids.filter((id) => !ok(id))];
    // 판의 카드는 맞는 카드에 가장 많은 그림 갈래를 먼저: 옛 사진 오답이나 흰 바탕 유물 정답이 끼면 그림만 보고 고른다
    const looks = right.map((id) => lookOf(lookup(id)));
    const main = looks.sort((x, y) => looks.filter((v) => v === y).length - looks.filter((v) => v === x).length)[0];
    const alike = (ids) => [...ids.filter((id) => lookOf(lookup(id)) === main), ...ids.filter((id) => lookOf(lookup(id)) !== main)];
    const rr = first(alike(shuffle(right, r))).slice(0, nr);
    const okw = pool.filter(ok);
    const ww = alike(first(shuffle(okw.length >= MIN_WRONG ? okw : pool, r))).slice(0, nw);
    return { right: rr, wrong: ww, cards: shuffle([...rr, ...ww], r) };
  });
  return { locked: false, rounds };
}

/** 이야기 화면의 해 한 줄. 사람은 카드에 적힌 산 때(모르면 카드 자료가 빈칸), 나머지는 시작 무렵 */
export function storyYear(c) {
  const t = (c.when && c.when.text) || '';
  if (c.type !== 'person') return startText(t);
  return t.replace(/\(.*?\)/g, '').trim();
}
