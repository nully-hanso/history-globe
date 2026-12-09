// 퀴즈 기억 주기(간격 반복). 문제 하나(갈래:id, 예 'flag:KR')마다 상자 번호와 '다시 낼 때'를 적는다.
// - 틀리면 상자 0: 10분 뒤 다시(같은 판에서도 몇 문제 뒤 한 번 더 나온다 — quiz.js).
// - 맞히면 상자 하나 올라가고, 상자마다 간격이 길어진다: 1·3·7·16·35·75일(날짜 기준, 그날 0시부터).
// - 처음 본 문제를 바로 맞히면 상자 2(3일 뒤)로 간다(이미 아는 것은 덜 묻는다).
// - 한 판 고르기: 때가 된 문제(상자 낮은 것·오래 밀린 것 먼저)를 판의 60%까지,
//   나머지는 아직 안 본 문제, 그래도 모자라면 다시 낼 때가 가까운 문제로 채운다.
// 순수 함수. 시각(now)은 밀리초로 받는다(시험: node app/srs.test.mjs).

export const LEARN_MS = 10 * 60 * 1000;
export const BOX_DAYS = [0, 1, 3, 7, 16, 35, 75];
export const MAX_BOX = BOX_DAYS.length - 1;
const DAY = 24 * 60 * 60 * 1000;

export const srsKey = (kind, id) => `${kind}:${id}`;

function dayStart(now) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function addDays(now, n) {
  const d = new Date(dayStart(now));
  d.setDate(d.getDate() + n); // 서머타임이 있어도 날짜로 센다
  return d.getTime();
}

/** 저장된 기록 다듬기(모양이 틀린 칸은 버린다) */
export function cleanSrs(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, r] of Object.entries(raw)) {
    if (!/^[a-z]+:[\w-]+$/.test(k) || !r || typeof r !== 'object') continue;
    const b = Number.isInteger(r.b) ? Math.max(0, Math.min(MAX_BOX, r.b)) : 0;
    const due = Number.isFinite(r.due) ? r.due : 0;
    out[k] = { b, due, n: Number.isInteger(r.n) && r.n > 0 ? r.n : 1, w: Number.isInteger(r.w) && r.w > 0 ? r.w : 0 };
  }
  return out;
}

/** 옛 오답노트(틀린 문제 목록)를 기억 기록으로 옮긴다: 이미 있는 기록은 그대로 */
export function seedFromWrong(srs, wrong, now) {
  for (const w of Array.isArray(wrong) ? wrong : []) {
    if (!w || typeof w.kind !== 'string' || typeof w.id !== 'string') continue;
    const k = srsKey(w.kind, w.id);
    if (srs[k]) continue;
    const streak = Number.isInteger(w.rightStreak) ? Math.max(0, Math.min(1, w.rightStreak)) : 0;
    srs[k] = { b: streak, due: now, n: (w.wrongCount || 1) + streak, w: w.wrongCount || 1 };
  }
  return srs;
}

/** 답 하나를 적는다. 바뀐 기록을 돌려준다 */
export function review(srs, kind, id, right, now) {
  const k = srsKey(kind, id);
  const old = srs[k];
  let r;
  if (!right) r = { b: 0, due: now + LEARN_MS, n: (old?.n || 0) + 1, w: (old?.w || 0) + 1 };
  else {
    const b = old ? Math.min(MAX_BOX, old.b + 1) : 2;
    r = { b, due: b === 0 ? now + LEARN_MS : addDays(now, BOX_DAYS[b]), n: (old?.n || 0) + 1, w: old?.w || 0 };
  }
  srs[k] = r;
  return r;
}

export function isDue(rec, now) { return !!rec && rec.due <= now; }

/** 지금 다시 볼 때가 된 문제 수(갈래 목록 안에서, 있는 문제만) */
export function dueCount(srs, pools, now) {
  let c = 0;
  for (const [kind, ids] of Object.entries(pools)) for (const id of ids) if (isDue(srs[srsKey(kind, id)], now)) c++;
  return c;
}

/**
 * 한 판에 낼 문제 고르기.
 * pools: { 갈래: [id…] } (낼 수 있는 문제들), n: 문제 수, r: 0~1 무작위 함수.
 * 돌려줌: [{ kind, id, why: 'due'|'new'|'early' }]
 */
export function planRound(srs, pools, n, now, r = Math.random, dueShare = 0.6) {
  const kinds = Object.keys(pools).filter((k) => pools[k].length);
  const due = [];
  const fresh = {};
  const early = [];
  for (const kind of kinds) {
    fresh[kind] = [];
    for (const id of pools[kind]) {
      const rec = srs[srsKey(kind, id)];
      if (!rec) fresh[kind].push(id);
      else if (rec.due <= now) due.push({ kind, id, rec });
      else early.push({ kind, id, rec });
    }
  }
  // 상자 낮은 것 먼저, 같으면 오래 밀린 것 먼저(같은 값은 무작위로 섞이게 먼저 섞는다)
  const byNeed = (a, b) => a.rec.b - b.rec.b || a.rec.due - b.rec.due;
  const shuffled = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const dueSorted = shuffled(due).sort(byNeed);
  const out = [];
  const take = (kind, id, why) => out.push({ kind, id, why });

  const dueCap = Math.min(dueSorted.length, Math.max(1, Math.round(n * dueShare)));
  for (const d of dueSorted.slice(0, dueCap)) take(d.kind, d.id, 'due');
  // 새 문제: 갈래를 고르게 돌아가며
  for (const k of kinds) fresh[k] = shuffled(fresh[k]);
  while (out.length < n) {
    const open = kinds.filter((k) => fresh[k].length);
    if (!open.length) break;
    const k = open[Math.floor(r() * open.length)];
    take(k, fresh[k].pop(), 'new');
  }
  for (const d of dueSorted.slice(dueCap)) { if (out.length >= n) break; take(d.kind, d.id, 'due'); }
  for (const d of shuffled(early).sort((a, b) => a.rec.due - b.rec.due)) { if (out.length >= n) break; take(d.kind, d.id, 'early'); }
  // 때 된 문제가 늘 맨 앞에 몰리지 않게 섞는다
  return shuffled(out);
}

/** 다시 낼 때를 아이 말로: '조금 뒤' / '오늘' / '내일' / 'N일 뒤' */
export function dueText(rec, now) {
  if (!rec) return '';
  if (rec.due <= now) return '지금 다시 풀 수 있어요';
  const days = Math.round((dayStart(rec.due) - dayStart(now)) / DAY);
  if (days <= 0) return '조금 뒤에 다시';
  if (days === 1) return '내일 다시';
  return `${days}일 뒤에 다시`;
}

/**
 * 기억노트 '기억했어요' 칸: 맞힌 기록이 있고(상자 1 이상) 오답노트(아직 헷갈리는 문제)에 없는 문제.
 * 오답노트에 있는 문제는 '헷갈려요' 칸에 남는다(두 번 연달아 맞히면 이쪽으로 온다).
 * 돌려줌: [{ kind, id, rec }] 다시 볼 때가 가까운 것 먼저.
 */
export function knownItems(srs, wrong) {
  const shaky = new Set((Array.isArray(wrong) ? wrong : []).map((w) => srsKey(w.kind, w.id)));
  const out = [];
  for (const [k, rec] of Object.entries(srs || {})) {
    if (!rec || rec.b < 1 || shaky.has(k)) continue;
    const i = k.indexOf(':');
    out.push({ kind: k.slice(0, i), id: k.slice(i + 1), rec });
  }
  return out.sort((a, b) => a.rec.due - b.rec.due || a.id.localeCompare(b.id));
}
