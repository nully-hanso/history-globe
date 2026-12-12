// 카드 확인 상태: 한소쌤이 관리자로 '확인' 체크한 카드인가.
// - 2026-12-12 한소쌤: "전체 카드 미확인으로 해줘" → 모든 카드는 '미확인'으로 화면에 보이고,
//   관리자가 하나씩 체크한 카드만 '확인'이 된다. 카드 글 파일의 reviewed 칸은 쓰지 않는다.
// - 출처 두 곳을 합친다: 저장소의 content/cards/review-state.json(checked, tools/pull_checks.py가 채움)
//   위에 Supabase card_checks 표(관리자가 방금 체크한 것)를 덮는다. Supabase가 꺼져 있으면 파일만.
// - 숨김(뺄 카드)은 여기서 다루지 않는다: 빌드가 review-state.json의 hide를 보고 카드에서 뺀다(reviewed:false).

import { versioned } from './config.js';
import { loadConfig, enabled, currentSession } from './account.js';
import { mergeChecks, ID_RE } from './checkmerge.js';

const S = { map: new Map(), live: false, loaded: null };
const subs = new Set();
function emit() { subs.forEach((f) => { try { f(); } catch (e) { /* 다른 화면 오류는 무시 */ } }); }

/** 상태가 바뀌면 부른다(불러오기 끝, 체크) */
export function onChecksChange(f) { subs.add(f); return () => subs.delete(f); }

async function fetchRows(cfg) {
  const rows = [];
  for (let from = 0; from < 20000; from += 1000) {
    const r = await fetch(`${cfg.url}/rest/v1/card_checks?select=card_id,checked,checked_at&order=card_id`, {
      headers: { apikey: cfg.key, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
      cache: 'no-store',
    });
    if (!r.ok) throw new Error(`card_checks ${r.status}`);
    const part = await r.json();
    rows.push(...part);
    if (part.length < 1000) break;
  }
  return rows;
}

/** 불러오기(한 번. 다시 부르면 같은 약속) */
export function loadChecks() {
  S.loaded ||= (async () => {
    let file = null;
    try {
      const r = await fetch(versioned('content/cards/review-state.json'), { cache: 'no-store' });
      if (r.ok) file = await r.json();
    } catch (e) { /* 파일이 없으면 모두 미확인 */ }
    let rows = [];
    const cfg = await loadConfig();
    if (enabled(cfg)) {
      try { rows = await fetchRows(cfg); S.live = true; } catch (e) { S.live = false; }
    }
    S.map = mergeChecks(file, rows);
    emit();
    return S.map;
  })();
  return S.loaded;
}

/** 확인된 카드인가(불러오기 전에는 false = 미확인) */
export function isChecked(id) { return !!(id && S.map.has(id)); }

/** 확인된 카드 수 */
export function checkedCount() { return S.map.size; }

/** Supabase에서 읽어 왔나(관리자 체크가 저장되는 곳에 닿았나) */
export function isLive() { return S.live; }

/**
 * 관리자 체크 저장 → { ok, error }
 * Supabase card_checks에 한 줄을 쓴다(관리자만 쓸 수 있게 Supabase가 막는다).
 */
export async function setChecked(id, checked) {
  if (!ID_RE.test(id || '')) return { ok: false, error: '카드 id가 이상해요.' };
  const cfg = await loadConfig();
  if (!enabled(cfg)) return { ok: false, error: '계정 기능이 아직 연결되지 않았어요.' };
  const s = await currentSession();
  if (!s) return { ok: false, error: '다시 로그인해 주세요.' };
  if (!s.admin) return { ok: false, error: '관리자만 확인할 수 있어요.' };
  try {
    const r = await fetch(`${cfg.url}/rest/v1/card_checks?on_conflict=card_id`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${s.access}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify([{ card_id: id, checked: !!checked }]),
    });
    if (!r.ok) return { ok: false, error: r.status === 401 || r.status === 403 ? '관리자만 확인할 수 있어요.' : `저장하지 못했어요(${r.status}).` };
  } catch (e) {
    return { ok: false, error: '저장하지 못했어요. 인터넷 연결을 확인해 주세요.' };
  }
  if (checked) S.map.set(id, { checked: true, at: new Date().toISOString() });
  else S.map.delete(id);
  emit();
  return { ok: true };
}
