// 시간 간격 문(throttle). 바로 해도 되면 0, 아니면 몇 ms 더 기다려야 하는지 돌려준다.
// 쓰는 쪽이 0을 받으면 그때 일을 하고, 아니면 그 시간 뒤에 다시 부르도록 타이머를 건다(뒤따르는 갱신).

export function makeGate(intervalMs) {
  let last = -Infinity;
  return {
    /** 지금 해도 되면 0을 돌려주고 '했다'로 적는다. 아니면 남은 ms */
    wait(now) {
      const left = last + intervalMs - now;
      if (left <= 0) { last = now; return 0; }
      return Math.ceil(left);
    },
    /** 문을 거치지 않고 했을 때(손을 뗄 때 등) 적어 둔다 */
    mark(now) { last = now; },
    reset() { last = -Infinity; },
  };
}
