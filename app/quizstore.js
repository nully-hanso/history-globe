// 퀴즈 기록(localStorage 'hg-quiz') 다듬기. 순수 함수(시험: node app/quizstore.test.mjs).
// v1: { stickers:[이모지], daily }  →  v2: 그대로 두고 칸을 더한다(옛 스티커는 '보너스 스티커'로 자유판에서 쓴다).
// 원칙: 모양이 맞는 기록은 하나도 버리지 않는다(스티커·스티커판·모은 카드·오답노트·기억 주기).
import { cleanSrs, seedFromWrong } from './srs.js';

export const STORE_V = 2;

export function normalizeStore(raw, now) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  if (!Array.isArray(s.stickers)) s.stickers = [];
  if (!Array.isArray(s.picks)) s.picks = [];
  if (!s.cards || typeof s.cards !== 'object') s.cards = {};
  for (const k of ['country', 'landmark', 'person']) if (!Array.isArray(s.cards[k])) s.cards[k] = [];
  if (!Array.isArray(s.wrong)) s.wrong = [];
  if (!s.boards || typeof s.boards !== 'object') s.boards = {};
  if (!s.boards.map || typeof s.boards.map !== 'object') s.boards.map = {};
  if (!s.boards.era || typeof s.boards.era !== 'object') s.boards.era = {};
  if (!s.boards.free || typeof s.boards.free !== 'object') s.boards.free = {};
  if (!Array.isArray(s.boards.free.items)) s.boards.free.items = [];
  if (typeof s.boards.free.bg !== 'string') s.boards.free.bg = 'sky';
  if (!Number.isInteger(s.seq)) s.seq = s.picks.length;
  if (!Array.isArray(s.pending)) s.pending = null; // 아직 못 고른 스티커 후보(결과 화면에서 나가도 남는다)
  // 기억 주기 기록 { '갈래:id': {b 상자, due 다시 낼 때(ms), n 푼 횟수, w 틀린 횟수} }. 옛 오답노트는 '지금 다시'로 옮겨 온다.
  s.srs = seedFromWrong(cleanSrs(s.srs), s.wrong, now);
  if (!s.dailyPlan || typeof s.dailyPlan !== 'object' || !Array.isArray(s.dailyPlan.items)) s.dailyPlan = null;
  s.v = STORE_V;
  return s;
}

/** 남은 스티커 후보(pending)를 꺼낸다: 아직 있는 첫 카드를 돌려주고 pending은 비운다.
 *  새 판에서 또 스티커를 벌 때 덮어쓰기 전에 불러, 앞판 스티커를 잃지 않게 한다. */
export function takePending(s, exists) {
  const ref = (s.pending || []).find((r) => r && exists(r)) || null;
  s.pending = null;
  return ref;
}
