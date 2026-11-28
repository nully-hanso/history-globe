// 찾기 낱말 맞추기 (가져오는 것 없음: node에서 시험할 수 있게).
// 점수: 똑같음 > 앞부분 같음 > 가운데 들어 있음 > 한글 자모(입력 중인 글자) > 영어 한 글자 틀림. 한국어 이름이 영어보다 조금 앞선다.
// "나라/왕조/제국/왕국" 끝말은 있어도 없어도 같게 본다("당" → 당나라).

const SUFFIXES = ['나라', '왕조', '제국', '왕국'];
const EN_STOP = new Set(['the', 'of', 'empire', 'kingdom', 'dynasty', 'republic', 'state', 'states', 'sultanate', 'caliphate', 'khanate']);

/** 비교용: 작은 글자로, 띄어쓰기·문장부호를 뺀다 */
export function normalize(s) {
  return String(s == null ? '' : s).normalize('NFC').toLowerCase()
    .replace(/[\s·・‧\-–—_'’"“”.,()[\]{}!?~:;/]/g, '');
}

/** 끝말(나라·왕조·제국·왕국)을 뗀다. 다 떼면 빈 글이 되는 경우는 그대로 */
export function stripSuffix(n) {
  for (const s of SUFFIXES) if (n.length > s.length && n.endsWith(s)) return n.slice(0, -s.length);
  return n;
}

// ---- 한글 자모 나누기: 입력 중인 글자("고굴" → ㄱㅗㄱㅜㄹ)도 "고구려"(ㄱㅗㄱㅜㄹㅕ) 앞부분으로 찾는다 ----
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
// 낱자로 친 겹글자도 나눈다
const COMPAT = {
  'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ',
  'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ',
};
const HANGUL_RE = /[가-힣ㄱ-ㆎ]/;

export function toJamo(s) {
  let out = '';
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) {
      const k = c - 0xac00;
      out += CHO[Math.floor(k / 588)] + JUNG[Math.floor((k % 588) / 28)] + JONG[k % 28];
    } else out += COMPAT[ch] || ch;
  }
  return out;
}

function editDistanceAtMost1(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

/** 이름 하나를 비교용 꼴로 미리 바꿔 둔다. "요나라(거란)"은 "요나라", "거란"도 따로.
 * 한글이 없는 이름(한국어 이름이 없어 영어로 대신한 것 등)은 영어로 다룬다 */
function prepName(name, langHint) {
  const raw = String(name || '').trim();
  if (!raw) return [];
  const lang = HANGUL_RE.test(raw) ? 'ko' : (langHint === 'ko' ? 'en' : langHint);
  const parts = [raw];
  const m = /^(.+?)\s*\((.+)\)\s*$/.exec(raw);
  if (m) parts.push(m[1], m[2]);
  return parts.map((p) => {
    const n = normalize(p);
    const words = lang === 'en' ? p.toLowerCase().split(/[\s\-]+/).map(normalize).filter((w) => w && !EN_STOP.has(w)) : null;
    return { n, s: stripSuffix(n), j: lang === 'ko' ? toJamo(n) : '', lang, words };
  }).filter((x) => x.n);
}

/**
 * 항목 목록 → 찾기 색인. 항목은 { names: [{text, lang:'ko'|'en'}], size } 를 가진 아무 객체.
 * size: 같은 점수일 때 큰 것(나라 넓이 등)을 먼저.
 */
export function buildIndex(entries) {
  return entries.map((e) => ({ e, keys: e.names.flatMap((x) => prepName(x.text, x.lang)), size: Number(e.size) || 0 }));
}

function scoreKey(k, q) {
  const { qn, qs, qj, hangul } = q;
  let s = 0;
  if (k.n === qn) s = 100;
  else if (k.s === qs) s = 95;
  else if (k.n.startsWith(qn)) s = 80;
  else if (qs !== qn && k.s.startsWith(qs)) s = 75;
  else if (k.lang === 'en') {
    // 영어: 낱말 앞부분 > 한 글자 틀림("rome" → Roman) > 낱말 가운데("rome" ⊂ Prome)
    if (k.words.some((w) => w.startsWith(qn))) s = 62;
    else if (qn.length >= 4 && k.words.some((w) => editDistanceAtMost1(qn, w.slice(0, qn.length)) || editDistanceAtMost1(qn, w))) s = 45;
    else if (k.n.includes(qn)) s = 30;
  } else if (k.n.includes(qn)) s = 60;
  else if (qs !== qn && k.s.includes(qs)) s = 55;
  else if (hangul && k.j) {
    if (k.j.startsWith(qj)) s = 50;
    else if (k.j.includes(qj)) s = 40;
  }
  if (!s) return 0;
  return s + (k.lang === 'ko' ? 3 : 0); // 한국어 먼저
}

/**
 * @returns 점수 순 항목 목록(최대 limit). 같은 점수면 큰 것 → 짧은 이름 순
 */
export function searchIndex(index, query, limit = 12) {
  const qn = normalize(query);
  if (!qn) return [];
  const hangul = HANGUL_RE.test(qn);
  const q = { qn, qs: stripSuffix(qn) || qn, qj: hangul ? toJamo(qn) : '', hangul };
  const hits = [];
  for (const it of index) {
    let best = 0;
    let len = Infinity;
    for (const k of it.keys) {
      const s = scoreKey(k, q);
      if (s > best || (s === best && s > 0 && k.n.length < len)) { best = s; len = k.n.length; }
    }
    if (best > 0) hits.push({ it, score: best, len });
  }
  hits.sort((a, b) => b.score - a.score || b.it.size - a.it.size || a.len - b.len);
  return hits.slice(0, limit).map((h) => h.it.e);
}
