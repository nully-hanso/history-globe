// 카드 확인 상태 합치기(순수 함수, app/checks.js가 쓴다. 시험: node app/checks.test.mjs)

export const ID_RE = /^[elnp]-[a-z0-9-]+$/;

/**
 * 파일 상태와 Supabase 줄을 합친다(순수 함수, 시험: node app/checks.test.mjs).
 * @param file review-state.json 내용(없어도 됨)
 * @param rows Supabase card_checks 줄 [{ card_id, checked, checked_at }]
 * @returns Map(id → { checked: true, at })  확인된 카드만
 */
export function mergeChecks(file, rows) {
  const out = new Map();
  const fc = file && typeof file.checked === 'object' && file.checked ? file.checked : {};
  for (const [id, v] of Object.entries(fc)) {
    if (ID_RE.test(id)) out.set(id, { checked: true, at: (v && v.at) || null });
  }
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r.card_id !== 'string' || !ID_RE.test(r.card_id)) continue;
    if (r.checked === true) out.set(r.card_id, { checked: true, at: r.checked_at || null });
    else if (r.checked === false) out.delete(r.card_id); // 관리자가 확인을 거둠
  }
  return out;
}
