// 연도 막대를 끄는 속도로 펼침(확대)·접힘(전체 시대)을 정한다 (2026-12-10 사용자 제안).
//  - 천천히 끌거나 멈추면 펼치고, 손을 떼지 않아도 빨리 끌면 다시 전체 시대로.
//  - 아이 손은 속도가 흔들린다: 펼치는 기준(느림)과 접는 기준(빠름) 사이를 넓게 벌리고(히스테리시스),
//    기준을 넘은 상태가 잠깐 이어져야 바꾸며, 바꾼 뒤 얼마 동안은 다시 바꾸지 않는다.
//  - 기준은 막대 폭에 따라(폰은 막대가 짧아 손가락이 덜 움직인다).
// 시간(ms)·위치(px)를 넣어 주는 순수한 계산이라 node 테스트로 확인한다(scrubzoom.test.mjs).

export const SCRUB_ZOOM = {
  tau: 90, // 속도를 고르게 하는 시간(ms)
  slowFrac: 0.09, slowMin: 40, slowMax: 90, // 이보다 느리면(px/초) 펼칠 준비
  fastFrac: 0.5, fastMin: 220, fastMax: 520, // 이보다 빠르면(px/초) 접을 준비
  inMs: 300, // 느린 상태가 이만큼 이어지면 펼침
  outMs: 60, // 빠른 상태가 이만큼 이어지면 접음
  stayMs: 350, // 바꾼 뒤 이만큼은 그대로(깜빡임 막기)
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 막대 폭(px)에 맞춘 느림·빠름 기준(px/초) */
export function speedLimits(barWidth, o = SCRUB_ZOOM) {
  return {
    slow: clamp(barWidth * o.slowFrac, o.slowMin, o.slowMax),
    fast: clamp(barWidth * o.fastFrac, o.fastMin, o.fastMax),
  };
}

/**
 * start(t, x, zoomed) 로 시작, update(t, x) 를 손가락이 움직일 때와 짧은 간격(움직임이 없어도)마다 부른다.
 * update는 펼침 상태(true/false)를 돌려준다.
 */
export function createScrubZoom(barWidth, o = SCRUB_ZOOM) {
  let lim = speedLimits(barWidth, o);
  let v = 0, lastT = 0, lastX = 0, zoom = false, switchedAt = -Infinity, condSince = null;
  return {
    start(t, x, zoomed = false) {
      v = 0; lastT = t; lastX = x; zoom = zoomed; switchedAt = t; condSince = null;
    },
    setWidth(w) { lim = speedLimits(w, o); },
    update(t, x) {
      const dt = t - lastT;
      if (dt > 0) {
        const inst = (Math.abs(x - lastX) / dt) * 1000;
        const a = 1 - Math.exp(-dt / o.tau);
        v += a * (inst - v);
        lastT = t; lastX = x;
      }
      const want = zoom ? v > lim.fast : v < lim.slow;
      if (!want) { condSince = null; return zoom; }
      if (condSince === null) condSince = t;
      const need = zoom ? o.outMs : o.inMs;
      if (t - condSince >= need && t - switchedAt >= o.stayMs) {
        zoom = !zoom; switchedAt = t; condSince = null;
      }
      return zoom;
    },
    get speed() { return v; },
    get zoomed() { return zoom; },
    get limits() { return { ...lim }; },
  };
}
